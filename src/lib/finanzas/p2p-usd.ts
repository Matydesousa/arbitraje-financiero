import { getExchangeMeta, sanitizeExternalUrl } from './platforms';
import type { CryptoQuote } from './types';

/**
 * Métodos de pago oficiales en Binance P2P (fiat USD) correspondientes
 * exclusivamente a bancos/transferencias locales en USD de Argentina (CBU/CA USD).
 * Excluye explícitamente billeteras internacionales (Wise, AirTM, Takenos, DolarApp,
 * Prex, Zelle, etc.) y bancos extranjeros homónimos (p. ej. BancoHipotecario SV).
 */
export const AR_LOCAL_USD_PAY_TYPES = [
  'BankArgentina',
  'BancoBrubankNew',
  'SantanderArgentina',
  'NaranjaX',
  'UalaNew',
  'UalaNewest',
  'Reba',
] as const;

const AR_LOCAL_USD_PAY_TYPES_SET = new Set<string>(AR_LOCAL_USD_PAY_TYPES);

/**
 * Códigos oficiales en Bybit P2P (`queryAllPaymentList`) de medios bancarios /
 * billeteras locales argentinas compatibles para USD CBU/CA:
 * `196` Bank Transfer (Argentina), `123` Banco Brubank, `134` Ualá, `768` Naranja X.
 */
export const BYBIT_AR_LOCAL_USD_PAYMENTS = [
  '196',
  '123',
  '134',
  '768',
] as const;

/**
 * Códigos oficiales en Bybit P2P para liquidación ARS local en Argentina:
 * suma `129` Mercado Pago y `809` Personal Pay.
 */
export const BYBIT_AR_LOCAL_ARS_PAYMENTS = [
  '196',
  '123',
  '129',
  '134',
  '768',
  '809',
] as const;

const BYBIT_AR_LOCAL_USD_PAYMENTS_SET = new Set<string>(
  BYBIT_AR_LOCAL_USD_PAYMENTS,
);
const BYBIT_AR_LOCAL_ARS_PAYMENTS_SET = new Set<string>(
  BYBIT_AR_LOCAL_ARS_PAYMENTS,
);

export interface BinanceP2pLocalQuote {
  ask: number | null;
  bid: number | null;
  fetchedAtMs: number;
}

interface RawBinanceP2pAdItem {
  advertiser?: {
    userType?: unknown;
    monthFinishRate?: unknown;
  };
  adv?: {
    price?: unknown;
    surplusAmount?: unknown;
    minSingleTransAmount?: unknown;
    maxSingleTransAmount?: unknown;
    isTradable?: unknown;
    tradeMethods?: Array<{
      identifier?: unknown;
    }>;
  };
}

interface ParsedLocalAd {
  price: number;
  availCoin: number;
  minUsd: number;
  maxUsd: number;
}

function selectBestUsdP2pPrice(
  ads: ParsedLocalAd[],
  targetUsd: number,
  side: 'buy' | 'sell',
): number | null {
  if (ads.length === 0) return null;

  // Orden natural por mejor precio según lado: BUY más barato primero; SELL más alto primero.
  const sorted = [...ads].sort((a, b) =>
    side === 'buy' ? a.price - b.price : b.price - a.price,
  );

  // Buscar primero el mejor anuncio cuyo rango [min, max] y liquidez cubran de una vez el monto.
  const singleMatch = sorted.find(
    (ad) =>
      targetUsd >= ad.minUsd &&
      targetUsd <= ad.maxUsd &&
      ad.availCoin * ad.price >= targetUsd,
  );
  if (singleMatch) {
    return Number(singleMatch.price.toFixed(4));
  }

  // Si ningún anuncio cubre todo el monto en 1 orden, promediar ponderado sobre los compatibles.
  let remainingUsd = targetUsd;
  let weightedPriceSum = 0;
  let coveredUsd = 0;
  for (const ad of sorted) {
    if (remainingUsd <= 0) break;
    if (ad.maxUsd < Math.min(targetUsd, 100)) continue;
    const capUsd = Math.min(ad.availCoin * ad.price, ad.maxUsd);
    if (capUsd <= 0) continue;
    const takeUsd = Math.min(remainingUsd, capUsd);
    weightedPriceSum += takeUsd * ad.price;
    coveredUsd += takeUsd;
    remainingUsd -= takeUsd;
  }
  if (coveredUsd > 0 && remainingUsd <= targetUsd * 0.25) {
    return Number((weightedPriceSum / coveredUsd).toFixed(4));
  }

  // Respaldo: mejor anuncio local con al menos US$ 100 disponibles.
  const fallback =
    sorted.find((ad) => ad.availCoin * ad.price >= 100) ?? sorted[0];
  return Number(fallback.price.toFixed(4));
}

