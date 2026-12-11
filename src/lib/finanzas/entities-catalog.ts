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

const ALYC_IDS = new Set(['balanz', 'plus', 'tiendadolar']);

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
  'astropay',
  'takenos',
  'wallbit',
  'grabrfi',
  'vitawallet',
  'airtm',
  'peanut',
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

  if (ALYC_IDS.has(id) || kind === 'broker') {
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
    (kind === 'exchange' && hasLocalArs && !OFFSHORE_IDS.has(id))
  ) {
    return {
      scope: 'psav_local_50m',
      monthlyThresholdArs: 50_000_000,
      monthlyShortEs: '$ 50 M/mes (PSAV)',
      monthlyShortEn: 'ARS 50M/mo (PSAV)',
      dailyShortEs: 'Sin tope diario',
      dailyShortEn: 'No daily cap',
      detailEs:
        'PSAV con operatoria local (CNV RG 994/2024 · RG 1172/2026): referencia ARCA desde $ 50 M/mes en ingresos, egresos o saldo (PH; $ 30 M/mes PJ), sin tope diario. No exime Ganancias ni pedidos UIF por montos menores.',
      detailEn:
        'Local crypto/PSAV platform (CNV RG 994/2024 · RG 1172/2026): ARCA threshold from ARS 50M/mo across inflows, outflows, or balance (Ind.; ARS 30M PJ), with no daily cap or tax exemption.',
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
        uvaFloorArs,
        uvaFloorEn,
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
        uvaFloorArs,
        uvaFloorEn,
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
    comparadolarSlugs: ['banco-nacion'],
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
    comparadolarSlugs: ['banco-provincia'],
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
    comparadolarSlugs: ['icbc'],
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
      'Operación 24/7 en app; ComparaDólar publica la cotización Ultra.',
    conditionsEn: '24/7 in-app FX; ComparaDólar tracks the Ultra tier rate.',
    verificationEs:
      'DNI argentino vigente, selfie biométrica y validación fiscal.',
    verificationEn: 'Valid Argentine ID, biometric selfie, and tax validation.',
    comparadolarSlugs: ['brubank-ultra'],
    is24x7: true,
    hoursLabel: '24/7',
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Piso mínimo BCRA: 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día en ARS y US$ 12.500/día en USD. Entre cuentas propias (mismo DNI) no rige límite de monto; en cuentas USD nuevas rige espera inicial de 48 h hábiles para transferir saliente. Ampliable vía chat de soporte en app.`,
        `BCRA minimum floor: 15,000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day in ARS and US$ 12,500/day in USD. Same-ID own-account transfers have no amount cap; new USD accounts wait 48 business hours for outgoing wires. Expandable via in-app support.`,
        'bcra_normative',
        bcraDailyFloorShortEs(uvaValue),
        bcraDailyFloorShortEn(uvaValue),
      ),
      transfers: documentedField(
        `Mismo DNI sin límite de monto en ARS; terceros desde piso 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día y US$ 12.500/día (ampliable por soporte).`,
        `Same-ID ARS transfers uncapped; third parties from 15,000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day and US$ 12,500/day floor (expandable via support).`,
        'bcra_normative',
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
      'Spread en dólar oficial 24/7; en dólar MEP rigen derechos de mercado/ALyC informados al confirmar.',
    commissionsEn:
      'Spread in 24/7 official USD; MEP USD includes market/broker fees shown at confirmation.',
    conditionsEs:
      'Caja de ahorro en USD vía Uilo (banco del grupo); MEP con cuenta comitente.',
    conditionsEn:
      'USD savings account via Uilo bank; MEP requires brokerage activation.',
    verificationEs: 'DNI argentino, biometría facial y declaración de licitud.',
    verificationEn:
      'Argentine ID, facial biometrics, and compliance declaration.',
    comparadolarSlugs: ['uala', 'uala-mep'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `CVU/CBU para mayores sin tope fijo restrictivo de sistema (piso BCRA 15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día y US$ 12.500/día en USD); cuentas de menores (13–17 años) limitadas a 3 SMVM/mes. Ampliable según validación de ingresos.`,
        `Adult CVU/CBU transfers apply BCRA floor (15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day & US$ 12,500/day USD); youth accounts (13–17) capped at 3 minimum wages/month. Expandable with income verification.`,
        'bcra_normative',
        bcraDailyFloorShortEs(uvaValue),
        bcraDailyFloorShortEn(uvaValue),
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
    comparadolarSlugs: ['cocos-bank', 'cocos'],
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
    comparadolarSlugs: ['banco-ciudad'],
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
    comparadolarSlugs: ['banco-del-sol'],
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
      'Cuenta comitente regulada por CNV; fondeo desde cuentas propias.',
    conditionsEn:
      'CNV-regulated brokerage account; funding from same-owner bank accounts.',
    verificationEs:
      'DNI, selfie, test del inversor y declaración de origen de fondos.',
    verificationEn:
      'ID, selfie, investor profile, and source-of-funds declaration.',
    comparadolarSlugs: ['balanz'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Balanz no fija tope diario de recepción en cuenta comitente; el piso inicial de envío lo define tu banco de origen (mín. BCRA 15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día en ARS y US$ 12.500/día en USD desde cuenta propia). Este monto base se puede ampliar solicitando ampliación en tu banco y validando perfil inversor.`,
        `Balanz sets no daily receiving cap on brokerage accounts; initial funding floor comes from your sending bank (BCRA min 15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day in ARS and US$ 12,500/day USD from own account). Expandable with bank notice & investor profile.`,
        'docs',
        uvaValue
          ? `Piso banco (~${formatCompactArs(15_000 * uvaValue)})`
          : 'Piso banco (15k UVAs)',
        uvaValue
          ? `Bank floor (~ARS ${((15_000 * uvaValue) / 1_000_000).toFixed(1)}M)`
          : 'Bank floor (15k UVAs)',
      ),
      monthly: personalizedField(
        'Sin tope mensual publicado por Balanz; sujeto a perfil patrimonial y DDJJ de origen de fondos (ampliable presentando respaldo de ingresos).',
        'No fixed monthly cap published by Balanz; governed by investor profile and source-of-funds compliance (expandable with proof).',
        'Ilimitado (s/perfil)',
        'Unlimited (per profile)',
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
    conditionsEs: 'Transferencias desde cuentas bancarias propias.',
    conditionsEn: 'Transfers from verified same-owner bank accounts.',
    verificationEs: 'DNI y verificación KYC digital.',
    verificationEn: 'ID and digital KYC verification.',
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
    conditionsEs: 'Cuentas bancarias en ARS y USD a nombre del mismo titular.',
    conditionsEn: 'Same-owner ARS and USD bank accounts required.',
    verificationEs: 'DNI, validación biométrica y origen de fondos.',
    verificationEn: 'ID, biometric KYC, and source-of-funds verification.',
    comparadolarSlugs: ['tiendadolar'],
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
        'Base inicial (Nivel Gold): US$ 12.500/año equivalentes en operatoria fiat; ampliable según documentación en app > Límites.',
        'Initial baseline (Gold tier): US$ 12,500/year equiv. in fiat trading; expandable via in-app Limits verification.',
        'docs',
        'US$ 12.500 (base)',
        'US$ 12,500 (base)',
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
      'Comisión de compra/venta cripto incluida en totalAsk/totalBid (~0,5%–1%); retiro on-chain según red.',
    commissionsEn:
      'Crypto swap fee included in totalAsk/totalBid (~0.5%–1%); on-chain withdrawal per network.',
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
        'Hasta 100 transferencias bancarias CVU gratuitas por mes calendario (luego retiro único total o ampliación con Pack Business). Cupo en monto ampliable con documentación de ingresos.',
        'Up to 100 free CVU bank transfers per calendar month ($lemontag uncapped). Amount cap expandable via KYC / income proof.',
        'docs',
        '100 transf. CVU/mes',
        '100 CVU tx/month',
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
      daily: documentedField(
        'Base estándar: hasta US$ 5.000/día equivalentes en retiros, intercambios fiat/cripto y depósitos USD por CBU (depósito ARS desde $ 1 sin tope fijo inicial). Ampliable desde Perfil > Límites de cuenta.',
        'Standard baseline: up to US$ 5,000/day equiv. for fiat/crypto swaps, withdrawals, and local CBU USD deposits. Expandable via Profile > Account limits.',
        'docs',
        'US$ 5.000 (base)',
        'US$ 5,000 (base)',
      ),
      monthly: documentedField(
        'Base estándar: hasta US$ 100.000/mes en retiros a pesos/cripto (cuenta receptora USD terceros: base US$ 14.000/mes y US$ 4.000/op). Ampliable adjuntando comprobantes.',
        'Standard baseline: up to US$ 100,000/month equiv. for local withdrawals (USD third-party receiving: US$ 14,000/mo, US$ 4,000/tx). Expandable with income docs.',
        'docs',
        'US$ 100.000 (base)',
        'US$ 100,000 (base)',
      ),
      annual: documentedField(
        'Base anual estándar: US$ 100.000 equivalentes (ampliable con documentación de origen de fondos; tarjeta Mastercard US$ 5.000/mes y US$ 50.000/año).',
        'Standard annual limit: US$ 100,000 equiv. (expandable with source-of-funds proof; card limit US$ 5,000/mo & US$ 50,000/yr).',
        'docs',
        'US$ 100.000 (base)',
        'US$ 100,000 (base)',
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
      'Ripio Trade aplica comisión maker/taker (~0,5% incluida en totalAsk/totalBid); retiros cripto por red.',
    commissionsEn:
      'Ripio Trade charges maker/taker fee (~0.5% included in totalAsk/totalBid); network crypto fees.',
    conditionsEs:
      'PSAV registrado ante CNV; saldo unificado en ecosistema Ripio.',
    conditionsEn: 'CNV-registered VASP; shared Ripio ecosystem balances.',
    verificationEs:
      'KYC completo (DNI + selfie) y declaración impositiva para topes ampliados.',
    verificationEn: 'Full KYC (ID + selfie) and tax docs for higher limits.',
    comparadolarSlugs: ['ripio'],
    criptoyaSlugs: ['ripio', 'ripioexchange'],
    customLimits: {
      daily: documentedField(
        'Hasta 50 retiros diarios por CBU/CVU y depósitos CBU/CVU desde $ 1 ARS (tarjeta hasta $ 500.000/op); el tope de monto diario se consulta y amplía en Perfil > Límites con documentación.',
        'Up to 50 daily CBU/CVU withdrawals and bank deposits from ARS 1 (card up to ARS 500,000/tx); amount cap shown and expandable in Profile > Limits.',
        'docs',
        '50 retiros CBU/día',
        '50 CBU tx/day',
      ),
      monthly: personalizedField(
        'Sin tope mensual CBU predeterminado publicado (sujeto a perfil en Perfil > Límites; envíos Ripio Tag: 10/día y 30/mes; ampliable vía Soporte).',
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
    },
  },
  {
    id: 'letsbit',
    name: "Let'sBit (LB Finanzas)",
    kind: 'exchange',
    officialUrl: 'https://letsbit.io/',
    sourceName: "Let'sBit / LB Finanzas · Ayuda y Tarifas",
    sourceUrl: 'https://letsbit.io/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Cotizaciones finales reflejadas en totalAsk/totalBid; retiro USDT según red.',
    commissionsEn:
      'Final quotes reflected in totalAsk/totalBid; USDT withdrawals per network.',
    conditionsEs: 'CVU/CBU local en ARS y USD, disponible 24/7.',
    conditionsEn: 'Local ARS/USD CVU/CBU rails, available 24/7.',
    verificationEs:
      'DNI argentino, biometría y validación de ingresos según monto.',
    verificationEn:
      'Argentine ID, biometrics, and income checks for higher tiers.',
    comparadolarSlugs: ['letsbit'],
    criptoyaSlugs: ['letsbit'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Riel CVU/CBU alineado al piso BCRA (15.000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/día); el tope inicial de cuenta nueva depende del KYC básico y se amplía presentando comprobantes de ingresos.`,
        `CVU/CBU rail aligned with BCRA floor (15,000 UVAs${uvaValue ? ` / ~${formatArs(15_000 * uvaValue)}` : ''}/day); initial cap depends on KYC and expands with income docs.`,
        'docs',
        'Piso CVU · base KYC',
        'CVU floor · KYC base',
      ),
      monthly: personalizedField(
        'Tope mensual inicial acotado tras registro básico; ampliable en la app adjuntando recibo de sueldo, monotributo o DDJJ.',
        'Initial monthly cap upon basic signup; expandable by submitting income or tax documentation.',
        'Base KYC (ampliable)',
        'KYC base (expandable)',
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
      'Comisión operativa (~0,5%–1%) reflejada en totalAsk/totalBid; retiro on-chain por red.',
    commissionsEn:
      'Trading fee (~0.5%–1%) reflected in totalAsk/totalBid; network withdrawal fee.',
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
        'Asignado según perfil KYC y origen de fondos; ampliable enviando recibos/facturación/DDJJ.',
        'Assigned per KYC profile and source-of-funds compliance; expandable with income docs.',
        'Base KYC (ampliable)',
        'KYC base (expandable)',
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
      'Spot ~0,1% maker/taker (reflejado en totalAsk/totalBid); P2P 0% taker; retiros on-chain según red en CriptoYa.',
    commissionsEn:
      'Spot ~0.1% maker/taker (in totalAsk/totalBid); P2P 0% taker; on-chain withdrawal fees from CriptoYa.',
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
        'Retiro cripto base KYC verificado (Nivel 1 / Regular): hasta 50 BTC equivalentes cada 24 h; ampliable con nivel Verified Plus y VIP.',
        'Base KYC-verified (Level 1 / Regular) crypto withdrawal: up to 50 BTC equivalent per 24h; expandable with Verified Plus & VIP tiers.',
        'docs',
        '50 BTC/día (base KYC)',
        '50 BTC/day (KYC base)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado en spot/retiro cripto (opera por cupo diario de 50 BTC; P2P y canales fiat locales según KYC).',
        'No fixed monthly cap published for spot/crypto withdrawals (governed by 50 BTC daily cap; P2P/local fiat per KYC).',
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
    criptoyaSlugs: ['okexp2p'],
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
      'Spot ~0,1% maker/taker; P2P 0% taker; retiros on-chain por red.',
    commissionsEn:
      'Spot ~0.1% maker/taker; P2P 0% taker; on-chain withdrawal fees per network.',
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
      'Bitso Alpha maker/taker escalonado (~0,5%–0,65%); retiros ARS por CVU/CBU.',
    commissionsEn:
      'Bitso Alpha tiered maker/taker (~0.5%–0.65%); ARS withdrawals via CVU/CBU.',
    conditionsEs: 'Libro de órdenes USDT/ARS activo en Bitso Alpha.',
    conditionsEn: 'Active USDT/ARS order book on Bitso Alpha.',
    verificationEs: 'DNI argentino, biometría y límites escalonados por nivel.',
    verificationEn: 'Argentine ID, biometrics, and tiered verification limits.',
    criptoyaSlugs: ['bitso', 'bitsoalpha'],
    customLimits: {
      daily: documentedField(
        'Depósitos CVU suelen acreditar de inmediato y se imputan dentro del cupo mensual escalonado por nivel KYC (Nivel 1 → Nivel 2 ampliable en ~72 h hábiles).',
        'CVU deposits usually settle immediately within your tiered monthly KYC pool (Level 1 → Level 2 upgrade in ~72 business hours).',
        'docs',
        'Escalonado KYC (N1→N2)',
        'Tiered KYC (L1→L2)',
      ),
      monthly: documentedField(
        'Topes mensuales renovables el día 1 de cada mes según nivel (Cuenta > Límites de transacción); ampliable a Nivel 2 enviando domicilio e ingresos en bitso.com/upgrade-onboarding.',
        'Monthly limits reset on the 1st by tier (Account > Transaction limits); expandable to Level 2 with address and income proof.',
        'docs',
        'Escalonado KYC (N1→N2)',
        'Tiered KYC (L1→L2)',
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
    id: 'astropay',
    name: 'AstroPay',
    kind: 'wallet',
    officialUrl: 'https://www.astropay.com/',
    sourceName: 'AstroPay Support · Fees & Limits',
    sourceUrl: 'https://www.astropay.com/',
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
    conditionsEs: 'Billetera global con operatoria ARS, USD CCL y cripto.',
    conditionsEn: 'Global wallet supporting ARS, CCL USD, and crypto.',
    verificationEs: 'Verificación de identidad y teléfono + límites por nivel.',
    verificationEn: 'Identity and phone verification with tiered limits.',
    comparadolarSlugs: ['astropay'],
    criptoyaSlugs: ['astropay'],
    customLimits: {
      daily: personalizedField(
        'Opera dentro del cupo mensual estándar según nivel KYC y pasarela local; ampliable completando verificación VIP y origen de fondos.',
        'Operates within standard monthly cap per KYC tier and local rail; expandable via VIP verification and source-of-funds.',
        'Cupo mes (s/KYC)',
        'Month pool (KYC)',
      ),
      monthly: documentedField(
        'Referencia estándar local en torno a ~$ 20.000.000 ARS/mes para cuentas verificadas estándar (sujeto a condiciones vigentes; ampliable a niveles VIP con respaldo).',
        'Local standard reference around ~ARS 20,000,000/month for verified accounts (subject to current terms; expandable to VIP tiers).',
        'docs',
        '~$ 20 M ARS (ref. base)',
        '~ARS 20M (base ref.)',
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
        'Base estándar en envíos/retiros locales o a terceros: US$ 3.000/día; planes Pro/Max y perfiles con ingresos verificados amplían a >US$ 50.000/día.',
        'Standard baseline for local/third-party transfers: US$ 3,000/day; expandable via Pro/Max plans and verified income (>US$ 50k/day).',
        'docs',
        'US$ 3.000 (base)',
        'US$ 3,000 (base)',
      ),
      monthly: documentedField(
        'Base estándar en retiros locales/terceros: US$ 6.000/mes; retiros cripto y SWIFT ampliables según plan (Classic, Pro, Max) y facturas verificadas.',
        'Standard baseline for local/third-party transfers: US$ 6,000/month; expandable by plan tier and verified invoices.',
        'docs',
        'US$ 6.000 (base)',
        'US$ 6,000 (base)',
      ),
    },
  },
  {
    id: 'global66',
    name: 'Global66',
    kind: 'wallet',
    officialUrl: 'https://www.global66.com/',
    sourceName: 'Global66 · Tarifas y Límites',
    sourceUrl: 'https://www.global66.com/ar',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD'],
    operations: ['usd_mep_ccl', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Tipo de cambio y costo de envío informados antes de confirmar.',
    commissionsEn:
      'Exchange rate and transfer fee shown prior to confirmation.',
    conditionsEs:
      'Cuenta global multimoneda para envíos internacionales (CCL).',
    conditionsEn: 'Global multi-currency account for cross-border transfers.',
    verificationEs: 'DNI/pasaporte y validación de residencia.',
    verificationEn: 'ID/passport and residence verification.',
    comparadolarSlugs: ['global66'],
    customLimits: {
      daily: documentedField(
        'Referencia estándar de operaciones/envíos internacionales: US$ 5.000–7.500/día (cajero ATM US$ 1.000/día); editable y ampliable desde la app según verificación.',
        'Standard reference for transfers/payments: US$ 5,000–7,500/day (ATM US$ 1,000/day); adjustable and expandable in app.',
        'docs',
        'US$ 5.000 (base)',
        'US$ 5,000 (base)',
      ),
      monthly: documentedField(
        'Referencia estándar: US$ 10.000–30.000/mes según país y nivel de cuenta; ampliable presentando comprobantes de ingresos.',
        'Standard reference: US$ 10,000–30,000/month depending on country and KYC tier; expandable with income proof.',
        'docs',
        'US$ 10.000 (base)',
        'US$ 10,000 (base)',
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
    currencies: ['ARS', 'USD', 'USDT', 'USDC', 'BTC', 'ETH'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs:
      'Spread incluido en cotización totalAsk/totalBid; envíos on-chain según red.',
    commissionsEn:
      'Spread built into totalAsk/totalBid; on-chain network fees on withdrawal.',
    conditionsEs:
      'PSAV argentino con CVU/CBU en ARS y USD y operatoria 24/7 en stablecoins.',
    conditionsEn:
      'Argentine VASP supporting ARS/USD rails and 24/7 stablecoin trading.',
    verificationEs:
      'DNI, selfie biométrica y justificación de ingresos para ampliar cupo inicial.',
    verificationEn:
      'Argentine ID, biometrics, and income docs to raise initial tier.',
    criptoyaSlugs: ['buenbit'],
    customLimits: (uvaValue) => ({
      daily: documentedField(
        `Sin tope regulatorio BCRA en cripto y riel CVU/CBU local con piso BCRA de 15.000 UVAs${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/día. En cuentas recién creadas rige un tope operativo inicial acotado por UIF/compliance, ampliable adjuntando respaldo de ingresos.`,
        `No fixed BCRA crypto cap and local CVU/CBU rail under BCRA 15,000 UVA${uvaValue ? ` (~${formatArs(15_000 * uvaValue)})` : ''}/day floor. New accounts start with a lower AML baseline expandable with income proof.`,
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
        'Fondeo in-app con moneda local hasta US$ 1.000/op · retiro a banco local ARS hasta US$ 5.000/op.',
        'In-app local top-up up to US$ 1,000/tx · local ARS bank withdrawal up to US$ 5,000/tx.',
      ),
      daily: documentedField(
        'Retiro a cuenta bancaria local (ARS CBU/CVU): hasta US$ 5.000/día · fondeo in-app desde ARS: US$ 1.000/día (tarjeta Visa US$ 2.000/día inicial → US$ 5.000/día tras 30 días).',
        'Withdrawal to local bank (ARS): up to US$ 5,000/day · in-app ARS top-up: US$ 1,000/day (Visa card US$ 2,000/day → US$ 5,000/day after 30 days).',
        'docs',
        'US$ 5.000 ret. / 1k dep.',
        'US$ 5k out / 1k in',
      ),
      monthly: documentedField(
        'Retiro a banco local: hasta US$ 20.000/mes · fondeo in-app en moneda local: hasta US$ 15.000/mes (ampliable según perfil KYC).',
        'Local bank withdrawal: up to US$ 20,000/month · in-app top-up: up to US$ 15,000/month (expandable by KYC profile).',
        'docs',
        'US$ 20.000 ret. / 15k dep.',
        'US$ 20k out / 15k in',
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
      'Spot 0%–0,05% según nivel/par; P2P 0% taker; retiros on-chain por red.',
    commissionsEn:
      'Spot 0%–0.05% per tier/pair; P2P zero taker fee; network withdrawal fees.',
    conditionsEs: 'Exchange internacional con mercado P2P en pesos argentinos.',
    conditionsEn: 'International spot exchange with Argentine ARS P2P rail.',
    verificationEs: 'Primary KYC (documento oficial) y Advanced KYC.',
    verificationEn: 'Primary KYC (government ID) and Advanced KYC.',
    criptoyaSlugs: ['mexc', 'mexcp2p'],
    customLimits: {
      daily: documentedField(
        'Retiro cripto base con Primary KYC: hasta 80 BTC equivalentes cada 24 h (ampliable con Advanced KYC / institucional).',
        'Base crypto withdrawal with Primary KYC: up to 80 BTC equiv. per 24h (expandable via Advanced KYC).',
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
    criptoyaSlugs: ['bingxp2p'],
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
    criptoyaSlugs: ['huobip2p'],
    customLimits: {
      daily: documentedField(
        'Base KYC Nivel 1 (Basic Permissions): hasta 5 BTC equivalentes cada 24 h (se renueva a las 16:00 UTC); ampliable con niveles superiores.',
        'Base KYC Level 1 (Basic Permissions): up to 5 BTC equiv. per 24h (resets 16:00 UTC); expandable in higher KYC tiers.',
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
    criptoyaSlugs: ['weexp2p'],
    customLimits: {
      daily: documentedField(
        'Nivel estándar VIP 0 con KYC: desde 10.000 USDT/24 h (ampliable según VIP hasta 1.000.000+ USDT/24 h; retiros hasta 10 tx/día).',
        'Standard KYC VIP 0 tier: from 10,000 USDT/24h (scales up to 1,000,000+ USDT/24h with VIP levels; up to 10 tx/day).',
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
      'Kraken Pro maker 0,16%–0,25% / taker 0,26%–0,40%; retiro cripto por red.',
    commissionsEn:
      'Kraken Pro 0.16%–0.25% maker / 0.26%–0.40% taker; network fees apply.',
    conditionsEs:
      'Exchange regulado internacional (referencia USDT/USD pública); sin riel ARS.',
    conditionsEn:
      'Regulated international exchange (public USDT/USD market); no ARS rails.',
    verificationEs: 'Niveles Starter, Intermediate y Pro.',
    verificationEn: 'Starter, Intermediate, and Pro verification tiers.',
    criptoyaSlugs: ['kraken'],
    customLimits: {
      daily: documentedField(
        'Nivel Intermediate (verificado estándar): hasta US$ 500.000/día equivalentes en retiros cripto (ampliable a límites personalizados en Pro).',
        'Intermediate verified tier: up to US$ 500,000/day equiv. in crypto withdrawals (custom higher caps on Pro tier).',
        'docs',
        'US$ 500.000 (base)',
        'US$ 500,000 (base)',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo restrictivo en Intermediate para retiros cripto (opera sobre cupo móvil de 24 h).',
        'No tight monthly cap on crypto withdrawals for Intermediate tier (24h rolling cap applies).',
        'docs',
        'Ilimitado',
        'Unlimited',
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
    criptoyaSlugs: ['bitfinexp2p'],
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
        'P2P AR sin tope duro de plataforma (se sugieren solicitudes ~US$ 300 para mayor rapidez); Cuenta Virtual USA hasta 2.000 USDC/op.',
        'AR P2P has no hard per-tx cap (~US$ 300 recommended for match speed); US Virtual Account up to 2,000 USDC/tx.',
      ),
      daily: documentedField(
        'P2P sin tope diario fijo propio (limitado por tu banco/PSP emisor en ARS); Cuenta Virtual USA hasta 2.000 USDC por transferencia.',
        'No fixed platform daily P2P cap (sending ARS bank/wallet limits apply); US Virtual Account 2,000 USDC/transfer.',
        'docs',
        'Ilimitado P2P (2k USA)',
        'Unlimited P2P (2k US)',
      ),
      monthly: documentedField(
        'P2P sin tope mensual fijo en Argentina (sujeto a verificación y banco/PSP local); Cuenta Virtual USA hasta 100.000 USDC/mes.',
        'No fixed monthly P2P cap in Argentina (local bank & KYC apply); US Virtual Account up to 100,000 USDC/month.',
        'docs',
        'Ilimitado P2P (100k USA)',
        'Unlimited P2P (100k US)',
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
        'Tarjeta base: US$ 10.000/día (ampliable en app a US$ 50.000/día); ATM US$ 1.000–2.000/día; Bitcoin Lightning hasta US$ 5.000/24 h (máx. US$ 1.000/tx).',
        'Default card spend: US$ 10,000/day (scalable in app to US$ 50,000/day); ATM US$ 1k–2k/day; Lightning up to US$ 5,000/24h.',
        'docs',
        'US$ 10k tarj. · US$ 5k LN',
        'US$ 10k card · US$ 5k LN',
      ),
      monthly: documentedField(
        'Sin tope mensual fijo publicado sobre transferencias bancarias/cripto dentro de los topes diarios y validación de origen de fondos.',
        'No fixed monthly ceiling published on bank/crypto wires within daily limits and compliance review.',
        'docs',
        'Ilimitado (s/diario)',
        'Unlimited (daily cap)',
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
      'Aviso: Buda suspendió depósitos, retiros y pares en pesos argentinos (ARS); solo cripto/otros países.',
    conditionsEn:
      'Notice: Buda discontinued Argentine ARS fiat pairs, deposits, and withdrawals; crypto-only for AR users.',
    verificationEs: 'Verificación inicial y prueba de residencia.',
    verificationEn: 'Initial KYC plus proof of residence.',
    criptoyaSlugs: ['buda'],
    customLimits: {
      daily: documentedField(
        'Sin soporte fiat ARS en Argentina; en cripto sin tope diario de sistema y en mercados fiat activos aplica el cupo de 30 días (base US$ 1.000 → ilimitado con residencia).',
        'ARS fiat suspended in Argentina; crypto trading/transfers uncapped, active fiat markets draw from 30d limit (US$ 1,000 → unlimited).',
        'docs',
        'Hasta US$ 1k (sin ARS)',
        'Up to US$ 1k (no ARS)',
      ),
      monthly: documentedField(
        'Base inicial mercados fiat activos: US$ 1.000 cada 30 días (pasa a ilimitado al validar domicilio); operatoria cripto sin tope mensual y ARS inactivo en Argentina.',
        'Active fiat markets initial tier: US$ 1,000 per 30 days (unlimited upon address proof); crypto uncapped, ARS inactive.',
        'docs',
        'US$ 1.000 (→ Ilimitado)',
        'US$ 1,000 (→ Unlimited)',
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
    commissionsEs: 'Tipo de cambio implícito al abonar QR locales.',
    commissionsEn: 'Implicit FX spread applied when paying local QR merchants.',
    conditionsEs:
      'App orientada a pagar QR de Mercado Pago en Argentina desde dólares digitales.',
    conditionsEn:
      'App designed to settle Argentine Mercado Pago QR payments from digital dollars.',
    verificationEs: 'Verificación de identidad y controles AML por nivel.',
    verificationEn: 'Identity verification and tiered AML controls.',
    criptoyaSlugs: ['peanut'],
    customLimits: {
      perOperation: documentedField(
        'Tope estricto por operación de pago QR: hasta US$ 2.000 equivalentes.',
        'Strict per-QR payment ceiling: up to US$ 2,000 equivalent.',
      ),
      daily: documentedField(
        'Hasta US$ 2.000 equivalentes por pago QR (límite transaccional informado; sujeto a controles AML).',
        'Up to US$ 2,000 equivalent per QR payment (subject to AML monitoring).',
        'docs',
        'US$ 2.000 / pago QR',
        'US$ 2,000 / QR pay',
      ),
      monthly: personalizedField(
        'Sin tope mensual fijo público (sujeto al tope de US$ 2.000 por operación y controles AML progresivos según volumen).',
        'No fixed public monthly ceiling (US$ 2,000 per-tx cap and progressive AML checks apply).',
        'Cupo KYC (máx. US$ 2k/op)',
        'KYC tier (US$ 2k/tx cap)',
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
    name: 'Vibrant',
    kind: 'wallet',
    officialUrl: 'https://www.vibrantapp.com/',
    sourceName: 'Vibrant · Ayuda Oficial y Condiciones AR',
    sourceUrl: 'https://www.vibrantapp.com/',
    sourceType: 'official_docs',
    currencies: ['ARS', 'USD', 'USDC', 'USDT'],
    operations: ['crypto_trade', 'deposit_withdraw', 'transfers'],
    commissionsEs: 'Tarifas de red Stellar y rampas fiat según proveedor.',
    commissionsEn: 'Stellar network fees and third-party fiat ramp spreads.',
    conditionsEs:
      'Billetera no custodiada enfocada en USDC (red Stellar); topes de recompensas hasta 10.000 USDC en Argentina.',
    conditionsEn:
      'Self-custody USDC wallet on Stellar; local reward cap up to 10,000 USDC in Argentina.',
    verificationEs: 'KYC requerido únicamente al usar rampas fiat locales.',
    verificationEn: 'KYC required on third-party local fiat ramps.',
    criptoyaSlugs: ['vibrant'],
    customLimits: {
      daily: documentedField(
        'Operaciones self-custody on-chain ilimitadas; ingresos y egresos en ARS sujetos a la rampa local y nivel KYC.',
        'Unlimited self-custody on-chain transfers; local ARS fiat ramps depend on partner KYC limits.',
        'docs',
        'Ilimitado cripto (self-custody)',
        'Unlimited crypto (self-custody)',
      ),
      monthly: documentedField(
        'Sin tope mensual en billetera cripto no custodiada (rendimientos AR promocionales topeados en 10.000 USDC); rampas fiat según KYC.',
        'Unlimited non-custodial crypto wallet (AR rewards capped at 10,000 USDC); local fiat ramps per KYC.',
        'docs',
        'Ilimitado cripto · fiat s/KYC',
        'Unlimited crypto · fiat KYC',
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
      'Comisiones de conversión y retiros BEP20/red por tarifario.',
    commissionsEn:
      'Conversion spreads and BEP20/network withdrawal fees apply.',
    conditionsEs:
      'Exchange regional orientado a USD y stablecoins (infraestructura BEP20/redes cripto); efectivo/bancos requiere KYC.',
    conditionsEn:
      'Regional USD & stablecoin exchange; cash and bank rails require KYC.',
    verificationEs:
      'Sin KYC para depósitos/retiros cripto; KYC obligatorio para fiat/bancos.',
    verificationEn:
      'Crypto deposits/withdrawals without KYC; bank/cash requires KYC.',
    criptoyaSlugs: ['x4t'],
    customLimits: {
      daily: documentedField(
        'Sin tope duro máximo para operaciones cripto; montos superiores a US$ 1.000 o retiros fiat de tesorería pueden requerir aprobación o aviso previo.',
        'No strict hard cap on crypto trades; larger amounts (>US$ 1,000) or cash/bank off-ramps may trigger treasury review.',
        'docs',
        'Ilimitado cripto (>US$ 1k rev.)',
        'Unlimited crypto (>1k review)',
      ),
      monthly: documentedField(
        'Sin límite mensual fijo publicado para cripto y transferencias verificadas.',
        'No fixed monthly cap published for crypto or KYC-verified operations.',
        'docs',
        'Ilimitado (s/tesorería)',
        'Unlimited (treasury check)',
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
      '~1% en conversión rápida USDT/USDC o libro Pro; retiro por red en /api/fees.',
    commissionsEn:
      '~1% Quick Trade USDT/USDC or Pro book fees; network withdrawal fees on /api/fees.',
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
      titleEs: 'Acceso al Mercado Libre de Cambios (Dólar Oficial)',
      titleEn: 'Official FX market access (MLC)',
      summaryEs:
        'Personas humanas residentes pueden adquirir moneda extranjera mediante débito en cuenta bancaria local, cumpliendo requisitos de consistencia de ingresos/activos y declaraciones juradas vigentes.',
      summaryEn:
        'Resident individuals may buy foreign currency via local bank debit subject to income/asset consistency and active BCRA FX declarations.',
      amountTextEs:
        'Según consistencia patrimonial e incompatibilidades cruzadas vigentes',
      amountTextEn:
        'Subject to declared asset consistency and active cross-market rules',
      noteEs:
        'Verificar restricciones cruzadas vigentes (p. ej. plazos entre dólar oficial y MEP/CCL o cargos directivos según Com. BCRA).',
      noteEn:
        'Check active cross-market rules (such as holding/cool-down rules between official USD and MEP/CCL).',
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
        'ARCA NO fija un tope diario: el régimen informativo evalúa montos acumulados o saldos finales por mes calendario. Bancos, PSP y PSAV informan desde $ 50 M/mes (PH) y $ 30 M/mes (PJ); ALyCs y plazos fijos desde $ 100 M/mes (PH); extracciones en efectivo desde $ 10 M/mes.',
      summaryEn:
        'ARCA sets NO daily cap: reporting evaluates monthly totals or closing balances. Banks/PSPs/PSAVs report from ARS 50M/month (individuals) / ARS 30M (entities); ALyCs & time deposits from ARS 100M/month (individuals); cash withdrawals from ARS 10M/month.',
      amountTextEs:
        '$ 50.000.000/mes bancos/PSP (PH) · $ 100.000.000/mes ALyC · Sin tope diario ARCA',
      amountTextEn:
        'ARS 50M/mo banks/PSP (Ind.) · ARS 100M/mo brokers · No daily ARCA cap',
      noteEs:
        'NO es un límite operativo ni exención impositiva (Ganancias cedular aplica según resultado neto y el banco puede pedir respaldo UIF por montos inferiores).',
      noteEn:
        'NOT an operational cap or tax exemption (capital gains tax depends on net profit and AML/source-of-funds checks may happen below the threshold).',
      sourceUrl: 'https://www.afip.gob.ar/',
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
      sourceUrl: 'https://www.afip.gob.ar/',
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

  const usdcSet = new Set(usdcSlugs.map((s) => s.toLowerCase()));
  const btcSet = new Set(btcSlugs.map((s) => s.toLowerCase()));
  const ethSet = new Set(ethSlugs.map((s) => s.toLowerCase()));
  const cyUsdSet = new Set(criptoyaUsdSlugs.map((s) => s.toLowerCase()));
  const cyArsSet = new Set(criptoyaArsSlugs.map((s) => s.toLowerCase()));

  const coveredCompara = new Set<string>();
  const coveredCriptoya = new Set<string>();
  const records: EntityRecord[] = [];

  for (const seed of CURATED_ENTITIES) {
    const currencies = new Set(seed.currencies);
    const operations = new Set<EntityOperationType>(seed.operations);
    let logoUrl: string | null = null;
    let is24x7 = seed.is24x7 ?? false;
    let hoursLabel = seed.hoursLabel ?? '';
    let extraCondition = '';

    for (const cSlug of seed.comparadolarSlugs ?? []) {
      const key = cSlug.toLowerCase();
      coveredCompara.add(key);
      const usdProv = usdBySlug.get(key);
      const usdtProv = usdtBySlug.get(key);
      if (usdProv) {
        logoUrl ??= sanitizeExternalUrl(usdProv.logoUrl ?? usdProv.logo);
        if (usdProv.is24x7) is24x7 = true;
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
        if (usdtProv.is24x7) is24x7 = true;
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
        is24x7 || seed.kind === 'exchange' ? '24/7' : '10:00–17:00 ART';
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
  for (const p of [...usdProviders, ...usdtProviders]) {
    const key = p.slug.toLowerCase();
    if (coveredCompara.has(key)) continue;
    coveredCompara.add(key);

    const kind: EntityKind = p.isBank
      ? 'bank'
      : p.usdType === 'MEP'
        ? 'broker'
        : usdtBySlug.has(key)
          ? 'exchange'
          : 'wallet';

    const currencies = ['ARS', 'USD'];
    if (usdtBySlug.has(key)) currencies.push('USDT');
    if (usdcSet.has(key)) currencies.push('USDC');
    if (btcSet.has(key)) currencies.push('BTC');
    if (ethSet.has(key)) currencies.push('ETH');

    const ops: EntityOperationType[] = ['deposit_withdraw', 'transfers'];
    if (p.usdType === 'Oficial') ops.push('usd_oficial');
    if (p.usdType === 'MEP' || p.usdType === 'CCL') ops.push('usd_mep_ccl');
    if (usdtBySlug.has(key)) ops.push('crypto_trade');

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
          : '10:00–17:00 ART',
      is24x7: Boolean(p.is24x7),
      conditionsEs:
        p.conditions ||
        'Sujeto a términos y condiciones vigentes de la plataforma.',
      conditionsEn:
        p.conditions || 'Subject to current platform terms and conditions.',
      verificationEs: 'Validación de identidad (KYC) requerida por la entidad.',
      verificationEn: 'Identity verification (KYC) required by the entity.',
      sourceName: 'ComparaDólar API (/providers)',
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
    if (coveredCriptoya.has(key)) continue;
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
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

const APP_MONTHLY_BELOW_ARCA_IDS = new Set([
  'fiwind',
  'astropay',
  'takenos',
  'wallbit',
  'cryptomkt',
  'grabrfi',
  'vitawallet',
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
