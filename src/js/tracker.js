// Follows the card in the camera picture.
//
// Three layers, so the hologram holds on when one of them fails:
//  1. squares: finds tiles anywhere in the picture and reads their code
//  2. pattern lock: slides the known pattern onto the picture from where the card should be by now.
//     This still works when tiles are smeared by movement, tilted, or half covered by fingers
//  3. momentum: if neither sees anything, carries on along the last movement for a moment
import { solve, homography, applyH, mul, mv, rodrigues, solvePose, squares, sharpen, samp, room, matToQuat } from './vision.js';

const D = Math.PI / 180;
import { CARD_W, CARD_H, THICK, ROW, PAD, CODES } from './card.js';
export const TILES = [];
const N = 20; // sample points along a tile: 0.4 cells apart, so many of them land on edges, where a shift shows
for (const body of ['front', 'back']) ROW.x.forEach((x, i) => TILES.push({ id: TILES.length, body, i, bits: CODES[body][i], x, y: ROW.y, ang: 0, mod: ROW.mod }));
for (const t of TILES) {
  const c = Math.cos(t.ang), s = Math.sin(t.ang), k = 3 * t.mod;
  t.at = (u, v) => [t.x + u * c + v * s, t.y - u * s + v * c, 0];
  t.corners = [t.at(-k, k), t.at(k, k), t.at(k, -k), t.at(-k, -k)];
  t.rot = []; let b = t.bits.split('').map(Number);
  for (let r = 0; r < 4; r++) { t.rot.push(b); const n = []; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) n.push(b[(3 - x) * 4 + y]); b = n; }
  t.px = new Float64Array(N * N); t.py = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) { const p = t.at(((i % N + 0.5) * 8 / N - 4) * t.mod, (4 - ((i / N | 0) + 0.5) * 8 / N) * t.mod); t.px[i] = p[0]; t.py[i] = p[1]; }
}
const cellOf = (t, x, y) => (x < 0 || y < 0 || x > 7 || y > 7 ? 0 : x === 0 || y === 0 || x === 7 || y === 7 ? 1 : x === 1 || y === 1 || x === 6 || y === 6 ? 0 : +t.bits[(y - 2) * 4 + x - 2]);
const of = (body) => TILES.filter((t) => t.body === body);
const SET = { front: of('front'), back: of('back') };

// The whole face as a small picture: 1 = light grey, 0 = card colour, a quarter of a millimetre per pixel
const MW = 384, MH = 200, MX = 48, MY = 25, MS = 4;
const MAP = {};
for (const side in SET) {
  let m = new Float32Array(MW * MH);
  for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) {
    let q = 0; for (const a of [1, 3, 5]) for (const b of [1, 3, 5]) { // averaged over the pixel, so edges land where they really are
      const x = (u + a / 6) / MS - MX, y = MY - (v + b / 6) / MS; let c = 0;
      for (const t of SET[side]) c = Math.max(c, cellOf(t, Math.floor((x - t.x) / t.mod + 4), Math.floor(4 - (y - t.y) / t.mod)));
      q += c / 9;
    }
    m[v * MW + u] = q;
  }
  const blur = (sig) => { // separable, in mm
    const r = Math.ceil(sig * MS * 2.6), g = []; let w = 0; for (let i = -r; i <= r; i++) { const k = Math.exp(-i * i / (2 * (sig * MS) ** 2)); g.push(k); w += k; }
    let a = m; for (const d of [1, MW]) { const o = new Float32Array(MW * MH); for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) { let q = 0; for (let i = -r; i <= r; i++) { const c = d === 1 ? u + i : v + i; if (c >= 0 && c < (d === 1 ? MW : MH)) q += g[i + r] * a[v * MW + u + i * d]; } o[v * MW + u] = q / w; } a = o; } return a;
  };
  const mod = SET[side][0].mod; MAP[side] = { sharp: blur(mod * 0.3), soft: blur(mod * 0.75) };
}
const peek = (m, x, y) => { const u = (x + MX) * MS - 0.5, v = (MY - y) * MS - 0.5; if (u < 0 || v < 0 || u > MW - 1.01 || v > MH - 1.01) return 0; const a = u | 0, b = v | 0, f = u - a, g = v - b, i = b * MW + a; return (m[i] * (1 - f) + m[i + 1] * f) * (1 - g) + (m[i + MW] * (1 - f) + m[i + MW + 1] * f) * g; };
for (const t of TILES) { t.sharp = t.px.map((x, i) => peek(MAP[t.body].sharp, x, t.py[i])); t.soft = t.px.map((x, i) => peek(MAP[t.body].soft, x, t.py[i])); }

// The row as one coarse shape: a pale strip with the dark trackpad under it. It can still be made out when the single squares are smeared to grey
const ROUGH = {}; for (const side in SET) { const x = [], y = [], v = []; for (let b = 24.4; b > 4; b -= 2.9) for (let a = -42; a <= 42; a += 3) { let q = 0; for (const i of [-1.2, 0, 1.2]) for (const j of [-1.2, 0, 1.2]) q += peek(MAP[side].soft, a + i, b + j) / 9; x.push(a); y.push(b); v.push(q); } ROUGH[side] = { x, y, v, n: x.length }; }

