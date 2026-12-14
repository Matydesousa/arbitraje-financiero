import { computeArbitrageOpportunities } from './arbitrage';
import {
  formatArs,
  formatBuenosAiresDateTime,
  formatPct,
  formatSignedArs,
} from './format';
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
    return 'Misma plataforma ($ 0)';
  }
  if (opp.cryptoTransferType === 'internal') {
    return 'Transferencia interna ($ 0)';
  }
  if (opp.transferNetwork) {
    const label = getNetworkDisplayLabel(opp.transferNetwork);
    const feeText =
      opp.totalTransferFeeUsdt <= 0
        ? 'bonificada ($ 0)'
        : `${opp.totalTransferFeeUsdt.toFixed(2)} ${coin}`;
    return `${label} (${feeText})`;
  }
  return 'Red sin confirmar';
}

export function formatWhatsappAlertMessage(params: {
  event: WhatsappAlertEventType;
  opportunity: ArbitrageOpportunity | null;
  tierIndex: number | null;
  nowMs?: number;
  pageUrl?: string;
}): string {
  const {
    event,
    opportunity,
    tierIndex,
    nowMs = Date.now(),
    pageUrl = DEFAULT_FINANZAS_PAGE_URL,
  } = params;
  const timeText = formatBuenosAiresDateTime(nowMs);

  if (event === 'dropped_below') {
    const currentText = opportunity
      ? `${formatPct(opportunity.profitPct)} (${opportunity.bank.name} -> ${opportunity.buyUsdt.name} -> ${opportunity.sellUsdt.name})`
      : 'sin vueltas operables en este momento';
    return [
      `Alerta Finanzas (${timeText})`,
      `La rentabilidad bajo de +${ALERT_BASE_PROFIT_PCT.toFixed(2).replace('.', ',')} % para ${formatArs(ALERT_CAPITAL_ARS)}.`,
      `Estado actual: ${currentText}.`,
      `Volveremos a avisarte cuando vuelva a superar +${ALERT_BASE_PROFIT_PCT.toFixed(2).replace('.', ',')} %.`,
      `Ver panel: ${pageUrl}`,
    ].join('\n');
  }

  const opp = opportunity!;
  const coin = opp.stablecoin ?? 'USDT';
  const nextThreshold = tierThresholdPct((tierIndex ?? 0) + 1);
  const currentThreshold = tierThresholdPct(tierIndex ?? 0);
  const p2pTag = opp.isP2pRoute ? ' [P2P]' : '';
  const header =
    event === 'step_up'
      ? `Subio el rendimiento (supero ${formatPct(currentThreshold)})`
      : `Alerta Finanzas (>= ${formatPct(ALERT_BASE_PROFIT_PCT)})`;

  return [
    `${header} · ${timeText}`,
    `Rendimiento: ${formatPct(opp.profitPct)} (${formatSignedArs(opp.netProfitArs)}) con ${formatArs(opp.capitalArs)}`,
    `Vuelta: ${opp.bank.name} -> ${opp.buyUsdt.name} (${coin}) -> ${opp.sellUsdt.name}${p2pTag}`,
    `Red: ${describeOpportunityNetwork(opp)}`,
    `Proximo aviso si supera ${formatPct(nextThreshold)} o baja de ${formatPct(ALERT_BASE_PROFIT_PCT)}.`,
    `Ver panel: ${pageUrl}`,
  ].join('\n');
}

export function formatWhatsappTestMessage(
  label: string,
  isWelcome = false,
  pageUrl = DEFAULT_FINANZAS_PAGE_URL,
): string {
  const prefix = label ? `Hola ${label}: ` : '';
  if (isWelcome) {
    return [
      `${prefix}Alertas de Finanzas activadas.`,
      `Evaluaremos cada ${ALERT_CHECK_INTERVAL_MINUTES} min la mejor vuelta operable con ${formatArs(ALERT_CAPITAL_ARS)} (incluyendo P2P).`,
      `Avisos al superar +0,50 %, en cada suba de +0,30 % (+0,80 %, +1,10 %...) y al bajar de +0,50 %.`,
      `Panel: ${pageUrl}`,
    ].join('\n');
  }
  return [
    `${prefix}Mensaje de prueba de Arbitraje Financiero.`,
    `Tu suscripcion para alertas (>= +0,50 % con ${formatArs(ALERT_CAPITAL_ARS)}, incluye P2P) esta funcionando correctamente.`,
    `Panel: ${pageUrl}`,
  ].join('\n');
}

/**
 * Máquina de estados anti-spam por suscriptor:
 * - Solo dispara al cruzar >= 0,5 %, al subir de escalón (+0,3 %) o al bajar < 0,5 %.
 * - Nunca repite alertas en el mismo escalón ni si oscila sin bajar de 0,5 %.
 */
export function evaluateSubscriberAlert(params: {
  subscriber: WhatsappAlertSubscriber;
  bestOpportunity: ArbitrageOpportunity | null;
  nowMs?: number;
  pageUrl?: string;
}): WhatsappAlertDecision {
  const {
    subscriber,
    bestOpportunity,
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

export function selectBestAlertOpportunity(
  snapshot: MarketSnapshot,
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
      includeP2p: true,
      onlyOperableNow: true,
      includeIncompatible: false,
      enabledPlans: [],
      maxResults: 1,
    },
  });
  return opportunities[0] ?? null;
}
