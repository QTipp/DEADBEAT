// HD-2D style post-processing: the low-res pixel-art world is composited in WebGL with
// tilt-shift depth of field, multi-level bloom, volumetric light rays, a colour grade, vignette and grain.
// Everything here is original shader code. If WebGL is unavailable the plain canvases are shown instead.

// The canvases are uploaded as they are (no flip, premultiplied), so every buffer is in canvas orientation (row 0 at the
// top); only the last pass, to the screen, flips (flipY = -1). WebKit can then copy the canvases on the GPU instead of
// converting them on the CPU every frame.
const VS = `attribute vec2 p; varying vec2 v; uniform float flipY; void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p.x, p.y * flipY, 0.0, 1.0); }`;

// Full-screen light the World used to paint onto its canvas after the sprites (lightning and flash fills, gunfire glow,
// horizon haze, the soft-light colour grade). Safari paints those 2D fills on the CPU, a whole frame at a time, so with
// the lighting on they are applied here instead, per pixel, to the world image (y = 0 is the top: canvas orientation).
const FX = `
    uniform vec4 fxA; uniform vec3 flashCol, hazeCol; uniform vec2 fxB;
    vec3 softLight(vec3 b, vec3 s){ vec3 d = mix(((16.0 * b - 12.0) * b + 4.0) * b, sqrt(b), step(0.25, b));
      return mix(b - (1.0 - 2.0 * s) * b * (1.0 - b), b + (2.0 * s - 1.0) * (d - b), step(0.5, s)); }
    vec3 worldFx(vec3 c, vec2 uv){
      c = mix(c, vec3(0.784, 0.824, 1.0), min(1.0, fxA.x * 0.35));                       // lightning
      c = mix(c, flashCol, min(1.0, fxA.y * 0.5));                                       // flash
      float r = length(vec2((uv.x - 0.5) * fxB.y, uv.y - 0.95)) / 1.1;                    // gunfire glow from below
      vec4 m = r < 0.5 ? mix(vec4(1.0, 0.745, 0.431, 0.42), vec4(1.0, 0.47, 0.196, 0.16), r * 2.0) : mix(vec4(1.0, 0.47, 0.196, 0.16), vec4(0.0), min(1.0, (r - 0.5) * 2.0));
      c += m.rgb * m.a * fxA.z;
      float t = (uv.y - fxB.x + 0.18) / 0.30, hk = t < 0.0 || t > 1.0 ? 0.0 : (t < 0.6 ? t / 0.6 : (1.0 - t) / 0.4); // horizon haze
      c += hazeCol * hk * hk * fxA.w;
      c = clamp(c, 0.0, 1.0);
      vec4 gs = uv.y < 0.45 ? mix(vec4(0.235, 0.196, 0.353, 0.5), vec4(0.502, 0.502, 0.502, 0.0), uv.y / 0.45)
                            : mix(vec4(0.502, 0.502, 0.502, 0.0), vec4(1.0, 0.549, 0.196, 0.75), (uv.y - 0.45) / 0.55);
      return mix(c, softLight(c, gs.rgb), gs.a);                                           // colour grade
    }`;

