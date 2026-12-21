// DEADBEAT — 2.5D sprite renderer. Models are drawn as flat shapes at high resolution, then lit:
// a height field from the blurred silhouette gives per-pixel normals for key light, warm rim light from the
// torches below, gloss and a dark outline. Frames are baked once at load; the player is lit live on the menu.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let acc = 0; const o = y * w; for (let x = -r; x <= r; x++) acc += src[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { tmp[o + x] = acc / n; acc += src[o + clamp(x + r + 1, 0, w - 1)] - src[o + clamp(x - r, 0, w - 1)]; } }
  for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += tmp[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = acc / n; acc += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x]; } }
  return out;
}

// Light a sprite canvas in place. opts: r (bevel radius px), gloss 0..1, rim [r,g,b], amb
export function lightSprite(cv, { r = 5, gloss = 0.25, rim = [255, 140, 60], amb = 0.42, grain = 7 } = {}) {
  const w = cv.width, h = cv.height, x = cv.getContext('2d'), id = x.getImageData(0, 0, w, h), d = id.data;
  const A = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) A[i] = d[i * 4 + 3] / 255;
  // also use luminance edges so painted detail (folds, ribs) catches light, not only the outline
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = A[i] * (0.75 + 0.25 * (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765);
  const H = boxBlur(boxBlur(L, w, h, r), w, h, Math.max(1, r >> 1));
  const lx = -0.45, ly = -0.62, lz = 0.64; // key light: upper left, in front
  let seed = 12345; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  for (let y = 1; y < h - 1; y++) for (let X = 1; X < w - 1; X++) {
    const i = y * w + X; if (A[i] < 0.02) continue;
    let nx = (H[i - 1] - H[i + 1]) * 6, ny = (H[i - w] - H[i + w]) * 6, nz = 1;
    const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
    const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
    const spec = Math.pow(Math.max(0, 2 * diff * nz - lz), 14) * gloss; // reflected toward the viewer
    const edge = 1 - nz, rimK = Math.pow(edge, 1.6) * Math.max(0, ny * 0.8 + 0.25) * 1.3;
    const top = Math.pow(edge, 2) * Math.max(0, -ny) * 0.35; // cool skylight rim
    const out = A[i - 1] < 0.5 || A[i + 1] < 0.5 || A[i - w] < 0.5 || A[i + w] < 0.5; // outline
    const g = rnd() * grain, k = (amb + diff * 0.95) * (out ? 0.3 : 1);
    const j = i * 4;
    d[j] = clamp(d[j] * k + rim[0] * rimK + 150 * top + 255 * spec + g, 0, 255);
    d[j + 1] = clamp(d[j + 1] * k + rim[1] * rimK + 160 * top + 240 * spec + g, 0, 255);
    d[j + 2] = clamp(d[j + 2] * k + rim[2] * rimK + 200 * top + 220 * spec + g, 0, 255);
  }
  x.putImageData(id, 0, 0);
  return cv;
}

function silhouette(cv, col) {
  const c = canvas(cv.width, cv.height), x = c.getContext('2d');
  x.drawImage(cv, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return c;
}

// Bake frames: draw(ctx, t) draws in world units with feet at (0,0), y up negative.
function bake(draw, { wU, hU, ppu, frames, light, emissive }) {
  const out = [];
  for (let f = 0; f < frames; f++) {
    const t = f / frames;
    const c = canvas(Math.ceil(wU * ppu), Math.ceil(hU * ppu)), x = c.getContext('2d');
    x.translate(c.width / 2, c.height - ppu * 0.06); x.scale(ppu, ppu);
    x.lineCap = 'round'; x.lineJoin = 'round';
    draw(x, t);
    lightSprite(c, light);
    if (emissive) { const e = c.getContext('2d'); e.translate(c.width / 2, c.height - ppu * 0.06); e.scale(ppu, ppu); emissive(e, t); }
    out.push({ img: c, white: silhouette(c, '#fff'), dark: silhouette(c, '#0e060c'), ox: c.width / 2, oy: c.height - ppu * 0.06, ppu });
  }
  return out;
}

const P = (x, pts, col) => { x.fillStyle = col; x.beginPath(); for (const [a, b] of pts) x.lineTo(a, b); x.closePath(); x.fill(); };
const E = (x, cx, cy, rx, ry, col, rot = 0) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, TAU); x.fill(); };
const L = (x, pts, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); for (const [a, b] of pts) x.lineTo(a, b); x.stroke(); };

