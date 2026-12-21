// DEADBEAT — pixel-art textures for the seven mission stages (HD-2D look). Generated at load, all original.
// Floors: 192 x 64 px (24 units across, 8 deep). Walls: 48 px per 6-unit bay, 8 px per unit tall
// (transparent pixels show the sky). Pillars: 16 px wide. Ceilings: 192 x 48.

import { rng, stones } from './textures.js?v=36';

const cl = (v) => Math.max(0, Math.min(255, v | 0));
function surface(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), img = x.createImageData(w, h);
  const set = (X, Y, r, g, b, a = 255) => { if (X < 0 || Y < 0 || X >= w || Y >= h) return; const i = (Y * w + X) * 4; img.data[i] = cl(r); img.data[i + 1] = cl(g); img.data[i + 2] = cl(b); img.data[i + 3] = a; };
  const get = (X, Y) => { const i = (Y * w + X) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]; };
  const done = () => { x.putImageData(img, 0, 0); return c; };
  return { c, x, img, w, h, set, get, done };
}
const fill = (S, col, R, n = 10) => { for (let y = 0; y < S.h; y++) for (let X = 0; X < S.w; X++) { const k = (R() - 0.5) * n; S.set(X, y, col[0] + k, col[1] + k, col[2] + k); } };

// ---------------------------------------------------------------- The Bell Tower: wet planks, stone parapet, timber posts
function planks() {
  const S = surface(192, 64), R = rng(101);
  for (let X = 0; X < 192; X++) {
    const plank = Math.floor(X / 8), seam = X % 8 === 0, tone = (plank * 37 % 7) * 4;
    for (let y = 0; y < 64; y++) {
      const cut = (y + plank * 23) % 64 === 0, grain = Math.sin(X * 1.7 + y * 0.15 + plank) * 6, n = (R() - 0.5) * 8;
      if (seam || cut) S.set(X, y, 22, 16, 18);
      else S.set(X, y, 84 + tone + grain + n, 62 + tone * 0.8 + grain + n, 48 + grain * 0.5 + n);
      if (!seam && !cut && (X % 8 === 1 || (y + plank * 23) % 64 === 1)) S.set(X, y, 112 + tone, 88 + tone, 66); // wet sheen on the edges
    }
    if (X % 8 === 4) for (const ny of [(plank * 23 + 6) % 64, (plank * 23 + 58) % 64]) S.set(X, ny, 30, 24, 22); // nails
  }
  // stone walkway down the middle
  stones(S.img, 80, 0, 32, 64, { rowH: 8, minW: 8, maxW: 14, base: [92, 92, 100], jitter: 10, mortar: [30, 30, 36], seed: 102, wrap: false });
  return S.done();
}
function parapet() { // 3 units tall, crenellated: the gaps show the storm
  const S = surface(48, 24), R = rng(111);
  stones(S.img, 0, 0, 48, 24, { rowH: 6, minW: 8, maxW: 14, base: [80, 82, 92], jitter: 12, mortar: [28, 28, 34], seed: 112 });
  for (let y = 0; y < 8; y++) for (let X = 0; X < 48; X++) if (X % 16 >= 9) S.set(X, y, 0, 0, 0, 0);
  for (let X = 0; X < 48; X++) if (X % 16 < 9) S.set(X, 0, 120, 120, 130);
  return S.done();
}
function post() { // timber post, 13 units
  const S = surface(16, 104), R = rng(121);
  for (let y = 0; y < 104; y++) for (let X = 0; X < 16; X++) {
    const round = -Math.abs(X - 7.5) * 5, grain = Math.sin(y * 0.4 + X * 2) * 5, n = (R() - 0.5) * 8;
    let r = 90 + round + grain + n, g = 64 + round + grain + n, b = 46 + round * 0.6 + n;
    if (y % 26 < 3) { r = 60; g = 58; b = 64; } // iron bands
    S.set(X, y, r, g, b);
  }
  return S.done();
}

