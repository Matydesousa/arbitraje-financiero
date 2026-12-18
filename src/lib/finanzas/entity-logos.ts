import { sanitizeExternalUrl } from './platforms';

const ARGENTINA_DATOS_LOGO_BASE = 'https://api.argentinadatos.com/static/logos';

/**
 * Mapa curado de logos HTTPS verificados por identificador canónico o slug de entidad.
 * Prioriza logos estáticos de ArgentinaDatos, sitios oficiales y favicons de alta resolución.
 */
export const ENTITY_LOGO_URLS: Record<string, string> = {
  // Bancos, billeteras y brokers (ArgentinaDatos)
  astropay: `${ARGENTINA_DATOS_LOGO_BASE}/astropay.png`,
  balanz: `${ARGENTINA_DATOS_LOGO_BASE}/balanz.png`,
  'banco-bica': `${ARGENTINA_DATOS_LOGO_BASE}/banco-bica.svg`,
  'banco-ciudad': `${ARGENTINA_DATOS_LOGO_BASE}/banco-ciudad.png`,
  'banco-columbia': `${ARGENTINA_DATOS_LOGO_BASE}/banco-columbia.svg`,
  'banco-del-sol': `${ARGENTINA_DATOS_LOGO_BASE}/banco-del-sol.svg`,
  'banco-hipotecario': `${ARGENTINA_DATOS_LOGO_BASE}/banco-hipotecario.png`,
  'banco-masventas': `${ARGENTINA_DATOS_LOGO_BASE}/banco-masventas.jpeg`,
  'banco-nacion': `${ARGENTINA_DATOS_LOGO_BASE}/banco-nacion.png`,
  'banco-provincia': `${ARGENTINA_DATOS_LOGO_BASE}/banco-provincia.png`,
  'banco-santa-cruz': `${ARGENTINA_DATOS_LOGO_BASE}/banco-santa-cruz.png`,
  'banco-supervielle': `${ARGENTINA_DATOS_LOGO_BASE}/banco-supervielle.png`,
  'banco-comafi':
    'https://www.google.com/s2/favicons?domain=comafi.com.ar&sz=128',
  'banco-mariva':
    'https://www.google.com/s2/favicons?domain=mariva.com.ar&sz=128',
  'plaza-cambio':
    'https://www.google.com/s2/favicons?domain=plazacambio.com.ar&sz=128',
  'tria-cambio':
    'https://www.google.com/s2/favicons?domain=triacambio.com.ar&sz=128',
  'cambio-andina':
    'https://www.google.com/s2/favicons?domain=cambioandina.com&sz=128',
  bancor: `${ARGENTINA_DATOS_LOGO_BASE}/bancor.svg`,
  brubank: `${ARGENTINA_DATOS_LOGO_BASE}/brubank.png`,
  'brubank-ultra': `${ARGENTINA_DATOS_LOGO_BASE}/brubank.png`,
  cocos: `${ARGENTINA_DATOS_LOGO_BASE}/cocos.png`,
  'cocos-bank': `${ARGENTINA_DATOS_LOGO_BASE}/banco-voii.jpg`,
  cocoscrypto: `${ARGENTINA_DATOS_LOGO_BASE}/cocos-crypto.png`,
  global66: `${ARGENTINA_DATOS_LOGO_BASE}/global66.svg`,
  grabrfi: `${ARGENTINA_DATOS_LOGO_BASE}/grabr.svg`,
  icbc: `${ARGENTINA_DATOS_LOGO_BASE}/banco-icbc.png`,
  plus: `${ARGENTINA_DATOS_LOGO_BASE}/plus.png`,
  'plus-crypto': `${ARGENTINA_DATOS_LOGO_BASE}/plus-crypto.png`,
  pluscrypto: `${ARGENTINA_DATOS_LOGO_BASE}/plus-crypto.png`,
  'plus-inversiones': `${ARGENTINA_DATOS_LOGO_BASE}/plus-inversiones.png`,
  reba: `${ARGENTINA_DATOS_LOGO_BASE}/reba.png`,
  takenos: `${ARGENTINA_DATOS_LOGO_BASE}/takenos.svg`,
  tiendadolar: `${ARGENTINA_DATOS_LOGO_BASE}/tiendadolar.png`,
  uala: `${ARGENTINA_DATOS_LOGO_BASE}/uala.png`,
  'uala-mep': `${ARGENTINA_DATOS_LOGO_BASE}/uala.png`,
  wallbit: `${ARGENTINA_DATOS_LOGO_BASE}/wallbit.png`,
  'wallbit-pro': `${ARGENTINA_DATOS_LOGO_BASE}/wallbit.png`,

  // Billeteras y exchanges cripto (ArgentinaDatos)
  airtm: `${ARGENTINA_DATOS_LOGO_BASE}/airtm.svg`,
  arq: `${ARGENTINA_DATOS_LOGO_BASE}/arq.png`,
  belo: `${ARGENTINA_DATOS_LOGO_BASE}/belo.png`,
  binance: `${ARGENTINA_DATOS_LOGO_BASE}/binance.png`,
  bitget: `${ARGENTINA_DATOS_LOGO_BASE}/bitget.png`,
  buenbit: `${ARGENTINA_DATOS_LOGO_BASE}/buenbit.png`,
  bybit: `${ARGENTINA_DATOS_LOGO_BASE}/bybit.png`,
  caipi: `${ARGENTINA_DATOS_LOGO_BASE}/caipi.png`,
  decrypto: `${ARGENTINA_DATOS_LOGO_BASE}/decrypto.png`,
  dolarapp: `${ARGENTINA_DATOS_LOGO_BASE}/dolarapp.png`,
  fiwind: `${ARGENTINA_DATOS_LOGO_BASE}/fiwind.png`,
  'fiwind-cripto': `${ARGENTINA_DATOS_LOGO_BASE}/fiwind.png`,
  'fiwind-mep': `${ARGENTINA_DATOS_LOGO_BASE}/fiwind.png`,
  kucoin: `${ARGENTINA_DATOS_LOGO_BASE}/kucoin.png`,
  lemoncash: `${ARGENTINA_DATOS_LOGO_BASE}/lemon.png`,
  letsbit: `${ARGENTINA_DATOS_LOGO_BASE}/letsbit.png`,
  nexo: `${ARGENTINA_DATOS_LOGO_BASE}/nexo.png`,
  okx: `${ARGENTINA_DATOS_LOGO_BASE}/okx.png`,
  okexp2p: `${ARGENTINA_DATOS_LOGO_BASE}/okx.png`,
  p2pme: `${ARGENTINA_DATOS_LOGO_BASE}/p2pme.svg`,
  peanut: `${ARGENTINA_DATOS_LOGO_BASE}/peanut.svg`,
  ripio: `${ARGENTINA_DATOS_LOGO_BASE}/ripio.png`,
  saldoar: `${ARGENTINA_DATOS_LOGO_BASE}/saldoar.png`,
  saldo: `${ARGENTINA_DATOS_LOGO_BASE}/saldoar.png`,
  satoshitango: `${ARGENTINA_DATOS_LOGO_BASE}/satoshi-tango.png`,
  tiendacrypto: `${ARGENTINA_DATOS_LOGO_BASE}/tiendacrypto.png`,

  // Íconos oficiales directos de marca
  eluter: 'https://www.eluter.com/brand/elutericon.svg',
  brasilbitcoin: 'https://brasilbitcoin.com.br/images/logo/192.png',
  banexcoin: 'https://www.banexcoin.com/favicon.ico',

  // Favicons de alta resolución verificados (íconos reales de marca)
  bitso: 'https://www.google.com/s2/favicons?domain=bitso.com&sz=128',
  cryptomkt: 'https://www.google.com/s2/favicons?domain=cryptomkt.com&sz=128',
  vitawallet: 'https://www.google.com/s2/favicons?domain=vitawallet.io&sz=128',
  mexc: 'https://www.google.com/s2/favicons?domain=mexc.com&sz=128',
  bingx: 'https://www.google.com/s2/favicons?domain=bingx.com&sz=128',
  htx: 'https://www.google.com/s2/favicons?domain=htx.com&sz=128',
  huobip2p: 'https://www.google.com/s2/favicons?domain=htx.com&sz=128',
  weex: 'https://www.google.com/s2/favicons?domain=weex.com&sz=128',
  kraken: 'https://www.google.com/s2/favicons?domain=kraken.com&sz=128',
  bitfinex: 'https://www.google.com/s2/favicons?domain=bitfinex.com&sz=128',
  xapo: 'https://www.google.com/s2/favicons?domain=xapobank.com&sz=128',
  buda: 'https://www.google.com/s2/favicons?domain=buda.com&sz=128',
  foxbit: 'https://www.google.com/s2/favicons?domain=foxbit.com.br&sz=128',
  berry: 'https://www.google.com/s2/favicons?domain=berryinvesting.com&sz=128',
  vibrant: 'https://www.google.com/s2/favicons?domain=vesseoapp.com&sz=128',
  vesseo: 'https://www.google.com/s2/favicons?domain=vesseoapp.com&sz=128',
  youhodler: 'https://www.google.com/s2/favicons?domain=youhodler.com&sz=128',
  x4t: 'https://www.google.com/s2/favicons?domain=x4t.com&sz=128',
  eldoradop2p: 'https://www.google.com/s2/favicons?domain=eldorado.io&sz=128',
  universalcoins:
    'https://www.google.com/s2/favicons?domain=universalcoins.net&sz=128',
  mercadobitcoin:
    'https://www.google.com/s2/favicons?domain=mercadobitcoin.com.br&sz=128',
  bitcointoyou:
    'https://www.google.com/s2/favicons?domain=bitcointoyou.com&sz=128',
};

