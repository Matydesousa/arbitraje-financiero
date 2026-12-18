import type {
  AvailabilityConfidence,
  CryptoQuote,
  HolidayEntry,
  MaintenanceWindow,
  MarketHours,
  MarketStatus,
  OfficialUsdQuote,
  OfficialUsdUserOverride,
  QuoteTier,
} from './types';

export interface SubscriptionPlanOption {
  id: string;
  entitySlug: string;
  labelEs: string;
  labelEn: string;
}

export interface TemporaryClosureWindow {
  startIso: string;
  endIso: string;
  reasonEs: string;
  reasonEn: string;
}

export interface OfficialUsdEntityRule {
  slug: string;
  displayName?: string;
  quoteTier: QuoteTier;
  requiredPlanId?: string | null;
  tierLabelEs?: string | null;
  tierLabelEn?: string | null;
  conditionsEs?: string | null;
  scheduleMode:
    '24x7' | '24x7_with_maintenance' | 'every_day' | 'business_days';
  hours: MarketHours | null;
  hoursLabelOverride?: string;
  closedOnHolidays: boolean;
  maintenanceWindows?: MaintenanceWindow[];
  temporaryClosures?: TemporaryClosureWindow[];
  confidenceInBusinessHours: AvailabilityConfidence;
  confidenceOffHours: AvailabilityConfidence;
  confidenceInWindow?: AvailabilityConfidence;
  verificationSource: string;
  verifiedAt: string;
}

export const SUBSCRIPTION_PLANS_CATALOG: readonly SubscriptionPlanOption[] = [
  {
    id: 'brubank-ultra',
    entitySlug: 'brubank-ultra',
    labelEs: 'Brubank — Plan Ultra (cotización preferencial USD)',
    labelEn: 'Brubank — Ultra Plan (preferential USD rate)',
  },
];

export const FALLBACK_ARGENTINA_HOLIDAYS_2026: readonly HolidayEntry[] = [
  { date: '2026-01-01', name: 'Año Nuevo', type: 'inamovible' },
  { date: '2026-02-16', name: 'Carnaval', type: 'inamovible' },
  { date: '2026-02-17', name: 'Carnaval', type: 'inamovible' },
  { date: '2026-03-23', name: 'Puente turístico', type: 'puente' },
  {
    date: '2026-03-24',
    name: 'Día Nacional de la Memoria',
    type: 'inamovible',
  },
  { date: '2026-04-02', name: 'Día del Veterano y Caídos', type: 'inamovible' },
  { date: '2026-04-03', name: 'Viernes Santo', type: 'inamovible' },
  { date: '2026-05-01', name: 'Día del Trabajador', type: 'inamovible' },
  { date: '2026-05-25', name: 'Revolución de Mayo', type: 'inamovible' },
  {
    date: '2026-06-15',
    name: 'Paso a la Inmortalidad de Güemes',
    type: 'trasladable',
  },
  { date: '2026-06-20', name: 'Día de la Bandera', type: 'inamovible' },
  { date: '2026-07-09', name: 'Día de la Independencia', type: 'inamovible' },
  {
    date: '2026-08-17',
    name: 'Paso a la Inmortalidad de San Martín',
    type: 'trasladable',
  },
  {
    date: '2026-10-12',
    name: 'Respeto a la Diversidad Cultural',
    type: 'trasladable',
  },
  {
    date: '2026-11-23',
    name: 'Día de la Soberanía Nacional',
    type: 'trasladable',
  },
  { date: '2026-12-08', name: 'Inmaculada Concepción', type: 'inamovible' },
  { date: '2026-12-25', name: 'Navidad', type: 'inamovible' },
];

const AUDITED_DATE = '2026-12-06';

/**
 * Reglas operativas verificadas de dólar oficial para las 19 entidades de ComparaDólar.
 * Corrigen horarios declarados incorrectamente como 24/7 (Plus), franjas nocturnas cerradas
 * (Brubank 00:00–06:00 ART), mantenimientos diarios (Ualá 02:00–04:00 ART) y cierres efectivos.
 */
export const VERIFIED_OFFICIAL_USD_RULES: Record<
  string,
  OfficialUsdEntityRule
