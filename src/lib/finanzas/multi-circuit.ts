import {
  isQuotePlanEligible,
  resolveCryptoTransfer,
  resolveUsdTransferCompatibility,
} from './arbitrage';
import { getNetworkDisplayLabel, normalizeNetworkId } from './networks';
import { getExchangeMeta, resolveBaseExchangeSlug } from './platforms';
import type {
  ArbitrageFilterOptions,
  ArbitrageOpportunity,
  Bridge4StepOpportunity,
  CryptoQuote,
  CryptoTransferType,
  DirectCryptoOpportunity,
  DirectCryptoSwapOpportunity,
  OfficialUsdQuote,
  StablecoinSwapQuote,
  StablecoinSymbol,
  UnifiedArbitrageItem,
  UsdtFeesMap,
} from './types';

export const BINANCE_SPOT_SWAP_FEE_RATE = 0.001; // 0,10 % taker VIP 0
export const LOCAL_STABLE_SWAP_FEE_RATE = 0.005; // 0,50 % conservador

const GLOBAL_SPOT_SWAP_SLUGS = new Set([
  'binance',
  'binancep2p',
  'bybit',
  'bybitp2p',
  'okx',
  'okexp2p',
  'bitget',
  'bitgetp2p',
  'kucoin',
  'kucoinp2p',
  'mexc',
  'mexcp2p',
]);

const LOCAL_MULTI_STABLE_SWAP_SLUGS = new Set([
  'fiwind',
  'ripio',
  'ripioexchange',
  'bitso',
  'bitsoalpha',
  'letsbit',
  'lemoncash',
  'belo',
  'satoshitango',
  'tiendacrypto',
  'cocoscrypto',
  'buenbit',
  'dolarapp',
  'arq',
]);

function resolveSwapFeeRateForSlug(slug: string): number | null {
  const key = slug.toLowerCase();
  const base = resolveBaseExchangeSlug(key);
  if (GLOBAL_SPOT_SWAP_SLUGS.has(key) || GLOBAL_SPOT_SWAP_SLUGS.has(base)) {
    return BINANCE_SPOT_SWAP_FEE_RATE;
  }
  if (
    LOCAL_MULTI_STABLE_SWAP_SLUGS.has(key) ||
    LOCAL_MULTI_STABLE_SWAP_SLUGS.has(base)
  ) {
    return LOCAL_STABLE_SWAP_FEE_RATE;
  }
  return null;
}

function buildDirectWarnings(params: {
  stablecoin: StablecoinSymbol;
  buy: CryptoQuote;
  sell: CryptoQuote;
  transferCompatible: boolean;
  transferHasKnownCost: boolean;
  isTransferVerified: boolean;
  transferRequiresMemo: boolean;
  transferMeetsMinimums: boolean;
  isUserPlanEligible: boolean;
  stableGross: number;
  stableNet: number;
  transferNetwork: string | null;
}): string[] {
  const warnings: string[] = [];
  if (params.buy.isStale || params.sell.isStale) {
    warnings.push('Cotización desactualizada (> 5 min)');
  }
  if (!params.isUserPlanEligible) {
    const missing: string[] = [];
    for (const q of [params.buy, params.sell]) {
      if (q.quoteTier === 'subscription') {
        missing.push(
          `${q.name} (${q.tierLabelEs ?? q.requiredPlanId ?? 'Plan'})`,
        );
      }
    }
    if (missing.length > 0) {
      warnings.push(
        `Requiere suscripción (${missing.join(', ')}) — activalo en Mis plataformas si lo tenés`,
      );
    }
  }
  if (params.buy.arsWithdrawMethod === 'p2p') {
    warnings.push('Compra en ARS vía P2P');
  }
  if (params.sell.arsWithdrawMethod === 'p2p') {
    warnings.push('Venta en ARS vía P2P');
  }
  if (!params.transferCompatible) {
    warnings.push(
      `Sin red ${params.stablecoin} común verificada entre exchanges`,
    );
  } else {
    if (!params.transferHasKnownCost) {
      warnings.push('Costo de retiro on-chain desconocido');
    }
    if (!params.isTransferVerified) {
      warnings.push('Comisión o compatibilidad de red no verificada');
    }
    if (params.transferRequiresMemo) {
      warnings.push(
        `Red ${getNetworkDisplayLabel(params.transferNetwork ?? '')} con MEMO/comentario obligatorio`,
      );
    }
    if (!params.transferMeetsMinimums) {
      warnings.push(
        'El monto está por debajo del mínimo de retiro o depósito de la red',
      );
    }
  }
  if (params.stableNet === 0 && params.stableGross > 0) {
    warnings.push(
      `El costo de retiro supera los ${params.stablecoin} comprados`,
    );
  }
  return warnings;
}

