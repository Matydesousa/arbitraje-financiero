import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import finance from '../worker/index';
import type { WorkerEnv, WorkerExecutionContext } from '../worker/env';
import legacy from '../../worker/legacy-finanzas';

const oldOrigin = 'https://portfolio.matydesousa.workers.dev';
const newOrigin = 'https://arbitraje-financiero.matydesousa.workers.dev';

test('las rutas antiguas redirigen a Finanzas conservando idioma y sección', async () => {
  const assets = { fetch: async () => new Response('Portfolio') };
  for (const [oldPath, newPath] of [
    ['/finanzas', '/finanzas/'],
    ['/en/finanzas/?seccion=historico', '/en/finanzas/?seccion=historico'],
    ['/finanzas/?seccion=//example.com', '/finanzas/'],
  ]) {
    const response = await legacy.fetch(new Request(oldOrigin + oldPath), {
      ASSETS: assets,
    });
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(newOrigin + newPath);
  }
  const oldApi = await legacy.fetch(
    new Request(oldOrigin + '/api/auth/login'),
    { ASSETS: assets },
  );
  expect(await oldApi.text()).toBe('Portfolio');
});

test('el Worker nuevo protege el panel y la API, y lleva al usuario a su sección tras el login', async () => {
  const assetsRequested: string[] = [];
  const env: WorkerEnv = {
    FINANZAS_PASSWORD: 'local-test-password',
    FINANZAS_SESSION_SECRET: 'local-test-key-for-session-tokens',
    ASSETS: {
      async fetch(input) {
        assetsRequested.push(new URL((input as Request).url).pathname);
        return new Response('Asset');
      },
    },
  };
  const context: WorkerExecutionContext = {
    waitUntil() {},
    passThroughOnException() {},
  };
  const fetch = (path: string, init?: RequestInit) =>
    finance.fetch(new Request(newOrigin + path, init), env, context);

  const unauthorized = await fetch('/en/finanzas/?seccion=entidades');
  expect(unauthorized.status).toBe(302);
  expect(unauthorized.headers.get('location')).toBe(
    newOrigin + '/en/?seccion=entidades&finanzas=auth',
  );
  for (const alias of [
    '/finanzas/index.html',
    '/en/finanzas/index.html',
    '/finanzas.html',
  ]) {
    expect((await fetch(alias)).status).toBe(404);
  }
  expect((await fetch('/api/finanzas/alerts')).status).toBe(401);
  expect(assetsRequested).toEqual([]);

  const login = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { Origin: newOrigin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: env.FINANZAS_PASSWORD }),
  });
  expect(login.status).toBe(200);
  const setCookie = login.headers.get('set-cookie')!;
  expect(setCookie).toContain('HttpOnly; SameSite=Strict; Secure');
  const headers = { Cookie: setCookie.split(';')[0] };
  const alreadyAuthenticated = await fetch('/en/?seccion=entidades', {
    headers,
  });
  expect(alreadyAuthenticated.headers.get('location')).toBe(
    newOrigin + '/en/finanzas/?seccion=entidades',
  );
  const dashboard = await fetch('/en/finanzas/?seccion=entidades', { headers });
  expect(dashboard.status).toBe(200);
  expect(dashboard.headers.get('cache-control')).toBe('no-store, private');
  expect(assetsRequested).toEqual(['/en/finanzas/']);

  env.FINANZAS_READ_ONLY = 'true';
  expect((await fetch('/api/finanzas/alerts', { headers })).status).toBe(200);
  const blockedWrite = await fetch('/api/finanzas/alerts', {
    method: 'POST',
    headers: {
      ...headers,
      Origin: newOrigin,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  expect(blockedWrite.status).toBe(503);
  const storedHistory = await fetch('/api/finanzas/history', { headers });
  expect(storedHistory.status).toBe(200);
});

test('el navegador recupera las preferencias guardadas desde el origen anterior', async ({
  context,
  page,
  request,
}) => {
  const key = 'finanzas-preferences-v1';
  const preferences = {
    capitalArs: 523_000,
    selectedBanks: ['nacion'],
    includeP2p: false,
  };
  await context.addInitScript(
    ({ oldOrigin, key, preferences }) => {
      if (location.origin === oldOrigin)
        localStorage.setItem(key, JSON.stringify(preferences));
    },
    { oldOrigin, key, preferences },
  );
  const bridge = await readFile(
    new URL('../../public/finanzas-preferencias.html', import.meta.url),
    'utf8',
  );
  await context.route(oldOrigin + '/finanzas-preferencias.html', (route) =>
    route.fulfill({ body: bridge, contentType: 'text/html' }),
  );
  await context.route(newOrigin + '/**', async (route) => {
    const url = new URL(route.request().url());
    const response = await request.get(
      'http://127.0.0.1:4322' + url.pathname + url.search,
    );
    await route.fulfill({ response });
  });

  await page.goto(newOrigin + '/');
  await page
    .getByRole('button', { name: 'Recuperar preferencias del portfolio' })
    .click();
  await expect(page.getByRole('status')).toHaveText(
    'Se recuperaron las preferencias de este navegador.',
  );
  const stored = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) || '{}'),
    key,
  );
  expect(stored).toMatchObject(preferences);
});
