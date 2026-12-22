import { test, expect } from '@playwright/test';
import type {
  EntitiesCatalogSnapshot,
  HistoricalSnapshot,
  MarketSnapshot,
  MarketStatisticsSnapshot,
} from '../src/lib/finanzas/types';

function createMockEntities(): EntitiesCatalogSnapshot {
  const now = '2026-12-04T18:00:00.000Z';
  return {
    fetchedAt: now,
    nextRefreshAt: '2026-12-05T18:00:00.000Z',
    cached: false,
    refreshIntervalHours: 24,
    uvaValue: 2229.3,
    uvaDate: '2026-12-05',
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: now },
    },
    entities: [
      {
        id: 'brubank',
        slug: 'brubank',
        name: 'Brubank',
        logoUrl: null,
        kind: 'bank',
        officialUrl: 'https://www.brubank.com/',
        supportedCurrencies: ['ARS', 'USD'],
        supportedOperations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
        arcaReporting: {
          scope: 'local_50m',
          monthlyThresholdArs: 50_000_000,
          monthlyShortEs: '$ 50 M/mes (PH)',
          monthlyShortEn: 'ARS 50M/mo (Ind.)',
          dailyShortEs: 'Sin tope diario',
          dailyShortEn: 'No daily cap',
          detailEs:
            'Entidad bancaria local: ARCA RG 5699/2025 informa desde $ 50.000.000/mes (PH). ARCA no fija tope diario.',
          detailEn:
            'Local bank: ARCA RG 5699/2025 reports from ARS 50,000,000/month (Ind.). ARCA sets no daily cap.',
        },
        limits: {
          perOperation: {
            status: 'personalized',
            valueEs: 'Personalizado según perfil',
            valueEn: 'Personalized by profile',
            sourceKind: 'docs',
          },
          daily: {
            status: 'documented',
            valueEs:
              'Piso BCRA 15.000 UVAs (~$ 33,4 M ARS)/día (ampliable según cuenta)',
            valueEn:
              'BCRA 15,000 UVA (~ARS 33.4M)/day floor (expandable by account)',
            shortEs: '~$ 33,4 M ARS · US$ 12.5k',
            shortEn: '~ARS 33.4M · US$ 12.5k',
            sourceKind: 'bcra_normative',
          },
          weekly: {
            status: 'not_published',
            valueEs: 'No publicado',
            valueEn: 'Not disclosed',
            sourceKind: 'unavailable',
          },
          monthly: {
            status: 'personalized',
            valueEs: 'Según ingresos declarados (ampliable con respaldo)',
            valueEn: 'Based on declared income (expandable with proof)',
            shortEs: 'Personalizado (ampliable)',
            shortEn: 'Custom (expandable)',
            sourceKind: 'docs',
          },
          annual: {
            status: 'documented',
            valueEs: 'Referencia anual base US$ 100.000 (ampliable)',
            valueEn: 'Baseline annual limit US$ 100,000 (expandable)',
            shortEs: 'US$ 100.000 (base)',
            shortEn: 'US$ 100,000 (base)',
            sourceKind: 'docs',
          },
          deposits: {
            status: 'personalized',
            valueEs: 'Personalizado',
            valueEn: 'Personalized',
            sourceKind: 'docs',
          },
          withdrawals: {
            status: 'personalized',
            valueEs: 'Personalizado',
            valueEn: 'Personalized',
            sourceKind: 'docs',
          },
          transfers: {
            status: 'documented',
            valueEs: '15.000 UVAs / US$ 12.500 diarios',
            valueEn: '15,000 UVAs / US$ 12,500 daily',
            sourceKind: 'bcra_normative',
          },
          conversions: {
            status: 'personalized',
            valueEs: 'Sujeto a normativa BCRA',
            valueEn: 'Subject to BCRA FX rules',
            sourceKind: 'docs',
          },
        },
        commissionsEs: 'Spread en app; CBU gratuito.',
        commissionsEn: 'Spread in app; free CBU.',
        hoursLabel: '06:00–00:00 ART',
        is24x7: false,
        conditionsEs: 'Solo para clientes Ultra.',
        conditionsEn: 'Ultra tier only.',
        verificationEs: 'DNI y biometría.',
        verificationEn: 'ID and biometrics.',
        sourceName: 'Centro de Ayuda Brubank',
        sourceUrl: 'https://help.brubank.com/',
        sourceType: 'official_docs',
        updatedAt: now,
        apiEnriched: false,
        comparadolarSlugs: ['brubank-ultra'],
        criptoyaSlugs: [],
      },
      {
        id: 'binance',
        slug: 'binance',
        name: 'Binance / Binance P2P',
        logoUrl: null,
        kind: 'exchange',
        officialUrl: 'https://www.binance.com/',
        supportedCurrencies: ['ARS', 'USD', 'USDT'],
        supportedOperations: ['crypto_trade', 'p2p', 'deposit_withdraw'],
        arcaReporting: {
          scope: 'psav_local_50m',
          monthlyThresholdArs: 50_000_000,
          monthlyShortEs: '$ 50 M/mes (PSAV)',
          monthlyShortEn: 'ARS 50M/mo (PSAV)',
          dailyShortEs: 'Sin tope diario',
          dailyShortEn: 'No daily cap',
          detailEs:
            'Plataforma cripto con operatoria local / PSAV: ARCA RG 5699/2025 desde $ 50.000.000/mes. Sin tope diario ARCA.',
          detailEn:
            'Crypto platform operating locally / PSAV: ARCA RG 5699/2025 from ARS 50,000,000/month. No daily ARCA cap.',
        },
        limits: {
          perOperation: {
            status: 'api_live',
            valueEs: 'Spot USDT/ARS: mín. 1 USDT / $ 2000 ARS',
            valueEn: 'Spot USDT/ARS: min 1 USDT / ARS 2000',
            sourceKind: 'api',
          },
          daily: {
            status: 'personalized',
            valueEs: 'Según nivel KYC',
            valueEn: 'Per KYC tier',
            sourceKind: 'docs',
          },
          weekly: {
            status: 'not_published',
            valueEs: 'No publicado',
            valueEn: 'Not disclosed',
            sourceKind: 'unavailable',
          },
          monthly: {
            status: 'personalized',
            valueEs: 'Según nivel KYC',
            valueEn: 'Per KYC tier',
            sourceKind: 'docs',
          },
          annual: {
            status: 'not_published',
            valueEs: 'No publicado',
            valueEn: 'Not disclosed',
            sourceKind: 'unavailable',
          },
          deposits: {
            status: 'personalized',
            valueEs: 'On-chain sin tope publicado',
            valueEn: 'On-chain without public cap',
            sourceKind: 'docs',
          },
          withdrawals: {
            status: 'personalized',
            valueEs: 'Según nivel KYC',
            valueEn: 'Per KYC tier',
            sourceKind: 'docs',
          },
          transfers: {
            status: 'documented',
            valueEs: 'Interna o on-chain',
            valueEn: 'Internal or on-chain',
            sourceKind: 'docs',
          },
          conversions: {
            status: 'personalized',
            valueEs: 'Según libro',
            valueEn: 'Per order book',
            sourceKind: 'docs',
          },
        },
        commissionsEs: 'Spot 0,1%; P2P 0% taker.',
        commissionsEn: 'Spot 0.1%; P2P 0% taker.',
        hoursLabel: '24/7',
        is24x7: true,
        conditionsEs: 'Spot y P2P.',
        conditionsEn: 'Spot & P2P.',
        verificationEs: 'KYC obligatorio.',
        verificationEn: 'Mandatory KYC.',
        sourceName: 'Binance Public API',
        sourceUrl: 'https://www.binance.com/en/fee/trading',
        sourceType: 'official_api',
        updatedAt: now,
        apiEnriched: true,
        comparadolarSlugs: ['binance'],
        criptoyaSlugs: ['binance', 'binancep2p'],
      },
    ],
    regulations: [
      {
        id: 'bcra-transfer-ars',
        authority: 'BCRA',
        category: 'operational_limit',
        titleEs: 'Transferencias inmediatas en ARS',
        titleEn: 'Immediate ARS transfers',
        summaryEs: 'Piso operativo diario por cuenta.',
        summaryEn: 'Daily per-account operational floor.',
        amountTextEs: '15.000 UVAs diarias',
        amountTextEn: '15,000 UVAs daily',
        noteEs: 'Límite operativo real.',
        noteEn: 'Real operational limit.',
        sourceUrl: 'https://www.bcra.gob.ar/',
        updatedAt: now,
      },
      {
        id: 'arca-mensual',
        authority: 'ARCA',
        category: 'reporting_threshold',
        titleEs: 'Umbral informativo mensual',
        titleEn: 'Monthly reporting threshold',
        summaryEs: 'Parámetro de reporte fiscal mensual.',
        summaryEn: 'Monthly fiscal reporting parameter.',
        amountTextEs: '$ 50.000.000 Personas humanas',
        amountTextEn: '$ 50,000,000 Individuals',
        noteEs: 'NO es un límite operativo.',
        noteEn: 'NOT an operational limit.',
        sourceUrl: 'https://www.afip.gob.ar/',
        updatedAt: now,
      },
    ],
  };
}

function createMockHistory(): HistoricalSnapshot {
  const now = Date.parse('2026-12-04T18:00:00.000Z');
  const h = 3600 * 1000;
  const d = 24 * h;

  const mkPts = (
    count: number,
    stepMs: number,
    startOffsetMs: number,
    baseMin: number,
    baseAvg: number,
    baseMax: number,
    delta = 0,
  ) =>
    Array.from({ length: count }, (_, i) => {
      const epochMs = now + startOffsetMs + i * stepMs;
      return {
        epochMs,
        timestamp: new Date(epochMs).toISOString(),
        label: `Pt ${i + 1}`,
        min: Number((baseMin + i * delta).toFixed(3)),
        avg: Number((baseAvg + i * delta).toFixed(3)),
        max: Number((baseMax + i * delta).toFixed(3)),
        count: 4,
      };
    });

  return {
    fetchedAt: new Date(now).toISOString(),
    collectionStatus: {
      samples24hCount: 16,
      hours24hCount: 4,
      completedDaysCount: 2,
      totalDaysCount: 3,
      targetDays: 30,
      lastSampleAt: new Date(now).toISOString(),
      storageMode: 'kv',
    },
    returns: {
      noP2p: {
        hourly24h: mkPts(4, h, -3 * h, 0.25, 0.62, 0.98, 0.05),
        daily30d: mkPts(3, d, -2 * d, 0.15, 0.55, 0.95, 0.04),
        forecast24h: {
          hasEnoughData: true,
          confidence: 'medium',
          samplesUsed: 16,
          daysUsed: 3,
          currentHours: 4,
          requiredHours: 6,
          expectedMinPct: 0.21,
          expectedAvgPct: 0.66,
          expectedMaxPct: 1.12,
          points: mkPts(12, 2 * h, 2 * h, 0.25, 0.66, 1.08, 0.01),
        },
      },
      withP2p: {
        hourly24h: mkPts(4, h, -3 * h, 0.75, 1.45, 2.15, 0.05),
        daily30d: mkPts(3, d, -2 * d, 0.65, 1.35, 2.05, 0.04),
        forecast24h: {
          hasEnoughData: true,
          confidence: 'medium',
          samplesUsed: 16,
          daysUsed: 3,
          currentHours: 4,
          requiredHours: 6,
          expectedMinPct: 0.72,
          expectedAvgPct: 1.48,
          expectedMaxPct: 2.25,
          points: mkPts(12, 2 * h, 2 * h, 0.75, 1.48, 2.18, 0.01),
        },
      },
    },
    prices: {
      usdOficial: {
        hourly24h: mkPts(4, h, -3 * h, 1630, 1642, 1655, 1),
        daily30d: mkPts(3, d, -2 * d, 1610, 1628, 1645, 5),
      },
      usdtUsd: {
        noP2p: {
          hourly24h: mkPts(4, h, -3 * h, 1.052, 1.062, 1.07, 0.001),
          daily30d: mkPts(3, d, -2 * d, 1.045, 1.058, 1.068, 0.002),
        },
        withP2p: {
          hourly24h: mkPts(4, h, -3 * h, 1.041, 1.055, 1.07, 0.001),
          daily30d: mkPts(3, d, -2 * d, 1.038, 1.052, 1.068, 0.002),
        },
      },
      usdtArs: {
        noP2p: {
          hourly24h: mkPts(4, h, -3 * h, 1720, 1738, 1755, 2),
          daily30d: mkPts(3, d, -2 * d, 1705, 1725, 1745, 6),
        },
        withP2p: {
          hourly24h: mkPts(4, h, -3 * h, 1735, 1760, 1785, 2),
          daily30d: mkPts(3, d, -2 * d, 1720, 1748, 1775, 6),
        },
      },
    },
  };
}