// ---------------------------------------------------------------- Husk: gaunt, hunched ghoul in grave rags
function husk(x, t) {
  const ph = t * TAU, step = Math.sin(ph), sway = Math.sin(ph) * 0.05, arm = Math.cos(ph) * 0.18;
  const skin = '#8a9478', skinD = '#5a6450', bone = '#ddd2b6', rag = '#3a3028';
  // back leg / front leg (knee bends)
  for (const [s, k] of [[-1, step], [1, -step]]) {
    const hip = [s * 0.14, -0.98], knee = [s * 0.17 + k * 0.1, -0.5], foot = [s * 0.16 - k * 0.06, -0.02];
    L(x, [hip, knee], 0.15, s < 0 ? skinD : skin); L(x, [knee, foot], 0.12, s < 0 ? skinD : skin);
    P(x, [[foot[0] - 0.08, 0], [foot[0] + 0.16, 0], [foot[0] + 0.1, -0.07], [foot[0] - 0.06, -0.08]], bone);
    E(x, knee[0], knee[1], 0.07, 0.06, bone);
  }
  // rag loincloth
  P(x, [[-0.26, -1.05], [0.26, -1.05], [0.3, -0.72], [0.16, -0.62], [0.06, -0.74], [-0.08, -0.6], [-0.2, -0.75], [-0.3, -0.68]], rag);
  // hunched torso, ribcage showing through
  x.save(); x.translate(sway, 0);
  P(x, [[-0.27, -1.0], [-0.36, -1.45], [-0.24, -1.82], [0.02, -1.95], [0.24, -1.86], [0.34, -1.5], [0.27, -1.0]], skin);
  P(x, [[-0.2, -1.05], [0.2, -1.05], [0.17, -1.25], [-0.17, -1.25]], skinD); // sunken belly
  for (let i = 0; i < 5; i++) { const y = -1.3 - i * 0.1; L(x, [[-0.26 + i * 0.02, y + 0.03], [-0.04, y - 0.02], [0.04, y - 0.02], [0.26 - i * 0.02, y + 0.03]], 0.035, bone); }
  L(x, [[0, -1.28], [0, -1.8]], 0.05, bone); // sternum
  E(x, 0.12, -1.18, 0.07, 0.04, '#7a1a1a'); // wound
  // shoulder blades / spine hump
  E(x, -0.05, -1.86, 0.26, 0.12, skinD);
  // arms: long, sinewy, claws
  for (const [s, a] of [[-1, arm], [1, -arm]]) {
    const sh = [s * 0.3, -1.78], el = [s * 0.55, -1.38 + a], wr = [s * 0.5, -0.92 + a];
    L(x, [sh, el], 0.12, s < 0 ? skinD : skin); L(x, [el, wr], 0.09, s < 0 ? skinD : skin);
    E(x, el[0], el[1], 0.06, 0.06, bone);
    for (let f = -1; f <= 1; f++) L(x, [wr, [wr[0] + s * 0.03 + f * 0.05, wr[1] + 0.12], [wr[0] + f * 0.07, wr[1] + 0.24]], 0.025, bone);
  }
  // head: long skull, sunken cheeks, hanging jaw, wisps of hair
  E(x, 0.04, -2.06, 0.19, 0.24, skin);
  P(x, [[-0.1, -1.96], [0.18, -1.96], [0.15, -1.78 - Math.abs(step) * 0.04], [-0.07, -1.78 - Math.abs(step) * 0.04]], '#2a0c0c'); // open mouth
  for (let i = 0; i < 5; i++) P(x, [[-0.08 + i * 0.05, -1.96], [-0.06 + i * 0.05, -1.91], [-0.04 + i * 0.05, -1.96]], bone);
  E(x, -0.04, -2.1, 0.06, 0.05, '#1a0a0a'); E(x, 0.12, -2.1, 0.06, 0.05, '#1a0a0a'); // eye sockets
  L(x, [[-0.12, -2.24], [-0.22, -2.0]], 0.02, '#20201a'); L(x, [[0.15, -2.26], [0.24, -2.02]], 0.02, '#20201a');
  x.restore();
}
const huskEyes = (x, t) => { const s = Math.sin(t * TAU) * 0.05; x.fillStyle = '#ffe43a'; x.fillRect(-0.06 + s, -2.12, 0.05, 0.035); x.fillRect(0.1 + s, -2.12, 0.05, 0.035); };

