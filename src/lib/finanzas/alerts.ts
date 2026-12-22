import { computeArbitrageOpportunities } from './arbitrage';
import { formatPct } from './format';
import { getNetworkDisplayLabel } from './networks';
import { getBuenosAiresClockParts } from './official-usd-rules';
import type {
  ArbitrageOpportunity,
  MarketSnapshot,
  WhatsappAlertDecision,
  WhatsappAlertEventType,
  WhatsappAlertP2pMode,
  WhatsappAlertPreferences,
  WhatsappAlertPublicSubscriber,
  WhatsappAlertSubscriber,
  WhatsappAlertsConfigInfo,
} from './types';

export const ALERT_CAPITAL_ARS = 1_000_000;
export const ALERT_BASE_PROFIT_PCT = 0.5;
export const ALERT_STEP_PROFIT_PCT = 0.3;
export const ALERT_MIN_PROFIT_PCT = 0.05;
export const ALERT_MAX_PROFIT_PCT = 25;
export const ALERT_MIN_STEP_PCT = 0.05;
export const ALERT_MAX_STEP_PCT = 10;
export const ALERT_MIN_CAPITAL_ARS = 1_000;
export const ALERT_MAX_CAPITAL_ARS = 500_000_000;
export const ALERT_DEFAULT_QUIET_START_ART = '23:00';
export const ALERT_DEFAULT_QUIET_END_ART = '08:00';
export const ALERT_CHECK_INTERVAL_MINUTES = 5;
export const ALERT_REMINDER_INTERVAL_MINUTES = 60;
export const ALERT_REMINDER_INTERVAL_MS =
  ALERT_REMINDER_INTERVAL_MINUTES * 60 * 1000;
export const ALERT_MAX_SUBSCRIBERS = 25;

export const DEFAULT_WHATSAPP_ALERT_PREFERENCES: WhatsappAlertPreferences = {
  p2pMode: 'with_p2p',
  baseProfitPct: ALERT_BASE_PROFIT_PCT,
  stepProfitPct: ALERT_STEP_PROFIT_PCT,
  capitalArs: ALERT_CAPITAL_ARS,
  quietHoursEnabled: false,
  quietStartArt: ALERT_DEFAULT_QUIET_START_ART,
  quietEndArt: ALERT_DEFAULT_QUIET_END_ART,
  useMyPlatforms: false,
  selectedBanks: null,
  selectedExchanges: null,
  enabledPlans: [],
};
export const CALLMEBOT_SETUP_URL =
  'https://www.callmebot.com/blog/free-api-whatsapp-messages/';
export const CALLMEBOT_ACTIVATION_PHRASE =
  'I allow callmebot to send me messages';
export const GREEN_API_CONSOLE_URL = 'https://console.green-api.com/';
export const GREEN_API_DEFAULT_URL = 'https://api.green-api.com';
export const DEFAULT_FINANZAS_PAGE_URL =
  'https://arbitraje-financiero.matydesousa.workers.dev/finanzas/';

export function resolveFinanzasPageUrl(siteUrl?: string): string {
  const raw = typeof siteUrl === 'string' ? siteUrl.trim() : '';
  if (!raw) return DEFAULT_FINANZAS_PAGE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return DEFAULT_FINANZAS_PAGE_URL;
    return `${parsed.origin}/finanzas/`;
  } catch {
    return DEFAULT_FINANZAS_PAGE_URL;
  }
}

export function getWhatsappAlertsConfig(): WhatsappAlertsConfigInfo {
  return {
    capitalArs: ALERT_CAPITAL_ARS,
    baseProfitPct: ALERT_BASE_PROFIT_PCT,
    stepProfitPct: ALERT_STEP_PROFIT_PCT,
    includeP2p: true,
    checkIntervalMinutes: ALERT_CHECK_INTERVAL_MINUTES,
    reminderIntervalMinutes: ALERT_REMINDER_INTERVAL_MINUTES,
    maxSubscribers: ALERT_MAX_SUBSCRIBERS,
    setupGuideUrl: GREEN_API_CONSOLE_URL,
  };
}

/**
 * Normaliza un número de WhatsApp internacional a solo dígitos (8 a 15).
 * Ej.: "+54 9 11 5555-1234" -> "5491155551234".
 */
export function normalizeWhatsappPhone(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.length < 8 || digits.length > 15) {
    return null;
  }
  return digits;
}

export function normalizeCallMeBotApiKey(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function normalizeSubscriberLabel(raw: string | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, 40);
}

export function maskWhatsappPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 6) {
    return `+${digits.slice(0, 2)}••••`;
  }
  const prefixLen = digits.length >= 11 ? 4 : 3;
  const prefix = digits.slice(0, prefixLen);
  const suffix = digits.slice(-4);
  return `+${prefix} ••••${suffix}`;
}

export function maskApiKey(apiKey: string): string {
  const clean = apiKey.trim();
  if (clean.length <= 3) return '•••';
  return `•••${clean.slice(-3)}`;
}

const GREEN_API_HOSTNAME_PATTERN = /^(?:[a-z0-9-]+\.)?api\.green-?api\.com$/i;

export function normalizeGreenApiUrl(raw?: string | null): string | null {
  if (raw === undefined || raw === null) return GREEN_API_DEFAULT_URL;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return GREEN_API_DEFAULT_URL;

  const withScheme = /^[a-z]+:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      parsed.port
    ) {
      return null;
    }
    if (!GREEN_API_HOSTNAME_PATTERN.test(parsed.hostname)) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function normalizeGreenApiInstanceId(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^\d{4,20}$/.test(trimmed)) return null;
  return trimmed;
}