function createMockSnapshot(capitalArs = 1_000_000): MarketSnapshot {
  const nowIso = '2026-12-04T15:30:00.000Z';
  const officialUsd = [
    {
      slug: 'brubank',
      name: 'Brubank',
      ask: 1620,
      bid: 1595,
      isBank: true,
      is24x7: true,
      hours: null,
      hoursLabel: '24/7',
      marketStatus: 'open' as const,
      lastSeenAt: '2026-12-04T15:29:45.000Z',
      ageSeconds: 15,
      isStale: false,
      url: 'https://www.brubank.com/',
    },
    {
      slug: 'banco-nacion',
      name: 'Banco Nación',
      ask: 1605,
      bid: 1580,
      isBank: true,
      is24x7: false,
      hours: { open: '10:00', close: '17:00' },
      hoursLabel: '10:00–17:00 ART',
      marketStatus: 'closed' as const,
      lastSeenAt: '2026-12-04T15:29:40.000Z',
      ageSeconds: 20,
      isStale: false,
      url: 'https://bna.com.ar/',
    },
    {
      slug: 'banco-supervielle',
      name: 'Banco Supervielle',
      ask: 1570,
      bid: 1520,
      isBank: true,
      is24x7: false,
      hours: { open: '10:00', close: '17:00' },
      hoursLabel: '10:00–17:00 ART',
      marketStatus: 'open' as const,
      lastSeenAt: '2026-12-04T14:00:00.000Z',
      ageSeconds: 5400,
      isStale: true,
      url: 'https://www.supervielle.com.ar/',
    },
  ];

  const usdtUsd = [
    {
      slug: 'fiwind',
      name: 'Fiwind',
      ask: 1.055,
      totalAsk: 1.055,
      bid: 1.045,
      totalBid: 1.045,
      time: 1796398180,
      ageSeconds: 20,
      isStale: false,
      isAging: false,
      hasLiquidity: true,
      usdDepositMethod: 'cbu_ar' as const,
      arsWithdrawMethod: 'cvu_cbu' as const,
      url: 'https://www.fiwind.io/',
    },
    {
      slug: 'lemoncash',
      name: 'Lemon Cash',
      ask: 1.06,
      totalAsk: 1.063,
      bid: 1.04,
      totalBid: 1.038,
      time: 1796398170,
      ageSeconds: 30,
      isStale: false,
      isAging: false,
      hasLiquidity: true,
      usdDepositMethod: 'cbu_ar' as const,
      arsWithdrawMethod: 'cvu_cbu' as const,
      url: 'https://www.lemon.me/',
    },
  ];

  const usdtArs = [
    {
      slug: 'letsbit',
      name: "Let'sBit",
      ask: 1768,
      totalAsk: 1768,
      bid: 1755,
      totalBid: 1755,
      time: 1796398185,
      ageSeconds: 15,
      isStale: false,
      isAging: false,
      hasLiquidity: true,
      usdDepositMethod: 'cbu_ar' as const,
      arsWithdrawMethod: 'cvu_cbu' as const,
      url: 'https://letsbit.io/',
    },
    {
      slug: 'fiwind',
      name: 'Fiwind',
      ask: 1752,
      totalAsk: 1752,
      bid: 1737,
      totalBid: 1737,
      time: 1796398180,
      ageSeconds: 20,
      isStale: false,
      isAging: false,
      hasLiquidity: true,
      usdDepositMethod: 'cbu_ar' as const,
      arsWithdrawMethod: 'cvu_cbu' as const,
      url: 'https://www.fiwind.io/',
    },
  ];

  return {
    fetchedAt: nowIso,
    capitalArs,
    volumeUsdt: Math.round(capitalArs / 1620),
    referenceUsdAsk: 1620,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: nowIso },
      usdtUsd: { ok: true, status: 'live', updatedAt: nowIso },
      usdtArs: { ok: true, status: 'live', updatedAt: nowIso },
      fees: { ok: true, status: 'live', updatedAt: nowIso },
    },
    officialUsd,
    usdtUsd,
    usdtArs,
    usdtFees: {
      fiwind: { POLYGON: { withdraw: 0.5, time: 1796398100 } },
      letsbit: { POLYGON: { withdraw: 0.5, time: 1796398100 } },
      lemoncash: { POLYGON: { withdraw: 1, time: 1796398100 } },
    },
    opportunities: [],
  };
}

test('acceso privado sin desbordamiento en escritorio y móvil', async ({
  page,
}) => {
  for (const route of ['/', '/en/']) {
    for (const [width, zoom] of [
      [320, 1],
      [390, 2],
      [1440, 1],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route);
      if (zoom === 2) {
        await page.evaluate(() => {
          document.documentElement.style.fontSize = '200%';
        });
      }
      const trigger = page.locator('#finance-password');
      await expect(trigger).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  }
});

test('acceso privado: formulario de contraseña, validaciones, bloqueo y login exitoso', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  let attempt = 0;
  await page.route('**/api/auth/login', async (route) => {
    attempt++;
    const body = route.request().postDataJSON() as { password?: string };
    if (body.password === 'secreta-ok') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          authenticated: true,
          expiresAt: Date.now() + 3600000,
        }),
      });
      return;
    }
    if (attempt >= 2) {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'Demasiados intentos fallidos. Volvé a intentar en 15 min.',
        }),
      });
      return;
    }
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({
        error: 'Contraseña incorrecta. Intentos restantes: 4.',
      }),
    });
  });

  const baseSnapshot = createMockSnapshot();
  const snapshotWithP2p: MarketSnapshot = {
    ...baseSnapshot,
    usdtArs: [
      ...baseSnapshot.usdtArs,
      {
        slug: 'okexp2p',
        name: 'OKX P2P',
        ask: 1790,
        totalAsk: 1790,
        bid: 1785,
        totalBid: 1785,
        time: 1796398185,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'p2p',
        arsWithdrawMethod: 'p2p',
        url: 'https://www.okx.com/',
      },
    ],
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshotWithP2p),
    }),
  );

  await page.goto('/');
  await expect(page.locator('#finance-auth-form')).toBeVisible();
  const input = page.locator('#finance-password');
  await expect(input).toBeFocused();

  // Mostrar y ocultar contraseña
  await page.locator('[data-toggle-password]').click();
  await expect(input).toHaveAttribute('type', 'text');
  await page.locator('[data-toggle-password]').click();
  await expect(input).toHaveAttribute('type', 'password');

  // Contraseña incorrecta -> 401
  await input.fill('mala-1');
  await page.locator('.finance-auth-submit').click();
  await expect(page.locator('#finance-auth-error')).toContainText(
    'Contraseña incorrecta',
  );
  await expect(input).toHaveAttribute('aria-invalid', 'true');

  // Segundo fallo mockeado -> 429
  await input.fill('mala-2');
  await page.locator('.finance-auth-submit').click();
  await expect(page.locator('#finance-auth-error')).toContainText(
    'Demasiados intentos',
  );

  // Volver a entrar después de vencer la sesión, conservando la sección.
  await page.goto('/?finanzas=auth&seccion=historico');
  await expect(page.locator('#finance-auth-form')).toBeVisible();
  await expect(page).toHaveURL(/\/\?seccion=historico$/);
  await expect(page.locator('#finance-auth-error')).toContainText(
    'Iniciá sesión',
  );

  // Login exitoso
  await input.fill('secreta-ok');
  await page.locator('.finance-auth-submit').click();
  await expect(page).toHaveURL(/\/finanzas\/\?seccion=historico$/);
  await expect(
    page.getByRole('heading', { name: 'Arbitraje Financiero' }),
  ).toBeVisible();
});

test('dashboard /finanzas: mejor oportunidad, recálculo de capital, plataformas, auto-refresh y logout', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-12-04T15:30:00Z') });

  let snapshotCalls = 0;
  let lastRequestedCapital = '';
  let logoutCalled = false;

  await page.route('**/api/finanzas/snapshot*', (route) => {
    snapshotCalls++;
    const url = new URL(route.request().url());
    lastRequestedCapital = url.searchParams.get('capital') ?? '';
    const cap = Number(lastRequestedCapital) || 1_000_000;
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockSnapshot(cap)),
    });
  });

  await page.route('**/api/auth/logout', (route) => {
    logoutCalled = true;
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authenticated: false }),
    });
  });

  await page.goto('/finanzas');
  await expect(
    page.getByRole('heading', { name: 'Arbitraje Financiero' }),
  ).toBeVisible();

  // La navegaci?n de Finanzas mantiene las tres secciones y ES/EN.
  await expect(page.locator('.site-header .brand')).toBeVisible();
  await expect(page.locator('.site-header .brand')).toHaveAttribute(
    'href',
    '/finanzas/',
  );
  await expect(page.locator('.site-header .fin-top-nav button')).toHaveCount(3);
  await expect(
    page.locator('.site-header [data-fin-section="historico"]'),
  ).toHaveText('Estadísticas');
  await expect(
    page.locator('.site-header [data-fin-section="mercado"]'),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.site-header [data-finance-trigger]')).toHaveCount(
    0,
  );
  await expect(page.locator('.site-header .language-switch a')).toHaveCount(2);

  // Mejor oportunidad: Brubank -> Fiwind -> Let'sBit (excluye banco cerrado y stale)
  await page.locator('#fin-circuit-tab-classic').click();
  const bestCard = page.locator('.fin-best-card');
  await expect(bestCard).toContainText('Brubank');
  await expect(bestCard).toContainText('Fiwind');
  await expect(bestCard).toContainText("Let'sBit");
  await expect(bestCard).toContainText('Polygon (POL)');
  await expect(page.locator('#fin-opps-count')).toContainText('4 vueltas');

  // Tabs y orden de cotizaciones: por defecto Abierto vigente -> Cerrado -> Desactualizado al final
  const oficialRows = page.locator('#fin-table-oficial tbody tr');
  await expect(oficialRows.nth(0)).toContainText('Brubank');
  await expect(oficialRows.nth(1)).toContainText('Banco Nación');
  await expect(oficialRows.nth(2)).toContainText('Banco Supervielle');
  await expect(page.locator('#fin-table-oficial')).toContainText('Cerrado');

  // Vista limpia: sin botón "Mejores precios" ni banner informativo de cerradas/stale en #fin-alerts
  await expect(page.locator('#fin-markets-best-price')).toHaveCount(0);
  await expect(page.locator('#fin-alerts')).toBeEmpty();

  await page.getByRole('tab', { name: 'USDT / USD' }).click();
  await expect(page.locator('#fin-table-usdt-usd')).toBeVisible();
  await expect(page.locator('#fin-table-usdt-usd')).toContainText('Fiwind');
  await page.getByRole('tab', { name: 'USDT / ARS' }).click();
  await expect(page.locator('#fin-table-usdt-ars')).toBeVisible();

  // Cambiar capital con preset
  await page.getByRole('button', { name: '$ 2.000.000' }).click();
  await expect(bestCard).toContainText('2.000.000,00');
  await page.clock.runFor(700);
  await expect.poll(() => lastRequestedCapital).toBe('2000000');

  // Filtrar plataformas del usuario: desmarcar todas -> estado vacío
  await page
    .locator('.fin-platforms-details')
    .first()
    .locator('summary')
    .click();
  await page.locator('#fin-platforms-none').click();
  await expect(bestCard).toContainText(
    'No se encontraron oportunidades disponibles',
  );
  await page.locator('#fin-platforms-all').click();
  await expect(bestCard).toContainText('Brubank');

  // Actualización manual
  const beforeManual = snapshotCalls;
  await page.locator('#fin-refresh-btn').click();
  await expect.poll(() => snapshotCalls).toBeGreaterThan(beforeManual);
  await expect(page.locator('#fin-refresh-btn')).toBeEnabled();

  // Auto-actualización a los 60 segundos
  const beforeAuto = snapshotCalls;
  await page.clock.fastForward(60_500);
  await expect.poll(() => snapshotCalls).toBeGreaterThan(beforeAuto);

  // Sin desbordamiento horizontal en móvil y escritorio
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }

  // Cerrar sesión
  await page.locator('#fin-logout-btn').click();
  await expect.poll(() => logoutCalled).toBe(true);
  await expect(page).toHaveURL(/\/$/);
});

test('dashboard /finanzas: estado de error ante fallo de API', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 502,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Upstream down' }),
    }),
  );

  await page.goto('/finanzas');
  await expect(page.locator('#fin-alerts')).toContainText(
    'No se pudieron actualizar las cotizaciones',
  );
  await expect(page.locator('#fin-best-container')).toContainText(
    'Sin datos disponibles',
  );
});

