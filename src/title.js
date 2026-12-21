import {art,relic} from './requiem.js?v=109';
import { MENU_THEME } from './song.js?v=61';
// DEADBEAT — title art: pixel-art wordmark, startup logo sting and the beat-synced title. Original art, drawn in code.
//
// Cost: everything is pre-rendered once at load into small bitmaps (letters with outline and shading, a glow, sheen
// frames, heart-monitor traces). Per frame the title draws 3-4 images into one ~120x40 canvas that CSS scales up with
// nearest-neighbour; the sting draws about a dozen images into one canvas at a fifth of screen resolution and the 3D
// world is not drawn at all while it plays. The beat pulse on the title is a CSS transform (compositor only).

// one beat of the menu theme "Iron Resolve" (about 98 BPM; the title follows its beat map, this is only the average)
const MENU_BEAT_S = (() => { const b = MENU_THEME.beats; return (b[b.length - 1] - b[0]) / (b.length - 1); })();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

// ---------------------------------------------------------------- glyphs (blackletter-metal, 14 rows, '#' = ink)
const GLYPH = {
  D: [
    '##.........',
    '########...',
    '.###..####.',
    '.###...###.',
    '.###....###',
    '.###....###',
    '.###....###',
    '.###....###',
    '.###....###',
    '.###....###',
    '.###...###.',
    '.###..###..',
    '#######....',
    '#..........',
  ],
  E: [
    '##........',
    '#########.',
    '.###...##.',
    '.###....#.',
    '.###......',
    '.###..#...',
    '.######...',
    '.###..#...',
    '.###......',
    '.###......',
    '.###....#.',
    '.###...##.',
    '#########.',
    '#.........',
  ],
  A: [
    '.....#.....',
    '....###....',
    '....###....',
    '...#####...',
    '...##.###..',
    '..###.###..',
    '..##...###.',
    '.#########.',
    '.##.....###',
    '###.....###',
    '###.....###',
    '###.....###',
    '####...####',
    '#.........#',
  ],
  B: [
    '##.........',
    '########...',
    '.###..###..',
    '.###...###.',
    '.###...###.',
    '.###..###..',
    '.#######...',
    '.###..####.',
    '.###...###.',
    '.###....###',
    '.###....###',
    '.###...###.',
    '########...',
    '#..........',
  ],
  T: [
    '#.........#',
    '###########',
    '##..###..##',
    '#...###...#',
    '....###....',
    '....###....',
    '....###....',
    '....###....',
    '....###....',
    '....###....',
    '....###....',
    '....###....',
    '..#######..',
    '....#.#....',
  ],
};
const HEART = [ // a classic heart: two round lobes meeting in a dip, tapering to a point
  '..###...###..',
  '.#####.#####.',
  '#############',
  '#############',
  '#############',
  '#############',
  '.###########.',
  '..#########..',
  '...#######...',
  '....#####....',
  '.....###.....',
  '......#......',
];
const WORD = 'DEADBEAT', SEAM = 4;          // DEAD | BEAT: the heartbeat spikes up through the seam
const GH = 14, PAD = 5, GAP = 1, SEAM_GAP = 3, ECG_DROP = 4, ECG_ROOM = 6;

function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
// The old CSS title's chrome-and-blood gradient, as stops by row
const STOPS = [[0, '#ffffff'], [0.36, '#e8e2dc'], [0.5, '#9a8c86'], [0.57, '#f4ece6'], [0.8, '#d0a8a0'], [1, '#b00c1c']].map(([k, c]) => [k, hexRgb(c)]);
function grad(f) {
  for (let i = 1; i < STOPS.length; i++) if (f <= STOPS[i][0]) { const [k0, c0] = STOPS[i - 1], [k1, c1] = STOPS[i]; return mix(c0, c1, (f - k0) / (k1 - k0)); }
  return STOPS[STOPS.length - 1][1];
}
const OUTLINE = hexRgb('#1a0306'), SHADOW = hexRgb('#4a0610');

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function maskOf(rows) { const h = rows.length, w = Math.max(...rows.map((r) => r.length)); const m = new Uint8Array(w * h); rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) m[y * w + x] = r[x] === '#' ? 1 : 0; }); return { w, h, m }; }

