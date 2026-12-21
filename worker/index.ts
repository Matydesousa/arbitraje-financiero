import {
  dashboardPath,
  loginPath,
  sectionSearch,
  sessionRequiredPath,
} from '../src/lib/routes';
import {
  addAlertSubscriber,
  deleteAlertSubscriber,
  dispatchWhatsappAlertsForSnapshot,
  getWhatsappAlertsPayload,
  listGreenApiGroups,
  sendTestAlertToSubscriber,
  updateAlertSubscriber,
} from './alerts-service';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionToken,
  isAuthConfigured,
  isHttpsRequest,
  isSameOriginRequest,
  readSessionCookie,
  verifyPassword,
  verifySessionToken,
} from './auth';
import { getEntitiesCatalog } from './entities-service';
import type { WorkerEnv, WorkerHandler, WorkerScheduledEvent } from './env';
import {
  getHistoricalSnapshot,
  recordMarketHistorySample,
} from './history-service';
import { getMarketSnapshot } from './market-service';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  getClientIp,
  recordFailedLogin,
} from './rate-limit';

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, private',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex, nofollow',
      ...extraHeaders,
    },
  });
}

function withPrivatePageHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('cache-control', 'no-store, private');
  headers.set('x-robots-tag', 'noindex, nofollow');
  headers.set('x-frame-options', 'DENY');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'same-origin');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function privateRedirect(path: string, url: URL): Response {
  return withPrivatePageHeaders(
    new Response(null, {
      status: 302,
      headers: { Location: new URL(path, url).toString() },
    }),
  );
}

async function authenticateRequest(request: Request, env: WorkerEnv) {
  const token = readSessionCookie(request);
  return verifySessionToken(token, env);
}