// What the pattern looks like after it moved during the exposure. mv: movement in that time {t: mm, w: radians}
const TB = new Float64Array(N * N);
function smear(t, p, m, soft, st = 1) {
  const map = MAP[t.body][soft ? 'soft' : 'sharp'], still = soft ? t.soft : t.sharp; if (!m) return still;
  const R = p.R, far = Math.hypot(...m.t) + Math.hypot(...m.w) * 40, n = Math.min(st > 2 ? 4 : st > 1 ? 6 : 7, 1 + Math.ceil(far / (t.mod * (soft ? 1 : 0.6)))); if (n < 2 || far < t.mod * 0.25) return still;
  for (let i = 0; i < N * N; i++) {
    if (st > 1 && ((i / N | 0) % st !== st >> 1 || i % N % st !== st >> 1)) continue;
    const x = t.px[i], y = t.py[i], a = R[0] * x + R[1] * y, b = R[3] * x + R[4] * y, c = R[6] * x + R[7] * y;
    const k = 1 / Math.max(80, c + p.t[2]), X = a + p.t[0], Y = b + p.t[1];
    let vx = m.t[0] + m.w[1] * c - m.w[2] * b, vy = m.t[1] + m.w[2] * a - m.w[0] * c, vz = m.t[2] + m.w[0] * b - m.w[1] * a;
    // back onto the plane along the line of sight
    const nz = R[2] * X + R[5] * Y + R[8] * (c + p.t[2]), nv = R[2] * vx + R[5] * vy + R[8] * vz, l = Math.abs(nz) > 20 ? nv / nz : 0;
    vx -= l * X; vy -= l * Y; vz -= l * (c + p.t[2]);
    const dx = R[0] * vx + R[3] * vy + R[6] * vz, dy = R[1] * vx + R[4] * vy + R[7] * vz; let q = 0;
    for (let j = 0; j < n; j++) { const h = (j + 0.5) / n - 0.5; q += peek(map, x - dx * h, y - dy * h); }
    TB[i] = q / n;
  }
  return TB;
}

// The back of the card is the front turned half way round and set 2 mm deeper. Same step both ways.
export const turn = (p) => ({ ...p, R: [-p.R[0], p.R[1], -p.R[2], -p.R[3], p.R[4], -p.R[5], -p.R[6], p.R[7], -p.R[8]], t: [p.t[0] - THICK * p.R[2], p.t[1] - THICK * p.R[5], p.t[2] - THICK * p.R[8]] });
export const facing = (p, x = 0, y = 0) => { const c = mv(p.R, [x, y, 0]).map((v, i) => v + p.t[i]); return -(p.R[2] * c[0] + p.R[5] * c[1] + p.R[8] * c[2]) / Math.hypot(...c); }; // 1 = square on, 0 = edge on

class Picture { // a grey crop of the frame with half and quarter size copies
  constructor() { this.l = [0, 1, 2, 3].map(() => ({ g: new Uint8Array(0), w: 0, h: 0 })); }
  grab(ctx, x, y, w, h) {
    this.x = x; this.y = y;
    const d = ctx.getImageData(x, y, w, h).data, n = w * h, a = this.l[0]; this.d = d;
    if (a.g.length < n) a.g = new Uint8Array(n);
    a.w = w; a.h = h; const g = a.g;
    for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (d[j] * 70 + d[j + 1] * 140 + d[j + 2] * 46) >> 8;
    this.made = 0;
  }
  level(k) {
    while (this.made < k) {
      const a = this.l[this.made], b = this.l[++this.made], W = a.w >> 1, H = a.h >> 1;
      if (b.g.length < W * H) b.g = new Uint8Array(W * H); b.w = W; b.h = H;
      for (let v = 0; v < H; v++) for (let u = 0, i = 2 * v * a.w; u < W; u++, i += 2) b.g[v * W + u] = (a.g[i] + a.g[i + 1] + a.g[i + a.w] + a.g[i + a.w + 1] + 2) >> 2;
    }
    return this.l[k];
  }
}

const I = new Float64Array(N * N), GX = new Float64Array(N * N), GY = new Float64Array(N * N), WT = new Float64Array(N * N);

// How well does the picture match the pattern if the card is at p? One score per tile, -1..1
function score(pic, p, tiles, K, lev, step = 1, soft = false, m = null) {
  const { g, w, h } = pic.level(lev), s = 1 / (1 << lev), [f, cx, cy] = K, out = [];
  for (const t of tiles) {
    const T = smear(t, p, m, soft, step); let n = 0, sT = 0, sI = 0, tt = 0, ii = 0, ti = 0;
    for (let i = 0; i < N * N; i++) {
      if (step > 1 && ((i / N | 0) % step !== step >> 1 || i % N % step !== step >> 1)) continue;
      const X = p.R[0] * t.px[i] + p.R[1] * t.py[i] + p.t[0], Y = p.R[3] * t.px[i] + p.R[4] * t.py[i] + p.t[1], Z = p.R[6] * t.px[i] + p.R[7] * t.py[i] + p.t[2];
      if (Z < 40) continue;
      const v = samp(g, w, h, (f * X / Z + cx - pic.x) * s - 0.5, (f * Y / Z + cy - pic.y) * s - 0.5);
      if (v < 0) continue;
      n++; sT += T[i]; sI += v; tt += T[i] * T[i]; ii += v * v; ti += T[i] * v;
    }
    const vt = tt - sT * sT / n, vi = ii - sI * sI / n, need = N * N / (step * step) * 0.6;
    out.push(n > need && vi > n * 9 ? (ti - sT * sI / n) / Math.sqrt(vt * vi) : 0);
  }
  return out;
}

