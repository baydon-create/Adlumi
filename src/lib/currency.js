// Currency, market and price parsing. The estimation model works in USD internally;
// everything shown to (or typed by) the user goes through the display currency.

export const RATES_DATE = '2026-12-27';
/** Units of each currency per 1 USD (mid-market on RATES_DATE; the user can correct theirs in Settings). */
const PER_USD = {
  USD: 1, EUR: 0.9324, GBP: 0.7814, EGP: 53.87, SAR: 3.75, AED: 3.6725, KWD: 0.3125, QAR: 3.64, BHD: 0.376, OMR: 0.3849,
  JOD: 0.709, MAD: 10.29, TND: 3.096, DZD: 140.1, IQD: 1512, LYD: 6.537, TRY: 51.63, ILS: 3.319, INR: 92.91, PKR: 276,
  BDT: 125.2, LKR: 333, NPR: 148.7, IDR: 18420, MYR: 4.159, PHP: 64.1, THB: 33.94, VND: 25960, SGD: 1.299, HKD: 7.84,
  TWD: 33.04, JPY: 161.9, KRW: 1334, CNY: 6.682, AUD: 1.534, NZD: 1.854, CAD: 1.435, MXN: 19.85, BRL: 5.65, ARS: 1629,
  CLP: 1013, COP: 3389, PEN: 3.492, ZAR: 17.72, NGN: 1396, KES: 130.1, GHS: 11.95, ETB: 161.4, PLN: 4.137, CZK: 22.85,
  HUF: 342.3, RON: 4.996, RSD: 110, SEK: 10.49, NOK: 9.954, DKK: 6.984, ISK: 126.9, CHF: 0.8617, UAH: 44.97,
};
export const CURRENCIES = Object.keys(PER_USD);

let custom = null; // { code, perUsd } — the user's own rate
export function setCustomRate(rate) {
  custom = rate && PER_USD[rate.code] && Number(rate.perUsd) > 0 ? { code: rate.code, perUsd: Number(rate.perUsd) } : null;
}
export const defaultPerUsd = (code) => PER_USD[code] ?? null;
export const perUsd = (code) => (custom?.code === code ? custom.perUsd : PER_USD[code] ?? null);
/** Amount in `code` -> USD, or null when the currency is unknown. Never assumes USD. */
export const toUsd = (amount, code) => (perUsd(code) ? amount / perUsd(code) : null);
export const fromUsd = (usd, code) => usd * (perUsd(code) || 1);

// ------------------------------------------------------------------ markets
const COUNTRY_CURRENCY = {
  US: 'USD', GB: 'GBP', EG: 'EGP', SA: 'SAR', AE: 'AED', KW: 'KWD', QA: 'QAR', BH: 'BHD', OM: 'OMR', JO: 'JOD', MA: 'MAD',
  TN: 'TND', DZ: 'DZD', IQ: 'IQD', LY: 'LYD', LB: 'USD', TR: 'TRY', IL: 'ILS', IN: 'INR', PK: 'PKR', BD: 'BDT', LK: 'LKR',
  NP: 'NPR', ID: 'IDR', MY: 'MYR', PH: 'PHP', TH: 'THB', VN: 'VND', SG: 'SGD', HK: 'HKD', TW: 'TWD', JP: 'JPY', KR: 'KRW',
  CN: 'CNY', AU: 'AUD', NZ: 'NZD', CA: 'CAD', MX: 'MXN', BR: 'BRL', AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', ZA: 'ZAR',
  NG: 'NGN', KE: 'KES', GH: 'GHS', ET: 'ETB', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', RS: 'RSD', SE: 'SEK', NO: 'NOK',
  DK: 'DKK', IS: 'ISK', CH: 'CHF', LI: 'CHF', UA: 'UAH',
};
for (const c of 'DE FR IT ES NL BE AT IE PT FI GR LU MT CY EE LV LT SI SK HR BG'.split(' ')) COUNTRY_CURRENCY[c] = 'EUR';
export const COUNTRIES = Object.keys(COUNTRY_CURRENCY);

const normCountry = (c) => {
  const up = String(c || '').toUpperCase();
  return up === 'UK' ? 'GB' : up;
};
export const currencyForCountry = (c) => COUNTRY_CURRENCY[normCountry(c)] || 'USD';
export function countryName(c) {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(normCountry(c)) || c;
  } catch {
    return c;
  }
}

