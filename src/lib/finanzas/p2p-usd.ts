import { getExchangeMeta } from './platforms';
import type { CryptoQuote } from './types';

/**
 * Métodos de pago oficiales en Binance P2P (fiat USD) correspondientes
 * exclusivamente a bancos/transferencias locales en USD de Argentina (CBU/CA USD).
 * Excluye explícitamente billeteras internacionales (Wise, AirTM, Takenos, DolarApp,
 * Prex, Zelle, etc.) y bancos extranjeros homónimos (p. ej. BancoHipotecario SV).
 */
export const AR_LOCAL_USD_PAY_TYPES = [
  'BankArgentina',
  'BancoBrubankNew',
  'SantanderArgentina',
  'NaranjaX',
  'UalaNew',
  'UalaNewest',
  'Reba',
] as const;

const AR_LOCAL_USD_PAY_TYPES_SET = new Set<string>(AR_LOCAL_USD_PAY_TYPES);

export interface BinanceP2pLocalQuote {
  ask: number | null;
  bid: number | null;
  fetchedAtMs: number;
}

interface RawBinanceP2pAdItem {
  adv?: {
    price?: unknown;
    surplusAmount?: unknown;
    minSingleTransAmount?: unknown;
    maxSingleTransAmount?: unknown;
    isTradable?: unknown;
    tradeMethods?: Array<{
      identifier?: unknown;
    }>;
  };
}

interface ParsedLocalAd {
  price: number;
  availCoin: number;
  minUsd: number;
  maxUsd: number;
}

/**
 * Parsea anuncios de Binance P2P (`adv/search`) en `fiat=USD` y filtra
 * únicamente aquellos que aceptan al menos un medio bancario local argentino,
 * calculando el precio real (exacto o ponderado) para el monto objetivo en USD.
 */
export function parseBinanceP2pLocalUsdPrice(
  raw: unknown,
  options: { targetUsdAmount: number; side: 'buy' | 'sell' },
): number | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data) || data.length === 0) return null;

  const targetUsd = Number.isFinite(options.targetUsdAmount)
    ? Math.max(50, options.targetUsdAmount)
    : 1000;

  const ads: ParsedLocalAd[] = [];
  for (const item of data as RawBinanceP2pAdItem[]) {
    const adv = item?.adv;
    if (!adv || adv.isTradable === false) continue;

    const price = Number(adv.price);
    const availCoin = Number(adv.surplusAmount);
    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isFinite(availCoin) ||
      availCoin <= 0
    ) {
      continue;
    }

    const methods = Array.isArray(adv.tradeMethods) ? adv.tradeMethods : [];
    const hasArLocalMethod = methods.some(
      (m) =>
        typeof m?.identifier === 'string' &&
        AR_LOCAL_USD_PAY_TYPES_SET.has(m.identifier),
    );
    if (!hasArLocalMethod) continue;

    const rawMin = Number(adv.minSingleTransAmount);
    const rawMax = Number(adv.maxSingleTransAmount);
    const minUsd = Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0;
    const maxUsd =
      Number.isFinite(rawMax) && rawMax > 0 ? rawMax : availCoin * price;

    ads.push({ price, availCoin, minUsd, maxUsd });
  }

  if (ads.length === 0) return null;

  // Orden natural por mejor precio según lado: BUY más barato primero; SELL más alto primero.
  ads.sort((a, b) =>
    options.side === 'buy' ? a.price - b.price : b.price - a.price,
  );

  // Buscar primero el mejor anuncio cuyo rango [min, max] y liquidez cubran de una vez el monto.
  const singleMatch = ads.find(
    (ad) =>
      targetUsd >= ad.minUsd &&
      targetUsd <= ad.maxUsd &&
      ad.availCoin * ad.price >= targetUsd,
  );
  if (singleMatch) {
    return Number(singleMatch.price.toFixed(4));
  }

  // Si ningún anuncio cubre todo el monto en 1 orden, promediar ponderado sobre los compatibles.
  let remainingUsd = targetUsd;
  let weightedPriceSum = 0;
  let coveredUsd = 0;
  for (const ad of ads) {
    if (remainingUsd <= 0) break;
    if (ad.maxUsd < Math.min(targetUsd, 100)) continue;
    const capUsd = Math.min(ad.availCoin * ad.price, ad.maxUsd);
    if (capUsd <= 0) continue;
    const takeUsd = Math.min(remainingUsd, capUsd);
    weightedPriceSum += takeUsd * ad.price;
    coveredUsd += takeUsd;
    remainingUsd -= takeUsd;
  }
  if (coveredUsd > 0 && remainingUsd <= targetUsd * 0.25) {
    return Number((weightedPriceSum / coveredUsd).toFixed(4));
  }

  // Respaldo: mejor anuncio local con al menos US$ 100 disponibles.
  const fallback = ads.find((ad) => ad.availCoin * ad.price >= 100) ?? ads[0];
  return Number(fallback.price.toFixed(4));
}

