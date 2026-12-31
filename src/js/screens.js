// What the screen shows and how you get around it. Drawn in millimetres, x right, y down.
// Upright it is 96 x 88, turned on its side 140 x 88. The thumb moves a highlight between items; yes opens, no goes back.
export const SIZE = { tall: [96, 88], wide: [140, 88] }, PX = 9;
const INK = '#f4faff', DIM = 'rgba(206,228,245,.80)', FAINT = 'rgba(190,220,245,.26)', UP = '#8ff0b8', DOWN = '#ffa79c', WARN = '#ffd08a';
const FACE = '"Geist","Noto Sans Myanmar","Myanmar Sangam MN","Padauk",system-ui,sans-serif', L = 6;
export const AREA = { mingalar: ['Mingalar', '#ffd84a'], shop: ['Shop', '#ff9ccc'], realestate: ['Real Estate', '#7fe0a0'], guide: ['Guide', '#ff9a80'], investments: ['Investments', '#8fbcff'], finance: ['Finance', '#c9a4ff'], general: ['General', '#ffb27a'] };
const T = (c, s, x, y, z, o = {}) => { c.font = `${o.w || 450} ${z}px ${FACE}`; c.textAlign = o.a || 'left'; c.fillStyle = o.c || INK; c.letterSpacing = `${z > 11 ? -0.035 * z : 0}px`; s = String(s); if (o.fit) while (z > 4.4 && c.measureText(s).width > o.fit) { z -= 0.5; c.font = `${o.w || 450} ${z}px ${FACE}`; } if (o.max && c.measureText(s).width > o.max) { let n = s.length; while (n > 1 && c.measureText(s.slice(0, n) + '…').width > o.max) n--; s = s.slice(0, n).trimEnd() + '…'; } c.fillText(s, x, y); const w = c.measureText(s).width; c.letterSpacing = '0px'; return w; };
const line = (c, pts, col, w) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.stroke(); };
const wrap = (c, s, z, max, n) => { c.font = `450 ${z}px ${FACE}`; const out = []; let l = ''; for (const w of String(s).split(/\s+/)) { if (l && c.measureText(l + ' ' + w).width > max) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; } if (l) out.push(l); if (out.length > n) { out.length = n; out[n - 1] += '…'; } return out; };
// upright there is less room, so it says less and says it bigger. best: the largest size at which the whole text fits
const best = (c, s, sizes, max, n) => { let l; for (const q of sizes) { const [z, m = n] = [].concat(q); l = wrap(c, s, z * 1.04, max, 99); if (l.length <= m) return [l, z]; } const q = [].concat(sizes[sizes.length - 1]), z = q[0]; n = q[1] || n; return [wrap(c, s, z * 1.04, max, n), z]; };
const two = (c, k, u, y, note, o = {}) => { const x = L + 7, m = u.W - x - L, z = 6.8, l = wrap(c, k.title, z * 1.04, m, 2); l.forEach((s, i) => T(c, s, x, y + 6.9 + i * 7.3, z, { w: 550, c: o.c || INK, max: m + 2 })); if (l.length < 2 && note) T(c, note, x, y + 13.8, 5.6, { c: o.n || DIM, max: m }); };
export const money = (v) => (v == null ? '–' : v.toLocaleString('en-US', v >= 1000 ? { minimumFractionDigits: v >= 10000 ? 0 : 1, maximumFractionDigits: v >= 10000 ? 0 : 1 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const chg = (q) => (q.price != null && q.prev ? (q.price / q.prev - 1) * 100 : null), pct = (v) => (v == null ? '' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%`), tone = (v) => (v == null ? DIM : v < 0 ? DOWN : UP);
const day = (n = 0) => new Date(Date.now() + 7 * 36e5 + n * 864e5).toISOString().slice(0, 10), nice = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const SKY = (k) => (k === 0 ? ['sun', 'Clear'] : k < 3 ? ['part', 'Some cloud'] : k < 50 ? ['cloud', 'Cloudy'] : k < 80 || (k > 84 && k < 95) ? ['rain', k < 58 ? 'Drizzle' : 'Rain'] : k < 85 ? ['rain', 'Showers'] : ['storm', 'Storms']);

function sky(c, k, x, y, z) { // one-line weather drawing
  c.save(); c.translate(x, y); c.scale(z, z); const S = (p) => line(c, p, INK, 0.95), sun = (a, b, r) => { c.beginPath(); c.arc(a, b, r, 0, 7); c.strokeStyle = INK; c.lineWidth = 0.95; c.stroke(); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4; S([[a + Math.cos(q) * (r + 2), b + Math.sin(q) * (r + 2)], [a + Math.cos(q) * (r + 4), b + Math.sin(q) * (r + 4)]]); } };
  if (k === 'sun') sun(0, 0, 5); if (k === 'part') sun(4.5, -5, 3.6);
  if (k !== 'sun') { c.beginPath(); c.moveTo(-7, 6); c.arc(-6.4, 1.6, 4.4, Math.PI * 0.6, Math.PI * 1.45); c.arc(0, -2, 5.4, Math.PI * 1.1, Math.PI * 1.88); c.arc(7, 1.8, 4.2, Math.PI * 1.35, Math.PI * 0.5); c.closePath(); c.save(); c.globalCompositeOperation = 'destination-out'; c.fill(); c.restore(); c.strokeStyle = INK; c.lineWidth = 0.95; c.stroke(); }
  if (k === 'rain') for (const a of [-5, 0, 5]) S([[a, 8.6], [a - 1.4, 12.4]]); if (k === 'storm') S([[1.4, 7.6], [-1.6, 11], [1.2, 11], [-1, 14.6]]); c.restore();
}
const ICON = { stocks: (c, x, y) => line(c, [[x, y + 6], [x + 3.4, y + 2.4], [x + 6, y + 4.4], [x + 10, y - 0.6]], INK, 0.95), office: (c, x, y) => { line(c, [[x, y + 1.6], [x + 5, y - 2], [x + 10, y + 1.6]], INK, 0.95); line(c, [[x + 1.4, y + 1], [x + 1.4, y + 6.4], [x + 8.6, y + 6.4], [x + 8.6, y + 1]], INK, 0.95); }, tasks: (c, x, y) => { line(c, [[x + 0.4, y + 2.4], [x + 3.4, y + 5.4], [x + 9.6, y - 1.4]], INK, 1.05); }, weather: (c, x, y) => { sky(c, 'part', x + 4.6, y + 2.8, 0.56); } };
ICON.posts = (c, x, y) => { for (const [a, h] of [[0.8, 3], [4.6, 5.4], [8.4, 8.4]]) line(c, [[x + a, y + 6.4], [x + a, y + 6.4 - h]], INK, 1.5); };
ICON.today = (c, x, y) => { c.beginPath(); c.arc(x + 5, y + 2.4, 4.4, 0, 7); c.strokeStyle = INK; c.lineWidth = 0.95; c.stroke(); line(c, [[x + 5, y - 0.2], [x + 5, y + 2.6], [x + 6.9, y + 3.8]], INK, 0.95); };
const pin = (c, x, y, on) => { c.save(); c.translate(x, y); c.rotate(0.6); c.beginPath(); c.moveTo(-2.1, -3.4); c.lineTo(2.1, -3.4); c.lineTo(1.5, -0.4); c.lineTo(2.7, 1.2); c.lineTo(-2.7, 1.2); c.lineTo(-1.5, -0.4); c.closePath(); c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = INK; c.lineWidth = 0.8; c.stroke(); if (on) c.fill(); c.restore(); line(c, [[x - 0.7, y + 1], [x - 2.5, y + 3.7]], INK, 0.8); };
const kf = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${(v / 1e3).toFixed(v < 1e5 ? 1 : 0)}K` : v.toLocaleString('en-US')), last = (s) => (s && s.weeks.length ? s.weeks[s.weeks.length - 1].v : null), diff = (s) => { const w = s && s.weeks, a = w && w.length > 1 && w[w.length - 2].v; return a ? (w[w.length - 1].v / a - 1) * 100 : null; }, step = (v) => (v == null ? '' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}%`);
const chart = (c, pts, x, y, w, h, col, thick = 0.7) => { if (!pts || pts.length < 2) return null; let lo = 1e18, hi = -1e18; for (const p of pts) { lo = Math.min(lo, p); hi = Math.max(hi, p); } const s = hi > lo ? h / (hi - lo) : 0, f = (i) => [x + w * i / (pts.length - 1), y + h - (pts[i] - lo) * s]; line(c, pts.map((_, i) => f(i)), col, thick); return { f, lo, hi }; };

// ---------- tasks ----------
export function groups(D) {
  const today = day(), dow = new Date(Date.now() + 7 * 36e5).getUTCDay(), end = day((7 - dow) % 7), mine = D.tasks.filter((t) => t.status !== 'waiting' && (!t.owner || t.owner === 'james')), by = (a, b) => (a.due || '9').localeCompare(b.due || '9'), todo = mine.filter((t) => t.status !== 'inbox').sort(by);
  return [['Needs your yes', D.asks.map((a) => ({ ...a, ask: true }))], ['Overdue', todo.filter((t) => t.due && t.due < today)], ['This week', todo.filter((t) => t.due && t.due >= today && t.due <= end)], ['Later', todo.filter((t) => !t.due || t.due > end)], ['Inbox', mine.filter((t) => t.status === 'inbox')]].filter((g) => g[1].length);
}
const when = (t) => (t.ask ? 'asks you' : !t.due ? '' : t.due < day() ? nice(t.due) : t.due === day() ? 'Today' : t.due === day(1) ? 'Tomorrow' : nice(t.due));

// today: the daily posts the agents watch, then your own tasks that are due
const plan = (D) => [...((D.routine && D.routine.checks) || []).map((k) => ({ title: k.t, note: k.w, s: k.s, routine: true })), ...groups(D).filter(([g]) => g === 'Overdue' || g === 'This week').flatMap(([group, l]) => l.filter((t) => t.due <= day()).map((t) => ({ ...t, group })))], open = (l) => l.filter((k) => !k.routine || k.s === 0 || k.s === 2);
const name = (id) => id[0].toUpperCase() + id.slice(1), WORD = { yes: 'Yes', later: 'Later', no: 'No' };

// Each page: items(u) = where the highlight can go, draw(c, u). u: {W, H, wide, D (data), sel, scroll, arg, px, py}
const row = (n, y, h, W, x = 3) => Array.from({ length: n }, (_, i) => ({ x, y: y + i * h, w: W - 2 * x, h: h - 0.8, i }));
const strip = (n, y, h, W, x = 4) => Array.from({ length: n }, (_, i) => ({ x: x + i * (W - 2 * x) / n + 0.5, y, w: (W - 2 * x) / n - 1, h, i }));
const head = (c, u, a, b, bc) => { if (!u.wide) { const w = b ? T(c, b, u.W - L, 12, 6, { a: 'right', c: bc || DIM, max: 40 }) : 0; T(c, a, L, 12.4, 8.4, { w: 600, max: u.W - 15 - w }); return; } T(c, a, L, 12, 7, { w: 600, max: u.W - 12 - (b ? 30 : 0) }); if (b) T(c, b, u.W - L, 12, 5, { a: 'right', c: bc || DIM, max: 42 }); };
const RANGE = [['1d', 'Day'], ['1mo', 'Month'], ['6mo', '6 mo'], ['1y', 'Year']];

export const PAGES = {
  home: {
    items: (u) => { const n = u.wide ? 3 : 2, w = (u.W - 8 - 3 * (n - 1)) / n, h = u.wide ? 34 : 22.6, g = u.wide ? 2.6 : 2.2; return [...['stocks', 'office', 'tasks', 'today', 'posts', 'weather'].map((go, i) => ({ x: 4 + (i % n) * (w + 3), y: 13.6 + (i / n | 0) * (h + g), w, h, go })), { x: u.W - 14, y: 2, w: 10.4, h: 10, go: 'pin' }]; },
    draw(c, u) {
      const D = u.D, now = new Date(); T(c, now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), L, u.wide ? 9.6 : 10, u.wide ? 6 : 8, { w: 600 }); T(c, now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), u.W - 17, u.wide ? 9.6 : 10, u.wide ? 5 : 6, { a: 'right', c: DIM }); pin(c, u.W - 8.6, 6.8, u.pinned);
      const P = D.posts || { sets: [] }, fb = P.sets[0], td = plan(D), left = open(td).length;
      const g = groups(D), n = (k) => (g.find((x) => x[0] === k) || [0, []])[1].length, q = D.quotes[D.list[0]] || {}, v = chg(q), d = D.weather, k = d && SKY(d.code);
      const say = { stocks: ['Stocks', money(q.price), D.live ? `${q.short || D.list[0] || ''} ${pct(v)}` : 'Sample price', D.live ? tone(v) : WARN], office: ['Office', String(D.working), u.wide ? 'agents working' : 'working now'], tasks: ['Tasks', String(n('Overdue') + n('This week')), n('Needs your yes') ? `${n('Needs your yes')} to answer` : !D.hq ? 'Sample tasks' : n('Overdue') ? `${n('Overdue')} overdue` : 'due this week', !D.hq || n('Overdue') || n('Needs your yes') ? WARN : DIM], today: ['Today', String(left), !D.hq ? 'Sample day' : left ? `of ${td.length} to do` : 'all done', !D.hq ? WARN : DIM], posts: [fb ? fb.name : 'Posts', fb ? kf(last(fb)) : '–', P.sample ? 'Sample' : fb ? `${fb.unit} ${step(diff(fb))}` : 'Nothing yet', P.sample ? WARN : fb ? tone(diff(fb)) : DIM], weather: ['Bangkok', d ? `${Math.round(d.now)}°` : '–', k ? k[1] : ''] };
      if (!u.wide) { // upright: a name, one number, and the one thing worth knowing about it
        const V = D.live && v != null ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%` : '', ask = n('Needs your yes'), late = n('Overdue'), tag = { stocks: [D.live ? V : 'Sample', D.live ? tone(v) : WARN], office: [`of ${D.team.length}`], tasks: !D.hq ? ['Sample', WARN] : ask ? [`${ask} to OK`, WARN] : late ? [`${late} late`, WARN] : [''], today: !D.hq ? ['Sample', WARN] : [td.length ? `of ${td.length}` : ''], posts: P.sample ? ['Sample', WARN] : [fb ? step(diff(fb)) : '', tone(diff(fb))], weather: [''] };
        for (const t of u.items) { const s = say[t.go], g = tag[t.go], smp = g && g[0] === 'Sample'; if (!s) continue; c.beginPath(); c.roundRect(t.x, t.y, t.w, t.h, 3); c.fillStyle = 'rgba(180,215,245,.07)'; c.fill(); c.strokeStyle = 'rgba(190,225,250,.20)'; c.lineWidth = 0.25; c.stroke(); const w = t.go === 'weather' ? 12 : g[0] ? T(c, g[0], t.x + t.w - 3.4, t.y + 7.8, smp ? 4.8 : 5.6, { a: 'right', c: g[1] || DIM }) : 0; if (t.go === 'weather' && k) sky(c, k[0], t.x + t.w - 7.6, t.y + 6.4, 0.5); T(c, smp && t.go === 'posts' ? 'Posts' : s[0], t.x + 3.4, t.y + 7.8, 6, { c: DIM, fit: t.w - 7.6 - w, max: t.w - 7 - w }); T(c, s[1], t.x + 3, t.y + 19.6, 13, { w: 600, fit: t.w - 6 }); }
        return;
      }
      for (const t of u.items) { const s = say[t.go]; if (!s) continue; c.beginPath(); c.roundRect(t.x, t.y, t.w, t.h, 3); c.fillStyle = 'rgba(180,215,245,.07)'; c.fill(); c.strokeStyle = 'rgba(190,225,250,.20)'; c.lineWidth = 0.25; c.stroke(); const b = u.wide; T(c, s[0], t.x + 3.4, t.y + (b ? 7.8 : 6), b ? 5.2 : 4.7, { c: DIM, max: t.w - 18 }); ICON[t.go](c, t.x + t.w - 13.4, t.y + (b ? 4.4 : 3.2)); T(c, s[1], t.x + 3.1, t.y + (b ? 22.6 : 15.2), b ? 12.4 : 9, { w: 600, fit: t.w - 7 }); T(c, s[2], t.x + 3.4, t.y + (b ? 30 : 20.4), b ? 4.8 : 4.3, { c: s[3] || DIM, max: t.w - 6 }); }
    },
  },
  stocks: {
    list: (u) => u.D.list, top: 17, rowH: 11.2, tallH: 13.8,
    draw(c, u) {
      head(c, u, 'Stocks', u.D.live ? (Date.now() - u.D.priced > 18e5 ? `As of ${Date.now() - u.D.priced > 72e6 ? new Date(u.D.priced).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : new Date(u.D.priced).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : '') : 'Sample prices', WARN);
      if (!u.wide) { for (const t of u.items) { const q = u.D.quotes[t.key] || {}, v = chg(q), b = t.y + 8.9; T(c, q.short || t.key, L + 1, b, 7, { w: 600, fit: 31 }); T(c, money(q.price), 66, b, 7, { a: 'right', w: 600, fit: 27 }); T(c, v == null ? '' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`, u.W - L - 1, b, 6.6, { a: 'right', c: tone(v) }); } return; }
      for (const t of u.items) { const q = u.D.quotes[t.key] || {}, v = chg(q), b = t.y + 7.2, col = tone(v); T(c, q.short || t.key, L + 1, b, 5.8, { w: 600, max: u.wide ? 42 : 33 }); if (u.wide) chart(c, q.pts, 56, t.y + 2, 26, 6.4, col, 0.6); T(c, money(q.price), u.wide ? 111 : 64, b, 5.8, { a: 'right', w: 600 }); T(c, pct(v), u.W - L - 1, b, 5.4, { a: 'right', c: col }); }
    },
    go: (u, t) => ({ page: 'stock', arg: t.key }),
  },
  stock: {
    items: (u) => [...strip(4, u.wide ? 76 : 74, u.wide ? 9 : 11.4, u.W).map((t) => ({ ...t, set: { range: RANGE[t.i][0] } }))], free: true,
    draw(c, u) {
      const q = u.D.quotes[u.arg] || {}, r = u.range || '1d', h = r === '1d' ? q : (u.D.hist[u.arg + r] || {}), first = r === '1d' ? q.prev : h.pts && h.pts[0], v = q.price != null && first ? (q.price / first - 1) * 100 : null; const big = !u.wide; head(c, u, q.short || u.arg, big ? '' : u.arg, DIM);
      const all = h.pts, Z = u.zoom, n0 = all ? Math.max(0, Math.floor(Z[0] * (all.length - 1))) : 0, pts = all && all.slice(n0, Math.max(n0 + 3, Math.ceil(Z[1] * (all.length - 1)) + 1)), at = (i) => (h.t && h.t[i + n0] ? new Date(h.t[i + n0] * 1000).toLocaleString('en-GB', r === '1d' ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', year: r === '1y' ? '2-digit' : undefined }) : '');
      const ch = chart(c, pts, L, big ? 40 : 38, u.W - 12, big ? 25 : 32, tone(v), big ? 1 : 0.8); let show = q.price, note = pct(v), col = tone(v);
      if (ch && u.py < (big ? 72 : 74) && u.touch) { const k = Math.max(0, Math.min(1, (u.px - L) / (u.W - 12))), i = Math.round(k * (pts.length - 1)), [x, y] = ch.f(i); line(c, [[x, 36], [x, big ? 68 : 72]], FAINT, 0.4); c.beginPath(); c.arc(x, y, 1.3, 0, 7); c.fillStyle = INK; c.fill(); show = pts[i]; note = at(i); col = DIM; }
      if (ch && Z[1] - Z[0] < 0.99) { const y = big ? 71.6 : 74.6, z = big ? 5 : 3.9; T(c, at(0), L, y, z, { c: DIM }); T(c, at(pts.length - 1), u.W - L, y, z, { a: 'right', c: DIM }); }
      const w = T(c, money(show), L - 0.6, big ? 32 : 30, big ? 17 : 15, { w: 600, fit: big ? 58 : 99 }); T(c, note, L + w + 3, big ? 32 : 30, big ? 7 : 5.6, { c: col, fit: u.W - w - 15 }); if (!ch) T(c, h.pts && h.pts.length < 2 ? 'No chart for today yet' : 'Loading the chart', L, 56, 5.4, { c: DIM });
      for (const t of u.items) T(c, RANGE[t.i][1], t.x + t.w / 2, t.y + (big ? 7.8 : 6.2), big ? 6.4 : 5, { a: 'center', c: RANGE[t.i][0] === r ? INK : DIM, w: RANGE[t.i][0] === r ? 600 : 450 });
    },
  },
  tasks: {
    list: (u) => groups(u.D).flatMap(([g, l]) => l.map((t, i) => ({ ...t, group: g, first: !i, n: l.length }))), top: 17, rowH: 14, tallH: 17.2,
    draw(c, u) {
      head(c, u, 'Tasks', u.D.hq ? `${u.all.length} open` : 'Sample tasks', u.D.hq ? DIM : WARN); if (!u.all.length) return T(c, 'Nothing open. Enjoy it.', L, 44, u.wide ? 6.4 : 7.4, { c: DIM });
      if (!u.wide) { for (const t of u.items) { const k = t.key, over = k.group === 'Overdue', col = (AREA[k.area] || AREA.general)[1]; if (k.ask) T(c, '?', L + 2, t.y + 7.2, 8, { a: 'center', w: 650, c: col }); else { c.beginPath(); c.arc(L + 2, t.y + 4.6, 1.8, 0, 7); c.fillStyle = col; c.fill(); } two(c, k, u, t.y, k.ask ? 'Asks for your yes' : over ? `Late since ${when(k)}` : when(k) || k.group, { c: over ? WARN : INK, n: over ? WARN : DIM }); } return; }
      for (const t of u.items) { const k = t.key, over = k.group === 'Overdue', r = u.W - L - 1; c.beginPath(); c.arc(L + 1.6, t.y + 4.3, 1.4, 0, 7); c.fillStyle = (AREA[k.area] || AREA.general)[1]; c.fill(); T(c, k.title, L + 5.4, t.y + 6.2, 5.5, { w: 550, max: r - L - 6 }); T(c, u.wide ? `${k.group}  ·  ${(AREA[k.area] || AREA.general)[0]}` : k.group, L + 5.4, t.y + 11.6, 4.4, { c: over ? WARN : DIM, max: 60 }); T(c, when(k), r, t.y + 11.6, 4.4, { a: 'right', c: over ? WARN : DIM }); }
    },
    go: (u, t) => ({ page: t.key.ask ? 'ask' : 'task', arg: t.key }),
  },
  today: {
    list: (u) => plan(u.D), top: 17, rowH: 14, tallH: 17.2,
    draw(c, u) {
      const n = open(u.all).length; head(c, u, 'Today', !u.D.hq ? 'Sample day' : n ? `${n} to do` : '', u.D.hq ? DIM : WARN); if (!u.all.length) return T(c, 'Nothing for today.', L, 44, u.wide ? 6.4 : 7.4, { c: DIM });
      for (const t of u.items) { const k = t.key, done = k.routine && k.s === 1, off = k.routine && k.s === 3, warn = (k.routine && k.s === 2) || k.group === 'Overdue', x = L + 1.8, y = t.y + 4.5; if (!u.wide) { if (done) line(c, [[x - 2, y], [x - 0.4, y + 1.8], [x + 2.4, y - 1.8]], UP, 1); else { c.beginPath(); c.arc(x, y, 1.9, 0, 7); c.strokeStyle = warn ? WARN : off ? FAINT : INK; c.lineWidth = 0.8; c.stroke(); } two(c, k, u, t.y, k.routine ? k.note : k.group === 'Overdue' ? `Late since ${nice(k.due)}` : 'Your task', { c: off || done ? DIM : warn ? WARN : INK, n: warn ? WARN : DIM }); continue; } if (done) line(c, [[x - 1.7, y], [x - 0.4, y + 1.4], [x + 1.9, y - 1.6]], UP, 0.8); else { c.beginPath(); c.arc(x, y, 1.5, 0, 7); c.strokeStyle = warn ? WARN : off ? FAINT : INK; c.lineWidth = 0.6; c.stroke(); } T(c, k.title, L + 6, t.y + 6.2, 5.5, { w: 550, c: off ? DIM : INK, max: u.W - 2 * L - 7 }); T(c, k.routine ? k.note : k.group === 'Overdue' ? `Overdue since ${nice(k.due)}` : 'Your task, due today', L + 6, t.y + 11.6, 4.4, { c: warn ? WARN : DIM, max: u.W - 2 * L - 7 }); }
    },
    go: (u, t) => (t.key.routine ? null : { page: 'task', arg: t.key }),
  },
  posts: {
    items: (u) => strip(Math.max(1, u.D.posts.sets.length), u.wide ? 76 : 74, u.wide ? 9 : 11.4, u.W, 3),
    draw(c, u) {
      const P = u.D.posts, s = P.sets[Math.max(0, u.sel)]; if (!s) { head(c, u, 'Posts', ''); return T(c, 'No weekly numbers yet.', L, 44, 6.4, { c: DIM }); }
      head(c, u, s.name, P.sample ? (u.wide ? 'Sample numbers' : 'Sample') : s.weeks[s.weeks.length - 1].label, P.sample ? WARN : DIM); const big = !u.wide, v = diff(s), w = T(c, kf(last(s)), L - 0.6, big ? 33 : 31, big ? 18 : 15, { w: 600 }); T(c, s.unit, L + w + 2.6, big ? 25.4 : 24.4, big ? 6 : 5, { c: DIM, max: u.W - w - 14 }); T(c, v == null ? '' : u.wide ? `${step(v)} in a week` : step(v), L + w + 2.6, big ? 33 : 31, big ? 7 : 5, { c: tone(v), max: u.W - w - 14 }); if (s.sub && !big) T(c, s.sub, L, 38.6, 4.6, { c: DIM, max: u.W - 12 });
      const n = s.weeks.length, top = Math.max(1, ...s.weeks.map((k) => k.v)), bw = (u.W - 12) / n; s.weeks.forEach((k, i) => { const h = Math.max(0.8, (big ? 24 : 20) * k.v / top), x = L + i * bw; c.beginPath(); c.roundRect(x + bw * 0.12, (big ? 64.5 : 67) - h, bw * 0.76, h, [1.2, 1.2, 0, 0]); c.fillStyle = i === n - 1 ? 'rgba(143,214,255,.95)' : 'rgba(160,205,240,.36)'; c.fill(); if (!big) T(c, k.label, x + bw / 2, 72.4, 3.7, { a: 'center', c: DIM, max: bw - 1 }); else if (!i || i === n - 1) T(c, k.label, i ? u.W - L : L, 71, 5.2, { a: i ? 'right' : 'left', c: DIM }); });
      for (const t of u.items) T(c, P.sets[t.i].name, t.x + t.w / 2, t.y + (big ? 7.6 : 6), big ? 6.4 : 5, { a: 'center', fit: big ? t.w - 2.4 : 99, c: t.i === u.sel ? INK : DIM, w: t.i === u.sel ? 600 : 450 });
    },
  },
  ask: { // an agent wants a yes. The first flick chooses, a second one sends it
    items: (u) => (u.sure || u.sent ? [] : strip(3, 74, 11, u.W, 3).map((t) => ({ ...t, say: ['yes', 'later', 'no'][t.i] }))),
    draw(c, u) {
      const t = u.arg, A = AREA[t.area] || AREA.general, wide = u.wide, z = wide ? 5 : 6.2, lh = wide ? 6.4 : 7.6; T(c, `${name(t.agent)} asks`, L, 11, wide ? 5.2 : 6.6, { c: A[1], w: 600 }); if (t.id === 'sample') T(c, wide ? 'Sample request' : 'Sample', u.W - L, 11, wide ? 5 : 6, { a: 'right', c: WARN });
      const [l, tz] = best(c, t.title, wide ? [7.4, 6.6, 6, [6, 3]] : [8.6, 7.6, [6.8, 4], [6.2, 4], [5.6, 5]], u.W - 13, wide ? 2 : 3); l.forEach((s, i) => T(c, s, L, 21 + i * tz * 1.19, tz, { w: 600 })); let y = 20.6 + l.length * tz * 1.19 + (wide ? 0 : 1.8); const box = (col) => { c.beginPath(); c.roundRect(4, 60, u.W - 8, 25, 3); c.fillStyle = 'rgba(10,30,50,.62)'; c.fill(); c.strokeStyle = col; c.lineWidth = 0.5; c.stroke(); };
      const end = u.sure || u.sent ? 57 : 72, flag = [t.money && 'Involves money', t.outward && 'Goes out to others'].filter(Boolean).join('. ');
      const room = Math.floor((end - y - (flag ? lh : 0)) / lh) + 1; if (t.why && room > 0) for (const s of wrap(c, t.why, z, u.W - 12, room)) { T(c, s, L, y, z, { c: DIM }); y += lh; } if (flag) T(c, flag, L, Math.min(y, end) + 0.4, z, { c: WARN, fit: u.W - 12 });
      if (u.sent) { const [a, b, col] = u.sent; box(col); T(c, a, 9, 71, wide ? 7 : 8, { w: 600, c: col, fit: u.W - 18 }); T(c, b, 9, 79.4, wide ? 4.8 : 5.8, { c: DIM, fit: u.W - 18 }); return; }
      if (u.sure) { const k = u.sure, col = k.say === 'yes' ? UP : k.say === 'no' ? DOWN : INK; box(col); T(c, wide ? `Flick down again to send ${WORD[k.say]}` : `Flick again: ${WORD[k.say]}`, 9, wide ? 70 : 69.6, wide ? 6 : 8, { w: 600, c: col, fit: u.W - 18 }); T(c, k.say === 'yes' ? t.on_yes || 'HQ does what the request says' : k.say === 'later' ? 'It comes back next Monday' : 'The request is closed', 9, wide ? 76.6 : 76.8, wide ? 4.6 : 5.6, { fit: u.W - 18 }); T(c, 'Flick up to go back', 9, wide ? 82.4 : 83, wide ? 4.4 : 5.2, { c: DIM }); return; }
      for (const k of u.items) T(c, WORD[k.say], k.x + k.w / 2, k.y + 7.6 + (wide ? 0 : 0.6), wide ? 6.2 : 8, { a: 'center', w: k.i === u.sel ? 600 : 450, c: k.i === u.sel ? INK : DIM });
    },
  },
  task: {
    items: () => [], draw(c, u) {
      const t = u.arg, A = AREA[t.area] || AREA.general; const big = !u.wide, z = big ? 6.4 : 5.2, lh = big ? 8.2 : 7; T(c, A[0], L, 11, big ? 6.6 : 5.2, { c: A[1], w: 600 }); const [l, tz] = best(c, t.title, big ? [9.4, 8.4, 7.4, 6.6] : [8, 7], u.W - 13, 4); l.forEach((s, i) => T(c, s, L, 22 + i * tz * 1.2, tz, { w: 600 })); let y = 24 + l.length * tz * 1.2;
      if (t.note) { wrap(c, t.note, z, u.W - 12, Math.max(1, Math.floor((72 - y) / lh))).forEach((s) => { T(c, s, L, y, z, { c: DIM }); y += lh; }); }
      T(c, big ? (when(t) ? `Due ${when(t)}` : 'No date') : [when(t) ? `Due ${when(t)}` : 'No date', { S: 'small', M: 'medium', L: 'large' }[t.size], { '15m': '15 minutes', '1h': 'an hour', deep: 'deep work' }[t.time]].filter(Boolean).join('  ·  '), L, 82, big ? 7 : 5.2, { c: t.group === 'Overdue' ? WARN : INK });
    },
  },
  office: {
    items: (u) => strip(u.D.team.length + 1, u.wide ? 76 : 75, u.wide ? 9 : 10.6, u.W, 3).map((t) => ({ ...t, focus: t.i ? u.D.team[t.i - 1].id : null })), window: (u) => [2.5, 2.5, u.W - 5, 72],
    draw(c, u) {
      const f = u.items[u.sel], a = f && f.focus && u.D.team.find((x) => x.id === f.focus);
      for (const t of u.items) { const m = u.D.team[t.i - 1], x = t.x + t.w / 2; if (!m) { T(c, 'All', x, t.y + (u.wide ? 6.1 : 7), u.wide ? 4.6 : 6, { a: 'center', w: t.i === u.sel ? 600 : 450 }); continue; } if (!u.wide) { c.beginPath(); c.arc(x, t.y + t.h / 2, 3.7, 0, 7); c.fillStyle = m.color; c.fill(); T(c, m.name[0], x, t.y + t.h / 2 + 1.9, 5.4, { a: 'center', w: 700, c: '#0b1622' }); continue; } c.beginPath(); c.arc(x, t.y + 3.1, 1.7, 0, 7); c.fillStyle = m.color; c.fill(); T(c, m.name, x, t.y + 8.1, 3.9, { a: 'center', c: t.i === u.sel ? INK : DIM, w: t.i === u.sel ? 600 : 450 }); }
      if (!u.wide) { const chip = (x, y, w, h) => { c.fillStyle = 'rgba(5,14,24,.6)'; c.beginPath(); c.roundRect(x, y, w, h, 2); c.fill(); }; if (!a) { const s = `${u.D.working} of ${u.D.team.length} working`; c.font = `600 6.8px ${FACE}`; chip(4, 4, c.measureText(s).width + 4.4, 10.4); T(c, s, L, 11.4, 6.8, { w: 600 }); return; } c.font = `600 8px ${FACE}`; chip(4, 4, c.measureText(a.name).width + 4.4, 11.6); c.font = `600 6.2px ${FACE}`; const sw = c.measureText(a.state).width + 4.4; chip(u.W - 4 - sw, 4, sw, 11.6); T(c, a.name, L, 12.4, 8, { w: 600 }); T(c, a.state, u.W - L, 12, 6.2, { a: 'right', c: a.state === 'Working' ? UP : WARN, w: 600 }); const l = wrap(c, a.said || a.doing, 6.2, u.W - 13, 2); chip(4, 71.6 - l.length * 7.4, u.W - 8, l.length * 7.4 + 1.8); l.forEach((s, i) => T(c, s, L, 70.8 - (l.length - 1 - i) * 7.4, 6.2)); return; }
      if (a) { const tag = (x, w, h) => { c.fillStyle = 'rgba(5,14,24,.55)'; c.beginPath(); c.roundRect(x, 4, w, h, 2); c.fill(); }; c.font = `600 6.6px ${FACE}`; const nw = c.measureText(a.name).width; c.font = `450 4.4px ${FACE}`; tag(4, Math.max(nw, c.measureText(a.role).width) + 4.4, 15); c.font = `600 5px ${FACE}`; const sw = c.measureText(a.state).width + 4.4; tag(u.W - 4 - sw, sw, 9); T(c, a.name, L, 10.6, 6.6, { w: 600 }); T(c, a.role, L, 16.6, 4.4, { c: DIM }); T(c, a.state, u.W - L, 10.6, 5, { a: 'right', c: a.state === 'Working' ? UP : WARN, w: 600 }); const l = wrap(c, a.said || a.doing, 4.7, u.W - 12, 2); c.fillStyle = 'rgba(5,14,24,.5)'; c.beginPath(); c.roundRect(4, 72.4 - l.length * 6, u.W - 8, l.length * 6 + 1.4, 2); c.fill(); l.forEach((s, i) => T(c, s, L, 71.4 - (l.length - 1 - i) * 6, 4.7)); } else T(c, `${u.D.working} of ${u.D.team.length} working`, L, 10, 5.4, { w: 600 });
    },
  },
  weather: {
    items: (u) => strip(u.wide ? 7 : 5, u.wide ? 58 : 55, u.wide ? 26 : 30, u.W, 3).map((t) => ({ ...t, day: t.i })),
    draw(c, u) {
      const d = u.D.weather; head(c, u, 'Bangkok', d ? '' : 'Loading'); if (!d) return; const i = Math.max(0, u.sel), q = d.days[i], [k, word] = SKY(i ? q.code : d.code), w = T(c, `${Math.round(i ? q.hi : d.now)}°`, L - 1, 42, 28, { w: 600 }), big = !u.wide, m = u.W - w - 13;
      if (big) { T(c, word, L + w + 2, 25, 7.6, { w: 600, fit: m }); T(c, `${Math.round(q.lo)}° to ${Math.round(q.hi)}°`, L + w + 2, 33.8, 6.4, { c: DIM, fit: m }); T(c, `Rain ${q.rain}%`, L + w + 2, 42, 6.4, { c: q.rain > 49 ? '#a8d4ff' : DIM, fit: m }); for (const t of u.items) { const p = d.days[t.i], x = t.x + t.w / 2; T(c, t.i ? new Date(p.date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }) : 'Now', x, t.y + 7.4, 6, { a: 'center', c: DIM }); sky(c, SKY(p.code)[0], x, t.y + 14.4, 0.46); T(c, `${Math.round(p.hi)}°`, x, t.y + 27.4, 7.4, { a: 'center', w: 600 }); } return; }
      T(c, word, L + w + 2, 28, 6, { w: 600, max: u.W - w - 12 }); T(c, `${Math.round(q.lo)}° to ${Math.round(q.hi)}°`, L + w + 2, 35.6, 5.2, { c: DIM }); T(c, `Rain ${q.rain}%`, L + w + 2, 42.6, 5.2, { c: q.rain > 49 ? '#a8d4ff' : DIM }); if (u.wide) sky(c, k, u.W - 18, 26, 1.4);
      for (const t of u.items) { const p = d.days[t.i], x = t.x + t.w / 2; T(c, t.i ? new Date(p.date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }) : 'Now', x, t.y + 6, 4.5, { a: 'center', c: DIM }); sky(c, SKY(p.code)[0], x, t.y + 12.4, 0.42); T(c, `${Math.round(p.hi)}°`, x, t.y + 23.6, 5.4, { a: 'center', w: 600 }); }
    },
  },
};

