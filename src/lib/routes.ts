export type Locale = 'es' | 'en';

export function documentLocale(): Locale {
  return document.documentElement.lang === 'en' ? 'en' : 'es';
}

export function loginPath(locale: Locale): string {
  return locale === 'en' ? '/en/' : '/';
}

export function dashboardPath(locale: Locale): string {
  return `${loginPath(locale)}finanzas/`;
}

export function sectionSearch(url: URL): string {
  const section = url.searchParams.get('seccion');
  return section === 'entidades' || section === 'historico'
    ? `?seccion=${section}`
    : '';
}

export function sessionRequiredPath(locale: Locale, url: URL): string {
  const params = new URLSearchParams(sectionSearch(url));
  params.set('finanzas', 'auth');
  return `${loginPath(locale)}?${params}`;
}
