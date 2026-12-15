import { computeArbitrageOpportunities } from './arbitrage';
import { formatPct } from './format';
import { getNetworkDisplayLabel } from './networks';
import type {
  ArbitrageOpportunity,
  MarketSnapshot,
  WhatsappAlertDecision,
  WhatsappAlertEventType,
  WhatsappAlertPublicSubscriber,
  WhatsappAlertSubscriber,
  WhatsappAlertsConfigInfo,
} from './types';

export const ALERT_CAPITAL_ARS = 1_000_000;
export const ALERT_BASE_PROFIT_PCT = 0.5;
export const ALERT_STEP_PROFIT_PCT = 0.3;
export const ALERT_CHECK_INTERVAL_MINUTES = 5;
export const ALERT_MAX_SUBSCRIBERS = 25;
export const CALLMEBOT_SETUP_URL =
  'https://www.callmebot.com/blog/free-api-whatsapp-messages/';
export const CALLMEBOT_ACTIVATION_PHRASE =
  'I allow callmebot to send me messages';
export const CALLMEBOT_BOT_PHONE_DISPLAY = '+34 644 43 38 04';
export const CALLMEBOT_BOT_PHONE_DIGITS = '34644433804';
export const CALLMEBOT_WHATSAPP_ACTIVATE_URL = `https://wa.me/${CALLMEBOT_BOT_PHONE_DIGITS}?text=${encodeURIComponent(
  CALLMEBOT_ACTIVATION_PHRASE,
)}`;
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
    maxSubscribers: ALERT_MAX_SUBSCRIBERS,
    setupGuideUrl: CALLMEBOT_SETUP_URL,
    activationMessage: CALLMEBOT_ACTIVATION_PHRASE,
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

