import * as THREE from 'three';
import { Tracker, turn, facing } from './tracker.js';
import { THICK, CARD_W, CARD_H, PAD } from './card.js';
import { Hold } from './hold.js';
import { Gestures } from './gestures.js';
import { Holo, UI, GAP } from './holo.js';
import { D, onChange, quotes, priceAge, history, weather, setList, hq, sendCode, withCode, withPassword, signOut, signedIn, answer, DEFAULT } from './data.js';
import { svg, paint, DARK } from './art.js';
import { Hand, G } from './hand.js';
import { Eye } from './eye.js';
import { Motion } from './motion.js';
import { click, wake, setSound } from './sound.js';

window.cardTest = {}; const $ = (id) => document.getElementById(id), RAD = Math.PI / 180, V3 = THREE.Vector3, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const say = (t) => { if ($('say').textContent !== t) $('say').textContent = t; }; let hintUntil = 0; const hint = (t, ms = 2600) => { say(t); hintUntil = performance.now() + ms; };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, keepS = (k, v) => { try { localStorage.setItem(k, v); } catch {} }, readS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

// ---------- 3D ----------
const canvas = $('view'); let gl; try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { say('This browser has no 3D graphics. The test card still works.'); }
let dpr = Math.min(devicePixelRatio || 1, 2), office = null, S = null, holo, ui, moves;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 5, 6000), rootF = new THREE.Group(), rootW = new THREE.Group(); // the front of the card, and the side you see
const TURN = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -THICK, 0, 0, 0, 1), FLIP = new THREE.Matrix4().makeScale(1, -1, -1);
const set = new THREE.Group(), simC = new THREE.Group(), back = new THREE.Scene(), backCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), photoMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, depthWrite: false })); photoMesh.frustumCulled = false; back.add(photoMesh); set.add(simC); scene.add(set);
function build() {
  const x = CARD_W / 2, y = CARD_H / 2, r = 3.5, o = new THREE.Shape(); o.moveTo(-x + r, -y); for (const [a, b, c] of [[x - r, -y + r, -0.5], [x - r, y - r, 0], [-x + r, y - r, 0.5], [-x + r, -y + r, 1]]) o.absarc(a, b, r, c * Math.PI, (c + 0.5) * Math.PI);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(o, { depth: THICK, bevelEnabled: false, curveSegments: 10 }), new THREE.MeshBasicMaterial({ color: '#111214', toneMapped: false })); body.position.z = -THICK; simC.add(body);
  for (const side of ['front', 'back']) { const t = new THREE.CanvasTexture(paint(side)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const g = new THREE.ShapeGeometry(o, 10), q = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i) / CARD_W + 0.5, q.getY(i) / CARD_H + 0.5); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); if (side === 'back') { m.rotation.y = Math.PI; m.position.z = -THICK - 0.03; } else m.position.z = 0.03; simC.add(m); }
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const k = c.getContext('2d'), h = k.createLinearGradient(0, 0, 0, 256); h.addColorStop(0, '#4a5058'); h.addColorStop(0.6, '#2c3036'); h.addColorStop(1, '#1d2024'); k.fillStyle = h; k.fillRect(0, 0, 128, 256); for (const [x, y, q, col] of [[24, 74, 30, '255,196,130'], [98, 96, 24, '150,190,230'], [70, 128, 40, '255,170,110'], [112, 150, 20, '240,220,190'], [40, 168, 26, '130,170,200']]) { const g = k.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, `rgba(${col},.24)`); g.addColorStop(1, `rgba(${col},0)`); k.fillStyle = g; k.fillRect(0, 0, 128, 256); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; photoMesh.material.map = t; build.wall = t;
}