/**
 * Construye una URL de favicon de alta resolución a partir del sitio oficial HTTPS.
 */
export function buildFaviconFallbackUrl(
  officialUrl: string | null | undefined,
): string | null {
  const safeOfficial = sanitizeExternalUrl(officialUrl);
  if (!safeOfficial) return null;
  try {
    const host = new URL(safeOfficial).hostname.replace(/^www\./i, '');
    if (!host) return null;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
  } catch {
    return null;
  }
}

function expandCandidateLogoKeys(
  rawKeys: Array<string | null | undefined>,
): string[] {
  const expanded: string[] = [];
  const seen = new Set<string>();
  const push = (val: string) => {
    if (val && !seen.has(val)) {
      seen.add(val);
      expanded.push(val);
    }
  };

  for (const raw of rawKeys) {
    if (!raw) continue;
    const key = raw.trim().toLowerCase();
    if (!key) continue;
    push(key);
    push(
      key.replace(/(p2p|pro|alpha|exchange|-ultra|-pro|-mep|-cripto)$/i, ''),
    );
  }
  return expanded;
}

/**
 * Resuelve el mejor logo HTTPS disponible para una entidad o plataforma.
 */
export function resolveEntityLogoUrl(params: {
  upstreamLogoUrl?: string | null;
  id?: string | null;
  slugs?: string[];
  officialUrl?: string | null;
}): string | null {
  const upstream = sanitizeExternalUrl(params.upstreamLogoUrl);
  if (upstream) return upstream;

  const keys = expandCandidateLogoKeys([params.id, ...(params.slugs ?? [])]);
  for (const key of keys) {
    const mapped = ENTITY_LOGO_URLS[key];
    if (mapped) return mapped;
  }

  return buildFaviconFallbackUrl(params.officialUrl);
}