> = {
  brubank: {
    slug: 'brubank',
    displayName: 'Brubank',
    quoteTier: 'normal',
    conditionsEs:
      'Cotización estándar en app Brubank (sin suscripción Plan Ultra).',
    scheduleMode: '24x7_with_maintenance',
    hours: { open: '06:00', close: '23:59' },
    hoursLabelOverride: '06:00–00:00 ART',
    closedOnHolidays: false,
    maintenanceWindows: [
      {
        start: '00:00',
        end: '06:00',
        status: 'closed',
        reasonEs:
          'Mercado cerrado en franja nocturna (00:00–06:00 ART; verificado 02:46 ART)',
        reasonEn:
          'Market closed overnight (00:00–06:00 ART; verified at 02:46 ART)',
      },
    ],
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'estimated',
    confidenceInWindow: 'confirmed',
    verificationSource: 'Prueba real app Brubank (02:46 ART)',
    verifiedAt: AUDITED_DATE,
  },
  'brubank-ultra': {
    slug: 'brubank-ultra',
    displayName: 'Brubank (Plan Ultra)',
    quoteTier: 'subscription',
    requiredPlanId: 'brubank-ultra',
    tierLabelEs: 'Plan Ultra',
    tierLabelEn: 'Ultra Plan',
    conditionsEs:
      'Solo clientes Plan Ultra (cotización normal en app tiene mayor spread; ej. $ 1.670 vs $ 1.645 Ultra).',
    scheduleMode: '24x7_with_maintenance',
    hours: { open: '06:00', close: '23:59' },
    hoursLabelOverride: '06:00–00:00 ART',
    closedOnHolidays: false,
    maintenanceWindows: [
      {
        start: '00:00',
        end: '06:00',
        status: 'closed',
        reasonEs:
          'Mercado cerrado en franja nocturna (00:00–06:00 ART; verificado 02:46 ART)',
        reasonEn:
          'Market closed overnight (00:00–06:00 ART; verified at 02:46 ART)',
      },
    ],
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'estimated',
    confidenceInWindow: 'confirmed',
    verificationSource: 'Prueba real app Brubank (02:46 ART) + ComparaDólar',
    verifiedAt: AUDITED_DATE,
  },
  uala: {
    slug: 'uala',
    quoteTier: 'normal',
    scheduleMode: '24x7_with_maintenance',
    hours: null,
    hoursLabelOverride: '24/7 (mant. 02:00–04:00 ART)',
    closedOnHolidays: false,
    maintenanceWindows: [
      {
        start: '02:00',
        end: '04:00',
        status: 'maintenance',
        reasonEs: 'Servicio no disponible por mantenimiento (02:00–04:00 ART)',
        reasonEn: 'Unavailable during nightly maintenance (02:00–04:00 ART)',
      },
    ],
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'confirmed',
    confidenceInWindow: 'confirmed',
    verificationSource: 'Prueba real app Ualá (02:00–04:00 ART) · uala.com.ar',
    verifiedAt: AUDITED_DATE,
  },
  'cocos-bank': {
    slug: 'cocos-bank',
    quoteTier: 'normal',
    scheduleMode: '24x7',
    hours: null,
    hoursLabelOverride: '24/7 (no verif. nocturno)',
    closedOnHolidays: false,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'unverified',
    verificationSource:
      'ComparaDólar API (disponibilidad 24/7 no verificada fuera de horario hábil)',
    verifiedAt: AUDITED_DATE,
  },
  reba: {
    slug: 'reba',
    quoteTier: 'normal',
    scheduleMode: '24x7',
    hours: null,
    hoursLabelOverride: '24/7',
    closedOnHolidays: false,
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'estimated',
    verificationSource: 'reba.com.ar (24/7 digital, sujeto a mantenimientos)',
    verifiedAt: AUDITED_DATE,
  },
  plus: {
    slug: 'plus',
    displayName: 'Plus Cambio',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '17:00' },
    hoursLabelOverride: '10:00–17:00 ART (hábiles)',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'confirmed',
    verificationSource: 'plus.com.ar (ejecución solo en días hábiles)',
    verifiedAt: AUDITED_DATE,
  },
  'banco-nacion': {
    slug: 'banco-nacion',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '15:00' },
    hoursLabelOverride: '10:00–15:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'confirmed',
    verificationSource: 'bna.com.ar (horario oficial BNA+ 10:00–15:00 ART)',
    verifiedAt: AUDITED_DATE,
  },
  icbc: {
    slug: 'icbc',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '15:00' },
    hoursLabelOverride: '10:00–15:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'confirmed',
    verificationSource: 'icbc.com.ar (Access Banking 10:00–15:00 ART)',
    verifiedAt: AUDITED_DATE,
  },
  'banco-ciudad': {
    slug: 'banco-ciudad',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '15:00' },
    hoursLabelOverride: '10:00–15:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'confirmed',
    verificationSource: 'bancociudad.com.ar (MULC 10:00–15:00 ART)',
    verifiedAt: AUDITED_DATE,
  },
  'banco-provincia': {
    slug: 'banco-provincia',
    quoteTier: 'normal',
    scheduleMode: 'every_day',
    hours: { open: '08:00', close: '20:00' },
    hoursLabelOverride: '08:00–20:00 ART (L–D)',
    closedOnHolidays: false,
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'estimated',
    verificationSource:
      'bancoprovincia.com.ar (BIP / Cuenta DNI 08:00–20:00 ART)',
    verifiedAt: AUDITED_DATE,
  },
  'banco-hipotecario': {
    slug: 'banco-hipotecario',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '06:00', close: '21:00' },
    hoursLabelOverride: '06:00–21:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'confirmed',
    verificationSource: 'hipotecario.com.ar (Home Banking 06:00–21:00 ART)',
    verifiedAt: AUDITED_DATE,
  },
  'banco-del-sol': {
    slug: 'banco-del-sol',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '15:00' },
    hoursLabelOverride: '10:00–15:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'confirmed',
    verificationSource: 'bancodelsol.com · ComparaDólar (10:00–15:00 ART)',
    verifiedAt: AUDITED_DATE,
  },
  'banco-masventas': {
    slug: 'banco-masventas',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '16:00' },
    hoursLabelOverride: '10:00–16:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'ComparaDólar API (10:00–16:00 ART)',
    verifiedAt: AUDITED_DATE,
  },
  tiendadolar: {
    slug: 'tiendadolar',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '07:00', close: '17:00' },
    hoursLabelOverride: '07:00–17:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'confirmed',
    verificationSource: 'tiendadolar.com.ar (días hábiles 07:00–17:00 ART)',
    verifiedAt: AUDITED_DATE,
  },
  balanz: {
    slug: 'balanz',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '17:00' },
    hoursLabelOverride: '10:00–17:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'confirmed',
    confidenceOffHours: 'confirmed',
    verificationSource: 'balanz.com (días hábiles 10:00–17:00 ART)',
    verifiedAt: AUDITED_DATE,
  },
  'banco-bica': {
    slug: 'banco-bica',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '17:00' },
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'ComparaDólar API · calendario bancario BCRA',
    verifiedAt: AUDITED_DATE,
  },
  'banco-columbia': {
    slug: 'banco-columbia',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '17:00' },
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'ComparaDólar API · calendario bancario BCRA',
    verifiedAt: AUDITED_DATE,
  },
  'banco-santa-cruz': {
    slug: 'banco-santa-cruz',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '17:00' },
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'ComparaDólar API · calendario bancario BCRA',
    verifiedAt: AUDITED_DATE,
  },
  'banco-supervielle': {
    slug: 'banco-supervielle',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '17:00' },
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'ComparaDólar API · calendario bancario BCRA',
    verifiedAt: AUDITED_DATE,
  },
  bancor: {
    slug: 'bancor',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '17:00' },
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'ComparaDólar API · calendario bancario BCRA',
    verifiedAt: AUDITED_DATE,
  },
  'banco-comafi': {
    slug: 'banco-comafi',
    displayName: 'Banco Comafi',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '15:00' },
    hoursLabelOverride: '10:00–15:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'CriptoYa bancostodos · horario bancario BCRA',
    verifiedAt: AUDITED_DATE,
  },
  'banco-mariva': {
    slug: 'banco-mariva',
    displayName: 'Banco Mariva',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '15:00' },
    hoursLabelOverride: '10:00–15:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'CriptoYa bancostodos · horario bancario BCRA',
    verifiedAt: AUDITED_DATE,
  },
  'plaza-cambio': {
    slug: 'plaza-cambio',
    displayName: 'Plaza Cambio',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '17:00' },
    hoursLabelOverride: '10:00–17:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'CriptoYa bancostodos · agencia de cambio BCRA',
    verifiedAt: AUDITED_DATE,
  },
  'tria-cambio': {
    slug: 'tria-cambio',
    displayName: 'Tria Cambio',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '17:00' },
    hoursLabelOverride: '10:00–17:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'CriptoYa bancostodos · agencia de cambio BCRA',
    verifiedAt: AUDITED_DATE,
  },
  'cambio-andina': {
    slug: 'cambio-andina',
    displayName: 'Cambio Andina',
    quoteTier: 'normal',
    scheduleMode: 'business_days',
    hours: { open: '10:00', close: '17:00' },
    hoursLabelOverride: '10:00–17:00 ART',
    closedOnHolidays: true,
    confidenceInBusinessHours: 'estimated',
    confidenceOffHours: 'confirmed',
    verificationSource: 'CriptoYa bancostodos · agencia de cambio BCRA',
    verifiedAt: AUDITED_DATE,
  },
};

