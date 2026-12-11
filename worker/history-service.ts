import {
  appendStatsSampleAndRollup,
  buildMarketStatisticsSnapshot,
  buildStatsSampleFromMarket,
  type StatsLiveState,
} from '../src/lib/finanzas/history';
import type {
  MarketSnapshot,
  MarketStatisticsSnapshot,
  RecordedDailyStats,
} from '../src/lib/finanzas/types';
import type { WorkerEnv } from './env';
import { getMarketSnapshot } from './market-service';

const KV_LIVE_KEY = 'stats:live:v2';
const KV_DAILY_KEY = 'stats:daily:v2';
const SAMPLE_STALE_INTERVAL_MS = 14 * 60 * 1000;
const MANUAL_RECORD_COOLDOWN_MS = 60 * 1000;

let memoryLiveState: StatsLiveState = {
  intraday: [],
  dayBufferDateAr: null,
  dayBuffer: [],
  updatedAtMs: 0,
};
let memoryDailyState: RecordedDailyStats[] = [];

async function loadStoredStatsState(env: WorkerEnv): Promise<{
  live: StatsLiveState;
  daily: RecordedDailyStats[];
  storageMode: 'kv' | 'memory';
}> {
  const kv = env.FINANZAS_HISTORY;
  if (!kv) {
    return {
      live: memoryLiveState,
      daily: memoryDailyState,
      storageMode: 'memory',
    };
  }

  try {
    const [rawLive, rawDaily] = await Promise.all([
      kv.get(KV_LIVE_KEY, 'json'),
      kv.get(KV_DAILY_KEY, 'json'),
    ]);

    const live: StatsLiveState =
      rawLive &&
      typeof rawLive === 'object' &&
      Array.isArray((rawLive as StatsLiveState).intraday)
        ? {
            intraday: (rawLive as StatsLiveState).intraday,
            dayBufferDateAr:
              typeof (rawLive as StatsLiveState).dayBufferDateAr === 'string'
                ? (rawLive as StatsLiveState).dayBufferDateAr
                : null,
            dayBuffer: Array.isArray((rawLive as StatsLiveState).dayBuffer)
              ? (rawLive as StatsLiveState).dayBuffer
              : [],
            updatedAtMs: Number((rawLive as StatsLiveState).updatedAtMs) || 0,
          }
        : {
            intraday: [],
            dayBufferDateAr: null,
            dayBuffer: [],
            updatedAtMs: 0,
          };

    const daily: RecordedDailyStats[] = Array.isArray(rawDaily)
      ? (rawDaily as RecordedDailyStats[])
      : [];

    memoryLiveState = live;
    memoryDailyState = daily;
    return { live, daily, storageMode: 'kv' };
  } catch {
    return {
      live: memoryLiveState,
      daily: memoryDailyState,
      storageMode: 'memory',
    };
  }
}

async function saveStoredStatsState(
  env: WorkerEnv,
  live: StatsLiveState,
  daily: RecordedDailyStats[],
  saveDaily: boolean,
): Promise<void> {
  memoryLiveState = live;
  memoryDailyState = daily;

  const kv = env.FINANZAS_HISTORY;
  if (!kv) return;

  await kv.put(KV_LIVE_KEY, JSON.stringify(live));
  if (saveDaily) {
    await kv.put(KV_DAILY_KEY, JSON.stringify(daily));
  }
}

export async function recordMarketHistorySample(
  env: WorkerEnv,
  options: {
    nowMs?: number;
    snapshot?: MarketSnapshot;
    skipIfFresh?: boolean;
  } = {},
): Promise<{
  live: StatsLiveState;
  daily: RecordedDailyStats[];
  storageMode: 'kv' | 'memory';
}> {
  const nowMs = options.nowMs ?? Date.now();
  const stored = await loadStoredStatsState(env);

  if (options.skipIfFresh && stored.live.intraday.length > 0) {
    const latestEpochMs =
      stored.live.intraday[stored.live.intraday.length - 1].epochMs;
    if (nowMs - latestEpochMs < SAMPLE_STALE_INTERVAL_MS) {
      return stored;
    }
  }

  const snapshot =
    options.snapshot ??
    (await getMarketSnapshot({
      capitalArs: 1_000_000,
      forceRefresh: true,
      nowMs,
    }));

  const sample = buildStatsSampleFromMarket(snapshot, nowMs);
  const rolled = appendStatsSampleAndRollup({
    live: stored.live,
    daily: stored.daily,
    sample,
  });

  await saveStoredStatsState(
    env,
    rolled.live,
    rolled.daily,
    rolled.rolledOverDaily || stored.daily.length === 0,
  );

  return {
    live: rolled.live,
    daily: rolled.daily,
    storageMode: stored.storageMode,
  };
}

export async function getHistoricalSnapshot(
  options: {
    forceRefresh?: boolean;
    recordIfNeeded?: boolean;
    nowMs?: number;
    env?: WorkerEnv;
  } = {},
): Promise<MarketStatisticsSnapshot> {
  const nowMs = options.nowMs ?? Date.now();
  const forceRefresh = Boolean(options.forceRefresh);
  const env = options.env ?? ({} as WorkerEnv);

  let state = await loadStoredStatsState(env);
  const latestSampleMs =
    state.live.intraday.length > 0
      ? state.live.intraday[state.live.intraday.length - 1].epochMs
      : 0;
  const isStale = nowMs - latestSampleMs >= SAMPLE_STALE_INTERVAL_MS;
  const canManualRecord =
    forceRefresh && nowMs - latestSampleMs >= MANUAL_RECORD_COOLDOWN_MS;

  if (
    options.recordIfNeeded !== false &&
    (state.live.intraday.length === 0 || isStale || canManualRecord)
  ) {
    try {
      state = await recordMarketHistorySample(env, { nowMs });
    } catch {
      /* Si falla algún upstream momentáneamente, devolvemos lo ya guardado sin perder datos. */
    }
  }

  return buildMarketStatisticsSnapshot({
    live: state.live,
    daily: state.daily,
    nowMs,
    storageMode: state.storageMode,
  });
}
