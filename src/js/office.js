// A small voxel copy of the MyCraft Office hall, for the AR card's screen.
// Everything is boxes: the hall is one merged mesh, each agent is a few merged limbs.
import * as THREE from 'three';

const { sin, cos, abs, min, max, PI, random, atan2, hypot, floor, exp } = Math;
const wrap = (a) => atan2(sin(a), cos(a)), rnd = (a, b) => a + random() * (b - a);
const loop = (n, f) => { for (let i = 0; i < n; i++) f(i); };

// Palette: one character per colour (three hex digits each, in the order of KEYS).
const KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnoprstuvwxyz013456789!%&';
const HEX = 'e72b52ec7eee752431db3bcc89afc2da0b33d4336c5c7395232edac5385346336b236974753f48f7afff223fd485d539ec7221532b375ccf9c6cfeed532fbd234667888baab33f82457edc321db8c97b86ec9c86eca954adf922da3722264';
const TONE = {}; loop(63, (i) => { TONE[KEYS[i]] = new THREE.Color('#' + HEX.slice(i * 3, i * 3 + 3)); });

// Box data is packed, one character per value. A box is: colour, w, h, d, x, y, z (gear has a body part in front).
// Each value is a place in one of these lists of sizes and positions; the lists themselves hold the steps from one
// value to the next. A ~ before a box adds its tilts round x and y, a ^ also puts its mirror
// image on the other side, a * makes it glow, and a colour from ()[]{}:; is filled in by the caller.
const book = (s, v, k) => [...s].map((c) => (v += (c.charCodeAt() - 40) * k));
const HALL = [book('())))))))))))))))))))))))))**)**))+,)*)*+*-+*+*--+*-(---(-*+----.,-----272741124lP<7?0r', 0, 0.02), book('(k::;7209:1222784203-,-.,-----40-----+*/+*+,)--,++++(,*+(,+0.,2.,,--.-.1310O5C5315=ddab', -4.3, 0.01), book('(4Z2)-,)+)))).*))***0,,,--0**0-+**+),-)***)+,+/,.--*(022(2.,7-21=312-1-/,5.1201/39<2042', -.86, 0.01)], SKIN = [book('+)))))))))))))))))****))))**))**))))))))))*********,(.,*())))*****,*,,.2,.', 0, 0.1), book('(.2---,---//.**++********0***,*))))))))))*))*****)*)()))()****,*)+**,*,*,,,,-+--,,/-41/', -12, 0.1)], ROLES = '()[]{}:;';
const unpack = (s, parts, [sizes, places, rises = places], put) => {
  for (let i = 0, n = 0; i < s.length; n++) {
    const num = (b) => b[s.charCodeAt(i++) - 40], v = [0, 0, 1]; let part = '', twin = 0;
    if (s[i] === '~') { i++; v[0] = num(places); v[1] = num(places); }
    if (s[i] === '^') twin = i++;
    if (parts) part = s[i++];
    if (s[i] === '*') { i++; v[2] = 1.9; }
    const k = s[i++], w = num(sizes), h = num(sizes), d = num(sizes), x = part > 'Z' ? 0 : num(places), y = num(rises), z = num(places);
    put(part, k, w, h, d, x, y, z, ...v, n); if (twin) put(part, k, w, h, d, -x, y, z, ...v, n);
  }
};

const M4 = new THREE.Matrix4(), EU = new THREE.Euler(), MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
// Collects boxes into one geometry. low: y is the bottom of the box, bottoms are left out, and things get a little
// darker near the floor. at() moves the origin; side: turned to the left wall.
function mesher(low) {
  const P = [], C = [], I = []; let ox = 0, oz = 0, side = 0;
  const add = (k, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, f = 1) => {
    if (side) [w, d, x, z] = [d, w, z, -x];
    const g = new THREE.BoxGeometry(w, h, d), c = TONE[k];
    g.applyMatrix4(M4.makeRotationFromEuler(EU.set(rx, ry, 0)).setPosition(x + ox, low ? y + h / 2 : y, z + oz));
    const p = g.attributes.position.array;
    loop(6, (s) => {
      if (low && (s === 3 || (!h && s !== 2))) return;
      const o = P.length / 3; I.push(o, o + 2, o + 1, o + 2, o + 3, o + 1);
      for (let i = s * 12; i < s * 12 + 12; i += 3) { const q = f * (low && h && f === 1 ? 0.76 + 0.24 * min(1, p[i + 1] / 0.9) : 1); P.push(p[i], p[i + 1], p[i + 2]); C.push(c.r * q, c.g * q, c.b * q); }
    });
  };
  return {
    add,
    at(x, z, s) { ox = x; oz = z; side = s; },
    // each box is a hair bigger than the one before, so faces in the same plane never flicker
    all(s, x = 0, y = 0, z = 0, roles = '', u = 1) { unpack(s, 0, HALL, (_, k, w, h, d, X, Y, Z, rx, ry, f, n) => { const r = ROLES.indexOf(k); n *= 0.002; add(r < 0 ? k : roles[r], w * u + n, h && h * u + n, d * u + n, X * u + x, Y * u + y + (h ? 0 : n), Z * u + z, rx, ry, f); }); return this; },
    mesh() {
      const g = new THREE.BufferGeometry(), F = (n, a) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
      F('position', P); F('color', C); g.setIndex(I); g.computeVertexNormals();
      return new THREE.Mesh(g, MAT);
    },
  };
}

const model = (s) => mesher().all(s).mesh();