/**
 * Parsea anuncios de Binance P2P (`adv/search`) en `fiat=USD` y filtra
 * únicamente aquellos que aceptan al menos un medio bancario local argentino,
 * calculando el precio real (exacto o ponderado) para el monto objetivo en USD.
 */
export function parseBinanceP2pLocalUsdPrice(
  raw: unknown,
  options: { targetUsdAmount: number; side: 'buy' | 'sell' },
): number | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data) || data.length === 0) return null;

  const targetUsd = Number.isFinite(options.targetUsdAmount)
    ? Math.max(50, options.targetUsdAmount)
    : 1000;

  const ads: ParsedLocalAd[] = [];
  for (const item of data as RawBinanceP2pAdItem[]) {
    const adv = item?.adv;
    if (!adv || adv.isTradable === false) continue;

    const price = Number(adv.price);
    const availCoin = Number(adv.surplusAmount);
    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isFinite(availCoin) ||
      availCoin <= 0
    ) {
      continue;
    }

    const methods = Array.isArray(adv.tradeMethods) ? adv.tradeMethods : [];
    const hasArLocalMethod = methods.some(
      (m) =>
        typeof m?.identifier === 'string' &&
        AR_LOCAL_USD_PAY_TYPES_SET.has(m.identifier),
    );
    if (!hasArLocalMethod) continue;

    const rawMin = Number(adv.minSingleTransAmount);
    const rawMax = Number(adv.maxSingleTransAmount);
    const minUsd = Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0;
    const maxUsd =
      Number.isFinite(rawMax) && rawMax > 0 ? rawMax : availCoin * price;

    ads.push({ price, availCoin, minUsd, maxUsd });
  }

  return selectBestUsdP2pPrice(ads, targetUsd, options.side);
}

interface RawBybitP2pItem {
  price?: unknown;
  lastQuantity?: unknown;
  minAmount?: unknown;
  maxAmount?: unknown;
  recentExecuteRate?: unknown;
  recentOrderNum?: unknown;
  authTag?: unknown;
  payments?: unknown;
}

function getBybitP2pItems(raw: unknown): RawBybitP2pItem[] {
  if (!raw || typeof raw !== 'object') return [];
  const result = (raw as { result?: unknown }).result;
  if (!result || typeof result !== 'object') return [];
  const items = (result as { items?: unknown }).items;
  return Array.isArray(items) ? (items as RawBybitP2pItem[]) : [];
}

/**
 * Parsea anuncios de Bybit P2P (`/fiat/otc/item/online`) en USD filtrando
 * exclusivamente códigos de pago bancarios locales argentinos.
 */
export function parseBybitP2pLocalUsdPrice(
  raw: unknown,
  options: { targetUsdAmount: number; side: 'buy' | 'sell' },
): number | null {
  const items = getBybitP2pItems(raw);
  if (items.length === 0) return null;

  const targetUsd = Number.isFinite(options.targetUsdAmount)
    ? Math.max(50, options.targetUsdAmount)
    : 1000;

  const ads: ParsedLocalAd[] = [];
  for (const item of items) {
    const price = Number(item?.price);
    const availCoin = Number(item?.lastQuantity);
    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isFinite(availCoin) ||
      availCoin <= 0
    ) {
      continue;
    }

    const rate = Number(item?.recentExecuteRate);
    if (Number.isFinite(rate) && rate > 0 && rate < 90) continue;

    const payments = Array.isArray(item?.payments) ? item.payments : [];
    const hasArLocalMethod = payments.some((p) =>
      BYBIT_AR_LOCAL_USD_PAYMENTS_SET.has(String(p)),
    );
    if (!hasArLocalMethod) continue;

    const rawMin = Number(item?.minAmount);
    const rawMax = Number(item?.maxAmount);
    const minUsd = Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0;
    const maxUsd =
      Number.isFinite(rawMax) && rawMax > 0 ? rawMax : availCoin * price;

    ads.push({ price, availCoin, minUsd, maxUsd });
  }

  return selectBestUsdP2pPrice(ads, targetUsd, options.side);
}

