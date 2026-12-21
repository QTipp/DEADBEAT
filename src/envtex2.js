// DEADBEAT — pixel-art textures for the stages of missions 8-20 (HD-2D look). All original, generated in code.
// Same sizes as src/envtex.js: floors 192 x 64 px (24 units across, 8 deep), walls 48 px per 6-unit bay and 8 px per
// unit tall (transparent pixels show the sky), pillars 16 px wide, ceilings 192 x 48.
// Built lazily: only the textures of the stage being played are made (see stageTextures).

import { rng, stones } from './textures.js?v=36';

const cl = (v) => Math.max(0, Math.min(255, v | 0));
function surface(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), img = x.createImageData(w, h);
  const set = (X, Y, r, g, b, a = 255) => { X = Math.floor(X); Y = Math.floor(Y); if (X < 0 || Y < 0 || X >= w || Y >= h) return; const i = (Y * w + X) * 4; img.data[i] = cl(r); img.data[i + 1] = cl(g); img.data[i + 2] = cl(b); img.data[i + 3] = a; };
  const get = (X, Y) => { const i = (Y * w + X) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]; };
  const done = () => { x.putImageData(img, 0, 0); return c; };
  return { c, x, img, w, h, set, get, done };
}
const fill = (S, col, R, n = 10) => { for (let y = 0; y < S.h; y++) for (let X = 0; X < S.w; X++) { const k = (R() - 0.5) * n; S.set(X, y, col[0] + k, col[1] + k, col[2] + k); } };
const tint = (S, X, y, d) => { const p = S.get(X, y); S.set(X, y, p[0] + d[0], p[1] + d[1], p[2] + d[2], p[3]); };
function col(S, h, base, R, { band = 0, bandCol = null, round = 6 } = {}) { // a rounded column, optional bands
  for (let y = 0; y < h; y++) for (let X = 0; X < 16; X++) {
    const r = -Math.abs(X - 7.5) * round, n = (R() - 0.5) * 8, b = band && y % band < 2 && bandCol;
    const c = b ? bandCol : base; S.set(X, y, c[0] + r + n, c[1] + r + n, c[2] + r * 0.8 + n);
  }
}
function skull(S, x, y, R, tone = 0) {
  const rows = ['.####.', '######', '#.##.#', '######', '.####.', '.#.#..'];
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) if (rows[j][i] === '#') { const n = (R() - 0.5) * 8, sh = i > 3 ? -24 : 0; S.set(x + i, y + j, 196 + tone + sh + n, 184 + tone + sh + n, 150 + tone + sh + n); }
  for (const [i, j] of [[1, 2], [4, 2], [2, 3], [3, 3]]) S.set(x + i, y + j, 40, 28, 22);
}

// ---------------------------------------------------------------- 8 The Plague Ward: cracked tiles, limewashed arcades
function wardTiles() {
  const S = surface(192, 64), R = rng(801);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) {
    const t = (Math.floor(X / 8) + Math.floor(y / 8)) % 2, n = (R() - 0.5) * 8, g = X % 8 === 0 || y % 8 === 0;
    if (g) S.set(X, y, 40, 44, 36); else if (t) S.set(X, y, 150 + n, 152 + n, 132 + n); else S.set(X, y, 60 + n, 82 + n, 70 + n);
  }
  for (let k = 0; k < 14; k++) { const x0 = R() * 192, y0 = R() * 64; for (let i = 0; i < 14; i++) S.set((x0 + i * (R() - 0.3) * 1.6) % 192, (y0 + i) % 64, 30, 34, 28); } // cracks
  for (let k = 0; k < 9; k++) { const cx = R() * 192, cy = R() * 64, r = 2 + R() * 5; for (let y = -r; y <= r; y++) for (let X = -r; X <= r; X++) if (X * X + y * y < r * r && R() < 0.8) tint(S, (cx + X + 192) % 192, (cy + y + 64) % 64, [-30, -18, -38]); } // stains
  return S.done();
}
function wardWall() { // 9 units: limewash over stone, a pointed window with green glass, a hook and a tally of the dead
  const S = surface(48, 72), R = rng(811);
  stones(S.img, 0, 0, 48, 72, { rowH: 8, minW: 10, maxW: 18, base: [150, 150, 134], jitter: 8, mortar: [96, 96, 84], seed: 812 });
  for (let y = 0; y < 72; y++) for (let X = 0; X < 48; X++) if (R() < 0.55) tint(S, X, y, [24, 24, 20]); // flaking limewash
  for (let y = 14; y < 46; y++) for (let X = 17; X < 31; X++) { const arch = y < 21 && Math.abs(X - 23.5) > (y - 14) * 1.1; if (arch) continue; const lead = (X - 17) % 5 === 0 || (y - 14) % 7 === 0; S.set(X, y, lead ? 30 : 110 + R() * 30, lead ? 34 : 190 + R() * 40, lead ? 28 : 90 + R() * 20); }
  for (let X = 2; X < 12; X++) for (const y of [52, 53]) S.set(X, y, 60, 50, 44); for (let i = 0; i < 4; i++) for (let y = 48; y < 52; y++) S.set(3 + i * 2, y, 70, 60, 50); // tally marks
  for (let X = 0; X < 48; X++) for (let y = 64; y < 72; y++) tint(S, X, y, [-40, -30, -44]); // damp base
  return S.done();
}
function wardVault() {
  const S = surface(192, 48), R = rng(821);
  fill(S, [138, 138, 122], R, 14);
  for (let X = 0; X < 192; X++) for (let y = 0; y < 48; y++) if (X % 48 < 4 || y % 24 < 2) S.set(X, y, 104, 102, 90); // ribs
  return S.done();
}
function wardCol() { const S = surface(16, 72), R = rng(831); col(S, 72, [156, 154, 136], R, { band: 18, bandCol: [110, 108, 96] }); return S.done(); }