// Look for the row near p, turned any way a wrist can turn it. Returns the best few places, best first
function hunt(pic, p, side, K, reach) {
  const [f, cx, cy] = K, mid = mv(p.R, [0, ROW.y, 0]).map((v, i) => v + p.t[i]), mm = f / mid[2], lev = Math.max(0, Math.min(3, Math.round(Math.log2(mm / 0.5)))), { g, w, h } = pic.level(lev), s = 1 / (1 << lev), Q = ROUGH[side], n = Q.n, ox = new Int32Array(n), oy = new Int32Array(n);
  let sT = 0, tt = 0; for (const v of Q.v) { sT += v; tt += v * v; } const vT = tt - sT * sT / n, mx = (f * mid[0] / mid[2] + cx - pic.x) * s - 0.5, my = (f * mid[1] / mid[2] + cy - pic.y) * s - 0.5, px = mm * s, found = [];
  const lay = (r) => { const R = mul(rodrigues(0, 0, r), p.R), m = mv(R, [0, ROW.y, 0]); for (let i = 0; i < n; i++) { const X = R[0] * Q.x[i] + R[1] * Q.y[i] - m[0], Y = R[3] * Q.x[i] + R[4] * Q.y[i] - m[1], Z = R[6] * Q.x[i] + R[7] * Q.y[i] - m[2] + mid[2], q = mid[2] / Z; ox[i] = Math.round((X * q) * px); oy[i] = Math.round((Y * q) * px); } return { R, m }; };
  const at = (u, v) => { let c = 0, sI = 0, ii = 0, ti = 0, sq = 0, tq = 0; for (let i = 0; i < n; i++) { const x = u + ox[i], y = v + oy[i]; if (x < 0 || y < 0 || x >= w || y >= h) continue; const I = g[y * w + x], T = Q.v[i]; c++; sI += I; ii += I * I; ti += T * I; sq += T; tq += T * T; } if (c < n * 0.62) return 0; const vi = ii - sI * sI / c, vt = c === n ? vT : tq - sq * sq / c; return vi > c * 30 ? (ti - sq * sI / c) / Math.sqrt(vt * vi) : 0; };
  const N = Math.ceil(reach * px / 2), U = Math.round(mx), V = Math.round(my);
  for (let k = -7; k <= 7; k++) { lay(k * 0.13); for (let a = -N; a <= N; a++) for (let b = -N; b <= N; b++) { const q = at(U + a * 2, V + b * 2); if (q > 0.45) found.push([q, U + a * 2, V + b * 2, k * 0.13]); } }
  found.sort((a, b) => b[0] - a[0]); const out = [];
  for (const c of found) { if (out.length > 3) break; if (out.some((o) => Math.hypot(o[1] - c[1], o[2] - c[2]) < 5 && Math.abs(o[3] - c[3]) < 0.2)) continue; let b = c; for (const dr of [-0.065, 0, 0.065]) { lay(c[3] + dr); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = at(c[1] + i, c[2] + j); if (q > b[0]) b = [q, c[1] + i, c[2] + j, c[3] + dr]; } } out.push(b); }
  return out.map(([q, u, v, r]) => { const { R, m } = lay(r), X = ((u + 0.5) / s + pic.x - cx) / f * mid[2], Y = ((v + 0.5) / s + pic.y - cy) / f * mid[2]; return { q, p: { R, t: [X - m[0], Y - m[1], mid[2] - m[2]] } }; });
}

// Slide and turn p until the pattern sits on the picture
// lean: how firmly to keep the lean it started with. In a smeared picture the lean is the first thing to go wrong
const FULL = Array.from({ length: N * N }, (_, i) => i), HALF = FULL.filter((i) => (i / N | 0) % 2 === 1 && i % N % 2 === 1);
function lock(pic, p, tiles, K, levels, move = null, lean = 0) {
  let { R, t } = p; const [f, cx, cy] = K, R0 = p.R;
  for (const [lev, iters, soft] of levels) {
    const IX = soft ? HALF : FULL, st = soft ? 2 : 1, NI = IX.length;
    const { g, w, h } = pic.level(lev), s = 1 / (1 << lev);
    for (let it = 0; it < iters; it++) {
      const A = new Float64Array(36), b = new Float64Array(6); let used = 0;
      for (const q of tiles) {
        const T = smear(q, { R, t }, move && move({ R, t }), soft, st); let n = 0, sT = 0, sI = 0;
        for (let ii = 0; ii < NI; ii++) { const i = IX[ii];
          const X = R[0] * q.px[i] + R[1] * q.py[i] + t[0], Y = R[3] * q.px[i] + R[4] * q.py[i] + t[1], Z = R[6] * q.px[i] + R[7] * q.py[i] + t[2];
          const u = (f * X / Z + cx - pic.x) * s - 0.5, v = (f * Y / Z + cy - pic.y) * s - 0.5;
          if (Z < 40 || u < 1 || v < 1 || u > w - 2.02 || v > h - 2.02) { I[i] = -1; continue; }
          I[i] = samp(g, w, h, u, v); GX[i] = (samp(g, w, h, u + 0.7, v) - samp(g, w, h, u - 0.7, v)) / 1.4 * s; GY[i] = (samp(g, w, h, u, v + 0.7) - samp(g, w, h, u, v - 0.7)) / 1.4 * s;
          WT[i] = 1; n++; sT += T[i]; sI += I[i];
        }
        if (n < NI * 0.6) continue;
        // brightness and contrast of this tile, ignoring points that don't fit (fingers, glare)
        let a = 0, c = 0;
        for (let r = 0; r < 3; r++) {
          let sw = 0, mT = 0, mI = 0, cT = 0, cI = 0;
          for (let ii = 0; ii < NI; ii++) { const i = IX[ii]; if (I[i] >= 0) { sw += WT[i]; mT += WT[i] * T[i]; mI += WT[i] * I[i]; } }
          mT /= sw; mI /= sw;
          for (let ii = 0; ii < NI; ii++) { const i = IX[ii]; if (I[i] >= 0) { cT += WT[i] * (T[i] - mT) ** 2; cI += WT[i] * (T[i] - mT) * (I[i] - mI); } }
          c = cI / cT; a = mI - c * mT; if (c < 6) break;
          for (let ii = 0; ii < NI; ii++) { const i = IX[ii]; if (I[i] >= 0) { const e = (I[i] - a) / c - T[i]; WT[i] = 1 / (1 + (e / 0.3) ** 2) ** 2; } }
        }
        if (c < 6) continue;
        used++;
        for (let ii = 0; ii < NI; ii++) { const i = IX[ii];
          if (I[i] < 0 || WT[i] < 0.02) continue;
          const x = R[0] * q.px[i] + R[1] * q.py[i], y = R[3] * q.px[i] + R[4] * q.py[i], z = R[6] * q.px[i] + R[7] * q.py[i], X = x + t[0], Y = y + t[1], iz = 1 / (z + t[2]);
          const gx = GX[i] / c * f * iz, gy = GY[i] / c * f * iz, gz = -(gx * X + gy * Y) * iz, e = (I[i] - a) / c - T[i], wt = WT[i];
          const J = [gz * y - gy * z, gx * z - gz * x, gy * x - gx * y, gx, gy, gz];
          for (let r = 0; r < 6; r++) { b[r] -= wt * J[r] * e; for (let k = r; k < 6; k++) A[r * 6 + k] += wt * J[r] * J[k]; }
        }
      }
      if (!used) return null;
      for (let r = 0; r < 6; r++) { for (let k = 0; k < r; k++) A[r * 6 + k] = A[k * 6 + r]; }
      for (let r = 0; r < 3; r++) A[r * 7] += soft ? 7 : 4; // don't let a weak picture spin it
      for (let r = 3; r < 6; r++) A[r * 7] += soft ? 0.001 : 0.004;
      if (lean) { const q = relRot(R0, R); for (let r = 0; r < 2; r++) { const l = soft ? lean / 4 : lean; A[r * 7] += l; b[r] -= l * q[r]; } }
      if (!solve(A, b, 6)) return null;
      const an = Math.hypot(b[0], b[1], b[2]), cap = an > 0.2 ? 0.2 / an : 1;
      R = mul(rodrigues(b[0] * cap, b[1] * cap, b[2] * cap), R); t = [t[0] + b[3], t[1] + b[4], t[2] + b[5]];
      if (!(t[2] > 60 && t[2] < 3000)) return null;
      if (an < 4e-4 && Math.hypot(b[3], b[4], b[5] * 0.3) < 0.02) break;
    }
  }
  return { R, t };
}