const WEEKDAY_INDEX: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

function parseMinutes(hhmm: string): number | null {
  const match = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h > 23 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

function isMinuteWithinRange(
  current: number,
  startMin: number,
  endMin: number,
): boolean {
  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return current >= startMin && current < endMin;
  }
  // Ventana que cruza medianoche (ej. 23:00–02:00)
  return current >= startMin || current < endMin;
}

export interface BuenosAiresClockParts {
  dateAr: string; // YYYY-MM-DD
  weekday: number; // 1=Mon..7=Sun
  hour: number;
  minute: number;
  minutesOfDay: number;
}

const BA_CLOCK_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Argentina/Buenos_Aires',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function getBuenosAiresClockParts(
  nowMs = Date.now(),
): BuenosAiresClockParts {
  const parts = BA_CLOCK_FORMATTER.formatToParts(new Date(nowMs));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';

  const year = get('year');
  const month = get('month');
  const dayNum = get('day');
  const weekdayStr = get('weekday');
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));

  return {
    dateAr: `${year}-${month}-${dayNum}`,
    weekday: WEEKDAY_INDEX[weekdayStr] ?? 0,
    hour,
    minute,
    minutesOfDay: hour * 60 + minute,
  };
}

export function findHolidayForDate(
  dateAr: string,
  holidays?: readonly HolidayEntry[],
): HolidayEntry | null {
  const pool =
    holidays && holidays.length > 0
      ? holidays
      : FALLBACK_ARGENTINA_HOLIDAYS_2026;
  return pool.find((h) => h.date === dateAr) ?? null;
}

