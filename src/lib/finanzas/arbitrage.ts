import {
  getNetworkDisplayLabel,
  getNetworkPriority,
  normalizeNetworkId,
  parseFeeNumber,
} from './networks';
import { getExchangeMeta, resolveBaseExchangeSlug } from './platforms';
import type {
  ArbitrageFilterOptions,
  ArbitrageOpportunity,
  CryptoQuote,
  CryptoTransferType,
  MarketHours,
  MarketStatus,
  NetworkTransferOption,
  OfficialUsdQuote,
  QuoteTier,
  StablecoinSymbol,
  UsdTransferCompatibility,
  UsdtFeesMap,
  UsdtNetworkFee,
} from './types';

export const STALE_THRESHOLD_SECONDS = 3600; // 1 hora
export const AGING_THRESHOLD_SECONDS = 300; // 5 minutos
export const CRYPTO_STALE_THRESHOLD_SECONDS = 300; // 5 minutos
export const CRYPTO_AGING_THRESHOLD_SECONDS = 120; // 2 minutos

export function isOfficialUsdQuoteStale(
  ageSeconds: number | null,
  upstreamStale: boolean,
): boolean {
  if (ageSeconds !== null) {
    return ageSeconds > STALE_THRESHOLD_SECONDS;
  }
  return upstreamStale;
}

const WEEKDAY_INDEX: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

function parseMinutes(hhmm: string): number | null {
  const match = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h > 23 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

const BA_MARKET_STATUS_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Argentina/Buenos_Aires',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function evaluateBuenosAiresMarketStatus(
  is24x7: boolean,
  hours: MarketHours | null,
  nowMs = Date.now(),
): { status: MarketStatus; hoursLabel: string } {
  if (is24x7) {
    return { status: 'open', hoursLabel: '24/7' };
  }

  const openStr = hours?.open ?? '10:00';
  const closeStr = hours?.close ?? '17:00';
  const hoursLabel = `${openStr}–${closeStr} ART`;

  const parts = BA_MARKET_STATUS_FORMATTER.formatToParts(new Date(nowMs));
  const weekdayPart = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const hourPart = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minutePart = Number(
    parts.find((p) => p.type === 'minute')?.value ?? '0',
  );

  const day = WEEKDAY_INDEX[weekdayPart] ?? 0;
  if (day < 1 || day > 5) {
    return { status: 'closed', hoursLabel };
  }

  const openMinutes = parseMinutes(openStr) ?? 600;
  const closeMinutes = parseMinutes(closeStr) ?? 1020;
  const currentMinutes = hourPart * 60 + minutePart;

  const isOpen = currentMinutes >= openMinutes && currentMinutes < closeMinutes;
  return {
    status: isOpen ? 'open' : 'closed',
    hoursLabel,
  };
}

export function bucketVolumeUsdt(rawVolume: number): number {
  const safe = Number.isFinite(rawVolume) ? Math.max(10, rawVolume) : 500;
  const clamped = Math.min(100_000, safe);
  if (clamped <= 1000) return Math.max(10, Math.round(clamped / 50) * 50);
  if (clamped <= 5000) return Math.round(clamped / 100) * 100;
  if (clamped <= 20000) return Math.round(clamped / 250) * 250;
  return Math.round(clamped / 500) * 500;
}

export function resolveUsdTransferCompatibility(
  buyExchange: CryptoQuote,
): UsdTransferCompatibility {
  if (buyExchange.usdDepositMethod === 'cbu_ar') return 'direct';
  if (buyExchange.usdDepositMethod === 'p2p') return 'p2p';
  return 'incompatible';
}

export interface CryptoTransferContext {
  usdtGross?: number;
  sellTotalBid?: number;
  capitalArs?: number;
  preferredNetwork?: string;
  normalizedFeesMap?: Map<string, Map<string, UsdtNetworkFee>>;
}

export interface CryptoTransferResolution {
  type: CryptoTransferType;
  network: string | null;
  feeUsdt: number;
  withdrawFeeUsdt: number;
  depositFeeUsdt: number;
  compatible: boolean;
  selectedOption: NetworkTransferOption | null;
  availableNetworks: NetworkTransferOption[];
}

function normalizeExchangeNetworkMap(
  rawMap: Record<string, UsdtNetworkFee> | undefined,
): Map<string, UsdtNetworkFee> {
  const result = new Map<string, UsdtNetworkFee>();
  if (!rawMap) return result;
  for (const [rawKey, entry] of Object.entries(rawMap)) {
    if (!entry || typeof entry !== 'object') continue;
    const canonical = normalizeNetworkId(rawKey);
    if (!canonical) continue;
    const existing = result.get(canonical);
    if (!existing) {
      result.set(canonical, entry);
      continue;
    }
    const existingVerified =
      existing.verified ?? (existing.time > 0 && existing.withdraw !== null);
    const candidateVerified =
      entry.verified ?? (entry.time > 0 && entry.withdraw !== null);
    if (
      (candidateVerified && !existingVerified) ||
      (candidateVerified === existingVerified &&
        (entry.time ?? 0) > (existing.time ?? 0))
    ) {
      result.set(canonical, entry);
    }
  }
  return result;
}