// ---------------------------------------------------------------- 9 The Burning Scriptorium: parquet strewn with pages, walls of books
function parquet() {
  const S = surface(192, 64), R = rng(901);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) {
    const bx = Math.floor(X / 16), by = Math.floor(y / 8), hz = (bx + by) % 2, u = hz ? X % 16 : y % 8, n = (R() - 0.5) * 8;
    const edge = X % 16 === 0 || y % 8 === 0, grain = Math.sin((hz ? y : X) * 1.3 + bx * 2) * 5;
    if (edge) S.set(X, y, 34, 20, 14); else S.set(X, y, 96 + grain + n - u, 58 + grain + n - u * 0.6, 34 + n);
  }
  for (let k = 0; k < 26; k++) { // scattered pages, some scorched
    const x0 = Math.floor(R() * 186), y0 = Math.floor(R() * 60), burnt = R() < 0.4;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const e = burnt && (i === 5 || j === 3); S.set(x0 + i, y0 + j, e ? 40 : 210, e ? 24 : 196, e ? 14 : 160); }
    S.set(x0 + 1, y0 + 1, 120, 110, 100); S.set(x0 + 3, y0 + 1, 120, 110, 100); S.set(x0 + 2, y0 + 2, 120, 110, 100);
  }
  for (let y = 0; y < 64; y++) for (let X = 86; X < 106; X++) if (X === 86 || X === 105) S.set(X, y, 160, 120, 50); else if (R() < 0.9) S.set(X, y, 90 + (R() - 0.5) * 10, 20, 24); // red runner
  return S.done();
}
function bookshelf() { // 14 units: shelves of spines, gilt titles, a gap burning
  const S = surface(48, 112), R = rng(911);
  fill(S, [40, 24, 16], R, 6);
  const spines = [[110, 30, 26], [40, 60, 90], [70, 90, 40], [120, 90, 40], [80, 30, 70], [150, 130, 100]];
  for (let shelf = 0; shelf < 9; shelf++) {
    const y0 = shelf * 12 + 3;
    for (let X = 0; X < 48;) {
      const w = 2 + Math.floor(R() * 3), h = 6 + Math.floor(R() * 3), c = spines[Math.floor(R() * spines.length)], lean = R() < 0.08;
      for (let i = 0; i < w && X + i < 48; i++) for (let j = 0; j < h; j++) { const sh = i === 0 ? 20 : i === w - 1 ? -22 : 0; S.set(X + i, y0 + 9 - j - (lean ? i : 0), c[0] + sh, c[1] + sh, c[2] + sh); }
      if (w > 2 && R() < 0.6) S.set(X + 1, y0 + 5, 230, 190, 90); // gilt title
      X += w + (R() < 0.12 ? 2 : 0);
    }
    for (let X = 0; X < 48; X++) { S.set(X, y0 + 9, 90, 58, 34); S.set(X, y0 + 10, 60, 36, 22); }
  }
  for (let y = 0; y < 112; y++) for (const X of [0, 1, 46, 47]) S.set(X, y, 70, 44, 26); // uprights
  for (let k = 0; k < 40; k++) { const X = Math.floor(R() * 48), y = Math.floor(R() * 40); tint(S, X, y, [-50, -40, -30]); } // soot near the top
  return S.done();
}
function bookCol() { // a column of stacked tomes
  const S = surface(16, 96), R = rng(921);
  for (let y = 0; y < 96;) {
    const h = 3 + Math.floor(R() * 3), w = 5 + Math.floor(R() * 3), c = [[110, 30, 26], [40, 60, 90], [120, 90, 40], [70, 90, 40]][Math.floor(R() * 4)];
    for (let j = 0; j < h && y + j < 96; j++) for (let X = 0; X < 16; X++) { const d = Math.abs(X - 7.5); if (d > w) { S.set(X, y + j, 30, 18, 12, 0); continue; } const page = j === h - 1 || d > w - 1; S.set(X, y + j, page ? 200 : c[0] - d * 4, page ? 186 : c[1] - d * 4, page ? 150 : c[2] - d * 4); }
    y += h;
  }
  return S.done();
}