export class UI { // where you are, what is highlighted
  constructor(D, hook) { this.D = D; this.hook = hook; this.trail = []; this.sel = 0; this.scroll = 0; this.wide = false; this.page = 'home'; this.arg = null; this.px = 0; this.py = 0; this.touch = false; this.version = 0; this.zoom = [0, 1]; this.grip = 1; this.lay(); this.centre(); }
  lay(keep) { // work out the items again. keep: hold on to the highlighted one
    [this.W, this.H] = this.wide ? SIZE.wide : SIZE.tall; const P = PAGES[this.page];
    if (P.list) { this.all = P.list(this); this.see = Math.floor((this.H - P.top - 2) / (this.rowH = (!this.wide && P.tallH) || P.rowH)); this.sel = Math.max(0, Math.min(this.all.length - 1, this.sel)); this.scroll = Math.max(0, Math.min(this.all.length - this.see, Math.min(this.sel, Math.max(this.scroll, this.sel - this.see + 1)))); this.items = row(Math.min(this.see, this.all.length), P.top, this.rowH, this.W).map((t) => ({ ...t, i: t.i + this.scroll, key: this.all[t.i + this.scroll] })); }
    else { this.items = P.items(this); this.sel = Math.min(this.sel, this.items.length - 1); }
    this.px = Math.max(1, Math.min(this.W - 1, this.px)); this.py = Math.max(1, Math.min(this.H - 1, this.py)); this.version++;
  }
  get P() { return PAGES[this.page]; }
  item() { return this.P.list ? this.items[this.sel - this.scroll] : this.items[this.sel]; }
  centre() { const t = this.item(); const big = t && t.w > 20; this.px = t ? t.x + t.w * (big ? 0.84 : 0.5) : this.W / 2; this.py = t ? t.y + t.h * (big ? 0.66 : 0.5) : this.H / 2; }
  turn(wide) { if (wide !== this.wide) { const w = this.W, h = this.H; this.wide = wide; this.lay(); this.px *= this.W / w; this.py *= this.H / h; this.way = []; this.land(); } }
  // The pointer works like a mouse: it only ever moves from where it is, and it stays there when the thumb leaves or the page changes.
  // What it is on is highlighted; on empty space the last highlight stays. Lists roll when it pushes against their end
  move(dx, dy, raw) { // move(null, ms): put it back where it was that long ago. raw: exactly this far
    const now = performance.now(), gone = now - (this.padAt || -1e9), way = this.way = (this.way || []).filter((w) => now - w[0] < 700); this.padAt = now;
    if (dx === null) { const w = way.find((q) => now - q[0] <= dy); if (w) { this.px = w[1]; this.py = w[2]; } this.way = []; return this.hover(); }
    if (!raw) { const k = this.drag(Math.hypot(dx, dy) / Math.max(8, Math.min(60, gone))); dx *= k; dy *= k; } way.push([now, this.px, this.py]); this.touch = true; this.px = Math.max(1, Math.min(this.W - 1, this.px + dx)); const P = this.P; let y = this.py + dy;
    if (P.list && this.items.length) {
      const h = this.rowH, end = P.top + this.items.length * h - 1, more = this.scroll + this.see < this.all.length, d = y > end && more ? 1 : y < P.top + 1 && this.scroll > 0 ? -1 : 0;
      if (d) { this.push = (this.push || 0) + Math.abs(d > 0 ? y - end : P.top + 1 - y); y = d > 0 ? end : P.top + 1; if (this.push > h * 0.5) { this.push = 0; this.scroll += d; this.sel = d > 0 ? this.scroll + this.see - 1 : this.scroll; this.lay(true); } } else this.push = 0;
    }
    this.py = Math.max(1, Math.min(this.H - 1, y)); this.hover();
  }
  // Slow over something you can choose, and slowest over small things. A quick sweep crosses at full speed
  drag(v) { const at = this.under(0.01), t = at < 0 ? null : this.items[this.P.list ? at - this.scroll : at]; if (!t) return 1; const s = Math.min(t.w, t.h), slow = s < 12 ? 0.6 : s < 18 ? 0.74 : 0.88, k = Math.min(1, v / 0.11); return slow + (1 - slow) * k * k; }
  // The thumb has stopped: if the pointer is on the very edge of something, or just beside it, it slips a little way in
  settle(now) { const g = now - (this.padAt || -1e9); if (g < 140 || g > 700 || this.under() < 0 || this.under() !== this.sel) return; const t = this.item(); if (!t) return; const mx = Math.min(2.4, t.w * 0.25), my = Math.min(2.4, t.h * 0.25), x = Math.max(t.x + mx, Math.min(t.x + t.w - mx, this.px)), y = Math.max(t.y + my, Math.min(t.y + t.h - my, this.py)); this.px += (x - this.px) * 0.16; this.py += (y - this.py) * 0.16; }
  under(gap = 2.6) { // the one already lit up holds on for the last 0.8 mm, so it never flickers between two
    let best = -1, bd = gap; this.items.forEach((t, k) => { let d = Math.hypot(Math.max(t.x - this.px, 0, this.px - t.x - t.w), Math.max(t.y - this.py, 0, this.py - t.y - t.h)); if (d < 0.8 && (this.P.list ? k + this.scroll : k) === this.sel) d = -1; if (d < bd) { bd = d; best = k; } }); return best < 0 ? -1 : this.P.list ? best + this.scroll : best; }
  hover() { const P = this.P, at = this.under(); if (P.free) this.version++; if (at === this.sel || (at < 0 && !P.free)) return; this.sel = at; this.version++; const t = this.item(); if (t && t.set) { if (t.set.range !== this.range) this.zoom = [0, 1]; Object.assign(this, t.set); } this.hook('pick', t); }
  land() { if (!this.P.list && this.page !== 'home') return; const at = this.under(); if (at >= 0 && at !== this.sel) { this.sel = at; this.version++; } } // a new page came up under a pointer that did not move
  // a finger in the light: the pointer goes where the finger is, unless the pad was just used. True when it is on something that opens
  point(x, y, now) {
    if (now - (this.padAt || -1e9) < 1500) return false;
    const P = this.P; if (P.list && this.items.length && now - (this.rolled || 0) > 380) { const end = P.top + this.items.length * this.rowH, d = y > Math.min(end, this.H - 5) && this.scroll + this.see < this.all.length ? 1 : y < P.top - 2 && this.scroll > 0 ? -1 : 0; if (d) { this.rolled = now; this.scroll += d; this.sel = d > 0 ? this.scroll + this.see - 1 : this.scroll; this.lay(true); } }
    this.touch = true; this.px = Math.max(1, Math.min(this.W - 1, x)); this.py = Math.max(1, Math.min(this.H - 1, y)); this.hover(); const t = this.item(), on = this.under(); return on >= 0 && on === this.sel && !!t && !this.sure && !t.set && ['pin', 'say', 'go', 'key'].some((k) => t[k] !== undefined);
  }
  unsure() { const k = this.sure.say; this.sure = null; this.sel = Math.max(0, ['yes', 'later', 'no'].indexOf(k)); this.lay(); }
  tick(now) { this.settle(now); if (this.sure && now - this.sure.at > 9000) this.unsure(); if (this.sent && this.sent[3] && now > this.sent[3]) { this.sent = null; if (this.page === 'ask') this.no(); } }
  ask(now) { // first flick: choose. Second, at least 0.6 s later: send
    if (this.sent) return; if (!this.sure) { const t = this.item(); if (t) { this.sure = { say: t.say, at: now }; this.lay(); } return; } if (now - this.sure.at < 600) return;
    const a = this.arg, k = this.sure.say; this.sure = null; this.sent = ['Sending…', `${WORD[k]} to ${name(a.agent)}`, INK, 0]; this.lay();
    this.hook('answer', { id: a.id, say: k, done: (r) => { const end = (x, y, col, ms = 2600) => { if (this.page !== 'ask' || this.arg !== a) return; this.sent = [x, y, col, performance.now() + ms]; this.version++; }; if (r === k) { this.hook('answered'); end(k === 'yes' ? 'Yes, sent' : k === 'no' ? 'No, sent' : 'Moved to later', `${name(a.agent)} has your answer`, UP); } else if (r === 'sample') end('This was a sample', 'Nothing sent. Sign in to answer', WARN, 3600); else if (r === 'out') end('You are signed out', 'Sign in again under Settings', WARN, 3600); else if (r === 'unsure') end('Not confirmed', 'Check this one in HQ', WARN, 4600); else end('Already answered', `HQ says: ${WORD[r] || r}`, WARN, 3600); } });
  }
  yes() { const t = this.item(), P = this.P; if (this.page === 'ask') return this.ask(performance.now()); if (this.page === 'home' && t) return t.go === 'pin' ? this.hook('pin') : this.open(t.go); if (P.go && t) { const g = P.go(this, t); return g ? this.open(g.page, g.arg) : this.hook('nothing', 1); } if (this.page === 'office') return this.hook('close', true); this.hook('nothing', 1); }
  open(page, arg = null) { this.sure = this.sent = null; this.from = this.item(); this.trail.push([this.page, this.sel, this.scroll, this.arg]); Object.assign(this, { page, arg, sel: page === 'stock' ? -1 : 0, scroll: 0, range: '1d', touch: false, zoom: [0, 1], grip: 1 }); this.lay(); this.way = []; this.land(); this.hook('page', 1); }
  pinch(k) { // two thumbs apart: closer. A chart zooms round the pointer, the office moves in on the highlighted agent
    if (this.page === 'stock') { const [a, b] = this.zoom, m = a + (b - a) * Math.max(0, Math.min(1, this.touch ? (this.px - L) / (this.W - 12) : 0.5)), w = Math.max(0.08, Math.min(1, (b - a) / k)), f = (m - a) / (b - a || 1); let x = m - w * f; x = Math.max(0, Math.min(1 - w, x)); this.zoom = [x, x + w]; this.version++; return true; }
    if (this.page === 'office') { this.grip *= k; if (this.grip > 1.3) { this.grip = 1; if (!this.sel) this.pickNext(); this.hook('close', true); } else if (this.grip < 0.75) { this.grip = 1; this.hook('near', false); } return true; } return false;
  }
  pickNext() { this.sel = Math.min(this.items.length - 1, this.sel + 1); this.version++; this.hook('pick', this.item()); }
  pan(dx, slack) { // slack: the thumbs are zooming, so only a zoomed chart follows
    if (this.page === 'stock' && this.zoom[1] - this.zoom[0] < 0.99) { const w = this.zoom[1] - this.zoom[0], x = Math.max(0, Math.min(1 - w, this.zoom[0] - dx / (this.W - 12) * w)); this.zoom = [x, x + w]; this.version++; } else if (!slack) this.move(dx, 0); }
  no() { if (this.page === 'ask' && this.sure) return this.unsure(); this.sent = null; if (this.page === 'stock' && this.zoom[1] - this.zoom[0] < 0.99) { this.zoom = [0, 1]; this.version++; return; } if (this.page === 'office' && this.hook('close', false)) return; const b = this.trail.pop(); if (!b) return this.hook('nothing'); [this.page, this.sel, this.scroll, this.arg] = b; this.touch = false; this.lay(); this.from = this.item(); this.way = []; this.land(); this.hook('page', -1); }
}
export function draw(c, u) { c.clearRect(0, 0, 140, 88); c.textBaseline = 'alphabetic'; u.P.draw(c, u); }
