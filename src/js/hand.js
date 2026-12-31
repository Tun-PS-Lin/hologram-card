// Finds the hand in front of the hologram, so that real fingers cover the light and not the other way round.
//
// No model to download: the thumb on the trackpad shows what this hand looks like in this light. Everything around the
// card shows what the background looks like. A small table then says for each colour how likely it is to be hand.
// The rough shape is worked out here on a small picture; the shader sharpens its edge on the full camera picture.
export const G = 88, B = 32; // cells across the rough shape, steps along each side of the colour table
const LO = -0.9, HI = 1.1; // range of log colour ratios in the table
const LOG = new Float32Array(256).map((_, i) => Math.log(i + 10));
export const bin = (r, g, b) => { const u = (LOG[r] - LOG[g] - LO) / (HI - LO) * B, v = (LOG[b] - LOG[g] - LO) / (HI - LO) * B; return (v < 0 ? 0 : v >= B ? B - 1 : v | 0) * B + (u < 0 ? 0 : u >= B ? B - 1 : u | 0); };

export class Hand {
  constructor() {
    this.skin = new Float32Array(B * B); this.bg = new Float32Array(B * B); this.tab = new Uint8Array(B * B * 4); this.seen = 0; this.light = 120; this.power = 0; this.want = 0; this.n = 0; this.box = [0, 0, 1, 1];
    this.p = new Float32Array(G * G); this.q = new Float32Array(G * G); this.on = new Int32Array(G * G); this.st = new Int32Array(G * G); this.out = new Uint8Array(G * G * 4); this.core = new Float32Array(G * G); this.near = new Float32Array(G * G); this.where = new Uint8Array(G * G); this.lab = new Int32Array(G * G); this.fresh = false;
  }
  reset() { this.power = this.want = 0; this.core.fill(0); this.near.fill(0); }

