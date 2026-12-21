// DEADBEAT — synthesized sound polish: the reactive choir, hit/stray feedback and boss cues.
// Everything is rendered straight into Float32Arrays (no Web Audio nodes, no downloads) once, when a mission's track
// loads, and then played as plain buffers. Pure functions of (sample rate, root note), so they run in Node for tests.

const TAU = Math.PI * 2;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------------------------------------------------------------- choir
// Vowel formants (Hz, relative gain, bandwidth) for a mixed choir.
const VOWELS = {
  oo: [[350, 1, 80], [600, 0.35, 90], [2400, 0.06, 120]],
  ah: [[760, 1, 90], [1150, 0.55, 100], [2600, 0.18, 140], [3300, 0.08, 160]],
};
// One period of a voice singing `vowel` at f0: harmonics weighted by the formant envelope.
function vowelTable(f0, vowel, sr, N = 2048) {
  const T = new Float32Array(N), F = VOWELS[vowel], K = Math.min(64, Math.floor(Math.min(sr / 2.2, 7000) / f0));
  const amps = [];
  for (let k = 1; k <= K; k++) {
    const f = k * f0; let a = 0;
    for (const [fc, g, bw] of F) a += g / (1 + ((f - fc) / bw) ** 2);
    amps.push(a * (1 / Math.sqrt(k)) + 0.02 / k);
  }
  for (let k = 1; k <= K; k++) { const a = amps[k - 1], ph = (k * 1.7) % TAU; for (let i = 0; i < N; i++) T[i] += a * Math.sin(TAU * k * i / N + ph); }
  let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(T[i]));
  for (let i = 0; i < N; i++) T[i] /= pk || 1;
  return T;
}
// A looping choir pad: `notes` (MIDI), each sung by `per` slightly detuned voices with their own vibrato, two channels.
// The loop's tail is crossfaded into its head so it repeats without a click.
export function choirLoop(sr, notes, vowel, { seconds = 8, per = 3, seed = 7 } = {}) {
  const X = Math.round(sr * 0.5), L = Math.round(sr * seconds), n = L + X, R = rng(seed), N = 2048;
  const ch = [new Float32Array(n), new Float32Array(n)];
  for (const m of notes) {
    const f0 = mtof(m), T = vowelTable(f0, vowel, sr, N);
    for (let v = 0; v < per; v++) for (let c = 0; c < 2; c++) {
      const out = ch[c], det = 1 + (R() - 0.5) * 0.012, vr = 4.6 + R() * 1.4, vd = 0.004 + R() * 0.003, vp = R() * TAU;
      const ar = 0.11 + R() * 0.2, ap = R() * TAU, inc = f0 * det * N / sr;
      let ph = R() * N;
      for (let i0 = 0; i0 < n; i0 += 32) { // vibrato and level move at control rate (every 32 samples)
        const t = i0 / sr, step = inc * (1 + vd * Math.sin(TAU * vr * t + vp)), g = 0.8 + 0.2 * Math.sin(TAU * ar * t + ap), e = Math.min(n, i0 + 32);
        for (let i = i0; i < e; i++) {
          ph += step; if (ph >= N) ph -= N;
          const j = ph | 0, fr = ph - j, s = T[j] + (T[(j + 1) & (N - 1)] - T[j]) * fr;
          out[i] += s * g;
        }
      }
    }
  }
  const res = [];
  for (const out of ch) {
    for (let i = 0; i < X; i++) { const k = i / X; out[i] = out[i] * Math.sqrt(k) + out[L + i] * Math.sqrt(1 - k); }
    const loop = out.subarray(0, L); let pk = 0; for (let i = 0; i < L; i++) pk = Math.max(pk, Math.abs(loop[i]));
    for (let i = 0; i < L; i++) loop[i] /= pk || 1;
    res.push(loop);
  }
  return res;
}
// A short shouted choir "HA!": the same voices, a fast attack and a ~0.5 s fall.
export function choirStab(sr, notes, { dur = 0.7, seed = 3 } = {}) {
  const n = Math.round(sr * dur), out = new Float32Array(n), R = rng(seed), N = 2048;
  for (const m of notes) {
    const f0 = mtof(m), T = vowelTable(f0, 'ah', sr, N);
    for (let v = 0; v < 4; v++) {
      const inc = f0 * (1 + (R() - 0.5) * 0.02) * N / sr; let ph = R() * N;
      for (let i = 0; i < n; i++) {
        const t = i / sr, env = Math.min(1, t / 0.012) * Math.exp(-t * 4.2), bend = 1 + 0.02 * Math.exp(-t * 20); // a little scoop up into the note
        ph += inc * bend; if (ph >= N) ph -= N;
        out[i] += T[ph | 0] * env;
      }
    }
  }
  return norm(out, 0.9);
}

