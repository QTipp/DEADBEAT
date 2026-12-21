// DEADBEAT — the cast and props as pixel-art sprites (HD-2D look). All designs original.
// Drawn in world units (feet at 0,0, y up negative) into the pixel pipeline in pixel.js.

import { bakePixel } from './pixel.js?v=36';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- palette
const C = {
  coat: '#6e1c22', coatD: '#4a1018', lining: '#8a1420', vest: '#2e2a36', shirt: '#e6ddcf', cravat: '#9a0e18',
  trousers: '#2a2632', boot: '#47291b', bootCuff: '#6a4228', glove: '#2a1a1e', hat: '#26202c', band: '#7a1a24',
  silver: '#c8ccd8', brass: '#c89a3c', strap: '#5a3a22', skin: '#d8a88a', hair: '#24181c', stubble: '#7a5848',
  widow: '#34303c', hymnal: '#b4b8c6', bone: '#e4d8bc',
  ember: '#ffb040!', eyeW: '#f0e6d4!', eyeD: '#1a0e0a!', void: '#120606!',
};

// a revolver in the hand: grip at (x, y), barrel pointing along angle a (0 = right, -PI/2 = up)
function gun(P, x, y, a, col, len = 0.3) {
  const bx = x + Math.cos(a) * len, by = y + Math.sin(a) * len;
  P.line([[x, y], [bx, by]], 0.075, col);
  P.ell(x + Math.cos(a) * len * 0.3, y + Math.sin(a) * len * 0.3, 0.07, 0.06, col, -1); // cylinder
  P.line([[x, y], [x - Math.cos(a + 0.9) * 0.12, y - Math.sin(a + 0.9) * 0.12]], 0.07, col === C.widow ? C.bone : '#e8dcc4'); // grip
  P.dot(bx, by, C.brass);
}

// ---------------------------------------------------------------- the Deadbeat: back view, running on the rail
function hunterBack(P, t, { fire = null, still = false } = {}) {
  const ph = t * TAU, run = still ? 0 : 1;
  const bob = run ? -Math.abs(Math.sin(ph)) * 0.05 : 0;
  P.translate(0, bob);
  // legs: from behind, the lifted leg shows as a shorter, raised boot
  for (const s of [-1, 1]) {
    const lift = run * Math.max(0, Math.sin(ph + (s > 0 ? Math.PI : 0))) * 0.3, kick = run * Math.max(0, Math.sin(ph + (s > 0 ? Math.PI : 0) + 0.8)) * 0.1;
    const hip = [s * 0.12, -0.96], foot = [s * 0.13, -lift - kick * 0.3 - bob];
    P.line([hip, [s * 0.13, lerp(hip[1], foot[1], 0.55)]], 0.17, C.trousers, s > 0 ? 0 : -1);
    P.poly([[foot[0] - 0.1, foot[1] - 0.5 + lift * 0.6], [foot[0] + 0.1, foot[1] - 0.5 + lift * 0.6], [foot[0] + 0.1, foot[1]], [foot[0] - 0.1, foot[1]]], C.boot);
    P.rect(foot[0] - 0.105, foot[1] - 0.52 + lift * 0.6, 0.21, 0.07, C.bootCuff);
  }
  // long coat, split tails that flap as he runs
  const sw = run ? Math.sin(ph) * 0.06 : Math.sin(t * TAU) * 0.015;
  for (const s of [-1, 1]) {
    P.poly([[0, -1.5], [s * 0.31, -1.5], [s * 0.37, -1.0], [s * (0.46 + Math.max(0, s * sw)), -0.3 - Math.max(0, -s * sw) * 0.5], [s * 0.04, -0.4], [0, -0.7]], C.coat, s > 0 ? 0 : -0.3);
  }
  P.line([[0, -1.18], [0, -0.68]], 0.03, C.coatD);
  P.rect(-0.26, -1.04, 0.52, 0.06, C.strap); // belt
  // shoulder cape
  P.poly([[-0.32, -1.56], [0.32, -1.56], [0.42, -1.24], [0.22, -1.18], [0, -1.22], [-0.22, -1.18], [-0.42, -1.24]], C.coatD);
  P.poly([[-0.14, -1.56], [0.14, -1.56], [0.16, -1.68], [-0.16, -1.68]], C.coatD); // collar
  // arms out front, guns levelled down the nave (barrels point up the screen)
  for (const s of [-1, 1]) {
    const f = fire === (s < 0 ? 'L' : 'R') || fire === 'B' ? 1 : 0;
    const sh = [s * 0.3, -1.46], el = [s * 0.5, -1.3], hand = [s * (0.6 + f * 0.02), -1.36 - f * 0.1];
    P.line([sh, el, hand], 0.16, C.coat, -0.2);
    P.line([[el[0] + s * 0.05, el[1] - 0.04], [el[0] + s * 0.07, el[1] + 0.04]], 0.17, C.coatD);
    gun(P, hand[0], hand[1] - 0.02, -Math.PI / 2 + s * (0.42 - f * 0.25), s < 0 ? C.widow : C.hymnal, 0.34);
    P.ell(hand[0], hand[1], 0.075, 0.07, C.glove);
  }
  // head: hair to the collar, wide-brimmed hat
  P.ell(0, -1.78, 0.16, 0.17, C.hair);
  P.poly([[-0.17, -1.9], [-0.16, -2.2], [0, -2.26], [0.16, -2.2], [0.17, -1.9]], C.hat);
  P.rect(-0.175, -2.0, 0.35, 0.06, C.band);
  P.ell(0, -1.9, 0.46, 0.09, C.hat, 0.4);
}