test('secciones Entidades e Histórico, filtros, gráficos SVG, ES/EN y responsive', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const baseSnapshot = createMockSnapshot();
  const snapshotWithP2p: MarketSnapshot = {
    ...baseSnapshot,
    usdtArs: [
      ...baseSnapshot.usdtArs,
      {
        slug: 'okexp2p',
        name: 'OKX P2P',
        ask: 1790,
        totalAsk: 1790,
        bid: 1785,
        totalBid: 1785,
        time: 1796398185,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'p2p',
        arsWithdrawMethod: 'p2p',
        url: 'https://www.okx.com/',
      },
    ],
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshotWithP2p),
    }),
  );
  await page.route('**/api/finanzas/entities*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockEntities()),
    }),
  );
  await page.route('**/api/finanzas/history*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockHistory()),
    }),
  );

  await page.goto('/finanzas');

  // Cambiar a Entidades desde la barra superior y verificar Top entidades más calientes
  await page.locator('.site-header [data-fin-section="entidades"]').click();
  await expect(page.locator('#section-entidades')).toBeVisible();

  // Verificar orden visual: Mini nota ARCA -> Catálogo -> Top 10/15 en el medio -> Normativa ARCA/BCRA al fondo
  const arcaMiniNote = page.locator('#fin-arca-mini-note');
  await expect(arcaMiniNote).toBeVisible();
  await expect(arcaMiniNote).toContainText('sin tope diario');
  await expect(arcaMiniNote).toContainText('$ 50 M');
  await expect(arcaMiniNote).not.toContainText('20 M diarios');
  await expect(arcaMiniNote.locator('a.fin-arca-mini-link')).toHaveAttribute(
    'href',
    '#fin-normative-section',
  );
  const jumpHotBtn = page.locator('#fin-jump-hot-btn');
  await expect(jumpHotBtn).toBeVisible();
  await expect(jumpHotBtn).toContainText('Ir al Top entidades');
  await expect(jumpHotBtn).toHaveAttribute('href', '#fin-hot-section');
  await expect(page.locator('#fin-hot-section')).toBeVisible();

  const sectionOrderOk = await page.evaluate(() => {
    const mini = document.getElementById('fin-arca-mini-note');
    const ent = document.getElementById('fin-entities-title');
    const hot = document.getElementById('fin-hot-title');
    const reg = document.getElementById('fin-normative-title');
    if (!mini || !ent || !hot || !reg) return false;
    return (
      Boolean(
        mini.compareDocumentPosition(ent) & Node.DOCUMENT_POSITION_FOLLOWING,
      ) &&
      Boolean(
        ent.compareDocumentPosition(hot) & Node.DOCUMENT_POSITION_FOLLOWING,
      ) &&
      Boolean(
        hot.compareDocumentPosition(reg) & Node.DOCUMENT_POSITION_FOLLOWING,
      )
    );
  });
  expect(sectionOrderOk).toBe(true);

  const hotList = page.locator('#fin-hot-list');
  await expect(hotList).toContainText('#1');
  await expect(hotList).toContainText('/100');
  await expect(hotList).toContainText('Fiwind');

  // Filtro Sin P2P (por defecto) vs Con P2P en Top entidades
  await expect(page.locator('[data-hot-p2p="false"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(hotList).not.toContainText('OKX P2P');
  await page.locator('[data-hot-p2p="true"]').click();
  await expect(page.locator('[data-hot-p2p="true"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(hotList).toContainText('OKX P2P');
  await page.locator('[data-hot-p2p="false"]').click();
  await expect(page.locator('[data-hot-p2p="false"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(hotList).not.toContainText('OKX P2P');

  // Top 10/15 en formato de renglones desplegables
  const firstHotRow = hotList.locator('details.fin-hot-row').first();
  await expect(firstHotRow).not.toHaveAttribute('open', '');
  await firstHotRow.locator('summary.fin-hot-row-summary').click();
  await expect(firstHotRow).toHaveAttribute('open', '');
  await firstHotRow.locator('summary.fin-hot-row-summary').click();
  await expect(firstHotRow).not.toHaveAttribute('open', '');

  // Probar controles Top 10 / Top 15 y categorías Bancos / Exchanges
  await page.locator('[data-hot-limit="15"]').click();
  await expect(page.locator('[data-hot-limit="15"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.locator('[data-hot-category="banks"]').click();
  await expect(page.locator('[data-hot-category="banks"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(hotList).toContainText('Brubank');
  await expect(hotList).not.toContainText("Let'sBit");

  await page.locator('[data-hot-category="exchanges"]').click();
  await expect(hotList).toContainText("Let'sBit");
  await expect(hotList).not.toContainText('Brubank');

  await page.locator('[data-hot-category="all"]').click();

  // Renglones desplegables del catálogo: muestran primer límite vinculante (Diario/Mensual/Anual) y horario
  const brubankRow = page.locator(
    '#fin-entities-grid details.fin-entity-row[data-entity-id="brubank"]',
  );
  const binanceRow = page.locator(
    '#fin-entities-grid details.fin-entity-row[data-entity-id="binance"]',
  );
  await expect(brubankRow).not.toHaveAttribute('open', '');
  await expect(binanceRow).not.toHaveAttribute('open', '');
  const brubankSummary = brubankRow.locator('summary.fin-entity-row-summary');
  await expect(brubankSummary).toContainText('Diario:');
  await expect(brubankSummary).toContainText('~$ 33,4 M ARS');
  await expect(brubankSummary).toContainText('Mensual:');
  await expect(brubankSummary).toContainText('$ 50 M (ARCA)');
  await expect(brubankSummary).toContainText('Anual:');
  await expect(brubankSummary).toContainText('US$ 100.000 (base)');
  await expect(brubankSummary).toContainText('06:00–00:00 ART');

  // Desplegar: orden limpio ARCA -> Límites completos (sin vacíos not_published) -> Información general
  await brubankSummary.click();
  await expect(brubankRow).toHaveAttribute('open', '');
  const detailOrderOk = await brubankRow.evaluate((row) => {
    const arcaBox = row.querySelector('.fin-entity-arca-box');
    const limitsBox = row.querySelector('.fin-entity-limits-box');
    const generalBox = row.querySelector('.fin-entity-general-box');
    if (!arcaBox || !limitsBox || !generalBox) return false;
    return (
      Boolean(
        arcaBox.compareDocumentPosition(limitsBox) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      ) &&
      Boolean(
        limitsBox.compareDocumentPosition(generalBox) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
    );
  });
  expect(detailOrderOk).toBe(true);
  await expect(brubankRow).toContainText(
    'Límites de reporte ARCA (RG 5699/2025)',
  );
  await expect(brubankRow).toContainText('Límites operativos completos');
  await expect(brubankRow).toContainText('Información general');
  await expect(brubankRow).toContainText('Comisiones');
  await expect(brubankRow).toContainText(
    'Referencia anual base US$ 100.000 (ampliable)',
  );
  await expect(brubankRow).toContainText('Sitio oficial: Brubank');
  await expect(brubankRow).not.toContainText('ampliable según cuenta/KYC');
  await expect(brubankRow).not.toContainText('API oficial');
  await expect(brubankRow).not.toContainText('Semanal');
  await expect(page.locator('#fin-entities-sync')).toHaveCount(0);
  await expect(page.locator('#fin-hot-meta')).toHaveCount(0);
  await brubankSummary.click();
  await expect(brubankRow).not.toHaveAttribute('open', '');

  // Salto rápido "Ver ficha" desde un renglón del Top 10/15 hacia el catálogo superior
  const brubankHotRow = hotList
    .locator('details.fin-hot-row')
    .filter({ hasText: 'Brubank' })
    .first();
  await brubankHotRow.locator('summary.fin-hot-row-summary').click();
  await expect(brubankHotRow).toHaveAttribute('open', '');
  await brubankHotRow.getByRole('button', { name: 'Ver ficha' }).click();
  await expect(page.locator('#fin-ent-search')).toHaveValue('Brubank');
  await expect(brubankRow).toHaveAttribute('open', '');
  await page.locator('#fin-ent-search').fill('');

  await expect(page.locator('#fin-entities-grid')).toContainText('Brubank');
  await expect(page.locator('#fin-entities-grid')).toContainText('Binance');
  await expect(page.locator('#fin-regulations-list')).toContainText('BCRA');
  await expect(page.locator('#fin-regulations-list')).toContainText('ARCA');
  await expect(page.locator('#fin-regulations-list')).toContainText(
    'NO es un límite operativo',
  );
  const guideBox = page.locator('#fin-practical-guide');
  await expect(guideBox).toBeVisible();
  await expect(guideBox).toContainText(
    'Claves operativas verificadas (ARCA / BCRA)',
  );
  await expect(guideBox).toContainText('$ 50 M bancos/PSP · $ 100 M ALyC');
  await expect(guideBox).toContainText(
    'Sin tope diario ARCA · 15.000 UVAs BCRA',
  );
  await expect(guideBox).toContainText('No reemplaza asesoría contable');

  // Filtrar en Entidades por búsqueda y tipo
  await page.locator('#fin-ent-search').fill('Binance');
  await expect(page.locator('#fin-entities-count')).toContainText('1 / 2');
  await page.locator('#fin-ent-search').fill('');
  await page.locator('#fin-ent-type').selectOption('bank');
  await expect(page.locator('#fin-entities-grid')).toContainText('Brubank');
  await expect(page.locator('#fin-entities-grid')).not.toContainText('Binance');

  // Responsive sin desbordamiento en Entidades (con renglón abierto arriba y abajo en 320px/390px/1440px)
  await hotList
    .locator('details.fin-hot-row')
    .first()
    .locator('summary')
    .click();
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }

  // Cambio a inglés /en/finanzas conservando la sección Entidades
  await page.getByRole('link', { name: 'English', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/finanzas\/?\?seccion=entidades/);
  await page.waitForLoadState('load');
  await expect(
    page.getByRole('heading', { name: 'Top hottest market entities' }),
  ).toBeVisible();
  await expect(page.locator('#fin-arca-mini-note')).toContainText(
    'no daily cap',
  );
  await expect(page.locator('#fin-arca-mini-note')).toContainText('ARS 50M');
  await expect(page.locator('#fin-jump-hot-btn')).toContainText(
    'Jump to Top entities',
  );
  await expect(page.locator('#fin-hot-list')).toContainText('Best loop');
  await expect(
    page.locator(
      '#fin-entities-grid details.fin-entity-row[data-entity-id="brubank"] summary.fin-entity-row-summary',
    ),
  ).toContainText('Daily:');
  await expect(
    page.locator(
      '#fin-entities-grid details.fin-entity-row[data-entity-id="brubank"] summary.fin-entity-row-summary',
    ),
  ).toContainText('Monthly:');
  await expect(
    page.locator(
      '#fin-entities-grid details.fin-entity-row[data-entity-id="brubank"] summary.fin-entity-row-summary',
    ),
  ).toContainText('ARS 50M (ARCA)');
  await expect(page.locator('#fin-practical-guide')).toContainText(
    'Verified operating rules (ARCA / BCRA)',
  );

  // Volver a español para continuar con el flujo de Histórico
  await page.getByRole('link', { name: 'Español', exact: true }).click();
  await expect(page).toHaveURL(/\/finanzas\/?\?seccion=entidades/);
  await page.waitForLoadState('load');
  await expect(page.locator('#fin-hot-list')).toContainText('#1');

  // Cambiar a Estadísticas: 5 gráficos reales (2 de rendimiento min/prom/max + 3 de precios con toggle 24h/30d)
  await page.locator('.site-header [data-fin-section="historico"]').click();
  await expect(page.locator('#section-historico')).toBeVisible();
  await expect(page.locator('#fin-history-alerts')).toBeEmpty();
  await expect(page.locator('#fin-history-meta')).toContainText('16 muestras');
  await expect(page.locator('#fin-history-meta')).toContainText('3/30 días');
  await expect(page.locator('#fin-chart-ret-forecast')).toHaveCount(0);

  for (const selector of [
    '#fin-chart-ret-24h svg',
    '#fin-chart-ret-30d svg',
    '#fin-chart-price-usd svg',
    '#fin-chart-price-usdtusd svg',
    '#fin-chart-price-usdtars svg',
  ]) {
    await expect(page.locator(selector)).toBeVisible();
  }

  // Toggle Sin P2P -> Con P2P cambia valores de rendimiento y USDT/ARS
  await expect(page.locator('#fin-meta-ret-24h')).toContainText('+0,25 %');
  await page.locator('[data-stats-p2p="true"]').click();
  await expect(page.locator('[data-stats-p2p="true"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('#fin-meta-ret-24h')).toContainText('+0,75 %');
  await page.locator('[data-stats-p2p="false"]').click();

  // Toggle 24 h / 30 días en gráficos de precios (30 días por defecto)
  await expect(page.locator('[data-price-range="usd:30d"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    page.locator('[data-price-range="usdtusd:30d"]'),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.locator('[data-price-range="usdtars:30d"]'),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#fin-meta-price-usd')).toContainText('1.610,00');
  await expect(page.locator('#fin-meta-price-usdtars')).toContainText(
    '1.705,00',
  );
  await page.locator('[data-price-range="usd:24h"]').click();
  await expect(page.locator('[data-price-range="usd:24h"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('#fin-meta-price-usd')).toContainText('1.630,00');
  await page.locator('[data-price-range="usdtars:24h"]').click();
  await expect(
    page.locator('[data-price-range="usdtars:24h"]'),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#fin-meta-price-usdtars')).toContainText(
    '1.720,00',
  );

  // Responsive sin desbordamiento en Estadísticas
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }

  // Cambio a inglés /en/finanzas conservando la sección
  await page.getByRole('link', { name: 'English', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/finanzas/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(
    page.getByRole('heading', { name: 'Financial Arbitrage' }),
  ).toBeVisible();
  await expect(page.locator('#section-historico')).toBeVisible();
  await expect(
    page.locator('.site-header [data-fin-section="historico"]'),
  ).toHaveText('Statistics');
  await expect(page.locator('#fin-ret-24h-title')).toContainText(
    'Last 24h return',
  );
  await expect(page.locator('#fin-ret-forecast-title')).toHaveCount(0);
});

test('selector multi-red Fiwind → SatoshiTango: TON bonificada ($ 0), cambio de red en vivo y badge no verificada', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const nowIso = '2026-12-06T11:30:00.000Z';
  const snapshot: MarketSnapshot = {
    fetchedAt: nowIso,
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1620,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: nowIso },
      usdtUsd: { ok: true, status: 'live', updatedAt: nowIso },
      usdtArs: { ok: true, status: 'live', updatedAt: nowIso },
      fees: { ok: true, status: 'live', updatedAt: nowIso },
    },
    officialUsd: [
      {
        slug: 'brubank',
        name: 'Brubank',
        ask: 1620,
        bid: 1595,
        isBank: true,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7',
        marketStatus: 'open',
        lastSeenAt: nowIso,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.brubank.com/',
      },
    ],
    usdtUsd: [
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1.045,
        totalAsk: 1.045,
        bid: 1.03,
        totalBid: 1.03,
        time: 1796556600,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
    ],
    usdtArs: [
      {
        slug: 'satoshitango',
        name: 'SatoshiTango',
        ask: 1760,
        totalAsk: 1760,
        bid: 1748.74,
        totalBid: 1740,
        time: 1796556600,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.satoshitango.com/',
      },
    ],
    usdtFees: {
      fiwind: {
        TON: {
          withdraw: 0,
          time: 1796556600,
          minWithdrawUsdt: 1,
          depositFee: 0,
          requiresMemo: true,
          memoNoteEs:
            'La red TON requiere MEMO/comentario obligatorio; verificalo antes de enviar.',
          verified: true,
          source: 'official_docs',
          updatedAt: nowIso,
        },
        POLYGON: {
          withdraw: 0.5,
          time: 1796556600,
          depositFee: 0,
          verified: true,
          source: 'criptoya',
          updatedAt: nowIso,
        },
        BSC: {
          withdraw: 0.5,
          time: 1796556600,
          depositFee: 0,
          verified: true,
          source: 'criptoya',
          updatedAt: nowIso,
        },
        SOLANA: {
          withdraw: 1,
          time: 1796556600,
          depositFee: 0,
          verified: true,
          source: 'official_docs',
          updatedAt: nowIso,
        },
        TRON: {
          withdraw: 3,
          time: 1796556600,
          depositFee: 0,
          verified: true,
          source: 'criptoya',
          updatedAt: nowIso,
        },
        BASE: {
          withdraw: 0,
          time: 0,
          verified: false,
          source: 'unverified',
          updatedAt: null,
        },
      },
      satoshitango: {
        TON: {
          withdraw: 0.1,
          time: 1796556600,
          depositFee: 0,
          depositEnabled: true,
          requiresMemo: true,
          verified: true,
          source: 'official_docs',
          updatedAt: nowIso,
        },
        POLYGON: {
          withdraw: 0,
          time: 1796556600,
          depositEnabled: true,
          verified: true,
          source: 'criptoya',
          updatedAt: nowIso,
        },
        BSC: {
          withdraw: 0,
          time: 1796556600,
          depositEnabled: true,
          verified: true,
          source: 'criptoya',
          updatedAt: nowIso,
        },
        SOLANA: {
          withdraw: 0,
          time: 1796556600,
          depositEnabled: true,
          verified: true,
          source: 'criptoya',
          updatedAt: nowIso,
        },
        TRON: {
          withdraw: 8,
          time: 1796556600,
          depositEnabled: true,
          verified: true,
          source: 'criptoya',
          updatedAt: nowIso,
        },
        BASE: {
          withdraw: 0,
          time: 0,
          depositEnabled: true,
          verified: false,
          source: 'unverified',
          updatedAt: null,
        },
      },
    },
    opportunities: [],
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshot),
    }),
  );

  await page.goto('/finanzas');

  const bestCard = page.locator('.fin-best-card');
  await expect(bestCard).toContainText('TON Network');
  await expect(bestCard).toContainText('Bonificada');
  await expect(bestCard).toContainText('Requiere MEMO');
  await expect(bestCard).toContainText('incl. 0,50 % com.');
  await expect(bestCard).toContainText('0,00 USDT');
  await expect(bestCard).toContainText('0,00 %');

  const netPanel = bestCard.locator('.fin-networks-panel');
  await expect(netPanel).toContainText('Comisiones actualizadas:');

  const tonBtn = netPanel.locator('[data-network-id="TON"]');
  const polyBtn = netPanel.locator('[data-network-id="POLYGON"]');
  const baseBtn = netPanel.locator('[data-network-id="BASE"]');

  await expect(tonBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(polyBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(baseBtn).toContainText('No verificada');

  // Tarjetas de red compactas: a lo sumo 1 badge en línea, sin sublínea extra, y misma altura
  await expect(tonBtn.locator('.fin-badge')).toHaveCount(1);
  await expect(tonBtn.locator('.fin-badge')).toHaveText('Bonificada');
  await expect(netPanel.locator('.fin-network-option-sub')).toHaveCount(0);
  const tonBox = await tonBtn.boundingBox();
  const polyBox = await polyBtn.boundingBox();
  expect(tonBox).not.toBeNull();
  expect(polyBox).not.toBeNull();
  expect(Math.abs(tonBox!.height - polyBox!.height)).toBeLessThanOrEqual(2);

  // Detalle de red seleccionada consolidado abajo (MEMO + mínimos) sin duplicar el warning
  const netDetails = netPanel.locator('.fin-network-details');
  await expect(netDetails).toContainText('Requiere MEMO');
  await expect(netDetails).toContainText('MEMO/comentario');
  await expect(netDetails).toContainText('Mín. retiro/dep.');
  await expect(bestCard.locator('.fin-warnings-row')).toHaveCount(0);

  // Al cambiar manualmente a Polygon (0,50 USDT = $ 870,00 ARS), se recalculan KPIs y fila en tabla
  const initialCostText = await bestCard.locator('.fin-kpi').nth(3).innerText();
  expect(initialCostText).toContain('0,00');

  await polyBtn.click();
  await expect(netPanel.locator('[data-network-id="POLYGON"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(bestCard).toContainText('0,50 USDT');
  await expect(bestCard).toContainText('870,00');
  await expect(bestCard).toContainText('0,09 %');

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }
});

test('auditoría Dólar Oficial en UI: exclusión de Plan Ultra, mantenimiento Ualá y sin panel de correcciones', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const nowIso = '2026-12-06T15:00:00.000Z';
  const snapshot: MarketSnapshot = {
    fetchedAt: nowIso,
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1650,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: nowIso },
      usdtUsd: { ok: true, status: 'live', updatedAt: nowIso },
      usdtArs: { ok: true, status: 'live', updatedAt: nowIso },
      fees: { ok: true, status: 'live', updatedAt: nowIso },
    },
    officialUsd: [
      {
        slug: 'brubank',
        name: 'Brubank',
        ask: 1665,
        bid: 1600,
        isBank: true,
        is24x7: true,
        hours: { open: '06:00', close: '23:59' },
        hoursLabel: '06:00–00:00 ART',
        marketStatus: 'open',
        lastSeenAt: nowIso,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.brubank.com/',
        quoteTier: 'normal',
        availabilityConfidence: 'confirmed',
        verificationSource: 'Prueba real app Brubank (02:46 ART)',
        verifiedAt: '2026-12-06',
      },
      {
        slug: 'brubank-ultra',
        name: 'Brubank (Plan Ultra)',
        ask: 1645,
        bid: 1605,
        isBank: true,
        is24x7: true,
        hours: { open: '06:00', close: '23:59' },
        hoursLabel: '06:00–00:00 ART',
        marketStatus: 'open',
        lastSeenAt: nowIso,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.brubank.com/',
        quoteTier: 'subscription',
        requiredPlanId: 'brubank-ultra',
        tierLabelEs: 'Plan Ultra',
        tierLabelEn: 'Ultra Plan',
        availabilityConfidence: 'confirmed',
        verificationSource:
          'Prueba real app Brubank (02:46 ART) + ComparaDólar',
        verifiedAt: '2026-12-06',
      },
      {
        slug: 'uala',
        name: 'Ualá',
        ask: 1645,
        bid: 1621,
        isBank: true,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7 (mant. 02:00–04:00 ART)',
        marketStatus: 'maintenance',
        statusReasonEs:
          'Servicio no disponible por mantenimiento (02:00–04:00 ART)',
        statusReasonEn:
          'Unavailable during nightly maintenance (02:00–04:00 ART)',
        lastSeenAt: nowIso,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.uala.com.ar/',
        quoteTier: 'normal',
        availabilityConfidence: 'confirmed',
        verificationSource:
          'Prueba real app Ualá (02:00–04:00 ART) · uala.com.ar',
        verifiedAt: '2026-12-06',
      },
      {
        slug: 'reba',
        name: 'Reba',
        ask: 1650,
        bid: 1550,
        isBank: false,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7',
        marketStatus: 'open',
        lastSeenAt: nowIso,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.reba.com.ar/',
        quoteTier: 'normal',
        availabilityConfidence: 'confirmed',
        verificationSource: 'reba.com.ar (24/7 digital)',
        verifiedAt: '2026-12-06',
      },
    ],
    usdtUsd: [
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1.045,
        totalAsk: 1.045,
        bid: 1.03,
        totalBid: 1.03,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
    ],
    usdtArs: [
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1765,
        totalAsk: 1765,
        bid: 1755,
        totalBid: 1755,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
      {
        slug: 'astropay-infinite',
        name: 'AstroPay (Plan Infinite)',
        ask: 1805,
        totalAsk: 1805,
        bid: 1785,
        totalBid: 1785,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'international',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.astropay.com/',
        quoteTier: 'subscription',
        requiredPlanId: 'astropay-infinite',
        tierLabelEs: 'Plan Infinite',
        tierLabelEn: 'Infinite Plan',
      },
    ],
    usdtFees: {
      fiwind: { POLYGON: { withdraw: 0.5, time: 1796569200 } },
      astropay: { POLYGON: { withdraw: 0, time: 1796569200 } },
    },
    opportunities: [],
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshot),
    }),
  );

  await page.goto('/finanzas');

  // Con Plan Ultra y Plan Infinite apagados y Ualá en mantenimiento, la mejor operable es Reba ($ 1.650) -> Fiwind ($ 1.755), sin líneas de "Verif." ni badge "Confirmada"
  const bestCard = page.locator('.fin-best-card');
  await expect(bestCard).toContainText('Reba');
  await expect(bestCard).not.toContainText('Brubank (Plan Ultra)');
  await expect(bestCard).not.toContainText('AstroPay (Plan Infinite)');
  await expect(bestCard).not.toContainText('Ualá');
  await expect(bestCard).not.toContainText('Verif.');
  await expect(bestCard).not.toContainText('Confirmada');

  // La tabla de Dólar Oficial muestra tanto Brubank normal como Brubank (Plan Ultra) (Requiere plan) y Ualá (Mantenimiento)
  const tableOficial = page.locator('#fin-table-oficial');
  await expect(tableOficial).toContainText('Brubank');
  await expect(tableOficial).toContainText('Plan Ultra');
  await expect(tableOficial).toContainText('Requiere plan');
  await expect(tableOficial).toContainText('Mantenimiento');
  await expect(tableOficial).toContainText('02:00–04:00 ART');
  await expect(tableOficial).not.toContainText('Verif.');
  await expect(
    tableOficial
      .locator('.fin-badge[title*="Prueba real app Brubank"]')
      .first(),
  ).toBeAttached();

  // La tabla USDT/ARS muestra también AstroPay (Plan Infinite) con badge "Requiere plan"
  const tableUsdtArs = page.locator('#fin-table-usdt-ars');
  await expect(tableUsdtArs).toContainText('AstroPay (Plan Infinite)');
  await expect(tableUsdtArs).toContainText('Plan Infinite');
  await expect(tableUsdtArs).toContainText('Requiere plan');

  // Al habilitar "Plan Ultra" y "Plan Infinite" dentro de Mis plataformas, ambos pasan a la Mejor oportunidad
  await page
    .locator('.fin-platforms-details')
    .first()
    .locator('summary')
    .click();
  await page.locator('[data-plan-id="brubank-ultra"]').check();
  await expect(bestCard).toContainText('Brubank (Plan Ultra)');
  await expect(bestCard).toContainText('1.645,00');
  await page.locator('[data-plan-id="astropay-infinite"]').check();
  await expect(bestCard).toContainText('AstroPay (Plan Infinite)');
  await expect(bestCard).toContainText('Plan Infinite');

  // El panel manual de correcciones de dólar oficial fue eliminado
  await expect(page.locator('.fin-overrides-details')).toHaveCount(0);

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }
});

test('vueltas únicas sin duplicar por red y sin simulador manual al fondo de Mercado', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const nowIso = '2026-12-06T15:00:00.000Z';
  const snapshot: MarketSnapshot = {
    fetchedAt: nowIso,
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1620,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: nowIso },
      usdtUsd: { ok: true, status: 'live', updatedAt: nowIso },
      usdtArs: { ok: true, status: 'live', updatedAt: nowIso },
      fees: { ok: true, status: 'live', updatedAt: nowIso },
    },
    officialUsd: [
      {
        slug: 'brubank',
        name: 'Brubank',
        ask: 1620,
        bid: 1595,
        isBank: true,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7',
        marketStatus: 'open',
        lastSeenAt: nowIso,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.brubank.com/',
        quoteTier: 'normal',
        availabilityConfidence: 'confirmed',
        verificationSource: 'Prueba real app',
        verifiedAt: '2026-12-06',
      },
      {
        slug: 'reba',
        name: 'Reba',
        ask: 1650,
        bid: 1550,
        isBank: false,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7',
        marketStatus: 'open',
        lastSeenAt: nowIso,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.reba.com.ar/',
        quoteTier: 'normal',
        availabilityConfidence: 'confirmed',
        verificationSource: 'reba.com.ar',
        verifiedAt: '2026-12-06',
      },
    ],
    usdtUsd: [
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1.045,
        totalAsk: 1.045,
        bid: 1.03,
        totalBid: 1.03,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
    ],
    usdtArs: [
      {
        slug: 'satoshitango',
        name: 'SatoshiTango',
        ask: 1760,
        totalAsk: 1760,
        bid: 1748.74,
        totalBid: 1740,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.satoshitango.com/',
      },
    ],
    usdtFees: {
      fiwind: {
        TON: {
          withdraw: 0,
          time: 1796569200,
          verified: true,
          requiresMemo: true,
        },
        POLYGON: { withdraw: 0.5, time: 1796569200, verified: true },
        BSC: { withdraw: 0.5, time: 1796569200, verified: true },
      },
      satoshitango: {
        TON: {
          withdraw: 0.1,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
          requiresMemo: true,
        },
        POLYGON: {
          withdraw: 0,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
        },
        BSC: {
          withdraw: 0,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
        },
      },
    },
    opportunities: [],
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshot),
    }),
  );

  await page.goto('/finanzas');

  // 1. Títulos unificados en Vueltas + exactamente 2 vueltas únicas (Brubank y Reba, nunca 2x3=6 por cada red)
  await expect(page.locator('#fin-best-title')).toContainText(
    'Mejor vuelta sugerida',
  );
  await expect(page.locator('#fin-opps-title')).toContainText(
    'Vueltas sugeridas',
  );
  await expect(page.locator('#fin-opps-count')).toContainText('2 vueltas');
  await expect(page.locator('#fin-opps-container tbody tr')).toHaveCount(2);
  await expect(page.locator('#fin-opps-container')).toContainText('3 redes');

  // Cambiar de red en la vuelta superior no duplica filas en Vueltas sugeridas
  const bestNetPanel = page.locator('.fin-best-card .fin-networks-panel');
  await bestNetPanel.locator('[data-network-id="POLYGON"]').click();
  await expect(page.locator('#fin-opps-count')).toContainText('2 vueltas');
  await expect(
    page.locator('#fin-opps-container tbody tr').first(),
  ).toContainText('Polygon (POL)');

  // 2. Simulador manual eliminado del DOM de Mercado
  await expect(page.locator('#fin-manual-simulator')).toHaveCount(0);

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }
});