// ---------------------------------------------------------------- 10 The Frozen Cloister: snow on flagstones, a frosted arcade
function snowFloor() {
  const S = surface(192, 64), R = rng(1001);
  stones(S.img, 0, 0, 192, 64, { rowH: 8, minW: 12, maxW: 22, base: [90, 96, 110], jitter: 8, mortar: [50, 54, 66], seed: 1002 });
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) {
    const drift = Math.sin(X * 0.07 + y * 0.2) + Math.sin(X * 0.21 - y * 0.13) * 0.6 + (Math.abs(X - 96) < 12 ? -1.2 : 0.4);
    if (drift > 0.15 + R() * 0.3) { const hl = R() < 0.04 ? 30 : 0, n = (R() - 0.5) * 8; S.set(X, y, 214 + hl + n, 222 + hl + n, 236 + n); }
  }
  for (let y = 0; y < 64; y += 5) for (const X of [93 + (y % 10 ? 0 : 2), 99 - (y % 10 ? 2 : 0)]) { S.set(X, y, 150, 160, 180); S.set(X + 1, y + 1, 150, 160, 180); } // footprints
  return S.done();
}
function frostArcade() { // 7 units: an open arcade, snow on the sills, icicles; the arch openings show the aurora
  const S = surface(48, 56), R = rng(1011);
  stones(S.img, 0, 0, 48, 56, { rowH: 7, minW: 8, maxW: 14, base: [96, 104, 120], jitter: 10, mortar: [48, 54, 70], seed: 1012 });
  for (let y = 10; y < 44; y++) for (let X = 10; X < 38; X++) { const top = 10 + Math.pow(Math.abs(X - 23.5) / 14, 2) * 12; if (y >= top) S.set(X, y, 0, 0, 0, 0); }
  for (let X = 8; X < 40; X++) for (let y = 44; y < 47; y++) S.set(X, y, 230, 236, 246); // snowy sill
  for (let X = 11; X < 37; X += 2) { const L = 2 + Math.floor(R() * 6), top = Math.ceil(10 + Math.pow(Math.abs(X - 23.5) / 14, 2) * 12); for (let j = 0; j < L; j++) S.set(X, top + j, 190, 220, 250, 230 - j * 20); } // icicles
  for (let X = 0; X < 48; X++) for (let y = 0; y < 3; y++) S.set(X, y, 226, 232, 244); // snow on top
  return S.done();
}
function iceCol() { const S = surface(16, 56), R = rng(1021); col(S, 56, [120, 132, 152], R, { band: 14, bandCol: [200, 220, 240] }); for (let y = 0; y < 56; y++) if (R() < 0.3) tint(S, 6 + Math.floor(R() * 4), y, [40, 50, 60]); return S.done(); }

// ---------------------------------------------------------------- 11 The Saints' Mine: rails over packed earth, rock and timber
function mineFloor() {
  const S = surface(192, 64), R = rng(1101);
  fill(S, [62, 50, 40], R, 16);
  for (let k = 0; k < 120; k++) S.set(R() * 192, R() * 64, 90, 82, 76); // gravel
  for (let y = 0; y < 64; y++) {
    if (y % 8 < 3) for (let X = 84; X < 108; X++) { const n = (R() - 0.5) * 8; S.set(X, y, 74 + n, 52 + n, 34 + n); } // sleepers
    for (const X of [88, 89, 102, 103]) S.set(X, y, X % 2 ? 110 : 150, X % 2 ? 100 : 136, X % 2 ? 96 : 126); // rails
  }
  return S.done();
}
function mineWall() { // 6 units: raw rock, a timber frame, and a seam of glowing relics
  const S = surface(48, 48), R = rng(1111);
  for (let y = 0; y < 48; y++) for (let X = 0; X < 48; X++) { const f = Math.sin(X * 0.4 + y * 0.15) + Math.sin(y * 0.5 - X * 0.2), n = (R() - 0.5) * 12; S.set(X, y, 58 + f * 10 + n, 50 + f * 9 + n, 46 + f * 8 + n); }
  for (let k = 0; k < 7; k++) { const x0 = 14 + R() * 20, y0 = 18 + R() * 12; S.set(x0, y0, 255, 230, 140); S.set(x0 + 1, y0, 220, 170, 80); S.set(x0, y0 + 1, 200, 140, 60); } // relic seam
  for (let y = 0; y < 48; y++) for (const [X, d] of [[0, 10], [1, 20], [2, 6], [45, 6], [46, 20], [47, -10]]) S.set(X, y, 100 + d, 70 + d, 40 + d * 0.5); // posts
  for (let X = 0; X < 48; X++) for (let y = 0; y < 4; y++) S.set(X, y, 110 - y * 12, 78 - y * 10, 44 - y * 6); // lintel
  return S.done();
}
function mineCeil() { const S = surface(192, 48), R = rng(1121); for (let y = 0; y < 48; y++) for (let X = 0; X < 192; X++) { const f = Math.sin(X * 0.3 + y * 0.4), n = (R() - 0.5) * 12; S.set(X, y, 44 + f * 8 + n, 38 + f * 7 + n, 34 + f * 6 + n); } for (let X = 0; X < 192; X++) for (let y = 0; y < 4; y++) S.set(X, y, 96 - y * 10, 66 - y * 8, 38); return S.done(); }

