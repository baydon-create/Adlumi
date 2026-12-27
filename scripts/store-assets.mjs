// Usage: node scripts/store-assets.mjs   (needs Node and Playwright with Chromium)
// Renders the Chrome Web Store screenshots (1280x800) and promo tiles (440x280, 1400x560)
// into store/assets/, from the public store build (no Muhra HQ) of the real extension driven with fictional demo data
// (scripts/promo-video/seed.js). Advertisers and numbers are made up.
import { chromium } from 'playwright';
import fs from 'fs';
import os from 'os';
import path from 'path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const OUT = `${ROOT}/store/assets`;
const b64 = (file) => fs.readFileSync(file).toString('base64');
const FONT = `data:font/woff2;base64,${b64(`${ROOT}/fonts/outfit-latin-wght-normal.woff2`)}`;

// Same changes as scripts/package.sh, so the images show what store users get.
const PUB = fs.mkdtempSync(path.join(os.tmpdir(), 'adlumi-public-'));
for (const p of ['manifest.json', 'icons', 'fonts', 'popup', 'dashboard', 'src']) fs.cpSync(`${ROOT}/${p}`, `${PUB}/${p}`, { recursive: true });
fs.rmSync(`${PUB}/src/lib/hq.js`);
fs.writeFileSync(`${PUB}/src/lib/build.js`, 'export const TEAM_BUILD = false;\n');

const ctx = await chromium.launchPersistentContext('', {
  headless: true, channel: 'chromium', viewport: { width: 1440, height: 777 }, deviceScaleFactor: 1.5, colorScheme: 'light',
  args: [`--disable-extensions-except=${PUB}`, `--load-extension=${PUB}`, '--force-color-profile=srgb', '--hide-scrollbars'],
});
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const extId = sw.url().split('/')[2];
await new Promise((r) => setTimeout(r, 800));
for (const p of ctx.pages()) if (p.url().includes('welcome')) await p.close();

const raw = {}; // name -> base64 PNG of the app at 1440x777 CSS px
const grab = async (page, name) => { raw[name] = (await page.screenshot({ type: 'png' })).toString('base64'); };

// ---------------------------------------------------------------- 1. dashboard captures
const dash = await ctx.newPage();
await dash.goto(`chrome-extension://${extId}/dashboard/dashboard.html`);
await dash.evaluate(eval(fs.readFileSync(`${ROOT}/scripts/promo-video/seed.js`, 'utf8')), 0);
await dash.evaluate(() => localStorage.setItem('welcomeDismissed', '1'));
const useMarket = async (country) => { // a chosen market, so the images don't depend on this machine's time zone
  await dash.evaluate(async (marketCountry) => (await import('../src/lib/settings.js')).saveSettings({ marketCountry, marketChosen: true }), country);
  await dash.reload();
  await dash.waitForTimeout(900);
  await dash.evaluate(() => document.querySelector('#welcome')?.setAttribute('hidden', ''));
};
await useMarket('US');
await grab(dash, 'library');

await useMarket('EG'); // the estimates image shows local currency

await dash.locator('.card').first().click();
await dash.waitForTimeout(600);
await dash.evaluate(() => {
  const d = document.querySelector('#drawer');
  const sec = d.querySelector('h3.sec');
  d.scrollTop = sec.offsetTop - 84;
});
await dash.waitForTimeout(200);
await grab(dash, 'estimates');
await dash.evaluate(() => document.querySelector('#drawer .close').click());
await useMarket('US');

await dash.click('.nav button[data-view="insights"]');
await dash.waitForTimeout(700);
await grab(dash, 'market');
await dash.locator('table.data tr.link').first().click();
await dash.waitForTimeout(600);
await dash.evaluate(() => { document.querySelector('#drawer').scrollTop = 0; });
await dash.waitForTimeout(150);
await grab(dash, 'competitor');

// ---------------------------------------------------------------- 2. Meta Ad Library page (illustrative)
const cards = [['Lumora Skin', 214, 9, 'Tired of dull skin? Our Vitamin C serum gives visible glow in 7 days.', 275],
  ['Solenne Beauty', 95, 4, 'Why do dermatologists recommend this night cream?', 330],
  ['Velora Labs', 12, 1, 'New: the barrier cream your sensitive skin has been waiting for.', 160]];