function computeLocalCbuMedianAsk(quotes: CryptoQuote[]): number | null {
  const vals = quotes
    .filter(
      (q) =>
        q.usdDepositMethod === 'cbu_ar' &&
        q.hasLiquidity &&
        !q.isStale &&
        q.totalAsk > 0 &&
        Number.isFinite(q.totalAsk),
    )
    .map((q) => q.totalAsk)
    .sort((a, b) => a - b);

  if (vals.length === 0) return null;
  return vals[Math.floor(vals.length / 2)];
}

function upsertLocalP2pUsdQuote(
  cloned: CryptoQuote[],
  slug: string,
  localQuote: BinanceP2pLocalQuote | null | undefined,
  verifiedSlugs: Set<string>,
  nowMs: number,
) {
  if (
    !localQuote ||
    typeof localQuote.ask !== 'number' ||
    !Number.isFinite(localQuote.ask) ||
    localQuote.ask <= 0
  ) {
    return;
  }

  const ask = Number(localQuote.ask.toFixed(4));
  const idx = cloned.findIndex((q) => q.slug.toLowerCase() === slug);
  const existingBid = idx >= 0 ? cloned[idx].totalBid : 0;
  const bid =
    typeof localQuote.bid === 'number' &&
    Number.isFinite(localQuote.bid) &&
    localQuote.bid > 0
      ? Number(localQuote.bid.toFixed(4))
      : existingBid > 0 && existingBid <= ask
        ? existingBid
        : 0;
  const fetchedMs = localQuote.fetchedAtMs || nowMs;
  const meta = getExchangeMeta(slug);
  const nextQuote: CryptoQuote = {
    slug,
    name: idx >= 0 ? cloned[idx].name : meta.name,
    ask,
    totalAsk: ask,
    bid,
    totalBid: bid,
    time: Math.floor(fetchedMs / 1000),
    ageSeconds: 0,
    isStale: false,
    isAging: false,
    hasLiquidity: true,
    usdDepositMethod: 'p2p',
    arsWithdrawMethod:
      idx >= 0 ? cloned[idx].arsWithdrawMethod : meta.arsWithdrawMethod,
    url: idx >= 0 ? cloned[idx].url : meta.url,
  };

  if (idx >= 0) {
    cloned[idx] = nextQuote;
  } else {
    cloned.push(nextQuote);
  }
  verifiedSlugs.add(slug);
}

/**
 * Reemplaza `binancep2p` y `bybitp2p` con el precio real filtrado a bancos locales AR cuando están
 * disponibles y protege los cálculos frente a cotizaciones P2P contaminadas con precios de
 * billeteras internacionales (spread invertido o descuento anómalo frente al mercado CBU AR).
 */
export function applyLocalArP2pUsdSanitization(params: {
  quotes: CryptoQuote[];
  binanceLocalArQuote?: BinanceP2pLocalQuote | null;
  bybitLocalArQuote?: BinanceP2pLocalQuote | null;
  nowMs?: number;
}): CryptoQuote[] {
  const {
    quotes,
    binanceLocalArQuote,
    bybitLocalArQuote,
    nowMs = Date.now(),
  } = params;
  const verifiedSlugs = new Set<string>();
  const cloned = quotes.map((q) => ({ ...q }));

  upsertLocalP2pUsdQuote(
    cloned,
    'binancep2p',
    binanceLocalArQuote,
    verifiedSlugs,
    nowMs,
  );
  upsertLocalP2pUsdQuote(
    cloned,
    'bybitp2p',
    bybitLocalArQuote,
    verifiedSlugs,
    nowMs,
  );

  const localCbuMedian = computeLocalCbuMedianAsk(cloned);

  for (const quote of cloned) {
    if (quote.usdDepositMethod !== 'p2p') continue;
    if (verifiedSlugs.has(quote.slug.toLowerCase())) continue;

    const hasInvertedSpread =
      quote.totalAsk > 0 &&
      quote.totalBid > 0 &&
      quote.totalAsk < quote.totalBid;
    const hasAnomalousDiscount =
      localCbuMedian !== null &&
      localCbuMedian > 1.03 &&
      quote.totalAsk > 0 &&
      quote.totalAsk < localCbuMedian - 0.018;

    if (hasInvertedSpread || hasAnomalousDiscount) {
      quote.usdDepositMethod = 'international';
    }
  }

  cloned.sort((a, b) => {
    if (a.hasLiquidity !== b.hasLiquidity) return a.hasLiquidity ? -1 : 1;
    return a.totalAsk - b.totalAsk;
  });

  return cloned;
}