// ---------------------------------------------------------------- 12 The Abattoir: drained tiles, white tile walls, rusted beams
function killFloor() {
  const S = surface(192, 64), R = rng(1201);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) { const g = X % 6 === 0 || y % 6 === 0, n = (R() - 0.5) * 8; S.set(X, y, g ? 70 : 150 + n, g ? 60 : 146 + n, g ? 56 : 138 + n); }
  for (let y = 0; y < 64; y++) for (let X = 90; X < 102; X++) { const bar = (X - 90) % 3 === 0; S.set(X, y, bar ? 60 : 16, bar ? 56 : 10, bar ? 54 : 10); } // drain channel
  for (let k = 0; k < 16; k++) { const cx = R() * 192, cy = R() * 64, r = 2 + R() * 6; for (let y = -r; y <= r; y++) for (let X = -r * 2; X <= r * 2; X++) if ((X * X) / 4 + y * y < r * r && R() < 0.85) S.set((cx + X + 192) % 192, (cy + y + 64) % 64, 110 + R() * 20, 14, 16); } // blood
  return S.done();
}
function tileWall() { // 8 units: white tiles to shoulder height, grimy plaster above, a rail of hooks
  const S = surface(48, 64), R = rng(1211);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 48; X++) {
    const n = (R() - 0.5) * 8;
    if (y < 30) S.set(X, y, 104 + n, 96 + n, 84 + n);
    else { const g = X % 6 === 0 || y % 4 === 0; S.set(X, y, g ? 120 : 196 + n, g ? 116 : 194 + n, g ? 106 : 184 + n); }
  }
  for (let k = 0; k < 18; k++) { let X = Math.floor(R() * 48), y = 30 + Math.floor(R() * 6); const L = 4 + R() * 20; for (let j = 0; j < L; j++) S.set(X, y + j, 130 + R() * 20, 20, 20); } // runs
  for (let X = 0; X < 48; X++) S.set(X, 22, 90, 70, 60); for (const X of [8, 24, 40]) for (let j = 0; j < 4; j++) S.set(X + (j > 2 ? 1 : 0), 23 + j, 140, 130, 120); // hook rail
  return S.done();
}
function beamCeil() { const S = surface(192, 48), R = rng(1221); fill(S, [40, 34, 32], R, 8); for (let X = 0; X < 192; X++) for (let y = 0; y < 48; y++) if (y % 24 < 5) S.set(X, y, 110 - (y % 24) * 8, 58 - (y % 24) * 4, 40); return S.done(); }
function girder() { const S = surface(16, 64), R = rng(1231); for (let y = 0; y < 64; y++) for (let X = 0; X < 16; X++) { const flange = X < 3 || X > 12, web = X > 6 && X < 9, n = (R() - 0.5) * 10, rust = R() < 0.15 ? 30 : 0; if (!flange && !web) { S.set(X, y, 30, 24, 22); continue; } S.set(X, y, 96 + rust + n, 66 + n, 54 + n); if (flange && y % 8 === 4 && (X === 1 || X === 14)) S.set(X, y, 150, 130, 110); } return S.done(); }

