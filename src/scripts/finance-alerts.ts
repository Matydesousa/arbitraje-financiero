import {
  DEFAULT_WHATSAPP_ALERT_PREFERENCES,
  normalizeAlertPreferences,
  tierThresholdPct,
  validateAlertPreferencesInput,
} from '../lib/finanzas/alerts';
import {
  formatBuenosAiresDateTime,
  formatPct,
  parseArgentineNumber,
  parseDecimalInput,
} from '../lib/finanzas/format';
import { getFinanzasCopy } from '../lib/finanzas/i18n';
import type {
  GreenApiChatItem,
  WhatsappAlertP2pMode,
  WhatsappAlertPreferences,
  WhatsappAlertProvider,
  WhatsappAlertPublicSubscriber,
  WhatsappAlertsListResponse,
} from '../lib/finanzas/types';

export interface SelectedPlatformsSnapshot {
  selectedBanks: string[] | null;
  selectedExchanges: string[] | null;
  enabledPlans: string[];
}

export interface WhatsappAlertsController {
  refresh(): Promise<void>;
  syncCurrentPlatforms(next: SelectedPlatformsSnapshot): void;
}

const ARS_INT_FORMATTER = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 0,
});

const PCT_INPUT_FORMATTER = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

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

function formatCapitalFieldValue(capitalArs: number): string {
  return ARS_INT_FORMATTER.format(Math.round(capitalArs));
}

function formatPctFieldValue(value: number): string {
  return PCT_INPUT_FORMATTER.format(value);
}

function formatCapitalCompact(capitalArs: number): string {
  return `$ ${ARS_INT_FORMATTER.format(Math.round(capitalArs))}`;
}

