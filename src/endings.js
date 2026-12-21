import {lightEnding} from './embers.js';
import {art} from './requiem.js?v=109';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

// The eclipse panels share a timeline with the existing audio cues and result handoff.
class Ending {
  constructor(kind, opts) {
    this.kind=kind; this.opts=opts; this.eng=opts.eng||null;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const root = this.root = document.createElement('div'); root.className = 'ending ' + kind;
    root.setAttribute('role', 'button'); root.setAttribute('aria-label', kind === 'death' ? 'You died. Tap to skip' : 'Mission cleared. Tap to skip');
    root.innerHTML = '<canvas></canvas><strong class="verdict"></strong><p class="endSub"></p><p class="endSkip">Tap to skip</p>';
    (opts.host || document.body).appendChild(root);
    this.verdict=root.querySelector('.verdict');
    this.verdict.textContent=opts.word || (kind==='death'?'GAME OVER':'HELL YEAH!');
    this.cv = root.querySelector('canvas'); this.g = this.cv.getContext('2d');
    this.subEl = root.querySelector('.endSub'); this.skipEl = root.querySelector('.endSkip');
    this.t0 = null; this.t = 0; this.revealed = false; this.done = false; this.opaque = false; this.fade = 0.6; this.minSkip = 0.9;
    // a tap (or key) skips straight to the results, but not in the first moments, when the player is still mashing
    root.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.skip(); });
    this.onKey = (e) => { if (this.done) return; e.stopPropagation(); if (!e.repeat) this.skip(); }; addEventListener('keydown', this.onKey, true);
    this.onResize = () => this.layout(); addEventListener('resize', this.onResize);
  }
  // integer pixel scale so `need` (low-res px) fits in the given share of the screen

  layout(){
    const r=Math.min(1.5,1460/Math.max(innerWidth,innerHeight));
    const W=this.cv.width=Math.round(innerWidth*r),H=this.cv.height=Math.round(innerHeight*r);
    const grad=this.g.createLinearGradient(0,0,0,H);
    grad.addColorStop(0,'#06050866');grad.addColorStop(.25,'#05040500');
    grad.addColorStop(.5,'#05040512');grad.addColorStop(.76,'#050405ec');grad.addColorStop(1,'#050405');
    this.veil=grad;
  }
  draw(t){
    const win=this.kind==='victory',g=this.g,W=this.cv.width,H=this.cv.height;
    const opacity=win?clamp(t/this.hitT,0,1):clamp(t/this.T.black,0,1);
    this.opaque=opacity===1&&!this.revealed;
    this.cv.style.opacity=opacity;
    g.fillStyle='#07060a';g.fillRect(0,0,W,H);
    const zoom=this.reduced?1:1+.078*ease(t/this.revealAt);
    const h=Math.max(H*(W<H?.84:1),W/3)*zoom,w=h*3;
    if(art.finale)g.drawImage(art.finale,0,win?1:514,1536,508,(W-w)*.5,Math.min(0,(H-h)/2),w,h);
    if(!this.reduced)lightEnding(g,win,t,w,h,W,H,this);
    g.fillStyle=this.veil;g.fillRect(0,0,W,H);
    if(!this.reduced){
      g.fillStyle=win?'#ffcd77':'#e84937';
      for(let i=0;i<56;i++){
        const phase=(i*.618+t*(.16+.081*Math.sin(i)))%1;
        const x=W*(.5+.48*Math.sin(i*64)+.018*Math.cos(t*3+i));
        g.globalAlpha=.93*Math.sin(Math.PI*phase);
        g.fillRect(x,H*(win?1-phase:phase),H*.0026,H*(win?.005:.012));
      }
      g.globalAlpha=1;
    }
    // A last pulse on defeat. On victory the sweep keeps returning with the drums.
    const phase=win?Math.max(0,t-this.hitT)/this.period:(t-this.T.in)/this.T.cross;
    const reach=win?phase%1:clamp(phase,0,1);
    const y=H*.818,dy=Math.min(H*.034,W*.032);
    g.beginPath();g.moveTo(0,y);
    for(const x of win?this.beatXs:[this.beatX]){
      if(reach<x)break;
      g.lineTo(x*W-dy*1.4,y);g.lineTo(x*W-dy*.65,y+dy*.46);
      g.lineTo(x*W,y-dy);g.lineTo(x*W+dy*.5,y+dy*.65);g.lineTo(x*W+dy*1.25,y);
    }
    g.lineTo(reach*W,y);g.lineJoin='round';
    g.lineWidth=H*.009;g.strokeStyle=win?'#ef982339':'#f800144d';g.stroke();
    g.lineWidth=Math.max(1.5,H*.0027);g.strokeStyle=win?'#ffbd53':'#ff3542';g.stroke();
    const v=ease((t-(win?this.hitT:this.wordT))/(win?.29:.55));
    this.verdict.style.opacity=v;this.subEl.style.opacity=v*v;
    if(!this.reduced)this.verdict.style.transform='skewX(-7deg) scale('+(1+(1-v)*(win?.53:-.11))+')';
  }
  frame(now) {
    if (this.done) return;
    if (this.t0 == null) this.t0 = now;
    const t = this.t = (now - this.t0) / 1000;
    if (!this.revealed && t >= this.revealAt) this.reveal();
    this.draw(t);
    if (this.skipEl && !this.skipShown && t > this.minSkip && !this.revealed) { this.skipShown = true; this.skipEl.classList.add('on'); }
    if (this.revealed) {
      const k = clamp((t - this.revealT) / this.fade, 0, 1); this.opaque = false;
      this.root.style.opacity = (1 - ease(k)).toFixed(3);
      if (k >= 1) this.dispose();
    }
  }
  reveal() { // the results go up behind the overlay, which then fades away
    if (this.revealed) return; this.revealed = true; this.revealT = this.t; this.opaque = false;
    this.root.style.pointerEvents = 'none'; if (this.skipEl) this.skipEl.classList.remove('on');
    try { this.opts.onReveal && this.opts.onReveal(); } catch (e) { console.error(e); }
  }
  skip() {
    if (this.revealed || this.done || this.t < this.minSkip) return;
    this.fade = 0.35; this.cut(); this.reveal();
  }
  cut() {}
  dispose() {
    if (this.done) return; this.done = true; this.opaque = false;
    removeEventListener('keydown', this.onKey, true); removeEventListener('resize', this.onResize);
    this.root.remove(); this.opts.onDone && this.opts.onDone();
  }
  // a bus on the effects volume that skips the low-health muffle (the heartbeat's own path)
  bus(level = 1) {
    const e = this.eng; if (!e || !e.ctx) return null;
    const g = e.ctx.createGain(); g.gain.value = level; g.connect(e.heartG || e.vol?.fx || e.out); return g;
  }
}