// ---------------------------------------------------------------- Gorebellow: bloated butcher-demon with a belly maw and a cleaver
function bellow(x, t) {
  const ph = t * TAU, br = Math.sin(ph) * 0.05, open = 0.17 + (Math.sin(ph) * 0.5 + 0.5) * 0.17;
  const hide = '#a06456', hideD = '#704038', bone = '#e6dcc4';
  for (const s of [-1, 1]) { P(x, [[s * 0.35, -0.8], [s * 0.75, -0.8], [s * 0.72, -0.1], [s * 0.38, -0.1]], hideD); P(x, [[s * 0.3, -0.12], [s * 0.82, -0.12], [s * 0.86, 0], [s * 0.26, 0]], '#2a1a14'); for (let k = 0; k < 3; k++) P(x, [[s * (0.36 + k * 0.16), 0], [s * (0.42 + k * 0.16), 0.05], [s * (0.48 + k * 0.16), 0]], bone); }
  E(x, 0, -1.4, 1.02 + br, 0.88 - br, hide); // body
  E(x, -0.35, -1.75, 0.5, 0.35, '#b47060'); E(x, 0.4, -1.1, 0.42, 0.32, hideD);
  // belly maw with two rows of teeth and a tongue
  E(x, 0, -1.25, 0.58, open + 0.04, '#3a0a0c'); E(x, 0, -1.25, 0.56, open, '#160204');
  E(x, 0.05, -1.25 + open * 0.4, 0.3, open * 0.45, '#9a2a3a');
  for (let i = -4; i <= 4; i++) { const xx = i * 0.12; P(x, [[xx - 0.05, -1.25 - open], [xx, -1.25 - open + 0.16], [xx + 0.05, -1.25 - open]], bone); P(x, [[xx - 0.05, -1.25 + open], [xx, -1.25 + open - 0.14], [xx + 0.05, -1.25 + open]], bone); }
  // stitches and hooks
  L(x, [[-0.85, -1.7], [-0.3, -2.1]], 0.035, '#2a1414');
  for (let i = 0; i < 6; i++) { const xx = -0.8 + i * 0.1, yy = -1.73 - i * 0.07; L(x, [[xx - 0.04, yy - 0.06], [xx + 0.04, yy + 0.06]], 0.025, '#2a1414'); }
  L(x, [[0.55, -1.85], [0.7, -1.7], [0.62, -1.62]], 0.03, '#9a9aa4');
  // arms: left hangs, right raises a cleaver
  L(x, [[-0.9, -1.75], [-1.25, -1.35 + br * 3], [-1.2, -1.0]], 0.24, hideD);
  E(x, -1.2, -0.98, 0.12, 0.1, hide);
  L(x, [[0.9, -1.75], [1.25, -1.95 - br * 3], [1.3, -2.3]], 0.24, hide);
  P(x, [[1.24, -2.25], [1.36, -2.25], [1.38, -2.95], [1.62, -2.95], [1.6, -2.45], [1.36, -2.4]], '#a8a8b0'); // cleaver
  P(x, [[1.36, -2.95], [1.62, -2.95], [1.6, -2.85], [1.38, -2.85]], '#7a2020');
  // head: small, tusked, horned
  E(x, 0, -2.36, 0.28, 0.25, '#ac6a5c');
  for (const s of [-1, 1]) { P(x, [[s * 0.18, -2.5], [s * 0.5, -2.95], [s * 0.44, -2.7], [s * 0.08, -2.58]], '#4a3a2c'); P(x, [[s * 0.1, -2.24], [s * 0.18, -2.05], [s * 0.2, -2.26]], bone); }
  P(x, [[-0.12, -2.28], [0.12, -2.28], [0.08, -2.2], [-0.08, -2.2]], '#200606');
}
const bellowEyes = (x) => { x.fillStyle = '#ff7010'; x.fillRect(-0.13, -2.42, 0.08, 0.05); x.fillRect(0.05, -2.42, 0.08, 0.05); };