test('cambiar de red nunca salta de entidades y el título distingue Mejor vuelta sugerida de Vuelta seleccionada', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const nowIso = '2026-12-06T15:00:00.000Z';
  const snapshot: MarketSnapshot = {
    fetchedAt: nowIso,
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1640,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: nowIso },
      usdtUsd: { ok: true, status: 'live', updatedAt: nowIso },
      usdtArs: { ok: true, status: 'live', updatedAt: nowIso },
      fees: { ok: true, status: 'live', updatedAt: nowIso },
    },
    officialUsd: [
      {
        slug: 'brubank',
        name: 'Brubank',
        ask: 1640,
        bid: 1600,
        isBank: true,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7',
        marketStatus: 'open',
        lastSeenAt: nowIso,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.brubank.com/',
        quoteTier: 'normal',
        availabilityConfidence: 'confirmed',
        verificationSource: 'Prueba real app',
        verifiedAt: '2026-12-06',
      },
      {
        slug: 'reba',
        name: 'Reba',
        ask: 1642,
        bid: 1550,
        isBank: false,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7',
        marketStatus: 'open',
        lastSeenAt: nowIso,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.reba.com.ar/',
        quoteTier: 'normal',
        availabilityConfidence: 'confirmed',
        verificationSource: 'reba.com.ar',
        verifiedAt: '2026-12-06',
      },
    ],
    usdtUsd: [
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1.0005,
        totalAsk: 1.0005,
        bid: 0.99,
        totalBid: 0.99,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
    ],
    usdtArs: [
      {
        slug: 'satoshitango',
        name: 'SatoshiTango',
        ask: 1760,
        totalAsk: 1760,
        bid: 1748.74,
        totalBid: 1740,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.satoshitango.com/',
      },
    ],
    usdtFees: {
      fiwind: {
        TON: {
          withdraw: 0,
          time: 1796569200,
          verified: true,
          requiresMemo: true,
        },
        POLYGON: { withdraw: 0.5, time: 1796569200, verified: true },
        TRON: { withdraw: 3, time: 1796569200, verified: true },
        ETH: { withdraw: 50, time: 1796569200, verified: true },
      },
      satoshitango: {
        TON: {
          withdraw: 0.1,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
          requiresMemo: true,
        },
        POLYGON: {
          withdraw: 0,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
        },
        TRON: {
          withdraw: 0,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
        },
        ETH: {
          withdraw: 0,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
        },
      },
    },
    opportunities: [],
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshot),
    }),
  );

  await page.goto('/finanzas');

  const bestCard = page.locator('.fin-best-card');
  const bestTitle = page.locator('#fin-best-title');
  const backToBestBtn = page.locator('#fin-back-to-best-btn');
  const rows = page.locator('#fin-opps-container tbody tr');

  // Estado inicial: #1 es Brubank con TON Network -> "Mejor vuelta sugerida", botón de retorno oculto
  await expect(bestTitle).toHaveText('Mejor vuelta sugerida');
  await expect(backToBestBtn).toBeHidden();
  await expect(bestCard).toContainText('Brubank');
  await expect(bestCard).toContainText('TON Network');
  await expect(rows.nth(0)).toContainText('Brubank');
  await expect(rows.nth(1)).toContainText('Reba');

  // Al cambiar a TRON (3 USDT), Reba pasa a ser más rentable (#1), pero la tarjeta NO debe saltar a Reba:
  // debe mantenerse en Brubank y cambiar su título a "Vuelta seleccionada".
  await bestCard
    .locator('.fin-networks-panel [data-network-id="TRON"]')
    .click();
  await expect(bestCard).toContainText('Brubank');
  await expect(bestCard).not.toContainText('Reba');
  await expect(bestCard).toContainText('Tron (TRC20)');
  await expect(bestTitle).toHaveText('Vuelta seleccionada');
  await expect(backToBestBtn).toBeVisible();
  await expect(rows.nth(0)).toContainText('Reba');
  await expect(rows.nth(1)).toContainText('Brubank');

  // Incluso con "Solo rentables" activo, cambiar a una red cara que dé pérdida (ETH 50 USDT) tampoco debe saltar de entidad
  await page.locator('#fin-filter-profitable').check();
  await bestCard
    .locator('.fin-networks-panel [data-network-id="ETHEREUM"]')
    .click();
  await expect(bestCard).toContainText('Brubank');
  await expect(bestCard).toContainText('Ethereum (ERC20)');
  await expect(bestTitle).toHaveText('Vuelta seleccionada');
  await expect(backToBestBtn).toBeVisible();

  // Botón "Ver mejor vuelta (#1)" vuelve a la mejor vuelta actual (Reba)
  await backToBestBtn.click();
  await expect(bestCard).toContainText('Reba');
  await expect(bestTitle).toHaveText('Mejor vuelta sugerida');
  await expect(backToBestBtn).toBeHidden();

  // Desactivar "Solo rentables" y seleccionar Brubank desde la tabla usando "Ver vuelta"
  await page.locator('#fin-filter-profitable').uncheck();
  const brubankRow = rows.filter({ hasText: 'Brubank' });
  await expect(brubankRow.locator('.fin-inspect-btn')).toHaveText('Ver vuelta');
  await brubankRow.locator('.fin-inspect-btn').click();
  await expect(bestCard).toContainText('Brubank');
  await expect(bestTitle).toHaveText('Vuelta seleccionada');
  await expect(backToBestBtn).toBeVisible();

  // Volver a elegir TON en Brubank la convierte otra vez en la #1 -> el título vuelve a "Mejor vuelta sugerida"
  await bestCard.locator('.fin-networks-panel [data-network-id="TON"]').click();
  await expect(bestCard).toContainText('Brubank');
  await expect(bestCard).toContainText('TON Network');
  await expect(bestTitle).toHaveText('Mejor vuelta sugerida');
  await expect(backToBestBtn).toBeHidden();
});

