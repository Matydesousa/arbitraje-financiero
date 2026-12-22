import { resolveEntityLogoUrl } from './entity-logos';
import { formatArs } from './format';
import {
  formatFallbackExchangeName,
  getExchangeMeta,
  sanitizeExternalUrl,
} from './platforms';
import type {
  ArcaReportingInfo,
  EntityKind,
  EntityLimits,
  EntityOperationType,
  EntityRecord,
  LimitField,
  RegulatoryRule,
  UsdtFeesMap,
} from './types';

const ALYC_IDS = new Set(['balanz']);

const BCRA_FX_OPERATOR_IDS = new Set([
  'plus',
  'tiendadolar',
  'plaza-cambio',
  'tria-cambio',
  'cambio-andina',
]);

const PSAV_LOCAL_IDS = new Set([
  'fiwind',
  'ripio',
  'bitso',
  'buenbit',
  'cryptomkt',
  'letsbit',
  'satoshitango',
  'decrypto',
  'tiendacrypto',
  'cocoscrypto',
  'binance',
  'eluter',
  'universalcoins',
  'saldoar',
  'bybit',
  'okx',
  'bitget',
]);

const LOCAL_RAIL_IDS = new Set([
  'dolarapp',
  'astropay',
  'takenos',
  'wallbit',
  'grabrfi',
  'vitawallet',
  'airtm',
  'peanut',
  'youhodler',
  'berry',
]);

const OFFSHORE_IDS = new Set([
  'xapo',
  'kraken',
  'bitfinex',
  'nexo',
  'mexc',
  'bingx',
  'htx',
  'kucoin',
  'weex',
  'buda',
  'global66',
  'foxbit',
  'brasilbitcoin',
  'mercadobitcoin',
  'bitcointoyou',
  'banexcoin',
  'x4t',
  'vibrant',
  'eldoradop2p',
  'p2pme',
]);

export function buildArcaReporting(
  entityId: string,
  kind: EntityKind,
  hasLocalArs = false,
): ArcaReportingInfo {
  const id = entityId.toLowerCase();

  if (
    ALYC_IDS.has(id) ||
    (kind === 'broker' && !BCRA_FX_OPERATOR_IDS.has(id))
  ) {
    return {
      scope: 'alyc_100m',
      monthlyThresholdArs: 100_000_000,
      monthlyShortEs: '$ 100 M/mes (ALyC)',
      monthlyShortEn: 'ARS 100M/mo (ALyC)',
      dailyShortEs: 'Sin tope diario',
      dailyShortEn: 'No daily cap',
      detailEs:
        'RG 5699/2025 (ALyC): reporte desde $ 100 M/mes en tenencias u operaciones (PH; $ 30 M/mes PJ), sin tope diario. Fondeos desde banco o billetera local computan en el umbral de $ 50 M de esa entidad; no exime impuestos ni controles UIF.',
      detailEn:
        'RG 5699/2025 (Broker): reporting starts at ARS 100M/mo in holdings or volume (Ind.; ARS 30M PJ), with no daily cap. Transfers from a local bank/wallet still count toward that bank’s ARS 50M threshold.',
    };
  }

  if (
    PSAV_LOCAL_IDS.has(id) ||
    (kind === 'exchange' &&
      hasLocalArs &&
      !OFFSHORE_IDS.has(id) &&
      !LOCAL_RAIL_IDS.has(id))
  ) {
    return {
      scope: 'psav_local_50m',
      monthlyThresholdArs: 50_000_000,
      monthlyShortEs: '$ 50 M/mes (PSAV)',
      monthlyShortEn: 'ARS 50M/mo (PSAV)',
      dailyShortEs: 'Sin tope diario',
      dailyShortEn: 'No daily cap',
      detailEs:
        'PSAV con operatoria local (CNV RG 1172/2026, ex RG 994/2024): referencia ARCA desde $ 50 M/mes en ingresos, egresos o saldo (PH; $ 30 M/mes PJ), sin tope diario. No exime Ganancias ni pedidos UIF por montos menores.',
      detailEn:
        'Local crypto/PSAV platform (CNV RG 1172/2026, formerly RG 994/2024): ARCA threshold from ARS 50M/mo across inflows, outflows, or balance (Ind.; ARS 30M PJ), with no daily cap or tax exemption.',
    };
  }

  if (LOCAL_RAIL_IDS.has(id)) {
    return {
      scope: 'local_rail_50m',
      monthlyThresholdArs: 50_000_000,
      monthlyShortEs: '$ 50 M/mes (riel AR)',
      monthlyShortEn: 'ARS 50M/mo (AR rail)',
      dailyShortEs: 'Sin tope diario',
      dailyShortEn: 'No daily cap',
      detailEs:
        'App global con riel ARS local (CBU/CVU/PSP socio): el tramo en pesos computa en el umbral ARCA de $ 50 M/mes (PH; $ 30 M/mes PJ), sin tope diario. No exime impuestos ni respaldo UIF.',
      detailEn:
        'Global wallet with local ARS rails (CBU/CVU partners): ARS flows count toward the ARS 50M/mo ARCA threshold (Ind.; ARS 30M PJ), with no daily cap or tax exemption.',
    };
  }

  if (OFFSHORE_IDS.has(id) || kind === 'exchange') {
    return {
      scope: 'offshore',
      monthlyThresholdArs: null,
      monthlyShortEs: 'No reporta directo (Exterior)',
      monthlyShortEn: 'No direct report (Offshore)',
      dailyShortEs: 'Aplica al banco AR',
      dailyShortEn: 'Applies to AR bank',
      detailEs:
        'Plataforma del exterior sin reporte directo RG 5699/2025. Al ingresar o retirar por banco, PSP o P2P en Argentina, ese tramo sí computa en el tope mensual ($ 50 M) de la cuenta local; aplican residencia fiscal y acuerdos CRS.',
      detailEn:
        'Offshore platform outside direct ARCA RG 5699/2025 reporting. Any fiat flow touching an Argentine bank, PSP, or local P2P rail still counts toward that local entity’s ARS 50M monthly threshold (plus tax residence / CRS).',
    };
  }

  return {
    scope: 'local_50m',
    monthlyThresholdArs: 50_000_000,
    monthlyShortEs: '$ 50 M/mes (PH)',
    monthlyShortEn: 'ARS 50M/mo (Ind.)',
    dailyShortEs: 'Sin tope diario',
    dailyShortEn: 'No daily cap',
    detailEs:
      'RG 5699/2025 (banco/PSP local): reporte desde $ 50 M/mes en ingresos, egresos o saldo (PH; $ 30 M/mes PJ; $ 10 M/mes efectivo; $ 100 M/mes plazos fijos), sin tope diario. Es informativo: no exime impuestos ni evita pedidos UIF.',
    detailEn:
      'RG 5699/2025 (local bank/PSP): reporting from ARS 50M/mo across inflows, outflows, or balance (Ind.; ARS 30M PJ; ARS 10M cash; ARS 100M time deposits), with no daily cap or tax exemption.',
  };
}

function formatCompactArs(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '—';
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    const formatted = millions.toLocaleString('es-AR', {
      maximumFractionDigits: 1,
    });
    return `~$ ${formatted} M ARS`;
  }
  return `~$ ${Math.round(amount).toLocaleString('es-AR')} ARS`;
}

function personalizedField(
  es = 'Personalizado según perfil, ingresos y nivel de verificación (ampliable con respaldo)',
  en = 'Personalized by profile, income, and KYC tier (expandable with proof)',
  shortEs?: string,
  shortEn?: string,
): LimitField {
  return {
    status: 'personalized',
    valueEs: es,
    valueEn: en,
    ...(shortEs ? { shortEs } : {}),
    ...(shortEn ? { shortEn } : {}),
    sourceKind: 'docs',
  };
}

function notPublishedField(
  es = 'No publicado de forma pública por la entidad',
  en = 'Not publicly disclosed by the entity',
  shortEs?: string,
  shortEn?: string,
): LimitField {
  return {
    status: 'not_published',
    valueEs: es,
    valueEn: en,
    ...(shortEs ? { shortEs } : {}),
    ...(shortEn ? { shortEn } : {}),
    sourceKind: 'unavailable',
  };
}

function documentedField(
  es: string,
  en: string,
  sourceKind: 'docs' | 'bcra_normative' = 'docs',
  shortEs?: string,
  shortEn?: string,
): LimitField {
  return {
    status: 'documented',
    valueEs: es,
    valueEn: en,
    ...(shortEs ? { shortEs } : {}),
    ...(shortEn ? { shortEn } : {}),
    sourceKind,
  };
}

function bcraDailyFloorShortEs(uvaValue: number | null): string {
  if (uvaValue && Number.isFinite(uvaValue)) {
    return `${formatCompactArs(15_000 * uvaValue)} · US$ 12.5k`;
  }
  return '15.000 UVAs · US$ 12.500';
}

function bcraDailyFloorShortEn(uvaValue: number | null): string {
  if (uvaValue && Number.isFinite(uvaValue)) {
    const millions = ((15_000 * uvaValue) / 1_000_000).toFixed(1);
    return `~ARS ${millions}M · US$ 12.5k`;
  }
  return '15k UVAs · US$ 12.5k';
}

function defaultLimits(
  kind: EntityKind,
  uvaValue: number | null,
): EntityLimits {
  const uvaFloorArs =
    uvaValue && Number.isFinite(uvaValue)
      ? `Piso mínimo operativo BCRA: 15.000 UVAs (~${formatArs(15_000 * uvaValue)})/día en ARS y US$ 12.500/día por cuenta; ampliable con aviso o según paquete`
      : 'Piso mínimo operativo BCRA: 15.000 UVAs/día en ARS y US$ 12.500/día por cuenta; ampliable con aviso o según paquete';
  const uvaFloorEn =
    uvaValue && Number.isFinite(uvaValue)
      ? `BCRA minimum floor: 15,000 UVAs (~${formatArs(15_000 * uvaValue)})/day in ARS and US$ 12,500/day per account; expandable on notice or by account tier`
      : 'BCRA minimum floor: 15,000 UVAs/day in ARS and US$ 12,500/day per account; expandable on notice or by account tier';
  const dailyBankShortEs = bcraDailyFloorShortEs(uvaValue);
  const dailyBankShortEn = bcraDailyFloorShortEn(uvaValue);

  if (kind === 'bank') {
    return {
      perOperation: personalizedField(
        'Personalizado según paquete y canal (Home Banking / App); ampliable con token o sucursal',
        'Personalized by account tier and channel (Web / App); expandable via token or branch',
      ),
      daily: documentedField(
        uvaFloorArs,
        uvaFloorEn,
        'bcra_normative',
        dailyBankShortEs,
        dailyBankShortEn,
      ),
      weekly: notPublishedField(
        undefined,
        undefined,
        'Sin tope semanal',
        'No weekly cap',
      ),
      monthly: personalizedField(
        'Sin tope mensual fijo del BCRA; sujeto a ingresos declarados y análisis de origen de fondos (ampliable con respaldo)',
        'No fixed BCRA monthly ceiling; based on declared income and source-of-funds review (expandable with proof)',
        'Ilimitado (s/ingresos)',
        'Unlimited (income-backed)',
      ),
      annual: personalizedField(
        'Según capacidad patrimonial y declaración impositiva (ampliable)',
        'Based on declared net worth and tax profile (expandable)',
      ),
      deposits: personalizedField(
        'Recepción por CBU sin tope general; efectivo/cheques según sucursal o cajero',
        'Incoming CBU without fixed cap; cash/check by branch or ATM rules',
      ),
      withdrawals: personalizedField(
        'Extracción por cajero según tarjeta/paquete (ajustable en app); caja con turno/respaldo',
        'ATM limit depends on card/tier (adjustable in app); teller per compliance',
      ),
      transfers: documentedField(
        `${uvaFloorArs}. Varios bancos tradicionales retienen preventivamente a partir de la 2ª transferencia USD en el mes hasta validar origen o motivo`,
        `${uvaFloorEn}. Several traditional banks apply preventive holds starting on the 2nd USD transfer in a calendar month pending origin/purpose review`,
        'bcra_normative',
        dailyBankShortEs,
        dailyBankShortEn,
      ),
      conversions: personalizedField(
        'Compra/venta USD Oficial sujeta a normativa cambiaria BCRA y validación de ingresos',
        'Official USD FX subject to BCRA FX rules and income verification',
      ),
    };
  }

  if (kind === 'wallet') {
    return {
      perOperation: personalizedField(
        'Personalizado según nivel de cuenta y medio de pago (ampliable vía KYC)',
        'Personalized by account tier and payment rail (expandable via KYC)',
      ),
      daily: documentedField(
        `Transferencias CVU/CBU sujetas al piso BCRA de 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día o tope mayor del PSP; ampliable según nivel`,
        `CVU/CBU transfers follow BCRA 15,000 UVA floor${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day or higher PSP cap; expandable by tier`,
        'bcra_normative',
        uvaValue
          ? `${formatCompactArs(15_000 * uvaValue)} (BCRA)`
          : '15.000 UVAs (BCRA)',
        uvaValue
          ? `~ARS ${((15_000 * uvaValue) / 1_000_000).toFixed(1)}M (BCRA)`
          : '15k UVAs (BCRA)',
      ),
      weekly: notPublishedField(),
      monthly: personalizedField(
        'Sin tope operativo mensual fijo del BCRA; sujeto a documentación respaldatoria y perfil KYC (ampliable con comprobantes)',
        'No fixed BCRA monthly ceiling; based on supporting income docs and KYC tier (expandable with proof)',
        'Ilimitado (s/KYC)',
        'Unlimited (per KYC)',
      ),
      annual: notPublishedField(),
      deposits: personalizedField(
        'Personalizado según canal (CVU/CBU, efectivo en redes de cobranza o tarjeta)',
        'Personalized by rail (CVU/CBU, cash network, or card)',
      ),
      withdrawals: personalizedField(
        'Transferencia saliente CVU/CBU según límite diario configurado en la app (ampliable)',
        'Outgoing CVU/CBU per in-app daily transfer limit (expandable)',
      ),
      transfers: documentedField(
        `${uvaFloorArs}. Varios bancos tradicionales retienen preventivamente a partir de la 2ª transferencia USD en el mes hasta validar origen o motivo`,
        `${uvaFloorEn}. Several traditional banks apply preventive holds starting on the 2nd USD transfer in a calendar month pending origin/purpose review`,
        'bcra_normative',
        dailyBankShortEs,
        dailyBankShortEn,
      ),
      conversions: personalizedField(
        'Sujeto a cupo y disponibilidad del proveedor de cambio/cripto integrado',
        'Subject to integrated FX/crypto partner limits and availability',
      ),
    };
  }

  if (kind === 'broker') {
    const bankFloorEs = uvaValue
      ? `Piso banco (~${formatCompactArs(15_000 * uvaValue)})`
      : 'Piso banco (15k UVAs)';
    const bankFloorEn = uvaValue
      ? `Bank floor (~ARS ${((15_000 * uvaValue) / 1_000_000).toFixed(1)}M)`
      : 'Bank floor (15k UVAs)';

    return {
      perOperation: personalizedField(
        'Sin tope mínimo elevado; según orden de mercado y saldo disponible (ampliable según perfil)',
        'Per market order size and settled brokerage balance (expandable by profile)',
      ),
      daily: documentedField(
        `La ALyC no impone tope máximo diario de recepción; el piso inicial de envío lo define tu banco emisor (mín. BCRA 15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''} en ARS y US$ 12.500/día en USD), ampliable con aviso previo y perfil inversor`,
        `Broker sets no fixed daily receiving cap; initial funding floor follows your sending bank (BCRA min 15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''} in ARS and US$ 12,500/day in USD), expandable on notice and investor profile`,
        'docs',
        bankFloorEs,
        bankFloorEn,
      ),
      weekly: notPublishedField(),
      monthly: personalizedField(
        'Sin tope mensual fijo de la ALyC; sujeto a perfil patrimonial y DDJJ de origen de fondos (ampliable presentando ingresos)',
        'No fixed broker monthly cap; governed by net-worth profile and source-of-funds declaration (expandable with income proof)',
        'Ilimitado (s/perfil)',
        'Unlimited (per profile)',
      ),
      annual: personalizedField(
        'Personalizado según perfil tributario declarado ante la ALyC (ampliable)',
        'Personalized by declared tax profile with the broker (expandable)',
      ),
      deposits: documentedField(
        'Desde cuentas bancarias/PSP de igual titularidad (CBU/CVU), sin tope propio de la ALyC',
        'From same-owner bank or PSP accounts (CBU/CVU), no fixed broker cap',
      ),
      withdrawals: documentedField(
        'Hacia cuentas bancarias en ARS o USD de igual titularidad',
        'To same-owner ARS or USD bank accounts',
      ),
      transfers: documentedField(
        'Solo desde/hacia cuentas propias declaradas',
        'Only to/from verified same-owner accounts',
      ),
      conversions: documentedField(
        'Compra/venta de dólar oficial, MEP o CCL según normativa CNV/BCRA vigente',
        'Official, MEP, or CCL USD FX under active CNV/BCRA rules',
      ),
    };
  }

  // Exchange cripto
  return {
    perOperation: personalizedField(
      'Personalizado según libro/par y nivel de verificación KYC (ampliable)',
      'Personalized by order book/pair and KYC level (expandable)',
    ),
    daily: personalizedField(
      'Personalizado según nivel KYC inicial de la plataforma (ampliable presentando respaldo)',
      'Personalized by initial KYC tier (expandable with proof)',
      'Cupo KYC (ampliable)',
      'KYC tier (expandable)',
    ),
    weekly: notPublishedField(),
    monthly: personalizedField(
      'Personalizado según nivel KYC e ingresos declarados (ampliable con documentación)',
      'Personalized by KYC tier and declared income (expandable with docs)',
      'Cupo KYC (ampliable)',
      'KYC tier (expandable)',
    ),
    annual: notPublishedField(),
    deposits: personalizedField(
      'Depósito cripto on-chain sin tope publicado; fiat según nivel KYC',
      'On-chain crypto deposits without public cap; fiat per KYC tier',
    ),
    withdrawals: personalizedField(
      'Retiro cripto sujeto a mínimo de red y tope diario por nivel KYC (ampliable)',
      'Crypto withdrawal subject to network minimum and daily KYC cap (expandable)',
    ),
    transfers: documentedField(
      'Transferencias internas entre usuarios de la plataforma y retiros on-chain',
      'Internal platform transfers and on-chain network withdrawals',
    ),
    conversions: personalizedField(
      'Sujeto a liquidez de mercado y límites por orden',
      'Subject to market liquidity and per-order rules',
    ),
  };
}

interface CuratedEntitySeed {
  id: string;
  name: string;
  kind: EntityKind;
  officialUrl: string;
  sourceName: string;
  sourceUrl: string;
  sourceType: 'official_api' | 'official_docs' | 'aggregator_api';
  currencies: string[];
  operations: EntityOperationType[];
  commissionsEs: string;
  commissionsEn: string;
  conditionsEs: string;
  conditionsEn: string;
  verificationEs: string;
  verificationEn: string;
  hoursLabel?: string;
  is24x7?: boolean;
  comparadolarSlugs?: string[];
  criptoyaSlugs?: string[];
  customLimits?:
    | Partial<EntityLimits>
    | ((uvaValue: number | null) => Partial<EntityLimits>);
}

