// DEADBEAT — HUD pixel art (original code and art): the multiplier crest, the Rampage medallion and its live fire,
// the health / Rage bar housings and fills, ribbons, and the soft glows the HUD used to build every frame.
// Everything is drawn once, at art resolution, through the same pixel pipeline as the sprites (src/pixel.js), and the
// HUD draws it scaled up with nearest-neighbour sampling: one drawImage per piece, no per-frame gradients or shadows.
// The only thing animated in code is the medallion's fire: a small cellular fire (a few thousand cells, 30 steps a
// second) written with one putImageData into a canvas the size of the medallion's art.
import { Pix, ramp as rampOf } from './pixel.js?v=36';
import { flame as rampFlame } from './effects.js?v=102';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const arc = (cx, cy, rx, ry, a0 = 0, a1 = TAU, n = 18) => { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return p; };
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function tint(cv, col, op = 'source-in') { const c = mk(cv.width, cv.height), x = c.getContext('2d'); x.drawImage(cv, 0, 0); x.globalCompositeOperation = op; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return c; }
function flipX(cv) { const c = mk(cv.width, cv.height), x = c.getContext('2d'); x.translate(cv.width, 0); x.scale(-1, 1); x.drawImage(cv, 0, 0); return c; }
// A soft round glow, baked once (the HUD only changes its alpha).
function glowSprite(rgb, size = 96, inner = 0.15) {
  const c = mk(size, size), x = c.getContext('2d'), m = size / 2, g = x.createRadialGradient(m, m, m * inner, m, m, m);
  g.addColorStop(0, `rgba(${rgb},0.9)`); g.addColorStop(0.45, `rgba(${rgb},0.35)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, size, size); return c;
}

// ---------------------------------------------------------------- numerals: bold strokes, a dark outline under them
const GLYPH = {
  x: [[[-2.4, -1.4], [2.4, 3.4]], [[-2.4, 3.4], [2.4, -1.4]]],
  1: [[[-3.2, -4.6], [0.6, -8], [0.6, 7.6]], [[-3.4, 7.6], [4.6, 7.6]]],
  2: [[...arc(0.2, -3.4, 4.3, 4.3, Math.PI * 1.06, Math.PI * 2.2, 12), [-4.4, 7.6], [5, 7.6]]],
  4: [[[2.8, 8.2], [2.8, -8], [-5, 3.8], [5.4, 3.8]]],
  8: [arc(0, -4.4, 3.5, 3.3, 0, TAU, 16), arc(0, 3.7, 4.2, 3.9, 0, TAU, 16)],
};
function numeral(P, ch, x, y, s, col, out, wOut = 5.6, wIn = 3) {
  for (const [w, c] of [[wOut, out], [wIn, col]]) for (const st of GLYPH[ch]) P.line(st.map(([a, b]) => [x + a * s, y + b * s]), w * (ch === 'x' ? 0.8 : 1), c);
}

// The "x" and the digit as one group, sized to sit inside the shield's field with even room all round and centred on
// the field's optical centre (the shield is wide at the top and narrows to a point, so a touch above its middle).
// Each glyph's box is measured from its strokes (outline included), so every tier is centred the same way.
const CREST_NUM = { cy: -1.6, digit: 1.0, x: 0.95, gap: 1.4, wOut: 5.2, wIn: 3.0 };
function glyphBox(ch, s, w) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const st of GLYPH[ch]) for (const [a, b] of st) { x0 = Math.min(x0, a * s); x1 = Math.max(x1, a * s); y0 = Math.min(y0, b * s); y1 = Math.max(y1, b * s); }
  const h = w / 2; return { x0: x0 - h, x1: x1 + h, y0: y0 - h, y1: y1 + h };
}
function crestNumber(P, m, T) {
  const N = CREST_NUM, d = glyphBox(String(m), N.digit, N.wOut), x = glyphBox('x', N.x, N.wOut * 0.8 * 0.85);
  const total = (x.x1 - x.x0) + N.gap + (d.x1 - d.x0), left = -total / 2;
  const dy = N.cy - (d.y0 + d.y1) / 2; // the digit is centred vertically; the x sits on its lower half, like a lower-case x
  const xx = left - x.x0, xy = dy + d.y1 - x.y1 - N.digit * 1.2;
  const dx = left + (x.x1 - x.x0) + N.gap - d.x0;
  numeral(P, 'x', xx, xy, N.x, T.num, T.out, N.wOut * 0.85, N.wIn * 0.85);
  numeral(P, String(m), dx, dy, N.digit, T.num, T.out, N.wOut, N.wIn);
}

// ---------------------------------------------------------------- multiplier crest
// Four tiers, one per multiplier: a cold iron shield (x1), bronze with leather bat wings and an ember (x2), gold with
// horns, wide wings and a burning crown (x4), and a white-gold hellfire crest with a spiked crown, flaming wings and a
// halo of fire (x8). The numeral is part of the art.
const TIER = {
  1: { rim: '#6c6470', field: '#2c2430', num: '#ddd0c0', out: '#0c0608!', wing: 0, bone: null, mem: null, fin: 'cross', frames: 1 },
  2: { rim: '#b87a34', field: '#5e1c14', num: '#ffdc98', out: '#140604!', wing: 0.6, bone: '#8a6440', mem: '#4c1c1c', fin: 'ember', frames: 4, glow: '255,140,40' },
  4: { rim: '#f2b434', field: '#8e1010', num: '#fff2cc', out: '#1a0402!', wing: 0.84, bone: '#d49a3a', mem: '#781818', fin: 'horns', flames: 0.75, frames: 6, glow: '255,90,20' },
  8: { rim: '#fff0c4', field: '#b8140a', num: '#ffffff!', out: '#2a0400!', wing: 1, bone: '#ffe8a8', mem: '#9a1810', fin: 'crown', flames: 1, halo: true, frames: 6, glow: '255,220,160' },
};
const FL = ['#a01808!', '#ff5a10!', '#ffb030!', '#fff0b0!']; // flame layers, outside in

function flame(P, x, y, w, len, sway, lv = 4) { // a tongue of fire standing on (x, y), in up to four nested colours
  for (let i = 0; i < lv; i++) {
    const k = 1 - i * 0.24, ww = w * k, ll = len * (1 - i * 0.2);
    P.poly([[x - ww, y], [x - ww * 0.55 + sway * 0.4, y - ll * 0.55], [x + sway, y - ll], [x + ww * 0.5 + sway * 0.5, y - ll * 0.5], [x + ww, y]], FL[i]);
  }
}
function shieldPts(i) { // a gothic heater shield with a pointed-arch top, inset by i pixels
  const R = [[0, -22], [5, -20], [10, -17.4], [14.5, -16.6], [17.5, -17.5], [18, -10], [17.6, -2], [16, 5], [12.6, 11], [7.4, 16.4], [0, 22]];
  const sx = (18 - i) / 18, sy = (22 - i) / 22;
  const half = R.map(([x, y]) => [x * sx, y * sy]);
  return [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
}
function wing(P, s, k, flap, T) { // a bat wing on side s, scale k
  const X = (x) => s * (13 + x * k), Y = (y) => y * k + flap;
  const sh = [s * 13, -6], el = [X(17), Y(-16)], wr = [X(31), Y(-11)];
  const tips = [[X(46), Y(-3)], [X(42), Y(8)], [X(32), Y(13)], [X(20), Y(12)]], base = [s * 13, 7];
  const mem = [sh, el, wr]; let prev = wr;
  for (const t of tips) { mem.push([(prev[0] + t[0]) / 2 + (wr[0] - (prev[0] + t[0]) / 2) * 0.28, (prev[1] + t[1]) / 2 + (wr[1] - (prev[1] + t[1]) / 2) * 0.28]); mem.push(t); prev = t; }
  mem.push([(prev[0] + base[0]) / 2, (prev[1] + base[1]) / 2 - 2 * k], base);
  P.poly(mem, T.mem);
  P.line([sh, el, wr], 2.6, T.bone);
  for (const t of tips) P.line([wr, t], k > 0.7 ? 1.4 : 1.1, T.bone);
  P.poly([[wr[0] - s * 1.5, wr[1]], [wr[0] + s * 1.5, wr[1] - 5 * k], [wr[0] + s * 1, wr[1] + 1]], T.bone); // thumb claw
  return tips;
}

function bakeCrest(m, f, nf) {
  const T = TIER[m], t = f / nf, w = 132, h = 72, P = new Pix(w, h, 66, 42, 1);
  seed = 99 + m * 13 + f * 7;
  if (T.halo) { P.line(arc(0, -3, 27, 26, 0, TAU, 36), 2.4, '#ff6a18!'); P.line(arc(0, -3, 27, 26, 0, TAU, 36), 1, '#ffd060!'); }
  if (T.flames) { // a wall of fire rising behind the shield
    for (let i = 0; i < 9; i++) {
      const x = -19 + i * 4.75, ph = t * TAU + i * 1.9, len = (11 + Math.abs(Math.sin(i * 2.3)) * 9 + Math.sin(ph) * 3.5) * T.flames + (T.halo ? 4 : 0);
      flame(P, x, -9, 3.2, len, Math.sin(ph * 1.3 + i) * 2.4, 3);
    }
  }
  if (T.wing) for (const s of [-1, 1]) {
    const tips = wing(P, s, T.wing, Math.sin(t * TAU) * 1.4 * T.wing, T);
    if (m === 8) for (let i = 0; i < tips.length; i++) flame(P, tips[i][0], tips[i][1] + 1.5, 2.2, 5 + Math.sin(t * TAU * 2 + i * 1.7) * 2, s * 1.2, 3);
  }
  // finial on the top of the shield
  if (T.fin === 'cross' || T.fin === 'ember') {
    P.rect(-1.5, -31, 3, 10, T.rim); P.rect(-4.5, -28, 9, 2.6, T.rim);
    if (T.fin === 'ember') flame(P, 0, -31, 2.2, 5 + Math.sin(t * TAU) * 1.6, Math.sin(t * TAU * 2) * 0.8, 3);
  } else if (T.fin === 'horns') {
    for (const s of [-1, 1]) { P.line([[s * 6, -19], [s * 10, -25], [s * 11, -30], [s * 9, -34]], 3, '#e8d6ae'); P.line([[s * 10.6, -30], [s * 9, -34]], 1.6, '#e8d6ae'); }
    flame(P, 0, -21, 3.4, 9 + Math.sin(t * TAU) * 2.5, Math.sin(t * TAU * 2) * 1.2, 4);
  } else if (T.fin === 'crown') {
    P.poly([[-11, -19], [11, -19], [12, -24], [-12, -24]], T.rim);
    for (const [x, hh] of [[-10, 6], [-5, 8.5], [0, 12], [5, 8.5], [10, 6]]) P.poly([[x - 2.2, -23.5], [x, -23.5 - hh], [x + 2.2, -23.5]], T.rim);
    for (const x of [-5, 5]) P.dot(x, -22, '#ff3020!');
    P.ell(0, -22, 1.8, 1.6, '#ff2410!');
  }
  // the shield: rim, field, rivets, numeral
  P.poly(shieldPts(0), T.rim);
  P.poly(shieldPts(3), T.field);
  if (m === 1) P.line([[-9, -12], [-6, -7], [-8, -2], [-5, 3]], 1, '#1a1418'); // a crack in the cold iron
  if (m >= 4) for (const s of [-1, 1]) P.line([[s * 9, -13.5], [s * 12, -10]], 1, T.rim);
  for (const [x, y] of [[-13.6, -12.6], [13.6, -12.6], [-13.2, 4], [13.2, 4], [0, 17.6]]) P.dot(x, y, m >= 4 ? '#fff6d8' : m === 2 ? '#e8b060' : '#a49aa8');
  crestNumber(P, m, T);
  return P.bake({ rim: true });
}

// ---------------------------------------------------------------- the Rampage medallion
// An iron ring with thorns round a dark window; a skull in front. The fire burns in the window behind the skull, so it
// shows round the skull and through its eyes, nose and teeth. Three looks: cold (charging), red-hot (ready), white-hot (live).
const MED = {
  cold: { ring: '#5e5460', rivet: '#988a94', skull: '#a69a8e', thorn: '#4c4450' },
  ready: { ring: '#b4501e', rivet: '#ffc848!', skull: '#f2dcb2', thorn: '#d06a24' },
  live: { ring: '#eedcbc', rivet: '#ffffff!', skull: '#fffaf0', thorn: '#ffe6b4' },
};
function bakeMedallion(Ro, look) {
  const M = MED[look], Rw = Ro - 5, S = 2 * (Ro + 5) + 1, c0 = Ro + 5;
  const P = new Pix(S, S, c0, c0, 1);
  for (let i = 0; i < 12; i++) { // thorns
    const a = (i / 12) * TAU - Math.PI / 2 + Math.PI / 12, ca = Math.cos(a), sa = Math.sin(a), b = i % 3 === 0 ? 4.6 : 3;
    P.poly([[ca * (Ro - 1) - sa * 2.2, sa * (Ro - 1) + ca * 2.2], [ca * (Ro + b), sa * (Ro + b)], [ca * (Ro - 1) + sa * 2.2, sa * (Ro - 1) - ca * 2.2]], M.thorn);
  }
  P.ell(0, 0, Ro, Ro, M.ring);
  P.ell(0, 0, Rw + 1.4, Rw + 1.4, '#1c1216');
  P.ell(0, 0, Rw, Rw, null); // the window: transparent, the fire and the back plate show here
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8, r = Ro - 2.4; P.dot(Math.cos(a) * r, Math.sin(a) * r, M.rivet); }
  // skull
  const s = Rw * 0.66, y0 = -s * 0.08;
  P.ell(0, y0 - s * 0.18, s * 0.82, s * 0.74, M.skull);
  P.poly([[-s * 0.62, y0 + s * 0.1], [s * 0.62, y0 + s * 0.1], [s * 0.5, y0 + s * 0.62], [s * 0.36, y0 + s * 0.86], [-s * 0.36, y0 + s * 0.86], [-s * 0.5, y0 + s * 0.62]], M.skull);
  P.line([[-s * 0.18, y0 - s * 0.84], [-s * 0.1, y0 - s * 0.6], [-s * 0.22, y0 - s * 0.44]], 1, '#3a2c28'); // crack
  for (const sx of [-1, 1]) P.ell(sx * s * 0.34, y0 + s * 0.02, s * 0.24, s * 0.26, null, 0, sx * -0.3); // eyes
  P.poly([[0, y0 + s * 0.22], [-s * 0.12, y0 + s * 0.44], [s * 0.12, y0 + s * 0.44]], null); // nose
  for (let i = -1; i <= 1; i++) P.rect(i * s * 0.22 - 0.5, y0 + s * 0.6, 1, s * 0.28, null); // teeth gaps
  return { img: P.bake({ rim: true }), S, c0, Rw };
}
function bakeWindow(Ro) { // the dark back plate inside the ring
  const S = 2 * (Ro + 5) + 1, c0 = Ro + 5, P = new Pix(S, S, c0, c0, 1);
  P.ell(0, 0, Ro - 4, Ro - 4, '#2a1218'); P.ell(0, Ro * 0.15, Ro - 7, Ro - 8, '#1c0a10');
  return P.bake({ outline: false, rim: false });
}

// The fire in the medallion: a classic cellular fire. Below the fuel line (the Rage level) every cell is fed; above it
// heat climbs and cools, so flames lick up from the surface. Ready: fed to the top, cooling slowly, flames leap out of
// the medallion. Live: white-hot, draining with the Rampage clock.
export class RageFire {
  constructor(Ro) {
    const S = 2 * (Ro + 5) + 1, up = Math.round(Ro * 1.1);
    this.Ro = Ro; this.Rw = Ro - 5; this.w = S; this.h = S + up; this.cx = Ro + 5; this.cy = up + Ro + 5; this.up = up;
    this.heat = new Uint8Array(this.w * this.h); this.cv = mk(this.w, this.h); this.x = this.cv.getContext('2d');
    this.img = this.x.createImageData(this.w, this.h); this.acc = 0; this.r = 12345; this.y0 = 0;
    this.mask = new Uint8Array(this.w * this.h);
    this.cw = new Float32Array(this.w); // flames cool faster away from the middle, so they rise in a crown, not a slab
    for (let x = 0; x < this.w; x++) { const k = (x + 0.5 - this.cx) / this.Rw; this.cw[x] = 1 + 2.2 * k * k; }
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const d = Math.hypot(x + 0.5 - this.cx, y + 0.5 - this.cy);
      this.mask[y * this.w + x] = d < this.Rw ? 1 : (y < this.cy - this.Rw * 0.35 && d > this.Ro - 1) ? 2 : 0;
    }
    this.bakeHeat();
  }
  bakeHeat() { // 64 heat levels for the Rampage fire: smoke-dark tip → top → base → middle → hot → white
    const [base, hot, mid, top, tip] = rampFlame.fire.map((s) => s.split(',').map(Number));
    const stops = [[1, tip.map((v) => v * 0.5)], [3, tip], [6, top], [9, base], [12, mid], [14, hot], [15, hot.map((v) => v + (255 - v) * 0.6)]];
    this.pal = new Uint32Array(64); const le = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
    for (let j = 1; j < 64; j++) {
      const i = 1 + (j - 1) * 14 / 62;
      let a = stops[0], b = stops[stops.length - 1];
      for (let k = 0; k + 1 < stops.length; k++) if (i >= stops[k][0] && i <= stops[k + 1][0]) { a = stops[k]; b = stops[k + 1]; break; }
      const f = b[0] === a[0] ? 0 : (i - a[0]) / (b[0] - a[0]), c = a[1].map((v, j) => Math.round(v + (b[1][j] - v) * f));
      this.pal[j] = le ? (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0 : (c[0] << 24 | c[1] << 16 | c[2] << 8 | 255) >>> 0;
    }
  }
  // level 0..1 of the window; mode 0 charging, 1 ready, 2 live. Steps at 30 Hz whatever the frame rate.
  update(dt, level, mode) {
    this.acc = Math.min(0.1, this.acc + dt);
    let stepped = false;
    while (this.acc >= 1 / 30) { this.acc -= 1 / 30; this.step(level, mode); stepped = true; }
    if (stepped || !this.drawn) this.paint(mode);
    return this.cv;
  }
  step(level, mode) {
    // fed along the window's floor; below the Rage line heat barely cools, so the fire stands up to the line; above it heat
    // cools fast and flames lick up from the surface. Outside the window, low down, nothing burns.
    // One xorshift draw per cell (its bits give the lean and the cooling), and only the rows the fire can reach.
    const { w, h, heat, cx, cy, Rw, mask, cw } = this, fuelY = cy + Rw - level * 2 * Rw, on = level > 0.01;
    // heat runs 0..63; below the line it cools by about a third of a level a row, above it by 2.5 to 12
    const top = mode === 0 ? 54 : mode === 1 ? 54 : 58, cool = mode === 1 ? 5 : mode === 2 ? 10 : 11, keep = mode === 1 ? 1.45 : 1.7;
    const floor = Math.min(h - 1, Math.ceil(cy + Rw)), side = cy - Rw * 0.3;
    const y0 = on ? Math.max(0, Math.floor(fuelY - 64 / (cool * 0.5) - 2)) : floor;
    if (y0 > (this.y0 ?? 0)) heat.fill(0, (this.y0 ?? 0) * w, y0 * w); // rows the fire can no longer reach go dark
    this.y0 = y0;
    let r = this.r;
    for (let y = y0; y < floor; y++) {
      const fed = y + 0.5 >= fuelY, low = y > side, row = y * w, nxt = row + w;
      for (let x = 0; x < w; x++) {
        const i = row + x, k = mask[i];
        if (k !== 1 && low) { heat[i] = 0; continue; } // beside the window, low down: nothing burns
        if (k === 1 && mask[nxt + x] !== 1) { heat[i] = on ? top : 0; continue; } // the window's curved floor is the fuel
        r ^= r << 13; r ^= r >>> 17; r ^= r << 5; const b = r; // stays an int32 (the bit tests below don't need it unsigned)
        // straight up below the line (each column cools on its own, so the fire rises in streaks); above it a flame now
        // and then leans a pixel (leaning every cell makes neighbours share ancestors, which smears the fire sideways)
        const lean = fed ? 0 : (b & 7) === 0 ? -1 : (b & 7) === 1 ? 1 : 0, sx = x + lean < 0 || x + lean >= w ? x : x + lean;
        const below = heat[nxt + sx], d = ((fed ? keep : cool * cw[x]) * ((b >>> 8) & 255) / 256) | 0;
        heat[i] = below > d ? below - d : 0;
      }
    }
    this.r = r;
    if (y0 < floor) for (let x = 0; x < w; x++) heat[floor * w + x] = 0;
  }
  paint(mode) {
    const { heat, mask, pal } = this, px = this.px || (this.px = new Uint32Array(this.img.data.buffer)), flare = mode !== 0;
    for (let i = 0; i < heat.length; i++) {
      const k = mask[i], v = heat[i];
      px[i] = k === 1 || (k === 2 && flare && v > 14) ? (v ? pal[v] : 0) : 0;
    }
    this.x.putImageData(this.img, 0, 0); this.drawn = true;
  }
}

// ---------------------------------------------------------------- bars
// Housing: a slanted iron channel with a diamond finial at the far end. Fill: the channel's shape, shaded in bands,
// with a notch every 8 pixels. Baked for the right-hand bar; the left one is its mirror image.
function bakeBar(len, hb) {
  const sk = Math.round(hb * 0.9), w = len + sk + 14, h = hb + 8, P = new Pix(w, h, 3, 4, 1);
  P.poly([[-2, -2], [len + 1, -2], [len + sk + 3, hb + 2], [-2, hb + 2]], '#5a4c54');
  P.poly([[len + sk / 2 + 2, -2.5], [len + sk / 2 + 8, hb / 2], [len + sk / 2 + 2, hb + 2.5], [len + sk / 2 - 2, hb / 2]], '#7a6a72');
  P.dot(len + sk / 2 + 2, hb / 2, '#b8a8b0');
  P.poly([[0, 0], [len, 0], [len + sk, hb], [0, hb]], '#140a0e');
  for (let x = 6; x < len; x += 8) P.dot(x, -1, '#8a7a82');
  return { img: P.bake({ rim: false }), ox: 3, oy: 4, len, sk, hb };
}
function barFill(len, hb, sk, hex) { // banded fill in the channel's shape
  const R = rampOf(hex), c = mk(len + sk, hb), x = c.getContext('2d'), img = x.createImageData(c.width, hb), D = img.data;
  for (let y = 0; y < hb; y++) {
    const xe = len + sk * (y + 0.5) / hb, band = y === 0 ? 4 : y === 1 ? 3 : y >= hb - 1 ? 0 : y >= hb - 2 ? 1 : 2;
    for (let X = 0; X < c.width; X++) {
      if (X + 0.5 > xe) continue;
      let b = band; if ((X & 7) === 7) b = Math.max(0, b - 1); if (y === 2 && ((X + y) & 1)) b = 3;
      const j = (y * c.width + X) * 4, col = R[b]; D[j] = col[0]; D[j + 1] = col[1]; D[j + 2] = col[2]; D[j + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0); return c;
}

// ---------------------------------------------------------------- ribbons (crisp text on a pixel-art banner)
function ribbon(text, font, px, P, col, edge = '#ffc23a') {
  const tc = mk(4, 4).getContext('2d'); tc.font = font; const tw = Math.ceil(tc.measureText(text).width);
  const aw = Math.ceil(tw / P) + 14, ah = Math.ceil(px * 1.5 / P), Pp = new Pix(aw + 8, ah + 4, 4, 2, 1);
  Pp.poly([[-3, 0], [aw + 3, 0], [aw - 1, ah / 2], [aw + 3, ah], [-3, ah], [1, ah / 2]], '#3a0c0c');
  Pp.line([[2, 1.2], [aw - 2, 1.2]], 1, edge); Pp.line([[2, ah - 1.8], [aw - 2, ah - 1.8]], 1, edge);
  const art = Pp.bake({ rim: false }), c = mk(art.width * P, art.height * P), x = c.getContext('2d');
  x.imageSmoothingEnabled = false; x.drawImage(art, 0, 0, c.width, c.height);
  x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000'; x.fillText(text, c.width / 2 + P * 0.5, c.height / 2 + P * 0.8);
  x.fillStyle = col; x.fillText(text, c.width / 2, c.height / 2 + P * 0.3);
  return c;
}

// ---------------------------------------------------------------- the set, rebuilt when the scale changes
let ART = null;
// P: device pixels per art pixel. It follows the HUD unit U (not a whole number), so the art keeps its place in the
// layout on every screen; nearest-neighbour scaling keeps it crisp.
export function hudArt({ U, legacyCrests=true, er, bw, bh, font, lane }) {
  if (ART && ART.U === U && ART.er === er && ART.bw === bw) return ART;
  const P = U * 0.26, Ro = Math.max(12, Math.round(er / P)), len = Math.round(bw / P), hb = Math.max(5, Math.round(bh / P));
  // A resolution change (the quality governor, mid-song) scales U, er and bw together, so the art itself (in art
  // pixels) is unchanged: keep it and only update the scale. Ribbons (device-resolution text) are drawn scaled by U / ribU.
  if (ART && ART.legacyCrests===legacyCrests && ART.Ro === Ro && ART.len === len && ART.hb === hb && U <= ART.ribU * 1.15) {
    ART = Object.assign(Object.create(null), ART, { P, U, er, bw }); return ART;
  }
  const A = { P, U, er, bw, len, hb, ribU: U, legacyCrests };
  // The original art sheet viewer still uses the old crests. Skip them in play.
  A.crest = {}; A.crestFlash = {}; A.crestGlow = {};
  if(legacyCrests) for (const m of [1, 2, 4, 8]) {
    const n = TIER[m].frames; A.crest[m] = [];
    for (let f = 0; f < n; f++) A.crest[m].push(bakeCrest(m, f, n));
    A.crestFlash[m] = tint(A.crest[m][0], '#fff');
    if (TIER[m].glow) A.crestGlow[m] = glowSprite(TIER[m].glow, 96, 0.2);
  }
  // medallion
  A.med = { cold: bakeMedallion(Ro, 'cold'), ready: bakeMedallion(Ro, 'ready'), live: bakeMedallion(Ro, 'live') };
  A.window = bakeWindow(Ro); A.Ro = Ro;
  A.fire = ART && ART.fire && ART.fire.Ro === Ro ? ART.fire : new RageFire(Ro);
  A.halo = glowSprite('255,120,20', 96, 0.35);
  // bars
  const B = bakeBar(len, hb);
  A.bar = { R: B.img, L: flipX(B.img), ox: B.ox, oy: B.oy, len, sk: B.sk, hb };
  A.fill = {};
  for (const [k, hex] of [['teal', '#de1520'], ['amber', '#fd4120'], ['red', '#ff2a2a'], ['lag', '#ffe0dc'], ['rage', '#ff9618'], ['live', '#fff2dc'], ['heal', '#b4ffdc']]) {
    const f = barFill(len, hb, B.sk, hex); A.fill[k] = { R: f, L: flipX(f) };
  }
  // ribbons
  A.readyRib = [ribbon('RAMPAGE READY · SWIPE ▲▼', font(U * 3), U * 3, P, '#ffffff'), ribbon('RAMPAGE READY · SWIPE ▲▼', font(U * 3), U * 3, P, '#ffc23a')];
  A.boostRib = ribbon('RAMPAGE BOOST ×2', font(U * 2.1), U * 2.1, P, '#ffffff');
  // screen-edge glows and the low-health vignette (were gradients built every frame)
  const edge = mk(64, 4), ex = edge.getContext('2d'), eg = ex.createLinearGradient(0, 0, 64, 0);
  eg.addColorStop(0, 'rgba(255,110,20,1)'); eg.addColorStop(1, 'rgba(255,60,0,0)'); ex.fillStyle = eg; ex.fillRect(0, 0, 64, 4);
  A.edge = { L: edge, R: flipX(edge) };
  const vg = mk(160, 90), vx = vg.getContext('2d'), g = vx.createRadialGradient(80, 45, 90 * 0.3, 80, 45, 160 * 0.75);
  g.addColorStop(0, 'rgba(120,0,0,0)'); g.addColorStop(1, 'rgba(170,0,0,1)'); vx.fillStyle = g; vx.fillRect(0, 0, 160, 90);
  A.vignette = vg;
  const sl = mk(256, 2), sx = sl.getContext('2d'), sg = sx.createLinearGradient(0, 0, 256, 0);
  sg.addColorStop(0, '#ff3000'); sg.addColorStop(0.6, '#ffb030'); sg.addColorStop(1, 'rgba(255,200,80,0)'); sx.fillStyle = sg; sx.fillRect(0, 0, 256, 2);
  A.streakLine = sl;
  // the marker lane: a dark band along the centre line, and a rail each side fading out to the screen edge
  const band = mk(2, 64), bx = band.getContext('2d'), bgr = bx.createLinearGradient(0, 0, 0, 64);
  bgr.addColorStop(0, 'rgba(0,0,0,0)'); bgr.addColorStop(0.5, 'rgba(0,0,0,0.42)'); bgr.addColorStop(1, 'rgba(0,0,0,0)'); bx.fillStyle = bgr; bx.fillRect(0, 0, 2, 64);
  A.band = band; A.rail = {};
  for (const [k, rgb] of Object.entries(lane)) { const r = mk(128, 1), rx = r.getContext('2d'), rg = rx.createLinearGradient(0, 0, 128, 0); rg.addColorStop(0, `rgba(${rgb},0.45)`); rg.addColorStop(1, `rgba(${rgb},0)`); rx.fillStyle = rg; rx.fillRect(0, 0, 128, 1); A.rail[k] = k === 'L' ? flipX(r) : r; }
  ART = A; return A;
}