export const AR_LOCAL_ARS_PAY_TYPES = [
  'BankArgentina',
  'BancoBrubankNew',
  'Brubank',
  'MercadoPagoNew',
  'UalaNew',
  'UalaNewest',
  'LemonCash',
  'Fiwind',
  'NaranjaX',
  'SantanderArgentina',
  'bancogalicia',
  'Prex',
] as const;

const AR_LOCAL_ARS_PAY_TYPES_SET = new Set<string>(AR_LOCAL_ARS_PAY_TYPES);

export const BINANCE_P2P_ARS_TAKER_FEE_COINS = 0.08;

export interface BinanceP2pLocalArsQuote {
  bid: number;
  totalBid: number;
  fetchedAtMs: number;
}

interface ParsedLocalArsAd {
  price: number;
  availCoin: number;
  minArs: number;
  maxArs: number;
  isMerchant: boolean;
  finishRate: number;
}

function selectBestArsP2pPrice(
  ads: ParsedLocalArsAd[],
  targetArs: number,
): number | null {
  if (ads.length === 0) return null;
  const sorted = [...ads].sort((a, b) => b.price - a.price);

  const singleMatch = sorted.find(
    (ad) =>
      targetArs >= ad.minArs &&
      targetArs <= ad.maxArs &&
      ad.availCoin * ad.price >= targetArs,
  );
  if (singleMatch) return singleMatch.price;

  let remainingArs = targetArs;
  let weightedSum = 0;
  let coveredArs = 0;
  for (const ad of sorted) {
    if (remainingArs <= 0) break;
    if (ad.maxArs < Math.min(targetArs, 50_000)) continue;
    const capArs = Math.min(ad.availCoin * ad.price, ad.maxArs);
    if (capArs <= 0) continue;
    const takeArs = Math.min(remainingArs, capArs);
    weightedSum += takeArs * ad.price;
    coveredArs += takeArs;
    remainingArs -= takeArs;
  }
  if (coveredArs > 0 && remainingArs <= targetArs * 0.25) {
    return weightedSum / coveredArs;
  }

  const fallback =
    sorted.find((ad) => ad.availCoin * ad.price >= 50_000) ?? sorted[0];
  return fallback.price;
}

/**
 * Parsea anuncios de Binance P2P (`adv/search`) en `fiat=ARS` y `tradeType=SELL`,
 * filtrando medios bancarios/CVU locales AR, reputación del anunciante y capacidad
 * para el capital objetivo en ARS, descontando la comisión plana taker.
 */