// ---------------------------------------------------------------- Shrieker: flayed winged skull
function shrieker(x, t) {
  const flap = Math.sin(t * TAU), bone = '#e2d8c0';
  for (const s of [-1, 1]) {
    const tip = [s * 1.05, -0.95 - flap * 0.42], mid = [s * 0.62, -0.72 - flap * 0.25];
    P(x, [[s * 0.15, -0.55], tip, [s * 0.95, -0.55 - flap * 0.15], [s * 1.0, -0.3 - flap * 0.05], [s * 0.7, -0.25], [s * 0.72, -0.08], [s * 0.42, -0.2], [s * 0.2, -0.3]], '#6a2836');
    L(x, [[s * 0.15, -0.55], mid, tip], 0.045, bone);
    for (const k of [0.55, 0.85]) L(x, [mid, [s * (0.4 + k * 0.6), -0.2 - flap * 0.1 * k]], 0.022, '#c8bca4');
  }
  L(x, [[0, -0.3], [0.05, -0.05], [-0.04, 0.15], [0.02, 0.3]], 0.05, bone); // spine tail
  E(x, 0, -0.52, 0.31, 0.34, bone);
  P(x, [[-0.2, -0.3], [0.2, -0.3], [0.16, -0.12], [-0.16, -0.12]], '#d0c4aa');
  E(x, 0, -0.17, 0.11, 0.08 + Math.abs(flap) * 0.06, '#1a0000');
  for (let i = -2; i <= 2; i++) P(x, [[i * 0.06 - 0.02, -0.3], [i * 0.06, -0.24], [i * 0.06 + 0.02, -0.3]], bone);
  E(x, -0.11, -0.56, 0.09, 0.08, '#160606'); E(x, 0.11, -0.56, 0.09, 0.08, '#160606');
  L(x, [[0, -0.82], [0, -0.66]], 0.02, '#8a7a6a'); // crack
  P(x, [[-0.02, -0.46], [0.02, -0.46], [0, -0.4]], '#160606');
}
const shriekerEyes = (x) => { x.fillStyle = '#ff2a3a'; x.beginPath(); x.arc(-0.11, -0.56, 0.05, 0, TAU); x.arc(0.11, -0.56, 0.05, 0, TAU); x.fill(); };

// ---------------------------------------------------------------- The Cantor: organ-backed choir demon (body only; glows are drawn live)
function cantor(x, t) {
  const breathe = Math.sin(t * TAU) * 0.1, sing = 0.15 + Math.abs(Math.sin(t * TAU * 2)) * 0.2;
  for (let i = -5; i <= 5; i++) { const xx = i * 0.55, h = 6.5 + (5 - Math.abs(i)) * 0.7; P(x, [[xx - 0.21, -2], [xx + 0.21, -2], [xx + 0.21, -h - 2], [xx - 0.21, -h - 2]], `rgb(${150 - Math.abs(i) * 8},${118 - Math.abs(i) * 6},${70})`); P(x, [[xx - 0.13, -h - 1.95], [xx + 0.13, -h - 1.95], [xx + 0.13, -h - 1.6], [xx - 0.13, -h - 1.6]], '#140a06'); E(x, xx, -2 - h * 0.45, 0.24, 0.06, '#c8a040'); }
  P(x, [[-2.5, 0], [-1.9, -5.7], [1.9, -5.7], [2.5, 0], [1.6, -0.4], [0.8, 0], [0, -0.35], [-0.8, 0], [-1.6, -0.4]], '#3a141c'); // robe
  P(x, [[-0.25, -5.6], [0.25, -5.6], [0.3, -0.2], [-0.3, -0.2]], '#6a1a22'); L(x, [[-0.3, -5.6], [-0.3, -0.3]], 0.06, '#c8a040'); L(x, [[0.3, -5.6], [0.3, -0.3]], 0.06, '#c8a040');
  E(x, 0, -4.6 + breathe, 1.45, 1.25, '#8a3a40');
  for (let i = 0; i < 5; i++) { x.strokeStyle = '#ddd0b8'; x.lineWidth = 0.13; x.beginPath(); x.ellipse(0, -4.1 - i * 0.33 + breathe, 1.25 - i * 0.12, 0.26, 0, Math.PI * 0.05, Math.PI * 0.95); x.stroke(); }
  E(x, 0, -4.6 + breathe, 0.42, 0.42, '#c0141e');
  for (const s of [-1, 1]) { L(x, [[s * 1.9, -5.2], [s * 3.4, -3.6], [s * 3.2, -2]], 0.6, '#4a1c22'); for (let k = 0; k < 6; k++) { x.strokeStyle = '#9a9aa8'; x.lineWidth = 0.08; x.beginPath(); x.ellipse(s * 3.2, -1.8 + k * 0.3, 0.08, 0.14, 0, 0, TAU); x.stroke(); } }
  for (const [hx, hs] of [[-0.95, 0.65], [0.95, 0.65], [0, 0.85]]) { E(x, hx, -6.5, 0.55 * hs / 0.85, 0.7 * hs / 0.85, '#c8b49c'); E(x, hx, -6.25, 0.18 * hs, sing * hs, '#120000'); E(x, hx - 0.18 * hs, -6.72, 0.11 * hs, 0.07, '#1a0806'); E(x, hx + 0.18 * hs, -6.72, 0.11 * hs, 0.07, '#1a0806'); }
  for (let i = -3; i <= 3; i++) P(x, [[i * 0.4 - 0.13, -7.1], [i * 0.5, -8.1 - (3 - Math.abs(i)) * 0.25], [i * 0.4 + 0.13, -7.1]], '#c8a040');
}

