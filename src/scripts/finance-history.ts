import { sessionRequiredPath, type Locale } from '../lib/routes';
import {
  formatArs,
  formatBuenosAiresDateTime,
  formatPct,
} from '../lib/finanzas/format';
import { getFinanzasCopy } from '../lib/finanzas/i18n';
import type {
  MarketStatisticsSnapshot,
  StablecoinSymbol,
  StatsBucketPoint,
} from '../lib/finanzas/types';
import { renderMultiLineChart } from './finance-charts';

export interface HistoryController {
  ensureLoaded: () => Promise<void>;
  refresh: () => Promise<void>;
}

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

export function createHistoryController(options: {
  locale: Locale;
  initialCapitalArs?: number;
}): HistoryController {
  const { locale } = options;
  const t = getFinanzasCopy(locale);

  const coinBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-stats-coin]'),
  );
  const p2pBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-stats-p2p]'),
  );
  const priceRangeBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-price-range]'),
  );
  const refreshBtn = document.getElementById(
    'fin-history-refresh',
  ) as HTMLButtonElement | null;
  const metaEl = document.getElementById('fin-history-meta');
  const alertsEl = document.getElementById('fin-history-alerts');

  const ret24hTitleEl = document.getElementById('fin-ret-24h-title');
  const chartRet24h = document.getElementById('fin-chart-ret-24h');
  const metaRet24h = document.getElementById('fin-meta-ret-24h');
  const ret30dTitleEl = document.getElementById('fin-ret-30d-title');
  const chartRet30d = document.getElementById('fin-chart-ret-30d');
  const metaRet30d = document.getElementById('fin-meta-ret-30d');

  const chartPriceUsd = document.getElementById('fin-chart-price-usd');
  const metaPriceUsd = document.getElementById('fin-meta-price-usd');
  const priceUsdtUsdTitleEl = document.getElementById(
    'fin-price-usdtusd-title',
  );
  const chartPriceUsdtUsd = document.getElementById('fin-chart-price-usdtusd');
  const metaPriceUsdtUsd = document.getElementById('fin-meta-price-usdtusd');
  const priceUsdtArsTitleEl = document.getElementById(
    'fin-price-usdtars-title',
  );
  const chartPriceUsdtArs = document.getElementById('fin-chart-price-usdtars');
  const metaPriceUsdtArs = document.getElementById('fin-meta-price-usdtars');

  let activeCoin: StablecoinSymbol = 'USDT';
  let includeP2p = false;
  const priceRanges: Record<'usd' | 'usdtusd' | 'usdtars', '24h' | '30d'> = {
    usd: '30d',
    usdtusd: '30d',
    usdtars: '30d',
  };
  let data: MarketStatisticsSnapshot | null = null;
  let isLoading = false;

  const syncCoinButtons = () => {
    for (const btn of coinBtns) {
      const val = btn.dataset.statsCoin;
      btn.setAttribute('aria-pressed', val === activeCoin ? 'true' : 'false');
    }
  };

  const syncP2pButtons = () => {
    for (const btn of coinBtns) {
      btn.addEventListener('click', () => {
        const next = btn.dataset.statsCoin;
        if (next !== 'USDT' && next !== 'USDC') return;
        if (next === activeCoin) return;
        activeCoin = next;
        syncCoinButtons();
        renderStats();
      });
    }

    for (const btn of p2pBtns) {
      const val = btn.dataset.statsP2p === 'true';
      btn.setAttribute('aria-pressed', val === includeP2p ? 'true' : 'false');
    }
  };

  const syncPriceRangeButtons = () => {
    for (const btn of priceRangeBtns) {
      const raw = btn.dataset.priceRange ?? '';
      const [key, range] = raw.split(':') as [
        'usd' | 'usdtusd' | 'usdtars',
        '24h' | '30d',
      ];
      if (!key || !range) continue;
      btn.setAttribute(
        'aria-pressed',
        priceRanges[key] === range ? 'true' : 'false',
      );
    }
  };

  const renderSummaryPills = (
    container: HTMLElement | null,
    points: StatsBucketPoint[],
    formatVal: (v: number) => string,
  ) => {
    if (!container) return;
    container.replaceChildren();
    if (points.length === 0) return;

    const minVal = Math.min(...points.map((p) => p.min));
    const maxVal = Math.max(...points.map((p) => p.max));
    const totalCount = points.reduce((s, p) => s + (p.count || 1), 0);
    const avgVal =
      points.reduce((s, p) => s + p.avg * (p.count || 1), 0) / totalCount;

    const addPill = (label: string, val: number) => {
      const pill = el(
        'span',
        'fin-stat-pill fin-num',
        `${label}: ${formatVal(val)}`,
      );
      container.appendChild(pill);
    };
    addPill(t.statsPillMin, minVal);
    addPill(t.statsPillAvg, avgVal);
    addPill(t.statsPillMax, maxVal);
  };

  const renderBandChart = (params: {
    host: HTMLElement | null;
    metaHost: HTMLElement | null;
    points: StatsBucketPoint[];
    formatVal: (v: number) => string;
    ariaLabel: string;
    lowerIsBetter?: boolean;
  }) => {
    const {
      host,
      metaHost,
      points,
      formatVal,
      ariaLabel,
      lowerIsBetter = false,
    } = params;
    renderSummaryPills(metaHost, points, formatVal);
    if (!host) return;

    const timestamps = points.map((p) => p.epochMs);
    const maxColor = lowerIsBetter ? '#f87171' : '#4ade80';
    const minColor = lowerIsBetter ? '#4ade80' : '#f87171';

    renderMultiLineChart(host, {
      locale,
      timestamps,
      series: [
        {
          label: t.statsSeriesMax,
          color: maxColor,
          values: points.map((p) => p.max),
        },
        {
          label: t.statsSeriesAvg,
          color: '#8bb9ff',
          values: points.map((p) => p.avg),
        },
        {
          label: t.statsSeriesMin,
          color: minColor,
          values: points.map((p) => p.min),
        },
      ],
      formatValue: formatVal,
      emptyText: t.historyNoData,
      ariaLabel,
    });
  };

  const renderStats = () => {
    if (!data) return;

    const status = data.collectionStatus;
    alertsEl?.replaceChildren();
    if (metaEl) {
      const lastStr = status.lastSampleAt
        ? formatBuenosAiresDateTime(status.lastSampleAt)
        : '—';
      metaEl.textContent =
        locale === 'en'
          ? `${status.samples24hCount} samples (24h) · ${status.totalDaysCount}/${status.targetDays} days · Upd. ${lastStr}`
          : `${status.samples24hCount} muestras (24 h) · ${status.totalDaysCount}/${status.targetDays} días · Act. ${lastStr}`;
    }

    const returnsBranch =
      activeCoin === 'USDC' ? data.usdcReturns : data.returns;
    const retGroup = returnsBranch
      ? includeP2p
        ? returnsBranch.withP2p
        : returnsBranch.noP2p
      : { hourly24h: [], daily30d: [] };

    const ret24Title = `${t.statsChart1Title} (${activeCoin})`;
    const ret30Title = `${t.statsChart2Title} (${activeCoin})`;
    if (ret24hTitleEl) ret24hTitleEl.textContent = ret24Title;
    if (ret30dTitleEl) ret30dTitleEl.textContent = ret30Title;

    // 1. Rendimiento últimas 24 h (por hora)
    renderBandChart({
      host: chartRet24h,
      metaHost: metaRet24h,
      points: retGroup.hourly24h,
      formatVal: (v) => formatPct(v),
      ariaLabel: ret24Title,
    });

    // 2. Rendimiento últimos 30 días (por día)
    renderBandChart({
      host: chartRet30d,
      metaHost: metaRet30d,
      points: retGroup.daily30d,
      formatVal: (v) => formatPct(v),
      ariaLabel: ret30Title,
    });

    // 3. Dólar Oficial (compra USD)
    const usdPoints =
      priceRanges.usd === '30d'
        ? data.prices.usdOficial.daily30d
        : data.prices.usdOficial.hourly24h;
    renderBandChart({
      host: chartPriceUsd,
      metaHost: metaPriceUsd,
      points: usdPoints,
      formatVal: (v) => formatArs(v),
      ariaLabel: t.statsChart4Title,
      lowerIsBetter: true,
    });

    // 4. Compra stablecoin por USD
    const coinUsdTitle =
      activeCoin === 'USDC' ? t.statsChart5UsdcTitle : t.statsChart5Title;
    if (priceUsdtUsdTitleEl) priceUsdtUsdTitleEl.textContent = coinUsdTitle;
    const coinUsdMap =
      activeCoin === 'USDC' ? data.prices.usdcUsd : data.prices.usdtUsd;
    const usdtUsdBranch = coinUsdMap
      ? includeP2p
        ? coinUsdMap.withP2p
        : coinUsdMap.noP2p
      : { hourly24h: [], daily30d: [] };
    const usdtUsdPoints =
      priceRanges.usdtusd === '30d'
        ? usdtUsdBranch.daily30d
        : usdtUsdBranch.hourly24h;
    renderBandChart({
      host: chartPriceUsdtUsd,
      metaHost: metaPriceUsdtUsd,
      points: usdtUsdPoints,
      formatVal: (v) => `US$ ${v.toFixed(4)}`,
      ariaLabel: coinUsdTitle,
      lowerIsBetter: true,
    });

    // 5. Venta stablecoin a ARS
    const coinArsTitle =
      activeCoin === 'USDC' ? t.statsChart6UsdcTitle : t.statsChart6Title;
    if (priceUsdtArsTitleEl) priceUsdtArsTitleEl.textContent = coinArsTitle;
    const coinArsMap =
      activeCoin === 'USDC' ? data.prices.usdcArs : data.prices.usdtArs;
    const usdtArsBranch = coinArsMap
      ? includeP2p
        ? coinArsMap.withP2p
        : coinArsMap.noP2p
      : { hourly24h: [], daily30d: [] };
    const usdtArsPoints =
      priceRanges.usdtars === '30d'
        ? usdtArsBranch.daily30d
        : usdtArsBranch.hourly24h;
    renderBandChart({
      host: chartPriceUsdtArs,
      metaHost: metaPriceUsdtArs,
      points: usdtArsPoints,
      formatVal: (v) => formatArs(v),
      ariaLabel: coinArsTitle,
    });
  };

  const fetchStats = async (forceRefresh = false) => {
    if (isLoading) return;
    isLoading = true;
    if (refreshBtn) refreshBtn.disabled = true;

    try {
      const url = forceRefresh
        ? '/api/finanzas/history?refresh=1'
        : '/api/finanzas/history';
      const response = await fetch(url, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (response.status === 401) {
        window.location.assign(
          sessionRequiredPath(locale, new URL(window.location.href)),
        );
        return;
      }
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      data = (await response.json()) as MarketStatisticsSnapshot;
      renderStats();
    } catch (error) {
      if (alertsEl) {
        alertsEl.replaceChildren();
        const box = el('div', 'fin-alert');
        box.dataset.tone = 'error';
        box.textContent = `${t.historyError} (${
          error instanceof Error ? error.message : 'Error'
        })`;
        alertsEl.appendChild(box);
      }
    } finally {
      isLoading = false;
      if (refreshBtn) refreshBtn.disabled = false;
    }
  };

  for (const btn of coinBtns) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.statsCoin;
      if (next !== 'USDT' && next !== 'USDC') return;
      if (next === activeCoin) return;
      activeCoin = next;
      syncCoinButtons();
      renderStats();
    });
  }

  for (const btn of p2pBtns) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.statsP2p === 'true';
      if (next === includeP2p) return;
      includeP2p = next;
      syncCoinButtons();
      syncP2pButtons();
      renderStats();
    });
  }

  for (const btn of priceRangeBtns) {
    btn.addEventListener('click', () => {
      const raw = btn.dataset.priceRange ?? '';
      const [key, range] = raw.split(':') as [
        'usd' | 'usdtusd' | 'usdtars',
        '24h' | '30d',
      ];
      if (!key || (range !== '24h' && range !== '30d')) return;
      if (priceRanges[key] === range) return;
      priceRanges[key] = range;
      syncPriceRangeButtons();
      renderStats();
    });
  }

  refreshBtn?.addEventListener('click', () => {
    void fetchStats(true);
  });

  syncCoinButtons();
  syncP2pButtons();
  syncPriceRangeButtons();

  return {
    ensureLoaded: async () => {
      if (!data) await fetchStats(false);
      else renderStats();
    },
    refresh: async () => {
      await fetchStats(true);
    },
  };
}
