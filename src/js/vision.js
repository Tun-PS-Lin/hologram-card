// Geometry and image basics: solving for a pose, finding squares, measuring their edges.
// Object space: millimetres, x right, y up, z towards the viewer. Camera: x right, y down, z forward.

// ---------- small linear algebra ----------
export function solve(A, b, n) { // Gaussian elimination, in place; false if singular
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r * n + i]) > Math.abs(A[p * n + i])) p = r;
    if (Math.abs(A[p * n + i]) < 1e-12) return false;
    if (p !== i) {
      for (let c = i; c < n; c++) { const t = A[i * n + c]; A[i * n + c] = A[p * n + c]; A[p * n + c] = t; }
      const t = b[i]; b[i] = b[p]; b[p] = t;
    }
    for (let r = i + 1; r < n; r++) {
      const f = A[r * n + i] / A[i * n + i];
      if (!f) continue;
      for (let c = i; c < n; c++) A[r * n + c] -= f * A[i * n + c];
      b[r] -= f * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < n; c++) s -= A[i * n + c] * b[c];
    b[i] = s / A[i * n + i];
  }
  return true;
}

export function homography(src, dst) { // least squares, src and dst are [[x,y],...]
  const A = new Float64Array(64), b = new Float64Array(8), r = new Float64Array(8);
  const add = (v) => {
    for (let i = 0; i < 8; i++) { b[i] += r[i] * v; for (let j = 0; j < 8; j++) A[i * 8 + j] += r[i] * r[j]; }
  };
  for (let k = 0; k < src.length; k++) {
    const [x, y] = src[k], [u, v] = dst[k];
    r.fill(0); r[0] = x; r[1] = y; r[2] = 1; r[6] = -u * x; r[7] = -u * y; add(u);
    r.fill(0); r[3] = x; r[4] = y; r[5] = 1; r[6] = -v * x; r[7] = -v * y; add(v);
  }
  if (!solve(A, b, 8)) return null;
  return [...b, 1];
}
export const applyH = (H, x, y) => {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
};
export const mul = (a, b) => {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6];
  return o;
};
export const mv = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
export function rodrigues(x, y, z) {
  const a = Math.hypot(x, y, z);
  if (a < 1e-12) return [1, -z, y, z, 1, -x, -y, x, 1];
  const s = Math.sin(a), c = 1 - Math.cos(a); x /= a; y /= a; z /= a;
  return [1 - c * (y * y + z * z), c * x * y - s * z, c * x * z + s * y,
    c * x * y + s * z, 1 - c * (x * x + z * z), c * y * z - s * x,
    c * x * z - s * y, c * y * z + s * x, 1 - c * (x * x + y * y)];
}

// ---------- pose of a flat set of points ----------
function refine(R, t, obj, img, K, iters = 12) {
  const [f, cx, cy] = K, n = obj.length;
  const cost = (R, t) => {
    let e = 0;
    for (let i = 0; i < n; i++) {
      const p = mv(R, obj[i]), z = p[2] + t[2];
      if (z < 10) return Infinity;
      const du = f * (p[0] + t[0]) / z + cx - img[i][0], dv = f * (p[1] + t[1]) / z + cy - img[i][1];
      e += du * du + dv * dv;
    }
    return e;
  };
  let e = cost(R, t), lam = 1e-3;
  for (let k = 0; k < iters; k++) {
    const A = new Float64Array(36), b = new Float64Array(6);
    for (let i = 0; i < n; i++) {
      const q = mv(R, obj[i]), X = q[0] + t[0], Y = q[1] + t[1], Z = q[2] + t[2], iz = 1 / Z;
      const du = f * X * iz + cx - img[i][0], dv = f * Y * iz + cy - img[i][1];
      const a = f * iz, ax = -f * X * iz * iz, ay = -f * Y * iz * iz;
      // left-multiplied small rotation w: d(q)/dw = -[q]x
      const ju = [ax * q[1], a * q[2] - ax * q[0], -a * q[1], a, 0, ax];
      const jv = [-a * q[2] + ay * q[1], -ay * q[0], a * q[0], 0, a, ay];
      for (let r = 0; r < 6; r++) {
        b[r] -= ju[r] * du + jv[r] * dv;
        for (let c = 0; c < 6; c++) A[r * 6 + c] += ju[r] * ju[c] + jv[r] * jv[c];
      }
    }
    let ok = false;
    for (let tries = 0; tries < 6; tries++) {
      const M = A.slice(), d = b.slice();
      for (let i = 0; i < 6; i++) M[i * 7] *= 1 + lam;
      if (!solve(M, d, 6)) { lam *= 10; continue; }
      const R2 = mul(rodrigues(d[0], d[1], d[2]), R), t2 = [t[0] + d[3], t[1] + d[4], t[2] + d[5]], e2 = cost(R2, t2);
      if (e2 < e) {
        const gain = (e - e2) / e;
        R = R2; t = t2; e = e2; lam = Math.max(lam / 8, 1e-9); ok = gain > 1e-7;
        break;
      }
      lam *= 10;
    }
    if (!ok) break;
  }
  return { R, t, err: Math.sqrt(e / n) };
}