// ---------- views ----------
let live = false, W = 1, H = 1, f = 1000, vw = 1280, vh = 720;
function size() { W = innerWidth; H = innerHeight; gl.setSize(W, H, false); live ? frameAR() : frameSim(); }
function frameSim() { cam.aspect = W / H; cam.fov = 28; const need = Math.max(W > H ? 232 : 306, 184 / (W / H)), d = need / 2 / Math.tan(14 * RAD); cam.position.set(0, 0, d); cam.lookAt(0, need * -0.045, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }
function frameAR() { // match the 3D camera to the visible part of the video
  const s = Math.max(W / vw, H / vh), cw = W / s, ch = H / s; f = 0.74 * Math.max(vw, vh); cam.position.set(0, 0, 0); cam.quaternion.identity(); cam.aspect = W / H; cam.fov = 2 * Math.atan(ch / 2 / f) / RAD; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  eye?.view.set((1 - cw / vw) / 2, (1 - ch / vh) / 2, cw / vw, ch / vh);
}

// ---------- preview: the card held up, moved the way a hand would ----------
const drag = { down: null, moved: 0, t: 0 }, sim = { at: 90, ang: 90, demo: null, tx: 0, ty: 0, x: 0, y: 0, touched: false, side: 'front' }, HOLD = { yes: 0.36, no: 0.36, slide: 3.4, turn: 0.1, pinch: 3 };
const play = (name) => { sim.demo = { name, at: performance.now() + 250 }; };
let thumbs = [], clock = 0;
function simTick(now, dt) {
  clock += dt; const d = sim.demo; let nod = 0; thumbs = []; if (d) { const k = (now - d.at) / 1000, L = HOLD[d.name]; if (k > 0) { if (d.name === 'yes' || d.name === 'no') nod = (d.name === 'yes' ? 1 : -1) * Math.sin(Math.PI * clamp(k / L, 0, 1)) ** 2; if (d.name === 'turn' && !d.done) { sim.at = sim.at ? 0 : sideAngle(); d.done = 1; } if (d.name === 'slide') { const a = k / L * Math.PI * 2; thumbs = [{ x: 18 * Math.sin(a), y: PAD.cy + 8 * Math.sin(a * 2) }]; }
    if (d.name === 'pinch') { if (!d.done) { d.done = 1; if (sim.at) sim.at = 0; if (ui.page !== 'stock') ui.open('stock', D.list[0]); d.at = now + 900; } else { const g = 8 + 12 * Math.sin(Math.PI * clamp(k / L, 0, 1)) ** 2 * (k < L * 0.5 ? 1 : 1); if (k < L * 0.55) thumbs = [{ x: -g, y: PAD.cy }, { x: g, y: PAD.cy }]; } } if (k > L + 0.3) sim.demo = null; } }
  sim.ang += (sim.at - sim.ang) * (1 - Math.exp(-dt * 9)); sim.x += (sim.tx - sim.x) * 0.15; sim.y += (sim.ty - sim.y) * 0.15; const w = calm ? 0 : 1, flat = Math.cos(sim.ang * RAD), sd = moves.side;
  simC.position.set(-48 * sd * (1 - flat), -46 * flat - nod * 16, 0).add(new V3(0.8 * Math.sin(clock * 0.9) * w, 1.1 * Math.sin(clock * 1.2) * w, 0)); simC.rotation.set(-0.06 + sim.y + 0.02 * Math.sin(clock * 0.8) * w - nod * 0.22, 0.10 * sd + sim.x + 0.03 * Math.sin(clock * 0.6) * w, -sim.ang * RAD - nod * 0.12 * (1 - Math.abs(flat)) * sd, 'YXZ'); simC.updateMatrixWorld(true);
  const M = new THREE.Matrix4().multiplyMatrices(FLIP, cam.matrixWorldInverse).multiply(simC.matrixWorld).elements, p = { R: [M[0], M[4], M[8], M[1], M[5], M[9], M[2], M[6], M[10]], t: [M[12], M[13], M[14]] }; rootF.matrix.copy(simC.matrixWorld); S.side = facing(p) >= 0 ? 'front' : 'back'; moves.tick(S.side === 'back' ? turn(p) : p, thumbs, now);
}

// ---------- camera ----------
let eye = null; const video = document.createElement('video'); video.playsInline = true; video.muted = true; video.setAttribute('playsinline', '');
const tracker = new Tracker(), hold = new Hold(), motion = new Motion(), hand = new Hand(), stats = { ms: 0, fps: 60, frames: 0, slow: 0 }; let stream = null, facingMode = 'environment', fresh = false, sureAt = 0, lastAt = 0, pictured = 0;
// Opening the page opens the camera. The picture is asked for at once, while the 3D parts are still loading
async function lens(face) {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera here'), { name: 'NotFoundError' }); const want = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } }, ask = (v) => navigator.mediaDevices.getUserMedia({ audio: false, video: v });
  const next = await ask({ facingMode: { ideal: face }, ...want }); // phones with several lenses can hop between them, which makes the picture jump. Ask for the plain main lens
  const main = face === 'environment' && (await navigator.mediaDevices.enumerateDevices()).find((q) => q.kind === 'videoinput' && /^back camera$/i.test(q.label)), now = next.getVideoTracks()[0]; if (main && now.label !== main.label) { now.stop(); return ask({ deviceId: { exact: main.deviceId }, ...want }).catch(() => ask({ facingMode: { ideal: face } })); } return next;
}
let bare = false, early = null, busy = false, found = false, demo = false; // found: the card has been seen since the camera opened. demo: the 3D card on screen, without a camera
const guide = (on, head, sub) => { const c = document.body.classList; if (c.contains('guide') !== on) c.toggle('guide', on); if (head) $('gHead').textContent = head; if (sub) $('gSub').textContent = sub; };
const HOLD_UP = ['Hold up your card', 'Upright, squares on the right, thumb on the dark part.'];
async function start(face = facingMode) {
  if (busy) return; busy = true; demo = false; dress(); bare = false; $('none').textContent = 'No card with you?'; $('again').hidden = true; guide(true, ...HOLD_UP); const asks = setTimeout(() => guide(true, 'Hold up your card', 'Allow the camera when your phone asks.'), 900);
  try {
    const use = await (early || lens(face)); early = null; if (demo) { use.getTracks().forEach((t) => t.stop()); return; }
    stream?.getTracks().forEach((t) => t.stop()); stream = use; facingMode = face; video.srcObject = stream; await video.play();
    live = true; found = false; tracker.reset(); hold.reset(); moves.reset(); motion.reset(); hand.reset(); lastAt = 0; sureAt = -1e9; S.side = 'front'; Object.assign(stats, { frames: 0, slow: 0, fps: 60 }); hintUntil = 0; holo.open = 0; vw = 0; fresh = true; dress(); guide(true, ...HOLD_UP); watch(); calmer();
  } catch (e) { early = null; blocked(e); } finally { clearTimeout(asks); busy = false; }
}
function blocked(e) { if (demo) return; const none = e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError', used = e?.name === 'NotReadableError' || e?.name === 'AbortError'; bare = none; $('none').textContent = none ? 'Try the demo' : 'No card with you?'; $('again').hidden = none; guide(true, none ? 'No camera here' : used ? 'The camera is busy' : 'The camera is off', none ? 'Open ar.alacrityresearch.xyz on your phone to use your card.' : used ? 'Another app may be using it. Close that app, then try again.' : 'Allow the camera for this site in your browser settings, then try again.'); }
const dress = () => { const c = document.body.classList; c.toggle('live', live); $('previewRow').hidden = !demo; $('camRow').hidden = !live || !found; set.visible = demo; photoMesh.visible = demo; if (eye) eye.show.visible = live; size(); };
function showDemo() { stop(); demo = true; hintUntil = 0; guide(false); dress(); }
// iPhones only share the motion sensor after a tap, so there is a small button for it. Any other tap does it too
async function calmer() { if (!steady() || motion.ok || !globalThis.DeviceMotionEvent) return; if (!(await motion.start()) && globalThis.DeviceMotionEvent.requestPermission) $('still').hidden = false; }
let askedStill = false; document.addEventListener('click', async () => { if (!live || motion.ok || askedStill || !steady()) return; askedStill = true; await motion.start(); $('still').hidden = true; });
function stop() { if (recorder) shot(); stream?.getTracks().forEach((t) => t.stop()); stream = null; live = false; unpin(); holo.veil = 0.4; moves.reset(); hintUntil = 0; }
const waken = () => { if (!live) return; const t = stream?.getVideoTracks()[0]; if (!t || t.readyState === 'ended') { live = false; start(); } else if (video.paused) video.play().then(() => { fresh = true; watch(); }, () => {}); }; // back from another app: phones stop the camera while you are away
const watch = () => { if (live && video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => { fresh = true; watch(); }); };
function look(now) { // read one frame, follow the card in it, and draw exactly that frame
  if (video.readyState < 2 || !video.videoWidth) return;
  if (!eye) { eye = new Eye(gl, video); back.add(eye.show); window.cardTest.eye = eye; } photoMesh.visible = false; eye.show.visible = true;
  if (eye.next() || eye.w !== vw || eye.h !== vh) { vw = eye.w; vh = eye.h; frameAR(); }
  const a = performance.now(), K = [f, vw / 2, vh / 2], c = tracker.frame(eye, vw, vh, K, now, motion.ok ? (a, b) => motion.turn(a, b) : null), swing = motion.ok && lastAt ? motion.turn(lastAt, now) : null; pictured = 1; if (pin) hover(now); stats.ms += (performance.now() - a - stats.ms) * 0.08; if (!c) return; const sure = c.how !== 'guess'; let p;
  if (sure) { if (c.side !== S.side || c.flips !== stats.flips) { hold.reset(); stats.flips = c.flips; if (c.side !== S.side) moves.reset(); } sureAt = now; S.side = c.side; p = hold.push(c.body, c.pts.obj, c.pts.img, K, now, c.pts.loose, swing); lastAt = now; tracker.adopt(p); if (motion.ok) motion.learn(p.t, now); } else p = hold.coast(now, swing); if (!p) return;
  rootF.matrix.set(p.R[0], p.R[1], p.R[2], p.t[0], p.R[3], p.R[4], p.R[5], p.t[1], p.R[6], p.R[7], p.R[8], p.t[2], 0, 0, 0, 1).premultiply(FLIP); if (S.side === 'back') rootF.matrix.multiply(UNTURN);
  if (!sure && S.side === 'front') moves.blur(tracker.rough, now); if (sure) moves.tick(S.side === 'back' ? turn(p) : p, S.side === 'back' ? [] : tracker.thumbs, now, swing); if (stats.frames % 12 === 0) shade();
}
// ---------- pinned: the screen stays where it is in the room, and the card becomes its remote control ----------
let pin = null; const FL = (R, t) => new THREE.Matrix4().set(R[0], -R[1], -R[2], t[0], -R[3], R[4], R[5], -t[1], -R[6], R[7], R[8], -t[2], 0, 0, 0, 1); // the same turn, as the 3D camera counts
function pinned(on) { if (on === !!pin || (on && !holo.open)) return; pin = on ? { M: holo.root.matrix.clone(), at: 0 } : null; ui.pinned = !!pin; ui.version++; $('pin').setAttribute('aria-pressed', !!pin); $('pin').textContent = pin ? 'Unpin' : 'Pin'; if (!pin) holo.turn(moves.at, moves.side); else { did('pin'); hint('Pinned. You can put the card down. It still works as a remote.', 4200); } }
const unpin = () => pin && pinned(false);
function hover(now) { const R = motion.ok && pin.at ? motion.turn(pin.at, now) : null; pin.at = now; if (R) pin.M.premultiply(FL(R, [0, 0, 0])); } // when the phone turns in your hand, the screen stays where it was

// ---------- a finger on the screen itself ----------
const touch = { on: false, seen: 0, gone: 0, first: null, moved: 0, x: 0, y: 0, dwell: 0, ax: 0, ay: 0, armed: true };
function finger(t, now, dt) { // t: {x, y} in page millimetres, or null. Rest on something for half a second to open it
  const T = touch; if (!t || moves.ex) { T.gone += dt; if (T.gone > 0.18) { T.on = false; T.first = null; T.dwell = 0; T.armed = true; T.seen = 0; } else if (!t) T.dwell = Math.max(0, T.dwell - dt); holo.dwell = 0; return; } T.gone = 0;
  if (!T.first) { T.first = [t.x, t.y]; T.x = t.x; T.y = t.y; T.moved = 0; T.seen = 0; } T.seen += dt; T.moved = Math.max(T.moved, Math.hypot(t.x - T.first[0], t.y - T.first[1])); const far = Math.hypot(t.x - T.x, t.y - T.y), k = 1 - Math.exp(-dt * (6 + far * 2.2)); T.x += (t.x - T.x) * k; T.y += (t.y - T.y) * k;
  if (!T.on) { if (T.seen > 0.1 && T.moved > 7) { T.on = true; T.dwell = 0; T.ax = T.x; T.ay = T.y; } else return; } // something that never moved is not a finger
  const hit = ui.point(T.x, T.y, now); if (Math.hypot(T.x - T.ax, T.y - T.ay) > (T.armed ? 4.5 : 9)) { T.ax = T.x; T.ay = T.y; T.dwell = 0; T.armed = true; } T.dwell = hit && T.armed ? T.dwell + dt : 0; holo.dwell = clamp((T.dwell - 0.12) / 0.5, 0, 1);
  if (T.dwell > 0.62) { T.dwell = 0; T.armed = false; holo.dwell = 0; T.ax = T.x; T.ay = T.y; did('touch'); yes(); }
}
const inv3 = (m) => { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C; return [A / D, (c * h - b * i) / D, (b * f - c * e) / D, B / D, (a * i - c * g) / D, (c * d - a * f) / D, C / D, (b * g - a * h) / D, (a * e - b * d) / D]; };
function onPage() { // from picture pixels to page millimetres
  const m = holo.sheet.matrixWorld.elements, h = inv3([f * m[0] - vw / 2 * m[2], f * m[4] - vw / 2 * m[6], f * m[12] - vw / 2 * m[14], -f * m[1] - vh / 2 * m[2], -f * m[5] - vh / 2 * m[6], -f * m[13] - vh / 2 * m[14], -m[2], -m[6], -m[14]]), up = holo.up, left = !up && holo.side < 0;
  return (u, v) => { const w = h[6] * u + h[7] * v + h[8], x = (h[0] * u + h[1] * v + h[2]) / w, y = (h[3] * u + h[4] * v + h[5]) / w; return up ? [ui.W / 2 - y, ui.H + GAP - x] : left ? [ui.W - x, ui.H / 2 + y] : [x, ui.H / 2 - y]; };
}

// ---------- fingers in front of the light, and squares hidden under fingers ----------
const hid = [0, 0, 0, 0, 0], q3 = new V3(); let handMs = 0;
function fingers(dt) {
  const s = Math.max(W / vw, H / vh), px = (x, y, m) => { q3.set(x, y, 0).applyMatrix4(m).project(cam); return [q3.x * W / 2 / s + vw / 2, -q3.y * H / 2 / s + vh / 2]; }, up = holo.up, L = up ? ui.H + GAP : ui.W, w = (up ? ui.W : ui.H) / 2;
  if (tracker.skin && tracker.skin.length) hand.learn(tracker.skin); if (!hand.seen || !holo.open || ui.page === 'gone') { holo.hand(null); finger(null, 0, dt); return; } const t0 = performance.now();
  holo.root.updateMatrixWorld(true); const A = [[0, -w], [L, -w], [L, w], [0, w]].map(([x, y]) => px(x, y, holo.sheet.matrixWorld)), there = !pin || performance.now() - sureAt < 150, C = there ? [[-CARD_W / 2, -CARD_H / 2], [CARD_W / 2, -CARD_H / 2], [CARD_W / 2, CARD_H / 2], [-CARD_W / 2, CARD_H / 2]].map(([x, y]) => px(x, y, pin ? rootF.matrix : holo.root.matrixWorld)) : null;
  const all = pin || !C ? A : [...A, ...C], xs = all.map((q) => q[0]), ys = all.map((q) => q[1]), m = (Math.max(...xs) - Math.min(...xs)) * 0.05, x0 = clamp(Math.min(...xs) - m, 0, vw - 8), y0 = clamp(Math.min(...ys) - m, 0, vh - 8), x1 = clamp(Math.max(...xs) + m, x0 + 8, vw), y1 = clamp(Math.max(...ys) + m, y0 + 8, vh), bw = x1 - x0, bh = y1 - y0;
  const inside = (Q) => { const e = Q.map((a, i) => { const b = Q[(i + 1) % 4]; return [-(b[1] - a[1]) * bw / G, (b[0] - a[0]) * bh / G, (a[0] - x0) * (b[1] - a[1]) - (a[1] - y0) * (b[0] - a[0])]; }), sg = Math.sign(e[0][0] * ((Q[2][0] - x0) * G / bw) + e[0][1] * ((Q[2][1] - y0) * G / bh) + e[0][2]) || 1; return (i, j) => { for (const k of e) if ((k[0] * (i + 0.5) + k[1] * (j + 0.5) + k[2]) * sg < 0) return false; return true; }; }, iA = inside(A), iC = C ? inside(C) : () => false;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) hand.where[j * G + i] = iC(i, j) ? 2 : iA(i, j) ? 1 : 0;
  hand.look(eye.getImageData(x0, y0, bw, bh, G, G).data, dt); holo.u.cam.value = eye.tex; holo.hand(hand, eye.view.toArray(), [x0 / vw, y0 / vh, bw / vw, bh / vh], [canvas.width, canvas.height]); const pg = onPage(); finger(holo.open > 0.95 && holo.move > 0.9 && !holo.next ? hand.tip((i, j) => pg(x0 + i * bw / G, y0 + j * bh / G), ui.W, ui.H, (q) => (pin ? 99 : holo.up ? ui.H - q[1] : holo.side < 0 ? ui.W - q[0] : q[0])) : null, performance.now(), dt); handMs += (performance.now() - t0 - handMs) * 0.05; stats.hand = handMs;
}
let few = 0; function squares(dt, on) { // a square that stays hidden for a moment starts to glow
  const sc = tracker.scores; let open = 0; for (let i = 0; i < 5; i++) { const h = on && sc[i] < 0.4; if (!h) open++; hid[i] = h ? Math.min(1.5, hid[i] + dt) : 0; } few = on && open <= 2 ? few + dt : 0; holo.covered(hid.map((v) => (v > 0.7 ? (open <= 2 ? 1 : 0.5) : 0)), dt);
}
const UNTURN = TURN.clone().invert(), at = new V3(); // the sheet is thinner over dark things and a little denser over bright ones, so it stays readable
function shade() {
  const q = [[0, -1], [1, -1], [1, 1], [0, 1]].map(([a, b]) => { at.set(a * (holo.up ? GAP + ui.H : ui.W), b * (holo.up ? ui.W : ui.H) / 2, 0).applyMatrix4(holo.sheet.matrixWorld).project(cam); const s = Math.max(W / vw, H / vh); return [at.x * W / 2 / s + vw / 2, -at.y * H / 2 / s + vh / 2]; }), xs = q.map((v) => v[0]), ys = q.map((v) => v[1]), x0 = clamp(Math.min(...xs), 0, vw), x1 = clamp(Math.max(...xs), 0, vw), y0 = clamp(Math.min(...ys), 0, vh), y1 = clamp(Math.max(...ys), 0, vh);
  if (x1 - x0 < 60 || y1 - y0 < 60) return; const d = eye.getImageData(x0, y0, x1 - x0, y1 - y0, 8, 8).data; let s = 0; for (let i = 0; i < 64; i++) s += (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 2550 / 64; holo.veil = clamp(0.30 + 0.36 * s ** 1.2, 0.30, 0.62);
}
// If the phone cannot keep up: first a slightly coarser picture, then the small extras less often. The camera keeps its full speed, because that also means a shorter exposure and less blur
function pace(dt) { if (dt > 0.2) return; stats.frames++; stats.fps += (1 / Math.max(dt, 0.004) - stats.fps) * 0.03; if (stats.frames < 100 || stats.frames % 60) return; const min = recorder ? 28 : 44; if (stats.fps < min && dpr > 1.5) sharp(Math.max(1.5, dpr - 0.25)); else if (stats.fps < min) stats.slow = Math.min(2, stats.slow + 1); else if (stats.fps > 55 && stats.slow) stats.slow--; }
const sharp = (v) => { dpr = v; gl.setPixelRatio(v); gl.setSize(W, H, false); };

// ---------- commands, from the card or from the phone's screen ----------
const done = new Set(), sideAngle = () => 90, buzz = () => { try { navigator.vibrate?.(8); } catch {} };
const did = (k) => { if (!done.has(k)) { done.add(k); ticks(); } };
function yes() { holo.ping(true); buzz(); click('yes'); ui.yes(); } function no() { holo.ping(false); buzz(); click('no'); ui.no(); }
const hook = (what, v) => {
  if (what === 'page') { holo.setPage(v); touch.armed = false; touch.dwell = 0; if (ui.page === 'stock') history(ui.arg, '1d'); if (ui.page !== 'office' && office) { office.focus(null); office.close(false); near = false; } }
  if (what === 'pick') { if (v && v.set && ui.page === 'stock') history(ui.arg, v.set.range); if (ui.page === 'office' && office) { office.focus(v.focus); if (near) { office.close(false); near = false; } } }
  if (what === 'nothing' && v) return holo.nudge(); if (what === 'answered') return did('answer'); if (what === 'pin') return pinned(!pin); if (what === 'answer') { answer(v.id, v.say).then(v.done, () => v.done('unsure')); return; }
  if (what === 'near') { if (near && office) { near = false; office.close(false); } return; }
  if (what === 'close') { if (v) { if (office && ui.item()?.focus) { near = true; office.close(true); } return true; } if (near) { near = false; office.close(false); return true; } if (ui.sel > 0) { ui.sel = 0; ui.centre(); ui.version++; office?.focus(null); return true; } return false; }
}; let near = false;

function init(createOffice) {
  gl.setPixelRatio(dpr); gl.autoClear = false; gl.toneMapping = THREE.NoToneMapping; S = { side: 'front' }; build(); rootF.matrixAutoUpdate = rootW.matrixAutoUpdate = false;
  office = createOffice ? createOffice() : null; if (office) { D.team = office.order.map((id) => ({ id, ...office.info(id) })); D.working = D.team.filter((t) => t.state === 'Working').length; }
  ui = new UI(D, hook); holo = new Holo(ui, office); scene.add(holo.root); holo.ui = ui;
  moves = new Gestures((name, a, b) => { if (name === 'turn') { if (!pin) holo.turn(a, moves.side); did('turn'); } if (name === 'lean') holo.press = a; if (name === 'move') { ui.move(a, b); did('slide'); } if (name === 'pinch') { if (ui.pinch(a)) did('pinch'); } if (name === 'pan') ui.pan(a, b); if (name === 'yes') { did('yes'); yes(); } if (name === 'no') { did('no'); no(); } });
  holo.at = 90; holo.side = 1; holo.pose();
  onChange(() => { ui.lay(true); hqLabel(); }); if (priceAge() > 6e4) quotes(); weather(); hq().then(hqLabel); setInterval(() => { if (document.hidden) return; hq(); if (inUse() && priceAge() > 29e4) quotes(); }, 6e4); setInterval(() => !document.hidden && weather(), 9e5); document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (priceAge() > 6e4) quotes(); hq(); waken(); } else if (recorder) shot(); });
  setInterval(() => { if (!office) return; let n = 0, ch = false; for (const t of D.team) { const i = office.info(t.id), said = D.said && D.said[t.id]; if (i.state !== t.state || i.doing !== t.doing || said !== t.said) { Object.assign(t, i, { said }); ch = true; } if (i.state === 'Working') n++; } if (n !== D.working) { D.working = n; if (ui.page === 'home') ch = true; } if (ch && (ui.page === 'office' || ui.page === 'home')) ui.version++; }, 700); setInterval(() => ui.page === 'home' && ui.version++, 2e4);
  addEventListener('resize', size); size(); ticks(); requestAnimationFrame(loop); if (/^#(demo|test-card)$/.test(location.hash)) showDemo(); else start();
}
$('start').onclick = $('again').onclick = () => gl && start(); $('none').onclick = () => (bare ? showDemo() : open('noneSheet')); $('menu').onclick = () => open('menuSheet'); $('card2').onclick = () => { open(null); card(true); }; document.addEventListener('click', (e) => { if (e.target.closest('[data-demo]')) { open(null); showDemo(); } }); $('pin').onclick = () => { if (!pin && !holo.open) return hint('Show me the card first, then pin its screen.'); pinned(!pin); }; $('noBtn').onclick = () => no(); $('noBtn2').onclick = () => no(); $('turnBtn').onclick = () => { sim.touched = true; play('turn'); };
const flag = (id, key, def, on) => { const b = $(id), show = (v) => { b.setAttribute('aria-checked', v); }; let v = (readS(key) ?? (def ? '1' : '0')) === '1'; show(v); on(v, false); b.onclick = async () => { const w = !v, ok = await on(w, true); if (ok === false) return; v = w; keepS(key, v ? '1' : '0'); show(v); }; return () => v; };
flag('soundBtn', 'light-card-sound', true, (v, tapped) => { setSound(v); if (tapped && v) { wake(); setTimeout(() => click('yes'), 60); } });
const steady = flag('steadyBtn', 'light-card-steady', true, async (v, tapped) => { if (!tapped) return; if (!v) { motion.stop(); return; } if (!(await motion.start())) { $('steadyNote').textContent = 'This phone did not allow its motion sensor. Close and reopen the page to be asked again.'; return false; } $('steadyNote').textContent = ''; });
let usedAt = performance.now(); const used = () => { usedAt = performance.now(); }; addEventListener('pointerdown', used); addEventListener('keydown', used);
const inUse = () => performance.now() - (live ? Math.max(usedAt, sureAt) : usedAt) < 6e5; // a page left open on a desk stops asking for prices after ten minutes
addEventListener('pointerdown', wake); addEventListener('click', wake);

