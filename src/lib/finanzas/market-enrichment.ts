import {
  CRYPTO_AGING_THRESHOLD_SECONDS,
  CRYPTO_STALE_THRESHOLD_SECONDS,
  STALE_THRESHOLD_SECONDS,
} from './arbitrage';
import {
  FALLBACK_ARGENTINA_HOLIDAYS_2026,
  classifyCryptoQuoteTier,
  enrichOfficialUsdQuote,
} from './official-usd-rules';
import type { ComparaDolarCryptoRaw } from './p2p-usd';
import { getExchangeMeta, sanitizeExternalUrl } from './platforms';
import type { CryptoQuote, HolidayEntry, OfficialUsdQuote } from './types';

export interface BancostodosRawEntry {
  ask?: unknown;
  totalAsk?: unknown;
  bid?: unknown;
  totalBid?: unknown;
  time?: unknown;
}

interface BancostodosMapping {
  slug: string;
  name: string;
  isBank: boolean;
  url: string;
}

/**
 * Billeteras presentes en `criptoya.com/api/bancostodos` que actualmente NO
 * tienen habilitada la compraventa de dólar oficial y no deben mostrarse como
 * fuente de USD oficial en el circuito.
 */
export const EXCLUDED_BANCOSTODOS_SLUGS = new Set<string>(['prex']);

const BANCOSTODOS_MAP: Record<string, BancostodosMapping> = {
  bna: {
    slug: 'banco-nacion',
    name: 'Banco Nación',
    isBank: true,
    url: 'https://www.bna.com.ar/',
  },
  bapro: {
    slug: 'banco-provincia',
    name: 'Banco Provincia',
    isBank: true,
    url: 'https://www.bancoprovincia.com.ar/',
  },
  ciudad: {
    slug: 'banco-ciudad',
    name: 'Banco Ciudad',
    isBank: true,
    url: 'https://www.bancociudad.com.ar/',
  },
  supervielle: {
    slug: 'banco-supervielle',
    name: 'Banco Supervielle',
    isBank: true,
    url: 'https://www.supervielle.com.ar/',
  },
  icbc: {
    slug: 'icbc',
    name: 'ICBC Argentina',
    isBank: true,
    url: 'https://www.icbc.com.ar/',
  },
  hipotecario: {
    slug: 'banco-hipotecario',
    name: 'Banco Hipotecario',
    isBank: true,
    url: 'https://www.hipotecario.com.ar/',
  },
  columbia: {
    slug: 'banco-columbia',
    name: 'Banco Columbia',
    isBank: true,
    url: 'https://www.bancocolumbia.com.ar/',
  },
  pluscambio: {
    slug: 'plus',
    name: 'Plus Cambio',
    isBank: false,
    url: 'https://plus.com.ar/',
  },
  bytelime: {
    slug: 'tiendadolar',
    name: 'Tienda Dólar',
    isBank: false,
    url: 'https://tiendadolar.com.ar/',
  },
  comafi: {
    slug: 'banco-comafi',
    name: 'Banco Comafi',
    isBank: true,
    url: 'https://www.comafi.com.ar/',
  },
  mariva: {
    slug: 'banco-mariva',
    name: 'Banco Mariva',
    isBank: true,
    url: 'https://www.mariva.com.ar/',
  },
  plazacambio: {
    slug: 'plaza-cambio',
    name: 'Plaza Cambio',
    isBank: false,
    url: 'https://plazacambio.com.ar/',
  },
  triacambio: {
    slug: 'tria-cambio',
    name: 'Tria Cambio',
    isBank: false,
    url: 'https://www.triacambio.com.ar/',
  },
  andina: {
    slug: 'cambio-andina',
    name: 'Cambio Andina',
    isBank: false,
    url: 'https://www.cambioandina.com/',
  },
};

function parsePositiveNumber(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function parseTimestampSeconds(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw > 1e12 ? Math.floor(raw / 1000) : Math.floor(raw);
  }
  if (typeof raw === 'string' && raw.trim()) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms) && ms > 0) return Math.floor(ms / 1000);
  }
  return 0;
}

/**
 * Fusiona cotizaciones de dólar oficial de ComparaDólar con las entradas
 * vigentes de `criptoya.com/api/bancostodos`, sin duplicar entidades,
 * excluyendo Prex y descartando bancos desactualizados (> 1 h).
 */