export function solvePose(obj, img, K, prev) {
  const [f, cx, cy] = K;
  const H = homography(obj, img);
  if (!H) return null;
  const n = [];
  for (let c = 0; c < 3; c++) { n[c] = (H[c] - cx * H[6 + c]) / f; n[3 + c] = (H[3 + c] - cy * H[6 + c]) / f; n[6 + c] = H[6 + c]; }
  let a = [n[0], n[3], n[6]], b = [n[1], n[4], n[7]], t = [n[2], n[5], n[8]];
  let s = 2 / (Math.hypot(...a) + Math.hypot(...b));
  if (t[2] < 0) s = -s;
  a = a.map((v) => v * s); b = b.map((v) => v * s); t = t.map((v) => v * s);
  const la = Math.hypot(...a); a = a.map((v) => v / la);
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; b = b.map((v, i) => v - d * a[i]);
  const lb = Math.hypot(...b); b = b.map((v) => v / lb);
  const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const p1 = refine([a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]], t, obj, img, K);
  // A flat target seen from afar has a mirror-image second answer: try it as well.
  const o = [0, 0, 0]; for (const p of obj) for (let i = 0; i < 3; i++) o[i] += p[i] / obj.length;
  const oc = mv(p1.R, o).map((v, i) => v + p1.t[i]), l = Math.hypot(...oc);
  const flip = mul(rodrigues(oc[0] / l * Math.PI, oc[1] / l * Math.PI, oc[2] / l * Math.PI), mul(p1.R, [-1, 0, 0, 0, -1, 0, 0, 0, 1]));
  const o2 = mv(flip, o);
  const p2 = refine(flip, [oc[0] - o2[0], oc[1] - o2[1], oc[2] - o2[2]], obj, img, K);
  const facing = (p) => { // the printed side must face the camera
    const c0 = mv(p.R, o).map((v, i) => v + p.t[i]);
    return p.R[2] * c0[0] + p.R[5] * c0[1] + p.R[8] * c0[2] < 0;
  };
  const all = [p1, p2].filter((p) => isFinite(p.err) && facing(p)).sort((x, y) => x.err - y.err);
  if (!all.length) return null;
  all[0].other = all[1]; if (all[1]) all[1].other = all[0];
  if (all.length > 1 && prev && all[1].err < all[0].err * 1.8 + 0.12) {
    const near = (p) => p.R.reduce((q, v, i) => q + v * prev.R[i], 0); // trace: bigger is closer
    if (near(all[1]) > near(all[0]) + 0.02) return all[1];
  }
  return all[0];
}

// ---------- finding squares ----------
let G = null, I = null, B = null, L = null, stack = null;
export function room(n) {
  if (G && G.length >= n) return;
  G = new Uint8Array(n); B = new Uint8Array(n); L = new Int32Array(n); stack = new Int32Array(n);
}