/* ---- the agents ----
   look: skin, hair, eye, brow, sleeves, body, trousers, boots. Then their gear, in skin pixels (a figure is 32 tall).
   Body parts: h head, b body, a both arms, r right arm, l both legs, e eyelids; these sit in the middle and leave out x.
   In capitals x is given, M is the head on both sides and N the body on both sides. */
const U = 0.07, AISLE = -0.8;
const WHO = [
  ['Claude', 'Chief of Staff', '#e8742a', 0, -4.4, '0DNDAAAo',
    'hAf_[iChAf3;tchCh/huF~?JhAX?VyB~6JhAG?G|?~1JhB;<;~8bAd7OlGhDYF3NhhDQF2>hhDA?03ghDU/1ZibCa4L:JbAdRQ/JbCe.R*JaBK5K.JrE0q0(^rE0q0S^r*C===v^rFC.Cq^',
    'Reading the task board|Planning the week'],
  ['Mike', 'Mingalar News', '#f5c518', -4.6, 4.4, '1hUhHIII',
    'hHe?erJhHeW/e6MH/V^ifGhIf/1oi~3JhIg5<vc~bJhJ4EOzD~rJhK2;=y9AHR;RNQJAJS,SNBJaIM<M,JbJXp+?ZbJXp+?@bL==(U_bJ11(Uabob3Q6JbG75*6abHZ^-N=bJU[.O<bL1X/L<lHMKM/JBM?F?pxJBM>=>p|NBG033p|ZBc@,,p}RBND?;pwG~nJBN9,Ips=',
    'Editing the morning news|Checking the news bot'],
  ['Reina', 'Real Estate', '#2f9e5b', 8.6, -5, '0hhhPPPo',
    'hQb:btJhQn-nxJHGO)+ayJHG-E-mtPHC212moPME>**XjhME>**X]hME*<*QehME*<*cehMh/O?gfVhh??9k5hh:]9N4bRe7QlJNR7l*ZH[NG8.+Z4[aPRIR1JaRS.S-JbPdRQ/JbRe.R*J',
    'Reading the RE Ops sheet|Checking plot documents'],
  ['Gustav', 'Mingalar Guide', '#d2553a', 4.4, 4.4, '5hhhSSoz',
    'hEo.otJhT^?^xJhSa/avJ~4JHC,F3fzBhh^9FR[hhW/1^gbGc9NlJBG8I,@b^BR9l(MEYBG::*UP]Bb11*UP_bo_3K7JbSeMQ0JbGf-R+JbYZ[<F;bUg<<h9',
    'Checking restaurants on the map|Adding a new noodle shop'],
  ['Sally', 'Mingalar Shop', '#ff6fae', 10.8, 4.4, '4izi4bab',
    'hib91qgMi2W?hd[hicX5U7hiBABw=~=Jhi=X<p3~AJhi:B9[2hZF2Fu<hc]./ubMl=20XudHc3==4gNHc++I5_[H*Z1117[jMG+64kQSMa1-(aXfbZcWNaJNp4W)Za]bb?O*^[aZPBPFJaGJ.J/JbafBR1Jbbh-T-Jbcc/O4JlbKOK-KlZM5Q)M',
    'Packing orders for the shop|Reading the sales tracker'],
  ['Ian', 'Investments', '#2f6fd6', 17.2, 4.4, '3chcVVrz',
    'hGd1dtJhWm8mwMhVd1dzL~3JHL/S4k{A~,JHC-=0k};HG99*dwnhcO0-YgbYk<VlJbXl1YpJNX9i,cH[bn?U)[YNG-?)T^[bG::*L]bWd3O6JbVeFQ0JbGf-R,JaXN6N.J',
    'Reviewing the watchlist|Updating a valuation model'],
  ['Freya', 'Treasury', '#8a4fd8', 15.6, -5, '6gNXeeef',
    'hge1buHhgdd7S6bg_]0V:Mg4j<iHVhGc.dqJhG46,sih*k//+sjMa/-(aXfb6B3(lXbGd2M@JbG87*@]Nf1Z)aWYbnO,)gYb*e14*bZbeiOT/KbGj.V*KafQ=QLJaGR,RCJaGI.I.J~SJbf_o,B=',
    'Balancing the books|Counting petty cash'],
  [, , , -9.6, -5] /* James, the viewer: just his desk */,
];

function figure(w, shadow) {
  const part = {}; for (const k of 'hbrslte') part[k] = mesher();
  unpack('h(]]]fJh)^7^rIh)^O3i9M)-<UfmDMb:4(XefM[14)VegM];+*Xjfh(51-_gh7:+(Ufb}]nFJJa{FiF8Ja(E;E+Jl:F]F8Jl;HEO+Ne(Z7*eg' + w[6], 1, SKIN, (k, c, w1, h, d, x, y, z, r, _, f, n) => {
    const R = ROLES.indexOf(c), put = (p, X) => part[p].add(R < 0 ? c : w[5][R], w1 * U + n * 4e-4, h * U + n * 4e-4, d * U + n * 4e-4, X * U, (p === 'b' ? y + 6 : y) * U, z * U, r / 10, 0, f), P = { M: 'hh', N: 'bb', a: 'sr', A: 'sr', l: 'lt' }[k];
    if (P) { put(P[0], x); put(P[1], -x); } else put(k.toLowerCase(), x);
  });
  // G root > b hips (with the body) > h head > e eyelids; hips > r s arms (s holds the mug M); root > l t legs, shadow S.
  // T: speech dots, shown while talking
  const f = { G: new THREE.Group(), S: shadow, M: model('b443V(Wo1*1V)W'), T: model('*b...V0V^*b...O0V') }, put = (k, x, y) => f[k].position.set(x * U, y * U, 0);
  for (const k in part) f[k] = part[k].mesh();
  f.G.add(f.b, f.l, f.t, f.T, shadow); f.b.add(f.h, f.r, f.s); f.h.add(f.e); f.s.add(f.M);
  put('b', 0, 12); put('h', 0, 12); put('l', 2, 12); put('t', -2, 12); put('r', -6, 11); put('s', 6, 11);
  return f;
}

