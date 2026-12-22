import { documentLocale, loginPath, sessionRequiredPath } from '../lib/routes';
import { loadPreferences, savePreferences } from '../lib/preferences';
import {
  applyNetworkOverrideToOpportunity,
  computeArbitrageOpportunities,
  isArqCbuOpportunity,
  sortCryptoQuotes,
  sortOfficialUsdQuotes,
} from '../lib/finanzas/arbitrage';
import {
  applyNetworkOverrideToDirectOpportunity,
  buildUnifiedArbitrageRanking,
  computeBridge4StepOpportunities,
  computeDirectCryptoOpportunities,
  computeDirectCryptoSwapOpportunities,
} from '../lib/finanzas/multi-circuit';
import { getNetworkDisplayLabel } from '../lib/finanzas/networks';
import { discoverSubscriptionPlans } from '../lib/finanzas/official-usd-rules';
import {
  formatArs,
  formatBuenosAiresDateTime,
  formatPct,
  formatRelativeAge,
  formatSignedArs,
  formatStablecoin,
  formatUsd,
  parseArgentineNumber,
  parseDecimalInput,
} from '../lib/finanzas/format';
import { getFinanzasCopy } from '../lib/finanzas/i18n';
import { sanitizeExternalUrl } from '../lib/finanzas/platforms';
import type {
  ArbitrageCircuitMode,
  ArbitrageOpportunity,
  AvailabilityConfidence,
  Bridge4StepOpportunity,
  CryptoQuote,
  CryptoTransferType,
  DirectCryptoOpportunity,
  DirectCryptoSwapOpportunity,
  MarketSnapshot,
  MarketStatus,
  NetworkTransferOption,
  OfficialUsdQuote,
  StablecoinSymbol,
  UnifiedArbitrageItem,
} from '../lib/finanzas/types';
import { createWhatsappAlertsController } from './finance-alerts';
import { createEntitiesController } from './finance-entities';
import { createHistoryController } from './finance-history';

const AUTO_REFRESH_SECONDS = 30;

type FinanzasSection = 'mercado' | 'entidades' | 'historico';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createBadge(
  label: string,
  tone: 'neutral' | 'positive' | 'warning' | 'negative' | 'accent' = 'neutral',
): HTMLSpanElement {
  const badge = el('span', 'fin-badge', label);
  if (tone !== 'neutral') {
    badge.dataset.tone = tone;
  }
  return badge;
}

