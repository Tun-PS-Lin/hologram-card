// The card's artwork, drawn from the same numbers the tracker looks for. Millimetres, y down, middle of the card at 0,0, long side across.
import { TILES } from './tracker.js';
import { CARD_W, CARD_H, PAD, LINK } from './card.js';

const QR = '1fd867f 1047a41 1752a5d 174cc5d 1742f5d 1056441 1fd557f 000a900 146c225 0fbf479 1c4b125 113fdb9 05ca7fe 0710e99 187619a 06b82f2 1d475f3 001d51f 1fddd56 104f11f 1748ff4 1740850 175e007 1044bad 1fdf9c7'.split(' ').map((r) => parseInt(r, 16)); // ar.alacrityresearch.xyz
export const DARK = '#1f2123', LIGHT = '#cfcecb';
export function art(side, dark = DARK, light = LIGHT) { // shapes as [x, y, w, h, colour]
  const out = [];
  for (const t of TILES.filter((q) => q.body === side)) {
    const m = t.mod, x = t.x - 4 * m, y = -t.y - 4 * m; out.push([x, y, 8 * m, 8 * m, light], [x + m, y + m, 6 * m, 6 * m, dark]);
    t.bits.split('').forEach((b, i) => { if (b === '1') out.push([x + (2 + i % 4) * m, y + (2 + (i >> 2)) * m, m, m, light]); });
  }
  if (side === 'front') { const t = -PAD.cy - PAD.y, b = -PAD.cy + PAD.y, r = PAD.x + 0.4; for (const [y, d] of [[t, 0], [b, 1]]) for (const k of [-1, 1]) out.push([k < 0 ? -r : r - 5, y - 0.8 * d, 5, 0.8, light], [k < 0 ? -r : r - 0.8, y - 5 * d, 0.8, 5, light]); }
  else { const q = LINK.mod, e = LINK.edge / 2, o = -12.5 * q; out.push([-e, -LINK.cy - e, 2 * e, 2 * e, light]); QR.forEach((r, j) => { for (let i = 0; i < 25; i++) if (r >> (24 - i) & 1) out.push([o + i * q, -LINK.cy + o + j * q, q, q, dark]); }); }
  return out;
}
export const svg = (side, dark, light) => `<rect x="${-CARD_W / 2}" y="${-CARD_H / 2}" width="${CARD_W}" height="${CARD_H}" rx="3.5" fill="${dark}"/>` + art(side, dark, light).map(([x, y, w, h, c]) => `<rect x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" width="${+(w + (w < 3 ? 0.02 : 0)).toFixed(2)}" height="${+(h + (h < 3 ? 0.02 : 0)).toFixed(2)}" fill="${c}"/>`).join('');
export function paint(side, k = 14) { const c = document.createElement('canvas'); c.width = CARD_W * k; c.height = CARD_H * k; const x = c.getContext('2d'); x.fillStyle = DARK; x.fillRect(0, 0, c.width, c.height); x.scale(k, k); x.translate(CARD_W / 2, CARD_H / 2); for (const [a, b, w, h, col] of art(side)) { x.fillStyle = col; x.fillRect(a, b, w + (w < 3 ? 0.02 : 0), h + (h < 3 ? 0.02 : 0)); } return c; }
