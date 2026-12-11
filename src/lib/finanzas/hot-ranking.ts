import { computeArbitrageOpportunities } from './arbitrage';
import { resolveEntityLogoUrl } from './entity-logos';
import { getExchangeMeta, sanitizeExternalUrl } from './platforms';
import type {
  CryptoQuote,
  EntityKind,
  EntityRecord,
  HotEntitiesRankingResult,
  HotEntityCategoryFilter,
  HotEntityRankItem,
  HotEntityRole,
  MarketSnapshot,
  OfficialUsdQuote,
} from './types';

interface CandidateAccumulator {
  entityId: string;
  name: string;
  kind: EntityKind;
  logoUrl: string | null;
  officialUrl: string | null;
  catalogEntityId: string | null;
  roles: Set<HotEntityRole>;
  bankSlugs: Set<string>;
  exchangeSlugs: Set<string>;
  usdQuotes: OfficialUsdQuote[];
  usdtUsdQuotes: CryptoQuote[];
  usdtArsQuotes: CryptoQuote[];
  weightedTopAppearances: number;
  topRoutesCount: number;
  bestRouteProfitPct: number | null;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function pickBestValue<T>(
  items: T[],
  getPrice: (item: T) => number,
  isStale: (item: T) => boolean,
  mode: 'min' | 'max',
): number | null {
  if (items.length === 0) return null;
  const fresh = items.filter((item) => !isStale(item));
  const pool = fresh.length > 0 ? fresh : items;
  let best = getPrice(pool[0]);
  for (let i = 1; i < pool.length; i++) {
    const val = getPrice(pool[i]);
    if (mode === 'min' ? val < best : val > best) {
      best = val;
    }
  }
  return Number.isFinite(best) && best > 0 ? best : null;
}

function computeLegNormalizedScore(
  value: number | null,
  sortedPeers: number[],
  lowerIsBetter: boolean,
): number | null {
  if (value === null || !Number.isFinite(value) || sortedPeers.length === 0) {
    return null;
  }
  if (sortedPeers.length === 1) {
    return 0.75;
  }

  const best = sortedPeers[0];
  const worst = sortedPeers[sortedPeers.length - 1];
  const span = Math.abs(worst - best);
  if (span < 1e-9) {
    return 1;
  }

  let strictlyBetter = 0;
  for (const peer of sortedPeers) {
    if (lowerIsBetter ? peer < value - 1e-9 : peer > value + 1e-9) {
      strictlyBetter++;
    }
  }
  const rankPercentile = clamp(
    1 - strictlyBetter / (sortedPeers.length - 1),
    0,
    1,
  );
  const priceProximity = lowerIsBetter
    ? clamp((worst - value) / (worst - best), 0, 1)
    : clamp((value - worst) / (best - worst), 0, 1);

  return 0.5 * rankPercentile + 0.5 * priceProximity;
}

function roleOrderSort(roles: Set<HotEntityRole>): HotEntityRole[] {
  const order: HotEntityRole[] = ['usd_buy', 'usdt_buy', 'usdt_sell'];
  return order.filter((r) => roles.has(r));
}

export function computeHotEntitiesRanking(params: {
  snapshot: MarketSnapshot;
  entities?: EntityRecord[];
  capitalArs?: number;
  category?: HotEntityCategoryFilter;
  limit?: number;
  includeP2p?: boolean;
}): HotEntitiesRankingResult {
  const {
    snapshot,
    entities = [],
    category = 'all',
    limit = 10,
    includeP2p = false,
  } = params;

  const rawCapital = params.capitalArs ?? snapshot.capitalArs;
  const capitalArs =
    typeof rawCapital === 'number' &&
    Number.isFinite(rawCapital) &&
    rawCapital >= 1000
      ? rawCapital
      : 1_000_000;

  const safeLimit =
    limit === 15 ? 15 : Math.max(1, Math.min(50, Math.round(limit)));

  const bankCatalogMap = new Map<string, EntityRecord>();
  const exchangeCatalogMap = new Map<string, EntityRecord>();
  for (const entity of entities) {
    for (const slug of entity.comparadolarSlugs) {
      bankCatalogMap.set(slug.toLowerCase(), entity);
    }
    for (const slug of entity.criptoyaSlugs) {
      exchangeCatalogMap.set(slug.toLowerCase(), entity);
    }
  }

  const candidates = new Map<string, CandidateAccumulator>();
  const bankSlugToEntityId = new Map<string, string>();
  const exchangeSlugToEntityId = new Map<string, string>();

  const ensureCandidate = (
    entityId: string,
    fallback: {
      name: string;
      kind: EntityKind;
      url: string | null;
      catalog?: EntityRecord;
    },
  ): CandidateAccumulator => {
    const existing = candidates.get(entityId);
    if (existing) {
      if (!existing.officialUrl && fallback.url) {
        existing.officialUrl = sanitizeExternalUrl(fallback.url);
      }
      return existing;
    }

    const catalog = fallback.catalog;
    const resolvedOfficialUrl =
      sanitizeExternalUrl(catalog?.officialUrl) ??
      sanitizeExternalUrl(fallback.url);
    const created: CandidateAccumulator = {
      entityId,
      name: catalog?.name ?? fallback.name,
      kind: catalog?.kind ?? fallback.kind,
      logoUrl: resolveEntityLogoUrl({
        upstreamLogoUrl: catalog?.logoUrl,
        id: entityId,
        slugs: [entityId],
        officialUrl: resolvedOfficialUrl,
      }),
      officialUrl: resolvedOfficialUrl,
      catalogEntityId: catalog?.id ?? null,
      roles: new Set<HotEntityRole>(),
      bankSlugs: new Set<string>(),
      exchangeSlugs: new Set<string>(),
      usdQuotes: [],
      usdtUsdQuotes: [],
      usdtArsQuotes: [],
      weightedTopAppearances: 0,
      topRoutesCount: 0,
      bestRouteProfitPct: null,
    };
    candidates.set(entityId, created);
    return created;
  };

  for (const quote of snapshot.officialUsd) {
    if (!Number.isFinite(quote.ask) || quote.ask <= 0) continue;
    const slugLower = quote.slug.toLowerCase();
    const catalog = bankCatalogMap.get(slugLower);
    const entityId = catalog?.id ?? slugLower;
    const acc = ensureCandidate(entityId, {
      name: quote.name,
      kind: quote.isBank ? 'bank' : 'wallet',
      url: quote.url,
      catalog,
    });
    acc.roles.add('usd_buy');
    acc.bankSlugs.add(quote.slug);
    acc.usdQuotes.push(quote);
    if (!acc.logoUrl) {
      acc.logoUrl = resolveEntityLogoUrl({
        id: entityId,
        slugs: [slugLower],
        officialUrl: acc.officialUrl,
      });
    }
    bankSlugToEntityId.set(slugLower, entityId);
  }

  const registerCryptoQuote = (
    quote: CryptoQuote,
    role: 'usdt_buy' | 'usdt_sell',
  ) => {
    const price = role === 'usdt_buy' ? quote.totalAsk : quote.totalBid;
    if (!quote.hasLiquidity || !Number.isFinite(price) || price <= 0) return;

    const isP2pQuote =
      quote.slug.toLowerCase().includes('p2p') ||
      (role === 'usdt_buy'
        ? quote.usdDepositMethod === 'p2p'
        : quote.arsWithdrawMethod === 'p2p');
    if (!includeP2p && isP2pQuote) return;

    const slugLower = quote.slug.toLowerCase();
    const catalog = exchangeCatalogMap.get(slugLower);
    const meta = getExchangeMeta(slugLower);
    const entityId = catalog?.id ?? meta.internalGroup ?? slugLower;
    const acc = ensureCandidate(entityId, {
      name: meta.name || quote.name,
      kind: 'exchange',
      url: quote.url ?? meta.url,
      catalog,
    });
    acc.roles.add(role);
    acc.exchangeSlugs.add(quote.slug);
    if (!acc.logoUrl) {
      acc.logoUrl = resolveEntityLogoUrl({
        id: entityId,
        slugs: [slugLower],
        officialUrl: acc.officialUrl,
      });
    }
    if (role === 'usdt_buy') {
      acc.usdtUsdQuotes.push(quote);
    } else {
      acc.usdtArsQuotes.push(quote);
    }
    exchangeSlugToEntityId.set(slugLower, entityId);
  };

  for (const quote of snapshot.usdtUsd) {
    registerCryptoQuote(quote, 'usdt_buy');
  }
  for (const quote of snapshot.usdtArs) {
    registerCryptoQuote(quote, 'usdt_sell');
  }
  for (const quote of snapshot.usdcUsd ?? []) {
    registerCryptoQuote(quote, 'usdt_buy');
  }
  for (const quote of snapshot.usdcArs ?? []) {
    registerCryptoQuote(quote, 'usdt_sell');
  }

  // Evaluar todas las vueltas del mercado (USDT + USDC, sin filtrar por plataformas del usuario)
  let usedOffHoursFallback = false;
  let routes = computeArbitrageOpportunities({
    officialUsd: snapshot.officialUsd,
    usdtUsd: snapshot.usdtUsd,
    usdtArs: snapshot.usdtArs,
    usdtFees: snapshot.usdtFees,
    usdcUsd: snapshot.usdcUsd,
    usdcArs: snapshot.usdcArs,
    usdcFees: snapshot.usdcFees,
    options: {
      capitalArs,
      onlyOperableNow: true,
      includeP2p,
      includeIncompatible: false,
      maxResults: 100,
    },
  });

  if (routes.length < 5) {
    const allHoursRoutes = computeArbitrageOpportunities({
      officialUsd: snapshot.officialUsd,
      usdtUsd: snapshot.usdtUsd,
      usdtArs: snapshot.usdtArs,
      usdtFees: snapshot.usdtFees,
      usdcUsd: snapshot.usdcUsd,
      usdcArs: snapshot.usdcArs,
      usdcFees: snapshot.usdcFees,
      options: {
        capitalArs,
        onlyOperableNow: false,
        includeP2p,
        includeIncompatible: false,
        maxResults: 100,
      },
    });
    if (allHoursRoutes.length > routes.length) {
      routes = allHoursRoutes;
      usedOffHoursFallback = true;
    }
  }

  const nonStaleRoutes = routes.filter((r) => !r.hasStaleData);
  const topRoutePool = nonStaleRoutes.length >= 5 ? nonStaleRoutes : routes;
  const topRoutes = topRoutePool.slice(0, 25);

  for (let idx = 0; idx < topRoutes.length; idx++) {
    const route = topRoutes[idx];
    const weight = 1 / (idx + 1);
    const involvedIds = new Set<string>();

    const bankId = bankSlugToEntityId.get(route.bank.slug.toLowerCase());
    if (bankId) involvedIds.add(bankId);

    const buyId = exchangeSlugToEntityId.get(route.buyUsdt.slug.toLowerCase());
    if (buyId) involvedIds.add(buyId);

    const sellId = exchangeSlugToEntityId.get(
      route.sellUsdt.slug.toLowerCase(),
    );
    if (sellId) involvedIds.add(sellId);

    for (const id of involvedIds) {
      const acc = candidates.get(id);
      if (!acc) continue;
      acc.weightedTopAppearances += weight;
      acc.topRoutesCount += 1;
      if (
        acc.bestRouteProfitPct === null ||
        route.profitPct > acc.bestRouteProfitPct
      ) {
        acc.bestRouteProfitPct = route.profitPct;
      }
    }
  }

  // Preparar métricas intermedias y pares para normalización relativa
  interface PreparedCandidate {
    acc: CandidateAccumulator;
    isBankOnly: boolean;
    is24x7: boolean;
    isOpenNow: boolean;
    hasStaleOnly: boolean;
    hasLocalFiatRail: boolean;
    isP2pOnly: boolean;
    bestUsdOficialAsk: number | null;
    bestUsdtUsdAsk: number | null;
    bestUsdtArsBid: number | null;
    minWithdrawFeeUsdt: number | null;
  }

  const prepared: PreparedCandidate[] = [];
  for (const acc of candidates.values()) {
    const bestUsdOficialAsk = pickBestValue(
      acc.usdQuotes,
      (q) => q.ask,
      (q) => q.isStale,
      'min',
    );
    const bestUsdtUsdAsk = pickBestValue(
      acc.usdtUsdQuotes,
      (q) => q.totalAsk,
      (q) => q.isStale,
      'min',
    );
    const bestUsdtArsBid = pickBestValue(
      acc.usdtArsQuotes,
      (q) => q.totalBid,
      (q) => q.isStale,
      'max',
    );

    const allQuotes = [
      ...acc.usdQuotes,
      ...acc.usdtUsdQuotes,
      ...acc.usdtArsQuotes,
    ];
    const hasFreshQuote = allQuotes.some((q) => !q.isStale);
    const hasStaleOnly = allQuotes.length > 0 && !hasFreshQuote;

    const hasCrypto =
      acc.usdtUsdQuotes.length > 0 || acc.usdtArsQuotes.length > 0;
    const isBankOnly = acc.roles.has('usd_buy') && !hasCrypto;

    const is24x7 = hasCrypto || acc.usdQuotes.some((q) => q.is24x7);
    const isOpenNow =
      hasCrypto || acc.usdQuotes.some((q) => q.marketStatus === 'open');

    const cryptoQuotes = [...acc.usdtUsdQuotes, ...acc.usdtArsQuotes];
    const hasLocalCryptoRail = cryptoQuotes.some(
      (q) =>
        q.usdDepositMethod === 'cbu_ar' || q.arsWithdrawMethod === 'cvu_cbu',
    );
    const hasLocalFiatRail = acc.roles.has('usd_buy') || hasLocalCryptoRail;
    const isP2pOnly =
      hasCrypto &&
      !acc.roles.has('usd_buy') &&
      !hasLocalCryptoRail &&
      cryptoQuotes.every(
        (q) => q.usdDepositMethod === 'p2p' || q.arsWithdrawMethod === 'p2p',
      );

    let minWithdrawFeeUsdt: number | null = null;
    for (const slug of acc.exchangeSlugs) {
      const fees = snapshot.usdtFees[slug.toLowerCase()];
      if (!fees) continue;
      for (const data of Object.values(fees)) {
        if (data?.withdrawEnabled === false) continue;
        if (
          typeof data?.withdraw === 'number' &&
          Number.isFinite(data.withdraw) &&
          data.withdraw >= 0
        ) {
          if (
            minWithdrawFeeUsdt === null ||
            data.withdraw < minWithdrawFeeUsdt
          ) {
            minWithdrawFeeUsdt = data.withdraw;
          }
        }
      }
    }

    prepared.push({
      acc,
      isBankOnly,
      is24x7,
      isOpenNow,
      hasStaleOnly,
      hasLocalFiatRail,
      isP2pOnly,
      bestUsdOficialAsk,
      bestUsdtUsdAsk,
      bestUsdtArsBid,
      minWithdrawFeeUsdt,
    });
  }

  const collectPeerValues = (
    pick: (item: PreparedCandidate) => number | null,
    sortAsc: boolean,
  ): number[] => {
    const fresh = prepared
      .filter((p) => !p.hasStaleOnly && pick(p) !== null)
      .map((p) => pick(p) as number);
    const pool =
      fresh.length >= 2
        ? fresh
        : prepared
            .filter((p) => pick(p) !== null)
            .map((p) => pick(p) as number);
    return pool.sort((a, b) => (sortAsc ? a - b : b - a));
  };

  const usdPeers = collectPeerValues((p) => p.bestUsdOficialAsk, true);
  const usdtUsdPeers = collectPeerValues((p) => p.bestUsdtUsdAsk, true);
  const usdtArsPeers = collectPeerValues((p) => p.bestUsdtArsBid, false);

  let maxWeightedBank = 0;
  let maxWeightedCrypto = 0;
  for (const item of prepared) {
    if (item.isBankOnly) {
      maxWeightedBank = Math.max(
        maxWeightedBank,
        item.acc.weightedTopAppearances,
      );
    } else {
      maxWeightedCrypto = Math.max(
        maxWeightedCrypto,
        item.acc.weightedTopAppearances,
      );
    }
  }

  const scoredAll: HotEntityRankItem[] = prepared.map((item) => {
    const { acc } = item;

    const legScores: Array<{ role: HotEntityRole; score: number }> = [];
    const usdLeg = computeLegNormalizedScore(
      item.bestUsdOficialAsk,
      usdPeers,
      true,
    );
    if (usdLeg !== null) legScores.push({ role: 'usd_buy', score: usdLeg });

    const buyLeg = computeLegNormalizedScore(
      item.bestUsdtUsdAsk,
      usdtUsdPeers,
      true,
    );
    if (buyLeg !== null) legScores.push({ role: 'usdt_buy', score: buyLeg });

    const sellLeg = computeLegNormalizedScore(
      item.bestUsdtArsBid,
      usdtArsPeers,
      false,
    );
    if (sellLeg !== null) legScores.push({ role: 'usdt_sell', score: sellLeg });

    const sortedLegs = legScores.map((l) => l.score).sort((a, b) => b - a);
    let rawPriceScore = 0;
    if (item.isBankOnly) {
      rawPriceScore = (sortedLegs[0] ?? 0) * 36;
    } else {
      rawPriceScore = (sortedLegs[0] ?? 0) * 32 + (sortedLegs[1] ?? 0) * 8;
    }
    if (item.hasStaleOnly) {
      rawPriceScore *= 0.35;
    }
    const priceScore = clamp(rawPriceScore, 0, 40);

    const groupMaxWeight = item.isBankOnly
      ? maxWeightedBank
      : maxWeightedCrypto;
    const weightedNorm =
      groupMaxWeight > 0
        ? (acc.weightedTopAppearances / groupMaxWeight) * 25
        : 0;
    let profitBonus = 0;
    if (acc.bestRouteProfitPct !== null) {
      if (acc.bestRouteProfitPct > 0) {
        profitBonus = Math.min(10, 4 + acc.bestRouteProfitPct * 3);
      } else if (acc.bestRouteProfitPct >= -1.5) {
        profitBonus = Math.max(0, (1.5 + acc.bestRouteProfitPct) * 2);
      }
    }
    const arbitrageScore = clamp(weightedNorm + profitBonus, 0, 35);

    const fiatPts = item.hasLocalFiatRail ? 6 : item.isP2pOnly ? 3 : 1;
    const circuitPts =
      acc.roles.size >= 2 ? 5 : acc.roles.has('usd_buy') ? 4 : 2;
    const lowFeePts =
      (acc.roles.has('usdt_buy') && acc.roles.has('usdt_sell')) ||
      acc.roles.has('usd_buy') ||
      (item.minWithdrawFeeUsdt !== null && item.minWithdrawFeeUsdt <= 1)
        ? 4
        : item.minWithdrawFeeUsdt !== null && item.minWithdrawFeeUsdt <= 3
          ? 2
          : 0;
    const versatilityScore = clamp(fiatPts + circuitPts + lowFeePts, 0, 15);

    const hoursPts = item.is24x7 ? 5 : item.isOpenNow ? 3 : 1;
    const freshPts = !item.hasStaleOnly ? 5 : 0;
    const availabilityScore = clamp(hoursPts + freshPts, 0, 10);

    const heatScore = Math.round(
      clamp(
        priceScore + arbitrageScore + versatilityScore + availabilityScore,
        0,
        100,
      ),
    );

    return {
      rank: 0,
      entityId: acc.entityId,
      name: acc.name,
      kind: acc.kind,
      logoUrl: acc.logoUrl,
      officialUrl: acc.officialUrl,
      heatScore,
      breakdown: {
        priceScore: Math.round(priceScore),
        arbitrageScore: Math.round(arbitrageScore),
        versatilityScore: Math.round(versatilityScore),
        availabilityScore: Math.round(availabilityScore),
      },
      roles: roleOrderSort(acc.roles),
      is24x7: item.is24x7,
      isOpenNow: item.isOpenNow,
      hasStaleOnly: item.hasStaleOnly,
      hasLocalFiatRail: item.hasLocalFiatRail,
      isP2pOnly: item.isP2pOnly,
      bestUsdOficialAsk: item.bestUsdOficialAsk,
      bestUsdtUsdAsk: item.bestUsdtUsdAsk,
      bestUsdtArsBid: item.bestUsdtArsBid,
      minWithdrawFeeUsdt: item.minWithdrawFeeUsdt,
      bestRouteProfitPct: acc.bestRouteProfitPct,
      topRoutesCount: acc.topRoutesCount,
      bankSlugs: Array.from(acc.bankSlugs),
      exchangeSlugs: Array.from(acc.exchangeSlugs),
      catalogEntityId: acc.catalogEntityId,
    };
  });

  const filtered = scoredAll.filter((item) => {
    if (category === 'banks') return item.roles.includes('usd_buy');
    if (category === 'exchanges') {
      return (
        item.roles.includes('usdt_buy') || item.roles.includes('usdt_sell')
      );
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (b.heatScore !== a.heatScore) return b.heatScore - a.heatScore;
    if (b.topRoutesCount !== a.topRoutesCount) {
      return b.topRoutesCount - a.topRoutesCount;
    }
    const profitA = a.bestRouteProfitPct ?? -999;
    const profitB = b.bestRouteProfitPct ?? -999;
    if (profitB !== profitA) return profitB - profitA;
    return a.name.localeCompare(b.name, 'es-AR');
  });

  const sliced = filtered.slice(0, safeLimit).map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  return {
    computedAt: snapshot.fetchedAt,
    evaluatedRoutesCount: topRoutes.length,
    usedOffHoursFallback,
    totalCandidates: filtered.length,
    items: sliced,
  };
}