function isOriginNetworkVerified(entry: UsdtNetworkFee): boolean {
  if (entry.verified === true) return true;
  if (entry.verified === false) return false;
  return (
    entry.withdraw !== null &&
    Number.isFinite(entry.withdraw) &&
    (entry.time ?? 0) > 0
  );
}

function isDestNetworkVerified(entry: UsdtNetworkFee): boolean {
  if (entry.verified === true) return true;
  if (entry.verified === false) return false;
  return (
    entry.source === 'official_docs' ||
    entry.source === 'official_api' ||
    (entry.time ?? 0) > 0
  );
}

function resolveNewerFeeTimestamp(
  fromData: UsdtNetworkFee,
  toData: UsdtNetworkFee,
): string | null {
  if (!fromData.updatedAt && !toData.updatedAt) {
    const maxSec = Math.max(fromData.time ?? 0, toData.time ?? 0);
    return maxSec > 0 ? new Date(maxSec * 1000).toISOString() : null;
  }
  const fromMs = fromData.updatedAt
    ? Date.parse(fromData.updatedAt)
    : (fromData.time ?? 0) * 1000;
  const toMs = toData.updatedAt
    ? Date.parse(toData.updatedAt)
    : (toData.time ?? 0) * 1000;
  if (toMs > fromMs) {
    return toData.updatedAt ?? (toMs > 0 ? new Date(toMs).toISOString() : null);
  }
  return (
    fromData.updatedAt ?? (fromMs > 0 ? new Date(fromMs).toISOString() : null)
  );
}

function hasCommonEnabledNetwork(
  fromNetworks: Map<string, UsdtNetworkFee>,
  toNetworks: Map<string, UsdtNetworkFee>,
): boolean {
  if (fromNetworks.size === 0 || toNetworks.size === 0) return false;
  for (const [networkId, fromData] of fromNetworks.entries()) {
    if (fromData.withdrawEnabled === false) continue;
    const toData = toNetworks.get(networkId);
    if (toData && toData.depositEnabled !== false) return true;
  }
  return false;
}

