// Performance estimation for competitor ads.
//
// Spend, CPM, CTR, CPA and revenue are private to the advertiser, so every number
// here is a modelled RANGE built from the strongest public signal available for the
// ad (Meta's own impression/spend ranges > EU reach > X view counts > video views >
// engagement > longevity), combined with platform/industry/country benchmarks.
// Each estimate carries a confidence level and a plain-language "basis" trail.

import { PRICE_RE, currencyForCountry, formatMoney, pricesInUsd, toAsciiDigits, toUsd } from './currency.js';

export const DAY = 86400000;

// Benchmarks for a tier-1 market (US/UK/CA/AU/Nordics/DE...), USD.
// cpm: cost per 1000 impressions; ctr: link click-through rate;
// er: engagements (reactions+comments+shares) per impression;
// viewRate: share of impressions counted as a "view"/"play" by the platform.
export const PLATFORM_BENCH = {
  facebook: { cpm: [7, 16], ctr: [0.008, 0.016], er: [0.0008, 0.006], viewRate: [0.15, 0.4] },
  instagram: { cpm: [6, 14], ctr: [0.005, 0.012], er: [0.001, 0.008], viewRate: [0.2, 0.45] },
  youtube: { cpm: [6, 15], ctr: [0.003, 0.008], er: [0.0002, 0.002], viewRate: [0.15, 0.35] },
  linkedin: { cpm: [30, 60], ctr: [0.004, 0.008], er: [0.003, 0.01] },
  reddit: { cpm: [3, 8], ctr: [0.002, 0.006], er: [0.0002, 0.002] },
  x: { cpm: [4, 9], ctr: [0.005, 0.012], er: [0.001, 0.006], viewRate: [1, 1] }, // X "views" are impressions
  google: { cpm: null, ctr: [0.03, 0.07], cpc: [1, 4] },
};
PLATFORM_BENCH.adlibrary = PLATFORM_BENCH.facebook;