// ---------------------------------------------------------------- front view: the menu pose, inspecting a pistol, smoking
// returns the cigarette tip in units, for the live ember and smoke
function hunterFront(P, t, { ready = false } = {}) {
  const br = Math.sin(t * TAU) * 0.012;
  for (const s of [-1, 1]) {
    const x0 = s * 0.12;
    P.line([[x0, -0.98], [x0, -0.46]], 0.16, C.trousers, s > 0 ? 0 : -0.5);
    P.poly([[x0 - 0.1, -0.5], [x0 + 0.1, -0.5], [x0 + 0.09, -0.05], [x0 + s * 0.06 + 0.1, 0], [x0 + s * 0.06 - 0.1, 0], [x0 - 0.09, -0.05]], C.boot);
    P.rect(x0 - 0.105, -0.52, 0.21, 0.07, C.bootCuff);
    P.line([[x0 - 0.09, -0.3], [x0 + 0.09, -0.3]], 0.02, C.silver);
  }
  // coat hanging open
  P.poly([[-0.31, -1.5 + br], [0.31, -1.5 + br], [0.37, -0.95], [0.45, -0.3], [0.2, -0.34], [0.07, -0.62], [-0.07, -0.62], [-0.2, -0.34], [-0.45, -0.3], [-0.37, -0.95]], C.coat);
  P.poly([[-0.14, -1.42 + br], [0.14, -1.42 + br], [0.07, -0.64], [-0.07, -0.64]], C.lining);
  P.poly([[-0.13, -1.44 + br], [0.13, -1.44 + br], [0.12, -0.98], [-0.12, -0.98]], C.vest);
  for (let i = 0; i < 4; i++) P.dot(0.02, -1.36 + i * 0.09 + br, C.silver);
  P.poly([[-0.05, -1.5 + br], [0.05, -1.5 + br], [0.03, -1.42 + br], [-0.03, -1.42 + br]], C.shirt);
  P.poly([[-0.045, -1.45 + br], [0.045, -1.45 + br], [0.02, -1.28 + br], [-0.02, -1.28 + br]], C.cravat);
  P.line([[0.21, -1.44 + br], [-0.17, -1.0]], 0.05, C.strap); // bandolier
  for (let i = 0; i < 6; i++) P.dot(0.17 - i * 0.065, -1.4 + i * 0.075 + br, C.silver);
  P.rect(-0.22, -1.02, 0.44, 0.06, C.strap); P.rect(-0.03, -1.03, 0.06, 0.08, C.brass);
  // capelet + collar
  P.poly([[-0.33, -1.54 + br], [0.33, -1.54 + br], [0.42, -1.22], [0.2, -1.16], [0.13, -1.3], [-0.13, -1.3], [-0.2, -1.16], [-0.42, -1.22]], C.coatD);
  P.poly([[-0.15, -1.54 + br], [0.15, -1.54 + br], [0.17, -1.68 + br], [-0.17, -1.68 + br]], C.coatD);
  // arms: (his) right hand raises the WIDOW to look it over; the HYMNAL hangs in the left
  const u = ready ? 0 : 0.5 + 0.5 * Math.sin(t * TAU);
  // screen-left is his right
  const shR = [-0.3, -1.44 + br], elbR = ready ? [-0.38, -1.18] : [-0.4, -1.16], handR = ready ? [-0.36, -0.92] : [-0.16, -1.36 - u * 0.04];
  P.line([shR, elbR, handR], 0.15, C.coat, -0.2);
  gun(P, handR[0], handR[1], ready ? Math.PI * 0.5 + 0.2 : -Math.PI / 2 - 0.5 + u * 0.25, C.widow, 0.28);
  P.ell(handR[0], handR[1], 0.065, 0.06, C.glove);
  const shL = [0.3, -1.44 + br], elbL = [0.39, -1.16], handL = [0.37, -0.9];
  P.line([shL, elbL, handL], 0.15, C.coat, -0.2);
  gun(P, handL[0], handL[1], Math.PI * 0.5 - 0.25, C.hymnal, 0.26);
  P.ell(handL[0], handL[1], 0.065, 0.06, C.glove);
  // face: stubble, eyes in the hat's shadow, cigarette
  const hy = -1.76 + br;
  P.ell(0, hy - 0.06, 0.17, 0.12, C.hair);
  P.ell(0, hy, 0.14, 0.16, C.skin, 0.3);
  P.ell(0, hy + 0.07, 0.1, 0.06, C.stubble, -0.3);
  P.ell(0, hy + 0.005, 0.11, 0.06, C.skin, 0.3);
  P.rect(-0.1, hy - 0.08, 0.2, 0.045, C.skin, -2.2); // hat shadow
  P.dot(-0.055, hy - 0.03, C.eyeW); P.dot(0.035, hy - 0.03, C.eyeW);
  P.dot(-0.012, hy + 0.02, C.skin);
  P.line([[0.02, hy + 0.08], [0.11, hy + 0.1]], 0.03, C.shirt);
  P.dot(0.115, hy + 0.1, C.ember);
  // hat
  P.ell(0, hy - 0.13, 0.46, 0.09, C.hat, 0.3);
  P.poly([[-0.17, hy - 0.13], [-0.16, hy - 0.42], [0, hy - 0.47], [0.16, hy - 0.42], [0.17, hy - 0.13]], C.hat);
  P.rect(-0.17, hy - 0.24, 0.34, 0.06, C.band);
  P.rect(-0.035, hy - 0.245, 0.07, 0.07, C.silver);
  return [0.115, hy + 0.1];
}