test('USDC a la par de USDT en Mercado (vueltas separadas, redes propias, pestañas) y selector USDT/USDC en Estadísticas', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const nowIso = '2026-12-06T15:00:00.000Z';
  const snapshot: MarketSnapshot = {
    fetchedAt: nowIso,
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1620,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: nowIso },
      usdtUsd: { ok: true, status: 'live', updatedAt: nowIso },
      usdtArs: { ok: true, status: 'live', updatedAt: nowIso },
      usdcUsd: { ok: true, status: 'live', updatedAt: nowIso },
      usdcArs: { ok: true, status: 'live', updatedAt: nowIso },
      fees: { ok: true, status: 'live', updatedAt: nowIso },
    },
    officialUsd: [
      {
        slug: 'brubank',
        name: 'Brubank',
        ask: 1620,
        bid: 1600,
        isBank: true,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7',
        marketStatus: 'open',
        lastSeenAt: nowIso,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.brubank.com/',
        quoteTier: 'normal',
        availabilityConfidence: 'confirmed',
      },
    ],
    usdtUsd: [
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1.045,
        totalAsk: 1.045,
        bid: 1.03,
        totalBid: 1.03,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
    ],
    usdtArs: [
      {
        slug: 'satoshitango',
        name: 'SatoshiTango',
        ask: 1750,
        totalAsk: 1750,
        bid: 1730,
        totalBid: 1730,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.satoshitango.com/',
      },
    ],
    usdcUsd: [
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1.015,
        totalAsk: 1.015,
        bid: 1.005,
        totalBid: 1.005,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
    ],
    usdcArs: [
      {
        slug: 'satoshitango',
        name: 'SatoshiTango',
        ask: 1765,
        totalAsk: 1765,
        bid: 1742,
        totalBid: 1742,
        time: 1796569200,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.satoshitango.com/',
      },
    ],
    usdtFees: {
      fiwind: {
        TON: {
          withdraw: 0,
          time: 1796569200,
          verified: true,
          requiresMemo: true,
        },
        POLYGON: { withdraw: 0.5, time: 1796569200, verified: true },
      },
      satoshitango: {
        TON: {
          withdraw: 0.1,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
          requiresMemo: true,
        },
        POLYGON: {
          withdraw: 0,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
        },
      },
    },
    usdcFees: {
      fiwind: {
        POLYGON: { withdraw: 0.5, time: 1796569200, verified: true },
        SOLANA: { withdraw: 0.5, time: 1796569200, verified: true },
      },
      satoshitango: {
        POLYGON: {
          withdraw: 0,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
        },
        SOLANA: {
          withdraw: 0,
          time: 1796569200,
          depositEnabled: true,
          verified: true,
        },
      },
    },
    opportunities: [],
  };

  const baseHistory = createMockHistory();
  const historyWithUsdc: MarketStatisticsSnapshot = {
    ...baseHistory,
    usdcReturns: {
      noP2p: {
        ...baseHistory.returns.noP2p,
        hourly24h: baseHistory.returns.noP2p.hourly24h.map((pt, i) => ({
          ...pt,
          min: Number((3.1 + i * 0.1).toFixed(2)),
          avg: Number((3.5 + i * 0.1).toFixed(2)),
          max: Number((3.9 + i * 0.1).toFixed(2)),
        })),
      },
      withP2p: baseHistory.returns.withP2p,
    },
    prices: {
      ...baseHistory.prices,
      usdcUsd: {
        noP2p: {
          hourly24h: baseHistory.prices.usdtUsd.noP2p.hourly24h.map((pt) => ({
            ...pt,
            min: 1.015,
            avg: 1.018,
            max: 1.022,
          })),
          daily30d: baseHistory.prices.usdtUsd.noP2p.daily30d.map((pt) => ({
            ...pt,
            min: 1.015,
            avg: 1.018,
            max: 1.022,
          })),
        },
        withP2p: baseHistory.prices.usdtUsd.withP2p,
      },
      usdcArs: {
        noP2p: {
          hourly24h: baseHistory.prices.usdtArs.noP2p.hourly24h.map((pt) => ({
            ...pt,
            min: 1742,
            avg: 1748,
            max: 1755,
          })),
          daily30d: baseHistory.prices.usdtArs.noP2p.daily30d.map((pt) => ({
            ...pt,
            min: 1742,
            avg: 1748,
            max: 1755,
          })),
        },
        withP2p: baseHistory.prices.usdtArs.withP2p,
      },
    },
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshot),
    }),
  );
  await page.route('**/api/finanzas/entities*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockEntities()),
    }),
  );
  await page.route('**/api/finanzas/history*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(historyWithUsdc),
    }),
  );

  await page.goto('/finanzas');

  // 1. Mismas entidades generan 2 vueltas separadas (USDC #1 y USDT #2) en Oficial → Cripto
  await page.locator('#fin-circuit-tab-classic').click();
  const bestCard = page.locator('.fin-best-card');
  const rows = page.locator('#fin-opps-container tbody tr');
  await expect(page.locator('#fin-opps-count')).toContainText('2 vueltas');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('.fin-coin-badge')).toHaveText('USDC');
  await expect(rows.nth(1).locator('.fin-coin-badge')).toHaveText('USDT');

  // Tarjeta superior refleja USDC + sus redes (Polygon / Solana), sin TON de USDT
  await expect(bestCard).toContainText('USDC netos');
  await expect(bestCard).toContainText('Red de transferencia USDC');
  await expect(bestCard.locator('[data-network-id="TON"]')).toHaveCount(0);
  await expect(bestCard.locator('[data-network-id="SOLANA"]')).toBeVisible();

  // Seleccionar la vuelta USDT (#2) muestra redes USDT (TON) y mantiene separada la vuelta
  await rows.nth(1).locator('.fin-inspect-btn').click();
  await expect(page.locator('#fin-best-title')).toHaveText(
    'Vuelta seleccionada',
  );
  await expect(bestCard).toContainText('USDT netos');
  await expect(bestCard).toContainText('Red de transferencia USDT');
  await expect(bestCard.locator('[data-network-id="TON"]')).toBeVisible();

  // Cambiar de red dentro de USDT NO cambia la vuelta hacia USDC ni otras entidades
  await bestCard.locator('[data-network-id="POLYGON"]').click();
  await expect(bestCard).toContainText('USDT netos');
  await expect(bestCard).toContainText('Polygon (POL)');

  // 2. Pestañas USDC / USD y USDC / ARS en Cotizaciones de mercado
  await page.getByRole('tab', { name: 'USDC / USD' }).click();
  await expect(page.locator('#fin-table-usdc-usd')).toBeVisible();
  await expect(page.locator('#fin-table-usdc-usd')).toContainText('1.0150');
  await page.getByRole('tab', { name: 'USDC / ARS' }).click();
  await expect(page.locator('#fin-table-usdc-ars')).toBeVisible();
  await expect(page.locator('#fin-table-usdc-ars')).toContainText('1.742,00');

  // 3. Selector USDT / USDC en Estadísticas cambia los gráficos de rendimiento y precios
  await page.locator('.site-header [data-fin-section="historico"]').click();
  await expect(page.locator('#section-historico')).toBeVisible();
  await expect(page.locator('#fin-meta-ret-24h')).toContainText('+0,25 %');
  await expect(page.locator('#fin-price-usdtusd-title')).toContainText(
    'USDT / USD',
  );

  await page.locator('[data-stats-coin="USDC"]').click();
  await expect(page.locator('[data-stats-coin="USDC"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('#fin-meta-ret-24h')).toContainText('+3,10 %');
  await expect(page.locator('#fin-price-usdtusd-title')).toContainText(
    'USDC / USD',
  );
  await expect(page.locator('#fin-meta-price-usdtars')).toContainText(
    '1.742,00',
  );

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }
});

test('simulador manual rápido al final de Mercado: capital independiente y botón Simular vuelta', async ({
  page,
}) => {
  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockSnapshot(1_000_000)),
    }),
  );

  await page.goto('/finanzas');

  const calc = page.locator('#fin-quick-calc');
  await expect(calc).toBeVisible();
  await expect(calc).toContainText('Simulador manual');
  await expect(page.locator('#fin-calc-run')).toHaveText('Simular vuelta');
  await expect(page.locator('#fin-calc-load-best')).toHaveCount(0);

  // Ingresa un capital propio ($ 3.000.000) independiente del capital general ($ 1.000.000) y los 3 precios
  // 3_000_000 / 1640 = 1829.2683 USD -> / 1.062 = 1722.4749 USDT -> - 0.50 = 1721.9749 * 1760 = 3_030_675.74 -> +$ 30.675,74 (+1,02 %)
  await page.locator('#fin-calc-capital').fill('3.000.000');
  await page.locator('#fin-calc-usd-ars').fill('1640');
  await page.locator('#fin-calc-stable-usd').fill('1,062');
  await page.locator('#fin-calc-stable-ars').fill('1760');
  await page.locator('#fin-calc-fee').fill('0,50');
  await page.locator('#fin-calc-run').click();

  const result = page.locator('#fin-calc-result');
  await expect(result).toContainText('+$ 30.675,74');
  await expect(result).toContainText('Rentabilidad: +1,02 %');
  await expect(result).toContainText('3.030.675,74');
  await expect(result).toContainText('Inicial: $ 3.000.000,00');
  await expect(result).toContainText('1.721,97');

  // Cambiar el capital de Mercado arriba a $ 500.000 NO modifica el capital ni el resultado del simulador
  await page.locator('[data-capital-preset="500000"]').click();
  await expect(page.locator('#fin-calc-capital')).toHaveValue('3.000.000');
  await expect(result).toContainText('3.030.675,74');

  // Agregar comisión de venta 0,50 % (ej. SatoshiTango): descuenta $ 15.153,38 y actualiza ganancia neta + equilibrio
  await page.locator('#fin-calc-sell-fee-pct').fill('0,5');
  await expect(result).toContainText('+$ 15.522,36');
  await expect(result).toContainText('Rentabilidad: +0,52 %');
  await expect(result).toContainText('3.015.522,36');
  await expect(result).toContainText('Com. venta: $ 15.153,38');

  // Cambiar al modo directo "1 USD → USDs · ARQ" (0,9456)
  // 1_000_000 / 1640 = 609.7561 USD * 0.9456 = 576.5854 USDs * 1750.68 = 1_009_416.47 -> +$ 9.416,47 (+0,94 %)
  await page.locator('#fin-calc-mode-usd-to-usds').click();
  await expect(page.locator('#fin-calc-mode-usd-to-usds')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('#fin-calc-mode-stable-usd')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(page.locator('#fin-calc-stable-usd-label')).toHaveText(
    'Conversión 1 USD → USDs',
  );
  await expect(page.locator('#fin-calc-stable-ars-label')).toHaveText(
    'USDs / ARS',
  );

  await page.locator('#fin-calc-capital').fill('1.000.000');
  await page.locator('#fin-calc-usd-ars').fill('1640');
  await page.locator('#fin-calc-stable-usd').fill('0,9456');
  await page.locator('#fin-calc-stable-ars').fill('1750,68');
  await page.locator('#fin-calc-sell-fee-pct').fill('');
  await page.locator('#fin-calc-fee').fill('');

  await expect(result).toContainText('+$ 9.416,47');
  await expect(result).toContainText('Rentabilidad: +0,94 %');
  await expect(result).toContainText('1.009.416,47');
  await expect(result).toContainText('576,59');
  await expect(result).toContainText('1 USDs = US$ 1,0575');
  await expect(result).toContainText('Equilibrio USDs / ARS');
  await expect(result).toContainText('$ 1.734,35');

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }
});