// cvr: landing-page conversion rate; aov: average order value (null = lead/install
// business where revenue per conversion is unknowable); goal names the conversion.
export const INDUSTRIES = [
  { key: 'fashion', label: 'Fashion & accessories', goal: 'purchase', cvr: [0.01, 0.025], aov: [45, 110], cpm: 1,
    re: /\b(dress|shirt|t-shirt|hoodie|sneakers?|shoes|boots|jewel(le)?ry|necklace|rings?|bracelet|apparel|clothing|fashion|leggings|outfit|handbag|wallet|sunglasses|swimwear|lingerie)\b/gi },
  { key: 'beauty', label: 'Beauty & skincare', goal: 'purchase', cvr: [0.015, 0.035], aov: [30, 75], cpm: 1,
    re: /\b(skin|skincare|serums?|makeup|beauty|hair|lashes|cosmetics?|moisturi[sz]ers?|anti-aging|wrinkles?|fragrance|perfume|acne|glow|sunscreen|spf|nails?|retinol|cleansers?|toners?|lotions?|creams?|peptides?|hyaluronic|niacinamide|lipstick|mascara|foundation|concealer)\b/gi },
  { key: 'health', label: 'Health & supplements', goal: 'purchase', cvr: [0.015, 0.04], aov: [40, 95], cpm: 1.05,
    re: /\b(supplements?|vitamins?|protein|gut|probiotics?|weight ?loss|keto|collagen|sleep|wellness|health|detox|joints?|immune|bloating|energy|metabolism|gummies)\b/gi },
  { key: 'fitness', label: 'Fitness', goal: 'purchase', cvr: [0.01, 0.03], aov: [40, 120], cpm: 1,
    re: /\b(workouts?|fitness|gym|yoga|pilates|muscle|abs|dumbbells?|training plan|running)\b/gi },
  { key: 'home', label: 'Home & garden', goal: 'purchase', cvr: [0.008, 0.022], aov: [60, 180], cpm: 0.95,
    re: /\b(furniture|sofa|couch|mattress|bedding|pillows?|kitchen|decor|garden|cleaning|vacuum|cookware|rugs?|lamps?|candles?)\b/gi },
  { key: 'food', label: 'Food & beverage', goal: 'purchase', cvr: [0.02, 0.05], aov: [30, 70], cpm: 0.9,
    re: /\b(coffee|snacks?|meals?|recipes?|food|tea|chocolate|restaurant|delivery|drinks?|wine|beer|organic|protein bars?)\b/gi },
  { key: 'pets', label: 'Pets', goal: 'purchase', cvr: [0.015, 0.035], aov: [35, 80], cpm: 0.9,
    re: /\b(dogs?|cats?|pets?|puppy|puppies|kittens?|paws?|leash|litter)\b/gi },
  { key: 'tech', label: 'Consumer tech & gadgets', goal: 'purchase', cvr: [0.008, 0.02], aov: [50, 160], cpm: 1.05,
    re: /\b(gadgets?|headphones|earbuds|chargers?|phone case|laptops?|cameras?|smart home|drones?|speakers?|smartwatch|keyboard)\b/gi },
  { key: 'travel', label: 'Travel', goal: 'booking', cvr: [0.01, 0.03], aov: [150, 600], cpm: 1,
    re: /\b(hotels?|flights?|travel|vacation|resort|tours?|cruise|getaway|itinerary|airbnb|all-inclusive)\b/gi },
  { key: 'saas', label: 'Software / SaaS / B2B', goal: 'sign-up', cvr: [0.03, 0.08], aov: null, cpm: 1.25,
    re: /\b(software|saas|crm|platform|automat\w*|workflows?|dashboard|api|free trial|b2b|teams?|productivity|integrations?|ai tool|analytics)\b/gi },
  { key: 'finance', label: 'Finance & insurance', goal: 'lead', cvr: [0.02, 0.06], aov: null, cpm: 1.4,
    re: /\b(loans?|credit|insurance|invest\w*|trading|crypto|bank\w*|mortgage|tax(es)?|savings|budget|forex|stocks?)\b/gi },
  { key: 'education', label: 'Education & coaching', goal: 'lead', cvr: [0.03, 0.1], aov: null, cpm: 1,
    re: /\b(course|masterclass|learn|coaching|coach|webinar|certificat\w*|bootcamp|tutor\w*|training|mentor\w*|workshop)\b/gi },
  { key: 'realestate', label: 'Real estate', goal: 'lead', cvr: [0.02, 0.05], aov: null, cpm: 1.15,
    re: /\b(real estate|apartments?|condos?|realtor|property|properties|homes for sale|villa|rent)\b/gi },
  { key: 'apps', label: 'Apps & games', goal: 'install', cvr: [0.05, 0.15], aov: null, cpm: 0.9,
    re: /\b(download the app|app store|google play|mobile game|play now|install now|get the app|new levels?)\b/gi },
  { key: 'local', label: 'Local services', goal: 'lead', cvr: [0.04, 0.12], aov: null, cpm: 0.9,
    re: /\b(near you|appointment|clinic|dentist|dental|salon|plumb\w*|lawyer|attorney|contractor|roofing|hvac|repair|cleaners?)\b/gi },
];
// Arabic keywords, written in the folded spelling produced by foldArabic().
const AR_WORDS = {
  fashion: 'فستان|فساتين|عبايه|عبايات|حذاء|احذيه|شنطه|شنط|ملابس|ازياء|مجوهرات|تيشيرت|قميص|بنطلون|حجاب|كوتشي',
  beauty: 'بشره|بشرتك|مكياج|ميكب|سيروم|(?<!رمضان )كريم|عطر|عطور|شعر|شعرك|تجميل|تفتيح|حب الشباب|واقي شمس|مرطب|شامبو|هالات',
  health: 'مكمل|مكملات|فيتامين|فيتامينات|تخسيس|كولاجين|صحه|صحتك|مناعه|اوميجا',
  fitness: 'جيم|تمارين|لياقه|عضلات',
  home: 'اثاث|مطبخ|مراتب|سجاد|ديكور|مفروشات|تنظيف|ستائر',
  food: 'قهوه|مطعم|وجبات|وجبه|اكل|شوكولاته|حلويات|عسل|تمور',
  pets: 'قطط|كلاب|حيوانات اليفه',
  tech: 'سماعه|سماعات|موبايل|لابتوب|ساعه ذكيه|شاحن|كاميرا',
  travel: 'فندق|فنادق|سفر|رحله|رحلات|طيران|عمره|سياحه',
  saas: 'برنامج محاسبه|نظام اداره|برمجيات|منصه',
  finance: 'تمويل|قرض|قروض|تامين|استثمار|تداول|بنك',
  education: 'كورس|كورسات|دوره|دورات|تدريب|تعلم|شهاده|دبلومه',
  realestate: 'شقه|شقق|شقتك|فيلا|عقار|عقارات|كمبوند|وحده سكنيه|وحدات سكنيه|للايجار',
  apps: 'حمل التطبيق|نزل التطبيق',
  local: 'عياده|اسنان|دكتور|صيانه|محامي|احجز موعد',
};
/** Unifies Arabic spelling variants: أإآ -> ا, ة -> ه, ى -> ي, no diacritics or tatweel. */
const foldArabic = (s) => s.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const arRe = (words, flags = 'gu') => new RegExp(`(?<!\\p{L})(?:[وفبل]?ال|لل|[وبل])?(?:${words})(?!\\p{L})`, flags);
for (const ind of INDUSTRIES) ind.ar = arRe(AR_WORDS[ind.key]);
const OTHER = { key: 'other', label: 'Other / general', goal: 'purchase', cvr: [0.015, 0.04], aov: [40, 100], cpm: 1 };
export const INDUSTRY_BY_KEY = Object.fromEntries([...INDUSTRIES, OTHER].map((i) => [i.key, i]));

