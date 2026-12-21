// Frame-time monitor: an optional on-screen graph (Settings > "Show frame-time graph") and a per-run hitch log that the
// results screen prints, so stutter seen on a phone can be reported with numbers.
// A "hitch" is a frame that took more than HITCH_MS from one requestAnimationFrame to the next (a 60 Hz frame is 16.7 ms).
export const HITCH_MS = 25;
const N = 140; // frames kept for the graph (about two and a half seconds)

export class PerfMon {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext('2d');
    this.ft = new Float32Array(N); this.work = new Float32Array(N); this.i = 0;
    this.on = false; this.run = null; this.note = null; this.last = null;
    this.jit = 0; // smoothed difference between the raw audio clock and the visual clock (ms)
  }

  setOn(on) {
    this.on = !!on; this.cv.style.display = this.on ? '' : 'none';
    if (this.on) { const d = Math.min(2, devicePixelRatio || 1); this.cv.width = Math.round(210 * d); this.cv.height = Math.round(76 * d); this.dpr = d; }
  }

  // Something worth naming in the log happened this frame (Rampage, boss, finale): attached to a hitch that follows it.
  mark(what) { this.note = this.note ? this.note + ', ' + what : what; }

  startRun() { this.run = { frames: 0, late: 0, hitches: [], count: 0, worst: 0, sum: 0 }; this.note = null; }
  endRun() { const r = this.run; this.run = null; return r; }

  // ms: time since the previous frame. work: what the previous frame spent in game code { world, post, hud, step, total }.
  frame(ms, work, ctx) {
    this.ft[this.i] = ms; this.work[this.i] = work ? work.total : 0; this.i = (this.i + 1) % N;
    const r = this.run;
    if (r && ctx) {
      r.frames++; r.sum += ms; if (ms > 18) r.late++; if (ms > r.worst) r.worst = ms;
      if (ms > HITCH_MS) {
        r.count++;
        const js = work ? work.total : 0;
        // if the game's own code used most of the gap, say which part; otherwise the time went elsewhere
        const cause = js > ms * 0.6
          ? 'game code: ' + [['world', work.world], ['lighting', work.post], ['HUD', work.hud], ['logic', work.step]].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${k} ${v.toFixed(0)} ms` + (k === 'world' && work.wparts && v > 8 ? ' (' + Object.entries(work.wparts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, t]) => `${n} ${t.toFixed(0)}`).join(', ') + ')' : '')).join(', ')
          : `outside game code (${js.toFixed(0)} ms of it was ours): garbage collection, GPU or browser`;
        const h = { t: ctx.t, ms, sec: ctx.sec, cause, note: this.note || (ctx.rampage ? 'during Rampage' : ''), parts: ctx.parts };
        if (r.hitches.length < 60) r.hitches.push(h); // keep the 60 worst
        else { let m = 0; for (let j = 1; j < 60; j++) if (r.hitches[j].ms < r.hitches[m].ms) m = j; if (ms > r.hitches[m].ms) r.hitches[m] = h; }
      }
    }
    this.note = null;
  }

  // the overlay: one bar per frame, green on time, amber late, red hitch; lines at 16.7 and 33.3 ms
  draw(info) {
    if (!this.on) return;
    const c = this.c, d = this.dpr, w = this.cv.width, h = this.cv.height, gh = 38 * d;
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(0,0,0,0.62)'; c.fillRect(0, 0, w, h);
    const sx = w / N, ky = gh / 50; // 0-50 ms
    let worst = 0, sum = 0, late = 0;
    for (let j = 0; j < N; j++) {
      const k = (this.i + j) % N, v = this.ft[k]; if (!v) continue;
      worst = Math.max(worst, v); sum += v; if (v > 18) late++;
      c.fillStyle = v > HITCH_MS ? '#ff3b3b' : v > 18 ? '#ffb020' : '#3ddc84';
      const bh = Math.min(gh, v * ky); c.fillRect(j * sx, h - bh, Math.max(1, sx - 0.5), bh);
      const wv = Math.min(gh, this.work[k] * ky); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(j * sx, h - wv, Math.max(1, sx - 0.5), 1 * d);
    }
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(0, h - 16.7 * ky, w, 1); c.fillStyle = 'rgba(255,80,80,0.6)'; c.fillRect(0, h - 33.3 * ky, w, 1);
    const n = this.ft.reduce((a, v) => a + (v ? 1 : 0), 0) || 1, fps = sum ? 1000 / (sum / n) : 0;
    c.fillStyle = '#fff'; c.font = `600 ${10 * d}px ui-monospace, Menlo, monospace`; c.textBaseline = 'top';
    c.fillText(`${fps.toFixed(0)} fps  worst ${worst.toFixed(0)}ms  late ${late}`, 4 * d, 3 * d);
    c.fillStyle = '#ccc'; c.font = `${9 * d}px ui-monospace, Menlo, monospace`;
    c.fillText(`js ${info.js.toFixed(1)}  w ${info.world.toFixed(1)}  lit ${info.post.toFixed(1)}  hud ${info.hud.toFixed(1)}`, 4 * d, 15 * d);
    c.fillText(`${info.q} ${info.res} clk±${this.jit.toFixed(1)}`, 4 * d, 26 * d);
  }

  // results screen: one line summary plus the worst hitches
  static report(r, fmtTime) {
    if (!r || !r.frames) return '';
    const onTime = Math.round((1 - r.late / r.frames) * 1000) / 10, avg = r.sum / r.frames;
    const worst = [...r.hitches].sort((a, b) => b.ms - a.ms).slice(0, 6).sort((a, b) => a.t - b.t);
    const head = `Smoothness: ${onTime}% of ${r.frames} frames on time, average ${(1000 / avg).toFixed(0)} fps, ${r.count} hitch${r.count === 1 ? '' : 'es'} over ${HITCH_MS} ms` + (r.count ? `, worst ${r.worst.toFixed(0)} ms.` : '.');
    const lines = worst.map((x) => `${fmtTime(x.t)} ${x.sec || ''}: ${x.ms.toFixed(0)} ms, ${x.cause}${x.note ? ' [' + x.note + ']' : ''}`);
    return { head, lines };
  }
}
