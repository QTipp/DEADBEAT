// DEADBEAT — pixel-art props for the stages of missions 8-20 (same pipeline as src/pixsprites.js). All designs original.
// Baked lazily, per stage, the first time a stage needs them (see stageProps).
import { bakePixel } from './pixel.js?v=36';

const VOID = '#120606!';

function cot(P) { // an infirmary cot with a shrouded body
  for (const x of [-0.9, 0.9]) P.rect(x - 0.05, -0.55, 0.1, 0.55, '#4a3a30');
  P.rect(-1.0, -0.6, 2.0, 0.12, '#5a4636');
  P.poly([[-0.95, -0.62], [0.95, -0.62], [0.9, -0.78], [0.5, -0.86], [-0.2, -0.82], [-0.6, -0.9], [-0.95, -0.8]], '#c8c4b0');
  P.ell(-0.72, -0.86, 0.16, 0.1, '#d8d4c0');
  P.dot(-0.1, -0.8, '#6a7a3a'); P.dot(0.3, -0.78, '#7a2018');
}
function lectern(P) { // a slanted lectern, an open book and a candle (the scriptorium's lamp)
  P.rect(-0.06, -1.0, 0.12, 1.0, '#5a3a24'); P.rect(-0.3, -0.06, 0.6, 0.06, '#5a3a24');
  P.poly([[-0.4, -1.0], [0.4, -1.12], [0.4, -1.2], [-0.4, -1.08]], '#6a4a2c');
  P.poly([[-0.36, -1.1], [0, -1.17], [0, -1.25], [-0.36, -1.18]], '#e8dcc0'); P.poly([[0, -1.17], [0.36, -1.2], [0.36, -1.28], [0, -1.25]], '#d8ccb0');
  P.rect(0.3, -1.5, 0.07, 0.3, '#ece0c4'); P.dot(0.33, -1.53, '#fff0b0!'); P.dot(0.33, -1.57, '#ffb040!');
}
function frozenMonk(P) { // a hooded monk frozen kneeling, icicles off the sleeves
  P.poly([[-0.5, 0], [0.5, 0], [0.42, -0.6], [0.3, -1.25], [-0.3, -1.25], [-0.42, -0.6]], '#7a8aa8');
  P.ell(0, -1.4, 0.26, 0.28, '#8a9ab8'); P.ell(0.03, -1.36, 0.13, 0.15, VOID);
  P.poly([[-0.34, -0.9], [0.34, -0.9], [0.2, -0.7], [-0.2, -0.7]], '#9aaac6');
  for (const x of [-0.3, -0.1, 0.15, 0.32]) P.poly([[x - 0.04, -0.7], [x + 0.04, -0.7], [x, -0.48]], '#d0e8ff');
  P.poly([[-0.5, -0.02], [0.5, -0.02], [0.4, -0.12], [-0.4, -0.12]], '#e8f0ff');
}
function minecart(P) { // an ore cart heaped with relic bones
  P.poly([[-0.8, -0.3], [0.8, -0.3], [0.95, -0.95], [-0.95, -0.95]], '#5a4a40');
  for (const x of [-0.5, 0, 0.5]) P.line([[x, -0.32], [x * 1.15, -0.93]], 0.05, '#3a302a');
  P.rect(-0.98, -1.0, 1.96, 0.08, '#7a6a5a');
  for (const [x, y] of [[-0.5, -1.05], [-0.15, -1.12], [0.2, -1.06], [0.5, -1.02]]) P.ell(x, y, 0.16, 0.1, '#d8ccb0');
  P.ell(0.05, -1.18, 0.12, 0.11, '#e0d4b8'); P.dot(0.01, -1.19, VOID); P.dot(0.09, -1.19, VOID);
  for (const x of [-0.55, 0.55]) { P.ell(x, -0.2, 0.2, 0.2, '#2a2428'); P.ell(x, -0.2, 0.07, 0.07, '#6a6060'); }
  P.dot(0.3, -1.1, '#ffd070!');
}
function carcass(P) { // a carcass on a hook, hanging from a chain
  P.line([[0, -3.2], [0, -2.4]], 0.05, '#6a6464');
  P.line([[0, -2.4], [0.1, -2.25], [0.05, -2.12], [-0.05, -2.2]], 0.05, '#8a8484');
  P.poly([[-0.18, -2.15], [0.2, -2.15], [0.36, -1.6], [0.3, -0.9], [0.1, -0.55], [-0.12, -0.55], [-0.32, -0.9], [-0.36, -1.6]], '#9a2a26');
  for (let i = 0; i < 4; i++) P.line([[-0.28, -1.75 + i * 0.22], [0.28, -1.75 + i * 0.22]], 0.05, '#e0c8b0', -0.4);
  P.ell(0, -0.6, 0.12, 0.1, '#7a1a18'); P.dot(0.04, -0.4, '#8a1010');
}
function deadTree(P) { // a drowned black tree, moss hanging from its arms
  P.poly([[-0.35, 0], [0.35, 0], [0.16, -2.2], [0.1, -3.6], [-0.08, -3.6], [-0.18, -2.2]], '#2a2420');
  P.line([[0, -2.4], [-0.9, -3.1], [-1.3, -3.0]], 0.1, '#2a2420'); P.line([[0.05, -2.9], [0.8, -3.6], [1.1, -3.5]], 0.09, '#2a2420'); P.line([[0, -3.5], [-0.3, -4.2]], 0.07, '#2a2420');
  for (const [x, y, l] of [[-0.9, -3.08, 0.6], [-1.2, -3.0, 0.4], [0.7, -3.5, 0.5], [0.95, -3.55, 0.7]]) P.line([[x, y], [x + 0.03, y + l]], 0.05, '#4a5a2a');
  P.ell(-0.2, -0.05, 0.6, 0.08, '#1e2418');
}
function mirrorStand(P) { // a standing oval mirror in a gilt frame, cracked, showing a dim figure
  P.line([[-0.4, 0], [0, -0.4], [0.4, 0]], 0.07, '#8a6a30');
  P.ell(0, -1.6, 0.6, 1.1, '#c8a048'); P.ell(0, -1.6, 0.5, 1.0, '#5a4a7a');
  P.ell(0, -1.9, 0.12, 0.15, '#3a2a4a'); P.poly([[-0.2, -1.72], [0.2, -1.72], [0.25, -1.0], [-0.25, -1.0]], '#3a2a4a');
  P.line([[-0.3, -2.2], [0.05, -1.6], [-0.1, -1.1]], 0.03, '#e0d8ff!'); P.line([[0.05, -1.6], [0.35, -1.5]], 0.03, '#e0d8ff!');
}
function rosebush(P) { // a briar of black roses on a rusted trellis
  P.line([[-0.6, 0], [-0.6, -2.0], [0, -2.5], [0.6, -2.0], [0.6, 0]], 0.06, '#5a3a2a');
  for (let i = 0; i < 18; i++) { const a = i * 2.39, r = 0.25 + (i % 5) * 0.12, x = Math.cos(a) * r * 1.3, y = -1.0 - Math.sin(a) * r * 1.6 - (i % 3) * 0.2; P.ell(x, y, 0.2, 0.16, i % 2 ? '#1e3a1a' : '#2a4a20'); }
  for (const [x, y] of [[-0.3, -1.6], [0.35, -1.2], [-0.1, -0.7], [0.2, -2.0], [-0.45, -1.0]]) { P.ell(x, y, 0.1, 0.09, '#2a0a12'); P.dot(x, y, '#a01020'); }
}
function cairn(P) { // pilgrims' cairn of salt-white stones with a rag on a stick
  for (const [x, y, r] of [[-0.35, -0.15, 0.22], [0.15, -0.14, 0.24], [0.42, -0.12, 0.16], [-0.1, -0.45, 0.22], [0.25, -0.44, 0.17], [0.05, -0.72, 0.18], [0, -0.95, 0.12]]) P.ell(x, y, r, r * 0.75, '#d8d0c0');
  P.line([[0.02, -1.0], [0.04, -1.9]], 0.04, '#5a4a3a'); P.poly([[0.04, -1.88], [0.45, -1.8], [0.38, -1.6], [0.04, -1.62]], '#8a2a20');
}
function saltPilgrim(P) { // a pilgrim turned to salt mid-stride, looking back
  P.poly([[-0.4, 0], [0.4, 0], [0.3, -0.9], [0.22, -1.6], [-0.22, -1.6], [-0.3, -0.9]], '#e8e2d4');
  P.ell(-0.08, -1.82, 0.18, 0.2, '#f0ebe0'); P.poly([[-0.28, -1.9], [0.12, -2.0], [0.1, -1.7], [-0.3, -1.6]], '#e0d8c8');
  P.line([[0.22, -1.4], [0.5, -0.9]], 0.1, '#e0d8c8'); P.line([[0.55, -0.4], [0.5, -2.2]], 0.05, '#c8c0b0');
  P.poly([[-0.4, -0.02], [0.4, -0.02], [0.5, -0.1], [-0.5, -0.1]], '#c8c0ae');
}
function candles(P) { // a heap of candles melted into one, a dozen wicks alight
  P.poly([[-0.7, 0], [0.7, 0], [0.55, -0.35], [-0.55, -0.35]], '#d8b880');
  const C = [[-0.45, 0.7], [-0.2, 1.1], [0.05, 0.85], [0.3, 1.3], [0.5, 0.6], [-0.05, 1.5], [0.18, 0.5], [-0.35, 0.45]];
  for (const [x, h] of C) { P.rect(x - 0.07, -h, 0.14, h - 0.2, '#ece0c0'); P.line([[x + 0.06, -h + 0.05], [x + 0.08, -h + 0.3]], 0.03, '#f4ead0'); P.dot(x, -h - 0.04, '#fff0b0!'); P.dot(x, -h - 0.08, '#ffb040!'); }
}
function rack(P) { // the Inquisitor's rack: a timber frame with a windlass, chains at each end
  P.rect(-1.1, -0.9, 2.2, 0.14, '#5a3e2a'); P.rect(-1.1, -0.5, 2.2, 0.1, '#4a3424');
  for (const x of [-1.05, 1.0]) P.rect(x, -0.9, 0.1, 0.9, '#4a3424');
  P.ell(1.0, -1.15, 0.28, 0.28, '#5a3e2a'); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; P.line([[1.0 - Math.cos(a) * 0.4, -1.15 - Math.sin(a) * 0.4], [1.0 + Math.cos(a) * 0.4, -1.15 + Math.sin(a) * 0.4]], 0.05, '#3a2a1e'); }
  P.line([[-0.9, -0.95], [-0.4, -0.95]], 0.04, '#8a8a90'); P.line([[0.4, -0.95], [0.85, -0.95]], 0.04, '#8a8a90');
}