export function classifyQuoteTier(params: {
  slug: string;
  conditions?: string | null;
}): {
  quoteTier: QuoteTier;
  requiredPlanId: string | null;
  tierLabelEs: string | null;
  tierLabelEn: string | null;
} {
  const slugKey = params.slug.toLowerCase();
  const rule = VERIFIED_OFFICIAL_USD_RULES[slugKey];
  if (rule) {
    return {
      quoteTier: rule.quoteTier,
      requiredPlanId: rule.requiredPlanId ?? null,
      tierLabelEs: rule.tierLabelEs ?? null,
      tierLabelEn: rule.tierLabelEn ?? null,
    };
  }

  const condLower = (params.conditions ?? '').toLowerCase();
  const combined = `${slugKey} ${condLower}`;

  if (
    /\b(ultra|infinite|pro|vip|black|premium|select)\b/.test(combined) ||
    /\bexclusiv/.test(combined) ||
    /solo\s+para\s+clientes|solo\s+para\s+cuentas|suscripci[oó]n|membres[ií]a|\bplan\s+\w+/.test(
      condLower,
    )
  ) {
    return {
      quoteTier: 'subscription',
      requiredPlanId: slugKey,
      tierLabelEs: params.conditions?.trim() || 'Plan / Suscripción',
      tierLabelEn: params.conditions?.trim() || 'Subscription tier',
    };
  }

  if (/\b(promo|bonific|descuento)/.test(combined)) {
    return {
      quoteTier: 'promotional',
      requiredPlanId: null,
      tierLabelEs: 'Promocional',
      tierLabelEn: 'Promotional',
    };
  }

  return {
    quoteTier: 'normal',
    requiredPlanId: null,
    tierLabelEs: null,
    tierLabelEn: null,
  };
}