export function resolveCryptoTransfer(
  fromSlug: string,
  toSlug: string,
  usdtFees: UsdtFeesMap,
  context: CryptoTransferContext = {},
): CryptoTransferResolution {
  const fromKey = fromSlug.toLowerCase();
  const toKey = toSlug.toLowerCase();

  if (fromKey === toKey) {
    return {
      type: 'same_platform',
      network: null,
      feeUsdt: 0,
      withdrawFeeUsdt: 0,
      depositFeeUsdt: 0,
      compatible: true,
      selectedOption: null,
      availableNetworks: [],
    };
  }

  const fromMeta = getExchangeMeta(fromKey);
  const toMeta = getExchangeMeta(toKey);
  if (
    fromMeta.internalGroup &&
    toMeta.internalGroup &&
    fromMeta.internalGroup === toMeta.internalGroup
  ) {
    return {
      type: 'internal',
      network: 'Interna',
      feeUsdt: 0,
      withdrawFeeUsdt: 0,
      depositFeeUsdt: 0,
      compatible: true,
      selectedOption: null,
      availableNetworks: [],
    };
  }

  const fromNetworks =
    context.normalizedFeesMap?.get(fromKey) ??
    normalizeExchangeNetworkMap(
      usdtFees[fromKey] ?? usdtFees[resolveBaseExchangeSlug(fromKey)],
    );
  const toNetworks =
    context.normalizedFeesMap?.get(toKey) ??
    normalizeExchangeNetworkMap(
      usdtFees[toKey] ?? usdtFees[resolveBaseExchangeSlug(toKey)],
    );

  if (fromNetworks.size === 0 || toNetworks.size === 0) {
    return {
      type: 'incompatible',
      network: null,
      feeUsdt: 0,
      withdrawFeeUsdt: 0,
      depositFeeUsdt: 0,
      compatible: false,
      selectedOption: null,
      availableNetworks: [],
    };
  }

  const availableNetworks: NetworkTransferOption[] = [];

  for (const [networkId, fromData] of fromNetworks.entries()) {
    const toData = toNetworks.get(networkId);
    if (!toData) continue;

    const withdrawEnabled = fromData.withdrawEnabled !== false;
    const depositEnabled = toData.depositEnabled !== false;
    if (!withdrawEnabled || !depositEnabled) continue;

    const withdrawFeeUsdt = parseFeeNumber(fromData.withdraw);
    const depositFeeUsdt =
      toData.depositFee === undefined ? 0 : parseFeeNumber(toData.depositFee);

    const hasKnownCost = withdrawFeeUsdt !== null && depositFeeUsdt !== null;
    const safeWithdraw = withdrawFeeUsdt ?? 0;
    const safeDeposit = depositFeeUsdt ?? 0;
    const totalFeeUsdt = hasKnownCost ? safeWithdraw + safeDeposit : 0;

    const verified =
      hasKnownCost &&
      isOriginNetworkVerified(fromData) &&
      isDestNetworkVerified(toData);

    const isBonified = verified && hasKnownCost && totalFeeUsdt === 0;

    const minWithdrawUsdt =
      fromData.minWithdrawUsdt !== undefined ? fromData.minWithdrawUsdt : null;
    const minDepositUsdt =
      toData.minDepositUsdt !== undefined ? toData.minDepositUsdt : null;

    let meetsMinimums = true;
    if (
      typeof context.usdtGross === 'number' &&
      Number.isFinite(context.usdtGross)
    ) {
      if (minWithdrawUsdt !== null && context.usdtGross < minWithdrawUsdt) {
        meetsMinimums = false;
      }
      const arrivingUsdt = Math.max(0, context.usdtGross - totalFeeUsdt);
      if (minDepositUsdt !== null && arrivingUsdt < minDepositUsdt) {
        meetsMinimums = false;
      }
    }

    const requiresMemo = Boolean(
      toData.requiresMemo ||
      fromData.requiresMemo ||
      networkId === 'TON' ||
      networkId === 'STELLAR',
    );
    const memoNoteEs = toData.memoNoteEs ?? fromData.memoNoteEs;
    const memoNoteEn = toData.memoNoteEn ?? fromData.memoNoteEn;

    const sellBid = context.sellTotalBid ?? 0;
    const capitalArs = context.capitalArs ?? 0;
    const feeArs = totalFeeUsdt * sellBid;
    const feeCapitalPct = capitalArs > 0 ? (feeArs / capitalArs) * 100 : 0;

    const updatedAt = resolveNewerFeeTimestamp(fromData, toData);

    const verificationStatus: NetworkTransferOption['verificationStatus'] =
      !verified
        ? 'unverified'
        : fromData.source === 'official_api'
          ? 'verified_api'
          : 'verified_docs';

    const source = !verified ? 'unverified' : (fromData.source ?? 'criptoya');

    availableNetworks.push({
      network: networkId,
      label: getNetworkDisplayLabel(networkId),
      withdrawFeeUsdt,
      depositFeeUsdt: safeDeposit,
      totalFeeUsdt,
      feeArs,
      feeCapitalPct,
      isBonified,
      verified,
      verificationStatus,
      requiresMemo,
      memoNoteEs,
      memoNoteEn,
      minWithdrawUsdt,
      minDepositUsdt,
      meetsMinimums,
      withdrawEnabled,
      depositEnabled,
      source,
      updatedAt,
    });
  }

  if (availableNetworks.length === 0) {
    return {
      type: 'incompatible',
      network: null,
      feeUsdt: 0,
      withdrawFeeUsdt: 0,
      depositFeeUsdt: 0,
      compatible: false,
      selectedOption: null,
      availableNetworks: [],
    };
  }

  availableNetworks.sort((a, b) => {
    const aKnown = a.withdrawFeeUsdt !== null;
    const bKnown = b.withdrawFeeUsdt !== null;
    if (aKnown !== bKnown) return aKnown ? -1 : 1;
    if (a.meetsMinimums !== b.meetsMinimums) return a.meetsMinimums ? -1 : 1;
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    if (Math.abs(a.totalFeeUsdt - b.totalFeeUsdt) > 1e-9) {
      return a.totalFeeUsdt - b.totalFeeUsdt;
    }
    return getNetworkPriority(a.network) - getNetworkPriority(b.network);
  });

  const preferredCanonical = context.preferredNetwork
    ? normalizeNetworkId(context.preferredNetwork)
    : null;
  const selected =
    (preferredCanonical
      ? availableNetworks.find((n) => n.network === preferredCanonical)
      : undefined) ?? availableNetworks[0];

  return {
    type: 'onchain',
    network: selected.network,
    feeUsdt: selected.totalFeeUsdt,
    withdrawFeeUsdt: selected.withdrawFeeUsdt ?? 0,
    depositFeeUsdt: selected.depositFeeUsdt,
    compatible: true,
    selectedOption: selected,
    availableNetworks,
  };
}

