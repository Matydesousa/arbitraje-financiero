import { bucketVolumeUsdt } from '../src/lib/finanzas/arbitrage';
import {
  ALERT_MAX_SUBSCRIBERS,
  buildCallMeBotUrl,
  evaluateSubscriberAlert,
  formatWhatsappTestMessage,
  getWhatsappAlertsConfig,
  haveAlertEvaluationRulesChanged,
  isCallMeBotResponseOk,
  normalizeAlertPreferences,
  normalizeCallMeBotApiKey,
  normalizeSubscriberLabel,
  normalizeWhatsappPhone,
  resolveFinanzasPageUrl,
  selectBestAlertOpportunitiesForPreferences,
  toPublicAlertSubscriber,
  validateAlertPreferencesInput,
} from '../src/lib/finanzas/alerts';
import type {
  ArbitrageOpportunity,
  MarketSnapshot,
  WhatsappAlertPreferences,
  WhatsappAlertPublicSubscriber,
  WhatsappAlertSubscriber,
  WhatsappAlertsListResponse,
} from '../src/lib/finanzas/types';
import type { WorkerEnv } from './env';

const KV_ALERTS_KEY = 'alerts:whatsapp:v1';
const CALLMEBOT_TIMEOUT_MS = 8000;

let memorySubscribers: WhatsappAlertSubscriber[] = [];

function sanitizeSubscriber(raw: unknown): WhatsappAlertSubscriber | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id ? obj.id : null;
  const phone =
    typeof obj.phone === 'string' ? normalizeWhatsappPhone(obj.phone) : null;
  const apiKey =
    typeof obj.apiKey === 'string'
      ? normalizeCallMeBotApiKey(obj.apiKey)
      : null;
  if (!id || !phone || !apiKey) return null;

  const lastAlertState = obj.lastAlertState === 'above' ? 'above' : 'below';
  const lastAlertTier =
    typeof obj.lastAlertTier === 'number' && Number.isInteger(obj.lastAlertTier)
      ? obj.lastAlertTier
      : null;
  const lastEvent =
    obj.lastEvent === 'crossed_above' ||
    obj.lastEvent === 'step_up' ||
    obj.lastEvent === 'still_above' ||
    obj.lastEvent === 'dropped_below'
      ? obj.lastEvent
      : null;

  return {
    id,
    label: normalizeSubscriberLabel(
      typeof obj.label === 'string' ? obj.label : '',
    ),
    phone,
    apiKey,
    enabled: obj.enabled !== false,
    createdAt:
      typeof obj.createdAt === 'string' && obj.createdAt
        ? obj.createdAt
        : new Date().toISOString(),
    preferences: normalizeAlertPreferences(
      obj.preferences as Partial<WhatsappAlertPreferences> | undefined,
    ),
    lastAlertState,
    lastAlertTier,
    lastNotifiedAt:
      typeof obj.lastNotifiedAt === 'string' ? obj.lastNotifiedAt : null,
    lastNotifiedPct:
      typeof obj.lastNotifiedPct === 'number' &&
      Number.isFinite(obj.lastNotifiedPct)
        ? obj.lastNotifiedPct
        : null,
    lastEvent,
    lastError: typeof obj.lastError === 'string' ? obj.lastError : null,
    aboveSinceAt:
      typeof obj.aboveSinceAt === 'string' && obj.aboveSinceAt
        ? obj.aboveSinceAt
        : null,
  };
}

export async function loadAlertSubscribers(env: WorkerEnv): Promise<{
  subscribers: WhatsappAlertSubscriber[];
  storageMode: 'kv' | 'memory';
}> {
  const kv = env.FINANZAS_HISTORY;
  if (!kv) {
    return {
      subscribers: memorySubscribers.map((item) => ({ ...item })),
      storageMode: 'memory',
    };
  }

  try {
    const raw = await kv.get(KV_ALERTS_KEY, 'json');
    const parsed = Array.isArray(raw)
      ? raw
          .map(sanitizeSubscriber)
          .filter((item): item is WhatsappAlertSubscriber => item !== null)
      : [];
    memorySubscribers = parsed;
    return {
      subscribers: parsed.map((item) => ({ ...item })),
      storageMode: 'kv',
    };
  } catch {
    return {
      subscribers: memorySubscribers.map((item) => ({ ...item })),
      storageMode: 'memory',
    };
  }
}

async function saveAlertSubscribers(
  env: WorkerEnv,
  subscribers: WhatsappAlertSubscriber[],
): Promise<void> {
  memorySubscribers = subscribers.map((item) => ({ ...item }));
  const kv = env.FINANZAS_HISTORY;
  if (!kv) return;
  await kv.put(KV_ALERTS_KEY, JSON.stringify(subscribers));
}

