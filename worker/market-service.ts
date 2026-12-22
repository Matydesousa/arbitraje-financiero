import {
  CRYPTO_AGING_THRESHOLD_SECONDS,
  CRYPTO_STALE_THRESHOLD_SECONDS,
  bucketVolumeUsdt,
  isOfficialUsdQuoteStale,
} from '../src/lib/finanzas/arbitrage';
import {
  mergeUsdtFeesSources,
  parseBitgetUsdtChains,
  parseCriptoYaUsdcFees,
  parseCriptoYaUsdtFees,
  parseKucoinUsdtChains,
} from '../src/lib/finanzas/networks';
import {
  FALLBACK_ARGENTINA_HOLIDAYS_2026,
  classifyCryptoQuoteTier,
  enrichOfficialUsdQuote,
  findHolidayForDate,
  getBuenosAiresClockParts,
} from '../src/lib/finanzas/official-usd-rules';
import {
  getExchangeMeta,
  sanitizeExternalUrl,
} from '../src/lib/finanzas/platforms';
import {
  applyDirectSpotArsEnrichment,
  mergeComparaDolarCryptoArs,
  mergeOfficialUsdWithBancostodos,
  parseBinanceSpotBookTickers,
  parseBitsoTicker,
  parseRipioTradeTickers,
  type BancostodosRawEntry,
  type DirectSpotArsPairBundle,
} from '../src/lib/finanzas/market-enrichment';
import {
  AR_LOCAL_ARS_PAY_TYPES,
  AR_LOCAL_USD_PAY_TYPES,
  BYBIT_AR_LOCAL_ARS_PAYMENTS,
  BYBIT_AR_LOCAL_USD_PAYMENTS,
  applyArqCbuUsdEstimatedEnrichment,
  applyArqDualStablecoinEnrichment,
  applyBinanceP2pArsSanitization,
  applyLocalArP2pUsdSanitization,
  extractReferenceMepBid,
  parseBinanceP2pLocalArsPrice,
  parseBinanceP2pLocalUsdPrice,
  parseBybitP2pLocalArsPrice,
  parseBybitP2pLocalUsdPrice,
  type BinanceP2pLocalArsQuote,
  type BinanceP2pLocalQuote,
  type ComparaDolarCryptoRaw,
} from '../src/lib/finanzas/p2p-usd';
import type {
  CryptoQuote,
  HolidayEntry,
  MarketHours,
  MarketSnapshot,
  OfficialUsdQuote,
  SourceHealth,
  UsdtFeesMap,
} from '../src/lib/finanzas/types';

const COMPARADOLAR_URL = 'https://api.comparadolar.ar/usd';
const COMPARADOLAR_USDT_URL = 'https://api.comparadolar.ar/usdt';
const COMPARADOLAR_USDC_URL = 'https://api.comparadolar.ar/usdc';
const CRIPTOYA_BANCOSTODOS_URL = 'https://criptoya.com/api/bancostodos';
const CRIPTOYA_FEES_URL = 'https://criptoya.com/api/fees';
const BINANCE_SPOT_BOOK_URL =
  'https://data-api.binance.vision/api/v3/ticker/bookTicker?symbols=%5B%22USDTARS%22,%22USDCARS%22,%22USDCUSDT%22%5D';
const RIPIO_TRADE_TICKERS_URL = 'https://api.ripiotrade.co/v4/public/tickers';
const BITSO_USDT_ARS_TICKER_URL =
  'https://api.bitso.com/v3/ticker/?book=usdt_ars';
const KUCOIN_USDT_CHAINS_URL = 'https://api.kucoin.com/api/v3/currencies/USDT';
const BITGET_USDT_CHAINS_URL =
  'https://api.bitget.com/api/v2/spot/public/coins?coin=USDT';
const KUCOIN_USDC_CHAINS_URL = 'https://api.kucoin.com/api/v3/currencies/USDC';
const BITGET_USDC_CHAINS_URL =
  'https://api.bitget.com/api/v2/spot/public/coins?coin=USDC';
const BINANCE_P2P_SEARCH_URL =
  'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search';
const BYBIT_P2P_ONLINE_URL = 'https://api2.bybit.com/fiat/otc/item/online';

const QUOTE_TTL_MS = 25_000;
const FEES_TTL_MS = 300_000; // 5 minutos
const HOLIDAYS_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
const STALE_FALLBACK_MAX_MS = 900_000;
const MANUAL_REFRESH_COOLDOWN_MS = 8_000;
const UPSTREAM_TIMEOUT_MS = 8_000;
const OPTIONAL_API_TIMEOUT_MS = 5_000;

interface CacheEntry<T> {
  data: T;
  fetchedAtMs: number;
  expiresAtMs: number;
}