function buildRouteWarnings(params: {
  stablecoin?: StablecoinSymbol;
  bank: OfficialUsdQuote;
  buy: CryptoQuote;
  sell: CryptoQuote;
  usdCompat: UsdTransferCompatibility;
  transferCompatible: boolean;
  transferHasKnownCost?: boolean;
  isTransferVerified: boolean;
  transferRequiresMemo: boolean;
  transferMeetsMinimums: boolean;
  isUserPlanEligible: boolean;
  usdtAcquiredGross: number;
  usdtNet: number;
}): string[] {
  const {
    stablecoin = 'USDT',
    bank,
    sell,
    usdCompat,
    transferCompatible,
    transferHasKnownCost = true,
    isTransferVerified,
    transferRequiresMemo,
    transferMeetsMinimums,
    usdtAcquiredGross,
    usdtNet,
  } = params;

  const warnings: string[] = [];
  if (bank.marketStatus === 'maintenance') {
    warnings.push(bank.statusReasonEs ?? 'Servicio en mantenimiento');
  } else if (bank.marketStatus === 'holiday') {
    warnings.push(
      bank.statusReasonEs ?? 'Mercado cerrado por feriado nacional',
    );
  } else if (bank.marketStatus === 'temporary_closure') {
    warnings.push(bank.statusReasonEs ?? 'Cierre temporal verificado');
  } else if (bank.marketStatus === 'closed') {
    warnings.push(
      bank.statusReasonEs ?? `Mercado bancario cerrado (${bank.hoursLabel})`,
    );
  }
  const missingPlanLabels: string[] = [];
  if (bank.quoteTier === 'subscription' && bank.requiredPlanId) {
    // checked against route eligibility below if needed; keep specific bank message when ineligible
  }
  if (params.isUserPlanEligible === false) {
    for (const q of [bank, params.buy, sell]) {
      if (q.quoteTier === 'subscription') {
        missingPlanLabels.push(
          `${q.name} (${q.tierLabelEs ?? q.requiredPlanId ?? 'Plan'})`,
        );
      }
    }
    if (missingPlanLabels.length > 0) {
      warnings.push(
        `Requiere suscripción (${missingPlanLabels.join(', ')}) — activalo en Mis plataformas si lo tenés`,
      );
    }
  }
  if (bank.availabilityConfidence === 'unverified') {
    warnings.push('Disponibilidad operativa no verificada fuera de horario');
  }
  if (bank.isStale || params.buy.isStale || sell.isStale) {
    warnings.push('Cotización desactualizada (> 15 min)');
  }
  if (usdCompat === 'p2p') {
    warnings.push('Fondeo USD vía P2P');
  } else if (usdCompat === 'incompatible') {
    warnings.push('Sin depósito USD local por CBU');
  }
  if (sell.arsWithdrawMethod === 'p2p') {
    warnings.push('Salida a ARS vía P2P');
  } else if (sell.arsWithdrawMethod === 'international') {
    warnings.push('Sin retiro directo a CBU/CVU en ARS');
  }
  if (!transferCompatible) {
    warnings.push(`Sin red ${stablecoin} común verificada entre exchanges`);
  } else {
    if (!transferHasKnownCost) {
      warnings.push('Costo de retiro on-chain desconocido');
    }
    if (!isTransferVerified) {
      warnings.push('Comisión o compatibilidad de red no verificada');
    }
    if (transferRequiresMemo) {
      warnings.push(
        'Red con MEMO/comentario obligatorio — verificá la etiqueta en destino',
      );
    }
    if (!transferMeetsMinimums) {
      warnings.push(
        'El monto está por debajo del mínimo de retiro o depósito de la red',
      );
    }
  }
  if (params.buy.isEstimated || sell.isEstimated) {
    warnings.push(
      params.buy.estimatedRateNoteEs ??
        sell.estimatedRateNoteEs ??
        'Tasa de conversión estimada — confirmar en la app antes de transferir',
    );
  }
  if (usdtNet === 0 && usdtAcquiredGross > 0) {
    warnings.push(`El costo de retiro supera los ${stablecoin} adquiridos`);
  }
  return warnings;
}