const FREE_PUBLIC_PRO_CRYPTO_SLUGS = new Set<string>(['cryptomktpro']);

const CRYPTO_PLAN_SUFFIX_LABELS: ReadonlyArray<{
  pattern: RegExp;
  labelEs: string;
  labelEn: string;
}> = [
  {
    pattern: /(?:[-_]|^)infinite$/i,
    labelEs: 'Plan Infinite',
    labelEn: 'Infinite Plan',
  },
  {
    pattern: /(?:[-_]|^)ultra$/i,
    labelEs: 'Plan Ultra',
    labelEn: 'Ultra Plan',
  },
  {
    pattern: /(?:[-_]|^)vip$/i,
    labelEs: 'Plan VIP',
    labelEn: 'VIP Plan',
  },
  {
    pattern: /(?:[-_]|^)black$/i,
    labelEs: 'Plan Black',
    labelEn: 'Black Plan',
  },
  {
    pattern: /(?:[-_]|^)premium$/i,
    labelEs: 'Plan Premium',
    labelEn: 'Premium Plan',
  },
  {
    pattern: /(?:[-_]|^)select$/i,
    labelEs: 'Plan Select',
    labelEn: 'Select Plan',
  },
  {
    pattern: /(?:[-_]|^)pro$/i,
    labelEs: 'Cuenta Pro',
    labelEn: 'Pro Account',
  },
];

export function resolveCryptoPlanLabel(slug: string): {
  labelEs: string;
  labelEn: string;
} | null {
  const slugKey = slug.trim().toLowerCase();
  if (!slugKey || FREE_PUBLIC_PRO_CRYPTO_SLUGS.has(slugKey)) return null;
  for (const entry of CRYPTO_PLAN_SUFFIX_LABELS) {
    if (entry.pattern.test(slugKey)) {
      return { labelEs: entry.labelEs, labelEn: entry.labelEn };
    }
  }
  return null;
}

export function classifyCryptoQuoteTier(params: {
  slug: string;
  conditions?: string | null;
}): {
  quoteTier: QuoteTier;
  requiredPlanId: string | null;
  tierLabelEs: string | null;
  tierLabelEn: string | null;
} {
  const slugKey = params.slug.trim().toLowerCase();
  if (FREE_PUBLIC_PRO_CRYPTO_SLUGS.has(slugKey)) {
    return {
      quoteTier: 'normal',
      requiredPlanId: null,
      tierLabelEs: null,
      tierLabelEn: null,
    };
  }

  const suffixLabel = resolveCryptoPlanLabel(slugKey);
  const condRaw = params.conditions?.trim() ?? '';
  const condLower = condRaw.toLowerCase();
  const hasRestrictedConditions =
    /\b(infinite|ultra|vip|black|premium|select)\b/.test(condLower) ||
    /\bexclusiv/.test(condLower) ||
    /solo\s+para\s+(clientes|cuentas|pymes)|suscripci[oó]n|membres[ií]a|\bplan\s+\w+/.test(
      condLower,
    );

  if (suffixLabel || hasRestrictedConditions) {
    return {
      quoteTier: 'subscription',
      requiredPlanId: slugKey,
      tierLabelEs: suffixLabel?.labelEs ?? (condRaw || 'Plan / Suscripción'),
      tierLabelEn: suffixLabel?.labelEn ?? (condRaw || 'Subscription tier'),
    };
  }

  if (/\b(promo|bonific|descuento)/.test(`${slugKey} ${condLower}`)) {
    return {
      quoteTier: 'promotional',
      requiredPlanId: null,
      tierLabelEs: 'Promocional',
      tierLabelEn: 'Promotional',
    };
  }

  return {
    quoteTier: 'normal',
    requiredPlanId: null,
    tierLabelEs: null,
    tierLabelEn: null,
  };
}

export interface EvaluatedAvailability {
  marketStatus: MarketStatus;
  hoursLabel: string;
  hours: MarketHours | null;
  is24x7Effective: boolean;
  statusReasonEs: string | null;
  statusReasonEn: string | null;
  availabilityConfidence: AvailabilityConfidence;
  verificationSource: string | null;
  verifiedAt: string | null;
  maintenanceWindows: MaintenanceWindow[];
}

