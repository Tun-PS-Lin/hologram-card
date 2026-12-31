// Turns the way the card moves into commands, and the thumb on its trackpad into a pointer.
//   turn(angle)     the card was turned: 0 long side across, 90 / 180 / -90 clockwise from there
//   move(dx, dy)    thumb movement in millimetres, x right and y down as you see it
//   yes() / no()    a quick flick down or up, and back
//   lean(k)         a flick is on its way: 0 to 1, below zero for up
//   pinch(k)        two thumbs moving apart (k > 1) or together (k < 1)
//   pan(dx)         two thumbs moving the same way
import { mul, mv } from './vision.js';
const D = 180 / Math.PI, wrap = (a) => { a = (a + 180) % 360; return (a < 0 ? a + 360 : a) - 180; };

class Euro { // steady when still, quick when moving
  constructor(cut, beta) { this.c = cut; this.b = beta; this.x = null; this.v = 0; }
  push(x, dt) { if (this.x == null) { this.x = x; this.v = 0; return x; } const a = (f) => 1 / (1 + 1 / (2 * Math.PI * f * dt)); this.v += ((x - this.x) / dt - this.v) * a(1.5); this.x += (x - this.x) * a(this.c + this.b * Math.abs(this.v)); return this.x; }
}

export class Gestures {
  constructor(on) { this.on = on; this.at = 90; this.reset(); }
  get side() { return this.at === -90 ? -1 : 1; } // upright, the screen opens on the side the row of squares is on
  reset() { this.base = null; this.ex = null; this.quiet = 0; this.tip = null; this.sp = 0; this.pv = null; this.t = 0; this.two = null; this.was = null; this.leaning = 0; }

  // the card is too smeared to follow. rough: where it might be. A flick often looks like this, so remember which way it went
  blur(rough, now) {
    if (!this.was || this.base == null || now < this.quiet || !rough.length) return; const c = rough.find((c) => c.q > 0.56 && c.off < 0.75); if (!c) return;
    const e = this.spot(c.p.R, c.p.t)[1] - this.base, ea = Math.abs(e); if (ea < 12 || ea > 75) return; const dir = Math.sign(e);
    if (!this.ex) this.ex = { at: now - 40, dir, peak: 0, side: 0, votes: 0 }; const x = this.ex; if (x.dir !== dir) return; x.votes = (x.votes || 0) + (c.q > 0.6 ? 1 : 0.6); x.blind = Math.max(x.blind || 0, Math.min(40, ea * 0.8)); x.saw = now; this.lean(dir);
  }
  lean(k) { if (k !== this.leaning) { this.leaning = k; this.on('lean', k); } }
  // The thumb has gone. If its last movement was the thumb being pulled off the pad, the pointer goes back to where it was before that
  left(now) { const P = this.path || []; let i = P.length; while (i > 0 && P[i - 1].out > 0.55 && P[i - 1].v > 35) i--; if (i < P.length) this.on('move', null, now - P[i].t + 12); this.path = []; }
  spot(R, t) { // a point out on the screen, plus how the card leans
    const a = this.at / D, side = Math.abs(this.at) === 90, dx = side ? this.side : 0, dy = side ? 0 : 1, lx = (dx * Math.cos(a) - dy * Math.sin(a)) * 60, ly = (dx * Math.sin(a) + dy * Math.cos(a)) * 60; // screen direction as seen, turned back onto the card
    return [R[0] * lx + R[1] * ly + t[0], R[3] * lx + R[4] * ly + t[1] - Math.asin(Math.max(-1, Math.min(1, R[5]))) * 75];
  }