export function applyNetworkOverrideToOpportunity(
  opp: ArbitrageOpportunity,
  networkId: string,
): ArbitrageOpportunity {
  if (
    opp.cryptoTransferType !== 'onchain' ||
    opp.availableNetworks.length === 0
  ) {
    return opp;
  }
  const canonical = normalizeNetworkId(networkId);
  const selected = opp.availableNetworks.find((n) => n.network === canonical);
  if (!selected) return opp;

  const withdrawFeeUsdt = selected.withdrawFeeUsdt ?? 0;
  const depositFeeUsdt = selected.depositFeeUsdt;
  const totalTransferFeeUsdt = selected.totalFeeUsdt;
  const usdtNet = Math.max(0, opp.usdtAcquiredGross - totalTransferFeeUsdt);
  const finalArs = usdtNet * opp.sellUsdt.totalBid;
  const additionalCostsArs = totalTransferFeeUsdt * opp.sellUsdt.totalBid;
  const transferFeePctOfCapital =
    opp.capitalArs > 0 ? (additionalCostsArs / opp.capitalArs) * 100 : 0;

  const buyTradingFeeUsdt =
    opp.buyUsdt.ask > 0 && opp.buyUsdt.totalAsk >= opp.buyUsdt.ask
      ? opp.usdAcquired / opp.buyUsdt.ask - opp.usdtAcquiredGross
      : 0;
  const sellTradingFeeArs =
    opp.sellUsdt.bid > 0 && opp.sellUsdt.bid >= opp.sellUsdt.totalBid
      ? usdtNet * (opp.sellUsdt.bid - opp.sellUsdt.totalBid)
      : 0;
  const includedTradingFeesEstArs =
    buyTradingFeeUsdt * opp.sellUsdt.totalBid + sellTradingFeeArs;

  const netProfitArs = finalArs - opp.capitalArs;
  const profitPct = (netProfitArs / opp.capitalArs) * 100;

  const isUserPlanEligible = opp.isUserPlanEligible ?? true;
  const transferHasKnownCost = selected.withdrawFeeUsdt !== null;
  const isOperable =
    !opp.hasStaleData &&
    !opp.hasClosedMarket &&
    isUserPlanEligible &&
    opp.usdTransferCompatibility !== 'incompatible' &&
    opp.sellUsdt.arsWithdrawMethod !== 'international' &&
    selected.verified &&
    transferHasKnownCost &&
    selected.meetsMinimums;

  const warnings = buildRouteWarnings({
    stablecoin: opp.stablecoin ?? 'USDT',
    bank: opp.bank,
    buy: opp.buyUsdt,
    sell: opp.sellUsdt,
    usdCompat: opp.usdTransferCompatibility,
    transferCompatible: true,
    transferHasKnownCost,
    isTransferVerified: selected.verified,
    transferRequiresMemo: selected.requiresMemo,
    transferMeetsMinimums: selected.meetsMinimums,
    isUserPlanEligible,
    usdtAcquiredGross: opp.usdtAcquiredGross,
    usdtNet,
  });

  return {
    ...opp,
    withdrawFeeUsdt,
    depositFeeUsdt,
    totalTransferFeeUsdt,
    transferFeePctOfCapital,
    usdtNet,
    finalArs,
    additionalCostsArs,
    includedTradingFeesEstArs,
    netProfitArs,
    profitPct,
    transferNetwork: selected.network,
    isTransferBonified: selected.isBonified,
    isTransferVerified: selected.verified,
    transferRequiresMemo: selected.requiresMemo,
    transferMemoNoteEs: selected.memoNoteEs,
    transferMemoNoteEn: selected.memoNoteEn,
    transferMinWithdrawUsdt: selected.minWithdrawUsdt,
    transferMinDepositUsdt: selected.minDepositUsdt,
    transferMeetsMinimums: selected.meetsMinimums,
    transferFeeUpdatedAt: selected.updatedAt,
    isOperable,
    warnings,
  };
}

export function isQuotePlanEligible(
  quote: { quoteTier?: QuoteTier; requiredPlanId?: string | null },
  enabledPlansSet: Set<string>,
): boolean {
  return (
    quote.quoteTier !== 'subscription' ||
    !quote.requiredPlanId ||
    enabledPlansSet.has(quote.requiredPlanId.toLowerCase())
  );
}