export function evaluateOfficialUsdAvailability(params: {
  slug: string;
  apiIs24x7: boolean;
  apiHours: MarketHours | null;
  nowMs?: number;
  holidays?: readonly HolidayEntry[];
}): EvaluatedAvailability {
  const { slug, apiIs24x7, apiHours, holidays } = params;
  const nowMs = params.nowMs ?? Date.now();
  const key = slug.toLowerCase();
  const rule = VERIFIED_OFFICIAL_USD_RULES[key];
  const clock = getBuenosAiresClockParts(nowMs);
  const isBusinessDay = clock.weekday >= 1 && clock.weekday <= 5;
  const holiday = findHolidayForDate(clock.dateAr, holidays);

  const effectiveHours = rule ? rule.hours : apiHours;
  const hoursLabel =
    rule?.hoursLabelOverride ??
    (rule?.scheduleMode === '24x7' || (!rule && apiIs24x7)
      ? '24/7'
      : `${effectiveHours?.open ?? '10:00'}–${effectiveHours?.close ?? '17:00'} ART`);
  const is24x7Effective = rule
    ? rule.scheduleMode === '24x7' ||
      rule.scheduleMode === '24x7_with_maintenance'
    : apiIs24x7;
  const maintenanceWindows = rule?.maintenanceWindows ?? [];
  const verificationSource =
    rule?.verificationSource ?? 'ComparaDólar API (sin verificación propia)';
  const verifiedAt = rule?.verifiedAt ?? null;

  // 1. Cierre temporal explícito
  if (rule?.temporaryClosures) {
    for (const tc of rule.temporaryClosures) {
      const startMs = Date.parse(tc.startIso);
      const endMs = Date.parse(tc.endIso);
      if (
        Number.isFinite(startMs) &&
        Number.isFinite(endMs) &&
        nowMs >= startMs &&
        nowMs < endMs
      ) {
        return {
          marketStatus: 'temporary_closure',
          hoursLabel,
          hours: effectiveHours,
          is24x7Effective,
          statusReasonEs: tc.reasonEs,
          statusReasonEn: tc.reasonEn,
          availabilityConfidence: 'confirmed',
          verificationSource,
          verifiedAt,
          maintenanceWindows,
        };
      }
    }
  }

  // 2. Ventana de mantenimiento o cierre nocturno programado
  for (const mw of maintenanceWindows) {
    const startMin = parseMinutes(mw.start);
    const endMin = parseMinutes(mw.end);
    if (
      startMin !== null &&
      endMin !== null &&
      isMinuteWithinRange(clock.minutesOfDay, startMin, endMin)
    ) {
      return {
        marketStatus: mw.status ?? 'maintenance',
        hoursLabel,
        hours: effectiveHours,
        is24x7Effective,
        statusReasonEs: mw.reasonEs,
        statusReasonEn: mw.reasonEn,
        availabilityConfidence: rule?.confidenceInWindow ?? 'confirmed',
        verificationSource,
        verifiedAt,
        maintenanceWindows,
      };
    }
  }

  // 3. Feriado nacional para entidades que operan únicamente en días hábiles
  const closedOnHolidays = rule ? rule.closedOnHolidays : !apiIs24x7;
  if (holiday && closedOnHolidays) {
    return {
      marketStatus: 'holiday',
      hoursLabel,
      hours: effectiveHours,
      is24x7Effective,
      statusReasonEs: `Feriado nacional (${holiday.name})`,
      statusReasonEn: `National holiday (${holiday.name})`,
      availabilityConfidence: 'confirmed',
      verificationSource,
      verifiedAt,
      maintenanceWindows,
    };
  }

  // 4. Evaluación por modo horario
  if (is24x7Effective) {
    const inWeekdayDaytime =
      isBusinessDay && !holiday && clock.hour >= 10 && clock.hour < 17;
    const confidence = rule
      ? inWeekdayDaytime
        ? rule.confidenceInBusinessHours
        : rule.confidenceOffHours
      : 'unverified';
    return {
      marketStatus: 'open',
      hoursLabel,
      hours: effectiveHours,
      is24x7Effective: true,
      statusReasonEs: null,
      statusReasonEn: null,
      availabilityConfidence: confidence,
      verificationSource,
      verifiedAt,
      maintenanceWindows,
    };
  }

  const allowsWeekend = rule?.scheduleMode === 'every_day';
  const openMin = parseMinutes(effectiveHours?.open ?? '10:00') ?? 600;
  const closeMin = parseMinutes(effectiveHours?.close ?? '17:00') ?? 1020;

  if (!allowsWeekend && !isBusinessDay) {
    return {
      marketStatus: 'closed',
      hoursLabel,
      hours: effectiveHours,
      is24x7Effective: false,
      statusReasonEs: `Fin de semana (opera ${hoursLabel})`,
      statusReasonEn: `Weekend (open ${hoursLabel})`,
      availabilityConfidence: rule?.confidenceOffHours ?? 'estimated',
      verificationSource,
      verifiedAt,
      maintenanceWindows,
    };
  }

  const isOpenNow = isMinuteWithinRange(clock.minutesOfDay, openMin, closeMin);
  if (!isOpenNow) {
    return {
      marketStatus: 'closed',
      hoursLabel,
      hours: effectiveHours,
      is24x7Effective: false,
      statusReasonEs: `Fuera de horario (${hoursLabel})`,
      statusReasonEn: `Outside hours (${hoursLabel})`,
      availabilityConfidence: rule?.confidenceOffHours ?? 'estimated',
      verificationSource,
      verifiedAt,
      maintenanceWindows,
    };
  }

  return {
    marketStatus: 'open',
    hoursLabel,
    hours: effectiveHours,
    is24x7Effective: false,
    statusReasonEs: null,
    statusReasonEn: null,
    availabilityConfidence: rule?.confidenceInBusinessHours ?? 'estimated',
    verificationSource,
    verifiedAt,
    maintenanceWindows,
  };
}

