import { getDefaultCache } from './env';

export const MAX_LOGIN_ATTEMPTS_PER_IP = 5;
export const MAX_LOGIN_ATTEMPTS_GLOBAL = 20;
export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

interface AttemptRecord {
  timestamps: number[];
}

const memoryStore = new Map<string, AttemptRecord>();

function pruneTimestamps(timestamps: number[], nowMs: number): number[] {
  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  return timestamps.filter((ts) => ts > cutoff && ts <= nowMs + 60_000);
}

async function cacheUrlForKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(key),
  );
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `https://rate-limit.internal/finanzas-login/${hex}`;
}

async function readRecord(key: string, nowMs: number): Promise<number[]> {
  const local = memoryStore.get(key);
  let timestamps = local ? pruneTimestamps(local.timestamps, nowMs) : [];

  const cache = getDefaultCache();
  if (cache) {
    try {
      const cacheKey = await cacheUrlForKey(key);
      const cached = await cache.match(cacheKey);
      if (cached) {
        const body = (await cached.json()) as { timestamps?: unknown };
        if (Array.isArray(body.timestamps)) {
          const remote = pruneTimestamps(
            body.timestamps.filter((v): v is number => typeof v === 'number'),
            nowMs,
          );
          if (remote.length > timestamps.length) {
            timestamps = remote;
          }
        }
      }
    } catch {
      /* Cache API es opcional en entornos locales/tests. */
    }
  }

  if (timestamps.length > 0) {
    memoryStore.set(key, { timestamps });
  } else {
    memoryStore.delete(key);
  }
  return timestamps;
}

async function writeRecord(
  key: string,
  timestamps: number[],
  nowMs: number,
): Promise<void> {
  const pruned = pruneTimestamps(timestamps, nowMs);
  if (pruned.length === 0) {
    memoryStore.delete(key);
  } else {
    memoryStore.set(key, { timestamps: pruned });
  }

  const cache = getDefaultCache();
  if (cache) {
    try {
      const cacheKey = await cacheUrlForKey(key);
      if (pruned.length === 0) {
        await cache.delete(cacheKey);
      } else {
        const ttl = Math.max(60, Math.ceil(RATE_LIMIT_WINDOW_MS / 1000));
        await cache.put(
          cacheKey,
          new Response(JSON.stringify({ timestamps: pruned }), {
            headers: {
              'content-type': 'application/json',
              'cache-control': `max-age=${ttl}`,
            },
          }),
        );
      }
    } catch {
      /* Ignorar fallos no críticos de Cache API. */
    }
  }
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp?.trim()) return cfIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded?.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return 'local-client';
}

export interface RateLimitStatus {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function evaluateStatus(
  ipTimestamps: number[],
  globalTimestamps: number[],
  nowMs: number,
): RateLimitStatus {
  const ipRemaining = Math.max(
    0,
    MAX_LOGIN_ATTEMPTS_PER_IP - ipTimestamps.length,
  );
  const globalRemaining = Math.max(
    0,
    MAX_LOGIN_ATTEMPTS_GLOBAL - globalTimestamps.length,
  );
  const remaining = Math.min(ipRemaining, globalRemaining);

  if (
    ipTimestamps.length >= MAX_LOGIN_ATTEMPTS_PER_IP ||
    globalTimestamps.length >= MAX_LOGIN_ATTEMPTS_GLOBAL
  ) {
    const oldestIp = ipTimestamps[0] ?? nowMs;
    const oldestGlobal = globalTimestamps[0] ?? nowMs;
    const unblockAt =
      ipTimestamps.length >= MAX_LOGIN_ATTEMPTS_PER_IP
        ? oldestIp + RATE_LIMIT_WINDOW_MS
        : oldestGlobal + RATE_LIMIT_WINDOW_MS;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((unblockAt - nowMs) / 1000),
    );
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  return { allowed: true, remaining, retryAfterSeconds: 0 };
}

export async function checkLoginRateLimit(
  ip: string,
  nowMs = Date.now(),
): Promise<RateLimitStatus> {
  const [ipTimestamps, globalTimestamps] = await Promise.all([
    readRecord(`ip:${ip}`, nowMs),
    readRecord('global', nowMs),
  ]);
  return evaluateStatus(ipTimestamps, globalTimestamps, nowMs);
}

export async function recordFailedLogin(
  ip: string,
  nowMs = Date.now(),
): Promise<RateLimitStatus> {
  const [ipTimestamps, globalTimestamps] = await Promise.all([
    readRecord(`ip:${ip}`, nowMs),
    readRecord('global', nowMs),
  ]);
  const nextIp = [...ipTimestamps, nowMs];
  const nextGlobal = [...globalTimestamps, nowMs];
  await Promise.all([
    writeRecord(`ip:${ip}`, nextIp, nowMs),
    writeRecord('global', nextGlobal, nowMs),
  ]);
  return evaluateStatus(nextIp, nextGlobal, nowMs);
}

export async function clearLoginFailures(ip: string): Promise<void> {
  await writeRecord(`ip:${ip}`, [], Date.now());
}

export function resetRateLimitStoreForTests(): void {
  memoryStore.clear();
}
