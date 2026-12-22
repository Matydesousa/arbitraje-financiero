import { test, expect } from '@playwright/test';
import {
  applyNetworkOverrideToOpportunity,
  bucketVolumeUsdt,
  computeArbitrageOpportunities,
  evaluateBuenosAiresMarketStatus,
  evaluateSingleArbitrageRoute,
  isArqCbuOpportunity,
  isOfficialUsdQuoteStale,
  resolveCryptoTransfer,
  sortCryptoQuotes,
  sortOfficialUsdQuotes,
} from '../src/lib/finanzas/arbitrage';
import {
  applyNetworkOverrideToDirectOpportunity,
  buildUnifiedArbitrageRanking,
  computeBridge4StepOpportunities,
  computeDirectCryptoOpportunities,
  computeDirectCryptoSwapOpportunities,
} from '../src/lib/finanzas/multi-circuit';
import {
  mergeUsdtFeesSources,
  normalizeNetworkId,
  parseBitgetUsdtChains,
  parseCriptoYaUsdcFees,
  parseCriptoYaUsdtFees,
  parseFeeNumber,
  parseKucoinUsdtChains,
} from '../src/lib/finanzas/networks';
import {
  applyOfficialUsdUserOverrides,
  classifyCryptoQuoteTier,
  classifyQuoteTier,
  discoverSubscriptionPlans,
  enrichOfficialUsdQuote,
} from '../src/lib/finanzas/official-usd-rules';
import {
  getExchangeMeta,
  resolveBaseExchangeSlug,
} from '../src/lib/finanzas/platforms';
import {
  buildRegulatoryRules,
  filterEntities,
  mergeLiveEntityCatalog,
  resolvePrimaryRowLimits,
} from '../src/lib/finanzas/entities-catalog';
import {
  formatArs,
  formatBuenosAiresDateTime,
  formatPct,
  parseArgentineNumber,
  parseDecimalInput,
} from '../src/lib/finanzas/format';
import {
  appendStatsSampleAndRollup,
  buildMarketStatisticsSnapshot,
  buildStatsSampleFromMarket,
  toBuenosAiresDateKey,
  type StatsLiveState,
} from '../src/lib/finanzas/history';
import { computeHotEntitiesRanking } from '../src/lib/finanzas/hot-ranking';
import {
  applyDirectSpotArsEnrichment,
  mergeComparaDolarCryptoArs,
  mergeOfficialUsdWithBancostodos,
  parseBinanceSpotBookTickers,
  parseBitsoTicker,
  parseRipioTradeTickers,
} from '../src/lib/finanzas/market-enrichment';
import {
  applyArqCbuUsdEstimatedEnrichment,
  applyArqDualStablecoinEnrichment,
  applyBinanceP2pArsSanitization,
  applyLocalArP2pUsdSanitization,
  extractReferenceMepBid,
  parseBinanceP2pLocalArsPrice,
  parseBinanceP2pLocalUsdPrice,
  parseBybitP2pLocalArsPrice,
  parseBybitP2pLocalUsdPrice,
} from '../src/lib/finanzas/p2p-usd';
import {
  DEFAULT_WHATSAPP_ALERT_PREFERENCES,
  ALERT_REMINDER_INTERVAL_MS,
  DEFAULT_FINANZAS_PAGE_URL,
  GREEN_API_DEFAULT_URL,
  buildCallMeBotUrl,
  buildGreenApiGetContactsUrl,
  buildGreenApiSendMessageUrl,
  computeProfitTier,
  evaluateSubscriberAlert,
  formatWhatsappAlertMessage,
  haveAlertEvaluationRulesChanged,
  isCallMeBotResponseOk,
  isGreenApiResponseOk,
  isWithinQuietHoursArt,
  maskApiKey,
  maskGreenApiTarget,
  maskWhatsappPhone,
  normalizeAlertPreferences,
  normalizeCallMeBotApiKey,
  normalizeGreenApiChatId,
  normalizeGreenApiInstanceId,
  normalizeGreenApiToken,
  normalizeGreenApiUrl,
  normalizeWhatsappPhone,
  resolveFinanzasPageUrl,
  selectBestAlertOpportunities,
  selectBestAlertOpportunitiesForPreferences,
  toPublicAlertSubscriber,
  validateAlertPreferencesInput,
} from '../src/lib/finanzas/alerts';
import type {
  ArbitrageOpportunity,
  CryptoQuote,
  MarketSnapshot,
  OfficialUsdQuote,
  UsdtFeesMap,
  WhatsappAlertSubscriber,
} from '../src/lib/finanzas/types';
import {
  addAlertSubscriber,
  deleteAlertSubscriber,
  dispatchWhatsappAlertsForSnapshot,
  getWhatsappAlertsPayload,
  listGreenApiGroups,
  sendTestAlertToSubscriber,
  updateAlertSubscriber,
} from '../worker/alerts-service';
import type { KVNamespaceLike, WorkerEnv } from '../worker/env';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionToken,
  isAuthConfigured,
  isSameOriginRequest,
  verifyPassword,
  verifySessionToken,
} from '../worker/auth';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordFailedLogin,
  resetRateLimitStoreForTests,
} from '../worker/rate-limit';

function makeBank(overrides: Partial<OfficialUsdQuote> = {}): OfficialUsdQuote {
  return {
    slug: 'brubank',
    name: 'Brubank',
    ask: 1630,
    bid: 1600,
    isBank: true,
    is24x7: true,
    hours: null,
    hoursLabel: '24/7',
    marketStatus: 'open',
    lastSeenAt: '2026-12-04T15:00:00.000Z',
    ageSeconds: 20,
    isStale: false,
    url: 'https://www.brubank.com/',
    ...overrides,
  };
}

function makeCrypto(overrides: Partial<CryptoQuote> = {}): CryptoQuote {
  return {
    slug: 'fiwind',
    name: 'Fiwind',
    ask: 1.055,
    totalAsk: 1.06,
    bid: 1.045,
    totalBid: 1.04,
    time: 1796399000,
    ageSeconds: 15,
    isStale: false,
    isAging: false,
    hasLiquidity: true,
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
    url: 'https://www.fiwind.io/',
    ...overrides,
  };
}

test('motor de arbitraje: calcula circuito ARS → USD → USDT → ARS sin doble comisión', () => {
  const bank = makeBank({ slug: 'icbc', name: 'ICBC', ask: 1600 });
  const fiwindUsd = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    ask: 1.05,
    totalAsk: 1.06,
  });
  const fiwindArs = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    bid: 1760,
    totalBid: 1750,
  });
  const letsbitArs = makeCrypto({
    slug: 'letsbit',
    name: "Let'sBit",
    bid: 1755,
    totalBid: 1755,
  });
  const fees: UsdtFeesMap = {
    fiwind: {
      POLYGON: { withdraw: 0.5, time: 1796399000 },
      TRON: { withdraw: 3, time: 1796399000 },
    },
    letsbit: {
      POLYGON: { withdraw: 0.5, time: 1796399000 },
      TRON: { withdraw: 2, time: 1796399000 },
    },
  };

  const results = computeArbitrageOpportunities({
    officialUsd: [bank],
    usdtUsd: [fiwindUsd],
    usdtArs: [fiwindArs, letsbitArs],
    usdtFees: fees,
    options: { capitalArs: 1_600_000 },
  });

  expect(results).toHaveLength(2);

  const samePlatform = results.find((r) => r.sellUsdt.slug === 'fiwind')!;
  expect(samePlatform.usdAcquired).toBeCloseTo(1000, 6);
  expect(samePlatform.usdtAcquiredGross).toBeCloseTo(1000 / 1.06, 6);
  expect(samePlatform.withdrawFeeUsdt).toBe(0);
  expect(samePlatform.additionalCostsArs).toBe(0);
  expect(samePlatform.finalArs).toBeCloseTo((1000 / 1.06) * 1750, 2);
  expect(samePlatform.cryptoTransferType).toBe('same_platform');

  const crossPlatform = results.find((r) => r.sellUsdt.slug === 'letsbit')!;
  expect(crossPlatform.cryptoTransferType).toBe('onchain');
  expect(crossPlatform.transferNetwork).toBe('POLYGON');
  expect(crossPlatform.withdrawFeeUsdt).toBe(0.5);
  expect(crossPlatform.usdtNet).toBeCloseTo(1000 / 1.06 - 0.5, 6);
  expect(crossPlatform.additionalCostsArs).toBeCloseTo(0.5 * 1755, 2);
  expect(crossPlatform.finalArs).toBeCloseTo((1000 / 1.06 - 0.5) * 1755, 2);
  // Debe estar ordenado por rentabilidad descendente.
  expect(results[0].profitPct).toBeGreaterThanOrEqual(results[1].profitPct);
});

test('motor de arbitraje: detecta transferencias internas, excluye sin liquidez y filtra plataformas', () => {
  const bank1 = makeBank({ slug: 'brubank', name: 'Brubank', ask: 1620 });
  const bank2 = makeBank({
    slug: 'banco-nacion',
    name: 'Banco Nación',
    ask: 1600,
    is24x7: false,
    marketStatus: 'closed',
    hoursLabel: '10:00–17:00 ART',
  });
  const staleBank = makeBank({
    slug: 'banco-stale',
    name: 'Banco Viejo',
    ask: 1500,
    isStale: true,
  });

  const buyInternal = makeCrypto({
    slug: 'lemoncash',
    name: 'Lemon Cash',
    totalAsk: 1.05,
    usdDepositMethod: 'cbu_ar',
  });
  const sellInternal = makeCrypto({
    slug: 'lemoncashp2p',
    name: 'Lemon P2P',
    totalBid: 1750,
    arsWithdrawMethod: 'p2p',
  });
  const noLiquidity = makeCrypto({
    slug: 'okexp2p',
    name: 'OKX P2P',
    totalAsk: 0,
    hasLiquidity: false,
    usdDepositMethod: 'p2p',
  });

  const transfer = resolveCryptoTransfer('lemoncash', 'lemoncashp2p', {});
  expect(transfer).toMatchObject({
    type: 'internal',
    network: 'Interna',
    feeUsdt: 0,
    compatible: true,
  });

  const operableOnly = computeArbitrageOpportunities({
    officialUsd: [bank1, bank2, staleBank],
    usdtUsd: [buyInternal, noLiquidity],
    usdtArs: [sellInternal],
    usdtFees: {},
    options: { capitalArs: 1_000_000, onlyOperableNow: true },
  });
  expect(operableOnly).toHaveLength(1);
  expect(operableOnly[0].bank.slug).toBe('brubank');

  const filteredByAccount = computeArbitrageOpportunities({
    officialUsd: [bank1, bank2],
    usdtUsd: [buyInternal],
    usdtArs: [sellInternal],
    usdtFees: {},
    options: {
      capitalArs: 1_000_000,
      onlyOperableNow: false,
      selectedBanks: ['banco-nacion'],
      selectedExchanges: ['lemoncash', 'lemoncashp2p'],
    },
  });
  expect(filteredByAccount).toHaveLength(1);
  expect(filteredByAccount[0].bank.slug).toBe('banco-nacion');
  expect(filteredByAccount[0].hasClosedMarket).toBe(true);

  const emptySelection = computeArbitrageOpportunities({
    officialUsd: [bank1, bank2],
    usdtUsd: [buyInternal],
    usdtArs: [sellInternal],
    usdtFees: {},
    options: {
      capitalArs: 1_000_000,
      selectedBanks: [],
      selectedExchanges: [],
    },
  });
  expect(emptySelection).toHaveLength(0);
});

test('ordenamiento de cotizaciones de mercado: abiertos primero, desactualizados al final y modo Mejores precios', () => {
  const bOpenExpensive = makeBank({
    slug: 'brubank',
    name: 'Brubank',
    ask: 1645,
    marketStatus: 'open',
    isStale: false,
  });
  const bClosedMid = makeBank({
    slug: 'bna',
    name: 'Banco Nación',
    ask: 1630,
    marketStatus: 'closed',
    isStale: false,
  });
  const bStaleCheap = makeBank({
    slug: 'supervielle',
    name: 'Banco Supervielle',
    ask: 1575.5,
    marketStatus: 'closed',
    isStale: true,
  });

  const defaultBankOrder = sortOfficialUsdQuotes(
    [bStaleCheap, bClosedMid, bOpenExpensive],
    false,
  );
  expect(defaultBankOrder.map((b) => b.slug)).toEqual([
    'brubank',
    'bna',
    'supervielle',
  ]);

  const bestPriceBankOrder = sortOfficialUsdQuotes(
    [bStaleCheap, bClosedMid, bOpenExpensive],
    true,
  );
  expect(bestPriceBankOrder.map((b) => b.slug)).toEqual([
    'supervielle',
    'bna',
    'brubank',
  ]);

  const cStaleCheap = makeCrypto({
    slug: 'stale-ex',
    name: 'Stale Ex',
    totalAsk: 1.01,
    totalBid: 1800,
    isStale: true,
    hasLiquidity: true,
  });
  const cFresh = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalAsk: 1.06,
    totalBid: 1750,
    isStale: false,
    hasLiquidity: true,
  });
  const cNoLiq = makeCrypto({
    slug: 'noliq',
    name: 'Sin Liq',
    totalAsk: 0,
    totalBid: 0,
    isStale: false,
    hasLiquidity: false,
  });

  expect(
    sortCryptoQuotes([cStaleCheap, cNoLiq, cFresh], 'usd', false).map(
      (c) => c.slug,
    ),
  ).toEqual(['fiwind', 'stale-ex', 'noliq']);
  expect(
    sortCryptoQuotes([cStaleCheap, cNoLiq, cFresh], 'usd', true).map(
      (c) => c.slug,
    ),
  ).toEqual(['stale-ex', 'fiwind', 'noliq']);
  expect(
    sortCryptoQuotes([cStaleCheap, cNoLiq, cFresh], 'ars', true).map(
      (c) => c.slug,
    ),
  ).toEqual(['stale-ex', 'fiwind', 'noliq']);
});

test('ordenamiento de cotizaciones cripto USD: prioriza CBU / Local sobre P2P e Internacional', () => {
  const cbuExpensive = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalAsk: 1.06,
    totalBid: 1740,
    usdDepositMethod: 'cbu_ar',
    isStale: false,
    hasLiquidity: true,
  });
  const cbuCheap = makeCrypto({
    slug: 'decrypto',
    name: 'Decrypto',
    totalAsk: 1.05,
    totalBid: 1735,
    usdDepositMethod: 'cbu_ar',
    isStale: false,
    hasLiquidity: true,
  });
  const cbuSubscription = makeCrypto({
    slug: 'plan-ultra-usd',
    name: 'Exchange Ultra',
    totalAsk: 1.01,
    totalBid: 1795,
    usdDepositMethod: 'cbu_ar',
    quoteTier: 'subscription',
    requiredPlanId: 'ultra-plan',
    isStale: false,
    hasLiquidity: true,
  });
  const p2pMid = makeCrypto({
    slug: 'binancep2p',
    name: 'Binance P2P',
    totalAsk: 1.03,
    totalBid: 1760,
    usdDepositMethod: 'p2p',
    isStale: false,
    hasLiquidity: true,
  });
  const intlCheapest = makeCrypto({
    slug: 'intl-cheap',
    name: 'Intl Cheap',
    totalAsk: 1.001,
    totalBid: 1785,
    usdDepositMethod: 'international',
    isStale: false,
    hasLiquidity: true,
  });
  const cbuStale = makeCrypto({
    slug: 'cbu-stale',
    name: 'CBU Stale',
    totalAsk: 1.005,
    totalBid: 1790,
    usdDepositMethod: 'cbu_ar',
    isStale: true,
    hasLiquidity: true,
  });
  const intlStale = makeCrypto({
    slug: 'intl-stale',
    name: 'Intl Stale',
    totalAsk: 0.999,
    totalBid: 1800,
    usdDepositMethod: 'international',
    isStale: true,
    hasLiquidity: true,
  });
  const noLiq = makeCrypto({
    slug: 'noliq',
    name: 'Sin Liq',
    totalAsk: 0,
    totalBid: 0,
    usdDepositMethod: 'cbu_ar',
    isStale: false,
    hasLiquidity: false,
  });

  const input = [
    noLiq,
    intlCheapest,
    intlStale,
    p2pMid,
    cbuSubscription,
    cbuStale,
    cbuExpensive,
    cbuCheap,
  ];

  // Modo estándar (USD): CBU / Local vigentes elegibles -> CBU plan faltante -> P2P -> Internacional -> Stale (CBU antes que Intl) -> Sin liquidez
  expect(sortCryptoQuotes(input, 'usd', false, []).map((c) => c.slug)).toEqual([
    'decrypto',
    'fiwind',
    'plan-ultra-usd',
    'binancep2p',
    'intl-cheap',
    'cbu-stale',
    'intl-stale',
    'noliq',
  ]);

  // Con plan habilitado, el CBU del plan sube al tope de CBU / Local
  expect(
    sortCryptoQuotes(input, 'usd', false, ['ultra-plan']).map((c) => c.slug),
  ).toEqual([
    'plan-ultra-usd',
    'decrypto',
    'fiwind',
    'binancep2p',
    'intl-cheap',
    'cbu-stale',
    'intl-stale',
    'noliq',
  ]);

  // Modo Mejores precios (USD): orden estricto por menor totalAsk sin priorizar método ni vigencia
  expect(sortCryptoQuotes(input, 'usd', true, []).map((c) => c.slug)).toEqual([
    'intl-stale',
    'intl-cheap',
    'cbu-stale',
    'plan-ultra-usd',
    'binancep2p',
    'decrypto',
    'fiwind',
    'noliq',
  ]);

  // En ARS: no aplica prioridad de usdDepositMethod; ordena por vigencia/plan y mayor totalBid
  expect(sortCryptoQuotes(input, 'ars', false, []).map((c) => c.slug)).toEqual([
    'intl-cheap',
    'binancep2p',
    'fiwind',
    'decrypto',
    'plan-ultra-usd',
    'intl-stale',
    'cbu-stale',
    'noliq',
  ]);
});

test('horarios de Buenos Aires y bucketing de volumen USDT', () => {
  // 2026-12-04 14:00:00Z = 11:00 ART (viernes abierto)
  const fridayMorning = Date.parse('2026-12-04T14:00:00.000Z');
  expect(
    evaluateBuenosAiresMarketStatus(
      false,
      { open: '10:00', close: '17:00' },
      fridayMorning,
    ).status,
  ).toBe('open');

  // 2026-12-04 21:00:00Z = 18:00 ART (viernes cerrado)
  const fridayEvening = Date.parse('2026-12-04T21:00:00.000Z');
  expect(
    evaluateBuenosAiresMarketStatus(
      false,
      { open: '10:00', close: '17:00' },
      fridayEvening,
    ).status,
  ).toBe('closed');

  // 2026-12-05 14:00:00Z = 11:00 ART (sábado cerrado salvo 24x7)
  const saturday = Date.parse('2026-12-05T14:00:00.000Z');
  expect(
    evaluateBuenosAiresMarketStatus(
      false,
      { open: '10:00', close: '17:00' },
      saturday,
    ).status,
  ).toBe('closed');
  expect(evaluateBuenosAiresMarketStatus(true, null, saturday).status).toBe(
    'open',
  );

  expect(bucketVolumeUsdt(5)).toBe(10);
  expect(bucketVolumeUsdt(623)).toBe(600);
  expect(bucketVolumeUsdt(2340)).toBe(2300);
});

test('formateo argentino y parseo de montos', () => {
  expect(formatArs(1234567.89)).toContain('1.234.567,89');
  expect(formatPct(1.25)).toBe('+1,25 %');
  expect(formatPct(-0.5)).toBe('-0,50 %');
  expect(formatBuenosAiresDateTime('2026-12-04T15:00:00.000Z')).toContain(
    '12:00:00 ART',
  );
  expect(parseArgentineNumber('1.500.000')).toBe(1_500_000);
  expect(parseArgentineNumber('1.500.000,50')).toBe(1_500_000.5);
  expect(parseArgentineNumber('250000')).toBe(250_000);
  expect(parseArgentineNumber('abc')).toBeNull();
  expect(parseDecimalInput('1,062', { singleSepAsDecimal: true })).toBe(1.062);
  expect(parseDecimalInput('1.062', { singleSepAsDecimal: true })).toBe(1.062);
  expect(parseDecimalInput('0,50', { singleSepAsDecimal: true })).toBe(0.5);
  expect(
    parseDecimalInput('0', { allowZero: true, singleSepAsDecimal: true }),
  ).toBe(0);
  expect(parseDecimalInput('0', { allowZero: false })).toBeNull();
});

test('autenticación Worker: contraseña, tokens HMAC, cookies seguras y origen', async () => {
  const env = {
    FINANZAS_PASSWORD: 'clave-super-secreta-2026',
    FINANZAS_SESSION_SECRET: '0123456789abcdef0123456789abcdef',
    FINANZAS_SESSION_TTL_SECONDS: '3600',
  };

  expect(isAuthConfigured(env)).toBe(true);
  expect(
    isAuthConfigured({
      FINANZAS_PASSWORD: 'x',
      FINANZAS_SESSION_SECRET: 'short',
    }),
  ).toBe(false);

  expect(await verifyPassword('clave-super-secreta-2026', env)).toBe(true);
  expect(await verifyPassword('otra-clave', env)).toBe(false);
  expect(await verifyPassword('', env)).toBe(false);

  const now = 1_796_400_000_000;
  const { token, expiresAt, ttlSeconds } = await createSessionToken(env, now);
  expect(ttlSeconds).toBe(3600);
  expect(expiresAt).toBe(now + 3600 * 1000);

  const validCheck = await verifySessionToken(token, env, now + 60_000);
  expect(validCheck).toEqual({ valid: true, expiresAt });

  const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
  expect(await verifySessionToken(tampered, env, now + 60_000)).toEqual({
    valid: false,
  });

  const expiredCheck = await verifySessionToken(token, env, now + 3601 * 1000);
  expect(expiredCheck).toEqual({ valid: false });

  const httpsCookie = buildSessionCookie(token, true, 3600);
  expect(httpsCookie).toContain('__Host-finanzas_session=');
  expect(httpsCookie).toContain('HttpOnly');
  expect(httpsCookie).toContain('Secure');
  expect(httpsCookie).toContain('SameSite=Strict');

  const clearCookie = buildClearSessionCookie(true);
  expect(clearCookie).toContain('__Host-finanzas_session=');
  expect(clearCookie).toContain('Max-Age=0');

  expect(
    isSameOriginRequest(
      new Request('https://portfolio.matydesousa.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { Origin: 'https://portfolio.matydesousa.workers.dev' },
      }),
    ),
  ).toBe(true);
  expect(
    isSameOriginRequest(
      new Request('https://portfolio.matydesousa.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { Origin: 'https://evil.example' },
      }),
    ),
  ).toBe(false);
});

test('rate limit: bloquea tras 5 intentos fallidos y limpia al ingresar', async () => {
  resetRateLimitStoreForTests();
  const baseNow = 1_796_400_000_000;
  const ip = '203.0.113.10';

  for (let i = 1; i <= 5; i++) {
    const before = await checkLoginRateLimit(ip, baseNow + i * 1000);
    expect(before.allowed).toBe(true);
    const after = await recordFailedLogin(ip, baseNow + i * 1000);
    expect(after.remaining).toBe(5 - i);
  }

  const sixth = await checkLoginRateLimit(ip, baseNow + 10_000);
  expect(sixth.allowed).toBe(false);
  expect(sixth.retryAfterSeconds).toBeGreaterThan(0);

  await clearLoginFailures(ip);
  const afterClear = await checkLoginRateLimit(ip, baseNow + 11_000);
  expect(afterClear.allowed).toBe(true);
});