test('alertas por WhatsApp: guía Green-API, grupos, reglas personalizables, edición inline, prueba, pausa/reactivación, baja y responsive', async ({
  page,
}) => {
  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockSnapshot(1_000_000)),
    }),
  );

  interface MockPrefs {
    p2pMode: 'with_p2p' | 'without_p2p';
    baseProfitPct: number;
    stepProfitPct: number;
    capitalArs: number;
    quietHoursEnabled: boolean;
    quietStartArt: string;
    quietEndArt: string;
    useMyPlatforms: boolean;
    selectedBanks: string[] | null;
    selectedExchanges: string[] | null;
    enabledPlans: string[];
  }

  interface MockSub {
    id: string;
    label: string;
    provider?: 'green_api' | 'callmebot';
    isGroupChat?: boolean;
    greenApiInstanceId?: string | null;
    maskedPhone: string;
    maskedApiKey: string;
    enabled: boolean;
    createdAt: string;
    preferences: MockPrefs;
    lastAlertState: 'below' | 'above';
    lastAlertTier: number | null;
    lastNotifiedAt: string | null;
    lastNotifiedPct: number | null;
    lastEvent:
      'crossed_above' | 'step_up' | 'still_above' | 'dropped_below' | null;
    lastError: string | null;
  }

  let subscribers: MockSub[] = [];
  let alertsGetCount = 0;
  let lastPostBody: Record<string, unknown> | null = null;
  let lastPatchBody: Record<string, unknown> | null = null;

  await page.route('**/api/finanzas/alerts/green-api/chats', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        chats: [
          {
            id: '120363352639283697@g.us',
            name: 'Arbitraje Equipo',
            isGroup: true,
          },
        ],
      }),
    });
  });

  await page.route('**/api/finanzas/alerts/test', async (route) => {
    const body = route.request().postDataJSON() as { id?: string };
    const sub = subscribers.find((item) => item.id === body.id);
    if (!sub) {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: false,
          error: 'Suscripción no encontrada.',
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, subscriber: sub }),
    });
  });

  await page.route('**/api/finanzas/alerts', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      alertsGetCount += 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          config: {
            capitalArs: 1_000_000,
            baseProfitPct: 0.5,
            stepProfitPct: 0.3,
            includeP2p: true,
            checkIntervalMinutes: 5,
            reminderIntervalMinutes: 60,
            maxSubscribers: 25,
            setupGuideUrl: 'https://console.green-api.com/',
          },
          storageMode: 'kv',
          subscribers,
        }),
      });
      return;
    }

    if (method === 'POST') {
      const body = route.request().postDataJSON() as {
        provider?: 'green_api' | 'callmebot';
        greenApiUrl?: string;
        greenApiInstanceId?: string;
        label?: string;
        phone?: string;
        apiKey?: string;
        preferences?: MockPrefs;
      };
      lastPostBody = body as Record<string, unknown>;
      const cleanKey = (body.apiKey ?? '').trim();
      const provider =
        body.provider === 'callmebot' ? 'callmebot' : 'green_api';
      const isGroup =
        provider === 'green_api' && (body.phone ?? '').endsWith('@g.us');
      const created: MockSub = {
        id: `wa-sub-${subscribers.length + 1}`,
        label: (body.label ?? '').trim(),
        provider,
        isGroupChat: isGroup,
        greenApiInstanceId:
          provider === 'green_api' ? (body.greenApiInstanceId ?? null) : null,
        maskedPhone: isGroup ? 'Grupo ••••3697' : '+5491 ••••5678',
        maskedApiKey: `•••${cleanKey.slice(-3)}`,
        enabled: true,
        createdAt: '2026-12-11T12:00:00.000Z',
        preferences: body.preferences ?? {
          p2pMode: 'with_p2p',
          baseProfitPct: 0.5,
          stepProfitPct: 0.3,
          capitalArs: 1_000_000,
          quietHoursEnabled: false,
          quietStartArt: '23:00',
          quietEndArt: '08:00',
          useMyPlatforms: false,
          selectedBanks: null,
          selectedExchanges: null,
          enabledPlans: [],
        },
        lastAlertState: 'below',
        lastAlertTier: null,
        lastNotifiedAt: null,
        lastNotifiedPct: null,
        lastEvent: null,
        lastError: null,
      };
      subscribers = [...subscribers, created];
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          status: 201,
          subscriber: created,
          welcomeSent: true,
          welcomeError: null,
        }),
      });
      return;
    }

    if (method === 'PATCH') {
      const body = route.request().postDataJSON() as {
        id?: string;
        enabled?: boolean;
        label?: string;
        preferences?: MockPrefs;
      };
      lastPatchBody = body as Record<string, unknown>;
      subscribers = subscribers.map((item) =>
        item.id === body.id
          ? {
              ...item,
              enabled:
                typeof body.enabled === 'boolean' ? body.enabled : item.enabled,
              label: typeof body.label === 'string' ? body.label : item.label,
              preferences: body.preferences ?? item.preferences,
            }
          : item,
      );
      const updated = subscribers.find((item) => item.id === body.id);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, subscriber: updated }),
      });
      return;
    }

    if (method === 'DELETE') {
      const body = route.request().postDataJSON() as { id?: string };
      subscribers = subscribers.filter((item) => item.id !== body.id);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, id: body.id }),
      });
      return;
    }

    await route.continue();
  });

  await page.goto('/finanzas');

  // Al iniciar no hace fetch innecesario hasta abrir el desplegable
  await expect(page.locator('#fin-best-container .fin-kpis')).toBeVisible();
  expect(alertsGetCount).toBe(0);

  // Seleccionar plataformas específicas en "Mis plataformas" (desmarca 1 banco para probar el filtro)
  const platformsDetails = page.locator('.fin-platforms-details').first();
  await platformsDetails.locator('summary').click();
  await page.locator('#fin-banks-list input[value="banco-nacion"]').uncheck();

  const waDetails = page.locator('#fin-wa-details');
  await waDetails.locator('summary').click();
  await expect(waDetails).toHaveJSProperty('open', true);
  await expect.poll(() => alertsGetCount).toBe(1);
  await expect(page.locator('#fin-wa-list')).toContainText(
    'Todavía no hay chats ni grupos adheridos',
  );
  // Sin botón de alta CallMeBot; Green-API es el proveedor por defecto y CallMeBot es opción secundaria
  await expect(page.locator('#fin-wa-open-chat')).toHaveCount(0);
  await expect(page.locator('#fin-wa-provider-greenapi')).toBeChecked();
  await expect(page.locator('#fin-wa-provider-callmebot')).not.toBeChecked();
  await expect(page.locator('#fin-wa-guide-greenapi')).toBeVisible();
  await expect(page.locator('#fin-wa-guide-callmebot')).toBeHidden();
  await expect(page.locator('#fin-wa-greenapi-fields')).toBeVisible();
  await expect(page.locator('#fin-wa-callmebot-fields')).toBeHidden();
  await expect(page.locator('#fin-wa-open-greenapi')).toHaveAttribute(
    'href',
    'https://console.green-api.com/',
  );

  // Alta simple: las reglas personalizadas no están al registrar una nueva alerta
  await expect(page.locator('#fin-wa-form .fin-wa-prefs-fieldset')).toHaveCount(
    0,
  );
  await expect(page.locator('#fin-wa-base-pct')).toHaveCount(0);

  // Buscar grupos en Green-API, seleccionar grupo y adherir (se crea con reglas por defecto)
  await page.locator('#fin-wa-green-instance').fill('710722859607');
  await page.locator('#fin-wa-green-token').fill('tokenLargoDePrueba123456');
  await page.locator('#fin-wa-green-fetch-groups').click();

  await expect(page.locator('#fin-wa-feedback')).toContainText(
    '1 grupos encontrados',
  );
  await page
    .locator('#fin-wa-green-groups-select')
    .selectOption('120363352639283697@g.us');
  await expect(page.locator('#fin-wa-green-chat')).toHaveValue(
    '120363352639283697@g.us',
  );
  await expect(page.locator('#fin-wa-label')).toHaveValue('Arbitraje Equipo');
  await page.locator('#fin-wa-submit').click();

  await expect(page.locator('#fin-wa-feedback')).toContainText(
    'Chat adherido y confirmación enviada por WhatsApp.',
  );
  expect(lastPostBody).toMatchObject({
    greenApiUrl: 'https://api.green-api.com',
    greenApiInstanceId: '710722859607',
    phone: '120363352639283697@g.us',
    apiKey: 'tokenLargoDePrueba123456',
    label: 'Arbitraje Equipo',
    preferences: {
      p2pMode: 'with_p2p',
      baseProfitPct: 0.5,
      stepProfitPct: 0.3,
      capitalArs: 1_000_000,
      quietHoursEnabled: false,
      useMyPlatforms: false,
    },
  });

  const item = page.locator('#fin-wa-list .fin-wa-item');
  await expect(item).toHaveCount(1);
  await expect(item).toContainText('Arbitraje Equipo (Grupo ••••3697)');
  await expect(item).toContainText('Grupo');
  await expect(item).toContainText('#710722859607 · •••456');
  await expect(item).toContainText('Activa');
  await expect(item).toContainText('Con P2P');
  await expect(item).toContainText('≥ +0,50 % (+0,30 %)');
  await expect(item).toContainText('$ 1.000.000');
  await expect(page.locator('#fin-wa-summary')).toContainText('1 activas');

  // Editar reglas personalizadas inline desde Configurar
  await item.getByRole('button', { name: 'Configurar' }).click();
  const editForm = item.locator('.fin-wa-edit-form');
  await expect(editForm).toBeVisible();
  await editForm.locator('input[value="without_p2p"]').check();
  await page.locator('#fin-wa-edit-base-wa-sub-1').fill('0,85');
  await page.locator('#fin-wa-edit-step-wa-sub-1').fill('0,40');
  await page.locator('#fin-wa-edit-capital-wa-sub-1').fill('2.500.000');
  await editForm.locator('input[type="checkbox"]').first().check();
  await page.locator('#fin-wa-edit-qstart-wa-sub-1').fill('23:30');
  await page.locator('#fin-wa-edit-qend-wa-sub-1').fill('07:30');
  await editForm.locator('input[type="checkbox"]').nth(1).check();

  // Cero overflow horizontal con el panel y el editor inline abiertos
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow alertas WhatsApp en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }

  await editForm.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('#fin-wa-feedback')).toContainText(
    'Reglas de alerta actualizadas.',
  );
  expect(lastPatchBody).toMatchObject({
    id: 'wa-sub-1',
    preferences: {
      p2pMode: 'without_p2p',
      baseProfitPct: 0.85,
      stepProfitPct: 0.4,
      capitalArs: 2_500_000,
      quietHoursEnabled: true,
      quietStartArt: '23:30',
      quietEndArt: '07:30',
      useMyPlatforms: true,
      selectedBanks: ['brubank', 'banco-supervielle'],
      selectedExchanges: null,
    },
  });
  await expect(item).toContainText('Solo sin P2P');
  await expect(item).toContainText('≥ +0,85 % (+0,40 %)');
  await expect(item).toContainText('$ 2.500.000');
  await expect(item).toContainText('Silencio 23:30–07:30 ART');
  await expect(item).toContainText(
    'Mis plataformas (2 bcos · Todas habilitadas)',
  );

  // Probar
  await item.getByRole('button', { name: 'Probar' }).click();
  await expect(page.locator('#fin-wa-feedback')).toContainText(
    'Mensaje de prueba enviado por WhatsApp.',
  );

  // Pausar y reactivar
  await item.getByRole('button', { name: 'Pausar' }).click();
  await expect(item).toContainText('Pausada');
  await item.getByRole('button', { name: 'Activar' }).click();
  await expect(item).toContainText('Activa');

  // También se puede adherir un aviso personal por CallMeBot (API key existente) en paralelo
  await page.locator('#fin-wa-provider-callmebot').check();
  await expect(page.locator('#fin-wa-guide-greenapi')).toBeHidden();
  await expect(page.locator('#fin-wa-guide-callmebot')).toBeVisible();
  await expect(page.locator('#fin-wa-guide-callmebot')).toContainText(
    'I allow callmebot to send me messages',
  );
  await expect(page.locator('#fin-wa-open-callmebot-docs')).toHaveAttribute(
    'href',
    'https://www.callmebot.com/blog/free-api-whatsapp-messages/',
  );
  await expect(page.locator('#fin-wa-callmebot-fields')).toBeVisible();
  await expect(page.locator('#fin-wa-greenapi-fields')).toBeHidden();
  await page.locator('#fin-wa-label').fill('Personal Matías');
  await page.locator('#fin-wa-phone').fill('+54 9 11 1234 5678');
  await page.locator('#fin-wa-apikey').fill('987654');
  await page.locator('#fin-wa-submit').click();
  await expect(page.locator('#fin-wa-list .fin-wa-item')).toHaveCount(2);
  await expect(page.locator('#fin-wa-list .fin-wa-item').nth(1)).toContainText(
    'CallMeBot',
  );

  // Responsive sin desbordamiento en 320px/390px/768px/1440px (con guía CallMeBot visible)
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow alertas WhatsApp en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }

  // Volver a Green-API restaura su guía y oculta la de CallMeBot
  await page.locator('#fin-wa-provider-greenapi').check();
  await expect(page.locator('#fin-wa-guide-greenapi')).toBeVisible();
  await expect(page.locator('#fin-wa-guide-callmebot')).toBeHidden();

  // Eliminar ambos
  await page
    .locator('#fin-wa-list .fin-wa-item')
    .nth(1)
    .getByRole('button', { name: 'Eliminar' })
    .click();
  await expect(page.locator('#fin-wa-list .fin-wa-item')).toHaveCount(1);
  await item.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.locator('#fin-wa-list .fin-wa-item')).toHaveCount(0);
  await expect(page.locator('#fin-wa-list')).toContainText(
    'Todavía no hay chats ni grupos adheridos',
  );
});