  // px: [r, g, b, r, g, b, ...] taken from inside the thumb
  learn(px) {
    const n = px.length / 3; if (n < 12) return; const k = this.seen < 6 ? 0.35 : 0.06; let l = 0; const h = new Float32Array(B * B);
    for (let i = 0; i < px.length; i += 3) { h[bin(px[i], px[i + 1], px[i + 2])] += 1 / n; l += (px[i] + 2 * px[i + 1] + px[i + 2]) / 4 / n; }
    for (let i = 0; i < B * B; i++) this.skin[i] += (h[i] - this.skin[i]) * k; this.light = this.seen ? this.light + (l - this.light) * k : l; this.seen++;
  }
  table() { // hand or background, for every colour
    const S = this.soft(this.skin, 1.8), K = this.soft(this.bg, 0.8); // knuckles, palms and nails differ a little from the thumb, so the hand's colours are spread wider
    for (let i = 0; i < B * B; i++) { const s = S[i], b = K[i]; this.tab[i * 4] = s < 1e-5 ? 0 : 255 * s / (s + 0.55 * b + 0.0035); this.tab[i * 4 + 3] = 255; } this.fresh = true;
  }
  soft(a, sig) { const r = 4, g = []; let w = 0; for (let i = -r; i <= r; i++) { g.push(Math.exp(-i * i / 2 / sig / sig)); w += g[i + r]; } for (const d of [1, B]) { const o = new Float32Array(B * B); for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const v = a[y * B + x]; if (!v) continue; for (let i = -r; i <= r; i++) { const c = d === 1 ? x + i : y + i; if (c >= 0 && c < B) o[y * B + x + i * d] += v * g[i + r] / w; } } a = o; } return a; }

  // A fingertip pointing at the screen, in page millimetres, or null. mm(x, y): from cells to the page. size: the page
  // A finger comes in over an edge and ends in something narrow. The hand that holds the card comes in at the card's own edge, and does not count
  tip(mm, W, H, foot) {
    if (this.power < 0.5) return null; const { lab, where } = this; let best = null;
    for (let id = 1; id <= this.ids; id++) {
      const P = []; let ex = 0, ey = 0, en = 0, low = 0;
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const i = y * G + x; if (lab[i] !== id || where[i] !== 1) continue; const q = mm(x + 0.5, y + 0.5); P.push(q); let gate = !x || !y || x === G - 1 || y === G - 1; for (const m of [i - 1, i + 1, i - G, i + G]) if (m >= 0 && m < G * G && where[m] !== 1) gate = true; if (gate) { ex += q[0]; ey += q[1]; en++; if (foot(q) < 7) low++; } }
      if (P.length < 12 || en < 2 || low > en * 0.4) continue; ex /= en; ey /= en;
      let far = 0, t = null; for (const q of P) { const d = Math.hypot(q[0] - ex, q[1] - ey); if (d > far) { far = d; t = q; } } if (far < 13) continue;
      const a = mm(G / 2, G / 2), b = mm(G / 2 + 1, G / 2), c = mm(G / 2, G / 2 + 1), cell = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); let n = 0, sx = 0, sy = 0, s = 0; for (const q of P) { const d = Math.hypot(q[0] - t[0], q[1] - t[1]); if (d < 14) n++; if (d < 6) { sx += q[0]; sy += q[1]; s++; } }
      const end = n * cell; if (end < 60 || end > 400) continue; if (!best || far > best.far) best = { x: sx / s, y: sy / s, far, end };
    }
    return best;
  }

  // d: G x G picture (rgba) of the area round the card. where: per cell 0 = around, 1 = where the screen is, 2 = the card itself
  look(d, dt) {
    const { p, q, on, st, where, tab } = this; this.n++; if (!this.seen) { this.want = 0; this.power = 0; return; } const lo = this.light * 0.3, hi = Math.min(262, this.light * 2.1 + 20);
    for (let i = 0, j = 0; i < G * G; i++, j += 4) { const l = (d[j] + 2 * d[j + 1] + d[j + 2]) / 4; q[i] = where[i] === 2 || l < lo || l > hi ? 0 : tab[bin(d[j], d[j + 1], d[j + 2]) * 4] / 255; }
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const i = y * G + x, a = x ? i - 1 : i, b = x < G - 1 ? i + 1 : i, u = y ? G : 0, v = y < G - 1 ? G : 0; p[i] = (2 * q[i] + q[a] + q[b] + q[i - u] + q[i + v] + 0.5 * (q[a - u] + q[b - u] + q[a + v] + q[b + v])) / 8; on[i] = p[i] > 0.5 ? 1 : 0; }
    // keep shapes that come in from outside or over the card, and big ones in one piece; loose patches in the middle are background
    let hit = 0, area = 0, rim = 0, bits = 0, id = 0; this.lab.fill(0);
    for (let a = 0; a < G * G; a++) {
      if (on[a] !== 1) continue; let top = 0, n = 0, reach = 0, edge = 0, inside = 0; st[top++] = a; on[a] = 2;
      for (let k = 0; k < top; k++) { const i = st[k], x = i % G, y = i / G | 0; n++; if (where[i] === 1) inside++; if (!x || !y || x === G - 1 || y === G - 1) reach++; for (const [ok, m] of [[x > 0, i - 1], [x < G - 1, i + 1], [y > 0, i - G], [y < G - 1, i + G]]) { if (!ok) continue; if (where[m] === 2) reach++; else if (on[m] === 1) { on[m] = 2; st[top++] = m; } else if (!on[m]) edge++; } }
      const keep = n >= 26 && (reach >= 3 || (n >= 130 && edge < 11 * Math.sqrt(n))); if (!keep) { bits += n < 26 ? 1 : 0; for (let k = 0; k < top; k++) on[st[k]] = 3; } else { hit += inside; rim += edge; id++; if (inside >= 12) for (let k = 0; k < top; k++) this.lab[st[k]] = id; }
    }
    this.ids = id; for (let i = 0; i < G * G; i++) if (where[i] === 1) area++;
    // if much of the background passes for skin, or the shape is all frayed, better no effect than a hologram full of holes
    const share = hit / Math.max(1, area), ragged = rim / Math.max(20, Math.sqrt(hit + 40) * 9), fine = share < 0.4 && ragged < 1.75 && bits < 26; this.stats = { share, ragged, bits };
    this.want += ((fine ? 1 : 0) - this.want) * (1 - Math.exp(-dt * (fine ? 4 : 9))); this.power = Math.max(0, Math.min(1, (this.want - 0.35) / 0.3));
    const k = 1 - Math.exp(-dt * 45);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const i = y * G + x; let far = 0, all = 1; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = x + a, Y = y + b, m = X >= 0 && Y >= 0 && X < G && Y < G ? on[Y * G + X] === 2 || (where[Y * G + X] === 2 && on[i] === 2) : on[i] === 2; if (m) far = 1; else if (Math.abs(a) + Math.abs(b) < 3) all = 0; }
      this.near[i] += (far - this.near[i]) * k; this.core[i] += (all - this.core[i]) * k; this.out[i * 4] = this.core[i] * 255; this.out[i * 4 + 1] = this.near[i] * 255; this.out[i * 4 + 3] = 255;
    }
    if (this.n % 6 === 1 || this.n < 4) { // learn the background from everything that is not hand
      const h = new Float32Array(B * B); let n = 0; for (let i = 0, j = 0; i < G * G; i++, j += 4) if (where[i] !== 2 && this.near[i] < 0.3) { h[bin(d[j], d[j + 1], d[j + 2])]++; n++; } if (n > 200) for (let i = 0; i < B * B; i++) this.bg[i] += (h[i] / n - this.bg[i]) * (this.n < 4 ? 0.6 : 0.12); this.table();
    }
  }
}