// the phone's own screen works as a trackpad too: drag to move, tap for yes
const fing = new Map(); let spread = 0;
canvas.addEventListener('pointerdown', (e) => { sim.touched = true; fing.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); if (fing.size === 2) { const [a, b] = [...fing.values()]; spread = Math.hypot(a[0] - b[0], a[1] - b[1]); drag.down = null; return; } drag.down = [e.clientX, e.clientY]; drag.moved = 0; drag.t = performance.now(); });
canvas.addEventListener('pointermove', (e) => { if (!fing.has(e.pointerId) || !ui) return; const was = fing.get(e.pointerId); fing.set(e.pointerId, [e.clientX, e.clientY]); if (fing.size === 2) { const [a, b] = [...fing.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread > 10 && d > 10 && ui.pinch(d / spread)) did('pinch'); spread = d; ui.pan((e.clientX - was[0]) * 0.21, true); return; } if (!drag.down) return; const dx = e.clientX - drag.down[0], dy = e.clientY - drag.down[1]; drag.moved += Math.abs(dx) + Math.abs(dy); drag.down = [e.clientX, e.clientY]; if (drag.moved > 6) { ui.move(dx * 0.42, dy * 0.42); sim.tx = clamp(sim.tx + dx * 0.0008, -0.2, 0.2); sim.ty = clamp(sim.ty + dy * 0.0008, -0.15, 0.15); } });
const lift = (e, ok) => { fing.delete(e.pointerId); if (ok && drag.down && drag.moved <= 8 && performance.now() - drag.t < 450 && (demo || holo?.open > 0.5)) yes(); drag.down = null; sim.tx = sim.ty = 0; }; canvas.addEventListener('pointerup', (e) => lift(e, true)); canvas.addEventListener('pointercancel', (e) => lift(e, false));
addEventListener('keydown', (e) => { if (e.target.matches('input,textarea')) return; const k = { ArrowLeft: [-9, 0], ArrowRight: [9, 0], ArrowUp: [0, -9], ArrowDown: [0, 9] }[e.key]; if (!$('cardView').hidden) { if (e.key === 'Escape') card(false); return; } if (k && ui) ui.move(...k, true); if (e.key === 'Enter' && e.target === document.body) yes(); if (e.key === 'Escape') { if (sheets.some((s) => !$(s).hidden)) open(null); else no(); } });

