export type StablecoinSymbol = 'USDT' | 'USDC';

export type MarketStatus =
  'open' | 'closed' | 'maintenance' | 'holiday' | 'temporary_closure';

export type QuoteTier = 'normal' | 'promotional' | 'subscription';

export type AvailabilityConfidence = 'confirmed' | 'estimated' | 'unverified';

export interface MaintenanceWindow {
  start: string; // HH:MM ART
  end: string; // HH:MM ART
  status?: 'maintenance' | 'closed' | 'temporary_closure';
  reasonEs: string;
  reasonEn: string;
}

export interface HolidayEntry {
  date: string; // YYYY-MM-DD (ART)
  name: string;
  type?: string;
}

export interface OfficialUsdUserOverride {
  slug: string;
  ask?: number | null;
  forcedStatus?: 'auto' | 'open' | 'closed' | 'temporary_closure';
  treatAsNormal?: boolean;
  note?: string;
  updatedAt: string;
}

export type UsdTransferCompatibility = 'direct' | 'p2p' | 'incompatible';

export type CryptoTransferType =
  'same_platform' | 'internal' | 'onchain' | 'incompatible';

export type UsdDepositMethod = 'cbu_ar' | 'p2p' | 'international';

export type ArsWithdrawMethod = 'cvu_cbu' | 'p2p' | 'international';

export interface MarketHours {
  open: string;
  close: string;
}

export interface OfficialUsdQuote {
  slug: string;
  name: string;
  ask: number;
  bid: number | null;
  isBank: boolean;
  is24x7: boolean;
  hours: MarketHours | null;
  hoursLabel: string;
  marketStatus: MarketStatus;
  lastSeenAt: string | null;
  ageSeconds: number | null;
  isStale: boolean;
  url: string | null;
  quoteTier?: QuoteTier;
  requiredPlanId?: string | null;
  tierLabelEs?: string | null;
  tierLabelEn?: string | null;
  conditionsEs?: string | null;
  statusReasonEs?: string | null;
  statusReasonEn?: string | null;
  availabilityConfidence?: AvailabilityConfidence;
  verificationSource?: string | null;
  verifiedAt?: string | null;
  hasVerifiedOverride?: boolean;
  maintenanceWindows?: MaintenanceWindow[];
  apiRawAsk?: number;
}

export interface CryptoQuote {
  slug: string;
  name: string;
  ask: number;
  totalAsk: number;
  bid: number;
  totalBid: number;
  time: number;
  ageSeconds: number | null;
  isStale: boolean;
  isAging: boolean;
  hasLiquidity: boolean;
  usdDepositMethod: UsdDepositMethod;
  arsWithdrawMethod: ArsWithdrawMethod;
  url: string | null;
  quoteTier?: QuoteTier;
  requiredPlanId?: string | null;
  tierLabelEs?: string | null;
  tierLabelEn?: string | null;
  conditionsEs?: string | null;
  isEstimated?: boolean;
  estimatedRateNoteEs?: string | null;
  estimatedRateNoteEn?: string | null;
}

export type FeeDataSource =
  'official_api' | 'criptoya' | 'official_docs' | 'unverified';

export interface UsdtNetworkFee {
  withdraw: number | null;
  time: number;
  depositFee?: number | null;
  withdrawEnabled?: boolean;
  depositEnabled?: boolean;
  minWithdrawUsdt?: number | null;
  minDepositUsdt?: number | null;
  requiresMemo?: boolean;
  memoNoteEs?: string;
  memoNoteEn?: string;
  verified?: boolean;
  source?: FeeDataSource;
  updatedAt?: string | null;
}

export type UsdtFeesMap = Record<string, Record<string, UsdtNetworkFee>>;

export interface NetworkTransferOption {
  network: string;
  label: string;
  withdrawFeeUsdt: number | null;
  depositFeeUsdt: number;
  totalFeeUsdt: number;
  feeArs: number;
  feeCapitalPct: number;
  isBonified: boolean;
  verified: boolean;
  verificationStatus: 'verified_api' | 'verified_docs' | 'unverified';
  requiresMemo: boolean;
  memoNoteEs?: string;
  memoNoteEn?: string;
  minWithdrawUsdt: number | null;
  minDepositUsdt: number | null;
  meetsMinimums: boolean;
  withdrawEnabled: boolean;
  depositEnabled: boolean;
  source: FeeDataSource;
  updatedAt: string | null;
}