test('catálogo de entidades: fusiona fuentes reales, preserva límites personalizados y filtra', () => {
  const updatedAt = '2026-12-04T18:00:00.000Z';
  const entities = mergeLiveEntityCatalog({
    usdProviders: [
      {
        slug: 'brubank-ultra',
        prettyName: 'Brubank',
        isBank: true,
        is24x7: true,
        usdType: 'Oficial',
        conditions: 'Solo para clientes Ultra',
        url: 'https://www.brubank.com/?ref=comparadolar',
      },
      {
        slug: 'banco-nuevo-test',
        prettyName: 'Banco Nuevo Test',
        isBank: true,
        is24x7: false,
        usdType: 'Oficial',
        url: 'https://www.banconuevotest.com.ar/',
      },
    ],
    usdtProviders: [
      {
        slug: 'fiwind-cripto',
        prettyName: 'Fiwind',
        is24x7: true,
        url: 'https://www.fiwind.io/',
      },
      {
        slug: 'pluscrypto',
        prettyName: 'Plus Crypto',
        is24x7: true,
        url: 'https://plus.com.ar/',
      },
      {
        slug: 'saldoar',
        prettyName: 'SaldoAR',
        is24x7: true,
        url: 'https://saldo.com.ar/',
      },
    ],
    usdcSlugs: ['fiwind-cripto'],
    btcSlugs: ['fiwind-cripto'],
    ethSlugs: ['fiwind-cripto'],
    criptoyaUsdSlugs: ['fiwind', 'binance'],
    criptoyaArsSlugs: ['fiwind', 'binance', 'saldo', 'exchange-nuevo'],
    usdtFees: {
      fiwind: { POLYGON: { withdraw: 0.5, time: 1796400000 } },
      arq: { POLYGON: { withdraw: 0, time: 1796400000 } },
    },
    uvaValue: 2229.3,
    enrichment: {
      binanceUsdtArs: {
        minQty: '1.0',
        maxQty: '900000',
        minNotional: '2000',
        maxNotional: '900000000',
      },
    },
    updatedAt,
  });

  const binance = entities.find((e) => e.id === 'binance')!;
  expect(binance.apiEnriched).toBe(true);
  expect(binance.limits.perOperation.status).toBe('api_live');
  expect(binance.limits.perOperation.valueEs).toContain('2000');

  const brubank = entities.find((e) => e.id === 'brubank')!;
  expect(brubank.is24x7).toBe(false);
  expect(brubank.hoursLabel).toBe('06:00–00:00 ART');
  expect(brubank.limits.perOperation.status).toBe('personalized');
  expect(brubank.limits.weekly.status).toBe('not_published');
  expect(brubank.limits.daily.sourceKind).toBe('bcra_normative');
  expect(brubank.limits.daily.shortEs).toContain('US$ 12.5k');
  expect(brubank.limits.monthly.shortEs).toContain('Ilimitado');
  expect(brubank.conditionsEs).toContain('Ultra');

  const fiwind = entities.find((e) => e.id === 'fiwind')!;
  expect(fiwind.limits.monthly.shortEs).toContain('US$ 4.500');
  expect(fiwind.limits.monthly.valueEs).toContain('4.500');
  expect(fiwind.limits.annual.shortEs).toContain('US$ 12.500');

  const belo = entities.find((e) => e.id === 'belo')!;
  expect(belo.limits.daily.shortEs).toContain('US$ 5.000');
  expect(belo.limits.monthly.shortEs).toContain('US$ 100.000');
  expect(belo.limits.annual.shortEs).toContain('US$ 100.000');

  const bybit = entities.find((e) => e.id === 'bybit')!;
  expect(bybit.limits.daily.shortEs).toContain('1.000.000 USDT');
  expect(bybit.limits.monthly.shortEs).toContain('Ilimitado');

  // Entidades auditadas: valores verificados o marcados como personalizados sin suposiciones
  expect(
    entities.find((e) => e.id === 'cryptomkt')!.limits.monthly.shortEs,
  ).toContain('US$ 850');
  const grabrfi = entities.find((e) => e.id === 'grabrfi')!;
  expect(grabrfi.limits.daily.shortEs).toContain('US$ 5.000 ret. / 2k dep.');
  expect(grabrfi.limits.monthly.shortEs).toContain(
    'US$ 20.000 ret. / 15k dep.',
  );
  expect(grabrfi.limits.annual.shortEs).toContain('US$ 180.000');

  const wallbit = entities.find((e) => e.id === 'wallbit')!;
  expect(wallbit.limits.daily.shortEs).toContain('US$ 3.000 ret. / 6k dep.');
  expect(wallbit.limits.monthly.shortEs).toContain('US$ 10.000 ret. / 6k dep.');

  const global66 = entities.find((e) => e.id === 'global66')!;
  expect(global66.limits.perOperation.valueEs).toContain('30.000');
  expect(global66.limits.monthly.shortEs).toContain('Ilimitado');

  expect(
    entities.find((e) => e.id === 'vitawallet')!.limits.monthly.shortEs,
  ).toContain('US$ 2.500');
  expect(entities.find((e) => e.id === 'mexc')!.limits.daily.shortEs).toContain(
    '80 BTC',
  );
  expect(
    entities.find((e) => e.id === 'bingx')!.limits.daily.shortEs,
  ).toContain('20.000 USDT');
  expect(entities.find((e) => e.id === 'htx')!.limits.daily.shortEs).toContain(
    '5 BTC',
  );
  expect(
    entities.find((e) => e.id === 'kraken')!.limits.daily.shortEs,
  ).toContain('Dinámico');
  expect(entities.find((e) => e.id === 'xapo')!.limits.daily.shortEs).toContain(
    'LN US$ 1k/tx',
  );
  const vibrant = entities.find((e) => e.id === 'vibrant')!;
  expect(vibrant.name).toBe('Vesseo (ex Vibrant)');
  expect(vibrant.conditionsEs).not.toContain('10.000 USDC');
  expect(
    entities.find((e) => e.id === 'bitfinex')!.limits.daily.shortEs,
  ).toContain('Ilimitado');

  // Sin aproximaciones "~" en comisiones curadas
  const curatedWithTildeComm = entities.filter(
    (e) =>
      e.sourceType !== 'aggregator_api' &&
      (e.commissionsEs.includes('~') || e.commissionsEn.includes('~')),
  );
  expect(curatedWithTildeComm).toEqual([]);

  // Deduplicación de pluscrypto -> plus, saldoar + saldo -> saldoar, y arq -> dolarapp
  expect(entities.filter((e) => e.id === 'plus')).toHaveLength(1);
  expect(entities.some((e) => e.slug === 'pluscrypto')).toBe(false);
  expect(entities.filter((e) => e.id === 'saldoar')).toHaveLength(1);
  expect(entities.some((e) => e.id === 'cy-saldo')).toBe(false);
  expect(
    entities.filter((e) => e.id === 'dolarapp' || e.slug === 'arq'),
  ).toHaveLength(1);
  expect(entities.some((e) => e.id === 'cy-arq')).toBe(false);

  // 100% de las entidades cuentan con resumen corto Diario/Mensual y umbral ARCA
  for (const entity of entities) {
    expect(entity.limits.daily.shortEs?.trim().length).toBeGreaterThan(0);
    expect(entity.limits.monthly.shortEs?.trim().length).toBeGreaterThan(0);
    expect(entity.arcaReporting.monthlyShortEs.trim().length).toBeGreaterThan(
      0,
    );
    expect(entity.arcaReporting.dailyShortEs.trim().length).toBeGreaterThan(0);
    expect(entity.arcaReporting.detailEs.trim().length).toBeGreaterThan(0);
  }

  expect(brubank.arcaReporting.scope).toBe('local_50m');
  expect(brubank.arcaReporting.monthlyThresholdArs).toBe(50_000_000);
  expect(fiwind.arcaReporting.scope).toBe('psav_local_50m');
  expect(fiwind.arcaReporting.monthlyThresholdArs).toBe(50_000_000);
  expect(entities.find((e) => e.id === 'balanz')!.arcaReporting).toMatchObject({
    scope: 'alyc_100m',
    monthlyThresholdArs: 100_000_000,
  });
  expect(entities.find((e) => e.id === 'plus')!.arcaReporting).toMatchObject({
    scope: 'local_50m',
    monthlyThresholdArs: 50_000_000,
  });
  expect(
    entities.find((e) => e.id === 'tiendadolar')!.arcaReporting,
  ).toMatchObject({
    scope: 'local_50m',
    monthlyThresholdArs: 50_000_000,
  });
  const astropay = entities.find((e) => e.id === 'astropay')!;
  expect(astropay.arcaReporting).toMatchObject({
    scope: 'local_rail_50m',
    monthlyThresholdArs: 50_000_000,
  });
  expect(astropay.limits.monthly.status).toBe('personalized');
  expect(resolvePrimaryRowLimits(astropay, 'es').monthly).toEqual({
    text: '$ 50 M (ARCA)',
    tone: 'arca-50m',
  });
  expect(entities.find((e) => e.id === 'kraken')!.arcaReporting).toMatchObject({
    scope: 'offshore',
    monthlyThresholdArs: null,
  });
  expect(
    entities.find((e) => e.id === 'kraken')!.arcaReporting.monthlyShortEs,
  ).toContain('No reporta directo (Exterior)');

  // Primer límite vinculante (Diario / Mensual / Anual) para renglones principales
  const brubankPrimary = resolvePrimaryRowLimits(brubank, 'es');
  expect(brubankPrimary.daily.text).toContain('US$ 12.5k');
  expect(brubankPrimary.monthly).toEqual({
    text: '$ 50 M (ARCA)',
    tone: 'arca-50m',
  });

  const balanz = entities.find((e) => e.id === 'balanz')!;
  const balanzPrimary = resolvePrimaryRowLimits(balanz, 'es');
  expect(balanzPrimary.monthly).toEqual({
    text: '2–4 compras USD/mes (app)',
    tone: 'fixed',
  });
  expect(balanz.limits.monthly.valueEs).toContain('4 operaciones');
  expect(balanz.limits.monthly.valueEs).toContain('US$ 10.000');
  expect(balanz.limits.daily.valueEs).toContain('1.000.000');
  expect(balanz.limits.conversions.valueEs).toContain('-32');

  const letsbit = entities.find((e) => e.id === 'letsbit')!;
  expect(letsbit.limits.transfers.valueEs).toContain('US$ 1.000');
  expect(letsbit.limits.transfers.valueEs).toContain('3.000 USDT');
  expect(letsbit.limits.withdrawals.valueEs).toContain('3.000 USDT');
  expect(resolvePrimaryRowLimits(letsbit, 'es').monthly).toEqual({
    text: 'Básica: US$ 1k / 3k USDT (app)',
    tone: 'fixed',
  });

  const dolarapp = entities.find((e) => e.id === 'dolarapp')!;
  expect(dolarapp.limits.monthly.valueEs).toContain('2.800');
  expect(dolarapp.limits.monthly.valueEs).toContain('15.000');
  expect(resolvePrimaryRowLimits(dolarapp, 'es').monthly).toEqual({
    text: '2.800 → 15.000 USDC (app)',
    tone: 'fixed',
  });

  const lemoncash = entities.find((e) => e.id === 'lemoncash')!;
  expect(resolvePrimaryRowLimits(lemoncash, 'es').monthly).toEqual({
    text: '100 transf. CVU/mes (app)',
    tone: 'fixed',
  });
  expect(lemoncash.limits.deposits.valueEs).toContain('4.000');

  const bancodelsol = entities.find((e) => e.id === 'banco-del-sol')!;
  expect(bancodelsol.limits.daily.valueEs).toContain('33.000.000');
  expect(bancodelsol.limits.daily.valueEs).toContain('40.000.000');

  const buenbit = entities.find((e) => e.id === 'buenbit')!;
  expect(buenbit.limits.deposits.valueEs).toContain('No admite depósitos');
  expect(buenbit.limits.withdrawals.valueEs).toContain('No admite retiros');

  expect(brubank.limits.transfers.valueEs).toContain('48 h hábiles');
  expect(brubank.limits.conversions.valueEs).toContain('US$ 50');

  const fiwindPrimary = resolvePrimaryRowLimits(fiwind, 'es');
  expect(fiwindPrimary.monthly).toEqual({
    text: 'US$ 4.500 (app)',
    tone: 'fixed',
  });
  expect(fiwindPrimary.annual?.text).toBe('US$ 12.500 (base)');

  const beloPrimary = resolvePrimaryRowLimits(belo, 'es');
  expect(beloPrimary.daily.text).toContain('US$ 5.000');
  expect(beloPrimary.monthly).toEqual({
    text: '$ 50 M (ARCA)',
    tone: 'arca-50m',
  });
  expect(beloPrimary.annual?.text).toContain('US$ 100.000');
  expect(belo.limits.withdrawals.valueEs).toContain('5.000 USDT/día');
  expect(belo.limits.withdrawals.valueEs).toContain('21:00 ART');

  const krakenPrimary = resolvePrimaryRowLimits(
    entities.find((e) => e.id === 'kraken')!,
    'es',
  );
  expect(krakenPrimary.monthly).toEqual({
    text: 'Dinámico (<100k fiat) (Exterior)',
    tone: 'fixed',
  });

  const peanutPrimary = resolvePrimaryRowLimits(
    entities.find((e) => e.id === 'peanut')!,
    'es',
  );
  expect(peanutPrimary.monthly).toEqual({
    text: 'US$ 2.000/mes (LATAM) (app)',
    tone: 'fixed',
  });

  // Descubre dinámicamente proveedores nuevos tanto de ComparaDólar como de CriptoYa
  const nuevoBanco = entities.find((e) => e.slug === 'banco-nuevo-test')!;
  expect(nuevoBanco).toBeDefined();
  expect(nuevoBanco.hoursLabel).toBe('No publicado');
  expect(entities.some((e) => e.slug === 'exchange-nuevo')).toBe(true);

  const banksOnly = filterEntities(entities, { kind: 'bank' });
  expect(banksOnly.every((e) => e.kind === 'bank')).toBe(true);

  const searchFiwind = filterEntities(entities, { query: 'fiwind' });
  expect(searchFiwind.some((e) => e.id === 'fiwind')).toBe(true);

  const search100m = filterEntities(entities, { query: '100 M' });
  expect(search100m.some((e) => e.id === 'balanz')).toBe(true);

  const searchOffshore = filterEntities(entities, { query: 'Exterior' });
  expect(searchOffshore.some((e) => e.id === 'kraken')).toBe(true);

  const searchLetsbitLimit = filterEntities(entities, { query: '3.000 USDT' });
  expect(searchLetsbitLimit.some((e) => e.id === 'letsbit')).toBe(true);

  const searchBalanzLimit = filterEntities(entities, {
    query: '4 operaciones',
  });
  expect(searchBalanzLimit.some((e) => e.id === 'balanz')).toBe(true);
});

test('logos de entidades: ninguna entidad curada queda sin logo HTTPS, incluye dolarapp y fallback por dominio', () => {
  const catalogWithoutUpstream = mergeLiveEntityCatalog({
    usdProviders: [],
    usdtProviders: [],
    usdcSlugs: [],
    btcSlugs: [],
    ethSlugs: [],
    criptoyaUsdSlugs: ['dolarapp', 'fiwind', 'okexp2p'],
    criptoyaArsSlugs: ['dolarapp', 'binance'],
    usdtFees: {},
    uvaValue: 1300,
    enrichment: {
      binanceUsdtArs: null,
      bitsoUsdtArs: null,
      ripioUsdtArs: null,
      okxUsdtUsd: null,
    },
    updatedAt: '2026-12-06T10:00:00.000Z',
  });

  // Todas las entidades curadas tienen un logoUrl HTTPS resuelto (sin monogramas por defecto)
  const missingLogos = catalogWithoutUpstream.filter(
    (e) => !e.logoUrl || !e.logoUrl.startsWith('https://'),
  );
  expect(missingLogos).toEqual([]);

  // Entidad curada ARQ (DolarApp) con riel local ARS y logo oficial
  const dolarApp = catalogWithoutUpstream.find((e) => e.slug === 'dolarapp');
  expect(dolarApp).toBeDefined();
  expect(dolarApp?.name).toBe('ARQ (DolarApp)');
  expect(dolarApp?.arcaReporting.scope).toBe('local_rail_50m');
  expect(dolarApp?.limits.monthly.status).toBe('documented');
  expect(dolarApp?.officialUrl).toBe('https://arqfinance.com/');
  expect(dolarApp?.logoUrl).toBe(
    'https://api.argentinadatos.com/static/logos/dolarapp.png',
  );

  // Entidad descubierta dinámicamente sin logo upstream usa favicon del sitio oficial
  const dynamicCatalog = mergeLiveEntityCatalog({
    usdProviders: [
      {
        slug: 'banco-ejemplo-dinamico',
        prettyName: 'Banco Ejemplo',
        url: 'https://www.example-bank.com.ar/',
        isBank: true,
        usdType: 'Oficial',
      },
    ],
    usdtProviders: [],
    usdcSlugs: [],
    btcSlugs: [],
    ethSlugs: [],
    criptoyaUsdSlugs: [],
    criptoyaArsSlugs: [],
    usdtFees: {},
    uvaValue: 1300,
    enrichment: {
      binanceUsdtArs: null,
      bitsoUsdtArs: null,
      ripioUsdtArs: null,
      okxUsdtUsd: null,
    },
    updatedAt: '2026-12-06T10:00:00.000Z',
  });
  const dynamicEntity = dynamicCatalog.find(
    (e) => e.slug === 'banco-ejemplo-dinamico',
  );
  expect(dynamicEntity?.logoUrl).toBe(
    'https://www.google.com/s2/favicons?domain=example-bank.com.ar&sz=128',
  );

  // Top entidades también resuelve logos aun sin catálogo precargado
  const rankingWithoutCatalog = computeHotEntitiesRanking({
    snapshot: {
      fetchedAt: '2026-12-06T10:00:00.000Z',
      capitalArs: 1_000_000,
      volumeUsdt: 600,
      referenceUsdAsk: 1600,
      cached: false,
      sources: {
        comparadolar: { ok: true, status: 'live', updatedAt: null },
        usdtUsd: { ok: true, status: 'live', updatedAt: null },
        usdtArs: { ok: true, status: 'live', updatedAt: null },
        fees: { ok: true, status: 'live', updatedAt: null },
      },
      officialUsd: [
        makeBank({
          slug: 'brubank',
          name: 'Brubank',
          ask: 1620,
          is24x7: true,
          marketStatus: 'open',
        }),
      ],
      usdtUsd: [
        makeCrypto({ slug: 'fiwind', name: 'Fiwind', totalAsk: 1.04 }),
        makeCrypto({
          slug: 'okexp2p',
          name: 'OKX P2P',
          usdDepositMethod: 'p2p',
        }),
      ],
      usdtArs: [
        makeCrypto({ slug: 'binance', name: 'Binance', totalBid: 1750 }),
      ],
      usdtFees: {},
      opportunities: [],
    },
    includeP2p: true,
    limit: 10,
  });

  for (const id of ['brubank', 'fiwind', 'binance', 'okx']) {
    const item = rankingWithoutCatalog.items.find((i) => i.entityId === id);
    expect(item?.logoUrl).toMatch(/^https:\/\//);
  }
});

test('normativa ARCA y BCRA: diferencia límites operativos de umbrales informativos', () => {
  const rules = buildRegulatoryRules(
    2229.3,
    '2026-12-05',
    '2026-12-04T18:00:00.000Z',
  );
  const bcraRules = rules.filter((r) => r.authority === 'BCRA');
  const arcaRules = rules.filter((r) => r.authority === 'ARCA');

  expect(bcraRules.length).toBeGreaterThanOrEqual(2);
  expect(bcraRules.some((r) => r.category === 'operational_limit')).toBe(true);
  expect(bcraRules[0].amountTextEs).toContain('15.000 UVAs');

  expect(arcaRules.length).toBeGreaterThanOrEqual(2);
  expect(arcaRules.every((r) => r.category === 'reporting_threshold')).toBe(
    true,
  );
  expect(
    arcaRules.every((r) => r.sourceUrl === 'https://www.arca.gob.ar/'),
  ).toBe(true);
  expect(arcaRules[0].amountTextEs).toContain('Sin tope diario ARCA');
  expect(arcaRules[0].noteEs).toContain('NO es un límite operativo');
});

test('motor estadísticas KV: registra min/prom/máx con y sin P2P, agrupa por hora y consolida 30 días ART', () => {
  // Día 1 ART (2026-12-03 19:00 ART = 22:00 UTC) y Día 2 ART (2026-12-04 11:00, 11:30, 14:00 ART)
  const tDay1 = Date.parse('2026-12-03T22:00:00.000Z');
  const tDay2H1A = Date.parse('2026-12-04T14:00:00.000Z');
  const tDay2H1B = Date.parse('2026-12-04T14:30:00.000Z');
  const tDay2H2 = Date.parse('2026-12-04T17:00:00.000Z');
  expect(toBuenosAiresDateKey(tDay1)).toBe('2026-12-03');
  expect(toBuenosAiresDateKey(tDay2H1A)).toBe('2026-12-04');

  const makeSnap = (
    epochMs: number,
    bankAsk: number,
    usdtUsdCbu: number,
    usdtArsCbu: number,
    usdtArsP2p: number,
  ) =>
    buildStatsSampleFromMarket(
      {
        fetchedAt: new Date(epochMs).toISOString(),
        capitalArs: 1_000_000,
        volumeUsdt: 600,
        referenceUsdAsk: bankAsk,
        cached: false,
        sources: {
          comparadolar: { ok: true, status: 'live', updatedAt: null },
          usdtUsd: { ok: true, status: 'live', updatedAt: null },
          usdtArs: { ok: true, status: 'live', updatedAt: null },
          fees: { ok: true, status: 'live', updatedAt: null },
        },
        officialUsd: [
          makeBank({
            slug: 'brubank',
            name: 'Brubank',
            ask: bankAsk,
            is24x7: true,
            marketStatus: 'open',
          }),
          makeBank({
            slug: 'bna',
            name: 'Banco Nación',
            ask: bankAsk + 10,
            is24x7: true,
            marketStatus: 'open',
          }),
          makeBank({
            slug: 'supervielle-stale',
            name: 'Supervielle Stale',
            ask: 1500,
            isStale: true,
            marketStatus: 'closed',
          }),
        ],
        usdtUsd: [
          makeCrypto({
            slug: 'fiwind',
            name: 'Fiwind',
            ask: usdtUsdCbu,
            totalAsk: usdtUsdCbu,
            bid: usdtUsdCbu - 0.008,
            totalBid: usdtUsdCbu - 0.008,
            usdDepositMethod: 'cbu_ar',
          }),
        ],
        usdtArs: [
          makeCrypto({
            slug: 'fiwind',
            name: 'Fiwind',
            ask: usdtArsCbu + 15,
            totalAsk: usdtArsCbu + 15,
            bid: usdtArsCbu,
            totalBid: usdtArsCbu,
            arsWithdrawMethod: 'cvu_cbu',
          }),
          makeCrypto({
            slug: 'binancep2p',
            name: 'Binance P2P',
            ask: usdtArsP2p + 10,
            totalAsk: usdtArsP2p + 10,
            bid: usdtArsP2p,
            totalBid: usdtArsP2p,
            arsWithdrawMethod: 'p2p',
          }),
        ],
        usdtFees: {
          fiwind: { POLYGON: { withdraw: 0.5, time: 1 } },
          binancep2p: { POLYGON: { withdraw: 0, time: 1 } },
        },
        opportunities: [],
      },
      epochMs,
    );

  let live: StatsLiveState = {
    intraday: [],
    dayBufferDateAr: null,
    dayBuffer: [],
    updatedAtMs: 0,
  };
  let daily: ReturnType<typeof appendStatsSampleAndRollup>['daily'] = [];

  for (const s of [
    makeSnap(tDay1, 1640, 1.06, 1745, 1770),
    makeSnap(tDay2H1A, 1645, 1.062, 1742, 1775),
    makeSnap(tDay2H1B, 1645, 1.058, 1750, 1782),
    makeSnap(tDay2H2, 1650, 1.056, 1756, 1790),
  ]) {
    const res = appendStatsSampleAndRollup({ live, daily, sample: s });
    live = res.live;
    daily = res.daily;
  }

  expect(daily).toHaveLength(1);
  expect(daily[0].dateAr).toBe('2026-12-03');

  const stats = buildMarketStatisticsSnapshot({
    live,
    daily,
    nowMs: tDay2H2,
    storageMode: 'kv',
  });

  // Excluyó Supervielle stale (1500) y calculó min/avg/max de Brubank + BNA
  expect(stats.prices.usdOficial.hourly24h.length).toBeGreaterThanOrEqual(2);
  const firstUsdBucket = stats.prices.usdOficial.hourly24h[0];
  expect(firstUsdBucket.min).toBeGreaterThanOrEqual(1640);
  expect(firstUsdBucket.max).toBeGreaterThan(firstUsdBucket.min);

  // Con P2P vs Sin P2P refleja mayor rendimiento y mayor precio USDT/ARS
  expect(stats.returns.withP2p.hourly24h[0].avg).toBeGreaterThan(
    stats.returns.noP2p.hourly24h[0].avg,
  );
  expect(stats.prices.usdtArs.withP2p.hourly24h[0].max).toBeGreaterThan(
    stats.prices.usdtArs.noP2p.hourly24h[0].max,
  );

  // Mensual 30d incluye el día consolidado + el día parcial en curso
  expect(stats.returns.noP2p.daily30d).toHaveLength(2);
  expect(stats.returns.noP2p.daily30d[1].isPartial).toBe(true);

  // Con solo 1 muestra / 1 día no inventa proyección estimativa
  const earlySnap = buildMarketStatisticsSnapshot({
    live: {
      intraday: [makeSnap(tDay2H1A, 1645, 1.062, 1742, 1775)],
      dayBufferDateAr: '2026-12-04',
      dayBuffer: [makeSnap(tDay2H1A, 1645, 1.062, 1742, 1775)],
      updatedAtMs: tDay2H1A,
    },
    daily: [],
    nowMs: tDay2H1A,
    storageMode: 'kv',
  });
  expect(earlySnap.returns.noP2p.forecast24h.hasEnoughData).toBe(false);
  expect(earlySnap.returns.noP2p.forecast24h.points).toHaveLength(0);
  expect(earlySnap.returns.noP2p.forecast24h.currentHours).toBe(1);
  expect(earlySnap.returns.noP2p.forecast24h.requiredHours).toBe(6);

  // Estimativa +24h con >= 2 días reales genera 12 puntos ordenados con min <= avg <= max
  const forecast = stats.returns.noP2p.forecast24h;
  expect(forecast.hasEnoughData).toBe(true);
  expect(forecast.points).toHaveLength(12);
  for (const pt of forecast.points) {
    expect(pt.min).toBeLessThanOrEqual(pt.avg);
    expect(pt.avg).toBeLessThanOrEqual(pt.max);
  }
});

test('ranking entidades calientes: top 10/15, filtros, agrupación, datos stale y respaldo fuera de horario', () => {
  const banks: OfficialUsdQuote[] = Array.from({ length: 9 }, (_, i) =>
    makeBank({
      slug: `banco-${i + 1}`,
      name: `Banco ${i + 1}`,
      ask: 1600 + i * 15,
      is24x7: i < 5,
      marketStatus: 'open',
      isStale: i === 8,
    }),
  );

  const usdtUsd: CryptoQuote[] = [
    makeCrypto({
      slug: 'fiwind',
      name: 'Fiwind',
      ask: 1.03,
      totalAsk: 1.035,
      usdDepositMethod: 'cbu_ar',
    }),
    makeCrypto({
      slug: 'binance',
      name: 'Binance',
      ask: 1.0,
      totalAsk: 1.001,
      usdDepositMethod: 'international',
    }),
    makeCrypto({
      slug: 'bybit',
      name: 'Bybit',
      ask: 1.01,
      totalAsk: 1.015,
      usdDepositMethod: 'international',
    }),
    makeCrypto({
      slug: 'okexp2p',
      name: 'OKX P2P',
      ask: 1.04,
      totalAsk: 1.045,
      usdDepositMethod: 'p2p',
    }),
  ];

  const usdtArs: CryptoQuote[] = Array.from({ length: 8 }, (_, i) => {
    const slug =
      i === 0 ? 'fiwind' : i === 1 ? 'binancep2p' : `exchange-${i + 1}`;
    return makeCrypto({
      slug,
      name: i === 0 ? 'Fiwind' : i === 1 ? 'Binance P2P' : `Exchange ${i + 1}`,
      bid: 1780 - i * 12,
      totalBid: 1775 - i * 12,
      arsWithdrawMethod: slug.includes('p2p') ? 'p2p' : 'cvu_cbu',
    });
  });

  const snapshot: MarketSnapshot = {
    fetchedAt: '2026-12-04T15:00:00.000Z',
    capitalArs: 1_000_000,
    volumeUsdt: 625,
    referenceUsdAsk: 1600,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: null },
      usdtUsd: { ok: true, status: 'live', updatedAt: null },
      usdtArs: { ok: true, status: 'live', updatedAt: null },
      fees: { ok: true, status: 'live', updatedAt: null },
    },
    officialUsd: banks,
    usdtUsd,
    usdtArs,
    usdtFees: {
      fiwind: { POLYGON: { withdraw: 0.5, time: 1 } },
      binance: { POLYGON: { withdraw: 0.5, time: 1 } },
      binancep2p: { POLYGON: { withdraw: 0, time: 1 } },
    },
    opportunities: [],
  };

  // Por defecto (Sin P2P): excluye cotizaciones P2P y sus rutas
  const topNoP2p = computeHotEntitiesRanking({ snapshot, limit: 50 });
  expect(
    topNoP2p.items.find((item) => item.entityId === 'okx'),
  ).toBeUndefined();
  const binanceNoP2p = topNoP2p.items.find(
    (item) => item.entityId === 'binance',
  )!;
  expect(binanceNoP2p.exchangeSlugs).toEqual(['binance']);
  expect(binanceNoP2p.bestUsdtArsBid).toBeNull();

  // Con P2P activado: incluye OKX P2P y consolida binance + binancep2p
  const allWithP2p = computeHotEntitiesRanking({
    snapshot,
    limit: 50,
    includeP2p: true,
  });
  expect(
    allWithP2p.items.some(
      (item) =>
        item.entityId === 'okx' && item.exchangeSlugs.includes('okexp2p'),
    ),
  ).toBe(true);

  const top10 = computeHotEntitiesRanking({
    snapshot,
    limit: 10,
    includeP2p: true,
  });
  const top15 = computeHotEntitiesRanking({
    snapshot,
    limit: 15,
    includeP2p: true,
  });

  expect(top10.items).toHaveLength(10);
  expect(top15.items).toHaveLength(15);
  expect(top15.totalCandidates).toBeGreaterThanOrEqual(16);
  expect(top10.usedOffHoursFallback).toBe(false);

  // Orden descendente estricto y puntajes acotados 0..100
  for (let i = 0; i < top15.items.length; i++) {
    expect(top15.items[i].rank).toBe(i + 1);
    expect(top15.items[i].heatScore).toBeGreaterThanOrEqual(0);
    expect(top15.items[i].heatScore).toBeLessThanOrEqual(100);
    if (i > 0) {
      expect(top15.items[i - 1].heatScore).toBeGreaterThanOrEqual(
        top15.items[i].heatScore,
      );
    }
  }

  // Binance y Binance P2P deben consolidarse en una misma entidad canónica
  const binanceItems = top15.items.filter(
    (item) => item.entityId === 'binance',
  );
  expect(binanceItems).toHaveLength(1);
  expect(binanceItems[0].exchangeSlugs).toEqual(
    expect.arrayContaining(['binance', 'binancep2p']),
  );

  // Fiwind opera circuito cripto completo + CBU/CVU directo -> puntaje superior a exchanges caros
  const fiwindRank = top15.items.find((item) => item.entityId === 'fiwind')!;
  expect(fiwindRank.roles).toEqual(
    expect.arrayContaining(['usdt_buy', 'usdt_sell']),
  );
  expect(fiwindRank.hasLocalFiatRail).toBe(true);
  expect(fiwindRank.heatScore).toBeGreaterThan(70);

  // Filtro por bancos vs exchanges
  const banksOnly = computeHotEntitiesRanking({
    snapshot,
    category: 'banks',
    limit: 15,
  });
  expect(banksOnly.items.length).toBe(9);
  expect(banksOnly.items[0].entityId).toBe('banco-1');
  const staleBank = banksOnly.items.find((b) => b.entityId === 'banco-9')!;
  expect(staleBank.hasStaleOnly).toBe(true);
  expect(staleBank.heatScore).toBeLessThan(banksOnly.items[0].heatScore);

  const exchangesOnly = computeHotEntitiesRanking({
    snapshot,
    category: 'exchanges',
    limit: 15,
  });
  expect(
    exchangesOnly.items.every(
      (e) => e.roles.includes('usdt_buy') || e.roles.includes('usdt_sell'),
    ),
  ).toBe(true);

  // Respaldo fuera de horario cuando todos los bancos están cerrados
  const closedSnapshot: MarketSnapshot = {
    ...snapshot,
    officialUsd: banks.map((b) => ({
      ...b,
      is24x7: false,
      marketStatus: 'closed',
    })),
  };
  const offHoursResult = computeHotEntitiesRanking({
    snapshot: closedSnapshot,
    limit: 10,
  });
  expect(offHoursResult.usedOffHoursFallback).toBe(true);
  expect(offHoursResult.evaluatedRoutesCount).toBeGreaterThan(0);
});

