// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/lib/estimates.js';
import * as M from '../src/lib/currency.js';
import { mergeAd } from '../src/lib/db.js';

const NOW = Date.parse('2026-12-27T12:00:00Z');
const daysAgo = (n) => new Date(NOW - n * E.DAY).toISOString().slice(0, 10);
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a / b - 1) < tol, `${a} vs ${b}`);
const prices = (s, hint) => (M.toAsciiDigits(s).match(M.PRICE_RE) || []).map((p) => [M.parsePrice(p, M.currencyOf(p, hint)), M.currencyOf(p, hint)]);

test('prices are read in full, in the right currency', () => {
  for (const [s, amount, cur, hint] of [
    ['EGP 1250', 1250, 'EGP'], ['1250 جنيه', 1250, 'EGP'], ['١٬٢٥٠ جنيه', 1250, 'EGP'], ['ج.م 50', 50, 'EGP'], ['1,250.50 ج.م', 1250.5, 'EGP'],
    ['L.E 99', 99, 'EGP'], ['LE 350', 350, 'EGP'], ['350LE', 350, 'EGP'], ['350 ج', 350, 'EGP'], ['£ 500', 500, 'EGP', 'EGP'], ['£50', 50, 'GBP'],
    ['$1299', 1299, 'USD'], ['$1,299.00', 1299, 'USD'], ['$20', 20, 'CAD', 'CAD'], ['US$20', 20, 'USD', 'CAD'], ['1.299,00 €', 1299, 'EUR'], ['1 299 €', 1299, 'EUR'],
    ['ر.س 99', 99, 'SAR'], ['99 ريال', 99, 'QAR', 'QAR'], ['KWD 12.500', 12.5, 'KWD'], ['د.ك 5.750', 5.75, 'KWD'], ['Rp 150.000', 150000, 'IDR'], ['₹1,499', 1499, 'INR'],
  ]) assert.deepEqual(prices(s, hint), [[amount, cur]], s);
  assert.deepEqual(prices('was 799 EGP now 499 EGP'), [[799, 'EGP'], [499, 'EGP']]);
});

test('ordinary words and percentages are not prices', () => {
  for (const s of ['SALE 50% OFF', 'SALE 50', 'apple 15', 'كريم 50 جم', '500 رسالة', 'LE 50%', 'TRY 30 DAYS', 'خرج من 50']) assert.deepEqual(prices(s), [], s);
});

test('market and currency are detected, without overriding a real choice', () => {
  assert.equal(M.detectCountry('Africa/Cairo', ['en-US']), 'EG');
  assert.equal(M.detectCountry('Etc/UTC', ['ar-SA']), 'SA');
  const legacy = M.resolveSettings({ marketCountry: 'US' }, 'EG'); // stored by 1.1.0 without asking
  assert.deepEqual([legacy.marketCountry, legacy.displayCurrency], ['EG', 'EGP']);
  assert.equal(M.resolveSettings({ marketCountry: 'US', marketChosen: true }, 'EG').displayCurrency, 'USD');
  assert.equal(M.resolveSettings({ marketCountry: 'SA' }, 'EG').displayCurrency, 'SAR');
  assert.equal(M.resolveSettings({ displayCurrency: 'USD' }, 'EG').marketCountry, 'EG');
  const own = M.resolveSettings({ fxRate: { code: 'EGP', perUsd: 50 }, cpmOverride: '100', cpmOverrideCurrency: 'EGP', aovOverride: '30' }, 'EG');
  assert.equal(own.cpmOverride, 2);
  assert.equal(own.aovOverride, 30); // older versions stored USD
  assert.equal(M.formatMoney(10, 'EGP'), 'EGP 500');
  M.setCustomRate(null);
  assert.equal(M.formatMoney(1200), '$1.2K');
});

test('every row of the estimate agrees with the others', () => {
  for (const country of ['US', 'EG', 'DE']) for (const active of [true, false]) for (const extra of [{}, { euReach: 50000 }, { engagement: { likes: 900 } }]) {
    const e = E.estimate({ platform: 'adlibrary', startedRunning: daysAgo(60), active, lastSeen: NOW, extra }, { marketCountry: country }, NOW);
    near(e.spend.mid, (e.impressions.mid * e.cpm.mid) / 1000);
    near(e.cpc.mid, e.spend.mid / e.clicks.mid);
    near(e.clicks.mid, e.impressions.mid * e.ctr.mid);
    near(e.conversions.mid, e.clicks.mid * e.cvr.mid);
    near(e.cpa.mid, e.spend.mid / e.conversions.mid);
    near(e.revenue.mid, e.conversions.mid * e.aov.mid);
    near(e.roas.mid, e.revenue.mid / e.spend.mid);
    near(e.dailySpend.mid * e.days, e.spend.mid);
  }
});