export async function sendCallMeBotMessage(
  phone: string,
  apiKey: string,
  text: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; error?: string }> {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), CALLMEBOT_TIMEOUT_MS);
  try {
    const url = buildCallMeBotUrl(phone, apiKey, text);
    const response = await fetchImpl(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'text/plain, text/html, */*',
      },
    });
    const bodyText = await response.text();
    return isCallMeBotResponseOk(response.status, bodyText);
  } catch (error) {
    const detail =
      error instanceof Error
        ? error.message
        : 'Error de red al enviar WhatsApp';
    return {
      ok: false,
      error: detail.slice(0, 140),
    };
  } finally {
    clearTimeout(timerId);
  }
}

export async function getWhatsappAlertsPayload(
  env: WorkerEnv,
): Promise<WhatsappAlertsListResponse> {
  const { subscribers, storageMode } = await loadAlertSubscribers(env);
  return {
    config: getWhatsappAlertsConfig(),
    storageMode,
    subscribers: subscribers.map(toPublicAlertSubscriber),
  };
}

export async function addAlertSubscriber(
  env: WorkerEnv,
  input: {
    phone: string;
    apiKey: string;
    label?: string;
    sendWelcome?: boolean;
    preferences?: unknown;
  },
  options: {
    fetchImpl?: typeof fetch;
    nowMs?: number;
  } = {},
): Promise<
  | {
      ok: true;
      status: 201;
      subscriber: WhatsappAlertPublicSubscriber;
      welcomeSent: boolean;
      welcomeError: string | null;
    }
  | { ok: false; status: 400 | 409; error: string }
> {
  const phone = normalizeWhatsappPhone(input.phone);
  if (!phone) {
    return {
      ok: false,
      status: 400,
      error:
        'Ingresá un número de WhatsApp válido con código de país (ej. +54 9 11 1234 5678).',
    };
  }

  const apiKey = normalizeCallMeBotApiKey(input.apiKey);
  if (!apiKey) {
    return {
      ok: false,
      status: 400,
      error:
        'Ingresá una API Key válida de CallMeBot (4 a 64 caracteres alfanuméricos).',
    };
  }

  const prefsValidation = validateAlertPreferencesInput(input.preferences);
  if (!prefsValidation.ok) {
    return {
      ok: false,
      status: 400,
      error: prefsValidation.error,
    };
  }

  const { subscribers } = await loadAlertSubscribers(env);
  if (subscribers.some((item) => item.phone === phone)) {
    return {
      ok: false,
      status: 409,
      error: 'Ese número de WhatsApp ya está adherido.',
    };
  }

  if (subscribers.length >= ALERT_MAX_SUBSCRIBERS) {
    return {
      ok: false,
      status: 409,
      error: `Se alcanzó el máximo de ${ALERT_MAX_SUBSCRIBERS} números adheridos.`,
    };
  }

  const nowMs = options.nowMs ?? Date.now();
  const label = normalizeSubscriberLabel(input.label);
  const created: WhatsappAlertSubscriber = {
    id: crypto.randomUUID(),
    label,
    phone,
    apiKey,
    enabled: true,
    createdAt: new Date(nowMs).toISOString(),
    preferences: prefsValidation.preferences,
    lastAlertState: 'below',
    lastAlertTier: null,
    lastNotifiedAt: null,
    lastNotifiedPct: null,
    lastEvent: null,
    lastError: null,
    aboveSinceAt: null,
  };

  let welcomeSent = false;
  let welcomeError: string | null = null;
  const pageUrl = resolveFinanzasPageUrl(env.PUBLIC_SITE_URL);
  if (input.sendWelcome !== false) {
    const res = await sendCallMeBotMessage(
      created.phone,
      created.apiKey,
      formatWhatsappTestMessage(
        created.label,
        true,
        pageUrl,
        created.preferences,
      ),
      options.fetchImpl ?? fetch,
    );
    if (res.ok) {
      welcomeSent = true;
    } else {
      welcomeError = res.error ?? 'No se pudo enviar el mensaje de bienvenida.';
      created.lastError = welcomeError;
    }
  }

  const updated = [...subscribers, created];
  await saveAlertSubscribers(env, updated);

  return {
    ok: true,
    status: 201,
    subscriber: toPublicAlertSubscriber(created),
    welcomeSent,
    welcomeError,
  };
}

export async function updateAlertSubscriber(
  env: WorkerEnv,
  input: {
    id: string;
    enabled?: boolean;
    label?: string;
    preferences?: unknown;
  },
): Promise<
  | { ok: true; subscriber: WhatsappAlertPublicSubscriber }
  | { ok: false; status: 400 | 404; error: string }