// ---------------------------------------------------------------- side view (facing right), for the camera swing
function hunterSide(P, t) {
  const br = Math.sin(t * TAU) * 0.012;
  P.line([[-0.02, -0.98], [-0.02, -0.46]], 0.17, C.trousers, -0.5);
  P.line([[0.06, -0.98], [0.07, -0.46]], 0.17, C.trousers);
  for (const x0 of [-0.02, 0.07]) { P.poly([[x0 - 0.09, -0.5], [x0 + 0.09, -0.5], [x0 + 0.1, -0.06], [x0 + 0.2, 0], [x0 - 0.1, 0]], C.boot); P.rect(x0 - 0.095, -0.52, 0.19, 0.07, C.bootCuff); }
  P.poly([[-0.2, -1.5 + br], [0.18, -1.5 + br], [0.22, -1.0], [0.24, -0.34], [-0.1, -0.36], [-0.42, -0.3], [-0.3, -0.95]], C.coat);
  P.rect(-0.22, -1.03, 0.43, 0.06, C.strap);
  P.poly([[-0.28, -1.54 + br], [0.2, -1.54 + br], [0.28, -1.2], [-0.36, -1.2]], C.coatD);
  P.poly([[-0.12, -1.54 + br], [0.12, -1.54 + br], [0.14, -1.68 + br], [-0.12, -1.68 + br]], C.coatD);
  P.line([[0.02, -1.44], [0.08, -1.16], [0.12, -0.92]], 0.15, C.coat, -0.2);
  gun(P, 0.12, -0.92, Math.PI * 0.5 - 0.6, C.hymnal, 0.26);
  P.ell(0.12, -0.92, 0.065, 0.06, C.glove);
  const hy = -1.76 + br;
  P.ell(-0.03, hy, 0.15, 0.16, C.hair);
  P.ell(0.04, hy + 0.01, 0.11, 0.15, C.skin, 0.2);
  P.poly([[0.1, hy - 0.02], [0.15, hy + 0.03], [0.1, hy + 0.05]], C.skin);
  P.ell(0.05, hy + 0.08, 0.07, 0.045, C.stubble, -0.3);
  P.line([[0.1, hy + 0.08], [0.2, hy + 0.09]], 0.03, C.shirt); P.dot(0.205, hy + 0.09, C.ember);
  P.ell(0, hy - 0.13, 0.48, 0.085, C.hat, 0.3);
  P.poly([[-0.17, hy - 0.13], [-0.15, hy - 0.42], [0.02, hy - 0.47], [0.16, hy - 0.41], [0.17, hy - 0.13]], C.hat);
  P.rect(-0.17, hy - 0.24, 0.34, 0.06, C.band);
}