// One sprite from a mask: shaded ink, bevel light from the upper left, dark outline, a drop shadow below-right.
// Returns { cv, w, h, ink } where ink marks ink pixels (for the sheen) in sprite coordinates.
function shadeSprite({ w, h, m }, colour, shadow = true) {
  const W = w + 3, H = h + 3, ox = 1, oy = 1, img = new ImageData(W, H), d = img.data, ink = new Uint8Array(W * H);
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? m[y * w + x] : 0);
  const put = (x, y, c, a = 255) => { const i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = a; };
  const near = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (at(x + i, y + j)) return true; return false; };
  // shadow: the outlined silhouette shifted 1 right, 2 down
  if (shadow) for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (near(x, y)) { const X = x + ox + 1, Y = y + oy + 2; if (X < W && Y < H) put(X, Y, SHADOW, 235); }
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    if (at(x, y) || !near(x, y)) continue;
    put(x + ox, y + oy, OUTLINE);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!at(x, y)) continue;
    let c = colour(x, y, w, h);
    const lit = !at(x - 1, y) || !at(x, y - 1), dark = !at(x + 1, y) || !at(x, y + 1);
    if (lit && !dark) c = mix(c, [255, 250, 236], 0.45); else if (dark && !lit) c = mix(c, [40, 6, 16], 0.38);
    put(x + ox, y + oy, c); ink[(y + oy) * W + x + ox] = 1;
  }
  const cv = canvas(W, H); cv.getContext('2d').putImageData(img, 0, 0);
  return { cv, w: W, h: H, ink, img };
}

const letterColour = (x, y, w, h) => grad(y / (h - 1));
const heartColour = (x, y, w, h) => { const k = (x + y) / (w + h); return mix(mix(hexRgb('#ff6a6a'), hexRgb('#c00818'), clamp(k * 1.6, 0, 1)), hexRgb('#4a0010'), clamp(k * 2 - 1, 0, 1)); };

// Heart-monitor trace as two pixel bitmaps (dim and bright) over a given width. ys(x) gives the trace height; columns are
// joined vertically so the spikes stay solid at any size.
function traceBitmaps(W, H, ys, xa = 0, xb = W) {
  const dim = canvas(W, H), hot = canvas(W, H), a = dim.getContext('2d'), b = hot.getContext('2d');
  a.fillStyle = '#a0141f'; b.fillStyle = '#ff3a48';
  let prev = Math.round(ys(xa));
  for (let x = xa; x < xb; x++) {
    const y = Math.round(ys(x)), y0 = Math.min(prev, y), y1 = Math.max(prev, y);
    a.fillRect(x, y0, 1, y1 - y0 + 1); b.fillRect(x, y0, 1, y1 - y0 + 1); prev = y;
  }
  b.globalCompositeOperation = 'source-atop'; b.fillStyle = 'rgba(255,220,200,.55)'; b.fillRect(0, 0, W, H); // hot core leans white
  return { dim, hot };
}
// A QRS complex centred at c: small P bump before, sharp spike up (to `up` px above the line), a dip, a T bump after
function qrs(x, c, up, k = 1) {
  const d = x - c;
  if (d >= -1 && d < 0) return -up * (d + 1);
  if (d >= 0 && d < 1) return -up * (1 - d) + ECG_DROP * k * d;
  if (d >= 1 && d < 2.5) return ECG_DROP * k * (1 - (d - 1) / 1.5);
  if (d >= -9 && d < -4) return -1.4 * k * Math.sin((d + 9) / 5 * Math.PI);
  if (d >= 5 && d < 13) return -2.2 * k * Math.sin((d - 5) / 8 * Math.PI);
  return 0;
}