export function mergeOfficialUsdWithBancostodos(params: {
  officialUsd: OfficialUsdQuote[];
  bancostodos?: Record<string, BancostodosRawEntry> | null;
  nowMs?: number;
  holidays?: readonly HolidayEntry[];
}): OfficialUsdQuote[] {
  const {
    officialUsd,
    bancostodos,
    nowMs = Date.now(),
    holidays = FALLBACK_ARGENTINA_HOLIDAYS_2026,
  } = params;

  const cloned = officialUsd.map((q) => ({ ...q }));
  if (
    !bancostodos ||
    typeof bancostodos !== 'object' ||
    Array.isArray(bancostodos)
  ) {
    return cloned;
  }

  const nowSec = Math.floor(nowMs / 1000);

  for (const [rawKey, entry] of Object.entries(bancostodos)) {
    const cyKey = rawKey.trim().toLowerCase();
    if (!cyKey || EXCLUDED_BANCOSTODOS_SLUGS.has(cyKey)) continue;
    const mapped = BANCOSTODOS_MAP[cyKey];
    if (!mapped || !entry || typeof entry !== 'object') continue;

    const ask =
      parsePositiveNumber(entry.totalAsk) || parsePositiveNumber(entry.ask);
    const bidVal =
      parsePositiveNumber(entry.totalBid) || parsePositiveNumber(entry.bid);
    const timeSec = parseTimestampSeconds(entry.time);
    if (ask <= 0 || timeSec <= 0) continue;

    const ageSeconds = Math.max(0, nowSec - timeSec);
    if (ageSeconds > STALE_THRESHOLD_SECONDS) continue;

    const lastSeenIso = new Date(timeSec * 1000).toISOString();
    const existingIdx = cloned.findIndex(
      (q) => q.slug.toLowerCase() === mapped.slug,
    );

    if (existingIdx >= 0) {
      const existing = cloned[existingIdx];
      const existingAge = existing.ageSeconds;
      const isStrictlyNewer =
        existing.isStale ||
        existingAge === null ||
        ageSeconds + 60 < existingAge;
      if (!isStrictlyNewer) continue;

      const updated = enrichOfficialUsdQuote({
        slug: existing.slug,
        rawName: existing.name,
        ask,
        bid: bidVal > 0 ? bidVal : existing.bid,
        isBank: existing.isBank,
        apiIs24x7: false,
        apiHours: existing.hours,
        conditions: existing.conditionsEs,
        lastSeenAt: lastSeenIso,
        ageSeconds,
        isStale: false,
        url: existing.url ?? mapped.url,
        nowMs,
        holidays,
      });
      cloned[existingIdx] = updated;
      continue;
    }

    cloned.push(
      enrichOfficialUsdQuote({
        slug: mapped.slug,
        rawName: mapped.name,
        ask,
        bid: bidVal > 0 ? bidVal : null,
        isBank: mapped.isBank,
        apiIs24x7: false,
        apiHours: null,
        conditions: null,
        lastSeenAt: lastSeenIso,
        ageSeconds,
        isStale: false,
        url: mapped.url,
        nowMs,
        holidays,
      }),
    );
  }

  cloned.sort((a, b) => a.ask - b.ask);
  return cloned;
}

export interface SpotTickerPrice {
  ask: number;
  bid: number;
}

export interface DirectSpotArsFeed {
  binance?: SpotTickerPrice | null;
  ripioexchange?: SpotTickerPrice | null;
  bitsoalpha?: SpotTickerPrice | null;
}

export interface DirectSpotArsPairBundle {
  usdt: DirectSpotArsFeed;
  usdc: DirectSpotArsFeed;
  usdcUsdt?: SpotTickerPrice | null;
  fetchedAtMs: number;
}

function isValidSpotBook(ask: number, bid: number): boolean {
  return (
    Number.isFinite(ask) &&
    Number.isFinite(bid) &&
    ask > 0 &&
    bid > 0 &&
    bid <= ask * 1.02
  );
}

/**
 * Parsea Binance Spot `GET /api/v3/ticker/bookTicker?symbols=["USDTARS","USDCARS","USDCUSDT"]`.
 */