export function squares(g, w, h, win, minSide) { // g: grey image. Returns rough quads
  const W1 = w + 1;
  if (!I || I.length < W1 * (h + 1)) I = new Int32Array(W1 * (h + 1));
  I.fill(0, 0, W1);
  for (let y = 0; y < h; y++) {
    let s = 0; const r = (y + 1) * W1; I[r] = 0;
    for (let x = 0; x < w; x++) { s += g[y * w + x]; I[r + x + 1] = I[r - W1 + x + 1] + s; }
  }
  const k = win >> 1;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - k), y1 = Math.min(h, y + k + 1);
    for (let x = 0; x < w; x++) {
      const x0 = x > k ? x - k : 0, x1 = x + k + 1 < w ? x + k + 1 : w;
      const s = I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0], n = (x1 - x0) * (y1 - y0);
      B[y * w + x] = (g[y * w + x] + 6) * n < s ? 1 : 0;
    }
  }
  for (let x = 0; x < w; x++) B[x] = B[(h - 1) * w + x] = 0;
  for (let y = 0; y < h; y++) B[y * w] = B[y * w + w - 1] = 0;
  L.fill(0, 0, w * h);
  const out = [];
  let lab = 0;
  for (let i0 = w; i0 < w * h - w; i0++) {
    if (!B[i0] || L[i0]) continue;
    lab++;
    let sp = 0, cnt = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    stack[sp++] = i0; L[i0] = lab;
    while (sp) {
      const i = stack[--sp], x = i % w, y = (i / w) | 0;
      cnt++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (B[i - 1] && !L[i - 1]) { L[i - 1] = lab; stack[sp++] = i - 1; }
      if (B[i + 1] && !L[i + 1]) { L[i + 1] = lab; stack[sp++] = i + 1; }
      if (B[i - w] && !L[i - w]) { L[i - w] = lab; stack[sp++] = i - w; }
      if (B[i + w] && !L[i + w]) { L[i + w] = lab; stack[sp++] = i + w; }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (Math.max(bw, bh) < minSide || Math.min(bw, bh) < 5 || cnt < minSide * 2.2) continue;
    if (x0 <= 1 || y0 <= 1 || x1 >= w - 2 || y1 >= h - 2) continue;
    const q = quad(lab, w, x0, y0, x1, y1);
    if (q) out.push(q);
  }
  return out;
}

function quad(lab, w, x0, y0, x1, y1) { // outline of one dark blob, if it is a four-sided shape
  const P = [];
  for (let y = y0; y <= y1; y++) {
    let a = -1, b = -1;
    for (let x = x0; x <= x1; x++) if (L[y * w + x] === lab) { a = x; break; }
    for (let x = x1; x >= x0; x--) if (L[y * w + x] === lab) { b = x; break; }
    if (a >= 0) { P.push(a, y); if (b !== a) P.push(b, y); }
  }
  for (let x = x0; x <= x1; x++) {
    let a = -1, b = -1;
    for (let y = y0; y <= y1; y++) if (L[y * w + x] === lab) { a = y; break; }
    for (let y = y1; y >= y0; y--) if (L[y * w + x] === lab) { b = y; break; }
    if (a >= 0) { P.push(x, a); if (b !== a) P.push(x, b); }
  }
  const n = P.length / 2;
  if (n < 16) return null;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  let i0 = 0, d0 = -1;
  for (let i = 0; i < n; i++) { const d = (P[2 * i] - mx) ** 2 + (P[2 * i + 1] - my) ** 2; if (d > d0) { d0 = d; i0 = i; } }
  let i1 = 0, d1 = -1;
  for (let i = 0; i < n; i++) { const d = (P[2 * i] - P[2 * i0]) ** 2 + (P[2 * i + 1] - P[2 * i0 + 1]) ** 2; if (d > d1) { d1 = d; i1 = i; } }
  const ax = P[2 * i0], ay = P[2 * i0 + 1], dx = P[2 * i1] - ax, dy = P[2 * i1 + 1] - ay, len = Math.hypot(dx, dy);
  let hi = 0, lo = 0, ih = -1, il = -1;
  for (let i = 0; i < n; i++) {
    const s = (dx * (P[2 * i + 1] - ay) - dy * (P[2 * i] - ax)) / len;
    if (s > hi) { hi = s; ih = i; } if (s < lo) { lo = s; il = i; }
  }
  if (ih < 0 || il < 0 || hi < 3 || -lo < 3) return null;
  const pt = (i) => [P[2 * i], P[2 * i + 1]];
  const q = [pt(i0), pt(il), pt(i1), pt(ih)]; // clockwise on screen (y down)
  let area = 0, minE = 1e9, per = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], e = Math.hypot(a[0] - b[0], a[1] - b[1]);
    area += a[0] * b[1] - b[0] * a[1]; minE = Math.min(minE, e); per += e;
  }
  if (area < 0) { q.reverse(); area = -area; }
  if (minE < 5 || area < 50) return null;
  // every outline point must lie close to one of the four sides
  const tol = Math.max(1.6, per * 0.012); let bad = 0;
  for (let i = 0; i < n; i++) {
    let best = 1e9;
    for (let s = 0; s < 4; s++) {
      const a = q[s], b = q[(s + 1) % 4], ex = b[0] - a[0], ey = b[1] - a[1];
      best = Math.min(best, Math.abs(ex * (P[2 * i + 1] - a[1]) - ey * (P[2 * i] - a[0])) / Math.hypot(ex, ey));
    }
    if (best > tol) bad++;
  }
  return bad > n * 0.14 ? null : q;
}