export function applyNetworkOverrideToDirectOpportunity(
  opp: DirectCryptoOpportunity,
  networkId: string,
): DirectCryptoOpportunity {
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
  const stableNet = Math.max(0, opp.stableAcquiredGross - totalTransferFeeUsdt);
  const finalArs = stableNet * opp.sellQuote.totalBid;
  const additionalCostsArs = totalTransferFeeUsdt * opp.sellQuote.totalBid;
  const transferFeePctOfCapital =
    opp.capitalArs > 0 ? (additionalCostsArs / opp.capitalArs) * 100 : 0;
  const netProfitArs = finalArs - opp.capitalArs;
  const profitPct = (netProfitArs / opp.capitalArs) * 100;

  const transferHasKnownCost = selected.withdrawFeeUsdt !== null;
  const isOperable =
    !opp.hasStaleData &&
    opp.isUserPlanEligible &&
    opp.buyQuote.arsWithdrawMethod !== 'international' &&
    opp.sellQuote.arsWithdrawMethod !== 'international' &&
    selected.verified &&
    transferHasKnownCost &&
    selected.meetsMinimums;

  const warnings = buildDirectWarnings({
    stablecoin: opp.stablecoin,
    buy: opp.buyQuote,
    sell: opp.sellQuote,
    transferCompatible: true,
    transferHasKnownCost,
    isTransferVerified: selected.verified,
    transferRequiresMemo: selected.requiresMemo,
    transferMeetsMinimums: selected.meetsMinimums,
    isUserPlanEligible: opp.isUserPlanEligible,
    stableGross: opp.stableAcquiredGross,
    stableNet,
    transferNetwork: selected.network,
  });

  return {
    ...opp,
    withdrawFeeUsdt,
    depositFeeUsdt,
    totalTransferFeeUsdt,
    transferFeePctOfCapital,
    stableNet,
    finalArs,
    additionalCostsArs,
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

/**
 * Calcula vueltas directas 24/7 (sin pasar por dólar oficial):
 * ARS -> USDT/USDC (Exchange A) -> red más barata -> ARS (Exchange B).
 */
export function computeDirectCryptoOpportunities(params: {
  usdtArs: CryptoQuote[];
  usdtFees: UsdtFeesMap;
  usdcArs?: CryptoQuote[];
  usdcFees?: UsdtFeesMap;
  options: ArbitrageFilterOptions;
}): DirectCryptoOpportunity[] {
  const { usdtArs, usdtFees, usdcArs = [], usdcFees = {}, options } = params;
  const capitalArs = Number.isFinite(options.capitalArs)
    ? Math.max(1000, options.capitalArs)
    : 1_000_000;
  const exchangeFilter =
    options.selectedExchanges !== undefined
      ? new Set(options.selectedExchanges.map((s) => s.toLowerCase()))
      : null;
  const enabledCoins = new Set<StablecoinSymbol>(
    options.stablecoins && options.stablecoins.length > 0
      ? options.stablecoins
      : ['USDT', 'USDC'],
  );
  const onlyOperableNow = options.onlyOperableNow ?? true;
  const includeP2p = options.includeP2p ?? true;
  const includeIncompatible = options.includeIncompatible ?? false;
  const maxResults = options.maxResults ?? 60;
  const enabledPlansSet = new Set(
    (options.enabledPlans ?? []).map((p) => p.toLowerCase()),
  );

  const uniqueRoutes = new Map<string, DirectCryptoOpportunity>();

  const collectForCoin = (
    coin: StablecoinSymbol,
    quotes: CryptoQuote[],
    feesMap: UsdtFeesMap,
  ) => {
    const buyers = quotes.filter((q) => {
      if (q.totalAsk <= 0 || !Number.isFinite(q.totalAsk)) return false;
      if (exchangeFilter && !exchangeFilter.has(q.slug.toLowerCase())) {
        return false;
      }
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

    const sellers = quotes.filter((q) => {
      if (!q.hasLiquidity || q.totalBid <= 0 || !Number.isFinite(q.totalBid)) {
        return false;
      }
      if (exchangeFilter && !exchangeFilter.has(q.slug.toLowerCase())) {
        return false;
      }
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

    for (const buy of buyers) {
      const buyKey = buy.slug.toLowerCase();
      for (const sell of sellers) {
        const sellKey = sell.slug.toLowerCase();
        if (buyKey === sellKey) continue;

        const isP2pRoute =
          buy.arsWithdrawMethod === 'p2p' || sell.arsWithdrawMethod === 'p2p';
        if (!includeP2p && isP2pRoute) continue;

        const stableAcquiredGross = capitalArs / buy.totalAsk;
        const transfer = resolveCryptoTransfer(buy.slug, sell.slug, feesMap, {
          usdtGross: stableAcquiredGross,
          sellTotalBid: sell.totalBid,
          capitalArs,
        });
        if (!includeIncompatible && !transfer.compatible) continue;

        const selectedOpt = transfer.selectedOption;
        const isTransferVerified =
          transfer.type === 'internal' || Boolean(selectedOpt?.verified);
        const transferHasKnownCost =
          transfer.type !== 'onchain' ||
          (selectedOpt !== null && selectedOpt.withdrawFeeUsdt !== null);
        const transferMeetsMinimums =
          transfer.type !== 'onchain' || (selectedOpt?.meetsMinimums ?? true);
        const isTransferBonified =
          transfer.type === 'onchain' && Boolean(selectedOpt?.isBonified);
        const transferRequiresMemo = Boolean(selectedOpt?.requiresMemo);

        const isUserPlanEligible =
          isQuotePlanEligible(buy, enabledPlansSet) &&
          isQuotePlanEligible(sell, enabledPlansSet);
        const hasStaleData = buy.isStale || sell.isStale;
        const isOperable =
          !hasStaleData &&
          isUserPlanEligible &&
          buy.arsWithdrawMethod !== 'international' &&
          sell.arsWithdrawMethod !== 'international' &&
          transfer.compatible &&
          isTransferVerified &&
          transferHasKnownCost &&
          transferMeetsMinimums;

        if (onlyOperableNow && hasStaleData) continue;

        const stableNet = Math.max(0, stableAcquiredGross - transfer.feeUsdt);
        const finalArs = stableNet * sell.totalBid;
        const additionalCostsArs = transfer.feeUsdt * sell.totalBid;
        const transferFeePctOfCapital =
          capitalArs > 0 ? (additionalCostsArs / capitalArs) * 100 : 0;
        const netProfitArs = finalArs - capitalArs;
        const profitPct = (netProfitArs / capitalArs) * 100;

        const warnings = buildDirectWarnings({
          stablecoin: coin,
          buy,
          sell,
          transferCompatible: transfer.compatible,
          transferHasKnownCost,
          isTransferVerified,
          transferRequiresMemo,
          transferMeetsMinimums,
          isUserPlanEligible,
          stableGross: stableAcquiredGross,
          stableNet,
          transferNetwork: transfer.network,
        });

        const id = `direct__${buyKey}__${sellKey}__${coin}`;
        const candidate: DirectCryptoOpportunity = {
          id,
          circuitType: 'direct_crypto',
          stablecoin: coin,
          buyQuote: buy,
          sellQuote: sell,
          capitalArs,
          stableAcquiredGross,
          withdrawFeeUsdt: transfer.withdrawFeeUsdt,
          depositFeeUsdt: transfer.depositFeeUsdt,
          totalTransferFeeUsdt: transfer.feeUsdt,
          transferFeePctOfCapital,
          stableNet,
          finalArs,
          additionalCostsArs,
          netProfitArs,
          profitPct,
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
          isUserPlanEligible,
          isP2pRoute,
          isOperable,
          warnings,
        };

        const existing = uniqueRoutes.get(id);
        if (
          !existing ||
          (candidate.isOperable && !existing.isOperable) ||
          candidate.profitPct > existing.profitPct
        ) {
          uniqueRoutes.set(id, candidate);
        }
      }
    }
  };

  if (enabledCoins.has('USDT')) {
    collectForCoin('USDT', usdtArs, usdtFees);
  }
  if (enabledCoins.has('USDC') && usdcArs.length > 0) {
    collectForCoin('USDC', usdcArs, usdcFees);
  }

  const results = Array.from(uniqueRoutes.values());
  results.sort((a, b) => {
    if (a.isOperable !== b.isOperable) return a.isOperable ? -1 : 1;
    if (Math.abs(b.profitPct - a.profitPct) > 1e-9) {
      return b.profitPct - a.profitPct;
    }
    return a.additionalCostsArs - b.additionalCostsArs;
  });

  return results.slice(0, maxResults);
}

/**
 * Calcula vueltas puente de 4 pasos:
 * ARS -> USD Oficial -> fromCoin -> Swap (USDT <-> USDC) -> toCoin -> ARS.
 */
export function computeBridge4StepOpportunities(params: {
  officialUsd: OfficialUsdQuote[];
  usdtUsd: CryptoQuote[];
  usdtArs: CryptoQuote[];
  usdtFees: UsdtFeesMap;
  usdcUsd?: CryptoQuote[];
  usdcArs?: CryptoQuote[];
  usdcFees?: UsdtFeesMap;
  stablecoinSwap?: StablecoinSwapQuote | null;
  options: ArbitrageFilterOptions;
}): Bridge4StepOpportunity[] {
  const {
    officialUsd,
    usdtUsd,
    usdtArs,
    usdtFees,
    usdcUsd = [],
    usdcArs = [],
    usdcFees = {},
    stablecoinSwap,
    options,
  } = params;

  const capitalArs = Number.isFinite(options.capitalArs)
    ? Math.max(1000, options.capitalArs)
    : 1_000_000;
  const bankFilter =
    options.selectedBanks !== undefined
      ? new Set(options.selectedBanks.map((s) => s.toLowerCase()))
      : null;
  const exchangeFilter =
    options.selectedExchanges !== undefined
      ? new Set(options.selectedExchanges.map((s) => s.toLowerCase()))
      : null;
  const onlyOperableNow = options.onlyOperableNow ?? true;
  const includeP2p = options.includeP2p ?? true;
  const includeIncompatible = options.includeIncompatible ?? false;
  const maxResults = options.maxResults ?? 50;
  const enabledPlansSet = new Set(
    (options.enabledPlans ?? []).map((p) => p.toLowerCase()),
  );

  const swapAsk =
    stablecoinSwap &&
    Number.isFinite(stablecoinSwap.ask) &&
    stablecoinSwap.ask > 0
      ? stablecoinSwap.ask
      : 1;
  const swapBid =
    stablecoinSwap &&
    Number.isFinite(stablecoinSwap.bid) &&
    stablecoinSwap.bid > 0
      ? stablecoinSwap.bid
      : 1;

  const banks = officialUsd.filter((b) => {
    if (b.ask <= 0 || !Number.isFinite(b.ask)) return false;
    if (bankFilter && !bankFilter.has(b.slug.toLowerCase())) return false;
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

  if (banks.length === 0) return [];

  const binanceMeta = getExchangeMeta('binance');
  const binanceAllowed =
    !exchangeFilter ||
    exchangeFilter.has('binance') ||
    exchangeFilter.has('binancep2p');

  const uniqueRoutes = new Map<string, Bridge4StepOpportunity>();

  const evaluateLeg = (
    fromSlug: string,
    toSlug: string,
    feesMap: UsdtFeesMap,
    grossCoins: number,
    exitBidArs: number,
  ): {
    type: CryptoTransferType;
    network: string | null;
    feeCoins: number;
    compatible: boolean;
    verified: boolean;
    hasKnownCost: boolean;
    meetsMinimums: boolean;
    requiresMemo: boolean;
  } => {
    const resolved = resolveCryptoTransfer(fromSlug, toSlug, feesMap, {
      usdtGross: grossCoins,
      sellTotalBid: exitBidArs,
      capitalArs,
    });
    const opt = resolved.selectedOption;
    return {
      type: resolved.type,
      network: resolved.network,
      feeCoins: resolved.feeUsdt,
      compatible: resolved.compatible,
      verified:
        resolved.type === 'same_platform' ||
        resolved.type === 'internal' ||
        Boolean(opt?.verified),
      hasKnownCost:
        resolved.type !== 'onchain' ||
        (opt !== null && opt.withdrawFeeUsdt !== null),
      meetsMinimums:
        resolved.type !== 'onchain' || (opt?.meetsMinimums ?? true),
      requiresMemo: Boolean(opt?.requiresMemo),
    };
  };

  const evaluateDirection = (
    fromCoin: StablecoinSymbol,
    toCoin: StablecoinSymbol,
    rawBuyers: CryptoQuote[],
    rawSellers: CryptoQuote[],
    fromFeesMap: UsdtFeesMap,
    toFeesMap: UsdtFeesMap,
    swapRate: number,
  ) => {
    const buyers = rawBuyers.filter((q) => {
      if (!q.hasLiquidity || q.totalAsk <= 0 || !Number.isFinite(q.totalAsk)) {
        return false;
      }
      if (exchangeFilter && !exchangeFilter.has(q.slug.toLowerCase())) {
        return false;
      }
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
      if (exchangeFilter && !exchangeFilter.has(q.slug.toLowerCase())) {
        return false;
      }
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

    if (buyers.length === 0 || sellers.length === 0) return;

    for (const buy of buyers) {
      const buyKey = buy.slug.toLowerCase();
      const buyMeta = getExchangeMeta(buyKey);
      const buySwapFee = resolveSwapFeeRateForSlug(buyKey);
      const usdCompat = resolveUsdTransferCompatibility(buy);

      for (const sell of sellers) {
        const sellKey = sell.slug.toLowerCase();
        const sellMeta = getExchangeMeta(sellKey);
        const sellSwapFee = resolveSwapFeeRateForSlug(sellKey);
        const isP2pRoute =
          buy.usdDepositMethod === 'p2p' || sell.arsWithdrawMethod === 'p2p';
        if (!includeP2p && isP2pRoute) continue;

        const swapCandidates: Array<{
          mode: 'at_buy' | 'at_sell' | 'via_binance';
          venueSlug: string;
          venueName: string;
          venueUrl: string | null;
          swapFeeRate: number;
        }> = [];

        if (buySwapFee !== null) {
          swapCandidates.push({
            mode: 'at_buy',
            venueSlug: buyKey,
            venueName: buy.name,
            venueUrl: buy.url,
            swapFeeRate: buySwapFee,
          });
        }
        if (sellSwapFee !== null && sellKey !== buyKey) {
          swapCandidates.push({
            mode: 'at_sell',
            venueSlug: sellKey,
            venueName: sell.name,
            venueUrl: sell.url,
            swapFeeRate: sellSwapFee,
          });
        }
        if (
          binanceAllowed &&
          buyMeta.internalGroup !== 'binance' &&
          sellMeta.internalGroup !== 'binance'
        ) {
          swapCandidates.push({
            mode: 'via_binance',
            venueSlug: 'binance',
            venueName: binanceMeta.name,
            venueUrl: binanceMeta.url,
            swapFeeRate: BINANCE_SPOT_SWAP_FEE_RATE,
          });
        }

        if (swapCandidates.length === 0) continue;

        for (const bank of banks) {
          const usdAcquired = capitalArs / bank.ask;
          const fromCoinGross = usdAcquired / buy.totalAsk;
          const hasStaleData = bank.isStale || buy.isStale || sell.isStale;
          const hasClosedMarket = bank.marketStatus !== 'open';
          const isUserPlanEligible =
            isQuotePlanEligible(bank, enabledPlansSet) &&
            isQuotePlanEligible(buy, enabledPlansSet) &&
            isQuotePlanEligible(sell, enabledPlansSet);

          const routeKey = `${bank.slug.toLowerCase()}__${buyKey}__${fromCoin}__${toCoin}__${sellKey}`;

          for (const sc of swapCandidates) {
            const leg1 =
              sc.mode === 'at_buy'
                ? {
                    type: 'same_platform' as CryptoTransferType,
                    network: null,
                    feeCoins: 0,
                    compatible: true,
                    verified: true,
                    hasKnownCost: true,
                    meetsMinimums: true,
                    requiresMemo: false,
                  }
                : evaluateLeg(
                    buy.slug,
                    sc.venueSlug,
                    fromFeesMap,
                    fromCoinGross,
                    sell.totalBid / swapRate,
                  );

            if (!includeIncompatible && !leg1.compatible) continue;

            const amountIntoSwap = Math.max(0, fromCoinGross - leg1.feeCoins);
            const grossToAfterSwap = amountIntoSwap * swapRate;
            const swapFeeCoins = grossToAfterSwap * sc.swapFeeRate;
            const toCoinAfterSwap = Math.max(
              0,
              grossToAfterSwap - swapFeeCoins,
            );

            const leg2 =
              sc.mode === 'at_sell'
                ? {
                    type: 'same_platform' as CryptoTransferType,
                    network: null,
                    feeCoins: 0,
                    compatible: true,
                    verified: true,
                    hasKnownCost: true,
                    meetsMinimums: true,
                    requiresMemo: false,
                  }
                : evaluateLeg(
                    sc.venueSlug,
                    sell.slug,
                    toFeesMap,
                    toCoinAfterSwap,
                    sell.totalBid,
                  );

            if (!includeIncompatible && !leg2.compatible) continue;

            const toCoinNet = Math.max(0, toCoinAfterSwap - leg2.feeCoins);
            const finalArs = toCoinNet * sell.totalBid;
            const swapFeeArs = swapFeeCoins * sell.totalBid;
            const leg1CostArs =
              leg1.feeCoins * swapRate * (1 - sc.swapFeeRate) * sell.totalBid;
            const leg2CostArs = leg2.feeCoins * sell.totalBid;
            const networkCostsArs = leg1CostArs + leg2CostArs;
            const additionalCostsArs = networkCostsArs + swapFeeArs;
            const netProfitArs = finalArs - capitalArs;
            const profitPct = (netProfitArs / capitalArs) * 100;

            const isOperable =
              !hasStaleData &&
              !hasClosedMarket &&
              isUserPlanEligible &&
              usdCompat !== 'incompatible' &&
              sell.arsWithdrawMethod !== 'international' &&
              leg1.compatible &&
              leg1.verified &&
              leg1.hasKnownCost &&
              leg1.meetsMinimums &&
              leg2.compatible &&
              leg2.verified &&
              leg2.hasKnownCost &&
              leg2.meetsMinimums;

            if (onlyOperableNow && (hasStaleData || hasClosedMarket)) continue;

            const warnings: string[] = [];
            if (hasClosedMarket) {
              warnings.push(
                bank.statusReasonEs ??
                  `Mercado bancario cerrado (${bank.hoursLabel})`,
              );
            }
            if (hasStaleData) {
              warnings.push('Cotización desactualizada');
            }
            if (!isUserPlanEligible) {
              warnings.push('Requiere suscripción paga no activada');
            }
            if (usdCompat === 'p2p') warnings.push('Fondeo USD vía P2P');
            if (sell.arsWithdrawMethod === 'p2p') {
              warnings.push('Salida a ARS vía P2P');
            }
            if (!leg1.verified || !leg2.verified) {
              warnings.push('Alguna comisión de red no está verificada');
            }
            if (leg1.requiresMemo || leg2.requiresMemo) {
              warnings.push('Alguna red requiere MEMO/comentario obligatorio');
            }
            if (!leg1.meetsMinimums || !leg2.meetsMinimums) {
              warnings.push(
                'El monto está por debajo del mínimo de alguna red',
              );
            }
            if (!stablecoinSwap) {
              warnings.push(
                'Tasa USDC/USDT en referencia 1:1 (spot temporalmente no disponible)',
              );
            }

            const candidate: Bridge4StepOpportunity = {
              id: `bridge4__${routeKey}`,
              circuitType: 'bridge_4step',
              fromCoin,
              toCoin,
              bank,
              buyCrypto: buy,
              sellCrypto: sell,
              swapVenueSlug: sc.venueSlug,
              swapVenueName: sc.venueName,
              swapVenueUrl: sc.venueUrl,
              swapMode: sc.mode,
              swapRate,
              swapFeeRate: sc.swapFeeRate,
              swapFeeArs,
              capitalArs,
              usdAcquired,
              fromCoinGross,
              leg1TransferType: leg1.type,
              leg1Network: leg1.network,
              leg1FeeCoins: leg1.feeCoins,
              leg1RequiresMemo: leg1.requiresMemo,
              leg1Verified: leg1.verified,
              amountIntoSwap,
              toCoinAfterSwap,
              leg2TransferType: leg2.type,
              leg2Network: leg2.network,
              leg2FeeCoins: leg2.feeCoins,
              leg2RequiresMemo: leg2.requiresMemo,
              leg2Verified: leg2.verified,
              toCoinNet,
              finalArs,
              networkCostsArs,
              additionalCostsArs,
              netProfitArs,
              profitPct,
              usdTransferCompatibility: usdCompat,
              hasStaleData,
              hasClosedMarket,
              isUserPlanEligible,
              isP2pRoute,
              isOperable,
              warnings,
            };

            const existing = uniqueRoutes.get(routeKey);
            if (
              !existing ||
              (candidate.isOperable && !existing.isOperable) ||
              (candidate.isOperable === existing.isOperable &&
                candidate.profitPct > existing.profitPct)
            ) {
              uniqueRoutes.set(routeKey, candidate);
            }
          }
        }
      }
    }
  };

  if (usdcUsd.length > 0 && usdcArs.length > 0) {
    evaluateDirection(
      'USDT',
      'USDC',
      usdtUsd,
      usdcArs,
      usdtFees,
      usdcFees,
      1 / swapAsk,
    );
    evaluateDirection(
      'USDC',
      'USDT',
      usdcUsd,
      usdtArs,
      usdcFees,
      usdtFees,
      swapBid,
    );
  }

  const results = Array.from(uniqueRoutes.values());
  results.sort((a, b) => {
    if (a.isOperable !== b.isOperable) return a.isOperable ? -1 : 1;
    if (Math.abs(b.profitPct - a.profitPct) > 1e-9) {
      return b.profitPct - a.profitPct;
    }
    return a.additionalCostsArs - b.additionalCostsArs;
  });

  return results.slice(0, maxResults);
}

/**
 * Calcula vueltas directas con swap (sin pasar por dólar oficial):
 * ARS -> fromCoin -> Swap (USDT <-> USDC) -> toCoin -> ARS.
 */
export function computeDirectCryptoSwapOpportunities(params: {
  usdtArs: CryptoQuote[];
  usdtFees: UsdtFeesMap;
  usdcArs?: CryptoQuote[];
  usdcFees?: UsdtFeesMap;
  stablecoinSwap?: StablecoinSwapQuote | null;
  options: ArbitrageFilterOptions;
}): DirectCryptoSwapOpportunity[] {
  const {
    usdtArs,
    usdtFees,
    usdcArs = [],
    usdcFees = {},
    stablecoinSwap,
    options,
  } = params;

  if (usdtArs.length === 0 || usdcArs.length === 0) return [];

  const capitalArs = Number.isFinite(options.capitalArs)
    ? Math.max(1000, options.capitalArs)
    : 1_000_000;
  const exchangeFilter =
    options.selectedExchanges !== undefined
      ? new Set(options.selectedExchanges.map((s) => s.toLowerCase()))
      : null;
  const onlyOperableNow = options.onlyOperableNow ?? true;
  const includeP2p = options.includeP2p ?? true;
  const includeIncompatible = options.includeIncompatible ?? false;
  const maxResults = options.maxResults ?? 50;
  const enabledPlansSet = new Set(
    (options.enabledPlans ?? []).map((p) => p.toLowerCase()),
  );

  const swapAsk =
    stablecoinSwap &&
    Number.isFinite(stablecoinSwap.ask) &&
    stablecoinSwap.ask > 0
      ? stablecoinSwap.ask
      : 1;
  const swapBid =
    stablecoinSwap &&
    Number.isFinite(stablecoinSwap.bid) &&
    stablecoinSwap.bid > 0
      ? stablecoinSwap.bid
      : 1;

  const binanceMeta = getExchangeMeta('binance');
  const binanceAllowed =
    !exchangeFilter ||
    exchangeFilter.has('binance') ||
    exchangeFilter.has('binancep2p');

  const uniqueRoutes = new Map<string, DirectCryptoSwapOpportunity>();

  const evaluateLeg = (
    fromSlug: string,
    toSlug: string,
    feesMap: UsdtFeesMap,
    grossCoins: number,
    exitBidArs: number,
  ) => {
    const resolved = resolveCryptoTransfer(fromSlug, toSlug, feesMap, {
      usdtGross: grossCoins,
      sellTotalBid: exitBidArs,
      capitalArs,
    });
    const opt = resolved.selectedOption;
    return {
      type: resolved.type,
      network: resolved.network,
      feeCoins: resolved.feeUsdt,
      compatible: resolved.compatible,
      verified:
        resolved.type === 'same_platform' ||
        resolved.type === 'internal' ||
        Boolean(opt?.verified),
      hasKnownCost:
        resolved.type !== 'onchain' ||
        (opt !== null && opt.withdrawFeeUsdt !== null),
      meetsMinimums:
        resolved.type !== 'onchain' || (opt?.meetsMinimums ?? true),
      requiresMemo: Boolean(opt?.requiresMemo),
    };
  };

  const evaluateDirection = (
    fromCoin: StablecoinSymbol,
    toCoin: StablecoinSymbol,
    rawBuyers: CryptoQuote[],
    rawSellers: CryptoQuote[],
    fromFeesMap: UsdtFeesMap,
    toFeesMap: UsdtFeesMap,
    swapRate: number,
  ) => {
    const buyers = rawBuyers.filter((q) => {
      if (q.totalAsk <= 0 || !Number.isFinite(q.totalAsk)) return false;
      if (exchangeFilter && !exchangeFilter.has(q.slug.toLowerCase())) {
        return false;
      }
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

    const sellers = rawSellers.filter((q) => {
      if (!q.hasLiquidity || q.totalBid <= 0 || !Number.isFinite(q.totalBid)) {
        return false;
      }
      if (exchangeFilter && !exchangeFilter.has(q.slug.toLowerCase())) {
        return false;
      }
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

    for (const buy of buyers) {
      const buyKey = buy.slug.toLowerCase();
      const buyMeta = getExchangeMeta(buyKey);
      const buySwapFee = resolveSwapFeeRateForSlug(buyKey);

      for (const sell of sellers) {
        const sellKey = sell.slug.toLowerCase();
        const sellMeta = getExchangeMeta(sellKey);
        const sellSwapFee = resolveSwapFeeRateForSlug(sellKey);

        const isP2pRoute =
          buy.arsWithdrawMethod === 'p2p' || sell.arsWithdrawMethod === 'p2p';
        if (!includeP2p && isP2pRoute) continue;

        const swapCandidates: Array<{
          mode: 'at_buy' | 'at_sell' | 'via_binance';
          venueSlug: string;
          venueName: string;
          venueUrl: string | null;
          swapFeeRate: number;
        }> = [];

        if (buySwapFee !== null) {
          swapCandidates.push({
            mode: 'at_buy',
            venueSlug: buyKey,
            venueName: buy.name,
            venueUrl: buy.url,
            swapFeeRate: buySwapFee,
          });
        }
        if (sellSwapFee !== null && sellKey !== buyKey) {
          swapCandidates.push({
            mode: 'at_sell',
            venueSlug: sellKey,
            venueName: sell.name,
            venueUrl: sell.url,
            swapFeeRate: sellSwapFee,
          });
        }
        if (
          binanceAllowed &&
          buyMeta.internalGroup !== 'binance' &&
          sellMeta.internalGroup !== 'binance'
        ) {
          swapCandidates.push({
            mode: 'via_binance',
            venueSlug: 'binance',
            venueName: binanceMeta.name,
            venueUrl: binanceMeta.url,
            swapFeeRate: BINANCE_SPOT_SWAP_FEE_RATE,
          });
        }

        if (swapCandidates.length === 0) continue;

        const fromCoinGross = capitalArs / buy.totalAsk;
        const hasStaleData = buy.isStale || sell.isStale;
        const isUserPlanEligible =
          isQuotePlanEligible(buy, enabledPlansSet) &&
          isQuotePlanEligible(sell, enabledPlansSet);
        const routeKey = `${buyKey}__${fromCoin}__${toCoin}__${sellKey}`;

        for (const sc of swapCandidates) {
          const leg1 =
            sc.mode === 'at_buy'
              ? {
                  type: 'same_platform' as CryptoTransferType,
                  network: null,
                  feeCoins: 0,
                  compatible: true,
                  verified: true,
                  hasKnownCost: true,
                  meetsMinimums: true,
                  requiresMemo: false,
                }
              : evaluateLeg(
                  buy.slug,
                  sc.venueSlug,
                  fromFeesMap,
                  fromCoinGross,
                  sell.totalBid / swapRate,
                );

          if (!includeIncompatible && !leg1.compatible) continue;

          const amountIntoSwap = Math.max(0, fromCoinGross - leg1.feeCoins);
          const grossToAfterSwap = amountIntoSwap * swapRate;
          const swapFeeCoins = grossToAfterSwap * sc.swapFeeRate;
          const toCoinAfterSwap = Math.max(0, grossToAfterSwap - swapFeeCoins);

          const leg2 =
            sc.mode === 'at_sell'
              ? {
                  type: 'same_platform' as CryptoTransferType,
                  network: null,
                  feeCoins: 0,
                  compatible: true,
                  verified: true,
                  hasKnownCost: true,
                  meetsMinimums: true,
                  requiresMemo: false,
                }
              : evaluateLeg(
                  sc.venueSlug,
                  sell.slug,
                  toFeesMap,
                  toCoinAfterSwap,
                  sell.totalBid,
                );

          if (!includeIncompatible && !leg2.compatible) continue;

          const toCoinNet = Math.max(0, toCoinAfterSwap - leg2.feeCoins);
          const finalArs = toCoinNet * sell.totalBid;
          const swapFeeArs = swapFeeCoins * sell.totalBid;
          const leg1CostArs =
            leg1.feeCoins * swapRate * (1 - sc.swapFeeRate) * sell.totalBid;
          const leg2CostArs = leg2.feeCoins * sell.totalBid;
          const networkCostsArs = leg1CostArs + leg2CostArs;
          const additionalCostsArs = networkCostsArs + swapFeeArs;
          const netProfitArs = finalArs - capitalArs;
          const profitPct = (netProfitArs / capitalArs) * 100;

          const isOperable =
            !hasStaleData &&
            isUserPlanEligible &&
            buy.arsWithdrawMethod !== 'international' &&
            sell.arsWithdrawMethod !== 'international' &&
            leg1.compatible &&
            leg1.verified &&
            leg1.hasKnownCost &&
            leg1.meetsMinimums &&
            leg2.compatible &&
            leg2.verified &&
            leg2.hasKnownCost &&
            leg2.meetsMinimums;

          if (onlyOperableNow && hasStaleData) continue;

          const warnings: string[] = [];
          if (hasStaleData) warnings.push('Cotización desactualizada');
          if (!isUserPlanEligible) {
            warnings.push('Requiere suscripción paga no activada');
          }
          if (buy.arsWithdrawMethod === 'p2p') {
            warnings.push('Compra en ARS vía P2P');
          }
          if (sell.arsWithdrawMethod === 'p2p') {
            warnings.push('Venta en ARS vía P2P');
          }
          if (!leg1.verified || !leg2.verified) {
            warnings.push('Alguna comisión de red no está verificada');
          }
          if (leg1.requiresMemo || leg2.requiresMemo) {
            warnings.push('Alguna red requiere MEMO/comentario obligatorio');
          }
          if (!leg1.meetsMinimums || !leg2.meetsMinimums) {
            warnings.push('El monto está por debajo del mínimo de alguna red');
          }
          if (!stablecoinSwap) {
            warnings.push(
              'Tasa USDC/USDT en referencia 1:1 (spot temporalmente no disponible)',
            );
          }

          const candidate: DirectCryptoSwapOpportunity = {
            id: `dswap__${routeKey}`,
            circuitType: 'direct_swap',
            fromCoin,
            toCoin,
            buyQuote: buy,
            sellQuote: sell,
            swapVenueSlug: sc.venueSlug,
            swapVenueName: sc.venueName,
            swapVenueUrl: sc.venueUrl,
            swapMode: sc.mode,
            swapRate,
            swapFeeRate: sc.swapFeeRate,
            swapFeeArs,
            capitalArs,
            fromCoinGross,
            leg1TransferType: leg1.type,
            leg1Network: leg1.network,
            leg1FeeCoins: leg1.feeCoins,
            leg1RequiresMemo: leg1.requiresMemo,
            leg1Verified: leg1.verified,
            amountIntoSwap,
            toCoinAfterSwap,
            leg2TransferType: leg2.type,
            leg2Network: leg2.network,
            leg2FeeCoins: leg2.feeCoins,
            leg2RequiresMemo: leg2.requiresMemo,
            leg2Verified: leg2.verified,
            toCoinNet,
            finalArs,
            networkCostsArs,
            additionalCostsArs,
            netProfitArs,
            profitPct,
            hasStaleData,
            isUserPlanEligible,
            isP2pRoute,
            isOperable,
            warnings,
          };

          const existing = uniqueRoutes.get(routeKey);
          if (
            !existing ||
            (candidate.isOperable && !existing.isOperable) ||
            (candidate.isOperable === existing.isOperable &&
              candidate.profitPct > existing.profitPct)
          ) {
            uniqueRoutes.set(routeKey, candidate);
          }
        }
      }
    }
  };

  evaluateDirection(
    'USDT',
    'USDC',
    usdtArs,
    usdcArs,
    usdtFees,
    usdcFees,
    1 / swapAsk,
  );
  evaluateDirection(
    'USDC',
    'USDT',
    usdcArs,
    usdtArs,
    usdcFees,
    usdtFees,
    swapBid,
  );

  const results = Array.from(uniqueRoutes.values());
  results.sort((a, b) => {
    if (a.isOperable !== b.isOperable) return a.isOperable ? -1 : 1;
    if (Math.abs(b.profitPct - a.profitPct) > 1e-9) {
      return b.profitPct - a.profitPct;
    }
    return a.additionalCostsArs - b.additionalCostsArs;
  });

  return results.slice(0, maxResults);
}

export function buildUnifiedArbitrageRanking(params: {
  classic: ArbitrageOpportunity[];
  direct: DirectCryptoOpportunity[];
  bridge: Bridge4StepOpportunity[];
  directSwap?: DirectCryptoSwapOpportunity[];
  maxResults?: number;
}): UnifiedArbitrageItem[] {
  const { classic, direct, bridge, directSwap = [], maxResults = 80 } = params;
  const items: UnifiedArbitrageItem[] = [
    ...classic.map((opp) => ({ circuitType: 'classic' as const, opp })),
    ...direct.map((opp) => ({ circuitType: 'direct_crypto' as const, opp })),
    ...bridge.map((opp) => ({ circuitType: 'bridge_4step' as const, opp })),
    ...directSwap.map((opp) => ({ circuitType: 'direct_swap' as const, opp })),
  ];

  items.sort((a, b) => {
    if (a.opp.isOperable !== b.opp.isOperable) {
      return a.opp.isOperable ? -1 : 1;
    }
    if (Math.abs(b.opp.profitPct - a.opp.profitPct) > 1e-9) {
      return b.opp.profitPct - a.opp.profitPct;
    }
    return a.opp.additionalCostsArs - b.opp.additionalCostsArs;
  });

  return items.slice(0, maxResults);
}
