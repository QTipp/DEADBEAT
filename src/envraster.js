// Software rasteriser for the floor, ceiling and walls.
// Safari draws a 2D canvas with CoreGraphics on the CPU, and it is slow with many small draws: the floor and ceiling
// were about 800 one-pixel-high pattern fills a frame and the walls about 400 column drawImages. Here the same
// mapping is computed per pixel into one buffer, which goes to the canvas as a single putImageData + drawImage.
// It reproduces drawCeiling, the floor rows and floor glows of drawFloor, and drawWalls (World keeps those as the
// reference path: `?cgfloor` switches back to them).
const MX = 40, MY = 24; // the buffer overhangs the canvas so the camera roll never shows its edge

export class EnvRaster {
  constructor() {
    // two canvases, used in turn: writing pixels into the one the last frame just drew from makes Safari wait for that
    // draw to finish (it showed up as a 20+ ms 'ceil' stall on iPhone whenever the frame before was heavy)
    this.cvs = [0, 1].map(() => document.createElement('canvas')); this.xs = this.cvs.map((cv) => cv.getContext('2d')); this.flip = 0;
    this.cv = this.cvs[0]; this.x = this.xs[0];
    this.texCache = new Map(); this.img = null; this.buf = null;
  }

  // texture pixels as 32-bit words (cached per texture canvas)
  texel(src) {
    let t = this.texCache.get(src);
    if (!t) {
      const c = src.getContext ? src : null, w = src.width, h = src.height;
      let data;
      if (c) data = c.getContext('2d').getImageData(0, 0, w, h).data;
      else { const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; const x = tmp.getContext('2d'); x.drawImage(src, 0, 0); data = x.getImageData(0, 0, w, h).data; }
      t = { w, h, d: new Uint32Array(data.buffer.slice(0)) };
      this.texCache.set(src, t);
    }
    return t;
  }

  // sx: screen pixels per buffer column. 2 at the lower quality levels (Wd.q >= 2): half the columns to compute, copy
  // and upload, drawn stretched back (the walls were already computed in 2-pixel columns)
  size(W, H, sx = 1) {
    const bw = Math.ceil((W + MX * 2) / sx), bh = H + MY * 2;
    this.sx = sx;
    if (this.img && this.img.width === bw && this.img.height === bh) return;
    for (const cv of this.cvs) { cv.width = bw; cv.height = bh; }
    this.img = this.x.createImageData(bw, bh); this.buf = new Uint32Array(this.img.data.buffer);
    this.buf.fill(0);
  }

  // one plane (floor: up = false, ceiling: up = true), rows written straight into the buffer
  plane(Wd, tex, up, hgt, fc, alphaOf) {
    const { cam, W, H, F, HZ } = Wd, buf = this.buf, bw = this.img.width, sx = this.sx, t = this.texel(tex), td = t.d, tw = t.w, th = t.h;
    const cs = Math.cos(cam.yaw || 0), sn = Math.sin(cam.yaw || 0);
    const y0 = up ? Math.floor(HZ - 1) : Math.ceil(HZ + 1), y1 = up ? -24 : H + 24, dy = up ? -1 : 1;
    let first = null;
    for (let y = y0; up ? y > y1 : y < y1; y += dy) {
      const d = up ? F * hgt / (HZ - (y + 0.5)) : F * hgt / (y + 0.5 - HZ);
      if (d > 60 || d <= 0) continue;
      if (first == null) first = y;
      const k = d / F * sx, a = 8 * k * cs, b = 8 * k * sn; // per buffer column
      const u0 = 8 * (cam.x + 12 + d * sn), v0 = 8 * (cam.z + d * cs);
      const x0 = (-MX + sx * 0.5 - W / 2) / sx; // first column's centre, in buffer columns from the screen centre
      let u = u0 + a * x0, v = v0 - b * x0;
      const fa = Math.round(alphaOf(d) * 256), keep = 256 - fa, fr = fc[0] * fa, fg = fc[1] * fa, fb = fc[2] * fa;
      let o = (y + MY) * bw;
      const end = o + bw;
      if (b === 0) { // camera looking straight down the rail (always, in play): the row is one texture row, stretched
        let tv = Math.floor(v) % th; if (tv < 0) tv += th;
        const row = this.row && this.row.length >= tw ? this.row : (this.row = new Int32Array(Math.max(256, tw))), base = tv * tw;
        for (let i = 0; i < tw; i++) { // fog that texture row once, then copy
          const p = td[base + i];
          row[i] = -16777216 | (((((p >>> 16) & 255) * keep + fb) >> 8) << 16) | (((((p >>> 8) & 255) * keep + fg) >> 8) << 8) | ((((p & 255) * keep + fr) >> 8));
        }
        u = u % tw; if (u < 0) u += tw;
        copyRow(buf, o, end, row, Math.floor(u * 65536), Math.floor(a * 65536), tw << 16);
        continue;
      }
      for (; o < end; o++) {
        let tu = Math.floor(u) % tw; if (tu < 0) tu += tw;
        let tv = Math.floor(v) % th; if (tv < 0) tv += th;
        const p = td[tv * tw + tu];
        buf[o] = 0xff000000 | (((((p >>> 16) & 255) * keep + fb) >> 8) << 16) | (((((p >>> 8) & 255) * keep + fg) >> 8) << 8) | ((((p & 255) * keep + fr) >> 8));
        u += a; v -= b;
      }
    }
    return first;
  }

