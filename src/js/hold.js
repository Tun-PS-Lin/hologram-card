// Keeps the screen glued to the card.
//
// Position and turn in the picture are measured very well, so they are followed at once: any smoothing there
// would lag behind a trembling hand and look like shaking. Lean and distance are measured poorly, and a small
// error there swings the far end of the screen, so they only change as fast as the evidence supports.
// This is a Kalman filter on the card's pose, fed with the corner points found in each picture.
import { ROW } from './card.js';
import { solve, mul, mv, rodrigues, matToQuat } from './vision.js';

const MID = [0, ROW.y, 0]; // turn about the middle of the pattern
const inv6 = (A) => { const out = new Float64Array(36); for (let c = 0; c < 6; c++) { const M = Float64Array.from(A), b = new Float64Array(6); b[c] = 1; if (!solve(M, b, 6)) return null; for (let r = 0; r < 6; r++) out[r * 6 + c] = b[r]; } return out; };
const rot = (A, B) => { const q = matToQuat(mul(B, [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]])), s = q[3] < 0 ? -1 : 1, l = Math.hypot(q[0], q[1], q[2]); if (l < 1e-9) return [0, 0, 0]; const a = 2 * Math.atan2(l, q[3] * s) * s / l; return [q[0] * a, q[1] * a, q[2] * a]; };