export function parseBinanceSpotBookTickers(raw: unknown): {
  usdtArs: SpotTickerPrice | null;
  usdcArs: SpotTickerPrice | null;
  usdcUsdt: SpotTickerPrice | null;
} {
  const items = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? [raw]
      : [];
  let usdtArs: SpotTickerPrice | null = null;
  let usdcArs: SpotTickerPrice | null = null;
  let usdcUsdt: SpotTickerPrice | null = null;

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const row = item as {
      symbol?: unknown;
      askPrice?: unknown;
      bidPrice?: unknown;
    };
    const sym = typeof row.symbol === 'string' ? row.symbol.toUpperCase() : '';
    const ask = Number(row.askPrice);
    const bid = Number(row.bidPrice);
    if (!isValidSpotBook(ask, bid)) continue;

    if (sym === 'USDTARS') {
      usdtArs = { ask, bid };
    } else if (sym === 'USDCARS') {
      usdcArs = { ask, bid };
    } else if (
      sym === 'USDCUSDT' &&
      ask >= 0.95 &&
      ask <= 1.05 &&
      bid >= 0.95 &&
      bid <= 1.05
    ) {
      usdcUsdt = { ask, bid };
    }
  }

  return { usdtArs, usdcArs, usdcUsdt };
}

/**
 * Parsea Ripio Trade `GET /v4/public/tickers` para `USDT_ARS` y `USDC_ARS`.
 */
export function parseRipioTradeTickers(raw: unknown): {
  usdtArs: SpotTickerPrice | null;
  usdcArs: SpotTickerPrice | null;
} {
  if (!raw || typeof raw !== 'object') {
    return { usdtArs: null, usdcArs: null };
  }
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data)) return { usdtArs: null, usdcArs: null };

  let usdtArs: SpotTickerPrice | null = null;
  let usdcArs: SpotTickerPrice | null = null;

  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const row = item as {
      pair?: unknown;
      ask?: unknown;
      bid?: unknown;
      is_frozen?: unknown;
    };
    if (row.is_frozen === true) continue;
    const pair = typeof row.pair === 'string' ? row.pair.toUpperCase() : '';
    const ask = Number(row.ask);
    const bid = Number(row.bid);
    if (!isValidSpotBook(ask, bid)) continue;

    if (pair === 'USDT_ARS') usdtArs = { ask, bid };
    else if (pair === 'USDC_ARS') usdcArs = { ask, bid };
  }

  return { usdtArs, usdcArs };
}

/**
 * Parsea Bitso `GET /v3/ticker/?book=usdt_ars`.
 */
export function parseBitsoTicker(raw: unknown): SpotTickerPrice | null {
  if (!raw || typeof raw !== 'object') return null;
  const payload = (raw as { payload?: unknown }).payload;
  const candidates = Array.isArray(payload)
    ? payload
    : payload
      ? [payload]
      : [];

  for (const item of candidates) {
    if (!item || typeof item !== 'object') continue;
    const row = item as { book?: unknown; ask?: unknown; bid?: unknown };
    const book = typeof row.book === 'string' ? row.book.toLowerCase() : '';
    if (book && book !== 'usdt_ars' && book !== 'usdc_ars') continue;
    const ask = Number(row.ask);
    const bid = Number(row.bid);
    if (isValidSpotBook(ask, bid)) return { ask, bid };
  }

  return null;
}

const DEFAULT_SPOT_FEE_FACTORS: Record<
  keyof DirectSpotArsFeed,
  { askMultiplier: number; bidMultiplier: number }
> = {
  // Binance Spot incluye ~0.075–0.1% trading y ~1% costo de extracción ARS vía rampa local
  binance: { askMultiplier: 1.001, bidMultiplier: 0.98925 },
  ripioexchange: { askMultiplier: 1.005, bidMultiplier: 0.995 },
  bitsoalpha: { askMultiplier: 1.006, bidMultiplier: 0.994 },
};

function resolveSpotMultipliers(
  slug: keyof DirectSpotArsFeed,
  existing: CryptoQuote | undefined,
): { askMultiplier: number; bidMultiplier: number } {
  const fallback = DEFAULT_SPOT_FEE_FACTORS[slug];
  if (!existing) return fallback;

  const rawAskMult =
    existing.ask > 0 && existing.totalAsk > 0
      ? existing.totalAsk / existing.ask
      : fallback.askMultiplier;
  const rawBidMult =
    existing.bid > 0 && existing.totalBid > 0
      ? existing.totalBid / existing.bid
      : fallback.bidMultiplier;

  const askMultiplier =
    Number.isFinite(rawAskMult) && rawAskMult >= 1.0 && rawAskMult <= 1.05
      ? rawAskMult
      : fallback.askMultiplier;
  const bidMultiplier =
    Number.isFinite(rawBidMult) && rawBidMult >= 0.94 && rawBidMult <= 1.0
      ? rawBidMult
      : fallback.bidMultiplier;

  return { askMultiplier, bidMultiplier };
}