// ---------------------------------------------------------------- death
export class DeathScreen extends Ending {
  constructor(opts) {
    super('death', opts);
    const R = this.reduced;
    // timeline (s): black by T.black, heart + monitor from T.in, the line crosses the screen in T.cross
    this.T = R ? { black: 0.5, in: 0.5, cross: 1.2 } : { black: 0.95, in: 1.0, cross: 2.4 };
    this.beatX = 0.36;
    this.beatT = this.T.in + this.beatX * this.T.cross;    // the last beat
    this.toneT = this.beatT + 0.5;                         // the heart stops: flatline
    this.wordT = this.toneT + 0.5;                         // SILENCED
    this.revealAt = this.wordT + (R ? 1.2 : 1.6);
    this.layout();
    this.subEl.textContent=opts.sub||'';
    this.sfx();
  }
  sfx() {
    const e = this.eng; if (!e || !e.ctx) return;
    e.shot?.(e.B?.dirge,{gain:.67,dest:e.fxBus});
    // the heart: one last thump on the picture's beat, then the flatline (audio.js), held until the results are up
    try { e.flatline?.({ beatIn: this.beatT, gap: this.toneT - this.beatT, hold: this.revealAt - this.toneT + 0.4 }); } catch (err) {}
    const bus = this.busG = this.bus(1); if (!bus) return;
    const c = e.ctx, k = e.kit, T0 = c.currentTime + 0.02;
    try {
      // falling into the dark: a sub drop and a breath of dark noise
      const o = c.createOscillator(), og = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(90, T0); o.frequency.exponentialRampToValueAtTime(28, T0 + 1.4);
      og.gain.setValueAtTime(0.0001, T0); og.gain.exponentialRampToValueAtTime(0.5, T0 + 0.05); og.gain.exponentialRampToValueAtTime(0.0001, T0 + 1.5);
      o.connect(og); og.connect(bus); o.start(T0); o.stop(T0 + 1.6);
      if (k) {
        const n = k.noiseSrc(T0, 1.4), f = k.filt('lowpass', 900, 0.8), ng = k.gain(0);
        f.frequency.setValueAtTime(900, T0); f.frequency.exponentialRampToValueAtTime(120, T0 + 1.3);
        ng.gain.setValueAtTime(0.0001, T0); ng.gain.exponentialRampToValueAtTime(0.18, T0 + 0.2); ng.gain.exponentialRampToValueAtTime(0.0001, T0 + 1.4);
        k.chain(n, f, ng, bus);
      }
      // the monitor: a faint tick as the line starts, a beep on the last beat
      const beep = (t, f, v) => { const b = c.createOscillator(), bg = c.createGain(); b.type = 'sine'; b.frequency.value = f; bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(v, t + 0.004); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.13); b.connect(bg); bg.connect(bus); b.start(t); b.stop(t + 0.16); };
      beep(T0 + this.T.in, 660, 0.04); beep(T0 + this.beatT, 988, 0.1);
      // SILENCED: a low funeral bell, an octave under the boss bell
      const bell = e.pol?.bell;
      if (bell) { const s = c.createBufferSource(), sg = c.createGain(); s.buffer = bell; s.playbackRate.value = 0.5; sg.gain.value = 0.55; s.connect(sg); sg.connect(bus); s.start(T0 + this.wordT); }
      else for (const [m, v, d] of [[1, 0.25, 3], [2.76, 0.08, 1.4], [0.5, 0.15, 3.5]]) { const b = c.createOscillator(), bg = c.createGain(); b.frequency.value = 73.4 * m; bg.gain.setValueAtTime(0.0001, T0 + this.wordT); bg.gain.exponentialRampToValueAtTime(v, T0 + this.wordT + 0.006); bg.gain.exponentialRampToValueAtTime(0.0001, T0 + this.wordT + d); b.connect(bg); bg.connect(bus); b.start(T0 + this.wordT); b.stop(T0 + this.wordT + d + 0.1); }
    } catch (err) { /* sound is a nicety here */ }
  }
  cut() {
    try { this.eng?.flatlineCut?.(0.35); } catch (e) {}
    const b = this.busG; if (b) { const t = b.context.currentTime; b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(0, t + 0.3); }
  }
}
export class VictoryScreen extends Ending {
  constructor(opts) {
    super('victory', opts);
    const R = this.reduced;
    this.hitT = R ? 0.1 : 0.32;                          // the blast (after the two-gun salute)
    this.period = 1.2;                                   // the monitor head crosses the screen once per period
    this.revealAt = R ? 2.4 : 3.4; this.fade = 0.55; this.minSkip = 0.8;
    this.beatXs=[1/6,1/2,5/6];
    this.layout();
    this.subEl.textContent=opts.sub||'';
    this.beats = []; for (let n = 0; n < 6; n++) for (const xk of this.beatXs) { const bt = this.hitT + xk * this.period + n * this.period; if (bt < this.revealAt - 0.1) this.beats.push(bt); }
    this.beats.sort((a, b) => a - b);
    this.sfx();
  }
  sfx() {
    const e = this.eng; if (!e || !e.ctx) return;
    const bus = this.busG = this.bus(0.9); if (!bus) return;
    const c = e.ctx, k = e.kit, T0 = c.currentTime + 0.03, H = T0 + this.hitT, P = e.pol;
    const one = (buf, t, { gain = 1, rate = 1, pan = 0 } = {}) => {
      if (!buf) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain;
      let n = g; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); n = p; }
      s.connect(g); n.connect(bus); s.start(t);
    };
    try {
      one(e.B?.triumph,H,{gain:.69});
      // a two-gun salute: left revolver, right autopistol
      if (!this.reduced) { one(e.B?.widow, T0, { gain: 0.9, pan: -0.5 }); one(e.B?.hymnal, T0 + 0.14, { gain: 0.9, pan: 0.5 }); }
      // the blast: boom, kick, crash, a power chord, the choir shouting
      one(e.B?.explosion, H, { gain: 0.55, rate: 0.8 });
      if (k) { k.kick(H, 1, bus); k.crash(H, 1.1, bus); k.crash(H + 0.01, 0.6, bus); }
      powerChord(c, bus, H, rootOf(e));
      one(P?.stab, H, { gain: 0.7 });
      // letters landing in pairs: a metal clank each, a little higher every pair
      if (k && !this.reduced) for (let r = 0; r < Math.ceil(this.verdict.textContent.replace(/ /g,"").length / 2); r++) {
        const t = H + 0.1 + r * 0.05, n = k.noiseSrc(t, 0.12), ng = k.gain(0); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.16, t + 0.002); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        k.chain(n, k.filt('bandpass', 1500 + r * 420, 5), ng, bus);
      }
      // the choir swells under it and rings out over the results
      for (const [buf, v] of [[P?.choirLo, 0.32], [P?.choirHi, 0.22]]) {
        if (!buf) continue; const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = true;
        g.gain.setValueAtTime(0.0001, H); g.gain.exponentialRampToValueAtTime(v, H + 0.7); g.gain.setValueAtTime(v, T0 + this.revealAt - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, T0 + this.revealAt + 1.6);
        s.connect(g); g.connect(bus); s.start(H, Math.random() * 3); s.stop(T0 + this.revealAt + 1.7);
      }
      // the heart pounding with the picture, each beat with a monitor beep
      for (const b of this.beats) {
        e.heartbeat?.(T0 + b, 0.85, 0.16);
        const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = 1175;
        og.gain.setValueAtTime(0.0001, T0 + b); og.gain.exponentialRampToValueAtTime(0.05, T0 + b + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, T0 + b + 0.1);
        o.connect(og); og.connect(bus); o.start(T0 + b); o.stop(T0 + b + 0.12);
      }
      // the glint across the word, and a bell to ring it out
      for (const [f, d] of [[2637, 0], [3951, 0.05], [5274, 0.1]]) {
        const t = H + 0.95 + d, o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.06, t + 0.45);
        og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.03, t + 0.02); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.47); o.connect(og); og.connect(bus); o.start(t); o.stop(t + 0.5);
      }
      one(P?.bell, T0 + this.revealAt - 0.45, { gain: 0.55 });
    } catch (err) { /* sound is a nicety here */ }
  }
  cut() { const b = this.busG; if (b) { const t = b.context.currentTime; b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(0, t + 0.4); } }
}
// The song's root note, folded into the low octave (E2 if unknown).
function rootOf(e) { const k = Object.keys(e.polCache || {})[0]; const m = k != null && isFinite(+k) ? +k : 40; return 36 + (((m - 36) % 12) + 12) % 12; }
// A distorted power chord (root, fifth, octave; two detuned saws each), struck and left to ring.
function powerChord(c, bus, t, root) {
  const ws = c.createWaveShaper(), n = 1024, cu = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; cu[i] = Math.tanh(3.2 * x) / Math.tanh(3.2); }
  ws.curve = cu;
  const pre = c.createGain(), lp = c.createBiquadFilter(), g = c.createGain();
  pre.gain.value = 0.5; lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(900, t + 2.2);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.006); g.gain.setTargetAtTime(0.09, t + 0.05, 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
  pre.connect(ws); ws.connect(lp); lp.connect(g); g.connect(bus);
  for (const m of [root, root + 7, root + 12]) for (const det of [-7, 7]) {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12); o.detune.value = det;
    o.connect(pre); o.start(t); o.stop(t + 2.7);
  }
}
