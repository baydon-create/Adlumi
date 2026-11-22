// Muhra HQ sync: sends chosen ads to the team hub so the whole team sees them.
// Uses the same username/password as Muhra HQ. Nothing is sent unless the user clicks "Send".
const HQ_URL = 'https://ltwzmjqrlvqbndmipufm.supabase.co';
// Publishable key (safe to ship): every table still requires a signed-in team member.
const HQ_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx0d3ptanFybHZxYm5kbWlwdWZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcxMDA3NTEsImV4cCI6MjA5MjY3Njc1MX0.pvp5NFr2tOTw_MJHIxHO9kK7cQ75QjL5N8AcewXIVOM';
const DOMAIN = 'team.muhrastore.com';
export const HQ_APP = 'https://baydon-create.github.io/muhra/#/ads';

export async function hqSession() {
  const { hq } = await chrome.storage.local.get('hq');
  return hq || null;
}
const save = (s) => chrome.storage.local.set({ hq: s });
export async function hqLogout() { await chrome.storage.local.remove('hq'); }

async function authCall(grant, body) {
  const r = await fetch(`${HQ_URL}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST', headers: { apikey: HQ_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(/invalid/i.test(j.error_description || j.msg || '') ? 'Wrong username or password.' : (j.error_description || j.msg || 'Sign-in failed.'));
  return j;
}
async function token() {
  let s = await hqSession();
  if (!s) throw new Error('Sign in to Muhra HQ first (Settings → Muhra HQ).');
  if (Date.now() > s.expires_at - 60_000) {
    try {
      const j = await authCall('refresh_token', { refresh_token: s.refresh_token });
      s = { ...s, access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + j.expires_in * 1000 };
      await save(s);
    } catch {
      await hqLogout();
      throw new Error('Your Muhra HQ session expired. Sign in again.');
    }
  }
  return s.access_token;
}
async function api(path, opts = {}) {
  const tk = await token();
  const r = await fetch(HQ_URL + path, { ...opts, headers: { apikey: HQ_KEY, Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const txt = await r.text();
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Not allowed. Is this account on the Muhra team?' : `Muhra HQ error (${r.status})`);
  return txt ? JSON.parse(txt) : null;
}

export async function hqLogin(user, password) {
  const id = String(user || '').trim().toLowerCase();
  const j = await authCall('password', { email: id.includes('@') ? id : `${id}@${DOMAIN}`, password });
  const s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + j.expires_in * 1000, userId: j.user?.id };
  await save(s);
  const rows = await api(`/rest/v1/team_members?select=id,name&active=eq.true&user_id=eq.${encodeURIComponent(s.userId)}`);
  if (!rows || !rows.length) { await hqLogout(); throw new Error('This account is not on the Muhra team.'); }
  s.member = rows[0];
  await save(s);
  return s;
}

/** Upserts ads by their Adlumi id. Team fields (status, team notes) in the hub are never overwritten. */
export async function hqSendAds(rows) {
  if (!rows.length) return 0;
  for (let i = 0; i < rows.length; i += 50) {
    await api('/rest/v1/hq_ads?on_conflict=ad_key', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows.slice(i, i + 50)),
    });
  }
  return rows.length;
}