test('cotizaciones de mercado USD: prioriza CBU / Local antes que P2P e Internacional', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const baseSnapshot = createMockSnapshot();
  const snapshot: MarketSnapshot = {
    ...baseSnapshot,
    usdtUsd: [
      {
        slug: 'intl-barato',
        name: 'Exchange Internacional',
        ask: 1.005,
        totalAsk: 1.005,
        bid: 1.0,
        totalBid: 1.0,
        time: 1796398185,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'international',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://example.com/intl',
      },
      {
        slug: 'binancep2p',
        name: 'Binance P2P',
        ask: 1.03,
        totalAsk: 1.03,
        bid: 1.02,
        totalBid: 1.02,
        time: 1796398185,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'p2p',
        arsWithdrawMethod: 'p2p',
        url: 'https://www.binance.com/',
      },
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1.06,
        totalAsk: 1.06,
        bid: 1.04,
        totalBid: 1.04,
        time: 1796398185,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
    ],
    usdcUsd: [
      {
        slug: 'usdc-intl',
        name: 'USDC Internacional',
        ask: 1.002,
        totalAsk: 1.002,
        bid: 0.998,
        totalBid: 0.998,
        time: 1796398185,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'international',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://example.com/usdc-intl',
      },
      {
        slug: 'fiwind-usdc',
        name: 'Fiwind USDC',
        ask: 1.045,
        totalAsk: 1.045,
        bid: 1.03,
        totalBid: 1.03,
        time: 1796398185,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
    ],
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshot),
    }),
  );
  await page.route('**/api/finanzas/entities*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockEntities()),
    }),
  );
  await page.route('**/api/finanzas/history*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockHistory()),
    }),
  );

  await page.goto('/finanzas');

  await page.getByRole('tab', { name: 'USDT / USD' }).click();
  const usdtRows = page.locator('#fin-table-usdt-usd tbody tr');
  await expect(usdtRows).toHaveCount(3);
  await expect(usdtRows.nth(0)).toContainText('Fiwind');
  await expect(usdtRows.nth(0)).toContainText('CBU / Local');
  await expect(usdtRows.nth(1)).toContainText('Binance P2P');
  await expect(usdtRows.nth(1)).toContainText('P2P');
  await expect(usdtRows.nth(2)).toContainText('Exchange Internacional');
  await expect(usdtRows.nth(2)).toContainText('Internacional');

  await page.getByRole('tab', { name: 'USDC / USD' }).click();
  const usdcRows = page.locator('#fin-table-usdc-usd tbody tr');
  await expect(usdcRows).toHaveCount(2);
  await expect(usdcRows.nth(0)).toContainText('Fiwind USDC');
  await expect(usdcRows.nth(0)).toContainText('CBU / Local');
  await expect(usdcRows.nth(1)).toContainText('USDC Internacional');
  await expect(usdcRows.nth(1)).toContainText('Internacional');
});

test('accesos rápidos de Mercado: checkbox P2P, suscripciones pagas, pausa de Mis plataformas y sin controles obsoletos', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const baseSnapshot = createMockSnapshot();
  const snapshot: MarketSnapshot = {
    ...baseSnapshot,
    officialUsd: [
      ...baseSnapshot.officialUsd,
      {
        slug: 'brubank-ultra',
        name: 'Brubank (Plan Ultra)',
        ask: 1580,
        bid: 1550,
        isBank: true,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7',
        marketStatus: 'open',
        lastSeenAt: baseSnapshot.fetchedAt,
        ageSeconds: 10,
        isStale: false,
        url: 'https://www.brubank.com/',
        quoteTier: 'subscription',
        requiredPlanId: 'brubank-ultra',
        tierLabelEs: 'Plan Ultra',
        tierLabelEn: 'Ultra Plan',
      },
      {
        slug: 'reba',
        name: 'Reba',
        ask: 1605,
        bid: 1580,
        isBank: true,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7',
        marketStatus: 'open',
        lastSeenAt: baseSnapshot.fetchedAt,
        ageSeconds: 15,
        isStale: false,
        url: 'https://www.reba.com.ar/',
      },
      {
        slug: 'galicia-caro',
        name: 'Banco Galicia',
        ask: 1710,
        bid: 1660,
        isBank: true,
        is24x7: true,
        hours: null,
        hoursLabel: '24/7',
        marketStatus: 'open',
        lastSeenAt: baseSnapshot.fetchedAt,
        ageSeconds: 15,
        isStale: false,
        url: 'https://www.galicia.ar/',
      },
    ],
    usdtArs: [
      ...baseSnapshot.usdtArs,
      {
        slug: 'binancep2p',
        name: 'Binance P2P',
        ask: 1805,
        totalAsk: 1805,
        bid: 1790,
        totalBid: 1790,
        time: 1796398185,
        ageSeconds: 15,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'p2p',
        arsWithdrawMethod: 'p2p',
        url: 'https://www.binance.com/',
      },
    ],
    usdtFees: {
      ...baseSnapshot.usdtFees,
      binancep2p: { POLYGON: { withdraw: 0.5, time: 1796398100 } },
    },
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshot),
    }),
  );
  await page.route('**/api/finanzas/entities*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockEntities()),
    }),
  );
  await page.route('**/api/finanzas/history*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockHistory()),
    }),
  );

  await page.goto('/finanzas');

  // Controles obsoletos eliminados y nuevos accesos rápidos presentes
  await expect(page.locator('#fin-filter-operable')).toHaveCount(0);
  await expect(page.locator('#fin-filter-incompatible')).toHaveCount(0);

  const p2pCb = page.getByRole('checkbox', {
    name: 'Incluir P2P',
    exact: true,
  });
  const profitableCb = page.locator('#fin-filter-profitable');
  const subsCb = page.locator('#fin-filter-subscriptions');
  const myPlatformsCb = page.locator('#fin-filter-my-platforms');

  await expect(p2pCb).toBeChecked();
  await expect(profitableCb).not.toBeChecked();
  await expect(subsCb).not.toBeChecked();
  await expect(myPlatformsCb).toBeChecked();

  const bestCard = page.locator('.fin-best-card');
  const oppsBody = page.locator('#fin-opps-container tbody');

  // Estado inicial: Incluir P2P activo y sin suscripciones -> Reba + Binance P2P #1
  await expect(bestCard).toContainText('Reba');
  await expect(bestCard).toContainText('Binance P2P');
  await expect(oppsBody).toContainText('Banco Galicia');

  // Solo rentables (> 0 %) oculta Banco Galicia (pérdida)
  await profitableCb.check();
  await expect(oppsBody).not.toContainText('Banco Galicia');
  await profitableCb.uncheck();

  // Incluir suscripciones pagas habilita Brubank (Plan Ultra) y sincroniza Mis plataformas
  await subsCb.check();
  await expect(bestCard).toContainText('Brubank (Plan Ultra)');
  await expect(
    page.locator('#fin-plans-list input[value="brubank-ultra"]'),
  ).toBeChecked();
  await subsCb.uncheck();
  await expect(bestCard).toContainText('Reba');

  // Desactivar P2P quita las vueltas P2P y persiste tras recargar
  await p2pCb.uncheck();
  await expect(oppsBody).not.toContainText('Binance P2P');
  await expect(bestCard).toContainText('Reba');
  await page.reload();
  await expect(p2pCb).not.toBeChecked();
  await expect(page.locator('#fin-opps-container tbody')).not.toContainText(
    'Binance P2P',
  );

  // Restringir Mis plataformas (quitar Reba) y luego pausar "Solo mis plataformas" sin perder selección
  await page
    .locator('.fin-platforms-details')
    .first()
    .locator('summary')
    .click();
  await page.locator('#fin-banks-list input[value="reba"]').uncheck();
  await expect(bestCard).toContainText('Brubank');
  await expect(bestCard).not.toContainText('Reba');

  await page.locator('#fin-filter-my-platforms').uncheck();
  await expect(page.locator('#fin-platforms-summary')).toContainText(
    'Pausado · todo el mercado',
  );
  await expect(bestCard).toContainText('Reba');

  // Reactivar "Solo mis plataformas" recupera el filtro guardado (sin Reba)
  await page.locator('#fin-filter-my-platforms').check();
  await expect(bestCard).toContainText('Brubank');
  await expect(bestCard).not.toContainText('Reba');

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow accesos rápidos Mercado en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }
});

test('catálogo de entidades pagina de a 10 con Mostrar más, Mostrar menos, reseteo al filtrar y responsive', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const baseCatalog = createMockEntities();
  const template = baseCatalog.entities[0];
  const paginatedEntities = Array.from({ length: 25 }, (_, i) => {
    const num = String(i + 1).padStart(2, '0');
    return {
      ...template,
      id: `entidad-${num}`,
      slug: `entidad-${num}`,
      name: `Entidad Demo ${num}`,
      comparadolarSlugs: [`entidad-${num}`],
    };
  });

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockSnapshot()),
    }),
  );
  await page.route('**/api/finanzas/entities*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ...baseCatalog,
        entities: paginatedEntities,
      }),
    }),
  );
  await page.route('**/api/finanzas/history*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockHistory()),
    }),
  );

  await page.goto('/finanzas');
  await page.locator('.site-header [data-fin-section="entidades"]').click();
  await expect(page.locator('#section-entidades')).toBeVisible();

  const rows = page.locator('#fin-entities-grid details.fin-entity-row');
  const moreWrap = page.locator('#fin-entities-more-wrap');
  const showingEl = page.locator('#fin-entities-showing');
  const loadMoreBtn = page.locator('#fin-entities-load-more');
  const showLessBtn = page.locator('#fin-entities-show-less');

  // Inicial: muestra solo 10 de 25 y el botón Mostrar más indica quedan 15
  await expect(rows).toHaveCount(10);
  await expect(page.locator('#fin-entities-count')).toContainText('25 / 25');
  await expect(moreWrap).toBeVisible();
  await expect(showingEl).toContainText('Mostrando 10 de 25');
  await expect(loadMoreBtn).toBeVisible();
  await expect(loadMoreBtn).toContainText('Mostrar más (quedan 15)');
  await expect(showLessBtn).toBeHidden();

  // Primer clic en Mostrar más -> 20 de 25 y aparece Mostrar menos
  await loadMoreBtn.click();
  await expect(rows).toHaveCount(20);
  await expect(showingEl).toContainText('Mostrando 20 de 25');
  await expect(loadMoreBtn).toContainText('Mostrar más (quedan 5)');
  await expect(showLessBtn).toBeVisible();

  // Segundo clic en Mostrar más -> 25 de 25, oculta Mostrar más y conserva foco en Mostrar menos
  await loadMoreBtn.click();
  await expect(rows).toHaveCount(25);
  await expect(showingEl).toContainText('Mostrando 25 de 25');
  await expect(loadMoreBtn).toBeHidden();
  await expect(showLessBtn).toBeVisible();
  await expect(showLessBtn).toBeFocused();

  // Mostrar menos vuelve a 10 y devuelve el foco a Mostrar más
  await showLessBtn.click();
  await expect(rows).toHaveCount(10);
  await expect(showingEl).toContainText('Mostrando 10 de 25');
  await expect(loadMoreBtn).toBeVisible();
  await expect(loadMoreBtn).toContainText('Mostrar más (quedan 15)');
  await expect(loadMoreBtn).toBeFocused();
  await expect(showLessBtn).toBeHidden();

  // Expandir a 20, filtrar y limpiar búsqueda -> resetea nuevamente a 10
  await loadMoreBtn.click();
  await expect(rows).toHaveCount(20);
  await page.locator('#fin-ent-search').fill('Entidad Demo 24');
  await expect(rows).toHaveCount(1);
  await expect(moreWrap).toBeHidden();
  await page.locator('#fin-ent-search').fill('');
  await expect(rows).toHaveCount(10);
  await expect(moreWrap).toBeVisible();

  // Sin desbordamiento horizontal en móvil y desktop
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow paginación Entidades en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }
});