// ---------------------------------------------------------------- Husk: gaunt, hunched ghoul in grave rags
function husk(P, t) {
  const ph = t * TAU, step = Math.sin(ph), sway = Math.sin(ph) * 0.05, arm = Math.cos(ph) * 0.18;
  const skin = '#8e9a6e', bone = '#ded2b0', rag = '#4a3c30';
  for (const [s, k] of [[-1, step], [1, -step]]) {
    const hip = [s * 0.14, -0.98], knee = [s * 0.17 + k * 0.08, -0.5 - Math.max(0, k) * 0.06], foot = [s * 0.16 - k * 0.04, -0.02 - Math.max(0, k) * 0.1];
    P.line([hip, knee], 0.15, skin, s < 0 ? -0.8 : 0); P.line([knee, foot], 0.12, skin, s < 0 ? -0.8 : 0);
    P.poly([[foot[0] - 0.08, foot[1] + 0.02], [foot[0] + 0.16, foot[1] + 0.02], [foot[0] + 0.1, foot[1] - 0.07], [foot[0] - 0.06, foot[1] - 0.08]], bone);
    P.ell(knee[0], knee[1], 0.07, 0.06, bone);
  }
  P.poly([[-0.26, -1.05], [0.26, -1.05], [0.3, -0.72], [0.16, -0.62], [0.06, -0.74], [-0.08, -0.6], [-0.2, -0.75], [-0.3, -0.68]], rag);
  P.save(); P.translate(sway, 0);
  P.poly([[-0.27, -1.0], [-0.36, -1.45], [-0.24, -1.82], [0.02, -1.95], [0.24, -1.86], [0.34, -1.5], [0.27, -1.0]], skin);
  P.poly([[-0.2, -1.05], [0.2, -1.05], [0.17, -1.25], [-0.17, -1.25]], skin, -1);
  for (let i = 0; i < 4; i++) { const y = -1.33 - i * 0.12; P.line([[-0.25 + i * 0.02, y + 0.03], [-0.05, y - 0.02]], 0.05, bone); P.line([[0.05, y - 0.02], [0.25 - i * 0.02, y + 0.03]], 0.05, bone); }
  P.line([[0, -1.28], [0, -1.8]], 0.05, bone);
  P.ell(0.13, -1.18, 0.07, 0.045, '#9a1a1a');
  for (const [s, a] of [[-1, arm], [1, -arm]]) {
    const sh = [s * 0.3, -1.78], el = [s * 0.55, -1.38 + a], wr = [s * 0.5, -0.92 + a];
    P.line([sh, el], 0.13, skin, s < 0 ? -0.5 : 0); P.line([el, wr], 0.1, skin, s < 0 ? -0.5 : 0);
    for (let f = -1; f <= 1; f++) P.line([wr, [wr[0] + s * 0.03 + f * 0.05, wr[1] + 0.12], [wr[0] + f * 0.07, wr[1] + 0.24]], 0.045, bone);
  }
  P.ell(0.04, -2.06, 0.2, 0.25, skin);
  P.poly([[-0.1, -1.97], [0.18, -1.97], [0.15, -1.78 - Math.abs(step) * 0.05], [-0.07, -1.78 - Math.abs(step) * 0.05]], C.void);
  for (let i = 0; i < 4; i++) P.dot(-0.06 + i * 0.07, -1.95, bone);
  P.ell(-0.05, -2.1, 0.065, 0.055, C.void); P.ell(0.13, -2.1, 0.065, 0.055, C.void);
  const s2 = Math.sin(ph) * 0.02;
  P.dot(-0.05 + s2, -2.11, '#ffe43a!'); P.dot(0.13 + s2, -2.11, '#ffe43a!');
  P.restore();
}

// ---------------------------------------------------------------- Gorebellow: bloated butcher-demon with a belly maw and a cleaver
function bellow(P, t) {
  const ph = t * TAU, br = Math.sin(ph) * 0.05, open = 0.17 + (Math.sin(ph) * 0.5 + 0.5) * 0.17;
  const hide = '#a8604e', bone = '#e8dcc2';
  for (const s of [-1, 1]) { P.poly([[s * 0.35, -0.8], [s * 0.75, -0.8], [s * 0.72, -0.1], [s * 0.38, -0.1]], hide, -0.8); P.poly([[s * 0.3, -0.14], [s * 0.82, -0.14], [s * 0.86, 0], [s * 0.26, 0]], '#3a241c'); }
  P.ell(0, -1.4, 1.02 + br, 0.88 - br, hide);
  P.ell(-0.38, -1.78, 0.42, 0.28, hide, 0.8);
  P.ell(0, -1.25, 0.6, open + 0.06, '#5a1018');
  P.ell(0, -1.25, 0.55, open, C.void);
  P.ell(0.05, -1.25 + open * 0.45, 0.3, open * 0.45, '#b03040');
  for (let i = -4; i <= 4; i++) { const xx = i * 0.12; P.poly([[xx - 0.05, -1.25 - open], [xx, -1.25 - open + 0.15], [xx + 0.05, -1.25 - open]], bone); P.poly([[xx - 0.05, -1.25 + open], [xx, -1.25 + open - 0.15], [xx + 0.05, -1.25 + open]], bone); }
  for (let i = 0; i < 6; i++) { const xx = -0.8 + i * 0.1, yy = -1.73 - i * 0.07; P.line([[xx - 0.04, yy - 0.06], [xx + 0.04, yy + 0.06]], 0.04, '#3a1414'); }
  P.line([[0.55, -1.85], [0.7, -1.7], [0.62, -1.62]], 0.05, '#a0a0aa');
  P.line([[-0.9, -1.75], [-1.25, -1.35 + br * 3], [-1.2, -1.0]], 0.26, hide, -0.6);
  P.ell(-1.2, -0.98, 0.13, 0.11, hide);
  P.poly([[1.24, -2.25], [1.36, -2.25], [1.38, -2.95], [1.64, -2.95], [1.6, -2.45], [1.36, -2.4]], '#b0b0bc');
  P.rect(1.37, -2.98, 0.27, 0.1, '#8a1a1a');
  P.line([[0.9, -1.75], [1.25, -1.95 - br * 3], [1.3, -2.3]], 0.26, hide);
  P.ell(0, -2.36, 0.3, 0.27, hide, 0.3);
  for (const s of [-1, 1]) { P.poly([[s * 0.18, -2.5], [s * 0.52, -2.95], [s * 0.44, -2.68], [s * 0.08, -2.58]], '#5a4632'); P.poly([[s * 0.1, -2.24], [s * 0.18, -2.04], [s * 0.21, -2.26]], bone); }
  P.rect(-0.12, -2.28, 0.24, 0.07, C.void);
  P.dot(-0.1, -2.42, '#ff7010!'); P.dot(0.08, -2.42, '#ff7010!'); P.dot(-0.06, -2.42, '#ff7010!'); P.dot(0.04, -2.42, '#ff7010!');
}