export function createWhatsappAlertsController(options: {
  locale: 'es' | 'en';
  getSelectedPlatforms?: () => SelectedPlatformsSnapshot;
}): WhatsappAlertsController {
  const { locale, getSelectedPlatforms } = options;
  const copy = getFinanzasCopy(locale);

  const detailsEl = document.getElementById(
    'fin-wa-details',
  ) as HTMLDetailsElement | null;
  const summaryEl = document.getElementById('fin-wa-summary');
  const copyBtn = document.getElementById(
    'fin-wa-copy-phrase',
  ) as HTMLButtonElement | null;
  const formEl = document.getElementById(
    'fin-wa-form',
  ) as HTMLFormElement | null;
  const labelInput = document.getElementById(
    'fin-wa-label',
  ) as HTMLInputElement | null;
  const providerCallMeBotRadio = document.getElementById(
    'fin-wa-provider-callmebot',
  ) as HTMLInputElement | null;
  const providerGreenApiRadio = document.getElementById(
    'fin-wa-provider-greenapi',
  ) as HTMLInputElement | null;
  const guideCallMeBotEl = document.getElementById('fin-wa-guide-callmebot');
  const guideGreenApiEl = document.getElementById('fin-wa-guide-greenapi');
  const callMeBotFieldsEl = document.getElementById('fin-wa-callmebot-fields');
  const greenApiFieldsEl = document.getElementById('fin-wa-greenapi-fields');
  const phoneInput = document.getElementById(
    'fin-wa-phone',
  ) as HTMLInputElement | null;
  const apiKeyInput = document.getElementById(
    'fin-wa-apikey',
  ) as HTMLInputElement | null;
  const greenUrlInput = document.getElementById(
    'fin-wa-green-url',
  ) as HTMLInputElement | null;
  const greenInstanceInput = document.getElementById(
    'fin-wa-green-instance',
  ) as HTMLInputElement | null;
  const greenTokenInput = document.getElementById(
    'fin-wa-green-token',
  ) as HTMLInputElement | null;
  const greenChatInput = document.getElementById(
    'fin-wa-green-chat',
  ) as HTMLInputElement | null;
  const greenFetchGroupsBtn = document.getElementById(
    'fin-wa-green-fetch-groups',
  ) as HTMLButtonElement | null;
  const greenGroupsWrapEl = document.getElementById('fin-wa-green-groups-wrap');
  const greenGroupsSelect = document.getElementById(
    'fin-wa-green-groups-select',
  ) as HTMLSelectElement | null;
  const welcomeCheck = document.getElementById(
    'fin-wa-send-welcome',
  ) as HTMLInputElement | null;
  const submitBtn = document.getElementById(
    'fin-wa-submit',
  ) as HTMLButtonElement | null;
  const feedbackEl = document.getElementById('fin-wa-feedback');
  const listEl = document.getElementById('fin-wa-list');

  let subscribers: WhatsappAlertPublicSubscriber[] = [];
  let hasLoadedOnce = false;
  let isLoadingList = false;
  let editingSubscriberId: string | null = null;
  let currentPlatforms: SelectedPlatformsSnapshot = getSelectedPlatforms
    ? getSelectedPlatforms()
    : { selectedBanks: null, selectedExchanges: null, enabledPlans: [] };

  function setFeedback(
    text: string | null,
    tone: 'neutral' | 'positive' | 'warning' | 'negative' = 'neutral',
  ): void {
    if (!feedbackEl) return;
    if (!text) {
      feedbackEl.textContent = '';
      feedbackEl.hidden = true;
      delete feedbackEl.dataset.tone;
      return;
    }
    feedbackEl.textContent = text;
    feedbackEl.dataset.tone = tone;
    feedbackEl.hidden = false;
  }

  function clearFieldInvalid(input: HTMLElement | null): void {
    input?.removeAttribute('aria-invalid');
  }

  function markFieldInvalid(input: HTMLElement | null): void {
    if (!input) return;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }

  function describePlatformsSelection(
    selection: Pick<
      SelectedPlatformsSnapshot,
      'selectedBanks' | 'selectedExchanges'
    >,
  ): string {
    if (
      selection.selectedBanks === null &&
      selection.selectedExchanges === null
    ) {
      return copy.allEnabled;
    }
    const banksText =
      selection.selectedBanks === null
        ? copy.allEnabled
        : `${selection.selectedBanks.length} ${copy.waBanksShort}`;
    const exchText =
      selection.selectedExchanges === null
        ? copy.allEnabled
        : `${selection.selectedExchanges.length} ${copy.waExchangesShort}`;
    return `${banksText} · ${exchText}`;
  }

  function updateSummary(): void {
    if (!summaryEl) return;
    const activeCount = subscribers.filter((sub) => sub.enabled).length;
    if (activeCount === 0) {
      summaryEl.textContent = copy.waAlertsSummaryDefault;
      return;
    }
    summaryEl.textContent = `${activeCount} ${copy.waSubscribersCountSuffix} · ${copy.waAlertsSummaryDefault}`;
  }

  function formatSubscriberStatus(sub: WhatsappAlertPublicSubscriber): string {
    const prefs = normalizeAlertPreferences(sub.preferences);
    const base =
      sub.lastAlertState === 'above' && sub.lastAlertTier !== null
        ? `${copy.waStatusAbovePrefix} ${formatPct(
            tierThresholdPct(
              sub.lastAlertTier,
              prefs.baseProfitPct,
              prefs.stepProfitPct,
            ),
          )}`
        : `${copy.waStatusBelowPrefix} ${formatPct(prefs.baseProfitPct)}`;

    if (!sub.lastNotifiedAt || sub.lastNotifiedPct === null) {
      return base;
    }
    return `${base} · ${copy.waLastSentPrefix} ${formatPct(
      sub.lastNotifiedPct,
    )} (${formatBuenosAiresDateTime(sub.lastNotifiedAt)})`;
  }

  function buildRulePills(prefs: WhatsappAlertPreferences): HTMLElement {
    const row = el('div', 'fin-wa-item-rules');

    const modeBadge = el(
      'span',
      'fin-badge fin-wa-rule-pill',
      prefs.p2pMode === 'without_p2p' ? copy.waModeWithoutP2p : 'Con P2P',
    );
    modeBadge.dataset.tone =
      prefs.p2pMode === 'without_p2p' ? 'accent' : 'neutral';
    row.appendChild(modeBadge);

    row.appendChild(
      el(
        'span',
        'fin-badge fin-wa-rule-pill fin-num',
        `≥ ${formatPct(prefs.baseProfitPct)} (+${formatPct(prefs.stepProfitPct, false)})`,
      ),
    );

    row.appendChild(
      el(
        'span',
        'fin-badge fin-wa-rule-pill fin-num',
        formatCapitalCompact(prefs.capitalArs),
      ),
    );

    if (prefs.quietHoursEnabled) {
      const quietPill = el(
        'span',
        'fin-badge fin-wa-rule-pill fin-num',
        `${copy.waQuietBadgePrefix} ${prefs.quietStartArt}–${prefs.quietEndArt} ART`,
      );
      quietPill.dataset.tone = 'neutral';
      row.appendChild(quietPill);
    }

    if (prefs.useMyPlatforms) {
      const hasNarrowed =
        prefs.selectedBanks !== null || prefs.selectedExchanges !== null;
      const platLabel = hasNarrowed
        ? `${copy.waPlatformsTag} (${describePlatformsSelection(prefs)})`
        : copy.waPlatformsTag;
      const platPill = el('span', 'fin-badge fin-wa-rule-pill', platLabel);
      platPill.dataset.tone = 'accent';
      row.appendChild(platPill);
    }

    return row;
  }

  function parseAndValidatePreferences(inputs: {
    p2pMode: WhatsappAlertP2pMode;
    basePctEl: HTMLInputElement | null;
    stepPctEl: HTMLInputElement | null;
    capitalEl: HTMLInputElement | null;
    quietEnabledEl: HTMLInputElement | null;
    quietStartEl: HTMLInputElement | null;
    quietEndEl: HTMLInputElement | null;
    usePlatformsEl: HTMLInputElement | null;
    platformSnapshot: SelectedPlatformsSnapshot;
  }): WhatsappAlertPreferences | null {
    const basePct = parseDecimalInput(inputs.basePctEl?.value ?? '', {
      allowZero: false,
      singleSepAsDecimal: true,
    });
    if (basePct === null) {
      const validation = validateAlertPreferencesInput({ baseProfitPct: -1 });
      setFeedback(
        validation.ok ? copy.waLoadError : validation.error,
        'negative',
      );
      markFieldInvalid(inputs.basePctEl);
      return null;
    }

    const stepPct = parseDecimalInput(inputs.stepPctEl?.value ?? '', {
      allowZero: false,
      singleSepAsDecimal: true,
    });
    if (stepPct === null) {
      const validation = validateAlertPreferencesInput({ stepProfitPct: -1 });
      setFeedback(
        validation.ok ? copy.waLoadError : validation.error,
        'negative',
      );
      markFieldInvalid(inputs.stepPctEl);
      return null;
    }

    const capitalArs = parseArgentineNumber(inputs.capitalEl?.value ?? '');
    if (capitalArs === null) {
      const validation = validateAlertPreferencesInput({ capitalArs: 0 });
      setFeedback(
        validation.ok ? copy.waLoadError : validation.error,
        'negative',
      );
      markFieldInvalid(inputs.capitalEl);
      return null;
    }

    const quietHoursEnabled = inputs.quietEnabledEl?.checked ?? false;
    const quietStartArt = inputs.quietStartEl?.value ?? '23:00';
    const quietEndArt = inputs.quietEndEl?.value ?? '08:00';
    const useMyPlatforms = inputs.usePlatformsEl?.checked ?? false;

    const candidate = {
      p2pMode: inputs.p2pMode,
      baseProfitPct: basePct,
      stepProfitPct: stepPct,
      capitalArs,
      quietHoursEnabled,
      quietStartArt,
      quietEndArt,
      useMyPlatforms,
      selectedBanks: useMyPlatforms
        ? inputs.platformSnapshot.selectedBanks
        : null,
      selectedExchanges: useMyPlatforms
        ? inputs.platformSnapshot.selectedExchanges
        : null,
      enabledPlans: useMyPlatforms ? inputs.platformSnapshot.enabledPlans : [],
    };

    const validation = validateAlertPreferencesInput(candidate);
    if (!validation.ok) {
      setFeedback(validation.error, 'negative');
      if (validation.error.includes('umbral')) {
        markFieldInvalid(inputs.basePctEl);
      } else if (validation.error.includes('escalón')) {
        markFieldInvalid(inputs.stepPctEl);
      } else if (validation.error.includes('capital')) {
        markFieldInvalid(inputs.capitalEl);
      } else if (
        validation.error.includes('silencioso') ||
        validation.error.includes('hora')
      ) {
        markFieldInvalid(inputs.quietStartEl);
      } else if (validation.error.includes('Mis plataformas')) {
        markFieldInvalid(inputs.usePlatformsEl);
      }
      return null;
    }

    return validation.preferences;
  }

  function buildEditForm(sub: WhatsappAlertPublicSubscriber): HTMLFormElement {
    const prefs = normalizeAlertPreferences(sub.preferences);
    let draftPlatforms: SelectedPlatformsSnapshot = prefs.useMyPlatforms
      ? {
          selectedBanks: prefs.selectedBanks,
          selectedExchanges: prefs.selectedExchanges,
          enabledPlans: prefs.enabledPlans,
        }
      : { ...currentPlatforms };

    const editForm = el('form', 'fin-wa-edit-form');
    editForm.id = `fin-wa-edit-${sub.id}`;
    editForm.noValidate = true;

    const grid = el('div', 'fin-wa-edit-grid');

    const labelField = el('div', 'fin-field');
    const labelLbl = el('label', undefined, copy.waLabelInput);
    const labelInputId = `fin-wa-edit-label-${sub.id}`;
    labelLbl.htmlFor = labelInputId;
    const editLabelInput = el('input', 'fin-input');
    editLabelInput.id = labelInputId;
    editLabelInput.type = 'text';
    editLabelInput.maxLength = 40;
    editLabelInput.value = sub.label;
    editLabelInput.placeholder = copy.waLabelPlaceholder;
    labelField.append(labelLbl, editLabelInput);

    const baseField = el('div', 'fin-field');
    const baseLbl = el('label', undefined, copy.waBasePctLabel);
    const baseInputId = `fin-wa-edit-base-${sub.id}`;
    baseLbl.htmlFor = baseInputId;
    const baseWrap = el('div', 'fin-input-wrap');
    const basePrefix = el('span', 'fin-input-prefix', '%');
    basePrefix.setAttribute('aria-hidden', 'true');
    const editBaseInput = el('input', 'fin-input fin-num');
    editBaseInput.id = baseInputId;
    editBaseInput.type = 'text';
    editBaseInput.inputMode = 'decimal';
    editBaseInput.value = formatPctFieldValue(prefs.baseProfitPct);
    baseWrap.append(basePrefix, editBaseInput);
    baseField.append(baseLbl, baseWrap);

    const stepField = el('div', 'fin-field');
    const stepLbl = el('label', undefined, copy.waStepPctLabel);
    const stepInputId = `fin-wa-edit-step-${sub.id}`;
    stepLbl.htmlFor = stepInputId;
    const stepWrap = el('div', 'fin-input-wrap');
    const stepPrefix = el('span', 'fin-input-prefix', '+%');
    stepPrefix.setAttribute('aria-hidden', 'true');
    const editStepInput = el('input', 'fin-input fin-num');
    editStepInput.id = stepInputId;
    editStepInput.type = 'text';
    editStepInput.inputMode = 'decimal';
    editStepInput.value = formatPctFieldValue(prefs.stepProfitPct);
    stepWrap.append(stepPrefix, editStepInput);
    stepField.append(stepLbl, stepWrap);

    const capField = el('div', 'fin-field');
    const capLbl = el('label', undefined, copy.waCapitalLabel);
    const capInputId = `fin-wa-edit-capital-${sub.id}`;
    capLbl.htmlFor = capInputId;
    const capWrap = el('div', 'fin-input-wrap');
    const capPrefix = el('span', 'fin-input-prefix', '$');
    capPrefix.setAttribute('aria-hidden', 'true');
    const editCapInput = el('input', 'fin-input fin-num');
    editCapInput.id = capInputId;
    editCapInput.type = 'text';
    editCapInput.inputMode = 'decimal';
    editCapInput.value = formatCapitalFieldValue(prefs.capitalArs);
    capWrap.append(capPrefix, editCapInput);
    capField.append(capLbl, capWrap);

    grid.append(labelField, baseField, stepField, capField);

    const modeFieldset = el('fieldset', 'fin-wa-radio-fieldset');
    modeFieldset.appendChild(el('legend', undefined, copy.waModeLabel));
    const radioRow = el('div', 'fin-wa-radio-row');
    const radioName = `edit-p2p-${sub.id}`;

    const optWith = el('label', 'fin-wa-radio-option');
    const radioWith = document.createElement('input');
    radioWith.type = 'radio';
    radioWith.name = radioName;
    radioWith.value = 'with_p2p';
    radioWith.checked = prefs.p2pMode === 'with_p2p';
    optWith.append(radioWith, el('span', undefined, copy.waModeWithP2p));

    const optWithout = el('label', 'fin-wa-radio-option');
    const radioWithout = document.createElement('input');
    radioWithout.type = 'radio';
    radioWithout.name = radioName;
    radioWithout.value = 'without_p2p';
    radioWithout.checked = prefs.p2pMode === 'without_p2p';
    optWithout.append(
      radioWithout,
      el('span', undefined, copy.waModeWithoutP2p),
    );

    radioRow.append(optWith, optWithout);
    modeFieldset.appendChild(radioRow);

    const togglesGrid = el('div', 'fin-wa-toggles-grid');

    const quietBox = el('div', 'fin-wa-toggle-box');
    const quietLabel = el('label', 'fin-checkbox-line');
    const editQuietCheck = document.createElement('input');
    editQuietCheck.type = 'checkbox';
    editQuietCheck.checked = prefs.quietHoursEnabled;
    quietLabel.append(
      editQuietCheck,
      el('span', undefined, copy.waQuietHoursCheck),
    );

    const editQuietRange = el('div', 'fin-wa-quiet-range');
    editQuietRange.hidden = !prefs.quietHoursEnabled;
    const quietInputs = el('div', 'fin-wa-quiet-inputs');

    const startField = el('div', 'fin-field');
    const startLbl = el('label', undefined, copy.waQuietStartLabel);
    const startId = `fin-wa-edit-qstart-${sub.id}`;
    startLbl.htmlFor = startId;
    const editStartInput = el('input', 'fin-input fin-num');
    editStartInput.id = startId;
    editStartInput.type = 'time';
    editStartInput.value = prefs.quietStartArt;
    startField.append(startLbl, editStartInput);

    const endField = el('div', 'fin-field');
    const endLbl = el('label', undefined, copy.waQuietEndLabel);
    const endId = `fin-wa-edit-qend-${sub.id}`;
    endLbl.htmlFor = endId;
    const editEndInput = el('input', 'fin-input fin-num');
    editEndInput.id = endId;
    editEndInput.type = 'time';
    editEndInput.value = prefs.quietEndArt;
    endField.append(endLbl, editEndInput);

    quietInputs.append(startField, endField);
    editQuietRange.append(
      quietInputs,
      el('small', 'fin-field-hint', copy.waQuietHint),
    );
    editQuietCheck.addEventListener('change', () => {
      editQuietRange.hidden = !editQuietCheck.checked;
      clearFieldInvalid(editStartInput);
    });
    quietBox.append(quietLabel, editQuietRange);

    const platBox = el('div', 'fin-wa-toggle-box');
    const platLabel = el('label', 'fin-checkbox-line');
    const editUsePlatCheck = document.createElement('input');
    editUsePlatCheck.type = 'checkbox';
    editUsePlatCheck.checked = prefs.useMyPlatforms;
    platLabel.append(
      editUsePlatCheck,
      el('span', undefined, copy.waUsePlatformsCheck),
    );

    const platHint = el(
      'small',
      'fin-field-hint',
      `${copy.waPlatformsSavedLabel} ${describePlatformsSelection(draftPlatforms)}`,
    );
    const syncPlatBtn = el(
      'button',
      'fin-btn fin-btn-sm',
      copy.waPlatformsSyncBtn,
    );
    syncPlatBtn.type = 'button';
    syncPlatBtn.hidden = !prefs.useMyPlatforms;

    editUsePlatCheck.addEventListener('change', () => {
      clearFieldInvalid(editUsePlatCheck);
      if (editUsePlatCheck.checked && !prefs.useMyPlatforms) {
        draftPlatforms = { ...currentPlatforms };
      }
      syncPlatBtn.hidden = !editUsePlatCheck.checked;
      platHint.textContent = editUsePlatCheck.checked
        ? `${copy.waPlatformsSavedLabel} ${describePlatformsSelection(draftPlatforms)}`
        : copy.waPlatformsAllHint;
    });

    syncPlatBtn.addEventListener('click', () => {
      const latest = getSelectedPlatforms
        ? getSelectedPlatforms()
        : currentPlatforms;
      currentPlatforms = latest;
      draftPlatforms = { ...latest };
      platHint.textContent = `${copy.waPlatformsSyncedFeedback} (${describePlatformsSelection(draftPlatforms)})`;
      clearFieldInvalid(editUsePlatCheck);
    });

    platBox.append(platLabel, platHint, syncPlatBtn);
    togglesGrid.append(quietBox, platBox);

    const editActions = el('div', 'fin-wa-edit-actions');
    const saveBtn = el(
      'button',
      'fin-btn fin-btn-primary fin-btn-sm',
      copy.waSaveBtn,
    );
    saveBtn.type = 'submit';
    const cancelBtn = el('button', 'fin-btn fin-btn-sm', copy.waCancelBtn);
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => {
      editingSubscriberId = null;
      renderList();
    });
    editActions.append(saveBtn, cancelBtn);

    for (const input of [
      editBaseInput,
      editStepInput,
      editCapInput,
      editStartInput,
      editEndInput,
    ]) {
      input.addEventListener('input', () => clearFieldInvalid(input));
    }

    editForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const nextPrefs = parseAndValidatePreferences({
        p2pMode: radioWithout.checked ? 'without_p2p' : 'with_p2p',
        basePctEl: editBaseInput,
        stepPctEl: editStepInput,
        capitalEl: editCapInput,
        quietEnabledEl: editQuietCheck,
        quietStartEl: editStartInput,
        quietEndEl: editEndInput,
        usePlatformsEl: editUsePlatCheck,
        platformSnapshot: draftPlatforms,
      });
      if (!nextPrefs) return;

      void handleSaveEdit(
        sub.id,
        editLabelInput.value.trim(),
        nextPrefs,
        saveBtn,
      );
    });

    editForm.append(grid, modeFieldset, togglesGrid, editActions);
    return editForm;
  }

  function renderList(): void {
    updateSummary();
    if (!listEl) return;
    listEl.replaceChildren();

    if (isLoadingList && !hasLoadedOnce) {
      listEl.appendChild(el('p', 'fin-wa-empty', copy.waLoadingList));
      return;
    }

    if (subscribers.length === 0) {
      listEl.appendChild(el('p', 'fin-wa-empty', copy.waEmptyList));
      return;
    }

    for (const sub of subscribers) {
      const prefs = normalizeAlertPreferences(sub.preferences);
      const isEditing = editingSubscriberId === sub.id;

      const row = el('article', 'fin-wa-item');
      row.dataset.subscriberId = sub.id;

      const info = el('div', 'fin-wa-item-info');
      const head = el('div', 'fin-wa-item-head');
      const titleText = sub.label
        ? `${sub.label} (${sub.maskedPhone})`
        : sub.maskedPhone;
      head.appendChild(el('strong', 'fin-wa-item-title', titleText));
      if (sub.provider === 'green_api') {
        const providerBadge = el('span', 'fin-badge', copy.waGreenBadge);
        providerBadge.dataset.tone = 'accent';
        head.appendChild(providerBadge);
        if (sub.isGroupChat) {
          const groupBadge = el('span', 'fin-badge', copy.waGroupBadge);
          groupBadge.dataset.tone = 'neutral';
          head.appendChild(groupBadge);
        }
      }
      const keyPrefix =
        sub.provider === 'green_api' && sub.greenApiInstanceId
          ? `#${sub.greenApiInstanceId} · ${sub.maskedApiKey}`
          : `Key ${sub.maskedApiKey}`;
      head.appendChild(el('span', 'fin-wa-item-key fin-num', keyPrefix));

      const badge = el(
        'span',
        'fin-badge',
        sub.enabled ? copy.waActiveBadge : copy.waPausedBadge,
      );
      badge.dataset.tone = sub.enabled ? 'positive' : 'neutral';
      head.appendChild(badge);
      info.appendChild(head);

      info.appendChild(buildRulePills(prefs));

      info.appendChild(
        el('p', 'fin-wa-item-meta', formatSubscriberStatus(sub)),
      );
      if (sub.lastError) {
        info.appendChild(
          el(
            'p',
            'fin-wa-item-error',
            `${copy.waErrorPrefix} ${sub.lastError}`,
          ),
        );
      }

      const actions = el('div', 'fin-wa-actions');

      const testBtn = el('button', 'fin-btn fin-btn-sm', copy.waTestBtn);
      testBtn.type = 'button';
      testBtn.addEventListener('click', () => {
        void handleTest(sub.id, testBtn);
      });

      const editBtn = el('button', 'fin-btn fin-btn-sm', copy.waEditBtn);
      editBtn.type = 'button';
      editBtn.setAttribute('aria-expanded', isEditing ? 'true' : 'false');
      editBtn.setAttribute('aria-controls', `fin-wa-edit-${sub.id}`);
      editBtn.addEventListener('click', () => {
        editingSubscriberId = isEditing ? null : sub.id;
        setFeedback(null);
        renderList();
      });

      const toggleBtn = el(
        'button',
        'fin-btn fin-btn-sm',
        sub.enabled ? copy.waTogglePause : copy.waToggleResume,
      );
      toggleBtn.type = 'button';
      toggleBtn.addEventListener('click', () => {
        void handleToggle(sub.id, !sub.enabled, toggleBtn);
      });

      const deleteBtn = el(
        'button',
        'fin-btn fin-btn-sm fin-btn-danger',
        copy.waDeleteBtn,
      );
      deleteBtn.type = 'button';
      deleteBtn.addEventListener('click', () => {
        void handleDelete(sub.id, deleteBtn);
      });

      actions.append(testBtn, editBtn, toggleBtn, deleteBtn);
      row.append(info, actions);
      if (isEditing) {
        row.appendChild(buildEditForm(sub));
      }
      listEl.appendChild(row);
    }
  }

  async function refresh(): Promise<void> {
    if (isLoadingList) return;
    isLoadingList = true;
    renderList();

    try {
      const response = await fetch('/api/finanzas/alerts', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as WhatsappAlertsListResponse;
      subscribers = Array.isArray(data.subscribers) ? data.subscribers : [];
      hasLoadedOnce = true;
    } catch {
      setFeedback(copy.waLoadError, 'negative');
    } finally {
      isLoadingList = false;
      renderList();
    }
  }

  function getSelectedProvider(): WhatsappAlertProvider {
    return providerGreenApiRadio?.checked ? 'green_api' : 'callmebot';
  }

  function syncProviderUi(): void {
    const isGreen = getSelectedProvider() === 'green_api';
    if (guideCallMeBotEl) guideCallMeBotEl.hidden = isGreen;
    if (guideGreenApiEl) guideGreenApiEl.hidden = !isGreen;
    if (callMeBotFieldsEl) callMeBotFieldsEl.hidden = isGreen;
    if (greenApiFieldsEl) greenApiFieldsEl.hidden = !isGreen;
    setFeedback(null);
  }

  async function handleFetchGreenGroups(): Promise<void> {
    if (!greenFetchGroupsBtn || !greenInstanceInput || !greenTokenInput) return;
    const apiUrl = greenUrlInput?.value.trim() || undefined;
    const instanceId = greenInstanceInput.value.trim();
    const token = greenTokenInput.value.trim();

    greenFetchGroupsBtn.disabled = true;
    greenFetchGroupsBtn.textContent = copy.waGreenFetchingGroupsBtn;
    setFeedback(null);

    try {
      const response = await fetch('/api/finanzas/alerts/green-api/chats', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ apiUrl, instanceId, token }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        chats?: GreenApiChatItem[];
      };

      if (!response.ok || !payload.ok || !Array.isArray(payload.chats)) {
        setFeedback(payload.error || copy.waLoadError, 'negative');
        return;
      }

      if (greenGroupsSelect && greenGroupsWrapEl) {
        greenGroupsSelect.replaceChildren();
        const placeholderOpt = document.createElement('option');
        placeholderOpt.value = '';
        placeholderOpt.textContent = copy.waGreenSelectGroupOption;
        greenGroupsSelect.appendChild(placeholderOpt);

        for (const chat of payload.chats) {
          const opt = document.createElement('option');
          opt.value = chat.id;
          opt.textContent = chat.name;
          opt.dataset.groupName = chat.name;
          greenGroupsSelect.appendChild(opt);
        }
        greenGroupsWrapEl.hidden = payload.chats.length === 0;
      }

      if (payload.chats.length === 0) {
        setFeedback(copy.waGreenNoGroupsFound, 'warning');
      } else {
        setFeedback(
          `${payload.chats.length} ${copy.waGreenGroupsFoundSuffix}`,
          'positive',
        );
      }
    } catch {
      setFeedback(copy.waLoadError, 'negative');
    } finally {
      greenFetchGroupsBtn.disabled = false;
      greenFetchGroupsBtn.textContent = copy.waGreenFetchGroupsBtn;
    }
  }

  async function handleSubscribe(): Promise<void> {
    if (!submitBtn) return;
    const provider = getSelectedProvider();
    const label = labelInput?.value.trim() ?? '';
    const sendWelcome = welcomeCheck?.checked ?? true;
    const preferences: WhatsappAlertPreferences = {
      ...DEFAULT_WHATSAPP_ALERT_PREFERENCES,
    };

    const requestBody =
      provider === 'green_api'
        ? {
            provider: 'green_api' as const,
            greenApiUrl: greenUrlInput?.value.trim() || undefined,
            greenApiInstanceId: greenInstanceInput?.value.trim() ?? '',
            phone: greenChatInput?.value.trim() ?? '',
            apiKey: greenTokenInput?.value.trim() ?? '',
            label,
            sendWelcome,
            preferences,
          }
        : {
            provider: 'callmebot' as const,
            phone: phoneInput?.value.trim() ?? '',
            apiKey: apiKeyInput?.value.trim() ?? '',
            label,
            sendWelcome,
            preferences,
          };

    submitBtn.disabled = true;
    submitBtn.textContent = copy.waSubscribingBtn;
    setFeedback(null);

    try {
      const response = await fetch('/api/finanzas/alerts', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        subscriber?: WhatsappAlertPublicSubscriber;
        welcomeSent?: boolean;
        welcomeError?: string | null;
      };

      if (!response.ok || !payload.subscriber) {
        setFeedback(payload.error || copy.waLoadError, 'negative');
        return;
      }

      subscribers = [...subscribers, payload.subscriber];
      hasLoadedOnce = true;
      renderList();

      if (labelInput) labelInput.value = '';
      if (provider === 'green_api') {
        if (greenChatInput) greenChatInput.value = '';
        if (greenGroupsSelect) greenGroupsSelect.value = '';
        if (greenGroupsWrapEl) greenGroupsWrapEl.hidden = true;
      } else {
        if (phoneInput) phoneInput.value = '';
        if (apiKeyInput) apiKeyInput.value = '';
      }

      if (sendWelcome && !payload.welcomeSent && payload.welcomeError) {
        setFeedback(
          `${copy.waSubscribedWarn} ${payload.welcomeError}`,
          'warning',
        );
      } else {
        setFeedback(copy.waSubscribedOk, 'positive');
      }
    } catch {
      setFeedback(copy.waLoadError, 'negative');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = copy.waSubscribeBtn;
    }
  }

  async function handleSaveEdit(
    id: string,
    label: string,
    preferences: WhatsappAlertPreferences,
    button: HTMLButtonElement,
  ): Promise<void> {
    button.disabled = true;
    button.textContent = copy.waSavingBtn;
    setFeedback(null);
    try {
      const response = await fetch('/api/finanzas/alerts', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ id, label, preferences }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        subscriber?: WhatsappAlertPublicSubscriber;
      };
      if (!response.ok || !payload.subscriber) {
        setFeedback(payload.error || copy.waLoadError, 'negative');
        return;
      }
      subscribers = subscribers.map((item) =>
        item.id === id ? payload.subscriber! : item,
      );
      editingSubscriberId = null;
      renderList();
      setFeedback(copy.waUpdatedOk, 'positive');
    } catch {
      setFeedback(copy.waLoadError, 'negative');
    } finally {
      button.disabled = false;
      button.textContent = copy.waSaveBtn;
    }
  }

  async function handleTest(
    id: string,
    button: HTMLButtonElement,
  ): Promise<void> {
    button.disabled = true;
    setFeedback(null);
    try {
      const response = await fetch('/api/finanzas/alerts/test', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ id }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        subscriber?: WhatsappAlertPublicSubscriber;
      };
      if (payload.subscriber) {
        subscribers = subscribers.map((item) =>
          item.id === id ? payload.subscriber! : item,
        );
        renderList();
      }
      if (!response.ok || !payload.ok) {
        setFeedback(payload.error || copy.waLoadError, 'negative');
      } else {
        setFeedback(copy.waTestOk, 'positive');
      }
    } catch {
      setFeedback(copy.waLoadError, 'negative');
    } finally {
      button.disabled = false;
    }
  }

  async function handleToggle(
    id: string,
    enabled: boolean,
    button: HTMLButtonElement,
  ): Promise<void> {
    button.disabled = true;
    setFeedback(null);
    try {
      const response = await fetch('/api/finanzas/alerts', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ id, enabled }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        subscriber?: WhatsappAlertPublicSubscriber;
      };
      if (!response.ok || !payload.subscriber) {
        setFeedback(payload.error || copy.waLoadError, 'negative');
        return;
      }
      subscribers = subscribers.map((item) =>
        item.id === id ? payload.subscriber! : item,
      );
      renderList();
    } catch {
      setFeedback(copy.waLoadError, 'negative');
    } finally {
      button.disabled = false;
    }
  }

  async function handleDelete(
    id: string,
    button: HTMLButtonElement,
  ): Promise<void> {
    button.disabled = true;
    setFeedback(null);
    try {
      const response = await fetch('/api/finanzas/alerts', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ id }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setFeedback(payload.error || copy.waLoadError, 'negative');
        return;
      }
      if (editingSubscriberId === id) {
        editingSubscriberId = null;
      }
      subscribers = subscribers.filter((item) => item.id !== id);
      renderList();
      setFeedback(copy.waRemovedOk, 'neutral');
    } catch {
      setFeedback(copy.waLoadError, 'negative');
    } finally {
      button.disabled = false;
    }
  }

  function syncCurrentPlatforms(next: SelectedPlatformsSnapshot): void {
    currentPlatforms = {
      selectedBanks: next.selectedBanks ? [...next.selectedBanks] : null,
      selectedExchanges: next.selectedExchanges
        ? [...next.selectedExchanges]
        : null,
      enabledPlans: [...next.enabledPlans],
    };
  }

  for (const input of [
    phoneInput,
    apiKeyInput,
    greenUrlInput,
    greenInstanceInput,
    greenTokenInput,
    greenChatInput,
  ]) {
    input?.addEventListener('input', () => clearFieldInvalid(input));
  }

  for (const radio of [providerCallMeBotRadio, providerGreenApiRadio]) {
    radio?.addEventListener('change', () => syncProviderUi());
  }

  greenFetchGroupsBtn?.addEventListener('click', () => {
    void handleFetchGreenGroups();
  });

  greenGroupsSelect?.addEventListener('change', () => {
    const selectedId = greenGroupsSelect.value;
    if (!selectedId) return;
    if (greenChatInput) {
      greenChatInput.value = selectedId;
      clearFieldInvalid(greenChatInput);
    }
    const chosenOpt = greenGroupsSelect.selectedOptions[0] as
      HTMLOptionElement | undefined;
    const groupName = chosenOpt?.dataset.groupName ?? '';
    if (labelInput && !labelInput.value.trim() && groupName) {
      labelInput.value = groupName.slice(0, 40);
    }
  });

  detailsEl?.addEventListener('toggle', () => {
    if (detailsEl.open && !hasLoadedOnce && !isLoadingList) {
      void refresh();
    }
  });

  copyBtn?.addEventListener('click', async () => {
    const phrase = copyBtn.dataset.phrase ?? '';
    if (!phrase) return;
    try {
      await navigator.clipboard.writeText(phrase);
      copyBtn.textContent = copy.waCopiedLabel;
      window.setTimeout(() => {
        copyBtn.textContent = copy.waCopyPhraseBtn;
      }, 1800);
    } catch {
      /* Clipboard opcional. */
    }
  });

  formEl?.addEventListener('submit', (event) => {
    event.preventDefault();
    void handleSubscribe();
  });

  return {
    refresh,
    syncCurrentPlatforms,
  };
}
