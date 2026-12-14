export interface AssetFetcher {
  fetch(input: Request | string | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export interface WorkerScheduledEvent {
  cron: string;
  scheduledTime: number;
}

export interface KVNamespaceLike {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface WorkerEnv {
  ASSETS: AssetFetcher;
  FINANZAS_HISTORY?: KVNamespaceLike;
  FINANZAS_PASSWORD?: string;
  FINANZAS_SESSION_SECRET?: string;
  FINANZAS_SESSION_TTL_SECONDS?: string;
  FINANZAS_READ_ONLY?: string;
  PUBLIC_SITE_URL?: string;
}

export interface WorkerHandler {
  fetch(
    request: Request,
    env: WorkerEnv,
    ctx: WorkerExecutionContext,
  ): Promise<Response>;
  scheduled?(
    event: WorkerScheduledEvent,
    env: WorkerEnv,
    ctx: WorkerExecutionContext,
  ): Promise<void>;
}

export function getDefaultCache(): Cache | null {
  const cachesObj = globalThis.caches as unknown as
    { default?: Cache } | undefined;
  return cachesObj?.default ?? null;
}
