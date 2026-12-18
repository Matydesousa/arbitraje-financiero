import {
  buildRegulatoryRules,
  mergeLiveEntityCatalog,
  type ComparaDolarProviderRaw,
  type RawApiEnrichment,
} from '../src/lib/finanzas/entities-catalog';
import {
  mergeUsdtFeesSources,
  parseCriptoYaUsdtFees,
} from '../src/lib/finanzas/networks';
import type {
  EntitiesCatalogSnapshot,
  SourceHealth,
} from '../src/lib/finanzas/types';
import { getDefaultCache } from './env';

const ENTITIES_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
const ENTITIES_STALE_MAX_MS = 72 * 60 * 60 * 1000;
const MANUAL_REFRESH_COOLDOWN_MS = 30_000;
const UPSTREAM_TIMEOUT_MS = 8_000;
const EDGE_CACHE_URL = 'https://internal.cache/finanzas/entities-catalog-v11';

interface CachedEntitiesEntry {
  snapshot: EntitiesCatalogSnapshot;
  fetchedAtMs: number;
  expiresAtMs: number;
}

let memoryCatalogCache: CachedEntitiesEntry | null = null;

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'portfolio-finanzas-worker/1.0',
    },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} (${url})`);
  }
  return response.json();
}

function parseProviderList(raw: unknown): ComparaDolarProviderRaw[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is ComparaDolarProviderRaw =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as { slug?: unknown }).slug === 'string',
  );
}

function parseSlugArray(raw: unknown): string[] {
  return parseProviderList(raw).map((p) => p.slug);
}

function parseCriptoYaSlugs(raw: unknown): string[] {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return [];
  return Object.keys(raw);
}

function parseUvaLatest(raw: unknown): {
  value: number | null;
  date: string | null;
} {
  if (!Array.isArray(raw) || raw.length === 0)
    return { value: null, date: null };
  const last = raw[raw.length - 1] as { valor?: unknown; fecha?: unknown };
  const value = Number(last?.valor);
  return {
    value: Number.isFinite(value) && value > 0 ? value : null,
    date: typeof last?.fecha === 'string' ? last.fecha : null,
  };
}

function parseBinanceInfo(raw: unknown): RawApiEnrichment['binanceUsdtArs'] {
  if (typeof raw !== 'object' || raw === null) return null;
  const symbols = (raw as { symbols?: unknown }).symbols;
  if (!Array.isArray(symbols) || symbols.length === 0) return null;
  const filters = (symbols[0] as { filters?: unknown }).filters;
  if (!Array.isArray(filters)) return null;

  const lot = filters.find(
    (f) => (f as { filterType?: unknown }).filterType === 'LOT_SIZE',
  ) as { minQty?: string; maxQty?: string } | undefined;
  const notional = filters.find(
    (f) => (f as { filterType?: unknown }).filterType === 'NOTIONAL',
  ) as { minNotional?: string; maxNotional?: string } | undefined;

  if (!lot && !notional) return null;
  return {
    minQty: lot?.minQty ?? '1',
    maxQty: lot?.maxQty ?? '—',
    minNotional: notional?.minNotional ?? '2000',
    maxNotional: notional?.maxNotional ?? '—',
  };
}

function parseBitsoInfo(raw: unknown): RawApiEnrichment['bitsoUsdtArs'] {
  if (typeof raw !== 'object' || raw === null) return null;
  const payload = (raw as { payload?: unknown }).payload;
  if (!Array.isArray(payload)) return null;
  const book = payload.find(
    (b) => (b as { book?: unknown }).book === 'usdt_ars',
  ) as
    | {
        minimum_amount?: string;
        maximum_amount?: string;
        minimum_value?: string;
        maximum_value?: string;
      }
    | undefined;
  if (!book) return null;
  return {
    minAmount: book.minimum_amount ?? '0.01',
    maxAmount: book.maximum_amount ?? '—',
    minValue: book.minimum_value ?? '200',
    maxValue: book.maximum_value ?? '—',
  };
}

function parseRipioInfo(raw: unknown): RawApiEnrichment['ripioUsdtArs'] {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data)) return null;
  const pair = data.find(
    (p) => (p as { symbol?: unknown }).symbol === 'USDT_ARS',
  ) as { min_amount?: unknown; min_value?: unknown } | undefined;
  if (!pair) return null;
  const minAmount = Number(pair.min_amount);
  const minValue = Number(pair.min_value);
  if (!Number.isFinite(minAmount) || !Number.isFinite(minValue)) return null;
  return { minAmount, minValue };
}

function parseOkxInfo(raw: unknown): RawApiEnrichment['okxUsdtUsd'] {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data) || data.length === 0) return null;
  const inst = data[0] as {
    minSz?: string;
    maxLmtAmt?: string;
    maxMktAmt?: string;
  };
  if (!inst?.minSz) return null;
  return {
    minSz: inst.minSz,
    maxLmtAmt: inst.maxLmtAmt ?? '—',
    maxMktAmt: inst.maxMktAmt ?? '—',
  };
}

function healthFromSettled(
  res: PromiseSettledResult<unknown>,
  updatedAt: string,
): SourceHealth {
  if (res.status === 'fulfilled') {
    return { ok: true, status: 'live', updatedAt };
  }
  return {
    ok: false,
    status: 'error',
    updatedAt: null,
    message:
      res.reason instanceof Error
        ? res.reason.message
        : 'Error consultando fuente',
  };
}

async function readEdgeCache(
  nowMs: number,
): Promise<CachedEntitiesEntry | null> {
  const cache = getDefaultCache();
  if (!cache) return null;
  try {
    const matched = await cache.match(EDGE_CACHE_URL);
    if (!matched) return null;
    const parsed = (await matched.json()) as CachedEntitiesEntry;
    if (
      parsed &&
      parsed.snapshot &&
      typeof parsed.expiresAtMs === 'number' &&
      nowMs - parsed.fetchedAtMs <= ENTITIES_STALE_MAX_MS
    ) {
      return parsed;
    }
  } catch {
    /* Cache API opcional. */
  }
  return null;
}

async function writeEdgeCache(entry: CachedEntitiesEntry): Promise<void> {
  const cache = getDefaultCache();
  if (!cache) return;
  try {
    const ttlSeconds = Math.ceil(ENTITIES_TTL_MS / 1000);
    await cache.put(
      EDGE_CACHE_URL,
      new Response(JSON.stringify(entry), {
        headers: {
          'content-type': 'application/json',
          'cache-control': `max-age=${ttlSeconds}`,
        },
      }),
    );
  } catch {
    /* Ignorar fallos no críticos de Cache API. */
  }
}

export async function getEntitiesCatalog(
  options: {
    forceRefresh?: boolean;
    nowMs?: number;
  } = {},
): Promise<EntitiesCatalogSnapshot> {
  const nowMs = options.nowMs ?? Date.now();
  const forceRefresh = Boolean(options.forceRefresh);

  if (!memoryCatalogCache) {
    memoryCatalogCache = await readEdgeCache(nowMs);
  }

  if (memoryCatalogCache) {
    const isFresh = memoryCatalogCache.expiresAtMs > nowMs;
    const withinCooldown =
      nowMs - memoryCatalogCache.fetchedAtMs < MANUAL_REFRESH_COOLDOWN_MS;
    if (isFresh && (!forceRefresh || withinCooldown)) {
      return {
        ...memoryCatalogCache.snapshot,
        cached: true,
      };
    }
  }

  const updatedAt = new Date(nowMs).toISOString();

  const [
    usdProvRes,
    usdtProvRes,
    usdcProvRes,
    btcProvRes,
    ethProvRes,
    cyUsdRes,
    cyArsRes,
    cyUsdcArsRes,
    cyFeesRes,
    uvaRes,
    binanceRes,
    bitsoRes,
    ripioRes,
    okxRes,
  ] = await Promise.allSettled([
    fetchJson('https://api.comparadolar.ar/usd/providers'),
    fetchJson('https://api.comparadolar.ar/usdt/providers'),
    fetchJson('https://api.comparadolar.ar/usdc/providers'),
    fetchJson('https://api.comparadolar.ar/btc/providers'),
    fetchJson('https://api.comparadolar.ar/eth/providers'),
    fetchJson('https://criptoya.com/api/USDT/USD/1000'),
    fetchJson('https://criptoya.com/api/USDT/ARS/1000'),
    fetchJson('https://criptoya.com/api/USDC/ARS/1000'),
    fetchJson('https://criptoya.com/api/fees'),
    fetchJson('https://api.argentinadatos.com/v1/finanzas/indices/uva'),
    fetchJson(
      'https://data-api.binance.vision/api/v3/exchangeInfo?symbol=USDTARS',
    ),
    fetchJson('https://api.bitso.com/v3/available_books/'),
    fetchJson('https://api.ripiotrade.co/v4/public/pairs'),
    fetchJson(
      'https://www.okx.com/api/v5/public/instruments?instType=SPOT&instId=USDT-USD',
    ),
  ]);

  const anySuccess =
    usdProvRes.status === 'fulfilled' ||
    usdtProvRes.status === 'fulfilled' ||
    cyArsRes.status === 'fulfilled';

  if (!anySuccess && memoryCatalogCache) {
    return {
      ...memoryCatalogCache.snapshot,
      cached: true,
      sources: {
        ...memoryCatalogCache.snapshot.sources,
        comparadolar: {
          ok: true,
          status: 'stale-fallback',
          updatedAt: memoryCatalogCache.snapshot.fetchedAt,
        },
      },
    };
  }

  const uva =
    uvaRes.status === 'fulfilled'
      ? parseUvaLatest(uvaRes.value)
      : { value: null, date: null };

  const enrichment: RawApiEnrichment = {
    binanceUsdtArs:
      binanceRes.status === 'fulfilled'
        ? parseBinanceInfo(binanceRes.value)
        : null,
    bitsoUsdtArs:
      bitsoRes.status === 'fulfilled' ? parseBitsoInfo(bitsoRes.value) : null,
    ripioUsdtArs:
      ripioRes.status === 'fulfilled' ? parseRipioInfo(ripioRes.value) : null,
    okxUsdtUsd:
      okxRes.status === 'fulfilled' ? parseOkxInfo(okxRes.value) : null,
  };

  const usdcProviders =
    usdcProvRes.status === 'fulfilled'
      ? parseProviderList(usdcProvRes.value)
      : [];

  const entities = mergeLiveEntityCatalog({
    usdProviders:
      usdProvRes.status === 'fulfilled'
        ? parseProviderList(usdProvRes.value)
        : [],
    usdtProviders:
      usdtProvRes.status === 'fulfilled'
        ? parseProviderList(usdtProvRes.value)
        : [],
    usdcProviders,
    usdcSlugs: usdcProviders.map((p) => p.slug),
    btcSlugs:
      btcProvRes.status === 'fulfilled' ? parseSlugArray(btcProvRes.value) : [],
    ethSlugs:
      ethProvRes.status === 'fulfilled' ? parseSlugArray(ethProvRes.value) : [],
    criptoyaUsdSlugs:
      cyUsdRes.status === 'fulfilled' ? parseCriptoYaSlugs(cyUsdRes.value) : [],
    criptoyaArsSlugs: Array.from(
      new Set([
        ...(cyArsRes.status === 'fulfilled'
          ? parseCriptoYaSlugs(cyArsRes.value)
          : []),
        ...(cyUsdcArsRes.status === 'fulfilled'
          ? parseCriptoYaSlugs(cyUsdcArsRes.value)
          : []),
      ]),
    ),
    usdtFees:
      cyFeesRes.status === 'fulfilled'
        ? mergeUsdtFeesSources({
            criptoya: parseCriptoYaUsdtFees(cyFeesRes.value),
            includeVerifiedDocs: true,
            nowMs,
          })
        : {},
    uvaValue: uva.value,
    enrichment,
    updatedAt,
  });

  const regulations = buildRegulatoryRules(uva.value, uva.date, updatedAt);

  const snapshot: EntitiesCatalogSnapshot = {
    fetchedAt: updatedAt,
    nextRefreshAt: new Date(nowMs + ENTITIES_TTL_MS).toISOString(),
    cached: false,
    refreshIntervalHours: 24,
    uvaValue: uva.value,
    uvaDate: uva.date,
    entities,
    regulations,
    sources: {
      comparadolar: healthFromSettled(usdProvRes, updatedAt),
      criptoya: healthFromSettled(cyArsRes, updatedAt),
      uva: healthFromSettled(uvaRes, updatedAt),
      binanceApi: healthFromSettled(binanceRes, updatedAt),
      bitsoApi: healthFromSettled(bitsoRes, updatedAt),
      ripioApi: healthFromSettled(ripioRes, updatedAt),
      okxApi: healthFromSettled(okxRes, updatedAt),
    },
  };

  const entry: CachedEntitiesEntry = {
    snapshot,
    fetchedAtMs: nowMs,
    expiresAtMs: nowMs + ENTITIES_TTL_MS,
  };
  memoryCatalogCache = entry;
  await writeEdgeCache(entry);

  return snapshot;
}
