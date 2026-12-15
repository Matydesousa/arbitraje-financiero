import type { StablecoinSymbol, UsdtFeesMap, UsdtNetworkFee } from './types';

interface NetworkDefinition {
  id: string;
  label: string;
  priority: number;
  aliases: readonly string[];
}

export const NETWORK_DEFINITIONS: readonly NetworkDefinition[] = [
  {
    id: 'TON',
    label: 'TON Network',
    priority: 0,
    aliases: [
      'TON',
      'TONCOIN',
      'TONNETWORK',
      'THEOPENNETWORK',
      'TONJETTON',
      'TON2',
    ],
  },
  {
    id: 'POLYGON',
    label: 'Polygon (POL)',
    priority: 1,
    aliases: [
      'POL',
      'POLYGON',
      'MATIC',
      'POLYGONPOS',
      'MATICPOS',
      'POLPOLYGON',
    ],
  },
  {
    id: 'BSC',
    label: 'BNB Chain (BEP20)',
    priority: 2,
    aliases: [
      'BSC',
      'BNB',
      'BNBCHAIN',
      'BNBSMARTCHAIN',
      'BEP20',
      'BSCBEP20',
      'BINANCESMARTCHAIN',
    ],
  },
  {
    id: 'ARBITRUM',
    label: 'Arbitrum One',
    priority: 3,
    aliases: ['ARB', 'ARB1', 'ARBITRUM', 'ARBITRUMONE', 'ARBITRIUM'],
  },
  {
    id: 'OPTIMISM',
    label: 'Optimism (OP)',
    priority: 4,
    aliases: ['OP', 'OPTIMISM', 'OPMAINNET', 'OPTIMISTICETHEREUM'],
  },
  {
    id: 'PLASMA',
    label: 'Plasma (XPL)',
    priority: 5,
    aliases: ['XPL', 'PLASMA', 'PLASMANETWORK'],
  },
  {
    id: 'SOLANA',
    label: 'Solana (SOL)',
    priority: 6,
    aliases: ['SOL', 'SOLANA', 'SPL', 'SOLSPL'],
  },
  {
    id: 'AVALANCHE',
    label: 'Avalanche C-Chain',
    priority: 7,
    aliases: [
      'AVAX',
      'AVAXC',
      'AVAXCCHAIN',
      'AVALANCHE',
      'AVALANCHEC',
      'AVALANCHECCHAIN',
      'CCHAIN',
    ],
  },
  {
    id: 'BASE',
    label: 'Base',
    priority: 8,
    aliases: ['BASE', 'BASEMAINNET'],
  },
  {
    id: 'APTOS',
    label: 'Aptos (APT)',
    priority: 9,
    aliases: ['APT', 'APTOS'],
  },
  {
    id: 'TRON',
    label: 'Tron (TRC20)',
    priority: 10,
    aliases: ['TRX', 'TRON', 'TRC20', 'TRXTRC20'],
  },
  {
    id: 'ETHEREUM',
    label: 'Ethereum (ERC20)',
    priority: 11,
    aliases: ['ETH', 'ETHEREUM', 'ERC20', 'ETHERC20', 'MAINNET'],
  },
  {
    id: 'ALGORAND',
    label: 'Algorand (ALGO)',
    priority: 12,
    aliases: ['ALGO', 'ALGORAND'],
  },
  {
    id: 'POLKADOT',
    label: 'Polkadot Asset Hub',
    priority: 13,
    aliases: ['DOT', 'POLKADOT', 'STATEMINT', 'ASSETHUBPOLKADOT'],
  },
  {
    id: 'EOS',
    label: 'EOS',
    priority: 14,
    aliases: ['EOS'],
  },
  {
    id: 'NEAR',
    label: 'NEAR Protocol',
    priority: 15,
    aliases: ['NEAR'],
  },
  {
    id: 'CELO',
    label: 'Celo',
    priority: 16,
    aliases: ['CELO'],
  },
  {
    id: 'STELLAR',
    label: 'Stellar (XLM)',
    priority: 17,
    aliases: ['XLM', 'STELLAR', 'STELLARLUMENS'],
  },
  {
    id: 'ZKSYNC',
    label: 'zkSync Era',
    priority: 18,
    aliases: ['ZKSYNC', 'ZKSYNCERA', 'ZKSYNC2'],
  },
  {
    id: 'SUI',
    label: 'Sui',
    priority: 19,
    aliases: ['SUI'],
  },
  {
    id: 'NOBLE',
    label: 'Noble',
    priority: 20,
    aliases: ['NOBLE'],
  },
  {
    id: 'HEDERA',
    label: 'Hedera (HBAR)',
    priority: 21,
    aliases: ['HBAR', 'HEDERA'],
  },
];