test('normalización de redes y parseo estricto de comisiones (0 vs ausente vs no verificada)', () => {
  expect(normalizeNetworkId('ETH')).toBe('ETHEREUM');
  expect(normalizeNetworkId('ERC20')).toBe('ETHEREUM');
  expect(normalizeNetworkId('Ethereum')).toBe('ETHEREUM');
  expect(normalizeNetworkId('BNB Chain')).toBe('BSC');
  expect(normalizeNetworkId('BEP-20')).toBe('BSC');
  expect(normalizeNetworkId('TRX')).toBe('TRON');
  expect(normalizeNetworkId('TRC20')).toBe('TRON');
  expect(normalizeNetworkId('POL')).toBe('POLYGON');
  expect(normalizeNetworkId('MATIC')).toBe('POLYGON');
  expect(normalizeNetworkId('TON Network')).toBe('TON');
  expect(normalizeNetworkId('SOL')).toBe('SOLANA');
  expect(normalizeNetworkId('ARB')).toBe('ARBITRUM');
  expect(normalizeNetworkId('OP')).toBe('OPTIMISM');
  expect(normalizeNetworkId('Avalanche C-Chain')).toBe('AVALANCHE');
  expect(normalizeNetworkId('AVAX')).toBe('AVALANCHE');
  expect(normalizeNetworkId('XPL')).toBe('PLASMA');
  expect(normalizeNetworkId('Plasma')).toBe('PLASMA');

  // Nunca convertir null, undefined o cadena vacía en 0
  expect(parseFeeNumber(0)).toBe(0);
  expect(parseFeeNumber('0')).toBe(0);
  expect(parseFeeNumber('0.00')).toBe(0);
  expect(parseFeeNumber('0,52')).toBe(0.52);
  expect(parseFeeNumber(null)).toBeNull();
  expect(parseFeeNumber(undefined)).toBeNull();
  expect(parseFeeNumber('')).toBeNull();
  expect(parseFeeNumber('   ')).toBeNull();
  expect(parseFeeNumber(-1)).toBeNull();

  // Parser de CriptoYa distingue null (no verificada) de 0 bonificado real (con time > 0)
  const parsed = parseCriptoYaUsdtFees({
    exA: {
      USDT: {
        'TON Network': { withdraw: 0, time: 1796545000 },
        ERC20: { withdraw: null, time: 0 },
        BSC: { withdraw: '', time: 0 },
        BEP20_ZERO: { withdraw: 0, time: 0 },
      },
    },
    exB: {
      USDT: {
        TON: { withdraw: 0.1, time: 1796545000 },
        ETHEREUM: { withdraw: 2, time: 1796545000 },
      },
    },
  });

  expect(parsed.exa.TON.withdraw).toBe(0);
  expect(parsed.exa.TON.verified).toBe(true);
  expect(parsed.exa.ETHEREUM.withdraw).toBeNull();
  expect(parsed.exa.ETHEREUM.verified).toBe(false);
  expect(parsed.exa.BSC.withdraw).toBeNull();

  // Matcheo entre alias distintos + depósito/retiro + mínimos + redes deshabilitadas
  const customFees: UsdtFeesMap = {
    origen: {
      TONCOIN: {
        withdraw: 0,
        time: 1796545000,
        withdrawEnabled: true,
        requiresMemo: true,
        minWithdrawUsdt: 1,
      },
      ERC20: {
        withdraw: 0.5,
        time: 1796545000,
        withdrawEnabled: true,
      },
      ArbitrumOne: {
        withdraw: 0,
        time: 1796545000,
        withdrawEnabled: false,
      },
      PLASMA: {
        withdraw: 0,
        time: 0,
        verified: false,
      },
    },
    destino: {
      'TON Network': {
        withdraw: 0.2,
        depositFee: 0.1,
        depositEnabled: true,
        time: 1796545000,
        minDepositUsdt: 50,
      },
      ETH: {
        withdraw: 2,
        depositFee: 0,
        depositEnabled: true,
        time: 1796545000,
        minDepositUsdt: 1,
      },
      ARB: {
        withdraw: 0.2,
        depositEnabled: true,
        time: 1796545000,
      },
      XPL: {
        withdraw: 0.5,
        depositEnabled: true,
        time: 1796545000,
      },
    },
  };

  // Para capital grande (600 USDT >= 50 USDT min) gana TON (0 + 0.10 = 0.10 USDT) antes que ETH (0.50) y antes que PLASMA no verificada
  const largeCtx = resolveCryptoTransfer('origen', 'destino', customFees, {
    usdtGross: 600,
    sellTotalBid: 1700,
    capitalArs: 1_000_000,
  });
  expect(largeCtx.compatible).toBe(true);
  expect(largeCtx.network).toBe('TON');
  expect(largeCtx.withdrawFeeUsdt).toBe(0);
  expect(largeCtx.depositFeeUsdt).toBe(0.1);
  expect(largeCtx.feeUsdt).toBeCloseTo(0.1, 6);
  expect(largeCtx.availableNetworks.map((n) => n.network)).toEqual([
    'TON',
    'ETHEREUM',
    'PLASMA',
  ]);
  expect(largeCtx.selectedOption?.requiresMemo).toBe(true);
  expect(largeCtx.selectedOption?.isBonified).toBe(false); // Tiene depositFee 0.10
  expect(largeCtx.availableNetworks[2].verified).toBe(false);

  // Arbitrum deshabilitada en origen NO debe figurar como compatible
  expect(largeCtx.availableNetworks.some((n) => n.network === 'ARBITRUM')).toBe(
    false,
  );

  // Para monto chico (10 USDT < minDepositUsdt 50 en TON), prioriza ETHEREUM que sí cumple mínimos
  const smallCtx = resolveCryptoTransfer('origen', 'destino', customFees, {
    usdtGross: 10,
    sellTotalBid: 1700,
    capitalArs: 17_000,
  });
  expect(smallCtx.network).toBe('ETHEREUM');
  expect(
    smallCtx.availableNetworks.find((n) => n.network === 'TON')?.meetsMinimums,
  ).toBe(false);
});

test('caso real Fiwind → SatoshiTango: prioriza TON bonificado (0 USDT), alerta MEMO y recalcula al cambiar red', () => {
  // Payload real observado en CriptoYa donde omite TON/Plasma de Fiwind y deja Solana sin timestamp
  const rawCriptoYa = {
    fiwind: {
      USDT: {
        ETHEREUM: { withdraw: 0.52, time: 1796545010 },
        BSC: { withdraw: 0.5, time: 1796545011 },
        TRON: { withdraw: 3, time: 1796545013 },
        POLYGON: { withdraw: 0.5, time: 1796545013 },
        OPTIMISM: { withdraw: 0.5, time: 1796545014 },
        ARBITRUM: { withdraw: 0.5, time: 1796545014 },
        SOLANA: { withdraw: 0.5, time: 0 },
      },
    },
    satoshitango: {
      USDT: {
        ETHEREUM: { withdraw: 2, time: 1796545012 },
        BSC: { withdraw: 0, time: 1796545012 },
        POLYGON: { withdraw: 0, time: 1796545013 },
        TRON: { withdraw: 8, time: 1796545013 },
        TON: { withdraw: 0.1, time: 0 },
        AVALANCHE: { withdraw: 0.5, time: 1796545013 },
        SOLANA: { withdraw: 0, time: 1796545013 },
      },
    },
  };

  const mergedFees = mergeUsdtFeesSources({
    criptoya: parseCriptoYaUsdtFees(rawCriptoYa),
    includeVerifiedDocs: true,
  });

  // Fiwind conserva las 9 redes reales observadas
  expect(mergedFees.fiwind.TON.withdraw).toBe(0);
  expect(mergedFees.fiwind.BSC.withdraw).toBe(0.5);
  expect(mergedFees.fiwind.POLYGON.withdraw).toBe(0.5);
  expect(mergedFees.fiwind.OPTIMISM.withdraw).toBe(0.5);
  expect(mergedFees.fiwind.ARBITRUM.withdraw).toBe(0.5);
  expect(mergedFees.fiwind.PLASMA.withdraw).toBe(0.5);
  expect(mergedFees.fiwind.ETHEREUM.withdraw).toBe(0.52);
  expect(mergedFees.fiwind.SOLANA.withdraw).toBe(1);
  expect(mergedFees.fiwind.TRON.withdraw).toBe(3);

  const bank = makeBank({ slug: 'brubank', name: 'Brubank', ask: 1620 });
  const fiwindUsd = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    ask: 1.045,
    totalAsk: 1.045,
  });
  const satoshiArs = makeCrypto({
    slug: 'satoshitango',
    name: 'SatoshiTango',
    bid: 1740,
    totalBid: 1740,
  });

  for (const capitalArs of [100_000, 1_000_000, 5_000_000]) {
    const routes = computeArbitrageOpportunities({
      officialUsd: [bank],
      usdtUsd: [fiwindUsd],
      usdtArs: [satoshiArs],
      usdtFees: mergedFees,
      options: { capitalArs, onlyOperableNow: true },
    });

    expect(routes).toHaveLength(1);
    const best = routes[0];
    expect(best.transferNetwork).toBe('TON');
    expect(best.withdrawFeeUsdt).toBe(0);
    expect(best.totalTransferFeeUsdt).toBe(0);
    expect(best.additionalCostsArs).toBe(0);
    expect(best.transferFeePctOfCapital).toBe(0);
    expect(best.isTransferBonified).toBe(true);
    expect(best.isTransferVerified).toBe(true);
    expect(best.transferRequiresMemo).toBe(true);

    // Las 6 redes compatibles en orden de costo total (sin Optimism, Arbitrum, Plasma ni Avalanche)
    expect(best.availableNetworks.map((n) => n.network)).toEqual([
      'TON',
      'POLYGON',
      'BSC',
      'ETHEREUM',
      'SOLANA',
      'TRON',
    ]);
    expect(best.availableNetworks.map((n) => n.totalFeeUsdt)).toEqual([
      0, 0.5, 0.5, 0.52, 1, 3,
    ]);

    // Cambiar manualmente a Polygon (0,50 USDT) o Tron (3 USDT) recalcula de inmediato
    const viaPolygon = applyNetworkOverrideToOpportunity(best, 'POLYGON');
    expect(viaPolygon.transferNetwork).toBe('POLYGON');
    expect(viaPolygon.withdrawFeeUsdt).toBe(0.5);
    expect(viaPolygon.isTransferBonified).toBe(false);
    expect(viaPolygon.transferRequiresMemo).toBe(false);
    expect(viaPolygon.additionalCostsArs).toBeCloseTo(0.5 * 1740, 2);
    expect(viaPolygon.transferFeePctOfCapital).toBeCloseTo(
      ((0.5 * 1740) / capitalArs) * 100,
      4,
    );
    expect(viaPolygon.netProfitArs).toBeCloseTo(
      best.netProfitArs - 0.5 * 1740,
      2,
    );

    const viaTron = applyNetworkOverrideToOpportunity(best, 'TRON');
    expect(viaTron.withdrawFeeUsdt).toBe(3);
    expect(viaTron.additionalCostsArs).toBeCloseTo(3 * 1740, 2);
  }
});

test('parsers oficiales de KuCoin y Bitget normalizan redes, estados y needTag', () => {
  const kucoin = parseKucoinUsdtChains(
    {
      data: {
        chains: [
          {
            chainName: 'TON',
            chainId: 'ton2',
            withdrawalMinSize: '1',
            depositMinSize: null,
            withdrawalMinFee: '0.5',
            isWithdrawEnabled: false,
            isDepositEnabled: true,
            needTag: true,
          },
          {
            chainName: 'Polygon',
            chainId: 'matic',
            withdrawalMinSize: '2',
            depositMinSize: '0.5',
            withdrawalMinFee: '0',
            isWithdrawEnabled: true,
            isDepositEnabled: true,
            needTag: false,
          },
        ],
      },
    },
    '2026-12-06T08:00:00.000Z',
  );
  expect(kucoin.TON.withdrawEnabled).toBe(false);
  expect(kucoin.TON.requiresMemo).toBe(true);
  expect(kucoin.POLYGON.withdraw).toBe(0);
  expect(kucoin.POLYGON.verified).toBe(true);
  expect(kucoin.POLYGON.minWithdrawUsdt).toBe(2);

  const bitget = parseBitgetUsdtChains(
    {
      data: [
        {
          chains: [
            {
              chain: 'ArbitrumOne',
              needTag: 'false',
              withdrawable: 'true',
              rechargeable: 'true',
              withdrawFee: '0.1',
              extraWithdrawFee: '0.05',
              minDepositAmount: '0.01',
              minWithdrawAmount: '5',
            },
          ],
        },
      ],
    },
    '2026-12-06T08:00:00.000Z',
  );
  expect(bitget.ARBITRUM.withdraw).toBeCloseTo(0.15, 6);
  expect(bitget.ARBITRUM.minWithdrawUsdt).toBe(5);
  expect(bitget.ARBITRUM.source).toBe('official_api');
});

test('auditoría Dólar Oficial: Brubank Ultra/02:46 ART, Ualá mantenimiento 02:00–04:00, feriados, suscripciones y overrides', () => {
  // 1. Brubank Ultra vs normal + franja cerrada a las 02:46 ART (pese a is24x7:true y stale:false en ComparaDólar)
  const at0246ArtMs = Date.parse('2026-12-03T05:46:00.000Z'); // Jueves 02:46 ART
  const brubank0246 = enrichOfficialUsdQuote({
    slug: 'brubank-ultra',
    rawName: 'Brubank',
    ask: 1645,
    bid: 1605,
    isBank: true,
    apiIs24x7: true,
    apiHours: null,
    conditions: 'Solo para clientes Ultra',
    lastSeenAt: new Date(at0246ArtMs).toISOString(),
    ageSeconds: 10,
    isStale: false,
    url: 'https://www.brubank.com/',
    nowMs: at0246ArtMs,
  });
  expect(brubank0246.name).toBe('Brubank (Plan Ultra)');
  expect(brubank0246.quoteTier).toBe('subscription');
  expect(brubank0246.requiredPlanId).toBe('brubank-ultra');
  expect(brubank0246.marketStatus).toBe('closed');
  expect(brubank0246.availabilityConfidence).toBe('confirmed');
  expect(brubank0246.statusReasonEs).toContain('02:46 ART');

  // 2. Ualá a las 02:30 ART está en mantenimiento aunque la API informe 24/7 y dato fresco; a las 04:05 ART abre
  const at0230ArtMs = Date.parse('2026-12-03T05:30:00.000Z'); // Jueves 02:30 ART
  const uala0230 = enrichOfficialUsdQuote({
    slug: 'uala',
    rawName: 'Ualá',
    ask: 1645,
    bid: 1621,
    isBank: true,
    apiIs24x7: true,
    apiHours: null,
    conditions: null,
    lastSeenAt: new Date(at0230ArtMs).toISOString(),
    ageSeconds: 15,
    isStale: false,
    url: 'https://www.uala.com.ar/',
    nowMs: at0230ArtMs,
  });
  expect(uala0230.marketStatus).toBe('maintenance');
  expect(uala0230.availabilityConfidence).toBe('confirmed');
  expect(uala0230.statusReasonEs).toContain('02:00–04:00 ART');

  const at0405ArtMs = Date.parse('2026-12-03T07:05:00.000Z'); // Jueves 04:05 ART
  const uala0405 = enrichOfficialUsdQuote({
    slug: 'uala',
    rawName: 'Ualá',
    ask: 1645,
    bid: 1621,
    isBank: true,
    apiIs24x7: true,
    apiHours: null,
    lastSeenAt: new Date(at0405ArtMs).toISOString(),
    ageSeconds: 15,
    isStale: false,
    url: 'https://www.uala.com.ar/',
    nowMs: at0405ArtMs,
  });
  expect(uala0405.marketStatus).toBe('open');
  expect(uala0405.availabilityConfidence).toBe('confirmed');

  // 3. Exclusión de plan Ultra salvo que el usuario lo active en Mis plataformas
  const at1400ArtMs = Date.parse('2026-12-03T17:00:00.000Z'); // Jueves 14:00 ART
  const brubank1400 = enrichOfficialUsdQuote({
    slug: 'brubank-ultra',
    rawName: 'Brubank',
    ask: 1645,
    bid: 1605,
    isBank: true,
    apiIs24x7: true,
    apiHours: null,
    conditions: 'Solo para clientes Ultra',
    lastSeenAt: new Date(at1400ArtMs).toISOString(),
    ageSeconds: 10,
    isStale: false,
    url: 'https://www.brubank.com/',
    nowMs: at1400ArtMs,
  });
  expect(brubank1400.marketStatus).toBe('open');

  const fiwindUsd = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalAsk: 1.05,
  });
  const fiwindArs = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalBid: 1750,
  });

  const withoutUltra = computeArbitrageOpportunities({
    officialUsd: [brubank1400],
    usdtUsd: [fiwindUsd],
    usdtArs: [fiwindArs],
    usdtFees: {},
    options: { capitalArs: 1_000_000, enabledPlans: [], onlyOperableNow: true },
  });
  expect(withoutUltra).toHaveLength(0);

  const withUltra = computeArbitrageOpportunities({
    officialUsd: [brubank1400],
    usdtUsd: [fiwindUsd],
    usdtArs: [fiwindArs],
    usdtFees: {},
    options: {
      capitalArs: 1_000_000,
      enabledPlans: ['brubank-ultra'],
      onlyOperableNow: true,
    },
  });
  expect(withUltra).toHaveLength(1);
  expect(withUltra[0].isOperable).toBe(true);
  expect(withUltra[0].isUserPlanEligible).toBe(true);

  // Al incluir no operables (onlyOperableNow: false, includeIncompatible: true), Ualá en mantenimiento queda marcada como no operable
  const withMaint = computeArbitrageOpportunities({
    officialUsd: [uala0230],
    usdtUsd: [fiwindUsd],
    usdtArs: [fiwindArs],
    usdtFees: {},
    options: {
      capitalArs: 1_000_000,
      onlyOperableNow: false,
      includeIncompatible: true,
    },
  });
  expect(withMaint).toHaveLength(1);
  expect(withMaint[0].isOperable).toBe(false);
  expect(withMaint[0].warnings.some((w) => w.includes('02:00–04:00'))).toBe(
    true,
  );

  // 4. Feriados nacionales, horarios efectivos y confianza no verificada (Plus, BNA, Cocos Bank)
  const holidayMs = Date.parse('2026-03-24T15:00:00.000Z'); // Martes feriado 12:00 ART
  const bnaHoliday = enrichOfficialUsdQuote({
    slug: 'banco-nacion',
    rawName: 'Banco Nación',
    ask: 1645,
    bid: 1595,
    isBank: true,
    apiIs24x7: false,
    apiHours: { open: '10:00', close: '17:00' },
    lastSeenAt: new Date(holidayMs).toISOString(),
    ageSeconds: 10,
    isStale: false,
    url: 'https://www.bna.com.ar/',
    nowMs: holidayMs,
  });
  expect(bnaHoliday.marketStatus).toBe('holiday');
  expect(bnaHoliday.availabilityConfidence).toBe('confirmed');

  // BNA a las 15:30 ART ya cerró (opera 10:00–15:00 ART aunque ComparaDólar informe 17:00)
  const at1530ArtMs = Date.parse('2026-12-03T18:30:00.000Z');
  const bna1530 = enrichOfficialUsdQuote({
    slug: 'banco-nacion',
    rawName: 'Banco Nación',
    ask: 1645,
    bid: 1595,
    isBank: true,
    apiIs24x7: false,
    apiHours: { open: '10:00', close: '17:00' },
    lastSeenAt: new Date(at1530ArtMs).toISOString(),
    ageSeconds: 10,
    isStale: false,
    url: 'https://www.bna.com.ar/',
    nowMs: at1530ArtMs,
  });
  expect(bna1530.marketStatus).toBe('closed');
  expect(bna1530.hoursLabel).toBe('10:00–15:00 ART');

  // Plus Cambio el domingo cerrado pese a is24x7:true en API; Cocos Bank fin de semana queda no verificado
  const sundayMs = Date.parse('2026-12-06T15:00:00.000Z');
  const plusSunday = enrichOfficialUsdQuote({
    slug: 'plus',
    rawName: 'Plus',
    ask: 1655,
    bid: 1615,
    isBank: false,
    apiIs24x7: true,
    apiHours: null,
    lastSeenAt: new Date(sundayMs).toISOString(),
    ageSeconds: 10,
    isStale: false,
    url: null,
    nowMs: sundayMs,
  });
  expect(plusSunday.marketStatus).toBe('closed');
  expect(plusSunday.is24x7).toBe(false);

  const cocosSunday = enrichOfficialUsdQuote({
    slug: 'cocos-bank',
    rawName: 'Cocos Bank',
    ask: 1645,
    bid: 1620,
    isBank: true,
    apiIs24x7: true,
    apiHours: null,
    lastSeenAt: new Date(sundayMs).toISOString(),
    ageSeconds: 10,
    isStale: false,
    url: null,
    nowMs: sundayMs,
  });
  expect(cocosSunday.availabilityConfidence).toBe('unverified');

  // Clasificación de tier promocional + corrección verificada de usuario ($ 1.670 normal en Brubank)
  expect(
    classifyQuoteTier({ slug: 'x', conditions: 'Precio promocional' })
      .quoteTier,
  ).toBe('promotional');
  expect(discoverSubscriptionPlans([brubank1400]).map((p) => p.id)).toContain(
    'brubank-ultra',
  );

  const overridden = applyOfficialUsdUserOverrides([brubank1400], {
    'brubank-ultra': {
      slug: 'brubank-ultra',
      ask: 1670,
      forcedStatus: 'auto',
      treatAsNormal: true,
      note: 'Precio normal en app sin Ultra',
      updatedAt: '2026-12-06T12:00:00.000Z',
    },
  });
  expect(overridden[0].ask).toBe(1670);
  expect(overridden[0].apiRawAsk).toBe(1645);
  expect(overridden[0].quoteTier).toBe('normal');
  expect(overridden[0].hasVerifiedOverride).toBe(true);
  expect(overridden[0].availabilityConfidence).toBe('confirmed');
});