// ---------------------------------------------------------------- The Ossuary: walls of skulls, packed earth and bone
function boneFloor() {
  const S = surface(192, 64), R = rng(201);
  fill(S, [64, 54, 40], R, 14);
  for (let k = 0; k < 90; k++) { // scattered bones and fragments
    const x0 = Math.floor(R() * 192), y0 = Math.floor(R() * 64), len = 3 + Math.floor(R() * 6), dir = R() < 0.5;
    for (let i = 0; i < len; i++) S.set(dir ? (x0 + i) % 192 : x0, dir ? y0 : (y0 + i) % 64, 176, 164, 136);
    S.set(dir ? (x0 + len) % 192 : x0 + 1, dir ? y0 + 1 : (y0 + len) % 64, 150, 140, 116);
  }
  for (let y = 0; y < 64; y++) for (let X = 84; X < 108; X++) { const n = (R() - 0.5) * 10; S.set(X, y, 52 + n, 44 + n, 34 + n); } // trodden path
  return S.done();
}
function skull(S, x, y, R, tone = 0) { // 6 x 6 skull at x, y
  const b = [196 + tone, 184 + tone, 150 + tone], d = [40, 28, 22];
  const rows = ['.####.', '######', '#..#..', '######', '.#.#..', '..##..'];
  rows[2] = '#.##.#'; rows[4] = '.####.'; rows[5] = '.#.#..';
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
    const ch = rows[j][i]; if (ch === '.') continue;
    const shade = i < 2 && j < 3 ? 18 : i > 3 ? -24 : 0, n = (R() - 0.5) * 8;
    S.set(x + i, y + j, b[0] + shade + n, b[1] + shade + n, b[2] + shade + n);
  }
  S.set(x + 1, y + 2, ...d); S.set(x + 4, y + 2, ...d); S.set(x + 2, y + 3, ...d); S.set(x + 3, y + 3, ...d);
}
function skullWall() { // 8 units: niches packed with skulls, rows of stacked femurs
  const S = surface(48, 64), R = rng(211);
  fill(S, [40, 32, 26], R, 8);
  for (let row = 0; row < 8; row++) {
    const y0 = row * 8;
    if (row % 3 === 2) { for (let y = y0 + 1; y < y0 + 7; y++) for (let X = 0; X < 48; X++) { const end = X % 6 === 0 || X % 6 === 5; const n = (R() - 0.5) * 10; S.set(X, y, (end ? 206 : 170) + n, (end ? 194 : 158) + n, (end ? 164 : 128) + n); } continue; }
    for (let k = 0; k < 8; k++) skull(S, k * 6 + (row % 2 ? 3 : 0) - (row % 2 && k === 7 ? 48 : 0), y0 + 1, R, -row * 3);
    for (let X = 0; X < 48; X++) S.set(X, y0, 26, 20, 16);
  }
  return S.done();
}
function boneCol() { // stacked vertebrae column, 8 units
  const S = surface(16, 64), R = rng(221);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 16; X++) {
    const disc = y % 6 < 4, round = -Math.abs(X - 7.5) * 6, n = (R() - 0.5) * 10;
    const w = disc ? 8 : 5; if (Math.abs(X - 7.5) > w) { S.set(X, y, 30, 24, 20); continue; }
    S.set(X, y, 190 + round + n, 176 + round + n, 140 + round * 0.8 + n);
  }
  return S.done();
}
function boneVault() {
  const S = surface(192, 48), R = rng(231);
  stones(S.img, 0, 0, 192, 48, { rowH: 6, minW: 6, maxW: 12, base: [70, 60, 46], jitter: 10, mortar: [26, 20, 16], seed: 232 });
  for (let k = 0; k < 24; k++) skull(S, Math.floor(R() * 186), Math.floor(R() * 42), R, -30);
  return S.done();
}

// ---------------------------------------------------------------- The Organ Pit: iron grating over fire, walls of brass pipes
function grate() {
  const S = surface(192, 64), R = rng(301);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) {
    const bar = X % 6 < 2 || y % 6 < 2, n = (R() - 0.5) * 10;
    if (bar) S.set(X, y, 58 + n, 52 + n, 52 + n);
    else { const g = 0.5 + 0.5 * Math.sin(X * 0.11 + y * 0.3); S.set(X, y, 96 + g * 110, 22 + g * 46, 6); } // the furnace glowing through
    if (bar && (X % 6 === 0 || y % 6 === 0)) S.set(X, y, 92 + n, 84 + n, 80 + n);
  }
  for (let y = 0; y < 64; y++) for (let X = 82; X < 110; X++) { const n = (R() - 0.5) * 8, rivet = (X - 82) % 7 === 3 && y % 8 === 4; S.set(X, y, (rivet ? 150 : 96) + n, (rivet ? 120 : 78) + n, (rivet ? 70 : 52) + n); } // brass walkway
  return S.done();
}
function pipes(units = 16) {
  const S = surface(48, units * 8), R = rng(311), H = units * 8;
  fill(S, [28, 18, 14], R, 6);
  const P = [[2, 5, 30], [8, 6, 10], [15, 4, 44], [20, 6, 22], [27, 5, 6], [33, 4, 36], [38, 6, 16], [44, 3, 52]];
  for (const [x0, w, top] of P) {
    for (let y = top; y < H; y++) for (let X = x0; X < x0 + w && X < 48; X++) {
      const t = (X - x0) / (w - 1 || 1), shade = t < 0.3 ? 40 : t > 0.75 ? -30 : 0, n = (R() - 0.5) * 6;
      S.set(X, y, 176 + shade + n, 132 + shade + n, 60 + shade * 0.5 + n);
    }
    for (let X = x0; X < x0 + w; X++) { S.set(X, top, 230, 190, 100); S.set(X, top + 1, 120, 80, 30); }
    const my = top + 10; for (let y = my; y < my + 3; y++) for (let X = x0 + 1; X < x0 + w - 1; X++) S.set(X, y, 20, 8, 4); // pipe mouth
  }
  for (let X = 0; X < 48; X++) for (let y = H - 10; y < H; y++) S.set(X, y, 60 + (R() - 0.5) * 8, 40, 30); // plinth
  return S.done();
}
function bigPipe() {
  const S = surface(16, 128), R = rng(321);
  for (let y = 0; y < 128; y++) for (let X = 0; X < 16; X++) {
    const round = -Math.abs(X - 6.5) * 7, n = (R() - 0.5) * 6, band = y % 32 < 3;
    S.set(X, y, (band ? 120 : 184) + round + n, (band ? 90 : 140) + round + n, (band ? 50 : 64) + round * 0.5 + n);
  }
  return S.done();
}

