import { computeArbitrageOpportunities } from './arbitrage';
import type {
  MarketSnapshot,
  MarketStatisticsSnapshot,
  RecordedDailyStats,
  RecordedStatsSample,
  ReturnForecast24h,
  StatsBucketPoint,
  StatsMinAvgMax,
} from './types';

export interface StatsLiveState {
  intraday: RecordedStatsSample[];
  dayBufferDateAr: string | null;
  dayBuffer: RecordedStatsSample[];
  updatedAtMs: number;
}

const MAX_INTRADAY_AGE_MS = 24 * 3600 * 1000;
const MAX_INTRADAY_SAMPLES = 128;
const MAX_DAILY_DAYS = 30;
const MIN_SAMPLE_GAP_MS = 55_000;

const BA_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Argentina/Buenos_Aires',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const BA_HOUR_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Argentina/Buenos_Aires',
  hour: '2-digit',
  hourCycle: 'h23',
});

export function toBuenosAiresDateKey(epochMs: number): string {
  const parts = BA_DATE_FORMATTER.formatToParts(new Date(epochMs));
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getBuenosAiresHour(epochMs: number): number {
  const parts = BA_HOUR_FORMATTER.formatToParts(new Date(epochMs));
  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '0';
  return Number(hourStr) % 24;
}

export function computeMinAvgMax(
  values: number[],
  decimals = 4,
): StatsMinAvgMax | null {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return null;
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const sum = valid.reduce((a, b) => a + b, 0);
  const factor = Math.pow(10, decimals);
  const round = (n: number) => Math.round(n * factor) / factor;
  return {
    min: round(min),
    avg: round(sum / valid.length),
    max: round(max),
    count: valid.length,
  };
}

export function mergeMinAvgMax(
  items: Array<StatsMinAvgMax | null | undefined>,
  decimals = 4,
): StatsMinAvgMax | null {
  let min = Infinity;
  let max = -Infinity;
  let weightedSum = 0;
  let totalCount = 0;

  for (const item of items) {
    if (!item || item.count <= 0) continue;
    if (
      !Number.isFinite(item.min) ||
      !Number.isFinite(item.avg) ||
      !Number.isFinite(item.max)
    ) {
      continue;
    }
    if (item.min < min) min = item.min;
    if (item.max > max) max = item.max;
    weightedSum += item.avg * item.count;
    totalCount += item.count;
  }

  if (totalCount === 0) return null;
  const factor = Math.pow(10, decimals);
  const round = (n: number) => Math.round(n * factor) / factor;
  return {
    min: round(min),
    avg: round(weightedSum / totalCount),
    max: round(max),
    count: totalCount,
  };
}

export function buildStatsSampleFromMarket(
  snapshot: MarketSnapshot,
  nowMs = Date.now(),
): RecordedStatsSample {
  const oppsNoP2p = computeArbitrageOpportunities({
    officialUsd: snapshot.officialUsd,
    usdtUsd: snapshot.usdtUsd,
    usdtArs: snapshot.usdtArs,
    usdtFees: snapshot.usdtFees,
    options: {
      capitalArs: 1_000_000,
      stablecoins: ['USDT'],
      onlyOperableNow: true,
      includeP2p: false,
      includeIncompatible: false,
      maxResults: 1,
    },
  });
  const oppsWithP2p = computeArbitrageOpportunities({
    officialUsd: snapshot.officialUsd,
    usdtUsd: snapshot.usdtUsd,
    usdtArs: snapshot.usdtArs,
    usdtFees: snapshot.usdtFees,
    options: {
      capitalArs: 1_000_000,
      stablecoins: ['USDT'],
      onlyOperableNow: true,
      includeP2p: true,
      includeIncompatible: false,
      maxResults: 1,
    },
  });

  const returnNoP2pPct =
    oppsNoP2p[0] && Number.isFinite(oppsNoP2p[0].profitPct)
      ? Number(oppsNoP2p[0].profitPct.toFixed(4))
      : null;
  const returnWithP2pPct =
    oppsWithP2p[0] && Number.isFinite(oppsWithP2p[0].profitPct)
      ? Number(oppsWithP2p[0].profitPct.toFixed(4))
      : null;

  const hasUsdcMarket =
    (snapshot.usdcUsd?.length ?? 0) > 0 && (snapshot.usdcArs?.length ?? 0) > 0;
  const usdcOppsNoP2p = hasUsdcMarket
    ? computeArbitrageOpportunities({
        officialUsd: snapshot.officialUsd,
        usdtUsd: snapshot.usdtUsd,
        usdtArs: snapshot.usdtArs,
        usdtFees: snapshot.usdtFees,
        usdcUsd: snapshot.usdcUsd,
        usdcArs: snapshot.usdcArs,
        usdcFees: snapshot.usdcFees,
        options: {
          capitalArs: 1_000_000,
          stablecoins: ['USDC'],
          onlyOperableNow: true,
          includeP2p: false,
          includeIncompatible: false,
          maxResults: 1,
        },
      })
    : [];
  const usdcOppsWithP2p = hasUsdcMarket
    ? computeArbitrageOpportunities({
        officialUsd: snapshot.officialUsd,
        usdtUsd: snapshot.usdtUsd,
        usdtArs: snapshot.usdtArs,
        usdtFees: snapshot.usdtFees,
        usdcUsd: snapshot.usdcUsd,
        usdcArs: snapshot.usdcArs,
        usdcFees: snapshot.usdcFees,
        options: {
          capitalArs: 1_000_000,
          stablecoins: ['USDC'],
          onlyOperableNow: true,
          includeP2p: true,
          includeIncompatible: false,
          maxResults: 1,
        },
      })
    : [];

  const usdcReturnNoP2pPct =
    usdcOppsNoP2p[0] && Number.isFinite(usdcOppsNoP2p[0].profitPct)
      ? Number(usdcOppsNoP2p[0].profitPct.toFixed(4))
      : null;
  const usdcReturnWithP2pPct =
    usdcOppsWithP2p[0] && Number.isFinite(usdcOppsWithP2p[0].profitPct)
      ? Number(usdcOppsWithP2p[0].profitPct.toFixed(4))
      : null;

  // Dólar Oficial: bancos/billeteras vigentes (abiertos si hay alguno abierto; sino todos los vigentes)
  const freshBanks = snapshot.officialUsd.filter(
    (b) => !b.isStale && Number.isFinite(b.ask) && b.ask > 0,
  );
  const openFreshBanks = freshBanks.filter((b) => b.marketStatus === 'open');
  const bankPool = openFreshBanks.length > 0 ? openFreshBanks : freshBanks;
  const usdOficialAsk = computeMinAvgMax(
    bankPool.map((b) => b.ask),
    2,
  );

  // Compra USDT por USD: plataformas vigentes con liquidez (Sin P2P = cbu_ar; Con P2P = cbu_ar o p2p)
  const validUsdtUsd = snapshot.usdtUsd.filter(
    (q) =>
      !q.isStale &&
      q.hasLiquidity &&
      Number.isFinite(q.totalAsk) &&
      q.totalAsk > 0.5 &&
      q.totalAsk < 2.0,
  );
  const usdtUsdAskNoP2p = computeMinAvgMax(
    validUsdtUsd
      .filter((q) => q.usdDepositMethod === 'cbu_ar')
      .map((q) => q.totalAsk),
    4,
  );
  const usdtUsdAskWithP2p = computeMinAvgMax(
    validUsdtUsd
      .filter(
        (q) => q.usdDepositMethod === 'cbu_ar' || q.usdDepositMethod === 'p2p',
      )
      .map((q) => q.totalAsk),
    4,
  );

  // Venta USDT a ARS: plataformas vigentes con liquidez (Sin P2P = cvu_cbu; Con P2P = cvu_cbu o p2p)
  const validUsdtArs = snapshot.usdtArs.filter(
    (q) =>
      !q.isStale &&
      q.hasLiquidity &&
      Number.isFinite(q.totalBid) &&
      q.totalBid > 0,
  );
  const usdtArsBidNoP2p = computeMinAvgMax(
    validUsdtArs
      .filter((q) => q.arsWithdrawMethod === 'cvu_cbu')
      .map((q) => q.totalBid),
    2,
  );
  const usdtArsBidWithP2p = computeMinAvgMax(
    validUsdtArs
      .filter(
        (q) =>
          q.arsWithdrawMethod === 'cvu_cbu' || q.arsWithdrawMethod === 'p2p',
      )
      .map((q) => q.totalBid),
    2,
  );

  // Compra USDC por USD y venta USDC a ARS
  const validUsdcUsd = (snapshot.usdcUsd ?? []).filter(
    (q) =>
      !q.isStale &&
      q.hasLiquidity &&
      Number.isFinite(q.totalAsk) &&
      q.totalAsk > 0.5 &&
      q.totalAsk < 2.0,
  );
  const usdcUsdAskNoP2p = computeMinAvgMax(
    validUsdcUsd
      .filter((q) => q.usdDepositMethod === 'cbu_ar')
      .map((q) => q.totalAsk),
    4,
  );
  const usdcUsdAskWithP2p = computeMinAvgMax(
    validUsdcUsd
      .filter(
        (q) => q.usdDepositMethod === 'cbu_ar' || q.usdDepositMethod === 'p2p',
      )
      .map((q) => q.totalAsk),
    4,
  );

  const validUsdcArs = (snapshot.usdcArs ?? []).filter(
    (q) =>
      !q.isStale &&
      q.hasLiquidity &&
      Number.isFinite(q.totalBid) &&
      q.totalBid > 0,
  );
  const usdcArsBidNoP2p = computeMinAvgMax(
    validUsdcArs
      .filter((q) => q.arsWithdrawMethod === 'cvu_cbu')
      .map((q) => q.totalBid),
    2,
  );
  const usdcArsBidWithP2p = computeMinAvgMax(
    validUsdcArs
      .filter(
        (q) =>
          q.arsWithdrawMethod === 'cvu_cbu' || q.arsWithdrawMethod === 'p2p',
      )
      .map((q) => q.totalBid),
    2,
  );

  return {
    epochMs: nowMs,
    dateAr: toBuenosAiresDateKey(nowMs),
    hourAr: getBuenosAiresHour(nowMs),
    returnNoP2pPct,
    returnWithP2pPct,
    usdcReturnNoP2pPct,
    usdcReturnWithP2pPct,
    usdOficialAsk,
    usdtUsdAskNoP2p,
    usdtUsdAskWithP2p,
    usdtArsBidNoP2p,
    usdtArsBidWithP2p,
    usdcUsdAskNoP2p,
    usdcUsdAskWithP2p,
    usdcArsBidNoP2p,
    usdcArsBidWithP2p,
  };
}

export function consolidateDailyStats(
  dateAr: string,
  rawSamples: RecordedStatsSample[],
  isPartialDay = false,
): RecordedDailyStats {
  const samples = [...rawSamples].sort((a, b) => a.epochMs - b.epochMs);

  const returnNoP2p = computeMinAvgMax(
    samples
      .map((s) => s.returnNoP2pPct)
      .filter((v): v is number => v !== null && Number.isFinite(v)),
    3,
  );
  const returnWithP2p = computeMinAvgMax(
    samples
      .map((s) => s.returnWithP2pPct)
      .filter((v): v is number => v !== null && Number.isFinite(v)),
    3,
  );
  const usdcReturnNoP2p = computeMinAvgMax(
    samples
      .map((s) => s.usdcReturnNoP2pPct)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v)),
    3,
  );
  const usdcReturnWithP2p = computeMinAvgMax(
    samples
      .map((s) => s.usdcReturnWithP2pPct)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v)),
    3,
  );

  const parsedNoon = Date.parse(`${dateAr}T15:00:00.000Z`);
  const fallbackMs =
    samples.length > 0 ? samples[samples.length - 1].epochMs : Date.now();

  return {
    dateAr,
    epochMs: Number.isFinite(parsedNoon) ? parsedNoon : fallbackMs,
    samplesCount: samples.length,
    isPartialDay,
    returnNoP2p,
    returnWithP2p,
    usdcReturnNoP2p,
    usdcReturnWithP2p,
    usdOficialAsk: mergeMinAvgMax(
      samples.map((s) => s.usdOficialAsk),
      2,
    ),
    usdtUsdAskNoP2p: mergeMinAvgMax(
      samples.map((s) => s.usdtUsdAskNoP2p),
      4,
    ),
    usdtUsdAskWithP2p: mergeMinAvgMax(
      samples.map((s) => s.usdtUsdAskWithP2p),
      4,
    ),
    usdtArsBidNoP2p: mergeMinAvgMax(
      samples.map((s) => s.usdtArsBidNoP2p),
      2,
    ),
    usdtArsBidWithP2p: mergeMinAvgMax(
      samples.map((s) => s.usdtArsBidWithP2p),
      2,
    ),
    usdcUsdAskNoP2p: mergeMinAvgMax(
      samples.map((s) => s.usdcUsdAskNoP2p),
      4,
    ),
    usdcUsdAskWithP2p: mergeMinAvgMax(
      samples.map((s) => s.usdcUsdAskWithP2p),
      4,
    ),
    usdcArsBidNoP2p: mergeMinAvgMax(
      samples.map((s) => s.usdcArsBidNoP2p),
      2,
    ),
    usdcArsBidWithP2p: mergeMinAvgMax(
      samples.map((s) => s.usdcArsBidWithP2p),
      2,
    ),
  };
}