// ---------- sheets ----------
const sheets = ['movesSheet', 'helpSheet', 'hqSheet', 'menuSheet', 'noneSheet'], open = (id) => sheets.forEach((s) => { $(s).hidden = s !== id; });
document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) open(null); }); $('help').onclick = () => open('helpSheet'); $('moves').onclick = () => { ticks(); open('movesSheet'); };
const ticks = () => document.querySelectorAll('[data-move]').forEach((li) => { li.classList.toggle('done', done.has(li.dataset.move)); const b = li.querySelector('button'); b.hidden = !demo || 'live' in b.dataset; });
$('movesSheet').addEventListener('click', (e) => { const li = e.target.closest('button')?.closest('[data-move]'); if (li) { sim.touched = true; open(null); play(li.dataset.move); } });
let mail = ''; const hqLabel = () => { $('hqIn').hidden = !!signedIn(); $('hqOut').hidden = !signedIn(); $('hqWho').textContent = signedIn(); };
$('hq').onclick = () => { hqLabel(); $('stocks').value = D.list.join(', '); open('hqSheet'); }; $('out').onclick = signOut;
$('stocks').onchange = () => { const l = $('stocks').value.toUpperCase().split(/[\s,]+/).filter((x) => /^[A-Z0-9.^=-]{1,12}$/.test(x)).slice(0, 12); setList(l); $('stocks').value = (l.length ? l : DEFAULT).join(', '); };
const signIn = async (fn, ok) => { const n = $('hqNote'); n.textContent = 'One moment…'; try { await fn(); n.textContent = ''; ok(); } catch (e) { const m = String(e.message || ''); n.textContent = /invalid login/i.test(m) ? 'Wrong email or password.' : /expired|invalid/i.test(m) ? 'That code did not work. Ask for a new one.' : /signups|not found/i.test(m) ? 'There is no HQ account with that email.' : /rate|security/i.test(m) ? 'Too many tries. Wait a minute.' : /fetch|network|load/i.test(m) ? 'Could not reach HQ. Check your connection.' : 'That did not work. Try again.'; } };
$('byPass').onsubmit = (e) => { e.preventDefault(); mail = $('mail').value.trim(); const pw = $('pass').value; signIn(() => (pw ? withPassword(mail, pw) : sendCode(mail)), () => { $('pass').value = ''; if (pw) { hqLabel(); open(null); } else { $('byPass').hidden = true; $('byCode').hidden = false; $('code').focus(); } }); };
$('byCode').onsubmit = (e) => { e.preventDefault(); signIn(() => withCode(mail, $('code').value.trim()), () => { $('byCode').hidden = true; $('byPass').hidden = false; hqLabel(); open(null); }); };