export function parseBinanceP2pLocalArsPrice(
  raw: unknown,
  options: { targetArsAmount: number },
): { bid: number; totalBid: number } | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data) || data.length === 0) return null;

  const targetArs = Number.isFinite(options.targetArsAmount)
    ? Math.max(10_000, options.targetArsAmount)
    : 1_000_000;

  const ads: ParsedLocalArsAd[] = [];
  for (const item of data as RawBinanceP2pAdItem[]) {
    const adv = item?.adv;
    if (!adv || adv.isTradable === false) continue;

    const price = Number(adv.price);
    const availCoin = Number(adv.surplusAmount);
    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isFinite(availCoin) ||
      availCoin <= 0
    ) {
      continue;
    }

    const methods = Array.isArray(adv.tradeMethods) ? adv.tradeMethods : [];
    const hasArLocalMethod = methods.some(
      (m) =>
        typeof m?.identifier === 'string' &&
        AR_LOCAL_ARS_PAY_TYPES_SET.has(m.identifier),
    );
    if (!hasArLocalMethod) continue;

    const rawFinish = Number(item?.advertiser?.monthFinishRate);
    const finishRate = Number.isFinite(rawFinish) ? rawFinish : 1;
    if (finishRate < 0.9) continue;

    const rawMin = Number(adv.minSingleTransAmount);
    const rawMax = Number(adv.maxSingleTransAmount);
    const minArs = Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0;
    const maxArs =
      Number.isFinite(rawMax) && rawMax > 0 ? rawMax : availCoin * price;

    ads.push({
      price,
      availCoin,
      minArs,
      maxArs,
      isMerchant: item?.advertiser?.userType === 'merchant',
      finishRate,
    });
  }

  if (ads.length === 0) return null;

  const merchantAds = ads.filter((a) => a.isMerchant);
  const pool =
    merchantAds.length > 0
      ? merchantAds
      : ads.filter((a) => a.finishRate >= 0.95);
  const rawPrice = selectBestArsP2pPrice(pool, targetArs);
  if (rawPrice === null || !Number.isFinite(rawPrice) || rawPrice <= 0) {
    return null;
  }

  const bid = Number(rawPrice.toFixed(4));
  const approxCoins = targetArs / rawPrice;
  const feeFactor = Math.max(
    0.95,
    1 - BINANCE_P2P_ARS_TAKER_FEE_COINS / Math.max(1, approxCoins),
  );
  const totalBid = Number((rawPrice * feeFactor).toFixed(4));

  return { bid, totalBid };
}

/**
 * Parsea anuncios de Bybit P2P (`/fiat/otc/item/online`) en ARS filtrando
 * medios locales argentinos, tasa de finalización >= 90 % y liquidez real para
 * el capital objetivo (Bybit P2P cobra 0 % de comisión taker).
 */
export function parseBybitP2pLocalArsPrice(
  raw: unknown,
  options: { targetArsAmount: number },
): { bid: number; totalBid: number } | null {
  const items = getBybitP2pItems(raw);
  if (items.length === 0) return null;

  const targetArs = Number.isFinite(options.targetArsAmount)
    ? Math.max(10_000, options.targetArsAmount)
    : 1_000_000;

  const ads: ParsedLocalArsAd[] = [];
  for (const item of items) {
    const price = Number(item?.price);
    const availCoin = Number(item?.lastQuantity);
    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isFinite(availCoin) ||
      availCoin <= 0
    ) {
      continue;
    }

    const payments = Array.isArray(item?.payments) ? item.payments : [];
    const hasArLocalMethod = payments.some((p) =>
      BYBIT_AR_LOCAL_ARS_PAYMENTS_SET.has(String(p)),
    );
    if (!hasArLocalMethod) continue;

    const rawRate = Number(item?.recentExecuteRate);
    const finishRate = Number.isFinite(rawRate) ? rawRate / 100 : 1;
    if (finishRate < 0.9) continue;

    const authTags = Array.isArray(item?.authTag) ? item.authTag : [];
    const recentOrderNum = Number(item?.recentOrderNum) || 0;
    const isVerified = authTags.length > 0 || recentOrderNum >= 30;

    const rawMin = Number(item?.minAmount);
    const rawMax = Number(item?.maxAmount);
    const minArs = Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0;
    const maxArs =
      Number.isFinite(rawMax) && rawMax > 0 ? rawMax : availCoin * price;

    ads.push({
      price,
      availCoin,
      minArs,
      maxArs,
      isMerchant: isVerified,
      finishRate,
    });
  }

  if (ads.length === 0) return null;

  const verifiedAds = ads.filter((a) => a.isMerchant);
  const pool =
    verifiedAds.length > 0
      ? verifiedAds
      : ads.filter((a) => a.finishRate >= 0.95);
  const rawPrice = selectBestArsP2pPrice(pool, targetArs);
  if (rawPrice === null || !Number.isFinite(rawPrice) || rawPrice <= 0) {
    return null;
  }

  const bid = Number(rawPrice.toFixed(4));
  return { bid, totalBid: bid };
}