export function normalizeGreenApiToken(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(trimmed)) return null;
  return trimmed;
}

export function isGreenApiGroupChatId(chatId: string): boolean {
  return /@g\.us$/i.test(chatId.trim());
}

export function normalizeGreenApiChatId(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/@g\.us$/i.test(trimmed)) {
    const normalized = trimmed.toLowerCase();
    return /^[0-9-]{8,40}@g\.us$/.test(normalized) ? normalized : null;
  }

  if (/@c\.us$/i.test(trimmed)) {
    const prefix = trimmed.replace(/@c\.us$/i, '');
    const digits = normalizeWhatsappPhone(prefix);
    return digits ? `${digits}@c.us` : null;
  }

  const digits = normalizeWhatsappPhone(trimmed);
  return digits ? `${digits}@c.us` : null;
}

export function maskGreenApiTarget(chatId: string): string {
  const clean = chatId.trim();
  if (isGreenApiGroupChatId(clean)) {
    const rawPrefix = clean.replace(/@g\.us$/i, '').replace(/\D/g, '');
    const suffix = rawPrefix.slice(-4) || '••••';
    return `Grupo ••••${suffix}`;
  }
  const phonePrefix = clean.replace(/@c\.us$/i, '');
  return maskWhatsappPhone(phonePrefix);
}

export function buildGreenApiSendMessageUrl(
  apiUrl: string,
  instanceId: string,
  token: string,
): string {
  return `${apiUrl}/waInstance${encodeURIComponent(instanceId)}/sendMessage/${encodeURIComponent(token)}`;
}

export function buildGreenApiGetContactsUrl(
  apiUrl: string,
  instanceId: string,
  token: string,
  groupsOnly = true,
): string {
  const base = `${apiUrl}/waInstance${encodeURIComponent(instanceId)}/getContacts/${encodeURIComponent(token)}`;
  return groupsOnly ? `${base}?group=true` : base;
}

export function isGreenApiResponseOk(
  status: number,
  bodyText: string,
): { ok: boolean; error?: string } {
  let parsed: {
    idMessage?: unknown;
    message?: unknown;
    error?: unknown;
  } | null = null;
  try {
    parsed = JSON.parse(bodyText) as {
      idMessage?: unknown;
      message?: unknown;
      error?: unknown;
    };
  } catch {
    parsed = null;
  }

  if (status === 401 || status === 403) {
    return {
      ok: false,
      error: 'Credenciales de Green-API inválidas (revisá idInstance y token).',
    };
  }

  if (status === 466) {
    return {
      ok: false,
      error:
        'Green-API Developer superó el tope mensual de 3 chats permitidos.',
    };
  }

  if (
    status >= 200 &&
    status < 300 &&
    typeof parsed?.idMessage === 'string' &&
    parsed.idMessage.trim().length > 0
  ) {
    return { ok: true };
  }

  const detail =
    (typeof parsed?.message === 'string' && parsed.message.trim()) ||
    (typeof parsed?.error === 'string' && parsed.error.trim()) ||
    bodyText
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  return {
    ok: false,
    error: (detail || `HTTP ${status}`).slice(0, 140),
  };
}

export function normalizeArtTime(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (
    !Number.isInteger(h) ||
    !Number.isInteger(m) ||
    h < 0 ||
    h > 23 ||
    m < 0 ||
    m > 59
  ) {
    return null;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function sanitizePlatformSlugList(
  raw: unknown,
  maxItems = 100,
): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const slug = item.trim().toLowerCase();
    if (!/^[a-z0-9._-]{1,64}$/.test(slug) || seen.has(slug)) continue;
    seen.add(slug);
    result.push(slug);
    if (result.length >= maxItems) break;
  }
  return result;
}