// ---------- test card: the same card on a second screen, with a thumb that follows the mouse ----------
let face = 'front', upright = true, flick = 0; const art = $('cardArt'), thumbEl = $('thumb');
const showCard = () => { $('cardFace').innerHTML = svg(face, '#1d1f21', '#dcdbd7'); $('cardTurn').setAttribute('transform', `rotate(${upright ? 90 : 0})`); thumbEl.style.display = 'none'; }; showCard();
$('cardFlip').onclick = () => { face = face === 'front' ? 'back' : 'front'; showCard(); }; $('cardRot').onclick = () => { upright = !upright; const a = $('cardTurn'), from = upright ? 0 : 90, t0 = performance.now(), go = (now) => { const k = clamp((now - t0) / 500, 0, 1), s = k * k * (3 - 2 * k); a.setAttribute('transform', `rotate(${from + ((upright ? 90 : 0) - from) * s})`); if (k < 1) requestAnimationFrame(go); }; thumbEl.style.display = 'none'; requestAnimationFrame(go); };
const nod = (dir) => { if (performance.now() - flick < 600) return; flick = performance.now(); $('cardMove').animate([{ transform: 'translateY(0)' }, { transform: `translateY(${dir * 13}px) rotate(${dir * (upright ? 9 : 2)}deg)`, offset: 0.42 }, { transform: 'translateY(0)' }], { duration: 380, easing: 'ease-in-out' }); };
art.addEventListener('pointermove', (e) => { const m = $('cardTurn').getScreenCTM(); if (!m || face === 'back') return; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()), top = -PAD.cy - PAD.y, on = Math.abs(p.x) < PAD.x + 3 && p.y > top - 3 && p.y < CARD_H / 2, two = e.shiftKey && !upright, x = two ? Math.max(6, Math.abs(p.x)) : p.x, y = Math.max(top + 2, p.y) + 6; thumbEl.style.display = on ? '' : 'none'; if (on) thumbEl.setAttribute('d', upright ? `M${x + 9} 46 L${x} ${y}` : two ? `M58 ${y + 8} L${x + 3} ${y} M-58 ${y + 8} L${-x - 3} ${y}` : `M${x + 44} ${y + 14} L${x} ${y}`); });
art.addEventListener('pointerleave', () => { thumbEl.style.display = 'none'; }); art.addEventListener('click', () => nod(1)); art.addEventListener('contextmenu', (e) => { e.preventDefault(); nod(-1); });
const card = (on) => { $('cardView').hidden = !on; if (on !== (location.hash === '#test-card')) location.hash = on ? 'test-card' : ''; }; $('card').onclick = () => card(true); $('cardClose').onclick = () => card(false); addEventListener('hashchange', () => card(location.hash === '#test-card')); card(location.hash === '#test-card');
if (location.hash === '#go') { try { window.history.replaceState(null, '', location.pathname); } catch {} } // older links
if (gl && !/^#(demo|test-card)$/.test(location.hash)) { document.body.classList.add('guide'); early = lens(facingMode); early.catch(() => {}); }

// ---------- recording ----------
let recorder = null, chunks = [], clip = null, clipUrl = '', mic = null, recAt = 0, downloads = null; window.claude?.use?.('downloads').then((d) => { downloads = d; }).catch(() => {});
async function shot() {
  if (recorder) return recorder.stop(); if (!canvas.captureStream || !window.MediaRecorder) return hint('Recording is not available here. Use your phone\'s screen recording.', 5000);
  const out = canvas.captureStream(30); try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); mic.getAudioTracks().forEach((t) => out.addTrack(t)); } catch { mic = null; hint('Recording without sound: the microphone is off.'); }
  const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)); try { recorder = new MediaRecorder(out, { mimeType: type, videoBitsPerSecond: 9e6 }); } catch { mic?.getTracks().forEach((t) => t.stop()); return hint('Recording is not available here. Use your phone\'s screen recording.', 5000); }
  chunks = []; recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => { clip = new Blob(chunks, { type: (recorder.mimeType || type || 'video/webm').split(';')[0] }); recorder = null; mic?.getTracks().forEach((t) => t.stop()); mic = null; $('shot').classList.remove('on'); $('shot').setAttribute('aria-label', 'Record video'); if (clipUrl) URL.revokeObjectURL(clipUrl); clipUrl = URL.createObjectURL(clip); $('clip').src = clipUrl; $('keepNote').hidden = true; $('saved').hidden = false; };
  if (dpr > 1.5) sharp(1.5); recorder.start(500); recAt = performance.now(); $('shot').classList.add('on'); $('shot').setAttribute('aria-label', 'Stop recording');
}
$('shot').onclick = shot; $('drop').onclick = () => { $('clip').pause(); $('saved').hidden = true; };
$('keep').onclick = async () => { const name = `light-card-${new Date().toLocaleTimeString('en-GB').replace(/:/g, '')}.${clip.type.includes('mp4') ? 'mp4' : 'webm'}`, note = (t) => { $('keepNote').textContent = t; $('keepNote').hidden = false; }; try { if (downloads) { await downloads.save({ filename: name, data: clip }); return note('Saved.'); } const file = new File([clip], name, { type: clip.type }); if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] }); const a = document.createElement('a'); a.href = clipUrl; a.download = name; a.click(); note('Check your downloads.'); } catch (e) { if (e?.name !== 'AbortError') note('That did not save. Try again, or use your phone\'s screen recording.'); } };

