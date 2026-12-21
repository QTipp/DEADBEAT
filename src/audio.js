import {pulseAt,heartSounds} from './pulse.js';
// DEADBEAT — audio: produced soundtrack assets, the song clock, and gunfire as percussion.
import { stepDur, SONG, songById, MENU_THEME, TUTORIAL } from './song.js?v=61';
import { stretchBuffers } from './stretch.js?v=108';
import { renderPolish, renderCommon, CHOIR_SR } from './sfx.js?v=106';

const ROOT = 61.74; // drop-B: low B1
const hz = (semi) => ROOT * Math.pow(2, semi / 12);

function makeNoise(ctx, seconds = 2) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function curve(k, n = 2048) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
  return c;
}
function env(g, t, peak, attack, decay, hold = 0) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  if (hold) g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + decay);
}

// ---------------------------------------------------------------- instrument kit (works on any BaseAudioContext)
class Kit {
  constructor(ctx, out) {
    this.ctx = ctx; this.out = out; this.noise = makeNoise(ctx);
  }
  noiseSrc(t, dur) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    s.start(t, Math.random() * 1.2, dur + 0.05); return s;
  }
  filt(type, f, q = 0.7) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  gain(v = 1) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  pan(p) { const s = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : this.gain(); if (s.pan) s.pan.value = p; return s; }
  chain(...n) { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; }

  kick(t, v = 1, dest = this.out, short = false) {
    const c = this.ctx, o = c.createOscillator(), g = this.gain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.07);
    env(g, t, 1.1 * v, 0.002, short ? 0.16 : 0.32);
    this.chain(o, g, dest); o.start(t); o.stop(t + 0.4);
    const n = this.noiseSrc(t, 0.02), ng = this.gain();
    env(ng, t, 0.5 * v, 0.001, 0.015);
    this.chain(n, this.filt('highpass', 2500), ng, dest);
  }
  snare(t, v = 1, dest = this.out) {
    const n = this.noiseSrc(t, 0.25), g = this.gain();
    env(g, t, 0.75 * v, 0.001, 0.2);
    this.chain(n, this.filt('highpass', 1100), g, dest);
    const b = this.noiseSrc(t, 0.12), bg = this.gain();
    env(bg, t, 0.5 * v, 0.001, 0.09);
    this.chain(b, this.filt('bandpass', 1800, 0.8), bg, dest);
    const o = this.ctx.createOscillator(), og = this.gain();
    o.type = 'triangle'; o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.06);
    env(og, t, 0.55 * v, 0.001, 0.08);
    this.chain(o, og, dest); o.start(t); o.stop(t + 0.15);
  }
  hat(t, v = 1, dest = this.out, open = false) {
    const n = this.noiseSrc(t, 0.3), g = this.gain();
    env(g, t, 0.16 * v, 0.001, open ? 0.25 : 0.045);
    this.chain(n, this.filt('highpass', 7500), g, dest);
  }
  ride(t, v = 1, dest = this.out) {
    const n = this.noiseSrc(t, 0.5), g = this.gain();
    env(g, t, 0.1 * v, 0.001, 0.4);
    this.chain(n, this.filt('bandpass', 5200, 2), g, dest);
    const o = this.ctx.createOscillator(), og = this.gain(); o.type = 'square'; o.frequency.value = 3310;
    env(og, t, 0.02 * v, 0.001, 0.3); this.chain(o, this.filt('highpass', 3000), og, dest); o.start(t); o.stop(t + 0.35);
  }
  crash(t, v = 1, dest = this.out) {
    const n = this.noiseSrc(t, 1.8), g = this.gain();
    env(g, t, 0.42 * v, 0.002, 1.6);
    this.chain(n, this.filt('highpass', 3200), g, dest);
    const m = this.noiseSrc(t, 0.6), mg = this.gain();
    env(mg, t, 0.25 * v, 0.001, 0.5);
    this.chain(m, this.filt('bandpass', 6500, 1.2), mg, dest);
  }
  china(t, v = 1, dest = this.out) {
    const n = this.noiseSrc(t, 1), g = this.gain();
    env(g, t, 0.5 * v, 0.001, 0.8);
    this.chain(n, this.filt('bandpass', 2900, 1.6), g, dest);
    const h = this.noiseSrc(t, 1), hg = this.gain();
    env(hg, t, 0.25 * v, 0.001, 0.6);
    this.chain(h, this.filt('highpass', 6000), hg, dest);
  }
  tom(t, v = 1, dest = this.out) {
    const o = this.ctx.createOscillator(), g = this.gain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(85, t + 0.25);
    env(g, t, 0.8 * v, 0.002, 0.35); this.chain(o, g, dest); o.start(t); o.stop(t + 0.4);
  }
  // Industrial anvil: inharmonic metal partials.
  anvil(t, v = 1, dest = this.out) {
    for (const [f, a, d] of [[523, 0.12, 0.35], [1187, 0.08, 0.25], [1913, 0.05, 0.18], [2711, 0.035, 0.12]]) {
      const o = this.ctx.createOscillator(), g = this.gain(); o.type = 'square'; o.frequency.value = f;
      env(g, t, a * v, 0.001, d); this.chain(o, g, dest); o.start(t); o.stop(t + d + 0.05);
    }
    const n = this.noiseSrc(t, 0.05), g = this.gain(); env(g, t, 0.3 * v, 0.001, 0.03);
    this.chain(n, this.filt('bandpass', 3000, 3), g, dest);
  }
  // Huge industrial impact (pipe / piston) — used on breakdown chinas and big crashes.
  slam(t, v = 1, dest = this.out) {
    const o = this.ctx.createOscillator(), g = this.gain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.4);
    env(g, t, 0.35 * v, 0.002, 0.45);
    this.chain(o, this.filt('lowpass', 400), g, dest); o.start(t); o.stop(t + 0.5);
  }
}

