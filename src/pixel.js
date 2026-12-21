// DEADBEAT — pixel-art sprite pipeline (HD-2D look). Original code and art.
// Sprites are drawn into a small grid of material ids (no anti-aliasing), then shaded per pixel into
// hand-picked, hue-shifted colour ramps (light from the upper left), with darker lines where one part
// overlaps another and a dark outline round the silhouette. The result is real low-res pixel art that
// the world draws with nearest-neighbour scaling.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- colour ramps
function hexRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslRgb([h, s, l]) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
function toward(h, target, deg) { let d = ((target - h + 540) % 360) - 180; return h + clamp(d, -deg, deg); }

// Five steps, darkest first; index 2 is the given colour. Shadows lean violet, lights lean gold.
export function ramp(hex) {
  const [h, s, l] = rgbHsl(hexRgb(hex));
  const steps = [-0.62, -0.32, 0, 0.3, 0.55];
  return steps.map((k) => {
    if (k === 0) return hexRgb(hex);
    const dark = k < 0, a = Math.abs(k);
    const hh = s < 0.06 ? h : toward(h, dark ? 255 : 50, (dark ? 26 : 16) * a / 0.6);
    const ss = clamp(s + (dark ? 0.08 : -0.12) * a, 0, 1);
    const ll = dark ? l * (1 - a * 0.95) : l + (1 - l) * a * 0.62;
    return hslRgb([hh, ss, ll]).map((v) => clamp(Math.round(v), 0, 255));
  });
}

// ---------------------------------------------------------------- the grid
// Coordinates are in "units" scaled by ppu, with the origin at (ox, oy) pixels: feet at the bottom centre.
export class Pix {
  constructor(w, h, ox, oy, ppu = 1) {
    this.w = w; this.h = h; this.ox = ox; this.oy = oy; this.ppu = ppu;
    this.m = new Uint8Array(w * h); this.b = new Int8Array(w * h); this.o = new Uint16Array(w * h);
    this.mats = [null]; this.matIdx = new Map(); this.order = 1;
    this.T = [1, 0, 0, 1, 0, 0]; this.stack = [];
  }
  mat(key) { // key: '#rrggbb' (auto ramp), or '#rrggbb!' (flat, unshaded, glowing)
    let i = this.matIdx.get(key); if (i != null) return i;
    const glow = key.endsWith('!'), col = key.replace('!', '');
    i = this.mats.length; this.mats.push({ ramp: glow ? null : ramp(col), flat: hexRgb(col), glow }); this.matIdx.set(key, i); return i;
  }
  // transform (canvas-like): x' = a x + c y + e
  save() { this.stack.push(this.T.slice()); } restore() { this.T = this.stack.pop(); }
  translate(x, y) { const T = this.T; T[4] += T[0] * x + T[2] * y; T[5] += T[1] * x + T[3] * y; }
  scale(sx, sy = sx) { const T = this.T; T[0] *= sx; T[1] *= sx; T[2] *= sy; T[3] *= sy; }
  rotate(a) { const T = this.T, c = Math.cos(a), s = Math.sin(a); const [A, B, C, D] = T; T[0] = A * c + C * s; T[1] = B * c + D * s; T[2] = C * c - A * s; T[3] = D * c - B * s; }
  tp(x, y) { const T = this.T, p = this.ppu; return [this.ox + (T[0] * x + T[2] * y + T[4]) * p, this.oy + (T[1] * x + T[3] * y + T[5]) * p]; }
  plot(X, Y, mi, bias) { if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return; const i = Y * this.w + X; this.m[i] = mi; this.b[i] = bias; this.o[i] = this.order; }