const handler: WorkerHandler = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const readOnly = env.FINANZAS_READ_ONLY === 'true';

    if (pathname === '/api/auth/session') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Método no permitido' }, 405, {
          Allow: 'GET',
        });
      }
      const configured = isAuthConfigured(env);
      const session = configured
        ? await authenticateRequest(request, env)
        : { valid: false as const };
      return jsonResponse({
        authenticated: session.valid,
        expiresAt: session.valid ? session.expiresAt : null,
        configured,
      });
    }

    if (pathname === '/api/auth/login') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Método no permitido' }, 405, {
          Allow: 'POST',
        });
      }
      if (!isSameOriginRequest(request)) {
        return jsonResponse({ error: 'Origen no permitido' }, 403);
      }
      if (!isAuthConfigured(env)) {
        return jsonResponse(
          {
            error:
              'La autenticación del módulo privado aún no está configurada en Cloudflare Secrets.',
          },
          503,
        );
      }

      const ip = getClientIp(request);
      const limit = await checkLoginRateLimit(ip);
      if (!limit.allowed) {
        return jsonResponse(
          {
            error: `Demasiados intentos fallidos. Volvé a intentar en ${Math.ceil(limit.retryAfterSeconds / 60)} min.`,
            retryAfterSeconds: limit.retryAfterSeconds,
          },
          429,
          { 'Retry-After': String(limit.retryAfterSeconds) },
        );
      }

      let password = '';
      try {
        const body = (await request.json()) as { password?: unknown };
        if (typeof body?.password === 'string') {
          password = body.password;
        }
      } catch {
        return jsonResponse({ error: 'Solicitud inválida' }, 400);
      }

      const valid = await verifyPassword(password, env);
      if (!valid) {
        const nextLimit = await recordFailedLogin(ip);
        if (!nextLimit.allowed) {
          return jsonResponse(
            {
              error: `Contraseña incorrecta. Acceso bloqueado temporalmente por ${Math.ceil(nextLimit.retryAfterSeconds / 60)} min.`,
              retryAfterSeconds: nextLimit.retryAfterSeconds,
            },
            429,
            { 'Retry-After': String(nextLimit.retryAfterSeconds) },
          );
        }
        return jsonResponse(
          {
            error: `Contraseña incorrecta. Intentos restantes: ${nextLimit.remaining}.`,
            remainingAttempts: nextLimit.remaining,
          },
          401,
        );
      }

      await clearLoginFailures(ip);
      const { token, expiresAt, ttlSeconds } = await createSessionToken(env);
      const isHttps = isHttpsRequest(request);

      return jsonResponse(
        {
          authenticated: true,
          expiresAt,
        },
        200,
        {
          'Set-Cookie': buildSessionCookie(token, isHttps, ttlSeconds),
        },
      );
    }

    if (pathname === '/api/auth/logout') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Método no permitido' }, 405, {
          Allow: 'POST',
        });
      }
      if (!isSameOriginRequest(request)) {
        return jsonResponse({ error: 'Origen no permitido' }, 403);
      }
      const isHttps = isHttpsRequest(request);
      return jsonResponse({ authenticated: false }, 200, {
        'Set-Cookie': buildClearSessionCookie(isHttps),
      });
    }

    if (pathname === '/api/finanzas/snapshot') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Método no permitido' }, 405, {
          Allow: 'GET',
        });
      }
      const session = await authenticateRequest(request, env);
      if (!session.valid) {
        return jsonResponse({ error: 'No autorizado' }, 401);
      }

      const rawCapital = Number(url.searchParams.get('capital'));
      const capitalArs =
        Number.isFinite(rawCapital) && rawCapital > 0
          ? Math.min(500_000_000, Math.max(1000, rawCapital))
          : 1_000_000;
      const forceRefresh = url.searchParams.get('refresh') === '1';

      const snapshot = await getMarketSnapshot({
        capitalArs,
        forceRefresh,
      });

      return jsonResponse(snapshot, 200);
    }

    if (pathname === '/api/finanzas/entities') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Método no permitido' }, 405, {
          Allow: 'GET',
        });
      }
      const session = await authenticateRequest(request, env);
      if (!session.valid) {
        return jsonResponse({ error: 'No autorizado' }, 401);
      }

      const forceRefresh = url.searchParams.get('refresh') === '1';
      const catalog = await getEntitiesCatalog({ forceRefresh });
      return jsonResponse(catalog, 200);
    }

    if (pathname === '/api/finanzas/history') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Método no permitido' }, 405, {
          Allow: 'GET',
        });
      }
      const session = await authenticateRequest(request, env);
      if (!session.valid) {
        return jsonResponse({ error: 'No autorizado' }, 401);
      }

      const forceRefresh = url.searchParams.get('refresh') === '1';

      const history = await getHistoricalSnapshot({
        forceRefresh,
        recordIfNeeded: !readOnly,
        env,
      });
      return jsonResponse(history, 200);
    }

    if (pathname === '/api/finanzas/alerts') {
      const session = await authenticateRequest(request, env);
      if (!session.valid) {
        return jsonResponse({ error: 'No autorizado' }, 401);
      }

      if (request.method === 'GET') {
        const payload = await getWhatsappAlertsPayload(env);
        return jsonResponse(payload, 200);
      }

      if (
        request.method !== 'POST' &&
        request.method !== 'PATCH' &&
        request.method !== 'DELETE'
      ) {
        return jsonResponse({ error: 'Método no permitido' }, 405, {
          Allow: 'GET, POST, PATCH, DELETE',
        });
      }

      if (!isSameOriginRequest(request)) {
        return jsonResponse({ error: 'Origen no permitido' }, 403);
      }

      if (readOnly) {
        return jsonResponse(
          { error: 'Las alertas están en modo de solo lectura.' },
          503,
        );
      }

      let body: Record<string, unknown> = {};
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        body = {};
      }

      if (request.method === 'POST') {
        const result = await addAlertSubscriber(env, {
          provider: body.provider === 'callmebot' ? 'callmebot' : 'green_api',
          phone: typeof body.phone === 'string' ? body.phone : '',
          apiKey: typeof body.apiKey === 'string' ? body.apiKey : '',
          greenApiUrl:
            typeof body.greenApiUrl === 'string' ? body.greenApiUrl : undefined,
          greenApiInstanceId:
            typeof body.greenApiInstanceId === 'string'
              ? body.greenApiInstanceId
              : undefined,
          label: typeof body.label === 'string' ? body.label : undefined,
          sendWelcome:
            typeof body.sendWelcome === 'boolean' ? body.sendWelcome : true,
          preferences: body.preferences,
        });
        if (!result.ok) {
          return jsonResponse({ error: result.error }, result.status);
        }
        return jsonResponse(result, 201);
      }

      if (request.method === 'PATCH') {
        const result = await updateAlertSubscriber(env, {
          id: typeof body.id === 'string' ? body.id : '',
          enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
          label: typeof body.label === 'string' ? body.label : undefined,
          preferences: body.preferences,
        });
        if (!result.ok) {
          return jsonResponse({ error: result.error }, result.status);
        }
        return jsonResponse(result, 200);
      }

      const id =
        (typeof body.id === 'string' ? body.id : '') ||
        url.searchParams.get('id') ||
        '';
      const deleted = await deleteAlertSubscriber(env, id);
      if (!deleted.ok) {
        return jsonResponse({ error: deleted.error }, deleted.status);
      }
      return jsonResponse({ ok: true, id }, 200);
    }

    if (pathname === '/api/finanzas/alerts/green-api/chats') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Método no permitido' }, 405, {
          Allow: 'POST',
        });
      }
      const session = await authenticateRequest(request, env);
      if (!session.valid) {
        return jsonResponse({ error: 'No autorizado' }, 401);
      }
      if (!isSameOriginRequest(request)) {
        return jsonResponse({ error: 'Origen no permitido' }, 403);
      }

      let body: Record<string, unknown> = {};
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return jsonResponse({ error: 'Cuerpo JSON inválido' }, 400);
      }

      const result = await listGreenApiGroups({
        apiUrl: typeof body.apiUrl === 'string' ? body.apiUrl : undefined,
        instanceId: typeof body.instanceId === 'string' ? body.instanceId : '',
        token: typeof body.token === 'string' ? body.token : '',
      });
      if (!result.ok) {
        return jsonResponse({ error: result.error }, result.status);
      }
      return jsonResponse(result, 200);
    }

    if (pathname === '/api/finanzas/alerts/test') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Método no permitido' }, 405, {
          Allow: 'POST',
        });
      }
      const session = await authenticateRequest(request, env);
      if (!session.valid) {
        return jsonResponse({ error: 'No autorizado' }, 401);
      }
      if (!isSameOriginRequest(request)) {
        return jsonResponse({ error: 'Origen no permitido' }, 403);
      }

      if (readOnly) {
        return jsonResponse(
          { error: 'Las alertas están en modo de solo lectura.' },
          503,
        );
      }

      let body: Record<string, unknown> = {};
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return jsonResponse({ error: 'Cuerpo JSON inválido' }, 400);
      }

      const result = await sendTestAlertToSubscriber(
        env,
        typeof body.id === 'string' ? body.id : '',
      );
      if (!result.ok) {
        return jsonResponse(result, result.status);
      }
      return jsonResponse(result, 200);
    }

    if (pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'Endpoint no encontrado' }, 404);
    }

    const locale = pathname.startsWith('/en') ? 'en' : 'es';
    const login = loginPath(locale);
    const dashboard = dashboardPath(locale);
    const isLogin = pathname === login || pathname === '/en';
    const isDashboard = pathname === dashboard || pathname + '/' === dashboard;

    if (!isLogin && !isDashboard) {
      // Only generated client assets are public. HTML aliases never bypass the Worker.
      return /^\/_astro\/[\w.-]+$/.test(pathname)
        ? env.ASSETS.fetch(request)
        : jsonResponse({ error: 'P?gina no encontrada' }, 404);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({ error: 'M?todo no permitido' }, 405, {
        Allow: 'GET, HEAD',
      });
    }

    const session = await authenticateRequest(request, env);
    if (isDashboard && !session.valid) {
      const accept = request.headers.get('accept') ?? '';
      if (accept && accept !== '*/*' && !accept.includes('text/html')) {
        return jsonResponse({ error: 'No autorizado' }, 401);
      }
      return privateRedirect(sessionRequiredPath(locale, url), url);
    }
    if (isLogin && session.valid) {
      return privateRedirect(dashboard + sectionSearch(url), url);
    }
    const page = new URL(isDashboard ? dashboard : login, url);
    return withPrivatePageHeaders(
      await env.ASSETS.fetch(new Request(page, request)),
    );
  },

  async scheduled(event: WorkerScheduledEvent, env: WorkerEnv): Promise<void> {
    if (env.FINANZAS_READ_ONLY === 'true') return;
    const nowMs = Date.now();
    const snapshot = await getMarketSnapshot({
      capitalArs: 1_000_000,
      forceRefresh: true,
      nowMs,
    }).catch(() => null);

    if (snapshot) {
      await Promise.allSettled([
        recordMarketHistorySample(env, {
          nowMs,
          snapshot,
          skipIfFresh: true,
        }),
        dispatchWhatsappAlertsForSnapshot(env, snapshot, {
          nowMs,
          getSnapshotForCapital: (capitalArs) =>
            getMarketSnapshot({
              capitalArs,
              forceRefresh: false,
              nowMs,
            }).catch(() => null),
        }),
      ]);
    }

    if (event.cron === '0 9 * * *') {
      await getEntitiesCatalog({ forceRefresh: true }).catch(() => {});
    }
  },
};

export default handler;