test('vueltas y simulador manual: 1 ruta única por combinación de entidades y cálculo manual por entidad/red', () => {
  const bankA = makeBank({ slug: 'brubank', name: 'Brubank', ask: 1620 });
  const bankBClosed = makeBank({
    slug: 'bna',
    name: 'Banco Nación',
    ask: 1600,
    is24x7: false,
    marketStatus: 'closed',
  });
  const fiwindUsd = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalAsk: 1.045,
  });
  const satoshiArs = makeCrypto({
    slug: 'satoshitango',
    name: 'SatoshiTango',
    totalBid: 1740,
  });
  const letsbitArs = makeCrypto({
    slug: 'letsbit',
    name: "Let'sBit",
    totalBid: 1745,
  });

  const fees: UsdtFeesMap = {
    fiwind: {
      TON: {
        withdraw: 0,
        time: 1796545010,
        verified: true,
        requiresMemo: true,
      },
      POLYGON: { withdraw: 0.5, time: 1796545010, verified: true },
      BSC: { withdraw: 0.5, time: 1796545010, verified: true },
      TRON: { withdraw: 3, time: 1796545010, verified: true },
    },
    satoshitango: {
      TON: {
        withdraw: 0.1,
        time: 1796545010,
        verified: true,
        requiresMemo: true,
      },
      POLYGON: { withdraw: 0, time: 1796545010, verified: true },
      BSC: { withdraw: 0, time: 1796545010, verified: true },
      TRON: { withdraw: 8, time: 1796545010, verified: true },
    },
    letsbit: {
      AVALANCHE: { withdraw: 0.01, time: 1796545010, verified: true },
    },
  };

  // Incluso pasando un slug duplicado en la entrada, computeArbitrageOpportunities devuelve estrictamente 1 ruta única por combinación de entidades
  const routes = computeArbitrageOpportunities({
    officialUsd: [bankA, bankA],
    usdtUsd: [fiwindUsd],
    usdtArs: [satoshiArs],
    usdtFees: fees,
    options: { capitalArs: 1_000_000, onlyOperableNow: true },
  });
  expect(routes).toHaveLength(1);
  expect(routes[0].transferNetwork).toBe('TON');
  expect(routes[0].availableNetworks).toHaveLength(4);

  // evaluateSingleArbitrageRoute evalúa cualquier selección manual (incluso banco cerrado y red alternativa)
  const manualClosedViaPoly = evaluateSingleArbitrageRoute({
    bank: bankBClosed,
    buyUsdt: fiwindUsd,
    sellUsdt: satoshiArs,
    usdtFees: fees,
    capitalArs: 2_000_000,
    preferredNetwork: 'POLYGON',
  });
  expect(manualClosedViaPoly.capitalArs).toBe(2_000_000);
  expect(manualClosedViaPoly.transferNetwork).toBe('POLYGON');
  expect(manualClosedViaPoly.withdrawFeeUsdt).toBe(0.5);
  expect(manualClosedViaPoly.isOperable).toBe(false);
  expect(manualClosedViaPoly.hasClosedMarket).toBe(true);

  // Combinación manual sin red en común devuelve cryptoTransferType = 'incompatible' y advertencia clara
  const incompatibleManual = evaluateSingleArbitrageRoute({
    bank: bankA,
    buyUsdt: fiwindUsd,
    sellUsdt: letsbitArs,
    usdtFees: fees,
    capitalArs: 1_000_000,
  });
  expect(incompatibleManual.cryptoTransferType).toBe('incompatible');
  expect(incompatibleManual.isOperable).toBe(false);
  expect(
    incompatibleManual.warnings.some((w) => w.includes('Sin red USDT común')),
  ).toBe(true);
});

test('soporte completo USDC a la par de USDT: comisiones propias, vueltas separadas por moneda y métricas históricas', () => {
  const rawFees = {
    fiwind: {
      USDT: {
        TON: { withdraw: 0, time: 1796550945 },
        POL: { withdraw: 0.5, time: 1796550945 },
      },
      USDC: {
        POL: { withdraw: 0.5, time: 1796550946 },
        SOL: { withdraw: 0.5, time: 1796550946 },
      },
    },
    satoshitango: {
      USDT: {
        TON: { withdraw: 0.1, time: 1796550945 },
        POL: { withdraw: 0, time: 1796550945 },
      },
      USDC: {
        POL: { withdraw: 0, time: 1796550945 },
        STELLAR: { withdraw: 0, time: 1796550945 },
      },
    },
    lemoncash: {
      USDC: { XLM: { withdraw: 0, time: 1796550946 } },
    },
  };

  const usdcParsed = parseCriptoYaUsdcFees(rawFees);
  expect(usdcParsed.fiwind.TON).toBeUndefined();
  expect(usdcParsed.fiwind.POLYGON.withdraw).toBe(0.5);
  expect(usdcParsed.fiwind.SOLANA.withdraw).toBe(0.5);
  expect(usdcParsed.lemoncash.STELLAR.withdraw).toBe(0);

  // mergeUsdtFeesSources con coin = 'USDC' NO mezcla redes exclusivas de USDT (como TON bonificada de Fiwind)
  const usdcMerged = mergeUsdtFeesSources({
    criptoya: usdcParsed,
    includeVerifiedDocs: true,
    coin: 'USDC',
  });
  expect(usdcMerged.fiwind.TON).toBeUndefined();

  const bank = makeBank({ slug: 'brubank', name: 'Brubank', ask: 1620 });
  const fiwindUsdtUsd = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalAsk: 1.04,
  });
  const satoshiUsdtArs = makeCrypto({
    slug: 'satoshitango',
    name: 'SatoshiTango',
    totalBid: 1730,
  });
  const fiwindUsdcUsd = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalAsk: 1.02,
  });
  const satoshiUsdcArs = makeCrypto({
    slug: 'satoshitango',
    name: 'SatoshiTango',
    totalBid: 1735,
  });

  // Con mismas entidades (Brubank -> Fiwind -> SatoshiTango), debe generar 2 vueltas distintas (1 USDC y 1 USDT) ordenadas por mejor ganancia
  const combined = computeArbitrageOpportunities({
    officialUsd: [bank],
    usdtUsd: [fiwindUsdtUsd],
    usdtArs: [satoshiUsdtArs],
    usdtFees: mergeUsdtFeesSources({
      criptoya: parseCriptoYaUsdtFees(rawFees),
      coin: 'USDT',
    }),
    usdcUsd: [fiwindUsdcUsd],
    usdcArs: [satoshiUsdcArs],
    usdcFees: usdcMerged,
    options: { capitalArs: 1_000_000, onlyOperableNow: true },
  });

  expect(combined).toHaveLength(2);
  expect(combined[0].stablecoin).toBe('USDC');
  expect(combined[0].transferNetwork).toBe('POLYGON');
  expect(combined[0].id).toBe('brubank__fiwind__satoshitango__USDC');
  expect(combined[1].stablecoin).toBe('USDT');
  expect(combined[1].transferNetwork).toBe('TON');
  expect(combined[1].id).toBe('brubank__fiwind__satoshitango');
  expect(combined[0].profitPct).toBeGreaterThan(combined[1].profitPct);

  // Histórico registra muestras y consolida estadísticas separadas para USDT y USDC
  const snapshot: MarketSnapshot = {
    fetchedAt: '2026-12-06T15:00:00.000Z',
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1620,
    cached: false,
    sources: {
      comparadolar: {
        ok: true,
        status: 'live',
        updatedAt: '2026-12-06T15:00:00.000Z',
      },
      usdtUsd: {
        ok: true,
        status: 'live',
        updatedAt: '2026-12-06T15:00:00.000Z',
      },
      usdtArs: {
        ok: true,
        status: 'live',
        updatedAt: '2026-12-06T15:00:00.000Z',
      },
      usdcUsd: {
        ok: true,
        status: 'live',
        updatedAt: '2026-12-06T15:00:00.000Z',
      },
      usdcArs: {
        ok: true,
        status: 'live',
        updatedAt: '2026-12-06T15:00:00.000Z',
      },
      fees: { ok: true, status: 'live', updatedAt: '2026-12-06T15:00:00.000Z' },
    },
    officialUsd: [bank],
    usdtUsd: [fiwindUsdtUsd],
    usdtArs: [satoshiUsdtArs],
    usdcUsd: [fiwindUsdcUsd],
    usdcArs: [satoshiUsdcArs],
    usdtFees: mergeUsdtFeesSources({
      criptoya: parseCriptoYaUsdtFees(rawFees),
      coin: 'USDT',
    }),
    usdcFees: usdcMerged,
    opportunities: combined,
  };

  const sample = buildStatsSampleFromMarket(
    snapshot,
    Date.parse('2026-12-06T15:00:00.000Z'),
  );
  expect(sample.returnNoP2pPct).not.toBeNull();
  expect(sample.usdcReturnNoP2pPct).not.toBeNull();
  expect(sample.usdcReturnNoP2pPct!).toBeGreaterThan(sample.returnNoP2pPct!);
  expect(sample.usdcUsdAskNoP2p?.avg).toBeCloseTo(1.02, 4);
  expect(sample.usdtUsdAskNoP2p?.avg).toBeCloseTo(1.04, 4);

  const rolled = appendStatsSampleAndRollup({
    live: {
      intraday: [],
      dayBufferDateAr: null,
      dayBuffer: [],
      updatedAtMs: 0,
    },
    daily: [],
    sample,
  });
  const stats = buildMarketStatisticsSnapshot({
    live: rolled.live,
    daily: rolled.daily,
    nowMs: Date.parse('2026-12-06T15:05:00.000Z'),
    storageMode: 'kv',
  });
  expect(stats.returns.noP2p.hourly24h).toHaveLength(1);
  expect(stats.usdcReturns?.noP2p.hourly24h).toHaveLength(1);
  expect(stats.prices.usdcUsd?.noP2p.hourly24h[0].avg).toBeCloseTo(1.02, 4);
  expect(stats.prices.usdcArs?.noP2p.hourly24h[0].avg).toBeCloseTo(1735, 2);
});

test('Binance P2P USD: filtra solo bancos locales AR y bloquea precios de billeteras internacionales', () => {
  // 1. parseBinanceP2pLocalUsdPrice ignora AirTM/Prex/BancoHipotecario SV (1.019 / 1.059) y toma banco local AR (1.070)
  const rawBinanceResponse = {
    data: [
      {
        adv: {
          price: '1.019',
          surplusAmount: '4049.78',
          minSingleTransAmount: '10',
          maxSingleTransAmount: '5000',
          isTradable: true,
          tradeMethods: [{ identifier: 'AirTM' }, { identifier: 'Prex' }],
        },
      },
      {
        adv: {
          price: '1.059',
          surplusAmount: '666.06',
          minSingleTransAmount: '30',
          maxSingleTransAmount: '15000',
          isTradable: true,
          tradeMethods: [
            { identifier: 'SkrillMoneybookers' },
            { identifier: 'BancoHipotecario' },
          ],
        },
      },
      {
        adv: {
          price: '1.070',
          surplusAmount: '5764.45',
          minSingleTransAmount: '1000',
          maxSingleTransAmount: '50000',
          isTradable: true,
          tradeMethods: [
            { identifier: 'SantanderArgentina' },
            { identifier: 'NaranjaX' },
            { identifier: 'BankArgentina' },
            { identifier: 'BancoBrubankNew' },
          ],
        },
      },
    ],
  };

  expect(
    parseBinanceP2pLocalUsdPrice(rawBinanceResponse, {
      targetUsdAmount: 1800,
      side: 'buy',
    }),
  ).toBe(1.07);

  // 2. Reemplaza el precio contaminado de CriptoYa (1.019 ask / 1.056 bid) por el precio local real (1.070 / 1.057)
  const nowMs = Date.parse('2026-12-09T15:00:00.000Z');
  const contaminatedQuotes: CryptoQuote[] = [
    makeCrypto({
      slug: 'binancep2p',
      name: 'Binance P2P',
      ask: 1.019,
      totalAsk: 1.019,
      bid: 1.056,
      totalBid: 1.056,
      usdDepositMethod: 'p2p',
      arsWithdrawMethod: 'p2p',
    }),
    makeCrypto({
      slug: 'fiwind',
      name: 'Fiwind',
      ask: 1.062,
      totalAsk: 1.062,
      bid: 1.055,
      totalBid: 1.055,
      usdDepositMethod: 'cbu_ar',
      arsWithdrawMethod: 'cvu_cbu',
    }),
    makeCrypto({
      slug: 'belo',
      name: 'Belo',
      ask: 1.07,
      totalAsk: 1.07,
      bid: 1.053,
      totalBid: 1.053,
      usdDepositMethod: 'cbu_ar',
      arsWithdrawMethod: 'cvu_cbu',
    }),
    makeCrypto({
      slug: 'okexp2p',
      name: 'OKX P2P',
      ask: 1.097,
      totalAsk: 1.097,
      bid: 1.048,
      totalBid: 1.048,
      usdDepositMethod: 'p2p',
      arsWithdrawMethod: 'p2p',
    }),
  ];

  const sanitizedWithBinance = applyLocalArP2pUsdSanitization({
    quotes: contaminatedQuotes,
    binanceLocalArQuote: { ask: 1.07, bid: 1.057, fetchedAtMs: nowMs },
    nowMs,
  });

  const binanceVerified = sanitizedWithBinance.find(
    (q) => q.slug === 'binancep2p',
  )!;
  expect(binanceVerified.totalAsk).toBe(1.07);
  expect(binanceVerified.totalBid).toBe(1.057);
  expect(binanceVerified.usdDepositMethod).toBe('p2p');

  const okxVerified = sanitizedWithBinance.find((q) => q.slug === 'okexp2p')!;
  expect(okxVerified.totalAsk).toBe(1.097);
  expect(okxVerified.usdDepositMethod).toBe('p2p');

  // 3. Defensa en profundidad: si Binance P2P no responde, bloquea el 1.019 contaminado y lo excluye de arbitraje local
  const sanitizedFallback = applyLocalArP2pUsdSanitization({
    quotes: contaminatedQuotes,
    binanceLocalArQuote: null,
    nowMs,
  });
  const binanceBlocked = sanitizedFallback.find(
    (q) => q.slug === 'binancep2p',
  )!;
  expect(binanceBlocked.usdDepositMethod).toBe('international');

  const opps = computeArbitrageOpportunities({
    officialUsd: [
      makeBank({ slug: 'cocos-bank', name: 'Cocos Bank', ask: 1645 }),
    ],
    usdtUsd: sanitizedFallback,
    usdtArs: [
      makeCrypto({
        slug: 'satoshitango',
        name: 'SatoshiTango',
        totalBid: 1747.1,
        arsWithdrawMethod: 'cvu_cbu',
      }),
    ],
    usdtFees: {
      fiwind: { BSC: { withdraw: 0.5, time: 1796829000 } },
      belo: { BSC: { withdraw: 0.5, time: 1796829000 } },
      satoshitango: { BSC: { withdraw: 0, time: 1796829000 } },
    },
    options: {
      capitalArs: 3_000_000,
      onlyOperableNow: true,
      includeP2p: true,
      includeIncompatible: false,
    },
  });

  expect(opps.some((o) => o.buyUsdt.slug === 'binancep2p')).toBe(false);
  expect(opps[0].buyUsdt.slug).toBe('fiwind');
});

function createFakeKv(): KVNamespaceLike {
  const store = new Map<string, string>();
  return {
    async get(key: string, type?: 'text' | 'json') {
      const val = store.get(key);
      if (val === undefined) return null;
      return type === 'json' ? JSON.parse(val) : val;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

function makeFakeAlertOpp(
  profitPct: number,
  isP2pRoute = true,
): ArbitrageOpportunity {
  const capitalArs = 1_000_000;
  const netProfitArs = Math.round(capitalArs * (profitPct / 100));
  return {
    id: isP2pRoute ? 'opp-test-p2p' : 'opp-test-direct',
    stablecoin: 'USDT',
    bank: makeBank({ slug: 'brubank', name: 'Brubank', ask: 1630 }),
    buyUsdt: makeCrypto({
      slug: 'fiwind',
      name: 'Fiwind',
      totalAsk: 1.01,
    }),
    sellUsdt: makeCrypto({
      slug: isP2pRoute ? 'binancep2p' : 'satoshitango',
      name: isP2pRoute ? 'Binance P2P' : 'SatoshiTango',
      totalBid: 1700,
    }),
    capitalArs,
    usdAcquired: 613.5,
    usdtAcquiredGross: 607.4,
    withdrawFeeUsdt: 0,
    depositFeeUsdt: 0,
    totalTransferFeeUsdt: 0,
    transferFeePctOfCapital: 0,
    usdtNet: 607.4,
    finalArs: capitalArs + netProfitArs,
    additionalCostsArs: 0,
    includedTradingFeesEstArs: 0,
    netProfitArs,
    profitPct,
    usdTransferCompatibility: 'direct',
    cryptoTransferType: 'onchain',
    transferNetwork: 'TON',
    isTransferBonified: true,
    isTransferVerified: true,
    transferRequiresMemo: true,
    transferMinWithdrawUsdt: 1,
    transferMinDepositUsdt: null,
    transferMeetsMinimums: true,
    transferFeeUpdatedAt: null,
    availableNetworks: [],
    hasStaleData: false,
    hasClosedMarket: false,
    isUserPlanEligible: true,
    isP2pRoute,
    isOperable: true,
    warnings: [],
  };
}

test('alertas WhatsApp: máquina de estados anti-spam (0,5 %, escalones +0,3 % y bajada < 0,5 %)', () => {
  expect(computeProfitTier(0.49)).toBeNull();
  expect(computeProfitTier(0.5)).toBe(0);
  expect(computeProfitTier(0.79)).toBe(0);
  expect(computeProfitTier(0.8)).toBe(1);
  expect(computeProfitTier(1.09)).toBe(1);
  expect(computeProfitTier(1.1)).toBe(2);
  expect(computeProfitTier(1.4)).toBe(3);

  let sub: WhatsappAlertSubscriber = {
    id: 'sub-1',
    label: 'Matías',
    phone: '5491112345678',
    apiKey: '998877',
    enabled: true,
    createdAt: '2026-12-11T10:00:00.000Z',
    lastAlertState: 'below',
    lastAlertTier: null,
    lastNotifiedAt: null,
    lastNotifiedPct: null,
    lastEvent: null,
    lastError: null,
  };

  const applyDecision = (
    opp: ArbitrageOpportunity | null,
    nonP2pOpp: ArbitrageOpportunity | null = null,
  ): ReturnType<typeof evaluateSubscriberAlert> => {
    const decision = evaluateSubscriberAlert({
      subscriber: sub,
      bestOpportunity: opp,
      bestNonP2pOpportunity: nonP2pOpp,
      nowMs: 1_796_980_000_000,
    });
    if (decision.shouldSend) {
      sub = {
        ...sub,
        lastAlertState: decision.nextState,
        lastAlertTier: decision.nextTier,
        lastEvent: decision.event,
      };
    }
    return decision;
  };

  // 0,30 % -> por debajo de 0,5 %, no envía
  expect(applyDecision(makeFakeAlertOpp(0.3)).shouldSend).toBe(false);

  // 0,54 % -> cruza umbral inicial (tier 0) mostrando Con P2P y Sin P2P sin textos sobrantes
  const cross = applyDecision(
    makeFakeAlertOpp(0.54, true),
    makeFakeAlertOpp(0.32, false),
  );
  expect(cross.shouldSend).toBe(true);
  expect(cross.event).toBe('crossed_above');
  expect(cross.nextTier).toBe(0);
  expect(cross.message).toContain('*Con P2P:* *+0,54 %*');
  expect(cross.message).toContain('*Sin P2P:* *+0,32 %*');
  expect(cross.message).toContain('TON');
  expect(cross.message).toContain(DEFAULT_FINANZAS_PAGE_URL);
  expect(cross.message).not.toContain('Proximo aviso');
  expect(cross.message).not.toContain('Ver panel:');

  // 0,65 % y 0,79 % -> mismo escalón [0,5; 0,8), NO repite mensaje
  expect(applyDecision(makeFakeAlertOpp(0.65)).shouldSend).toBe(false);
  expect(applyDecision(makeFakeAlertOpp(0.79)).shouldSend).toBe(false);

  // 0,83 % -> sube al escalón +0,8 % (tier 1)
  const step1 = applyDecision(
    makeFakeAlertOpp(0.83, true),
    makeFakeAlertOpp(0.51, false),
  );
  expect(step1.shouldSend).toBe(true);
  expect(step1.event).toBe('step_up');
  expect(step1.nextTier).toBe(1);
  expect(step1.message).toContain('Subió sobre +0,80 %');
  expect(step1.message).toContain('*Sin P2P:* *+0,51 %*');
  expect(step1.message).toContain(DEFAULT_FINANZAS_PAGE_URL);
  expect(step1.message).not.toContain('Ver panel:');

  // Oscila a 0,72 % (sin bajar de 0,5 %) y vuelve a 0,85 % -> NO repite
  expect(applyDecision(makeFakeAlertOpp(0.72)).shouldSend).toBe(false);
  expect(applyDecision(makeFakeAlertOpp(0.85)).shouldSend).toBe(false);

  // 1,12 % -> sube al escalón +1,1 % (tier 2)
  const step2 = applyDecision(makeFakeAlertOpp(1.12));
  expect(step2.shouldSend).toBe(true);
  expect(step2.event).toBe('step_up');
  expect(step2.nextTier).toBe(2);

  // 0,41 % -> baja de +0,5 %, envía aviso único y resetea a below
  const dropped = applyDecision(
    makeFakeAlertOpp(0.41, true),
    makeFakeAlertOpp(0.22, false),
  );
  expect(dropped.shouldSend).toBe(true);
  expect(dropped.event).toBe('dropped_below');
  expect(dropped.message).toContain('*Con P2P:* +0,41 %');
  expect(dropped.message).toContain('*Sin P2P:* +0,22 %');
  expect(dropped.message).toContain(DEFAULT_FINANZAS_PAGE_URL);
  expect(dropped.message).not.toContain('Ver panel:');
  expect(sub.lastAlertState).toBe('below');
  expect(sub.lastAlertTier).toBeNull();

  // 0,38 % -> sigue below, silencio
  expect(applyDecision(makeFakeAlertOpp(0.38)).shouldSend).toBe(false);

  // 0,56 % -> vuelve a cruzar +0,5 % tras haber bajado
  const reCross = applyDecision(makeFakeAlertOpp(0.56));
  expect(reCross.shouldSend).toBe(true);
  expect(reCross.event).toBe('crossed_above');

  // Sin vueltas operables estando 'above' -> también dispara dropped_below
  const droppedNoOpps = applyDecision(null);
  expect(droppedNoOpps.shouldSend).toBe(true);
  expect(droppedNoOpps.event).toBe('dropped_below');
});

test('alertas WhatsApp: validación básica, enmascarado y resolución de URL', () => {
  expect(normalizeWhatsappPhone('+54 9 11 5555-1234')).toBe('5491155551234');
  expect(normalizeWhatsappPhone('005491155551234')).toBe('5491155551234');
  expect(normalizeWhatsappPhone('1234')).toBeNull();

  expect(maskWhatsappPhone('5491155551234')).toBe('+5491 ••••1234');
  expect(maskApiKey('9876543')).toBe('•••543');

  expect(resolveFinanzasPageUrl()).toBe(DEFAULT_FINANZAS_PAGE_URL);
  expect(resolveFinanzasPageUrl('https://finanzas.mi-dominio.com/algo')).toBe(
    'https://finanzas.mi-dominio.com/finanzas/',
  );
  expect(resolveFinanzasPageUrl('http://inseguro.test')).toBe(
    DEFAULT_FINANZAS_PAGE_URL,
  );
  expect(resolveFinanzasPageUrl('')).toBe(DEFAULT_FINANZAS_PAGE_URL);

  const pub = toPublicAlertSubscriber({
    id: '1',
    label: 'Test',
    provider: 'green_api',
    phone: '5491155551234@c.us',
    apiKey: 'supersecret123456',
    greenApiUrl: 'https://api.green-api.com',
    greenApiInstanceId: '1101234567',
    enabled: true,
    createdAt: '2026-12-11T00:00:00.000Z',
    lastAlertState: 'below',
    lastAlertTier: null,
    lastNotifiedAt: null,
    lastNotifiedPct: null,
    lastEvent: null,
    lastError: null,
  });
  expect('apiKey' in pub).toBe(false);
  expect('phone' in pub).toBe(false);
  expect(pub.maskedApiKey).toBe('•••456');
  expect(pub.maskedPhone).toBe('+5491 ••••1234');
});

test('alertas WhatsApp worker service: CRUD KV, reintento ante fallo y despacho P2P 1M ARS', async () => {
  const kv = createFakeKv();
  const env: WorkerEnv = {
    FINANZAS_HISTORY: kv,
    ASSETS: { fetch: async () => new Response('ok') },
  };

  const sentBodies: Array<{ url: string; chatId: string; message: string }> =
    [];
  let failGreenApi = false;
  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const body =
      typeof init?.body === 'string'
        ? (JSON.parse(init.body) as { chatId?: string; message?: string })
        : {};
    sentBodies.push({
      url,
      chatId: body.chatId ?? '',
      message: body.message ?? '',
    });
    if (failGreenApi) {
      return new Response(
        JSON.stringify({ message: 'ERROR: temporary issue' }),
        {
          status: 500,
        },
      );
    }
    return new Response(JSON.stringify({ idMessage: 'MSG-OK-1' }), {
      status: 200,
    });
  };

  // Alta
  const added = await addAlertSubscriber(
    env,
    {
      greenApiUrl: 'https://7107.api.greenapi.com',
      greenApiInstanceId: '710722859607',
      phone: '+54 9 11 4444-5555',
      apiKey: 'tokenSecretoPrueba123456',
      label: 'Matías',
    },
    { fetchImpl: mockFetch, nowMs: 1_796_980_000_000 },
  );
  expect(added.ok).toBe(true);
  if (!added.ok) return;
  expect(added.welcomeSent).toBe(true);
  expect(added.subscriber.maskedApiKey).toBe('•••456');
  expect(sentBodies.length).toBe(1);
  expect(sentBodies[0].chatId).toBe('5491144445555@c.us');
  expect(sentBodies[0].message).toContain(DEFAULT_FINANZAS_PAGE_URL);
  expect(sentBodies[0].message).not.toContain('Panel:');

  // Duplicado -> 409
  const dup = await addAlertSubscriber(
    env,
    {
      greenApiUrl: 'https://7107.api.greenapi.com',
      greenApiInstanceId: '710722859607',
      phone: '5491144445555@c.us',
      apiKey: 'tokenSecretoPrueba999999',
    },
    { fetchImpl: mockFetch },
  );
  expect(dup.ok).toBe(false);
  if (!dup.ok) expect(dup.status).toBe(409);

  // Snapshot con oportunidad > 0,5 % incluyendo P2P y alternativa sin P2P para $ 1.000.000
  const buildSnapshotForSellPrice = (sellPriceArs: number): MarketSnapshot => ({
    fetchedAt: '2026-12-11T12:00:00.000Z',
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1600,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: null },
      usdtUsd: { ok: true, status: 'live', updatedAt: null },
      usdtArs: { ok: true, status: 'live', updatedAt: null },
      fees: { ok: true, status: 'live', updatedAt: null },
    },
    officialUsd: [makeBank({ slug: 'brubank', name: 'Brubank', ask: 1600 })],
    usdtUsd: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        totalAsk: 1.0,
        usdDepositMethod: 'cbu_ar',
      }),
    ],
    usdtArs: [
      makeCrypto({
        slug: 'binancep2p',
        name: 'Binance P2P',
        totalBid: sellPriceArs,
        arsWithdrawMethod: 'p2p',
      }),
      makeCrypto({
        slug: 'satoshitango',
        name: 'SatoshiTango',
        totalBid: sellPriceArs - 4,
        arsWithdrawMethod: 'cvu_cbu',
      }),
    ],
    usdtFees: {
      fiwind: { TON: { withdraw: 0, time: 1796980000 } },
      binancep2p: { TON: { withdraw: 0, time: 1796980000 } },
      satoshitango: { TON: { withdraw: 0, time: 1796980000 } },
    },
    opportunities: [],
  });

  // Si Green-API falla, NO avanza lastAlertState y reintenta en el ciclo siguiente
  failGreenApi = true;
  const failedRun = await dispatchWhatsappAlertsForSnapshot(
    env,
    buildSnapshotForSellPrice(1612), // +0,75 %
    { fetchImpl: mockFetch, nowMs: 1_796_980_300_000 },
  );
  expect(failedRun.errors).toBe(1);
  expect(failedRun.sent).toBe(0);
  let listAfterFail = await getWhatsappAlertsPayload(env);
  expect(listAfterFail.subscribers[0].lastAlertState).toBe('below');
  expect(listAfterFail.subscribers[0].lastError).toContain('ERROR');

  // Se recupera Green-API -> reintenta y envía tier 0 (+0,75 %) con Con P2P + Sin P2P
  failGreenApi = false;
  const okRun = await dispatchWhatsappAlertsForSnapshot(
    env,
    buildSnapshotForSellPrice(1612),
    { fetchImpl: mockFetch, nowMs: 1_796_980_600_000 },
  );
  expect(okRun).toEqual({ checked: 1, sent: 1, errors: 0 });
  const dispatchedMsg = sentBodies[sentBodies.length - 1].message;
  expect(dispatchedMsg).toContain('*Con P2P:* *+0,75 %*');
  expect(dispatchedMsg).toContain('Binance P2P');
  expect(dispatchedMsg).toContain('*Sin P2P:* *+0,50 %*');
  expect(dispatchedMsg).toContain('SatoshiTango');
  expect(dispatchedMsg).toContain(DEFAULT_FINANZAS_PAGE_URL);
  expect(dispatchedMsg).not.toContain('Ver panel:');

  // Siguiente ciclo sigue en +0,75 % (mismo escalón) -> NO repite
  const repeatRun = await dispatchWhatsappAlertsForSnapshot(
    env,
    buildSnapshotForSellPrice(1612),
    { fetchImpl: mockFetch, nowMs: 1_796_980_900_000 },
  );
  expect(repeatRun).toEqual({ checked: 1, sent: 0, errors: 0 });

  // Sube a +0,90 % (escalón >= +0,80 %) -> envía step_up
  const stepRun = await dispatchWhatsappAlertsForSnapshot(
    env,
    buildSnapshotForSellPrice(1614.4),
    { fetchImpl: mockFetch, nowMs: 1_796_981_200_000 },
  );
  expect(stepRun).toEqual({ checked: 1, sent: 1, errors: 0 });

  // Test manual
  const testRes = await sendTestAlertToSubscriber(env, added.subscriber.id, {
    fetchImpl: mockFetch,
  });
  expect(testRes.ok).toBe(true);
  const testMsg = sentBodies[sentBodies.length - 1].message;
  expect(testMsg).toContain(DEFAULT_FINANZAS_PAGE_URL);
  expect(testMsg).not.toContain('Panel:');

  // Pausar -> no despacha nada cuando baja
  const paused = await updateAlertSubscriber(env, {
    id: added.subscriber.id,
    enabled: false,
  });
  expect(paused.ok).toBe(true);
  const pausedRun = await dispatchWhatsappAlertsForSnapshot(
    env,
    buildSnapshotForSellPrice(1600),
    { fetchImpl: mockFetch, nowMs: 1_796_981_500_000 },
  );
  expect(pausedRun).toEqual({ checked: 0, sent: 0, errors: 0 });

  // Eliminar
  const deleted = await deleteAlertSubscriber(env, added.subscriber.id);
  expect(deleted.ok).toBe(true);
  listAfterFail = await getWhatsappAlertsPayload(env);
  expect(listAfterFail.subscribers.length).toBe(0);
});