// ---------------------------------------------------------------- the logo, built once
export function buildLogo() {
  const letters = [];
  let x = PAD;
  for (let i = 0; i < WORD.length; i++) {
    if (i === SEAM) x += SEAM_GAP - GAP;
    const s = shadeSprite(maskOf(GLYPH[WORD[i]]), letterColour);
    letters.push({ ...s, x: x - 1, y: PAD - 1 }); x += s.w - 3 + GAP;
  }
  const W = x - GAP + PAD + 1, H = PAD + GH + 3 + ECG_ROOM + ECG_DROP + PAD - 2;
  const seamX = Math.round((letters[SEAM - 1].x + letters[SEAM - 1].w - 2 + letters[SEAM].x + 1) / 2);
  const baseY = PAD + GH + 3;
  // ink layer (all letters), and its sheen frames
  const base = canvas(W, H), bc = base.getContext('2d');
  for (const L of letters) bc.drawImage(L.cv, L.x, L.y);
  const inkImg = bc.getImageData(0, 0, W, H), inkMask = new Uint8Array(W * H);
  for (const L of letters) for (let y = 0; y < L.h; y++) for (let x2 = 0; x2 < L.w; x2++) if (L.ink[y * L.w + x2]) inkMask[(y + L.y) * W + x2 + L.x] = 1;
  const SHEEN = 14, sheen = [];
  for (let f = 0; f < SHEEN; f++) {
    const c0 = -10 + (W + 20) * f / (SHEEN - 1), im = new ImageData(new Uint8ClampedArray(inkImg.data), W, H), d = im.data;
    for (let y = 0; y < H; y++) for (let x2 = 0; x2 < W; x2++) {
      if (!inkMask[y * W + x2]) continue;
      const u = Math.abs(x2 + y * 0.7 - c0); if (u > 3) continue;
      const k = u < 1.2 ? 0.75 : 0.35, i = (y * W + x2) * 4;
      d[i] += (255 - d[i]) * k; d[i + 1] += (250 - d[i + 1]) * k; d[i + 2] += (240 - d[i + 2]) * k;
    }
    const cv = canvas(W, H); cv.getContext('2d').putImageData(im, 0, 0); sheen.push(cv);
  }
  // glow: the silhouette blurred (box blur, done once) and tinted blood red
  const glow = canvas(W, H); {
    const a = new Float32Array(W * H), t = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) a[i] = inkImg.data[i * 4 + 3] > 0 ? 1 : 0;
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < H; y++) for (let x2 = 0; x2 < W; x2++) { let s = 0, n = 0; for (let k = -2; k <= 2; k++) { const X = x2 + k; if (X >= 0 && X < W) { s += a[y * W + X]; n++; } } t[y * W + x2] = s / n; }
      for (let y = 0; y < H; y++) for (let x2 = 0; x2 < W; x2++) { let s = 0, n = 0; for (let k = -2; k <= 2; k++) { const Y = y + k; if (Y >= 0 && Y < H) { s += t[Y * W + x2]; n++; } } a[y * W + x2] = s / n; }
    }
    const im = new ImageData(W, H);
    for (let i = 0; i < W * H; i++) { const v = Math.min(1, a[i] * 1.25); im.data[i * 4] = 230; im.data[i * 4 + 1] = 12 + v * 22; im.data[i * 4 + 2] = 34; im.data[i * 4 + 3] = Math.round(v * v * 170); }
    glow.getContext('2d').putImageData(im, 0, 0);
  }
  // the logo's own heart-monitor line: flat under DEAD, a spike up through the seam, a beat under BEAT
  const ecg = traceBitmaps(W, H, (px) => baseY + qrs(px, seamX, baseY - PAD + 1), PAD - 2, W - PAD + 2);
  const heart = shadeSprite(maskOf(HEART), heartColour, false);
  return { W, H, letters, base, sheen, glow, ecg, seamX, baseY, heart };
}