const CURATED_ENTITIES: CuratedEntitySeed[] = [
  {
    id: 'banco-nacion',
    name: 'Banco Nación (BNA)',
    kind: 'bank',
    officialUrl: 'https://www.bna.com.ar/Personas',
    sourceName: 'Banco de la Nación Argentina · Ayuda y Comisiones',
    sourceUrl: 'https://www.bna.com.ar/Personas/ComisionesYCargos',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Sin comisión explícita en cambio oficial BNA+ (spread incorporado en cotización); transferencias inmediatas sin cargo para personas humanas.',
    commissionsEn:
      'No separate FX fee on BNA+ official USD (spread built into quote); immediate transfers free for individuals.',
    conditionsEs:
      'Caja de ahorro en USD habilitada; operación sujeta a normativa cambiaria BCRA.',
    conditionsEn:
      'USD savings account required; subject to BCRA foreign-exchange rules.',
    verificationEs:
      'DNI argentino, validación biométrica en app BNA+ y CUIL/CUIT.',
    verificationEn:
      'Argentine ID, biometric verification in BNA+ app, and tax ID.',
    is24x7: false,
    hoursLabel: '10:00–15:00 ART',
    comparadolarSlugs: ['banco-nacion'],
    customLimits: (uvaValue) => ({
      transfers: documentedField(
        `Piso BCRA: 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día ARS y US$ 12.500/día USD. Ampliable con anticipación vía Transferencia Inmediata Superior (TIS) en BNA+ o cajeros; múltiples transferencias USD en el mes pueden disparar validación preventiva.`,
        `BCRA floor: 15,000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day ARS & US$ 12,500/day USD. Expandable in advance via Transferencia Inmediata Superior (TIS) in BNA+ or ATM; multiple USD wires in a month may trigger preventive review.`,
        'docs',
        bcraDailyFloorShortEs(uvaValue),
        bcraDailyFloorShortEn(uvaValue),
      ),
    }),
  },
  {
    id: 'banco-provincia',
    name: 'Banco Provincia',
    kind: 'bank',
    officialUrl: 'https://www.bancoprovincia.com.ar/home/',
    sourceName: 'Banco Provincia · Tarifario y Canales Digitales',
    sourceUrl: 'https://www.bancoprovincia.com.ar/web/comisiones',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread cambiario incluido en cotización BIP; transferencias inmediatas gratuitas.',
    commissionsEn:
      'FX spread included in BIP quote; immediate transfers free for individuals.',
    conditionsEs: 'Cuenta en USD activa en Banca Internet Provincia (BIP).',
    conditionsEn: 'Active USD account in Banca Internet Provincia (BIP).',
    verificationEs: 'Identidad bancaria verificada y token de seguridad BIP.',
    verificationEn: 'Verified bank identity and BIP security token.',
    is24x7: false,
    hoursLabel: '08:00–20:00 ART (L–D)',
    comparadolarSlugs: ['banco-provincia'],
    customLimits: (uvaValue) => ({
      transfers: documentedField(
        `En BIP rige piso BCRA (15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día ARS y US$ 12.500/día USD), ajustable y ampliable temporalmente desde Transferencias > Límites. En billetera Cuenta DNI aplican topes ligados a múltiplos de SMVM.`,
        `In BIP, BCRA floor applies (15,000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day ARS & US$ 12,500/day USD), adjustable & temporarily expandable under Transfers > Limits. Cuenta DNI wallet applies SMVM-linked caps.`,
        'docs',
        bcraDailyFloorShortEs(uvaValue),
        bcraDailyFloorShortEn(uvaValue),
      ),
    }),
  },
  {
    id: 'icbc',
    name: 'ICBC Argentina',
    kind: 'bank',
    officialUrl: 'https://www.icbc.com.ar/',
    sourceName: 'ICBC Argentina · Comisiones y Límites',
    sourceUrl: 'https://www.icbc.com.ar/personas/comisiones',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread incluido en cotización Access Banking; transferencias inmediatas sin cargo en cuentas personales.',
    commissionsEn:
      'Spread included in Access Banking FX quote; personal immediate transfers free.',
    conditionsEs: 'Paquete o caja de ahorro en USD y Token móvil activo.',
    conditionsEn: 'USD savings account/package and active mobile token.',
    verificationEs:
      'Alta bancaria presencial o digital con DNI y declaración de ingresos.',
    verificationEn:
      'In-branch or digital onboarding with ID and income declaration.',
    is24x7: false,
    hoursLabel: '10:00–15:00 ART',
    comparadolarSlugs: ['icbc'],
    customLimits: (uvaValue) => ({
      transfers: documentedField(
        `Tope estándar US$ 12.500/día USD y topes dinámicos en ARS visibles en Online Banking; ampliable mediante la opción "Transferencias de alto monto" desde la plataforma digital.`,
        `Standard US$ 12,500/day USD cap and dynamic ARS limits visible in Online Banking; expandable via the "High-amount transfers" option in digital banking.`,
        'docs',
        bcraDailyFloorShortEs(uvaValue),
        bcraDailyFloorShortEn(uvaValue),
      ),
    }),
  },
  {
    id: 'brubank',
    name: 'Brubank',
    kind: 'bank',
    officialUrl: 'https://www.brubank.com/',
    sourceName: 'Centro de Ayuda Brubank · Límites y Dólar',
    sourceUrl: 'https://help.brubank.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread en cotización en app; transferencias CBU sin costo. Cotización preferencial para suscripción Brubank Ultra.',
    commissionsEn:
      'Spread built into in-app FX quote; CBU transfers free. Preferential spread on Brubank Ultra tier.',
    conditionsEs:
      'Dólar oficial habilitado 06:00–00:00 ART (cerrado 00:00–06:00 ART); ComparaDólar publica la cotización Plan Ultra.',
    conditionsEn:
      'Official USD enabled 06:00–00:00 ART (closed 00:00–06:00 ART); ComparaDólar tracks the Ultra tier rate.',
    verificationEs:
      'DNI argentino vigente, selfie biométrica y validación fiscal.',
    verificationEn: 'Valid Argentine ID, biometric selfie, and tax validation.',
    comparadolarSlugs: ['brubank', 'brubank-ultra'],
    is24x7: false,
    hoursLabel: '06:00–00:00 ART',
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Piso mínimo BCRA: 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día en ARS y US$ 12.500/día en USD. Entre cuentas propias (mismo DNI) no rige límite de monto; en cuentas USD nuevas rige espera inicial de 48 h hábiles para transferir saliente. Ampliable vía chat de soporte en app.`,
        `BCRA minimum floor: 15,000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day in ARS and US$ 12,500/day in USD. Same-ID own-account transfers have no amount cap; new USD accounts wait 48 business hours for outgoing wires. Expandable via in-app support.`,
        'bcra_normative',
        bcraDailyFloorShortEs(uvaValue),
        bcraDailyFloorShortEn(uvaValue),
      ),
      deposits: documentedField(
        'Recepción de transferencias en ARS y USD sin límite de monto.',
        'Incoming ARS and USD transfers have no fixed amount cap.',
      ),
      transfers: documentedField(
        `Entre cuentas propias (mismo DNI): sin límite de monto en ARS y USD. Terceros/otra entidad: piso BCRA 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día ARS y US$ 12.500/día USD (ampliable por soporte). Cuentas USD nuevas: espera obligatoria de 48 h hábiles para transferir USD saliente; si arroja "excediste tu límite", aguardar 24 h.`,
        `Same-ID own-account transfers: uncapped in ARS and USD. Third parties/other banks: BCRA floor 15,000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day ARS & US$ 12,500/day USD (expandable via support). New USD accounts: mandatory 48 business-hour wait for outgoing USD wires; if "limit exceeded" appears, wait 24h.`,
        'bcra_normative',
      ),
      conversions: documentedField(
        'Dólar oficial habilitado 06:00–00:00 ART (sin cepo de US$ 200; sujeto a perfil e ingresos). Dólar MEP: sin límite mensual de operaciones, monto mínimo US$ 50/op.',
        'Official USD enabled 06:00–00:00 ART (no US$ 200 cap; subject to income profile). MEP USD: no monthly operation count cap, min US$ 50/tx.',
      ),
    }),
  },
  {
    id: 'uala',
    name: 'Ualá (Uilo)',
    kind: 'bank',
    officialUrl: 'https://www.uala.com.ar/',
    sourceName: 'Centro de Ayuda Ualá · Dólar Oficial y MEP',
    sourceUrl: 'https://www.uala.com.ar/inversiones/comprar-vender-dolares',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'usd_mep_ccl', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread en dólar oficial; en dólar MEP rigen derechos de mercado/ALyC informados al confirmar.',
    commissionsEn:
      'Spread in official USD; MEP USD includes market/broker fees shown at confirmation.',
    conditionsEs:
      'Caja de ahorro en USD vía Uilo (banco del grupo); mantenimiento nocturno diario 02:00–04:00 ART; no realiza transferencias USD al exterior.',
    conditionsEn:
      'USD savings account via Uilo bank; daily maintenance window 02:00–04:00 ART; international USD wires not supported.',
    verificationEs: 'DNI argentino, biometría facial y declaración de licitud.',
    verificationEn:
      'Argentine ID, facial biometrics, and compliance declaration.',
    is24x7: false,
    hoursLabel: '24/7 (mant. 02:00–04:00 ART)',
    comparadolarSlugs: ['uala', 'uala-mep'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `CVU/CBU para mayores sin tope fijo restrictivo de sistema (piso BCRA 15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día y US$ 12.500/día en USD); cuentas de menores (13–17 años) limitadas a 3 SMVM/mes. Ampliable según validación de ingresos.`,
        `Adult CVU/CBU transfers apply BCRA floor (15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day & US$ 12,500/day USD); youth accounts (13–17) capped at 3 minimum wages/month. Expandable with income verification.`,
        'bcra_normative',
        bcraDailyFloorShortEs(uvaValue),
        bcraDailyFloorShortEn(uvaValue),
      ),
      transfers: documentedField(
        `Transferencias locales hasta piso BCRA (15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día ARS y US$ 12.500/día USD). Mantenimiento nocturno diario 02:00–04:00 ART; no realiza transferencias USD al exterior.`,
        `Local transfers follow BCRA floor (15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day ARS & US$ 12,500/day USD). Daily maintenance 02:00–04:00 ART; international USD wires not supported.`,
        'bcra_normative',
      ),
      conversions: documentedField(
        'Compra/venta de dólar oficial y MEP sujeta a mantenimiento diario 02:00–04:00 ART y normativa BCRA/CNV vigente.',
        'Official and MEP USD trading subject to daily 02:00–04:00 ART maintenance and active BCRA/CNV rules.',
      ),
    }),
  },
  {
    id: 'cocos-bank',
    name: 'Cocos Bank (Banco Voii / Cocos)',
    kind: 'bank',
    officialUrl: 'https://cocos.capital/',
    sourceName: 'Centro de Ayuda Cocos · Cuentas y Dólar',
    sourceUrl: 'https://ayuda.cocos.capital/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'usd_mep_ccl', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Operación digital sin mantenimiento básico; spread incluido en cotización.',
    commissionsEn:
      'Digital account without basic maintenance fee; spread built into quote.',
    conditionsEs:
      'Integrado con Cocos Capital para dólar oficial y operatoria bursátil.',
    conditionsEn:
      'Integrated with Cocos Capital for official USD and brokerage operations.',
    verificationEs: 'DNI, validación biométrica y perfil de inversor.',
    verificationEn: 'ID, biometric verification, and investor profile.',
    is24x7: false,
    hoursLabel: '24/7 (no verif. nocturno)',
    comparadolarSlugs: ['cocos-bank', 'cocos'],
    customLimits: (uvaValue) => ({
      deposits: documentedField(
        `Fondeo en ARS o USD exclusivamente desde cuentas bancarias de la misma titularidad (mismo CUIT); aplica el tope del banco emisor (piso BCRA 15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día ARS y US$ 12.500/día USD).`,
        `ARS/USD deposits only from same-owner bank accounts (same CUIT); sending bank cap applies (BCRA floor 15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day ARS & US$ 12,500/day USD).`,
      ),
      withdrawals: documentedField(
        'Sin monto máximo impuesto por Cocos para retirar USD o ARS a cuenta bancaria propia (mismo CUIT); verificar topes diarios/mensuales del banco receptor.',
        'No maximum withdrawal cap imposed by Cocos to same-owner bank accounts (same CUIT); verify receiving bank daily/monthly caps.',
      ),
      transfers: documentedField(
        'Solo hacia/desde cuentas bancarias de igual titularidad (mismo CUIT). Tarjeta Cocos limitada a US$ 4.000 cada 24 h móviles en consumos/pagos.',
        'Same-CUIT bank accounts only. Cocos Card capped at US$ 4,000 per rolling 24h window for purchases/payments.',
      ),
      conversions: documentedField(
        'Sin monto máximo o mínimo fijo predefinido por Cocos para compra de USD oficial o MEP (MEP 24/7); aplica restricción cruzada oficial ↔ MEP (90 días) y perfil inversor.',
        'No fixed max/min amount set by Cocos for official or MEP USD (MEP 24/7); 90-day cross-restriction and investor profile apply.',
      ),
    }),
  },
  {
    id: 'banco-ciudad',
    name: 'Banco Ciudad',
    kind: 'bank',
    officialUrl: 'https://www.bancociudad.com.ar/',
    sourceName: 'Banco Ciudad · Comisiones Personas',
    sourceUrl:
      'https://www.bancociudad.com.ar/institucional/personas/Comisiones',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread cambiario en Home Banking; transferencias inmediatas sin cargo.',
    commissionsEn: 'FX spread in Home Banking; immediate transfers free.',
    conditionsEs: 'Cuenta en USD habilitada y clave Ciudad.',
    conditionsEn: 'Enabled USD account and Ciudad credentials.',
    verificationEs: 'Alta presencial o digital con DNI.',
    verificationEn: 'In-branch or digital KYC with ID.',
    is24x7: false,
    hoursLabel: '10:00–15:00 ART',
    comparadolarSlugs: ['banco-ciudad'],
    customLimits: (uvaValue) => ({
      transfers: documentedField(
        `Alineado al piso BCRA (15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día ARS y US$ 12.500/día USD). Permite "Aumento de Límite Temporal" por 24 h desde Transferencias en App/Home Banking o cajero ("Transf. Montos superiores").`,
        `Aligned with BCRA floor (15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day ARS & US$ 12,500/day USD). Supports 24h Temporary Limit Increase in App/Home Banking Transfers or ATM.`,
        'docs',
        bcraDailyFloorShortEs(uvaValue),
        bcraDailyFloorShortEn(uvaValue),
      ),
    }),
  },
  {
    id: 'banco-hipotecario',
    name: 'Banco Hipotecario',
    kind: 'bank',
    officialUrl: 'https://www.hipotecario.com.ar/',
    sourceName: 'Banco Hipotecario · Comisiones',
    sourceUrl: 'https://www.hipotecario.com.ar/personas/comisiones/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread en cotización Búho Banking; transferencias sin cargo.',
    commissionsEn: 'FX spread in Búho Banking; transfers free.',
    conditionsEs: 'Caja de ahorro en dólares activa.',
    conditionsEn: 'Active USD savings account.',
    verificationEs: 'DNI y alta bancaria verificada.',
    verificationEn: 'ID and verified bank onboarding.',
    is24x7: false,
    hoursLabel: '06:00–21:00 ART',
    comparadolarSlugs: ['banco-hipotecario'],
  },
  {
    id: 'banco-supervielle',
    name: 'Banco Supervielle',
    kind: 'bank',
    officialUrl: 'https://www.supervielle.com.ar/',
    sourceName: 'Banco Supervielle · Tarifario',
    sourceUrl: 'https://www.supervielle.com.ar/personas/comisiones',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread cambiario en Online Banking; transferencias CBU gratuitas.',
    commissionsEn: 'FX spread in Online Banking; CBU transfers free.',
    conditionsEs: 'Cuenta en USD habilitada.',
    conditionsEn: 'Enabled USD account.',
    verificationEs: 'DNI y validación biométrica.',
    verificationEn: 'ID and biometric validation.',
    comparadolarSlugs: ['banco-supervielle'],
  },
  {
    id: 'banco-del-sol',
    name: 'Banco del Sol',
    kind: 'bank',
    officialUrl: 'https://www.bancodelsol.com/',
    sourceName: 'Banco del Sol · Centro de Ayuda',
    sourceUrl: 'https://ayuda.bancodelsol.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Sin costo de apertura ni transferencias; spread en cambio oficial.',
    commissionsEn: 'No opening or transfer fee; spread on official USD FX.',
    conditionsEs:
      'Banco digital regulado por BCRA; horario cambiario 10:00–15:00 ART.',
    conditionsEn: 'BCRA-regulated digital bank; FX hours 10:00–15:00 ART.',
    verificationEs: 'DNI argentino vigente y selfie biométrica.',
    verificationEn: 'Valid Argentine ID and biometric selfie.',
    is24x7: false,
    hoursLabel: '10:00–15:00 ART',
    comparadolarSlugs: ['banco-del-sol'],
    customLimits: {
      daily: documentedField(
        'Transferencias diarias en ARS según segmento: Classic hasta $ 33.000.000/día · Elite hasta $ 36.000.000/día · Elite Plus hasta $ 40.000.000/día. En dólares (USD): tope base BCRA de US$ 12.500/día (ampliable vía chat o WhatsApp).',
        'Daily ARS transfers by tier: Classic up to ARS 33,000,000/day · Elite up to ARS 36,000,000/day · Elite Plus up to ARS 40,000,000/day. USD transfers follow US$ 12,500/day BCRA floor (expandable via in-app chat or WhatsApp).',
        'docs',
        '$ 33M–40M · US$ 12.5k',
        'ARS 33M–40M · US$ 12.5k',
      ),
      transfers: documentedField(
        'ARS diario: Classic $ 33 M · Elite $ 36 M · Elite Plus $ 40 M. USD diario: US$ 12.500/día (ampliable de forma temporal por chat en app o WhatsApp oficial).',
        'Daily ARS: Classic ARS 33M · Elite ARS 36M · Elite Plus ARS 40M. Daily USD: US$ 12,500/day (temporarily expandable via in-app chat or official WhatsApp).',
      ),
      conversions: documentedField(
        'Compra/venta de dólar oficial en horario cambiario 10:00–15:00 ART (sin cepo fijo de US$ 200; sujeta a perfil e ingresos declarados).',
        'Official USD FX during 10:00–15:00 ART market hours (no US$ 200 cap; subject to declared income profile).',
      ),
    },
  },
  {
    id: 'bancor',
    name: 'Bancor (Banco de Córdoba)',
    kind: 'bank',
    officialUrl: 'https://www.bancor.com.ar/',
    sourceName: 'Bancor · Comisiones y Canales',
    sourceUrl: 'https://www.bancor.com.ar/personas/comisiones/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spread en BANCON; transferencias inmediatas gratuitas.',
    commissionsEn: 'FX spread in BANCON; immediate transfers free.',
    conditionsEs: 'Cuenta en USD en BANCON.',
    conditionsEn: 'Active USD account in BANCON.',
    verificationEs: 'DNI y alta bancaria.',
    verificationEn: 'ID and bank KYC.',
    comparadolarSlugs: ['bancor'],
  },
  {
    id: 'banco-bica',
    name: 'Banco Bica',
    kind: 'bank',
    officialUrl: 'https://www.bancobica.com.ar/',
    sourceName: 'Banco Bica · Información al Usuario Financiero',
    sourceUrl: 'https://www.bancobica.com.ar/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spread cambiario publicado por el banco.',
    commissionsEn: 'FX spread published by the bank.',
    conditionsEs: 'Cuenta en USD habilitada.',
    conditionsEn: 'Enabled USD account.',
    verificationEs: 'Alta bancaria con DNI y documentación de ingresos.',
    verificationEn: 'Bank KYC with ID and income documentation.',
    comparadolarSlugs: ['banco-bica'],
  },
  {
    id: 'banco-columbia',
    name: 'Banco Columbia',
    kind: 'bank',
    officialUrl: 'https://www.bancocolumbia.com.ar/',
    sourceName: 'Banco Columbia · Comisiones',
    sourceUrl: 'https://www.bancocolumbia.com.ar/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spread cambiario en banca online.',
    commissionsEn: 'FX spread in online banking.',
    conditionsEs: 'Cuenta en USD activa.',
    conditionsEn: 'Active USD account.',
    verificationEs: 'Alta bancaria con DNI.',
    verificationEn: 'Bank KYC with ID.',
    comparadolarSlugs: ['banco-columbia'],
  },
  {
    id: 'banco-masventas',
    name: 'Banco Masventas',
    kind: 'bank',
    officialUrl: 'https://www.bancomasventas.com.ar/',
    sourceName: 'Banco Masventas · Cotizaciones',
    sourceUrl: 'https://www.bancomasventas.com.ar/cotizaciones',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spread cambiario publicado en su sitio oficial.',
    commissionsEn: 'FX spread published on its official website.',
    conditionsEs: 'Horario cambiario 10:00–16:00 ART.',
    conditionsEn: 'FX hours 10:00–16:00 ART.',
    verificationEs: 'Alta bancaria presencial/digital.',
    verificationEn: 'Bank KYC verification.',
    is24x7: false,
    hoursLabel: '10:00–16:00 ART',
    comparadolarSlugs: ['banco-masventas'],
  },
  {
    id: 'banco-santa-cruz',
    name: 'Banco Santa Cruz',
    kind: 'bank',
    officialUrl: 'https://www.bancosantacruz.com/',
    sourceName: 'Banco Santa Cruz · Usuario Financiero',
    sourceUrl:
      'https://www.bancosantacruz.com/atencion-al-usuario-de-servicios-financieros',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spread cambiario en Home Banking.',
    commissionsEn: 'FX spread in Home Banking.',
    conditionsEs: 'Caja de ahorro en USD habilitada.',
    conditionsEn: 'Enabled USD savings account.',
    verificationEs: 'DNI y validación bancaria.',
    verificationEn: 'ID and bank KYC.',
    comparadolarSlugs: ['banco-santa-cruz'],
  },
  {
    id: 'banco-comafi',
    name: 'Banco Comafi',
    kind: 'bank',
    officialUrl: 'https://www.comafi.com.ar/',
    sourceName: 'Banco Comafi · Personas y Tipo de Cambio',
    sourceUrl: 'https://www.comafi.com.ar/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread cambiario en Home Banking; transferencias electrónicas en ARS y USD entre cuentas sin cargo.',
    commissionsEn:
      'FX spread in Online Banking; electronic ARS and USD transfers free for retail accounts.',
    conditionsEs:
      'Entidad bancaria regulada por BCRA con caja de ahorro en USD habilitada; operación digital en días hábiles.',
    conditionsEn:
      'BCRA-regulated bank with an active USD savings account; digital FX trading on business days.',
    verificationEs: 'Alta bancaria, DNI y validación de ingresos según perfil.',
    verificationEn: 'Bank onboarding, ID, and income validation per profile.',
    is24x7: false,
    hoursLabel: '10:00–17:00 ART (hábiles)',
    comparadolarSlugs: ['banco-comafi'],
  },
  {
    id: 'banco-mariva',
    name: 'Banco Mariva',
    kind: 'bank',
    officialUrl: 'https://www.mariva.com.ar/',
    sourceName: 'Banco Mariva · Tipo de Cambio',
    sourceUrl: 'https://www.mariva.com.ar/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread cambiario en banca digital y mesa cambiaria; transferencias bancarias sin cargo según segmento.',
    commissionsEn:
      'FX spread in digital banking; bank transfers free depending on account tier.',
    conditionsEs:
      'Banco comercial regulado por BCRA; requiere caja de ahorro USD y perfil comercial/financiero habilitado.',
    conditionsEn:
      'BCRA-regulated commercial bank; requires active USD account and KYC compliance.',
    verificationEs: 'Alta bancaria y documentación patrimonial/ingresos.',
    verificationEn: 'Bank onboarding and source-of-funds verification.',
    is24x7: false,
    hoursLabel: '10:00–17:00 ART (hábiles)',
    comparadolarSlugs: ['banco-mariva'],
  },
  {
    id: 'plaza-cambio',
    name: 'Plaza Cambio',
    kind: 'broker',
    officialUrl: 'https://plazacambio.com.ar/',
    sourceName: 'Plaza Cambio · Agencia de Cambio BCRA',
    sourceUrl: 'https://plazacambio.com.ar/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spread incluido en la cotización publicada.',
    commissionsEn: 'FX spread included in the published quote.',
    conditionsEs:
      'Agencia de cambio regulada por BCRA; opera en días hábiles desde cuentas bancarias propias en ARS y USD (mismo CUIT).',
    conditionsEn:
      'BCRA-regulated FX agency; operates on business days using same-CUIT ARS and USD bank accounts.',
    verificationEs: 'DNI, biometría y respaldo de origen de fondos.',
    verificationEn: 'ID, biometrics, and source-of-funds verification.',
    is24x7: false,
    hoursLabel: '10:00–17:00 ART (hábiles)',
    comparadolarSlugs: ['plaza-cambio'],
  },
  {
    id: 'tria-cambio',
    name: 'Tria Cambio',
    kind: 'broker',
    officialUrl: 'https://www.triacambio.com.ar/',
    sourceName: 'Tria Cambio · Agencia de Cambio BCRA',
    sourceUrl: 'https://www.triacambio.com.ar/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spread cambiario incluido en cotización directa.',
    commissionsEn: 'FX spread included in the published quote.',
    conditionsEs:
      'Agencia de cambio regulada por BCRA; opera en días hábiles con cuentas bancarias en ARS y USD de igual titularidad.',
    conditionsEn:
      'BCRA-regulated FX agency; business-day operations via same-owner ARS and USD bank accounts.',
    verificationEs: 'DNI, selfie biométrica y validación de ingresos.',
    verificationEn: 'ID, biometric selfie, and income verification.',
    is24x7: false,
    hoursLabel: '10:00–17:00 ART (hábiles)',
    comparadolarSlugs: ['tria-cambio'],
  },
  {
    id: 'cambio-andina',
    name: 'Cambio Andina',
    kind: 'broker',
    officialUrl: 'https://www.cambioandina.com/',
    sourceName: 'Cambio Andina · Agencia de Cambio BCRA',
    sourceUrl: 'https://www.cambioandina.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spread incluido en la cotización cambiaria publicada.',
    commissionsEn: 'FX spread included in the published quote.',
    conditionsEs:
      'Casa de cambio autorizada por BCRA; transferencias únicamente entre cuentas bancarias propias en ARS y USD.',
    conditionsEn:
      'BCRA-authorized FX house; transfers restricted to same-owner ARS and USD bank accounts.',
    verificationEs: 'Registro KYC con DNI y documentación de ingresos.',
    verificationEn: 'KYC verification with ID and source-of-funds docs.',
    is24x7: false,
    hoursLabel: '10:00–17:00 ART (hábiles)',
    comparadolarSlugs: ['cambio-andina'],
  },
  {
    id: 'balanz',
    name: 'Balanz',
    kind: 'broker',
    officialUrl: 'https://balanz.com/',
    sourceName: 'Balanz Capital · Tarifario y Ayuda',
    sourceUrl: 'https://ayuda.balanz.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'usd_mep_ccl', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Apertura y mantenimiento bonificados; derechos de mercado CNV/BYMA y comisión de intermediación según operación.',
    commissionsEn:
      'Free account opening/maintenance; market fees and brokerage fee per instrument.',
    conditionsEs:
      'Cuenta comitente regulada por CNV; fondeo desde cuentas propias. Compra de USD limitada a 2 operaciones/mes calendario (hasta 4 si total mensual ≤ US$ 10.000).',
    conditionsEn:
      'CNV-regulated brokerage account; funding from same-owner bank accounts. USD purchases limited to 2 operations/calendar month (up to 4 if monthly total ≤ US$ 10,000).',
    verificationEs:
      'DNI, selfie, test del inversor y declaración de origen de fondos.',
    verificationEn:
      'ID, selfie, investor profile, and source-of-funds declaration.',
    is24x7: false,
    hoursLabel: '10:00–17:00 ART',
    comparadolarSlugs: ['balanz'],
    customLimits: (uvaValue) => ({
      perOperation: documentedField(
        'Compra de dólares en mercado cambiario: monto máximo US$ 1.000.000 por transacción (sujeto al tope mensual de operaciones).',
        'FX USD purchase: max US$ 1,000,000 per transaction (subject to monthly operation count cap).',
      ),
      daily: documentedField(
        `Compra de dólares: máximo diario US$ 1.000.000 por cliente. Recepción/fondeo desde banco propio sin tope fijo de Balanz (rige el piso del banco emisor: 15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día ARS y US$ 12.500/día USD).`,
        `USD purchases: max US$ 1,000,000/day per client. Incoming same-owner bank funding has no Balanz cap (sending bank floor applies: 15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day ARS & US$ 12,500/day USD).`,
        'docs',
        'US$ 1 M/día · 2–4 ops/mes',
        'US$ 1M/day · 2–4 tx/mo',
      ),
      monthly: documentedField(
        'Compra de dólares por mes calendario: máximo 2 operaciones. Excepcionalmente hasta 4 operaciones/mes siempre que el total comprado en el mes no supere US$ 10.000 (para montos > US$ 10.000 rige el límite de 2 operaciones). Al exceder rechaza con error (-32).',
        'USD purchases per calendar month: max 2 operations. Exceptionally up to 4 operations/month when cumulative monthly purchases stay ≤ US$ 10,000 (> US$ 10,000 remains capped at 2 ops). Exceeding returns error (-32).',
        'docs',
        '2–4 compras USD/mes',
        '2–4 USD buys/mo',
      ),
      deposits: documentedField(
        'Desde cuentas bancarias propias (mismo CUIT), sin tope propio de recepción en Balanz (sujeto a DDJJ de origen de fondos).',
        'From same-CUIT bank accounts only, no Balanz receiving cap (subject to source-of-funds compliance).',
      ),
      withdrawals: documentedField(
        'Hacia cuentas bancarias propias en ARS o USD (mismo CUIT), sin tope propio de Balanz (aplica límite de recepción del banco destino).',
        'To same-CUIT ARS or USD bank accounts, no Balanz withdrawal cap (receiving bank limits apply).',
      ),
      transfers: documentedField(
        'Solo entre cuentas propias declaradas (mismo CUIT); transferencias desde o hacia terceros no están habilitadas.',
        'Only between declared same-CUIT own accounts; third-party transfers are not enabled.',
      ),
      conversions: documentedField(
        'Compra USD oficial: máx. 2 ops/mes (o hasta 4 ops si ≤ US$ 10.000/mes), máx. US$ 1.000.000/día y US$ 1.000.000/tx; al exceder muestra error "Esta operación no ha podido realizarse. (-32)".',
        'Official USD buy: max 2 tx/mo (up to 4 tx if ≤ US$ 10,000/mo), max US$ 1,000,000/day & per tx; excess fails with code (-32).',
      ),
    }),
  },
  {
    id: 'plus',
    name: 'Plus Cambio / Plus Inversiones',
    kind: 'broker',
    officialUrl: 'https://plus.com.ar/',
    sourceName: 'Plus · Centro de Ayuda',
    sourceUrl: 'https://plus.com.ar/home',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT'],
    operations: [
      'usd_oficial',
      'usd_mep_ccl',
      'crypto_trade',
      'deposit_withdraw',
      'transfers',
    ],
    commissionsEs: 'Spread incluido en cotización oficial, MEP y cripto.',
    commissionsEn: 'Spread included in official, MEP, and crypto quotes.',
    conditionsEs:
      'Cambio oficial vía Global Fintech S.A. (Agencia de Cambio BCRA N° 20.021) e inversiones vía IT Inversiones S.A. (Agente Productor CNV N° 1444); transferencias desde cuentas bancarias propias en días hábiles.',
    conditionsEn:
      'Official FX via Global Fintech S.A. (BCRA FX Agency #20,021) and brokerage via IT Inversiones S.A. (CNV AP #1444); business-day same-owner bank transfers.',
    verificationEs: 'DNI y verificación KYC digital.',
    verificationEn: 'ID and digital KYC verification.',
    is24x7: false,
    hoursLabel: '10:00–17:00 ART (hábiles)',
    comparadolarSlugs: [
      'plus',
      'plus-crypto',
      'plus-inversiones',
      'pluscrypto',
    ],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Sin tope mensual fijo de US$ 200 tras la flexibilización; en cuentas nuevas aplica perfil transaccional inicial acotado y el piso diario del banco emisor (15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día ARS y US$ 12.500/día USD), ampliable con respaldo.`,
        `No fixed US$ 200 cap after FX liberalization; new accounts apply an initial transaction limit and sending bank floor (15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day ARS & US$ 12,500/day USD), expandable with income docs.`,
        'docs',
        uvaValue
          ? `Piso banco (~${formatCompactArs(15_000 * uvaValue)})`
          : 'Piso banco (15k UVAs)',
        uvaValue
          ? `Bank floor (~ARS ${((15_000 * uvaValue) / 1_000_000).toFixed(1)}M)`
          : 'Bank floor (15k UVAs)',
      ),
      monthly: personalizedField(
        'Dólar MEP ilimitado normativamente y oficial según perfil transaccional declarado (sin cepo fijo de US$ 200; ampliable con recibos o DDJJ).',
        'MEP USD uncapped by regulation and official USD per declared income profile (expandable with docs).',
        'Ilimitado (s/perfil)',
        'Unlimited (per profile)',
      ),
      conversions: documentedField(
        'Dólar MEP sin límite de monto ni cantidad mensual en días hábiles bursátiles; aplica restricción cruzada de 90 días oficial ↔ MEP según normativa BCRA/CNV vigente.',
        'MEP USD has no amount or monthly count cap on market business days; active 90-day cross-restriction between official and MEP applies.',
      ),
    }),
  },
  {
    id: 'reba',
    name: 'Reba (Compañía Financiera)',
    kind: 'wallet',
    officialUrl: 'https://www.reba.com.ar/',
    sourceName: 'Reba · Centro de Ayuda',
    sourceUrl: 'https://www.reba.com.ar/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread en dólar oficial; transferencias CBU/CVU gratuitas en cuentas personales.',
    commissionsEn: 'Spread on official USD; personal CBU/CVU transfers free.',
    conditionsEs:
      'Entidad financiera regulada por BCRA con caja de ahorro en USD.',
    conditionsEn:
      'BCRA-regulated financial entity offering USD savings accounts.',
    verificationEs: 'DNI argentino y selfie biométrica.',
    verificationEn: 'Argentine ID and biometric selfie.',
    is24x7: true,
    hoursLabel: '24/7',
    comparadolarSlugs: ['reba'],
  },
  {
    id: 'tiendadolar',
    name: 'Tienda Dólar',
    kind: 'broker',
    officialUrl: 'https://tiendadolar.com.ar/',
    sourceName: 'Tienda Dólar · Preguntas Frecuentes',
    sourceUrl: 'https://tiendadolar.com.ar/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_oficial', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spread cambiario incluido en cotización publicada.',
    commissionsEn: 'FX spread included in published quote.',
    conditionsEs:
      'Operador de cambio BCRA (Bytelime SAS); cuentas bancarias en ARS y USD a nombre del mismo titular.',
    conditionsEn:
      'BCRA-registered FX operator (Bytelime SAS); same-owner ARS and USD bank accounts required.',
    verificationEs: 'DNI, validación biométrica y origen de fondos.',
    verificationEn: 'ID, biometric KYC, and source-of-funds verification.',
    is24x7: false,
    hoursLabel: '07:00–17:00 ART',
    comparadolarSlugs: ['tiendadolar'],
    customLimits: {
      daily: personalizedField(
        'Límite personalizado según perfil transaccional visible en pantalla de inicio (Portafolio) o Usuario > Configuración; ampliable presentando respaldo.',
        'Personalized limit per transactional profile shown on home screen (Portafolio) or Usuario > Configuración; expandable with proof.',
        'Según perfil (ver app)',
        'Per profile (in-app)',
      ),
      deposits: documentedField(
        'Fondeo mediante transferencia bancaria o DEBIN desde cuentas bancarias propias en ARS/USD (requiere caja de ahorro USD a tu nombre).',
        'Funding via bank transfer or DEBIN from same-owner ARS/USD accounts (requires own USD savings account).',
      ),
      transfers: documentedField(
        'Exclusivamente hacia/desde caja de ahorro en USD y ARS a nombre del mismo titular.',
        'Exclusively to/from ARS and USD bank accounts held under the same owner.',
      ),
    },
  },
  {
    id: 'fiwind',
    name: 'Fiwind',
    kind: 'exchange',
    officialUrl: 'https://www.fiwind.io/',
    sourceName: 'Centro de Ayuda Fiwind · Límites y Comisiones',
    sourceUrl: 'https://ayuda.fiwind.io/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: [
      'usd_mep_ccl',
      'crypto_trade',
      'deposit_withdraw',
      'transfers',
    ],
    commissionsEs:
      'Spread en conversión cripto (reflejado en totalAsk/totalBid); retiros on-chain según red (consultados en CriptoYa /api/fees).',
    commissionsEn:
      'Spread in crypto conversions (reflected in totalAsk/totalBid); on-chain fees per network (queried from CriptoYa /api/fees).',
    conditionsEs:
      'Admite depósito local en ARS y USD por CBU propio, además de MEP y cripto.',
    conditionsEn:
      'Supports local ARS & USD bank deposits, MEP USD, and crypto.',
    verificationEs:
      'DNI/pasaporte, biometría y documentación de ingresos para ampliar cupo.',
    verificationEn: 'ID/passport, biometrics, and income docs to raise limits.',
    comparadolarSlugs: ['fiwind-cripto', 'fiwind-mep'],
    criptoyaSlugs: ['fiwind'],
    customLimits: {
      daily: documentedField(
        'Opera dentro del cupo mensual inicial de US$ 4.500 (Nivel Inversor Gold; sin sub-tope diario restrictivo). Conversiones cripto-a-cripto y envíos internos sin tope. Ampliable subiendo a Platinum (domicilio) o Black (comprobantes de ingresos).',
        'Uses your US$ 4,500 initial monthly allowance (Gold tier; no tight daily sub-cap). Crypto-to-crypto and internal transfers uncapped. Expandable to Platinum (address) or Black (income proof).',
        'docs',
        'Hasta US$ 4.500 (cupo mes)',
        'Up to US$ 4.5k (month pool)',
      ),
      monthly: documentedField(
        'Base inicial (Nivel Gold): US$ 4.500/mes equivalentes en compra/venta cripto con ARS o USD (ampliable a Nivel Platinum con domicilio y Black con recibos/monotributo/DDJJ).',
        'Initial baseline (Gold tier): US$ 4,500/month equiv. in fiat-to-crypto swaps (expandable to Platinum with proof of address and Black with income docs).',
        'docs',
        'US$ 4.500 (base)',
        'US$ 4,500 (base)',
      ),
      annual: documentedField(
        'Base inicial (Nivel Gold): US$ 12.500/año equivalentes en operatoria fiat (se renueva 1° de enero); ampliable a Platinum (domicilio) o Black (ingresos) en app > Límites.',
        'Initial baseline (Gold tier): US$ 12,500/year equiv. in fiat trading (resets Jan 1); expandable to Platinum (address) or Black (income) via Limits.',
        'docs',
        'US$ 12.500 (base)',
        'US$ 12,500 (base)',
      ),
      deposits: documentedField(
        'Depósitos ARS y USD por CBU/CVU obligatoriamente desde cuenta propia; depósitos cripto on-chain sin tope y no consumen cupo fiat.',
        'Local ARS & USD CBU/CVU deposits must come from same-owner accounts; on-chain crypto deposits are uncapped and do not use fiat quota.',
      ),
      withdrawals: documentedField(
        'Retiros ARS/USD a cuenta bancaria propia y retiros cripto on-chain (solo fee de red; los retiros cripto puros no consumen cupo fiat).',
        'ARS/USD withdrawals to own bank account and on-chain crypto withdrawals (network fee only; pure crypto withdrawals do not use fiat quota).',
      ),
      transfers: documentedField(
        'Conversiones cripto-a-cripto y envíos internos no consumen el cupo mensual/anual; ACH/Wire internacional según habilitación.',
        'Crypto-to-crypto swaps and internal transfers do not count toward the monthly/annual fiat quota; ACH/Wire per tier.',
      ),
      conversions: documentedField(
        'Compras y ventas fiat ↔ cripto (ARS/USD ↔ USDT/USDC/BTC) consumen el cupo Gold (US$ 4.500/mes y US$ 12.500/año); revisión Black ~24 h hábiles.',
        'Fiat ↔ crypto trades (ARS/USD ↔ USDT/USDC/BTC) consume Gold quota (US$ 4,500/mo & US$ 12,500/yr); Black review takes ~24 business hours.',
      ),
    },
  },
  {
    id: 'lemoncash',
    name: 'Lemon Cash',
    kind: 'wallet',
    officialUrl: 'https://www.lemon.me/',
    sourceName: 'Lemon Help Center · Límites y Comisiones',
    sourceUrl: 'https://help.lemon.me/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Compra/venta cripto 0,5%; swap 0,3%; depósitos/retiros ARS y envíos por $lemontag $ 0; retiro cripto según red y comisión de servicio.',
    commissionsEn:
      'Crypto buy/sell 0.5%; swap 0.3%; ARS deposits/withdrawals & $lemontag transfers free; on-chain withdrawal per network & service fee.',
    conditionsEs:
      'Cuenta CVU local, transferencias internas por $lemontag sin costo y mercado P2P.',
    conditionsEn:
      'Local CVU account, free internal $lemontag transfers, and P2P rail.',
    verificationEs:
      'DNI argentino, biometría y justificación de fondos según volumen.',
    verificationEn:
      'Argentine ID, biometrics, and volume-based compliance docs.',
    comparadolarSlugs: ['lemoncash'],
    criptoyaSlugs: ['lemoncash', 'lemoncashp2p'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Transferencias CVU sujetas al piso BCRA de 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día; envíos por $lemontag entre usuarios sin tope. Montos ampliables según validación KYC.`,
        `CVU transfers follow BCRA 15,000 UVA floor${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day; $lemontag user transfers uncapped. Expandable via KYC.`,
        'bcra_normative',
        uvaValue
          ? `${formatCompactArs(15_000 * uvaValue)} (BCRA)`
          : '15.000 UVAs (BCRA)',
        uvaValue
          ? `~ARS ${((15_000 * uvaValue) / 1_000_000).toFixed(1)}M (BCRA)`
          : '15k UVAs (BCRA)',
      ),
      monthly: documentedField(
        'Hasta 100 transferencias bancarias CVU gratuitas por mes calendario (luego retiro único total o ampliación con Pack Business). Cupo en monto de compra/venta cripto se renueva el 1° de cada mes según nivel KYC.',
        'Up to 100 free CVU bank transfers per calendar month ($lemontag uncapped). Monthly crypto buy/sell quotas reset on the 1st per KYC tier.',
        'docs',
        '100 transf. CVU/mes',
        '100 CVU tx/month',
      ),
      deposits: documentedField(
        'Depósitos ARS por CVU $ 0. Recepción USD de terceros permitida hasta US$ 4.000 (> US$ 4.000 solo cuenta propia o empresa autorizada; mín. ACH US$ 5 / Wire US$ 100).',
        'ARS CVU deposits free. Third-party USD deposits allowed up to US$ 4,000 (> US$ 4,000 requires own account or authorized business; min ACH US$ 5 / Wire US$ 100).',
      ),
      withdrawals: documentedField(
        'Hasta 100 transferencias bancarias CVU salientes gratuitas por mes calendario; retiros cripto on-chain según fee de red.',
        'Up to 100 free outgoing CVU bank transfers per calendar month; on-chain crypto withdrawals per network fee.',
      ),
      transfers: documentedField(
        'Envíos por $lemontag entre usuarios sin tope ni costo ($ 0); CVU sujeto al piso BCRA (15.000 UVAs/día) y 100 transf./mes.',
        '$lemontag internal transfers uncapped and free; CVU transfers subject to BCRA floor (15,000 UVAs/day) and 100 tx/month.',
      ),
      conversions: documentedField(
        'Compra y venta cripto con ARS tienen cupos mensuales separados según nivel KYC (Nivel 1 estándar; ampliable en $lemontag > Límites) con renovación automática el 1° de cada mes.',
        'ARS crypto buying and selling have separate monthly KYC quotas (expandable in $lemontag > Límites) resetting on the 1st of each month.',
      ),
    }),
  },
  {
    id: 'belo',
    name: 'Belo',
    kind: 'wallet',
    officialUrl: 'https://www.belo.app/',
    sourceName: 'Belo Ayuda · Límites y Tarifas',
    sourceUrl: 'https://help.belo.app/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread incluido en cotización (totalAsk/totalBid); retiros on-chain según tarifa de red en CriptoYa.',
    commissionsEn:
      'Spread included in quote (totalAsk/totalBid); on-chain withdrawal per network fee.',
    conditionsEs: 'CVU en ARS, cuenta receptora USD y conversión cripto 24/7.',
    conditionsEn: 'ARS CVU, USD receiving account, and 24/7 crypto swaps.',
    verificationEs: 'DNI/pasaporte, selfie biométrica y validación de perfil.',
    verificationEn: 'ID/passport, biometric selfie, and profile verification.',
    comparadolarSlugs: ['belo'],
    criptoyaSlugs: ['belo'],
    customLimits: {
      perOperation: documentedField(
        'Cuenta receptora USD de terceros: hasta US$ 4.000/op; swaps, depósitos CBU y retiros cripto sujetos al tope diario estándar de US$ 5.000.',
        'USD third-party receiving account: up to US$ 4,000/tx; swaps, CBU deposits, and crypto withdrawals follow the US$ 5,000 daily baseline.',
      ),
      daily: documentedField(
        'Base estándar: hasta US$ 5.000/día equivalentes en retiros cripto, swaps y depósitos USD por CBU (reinicio diario 00:00 UTC = 21:00 ART; depósito ARS desde $ 1). Ampliable en Perfil > Límites de cuenta.',
        'Standard baseline: up to US$ 5,000/day equiv. for crypto withdrawals, swaps, and local CBU USD deposits (resets 00:00 UTC = 21:00 ART). Expandable via Profile > Account limits.',
        'docs',
        'US$ 5.000 (base)',
        'US$ 5,000 (base)',
      ),
      monthly: documentedField(
        'Base estándar: hasta US$ 100.000/mes en retiros a wallets externas / pesos (cuenta receptora USD terceros: base US$ 14.000/mes y US$ 4.000/op). Ampliable adjuntando comprobantes.',
        'Standard baseline: up to US$ 100,000/month equiv. for external crypto/local withdrawals (USD third-party receiving: US$ 14,000/mo, US$ 4,000/tx). Expandable with income docs.',
        'docs',
        'US$ 100.000 (base)',
        'US$ 100,000 (base)',
      ),
      annual: documentedField(
        'Base anual estándar: US$ 100.000 equivalentes en retiros, swaps y depósitos CBU USD (tarjeta Mastercard US$ 5.000/mes y US$ 50.000/año; ampliable con origen de fondos).',
        'Standard annual limit: US$ 100,000 equiv. for withdrawals, swaps, and CBU USD deposits (Mastercard US$ 5,000/mo & US$ 50,000/yr; expandable with proof).',
        'docs',
        'US$ 100.000 (base)',
        'US$ 100,000 (base)',
      ),
      deposits: documentedField(
        'Depósito USD por CBU (Argentina): US$ 5.000/día y US$ 100.000/año. Depósito ARS desde $ 1. Cuenta USD terceros: US$ 4.000/op y US$ 14.000/mes.',
        'Local CBU USD deposit: US$ 5,000/day & US$ 100,000/year. ARS deposit from ARS 1. Third-party USD receiving: US$ 4,000/tx & US$ 14,000/mo.',
      ),
      withdrawals: documentedField(
        'Retiro cripto a wallets externas: 5.000 USDT/día (reinicio 21:00 ART), 100.000 USDT/mes y 100.000 USDT/año.',
        'Crypto withdrawal to external wallets: 5,000 USDT/day (resets 00:00 UTC / 21:00 ART), 100,000 USDT/month & 100,000 USDT/year.',
      ),
      transfers: documentedField(
        'Envíos on-chain imputan al cupo de 5.000 USDT/día (reinicio 21:00 ART); envíos internos por $belotag sin costo.',
        'On-chain transfers count toward 5,000 USDT/day (resets 21:00 ART); internal $belotag transfers free.',
      ),
      conversions: documentedField(
        'Intercambios / swaps fiat ↔ cripto: 5.000 USDT/día y 100.000 USDT/año (ampliable vía Perfil > Límites de cuenta).',
        'Fiat ↔ crypto swaps: 5,000 USDT/day & 100,000 USDT/year (expandable via Profile > Account limits).',
      ),
    },
  },
  {
    id: 'ripio',
    name: 'Ripio / Ripio Trade',
    kind: 'exchange',
    officialUrl: 'https://www.ripio.com/ar/',
    sourceName: 'API Pública Ripio Trade (/v4/public/pairs) y Ayuda Ripio',
    sourceUrl: 'https://trade.ripio.com/',
    sourceType: 'official_api',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Compra/venta cripto 0,5% (mín. $ 1.000, hasta 50 tx/día); depósitos con tarjeta 4%; retiros CBU/CVU hasta 50/día; Ripio Tag $ 0.',
    commissionsEn:
      'Crypto buy/sell 0.5% (min ARS 1,000, up to 50 tx/day); card top-ups 4%; up to 50 daily CBU/CVU withdrawals; Ripio Tag free.',
    conditionsEs:
      'PSAV registrado ante CNV; saldo unificado en ecosistema Ripio.',
    conditionsEn: 'CNV-registered VASP; shared Ripio ecosystem balances.',
    verificationEs:
      'KYC completo (DNI + selfie) y declaración impositiva para topes ampliados.',
    verificationEn: 'Full KYC (ID + selfie) and tax docs for higher limits.',
    comparadolarSlugs: ['ripio'],
    criptoyaSlugs: ['ripio', 'ripioexchange', 'ripiopix'],
    customLimits: {
      perOperation: documentedField(
        'Retiro ARS mín. $ 1 (CBU) / $ 20 (CVU); compra/venta cripto mín. $ 1.000 ARS ($ 500 en secciones básicas); tarjeta hasta $ 500.000/op.',
        'ARS withdrawal min ARS 1 (CBU) / ARS 20 (CVU); crypto buy/sell min ARS 1,000; card top-up up to ARS 500,000/tx.',
      ),
      daily: documentedField(
        'Hasta 50 retiros diarios por CBU/CVU y 50 operaciones diarias de compra/venta cripto; el tope de monto diario se consulta y amplía en Perfil > Límites con DDJJ Unificada.',
        'Up to 50 daily CBU/CVU withdrawals and 50 daily crypto trades; daily amount ceiling shown and expandable in Profile > Limits.',
        'docs',
        '50 retiros CBU/día',
        '50 CBU tx/day',
      ),
      monthly: personalizedField(
        'Sin tope mensual CBU predeterminado publicado (sujeto a perfil en Perfil > Límites; envíos Ripio Tag: 10/día y 30/mes; ampliable vía Soporte con DDJJ Unificada).',
        'No fixed CBU monthly ceiling published (governed by Profile > Limits; Ripio Tag: 10/day & 30/month; expandable via Support).',
        'Ilimitado CBU (s/KYC)',
        'Unlimited CBU (per KYC)',
      ),
      annual: documentedField(
        'Depósitos con tarjeta hasta $ 15.000.000 ARS/año; depósitos CBU/CVU y operatoria ampliables según nivel KYC.',
        'Card deposits capped at ARS 15,000,000/year; bank CBU/CVU limits expandable per KYC tier.',
        'docs',
        '$ 15 M (tarjeta)',
        'ARS 15M (card)',
      ),
      deposits: documentedField(
        'Depósitos CBU/CVU ARS sin comisión desde $ 1 ARS (sujeto a Perfil > Límites); tarjeta hasta $ 500.000/op y $ 15 M/año; recepción cripto on-chain $ 0.',
        'ARS CBU/CVU deposits free from ARS 1 (per Profile > Limits); card up to ARS 500,000/tx & ARS 15M/yr; on-chain crypto deposits free.',
      ),
      withdrawals: documentedField(
        'Hasta 50 retiros diarios ARS inmediatos a CBU/CVU propio o de tercero ($ 0, mín. $ 1/$ 20); retiros cripto solo gas fee de red.',
        'Up to 50 daily free ARS withdrawals to own/third-party CBU/CVU (min ARS 1/20); crypto withdrawals pay network fee only.',
      ),
      transfers: documentedField(
        'Envíos Ripio Tag: hasta 10/día y 30/mes ($ 0); transferencias cripto on-chain según tarifa de red.',
        'Ripio Tag transfers: up to 10/day & 30/month ($ 0); on-chain transfers per network fee.',
      ),
      conversions: documentedField(
        'Hasta 50 operaciones diarias compra/venta cripto (mín. $ 1.000 ARS); ampliable en Perfil > Límites con DDJJ y comprobantes de ingresos.',
        'Up to 50 daily crypto buy/sell trades (min ARS 1,000); expandable in Profile > Limits with income proof.',
      ),
    },
  },
  {
    id: 'letsbit',
    name: "Let'sBit (LB Finanzas)",
    kind: 'exchange',
    officialUrl: 'https://lbfinanzas.com/',
    sourceName: "Let'sBit / LB Finanzas · Ayuda y Tarifas",
    sourceUrl: 'https://lbfinanzas.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      '0% mantenimiento y sin comisión propia en depósitos/retiros cripto (solo fee de red); spread incluido en cotización.',
    commissionsEn:
      '0% maintenance fee and zero platform fee on crypto deposits/withdrawals (network fee only); spread built into quote.',
    conditionsEs: 'CVU/CBU local en ARS y USD, disponible 24/7.',
    conditionsEn: 'Local ARS/USD CVU/CBU rails, available 24/7.',
    verificationEs:
      'DNI argentino, biometría y validación de ingresos según monto.',
    verificationEn:
      'Argentine ID, biometrics, and income checks for higher tiers.',
    comparadolarSlugs: ['letsbit'],
    criptoyaSlugs: ['letsbit'],
    customLimits: (uvaValue) => ({
      perOperation: documentedField(
        'En cuenta básica: tope constatado de hasta US$ 1.000 en transferencias de dólares (USD) y hasta 3.000 USDT en transferencias cripto (ampliable completando KYC avanzado).',
        'Basic account: verified cap of up to US$ 1,000 on USD transfers and up to 3,000 USDT on crypto transfers (expandable via advanced KYC).',
      ),
      daily: documentedField(
        `Cuenta básica: transferencia de dólares (USD) limitada a US$ 1.000 y transferencia cripto limitada a 3.000 USDT. En ARS por CVU/CBU rige piso BCRA de 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día; ampliable con comprobantes de ingresos en Perfil > Límites.`,
        `Basic account: USD transfers capped at US$ 1,000 and crypto transfers capped at 3,000 USDT. ARS CVU/CBU follows BCRA 15,000 UVA floor${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day; expandable with income docs under Profile > Limits.`,
        'docs',
        'US$ 1k USD · 3k USDT (bás.)',
        'US$ 1k USD · 3k USDT (basic)',
      ),
      monthly: documentedField(
        'Cuenta básica acotada (US$ 1.000 en transferencias USD y 3.000 USDT en envíos cripto); ampliable en la app adjuntando recibo de sueldo, monotributo o DDJJ.',
        'Basic account capped (US$ 1,000 USD transfers & 3,000 USDT crypto transfers); expandable in-app with income or tax documentation.',
        'docs',
        'Básica: US$ 1k / 3k USDT',
        'Basic: US$ 1k / 3k USDT',
      ),
      deposits: documentedField(
        'Depósitos ARS y USD por CBU/CVU desde cuentas de igual titularidad; en cuenta básica aplica restricción de US$ 1.000 en transferencias USD (ampliable por KYC).',
        'ARS/USD CBU/CVU deposits from same-owner accounts only; basic tier restricts USD transfers to US$ 1,000 (expandable via KYC).',
      ),
      withdrawals: documentedField(
        'Cuenta básica: retiro cripto on-chain hasta 3.000 USDT (sin comisión propia, solo fee de red) y retiro bancario USD hasta US$ 1.000; retiros ARS a cuenta propia.',
        'Basic account: on-chain crypto withdrawal up to 3,000 USDT (network fee only) and bank USD withdrawal up to US$ 1,000; ARS withdrawals to own account.',
      ),
      transfers: documentedField(
        'Cuenta básica: máximo US$ 1.000 en transferencias de dólares y máximo 3.000 USDT en transferencias cripto (ampliable presentando respaldo de ingresos).',
        'Basic account: max US$ 1,000 on USD transfers and max 3,000 USDT on crypto transfers (expandable with proof of income).',
      ),
      conversions: personalizedField(
        'Compra/venta ARS/USD ↔ cripto sujeta al cupo de tu nivel KYC; verificar límite disponible en Perfil > Límites antes de fondear.',
        'ARS/USD ↔ crypto conversions subject to your active KYC tier quota; check available limit under Profile > Limits before funding.',
      ),
    }),
  },
  {
    id: 'satoshitango',
    name: 'SatoshiTango',
    kind: 'exchange',
    officialUrl: 'https://www.satoshitango.com/',
    sourceName: 'SatoshiTango · Tarifas y Límites',
    sourceUrl: 'https://www.satoshitango.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Compra/venta fiat-cripto 1% (promociones puntuales al 0,5%); cripto-cripto 0,5%; depósitos ARS $ 0; retiro cripto por red.',
    commissionsEn:
      'Fiat-crypto trading 1% (promos at 0.5%); crypto-crypto 0.5%; ARS deposits $ 0; on-chain withdrawal per network.',
    conditionsEs: 'Soporta fondeo y retiro en ARS y USD locales.',
    conditionsEn: 'Supports local ARS and USD funding/withdrawals.',
    verificationEs: 'DNI, selfie y declaración de licitud de fondos.',
    verificationEn: 'ID, selfie, and source-of-funds compliance.',
    comparadolarSlugs: ['satoshitango'],
    criptoyaSlugs: ['satoshitango'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Transferencias locales bajo piso BCRA (15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día); cupo fiat inicial asignado por nivel KYC y ampliable desde el panel de cuenta.`,
        `Local rails under BCRA floor (15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day); initial fiat cap scales with KYC in account settings.`,
        'docs',
        'Base KYC (ampliable)',
        'KYC base (expandable)',
      ),
      monthly: personalizedField(
        'Cupo mensual personalizado según nivel KYC y validación de ingresos (ampliable desde el panel).',
        'Monthly limit personalized by KYC tier and income verification (expandable in dashboard).',
        'Base KYC (ampliable)',
        'KYC base (expandable)',
      ),
      deposits: documentedField(
        'Exclusivamente desde cuenta bancaria propia (mismo CUIT/CUIL) en ARS o USD; envíos de terceros son rechazados o retenidos para justificación.',
        'Exclusively from same-CUIT/CUIL bank accounts in ARS or USD; third-party deposits are rejected or held for verification.',
      ),
      transfers: documentedField(
        'Cuentas de origen y destino obligatoriamente a tu nombre (mismo CUIT); transferencias cripto sin tope fijo de red, sujetas a perfil UIF/CNV.',
        'Origin and destination bank accounts must share your CUIT; crypto transfers have no network cap, subject to AML/CNV profile checks.',
      ),
    }),
  },
  {
    id: 'decrypto',
    name: 'Decrypto',
    kind: 'exchange',
    officialUrl: 'https://www.decrypto.la/',
    sourceName: 'Decrypto · Centro de Ayuda y Comisiones',
    sourceUrl: 'https://www.decrypto.la/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'BTC'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Comisión de mercado reflejada en totalAsk/totalBid; retiro cripto según red.',
    commissionsEn:
      'Market fee reflected in totalAsk/totalBid; crypto withdrawal per network.',
    conditionsEs: 'Cuentas bancarias propias en ARS y USD.',
    conditionsEn: 'Same-owner ARS and USD bank accounts required.',
    verificationEs:
      'KYC con DNI y comprobantes de ingresos para límites ampliados.',
    verificationEn: 'ID KYC and income proofs for higher tiers.',
    comparadolarSlugs: ['decrypto'],
    criptoyaSlugs: ['decrypto'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Depósitos y retiros desde cuentas bancarias propias (piso banco 15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día en ARS y US$ 12.500/día en USD); tope operativo ampliable según ingresos declarados.`,
        `Same-owner bank rails (bank floor 15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day ARS & US$ 12,500/day USD); expandable with income verification.`,
        'docs',
        'Base KYC (ampliable)',
        'KYC base (expandable)',
      ),
      monthly: personalizedField(
        'Asignado según perfil KYC y origen de fondos; ampliable enviando recibos/facturación/DDJJ a Soporte@decrypto.la.',
        'Assigned per KYC profile and source-of-funds compliance; expandable with income docs via Soporte@decrypto.la.',
        'Base KYC (ampliable)',
        'KYC base (expandable)',
      ),
      deposits: documentedField(
        'Solo cuentas bancarias en ARS y USD a nombre del mismo titular (mismo CUIT/CUIL); envíos de terceros son rechazados/retenidos.',
        'Same-CUIT/CUIL ARS and USD bank accounts only; third-party transfers are rejected or held.',
      ),
      transfers: documentedField(
        'Cuenta origen y destino estrictamente propias (mismo CUIT); envíos cripto sujetos a perfil KYC declarado.',
        'Origin and destination bank accounts strictly same-owner; crypto transfers governed by declared KYC profile.',
      ),
    }),
  },
  {
    id: 'tiendacrypto',
    name: 'TiendaCrypto',
    kind: 'exchange',
    officialUrl: 'https://tiendacrypto.com/',
    sourceName: 'TiendaCrypto · Preguntas Frecuentes',
    sourceUrl: 'https://tiendacrypto.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread y comisión incluidos en totalAsk/totalBid; retiro por red.',
    commissionsEn:
      'Spread and fee included in totalAsk/totalBid; network fees apply.',
    conditionsEs: 'Fondeo y retiro local ARS/USD 24/7.',
    conditionsEn: 'Local ARS/USD funding and withdrawal 24/7.',
    verificationEs: 'DNI/pasaporte y validación biométrica.',
    verificationEn: 'ID/passport and biometric KYC.',
    comparadolarSlugs: ['tiendacrypto'],
    criptoyaSlugs: ['tiendacrypto'],
    customLimits: {
      daily: personalizedField(
        'Se asigna un cupo base automático al validar el CUIT (visible en Perfil > Límites); ampliable con recibos de sueldo, monotributo o DDJJ.',
        'Automatic baseline assigned upon CUIT validation (visible in Profile > Limits); expandable with income docs.',
        'Cupo CUIT (ampliable)',
        'CUIT base (expandable)',
      ),
      monthly: personalizedField(
        'Límite base calculado según perfil socioeconómico y CUIT; ampliable presentando respaldo de ingresos en la app.',
        'Monthly base calculated from CUIT/KYC profile; expandable with income proof.',
        'Base CUIT (ampliable)',
        'CUIT base (expandable)',
      ),
    },
  },
  {
    id: 'cocoscrypto',
    name: 'Cocos Crypto',
    kind: 'exchange',
    officialUrl: 'https://cocos.capital/',
    sourceName: 'Cocos Crypto · Ayuda',
    sourceUrl: 'https://ayuda.cocos.capital/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread incluido en cotización; retiro USDT vía Polygon listado en CriptoYa.',
    commissionsEn:
      'Spread included in quote; USDT withdrawal via Polygon listed on CriptoYa.',
    conditionsEs: 'Integrado con Cocos Capital y Cocos Bank.',
    conditionsEn: 'Integrated with Cocos Capital and Cocos Bank.',
    verificationEs: 'KYC completo y perfil de inversor.',
    verificationEn: 'Full KYC and investor profile.',
    comparadolarSlugs: ['cocoscrypto'],
    criptoyaSlugs: ['cocoscrypto'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Integrado con cuentas propias (piso banco/BCRA 15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día ARS); ampliable según perfil inversor en Cocos Capital.`,
        `Integrated with own bank rails (BCRA floor 15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day); expandable with investor profile.`,
        'docs',
        'Piso banco · perfil',
        'Bank floor · profile',
      ),
      monthly: personalizedField(
        'Personalizado según perfil inversor y documentación declarada en Cocos (ampliable con respaldo).',
        'Personalized per investor profile and income declaration at Cocos (expandable).',
        'Según perfil (ampliable)',
        'Per profile (expandable)',
      ),
      deposits: documentedField(
        'Solo cuentas bancarias de igual titularidad (mismo CUIT) en ARS o USD; rige el tope del banco emisor.',
        'Same-CUIT ARS or USD bank accounts only; sending bank limit applies.',
      ),
      withdrawals: documentedField(
        'Sin monto máximo impuesto por Cocos para retirar a cuenta bancaria propia (mismo CUIT); verificar topes del banco receptor.',
        'No maximum withdrawal cap set by Cocos to same-CUIT own bank accounts; verify receiving bank limits.',
      ),
      transfers: documentedField(
        'Solo hacia/desde cuentas propias declaradas (mismo CUIT). Tarjeta Cocos: límite de US$ 4.000 cada 24 h.',
        'Same-CUIT declared accounts only. Cocos Card capped at US$ 4,000 per 24h.',
      ),
    }),
  },
  {
    id: 'binance',
    name: 'Binance / Binance P2P',
    kind: 'exchange',
    officialUrl: 'https://www.binance.com/',
    sourceName: 'Binance Public API (/api/v3/exchangeInfo) & Support',
    sourceUrl: 'https://www.binance.com/en/fee/trading',
    sourceType: 'official_api',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spot VIP 0: 0,1% maker/taker (reflejado en totalAsk/totalBid); P2P 0% taker general (sujeto a tarifas locales por mercado); retiro on-chain por red.',
    commissionsEn:
      'Spot VIP 0: 0.1% maker/taker (in totalAsk/totalBid); general 0% P2P taker (local market fees may apply); on-chain withdrawal fees.',
    conditionsEs:
      'Spot USDT/ARS directo y mercado P2P con saldo unificado; sin depósito directo por CBU USD local.',
    conditionsEn:
      'Direct USDT/ARS spot & P2P with unified wallet; no direct Argentine CBU USD deposit.',
    verificationEs:
      'KYC obligatorio (documento + selfie + prueba de domicilio según nivel).',
    verificationEn: 'Mandatory KYC (ID + selfie + proof of address per tier).',
    comparadolarSlugs: ['binance'],
    criptoyaSlugs: ['binance', 'binancep2p'],
    customLimits: {
      daily: documentedField(
        'Retiro cripto KYC verificado: hasta 100 BTC/24 h según nivel de cuenta y región (consultar cupo exacto en Retiros); spot USDT/ARS vía API.',
        'KYC-verified crypto withdrawal: up to 100 BTC/24h depending on account tier and region (check exact cap in Withdrawals); USDT/ARS spot via API.',
        'docs',
        'Hasta 100 BTC/24h (KYC)',
        'Up to 100 BTC/24h (KYC)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado en spot/retiro cripto (opera por cupo móvil de 24 h; P2P y canales fiat locales según KYC).',
        'No fixed monthly cap published for spot/crypto withdrawals (governed by 24h cap; P2P/local fiat per KYC).',
        'docs',
        'Ilimitado (cupo diario)',
        'Unlimited (daily cap)',
      ),
    },
  },
  {
    id: 'okx',
    name: 'OKX / OKX P2P',
    kind: 'exchange',
    officialUrl: 'https://www.okx.com/',
    sourceName: 'OKX Public API (/api/v5/public/instruments) & Fee Schedule',
    sourceUrl: 'https://www.okx.com/fees',
    sourceType: 'official_api',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spot maker 0,08% / taker 0,10%; P2P sin comisión al tomador; retiro on-chain por red.',
    commissionsEn:
      'Spot maker 0.08% / taker 0.10%; P2P zero taker fee; network withdrawal fees.',
    conditionsEs: 'Mercado P2P disponible para usuarios verificados.',
    conditionsEn: 'P2P marketplace available for KYC-verified users.',
    verificationEs: 'KYC nivel 1/2 con documento y verificación facial.',
    verificationEn: 'Level 1/2 KYC with government ID and facial verification.',
    criptoyaSlugs: ['okexp2p', 'okx'],
    customLimits: {
      daily: documentedField(
        'Retiro base KYC Nivel 1 (VIP 0): hasta 10.000.000 USDT equivalentes cada 24 h (ampliable según nivel VIP).',
        'Base KYC Level 1 (VIP 0) withdrawal: up to 10,000,000 USDT equiv. per 24h (expandable by VIP tier).',
        'docs',
        '10.000.000 USDT (base)',
        '10,000,000 USDT (base)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado tras completar KYC básico (sujeto a cupo diario de 24 h y reglas P2P).',
        'No fixed monthly cap published after KYC verification (subject to 24h withdrawal limit & P2P rules).',
        'docs',
        'Ilimitado',
        'Unlimited',
      ),
    },
  },
  {
    id: 'bybit',
    name: 'Bybit / Bybit P2P',
    kind: 'exchange',
    officialUrl: 'https://www.bybit.com/',
    sourceName: 'Bybit Help Center · P2P & Fees',
    sourceUrl: 'https://www.bybit.com/en/help-center/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spot 0,1% maker/taker (VIP 0); P2P 0% taker; retiros on-chain por red.',
    commissionsEn:
      'Spot 0.1% maker/taker (VIP 0); P2P 0% taker; on-chain withdrawal fees per network.',
    conditionsEs: 'Mercado P2P en ARS/USD y spot internacional.',
    conditionsEn: 'ARS/USD P2P marketplace and international spot books.',
    verificationEs: 'KYC nivel 1 obligatorio para operar P2P y retiros.',
    verificationEn: 'Level 1 KYC required for P2P and withdrawals.',
    criptoyaSlugs: ['bybit', 'bybitp2p'],
    customLimits: {
      daily: documentedField(
        'Retiro cripto base KYC Estándar Nivel 1 (No-VIP): hasta 1.000.000 USDT/día; ampliable por nivel VIP y Verificación Avanzada.',
        'Base Standard KYC Level 1 (Non-VIP) crypto withdrawal: up to 1,000,000 USDT/day; expandable via VIP & Pro KYC.',
        'docs',
        '1.000.000 USDT (base)',
        '1,000,000 USDT (base)',
      ),
      monthly: documentedField(
        'Sin límite mensual fijo en retiros cripto a partir de KYC Nivel 1 estándar (opera por cupo diario de 1M USDT).',
        'No fixed monthly cap on crypto withdrawals from Standard KYC Level 1 (daily 1M USDT cap applies).',
        'docs',
        'Ilimitado',
        'Unlimited',
      ),
    },
  },
  {
    id: 'bitget',
    name: 'Bitget / Bitget P2P',
    kind: 'exchange',
    officialUrl: 'https://www.bitget.com/',
    sourceName: 'Bitget Support · Fees & P2P',
    sourceUrl: 'https://www.bitget.com/fee',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spot 0,1% estándar; P2P sin cargo para tomador; retiros por red.',
    commissionsEn:
      'Standard 0.1% spot fee; zero P2P taker fee; network fees on withdrawal.',
    conditionsEs: 'Acceso P2P sujeto a verificación de identidad.',
    conditionsEn: 'P2P access requires identity verification.',
    verificationEs: 'KYC nivel 1 con DNI/pasaporte y biometría.',
    verificationEn: 'Level 1 KYC with ID/passport and biometrics.',
    criptoyaSlugs: ['bitget', 'bitgetp2p'],
    customLimits: {
      daily: documentedField(
        'Retiro cripto base KYC Nivel 1 (VIP 0): hasta 3.000.000 USDT cada 24 h; ampliable con niveles VIP.',
        'Base KYC Level 1 (VIP 0) crypto withdrawal: up to 3,000,000 USDT per 24h; expandable via VIP tiers.',
        'docs',
        '3.000.000 USDT (base)',
        '3,000,000 USDT (base)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado para cuentas verificadas con KYC Nivel 1.',
        'No fixed monthly cap published for Level 1 KYC-verified accounts.',
        'docs',
        'Ilimitado',
        'Unlimited',
      ),
    },
  },
  {
    id: 'kucoin',
    name: 'KuCoin / KuCoin P2P',
    kind: 'exchange',
    officialUrl: 'https://www.kucoin.com/',
    sourceName: 'KuCoin Support · Fees & Limits',
    sourceUrl: 'https://www.kucoin.com/vip/level',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spot 0,1% base; retiros on-chain según tarifa de red.',
    commissionsEn: 'Base 0.1% spot fee; on-chain withdrawal per network fee.',
    conditionsEs: 'P2P y spot internacional.',
    conditionsEn: 'International spot and P2P marketplace.',
    verificationEs: 'KYC obligatorio para fiat/P2P y límites estándar.',
    verificationEn: 'Mandatory KYC for fiat/P2P and standard limits.',
    criptoyaSlugs: ['kucoin', 'kucoinp2p'],
    customLimits: {
      daily: documentedField(
        'Retiro cripto base con verificación individual (KYC): hasta 999.999 USDT cada 24 h; ampliable por nivel VIP.',
        'Base KYC-verified individual crypto withdrawal: up to 999,999 USDT per 24h; expandable via VIP levels.',
        'docs',
        '999.999 USDT (base)',
        '999,999 USDT (base)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado tras KYC individual (sujeto al tope móvil de 24 h).',
        'No fixed monthly cap published after individual KYC (24h rolling cap applies).',
        'docs',
        'Ilimitado',
        'Unlimited',
      ),
    },
  },
  {
    id: 'bitso',
    name: 'Bitso / Bitso Alpha',
    kind: 'exchange',
    officialUrl: 'https://bitso.com/',
    sourceName: 'Bitso Public API (/v3/available_books/) & Help Center',
    sourceUrl: 'https://bitso.com/fees',
    sourceType: 'official_api',
    currencies: ['ARS', 'USD', 'USDT', 'BTC'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'App instantánea con spread incluido en cotización; Bitso Alpha maker/taker escalonado por volumen 30d; depósitos y retiros ARS $ 0.',
    commissionsEn:
      'Instant app with spread built into quote; Bitso Alpha tiered maker/taker per 30d volume; ARS deposits & withdrawals free.',
    conditionsEs: 'Libro de órdenes USDT/ARS activo en Bitso Alpha.',
    conditionsEn: 'Active USDT/ARS order book on Bitso Alpha.',
    verificationEs: 'DNI argentino, biometría y límites escalonados por nivel.',
    verificationEn: 'Argentine ID, biometrics, and tiered verification limits.',
    criptoyaSlugs: ['bitso', 'bitsoalpha'],
    customLimits: {
      daily: documentedField(
        'Depósitos CVU se imputan dentro del cupo mensual escalonado por nivel KYC (ampliable a Nivel 2 con domicilio e ingresos).',
        'CVU deposits draw from your tiered monthly KYC allowance (upgradable to Level 2 with proof of address & income).',
        'docs',
        'Escalonado KYC (N1→N2)',
        'Tiered KYC (L1→L2)',
      ),
      monthly: documentedField(
        'Topes mensuales renovables el día 1 de cada mes según nivel (Cuenta > Límites de transacción); alcanzar el tope frena depósitos/retiros externos pero permite seguir operando cripto interno. Upgrade Nivel 2 (DNI + domicilio) tarda hasta 72 h hábiles.',
        'Monthly limits reset on the 1st by tier (Account > Transaction limits); hitting the cap pauses external fiat/crypto deposits/withdrawals without blocking internal swaps. Level 2 review takes up to 72 business hours.',
        'docs',
        'Escalonado KYC (N1→N2)',
        'Tiered KYC (L1→L2)',
      ),
      deposits: documentedField(
        'Depósitos ARS por CVU $ 0 computan dentro del cupo mensual (Nivel 1 básico → Nivel 2 ampliado con DNI y comprobante de domicilio ≤ 3 meses).',
        'Free ARS CVU deposits count toward monthly KYC tier cap (Level 1 basic → Level 2 with ID & ≤3-month address proof).',
      ),
      withdrawals: documentedField(
        'Retiros ARS $ 0 computan al cupo mensual; al llegar al límite solo se pausan ingresos/egresos externos hasta el día 1 o upgrade en bitso.com/upgrade-onboarding.',
        'Free ARS withdrawals count toward monthly cap; hitting it only pauses external transfers until the 1st or upgrade at bitso.com/upgrade-onboarding.',
      ),
    },
  },
  {
    id: 'nexo',
    name: 'Nexo',
    kind: 'exchange',
    officialUrl: 'https://nexo.com/',
    sourceName: 'Nexo Help Center · Transfers & Limits',
    sourceUrl: 'https://support.nexo.com/',
    sourceType: 'official_docs',
    currencies: ['USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: [
      'usd_mep_ccl',
      'crypto_trade',
      'deposit_withdraw',
      'transfers',
    ],
    commissionsEs:
      'Spread en exchange integrado; retiros cripto gratuitos según nivel de lealtad o tarifa de red.',
    commissionsEn:
      'Integrated swap spread; free crypto withdrawals by loyalty tier or network fee.',
    conditionsEs: 'Plataforma internacional sin riel directo CVU/CBU ARS.',
    conditionsEn:
      'International platform without direct Argentine ARS CVU/CBU rails.',
    verificationEs:
      'Verificación KYC internacional (pasaporte/DNI + domicilio).',
    verificationEn: 'International KYC (passport/ID + proof of address).',
    comparadolarSlugs: ['nexo'],
    criptoyaSlugs: ['nexo'],
    customLimits: {
      daily: documentedField(
        'Base estándar (24 h móviles): hasta US$ 500.000/día en retiros cripto y US$ 100.000/día en retiros bancarios fiat (préstamos stablecoins hasta US$ 2.000.000/día); ampliable vía soporte.',
        'Standard 24h rolling baseline: up to US$ 500,000/day crypto withdrawals & US$ 100,000/day fiat bank withdrawals; expandable via support.',
        'docs',
        'US$ 500k cripto / 100k fiat',
        'US$ 500k crypto / 100k fiat',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado mientras se respete el límite móvil de 24 h y controles de cumplimiento.',
        'No fixed monthly withdrawal cap published within 24h rolling limits and compliance checks.',
        'docs',
        'Ilimitado',
        'Unlimited',
      ),
    },
  },
  {
    id: 'dolarapp',
    name: 'ARQ (DolarApp)',
    kind: 'wallet',
    officialUrl: 'https://arqfinance.com/',
    sourceName: 'ARQ / DolarApp · Centro de Ayuda Oficial',
    sourceUrl: 'https://help.dolarapp.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDC', 'USDT'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Depósitos y retiros ARS locales $ 0; depósito CBU USD desde cuenta propia en Argentina con conversión variable a USDC en app; recepción cripto Polygon $ 0 y Tron/Ethereum 3 USDT/USDC; recepción USD cuenta EE. UU. 3 USDC; conversión USDC/ARS con tipo de cambio implícito en app; retiros ATM 1% (salvo plan bonificado).',
    commissionsEn:
      'Local ARS deposits & withdrawals $ 0; local Argentine CBU USD deposit from own account with variable in-app conversion to USDC; crypto deposits Polygon $ 0 and Tron/Ethereum 3 USDT/USDC; US USD wire reception 3 USDC; USDC/ARS conversion via in-app FX quote; ATM withdrawals 1% (unless waived by plan).',
    conditionsEs:
      'Billetera de dólares digitales (USDC) con riel local ARS y depósito CBU USD en Argentina (Garpa S.A. / ARQ), además de cuenta receptora USD en EE. UU.',
    conditionsEn:
      'Digital dollar (USDC) wallet with local ARS and CBU USD deposit rails in Argentina (Garpa S.A. / ARQ), plus US USD receiving account.',
    verificationEs:
      'DNI/documento oficial, selfie biométrica y respaldo de origen de fondos para ampliar límites.',
    verificationEn:
      'Government ID, biometric selfie, and source-of-funds proof to raise limits.',
    is24x7: true,
    hoursLabel: '24/7',
    comparadolarSlugs: ['arq', 'dolarapp'],
    criptoyaSlugs: ['dolarapp', 'arq'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Opera dentro del cupo mensual por nivel KYC (Nivel 1: 2.800 USDC · Nivel 2: 15.000 USDC); en riel ARS local aplica piso BCRA de 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día + topes internos de la app en Perfil > Límites.`,
        `Operates within monthly KYC quota (Level 1: 2,800 USDC · Level 2: 15,000 USDC); local ARS rails apply BCRA 15,000 UVA floor${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day + in-app Profile > Limits caps.`,
        'docs',
        'Cupo mes: 2.8k→15k USDC',
        'Monthly: 2.8k→15k USDC',
      ),
      monthly: documentedField(
        'Nivel 1 (registro inicial): hasta 2.800 USDC/mes · Nivel 2 (KYC completo): hasta 15.000 USDC/mes · Nivel 3 (> 15.000 USDC/mes): requiere comprobantes de origen de fondos. Topes locales en ARS visibles en Perfil > Límites.',
        'Level 1 (initial): up to 2,800 USDC/month · Level 2 (full KYC): up to 15,000 USDC/month · Level 3 (> 15,000 USDC/month): requires source-of-funds proof. ARS caps shown in Profile > Limits.',
        'docs',
        '2.800 → 15.000 USDC',
        '2,800 → 15,000 USDC',
      ),
      deposits: documentedField(
        'Depósito ARS local ($ 0) desde cuenta propia; depósito CBU USD local desde cuenta bancaria propia con mismo CUIT/CUIL (se acredita como USDC a cotización vigente al llegar, hasta 24 h); depósito cripto Polygon $ 0 y Tron/Ethereum 3 USDT/USDC; recepción USD EE. UU. 3 USDC.',
        'Local ARS deposit ($ 0) from own account; local CBU USD deposit from own bank account with same CUIT/CUIL (credited as USDC at arrival FX rate, up to 24 h); crypto deposit Polygon $ 0 and Tron/Ethereum 3 USDT/USDC; US USD wire reception 3 USDC.',
      ),
      withdrawals: documentedField(
        'Retiro ARS local ($ 0) a CBU/CVU propio dentro del cupo mensual del nivel KYC; no permite retirar USD directo a CBU local argentino.',
        'Local ARS withdrawal ($ 0) to own CBU/CVU within monthly KYC quota; direct USD withdrawals to local Argentine CBU are not supported.',
      ),
      transfers: documentedField(
        'Transferencias ARS sujetas al piso BCRA (15.000 UVAs/día) y cupo mensual de cuenta; admite depósito CBU USD propio (no retiro USD a CBU local).',
        'ARS transfers subject to BCRA floor (15,000 UVAs/day) and monthly account cap; supports own CBU USD deposits (no USD withdrawal to local CBU).',
      ),
      conversions: documentedField(
        'Conversiones USDC/USDT ↔ ARS computan dentro del límite mensual KYC (N1: 2.800 / N2: 15.000 USDC/mes; ampliable con respaldo en N3).',
        'USDC/USDT ↔ ARS conversions count toward the monthly KYC limit (L1: 2,800 / L2: 15,000 USDC/mo; expandable with L3 income proof).',
      ),
    }),
  },
  {
    id: 'astropay',
    name: 'AstroPay',
    kind: 'wallet',
    officialUrl: 'https://www.astropay.com/',
    sourceName: 'AstroPay Support · Fees & Limits',
    sourceUrl: 'https://support.astropay.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT'],
    operations: [
      'usd_mep_ccl',
      'crypto_trade',
      'deposit_withdraw',
      'transfers',
    ],
    commissionsEs:
      'Spread incluido en cotización (CCL / cripto); retiro ARS local según medios habilitados.',
    commissionsEn:
      'Spread included in quote (CCL / crypto); local ARS withdrawal per enabled rails.',
    conditionsEs:
      'Billetera global con operatoria ARS, USD y cripto; no permite transferir USD directo a CBU local (requiere conversión previa a ARS).',
    conditionsEn:
      'Global wallet supporting ARS, USD, and crypto; direct USD transfers to Argentine CBU accounts are not supported (requires conversion to ARS).',
    verificationEs: 'Verificación de identidad y teléfono + límites por nivel.',
    verificationEn: 'Identity and phone verification with tiered limits.',
    comparadolarSlugs: ['astropay'],
    criptoyaSlugs: ['astropay'],
    customLimits: {
      daily: personalizedField(
        'Límites dinámicos según nivel KYC y controles UIF locales; consultar topes vigentes en la app o soporte.',
        'Dynamic limits per KYC tier and local AML controls; check active caps in app or support.',
        'Según nivel KYC',
        'Per KYC tier',
      ),
      monthly: personalizedField(
        'Límites dinámicos según nivel KYC y controles UIF locales; consultar topes vigentes en la app o soporte.',
        'Dynamic limits per KYC tier and local AML controls; check active caps in app or support.',
        'Según nivel KYC',
        'Per KYC tier',
      ),
      withdrawals: documentedField(
        'Retiro a banco o billetera en Argentina solo en ARS por CBU/CVU (no permite retirar USD directo a CBU local; exige convertir previamente a ARS).',
        'Withdrawals to Argentine banks/wallets are ARS-only via CBU/CVU (direct USD wires to local CBU are not supported; must convert to ARS first).',
      ),
      transfers: documentedField(
        'Sin riel CBU USD local en Argentina; transferencias locales en ARS sujetas al nivel KYC y controles UIF.',
        'No local USD CBU rail in Argentina; local ARS transfers governed by KYC tier and AML controls.',
      ),
      conversions: personalizedField(
        'Conversión ARS ↔ USD/USDT según nivel KYC y plan contratado (estándar o Plan Infinite).',
        'ARS ↔ USD/USDT conversions per KYC tier and active subscription plan (standard or Infinite Plan).',
      ),
    },
  },
  {
    id: 'takenos',
    name: 'Takenos',
    kind: 'wallet',
    officialUrl: 'https://www.takenos.com/',
    sourceName: 'Takenos Help Center · Comisiones y Límites',
    sourceUrl: 'https://www.takenos.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Comisión por retiro/conversión reflejada en cotización.',
    commissionsEn: 'Withdrawal/conversion fee reflected in published quote.',
    conditionsEs:
      'Orientada a cobros internacionales en USD/USDC/USDT y retiro local en ARS.',
    conditionsEn:
      'Focused on international USD/stablecoin payouts and local ARS withdrawals.',
    verificationEs: 'DNI/pasaporte, biometría y validación de actividad.',
    verificationEn: 'ID/passport, biometrics, and activity verification.',
    comparadolarSlugs: ['takenos'],
    criptoyaSlugs: ['takenos'],
    customLimits: {
      daily: documentedField(
        'Opera dentro del cupo mensual de US$ 10.000 (extracción ATM TakeCard hasta US$ 750/día y US$ 250/op); ampliable enviando documentación.',
        'Operates within US$ 10,000/month receiving pool (TakeCard ATM up to US$ 750/day & US$ 250/tx); expandable with docs.',
        'docs',
        'Hasta US$ 10k · ATM US$ 750',
        'Up to US$ 10k · ATM US$ 750',
      ),
      weekly: documentedField(
        'Consumos con tarjeta TakeCard de hasta US$ 20.000 semanales (configurable).',
        'TakeCard purchases up to US$ 20,000/week (configurable).',
      ),
      monthly: documentedField(
        'Límite estándar inicial de recepción: US$ 10.000/mes consolidado en USD digitales; ampliable presentando respaldos a compliance.',
        'Standard initial receiving limit: US$ 10,000/month across currencies; expandable by submitting compliance documentation.',
        'docs',
        'US$ 10.000 (base)',
        'US$ 10,000 (base)',
      ),
    },
  },
  {
    id: 'wallbit',
    name: 'Wallbit',
    kind: 'wallet',
    officialUrl: 'https://wallbit.io/',
    sourceName: 'Wallbit Help · Cuentas y Comisiones',
    sourceUrl: 'https://wallbit.io/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT'],
    operations: [
      'usd_mep_ccl',
      'crypto_trade',
      'deposit_withdraw',
      'transfers',
    ],
    commissionsEs: 'Spread y comisiones según plan estándar o Wallbit Pro.',
    commissionsEn: 'Spread and fees per standard or Wallbit Pro plan.',
    conditionsEs:
      'Cuenta bancaria estadounidense para cobros + conversión a ARS.',
    conditionsEn: 'US bank account rails for payouts plus ARS conversion.',
    verificationEs: 'Pasaporte/DNI vigente y verificación KYC.',
    verificationEn: 'Valid passport/ID and KYC verification.',
    comparadolarSlugs: ['wallbit', 'wallbit-pro'],
    criptoyaSlugs: ['wallbit'],
    customLimits: {
      daily: documentedField(
        'Retiro moneda local o pagos QR: hasta US$ 3.000/día · depósito moneda local: hasta US$ 6.000/día (ampliable solicitando extensión con verificación avanzada y documentación).',
        'Local currency withdrawal or QR payments: up to US$ 3,000/day · local currency deposit: up to US$ 6,000/day (expandable via advanced KYC & income docs).',
        'docs',
        'US$ 3.000 ret. / 6k dep.',
        'US$ 3k out / 6k in',
      ),
      monthly: documentedField(
        'Retiro moneda local: hasta US$ 10.000/mes · depósito moneda local: hasta US$ 6.000/mes (ampliable vía verificación avanzada y respaldo de ingresos).',
        'Local currency withdrawal: up to US$ 10,000/month · local currency deposit: up to US$ 6,000/month (expandable with advanced verification & proof of income).',
        'docs',
        'US$ 10.000 ret. / 6k dep.',
        'US$ 10k out / 6k in',
      ),
    },
  },
  {
    id: 'global66',
    name: 'Global66',
    kind: 'wallet',
    officialUrl: 'https://www.global66.com/',
    sourceName: 'Global66 · Centro de Ayuda',
    sourceUrl: 'https://ayuda.global66.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_mep_ccl', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Tipo de cambio y costo de envío informados antes de confirmar.',
    commissionsEn:
      'Exchange rate and transfer fee shown prior to confirmation.',
    conditionsEs:
      'Cuenta global multimoneda para envíos internacionales (envíos > US$ 20.000 requieren documentación de origen de fondos).',
    conditionsEn:
      'Global multi-currency account for cross-border transfers (transfers > US$ 20,000 require source-of-funds documentation).',
    verificationEs: 'DNI/pasaporte y validación de residencia.',
    verificationEn: 'ID/passport and residence verification.',
    comparadolarSlugs: ['global66'],
    customLimits: {
      perOperation: documentedField(
        'Envíos internacionales: mínimo US$ 20 y máximo US$ 30.000 por transacción (envíos > US$ 20.000 requieren documentación de origen de fondos).',
        'International transfers: min US$ 20, max US$ 30,000 per transaction (transfers > US$ 20,000 require source-of-funds docs).',
      ),
      daily: documentedField(
        'Global66 no fija tope diario propio; rige el máximo de US$ 30.000 por envío y el límite diario de tu banco emisor.',
        'Global66 sets no fixed daily cap; US$ 30,000 per-tx cap and your sending bank daily limit apply.',
        'docs',
        'Sin tope fijo (máx. 30k/op)',
        'No fixed cap (30k/tx max)',
      ),
      monthly: documentedField(
        'Sin límite mensual fijo propio de Global66 (sujeto a tu banco emisor y validación de origen de fondos > US$ 20.000).',
        'No fixed monthly cap from Global66 (sending bank limits and > US$ 20,000 compliance review apply).',
        'docs',
        'Ilimitado (s/banco)',
        'Unlimited (bank cap)',
      ),
    },
  },
  {
    id: 'buenbit',
    name: 'Buenbit',
    kind: 'exchange',
    officialUrl: 'https://buenbit.com/',
    sourceName: 'Buenbit · Centro de Ayuda y Límites',
    sourceUrl: 'https://buenbit.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread incluido en cotización totalAsk/totalBid; depósitos cripto $ 0 y envíos on-chain según red.',
    commissionsEn:
      'Spread built into totalAsk/totalBid; crypto deposits $ 0 and on-chain withdrawal network fees apply.',
    conditionsEs:
      'PSAV argentino con CVU/CBU en ARS y operatoria 24/7 en stablecoins. Discontinuó depósitos y retiros directos de USD bancarios / Dólar MEP (operatoria dólar vía stablecoins).',
    conditionsEn:
      'Argentine VASP with local ARS CVU/CBU rails and 24/7 stablecoin trading. Direct bank USD / MEP deposits and withdrawals were discontinued (USD value routed via stablecoins).',
    verificationEs:
      'DNI, selfie biométrica y justificación de ingresos para ampliar cupo inicial.',
    verificationEn:
      'Argentine ID, biometrics, and income docs to raise initial tier.',
    criptoyaSlugs: ['buenbit'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Sin tope regulatorio BCRA en cripto y riel CVU/CBU ARS con piso BCRA de 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día. Discontinuó depósitos y retiros directos de USD bancarios. En cuentas nuevas rige tope inicial acotado por UIF/compliance, ampliable con respaldo de ingresos.`,
        `No fixed BCRA crypto cap and local ARS CVU/CBU rail under BCRA 15,000 UVA${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day floor. Direct bank USD deposits/withdrawals are discontinued. New accounts start with an AML baseline expandable with income proof.`,
        'docs',
        uvaValue
          ? `${formatCompactArs(15_000 * uvaValue)} · KYC`
          : 'Piso CVU · KYC',
        uvaValue
          ? `~ARS ${((15_000 * uvaValue) / 1_000_000).toFixed(1)}M · KYC`
          : 'CVU floor · KYC',
      ),
      monthly: documentedField(
        'Sin cupo mensual fijo normativo; cuentas nuevas arrancan con tope inicial bajo en Perfil > Límites y pasan a operatoria amplia/ilimitada según capacidad económica demostrada.',
        'No fixed statutory monthly cap; new accounts start with a lower compliance baseline in Profile > Limits and expand to high/unlimited capacity with income proof.',
        'docs',
        'Ilimitado (tras respaldo)',
        'Unlimited (with proof)',
      ),
      deposits: documentedField(
        'Depósitos cripto on-chain $ 0 sin tope fijo; depósitos ARS por CVU/CBU según perfil. No admite depósitos bancarios directos en USD.',
        'On-chain crypto deposits free without fixed cap; ARS CVU/CBU per profile. Direct bank USD deposits are not supported.',
      ),
      withdrawals: documentedField(
        'Retiros ARS a CVU/CBU y retiros cripto on-chain (fee de red). No admite retiros bancarios directos en USD tradicional (solo vía cripto/stablecoins).',
        'ARS CVU/CBU withdrawals and on-chain crypto withdrawals (network fee). Direct bank USD withdrawals are not supported (use stablecoins).',
      ),
      transfers: documentedField(
        'Sin riel bancario USD directo; transferencias ARS locales y envíos cripto 24/7 según perfil.',
        'No direct bank USD rail; local ARS and 24/7 on-chain transfers per profile.',
      ),
    }),
  },
  {
    id: 'cryptomkt',
    name: 'CryptoMKT / CryptoMKT Pro',
    kind: 'exchange',
    officialUrl: 'https://www.cryptomkt.com/',
    sourceName: 'CryptoMarket Support · Verification Tiers & Limits',
    sourceUrl: 'https://www.cryptomkt.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      '0% comisión en depósitos/retiros ARS por transferencia; comisión spot según libro Pro.',
    commissionsEn:
      '0% ARS bank deposit/withdrawal fee; Pro order-book maker/taker fees apply.',
    conditionsEs:
      'Opera en Argentina como PSAV con transferencias ARS locales.',
    conditionsEn: 'Operates in Argentina via local ARS bank/CVU rails.',
    verificationEs:
      'Perfiles Basic (US$ 850), Trader (US$ 50.000) y Trader Plus (ilimitado con origen de fondos).',
    verificationEn:
      'Tiers: Basic (US$ 850), Trader (US$ 50,000), Trader Plus (unlimited with proof).',
    criptoyaSlugs: ['cryptomkt', 'cryptomktpro'],
    customLimits: {
      daily: documentedField(
        'Opera dentro del cupo móvil de 30 días según perfil: hasta US$ 850 en Basic, US$ 50.000 en Trader e ilimitado en Trader Plus.',
        'Draws from 30-day rolling allowance by tier: up to US$ 850 (Basic), US$ 50,000 (Trader), or unlimited (Trader Plus).',
        'docs',
        'Hasta US$ 850 (base)',
        'Up to US$ 850 (base)',
      ),
      monthly: documentedField(
        'Perfil Basic inicial: US$ 850 cada 30 días · Perfil Trader (domicilio + actividad): US$ 50.000 cada 30 días · Trader Plus (origen de fondos): ilimitado.',
        'Basic tier: US$ 850 per 30 days · Trader tier (address + profession): US$ 50,000 per 30 days · Trader Plus (source of funds): unlimited.',
        'docs',
        'US$ 850 (→ US$ 50k)',
        'US$ 850 (→ US$ 50k)',
      ),
    },
  },
  {
    id: 'grabrfi',
    name: 'GrabrFi',
    kind: 'wallet',
    officialUrl: 'https://www.grabrfi.com/',
    sourceName: 'GrabrFi Help Center · Top-up, Withdrawal & Card Limits',
    sourceUrl: 'https://www.grabrfi.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Comisiones de fondeo/retiro local ARS y tipo de cambio informados antes de confirmar.',
    commissionsEn:
      'Local ARS top-up/withdrawal fees and FX spread shown before confirmation.',
    conditionsEs:
      'Cuenta global en EE. UU. con riel de fondeo y retiro en pesos argentinos (CBU/CVU).',
    conditionsEn:
      'US digital dollar account with local Argentine ARS funding and withdrawal rails.',
    verificationEs: 'Pasaporte/DNI vigente, selfie y verificación KYC.',
    verificationEn: 'Valid passport/ID, selfie, and KYC verification.',
    comparadolarSlugs: ['grabrfi'],
    customLimits: {
      perOperation: documentedField(
        'Recarga en moneda local hasta US$ 2.000/op · retiro a banco local ARS hasta US$ 5.000/op.',
        'In-app local currency top-up up to US$ 2,000/tx · local ARS bank withdrawal up to US$ 5,000/tx.',
      ),
      daily: documentedField(
        'Retiro a moneda local: hasta US$ 5.000/día · recarga en moneda local: hasta US$ 2.000/día.',
        'Withdrawal to local currency: up to US$ 5,000/day · local currency top-up: up to US$ 2,000/day.',
        'docs',
        'US$ 5.000 ret. / 2k dep.',
        'US$ 5k out / 2k in',
      ),
      monthly: documentedField(
        'Retiro a moneda local: hasta US$ 20.000/mes · recarga en moneda local: hasta US$ 15.000/mes.',
        'Local currency withdrawal: up to US$ 20,000/month · local currency top-up: up to US$ 15,000/month.',
        'docs',
        'US$ 20.000 ret. / 15k dep.',
        'US$ 20k out / 15k in',
      ),
      annual: documentedField(
        'Retiro y recarga en moneda local: hasta US$ 180.000/año.',
        'Local currency withdrawals and top-ups: up to US$ 180,000/year.',
        'docs',
        'US$ 180.000 (anual)',
        'US$ 180,000 (annual)',
      ),
    },
  },
  {
    id: 'vitawallet',
    name: 'Vita Wallet',
    kind: 'wallet',
    officialUrl: 'https://vitawallet.io/',
    sourceName: 'Vita Wallet Help · Límites Argentina y Cuentas Empresa',
    sourceUrl: 'https://vitawallet.io/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread cambiario y tarifas por envío internacional o retiro ARS mostrados en app.',
    commissionsEn:
      'FX spread and payout fees displayed prior to confirmation in app.',
    conditionsEs:
      'Billetera multi-divisa con cobros internacionales y retiros locales en ARS.',
    conditionsEn:
      'Multi-currency wallet supporting cross-border payouts and local ARS withdrawals.',
    verificationEs:
      'DNI argentino, biometría y documentación de respaldo para ampliar límites.',
    verificationEn:
      'Argentine ID, biometrics, and supporting docs to raise caps.',
    comparadolarSlugs: ['vitawallet'],
    criptoyaSlugs: ['vitawallet'],
    customLimits: {
      daily: documentedField(
        'Opera dentro del cupo mensual base de US$ 2.500 (personas en Argentina); ampliable mediante verificación de cumplimiento en soporte.',
        'Draws from base US$ 2,500 monthly cap (individuals in Argentina); expandable via compliance verification.',
        'docs',
        'Hasta US$ 2.500 (cupo mes)',
        'Up to US$ 2.5k (month pool)',
      ),
      monthly: documentedField(
        'Base estándar personas Argentina: US$ 2.500/mes (cubre envíos internacionales, P2P, cripto y retiros propios); cuentas empresa base US$ 40.000/mes (ampliable con documentación).',
        'Default individual baseline (Argentina): US$ 2,500/month (covers wires, crypto, P2P & withdrawals); business baseline US$ 40,000/month (expandable).',
        'docs',
        'US$ 2.500 (→ US$ 40k emp.)',
        'US$ 2,500 (→ US$ 40k biz)',
      ),
    },
  },
  {
    id: 'mexc',
    name: 'MEXC / MEXC P2P',
    kind: 'exchange',
    officialUrl: 'https://www.mexc.com/',
    sourceName: 'MEXC Help Center · KYC Tiers & Withdrawal Limits',
    sourceUrl: 'https://www.mexc.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Tarifario spot maker/taker publicado en mexc.com; P2P 0% taker; retiros on-chain por red.',
    commissionsEn:
      'Published spot maker/taker fees on mexc.com; P2P zero taker fee; network withdrawal fees.',
    conditionsEs: 'Exchange internacional con mercado P2P en pesos argentinos.',
    conditionsEn: 'International spot exchange with Argentine ARS P2P rail.',
    verificationEs:
      'Primary KYC (documento oficial), Advanced KYC e Institucional.',
    verificationEn:
      'Primary KYC (government ID), Advanced KYC, and Institutional.',
    criptoyaSlugs: ['mexc', 'mexcp2p'],
    customLimits: {
      daily: documentedField(
        'Retiro cripto cada 24 h: Primary KYC 80 BTC · Advanced KYC 200 BTC · Institucional 400 BTC.',
        '24h crypto withdrawal: Primary KYC 80 BTC · Advanced KYC 200 BTC · Institutional 400 BTC.',
        'docs',
        '80 BTC/día (base KYC)',
        '80 BTC/day (KYC base)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado en retiros cripto o spot (opera por límite móvil de 24 h; P2P según anuncio y nivel KYC).',
        'No fixed monthly cap published for spot/crypto withdrawals (24h limit applies; P2P per ad & KYC tier).',
        'docs',
        'Ilimitado',
        'Unlimited',
      ),
    },
  },
  {
    id: 'bingx',
    name: 'BingX P2P',
    kind: 'exchange',
    officialUrl: 'https://bingx.com/',
    sourceName: 'BingX Support · KYC & 24h Withdrawal Limits',
    sourceUrl: 'https://bingx.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'BTC'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'P2P sin comisión taker; spot 0,1% y retiros según red en /api/fees.',
    commissionsEn:
      'Zero P2P taker fee; 0.1% spot fee; network withdrawal fees from /api/fees.',
    conditionsEs: 'Mercado P2P en ARS con saldo unificado.',
    conditionsEn: 'ARS P2P marketplace with unified wallet.',
    verificationEs:
      'Sin KYC hasta 20.000 USDT/24h; KYC avanzado eleva a 5M USDT.',
    verificationEn: 'Basic 20,000 USDT/24h; Advanced KYC raises to 5M USDT.',
    criptoyaSlugs: ['bingxp2p', 'bingx'],
    customLimits: {
      daily: documentedField(
        'Base inicial (básico/sin KYC completo): 20.000 USDT cada 24 h · KYC Avanzado verificado: hasta 5.000.000 USDT cada 24 h.',
        'Initial basic cap: 20,000 USDT per 24h · Verified Advanced KYC: up to 5,000,000 USDT per 24h.',
        'docs',
        '20.000 USDT (→ 5M KYC)',
        '20k USDT (→ 5M KYC)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado en retiros cripto (opera por cupo móvil de 24 h).',
        'No fixed monthly cap published for crypto withdrawals (24h rolling limit applies).',
        'docs',
        'Ilimitado',
        'Unlimited',
      ),
    },
  },
  {
    id: 'htx',
    name: 'HTX P2P (ex Huobi)',
    kind: 'exchange',
    officialUrl: 'https://www.htx.com/',
    sourceName: 'HTX Support · Verification Levels & Limits',
    sourceUrl: 'https://www.htx.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'BTC'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'P2P 0% taker; spot 0,2% base; retiro on-chain según red.',
    commissionsEn: '0% P2P taker fee; 0.2% base spot fee; network fees apply.',
    conditionsEs: 'Mercado P2P internacional en ARS.',
    conditionsEn: 'International P2P marketplace supporting ARS.',
    verificationEs: 'KYC Nivel 1 básico hasta Niveles 2/3 para ampliar topes.',
    verificationEn: 'Basic Level 1 KYC up to Levels 2/3 for higher caps.',
    criptoyaSlugs: ['huobip2p', 'htx'],
    customLimits: {
      daily: documentedField(
        'Retiro cripto cada 24 h: L1 Basic 5 BTC · L2 Primary 200 BTC · L3 Advanced hasta 3.000 BTC.',
        '24h crypto withdrawal: L1 Basic 5 BTC · L2 Primary 200 BTC · L3 Advanced up to 3,000 BTC.',
        'docs',
        '5 BTC/día (base KYC)',
        '5 BTC/day (KYC base)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado en retiros cripto (sujeto al límite diario equivalente en BTC).',
        'No fixed monthly cap published for crypto withdrawals (daily BTC-equivalent cap applies).',
        'docs',
        'Ilimitado',
        'Unlimited',
      ),
    },
  },
  {
    id: 'weex',
    name: 'WEEX P2P',
    kind: 'exchange',
    officialUrl: 'https://www.weex.com/',
    sourceName: 'WEEX Support · KYC & Withdrawal Rules',
    sourceUrl: 'https://www.weex.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USDT', 'BTC'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'P2P según anuncio; retiros USDT por red listados en CriptoYa /api/fees.',
    commissionsEn:
      'P2P per merchant quote; USDT network withdrawal fees on /api/fees.',
    conditionsEs: 'Exchange internacional con mercado P2P ARS.',
    conditionsEn: 'International exchange with ARS P2P market.',
    verificationEs: 'KYC Nivel 1/2 y niveles VIP.',
    verificationEn: 'Level 1/2 KYC and VIP tiers.',
    criptoyaSlugs: ['weexp2p', 'weex'],
    customLimits: {
      daily: documentedField(
        'VIP 0 sin KYC: 10.000 USDT/24 h · VIP 0 con KYC completado: 1.000.000 USDT/24 h (ampliable según VIP hasta 5M+ USDT/24 h).',
        'VIP 0 unverified: 10,000 USDT/24h · VIP 0 KYC-verified: 1,000,000 USDT/24h (scales up to 5M+ USDT/24h with VIP levels).',
        'docs',
        '10.000 USDT (→ 1M+)',
        '10k USDT (→ 1M+)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado (opera por ventana de 24 h y nivel VIP).',
        'No fixed monthly cap published (governed by 24h window and VIP tier).',
        'docs',
        'Ilimitado',
        'Unlimited',
      ),
    },
  },
  {
    id: 'kraken',
    name: 'Kraken',
    kind: 'exchange',
    officialUrl: 'https://www.kraken.com/',
    sourceName: 'Kraken Support · Verification Levels & Limits',
    sourceUrl: 'https://support.kraken.com/',
    sourceType: 'official_docs',
    currencies: ['USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Kraken Pro con esquema maker/taker escalonado por volumen 30d; retiro cripto según red.',
    commissionsEn:
      'Kraken Pro tiered 30d maker/taker schedule; crypto withdrawal network fees apply.',
    conditionsEs:
      'Exchange regulado internacional (referencia USDT/USD pública); sin riel ARS.',
    conditionsEn:
      'Regulated international exchange (public USDT/USD market); no ARS rails.',
    verificationEs:
      'Cuenta verificada estándar y Personal Account with Higher Limits (Pro).',
    verificationEn:
      'Standard verified account and Personal Account with Higher Limits (Pro).',
    criptoyaSlugs: ['kraken'],
    customLimits: {
      daily: personalizedField(
        'Retiros cripto con límites dinámicos según historial y uso de cuenta; efectivo estándar < US$ 100.000/mes (ampliable con Personal Account with Higher Limits / Pro).',
        'Dynamic crypto withdrawal limits scaling with account history; standard cash under US$ 100,000/month (upgradable via Higher Limits / Pro).',
        'Dinámico (s/cuenta)',
        'Dynamic (per account)',
      ),
      monthly: documentedField(
        'Retiros cripto dinámicos sin tope fijo estándar publicado; depósitos/retiros en efectivo estándar < US$ 100.000/mes (ampliable en Pro).',
        'Dynamic crypto withdrawals without a fixed published retail cap; standard cash limits under US$ 100,000/month (higher on Pro).',
        'docs',
        'Dinámico (<100k fiat)',
        'Dynamic (<100k fiat)',
      ),
    },
  },
  {
    id: 'bitfinex',
    name: 'Bitfinex P2P',
    kind: 'exchange',
    officialUrl: 'https://www.bitfinex.com/',
    sourceName: 'Bitfinex Support · Verification & Withdrawal Limits',
    sourceUrl: 'https://www.bitfinex.com/',
    sourceType: 'official_docs',
    currencies: ['USD', 'USDT', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spot maker 0,1% / taker 0,2%; P2P según anuncio; retiro on-chain por red.',
    commissionsEn:
      'Spot 0.1% maker / 0.2% taker; P2P per ad; network withdrawal fees.',
    conditionsEs: 'Requiere verificación Basic Plus o superior para retirar.',
    conditionsEn: 'Basic Plus verification or higher required for withdrawals.',
    verificationEs: 'Basic Plus (KYC básico) hasta Full Verification.',
    verificationEn: 'Basic Plus up to Full Verification.',
    criptoyaSlugs: ['bitfinexp2p', 'bitfinex'],
    customLimits: {
      daily: documentedField(
        'Sin límite máximo diario para depósitos ni retiros cripto/USDT en cuentas verificadas Basic Plus+ (solo mínimos de red).',
        'No maximum daily cap for crypto/USDT deposits or withdrawals on Basic Plus+ verified accounts (network minimums only).',
        'docs',
        'Ilimitado cripto',
        'Unlimited crypto',
      ),
      monthly: documentedField(
        'Sin límite máximo mensual en operatoria y retiros de stablecoins/cripto con verificación Basic Plus o superior.',
        'No fixed monthly cap on stablecoin/crypto trading and withdrawals for Basic Plus+ verified accounts.',
        'docs',
        'Ilimitado cripto',
        'Unlimited crypto',
      ),
    },
  },
  {
    id: 'airtm',
    name: 'Airtm',
    kind: 'wallet',
    officialUrl: 'https://www.airtm.com/',
    sourceName: 'Airtm Help · P2P & USA Virtual Account Limits',
    sourceUrl: 'https://www.airtm.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDC', 'USDT'],
    operations: ['p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Comisión variable de red P2P incluida en cotización; cuenta virtual EE. UU. según tarifa.',
    commissionsEn:
      'Variable P2P spread built into quote; US Virtual Account fees apply.',
    conditionsEs:
      'Red P2P entre bancos/billeteras AR y USDC + Cuenta Virtual USA.',
    conditionsEn:
      'P2P network bridging local ARS rails with USDC + US Virtual Account.',
    verificationEs: 'KYC con documento y selfie para P2P y cuenta EE. UU.',
    verificationEn: 'ID and selfie KYC for P2P and US virtual account.',
    criptoyaSlugs: ['airtm'],
    customLimits: {
      perOperation: documentedField(
        'Tarjeta virtual prepaga/débito hasta US$ 2.000 por transacción; P2P según método de pago y nivel KYC.',
        'Prepaid/debit virtual card up to US$ 2,000 per transaction; P2P limits vary by payment method and KYC level.',
      ),
      daily: documentedField(
        'Cuentas nuevas (primeros 90 días): retiros hasta US$ 2.500 USDC/día; luego escala progresivamente según nivel KYC.',
        'New accounts (first 90 days): withdrawals up to US$ 2,500 USDC/day; scales progressively by KYC tier afterward.',
        'docs',
        'US$ 2.500 (90d) · KYC',
        'US$ 2.5k (90d) · KYC',
      ),
      monthly: documentedField(
        'Cuentas nuevas (primeros 90 días): retiros hasta US$ 10.000 USDC/mes; luego escala progresivamente según nivel KYC.',
        'New accounts (first 90 days): withdrawals up to US$ 10,000 USDC/month; scales progressively by KYC tier afterward.',
        'docs',
        'US$ 10.000 (90d) · KYC',
        'US$ 10k (90d) · KYC',
      ),
    },
  },
  {
    id: 'xapo',
    name: 'Xapo Bank',
    kind: 'bank',
    officialUrl: 'https://www.xapobank.com/',
    sourceName: 'Xapo Bank Help · Transfers, Lightning & Card Limits',
    sourceUrl: 'https://www.xapobank.com/',
    sourceType: 'official_docs',
    currencies: ['USD', 'USDT', 'USDC', 'BTC'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Membresía anual estándar US$ 1.000; pagos tarjeta y transferencias según tarifa Xapo.',
    commissionsEn:
      'Standard US$ 1,000 annual membership; card and wire fees per schedule.',
    conditionsEs:
      'Banco privado licenciado en Gibraltar (USD y BTC); no opera pesos argentinos ni CVU/CBU.',
    conditionsEn:
      'Gibraltar-licensed private bank (USD & BTC); no Argentine ARS/CBU rails.',
    verificationEs: 'KYC bancario internacional completo y membresía activa.',
    verificationEn: 'Full international bank KYC and active membership.',
    criptoyaSlugs: ['xapo'],
    customLimits: {
      daily: documentedField(
        'Bitcoin Lightning hasta US$ 1.000 por transferencia (sin fee de procesamiento Xapo; routing máx. 15 satoshis); topes de tarjeta y transferencias bancarias según configuración en app.',
        'Bitcoin Lightning up to US$ 1,000 per transfer (no Xapo fee; routing capped at 15 satoshis); card & wire caps per in-app settings.',
        'docs',
        'LN US$ 1k/tx · s/app',
        'LN US$ 1k/tx · in-app',
      ),
      monthly: personalizedField(
        'Sin tope mensual fijo publicado; consultar topes de tarjeta y transferencias en la app Xapo Bank.',
        'No fixed public monthly ceiling; check card and transfer caps inside Xapo Bank app.',
        'Según app / perfil',
        'Per app / profile',
      ),
    },
  },
  {
    id: 'buda',
    name: 'Buda.com',
    kind: 'exchange',
    officialUrl: 'https://www.buda.com/',
    sourceName: 'Buda.com Support · Límites y Estado Argentina',
    sourceUrl: 'https://www.buda.com/',
    sourceType: 'official_docs',
    currencies: ['USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Comisión maker/taker escalonada; retiros cripto según tarifa de red.',
    commissionsEn:
      'Tiered maker/taker spot fee; network withdrawal fees apply.',
    conditionsEs:
      'Aviso: Buda suspendió definitivamente depósitos, retiros y pares en pesos argentinos (ARS) desde el 12/06/2023; solo cripto/otros países.',
    conditionsEn:
      'Notice: Buda permanently discontinued Argentine ARS deposits, withdrawals, and pairs on 2023-06-12; crypto/other countries only.',
    verificationEs: 'Verificación inicial y prueba de residencia.',
    verificationEn: 'Initial KYC plus proof of residence.',
    criptoyaSlugs: ['buda'],
    customLimits: {
      daily: personalizedField(
        'Sin soporte fiat ARS en Argentina desde el 12/06/2023; topes en cripto y otros mercados según nivel de verificación en buda.com.',
        'ARS fiat suspended in Argentina since 2023-06-12; crypto and other markets subject to account verification tier at buda.com.',
        'Sin ARS · s/KYC',
        'No ARS · per KYC',
      ),
      monthly: personalizedField(
        'Sin soporte fiat ARS en Argentina; topes en cripto y otros mercados activos según nivel KYC.',
        'No ARS fiat support in Argentina; crypto and other active markets per KYC verification level.',
        'Sin ARS · s/KYC',
        'No ARS · per KYC',
      ),
    },
  },
  {
    id: 'peanut',
    name: 'Peanut',
    kind: 'wallet',
    officialUrl: 'https://www.peanut.me/',
    sourceName: 'Peanut · Documentación y Límites QR',
    sourceUrl: 'https://www.peanut.me/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Sin tarifa fija aparte en pagos QR; spread de conversión incluido en la cotización all-in.',
    commissionsEn:
      'No separate fixed fee on QR payments; conversion spread included in the all-in quote.',
    conditionsEs:
      'Pagos en Argentina solo mediante códigos QR compatibles de Mercado Pago (no MODO ni Cuenta DNI).',
    conditionsEn:
      'Argentina QR payments support Mercado Pago-compatible codes only (not MODO or Cuenta DNI).',
    verificationEs: 'Verificación de identidad y controles AML por nivel.',
    verificationEn: 'Identity verification and tiered AML controls.',
    comparadolarSlugs: ['peanut'],
    criptoyaSlugs: ['peanut'],
    customLimits: {
      perOperation: documentedField(
        'Pago individual QR Mercado Pago: hasta US$ 2.000 equivalentes.',
        'Individual Mercado Pago QR payment: up to US$ 2,000 equivalent.',
      ),
      daily: documentedField(
        'Hasta US$ 2.000 por pago QR (con verificación local LATAM comparte cupo mensual combinado de US$ 2.000).',
        'Up to US$ 2,000 per QR payment (with local LATAM verification it shares a US$ 2,000 monthly combined cap).',
        'docs',
        'US$ 2.000 / pago QR',
        'US$ 2,000 / QR pay',
      ),
      monthly: documentedField(
        'Con verificación local LATAM: límite combinado de US$ 2.000/mes (depósitos, retiros y pagos QR); consultar nivel vigente en la app.',
        'With local LATAM verification: US$ 2,000/month combined limit (deposits, withdrawals & QR payments); check active tier in app.',
        'docs',
        'US$ 2.000/mes (LATAM)',
        'US$ 2,000/mo (LATAM)',
      ),
    },
  },
  {
    id: 'foxbit',
    name: 'Foxbit',
    kind: 'exchange',
    officialUrl: 'https://foxbit.com.br/',
    sourceName: 'Foxbit Support · Account Levels & BRL Limits',
    sourceUrl: 'https://foxbit.com.br/',
    sourceType: 'official_docs',
    currencies: ['BRL', 'USDT', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Comisión maker/taker spot BRL; retiros cripto por red (/api/fees).',
    commissionsEn: 'BRL spot maker/taker fees; crypto network withdrawal fees.',
    conditionsEs:
      'Exchange brasileño (Pix/BRL hacia CPF propio); listado en CriptoYa /api/fees.',
    conditionsEn:
      'Brazilian exchange (BRL via Pix to same CPF); listed in CriptoYa /api/fees.',
    verificationEs:
      'Nivel Simple (R$ 5k/mes) y Verified (R$ 75k dep / R$ 300k ret).',
    verificationEn:
      'Simple tier (R$ 5k/mo) and Verified tier (R$ 75k in / R$ 300k out).',
    criptoyaSlugs: ['foxbit'],
    customLimits: {
      daily: documentedField(
        'Opera dentro del cupo mensual por nivel: R$ 5.000/mes en nivel Simple (cripto bloqueado) y hasta R$ 75k dep. / R$ 300k ret. BRL en nivel Verificado.',
        'Draws from monthly level cap: R$ 5,000/mo on Simple (crypto locked), up to R$ 75k deposits / R$ 300k BRL withdrawals on Verified.',
        'docs',
        'Hasta R$ 5.000 (Simple)',
        'Up to R$ 5,000 (Simple)',
      ),
      monthly: documentedField(
        'Nivel Simple: R$ 5.000/mes totales BRL · Nivel Verificado (documentos + selfie): R$ 75.000/mes depósitos y R$ 300.000/mes retiros BRL vía Pix.',
        'Simple tier: R$ 5,000/month BRL total · Verified tier: R$ 75,000/month BRL deposits & R$ 300,000/month withdrawals via Pix.',
        'docs',
        'R$ 5.000 (→ R$ 300k BRL)',
        'R$ 5,000 (→ R$ 300k BRL)',
      ),
    },
  },
  {
    id: 'brasilbitcoin',
    name: 'Brasil Bitcoin',
    kind: 'exchange',
    officialUrl: 'https://brasilbitcoin.com.br/',
    sourceName: 'Brasil Bitcoin · Perfis de Verificação e Limites',
    sourceUrl: 'https://brasilbitcoin.com.br/',
    sourceType: 'official_docs',
    currencies: ['BRL', 'USDT', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Comisión spot BRL y tarifas de retiro por red en CriptoYa /api/fees.',
    commissionsEn: 'BRL spot fees and network withdrawal fees on /api/fees.',
    conditionsEs: 'Exchange brasileño vía Pix/TED a CPF propio.',
    conditionsEn: 'Brazilian exchange via Pix/TED for same-CPF accounts.',
    verificationEs:
      'Perfil 1 (documentos: R$ 50k dep/mes y retiros ilimitados) y Perfil 2 personalizado.',
    verificationEn:
      'Verified 1 (R$ 50k/mo deposits & unlimited withdrawals) and Verified 2.',
    criptoyaSlugs: ['brasilbitcoin'],
    customLimits: {
      daily: documentedField(
        'Perfil Verificado 1: retiros BRL y cripto/USDT ilimitados (sujeto a controles AML); depósitos Pix/TED dentro del cupo de R$ 50.000/mes.',
        'Verified 1 profile: unlimited BRL & crypto/USDT withdrawals (subject to AML); Pix/TED deposits within R$ 50,000/month.',
        'docs',
        'Ilimitado ret. (Verif. 1)',
        'Unlimited out (Verif. 1)',
      ),
      monthly: documentedField(
        'Sin verificar: R$ 10.000 acumulados (sin retiros) · Verificado 1: R$ 50.000/mes depósitos Pix/TED y retiros BRL/cripto ilimitados (ampliable en Verificado 2).',
        'Unverified: R$ 10,000 deposit cap (withdrawals disabled) · Verified 1: R$ 50,000/mo deposits & unlimited BRL/crypto withdrawals.',
        'docs',
        'R$ 50k dep. / Ilimitado ret.',
        'R$ 50k in / Unlimited out',
      ),
    },
  },
  {
    id: 'vibrant',
    name: 'Vesseo (ex Vibrant)',
    kind: 'wallet',
    officialUrl: 'https://vesseoapp.com/',
    sourceName: 'Vesseo (ex Vibrant) · Sitio Oficial',
    sourceUrl: 'https://vesseoapp.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDC', 'USDT'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Tarifas de red Stellar y rampas fiat según proveedor.',
    commissionsEn: 'Stellar network fees and third-party fiat ramp spreads.',
    conditionsEs:
      'Billetera de autocustodia en red Stellar (USDC); programa de rendimientos finalizado el 04/01/2026; rampas fiat según proveedor y KYC.',
    conditionsEn:
      'Self-custody USDC wallet on Stellar; rewards yield program ended on 2026-01-04; local fiat ramps depend on partner and KYC.',
    verificationEs: 'KYC requerido únicamente al usar rampas fiat locales.',
    verificationEn: 'KYC required on third-party local fiat ramps.',
    comparadolarSlugs: ['vesseo'],
    criptoyaSlugs: ['vibrant', 'vesseo'],
    customLimits: {
      daily: documentedField(
        'Operaciones self-custody on-chain sin tope de billetera; ingresos y egresos en ARS sujetos a la rampa local y nivel KYC.',
        'Self-custody on-chain transfers without wallet ceiling; local ARS fiat ramps depend on partner KYC limits.',
        'docs',
        'Autocustodia · rampa KYC',
        'Self-custody · KYC ramp',
      ),
      monthly: personalizedField(
        'Sin tope mensual propio en billetera cripto de autocustodia; rampas fiat según socio y nivel KYC.',
        'No fixed wallet ceiling in self-custody crypto; local fiat ramps depend on partner KYC tier.',
        'Autocustodia · fiat s/KYC',
        'Self-custody · fiat KYC',
      ),
    },
  },
  {
    id: 'x4t',
    name: 'X4T',
    kind: 'exchange',
    officialUrl: 'https://x4t.com/',
    sourceName: 'X4T Support · Verification & Operational Limits',
    sourceUrl: 'https://x4t.com/',
    sourceType: 'official_docs',
    currencies: ['USD', 'USDT', 'USDC', 'BTC'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Comisiones de conversión y retiros BEP20/red por tarifario en x4t.com.',
    commissionsEn:
      'Conversion spreads and BEP20/network withdrawal fees per x4t.com schedule.',
    conditionsEs:
      'Exchange regional (Paraguay) orientado a PYG, USD y stablecoins; efectivo/bancos requiere KYC.',
    conditionsEn:
      'Regional exchange (Paraguay) supporting PYG, USD & stablecoins; cash and bank rails require KYC.',
    verificationEs:
      'KYC obligatorio según método fiat/bancario y nivel de cuenta.',
    verificationEn: 'Mandatory KYC based on bank/cash rail and account tier.',
    criptoyaSlugs: ['x4t'],
    customLimits: {
      daily: personalizedField(
        'Límites y mínimos operativos según par, método de pago y KYC en x4t.com.',
        'Operational limits and minimums per pair, payment rail, and KYC at x4t.com.',
        'Según KYC / método',
        'Per KYC / method',
      ),
      monthly: personalizedField(
        'Límites y mínimos operativos según par, método de pago y KYC en x4t.com.',
        'Operational limits and minimums per pair, payment rail, and KYC at x4t.com.',
        'Según KYC / método',
        'Per KYC / method',
      ),
    },
  },
  {
    id: 'saldoar',
    name: 'SaldoAR',
    kind: 'exchange',
    officialUrl: 'https://saldo.com.ar/',
    sourceName: 'Saldo.com.ar · Funcionamiento y Verificación',
    sourceUrl: 'https://saldo.com.ar/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC'],
    operations: ['p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Cotización neta directa según par y medio de pago.',
    commissionsEn: 'Net exchange rate calculated per pair and payment method.',
    conditionsEs:
      'Puente P2P entre saldos digitales internacionales, cripto y cuentas bancarias/CVU en ARS.',
    conditionsEn:
      'P2P bridge connecting international wallets, crypto, and Argentine ARS bank rails.',
    verificationEs:
      'KYC digital requerido para montos mayores o determinados medios de pago.',
    verificationEn:
      'Digital KYC required for higher volumes or restricted payment methods.',
    comparadolarSlugs: ['saldoar'],
    criptoyaSlugs: ['saldo'],
    customLimits: {
      daily: documentedField(
        'Sin tope rígido diario publicado por la plataforma; las órdenes se fraccionan según liquidez P2P disponible y límites del banco/medio elegido (ampliable con KYC).',
        'No rigid public daily cap; orders execute per P2P liquidity and your payment rail limits (expandable with KYC).',
        'docs',
        'Ilimitado (s/orden y banco)',
        'Unlimited (order & bank)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo predeterminado (limitado por tu perfil KYC, disponibilidad de contrapartes y reglas del riel utilizado).',
        'No fixed public monthly cap (governed by KYC tier, peer liquidity, and underlying bank/wallet caps).',
        'docs',
        'Ilimitado (s/KYC y riel)',
        'Unlimited (KYC & rail)',
      ),
    },
  },
  {
    id: 'eldoradop2p',
    name: 'El Dorado P2P',
    kind: 'exchange',
    officialUrl: 'https://eldorado.io/',
    sourceName: 'El Dorado · Mercado P2P LATAM',
    sourceUrl: 'https://eldorado.io/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC'],
    operations: ['p2p', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Tasa neta P2P según anuncio y retiro por red.',
    commissionsEn: 'Net P2P quote per offer; network fees on withdrawal.',
    conditionsEs:
      'SuperApp P2P latinoamericana para dólares digitales y pesos argentinos.',
    conditionsEn:
      'Latin American P2P marketplace for digital dollars and local ARS.',
    verificationEs: 'KYC por niveles según volumen acumulado.',
    verificationEn: 'Tiered KYC scaling with cumulative volume.',
    criptoyaSlugs: ['eldoradop2p'],
    customLimits: {
      daily: documentedField(
        'Sin tope duro único de plataforma: depende de los límites de cada anuncio P2P verificado y tu nivel KYC (ampliable aumentando historial y validación).',
        'No single hard platform cap: depends on individual P2P merchant offers and KYC tier (expandable with history/KYC).',
        'docs',
        'Ilimitado (s/anuncio P2P)',
        'Unlimited (per P2P ad)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo público; el volumen escala según nivel de verificación KYC y reputación en P2P.',
        'No fixed public monthly limit; scales dynamically with KYC verification and P2P standing.',
        'docs',
        'Ilimitado (s/KYC P2P)',
        'Unlimited (per P2P KYC)',
      ),
    },
  },
  {
    id: 'p2pme',
    name: 'P2P.me',
    kind: 'exchange',
    officialUrl: 'https://p2p.me/',
    sourceName: 'P2P.me · Protocolo P2P',
    sourceUrl: 'https://p2p.me/',
    sourceType: 'aggregator_api',
    currencies: ['ARS', 'BRL', 'USDC', 'USDT'],
    operations: ['p2p', 'crypto_trade', 'deposit_withdraw'],
    commissionsEs:
      'Comisión de protocolo y spread P2P reflejados en cotización.',
    commissionsEn: 'Protocol and P2P spread included in published quote.',
    conditionsEs:
      'Agregador/protocolo P2P descentralizado entre pagos fiat (Pix/ARS) y USDC/USDT.',
    conditionsEn:
      'Decentralized P2P rail bridging Pix/local fiat payments with USDC/USDT.',
    verificationEs: 'Verificación básica en aplicación y reputación por orden.',
    verificationEn: 'In-app identity check and per-order reputation limits.',
    comparadolarSlugs: ['p2pme'],
    criptoyaSlugs: ['p2pme'],
    customLimits: {
      daily: documentedField(
        'Sin tope diario central único: acotado por los anuncios P2P activos y el límite diario Pix/bancario de tu cuenta origen.',
        'No single fixed central cap: bounded by active P2P merchant offers and your bank/Pix daily limits.',
        'docs',
        'Ilimitado (s/anuncio P2P)',
        'Unlimited (per P2P ad)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo de plataforma; rigen topes de contrapartes y de tu banco/PSP emisor.',
        'No fixed monthly platform cap; bounded by counterparties and your issuing bank/wallet.',
        'docs',
        'Ilimitado (s/banco/Pix)',
        'Unlimited (bank/Pix cap)',
      ),
    },
  },
  {
    id: 'eluter',
    name: 'Eluter',
    kind: 'wallet',
    officialUrl: 'https://eluter.com/',
    sourceName: 'Eluter · Cuentas Multimoneda PyME y Corporativas',
    sourceUrl: 'https://eluter.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Tarifario y spread corporativo según volumen contratado.',
    commissionsEn: 'Corporate FX spreads and payout fees per account plan.',
    conditionsEs:
      'Plataforma PSAV orientada a PyMEs, importadores, exportadores y empresas (segmento B2B).',
    conditionsEn:
      'VASP focused on SMBs, importers/exporters, and corporate treasuries (B2B).',
    verificationEs:
      'Alta corporativa (estatutos, balances y DDJJ societarias).',
    verificationEn:
      'Corporate KYB (bylaws, financial statements, tax filings).',
    comparadolarSlugs: ['eluter'],
    customLimits: {
      daily: personalizedField(
        'Sin piso estándar minorista: límites habilitados a medida tras onboarding corporativo según balances y actividad comercial declarada.',
        'No standard retail floor: custom limits unlocked during corporate KYB based on financial statements.',
        'Corporativo B2B (s/balances)',
        'Corporate B2B (per KYB)',
      ),
      monthly: personalizedField(
        'Cupos mensuales altos asignados a medida según volumen de comercio exterior o facturación empresarial presentada.',
        'High custom monthly limits set per corporate revenue and trade documentation.',
        'Corporativo B2B (ampliable)',
        'Corporate B2B (expandable)',
      ),
    },
  },
  {
    id: 'caipi',
    name: 'Caipi',
    kind: 'wallet',
    officialUrl: 'https://caipi.app/',
    sourceName: 'Caipi · Billetera de Pagos Regionales',
    sourceUrl: 'https://caipi.app/',
    sourceType: 'aggregator_api',
    currencies: ['ARS', 'BRL', 'USD', 'USDT'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Tipo de cambio e impuestos/tarifas incluidos en cotización.',
    commissionsEn: 'FX conversion and local payment fees shown at checkout.',
    conditionsEs:
      'Billetera orientada a pagos transfronterizos (ARS ↔ Pix/región) y dólar digital.',
    conditionsEn:
      'Cross-border payment wallet bridging ARS with regional Pix/USD rails.',
    verificationEs: 'DNI argentino, biometría y validación KYC.',
    verificationEn: 'Argentine ID, biometrics, and KYC verification.',
    comparadolarSlugs: ['caipi'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Riel local en ARS alineado al piso BCRA de 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día; topes iniciales de conversión ajustados por KYC y ampliables con respaldo.`,
        `Local ARS rail aligned with BCRA 15,000 UVA${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day floor; initial FX cap expands with KYC.`,
        'bcra_normative',
        uvaValue
          ? `${formatCompactArs(15_000 * uvaValue)} (BCRA)`
          : '15.000 UVAs (BCRA)',
        uvaValue
          ? `~ARS ${((15_000 * uvaValue) / 1_000_000).toFixed(1)}M (BCRA)`
          : '15k UVAs (BCRA)',
      ),
      monthly: personalizedField(
        'Sin tope mensual fijo normativo para transferencias ARS; topes de conversión internacional ampliables presentando ingresos.',
        'No fixed statutory monthly cap for ARS transfers; cross-border FX limits expandable with income docs.',
        'Ilimitado (s/KYC)',
        'Unlimited (per KYC)',
      ),
    }),
  },
  {
    id: 'universalcoins',
    name: 'Universal Coins',
    kind: 'exchange',
    officialUrl: 'https://www.universalcoins.net/',
    sourceName: 'Universal Coins · Términos y Condiciones',
    sourceUrl: 'https://www.universalcoins.net/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Spread incluido en totalAsk/totalBid y red en /api/fees.',
    commissionsEn: 'Spread in totalAsk/totalBid plus network withdrawal fees.',
    conditionsEs:
      'Plataforma con cuentas locales en ARS; topes exactos visibles tras iniciar sesión.',
    conditionsEn:
      'Exchange supporting ARS rails; exact account caps visible once signed in.',
    verificationEs:
      'DNI, selfie y documentación de ingresos para ampliar cupos iniciales.',
    verificationEn: 'ID, selfie, and income proof to raise initial limits.',
    criptoyaSlugs: ['universalcoins'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Transferencias CBU/CVU locales bajo piso BCRA (15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día); la plataforma aplica cupo inicial acotado para cuentas nuevas ampliable con documentación dentro de la cuenta.`,
        `Local CBU/CVU transfers under BCRA floor (15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day); new accounts have reduced initial tier caps expandable inside the dashboard.`,
        'docs',
        'Piso CVU · cupo KYC',
        'CVU floor · KYC base',
      ),
      monthly: personalizedField(
        'Cupo inicial asignado en la plataforma según nivel KYC y medio de pago (visible al iniciar sesión; ampliable con respaldo de fondos).',
        'Initial account cap set by KYC level and payment method (visible in dashboard; expandable with income proof).',
        'Cupo inicial app (ampliable)',
        'In-app base (expandable)',
      ),
    }),
  },
  {
    id: 'banexcoin',
    name: 'Banexcoin',
    kind: 'exchange',
    officialUrl: 'https://www.banexcoin.com/',
    sourceName: 'Banexcoin Help · Verification Tiers & 00:00 UTC Limits',
    sourceUrl: 'https://www.banexcoin.com/',
    sourceType: 'official_docs',
    currencies: ['USD', 'USDT', 'BTC'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Comisiones de trading y retiros USD/USDT según tarifario y /api/fees.',
    commissionsEn: 'Trading and USD/USDT withdrawal fees per tier schedule.',
    conditionsEs:
      'Exchange latinoamericano USD/cripto; todos los límites diarios se reinician a las 00:00 UTC.',
    conditionsEn: 'LATAM USD/crypto exchange; daily caps reset at 00:00 UTC.',
    verificationEs:
      'Niveles de cliente en la sección "Limits and Benefits" tras validar identidad.',
    verificationEn:
      'Customer tiers shown in "Limits and Benefits" after KYC verification.',
    criptoyaSlugs: ['banexcoin'],
    customLimits: {
      daily: personalizedField(
        'Topes por nivel de verificación en USD/USDT (se reinician cada día a las 00:00 UTC; ampliables subiendo nivel KYC en Limits and Benefits).',
        'Tiered USD/USDT verification caps resetting daily at 00:00 UTC (expandable in Limits and Benefits).',
        'Nivel KYC (00:00 UTC)',
        'KYC tier (00:00 UTC)',
      ),
      monthly: personalizedField(
        'Escala por nivel de verificación de cliente y reglas AML regionales (ampliable con documentación).',
        'Scales with customer KYC level and regional AML compliance (expandable with proof).',
        'Nivel KYC (ampliable)',
        'KYC tier (expandable)',
      ),
    },
  },
  {
    id: 'mercadobitcoin',
    name: 'Mercado Bitcoin',
    kind: 'exchange',
    officialUrl: 'https://www.mercadobitcoin.com.br/',
    sourceName: 'Mercado Bitcoin · Ayuda y Niveles',
    sourceUrl: 'https://www.mercadobitcoin.com.br/',
    sourceType: 'official_docs',
    currencies: ['BRL', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Conversión rápida con spread o libro Pro con tarifa maker/taker según volumen; retiro por red en /api/fees.',
    commissionsEn:
      'Quick Trade spread or tiered Pro book maker/taker fees; network withdrawal fees on /api/fees.',
    conditionsEs:
      'Principal exchange de Brasil (opera en BRL vía Pix/TED a CPF propio).',
    conditionsEn:
      'Major Brazilian exchange operating in BRL via Pix/TED for same-CPF accounts.',
    verificationEs:
      'KYC brasileño (CPF) y declaración de ingresos/patrimonio para ampliar topes.',
    verificationEn:
      'Brazilian CPF KYC and income proof for higher withdrawal tiers.',
    criptoyaSlugs: ['mercadobitcoin'],
    customLimits: {
      daily: personalizedField(
        'Límites dinámicos en BRL/cripto según perfil financiero y nivel KYC (ampliable cargando comprobante de ingresos/impuestos).',
        'Dynamic BRL/crypto limits based on verified financial profile (expandable with income/tax docs).',
        'Perfil KYC BRL (ampliable)',
        'KYC BRL profile (expandable)',
      ),
      monthly: personalizedField(
        'Asignado dinámicamente según patrimonio declarado en perfil verificado (ampliable vía soporte/documentación).',
        'Dynamically assigned per verified net-worth profile (expandable with documentation).',
        'Perfil KYC BRL (ampliable)',
        'KYC BRL profile (expandable)',
      ),
    },
  },
  {
    id: 'bitcointoyou',
    name: 'BitcoinToYou (B2U)',
    kind: 'exchange',
    officialUrl: 'https://www.bitcointoyou.com/',
    sourceName: 'BitcoinToYou · CriptoYa /api/fees',
    sourceUrl: 'https://www.bitcointoyou.com/',
    sourceType: 'aggregator_api',
    currencies: ['BRL', 'USDT', 'BTC'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Tarifas spot BRL y retiros por red listados en CriptoYa /api/fees.',
    commissionsEn:
      'BRL spot fees and network withdrawals listed on CriptoYa /api/fees.',
    conditionsEs: 'Exchange brasileño integrado vía CriptoYa /api/fees.',
    conditionsEn: 'Brazilian crypto exchange tracked via CriptoYa /api/fees.',
    verificationEs: 'KYC con CPF brasileño y niveles de cuenta.',
    verificationEn: 'Brazilian CPF KYC and tiered verification.',
    criptoyaSlugs: ['bitcointoyou'],
    customLimits: {
      daily: personalizedField(
        'Topes en BRL/cripto según nivel de verificación KYC de la cuenta en Brasil (ampliable presentando documentación).',
        'BRL/crypto caps per Brazilian KYC account tier (expandable with docs).',
        'Perfil KYC BRL (ampliable)',
        'KYC BRL profile (expandable)',
      ),
      monthly: personalizedField(
        'Personalizado según nivel KYC e ingresos declarados en la plataforma (ampliable).',
        'Personalized per platform KYC level and declared income (expandable).',
        'Perfil KYC BRL (ampliable)',
        'KYC BRL profile (expandable)',
      ),
    },
  },
  {
    id: 'youhodler',
    name: 'YouHodler',
    kind: 'exchange',
    officialUrl: 'https://www.youhodler.com/',
    sourceName: 'YouHodler Argentina · Help Center & Fees',
    sourceUrl: 'https://www.youhodler.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Depósitos y retiros ARS por CVU 0%; conversión fiat-cripto reflejada en la tasa mostrada antes de confirmar; retiros cripto según red en /api/fees.',
    commissionsEn:
      'ARS CVU deposits and withdrawals 0%; conversion spread shown in-app before confirmation; on-chain withdrawal fees listed on /api/fees.',
    conditionsEs:
      'Plataforma cripto con rampa local ARS por CVU (YouHodler Argentina) y compraventa USDT/USDC.',
    conditionsEn:
      'Crypto platform supporting local ARS CVU rails (YouHodler Argentina) and USDT/USDC trading.',
    verificationEs: 'KYC con documento de identidad y verificación facial.',
    verificationEn: 'Identity document KYC and facial verification.',
    is24x7: true,
    hoursLabel: '24/7',
    criptoyaSlugs: ['youhodler'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Fondeo y retiro en ARS vía CVU local bajo piso BCRA (15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día) y topes internos según nivel de verificación y medio de pago.`,
        `Local ARS CVU funding/withdrawals under BCRA floor (15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day) plus account KYC limits.`,
        'docs',
        'Según KYC · riel CVU',
        'Per KYC · CVU rail',
      ),
      monthly: personalizedField(
        'Topes operativos y de conversión ajustados según nivel KYC, antigüedad y documentación declarada en la app.',
        'Trading and conversion limits tailored to KYC tier and declared profile documentation in-app.',
        'Según KYC (ampliable)',
        'Per KYC (expandable)',
      ),
    }),
  },
  {
    id: 'berry',
    name: 'Berry',
    kind: 'wallet',
    officialUrl: 'https://berryinvesting.com/',
    sourceName: 'Berry · Sitio Oficial y ComparaDólar',
    sourceUrl: 'https://berryinvesting.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDC'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread de conversión ARS/USD/USDC incluido en la cotización publicada.',
    commissionsEn:
      'ARS/USD/USDC conversion spread included in the published quote.',
    conditionsEs:
      'Billetera de inversión y dólares digitales (USDC) con rieles locales ARS listada en ComparaDólar.',
    conditionsEn:
      'Investment and digital-dollar (USDC) wallet with local ARS rails listed on ComparaDólar.',
    verificationEs: 'KYC digital en aplicación con DNI y validación facial.',
    verificationEn: 'In-app digital KYC with ID and facial verification.',
    is24x7: true,
    hoursLabel: '24/7',
    comparadolarSlugs: ['berry'],
    customLimits: {
      daily: personalizedField(
        'Límites operativos diarios visibles dentro de la aplicación según perfil KYC y riel de fondeo utilizado.',
        'Daily operational limits displayed in-app per KYC tier and funding method.',
        'Según KYC (ver app)',
        'Per KYC (in-app)',
      ),
      monthly: personalizedField(
        'Cupos mensuales asignados en la aplicación según perfil de ingresos y nivel KYC.',
        'Monthly limits assigned in-app based on income profile and KYC verification.',
        'Según perfil (ver app)',
        'Per profile (in-app)',
      ),
    },
  },
];

export interface RawApiEnrichment {
  binanceUsdtArs?: {
    minQty: string;
    maxQty: string;
    minNotional: string;
    maxNotional: string;
  } | null;
  bitsoUsdtArs?: {
    minAmount: string;
    maxAmount: string;
    minValue: string;
    maxValue: string;
  } | null;
  ripioUsdtArs?: {
    minAmount: number;
    minValue: number;
  } | null;
  okxUsdtUsd?: {
    minSz: string;
    maxLmtAmt: string;
    maxMktAmt: string;
  } | null;
}

export interface ComparaDolarProviderRaw {
  slug: string;
  prettyName: string;
  logoUrl?: string;
  logo?: string;
  url?: string;
  isBank?: boolean;
  is24x7?: boolean;
  usdType?: string;
  conditions?: string | null;
  hours?: { open?: string; close?: string } | null;
}

export function buildRegulatoryRules(
  uvaValue: number | null,
  uvaDate: string | null,
  updatedAt: string,
): RegulatoryRule[] {
  const uva15k =
    uvaValue && Number.isFinite(uvaValue)
      ? `~${formatArs(15_000 * uvaValue)} (15.000 UVAs × ${formatArs(uvaValue)}${uvaDate ? ` al ${uvaDate}` : ''})`
      : '15.000 UVAs diarias (actualización diaria según índice BCRA)';

  const uva15kEn =
    uvaValue && Number.isFinite(uvaValue)
      ? `~${formatArs(15_000 * uvaValue)} (15,000 UVAs × ${formatArs(uvaValue)}${uvaDate ? ` on ${uvaDate}` : ''})`
      : '15,000 UVAs per day (updated daily by BCRA index)';

  return [
    {
      id: 'bcra-transfer-ars',
      authority: 'BCRA',
      category: 'operational_limit',
      titleEs: 'Transferencias inmediatas en ARS (piso operativo)',
      titleEn: 'Immediate ARS transfers (operational floor)',
      summaryEs:
        'Las entidades financieras y PSP deben garantizar como mínimo este límite diario por cuenta para transferencias electrónicas en pesos, con posibilidad de solicitar ampliación temporal.',
      summaryEn:
        'Financial entities and PSPs must guarantee at least this daily per-account floor for electronic ARS transfers, with temporary limit increases available upon notice.',
      amountTextEs: uva15k,
      amountTextEn: uva15kEn,
      noteEs:
        'Límite operativo real: por encima de este piso cada banco/billetera define si requiere preaviso o validación adicional.',
      noteEn:
        'Real operational limit: above this floor each bank/wallet defines pre-notice or extra security checks.',
      sourceUrl:
        'https://www.bcra.gob.ar/SistemasFinancierosYdePagos/Transferencias_3_0.asp',
      updatedAt,
    },
    {
      id: 'bcra-transfer-usd',
      authority: 'BCRA',
      category: 'operational_limit',
      titleEs: 'Transferencias inmediatas en USD o EUR',
      titleEn: 'Immediate USD or EUR transfers',
      summaryEs:
        'Tope diario estándar por defecto en canales electrónicos para transferencias en moneda extranjera entre cuentas bancarias.',
      summaryEn:
        'Standard default daily limit on electronic channels for foreign-currency transfers between bank accounts.',
      amountTextEs: 'US$ 12.500 diarios por cuenta (ampliable con aviso)',
      amountTextEn: 'US$ 12,500 per day per account (expandable on notice)',
      noteEs:
        'Límite operativo real: para montos superiores se debe gestionar ampliación temporal con la entidad.',
      noteEn:
        'Real operational limit: larger amounts require requesting a temporary limit increase.',
      sourceUrl:
        'https://www.bcra.gob.ar/SistemasFinancierosYdePagos/Transferencias_3_0.asp',
      updatedAt,
    },
    {
      id: 'bcra-mlc-persona-humana',
      authority: 'BCRA',
      category: 'operational_limit',
      titleEs: 'Acceso al Mercado Libre de Cambios (Com. "A" 8226)',
      titleEn: 'Official FX market access (BCRA Com. "A" 8226)',
      summaryEs:
        'Com. "A" 8226 eliminó el cupo de US$ 200/mes para compras de personas humanas por canales digitales/home banking (sujeto a consistencia patrimonial); las compras en efectivo por ventanilla tienen tope de US$ 100/mes.',
      summaryEn:
        'Com. "A" 8226 removed the US$ 200/mo cap for individuals via digital/bank channels (subject to income/asset consistency); cash purchases over the counter remain capped at US$ 100/month.',
      amountTextEs:
        'Sin tope cuantitativo digital · US$ 100/mes en efectivo · Restricción cruzada 90 días',
      amountTextEn:
        'No digital amount cap · US$ 100/mo cash · 90-day cross-market rule',
      noteEs:
        'Rige restricción cruzada de 90 días entre compra de dólar oficial y dólar MEP/CCL.',
      noteEn:
        'A 90-day cross-market cool-down rule applies between official USD and MEP/CCL.',
      sourceUrl: 'https://www.bcra.gob.ar/Pdfs/Texord/t-excam.pdf',
      updatedAt,
    },
    {
      id: 'arca-mensual-psp-bancos',
      authority: 'ARCA',
      category: 'reporting_threshold',
      titleEs:
        'Umbral informativo mensual RG 5699/2025 (bancos, billeteras, PSAV y ALyC)',
      titleEn:
        'Monthly reporting threshold RG 5699/2025 (banks, PSPs, PSAVs & brokers)',
      summaryEs:
        'ARCA NO fija un tope diario: el régimen informativo evalúa montos acumulados o saldos finales por mes calendario (con actualización semestral por IPC). Bancos, PSP y PSAV informan desde $ 50 M/mes (PH) y $ 30 M/mes (PJ); ALyCs y plazos fijos desde $ 100 M/mes (PH); extracciones en efectivo desde $ 10 M/mes.',
      summaryEn:
        'ARCA sets NO daily cap: reporting evaluates monthly totals or closing balances (updated semi-annually by CPI). Banks/PSPs/PSAVs report from ARS 50M/month (individuals) / ARS 30M (entities); ALyCs & time deposits from ARS 100M/month (individuals); cash withdrawals from ARS 10M/month.',
      amountTextEs:
        '$ 50.000.000/mes bancos/PSP (PH) · $ 100.000.000/mes ALyC · Sin tope diario ARCA',
      amountTextEn:
        'ARS 50M/mo banks/PSP (Ind.) · ARS 100M/mo brokers · No daily ARCA cap',
      noteEs:
        'NO es un límite operativo ni exención impositiva (Ganancias cedular aplica según resultado neto y el banco puede pedir respaldo UIF por montos inferiores).',
      noteEn:
        'NOT an operational cap or tax exemption (capital gains tax depends on net profit and AML/source-of-funds checks may happen below the threshold).',
      sourceUrl: 'https://www.arca.gob.ar/',
      updatedAt,
    },
    {
      id: 'arca-transferencias-individuales',
      authority: 'ARCA',
      category: 'reporting_threshold',
      titleEs: 'Transferencias entre cuentas propias y respaldo documental',
      titleEn: 'Same-owner transfers & supporting documentation',
      summaryEs:
        'Con la RG 5699/2025 se eliminaron reportes automáticos por operaciones menores sueltas (el parámetro anterior de $ 2.500.000 quedó subsumido al umbral mensual de $ 50 M / $ 100 M). Mover dinero entre cuentas del mismo titular no es ingreso gravado, aunque UIF/Compliance pueden pedir respaldo.',
      summaryEn:
        'Under RG 5699/2025 small standalone transfer reporting was consolidated into the monthly ARS 50M / 100M thresholds. Same-owner transfers are not taxable income, though AML/compliance teams may request proof of funds.',
      amountTextEs:
        'Sin tope diario ARCA · Cómputo mensual unificado ($ 50 M PSP/bancos · $ 100 M ALyC)',
      amountTextEn:
        'No daily ARCA cap · Unified monthly tracking (ARS 50M PSP/banks · ARS 100M ALyC)',
      noteEs:
        'Conservar comprobantes de licitud (recibos, facturas, boletos de compra/venta USD y movimientos cripto) ante eventuales pedidos de cumplimiento o fiscales.',
      noteEn:
        'Keep supporting income, FX, and crypto transaction receipts for potential compliance or tax audits.',
      sourceUrl: 'https://www.arca.gob.ar/',
      updatedAt,
    },
  ];
}

function applyApiEnrichment(
  seedId: string,
  limits: EntityLimits,
  enrichment: RawApiEnrichment,
): { limits: EntityLimits; enriched: boolean } {
  if (seedId === 'binance' && enrichment.binanceUsdtArs) {
    const b = enrichment.binanceUsdtArs;
    return {
      enriched: true,
      limits: {
        ...limits,
        perOperation: {
          status: 'api_live',
          valueEs: `Spot USDT/ARS: mín. ${b.minQty} USDT / $ ${b.minNotional} ARS · máx. ${Number(b.maxQty).toLocaleString('es-AR')} USDT por orden`,
          valueEn: `Spot USDT/ARS: min ${b.minQty} USDT / ARS ${b.minNotional} · max ${Number(b.maxQty).toLocaleString('en-US')} USDT per order`,
          sourceKind: 'api',
        },
      },
    };
  }
  if (seedId === 'bitso' && enrichment.bitsoUsdtArs) {
    const bt = enrichment.bitsoUsdtArs;
    return {
      enriched: true,
      limits: {
        ...limits,
        perOperation: {
          status: 'api_live',
          valueEs: `USDT/ARS: orden mín. ${bt.minAmount} USDT ($ ${bt.minValue} ARS) · máx. ${Number(bt.maxAmount).toLocaleString('es-AR')} USDT`,
          valueEn: `USDT/ARS: min order ${bt.minAmount} USDT (ARS ${bt.minValue}) · max ${Number(bt.maxAmount).toLocaleString('en-US')} USDT`,
          sourceKind: 'api',
        },
      },
    };
  }
  if (seedId === 'ripio' && enrichment.ripioUsdtArs) {
    const rp = enrichment.ripioUsdtArs;
    return {
      enriched: true,
      limits: {
        ...limits,
        perOperation: {
          status: 'api_live',
          valueEs: `Ripio Trade USDT/ARS: mín. ${rp.minAmount} USDT ($ ${rp.minValue.toLocaleString('es-AR')} ARS)`,
          valueEn: `Ripio Trade USDT/ARS: min ${rp.minAmount} USDT (ARS ${rp.minValue.toLocaleString('en-US')})`,
          sourceKind: 'api',
        },
      },
    };
  }
  if (seedId === 'okx' && enrichment.okxUsdtUsd) {
    const ok = enrichment.okxUsdtUsd;
    return {
      enriched: true,
      limits: {
        ...limits,
        perOperation: {
          status: 'api_live',
          valueEs: `Spot USDT-USD: mín. ${ok.minSz} USDT · orden mercado máx. US$ ${Number(ok.maxMktAmt).toLocaleString('es-AR')}`,
          valueEn: `Spot USDT-USD: min ${ok.minSz} USDT · max market order US$ ${Number(ok.maxMktAmt).toLocaleString('en-US')}`,
          sourceKind: 'api',
        },
      },
    };
  }
  return { limits, enriched: false };
}

export function mergeLiveEntityCatalog(params: {
  usdProviders: ComparaDolarProviderRaw[];
  usdtProviders: ComparaDolarProviderRaw[];
  usdcProviders?: ComparaDolarProviderRaw[];
  usdcSlugs: string[];
  btcSlugs: string[];
  ethSlugs: string[];
  criptoyaUsdSlugs: string[];
  criptoyaArsSlugs: string[];
  usdtFees: UsdtFeesMap;
  uvaValue: number | null;
  enrichment: RawApiEnrichment;
  updatedAt: string;
}): EntityRecord[] {
  const {
    usdProviders,
    usdtProviders,
    usdcProviders = [],
    usdcSlugs,
    btcSlugs,
    ethSlugs,
    criptoyaUsdSlugs,
    criptoyaArsSlugs,
    usdtFees,
    uvaValue,
    enrichment,
    updatedAt,
  } = params;

  const usdBySlug = new Map(usdProviders.map((p) => [p.slug.toLowerCase(), p]));
  const usdtBySlug = new Map(
    usdtProviders.map((p) => [p.slug.toLowerCase(), p]),
  );
  const usdcBySlug = new Map(
    usdcProviders.map((p) => [p.slug.toLowerCase(), p]),
  );

  const usdcSet = new Set([
    ...usdcSlugs.map((s) => s.toLowerCase()),
    ...usdcBySlug.keys(),
  ]);
  const btcSet = new Set(btcSlugs.map((s) => s.toLowerCase()));
  const ethSet = new Set(ethSlugs.map((s) => s.toLowerCase()));
  const cyUsdSet = new Set(criptoyaUsdSlugs.map((s) => s.toLowerCase()));
  const cyArsSet = new Set(criptoyaArsSlugs.map((s) => s.toLowerCase()));

  const coveredCompara = new Set<string>();
  const coveredCriptoya = new Set<string>();
  const records: EntityRecord[] = [];

  for (const seed of CURATED_ENTITIES) {
    coveredCompara.add(seed.id.toLowerCase());
    coveredCriptoya.add(seed.id.toLowerCase());
    const currencies = new Set(seed.currencies);
    const operations = new Set<EntityOperationType>(seed.operations);
    let logoUrl: string | null = null;
    let is24x7 = seed.is24x7 ?? false;
    const hasCuratedIs24x7 = seed.is24x7 !== undefined;
    let hoursLabel = seed.hoursLabel ?? '';
    let extraCondition = '';

    for (const cSlug of seed.comparadolarSlugs ?? []) {
      const key = cSlug.toLowerCase();
      coveredCompara.add(key);
      const usdProv = usdBySlug.get(key);
      const usdtProv = usdtBySlug.get(key);
      if (usdProv) {
        logoUrl ??= sanitizeExternalUrl(usdProv.logoUrl ?? usdProv.logo);
        if (!hasCuratedIs24x7 && usdProv.is24x7) is24x7 = true;
        if (!hoursLabel && usdProv.hours?.open && usdProv.hours?.close) {
          hoursLabel = `${usdProv.hours.open}–${usdProv.hours.close} ART`;
        }
        if (usdProv.conditions) extraCondition = usdProv.conditions;
        if (usdProv.usdType === 'Oficial') operations.add('usd_oficial');
        if (usdProv.usdType === 'MEP' || usdProv.usdType === 'CCL') {
          operations.add('usd_mep_ccl');
        }
      }
      if (usdtProv) {
        logoUrl ??= sanitizeExternalUrl(usdtProv.logo ?? usdtProv.logoUrl);
        currencies.add('USDT');
        operations.add('crypto_trade');
        if (!hasCuratedIs24x7 && usdtProv.is24x7) is24x7 = true;
      }
      const usdcProv = usdcBySlug.get(key);
      if (usdcProv) {
        logoUrl ??= sanitizeExternalUrl(usdcProv.logo ?? usdcProv.logoUrl);
        currencies.add('USDC');
        operations.add('crypto_trade');
        if (!hasCuratedIs24x7 && usdcProv.is24x7) is24x7 = true;
      }
      if (usdcSet.has(key)) currencies.add('USDC');
      if (btcSet.has(key)) currencies.add('BTC');
      if (ethSet.has(key)) currencies.add('ETH');
    }

    const networkWithdrawFees: Record<string, number> = {};
    for (const cySlug of seed.criptoyaSlugs ?? []) {
      const key = cySlug.toLowerCase();
      coveredCriptoya.add(key);
      if (cyUsdSet.has(key)) {
        currencies.add('USD');
        currencies.add('USDT');
        operations.add('crypto_trade');
      }
      if (cyArsSet.has(key)) {
        currencies.add('ARS');
        currencies.add('USDT');
        operations.add('crypto_trade');
      }
      if (key.endsWith('p2p')) operations.add('p2p');
      const feesForSlug = usdtFees[key];
      if (feesForSlug) {
        for (const [net, feeObj] of Object.entries(feesForSlug)) {
          if (typeof feeObj?.withdraw === 'number') {
            networkWithdrawFees[net] = feeObj.withdraw;
          }
        }
      }
    }

    if (!hoursLabel) {
      hoursLabel =
        is24x7 || seed.kind === 'exchange'
          ? '24/7'
          : 'Horario bancario (ver app)';
    }

    const baseLimits = defaultLimits(seed.kind, uvaValue);
    const resolvedCustom =
      typeof seed.customLimits === 'function'
        ? seed.customLimits(uvaValue)
        : (seed.customLimits ?? {});
    const mergedLimits: EntityLimits = {
      ...baseLimits,
      ...resolvedCustom,
    };
    const apiResult = applyApiEnrichment(seed.id, mergedLimits, enrichment);

    const conditionsEs = extraCondition
      ? `${seed.conditionsEs} (${extraCondition})`
      : seed.conditionsEs;

    const resolvedLogoUrl = resolveEntityLogoUrl({
      upstreamLogoUrl: logoUrl,
      id: seed.id,
      slugs: [...(seed.comparadolarSlugs ?? []), ...(seed.criptoyaSlugs ?? [])],
      officialUrl: seed.officialUrl,
    });

    records.push({
      id: seed.id,
      slug: seed.id,
      name: seed.name,
      logoUrl: resolvedLogoUrl,
      kind: seed.kind,
      officialUrl: sanitizeExternalUrl(seed.officialUrl),
      supportedCurrencies: Array.from(currencies),
      supportedOperations: Array.from(operations),
      arcaReporting: buildArcaReporting(
        seed.id,
        seed.kind,
        currencies.has('ARS'),
      ),
      limits: apiResult.limits,
      commissionsEs: seed.commissionsEs,
      commissionsEn: seed.commissionsEn,
      networkWithdrawFees:
        Object.keys(networkWithdrawFees).length > 0
          ? networkWithdrawFees
          : undefined,
      hoursLabel,
      is24x7: is24x7 || hoursLabel === '24/7',
      conditionsEs,
      conditionsEn: seed.conditionsEn,
      verificationEs: seed.verificationEs,
      verificationEn: seed.verificationEn,
      sourceName: seed.sourceName,
      sourceUrl: sanitizeExternalUrl(seed.sourceUrl),
      sourceType: apiResult.enriched ? 'official_api' : seed.sourceType,
      updatedAt,
      apiEnriched: apiResult.enriched,
      comparadolarSlugs: seed.comparadolarSlugs ?? [],
      criptoyaSlugs: seed.criptoyaSlugs ?? [],
    });
  }

  // Agregar automáticamente cualquier proveedor nuevo descubierto en ComparaDólar
  for (const p of [...usdProviders, ...usdtProviders, ...usdcProviders]) {
    const key = p.slug.toLowerCase();
    if (coveredCompara.has(key) || coveredCriptoya.has(key)) continue;
    coveredCompara.add(key);

    const hasUsdc = usdcSet.has(key) || usdcBySlug.has(key);
    const kind: EntityKind = p.isBank
      ? 'bank'
      : p.usdType === 'MEP'
        ? 'broker'
        : usdtBySlug.has(key) || hasUsdc
          ? 'exchange'
          : 'wallet';

    const currencies = ['ARS', 'USD'];
    if (usdtBySlug.has(key)) currencies.push('USDT');
    if (hasUsdc) currencies.push('USDC');
    if (btcSet.has(key)) currencies.push('BTC');
    if (ethSet.has(key)) currencies.push('ETH');

    const ops: EntityOperationType[] = ['deposit_withdraw', 'transfers'];
    if (p.usdType === 'Oficial') ops.push('usd_oficial');
    if (p.usdType === 'MEP' || p.usdType === 'CCL') ops.push('usd_mep_ccl');
    if (usdtBySlug.has(key) || hasUsdc) ops.push('crypto_trade');

    records.push({
      id: `cd-${key}`,
      slug: key,
      name: p.prettyName || formatFallbackExchangeName(key),
      logoUrl: resolveEntityLogoUrl({
        upstreamLogoUrl: p.logoUrl ?? p.logo,
        id: key,
        slugs: [key],
        officialUrl: p.url,
      }),
      kind,
      officialUrl: sanitizeExternalUrl(p.url),
      supportedCurrencies: currencies,
      supportedOperations: ops,
      arcaReporting: buildArcaReporting(key, kind, true),
      limits: defaultLimits(kind, uvaValue),
      commissionsEs:
        'Spread incluido en las cotizaciones reportadas vía API pública.',
      commissionsEn: 'Spread included in quotes reported via public API.',
      hoursLabel: p.is24x7
        ? '24/7'
        : p.hours?.open && p.hours?.close
          ? `${p.hours.open}–${p.hours.close} ART`
          : 'No publicado',
      is24x7: Boolean(p.is24x7),
      conditionsEs:
        p.conditions ||
        'Sujeto a términos y condiciones vigentes de la plataforma.',
      conditionsEn:
        p.conditions || 'Subject to current platform terms and conditions.',
      verificationEs: 'Validación de identidad (KYC) requerida por la entidad.',
      verificationEn: 'Identity verification (KYC) required by the entity.',
      sourceName: 'ComparaDólar API (/usd, /usdt, /usdc)',
      sourceUrl: sanitizeExternalUrl(p.url) ?? 'https://comparadolar.ar/docs/',
      sourceType: 'aggregator_api',
      updatedAt,
      apiEnriched: false,
      comparadolarSlugs: [key],
      criptoyaSlugs: [],
    });
  }

  // Agregar automáticamente cualquier exchange adicional de CriptoYa
  const allCy = new Set([
    ...criptoyaUsdSlugs,
    ...criptoyaArsSlugs,
    ...Object.keys(usdtFees),
  ]);
  for (const rawSlug of allCy) {
    const key = rawSlug.toLowerCase();
    if (coveredCriptoya.has(key) || coveredCompara.has(key)) continue;
    coveredCriptoya.add(key);

    const isP2p = key.endsWith('p2p');
    const ops: EntityOperationType[] = [
      'crypto_trade',
      'deposit_withdraw',
      'transfers',
    ];
    if (isP2p) ops.push('p2p');

    const feesForSlug = usdtFees[key];
    const networkWithdrawFees: Record<string, number> = {};
    if (feesForSlug) {
      for (const [net, f] of Object.entries(feesForSlug)) {
        if (typeof f?.withdraw === 'number')
          networkWithdrawFees[net] = f.withdraw;
      }
    }

    const meta = getExchangeMeta(key);
    const officialUrl = sanitizeExternalUrl(meta.url);

    records.push({
      id: `cy-${key}`,
      slug: key,
      name: meta.name,
      logoUrl: resolveEntityLogoUrl({
        id: meta.internalGroup ?? key,
        slugs: [key],
        officialUrl,
      }),
      kind: 'exchange',
      officialUrl,
      supportedCurrencies: [
        ...(cyArsSet.has(key) ? ['ARS'] : []),
        ...(cyUsdSet.has(key) ? ['USD'] : []),
        'USDT',
      ],
      supportedOperations: ops,
      arcaReporting: buildArcaReporting(key, 'exchange', cyArsSet.has(key)),
      limits: defaultLimits('exchange', uvaValue),
      commissionsEs:
        'Comisiones de trading incluidas en totalAsk/totalBid de CriptoYa; retiros por red según /api/fees.',
      commissionsEn:
        'Trading fees included in CriptoYa totalAsk/totalBid; network withdrawal fees from /api/fees.',
      networkWithdrawFees:
        Object.keys(networkWithdrawFees).length > 0
          ? networkWithdrawFees
          : undefined,
      hoursLabel: '24/7',
      is24x7: true,
      conditionsEs: 'Disponible vía mercado agregado CriptoYa.',
      conditionsEn: 'Listed via CriptoYa market aggregator.',
      verificationEs:
        'KYC requerido por la plataforma para operar fiat/cripto.',
      verificationEn: 'Platform KYC required for fiat/crypto operations.',
      sourceName: 'CriptoYa API (/api/USDT & /api/fees)',
      sourceUrl: 'https://docs.criptoya.com/argentina/',
      sourceType: 'aggregator_api',
      updatedAt,
      apiEnriched: false,
      comparadolarSlugs: [],
      criptoyaSlugs: [key],
    });
  }

  records.sort((a, b) => a.name.localeCompare(b.name, 'es-AR'));
  return records;
}

export interface EntityFilterCriteria {
  query?: string;
  kind?: EntityKind | 'all';
  currency?: string;
  operation?: EntityOperationType | 'all';
  onlySelectedPlatforms?: boolean;
  selectedBanks?: string[] | null;
  selectedExchanges?: string[] | null;
}

export function filterEntities(
  entities: EntityRecord[],
  criteria: EntityFilterCriteria,
): EntityRecord[] {
  const query = (criteria.query ?? '').trim().toLowerCase();
  const kind = criteria.kind ?? 'all';
  const currency = (criteria.currency ?? 'all').toUpperCase();
  const operation = criteria.operation ?? 'all';

  const bankSet =
    criteria.selectedBanks !== null && criteria.selectedBanks !== undefined
      ? new Set(criteria.selectedBanks.map((s) => s.toLowerCase()))
      : null;
  const exSet =
    criteria.selectedExchanges !== null &&
    criteria.selectedExchanges !== undefined
      ? new Set(criteria.selectedExchanges.map((s) => s.toLowerCase()))
      : null;

  return entities.filter((entity) => {
    if (kind !== 'all' && entity.kind !== kind) return false;
    if (
      currency !== 'ALL' &&
      !entity.supportedCurrencies.some((c) => c.toUpperCase() === currency)
    ) {
      return false;
    }
    if (
      operation !== 'all' &&
      !entity.supportedOperations.includes(operation)
    ) {
      return false;
    }

    if (
      criteria.onlySelectedPlatforms &&
      (bankSet !== null || exSet !== null)
    ) {
      const matchesBank =
        bankSet === null ||
        entity.comparadolarSlugs.some((s) => bankSet.has(s.toLowerCase()));
      const matchesEx =
        exSet === null ||
        entity.criptoyaSlugs.some((s) => exSet.has(s.toLowerCase()));
      const hasAnySlug =
        entity.comparadolarSlugs.length > 0 || entity.criptoyaSlugs.length > 0;
      if (!hasAnySlug) return false;
      if (!matchesBank && !matchesEx) return false;
      if (
        entity.comparadolarSlugs.length > 0 &&
        entity.criptoyaSlugs.length === 0 &&
        !matchesBank
      ) {
        return false;
      }
      if (
        entity.criptoyaSlugs.length > 0 &&
        entity.comparadolarSlugs.length === 0 &&
        !matchesEx
      ) {
        return false;
      }
    }

    if (query) {
      const haystack = [
        entity.name,
        entity.slug,
        entity.kind,
        entity.supportedCurrencies.join(' '),
        entity.arcaReporting.monthlyShortEs,
        entity.arcaReporting.monthlyShortEn,
        entity.arcaReporting.dailyShortEs,
        entity.arcaReporting.detailEs,
        entity.conditionsEs,
        entity.conditionsEn,
        entity.commissionsEs,
        entity.sourceName,
        entity.limits.daily.valueEs,
        entity.limits.daily.valueEn,
        entity.limits.monthly.valueEs,
        entity.limits.monthly.valueEn,
        entity.limits.annual.valueEs,
        entity.limits.perOperation.valueEs,
        entity.limits.deposits.valueEs,
        entity.limits.withdrawals.valueEs,
        entity.limits.transfers.valueEs,
        entity.limits.conversions.valueEs,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

const APP_MONTHLY_BELOW_ARCA_IDS = new Set([
  'balanz',
  'letsbit',
  'dolarapp',
  'lemoncash',
  'fiwind',
  'takenos',
  'wallbit',
  'cryptomkt',
  'grabrfi',
  'vitawallet',
  'peanut',
]);

export type PrimaryLimitTone =
  'arca-50m' | 'arca-100m' | 'arca-offshore' | 'fixed' | 'unlimited' | 'kyc';

export interface PrimaryLimitPill {
  text: string;
  tone: PrimaryLimitTone;
}

export interface PrimaryRowLimits {
  daily: PrimaryLimitPill;
  monthly: PrimaryLimitPill;
  annual: PrimaryLimitPill | null;
}

function limitToneFromField(
  field: LimitField,
  text: string,
): 'fixed' | 'unlimited' | 'kyc' {
  if (/ilimitado|unlimited/i.test(text)) return 'unlimited';
  if (field.status === 'documented' || field.status === 'api_live') {
    return 'fixed';
  }
  return 'kyc';
}

export function resolvePrimaryRowLimits(
  entity: EntityRecord,
  locale: 'es' | 'en',
): PrimaryRowLimits {
  const dailyText =
    (locale === 'en'
      ? entity.limits.daily.shortEn
      : entity.limits.daily.shortEs) ||
    (locale === 'en' ? 'Per profile' : 'Según perfil');
  const daily: PrimaryLimitPill = {
    text: dailyText,
    tone: limitToneFromField(entity.limits.daily, dailyText),
  };

  const arca =
    entity.arcaReporting ??
    buildArcaReporting(
      entity.id,
      entity.kind,
      entity.supportedCurrencies.includes('ARS'),
    );
  const opShort =
    (locale === 'en'
      ? entity.limits.monthly.shortEn
      : entity.limits.monthly.shortEs) ?? '';

  let monthly: PrimaryLimitPill;
  if (arca.scope === 'offshore') {
    if (!opShort || /ilimitado|unlimited/i.test(opShort)) {
      monthly = {
        text: locale === 'en' ? 'Unlimited (Offshore)' : 'Ilimitado (Exterior)',
        tone: 'arca-offshore',
      };
    } else {
      const cleanShort = opShort.replace(/\s*\(base\)\s*/i, '').trim();
      monthly = {
        text: `${cleanShort} (${locale === 'en' ? 'Offshore' : 'Exterior'})`,
        tone: limitToneFromField(entity.limits.monthly, opShort),
      };
    }
  } else if (
    APP_MONTHLY_BELOW_ARCA_IDS.has(entity.id.toLowerCase()) &&
    opShort
  ) {
    const cleanShort = opShort.replace(/\s*\(base\)\s*/i, '').trim();
    monthly = {
      text: `${cleanShort} (app)`,
      tone: 'fixed',
    };
  } else if (arca.scope === 'alyc_100m') {
    monthly = {
      text: locale === 'en' ? 'ARS 100M (ARCA)' : '$ 100 M (ARCA)',
      tone: 'arca-100m',
    };
  } else {
    monthly = {
      text: locale === 'en' ? 'ARS 50M (ARCA)' : '$ 50 M (ARCA)',
      tone: 'arca-50m',
    };
  }

  const anShort =
    locale === 'en'
      ? entity.limits.annual.shortEn
      : entity.limits.annual.shortEs;
  const annual: PrimaryLimitPill | null = anShort
    ? {
        text: anShort,
        tone: limitToneFromField(entity.limits.annual, anShort),
      }
    : null;

  return { daily, monthly, annual };
}