test('alertas WhatsApp personalizadas: validación, horario silencioso ART y modo Solo sin P2P', () => {
  const normalized = normalizeAlertPreferences({
    p2pMode: 'without_p2p',
    baseProfitPct: 1.234,
    stepProfitPct: 0.456,
    capitalArs: 2_500_000,
    quietHoursEnabled: true,
    quietStartArt: '23:00',
    quietEndArt: '8:00',
    useMyPlatforms: true,
    selectedBanks: ['Brubank', 'brubank'],
    selectedExchanges: ['Fiwind'],
    enabledPlans: ['brubank-ultra'],
  });
  expect(normalized).toEqual({
    p2pMode: 'without_p2p',
    baseProfitPct: 1.23,
    stepProfitPct: 0.46,
    capitalArs: 2_500_000,
    quietHoursEnabled: true,
    quietStartArt: '23:00',
    quietEndArt: '08:00',
    useMyPlatforms: true,
    selectedBanks: ['brubank'],
    selectedExchanges: ['fiwind'],
    enabledPlans: ['brubank-ultra'],
  });

  expect(validateAlertPreferencesInput({ baseProfitPct: 0.01 }).ok).toBe(false);
  expect(validateAlertPreferencesInput({ stepProfitPct: 15 }).ok).toBe(false);
  expect(validateAlertPreferencesInput({ capitalArs: 500 }).ok).toBe(false);
  expect(
    validateAlertPreferencesInput({
      quietHoursEnabled: true,
      quietStartArt: '22:00',
      quietEndArt: '22:00',
    }).ok,
  ).toBe(false);
  expect(
    validateAlertPreferencesInput({
      quietHoursEnabled: true,
      quietStartArt: '25:99',
      quietEndArt: '08:00',
    }).ok,
  ).toBe(false);
  expect(
    validateAlertPreferencesInput({
      useMyPlatforms: true,
      selectedBanks: [],
      selectedExchanges: ['fiwind'],
    }).ok,
  ).toBe(false);

  // Horario silencioso nocturno ART (UTC-3): 23:00–08:00 ART
  // 2026-12-11T02:30:00.000Z = 23:30 ART del 10/12 -> dentro de 23:00-08:00
  expect(
    isWithinQuietHoursArt(
      Date.parse('2026-12-11T02:30:00.000Z'),
      '23:00',
      '08:00',
    ),
  ).toBe(true);
  // 2026-12-11T11:00:00.000Z = 08:00 ART -> límite fin exclusivo, fuera de silencio
  expect(
    isWithinQuietHoursArt(
      Date.parse('2026-12-11T11:00:00.000Z'),
      '23:00',
      '08:00',
    ),
  ).toBe(false);
  // Franja diurna 13:00–15:00 ART -> 14:00 ART (17:00Z) dentro, 16:00 ART (19:00Z) fuera
  expect(
    isWithinQuietHoursArt(
      Date.parse('2026-12-11T17:00:00.000Z'),
      '13:00',
      '15:00',
    ),
  ).toBe(true);
  expect(
    isWithinQuietHoursArt(
      Date.parse('2026-12-11T19:00:00.000Z'),
      '13:00',
      '15:00',
    ),
  ).toBe(false);

  const subNoP2p: WhatsappAlertSubscriber = {
    id: 'sub-nop2p',
    label: 'SinP2P',
    phone: '5491112345678',
    apiKey: '998877',
    enabled: true,
    createdAt: '2026-12-11T10:00:00.000Z',
    preferences: {
      ...DEFAULT_WHATSAPP_ALERT_PREFERENCES,
      p2pMode: 'without_p2p',
      baseProfitPct: 0.7,
      stepProfitPct: 0.4,
      capitalArs: 2_000_000,
      quietHoursEnabled: true,
      quietStartArt: '23:00',
      quietEndArt: '08:00',
      useMyPlatforms: true,
      selectedBanks: ['brubank'],
      selectedExchanges: ['fiwind', 'satoshitango'],
      enabledPlans: [],
    },
    lastAlertState: 'below',
    lastAlertTier: null,
    lastNotifiedAt: null,
    lastNotifiedPct: null,
    lastEvent: null,
    lastError: null,
  };

  // En horario silencioso (23:30 ART), aunque haya oportunidad, no envía ni cambia estado
  const duringQuiet = evaluateSubscriberAlert({
    subscriber: subNoP2p,
    bestOpportunity: makeFakeAlertOpp(2.1, true),
    bestNonP2pOpportunity: makeFakeAlertOpp(0.95, false),
    nowMs: Date.parse('2026-12-11T02:30:00.000Z'),
  });
  expect(duringQuiet.shouldSend).toBe(false);
  expect(duringQuiet.nextState).toBe('below');
  expect(duringQuiet.nextTier).toBeNull();

  // Fuera de horario silencioso (12:00 ART = 15:00Z), evalúa solo Sin P2P y formatea sin bloque Con P2P
  const awakeDecision = evaluateSubscriberAlert({
    subscriber: subNoP2p,
    bestOpportunity: makeFakeAlertOpp(2.1, true),
    bestNonP2pOpportunity: makeFakeAlertOpp(0.95, false),
    nowMs: Date.parse('2026-12-11T15:00:00.000Z'),
  });
  expect(awakeDecision.shouldSend).toBe(true);
  expect(awakeDecision.event).toBe('crossed_above');
  expect(awakeDecision.notifiedPct).toBe(0.95);
  expect(awakeDecision.message).toContain('*Sin P2P:* *+0,95 %*');
  expect(awakeDecision.message).toContain('Mis plataformas');
  expect(awakeDecision.message).not.toContain('*Con P2P:*');

  // Si solo cambian horas silenciosas, las reglas de evaluación no cambiaron
  const basePrefs = normalizeAlertPreferences(subNoP2p.preferences);
  expect(
    haveAlertEvaluationRulesChanged(basePrefs, {
      ...basePrefs,
      quietStartArt: '22:00',
    }),
  ).toBe(false);
  expect(
    haveAlertEvaluationRulesChanged(basePrefs, {
      ...basePrefs,
      baseProfitPct: 0.9,
    }),
  ).toBe(true);
});

test('alertas WhatsApp worker service: legado KV, reglas independientes por usuario y PATCH', async () => {
  const kv = createFakeKv();
  // Mix en KV: 1 registro viejo CallMeBot (sin greenApiInstanceId -> se ignora) + 1 Green-API legado sin `preferences`
  await kv.put(
    'alerts:whatsapp:v1',
    JSON.stringify([
      {
        id: 'old-cmb',
        label: 'Viejo CMB',
        phone: '5491111112222',
        apiKey: '112233',
        enabled: true,
        createdAt: '2026-12-09T10:00:00.000Z',
        lastAlertState: 'below',
        lastAlertTier: null,
        lastNotifiedAt: null,
        lastNotifiedPct: null,
        lastEvent: null,
        lastError: null,
      },
      {
        id: 'legacy-1',
        label: 'Legado',
        provider: 'green_api',
        greenApiUrl: 'https://7107.api.greenapi.com',
        greenApiInstanceId: '710722859607',
        phone: '5491199990000@c.us',
        apiKey: 'tokenLegadoGreen123456',
        enabled: true,
        createdAt: '2026-12-10T10:00:00.000Z',
        lastAlertState: 'below',
        lastAlertTier: null,
        lastNotifiedAt: null,
        lastNotifiedPct: null,
        lastEvent: null,
        lastError: null,
      },
    ]),
  );

  const env: WorkerEnv = {
    FINANZAS_HISTORY: kv,
    ASSETS: { fetch: async () => new Response('ok') },
  };
  const sentMessages: string[] = [];
  const mockFetch: typeof fetch = async (_input, init) => {
    const body =
      typeof init?.body === 'string'
        ? (JSON.parse(init.body) as { message?: string })
        : {};
    sentMessages.push(body.message ?? '');
    return new Response(JSON.stringify({ idMessage: 'MSG-LEG-1' }), {
      status: 200,
    });
  };

  const initialList = await getWhatsappAlertsPayload(env);
  expect(initialList.subscribers).toHaveLength(1);
  expect(initialList.subscribers[0].id).toBe('legacy-1');
  expect(initialList.subscribers[0].preferences).toEqual(
    DEFAULT_WHATSAPP_ALERT_PREFERENCES,
  );

  // Segundo suscriptor: Solo sin P2P, umbral +0,8 %, capital $ 3.000.000, filtrado a Brubank + Fiwind
  const customAdd = await addAlertSubscriber(
    env,
    {
      greenApiUrl: 'https://7107.api.greenapi.com',
      greenApiInstanceId: '710722859607',
      phone: '+54 9 11 7777-8888',
      apiKey: 'tokenCustomGreen123456',
      label: 'Custom',
      sendWelcome: false,
      preferences: {
        p2pMode: 'without_p2p',
        baseProfitPct: 0.8,
        stepProfitPct: 0.4,
        capitalArs: 3_000_000,
        quietHoursEnabled: false,
        quietStartArt: '23:00',
        quietEndArt: '08:00',
        useMyPlatforms: true,
        selectedBanks: ['brubank'],
        selectedExchanges: ['fiwind'],
        enabledPlans: [],
      },
    },
    { fetchImpl: mockFetch, nowMs: 1_796_980_000_000 },
  );
  expect(customAdd.ok).toBe(true);
  if (!customAdd.ok) return;

  // Snapshot:
  // - Brubank + Fiwind -> Binance P2P da +1,20 % (1600 -> 1619.2)
  // - Brubank + Fiwind -> SatoshiTango (sin P2P) da +0,60 % (1600 -> 1609.6)
  // - Brubank + Fiwind -> Fiwind (sin P2P, permitido para Custom) da +0,30 % (1600 -> 1604.8)
  const snapshot: MarketSnapshot = {
    fetchedAt: '2026-12-11T15:00:00.000Z',
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1600,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: null },
      usdtUsd: { ok: true, status: 'live', updatedAt: null },
      usdtArs: { ok: true, status: 'live', updatedAt: null },
      fees: { ok: true, status: 'live', updatedAt: null },
    },
    officialUsd: [makeBank({ slug: 'brubank', name: 'Brubank', ask: 1600 })],
    usdtUsd: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        totalAsk: 1.0,
        usdDepositMethod: 'cbu_ar',
      }),
    ],
    usdtArs: [
      makeCrypto({
        slug: 'binancep2p',
        name: 'Binance P2P',
        totalBid: 1619.2,
        arsWithdrawMethod: 'p2p',
      }),
      makeCrypto({
        slug: 'satoshitango',
        name: 'SatoshiTango',
        totalBid: 1609.6,
        arsWithdrawMethod: 'cvu_cbu',
      }),
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        totalBid: 1604.8,
        arsWithdrawMethod: 'cvu_cbu',
      }),
    ],
    usdtFees: {
      fiwind: { TON: { withdraw: 0, time: 1796980000 } },
      binancep2p: { TON: { withdraw: 0, time: 1796980000 } },
      satoshitango: { TON: { withdraw: 0, time: 1796980000 } },
    },
    opportunities: [],
  };

  // Legado (Con P2P >= 0,5 %) dispara (+1,20 %); Custom (Solo sin P2P, solo Fiwind +0,30 % < 0,8 %) NO dispara
  const dispatch1 = await dispatchWhatsappAlertsForSnapshot(env, snapshot, {
    fetchImpl: mockFetch,
    nowMs: Date.parse('2026-12-11T15:00:00.000Z'),
  });
  expect(dispatch1).toEqual({ checked: 2, sent: 1, errors: 0 });
  expect(sentMessages[0]).toContain('Binance P2P');

  // PATCH inválido -> 400
  const invalidPatch = await updateAlertSubscriber(env, {
    id: customAdd.subscriber.id,
    preferences: { baseProfitPct: 99 },
  });
  expect(invalidPatch.ok).toBe(false);
  if (!invalidPatch.ok) expect(invalidPatch.status).toBe(400);

  // PATCH válido: baja umbral de Custom a 0,20 % y verifica reset de estado
  const patchedLegacy = await updateAlertSubscriber(env, {
    id: 'legacy-1',
    preferences: { baseProfitPct: 0.9 },
  });
  expect(patchedLegacy.ok).toBe(true);
  if (patchedLegacy.ok) {
    expect(patchedLegacy.subscriber.lastAlertState).toBe('below');
    expect(patchedLegacy.subscriber.lastAlertTier).toBeNull();
  }

  const patchedCustom = await updateAlertSubscriber(env, {
    id: customAdd.subscriber.id,
    preferences: { baseProfitPct: 0.2 },
  });
  expect(patchedCustom.ok).toBe(true);

  const dispatch2 = await dispatchWhatsappAlertsForSnapshot(env, snapshot, {
    fetchImpl: mockFetch,
    nowMs: Date.parse('2026-12-11T15:05:00.000Z'),
  });
  expect(dispatch2).toEqual({ checked: 2, sent: 2, errors: 0 });
  const customMsg = sentMessages[sentMessages.length - 1];
  expect(customMsg).toContain('*Sin P2P:* *+0,30 %*');
  expect(customMsg).toMatch(/\$\s*3\.000\.000/);
  expect(customMsg).toContain('Mis plataformas');
  expect(customMsg).not.toContain('*Con P2P:*');
});

test('ARQ (ex DolarApp): enriquecimiento dual USDT/USDC, redes USDC verificadas y expiración de fees', () => {
  const nowMs = Date.parse('2026-12-15T12:30:00.000Z');
  const nowSec = Math.floor(nowMs / 1000);

  // 1. mergeUsdtFeesSources con includeVerifiedDocs: true para USDC habilita dolarapp/arq, fiwind, ripio, etc.
  const usdcFees = mergeUsdtFeesSources({
    criptoya: {},
    includeVerifiedDocs: true,
    coin: 'USDC',
    nowMs,
  });
  expect(usdcFees.dolarapp?.POLYGON?.depositEnabled).toBe(true);
  expect(usdcFees.dolarapp?.POLYGON?.depositFee).toBe(0);
  expect(usdcFees.dolarapp?.ETHEREUM?.depositFee).toBe(3);
  expect(usdcFees.dolarapp?.POLYGON?.withdrawEnabled).toBe(false);
  expect(usdcFees.dolarapp?.POLYGON?.verified).toBe(true);
  expect(usdcFees.fiwind?.POLYGON?.withdraw).toBe(0.5);
  expect(usdcFees.ripio?.POLYGON?.depositEnabled).toBe(true);

  // 2. Fees de CriptoYa de ~15 días (ej. Decrypto) siguen verificados; >60 días (ej. ripioexchange abandonado) expiran con nowMs
  const activeLagFeeTime = nowSec - 15 * 24 * 60 * 60; // 15 días atrás
  const staleFeeTime = nowSec - 90 * 24 * 60 * 60; // 90 días atrás
  const usdtFees = mergeUsdtFeesSources({
    criptoya: parseCriptoYaUsdtFees({
      decrypto: {
        USDT: {
          ETHEREUM: { withdraw: 0.04, time: activeLagFeeTime },
          TRON: { withdraw: 4.08, time: activeLagFeeTime },
          BSC: { withdraw: 0, time: activeLagFeeTime },
        },
      },
      ripioexchange: {
        USDT: {
          BSC: { withdraw: 0.02, time: staleFeeTime },
        },
      },
      fiwind: {
        USDT: {
          POLYGON: { withdraw: 0.5, time: nowSec - 30 },
        },
      },
    }),
    includeVerifiedDocs: true,
    coin: 'USDT',
    nowMs,
  });
  expect(usdtFees.decrypto?.BSC?.verified).toBe(true);
  expect(usdtFees.ripioexchange?.BSC?.verified).toBe(false);
  expect(usdtFees.fiwind?.POLYGON?.verified).toBe(true);
  expect(usdtFees.dolarapp?.POLYGON?.depositEnabled).toBe(true);
  expect(usdtFees.dolarapp?.POLYGON?.depositFee).toBe(0);
  expect(usdtFees.dolarapp?.TRON?.depositEnabled).toBe(true);
  expect(usdtFees.dolarapp?.TRON?.depositFee).toBe(3);
  expect(usdtFees.dolarapp?.ETHEREUM?.depositFee).toBe(3);

  // Caso real Decrypto -> ARQ: suma retiro origen + depósito destino en Ethereum (0.04 + 3) y Tron (4.08 + 3)
  const decryptoToArqEth = evaluateSingleArbitrageRoute({
    bank: makeBank({ slug: 'balanz', name: 'Balanz', ask: 1640 }),
    buyUsdt: makeCrypto({
      slug: 'decrypto',
      name: 'Decrypto',
      totalAsk: 1.0567,
      usdDepositMethod: 'cbu_ar',
    }),
    sellUsdt: makeCrypto({
      slug: 'dolarapp',
      name: 'ARQ (DolarApp)',
      totalBid: 1755.2,
      arsWithdrawMethod: 'cvu_cbu',
    }),
    usdtFees,
    capitalArs: 1_000_000,
  });
  expect(decryptoToArqEth.transferNetwork).toBe('ETHEREUM');
  expect(decryptoToArqEth.withdrawFeeUsdt).toBe(0.04);
  expect(decryptoToArqEth.depositFeeUsdt).toBe(3);
  expect(decryptoToArqEth.totalTransferFeeUsdt).toBe(3.04);
  expect(decryptoToArqEth.isOperable).toBe(true);
  const tronOpt = decryptoToArqEth.availableNetworks.find(
    (n) => n.network === 'TRON',
  );
  expect(tronOpt?.totalFeeUsdt).toBe(7.08);

  // 3. applyArqDualStablecoinEnrichment elige ComparaDólar `arq` más fresco y lo espeja en USDT/ARS
  const staleCyDolarapp = makeCrypto({
    slug: 'dolarapp',
    name: 'ARQ (DolarApp)',
    bid: 1745,
    totalBid: 1745,
    time: nowSec - 60,
    arsWithdrawMethod: 'cvu_cbu',
    url: 'https://arqfinance.com/',
  });
  const enriched = applyArqDualStablecoinEnrichment({
    usdcArs: [staleCyDolarapp],
    usdtArs: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        bid: 1751,
        totalBid: 1751,
        time: nowSec - 15,
      }),
    ],
    comparaDolarUsdc: [
      {
        slug: 'eluter',
        bid: 1790,
        totalBid: 1790,
        time: new Date(nowMs - 10_000).toISOString(),
        conditions: 'Solo para PyMEs',
        stale: false,
      },
      {
        slug: 'arq',
        ask: 1761.5,
        totalAsk: 1761.5,
        bid: 1758.5,
        totalBid: 1758.5,
        time: new Date(nowMs - 10_000).toISOString(),
        conditions: null,
        stale: false,
        url: 'https://arqfinance.com/',
      },
    ],
    nowMs,
    staleThresholdSeconds: 300,
  });

  expect(enriched.usdcArs[0].slug).toBe('dolarapp');
  expect(enriched.usdcArs[0].totalBid).toBe(1758.5);
  expect(enriched.usdcArs.some((q) => q.slug === 'eluter')).toBe(false);
  const arqUsdt = enriched.usdtArs.find((q) => q.slug === 'dolarapp');
  expect(arqUsdt?.totalBid).toBe(1758.5);

  // 4. Circuito completo sin P2P vendiendo USDT y USDC en ARQ (dolarapp) vía Polygon
  const bank = makeBank({ slug: 'brubank', name: 'Brubank', ask: 1645 });
  const opps = computeArbitrageOpportunities({
    officialUsd: [bank],
    usdtUsd: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        totalAsk: 1.06,
        usdDepositMethod: 'cbu_ar',
      }),
    ],
    usdtArs: enriched.usdtArs,
    usdtFees,
    usdcUsd: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        totalAsk: 1.061,
        usdDepositMethod: 'cbu_ar',
      }),
    ],
    usdcArs: enriched.usdcArs,
    usdcFees,
    options: {
      capitalArs: 1_000_000,
      onlyOperableNow: true,
      includeP2p: false,
    },
  });

  expect(opps.length).toBeGreaterThanOrEqual(2);
  expect(opps[0].sellUsdt.slug).toBe('dolarapp');
  expect(opps[0].stablecoin).toBe('USDT');
  expect(opps[0].transferNetwork).toBe('POLYGON');
  expect(opps[0].isOperable).toBe(true);
  expect(
    opps.some((o) => o.sellUsdt.slug === 'dolarapp' && o.stablecoin === 'USDC'),
  ).toBe(true);
});