// ---------------------------------------------------------------- produced audio assets
// The soundtrack: one recording per mission plus the menu theme (assets/music), each a complete mix played as it is.
// The song clock is the recording's own time (offset 0), and the charts follow each recording's beat map (song.js).
// Each recording ships twice with the same Opus audio: an .m4a (MP4) and a lossless re-pack in .webm, because older
// iPhone Safari can't decode Opus inside MP4 but can inside WebM. Only one of the two is ever downloaded, unless the
// first fails to decode.
// The tonal centre of the playing track, for the pitched stingers (Rampage ignition, the boss's summons, choir stabs).
const tuning=()=>SONG.root;
const MUSIC_V = 1;
// Mix trims under the player's volume sliders: the recordings sit 65% louder in a mission (+50%, then +10%); guns and effects are 20% lower,
// then a further 15% lower (0.8 x 0.85).
const MISSION_MUSIC = 1.5 * 1.1, SFX_TRIM = 0.8 * 0.85;
// The Final Beat's theme, "The End Is Near" (about 104 BPM). The ending starts it at `start` (a bar line, 6.42 s in), so
// its chorus lands on the film's returning beat. Past the finale's first four bars it loops them: from the finale's
// opening hit (59.83 s) to the same riff four bars on (68.96 s), before the song fades out. Both points sit 32 ms ahead
// of the downbeat's attack: browsers trim this recording's encoder delay differently (up to 26 ms apart), and the jump
// must come before the attack in all of them. Gain matches it to the menu theme's loudness.
export const ENDING_THEME = { file: 'the-end-is-near', loop: [59.8284, 68.9556], start: 6.4193, gain: 0.95 };
let order = null;
function musicOrder() {
  if (order) return order;
  // a host that can't serve .m4a lists the containers it has on <html data-music="webm">
  const only = typeof document !== 'undefined' && document.documentElement.dataset.music;
  if (only) return (order = only.split(','));
  let mp4 = 'probably', webm = '';
  try { const a = document.createElement('audio'); mp4 = a.canPlayType('audio/mp4; codecs="opus"'); webm = a.canPlayType('audio/webm; codecs="opus"'); } catch (e) {}
  return (order = !mp4 && webm ? ['webm', 'm4a'] : ['m4a', 'webm']);
}
function audible(buf) {
  if (!buf || buf.duration < 5) return false;
  const d = buf.getChannelData(0); let pk = 0;
  for (let i = 0; i < d.length; i += 97) pk = Math.max(pk, Math.abs(d[i]));
  return pk > 1e-3;
}
// One recording, decoded: the preferred container first, the other if that one can't be fetched or decoded.
async function loadMusic(ctx, file, onBytes) {
  let err;
  for (const ext of musicOrder()) {
    try {
      const buf = await decode(ctx, await fetchBytes(`assets/music/${file}.${ext}?v=${MUSIC_V}`, onBytes));
      if (!audible(buf)) throw new Error(`${file}.${ext} decoded to silence`); // some decoders fail quietly
      return buf;
    }
    catch (e) { err = e; if (ext === musicOrder()[0]) order = [...musicOrder()].reverse(); } // remember what works
  }
  throw err;
}
// The menu theme loops its last section. Across the jump the audio crossfades (25 ms, equal power) into the moment just
// before the loop start, so the loop has no click or gap; both loop points sit just before a downbeat's attack.
function loopable(ctx, buf, [ls, le], fade = 0.025) {
  const sr = buf.sampleRate, a = Math.round(ls * sr), b = Math.round(le * sr), n = Math.round(fade * sr);
  if (a < n || b > buf.length || b - a < n * 4) return buf;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) {
      const x = (i + 1) / n, gOut = Math.cos(x * Math.PI / 2), gIn = Math.sin(x * Math.PI / 2);
      d[b - n + i] = d[b - n + i] * gOut + d[a - n + i] * gIn;
    }
  }
  return buf;
}
export const ASSETS = {
  flight:'assets/raven-flight.wav', evade:'assets/raven-evade.wav', strike:'assets/raven-strike.wav',
  ignition:'assets/ignition.wav', release:'assets/release.wav?v=108', crackle:'assets/crackle.wav',
  widow: 'assets/gun-widow.wav?v=109', hymnal: 'assets/gun-hymnal.wav?v=109', dry: 'assets/gun-dry.wav?v=101',
  summons:'assets/summons.wav?v=101', dirge:'assets/dirge.wav?v=101', triumph:'assets/triumph.wav?v=101',
  splat: 'assets/splat.wav?v=101', explosion: 'assets/explosion.wav?v=101',
};

async function fetchBytes(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  if (!res.body || !res.body.getReader) { const b = await res.arrayBuffer(); onBytes(b.byteLength); return b; }
  const reader = res.body.getReader(); const chunks = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); n += value.length; onBytes(value.length); }
  const out = new Uint8Array(n); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out.buffer;
}
function decode(ctx, ab) {
  return new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
}
export async function loadAssets(ctx, onProgress = () => {}) {
  const total = 2.9e6; let got = 0;
  const bump = (n) => { got += n; onProgress(Math.min(0.99, got / total)); };
  const [entries, menu] = await Promise.all([
    Promise.all(Object.entries(ASSETS).map(async ([k, url]) => [k, await decode(ctx, await fetchBytes(url, bump))])),
    loadMusic(ctx, MENU_THEME.file, bump),
  ]);
  const B = Object.fromEntries(entries);
  B.menuLoop = MENU_THEME.loop.map((t) => Math.round(t * menu.sampleRate) / menu.sampleRate); // whole samples: no interpolation at the jump
  B.menu = loopable(ctx, menu, B.menuLoop);
  // The baked pass sweeps right for a left dodge. Mirror it once on load.
  for (const key of ['flight','evade']) {
    const b=B[key], mirrored=ctx.createBuffer(2,b.length,b.sampleRate);
    mirrored.getChannelData(0).set(b.getChannelData(1));
    mirrored.getChannelData(1).set(b.getChannelData(0));
    B[key+'Right']=mirrored;
  }
  B.tracks = {};
  onProgress(1);
  return B;
}
// One mission's recording, fetched on demand and kept for the session. The training yard plays the menu theme, which is
// already loaded (its loop crossfade sits after the last bar the tutorial uses).
export async function loadTrack(ctx, B, id, onProgress = () => {}) {
  if (B.tracks[id]) return B.tracks[id];
  const s = songById(id); if (!s) throw new Error(`no track for ${id}`);
  const total = 1.4e6; let got = 0;
  const bump = (n) => { got += n; onProgress(Math.min(0.99, got / total)); };
  const song = s.file === MENU_THEME.file && B.menu ? B.menu : await loadMusic(ctx, s.file, bump);
  const T = { id, song, songOffset: 0 };
  B.tracks[id] = T; onProgress(1);
  return T;
}