// ---------------------------------------------------------------- The Hangman's Yard: cobbles, a timber palisade
function cobbles() {
  const S = surface(192, 64), R = rng(401);
  fill(S, [30, 26, 28], R, 6);
  for (let y = 0; y < 64; y += 4) for (let X = (y / 4) % 2 ? 2 : 0; X < 192; X += 5) {
    const t = (R() - 0.5) * 16, base = [86 + t, 80 + t, 84 + t];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const hl = j === 0 || i === 0 ? 16 : j === 2 || i === 3 ? -14 : 0; S.set(X + i, y + j, base[0] + hl, base[1] + hl, base[2] + hl); }
  }
  for (let y = 0; y < 64; y++) for (let X = 88; X < 104; X++) if (R() < 0.35) S.set(X, y, 44, 34, 30); // mud ruts
  return S.done();
}
function palisade() { // 4 units: sharpened stakes lashed together
  const S = surface(48, 32), R = rng(411);
  for (let X = 0; X < 48; X++) {
    const stake = Math.floor(X / 6), i = X % 6, top = 4 - Math.min(i, 5 - i) * 2 + (stake % 2) * 2;
    for (let y = 0; y < 32; y++) {
      if (y < top) { S.set(X, y, 0, 0, 0, 0); continue; }
      const shade = i === 0 ? -30 : i === 1 ? 14 : i === 5 ? -40 : 0, n = (R() - 0.5) * 10;
      S.set(X, y, 82 + shade + n, 60 + shade + n, 44 + shade + n);
    }
  }
  for (const y of [12, 24]) for (let X = 0; X < 48; X++) { S.set(X, y, 50, 40, 30); S.set(X, y + 1, 70, 56, 40); } // rope lashings
  return S.done();
}

// ---------------------------------------------------------------- The Flooded Crypt: black water, mossy stone, tombs
function water() {
  const S = surface(192, 64), R = rng(501);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) {
    const w = Math.sin(X * 0.21 + Math.sin(y * 0.6) * 2) + Math.sin(y * 0.9 + X * 0.05);
    const hl = w > 1.45 ? 50 : w > 1.1 ? 20 : 0, n = (R() - 0.5) * 4;
    S.set(X, y, 12 + hl * 0.6 + n, 34 + hl + n, 38 + hl + n);
  }
  return S.done();
}
function mossWall(units = 10) {
  const S = surface(48, units * 8), R = rng(511), H = units * 8;
  stones(S.img, 0, 0, 48, H, { rowH: 8, minW: 10, maxW: 18, base: [62, 72, 66], jitter: 10, mortar: [20, 26, 24], seed: 512 });
  // a burial niche with a skull
  for (let y = 30; y < 50; y++) for (let X = 16; X < 32; X++) S.set(X, y, 10, 14, 14);
  for (let X = 15; X < 33; X++) S.set(X, 29, 100, 110, 100);
  skull(S, 21, 43, R, -40);
  for (let X = 0; X < 48; X++) { // moss creeping down from the waterline and dripping streaks
    const top = H - 6 - Math.floor(R() * 10);
    for (let y = top; y < H; y++) if (R() < 0.7) S.set(X, y, 40 + R() * 20, 70 + R() * 30, 34);
    if (R() < 0.15) for (let y = 0; y < H; y++) if (R() < 0.5) { const p = S.get(X, y); S.set(X, y, p[0] - 14, p[1] - 6, p[2] - 4); }
  }
  return S.done();
}
function mossCol() {
  const S = surface(16, 80), R = rng(521);
  for (let y = 0; y < 80; y++) for (let X = 0; X < 16; X++) {
    const round = -Math.abs(X - 7.5) * 5, n = (R() - 0.5) * 10, moss = y > 64 || R() < 0.06;
    S.set(X, y, (moss ? 50 : 86) + round + n, (moss ? 84 : 94) + round + n, (moss ? 44 : 88) + round + n);
  }
  return S.done();
}
function mossVault() {
  const S = surface(192, 48);
  stones(S.img, 0, 0, 192, 48, { rowH: 6, minW: 8, maxW: 16, base: [46, 56, 52], jitter: 8, mortar: [16, 22, 20], seed: 531 });
  return S.done();
}