// ---------------------------------------------------------------- the title: beat-synced wordmark on a canvas
// beat: the music's beat position (float) or null before the music starts (then a slow, failing heart).
export class Title {
  constructor(logo) {
    this.L = logo; this.cvs = []; this.flash = 0; this.lastNow = 0; this.clk = null;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  attach(cv) { // a <canvas> inside an <h1>: sized to the logo, scaled by CSS
    cv.width = this.L.W; cv.height = this.L.H; cv.style.setProperty('--ar', (this.L.W / this.L.H).toFixed(4));
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    const e = { cv, g, host: cv.closest('h1') || cv, ov: cv.closest('.ov') }; this.cvs.push(e); this.paint(e, 0, 0.6, 0.5, 0); return e;
  }
  // Smooth music clock: iOS's audio clock moves in buffer-sized steps, so extrapolate by frame time and pull toward it.
  beatOf(eng, now) {
    if (!eng || !eng.menuSrc || eng.menuAt == null) { this.clk = null; return null; }
    const raw = eng.menuBeat(eng.ctx.currentTime - (eng.ctx.outputLatency || 0)); // follows the theme's beat map and its loop
    const C = this.clk;
    if (!C || now - C.at > 120) { this.clk = { b: raw, at: now }; return raw; }
    const pred = C.b + (now - C.at) / (MENU_BEAT_S * 1000), err = raw - pred;
    C.b = Math.abs(err) > 0.25 ? raw : pred + err * 0.1; C.at = now; return C.b;
  }
  jolt() { this.flash = 1; } // the first tap: a defibrillator kick
  frame(now, eng) {
    const dt = Math.min(0.05, (now - (this.lastNow || now)) / 1000); this.lastNow = now;
    this.flash = Math.max(0, this.flash - dt * 2.2);
    let beat = this.beatOf(eng, now), alive = beat != null && beat >= 0;
    if (!alive) beat = now / 1000 * (56 / 60);             // before the music: a weak 56 BPM
    const fr = beat - Math.floor(beat), down = Math.floor(beat) % 4 === 0;
    const pulse = Math.exp(-fr * 6) * (alive ? (down ? 1 : 0.7) : 0.45);
    // sweep: the monitor's bright head crosses the logo once every 2 beats, reaching the seam spike on the even beat
    const ph = ((beat / 2) % 1 + 1) % 1, sw = (ph + 0.5) % 1;
    const sheenF = alive ? (beat % 16) / 2 : (now / 1000 % 9) / 1.2;      // a glint every 4 bars
    for (const e of this.cvs) {
      if (e.ov && !e.ov.classList.contains('on')) continue;   // only the visible screen's logo
      this.paint(e, sw, pulse, sheenF, this.flash);
      if (!this.reduced) {
        const s = 1 + pulse * (alive ? 0.03 : 0.012) + this.flash * 0.06;
        const tf = `scale(${s.toFixed(4)})`; if (tf !== e.tf) { e.host.style.transform = e.tf = tf; }
      }
    }
  }
  paint(e, sweep, pulse, sheenF, flash) {
    const { g } = e, L = this.L, W = L.W, H = L.H;
    g.clearRect(0, 0, W, H);
    g.globalAlpha = clamp(0.28 + pulse * 0.72 + flash, 0, 1); g.drawImage(L.glow, 0, 0);
    g.globalAlpha = 1; g.drawImage(L.ecg.dim, 0, 0);
    // bright trail behind the head (one windowed copy), head = 2 px white
    const hx = Math.round(sweep * (W + 30) - 10), tail = 22, x0 = Math.max(0, hx - tail), x1 = Math.min(W, hx);
    if (x1 > x0) { g.globalAlpha = 0.9; g.drawImage(L.ecg.hot, x0, 0, x1 - x0, H, x0, 0, x1 - x0, H); g.globalAlpha = 1; }
    const i = Math.floor(sheenF);
    g.drawImage(i >= 0 && i < L.sheen.length ? L.sheen[i] : L.base, 0, 0);
    if (flash > 0.01) { g.globalAlpha = flash * 0.7; g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  }
  // Two low thumps (lub-dub) through the effects bus: the tap that wakes the dead.
  thump(eng) {
    try {
      const c = eng.ctx, out = eng.vol?.fx || eng.out || c.destination, t = c.currentTime + 0.02;
      for (const [dt, v, f] of [[0, 1, 70], [0.17, 0.7, 58]]) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f * 1.8, t + dt); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + dt + 0.22);
        g.gain.setValueAtTime(0.0001, t + dt); g.gain.exponentialRampToValueAtTime(0.9 * v, t + dt + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.3);
        o.connect(g); g.connect(out); o.start(t + dt); o.stop(t + dt + 0.32);
      }
    } catch (e) { /* audio is a nicety here */ }
  }
}