function insertChronological(
  list: RecordedStatsSample[],
  sample: RecordedStatsSample,
): RecordedStatsSample[] {
  const sorted = [...list].sort((a, b) => a.epochMs - b.epochMs);
  const last = sorted[sorted.length - 1];
  if (last && Math.abs(sample.epochMs - last.epochMs) < MIN_SAMPLE_GAP_MS) {
    sorted[sorted.length - 1] = sample;
    return sorted;
  }
  sorted.push(sample);
  return sorted;
}

export function appendStatsSampleAndRollup(params: {
  live: StatsLiveState;
  daily: RecordedDailyStats[];
  sample: RecordedStatsSample;
}): {
  live: StatsLiveState;
  daily: RecordedDailyStats[];
  rolledOverDaily: boolean;
} {
  const { live, daily, sample } = params;
  const cutoff = sample.epochMs - MAX_INTRADAY_AGE_MS;
  const nextIntraday = insertChronological(live.intraday, sample)
    .filter((s) => s.epochMs >= cutoff)
    .slice(-MAX_INTRADAY_SAMPLES);

  let nextDaily = [...daily];
  let nextDayBuffer = [...live.dayBuffer];
  let nextDateAr = live.dayBufferDateAr;
  let rolledOverDaily = false;

  if (nextDateAr && nextDateAr !== sample.dateAr && nextDayBuffer.length > 0) {
    const consolidated = consolidateDailyStats(
      nextDateAr,
      nextDayBuffer,
      false,
    );
    const filtered = nextDaily.filter((d) => d.dateAr !== consolidated.dateAr);
    filtered.push(consolidated);
    filtered.sort((a, b) => a.dateAr.localeCompare(b.dateAr));
    nextDaily = filtered.slice(-MAX_DAILY_DAYS);
    nextDayBuffer = [sample];
    nextDateAr = sample.dateAr;
    rolledOverDaily = true;
  } else {
    nextDayBuffer = insertChronological(nextDayBuffer, sample);
    nextDateAr = sample.dateAr;
  }

  return {
    live: {
      intraday: nextIntraday,
      dayBufferDateAr: nextDateAr,
      dayBuffer: nextDayBuffer,
      updatedAtMs: sample.epochMs,
    },
    daily: nextDaily,
    rolledOverDaily,
  };
}

