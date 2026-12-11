import { PREFS_STORAGE_KEY, parsePreferences } from '../lib/preferences';
import { dashboardPath, documentLocale, sectionSearch } from '../lib/routes';

const PORTFOLIO_ORIGIN = 'https://portfolio.matydesousa.workers.dev';
const FINANCE_ORIGIN = 'https://arbitraje-financiero.matydesousa.workers.dev';

export function initializeFinanceLogin(): void {
  const form = document.querySelector<HTMLFormElement>('#finance-auth-form');
  const password =
    document.querySelector<HTMLInputElement>('#finance-password');
  const error = document.querySelector<HTMLParagraphElement>(
    '#finance-auth-error',
  );
  const submit = form?.querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  );
  const toggle = form?.querySelector<HTMLButtonElement>(
    '[data-toggle-password]',
  );
  if (!form || !password || !error || !submit || !toggle) return;

  const url = new URL(window.location.href);
  const section = sectionSearch(url);
  const target = dashboardPath(documentLocale()) + section;
  if (url.searchParams.get('finanzas') === 'auth') {
    error.textContent = form.dataset.sessionLabel ?? '';
    window.history.replaceState(null, '', url.pathname + section);
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    '.language-switch a',
  )) {
    link.search = section;
  }

  const showError = (message: string) => {
    error.textContent = message;
    password.setAttribute('aria-invalid', 'true');
    password.focus();
  };
  password.addEventListener('input', () => {
    error.textContent = '';
    password.removeAttribute('aria-invalid');
  });
  toggle.addEventListener('click', () => {
    const visible = password.type === 'password';
    password.type = visible ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(visible));
    toggle.setAttribute(
      'aria-label',
      (visible ? toggle.dataset.hideLabel : toggle.dataset.showLabel) ?? '',
    );
    password.focus();
  });

  const defaultLabel = submit.textContent;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!password.value) {
      showError(form.dataset.requiredLabel ?? '');
      return;
    }
    submit.disabled = true;
    submit.textContent = submit.dataset.loadingLabel ?? '';
    error.textContent = '';
    password.removeAttribute('aria-invalid');

    const unavailable = form.dataset.unavailableLabel ?? '';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ password: password.value }),
        signal: AbortSignal.timeout(10_000),
      });
      const payload = (await response.json()) as {
        error?: string;
        authenticated?: boolean;
      };
      if (response.ok && payload.authenticated) {
        window.location.assign(target);
        return;
      }
      password.value = '';
      showError(payload.error || unavailable);
    } catch {
      showError(unavailable);
    } finally {
      submit.disabled = false;
      submit.textContent = defaultLabel;
    }
  });

  const restore = document.querySelector<HTMLButtonElement>(
    '[data-finance-import]',
  );
  const status = document.querySelector<HTMLParagraphElement>(
    '.finance-import-status',
  );
  if (restore && status && url.origin === FINANCE_ORIGIN) {
    restore.hidden = false;
    restore.addEventListener('click', () => {
      const popup = window.open(
        PORTFOLIO_ORIGIN + '/finanzas-preferencias.html',
        '_blank',
        'popup',
      );
      if (!popup) {
        status.textContent = restore.dataset.errorLabel ?? '';
        return;
      }

      status.textContent = '';
      restore.disabled = true;
      let timeout: number;

      const finish = (message = '') => {
        window.clearTimeout(timeout);
        window.removeEventListener('message', receive);
        popup.close();
        status.textContent = message;
        restore.disabled = false;
      };

      const receive = (event: MessageEvent) => {
        if (event.origin !== PORTFOLIO_ORIGIN || event.source !== popup) return;
        const message = event.data;
        if (message?.type !== 'finanzas-preferences-v1') return;

        try {
          if (typeof message.preferences === 'string') {
            const preferences = parsePreferences(message.preferences);
            localStorage.setItem(
              PREFS_STORAGE_KEY,
              JSON.stringify(preferences),
            );
            finish(restore.dataset.successLabel);
          } else {
            finish(
              message.preferences === null
                ? restore.dataset.emptyLabel
                : restore.dataset.errorLabel,
            );
          }
        } catch {
          finish(restore.dataset.errorLabel);
        }
      };

      window.addEventListener('message', receive);
      timeout = window.setTimeout(
        () => finish(restore.dataset.errorLabel),
        15_000,
      );
    });
  }
}