export interface SourceHealth {
  ok: boolean;
  status: 'live' | 'cached' | 'stale-fallback' | 'error';
  updatedAt: string | null;
  message?: string;
}

export interface ArbitrageOpportunity {
  id: string;
  stablecoin?: StablecoinSymbol;
  bank: OfficialUsdQuote;
  buyUsdt: CryptoQuote;
  sellUsdt: CryptoQuote;
  capitalArs: number;
  usdAcquired: number;
  usdtAcquiredGross: number;
  withdrawFeeUsdt: number;
  depositFeeUsdt: number;
  totalTransferFeeUsdt: number;
  transferFeePctOfCapital: number;
  usdtNet: number;
  finalArs: number;
  additionalCostsArs: number;
  includedTradingFeesEstArs: number;
  netProfitArs: number;
  profitPct: number;
  usdTransferCompatibility: UsdTransferCompatibility;
  cryptoTransferType: CryptoTransferType;
  transferNetwork: string | null;
  isTransferBonified: boolean;
  isTransferVerified: boolean;
  transferRequiresMemo: boolean;
  transferMemoNoteEs?: string;
  transferMemoNoteEn?: string;
  transferMinWithdrawUsdt: number | null;
  transferMinDepositUsdt: number | null;
  transferMeetsMinimums: boolean;
  transferFeeUpdatedAt: string | null;
  availableNetworks: NetworkTransferOption[];
  hasStaleData: boolean;
  hasClosedMarket: boolean;
  isUserPlanEligible?: boolean;
  isP2pRoute: boolean;
  isOperable: boolean;
  isEstimated?: boolean;
  warnings: string[];
}

export interface ArbitrageFilterOptions {
  capitalArs: number;
  selectedBanks?: string[];
  selectedExchanges?: string[];
  enabledPlans?: string[];
  stablecoins?: StablecoinSymbol[];
  onlyOperableNow?: boolean;
  includeP2p?: boolean;
  includeIncompatible?: boolean;
  maxResults?: number;
}

export type ArbitrageCircuitMode =
  | 'classic'
  | 'direct_crypto'
  | 'bridge_4step'
  | 'direct_swap'
  | 'arq_cbu'
  | 'all';

export interface StablecoinSwapQuote {
  ask: number; // USDT paid to buy 1 USDC
  bid: number; // USDT received when selling 1 USDC
  source: 'binance_spot' | 'fallback';
  updatedAt: string | null;
}

export interface DirectCryptoOpportunity {
  id: string;
  circuitType: 'direct_crypto';
  stablecoin: StablecoinSymbol;
  buyQuote: CryptoQuote;
  sellQuote: CryptoQuote;
  capitalArs: number;
  stableAcquiredGross: number;
  withdrawFeeUsdt: number;
  depositFeeUsdt: number;
  totalTransferFeeUsdt: number;
  transferFeePctOfCapital: number;
  stableNet: number;
  finalArs: number;
  additionalCostsArs: number;
  netProfitArs: number;
  profitPct: number;
  cryptoTransferType: CryptoTransferType;
  transferNetwork: string | null;
  isTransferBonified: boolean;
  isTransferVerified: boolean;
  transferRequiresMemo: boolean;
  transferMemoNoteEs?: string;
  transferMemoNoteEn?: string;
  transferMinWithdrawUsdt: number | null;
  transferMinDepositUsdt: number | null;
  transferMeetsMinimums: boolean;
  transferFeeUpdatedAt: string | null;
  availableNetworks: NetworkTransferOption[];
  hasStaleData: boolean;
  isUserPlanEligible: boolean;
  isP2pRoute: boolean;
  isOperable: boolean;
  isEstimated?: boolean;
  warnings: string[];
}