/**
 * Aplica precios directos Spot en tiempo real (Binance, Ripio Trade y Bitso Alpha)
 * preservando las comisiones reales de trading y retiro ARS (totalAsk/totalBid).
 */
export function applyDirectSpotArsEnrichment(params: {
  quotes: CryptoQuote[];
  directSpot?: DirectSpotArsFeed | null;
  nowMs?: number;
}): { quotes: CryptoQuote[]; updatedSlugs: string[] } {
  const { quotes, directSpot, nowMs = Date.now() } = params;
  const cloned = quotes.map((q) => ({ ...q }));
  if (!directSpot) return { quotes: cloned, updatedSlugs: [] };

  const nowSec = Math.floor(nowMs / 1000);
  const updatedSlugs: string[] = [];

  for (const slug of ['binance', 'ripioexchange', 'bitsoalpha'] as const) {
    const spot = directSpot[slug];
    if (!spot || !isValidSpotBook(spot.ask, spot.bid)) continue;

    const idx = cloned.findIndex((q) => q.slug.toLowerCase() === slug);
    const existing = idx >= 0 ? cloned[idx] : undefined;
    const { askMultiplier, bidMultiplier } = resolveSpotMultipliers(
      slug,
      existing,
    );

    const ask = Number(spot.ask.toFixed(4));
    const bid = Number(spot.bid.toFixed(4));
    const totalAsk = Number((ask * askMultiplier).toFixed(4));
    const totalBid = Number((bid * bidMultiplier).toFixed(4));

    const meta = getExchangeMeta(slug);
    const tier = classifyCryptoQuoteTier({ slug });

    const nextQuote: CryptoQuote = {
      slug,
      name: existing?.name ?? meta.name,
      ask,
      totalAsk,
      bid,
      totalBid,
      time: nowSec,
      ageSeconds: 0,
      isStale: false,
      isAging: false,
      hasLiquidity: totalBid > 0,
      usdDepositMethod: existing?.usdDepositMethod ?? meta.usdDepositMethod,
      arsWithdrawMethod: existing?.arsWithdrawMethod ?? meta.arsWithdrawMethod,
      url: existing?.url ?? meta.url,
      quoteTier: existing?.quoteTier ?? tier.quoteTier,
      requiredPlanId: existing?.requiredPlanId ?? tier.requiredPlanId,
      tierLabelEs: existing?.tierLabelEs ?? tier.tierLabelEs,
      tierLabelEn: existing?.tierLabelEn ?? tier.tierLabelEn,
      conditionsEs: existing?.conditionsEs ?? null,
    };

    if (idx >= 0) {
      cloned[idx] = nextQuote;
    } else {
      cloned.push(nextQuote);
    }
    updatedSlugs.push(slug);
  }

  cloned.sort((a, b) => {
    if (a.hasLiquidity !== b.hasLiquidity) return a.hasLiquidity ? -1 : 1;
    return b.totalBid - a.totalBid;
  });

  return { quotes: cloned, updatedSlugs };
}

const COMPARADOLAR_CRYPTO_SLUG_ALIASES: Record<string, string> = {
  'fiwind-cripto': 'fiwind',
  saldoar: 'saldo',
  vesseo: 'vibrant',
  pluscrypto: 'plus',
};

const COMPARADOLAR_CRYPTO_SKIP_SLUGS = new Set([
  'arq',
  'dolarapp',
  'plus',
  'pluscrypto',
]);

function computeMedianPositiveBid(quotes: CryptoQuote[]): number | null {
  const vals = quotes
    .filter(
      (q) =>
        q.hasLiquidity &&
        !q.isStale &&
        q.totalBid > 0 &&
        Number.isFinite(q.totalBid),
    )
    .map((q) => q.totalBid)
    .sort((a, b) => a - b);
  if (vals.length === 0) return null;
  return vals[Math.floor(vals.length / 2)];
}

/**
 * Fusiona cotizaciones en ARS de ComparaDólar (`/usdt` o `/usdc`) como fuente
 * complementaria sobre CriptoYa, sin duplicar aliases (`fiwind-cripto` → `fiwind`,
 * `saldoar` → `saldo`, `vesseo` → `vibrant`), respetando fuentes directas y
 * filtrando cotizaciones desactualizadas, condicionadas o fuera de rango (> 5 %).
 */
