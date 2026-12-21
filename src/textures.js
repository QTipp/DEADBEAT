// DEADBEAT — procedural pixel-art textures (generated at load, original).
// Floor: 192 px = 24 world units across (8 px per unit), 64 px = 8 units deep, repeating along the rail.
// Wall: 48 px = one 6-unit bay with a lancet window, 104 px = 13 units tall.

export function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function px(img, x, y, r, g, b, a = 255) { const i = (y * img.width + x) * 4; img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = a; }
const cl = (v) => Math.max(0, Math.min(255, v | 0));

// Irregular stone slabs: rows of slabs with random widths, mortar, bevel light, grain, cracks.
export function stones(img, x0, y0, w, h, { rowH = 16, minW = 14, maxW = 30, base = [92, 80, 70], jitter = 18, mortar = [34, 28, 26], seed = 1, wrap = true }) {
  const R = rng(seed);
  for (let ry = 0; ry < h; ry += rowH) {
    let x = Math.floor(R() * maxW) - maxW;
    while (x < w) {
      const sw = minW + Math.floor(R() * (maxW - minW));
      const j = (R() - 0.5) * jitter * 2, warm = R() * 10;
      for (let yy = 0; yy < rowH && ry + yy < h; yy++) for (let xx = 0; xx < sw; xx++) {
        let X = x + xx; if (wrap) X = ((X % w) + w) % w; else if (X < 0 || X >= w) continue;
        const Y = ry + yy;
        const edge = yy === 0 || xx === 0;
        const shade = yy === 1 || xx === 1 ? 14 : yy === rowH - 1 || xx === sw - 1 ? -16 : 0;
        const n = (R() - 0.5) * 16;
        if (edge) px(img, x0 + X, y0 + Y, ...mortar);
        else px(img, x0 + X, y0 + Y, cl(base[0] + j + warm + shade + n), cl(base[1] + j + shade + n), cl(base[2] + j - warm * 0.5 + shade + n));
      }
      if (R() < 0.35) { // crack
        let cx = x + 3 + Math.floor(R() * (sw - 6)), cy = ry + 2;
        for (let k = 0; k < rowH - 3; k++) { cx += Math.round((R() - 0.5) * 2); let X = wrap ? ((cx % w) + w) % w : cx; if (X >= 0 && X < w) px(img, x0 + X, y0 + cy + k, mortar[0] + 6, mortar[1] + 4, mortar[2] + 4); }
      }
      x += sw;
    }
  }
}