interface StablecoinFeesPair {
  usdtFees: UsdtFeesMap;
  usdcFees: UsdtFeesMap;
}

interface ComparaDolarBundle {
  officialUsd: OfficialUsdQuote[];
  mepBidArs: number | null;
}

const comparadolarCache = new Map<string, CacheEntry<ComparaDolarBundle>>();
const comparadolarCryptoCache = new Map<
  string,
  CacheEntry<ComparaDolarCryptoRaw[]>
>();
const directSpotCache = new Map<string, CacheEntry<DirectSpotArsPairBundle>>();
const feesCache = new Map<string, CacheEntry<StablecoinFeesPair>>();
const tickerCache = new Map<string, CacheEntry<CryptoQuote[]>>();
const holidaysCache = new Map<string, CacheEntry<HolidayEntry[]>>();

interface RawComparaDolarItem {
  slug?: unknown;
  name?: unknown;
  prettyName?: unknown;
  ask?: unknown;
  bid?: unknown;
  isBank?: unknown;
  is24x7?: unknown;
  hours?: unknown;
  conditions?: unknown;
  lastSeenAt?: unknown;
  stale?: unknown;
  url?: unknown;
  usdType?: unknown;
}

interface RawCriptoYaQuote {
  ask?: unknown;
  totalAsk?: unknown;
  bid?: unknown;
  totalBid?: unknown;
  time?: unknown;
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = UPSTREAM_TIMEOUT_MS,
): Promise<unknown> {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'portfolio-finanzas-worker/1.0',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al consultar ${url}`);
  }
  return response.json();
}

async function fetchBinanceP2pSideJson(
  asset: 'USDT' | 'USDC',
  tradeType: 'BUY' | 'SELL',
  targetUsdAmount: number,
): Promise<unknown> {
  const response = await fetch(BINANCE_P2P_SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0',
    },
    body: JSON.stringify({
      fiat: 'USD',
      page: 1,
      rows: 10,
      tradeType,
      asset,
      transAmount: String(Math.max(50, Math.round(targetUsdAmount))),
      payTypes: [...AR_LOCAL_USD_PAY_TYPES],
    }),
    signal: AbortSignal.timeout(OPTIONAL_API_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al consultar Binance P2P`);
  }
  return response.json();
}

async function fetchBinanceP2pLocalArUsd(
  asset: 'USDT' | 'USDC',
  targetUsdAmount: number,
  nowMs: number,
): Promise<BinanceP2pLocalQuote | null> {
  const [buyRes, sellRes] = await Promise.allSettled([
    fetchBinanceP2pSideJson(asset, 'BUY', targetUsdAmount),
    fetchBinanceP2pSideJson(asset, 'SELL', targetUsdAmount),
  ]);

  const ask =
    buyRes.status === 'fulfilled'
      ? parseBinanceP2pLocalUsdPrice(buyRes.value, {
          targetUsdAmount,
          side: 'buy',
        })
      : null;
  const bid =
    sellRes.status === 'fulfilled'
      ? parseBinanceP2pLocalUsdPrice(sellRes.value, {
          targetUsdAmount,
          side: 'sell',
        })
      : null;

  if (ask === null) return null;
  return { ask, bid, fetchedAtMs: nowMs };
}

async function fetchBinanceP2pLocalArArs(
  asset: 'USDT' | 'USDC',
  targetArsAmount: number,
  nowMs: number,
): Promise<BinanceP2pLocalArsQuote | null> {
  const response = await fetch(BINANCE_P2P_SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0',
    },
    body: JSON.stringify({
      fiat: 'ARS',
      page: 1,
      rows: 15,
      tradeType: 'SELL',
      asset,
      transAmount: String(Math.max(10_000, Math.round(targetArsAmount))),
      publisherType: 'merchant',
      payTypes: [...AR_LOCAL_ARS_PAY_TYPES],
    }),
    signal: AbortSignal.timeout(OPTIONAL_API_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al consultar Binance P2P ARS`);
  }
  const raw = await response.json();
  const parsed = parseBinanceP2pLocalArsPrice(raw, { targetArsAmount });
  if (!parsed) return null;
  return {
    bid: parsed.bid,
    totalBid: parsed.totalBid,
    fetchedAtMs: nowMs,
  };
}

async function fetchBybitP2pSideJson(
  asset: 'USDT' | 'USDC',
  fiat: 'USD' | 'ARS',
  side: '1' | '0', // Bybit: '1' = compra usuario (ask), '0' = venta usuario (bid)
  targetAmount: number,
  paymentCodes: readonly string[],
): Promise<unknown> {
  const response = await fetch(BYBIT_P2P_ONLINE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0',
    },
    body: JSON.stringify({
      userId: '',
      tokenId: asset,
      currencyId: fiat,
      payment: [...paymentCodes],
      side,
      size: fiat === 'USD' ? '12' : '15',
      page: '1',
      amount: String(
        Math.max(fiat === 'USD' ? 50 : 10_000, Math.round(targetAmount)),
      ),
    }),
    signal: AbortSignal.timeout(OPTIONAL_API_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al consultar Bybit P2P`);
  }
  return response.json();
}