export interface Bridge4StepOpportunity {
  id: string;
  circuitType: 'bridge_4step';
  fromCoin: StablecoinSymbol;
  toCoin: StablecoinSymbol;
  bank: OfficialUsdQuote;
  buyCrypto: CryptoQuote;
  sellCrypto: CryptoQuote;
  swapVenueSlug: string;
  swapVenueName: string;
  swapVenueUrl: string | null;
  swapMode: 'at_buy' | 'at_sell' | 'via_binance';
  swapRate: number; // output toCoin per 1 input fromCoin BEFORE swapFeeRate
  swapFeeRate: number; // e.g. 0.001 (0.10%) or 0.005 (0.50%)
  swapFeeArs: number;
  capitalArs: number;
  usdAcquired: number;
  fromCoinGross: number;
  leg1TransferType: CryptoTransferType;
  leg1Network: string | null;
  leg1FeeCoins: number;
  leg1RequiresMemo: boolean;
  leg1Verified: boolean;
  amountIntoSwap: number;
  toCoinAfterSwap: number;
  leg2TransferType: CryptoTransferType;
  leg2Network: string | null;
  leg2FeeCoins: number;
  leg2RequiresMemo: boolean;
  leg2Verified: boolean;
  toCoinNet: number;
  finalArs: number;
  networkCostsArs: number;
  additionalCostsArs: number; // networkCostsArs + swapFeeArs
  netProfitArs: number;
  profitPct: number;
  usdTransferCompatibility: UsdTransferCompatibility;
  hasStaleData: boolean;
  hasClosedMarket: boolean;
  isUserPlanEligible: boolean;
  isP2pRoute: boolean;
  isOperable: boolean;
  isEstimated?: boolean;
  warnings: string[];
}

export interface DirectCryptoSwapOpportunity {
  id: string;
  circuitType: 'direct_swap';
  fromCoin: StablecoinSymbol;
  toCoin: StablecoinSymbol;
  buyQuote: CryptoQuote;
  sellQuote: CryptoQuote;
  swapVenueSlug: string;
  swapVenueName: string;
  swapVenueUrl: string | null;
  swapMode: 'at_buy' | 'at_sell' | 'via_binance';
  swapRate: number;
  swapFeeRate: number;
  swapFeeArs: number;
  capitalArs: number;
  fromCoinGross: number;
  leg1TransferType: CryptoTransferType;
  leg1Network: string | null;
  leg1FeeCoins: number;
  leg1RequiresMemo: boolean;
  leg1Verified: boolean;
  amountIntoSwap: number;
  toCoinAfterSwap: number;
  leg2TransferType: CryptoTransferType;
  leg2Network: string | null;
  leg2FeeCoins: number;
  leg2RequiresMemo: boolean;
  leg2Verified: boolean;
  toCoinNet: number;
  finalArs: number;
  networkCostsArs: number;
  additionalCostsArs: number; // networkCostsArs + swapFeeArs
  netProfitArs: number;
  profitPct: number;
  hasStaleData: boolean;
  isUserPlanEligible: boolean;
  isP2pRoute: boolean;
  isOperable: boolean;
  isEstimated?: boolean;
  warnings: string[];
}

export type UnifiedArbitrageItem =
  | { circuitType: 'classic'; opp: ArbitrageOpportunity }
  | { circuitType: 'direct_crypto'; opp: DirectCryptoOpportunity }
  | { circuitType: 'bridge_4step'; opp: Bridge4StepOpportunity }
  | { circuitType: 'direct_swap'; opp: DirectCryptoSwapOpportunity };

export interface MarketSnapshot {
  fetchedAt: string;
  capitalArs: number;
  volumeUsdt: number;
  referenceUsdAsk: number;
  cached: boolean;
  todayHoliday?: HolidayEntry | null;
  stablecoinSwap?: StablecoinSwapQuote | null;
  sources: {
    comparadolar: SourceHealth;
    usdtUsd: SourceHealth;
    usdtArs: SourceHealth;
    usdcUsd?: SourceHealth;
    usdcArs?: SourceHealth;
    fees: SourceHealth;
  };
  officialUsd: OfficialUsdQuote[];
  usdtUsd: CryptoQuote[];
  usdtArs: CryptoQuote[];
  usdcUsd?: CryptoQuote[];
  usdcArs?: CryptoQuote[];
  usdtFees: UsdtFeesMap;
  usdcFees?: UsdtFeesMap;
  opportunities: ArbitrageOpportunity[];
}

