// What the pages show: market prices and weather for everyone, and James's own tasks and agents once he signs in to HQ.
const SB = 'https://fdlfcflwkxxtanxeyjtb.supabase.co', KEY = 'sb_publishable_qVPorb30ZRAY_bu5rvtMYA_pr5-pMnV'; // public by design: each account can only read its own rows
const STORE = 'light-card-hq', LIST = 'light-card-stocks', WATCH = 'light-card-watch', get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, put = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch {} };
const day = (n = 0) => new Date(Date.now() + 7 * 36e5 + n * 864e5).toISOString().slice(0, 10);
const wave = (n, a, b, s) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1) + Math.sin(i * 1.7 + s) * (b === a ? 1 : Math.abs(b - a)) * 0.16 + Math.sin(i * 0.6 + s) * a * 0.002);
const sample = (short, prev, price, s) => ({ short, prev, price, pts: wave(40, prev, price, s) });
export const DEFAULT = ['SE', 'CPRT', 'SNPS', '^GSPC', '^IXIC', 'GC=F', 'THB=X'];
const NAMES = { '^GSPC': 'S&P 500', '^IXIC': 'Nasdaq', '^DJI': 'Dow Jones', 'GC=F': 'Gold', 'SI=F': 'Silver', 'CL=F': 'Oil', 'BTC-USD': 'Bitcoin', 'ETH-USD': 'Ethereum', 'THB=X': 'Dollar, baht', '^SET.BK': 'SET index', SE: 'Sea', CPRT: 'Copart', SNPS: 'Synopsys' };

export const D = {
  list: get(LIST) || get(WATCH) || DEFAULT, live: false, hq: false, email: '', asks: [], team: [], working: 0, weather: null, hist: {}, routine: null, posts: null,
  quotes: { SE: sample('Sea', 76.2, 74, 1), CPRT: sample('Copart', 33.96, 34.1, 2), SNPS: sample('Synopsys', 420.4, 419.7, 3), '^GSPC': sample('S&P 500', 7419, 7393, 4), '^IXIC': sample('Nasdaq', 25091, 24936, 5), 'GC=F': sample('Gold', 3603, 3555, 6), 'THB=X': sample('Dollar, baht', 34.01, 33.98, 7) },
  tasks: [{ title: 'Send the partner proposal', area: 'mingalar', due: day(-2), size: 'M' }, { title: 'Review the plot documents', area: 'realestate', due: day(0), size: 'S' }, { title: 'Read the quarterly report', area: 'investments', due: day(1), time: 'deep' }, { title: 'Pick three restaurants to feature', area: 'guide', due: day(9) }, { title: 'Plan the January content calendar', area: 'general' }],
};
D.asks = [{ id: 'sample', agent: 'mike', area: 'mingalar', title: 'Post the weekend event guide tonight?', why: 'Guides like this did better than usual the last three weekends.', on_yes: 'Mike would send it to the team', outward: true }]; // shown until you sign in. Nothing is sent for it
D.posts = { sample: true, sets: [{ name: 'Facebook', unit: 'views', weeks: [21400, 25800, 24100, 31900, 38200], sub: '14 posts' }, { name: 'TikTok', unit: 'views', weeks: [8200, 9400, 15100, 12600, 17300], sub: '6 videos' }, { name: 'Guide', unit: 'visitors', weeks: [1620, 1780, 1960, 2310], sub: '' }].map((s) => ({ ...s, weeks: s.weeks.map((v, i, a) => ({ v, label: ['29 Nov', '6 Dec', '13 Dec', '20 Dec', '27 Dec'].slice(-a.length)[i] })) })) };
D.routine = { sample: true, checks: [{ t: 'Gold and money rates', w: 'Uploaded 10:20', s: 1 }, { t: 'Weather', w: 'Not today', s: 3 }] };
let changed = () => {}; export const onChange = (f) => { changed = f; };

