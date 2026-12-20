// Shared by the renderer and the save/visit validators. IDs are one-based
// positions in this list. Append new designs without renumbering old toys.
export const plushKinds = { bear: 'くま', bunny: 'うさぎ', fish: 'さかな' };
export const plushPalettes = [
  ['赤', 0xd83849, 0x90243e],
  ['青', 0x398add, 0x25437f],
  ['緑', 0x2fa18b, 0x16685b],
  ['紫', 0xa172cc, 0x62358e],
  ['黄', 0xf5b935, 0xbc7026],
  ['桃', 0xee86af, 0xb34672],
];
export const plushDesigns = plushPalettes.flatMap((_, color) => [0,1,2].map(cut => ({color,cut})));