export function evaluateSingleArbitrageRoute(params: {
  stablecoin?: StablecoinSymbol;
  bank: OfficialUsdQuote;
  buyUsdt: CryptoQuote;
  sellUsdt: CryptoQuote;
  usdtFees: UsdtFeesMap;
  capitalArs: number;
  enabledPlans?: string[];
  enabledPlansSet?: Set<string>;
  normalizedFeesMap?: Map<string, Map<string, UsdtNetworkFee>>;
  preferredNetwork?: string;
}): ArbitrageOpportunity {
  const {
    stablecoin = 'USDT',
    bank,
    buyUsdt: buy,
    sellUsdt: sell,
    usdtFees,
    preferredNetwork,
    normalizedFeesMap,
  } = params;
  const capitalArs = Number.isFinite(params.capitalArs)
    ? Math.max(1000, params.capitalArs)
    : 1_000_000;
  const enabledPlansSet =
    params.enabledPlansSet ??
    new Set((params.enabledPlans ?? []).map((p) => p.toLowerCase()));

  const usdCompat = resolveUsdTransferCompatibility(buy);
  const isBuyP2p = buy.usdDepositMethod === 'p2p';
  const isSellP2p = sell.arsWithdrawMethod === 'p2p';
  const isP2pRoute = isBuyP2p || isSellP2p;

  const usdAcquired = capitalArs / bank.ask;
  // totalAsk en CriptoYa ya contempla las comisiones de compra/depósito de USDT.
  const usdtAcquiredGross = usdAcquired / buy.totalAsk;

  const transfer = resolveCryptoTransfer(buy.slug, sell.slug, usdtFees, {
    usdtGross: usdtAcquiredGross,
    sellTotalBid: sell.totalBid,
    capitalArs,
    preferredNetwork,
    normalizedFeesMap,
  });

  const selectedOpt = transfer.selectedOption;
  const isTransferVerified =
    transfer.type === 'same_platform' ||
    transfer.type === 'internal' ||
    Boolean(selectedOpt?.verified);
  const transferHasKnownCost =
    transfer.type !== 'onchain' ||
    (selectedOpt !== null && selectedOpt.withdrawFeeUsdt !== null);
  const isTransferBonified =
    transfer.type === 'onchain' && Boolean(selectedOpt?.isBonified);
  const transferRequiresMemo = Boolean(selectedOpt?.requiresMemo);
  const transferMeetsMinimums =
    transfer.type !== 'onchain' || (selectedOpt?.meetsMinimums ?? true);

  const isUserPlanEligible =
    isQuotePlanEligible(bank, enabledPlansSet) &&
    isQuotePlanEligible(buy, enabledPlansSet) &&
    isQuotePlanEligible(sell, enabledPlansSet);

  const hasStaleData = bank.isStale || buy.isStale || sell.isStale;
  const hasClosedMarket = bank.marketStatus !== 'open';
  const isOperable =
    !hasStaleData &&
    !hasClosedMarket &&
    isUserPlanEligible &&
    usdCompat !== 'incompatible' &&
    sell.arsWithdrawMethod !== 'international' &&
    transfer.compatible &&
    isTransferVerified &&
    transferHasKnownCost &&
    transferMeetsMinimums;

  const withdrawFeeUsdt = transfer.withdrawFeeUsdt;
  const depositFeeUsdt = transfer.depositFeeUsdt;
  const totalTransferFeeUsdt = transfer.feeUsdt;
  // Solo se descuenta el costo de transferencia si corresponde transferir a otra plataforma.
  const usdtNet = Math.max(0, usdtAcquiredGross - totalTransferFeeUsdt);
  // totalBid en CriptoYa ya contempla las comisiones de venta/retiro ARS.
  const finalArs = usdtNet * sell.totalBid;

  const additionalCostsArs = totalTransferFeeUsdt * sell.totalBid;
  const transferFeePctOfCapital =
    capitalArs > 0 ? (additionalCostsArs / capitalArs) * 100 : 0;

  const buyTradingFeeUsdt =
    buy.ask > 0 && buy.totalAsk >= buy.ask
      ? usdAcquired / buy.ask - usdtAcquiredGross
      : 0;
  const sellTradingFeeArs =
    sell.bid > 0 && sell.bid >= sell.totalBid
      ? usdtNet * (sell.bid - sell.totalBid)
      : 0;
  const includedTradingFeesEstArs =
    buyTradingFeeUsdt * sell.totalBid + sellTradingFeeArs;

  const netProfitArs = finalArs - capitalArs;
  const profitPct = (netProfitArs / capitalArs) * 100;

  const warnings = buildRouteWarnings({
    stablecoin,
    bank,
    buy,
    sell,
    usdCompat,
    transferCompatible: transfer.compatible,
    transferHasKnownCost,
    isTransferVerified,
    transferRequiresMemo,
    transferMeetsMinimums,
    isUserPlanEligible,
    usdtAcquiredGross,
    usdtNet,
  });

  const baseId = `${bank.slug}__${buy.slug}__${sell.slug}`;

  return {
    id: stablecoin === 'USDT' ? baseId : `${baseId}__${stablecoin}`,
    stablecoin,
    bank,
    buyUsdt: buy,
    sellUsdt: sell,
    capitalArs,
    usdAcquired,
    usdtAcquiredGross,
    withdrawFeeUsdt,
    depositFeeUsdt,
    totalTransferFeeUsdt,
    transferFeePctOfCapital,
    usdtNet,
    finalArs,
    additionalCostsArs,
    includedTradingFeesEstArs,
    netProfitArs,
    profitPct,
    usdTransferCompatibility: usdCompat,
    cryptoTransferType: transfer.type,
    transferNetwork: transfer.network,
    isTransferBonified,
    isTransferVerified,
    transferRequiresMemo,
    transferMemoNoteEs: selectedOpt?.memoNoteEs,
    transferMemoNoteEn: selectedOpt?.memoNoteEn,
    transferMinWithdrawUsdt: selectedOpt?.minWithdrawUsdt ?? null,
    transferMinDepositUsdt: selectedOpt?.minDepositUsdt ?? null,
    transferMeetsMinimums,
    transferFeeUpdatedAt: selectedOpt?.updatedAt ?? null,
    availableNetworks: transfer.availableNetworks,
    hasStaleData,
    hasClosedMarket,
    isUserPlanEligible,
    isP2pRoute,
    isOperable,
    isEstimated: Boolean(buy.isEstimated || sell.isEstimated),
    warnings,
  };
}

export function isArqCbuOpportunity(
  opp: Pick<ArbitrageOpportunity, 'buyUsdt' | 'sellUsdt' | 'stablecoin'>,
): boolean {
  return (
    opp.buyUsdt.slug.toLowerCase() === 'dolarapp' &&
    opp.sellUsdt.slug.toLowerCase() === 'dolarapp' &&
    (opp.stablecoin ?? 'USDT') === 'USDC'
  );
}