async function fetchBybitP2pLocalArUsd(
  asset: 'USDT' | 'USDC',
  targetUsdAmount: number,
  nowMs: number,
): Promise<BinanceP2pLocalQuote | null> {
  const [buyRes, sellRes] = await Promise.allSettled([
    fetchBybitP2pSideJson(
      asset,
      'USD',
      '1',
      targetUsdAmount,
      BYBIT_AR_LOCAL_USD_PAYMENTS,
    ),
    fetchBybitP2pSideJson(
      asset,
      'USD',
      '0',
      targetUsdAmount,
      BYBIT_AR_LOCAL_USD_PAYMENTS,
    ),
  ]);

  const ask =
    buyRes.status === 'fulfilled'
      ? parseBybitP2pLocalUsdPrice(buyRes.value, {
          targetUsdAmount,
          side: 'buy',
        })
      : null;
  const bid =
    sellRes.status === 'fulfilled'
      ? parseBybitP2pLocalUsdPrice(sellRes.value, {
          targetUsdAmount,
          side: 'sell',
        })
      : null;

  if (ask === null) return null;
  return { ask, bid, fetchedAtMs: nowMs };
}

async function fetchBybitP2pLocalArArs(
  asset: 'USDT' | 'USDC',
  targetArsAmount: number,
  nowMs: number,
): Promise<BinanceP2pLocalArsQuote | null> {
  const raw = await fetchBybitP2pSideJson(
    asset,
    'ARS',
    '0',
    targetArsAmount,
    BYBIT_AR_LOCAL_ARS_PAYMENTS,
  );
  const parsed = parseBybitP2pLocalArsPrice(raw, { targetArsAmount });
  if (!parsed) return null;
  return {
    bid: parsed.bid,
    totalBid: parsed.totalBid,
    fetchedAtMs: nowMs,
  };
}

async function fetchDirectSpotArsBundle(
  nowMs: number,
): Promise<DirectSpotArsPairBundle> {
  const [binanceRes, ripioRes, bitsoRes] = await Promise.allSettled([
    fetchJsonWithTimeout(BINANCE_SPOT_BOOK_URL, OPTIONAL_API_TIMEOUT_MS),
    fetchJsonWithTimeout(RIPIO_TRADE_TICKERS_URL, OPTIONAL_API_TIMEOUT_MS),
    fetchJsonWithTimeout(BITSO_USDT_ARS_TICKER_URL, OPTIONAL_API_TIMEOUT_MS),
  ]);

  const binance =
    binanceRes.status === 'fulfilled'
      ? parseBinanceSpotBookTickers(binanceRes.value)
      : { usdtArs: null, usdcArs: null, usdcUsdt: null };
  const ripio =
    ripioRes.status === 'fulfilled'
      ? parseRipioTradeTickers(ripioRes.value)
      : { usdtArs: null, usdcArs: null };
  const bitsoUsdt =
    bitsoRes.status === 'fulfilled' ? parseBitsoTicker(bitsoRes.value) : null;

  return {
    usdt: {
      binance: binance.usdtArs,
      ripioexchange: ripio.usdtArs,
      bitsoalpha: bitsoUsdt,
    },
    usdc: {
      binance: binance.usdcArs,
      ripioexchange: ripio.usdcArs,
      bitsoalpha: null,
    },
    usdcUsdt: binance.usdcUsdt,
    fetchedAtMs: nowMs,
  };
}

function parseHours(raw: unknown): MarketHours | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as { open?: unknown; close?: unknown };
  if (typeof obj.open === 'string' && typeof obj.close === 'string') {
    return { open: obj.open, close: obj.close };
  }
  return null;
}