export function enrichOfficialUsdQuote(params: {
  slug: string;
  rawName: string;
  ask: number;
  bid: number | null;
  isBank: boolean;
  apiIs24x7: boolean;
  apiHours: MarketHours | null;
  conditions?: string | null;
  lastSeenAt: string | null;
  ageSeconds: number | null;
  isStale: boolean;
  url: string | null;
  nowMs?: number;
  holidays?: readonly HolidayEntry[];
}): OfficialUsdQuote {
  const key = params.slug.toLowerCase();
  const rule = VERIFIED_OFFICIAL_USD_RULES[key];
  const tier = classifyQuoteTier({
    slug: key,
    conditions: params.conditions,
  });
  const availability = evaluateOfficialUsdAvailability({
    slug: key,
    apiIs24x7: params.apiIs24x7,
    apiHours: params.apiHours,
    nowMs: params.nowMs,
    holidays: params.holidays,
  });

  return {
    slug: params.slug,
    name: rule?.displayName ?? params.rawName,
    ask: params.ask,
    bid: params.bid,
    isBank: params.isBank,
    is24x7: availability.is24x7Effective,
    hours: availability.hours,
    hoursLabel: availability.hoursLabel,
    marketStatus: availability.marketStatus,
    lastSeenAt: params.lastSeenAt,
    ageSeconds: params.ageSeconds,
    isStale: params.isStale,
    url: params.url,
    quoteTier: tier.quoteTier,
    requiredPlanId: tier.requiredPlanId,
    tierLabelEs: tier.tierLabelEs,
    tierLabelEn: tier.tierLabelEn,
    conditionsEs: rule?.conditionsEs ?? params.conditions ?? null,
    statusReasonEs: availability.statusReasonEs,
    statusReasonEn: availability.statusReasonEn,
    availabilityConfidence: availability.availabilityConfidence,
    verificationSource: availability.verificationSource,
    verifiedAt: availability.verifiedAt,
    hasVerifiedOverride: false,
    maintenanceWindows: availability.maintenanceWindows,
    apiRawAsk: params.ask,
  };
}

function formatSubscriptionPlanLabel(name: string, tierLabel: string): string {
  const cleanName = name.trim();
  const cleanTier = tierLabel.trim();
  const suffix = ` (${cleanTier})`;
  const baseName = cleanName.endsWith(suffix)
    ? cleanName.slice(0, cleanName.length - suffix.length).trim()
    : cleanName;
  if (!cleanTier) return baseName;
  return baseName.toLowerCase().includes(cleanTier.toLowerCase())
    ? baseName
    : `${baseName} — ${cleanTier}`;
}