test('Binance P2P ARS: filtra comerciantes locales, descuenta taker fee e inyecta USDC/ARS', () => {
  const rawBinanceArs = {
    data: [
      {
        advertiser: { userType: 'user', monthFinishRate: 0.7 },
        adv: {
          price: '1775.00',
          surplusAmount: '5000',
          minSingleTransAmount: '100000',
          maxSingleTransAmount: '5000000',
          isTradable: true,
          tradeMethods: [{ identifier: 'BankArgentina' }],
        },
      },
      {
        advertiser: { userType: 'merchant', monthFinishRate: 0.99 },
        adv: {
          price: '1765.00',
          surplusAmount: '5000',
          minSingleTransAmount: '100000',
          maxSingleTransAmount: '5000000',
          isTradable: true,
          tradeMethods: [{ identifier: 'CashInPerson' }], // no bancario local
        },
      },
      {
        advertiser: { userType: 'merchant', monthFinishRate: 0.995 },
        adv: {
          price: '1754.00',
          surplusAmount: '10000',
          minSingleTransAmount: '200000',
          maxSingleTransAmount: '8000000',
          isTradable: true,
          tradeMethods: [{ identifier: 'BankArgentina' }],
        },
      },
    ],
  };

  const parsed = parseBinanceP2pLocalArsPrice(rawBinanceArs, {
    targetArsAmount: 1_000_000,
  });
  expect(parsed).not.toBeNull();
  expect(parsed!.bid).toBe(1754);
  expect(parsed!.totalBid).toBeLessThan(1754);
  expect(parsed!.totalBid).toBeGreaterThan(1753);

  const nowMs = Date.parse('2026-12-15T12:30:00.000Z');
  const sanitized = applyBinanceP2pArsSanitization({
    quotes: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        bid: 1750,
        totalBid: 1750,
        arsWithdrawMethod: 'cvu_cbu',
      }),
    ],
    binanceLocalArsQuote: {
      bid: parsed!.bid,
      totalBid: parsed!.totalBid,
      fetchedAtMs: nowMs,
    },
    nowMs,
  });
  expect(sanitized[0].slug).toBe('binancep2p');
  expect(sanitized[0].totalBid).toBe(parsed!.totalBid);
  expect(sanitized[0].arsWithdrawMethod).toBe('p2p');
});

test('operabilidad estricta: fees desconocidos o no verificados no son operables ni disparan alertas', () => {
  const bank = makeBank({ slug: 'brubank', name: 'Brubank', ask: 1600 });
  const buy = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalAsk: 1.0,
    usdDepositMethod: 'cbu_ar',
  });
  const sell = makeCrypto({
    slug: 'satoshitango',
    name: 'SatoshiTango',
    totalBid: 1760,
    arsWithdrawMethod: 'cvu_cbu',
  });

  // Fee desconocido (`withdraw: null`, `time: 0`) -> NO operable y emite warning
  const unknownRoute = evaluateSingleArbitrageRoute({
    bank,
    buyUsdt: buy,
    sellUsdt: sell,
    usdtFees: {
      fiwind: { POLYGON: { withdraw: null, time: 0, verified: false } },
      satoshitango: {
        POLYGON: { withdraw: 0, time: 1797337000, verified: true },
      },
    },
    capitalArs: 1_000_000,
  });
  expect(unknownRoute.isOperable).toBe(false);
  expect(unknownRoute.warnings).toContain(
    'Costo de retiro on-chain desconocido',
  );

  // En alertas: si la única ruta tiene fee no verificado (`time: 0`), no dispara aunque el profit aparente sea alto
  const unverifiedSnapshot: MarketSnapshot = {
    fetchedAt: '2026-12-15T15:00:00.000Z',
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1600,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: null },
      usdtUsd: { ok: true, status: 'live', updatedAt: null },
      usdtArs: { ok: true, status: 'live', updatedAt: null },
      fees: { ok: true, status: 'live', updatedAt: null },
    },
    officialUsd: [bank],
    usdtUsd: [buy],
    usdtArs: [sell],
    usdtFees: {
      fiwind: { POLYGON: { withdraw: 0, time: 0, verified: false } },
      satoshitango: { POLYGON: { withdraw: 0, time: 0, verified: false } },
    },
    opportunities: [],
  };
  const selected = selectBestAlertOpportunities(unverifiedSnapshot);
  expect(selected.withP2p).toBeNull();
  expect(selected.withoutP2p).toBeNull();
});

test('alertas WhatsApp worker service: consulta snapshot por bucket de volumen según capital del usuario', async () => {
  const kv = createFakeKv();
  const env: WorkerEnv = {
    FINANZAS_HISTORY: kv,
    ASSETS: { fetch: async () => new Response('ok') },
  };
  const sentCalls: string[] = [];
  const mockFetch: typeof fetch = async (input) => {
    sentCalls.push(typeof input === 'string' ? input : input.toString());
    return new Response(JSON.stringify({ idMessage: 'MSG-CAP-1' }), {
      status: 200,
    });
  };

  await addAlertSubscriber(
    env,
    {
      greenApiUrl: 'https://7107.api.greenapi.com',
      greenApiInstanceId: '710722859607',
      phone: '+54 9 11 3333-4444',
      apiKey: 'tokenBallenaGreen123456',
      label: 'Ballena',
      sendWelcome: false,
      preferences: {
        ...DEFAULT_WHATSAPP_ALERT_PREFERENCES,
        capitalArs: 4_000_000,
        baseProfitPct: 0.5,
      },
    },
    { fetchImpl: mockFetch, nowMs: 1_797_337_000_000 },
  );

  const makeSnap = (cap: number, sellBid: number): MarketSnapshot => ({
    fetchedAt: '2026-12-15T15:00:00.000Z',
    capitalArs: cap,
    volumeUsdt: Math.round(cap / 1600),
    referenceUsdAsk: 1600,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: null },
      usdtUsd: { ok: true, status: 'live', updatedAt: null },
      usdtArs: { ok: true, status: 'live', updatedAt: null },
      fees: { ok: true, status: 'live', updatedAt: null },
    },
    officialUsd: [makeBank({ slug: 'brubank', name: 'Brubank', ask: 1600 })],
    usdtUsd: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        totalAsk: 1.0,
        usdDepositMethod: 'cbu_ar',
      }),
    ],
    usdtArs: [
      makeCrypto({
        slug: 'satoshitango',
        name: 'SatoshiTango',
        totalBid: sellBid,
        arsWithdrawMethod: 'cvu_cbu',
      }),
    ],
    usdtFees: {
      fiwind: { TON: { withdraw: 0, time: 1797337000 } },
      satoshitango: { TON: { withdraw: 0, time: 1797337000 } },
    },
    opportunities: [],
  });

  const requestedCapitals: number[] = [];
  // En el bucket de 1M (base) habría +1,0 %, pero en el bucket real de 4M por slippage hay solo +0,2 % (< 0,5 %)
  const res = await dispatchWhatsappAlertsForSnapshot(
    env,
    makeSnap(1_000_000, 1616),
    {
      fetchImpl: mockFetch,
      nowMs: Date.parse('2026-12-15T15:00:00.000Z'),
      getSnapshotForCapital: async (cap) => {
        requestedCapitals.push(cap);
        return makeSnap(cap, 1603.2);
      },
    },
  );
  expect(requestedCapitals).toEqual([4_000_000]);
  expect(res).toEqual({ checked: 1, sent: 0, errors: 0 });
  expect(sentCalls).toHaveLength(0);
});

test('vigencia de dólar oficial: admite hasta 1 hora en horario abierto y descarta al superar 1h o llegar al cierre', () => {
  // 12:15 ART (martes hábil, Banco del Sol 10:00–15:00 ART abierto)
  const openNowMs = Date.parse('2026-12-15T15:15:00.000Z');
  // 15:05 ART (martes hábil, Banco del Sol cerrado desde las 15:00 ART)
  const closedNowMs = Date.parse('2026-12-15T18:05:00.000Z');

  // 1. 34 minutos sin actualizar en horario abierto: sigue vigente aunque upstream marque stale
  expect(isOfficialUsdQuoteStale(2040, true)).toBe(false);
  // 2. 61 minutos sin actualizar (> 1 hora): pasa a desactualizada
  expect(isOfficialUsdQuoteStale(3660, false)).toBe(true);
  // 3. Sin lastSeenAt (ageSeconds null): respeta el flag del upstream
  expect(isOfficialUsdQuoteStale(null, true)).toBe(true);
  expect(isOfficialUsdQuoteStale(null, false)).toBe(false);

  const buyFiwind = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalAsk: 1.0,
    usdDepositMethod: 'cbu_ar',
  });
  const sellSatoshitango = makeCrypto({
    slug: 'satoshitango',
    name: 'SatoshiTango',
    totalBid: 1750,
    arsWithdrawMethod: 'cvu_cbu',
  });
  const fees = {
    fiwind: { TON: { withdraw: 0, time: 1797345000 } },
    satoshitango: { TON: { withdraw: 0, time: 1797345000 } },
  };

  const openBank34Min = enrichOfficialUsdQuote({
    slug: 'banco-del-sol',
    rawName: 'Banco del Sol',
    ask: 1642,
    bid: 1590,
    isBank: true,
    apiIs24x7: false,
    apiHours: { open: '10:00', close: '15:00' },
    conditions: null,
    lastSeenAt: new Date(openNowMs - 2040 * 1000).toISOString(),
    ageSeconds: 2040,
    isStale: isOfficialUsdQuoteStale(2040, true),
    url: 'https://www.bancodelsol.com/',
    nowMs: openNowMs,
  });
  expect(openBank34Min.marketStatus).toBe('open');
  expect(openBank34Min.isStale).toBe(false);

  const openRoute = evaluateSingleArbitrageRoute({
    bank: openBank34Min,
    buyUsdt: buyFiwind,
    sellUsdt: sellSatoshitango,
    usdtFees: fees,
    capitalArs: 1_000_000,
  });
  expect(openRoute.isOperable).toBe(true);

  const openBank61Min = {
    ...openBank34Min,
    ageSeconds: 3660,
    isStale: isOfficialUsdQuoteStale(3660, false),
  };
  const staleRoute = evaluateSingleArbitrageRoute({
    bank: openBank61Min,
    buyUsdt: buyFiwind,
    sellUsdt: sellSatoshitango,
    usdtFees: fees,
    capitalArs: 1_000_000,
  });
  expect(staleRoute.isOperable).toBe(false);

  // Al llegar al cierre (15:05 ART), incluso con 1 minuto de antigüedad deja de ser operable
  const closedBank1Min = enrichOfficialUsdQuote({
    slug: 'banco-del-sol',
    rawName: 'Banco del Sol',
    ask: 1642,
    bid: 1590,
    isBank: true,
    apiIs24x7: false,
    apiHours: { open: '10:00', close: '15:00' },
    conditions: null,
    lastSeenAt: new Date(closedNowMs - 60 * 1000).toISOString(),
    ageSeconds: 60,
    isStale: isOfficialUsdQuoteStale(60, false),
    url: 'https://www.bancodelsol.com/',
    nowMs: closedNowMs,
  });
  expect(closedBank1Min.isStale).toBe(false);
  expect(closedBank1Min.marketStatus).toBe('closed');
  const closedRoute = evaluateSingleArbitrageRoute({
    bank: closedBank1Min,
    buyUsdt: buyFiwind,
    sellUsdt: sellSatoshitango,
    usdtFees: fees,
    capitalArs: 1_000_000,
  });
  expect(closedRoute.isOperable).toBe(false);
});

test('alertas WhatsApp: recordatorio horario (still_above) mientras sigue positivo', async () => {
  expect(ALERT_REMINDER_INTERVAL_MS).toBe(60 * 60 * 1000);

  const t0 = Date.parse('2026-12-16T15:00:00.000Z'); // 12:00 ART
  const minMs = 60_000;

  let sub: WhatsappAlertSubscriber = {
    id: 'sub-reminder',
    label: 'Estable',
    phone: '5491155556666',
    apiKey: 'secret12',
    enabled: true,
    createdAt: new Date(t0 - 10 * minMs).toISOString(),
    lastAlertState: 'below',
    lastAlertTier: null,
    lastNotifiedAt: null,
    lastNotifiedPct: null,
    lastEvent: null,
    lastError: null,
    aboveSinceAt: null,
  };

  const applyAt = (
    offsetMinutes: number,
    oppPct: number | null,
    nonP2pPct: number | null = null,
    prefsOverride?: WhatsappAlertSubscriber['preferences'],
  ): ReturnType<typeof evaluateSubscriberAlert> => {
    const nowMs = t0 + offsetMinutes * minMs;
    const targetSub = prefsOverride
      ? { ...sub, preferences: prefsOverride }
      : sub;
    const decision = evaluateSubscriberAlert({
      subscriber: targetSub,
      bestOpportunity: oppPct !== null ? makeFakeAlertOpp(oppPct, true) : null,
      bestNonP2pOpportunity:
        nonP2pPct !== null ? makeFakeAlertOpp(nonP2pPct, false) : null,
      nowMs,
    });
    if (decision.shouldSend) {
      sub = {
        ...targetSub,
        lastAlertState: decision.nextState,
        lastAlertTier: decision.nextTier,
        lastEvent: decision.event,
        lastNotifiedAt: new Date(nowMs).toISOString(),
        lastNotifiedPct: decision.notifiedPct ?? null,
        aboveSinceAt: decision.nextAboveSinceAt ?? null,
      };
    }
    return decision;
  };

  // t0: cruza umbral inicial con +0,60 % -> crossed_above y fija aboveSinceAt = t0
  const cross = applyAt(0, 0.6, 0.42);
  expect(cross.shouldSend).toBe(true);
  expect(cross.event).toBe('crossed_above');
  expect(cross.nextAboveSinceAt).toBe(new Date(t0).toISOString());

  // t0 + 20 min: sube a +0,90 % (escalón >= 0,80 %) -> step_up y conserva aboveSinceAt = t0
  const step = applyAt(20, 0.9, 0.58);
  expect(step.shouldSend).toBe(true);
  expect(step.event).toBe('step_up');
  expect(step.nextTier).toBe(1);
  expect(step.nextAboveSinceAt).toBe(new Date(t0).toISOString());

  // t0 + 75 min (55 min desde step_up): sigue estable en +0,90 % -> silencio
  expect(applyAt(75, 0.9, 0.58).shouldSend).toBe(false);

  // t0 + 80 min (60 min desde step_up): recordatorio horario still_above (1 h 20 min en positivo)
  const reminder1 = applyAt(80, 0.9, 0.58);
  expect(reminder1.shouldSend).toBe(true);
  expect(reminder1.event).toBe('still_above');
  expect(reminder1.nextState).toBe('above');
  expect(reminder1.nextTier).toBe(1);
  expect(reminder1.nextAboveSinceAt).toBe(new Date(t0).toISOString());
  expect(reminder1.notifiedPct).toBe(0.9);
  expect(reminder1.message).toContain('Sigue positivo (1 h 20 min)');
  expect(reminder1.message).toContain('*Con P2P:* *+0,90 %*');
  expect(reminder1.message).toContain('*Sin P2P:* *+0,58 %*');

  // t0 + 85 min: baja leve a +0,75 % (sigue >= 0,50 %) -> silencio y conserva nextTier=1
  expect(applyAt(85, 0.75, 0.52).shouldSend).toBe(false);

  // Oscila a +0,85 % dentro de la hora -> sigue conservando tier 1, NO dispara step_up falso
  expect(applyAt(110, 0.85, 0.55).shouldSend).toBe(false);

  // t0 + 140 min (60 min desde reminder1): nuevo recordatorio horario (2 h 20 min en positivo)
  const reminder2 = applyAt(140, 0.75, 0.52);
  expect(reminder2.shouldSend).toBe(true);
  expect(reminder2.event).toBe('still_above');
  expect(reminder2.nextTier).toBe(1);
  expect(reminder2.message).toContain('Sigue positivo (2 h 20 min)');
  expect(reminder2.message).toContain('*Con P2P:* *+0,75 %*');

  // Modo Solo sin P2P con still_above -> solo bloque Sin P2P
  const noP2pReminder = evaluateSubscriberAlert({
    subscriber: {
      ...sub,
      preferences: {
        ...DEFAULT_WHATSAPP_ALERT_PREFERENCES,
        p2pMode: 'without_p2p',
      },
    },
    bestOpportunity: makeFakeAlertOpp(1.4, true),
    bestNonP2pOpportunity: makeFakeAlertOpp(0.68, false),
    nowMs: t0 + 200 * minMs,
  });
  expect(noP2pReminder.shouldSend).toBe(true);
  expect(noP2pReminder.event).toBe('still_above');
  expect(noP2pReminder.message).toContain('Sigue positivo (3 h 20 min)');
  expect(noP2pReminder.message).toContain('*Sin P2P:* *+0,68 %*');
  expect(noP2pReminder.message).not.toContain('*Con P2P:*');

  // Horario silencioso ART suprime still_above y dispara al salir de la franja
  const quietWindow = {
    ...DEFAULT_WHATSAPP_ALERT_PREFERENCES,
    quietHoursEnabled: true,
    quietStartArt: '14:00',
    quietEndArt: '15:00',
  };
  // t0 + 140 min fue 14:20 ART -> t0 + 200 min = 15:20 ART, probamos a 14:35 ART (17:35Z = t0 + 155m, esperando >= 60m desde 14:20 ART no alcanza)
  // Forzamos lastNotifiedAt 70 min antes de 14:30 ART
  const quietSuppressed = evaluateSubscriberAlert({
    subscriber: {
      ...sub,
      preferences: quietWindow,
      lastNotifiedAt: new Date(
        Date.parse('2026-12-16T16:15:00.000Z'),
      ).toISOString(),
    },
    bestOpportunity: makeFakeAlertOpp(0.85, true),
    nowMs: Date.parse('2026-12-16T17:30:00.000Z'), // 14:30 ART dentro de 14:00-15:00
  });
  expect(quietSuppressed.shouldSend).toBe(false);

  const afterQuiet = evaluateSubscriberAlert({
    subscriber: {
      ...sub,
      preferences: quietWindow,
      lastNotifiedAt: new Date(
        Date.parse('2026-12-16T16:15:00.000Z'),
      ).toISOString(),
    },
    bestOpportunity: makeFakeAlertOpp(0.85, true),
    nowMs: Date.parse('2026-12-16T18:05:00.000Z'), // 15:05 ART fuera de silencio
  });
  expect(afterQuiet.shouldSend).toBe(true);
  expect(afterQuiet.event).toBe('still_above');

  // Compatibilidad con suscriptor legado en KV sin aboveSinceAt (usa lastNotifiedAt)
  const legacyAbove = evaluateSubscriberAlert({
    subscriber: {
      ...sub,
      aboveSinceAt: undefined,
      lastNotifiedAt: new Date(t0).toISOString(),
    },
    bestOpportunity: makeFakeAlertOpp(0.72, true),
    nowMs: t0 + 60 * minMs,
  });
  expect(legacyAbove.shouldSend).toBe(true);
  expect(legacyAbove.event).toBe('still_above');
  expect(legacyAbove.message).toContain('Sigue positivo (1 h)');
  expect(legacyAbove.nextAboveSinceAt).toBe(new Date(t0).toISOString());

  // Al bajar del umbral limpia aboveSinceAt
  const dropped = applyAt(210, 0.3, 0.2);
  expect(dropped.shouldSend).toBe(true);
  expect(dropped.event).toBe('dropped_below');
  expect(dropped.nextState).toBe('below');
  expect(dropped.nextAboveSinceAt).toBeNull();

  // Persistencia en KV y reintento ante error en dispatchWhatsappAlertsForSnapshot
  const kv = createFakeKv();
  const env: WorkerEnv = {
    FINANZAS_HISTORY: kv,
    ASSETS: { fetch: async () => new Response('ok') },
  };
  const sentMessages: string[] = [];
  let failGreenApi = false;
  const mockFetch: typeof fetch = async (_input, init) => {
    const body =
      typeof init?.body === 'string'
        ? (JSON.parse(init.body) as { message?: string })
        : {};
    sentMessages.push(body.message ?? '');
    if (failGreenApi) {
      return new Response(JSON.stringify({ message: 'ERROR: temporary' }), {
        status: 500,
      });
    }
    return new Response(JSON.stringify({ idMessage: 'MSG-REM-1' }), {
      status: 200,
    });
  };

  await addAlertSubscriber(
    env,
    {
      greenApiUrl: 'https://7107.api.greenapi.com',
      greenApiInstanceId: '710722859607',
      phone: '+54 9 11 7777-8888',
      apiKey: 'tokenReminderGreen123456',
      label: 'KV Reminder',
      sendWelcome: false,
    },
    { fetchImpl: mockFetch, nowMs: t0 },
  );

  const stableSnap: MarketSnapshot = {
    fetchedAt: new Date(t0).toISOString(),
    capitalArs: 1_000_000,
    volumeUsdt: 625,
    referenceUsdAsk: 1600,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: null },
      usdtUsd: { ok: true, status: 'live', updatedAt: null },
      usdtArs: { ok: true, status: 'live', updatedAt: null },
      fees: { ok: true, status: 'live', updatedAt: null },
    },
    officialUsd: [makeBank({ slug: 'brubank', name: 'Brubank', ask: 1600 })],
    usdtUsd: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        totalAsk: 1.0,
        usdDepositMethod: 'cbu_ar',
      }),
    ],
    usdtArs: [
      makeCrypto({
        slug: 'satoshitango',
        name: 'SatoshiTango',
        totalBid: 1614.4, // +0,90 %
        arsWithdrawMethod: 'cvu_cbu',
      }),
    ],
    usdtFees: {
      fiwind: { TON: { withdraw: 0, time: Math.floor(t0 / 1000) } },
      satoshitango: { TON: { withdraw: 0, time: Math.floor(t0 / 1000) } },
    },
    opportunities: [],
  };

  // t0: cruza sobre 0,50 % con +0,90 %
  const firstRun = await dispatchWhatsappAlertsForSnapshot(env, stableSnap, {
    fetchImpl: mockFetch,
    nowMs: t0,
  });
  expect(firstRun).toEqual({ checked: 1, sent: 1, errors: 0 });
  const afterCross = await getWhatsappAlertsPayload(env);
  expect(afterCross.subscribers[0].lastEvent).toBe('crossed_above');
  expect(afterCross.subscribers[0].aboveSinceAt).toBe(
    new Date(t0).toISOString(),
  );

  // t0 + 60 min: falla Green-API -> no actualiza lastNotifiedAt ni lastEvent
  failGreenApi = true;
  const failedReminder = await dispatchWhatsappAlertsForSnapshot(
    env,
    stableSnap,
    {
      fetchImpl: mockFetch,
      nowMs: t0 + 60 * minMs,
    },
  );
  expect(failedReminder).toEqual({ checked: 1, sent: 0, errors: 1 });
  const afterFail = await getWhatsappAlertsPayload(env);
  expect(afterFail.subscribers[0].lastEvent).toBe('crossed_above');
  expect(afterFail.subscribers[0].lastNotifiedAt).toBe(
    new Date(t0).toISOString(),
  );

  // t0 + 65 min: Green-API responde OK -> reintenta still_above y persiste en KV
  failGreenApi = false;
  const retriedReminder = await dispatchWhatsappAlertsForSnapshot(
    env,
    stableSnap,
    {
      fetchImpl: mockFetch,
      nowMs: t0 + 65 * minMs,
    },
  );
  expect(retriedReminder).toEqual({ checked: 1, sent: 1, errors: 0 });
  const lastMsg = sentMessages[sentMessages.length - 1];
  expect(lastMsg).toContain('Sigue positivo (1 h 5 min)');
  expect(lastMsg).toContain('+0,90 %');

  const afterReminder = await getWhatsappAlertsPayload(env);
  expect(afterReminder.subscribers[0].lastEvent).toBe('still_above');
  expect(afterReminder.subscribers[0].aboveSinceAt).toBe(
    new Date(t0).toISOString(),
  );
  expect(afterReminder.subscribers[0].lastNotifiedAt).toBe(
    new Date(t0 + 65 * minMs).toISOString(),
  );
});