const FS = {
  // 4-tap box downsample (works from NEAREST or LINEAR sources)
  down: `precision mediump float; varying vec2 v; uniform sampler2D s; uniform vec2 tx;
    void main(){ vec4 c = texture2D(s, v + tx * vec2(-0.5,-0.5)) + texture2D(s, v + tx * vec2(0.5,-0.5)) + texture2D(s, v + tx * vec2(-0.5,0.5)) + texture2D(s, v + tx * vec2(0.5,0.5)); gl_FragColor = c * 0.25; }`,
  // separable gaussian, 9 taps folded into 5 linear fetches
  blur: `precision mediump float; varying vec2 v; uniform sampler2D s; uniform vec2 dir;
    void main(){ vec3 c = texture2D(s, v).rgb * 0.2270270;
      c += (texture2D(s, v + dir * 1.3846154).rgb + texture2D(s, v - dir * 1.3846154).rgb) * 0.3162162;
      c += (texture2D(s, v + dir * 3.2307692).rgb + texture2D(s, v - dir * 3.2307692).rgb) * 0.0702703;
      gl_FragColor = vec4(c, 1.0); }`,
  // bright pass over world + foreground (guns, muzzle flashes), downsampled
  bright: `precision mediump float; varying vec2 v; uniform sampler2D w; uniform sampler2D f; uniform vec2 tx; uniform float thr;` + FX + `
    vec3 tap(vec2 o){ vec4 g = texture2D(f, v + o); vec3 c = worldFx(texture2D(w, v + o).rgb, v + o); float m = dot(c, vec3(0.3, 0.55, 0.15)); // luminance, so saturated reds and oranges don't all glow
      // the guns block the world's light; only the muzzle flash (hot, saturated) blooms from the foreground (g is premultiplied)
      vec3 gs = g.rgb / max(g.a, 0.0001);
      float hot = g.a * smoothstep(0.35, 0.6, gs.r - gs.b);
      c = (c * smoothstep(thr, thr + 0.3, m) * (1.0 - g.a) + g.rgb) * (1.0 - g.a + hot);
      return c * (1.0 - smoothstep(0.85, 1.0, min(m, 1.0)) * 0.35); }
    void main(){ vec3 c = tap(tx * vec2(-0.5,-0.5)) + tap(tx * vec2(0.5,-0.5)) + tap(tx * vec2(-0.5,0.5)) + tap(tx * vec2(0.5,0.5)); gl_FragColor = vec4(c * 0.25, 1.0); }`,
  // volumetric light: radial blur of the bright buffer toward the light source
  rays: `precision mediump float; varying vec2 v; uniform sampler2D s; uniform vec2 L;
    void main(){ vec2 d = (v - L) * (0.92 / 28.0); vec2 uv = v; vec3 acc = vec3(0.0); float decay = 1.0;
      for (int i = 0; i < 28; i++) { uv -= d; acc += texture2D(s, uv).rgb * decay; decay *= 0.955; }
      gl_FragColor = vec4(min(acc / 20.0, vec3(0.6)), 1.0); }`,
  final: `precision mediump float; varying vec2 v;
    uniform sampler2D w, f, d1, d2, b1, b2, b3, r;
    uniform vec2 wtx; uniform float focusY, focusHalf, blurAmt, bloomK, raysK, ramp, vig, time, warm, pulse;
    uniform vec3 rayCol;` + FX + `
    // Keep grain bounded even when mediump is binary16. The old sine hash
    // overflowed in the final pass, blacking out the lighting on some GPUs.
    float hash(vec2 p){ return fract(52.982 * fract(dot(p, vec2(0.06711, 0.00584)) + time)); }
    void main(){
      // Rampage: heat-haze ripple and a beat-driven lens punch, all in this one pass (no extra cost)
      vec2 cc = v - 0.5;
      vec2 q = v + ramp * (vec2(sin(v.y * 38.0 + time * 9.0), cos(v.x * 30.0 + time * 7.0)) * 0.0011 - cc * pulse * 0.017);
      float sy = q.y; // buffers are in canvas orientation: y = 0 is the top
      // tilt-shift: a sharp horizontal band, softening toward the top and bottom (and a little toward the sides)
      float dy = abs(sy - focusY) - focusHalf;
      float coc = clamp(smoothstep(0.0, 0.32, dy) + smoothstep(0.38, 0.62, abs(q.x - 0.5)) * 0.25, 0.0, 1.0) * blurAmt;
      // slight lens fringing toward the corners
      vec2 cv = q - 0.5; float ca = dot(cv, cv) * 0.9 + ramp * (0.35 + pulse * 1.2);
      float cs = 1.5 + ramp * (2.6 + pulse * 3.1);
      vec3 sharp = vec3(texture2D(w, q + cv * wtx * ca * cs).r, texture2D(w, q).g, texture2D(w, q - cv * wtx * ca * cs).b);
      vec3 c1 = texture2D(d1, q).rgb, c2 = texture2D(d2, q).rgb;
      vec3 col = coc < 0.5 ? mix(sharp, c1, coc * 2.0) : mix(c1, c2, coc * 2.0 - 1.0);
      col = worldFx(col, q);
      vec4 g = texture2D(f, q); col = col * (1.0 - g.a) + g.rgb; // premultiplied foreground
      // bloom + light rays
      vec3 bl = texture2D(b1, q).rgb * 0.45 + texture2D(b2, q).rgb * 0.7 + texture2D(b3, q).rgb * 1.0;
      col += bl * bloomK;
      col += texture2D(r, q).rgb * rayCol * raysK;
      // grade: deep blue-violet shadows, warm candle-gold highlights, a touch more saturation
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col += pow(1.0 - clamp(l, 0.0, 1.0), 4.0) * vec3(0.010, 0.016, 0.040);
      col *= mix(vec3(0.94, 0.97, 1.06), vec3(1.07, 1.0, 0.88) * warm, smoothstep(0.15, 0.8, l));
      col = mix(vec3(l), col, 1.14);
      col = col / (1.0 + max(col - 0.85, 0.0) * 0.9); // soft shoulder so bloom does not clip harshly
      col = clamp(col, 0.0, 1.0); col = col * col * (3.0 - 2.0 * col) * 0.45 + col * 0.55; col *= 0.94; // gentle S-curve: deeper shadows, richer mids
      // Rampage: drain to grey with hard contrast (the blood layer above stays red)
      float gl = dot(col, vec3(0.299, 0.587, 0.114));
      // Cold silver shadows and hot specular highlights in the existing pass.
      float silver = smoothstep(0.018,0.76,gl);
      vec3 printTone=mix(vec3(.029,.027,.048),vec3(.955,.96,1.),silver);
      printTone+=vec3(.18,.09,.01)*smoothstep(.56,.94,gl);
      col=mix(col,printTone*(1.0+pulse*.085),ramp);
      // vignette + grain
      float vv = smoothstep(0.35, 1.05, length(cv * vec2(1.15, 1.6)));
      col *= 1.0 - vv * vig;
      // Rampage rim: the edges burn red and throb with the kick drum
      float rim=smoothstep(.34,.67,length(cv*vec2(1.04,1.03)));
      col+=vec3(.62,.017,.038)*ramp*rim*(.69+pulse*.46);
      col += (hash(q * 917.0) - 0.5) * 0.028;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

export class Post {
  static create(canvas) {
    try {
      const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!gl) return null;
      return new Post(canvas, gl);
    } catch (e) { console.warn('HD-2D post disabled', e); return null; }
  }

  constructor(canvas, gl) {
    this.cv = canvas; this.gl = gl; this.ok = true;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; this.onLost && this.onLost(); });
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.prog = {};
    for (const k in FS) this.prog[k] = this.compile(FS[k]);
    this.tw = this.tex(gl.NEAREST); this.tf = this.tex(gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.rt = {}; this.sz = { w: 0, h: 0 };
    this.q = 0; // quality level from the frame-rate governor: 0 full, 1 no light rays / widest bloom, 2 no depth of field
  }

  compile(fs) {
    const gl = this.gl;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }

  tex(filter) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  target(w, h) {
    const gl = this.gl, t = this.tex(gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, fb, w, h };
  }

  // w, h: size of the low-res world canvas; ow, oh: output size in device pixels
  resize(w, h, ow, oh) {
    if (this.cv.width !== ow) this.cv.width = ow; // assigning a canvas size, even the same one, reallocates it
    if (this.cv.height !== oh) this.cv.height = oh;
    if (this.sz.w === w && this.sz.h === h) return;
    this.sz = { w, h };
    const gl = this.gl, R = this.rt;
    for (const k in R) { gl.deleteTexture(R[k].t); gl.deleteFramebuffer(R[k].fb); }
    const h2 = [Math.ceil(w / 2), Math.ceil(h / 2)], h4 = [Math.ceil(w / 4), Math.ceil(h / 4)], h8 = [Math.ceil(w / 8), Math.ceil(h / 8)];
    this.rt = {
      H0: this.target(...h2), Ht: this.target(...h2), D1: this.target(...h2),
      Q0: this.target(...h4), Qt: this.target(...h4), D2: this.target(...h4),
      BH: this.target(...h2), B1: this.target(...h2), BQ: this.target(...h4), B2: this.target(...h4),
      BE: this.target(...h8), Et: this.target(...h8), B3: this.target(...h8), RQ: this.target(...h4),
    };
    this.rt.D2b = this.target(...h4);
    this.prewarm();
  }

  // Run every pass once, so no shader or pipeline is first used mid-song (Metal builds a pipeline on a program's first draw).
  prewarm() {
    const R = this.rt, t = [1 / this.sz.w, 1 / this.sz.h];
    for (const k of ['H0', 'Q0', 'BH', 'BQ', 'BE']) this.pass('down', R[k], { s: this.tw }, { tx: t });
    for (const k of ['D1', 'D2', 'B1', 'B2', 'B3']) this.pass('blur', R[k], { s: R.H0.t }, { dir: [t[0], 0] });
    this.pass('bright', R.BH, { w: this.tw, f: this.tf }, { tx: t, thr: 0.6 });
    this.pass('rays', R.RQ, { s: R.BQ.t }, { L: [0.5, 0.4] });
    this.pass('final', null, { w: this.tw, f: this.tf, d1: R.D1.t, d2: R.D2b.t, b1: R.B1.t, b2: R.B2.t, b3: R.B3.t, r: R.RQ.t }, { wtx: t, ramp: 1, pulse: 1, rayCol: [1, 1, 1] });
    this.gl.flush();
  }

  pass(name, out, texs, uni = {}) {
    const gl = this.gl, P = this.prog[name];
    gl.useProgram(P.p);
    if (out) { gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.viewport(0, 0, out.w, out.h); }
    else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.cv.width, this.cv.height); }
    gl.uniform1f(P.u.flipY, out ? 1 : -1);
    let i = 0;
    for (const k in texs) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texs[k]); gl.uniform1i(P.u[k], i); i++; }
    for (const k in uni) { const v = uni[k], loc = P.u[k]; if (loc == null) continue; if (typeof v === 'number') gl.uniform1f(loc, v); else if (v.length === 2) gl.uniform2fv(loc, v); else if (v.length === 4) gl.uniform4fv(loc, v); else gl.uniform3fv(loc, v); }
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  blur2(src, tmp, out) {
    this.pass('blur', tmp, { s: src.t }, { dir: [1 / src.w, 0] });
    this.pass('blur', out, { s: tmp.t }, { dir: [0, 1 / tmp.h] });
  }

  // world, fg: the 2D canvases (same size). o: look parameters from the World.
  render(world, fg, o) {
    if (!this.ok) return;
    const gl = this.gl, R = this.rt, w = world.width, h = world.height;
    // re-upload into the existing texture storage (texSubImage2D) unless the size changed: no reallocation per frame
    const same = this.up && this.up[0] === w && this.up[1] === h;
    for (const [t, src] of [[this.tw, world], [this.tf, fg]]) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      if (same) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    }
    this.up = [w, h];
    const tx = [1 / w, 1 / h];
    const q = this.q;
    // depth of field chain (world only: the guns stay crisp); dropped at quality 2
    if (q < 2) {
      this.pass('down', R.H0, { s: this.tw }, { tx });
      this.blur2(R.H0, R.Ht, R.D1);
      this.pass('down', R.Q0, { s: R.D1.t }, { tx: [1 / R.D1.w, 1 / R.D1.h] });
      this.blur2(R.Q0, R.Qt, R.D2);
      this.blur2(R.D2, R.Qt, R.D2b);
    }
    // bloom chain (the widest level is dropped at quality 1, the middle one too at quality 2)
    const fx = { fxA: o.fxA, fxB: o.fxB, flashCol: o.flashCol, hazeCol: o.hazeCol };
    this.pass('bright', R.BH, { w: this.tw, f: this.tf }, { tx, thr: o.threshold, ...fx });
    this.blur2(R.BH, R.Ht, R.B1);
    if (q < 2) { this.pass('down', R.BQ, { s: R.B1.t }, { tx: [1 / R.B1.w, 1 / R.B1.h] }); this.blur2(R.BQ, R.Qt, R.B2); }
    if (q < 1) { this.pass('down', R.BE, { s: R.B2.t }, { tx: [1 / R.B2.w, 1 / R.B2.h] }); this.blur2(R.BE, R.Et, R.B3); }
    // light rays from the light source (bright buffer, quarter res); dropped at quality 1
    const rays = q < 1 && o.raysK > 0.001;
    if (rays) this.pass('rays', R.RQ, { s: R.BQ.t }, { L: [o.lightX, o.lightY] });
    const b2 = q < 2 ? R.B2.t : R.B1.t, b3 = q < 1 ? R.B3.t : b2;
    this.pass('final', null, { w: this.tw, f: this.tf, d1: q < 2 ? R.D1.t : this.tw, d2: q < 2 ? R.D2b.t : this.tw, b1: R.B1.t, b2, b3, r: R.RQ.t }, {
      wtx: tx, focusY: o.focusY, focusHalf: o.focusHalf, blurAmt: q < 2 ? o.blur : 0, bloomK: o.bloom * (q ? 1.25 : 1), raysK: rays ? o.raysK : 0, ramp: o.ramp, vig: o.vig,
      time: (performance.now() % 10000) / 1000, warm: o.warm, rayCol: o.rayCol, pulse: o.pulse || 0, ...fx,
    });
  }
}