const TIERS = [
  // The tier is the ad-price (CPM/CPC) multiplier.
  [1, 'US CA GB UK AU NZ CH NO DK SE DE NL IE LU IS AT FI BE'],
  [0.65, 'FR IT ES PT JP KR SG HK TW AE SA QA KW BH OM IL PL CZ EE SI SK LT LV CY MT'],
  [0.3, 'BR MX TR ZA AR CL CO PE MY TH RO HU GR HR BG RS CN UA JO LB IQ LY'],
  [0.15, 'IN PK BD EG ID PH VN NG KE MA DZ TN LK NP GH ET'],
];
export function regionMultiplier(country) {
  const c = String(country || 'US').toUpperCase();
  for (const [m, list] of TIERS) if (list.split(' ').includes(c)) return m;
  return 0.4;
}

// Typical basket sizes shrink in lower-income markets, but far less than ad prices do.
const AOV_BY_TIER = { 1: 1, 0.65: 0.8, 0.3: 0.55, 0.15: 0.4, 0.4: 0.6 };
export const aovMultiplier = (country) => AOV_BY_TIER[regionMultiplier(country)];

/** "1.2K" -> 1200, "3,456" -> 3456, "1,2 M" -> 1200000. */
export function parseCount(s) {
  if (s == null) return null;
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  const m = String(s).replace(/\s/g, '').match(/^(\d[\d.,]*)([KkMmBb])?/);
  if (!m) return null;
  let num = m[1];
  if (/^\d{1,3}(,\d{3})+$/.test(num)) num = num.replace(/,/g, '');
  else if (/^\d{1,3}(\.\d{3})+$/.test(num) && !m[2]) num = num.replace(/\./g, '');
  else num = num.replace(',', '.');
  const n = parseFloat(num);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * ({ k: 1e3, m: 1e6, b: 1e9 }[(m[2] || '').toLowerCase()] || 1));
}

// ------------------------------------------------------------------ classification
const adCorpus = (ad) =>
  [ad.headline, ad.text, ad.landingDomain, ad.extra?.landing?.title, ad.extra?.landing?.description, ad.extra?.keyword]
    .filter(Boolean)
    .join(' ');

export function classifyIndustry(ad) {
  if (ad.extra?.industry && INDUSTRY_BY_KEY[ad.extra.industry]) return INDUSTRY_BY_KEY[ad.extra.industry];
  const corpus = adCorpus(ad);
  const folded = foldArabic(corpus);
  let best = OTHER;
  let bestScore = 0;
  for (const ind of INDUSTRIES) {
    const hits = (corpus.match(ind.re)?.length || 0) + (folded.match(ind.ar)?.length || 0);
    let score = hits;
    if (ind.key === 'apps' && /install|use app|play game/i.test(ad.cta || '')) score += 3;
    if (ind.goal === 'lead' && /get quote|sign up|book now|contact us|apply now|request/i.test(ad.cta || '')) score += 0.5;
    if (ind.goal === 'purchase' && /shop|buy|order/i.test(ad.cta || '')) score += 0.5;
    if (score > bestScore) {
      best = ind;
      bestScore = score;
    }
  }
  return bestScore >= 1 ? best : OTHER;
}

/** Where the ad mostly runs: Meta's own delivery data, else the country searched, else the user's market. */
export function countryOf(ad, settings = {}) {
  const delivered = Object.entries(ad.extra?.audience?.countries || {})
    .filter(([k]) => /^[A-Z]{2}$/.test(k))
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  return delivered || ad.extra?.countries?.[0] || settings.marketCountry || 'US';
}

// ------------------------------------------------------------------ time & engagement
// An ad last seen longer ago than this is no longer assumed to be running today.
const STALE = 7 * DAY;
export const isStale = (ad, now = Date.now()) => !!ad.lastSeen && now - ad.lastSeen > STALE;

export function runningDays(ad, now = Date.now()) {
  if (ad.startedRunning) {
    const stopped = ad.active === false && Date.parse(ad.extra?.stoppedAt || '');
    const end = stopped || (ad.active === false || isStale(ad, now) ? ad.lastSeen || now : now);
    return Math.max(1, Math.round((end - Date.parse(ad.startedRunning)) / DAY));
  }
  return Math.max(1, Math.round(((ad.lastSeen || now) - (ad.firstSeen || now)) / DAY) + 1);
}

const ENGAGEMENT_KEYS = ['reactions', 'likes', 'comments', 'shares', 'bookmarks'];
export const engagementTotal = (e = {}) =>
  // Facebook "reactions" already include likes; only add likes when reactions are missing.
  (e.reactions ?? e.likes ?? 0) + (e.comments || 0) + (e.shares || 0) + (e.bookmarks || 0);