export function makeTextures() {
  const T = {};
  // ---- nave floor with a crimson runner and gold trim down the middle
  {
    const c = canvas(192, 64), x = c.getContext('2d'), img = x.createImageData(192, 64);
    stones(img, 0, 0, 192, 64, { rowH: 16, minW: 12, maxW: 28, base: [96, 84, 74], seed: 7 });
    const R = rng(3);
    for (let y = 0; y < 64; y++) for (let X = 86; X < 106; X++) {
      const trim = X === 87 || X === 104, edge = X === 86 || X === 105;
      const motif = ((y % 16 === 8) && Math.abs(X - 96) < 4) || ((y % 16 === 7 || y % 16 === 9) && Math.abs(X - 96) < 2);
      const n = (R() - 0.5) * 10;
      if (edge) px(img, X, y, 30, 18, 14);
      else if (trim || motif) px(img, X, y, cl(176 + n), cl(132 + n), cl(52 + n));
      else px(img, X, y, cl(78 + n), cl(14 + n * 0.3), cl(30 + n * 0.5));
    }
    x.putImageData(img, 0, 0); T.floor = c;
  }
  // ---- hell floor: basalt with glowing veins
  {
    const c = canvas(192, 64), x = c.getContext('2d'), img = x.createImageData(192, 64);
    stones(img, 0, 0, 192, 64, { rowH: 21, minW: 18, maxW: 40, base: [46, 34, 32], jitter: 10, mortar: [255, 110, 20], seed: 11 });
    x.putImageData(img, 0, 0); T.hell = c;
  }
  // ---- wall bay: ashlar blocks, plinth, lancet window with stained glass
  {
    const W = 48, H = 104, c = canvas(W, H), x = c.getContext('2d'), img = x.createImageData(W, H);
    stones(img, 0, 0, W, H, { rowH: 8, minW: 10, maxW: 18, base: [88, 76, 70], seed: 21 });
    for (let y = 92; y < H; y++) for (let X = 0; X < W; X++) px(img, X, y, y === 92 ? 120 : 52, y === 92 ? 104 : 44, y === 92 ? 92 : 42);
    x.putImageData(img, 0, 0);
    // window (stained glass) — y 20..74 in texels (13 units tall: y=0 is the top)
    const glass = ['#b0162e', '#1d3fa8', '#d8901c', '#5a1c8c', '#b0162e', '#1d8a8a'];
    const wx = 17, ww = 14, top = 18, bot = 76;
    x.fillStyle = '#2a2220'; x.beginPath(); x.moveTo(wx - 2, bot + 2); x.lineTo(wx - 2, top + 12); x.quadraticCurveTo(wx - 2, top - 2, wx + ww / 2, top - 4); x.quadraticCurveTo(wx + ww + 2, top - 2, wx + ww + 2, top + 12); x.lineTo(wx + ww + 2, bot + 2); x.fill();
    const R = rng(5);
    for (let y = top; y < bot; y += 5) for (let X = wx; X < wx + ww; X += 4) {
      const inArch = y > top + 10 || Math.abs(X + 2 - (wx + ww / 2)) < (y - top + 2) * 0.7;
      if (!inArch) continue;
      x.fillStyle = glass[Math.floor(R() * glass.length)]; x.fillRect(X, y, 3, 4);
    }
    x.fillStyle = '#e8c070'; x.fillRect(wx + ww / 2 - 2, top + 22, 4, 4); // rose in the glass
    T.wall = c;
  }
  // ---- fluted pillar
  {
    const W = 16, H = 104, c = canvas(W, H), x = c.getContext('2d'), img = x.createImageData(W, H);
    const R = rng(9);
    for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) {
      const flute = X % 4; const shade = flute === 0 ? -22 : flute === 1 ? 16 : flute === 2 ? 6 : -6;
      const round = -Math.abs(X - 7.5) * 4;
      const n = (R() - 0.5) * 12;
      let r = 112 + shade + round + n, g = 100 + shade + round + n, b = 92 + shade + round + n;
      if (y < 8 || (y > 14 && y < 18)) { r += 18; g += 14; b += 8; } // capital mouldings
      if (y > 94) { r -= 20; g -= 20; b -= 20; }
      px(img, X, y, cl(r), cl(g), cl(b));
    }
    x.putImageData(img, 0, 0); T.pillar = c;
  }
  // ---- vaulted ceiling: one 6-unit bay (48 px deep) by 24 units (192 px) across, transverse rib + diagonal ribs
  {
    const c = canvas(192, 48), x = c.getContext('2d'), img = x.createImageData(192, 48);
    stones(img, 0, 0, 192, 48, { rowH: 6, minW: 8, maxW: 16, base: [62, 54, 52], jitter: 10, mortar: [24, 20, 20], seed: 31 });
    x.putImageData(img, 0, 0);
    x.fillStyle = '#8a7a6c'; x.fillRect(0, 0, 192, 3); x.fillStyle = '#2a2220'; x.fillRect(0, 3, 192, 1);
    x.strokeStyle = '#7a6a5e'; x.lineWidth = 2; x.beginPath(); x.moveTo(52, 0); x.lineTo(140, 48); x.moveTo(140, 0); x.lineTo(52, 48); x.stroke();
    x.fillStyle = '#c8a040'; x.fillRect(93, 21, 6, 6); x.fillStyle = '#5a1010'; x.fillRect(95, 23, 2, 2); // boss stone
    T.ceil = c;
  }
  // ---- hanging banner: crimson cloth, gold border and skull sigil, ragged hem
  {
    const W = 16, H = 48, c = canvas(W, H), x = c.getContext('2d'), img = x.createImageData(W, H);
    const R = rng(41);
    for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) {
      const hem = y > 40 && ((X + (y > 44 ? 2 : 0)) % 4 < 2 ? y > 44 : false);
      if (y > 44 && (X % 4 === 1 || X % 4 === 2)) continue; // tattered tails
      const border = X === 1 || X === W - 2 || y === 2;
      const fold = (X % 5 === 0 ? -18 : X % 5 === 2 ? 10 : 0);
      const n = (R() - 0.5) * 12;
      if (y < 2) px(img, X, y, 60, 50, 40);
      else if (border) px(img, X, y, cl(190 + n), cl(140 + n), cl(50 + n));
      else if (!hem) px(img, X, y, cl(120 + fold + n), cl(14 + fold * 0.3 + n * 0.3), cl(24 + n * 0.4));
    }
    x.putImageData(img, 0, 0);
    x.fillStyle = '#e0c060'; x.fillRect(5, 12, 6, 5); x.fillRect(6, 17, 4, 2); x.fillStyle = '#3a0808'; x.fillRect(6, 14, 1, 1); x.fillRect(9, 14, 1, 1); // skull sigil
    x.fillStyle = '#e0c060'; x.fillRect(7, 22, 2, 12); x.fillRect(4, 26, 8, 2); // sword
    T.banner = c;
  }
  // Stage-one industrial gothic treatment, baked once; no extra runtime draws.
  const rect = (ctx, color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x,y,w,h); };
  const brass = '#a17b42', shadow = '#211a20', iron = '#48434a', edge = '#777079';
  const floor = T.floor.getContext('2d');
  for (let y=0;y<64;y+=16) for (const x of [72,108]) {
    rect(floor,shadow,x,y,12,16); rect(floor,iron,x+1,y+1,10,14);
    for(let k=3;k<14;k+=3) rect(floor,shadow,x+2,y+k,8,1);
    rect(floor,brass,x+1,y+1,1,1); rect(floor,brass,x+10,y+14,1,1);
  }
  const wall=T.wall.getContext('2d');
  for(const x of [2,38]) {
    rect(wall,shadow,x,0,8,104); rect(wall,iron,x+1,0,6,104); rect(wall,edge,x+1,0,1,104);
    for(let y=4;y<104;y+=12) { rect(wall,shadow,x,y,8,3); rect(wall,brass,x+1,y,6,1); rect(wall,brass,x+3,y+1,2,1); }
  }
  for(let y=24;y<76;y+=8) { rect(wall,'#35151b',18,y,12,2); rect(wall,'#c47b45',23,y,2,2); }
  const pillar=T.pillar.getContext('2d');
  for(let y=8;y<104;y+=24) { rect(pillar,shadow,0,y,16,5); rect(pillar,brass,0,y,16,1); rect(pillar,iron,1,y+1,14,3); for(const x of [3,11]) rect(pillar,brass,x,y+2,2,1); }
  const ceil=T.ceil.getContext('2d');
  for(const x of [48,140]) { rect(ceil,shadow,x,0,4,48); rect(ceil,brass,x,0,1,48); }
  return T;
}