// ---------- market ----------
// Prices come from James's n8n ("Light card · Prices"). The last ones are kept on the phone, so they show at once and refresh a moment later
const PRICES = 'https://maharzatar.app.n8n.cloud/webhook/light-card-market', KEPT = 'light-card-prices';
const market = async (list, r) => { const q = await fetch(`${PRICES}?s=${encodeURIComponent(list.join(','))}&r=${r}`, { signal: AbortSignal.timeout?.(12000) }); if (!q.ok || !/json/.test(q.headers.get('content-type') || '')) throw 0; return q.json(); };
const kept = get(KEPT); if (kept && D.list.some((k) => kept.q[k])) { D.live = true; D.priced = kept.at; for (const k of D.list) D.quotes[k] = kept.q[k] || { short: NAMES[k] || k }; }
let asking = null; export const priceAge = () => Date.now() - (D.priced || 0);
export function quotes() { return asking = asking || (async () => { const list = D.list; try { const j = await market(list, '1d'); let n = 0; for (const k of list) if (j[k]) { D.quotes[k] = { short: NAMES[k] || j[k].name || k, ...j[k] }; n++; } if (n) { D.live = true; D.priced = Date.now(); for (const k of list) if (!j[k]) D.quotes[k] = { short: NAMES[k] || k }; put(KEPT, { at: D.priced, q: Object.fromEntries(list.map((k) => [k, D.quotes[k]])) }); changed(); } } catch {} asking = null; if (list !== D.list) quotes(); })(); }
export async function history(k, r) { if (r === '1d') return; const id = k + r; if (D.hist[id] && Date.now() - D.hist[id].at < 9e5) return; try { const j = await market([k], r); if (j[k]) D.hist[id] = { ...j[k], at: Date.now() }; } catch { if (!D.live) { const q = D.quotes[k]; if (q && q.price) D.hist[id] = { pts: wave(60, q.price * { '1mo': 0.95, '6mo': 0.86, '1y': 0.78 }[r], q.price, r.length), at: 0 }; } } changed(); }
export function setList(l) { D.list = l.length ? l : DEFAULT; put(LIST, l.length ? l : null); changed(); return quotes(); }
export async function weather() { try { const j = await (await fetch('https://api.open-meteo.com/v1/forecast?latitude=13.75&longitude=100.5&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FBangkok')).json(), d = j.daily; D.weather = { now: j.current.temperature_2m, code: j.current.weather_code, days: d.time.map((date, i) => ({ date, code: d.weather_code[i], hi: d.temperature_2m_max[i], lo: d.temperature_2m_min[i], rain: d.precipitation_probability_max[i] ?? 0 })) }; } catch { D.weather = D.weather || { now: 27, code: 2, sample: true, days: [2, 0, 3, 61, 95, 2, 0].map((code, i) => ({ date: day(i), code, hi: 31 + i % 3, lo: 22 + i % 2, rain: [10, 0, 30, 70, 90, 20, 0][i] })) }; } changed(); }