const UNIT = [[0, 0], [6, 0], [6, 6], [0, 6]];
function read(g, w, h, q, tol) { // which tile is this square?
  const H = homography(UNIT, q); if (!H) return null;
  const cell = (cx, cy) => { let s = 0, n = 0; for (const dx of [-0.2, 0.2]) for (const dy of [-0.2, 0.2]) { const [x, y] = applyH(H, cx + dx, cy + dy), v = samp(g, w, h, x, y); if (v >= 0) { s += v; n++; } } return n ? s / n : 128; };
  const edge = [], inner = [];
  for (let i = 0; i < 6; i++) edge.push(cell(i + 0.5, 0.5), cell(i + 0.5, 5.5));
  for (let i = 1; i < 5; i++) edge.push(cell(0.5, i + 0.5), cell(5.5, i + 0.5));
  for (let y = 1; y < 5; y++) for (let x = 1; x < 5; x++) inner.push(cell(x + 0.5, y + 0.5));
  const dark = edge.reduce((a, b) => a + b, 0) / 20, hi = inner.slice().sort((a, b) => b - a), bright = (hi[1] + hi[2]) / 2;
  if (bright - dark < 14) return null;
  const mid = (bright + dark) / 2; if (edge.filter((v) => v > mid).length > tol) return null;
  let best = null;
  for (const t of TILES) for (let r = 0; r < 4; r++) { let d = 0; for (let i = 0; i < 16; i++) if ((inner[i] > mid ? 1 : 0) !== t.rot[r][i]) d++; if (d <= tol && (!best || d < best.d)) best = { tile: t, r, d }; }
  return best;
}

const step = (p, v, dt) => ({ R: mul(rodrigues(v.w[0] * dt, v.w[1] * dt, v.w[2] * dt), p.R), t: p.t.map((x, i) => x + v.t[i] * dt) });
const relRot = (A, B) => { // rotation vector taking A to B
  const M = mul(B, [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]]), q = matToQuat(M), s = q[3] < 0 ? -1 : 1, l = Math.hypot(q[0], q[1], q[2]), a = 2 * Math.atan2(l, q[3] * s);
  return l < 1e-9 ? [0, 0, 0] : [q[0], q[1], q[2]].map((v) => v / l * a * s);
};

class Body { // one thing being followed
  constructor() { this.p = this.good = null; this.goodAt = -1e9; this.v = { t: [0, 0, 0], w: [0, 0, 0] }; this.time = 0; this.how = 'lost'; this.run = 0; this.side = 'front'; }
  base() { return this.cam && this.p ? { R: mul(this.cam, this.p.R), t: mv(this.cam, this.p.t) } : this.p; } // the last position, seen from where the phone points now
  guess(now) { // where it should be by now
    if (!this.p) return null; const dt = Math.min(0.25, (now - this.time) / 1000), k = 0.12, e = k * (1 - Math.exp(-dt / k)); // movement fades out
    return step(this.base(), this.v, e);
  }
  took(p, now, trust = 1, sure = true) {
    const dt = (now - this.time) / 1000;
    if (this.p && dt > 0.004 && dt < 0.3) {
      const o = this.base(), vt = p.t.map((x, i) => (x - o.t[i]) / dt), vw = relRot(o.R, p.R).map((x) => x / dt), m = trust > 0.8 ? 0.7 : 0.5;
      if (Math.hypot(...vt) < 6000 && Math.hypot(...vw) < 40) this.v = { t: vt.map((x, i) => this.v.t[i] + (x - this.v.t[i]) * m), w: vw.map((x, i) => this.v.w[i] + (x - this.v.w[i]) * m) };
      this.run++;
    } else { this.v = { t: [0, 0, 0], w: [0, 0, 0] }; this.run = 0; }
    this.p = p; this.time = now; this.cam = null; if (sure) { this.good = p; this.goodAt = now; }
  }
}