function normalizeComparaDolar(
  raw: unknown,
  nowMs: number,
  holidays: readonly HolidayEntry[] = FALLBACK_ARGENTINA_HOLIDAYS_2026,
): OfficialUsdQuote[] {
  if (!Array.isArray(raw)) {
    throw new Error('Formato inesperado de ComparaDólar');
  }

  const results: OfficialUsdQuote[] = [];
  for (const item of raw as RawComparaDolarItem[]) {
    if (item?.usdType !== 'Oficial') continue;
    const slug = typeof item.slug === 'string' ? item.slug : '';
    const ask = typeof item.ask === 'number' ? item.ask : Number(item.ask);
    if (!slug || !Number.isFinite(ask) || ask <= 0) continue;

    const rawBid = typeof item.bid === 'number' ? item.bid : Number(item.bid);
    const bid = Number.isFinite(rawBid) && rawBid > 0 ? rawBid : null;
    const is24x7 = Boolean(item.is24x7);
    const hours = parseHours(item.hours);
    const conditions =
      typeof item.conditions === 'string' && item.conditions.trim()
        ? item.conditions.trim()
        : null;

    const lastSeenAt =
      typeof item.lastSeenAt === 'string' ? item.lastSeenAt : null;
    let ageSeconds: number | null = null;
    if (lastSeenAt) {
      const seenMs = Date.parse(lastSeenAt);
      if (!Number.isNaN(seenMs)) {
        ageSeconds = Math.max(0, Math.round((nowMs - seenMs) / 1000));
      }
    }

    const isStale = isOfficialUsdQuoteStale(ageSeconds, Boolean(item.stale));

    const rawName =
      typeof item.prettyName === 'string' && item.prettyName.trim()
        ? item.prettyName.trim()
        : typeof item.name === 'string'
          ? item.name
          : slug;

    results.push(
      enrichOfficialUsdQuote({
        slug,
        rawName,
        ask,
        bid,
        isBank: Boolean(item.isBank),
        apiIs24x7: is24x7,
        apiHours: hours,
        conditions,
        lastSeenAt,
        ageSeconds,
        isStale,
        url: sanitizeExternalUrl(
          typeof item.url === 'string' ? item.url : null,
        ),
        nowMs,
        holidays,
      }),
    );
  }

  results.sort((a, b) => a.ask - b.ask);
  return results;
}

function normalizeHolidays(raw: unknown): HolidayEntry[] {
  if (!Array.isArray(raw)) {
    throw new Error('Formato inesperado de feriados');
  }
  const items: HolidayEntry[] = [];
  for (const row of raw) {
    if (typeof row !== 'object' || row === null) continue;
    const r = row as { fecha?: unknown; nombre?: unknown; tipo?: unknown };
    if (typeof r.fecha === 'string' && typeof r.nombre === 'string') {
      items.push({
        date: r.fecha,
        name: r.nombre,
        type: typeof r.tipo === 'string' ? r.tipo : undefined,
      });
    }
  }
  return items;
}

function normalizeCriptoYaTicker(
  raw: unknown,
  market: 'usd' | 'ars',
  nowMs: number,
): CryptoQuote[] {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('Formato inesperado de CriptoYa');
  }

  const nowSec = Math.floor(nowMs / 1000);
  const quotes: CryptoQuote[] = [];

  for (const [rawSlug, entry] of Object.entries(
    raw as Record<string, RawCriptoYaQuote>,
  )) {
    if (typeof entry !== 'object' || entry === null) continue;
    const slug = rawSlug.toLowerCase();
    const meta = getExchangeMeta(slug);
    const tier = classifyCryptoQuoteTier({ slug });

    const ask = typeof entry.ask === 'number' ? entry.ask : Number(entry.ask);
    const totalAsk =
      typeof entry.totalAsk === 'number'
        ? entry.totalAsk
        : Number(entry.totalAsk);
    const bid = typeof entry.bid === 'number' ? entry.bid : Number(entry.bid);
    const totalBid =
      typeof entry.totalBid === 'number'
        ? entry.totalBid
        : Number(entry.totalBid);
    const time =
      typeof entry.time === 'number' ? entry.time : Number(entry.time);

    const safeAsk = Number.isFinite(ask) && ask > 0 ? ask : 0;
    const safeTotalAsk =
      Number.isFinite(totalAsk) && totalAsk > 0 ? totalAsk : safeAsk;
    const safeBid = Number.isFinite(bid) && bid > 0 ? bid : 0;
    const safeTotalBid =
      Number.isFinite(totalBid) && totalBid > 0 ? totalBid : safeBid;
    const safeTime = Number.isFinite(time) && time > 0 ? time : 0;

    const ageSeconds =
      safeTime > 0 ? Math.max(0, nowSec - Math.floor(safeTime)) : null;
    const isStale =
      ageSeconds === null || ageSeconds > CRYPTO_STALE_THRESHOLD_SECONDS;
    const isAging =
      !isStale &&
      ageSeconds !== null &&
      ageSeconds > CRYPTO_AGING_THRESHOLD_SECONDS;
    const hasLiquidity = market === 'usd' ? safeTotalAsk > 0 : safeTotalBid > 0;

    quotes.push({
      slug,
      name: meta.name,
      ask: safeAsk,
      totalAsk: safeTotalAsk,
      bid: safeBid,
      totalBid: safeTotalBid,
      time: safeTime,
      ageSeconds,
      isStale,
      isAging,
      hasLiquidity,
      usdDepositMethod: meta.usdDepositMethod,
      arsWithdrawMethod: meta.arsWithdrawMethod,
      url: meta.url,
      quoteTier: tier.quoteTier,
      requiredPlanId: tier.requiredPlanId,
      tierLabelEs: tier.tierLabelEs,
      tierLabelEn: tier.tierLabelEn,
      conditionsEs: null,
    });
  }

  if (market === 'usd') {
    quotes.sort((a, b) => {
      if (a.hasLiquidity !== b.hasLiquidity) return a.hasLiquidity ? -1 : 1;
      return a.totalAsk - b.totalAsk;
    });
  } else {
    quotes.sort((a, b) => {
      if (a.hasLiquidity !== b.hasLiquidity) return a.hasLiquidity ? -1 : 1;
      return b.totalBid - a.totalBid;
    });
  }

  return quotes;
}