test('circuitos multi-vuelta en Mercado: Con Dólar, Directas 24/7, Puente 4 pasos, Todas, teclado y responsive', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const nowSec = Math.floor(Date.parse('2026-12-04T18:00:00.000Z') / 1000);
  const base = createMockSnapshot();
  const snapshot: MarketSnapshot = {
    ...base,
    stablecoinSwap: {
      ask: 1.0005,
      bid: 0.9998,
      source: 'binance_spot',
      updatedAt: '2026-12-04T18:00:00.000Z',
    },
    officialUsd: [
      {
        ...base.officialUsd[0],
        slug: 'brubank',
        name: 'Brubank',
        ask: 1620,
        is24x7: true,
        marketStatus: 'open',
        isStale: false,
      },
    ],
    usdtUsd: [
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1.02,
        totalAsk: 1.02,
        bid: 1.01,
        totalBid: 1.01,
        time: nowSec - 10,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
    ],
    usdtArs: [
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1700,
        totalAsk: 1700,
        bid: 1690,
        totalBid: 1690,
        time: nowSec - 10,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
      {
        slug: 'satoshitango',
        name: 'SatoshiTango',
        ask: 1730,
        totalAsk: 1730,
        bid: 1745,
        totalBid: 1745,
        time: nowSec - 10,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.satoshitango.com/',
      },
      {
        slug: 'binancep2p',
        name: 'Binance P2P',
        ask: 1695,
        totalAsk: 1695,
        bid: 1755,
        totalBid: 1755,
        time: nowSec - 10,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'p2p',
        arsWithdrawMethod: 'p2p',
        url: 'https://p2p.binance.com/',
      },
    ],
    usdcUsd: [
      {
        slug: 'fiwind',
        name: 'Fiwind',
        ask: 1.03,
        totalAsk: 1.03,
        bid: 1.02,
        totalBid: 1.02,
        time: nowSec - 10,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.fiwind.io/',
      },
    ],
    usdcArs: [
      {
        slug: 'satoshitango',
        name: 'SatoshiTango',
        ask: 1740,
        totalAsk: 1740,
        bid: 1765,
        totalBid: 1765,
        time: nowSec - 10,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://www.satoshitango.com/',
      },
    ],
    usdtFees: {
      fiwind: {
        TON: {
          withdraw: 0,
          time: nowSec - 10,
          verified: true,
          source: 'official_docs',
        },
        POLYGON: {
          withdraw: 0.5,
          time: nowSec - 10,
          verified: true,
          source: 'official_docs',
        },
      },
      satoshitango: {
        TON: {
          withdraw: 0,
          time: nowSec - 10,
          verified: true,
          source: 'official_docs',
        },
        POLYGON: {
          withdraw: 0.5,
          time: nowSec - 10,
          verified: true,
          source: 'official_docs',
        },
      },
      binance: {
        POLYGON: {
          withdraw: 0.1,
          time: nowSec - 10,
          verified: true,
          source: 'official_api',
        },
      },
      binancep2p: {
        POLYGON: {
          withdraw: 0.1,
          time: nowSec - 10,
          verified: true,
          source: 'official_api',
        },
      },
    },
    usdcFees: {
      fiwind: {
        POLYGON: {
          withdraw: 0.5,
          time: nowSec - 10,
          verified: true,
          source: 'official_docs',
        },
      },
      satoshitango: {
        POLYGON: {
          withdraw: 0.5,
          time: nowSec - 10,
          verified: true,
          source: 'official_docs',
        },
      },
    },
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshot),
    }),
  );
  await page.route('**/api/finanzas/entities*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockEntities()),
    }),
  );
  await page.route('**/api/finanzas/history*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockHistory()),
    }),
  );

  await page.goto('/finanzas');

  const tabClassic = page.locator('#fin-circuit-tab-classic');
  const tabDirect = page.locator('#fin-circuit-tab-direct');
  const tabBridge4 = page.locator('#fin-circuit-tab-bridge4');
  const tabDirectSwap = page.locator('#fin-circuit-tab-direct-swap');
  const tabAll = page.locator('#fin-circuit-tab-all');
  const bestContainer = page.locator('#fin-best-container');
  const oppsBody = page.locator('#fin-opps-container tbody');

  // 1. Por defecto: Todas (primera pestaña) con los 5 nombres claros sin "(24/7)"
  await expect(tabAll).toHaveAttribute('aria-selected', 'true');
  await expect(tabAll).toContainText('Todas');
  await expect(tabClassic).toContainText('Oficial → Cripto');
  await expect(tabDirect).toContainText('Solo Cripto');
  await expect(tabDirect).not.toContainText('(24/7)');
  await expect(tabBridge4).toContainText('Oficial + Swap');
  await expect(tabDirectSwap).toContainText('Solo Cripto + Swap');
  await expect(oppsBody.locator('.fin-circuit-badge').first()).toBeVisible();

  // 2. Teclado ArrowRight desde Todas -> Oficial → Cripto -> Solo Cripto
  await tabAll.focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabClassic).toHaveAttribute('aria-selected', 'true');
  await expect(tabClassic).toBeFocused();
  await expect(bestContainer.locator('.fin-route')).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(tabDirect).toHaveAttribute('aria-selected', 'true');
  await expect(tabDirect).toBeFocused();
  await expect(bestContainer.locator('.fin-route--2')).toBeVisible();

  // Cambiar red en Solo Cripto (sin P2P -> Fiwind -> SatoshiTango TON/POLYGON)
  await page
    .getByRole('checkbox', { name: 'Incluir P2P', exact: true })
    .uncheck();
  await expect(bestContainer).toContainText('Fiwind');
  await expect(bestContainer).toContainText('SatoshiTango');
  await expect(
    bestContainer.locator('.fin-network-option[data-network-id="TON"]'),
  ).toHaveAttribute('aria-pressed', 'true');
  await bestContainer
    .locator('.fin-network-option[data-network-id="POLYGON"]')
    .click();
  await expect(
    bestContainer.locator('.fin-network-option[data-network-id="POLYGON"]'),
  ).toHaveAttribute('aria-pressed', 'true');

  // 3. Oficial + Swap muestra .fin-route--4 con swap y comisión
  await tabBridge4.click();
  await expect(tabBridge4).toHaveAttribute('aria-selected', 'true');
  await expect(bestContainer.locator('.fin-route--4')).toBeVisible();
  await expect(bestContainer).toContainText('Swap');
  await expect(bestContainer).toContainText('fee');

  // 4. Solo Cripto + Swap muestra circuito de 3 pasos con swap y comisión
  await tabDirectSwap.click();
  await expect(tabDirectSwap).toHaveAttribute('aria-selected', 'true');
  await expect(bestContainer.locator('.fin-route')).toBeVisible();
  await expect(bestContainer).toContainText('Swap');
  await expect(bestContainer).toContainText('fee');

  // 5. Todas mezcla badges con los mismos nombres y "Ver vuelta" actualiza el panel superior
  await tabAll.click();
  await expect(tabAll).toHaveAttribute('aria-selected', 'true');
  await expect(oppsBody.locator('.fin-circuit-badge').first()).toBeVisible();
  await expect(oppsBody).toContainText('Oficial → Cripto');
  await expect(oppsBody).toContainText('Solo Cripto');
  await expect(oppsBody).not.toContainText('(24/7)');
  await expect(oppsBody).toContainText('Oficial + Swap');
  await expect(oppsBody).toContainText('Solo Cripto + Swap');
  await expect(
    oppsBody.locator('.fin-coin-badge[data-coin="USDT-USDC"]').first(),
  ).toBeVisible();
  const circuitColors = await oppsBody.evaluate(() => {
    const pick = (c: string) => {
      const el = document.querySelector(
        `#fin-opps-container .fin-circuit-badge[data-circuit="${c}"]`,
      );
      return el ? getComputedStyle(el).color : null;
    };
    return [
      pick('classic'),
      pick('direct_crypto'),
      pick('bridge_4step'),
      pick('direct_swap'),
    ];
  });
  expect(circuitColors.every(Boolean)).toBe(true);
  expect(new Set(circuitColors).size).toBe(4);
  const secondRowBtn = oppsBody
    .locator('tr')
    .nth(1)
    .getByRole('button', { name: 'Ver vuelta' });
  if ((await secondRowBtn.count()) > 0) {
    await secondRowBtn.click();
    await expect(page.locator('#fin-back-to-best-btn')).toBeVisible();
    await page.locator('#fin-back-to-best-btn').click();
    await expect(page.locator('#fin-back-to-best-btn')).toBeHidden();
  }

  // 6. Sin desbordamiento horizontal en 320px/390px/768px/1440px en las 5 pestañas
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const tab of [
      tabAll,
      tabClassic,
      tabDirect,
      tabBridge4,
      tabDirectSwap,
    ]) {
      await tab.click();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `overflow circuito ${await tab.getAttribute('id')} en ${width}px`,
      ).toBeLessThanOrEqual(width);
    }
  }
});

test('modalidad ARQ CBU USD: pestaña dedicada, badge Estimado, ajuste manual en vivo, Todas y responsive', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const nowSec = Math.floor(Date.parse('2026-12-22T10:35:00.000Z') / 1000);
  const base = createMockSnapshot();
  const arqAskUsd = 1751.76 / 1661.83; // ~1.0541 (1 USD ≈ 0,9487 USDs)

  const snapshot: MarketSnapshot = {
    ...base,
    officialUsd: [
      {
        ...base.officialUsd[0],
        slug: 'banco-del-sol',
        name: 'Banco del Sol',
        ask: 1640,
        is24x7: true,
        marketStatus: 'open',
        isStale: false,
      },
    ],
    usdtUsd: [],
    usdtArs: [],
    usdcUsd: [
      {
        slug: 'dolarapp',
        name: 'ARQ',
        ask: arqAskUsd,
        totalAsk: arqAskUsd,
        bid: 0,
        totalBid: 0,
        time: nowSec - 10,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://arqfinance.com/',
        isEstimated: true,
        estimatedRateNoteEs:
          'Estimado vía MEP (~1 USD = 0,9487 USDs) — confirmar en app ARQ antes de transferir',
        estimatedRateNoteEn:
          'Estimated via MEP (~1 USD = 0.9487 USDs) — confirm in ARQ app before transferring',
      },
    ],
    usdcArs: [
      {
        slug: 'dolarapp',
        name: 'ARQ',
        ask: 1755.77,
        totalAsk: 1755.77,
        bid: 1751.76,
        totalBid: 1751.76,
        time: nowSec - 10,
        ageSeconds: 10,
        isStale: false,
        isAging: false,
        hasLiquidity: true,
        usdDepositMethod: 'cbu_ar',
        arsWithdrawMethod: 'cvu_cbu',
        url: 'https://arqfinance.com/',
      },
    ],
    usdtFees: {},
    usdcFees: {
      dolarapp: {
        POLYGON: {
          withdraw: null,
          depositFee: 0,
          withdrawEnabled: false,
          depositEnabled: true,
          verified: true,
          source: 'official_docs',
          time: nowSec,
        },
      },
    },
  };

  await page.route('**/api/finanzas/snapshot*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(snapshot),
    }),
  );
  await page.route('**/api/finanzas/entities*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockEntities()),
    }),
  );
  await page.route('**/api/finanzas/history*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createMockHistory()),
    }),
  );

  await page.goto('/finanzas');

  const tabAll = page.locator('#fin-circuit-tab-all');
  const tabClassic = page.locator('#fin-circuit-tab-classic');
  const arqRateDetails = page.locator('#fin-arq-rate-details');
  const arqRateSummary = page.locator('#fin-arq-rate-summary');
  const arqRateInput = page.locator('#fin-arq-cbu-rate');
  const arqRateReset = page.locator('#fin-arq-cbu-rate-reset');
  const bestContainer = page.locator('#fin-best-container');
  const oppsBody = page.locator('#fin-opps-container tbody');

  // 1. Sin pestaña redundante: queda dentro de Oficial → Cripto y Todas con badge Estimado
  await expect(page.locator('#fin-circuit-tab-arq-cbu')).toHaveCount(0);
  await expect(tabAll).toHaveAttribute('aria-selected', 'true');
  await expect(
    oppsBody.locator('.fin-circuit-badge[data-circuit="classic"]').first(),
  ).toHaveText('Oficial → Cripto');
  await expect(oppsBody.locator('.fin-circuit-main').first()).not.toContainText(
    'Estimado',
  );
  await expect(oppsBody.locator('.fin-circuit-sub').first()).toContainText(
    'Estimado',
  );
  await expect(
    tabClassic.locator('[data-circuit-pill="classic"]'),
  ).toContainText('+1,33 %');
  await expect(arqRateSummary).toContainText('Estimado: 1 USD ≈ 0,9487 USDs');

  // 2. Pestaña Oficial → Cripto muestra el detalle ARQ CBU con Estimado
  await tabClassic.click();
  await expect(tabClassic).toHaveAttribute('aria-selected', 'true');
  await expect(bestContainer).toContainText('Banco del Sol');
  await expect(bestContainer).toContainText('ARQ');
  await expect(bestContainer).not.toContainText('ARQ (DolarApp)');
  await expect(bestContainer).toContainText('Estimado');
  await expect(bestContainer).toContainText('1 USD ≈ 0,9487 USDs');
  await expect(bestContainer).toContainText('+1,33 %');

  // 3. Abrir ajuste opcional en Parámetros, ingresar 0,9456 -> Manual y +1,00 %
  await arqRateDetails.locator('summary').click();
  await arqRateInput.fill('0,9456');
  await expect(arqRateReset).toBeVisible();
  await expect(arqRateSummary).toContainText('Manual: 1 USD = 0,9456 USDs');
  await expect(bestContainer).toContainText('Manual');
  await expect(bestContainer).toContainText('1 USD = 0,9456 USDs');
  await expect(oppsBody.locator('.fin-circuit-main').first()).not.toContainText(
    'Manual',
  );
  await expect(oppsBody.locator('.fin-circuit-sub').first()).toContainText(
    'Manual',
  );
  // 1_000_000 / 1640 * 0.9456 * 1751.76 = 1_010_039.18 -> +1,00 %
  await expect(bestContainer).toContainText('+1,00 %');

  // 4. Reset vuelve a Estimado (+1,33 %)
  await arqRateReset.click();
  await expect(arqRateReset).toBeHidden();
  await expect(arqRateSummary).toContainText('Estimado: 1 USD ≈ 0,9487 USDs');
  await expect(bestContainer).toContainText('Estimado');
  await expect(bestContainer).toContainText('+1,33 %');

  // 5. En Cotizaciones de mercado -> USDC / USD figura como CBU / Local + Estimado
  await page.locator('[data-market-tab="usdc-usd"]').click();
  const usdcUsdTable = page.locator('#fin-table-usdc-usd');
  await expect(usdcUsdTable).toContainText('ARQ');
  await expect(usdcUsdTable).not.toContainText('ARQ (DolarApp)');
  await expect(usdcUsdTable).toContainText('CBU / Local');
  await expect(usdcUsdTable).toContainText('Estimado');
  await expect(usdcUsdTable).toContainText('1 USD ≈ 0,9487 USDs');

  // 6. Cero desbordamiento horizontal en 320px/390px/768px/1440px
  await arqRateInput.fill('0,9456');
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `overflow ARQ CBU en ${width}px`,
    ).toBeLessThanOrEqual(width);
  }
});