// Practice mode: the track slowed to `speed` with its pitch kept, rendered once before the run.
// Only retain the current rehearsal.
export async function practiceTrack(ctx,T,speed,onProgress,range) {
  if(speed>=1)return T;
  const origin=range?.startAt||0, end=range?.partial?range.end+3:Infinity;
  if(T.slow?.speed===speed&&T.slow.origin===origin&&T.slow.end===end)return T.slow;
  T.slow=null;
  const [song]=await stretchBuffers(ctx,[T.song],speed,
    origin+T.songOffset,onProgress,end+T.songOffset);
  return T.slow={id:T.id,song,origin,end,speed,songOffset:0};
}

// Output safety curve for the WaveShaper (its input is the signal at half level, so x = ±1 means ±2 full scale).
function safetyCurve(n = 4097, knee = 0.87, ceil = 0.975) {
  const k = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(v);
    k[i] = a <= knee ? v : Math.sign(v) * (knee + (ceil - knee) * Math.tanh((a - knee) / (ceil - knee)));
  }
  return k;
}
// ---------------------------------------------------------------- live engine
export class AudioEngine {
  constructor() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const c = this.ctx;
    this.kit = new Kit(c, null);
    this.out = c.createDynamicsCompressor(); // final limiter
    this.out.threshold.value = -2; this.out.ratio.value = 20; this.out.attack.value = 0.001; this.out.release.value = 0.1;
    // The compressor reacts too slowly for a gunshot's first milliseconds, so a safety clipper follows it: untouched below
    // -1.2 dBFS, then a smooth curve that never passes -0.2 dBFS. No oversampling: it would add latency and overshoot.
    this.safety = c.createWaveShaper(); this.safety.curve = safetyCurve(); this.safety.oversample = 'none';
    this.safetyIn = c.createGain(); this.safetyIn.gain.value = 0.5; // the curve spans ±2: up to +6 dB of overshoot is shaped
    this.out.connect(this.safetyIn); this.safetyIn.connect(this.safety); this.safety.connect(c.destination);
    this.vol = { music: c.createGain(), weapons: c.createGain(), fx: c.createGain() };
    // low health: music, guns and effects all pass through one low-pass that closes as health drops (the voice and the
    // heartbeat skip it, so they stay clear over the muffle). Open (20 kHz) it is inaudible.
    this.hurtLP = c.createBiquadFilter(); this.hurtLP.type = 'lowpass'; this.hurtLP.frequency.value = 20000; this.hurtLP.Q.value = 0.9;
    this.hurtLP.connect(this.out);
    for (const g of Object.values(this.vol)) g.connect(this.hurtLP);
    this.heartG = c.createGain(); this.heartG.connect(this.out); // heartbeat + flatline
    this.life = { f:20000, mix:1, last:null };
    this.heartSamples=heartSounds(c);
    this.heartDuck=c.createGain();
    // music path: duck -> tutorial timing filter -> music volume
    this.duck = c.createGain();
    this.musicLP = c.createBiquadFilter(); this.musicLP.type = 'lowpass'; this.musicLP.frequency.value = 20000;
    this.vol.voice = c.createGain(); this.vol.voice.connect(this.out);
    this.voDuck = c.createGain(); // music dips under the tutorial voice-over
    this.duck.connect(this.musicLP); this.musicLP.connect(this.voDuck); this.voDuck.connect(this.heartDuck); this.heartDuck.connect(this.vol.music);
    this.mainMix = c.createGain(); this.mainMix.connect(this.duck);
    // weapons: dry + light combo slapback
    this.gunBus = c.createGain(); this.gunBus.gain.value = 1.16; this.gunBus.connect(this.vol.weapons);
    this.echo = c.createDelay(1); this.echo.delayTime.value = stepDur() * 2;
    this.echoFb = c.createGain(); this.echoFb.gain.value = 0.32;
    this.echoSend = c.createGain(); this.echoSend.gain.value = 0;
    const ehp = c.createBiquadFilter(); ehp.type = 'highpass'; ehp.frequency.value = 400;
    this.gunBus.connect(this.echoSend); this.echoSend.connect(this.echo); this.echo.connect(ehp); ehp.connect(this.echoFb); this.echoFb.connect(this.echo); ehp.connect(this.vol.weapons);
    this.fxBus = this.vol.fx;
    // choir stabs (boss cues) on the music path, so gunfire and the voice duck them too
    this.choirBus = c.createGain(); this.choirLP = c.createBiquadFilter(); this.choirLP.type = 'lowpass'; this.choirLP.frequency.value = 1800;
    this.choirBus.connect(this.choirLP); this.choirLP.connect(this.duck);
    this.pol = null; this.polCache = {};
    this.setVolumes({ music: 0.8, weapons: 0.9, fx: 0.8, voice: 0.9 });
    this.vo = null; this.voReady = null; this.voCur = null; this.voEnd = 0;
    this.t0 = null; this.src = null; this.B = null;
  }

  setVolumes(v) { this.volumes = { ...this.volumes, ...v }; for (const k of ['music', 'weapons', 'fx', 'voice']) this.vol[k].gain.value = (this.volumes[k] ?? 0.8) * (k === 'weapons' || k === 'fx' ? SFX_TRIM : 1); this.heartG.gain.value = this.volumes.heart ?? .8; }

  // Must be called straight from a tap. Nothing here may wait on the <audio> element: on iOS its play()
  // promise can stay pending forever, which used to leave the splash screen stuck.
  async unlock() {
    const resumed = this.ctx.state === 'running' ? Promise.resolve() : this.ctx.resume().catch(() => {}); // inside the gesture
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    try { if (!this.unlockEl) { // iOS: an <audio> element moves the page into the "playback" category, so the ringer switch doesn't mute it
      const a = document.createElement('audio');
      // A zero-duration looping WAV can continually seek to zero in a media process.
      // Retain synchronous iOS unlock and play an actual second of silent PCM.
      const header=atob('UklGRqQ+AABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YYA+AAA=');
      a.src='data:audio/wav;base64,'+btoa(header+'\x00'.repeat(16000));
      a.loop = true; a.setAttribute('playsinline', ''); a.volume = 0.01; this.unlockEl = a; const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); } } catch (e) {}
    // play a one-sample silent buffer too: the classic iOS unlock
    try { const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0); } catch (e) {}
    await Promise.race([resumed, new Promise((r) => setTimeout(r, 1500))]);
  }

  // Minimising: stop the clock and the silent unlock element (iOS pauses that element in the background anyway).
  sleep() {
    try { this.unlockEl?.pause(); } catch (e) {}
    return this.ctx.suspend().catch(() => {});
  }
  // Coming back. iOS keeps the context suspended ("interrupted") and the unlock element paused until a tap; without that
  // element the ringer switch mutes the page. So this runs once straight away and again from the next tap: it restarts the
  // element, plays a one-sample buffer, and resumes the context if `resume` (not while a mission is paused).
  wake(resume = true) {
    try { if (this.unlockEl?.paused) { const pr = this.unlockEl.play(); if (pr && pr.catch) pr.catch(() => {}); } } catch (e) {}
    try { const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0); } catch (e) {}
    return resume && this.ctx.state !== 'running' ? this.ctx.resume().catch(() => {}) : Promise.resolve();
  }

  // Song clock. `perf` is a performance.now() timestamp (e.g. an input event's timeStamp).
  ctxTimeAt(perf = performance.now()) {
    const c = this.ctx;
    if (c.getOutputTimestamp) {
      const ts = c.getOutputTimestamp();
      if (ts && ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (perf - ts.performanceTime) / 1000;
    }
    const lat = (c.outputLatency || 0) + (c.baseLatency || 0);
    return c.currentTime - lat + (perf - performance.now()) / 1000;
  }
  // The song clock is piecewise linear so the music can be slowed (tutorial bullet time): each segment
  // starts at context time c with song position p and plays at rate r.
  songTime(perf) {
    if (!this.seg) return 0;
    const ct = this.ctxTimeAt(perf);
    return this.posAt(ct);
  }
  // true during the run-up after a rewind, until just before the point where the player paused (input is ignored meanwhile,
  // so stray taps can't break the streak; it opens a little early so the next note's early window is still there)
  get holding() { return !!this.holdUntil && this.ctxTimeAt() < this.holdUntil - 0.3; }
  // After a pause: rewind the music and the chart together by `back` song-seconds, so the player gets a run-up into the
  // next note. Notes already judged stay judged, so nothing in the replayed stretch scores twice.
  // at: the song position the player last saw and heard (the game's song time at the pause, which allows for output latency)
  rewind(back, at) {
    const B = this.track; if (!this.src || !this.seg || !B) return 0;
    const c = this.ctx, now = c.currentTime, P = Math.min(at ?? this.posAt(now), this.posAt(now)), r = this.seg[this.seg.length - 1].r, sp = this.speed || 1;
    const from = Math.max(B.origin||0, P - back); if (P - from < 0.5) return 0;
    try { this.src.stop(); } catch (e) {} this.src.disconnect();
    const when = now + 0.08, off = (from-(B.origin||0)) / sp + B.songOffset;
    const src = c.createBufferSource(); src.buffer = B.song; src.playbackRate.value = r / sp; src.connect(this.mainMix); src.start(when, off);
    this.src = src; this.seg = [{ c: when, p: from, r }];
    this.holdP = P; this.holdUntil = when + (P - from) / r;
    return this.holdUntil - now;
  }
  posAt(ct) { let s = this.seg[0]; for (const x of this.seg) { if (x.c <= ct) s = x; else break; } return s.p + s.r * (ct - s.c); }
  get rate() { const ct = this.ctxTimeAt(); let r = 1; if (this.seg) for (const x of this.seg) { if (x.c <= ct) r = x.r; else break; } return r; }
  setRate(r, dur = 0.35) { // glide the playback rate in small steps, logging each step on the song clock
    if (!this.src || !this.seg) return;
    const c = this.ctx, last = this.seg[this.seg.length - 1], r0 = last.r, n = Math.max(1, Math.round(dur / 0.03));
    let t = Math.max(c.currentTime + 0.02, last.c + 0.001);
    for (let i = 1; i <= n; i++, t += dur / n) {
      const L = this.seg[this.seg.length - 1], rate = r0 + (r - r0) * i / n;
      this.seg.push({ c: t, p: L.p + L.r * (t - L.c), r: rate });
      this.src.playbackRate.setValueAtTime(rate / (this.speed || 1), t);
    }
    this.musicLP.frequency.setTargetAtTime(r < 0.9 ? 1400 : 20000, c.currentTime, 0.12); // slow-mo sounds muffled and heavy
  }

  // rate: Endless Crusade plays a leg faster (the buffer runs at `rate`, pitch and all; the song clock with it).
  // fade: chain from the song that is playing instead of cutting it: it fades out over `fade` seconds under the new one.
  play(B, offset = 0, rate = 1, fade = 0) { // B: a track from loadTrack, or a Practice track from practiceTrack (B.speed < 1)
    if (fade > 0 && this.src) this.fadeAway(fade); else this.stop();
    this.menuStop();
    const c = this.ctx, when = c.currentTime + 0.12, sp = (B.speed || 1) * rate;
    this.speed = B.speed || 1; // the song clock runs at `sp` song-seconds per second; a Practice buffer itself plays at rate 1
    this.echo.delayTime.value = Math.min(1, stepDur() * 2 / sp);
    this.mainMix.gain.cancelScheduledValues(c.currentTime); this.mainMix.gain.setValueAtTime(MISSION_MUSIC, c.currentTime);
    const at = (offset-(B.origin||0)) / sp + B.songOffset;
    const src = c.createBufferSource(); src.buffer = B.song; src.playbackRate.value = rate; src.connect(this.mainMix); src.start(when, at);
    this.t0 = when - offset / sp; this.seg = [{ c: when, p: offset, r: sp }]; this.src = src; this.track = B; this.holdUntil = 0;
    this.musicLP.frequency.cancelScheduledValues(c.currentTime); this.musicLP.frequency.value = 20000;
  }
  // the playing song's tail fades out on its own gain, so the next song can start under it
  fadeAway(sec) {
    const c = this.ctx, t = c.currentTime, g = c.createGain(), src = this.src;
    g.gain.setValueAtTime(MISSION_MUSIC, t); g.gain.linearRampToValueAtTime(0, t + sec); g.connect(this.duck);
    src.disconnect(); src.connect(g); try { src.stop(t + sec + 0.05); } catch (e) {}
    src.onended = () => { src.disconnect(); g.disconnect(); };
    this.src = null; this.setRampage(false, true);
  }
  fadeOut(sec = 1) { const g = this.mainMix.gain, t = this.ctx.currentTime; g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + sec); this.setRampage(false); }
  // The menu theme: the intro plays once, then the loop runs for as long as the menus are open (moving between menus
  // never restarts it).
  menuStart(B) {
    if (this.menuSrc || !B || !B.menu) return;
    const c = this.ctx, src = c.createBufferSource(); src.buffer = B.menu; src.loop = true;
    [src.loopStart, src.loopEnd] = B.menuLoop;
    const g = c.createGain(); g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.9, c.currentTime + 0.25);
    src.connect(g); g.connect(this.voDuck); src.start(c.currentTime + 0.05, 0); // through the voice duck: story narration dips it
    this.menuSrc = src; this.menuGain = g; this.menuAt = c.currentTime + 0.05; this.menuLoop = B.menuLoop;
  }
  // The menu theme's beat (fractional; beat 0 = its first downbeat) at context time ct, following the loop.
  menuBeat(ct = this.ctx.currentTime) {
    if (!this.menuSrc || this.menuAt == null) return null;
    let p = ct - this.menuAt; const [ls, le] = this.menuLoop;
    if (p >= le) p = ls + (p - ls) % (le - ls);
    const b = MENU_THEME.beats, n = b.length - 1;
    if (p <= b[0]) return (p - b[0]) / (b[1] - b[0]);
    let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m] <= p) lo = m; else hi = m; }
    return lo + Math.min(1.5, (p - b[lo]) / (b[lo + 1] - b[lo]));
  }
  menuStop() {
    if (!this.menuSrc) return;
    const c = this.ctx, s = this.menuSrc, g = this.menuGain; this.menuSrc = null; this.menuAt = null;
    g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime); g.gain.linearRampToValueAtTime(0, c.currentTime + 0.4);
    try { s.stop(c.currentTime + 0.45); } catch (e) {}
  }
  // The Final Beat's theme: fetched once, when the ending is near; kept for the session.
  endingLoad(B) {
    if (!B) return Promise.resolve(null);
    return B.endingP ||= loadMusic(this.ctx, ENDING_THEME.file, () => {}).then((buf) => {
      B.endingLoop = ENDING_THEME.loop.map((t) => Math.round(t * buf.sampleRate) / buf.sampleRate);
      return (B.ending = loopable(this.ctx, buf, B.endingLoop));
    }, (e) => { B.endingP = null; throw e; });
  }
  // Start it at track position `pos` (s), `wait` seconds from now, replacing any copy already playing. It eases in over
  // 0.35 s, because it starts mid-song.
  endingStart(B, pos = ENDING_THEME.start, wait = 0) {
    if (!B?.ending) return false;
    this.endingStop(0.05);
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), [ls, le] = B.endingLoop;
    src.buffer = B.ending; src.loop = true; src.loopStart = ls; src.loopEnd = le;
    if (pos >= le) pos = ls + (pos - ls) % (le - ls);
    const at = c.currentTime + 0.02 + Math.max(0, wait);
    g.gain.setValueAtTime(0, c.currentTime); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(ENDING_THEME.gain, at + 0.35);
    src.connect(g); g.connect(this.voDuck); src.start(at, Math.max(0, pos));
    this.endSrc = src; this.endGain = g; this.endOrigin = at - pos;
    return true;
  }
  endingStop(fade = 0.6) {
    if (!this.endSrc) return;
    const c = this.ctx, s = this.endSrc, g = this.endGain; this.endSrc = null;
    g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime); g.gain.linearRampToValueAtTime(0, c.currentTime + fade);
    try { s.stop(c.currentTime + fade + 0.05); } catch (e) {}
  }
  // ---- voice lines (none ship now; say() plays whatever is put in this.vo)
  voiceBusy() { return this.ctx.currentTime < this.voEnd - 0.2; }
  // Play a line; returns its length in seconds (0 if it is not loaded or was not played).
  // interrupt: cut the current line (with a short fade). Otherwise a busy voice means the new line is skipped.
  say(key, { interrupt = false } = {}) {
    const buf = this.vo?.[key]; if (!buf) return 0;
    if (this.voiceBusy() && !interrupt) return 0;
    const c = this.ctx, t = c.currentTime;
    this.voiceStop(0.06);
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.connect(g); g.connect(this.vol.voice); s.start(t + 0.03);
    this.voCur = { s, g }; this.voEnd = t + 0.03 + buf.duration;
    const d = this.voDuck.gain; d.cancelScheduledValues(t); d.setValueAtTime(d.value, t); d.linearRampToValueAtTime(0.32, t + 0.12);
    d.setValueAtTime(0.32, this.voEnd - 0.25); d.linearRampToValueAtTime(1, this.voEnd + 0.35);
    s.onended = () => { if (this.voCur?.s === s) this.voCur = null; s.disconnect(); g.disconnect(); };
    return buf.duration;
  }
  voiceStop(fade = 0.12) {
    const c = this.ctx, t = c.currentTime, v = this.voCur; this.voCur = null;
    if (v) { v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + fade); try { v.s.stop(t + fade + 0.02); } catch (e) {} }
    this.voEnd = 0;
    const d = this.voDuck.gain; d.cancelScheduledValues(t); d.setValueAtTime(d.value, t); d.linearRampToValueAtTime(1, t + 0.3);
  }
  stop() {
    this.endFlight(); this.voiceStop(); if (this.src) { try { this.src.stop(); } catch (e) {} this.src.disconnect(); } this.src = null; this.setRampage(false, true); this.lifeTick(null); }

  // ---- low health. Called once a frame with health as a fraction of max (null: no run, open everything up).
  lifeTick(hp) {
    const c = this.ctx, t = c.currentTime, L = this.life;
    const k = hp == null ? 0 : Math.min(1, Math.max(0, (0.7 - hp) / 0.7));
    const f = 20000 * Math.pow(600 / 20000, Math.pow(k, 1.3));
    if (Math.abs(Math.log(f / L.f)) > 0.04 || (k === 0 && L.f !== 20000)) {
      this.hurtLP.frequency.setTargetAtTime(f, t, f < L.f ? 0.07 : 0.5); L.f = f; // glides on from wherever it is now
    }
    const pulse = this.src && !this.flatAt && this.heartG.gain.value>0 ? pulseAt(hp) : null;
    const target=pulse?.music ?? 1;
    if(Math.abs(target-L.mix)>.005 || (!pulse && L.mix!==1)){
      this.heartDuck.gain.setTargetAtTime(target,t,target < L.mix ? .055 : .23);
      L.mix=target;
    }
    if(!pulse){
      // Preserve spacing if regeneration and another hit cross 50% in quick succession.
      if(hp==null || !this.src)L.last=null;
      return;
    }
    // Schedule just ahead on the AudioContext timeline, which freezes on pause.
    const next=L.last==null ? t+.012 : L.last+60/pulse.bpm;
    if(next<=t+.045){
      L.last=Math.max(t+.006,next);
      this.heartbeat(L.last,pulse.gain,pulse.gap);
    }
  }
  heartbeat(t,v=1,gap=.16){
    this.heartSamples.forEach((buffer,i)=>{
      const src=this.ctx.createBufferSource(), gain=this.ctx.createGain();
      src.buffer=buffer; gain.gain.value=v*(i ? .64 : 1);
      src.connect(gain); gain.connect(this.heartG); src.start(t+i*gap);
    });
  }
  // death: the heart stops and the monitor flatlines, one long beep that fades out under the results screen
  // beatIn: seconds until the last thump (the death screen times it to its picture), gap: silence before the tone,
  // hold: how long the tone holds before its 1.2 s fade
  flatline({ beatIn = 0, gap = 0.45, hold = 2.2 } = {}) {
    const c = this.ctx, now = c.currentTime + 0.02, t = now + beatIn; this.flatAt = t; this.life.last = null;
    this.hurtLP.frequency.setTargetAtTime(350, now, 0.25); this.life.f = 350;
    this.heartbeat(t, 1, 0.18);
    const o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = 988; o2.type = 'square'; o2.frequency.value = 988; lp.type = 'lowpass'; lp.frequency.value = 2600;
    const g2 = c.createGain(); g2.gain.value = 0.12; o2.connect(g2); g2.connect(lp); o.connect(lp); lp.connect(g);
    const s = t + gap; // a beat of silence after the last thump, then the tone
    g.gain.setValueAtTime(0, t); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.13, s + 0.01);
    g.gain.setValueAtTime(0.13, s + hold); g.gain.linearRampToValueAtTime(0, s + hold + 1.2);
    g.connect(this.heartG); o.start(s); o2.start(s); o.stop(s + hold + 1.3); o2.stop(s + hold + 1.3);
    this.flatTone = { g, s, hold };
    clearTimeout(this.flatTimer);
    this.flatTimer=setTimeout(() => { this.flatAt = null; this.flatTone = null; }, (beatIn + gap + hold + 1.8) * 1000);
  }
  // the death screen was skipped: fade the flatline out now
  flatlineCut(sec = 0.35) {
    const F = this.flatTone; if (!F) return; const t = this.ctx.currentTime;
    clearTimeout(this.flatTimer);this.flatAt=null;this.flatTone=null;
    F.g.gain.cancelScheduledValues(t); F.g.gain.setValueAtTime(t < F.s ? 0 : 0.13, t); F.g.gain.linearRampToValueAtTime(0, t + sec);
  }
  pause() { return this.ctx.suspend(); }
  resume() { return this.ctx.resume(); }

  duckFor(amount = 0.8) {
    const g = this.duck.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(amount, t + 0.004); g.setTargetAtTime(1, t + 0.045, 0.06);
  }

  // Gunfire. side 'L' (WIDOW revolver) | 'R' (HYMNAL autopistol). Produced samples; level and transient vary with timing.
  shot(buf, { pan = 0, gain = 1, rate = 1, dest = this.gunBus, delay = 0 } = {}) {
    if (!buf) return;
    const c = this.ctx, s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = c.createGain(); g.gain.value = gain;
    const p = this.kit.pan(pan); s.connect(g); g.connect(p); p.connect(dest); s.start(c.currentTime + delay);
  }
  gunshot(side, { quality = 'great', both = false, combo = 0, auto = false } = {}) {
    const B = this.B; if (!B) return;
    if (auto) { // full-auto hold tick: one short, lighter source and a gentle duck, so a stream doesn't pile up nodes
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime; s.buffer = side === 'L' ? B.widow : B.hymnal;
      s.playbackRate.value = (this.rampageOn ? .97:1.12) + Math.random() * 0.06; g.gain.setValueAtTime(0.55, t); g.gain.setTargetAtTime(0, t + 0.05, 0.03);
      s.connect(g); g.connect(this.gunBus); s.start(t); s.stop(t + 0.16); if(!this.rampageOn)this.duckFor(.89); return;
    }
    const good = quality === 'perfect' || quality === 'great' || quality === 'good';
    const level = quality === 'perfect' ? 1.15 : good ? 0.95 : 0.7;
    const rate = (this.rampageOn ? .89:.97) + (Math.random() - 0.5) * 0.088;
    if(this.rampageOn&&good&&(!both||side==='L'))
      this.shot(B.explosion,{pan:side==='L'?-.28:.28,gain:.16,rate:1.31,delay:.012});
    this.shot(side === 'L' ? B.widow : B.hymnal, { pan: side === 'L' ? -0.55 : 0.55, gain: level, rate });
    if (both && side === 'R') this.shot(B.explosion, { gain: 0.35, rate: 1.6 }); // combined blast: extra low boom
    if (combo >= 50 && good) this.shot(side === 'L' ? B.widow : B.hymnal, { pan: side === 'L' ? -0.3 : 0.3, gain: 0.35, rate: 0.6 }); // heavier as the streak grows
    const t = this.ctx.currentTime;
    this.echoSend.gain.setTargetAtTime(combo >= 30 ? .065 : 0, t, 0.05);
    if(!this.rampageOn)this.duckFor(both ? .73 : .82);
    if (quality === 'perfect' && this.com) { // a bright ring on a Perfect, a step higher at each multiplier
      const m = combo >= 50 ? 3 : combo >= 30 ? 2 : combo >= 10 ? 1 : 0;
      this.play1(this.com.ping, { gain: 0.16 + m * 0.03, rate: [1, 1.122, 1.26, 1.335][m] * (side === 'L' ? 1 : 1.059), pan: side === 'L' ? -0.4 : 0.4, dest: this.gunBus });
    }
  }

  dryClick(side) { this.shot(this.B?.dry, { pan: side === 'L' ? -0.5 : 0.5, gain: 0.7, dest: this.fxBus }); }
  projectile(dir,seconds) {
    const buf=dir==='R'?this.B.flightRight:this.B.flight;
    // The incoming rush peaks at 0.9s. Align it with the approach in song time.
    this.endFlight();
    const c=this.ctx,s=c.createBufferSource(),g=c.createGain();
    s.buffer=buf;s.playbackRate.value=Math.min(1.55,Math.max(.27,.90/Math.max(seconds,.05)));
    g.gain.value=.84;s.connect(g);g.connect(this.fxBus);s.start();
    this.flight={s,g};
  }
  endFlight(){
    if(!this.flight)return;
    const {s,g}=this.flight,t=this.ctx.currentTime;
    g.gain.setTargetAtTime(0,t,.012);s.stop(t+.065);this.flight=null;
  }
  dodgeCue(dir,miss){
    this.endFlight();
    if(miss){
      this.duckFor(.55);
      this.shot(this.B.strike,{gain:1.04,dest:this.fxBus,delay:.025});
    }else{
      this.duckFor(.76);
      this.shot(dir==='R'?this.B.evadeRight:this.B.evade,{gain:.96,dest:this.fxBus});
    }
  }
  whoosh() {
    this.shot(this.B?.dry,{gain:.51,rate:.73,dest:this.fxBus,delay:.27}); // camera swoop into first person
    const c = this.ctx, k = this.kit, t = c.currentTime + 0.05, n = k.noiseSrc(t, 2.6), f = k.filt('bandpass', 300, 1.2), g = k.gain();
    f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(2400, t + 2.3);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 1.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    k.chain(n, f, g, this.fxBus);
  }
  hurt() {
    this.shot(this.B?.splat,{dest:this.fxBus,gain:.44,rate:.66});
    const c = this.ctx, k = this.kit, t = c.currentTime;
    const n = k.noiseSrc(t, 0.3), g = k.gain(); env(g, t, 0.5, 0.005, 0.22);
    k.chain(n, k.filt('bandpass', 600, 2), g, this.fxBus);
    const o = c.createOscillator(), og = k.gain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.25);
    env(og, t, 0.18, 0.005, 0.25); k.chain(o, k.filt('lowpass', 900), og, this.fxBus); o.start(t); o.stop(t + 0.3);
  }
  splat(v = 1) { this.shot(this.B?.splat, { gain: 0.55 * v, rate: 0.9 + Math.random() * 0.25, dest: this.fxBus, delay: 0.015 }); }
  explode(big = 1) { this.shot(this.B?.explosion, { gain: 0.6 * Math.min(1.4, big), rate: 1.15 - Math.min(0.4, big * 0.15), dest: this.fxBus, delay: 0.01 }); }
  roar() {
    this.shot(this.B?.explosion,{gain:.22,rate:.5,dest:this.fxBus});
    const c = this.ctx, k = this.kit, t = c.currentTime;
    for (const d of [-20, 0, 17]) {
      const o = c.createOscillator(), g = k.gain(); o.type = 'sawtooth'; o.detune.value = d;
      o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(95, t + 0.6); o.frequency.exponentialRampToValueAtTime(45, t + 1.6);
      env(g, t, 0.16, 0.15, 1.4, 0.2); k.chain(o, k.filt('bandpass', 500, 1.5), g, this.fxBus); o.start(t); o.stop(t + 1.9);
    }
  }
  // Rampage is ready: a rising, growling horn call with a bell on top. Distinct from every other sound in the game.
  readyCue(strong = true) {
    const c = this.ctx, k = this.kit, t = c.currentTime, v = strong ? 1 : 0.55;
    for (const [i, s] of [[0, 0], [1, 5], [2, 12]]) {
      const tt = t + i * 0.13, o = c.createOscillator(), o2 = c.createOscillator(), g = k.gain();
      o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = hz(s + 24); o2.frequency.value = hz(s + 24) * 1.005;
      const ws = c.createWaveShaper(); ws.curve = curve(4);
      env(g, tt, 0.16 * v, 0.01, i === 2 ? 0.7 : 0.16);
      k.chain(o, ws, k.filt('lowpass', 2400), g, this.fxBus); o2.connect(ws);
      o.start(tt); o2.start(tt); o.stop(tt + 0.9); o2.stop(tt + 0.9);
    }
    const b = c.createOscillator(), bm = c.createOscillator(), bmg = k.gain(600), bg = k.gain(); // FM bell
    b.frequency.value = hz(48); bm.frequency.value = hz(48) * 3.5; bm.connect(bmg); bmg.connect(b.frequency);
    env(bg, t + 0.26, 0.14 * v, 0.002, 1.1); k.chain(b, bg, this.fxBus); b.start(t + 0.26); bm.start(t + 0.26); b.stop(t + 1.6); bm.stop(t + 1.6);
  }

  chime(kind) { // phrase complete / rampage ready / milestone
    const c = this.ctx, k = this.kit, t = c.currentTime;
    const seq = kind === 'ready' ? [0, 7, 12, 19] : kind === 'milestone' ? [0, 12] : [0, 7, 12];
    seq.forEach((s, i) => {
      const o = c.createOscillator(), g = k.gain(); o.type = 'square'; o.frequency.value = hz(s + 36);
      env(g, t + i * 0.07, 0.07, 0.002, 0.25); k.chain(o, k.filt('lowpass', 3500), g, this.fxBus); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.3);
    });
  }

  rampageCue(on) {
    this.shot(on?this.B?.ignition:this.B?.release,{
      gain:on?.7:.81,rate:on?2**((tuning()-36)/12):1,dest:this.fxBus
    });
  }

  // The fire occupies the effects bus only. Music keeps its unfiltered mix: Rampage adds no music.
  setRampage(on,instant=false) {
    this.rampageOn=on;
    const c=this.ctx,t=c.currentTime;
    if(on && !this.bed && this.B?.crackle){
      const src=c.createBufferSource(),out=c.createGain();
      src.buffer=this.B.crackle;src.loop=true;src.connect(out);out.connect(this.fxBus);
      out.gain.setValueAtTime(0,t);out.gain.linearRampToValueAtTime(.48,t+.26);
      src.start(t);this.bed={out,src};
    }
    if(!on){
      if(this.bed){
        const {src,out}=this.bed; this.bed=null;
        const end=t+(instant?.012:.21);
        out.gain.cancelScheduledValues(t);out.gain.setValueAtTime(out.gain.value,t);
        out.gain.linearRampToValueAtTime(0,end);
        src.onended=()=>{src.disconnect();out.disconnect();};src.stop(end);
      }
    }
  }

  // ---- sound polish (src/sfx.js). All buffers are rendered while the track loads; at play time each cue is one buffer source.
  async preparePolish(root) {
    root=tuning();
    const c = this.ctx, sr = c.sampleRate;
    if (!this.com) { const C = renderCommon(sr), mk = (a) => this.buf(a, sr); this.com = { ping: mk(C.ping), ricochet: mk(C.ricochet), streakBreak: mk(C.streakBreak), tell: mk(C.tell), impact: mk(C.impact), hold: { start: mk(C.hold.start), end: mk(C.hold.end), break: mk(C.hold.break) } }; }
    if (!this.polCache[root]) {
      const P = await renderPolish(sr, root);
      // the choir pads only swell under the victory screen (endings.js); the music itself never changes with the streak
      this.polCache = { [root]: { choirLo: this.buf(P.choirLo, CHOIR_SR), choirHi: this.buf(P.choirHi, CHOIR_SR), stab: this.buf(P.stab, sr), bell: this.buf(P.bell, sr), organ: this.buf(P.organ, sr), fall: this.buf(P.fall, sr) } }; // keep one root
    }
    this.pol = this.polCache[root];
  }
  buf(ch, sr) { const arr = Array.isArray(ch) ? ch : [ch], b = this.ctx.createBuffer(arr.length, arr[0].length, sr); arr.forEach((a, i) => b.copyToChannel ? b.copyToChannel(a, i) : b.getChannelData(i).set(a)); return b; }
  play1(buf, { gain = 1, rate = 1, pan = 0, dest = this.fxBus, delay = 0 } = {}) {
    if (!buf) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain;
    if (pan) { const p = this.kit.pan(pan); s.connect(g); g.connect(p); p.connect(dest); } else { s.connect(g); g.connect(dest); }
    s.start(c.currentTime + delay); s.onended = () => { s.disconnect(); g.disconnect(); };
  }
  strayCue(side) {
    this.play1(this.com?.ricochet,{gain:.32,pan:side==='L'?-.5:.5,rate:.95+Math.random()*.1});
  }
  streakLost(count) {
    if(!(count>0))return;
    // Let the initial gunshot or projectile impact through before the snap.
    // Losing a long streak sounds heavier without adding another trigger.
    const weight=Math.min(1,count/30);
    this.play1(this.com?.streakBreak,{gain:.48+.32*weight,rate:1.09-.21*weight,delay:.036,dest:this.fxBus});
  }
  // Boss cues (called by the boss fight): enter, tell, attack, phase, defeat, escape.
  bossCue(name) {
    const P = this.pol, C = this.com; if (!C) return;
    switch (name) {
      case 'enter': this.shot(this.B?.summons,{dest:this.fxBus,gain:.57,rate:2**((tuning()-36)/12)}); this.play1(P?.bell, { gain: 0.6 }); this.play1(P?.bell, { gain: 0.35, rate: 0.5, delay: 0.02 }); break;
      case 'tell': this.play1(C.tell, { gain: 0.38 }); break;
      case 'attack': this.play1(C.impact, { gain: 0.75 }); this.duckFor(0.5); break;
      case 'phase': this.play1(P?.organ, { gain: 0.5 }); this.play1(P?.stab, { gain: 0.3, dest: this.choirBus, delay: 0.05 }); this.duckFor(0.6); break;
      case 'defeat': this.play1(P?.bell, { gain: 0.7 }); this.play1(P?.stab, { gain: 0.35, dest: this.choirBus }); break;
      case 'escape': this.play1(P?.fall, { gain: 0.5 }); break;
    }
  }
  holdCue(side, kind) { this.play1(this.com?.hold[kind], { gain: kind === 'break' ? 0.45 : 0.4, pan: side === 'L' ? -0.5 : 0.5, dest: kind === 'end' ? this.fxBus : this.gunBus }); }

  tick(t) { // calibration metronome
    const c = this.ctx, k = this.kit, p = k.gain(1); p.connect(this.fxBus);
    const o = c.createOscillator(), g = k.gain(); o.type = 'square'; o.frequency.value = 1500;
    env(g, t, 0.25, 0.001, 0.05); k.chain(o, g, p); o.start(t); o.stop(t + 0.08);
    k.kick(t, 0.6, p, true);
  }
}