export function computeArbitrageOpportunities(params: {
  officialUsd: OfficialUsdQuote[];
  usdtUsd: CryptoQuote[];
  usdtArs: CryptoQuote[];
  usdtFees: UsdtFeesMap;
  usdcUsd?: CryptoQuote[];
  usdcArs?: CryptoQuote[];
  usdcFees?: UsdtFeesMap;
  options: ArbitrageFilterOptions;
}): ArbitrageOpportunity[] {
  const {
    officialUsd,
    usdtUsd,
    usdtArs,
    usdtFees,
    usdcUsd = [],
    usdcArs = [],
    usdcFees = {},
    options,
  } = params;
  const capitalArs = Number.isFinite(options.capitalArs)
    ? Math.max(1000, options.capitalArs)
    : 1_000_000;

  const bankFilter =
    options.selectedBanks !== undefined ? new Set(options.selectedBanks) : null;
  const exchangeFilter =
    options.selectedExchanges !== undefined
      ? new Set(options.selectedExchanges)
      : null;
  const enabledCoins = new Set<StablecoinSymbol>(
    options.stablecoins && options.stablecoins.length > 0
      ? options.stablecoins
      : ['USDT', 'USDC'],
  );
  const onlyOperableNow = options.onlyOperableNow ?? true;
  const includeP2p = options.includeP2p ?? true;
  const includeIncompatible = options.includeIncompatible ?? false;
  const maxResults = options.maxResults ?? 80;

  const enabledPlansSet = new Set(
    (options.enabledPlans ?? []).map((p) => p.toLowerCase()),
  );

  const banks = officialUsd.filter((b) => {
    if (b.ask <= 0 || !Number.isFinite(b.ask)) return false;
    if (bankFilter && !bankFilter.has(b.slug)) return false;
    if (onlyOperableNow && (b.isStale || b.marketStatus !== 'open')) {
      return false;
    }
    if (
      (onlyOperableNow || !includeIncompatible) &&
      !isQuotePlanEligible(b, enabledPlansSet)
    ) {
      return false;
    }
    return true;
  });

  // Garantiza 1 vuelta única por (banco, compra, venta, moneda):
  // cambiar de moneda sí genera una vuelta aparte; cambiar de red usa `availableNetworks`.
  const uniqueRoutes = new Map<string, ArbitrageOpportunity>();

  const collectForCoin = (
    coin: StablecoinSymbol,
    rawBuyers: CryptoQuote[],
    rawSellers: CryptoQuote[],
    feesMap: UsdtFeesMap,
  ) => {
    const buyers = rawBuyers.filter((q) => {
      if (!q.hasLiquidity || q.totalAsk <= 0 || !Number.isFinite(q.totalAsk)) {
        return false;
      }
      if (exchangeFilter && !exchangeFilter.has(q.slug)) return false;
      if (onlyOperableNow && q.isStale) return false;
      if (
        (onlyOperableNow || !includeIncompatible) &&
        !isQuotePlanEligible(q, enabledPlansSet)
      ) {
        return false;
      }
      if (
        !includeIncompatible &&
        resolveUsdTransferCompatibility(q) === 'incompatible'
      ) {
        return false;
      }
      if (!includeP2p && q.usdDepositMethod === 'p2p') return false;
      return true;
    });

    const sellers = rawSellers.filter((q) => {
      if (!q.hasLiquidity || q.totalBid <= 0 || !Number.isFinite(q.totalBid)) {
        return false;
      }
      if (exchangeFilter && !exchangeFilter.has(q.slug)) return false;
      if (onlyOperableNow && q.isStale) return false;
      if (
        (onlyOperableNow || !includeIncompatible) &&
        !isQuotePlanEligible(q, enabledPlansSet)
      ) {
        return false;
      }
      if (!includeIncompatible && q.arsWithdrawMethod === 'international') {
        return false;
      }
      if (!includeP2p && q.arsWithdrawMethod === 'p2p') return false;
      return true;
    });

    if (banks.length === 0 || buyers.length === 0 || sellers.length === 0) {
      return;
    }

    const normalizedFeesMap = new Map<string, Map<string, UsdtNetworkFee>>();
    const ensureNorm = (slugLower: string) => {
      let cached = normalizedFeesMap.get(slugLower);
      if (!cached) {
        cached = normalizeExchangeNetworkMap(
          feesMap[slugLower] ?? feesMap[resolveBaseExchangeSlug(slugLower)],
        );
        normalizedFeesMap.set(slugLower, cached);
      }
      return cached;
    };

    for (const buy of buyers) {
      const buyKey = buy.slug.toLowerCase();
      const buyMeta = getExchangeMeta(buyKey);
      const fromNetworks = ensureNorm(buyKey);
      const isBuyP2p = buy.usdDepositMethod === 'p2p';

      for (const sell of sellers) {
        const isP2pRoute = isBuyP2p || sell.arsWithdrawMethod === 'p2p';
        if (!includeP2p && isP2pRoute) continue;

        const sellKey = sell.slug.toLowerCase();
        const toNetworks = ensureNorm(sellKey);
        if (!includeIncompatible && buyKey !== sellKey) {
          const sellMeta = getExchangeMeta(sellKey);
          const sameGroup = Boolean(
            buyMeta.internalGroup &&
            sellMeta.internalGroup &&
            buyMeta.internalGroup === sellMeta.internalGroup,
          );
          if (
            !sameGroup &&
            !hasCommonEnabledNetwork(fromNetworks, toNetworks)
          ) {
            continue;
          }
        }

        for (const bank of banks) {
          const route = evaluateSingleArbitrageRoute({
            stablecoin: coin,
            bank,
            buyUsdt: buy,
            sellUsdt: sell,
            usdtFees: feesMap,
            capitalArs,
            enabledPlans: options.enabledPlans,
            enabledPlansSet,
            normalizedFeesMap,
          });

          if (
            !includeIncompatible &&
            route.cryptoTransferType === 'incompatible'
          ) {
            continue;
          }
          if (
            (onlyOperableNow || !includeIncompatible) &&
            route.isUserPlanEligible === false
          ) {
            continue;
          }
          if (
            onlyOperableNow &&
            (route.hasStaleData || route.hasClosedMarket)
          ) {
            continue;
          }

          const routeKey = `${bank.slug.toLowerCase()}__${buyKey}__${sellKey}__${coin}`;
          const existing = uniqueRoutes.get(routeKey);
          if (
            !existing ||
            (route.isOperable && !existing.isOperable) ||
            route.profitPct > existing.profitPct
          ) {
            uniqueRoutes.set(routeKey, route);
          }
        }
      }
    }
  };

  if (enabledCoins.has('USDT')) {
    collectForCoin('USDT', usdtUsd, usdtArs, usdtFees);
  }
  if (enabledCoins.has('USDC') && usdcUsd.length > 0 && usdcArs.length > 0) {
    collectForCoin('USDC', usdcUsd, usdcArs, usdcFees);
  }

  const results = Array.from(uniqueRoutes.values());
  results.sort((a, b) => {
    if (a.isOperable !== b.isOperable) {
      return a.isOperable ? -1 : 1;
    }
    if (Math.abs(b.profitPct - a.profitPct) > 1e-9) {
      return b.profitPct - a.profitPct;
    }
    return a.additionalCostsArs - b.additionalCostsArs;
  });

  return results.slice(0, maxResults);
}