// ---------------------------------------------------------------- Shrieker: flayed winged skull
function shrieker(P, t) {
  const flap = Math.sin(t * TAU), bone = '#e6dcc2';
  for (const s of [-1, 1]) {
    const tip = [s * 1.05, -0.95 - flap * 0.42], mid = [s * 0.62, -0.72 - flap * 0.25];
    P.poly([[s * 0.15, -0.55], tip, [s * 0.95, -0.55 - flap * 0.15], [s * 1.0, -0.3 - flap * 0.05], [s * 0.7, -0.25], [s * 0.72, -0.08], [s * 0.42, -0.2], [s * 0.2, -0.3]], '#7a2c3e');
    P.line([[s * 0.15, -0.55], mid, tip], 0.06, bone);
    for (const k of [0.55, 0.85]) P.line([mid, [s * (0.4 + k * 0.6), -0.2 - flap * 0.1 * k]], 0.035, '#cfc3a8');
  }
  P.line([[0, -0.3], [0.05, -0.05], [-0.04, 0.15], [0.02, 0.3]], 0.06, bone);
  P.ell(0, -0.52, 0.32, 0.34, bone);
  P.poly([[-0.2, -0.3], [0.2, -0.3], [0.16, -0.12], [-0.16, -0.12]], bone, -0.6);
  P.ell(0, -0.17, 0.11, 0.08 + Math.abs(flap) * 0.06, C.void);
  P.ell(-0.12, -0.56, 0.09, 0.085, C.void); P.ell(0.12, -0.56, 0.09, 0.085, C.void);
  P.dot(-0.12, -0.56, '#ff2a3a!'); P.dot(0.12, -0.56, '#ff2a3a!');
  P.line([[0, -0.84], [0.03, -0.7], [-0.01, -0.64]], 0.03, '#8a7a6a');
}

// ---------------------------------------------------------------- The Cantor: organ-backed choir demon (live glows drawn by the world)
function cantor(P, t) {
  const breathe = Math.round(Math.sin(t * TAU) * 1) * 0.1, sing = 0.15 + Math.abs(Math.sin(t * TAU * 2)) * 0.2;
  for (let i = -5; i <= 5; i++) {
    const xx = i * 0.55, h = 6.5 + (5 - Math.abs(i)) * 0.7;
    P.rect(xx - 0.22, -h - 2, 0.44, h, i % 2 ? '#a88850' : '#9a7a48');
    P.rect(xx - 0.13, -h - 1.95, 0.26, 0.35, C.void);
    P.ell(xx, -2 - h * 0.45, 0.25, 0.08, '#d8aa48');
  }
  P.poly([[-2.5, 0], [-1.9, -5.7], [1.9, -5.7], [2.5, 0], [1.6, -0.4], [0.8, 0], [0, -0.35], [-0.8, 0], [-1.6, -0.4]], '#4a1a24');
  P.poly([[-0.25, -5.6], [0.25, -5.6], [0.3, -0.2], [-0.3, -0.2]], '#7a1e28');
  P.line([[-0.3, -5.6], [-0.3, -0.3]], 0.09, '#d0a848'); P.line([[0.3, -5.6], [0.3, -0.3]], 0.09, '#d0a848');
  P.ell(0, -4.6 + breathe, 1.45, 1.25, '#9a4248');
  for (let i = 0; i < 5; i++) { // ribs over the open chest
    const pts = []; for (let k = 0; k <= 10; k++) { const a = Math.PI * (0.05 + 0.9 * k / 10); pts.push([Math.cos(a) * (1.25 - i * 0.12), -4.1 - i * 0.33 + breathe + Math.sin(a) * 0.26]); }
    P.line(pts, 0.14, '#e2d4ba');
  }
  P.ell(0, -4.6 + breathe, 0.42, 0.42, '#d01420');
  for (const s of [-1, 1]) {
    P.line([[s * 1.9, -5.2], [s * 3.4, -3.6], [s * 3.2, -2]], 0.62, '#5a2028');
    for (let k = 0; k < 5; k++) P.ell(s * 3.2, -1.8 + k * 0.3, 0.1, 0.12, '#a0a0b0');
  }
  for (const [hx, hs] of [[-0.95, 0.65], [0.95, 0.65], [0, 0.85]]) {
    P.ell(hx, -6.5, 0.55 * hs / 0.85, 0.7 * hs / 0.85, '#ccb89e');
    P.ell(hx, -6.25, 0.18 * hs, sing * hs, C.void);
    P.ell(hx - 0.18 * hs, -6.72, 0.12 * hs, 0.08, C.void); P.ell(hx + 0.18 * hs, -6.72, 0.12 * hs, 0.08, C.void);
  }
  for (let i = -3; i <= 3; i++) P.poly([[i * 0.4 - 0.14, -7.1], [i * 0.5, -8.1 - (3 - Math.abs(i)) * 0.25], [i * 0.4 + 0.14, -7.1]], '#d8aa48');
}

