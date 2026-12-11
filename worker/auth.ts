import type { WorkerEnv } from './env';

export const DEFAULT_SESSION_TTL_SECONDS = 28_800; // 8 horas
export const MIN_SESSION_SECRET_LENGTH = 16;

const HTTPS_COOKIE_NAME = '__Host-finanzas_session';
const HTTP_COOKIE_NAME = 'finanzas_session';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface SessionPayload {
  sub: 'finanzas';
  iat: number;
  exp: number;
  jti: string;
  v: 1;
}

export type SessionVerification =
  { valid: true; expiresAt: number } | { valid: false };

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padded = value + '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return toBase64Url(bytes) === value ? bytes : null;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

async function hmacSha256(secret: string, data: string): Promise<Uint8Array> {
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return new Uint8Array(signature);
}

export function isAuthConfigured(
  env: Pick<WorkerEnv, 'FINANZAS_PASSWORD' | 'FINANZAS_SESSION_SECRET'>,
): boolean {
  return (
    typeof env.FINANZAS_PASSWORD === 'string' &&
    env.FINANZAS_PASSWORD.length > 0 &&
    typeof env.FINANZAS_SESSION_SECRET === 'string' &&
    env.FINANZAS_SESSION_SECRET.length >= MIN_SESSION_SECRET_LENGTH
  );
}

export function getSessionTtlSeconds(
  env: Pick<WorkerEnv, 'FINANZAS_SESSION_TTL_SECONDS'>,
): number {
  const raw = env.FINANZAS_SESSION_TTL_SECONDS;
  if (!raw) return DEFAULT_SESSION_TTL_SECONDS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 300 || parsed > 604_800) {
    return DEFAULT_SESSION_TTL_SECONDS;
  }
  return Math.floor(parsed);
}

export async function verifyPassword(
  candidate: string,
  env: Pick<WorkerEnv, 'FINANZAS_PASSWORD' | 'FINANZAS_SESSION_SECRET'>,
): Promise<boolean> {
  if (!isAuthConfigured(env) || typeof candidate !== 'string' || !candidate) {
    return false;
  }
  const secret = env.FINANZAS_SESSION_SECRET!;
  const expected = env.FINANZAS_PASSWORD!;
  const [candidateDigest, expectedDigest] = await Promise.all([
    hmacSha256(secret, `pwd:${candidate}`),
    hmacSha256(secret, `pwd:${expected}`),
  ]);
  return constantTimeEqual(candidateDigest, expectedDigest);
}

export async function createSessionToken(
  env: Pick<
    WorkerEnv,
    'FINANZAS_SESSION_SECRET' | 'FINANZAS_SESSION_TTL_SECONDS'
  >,
  nowMs = Date.now(),
): Promise<{ token: string; expiresAt: number; ttlSeconds: number }> {
  if (
    !env.FINANZAS_SESSION_SECRET ||
    env.FINANZAS_SESSION_SECRET.length < MIN_SESSION_SECRET_LENGTH
  ) {
    throw new Error('FINANZAS_SESSION_SECRET no configurado');
  }
  const ttlSeconds = getSessionTtlSeconds(env);
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + ttlSeconds;
  const jtiBytes = new Uint8Array(16);
  crypto.getRandomValues(jtiBytes);

  const payload: SessionPayload = {
    sub: 'finanzas',
    iat,
    exp,
    jti: toBase64Url(jtiBytes),
    v: 1,
  };

  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await hmacSha256(env.FINANZAS_SESSION_SECRET, payloadB64);
  const sigB64 = toBase64Url(signature);

  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt: exp * 1000,
    ttlSeconds,
  };
}

export async function verifySessionToken(
  token: string | null | undefined,
  env: Pick<WorkerEnv, 'FINANZAS_PASSWORD' | 'FINANZAS_SESSION_SECRET'>,
  nowMs = Date.now(),
): Promise<SessionVerification> {
  if (!token || !isAuthConfigured(env)) {
    return { valid: false };
  }
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };

  const [payloadB64, sigB64] = parts;
  const providedSig = fromBase64Url(sigB64);
  const payloadBytes = fromBase64Url(payloadB64);
  if (!providedSig || !payloadBytes) return { valid: false };

  const expectedSig = await hmacSha256(
    env.FINANZAS_SESSION_SECRET!,
    payloadB64,
  );
  if (!constantTimeEqual(providedSig, expectedSig)) {
    return { valid: false };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decoder.decode(payloadBytes));
  } catch {
    return { valid: false };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { valid: false };
  }
  const payload = parsed as Partial<SessionPayload>;
  const nowSec = Math.floor(nowMs / 1000);

  if (
    payload.v !== 1 ||
    payload.sub !== 'finanzas' ||
    typeof payload.iat !== 'number' ||
    typeof payload.exp !== 'number' ||
    typeof payload.jti !== 'string' ||
    payload.exp <= nowSec ||
    payload.iat > nowSec + 60
  ) {
    return { valid: false };
  }

  return {
    valid: true,
    expiresAt: payload.exp * 1000,
  };
}

export function isHttpsRequest(request: Request): boolean {
  try {
    const url = new URL(request.url);
    if (url.protocol === 'https:') return true;
    const proto = request.headers.get('x-forwarded-proto');
    return proto?.toLowerCase() === 'https';
  } catch {
    return false;
  }
}

export function getCookieName(isHttps: boolean): string {
  return isHttps ? HTTPS_COOKIE_NAME : HTTP_COOKIE_NAME;
}

export function buildSessionCookie(
  token: string,
  isHttps: boolean,
  maxAgeSeconds: number,
): string {
  const name = getCookieName(isHttps);
  const parts = [
    `${name}=${token}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
    'HttpOnly',
    'SameSite=Strict',
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookie(isHttps: boolean): string {
  const name = getCookieName(isHttps);
  const parts = [
    `${name}=`,
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'HttpOnly',
    'SameSite=Strict',
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function readSessionCookie(request: Request): string | null {
  const cookieHeader = request.headers.get('cookie');
  if (!cookieHeader) return null;

  const isHttps = isHttpsRequest(request);
  const preferred = getCookieName(isHttps);
  const pairs = cookieHeader.split(';');
  const map = new Map<string, string>();

  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    const key = pair.slice(0, eq).trim();
    const val = pair.slice(eq + 1).trim();
    if (key) map.set(key, val);
  }

  return map.get(preferred) ?? map.get(HTTP_COOKIE_NAME) ?? null;
}

export function isSameOriginRequest(request: Request): boolean {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite && secFetchSite.toLowerCase() === 'cross-site') {
    return false;
  }

  const origin = request.headers.get('origin');
  if (!origin) return true;

  try {
    const reqOrigin = new URL(request.url).origin;
    return origin === reqOrigin;
  } catch {
    return false;
  }
}