function upsertLocalArsP2pQuote(
  cloned: CryptoQuote[],
  slug: string,
  localArsQuote: BinanceP2pLocalArsQuote | null | undefined,
  nowMs: number,
) {
  if (
    !localArsQuote ||
    typeof localArsQuote.totalBid !== 'number' ||
    !Number.isFinite(localArsQuote.totalBid) ||
    localArsQuote.totalBid <= 0
  ) {
    return;
  }

  const bid =
    typeof localArsQuote.bid === 'number' &&
    Number.isFinite(localArsQuote.bid) &&
    localArsQuote.bid > 0
      ? Number(localArsQuote.bid.toFixed(4))
      : Number(localArsQuote.totalBid.toFixed(4));
  const totalBid = Number(localArsQuote.totalBid.toFixed(4));
  const idx = cloned.findIndex((q) => q.slug.toLowerCase() === slug);
  const existing = idx >= 0 ? cloned[idx] : null;
  const fetchedMs = localArsQuote.fetchedAtMs || nowMs;
  const meta = getExchangeMeta(slug);

  const nextQuote: CryptoQuote = {
    slug,
    name: existing?.name ?? meta.name,
    ask: existing?.ask ?? 0,
    totalAsk: existing?.totalAsk ?? 0,
    bid,
    totalBid,
    time: Math.floor(fetchedMs / 1000),
    ageSeconds: 0,
    isStale: false,
    isAging: false,
    hasLiquidity: true,
    usdDepositMethod: existing?.usdDepositMethod ?? meta.usdDepositMethod,
    arsWithdrawMethod: 'p2p',
    url: existing?.url ?? meta.url,
  };

  if (idx >= 0) {
    cloned[idx] = nextQuote;
  } else {
    cloned.push(nextQuote);
  }
}

export function applyBinanceP2pArsSanitization(params: {
  quotes: CryptoQuote[];
  binanceLocalArsQuote?: BinanceP2pLocalArsQuote | null;
  bybitLocalArsQuote?: BinanceP2pLocalArsQuote | null;
  nowMs?: number;
}): CryptoQuote[] {
  const {
    quotes,
    binanceLocalArsQuote,
    bybitLocalArsQuote,
    nowMs = Date.now(),
  } = params;
  const cloned = quotes.map((q) => ({ ...q }));

  upsertLocalArsP2pQuote(cloned, 'binancep2p', binanceLocalArsQuote, nowMs);
  upsertLocalArsP2pQuote(cloned, 'bybitp2p', bybitLocalArsQuote, nowMs);

  cloned.sort((a, b) => {
    if (a.hasLiquidity !== b.hasLiquidity) return a.hasLiquidity ? -1 : 1;
    return b.totalBid - a.totalBid;
  });

  return cloned;
}

export interface ComparaDolarCryptoRaw {
  slug?: unknown;
  ask?: unknown;
  totalAsk?: unknown;
  bid?: unknown;
  totalBid?: unknown;
  time?: unknown;
  lastSeenAt?: unknown;
  stale?: unknown;
  conditions?: unknown;
  url?: unknown;
}

function parseTimestampSec(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw > 1e12 ? Math.floor(raw / 1000) : Math.floor(raw);
  }
  if (typeof raw === 'string' && raw.trim()) {
    const parsedMs = Date.parse(raw);
    if (Number.isFinite(parsedMs) && parsedMs > 0) {
      return Math.floor(parsedMs / 1000);
    }
  }
  return 0;
}

function upsertArqQuote(
  quotes: CryptoQuote[],
  arqQuote: CryptoQuote,
): CryptoQuote[] {
  const cloned = quotes.map((q) => ({ ...q }));
  const idx = cloned.findIndex((q) => q.slug.toLowerCase() === 'dolarapp');
  if (idx >= 0) {
    cloned[idx] = { ...arqQuote };
  } else {
    cloned.push({ ...arqQuote });
  }
  cloned.sort((a, b) => {
    if (a.hasLiquidity !== b.hasLiquidity) return a.hasLiquidity ? -1 : 1;
    return b.totalBid - a.totalBid;
  });
  return cloned;
}

/**
 * Integra la cotización en vivo de ARQ (ex DolarApp) desde ComparaDólar `/usdc`
 * junto con CriptoYa `dolarapp` y la refleja en `usdtArs` cuando no existe una
 * cotización más reciente, ya que ARQ convierte USDT/USDC 1:1 a USDs y liquida a ARS
 * al mismo tipo de cambio.
 */
