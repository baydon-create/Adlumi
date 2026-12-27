// Landing-page intelligence: fetches an ad's destination and fingerprints the store
// platform, tracking pixels, apps and price points. Host access is requested per
// origin at click time (optional_host_permissions), so nothing is fetched silently.

const SIGNATURES = {
  platform: [
    ['Shopify', /cdn\.shopify\.com|Shopify\.theme|myshopify\.com/i],
    ['WooCommerce', /woocommerce|wc-ajax/i],
    ['BigCommerce', /bigcommerce\.com|stencil-utils/i],
    ['Magento', /Magento_|mage\/cookies/i],
    ['Wix', /static\.wixstatic\.com|_wixCIDX/i],
    ['Squarespace', /static1\.squarespace\.com/i],
    ['Webflow', /data-wf-page|webflow\.js/i],
    ['ClickFunnels', /clickfunnels/i],
    ['GoHighLevel', /leadconnectorhq|msgsndr\.com/i],
    ['Kajabi', /kajabi-cdn|kajabi\.com/i],
    ['Framer', /framerusercontent\.com/i],
    ['WordPress', /wp-content|wp-includes/i],
    ['Next.js', /__NEXT_DATA__|\/_next\/static/],
  ],
  tracking: [
    ['Meta Pixel', /connect\.facebook\.net\/[^"']*fbevents\.js|fbq\(\s*['"]init/i],
    ['Google Analytics 4', /gtag\/js\?id=G-|['"]G-[A-Z0-9]{6,}['"]/],
    ['Google Ads', /['"]AW-\d{6,}|googleadservices\.com\/pagead\/conversion/],
    ['Google Tag Manager', /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{4,}/],
    ['TikTok Pixel', /analytics\.tiktok\.com|ttq\.load/i],
    ['Snap Pixel', /sc-static\.net\/scevent|snaptr\(/i],
    ['Pinterest Tag', /s\.pinimg\.com\/ct|pintrk\(/i],
    ['LinkedIn Insight', /snap\.licdn\.com|_linkedin_partner_id/i],
    ['X Pixel', /static\.ads-twitter\.com|twq\(/i],
    ['Reddit Pixel', /redditstatic\.com\/ads|rdt\(/i],
    ['Klaviyo', /klaviyo/i],
    ['Hotjar', /static\.hotjar\.com/i],
    ['Microsoft Clarity', /clarity\.ms/i],
    ['Triple Whale', /triplewhale|triplepixel/i],
  ],
  apps: [
    ['Judge.me reviews', /judge\.me/i],
    ['Loox reviews', /loox\.io/i],
    ['Yotpo', /yotpo/i],
    ['Okendo', /okendo/i],
    ['Stamped', /stamped\.io/i],
    ['Recharge subscriptions', /rechargepayments|rechargecdn/i],
    ['Klarna', /klarna/i],
    ['Afterpay', /afterpay/i],
    ['Shop Pay', /shop-pay|shopify-payment/i],
    ['Gorgias chat', /gorgias/i],
    ['Intercom', /widget\.intercom\.io/i],
    ['Tidio chat', /tidio/i],
    ['Zendesk', /zdassets\.com/i],
    ['Privy popups', /privy\.com/i],
    ['Justuno', /justuno/i],
  ],
};

import { CURRENCIES, PRICE_RE, currencyOf, parsePrice, toAsciiDigits } from '../src/lib/currency.js';

const match = (html, list) => list.filter(([, re]) => re.test(html)).map(([name]) => name);

/** The price and currency a product page publishes for search engines and ad catalogs (more reliable than page text). */
function structuredPrice(doc, meta) {
  const found = (amount, currency) => {
    const code = String(currency || '').trim().toUpperCase();
    if (!CURRENCIES.includes(code)) return null;
    const raw = String(amount ?? '').trim();
    const n = /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : parsePrice(raw, code);
    return { currency: code, amount: n > 0 ? n : null };
  };
  let onlyCurrency = null;
  const visit = (node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 8) return null;
    if (node.priceCurrency) {
      const p = found(node.price ?? node.lowPrice, node.priceCurrency);
      if (p?.amount) return p;
      onlyCurrency ||= p;
    }
    for (const v of Object.values(node)) {
      const p = visit(v, depth + 1);
      if (p) return p;
    }
    return null;
  };
  const m = found(meta('product:price:amount') || meta('og:price:amount'), meta('product:price:currency') || meta('og:price:currency'));
  if (m?.amount) return m;
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const p = visit(JSON.parse(s.textContent));
      if (p) return p;
    } catch {
      // malformed JSON-LD is common
    }
  }
  return m || onlyCurrency;
}

/** Must be called from a user gesture (it may show a permission prompt). */
export async function analyzeLanding(url) {
  // Requested origins must each fit inside a manifest optional_host_permissions entry
  // ("https://*/*" / "http://*/*"), so the schemes are listed separately; a "*://"
  // pattern is rejected. "*.example.com" also matches the bare domain (www/shop redirects).
  const host = new URL(url).hostname.replace(/^www\./, '');
  const sub = /^[\d.]+$|^\[/.test(host) ? host : `*.${host}`; // IP addresses can't take a wildcard
  const granted = await chrome.permissions.request({ origins: [`https://${sub}/*`, `http://${sub}/*`] });
  if (!granted) throw new Error('Permission to read this site was not granted.');

  let res;
  try {
    res = await fetch(url, { credentials: 'omit', redirect: 'follow' });
  } catch {
    throw new Error(`Couldn't load ${host}. The page may redirect to a different domain, block automated requests, or be offline. Open the landing page in a tab to check where it goes.`);
  }
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const meta = (n) => doc.querySelector(`meta[property="${n}"], meta[name="${n}"]`)?.getAttribute('content') || '';
  // textContent glues adjacent blocks together ("free shippingBundle") and includes
  // script source, so collect visible text nodes and join them with spaces instead.
  const walker = doc.createTreeWalker(doc.body || doc.documentElement, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest('script, style, noscript, template') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const parts = [];
  while (walker.nextNode()) parts.push(walker.currentNode.nodeValue);
  const bodyText = parts.join(' ').replace(/\s+/g, ' ');
  const digits = toAsciiDigits(bodyText);
  const prices = [...new Set((digits.match(PRICE_RE) || []).map((p) => p.trim()))].filter((p) => parsePrice(p)).slice(0, 12);
  const structured = structuredPrice(doc, meta);
  // The store's currency (declared, else the dominant one on the page): labels bare-number prices and settles "$".
  const declared = structured?.currency || html.match(/Shopify\.currency\s*=\s*\{\s*"active"\s*:\s*"([A-Z]{3})"/)?.[1] || null;
  const curCounts = prices.map((p) => currencyOf(p)).filter(Boolean).reduce((m, c) => m.set(c, (m.get(c) || 0) + 1), new Map());
  const currency = declared || [...curCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  const result = {
    v: 2, // price parsing version, see estimate()
    finalUrl: res.url,
    status: res.status,
    title: doc.title.trim(),
    description: meta('description') || meta('og:description'),
    ogImage: meta('og:image'),
    platform: match(html, SIGNATURES.platform),
    tracking: match(html, SIGNATURES.tracking),
    apps: match(html, SIGNATURES.apps),
    prices,
    currency,
    productPrice: structured?.amount ? structured : undefined,
    offers: [...new Set(digits.match(/\b\d{1,2}\s?% off\b|\bfree shipping\b|\bbuy \d+,? get \d+\b|\bBOGO\b|(?:خصم|تخفيض)\s*\d{1,2}\s*[%٪]|\d{1,2}\s*[%٪]\s*(?:خصم|تخفيض)|شحن مجاني|توصيل مجاني/gi) || [])].slice(0, 6),
    analyzedAt: Date.now(),
  };

  // Shopify stores expose a public product feed: product count and price range.
  if (result.platform.includes('Shopify')) {
    try {
      const feed = await (await fetch(`${new URL(res.url).origin}/products.json?limit=250`, { credentials: 'omit' })).json();
      const products = feed.products || [];
      const variantPrices = products.flatMap((p) => p.variants.map((v) => Number(v.price))).filter((n) => n > 0);
      result.shopify = {
        products: products.length,
        currency,
        minPrice: variantPrices.length ? Math.min(...variantPrices) : null,
        maxPrice: variantPrices.length ? Math.max(...variantPrices) : null,
        newest: products
          .slice()
          .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
          .slice(0, 5)
          .map((p) => ({ title: p.title, url: `${new URL(res.url).origin}/products/${p.handle}`, published: p.published_at })),
      };
    } catch {
      // products.json can be disabled by the store
    }
  }
  return result;
}