test('Green-API: validadores, anti-SSRF, enmascarado y parser de respuesta', () => {
  expect(normalizeGreenApiUrl()).toBe(GREEN_API_DEFAULT_URL);
  expect(normalizeGreenApiUrl('   ')).toBe(GREEN_API_DEFAULT_URL);
  expect(normalizeGreenApiUrl('https://7103.api.greenapi.com/extra')).toBe(
    'https://7103.api.greenapi.com',
  );
  expect(normalizeGreenApiUrl('7103.api.green-api.com')).toBe(
    'https://7103.api.green-api.com',
  );
  // Anti-SSRF: rechaza dominios ajenos, http inseguro, puertos o credenciales
  expect(normalizeGreenApiUrl('http://api.green-api.com')).toBeNull();
  expect(normalizeGreenApiUrl('https://169.254.169.254/latest')).toBeNull();
  expect(normalizeGreenApiUrl('https://evil.example')).toBeNull();
  expect(normalizeGreenApiUrl('https://api.green-api.com:8443')).toBeNull();
  expect(
    normalizeGreenApiUrl('https://user:pass@api.green-api.com'),
  ).toBeNull();

  expect(normalizeGreenApiInstanceId(' 1101234567 ')).toBe('1101234567');
  expect(normalizeGreenApiInstanceId('12a')).toBeNull();
  expect(normalizeGreenApiToken('abc123def456ghi789jkl012')).toBe(
    'abc123def456ghi789jkl012',
  );
  expect(normalizeGreenApiToken('corto')).toBeNull();

  expect(normalizeGreenApiChatId('+54 9 11 5555-1234')).toBe(
    '5491155551234@c.us',
  );
  expect(normalizeGreenApiChatId('5491155551234@C.US')).toBe(
    '5491155551234@c.us',
  );
  expect(normalizeGreenApiChatId('120363352639283697@G.US')).toBe(
    '120363352639283697@g.us',
  );
  expect(normalizeGreenApiChatId('invalid@g.us')).toBeNull();

  expect(maskGreenApiTarget('120363352639283697@g.us')).toBe('Grupo ••••3697');
  expect(maskGreenApiTarget('5491155551234@c.us')).toBe('+5491 ••••1234');

  expect(
    buildGreenApiSendMessageUrl(
      'https://api.green-api.com',
      '1101234567',
      'tokenSecreto123456',
    ),
  ).toBe(
    'https://api.green-api.com/waInstance1101234567/sendMessage/tokenSecreto123456',
  );
  expect(
    buildGreenApiGetContactsUrl(
      'https://api.green-api.com',
      '1101234567',
      'tokenSecreto123456',
      true,
    ),
  ).toBe(
    'https://api.green-api.com/waInstance1101234567/getContacts/tokenSecreto123456?group=true',
  );

  expect(isGreenApiResponseOk(200, '{"idMessage":"BAE5F4886F6F2D05"}').ok).toBe(
    true,
  );
  expect(isGreenApiResponseOk(401, '{"message":"Unauthorized"}').ok).toBe(
    false,
  );
  const quotaRes = isGreenApiResponseOk(466, '{}');
  expect(quotaRes.ok).toBe(false);
  expect(quotaRes.error).toContain('3 chats');

  const pubGreen = toPublicAlertSubscriber({
    id: 'g-1',
    label: 'Grupo familia',
    provider: 'green_api',
    phone: '120363352639283697@g.us',
    apiKey: 'secret_token_987654321',
    greenApiUrl: 'https://api.green-api.com',
    greenApiInstanceId: '1101234567',
    enabled: true,
    createdAt: '2026-12-17T12:00:00.000Z',
    lastAlertState: 'below',
    lastAlertTier: null,
    lastNotifiedAt: null,
    lastNotifiedPct: null,
    lastEvent: null,
    lastError: null,
  });
  expect(pubGreen.provider).toBe('green_api');
  expect(pubGreen.isGroupChat).toBe(true);
  expect(pubGreen.greenApiInstanceId).toBe('1101234567');
  expect(pubGreen.maskedPhone).toBe('Grupo ••••3697');
  expect(pubGreen.maskedApiKey).toBe('•••321');
});

test('alertas WhatsApp worker service: Green-API grupo, chat directo y listGreenApiGroups', async () => {
  const kv = createFakeKv();
  const env: WorkerEnv = {
    FINANZAS_HISTORY: kv,
    ASSETS: { fetch: async () => new Response('ok') },
  };
  const nowMs = Date.parse('2026-12-17T15:00:00.000Z');
  const calls: Array<{ url: string; method: string; body?: string }> = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ url, method, body });

    if (url.includes('/getContacts/')) {
      return new Response(
        JSON.stringify([
          { id: '5491112345678@c.us', name: 'Contacto', type: 'user' },
          {
            id: '120363352639283697@g.us',
            name: 'Arbitraje Equipo',
            type: 'group',
          },
          { id: '120363000000000111@g.us', name: '', type: 'group' },
        ]),
        { status: 200 },
      );
    }

    return new Response(JSON.stringify({ idMessage: 'GREEN-MSG-1' }), {
      status: 200,
    });
  };

  // Buscar grupos en Green-API filtra @c.us y deja solo @g.us ordenados
  const groupsRes = await listGreenApiGroups(
    {
      apiUrl: 'https://7103.api.greenapi.com',
      instanceId: '1101234567',
      token: 'tokenLargoDePrueba123456',
    },
    { fetchImpl: mockFetch },
  );
  expect(groupsRes.ok).toBe(true);
  if (!groupsRes.ok) return;
  expect(groupsRes.chats).toEqual([
    { id: '120363352639283697@g.us', name: 'Arbitraje Equipo', isGroup: true },
    { id: '120363000000000111@g.us', name: 'Grupo ••••0111', isGroup: true },
  ]);

  // Alta Green-API a grupo con bienvenida POST JSON
  const greenAdd = await addAlertSubscriber(
    env,
    {
      greenApiUrl: 'https://7103.api.greenapi.com',
      greenApiInstanceId: '1101234567',
      phone: '120363352639283697@g.us',
      apiKey: 'tokenLargoDePrueba123456',
      label: 'Arbitraje Equipo',
    },
    { fetchImpl: mockFetch, nowMs },
  );
  expect(greenAdd.ok).toBe(true);
  if (!greenAdd.ok) return;
  expect(greenAdd.welcomeSent).toBe(true);
  expect(greenAdd.subscriber.provider).toBe('green_api');
  expect(greenAdd.subscriber.isGroupChat).toBe(true);
  expect(greenAdd.subscriber.maskedPhone).toBe('Grupo ••••3697');

  const greenWelcomeCall = calls[calls.length - 1];
  expect(greenWelcomeCall.method).toBe('POST');
  expect(greenWelcomeCall.url).toBe(
    'https://7103.api.greenapi.com/waInstance1101234567/sendMessage/tokenLargoDePrueba123456',
  );
  expect(JSON.parse(greenWelcomeCall.body ?? '{}')).toMatchObject({
    chatId: '120363352639283697@g.us',
  });

  // Alta Green-API a chat directo (@c.us)
  const directAdd = await addAlertSubscriber(
    env,
    {
      greenApiUrl: 'https://7103.api.greenapi.com',
      greenApiInstanceId: '1101234567',
      phone: '+54 9 11 4444-5555',
      apiKey: 'tokenLargoDePrueba123456',
      label: 'Matías Directo',
      sendWelcome: false,
    },
    { fetchImpl: mockFetch, nowMs },
  );
  expect(directAdd.ok).toBe(true);
  if (!directAdd.ok) return;
  expect(directAdd.subscriber.isGroupChat).toBe(false);
  expect(directAdd.subscriber.maskedPhone).toBe('+5491 ••••5555');

  // Despacho a grupo y chat directo vía Green-API
  const snap: MarketSnapshot = {
    fetchedAt: new Date(nowMs).toISOString(),
    capitalArs: 1_000_000,
    volumeUsdt: 625,
    referenceUsdAsk: 1600,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: null },
      usdtUsd: { ok: true, status: 'live', updatedAt: null },
      usdtArs: { ok: true, status: 'live', updatedAt: null },
      fees: { ok: true, status: 'live', updatedAt: null },
    },
    officialUsd: [makeBank({ slug: 'brubank', name: 'Brubank', ask: 1600 })],
    usdtUsd: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        totalAsk: 1.0,
        usdDepositMethod: 'cbu_ar',
      }),
    ],
    usdtArs: [
      makeCrypto({
        slug: 'satoshitango',
        name: 'SatoshiTango',
        totalBid: 1616, // +1,00 %
        arsWithdrawMethod: 'cvu_cbu',
      }),
    ],
    usdtFees: {
      fiwind: { TON: { withdraw: 0, time: Math.floor(nowMs / 1000) } },
      satoshitango: { TON: { withdraw: 0, time: Math.floor(nowMs / 1000) } },
    },
    opportunities: [],
  };

  calls.length = 0;
  const dispatched = await dispatchWhatsappAlertsForSnapshot(env, snap, {
    fetchImpl: mockFetch,
    nowMs: nowMs + 60_000,
  });
  expect(dispatched).toEqual({ checked: 2, sent: 2, errors: 0 });
  expect(
    calls.every((c) => c.method === 'POST' && c.url.includes('/sendMessage/')),
  ).toBe(true);
  expect(JSON.parse(calls[0].body ?? '{}').message).toContain('+1,00 %');

  // Prueba manual sobre Green-API
  const testRes = await sendTestAlertToSubscriber(env, greenAdd.subscriber.id, {
    fetchImpl: mockFetch,
  });
  expect(testRes.ok).toBe(true);
});

test('planes por suscripción en dólar oficial y cripto: Brubank normal + Ultra y AstroPay Infinite', () => {
  const openNowMs = Date.parse('2026-12-17T15:00:00.000Z'); // 12:00 ART
  const brubankNormal = enrichOfficialUsdQuote({
    slug: 'brubank',
    rawName: 'Brubank',
    ask: 1670,
    bid: 1605,
    isBank: true,
    apiIs24x7: true,
    apiHours: null,
    lastSeenAt: new Date(openNowMs - 30_000).toISOString(),
    ageSeconds: 30,
    isStale: false,
    url: 'https://www.brubank.com/',
    nowMs: openNowMs,
  });
  const brubankUltra = enrichOfficialUsdQuote({
    slug: 'brubank-ultra',
    rawName: 'Brubank',
    ask: 1645,
    bid: 1615,
    isBank: true,
    apiIs24x7: true,
    apiHours: null,
    conditions: 'Solo para clientes Ultra',
    lastSeenAt: new Date(openNowMs - 30_000).toISOString(),
    ageSeconds: 30,
    isStale: false,
    url: 'https://www.brubank.com/',
    nowMs: openNowMs,
  });
  expect(brubankNormal.quoteTier).toBe('normal');
  expect(brubankNormal.hoursLabel).toBe('06:00–00:00 ART');
  expect(brubankNormal.marketStatus).toBe('open');
  expect(brubankUltra.quoteTier).toBe('subscription');
  expect(brubankUltra.requiredPlanId).toBe('brubank-ultra');

  // Clasificación cripto y preservación de orderbooks públicos gratuitos (cryptomktpro)
  expect(classifyCryptoQuoteTier({ slug: 'cryptomktpro' }).quoteTier).toBe(
    'normal',
  );
  expect(classifyCryptoQuoteTier({ slug: 'astropay' }).quoteTier).toBe(
    'normal',
  );
  const infiniteTier = classifyCryptoQuoteTier({ slug: 'astropay-infinite' });
  expect(infiniteTier).toEqual({
    quoteTier: 'subscription',
    requiredPlanId: 'astropay-infinite',
    tierLabelEs: 'Plan Infinite',
    tierLabelEn: 'Infinite Plan',
  });
  const wallbitProTier = classifyCryptoQuoteTier({
    slug: 'wallbitpro',
    conditions: 'Solo para cuentas Pro',
  });
  expect(wallbitProTier.quoteTier).toBe('subscription');
  expect(wallbitProTier.requiredPlanId).toBe('wallbitpro');

  // Herencia de riel fiat y fees desde el slug base
  expect(resolveBaseExchangeSlug('cryptomktpro')).toBe('cryptomktpro');
  expect(resolveBaseExchangeSlug('astropay-infinite')).toBe('astropay');
  expect(resolveBaseExchangeSlug('wallbit-pro')).toBe('wallbit');
  const astroInfMeta = getExchangeMeta('astropay-infinite');
  expect(astroInfMeta.name).toBe('AstroPay (Plan Infinite)');
  expect(astroInfMeta.arsWithdrawMethod).toBe('cvu_cbu');
  expect(astroInfMeta.internalGroup).toBe('astropay');

  const buyFiwind = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalAsk: 1.0,
    usdDepositMethod: 'cbu_ar',
  });
  const sellAstroNormal = makeCrypto({
    slug: 'astropay',
    name: 'AstroPay',
    totalBid: 1735,
    arsWithdrawMethod: 'cvu_cbu',
    quoteTier: 'normal',
  });
  const sellAstroInfinite: CryptoQuote = {
    ...makeCrypto({
      slug: 'astropay-infinite',
      name: astroInfMeta.name,
      totalBid: 1765,
      arsWithdrawMethod: astroInfMeta.arsWithdrawMethod,
    }),
    quoteTier: infiniteTier.quoteTier,
    requiredPlanId: infiniteTier.requiredPlanId,
    tierLabelEs: infiniteTier.tierLabelEs,
    tierLabelEn: infiniteTier.tierLabelEn,
  };

  // Descubrimiento combinado de planes (Dólar Oficial + Cripto)
  const discovered = discoverSubscriptionPlans(
    [brubankNormal, brubankUltra],
    [buyFiwind, sellAstroNormal, sellAstroInfinite],
  );
  expect(discovered.map((p) => p.id)).toEqual([
    'brubank-ultra',
    'astropay-infinite',
  ]);
  expect(discovered[1].labelEs).toBe('AstroPay — Plan Infinite');

  const usdtFees: UsdtFeesMap = {
    fiwind: { POLYGON: { withdraw: 0.5, time: 1797500000 } },
    astropay: { POLYGON: { withdraw: 0, time: 1797500000 } },
  };

  // Por defecto (sin planes activos): elige Brubank normal + AstroPay normal
  const oppsDefault = computeArbitrageOpportunities({
    officialUsd: [brubankNormal, brubankUltra],
    usdtUsd: [buyFiwind],
    usdtArs: [sellAstroNormal, sellAstroInfinite],
    usdtFees,
    options: { capitalArs: 1_000_000, onlyOperableNow: true, includeP2p: true },
  });
  expect(oppsDefault).toHaveLength(1);
  expect(oppsDefault[0].bank.slug).toBe('brubank');
  expect(oppsDefault[0].sellUsdt.slug).toBe('astropay');

  // Ranking en tabla: muestra ambos, pero AstroPay normal va antes mientras Infinite esté desactivado
  expect(
    sortCryptoQuotes(
      [sellAstroInfinite, sellAstroNormal],
      'ars',
      false,
      [],
    ).map((q) => q.slug),
  ).toEqual(['astropay', 'astropay-infinite']);
  expect(
    sortCryptoQuotes([sellAstroInfinite, sellAstroNormal], 'ars', false, [
      'astropay-infinite',
    ]).map((q) => q.slug),
  ).toEqual(['astropay-infinite', 'astropay']);

  // Con ambos planes activados, entra Brubank (Plan Ultra) + AstroPay (Plan Infinite) heredando Polygon desde `astropay`
  const oppsWithPlans = computeArbitrageOpportunities({
    officialUsd: [brubankNormal, brubankUltra],
    usdtUsd: [buyFiwind],
    usdtArs: [sellAstroNormal, sellAstroInfinite],
    usdtFees,
    options: {
      capitalArs: 1_000_000,
      onlyOperableNow: true,
      includeP2p: true,
      enabledPlans: ['brubank-ultra', 'astropay-infinite'],
    },
  });
  expect(oppsWithPlans[0].bank.slug).toBe('brubank-ultra');
  expect(oppsWithPlans[0].sellUsdt.slug).toBe('astropay-infinite');
  expect(oppsWithPlans[0].transferNetwork).toBe('POLYGON');
  expect(oppsWithPlans[0].isOperable).toBe(true);

  // En alertas por WhatsApp: respeta enabledPlans tanto para Dólar Oficial como para Exchanges
  const snap: MarketSnapshot = {
    fetchedAt: new Date(openNowMs).toISOString(),
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1650,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: null },
      usdtUsd: { ok: true, status: 'live', updatedAt: null },
      usdtArs: { ok: true, status: 'live', updatedAt: null },
      fees: { ok: true, status: 'live', updatedAt: null },
    },
    officialUsd: [brubankNormal, brubankUltra],
    usdtUsd: [buyFiwind],
    usdtArs: [sellAstroNormal, sellAstroInfinite],
    usdtFees,
    opportunities: [],
  };
  const alertDefault = selectBestAlertOpportunitiesForPreferences(snap, {
    ...DEFAULT_WHATSAPP_ALERT_PREFERENCES,
  });
  expect(alertDefault.withP2p?.bank.slug).toBe('brubank');
  expect(alertDefault.withP2p?.sellUsdt.slug).toBe('astropay');

  const alertEnabled = selectBestAlertOpportunitiesForPreferences(snap, {
    ...DEFAULT_WHATSAPP_ALERT_PREFERENCES,
    useMyPlatforms: true,
    enabledPlans: ['brubank-ultra', 'astropay-infinite'],
  });
  expect(alertEnabled.withP2p?.bank.slug).toBe('brubank-ultra');
  expect(alertEnabled.withP2p?.sellUsdt.slug).toBe('astropay-infinite');
});

test('fusión multi-fuente: bancostodos (excluye Prex), Spot directo (Binance/Ripio/Bitso), Bybit P2P y ComparaDólar cripto', () => {
  // Viernes 13:00 ART = 16:00Z
  const nowMs = Date.parse('2026-12-18T16:00:00.000Z');
  const nowSec = Math.floor(nowMs / 1000);

  // 1. Dólar Oficial: bancostodos reemplaza stale en ComparaDólar, agrega bancos regulados frescos, descarta viejos (> 1 h) y excluye Prex
  const cdQuotes = [
    makeBank({
      slug: 'banco-supervielle',
      name: 'Banco Supervielle',
      ask: 1575.5,
      isStale: true,
      ageSeconds: 9000,
    }),
    makeBank({
      slug: 'banco-nacion',
      name: 'Banco Nación',
      ask: 1645,
      isStale: false,
      ageSeconds: 120,
    }),
  ];

  const mergedOfficial = mergeOfficialUsdWithBancostodos({
    officialUsd: cdQuotes,
    bancostodos: {
      prex: { ask: 1630, bid: 1620, time: nowSec - 300 },
      supervielle: { ask: 1649.5, bid: 1594.5, time: nowSec - 600 },
      bna: { ask: 1648, bid: 1595, time: nowSec - 1200 },
      comafi: { ask: 1655, bid: 1605, time: nowSec - 900 },
      plazacambio: { ask: 1640, bid: 1595, time: nowSec - 600 },
      galicia: { ask: 1470, bid: 1420, time: nowSec - 86_400 },
    },
    nowMs,
  });

  expect(mergedOfficial.some((b) => b.slug === 'prex')).toBe(false);
  expect(mergedOfficial.some((b) => b.slug.includes('galicia'))).toBe(false);
  expect(
    mergedOfficial.filter((b) => b.slug === 'banco-supervielle'),
  ).toHaveLength(1);
  const supervielle = mergedOfficial.find(
    (b) => b.slug === 'banco-supervielle',
  )!;
  expect(supervielle.ask).toBe(1649.5);
  expect(supervielle.isStale).toBe(false);
  // BNA más reciente en ComparaDólar no se pisa con el más viejo de bancostodos
  expect(mergedOfficial.find((b) => b.slug === 'banco-nacion')!.ask).toBe(1645);
  const comafi = mergedOfficial.find((b) => b.slug === 'banco-comafi')!;
  expect(comafi.ask).toBe(1655);
  expect(comafi.marketStatus).toBe('open');
  expect(comafi.hoursLabel).toBe('10:00–15:00 ART');
  expect(
    mergedOfficial.find((b) => b.slug === 'plaza-cambio')!.marketStatus,
  ).toBe('open');

  // 2. Spot directo (Binance, Ripio Trade, Bitso): conserva multiplicadores reales de comisión sin inflar totalBid
  const parsedBinance = parseBinanceSpotBookTickers([
    { symbol: 'USDTARS', askPrice: '1750.00', bidPrice: '1748.00' },
    { symbol: 'USDCARS', askPrice: '1752.00', bidPrice: '1750.00' },
  ]);
  const parsedRipio = parseRipioTradeTickers({
    data: [
      { pair: 'USDT_ARS', ask: 1751, bid: 1749, is_frozen: false },
      { pair: 'USDC_ARS', ask: 1754, bid: 1751, is_frozen: false },
    ],
  });
  const parsedBitso = parseBitsoTicker({
    payload: { book: 'usdt_ars', ask: '1753.00', bid: '1750.00' },
  });

  expect(parsedBinance.usdtArs).toEqual({ ask: 1750, bid: 1748 });
  expect(parsedBinance.usdcArs).toEqual({ ask: 1752, bid: 1750 });
  expect(parsedRipio.usdcArs).toEqual({ ask: 1754, bid: 1751 });
  expect(parsedBitso).toEqual({ ask: 1753, bid: 1750 });

  const spotEnrichedUsdt = applyDirectSpotArsEnrichment({
    quotes: [
      makeCrypto({
        slug: 'binance',
        name: 'Binance',
        ask: 1744,
        totalAsk: 1745.744, // +0.1%
        bid: 1743,
        totalBid: 1725.57, // -1.0% retiro ARS
      }),
    ],
    directSpot: {
      binance: parsedBinance.usdtArs,
      ripioexchange: parsedRipio.usdtArs,
      bitsoalpha: parsedBitso,
    },
    nowMs,
  });

  expect(spotEnrichedUsdt.updatedSlugs).toEqual([
    'binance',
    'ripioexchange',
    'bitsoalpha',
  ]);
  const bnQuote = spotEnrichedUsdt.quotes.find((q) => q.slug === 'binance')!;
  expect(bnQuote.bid).toBe(1748);
  expect(bnQuote.totalBid).toBeLessThan(1735); // Mantiene comisión ~1 %, no infla al spot bruto 1748
  expect(bnQuote.totalBid).toBeCloseTo(1730.52, 1);

  const rpQuote = spotEnrichedUsdt.quotes.find(
    (q) => q.slug === 'ripioexchange',
  )!;
  expect(rpQuote.bid).toBe(1749);
  expect(rpQuote.totalBid).toBeCloseTo(1749 * 0.995, 2);

  // 3. Bybit P2P directo: filtra exclusivamente códigos bancarios locales AR y excluye pagos internacionales
  const bybitUsdAsk = parseBybitP2pLocalUsdPrice(
    {
      result: {
        items: [
          {
            price: '0.800',
            lastQuantity: '2000',
            minAmount: '100',
            maxAmount: '2000',
            recentExecuteRate: 99,
            payments: ['14', '40'], // Bank Transfer ruso / internacional -> fuera
          },
          {
            price: '1.045',
            lastQuantity: '1500',
            minAmount: '100',
            maxAmount: '1500',
            recentExecuteRate: 98,
            payments: ['196', '123'], // Bank Transfer (Argentina) / Brubank -> entra
          },
        ],
      },
    },
    { targetUsdAmount: 600, side: 'buy' },
  );
  expect(bybitUsdAsk).toBe(1.045);

  const bybitArsBid = parseBybitP2pLocalArsPrice(
    {
      result: {
        items: [
          {
            price: '1765',
            lastQuantity: '2000',
            minAmount: '100000',
            maxAmount: '3000000',
            recentExecuteRate: 99,
            authTag: ['GA'],
            payments: ['129', '196'], // Mercado Pago / Bank Transfer (Argentina)
          },
        ],
      },
    },
    { targetArsAmount: 1_000_000 },
  );
  expect(bybitArsBid).toEqual({ bid: 1765, totalBid: 1765 });

  const usdSanitized = applyLocalArP2pUsdSanitization({
    quotes: [
      makeCrypto({
        slug: 'fiwind',
        totalAsk: 1.06,
        totalBid: 1.04,
        usdDepositMethod: 'cbu_ar',
      }),
    ],
    bybitLocalArQuote: {
      ask: bybitUsdAsk!,
      bid: 1.03,
      fetchedAtMs: nowMs,
    },
    nowMs,
  });
  const bybitUsdRow = usdSanitized.find((q) => q.slug === 'bybitp2p')!;
  expect(bybitUsdRow.usdDepositMethod).toBe('p2p');
  expect(bybitUsdRow.totalAsk).toBe(1.045);

  // 4. Fusión ComparaDólar cripto sobre CriptoYa: sin duplicar alias, respeta protegidos y filtra anomalías/condiciones
  const arsMerged = mergeComparaDolarCryptoArs({
    quotes: [
      ...spotEnrichedUsdt.quotes,
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        bid: 1732,
        totalBid: 1732,
        time: nowSec - 120,
      }),
    ],
    comparaDolarItems: [
      {
        slug: 'binance',
        ask: 1800,
        totalAsk: 1800,
        bid: 1795,
        totalBid: 1795, // Protegido por Spot directo -> ignorado
        time: new Date(nowMs - 5_000).toISOString(),
        stale: false,
      },
      {
        slug: 'fiwind-cripto',
        ask: 1749,
        totalAsk: 1749,
        bid: 1736,
        totalBid: 1736, // Alias de `fiwind`, más fresco (> 30 s) -> actualiza sin duplicar
        time: new Date(nowMs - 10_000).toISOString(),
        stale: false,
      },
      {
        slug: 'saldoar',
        ask: 1748,
        totalAsk: 1748,
        bid: 1720,
        totalBid: 1720, // Nuevo respecto a CriptoYa -> agrega como `saldo`
        time: new Date(nowMs - 10_000).toISOString(),
        stale: false,
      },
      {
        slug: 'pluscrypto',
        ask: 1590,
        totalAsk: 1590,
        bid: 1550,
        totalBid: 1550, // Omitido/anómalo
        time: new Date(nowMs - 10_000).toISOString(),
        stale: false,
      },
      {
        slug: 'eluter',
        ask: 1762,
        totalAsk: 1762,
        bid: 1724,
        totalBid: 1724,
        conditions: 'Solo cuentas empresa', // Condicionado -> omitido
        time: new Date(nowMs - 10_000).toISOString(),
        stale: false,
      },
    ],
    protectedSlugs: spotEnrichedUsdt.updatedSlugs,
    nowMs,
  });

  expect(arsMerged.find((q) => q.slug === 'binance')!.totalBid).toBeCloseTo(
    1730.52,
    1,
  );
  expect(arsMerged.filter((q) => q.slug === 'fiwind')).toHaveLength(1);
  expect(arsMerged.some((q) => q.slug === 'fiwind-cripto')).toBe(false);
  expect(arsMerged.find((q) => q.slug === 'fiwind')!.totalBid).toBe(1736);
  expect(arsMerged.some((q) => q.slug === 'saldo')).toBe(true);
  expect(arsMerged.some((q) => q.slug === 'eluter')).toBe(false);
  expect(arsMerged.some((q) => q.slug === 'pluscrypto')).toBe(false);
});