// ---------------------------------------------------------------- props
function candelabra(P) {
  P.rect(-0.18, -0.06, 0.36, 0.06, '#8a6a30');
  P.line([[0, -0.06], [0, -1.3]], 0.07, '#a07a34');
  P.line([[-0.3, -1.2], [-0.3, -1.3], [0.3, -1.3], [0.3, -1.2]], 0.05, '#a07a34');
  for (const x of [-0.3, 0, 0.3]) { P.rect(x - 0.04, -1.48, 0.08, 0.18, '#ece0c4'); P.dot(x, -1.52, '#fff0b0!'); P.dot(x, -1.56, '#ffb040!'); }
}
function sconce(P) {
  P.rect(-0.05, -0.5, 0.1, 0.5, '#5a4a40');
  P.poly([[-0.14, -0.5], [0.14, -0.5], [0.1, -0.62], [-0.1, -0.62]], '#8a6a30');
  P.ell(0, -0.78, 0.1, 0.18, '#ff7a18!'); P.ell(0, -0.74, 0.05, 0.1, '#ffe080!');
}
function skulls(P) {
  const pile = [[-0.5, 0.18], [-0.17, 0.18], [0.16, 0.18], [0.49, 0.18], [-0.33, 0.46], [0, 0.46], [0.33, 0.46], [-0.16, 0.73], [0.17, 0.73], [0, 0.98]];
  for (const [ox, oy] of pile) {
    P.ell(ox, -oy - 0.02, 0.16, 0.15, '#d8ccb0'); P.rect(ox - 0.09, -oy + 0.06, 0.18, 0.08, '#c8bc9e');
    P.ell(ox - 0.06, -oy - 0.02, 0.045, 0.045, C.void); P.ell(ox + 0.06, -oy - 0.02, 0.045, 0.045, C.void);
  }
}
function gibbet(P) {
  P.translate(0, -0.8);
  P.ell(0, -0.55, 0.13, 0.12, '#d8ccb0'); P.line([[0, -0.4], [0, 0.4]], 0.06, '#d8ccb0');
  for (let i = 0; i <= 4; i++) P.line([[-0.4 + i * 0.2, -0.75], [-0.4 + i * 0.2, 0.75]], 0.045, '#5a5050');
  P.line([[-0.42, -0.75], [0.42, -0.75]], 0.06, '#6a6060'); P.line([[-0.42, 0.75], [0.42, 0.75]], 0.06, '#6a6060');
  P.poly([[-0.42, -0.75], [0, -0.98], [0.42, -0.75]], '#5a5050');
}
function stake(P, t, f) {
  const h = 4 + (f % 3) * 1.3;
  P.poly([[-0.32, 0], [-0.08, -h], [0.08, -h], [0.32, 0]], '#3a1814');
  P.line([[-0.2, -h * 0.3], [0.2, -h * 0.35]], 0.06, '#5a2a20');
  P.ell(0, -h * 0.6, 0.3, 0.28, '#d8ccb0'); P.ell(-0.1, -h * 0.6, 0.07, 0.07, C.void); P.ell(0.1, -h * 0.6, 0.07, 0.07, C.void);
  P.dot(-0.1, -h * 0.6, '#ff5a20!'); P.dot(0.1, -h * 0.6, '#ff5a20!');
}