  // filled polygon (units), even-odd at pixel centres
  poly(pts, col, bias = 0) {
    const P = pts.map(([x, y]) => this.tp(x, y)), mi = col ? this.mat(col) : 0;
    let y0 = Infinity, y1 = -Infinity; for (const p of P) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let Y = Math.max(0, Math.floor(y0)); Y <= Math.min(this.h - 1, Math.ceil(y1)); Y++) {
      const cy = Y + 0.5, xs = [];
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [xa, ya] = P[i], [xb, yb] = P[j];
        if ((ya > cy) !== (yb > cy)) xs.push(xa + (cy - ya) / (yb - ya) * (xb - xa));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let X = Math.max(0, Math.ceil(xs[k] - 0.5)); X <= Math.min(this.w - 1, Math.floor(xs[k + 1] - 0.5)); X++) this.plot(X, Y, mi, bias);
    }
    this.order++;
  }
  ell(cx, cy, rx, ry, col, bias = 0, rot = 0) {
    const pts = []; const n = 28;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry; pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]); }
    this.poly(pts, col, bias);
  }
  rect(x, y, w, h, col, bias = 0) { this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], col, bias); }
  // thick polyline (width in units, at least one pixel)
  line(pts, w, col, bias = 0) {
    const P = pts.map(([x, y]) => this.tp(x, y)), mi = col ? this.mat(col) : 0;
    const T = this.T, r = Math.max(0.5, (w * this.ppu * Math.hypot(T[0], T[1])) / 2);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let Y = Math.max(0, Math.floor(y0 - r)); Y <= Math.min(this.h - 1, Math.ceil(y1 + r)); Y++) for (let X = Math.max(0, Math.floor(x0 - r)); X <= Math.min(this.w - 1, Math.ceil(x1 + r)); X++) {
      const cx = X + 0.5, cy = Y + 0.5;
      for (let i = 0; i + 1 < P.length; i++) {
        const [ax, ay] = P[i], [bx, by] = P[i + 1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
        const t = L ? clamp(((cx - ax) * dx + (cy - ay) * dy) / L, 0, 1) : 0;
        if (Math.hypot(cx - ax - t * dx, cy - ay - t * dy) <= r) { this.plot(X, Y, mi, bias); break; }
      }
    }
    this.order++;
  }
  dot(x, y, col, bias = 0) { const [X, Y] = this.tp(x, y); this.plot(Math.floor(X), Math.floor(Y), this.mat(col), bias); this.order++; }

  // ---------------------------------------------------------------- shade into a canvas
  bake({ light = [-0.55, -0.72, 0.5], outline = true, rim = true, inner = true } = {}) {
    const { w, h, m } = this, n = w * h;
    // distance (in pixels, capped) to the edge of each material region
    const R = 4, d = new Float32Array(n).fill(R);
    const q = [];
    for (let i = 0; i < n; i++) {
      if (!m[i]) { d[i] = 0; continue; }
      const x = i % w, y = (i / w) | 0;
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || m[i - 1] !== m[i] || m[i + 1] !== m[i] || m[i - w] !== m[i] || m[i + w] !== m[i];
      if (edge) { d[i] = 1; q.push(i); }
    }
    for (let k = 0; k < q.length; k++) { const i = q[k], nd = d[i] + 1; if (nd > R) continue; for (const j of [i - 1, i + 1, i - w, i + w]) { if (j < 0 || j >= n || m[j] !== m[i] || d[j] <= nd) continue; d[j] = nd; q.push(j); } }
    const L = Math.hypot(...light), lx = light[0] / L, ly = light[1] / L, lz = light[2] / L;
    const img = new ImageData(w, h), D = img.data;
    const bayer = [0, 0.5, 0.75, 0.25];
    for (let i = 0; i < n; i++) {
      const mi = m[i]; if (!mi) continue;
      const M = this.mats[mi], j = i * 4;
      if (M.glow) { D[j] = M.flat[0]; D[j + 1] = M.flat[1]; D[j + 2] = M.flat[2]; D[j + 3] = 255; continue; }
      const x = i % w, y = (i / w) | 0;
      const dd = (k) => (k < 0 || k >= n || m[k] !== mi ? 0 : d[k]);
      let gx = (x > 0 ? dd(i - 1) : 0) - (x < w - 1 ? dd(i + 1) : 0), gy = dd(i - w) - dd(i + w);
      const gl = Math.hypot(gx, gy) || 1, tilt = clamp(1.15 - (d[i] - 1) / (R - 1), 0, 1.15) * 1.25;
      let nx = (gx / gl) * tilt, ny = (gy / gl) * tilt, nz = 1; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const diff = nx * lx + ny * ly + nz * lz; // -1..1
      let f = 1.15 + diff * 2.15 + this.b[i];
      // part in front of this one: a dark seam where it overlaps
      if (inner) for (const k of [i - 1, i + 1, i - w, i + w]) if (k >= 0 && k < n && m[k] && m[k] !== mi && this.o[k] > this.o[i] && !this.mats[m[k]].glow) { f -= 1.1; break; }
      // warm rim light from the torches, on the lower right edges
      if (rim && d[i] === 1 && nx > 0.25 && ny > -0.2) f += 0.9;
      const lvl = clamp(Math.floor(f + 0.25 + (bayer[(x & 1) + ((y & 1) << 1)] - 0.5) * 0.45), 0, 4);
      const c = M.ramp[lvl]; D[j] = c[0]; D[j + 1] = c[1]; D[j + 2] = c[2]; D[j + 3] = 255;
    }
    if (outline) {
      const src = new Uint8Array(m);
      for (let i = 0; i < n; i++) {
        if (src[i]) continue;
        const x = i % w; let nb = 0;
        for (const k of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (k >= 0 && k < n && src[k]) { nb = src[k]; break; }
        if (!nb) continue;
        const M = this.mats[nb], c = M.glow ? M.flat.map((v) => v * 0.45) : M.ramp[0].map((v) => v * 0.45);
        const j = i * 4; D[j] = c[0] + 6; D[j + 1] = c[1] + 2; D[j + 2] = c[2] + 8; D[j + 3] = 255;
      }
    }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').putImageData(img, 0, 0);
    return cv;
  }
}

function silhouette(cv, col) {
  const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d');
  x.drawImage(cv, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); return c;
}

// Bake animation frames. draw(P, t) draws in world units, feet at (0,0), y up negative.
// wU, hU: box in units; ppu: pixels per unit. Returns frames shaped for the world renderer.
export function bakePixel(draw, { wU, hU, ppu, frames = 1, light, pad = 2 }) {
  const out = [];
  for (let f = 0; f < frames; f++) {
    const w = Math.ceil(wU * ppu) + pad * 2, h = Math.ceil(hU * ppu) + pad * 2, ox = Math.round(w / 2), oy = h - pad - 1;
    const P = new Pix(w, h, ox, oy, ppu);
    draw(P, f / frames, f);
    const img = P.bake(light);
    out.push({ img, white: silhouette(img, '#fff'), dark: silhouette(img, '#0e060c'), red: silhouette(img, '#ff2018'), ox, oy: oy + 1, ppu });
  }
  return out;
}