  // p: pose of the side that faces the camera. thumbs: up to two {x, y} on the card
  tick(p, thumbs, now, cam = null) { // cam: how the phone itself turned since the last call; that is taken out, so only the card's own movement counts
    thumbs = Array.isArray(thumbs) ? thumbs : thumbs ? [thumbs] : []; let thumb = thumbs[0] || null;
    const dt = Math.min(0.1, Math.max(0.004, (now - (this.t || now - 16)) / 1000)); this.t = now;
    const ang = Math.atan2(p.R[1], -p.R[4]) * D; // where the card's own "up" points, clockwise from straight up
    // which way is it held? It has to be clearly turned, and stay so for a moment
    const near = [0, 90, 180, -90].reduce((a, b) => (Math.abs(wrap(ang - b)) < Math.abs(wrap(ang - a)) ? b : a));
    if (near !== this.at && Math.abs(wrap(ang - this.at)) > 56) { this.turnAt = this.turnAt || now; if (now - this.turnAt > 130) { this.at = near; this.turnAt = 0; this.quiet = now + 450; this.ex = null; this.base = null; this.on('turn', near); } } else this.turnAt = 0;

    // flick: follow a point out on the screen, plus how the card leans. Down and back = yes, up and back = no
    const a = this.at / D, side = Math.abs(this.at) === 90, spot = (R, t) => this.spot(R, t), [px, u] = spot(p.R, p.t);
    if (cam && this.was && this.base != null) { const a = spot(this.was.R, this.was.t), b = spot(mul(cam, this.was.R), mv(cam, this.was.t)); this.base += b[1] - a[1]; this.pv += b[1] - a[1]; this.bx += b[0] - a[0]; } this.was = p;
    if (this.base == null) { this.base = u; this.bx = px; this.pv = u; this.bz = null; } const v = (u - this.pv) / dt; this.pv = u; this.sp += (v - this.sp) * Math.min(1, dt * 40);
    // Seen almost face on, a card leaning forward and one leaning back look the same. Its distance tells them apart: the squares come closer in one and move away in the other
    const row = Math.sign(Math.cos(a)) * 16, zz = p.R[7] * row + p.t[2], yy = p.R[4] * row + p.t[1]; if (this.bz == null) { this.bz = zz; this.by = yy; }
    const e = u - this.base, ea = Math.abs(e);
    if (this.ex) {
      const x = this.ex, k = e * x.dir; x.peak = Math.max(x.peak, k); x.side = Math.max(x.side, Math.abs(px - this.bx)); const off = Math.abs(wrap(ang - this.at)); x.off = Math.max(x.off || 0, off); const age = now - x.at, blind = (x.votes || 0) >= 1 ? x.blind : 0, top = Math.max(x.peak, blind), back = -this.sp * x.dir > 60;
      if (!side && Math.abs(zz - this.bz) > Math.abs(x.z || 0)) { x.z = zz - this.bz; x.y = yy - this.by; }
      if (k > 9) this.lean(x.dir);
      if (age > (blind ? 700 : 480) || x.peak > 95 || off > 42) { this.ex = null; this.base = u; this.bx = px; this.quiet = now + 150; } // being carried or turned, not flicked
      else if (top > 13 && k < top * (back ? 0.72 : 0.6) && k > -top * 0.7 && x.peak > x.side * 0.9 - blind && (x.off < 12 || off < x.off * 0.85)) { this.ex = null; this.quiet = now + 380; const z = (x.z || 0) * Math.sign(row), wrong = !side && Math.abs(z) > 9 && Math.abs(z) > 1.6 * Math.abs(x.y) && Math.sign(z) !== x.dir; this.on((x.dir > 0) !== wrong ? 'yes' : 'no', now - x.at); }
      else if (k < 3 && age > 60 && !blind) this.ex = null;
    } else if (now > this.quiet && ea > 6 && Math.abs(this.sp) > 150 && Math.sign(this.sp) === Math.sign(e)) this.ex = { at: now, dir: Math.sign(e), peak: ea, side: Math.abs(px - this.bx) };
    if (!this.ex) this.lean(0);
    if (!this.ex) { const r = Math.min(1, dt / (now < this.quiet ? 0.06 : 0.16)); this.base += (u - this.base) * r; this.bx += (px - this.bx) * r; this.bz += (zz - this.bz) * r; this.by += (yy - this.by) * r; }

    // the thumb: only its movement counts, as on a laptop's trackpad
    const still = !this.ex && now > this.quiet && Math.abs(this.sp) < 260;
    if (thumbs.length > 1 && still) { this.pair(thumbs, a, dt, now); this.touching = true; this.tip = null; this.lost = 0; return; }
    if (this.two) { if (now - this.two.now < 160) { this.tip = null; this.touching = true; return; } this.two = null; } // one thumb slipped off for a moment
    if (!thumb || !still) { if (!thumb) { this.lost = this.lost || now; if (now - this.lost > 50) this.left(now); } if (!still || now - this.lost > 90) this.tip = null; this.touching = !!thumb; return; } this.lost = 0; this.touching = true;
    if (!this.tip || Math.hypot(thumb.x - this.tip.rx, thumb.y - this.tip.ry) > 9 + 150 * dt) { this.tip = { x: new Euro(1.6, 0.05), y: new Euro(1.6, 0.05), rx: thumb.x, ry: thumb.y }; this.tip.x.push(thumb.x, dt); this.tip.y.push(thumb.y, dt); this.tip.ox = thumb.x; this.tip.oy = thumb.y; this.since = now; this.down = false; this.path = []; return; }
    const T = this.tip; T.rx = thumb.x; T.ry = thumb.y; const x = T.x.push(thumb.x, dt), y = T.y.push(thumb.y, dt), mx = x - T.ox, my = y - T.oy;
    if (!this.down) { T.ox = x; T.oy = y; if ((now - this.since > 90 && Math.hypot(mx, my) / dt < 45) || now - this.since > 320) { this.down = true; T.x.x = T.ox = thumb.x; T.y.x = T.oy = thumb.y; T.x.v = T.y.v = 0; } return; } // the thumb is still arriving: that is not a movement yet
    if (Math.hypot(mx, my) < 0.12) return; T.ox = x; T.oy = y; // the card's axes to yours: up points along the turn
    const speed = Math.hypot(mx, my) / dt, gain = 1.3 + 3.5 * (1 - Math.exp(-((speed / 60) ** 1.4))), q = thumb.in || [0, 0]; // slow is precise, quick goes far
    this.path = (this.path || []).filter((m) => now - m.t < 400); this.path.push({ t: now, v: speed, out: -(mx * q[0] + my * q[1]) / Math.max(1e-6, Math.hypot(mx, my)) }); this.on('move', (mx * Math.cos(a) + my * Math.sin(a)) * gain, (mx * Math.sin(a) - my * Math.cos(a)) * gain);
  }