export const samp = (g, w, h, x, y) => {
  if (x < 0 || y < 0 || x > w - 1.01 || y > h - 1.01) return -1;
  const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * w + xi;
  return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
};

export function sharpen(g, w, h, q, reach) { // fit a line to each side at sub-pixel precision
  const lines = [];
  for (let s = 0; s < 4; s++) {
    const a = q[s], b = q[(s + 1) % 4], ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
    const nx = ey / len, ny = -ex / len; // outwards for a clockwise quad
    const N = Math.max(8, Math.min(26, len / 2 | 0)), pts = [];
    for (let i = 0; i < N; i++) {
      const u = 0.1 + 0.8 * (i + 0.5) / N, px = a[0] + ex * u, py = a[1] + ey * u;
      let best = 6, at = null, pm = 0, pn = 0; const G1 = [];
      for (let d = -reach; d <= reach; d += 0.5) {
        const o = samp(g, w, h, px + nx * (d + 0.75), py + ny * (d + 0.75)), n = samp(g, w, h, px + nx * (d - 0.75), py + ny * (d - 0.75));
        G1.push(o < 0 || n < 0 ? 0 : o - n); // bright outside, dark inside
      }
      for (let k = 1; k < G1.length - 1; k++) if (G1[k] > best) { best = G1[k]; at = k; pm = G1[k - 1]; pn = G1[k + 1]; }
      if (at == null) continue;
      const den = pm - 2 * best + pn, off = den < -1e-6 ? 0.5 * (pm - pn) / den : 0;
      const d = -reach + 0.5 * (at + Math.max(-1, Math.min(1, off)));
      pts.push([px + nx * d, py + ny * d, best]);
    }
    if (pts.length < 5) return null;
    let line = fit(pts);
    const keep = pts.filter((p) => Math.abs(line[0] * p[0] + line[1] * p[1] - line[2]) < 0.8);
    if (keep.length >= 5) line = fit(keep);
    lines.push(line);
  }
  const out = [];
  for (let s = 0; s < 4; s++) {
    const [a, b, c] = lines[(s + 3) % 4], [d, e, f] = lines[s], det = a * e - b * d;
    if (Math.abs(det) < 1e-4) return null;
    const p = [(c * e - b * f) / det, (a * f - c * d) / det];
    if (Math.hypot(p[0] - q[s][0], p[1] - q[s][1]) > reach * 2.5 + 2) return null;
    out.push(p);
  }
  return out;
}
function fit(p) { // total least squares: n.x = c
  let sw = 0, mx = 0, my = 0;
  for (const [x, y, w] of p) { sw += w; mx += w * x; my += w * y; }
  mx /= sw; my /= sw;
  let xx = 0, xy = 0, yy = 0;
  for (const [x, y, w] of p) { xx += w * (x - mx) ** 2; xy += w * (x - mx) * (y - my); yy += w * (y - my) ** 2; }
  const th = 0.5 * Math.atan2(2 * xy, xx - yy), nx = -Math.sin(th), ny = Math.cos(th);
  return [nx, ny, nx * mx + ny * my];
}


export function matToQuat(m) { // rows
  const t = m[0] + m[4] + m[8]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; }
  else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; }
  else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; }
  else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]; }
  return q;
}