// ---------------------------------------------------------------- the startup sting (about 4 s, tap to skip)
// Black screen, a heart-monitor line crawls in, two weak beats thump a pixel heart, then one huge spike: the heart
// bursts and DEADBEAT slams down letter by letter from the seam outward, the line settling under it as its underline.
export class Sting {
  // opts: { gate: wait on a black screen with only the heart (bottom right) for a tap, which unlocks audio;
  //         onWake() -> AudioEngine (called inside that tap), onHandoff() (as the logo starts gliding onto the title),
  //         onDone() }
  constructor(logo, root, opts = {}) {
    if (typeof opts === 'function') opts = { onDone: opts };
    this.L = logo; this.root = root; this.opts = opts; this.onDone = opts.onDone; this.done = false;
    this.cv = root.querySelector('canvas'); this.sub = root.querySelector('.stingSub'); this.skipEl = root.querySelector('.stingSkip');
    this.g = this.cv.getContext('2d');
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.dur = this.reduced ? 1.6 : 4.1;
    this.state = opts.gate ? 'gate' : 'play'; root.classList.toggle('gate', this.state === 'gate');
    this.layout(); this.t0 = null; this.opaque = true; this.g0 = null;
    this.onResize = () => this.layout(); addEventListener('resize', this.onResize);
    // iOS only lets audio start from a click / touchend (not pointerdown or touchstart), so the gate and the skip both
    // act on click; pointerdown is only swallowed so nothing underneath reacts.
    root.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    root.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); this.tap(); });
    this.onKey = (ev) => { if (!ev.repeat) this.tap(); }; addEventListener('keydown', this.onKey);
  }
  tap() {
    if (this.state === 'gate') { // the tap that unlocks audio: the sting starts once the audio clock runs
      this.state = 'wait'; this.root.classList.remove('gate'); this.waitAt = performance.now();
      try { this.eng = this.opts.onWake && this.opts.onWake(); } catch (e) { this.eng = null; }
    } else if (this.state === 'play') this.finish();
  }
  // Black, with only the small "Tap to start" text (DOM, bottom right): the canvas is painted once.
  drawGate() {
    if (this.gatePainted) return; this.gatePainted = true;
    const { g, cw, ch } = this; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, cw, ch);
  }
  layout() {
    const vw = innerWidth, vh = innerHeight, L = this.L;
    // integer pixel scale: the logo spans ~62% of the width in landscape, ~88% in portrait, and at most 40% of the height
    const s = Math.max(1, Math.floor(Math.min(vw * (vw > vh ? 0.62 : 0.88) / L.W, vh * 0.4 / L.H)));
    const cw = Math.ceil(vw / s), ch = Math.ceil(vh / s);
    Object.assign(this, { s, cw, ch, lx: Math.round((cw - L.W) / 2), ly: Math.round((ch - L.H) / 2 - ch * 0.04) });
    this.res=Math.min(6,Math.max(2,Math.ceil(950/cw)));this.cv.width = cw*this.res; this.cv.height = ch*this.res; this.cv.style.width = cw * s + 'px'; this.cv.style.height = ch * s + 'px';
    this.ox = (vw - cw * s) / 2; this.oy = (vh - ch * s) / 2; this.tgt = null; this.cv.style.transform='translate('+this.ox+'px,'+this.oy+'px)'; this.gatePainted = false;
    this.g.imageSmoothingEnabled = false;
    // full-width monitor trace, aligned with the logo's own line
    const by = this.ly + L.baseY, sx = this.lx + L.seamX;
    this.beats = [{ x: Math.round(sx - cw * 0.26), up: 4, k: 0.5 }, { x: Math.round(sx - cw * 0.17), up: 3, k: 0.4 }];
    this.sx = sx; this.by = by;
    this.trace = traceBitmaps(cw, ch, (x) => by + qrs(x, sx, L.baseY - 4, 1) + this.beats.reduce((a, b) => a + qrs(x, b.x, b.up, b.k), 0));
    if (this.sub) this.sub.style.top = ((this.ly + L.H + 2) * s) + 'px';
  }
  // head of the monitor line: crosses the screen in 1.9 s from t=0.25 -> it reaches the seam at tSeam
  headX(t) { return (t - 0.25) / 1.9 * this.cw; }
  tAt(x) { return 0.25 + x / this.cw * 1.9; }
  frame(now) {
    if (this.done) return;
    if (this.state === 'gate') return this.drawGate();
    if (this.state === 'wait') { // iOS can take a moment to start the audio clock after the tap
      const c = this.eng && this.eng.ctx;
      if (c && c.state !== 'running' && now - this.waitAt < 1200) { this.g.fillStyle = '#000'; this.g.fillRect(0, 0, this.cw, this.ch); return; }
      this.state = 'play'; this.t0 = now;
    }
    if (this.t0 == null) this.t0 = now;
    // sounds: scheduled as soon as the audio clock runs (if it starts late, the cues already passed are left out)
    if (!this.sfx && this.eng && this.eng.ctx && this.eng.ctx.state === 'running' && now - this.t0 < (this.dur - 0.6) * 1000) {
      try { this.sfx = stingSfx(this.eng, this.cues(), (now - this.t0) / 1000); } catch (e) { this.sfx = { cut() {} }; }
    }
    const t = (now - this.t0) / 1000;
    if (t >= this.dur) { this.finish(); return; }
    const {g,cw:w,ch:h,res:r}=this, R=this.reduced, dt=t-this.tAt(this.sx);
    const k=R?1:clamp(dt*2.65,0,1),cx=w/2,y=h*(.51-.22*k);
    const size=Math.min(w*.51,h*.45);
    const pulse=R?0:this.cues().beats.concat(this.tAt(this.sx)).reduce((v,a)=>v+(t>a?Math.exp(-11*(t-a)):0),0);
    g.setTransform(r,0,0,r,0,0);g.globalAlpha=1;g.fillStyle='#070407';g.fillRect(0,0,w,h);
    g.imageSmoothingEnabled=true;
    if(art.cathedral){g.globalAlpha=.075+k*.13;g.drawImage(art.cathedral,cx-Math.max(w,h*1.9)/2,0,Math.max(w,h*1.9),h)}
    const fog=g.createRadialGradient(cx,y,0,cx,y,size);
    fog.addColorStop(0,'#f6310a');fog.addColorStop(.53,'#81050f');fog.addColorStop(1,'#18040800');
    g.globalAlpha=.44+pulse*.4;g.fillStyle=fog;g.fillRect(0,0,w,h);
    g.globalAlpha=.74;
    for(let i=1;i<62;i++){
      const q=R?0:t;g.fillStyle=i%3?'#c7280b':'#ffd66a';
      g.fillRect(w*((i*.618+.009*Math.sin(q+i))%1),h*((4+i*.387-q*.07)%1),.4,.9);
    }
    const xHead=R?w:clamp(this.headX(t),0,w), base=y+.02*h;
    g.globalAlpha=1;g.beginPath();
    for(let x=0;x<=xHead;x+=.24){
      let dy=0;
      for(const b of this.beats)dy+=qrs(x,b.x,b.up,b.k);
      dy+=qrs(x,this.sx,h*.18,1.45);
      g.lineTo(x,base+dy);
    }
    for(const [width,col] of [[3,'#fe090326'],[1.35,'#ed160f'],[.41,'#ffdfb1']]){
      g.lineWidth=width;g.strokeStyle=col;g.stroke();
    }
    const d=size*(.92-.14*k+.19*pulse);
    relic(g,0,cx,y,d);
    const a=clamp((t-.04)*4,0,1)*k, l=Math.min(w*.88,h*1.52)*(1+(1-k)*.16);
    g.globalAlpha=a;
    if(art.word)g.drawImage(art.word,cx-l/2,h*.48,l,l*.256);
    else g.drawImage(this.L.base,this.lx,this.ly);
    g.globalAlpha=1;
    if(this.sub){this.sub.style.top=(h*.49+l*.256)*this.s+'px';this.sub.style.opacity=a}
    const out=clamp((t-(this.dur-.54))/.54,0,1);
    this.opaque=!out;this.root.style.opacity=1-out;if(out)this.handoff();
  }
  handoff() { if (!this.handed) { this.handed = true; this.opts.onHandoff && this.opts.onHandoff(); } }
  // when each sound lands, in seconds from the start of the sting
  cues() {
    if (this.reduced) return { reduced: true, settle: 0.2 };
    const tS = this.tAt(this.sx);
    return { line: 0.25, beats: this.beats.map((b) => this.tAt(b.x)), spike: tS, lands: [0, 1, 2, 3].map((k) => tS + k * 0.055 + 0.1), glint: tS + 0.7, settle: this.dur - 0.7 };
  }
  finish() {
    if (this.done || this.state === 'gate') return; // the gate only opens with a tap
    this.done = true;
    if (this.sfx) this.sfx.cut();
    this.handoff();
    removeEventListener('resize', this.onResize); removeEventListener('keydown', this.onKey);
    if (this.tgtEl) this.tgtEl.style.visibility = '';
    this.root.remove(); this.onDone && this.onDone();
  }
}