// Pixel-art pistols, drawn once at low resolution then scaled with nearest-neighbour.
export function makeGuns() {
  const G = {};
  // WIDOW: long black-iron revolver with brass fittings and a bone grip
  {
    const c = canvas(40, 96), x = c.getContext('2d');
    const r = (col, X, Y, w, h) => { x.fillStyle = col; x.fillRect(X, Y, w, h); };
    r('#d9cdb4', 15, 60, 13, 30); r('#b8a88c', 24, 60, 4, 30); r('#efe6d2', 16, 62, 3, 24); // bone grip
    r('#c8a040', 14, 56, 16, 5); r('#8a6a20', 14, 60, 16, 1); // brass frame band
    r('#2c2628', 12, 38, 18, 20); r('#4a4246', 13, 39, 4, 18); // frame
    r('#3a3436', 10, 40, 22, 14); r('#5a5256', 11, 41, 20, 3); r('#1a1617', 10, 47, 22, 2); r('#1a1617', 10, 51, 22, 1); // cylinder
    r('#232022', 15, 4, 9, 36); r('#4a4246', 16, 4, 2, 36); r('#141213', 22, 4, 2, 36); // barrel
    r('#232022', 13, 30, 13, 8); r('#c8a040', 14, 2, 11, 3); r('#e0c060', 15, 2, 4, 1); // ejector + brass muzzle crown
    r('#c01828', 25, 54, 3, 3); r('#ff6070', 25, 54, 1, 1); // garnet
    r('#141213', 18, 0, 3, 3); // front sight
    G.L = c;
  }
  // HYMNAL: chunky silver autopistol, engraved slide, gilded trim, sapphire inlay
  {
    const c = canvas(40, 96), x = c.getContext('2d');
    const r = (col, X, Y, w, h) => { x.fillStyle = col; x.fillRect(X, Y, w, h); };
    r('#3a261a', 12, 58, 15, 32); r('#5a3a26', 13, 60, 3, 28); for (let i = 0; i < 6; i++) r('#24160e', 14, 64 + i * 4, 12, 1); // wood grip
    r('#c8a040', 11, 54, 18, 5); r('#f0d070', 12, 54, 6, 1);
    r('#9a9aa6', 9, 6, 22, 50); r('#d8d8e4', 10, 7, 4, 48); r('#5c5c68', 27, 6, 4, 50); // slide
    for (let i = 0; i < 9; i++) r('#6e6e7a', 11, 12 + i * 5, 16, 1); // engraving
    r('#c8a040', 9, 4, 22, 3); r('#f0d070', 10, 4, 8, 1); // gilded muzzle
    r('#1c1c22', 17, 1, 6, 4); // bore
    r('#2a5ad8', 22, 46, 4, 4); r('#9ac0ff', 22, 46, 1, 1); // sapphire
    G.R = c;
  }
  return G;
}