/* ---------------- ENTIDADES Y NORMATIVA ---------------- */

export type EntityKind = 'bank' | 'wallet' | 'broker' | 'exchange';

export type LimitStatus =
  'api_live' | 'documented' | 'personalized' | 'not_published';

export type LimitSourceKind = 'api' | 'docs' | 'bcra_normative' | 'unavailable';

export interface LimitField {
  status: LimitStatus;
  valueEs: string;
  valueEn: string;
  shortEs?: string;
  shortEn?: string;
  sourceKind: LimitSourceKind;
}

export interface EntityLimits {
  perOperation: LimitField;
  daily: LimitField;
  weekly: LimitField;
  monthly: LimitField;
  annual: LimitField;
  deposits: LimitField;
  withdrawals: LimitField;
  transfers: LimitField;
  conversions: LimitField;
}

export type EntityOperationType =
  | 'usd_oficial'
  | 'usd_mep_ccl'
  | 'crypto_trade'
  | 'p2p'
  | 'deposit_withdraw'
  | 'transfers';

export type ArcaReportingScope =
  'local_50m' | 'alyc_100m' | 'psav_local_50m' | 'local_rail_50m' | 'offshore';

export interface ArcaReportingInfo {
  scope: ArcaReportingScope;
  monthlyThresholdArs: number | null;
  monthlyShortEs: string;
  monthlyShortEn: string;
  dailyShortEs: string;
  dailyShortEn: string;
  detailEs: string;
  detailEn: string;
}

export interface EntityRecord {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  kind: EntityKind;
  officialUrl: string | null;
  supportedCurrencies: string[];
  supportedOperations: EntityOperationType[];
  arcaReporting: ArcaReportingInfo;
  limits: EntityLimits;
  commissionsEs: string;
  commissionsEn: string;
  networkWithdrawFees?: Record<string, number>;
  hoursLabel: string;
  is24x7: boolean;
  conditionsEs: string;
  conditionsEn: string;
  verificationEs: string;
  verificationEn: string;
  sourceName: string;
  sourceUrl: string | null;
  sourceType: 'official_api' | 'official_docs' | 'aggregator_api';
  updatedAt: string;
  apiEnriched: boolean;
  comparadolarSlugs: string[];
  criptoyaSlugs: string[];
}

export interface RegulatoryRule {
  id: string;
  authority: 'ARCA' | 'BCRA';
  category: 'operational_limit' | 'reporting_threshold';
  titleEs: string;
  titleEn: string;
  summaryEs: string;
  summaryEn: string;
  amountTextEs: string;
  amountTextEn: string;
  noteEs: string;
  noteEn: string;
  sourceUrl: string;
  updatedAt: string;
}

export interface EntitiesCatalogSnapshot {
  fetchedAt: string;
  nextRefreshAt: string;
  cached: boolean;
  refreshIntervalHours: 24;
  uvaValue: number | null;
  uvaDate: string | null;
  entities: EntityRecord[];
  regulations: RegulatoryRule[];
  sources: Record<string, SourceHealth>;
}

/* ---------------- ESTADÍSTICAS REALES Y ESTIMACIÓN ---------------- */

export interface StatsMinAvgMax {
  min: number;
  avg: number;
  max: number;
  count: number;
}

export interface RecordedStatsSample {
  epochMs: number;
  dateAr: string;
  hourAr: number;
  returnNoP2pPct: number | null;
  returnWithP2pPct: number | null;
  usdcReturnNoP2pPct?: number | null;
  usdcReturnWithP2pPct?: number | null;
  usdOficialAsk: StatsMinAvgMax | null;
  usdtUsdAskNoP2p: StatsMinAvgMax | null;
  usdtUsdAskWithP2p: StatsMinAvgMax | null;
  usdtArsBidNoP2p: StatsMinAvgMax | null;
  usdtArsBidWithP2p: StatsMinAvgMax | null;
  usdcUsdAskNoP2p?: StatsMinAvgMax | null;
  usdcUsdAskWithP2p?: StatsMinAvgMax | null;
  usdcArsBidNoP2p?: StatsMinAvgMax | null;
  usdcArsBidWithP2p?: StatsMinAvgMax | null;
}