function clampRounded(
  value: number,
  min: number,
  max: number,
  decimals = 2,
): number {
  const clamped = Math.min(max, Math.max(min, value));
  if (decimals === 0) return Math.round(clamped);
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

export function normalizeAlertPreferences(
  raw?: Partial<WhatsappAlertPreferences> | Record<string, unknown> | null,
): WhatsappAlertPreferences {
  const obj =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const p2pMode: WhatsappAlertP2pMode =
    obj.p2pMode === 'without_p2p' ? 'without_p2p' : 'with_p2p';
  const baseProfitPct =
    typeof obj.baseProfitPct === 'number' && Number.isFinite(obj.baseProfitPct)
      ? clampRounded(
          obj.baseProfitPct,
          ALERT_MIN_PROFIT_PCT,
          ALERT_MAX_PROFIT_PCT,
          2,
        )
      : DEFAULT_WHATSAPP_ALERT_PREFERENCES.baseProfitPct;
  const stepProfitPct =
    typeof obj.stepProfitPct === 'number' && Number.isFinite(obj.stepProfitPct)
      ? clampRounded(
          obj.stepProfitPct,
          ALERT_MIN_STEP_PCT,
          ALERT_MAX_STEP_PCT,
          2,
        )
      : DEFAULT_WHATSAPP_ALERT_PREFERENCES.stepProfitPct;
  const capitalArs =
    typeof obj.capitalArs === 'number' && Number.isFinite(obj.capitalArs)
      ? clampRounded(
          obj.capitalArs,
          ALERT_MIN_CAPITAL_ARS,
          ALERT_MAX_CAPITAL_ARS,
          0,
        )
      : DEFAULT_WHATSAPP_ALERT_PREFERENCES.capitalArs;

  const quietStartArt =
    normalizeArtTime(obj.quietStartArt) ??
    DEFAULT_WHATSAPP_ALERT_PREFERENCES.quietStartArt;
  const quietEndArt =
    normalizeArtTime(obj.quietEndArt) ??
    DEFAULT_WHATSAPP_ALERT_PREFERENCES.quietEndArt;
  const quietHoursEnabled =
    obj.quietHoursEnabled === true && quietStartArt !== quietEndArt;

  const useMyPlatforms = obj.useMyPlatforms === true;
  const selectedBanks = useMyPlatforms
    ? obj.selectedBanks === null || obj.selectedBanks === undefined
      ? null
      : sanitizePlatformSlugList(obj.selectedBanks)
    : null;
  const selectedExchanges = useMyPlatforms
    ? obj.selectedExchanges === null || obj.selectedExchanges === undefined
      ? null
      : sanitizePlatformSlugList(obj.selectedExchanges)
    : null;
  const enabledPlans = useMyPlatforms
    ? sanitizePlatformSlugList(obj.enabledPlans)
    : [];

  return {
    p2pMode,
    baseProfitPct,
    stepProfitPct,
    capitalArs,
    quietHoursEnabled,
    quietStartArt,
    quietEndArt,
    useMyPlatforms,
    selectedBanks,
    selectedExchanges,
    enabledPlans,
  };
}

export function validateAlertPreferencesInput(
  raw: unknown,
  base: WhatsappAlertPreferences = DEFAULT_WHATSAPP_ALERT_PREFERENCES,
):
  | { ok: true; preferences: WhatsappAlertPreferences }
  | { ok: false; error: string } {
  const safeBase = normalizeAlertPreferences(base);
  if (raw === undefined || raw === null) {
    return { ok: true, preferences: safeBase };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      error: 'Formato inválido en las preferencias de alerta.',
    };
  }

  const obj = raw as Record<string, unknown>;

  let p2pMode: WhatsappAlertP2pMode = safeBase.p2pMode;
  if (obj.p2pMode !== undefined) {
    if (obj.p2pMode !== 'with_p2p' && obj.p2pMode !== 'without_p2p') {
      return {
        ok: false,
        error: 'Modo P2P inválido. Elegí Con P2P o Solo sin P2P.',
      };
    }
    p2pMode = obj.p2pMode;
  }

  let baseProfitPct = safeBase.baseProfitPct;
  if (obj.baseProfitPct !== undefined) {
    if (
      typeof obj.baseProfitPct !== 'number' ||
      !Number.isFinite(obj.baseProfitPct) ||
      obj.baseProfitPct < ALERT_MIN_PROFIT_PCT ||
      obj.baseProfitPct > ALERT_MAX_PROFIT_PCT
    ) {
      return {
        ok: false,
        error: `El umbral mínimo debe estar entre ${ALERT_MIN_PROFIT_PCT.toString().replace('.', ',')} % y ${ALERT_MAX_PROFIT_PCT} %.`,
      };
    }
    baseProfitPct = Math.round(obj.baseProfitPct * 100) / 100;
  }

  let stepProfitPct = safeBase.stepProfitPct;
  if (obj.stepProfitPct !== undefined) {
    if (
      typeof obj.stepProfitPct !== 'number' ||
      !Number.isFinite(obj.stepProfitPct) ||
      obj.stepProfitPct < ALERT_MIN_STEP_PCT ||
      obj.stepProfitPct > ALERT_MAX_STEP_PCT
    ) {
      return {
        ok: false,
        error: `El escalón de suba debe estar entre ${ALERT_MIN_STEP_PCT.toString().replace('.', ',')} % y ${ALERT_MAX_STEP_PCT} %.`,
      };
    }
    stepProfitPct = Math.round(obj.stepProfitPct * 100) / 100;
  }

  let capitalArs = safeBase.capitalArs;
  if (obj.capitalArs !== undefined) {
    if (
      typeof obj.capitalArs !== 'number' ||
      !Number.isFinite(obj.capitalArs) ||
      obj.capitalArs < ALERT_MIN_CAPITAL_ARS ||
      obj.capitalArs > ALERT_MAX_CAPITAL_ARS
    ) {
      return {
        ok: false,
        error:
          'El capital de referencia debe estar entre $ 1.000 y $ 500.000.000 ARS.',
      };
    }
    capitalArs = Math.round(obj.capitalArs);
  }

  let quietHoursEnabled = safeBase.quietHoursEnabled;
  if (obj.quietHoursEnabled !== undefined) {
    if (typeof obj.quietHoursEnabled !== 'boolean') {
      return { ok: false, error: 'Valor inválido para horario silencioso.' };
    }
    quietHoursEnabled = obj.quietHoursEnabled;
  }

  let quietStartArt = safeBase.quietStartArt;
  if (obj.quietStartArt !== undefined) {
    const parsed = normalizeArtTime(obj.quietStartArt);
    if (!parsed) {
      return {
        ok: false,
        error: 'Ingresá una hora de inicio válida (HH:MM ART).',
      };
    }
    quietStartArt = parsed;
  }

  let quietEndArt = safeBase.quietEndArt;
  if (obj.quietEndArt !== undefined) {
    const parsed = normalizeArtTime(obj.quietEndArt);
    if (!parsed) {
      return {
        ok: false,
        error: 'Ingresá una hora de fin válida (HH:MM ART).',
      };
    }
    quietEndArt = parsed;
  }

  if (quietHoursEnabled && quietStartArt === quietEndArt) {
    return {
      ok: false,
      error: 'El inicio y fin del horario silencioso no pueden ser iguales.',
    };
  }

  let useMyPlatforms = safeBase.useMyPlatforms;
  if (obj.useMyPlatforms !== undefined) {
    if (typeof obj.useMyPlatforms !== 'boolean') {
      return { ok: false, error: 'Valor inválido para filtro de plataformas.' };
    }
    useMyPlatforms = obj.useMyPlatforms;
  }

  let selectedBanks: string[] | null = null;
  let selectedExchanges: string[] | null = null;
  let enabledPlans: string[] = [];

  if (useMyPlatforms) {
    if (obj.selectedBanks === undefined) {
      selectedBanks = safeBase.selectedBanks;
    } else if (obj.selectedBanks === null) {
      selectedBanks = null;
    } else if (Array.isArray(obj.selectedBanks)) {
      selectedBanks = sanitizePlatformSlugList(obj.selectedBanks);
    } else {
      return { ok: false, error: 'Lista de bancos inválida.' };
    }

    if (obj.selectedExchanges === undefined) {
      selectedExchanges = safeBase.selectedExchanges;
    } else if (obj.selectedExchanges === null) {
      selectedExchanges = null;
    } else if (Array.isArray(obj.selectedExchanges)) {
      selectedExchanges = sanitizePlatformSlugList(obj.selectedExchanges);
    } else {
      return { ok: false, error: 'Lista de exchanges inválida.' };
    }

    if (obj.enabledPlans === undefined) {
      enabledPlans = safeBase.enabledPlans;
    } else if (Array.isArray(obj.enabledPlans)) {
      enabledPlans = sanitizePlatformSlugList(obj.enabledPlans);
    } else {
      return { ok: false, error: 'Lista de planes inválida.' };
    }

    if (
      (selectedBanks !== null && selectedBanks.length === 0) ||
      (selectedExchanges !== null && selectedExchanges.length === 0)
    ) {
      return {
        ok: false,
        error:
          'Seleccioná al menos 1 banco y 1 exchange en Mis plataformas para activar este filtro.',
      };
    }
  }

  return {
    ok: true,
    preferences: {
      p2pMode,
      baseProfitPct,
      stepProfitPct,
      capitalArs,
      quietHoursEnabled,
      quietStartArt,
      quietEndArt,
      useMyPlatforms,
      selectedBanks,
      selectedExchanges,
      enabledPlans,
    },
  };
}