export function discoverSubscriptionPlans(
  quotes: OfficialUsdQuote[],
  cryptoQuotes: CryptoQuote[] = [],
): SubscriptionPlanOption[] {
  const byId = new Map<string, SubscriptionPlanOption>();
  for (const plan of SUBSCRIPTION_PLANS_CATALOG) {
    byId.set(plan.id, plan);
  }
  for (const q of quotes) {
    if (q.quoteTier === 'subscription' && q.requiredPlanId) {
      if (!byId.has(q.requiredPlanId)) {
        const tierLabelEs = q.tierLabelEs ?? q.requiredPlanId;
        const tierLabelEn = q.tierLabelEn ?? tierLabelEs;
        byId.set(q.requiredPlanId, {
          id: q.requiredPlanId,
          entitySlug: q.slug,
          labelEs: formatSubscriptionPlanLabel(q.name, tierLabelEs),
          labelEn: formatSubscriptionPlanLabel(q.name, tierLabelEn),
        });
      }
    }
  }
  for (const q of cryptoQuotes) {
    if (q.quoteTier === 'subscription' && q.requiredPlanId) {
      if (!byId.has(q.requiredPlanId)) {
        const tierLabelEs = q.tierLabelEs ?? q.requiredPlanId;
        const tierLabelEn = q.tierLabelEn ?? tierLabelEs;
        byId.set(q.requiredPlanId, {
          id: q.requiredPlanId,
          entitySlug: q.slug,
          labelEs: formatSubscriptionPlanLabel(q.name, tierLabelEs),
          labelEn: formatSubscriptionPlanLabel(q.name, tierLabelEn),
        });
      }
    }
  }
  return Array.from(byId.values());
}

export function applyOfficialUsdUserOverrides(
  quotes: OfficialUsdQuote[],
  overrides: Record<string, OfficialUsdUserOverride> | undefined,
): OfficialUsdQuote[] {
  if (!overrides || Object.keys(overrides).length === 0) {
    return quotes;
  }

  return quotes.map((q) => {
    const ov = overrides[q.slug] ?? overrides[q.slug.toLowerCase()];
    if (!ov) return q;

    const nextAsk =
      typeof ov.ask === 'number' && Number.isFinite(ov.ask) && ov.ask > 0
        ? ov.ask
        : q.ask;

    let nextStatus = q.marketStatus;
    let nextReasonEs = q.statusReasonEs ?? null;
    let nextReasonEn = q.statusReasonEn ?? null;

    if (ov.forcedStatus && ov.forcedStatus !== 'auto') {
      nextStatus = ov.forcedStatus;
      if (ov.forcedStatus === 'open') {
        nextReasonEs = ov.note?.trim() || 'Abierto (corrección verificada)';
        nextReasonEn = ov.note?.trim() || 'Open (verified override)';
      } else if (ov.forcedStatus === 'temporary_closure') {
        nextReasonEs = ov.note?.trim() || 'Cierre temporal verificado';
        nextReasonEn = ov.note?.trim() || 'Verified temporary closure';
      } else {
        nextReasonEs = ov.note?.trim() || 'Cerrado (corrección verificada)';
        nextReasonEn = ov.note?.trim() || 'Closed (verified override)';
      }
    } else if (ov.note?.trim()) {
      nextReasonEs = ov.note.trim();
      nextReasonEn = ov.note.trim();
    }

    return {
      ...q,
      apiRawAsk: q.apiRawAsk ?? q.ask,
      ask: nextAsk,
      quoteTier: ov.treatAsNormal ? 'normal' : q.quoteTier,
      requiredPlanId: ov.treatAsNormal ? null : q.requiredPlanId,
      tierLabelEs: ov.treatAsNormal ? 'Normal (corregida)' : q.tierLabelEs,
      tierLabelEn: ov.treatAsNormal ? 'Normal (override)' : q.tierLabelEn,
      marketStatus: nextStatus,
      statusReasonEs: nextReasonEs,
      statusReasonEn: nextReasonEn,
      availabilityConfidence: 'confirmed',
      verificationSource: ov.note?.trim()
        ? `Corrección manual (${ov.note.trim()})`
        : 'Corrección verificada por usuario',
      verifiedAt: ov.updatedAt.slice(0, 10),
      hasVerifiedOverride: true,
    };
  });
}
