// DEADBEAT — pitch-preserving time stretch (WSOLA) for Practice mode.
// Runs once per track and speed, before the run starts (results are cached), so it costs nothing per frame.
// The song and its Rampage layer are cut at the same places, so they stay sample-aligned when mixed.

const N = 1536;           // window (~35 ms at 44.1 kHz): short enough to keep drum transients tight
const HS = N / 2;         // synthesis hop (50% overlap; periodic Hann sums to 1)
const DEC = 4;            // similarity search runs on a 4x-decimated mono guide
const DELTA = 384;        // search +-DELTA samples around the nominal read position

function hann(n) { const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n); return w; }
const WIN = hann(N);

// mono, box-filtered and decimated: the guide signal used to pick where to cut
function guide(buf, start) {
  const a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : a;
  const n = Math.floor((a.length - start) / DEC), g = new Float32Array(n);
  for (let i = 0, j = start; i < n; i++, j += DEC) { let s = 0; for (let k = 0; k < DEC; k++) s += a[j + k] + b[j + k]; g[i] = s; }
  return g;
}

// bufs: AudioBuffers of equal rate (the first one guides the cuts). start: seconds to trim from the front.
// Returns new AudioBuffers lasting (length - start) / speed. onProgress(0..1); yields to keep the page alive.
export async function stretchBuffers(ctx, bufs, speed, start = 0, onProgress = () => {}, end = Infinity) {
  const sr = bufs[0].sampleRate, s0 = Math.round(start * sr);
  const inLen = Math.min(Math.round(end*sr), ...bufs.map((b) => b.length)) - s0;
  const outLen = Math.floor(inLen / speed);
  const outs = bufs.map((b) => ctx.createBuffer(b.numberOfChannels, outLen, sr));
  const src = bufs.map((b) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)));
  const dst = outs.map((b) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)));
  const g = guide(bufs[0], s0), gN = HS / DEC;
  const frames = Math.ceil(outLen / HS) + 1;
  let prev = 0, t0 = performance.now();
  for (let k = 0; k < frames; k++) {
    const nominal = Math.round(k * HS * speed);
    let pos = nominal;
    if (k > 0) { // find the cut most like the natural continuation of the previous frame
      const tgt = Math.round((prev + HS) / DEC);
      const lo = Math.max(0, Math.round((nominal - DELTA) / DEC)), hi = Math.min(g.length - gN - 1, Math.round((nominal + DELTA) / DEC));
      if (tgt + gN < g.length && hi > lo) {
        const sim = (c) => { let s = 0, e = 1e-9; for (let i = 0; i < gN; i++) { const x = g[c + i]; s += x * g[tgt + i]; e += x * x; } return s / Math.sqrt(e); };
        let best = -Infinity, bi = Math.round(nominal / DEC);
        for (let c = lo; c <= hi; c += 2) { const s = sim(c); if (s > best) { best = s; bi = c; } } // coarse, then refine
        for (const c of [bi - 1, bi + 1]) if (c >= lo && c <= hi) { const s = sim(c); if (s > best) { best = s; bi = c; } }
        pos = Math.max(nominal - DELTA, Math.min(nominal + DELTA, bi * DEC));
      }
    }
    prev = pos;
    const o = k * HS;
    for (let bI = 0; bI < bufs.length; bI++) for (let c = 0; c < dst[bI].length; c++) {
      const out = dst[bI][c], inp = src[bI][c];
      const n = Math.min(N, outLen - o, inp.length - s0 - pos);
      for (let i = 0; i < n; i++) out[o + i] += WIN[i] * inp[s0 + pos + i];
    }
    if (performance.now() - t0 > 10) { onProgress(k / frames); await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
  }
  // frame 0 has no left neighbour: undo its fade-in so the first hit isn't softened
  for (const chs of dst) for (const out of chs) for (let i = 1; i < HS; i++) out[i] /= Math.max(0.1, WIN[i]);
  onProgress(1);
  return outs;
}