const NETWORK_BY_ID = new Map<string, NetworkDefinition>();
const ALIAS_TO_CANONICAL = new Map<string, string>();

function stripAliasNoise(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

for (const def of NETWORK_DEFINITIONS) {
  NETWORK_BY_ID.set(def.id, def);
  ALIAS_TO_CANONICAL.set(stripAliasNoise(def.id), def.id);
  for (const alias of def.aliases) {
    ALIAS_TO_CANONICAL.set(stripAliasNoise(alias), def.id);
  }
}

/**
 * Normalizes any exchange/API network denomination into a canonical uppercase identifier.
 */
export function normalizeNetworkId(raw: string): string {
  if (typeof raw !== 'string') return '';
  const cleaned = stripAliasNoise(raw);
  if (!cleaned) return '';
  const matched = ALIAS_TO_CANONICAL.get(cleaned);
  if (matched) return matched;
  return raw.trim().toUpperCase().replace(/\s+/g, '_');
}

export function getNetworkDisplayLabel(canonicalId: string): string {
  const norm = normalizeNetworkId(canonicalId);
  return NETWORK_BY_ID.get(norm)?.label ?? norm;
}

export function getNetworkPriority(canonicalId: string): number {
  const norm = normalizeNetworkId(canonicalId);
  return NETWORK_BY_ID.get(norm)?.priority ?? 999;
}

/**
 * Strictly parses a fee/minimum value. Never coerces null/undefined/empty strings to 0.
 * Preserves legitimate zero fees (`0`, `"0"`, `"0.00"`).
 */
export function parseFeeNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim().replace(',', '.');
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

interface VerifiedPlatformDocEntry {
  withdraw: number | null;
  depositFee: number;
  withdrawEnabled: boolean;
  depositEnabled: boolean;
  requiresMemo: boolean;
  memoNoteEs?: string;
  memoNoteEn?: string;
  minWithdrawUsdt?: number | null;
  minDepositUsdt?: number | null;
  updatedAt: string;
}

export const FEE_STALE_THRESHOLD_SECONDS = 60 * 24 * 60 * 60; // 60 días

const DOC_VERIFIED_ISO = '2026-12-15T00:00:00.000Z';

const TON_MEMO_ES =
  'La red TON requiere MEMO/comentario en transferencias hacia o desde exchanges custodiales; verificalo antes de enviar.';
const TON_MEMO_EN =
  'TON custodial transfers require a MEMO/comment; verify it in the deposit screen before sending.';

function depositOnlyDocEntry(
  requiresMemo = false,
  depositFee = 0,
): VerifiedPlatformDocEntry {
  return {
    withdraw: null,
    depositFee,
    withdrawEnabled: false,
    depositEnabled: true,
    requiresMemo,
    updatedAt: DOC_VERIFIED_ISO,
  };
}

function twoWayDocEntry(withdraw: number): VerifiedPlatformDocEntry {
  return {
    withdraw,
    depositFee: 0,
    withdrawEnabled: true,
    depositEnabled: true,
    requiresMemo: false,
    updatedAt: DOC_VERIFIED_ISO,
  };
}

const ARQ_USDT_NETWORKS: Record<string, VerifiedPlatformDocEntry> = {
  POLYGON: depositOnlyDocEntry(false, 0),
  TRON: depositOnlyDocEntry(false, 3),
  ETHEREUM: depositOnlyDocEntry(false, 3),
};

const ARQ_USDC_NETWORKS: Record<string, VerifiedPlatformDocEntry> = {
  POLYGON: depositOnlyDocEntry(false, 0),
  ETHEREUM: depositOnlyDocEntry(false, 3),
};

/**
 * Verified USDT network & fee schedules from official platform documentation/panels
 * used when public aggregators omit active promotional networks or emit unverified stubs.
 */
export const VERIFIED_PLATFORM_USDT_NETWORKS: Record<
  string,
  Record<string, VerifiedPlatformDocEntry>
> = {
  fiwind: {
    TON: {
      withdraw: 0,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: true,
      memoNoteEs: TON_MEMO_ES,
      memoNoteEn: TON_MEMO_EN,
      minWithdrawUsdt: 1,
      minDepositUsdt: 1,
      updatedAt: DOC_VERIFIED_ISO,
    },
    BSC: {
      withdraw: 0.5,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    POLYGON: {
      withdraw: 0.5,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    OPTIMISM: {
      withdraw: 0.5,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    ARBITRUM: {
      withdraw: 0.5,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    PLASMA: {
      withdraw: 0.5,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    ETHEREUM: {
      withdraw: 0.52,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    SOLANA: {
      withdraw: 1,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    TRON: {
      withdraw: 3,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
  },
  satoshitango: {
    TON: {
      withdraw: 0.1,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: true,
      memoNoteEs:
        'Verificá el MEMO/comentario asignado por SatoshiTango antes de depositar USDT por red TON.',
      memoNoteEn:
        'Verify the MEMO/comment provided by SatoshiTango before depositing USDT via TON.',
      updatedAt: DOC_VERIFIED_ISO,
    },
    BSC: {
      withdraw: 0,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    POLYGON: {
      withdraw: 0,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    SOLANA: {
      withdraw: 0,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    AVALANCHE: {
      withdraw: 0.5,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    ETHEREUM: {
      withdraw: 2,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
    TRON: {
      withdraw: 8,
      depositFee: 0,
      withdrawEnabled: true,
      depositEnabled: true,
      requiresMemo: false,
      updatedAt: DOC_VERIFIED_ISO,
    },
  },
  dolarapp: ARQ_USDT_NETWORKS,
  arq: ARQ_USDT_NETWORKS,
  ripio: {
    POLYGON: depositOnlyDocEntry(),
    ARBITRUM: depositOnlyDocEntry(),
    BSC: depositOnlyDocEntry(),
    TRON: depositOnlyDocEntry(),
    ETHEREUM: depositOnlyDocEntry(),
  },
  cocoscrypto: {
    POLYGON: depositOnlyDocEntry(),
  },
};

/**
 * Verified USDC network & fee schedules from official platform documentation/panels
 * so USDC loops include ARQ (DolarApp), Ripio, Cocos Crypto, Fiwind, SatoshiTango, Let'sBit and Belo.
 */
export const VERIFIED_PLATFORM_USDC_NETWORKS: Record<
  string,
  Record<string, VerifiedPlatformDocEntry>
> = {
  dolarapp: ARQ_USDC_NETWORKS,
  arq: ARQ_USDC_NETWORKS,
  ripio: {
    POLYGON: depositOnlyDocEntry(),
    ARBITRUM: depositOnlyDocEntry(),
    BSC: depositOnlyDocEntry(),
    ETHEREUM: depositOnlyDocEntry(),
  },
  cocoscrypto: {
    POLYGON: depositOnlyDocEntry(),
  },
  fiwind: {
    POLYGON: twoWayDocEntry(0.5),
    BSC: twoWayDocEntry(0.5),
    ARBITRUM: twoWayDocEntry(0.5),
    OPTIMISM: twoWayDocEntry(0.5),
    BASE: twoWayDocEntry(0.5),
    ETHEREUM: twoWayDocEntry(0.53),
    SOLANA: twoWayDocEntry(1),
  },
  satoshitango: {
    POLYGON: twoWayDocEntry(0),
    BSC: twoWayDocEntry(0),
    ARBITRUM: twoWayDocEntry(0),
    OPTIMISM: twoWayDocEntry(0),
    SOLANA: twoWayDocEntry(0),
    AVALANCHE: twoWayDocEntry(0.5),
    ETHEREUM: twoWayDocEntry(2),
  },
  letsbit: {
    POLYGON: twoWayDocEntry(0.01),
    SOLANA: twoWayDocEntry(0),
    BSC: twoWayDocEntry(0.18),
    ETHEREUM: twoWayDocEntry(1.02),
  },
  belo: {
    POLYGON: twoWayDocEntry(1),
    ARBITRUM: twoWayDocEntry(1),
    OPTIMISM: twoWayDocEntry(1),
    BSC: twoWayDocEntry(1),
    BASE: twoWayDocEntry(1),
    SOLANA: twoWayDocEntry(1),
    ETHEREUM: twoWayDocEntry(2),
  },
};

function choosePreferredFeeEntry(
  current: UsdtNetworkFee | undefined,
  candidate: UsdtNetworkFee,
): UsdtNetworkFee {
  if (!current) return candidate;
  const curVerified = Boolean(current.verified);
  const candVerified = Boolean(candidate.verified);
  if (candVerified !== curVerified) {
    return candVerified ? candidate : current;
  }
  if ((candidate.time ?? 0) > (current.time ?? 0)) {
    return candidate;
  }
  return current;
}

/**
 * Parses `https://criptoya.com/api/fees` records for a given stablecoin (`USDT` or `USDC`)
 * without coercing missing fees to 0.
 */
export function parseCriptoYaCoinFees(
  raw: unknown,
  coin: StablecoinSymbol = 'USDT',
): UsdtFeesMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('Formato inesperado de comisiones de CriptoYa');
  }

  const fees: UsdtFeesMap = {};
  for (const [exchangeSlug, coins] of Object.entries(
    raw as Record<string, unknown>,
  )) {
    if (typeof coins !== 'object' || coins === null) continue;
    const coinMap = (coins as Record<string, unknown>)[coin];
    if (typeof coinMap !== 'object' || coinMap === null) continue;

    const networkFees: Record<string, UsdtNetworkFee> = {};
    for (const [rawNetwork, data] of Object.entries(
      coinMap as Record<string, unknown>,
    )) {
      if (typeof data !== 'object' || data === null) continue;
      const item = data as { withdraw?: unknown; time?: unknown };
      const withdraw = parseFeeNumber(item.withdraw);
      const parsedTime = parseFeeNumber(item.time);
      const time = parsedTime !== null ? Math.floor(parsedTime) : 0;
      const canonical = normalizeNetworkId(rawNetwork);
      if (!canonical) continue;

      const isVerified = withdraw !== null && time > 0;
      const updatedAt = time > 0 ? new Date(time * 1000).toISOString() : null;

      const entry: UsdtNetworkFee = {
        withdraw,
        time,
        depositFee: 0,
        withdrawEnabled: true,
        depositEnabled: true,
        verified: isVerified,
        source: isVerified ? 'criptoya' : 'unverified',
        updatedAt,
      };
      networkFees[canonical] = choosePreferredFeeEntry(
        networkFees[canonical],
        entry,
      );
    }

    if (Object.keys(networkFees).length > 0) {
      fees[exchangeSlug.toLowerCase()] = networkFees;
    }
  }
  return fees;
}

export function parseCriptoYaUsdtFees(raw: unknown): UsdtFeesMap {
  return parseCriptoYaCoinFees(raw, 'USDT');
}

export function parseCriptoYaUsdcFees(raw: unknown): UsdtFeesMap {
  return parseCriptoYaCoinFees(raw, 'USDC');
}

interface KucoinChainRaw {
  chainName?: unknown;
  chainId?: unknown;
  withdrawalMinSize?: unknown;
  depositMinSize?: unknown;
  withdrawalMinFee?: unknown;
  isWithdrawEnabled?: unknown;
  isDepositEnabled?: unknown;
  needTag?: unknown;
}

/**
 * Parses `https://api.kucoin.com/api/v3/currencies/USDT` chains into normalized UsdtNetworkFee map.
 */
export function parseKucoinUsdtChains(
  raw: unknown,
  nowIso = new Date().toISOString(),
): Record<string, UsdtNetworkFee> {
  if (typeof raw !== 'object' || raw === null) return {};
  const data = (raw as { data?: unknown }).data;
  if (typeof data !== 'object' || data === null) return {};
  const chains = (data as { chains?: unknown }).chains;
  if (!Array.isArray(chains)) return {};

  const nowSec =
    Math.floor(Date.parse(nowIso) / 1000) || Math.floor(Date.now() / 1000);
  const result: Record<string, UsdtNetworkFee> = {};

  for (const rawChain of chains as KucoinChainRaw[]) {
    if (typeof rawChain !== 'object' || rawChain === null) continue;
    const rawId =
      typeof rawChain.chainId === 'string' && rawChain.chainId
        ? rawChain.chainId
        : typeof rawChain.chainName === 'string'
          ? rawChain.chainName
          : '';
    const canonical = normalizeNetworkId(rawId);
    if (!canonical) continue;

    const withdrawFee = parseFeeNumber(rawChain.withdrawalMinFee);
    const minWithdraw = parseFeeNumber(rawChain.withdrawalMinSize);
    const minDeposit = parseFeeNumber(rawChain.depositMinSize);
    const withdrawEnabled = rawChain.isWithdrawEnabled !== false;
    const depositEnabled = rawChain.isDepositEnabled !== false;
    const requiresMemo = rawChain.needTag === true;

    const entry: UsdtNetworkFee = {
      withdraw: withdrawFee,
      time: nowSec,
      depositFee: 0,
      withdrawEnabled,
      depositEnabled,
      minWithdrawUsdt: minWithdraw,
      minDepositUsdt: minDeposit,
      requiresMemo,
      verified: withdrawFee !== null,
      source: withdrawFee !== null ? 'official_api' : 'unverified',
      updatedAt: nowIso,
    };

    result[canonical] = choosePreferredFeeEntry(result[canonical], entry);
  }

  return result;
}

interface BitgetChainRaw {
  chain?: unknown;
  needTag?: unknown;
  withdrawable?: unknown;
  rechargeable?: unknown;
  withdrawFee?: unknown;
  extraWithdrawFee?: unknown;
  minDepositAmount?: unknown;
  minWithdrawAmount?: unknown;
}

/**
 * Parses `https://api.bitget.com/api/v2/spot/public/coins?coin=USDT` into normalized UsdtNetworkFee map.
 */
export function parseBitgetUsdtChains(
  raw: unknown,
  nowIso = new Date().toISOString(),
): Record<string, UsdtNetworkFee> {
  if (typeof raw !== 'object' || raw === null) return {};
  const list = (raw as { data?: unknown }).data;
  if (!Array.isArray(list) || list.length === 0) return {};
  const first = list[0] as { chains?: unknown };
  if (!Array.isArray(first?.chains)) return {};

  const nowSec =
    Math.floor(Date.parse(nowIso) / 1000) || Math.floor(Date.now() / 1000);
  const result: Record<string, UsdtNetworkFee> = {};

  for (const rawChain of first.chains as BitgetChainRaw[]) {
    if (typeof rawChain !== 'object' || rawChain === null) continue;
    const rawName = typeof rawChain.chain === 'string' ? rawChain.chain : '';
    const canonical = normalizeNetworkId(rawName);
    if (!canonical) continue;

    const baseWithdraw = parseFeeNumber(rawChain.withdrawFee);
    const extraWithdraw = parseFeeNumber(rawChain.extraWithdrawFee) ?? 0;
    const withdrawFee =
      baseWithdraw !== null
        ? Number((baseWithdraw + extraWithdraw).toFixed(8))
        : null;

    const minWithdraw = parseFeeNumber(rawChain.minWithdrawAmount);
    const minDeposit = parseFeeNumber(rawChain.minDepositAmount);
    const withdrawEnabled = String(rawChain.withdrawable) === 'true';
    const depositEnabled = String(rawChain.rechargeable) === 'true';
    const requiresMemo = String(rawChain.needTag) === 'true';

    const entry: UsdtNetworkFee = {
      withdraw: withdrawFee,
      time: nowSec,
      depositFee: 0,
      withdrawEnabled,
      depositEnabled,
      minWithdrawUsdt: minWithdraw,
      minDepositUsdt: minDeposit,
      requiresMemo,
      verified: withdrawFee !== null,
      source: withdrawFee !== null ? 'official_api' : 'unverified',
      updatedAt: nowIso,
    };

    result[canonical] = choosePreferredFeeEntry(result[canonical], entry);
  }

  return result;
}

function docEntryToNetworkFee(doc: VerifiedPlatformDocEntry): UsdtNetworkFee {
  const epochSec = Math.floor(Date.parse(doc.updatedAt) / 1000) || 0;
  return {
    withdraw: doc.withdraw,
    time: epochSec,
    depositFee: doc.depositFee,
    withdrawEnabled: doc.withdrawEnabled,
    depositEnabled: doc.depositEnabled,
    minWithdrawUsdt: doc.minWithdrawUsdt ?? null,
    minDepositUsdt: doc.minDepositUsdt ?? null,
    requiresMemo: doc.requiresMemo,
    memoNoteEs: doc.memoNoteEs,
    memoNoteEn: doc.memoNoteEn,
    verified: doc.withdraw !== null || doc.depositEnabled,
    source: 'official_docs',
    updatedAt: doc.updatedAt,
  };
}

/**
 * Merges fee sources in strict precedence order:
 * 1. Official unauthenticated exchange APIs (KuCoin, Bitget)
 * 2. Live CriptoYa records (`time > 0` & non-null fee), enriched with doc metadata (memo/minimums)
 * 3. Verified official platform docs (fills missing networks or replaces unverified `time: 0` stubs)
 * 4. Remaining unverified entries flagged as `verified: false`
 */
export function mergeUsdtFeesSources(params: {
  criptoya: UsdtFeesMap;
  officialApis?: Partial<UsdtFeesMap>;
  includeVerifiedDocs?: boolean;
  coin?: StablecoinSymbol;
  nowMs?: number;
}): UsdtFeesMap {
  const {
    criptoya,
    officialApis = {},
    includeVerifiedDocs = true,
    coin = 'USDT',
    nowMs,
  } = params;
  const docCatalog = !includeVerifiedDocs
    ? {}
    : coin === 'USDC'
      ? VERIFIED_PLATFORM_USDC_NETWORKS
      : VERIFIED_PLATFORM_USDT_NETWORKS;
  const nowSec =
    typeof nowMs === 'number' && Number.isFinite(nowMs)
      ? Math.floor(nowMs / 1000)
      : null;
  const merged: UsdtFeesMap = {};

  const slugs = new Set<string>([
    ...Object.keys(criptoya),
    ...Object.keys(officialApis),
    ...Object.keys(docCatalog),
  ]);

  for (const rawSlug of slugs) {
    const slug = rawSlug.toLowerCase();
    const cyMap = criptoya[slug] ?? {};
    const apiMap = officialApis[slug] ?? {};
    const docMap = docCatalog[slug] ?? {};

    const netKeys = new Set<string>([
      ...Object.keys(cyMap),
      ...Object.keys(apiMap),
      ...Object.keys(docMap),
    ]);

    const slugResult: Record<string, UsdtNetworkFee> = {};

    for (const rawNet of netKeys) {
      const canonical = normalizeNetworkId(rawNet);
      if (!canonical) continue;

      const apiEntry = apiMap[rawNet] ?? apiMap[canonical];
      const cyEntry = cyMap[rawNet] ?? cyMap[canonical];
      const docEntry = docMap[canonical];

      if (apiEntry) {
        slugResult[canonical] = {
          ...apiEntry,
          memoNoteEs: apiEntry.memoNoteEs ?? docEntry?.memoNoteEs,
          memoNoteEn: apiEntry.memoNoteEn ?? docEntry?.memoNoteEn,
        };
        continue;
      }

      const cyWithdraw = cyEntry ? parseFeeNumber(cyEntry.withdraw) : null;
      const cyFresh =
        nowSec === null ||
        !cyEntry ||
        (cyEntry.time ?? 0) <= 0 ||
        nowSec - cyEntry.time <= FEE_STALE_THRESHOLD_SECONDS;
      const cyIsLive = Boolean(
        cyEntry && (cyEntry.time ?? 0) > 0 && cyWithdraw !== null && cyFresh,
      );

      if (cyEntry && cyIsLive) {
        const withdrawEnabled =
          cyWithdraw !== null
            ? docEntry?.withdrawEnabled === false
              ? true
              : (docEntry?.withdrawEnabled ?? cyEntry.withdrawEnabled ?? true)
            : (docEntry?.withdrawEnabled ?? cyEntry.withdrawEnabled ?? true);
        slugResult[canonical] = {
          withdraw: cyWithdraw,
          time: cyEntry.time,
          depositFee: docEntry?.depositFee ?? cyEntry.depositFee ?? 0,
          withdrawEnabled,
          depositEnabled:
            docEntry?.depositEnabled ?? cyEntry.depositEnabled ?? true,
          minWithdrawUsdt:
            docEntry?.minWithdrawUsdt ?? cyEntry.minWithdrawUsdt ?? null,
          minDepositUsdt:
            docEntry?.minDepositUsdt ?? cyEntry.minDepositUsdt ?? null,
          requiresMemo: docEntry?.requiresMemo ?? cyEntry.requiresMemo ?? false,
          memoNoteEs: docEntry?.memoNoteEs ?? cyEntry.memoNoteEs,
          memoNoteEn: docEntry?.memoNoteEn ?? cyEntry.memoNoteEn,
          verified: true,
          source: 'criptoya',
          updatedAt:
            cyEntry.updatedAt ??
            (cyEntry.time > 0
              ? new Date(cyEntry.time * 1000).toISOString()
              : null),
        };
        continue;
      }

      if (docEntry) {
        slugResult[canonical] = docEntryToNetworkFee(docEntry);
        continue;
      }

      if (cyEntry) {
        slugResult[canonical] = {
          withdraw: cyWithdraw,
          time: cyEntry.time ?? 0,
          depositFee: cyEntry.depositFee ?? 0,
          withdrawEnabled: cyEntry.withdrawEnabled ?? true,
          depositEnabled: cyEntry.depositEnabled ?? true,
          minWithdrawUsdt: cyEntry.minWithdrawUsdt ?? null,
          minDepositUsdt: cyEntry.minDepositUsdt ?? null,
          requiresMemo: cyEntry.requiresMemo ?? canonical === 'TON',
          memoNoteEs:
            cyEntry.memoNoteEs ??
            (canonical === 'TON' ? TON_MEMO_ES : undefined),
          memoNoteEn:
            cyEntry.memoNoteEn ??
            (canonical === 'TON' ? TON_MEMO_EN : undefined),
          verified: false,
          source: 'unverified',
          updatedAt: cyEntry.updatedAt ?? null,
        };
      }
    }

    if (Object.keys(slugResult).length > 0) {
      merged[slug] = slugResult;
    }
  }

  return merged;
}