function aggregateHourlyBuckets(
  samples: RecordedStatsSample[],
  mode: 'scalar' | 'range',
  extractorScalar?: (s: RecordedStatsSample) => number | null,
  extractorRange?: (s: RecordedStatsSample) => StatsMinAvgMax | null,
  decimals = 3,
): StatsBucketPoint[] {
  const groups = new Map<
    string,
    {
      hourEpochMs: number;
      dateAr: string;
      hourAr: number;
      scalars: number[];
      ranges: Array<StatsMinAvgMax | null>;
    }
  >();

  for (const s of samples) {
    // Bloque horario exacto en UTC mapeado al bucket de epochMs
    const hourEpochMs = Math.floor(s.epochMs / 3_600_000) * 3_600_000;
    const key = `${s.dateAr}-${String(s.hourAr).padStart(2, '0')}`;
    const entry = groups.get(key) ?? {
      hourEpochMs,
      dateAr: s.dateAr,
      hourAr: s.hourAr,
      scalars: [],
      ranges: [],
    };
    if (mode === 'scalar' && extractorScalar) {
      const val = extractorScalar(s);
      if (val !== null && Number.isFinite(val)) entry.scalars.push(val);
    } else if (mode === 'range' && extractorRange) {
      const r = extractorRange(s);
      if (r) entry.ranges.push(r);
    }
    groups.set(key, entry);
  }

  const points: StatsBucketPoint[] = [];
  const sortedGroups = Array.from(groups.values()).sort(
    (a, b) => a.hourEpochMs - b.hourEpochMs,
  );
  for (const g of sortedGroups) {
    const agg =
      mode === 'scalar'
        ? computeMinAvgMax(g.scalars, decimals)
        : mergeMinAvgMax(g.ranges, decimals);
    if (!agg) continue;
    points.push({
      epochMs: g.hourEpochMs,
      timestamp: new Date(g.hourEpochMs).toISOString(),
      label: `${String(g.hourAr).padStart(2, '0')}:00 ART`,
      min: agg.min,
      avg: agg.avg,
      max: agg.max,
      count: agg.count,
    });
  }
  return points;
}