export function bakeSprites() {
  const warmRim = [255, 140, 60];
  return {
    husk: bake(husk, { wU: 1.4, hU: 2.45, ppu: 64, frames: 8, light: { r: 4, gloss: 0.3, rim: warmRim }, emissive: huskEyes }),
    bellow: bake(bellow, { wU: 3.5, hU: 3.1, ppu: 52, frames: 6, light: { r: 6, gloss: 0.45, rim: warmRim }, emissive: bellowEyes }),
    shrieker: bake(shrieker, { wU: 2.3, hU: 1.3, ppu: 60, frames: 6, light: { r: 4, gloss: 0.35, rim: warmRim }, emissive: shriekerEyes }),
    cantor: bake(cantor, { wU: 7.6, hU: 8.8, ppu: 30, frames: 4, light: { r: 6, gloss: 0.3, rim: [255, 120, 50] } }),
  };
}

// ---------------------------------------------------------------- first-person revolvers, seen from behind and above the right hand
// Drawn for the right hand: the barrel runs away from the viewer, up and in toward the crosshair; the left gun is the mirror image.
// Built along the bore axis so the cylinder, top strap, sights and hammer all line up in perspective.
// Palettes: WIDOW = blued black iron, brass, bone grip. HYMNAL = engraved nickel silver, ivory grip.
function revolver(pal) {
  const W = 240, H = 300, c = canvas(W, H), x = c.getContext('2d');
  x.lineJoin = 'round'; x.lineCap = 'round';
  const B = [128, 190], D = [-0.36, -0.933], P = [0.933, -0.36]; // rear of the frame, bore direction, sideways
  const pt = (t, o) => [B[0] + D[0] * t + P[0] * o, B[1] + D[1] * t + P[1] * o];
  const poly = (col, pts) => { x.fillStyle = col; x.beginPath(); for (const [a, b] of pts) x.lineTo(a, b); x.closePath(); x.fill(); };
  const quad = (col, t0, t1, w0, w1, o = 0) => poly(col, [pt(t0, o - w0), pt(t1, o - w1), pt(t1, o + w1), pt(t0, o + w0)]);
  const line = (col, w, t0, o0, t1, o1) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(...pt(t0, o0)); x.lineTo(...pt(t1, o1)); x.stroke(); };
  const ell = (col, t, o, rx, ry) => { const [cx, cy] = pt(t, o); x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, Math.atan2(P[1], P[0]), 0, Math.PI * 2); x.fill(); };
  const MZ = 178; // muzzle distance along the axis
  // ejector rod housing under the barrel (on the far side)
  quad(pal.steelD, 66, MZ - 40, 7, 5, 13);
  // barrel: thick and tapering away in perspective, a vent rib on top
  quad(pal.steelD, 64, MZ, 19, 14);
  quad(pal.steel, 64, MZ, 15, 11, -2);
  quad(pal.hi, 66, MZ - 2, 3.2, 2, -6);                  // light running down the rib
  quad(pal.steelD, 70, MZ - 6, 1.2, 0.8, 3);             // rib groove
  ell(pal.trim, MZ - 2, 0, 15, 8); ell(pal.steelD, MZ - 1, 0, 12, 6); ell('#08070a', MZ + 1, 0, 7, 4); // muzzle crown and bore
  quad('#111014', MZ - 10, MZ + 2, 2.2, 1.6, -1);          // front sight blade
  ell('#ff5a3a', MZ - 3, -1, 2, 1.4);                     // red sight insert
  // cylinder: a fat fluted drum, the widest thing on the gun
  quad(pal.steelD, 14, 64, 33, 31);
  ell(pal.steelD, 14, 0, 33, 12); ell(pal.steelD, 64, 0, 31, 11);
  quad(pal.steel, 16, 62, 29, 27, -2);
  ell(pal.steel, 62, -2, 27, 9);
  for (const o of [-20, -8, 4, 16]) quad(pal.steelD, 22, 58, 3.4, 3, o); // flutes
  quad(pal.hi, 18, 60, 2.5, 2.2, -25);                    // bright edge on the lit side
  // top strap and frame over the cylinder, with the rear sight notch
  quad(pal.steelD, 4, 70, 9, 8);
  quad(pal.steel, 6, 68, 6, 5.5, -1);
  quad(pal.hi, 8, 66, 1.6, 1.4, -4);
  quad('#0a090c', 6, 13, 2.2, 2.2, 0);                     // rear sight notch
  if (pal.engrave) { x.strokeStyle = pal.engrave; x.lineWidth = 1.2; for (let i = 0; i < 6; i++) { const [a, b] = pt(26 + i * 6, -24); x.beginPath(); x.arc(a, b, 3, 0, Math.PI); x.stroke(); } for (let i = 0; i < 4; i++) line(pal.engrave, 1, 80 + i * 22, -9, 88 + i * 22, -6); }
  // recoil shield + brass trim at the back of the frame
  quad(pal.trim, -2, 6, 22, 20);
  quad(pal.steelD, -10, -1, 20, 22);
  // hammer: chunky checkered spur cocked back toward the viewer
  quad(pal.steelD, -34, -6, 7, 9);
  quad(pal.steel, -32, -8, 5, 7, -1);
  for (let i = 0; i < 5; i++) line(pal.steelD, 1.4, -30 + i * 4.5, -5, -30 + i * 4.5, 5);
  // backstrap of the grip showing above the hand, with the gem
  quad(pal.grip, -50, -12, 15, 17, 4);
  quad(pal.gripD, -50, -12, 5, 6, 15);
  if (pal.gem) ell(pal.gem, -40, 4, 4, 3);
  // gloved hand wrapped round the grip, seen from behind: a big rounded fist, knuckles along the right, thumb hooked over the left
  const glove = '#2e1d1c', gloveL = '#523634', gloveH = '#7a5450', gloveD = '#120a0a';
  const blob = (col, t, o, rx, ry, rot = 0.35) => { const [a, b] = pt(t, o); x.fillStyle = col; x.beginPath(); x.ellipse(a, b, rx, ry, rot, 0, Math.PI * 2); x.fill(); };
  blob(gloveD, -92, 8, 58, 50); blob(glove, -90, 5, 54, 46);
  blob(gloveL, -82, -6, 34, 26);                           // back of the hand catching the light
  blob(gloveH, -74, -14, 12, 8);
  for (let i = 0; i < 4; i++) { const t = -50 - i * 17, o = 40 + i * 3; blob(gloveD, t - 1, o + 2, 13, 11, 0.6); blob(i % 2 ? glove : gloveL, t, o, 12, 10, 0.6); blob(gloveH, t + 3, o - 4, 4, 3, 0.6); } // knuckles
  line(gloveD, 30, -66, -36, -26, -32); line(glove, 25, -66, -36, -26, -31); line(gloveL, 10, -62, -41, -30, -38); // thumb over the frame
  blob(gloveD, -22, -31, 15, 13); blob(gloveL, -22, -32, 13, 11); blob(gloveH, -19, -37, 5, 3);                     // thumb tip
  for (let i = 0; i < 3; i++) line(gloveL, 2.5, -112 + i * 12, -4, -84 + i * 12, 30); // tendons
  line(pal.trim, 3, -124, -30, -124, 46);                  // glove seam stitched in gold
  // coat cuff at the wrist
  poly('#4a1418', [[84, 300], [90, 278], [204, 262], [210, 300]]);
  poly('#6e2428', [[90, 278], [204, 262], [205, 269], [91, 285]]);
  x.strokeStyle = '#8a7a5a'; x.lineWidth = 3; x.beginPath(); x.moveTo(91, 285); x.lineTo(205, 269); x.stroke();
  lightSprite(c, { r: 6, gloss: 0.7, rim: [255, 160, 90], amb: 0.5, grain: 3 });
  const m = pt(MZ + 2, 0);
  return { img: c, muzzle: [Math.round(m[0]), Math.round(m[1])], grip: [146, 300] };
}
export function makeRevolvers() {
  return {
    L: revolver({ steel: '#34323a', steelD: '#1c1b20', hi: '#7a7680', trim: '#b08a3a', grip: '#d8ccb0', gripD: '#a8987c', gem: '#b01828' }),
    R: revolver({ steel: '#a8aab4', steelD: '#6a6c76', hi: '#eef0f6', trim: '#c8a040', grip: '#e8dcc4', gripD: '#b8aa90', engrave: '#5a5c66', gem: '#2a5ad8' }),
  };
}