test('catálogo actualizado: deduplica ripiopix/vesseo, incluye bancos/casas BCRA y youhodler/berry, y descubre proveedores USDC', () => {
  const catalog = mergeLiveEntityCatalog({
    usdProviders: [
      {
        slug: 'brubank-ultra',
        prettyName: 'Brubank',
        url: 'https://www.brubank.com/',
        isBank: true,
        usdType: 'Oficial',
      },
    ],
    usdtProviders: [],
    usdcProviders: [
      {
        slug: 'vesseo',
        prettyName: 'Vesseo',
        url: 'https://vesseoapp.com/',
        is24x7: true,
      },
      {
        slug: 'berry',
        prettyName: 'Berry',
        url: 'https://berryinvesting.com/',
        is24x7: true,
      },
      {
        slug: 'nuevo-usdc-test',
        prettyName: 'Nuevo USDC Wallet',
        url: 'https://example-usdc.com/',
        is24x7: true,
      },
    ],
    usdcSlugs: ['vesseo', 'berry', 'nuevo-usdc-test'],
    btcSlugs: [],
    ethSlugs: [],
    criptoyaUsdSlugs: ['youhodler'],
    criptoyaArsSlugs: ['youhodler', 'ripio'],
    usdtFees: {
      ripiopix: { BEP20: { withdraw: 0.5, time: 1_797_594_000 } },
      youhodler: { TRC20: { withdraw: 1.5, time: 1_797_594_000 } },
    },
    uvaValue: 1700,
    enrichment: {
      binanceUsdtArs: null,
      bitsoUsdtArs: null,
      ripioUsdtArs: null,
      okxUsdtUsd: null,
    },
    updatedAt: '2026-12-18T12:00:00.000Z',
  });

  // Sin duplicados por alias conocidos
  expect(catalog.some((e) => e.id === 'cy-ripiopix')).toBe(false);
  expect(catalog.some((e) => e.id === 'cd-vesseo')).toBe(false);
  expect(catalog.some((e) => e.id === 'cy-vesseo')).toBe(false);
  expect(catalog.some((e) => e.id === 'cd-berry')).toBe(false);
  expect(catalog.some((e) => e.id === 'cy-youhodler')).toBe(false);

  const ripio = catalog.find((e) => e.id === 'ripio')!;
  expect(ripio.networkWithdrawFees?.BEP20).toBe(0.5);

  const vesseo = catalog.find((e) => e.id === 'vibrant')!;
  expect(vesseo.supportedCurrencies).toContain('USDC');
  expect(vesseo.comparadolarSlugs).toContain('vesseo');

  // Brubank estándar en Mis plataformas matchea la ficha de Brubank
  const brubankMatch = filterEntities(catalog, {
    onlySelectedPlatforms: true,
    selectedBanks: ['brubank'],
    selectedExchanges: [],
  });
  expect(brubankMatch.some((e) => e.id === 'brubank')).toBe(true);

  // Nuevas entidades curadas y su alcance ARCA / logo HTTPS
  for (const id of [
    'banco-comafi',
    'banco-mariva',
    'plaza-cambio',
    'tria-cambio',
    'cambio-andina',
    'youhodler',
    'berry',
  ]) {
    const entity = catalog.find((e) => e.id === id);
    expect(entity, `falta entidad curada ${id}`).toBeDefined();
    expect(entity!.logoUrl).toMatch(/^https:\/\//);
    expect(entity!.commissionsEs).not.toContain('~');
    expect(entity!.commissionsEn).not.toContain('~');
  }

  expect(
    catalog.find((e) => e.id === 'plaza-cambio')!.arcaReporting.scope,
  ).toBe('local_50m');
  expect(catalog.find((e) => e.id === 'tria-cambio')!.arcaReporting.scope).toBe(
    'local_50m',
  );
  expect(
    catalog.find((e) => e.id === 'cambio-andina')!.arcaReporting.scope,
  ).toBe('local_50m');
  expect(catalog.find((e) => e.id === 'youhodler')!.arcaReporting.scope).toBe(
    'local_rail_50m',
  );
  expect(catalog.find((e) => e.id === 'berry')!.arcaReporting.scope).toBe(
    'local_rail_50m',
  );

  // Proveedor USDC-only nuevo se descubre automáticamente
  const discoveredUsdc = catalog.find((e) => e.id === 'cd-nuevo-usdc-test');
  expect(discoveredUsdc).toBeDefined();
  expect(discoveredUsdc!.supportedCurrencies).toContain('USDC');
  expect(discoveredUsdc!.supportedOperations).toContain('crypto_trade');
});

test('multi-circuito: parseo USDCUSDT, Directas 24/7, Puente 4 pasos (at_buy/at_sell/via_binance) y ranking unificado', () => {
  // 1. parseBinanceSpotBookTickers parsea USDCUSDT y descarta valores fuera de rango
  const parsed = parseBinanceSpotBookTickers([
    { symbol: 'USDTARS', askPrice: '1755', bidPrice: '1750' },
    { symbol: 'USDCARS', askPrice: '1758', bidPrice: '1752' },
    { symbol: 'USDCUSDT', askPrice: '1.0005', bidPrice: '0.9998' },
  ]);
  expect(parsed.usdcUsdt).toEqual({ ask: 1.0005, bid: 0.9998 });
  const parsedBad = parseBinanceSpotBookTickers([
    { symbol: 'USDCUSDT', askPrice: '1.25', bidPrice: '1.20' },
  ]);
  expect(parsedBad.usdcUsdt).toBeNull();

  const bankOpen = makeBank({
    slug: 'brubank',
    name: 'Brubank',
    ask: 1620,
    is24x7: true,
    marketStatus: 'open',
  });

  const usdtArs = [
    makeCrypto({
      slug: 'fiwind',
      name: 'Fiwind',
      totalAsk: 1700,
      totalBid: 1710,
      arsWithdrawMethod: 'cvu_cbu',
    }),
    makeCrypto({
      slug: 'satoshitango',
      name: 'SatoshiTango',
      totalAsk: 1730,
      totalBid: 1745,
      arsWithdrawMethod: 'cvu_cbu',
    }),
    makeCrypto({
      slug: 'binancep2p',
      name: 'Binance P2P',
      totalAsk: 1690,
      totalBid: 1760,
      arsWithdrawMethod: 'p2p',
    }),
    makeCrypto({
      slug: 'binance',
      name: 'Binance',
      totalAsk: 1650,
      totalBid: 1800,
      arsWithdrawMethod: 'international', // Excluido en directas
    }),
  ];

  const usdcArs = [
    makeCrypto({
      slug: 'arq',
      name: 'ARQ (DolarApp)',
      totalAsk: 1720,
      totalBid: 1770,
      arsWithdrawMethod: 'cvu_cbu',
    }),
  ];

  const usdtUsd = [
    makeCrypto({
      slug: 'fiwind',
      name: 'Fiwind',
      totalAsk: 1.03,
      usdDepositMethod: 'cbu_ar',
    }),
    makeCrypto({
      slug: 'letsbit',
      name: "Let'sBit",
      totalAsk: 1.02,
      usdDepositMethod: 'cbu_ar',
    }),
  ];

  const usdcUsd = [
    makeCrypto({
      slug: 'fiwind',
      name: 'Fiwind',
      totalAsk: 1.04,
      usdDepositMethod: 'cbu_ar',
    }),
  ];

  const fees: UsdtFeesMap = {
    fiwind: {
      TON: {
        withdraw: 0,
        time: 1_797_594_000,
        verified: true,
        source: 'official_docs',
      },
      POLYGON: {
        withdraw: 0.5,
        time: 1_797_594_000,
        verified: true,
        source: 'official_docs',
      },
    },
    satoshitango: {
      TON: {
        withdraw: 0,
        time: 1_797_594_000,
        verified: true,
        source: 'official_docs',
      },
      POLYGON: {
        withdraw: 0.5,
        time: 1_797_594_000,
        verified: true,
        source: 'official_docs',
      },
    },
    letsbit: {
      POLYGON: {
        withdraw: 0.5,
        time: 1_797_594_000,
        verified: true,
        source: 'official_docs',
      },
    },
    binance: {
      POLYGON: {
        withdraw: 0.1,
        time: 1_797_594_000,
        verified: true,
        source: 'official_api',
      },
    },
    binancep2p: {
      POLYGON: {
        withdraw: 0.1,
        time: 1_797_594_000,
        verified: true,
        source: 'official_api',
      },
    },
    arq: {
      POLYGON: {
        withdraw: 3,
        depositFee: 3,
        time: 1_797_594_000,
        verified: true,
        source: 'official_docs',
      },
    },
  };

  // 2. Directas 24/7 sin P2P ni exchanges internacionales ni auto-pares
  const directNoP2p = computeDirectCryptoOpportunities({
    usdtArs,
    usdtFees: fees,
    usdcArs,
    usdcFees: fees,
    options: { capitalArs: 1_000_000, includeP2p: false },
  });
  expect(directNoP2p.some((o) => o.isP2pRoute)).toBe(false);
  expect(
    directNoP2p.some(
      (o) => o.buyQuote.slug === 'binance' || o.sellQuote.slug === 'binance',
    ),
  ).toBe(false);
  expect(directNoP2p.some((o) => o.buyQuote.slug === o.sellQuote.slug)).toBe(
    false,
  );

  const fiwindToSatoshi = directNoP2p.find(
    (o) =>
      o.buyQuote.slug === 'fiwind' &&
      o.sellQuote.slug === 'satoshitango' &&
      o.stablecoin === 'USDT',
  )!;
  expect(fiwindToSatoshi).toBeDefined();
  expect(fiwindToSatoshi.transferNetwork).toBe('TON');
  expect(fiwindToSatoshi.isTransferBonified).toBe(true);
  expect(fiwindToSatoshi.netProfitArs).toBeGreaterThan(0);

  // Override manual de red a POLYGON descuenta 0.50 USDT
  const switched = applyNetworkOverrideToDirectOpportunity(
    fiwindToSatoshi,
    'POLYGON',
  );
  expect(switched.transferNetwork).toBe('POLYGON');
  expect(switched.totalTransferFeeUsdt).toBe(0.5);
  expect(switched.netProfitArs).toBeLessThan(fiwindToSatoshi.netProfitArs);

  // Con P2P habilitado incluye Binance P2P
  const directWithP2p = computeDirectCryptoOpportunities({
    usdtArs,
    usdtFees: fees,
    usdcArs,
    usdcFees: fees,
    options: { capitalArs: 1_000_000, includeP2p: true },
  });
  expect(directWithP2p.some((o) => o.isP2pRoute)).toBe(true);

  // 3. Puente 4 pasos evalúa USDT -> USDC hacia ARQ descontando swap fee + depositFee 3 USDC
  const bridges = computeBridge4StepOpportunities({
    officialUsd: [bankOpen],
    usdtUsd,
    usdtArs,
    usdtFees: fees,
    usdcUsd,
    usdcArs,
    usdcFees: fees,
    stablecoinSwap: {
      ask: 1.0005,
      bid: 0.9998,
      source: 'binance_spot',
      updatedAt: '2026-12-21T11:00:00.000Z',
    },
    options: { capitalArs: 1_000_000, includeP2p: false },
  });
  expect(bridges.length).toBeGreaterThan(0);

  const letsbitToArq = bridges.find(
    (b) =>
      b.buyCrypto.slug === 'letsbit' &&
      b.fromCoin === 'USDT' &&
      b.toCoin === 'USDC' &&
      b.sellCrypto.slug === 'arq',
  )!;
  expect(letsbitToArq).toBeDefined();
  expect(letsbitToArq.isOperable).toBe(true);
  expect(letsbitToArq.swapFeeArs).toBeGreaterThan(0);
  // Sin duplicados por misma combinación (banco, compra, fromCoin, toCoin, venta)
  const keys = bridges.map(
    (b) =>
      `${b.bank.slug}__${b.buyCrypto.slug}__${b.fromCoin}__${b.toCoin}__${b.sellCrypto.slug}`,
  );
  expect(new Set(keys).size).toBe(keys.length);

  // 4. Solo Cripto + Swap (sin banco, ARS -> USDT/USDC -> Swap -> ARS)
  const directSwaps = computeDirectCryptoSwapOpportunities({
    usdtArs,
    usdtFees: fees,
    usdcArs,
    usdcFees: fees,
    stablecoinSwap: {
      ask: 1.0005,
      bid: 0.9998,
      source: 'binance_spot',
      updatedAt: '2026-12-21T11:00:00.000Z',
    },
    options: { capitalArs: 1_000_000, includeP2p: false },
  });
  expect(directSwaps.length).toBeGreaterThan(0);
  expect(directSwaps.some((s) => s.isP2pRoute)).toBe(false);
  expect(
    directSwaps.some(
      (s) => s.buyQuote.slug === 'binance' || s.sellQuote.slug === 'binance',
    ),
  ).toBe(false);
  const fiwindToArqSwap = directSwaps.find(
    (s) =>
      s.buyQuote.slug === 'fiwind' &&
      s.fromCoin === 'USDT' &&
      s.toCoin === 'USDC' &&
      s.sellQuote.slug === 'arq',
  )!;
  expect(fiwindToArqSwap).toBeDefined();
  expect(fiwindToArqSwap.isOperable).toBe(true);
  expect(fiwindToArqSwap.swapFeeArs).toBeGreaterThan(0);
  const dsKeys = directSwaps.map(
    (s) =>
      `${s.buyQuote.slug}__${s.fromCoin}__${s.toCoin}__${s.sellQuote.slug}`,
  );
  expect(new Set(dsKeys).size).toBe(dsKeys.length);

  // 5. Ranking unificado ordena los 4 circuitos juntos por isOperable y profitPct desc
  const classic = computeArbitrageOpportunities({
    officialUsd: [bankOpen],
    usdtUsd,
    usdtArs,
    usdtFees: fees,
    usdcUsd,
    usdcArs,
    usdcFees: fees,
    options: { capitalArs: 1_000_000, includeP2p: false },
  });
  const unified = buildUnifiedArbitrageRanking({
    classic,
    direct: directNoP2p,
    bridge: bridges,
    directSwap: directSwaps,
  });
  expect(unified.some((u) => u.circuitType === 'classic')).toBe(true);
  expect(unified.some((u) => u.circuitType === 'direct_crypto')).toBe(true);
  expect(unified.some((u) => u.circuitType === 'bridge_4step')).toBe(true);
  expect(unified.some((u) => u.circuitType === 'direct_swap')).toBe(true);
  for (let i = 1; i < unified.length; i++) {
    if (unified[i - 1].opp.isOperable === unified[i].opp.isOperable) {
      expect(unified[i - 1].opp.profitPct).toBeGreaterThanOrEqual(
        unified[i].opp.profitPct - 1e-9,
      );
    }
  }
});

test('CallMeBot opcional junto a Green-API: validadores, alta simultánea y despacho dual', async () => {
  expect(normalizeCallMeBotApiKey('123456')).toBe('123456');
  expect(normalizeCallMeBotApiKey('ab')).toBeNull();
  expect(normalizeCallMeBotApiKey('bad key!')).toBeNull();

  const url = buildCallMeBotUrl('+54 9 11 1234 5678', '123456', 'Hola!');
  expect(url).toContain('https://api.callmebot.com/whatsapp.php?');
  expect(url).toContain('phone=5491112345678');
  expect(url).toContain('apikey=123456');

  expect(isCallMeBotResponseOk(200, 'Message queued').ok).toBe(true);
  expect(isCallMeBotResponseOk(200, 'APIKey is invalid').ok).toBe(false);
  expect(isCallMeBotResponseOk(502, 'Bad gateway').ok).toBe(false);

  const store = new Map<string, unknown>();
  const kv: KVNamespaceLike = {
    get: async (key) => (store.has(key) ? store.get(key) : null),
    put: async (key, value) => {
      store.set(key, JSON.parse(value));
    },
    delete: async (key) => {
      store.delete(key);
    },
  };
  const env: WorkerEnv = {
    ASSETS: { fetch: async () => new Response('ok') },
    FINANZAS_HISTORY: kv,
    PUBLIC_SITE_URL: 'https://arbitraje-financiero.matydesousa.workers.dev',
  };

  const calls: Array<{ url: string; method: string }> = [];
  const mockFetch = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const reqUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    calls.push({ url: reqUrl, method: init?.method ?? 'GET' });
    if (reqUrl.includes('callmebot.com')) {
      return new Response('Message queued', { status: 200 });
    }
    return new Response(JSON.stringify({ idMessage: 'ok-msg-1' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  // Alta 1: grupo en Green-API
  const groupRes = await addAlertSubscriber(
    env,
    {
      provider: 'green_api',
      greenApiUrl: 'https://7107.api.greenapi.com',
      greenApiInstanceId: '710722859607',
      phone: '120363352639283697@g.us',
      apiKey: 'greenTokenDePrueba123456',
      label: 'Grupo Equipo',
      sendWelcome: false,
    },
    { fetchImpl: mockFetch, nowMs: Date.parse('2026-12-21T14:00:00.000Z') },
  );
  expect(groupRes.ok).toBe(true);
  if (groupRes.ok) {
    expect(groupRes.subscriber.provider).toBe('green_api');
    expect(groupRes.subscriber.isGroupChat).toBe(true);
  }

  // Alta 2: aviso personal por CallMeBot con API key existente
  const cmbRes = await addAlertSubscriber(
    env,
    {
      provider: 'callmebot',
      phone: '+54 9 11 1234 5678',
      apiKey: '987654',
      label: 'Yo (CallMeBot)',
      sendWelcome: true,
    },
    { fetchImpl: mockFetch, nowMs: Date.parse('2026-12-21T14:00:00.000Z') },
  );
  expect(cmbRes.ok).toBe(true);
  if (cmbRes.ok) {
    expect(cmbRes.subscriber.provider).toBe('callmebot');
    expect(cmbRes.subscriber.isGroupChat).toBe(false);
    expect(cmbRes.subscriber.greenApiInstanceId).toBeNull();
    expect(cmbRes.welcomeSent).toBe(true);
  }

  expect(calls.length).toBe(1);
  expect(calls[0].url).toContain('api.callmebot.com/whatsapp.php');

  // Despacho simultáneo a ambos proveedores en el mismo ciclo
  calls.length = 0;
  const nowSec = Math.floor(Date.parse('2026-12-21T14:05:00.000Z') / 1000);
  const snap: MarketSnapshot = {
    fetchedAt: '2026-12-21T14:05:00.000Z',
    capitalArs: 1_000_000,
    volumeUsdt: 600,
    referenceUsdAsk: 1600,
    cached: false,
    sources: {
      comparadolar: { ok: true, status: 'live', updatedAt: null },
      usdtUsd: { ok: true, status: 'live', updatedAt: null },
      usdtArs: { ok: true, status: 'live', updatedAt: null },
      fees: { ok: true, status: 'live', updatedAt: null },
    },
    officialUsd: [
      makeBank({
        slug: 'brubank',
        name: 'Brubank',
        ask: 1600,
        is24x7: true,
        marketStatus: 'open',
      }),
    ],
    usdtUsd: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        totalAsk: 1.0,
        time: nowSec,
        usdDepositMethod: 'cbu_ar',
      }),
    ],
    usdtArs: [
      makeCrypto({
        slug: 'fiwind',
        name: 'Fiwind',
        totalBid: 1620, // +1,25 % neto
        time: nowSec,
        arsWithdrawMethod: 'cvu_cbu',
      }),
    ],
    usdtFees: {},
    opportunities: [],
  };

  const dispatch = await dispatchWhatsappAlertsForSnapshot(env, snap, {
    fetchImpl: mockFetch,
    nowMs: Date.parse('2026-12-21T14:05:00.000Z'),
  });
  expect(dispatch.sent).toBe(2);
  expect(calls.some((c) => c.url.includes('7107.api.greenapi.com'))).toBe(true);
  expect(calls.some((c) => c.url.includes('api.callmebot.com'))).toBe(true);
});

test('ARQ CBU USD estimado: extracción MEP, enriquecimiento usdcUsd, vuelta operable y alerta marcada como Estimado', () => {
  const nowSec = Math.floor(Date.parse('2026-12-22T10:35:00.000Z') / 1000);

  // 1. extractReferenceMepBid prioriza fiwind-mep vigente y cae a mediana si no está
  const rawWithFiwind = [
    { slug: 'banco-del-sol', usdType: 'Oficial', bid: 1595, stale: false },
    { slug: 'cocos', usdType: 'MEP', bid: 1657.26, stale: false },
    { slug: 'fiwind-mep', usdType: 'MEP', bid: 1661.83, stale: false },
    { slug: 'uala-mep', usdType: 'MEP', bid: 1651.09, stale: false },
    { slug: 'stale-mep', usdType: 'MEP', bid: 1999, stale: true },
  ];
  expect(extractReferenceMepBid(rawWithFiwind)).toBe(1661.83);

  const rawWithoutFiwind = [
    { slug: 'cocos', usdType: 'MEP', bid: 1657.26, stale: false },
    { slug: 'nexo', usdType: 'MEP', bid: 1655.59, stale: false },
    { slug: 'uala-mep', usdType: 'MEP', bid: 1651.09, stale: false },
  ];
  expect(extractReferenceMepBid(rawWithoutFiwind)).toBe(1655.59);
  expect(
    extractReferenceMepBid([{ slug: 'bna', usdType: 'Oficial', bid: 1600 }]),
  ).toBeNull();

  // 2. applyArqCbuUsdEstimatedEnrichment calcula totalAsk = arqBid / mepBid (~1.0541)
  const arqUsdcArs = makeCrypto({
    slug: 'dolarapp',
    name: 'ARQ (DolarApp)',
    totalBid: 1751.76,
    time: nowSec - 10,
    arsWithdrawMethod: 'cvu_cbu',
    url: 'https://arqfinance.com/',
  });
  const fiwindUsd = makeCrypto({
    slug: 'fiwind',
    name: 'Fiwind',
    totalAsk: 1.059,
    time: nowSec - 10,
    usdDepositMethod: 'cbu_ar',
  });
  const enrichedUsd = applyArqCbuUsdEstimatedEnrichment({
    usdcUsd: [fiwindUsd],
    usdcArs: [arqUsdcArs],
    mepBidArs: 1661.83,
  });
  const estArq = enrichedUsd.find((q) => q.slug === 'dolarapp');
  expect(estArq).toBeDefined();
  expect(estArq?.isEstimated).toBe(true);
  expect(estArq?.usdDepositMethod).toBe('cbu_ar');
  expect(estArq?.totalAsk).toBeCloseTo(1751.76 / 1661.83, 5);
  expect(estArq?.estimatedRateNoteEs).toContain('0,9487');
  expect(estArq?.estimatedRateNoteEs).toContain('confirmar en app ARQ');

  // No sobrescribe una cotización real (no estimada) vigente de dolarapp
  const realArq = makeCrypto({
    slug: 'dolarapp',
    name: 'ARQ (DolarApp)',
    totalAsk: 1.0544,
    time: nowSec - 5,
    usdDepositMethod: 'cbu_ar',
  });
  const preservedUsd = applyArqCbuUsdEstimatedEnrichment({
    usdcUsd: [realArq],
    usdcArs: [arqUsdcArs],
    mepBidArs: 1661.83,
  });
  expect(preservedUsd.find((q) => q.slug === 'dolarapp')?.totalAsk).toBe(
    1.0544,
  );
  expect(
    preservedUsd.find((q) => q.slug === 'dolarapp')?.isEstimated,
  ).toBeUndefined();

  // 3. Vuelta completa Banco del Sol -> ARQ (CBU USD) -> ARQ es operable, sin comisión y marcada como estimada
  const bancoDelSol = makeBank({
    slug: 'banco-del-sol',
    name: 'Banco del Sol',
    ask: 1640,
    marketStatus: 'open',
  });
  const usdcFees = mergeUsdtFeesSources({
    criptoya: {},
    includeVerifiedDocs: true,
    coin: 'USDC',
  });
  const opps = computeArbitrageOpportunities({
    officialUsd: [bancoDelSol],
    usdtUsd: [],
    usdtArs: [],
    usdtFees: {},
    usdcUsd: enrichedUsd,
    usdcArs: [arqUsdcArs],
    usdcFees,
    options: {
      capitalArs: 1_000_000,
      includeP2p: false,
      onlyOperableNow: true,
    },
  });
  const arqOpp = opps.find((o) => isArqCbuOpportunity(o));
  expect(arqOpp).toBeDefined();
  expect(arqOpp?.isOperable).toBe(true);
  expect(arqOpp?.isEstimated).toBe(true);
  expect(arqOpp?.cryptoTransferType).toBe('same_platform');
  expect(arqOpp?.totalTransferFeeUsdt).toBe(0);
  expect(arqOpp?.profitPct).toBeCloseTo((1661.83 / 1640 - 1) * 100, 4);
  expect(arqOpp?.warnings.some((w) => w.includes('Estimado vía MEP'))).toBe(
    true,
  );

  // 4. Alerta de WhatsApp etiqueta explícitamente Estimado y pide confirmar tasa en app
  const msg = formatWhatsappAlertMessage({
    event: 'crossed_above',
    opportunity: arqOpp!,
    nonP2pOpportunity: arqOpp!,
    tierIndex: 0,
    nowMs: Date.parse('2026-12-22T10:35:00.000Z'),
  });
  expect(msg).toContain('Estimado ~0,9487');
  expect(msg).toContain('confirmar tasa en app');
});