// ---------------------------------------------------------------- stage props
function bell(P) {
  P.rect(-0.9, -1.75, 1.8, 0.16, '#5a3a24'); // yoke
  P.line([[0, -1.6], [0, -1.45]], 0.1, '#3a3036');
  P.poly([[-0.28, -1.48], [0.28, -1.48], [0.4, -1.0], [0.62, -0.42], [0.66, -0.3], [-0.66, -0.3], [-0.62, -0.42], [-0.4, -1.0]], '#9a6a2c');
  P.rect(-0.68, -0.36, 1.36, 0.1, '#c89a48');
  P.ell(0.08, -0.2, 0.1, 0.1, '#3a3036');
  P.line([[-0.4, -1.0], [0.4, -1.0]], 0.05, '#c89a48');
}
function gallows(P, t) {
  const sw = Math.sin(t * TAU) * 0.06;
  P.rect(-1.25, -4.3, 0.24, 4.3, '#5a3e2a'); P.rect(1.01, -4.3, 0.24, 4.3, '#5a3e2a', -0.6);
  P.rect(-1.4, -4.5, 2.8, 0.24, '#6a4a32');
  P.line([[-1.0, -3.6], [-0.6, -4.26]], 0.14, '#5a3e2a'); P.line([[1.0, -3.6], [0.6, -4.26]], 0.14, '#5a3e2a', -0.6);
  // the hanged man: hooded, limp, turning slowly on the rope
  P.save(); P.translate(0, -4.26); P.rotate(sw);
  P.line([[0, 0], [0, 0.75]], 0.05, '#a08a5a');
  P.ell(0, 0.98, 0.17, 0.22, '#7a6a4a'); // sackcloth hood
  P.poly([[-0.24, 1.18], [0.24, 1.18], [0.27, 2.0], [-0.27, 2.0]], '#4a3c38');
  P.line([[-0.24, 1.25], [-0.3, 1.95]], 0.1, '#4a3c38', -0.6); P.line([[0.24, 1.25], [0.3, 1.95]], 0.1, '#4a3c38');
  P.line([[-0.1, 2.0], [-0.12, 2.75]], 0.12, '#2e2a30'); P.line([[0.1, 2.0], [0.14, 2.72]], 0.12, '#2e2a30', -0.6);
  P.dot(0.05, 1.5, '#8a1010');
  P.restore();
}
function lantern(P, t) {
  P.rect(-0.06, -2.6, 0.12, 2.6, '#3a3036');
  P.line([[0, -2.55], [0.42, -2.55]], 0.08, '#3a3036');
  P.rect(0.3, -2.45, 0.24, 0.34, '#2a2228');
  P.rect(0.34, -2.4, 0.16, 0.24, '#ffc060!');
  P.dot(0.42, -2.28, '#fff0c0!');
}
function crow(P, t, f) {
  const up = f % 2;
  P.ell(0, -0.16, 0.14, 0.1, '#1e1a26');
  P.ell(0.13, -0.26, 0.07, 0.065, '#1e1a26');
  P.poly([[0.19, -0.28], [0.29, -0.25], [0.19, -0.23]], '#6a6060');
  P.poly([[-0.12, -0.18], [-0.32, -0.12], [-0.12, -0.1]], '#1e1a26');
  if (up) P.poly([[-0.05, -0.2], [-0.25, -0.5], [0.08, -0.22]], '#2a2434');
  P.dot(0.15, -0.28, '#ff3020!');
  P.line([[0, -0.06], [0, 0]], 0.03, '#4a4040');
}
function brazier(P) {
  P.line([[-0.35, 0], [0, -0.7]], 0.07, '#3a3036'); P.line([[0.35, 0], [0, -0.7]], 0.07, '#3a3036');
  P.poly([[-0.42, -0.95], [0.42, -0.95], [0.3, -0.68], [-0.3, -0.68]], '#4a3a36');
  P.rect(-0.44, -1.0, 0.88, 0.07, '#7a6050');
  P.poly([[-0.34, -0.98], [-0.2, -1.4], [-0.08, -1.15], [0.04, -1.55], [0.16, -1.2], [0.3, -1.35], [0.36, -0.98]], '#ff6a14!');
  P.poly([[-0.2, -0.98], [-0.06, -1.25], [0.06, -1.05], [0.18, -1.2], [0.22, -0.98]], '#ffd060!');
}
function sarcophagus(P) {
  P.poly([[-1.05, 0], [1.05, 0], [1.0, -0.75], [-1.0, -0.75]], '#6a7470');
  P.poly([[-1.12, -0.75], [1.12, -0.75], [1.04, -0.92], [-1.04, -0.92]], '#7e8a84');
  P.ell(-0.62, -0.98, 0.16, 0.12, '#8e9a94'); // carved effigy on the lid
  P.poly([[-0.46, -1.04], [0.7, -1.04], [0.76, -0.92], [-0.46, -0.92]], '#8e9a94', -0.3);
  P.line([[-0.2, -1.06], [0.1, -1.06]], 0.08, '#9aa6a0');
  for (let i = 0; i < 4; i++) P.rect(-0.85 + i * 0.5, -0.6, 0.3, 0.36, '#58625e', -0.6);
  for (const x of [0.86, 0.98]) { P.rect(x - 0.035, -1.16, 0.07, 0.22, '#ece0c4'); P.dot(x, -1.2, '#ffb040!'); }
}
function skullCandle(P) {
  P.ell(0, -0.18, 0.18, 0.17, '#d8ccb0'); P.rect(-0.1, -0.06, 0.2, 0.08, '#c8bc9e');
  P.ell(-0.07, -0.18, 0.05, 0.05, C.void); P.ell(0.07, -0.18, 0.05, 0.05, C.void);
  P.rect(-0.05, -0.62, 0.1, 0.3, '#e8dcbc'); P.line([[0.05, -0.4], [0.08, -0.3]], 0.03, '#e8dcbc');
  P.dot(0, -0.66, '#fff0b0!'); P.dot(0, -0.7, '#ffb040!');
}
function angel(P) { // a gilded statue with its face in its hands
  P.poly([[-0.5, 0], [0.5, 0], [0.42, -0.3], [-0.42, -0.3]], '#b89a5a');
  P.poly([[-0.3, -0.3], [0.3, -0.3], [0.22, -1.9], [-0.22, -1.9]], '#e0d2b4');
  for (const s of [-1, 1]) P.poly([[s * 0.2, -1.8], [s * 0.95, -2.5], [s * 0.85, -1.6], [s * 0.7, -1.2], [s * 0.3, -1.1]], '#f0e6cc', s < 0 ? 0 : -0.4);
  P.ell(0, -2.08, 0.16, 0.19, '#e0d2b4');
  P.line([[-0.18, -1.7], [-0.08, -2.0]], 0.1, '#d6c8a8'); P.line([[0.18, -1.7], [0.08, -2.0]], 0.1, '#d6c8a8');
  P.ell(0, -2.3, 0.22, 0.05, '#ffd860!');
  P.line([[0.04, -1.98], [0.05, -1.6]], 0.03, '#a01020');
}