  pair(t, a, dt, now) {
    const [l, r] = t[0].x < t[1].x ? t : [t[1], t[0]]; let q = this.two;
    if (!q || Math.hypot(l.x - q.l[0], l.y - q.l[1]) > 9 || Math.hypot(r.x - q.r[0], r.y - q.r[1]) > 9) { const e = () => new Euro(1.4, 0.05); q = this.two = { f: [e(), e(), e(), e()], at: now, mode: null, sl: [0, 0], sr: [0, 0] }; }
    const v = [l.x, l.y, r.x, r.y].map((x, i) => q.f[i].push(x, dt)), p = q.v || v; q.v = v; q.l = [l.x, l.y]; q.r = [r.x, r.y]; q.now = now; if (now - q.at < 90) return;
    const ml = [v[0] - p[0], v[1] - p[1]], mr = [v[2] - p[2], v[3] - p[3]]; q.sl = q.sl.map((x, i) => x + ml[i]); q.sr = q.sr.map((x, i) => x + mr[i]);
    const d0 = Math.hypot(p[2] - p[0], p[3] - p[1]) || 1, d1 = Math.hypot(v[2] - v[0], v[3] - v[1]), ex = (v[2] - v[0]) / d1, ey = (v[3] - v[1]) / d1, al = q.sl[0] * ex + q.sl[1] * ey, ar = q.sr[0] * ex + q.sr[1] * ey, L = Math.hypot(...q.sl), R = Math.hypot(...q.sr);
    if (!q.mode) { // what are they up to? Decide once, then stick to it until a thumb lifts
      if (al * ar < 0 && Math.min(Math.abs(al), Math.abs(ar)) > 1.1) q.mode = 'pinch'; else if (Math.min(L, R) > 1.6 && q.sl[0] * q.sr[0] + q.sl[1] * q.sr[1] > 0.6 * L * R) q.mode = 'pan'; else if (Math.max(L, R) > 3 && Math.min(L, R) < 0.35 * Math.max(L, R)) q.mode = L > R ? 'left' : 'right'; else return;
    }
    const go = (m, k) => [(m[0] * Math.cos(a) + m[1] * Math.sin(a)) * k, (m[0] * Math.sin(a) - m[1] * Math.cos(a)) * k];
    if (q.mode === 'pinch') { const k = d1 / d0; if (Math.abs(k - 1) > 0.002) this.on('pinch', k ** 1.6); const x = go([(ml[0] + mr[0]) / 2, (ml[1] + mr[1]) / 2], 3)[0]; if (Math.abs(x) > 0.05) this.on('pan', x, true); } else if (q.mode === 'pan') this.on('pan', go([(ml[0] + mr[0]) / 2, (ml[1] + mr[1]) / 2], 3)[0]); else { const m = go(q.mode === 'left' ? ml : mr, 2.6); if (Math.hypot(...m) > 0.2) this.on('move', ...m); }
  }
}