export function engagementStats(ad, now = Date.now()) {
  const e = ad.extra?.engagement || {};
  const hasData = ENGAGEMENT_KEYS.some((k) => Number.isFinite(e[k]));
  const total = engagementTotal(e);
  const days = runningDays(ad, now);
  const history = (ad.history || []).filter((h) => Number.isFinite(h.total));
  let velocity = null;
  if (history.length >= 2) {
    const first = history[0];
    const last = history[history.length - 1];
    const spanDays = (last.t - first.t) / DAY;
    if (spanDays >= 0.25) velocity = Math.max(0, (last.total - first.total) / spanDays);
  }
  return {
    hasData,
    total,
    views: e.views ?? null,
    perDay: hasData ? total / days : null,
    velocity, // engagements/day measured between your own sightings
    commentShare: total ? (e.comments || 0) / total : null, // high = purchase questions / controversy
    shareShare: total ? (e.shares || 0) / total : null, // high = viral / word-of-mouth potential
    history,
  };
}

// ------------------------------------------------------------------ estimation
// Ranges are treated as ~90% intervals of log-normal quantities. Multiplying
// independent uncertain factors adds their log-variances (not their extremes), which
// keeps intervals honest without compounding every worst case.
const Z90 = 1.645;
const fromMidSigma = (mid, sigma) => ({ mid, sigma, lo: mid * Math.exp(-Z90 * sigma), hi: mid * Math.exp(Z90 * sigma) });
const rng = (lo, hi) => fromMidSigma(Math.sqrt(lo * hi), Math.log(hi / lo) / (2 * Z90));
const mul = (a, b) => fromMidSigma(a.mid * b.mid, Math.hypot(a.sigma, b.sigma));
const div = (a, b) => fromMidSigma(a.mid / b.mid, Math.hypot(a.sigma, b.sigma));
const scale = (a, k) => fromMidSigma(a.mid * k, a.sigma);
const fixed = (v) => fromMidSigma(v, 0);

function rangeFrom(obj) {
  if (!obj) return null;
  const lo = parseCount(obj.lower_bound ?? obj.lo);
  const hi = parseCount(obj.upper_bound ?? obj.hi) ?? lo * 2;
  return lo != null ? rng(Math.max(lo, 1), Math.max(hi, lo, 1)) : null;
}

/**
 * @returns {{ industry, country, confidence, confidenceScore, method, basis: string[],
 *   impressions, spend, dailySpend, cpm, ctr, clicks, cpc, cvr, conversions, cpa, aov, revenue, roas, goal }}
 *   every metric is { lo, mid, hi } or null when it can't be estimated.
 */