export class Hold {
  constructor() { this.R = null; this.noise = 0.25; }
  reset() { this.R = null; }
  // obj, img: matching points (card mm, picture px). K: [focal, cx, cy]. loose: how much less to trust them
  // cam: how the phone itself turned since the last picture, if its motion sensor told us
  push(first, obj, img, K, now, loose = 1, cam = null) {
    const dt = Math.min(0.1, Math.max(0.004, (now - (this.time ?? 0)) / 1000));
    if (!this.R || now - this.time > 600) { this.noise = 0.25; this.R = first.R.slice(); this.c = mv(first.R, MID).map((v, i) => v + first.t[i]); this.P = new Float64Array(36); [4e-3, 4e-3, 1e-4, 1, 1, 60].forEach((v, i) => { this.P[i * 7] = v; }); this.w = [0, 0, 0]; this.v = [0, 0, 0]; this.more = [0, 0, 0]; this.gap = [0, 0, 0]; this.time = now; return this.out(); }
    if (cam && this.R) { this.R = mul(cam, this.R); this.c = mv(cam, this.c); this.w = mv(cam, this.w); this.v = mv(cam, this.v); }
    if (obj.length < 4) return this.coast(now);
    if (loose < 1.5) { // far from where it was expected, and clearly seen: jump there rather than glide
      const m = mv(first.R, MID).map((v, i) => v + first.t[i]), e = this.c.map((v, i) => v + this.v[i] * dt * 0.6), far = Math.hypot(m[0] - e[0], m[1] - e[1]), roll = Math.abs(rot(this.R, first.R)[2]);
      if (far > 22 || roll > 0.24 || Math.abs(m[2] - this.c[2]) > 0.25 * m[2]) { this.R = null; return this.push(first, obj, img, K, now, loose); }
    }
    const [f, cx, cy] = K, z = this.c[2], sw = Math.hypot(...this.w), sv = Math.hypot(...this.v);
    // expected movement, faded out so that noise is not carried on
    const kw = sw * sw / (sw * sw + 0.5), kv = sv * sv / (sv * sv + 45 * 45);
    // a small lean error that keeps pointing the same way is not noise: work it off gently
    const lg = Math.hypot(...this.gap), nk = lg > 0.012 ? (1 - 0.012 / lg) * (1 - Math.exp(-dt * 5)) : 0;
    const R0 = mul(rodrigues(...this.w.map((x, i) => x * dt * kw + (i < 2 ? this.gap[i] * nk : 0))), this.R), c0 = this.c.map((x, i) => x + this.v[i] * dt * kv);
    const pts = obj.map((p) => mv(R0, [p[0] - MID[0], p[1] - MID[1], p[2] - MID[2]]));
    const run = (more) => { // more: extra freedom for lean and distance, when the picture demands it
      const h = dt * 60, lean = (0.0007 + 0.30 * sw * dt * dt * 60 * 0.25) ** 2 * h, deep = (0.10 + 0.05 * sv * dt) ** 2 * h * (z / 350) ** 2;
      const Pp = Float64Array.from(this.P); [lean + more[0], lean + more[1], 0.03 ** 2 * h, 9 * h, 9 * h, deep + more[2]].forEach((q, i) => { Pp[i * 7] += q; });
      const Pi = inv6(Pp), s2 = (0.10 ** 2 + 1.6 * this.noise ** 2) * 3 * loose * loose, d = new Float64Array(6); let A, res = 0, wsum = 0;
      for (let it = 0; it < 4; it++) {
        A = Float64Array.from(Pi); const b = new Float64Array(6), Rw = rodrigues(d[0], d[1], d[2]); res = wsum = 0;
        for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) b[i] -= Pi[i * 6 + j] * d[j];
        for (let i = 0; i < pts.length; i++) {
          const q = mv(Rw, pts[i]), X = q[0] + c0[0] + d[3], Y = q[1] + c0[1] + d[4], Z = q[2] + c0[2] + d[5], a = f / Z, ax = -a * X / Z, ay = -a * Y / Z, du = a * X + cx - img[i][0], dv = a * Y + cy - img[i][1], e2 = du * du + dv * dv, wt = 1 / (1 + e2 / (9 * s2 + 1)); // a stray corner counts less
          const ju = [ax * q[1], a * q[2] - ax * q[0], -a * q[1], a, 0, ax], jv = [-a * q[2] + ay * q[1], -ay * q[0], a * q[0], 0, a, ay]; res += wt * e2; wsum += wt;
          for (let r = 0; r < 6; r++) { b[r] -= wt * (ju[r] * du + jv[r] * dv) / s2; for (let c = 0; c < 6; c++) A[r * 6 + c] += wt * (ju[r] * ju[c] + jv[r] * jv[c]) / s2; }
        }
        const M = Float64Array.from(A), g = b.slice(); if (!solve(M, g, 6)) return null; let big = 0; for (let i = 0; i < 6; i++) { d[i] += g[i]; big = Math.max(big, Math.abs(g[i])); } if (big < 1e-5) break;
      }
      return { d, A, err: Math.sqrt(res / Math.max(1, wsum)) / Math.SQRT2 };
    };
    // Compare with the best fit to this picture alone. If ours fits clearly worse, the card really did lean: go with it
    let e = 0; for (let i = 0; i < obj.length; i++) { const q = mv(first.R, obj[i]), Z = q[2] + first.t[2]; e += (f * (q[0] + first.t[0]) / Z + cx - img[i][0]) ** 2 + (f * (q[1] + first.t[1]) / Z + cy - img[i][1]) ** 2; } e = Math.sqrt(e / obj.length / 2); if (loose >= 1.5) e = Math.max(e, 0.22); // points worked out from a locked pattern always fit themselves, so that says nothing
    const gap = rot(R0, first.R), dz = mv(first.R, MID)[2] + first.t[2] - c0[2], want = [gap[0] ** 2, gap[1] ** 2, dz ** 2];
    this.gap = this.gap.map((x, i) => (i > 1 ? 0 : x + (Math.max(-0.7, Math.min(0.7, gap[i])) - x) * (1 - Math.exp(-dt * (loose < 1.5 ? 6 : 2.5))))); this.more = (this.more || [0, 0, 0]).map((x) => x * Math.exp(-dt * 22));
    let r = run(this.more); if (!r) return this.out();
    const odd = r.err ** 2 / (e * e + (0.10 + 0.3 * this.noise) ** 2 * loose * loose) > 1.12; this.odd = odd ? (this.odd || 0) + dt : 0; const firm = loose < 1.5 ? 1 : Math.min(1, Math.max(0, (this.odd - 0.05) / 0.08)); // in smeared pictures one odd frame is not enough
    for (let k = 0; k < 2; k++) { const over = r.err ** 2 / (e * e + (0.10 + 0.3 * this.noise) ** 2 * loose * loose), need = Math.min(1, Math.max(0, (over - 1.12) / 0.8)) * firm; if (need < 0.02) break; this.more = this.more.map((x, i) => Math.max(x, want[i] * need * (k ? 3 : 1))); r = run(this.more) || r; }
    const { d } = r; if (!d.every(isFinite)) { this.R = null; return this.push(first, obj, img, K, now, loose); } this.P = inv6(r.A) || this.P; const R1 = mul(rodrigues(d[0], d[1], d[2]), R0), c1 = [c0[0] + d[3], c0[1] + d[4], c0[2] + d[5]];
    const vw = rot(this.R, R1), g = 1 - Math.exp(-dt * 16); this.w = this.w.map((x, i) => x + (vw[i] / dt - x) * g); this.v = this.v.map((x, i) => x + ((c1[i] - this.c[i]) / dt - x) * g);
    this.noise += (Math.min(1.5, e) - this.noise) * 0.05; this.R = R1; this.c = c1; this.time = now; return this.out();
  }
  out() { const m = mv(this.R, MID); return { R: this.R, t: [this.c[0] - m[0], this.c[1] - m[1], this.c[2] - m[2]] }; }
  // no picture to go on: carry on along the last movement, fading out
  coast(now, cam = null) { if (!this.R) return null; if (cam) { const p = this.coast(now); return { R: mul(cam, p.R), t: mv(cam, p.t) }; } const k = 0.05, e = k * (1 - Math.exp(-Math.min(0.3, (now - this.time) / 1000) / k)), R = mul(rodrigues(...this.w.map((x) => x * e)), this.R), m = mv(R, MID); return { R, t: this.c.map((x, i) => x + this.v[i] * e - m[i]) }; }
}