  // additive vertical gradient over the floor rows (furnace / lava glow), like a 'lighter' linear gradient fill
  glowRows(Wd, from, c0, c1) {
    const { W, H, HZ } = Wd, buf = this.buf, bw = this.img.width;
    for (let y = Math.max(from, Math.ceil(HZ)); y < H + 24; y++) {
      const k = Math.min(1, Math.max(0, (y + 0.5 - HZ) / (H - HZ)));
      const al = c0[3] + (c1[3] - c0[3]) * k;
      const ar = (c0[0] + (c1[0] - c0[0]) * k) * al, ag = (c0[1] + (c1[1] - c0[1]) * k) * al, ab = (c0[2] + (c1[2] - c0[2]) * k) * al;
      addRow(buf, (y + MY) * bw, bw, ar, ag, ab);
    }
  }

  // the wall texture, fogged to level lvl (0..9) towards fog colour fc, stored column by column, plus which columns are
  // fully opaque (those take the fast copy). Cached: the walls only ever use ten levels of a fog colour or two.
  wallTex(t, lvl, fcR, fcG, fcB) {
    // cached per fog colour, ten levels each (no key string per column: that was garbage on every frame)
    // two colours kept (before and after the finale burn, both prewarmed), so the burn rebuilds nothing mid-song
    const fk = (fcR << 16) | (fcG << 8) | fcB;
    if (t.fogK !== fk) {
      if (t.fogK2 === fk) { const k = t.fogK, l = t.fogL; t.fogK = t.fogK2; t.fogL = t.fogL2; t.fogK2 = k; t.fogL2 = l; }
      else { t.fogK2 = t.fogK; t.fogL2 = t.fogL; t.fogK = fk; t.fogL = []; }
    }
    let f = t.fogL[lvl];
    if (f) return f;
    const { w: tw, h: th, d: td } = t, d = new Int32Array(tw * th), opaque = new Uint8Array(tw);
    const fa = Math.round(Math.min(0.97, lvl / 9) * 256), keep = 256 - fa, fr = fcR * fa, fg = fcG * fa, fb = fcB * fa;
    for (let col = 0; col < tw; col++) {
      let op = 1;
      for (let tv = 0; tv < th; tv++) {
        const p = td[tv * tw + col], al = p >>> 24;
        if (al !== 255) op = 0;
        const r = ((p & 255) * keep + fr) >> 8, g = (((p >>> 8) & 255) * keep + fg) >> 8, b = (((p >>> 16) & 255) * keep + fb) >> 8;
        d[col * th + tv] = (al << 24) | (b << 16) | (g << 8) | r;
      }
      opaque[col] = op;
    }
    t.fogL[lvl] = f = { d, opaque };
    return f;
  }

  // build every fogged wall column set a stage can use (ten levels, before and after the finale burn), so none is
  // built mid-song: the burn used to build the second ten on the frames right after the rupture
  prewarmWalls(Wd) {
    const S = Wd.S; if (!S.wall || !Wd.tex[S.wall]) return;
    const t = this.texel(Wd.tex[S.wall]);
    for (const inf of [1, 0]) { const f = Wd.fogColor(inf); for (let l = 0; l <= 9; l++) this.wallTex(t, l, f[0] | 0, f[1] | 0, f[2] | 0); }
    Wd.fogColor(Wd.inf); // leave the memo on the current colour
  }