export interface RecordedDailyStats {
  dateAr: string;
  epochMs: number;
  samplesCount: number;
  isPartialDay?: boolean;
  returnNoP2p: StatsMinAvgMax | null;
  returnWithP2p: StatsMinAvgMax | null;
  usdcReturnNoP2p?: StatsMinAvgMax | null;
  usdcReturnWithP2p?: StatsMinAvgMax | null;
  usdOficialAsk: StatsMinAvgMax | null;
  usdtUsdAskNoP2p: StatsMinAvgMax | null;
  usdtUsdAskWithP2p: StatsMinAvgMax | null;
  usdtArsBidNoP2p: StatsMinAvgMax | null;
  usdtArsBidWithP2p: StatsMinAvgMax | null;
  usdcUsdAskNoP2p?: StatsMinAvgMax | null;
  usdcUsdAskWithP2p?: StatsMinAvgMax | null;
  usdcArsBidNoP2p?: StatsMinAvgMax | null;
  usdcArsBidWithP2p?: StatsMinAvgMax | null;
}

export interface StatsBucketPoint {
  epochMs: number;
  timestamp: string;
  label: string;
  min: number;
  avg: number;
  max: number;
  count: number;
  isPartial?: boolean;
}

export interface ReturnForecast24h {
  hasEnoughData: boolean;
  confidence: 'low' | 'medium' | 'high';
  samplesUsed: number;
  daysUsed: number;
  currentHours: number;
  requiredHours: number;
  expectedMinPct: number | null;
  expectedAvgPct: number | null;
  expectedMaxPct: number | null;
  points: StatsBucketPoint[];
}

export interface StatsRangeSeries {
  hourly24h: StatsBucketPoint[];
  daily30d: StatsBucketPoint[];
}

export interface MarketStatisticsSnapshot {
  fetchedAt: string;
  collectionStatus: {
    samples24hCount: number;
    hours24hCount: number;
    completedDaysCount: number;
    totalDaysCount: number;
    targetDays: 30;
    lastSampleAt: string | null;
    storageMode: 'kv' | 'memory';
  };
  returns: {
    noP2p: {
      hourly24h: StatsBucketPoint[];
      daily30d: StatsBucketPoint[];
      forecast24h: ReturnForecast24h;
    };
    withP2p: {
      hourly24h: StatsBucketPoint[];
      daily30d: StatsBucketPoint[];
      forecast24h: ReturnForecast24h;
    };
  };
  usdcReturns?: {
    noP2p: {
      hourly24h: StatsBucketPoint[];
      daily30d: StatsBucketPoint[];
      forecast24h: ReturnForecast24h;
    };
    withP2p: {
      hourly24h: StatsBucketPoint[];
      daily30d: StatsBucketPoint[];
      forecast24h: ReturnForecast24h;
    };
  };
  prices: {
    usdOficial: StatsRangeSeries;
    usdtUsd: {
      noP2p: StatsRangeSeries;
      withP2p: StatsRangeSeries;
    };
    usdtArs: {
      noP2p: StatsRangeSeries;
      withP2p: StatsRangeSeries;
    };
    usdcUsd?: {
      noP2p: StatsRangeSeries;
      withP2p: StatsRangeSeries;
    };
    usdcArs?: {
      noP2p: StatsRangeSeries;
      withP2p: StatsRangeSeries;
    };
  };
}

export type HistoricalSnapshot = MarketStatisticsSnapshot;

/* ---------------- TOP ENTIDADES MÁS CALIENTES ---------------- */

export type HotEntityRole = 'usd_buy' | 'usdt_buy' | 'usdt_sell';

export type HotEntityCategoryFilter = 'all' | 'banks' | 'exchanges';