async function fetchMergedStablecoinFees(
  nowMs: number,
): Promise<StablecoinFeesPair> {
  const nowIso = new Date(nowMs).toISOString();
  const [cyRes, kuUsdtRes, bgUsdtRes, kuUsdcRes, bgUsdcRes] =
    await Promise.allSettled([
      fetchJsonWithTimeout(CRIPTOYA_FEES_URL, UPSTREAM_TIMEOUT_MS),
      fetchJsonWithTimeout(KUCOIN_USDT_CHAINS_URL, OPTIONAL_API_TIMEOUT_MS),
      fetchJsonWithTimeout(BITGET_USDT_CHAINS_URL, OPTIONAL_API_TIMEOUT_MS),
      fetchJsonWithTimeout(KUCOIN_USDC_CHAINS_URL, OPTIONAL_API_TIMEOUT_MS),
      fetchJsonWithTimeout(BITGET_USDC_CHAINS_URL, OPTIONAL_API_TIMEOUT_MS),
    ]);

  if (cyRes.status !== 'fulfilled') {
    throw cyRes.reason instanceof Error
      ? cyRes.reason
      : new Error('No se pudieron consultar las comisiones de CriptoYa');
  }

  const criptoyaUsdt = parseCriptoYaUsdtFees(cyRes.value);
  const criptoyaUsdc = parseCriptoYaUsdcFees(cyRes.value);
  const usdtApis: Partial<UsdtFeesMap> = {};
  const usdcApis: Partial<UsdtFeesMap> = {};

  if (kuUsdtRes.status === 'fulfilled') {
    const kucoinChains = parseKucoinUsdtChains(kuUsdtRes.value, nowIso);
    if (Object.keys(kucoinChains).length > 0) {
      usdtApis.kucoin = kucoinChains;
      usdtApis.kucoinp2p = kucoinChains;
    }
  }

  if (bgUsdtRes.status === 'fulfilled') {
    const bitgetChains = parseBitgetUsdtChains(bgUsdtRes.value, nowIso);
    if (Object.keys(bitgetChains).length > 0) {
      usdtApis.bitget = bitgetChains;
      usdtApis.bitgetp2p = bitgetChains;
    }
  }

  if (kuUsdcRes.status === 'fulfilled') {
    const kucoinChains = parseKucoinUsdtChains(kuUsdcRes.value, nowIso);
    if (Object.keys(kucoinChains).length > 0) {
      usdcApis.kucoin = kucoinChains;
      usdcApis.kucoinp2p = kucoinChains;
    }
  }

  if (bgUsdcRes.status === 'fulfilled') {
    const bitgetChains = parseBitgetUsdtChains(bgUsdcRes.value, nowIso);
    if (Object.keys(bitgetChains).length > 0) {
      usdcApis.bitget = bitgetChains;
      usdcApis.bitgetp2p = bitgetChains;
    }
  }

  return {
    usdtFees: mergeUsdtFeesSources({
      criptoya: criptoyaUsdt,
      officialApis: usdtApis,
      includeVerifiedDocs: true,
      coin: 'USDT',
      nowMs,
    }),
    usdcFees: mergeUsdtFeesSources({
      criptoya: criptoyaUsdc,
      officialApis: usdcApis,
      includeVerifiedDocs: true,
      coin: 'USDC',
      nowMs,
    }),
  };
}