function sameNullableSlugArray(
  a: string[] | null,
  b: string[] | null,
): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((item) => setB.has(item));
}

export function haveAlertEvaluationRulesChanged(
  prev: WhatsappAlertPreferences,
  next: WhatsappAlertPreferences,
): boolean {
  if (prev.p2pMode !== next.p2pMode) return true;
  if (Math.abs(prev.baseProfitPct - next.baseProfitPct) > 1e-9) return true;
  if (Math.abs(prev.stepProfitPct - next.stepProfitPct) > 1e-9) return true;
  if (prev.capitalArs !== next.capitalArs) return true;
  if (prev.useMyPlatforms !== next.useMyPlatforms) return true;
  if (!sameNullableSlugArray(prev.selectedBanks, next.selectedBanks))
    return true;
  if (!sameNullableSlugArray(prev.selectedExchanges, next.selectedExchanges)) {
    return true;
  }
  if (!sameNullableSlugArray(prev.enabledPlans, next.enabledPlans)) return true;
  return false;
}

function parseArtMinutes(hhmm: string): number | null {
  const normalized = normalizeArtTime(hhmm);
  if (!normalized) return null;
  const [hStr, mStr] = normalized.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function isWithinQuietHoursArt(
  nowMs: number,
  startArt: string,
  endArt: string,
): boolean {
  const startMinutes = parseArtMinutes(startArt);
  const endMinutes = parseArtMinutes(endArt);
  if (
    startMinutes === null ||
    endMinutes === null ||
    startMinutes === endMinutes
  ) {
    return false;
  }
  const { minutesOfDay } = getBuenosAiresClockParts(nowMs);
  if (startMinutes < endMinutes) {
    return minutesOfDay >= startMinutes && minutesOfDay < endMinutes;
  }
  return minutesOfDay >= startMinutes || minutesOfDay < endMinutes;
}

export function toPublicAlertSubscriber(
  subscriber: WhatsappAlertSubscriber,
): WhatsappAlertPublicSubscriber {
  const provider =
    subscriber.provider === 'callmebot' ? 'callmebot' : 'green_api';
  const isGreen = provider === 'green_api';
  return {
    id: subscriber.id,
    label: subscriber.label,
    provider,
    isGroupChat: isGreen ? isGreenApiGroupChatId(subscriber.phone) : false,
    greenApiInstanceId: isGreen
      ? (subscriber.greenApiInstanceId ?? null)
      : null,
    maskedPhone: isGreen
      ? maskGreenApiTarget(subscriber.phone)
      : maskWhatsappPhone(subscriber.phone),
    maskedApiKey: maskApiKey(subscriber.apiKey),
    enabled: subscriber.enabled,
    createdAt: subscriber.createdAt,
    preferences: normalizeAlertPreferences(subscriber.preferences),
    lastAlertState: subscriber.lastAlertState,
    lastAlertTier: subscriber.lastAlertTier,
    lastNotifiedAt: subscriber.lastNotifiedAt,
    lastNotifiedPct: subscriber.lastNotifiedPct,
    lastEvent: subscriber.lastEvent,
    lastError: subscriber.lastError,
    aboveSinceAt: subscriber.aboveSinceAt ?? null,
  };
}

export function buildCallMeBotUrl(
  phone: string,
  apiKey: string,
  text: string,
): string {
  const cleanPhone = normalizeWhatsappPhone(phone) ?? phone.replace(/\D/g, '');
  return `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
    cleanPhone,
  )}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(apiKey)}`;
}

const CALLMEBOT_ERROR_PATTERN =
  /\b(error|invalid|apikey\s+is\s+invalid|not\s+authorized|blocked|failed|phone\s+number\s+is\s+not)\b/i;

export function isCallMeBotResponseOk(
  status: number,
  bodyText: string,
): { ok: boolean; error?: string } {
  if (status < 200 || status >= 300) {
    return { ok: false, error: `HTTP ${status}` };
  }
  const clean = bodyText
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (CALLMEBOT_ERROR_PATTERN.test(clean)) {
    return {
      ok: false,
      error: clean.slice(0, 140) || 'Respuesta inválida de CallMeBot',
    };
  }
  return { ok: true };
}

/**
 * Calcula el escalón entero de rentabilidad a partir de `basePct` (0,5 %)
 * en saltos de `stepPct` (0,3 %):
 * - < 0,50 % -> null
 * - [0,50 %, 0,80 %) -> 0
 * - [0,80 %, 1,10 %) -> 1
 * - [1,10 %, 1,40 %) -> 2
 */
export function computeProfitTier(
  profitPct: number,
  basePct = ALERT_BASE_PROFIT_PCT,
  stepPct = ALERT_STEP_PROFIT_PCT,
): number | null {
  if (!Number.isFinite(profitPct) || profitPct + 1e-9 < basePct) {
    return null;
  }
  return Math.max(0, Math.floor((profitPct - basePct + 1e-9) / stepPct));
}

export function tierThresholdPct(
  tierIndex: number,
  basePct = ALERT_BASE_PROFIT_PCT,
  stepPct = ALERT_STEP_PROFIT_PCT,
): number {
  return Math.round((basePct + tierIndex * stepPct) * 100) / 100;
}

function describeOpportunityNetwork(opp: ArbitrageOpportunity): string {
  const coin = opp.stablecoin ?? 'USDT';
  if (opp.cryptoTransferType === 'same_platform') {
    return 'Misma plataforma';
  }
  if (opp.cryptoTransferType === 'internal') {
    return 'Interna (gratis)';
  }
  if (opp.transferNetwork) {
    const label = getNetworkDisplayLabel(opp.transferNetwork);
    const feeText =
      opp.totalTransferFeeUsdt <= 0
        ? 'gratis'
        : `${opp.totalTransferFeeUsdt.toFixed(2)} ${coin}`;
    return `${label} (${feeText})`;
  }
  return 'Red a confirmar';
}

const BA_SHORT_TIME_FORMATTER = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const ARS_ROUNDED_FORMATTER = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function formatShortArtTime(nowMs: number): string {
  const date = new Date(nowMs);
  if (Number.isNaN(date.getTime())) return '—';
  return `${BA_SHORT_TIME_FORMATTER.format(date)} ART`;
}

function formatArsRounded(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return ARS_ROUNDED_FORMATTER.format(Math.round(value));
}

function formatSignedArsRounded(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const rounded = Math.round(value);
  const absFormatted = ARS_ROUNDED_FORMATTER.format(Math.abs(rounded));
  if (rounded > 0) return `+${absFormatted}`;
  if (rounded < 0) return `-${absFormatted}`;
  return absFormatted;
}

function formatRouteSummaryLine(opp: ArbitrageOpportunity): string {
  const coin = opp.stablecoin ?? 'USDT';
  if (opp.isEstimated || opp.buyUsdt.isEstimated) {
    const rateText =
      opp.buyUsdt.totalAsk > 0
        ? (1 / opp.buyUsdt.totalAsk).toFixed(4).replace('.', ',')
        : null;
    return `${opp.bank.name} → ${opp.buyUsdt.name} (${coin} · Estimado${rateText ? ` ~${rateText}` : ''}) → ${opp.sellUsdt.name} · ${describeOpportunityNetwork(opp)} · confirmar tasa en app`;
  }
  return `${opp.bank.name} → ${opp.buyUsdt.name} (${coin}) → ${opp.sellUsdt.name} · ${describeOpportunityNetwork(opp)}`;
}

function formatRouteBlock(
  label: string,
  opp: ArbitrageOpportunity | null,
  sameAsMain = false,
): string {
  if (sameAsMain) {
    return `*${label}:* misma vuelta (sin P2P ya es la mejor)`;
  }
  if (!opp) {
    return `*${label}:* sin vueltas operables`;
  }
  return `*${label}:* *${formatPct(opp.profitPct)}* (${formatSignedArsRounded(opp.netProfitArs)})\n${formatRouteSummaryLine(opp)}`;
}

function formatDroppedRouteLine(
  label: string,
  opp: ArbitrageOpportunity | null,
  sameAsMain = false,
): string {
  if (sameAsMain) {
    return `*${label}:* misma vuelta`;
  }
  if (!opp) {
    return `*${label}:* sin vueltas operables`;
  }
  const estSuffix =
    opp.isEstimated || opp.buyUsdt.isEstimated ? ' (Estimado)' : '';
  return `*${label}:* ${formatPct(opp.profitPct)} (${formatSignedArsRounded(opp.netProfitArs)}) · ${opp.bank.name} → ${opp.buyUsdt.name} → ${opp.sellUsdt.name}${estSuffix}`;
}

function parseTimestampMs(iso: string | null | undefined): number | null {
  if (typeof iso !== 'string' || !iso.trim()) return null;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatPositiveDuration(elapsedMs: number): string {
  const totalMinutes = Math.max(1, Math.floor(elapsedMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 1 && minutes > 0) {
    return `${hours} h ${minutes} min`;
  }
  if (hours >= 1) {
    return `${hours} h`;
  }
  return `${minutes} min`;
}

function buildPositiveHeader(
  event: WhatsappAlertEventType,
  currentThreshold: number,
  timeText: string,
  positiveDurationMs: number | null,
): string {
  if (event === 'step_up') {
    return `📈 *Subió sobre ${formatPct(currentThreshold)}* · ${timeText}`;
  }
  if (event === 'still_above') {
    if (
      typeof positiveDurationMs === 'number' &&
      Number.isFinite(positiveDurationMs) &&
      positiveDurationMs >= 60_000
    ) {
      return `⏱️ *Sigue positivo (${formatPositiveDuration(positiveDurationMs)})* · ${timeText}`;
    }
    return `⏱️ *Sigue positivo* · ${timeText}`;
  }
  return `🚀 *Oportunidad de arbitraje* · ${timeText}`;
}

export function formatWhatsappAlertMessage(params: {
  event: WhatsappAlertEventType;
  opportunity: ArbitrageOpportunity | null;
  nonP2pOpportunity?: ArbitrageOpportunity | null;
  tierIndex: number | null;
  preferences?: Partial<WhatsappAlertPreferences> | null;
  nowMs?: number;
  pageUrl?: string;
  positiveDurationMs?: number | null;
}): string {
  const {
    event,
    opportunity,
    nonP2pOpportunity = null,
    tierIndex,
    preferences = null,
    nowMs = Date.now(),
    pageUrl = DEFAULT_FINANZAS_PAGE_URL,
    positiveDurationMs = null,
  } = params;
  const prefs = normalizeAlertPreferences(preferences);
  const timeText = formatShortArtTime(nowMs);
  const mainOpp =
    prefs.p2pMode === 'without_p2p'
      ? (nonP2pOpportunity ?? opportunity)
      : opportunity;
  const capitalText = formatArsRounded(mainOpp?.capitalArs ?? prefs.capitalArs);
  const hasPlatformFilter =
    prefs.useMyPlatforms &&
    (prefs.selectedBanks !== null ||
      prefs.selectedExchanges !== null ||
      prefs.enabledPlans.length > 0);
  const metaLine = hasPlatformFilter
    ? `Capital: ${capitalText} · Mis plataformas`
    : `Capital: ${capitalText}`;

  if (prefs.p2pMode === 'without_p2p') {
    if (event === 'dropped_below') {
      return [
        `📉 *Bajó de ${formatPct(prefs.baseProfitPct)}* · ${timeText}`,
        metaLine,
        '',
        formatDroppedRouteLine('Sin P2P', mainOpp),
        '',
        pageUrl,
      ].join('\n');
    }

    const opp = mainOpp!;
    const currentThreshold = tierThresholdPct(
      tierIndex ?? 0,
      prefs.baseProfitPct,
      prefs.stepProfitPct,
    );
    const header = buildPositiveHeader(
      event,
      currentThreshold,
      timeText,
      positiveDurationMs,
    );

    return [
      header,
      metaLine,
      '',
      formatRouteBlock('Sin P2P', opp),
      '',
      pageUrl,
    ].join('\n');
  }

  const nonP2pSameAsMain = Boolean(
    opportunity && nonP2pOpportunity && nonP2pOpportunity.id === opportunity.id,
  );

  if (event === 'dropped_below') {
    return [
      `📉 *Bajó de ${formatPct(prefs.baseProfitPct)}* · ${timeText}`,
      metaLine,
      '',
      formatDroppedRouteLine('Con P2P', opportunity),
      formatDroppedRouteLine('Sin P2P', nonP2pOpportunity, nonP2pSameAsMain),
      '',
      pageUrl,
    ].join('\n');
  }

  const opp = opportunity!;
  const currentThreshold = tierThresholdPct(
    tierIndex ?? 0,
    prefs.baseProfitPct,
    prefs.stepProfitPct,
  );
  const header = buildPositiveHeader(
    event,
    currentThreshold,
    timeText,
    positiveDurationMs,
  );

  return [
    header,
    metaLine,
    '',
    formatRouteBlock('Con P2P', opp),
    '',
    formatRouteBlock('Sin P2P', nonP2pOpportunity, nonP2pSameAsMain),
    '',
    pageUrl,
  ].join('\n');
}

function formatRuleSummaryForWhatsapp(prefs: WhatsappAlertPreferences): string {
  const modeLabel =
    prefs.p2pMode === 'without_p2p' ? 'Solo sin P2P' : 'Con P2P';
  const extras: string[] = [];
  if (prefs.quietHoursEnabled) {
    extras.push(`silencio ${prefs.quietStartArt}–${prefs.quietEndArt} ART`);
  }
  if (prefs.useMyPlatforms) {
    extras.push('Mis plataformas');
  }
  const suffix = extras.length > 0 ? ` · ${extras.join(' · ')}` : '';
  return `Regla: ${modeLabel} · ≥ ${formatPct(prefs.baseProfitPct)} (+${formatPct(prefs.stepProfitPct, false)}) · ${formatArsRounded(prefs.capitalArs)}${suffix}`;
}

export function formatWhatsappTestMessage(
  label: string,
  isWelcome = false,
  pageUrl = DEFAULT_FINANZAS_PAGE_URL,
  rawPreferences?: Partial<WhatsappAlertPreferences> | null,
): string {
  const prefs = normalizeAlertPreferences(rawPreferences);
  const greeting = label ? `Hola ${label}, ` : '';
  const modeText =
    prefs.p2pMode === 'without_p2p' ? 'solo sin P2P' : 'con y sin P2P';

  if (isWelcome) {
    const lines = [
      '✅ *Alertas activadas*',
      `${greeting ? `${greeting}revisamos` : 'Revisamos'} cada ${ALERT_CHECK_INTERVAL_MINUTES} min la mejor vuelta con ${formatArsRounded(prefs.capitalArs)} (${modeText}).`,
      `Te avisamos al superar ${formatPct(prefs.baseProfitPct)}, en cada suba de +${formatPct(prefs.stepProfitPct, false)}, cada ${ALERT_REMINDER_INTERVAL_MINUTES} min si sigue positivo y si vuelve a bajar.`,
    ];
    if (prefs.quietHoursEnabled || prefs.useMyPlatforms) {
      const extras: string[] = [];
      if (prefs.quietHoursEnabled) {
        extras.push(
          `Silencio: ${prefs.quietStartArt}–${prefs.quietEndArt} ART`,
        );
      }
      if (prefs.useMyPlatforms) {
        extras.push('Filtro: Mis plataformas');
      }
      lines.push(extras.join(' · '));
    }
    lines.push('', pageUrl);
    return lines.join('\n');
  }
  return [
    '✅ *Prueba de alerta*',
    `${greeting ? `${greeting}tus` : 'Tus'} alertas de Arbitraje Financiero están funcionando bien.`,
    formatRuleSummaryForWhatsapp(prefs),
    '',
    pageUrl,
  ].join('\n');
}

/**
 * Máquina de estados anti-spam por suscriptor:
 * - Evalúa según las preferencias del usuario (Con P2P / Solo sin P2P, umbral mínimo %, escalón +%, horario silencioso ART).
 * - En modo Con P2P, cada aviso muestra Con P2P y Sin P2P como referencia rápida; en Solo sin P2P, muestra únicamente Sin P2P.
 */
export function evaluateSubscriberAlert(params: {
  subscriber: WhatsappAlertSubscriber;
  bestOpportunity: ArbitrageOpportunity | null;
  bestNonP2pOpportunity?: ArbitrageOpportunity | null;
  nowMs?: number;
  pageUrl?: string;
}): WhatsappAlertDecision {
  const {
    subscriber,
    bestOpportunity,
    bestNonP2pOpportunity = null,
    nowMs = Date.now(),
    pageUrl = DEFAULT_FINANZAS_PAGE_URL,
  } = params;
  const prefs = normalizeAlertPreferences(subscriber.preferences);

  if (!subscriber.enabled) {
    return {
      shouldSend: false,
      event: null,
      message: null,
      nextState: subscriber.lastAlertState,
      nextTier: subscriber.lastAlertTier,
      notifiedPct: null,
      nextAboveSinceAt: subscriber.aboveSinceAt ?? null,
    };
  }

  if (
    prefs.quietHoursEnabled &&
    isWithinQuietHoursArt(nowMs, prefs.quietStartArt, prefs.quietEndArt)
  ) {
    return {
      shouldSend: false,
      event: null,
      message: null,
      nextState: subscriber.lastAlertState,
      nextTier: subscriber.lastAlertTier,
      notifiedPct: null,
      nextAboveSinceAt: subscriber.aboveSinceAt ?? null,
    };
  }

  const primaryOpportunity =
    prefs.p2pMode === 'without_p2p'
      ? (bestNonP2pOpportunity ??
        (bestOpportunity && !bestOpportunity.isP2pRoute
          ? bestOpportunity
          : null))
      : bestOpportunity;

  const profitPct =
    primaryOpportunity && Number.isFinite(primaryOpportunity.profitPct)
      ? primaryOpportunity.profitPct
      : null;
  const currentTier =
    profitPct !== null
      ? computeProfitTier(profitPct, prefs.baseProfitPct, prefs.stepProfitPct)
      : null;

  if (subscriber.lastAlertState === 'below') {
    if (currentTier !== null && primaryOpportunity) {
      return {
        shouldSend: true,
        event: 'crossed_above',
        message: formatWhatsappAlertMessage({
          event: 'crossed_above',
          opportunity: bestOpportunity,
          nonP2pOpportunity: bestNonP2pOpportunity,
          tierIndex: currentTier,
          preferences: prefs,
          nowMs,
          pageUrl,
        }),
        nextState: 'above',
        nextTier: currentTier,
        notifiedPct: profitPct,
        nextAboveSinceAt: new Date(nowMs).toISOString(),
      };
    }
    return {
      shouldSend: false,
      event: null,
      message: null,
      nextState: 'below',
      nextTier: null,
      notifiedPct: null,
      nextAboveSinceAt: null,
    };
  }

  // subscriber.lastAlertState === 'above'
  const aboveSinceMs = parseTimestampMs(subscriber.aboveSinceAt);
  const lastNotifiedMs = parseTimestampMs(subscriber.lastNotifiedAt);
  const existingAboveSinceIso =
    aboveSinceMs !== null
      ? new Date(aboveSinceMs).toISOString()
      : lastNotifiedMs !== null
        ? new Date(lastNotifiedMs).toISOString()
        : null;

  if (currentTier === null || !primaryOpportunity) {
    return {
      shouldSend: true,
      event: 'dropped_below',
      message: formatWhatsappAlertMessage({
        event: 'dropped_below',
        opportunity: bestOpportunity,
        nonP2pOpportunity: bestNonP2pOpportunity,
        tierIndex: null,
        preferences: prefs,
        nowMs,
        pageUrl,
      }),
      nextState: 'below',
      nextTier: null,
      notifiedPct: profitPct,
      nextAboveSinceAt: null,
    };
  }

  const previousTier = subscriber.lastAlertTier ?? 0;
  if (currentTier > previousTier) {
    return {
      shouldSend: true,
      event: 'step_up',
      message: formatWhatsappAlertMessage({
        event: 'step_up',
        opportunity: bestOpportunity,
        nonP2pOpportunity: bestNonP2pOpportunity,
        tierIndex: currentTier,
        preferences: prefs,
        nowMs,
        pageUrl,
      }),
      nextState: 'above',
      nextTier: currentTier,
      notifiedPct: profitPct,
      nextAboveSinceAt: existingAboveSinceIso ?? new Date(nowMs).toISOString(),
    };
  }

  if (
    lastNotifiedMs !== null &&
    nowMs - lastNotifiedMs >= ALERT_REMINDER_INTERVAL_MS
  ) {
    const resolvedAboveSinceMs = aboveSinceMs ?? lastNotifiedMs;
    const positiveDurationMs = Math.max(
      nowMs - lastNotifiedMs,
      nowMs - resolvedAboveSinceMs,
    );
    return {
      shouldSend: true,
      event: 'still_above',
      message: formatWhatsappAlertMessage({
        event: 'still_above',
        opportunity: bestOpportunity,
        nonP2pOpportunity: bestNonP2pOpportunity,
        tierIndex: currentTier,
        preferences: prefs,
        nowMs,
        pageUrl,
        positiveDurationMs,
      }),
      nextState: 'above',
      nextTier: previousTier,
      notifiedPct: profitPct,
      nextAboveSinceAt:
        existingAboveSinceIso ?? new Date(lastNotifiedMs).toISOString(),
    };
  }

  return {
    shouldSend: false,
    event: null,
    message: null,
    nextState: 'above',
    nextTier: previousTier,
    notifiedPct: null,
    nextAboveSinceAt: existingAboveSinceIso,
  };
}

function selectBestForOptions(
  snapshot: MarketSnapshot,
  includeP2p: boolean,
  prefs: WhatsappAlertPreferences,
): ArbitrageOpportunity | null {
  const opportunities = computeArbitrageOpportunities({
    officialUsd: snapshot.officialUsd,
    usdtUsd: snapshot.usdtUsd,
    usdtArs: snapshot.usdtArs,
    usdtFees: snapshot.usdtFees,
    usdcUsd: snapshot.usdcUsd ?? [],
    usdcArs: snapshot.usdcArs ?? [],
    usdcFees: snapshot.usdcFees ?? {},
    options: {
      capitalArs: prefs.capitalArs,
      includeP2p,
      onlyOperableNow: true,
      includeIncompatible: false,
      selectedBanks:
        prefs.useMyPlatforms && prefs.selectedBanks !== null
          ? prefs.selectedBanks
          : undefined,
      selectedExchanges:
        prefs.useMyPlatforms && prefs.selectedExchanges !== null
          ? prefs.selectedExchanges
          : undefined,
      enabledPlans: prefs.useMyPlatforms ? prefs.enabledPlans : [],
      maxResults: 10,
    },
  });
  return opportunities.find((o) => o.isOperable) ?? null;
}

export function selectBestAlertOpportunitiesForPreferences(
  snapshot: MarketSnapshot,
  rawPreferences?: Partial<WhatsappAlertPreferences> | null,
): {
  withP2p: ArbitrageOpportunity | null;
  withoutP2p: ArbitrageOpportunity | null;
} {
  const prefs = normalizeAlertPreferences(rawPreferences);
  const withoutP2p = selectBestForOptions(snapshot, false, prefs);
  if (prefs.p2pMode === 'without_p2p') {
    return {
      withP2p: null,
      withoutP2p,
    };
  }
  return {
    withP2p: selectBestForOptions(snapshot, true, prefs),
    withoutP2p,
  };
}

export function selectBestAlertOpportunity(
  snapshot: MarketSnapshot,
): ArbitrageOpportunity | null {
  return selectBestForOptions(
    snapshot,
    true,
    DEFAULT_WHATSAPP_ALERT_PREFERENCES,
  );
}

export function selectBestNonP2pAlertOpportunity(
  snapshot: MarketSnapshot,
): ArbitrageOpportunity | null {
  return selectBestForOptions(
    snapshot,
    false,
    DEFAULT_WHATSAPP_ALERT_PREFERENCES,
  );
}

export function selectBestAlertOpportunities(snapshot: MarketSnapshot): {
  withP2p: ArbitrageOpportunity | null;
  withoutP2p: ArbitrageOpportunity | null;
} {
  return selectBestAlertOpportunitiesForPreferences(
    snapshot,
    DEFAULT_WHATSAPP_ALERT_PREFERENCES,
  );
}