const ZONES = {
  'Africa/Cairo': 'EG', 'Asia/Riyadh': 'SA', 'Asia/Dubai': 'AE', 'Asia/Kuwait': 'KW', 'Asia/Qatar': 'QA', 'Asia/Bahrain': 'BH',
  'Asia/Muscat': 'OM', 'Asia/Amman': 'JO', 'Asia/Beirut': 'LB', 'Asia/Baghdad': 'IQ', 'Africa/Tripoli': 'LY', 'Africa/Tunis': 'TN',
  'Africa/Algiers': 'DZ', 'Africa/Casablanca': 'MA', 'Europe/Istanbul': 'TR', 'Asia/Istanbul': 'TR', 'Asia/Jerusalem': 'IL',
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Karachi': 'PK', 'Asia/Dhaka': 'BD', 'Asia/Colombo': 'LK', 'Asia/Kathmandu': 'NP',
  'Asia/Katmandu': 'NP', 'Asia/Jakarta': 'ID', 'Asia/Makassar': 'ID', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Manila': 'PH', 'Asia/Bangkok': 'TH',
  'Asia/Ho_Chi_Minh': 'VN', 'Asia/Saigon': 'VN', 'Asia/Singapore': 'SG', 'Asia/Hong_Kong': 'HK', 'Asia/Taipei': 'TW', 'Asia/Tokyo': 'JP',
  'Asia/Seoul': 'KR', 'Asia/Shanghai': 'CN', 'Pacific/Auckland': 'NZ', 'America/Toronto': 'CA', 'America/Vancouver': 'CA',
  'America/Edmonton': 'CA', 'America/Winnipeg': 'CA', 'America/Halifax': 'CA', 'America/Montreal': 'CA', 'America/Mexico_City': 'MX',
  'America/Monterrey': 'MX', 'America/Tijuana': 'MX', 'America/Sao_Paulo': 'BR', 'America/Bahia': 'BR', 'America/Fortaleza': 'BR',
  'America/Buenos_Aires': 'AR', 'America/Santiago': 'CL', 'America/Bogota': 'CO', 'America/Lima': 'PE', 'Africa/Johannesburg': 'ZA',
  'Africa/Lagos': 'NG', 'Africa/Nairobi': 'KE', 'Africa/Accra': 'GH', 'Africa/Addis_Ababa': 'ET', 'Europe/London': 'GB',
  'Europe/Dublin': 'IE', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Europe/Madrid': 'ES', 'Europe/Rome': 'IT', 'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE', 'Europe/Vienna': 'AT', 'Europe/Zurich': 'CH', 'Europe/Lisbon': 'PT', 'Europe/Athens': 'GR', 'Europe/Warsaw': 'PL',
  'Europe/Prague': 'CZ', 'Europe/Budapest': 'HU', 'Europe/Bucharest': 'RO', 'Europe/Belgrade': 'RS', 'Europe/Sofia': 'BG', 'Europe/Zagreb': 'HR',
  'Europe/Stockholm': 'SE', 'Europe/Oslo': 'NO', 'Europe/Copenhagen': 'DK', 'Europe/Helsinki': 'FI', 'Europe/Kiev': 'UA', 'Europe/Kyiv': 'UA',
  'Atlantic/Reykjavik': 'IS', 'Europe/Luxembourg': 'LU', 'Europe/Malta': 'MT', 'Asia/Nicosia': 'CY', 'Europe/Tallinn': 'EE',
  'Europe/Riga': 'LV', 'Europe/Vilnius': 'LT', 'Europe/Ljubljana': 'SI', 'Europe/Bratislava': 'SK',
};
/** Best guess at the user's country, without any network call: time zone first (most people browse in en-US). */
export function detectCountry(
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  languages = globalThis.navigator?.languages || []
) {
  if (ZONES[zone]) return ZONES[zone];
  if (/^Australia\//.test(zone || '')) return 'AU';
  if (/^America\/Argentina\//.test(zone || '')) return 'AR';
  for (const l of languages) {
    const region = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?-([A-Z]{2})\b/.exec(l)?.[1];
    if (COUNTRY_CURRENCY[region]) return region;
  }
  return 'US';
}

/**
 * Stored settings -> what the model and UI use: a concrete market and display currency, overrides in USD.
 * Up to 1.1.0 everyone was silently stored as "US", so a US market the user never picked counts as "auto".
 */
export function resolveSettings(s, detected = detectCountry()) {
  const stored = normCountry(s.marketCountry);
  const auto = !stored || (stored === 'US' && !s.marketChosen);
  const marketCountry = auto ? detected : stored;
  const displayCurrency = PER_USD[s.displayCurrency] ? s.displayCurrency : currencyForCountry(marketCountry);
  setCustomRate(s.fxRate);
  // Overrides remember the currency they were typed in (none = USD, from older versions).
  const usd = (v, cur) => (Number(v) > 0 ? toUsd(Number(v), cur || 'USD') : '');
  return {
    ...s, marketCountry, marketAuto: auto, displayCurrency,
    cpmOverride: usd(s.cpmOverride, s.cpmOverrideCurrency),
    aovOverride: usd(s.aovOverride, s.aovOverrideCurrency),
  };
}

// ------------------------------------------------------------------ display
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const SYMBOL = { USD: '$', EUR: '€', GBP: '£' };
export const currencyPrefix = (code) => SYMBOL[code] || `${code} `;
/** USD amount -> "$1.2K" / "EGP 64.6K" in the display currency. */
export function formatMoney(usd, code = 'USD') {
  if (usd == null || !Number.isFinite(usd)) return '—';
  const v = fromUsd(usd, code);
  if (v === 0) return `${currencyPrefix(code)}0`;
  return currencyPrefix(code) + (v > 0 && v < 0.1 ? v.toFixed(3) : v < 10 ? v.toFixed(2) : compact.format(v));
}
const nice = (v) => {
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
};
/** Round price bands in the display currency (~$20 / 50 / 100 / 200). Returns usd => label. */
export function priceBands(code) {
  const edges = [20, 50, 100, 200].map((v) => (code === 'USD' ? v : nice(fromUsd(v, code))));
  const f = (v) => v.toLocaleString('en');
  const pre = currencyPrefix(code);
  return (usd) => {
    const v = fromUsd(usd, code) + 1e-6;
    const i = edges.findIndex((e) => v < e);
    return i === 0 ? `Under ${pre}${f(edges[0])}` : i < 0 ? `${pre}${f(edges[3])}+` : `${pre}${f(edges[i - 1])}–${f(edges[i])}`;
  };
}

// ------------------------------------------------------------------ price parsing
export const toAsciiDigits = (s) =>
  String(s ?? '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',');

// [pattern, currency or (hint) => currency]. Case-sensitive and matched as whole words, so
// "SALE 50", "apple 15", "50 جم" (grams) and "500 رسالة" (messages) are not prices.
const oneOf = (list, fallback) => (hint) => (list.includes(hint) ? hint : fallback);
const WORDS = [
  [String.raw`L\.?E\.?|l\.e\.?|جنيه(?:ات|ا)?|ج\.\s?م\.?|ج\sم|ج`, 'EGP'],
  [String.raw`ر\.\s?س\.?|ر\sس`, 'SAR'],
  [String.raw`ر\.\s?ق\.?`, 'QAR'],
  [String.raw`ر\.\s?ع\.?`, 'OMR'],
  [String.raw`د\.\s?إ\.?|د\sإ`, 'AED'],
  [String.raw`د\.\s?ك\.?`, 'KWD'],
  [String.raw`د\.\s?ب\.?`, 'BHD'],
  [String.raw`ريال(?:ات|ا)?`, oneOf(['SAR', 'QAR', 'OMR'], 'SAR')],
  [String.raw`درهم(?:ا)?|دراهم|DHS?|Dhs?|dhs?`, oneOf(['AED', 'MAD'], 'AED')],
  [String.raw`دينار(?:ا)?|دنانير`, oneOf(['KWD', 'BHD', 'JOD', 'TND', 'DZD', 'IQD', 'LYD'], null)],
  [String.raw`SR`, 'SAR'],
  [String.raw`KD`, 'KWD'],
  [String.raw`TL`, 'TRY'],
  [String.raw`Rs\.?`, oneOf(['INR', 'PKR', 'LKR', 'NPR'], 'INR')],
  [String.raw`Rp\.?`, 'IDR'],
  [String.raw`RM`, 'MYR'],
  [String.raw`zł`, 'PLN'],
  [String.raw`Kč`, 'CZK'],
  [String.raw`kr\.?`, oneOf(['SEK', 'NOK', 'DKK', 'ISK'], null)],
  // TRY, PEN and COP are skipped: in capitals they are ordinary English words.
  ...CURRENCIES.filter((c) => !['TRY', 'PEN', 'COP'].includes(c)).map((c) => [['EGP', 'SAR', 'AED', 'USD', 'EUR', 'GBP', 'KWD', 'QAR'].includes(c) ? `${c}|${c.toLowerCase()}` : c, c]),
];
const SYMBOLS = [
  [String.raw`US\$`, 'USD'], [String.raw`E£|£E`, 'EGP'], [String.raw`R\$`, 'BRL'],
  [String.raw`(?:CA|C)\$`, 'CAD'], [String.raw`(?:AU|A)\$`, 'AUD'], [String.raw`S\$`, 'SGD'], [String.raw`HK\$`, 'HKD'], [String.raw`NZ\$`, 'NZD'], [String.raw`NT\$`, 'TWD'],
  ['€', 'EUR'], ['£', oneOf(['EGP'], 'GBP')], ['₺', 'TRY'], ['₹', 'INR'], ['₪', 'ILS'], ['₦', 'NGN'], ['₱', 'PHP'], ['₩', 'KRW'], ['฿', 'THB'], ['₫', 'VND'], ['₴', 'UAH'],
  ['¥', oneOf(['JPY', 'CNY'], 'JPY')],
  [String.raw`\$`, oneOf(['CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'TWD', 'MXN', 'ARS', 'CLP'], 'USD')],
];
const alt = (list) => list.map(([p]) => p).join('|');
const CUR = String.raw`(?:(?:${alt(SYMBOLS)})|(?<!\p{L})(?:${alt(WORDS)})(?!\p{L}))`;
const END = String.raw`(?![\d%٪]|[.,]\d|\s?[%٪])`;
const AMOUNT = String.raw`(?:\d{1,3}(?:[,.]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,3})?)`;
const SPACED = String.raw`\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?:[.,]\d{1,2})?`;
/** Matches "$1,299.00", "1.299,00 €", "1 299 €", "499 جنيه", "EGP 1250", "LE 350" … in ASCII-digit text. */
export const PRICE_RE = new RegExp(`${CUR}\\s?${AMOUNT}${END}|(?<![\\d.,])(?:${SPACED}|${AMOUNT})\\s?${CUR}(?!\\d)`, 'gu');

const TESTS = [...SYMBOLS.map(([p, c]) => [new RegExp(p, 'u'), c]), ...WORDS.map(([p, c]) => [new RegExp(`(?<!\\p{L})(?:${p})(?!\\p{L})`, 'u'), c])];
/** Currency of a price string. `hint` (the page's or market's currency) settles shared symbols such as $, £, ريال. */
export function currencyOf(s, hint = null) {
  const t = toAsciiDigits(s);
  for (const [re, c] of TESTS) if (re.test(t)) return typeof c === 'function' ? c(hint) : c;
  return null;
}

const THREE_DECIMALS = new Set(['KWD', 'BHD', 'OMR', 'JOD', 'TND', 'IQD', 'LYD']);
/** "1,299.00" -> 1299, "1.299,50" -> 1299.5, "39,00" -> 39, "٤٩٩" -> 499, "ج.م 50" -> 50, KWD "12.500" -> 12.5 */
export function parsePrice(s, currency = currencyOf(s)) {
  // From the first to the last digit: dots in "ج.م" / "L.E." must not be read as decimal points.
  const t = toAsciiDigits(s).match(/\d(?:.*\d)?/s)?.[0].replace(/[^\d.,]/g, '');
  if (!t) return null;
  const m = (THREE_DECIMALS.has(currency) && t.match(/^(.*)\.(\d{3})$/)) || t.match(/^(.*?)(?:[.,](\d{1,2}))?$/);
  const n = parseFloat(m[1].replace(/[.,]/g, '') + (m[2] ? `.${m[2]}` : ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Price strings -> USD amounts; prices in an unknown currency are dropped, never assumed to be dollars. */
export function pricesInUsd(strings, hint = null) {
  return strings
    .map((p) => {
      const cur = currencyOf(p, hint);
      const value = parsePrice(p, cur);
      return value && cur ? toUsd(value, cur) : null;
    })
    .filter((n) => n > 0);
}