function createPlatformLink(name: string, rawUrl: string | null): HTMLElement {
  const safeUrl = sanitizeExternalUrl(rawUrl);
  if (!safeUrl) {
    return el('span', undefined, name);
  }
  const anchor = el('a', 'fin-ext-link', name);
  anchor.href = safeUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

function describeCryptoTransfer(
  opp: ArbitrageOpportunity,
  isEn: boolean,
): string {
  switch (opp.cryptoTransferType) {
    case 'same_platform':
      return isEn ? 'Same platform · $0 fee' : 'Misma plataforma · $0 retiro';
    case 'internal':
      return isEn
        ? 'Internal transfer · $0 fee'
        : 'Transferencia interna · $0 retiro';
    case 'onchain': {
      const coin = opp.stablecoin ?? 'USDT';
      const label = opp.transferNetwork
        ? getNetworkDisplayLabel(opp.transferNetwork)
        : 'On-chain';
      const feeText = formatStablecoin(opp.totalTransferFeeUsdt, coin, 2);
      const base = opp.isTransferBonified
        ? isEn
          ? `${label} · Fee-free ($0)`
          : `Red ${label} · Bonificada ($ 0)`
        : isEn
          ? `${label} · -${feeText}`
          : `Red ${label} · -${feeText}`;
      return opp.isTransferVerified
        ? base
        : `${base} · ${isEn ? 'Unverified' : 'No verificada'}`;
    }
    default:
      return isEn ? 'No common verified network' : 'Sin red común verificada';
  }
}

function describeUsdDeposit(opp: ArbitrageOpportunity, isEn: boolean): string {
  if (opp.usdTransferCompatibility === 'direct') {
    return isEn
      ? 'Local USD bank transfer (CBU/CA)'
      : 'Transferencia USD local (CBU/CA)';
  }
  if (opp.usdTransferCompatibility === 'p2p') {
    return isEn ? 'USD funding via P2P' : 'Fondeo USD vía P2P';
  }
  return isEn
    ? 'International wire (non-CBU)'
    : 'Transferencia internacional (no CBU)';
}

export function initializeFinanceDashboard(): void {
  const locale = documentLocale();
  const isEn = locale === 'en';
  const copy = getFinanzasCopy(locale);

  const livePill = document.getElementById('fin-live-pill');
  const statusText = document.getElementById('fin-status-text');
  const updatedAtEl = document.getElementById('fin-updated-at');
  const countdownEl = document.getElementById('fin-countdown');
  const refreshBtn = document.getElementById(
    'fin-refresh-btn',
  ) as HTMLButtonElement | null;
  const logoutBtn = document.getElementById(
    'fin-logout-btn',
  ) as HTMLButtonElement | null;
  const alertsEl = document.getElementById('fin-alerts');

  const sectionTriggers = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-fin-section]'),
  );
  const sectionPanels = Array.from(
    document.querySelectorAll<HTMLElement>('[data-fin-panel]'),
  );

  const capitalInput = document.getElementById(
    'fin-capital-input',
  ) as HTMLInputElement | null;
  const presetBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-capital-preset]'),
  );
  const filterP2p = document.getElementById(
    'fin-filter-p2p',
  ) as HTMLInputElement | null;
  const filterProfitable = document.getElementById(
    'fin-filter-profitable',
  ) as HTMLInputElement | null;
  const filterSubscriptions = document.getElementById(
    'fin-filter-subscriptions',
  ) as HTMLInputElement | null;
  const filterMyPlatforms = document.getElementById(
    'fin-filter-my-platforms',
  ) as HTMLInputElement | null;

  const banksListEl = document.getElementById('fin-banks-list');
  const exchangesListEl = document.getElementById('fin-exchanges-list');
  const plansListEl = document.getElementById('fin-plans-list');
  const platformsSummaryEl = document.getElementById('fin-platforms-summary');
  const selectAllBtn = document.getElementById('fin-platforms-all');
  const selectArBtn = document.getElementById('fin-platforms-ar');
  const selectNoneBtn = document.getElementById('fin-platforms-none');

  const bestTitleEl = document.getElementById('fin-best-title');
  const bestContainer = document.getElementById('fin-best-container');
  const bestSubtitle = document.getElementById('fin-best-subtitle');
  const backToBestBtn = document.getElementById(
    'fin-back-to-best-btn',
  ) as HTMLButtonElement | null;
  const circuitTabs = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-circuit-tab]'),
  );
  const arqRateBarEl = document.getElementById('fin-arq-rate-bar');
  const arqRateInput = document.getElementById(
    'fin-arq-cbu-rate',
  ) as HTMLInputElement | null;
  const arqRateResetBtn = document.getElementById(
    'fin-arq-cbu-rate-reset',
  ) as HTMLButtonElement | null;
  const arqRateHintEl = document.getElementById('fin-arq-rate-hint');
  const circuitPills = new Map<ArbitrageCircuitMode, HTMLElement>();
  for (const pill of document.querySelectorAll<HTMLElement>(
    '[data-circuit-pill]',
  )) {
    const mode = pill.dataset.circuitPill as ArbitrageCircuitMode | undefined;
    if (mode) circuitPills.set(mode, pill);
  }
  const oppsContainer = document.getElementById('fin-opps-container');
  const oppsCountEl = document.getElementById('fin-opps-count');

  const tableOficialEl = document.getElementById('fin-table-oficial');
  const tableUsdtUsdEl = document.getElementById('fin-table-usdt-usd');
  const tableUsdtArsEl = document.getElementById('fin-table-usdt-ars');
  const tableUsdcUsdEl = document.getElementById('fin-table-usdc-usd');
  const tableUsdcArsEl = document.getElementById('fin-table-usdc-ars');

  const calcForm = document.getElementById(
    'fin-quick-calc-form',
  ) as HTMLFormElement | null;
  const calcModeButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-calc-mode]'),
  );
  const calcCapitalInput = document.getElementById(
    'fin-calc-capital',
  ) as HTMLInputElement | null;
  const calcUsdArsInput = document.getElementById(
    'fin-calc-usd-ars',
  ) as HTMLInputElement | null;
  const calcStableUsdLabel = document.getElementById(
    'fin-calc-stable-usd-label',
  );
  const calcStableUsdPrefix = document.getElementById(
    'fin-calc-stable-usd-prefix',
  );
  const calcStableUsdInput = document.getElementById(
    'fin-calc-stable-usd',
  ) as HTMLInputElement | null;
  const calcStableArsLabel = document.getElementById(
    'fin-calc-stable-ars-label',
  );
  const calcStableArsInput = document.getElementById(
    'fin-calc-stable-ars',
  ) as HTMLInputElement | null;
  const calcSellFeePctInput = document.getElementById(
    'fin-calc-sell-fee-pct',
  ) as HTMLInputElement | null;
  const calcFeeInput = document.getElementById(
    'fin-calc-fee',
  ) as HTMLInputElement | null;
  const calcResultEl = document.getElementById('fin-calc-result');

  const marketTabs = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-market-tab]'),
  );
  const marketPanels = Array.from(
    document.querySelectorAll<HTMLElement>('[data-market-panel]'),
  );

  if (
    !livePill ||
    !statusText ||
    !updatedAtEl ||
    !countdownEl ||
    !refreshBtn ||
    !logoutBtn ||
    !alertsEl ||
    !capitalInput ||
    !filterP2p ||
    !filterProfitable ||
    !filterSubscriptions ||
    !filterMyPlatforms ||
    !bestContainer ||
    !oppsContainer ||
    !tableOficialEl ||
    !tableUsdtUsdEl ||
    !tableUsdtArsEl
  ) {
    return;
  }

  let prefs = loadPreferences();
  let snapshot: MarketSnapshot | null = null;
  let activeCircuit: ArbitrageCircuitMode = 'all';
  let allComputedOpportunities: ArbitrageOpportunity[] = [];
  let opportunities: ArbitrageOpportunity[] = [];
  let allArqCbuOpportunities: ArbitrageOpportunity[] = [];
  let arqCbuOpportunities: ArbitrageOpportunity[] = [];
  let arqManualUsdToUsds: number | null = null;
  let allDirectOpportunities: DirectCryptoOpportunity[] = [];
  let directOpportunities: DirectCryptoOpportunity[] = [];
  let allBridgeOpportunities: Bridge4StepOpportunity[] = [];
  let bridgeOpportunities: Bridge4StepOpportunity[] = [];
  let allDirectSwapOpportunities: DirectCryptoSwapOpportunity[] = [];
  let directSwapOpportunities: DirectCryptoSwapOpportunity[] = [];
  let unifiedOpportunities: UnifiedArbitrageItem[] = [];
  let selectedOpportunityId: string | null = null;
  const selectedNetworkByOppId = new Map<string, string>();
  const selectedDirectNetworkByOppId = new Map<string, string>();
  let activeSection: FinanzasSection = 'mercado';
  let isLoading = false;
  let calcMode: 'stable_usd' | 'usd_to_usds' = 'stable_usd';
  let nextRefreshAtMs = Date.now() + AUTO_REFRESH_SECONDS * 1000;
  let lastFetchCompletedAt = 0;
  let capitalDebounceTimer: number | null = null;
  let activeFetchController: AbortController | null = null;
  let lastPlatformCounts: {
    totalBanks: number;
    totalExchanges: number;
    selectedBanksCount: number;
    selectedExchangesCount: number;
  } | null = null;

  const entitiesController = createEntitiesController({
    locale,
    getSelectedPlatforms: () => ({
      selectedBanks: prefs.selectedBanks,
      selectedExchanges: prefs.selectedExchanges,
    }),
    onAddEntityPlatforms: (bankSlugs, exchangeSlugs) => {
      let changed = false;
      if (prefs.selectedBanks !== null && bankSlugs.length > 0) {
        const next = new Set(prefs.selectedBanks);
        for (const s of bankSlugs) {
          if (!next.has(s)) {
            next.add(s);
            changed = true;
          }
        }
        prefs.selectedBanks = Array.from(next);
      }
      if (prefs.selectedExchanges !== null && exchangeSlugs.length > 0) {
        const next = new Set(prefs.selectedExchanges);
        for (const s of exchangeSlugs) {
          if (!next.has(s)) {
            next.add(s);
            changed = true;
          }
        }
        prefs.selectedExchanges = Array.from(next);
      }
      if (changed) {
        prefs.useMyPlatformsOnly = true;
        syncQuickFiltersUi();
        savePreferences(prefs);
        if (snapshot) buildPlatformSelectors(snapshot);
        entitiesController.syncSelectedPlatforms(
          prefs.selectedBanks,
          prefs.selectedExchanges,
        );
        alertsController.syncCurrentPlatforms({
          selectedBanks: prefs.selectedBanks,
          selectedExchanges: prefs.selectedExchanges,
          enabledPlans: prefs.enabledPlans,
        });
        recomputeAndRender();
      }
    },
  });

  const historyController = createHistoryController({
    locale,
    initialCapitalArs: prefs.capitalArs,
  });

  const alertsController = createWhatsappAlertsController({
    locale,
    getSelectedPlatforms: () => ({
      selectedBanks: prefs.selectedBanks,
      selectedExchanges: prefs.selectedExchanges,
      enabledPlans: prefs.enabledPlans,
    }),
  });

  // Sincronizar UI inicial desde preferencias
  capitalInput.value = new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 2,
  }).format(prefs.capitalArs);
  function getAllDiscoveredPlanIds(current: MarketSnapshot | null): string[] {
    if (!current) return [];
    const allCryptoQuotes = [
      ...current.usdtUsd,
      ...current.usdtArs,
      ...(current.usdcUsd ?? []),
      ...(current.usdcArs ?? []),
    ];
    return discoverSubscriptionPlans(current.officialUsd, allCryptoQuotes).map(
      (p) => p.id,
    );
  }
  function syncQuickFiltersUi() {
    if (filterP2p) filterP2p.checked = prefs.includeP2p;
    if (filterProfitable) filterProfitable.checked = prefs.onlyProfitable;
    if (filterSubscriptions) {
      filterSubscriptions.checked = prefs.enabledPlans.length > 0;
    }
    if (filterMyPlatforms) {
      filterMyPlatforms.checked = prefs.useMyPlatformsOnly;
    }
  }
  syncQuickFiltersUi();

  function syncPresetButtons() {
    for (const btn of presetBtns) {
      const value = Number(btn.dataset.capitalPreset);
      btn.setAttribute(
        'aria-pressed',
        value === prefs.capitalArs ? 'true' : 'false',
      );
    }
  }
  syncPresetButtons();

  function switchSection(section: FinanzasSection, pushQuery = true) {
    activeSection = section;
    for (const btn of sectionTriggers) {
      if (btn.dataset.finSection === section) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    }
    for (const panel of sectionPanels) {
      if (panel.dataset.finPanel === section) {
        panel.removeAttribute('hidden');
      } else {
        panel.setAttribute('hidden', '');
      }
    }

    if (pushQuery) {
      const url = new URL(window.location.href);
      if (section === 'mercado') url.searchParams.delete('seccion');
      else url.searchParams.set('seccion', section);
      window.history.replaceState(null, '', url.pathname + url.search);
    }

    // Actualizar enlaces ES / EN para conservar la sección activa
    document
      .querySelectorAll<HTMLAnchorElement>('.language-switch a')
      .forEach((link) => {
        const href = link.getAttribute('href');
        if (!href) return;
        const basePath = href.split('?')[0];
        link.setAttribute(
          'href',
          section === 'mercado' ? basePath : `${basePath}?seccion=${section}`,
        );
      });

    if (section === 'entidades') {
      void entitiesController.ensureLoaded();
    } else if (section === 'historico') {
      void historyController.ensureLoaded();
    }
  }

  for (const btn of sectionTriggers) {
    btn.addEventListener('click', () => {
      const target = btn.dataset.finSection as FinanzasSection | undefined;
      if (
        target === 'mercado' ||
        target === 'entidades' ||
        target === 'historico'
      ) {
        switchSection(target, true);
      }
    });
  }

  const initialSectionParam = new URL(window.location.href).searchParams.get(
    'seccion',
  );
  if (
    initialSectionParam === 'entidades' ||
    initialSectionParam === 'historico'
  ) {
    switchSection(initialSectionParam, false);
  } else if (initialSectionParam === 'estadisticas') {
    switchSection('historico', false);
  }

  function getStatusBadgeInfo(status: MarketStatus): {
    label: string;
    tone: 'positive' | 'warning' | 'negative' | 'accent';
  } {
    switch (status) {
      case 'open':
        return { label: copy.statusOpenLabel, tone: 'positive' };
      case 'maintenance':
        return { label: copy.statusMaintenanceLabel, tone: 'warning' };
      case 'holiday':
        return { label: copy.statusHolidayLabel, tone: 'warning' };
      case 'temporary_closure':
        return { label: copy.statusTempClosedLabel, tone: 'negative' };
      default:
        return { label: copy.statusClosedLabel, tone: 'warning' };
    }
  }

  function getConfidenceBadgeInfo(
    confidence: AvailabilityConfidence | undefined,
  ): {
    label: string;
    tone: 'positive' | 'accent' | 'warning' | 'neutral';
  } {
    if (confidence === 'confirmed') {
      return { label: copy.confidenceConfirmed, tone: 'positive' };
    }
    if (confidence === 'estimated') {
      return { label: copy.confidenceEstimated, tone: 'accent' };
    }
    return { label: copy.confidenceUnverified, tone: 'warning' };
  }

  function setStatus(
    state: 'live' | 'loading' | 'warning' | 'error',
    label: string,
  ) {
    livePill!.dataset.state = state;
    statusText!.textContent = label;
  }

  function renderAlerts(current: MarketSnapshot | null, fetchError?: string) {
    alertsEl!.replaceChildren();
    if (fetchError) {
      const box = el('div', 'fin-alert');
      box.dataset.tone = 'error';
      box.setAttribute('role', 'alert');
      box.textContent = fetchError;
      alertsEl!.appendChild(box);
      return;
    }
    if (!current) return;

    const failedSources: string[] = [];
    const fallbackSources: string[] = [];

    const labels: Array<[keyof MarketSnapshot['sources'], string]> = [
      ['comparadolar', 'ComparaDólar (/usd)'],
      ['usdtUsd', 'CriptoYa (USDT/USD)'],
      ['usdtArs', 'CriptoYa (USDT/ARS)'],
      ['usdcUsd', 'CriptoYa (USDC/USD)'],
      ['usdcArs', 'CriptoYa (USDC/ARS)'],
      ['fees', 'CriptoYa (/api/fees)'],
    ];

    for (const [key, label] of labels) {
      const health = current.sources[key];
      if (!health) continue;
      if (!health.ok) failedSources.push(label);
      else if (health.status === 'stale-fallback') fallbackSources.push(label);
    }

    if (failedSources.length > 0) {
      const box = el('div', 'fin-alert');
      box.dataset.tone = 'error';
      box.setAttribute('role', 'alert');
      box.textContent = isEn
        ? `Failed to fetch quotes from: ${failedSources.join(', ')}.`
        : `No se pudieron obtener datos de: ${failedSources.join(', ')}.`;
      alertsEl!.appendChild(box);
    }

    if (fallbackSources.length > 0) {
      const box = el('div', 'fin-alert');
      box.dataset.tone = 'warning';
      box.textContent = isEn
        ? `Showing recent cached fallback due to upstream delay: ${fallbackSources.join(', ')}.`
        : `Mostrando respaldo en caché reciente por demora en: ${fallbackSources.join(', ')}.`;
      alertsEl!.appendChild(box);
    }

    if (current.todayHoliday) {
      const holidayBox = el('div', 'fin-alert');
      holidayBox.dataset.tone = 'info';
      holidayBox.textContent = isEn
        ? `Argentine national holiday today (${current.todayHoliday.name}): traditional banks closed.`
        : `Feriado nacional hoy en Argentina (${current.todayHoliday.name}): bancos tradicionales sin operatoria oficial.`;
      alertsEl!.appendChild(holidayBox);
    }
  }

  function buildPlatformSelectors(current: MarketSnapshot) {
    if (!banksListEl || !exchangesListEl) return;

    const existingBanks = new Set(current.officialUsd.map((b) => b.slug));
    const exchangeMap = new Map<string, string>();
    for (const q of [
      ...current.usdtUsd,
      ...current.usdtArs,
      ...(current.usdcUsd ?? []),
      ...(current.usdcArs ?? []),
    ]) {
      if (q.hasLiquidity && !exchangeMap.has(q.slug)) {
        exchangeMap.set(q.slug, q.name);
      }
    }

    const activeBanks =
      prefs.selectedBanks === null
        ? existingBanks
        : new Set(prefs.selectedBanks);
    const activeExchanges =
      prefs.selectedExchanges === null
        ? new Set(exchangeMap.keys())
        : new Set(prefs.selectedExchanges);

    banksListEl.replaceChildren();
    for (const bank of current.officialUsd) {
      const label = el('label', 'fin-platform-item');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = bank.slug;
      checkbox.checked = activeBanks.has(bank.slug);
      checkbox.dataset.platformKind = 'bank';
      checkbox.addEventListener('change', handlePlatformToggle);
      const span = el('span', undefined, bank.name);
      label.append(checkbox, span);
      banksListEl.appendChild(label);
    }

    exchangesListEl.replaceChildren();
    const sortedExchanges = Array.from(exchangeMap.entries()).sort((a, b) =>
      a[1].localeCompare(b[1], 'es-AR'),
    );
    for (const [slug, name] of sortedExchanges) {
      const label = el('label', 'fin-platform-item');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = slug;
      checkbox.checked = activeExchanges.has(slug);
      checkbox.dataset.platformKind = 'exchange';
      checkbox.addEventListener('change', handlePlatformToggle);
      const span = el('span', undefined, name);
      label.append(checkbox, span);
      exchangesListEl.appendChild(label);
    }

    updatePlatformsSummary(
      current.officialUsd.length,
      sortedExchanges.length,
      activeBanks.size,
      activeExchanges.size,
    );

    if (plansListEl) {
      plansListEl.replaceChildren();
      const allCryptoQuotes = [
        ...current.usdtUsd,
        ...current.usdtArs,
        ...(current.usdcUsd ?? []),
        ...(current.usdcArs ?? []),
      ];
      const plans = discoverSubscriptionPlans(
        current.officialUsd,
        allCryptoQuotes,
      );
      for (const plan of plans) {
        const label = el('label', 'fin-platform-item');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = plan.id;
        checkbox.checked = prefs.enabledPlans.includes(plan.id);
        checkbox.dataset.planId = plan.id;
        checkbox.addEventListener('change', () => {
          const next = new Set(prefs.enabledPlans);
          if (checkbox.checked) next.add(plan.id);
          else next.delete(plan.id);
          prefs.enabledPlans = Array.from(next);
          syncQuickFiltersUi();
          savePreferences(prefs);
          alertsController.syncCurrentPlatforms({
            selectedBanks: prefs.selectedBanks,
            selectedExchanges: prefs.selectedExchanges,
            enabledPlans: prefs.enabledPlans,
          });
          renderMarketTables();
          recomputeAndRender();
        });
        label.append(
          checkbox,
          el('span', undefined, isEn ? plan.labelEn : plan.labelEs),
        );
        plansListEl.appendChild(label);
      }
    }
    syncQuickFiltersUi();
  }

  function updatePlatformsSummary(
    totalBanks: number,
    totalExchanges: number,
    selectedBanksCount: number,
    selectedExchangesCount: number,
  ) {
    lastPlatformCounts = {
      totalBanks,
      totalExchanges,
      selectedBanksCount,
      selectedExchangesCount,
    };
    if (!platformsSummaryEl) return;
    if (
      !prefs.useMyPlatformsOnly &&
      (prefs.selectedBanks !== null || prefs.selectedExchanges !== null)
    ) {
      platformsSummaryEl.textContent = isEn
        ? `Paused · full market (${selectedBanksCount}/${totalBanks} banks · ${selectedExchangesCount}/${totalExchanges} exchanges)`
        : `Pausado · todo el mercado (${selectedBanksCount}/${totalBanks} bancos · ${selectedExchangesCount}/${totalExchanges} exchanges)`;
      return;
    }
    if (prefs.selectedBanks === null && prefs.selectedExchanges === null) {
      platformsSummaryEl.textContent = isEn
        ? `All enabled (${totalBanks} banks · ${totalExchanges} exchanges)`
        : `Todas habilitadas (${totalBanks} bancos · ${totalExchanges} exchanges)`;
      return;
    }
    platformsSummaryEl.textContent = isEn
      ? `${selectedBanksCount}/${totalBanks} banks · ${selectedExchangesCount}/${totalExchanges} exchanges`
      : `${selectedBanksCount}/${totalBanks} bancos · ${selectedExchangesCount}/${totalExchanges} exchanges`;
  }

  function handlePlatformToggle() {
    if (!banksListEl || !exchangesListEl || !snapshot) return;
    const bankBoxes = Array.from(
      banksListEl.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    );
    const exchangeBoxes = Array.from(
      exchangesListEl.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]',
      ),
    );
    const checkedBanks = bankBoxes.filter((c) => c.checked).map((c) => c.value);
    const checkedExchanges = exchangeBoxes
      .filter((c) => c.checked)
      .map((c) => c.value);

    prefs.selectedBanks =
      checkedBanks.length === bankBoxes.length ? null : checkedBanks;
    prefs.selectedExchanges =
      checkedExchanges.length === exchangeBoxes.length
        ? null
        : checkedExchanges;
    prefs.useMyPlatformsOnly = true;
    syncQuickFiltersUi();
    savePreferences(prefs);
    updatePlatformsSummary(
      bankBoxes.length,
      exchangeBoxes.length,
      checkedBanks.length,
      checkedExchanges.length,
    );
    entitiesController.syncSelectedPlatforms(
      prefs.selectedBanks,
      prefs.selectedExchanges,
    );
    alertsController.syncCurrentPlatforms({
      selectedBanks: prefs.selectedBanks,
      selectedExchanges: prefs.selectedExchanges,
      enabledPlans: prefs.enabledPlans,
    });
    recomputeAndRender();
  }

  function renderRouteDetailCard(
    container: HTMLElement,
    opp: ArbitrageOpportunity,
    onSelectNetwork: (networkId: string) => void,
  ) {
    container.replaceChildren();

    const kpis = el('div', 'fin-kpis');

    const kpiProfit = el('div', 'fin-kpi');
    kpiProfit.dataset.tone =
      opp.netProfitArs > 0
        ? 'positive'
        : opp.netProfitArs < 0
          ? 'negative'
          : 'neutral';
    kpiProfit.append(
      el('span', 'fin-kpi-label', isEn ? 'Net profit' : 'Ganancia neta'),
      el('strong', 'fin-kpi-value', formatSignedArs(opp.netProfitArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Return' : 'Rentabilidad'}: ${formatPct(opp.profitPct)}`,
      ),
    );

    const kpiFinal = el('div', 'fin-kpi');
    kpiFinal.append(
      el('span', 'fin-kpi-label', isEn ? 'Final capital' : 'Capital final'),
      el('strong', 'fin-kpi-value', formatArs(opp.finalArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Initial' : 'Inicial'}: ${formatArs(opp.capitalArs)}`,
      ),
    );

    const coin: StablecoinSymbol = opp.stablecoin ?? 'USDT';
    const kpiVolume = el('div', 'fin-kpi');
    kpiVolume.append(
      el('span', 'fin-kpi-label', isEn ? `Net ${coin}` : `${coin} netos`),
      el('strong', 'fin-kpi-value', formatStablecoin(opp.usdtNet, coin, 2)),
      el('span', 'fin-kpi-sub', `USD: ${formatUsd(opp.usdAcquired, 2)}`),
    );

    const kpiCosts = el('div', 'fin-kpi');
    kpiCosts.append(
      el('span', 'fin-kpi-label', isEn ? 'Network fee' : 'Costo de red'),
      el('strong', 'fin-kpi-value', formatArs(opp.additionalCostsArs)),
      el(
        'span',
        'fin-kpi-sub',
        opp.cryptoTransferType === 'onchain'
          ? `${formatStablecoin(opp.totalTransferFeeUsdt, coin, 2)} · ${formatPct(opp.transferFeePctOfCapital, false)} · ${getNetworkDisplayLabel(opp.transferNetwork ?? '')}${
              opp.isTransferBonified
                ? ` (${copy.networksBonifiedBadge})`
                : !opp.isTransferVerified
                  ? ` (${copy.networksUnverifiedBadge})`
                  : ''
            }`
          : isEn
            ? 'No transfer fee'
            : 'Sin costo de red',
      ),
    );

    kpis.append(kpiProfit, kpiFinal, kpiVolume, kpiCosts);

    const route = el('div', 'fin-route');

    const step1 = el('article', 'fin-step');
    const step1Title = el('div', 'fin-step-title');
    const step1Badges = el('span', 'fin-step-badges');
    const step1Status = getStatusBadgeInfo(opp.bank.marketStatus);
    const step1Badge = createBadge(
      opp.bank.marketStatus === 'open'
        ? opp.bank.hoursLabel
        : step1Status.label,
      step1Status.tone,
    );
    const step1VerifParts: string[] = [];
    if (opp.bank.verificationSource) {
      step1VerifParts.push(
        `${copy.verificationPrefix}${
          opp.bank.verifiedAt ? ` ${opp.bank.verifiedAt}` : ''
        } · ${opp.bank.verificationSource}`,
      );
    }
    if (opp.bank.availabilityConfidence) {
      step1VerifParts.push(
        getConfidenceBadgeInfo(opp.bank.availabilityConfidence).label,
      );
    }
    if (step1VerifParts.length > 0) {
      step1Badge.title = step1VerifParts.join(' · ');
    }
    step1Badges.appendChild(step1Badge);
    if (opp.bank.quoteTier === 'subscription') {
      step1Badges.appendChild(
        createBadge(
          (isEn ? opp.bank.tierLabelEn : opp.bank.tierLabelEs) ??
            copy.tierSubBadge,
          'accent',
        ),
      );
    } else if (opp.bank.quoteTier === 'promotional') {
      step1Badges.appendChild(createBadge(copy.tierPromoBadge, 'warning'));
    }
    if (opp.bank.availabilityConfidence === 'unverified') {
      const confInfo = getConfidenceBadgeInfo(opp.bank.availabilityConfidence);
      step1Badges.appendChild(createBadge(confInfo.label, confInfo.tone));
    }
    step1Title.append(
      createPlatformLink(opp.bank.name, opp.bank.url),
      step1Badges,
    );
    step1.append(
      el(
        'span',
        'fin-step-eyebrow',
        isEn ? '1 · ARS → Official USD' : '1 · ARS → USD Oficial',
      ),
      step1Title,
      el('span', 'fin-step-detail', `${formatArs(opp.bank.ask)} / USD`),
      el('span', 'fin-step-output', formatUsd(opp.usdAcquired, 2)),
    );

    const conn1 = el('div', 'fin-connector');
    conn1.append(
      el('span', 'fin-connector-arrow', '→'),
      el('span', undefined, describeUsdDeposit(opp, isEn)),
    );

    const step2 = el('article', 'fin-step');
    const step2Title = el('div', 'fin-step-title');
    step2Title.append(createPlatformLink(opp.buyUsdt.name, opp.buyUsdt.url));
    const isManualArqLeg =
      arqManualUsdToUsds !== null && isArqCbuOpportunity(opp);
    if (opp.buyUsdt.isEstimated) {
      step2Title.appendChild(createBadge(copy.estimatedBadge, 'warning'));
    } else if (isManualArqLeg) {
      step2Title.appendChild(createBadge(copy.manualRateBadge, 'accent'));
    }
    if (opp.buyUsdt.quoteTier === 'subscription') {
      step2Title.appendChild(
        createBadge(
          (isEn ? opp.buyUsdt.tierLabelEn : opp.buyUsdt.tierLabelEs) ??
            copy.tierSubBadge,
          'accent',
        ),
      );
    }
    if (opp.buyUsdt.isStale) {
      step2Title.appendChild(
        createBadge(isEn ? 'Stale' : 'Desactualizada', 'warning'),
      );
    }
    const buyFeePct =
      opp.buyUsdt.ask > 0 && opp.buyUsdt.totalAsk > opp.buyUsdt.ask
        ? ((opp.buyUsdt.totalAsk - opp.buyUsdt.ask) / opp.buyUsdt.ask) * 100
        : 0;
    const baseStep2Detail = `US$ ${opp.buyUsdt.totalAsk.toFixed(4)} / ${coin}${
      buyFeePct >= 0.01
        ? ` · ${copy.stepIncludedFeePrefix} ${formatPct(buyFeePct, false)} ${copy.stepIncludedFeeSuffix}`
        : ''
    }`;
    const step2Detail = opp.buyUsdt.isEstimated
      ? `1 USD ≈ ${(1 / opp.buyUsdt.totalAsk).toFixed(4).replace('.', ',')} USDs · ${baseStep2Detail}`
      : isManualArqLeg
        ? `1 USD = ${arqManualUsdToUsds!.toFixed(4).replace('.', ',')} USDs · ${baseStep2Detail}`
        : baseStep2Detail;
    step2.append(
      el('span', 'fin-step-eyebrow', `2 · USD → ${coin}`),
      step2Title,
      el('span', 'fin-step-detail', step2Detail),
      el(
        'span',
        'fin-step-output',
        formatStablecoin(opp.usdtAcquiredGross, coin, 2),
      ),
    );

    const conn2 = el('div', 'fin-connector');
    conn2.append(
      el('span', 'fin-connector-arrow', '→'),
      el('span', undefined, describeCryptoTransfer(opp, isEn)),
    );

    const step3 = el('article', 'fin-step');
    const step3Title = el('div', 'fin-step-title');
    step3Title.append(createPlatformLink(opp.sellUsdt.name, opp.sellUsdt.url));
    if (opp.sellUsdt.quoteTier === 'subscription') {
      step3Title.appendChild(
        createBadge(
          (isEn ? opp.sellUsdt.tierLabelEn : opp.sellUsdt.tierLabelEs) ??
            copy.tierSubBadge,
          'accent',
        ),
      );
    }
    if (opp.sellUsdt.arsWithdrawMethod === 'p2p') {
      step3Title.appendChild(createBadge('P2P', 'warning'));
    }
    const sellFeePct =
      opp.sellUsdt.bid > 0 && opp.sellUsdt.bid > opp.sellUsdt.totalBid
        ? ((opp.sellUsdt.bid - opp.sellUsdt.totalBid) / opp.sellUsdt.bid) * 100
        : 0;
    const step3Detail = `${formatArs(opp.sellUsdt.totalBid)} / ${coin}${
      sellFeePct >= 0.01
        ? ` · ${copy.stepIncludedFeePrefix} ${formatPct(sellFeePct, false)} ${copy.stepIncludedFeeSuffix}`
        : ''
    }`;
    step3.append(
      el('span', 'fin-step-eyebrow', `3 · ${coin} → ARS`),
      step3Title,
      el('span', 'fin-step-detail', step3Detail),
      el('span', 'fin-step-output', formatArs(opp.finalArs)),
    );

    route.append(step1, conn1, step2, conn2, step3);
    container.append(kpis, route);

    if (
      opp.cryptoTransferType === 'onchain' &&
      opp.availableNetworks.length > 0
    ) {
      const panelTitle = `${copy.networksPanelTitlePrefix} ${coin}`;
      const panel = el('section', 'fin-networks-panel');
      panel.setAttribute('aria-label', panelTitle);

      const panelHead = el('div', 'fin-networks-head');
      panelHead.appendChild(el('h3', 'fin-networks-title', panelTitle));

      const feesTs =
        opp.transferFeeUpdatedAt ?? snapshot?.sources.fees.updatedAt ?? null;
      if (feesTs) {
        panelHead.appendChild(
          el(
            'span',
            'fin-networks-updated fin-num',
            `${copy.networksFeesUpdatedPrefix} ${formatBuenosAiresDateTime(feesTs)}`,
          ),
        );
      }

      const grid = el('div', 'fin-networks-grid');
      grid.setAttribute('role', 'group');
      grid.setAttribute('aria-label', copy.networksPanelTitle);

      opp.availableNetworks.forEach((netOpt, index) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fin-network-option';
        btn.dataset.networkId = netOpt.network;
        const isSelected = opp.transferNetwork === netOpt.network;
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');

        const topRow = el('div', 'fin-network-option-top');
        topRow.appendChild(el('span', 'fin-network-name', netOpt.label));

        let badge: HTMLElement | null = null;
        if (!netOpt.meetsMinimums) {
          badge = createBadge(copy.networksBelowMinBadge, 'negative');
        } else if (!netOpt.verified) {
          badge = createBadge(copy.networksUnverifiedBadge, 'warning');
        } else if (netOpt.isBonified) {
          badge = createBadge(copy.networksBonifiedBadge, 'positive');
        } else if (index === 0) {
          badge = createBadge(copy.networksCheapestBadge, 'accent');
        }
        if (badge) {
          topRow.appendChild(badge);
        }

        const costText =
          netOpt.withdrawFeeUsdt === null
            ? copy.networksUnverifiedBadge
            : `${formatStablecoin(netOpt.totalFeeUsdt, coin, 2)} · ${formatArs(netOpt.feeArs)} · ${formatPct(netOpt.feeCapitalPct, false)}`;
        const costRow = el('div', 'fin-network-option-cost fin-num', costText);

        btn.append(topRow, costRow);

        btn.addEventListener('click', () => {
          onSelectNetwork(netOpt.network);
        });

        grid.appendChild(btn);
      });

      panel.append(panelHead, grid);

      const selectedNetOpt =
        opp.availableNetworks.find((n) => n.network === opp.transferNetwork) ??
        null;
      const detailParts: string[] = [];
      if (
        selectedNetOpt &&
        selectedNetOpt.depositFeeUsdt > 0 &&
        selectedNetOpt.withdrawFeeUsdt !== null
      ) {
        detailParts.push(
          `${copy.networksWithdrawLabel} ${formatStablecoin(selectedNetOpt.withdrawFeeUsdt, coin, 2)} + ${copy.networksDepositLabel} ${formatStablecoin(selectedNetOpt.depositFeeUsdt, coin, 2)}`,
        );
      }
      if (
        selectedNetOpt &&
        (selectedNetOpt.minWithdrawUsdt !== null ||
          selectedNetOpt.minDepositUsdt !== null)
      ) {
        const wMin =
          selectedNetOpt.minWithdrawUsdt !== null
            ? formatStablecoin(selectedNetOpt.minWithdrawUsdt, coin, 2)
            : '—';
        const dMin =
          selectedNetOpt.minDepositUsdt !== null
            ? formatStablecoin(selectedNetOpt.minDepositUsdt, coin, 2)
            : '—';
        detailParts.push(`${copy.networksMinLabel} ${wMin} / ${dMin}`);
      }

      if (opp.transferRequiresMemo || detailParts.length > 0) {
        const detailsBox = el('div', 'fin-network-details');
        if (opp.transferRequiresMemo) {
          detailsBox.dataset.tone = 'warning';
          detailsBox.setAttribute('role', 'note');
          detailsBox.appendChild(
            createBadge(copy.networksMemoBadge, 'warning'),
          );
          const memoText = isEn
            ? (opp.transferMemoNoteEn ??
              `${getNetworkDisplayLabel(opp.transferNetwork ?? '')} requires a MEMO/tag on custodial transfers.`)
            : (opp.transferMemoNoteEs ??
              `La red ${getNetworkDisplayLabel(opp.transferNetwork ?? '')} requiere MEMO/comentario obligatorio en plataformas custodiales.`);
          detailsBox.appendChild(
            el('span', 'fin-network-details-text', memoText),
          );
        }
        if (detailParts.length > 0) {
          detailsBox.appendChild(
            el(
              'span',
              'fin-network-details-meta fin-num',
              detailParts.join(' · '),
            ),
          );
        }
        panel.appendChild(detailsBox);
      }

      container.appendChild(panel);
    }

    const filteredWarnings =
      opp.cryptoTransferType === 'onchain' && opp.transferRequiresMemo
        ? opp.warnings.filter(
            (warn) => !warn.includes('MEMO/comentario obligatorio'),
          )
        : opp.warnings;

    if (filteredWarnings.length > 0) {
      const warningsRow = el('div', 'fin-warnings-row');
      for (const warn of filteredWarnings) {
        warningsRow.appendChild(createBadge(warn, 'warning'));
      }
      container.appendChild(warningsRow);
    }
  }

  function formatTransferLegShort(
    type: CryptoTransferType,
    network: string | null,
    feeCoins: number,
    coin: StablecoinSymbol,
  ): string {
    if (type === 'same_platform') {
      return isEn ? 'Same platform' : 'Misma plataforma';
    }
    if (type === 'internal') {
      return isEn ? 'Internal transfer ($0)' : 'Transferencia interna ($ 0)';
    }
    if (type === 'incompatible' || !network) {
      return isEn ? 'No common network' : 'Sin red común';
    }
    return `${getNetworkDisplayLabel(network)} (${formatStablecoin(feeCoins, coin, 2)})`;
  }

  function renderNetworksSelectorPanel(params: {
    container: HTMLElement;
    coin: StablecoinSymbol;
    availableNetworks: NetworkTransferOption[];
    selectedNetwork: string | null;
    requiresMemo: boolean;
    memoNoteEs?: string;
    memoNoteEn?: string;
    feeUpdatedAt: string | null;
    onSelectNetwork: (networkId: string) => void;
  }) {
    const {
      container,
      coin,
      availableNetworks,
      selectedNetwork,
      requiresMemo,
      memoNoteEs,
      memoNoteEn,
      feeUpdatedAt,
      onSelectNetwork,
    } = params;
    if (availableNetworks.length === 0) return;

    const panelTitle = `${copy.networksPanelTitlePrefix} ${coin}`;
    const panel = el('section', 'fin-networks-panel');
    panel.setAttribute('aria-label', panelTitle);

    const panelHead = el('div', 'fin-networks-head');
    panelHead.appendChild(el('h3', 'fin-networks-title', panelTitle));

    const feesTs = feeUpdatedAt ?? snapshot?.sources.fees.updatedAt ?? null;
    if (feesTs) {
      panelHead.appendChild(
        el(
          'span',
          'fin-networks-updated fin-num',
          `${copy.networksFeesUpdatedPrefix} ${formatBuenosAiresDateTime(feesTs)}`,
        ),
      );
    }

    const grid = el('div', 'fin-networks-grid');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', copy.networksPanelTitle);

    availableNetworks.forEach((netOpt, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fin-network-option';
      btn.dataset.networkId = netOpt.network;
      btn.setAttribute(
        'aria-pressed',
        selectedNetwork === netOpt.network ? 'true' : 'false',
      );

      const topRow = el('div', 'fin-network-option-top');
      topRow.appendChild(el('span', 'fin-network-name', netOpt.label));

      let badge: HTMLElement | null = null;
      if (!netOpt.meetsMinimums) {
        badge = createBadge(copy.networksBelowMinBadge, 'negative');
      } else if (!netOpt.verified) {
        badge = createBadge(copy.networksUnverifiedBadge, 'warning');
      } else if (netOpt.isBonified) {
        badge = createBadge(copy.networksBonifiedBadge, 'positive');
      } else if (index === 0) {
        badge = createBadge(copy.networksCheapestBadge, 'accent');
      }
      if (badge) topRow.appendChild(badge);

      const costText =
        netOpt.withdrawFeeUsdt === null
          ? copy.networksUnverifiedBadge
          : `${formatStablecoin(netOpt.totalFeeUsdt, coin, 2)} · ${formatArs(netOpt.feeArs)} · ${formatPct(netOpt.feeCapitalPct, false)}`;
      btn.append(
        topRow,
        el('div', 'fin-network-option-cost fin-num', costText),
      );
      btn.addEventListener('click', () => onSelectNetwork(netOpt.network));
      grid.appendChild(btn);
    });

    panel.append(panelHead, grid);

    const selectedNetOpt =
      availableNetworks.find((n) => n.network === selectedNetwork) ?? null;
    const detailParts: string[] = [];
    if (
      selectedNetOpt &&
      selectedNetOpt.depositFeeUsdt > 0 &&
      selectedNetOpt.withdrawFeeUsdt !== null
    ) {
      detailParts.push(
        `${copy.networksWithdrawLabel} ${formatStablecoin(selectedNetOpt.withdrawFeeUsdt, coin, 2)} + ${copy.networksDepositLabel} ${formatStablecoin(selectedNetOpt.depositFeeUsdt, coin, 2)}`,
      );
    }
    if (
      selectedNetOpt &&
      (selectedNetOpt.minWithdrawUsdt !== null ||
        selectedNetOpt.minDepositUsdt !== null)
    ) {
      const wMin =
        selectedNetOpt.minWithdrawUsdt !== null
          ? formatStablecoin(selectedNetOpt.minWithdrawUsdt, coin, 2)
          : '—';
      const dMin =
        selectedNetOpt.minDepositUsdt !== null
          ? formatStablecoin(selectedNetOpt.minDepositUsdt, coin, 2)
          : '—';
      detailParts.push(`${copy.networksMinLabel} ${wMin} / ${dMin}`);
    }

    if (requiresMemo || detailParts.length > 0) {
      const detailsBox = el('div', 'fin-network-details');
      if (requiresMemo) {
        detailsBox.dataset.tone = 'warning';
        detailsBox.setAttribute('role', 'note');
        detailsBox.appendChild(createBadge(copy.networksMemoBadge, 'warning'));
        const memoText = isEn
          ? (memoNoteEn ??
            `${getNetworkDisplayLabel(selectedNetwork ?? '')} requires a MEMO/tag on custodial transfers.`)
          : (memoNoteEs ??
            `La red ${getNetworkDisplayLabel(selectedNetwork ?? '')} requiere MEMO/comentario obligatorio en plataformas custodiales.`);
        detailsBox.appendChild(
          el('span', 'fin-network-details-text', memoText),
        );
      }
      if (detailParts.length > 0) {
        detailsBox.appendChild(
          el(
            'span',
            'fin-network-details-meta fin-num',
            detailParts.join(' · '),
          ),
        );
      }
      panel.appendChild(detailsBox);
    }

    container.appendChild(panel);
  }

  function renderDirectRouteDetailCard(
    container: HTMLElement,
    opp: DirectCryptoOpportunity,
    onSelectNetwork: (networkId: string) => void,
  ) {
    container.replaceChildren();
    const coin = opp.stablecoin;
    const kpis = el('div', 'fin-kpis');

    const kpiProfit = el('div', 'fin-kpi');
    kpiProfit.dataset.tone =
      opp.netProfitArs > 0
        ? 'positive'
        : opp.netProfitArs < 0
          ? 'negative'
          : 'neutral';
    kpiProfit.append(
      el('span', 'fin-kpi-label', isEn ? 'Net profit' : 'Ganancia neta'),
      el('strong', 'fin-kpi-value', formatSignedArs(opp.netProfitArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Return' : 'Rentabilidad'}: ${formatPct(opp.profitPct)}`,
      ),
    );

    const kpiFinal = el('div', 'fin-kpi');
    kpiFinal.append(
      el('span', 'fin-kpi-label', isEn ? 'Final capital' : 'Capital final'),
      el('strong', 'fin-kpi-value', formatArs(opp.finalArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Initial' : 'Inicial'}: ${formatArs(opp.capitalArs)}`,
      ),
    );

    const kpiVolume = el('div', 'fin-kpi');
    kpiVolume.append(
      el('span', 'fin-kpi-label', isEn ? `Net ${coin}` : `${coin} netos`),
      el('strong', 'fin-kpi-value', formatStablecoin(opp.stableNet, coin, 2)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Gross' : 'Bruto'}: ${formatStablecoin(opp.stableAcquiredGross, coin, 2)}`,
      ),
    );

    const kpiCosts = el('div', 'fin-kpi');
    kpiCosts.append(
      el('span', 'fin-kpi-label', isEn ? 'Network fee' : 'Costo de red'),
      el('strong', 'fin-kpi-value', formatArs(opp.additionalCostsArs)),
      el(
        'span',
        'fin-kpi-sub',
        formatTransferLegShort(
          opp.cryptoTransferType,
          opp.transferNetwork,
          opp.totalTransferFeeUsdt,
          coin,
        ),
      ),
    );
    kpis.append(kpiProfit, kpiFinal, kpiVolume, kpiCosts);

    const route = el('div', 'fin-route fin-route--2');
    const step1 = el('article', 'fin-step');
    const step1Title = el('div', 'fin-step-title');
    step1Title.append(createPlatformLink(opp.buyQuote.name, opp.buyQuote.url));
    if (opp.buyQuote.arsWithdrawMethod === 'p2p') {
      step1Title.appendChild(createBadge('P2P', 'warning'));
    }
    step1.append(
      el('span', 'fin-step-eyebrow', `1 · ARS → ${coin}`),
      step1Title,
      el(
        'span',
        'fin-step-detail',
        `${formatArs(opp.buyQuote.totalAsk)} / ${coin}`,
      ),
      el(
        'span',
        'fin-step-output',
        formatStablecoin(opp.stableAcquiredGross, coin, 2),
      ),
    );

    const conn1 = el('div', 'fin-connector');
    conn1.append(
      el('span', 'fin-connector-arrow', '→'),
      el(
        'span',
        undefined,
        formatTransferLegShort(
          opp.cryptoTransferType,
          opp.transferNetwork,
          opp.totalTransferFeeUsdt,
          coin,
        ),
      ),
    );

    const step2 = el('article', 'fin-step');
    const step2Title = el('div', 'fin-step-title');
    step2Title.append(
      createPlatformLink(opp.sellQuote.name, opp.sellQuote.url),
    );
    if (opp.sellQuote.arsWithdrawMethod === 'p2p') {
      step2Title.appendChild(createBadge('P2P', 'warning'));
    }
    step2.append(
      el('span', 'fin-step-eyebrow', `2 · ${coin} → ARS`),
      step2Title,
      el(
        'span',
        'fin-step-detail',
        `${formatArs(opp.sellQuote.totalBid)} / ${coin}`,
      ),
      el('span', 'fin-step-output', formatArs(opp.finalArs)),
    );

    route.append(step1, conn1, step2);
    container.append(kpis, route);

    if (opp.cryptoTransferType === 'onchain') {
      renderNetworksSelectorPanel({
        container,
        coin,
        availableNetworks: opp.availableNetworks,
        selectedNetwork: opp.transferNetwork,
        requiresMemo: opp.transferRequiresMemo,
        memoNoteEs: opp.transferMemoNoteEs,
        memoNoteEn: opp.transferMemoNoteEn,
        feeUpdatedAt: opp.transferFeeUpdatedAt,
        onSelectNetwork,
      });
    }

    const filteredWarnings =
      opp.cryptoTransferType === 'onchain' && opp.transferRequiresMemo
        ? opp.warnings.filter((w) => !w.includes('MEMO/comentario obligatorio'))
        : opp.warnings;
    if (filteredWarnings.length > 0) {
      const warningsRow = el('div', 'fin-warnings-row');
      for (const warn of filteredWarnings) {
        warningsRow.appendChild(createBadge(warn, 'warning'));
      }
      container.appendChild(warningsRow);
    }
  }

  function renderBridge4RouteDetailCard(
    container: HTMLElement,
    opp: Bridge4StepOpportunity,
  ) {
    container.replaceChildren();
    const kpis = el('div', 'fin-kpis');

    const kpiProfit = el('div', 'fin-kpi');
    kpiProfit.dataset.tone =
      opp.netProfitArs > 0
        ? 'positive'
        : opp.netProfitArs < 0
          ? 'negative'
          : 'neutral';
    kpiProfit.append(
      el('span', 'fin-kpi-label', isEn ? 'Net profit' : 'Ganancia neta'),
      el('strong', 'fin-kpi-value', formatSignedArs(opp.netProfitArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Return' : 'Rentabilidad'}: ${formatPct(opp.profitPct)}`,
      ),
    );

    const kpiFinal = el('div', 'fin-kpi');
    kpiFinal.append(
      el('span', 'fin-kpi-label', isEn ? 'Final capital' : 'Capital final'),
      el('strong', 'fin-kpi-value', formatArs(opp.finalArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Initial' : 'Inicial'}: ${formatArs(opp.capitalArs)}`,
      ),
    );

    const kpiVolume = el('div', 'fin-kpi');
    kpiVolume.append(
      el(
        'span',
        'fin-kpi-label',
        isEn ? `Net ${opp.toCoin}` : `${opp.toCoin} netos`,
      ),
      el(
        'strong',
        'fin-kpi-value',
        formatStablecoin(opp.toCoinNet, opp.toCoin, 2),
      ),
      el('span', 'fin-kpi-sub', `USD: ${formatUsd(opp.usdAcquired, 2)}`),
    );

    const kpiCosts = el('div', 'fin-kpi');
    kpiCosts.append(
      el('span', 'fin-kpi-label', copy.swapCostLabel),
      el('strong', 'fin-kpi-value', formatArs(opp.additionalCostsArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Swap fee' : 'Swap'} ${formatPct(opp.swapFeeRate * 100, false)} (${formatArs(opp.swapFeeArs)})`,
      ),
    );
    kpis.append(kpiProfit, kpiFinal, kpiVolume, kpiCosts);

    const route = el('div', 'fin-route fin-route--4');

    const step1 = el('article', 'fin-step');
    const step1Title = el('div', 'fin-step-title');
    step1Title.append(createPlatformLink(opp.bank.name, opp.bank.url));
    step1.append(
      el(
        'span',
        'fin-step-eyebrow',
        isEn ? '1 · ARS → Official USD' : '1 · ARS → USD Oficial',
      ),
      step1Title,
      el('span', 'fin-step-detail', `${formatArs(opp.bank.ask)} / USD`),
      el('span', 'fin-step-output', formatUsd(opp.usdAcquired, 2)),
    );

    const conn1 = el('div', 'fin-connector');
    conn1.append(
      el('span', 'fin-connector-arrow', '→'),
      el(
        'span',
        undefined,
        opp.usdTransferCompatibility === 'p2p'
          ? 'P2P USD'
          : isEn
            ? 'Local CBU USD'
            : 'CBU USD local',
      ),
    );

    const step2 = el('article', 'fin-step');
    const step2Title = el('div', 'fin-step-title');
    step2Title.append(
      createPlatformLink(opp.buyCrypto.name, opp.buyCrypto.url),
    );
    step2.append(
      el('span', 'fin-step-eyebrow', `2 · USD → ${opp.fromCoin}`),
      step2Title,
      el(
        'span',
        'fin-step-detail',
        `US$ ${opp.buyCrypto.totalAsk.toFixed(4)} / ${opp.fromCoin}`,
      ),
      el(
        'span',
        'fin-step-output',
        formatStablecoin(opp.fromCoinGross, opp.fromCoin, 2),
      ),
    );

    const conn2 = el('div', 'fin-connector');
    conn2.append(
      el('span', 'fin-connector-arrow', '→'),
      el(
        'span',
        undefined,
        formatTransferLegShort(
          opp.leg1TransferType,
          opp.leg1Network,
          opp.leg1FeeCoins,
          opp.fromCoin,
        ),
      ),
    );

    const step3 = el('article', 'fin-step');
    const step3Title = el('div', 'fin-step-title');
    step3Title.append(createPlatformLink(opp.swapVenueName, opp.swapVenueUrl));
    step3.append(
      el(
        'span',
        'fin-step-eyebrow',
        `3 · ${copy.swapStepLabel} ${opp.fromCoin} → ${opp.toCoin}`,
      ),
      step3Title,
      el(
        'span',
        'fin-step-detail',
        `${opp.swapRate.toFixed(4)} · ${formatPct(opp.swapFeeRate * 100, false)} fee`,
      ),
      el(
        'span',
        'fin-step-output',
        formatStablecoin(opp.toCoinAfterSwap, opp.toCoin, 2),
      ),
    );

    const conn3 = el('div', 'fin-connector');
    conn3.append(
      el('span', 'fin-connector-arrow', '→'),
      el(
        'span',
        undefined,
        formatTransferLegShort(
          opp.leg2TransferType,
          opp.leg2Network,
          opp.leg2FeeCoins,
          opp.toCoin,
        ),
      ),
    );

    const step4 = el('article', 'fin-step');
    const step4Title = el('div', 'fin-step-title');
    step4Title.append(
      createPlatformLink(opp.sellCrypto.name, opp.sellCrypto.url),
    );
    if (opp.sellCrypto.arsWithdrawMethod === 'p2p') {
      step4Title.appendChild(createBadge('P2P', 'warning'));
    }
    step4.append(
      el('span', 'fin-step-eyebrow', `4 · ${opp.toCoin} → ARS`),
      step4Title,
      el(
        'span',
        'fin-step-detail',
        `${formatArs(opp.sellCrypto.totalBid)} / ${opp.toCoin}`,
      ),
      el('span', 'fin-step-output', formatArs(opp.finalArs)),
    );

    route.append(step1, conn1, step2, conn2, step3, conn3, step4);
    container.append(kpis, route);

    if (opp.warnings.length > 0) {
      const warningsRow = el('div', 'fin-warnings-row');
      for (const warn of opp.warnings) {
        warningsRow.appendChild(createBadge(warn, 'warning'));
      }
      container.appendChild(warningsRow);
    }
  }

  function renderDirectSwapRouteDetailCard(
    container: HTMLElement,
    opp: DirectCryptoSwapOpportunity,
  ) {
    container.replaceChildren();
    const kpis = el('div', 'fin-kpis');

    const kpiProfit = el('div', 'fin-kpi');
    kpiProfit.dataset.tone =
      opp.netProfitArs > 0
        ? 'positive'
        : opp.netProfitArs < 0
          ? 'negative'
          : 'neutral';
    kpiProfit.append(
      el('span', 'fin-kpi-label', isEn ? 'Net profit' : 'Ganancia neta'),
      el('strong', 'fin-kpi-value', formatSignedArs(opp.netProfitArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Return' : 'Rentabilidad'}: ${formatPct(opp.profitPct)}`,
      ),
    );

    const kpiFinal = el('div', 'fin-kpi');
    kpiFinal.append(
      el('span', 'fin-kpi-label', isEn ? 'Final capital' : 'Capital final'),
      el('strong', 'fin-kpi-value', formatArs(opp.finalArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Initial' : 'Inicial'}: ${formatArs(opp.capitalArs)}`,
      ),
    );

    const kpiVolume = el('div', 'fin-kpi');
    kpiVolume.append(
      el(
        'span',
        'fin-kpi-label',
        isEn ? `Net ${opp.toCoin}` : `${opp.toCoin} netos`,
      ),
      el(
        'strong',
        'fin-kpi-value',
        formatStablecoin(opp.toCoinNet, opp.toCoin, 2),
      ),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Gross' : 'Bruto'}: ${formatStablecoin(opp.fromCoinGross, opp.fromCoin, 2)}`,
      ),
    );

    const kpiCosts = el('div', 'fin-kpi');
    kpiCosts.append(
      el('span', 'fin-kpi-label', copy.swapCostLabel),
      el('strong', 'fin-kpi-value', formatArs(opp.additionalCostsArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Swap fee' : 'Swap'} ${formatPct(opp.swapFeeRate * 100, false)} (${formatArs(opp.swapFeeArs)})`,
      ),
    );
    kpis.append(kpiProfit, kpiFinal, kpiVolume, kpiCosts);

    const route = el('div', 'fin-route');

    const step1 = el('article', 'fin-step');
    const step1Title = el('div', 'fin-step-title');
    step1Title.append(createPlatformLink(opp.buyQuote.name, opp.buyQuote.url));
    if (opp.buyQuote.arsWithdrawMethod === 'p2p') {
      step1Title.appendChild(createBadge('P2P', 'warning'));
    }
    step1.append(
      el('span', 'fin-step-eyebrow', `1 · ARS → ${opp.fromCoin}`),
      step1Title,
      el(
        'span',
        'fin-step-detail',
        `${formatArs(opp.buyQuote.totalAsk)} / ${opp.fromCoin}`,
      ),
      el(
        'span',
        'fin-step-output',
        formatStablecoin(opp.fromCoinGross, opp.fromCoin, 2),
      ),
    );

    const conn1 = el('div', 'fin-connector');
    conn1.append(
      el('span', 'fin-connector-arrow', '→'),
      el(
        'span',
        undefined,
        formatTransferLegShort(
          opp.leg1TransferType,
          opp.leg1Network,
          opp.leg1FeeCoins,
          opp.fromCoin,
        ),
      ),
    );

    const step2 = el('article', 'fin-step');
    const step2Title = el('div', 'fin-step-title');
    step2Title.append(createPlatformLink(opp.swapVenueName, opp.swapVenueUrl));
    step2.append(
      el(
        'span',
        'fin-step-eyebrow',
        `2 · ${copy.swapStepLabel} ${opp.fromCoin} → ${opp.toCoin}`,
      ),
      step2Title,
      el(
        'span',
        'fin-step-detail',
        `${opp.swapRate.toFixed(4)} · ${formatPct(opp.swapFeeRate * 100, false)} fee`,
      ),
      el(
        'span',
        'fin-step-output',
        formatStablecoin(opp.toCoinAfterSwap, opp.toCoin, 2),
      ),
    );

    const conn2 = el('div', 'fin-connector');
    conn2.append(
      el('span', 'fin-connector-arrow', '→'),
      el(
        'span',
        undefined,
        formatTransferLegShort(
          opp.leg2TransferType,
          opp.leg2Network,
          opp.leg2FeeCoins,
          opp.toCoin,
        ),
      ),
    );

    const step3 = el('article', 'fin-step');
    const step3Title = el('div', 'fin-step-title');
    step3Title.append(
      createPlatformLink(opp.sellQuote.name, opp.sellQuote.url),
    );
    if (opp.sellQuote.arsWithdrawMethod === 'p2p') {
      step3Title.appendChild(createBadge('P2P', 'warning'));
    }
    step3.append(
      el('span', 'fin-step-eyebrow', `3 · ${opp.toCoin} → ARS`),
      step3Title,
      el(
        'span',
        'fin-step-detail',
        `${formatArs(opp.sellQuote.totalBid)} / ${opp.toCoin}`,
      ),
      el('span', 'fin-step-output', formatArs(opp.finalArs)),
    );

    route.append(step1, conn1, step2, conn2, step3);
    container.append(kpis, route);

    if (opp.warnings.length > 0) {
      const warningsRow = el('div', 'fin-warnings-row');
      for (const warn of opp.warnings) {
        warningsRow.appendChild(createBadge(warn, 'warning'));
      }
      container.appendChild(warningsRow);
    }
  }

  function syncArqRateBarUi() {
    if (!arqRateBarEl) return;
    arqRateBarEl.hidden =
      activeCircuit !== 'arq_cbu' && arqManualUsdToUsds === null;
    if (arqRateResetBtn) {
      arqRateResetBtn.hidden = arqManualUsdToUsds === null;
    }

    const baseArq = snapshot?.usdcUsd?.find(
      (q) => q.slug.toLowerCase() === 'dolarapp' && q.totalAsk > 0,
    );
    const estUsdToUsds = baseArq ? 1 / baseArq.totalAsk : null;

    if (arqRateInput) {
      arqRateInput.placeholder =
        estUsdToUsds !== null
          ? `${copy.arqRatePlaceholderPrefix} ${estUsdToUsds.toFixed(4).replace('.', ',')}`
          : '0,9484';
    }
    if (arqRateHintEl) {
      if (arqManualUsdToUsds !== null) {
        const rateStr = arqManualUsdToUsds.toFixed(4).replace('.', ',');
        arqRateHintEl.textContent = `${copy.arqRateHintManualPrefix} 1 USD = ${rateStr} USDs (${formatUsd(1 / arqManualUsdToUsds, 4)} / USDC).`;
      } else if (estUsdToUsds !== null) {
        const estStr = estUsdToUsds.toFixed(4).replace('.', ',');
        arqRateHintEl.textContent = `${copy.arqRateHintEstimated} (${copy.arqRatePlaceholderPrefix} 1 USD ≈ ${estStr} USDs)`;
      } else {
        arqRateHintEl.textContent = copy.arqRateHintEstimated;
      }
    }
  }

  function updateCircuitTabPills() {
    const bestByMode: Record<ArbitrageCircuitMode, number | null> = {
      classic: opportunities[0]?.profitPct ?? null,
      direct_crypto: directOpportunities[0]?.profitPct ?? null,
      bridge_4step: bridgeOpportunities[0]?.profitPct ?? null,
      direct_swap: directSwapOpportunities[0]?.profitPct ?? null,
      arq_cbu: arqCbuOpportunities[0]?.profitPct ?? null,
      all: unifiedOpportunities[0]?.opp.profitPct ?? null,
    };
    for (const [mode, pill] of circuitPills.entries()) {
      const pct = bestByMode[mode];
      if (pct === null || !Number.isFinite(pct)) {
        pill.hidden = true;
        pill.textContent = '';
        delete pill.dataset.tone;
      } else {
        pill.hidden = false;
        pill.textContent = formatPct(pct, true);
        pill.dataset.tone = pct > 0 ? 'positive' : pct < 0 ? 'negative' : '';
      }
    }
  }

  function setActiveCircuit(mode: ArbitrageCircuitMode, focusTab = false) {
    activeCircuit = mode;
    selectedOpportunityId = null;
    for (const tab of circuitTabs) {
      const selected = tab.dataset.circuitTab === mode;
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      tab.tabIndex = selected ? 0 : -1;
      if (selected) {
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (focusTab) tab.focus();
      }
    }
    syncArqRateBarUi();
    renderBestOpportunity();
    renderOpportunitiesTable();
  }

  function renderBestOpportunity() {
    bestContainer!.replaceChildren();

    if (!snapshot) {
      if (bestTitleEl) bestTitleEl.textContent = copy.bestTitle;
      if (bestSubtitle) bestSubtitle.textContent = copy.bestSubDefault;
      if (backToBestBtn) backToBestBtn.hidden = true;
      if (isLoading) {
        const sk = el('div', 'fin-skeleton');
        sk.setAttribute('aria-hidden', 'true');
        bestContainer!.appendChild(sk);
      } else {
        const empty = el('div', 'fin-empty');
        empty.appendChild(
          el(
            'p',
            undefined,
            isEn
              ? 'No data available to evaluate arbitrage.'
              : 'Sin datos disponibles para evaluar arbitraje.',
          ),
        );
        bestContainer!.appendChild(empty);
      }
      return;
    }

    const renderEmpty = (message: string) => {
      if (bestTitleEl) bestTitleEl.textContent = copy.bestTitle;
      if (bestSubtitle) bestSubtitle.textContent = copy.bestSubEmpty;
      if (backToBestBtn) backToBestBtn.hidden = true;
      const empty = el('div', 'fin-empty');
      empty.appendChild(el('p', undefined, message));
      empty.appendChild(
        el(
          'p',
          'fin-hint',
          isEn
            ? 'Try enabling more platforms, turning off "Profitable only", or toggling P2P.'
            : 'Probá habilitar más plataformas, desactivar "Solo rentables" o revisar el filtro P2P.',
        ),
      );
      bestContainer!.appendChild(empty);
    };

    const resolveSelectedItem = (): UnifiedArbitrageItem | null => {
      if (activeCircuit === 'classic') {
        const opp =
          (selectedOpportunityId
            ? (opportunities.find((o) => o.id === selectedOpportunityId) ??
              allComputedOpportunities.find(
                (o) => o.id === selectedOpportunityId,
              ))
            : null) ??
          opportunities[0] ??
          null;
        return opp ? { circuitType: 'classic', opp } : null;
      }
      if (activeCircuit === 'direct_crypto') {
        const opp =
          (selectedOpportunityId
            ? (directOpportunities.find(
                (o) => o.id === selectedOpportunityId,
              ) ??
              allDirectOpportunities.find(
                (o) => o.id === selectedOpportunityId,
              ))
            : null) ??
          directOpportunities[0] ??
          null;
        return opp ? { circuitType: 'direct_crypto', opp } : null;
      }
      if (activeCircuit === 'bridge_4step') {
        const opp =
          (selectedOpportunityId
            ? (bridgeOpportunities.find(
                (o) => o.id === selectedOpportunityId,
              ) ??
              allBridgeOpportunities.find(
                (o) => o.id === selectedOpportunityId,
              ))
            : null) ??
          bridgeOpportunities[0] ??
          null;
        return opp ? { circuitType: 'bridge_4step', opp } : null;
      }
      if (activeCircuit === 'direct_swap') {
        const opp =
          (selectedOpportunityId
            ? (directSwapOpportunities.find(
                (o) => o.id === selectedOpportunityId,
              ) ??
              allDirectSwapOpportunities.find(
                (o) => o.id === selectedOpportunityId,
              ))
            : null) ??
          directSwapOpportunities[0] ??
          null;
        return opp ? { circuitType: 'direct_swap', opp } : null;
      }
      if (activeCircuit === 'arq_cbu') {
        const opp =
          (selectedOpportunityId
            ? (arqCbuOpportunities.find(
                (o) => o.id === selectedOpportunityId,
              ) ??
              allArqCbuOpportunities.find(
                (o) => o.id === selectedOpportunityId,
              ))
            : null) ??
          arqCbuOpportunities[0] ??
          null;
        return opp ? { circuitType: 'classic', opp } : null;
      }
      if (selectedOpportunityId) {
        const inUnified = unifiedOpportunities.find(
          (item) => item.opp.id === selectedOpportunityId,
        );
        if (inUnified) return inUnified;
        const classicFb = allComputedOpportunities.find(
          (o) => o.id === selectedOpportunityId,
        );
        if (classicFb) return { circuitType: 'classic', opp: classicFb };
        const directFb = allDirectOpportunities.find(
          (o) => o.id === selectedOpportunityId,
        );
        if (directFb) return { circuitType: 'direct_crypto', opp: directFb };
        const bridgeFb = allBridgeOpportunities.find(
          (o) => o.id === selectedOpportunityId,
        );
        if (bridgeFb) return { circuitType: 'bridge_4step', opp: bridgeFb };
        const dswapFb = allDirectSwapOpportunities.find(
          (o) => o.id === selectedOpportunityId,
        );
        if (dswapFb) return { circuitType: 'direct_swap', opp: dswapFb };
      }
      return unifiedOpportunities[0] ?? null;
    };

    const activeItem = resolveSelectedItem();
    if (!activeItem) {
      renderEmpty(
        activeCircuit === 'direct_crypto'
          ? copy.circuitEmptyDirect
          : activeCircuit === 'bridge_4step'
            ? copy.circuitEmptyBridge4
            : activeCircuit === 'direct_swap'
              ? copy.circuitEmptyDirectSwap
              : activeCircuit === 'arq_cbu'
                ? copy.circuitEmptyArqCbu
                : isEn
                  ? 'No opportunities available for the selected filters.'
                  : 'No se encontraron oportunidades disponibles para la combinación seleccionada.',
      );
      return;
    }

    const topId =
      activeCircuit === 'classic'
        ? opportunities[0]?.id
        : activeCircuit === 'direct_crypto'
          ? directOpportunities[0]?.id
          : activeCircuit === 'bridge_4step'
            ? bridgeOpportunities[0]?.id
            : activeCircuit === 'direct_swap'
              ? directSwapOpportunities[0]?.id
              : activeCircuit === 'arq_cbu'
                ? arqCbuOpportunities[0]?.id
                : unifiedOpportunities[0]?.opp.id;
    const isTopBest = Boolean(topId && activeItem.opp.id === topId);

    if (bestTitleEl) {
      bestTitleEl.textContent = isTopBest
        ? copy.bestTitle
        : copy.bestTitleSelected;
    }
    if (bestSubtitle) {
      bestSubtitle.textContent = !isTopBest
        ? copy.bestSubManual
        : activeCircuit === 'direct_crypto'
          ? copy.circuitDirectSub
          : activeCircuit === 'bridge_4step'
            ? copy.circuitBridge4Sub
            : activeCircuit === 'direct_swap'
              ? copy.circuitDirectSwapSub
              : activeCircuit === 'arq_cbu'
                ? copy.circuitArqCbuSub
                : activeCircuit === 'all'
                  ? copy.circuitAllSub
                  : copy.bestSubTop;
    }
    if (backToBestBtn) {
      backToBestBtn.hidden = isTopBest || !topId;
    }

    if (activeItem.circuitType === 'classic') {
      renderRouteDetailCard(bestContainer!, activeItem.opp, (netId) => {
        selectedOpportunityId = activeItem.opp.id;
        selectedNetworkByOppId.set(activeItem.opp.id, netId);
        recomputeAndRender();
      });
    } else if (activeItem.circuitType === 'direct_crypto') {
      renderDirectRouteDetailCard(bestContainer!, activeItem.opp, (netId) => {
        selectedOpportunityId = activeItem.opp.id;
        selectedDirectNetworkByOppId.set(activeItem.opp.id, netId);
        recomputeAndRender();
      });
    } else if (activeItem.circuitType === 'direct_swap') {
      renderDirectSwapRouteDetailCard(bestContainer!, activeItem.opp);
    } else {
      renderBridge4RouteDetailCard(bestContainer!, activeItem.opp);
    }
  }

  function renderOpportunitiesTable() {
    oppsContainer!.replaceChildren();
    const listItems: UnifiedArbitrageItem[] =
      activeCircuit === 'classic'
        ? opportunities.map((opp) => ({ circuitType: 'classic', opp }))
        : activeCircuit === 'direct_crypto'
          ? directOpportunities.map((opp) => ({
              circuitType: 'direct_crypto',
              opp,
            }))
          : activeCircuit === 'bridge_4step'
            ? bridgeOpportunities.map((opp) => ({
                circuitType: 'bridge_4step',
                opp,
              }))
            : activeCircuit === 'direct_swap'
              ? directSwapOpportunities.map((opp) => ({
                  circuitType: 'direct_swap',
                  opp,
                }))
              : activeCircuit === 'arq_cbu'
                ? arqCbuOpportunities.map((opp) => ({
                    circuitType: 'classic',
                    opp,
                  }))
                : unifiedOpportunities;

    if (oppsCountEl) {
      oppsCountEl.textContent = `${listItems.length} ${
        listItems.length === 1 ? copy.routeSingular : copy.routePlural
      }`;
    }

    if (!snapshot) {
      if (isLoading) {
        const sk = el('div', 'fin-skeleton');
        sk.setAttribute('aria-hidden', 'true');
        oppsContainer!.appendChild(sk);
      }
      return;
    }

    if (listItems.length === 0) {
      const empty = el('div', 'fin-empty');
      empty.appendChild(
        el(
          'p',
          undefined,
          activeCircuit === 'direct_crypto'
            ? copy.circuitEmptyDirect
            : activeCircuit === 'bridge_4step'
              ? copy.circuitEmptyBridge4
              : activeCircuit === 'direct_swap'
                ? copy.circuitEmptyDirectSwap
                : activeCircuit === 'arq_cbu'
                  ? copy.circuitEmptyArqCbu
                  : isEn
                    ? 'No combinations match the current filters.'
                    : 'No hay combinaciones que cumplan con los filtros actuales.',
        ),
      );
      oppsContainer!.appendChild(empty);
      return;
    }

    const wrapper = el('div', 'table-wrapper');
    wrapper.tabIndex = 0;
    wrapper.setAttribute('role', 'region');
    wrapper.setAttribute('aria-labelledby', 'fin-opps-title');

    const table = el('table', 'fin-table');
    table.appendChild(el('caption', undefined, copy.oppsTitle));

    const firstColLabel =
      activeCircuit === 'direct_crypto'
        ? isEn
          ? 'Loop (ARS → Coin → ARS)'
          : 'Vuelta (ARS → Moneda → ARS)'
        : activeCircuit === 'bridge_4step'
          ? isEn
            ? 'Loop (ARS → USD → Swap → ARS)'
            : 'Vuelta (ARS → USD → Swap → ARS)'
          : activeCircuit === 'direct_swap'
            ? isEn
              ? 'Loop (ARS → Coin → Swap → ARS)'
              : 'Vuelta (ARS → Moneda → Swap → ARS)'
            : activeCircuit === 'all'
              ? isEn
                ? 'Circuit / Loop'
                : 'Circuito / Vuelta'
              : isEn
                ? 'Loop (ARS → USD → Coin → ARS)'
                : 'Vuelta (ARS → USD → Moneda → ARS)';

    const costColLabel =
      activeCircuit === 'bridge_4step' ||
      activeCircuit === 'direct_swap' ||
      activeCircuit === 'all'
        ? copy.swapCostLabel
        : isEn
          ? 'Network fee'
          : 'Costo red';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    const headers = isEn
      ? [
          firstColLabel,
          'Final ARS',
          costColLabel,
          'Profit',
          '%',
          'Status',
          'Action',
        ]
      : [
          firstColLabel,
          'Final ARS',
          costColLabel,
          'Ganancia',
          '%',
          'Estado',
          'Acción',
        ];
    for (let i = 0; i < headers.length; i++) {
      const th = el('th', i >= 1 && i <= 4 ? 'is-num' : undefined, headers[i]);
      th.scope = 'col';
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    const activeId = selectedOpportunityId ?? listItems[0]?.opp.id;

    for (const item of listItems) {
      const tr = document.createElement('tr');
      if (item.opp.id === activeId) tr.dataset.selected = 'true';

      const th = document.createElement('th');
      th.scope = 'row';
      const cell = el('div', 'fin-circuit-cell');
      const main = el('div', 'fin-circuit-main');

      if (activeCircuit === 'all') {
        const isArqItem =
          item.circuitType === 'classic' && isArqCbuOpportunity(item.opp);
        const typeLabel = isArqItem
          ? copy.circuitBadgeArqCbu
          : item.circuitType === 'direct_crypto'
            ? copy.circuitBadgeDirect
            : item.circuitType === 'bridge_4step'
              ? copy.circuitBadgeBridge4
              : item.circuitType === 'direct_swap'
                ? copy.circuitBadgeDirectSwap
                : copy.circuitBadgeClassic;
        const cBadge = el('span', 'fin-circuit-badge', typeLabel);
        cBadge.dataset.circuit = isArqItem ? 'arq_cbu' : item.circuitType;
        main.appendChild(cBadge);
      }

      let subText = '';
      let costSubText = '';

      if (item.circuitType === 'classic') {
        const opp = item.opp;
        const coin: StablecoinSymbol = opp.stablecoin ?? 'USDT';
        const coinTag = el('span', 'fin-coin-badge', coin);
        coinTag.dataset.coin = coin;
        const isManualArqItem =
          arqManualUsdToUsds !== null && isArqCbuOpportunity(opp);
        main.append(
          coinTag,
          createPlatformLink(opp.bank.name, opp.bank.url),
          document.createTextNode(' → '),
          createPlatformLink(opp.buyUsdt.name, opp.buyUsdt.url),
          document.createTextNode(' → '),
          createPlatformLink(opp.sellUsdt.name, opp.sellUsdt.url),
        );
        if (opp.isEstimated || opp.buyUsdt.isEstimated) {
          main.appendChild(createBadge(copy.estimatedBadge, 'warning'));
        } else if (isManualArqItem) {
          main.appendChild(createBadge(copy.manualRateBadge, 'accent'));
        }
        subText =
          opp.cryptoTransferType === 'onchain' &&
          opp.availableNetworks.length > 1
            ? `${describeCryptoTransfer(opp, isEn)} · ${opp.availableNetworks.length} ${copy.networksCountSuffix}`
            : describeCryptoTransfer(opp, isEn);
        if (
          (opp.isEstimated || opp.buyUsdt.isEstimated) &&
          opp.buyUsdt.totalAsk > 0
        ) {
          subText = `${subText} · 1 USD ≈ ${(1 / opp.buyUsdt.totalAsk).toFixed(4).replace('.', ',')} USDs`;
        } else if (isManualArqItem) {
          subText = `${subText} · 1 USD = ${arqManualUsdToUsds!.toFixed(4).replace('.', ',')} USDs`;
        }
        if (opp.cryptoTransferType === 'onchain') {
          costSubText = `${formatStablecoin(opp.totalTransferFeeUsdt, coin, 2)} · ${formatPct(opp.transferFeePctOfCapital, false)}`;
        }
      } else if (item.circuitType === 'direct_crypto') {
        const opp = item.opp;
        const coinTag = el('span', 'fin-coin-badge', opp.stablecoin);
        coinTag.dataset.coin = opp.stablecoin;
        main.append(
          coinTag,
          createPlatformLink(opp.buyQuote.name, opp.buyQuote.url),
          document.createTextNode(' → '),
          createPlatformLink(opp.sellQuote.name, opp.sellQuote.url),
        );
        subText =
          opp.cryptoTransferType === 'onchain' &&
          opp.availableNetworks.length > 1
            ? `${formatTransferLegShort(opp.cryptoTransferType, opp.transferNetwork, opp.totalTransferFeeUsdt, opp.stablecoin)} · ${opp.availableNetworks.length} ${copy.networksCountSuffix}`
            : formatTransferLegShort(
                opp.cryptoTransferType,
                opp.transferNetwork,
                opp.totalTransferFeeUsdt,
                opp.stablecoin,
              );
        if (opp.cryptoTransferType === 'onchain') {
          costSubText = `${formatStablecoin(opp.totalTransferFeeUsdt, opp.stablecoin, 2)} · ${formatPct(opp.transferFeePctOfCapital, false)}`;
        }
      } else if (item.circuitType === 'direct_swap') {
        const opp = item.opp;
        const coinTag = el(
          'span',
          'fin-coin-badge',
          `${opp.fromCoin}→${opp.toCoin}`,
        );
        coinTag.dataset.coin = `${opp.fromCoin}-${opp.toCoin}`;
        if (opp.swapMode === 'via_binance') {
          main.append(
            coinTag,
            createPlatformLink(opp.buyQuote.name, opp.buyQuote.url),
            document.createTextNode(' → '),
            createPlatformLink(opp.swapVenueName, opp.swapVenueUrl),
            document.createTextNode(' → '),
            createPlatformLink(opp.sellQuote.name, opp.sellQuote.url),
          );
          subText = `${formatTransferLegShort(opp.leg1TransferType, opp.leg1Network, opp.leg1FeeCoins, opp.fromCoin)} · ${copy.swapStepLabel} ${formatPct(opp.swapFeeRate * 100, false)} · ${formatTransferLegShort(opp.leg2TransferType, opp.leg2Network, opp.leg2FeeCoins, opp.toCoin)}`;
        } else {
          main.append(
            coinTag,
            createPlatformLink(opp.buyQuote.name, opp.buyQuote.url),
            document.createTextNode(' → '),
            createPlatformLink(opp.sellQuote.name, opp.sellQuote.url),
          );
          const legSummary =
            opp.swapMode === 'at_buy'
              ? formatTransferLegShort(
                  opp.leg2TransferType,
                  opp.leg2Network,
                  opp.leg2FeeCoins,
                  opp.toCoin,
                )
              : formatTransferLegShort(
                  opp.leg1TransferType,
                  opp.leg1Network,
                  opp.leg1FeeCoins,
                  opp.fromCoin,
                );
          subText = `${copy.swapStepLabel} ${isEn ? 'at' : 'en'} ${opp.swapVenueName} (${formatPct(opp.swapFeeRate * 100, false)}) · ${legSummary}`;
        }
        costSubText = `${copy.swapStepLabel} ${formatArs(opp.swapFeeArs)}`;
      } else {
        const opp = item.opp;
        const coinTag = el(
          'span',
          'fin-coin-badge',
          `${opp.fromCoin}→${opp.toCoin}`,
        );
        coinTag.dataset.coin = `${opp.fromCoin}-${opp.toCoin}`;
        main.append(
          coinTag,
          createPlatformLink(opp.bank.name, opp.bank.url),
          document.createTextNode(' → '),
          createPlatformLink(opp.buyCrypto.name, opp.buyCrypto.url),
          document.createTextNode(' → '),
          createPlatformLink(opp.swapVenueName, opp.swapVenueUrl),
          document.createTextNode(' → '),
          createPlatformLink(opp.sellCrypto.name, opp.sellCrypto.url),
        );
        subText = `${formatTransferLegShort(opp.leg1TransferType, opp.leg1Network, opp.leg1FeeCoins, opp.fromCoin)} · ${copy.swapStepLabel} ${formatPct(opp.swapFeeRate * 100, false)} · ${formatTransferLegShort(opp.leg2TransferType, opp.leg2Network, opp.leg2FeeCoins, opp.toCoin)}`;
        costSubText = `${isEn ? 'Swap' : 'Swap'} ${formatArs(opp.swapFeeArs)}`;
      }

      cell.append(main, el('div', 'fin-circuit-sub', subText));
      th.appendChild(cell);

      const tdFinal = el('td', 'is-num', formatArs(item.opp.finalArs));
      tdFinal.dataset.label = headers[1];

      const tdCosts = document.createElement('td');
      tdCosts.className = 'is-num';
      tdCosts.dataset.label = headers[2];
      tdCosts.appendChild(
        document.createTextNode(formatArs(item.opp.additionalCostsArs)),
      );
      if (costSubText) {
        tdCosts.appendChild(el('div', 'fin-table-cost-sub', costSubText));
      }

      const tdProfit = el(
        'td',
        `is-num ${item.opp.netProfitArs >= 0 ? 'fin-profit-pos' : 'fin-profit-neg'}`,
        formatSignedArs(item.opp.netProfitArs),
      );
      tdProfit.dataset.label = headers[3];

      const tdPct = el(
        'td',
        `is-num ${item.opp.profitPct >= 0 ? 'fin-profit-pos' : 'fin-profit-neg'}`,
        formatPct(item.opp.profitPct),
      );
      tdPct.dataset.label = headers[4];

      const tdStatus = document.createElement('td');
      tdStatus.dataset.label = headers[5];
      if (item.opp.isOperable && !item.opp.isP2pRoute) {
        tdStatus.appendChild(createBadge('Operable', 'positive'));
      } else if (item.opp.isOperable && item.opp.isP2pRoute) {
        tdStatus.appendChild(createBadge('Operable (P2P)', 'accent'));
      } else if (
        item.circuitType !== 'direct_crypto' &&
        item.circuitType !== 'direct_swap' &&
        item.opp.hasClosedMarket
      ) {
        tdStatus.appendChild(
          createBadge(isEn ? 'Bank closed' : 'Banco cerrado', 'warning'),
        );
      } else if (item.opp.hasStaleData) {
        tdStatus.appendChild(
          createBadge(isEn ? 'Stale' : 'Desactualizada', 'warning'),
        );
      } else {
        tdStatus.appendChild(
          createBadge(isEn ? 'Incompatible' : 'Incompatible', 'negative'),
        );
      }

      const tdAction = document.createElement('td');
      tdAction.dataset.label = headers[6];
      const btn = el(
        'button',
        'fin-inspect-btn',
        isEn ? 'View loop' : 'Ver vuelta',
      );
      btn.type = 'button';
      btn.addEventListener('click', () => {
        selectedOpportunityId =
          item.opp.id === listItems[0]?.opp.id ? null : item.opp.id;
        renderBestOpportunity();
        renderOpportunitiesTable();
        bestContainer?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      tdAction.appendChild(btn);

      tr.append(th, tdFinal, tdCosts, tdProfit, tdPct, tdStatus, tdAction);
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    wrapper.appendChild(table);
    oppsContainer!.appendChild(wrapper);
  }

  function renderOfficialUsdTable(quotes: OfficialUsdQuote[]) {
    tableOficialEl!.replaceChildren();
    if (quotes.length === 0) {
      const empty = el('div', 'fin-empty');
      empty.textContent = isEn
        ? 'No Official USD quotes available.'
        : 'No hay cotizaciones de Dólar Oficial disponibles.';
      tableOficialEl!.appendChild(empty);
      return;
    }

    const wrapper = el('div', 'table-wrapper');
    wrapper.tabIndex = 0;
    wrapper.setAttribute('role', 'region');
    wrapper.setAttribute('aria-label', copy.tabOfficial);

    const table = el('table', 'fin-table');
    table.appendChild(el('caption', undefined, copy.tabOfficial));

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    const cols = isEn
      ? ['Entity', 'Buy', 'Sell', 'Hours', 'Status', 'Age']
      : ['Entidad', 'Compra', 'Venta', 'Horario', 'Estado', 'Act.'];
    for (let i = 0; i < cols.length; i++) {
      const th = el('th', i === 1 || i === 2 ? 'is-num' : undefined, cols[i]);
      th.scope = 'col';
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const enabledPlanSet = new Set(
      prefs.enabledPlans.map((p) => p.toLowerCase()),
    );
    const tbody = document.createElement('tbody');
    for (const q of quotes) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      const nameLine = el('div', 'fin-quote-name-line');
      nameLine.appendChild(createPlatformLink(q.name, q.url));

      if (q.quoteTier === 'subscription') {
        const b = createBadge(
          (isEn ? q.tierLabelEn : q.tierLabelEs) ?? copy.tierSubBadge,
          'accent',
        );
        nameLine.appendChild(b);
      } else if (q.quoteTier === 'promotional') {
        nameLine.appendChild(createBadge(copy.tierPromoBadge, 'warning'));
      }
      th.appendChild(nameLine);

      const tdAsk = el('td', 'is-num', formatArs(q.ask));
      tdAsk.dataset.label = cols[1];

      const tdBid = el('td', 'is-num', q.bid !== null ? formatArs(q.bid) : '—');
      tdBid.dataset.label = cols[2];

      const tdHours = el('td', undefined, q.hoursLabel);
      tdHours.dataset.label = cols[3];

      const tdStatus = document.createElement('td');
      tdStatus.dataset.label = cols[4];
      const statusStack = el('div', 'fin-status-stack');
      const statusInfo = getStatusBadgeInfo(q.marketStatus);
      const statusBadge = createBadge(statusInfo.label, statusInfo.tone);
      const tooltipParts: string[] = [];
      if (q.verificationSource) {
        tooltipParts.push(
          `${copy.verificationPrefix}${
            q.verifiedAt ? ` ${q.verifiedAt}` : ''
          } · ${q.verificationSource}`,
        );
      }
      if (q.availabilityConfidence) {
        tooltipParts.push(
          getConfidenceBadgeInfo(q.availabilityConfidence).label,
        );
      }
      if (tooltipParts.length > 0) {
        statusBadge.title = tooltipParts.join(' · ');
      }
      statusStack.appendChild(statusBadge);

      if (q.availabilityConfidence === 'unverified') {
        const confInfo = getConfidenceBadgeInfo(q.availabilityConfidence);
        statusStack.appendChild(createBadge(confInfo.label, confInfo.tone));
      }

      const planMissing =
        q.quoteTier === 'subscription' &&
        Boolean(q.requiredPlanId) &&
        !enabledPlanSet.has((q.requiredPlanId ?? '').toLowerCase());
      if (planMissing) {
        statusStack.appendChild(
          createBadge(copy.tierPlanRequiredBadge, 'warning'),
        );
      }

      if (q.isStale) {
        statusStack.appendChild(
          createBadge(isEn ? 'Stale' : 'Desactualizado', 'warning'),
        );
      }
      tdStatus.appendChild(statusStack);

      const reason = isEn ? q.statusReasonEn : q.statusReasonEs;
      if (reason && (q.marketStatus !== 'open' || planMissing)) {
        tdStatus.appendChild(el('div', 'fin-quote-meta-sub', reason));
      }

      const tdAge = el('td', undefined, formatRelativeAge(q.ageSeconds));
      tdAge.dataset.label = cols[5];

      tr.append(th, tdAsk, tdBid, tdHours, tdStatus, tdAge);
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    wrapper.appendChild(table);
    tableOficialEl!.appendChild(wrapper);
  }

  function renderCryptoTable(
    container: HTMLElement,
    quotes: CryptoQuote[],
    market: 'usd' | 'ars',
    coin: StablecoinSymbol = 'USDT',
  ) {
    container.replaceChildren();
    const label = market === 'usd' ? `${coin} / USD` : `${coin} / ARS`;
    if (quotes.length === 0) {
      const empty = el('div', 'fin-empty');
      empty.textContent = isEn
        ? `No ${label} quotes available.`
        : `No hay cotizaciones de ${label} disponibles.`;
      container.appendChild(empty);
      return;
    }

    const wrapper = el('div', 'table-wrapper');
    wrapper.tabIndex = 0;
    wrapper.setAttribute('role', 'region');
    wrapper.setAttribute('aria-label', label);

    const table = el('table', 'fin-table');
    table.appendChild(el('caption', undefined, label));

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    const cols =
      market === 'usd'
        ? isEn
          ? [
              'Exchange',
              'Buy (totalAsk)',
              'Sell (totalBid)',
              'USD funding',
              'Status',
              'Age',
            ]
          : [
              'Exchange',
              'Compra (totalAsk)',
              'Venta (totalBid)',
              'Fondeo USD',
              'Estado',
              'Act.',
            ]
        : isEn
          ? [
              'Exchange',
              'Sell (totalBid)',
              'Buy (totalAsk)',
              'ARS withdraw',
              'Status',
              'Age',
            ]
          : [
              'Exchange',
              'Venta (totalBid)',
              'Compra (totalAsk)',
              'Retiro ARS',
              'Estado',
              'Act.',
            ];

    for (let i = 0; i < cols.length; i++) {
      const th = el('th', i === 1 || i === 2 ? 'is-num' : undefined, cols[i]);
      th.scope = 'col';
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const enabledPlanSet = new Set(
      prefs.enabledPlans.map((p) => p.toLowerCase()),
    );
    const tbody = document.createElement('tbody');
    for (const q of quotes) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      const nameLine = el('div', 'fin-quote-name-line');
      nameLine.appendChild(createPlatformLink(q.name, q.url));
      if (market === 'usd' && q.isEstimated) {
        nameLine.appendChild(createBadge(copy.estimatedBadge, 'warning'));
      } else if (
        market === 'usd' &&
        arqManualUsdToUsds !== null &&
        q.slug.toLowerCase() === 'dolarapp'
      ) {
        nameLine.appendChild(createBadge(copy.manualRateBadge, 'accent'));
      }
      if (q.quoteTier === 'subscription') {
        nameLine.appendChild(
          createBadge(
            (isEn ? q.tierLabelEn : q.tierLabelEs) ?? copy.tierSubBadge,
            'accent',
          ),
        );
      } else if (q.quoteTier === 'promotional') {
        nameLine.appendChild(createBadge(copy.tierPromoBadge, 'warning'));
      }
      th.appendChild(nameLine);

      const formatVal = (n: number) =>
        n > 0
          ? market === 'usd'
            ? `US$ ${n.toFixed(4)}`
            : formatArs(n)
          : isEn
            ? 'No liquidity'
            : 'Sin liquidez';

      const primary = market === 'usd' ? q.totalAsk : q.totalBid;
      const counter = market === 'usd' ? q.totalBid : q.totalAsk;

      const tdPrimary = document.createElement('td');
      tdPrimary.className = 'is-num';
      tdPrimary.dataset.label = cols[1];
      tdPrimary.appendChild(document.createTextNode(formatVal(primary)));
      if (market === 'usd' && q.totalAsk > 0) {
        if (q.isEstimated) {
          tdPrimary.appendChild(
            el(
              'div',
              'fin-table-cost-sub',
              `1 USD ≈ ${(1 / q.totalAsk).toFixed(4).replace('.', ',')} USDs`,
            ),
          );
        } else if (
          arqManualUsdToUsds !== null &&
          q.slug.toLowerCase() === 'dolarapp'
        ) {
          tdPrimary.appendChild(
            el(
              'div',
              'fin-table-cost-sub',
              `1 USD = ${arqManualUsdToUsds.toFixed(4).replace('.', ',')} USDs`,
            ),
          );
        }
      }

      const tdCounter = el('td', 'is-num', formatVal(counter));
      tdCounter.dataset.label = cols[2];

      const methodText =
        market === 'usd'
          ? q.usdDepositMethod === 'cbu_ar'
            ? isEn
              ? 'Local CBU'
              : 'CBU / Local'
            : q.usdDepositMethod === 'p2p'
              ? 'P2P'
              : isEn
                ? 'International'
                : 'Internacional'
          : q.arsWithdrawMethod === 'cvu_cbu'
            ? 'CVU / CBU'
            : q.arsWithdrawMethod === 'p2p'
              ? 'P2P'
              : isEn
                ? 'International'
                : 'Internacional';
      const tdMethod = el('td', undefined, methodText);
      tdMethod.dataset.label = cols[3];

      const tdStatus = document.createElement('td');
      tdStatus.dataset.label = cols[4];
      const statusStack = el('div', 'fin-status-stack');
      if (!q.hasLiquidity) {
        statusStack.appendChild(
          createBadge(isEn ? 'No liquidity' : 'Sin liquidez', 'negative'),
        );
      } else if (q.isStale) {
        statusStack.appendChild(
          createBadge(isEn ? 'Stale' : 'Desactualizada', 'warning'),
        );
      } else if (q.isAging) {
        statusStack.appendChild(
          createBadge(isEn ? 'Aging' : 'Envejeciendo', 'warning'),
        );
      } else {
        statusStack.appendChild(
          createBadge(isEn ? 'Fresh' : 'Vigente', 'positive'),
        );
      }
      const planMissing =
        q.quoteTier === 'subscription' &&
        Boolean(q.requiredPlanId) &&
        !enabledPlanSet.has((q.requiredPlanId ?? '').toLowerCase());
      if (planMissing) {
        statusStack.appendChild(
          createBadge(copy.tierPlanRequiredBadge, 'warning'),
        );
      }
      tdStatus.appendChild(statusStack);

      const tdAge = el('td', undefined, formatRelativeAge(q.ageSeconds));
      tdAge.dataset.label = cols[5];

      tr.append(th, tdPrimary, tdCounter, tdMethod, tdStatus, tdAge);
      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    wrapper.appendChild(table);
    container.appendChild(wrapper);
  }

  function renderMarketTables() {
    if (!snapshot) return;
    renderOfficialUsdTable(
      sortOfficialUsdQuotes(snapshot.officialUsd, false, prefs.enabledPlans),
    );
    renderCryptoTable(
      tableUsdtUsdEl!,
      sortCryptoQuotes(snapshot.usdtUsd, 'usd', false, prefs.enabledPlans),
      'usd',
      'USDT',
    );
    renderCryptoTable(
      tableUsdtArsEl!,
      sortCryptoQuotes(snapshot.usdtArs, 'ars', false, prefs.enabledPlans),
      'ars',
      'USDT',
    );
    if (tableUsdcUsdEl) {
      renderCryptoTable(
        tableUsdcUsdEl,
        sortCryptoQuotes(
          getEffectiveUsdcUsd(snapshot.usdcUsd ?? []),
          'usd',
          false,
          prefs.enabledPlans,
        ),
        'usd',
        'USDC',
      );
    }
    if (tableUsdcArsEl) {
      renderCryptoTable(
        tableUsdcArsEl,
        sortCryptoQuotes(
          snapshot.usdcArs ?? [],
          'ars',
          false,
          prefs.enabledPlans,
        ),
        'ars',
        'USDC',
      );
    }
  }

  function getEffectiveUsdcUsd(baseQuotes: CryptoQuote[]): CryptoQuote[] {
    if (arqManualUsdToUsds === null) return baseQuotes;
    const rate = arqManualUsdToUsds;
    const impliedUsdPerUsdc = 1 / rate;
    const cloned = baseQuotes.map((q) => ({ ...q }));
    const idx = cloned.findIndex((q) => q.slug.toLowerCase() === 'dolarapp');
    const arqArs = snapshot?.usdcArs?.find(
      (q) => q.slug.toLowerCase() === 'dolarapp',
    );
    const base = idx >= 0 ? cloned[idx] : arqArs;
    const overrideQuote: CryptoQuote = {
      slug: 'dolarapp',
      name: base?.name ?? 'ARQ (DolarApp)',
      ask: impliedUsdPerUsdc,
      totalAsk: impliedUsdPerUsdc,
      bid: 0,
      totalBid: 0,
      time: base?.time ?? Math.floor(Date.now() / 1000),
      ageSeconds: base?.ageSeconds ?? 0,
      isStale: false,
      isAging: false,
      hasLiquidity: true,
      usdDepositMethod: 'cbu_ar',
      arsWithdrawMethod: 'cvu_cbu',
      url: base?.url ?? 'https://arqfinance.com/',
      isEstimated: false,
      estimatedRateNoteEs: null,
      estimatedRateNoteEn: null,
    };
    if (idx >= 0) {
      cloned[idx] = overrideQuote;
    } else {
      cloned.push(overrideQuote);
    }
    return cloned;
  }

  function recomputeAndRender() {
    if (!snapshot) {
      allComputedOpportunities = [];
      opportunities = [];
      allArqCbuOpportunities = [];
      arqCbuOpportunities = [];
      allDirectOpportunities = [];
      directOpportunities = [];
      allBridgeOpportunities = [];
      bridgeOpportunities = [];
      allDirectSwapOpportunities = [];
      directSwapOpportunities = [];
      unifiedOpportunities = [];
      syncArqRateBarUi();
      updateCircuitTabPills();
      renderBestOpportunity();
      renderOpportunitiesTable();
      return;
    }

    const effectiveUsdcUsd = getEffectiveUsdcUsd(snapshot.usdcUsd ?? []);

    const commonOpts = {
      capitalArs: prefs.capitalArs,
      selectedBanks:
        prefs.useMyPlatformsOnly && prefs.selectedBanks !== null
          ? prefs.selectedBanks
          : undefined,
      selectedExchanges:
        prefs.useMyPlatformsOnly && prefs.selectedExchanges !== null
          ? prefs.selectedExchanges
          : undefined,
      enabledPlans: prefs.enabledPlans,
      onlyOperableNow: true,
      includeP2p: prefs.includeP2p,
      includeIncompatible: false,
      maxResults: 80,
    };

    const computed = computeArbitrageOpportunities({
      officialUsd: snapshot.officialUsd,
      usdtUsd: snapshot.usdtUsd,
      usdtArs: snapshot.usdtArs,
      usdtFees: snapshot.usdtFees,
      usdcUsd: effectiveUsdcUsd,
      usdcArs: snapshot.usdcArs,
      usdcFees: snapshot.usdcFees,
      options: commonOpts,
    }).map((opp) => {
      const manualNet = selectedNetworkByOppId.get(opp.id);
      return manualNet
        ? applyNetworkOverrideToOpportunity(opp, manualNet)
        : opp;
    });

    computed.sort((a, b) => {
      if (a.isOperable !== b.isOperable) return a.isOperable ? -1 : 1;
      if (Math.abs(b.profitPct - a.profitPct) > 1e-9) {
        return b.profitPct - a.profitPct;
      }
      return a.additionalCostsArs - b.additionalCostsArs;
    });

    const computedDirect = computeDirectCryptoOpportunities({
      usdtArs: snapshot.usdtArs,
      usdtFees: snapshot.usdtFees,
      usdcArs: snapshot.usdcArs,
      usdcFees: snapshot.usdcFees,
      options: { ...commonOpts, maxResults: 60 },
    }).map((opp) => {
      const manualNet = selectedDirectNetworkByOppId.get(opp.id);
      return manualNet
        ? applyNetworkOverrideToDirectOpportunity(opp, manualNet)
        : opp;
    });

    computedDirect.sort((a, b) => {
      if (a.isOperable !== b.isOperable) return a.isOperable ? -1 : 1;
      if (Math.abs(b.profitPct - a.profitPct) > 1e-9) {
        return b.profitPct - a.profitPct;
      }
      return a.additionalCostsArs - b.additionalCostsArs;
    });

    const computedBridge = computeBridge4StepOpportunities({
      officialUsd: snapshot.officialUsd,
      usdtUsd: snapshot.usdtUsd,
      usdtArs: snapshot.usdtArs,
      usdtFees: snapshot.usdtFees,
      usdcUsd: effectiveUsdcUsd,
      usdcArs: snapshot.usdcArs,
      usdcFees: snapshot.usdcFees,
      stablecoinSwap: snapshot.stablecoinSwap,
      options: { ...commonOpts, maxResults: 50 },
    });

    const computedDirectSwap = computeDirectCryptoSwapOpportunities({
      usdtArs: snapshot.usdtArs,
      usdtFees: snapshot.usdtFees,
      usdcArs: snapshot.usdcArs,
      usdcFees: snapshot.usdcFees,
      stablecoinSwap: snapshot.stablecoinSwap,
      options: { ...commonOpts, maxResults: 50 },
    });

    allComputedOpportunities = computed;
    opportunities = prefs.onlyProfitable
      ? computed.filter((o) => o.netProfitArs > 0)
      : computed;

    allArqCbuOpportunities = allComputedOpportunities.filter((o) =>
      isArqCbuOpportunity(o),
    );
    arqCbuOpportunities = opportunities.filter((o) => isArqCbuOpportunity(o));

    allDirectOpportunities = computedDirect;
    directOpportunities = prefs.onlyProfitable
      ? computedDirect.filter((o) => o.netProfitArs > 0)
      : computedDirect;

    allBridgeOpportunities = computedBridge;
    bridgeOpportunities = prefs.onlyProfitable
      ? computedBridge.filter((o) => o.netProfitArs > 0)
      : computedBridge;

    allDirectSwapOpportunities = computedDirectSwap;
    directSwapOpportunities = prefs.onlyProfitable
      ? computedDirectSwap.filter((o) => o.netProfitArs > 0)
      : computedDirectSwap;

    unifiedOpportunities = buildUnifiedArbitrageRanking({
      classic: opportunities,
      direct: directOpportunities,
      bridge: bridgeOpportunities,
      directSwap: directSwapOpportunities,
      maxResults: 80,
    });

    const knownSelected =
      selectedOpportunityId !== null &&
      (allComputedOpportunities.some((o) => o.id === selectedOpportunityId) ||
        allDirectOpportunities.some((o) => o.id === selectedOpportunityId) ||
        allBridgeOpportunities.some((o) => o.id === selectedOpportunityId) ||
        allDirectSwapOpportunities.some((o) => o.id === selectedOpportunityId));
    if (!knownSelected) {
      selectedOpportunityId = null;
    }

    syncArqRateBarUi();
    updateCircuitTabPills();
    renderBestOpportunity();
    renderOpportunitiesTable();
  }

  function renderQuickCalc(focusInvalid = false) {
    if (
      !calcResultEl ||
      !calcCapitalInput ||
      !calcUsdArsInput ||
      !calcStableUsdInput ||
      !calcStableArsInput ||
      !calcFeeInput
    ) {
      return;
    }

    const capitalArs = parseArgentineNumber(calcCapitalInput.value);
    const usdArs = parseArgentineNumber(calcUsdArsInput.value);
    const stableUsd = parseDecimalInput(calcStableUsdInput.value, {
      singleSepAsDecimal: true,
    });
    const stableArs = parseArgentineNumber(calcStableArsInput.value);
    const sellFeeRaw = calcSellFeePctInput?.value.trim() ?? '';
    const sellFeePct =
      sellFeeRaw === ''
        ? 0
        : parseDecimalInput(sellFeeRaw, {
            allowZero: true,
            singleSepAsDecimal: true,
          });
    const feeRaw = calcFeeInput.value.trim();
    const fee =
      feeRaw === ''
        ? 0
        : parseDecimalInput(feeRaw, {
            allowZero: true,
            singleSepAsDecimal: true,
          });

    if (
      capitalArs === null ||
      usdArs === null ||
      stableUsd === null ||
      stableArs === null ||
      sellFeePct === null ||
      sellFeePct >= 100 ||
      fee === null
    ) {
      const hint = el('p', 'fin-calc-empty', copy.quickCalcHint);
      calcResultEl.replaceChildren(hint);
      if (focusInvalid) {
        if (capitalArs === null) calcCapitalInput.focus();
        else if (usdArs === null) calcUsdArsInput.focus();
        else if (stableUsd === null) calcStableUsdInput.focus();
        else if (stableArs === null) calcStableArsInput.focus();
        else if (
          (sellFeePct === null || sellFeePct >= 100) &&
          calcSellFeePctInput
        ) {
          calcSellFeePctInput.focus();
        } else calcFeeInput.focus();
      }
      return;
    }

    const usdAcquired = capitalArs / usdArs;
    const stableGross =
      calcMode === 'usd_to_usds'
        ? usdAcquired * stableUsd
        : usdAcquired / stableUsd;
    const stableNet = Math.max(0, stableGross - fee);
    const grossFinalArs = stableNet * stableArs;
    const sellFeeArs = grossFinalArs * (sellFeePct / 100);
    const finalArs = grossFinalArs - sellFeeArs;
    const netProfitArs = finalArs - capitalArs;
    const profitPct = capitalArs > 0 ? (netProfitArs / capitalArs) * 100 : 0;
    const feeArs = fee * stableArs;
    const effectiveSellFactor = 1 - sellFeePct / 100;
    const breakevenArs =
      stableNet > 0 && effectiveSellFactor > 0
        ? capitalArs / (stableNet * effectiveSellFactor)
        : null;

    const costParts: string[] = [];
    if (fee > 0) {
      costParts.push(`${isEn ? 'Net' : 'Red'}: ${formatArs(feeArs)}`);
    }
    if (sellFeePct > 0) {
      costParts.push(
        `${isEn ? 'Sell fee' : 'Com. venta'}: ${formatArs(sellFeeArs)}`,
      );
    }

    const kpis = el('div', 'fin-kpis');

    const kpiProfit = el('div', 'fin-kpi fin-kpi--hero');
    kpiProfit.dataset.tone =
      netProfitArs > 0 ? 'positive' : netProfitArs < 0 ? 'negative' : 'neutral';
    kpiProfit.append(
      el('span', 'fin-kpi-label', isEn ? 'Net profit' : 'Ganancia neta'),
      el('strong', 'fin-kpi-value', formatSignedArs(netProfitArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Return' : 'Rentabilidad'}: ${formatPct(profitPct)}`,
      ),
    );

    const kpiFinal = el('div', 'fin-kpi');
    kpiFinal.append(
      el('span', 'fin-kpi-label', isEn ? 'Final capital' : 'Capital final'),
      el('strong', 'fin-kpi-value', formatArs(finalArs)),
      el(
        'span',
        'fin-kpi-sub',
        `${isEn ? 'Initial' : 'Inicial'}: ${formatArs(capitalArs)}`,
      ),
    );

    const kpiStable = el('div', 'fin-kpi');
    kpiStable.append(
      el(
        'span',
        'fin-kpi-label',
        calcMode === 'usd_to_usds'
          ? copy.quickCalcUsdsNetLabel
          : copy.quickCalcStableNetLabel,
      ),
      el(
        'strong',
        'fin-kpi-value',
        formatUsd(stableNet, 2).replace('US$ ', ''),
      ),
      el(
        'span',
        'fin-kpi-sub',
        calcMode === 'usd_to_usds'
          ? `USD: ${formatUsd(usdAcquired, 2)} · 1 USDs = ${formatUsd(1 / stableUsd, 4)}`
          : `USD: ${formatUsd(usdAcquired, 2)}`,
      ),
    );

    const kpiBreakeven = el('div', 'fin-kpi');
    kpiBreakeven.append(
      el(
        'span',
        'fin-kpi-label',
        calcMode === 'usd_to_usds'
          ? copy.quickCalcBreakevenUsdsLabel
          : copy.quickCalcBreakevenLabel,
      ),
      el(
        'strong',
        'fin-kpi-value',
        breakevenArs !== null ? formatArs(breakevenArs) : '—',
      ),
      el(
        'span',
        'fin-kpi-sub',
        costParts.length > 0
          ? costParts.join(' · ')
          : copy.quickCalcNoExtraCosts,
      ),
    );

    kpis.append(kpiProfit, kpiFinal, kpiStable, kpiBreakeven);
    calcResultEl.replaceChildren(kpis);
  }

  async function fetchSnapshot(forceRefresh = false) {
    if (activeFetchController) {
      activeFetchController.abort();
    }
    const controller = new AbortController();
    activeFetchController = controller;

    isLoading = true;
    refreshBtn!.disabled = true;
    setStatus(
      'loading',
      forceRefresh ? copy.statusUpdating : copy.statusConsulting,
    );

    try {
      const params = new URLSearchParams({
        capital: String(Math.round(prefs.capitalArs)),
      });
      if (forceRefresh) {
        params.set('refresh', '1');
      }

      const response = await fetch(
        `/api/finanzas/snapshot?${params.toString()}`,
        {
          method: 'GET',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        },
      );

      if (response.status === 401) {
        window.location.assign(
          sessionRequiredPath(locale, new URL(window.location.href)),
        );
        return;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as MarketSnapshot;
      snapshot = data;
      lastFetchCompletedAt = Date.now();
      nextRefreshAtMs = lastFetchCompletedAt + AUTO_REFRESH_SECONDS * 1000;
      countdownEl!.textContent = `${copy.nextRefreshPrefix} ${AUTO_REFRESH_SECONDS} s`;
      updatedAtEl!.textContent = `${copy.updatedPrefix} ${formatBuenosAiresDateTime(data.fetchedAt)}`;

      const hasFailures = Object.values(data.sources).some((s) => !s.ok);
      const hasFallback = Object.values(data.sources).some(
        (s) => s.status === 'stale-fallback',
      );
      if (hasFailures || hasFallback) {
        setStatus('warning', copy.statusPartial);
      } else {
        setStatus(
          'live',
          data.cached ? copy.statusLiveCached : copy.statusLive,
        );
      }

      renderAlerts(data);
      buildPlatformSelectors(data);
      renderMarketTables();
      recomputeAndRender();
      entitiesController.setMarketSnapshot(data, prefs.capitalArs);
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return;
      if (activeFetchController === controller) {
        isLoading = false;
      }
      const message = error instanceof Error ? error.message : 'Network error';
      setStatus('error', copy.statusError);
      renderAlerts(
        snapshot,
        isEn
          ? `Could not refresh market quotes (${message}).`
          : `No se pudieron actualizar las cotizaciones (${message}).`,
      );
      if (!snapshot) {
        renderBestOpportunity();
        renderOpportunitiesTable();
      }
    } finally {
      if (activeFetchController === controller) {
        isLoading = false;
        refreshBtn!.disabled = false;
      }
    }
  }

  function applyCapitalChange(newCapital: number, triggerServerCheck: boolean) {
    const clamped = Math.min(500_000_000, Math.max(1000, newCapital));
    prefs.capitalArs = clamped;
    savePreferences(prefs);
    syncPresetButtons();
    recomputeAndRender();
    if (snapshot) {
      entitiesController.setMarketSnapshot(snapshot, clamped);
    }

    if (triggerServerCheck) {
      if (capitalDebounceTimer !== null) {
        window.clearTimeout(capitalDebounceTimer);
      }
      capitalDebounceTimer = window.setTimeout(() => {
        void fetchSnapshot(false);
      }, 600);
    }
  }

  capitalInput.addEventListener('input', () => {
    const parsed = parseArgentineNumber(capitalInput.value);
    if (parsed !== null) {
      applyCapitalChange(parsed, true);
    }
  });

  capitalInput.addEventListener('blur', () => {
    const parsed = parseArgentineNumber(capitalInput.value);
    const finalValue = parsed ?? prefs.capitalArs;
    capitalInput.value = new Intl.NumberFormat('es-AR', {
      maximumFractionDigits: 2,
    }).format(finalValue);
  });

  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      const value = Number(btn.dataset.capitalPreset);
      if (!Number.isFinite(value) || value < 1000) return;
      capitalInput.value = new Intl.NumberFormat('es-AR', {
        maximumFractionDigits: 2,
      }).format(value);
      applyCapitalChange(value, true);
    });
  }

  const syncFilterCheckbox = (
    input: HTMLInputElement,
    key: 'includeP2p' | 'onlyProfitable',
  ) => {
    input.addEventListener('change', () => {
      prefs[key] = input.checked;
      savePreferences(prefs);
      recomputeAndRender();
    });
  };
  syncFilterCheckbox(filterP2p, 'includeP2p');
  syncFilterCheckbox(filterProfitable, 'onlyProfitable');

  filterSubscriptions.addEventListener('change', () => {
    prefs.enabledPlans = filterSubscriptions.checked
      ? getAllDiscoveredPlanIds(snapshot)
      : [];
    savePreferences(prefs);
    if (plansListEl) {
      const enabledSet = new Set(prefs.enabledPlans);
      for (const cb of plansListEl.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]',
      )) {
        cb.checked = enabledSet.has(cb.value);
      }
    }
    alertsController.syncCurrentPlatforms({
      selectedBanks: prefs.selectedBanks,
      selectedExchanges: prefs.selectedExchanges,
      enabledPlans: prefs.enabledPlans,
    });
    renderMarketTables();
    recomputeAndRender();
  });

  filterMyPlatforms.addEventListener('change', () => {
    prefs.useMyPlatformsOnly = filterMyPlatforms.checked;
    savePreferences(prefs);
    if (lastPlatformCounts) {
      updatePlatformsSummary(
        lastPlatformCounts.totalBanks,
        lastPlatformCounts.totalExchanges,
        lastPlatformCounts.selectedBanksCount,
        lastPlatformCounts.selectedExchangesCount,
      );
    }
    recomputeAndRender();
  });

  selectAllBtn?.addEventListener('click', () => {
    prefs.selectedBanks = null;
    prefs.selectedExchanges = null;
    prefs.useMyPlatformsOnly = true;
    syncQuickFiltersUi();
    savePreferences(prefs);
    if (snapshot) buildPlatformSelectors(snapshot);
    entitiesController.syncSelectedPlatforms(null, null);
    alertsController.syncCurrentPlatforms({
      selectedBanks: null,
      selectedExchanges: null,
      enabledPlans: prefs.enabledPlans,
    });
    recomputeAndRender();
  });

  selectArBtn?.addEventListener('click', () => {
    if (!snapshot) return;
    prefs.selectedBanks = null;
    const localExchanges = Array.from(
      new Set(
        [
          ...snapshot.usdtUsd,
          ...snapshot.usdtArs,
          ...(snapshot.usdcUsd ?? []),
          ...(snapshot.usdcArs ?? []),
        ]
          .filter(
            (q) =>
              q.usdDepositMethod === 'cbu_ar' ||
              q.arsWithdrawMethod === 'cvu_cbu',
          )
          .map((q) => q.slug),
      ),
    );
    prefs.selectedExchanges = localExchanges;
    prefs.useMyPlatformsOnly = true;
    syncQuickFiltersUi();
    savePreferences(prefs);
    buildPlatformSelectors(snapshot);
    entitiesController.syncSelectedPlatforms(null, localExchanges);
    alertsController.syncCurrentPlatforms({
      selectedBanks: null,
      selectedExchanges: localExchanges,
      enabledPlans: prefs.enabledPlans,
    });
    recomputeAndRender();
  });

  selectNoneBtn?.addEventListener('click', () => {
    prefs.selectedBanks = [];
    prefs.selectedExchanges = [];
    prefs.useMyPlatformsOnly = true;
    syncQuickFiltersUi();
    savePreferences(prefs);
    if (snapshot) buildPlatformSelectors(snapshot);
    entitiesController.syncSelectedPlatforms([], []);
    alertsController.syncCurrentPlatforms({
      selectedBanks: [],
      selectedExchanges: [],
      enabledPlans: prefs.enabledPlans,
    });
    recomputeAndRender();
  });

  backToBestBtn?.addEventListener('click', () => {
    selectedOpportunityId = null;
    renderBestOpportunity();
    renderOpportunitiesTable();
  });

  circuitTabs.forEach((tab, index) => {
    const mode = tab.dataset.circuitTab as ArbitrageCircuitMode | undefined;
    tab.tabIndex = mode === activeCircuit ? 0 : -1;
    tab.addEventListener('click', () => {
      if (mode) setActiveCircuit(mode, false);
    });
    tab.addEventListener('keydown', (event) => {
      let nextIndex = -1;
      if (event.key === 'ArrowRight') {
        nextIndex = (index + 1) % circuitTabs.length;
      } else if (event.key === 'ArrowLeft') {
        nextIndex = (index - 1 + circuitTabs.length) % circuitTabs.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = circuitTabs.length - 1;
      }
      if (nextIndex >= 0) {
        event.preventDefault();
        const nextMode = circuitTabs[nextIndex]?.dataset.circuitTab as
          ArbitrageCircuitMode | undefined;
        if (nextMode) setActiveCircuit(nextMode, true);
      }
    });
  });

  function setCalcMode(mode: 'stable_usd' | 'usd_to_usds') {
    calcMode = mode;
    for (const button of calcModeButtons) {
      button.setAttribute(
        'aria-pressed',
        button.dataset.calcMode === mode ? 'true' : 'false',
      );
    }
    if (mode === 'usd_to_usds') {
      if (calcStableUsdLabel) {
        calcStableUsdLabel.textContent = copy.quickCalcUsdToUsdsLabel;
      }
      if (calcStableUsdPrefix) {
        calcStableUsdPrefix.textContent = 'USDs';
      }
      if (calcStableUsdInput) {
        calcStableUsdInput.placeholder = '0,9456';
      }
      if (calcStableArsLabel) {
        calcStableArsLabel.textContent = copy.quickCalcUsdsArsLabel;
      }
      if (calcStableArsInput) {
        calcStableArsInput.placeholder = '1750,68';
      }
    } else {
      if (calcStableUsdLabel) {
        calcStableUsdLabel.textContent = copy.quickCalcStableUsdLabel;
      }
      if (calcStableUsdPrefix) {
        calcStableUsdPrefix.textContent = 'US$';
      }
      if (calcStableUsdInput) {
        calcStableUsdInput.placeholder = '1,062';
      }
      if (calcStableArsLabel) {
        calcStableArsLabel.textContent = copy.quickCalcStableArsLabel;
      }
      if (calcStableArsInput) {
        calcStableArsInput.placeholder = '1747,10';
      }
    }
    renderQuickCalc(false);
  }

  arqRateInput?.addEventListener('input', () => {
    const raw = arqRateInput.value.trim();
    if (!raw) {
      arqManualUsdToUsds = null;
    } else {
      const parsed = parseDecimalInput(raw, { singleSepAsDecimal: true });
      arqManualUsdToUsds =
        parsed !== null && parsed >= 0.5 && parsed <= 1.5 ? parsed : null;
    }
    syncArqRateBarUi();
    renderMarketTables();
    recomputeAndRender();
  });

  arqRateResetBtn?.addEventListener('click', () => {
    arqManualUsdToUsds = null;
    if (arqRateInput) arqRateInput.value = '';
    syncArqRateBarUi();
    renderMarketTables();
    recomputeAndRender();
  });

  for (const button of calcModeButtons) {
    button.addEventListener('click', () => {
      const mode = button.dataset.calcMode;
      if (mode === 'stable_usd' || mode === 'usd_to_usds') {
        setCalcMode(mode);
      }
    });
  }

  for (const input of [
    calcCapitalInput,
    calcUsdArsInput,
    calcStableUsdInput,
    calcStableArsInput,
    calcSellFeePctInput,
    calcFeeInput,
  ]) {
    input?.addEventListener('input', () => renderQuickCalc(false));
  }

  calcForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    renderQuickCalc(true);
  });

  for (const tab of marketTabs) {
    tab.addEventListener('click', () => {
      const target = tab.dataset.marketTab;
      for (const item of marketTabs) {
        item.setAttribute(
          'aria-selected',
          item.dataset.marketTab === target ? 'true' : 'false',
        );
      }
      for (const panel of marketPanels) {
        if (target === 'all' || panel.dataset.marketPanel === target) {
          panel.removeAttribute('hidden');
        } else {
          panel.setAttribute('hidden', '');
        }
      }
    });
  }

  refreshBtn.addEventListener('click', () => {
    if (activeSection === 'entidades') {
      void entitiesController.refresh();
    } else if (activeSection === 'historico') {
      void historyController.refresh();
    } else {
      void fetchSnapshot(true);
    }
  });

  logoutBtn.addEventListener('click', async () => {
    logoutBtn.disabled = true;
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
      });
    } finally {
      window.location.assign(loginPath(locale));
    }
  });

  const intervalId = window.setInterval(() => {
    if (document.hidden || isLoading) return;
    const remaining = Math.max(
      0,
      Math.ceil((nextRefreshAtMs - Date.now()) / 1000),
    );
    countdownEl.textContent = `${copy.nextRefreshPrefix} ${remaining} s`;
    if (remaining === 0) {
      nextRefreshAtMs = Date.now() + AUTO_REFRESH_SECONDS * 1000;
      void fetchSnapshot(false);
    }
  }, 1000);

  document.addEventListener('visibilitychange', () => {
    if (
      !document.hidden &&
      !isLoading &&
      lastFetchCompletedAt > 0 &&
      Date.now() - lastFetchCompletedAt >= AUTO_REFRESH_SECONDS * 1000
    ) {
      void fetchSnapshot(false);
    }
  });

  window.addEventListener('pagehide', () => {
    window.clearInterval(intervalId);
  });

  void fetchSnapshot(false);
}
