import { resolveCryptoPlanLabel } from './official-usd-rules';
import type { ArsWithdrawMethod, UsdDepositMethod } from './types';

export interface ExchangeMeta {
  slug: string;
  name: string;
  url: string | null;
  usdDepositMethod: UsdDepositMethod;
  arsWithdrawMethod: ArsWithdrawMethod;
  internalGroup?: string;
}

const EXCHANGE_CATALOG: Record<string, Omit<ExchangeMeta, 'slug'>> = {
  fiwind: {
    name: 'Fiwind',
    url: 'https://www.fiwind.io/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
  },
  lemoncash: {
    name: 'Lemon Cash',
    url: 'https://www.lemon.me/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
    internalGroup: 'lemon',
  },
  lemoncashp2p: {
    name: 'Lemon P2P',
    url: 'https://www.lemon.me/',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
    internalGroup: 'lemon',
  },
  belo: {
    name: 'Belo',
    url: 'https://www.belo.app/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
  },
  ripio: {
    name: 'Ripio',
    url: 'https://www.ripio.com/ar/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
    internalGroup: 'ripio',
  },
  ripioexchange: {
    name: 'Ripio Trade',
    url: 'https://trade.ripio.com/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
    internalGroup: 'ripio',
  },
  letsbit: {
    name: "Let'sBit",
    url: 'https://letsbit.io/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
  },
  satoshitango: {
    name: 'SatoshiTango',
    url: 'https://www.satoshitango.com/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
  },
  decrypto: {
    name: 'Decrypto',
    url: 'https://www.decrypto.la/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
  },
  tiendacrypto: {
    name: 'TiendaCrypto',
    url: 'https://tiendacrypto.com/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
  },
  cocoscrypto: {
    name: 'Cocos Crypto',
    url: 'https://cocos.capital/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
  },
  buenbit: {
    name: 'Buenbit',
    url: 'https://buenbit.com/',
    usdDepositMethod: 'cbu_ar',
    arsWithdrawMethod: 'cvu_cbu',
  },
  binancep2p: {
    name: 'Binance P2P',
    url: 'https://p2p.binance.com/',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
    internalGroup: 'binance',
  },
  binance: {
    name: 'Binance',
    url: 'https://www.binance.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'international',
    internalGroup: 'binance',
  },
  bybitp2p: {
    name: 'Bybit P2P',
    url: 'https://www.bybit.com/fiat/trade/otc',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
    internalGroup: 'bybit',
  },
  bybit: {
    name: 'Bybit',
    url: 'https://www.bybit.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'international',
    internalGroup: 'bybit',
  },
  okexp2p: {
    name: 'OKX P2P',
    url: 'https://www.okx.com/p2p-markets',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
    internalGroup: 'okx',
  },
  bitgetp2p: {
    name: 'Bitget P2P',
    url: 'https://www.bitget.com/p2p-trade',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
    internalGroup: 'bitget',
  },
  bitget: {
    name: 'Bitget',
    url: 'https://www.bitget.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'international',
    internalGroup: 'bitget',
  },
  kucoinp2p: {
    name: 'KuCoin P2P',
    url: 'https://www.kucoin.com/otc',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
    internalGroup: 'kucoin',
  },
  kucoin: {
    name: 'KuCoin',
    url: 'https://www.kucoin.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'international',
    internalGroup: 'kucoin',
  },
  bingxp2p: {
    name: 'BingX P2P',
    url: 'https://bingx.com/en/p2p/',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
  },
  mexcp2p: {
    name: 'MEXC P2P',
    url: 'https://otc.mexc.com/',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
    internalGroup: 'mexc',
  },
  mexc: {
    name: 'MEXC',
    url: 'https://www.mexc.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'international',
    internalGroup: 'mexc',
  },
  eldoradop2p: {
    name: 'El Dorado P2P',
    url: 'https://eldorado.io/',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
  },
  huobip2p: {
    name: 'HTX P2P',
    url: 'https://www.htx.com/fiat-crypto/',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
  },
  weexp2p: {
    name: 'WEEX P2P',
    url: 'https://www.weex.com/',
    usdDepositMethod: 'p2p',
    arsWithdrawMethod: 'p2p',
  },
  bitsoalpha: {
    name: 'Bitso Alpha',
    url: 'https://alpha.bitso.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
    internalGroup: 'bitso',
  },
  bitso: {
    name: 'Bitso',
    url: 'https://bitso.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
    internalGroup: 'bitso',
  },
  cryptomktpro: {
    name: 'CryptoMKT Pro',
    url: 'https://www.cryptomkt.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
    internalGroup: 'cryptomkt',
  },
  cryptomkt: {
    name: 'CryptoMKT',
    url: 'https://www.cryptomkt.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
    internalGroup: 'cryptomkt',
  },
  nexo: {
    name: 'Nexo',
    url: 'https://nexo.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'international',
  },
  astropay: {
    name: 'AstroPay',
    url: 'https://www.astropay.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
  },
  vitawallet: {
    name: 'Vita Wallet',
    url: 'https://vitawallet.io/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
  },
  takenos: {
    name: 'Takenos',
    url: 'https://www.takenos.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
  },
  wallbit: {
    name: 'Wallbit',
    url: 'https://wallbit.io/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
  },
  saldo: {
    name: 'SaldoAR',
    url: 'https://saldo.com.ar/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
  },
  xapo: {
    name: 'Xapo Bank',
    url: 'https://www.xapobank.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'international',
  },
  universalcoins: {
    name: 'Universal Coins',
    url: 'https://www.universalcoins.net/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
  },
  banexcoin: {
    name: 'Banexcoin',
    url: 'https://www.banexcoin.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'international',
  },
  peanut: {
    name: 'Peanut',
    url: 'https://www.peanut.me/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
  },
  x4t: {
    name: 'X4T',
    url: 'https://x4t.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'international',
  },
  dolarapp: {
    name: 'ARQ (DolarApp)',
    url: 'https://arqfinance.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
    internalGroup: 'arq',
  },
  arq: {
    name: 'ARQ (DolarApp)',
    url: 'https://arqfinance.com/',
    usdDepositMethod: 'international',
    arsWithdrawMethod: 'cvu_cbu',
    internalGroup: 'arq',
  },
};