export function estimate(ad, settings = {}, now = Date.now()) {
  const bench = PLATFORM_BENCH[ad.platform] || PLATFORM_BENCH.facebook;
  const industry = classifyIndustry(ad);
  const country = countryOf(ad, settings);
  const geo = regionMultiplier(country);
  const days = runningDays(ad, now);
  const eng = engagementStats(ad, now);
  const basis = [];

  // Overrides (USD here; 0 or blank = not set)
  const own = (v) => (Number(v) > 0 ? Number(v) : null);
  const money = (usd) => formatMoney(usd, settings.displayCurrency);
  const cpmOwn = bench.cpm ? own(settings.cpmOverride) : null; // Google Search is priced per click, not per impression
  const cvrOwn = own(settings.cvrOverride) && Math.min(own(settings.cvrOverride), 100) / 100;
  const aovOwn = own(settings.aovOverride);

  let cpm = cpmOwn ? fixed(cpmOwn) : bench.cpm && scale(rng(...bench.cpm), geo * industry.cpm);
  const ctr = rng(...bench.ctr);
  let cvr = cvrOwn ? fixed(cvrOwn) : rng(...industry.cvr);
  // Prices saved before v2 may be truncated ("EGP 1250" was read as 125), so they are ignored.
  const landing = ad.extra?.landing?.v >= 2 ? ad.extra.landing : null;
  const localCurrency = landing?.currency || currencyForCountry(country);
  const productPrice = landing?.productPrice ? toUsd(landing.productPrice.amount, landing.productPrice.currency) : null;
  const landingPrices = productPrice ? [productPrice] : pricesInUsd(landing?.prices || [], localCurrency);
  let aov = null;
  if (aovOwn) {
    aov = fixed(aovOwn);
    basis.push(`Order value ${money(aovOwn)}: your own number from Settings.`);
  } else if (industry.aov && landingPrices.length) {
    // Only for businesses that sell something: a price on the page is not the value of a lead or sign-up.
    const sorted = landingPrices.sort((a, b) => a - b);
    aov = rng(sorted[Math.floor(sorted.length * 0.25)] * (sorted.length === 1 ? 0.9 : 1), sorted[Math.floor(sorted.length * 0.75)] * (sorted.length === 1 ? 1.5 : 1.3));
    basis.push(productPrice ? 'Order value based on the product price published by the landing page.' : 'Order value based on prices found on the landing page.');
  } else if (industry.aov) {
    const k = aovMultiplier(country);
    aov = scale(rng(...industry.aov), k);
    if (k !== 1) basis.push(`Order value: ${industry.label} benchmark scaled ×${k} for typical basket sizes in ${country}. Analyze the landing page to use real prices.`);
  }

  let impressions = null;
  let spend = null;
  let method = 'none';
  let confidenceScore = 0;
  const x = ad.extra || {};

  // 1. Meta's own disclosed ranges (political/issue ads)
  // Meta reports spend in the advertiser's own currency (x.currency), not in dollars.
  const rawSpend = rangeFrom(x.spend);
  const toDollars = rawSpend && toUsd(1, x.currency);
  const apiSpend = toDollars ? scale(rawSpend, toDollars) : null;
  if (rawSpend && !toDollars) basis.push(`Meta discloses spend in ${x.currency || 'an unnamed currency'}, which Adlumi can't convert, so it isn't used.`);
  const apiImpr = rangeFrom(x.impressions);
  if (apiSpend || apiImpr) {
    impressions = apiImpr;
    spend = apiSpend;
    method = 'Meta disclosed ranges';
    confidenceScore = 0.9;
    basis.push(`Meta discloses ${apiSpend ? 'spend' : ''}${apiSpend && apiImpr ? ' and ' : ''}${apiImpr ? 'impressions' : ''} ranges for this ad.`);
  } else if (ad.platform === 'x' && Number.isFinite(eng.views) && eng.views > 0) {
    // 2. X shows impression counts as "views"
    impressions = div(fixed(eng.views), rng(...bench.viewRate));
    method = 'X view count';
    confidenceScore = 0.7;
    basis.push(`X shows ${eng.views.toLocaleString()} views, which are counted impressions.`);
  } else if (Number.isFinite(parseCount(x.euReach)) && parseCount(x.euReach) > 0) {
    // 3. EU transparency reach × typical frequency
    const reach = parseCount(x.euReach);
    impressions = mul(fixed(reach), rng(1.3, 2.5));
    method = 'EU reach × frequency';
    confidenceScore = 0.65;
    basis.push(`Meta reports ${reach.toLocaleString()} people reached in the EU; assumed frequency 1.3–2.5.`);
  } else if (Number.isFinite(eng.views) && eng.views > 0 && bench.viewRate) {
    // 4. Video views ÷ view rate
    impressions = div(fixed(eng.views), rng(...bench.viewRate));
    method = 'Video views ÷ view rate';
    confidenceScore = 0.45;
    basis.push(`${eng.views.toLocaleString()} video views; ${Math.round(bench.viewRate[0] * 100)}–${Math.round(bench.viewRate[1] * 100)}% of impressions usually count as a view.`);
  } else if (eng.hasData && eng.total > 0 && bench.er) {
    // 5. Engagement ÷ engagement rate
    impressions = div(fixed(eng.total), rng(...bench.er));
    method = 'Engagement ÷ engagement rate';
    confidenceScore = 0.3;
    basis.push(`${eng.total.toLocaleString()} visible engagements; ads typically get ${(bench.er[0] * 100).toFixed(2)}–${(bench.er[1] * 100).toFixed(1)}% engagement per impression.`);
  } else if (cpm && (ad.startedRunning || days > 1)) {
    // 6. Longevity prior: an ad kept alive this long is usually funded at a sustained daily budget
    const k = aovMultiplier(country); // budgets are smaller where ads and incomes are
    const variants = Math.min(Number(x.adsUsingCreative) || 1, 20);
    spend = scale(rng(15 * k, 250 * k), days * Math.sqrt(variants));
    method = 'Longevity prior';
    confidenceScore = 0.12;
    basis.push(`No reach or engagement signal, so this is only a guess: it assumes a budget of ${money(15 * k)}–${money(250 * k)} a day (${country} market) over ${days} days${variants > 1 ? ` across ~${variants} variations` : ''}.`);
  }

  const actualCpm = apiSpend && apiImpr;
  if (actualCpm) {
    cpm = scale(div(spend, impressions), 1000); // the advertiser's actual CPM
    basis.push(`Actual CPM from Meta's figures: ~${money(cpm.mid)}.`);
  }
  if (impressions && !spend && cpm) spend = scale(mul(impressions, cpm), 1 / 1000);
  if (spend && !impressions && cpm) impressions = scale(div(spend, cpm), 1000);

  if (cpmOwn && !actualCpm) basis.push(`CPM ${money(cpmOwn)}: your own number from Settings.`);
  else if (cpm && !actualCpm) {
    basis.push(`CPM ${money(cpm.lo)}–${money(cpm.hi)} (${ad.platform} benchmark × ${country} market ×${geo} × ${industry.label}).`);
  }

  const clicks = impressions ? mul(impressions, ctr) : null;
  let cpc = cpm ? scale(div(cpm, ctr), 1 / 1000) : null;
  if (ad.platform === 'google') {
    cpc = scale(rng(...bench.cpc), geo * industry.cpm);
    method = method === 'none' ? 'Benchmark only' : method;
    confidenceScore = Math.max(confidenceScore, 0.15);
    basis.push('Google does not disclose reach for search ads; CPC/CPA come from keyword benchmarks only.');
  }
  let conversions = clicks ? mul(clicks, cvr) : null;
  let cpa = cpc ? div(cpc, cvr) : null;
  let revenue = conversions && aov ? mul(conversions, aov) : null;
  // ROAS = CTR × CVR × AOV ÷ CPC-per-click cost; computed directly so the shared
  // impressions uncertainty cancels instead of being counted twice.
  let roas = cpa && aov ? div(aov, cpa) : null;
  if (!aov) basis.push(`${industry.label} usually converts to a ${industry.goal}; revenue per ${industry.goal} isn't public, so revenue/ROAS are omitted.`);
  if (cvrOwn) basis.push(`Conversion rate ${+(cvrOwn * 100).toFixed(2)}%: your own number from Settings.`);
  else basis.push(`Conversion rate ${(cvr.lo * 100).toFixed(1)}–${(cvr.hi * 100).toFixed(1)}% to ${industry.goal} (${industry.label} benchmark).`);

  // Survival bias works in our favour: unprofitable ads are rarely left running for weeks.
  if (days >= 30 && ad.active !== false && !isStale(ad, now)) {
    basis.push(`Still running after ${days} days, so it probably at least breaks even.`);
    confidenceScore = Math.min(1, confidenceScore + 0.05);
    if (roas && roas.lo < 1 && !cvrOwn) {
      // Condition on survival: an ad losing money for a month would have been switched off. The
      // lift is applied to the conversion rate and everything derived from it, so the table still
      // adds up (revenue ÷ spend = ROAS, spend ÷ conversions = cost per conversion).
      const adjusted = rng(1, Math.max(roas.hi, 1.5));
      const lift = adjusted.mid / roas.mid;
      cvr = scale(cvr, lift);
      conversions = conversions && scale(conversions, lift);
      cpa = scale(cpa, 1 / lift);
      revenue = revenue && scale(revenue, lift);
      roas = { ...adjusted, survivalAdjusted: true };
      basis.push(`Because it survived this long, conversion rate and ROAS were raised ×${lift.toFixed(2)} from the benchmark.`);
    }
  }

  if (!ad.startedRunning && method !== 'Longevity prior' && method !== 'none') {
    basis.push('Start date unknown, so this is spend to date with no daily rate. Find the ad in the Meta Ad Library to get its start date.');
  }
  const confidence = confidenceScore >= 0.8 ? 'High' : confidenceScore >= 0.55 ? 'Medium' : confidenceScore >= 0.25 ? 'Low' : 'Very low';
  return {
    industry, country, days, method, confidence, confidenceScore, basis,
    goal: industry.goal,
    impressions, spend,
    // Cumulative signals (reach, engagement, views) can't be split per day without a start date.
    dailySpend: spend && (ad.startedRunning || method === 'Longevity prior') ? scale(spend, 1 / days) : null,
    cpm, ctr, clicks, cpc, cvr, conversions, cpa, aov, revenue, roas,
  };
}

