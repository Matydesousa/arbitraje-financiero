import type { StablecoinSymbol } from './types';

const ARS_FORMATTER = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const NUMBER_FORMATTER_2 = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const NUMBER_FORMATTER_4 = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

const BA_DATETIME_FORMATTER = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function formatArs(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return ARS_FORMATTER.format(value);
}

export function formatSignedArs(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const formatted = ARS_FORMATTER.format(Math.abs(value));
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `-${formatted}`;
  return formatted;
}

export function formatUsd(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  const formatted =
    decimals === 4
      ? NUMBER_FORMATTER_4.format(value)
      : NUMBER_FORMATTER_2.format(value);
  return `US$ ${formatted}`;
}

export function formatStablecoin(
  value: number,
  coin: StablecoinSymbol = 'USDT',
  decimals = 2,
): string {
  if (!Number.isFinite(value)) return '—';
  const formatted =
    decimals === 4
      ? NUMBER_FORMATTER_4.format(value)
      : NUMBER_FORMATTER_2.format(value);
  return `${formatted} ${coin}`;
}

export function formatUsdt(value: number, decimals = 2): string {
  return formatStablecoin(value, 'USDT', decimals);
}

export function formatPct(value: number, signed = true): string {
  if (!Number.isFinite(value)) return '—';
  const prefix = signed && value > 0 ? '+' : value < 0 ? '-' : '';
  return `${prefix}${NUMBER_FORMATTER_2.format(Math.abs(value))} %`;
}

export function formatBuenosAiresDateTime(
  input: string | number | Date,
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  return `${BA_DATETIME_FORMATTER.format(date)} ART`;
}

export function formatRelativeAge(ageSeconds: number | null): string {
  if (ageSeconds === null || !Number.isFinite(ageSeconds)) return 'Sin dato';
  const clamped = Math.max(0, Math.round(ageSeconds));
  if (clamped < 60) return `hace ${clamped} s`;
  const mins = Math.floor(clamped / 60);
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `hace ${days} d`;
}

export function parseArgentineNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/[^\d.,]/g, '');
  if (!cleaned) return null;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  let normalized = cleaned;
  if (lastComma !== -1 && lastDot !== -1) {
    // El último separador define decimales; el otro es separador de miles.
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    const afterComma = cleaned.slice(lastComma + 1);
    if (afterComma.length === 3 && !cleaned.includes(',' + afterComma + ',')) {
      normalized = cleaned.replace(/,/g, '');
    } else {
      normalized = cleaned.replace(/,/g, '.');
    }
  } else if (lastDot !== -1) {
    const dotCount = (cleaned.match(/\./g) ?? []).length;
    const afterDot = cleaned.slice(lastDot + 1);
    if (dotCount > 1 || afterDot.length === 3) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

export function parseDecimalInput(
  raw: string,
  options: { allowZero?: boolean; singleSepAsDecimal?: boolean } = {},
): number | null {
  const { allowZero = false, singleSepAsDecimal = true } = options;
  const cleaned = raw.trim().replace(/[^\d.,]/g, '');
  if (!cleaned) return null;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  let normalized = cleaned;
  if (lastComma !== -1 && lastDot !== -1) {
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (lastComma !== -1) {
    const commaCount = (cleaned.match(/,/g) ?? []).length;
    const after = cleaned.slice(lastComma + 1);
    normalized =
      commaCount > 1 || (!singleSepAsDecimal && after.length === 3)
        ? cleaned.replace(/,/g, '')
        : cleaned.replace(/,/g, '.');
  } else if (lastDot !== -1) {
    const dotCount = (cleaned.match(/\./g) ?? []).length;
    const after = cleaned.slice(lastDot + 1);
    if (dotCount > 1 || (!singleSepAsDecimal && after.length === 3)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  if (allowZero ? parsed < 0 : parsed <= 0) return null;
  return parsed;
}