// ---------------------------------------------------------------- 13 The Witch Marsh: boardwalk over bog, reeds and dead trunks
function bog() {
  const S = surface(192, 64), R = rng(1301);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) { const w = Math.sin(X * 0.15 + Math.sin(y * 0.5)) + Math.sin(y * 0.7 + X * 0.03), n = (R() - 0.5) * 6, slick = w > 1.3 ? 26 : 0; S.set(X, y, 26 + slick * 0.6 + n, 38 + slick + n, 22 + slick * 0.4 + n); }
  for (let k = 0; k < 60; k++) { const x0 = R() * 192, y0 = R() * 64; for (let i = 0; i < 3; i++) S.set(x0 + i, y0, 50, 80, 30); } // duckweed
  for (let y = 0; y < 64; y++) for (let X = 84; X < 108; X++) { const board = Math.floor((y + (X < 96 ? 0 : 3)) / 6), seam = (y + (X < 96 ? 0 : 3)) % 6 === 0 || X === 84 || X === 107 || X === 96, n = (R() - 0.5) * 10, t = (board * 37 % 5) * 5; S.set(X, y, seam ? 20 : 78 + t + n, seam ? 16 : 62 + t + n, seam ? 12 : 44 + n); }
  return S.done();
}
function reeds() { // 5 units of reeds and rotten stakes, ragged against the sky
  const S = surface(48, 40), R = rng(1311);
  for (let X = 0; X < 48; X++) for (let y = 0; y < 40; y++) S.set(X, y, 0, 0, 0, 0);
  for (let k = 0; k < 70; k++) { const X = Math.floor(R() * 48), top = 4 + Math.floor(R() * 24), c = R() < 0.5 ? [60, 70, 34] : [86, 80, 44]; for (let y = top; y < 40; y++) S.set(X, y, c[0] + (R() - 0.5) * 10, c[1] + (R() - 0.5) * 10, c[2]); if (R() < 0.4) for (let j = 0; j < 3; j++) S.set(X, top + j, 70, 44, 24); }
  for (const X0 of [6, 30]) for (let y = 2; y < 40; y++) for (let i = 0; i < 3; i++) S.set(X0 + i, y, 50 + i * 12, 40 + i * 8, 30); // stakes
  for (let X = 0; X < 48; X++) for (let y = 34; y < 40; y++) S.set(X, y, 24, 30, 18); // mud bank
  return S.done();
}

// ---------------------------------------------------------------- 14 The Mirror Gallery: violet marble, cracked mirrors in gilt frames
function violetMarble() {
  const S = surface(192, 64), R = rng(1401);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) { const tile = (Math.floor(X / 16) + Math.floor(y / 16)) % 2, n = (R() - 0.5) * 6, vein = Math.abs(Math.sin(X * 0.17 - y * 0.29 + Math.sin(y * 0.07) * 3)) < 0.05; S.set(X, y, vein ? 150 : tile ? 58 + n : 22 + n, vein ? 120 : tile ? 38 + n : 16 + n, vein ? 180 : tile ? 80 + n : 34 + n); }
  for (let k = 0; k < 40; k++) { const x0 = R() * 192, y0 = R() * 64; S.set(x0, y0, 220, 210, 255); S.set(x0 + 1, y0 + 1, 160, 150, 210); } // glass shards
  return S.done();
}
function mirrors() { // 12 units: a tall mirror per bay, reflecting the gallery back as a pale gradient, cracked
  const S = surface(48, 96), R = rng(1411);
  fill(S, [40, 22, 46], R, 8);
  for (let y = 10; y < 84; y++) for (let X = 8; X < 40; X++) {
    const fr = X < 11 || X > 36 || y < 13 || y > 80;
    if (fr) { const sh = X < 11 || y < 13 ? 30 : -20; S.set(X, y, 190 + sh, 150 + sh, 60 + sh * 0.5); continue; }
    const g = (y - 13) / 67, sheen = Math.abs(X - y * 0.4 - 10) < 2 ? 50 : 0;
    S.set(X, y, 70 + g * 60 + sheen, 60 + g * 40 + sheen, 110 + g * 50 + sheen);
  }
  const cx = 18 + R() * 12, cy = 30 + R() * 30; // a crack star
  for (let a = 0; a < 7; a++) { const ang = a / 7 * Math.PI * 2 + R(), L = 6 + R() * 16; for (let i = 0; i < L; i++) { const X = Math.round(cx + Math.cos(ang) * i), y = Math.round(cy + Math.sin(ang) * i); if (X > 11 && X < 37 && y > 13 && y < 80) S.set(X, y, 230, 220, 255); } }
  for (let X = 0; X < 48; X++) for (let y = 86; y < 96; y++) S.set(X, y, 30, 18, 34); // dado
  return S.done();
}
function giltCol() { const S = surface(16, 96), R = rng(1421); col(S, 96, [70, 40, 80], R, { band: 24, bandCol: [210, 168, 70] }); for (let y = 0; y < 96; y++) S.set(7, y, 190, 150, 60); return S.done(); }
function coffer() { const S = surface(192, 48), R = rng(1431); for (let y = 0; y < 48; y++) for (let X = 0; X < 192; X++) { const g = X % 24 < 3 || y % 24 < 3, n = (R() - 0.5) * 6; S.set(X, y, g ? 120 : 30 + n, g ? 90 : 18 + n, g ? 50 : 36 + n); } return S.done(); }