> {
  const id = typeof input.id === 'string' ? input.id.trim() : '';
  if (!id) {
    return { ok: false, status: 400, error: 'Falta el id de la suscripción.' };
  }

  const { subscribers } = await loadAlertSubscribers(env);
  const index = subscribers.findIndex((item) => item.id === id);
  if (index === -1) {
    return { ok: false, status: 404, error: 'Suscripción no encontrada.' };
  }

  const current = subscribers[index];
  const currentPrefs = normalizeAlertPreferences(current.preferences);
  let nextPrefs = currentPrefs;
  if (input.preferences !== undefined) {
    const validation = validateAlertPreferencesInput(
      input.preferences,
      currentPrefs,
    );
    if (!validation.ok) {
      return { ok: false, status: 400, error: validation.error };
    }
    nextPrefs = validation.preferences;
  }

  const nextEnabled =
    typeof input.enabled === 'boolean' ? input.enabled : current.enabled;
  const reEnabled = !current.enabled && nextEnabled;
  const rulesChanged = haveAlertEvaluationRulesChanged(currentPrefs, nextPrefs);
  const shouldResetState = reEnabled || rulesChanged;

  const nextSubscriber: WhatsappAlertSubscriber = {
    ...current,
    enabled: nextEnabled,
    label:
      typeof input.label === 'string'
        ? normalizeSubscriberLabel(input.label)
        : current.label,
    preferences: nextPrefs,
    lastAlertState: shouldResetState ? 'below' : current.lastAlertState,
    lastAlertTier: shouldResetState ? null : current.lastAlertTier,
    lastError: reEnabled ? null : current.lastError,
    aboveSinceAt: shouldResetState ? null : (current.aboveSinceAt ?? null),
  };

  const nextList = [...subscribers];
  nextList[index] = nextSubscriber;
  await saveAlertSubscribers(env, nextList);

  return {
    ok: true,
    subscriber: toPublicAlertSubscriber(nextSubscriber),
  };
}

export async function deleteAlertSubscriber(
  env: WorkerEnv,
  id: string,
): Promise<{ ok: true } | { ok: false; status: 400 | 404; error: string }> {
  const cleanId = typeof id === 'string' ? id.trim() : '';
  if (!cleanId) {
    return { ok: false, status: 400, error: 'Falta el id de la suscripción.' };
  }

  const { subscribers } = await loadAlertSubscribers(env);
  const filtered = subscribers.filter((item) => item.id !== cleanId);
  if (filtered.length === subscribers.length) {
    return { ok: false, status: 404, error: 'Suscripción no encontrada.' };
  }

  await saveAlertSubscribers(env, filtered);
  return { ok: true };
}