/** True when a breakdown holds fractions of 1 (Meta's political-ad percentages) instead of people reached. */
export const isShares = (o) => {
  const v = Object.values(o || {});
  return v.length > 0 && v.reduce((a, b) => a + b, 0) <= 1.05;
};

/**
 * Kaplan–Meier survival: share of ads lasting at least each of `at` days. Running ads are
 * "censored" (they count while observed, never as having stopped). [] when no ad has ended.
 */
export function survivalCurve(items, at) {
  if (!items.some((i) => i.ended)) return [];
  const longest = Math.max(...items.map((i) => i.days));
  const ends = [...new Set(items.filter((i) => i.ended).map((i) => i.days))].sort((a, b) => a - b);
  return at.filter((d) => d <= longest).map((day) => ({
    day,
    share: ends.filter((t) => t < day).reduce((s, t) => {
      const atRisk = items.filter((i) => i.days >= t).length;
      return s * (1 - items.filter((i) => i.ended && i.days === t).length / atRisk);
    }, 1),
  }));
}

// ------------------------------------------------------------------ winning-ad score
/** 0–100 composite of the public signals that correlate with a profitable ad. */
export function winningScore(ad, now = Date.now()) {
  const x = ad.extra || {};
  const eng = engagementStats(ad, now);
  const days = runningDays(ad, now);
  const factors = [];
  const add = (label, weight, value, detail) => factors.push({ label, weight, value: Math.max(0, Math.min(1, value)), detail });

  add('Longevity', ad.startedRunning ? 35 : 20, Math.log1p(days) / Math.log1p(90),
    ad.startedRunning ? `${days} day${days > 1 ? 's' : ''} ${ad.active === false ? 'in total' : 'running'}` : `seen over ${days} day${days > 1 ? 's' : ''}`);
  if (typeof ad.active === 'boolean') add('Still active', 10, ad.active ? 1 : 0.15, ad.active ? 'active now' : 'stopped');
  if (x.adsUsingCreative || x.multipleVersions) {
    const n = Number(x.adsUsingCreative) || 2;
    add('Scaling (variations)', 15, Math.log2(1 + n) / Math.log2(21), `${n} ads use this creative`);
  }
  if (eng.hasData) {
    const perDay = eng.velocity ?? eng.perDay;
    add('Engagement', 20, Math.log10(1 + perDay) / Math.log10(501), `${Math.round(perDay).toLocaleString()} engagements/day`);
  }
  if (Number.isFinite(parseCount(x.euReach))) add('Reach', 10, Math.log10(1 + parseCount(x.euReach)) / 6, `${parseCount(x.euReach).toLocaleString()} EU reach`);
  if (x.publisherPlatforms?.length) add('Placements', 5, x.publisherPlatforms.length / 4, x.publisherPlatforms.join(', ').toLowerCase());
  // Ads saved from the Ad Library were looked up, not shown to the user, so frequency says nothing about them.
  if (ad.platform !== 'adlibrary') add('Frequency (you)', 10, ((ad.seenCount || 1) - 1) / 9, `you saw it ${ad.seenCount || 1}×`);

  const totalWeight = factors.reduce((s, f) => s + f.weight, 0);
  const score = Math.round((100 * factors.reduce((s, f) => s + f.weight * f.value, 0)) / totalWeight);
  return { score, factors };
}