export function sortOfficialUsdQuotes(
  quotes: OfficialUsdQuote[],
  byBestPriceOnly = false,
  enabledPlans: string[] = [],
): OfficialUsdQuote[] {
  const planSet = new Set(enabledPlans.map((p) => p.toLowerCase()));
  const isEligible = (q: OfficialUsdQuote) =>
    q.quoteTier !== 'subscription' ||
    !q.requiredPlanId ||
    planSet.has(q.requiredPlanId.toLowerCase());

  const rank = (q: OfficialUsdQuote): number => {
    const eligible = isEligible(q);
    if (!q.isStale && q.marketStatus === 'open' && eligible) return 0;
    if (!q.isStale) return 1;
    if (q.isStale && q.marketStatus === 'open' && eligible) return 2;
    return 3;
  };

  return [...quotes].sort((a, b) => {
    if (!byBestPriceOnly) {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
    }
    if (Math.abs(a.ask - b.ask) > 1e-9) {
      return a.ask - b.ask;
    }
    return a.name.localeCompare(b.name, 'es-AR');
  });
}

export function sortCryptoQuotes(
  quotes: CryptoQuote[],
  market: 'usd' | 'ars',
  byBestPriceOnly = false,
  enabledPlans: string[] = [],
): CryptoQuote[] {
  const planSet = new Set(enabledPlans.map((p) => p.toLowerCase()));
  const priceOf = (q: CryptoQuote): number =>
    market === 'usd' ? q.totalAsk : q.totalBid;
  const isValid = (q: CryptoQuote): boolean => {
    const price = priceOf(q);
    return q.hasLiquidity && Number.isFinite(price) && price > 0;
  };
  const usdDepositRank = (q: CryptoQuote): number => {
    if (market !== 'usd') return 0;
    if (q.usdDepositMethod === 'cbu_ar') return 0;
    if (q.usdDepositMethod === 'p2p') return 1;
    return 2;
  };
  const rank = (q: CryptoQuote): number => {
    const valid = isValid(q);
    const methodRank = usdDepositRank(q);
    if (!valid) return 100 + methodRank;
    const eligible = isQuotePlanEligible(q, planSet);
    if (!q.isStale) {
      return methodRank * 2 + (eligible ? 0 : 1);
    }
    return 10 + methodRank * 2 + (eligible ? 0 : 1);
  };

  return [...quotes].sort((a, b) => {
    const va = isValid(a);
    const vb = isValid(b);
    if (va !== vb) return va ? -1 : 1;

    if (!byBestPriceOnly) {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
    }

    if (va && vb) {
      const pa = priceOf(a);
      const pb = priceOf(b);
      if (Math.abs(pa - pb) > 1e-9) {
        return market === 'usd' ? pa - pb : pb - pa;
      }
    }

    return a.name.localeCompare(b.name, 'es-AR');
  });
}