export function bakeCast() {
  const H = { wU: 1.6, hU: 2.35, ppu: 22 };
  const back = { run: [], fireL: [], fireR: [], fireB: [] };
  for (const k of Object.keys(back)) back[k] = bakePixel((P, t) => hunterBack(P, t, { fire: k === 'run' ? null : k.slice(4) }), { ...H, frames: 6 });
  return {
    husk: bakePixel(husk, { wU: 1.4, hU: 2.4, ppu: 20, frames: 4 }),
    bellow: bakePixel(bellow, { wU: 3.4, hU: 3.1, ppu: 17, frames: 4 }),
    shrieker: bakePixel(shrieker, { wU: 2.3, hU: 1.4, ppu: 20, frames: 4 }),
    cantor: bakePixel(cantor, { wU: 7.6, hU: 8.6, ppu: 11, frames: 4 }),
    hunter: {
      back,
      stand: bakePixel((P, t) => hunterBack(P, t, { still: true }), { ...H, frames: 2 }),
      front: bakePixel((P, t) => hunterFront(P, t), { ...H, frames: 4 }),
      ready: bakePixel((P, t) => hunterFront(P, t, { ready: true }), { ...H, frames: 2 }),
      side: bakePixel(hunterSide, { ...H, frames: 2 }),
      mouth: [0.115, -1.66],
    },
    props: {
      candelabra: bakePixel(candelabra, { wU: 0.8, hU: 1.6, ppu: 20 })[0],
      sconce: bakePixel(sconce, { wU: 0.4, hU: 1.0, ppu: 20 })[0],
      skulls: bakePixel(skulls, { wU: 1.4, hU: 1.2, ppu: 18 })[0],
      gibbet: bakePixel(gibbet, { wU: 1.0, hU: 1.9, ppu: 18 })[0],
      bell: bakePixel(bell, { wU: 1.9, hU: 1.9, ppu: 18 })[0],
      gallows: bakePixel(gallows, { wU: 3.0, hU: 4.6, ppu: 14, frames: 4 }),
      lantern: bakePixel(lantern, { wU: 1.2, hU: 2.7, ppu: 16 })[0],
      crow: bakePixel(crow, { wU: 0.7, hU: 0.6, ppu: 20, frames: 2 }),
      brazier: bakePixel(brazier, { wU: 1.0, hU: 1.6, ppu: 18 })[0],
      sarcophagus: bakePixel(sarcophagus, { wU: 2.3, hU: 1.3, ppu: 16 })[0],
      skullCandle: bakePixel(skullCandle, { wU: 0.5, hU: 0.8, ppu: 20 })[0],
      angel: bakePixel(angel, { wU: 2.0, hU: 2.6, ppu: 16 })[0],
      stakes: [0, 1, 2].map((f) => bakePixel((P, t) => stake(P, t, f), { wU: 0.8, hU: 6.8, ppu: 12 })[0]),
    },
  };
}