export function sanitizeExternalUrl(
  rawUrl: string | undefined | null,
): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.searchParams.get('ref') === 'comparadolar') {
      parsed.searchParams.delete('ref');
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatFallbackExchangeName(slug: string): string {
  return slug
    .replace(/p2p$/i, ' P2P')
    .replace(/exchange$/i, ' Exchange')
    .replace(/alpha$/i, ' Alpha')
    .replace(/pro$/i, ' Pro')
    .replace(/^./, (char) => char.toUpperCase());
}

const PLAN_SUFFIX_PATTERNS = [
  /(?:[-_])(infinite|ultra|pro|vip|black|premium|select)$/i,
  /(infinite|ultra|vip|black|premium|select|pro)$/i,
] as const;

export function resolveBaseExchangeSlug(slug: string): string {
  const key = slug.trim().toLowerCase();
  if (!key || EXCHANGE_CATALOG[key]) return key;
  for (const pattern of PLAN_SUFFIX_PATTERNS) {
    const match = key.match(pattern);
    if (!match) continue;
    const candidate = key.slice(0, key.length - match[0].length);
    if (candidate && EXCHANGE_CATALOG[candidate]) {
      return candidate;
    }
  }
  return key;
}

export function getExchangeMeta(slug: string): ExchangeMeta {
  const key = slug.toLowerCase();
  const known = EXCHANGE_CATALOG[key];
  if (known) {
    return { slug: key, ...known };
  }
  const baseSlug = resolveBaseExchangeSlug(key);
  if (baseSlug !== key && EXCHANGE_CATALOG[baseSlug]) {
    const base = EXCHANGE_CATALOG[baseSlug];
    const planLabel = resolveCryptoPlanLabel(key);
    return {
      slug: key,
      name: planLabel ? `${base.name} (${planLabel.labelEs})` : base.name,
      url: base.url,
      usdDepositMethod: base.usdDepositMethod,
      arsWithdrawMethod: base.arsWithdrawMethod,
      internalGroup: base.internalGroup ?? baseSlug,
    };
  }
  const isP2p = key.endsWith('p2p');
  return {
    slug: key,
    name: formatFallbackExchangeName(key),
    url: null,
    usdDepositMethod: isP2p ? 'p2p' : 'international',
    arsWithdrawMethod: isP2p ? 'p2p' : 'international',
  };
}