// ---------------------------------------------------------------- 15 The Thorn Garden: gravel path, petals, thorn hedges with black roses
function gardenPath() {
  const S = surface(192, 64), R = rng(1501);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) { const path = Math.abs(X - 96) < 14, n = (R() - 0.5) * 18; if (path) S.set(X, y, 104 + n, 96 + n, 88 + n); else S.set(X, y, 30 + n * 0.5, 52 + n, 26 + n * 0.5); }
  for (let k = 0; k < 220; k++) { const X = R() * 192, y = R() * 64; if (Math.abs(X - 96) < 14) S.set(X, y, 70, 64, 60); else S.set(X, y, 40, 76, 34); }
  for (let k = 0; k < 40; k++) { const X = R() * 192, y = R() * 64; S.set(X, y, 150, 20, 40); S.set(X + 1, y, 110, 14, 30); } // petals
  return S.done();
}
function thornHedge() { // 5 units: a clipped hedge gone feral, thorns and black roses, ragged top
  const S = surface(48, 40), R = rng(1511);
  for (let X = 0; X < 48; X++) { const top = 2 + Math.floor(R() * 5); for (let y = 0; y < 40; y++) { if (y < top) { S.set(X, y, 0, 0, 0, 0); continue; } const n = (R() - 0.5) * 16, leaf = R() < 0.5; S.set(X, y, (leaf ? 28 : 18) + n * 0.4, (leaf ? 56 : 36) + n, (leaf ? 24 : 18) + n * 0.4); } }
  for (let k = 0; k < 40; k++) { const X = R() * 48, y = 6 + R() * 32; S.set(X, y, 150, 140, 110); } // thorns
  for (let k = 0; k < 9; k++) { const x0 = 3 + R() * 42, y0 = 8 + R() * 26; for (const [i, j, c] of [[0, 0, 40], [1, 0, 70], [0, 1, 70], [1, 1, 30], [-1, 0, 50], [0, -1, 50]]) S.set(x0 + i, y0 + j, c + 40, c * 0.1, c * 0.25); } // black roses with a red heart
  return S.done();
}

// ---------------------------------------------------------------- 16 The Bone Bridge: vertebra planks over nothing, a low railing of bones
function boneBridge() {
  const S = surface(192, 64), R = rng(1601);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) { const n = (R() - 0.5) * 4; S.set(X, y, 4 + n, 4 + n, 10 + n); } // the abyss
  for (let k = 0; k < 30; k++) S.set(R() * 192, R() * 64, 120, 130, 200); // stars far below
  for (let y = 0; y < 64; y++) for (let X = 64; X < 128; X++) {
    const disc = y % 8 < 6, d = Math.abs(X - 96), w = disc ? 30 : 22, n = (R() - 0.5) * 10;
    if (d > w) continue;
    const sh = y % 8 === 0 ? 24 : y % 8 === 5 ? -30 : 0, edge = d > w - 2 ? -40 : 0;
    S.set(X, y, 176 + sh + edge + n, 164 + sh + edge + n, 132 + sh + edge + n);
  }
  return S.done();
}
function boneRail() { // 2 units: posts of femurs with a rail of ribs; mostly open to the sky
  const S = surface(48, 16), R = rng(1611);
  for (let X = 0; X < 48; X++) for (let y = 0; y < 16; y++) S.set(X, y, 0, 0, 0, 0);
  for (let X = 0; X < 48; X++) for (let y = 2; y < 5; y++) { const n = (R() - 0.5) * 10; S.set(X, y, 190 + n - (y - 2) * 20, 178 + n - (y - 2) * 20, 142 + n); }
  for (const X0 of [2, 18, 34]) for (let y = 0; y < 16; y++) for (let i = 0; i < 4; i++) { const knob = y < 2 || y > 13; if (!knob && (i === 0 || i === 3)) continue; S.set(X0 + i, y, 200 - i * 14, 188 - i * 14, 150 - i * 10); }
  return S.done();
}

// ---------------------------------------------------------------- 17 The Salt Flats: cracked white crust
function saltCrust() {
  const S = surface(192, 64), R = rng(1701);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) { const n = (R() - 0.5) * 10; S.set(X, y, 214 + n, 208 + n, 196 + n); }
  const pts = Array.from({ length: 34 }, () => [R() * 192, R() * 64]);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) { // ridges where two cells meet
    let a = 1e9, b = 1e9; for (const [px, py] of pts) { const dx = Math.min(Math.abs(X - px), 192 - Math.abs(X - px)), dy = Math.min(Math.abs(y - py), 64 - Math.abs(y - py)), d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    if (Math.sqrt(b) - Math.sqrt(a) < 1.1) S.set(X, y, 150, 138, 120);
  }
  for (let y = 0; y < 64; y++) for (let X = 92; X < 100; X++) if (R() < 0.3) S.set(X, y, 180, 170, 150); // the pilgrims' track
  return S.done();
}