// ---------- main loop ----------
let last = performance.now(), pictured0 = 0, skip = 0; const inView = () => { at.set(holo.up ? GAP + ui.H / 2 : ui.W / 2, 0, 0).applyMatrix4(holo.sheet.matrixWorld).project(cam); return Math.abs(at.x) < 1.15 && Math.abs(at.y) < 1.15 && at.z < 1; };
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); if (live) { pace((now - last) / 1000); eye?.beat(now - last); } last = now; let seen = true, sure = 1;
  if (!live && !demo) { gl.clear(); return; } // waiting for the camera: only the outline of a card
  if (live) {
    if (fresh || !video.requestVideoFrameCallback) { fresh = false; look(now); } const lost = now - sureAt; sure = Math.max(0, 1 - (lost - 200) / 400); seen = !!pin || lost < 2600; if (pin) sure = 1; if (lost < 300 && !found) { found = true; $('still').hidden = true; dress(); } guide(!seen, ...(seen ? [] : HOLD_UP)); // it waits for the card instead of vanishing
    if (now > hintUntil) say(recorder ? `Recording ${Math.floor((now - recAt) / 1000)} s` : pin ? (inView() ? '' : 'The screen is pinned out of view. Turn back, or tap Unpin.') : !seen ? '' : lost > 700 ? 'Holding on. Show me the card again.' : few > 1.2 ? 'Uncover the glowing squares for a steadier screen.' : done.size > 3 ? '' : 'Thumb moves. Flick down for yes, up to go back.');
  } else { simTick(now, dt); if (now > hintUntil) say('Demo. Drag to move, tap to open.'); }
  rootW.matrix.copy(rootF.matrix); if (S.side === 'back') rootW.matrix.multiply(TURN); holo.root.matrix.copy(pin ? pin.M : rootW.matrix); holo.root.matrixWorldNeedsUpdate = true; if (live) { if (pictured && ui) { if (!(stats.slow > 1 && (skip ^= 1))) { fingers(Math.min(0.1, (now - pictured0) / 1000)); pictured0 = now; } pictured = 0; } squares(dt, !pin && sure > 0.9 && now - sureAt < 120); } else { holo.hand(null); holo.dwell = 0; holo.covered([0, 0, 0, 0, 0], dt); } holo.finger = moves.touching || touch.on || !!drag.down; holo.slow = stats.slow; ui.tick(now); if (moves.touching) ui.touch = true;
  { const x = moves.ex; if (x && !x.blind) holo.press = x.dir * clamp(((moves.pv - moves.base) * x.dir - 5) / 13, 0, 1); } holo.tick(dt, seen, sure, gl); /* how far a flick has come, not just that there is one */ gl.clear(); gl.render(back, backCam); gl.clearDepth(); gl.render(scene, cam);
}
Object.defineProperties(window.cardTest, Object.getOwnPropertyDescriptors({ get S() { return S; }, D, get holo() { return holo; }, get ui() { return ui; }, get moves() { return moves; }, get office() { return office; }, tracker, stats, done, hand, motion, touch, pinned, get pin() { return pin; }, sim, cam, play, yes, no, get sure() { return performance.now() - sureAt; } }));
if (gl) Promise.all([import('./office.js').then((m) => m.createOffice).catch((e) => { console.warn('office', e); return null; }), (document.fonts?.load('600 20px "Geist"') || Promise.resolve()).catch(() => {})]).then(([o]) => init(o));