// ------------------------------------------------------------------ messaging analysis
export const ANGLES = [
  ['Discount / price', /\b\d{1,2}\s?% off|\bsave \$?\d|\bsale\b|\bdiscount|\bdeal\b|\bcoupon|\bpromo code|\bhalf price|[$€£]\d/i, 'خصم|خصومات|تخفيض|تخفيضات|عرض|عروض|اوفر|كوبون|كود خصم|وفر'],
  ['Urgency / scarcity', /\btoday only|\blimited|\bends (tonight|soon|today)|\blast chance|\bhurry|\bwhile supplies|\bselling (out|fast)|\bsold out|\bonly \d+ left|\bdon'?t miss/i, 'اليوم فقط|لفتره محدوده|الكميه محدوده|كميه محدوده|كميات محدوده|اخر فرصه|الحق|سارع|قبل نفاد الكميه|ينتهي'],
  ['Social proof', /\b\d[\d,.]*\+?\s?(k\s)?(customers|reviews|people|users|members|sold|5-star)|\bbest[- ]?seller|\bviral\b|\beveryone is|\btrusted by|★|⭐/i, 'الاكثر مبيعا|عميل|عملاء|عملائنا|تقييم|اراء العملاء'],
  ['Authority / expert', /\bdoctor|\bdermatologist|\bclinically|\bscientif|\bexpert|\bas seen (on|in)|\bawarded|\bcertified|\bpatented|\bresearch/i, 'طبيب|اطباء|دكتور|خبير|خبراء|معتمد|علميا'],
  ['Guarantee / risk reversal', /\bguarantee|\bmoney[- ]back|\brisk[- ]free|\bfree returns|\bno questions asked|\bcancel anytime/i, 'ضمان|استرجاع|استرداد|بدون مخاطره'],
  ['Problem / pain', /\btired of|\bstruggl|\bstop (wasting|suffering)|\bsick of|\bfrustrat|\bpain\b|\bproblem|\bworried|\bembarrass/i, 'تعبت من|زهقت من|بتعاني|تعاني|تعانين|مشكله|مشاكل|الم'],
  ['Transformation / results', /\bin (just )?\d+ (days|weeks|minutes)|\bresults|\bbefore (and|&) after|\btransform|\bfinally\b|\bimagine|\bwithout (dieting|the gym)/i, 'نتيجه|نتائج|قبل وبعد|من اول استخدام|اخيرا'],
  ['Curiosity / question', /[?؟]|\bsecret|\bwhy (most|you)|\bhere'?s (how|why|what)|\bthe truth|\bnobody tells|\bthis one/i, 'سر|ليه|لماذا|هل|تعرف|اكتشف'],
  ['Free offer / lead magnet', /\bfree (guide|trial|ebook|webinar|consultation|quote|sample|gift|class)|\btry (it )?(for )?free|\bdownload (the|our|your) free/i, 'مجانا|مجاني|مجانيه|هديه'],
  ['Free shipping', /\bfree (shipping|delivery)/i, 'شحن مجاني|توصيل مجاني|الشحن مجاني|التوصيل مجاني'],
  ['New / launch', /\bnew\b|\bintroducing|\bjust (launched|dropped)|\bbrand[- ]new|\bfirst ever/i, 'جديد|الجديد|جديده|لاول مره|وصل حديثا'],
  ['UGC / testimonial', /\bI (tried|was|used|love|bought|can'?t)|\bmy (skin|hair|life|husband|wife|kids|dog)|^["“]|\bhonest review|\bchanged my/i, 'جربت|تجربتي|استخدمته|اشتريته'],
  ['Gift / seasonal', /\bgift|\bholiday|\bchristmas|\bblack friday|\bcyber monday|\bmother'?s day|\bfather'?s day|\bvalentine|\bback to school|\bsummer/i, 'رمضان|عيد|عيد الام|الجمعه البيضاء|بلاك فرايدي|الصيف|المدارس'],
].map(([name, re, ar]) => [name, re, arRe(ar, 'u')]);

export function anglesOf(ad) {
  const t = `${ad.headline || ''} ${ad.text || ''}`;
  const folded = foldArabic(t);
  return ANGLES.filter(([, re, ar]) => re.test(t) || ar.test(folded)).map(([name]) => name);
}

export function offersOf(ad) {
  const t = `${ad.headline || ''} ${ad.text || ''} ${(ad.extra?.landing?.offers || []).join(' ')}`;
  const out = [];
  for (const m of toAsciiDigits(t).matchAll(/\b(\d{1,2})\s?% off|(?:خصم|تخفيض)\s*(\d{1,2})\s*[%٪]|(\d{1,2})\s*[%٪]\s*(?:خصم|تخفيض)/gi)) out.push(`${m[1] || m[2] || m[3]}% off`);
  if (/شحن مجاني|توصيل مجاني/.test(t)) out.push('Free shipping');
  if (/\bfree (shipping|delivery)/i.test(t)) out.push('Free shipping');
  if (/\bbuy (one|1),? get (one|1)|\bBOGO\b/i.test(t)) out.push('BOGO');
  if (/\bfree trial/i.test(t)) out.push('Free trial');
  if (/\bmoney[- ]back|\bguarantee/i.test(t)) out.push('Guarantee');
  if (/\bfree gift/i.test(t)) out.push('Free gift');
  for (const m of t.matchAll(/\b(\d+)[- ]day (trial|guarantee|returns?)/gi)) out.push(`${m[1]}-day ${m[2].toLowerCase()}`);
  return [...new Set(out)];
}

/** Prices mentioned in the ad copy, in USD. */
export function pricePoints(ad, settings = {}) {
  const t = toAsciiDigits(`${ad.headline || ''} ${ad.text || ''}`);
  return pricesInUsd(t.match(PRICE_RE) || [], currencyForCountry(countryOf(ad, settings)));
}

export const hookOf = (ad) => (ad.text || ad.headline || '').split(/(?<=[.!?؟])\s|\n/)[0].slice(0, 160).trim();

const STOP = new Set('a an the and or but of to in on for with at by from is are was be it this that your you our we us my me i they them their its as so if not no do does can will just get got more most all any out up now new one off than then there here what when how why who which'.split(' '));

/** Frequent 2–3 word phrases, with "lift" = how much more common they are in winning ads. */
export function phraseStats(ads, isWinner, { min = 2, limit = 30 } = {}) {
  const counts = new Map();
  let winners = 0;
  for (const ad of ads) {
    const win = isWinner(ad);
    if (win) winners++;
    const words = `${ad.headline || ''} ${ad.text || ''}`.toLowerCase().replace(/https?:\/\/\S+/g, ' ').match(/[\p{L}\p{N}%$'’]+/gu) || [];
    const seen = new Set();
    for (let n = 2; n <= 3; n++) {
      for (let i = 0; i + n <= words.length; i++) {
        const gram = words.slice(i, i + n);
        if (STOP.has(gram[0]) || STOP.has(gram[n - 1])) continue;
        seen.add(gram.join(' '));
      }
    }
    for (const g of seen) {
      const c = counts.get(g) || { phrase: g, ads: 0, winners: 0 };
      c.ads++;
      if (win) c.winners++;
      counts.set(g, c);
    }
  }
  const winRate = winners / Math.max(1, ads.length);
  return [...counts.values()]
    .filter((c) => c.ads >= min)
    .map((c) => ({ ...c, lift: winRate ? c.winners / c.ads / winRate : 0 }))
    .sort((a, b) => b.ads * (1 + b.lift) - a.ads * (1 + a.lift))
    .slice(0, limit);
}