// ---------------------------------------------------------------- 18 The Hive of Wax: amber comb, walls of melted candles
function combFloor() {
  const S = surface(192, 64), R = rng(1801);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) {
    const row = Math.floor(y / 6), xo = X + (row % 2) * 4, cx = xo % 8, cy = y % 6, edge = cx === 0 || cy === 0 || (cy === 1 && (cx === 1 || cx === 7)), n = (R() - 0.5) * 8;
    if (edge) S.set(X, y, 90, 54, 14); else { const fillc = ((Math.floor(xo / 8) * 7 + row * 3) % 5) < 2; S.set(X, y, (fillc ? 220 : 160) + n, (fillc ? 140 : 96) + n, (fillc ? 30 : 30) + n); }
  }
  return S.done();
}
function waxWall() { // 10 units: tiers of candles melted into each other, drips, wicks burning
  const S = surface(48, 80), R = rng(1811);
  fill(S, [176, 146, 104], R, 10);
  for (let k = 0; k < 28; k++) { const X = Math.floor(R() * 48), top = Math.floor(R() * 70), w = 2 + Math.floor(R() * 3), L = 6 + Math.floor(R() * 20); for (let i = 0; i < w; i++) for (let j = 0; j < L && top + j < 80; j++) S.set(X + i, top + j, 232 - i * 18, 214 - i * 18, 170 - i * 14); if (R() < 0.6) { S.set(X + 1, top - 1, 40, 30, 20); S.set(X + 1, top - 2, 255, 220, 120); S.set(X + 1, top - 3, 255, 160, 40); } }
  for (let k = 0; k < 30; k++) { const X = Math.floor(R() * 48); let y = Math.floor(R() * 60); const L = 4 + R() * 14; for (let j = 0; j < L; j++) S.set(X, y + j, 240, 226, 190); } // drips
  return S.done();
}
function waxCol() { const S = surface(16, 80), R = rng(1821); col(S, 80, [200, 170, 120], R, { round: 4 }); for (let k = 0; k < 12; k++) { const X = 2 + Math.floor(R() * 12), y = Math.floor(R() * 70); for (let j = 0; j < 8; j++) S.set(X, y + j, 236, 220, 180); } return S.done(); }
function combCeil() { const S = surface(192, 48), R = rng(1831); for (let y = 0; y < 48; y++) for (let X = 0; X < 192; X++) { const row = Math.floor(y / 6), xo = X + (row % 2) * 4, e = xo % 8 === 0 || y % 6 === 0, n = (R() - 0.5) * 6; S.set(X, y, e ? 70 : 130 + n, e ? 40 : 80 + n, e ? 10 : 24); } return S.done(); }

// ---------------------------------------------------------------- 19 The Inquisitor's Hall: studded slabs, cold blue windows, iron bands
function slabFloor() {
  const S = surface(192, 64), R = rng(1901);
  stones(S.img, 0, 0, 192, 64, { rowH: 16, minW: 16, maxW: 26, base: [66, 66, 74], jitter: 8, mortar: [24, 24, 30], seed: 1902 });
  for (let y = 4; y < 64; y += 8) for (let X = 4; X < 192; X += 12) { S.set(X, y, 150, 150, 160); S.set(X + 1, y + 1, 50, 50, 60); } // iron studs
  for (let y = 0; y < 64; y++) for (let X = 88; X < 104; X++) if ((X === 88 || X === 103)) S.set(X, y, 100, 90, 70); else if (y % 4 === 0) S.set(X, y, 40, 36, 40); // grated channel
  return S.done();
}
function inqWall() { // 14 units: dark ashlar with a tall lancet window of cold blue glass and chains hung below
  const S = surface(48, 112), R = rng(1911);
  stones(S.img, 0, 0, 48, 112, { rowH: 8, minW: 10, maxW: 18, base: [54, 54, 64], jitter: 8, mortar: [20, 20, 26], seed: 1912 });
  for (let y = 10; y < 70; y++) for (let X = 16; X < 32; X++) { if (y < 20 && Math.abs(X - 23.5) > (y - 10) * 0.8) continue; const lead = (X - 16) % 4 === 0 || (y - 10) % 9 === 0, n = (R() - 0.5) * 30; S.set(X, y, lead ? 16 : 60 + n, lead ? 18 : 120 + n, lead ? 24 : 210 + n * 0.5); }
  for (const X of [8, 40]) for (let y = 74; y < 100; y++) { const link = y % 3 === 0; S.set(X, y, link ? 120 : 80, link ? 116 : 76, link ? 120 : 80); }
  return S.done();
}
function ironCol() { const S = surface(16, 112), R = rng(1921); col(S, 112, [70, 70, 80], R, { band: 16, bandCol: [40, 40, 46] }); return S.done(); }
function inqVault() { const S = surface(192, 48); stones(S.img, 0, 0, 192, 48, { rowH: 8, minW: 10, maxW: 20, base: [40, 40, 50], jitter: 6, mortar: [14, 14, 20], seed: 1931 }); return S.done(); }

