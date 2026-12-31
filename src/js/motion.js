// The phone's own motion sensor. It knows at once when the PHONE turns, so the screen stays put instead of chasing the picture.
//
// Phones disagree about which number means which axis and how late the picture is, so nothing is assumed: every reading
// scheme is tried against what the camera sees, and the best one is used only while it clearly explains the movement.
import { rodrigues, mul, mv } from './vision.js';
const LAGS = [0, 20, 40, 60, 80, 100], D = Math.PI / 180;

export class Motion {
  constructor() { this.buf = []; this.ok = false; this.reset(); this.on = (e) => { const r = e.rotationRate; if (r && r.alpha != null) this.feed(performance.now(), r.alpha, r.beta, r.gamma); }; }
  reset() { this.score = Array.from({ length: 2 * LAGS.length }, () => 0); this.none = 0; this.n = 0; this.best = -1; this.trust = 0; this.last = null; }
  async start() { // must be called from a tap on iPhones. True when readings may arrive
    if (this.ok) return true; const E = globalThis.DeviceMotionEvent; if (!E) return false; try { if (E.requestPermission && (await E.requestPermission()) !== 'granted') return false; } catch { return false; } addEventListener('devicemotion', this.on); this.ok = true; return true;
  }
  stop() { if (this.ok) removeEventListener('devicemotion', this.on); this.ok = false; this.buf = []; this.reset(); }
  feed(t, a, b, c) { this.buf.push([t, a * D, b * D, c * D]); if (this.buf.length > 90) this.buf.splice(0, 30); }
  // how far the phone turned between two pictures, as a turn of everything it sees. k: which scheme
  between(t0, t1, k) {
    const B = this.buf, lag = LAGS[k % LAGS.length], a = t0 - lag, b = t1 - lag; let s = [0, 0, 0], got = 0; if (B.length < 3 || b <= a) return null;
    for (let i = B.length - 1; i > 0; i--) { const e = B[i][0], st = B[i - 1][0], w = Math.min(b, e) - Math.max(a, st); if (w > 0) { const h = w / 1000; got += w; s[0] += B[i][1] * h; s[1] += B[i][2] * h; s[2] += B[i][3] * h; } if (st < a) break; }
    const late = b - B[B.length - 1][0]; if (late > 0 && late < 45) { const h = Math.min(late, b - a) / 1000, q = B[B.length - 1]; s[0] += q[1] * h; s[1] += q[2] * h; s[2] += q[3] * h; got += late; } if (got < (b - a) * 0.5) return null;
    const [x, y, z] = k < LAGS.length ? [s[1], s[2], s[0]] : s, o = ((globalThis.screen?.orientation?.angle ?? globalThis.orientation ?? 0) + 360) % 360; // device: x right, y up, z towards you
    const [r, u] = o === 90 ? [-y, x] : o === 270 ? [y, -x] : o === 180 ? [-x, -y] : [x, y]; return rodrigues(-r, u, z); // the picture: x right, y down, z away. What it sees turns the other way
  }
  // call with each sure position (middle of the card in mm from the camera)
  learn(t, now) {
    const L = this.last; this.last = { t, now }; if (!L || now - L.now > 200 || now - L.now < 4 || !this.buf.length) return;
    const f = 0.985, d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + 0.2 * (a[2] - b[2]) ** 2; let any = false;
    for (let k = 0; k < this.score.length; k++) { const R = this.between(L.now, now, k); if (!R) continue; any = true; this.score[k] = this.score[k] * f + d2(mv(R, L.t), t); }
    if (!any) return; this.none = this.none * f + d2(L.t, t); this.n++; const b = this.score.indexOf(Math.min(...this.score)); if (this.best < 0 || this.score[b] < this.score[this.best] * 0.93) this.best = b;
    const gain = 1 - this.score[this.best] / Math.max(1e-6, this.none); this.trust += ((this.n > 25 && this.none > 1.5 && gain > 0.25 ? 1 : gain < 0.1 ? 0 : this.trust) - this.trust) * 0.2;
  }
  turn(t0, t1) { return this.trust > 0.6 && this.best >= 0 && t1 - t0 < 400 ? this.between(t0, t1, this.best) : null; }
}