// ---------------------------------------------------------------- sting sound effects (synthesized, scheduled once)
// Everything is scheduled on the audio clock when the sting starts (about 60 short-lived nodes, no per-frame work) into
// one bus on the effects volume, which a skip fades out.
let NOISE = null;
function noiseBuf(c) {
  if (NOISE && NOISE.sampleRate === c.sampleRate) return NOISE;
  const n = Math.floor(c.sampleRate * 2), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  let s = 12345; for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) >>> 0; d[i] = s / 2147483648 - 1; }
  return (NOISE = b);
}
export function stingSfx(eng, cue, elapsed = 0) {
  const c = eng.ctx, bus = c.createGain(), T = c.currentTime + 0.03 - elapsed, now = c.currentTime;
  bus.gain.value = 0.6; bus.connect(eng.vol?.fx || eng.out || c.destination);
  const env = (gn, t, peak, a, d) => { gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const tone = (t, type, f0, f1, peak, a, d, filt) => {
    if (t < now) return;
    const o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    env(g, t, peak, a, d); let n = o; if (filt) { const f = c.createBiquadFilter(); f.type = filt[0]; f.frequency.value = filt[1]; f.Q.value = filt[2] || 0.7; o.connect(f); n = f; }
    n.connect(g); g.connect(bus); o.start(t); o.stop(t + a + d + 0.05);
  };
  const noise = (t, type, f0, f1, q, peak, a, d) => {
    if (t < now) return;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuf(c);
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    env(g, t, peak, a, d); s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
  };
  const beep = (t, f, v = 0.12) => { tone(t, 'sine', f, f, v, 0.004, 0.11); tone(t, 'square', f, f, v * 0.12, 0.004, 0.06, ['lowpass', 2400]); };
  const thump = (t, v, f) => { tone(t, 'sine', f * 1.8, f * 0.6, 0.8 * v, 0.008, 0.28); noise(t, 'lowpass', 300, 120, 0.7, 0.18 * v, 0.004, 0.08); };
  const bell = (t, f, v) => { for (const [k, a, d] of [[1, 1, 2.6], [2.76, 0.4, 1.4], [5.4, 0.18, 0.7], [0.5, 0.5, 3]]) tone(t, 'sine', f * k, f * k, v * a, 0.006, d); };
  if (cue.reduced) { bell(T + cue.settle, 98, 0.12); return { cut() {} }; }
  // the monitor wakes: a soft tick as the line starts
  beep(T + cue.line, 740, 0.065);
  // two weak beats: monitor beep + heart thump (lub, then a fainter dub)
  cue.beats.forEach((b, i) => { beep(T + b, 880, 0.09); thump(T + b + 0.01, i ? 0.55 : 0.75, 64); thump(T + b + 0.16, i ? 0.35 : 0.5, 54); });
  // defibrillator charge whine rising into the spike
  if (T + cue.spike - 0.6 >= now) { const t = T + cue.spike - 0.6, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(2600, t + 0.6); f.type = 'bandpass'; f.frequency.setValueAtTime(800, t); f.frequency.exponentialRampToValueAtTime(4000, t + 0.6); f.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.58); g.gain.linearRampToValueAtTime(0, t + 0.61);
    o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.65); }
  // the spike: a high flat-out beep, the burst (sub boom + noise blast falling from bright to dark) and a crash tail
  const S = T + cue.spike;
  beep(S, 1480, 0.09);
  tone(S, 'sine', 110, 28, 0.75, 0.005, 0.7);
  tone(S, 'sawtooth', 70, 35, 0.25, 0.005, 0.35, ['lowpass', 500]);
  noise(S, 'lowpass', 7000, 260, 0.8, 0.55, 0.003, 0.7);
  noise(S + 0.01, 'highpass', 5000, 5000, 0.7, 0.16, 0.004, 1.6);
  // letters slam in pairs: a metal clank each, a little higher every pair
  cue.lands.forEach((t, k) => {
    noise(T + t, 'bandpass', 1500 + k * 450, 900 + k * 300, 5, 0.32, 0.002, 0.12);
    tone(T + t, 'square', 120 * (1 + k * 0.2), 80 * (1 + k * 0.2), 0.12, 0.002, 0.09, ['lowpass', 1600]);
    tone(T + t, 'sine', 70, 45, 0.35, 0.003, 0.16);
  });
  // the glint across the letters: a quick high shimmer
  for (const [f, d] of [[2637, 0], [3951, 0.04], [5274, 0.08]]) tone(T + cue.glint + d, 'sine', f, f * 1.06, 0.035, 0.02, 0.45);
  // settle into the title: a low bell and a dark swell under it
  bell(T + cue.settle, 73.42, 0.21);
  noise(T + cue.settle - 0.3, 'lowpass', 200, 600, 1, 0.06, 0.3, 0.9);
  return { cut() { const t = c.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0, t + 0.12); setTimeout(() => { try { bus.disconnect(); } catch (e) {} }, 400); } };
}

// shared with the death and victory screens (src/endings.js)
export { canvas, maskOf, shadeSprite, traceBitmaps, qrs, HEART, heartColour, letterColour, hexRgb, mix };