function dailyBuckets(
  dailyList: RecordedDailyStats[],
  extractor: (d: RecordedDailyStats) => StatsMinAvgMax | null,
): StatsBucketPoint[] {
  const points: StatsBucketPoint[] = [];
  for (const d of dailyList) {
    const stat = extractor(d);
    if (!stat) continue;
    const [, mm, dd] = d.dateAr.split('-');
    points.push({
      epochMs: d.epochMs,
      timestamp: new Date(d.epochMs).toISOString(),
      label: dd && mm ? `${dd}/${mm}` : d.dateAr,
      min: stat.min,
      avg: stat.avg,
      max: stat.max,
      count: stat.count,
      isPartial: d.isPartialDay,
    });
  }
  return points;
}

const MIN_FORECAST_HOURS = 6;
const MIN_FORECAST_DAYS = 2;

export function buildReturnForecast24h(params: {
  hourly24h: StatsBucketPoint[];
  daily30d: StatsBucketPoint[];
  nowMs?: number;
}): ReturnForecast24h {
  const nowMs = params.nowMs ?? Date.now();
  const { hourly24h, daily30d } = params;
  const currentHours = hourly24h.length;
  const daysUsed = daily30d.length;
  const samplesUsed = hourly24h.reduce((s, p) => s + p.count, 0);

  if (currentHours < MIN_FORECAST_HOURS && daysUsed < MIN_FORECAST_DAYS) {
    return {
      hasEnoughData: false,
      confidence: 'low',
      samplesUsed,
      daysUsed,
      currentHours,
      requiredHours: MIN_FORECAST_HOURS,
      expectedMinPct: null,
      expectedAvgPct: null,
      expectedMaxPct: null,
      points: [],
    };
  }

  // Nivel promedio reciente (ponderación exponencial sobre las horas reales recientes)
  let recentAvg: number | null = null;
  if (hourly24h.length > 0) {
    let wSum = 0;
    let wVal = 0;
    const n = hourly24h.length;
    for (let i = 0; i < n; i++) {
      const w = Math.pow(0.82, n - 1 - i);
      wSum += w;
      wVal += w * hourly24h[i].avg;
    }
    recentAvg = wVal / wSum;
  }

  const dailyAvg =
    daily30d.length > 0
      ? daily30d.reduce((s, d) => s + d.avg, 0) / daily30d.length
      : null;

  const anchorAvg =
    recentAvg !== null && dailyAvg !== null
      ? recentAvg * 0.65 + dailyAvg * 0.35
      : (recentAvg ?? dailyAvg ?? 0);

  // Tendencia lineal amortiguada en últimas 24 h
  let slopePerHour = 0;
  if (hourly24h.length >= 3) {
    const t0 = hourly24h[0].epochMs;
    const xs = hourly24h.map((p) => (p.epochMs - t0) / 3_600_000);
    const ys = hourly24h.map((p) => p.avg);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0;
    let den = 0;
    for (let i = 0; i < xs.length; i++) {
      num += (xs[i] - mx) * (ys[i] - my);
      den += (xs[i] - mx) * (xs[i] - mx);
    }
    if (den > 0.25) {
      slopePerHour = Math.max(-0.06, Math.min(0.06, num / den));
    }
  }

  // Amplitud histórica real (mitad del rango min..max observado + volatilidad entre períodos)
  const spreads = [
    ...hourly24h.map((p) => (p.max - p.min) / 2),
    ...daily30d.map((d) => (d.max - d.min) / 2),
  ];
  const avgHalfSpread =
    spreads.length > 0
      ? spreads.reduce((a, b) => a + b, 0) / spreads.length
      : 0;

  const seriesAvgs = [
    ...hourly24h.map((p) => p.avg),
    ...daily30d.map((d) => d.avg),
  ];
  const meanOfAvgs = seriesAvgs.reduce((a, b) => a + b, 0) / seriesAvgs.length;
  const stdAvgs =
    seriesAvgs.length > 1
      ? Math.sqrt(
          seriesAvgs.reduce((acc, v) => acc + (v - meanOfAvgs) ** 2, 0) /
            (seriesAvgs.length - 1),
        )
      : 0;
  const baseBand = Math.max(0.02, avgHalfSpread, stdAvgs);

  // Ajuste por hora del día ART observada (si hay varias horas)
  const hourBias = new Map<number, number>();
  if (hourly24h.length >= 2) {
    const overallMean =
      hourly24h.reduce((s, p) => s + p.avg, 0) / hourly24h.length;
    for (const p of hourly24h) {
      const h = getBuenosAiresHour(p.epochMs);
      const rawBias = p.avg - overallMean;
      hourBias.set(h, Math.max(-0.4, Math.min(0.4, rawBias * 0.45)));
    }
  }

  const baseHourMs = Math.ceil(nowMs / 3_600_000) * 3_600_000;
  const points: StatsBucketPoint[] = [];

  for (let i = 1; i <= 12; i++) {
    const offsetHours = i * 2;
    const epochMs = baseHourMs + offsetHours * 3_600_000;
    const hourAr = getBuenosAiresHour(epochMs);
    const dampedSlope =
      slopePerHour * offsetHours * Math.exp(-offsetHours / 18);
    const seasonal = hourBias.get(hourAr) ?? 0;

    const avg = Number((anchorAvg + dampedSlope + seasonal).toFixed(3));
    const halfBand = baseBand * (0.9 + 0.015 * offsetHours);
    const min = Number((avg - halfBand).toFixed(3));
    const max = Number((avg + halfBand).toFixed(3));

    points.push({
      epochMs,
      timestamp: new Date(epochMs).toISOString(),
      label: `+${offsetHours}h (${String(hourAr).padStart(2, '0')}:00)`,
      min,
      avg,
      max,
      count: hourly24h.length + daily30d.length,
    });
  }

  const confidence: ReturnForecast24h['confidence'] =
    daysUsed >= 7
      ? 'high'
      : samplesUsed >= 8 || daysUsed >= 2
        ? 'medium'
        : 'low';

  return {
    hasEnoughData: true,
    confidence,
    samplesUsed,
    daysUsed,
    currentHours,
    requiredHours: MIN_FORECAST_HOURS,
    expectedMinPct: Number(Math.min(...points.map((p) => p.min)).toFixed(3)),
    expectedAvgPct: Number(
      (points.reduce((s, p) => s + p.avg, 0) / points.length).toFixed(3),
    ),
    expectedMaxPct: Number(Math.max(...points.map((p) => p.max)).toFixed(3)),
    points,
  };
}