// ---------------------------------------------------------------- The Throat of Heaven: gilded marble, living walls
function marble() {
  const S = surface(192, 64), R = rng(601);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) {
    const tile = (Math.floor(X / 16) + Math.floor(y / 16)) % 2, n = (R() - 0.5) * 6;
    const vein = Math.abs(Math.sin(X * 0.13 + y * 0.31 + Math.sin(X * 0.05) * 3)) < 0.05;
    const base = tile ? [226, 216, 196] : [196, 184, 166];
    if (X % 16 === 0 || y % 16 === 0) S.set(X, y, 200, 150, 60); // gold grout
    else if (vein) S.set(X, y, 160, 30, 40);
    else S.set(X, y, base[0] + n, base[1] + n, base[2] + n);
  }
  for (let y = 0; y < 64; y++) for (let X = 86; X < 106; X++) { const edge = X === 86 || X === 105, n = (R() - 0.5) * 8; S.set(X, y, edge ? 220 : 150 + n, edge ? 170 : 20 + n, edge ? 70 : 40 + n); } // crimson runner
  return S.done();
}
function flesh(units = 16) { // ribbed, wet, set with teeth, laced with gold
  const S = surface(48, units * 8), R = rng(611), H = units * 8;
  for (let y = 0; y < H; y++) for (let X = 0; X < 48; X++) {
    const rib = Math.sin(y * 0.55) , n = (R() - 0.5) * 10, hl = rib > 0.7 ? 30 : rib < -0.6 ? -40 : 0;
    S.set(X, y, 150 + hl + n, 52 + hl * 0.6 + n, 66 + hl * 0.5 + n);
  }
  for (let k = 0; k < 4; k++) { const ty = 18 + k * 30; for (let X = 1; X < 48; X += 4) for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) S.set(X + i, ty + j, 232 - j * 10, 222 - j * 10, 196 - j * 10); }
  for (let y = 0; y < H; y++) { const X = Math.round(24 + Math.sin(y * 0.12) * 10); S.set(X, y, 240, 196, 90); S.set(X + 1, y, 180, 130, 50); } // gold filigree
  return S.done();
}
function ribCol() {
  const S = surface(16, 128), R = rng(621);
  for (let y = 0; y < 128; y++) for (let X = 0; X < 16; X++) {
    const round = -Math.abs(X - 6.5) * 6, n = (R() - 0.5) * 8, ring = y % 20 < 2;
    S.set(X, y, (ring ? 210 : 232) + round + n, (ring ? 160 : 222) + round + n, (ring ? 70 : 196) + round + n);
  }
  return S.done();
}

// scale a texture's colour (k < 1 darkens; per-channel tint optional), keeping alpha
function dim(c, k, t = [1, 1, 1]) {
  const x = c.getContext('2d'), im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = cl(d[i] * k * t[0]); d[i + 1] = cl(d[i + 1] * k * t[1]); d[i + 2] = cl(d[i + 2] * k * t[2]); }
  x.putImageData(im, 0, 0); return c;
}

export function makeStageTextures() {
  return {
    planks: planks(), parapet: parapet(), post: post(),
    boneFloor: dim(boneFloor(), 0.62), skullWall: dim(skullWall(), 0.42, [1, 0.95, 0.85]), boneCol: dim(boneCol(), 0.55), boneVault: dim(boneVault(), 0.6),
    grate: dim(grate(), 0.85), pipes: dim(pipes(16), 0.55, [1, 0.92, 0.9]), bigPipe: dim(bigPipe(), 0.58),
    cobbles: cobbles(), palisade: palisade(),
    water: water(), mossWall: mossWall(10), mossCol: mossCol(), mossVault: mossVault(),
    marble: dim(marble(), 0.72), flesh: dim(flesh(16), 0.72), ribCol: dim(ribCol(), 0.7),
  };
}