const art = (h) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="260"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},70%,88%)"/><stop offset="1" stop-color="hsl(${(h + 40) % 360},65%,72%)"/></linearGradient></defs><rect width="400" height="260" fill="url(#g)"/><rect x="170" y="55" width="60" height="160" rx="14" fill="#fff" opacity=".85"/><rect x="181" y="34" width="38" height="30" rx="6" fill="hsl(${h},45%,35%)"/></svg>`)}`;
await ctx.route('https://www.facebook.com/ads/library/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta charset="utf-8"><style>
  body{margin:0;background:#f0f2f5;font:14px system-ui,sans-serif;color:#1c1e21}.bar{background:#fff;padding:16px 32px;font-weight:700;font-size:18px;border-bottom:1px solid #ddd}
  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;padding:24px 32px}.card{background:#fff;border-radius:10px;padding:14px;border:1px solid #dadde1}
  .meta{color:#65676b;font-size:13px;line-height:1.65}.card img{width:100%;border-radius:8px;margin-top:8px;display:block}.cta{margin-top:8px;background:#e4e6eb;border-radius:6px;padding:8px;text-align:center;font-weight:600;color:#1c1e21}
  a{color:#1c1e21;text-decoration:none}</style></head><body><div class="bar">Ad Library · results for "serum"</div><div class="grid">${cards.map(([name, days, v, text, hue], i) => {
    const d = new Date(Date.now() - days * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `<div class="card"><div class="meta"><span>Active</span><br><span>Library ID: 99887766554${4 + i}10</span><br><span>Started running on ${d}</span>${v > 1 ? `<br><span>${v} ads use this creative and text</span>` : ''}</div>
      <a href="https://www.facebook.com/x${i}" style="font-weight:700;display:block;margin-top:8px">${name}</a><div class="meta">Sponsored</div><div style="white-space:pre-wrap;margin-top:4px">${text}</div>
      <img src="${art(hue)}"><a href="https://l.facebook.com/l.php?u=${encodeURIComponent('https://example.com/p' + i)}"><div class="cta">Shop now</div></a></div>`;
  }).join('')}</div></body></html>` }));
const lib = await ctx.newPage();
await lib.goto('https://www.facebook.com/ads/library/?q=serum');
await lib.waitForSelector('.adspy-lib-bar');
await lib.waitForTimeout(700);
await lib.locator('.adspy-lib-bar button').first().click();
await lib.waitForTimeout(500);
await lib.addStyleTag({ content: '#adspy-save-all{bottom:70px !important;right:36px !important}' }); // keep it inside the framed crop
await grab(lib, 'adlibrary');

// ---------------------------------------------------------------- 3. compose in the brand frame
const css = `
  @font-face{font-family:Outfit;font-weight:100 900;src:url(${FONT}) format('woff2')}
  *{box-sizing:border-box}html,body{margin:0}
  body{font-family:Outfit,system-ui,sans-serif;color:#fff;-webkit-font-smoothing:antialiased}
  .bg{position:relative;overflow:hidden;background:#0a0e1a;
    background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);
    background-size:48px 48px}
  .accent{color:#4d9bff}
  .tag{display:inline-flex;align-items:center;gap:10px;border:1px solid #24304d;background:rgba(19,26,44,.8);border-radius:999px;color:#dfe5f2;font-weight:500}
  .tag i{width:9px;height:9px;border-radius:50%;background:#4d9bff;box-shadow:0 0 0 4px rgba(77,155,255,.18)}
  .win{position:absolute;background:#fff;border-radius:14px 14px 0 0;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.06)}
  .win .chrome{height:34px;background:#f5f6f9;border-bottom:1px solid #e6e8ef;display:flex;align-items:center;gap:7px;padding:0 14px}
  .win .chrome b{width:10px;height:10px;border-radius:50%;background:#d6d9e1}
  .win img{display:block;width:100%}
  .wm{font-weight:700;letter-spacing:-.03em;line-height:1}
`;
const shot = (title, sub, key) => `<div class="bg" style="width:1280px;height:800px">
  <div style="position:absolute;left:64px;top:46px;right:64px">
    <div style="font-size:40px;font-weight:700;letter-spacing:-.025em;line-height:1.12">${title}</div>
    <div style="font-size:19px;color:#aeb6c8;margin-top:10px">${sub}</div>
  </div>
  <div class="win" style="left:64px;top:172px;width:1152px">
    <div class="chrome"><b></b><b></b><b></b></div><img src="data:image/png;base64,${raw[key]}">
  </div></div>`;

const SHOTS = [
  ['screenshot-1-library', 'Every competitor ad you scroll past, <span class="accent">saved and ranked.</span>', 'Facebook, Instagram, YouTube, LinkedIn, Reddit, X and Google Search, sorted by winning score.', 'library'],
  ['screenshot-2-adlibrary', 'See how long every Meta ad <span class="accent">has been running.</span>', 'Long-running ads are usually the profitable ones. Save them from the Ad Library in one click.', 'adlibrary'],
  ['screenshot-3-estimates', 'Estimated spend and ROAS, <span class="accent">in your own currency.</span>', 'Modelled ranges from public signals and benchmarks, with every assumption shown.', 'estimates'],
  ['screenshot-4-market', 'Who owns your market, <span class="accent">and which angles win.</span>', 'Share of voice, winning ads, offers, formats and hooks for any keyword or niche.', 'market'],
  ['screenshot-5-competitor', 'A full breakdown of <span class="accent">any competitor.</span>', 'Launch cadence, platforms, angles, offers, landing pages and their best ads.', 'competitor'],
];

const comp = await ctx.newPage();
for (const [file, title, sub, key] of SHOTS) {
  await comp.setViewportSize({ width: 1280, height: 800 });
  await comp.setContent(`<!doctype html><html><head><style>${css}</style></head><body>${shot(title, sub, key)}</body></html>`);
  await comp.evaluate(() => document.fonts.ready);
  await comp.screenshot({ path: `${OUT}/${file}.png`, clip: { x: 0, y: 0, width: 1280, height: 800 }, scale: 'css' });
  console.log('wrote', file);
}

// promo tiles
const small = `<div class="bg" style="width:440px;height:280px;padding:34px 34px 0">
  <div class="wm" style="font-size:44px">Adlumi<span class="accent">.</span></div>
  <div style="font-size:23px;font-weight:600;line-height:1.22;letter-spacing:-.015em;margin-top:22px">See which competitor ads<br>are <span class="accent">actually winning.</span></div>
  <div class="tag" style="margin-top:20px;font-size:13px;padding:7px 14px"><i></i>Days running · Winning score · Insights</div></div>`;
const marquee = `<div class="bg" style="width:1400px;height:560px">
  <div style="position:absolute;left:80px;top:96px;width:560px">
    <div class="wm" style="font-size:48px">Adlumi<span class="accent">.</span></div>
    <div style="font-size:50px;font-weight:700;line-height:1.08;letter-spacing:-.03em;margin-top:34px">See which competitor ads<br>are <span class="accent">actually winning.</span></div>
    <div class="tag" style="margin-top:30px;font-size:17px;padding:10px 18px"><i></i>Days running · Spend estimates · Market insights</div>
  </div>
  <div class="win" style="left:720px;top:72px;width:900px;border-radius:14px">
    <div class="chrome"><b></b><b></b><b></b></div><img src="data:image/png;base64,${raw.library}">
  </div></div>`;
for (const [file, w, h, body] of [['promo-small-440x280', 440, 280, small], ['promo-marquee-1400x560', 1400, 560, marquee]]) {
  await comp.setViewportSize({ width: w, height: h });
  await comp.setContent(`<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`);
  await comp.evaluate(() => document.fonts.ready);
  await comp.screenshot({ path: `${OUT}/${file}.png`, clip: { x: 0, y: 0, width: w, height: h }, scale: 'css' });
  console.log('wrote', file);
}
await ctx.close();
fs.rmSync(PUB, { recursive: true, force: true });