  walls(Wd) {
    const { cam, W, H, F, HZ, S } = Wd, buf = this.buf, bw = this.img.width, bh = this.img.height, sx = this.sx, per = 2 / sx; // buffer columns per 2-pixel wall column
    const WX = S.wallX, HGT = S.wallH, t = this.texel(Wd.tex[S.wall]), tw = t.w, th = t.h;
    const cs = Math.cos(cam.yaw || 0), sn = Math.sin(cam.yaw || 0);
    const fcol = Wd.fogColor(Wd.inf > 0.5 ? 1 : 0), fcR = fcol[0] | 0, fcG = fcol[1] | 0, fcB = fcol[2] | 0;
    for (let scx = -30; scx < W + 30; scx += 2) {
      const rx = (scx + 1 - W / 2) / F;
      const wx = rx * cs + sn, wz = -rx * sn + cs;
      let tt = Infinity, side = 0;
      if (wx < -1e-5) { const q = (-WX - cam.x) / wx; if (q > 0.05) { tt = q; side = -1; } }
      if (wx > 1e-5) { const q = (WX - cam.x) / wx; if (q > 0.05 && q < tt) { tt = q; side = 1; } }
      if (!side || tt > 60) continue;
      const z = cam.z + tt * wz;
      const u0 = Math.floor((((z % 6) + 6) % 6) / 6 * tw), col = side > 0 ? u0 : tw - 1 - u0;
      const s = F / tt, y0 = HZ - (HGT - cam.y) * s, y1 = HZ + cam.y * s, span = y1 - y0;
      const lvl = Math.max(0, Math.min(9, Math.round(tt * 1.05 / 48 * 9)));
      const ft = this.wallTex(t, lvl, fcR, fcG, fcB), fd = ft.d, base = col * th;
      const jA = Math.max(0, Math.ceil(y0 + MY - 0.5)), jB = Math.min(bh, Math.ceil(y1 + MY - 0.5));
      if (jB <= jA) continue;
      const i0 = (scx + MX) / sx;
      const st = th / span, f0 = (jA - MY + 0.5 - y0) * st; // texture row of the first pixel, and per pixel
      if (ft.opaque[col] && i0 >= 0 && i0 + per <= bw) { // the common case: an opaque column fully on the buffer
        wallCol(buf, jA * bw + i0, bw, jB - jA, per, fd, base, Math.floor(f0 * 65536), Math.floor(st * 65536), th);
        continue;
      }
      for (let j = jA; j < jB; j++) {
        let tv = Math.floor(f0 + (j - jA) * st); if (tv < 0) tv = 0; else if (tv >= th) tv = th - 1;
        const p = fd[base + tv], al = p >>> 24;
        if (!al) continue;
        const r = p & 255, g = (p >>> 8) & 255, b = (p >>> 16) & 255;
        for (let i = i0; i < i0 + per; i++) {
          if (i < 0 || i >= bw) continue;
          const o = j * bw + i;
          if (al === 255) buf[o] = p;
          else { // translucent texel: blend over what is there
            const q = buf[o], qa = q >>> 24, ka = 255 - al;
            buf[o] = ((al + ((qa * ka) / 255 | 0)) << 24) | (((b * al + ((q >>> 16) & 255) * ka) / 255 | 0) << 16) | (((g * al + ((q >>> 8) & 255) * ka) / 255 | 0) << 8) | ((r * al + (q & 255) * ka) / 255 | 0);
          }
        }
      }
    }
  }

  // draw ceiling, floor (+ glow) and walls into the world context c (which already carries the camera roll / shake)
  draw(c, Wd) { this.render(Wd); this.blit(c, Wd); }