export function buildMarketStatisticsSnapshot(params: {
  live: StatsLiveState;
  daily: RecordedDailyStats[];
  nowMs?: number;
  storageMode: 'kv' | 'memory';
}): MarketStatisticsSnapshot {
  const nowMs = params.nowMs ?? Date.now();
  const intradaySorted = [...params.live.intraday]
    .filter((s) => s.epochMs >= nowMs - MAX_INTRADAY_AGE_MS)
    .sort((a, b) => a.epochMs - b.epochMs);

  let effectiveDaily = [...params.daily].sort((a, b) =>
    a.dateAr.localeCompare(b.dateAr),
  );
  if (params.live.dayBufferDateAr && params.live.dayBuffer.length > 0) {
    const partial = consolidateDailyStats(
      params.live.dayBufferDateAr,
      params.live.dayBuffer,
      true,
    );
    effectiveDaily = effectiveDaily.filter((d) => d.dateAr !== partial.dateAr);
    effectiveDaily.push(partial);
    effectiveDaily.sort((a, b) => a.dateAr.localeCompare(b.dateAr));
  }
  effectiveDaily = effectiveDaily.slice(-MAX_DAILY_DAYS);

  const retHourlyNoP2p = aggregateHourlyBuckets(
    intradaySorted,
    'scalar',
    (s) => s.returnNoP2pPct,
    undefined,
    3,
  );
  const retHourlyWithP2p = aggregateHourlyBuckets(
    intradaySorted,
    'scalar',
    (s) => s.returnWithP2pPct,
    undefined,
    3,
  );

  const retDailyNoP2p = dailyBuckets(effectiveDaily, (d) => d.returnNoP2p);
  const retDailyWithP2p = dailyBuckets(effectiveDaily, (d) => d.returnWithP2p);

  const forecastNoP2p = buildReturnForecast24h({
    hourly24h: retHourlyNoP2p,
    daily30d: retDailyNoP2p,
    nowMs,
  });
  const forecastWithP2p = buildReturnForecast24h({
    hourly24h: retHourlyWithP2p,
    daily30d: retDailyWithP2p,
    nowMs,
  });

  const usdHourly = aggregateHourlyBuckets(
    intradaySorted,
    'range',
    undefined,
    (s) => s.usdOficialAsk,
    2,
  );
  const usdDaily = dailyBuckets(effectiveDaily, (d) => d.usdOficialAsk);

  const usdtUsdHourlyNoP2p = aggregateHourlyBuckets(
    intradaySorted,
    'range',
    undefined,
    (s) => s.usdtUsdAskNoP2p,
    4,
  );
  const usdtUsdDailyNoP2p = dailyBuckets(
    effectiveDaily,
    (d) => d.usdtUsdAskNoP2p,
  );
  const usdtUsdHourlyWithP2p = aggregateHourlyBuckets(
    intradaySorted,
    'range',
    undefined,
    (s) => s.usdtUsdAskWithP2p,
    4,
  );
  const usdtUsdDailyWithP2p = dailyBuckets(
    effectiveDaily,
    (d) => d.usdtUsdAskWithP2p,
  );

  const usdtArsHourlyNoP2p = aggregateHourlyBuckets(
    intradaySorted,
    'range',
    undefined,
    (s) => s.usdtArsBidNoP2p,
    2,
  );
  const usdtArsDailyNoP2p = dailyBuckets(
    effectiveDaily,
    (d) => d.usdtArsBidNoP2p,
  );
  const usdtArsHourlyWithP2p = aggregateHourlyBuckets(
    intradaySorted,
    'range',
    undefined,
    (s) => s.usdtArsBidWithP2p,
    2,
  );
  const usdtArsDailyWithP2p = dailyBuckets(
    effectiveDaily,
    (d) => d.usdtArsBidWithP2p,
  );

  // Series USDC
  const usdcRetHourlyNoP2p = aggregateHourlyBuckets(
    intradaySorted,
    'scalar',
    (s) => s.usdcReturnNoP2pPct ?? null,
    undefined,
    3,
  );
  const usdcRetHourlyWithP2p = aggregateHourlyBuckets(
    intradaySorted,
    'scalar',
    (s) => s.usdcReturnWithP2pPct ?? null,
    undefined,
    3,
  );
  const usdcRetDailyNoP2p = dailyBuckets(
    effectiveDaily,
    (d) => d.usdcReturnNoP2p ?? null,
  );
  const usdcRetDailyWithP2p = dailyBuckets(
    effectiveDaily,
    (d) => d.usdcReturnWithP2p ?? null,
  );
  const usdcForecastNoP2p = buildReturnForecast24h({
    hourly24h: usdcRetHourlyNoP2p,
    daily30d: usdcRetDailyNoP2p,
    nowMs,
  });
  const usdcForecastWithP2p = buildReturnForecast24h({
    hourly24h: usdcRetHourlyWithP2p,
    daily30d: usdcRetDailyWithP2p,
    nowMs,
  });

  const usdcUsdHourlyNoP2p = aggregateHourlyBuckets(
    intradaySorted,
    'range',
    undefined,
    (s) => s.usdcUsdAskNoP2p ?? null,
    4,
  );
  const usdcUsdDailyNoP2p = dailyBuckets(
    effectiveDaily,
    (d) => d.usdcUsdAskNoP2p ?? null,
  );
  const usdcUsdHourlyWithP2p = aggregateHourlyBuckets(
    intradaySorted,
    'range',
    undefined,
    (s) => s.usdcUsdAskWithP2p ?? null,
    4,
  );
  const usdcUsdDailyWithP2p = dailyBuckets(
    effectiveDaily,
    (d) => d.usdcUsdAskWithP2p ?? null,
  );
  const usdcArsHourlyNoP2p = aggregateHourlyBuckets(
    intradaySorted,
    'range',
    undefined,
    (s) => s.usdcArsBidNoP2p ?? null,
    2,
  );
  const usdcArsDailyNoP2p = dailyBuckets(
    effectiveDaily,
    (d) => d.usdcArsBidNoP2p ?? null,
  );
  const usdcArsHourlyWithP2p = aggregateHourlyBuckets(
    intradaySorted,
    'range',
    undefined,
    (s) => s.usdcArsBidWithP2p ?? null,
    2,
  );
  const usdcArsDailyWithP2p = dailyBuckets(
    effectiveDaily,
    (d) => d.usdcArsBidWithP2p ?? null,
  );

  const lastSampleMs =
    intradaySorted.length > 0
      ? intradaySorted[intradaySorted.length - 1].epochMs
      : null;

  return {
    fetchedAt: new Date(nowMs).toISOString(),
    collectionStatus: {
      samples24hCount: intradaySorted.length,
      hours24hCount: Math.max(
        retHourlyNoP2p.length,
        retHourlyWithP2p.length,
        usdHourly.length,
      ),
      completedDaysCount: params.daily.length,
      totalDaysCount: effectiveDaily.length,
      targetDays: 30,
      lastSampleAt:
        lastSampleMs !== null ? new Date(lastSampleMs).toISOString() : null,
      storageMode: params.storageMode,
    },
    returns: {
      noP2p: {
        hourly24h: retHourlyNoP2p,
        daily30d: retDailyNoP2p,
        forecast24h: forecastNoP2p,
      },
      withP2p: {
        hourly24h: retHourlyWithP2p,
        daily30d: retDailyWithP2p,
        forecast24h: forecastWithP2p,
      },
    },
    usdcReturns: {
      noP2p: {
        hourly24h: usdcRetHourlyNoP2p,
        daily30d: usdcRetDailyNoP2p,
        forecast24h: usdcForecastNoP2p,
      },
      withP2p: {
        hourly24h: usdcRetHourlyWithP2p,
        daily30d: usdcRetDailyWithP2p,
        forecast24h: usdcForecastWithP2p,
      },
    },
    prices: {
      usdOficial: {
        hourly24h: usdHourly,
        daily30d: usdDaily,
      },
      usdtUsd: {
        noP2p: {
          hourly24h: usdtUsdHourlyNoP2p,
          daily30d: usdtUsdDailyNoP2p,
        },
        withP2p: {
          hourly24h: usdtUsdHourlyWithP2p,
          daily30d: usdtUsdDailyWithP2p,
        },
      },
      usdtArs: {
        noP2p: {
          hourly24h: usdtArsHourlyNoP2p,
          daily30d: usdtArsDailyNoP2p,
        },
        withP2p: {
          hourly24h: usdtArsHourlyWithP2p,
          daily30d: usdtArsDailyWithP2p,
        },
      },
      usdcUsd: {
        noP2p: {
          hourly24h: usdcUsdHourlyNoP2p,
          daily30d: usdcUsdDailyNoP2p,
        },
        withP2p: {
          hourly24h: usdcUsdHourlyWithP2p,
          daily30d: usdcUsdDailyWithP2p,
        },
      },
      usdcArs: {
        noP2p: {
          hourly24h: usdcArsHourlyNoP2p,
          daily30d: usdcArsDailyNoP2p,
        },
        withP2p: {
          hourly24h: usdcArsHourlyWithP2p,
          daily30d: usdcArsDailyWithP2p,
        },
      },
    },
  };
}