function computeLocalCbuMedianAsk(quotes: CryptoQuote[]): number | null {
  const vals = quotes
    .filter(
      (q) =>
        q.usdDepositMethod === 'cbu_ar' &&
        q.hasLiquidity &&
        !q.isStale &&
        q.totalAsk > 0 &&
        Number.isFinite(q.totalAsk),
    )
    .map((q) => q.totalAsk)
    .sort((a, b) => a - b);

  if (vals.length === 0) return null;
  return vals[Math.floor(vals.length / 2)];
}

/**
 * Reemplaza `binancep2p` con el precio real filtrado a bancos locales AR cuando está
 * disponible y protege los cálculos frente a cotizaciones P2P contaminadas con precios de
 * billeteras internacionales (spread invertido o descuento anómalo frente al mercado CBU AR).
 */
export function applyLocalArP2pUsdSanitization(params: {
  quotes: CryptoQuote[];
  binanceLocalArQuote?: BinanceP2pLocalQuote | null;
  nowMs?: number;
}): CryptoQuote[] {
  const { quotes, binanceLocalArQuote, nowMs = Date.now() } = params;
  const verifiedSlugs = new Set<string>();
  const cloned = quotes.map((q) => ({ ...q }));

  if (
    binanceLocalArQuote &&
    typeof binanceLocalArQuote.ask === 'number' &&
    Number.isFinite(binanceLocalArQuote.ask) &&
    binanceLocalArQuote.ask > 0
  ) {
    const ask = Number(binanceLocalArQuote.ask.toFixed(4));
    const idx = cloned.findIndex((q) => q.slug.toLowerCase() === 'binancep2p');
    const existingBid = idx >= 0 ? cloned[idx].totalBid : 0;
    const bid =
      typeof binanceLocalArQuote.bid === 'number' &&
      Number.isFinite(binanceLocalArQuote.bid) &&
      binanceLocalArQuote.bid > 0
        ? Number(binanceLocalArQuote.bid.toFixed(4))
        : existingBid > 0 && existingBid <= ask
          ? existingBid
          : 0;
    const fetchedMs = binanceLocalArQuote.fetchedAtMs || nowMs;
    const meta = getExchangeMeta('binancep2p');
    const nextQuote: CryptoQuote = {
      slug: 'binancep2p',
      name: idx >= 0 ? cloned[idx].name : meta.name,
      ask,
      totalAsk: ask,
      bid,
      totalBid: bid,
      time: Math.floor(fetchedMs / 1000),
      ageSeconds: 0,
      isStale: false,
      isAging: false,
      hasLiquidity: true,
      usdDepositMethod: 'p2p',
      arsWithdrawMethod:
        idx >= 0 ? cloned[idx].arsWithdrawMethod : meta.arsWithdrawMethod,
      url: idx >= 0 ? cloned[idx].url : meta.url,
    };

    if (idx >= 0) {
      cloned[idx] = nextQuote;
    } else {
      cloned.push(nextQuote);
    }
    verifiedSlugs.add('binancep2p');
  }

  const localCbuMedian = computeLocalCbuMedianAsk(cloned);

  for (const quote of cloned) {
    if (quote.usdDepositMethod !== 'p2p') continue;
    if (verifiedSlugs.has(quote.slug.toLowerCase())) continue;

    const hasInvertedSpread =
      quote.totalAsk > 0 &&
      quote.totalBid > 0 &&
      quote.totalAsk < quote.totalBid;
    const hasAnomalousDiscount =
      localCbuMedian !== null &&
      localCbuMedian > 1.03 &&
      quote.totalAsk > 0 &&
      quote.totalAsk < localCbuMedian - 0.025;

    if (hasInvertedSpread || hasAnomalousDiscount) {
      quote.usdDepositMethod = 'international';
    }
  }

  cloned.sort((a, b) => {
    if (a.hasLiquidity !== b.hasLiquidity) return a.hasLiquidity ? -1 : 1;
    return a.totalAsk - b.totalAsk;
  });

  return cloned;
}
