export const PREFS_STORAGE_KEY = 'finanzas-preferences-v1';

export interface UserPreferences {
  capitalArs: number;
  selectedBanks: string[] | null;
  selectedExchanges: string[] | null;
  enabledPlans: string[];
  useMyPlatformsOnly: boolean;
  onlyOperableNow: boolean;
  includeP2p: boolean;
  onlyProfitable: boolean;
  includeIncompatible: boolean;
}

export function parsePreferences(raw: string | null): UserPreferences {
  const defaults: UserPreferences = {
    capitalArs: 1_000_000,
    selectedBanks: null,
    selectedExchanges: null,
    enabledPlans: [],
    useMyPlatformsOnly: true,
    onlyOperableNow: true,
    includeP2p: true,
    onlyProfitable: false,
    includeIncompatible: false,
  };
  try {
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      capitalArs:
        typeof parsed.capitalArs === 'number' &&
        Number.isFinite(parsed.capitalArs) &&
        parsed.capitalArs >= 1000
          ? Math.min(500_000_000, parsed.capitalArs)
          : defaults.capitalArs,
      selectedBanks: Array.isArray(parsed.selectedBanks)
        ? parsed.selectedBanks.filter((v): v is string => typeof v === 'string')
        : null,
      selectedExchanges: Array.isArray(parsed.selectedExchanges)
        ? parsed.selectedExchanges.filter(
            (v): v is string => typeof v === 'string',
          )
        : null,
      enabledPlans: Array.isArray(parsed.enabledPlans)
        ? parsed.enabledPlans.filter((v): v is string => typeof v === 'string')
        : defaults.enabledPlans,
      useMyPlatformsOnly:
        typeof parsed.useMyPlatformsOnly === 'boolean'
          ? parsed.useMyPlatformsOnly
          : defaults.useMyPlatformsOnly,
      onlyOperableNow:
        typeof parsed.onlyOperableNow === 'boolean'
          ? parsed.onlyOperableNow
          : defaults.onlyOperableNow,
      includeP2p:
        typeof parsed.includeP2p === 'boolean'
          ? parsed.includeP2p
          : defaults.includeP2p,
      onlyProfitable:
        typeof parsed.onlyProfitable === 'boolean'
          ? parsed.onlyProfitable
          : defaults.onlyProfitable,
      includeIncompatible:
        typeof parsed.includeIncompatible === 'boolean'
          ? parsed.includeIncompatible
          : defaults.includeIncompatible,
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* Storage opcional. */
  }
}

export function loadPreferences(): UserPreferences {
  try {
    return parsePreferences(localStorage.getItem(PREFS_STORAGE_KEY));
  } catch {
    return parsePreferences(null);
  }
}
