// The card itself, in millimetres. It lies with its long side across, origin in the middle, y up.
// Five squares in a row along the top edge, the one that faces away from your grip both ways: it points right when the card
// is upright. Below them a plain dark trackpad, with room at both ends for hands. Everything else is worked out from these numbers.
export const CARD_W = 90, CARD_H = 54, THICK = 2.4;
export const ROW = { y: 16.2, mod: 1.9, x: [-34.2, -17.1, 0, 17.1, 34.2] }; // squares: middle, cell size
export const PAD = { x: 33, y: 16.5, cy: -9.2 }; // trackpad: half width, half height, middle
export const LINK = { mod: 0.9, edge: 27.9, cy: -9.2 }; // the small code on the back
export const CODES = {
  front: ['0101011100101001', '0110001110100011', '1001011010010110', '0110110001011100', '1010111001001001'],
  back: ['1101001101010010', '1101111000011101', '0110111110011001', '1011011110001011', '1011110010100100'],
};