  // compute the pixels (JS only, no canvas calls)
  render(Wd) {
    const { W, H, HZ, S, cam } = Wd, hell = Wd.env === 'hell';
    this.size(W, H, (Wd.q || 0) >= 2 ? 2 : 1);
    this.buf.fill(0);
    const fc = Wd.fogColor().map((v) => v | 0);
    if (S.ceil) this.plane(Wd, Wd.tex[S.ceil], true, S.ceilH - cam.y, fc.map((v) => (v * 0.7) | 0), (d) => Math.min(0.97, d / 40 + 0.25));
    const first = this.plane(Wd, Wd.tex[S.floor], false, cam.y, fc, (d) => Math.min(0.97, Math.min(1, Math.max(0, d / 46)) * 1.05 + 0.08));
    const glow = 0.6 + Math.sin(Wd.time * 3) * 0.2;
    let grad = null;
    if (S.floorGlow === 'furnace') grad = [[255, 70, 0, 0.06], [255, 110, 20, 0.03 + glow * 0.05 + Wd.intensity * 0.03]];
    if (hell) grad = [[255, 60, 0, 0.25], [255, 90, 10, 0.05 + glow * 0.08]];
    if (grad && first != null) this.glowRows(Wd, first, grad[0], grad[1]);
    this.grad = grad; this.first = first;
    if (S.floorGlow === 'water') { // ripples catch the candlelight
      const buf = this.buf, bw = this.img.width;
      for (let i = 0; i < 40; i++) {
        const ph = (i * 0.618 + Wd.time * 0.05) % 1, y = Math.round(HZ + 2 + Math.pow(ph, 1.6) * (H - HZ)), x = Math.round(((i * 97.3 + Math.sin(Wd.time * 0.7 + i) * 30) % (W + 60)) - 30);
        const len = Math.round(4 + ph * 26), a = 0.08 + 0.18 * ph * (0.5 + 0.5 * Math.sin(Wd.time * 2 + i));
        if (y + MY < 0 || y + MY >= this.img.height) continue;
        const s = Math.max(0, Math.round((x + MX) / this.sx)), e = Math.min(bw, Math.round((x + MX + len) / this.sx));
        if (e > s) addRow(buf, (y + MY) * bw + s, e - s, 140 * a, 220 * a, 210 * a);
      }
    }
    if (!hell && S.wall) this.walls(Wd);
  }

  // upload and draw (into the canvas the frame before last used)
  blit(c, Wd) {
    const { W, H, HZ } = Wd, grad = this.grad, first = this.first;
    this.flip ^= 1; const cv = this.cvs[this.flip];
    this.xs[this.flip].putImageData(this.img, 0, 0);
    if (this.sx === 1) c.drawImage(cv, -MX, -MY);
    else c.drawImage(cv, -MX, -MY, cv.width * this.sx, cv.height); // world ctx draws without smoothing: crisp 2x1 pixels
    // the thin band just under the horizon where the floor is too far to draw still gets the glow over the sky
    if (grad && first != null && first > HZ) {
      // a few rows tall: one flat colour, the gradient's value at the band's middle (no gradient built per frame)
      const k = Math.min(1, (first - HZ) * 0.5 / (H - HZ)), g0 = grad[0], g1 = grad[1], mix = (i) => g0[i] + (g1[i] - g0[i]) * k;
      c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(${mix(0) | 0},${mix(1) | 0},${mix(2) | 0},${mix(3).toFixed(3)})`;
      c.fillRect(-MX, HZ, W + MX * 2, first - HZ); c.globalCompositeOperation = 'source-over';
    }
  }
}

// the straight-ahead floor/ceiling row: a fogged texture row resampled with a 16.16 fixed-point step (integer-only, in
// a small function of its own so the JIT compiles the hot loop by itself)
function copyRow(buf, o, end, row, u, a, tw) {
  for (; o < end; o++) { buf[o] = row[u >> 16]; u += a; if (u >= tw) u -= tw; }
}

// one opaque wall column, per (1 or 2) buffer columns wide, n rows from o: texture row stepped in 16.16 fixed point
function wallCol(buf, o, bw, n, per, fd, base, f, st, th) {
  const last = th - 1;
  for (let k = 0; k < n; k++, o += bw, f += st) {
    let tv = f >> 16; if (tv < 0) tv = 0; else if (tv > last) tv = last;
    const p = fd[base + tv];
    buf[o] = p; if (per === 2) buf[o + 1] = p;
  }
}

// add (r, g, b) to n opaque pixels from o, clamped (pixels with nothing drawn are left alone)
function addRow(buf, o, n, r, g, b) {
  r = Math.round(r); g = Math.round(g); b = Math.round(b);
  for (const end = o + n; o < end; o++) {
    const p = buf[o]; if (!(p >>> 24)) continue;
    const R = Math.min(255, (p & 255) + r), G = Math.min(255, ((p >>> 8) & 255) + g), B = Math.min(255, ((p >>> 16) & 255) + b);
    buf[o] = (p & 0xff000000) | (B << 16) | (G << 8) | R;
  }
}