/* ---- the hall ---- */
const X0 = -14.4, X1 = 20.6, Z0 = -8.3, BED = [-12.7, 1.5];
// tall things the camera should not look through: x0 x1 y0 y1 z0 z1 (each station adds its roof and shelves)
const BLOCK = [[X0 - 9, X1, 0, 9, Z0 - 9, Z0], [X0 - 9, X0, 0, 9, Z0, 8], [-4, 4, 0, 4.5, -8, -7.5], [18, 21, 0, 3, Z0, -6.4], [X0, X0 + 1.2, 0, 4, -2.6, 7]];

function buildHall() {
  const H = mesher(1), { add, all, at } = H;
  // the big pieces, at a quarter of their size: slab, walls (oak panels, plaster, beams), low walls in front, carpets
  all('z}.qj+Ss})qj/Sy}O.h04y.Op)0SF|8)j04F)8p)0SE|)*j=4E*)p)=Sz},2iP4z2,p)PSE,1p~0Sz-)p~:SEl.,50tzl)-56tEt.,z0tzt)-z6t', 0, 0, 0, '', 4);
  // stone tiles with a terracotta border, carpets with gold diamonds, the mat and the gate posts
  loop(560, (k) => { const i = k % 35, j = floor(k / 35); add(j === 14 || i === 33 ? '7' : 't', 0.95, 0, 0.93, X0 + 0.5 + i, 0, Z0 + 0.49 + j * 0.981, 0, 0, 0.8 + random() * 0.2); });
  loop(6, (k) => add('F!9'[k >> 1], k % 2 ? 2.4 - k * 0.09 : 30 - k * 0.09, 0, k % 2 ? 6 : 2.7 - k * 0.09, k % 2 ? 0 : 2.6, 0.008 + k * 0.003, k % 2 ? 3.6 - k * 0.12 : AISLE));
  loop(24, (k) => add('!', 0.2, 0, 0.2, k < 20 ? k * 1.4 - 11.4 : 0, 0.03, k < 20 ? AISLE : (k - 19) * 1.4, 0, 0.785));
  all('!f*QV0DEc+JV0D^tDOD70V^*C7777PV', 0, 0, 7.55);
  // stained glass in the back and left walls, pot plants
  for (const [x, z, s] of [[-6.6, Z0], [6, Z0], [12.1, Z0], [X0, 4.6, 1], [X0, -5.4, 1]]) {
    at(x, z, s); all('zcZ2VdX');
    loop(24, (k) => { const i = k % 6; add('8J8LaO8mek'[floor(random() * 10)], 0.32, 0.36, 0.06, i * 0.35 - 0.875, 2.13 + floor(k / 6) * 0.39, 0.15, 0, 0, 1.4); });
  }
  for (const [x, z] of [[5.6, -7.6], [-6.4, -7.6], [19.9, 1.2], [-1.9, 6.6]]) { at(x, z); all('SA>AV0Vz,D,V?V'); loop(7, (i) => add(i % 2 ? 'P' : '&', 0.55, 0.12, 0.26, sin(i * 0.9) * 0.3, 0.7 + i * 0.09, cos(i * 0.9) * 0.3, 0.3, i * 0.9 - 1.57)); }

  // a station: rug, desk, chair, roof posts, side screen; then what makes it theirs.
  // roles: body, inset, top, trim, rug, chair, posts
  const desk = (i, roles, extra, plain) => {
    const x = WHO[i][3], z = WHO[i][4]; at(x, z);
    add(roles[4], 4.6, 0, 3.8, 0, 0.016, -0.8, 0, 0, 0.75);
    loop(10, (k) => { all('~VjR3(3V3q~VjR3(3V3-', k * 0.51 - 2.3); if (k < 8) all('~Vj^R3(3x3V', 0, 0, k * 0.52 - 2.62); });
    all('Fw(sV1E(jKLV0V^)LANB;V]k-PVIV[l+QVLV{CCOV;Vb55PV>VGD0NBEV}L/JV>;zG:DV0;}LJ.VA6^:2i280-', 0, 0, 0, roles);
    if (!plain) all('zA-Aw0]z-J-w0]~VNcKV,wE]~VN(IS+wG^~VN{I4,wa^~VNO-.,u^[~VNG-.,uZ[~VNH<,,x^_~VNH7,,x[_', 0, 0, 0, 'bxxx' + roles[4]);
    all(extra); BLOCK.push([x - 1.9, x + 1.9, 2.7, 4.3, z - 3.4, z - 1.25], [x - 1.5, x + 1.5, 0, 1.9, z - 3.1, z - 2.4]);
  };
  const LAMP = 'c4*4qM]H*A*qO]*C723p[[';
  const screen = (x, logo, lamp) => { all('cL@+VSPz-0-VMP(00,VWQmJ<)VTOcD*2VNK', x, 0, 0, logo); if (lamp) all(LAMP); };
  const awning = (a, b) => loop(9, (k) => all('(>0_Vl2(>7+Vi<', k * 0.44 - 1.76, 0, 0, k % 2 ? a : b));
  const books = () => { all('Fh]<V0.'); loop(39, (k) => add('fLNRUGT'[floor(random() * 7)], 0.16, 0.38 + random() * 0.12, 0.3, (k % 13) * 0.19 - 1.15, 0.08 + floor(k / 13) * 0.6, -2.69)); };

  // Mike: newsroom, yellow shingle roof, record cabinet, speakers and a guitar
  desk(1, 'oTJGKJF', 'nA2CANVb020KN_Jp3_Vl2Kp3WVo2Jp3LVr2Fq2:Vt2z+O+9r2JG7*>y2F^JDV0/cD-?NK/^cAT>;0/~TVS>C.v51~TVS97.vD1~TVz,J+vL0'); screen(0.65, 'J', 1); loop(13, (k) => add('LNJcOeR'[k % 7], 0.06, 0.5, 0.06, k * 0.14 - 0.84, 0.14, -2.45));
  // Reina: green tent, book wall, her map of plots and a model house, a pin board
  desk(2, '&PPGPPF', 'bT*JGNVn?9?hNUSC-ChXUS:-:hZUPp5_Vl2Rk5ZVp2Pa5RVs2RT5GVv2z,J,Vx2RD5*bz2TFE+Vm<QBA,Vn=n51,Vo=n:-,Vq=z,X,t0Tz,X,z0]~VMXRL,wHY~VMb75+uXX~VMJ75+yY^~VMO75+vMZ~VMa43+yP_', 1); books(); all(LAMP);
  loop(12, (k) => { add('OGLPNO'[k % 6], 0.24, 0.02, 0.17, (k % 4) * 0.31 - 1.1, 0.99, floor(k / 4) * 0.24 - 0.24); if (k < 9) add('PRG'[k % 3], 0.26, 0.24, 0.04, k * 0.4 - 1.6, 2.5 - sin(k * 0.393) * 0.12, -1.2); });
  // Gustav: red and white awning with the open guide book, lanterns, the restaurant map, a signpost
  desk(3, '%SSGSSF', 'H4<4>NUL5*5>SUb7-7FN]Tg],VC.meZ-VE/OLJ-P]/OAG-VJ/O<<-c^/J//.Nc/L//.Y^/z.e.w03G111wh3~VaCL3*yf4~VKCL3*uc4~hV^%[,WDs2~hV^nX-TDt2~hVmA+OCu3~hVIQ+-kx0~hVIQ+-kv1'); screen(0.65, 'S', 1); awning('b', 'S');
  loop(4, (k) => all('*S===VbVG5,5VgVG5,5VaVz*7*VgV', k - 1.5, 0.2, -1.1));
  // Sally: a small pop stage with a truss, a pink backdrop, the product shelf, parcels
  desk(4, 'jpbCaZF', 'HL*DRNSHLC*RO]*a00,RV]mJ?)RQ[c*<*lNP*bA++l_P*bA++lWP*b+A+gWP*b+A+oWPpV]+E0-pV*GE00b><>E00X755E?0bV]<i0.jp2_Vl2^H.X.9n1Hk..V}1~V]XGAC50o~V]a.BC50o~VPXA<>5Ao');
  loop(28, (k) => {
    const j = floor(k / 7); add('pbCH'[(k + j) % 4], 0.5, 0.04, 0.46, (k % 7) * 0.54 - 1.62, 3.06, j * 0.5 - 3.06); add('aHJe'[k % 4], 0.08, 0.2 + random() * 0.2, 0.04, k * 0.133 - 1.8, 2.5, -1.26);
    if (k < 14) all('*(...V0V', k * 0.28 - 1.82, 2.98, -1.22, k % 2 ? 'C' : 'a'); if (k < 9) all('X992V0VZ,:3V0V', 0.32 + (k % 3) * 0.43, 0.14 + floor(k / 3) * 0.6, -2.62);
  });
  // Ian: a small stock exchange, marble posts, the ticker round the roof, a gold bull, a chart board
  desk(5, 'WVVGVVn', 'G7//<Q]G-.-?U]np2_Vl2Gq,bVo2cq=aVp2Gq,bVu2nn0[Vu2nd0[Vw2GG77Vz4G554c|4n+1+d~3n+1+d~5zaW+PE.b_V-PF.IDVAr0/'); screen(-0.8, 'O'); screen(0.8, 'm'); loop(6, (k) => add('V', 0.34, 0.09, 0.06, k * 0.33 - 1.05, 1.05 + k * 0.13 + (k % 2) * 0.12, -2.78));
  // Freya: a gold crowned canopy, ledgers, scales and coins; the vault and gold bars stand in the corner
  desk(6, 'feeGeeF', 'G7*2@NVG*>*@NVGA**@ZVG1*1;VVd.2.IN]d...LNanA*:nNYep4_Vl2fk2WVp2Gq-aVk2GT7OVr2%O7GVu2^f9G48e:^G;-68g:'); screen(0.65, 'e'); books();
  loop(9, (k) => { add('f', 0.22, 0.34, 0.05, k * 0.44 - 1.76, k % 2 ? 2.6 : 2.46, -1.24); if (k < 7) all('G3<-Vm<*(...Vp=', k * 0.583 - 1.75, k % 2 ? 0 : 0.2, 0, 'LkmO'[k >> 1]); if (k < 5) add(k % 2 ? 'd' : 'G', 0.34, 0.16, 0.8, 2.9 + (k < 3 ? k : k - 2.5) * 0.4, k < 3 ? 0 : 0.17, -0.6); });
  at(19.4, -7.5); all('xchXV0V^r4hY@0VGd,ZVjVrd2ZVkVc[[+V@jGW]0V?kG]W0VCkITZ2VAkIZT2VEkGL--VXnG-L-VLn');
  // James: white desk, blue tapestry, a striped coffee house awning with a big cup, the Yangon map
  desk(7, 'nVbGVVF', 'HJ*AVNRHJA*VOZb020hNPVga,V?-^bA^+CA.GLL+VV.bJDJVp2oF)FVw2z,^,t0Yz,^,z0c~VMEWR,wH]~VMRUP-wK^~VMmG.-xPa', 1); awning('R', 'o');
  // Claude: the dais with the task board, and the command table
  at(0, -4.4); all('s~6ZV0,G~*,V<2^T:r:(0*^*C777(|*F{o2VE*G{/5V{*nzm+VJ+AzA-Vv+Fy(pV1TAx(kV2TEv/^VJVFw+aVGV^F2J210E^F2J210jVw)>VOVN]*RPPY8A*<GQY8<*AaQV^n/4/2OG^*C.0.2VG*8::::RIG4*4qOe8.5.qQeG4*4qXeAO4*VBo');
  loop(8, (k) => { all('bcF+V0V(-F,?0VIW--T?VHO,-L:V', (k % 3) * 2.65 - 2.65, 2.75 - floor(k / 3) * 0.85, -3.23, 'ALPNAJLe'[k]); if (k < 3) all('TJ.GV?sFD<AV0sTJG-VAu', k * 1.6 - 1.6); });
  // the fireplace at the end of the carpet, the cat's basket, the snack bar
  at(X0, AISLE); all('tQfle0VuV2ofiVtLXdckVuX/nh0Vc-W[n8Vs7Z7o5As7Z7o5ns77co_VF72Tp9V*L<-Rp8Vb-OOlpVG+RRknVn070jk:*C./.jp:n070jkr*C./.jpr'); at(...BED); all('FR.OV0V^T/7OH0VTR7/V0dTR7/V0JLL.GV5V'); at(-10.7, 4.5); all('Tu(vV1YAs(tV2YXq(rV2YFpNGH03np,JHM3HJC@=R3vH-*=Z5b.-.:^3b.-.?^3A242KR4b242TR4N242]R4TD/>lR4J111iU4L111mU4EO,VVQcT1O1V0cFG+GV0cG:-:VTcL.-.VVcJ.1.cT]vL_T,0GcM2U,eGr*VL0AFbG[J,0sbAOA,0h*m;C;,Ph');
  loop(20, (k) => all('*(+0/00V', 0, 0.6 + floor(k / 4) * 0.26, (k % 4) * 0.23 - 1.05, 'JLOmaeA'[k % 7]));
  return H.mesh();
}

