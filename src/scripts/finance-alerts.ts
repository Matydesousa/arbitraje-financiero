import { tierThresholdPct } from '../lib/finanzas/alerts';
import { formatBuenosAiresDateTime, formatPct } from '../lib/finanzas/format';
import { getFinanzasCopy } from '../lib/finanzas/i18n';
import type {
  WhatsappAlertPublicSubscriber,
  WhatsappAlertsListResponse,
} from '../lib/finanzas/types';

export interface WhatsappAlertsController {
  refresh(): Promise<void>;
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

export function createWhatsappAlertsController(options: {
  locale: 'es' | 'en';
}): WhatsappAlertsController {
  const { locale } = options;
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
  const phoneInput = document.getElementById(
    'fin-wa-phone',
  ) as HTMLInputElement | null;
  const apiKeyInput = document.getElementById(
    'fin-wa-apikey',
  ) as HTMLInputElement | null;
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
    const base =
      sub.lastAlertState === 'above' && sub.lastAlertTier !== null
        ? `${copy.waStatusAbovePrefix} ${formatPct(
            tierThresholdPct(sub.lastAlertTier),
          )}`
        : copy.waStatusBelow;

    if (!sub.lastNotifiedAt || sub.lastNotifiedPct === null) {
      return base;
    }
    return `${base} · ${copy.waLastSentPrefix} ${formatPct(
      sub.lastNotifiedPct,
    )} (${formatBuenosAiresDateTime(sub.lastNotifiedAt)})`;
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
      const row = el('article', 'fin-wa-item');
      row.dataset.subscriberId = sub.id;

      const info = el('div', 'fin-wa-item-info');
      const head = el('div', 'fin-wa-item-head');
      const titleText = sub.label
        ? `${sub.label} (${sub.maskedPhone})`
        : sub.maskedPhone;
      head.appendChild(el('strong', 'fin-wa-item-title', titleText));
      head.appendChild(
        el('span', 'fin-wa-item-key fin-num', `Key ${sub.maskedApiKey}`),
      );

      const badge = el(
        'span',
        'fin-badge',
        sub.enabled ? copy.waActiveBadge : copy.waPausedBadge,
      );
      badge.dataset.tone = sub.enabled ? 'positive' : 'neutral';
      head.appendChild(badge);
      info.appendChild(head);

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

      actions.append(testBtn, toggleBtn, deleteBtn);
      row.append(info, actions);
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

  async function handleSubscribe(): Promise<void> {
    if (!phoneInput || !apiKeyInput || !submitBtn) return;
    const phone = phoneInput.value.trim();
    const apiKey = apiKeyInput.value.trim();
    const label = labelInput?.value.trim() ?? '';
    const sendWelcome = welcomeCheck?.checked ?? true;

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
        body: JSON.stringify({ phone, apiKey, label, sendWelcome }),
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
      phoneInput.value = '';
      apiKeyInput.value = '';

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
      subscribers = subscribers.filter((item) => item.id !== id);
      renderList();
      setFeedback(copy.waRemovedOk, 'neutral');
    } catch {
      setFeedback(copy.waLoadError, 'negative');
    } finally {
      button.disabled = false;
    }
  }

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
  };
}