// ---------- HQ: the same sign-in as the office. The session stays on this phone ----------
let S = get(STORE); const auth = async (path, body) => { const r = await fetch(`${SB}/auth/v1/${path}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.msg || j.error_description || j.message || `Error ${r.status}`); e.status = r.status; throw e; } return j; };
const keep = (s) => { if (!s.access_token) throw new Error('No session'); S = { a: s.access_token, r: s.refresh_token, until: Date.now() + (s.expires_in || 3600) * 1000, email: (s.user && s.user.email) || (S && S.email) || '' }; put(STORE, S); };
export const sendCode = (email) => auth('otp', { email, create_user: false });
export const withCode = async (email, token) => { keep(await auth('verify', { type: 'email', email, token })); return hq(); };
export const withPassword = async (email, password) => { keep(await auth('token?grant_type=password', { email, password })); return hq(); };
export function signOut() { if (S) fetch(`${SB}/auth/v1/logout`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${S.a}` } }).catch(() => {}); S = null; put(STORE, null); put(WATCH, null); put(KEPT, null); location.reload(); }
export const signedIn = () => (S ? S.email || 'HQ' : '');
const rows = async (q) => { const r = await fetch(`${SB}/rest/v1/${q}`, { headers: { apikey: KEY, Authorization: `Bearer ${S.a}` } }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
async function ready() { if (!S) return false; if (S.until - Date.now() < 12e4) { try { keep(await auth('token?grant_type=refresh_token', { refresh_token: S.r })); } catch (e) { if (e.status === 400 || e.status === 401 || e.status === 403) { S = null; put(STORE, null); D.hq = false; changed(); } return false; } } return true; }

// Answers one request from an agent, the same way the HQ phone page does. It is recorded only while the request is open,
// and HQ is asked afterwards what it says, so "sent" on the screen means it really arrived. Returns yes | no | later | sample | out | unsure
const ANSWER = 'https://maharzatar.app.n8n.cloud/webhook/office-ask-answer', wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function answer(id, decision) {
  if (id === 'sample' || !S) return 'sample'; if (!(await ready())) return 'out';
  try { const r = await fetch(ANSWER, { method: 'POST', body: new URLSearchParams({ token: S.a, id: String(id), decision, reason: '', until: '', change: '', via: 'phone' }) }); if (r.status === 401) return 'out'; } catch {} // whatever came back, HQ's own record decides
  for (let i = 0; i < 6; i++) { await wait(i ? 1200 : 300); try { const [a] = await rows(`asks?select=status&id=eq.${Number(id)}`); if (a && a.status !== 'open') { D.asks = D.asks.filter((x) => x.id !== id); hq(); return a.status; } } catch {} } return 'unsure';
}
const kpi = (T) => { // the weekly numbers his agents already keep
  const m = T.mike || {}, g = (T.gustav && T.gustav.visits) || (m.guide && m.guide.visits), sets = [], add = (name, unit, w, f, sub) => { w = (w || []).slice(-6); if (w.length) sets.push({ name, unit, weeks: w.map((x) => ({ v: Number(f(x)) || 0, label: x.range || x.label || x.wk || '' })), sub: sub(w[w.length - 1]) }); }, n = (v, one) => (v == null ? '' : `${v} ${one}${v === 1 ? '' : 's'}`);
  add('Facebook', 'views', m.posts && m.posts.weeks, (x) => x.views, (l) => [n(l.posts, 'post'), l.followers != null ? `${Number(l.followers).toLocaleString('en-US')} followers` : ''].filter(Boolean).join(', ')); add('TikTok', 'views', m.tiktok && m.tiktok.weeks, (x) => x.views, (l) => n(l.videos, 'video')); add('Guide', 'visitors', g && g.weeks, (x) => x.visitors, () => ''); add('News', 'stories used', m.news && m.news.weeks, (x) => x.teamUsed, () => ''); return { sets };
};
export async function hq() { // reading never changes anything in HQ. Only answer() writes
  if (!(await ready())) return false;
  try {
    const [tasks, asks, notes, trk] = await Promise.all([rows('tasks?select=id,title,due,status,owner,size,area,time,note&status=in.(todo,inbox)&order=created_at'), rows('asks?select=id,agent,area,title,why,on_yes,outward,money&status=eq.open&held=eq.false&order=created_at').catch(() => []), rows('reports?select=agent,text,created_at&order=created_at.desc&limit=40').catch(() => []), rows('trackers?select=agent,data&agent=in.(ian,mike,gustav,desk-today)').catch(() => [])]);
    D.tasks = tasks; D.asks = asks; D.said = {}; for (const n of notes) D.said[n.agent] = D.said[n.agent] || n.text; D.hq = true; D.email = S.email;
    const T = Object.fromEntries(trk.map((r) => [r.agent, r.data || {}])); D.posts = kpi(T); const r = T['desk-today']; D.routine = r && r.date === day() && Array.isArray(r.checks) ? { checks: r.checks } : { checks: [] };
    const w = T.ian && T.ian.watchlist; if (Array.isArray(w) && !get(LIST)) { const own = w.map((x) => x.ticker).filter((x) => /^[\w.^=-]{1,12}$/.test(x || '')), l = [...new Set([...own, ...DEFAULT])]; if (own.length && l.join() !== D.list.join()) { D.list = l; put(WATCH, l); quotes(); } }
    changed(); return true;
  } catch (e) { if (e.message === '401') S.until = 0; return false; }
}