/* ---- places and routes ----
   A place is a list of points from the aisle to the spot, the first one in its own column. Walkers go up their column, along the aisle on the
   right-hand lane, and down the other column, so nobody has to cross a desk. */
const SNACK0 = [[-8.6, 4.9], [-9.5, 4.9]], SNACK1 = [[-8.4, 6.6], [-11.9, 6.6], [-11.9, 5.1]], REPORT = [[-3.75, -4.6]];

export function createOffice() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.5, 160), sun = new THREE.DirectionalLight('#fed', 2.1);
  sun.position.set(7, 12, 10); scene.add(new THREE.HemisphereLight('#fff', '#aab', 2), sun, buildHall());

  // Fields: m mode (d desk, w walk, v visit, r report, s snack), to the mode on arrival, o place, H home, D where a visitor
  // stands, p path, t timer, b buddy I went to see, g guest who came to me; x z r where and which way, w the way to face,
  // v speed, h stride, l gait 0..1, d sitting 0..1, s speaking 0..1, k time stuck, e next blink, L R arms, J j jobs.
  const disc = new THREE.CircleGeometry(0.8, 20).rotateX(-PI / 2), dark = new Float32Array(88), glass = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true });
  dark[3] = 0.5; disc.setAttribute('color', new THREE.BufferAttribute(dark, 4)); // a soft round shadow: dark in the middle, clear at the rim
  const team = WHO.slice(0, 7).map((w, i) => {
    const X = w[3], Z = w[4] - 1.25, f = figure(w, new THREE.Mesh(disc, glass));
    const a = { i, name: w[0], X, Z, f, J: w[7].split('|'), j: 0, x: X, z: i ? Z : -6, r: 0, w: 0, v: 0, h: 0, l: 0, d: min(i, 1), m: 'd', p: [], t: rnd(0, 30), k: 0, e: i, s: 0, L: 0, R: 0,
      H: i ? [[X - 2.35, Z], [X - 1, Z]] : [[-3.7, -6], [0, -6]], D: [[X - 2.35, Z - 0.3], [X - 1.95, Z]] };
    a.o = a.H; scene.add(f.G); return a;
  });
  const code = (a) => a.name.toLowerCase(), find = (id) => team.find((a) => code(a) === id);

  // things that move: flames, the mirror ball, and Mochi the cat
  const fire = mesher(1), ball = mesher();
  loop(5, (k) => fire.add('LwJwA'[k], 0.12, 0.5 + (k % 4) * 0.2, 0.26, (k % 2) * 0.1, 0, k * 0.24 - 0.48, 0, 0, 1.9));
  loop(42, (k) => { const y = (floor(k / 7) - 2.5) / 3, r = cos(y * 1.2) * 0.36, q = k * 0.957; ball.add('ZdkeObl'[(k * 5) % 7], 0.2, 0.16, 0.2, sin(q) * r, y * 0.42, cos(q) * r, 0, q, k % 3 ? 1 : 1.9); });
  const flames = fire.mesh(), mirror = ball.mesh(), cat = new THREE.Group();
  flames.position.set(X0 + 1.25, 0.3, AISLE); mirror.position.set(10.8, 3.75, 2);
  const torso = model('w96FV0Vn5+AV,VB:*,V7PB:*,V7VB:*,V7]'), face = model('w;88V0Vn2.+V-[a+**V.]O,,*T4[O,,*Y4[c*,*T4[c*,*Y4[w./,S;Vw./,Z;VB:*2V9V'), tail = model('w,,7V0RB,,2V2L');
  const paws = [model('^w-4-S*_'), model('^w-4-S*O')];
  const mochi = { i: 99, x: BED[0], z: BED[1], r: 0.9, v: 0, h: 0, k: 0, p: [], t: rnd(6, 25), n: 1, c: 1, d: 0 };
  const under = new THREE.Mesh(disc, glass); under.position.y = 0.03; under.scale.setScalar(0.5); cat.add(torso, under, ...paws); torso.add(face, tail); paws[0].position.y = paws[1].position.y = 0.36; face.position.set(0, 0.2, 0.38); tail.position.set(0, 0.06, -0.3); cat.scale.setScalar(1.35);

  // the ring under the chosen agent
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 0.98, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial());
  scene.add(cat, flames, mirror, ring);

  /* ---- what they do ---- */
  const go = (a, to, place) => {
    const from = a.o, p = a.p = from.slice(0, -1).reverse(), x0 = from[0][0] + (a.m === 's' ? 1.1 : 0), x1 = place[0][0], lane = AISLE + (x1 > x0 ? 0.7 : -0.7);
    if (abs(x1 - x0) > 0.3) p.push([x0, lane], [x1, lane]);
    p.push(...place); a.o = place; a.to = to; a.m = 'w';
  };
  const idle = (a) => a.m === 'd' && !a.g && a.t > 2, free = (p) => !team.some((a) => a.o === p);
  const host = (a) => a.g && a.g.m !== 'w' && a.g;
  // when it gets too quiet somebody gets up: about four of the seven stay at work
  let clock = 0, dt = 0; const soft = (k) => min(1, dt * k); // soft: how far to ease this frame
  const rotate = (a, err) => { a.r += min(1.2, max(-1.2, err)) * soft(6.5); };
  const direct = () => {
    let n = 0, a = null; for (const b of team) if (!idle(b)) n += b.to === 'v' && b.m === 'w' ? 2 : 1; else if (!a || b.t > a.t) a = b;
    if (n > 2 || (n > 1 && random() < 0.88) || !a || a.t < 9) return;
    const r = random(), b = team[r < 0.4 ? 0 : 1 + floor(random() * 6)], s = free(SNACK0) ? SNACK0 : SNACK1;
    if (n < 2 && b !== a && idle(b)) { a.b = b; b.g = a; go(a, b.i ? 'v' : 'r', b.i ? b.D : REPORT); } else if (free(s)) go(a, 's', s);
  };
  const arrive = (a) => {
    a.m = a.to; const b = a.b;
    if (a.m === 'd') { a.t = a.w = 0; a.j = floor(random() * 2); return; }
    a.t = rnd(10, 16); a.w = a.o === SNACK1 ? PI / 2 : -PI / 2;
    if (b) { a.w = atan2(b.x - a.x, b.z - a.z); b.w = a.w + PI; }
  };
  const leave = (a) => { if (a.b) { a.b.g = 0; a.b.t = a.b.w = 0; a.b = 0; } go(a, 'd', a.H); };

  // one step along a path. Walkers only ever move the way they face, so feet do not slide
  const walk = (a, top) => {
    const [X, Z] = a.p[0], dx = X - a.x, dz = Z - a.z, d = hypot(dx, dz), last = a.p.length < 2;
    if (d < (last ? 0.07 : 0.4)) { a.p.shift(); return last; }
    let err = wrap(atan2(dx, dz) - a.r), want = top * max(0, cos(err) * 1.2 - 0.2); if (last) want = min(want, 0.3 + d * 2.2);
    const fx = sin(a.r), fz = cos(a.r);
    for (const b of team) {
      const rx = b.x - a.x, rz = b.z - a.z, q = hypot(rx, rz); if (b === a || q > 2.1 || (b.m === 'd' && b.i)) continue;
      if (q < 1) { const s = (q - 1) * dt * 6; a.x += rx * s; a.z += rz * s; } // never through each other
      const bx = sin(b.r), bz = cos(b.r), same = fx * bx + fz * bz;
      if (!b.p.length || rx * fx + rz * fz < 0.1 || abs(rx * fz - rz * fx) > 1.15) continue;
      if (same < -0.6) err -= 0.6; // face to face: pass on the right. Otherwise slow down behind them, or let them cross
      else if ((same > 0.6 || rx * bx + rz * bz > -0.35 || b.i < a.i) && a.k < 3) want = min(want, max(0, (q - 1.5) * 2.3));
    }
    a.k = max(0, a.k + (want < 0.1 && abs(err) < 0.8 ? dt : -dt / 2));
    rotate(a, err); a.v += (want - a.v) * soft(7); const s = a.v * dt;
    a.x += sin(a.r) * s; a.z += cos(a.r) * s; a.h += s * 3.15;
  };
  const chair = (a, d) => { a.d = min(1, max(0, a.d + d * 1.7)); a.x = a.X - 1 + a.d * a.d * (3 - 2 * a.d); a.z = a.Z; };

  const think = () => {
    if ((clock -= dt) < 0) { clock = 0.8; direct(); }
    const c = mochi; let gap = 9;
    for (const a of team) {
      gap = min(gap, hypot(a.x - c.x, a.z - c.z));
      if (a.m === 'w') { if (a.d) { a.w = -PI / 2; chair(a, -dt); } else { if (walk(a, 1.9)) arrive(a); continue; } } else if (a.m === 'd') { a.t += dt; if (a.i && a.d < 1) chair(a, dt); } else if ((a.t -= dt) < 0) leave(a);
      a.v = 0; rotate(a, wrap(a.w - a.r));
    }
    // the cat naps, takes a stroll beside the carpet (darting past people), sits a while and goes back to bed
    if (c.p.length) { if (walk(c, gap < 1.4 ? 2.2 : 0.95)) { c.v = 0; c.n = c.u; c.t = c.u ? rnd(20, 45) : rnd(7, 13); } } else if ((c.t -= dt) < 0) {
      const s = [[0.2, 4], [-0.6, 5.6], [-2.4, 0.75], [7.6, 0.75]][floor(random() * 4)]; c.u = c.n ? 0 : 1; c.n = 0;
      c.p = c.u ? [[c.x, 0.75], [-11, 0.7], BED] : [[-11, 0.7], [s[0], 0.75], s];
    }
    c.c += (c.n - c.c) * soft(3); c.d += (!c.n && !c.p.length ? dt : -dt) * 3; c.d = min(1, max(0, c.d));
  };

  /* ---- drawing them ---- */
  const turn = (o, x, y, z) => o.rotation.set(x, y, z), snacker = (a) => a.m === 's';
  let now = 0, me; const mate = (b) => b !== me && snacker(b);
  const pose = (a) => {
    me = a;
    const f = a.f, t = now + a.i * 17, pal = a.m === 'w' ? 0 : snacker(a) ? team.find(mate) : a.b || host(a), work = a.m === 'd' && !pal;
    a.l += (min(1, a.v) - a.l) * soft(9); a.s += ((pal && floor(now / 2.6) % 2 === (a.i > pal.i ? 1 : 0) ? 1 : 0) - a.s) * soft(7); // pairs take turns to talk
    const g = a.l, k = a.s, s = a.d * a.d * (3 - 2 * a.d), swing = sin(a.h) * 0.62 * g, tap = work ? (sin(t * 0.7) > -0.75 ? 0.1 : 0.015) : 0, sip = snacker(a) ? max(0, sin(t * 0.9)) ** 3 * (1 - k) : 0, H = f.h.rotation;
    f.S.position.y = 0.04 + s * 0.34; f.G.position.set(a.x, (1 - cos(a.h * 2)) * 0.028 * g - s * 0.34, a.z); f.G.rotation.y = a.r;
    turn(f.l, -swing - s * 1.42, s * 0.12, 0); turn(f.t, swing - s * 1.42, -s * 0.12, 0); turn(f.b, g * 0.05 + s * 0.06, sin(a.h) * 0.07 * g, 0); f.b.scale.y = 1 + sin(t * 1.9) * 0.008;
    // arms swing, type, talk with the hands or lift a cup; Claude's right hand keeps the staff
    a.L += ((work ? sin(t * 13) * tap - (a.i ? 1.2 : 0.95) : snacker(a) ? -0.95 - sip * 0.75 : -k * (0.75 + sin(t * 5) * 0.35)) - a.L) * soft(14);
    a.R += ((a.i ? (work ? sin(t * 13 + 2) * tap - 1.2 : -k * (0.45 + sin(t * 4.1) * 0.3)) : -0.32) - a.R) * soft(14);
    const q = work && a.i ? 0.11 : -0.05; turn(f.s, a.L + swing, 0, -q); turn(f.r, a.R - swing * (a.i ? 1 : 0.35), 0, q);
    H.x += ((work ? 0.1 + sin(t * 0.5) * 0.06 : k * sin(t * 6) * 0.07 - sip * 0.2) - H.x) * soft(6); H.y += ((work ? sin(t * 0.43) ** 3 * 0.35 : sin(t * 0.8) * 0.1) - H.y) * soft(5);
    if ((a.e -= dt) < 0) a.e = rnd(2, 5); f.e.visible = a.e < 0.13; f.M.visible = snacker(a);
    const D = f.T; D.visible = k > 0.05; D.scale.setScalar(k); D.position.y = (a.i ? 2.65 : 3) + sin(now * 8) * 0.04; turn(D, 0, cam[3] - a.r, sin(now * 6) * 0.16);
  };
  const poseCat = () => {
    const c = mochi, u = c.c, s = c.d, g = sin(c.h * 2.6) * min(1, c.v) * 0.5;
    cat.position.set(c.x, 0, c.z); cat.rotation.y = c.r; paws[0].rotation.x = g; paws[1].rotation.x = -g; paws[0].visible = paws[1].visible = u < 0.5;
    torso.position.y = 0.36 - u * 0.1 + s * 0.05; torso.rotation.x = -s * 0.55; turn(face, s * 0.5 + u * 0.25, u * 0.5 + sin(now * 0.6) * 0.3 * s, 0);
    turn(tail, 0.6 - u * 0.6, sin(now * 1.7) * 0.4 * (1 - u) + u * 2.2, 0);
  };

  /* ---- the camera: look x y z, turn, tilt, distance; each one a critically damped spring ---- */
  const cam = [3.1, 0, 0, 0.2, 0.7, 0], vel = [0, 0, 0, 0, 0, 0], tilt = [0, 0];
  let who = null, near = false, wide = 0, aim = 0, look = 0, lift = 0;
  const damp = (i, to, T) => { const w = 2 / T, e = exp(-w * dt), d = cam[i] - to, q = (vel[i] + w * d) * dt; vel[i] = (vel[i] - w * q) * e; cam[i] = to + (d + q) * e; };
  // how good is this turn: front three-quarter (from the side without the monitor) is best, less swinging round is better, nothing tall in between
  const at = [0, 1.5, 0], to = [0, 0, 0];
  const cost = (q, el, D) => {
    let bad = 0; at[0] = who.x; at[2] = who.z; to[0] = sin(q) * cos(el) * D; to[1] = sin(el) * D; to[2] = cos(q) * cos(el) * D;
    for (const b of BLOCK) {
      let lo = 0.06, hi = 1; for (let k = 0; k < 3; k++) { const d = to[k] || 1e-6, p = (b[k * 2] - 0.3 - at[k]) / d, r = (b[k * 2 + 1] + 0.3 - at[k]) / d; lo = max(lo, min(p, r)); hi = min(hi, max(p, r)); }
      if (lo < hi) bad = 4;
    }
    return bad + abs(wrap(q - who.r + 0.5)) + abs(wrap(q - cam[3])) * 0.25;
  };
  const film = () => {
    let T = 0.75, x = 2.8, y = 0.4, z = -0.7, el = 0.7, D = max(20.4 / wide, 12.8) / 0.249, az = 0.2 + sin(now * 0.13) * 0.05;
    if (who) {
      T = 0.5; D = (near ? 5.2 : 8.6) * max(1, 1.15 / wide); el = near ? 0.24 : 0.4; x = who.x + sin(who.r) * who.v * T; z = who.z + cos(who.r) * who.v * T; y = (near ? 1.45 : 1.05) - 0.25 * who.d;
      if ((look -= dt) < 0) { look = 0.25; lift = cost(cam[3], el, D) > 3.9; let best = cost(aim, el, D) - 0.3; for (let q = 0; q < 6.2; q += PI / 12) { const c = cost(q, el, D); if (c < best) { best = c; aim = q; } } }
      az = aim; if (lift) { el = 0.95; D *= 0.8; } // something in the way right now: look over it while swinging round
      // far from the target: rise and pull back a little, so the glide clears the roofs
      const gap = max(0, hypot(x - cam[0], z - cam[2]) - 0.6); D += min(14, gap * 1.1); el += min(0.4, gap * 0.05);
    }
    cam[5] ||= D;
    damp(0, x, T); damp(1, y, T); damp(2, z, T); damp(3, cam[3] + wrap(az - cam[3]), 1); damp(4, el, 0.8); damp(5, D, 0.8);
    const h = cam[3] + tilt[0] * (who ? 0.22 : 0.12), e = max(0.06, cam[4] + tilt[1] * 0.1), r = cos(e) * cam[5];
    camera.position.set(cam[0] + sin(h) * r, cam[1] + sin(e) * cam[5], cam[2] + cos(h) * r); camera.lookAt(cam[0], cam[1], cam[2]);
  };

  // start mid-activity: let the office run until two are on their way somewhere
  dt = 0.05; loop(6000, (k) => { if (k < 1500 || team.filter((a) => a.p.length && !a.d).length !== 2) think(); });

  let live = {};
  return {
    scene, camera, order: team.map(code),
    tick(d, aspect, tiltX = 0, tiltY = 0) {
      dt = min(0.05, max(0, d || 0)); now += dt;
      if (aspect && aspect !== wide) { camera.aspect = wide = aspect; camera.updateProjectionMatrix(); }
      tilt[0] += (tiltX - tilt[0]) * soft(8); tilt[1] += (tiltY - tilt[1]) * soft(8);
      think(); film(); team.forEach(pose); poseCat();
      flames.scale.y = 0.85 + sin(now * 9) * 0.1; mirror.rotation.y = now * 0.7;
      if (ring.visible = !!who) ring.position.set(who.x, 0.05, who.z);
    },
    focus(id) { const a = find(id); if (a && a !== who) { look = 0; aim = a.r - 0.5; ring.material.color.set(WHO[a.i][2]).lerp(TONE.b, 0.45); } who = a; },
    close(on) { near = !!on; look = 0; },
    info(id) {
      const a = find(id); if (!a) return a;
      const w = WHO[a.i], g = a.m === 'd' && host(a), pal = a.b ? a.b.name : '';
      const [state, doing] = g ? ['Chatting', (g.m === 'r' ? 'Hearing news from ' : 'Talking with ') + g.name] : {
        d: ['Working', live[id] || a.J[a.j]], v: ['Chatting', 'Talking with ' + pal], r: ['Reporting', 'Reporting to Claude'],
        s: ['On a break', 'Coffee at the snack bar'],
        w: ['Walking', { d: 'Going back to the desk', r: 'Taking a report to Claude', v: 'Going to see ' + pal, s: 'Going to the snack bar' }[a.to]],
      }[a.m];
      return { name: w[0], role: w[1], color: w[2], state, doing: doing.slice(0, 38) };
    },
    setLive(map) { live = map || {}; },
  };
}