export function mergeComparaDolarCryptoArs(params: {
  quotes: CryptoQuote[];
  comparaDolarItems?: ComparaDolarCryptoRaw[] | null;
  protectedSlugs?: readonly string[];
  nowMs?: number;
  staleThresholdSeconds?: number;
}): CryptoQuote[] {
  const {
    quotes,
    comparaDolarItems,
    protectedSlugs = [],
    nowMs = Date.now(),
    staleThresholdSeconds = CRYPTO_STALE_THRESHOLD_SECONDS,
  } = params;

  const cloned = quotes.map((q) => ({ ...q }));
  if (!Array.isArray(comparaDolarItems) || comparaDolarItems.length === 0) {
    return cloned;
  }

  const protectedSet = new Set(protectedSlugs.map((s) => s.toLowerCase()));
  const nowSec = Math.floor(nowMs / 1000);
  const marketMedianBid = computeMedianPositiveBid(cloned);

  for (const item of comparaDolarItems) {
    if (!item || typeof item !== 'object') continue;
    const rawSlug =
      typeof item.slug === 'string' ? item.slug.trim().toLowerCase() : '';
    if (!rawSlug || COMPARADOLAR_CRYPTO_SKIP_SLUGS.has(rawSlug)) continue;

    const canonicalSlug = COMPARADOLAR_CRYPTO_SLUG_ALIASES[rawSlug] ?? rawSlug;
    if (protectedSet.has(canonicalSlug)) continue;
    if (item.stale === true) continue;
    if (
      typeof item.conditions === 'string' &&
      item.conditions.trim().length > 0
    ) {
      continue;
    }

    const rawBid = parsePositiveNumber(item.bid);
    const totalBid = parsePositiveNumber(item.totalBid) || rawBid;
    const bid = rawBid || totalBid;
    if (totalBid <= 0) continue;

    const rawAsk = parsePositiveNumber(item.ask);
    const totalAsk = parsePositiveNumber(item.totalAsk) || rawAsk;
    const ask = rawAsk || totalAsk;
    if (totalAsk > 0 && totalBid > totalAsk * 1.005) continue;

    if (marketMedianBid !== null && marketMedianBid > 0) {
      const ratio = totalBid / marketMedianBid;
      if (ratio < 0.95 || ratio > 1.05) continue;
    }

    const timeSec =
      parseTimestampSeconds(item.time) ||
      parseTimestampSeconds(item.lastSeenAt);
    if (timeSec <= 0) continue;
    const ageSeconds = Math.max(0, nowSec - timeSec);
    if (ageSeconds > staleThresholdSeconds) continue;

    const meta = getExchangeMeta(canonicalSlug);
    const tier = classifyCryptoQuoteTier({ slug: canonicalSlug });
    const existingIdx = cloned.findIndex(
      (q) => q.slug.toLowerCase() === canonicalSlug,
    );

    if (existingIdx >= 0) {
      const existing = cloned[existingIdx];
      const shouldReplace =
        existing.isStale ||
        !existing.hasLiquidity ||
        existing.totalBid <= 0 ||
        timeSec > existing.time + 30;
      if (!shouldReplace) continue;

      cloned[existingIdx] = {
        ...existing,
        ask,
        totalAsk,
        bid,
        totalBid,
        time: timeSec,
        ageSeconds,
        isStale: false,
        isAging: ageSeconds > CRYPTO_AGING_THRESHOLD_SECONDS,
        hasLiquidity: true,
        url:
          existing.url ??
          sanitizeExternalUrl(typeof item.url === 'string' ? item.url : null) ??
          meta.url,
      };
      continue;
    }

    cloned.push({
      slug: canonicalSlug,
      name: meta.name,
      ask,
      totalAsk,
      bid,
      totalBid,
      time: timeSec,
      ageSeconds,
      isStale: false,
      isAging: ageSeconds > CRYPTO_AGING_THRESHOLD_SECONDS,
      hasLiquidity: true,
      usdDepositMethod: meta.usdDepositMethod,
      arsWithdrawMethod: meta.arsWithdrawMethod,
      url:
        sanitizeExternalUrl(typeof item.url === 'string' ? item.url : null) ??
        meta.url,
      quoteTier: tier.quoteTier,
      requiredPlanId: tier.requiredPlanId,
      tierLabelEs: tier.tierLabelEs,
      tierLabelEn: tier.tierLabelEn,
      conditionsEs: null,
    });
  }

  cloned.sort((a, b) => {
    if (a.hasLiquidity !== b.hasLiquidity) return a.hasLiquidity ? -1 : 1;
    return b.totalBid - a.totalBid;
  });

  return cloned;
}