export function applyArqDualStablecoinEnrichment(params: {
  usdcArs: CryptoQuote[];
  usdtArs: CryptoQuote[];
  comparaDolarUsdc?: ComparaDolarCryptoRaw[] | null;
  nowMs?: number;
  staleThresholdSeconds?: number;
}): { usdcArs: CryptoQuote[]; usdtArs: CryptoQuote[] } {
  const {
    usdcArs,
    usdtArs,
    comparaDolarUsdc = null,
    nowMs = Date.now(),
    staleThresholdSeconds = 300,
  } = params;
  const nowSec = Math.floor(nowMs / 1000);
  const meta = getExchangeMeta('dolarapp');

  let cdArqQuote: CryptoQuote | null = null;
  if (Array.isArray(comparaDolarUsdc)) {
    const item = comparaDolarUsdc.find((entry) => {
      const slug =
        typeof entry?.slug === 'string' ? entry.slug.toLowerCase() : '';
      return slug === 'arq' || slug === 'dolarapp';
    });
    const hasRestrictiveConditions =
      typeof item?.conditions === 'string' && item.conditions.trim().length > 0;
    if (item && item.stale !== true && !hasRestrictiveConditions) {
      const rawTotalBid = Number(item.totalBid);
      const rawBid = Number(item.bid);
      const totalBid =
        Number.isFinite(rawTotalBid) && rawTotalBid > 0
          ? rawTotalBid
          : Number.isFinite(rawBid) && rawBid > 0
            ? rawBid
            : 0;
      const bid = Number.isFinite(rawBid) && rawBid > 0 ? rawBid : totalBid;

      const rawTotalAsk = Number(item.totalAsk);
      const rawAsk = Number(item.ask);
      const totalAsk =
        Number.isFinite(rawTotalAsk) && rawTotalAsk > 0
          ? rawTotalAsk
          : Number.isFinite(rawAsk) && rawAsk > 0
            ? rawAsk
            : 0;
      const ask = Number.isFinite(rawAsk) && rawAsk > 0 ? rawAsk : totalAsk;

      const timeSec =
        parseTimestampSec(item.time) || parseTimestampSec(item.lastSeenAt);
      const ageSeconds =
        timeSec > 0 ? Math.max(0, nowSec - timeSec) : staleThresholdSeconds + 1;

      if (totalBid > 0 && ageSeconds <= staleThresholdSeconds) {
        cdArqQuote = {
          slug: 'dolarapp',
          name: meta.name,
          ask,
          totalAsk,
          bid,
          totalBid,
          time: timeSec,
          ageSeconds,
          isStale: false,
          isAging: ageSeconds > 120,
          hasLiquidity: true,
          usdDepositMethod: meta.usdDepositMethod,
          arsWithdrawMethod: 'cvu_cbu',
          url:
            sanitizeExternalUrl(
              typeof item.url === 'string' ? item.url : null,
            ) ?? meta.url,
        };
      }
    }
  }

  const cyUsdcArq =
    usdcArs.find(
      (q) =>
        q.slug.toLowerCase() === 'dolarapp' &&
        !q.isStale &&
        q.hasLiquidity &&
        q.totalBid > 0,
    ) ?? null;

  let resolvedArq: CryptoQuote | null = null;
  if (cdArqQuote && (!cyUsdcArq || cdArqQuote.time >= cyUsdcArq.time - 60)) {
    resolvedArq = cdArqQuote;
  } else if (cyUsdcArq) {
    resolvedArq = {
      ...cyUsdcArq,
      name: meta.name,
      url: cyUsdcArq.url ?? meta.url,
      arsWithdrawMethod: 'cvu_cbu',
    };
  }

  if (!resolvedArq) {
    return { usdcArs, usdtArs };
  }

  const nextUsdcArs = upsertArqQuote(usdcArs, resolvedArq);
  const existingUsdtArq =
    usdtArs.find((q) => q.slug.toLowerCase() === 'dolarapp') ?? null;
  const shouldMirrorToUsdt =
    !existingUsdtArq ||
    existingUsdtArq.isStale ||
    !existingUsdtArq.hasLiquidity ||
    existingUsdtArq.totalBid <= 0 ||
    resolvedArq.time >= existingUsdtArq.time;

  const nextUsdtArs = shouldMirrorToUsdt
    ? upsertArqQuote(usdtArs, resolvedArq)
    : usdtArs;

  return {
    usdcArs: nextUsdcArs,
    usdtArs: nextUsdtArs,
  };
}