// ---------------------------------------------------------------- one-shots
function norm(a, peak = 0.9) { let p = 0; for (const v of a) p = Math.max(p, Math.abs(v)); const k = p ? peak / p : 1; for (let i = 0; i < a.length; i++) a[i] *= k; return a; }
function noise(n, seed = 1) { const R = rng(seed), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = R() * 2 - 1; return a; }
function onepole(a, cut, sr, hp = false) { // simple one-pole low/high-pass, in place
  const k = Math.exp(-TAU * cut / sr); let y = 0;
  for (let i = 0; i < a.length; i++) { y = (1 - k) * a[i] + k * y; a[i] = hp ? a[i] - y : y; }
  return a;
}
function bandsweep(a, f0, f1, q, sr) { // state-variable band-pass whose centre glides from f0 to f1
  let lo = 0, bp = 0; const n = a.length;
  for (let i = 0; i < n; i++) {
    const f = f0 * Math.pow(f1 / f0, i / n), F = 2 * Math.sin(Math.PI * Math.min(0.24, f / sr));
    lo += F * bp; const hi = a[i] - lo - bp / q; bp += F * hi; a[i] = bp;
  }
  return a;
}

// Perfect hit: a bright, short metallic ring on top of the gunshot (pitched up by the game as the multiplier climbs).
export function ping(sr) {
  const n = Math.round(sr * 0.32), a = new Float32Array(n);
  for (const [f, g, d] of [[1568, 0.73, 23], [3163, 0.31, 31], [4601, 0.17, 24], [783, 0.38, 19]]) for (let i = 0; i < n; i++) a[i] += g * Math.sin(TAU * f * i / sr) * Math.exp(-i / sr * d);
  for (let i = 0; i < Math.min(n, sr * 0.003); i++) a[i] *= i / (sr * 0.003);
  return norm(a, 0.8);
}
// Forgiven stray: a dry ricochet whine.
export function ricochet(sr) {
  const n = Math.round(sr * 0.38), a = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / sr, f = 3900 * Math.exp(-t * 7.2) + 620 + Math.sin(t*85)*42; ph += TAU * f / sr; a[i] = Math.sin(ph) * Math.min(1, t / 0.02) * Math.exp(-t * 7) * 0.6; }
  const c = onepole(noise(Math.round(sr * 0.03), 11), 2500, sr, true); for (let i = 0; i < c.length; i++) a[i] += c[i] * (1 - i / c.length);
  return norm(a, 0.7);
}
// A steel plate shears off its mount. Three descending, inharmonic
// resonances and a scatter of loose rivets. Render once, before the track.
export function streakBreak(sr) {
  const n=Math.round(sr*.49), a=new Float32Array(n), rand=rng(1701);
  const crack=onepole(noise(n,203),2100,sr,true);
  const body=onepole(noise(n,39),780,sr);
  const ring=(at,hz,gain,decay)=>{
    const start=Math.round(at*sr), end=Math.min(n,start+Math.ceil(decay*6*sr));
    const k=TAU*hz/sr;
    for(let j=0;j<end-start;j++){
      const t=j/sr;
      a[start+j]+=gain*Math.min(1,t*1600)*Math.exp(-t/decay)*Math.sin(j*k);
    }
  };
  for(const [at,f,g] of [[0,843,.36],[.06,530,.32],[.127,294,.29]]){
    ring(at,f,g,.057); ring(at+.001,f*1.039,g*.58,.043);
    ring(at,f*2.71,g*.49,.035);ring(at,f*4.19,g*.31,.026);
  }
  for(let i=0;i<16;i++){
    const t=.015+.265*rand()**1.6,f=1210+rand()*3130,g=(1-t*2.6)*.155;
    ring(t,f,g,.017+rand()*.026);ring(t+.005,f*1.44,g*.44,.025);
  }
  let phi=0;
  for(let i=0;i<n;i++){
    const t=i/sr;
    phi+=TAU*(71+222*Math.exp(-t*26))/sr;
    const fall=(Math.sin(phi)+.4*Math.sin(phi*2.033))*.51*Math.exp(-t*13);
    const grit=crack[i]*(Math.exp(-t*76)+.21*Math.exp(-Math.abs(t-.061)*105));
    const slam=body[i]*(1.9*Math.exp(-t*25)+.78*Math.exp(-Math.abs(t-.128)*38));
    a[i]=Math.tanh((a[i]+fall+grit+slam)*1.48)*Math.min(1,t*2500,(n-i)/(.035*sr));
  }
  return norm(a,.93);
}
// Boss "tell": a quick reversed swell (noise rising through a band-pass) that ends on the beat of the attack.
export function tell(sr, dur = 0.42) {
  const n = Math.round(sr * dur), a = bandsweep(noise(n, 9), 161, 3800, 2.3, sr);
  for (let i = 0; i < n; i++) { const k = i / n; a[i] *= k * k * k; }
  return norm(a, 0.8);
}
// Boss attack lands: a heavy low impact.
export function impact(sr) {
  const n = Math.round(sr * 0.7), a = new Float32Array(n), N = onepole(noise(n, 4), 900, sr); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * (48 + 204 * Math.exp(-t * 33)) / sr; a[i] = Math.tanh(2.2 * Math.sin(ph)) * Math.exp(-t * 5) + N[i] * 1.5 * Math.exp(-t * 14); }
  return norm(a, 0.95);
}
// Hold notes: a mechanical lock on 'start', a bright release on 'end', a jammed click on 'break'.
export function holdCues(sr) {
  const lock = new Float32Array(Math.round(sr * 0.12)), done = new Float32Array(Math.round(sr * 0.4)), jam = new Float32Array(Math.round(sr * 0.25));
  const N = onepole(noise(lock.length, 21), 1800, sr, true);
  for (let i = 0; i < lock.length; i++) { const t = i / sr; lock[i] = N[i] * Math.exp(-t * 60) + Math.sin(TAU * 235 * t) * Math.exp(-t * 40) * 0.6 + (t > 0.028 ? N[i] * Math.exp(-(t - 0.045) * 70) * 0.8 : 0); }
  for (let i = 0; i < done.length; i++) { const t = i / sr; done[i] = (Math.sin(TAU * 1568 * t) * 0.5 + Math.sin(TAU * 2349 * t) * 0.35) * Math.min(1, t / 0.004) * Math.exp(-t * 9); }
  let ph = 0; for (let i = 0; i < jam.length; i++) { const t = i / sr; ph += TAU * (300 * Math.exp(-t * 6)) / sr; jam[i] = Math.sign(Math.sin(ph)) * 0.3 * Math.exp(-t * 14); }
  return { start: norm(lock, 0.7), end: norm(done, 0.6), break: norm(jam, 0.6) };
}
// A cathedral bell (FM, inharmonic) with a long tail: boss enters / is defeated.
export function bell(sr, root, dur = 3.2) {
  const n = Math.round(sr * dur), a = new Float32Array(n), fc = mtof(root + 24), fm = fc * 1.41;
  for (let i = 0; i < n; i++) {
    const t = i / sr, I = 3.2 * Math.exp(-t * 1.6), e = Math.min(1, t / 0.003) * Math.exp(-t * 1.25);
    a[i] = Math.sin(TAU * fc * t + I * Math.sin(TAU * fm * t)) * e + Math.sin(TAU * fc * 0.5 * t) * 0.5 * Math.exp(-t * 0.9) * Math.min(1, t / 0.01) // hum
      + Math.sin(TAU * fc * 2.76 * t) * 0.2 * Math.exp(-t * 3.5);
  }
  return norm(a, 0.9);
}
// Phase change: a pipe-organ stinger (minor chord, drawbars 16'-8'-4'-2'), swelling in and cut on a slam.
export function organ(sr, root, dur = 1.8) {
  const n = Math.round(sr * dur), a = new Float32Array(n), chord = [root + 12, root + 15, root + 19, root + 24], N = 2048;
  const bars = [[1, 0.6], [2, 1], [4, 0.5], [6, 0.25], [8, 0.3], [12, 0.12], [16, 0.15]]; // harmonics of the 16' (half) pitch
  for (const m of chord) {
    const f = mtof(m) / 2, T = new Float32Array(N);
    for (const [h, g] of bars) { if (f * h > sr / 2.4) continue; const ph = (h * m) % TAU; for (let i = 0; i < N; i++) T[i] += g * Math.sin(TAU * h * i / N + ph); }
    const inc = f * N / sr; let p = 0;
    for (let i = 0; i < n; i++) { p += inc; if (p >= N) p -= N; a[i] += T[p | 0]; }
  }
  for (let i = 0; i < n; i++) { const t = i / sr, env = Math.min(1, t / 0.08) * (t > dur - 0.5 ? Math.max(0, (dur - t) / 0.5) : 1) * (1 + 0.12 * Math.sin(TAU * 6 * t)); a[i] = Math.tanh(a[i] * 0.35) * env; }
  return norm(a, 0.85);
}
// Boss escapes: a low choir falling away (a long "ohh" that drops an octave).
export function fall(sr, root, dur = 1.8) {
  const n = Math.round(sr * dur), a = new Float32Array(n), N = 2048;
  for (const m of [root + 12, root + 19]) {
    const T = vowelTable(mtof(m), 'oo', sr, N); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / sr, k = t / dur; ph += mtof(m) * Math.pow(0.5, k * k) * N / sr; if (ph >= N) ph -= N; a[i] += T[ph | 0] * Math.min(1, t / 0.15) * (1 - k); }
  }
  return norm(a, 0.8);
}

