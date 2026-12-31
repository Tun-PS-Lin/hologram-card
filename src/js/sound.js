// Two soft clicks, made on the spot: a rising one for yes, a falling one for back.
let ctx = null, on = true;
export const setSound = (v) => { on = v; };
export const wake = () => { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume(); } catch {} }; // phones only allow sound after a tap
const tap = (at, f0, f1, vol, len) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + len + 0.02); };
export function click(kind) { if (!on || !ctx || ctx.state !== 'running') return; const t = ctx.currentTime + 0.005; if (kind === 'yes') { tap(t, 880, 820, 0.10, 0.05); tap(t + 0.055, 1320, 1240, 0.12, 0.09); } else tap(t, 740, 480, 0.13, 0.10); }
