import { sessionRequiredPath, type Locale } from '../lib/routes';
import {
  buildArcaReporting,
  filterEntities,
  resolvePrimaryRowLimits,
} from '../lib/finanzas/entities-catalog';
import {
  formatArs,
  formatBuenosAiresDateTime,
  formatPct,
  formatUsd,
  formatUsdt,
} from '../lib/finanzas/format';
import { computeHotEntitiesRanking } from '../lib/finanzas/hot-ranking';
import { getFinanzasCopy } from '../lib/finanzas/i18n';
import { sanitizeExternalUrl } from '../lib/finanzas/platforms';
import type {
  EntitiesCatalogSnapshot,
  EntityKind,
  EntityOperationType,
  EntityRecord,
  HotEntityCategoryFilter,
  HotEntityRankItem,
  LimitField,
  MarketSnapshot,
} from '../lib/finanzas/types';

export interface EntitiesController {
  ensureLoaded: () => Promise<void>;
  refresh: () => Promise<void>;
  syncSelectedPlatforms: (
    selectedBanks: string[] | null,
    selectedExchanges: string[] | null,
  ) => void;
  setMarketSnapshot: (
    snapshot: MarketSnapshot | null,
    capitalArs: number,
  ) => void;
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

function createEntityMonogramEl(name: string): HTMLElement {
  const mono = el(
    'span',
    'fin-entity-monogram fin-entity-monogram--sm',
    name.slice(0, 2).toUpperCase(),
  );
  mono.setAttribute('aria-hidden', 'true');
  return mono;
}

function createEntityLogoEl(name: string, logoUrl: string | null): HTMLElement {
  if (!logoUrl) {
    return createEntityMonogramEl(name);
  }
  const img = document.createElement('img');
  img.className = 'fin-entity-logo fin-entity-logo--sm';
  img.src = logoUrl;
  img.alt = '';
  img.width = 28;
  img.height = 28;
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener(
    'error',
    () => {
      img.replaceWith(createEntityMonogramEl(name));
    },
    { once: true },
  );
  return img;
}

function kindLabel(kind: EntityKind, locale: Locale): string {
  const copy = getFinanzasCopy(locale);
  switch (kind) {
    case 'bank':
      return copy.entitiesTypeBank;
    case 'wallet':
      return copy.entitiesTypeWallet;
    case 'broker':
      return copy.entitiesTypeBroker;
    case 'exchange':
      return copy.entitiesTypeExchange;
  }
}

export function createEntitiesController(options: {
  locale: Locale;
  getSelectedPlatforms: () => {
    selectedBanks: string[] | null;
    selectedExchanges: string[] | null;
  };
  onAddEntityPlatforms?: (bankSlugs: string[], exchangeSlugs: string[]) => void;
}): EntitiesController {
  const { locale, getSelectedPlatforms, onAddEntityPlatforms } = options;
  const t = getFinanzasCopy(locale);

  const hotListEl = document.getElementById('fin-hot-list');
  const hotNoticeEl = document.getElementById('fin-hot-notice');
  const hotCategoryBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-hot-category]'),
  );
  const hotP2pBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-hot-p2p]'),
  );
  const hotLimitBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-hot-limit]'),
  );

  const searchInput = document.getElementById(
    'fin-ent-search',
  ) as HTMLInputElement | null;
  const typeSelect = document.getElementById(
    'fin-ent-type',
  ) as HTMLSelectElement | null;
  const currencySelect = document.getElementById(
    'fin-ent-currency',
  ) as HTMLSelectElement | null;
  const opSelect = document.getElementById(
    'fin-ent-op',
  ) as HTMLSelectElement | null;
  const onlyMineCheckbox = document.getElementById(
    'fin-ent-only-mine',
  ) as HTMLInputElement | null;
  const refreshBtn = document.getElementById(
    'fin-entities-refresh',
  ) as HTMLButtonElement | null;
  const countEl = document.getElementById('fin-entities-count');
  const alertsEl = document.getElementById('fin-entities-alerts');
  const gridEl = document.getElementById('fin-entities-grid');
  const moreWrapEl = document.getElementById('fin-entities-more-wrap');
  const showingEl = document.getElementById('fin-entities-showing');
  const loadMoreBtn = document.getElementById(
    'fin-entities-load-more',
  ) as HTMLButtonElement | null;
  const showLessBtn = document.getElementById(
    'fin-entities-show-less',
  ) as HTMLButtonElement | null;
  const entitiesTitleEl = document.getElementById('fin-entities-title');
  const uvaBadge = document.getElementById('fin-uva-badge');
  const regListEl = document.getElementById('fin-regulations-list');

  const ENTITIES_PAGE_SIZE = 10;

  let catalog: EntitiesCatalogSnapshot | null = null;
  let marketSnapshot: MarketSnapshot | null = null;
  let marketCapitalArs = 1_000_000;
  let hotCategory: HotEntityCategoryFilter = 'all';
  let hotIncludeP2p = false;
  let hotLimit: 10 | 15 = 10;
  let visibleLimit = ENTITIES_PAGE_SIZE;
  let isLoading = false;

  const inspectCatalogEntity = (entityName: string) => {
    if (typeSelect) typeSelect.value = 'all';
    if (currencySelect) currencySelect.value = 'all';
    if (opSelect) opSelect.value = 'all';
    if (onlyMineCheckbox) onlyMineCheckbox.checked = false;
    if (searchInput) searchInput.value = entityName;
    visibleLimit = ENTITIES_PAGE_SIZE;
    renderCatalog();
    const firstRow = gridEl?.querySelector<HTMLDetailsElement>(
      'details.fin-entity-row',
    );
    if (firstRow) {
      firstRow.open = true;
    }
    const targetEl = firstRow ?? entitiesTitleEl ?? gridEl;
    if (targetEl) {
      const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      targetEl.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const renderHotRow = (
    item: HotEntityRankItem,
    selectedBanks: string[] | null,
    selectedExchanges: string[] | null,
  ): HTMLElement => {
    const li = el('li', 'fin-hot-item');
    const row = el('details', 'fin-hot-row');
    row.dataset.entityId = item.entityId;
    if (item.rank <= 3) {
      row.dataset.podium = String(item.rank);
    }

    const summary = el('summary', 'fin-hot-row-summary');

    const rankBadge = el('span', 'fin-hot-rank fin-num', `#${item.rank}`);

    const main = el('span', 'fin-entity-row-main');
    main.appendChild(createEntityLogoEl(item.name, item.logoUrl));

    const nameSpan = el('span', 'fin-entity-row-name', item.name);
    const kindBadge = el('span', 'fin-badge', kindLabel(item.kind, locale));
    kindBadge.dataset.tone = 'accent';
    main.append(nameSpan, kindBadge);

    const quick = el('span', 'fin-hot-row-quick');
    if (item.bestUsdOficialAsk !== null) {
      quick.appendChild(
        el(
          'span',
          'fin-hot-quick-pill fin-num',
          `${t.hotRoleUsdBuy}: ${formatArs(item.bestUsdOficialAsk)}`,
        ),
      );
    } else if (item.bestUsdtArsBid !== null) {
      quick.appendChild(
        el(
          'span',
          'fin-hot-quick-pill fin-num',
          `USDT/ARS: ${formatArs(item.bestUsdtArsBid)}`,
        ),
      );
    } else if (item.bestUsdtUsdAsk !== null) {
      quick.appendChild(
        el(
          'span',
          'fin-hot-quick-pill fin-num',
          `USDT/USD: ${formatUsd(item.bestUsdtUsdAsk, 4)}`,
        ),
      );
    }

    if (item.bestRouteProfitPct !== null) {
      const routePill = el(
        'span',
        'fin-hot-quick-pill fin-num',
        `${t.hotBestRouteLabel}: ${formatPct(item.bestRouteProfitPct)}`,
      );
      routePill.classList.add(
        item.bestRouteProfitPct > 0 ? 'fin-profit-pos' : 'fin-profit-neg',
      );
      quick.appendChild(routePill);
    }

    const hasCustomFilter =
      selectedBanks !== null || selectedExchanges !== null;
    let missingBankSlugs: string[] = [];
    let missingExSlugs: string[] = [];
    let anyOwned = false;
    let hasMissing = false;

    if (hasCustomFilter) {
      missingBankSlugs =
        selectedBanks === null
          ? []
          : item.bankSlugs.filter((s) => !selectedBanks.includes(s));
      missingExSlugs =
        selectedExchanges === null
          ? []
          : item.exchangeSlugs.filter((s) => !selectedExchanges.includes(s));

      anyOwned =
        (item.bankSlugs.length > 0 &&
          (selectedBanks === null ||
            item.bankSlugs.some((s) => selectedBanks.includes(s)))) ||
        (item.exchangeSlugs.length > 0 &&
          (selectedExchanges === null ||
            item.exchangeSlugs.some((s) => selectedExchanges.includes(s))));

      hasMissing = missingBankSlugs.length > 0 || missingExSlugs.length > 0;

      const ownBadge = el(
        'span',
        'fin-badge',
        anyOwned && !hasMissing ? t.hotOwnedBadge : t.hotMissingBadge,
      );
      ownBadge.dataset.tone = anyOwned && !hasMissing ? 'positive' : 'warning';
      quick.appendChild(ownBadge);
    }

    const scoreWrap = el('span', 'fin-hot-score-wrap');
    const scoreValue = el(
      'span',
      'fin-hot-score-val fin-num',
      `${item.heatScore}/100`,
    );
    const bar = el('span', 'fin-heat-bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = el('span', 'fin-heat-fill');
    fill.style.width = `${item.heatScore}%`;
    bar.appendChild(fill);
    scoreWrap.append(scoreValue, bar);

    summary.append(rankBadge, main, quick, scoreWrap);

    const body = el('div', 'fin-hot-row-body');
    const tags = el('div', 'fin-entity-badges');

    if (item.roles.includes('usd_buy')) {
      const b = el('span', 'fin-badge', t.hotRoleUsdBuy);
      b.dataset.tone = 'accent';
      tags.appendChild(b);
    }
    if (item.roles.includes('usdt_buy') && item.roles.includes('usdt_sell')) {
      const b = el('span', 'fin-badge', t.hotRoleFullCircuit);
      b.dataset.tone = 'positive';
      tags.appendChild(b);
    } else {
      if (item.roles.includes('usdt_buy')) {
        tags.appendChild(el('span', 'fin-badge', t.hotRoleUsdtBuy));
      }
      if (item.roles.includes('usdt_sell')) {
        tags.appendChild(el('span', 'fin-badge', t.hotRoleUsdtSell));
      }
    }

    const railBadge = el(
      'span',
      'fin-badge',
      item.hasLocalFiatRail
        ? t.hotRailLocal
        : item.isP2pOnly
          ? t.hotRailP2p
          : t.hotRailIntl,
    );
    if (item.hasLocalFiatRail) railBadge.dataset.tone = 'positive';
    else if (item.isP2pOnly) railBadge.dataset.tone = 'warning';
    tags.appendChild(railBadge);

    if (item.is24x7) {
      const hoursBadge = el('span', 'fin-badge', '24/7');
      hoursBadge.dataset.tone = 'positive';
      tags.appendChild(hoursBadge);
    }
    if (item.hasStaleOnly) {
      const staleBadge = el('span', 'fin-badge', t.hotStaleBadge);
      staleBadge.dataset.tone = 'warning';
      tags.appendChild(staleBadge);
    }

    const metrics = el('dl', 'fin-hot-metrics');
    const addMetric = (
      label: string,
      value: string,
      tone?: 'positive' | 'negative',
    ) => {
      const box = el('div', 'fin-hot-metric');
      box.appendChild(el('dt', undefined, label));
      const dd = el('dd', 'fin-num', value);
      if (tone === 'positive') dd.classList.add('fin-profit-pos');
      if (tone === 'negative') dd.classList.add('fin-profit-neg');
      box.appendChild(dd);
      metrics.appendChild(box);
    };

    if (item.bestUsdOficialAsk !== null) {
      addMetric(t.hotPriceUsdLabel, formatArs(item.bestUsdOficialAsk));
    }
    if (item.bestUsdtUsdAsk !== null) {
      addMetric(t.hotPriceUsdtUsdLabel, formatUsd(item.bestUsdtUsdAsk, 4));
    }
    if (item.bestUsdtArsBid !== null) {
      addMetric(t.hotPriceUsdtArsLabel, formatArs(item.bestUsdtArsBid));
    }
    if (item.minWithdrawFeeUsdt !== null) {
      addMetric(t.hotFeeLabel, formatUsdt(item.minWithdrawFeeUsdt, 2));
    }
    if (item.bestRouteProfitPct !== null) {
      addMetric(
        t.hotBestRouteLabel,
        formatPct(item.bestRouteProfitPct),
        item.bestRouteProfitPct > 0 ? 'positive' : 'negative',
      );
    }

    const routesText =
      item.topRoutesCount === 1
        ? `1 ${t.hotInTopRoutesSingular}`
        : `${item.topRoutesCount} ${t.hotInTopRoutesPlural}`;
    addMetric('Top 25', routesText);

    const footer = el('footer', 'fin-hot-footer');
    const statusGroup = el('div', 'fin-hot-footer-status');

    const safeUrl = sanitizeExternalUrl(item.officialUrl);
    if (safeUrl) {
      const link = el(
        'a',
        'fin-ext-link fin-entity-site-link',
        `${t.entitiesFieldWebsite}: ${item.name} ↗`,
      );
      link.href = safeUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      statusGroup.appendChild(link);
    }

    if (hasCustomFilter && hasMissing && onAddEntityPlatforms) {
      const addBtn = el('button', 'fin-btn fin-btn-sm', t.hotAddAccountBtn);
      addBtn.type = 'button';
      addBtn.addEventListener('click', () => {
        onAddEntityPlatforms(missingBankSlugs, missingExSlugs);
      });
      statusGroup.appendChild(addBtn);
    }

    const inspectBtn = el('button', 'fin-inspect-btn', t.hotInspectBtn);
    inspectBtn.type = 'button';
    inspectBtn.addEventListener('click', () => {
      inspectCatalogEntity(item.name);
    });

    footer.append(statusGroup, inspectBtn);
    body.append(tags, metrics, footer);
    row.append(summary, body);
    li.appendChild(row);
    return li;
  };

  const renderHotRanking = () => {
    if (!hotListEl) return;

    if (!marketSnapshot) {
      if (hotNoticeEl) {
        hotNoticeEl.setAttribute('hidden', '');
        hotNoticeEl.replaceChildren();
      }
      const li = el('li', 'fin-hot-skeleton-item');
      const box = el('div', 'fin-empty', t.hotLoading);
      li.appendChild(box);
      hotListEl.replaceChildren(li);
      return;
    }

    const result = computeHotEntitiesRanking({
      snapshot: marketSnapshot,
      entities: catalog?.entities ?? [],
      capitalArs: marketCapitalArs,
      category: hotCategory,
      limit: hotLimit,
      includeP2p: hotIncludeP2p,
    });

    if (hotNoticeEl) {
      hotNoticeEl.replaceChildren();
      if (result.usedOffHoursFallback) {
        hotNoticeEl.removeAttribute('hidden');
        const box = el('div', 'fin-alert', t.hotOffHoursNotice);
        box.dataset.tone = 'info';
        hotNoticeEl.appendChild(box);
      } else {
        hotNoticeEl.setAttribute('hidden', '');
      }
    }

    hotListEl.replaceChildren();
    if (result.items.length === 0) {
      const li = el('li', 'fin-hot-skeleton-item');
      li.appendChild(el('div', 'fin-empty', t.hotEmpty));
      hotListEl.appendChild(li);
      return;
    }

    const { selectedBanks, selectedExchanges } = getSelectedPlatforms();
    for (const item of result.items) {
      hotListEl.appendChild(
        renderHotRow(item, selectedBanks, selectedExchanges),
      );
    }
  };

  const renderCatalog = () => {
    if (!gridEl || !regListEl || !catalog) return;

    const platforms = getSelectedPlatforms();
    const visible = filterEntities(catalog.entities, {
      query: searchInput?.value ?? '',
      kind: (typeSelect?.value as EntityKind | 'all') ?? 'all',
      currency: currencySelect?.value ?? 'all',
      operation: (opSelect?.value as EntityOperationType | 'all') ?? 'all',
      onlySelectedPlatforms: onlyMineCheckbox?.checked ?? false,
      selectedBanks: platforms.selectedBanks,
      selectedExchanges: platforms.selectedExchanges,
    });

    if (countEl) {
      countEl.textContent = `${visible.length} / ${catalog.entities.length} ${t.entitiesCountSuffix}`;
    }

    if (refreshBtn) {
      refreshBtn.title = `${t.entitiesFieldUpdated}: ${formatBuenosAiresDateTime(catalog.fetchedAt)}`;
    }

    if (uvaBadge) {
      uvaBadge.textContent = catalog.uvaValue
        ? `${t.normativeUvaLabel} ${formatArs(catalog.uvaValue)} (${catalog.uvaDate ?? ''})`
        : `${t.normativeUvaLabel} —`;
    }

    gridEl.replaceChildren();
    if (visible.length === 0) {
      const empty = el('div', 'fin-empty');
      empty.textContent = t.entitiesEmpty;
      gridEl.appendChild(empty);
      if (moreWrapEl) moreWrapEl.hidden = true;
    } else {
      const slice = visible.slice(0, visibleLimit);
      for (const entity of slice) {
        gridEl.appendChild(renderEntityRow(entity, visible.length === 1));
      }
      if (moreWrapEl) {
        if (visible.length <= ENTITIES_PAGE_SIZE) {
          moreWrapEl.hidden = true;
        } else {
          moreWrapEl.hidden = false;
          if (showingEl) {
            showingEl.textContent = `${t.entitiesShowingPrefix} ${slice.length} ${t.entitiesShowingOf} ${visible.length}`;
          }
          const remaining = visible.length - slice.length;
          if (loadMoreBtn) {
            if (remaining > 0) {
              loadMoreBtn.hidden = false;
              loadMoreBtn.textContent =
                locale === 'en'
                  ? `${t.entitiesLoadMore} (${remaining} ${t.entitiesRemainingPrefix})`
                  : `${t.entitiesLoadMore} (${t.entitiesRemainingPrefix} ${remaining})`;
            } else {
              loadMoreBtn.hidden = true;
            }
          }
          if (showLessBtn) {
            showLessBtn.hidden = slice.length <= ENTITIES_PAGE_SIZE;
          }
        }
      }
    }

    regListEl.replaceChildren();
    for (const rule of catalog.regulations) {
      const card = el('article', 'fin-reg-card');
      const head = el('div', 'fin-reg-head');
      const auth = el('span', 'fin-badge', rule.authority);
      auth.dataset.tone = 'accent';

      const catBadge = el(
        'span',
        'fin-badge',
        rule.category === 'operational_limit'
          ? t.normativeOperationalBadge
          : t.normativeThresholdBadge,
      );
      catBadge.dataset.tone =
        rule.category === 'operational_limit' ? 'positive' : 'warning';

      head.append(auth, catBadge);

      const title = el(
        'h3',
        'fin-reg-title',
        locale === 'en' ? rule.titleEn : rule.titleEs,
      );
      const amount = el(
        'p',
        'fin-reg-amount fin-num',
        locale === 'en' ? rule.amountTextEn : rule.amountTextEs,
      );
      const summary = el(
        'p',
        'fin-reg-summary',
        locale === 'en' ? rule.summaryEn : rule.summaryEs,
      );
      const note = el(
        'p',
        'fin-hint',
        locale === 'en' ? rule.noteEn : rule.noteEs,
      );

      const safeSource = sanitizeExternalUrl(rule.sourceUrl);
      card.append(head, title, amount, summary, note);
      if (safeSource) {
        const link = el(
          'a',
          'fin-ext-link fin-reg-link',
          t.entitiesFieldSource,
        );
        link.href = safeSource;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        card.appendChild(link);
      }
      regListEl.appendChild(card);
    }
  };

  const renderEntityRow = (
    entity: EntityRecord,
    openByDefault = false,
  ): HTMLDetailsElement => {
    const row = el('details', 'fin-entity-row');
    row.dataset.entityId = entity.id;
    if (openByDefault) {
      row.open = true;
    }

    const summary = el('summary', 'fin-entity-row-summary');

    const mainCol = el('span', 'fin-entity-row-main');
    mainCol.appendChild(createEntityLogoEl(entity.name, entity.logoUrl));

    const nameSpan = el('span', 'fin-entity-row-name', entity.name);
    const kindBadge = el('span', 'fin-badge', kindLabel(entity.kind, locale));
    kindBadge.dataset.tone = 'accent';
    mainCol.append(nameSpan, kindBadge);

    const arca =
      entity.arcaReporting ??
      buildArcaReporting(
        entity.id,
        entity.kind,
        entity.supportedCurrencies.includes('ARS'),
      );
    const arcaMonthlyText =
      locale === 'en' ? arca.monthlyShortEn : arca.monthlyShortEs;
    const arcaDailyText =
      locale === 'en' ? arca.dailyShortEn : arca.dailyShortEs;

    const primaryLimits = resolvePrimaryRowLimits(entity, locale);
    const limitsCol = el('span', 'fin-entity-row-limits');
    const appendPrimaryPill = (label: string, text: string, tone: string) => {
      const pill = el('span', 'fin-limit-pill');
      pill.dataset.limitTone = tone;
      pill.appendChild(el('span', 'fin-limit-pill-label', label));
      pill.appendChild(el('span', 'fin-limit-pill-val fin-num', text));
      limitsCol.appendChild(pill);
    };
    appendPrimaryPill(
      t.limitShortDaily,
      primaryLimits.daily.text,
      primaryLimits.daily.tone,
    );
    appendPrimaryPill(
      t.limitShortMonthly,
      primaryLimits.monthly.text,
      primaryLimits.monthly.tone,
    );
    if (primaryLimits.annual) {
      appendPrimaryPill(
        t.limitShortAnnual,
        primaryLimits.annual.text,
        primaryLimits.annual.tone,
      );
    }

    const metaCol = el('span', 'fin-entity-row-meta');
    const hoursBadge = el(
      'span',
      'fin-badge',
      entity.is24x7 ? '24/7' : entity.hoursLabel,
    );
    hoursBadge.dataset.tone = entity.is24x7 ? 'positive' : 'neutral';
    metaCol.appendChild(hoursBadge);

    summary.append(mainCol, limitsCol, metaCol);

    const body = el('div', 'fin-entity-row-body');

    const actions = el('div', 'fin-entity-row-actions');
    const safeUrl = sanitizeExternalUrl(entity.officialUrl);
    if (safeUrl) {
      const siteLink = el(
        'a',
        'fin-ext-link fin-entity-site-link',
        `${t.entitiesFieldWebsite}: ${entity.name} ↗`,
      );
      siteLink.href = safeUrl;
      siteLink.target = '_blank';
      siteLink.rel = 'noopener noreferrer';
      actions.appendChild(siteLink);
    }
    const currenciesRow = el('div', 'fin-entity-currencies');
    for (const c of entity.supportedCurrencies) {
      currenciesRow.appendChild(el('span', 'fin-currency-tag', c));
    }
    actions.appendChild(currenciesRow);
    body.appendChild(actions);

    const arcaBox = el('div', 'fin-entity-arca-box');
    arcaBox.dataset.arcaScope = arca.scope;
    const arcaHead = el('div', 'fin-entity-arca-head');
    arcaHead.appendChild(el('p', 'fin-entity-arca-title', t.arcaBoxTitle));
    const arcaBadges = el('div', 'fin-entity-arca-badges');
    const arcaBadgeMonth = el('span', 'fin-badge fin-num', arcaMonthlyText);
    arcaBadgeMonth.dataset.tone =
      arca.scope === 'alyc_100m'
        ? 'accent'
        : arca.scope === 'offshore'
          ? 'positive'
          : 'warning';
    const arcaBadgeDay = el('span', 'fin-badge', arcaDailyText);
    arcaBadgeDay.dataset.tone = 'neutral';
    arcaBadges.append(arcaBadgeMonth, arcaBadgeDay);
    arcaHead.appendChild(arcaBadges);

    const arcaDetail = el(
      'p',
      'fin-entity-arca-detail',
      locale === 'en' ? arca.detailEn : arca.detailEs,
    );
    arcaBox.append(arcaHead, arcaDetail);
    body.appendChild(arcaBox);

    const limitsBox = el('div', 'fin-entity-limits-box');
    const limitsHeading = el(
      'p',
      'fin-entity-limits-title',
      t.entitiesLimitsHeading,
    );
    const limitsGrid = el('dl', 'fin-limits-grid fin-limits-grid--2col');
    const limitRows: Array<{
      label: string;
      field: LimitField;
      always?: boolean;
    }> = [
      { label: t.limitDaily, field: entity.limits.daily, always: true },
      { label: t.limitMonthly, field: entity.limits.monthly, always: true },
      { label: t.limitAnnual, field: entity.limits.annual },
      { label: t.limitPerOp, field: entity.limits.perOperation },
      { label: t.limitWeekly, field: entity.limits.weekly },
      { label: t.limitDeposits, field: entity.limits.deposits },
      { label: t.limitWithdrawals, field: entity.limits.withdrawals },
      { label: t.limitTransfers, field: entity.limits.transfers },
      { label: t.limitConversions, field: entity.limits.conversions },
    ];

    for (const { label, field, always } of limitRows) {
      if (!always && field.status === 'not_published') continue;
      const item = el('div', 'fin-limit-row');
      const dt = el('dt', 'fin-limit-dt');
      dt.appendChild(el('span', undefined, label));

      const dd = el(
        'dd',
        'fin-limit-dd',
        locale === 'en' ? field.valueEn : field.valueEs,
      );
      item.append(dt, dd);
      limitsGrid.appendChild(item);
    }

    limitsBox.append(limitsHeading, limitsGrid);

    const generalBox = el('div', 'fin-entity-general-box');
    generalBox.appendChild(
      el('p', 'fin-entity-section-title', t.entitiesGeneralHeading),
    );
    const metaList = el('dl', 'fin-entity-meta fin-entity-meta--compact');
    const addMeta = (label: string, valNode: string | HTMLElement) => {
      const itemRow = el('div', 'fin-entity-meta-row');
      const dt = el('dt', undefined, label);
      const dd = el('dd');
      if (typeof valNode === 'string') dd.textContent = valNode;
      else dd.appendChild(valNode);
      itemRow.append(dt, dd);
      metaList.appendChild(itemRow);
    };

    const commText =
      locale === 'en' ? entity.commissionsEn : entity.commissionsEs;
    if (entity.networkWithdrawFees) {
      const feeSummary = Object.entries(entity.networkWithdrawFees)
        .slice(0, 4)
        .map(([net, fee]) => `${net}: ${fee} USDT`)
        .join(' · ');
      const commWrap = el('span');
      commWrap.appendChild(document.createTextNode(`${commText} `));
      commWrap.appendChild(
        el('span', 'fin-entity-fees-inline fin-num', `(${feeSummary})`),
      );
      addMeta(t.entitiesFieldCommissions, commWrap);
    } else {
      addMeta(t.entitiesFieldCommissions, commText);
    }

    addMeta(
      t.entitiesFieldConditions,
      locale === 'en' ? entity.conditionsEn : entity.conditionsEs,
    );
    addMeta(
      t.entitiesFieldVerification,
      locale === 'en' ? entity.verificationEn : entity.verificationEs,
    );

    generalBox.appendChild(metaList);
    body.append(limitsBox, generalBox);
    row.append(summary, body);
    return row;
  };

  const fetchCatalog = async (forceRefresh = false) => {
    if (isLoading) return;
    isLoading = true;
    if (refreshBtn) refreshBtn.disabled = true;
    alertsEl?.replaceChildren();

    try {
      const url = forceRefresh
        ? '/api/finanzas/entities?refresh=1'
        : '/api/finanzas/entities';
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
      catalog = (await response.json()) as EntitiesCatalogSnapshot;
      renderCatalog();
      renderHotRanking();
    } catch (error) {
      if (alertsEl) {
        const box = el('div', 'fin-alert');
        box.dataset.tone = 'error';
        box.textContent = `${t.entitiesError} (${
          error instanceof Error ? error.message : 'Error'
        })`;
        alertsEl.appendChild(box);
      }
      if (!catalog && gridEl) {
        const empty = el('div', 'fin-empty');
        empty.textContent = t.entitiesError;
        gridEl.replaceChildren(empty);
      }
    } finally {
      isLoading = false;
      if (refreshBtn) refreshBtn.disabled = false;
    }
  };

  for (const btn of hotCategoryBtns) {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.hotCategory as
        HotEntityCategoryFilter | undefined;
      if (cat !== 'all' && cat !== 'banks' && cat !== 'exchanges') return;
      hotCategory = cat;
      for (const item of hotCategoryBtns) {
        item.setAttribute(
          'aria-pressed',
          item.dataset.hotCategory === cat ? 'true' : 'false',
        );
      }
      renderHotRanking();
    });
  }

  for (const btn of hotP2pBtns) {
    btn.addEventListener('click', () => {
      const nextInclude = btn.dataset.hotP2p === 'true';
      hotIncludeP2p = nextInclude;
      for (const item of hotP2pBtns) {
        item.setAttribute(
          'aria-pressed',
          (item.dataset.hotP2p === 'true') === nextInclude ? 'true' : 'false',
        );
      }
      renderHotRanking();
    });
  }

  for (const btn of hotLimitBtns) {
    btn.addEventListener('click', () => {
      const nextLimit = Number(btn.dataset.hotLimit);
      if (nextLimit !== 10 && nextLimit !== 15) return;
      hotLimit = nextLimit;
      for (const item of hotLimitBtns) {
        item.setAttribute(
          'aria-pressed',
          Number(item.dataset.hotLimit) === nextLimit ? 'true' : 'false',
        );
      }
      renderHotRanking();
    });
  }

  const resetAndRenderCatalog = () => {
    visibleLimit = ENTITIES_PAGE_SIZE;
    renderCatalog();
  };

  loadMoreBtn?.addEventListener('click', () => {
    visibleLimit += ENTITIES_PAGE_SIZE;
    renderCatalog();
    if (loadMoreBtn.hidden && showLessBtn && !showLessBtn.hidden) {
      showLessBtn.focus();
    }
  });

  showLessBtn?.addEventListener('click', () => {
    visibleLimit = ENTITIES_PAGE_SIZE;
    renderCatalog();
    if (loadMoreBtn && !loadMoreBtn.hidden) {
      loadMoreBtn.focus();
    }
  });

  searchInput?.addEventListener('input', resetAndRenderCatalog);
  typeSelect?.addEventListener('change', resetAndRenderCatalog);
  currencySelect?.addEventListener('change', resetAndRenderCatalog);
  opSelect?.addEventListener('change', resetAndRenderCatalog);
  onlyMineCheckbox?.addEventListener('change', resetAndRenderCatalog);
  refreshBtn?.addEventListener('click', () => {
    void fetchCatalog(true);
  });

  return {
    ensureLoaded: async () => {
      renderHotRanking();
      if (!catalog) await fetchCatalog(false);
      else renderCatalog();
    },
    refresh: async () => {
      await fetchCatalog(true);
    },
    syncSelectedPlatforms: () => {
      renderHotRanking();
      if (catalog && onlyMineCheckbox?.checked) {
        resetAndRenderCatalog();
      }
    },
    setMarketSnapshot: (nextSnapshot, capitalArs) => {
      marketSnapshot = nextSnapshot;
      marketCapitalArs = capitalArs;
      renderHotRanking();
    },
  };
}