// ---------------------------------------------------------------- 20 The Gate of Hell: obsidian causeway veined with fire, a fence of spikes
function obsidian() {
  const S = surface(192, 64), R = rng(2001);
  for (let y = 0; y < 64; y++) for (let X = 0; X < 192; X++) { const n = (R() - 0.5) * 10, gl = Math.abs(Math.sin(X * 0.21 + y * 0.6)) > 0.97 ? 40 : 0; S.set(X, y, 20 + n + gl * 0.6, 14 + n + gl * 0.5, 24 + n + gl); }
  for (let k = 0; k < 22; k++) { let X = R() * 192, y = R() * 64; for (let i = 0; i < 18; i++) { X += (R() - 0.5) * 3; y += 1; const hot = R() < 0.5; S.set((X + 192) % 192, y % 64, hot ? 255 : 200, hot ? 140 : 60, hot ? 30 : 10); } } // lava veins
  return S.done();
}
function spikes() { // 6 units: a palisade of obsidian spikes, glowing at the roots
  const S = surface(48, 48), R = rng(2011);
  for (let X = 0; X < 48; X++) { const i = X % 8, top = 2 + Math.abs(i - 3.5) * 5 + ((Math.floor(X / 8) % 2) * 8); for (let y = 0; y < 48; y++) { if (y < top) { S.set(X, y, 0, 0, 0, 0); continue; } const sh = i < 3 ? 26 : i > 5 ? -10 : 0, n = (R() - 0.5) * 8, glow = y > 40 ? (y - 40) * 18 : 0; S.set(X, y, 28 + sh + n + glow, 18 + sh * 0.6 + n + glow * 0.35, 36 + sh + n); } }
  return S.done();
}
function obelisk() { const S = surface(16, 72), R = rng(2021); for (let y = 0; y < 72; y++) for (let X = 0; X < 16; X++) { const w = 3 + y / 72 * 5; if (Math.abs(X - 7.5) > w) { S.set(X, y, 0, 0, 0, 0); continue; } const r = -Math.abs(X - 7.5) * 6, n = (R() - 0.5) * 8, rune = X === 7 && y % 9 < 4 && y > 8; S.set(X, y, rune ? 255 : 34 + r + n, rune ? 90 : 24 + r + n, rune ? 30 : 44 + r + n); } return S.done(); }

function dim(c, k, t = [1, 1, 1]) {
  const x = c.getContext('2d'), im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = cl(d[i] * k * t[0]); d[i + 1] = cl(d[i + 1] * k * t[1]); d[i + 2] = cl(d[i + 2] * k * t[2]); }
  x.putImageData(im, 0, 0); return c;
}

const BUILD = {
  wardTiles: () => dim(wardTiles(), 0.7), wardWall: () => dim(wardWall(), 0.55, [0.92, 1, 0.88]), wardVault: () => dim(wardVault(), 0.5), wardCol: () => dim(wardCol(), 0.6),
  parquet: () => dim(parquet(), 0.8), bookshelf: () => dim(bookshelf(), 0.75), bookCol: () => dim(bookCol(), 0.8),
  snowFloor: () => dim(snowFloor(), 0.78, [0.9, 0.95, 1]), frostArcade: () => dim(frostArcade(), 0.7, [0.9, 0.95, 1]), iceCol: () => dim(iceCol(), 0.7),
  mineFloor: () => mineFloor(), mineWall: () => mineWall(), mineCeil: () => dim(mineCeil(), 0.8), post: null,
  killFloor: () => dim(killFloor(), 0.72), tileWall: () => dim(tileWall(), 0.6, [1, 0.94, 0.92]), beamCeil: () => beamCeil(), girder: () => dim(girder(), 0.8),
  bog: () => bog(), reeds: () => reeds(),
  violetMarble: () => violetMarble(), mirrors: () => dim(mirrors(), 0.8), giltCol: () => dim(giltCol(), 0.8), coffer: () => coffer(),
  gardenPath: () => dim(gardenPath(), 0.8), thornHedge: () => thornHedge(),
  boneBridge: () => dim(boneBridge(), 0.75), boneRail: () => dim(boneRail(), 0.7),
  saltCrust: () => dim(saltCrust(), 0.8, [1, 0.98, 0.95]),
  combFloor: () => dim(combFloor(), 0.7), waxWall: () => dim(waxWall(), 0.62), waxCol: () => dim(waxCol(), 0.66), combCeil: () => dim(combCeil(), 0.6),
  slabFloor: () => slabFloor(), inqWall: () => inqWall(), ironCol: () => ironCol(), inqVault: () => inqVault(),
  obsidian: () => obsidian(), spikes: () => spikes(), obelisk: () => obelisk(),
};
export const STAGE_TEX_NAMES = Object.keys(BUILD).filter((k) => BUILD[k]);

// Add to `tex` whatever textures of the stage `S` are missing (built once, then kept for the session).
export function stageTextures(tex, S) {
  for (const k of ['floor', 'wall', 'ceil', 'pillar']) { const n = S && S[k]; if (n && !tex[n] && BUILD[n]) tex[n] = BUILD[n](); }
  return tex;
}