export async function sendTestAlertToSubscriber(
  env: WorkerEnv,
  id: string,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<
  | { ok: true; subscriber: WhatsappAlertPublicSubscriber }
  | {
      ok: false;
      status: 400 | 404 | 502;
      error: string;
      subscriber?: WhatsappAlertPublicSubscriber;
    }
> {
  const cleanId = typeof id === 'string' ? id.trim() : '';
  if (!cleanId) {
    return { ok: false, status: 400, error: 'Falta el id de la suscripción.' };
  }

  const { subscribers } = await loadAlertSubscribers(env);
  const index = subscribers.findIndex((item) => item.id === cleanId);
  if (index === -1) {
    return { ok: false, status: 404, error: 'Suscripción no encontrada.' };
  }

  const target = subscribers[index];
  const pageUrl = resolveFinanzasPageUrl(env.PUBLIC_SITE_URL);
  const res = await sendCallMeBotMessage(
    target.phone,
    target.apiKey,
    formatWhatsappTestMessage(target.label, false, pageUrl, target.preferences),
    options.fetchImpl ?? fetch,
  );

  const nextSubscriber: WhatsappAlertSubscriber = {
    ...target,
    lastError: res.ok ? null : (res.error ?? 'Error al enviar prueba'),
  };
  const nextList = [...subscribers];
  nextList[index] = nextSubscriber;
  await saveAlertSubscribers(env, nextList);

  if (!res.ok) {
    return {
      ok: false,
      status: 502,
      error:
        nextSubscriber.lastError ?? 'No se pudo enviar el mensaje de prueba.',
      subscriber: toPublicAlertSubscriber(nextSubscriber),
    };
  }

  return {
    ok: true,
    subscriber: toPublicAlertSubscriber(nextSubscriber),
  };
}

const MAX_EXTRA_SNAPSHOT_BUCKETS_PER_RUN = 3;

export async function dispatchWhatsappAlertsForSnapshot(
  env: WorkerEnv,
  snapshot: MarketSnapshot,
  options: {
    nowMs?: number;
    fetchImpl?: typeof fetch;
    getSnapshotForCapital?: (
      capitalArs: number,
    ) => Promise<MarketSnapshot | null>;
  } = {},
): Promise<{ checked: number; sent: number; errors: number }> {
  const { subscribers } = await loadAlertSubscribers(env);
  const activeCount = subscribers.filter((item) => item.enabled).length;
  if (activeCount === 0) {
    return { checked: 0, sent: 0, errors: 0 };
  }

  const nowMs = options.nowMs ?? Date.now();
  const fetchImpl = options.fetchImpl ?? fetch;
  const pageUrl = resolveFinanzasPageUrl(env.PUBLIC_SITE_URL);
  const refUsd =
    Number.isFinite(snapshot.referenceUsdAsk) && snapshot.referenceUsdAsk > 0
      ? snapshot.referenceUsdAsk
      : 1600;
  const snapshotByVolume = new Map<number, MarketSnapshot>([
    [bucketVolumeUsdt(snapshot.capitalArs / refUsd), snapshot],
  ]);
  if (Number.isFinite(snapshot.volumeUsdt) && snapshot.volumeUsdt > 0) {
    snapshotByVolume.set(snapshot.volumeUsdt, snapshot);
  }
  let extraBucketFetches = 0;

  const oppsCache = new Map<
    string,
    {
      withP2p: ArbitrageOpportunity | null;
      withoutP2p: ArbitrageOpportunity | null;
    }
  >();
  const nextSubscribers = [...subscribers];
  let dirty = false;
  let sent = 0;
  let errors = 0;

  for (let i = 0; i < nextSubscribers.length; i += 1) {
    const sub = nextSubscribers[i];
    if (!sub.enabled) continue;

    const prefs = normalizeAlertPreferences(sub.preferences);
    const targetVolume = bucketVolumeUsdt(prefs.capitalArs / refUsd);
    let targetSnapshot = snapshotByVolume.get(targetVolume);
    if (
      !targetSnapshot &&
      options.getSnapshotForCapital &&
      extraBucketFetches < MAX_EXTRA_SNAPSHOT_BUCKETS_PER_RUN
    ) {
      extraBucketFetches += 1;
      const fetched = await options
        .getSnapshotForCapital(prefs.capitalArs)
        .catch(() => null);
      if (fetched) {
        targetSnapshot = fetched;
        snapshotByVolume.set(targetVolume, fetched);
      } else {
        snapshotByVolume.set(targetVolume, snapshot);
      }
    }
    const effectiveSnapshot = targetSnapshot ?? snapshot;

    const cacheKey = JSON.stringify({
      volumeBucket: targetVolume,
      p2pMode: prefs.p2pMode,
      capitalArs: prefs.capitalArs,
      useMyPlatforms: prefs.useMyPlatforms,
      selectedBanks: prefs.selectedBanks,
      selectedExchanges: prefs.selectedExchanges,
      enabledPlans: prefs.enabledPlans,
    });
    let opps = oppsCache.get(cacheKey);
    if (!opps) {
      opps = selectBestAlertOpportunitiesForPreferences(
        effectiveSnapshot,
        prefs,
      );
      oppsCache.set(cacheKey, opps);
    }

    const decision = evaluateSubscriberAlert({
      subscriber: sub,
      bestOpportunity: opps.withP2p,
      bestNonP2pOpportunity: opps.withoutP2p,
      nowMs,
      pageUrl,
    });
    if (!decision.shouldSend || !decision.message) {
      continue;
    }

    const delivery = await sendCallMeBotMessage(
      sub.phone,
      sub.apiKey,
      decision.message,
      fetchImpl,
    );

    if (delivery.ok) {
      sent += 1;
      dirty = true;
      nextSubscribers[i] = {
        ...sub,
        lastAlertState: decision.nextState,
        lastAlertTier: decision.nextTier,
        lastEvent: decision.event,
        lastNotifiedAt: new Date(nowMs).toISOString(),
        lastNotifiedPct:
          typeof decision.notifiedPct === 'number' &&
          Number.isFinite(decision.notifiedPct)
            ? decision.notifiedPct
            : null,
        lastError: null,
        aboveSinceAt: decision.nextAboveSinceAt ?? null,
      };
    } else {
      errors += 1;
      dirty = true;
      // No actualizamos lastAlertState ni lastAlertTier ante error transitorio para reintentar en el próximo ciclo.
      nextSubscribers[i] = {
        ...sub,
        lastError: delivery.error ?? 'Error al enviar WhatsApp',
      };
    }
  }

  if (dirty) {
    await saveAlertSubscribers(env, nextSubscribers);
  }

  return { checked: activeCount, sent, errors };
}
