// The camera picture, for the screen and for the tracker.
//
// Phones differ a lot in which route is quick, so there are three, and each is tried on real pictures for a moment:
//   0  one copy of the video, used for both
//   1  the graphics chip takes the picture straight from the video; the tracker reads a copy
//   2  the graphics chip takes it, and hands the tracker just the part it is searching
// The route with the smoothest picture is kept.
import * as THREE from 'three';

const quad = (frag, uniforms) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `uniform sampler2D cam; uniform vec4 part; varying vec2 v; void main(){ ${frag} }`, depthTest: false, depthWrite: false, toneMapped: false })); m.frustumCulled = false; return m; };

export class Eye {
  constructor(gl, video) {
    this.gl = gl; this.video = video; this.w = this.h = 0; this.pad = document.createElement('canvas'); this.ctx = this.pad.getContext('2d', { willReadFrequently: true, alpha: false });
    const tex = (from, isVideo) => { const t = new THREE.Texture(from); if (isVideo) { t.isVideoTexture = true; t.update = () => {}; t.internalFormat = 'RGBA'; } t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = false; return t; }; // rows run downwards, as in the video
    this.copy = tex(this.pad); this.direct = tex(video, true); this.tex = this.copy;
    this.view = new THREE.Vector4(0, 0, 1, 1); // the part on screen: x, y, width, height, y counted from the bottom
    this.show = quad('vec2 u=part.xy+v*part.zw; gl_FragColor=vec4(texture2D(cam,vec2(u.x,1.-u.y)).rgb,1.);', { cam: { value: this.tex }, part: { value: this.view } });
    this.cut = quad('gl_FragColor=vec4(texture2D(cam,part.xy+v*part.zw).rgb,1.);', { cam: { value: this.tex }, part: { value: new THREE.Vector4() } }); this.lab = new THREE.Scene(); this.lab.add(this.cut); this.eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.rt = null; this.buf = [];
    this.mini = document.createElement('canvas'); this.mctx = this.mini.getContext('2d', { willReadFrequently: true, alpha: false }); this.mode = 0; this.n = 0; this.fixed = false; this.trial();
  }
  trial() { this.n = 0; this.at = 0; this.beats = [[], [], []]; this.work = [0, 0, 0]; this.score = null; }
  // called once per drawn frame, with the time since the last one in ms
  beat(ms) {
    if (this.fixed || !this.w) return; const at = this.at++, k = at / 24 | 0; if (at % 24 > 5 && ms < 200) this.beats[this.mode].push(ms); this.mode = (k + (at % 24 === 23 ? 1 : 0)) % 3; if (at < 143) return;
    this.score = this.beats.map((b, i) => { const s = b.sort((x, y) => x - y).slice(0, Math.ceil(b.length * 0.85)); return s.length > 9 ? s.reduce((x, y) => x + y, 0) / s.length + 0.5 * this.work[i] : 1e9; }); this.mode = this.score.indexOf(Math.min(...this.score)); this.fixed = true;
  }
  // a new picture. True when its size changed
  next() {
    const v = this.video, w = v.videoWidth, h = v.videoHeight, ch = w !== this.w || h !== this.h; if (ch) { this.w = w; this.h = h; this.pad.width = w; this.pad.height = h; this.copy.dispose(); this.direct.dispose(); this.rt?.dispose(); this.rt = null; if (this.at) { this.fixed = false; this.trial(); } }
    const t = performance.now(); this.n++; this.now = this.mode; this.tex = this.now ? this.direct : this.copy; if (!this.now) this.take(); this.show.material.uniforms.cam.value = this.cut.material.uniforms.cam.value = this.tex; this.tex.needsUpdate = true; this.gl.initTexture(this.tex); this.busy(t); return ch;
  }
  busy(t) { const m = this.now; this.work[m] += (performance.now() - t - this.work[m]) * 0.1; }
  take() { if (this.got !== this.n) { this.got = this.n; this.ctx.drawImage(this.video, 0, 0); } }
  // the pixels of one part, x y w h in video pixels, scaled to W x H
  getImageData(x, y, w, h, W = w, H = h) { return { data: this.now === 2 ? this.chip(x, y, w, h, W, H) : this.plain(x, y, w, h, W, H), width: W, height: H }; }
  plain(x, y, w, h, W, H) { // the video is copied once per picture, whoever asks first; every part is read from that copy
    this.take(); if (W === w && H === h) return this.ctx.getImageData(x, y, w, h).data;
    const k = this.mini; if (k.width !== W || k.height !== H) { k.width = W; k.height = H; } this.mctx.drawImage(this.pad, x, y, w, h, 0, 0, W, H); return this.mctx.getImageData(0, 0, W, H).data;
  }
  chip(x, y, w, h, W, H) {
    const n = Math.max(this.w, this.h, 64); if (!this.rt) this.rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: false }); const r = this.rt, k = W * H < 2e4 ? 1 : 0; if (!this.buf[k] || this.buf[k].length < W * H * 4) this.buf[k] = new Uint8Array(W * H * 4);
    this.cut.material.uniforms.part.value.set(x / this.w, y / this.h, w / this.w, h / this.h); r.viewport.set(0, 0, W, H); r.scissor.set(0, 0, W, H); const was = this.gl.getRenderTarget(); this.gl.setRenderTarget(r); this.gl.render(this.lab, this.eye); this.gl.readRenderTargetPixels(r, 0, 0, W, H, this.buf[k]); this.gl.setRenderTarget(was); return this.buf[k];
  }
}