export class Tracker {
  constructor() { this.shutter = 1 / 70; this.reset(); this.pic = new Picture(); }
  reset() { this.card = new Body(); this.n = 0; this.thumb = null; this.thumbs = []; this.scores = [0, 0, 0, 0, 0]; }

  // now: milliseconds. turnOf(t0, t1): how the phone itself turned, if known. Returns null or {R, t, side, how, age}: where the front of the card is
  frame(ctx, w, h, K, now, turnOf = null) { this.rough = [];
    this.n++; const C = this.card; C.cam = C.p && turnOf ? turnOf(C.time, now) : null; const seen = {}, gone = !C.p || now - C.time > 500;
    if (gone || (C.how === 'guess' && this.n % 2)) this.pic.grab(ctx, 0, 0, w, h); // look everywhere as soon as it slips away
    else {
      const p = C.guess(now), [f, cx, cy] = K, z = Math.max(80, p.t[2]), sp = Math.hypot(...C.v.t) * f / z * 0.03, x = f * p.t[0] / z + cx, y = f * p.t[1] / z + cy, r = f * Math.hypot(CARD_W, CARD_H) / 2 / z * 1.15 * (C.how === 'guess' || C.how === 'felt' ? 1.35 : 1) + 14 + Math.min(120, sp);
      const x0 = Math.max(0, x - r | 0), y0 = Math.max(0, y - r | 0), x1 = Math.min(w, x + r | 0), y1 = Math.min(h, y + r | 0);
      if (x1 - x0 < 40 || y1 - y0 < 40) { this.done(C, null, now); return this.out(now); }
      this.pic.grab(ctx, x0, y0, x1 - x0, y1 - y0);
    }
    this.find(seen, w, gone ? 1 : 2, K[0], gone); this.settle(C, seen, K, now, w); return this.out(now);
  }
  adopt(p) { const C = this.card; if (C.p) { C.p = { R: p.R, t: p.t }; if (C.how === 'seen') C.good = C.p; } } // the filtered position is the better starting point for the next picture
  out(now) { const C = this.card; return C.p ? { ...C.p, side: C.side, how: C.how, age: now - C.time, flips: this.flips || 0, pts: C.how === 'guess' ? null : this.points, body: C.p && C.side === 'back' ? turn(C.p) : C.p } : null; }