test("Meta's disclosed spend is converted from the ad's currency", () => {
  const ad = (currency) => ({ platform: 'adlibrary', startedRunning: daysAgo(10), active: true, lastSeen: NOW, extra: { currency, spend: { lower_bound: '5000', upper_bound: '5999' }, impressions: { lower_bound: '10000', upper_bound: '14999' } } });
  near(E.estimate(ad('EGP'), {}, NOW).spend.mid, Math.sqrt(5000 * 5999) / M.perUsd('EGP'));
  near(E.estimate(ad('USD'), {}, NOW).spend.mid, Math.sqrt(5000 * 5999));
  const unknown = E.estimate(ad('XYZ'), {}, NOW);
  assert.ok(unknown.basis.some((b) => b.includes('XYZ')));
  near(unknown.spend.mid, (unknown.impressions.mid * unknown.cpm.mid) / 1000);
});

test('overrides: zero is ignored, values are used as typed and named as such', () => {
  const ad = { platform: 'facebook', firstSeen: NOW, lastSeen: NOW, extra: { engagement: { likes: 100 } } };
  assert.ok(Number.isFinite(E.estimate(ad, { cvrOverride: '0', aovOverride: '0', cpmOverride: '0' }, NOW).roas.mid));
  const e = E.estimate(ad, { cvrOverride: '2', cpmOverride: 3, aovOverride: 40 }, NOW);
  assert.deepEqual([e.cvr.mid, e.cpm.mid, e.aov.mid], [0.02, 3, 40]);
  assert.equal(e.basis.filter((b) => b.includes('your own number')).length, 3);
});

test('landing page prices', () => {
  const ad = (landing, industry) => ({ platform: 'adlibrary', startedRunning: daysAgo(5), active: true, lastSeen: NOW, extra: { countries: ['EG'], landing, industry } });
  const aov = (l, i = 'beauty') => E.estimate(ad(l, i), {}, NOW).aov;
  const usd = (n) => n / M.perUsd('EGP');
  near(aov({ v: 2, productPrice: { amount: 1000, currency: 'EGP' }, prices: ['EGP 20'] }).lo, usd(900), 1e-3);
  near(aov({ v: 2, prices: ['1000 EGP'], currency: 'EGP' }).lo, usd(900), 1e-3);
  assert.notEqual(aov({ prices: ['EGP 125', 'EGP 130'], currency: 'EGP' }).lo, usd(125)); // truncated by older versions
  assert.equal(E.estimate(ad({ v: 2, prices: ['$29', '$99'], currency: 'USD' }, 'saas'), {}, NOW).revenue, null);
});

test('days running', () => {
  const d = (ad) => E.runningDays({ platform: 'adlibrary', startedRunning: daysAgo(300), lastSeen: NOW, ...ad }, NOW);
  near(d({ active: true }), 300, 0.01);
  near(d({ active: false, extra: { stoppedAt: daysAgo(270) } }), 30, 0.04);
  near(d({ active: true, lastSeen: NOW - 100 * E.DAY }), 200, 0.01); // not seen since: don't keep counting
});

test('market: the ad\'s own country wins', () => {
  assert.equal(E.countryOf({ extra: { countries: ['EG'] } }, { marketCountry: 'US' }), 'EG');
  assert.equal(E.countryOf({ extra: { countries: ['DE', 'FR'], audience: { countries: { FR: 900, DE: 10 } } } }), 'FR');
  assert.equal(mergeAd({ extra: { countries: ['EG'] } }, { extra: { countries: ['US'] } }, NOW).extra.countries[0], 'EG');
});

test('survival curve treats running ads as unfinished, not as stopped', () => {
  const items = [{ days: 5, ended: false }, { days: 10, ended: true }, { days: 40, ended: false }, { days: 40, ended: true }];
  assert.deepEqual(E.survivalCurve(items, [7, 14, 30, 60]).map((p) => +p.share.toFixed(4)), [1, 0.6667, 0.6667]);
  assert.deepEqual(E.survivalCurve([{ days: 5, ended: false }], [7]), []);
});

test('engagement history accumulates even when an ad is seen every few minutes', () => {
  let ad = { extra: {}, history: [] };
  for (let m = 0; m <= 120; m += 10) ad = mergeAd(ad, { extra: { engagement: { likes: 100 + m } } }, NOW + m * 60000);
  assert.ok(ad.history.length >= 4);
});

test('Arabic ads get an industry and messaging angles', () => {
  const ad = { text: 'سيروم فيتامين سي للبشرة، خصم 30% لفترة محدودة وشحن مجاني' };
  assert.equal(E.classifyIndustry(ad).key, 'beauty');
  for (const a of ['Discount / price', 'Urgency / scarcity', 'Free shipping']) assert.ok(E.anglesOf(ad).includes(a), a);
});

test('price bands are round numbers in the display currency', () => {
  const band = M.priceBands('EGP');
  assert.equal(band(M.toUsd(500, 'EGP')), 'Under EGP 1,000');
  assert.equal(M.priceBands('USD')(20), '$20–50');
});
