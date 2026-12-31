// The hologram: a thin sheet of light that shoots out of the card's long edge.
import * as THREE from 'three';
import { UI, draw, PX } from './screens.js';
import { CARD_W, CARD_H, ROW } from './card.js';
import { G, B } from './hand.js';

const GAP = 11, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), M = 16, D = Math.PI / 180;
const ease = (k) => 1 - (1 - clamp(k)) ** 3.2, soft = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };

export class Holo {
  constructor(ui, office) {
    this.ui = ui; this.office = office; this.open = 0; this.at = 90; this.side = 1; this.move = 1; this.dir = 1; this.time = 0; this.veil = 0.42; this.sel = null; this.pt = [48, 44]; this.gone = 0; this.sp = 0; this.pv = 0; this.slid = 0; this.shake = 9;
    this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.hold = new THREE.Group(); this.root.add(this.hold);
    this.page = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = 140 * PX; c.height = 88 * PX; const x = c.getContext('2d'); x.scale(PX, PX); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.anisotropy = 4; return { x, t, sig: '' }; }); this.cur = 0;
    this.win = new THREE.WebGLRenderTarget(768, 640, { samples: 4 }); this.win.texture.generateMipmaps = false;
    const tex = (n, lin) => { const t = new THREE.DataTexture(new Uint8Array(n * n * 4), n, n); t.magFilter = t.minFilter = lin; t.needsUpdate = true; return t; }; this.hm = tex(G, THREE.LinearFilter); this.tab = tex(B, THREE.LinearFilter);
    const v2 = () => ({ value: new THREE.Vector2() }), v4 = () => ({ value: new THREE.Vector4() }), one = (v = 0) => ({ value: v });
    this.u = { a: one(null), b: one(null), win: one(this.win.texture), wr: v4(), wa: one(), size: v2(), base: one(CARD_W), o: one(), mv: one(1), dir: one(1), from: v2(), hl: v4(), ha: one(), pt: v2(), pa: one(), t: one(), veil: one(0.42), al: one(1), up: one(), ping: one(9), pc: one(1), dw: one(), pr: one(), sl: one(), so: one(), nu: one(),
      cam: one(null), hm: one(this.hm), tab: one(this.tab), view: v4(), hb: v4(), res: v2(), hp: one(), lum: one(120) };
    const g = new THREE.PlaneGeometry(1, 1); g.translate(0.5, 0, 0);
    this.sheet = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
      // p: millimetres. x = out of the card's edge, y = along it (up as you see it when the card is upright)
      vertexShader: `uniform vec2 size; uniform float up; varying vec2 p; varying float gl; void main(){ vec2 s=abs(up-1.)<.5?vec2(size.y+${GAP}.,size.x):size; p=vec2(position.x*(s.x+${M}.+3.)-3.,position.y*(max(s.y,${CARD_W}.)+${2 * M}.)); vec4 m=modelViewMatrix*vec4(p,0.,1.); vec3 n=normalize(normalMatrix*vec3(0.,0.,1.)); gl=1.-abs(dot(n,normalize(m.xyz))); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `uniform sampler2D a,b,win; uniform vec4 wr,hl; uniform vec2 size,from,pt; uniform float dw,pr,sl,so,nu,base,o,mv,dir,ha,pa,wa,t,veil,al,up,ping,pc; varying vec2 p; varying float gl;
        uniform sampler2D cam,hm,tab; uniform vec4 view,hb; uniform vec2 res; uniform float hp,lum;
        vec3 cl(vec2 u){ return texture2D(cam,vec2(u.x,1.-u.y)).rgb; }
        float hand(){ if(hp<.01) return 0.; vec2 u=view.xy+gl_FragCoord.xy/res*view.zw, e=(vec2(u.x,1.-u.y)-hb.xy)/hb.zw; if(e.x<0.||e.y<0.||e.x>1.||e.y>1.) return 0.; vec2 m=texture2D(hm,e).rg; if(m.y<.02) return 0.;   // near a hand: decide point by point
          vec2 t=view.zw/res*1.2; vec3 c=(cl(u)*2.+cl(u+t)+cl(u-t)+cl(u+vec2(t.x,-t.y))+cl(u+vec2(-t.x,t.y)))/6.*255.; vec3 l=log(c+10.); vec2 q=vec2(l.r-l.g,l.b-l.g); float k=texture2D(tab,(q+.9)/2.).r, y=(c.r+2.*c.g+c.b)*.25; k*=smoothstep(.22,.34,y/lum);
          return hp*clamp(max(smoothstep(.45,.95,m.x),smoothstep(.02,.45,m.y)*smoothstep(.26,.62,k)),0.,1.); }
        float box(vec2 q,vec2 h,float r){ vec2 d=abs(q)-h+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
        float arrow(vec2 q){ vec2 v[4]; v[0]=vec2(0.); v[1]=vec2(2.3,6.7); v[2]=vec2(3.35,3.35); v[3]=vec2(6.7,2.3); float d=dot(q,q), s=1.; for(int i=0;i<4;i++){ int j=i==0?3:i-1; vec2 e=v[j]-v[i], w=q-v[i], b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.); d=min(d,dot(b,b)); bvec3 g=bvec3(q.y>=v[i].y,q.y<v[j].y,e.x*w.y>e.y*w.x); if(all(g)||all(not(g))) s=-s; } return s*sqrt(d)-.32; }
        void main(){ float top=step(abs(up-1.),.5), gap=top*${GAP}.; vec2 s=top>.5?vec2(size.y+gap,size.x):size; float L=s.x*o, w=mix(base,s.y,top>.5?smoothstep(.2,1.,o):1.)*.5, hw=w;
          float d=max(max(abs(p.y)-hw,gap-p.x),p.x-L); if(p.x>L-4.&&abs(p.y)>hw-4.) d=length(max(vec2(p.x-L,abs(p.y)-hw)+4.,0.))-4.; if(top>.5&&p.x<gap+4.&&abs(p.y)>hw-4.) d=length(max(vec2(gap-p.x,abs(p.y)-hw)+4.,0.))-4.;
          float bh=mix(base*.5,w-3.,clamp(p.x/max(gap,1.),0.,1.)), beam=top*smoothstep(0.,2.5,bh-abs(p.y))*smoothstep(-.5,.5,p.x)*smoothstep(gap+.6,gap-.6,p.x)*(.10+.30*exp(-p.x*.22))*step(p.x,L);
          float px=max(fwidth(d),.02), in_=clamp(.5-d/px,0.,1.), fly=1.-smoothstep(.86,1.,o), edge=abs(p.x-L), lit=smoothstep(.8,1.,o);
          vec2 q=up<.5?vec2(p.x,size.y*.5-p.y):up<1.5?vec2(size.x*.5-p.y,size.y+gap-p.x):vec2(size.x-p.x,size.y*.5+p.y);   // page millimetres, y down
          vec3 ice=vec3(.62,.86,1.); float af=veil*(.86+.14*smoothstep(0.,60.,p.x)); vec3 c=vec3(.012,.060,.125)*af;
          c+=ice*(.055+.12*exp(-p.x/9.)+.12*gl*gl); float bw=fwidth(p.x); c+=ice*.006*sin(p.x*2.6)*clamp(1.-bw*1.4,0.,1.);
          float sw=fract(t*.085)*1.5-.2; c+=ice*.035*exp(-pow((p.x/s.x-sw)*9.,2.))*lit;
          vec4 tx=vec4(0.); vec2 z=from, qs=q+vec2(nu,sl*9.); float dip=pr*ha*lit;   // qs: the page itself, which slides up on a flick up and shakes when there is nothing to open
          float ka=mv<1.?1.:0.;
          if(wa>.01){ vec2 e=(qs-wr.xy)/wr.zw; if(e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.){ vec4 k=texture2D(win,vec2(e.x,1.-e.y)); vec3 kc=pow(max(k.rgb,0.),vec3(.4545)); float m=smoothstep(0.,.03,min(min(e.x,1.-e.x),min(e.y,1.-e.y)))*wa*mv*lit; c=mix(c,kc*.94+ice*.03,k.a*m*.90); af=mix(af,1.,k.a*m*.80); } }
          if(ha>.01){ float h=box(qs-hl.xy,hl.zw*(1.-.055*dip),2.6); float hi=clamp(.5-h/px,0.,1.); c+=ice*(hi*(.13+max(pr,0.)*.24)+smoothstep(.55,.0,abs(h+.2))*.42+exp(-max(h,0.)*.9)*.07)*ha*lit; af+=hi*ha*.05*lit; }
          for(int i=0;i<2;i++){ bool back=dir<0.; float f=i==0?(back?1.-smoothstep(0.,.55,mv):1.-mv):back?smoothstep(.3,1.,mv):mv; if(f<.01) continue; float g=i==0?(back?1.:1.+.22*mv):back?1.+.05*(1.-mv):1.-.16*(1.-mv); vec2 r_=i==0?q+vec2(0.,back?so*9.+30.*mv:0.):qs; if(i==1&&abs(dip)>.004&&box(qs-hl.xy,hl.zw,2.6)<0.) r_=hl.xy+(qs-hl.xy)/(1.-.055*dip); f*=i==0?1.-.4*so*(back?1.:0.):1.-.4*sl; vec2 e=(z+(r_-z)/g)/vec2(140.,88.); if(e.x<0.||e.x>size.x/140.||e.y<0.||e.y>1.) continue; vec2 uv=vec2(e.x,1.-e.y); vec4 k=i==0?texture2D(a,uv):texture2D(b,uv); vec4 bl=i==0?vec4(0.):texture2D(b,uv,3.2); tx+=(k+vec4(bl.rgb*.16,bl.a*.20)*(1.-k.a))*f; }
          float sc=smoothstep(0.,1.,(lit*1.25-p.x/s.x)*4.); tx*=sc; tx=min(tx,vec4(1.)); c=c*(1.-tx.a)+tx.rgb; af=af*(1.-tx.a)+tx.a;
          if(pa>.01){ float r=length(q-pt); if(r<11.){ float a_=arrow((q-pt)*(1.+.14*pr)), k=pa*lit, o_=smoothstep(.95,.45,a_)*k, f_=clamp(.5-a_/px,0.,1.)*k; c=mix(c,vec3(.015,.045,.09),o_); af=mix(af,1.,o_*.9); c=mix(c,vec3(1.),f_); af=max(af,f_); } if(dw>.01){ vec2 e=q-pt; float g=atan(e.x,-e.y)/6.2832; g=g<0.?g+1.:g; float m=smoothstep(.75,.35,abs(r-5.2)); c+=(ice*.25+vec3(.95)*step(g,dw))*m*lit; af=max(af,m*.7*step(g,dw)); } if(ping<1.) c+=mix(vec3(1.,.62,.56),vec3(.6,1.,.8),pc)*smoothstep(1.4,0.,abs(r-ping*17.))*(1.-ping)*.9; }
          float rim=smoothstep(.62,.12,abs(d+.28)); c+=ice*rim*.62; af=min(1.,af+rim*.25);
          vec3 glow=ice*exp(-max(d,0.)*.42)*.17*(1.-in_)*smoothstep(-3.,1.,p.x);
          float across=smoothstep(hw+1.2,hw-1.2,abs(p.y)), blade=exp(-edge*1.5)*1.35+exp(-edge*.30)*.50; vec3 fl=ice*blade*across*fly*smoothstep(-2.5,0.,p.x); fl+=vec3(1.)*exp(-edge*4.)*across*fly;
          float root=exp(-abs(p.x)*1.1)*.75+exp(-abs(p.x)*.28)*.22; vec3 rt=ice*beam+ice*root*smoothstep(base*.5+.6,base*.5-1.5,abs(p.y))*(1.+fly*.9);
          float hn=hand(); vec3 on_=ice*hn*(1.-hn*.35)*.10*(in_+.5*exp(-max(d,0.)*.2)*(1.-in_));   // fingers cover the light, and catch a little of it
          gl_FragColor=vec4(((c*in_+glow+fl+rt)*(1.-hn)+on_)*al,clamp(af*in_+dot(fl+rt,vec3(.2)),0.,1.)*al*(1.-hn)); }` })); this.sheet.frustumCulled = false; this.sheet.renderOrder = 10; this.hold.add(this.sheet);
    this.cu = { k: { value: [0, 0, 0, 0, 0] }, t: this.u.t }; const w = ROW.x[4] - ROW.x[0] + 24, hh = 24; // a glow round every square that is covered
    this.cover = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.ShaderMaterial({ uniforms: this.cu, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float k[5],t; varying vec2 p; void main(){ float s=0.; for(int i=0;i<5;i++){ vec2 q=abs(p-vec2((float(i)-2.)*${(ROW.x[1] - ROW.x[0]).toFixed(2)},0.))-${(ROW.mod * 4 - 1.5).toFixed(2)}; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-1.5; s+=k[i]*(exp(-abs(d)*1.6)*.95+exp(-abs(d)*.42)*.34); } s*=.78+.22*sin(t*4.2); gl_FragColor=vec4(vec3(1.,.76,.40)*s,1.); }` })); this.cover.position.set(0, ROW.y, 0.4); this.cover.renderOrder = 11; this.cover.frustumCulled = false; this.cover.visible = false; this.root.add(this.cover); this.root.visible = false; this.pose();
  }
  pose() { // where the sheet leaves the card, in the card's own axes. at: how the card is turned, side: 1 = to your right
    const up = Math.abs(this.at) !== 90; this.up = up; this.hold.rotation.z = this.at * D; this.sheet.rotation.z = up ? Math.PI / 2 : this.side < 0 ? Math.PI : 0; this.sheet.position.set(up ? 0 : this.side * CARD_H / 2, up ? CARD_H / 2 : 0, 0.2); this.u.up.value = up ? 1 : this.side < 0 ? 2 : 0;
  }
  covered(k, dt) { let any = 0; const v = this.cu.k.value; for (let i = 0; i < 5; i++) { v[i] += (k[i] - v[i]) * (1 - Math.exp(-dt * (k[i] > v[i] ? 5 : 9))); any = Math.max(any, v[i]); } this.cover.visible = any > 0.02; }
  hand(h, view, box, res) { const u = this.u; if (!h) { u.hp.value = 0; return; } u.hp.value = h.power; u.lum.value = h.light; u.view.value.set(...view); u.hb.value.set(...box); u.res.value.set(...res); this.hm.image.data.set(h.out); this.hm.needsUpdate = true; if (h.fresh) { h.fresh = false; this.tab.image.data.set(h.tab); this.tab.needsUpdate = true; } }
  setPage(dir) { this.u.so.value = dir < 0 ? this.slid : 0; this.slid = this.u.sl.value = 0; this.cur ^= 1; this.page[this.cur].sig = -1; this.dir = dir; this.move = 0; }
  nudge() { this.shake = 0; } // it felt the flick, but there is nothing here to open
  ping(yes) { if (yes && !(this.sp > 0.3)) this.pv = 30; this.u.ping.value = 0; this.u.pc.value = yes ? 1 : 0; }
  turn(at, side) { this.next = [at, side]; }
  tick(dt, seen, sure, gl) {
    const u = this.u, ui = this.ui, f = (k) => 1 - Math.exp(-dt * k); this.time += dt; u.t.value = this.time % 1000; u.ping.value = Math.min(9, u.ping.value + dt / 0.45);
    // turned: the sheet slides back in, then shoots out the new way
    if (this.next && (!this.open || (this.next[0] === this.at && this.next[1] === this.side))) { [this.at, this.side] = this.next; this.next = null; this.pose(); ui.turn(this.up); this.page[this.cur].sig = -1; this.sel = null; }
    const want = seen && !this.next; this.open = clamp(this.open + (want ? dt / 0.62 : -dt / (this.next ? 0.2 : 0.34))); this.root.visible = this.open > 0; if (!this.open) return;
    const pg = this.page[this.cur]; if (pg.sig !== ui.version) { pg.sig = ui.version; draw(pg.x, ui); pg.t.needsUpdate = true; }
    this.move = Math.min(1, this.move + dt / 0.34); this.dim = (this.dim ?? 1) + ((sure > 0.02 ? 1 : 0.55) - (this.dim ?? 1)) * f(6);
    u.a.value = this.page[this.cur ^ 1].t; u.b.value = pg.t; u.mv.value = soft(this.move); u.dir.value = this.dir; u.size.value.set(ui.W, ui.H); if (ui.from) u.from.value.set(ui.from.x + ui.from.w / 2, ui.from.y + ui.from.h / 2);
    u.o.value = ease(this.open); u.al.value = Math.min(1, this.open * 9) * this.dim; u.veil.value += (this.veil - u.veil.value) * f(3);
    const t = ui.item(), k = f(20); if (t) { const n = [t.x + t.w / 2, t.y + t.h / 2, t.w / 2, t.h / 2]; if (!this.sel || this.move < 0.05) this.sel = n; else for (let i = 0; i < 4; i++) this.sel[i] += (n[i] - this.sel[i]) * k; u.hl.value.set(...this.sel); } u.ha.value += ((t && this.move > 0.3 ? 1 : 0) - u.ha.value) * f(16);
    this.pt[0] += (ui.px - this.pt[0]) * f(45); this.pt[1] += (ui.py - this.pt[1]) * f(45); u.pt.value.set(...this.pt); u.pa.value += ((this.finger ? 1 : 0.88) - u.pa.value) * f(10);
    u.dw.value = this.dwell || 0; // a flick shows while it is still happening: down presses what is lit, up lifts the page. Both spring back if you change your mind
    const P = this.press || 0, h = Math.min(dt, 0.034) / 2, stop = this.ui.trail.length ? 1 : 0.35; for (let i = 0; i < 2; i++) { this.pv += ((Math.max(0, P) - this.sp) * 900 - this.pv * 36) * h; this.sp += this.pv * h; } this.sp = clamp(this.sp, -0.4, 1.3); u.pr.value = Math.abs(this.sp) < 0.002 ? 0 : this.sp;
    this.slid += (Math.max(0, -P) * stop - this.slid) * f(24); u.sl.value = this.slid; this.shake += dt; u.nu.value = this.shake < 0.5 ? Math.sin(this.shake * 44) * Math.exp(-this.shake * 9) * 2 : 0;
    const W = ui.P.window; u.wa.value += ((W ? 1 : 0) - u.wa.value) * f(9);
    if (W && this.office) { // his office, seen through the sheet as through a window
      const [x, y, w, h] = W(ui), tw = ui.wide ? 1024 : 832, th = Math.round(tw * h / w); u.wr.value.set(x, y, w, h); if (this.win.width !== tw || this.win.height !== th) this.win.setSize(tw, th);
      const e = this.root.matrix.elements; if (this.slow > 1 && (this.odd ^= 1) && !(ui.version !== this.wv)) return; this.wv = ui.version; this.office.tick(this.slow > 1 ? dt * 2 : dt, w / h, clamp(e[2] * 2, -1, 1), clamp(e[6] * 2, -1, 1)); const was = gl.getRenderTarget(); gl.setRenderTarget(this.win); gl.setClearColor(0, 0); gl.clear(); gl.render(this.office.scene, this.office.camera); gl.setRenderTarget(was);
    }
  }
}
export { UI, GAP };