/**
 * Extrae el dólar MEP comprador de referencia desde la respuesta cruda de
 * ComparaDólar `/usd`. Prioriza `fiwind-mep` (validado contra la tasa real de
 * ARQ) y usa la mediana del resto de cotizaciones MEP vigentes como respaldo.
 */
export function extractReferenceMepBid(raw: unknown): number | null {
  if (!Array.isArray(raw)) return null;

  let fiwindMepBid: number | null = null;
  const fallbackBids: number[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as {
      usdType?: unknown;
      slug?: unknown;
      bid?: unknown;
      stale?: unknown;
    };
    if (item.usdType !== 'MEP' || item.stale === true) continue;
    const rawBid = typeof item.bid === 'number' ? item.bid : Number(item.bid);
    if (!Number.isFinite(rawBid) || rawBid <= 100) continue;

    const slug =
      typeof item.slug === 'string' ? item.slug.trim().toLowerCase() : '';
    if (slug === 'fiwind-mep') {
      fiwindMepBid = rawBid;
    }
    fallbackBids.push(rawBid);
  }

  if (fiwindMepBid !== null) return fiwindMepBid;
  if (fallbackBids.length === 0) return null;
  fallbackBids.sort((a, b) => a - b);
  return fallbackBids[Math.floor(fallbackBids.length / 2)];
}

/**
 * Estima la tasa de ingreso por CBU en dólares en ARQ (ex DolarApp) usando el
 * ratio `MEP compra / ARQ USDC/ARS bid`. Solo inyecta la cotización estimada
 * cuando no existe ya una cotización real (no estimada) vigente de `dolarapp`
 * en `usdcUsd`.
 */
export function applyArqCbuUsdEstimatedEnrichment(params: {
  usdcUsd: CryptoQuote[];
  usdcArs: CryptoQuote[];
  mepBidArs: number | null;
  nowMs?: number;
}): CryptoQuote[] {
  const { usdcUsd, usdcArs, mepBidArs } = params;

  if (mepBidArs === null || !Number.isFinite(mepBidArs) || mepBidArs <= 100) {
    return usdcUsd;
  }

  const arqArs =
    usdcArs.find(
      (q) =>
        q.slug.toLowerCase() === 'dolarapp' &&
        !q.isStale &&
        q.hasLiquidity &&
        q.totalBid > 0,
    ) ?? null;
  if (!arqArs) return usdcUsd;

  const existingRealUsd = usdcUsd.find(
    (q) =>
      q.slug.toLowerCase() === 'dolarapp' &&
      !q.isEstimated &&
      !q.isStale &&
      q.hasLiquidity &&
      q.totalAsk > 0,
  );
  if (existingRealUsd) return usdcUsd;

  const impliedUsdToUsds = mepBidArs / arqArs.totalBid;
  const impliedUsdPerUsdc = arqArs.totalBid / mepBidArs;
  if (
    !Number.isFinite(impliedUsdPerUsdc) ||
    impliedUsdPerUsdc < 0.85 ||
    impliedUsdPerUsdc > 1.35
  ) {
    return usdcUsd;
  }

  const meta = getExchangeMeta('dolarapp');
  const rateEs = impliedUsdToUsds.toFixed(4).replace('.', ',');
  const rateEn = impliedUsdToUsds.toFixed(4);

  const estimatedQuote: CryptoQuote = {
    slug: 'dolarapp',
    name: meta.name,
    ask: impliedUsdPerUsdc,
    totalAsk: impliedUsdPerUsdc,
    bid: 0,
    totalBid: 0,
    time: arqArs.time,
    ageSeconds: arqArs.ageSeconds,
    isStale: arqArs.isStale,
    isAging: arqArs.isAging,
    hasLiquidity: true,
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
    url: arqArs.url ?? meta.url,
    isEstimated: true,
    estimatedRateNoteEs: `Estimado vía MEP (~1 USD = ${rateEs} USDs) — confirmar en app ARQ antes de transferir`,
    estimatedRateNoteEn: `Estimated via MEP (~1 USD = ${rateEn} USDs) — confirm in ARQ app before transferring`,
  };

  return upsertArqQuote(usdcUsd, estimatedQuote);
}