export interface HotEntityRankItem {
  rank: number;
  entityId: string;
  name: string;
  kind: EntityKind;
  logoUrl: string | null;
  officialUrl: string | null;
  heatScore: number;
  breakdown: {
    priceScore: number;
    arbitrageScore: number;
    versatilityScore: number;
    availabilityScore: number;
  };
  roles: HotEntityRole[];
  is24x7: boolean;
  isOpenNow: boolean;
  hasStaleOnly: boolean;
  hasLocalFiatRail: boolean;
  isP2pOnly: boolean;
  bestUsdOficialAsk: number | null;
  bestUsdtUsdAsk: number | null;
  bestUsdtArsBid: number | null;
  minWithdrawFeeUsdt: number | null;
  bestRouteProfitPct: number | null;
  topRoutesCount: number;
  bankSlugs: string[];
  exchangeSlugs: string[];
  catalogEntityId: string | null;
}

export interface HotEntitiesRankingResult {
  computedAt: string;
  evaluatedRoutesCount: number;
  usedOffHoursFallback: boolean;
  totalCandidates: number;
  items: HotEntityRankItem[];
}

/* ---------------- ALERTAS POR WHATSAPP ---------------- */

export type WhatsappAlertProvider = 'green_api' | 'callmebot';

export interface GreenApiChatItem {
  id: string;
  name: string;
  isGroup: boolean;
}

export type WhatsappAlertState = 'below' | 'above';

export type WhatsappAlertEventType =
  'crossed_above' | 'step_up' | 'still_above' | 'dropped_below';

export type WhatsappAlertP2pMode = 'with_p2p' | 'without_p2p';

export interface WhatsappAlertPreferences {
  p2pMode: WhatsappAlertP2pMode;
  baseProfitPct: number;
  stepProfitPct: number;
  capitalArs: number;
  quietHoursEnabled: boolean;
  quietStartArt: string; // HH:MM (24h ART)
  quietEndArt: string; // HH:MM (24h ART)
  useMyPlatforms: boolean;
  selectedBanks: string[] | null;
  selectedExchanges: string[] | null;
  enabledPlans: string[];
}

export interface WhatsappAlertSubscriber {
  id: string;
  label: string;
  provider?: WhatsappAlertProvider;
  phone: string;
  apiKey: string;
  greenApiUrl?: string | null;
  greenApiInstanceId?: string | null;
  enabled: boolean;
  createdAt: string;
  preferences?: WhatsappAlertPreferences;
  lastAlertState: WhatsappAlertState;
  lastAlertTier: number | null;
  lastNotifiedAt: string | null;
  lastNotifiedPct: number | null;
  lastEvent: WhatsappAlertEventType | null;
  lastError: string | null;
  aboveSinceAt?: string | null;
}

export interface WhatsappAlertPublicSubscriber {
  id: string;
  label: string;
  provider?: WhatsappAlertProvider;
  isGroupChat?: boolean;
  greenApiInstanceId?: string | null;
  maskedPhone: string;
  maskedApiKey: string;
  enabled: boolean;
  createdAt: string;
  preferences: WhatsappAlertPreferences;
  lastAlertState: WhatsappAlertState;
  lastAlertTier: number | null;
  lastNotifiedAt: string | null;
  lastNotifiedPct: number | null;
  lastEvent: WhatsappAlertEventType | null;
  lastError: string | null;
  aboveSinceAt?: string | null;
}

export interface WhatsappAlertsConfigInfo {
  capitalArs: number;
  baseProfitPct: number;
  stepProfitPct: number;
  includeP2p: boolean;
  checkIntervalMinutes: number;
  reminderIntervalMinutes?: number;
  maxSubscribers: number;
  setupGuideUrl: string;
}

export interface WhatsappAlertsListResponse {
  config: WhatsappAlertsConfigInfo;
  storageMode: 'kv' | 'memory';
  subscribers: WhatsappAlertPublicSubscriber[];
}

export interface WhatsappAlertDecision {
  shouldSend: boolean;
  event: WhatsappAlertEventType | null;
  message: string | null;
  nextState: WhatsappAlertState;
  nextTier: number | null;
  notifiedPct?: number | null;
  nextAboveSinceAt?: string | null;
}