  find(seen, w, tol, f, lost) { // layer 1
    const a = this.pic.l[0], n = a.w * a.h, tile = this.card.p && !lost ? f * ROW.mod * 8 / Math.max(80, this.card.p.t[2]) : 0, half = n > 330000 || (tile > 40 && n > 6e4); room(n);
    const s = half ? 2 : 1, src = half ? this.pic.level(1) : a, long = Math.max(src.w, src.h);
    for (let q of squares(src.g, src.w, src.h, half ? Math.max(15, src.w / 26 | 1) : Math.max(17, Math.min(61, long / 9 | 1)), half ? 9 : 11)) {
      if (half) q = q.map(([x, y]) => [x * 2 + 0.5, y * 2 + 0.5]);
      const side = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]), f = sharpen(a.g, a.w, a.h, q, Math.min(4, Math.max(2, side * 0.09)) * (half ? 1.25 : 1));
      if (!f) continue;
      const m = read(a.g, a.w, a.h, f, tol); if (!m) continue;
      const c = [0, 1, 2, 3].map((i) => f[(i + m.r) % 4]).map(([x, y]) => [x + this.pic.x + 0.5, y + this.pic.y + 0.5]);
      const o = seen[m.tile.id]; if (!o || side > o.side) seen[m.tile.id] = { tile: m.tile, q: c, side };
    }
  }

  settle(B, seen, K, now, w) {
    const pic = this.pic, dt = (now - B.time) / 1000, guess = B.p && dt < 0.5 ? B.guess(now) : null;
    const asSide = (p, side) => (side === 'back' ? turn(p) : p);
    const good = (s) => { const o = s.slice().sort((a, b) => b - a); return o.length > 1 ? (o[0] + o[1]) / 2 : o[0]; };
    // how far it moved while the shutter was open, if it is at p now. Uses the last sure position
    const recent = B.p && dt < 0.2;
    const mover = (side, ex) => (recent ? (p) => { const q = asSide(B.p, side), k = ex / dt; return { t: p.t.map((v, i) => (v - q.t[i]) * k), w: relRot(q.R, p.R).map((v) => v * k) }; } : null);
    const judge = (p, side, mo) => { const m = K[0] * SET[side][0].mod / p.t[2], sc = score(pic, p, SET[side], K, m > 9 ? 1 : 0, 1, false, mo && mo(p)); return { p, side, sc, q: good(sc), top: Math.max(...sc) }; };
    const quick = Math.min(1, Math.max(0, ((guess ? Math.hypot(...guess.t.map((v, i) => v - B.p.t[i])) / Math.max(dt, 0.004) : 0) * this.shutter - 1) / 2.5)), stiff = quick * 0.09 / (0.03 + 0.5 * Math.hypot(...B.v.w) * Math.min(dt, 0.1)) ** 2;
    // tiles in a row look alike when smeared, so the pattern can settle one tile off. Try a step to either side and keep whichever explains more
    const total = (sc) => sc.reduce((a, v) => a + Math.max(0, v), 0), pitch = ROW.x[1] - ROW.x[0];
    const step1 = (j, mo) => { if (Math.min(...j.sc) > 0.55) return j; let out = j; for (const d of [-pitch, pitch]) { const c = { R: j.p.R, t: j.p.t.map((v, i) => v + j.p.R[i * 3] * d) }, q = judge(c, j.side, mo), lev = this.levels(c, K, j.side, false); if (total(score(pic, c, SET[j.side], K, lev[0][0], 2, true, mo && mo(c))) < total(j.sc) - 0.9) continue; const k = lock(pic, c, SET[j.side], K, lev, mo, stiff); if (!k || facing(k) < 0.06) continue; const n = judge(k, j.side, mo); if (total(n.sc) > total(out.sc) + 0.12) out = { ...j, ...n, obj: null, img: null }; } return out; };
    let best = null;
    for (const side of ['front', 'back']) { // layer 1 found something
      const got = SET[side].map((t) => seen[t.id]).filter(Boolean); if (!got.length) continue;
      const obj = [], img = []; for (const g of got) { obj.push(...g.tile.corners); img.push(...g.q); }
      const prior = guess && facing(asSide(guess, side)) > 0 ? asSide(guess, side) : null, mo = mover(side, this.shutter);
      let p = solvePose(obj, img, K, prior); if (!p || p.err > 2.6) continue;
      let turned = false; if (got.length > 1 && p.other && prior && quick < 0.3) { // a flat card has a mirror-image second answer. Keep to one, but change over if the other keeps fitting better
        const o = p.other, d = (p.err ** 2 - o.err ** 2) / (Math.min(p.err, o.err) ** 2 + 0.02); this.doubt = Math.max(0, (this.doubt || 0) + Math.max(-0.5, Math.min(0.5, d - 0.03))); if (this.doubt > 4) { this.doubt = 0; p = o; turned = true; this.flips = (this.flips || 0) + 1; }
      } else if (p && !p.other) this.doubt = 0;
      let j = judge(p, side, mo); const pace = mo ? Math.hypot(...mo(p).t) : 0;
      if (pace > 1.5 || got.length < 2) { // smeared, or only one tile: settle on the whole pattern
        const use = SET[side].filter((t, i) => seen[t.id] || j.sc[i] > 0.62), k = lock(pic, p, use, K, this.levels(p, K, side, true), mo);
        if (k && facing(k) > 0) { const jj = judge(k, side, mo); if (jj.q > j.q - 0.005) j = jj; }
      } else { j.obj = obj; j.img = img;
      }
      if (got.length < 3 && prior && !turned) { // few tiles read: believe the last sure position at least as much
        const k = lock(pic, prior, SET[side], K, this.levels(prior, K, side, false), mo, stiff); if (k && facing(k) > 0) { const jj = judge(k, side, mo); if (jj.q > j.q - 0.03) j = got.length > 1 ? jj : step1(jj, mo); }
      }
      if (got.length < 2 && guess) { const g = asSide(guess, side), far = Math.hypot(...p.t.map((v, i) => (v - g.t[i]) * (i === 2 ? 0.4 : 1))), tw = Math.hypot(...relRot(g.R, p.R)); if (far > 60 + 3000 * dt || tw > 0.9 + 8 * dt || j.top < 0.7) continue; } // one tile alone must make sense
      if ((j.top > 0.6 || got.length > 1) && (!best || j.q + got.length * 0.1 > best.q + best.n * 0.1)) best = { ...j, n: got.length, how: 'seen', mo, pace };
    }
    if (!best && guess) { // layer 2
      for (const side of B.run > 4 && dt < 0.12 ? [B.side] : [B.side, B.side === 'front' ? 'back' : 'front']) {
        const tiles = SET[side], some = [tiles[0], tiles[2], tiles[4]];
        for (const s0 of B.run < 2 || dt > 0.045 ? [guess] : [guess, B.base()]) {
          let p = asSide(s0, side); if (facing(p) < 0.1) continue;
          const m = K[0] * tiles[0].mod / p.t[2], lev = m > 11 ? 2 : m > 5.5 ? 1 : 0, sp = Math.hypot(...B.v.t) * Math.min(dt, 0.1), mo = mover(side, this.shutter);
          const reach = Math.min(45, B.run < 2 ? 45 : 12 + sp * 0.8 + 260 * Math.max(0, dt - 0.04)), st = 3.6, tried = [], n = Math.ceil(reach / st);
          let top = -1, ring = 0;
          for (let r = 0; r <= n && !(top > 0.6 && r > ring + 2); r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b += Math.abs(a) === r ? 1 : Math.max(1, 2 * r)) { // outwards from the best guess
            const c = { R: p.R, t: [p.t[0] + a * st, p.t[1] + b * st, p.t[2]] }, v = good(score(pic, c, some, K, lev, 4, true, mo && mo(c))) - Math.hypot(a, b) * 0.006;
            tried.push([v, c]); if (v > top) { top = v; ring = r; }
          }
          tried.sort((x, y) => y[0] - x[0]);
          if (top < 0.62) for (const [, c] of tried.slice(0, 4)) for (const r of [-0.42, -0.21, 0.21, 0.42]) { // a quick twist of the wrist
            const q = { R: mul(rodrigues(0, 0, r), c.R), t: c.t }; tried.push([good(score(pic, q, some, K, lev, 2, true, mo && mo(q))), q]);
          }
          tried.sort((x, y) => y[0] - x[0]);
          for (const [v, c] of [tried[0], tried.find((x) => Math.hypot(x[1].t[0] - tried[0][1].t[0], x[1].t[1] - tried[0][1].t[1]) > 7)].filter(Boolean)) {
            if (!(v > 0.25)) continue;
            const k = lock(pic, c, tiles, K, this.levels(c, K, side, false), mo, stiff); if (!k || facing(k) < 0.06) continue;
            const j = step1(judge(k, side, mo), mo), kk = j.p, soft = good(score(pic, kk, tiles, K, lev, 1, true, mo && mo(kk)));
            const jump = Math.hypot(...kk.t.map((x, i) => (x - p.t[i]) * (i === 2 ? 0.5 : 1))), spin = Math.hypot(...relRot(p.R, kk.R));
            if (jump < reach + 18 && spin < 0.6 + dt * 5 && (j.q > 0.62 || soft > 0.76) && (!best || Math.max(j.q, soft) > best.q)) best = { ...j, q: Math.max(j.q, soft), how: 'locked', mo };
          }
          if (best && best.q > 0.8) break;
        }
        if (best) break;
      }
    }
    if (!best && B.good && now - B.goodAt < 900) { // layer 3: the whole row, at any angle. Distance and lean come from the last clear view: a smeared picture says little about them
      const side = B.side, last = asSide(B.base(), side), from = asSide(B.good, side), mid = [0, ROW.y, 0], c0 = mv(last.R, mid).map((v, i) => v + last.t[i]), m0 = mv(from.R, mid), start = { R: from.R, t: [c0[0] - m0[0], c0[1] - m0[1], from.t[2]] };
      if (facing(start) > 0.15) {
        const wide = hunt(pic, start, side, K, Math.min(70, 34 + 300 * dt)), turnOf = relRot(from.R, last.R)[2]; this.hunted = wide.map((c) => [+c.q.toFixed(2), Math.round(relRot(from.R, c.p.R)[2] * 57), Math.round(c.p.t[0]), Math.round(c.p.t[1])]); this.rough = wide.filter((c) => c.q > 0.52).map((c) => ({ ...c, off: Math.abs(relRot(from.R, c.p.R)[2]) }));
        for (const c of wide.slice(0, 2)) { if (c.q < 0.55) break; const spin = relRot(from.R, c.p.R)[2]; if (Math.abs(spin - turnOf) > 0.35 + 9 * dt) continue; const mo = mover(side, this.shutter); let j = null;
          const k = lock(pic, c.p, SET[side], K, this.levels(c.p, K, side, false).slice(0, 1), mo, stiff + 12);
          for (const [p, m] of [[k, mo], [c.p, mo]]) { if (!p || facing(p) < 0.1 || Math.hypot(...relRot(c.p.R, p.R)) > 0.3 || Math.hypot(...p.t.map((v, i) => (v - c.p.t[i]) * (i === 2 ? 0.3 : 1))) > 12) continue; const l = this.levels(p, K, side, false)[0][0], sc = score(pic, p, SET[side], K, l, 2, true, m && m(p)), q = good(sc); if (!j || q > j.q) j = { p, side, sc, q, top: Math.max(...sc) }; }
          if (j && j.q > 0.36 && j.q + c.q > 1.1 && (!best || j.q + c.q > best.q + best.rough)) best = { ...j, rough: c.q, how: j.q > 0.74 ? 'locked' : 'felt', mo }; }
      }
    }
    if (best && best.rough !== undefined && guess) { // smeared squares look alike. A jump along the row by about one square, with no twist to explain it, is a slip and not a movement
      const g = asSide(guess, best.side), d = best.p.t.map((v, i) => v - g.t[i]), R = best.p.R, along = Math.abs(d[0] * R[0] + d[1] * R[3] + d[2] * R[6]); if (best.how === 'felt' ? Math.abs(relRot(asSide(B.good, best.side).R, R)[2]) < 0.13 : along > pitch * 0.55 && Math.abs(relRot(g.R, R)[2]) < 0.14 + 0.5 * dt) best = null;
    }
    if (best && best.mo && recent && best.how !== 'felt') { // learn how long this phone keeps its shutter open
      const go = best.mo(best.p), far = Math.hypot(...go.t);
      if (far > 4) { const v = [0.65, 1, 1.5].map((k) => judge(best.p, best.side, mover(best.side, this.shutter * k)).q), i = v.indexOf(Math.max(...v)); this.shutter = Math.max(0.004, Math.min(0.033, this.shutter * [0.93, 1, 1.07][i])); }
    }
    if (best) { // the points this answer rests on, for the filter
      if (best.obj) this.points = { obj: best.obj, img: best.img, loose: (best.n > 2 ? 1 : best.n > 1 ? 2 : 4) * (1 + 0.25 * (best.pace || 0)) };
      else { const obj = [], img = []; SET[best.side].forEach((t, i) => { if (best.sc[i] < 0.45 && best.rough === undefined) return; for (const c of t.corners) { const q = mv(best.p.R, c), z = q[2] + best.p.t[2]; obj.push(c); img.push([K[0] * (q[0] + best.p.t[0]) / z + K[1], K[0] * (q[1] + best.p.t[1]) / z + K[2]]); } }); this.points = { obj, img, loose: best.how === 'felt' ? 6 : best.q > 0.9 ? 1.3 + 1.3 * Math.max(quick, Math.min(1, (best.pace || 0) / 3)) : 2.6 }; }
    }
    this.done(B, best, now, K);
  }
  levels(p, K, side, close) { // coarse to fine
    const m = K[0] * SET[side][0].mod / p.t[2], c = m > 11 ? 2 : m > 5.5 ? 1 : 0;
    return close ? [[Math.max(0, c - 1), 6, false]] : [[c, 8, true], [Math.max(0, c - 1), 7, false]];
  }
  done(B, best, now, K) {
    if (!best) { B.how = 'guess'; this.thumb = null; this.thumbs = []; this.skin = null; this.scores = [0, 0, 0, 0, 0]; return; }
    B.how = best.how; B.side = best.side;
    this.scores = best.sc; if (best.side === 'front') this.touch(best.p, K); else { this.thumb = null; this.thumbs = []; this.skin = null; }
    B.took(best.side === 'back' ? turn(best.p) : { R: best.p.R, t: best.p.t }, now, best.q, best.how !== 'felt');
  }

  // Where is the thumb on the trackpad? The pad is dark, so a thumb shows as a bright shape that comes in over an edge.
  // Result: {x, y} of its tip in card millimetres, or null
  touch(p, K) {
    this.thumb = null; this.thumbs = []; this.skin = null; const { g, w, h } = this.pic.l[0], [f, cx, cy] = K, R = p.R, t = p.t;
    const at = (x, y) => { const z = R[6] * x + R[7] * y + t[2]; return samp(g, w, h, f * (R[0] * x + R[1] * y + t[0]) / z + cx - this.pic.x - 0.5, f * (R[3] * x + R[4] * y + t[1]) / z + cy - this.pic.y - 0.5); };
    const lv = [0, 0], k = [0, 0]; // how dark is the card and how bright is the grey right now? Read from the clear tiles
    this.scores.forEach((s, i) => { if (s < 0.6) return; const T = SET.front[i]; for (let j = 0; j < N * N; j += 3) { const c = T.sharp[j] > 0.93 ? 1 : T.sharp[j] < 0.06 ? 0 : -1; if (c < 0) continue; const v = at(T.px[j], T.py[j]); if (v >= 0) { lv[c] += v; k[c]++; } } });
    if (!k[0] || !k[1]) return; const dark = lv[0] / k[0], con = lv[1] / k[1] - dark; if (con < 12) return; const cut = dark + con * 0.27;
    for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) ON[j * PW + i] = at((i + 0.5) * PS - PAD.x, (j + 0.5) * PS - PAD.y + PAD.cy) > cut ? 1 : 0;
    const all = []; // bright shapes that reach an edge
    for (let a = 0; a < PW * PH; a++) {
      if (ON[a] !== 1) continue; let top = 0, n = 0, edge = 0, ex = 0, ey = 0, sx = 0, sy = 0; const id = 2 + a; STACK[top++] = a; ON[a] = id;
      while (top) { const q = STACK[--top], i = q % PW, j = q / PW | 0; n++; sx += i; sy += j; if (!i || !j || i === PW - 1 || j === PH - 1) { edge++; ex += i; ey += j; }
        if (i && ON[q - 1] === 1) { ON[q - 1] = id; STACK[top++] = q - 1; } if (i < PW - 1 && ON[q + 1] === 1) { ON[q + 1] = id; STACK[top++] = q + 1; } if (j && ON[q - PW] === 1) { ON[q - PW] = id; STACK[top++] = q - PW; } if (j < PH - 1 && ON[q + PW] === 1) { ON[q + PW] = id; STACK[top++] = q + PW; } }
      if (edge > 2 && n >= 24) all.push({ id, n, ex: ex / edge, ey: ey / edge, sx: sx / n, sy: sy / n });
    }
    all.sort((a, b) => b.n - a.n); if (!all.length || all[0].n > PW * PH * 0.86) return;
    this.thumbs = all.slice(0, 2).map((s) => {
      let ax = s.sx - s.ex, ay = s.sy - s.ey; const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l; let far = -1e9; // furthest from where it came in = the tip
      for (let q = 0; q < PW * PH; q++) if (ON[q] === s.id) far = Math.max(far, (q % PW) * ax + (q / PW | 0) * ay);
      let sw = 0, x = 0, y = 0; for (let q = 0; q < PW * PH; q++) if (ON[q] === s.id) { const i = q % PW, j = q / PW | 0, d = far - i * ax - j * ay, wt = Math.exp(-((d / 3.4) ** 2)); sw += wt; x += wt * i; y += wt * j; }
      return { in: [ax, ay], x: (x / sw + 0.5) * PS - PAD.x, y: (y / sw + 0.5) * PS - PAD.y + PAD.cy, area: s.n * PS * PS };
    }); this.thumb = this.thumbs[0];
    const d = this.pic.d, id = all[0].id, px = this.skin = []; // what colour is it? Taken well inside the shape
    for (let j = 1; j < PH - 1; j++) for (let i = 1; i < PW - 1; i++) { const q = j * PW + i; if (ON[q] !== id || ON[q - 1] !== id || ON[q + 1] !== id || ON[q - PW] !== id || ON[q + PW] !== id || (i + j) % 2) continue; const x = (i + 0.5) * PS - PAD.x, y = (j + 0.5) * PS - PAD.y + PAD.cy, z = R[6] * x + R[7] * y + t[2], u = Math.round(f * (R[0] * x + R[1] * y + t[0]) / z + cx - this.pic.x - 0.5), v = Math.round(f * (R[3] * x + R[4] * y + t[1]) / z + cy - this.pic.y - 0.5); if (u < 0 || v < 0 || u >= w || v >= h) continue; const k = (v * w + u) * 4; px.push(d[k], d[k + 1], d[k + 2]); }
  }
}
const PS = 1.2, PW = Math.floor(2 * PAD.x / PS), PH = Math.floor(2 * PAD.y / PS), ON = new Int32Array(PW * PH), STACK = new Int32Array(PW * PH);

export { matToQuat };