// Everything the engine needs for one track (root = the track's MIDI root note), rendered piece by piece with a yield
// between pieces (each under ~30 ms on a phone) so the loading screen keeps animating. Cached per root.
export const CHOIR_SR = 22050; // the choir loops have nothing above 7 kHz: half the time and memory
const yieldTick = () => new Promise((r) => setTimeout(r, 0));
export async function renderPolish(sr, root) {
  const lo = [root + 12, root + 19, root + 24], hi = [root + 24, root + 31, root + 36], P = { root };
  const jobs = [
    () => (P.choirLo = choirLoop(CHOIR_SR, lo, 'oo', { seed: 41 })),
    () => (P.choirHi = choirLoop(CHOIR_SR, hi, 'ah', { seed: 23, per: 3 })),
    () => (P.stab = choirStab(sr, [root + 12, root + 19, root + 24, root + 31])),
    () => (P.bell = bell(sr, root)), () => (P.organ = organ(sr, root)), () => (P.fall = fall(sr, root)),
  ];
  for (const j of jobs) { j(); await yieldTick(); }
  return P;
}
let common = null;
export function renderCommon(sr) { // root-independent one-shots, rendered once per session
  if (common && common.sr === sr) return common;
  return (common = { sr, ping: ping(sr), ricochet: ricochet(sr), streakBreak: streakBreak(sr), tell: tell(sr), impact: impact(sr), hold: holdCues(sr) });
}