const BUILD = {
  cot: () => bakePixel(cot, { wU: 2.1, hU: 1.0, ppu: 16 })[0],
  lectern: () => bakePixel(lectern, { wU: 0.9, hU: 1.7, ppu: 18 })[0],
  frozenMonk: () => bakePixel(frozenMonk, { wU: 1.1, hU: 1.8, ppu: 16 })[0],
  minecart: () => bakePixel(minecart, { wU: 2.0, hU: 1.3, ppu: 16 })[0],
  carcass: () => bakePixel(carcass, { wU: 0.8, hU: 3.3, ppu: 14 })[0],
  deadTree: () => bakePixel(deadTree, { wU: 2.8, hU: 4.4, ppu: 12 })[0],
  mirrorStand: () => bakePixel(mirrorStand, { wU: 1.3, hU: 2.8, ppu: 14 })[0],
  rosebush: () => bakePixel(rosebush, { wU: 1.5, hU: 2.7, ppu: 14 })[0],
  cairn: () => bakePixel(cairn, { wU: 1.0, hU: 2.0, ppu: 16 })[0],
  saltPilgrim: () => bakePixel(saltPilgrim, { wU: 1.2, hU: 2.3, ppu: 16 })[0],
  candles: () => bakePixel(candles, { wU: 1.5, hU: 1.7, ppu: 16 })[0],
  rack: () => bakePixel(rack, { wU: 2.5, hU: 1.5, ppu: 16 })[0],
};
// Add to `props` whatever sprites in `names` are missing.
export function stageProps(props, names) {
  for (const n of names) if (!props[n]) { if (n === 'brazierS') props[n] = props.brazier; else if (BUILD[n]) props[n] = BUILD[n](); }
  return props;
}