async function fetchWithCache<T>(params: {
  cache: Map<string, CacheEntry<T>>;
  key: string;
  ttlMs: number;
  forceRefresh: boolean;
  nowMs: number;
  fetcher: () => Promise<T>;
}): Promise<{ data: T | null; health: SourceHealth }> {
  const { cache, key, ttlMs, forceRefresh, nowMs, fetcher } = params;
  const existing = cache.get(key);

  const canServeFresh = existing && existing.expiresAtMs > nowMs;
  const withinCooldown =
    existing && nowMs - existing.fetchedAtMs < MANUAL_REFRESH_COOLDOWN_MS;

  if (existing && canServeFresh && (!forceRefresh || withinCooldown)) {
    return {
      data: existing.data,
      health: {
        ok: true,
        status: 'cached',
        updatedAt: new Date(existing.fetchedAtMs).toISOString(),
      },
    };
  }

  try {
    const data = await fetcher();
    cache.set(key, {
      data,
      fetchedAtMs: nowMs,
      expiresAtMs: nowMs + ttlMs,
    });
    return {
      data,
      health: {
        ok: true,
        status: 'live',
        updatedAt: new Date(nowMs).toISOString(),
      },
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Error consultando proveedor';
    if (existing && nowMs - existing.fetchedAtMs <= STALE_FALLBACK_MAX_MS) {
      return {
        data: existing.data,
        health: {
          ok: true,
          status: 'stale-fallback',
          updatedAt: new Date(existing.fetchedAtMs).toISOString(),
          message,
        },
      };
    }
    return {
      data: null,
      health: {
        ok: false,
        status: 'error',
        updatedAt: null,
        message,
      },
    };
  }
}

function computeReferenceUsdAsk(officialUsd: OfficialUsdQuote[]): number {
  const preferred = officialUsd
    .filter((q) => !q.isStale && q.marketStatus === 'open' && q.ask > 0)
    .map((q) => q.ask)
    .sort((a, b) => a - b);

  const pool =
    preferred.length > 0
      ? preferred
      : officialUsd
          .filter((q) => q.ask > 0)
          .map((q) => q.ask)
          .sort((a, b) => a - b);

  if (pool.length === 0) return 1600;
  return pool[Math.floor(pool.length / 2)];
}

export async function getMarketSnapshot(options: {
  capitalArs: number;
  forceRefresh?: boolean;
  nowMs?: number;
}): Promise<MarketSnapshot> {
  const nowMs = options.nowMs ?? Date.now();
  const forceRefresh = Boolean(options.forceRefresh);
  const capitalArs = Number.isFinite(options.capitalArs)
    ? Math.min(500_000_000, Math.max(1000, Math.round(options.capitalArs)))
    : 1_000_000;

  const clockAr = getBuenosAiresClockParts(nowMs);
  const yearAr = clockAr.dateAr.slice(0, 4);

  const holidaysResult = await fetchWithCache({
    cache: holidaysCache,
    key: `feriados-${yearAr}`,
    ttlMs: HOLIDAYS_TTL_MS,
    forceRefresh: false,
    nowMs,
    fetcher: async () =>
      normalizeHolidays(
        await fetchJsonWithTimeout(
          `https://api.argentinadatos.com/v1/feriados/${yearAr}`,
          OPTIONAL_API_TIMEOUT_MS,
        ),
      ),
  });
  const holidays = holidaysResult.data ?? [...FALLBACK_ARGENTINA_HOLIDAYS_2026];
  const todayHoliday = findHolidayForDate(clockAr.dateAr, holidays);

  const [
    comparaResult,
    comparaUsdtResult,
    comparaUsdcResult,
    directSpotResult,
    feesResult,
  ] = await Promise.all([
    fetchWithCache({
      cache: comparadolarCache,
      key: 'oficial-v4',
      ttlMs: QUOTE_TTL_MS,
      forceRefresh,
      nowMs,
      fetcher: async () => {
        const [rawCd, rawBancostodos] = await Promise.all([
          fetchJsonWithTimeout(COMPARADOLAR_URL),
          fetchJsonWithTimeout(
            CRIPTOYA_BANCOSTODOS_URL,
            OPTIONAL_API_TIMEOUT_MS,
          ).catch(() => null),
        ]);
        const cdQuotes = normalizeComparaDolar(rawCd, nowMs, holidays);
        const mepBidArs = extractReferenceMepBid(rawCd);
        const mergedOfficial = mergeOfficialUsdWithBancostodos({
          officialUsd: cdQuotes,
          bancostodos:
            rawBancostodos &&
            typeof rawBancostodos === 'object' &&
            !Array.isArray(rawBancostodos)
              ? (rawBancostodos as Record<string, BancostodosRawEntry>)
              : null,
          nowMs,
          holidays,
        });
        return { officialUsd: mergedOfficial, mepBidArs };
      },
    }),
    fetchWithCache({
      cache: comparadolarCryptoCache,
      key: 'comparadolar-usdt-v1',
      ttlMs: QUOTE_TTL_MS,
      forceRefresh,
      nowMs,
      fetcher: async () => {
        const raw = await fetchJsonWithTimeout(
          COMPARADOLAR_USDT_URL,
          OPTIONAL_API_TIMEOUT_MS,
        ).catch(() => []);
        return Array.isArray(raw) ? (raw as ComparaDolarCryptoRaw[]) : [];
      },
    }),
    fetchWithCache({
      cache: comparadolarCryptoCache,
      key: 'comparadolar-usdc-v1',
      ttlMs: QUOTE_TTL_MS,
      forceRefresh,
      nowMs,
      fetcher: async () => {
        const raw = await fetchJsonWithTimeout(
          COMPARADOLAR_USDC_URL,
          OPTIONAL_API_TIMEOUT_MS,
        ).catch(() => []);
        return Array.isArray(raw) ? (raw as ComparaDolarCryptoRaw[]) : [];
      },
    }),
    fetchWithCache({
      cache: directSpotCache,
      key: 'direct-spot-ars-v1',
      ttlMs: QUOTE_TTL_MS,
      forceRefresh,
      nowMs,
      fetcher: async () => fetchDirectSpotArsBundle(nowMs),
    }),
    fetchWithCache({
      cache: feesCache,
      key: 'stablecoin-fees-v4',
      ttlMs: FEES_TTL_MS,
      forceRefresh,
      nowMs,
      fetcher: async () => fetchMergedStablecoinFees(nowMs),
    }),
  ]);

  const officialUsd = comparaResult.data?.officialUsd ?? [];
  const mepBidArs = comparaResult.data?.mepBidArs ?? null;
  const comparaDolarUsdt = comparaUsdtResult.data ?? [];
  const comparaDolarUsdc = comparaUsdcResult.data ?? [];
  const directSpot = directSpotResult.data;
  const usdtFees = feesResult.data?.usdtFees ?? {};
  const usdcFees = feesResult.data?.usdcFees ?? {};
  const referenceUsdAsk = computeReferenceUsdAsk(officialUsd);
  const volumeUsdt = bucketVolumeUsdt(capitalArs / referenceUsdAsk);

  const [usdtUsdResult, usdtArsResult, usdcUsdResult, usdcArsResult] =
    await Promise.all([
      fetchWithCache({
        cache: tickerCache,
        key: `USDT/USD/${volumeUsdt}`,
        ttlMs: QUOTE_TTL_MS,
        forceRefresh,
        nowMs,
        fetcher: async () => {
          const [rawCy, binanceLocalArQuote, bybitLocalArQuote] =
            await Promise.all([
              fetchJsonWithTimeout(
                `https://criptoya.com/api/USDT/USD/${volumeUsdt}`,
              ),
              fetchBinanceP2pLocalArUsd('USDT', volumeUsdt, nowMs).catch(
                () => null,
              ),
              fetchBybitP2pLocalArUsd('USDT', volumeUsdt, nowMs).catch(
                () => null,
              ),
            ]);
          const quotes = normalizeCriptoYaTicker(rawCy, 'usd', nowMs);
          return applyLocalArP2pUsdSanitization({
            quotes,
            binanceLocalArQuote,
            bybitLocalArQuote,
            nowMs,
          });
        },
      }),
      fetchWithCache({
        cache: tickerCache,
        key: `USDT/ARS/${volumeUsdt}`,
        ttlMs: QUOTE_TTL_MS,
        forceRefresh,
        nowMs,
        fetcher: async () => {
          const [rawCy, binanceLocalArsQuote, bybitLocalArsQuote] =
            await Promise.all([
              fetchJsonWithTimeout(
                `https://criptoya.com/api/USDT/ARS/${volumeUsdt}`,
              ),
              fetchBinanceP2pLocalArArs('USDT', capitalArs, nowMs).catch(
                () => null,
              ),
              fetchBybitP2pLocalArArs('USDT', capitalArs, nowMs).catch(
                () => null,
              ),
            ]);
          const quotes = normalizeCriptoYaTicker(rawCy, 'ars', nowMs);
          const p2pSanitized = applyBinanceP2pArsSanitization({
            quotes,
            binanceLocalArsQuote,
            bybitLocalArsQuote,
            nowMs,
          });
          const spotEnriched = applyDirectSpotArsEnrichment({
            quotes: p2pSanitized,
            directSpot: directSpot?.usdt ?? null,
            nowMs,
          });
          const protectedSlugs = [
            ...spotEnriched.updatedSlugs,
            ...(binanceLocalArsQuote ? ['binancep2p'] : []),
            ...(bybitLocalArsQuote ? ['bybitp2p'] : []),
          ];
          return mergeComparaDolarCryptoArs({
            quotes: spotEnriched.quotes,
            comparaDolarItems: comparaDolarUsdt,
            protectedSlugs,
            nowMs,
            staleThresholdSeconds: CRYPTO_STALE_THRESHOLD_SECONDS,
          });
        },
      }),
      fetchWithCache({
        cache: tickerCache,
        key: `USDC/USD/${volumeUsdt}`,
        ttlMs: QUOTE_TTL_MS,
        forceRefresh,
        nowMs,
        fetcher: async () => {
          const [rawCy, binanceLocalArQuote, bybitLocalArQuote] =
            await Promise.all([
              fetchJsonWithTimeout(
                `https://criptoya.com/api/USDC/USD/${volumeUsdt}`,
              ),
              fetchBinanceP2pLocalArUsd('USDC', volumeUsdt, nowMs).catch(
                () => null,
              ),
              fetchBybitP2pLocalArUsd('USDC', volumeUsdt, nowMs).catch(
                () => null,
              ),
            ]);
          const quotes = normalizeCriptoYaTicker(rawCy, 'usd', nowMs);
          return applyLocalArP2pUsdSanitization({
            quotes,
            binanceLocalArQuote,
            bybitLocalArQuote,
            nowMs,
          });
        },
      }),
      fetchWithCache({
        cache: tickerCache,
        key: `USDC/ARS/${volumeUsdt}`,
        ttlMs: QUOTE_TTL_MS,
        forceRefresh,
        nowMs,
        fetcher: async () => {
          const [rawCy, binanceLocalArsQuote, bybitLocalArsQuote] =
            await Promise.all([
              fetchJsonWithTimeout(
                `https://criptoya.com/api/USDC/ARS/${volumeUsdt}`,
              ),
              fetchBinanceP2pLocalArArs('USDC', capitalArs, nowMs).catch(
                () => null,
              ),
              fetchBybitP2pLocalArArs('USDC', capitalArs, nowMs).catch(
                () => null,
              ),
            ]);
          const quotes = normalizeCriptoYaTicker(rawCy, 'ars', nowMs);
          const p2pSanitized = applyBinanceP2pArsSanitization({
            quotes,
            binanceLocalArsQuote,
            bybitLocalArsQuote,
            nowMs,
          });
          const spotEnriched = applyDirectSpotArsEnrichment({
            quotes: p2pSanitized,
            directSpot: directSpot?.usdc ?? null,
            nowMs,
          });
          const protectedSlugs = [
            ...spotEnriched.updatedSlugs,
            ...(binanceLocalArsQuote ? ['binancep2p'] : []),
            ...(bybitLocalArsQuote ? ['bybitp2p'] : []),
          ];
          return mergeComparaDolarCryptoArs({
            quotes: spotEnriched.quotes,
            comparaDolarItems: comparaDolarUsdc,
            protectedSlugs,
            nowMs,
            staleThresholdSeconds: CRYPTO_STALE_THRESHOLD_SECONDS,
          });
        },
      }),
    ]);

  const usdtUsd = usdtUsdResult.data ?? [];
  const enrichedArs = applyArqDualStablecoinEnrichment({
    usdcArs: usdcArsResult.data ?? [],
    usdtArs: usdtArsResult.data ?? [],
    comparaDolarUsdc,
    nowMs,
    staleThresholdSeconds: CRYPTO_STALE_THRESHOLD_SECONDS,
  });
  const usdtArs = enrichedArs.usdtArs;
  const usdcArs = enrichedArs.usdcArs;
  const usdcUsd = applyArqCbuUsdEstimatedEnrichment({
    usdcUsd: usdcUsdResult.data ?? [],
    usdcArs,
    mepBidArs,
    nowMs,
  });

  const allCached =
    comparaResult.health.status === 'cached' &&
    usdtUsdResult.health.status === 'cached' &&
    usdtArsResult.health.status === 'cached' &&
    usdcUsdResult.health.status === 'cached' &&
    usdcArsResult.health.status === 'cached';

  const stablecoinSwap = directSpot?.usdcUsdt
    ? {
        ask: directSpot.usdcUsdt.ask,
        bid: directSpot.usdcUsdt.bid,
        source: 'binance_spot' as const,
        updatedAt: new Date(directSpot.fetchedAtMs || nowMs).toISOString(),
      }
    : null;

  return {
    fetchedAt: new Date(nowMs).toISOString(),
    capitalArs,
    volumeUsdt,
    referenceUsdAsk,
    cached: allCached,
    todayHoliday,
    stablecoinSwap,
    sources: {
      comparadolar: comparaResult.health,
      usdtUsd: usdtUsdResult.health,
      usdtArs: usdtArsResult.health,
      usdcUsd: usdcUsdResult.health,
      usdcArs: usdcArsResult.health,
      fees: feesResult.health,
    },
    officialUsd,
    usdtUsd,
    usdtArs,
    usdcUsd,
    usdcArs,
    usdtFees,
    usdcFees,
    opportunities: [],
  };
}