export function toPublicAlertSubscriber(
  subscriber: WhatsappAlertSubscriber,
): WhatsappAlertPublicSubscriber {
  return {
    id: subscriber.id,
    label: subscriber.label,
    maskedPhone: maskWhatsappPhone(subscriber.phone),
    maskedApiKey: maskApiKey(subscriber.apiKey),
    enabled: subscriber.enabled,
    createdAt: subscriber.createdAt,
    lastAlertState: subscriber.lastAlertState,
    lastAlertTier: subscriber.lastAlertTier,
    lastNotifiedAt: subscriber.lastNotifiedAt,
    lastNotifiedPct: subscriber.lastNotifiedPct,
    lastEvent: subscriber.lastEvent,
    lastError: subscriber.lastError,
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
  return `*${label}:* ${formatPct(opp.profitPct)} (${formatSignedArsRounded(opp.netProfitArs)}) · ${opp.bank.name} → ${opp.buyUsdt.name} → ${opp.sellUsdt.name}`;
}

export function formatWhatsappAlertMessage(params: {
  event: WhatsappAlertEventType;
  opportunity: ArbitrageOpportunity | null;
  nonP2pOpportunity?: ArbitrageOpportunity | null;
  tierIndex: number | null;
  nowMs?: number;
  pageUrl?: string;
}): string {
  const {
    event,
    opportunity,
    nonP2pOpportunity = null,
    tierIndex,
    nowMs = Date.now(),
    pageUrl = DEFAULT_FINANZAS_PAGE_URL,
  } = params;
  const timeText = formatShortArtTime(nowMs);
  const capitalText = formatArsRounded(
    opportunity?.capitalArs ?? ALERT_CAPITAL_ARS,
  );
  const nonP2pSameAsMain = Boolean(
    opportunity && nonP2pOpportunity && nonP2pOpportunity.id === opportunity.id,
  );

  if (event === 'dropped_below') {
    return [
      `📉 *Bajó de ${formatPct(ALERT_BASE_PROFIT_PCT)}* · ${timeText}`,
      `Capital: ${capitalText}`,
      '',
      formatDroppedRouteLine('Con P2P', opportunity),
      formatDroppedRouteLine('Sin P2P', nonP2pOpportunity, nonP2pSameAsMain),
      '',
      pageUrl,
    ].join('\n');
  }

  const opp = opportunity!;
  const currentThreshold = tierThresholdPct(tierIndex ?? 0);
  const header =
    event === 'step_up'
      ? `📈 *Subió sobre ${formatPct(currentThreshold)}* · ${timeText}`
      : `🚀 *Oportunidad de arbitraje* · ${timeText}`;

  return [
    header,
    `Capital: ${capitalText}`,
    '',
    formatRouteBlock('Con P2P', opp),
    '',
    formatRouteBlock('Sin P2P', nonP2pOpportunity, nonP2pSameAsMain),
    '',
    pageUrl,
  ].join('\n');
}

export function formatWhatsappTestMessage(
  label: string,
  isWelcome = false,
  pageUrl = DEFAULT_FINANZAS_PAGE_URL,
): string {
  const greeting = label ? `Hola ${label}, ` : '';
  if (isWelcome) {
    return [
      '✅ *Alertas activadas*',
      `${greeting ? `${greeting}revisamos` : 'Revisamos'} cada ${ALERT_CHECK_INTERVAL_MINUTES} min la mejor vuelta con ${formatArsRounded(ALERT_CAPITAL_ARS)} (con y sin P2P).`,
      `Te avisamos al superar +0,50 %, en cada suba de +0,30 % y si vuelve a bajar.`,
      '',
      pageUrl,
    ].join('\n');
  }
  return [
    '✅ *Prueba de alerta*',
    `${greeting ? `${greeting}tus` : 'Tus'} alertas de Arbitraje Financiero están funcionando bien.`,
    '',
    pageUrl,
  ].join('\n');
}

/**
 * Máquina de estados anti-spam por suscriptor:
 * - El disparador sigue siendo únicamente la mejor vuelta con P2P (>= 0,5 %, saltos +0,3 %, bajada < 0,5 %).
 * - Cada aviso muestra el rendimiento Con P2P y Sin P2P como referencia rápida.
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

  if (!subscriber.enabled) {
    return {
      shouldSend: false,
      event: null,
      message: null,
      nextState: subscriber.lastAlertState,
      nextTier: subscriber.lastAlertTier,
    };
  }

  const profitPct =
    bestOpportunity && Number.isFinite(bestOpportunity.profitPct)
      ? bestOpportunity.profitPct
      : null;
  const currentTier = profitPct !== null ? computeProfitTier(profitPct) : null;

  if (subscriber.lastAlertState === 'below') {
    if (currentTier !== null && bestOpportunity) {
      return {
        shouldSend: true,
        event: 'crossed_above',
        message: formatWhatsappAlertMessage({
          event: 'crossed_above',
          opportunity: bestOpportunity,
          nonP2pOpportunity: bestNonP2pOpportunity,
          tierIndex: currentTier,
          nowMs,
          pageUrl,
        }),
        nextState: 'above',
        nextTier: currentTier,
      };
    }
    return {
      shouldSend: false,
      event: null,
      message: null,
      nextState: 'below',
      nextTier: null,
    };
  }

  // subscriber.lastAlertState === 'above'
  if (currentTier === null || !bestOpportunity) {
    return {
      shouldSend: true,
      event: 'dropped_below',
      message: formatWhatsappAlertMessage({
        event: 'dropped_below',
        opportunity: bestOpportunity,
        nonP2pOpportunity: bestNonP2pOpportunity,
        tierIndex: null,
        nowMs,
        pageUrl,
      }),
      nextState: 'below',
      nextTier: null,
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
        nowMs,
        pageUrl,
      }),
      nextState: 'above',
      nextTier: currentTier,
    };
  }

  return {
    shouldSend: false,
    event: null,
    message: null,
    nextState: 'above',
    nextTier: previousTier,
  };
}

function selectBestForMode(
  snapshot: MarketSnapshot,
  includeP2p: boolean,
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
      capitalArs: ALERT_CAPITAL_ARS,
      includeP2p,
      onlyOperableNow: true,
      includeIncompatible: false,
      enabledPlans: [],
      maxResults: 1,
    },
  });
  return opportunities[0] ?? null;
}

export function selectBestAlertOpportunity(
  snapshot: MarketSnapshot,
): ArbitrageOpportunity | null {
  return selectBestForMode(snapshot, true);
}

export function selectBestNonP2pAlertOpportunity(
  snapshot: MarketSnapshot,
): ArbitrageOpportunity | null {
  return selectBestForMode(snapshot, false);
}

export function selectBestAlertOpportunities(snapshot: MarketSnapshot): {
  withP2p: ArbitrageOpportunity | null;
  withoutP2p: ArbitrageOpportunity | null;
} {
  return {
    withP2p: selectBestAlertOpportunity(snapshot),
    withoutP2p: selectBestNonP2pAlertOpportunity(snapshot),
  };
}
