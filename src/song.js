// DEADBEAT — tracks, missions and chart generation.
// Every mission plays one recorded track (assets/music). Its tempo map, sections and a transcription of its drums and
// riffs live in tracks.js (generated from the recordings by tools/soundtrack). Charts for all four difficulties are
// generated from that transcription (kicks, snares, crashes and riff attacks), so they land on the music itself.
// Chart positions are 16th steps on the track's beat map: stepTime(i) gives a step's time in the recording, so tempo
// drift in a performance never pulls the chart off the music. Tracks under 110 BPM are charted on a doubled grid
// (a chart beat is an eighth note of the recording) so every mission reads at a similar pace.
import { bossFor } from './bosses.js?v=53';
import { TRACKS } from './tracks.js?v=3';

// Mission id (saves, stages and bosses key on it), mission name, and the track it plays. Ordered by how demanding the
// charts are (note density and tempo), with the steadiest, cleanest-grooving track first.
const MISSIONS = [
  ['rip-and-rattle', 'The Nave of Ash', 'clipped-riff'],
  ['iron-communion', 'The Bell Tower', 'obsidian-coffin'],
  ['marrow-engine', 'The Ossuary', 'infernal-chug'],
  ['hymn-for-a-furnace', 'The Organ Pit', 'rusted-chainsaw'],
  ['gallows-gallop', 'The Hangman\'s Yard', 'riff-cutoff'],
  ['sepulchre-stomp', 'The Flooded Crypt', 'quantized-havoc'],
  ['thousand-mouth-choir', 'The Throat of Heaven', 'tommys-gallop'],
  ['leech-litany', 'The Plague Ward', 'rapid-riff-drive'],
  ['ink-and-cinder', 'The Burning Scriptorium', 'descending-lead-motif'],
  ['black-frost-procession', 'The Frozen Cloister', 'quantized-rupture'],
  ['pickaxe-requiem', 'The Saints\' Mine', 'relentless-gallop'],
  ['cleaver-canticle', 'The Abattoir', 'rapid-unison-stop'],
  ['bog-lantern', 'The Witch Marsh', 'hard-stop-riff'],
  ['seven-cracked-mirrors', 'The Mirror Gallery', 'godlike-riff'],
  ['rosary-of-thorns', 'The Thorn Garden', 'nail-down-the-riff'],
  ['abyss-sermon', 'The Bone Bridge', 'final-hit'],
  ['salt-and-sulphur', 'The Salt Flats', 'predators-den'],
  ['wax-prophet', 'The Hive of Wax', 'full-band-riff'],
  ['confession-engine', 'The Inquisitor\'s Hall', 'galloping-graves'],
  ['last-rites-overdrive', 'The Gate of Hell', 'foundry-riff'],
];
function fromTrack(id, mission, key) {
  const T = TRACKS[key];
  // bpm: the chart's pace (doubled under 110 BPM); tempo: the recording's own tempo, as shown in the menus
  return { id, title: T.title, mission, bpm: Math.round(T.bpm), tempo: Math.round(T.doubled ? T.bpm / 2 : T.bpm), root: T.root, stepsPerBar: 16, file: key, dur: T.dur,
    beats: T.beats, sections: T.sections, phase2: T.phase2, last: T.last, drums: T.drums, guitar: T.guitar, lead: [] };
}
export const SONGS = MISSIONS.map(([id, mission, key]) => fromTrack(id, mission, key));
// The tutorial and the dodge drills play the menu theme, charted on its own beat map.
export const TUTORIAL = fromTrack('training', MISSIONS[0][1], 'iron-resolve'); // on the first mission's stage, as before
// The menu theme: its intro plays once, then its last section loops (whole bars, from its opening hit to the final hit).
export const MENU_THEME = { file: 'iron-resolve', loop: TRACKS['iron-resolve'].loop, beats: TRACKS['iron-resolve'].menuBeats };

export let SONG = SONGS[0];
export function setSong(id) { SONG = SONGS.find((s) => s.id === id) || (id === TUTORIAL.id ? TUTORIAL : SONGS[0]); return SONG; }
export const songById = (id) => SONGS.find((s) => s.id === id) || (id === TUTORIAL.id ? TUTORIAL : null);
export const DIFF_ORDER = ['rookie', 'headbanger', 'moshpit', 'brutal'];

// ---------------------------------------------------------------- the beat map
// song.beats: the time of every chart beat in the recording (beat 0 = the downbeat of bar 0). Steps are 16ths:
// 4 per beat, 16 per bar. Between beats the time is linear; past either end the nearest beat's spacing carries on.
export function stepTime(i, song = SONG) {
  const b = song.beats, n = b.length - 1, x = i / 4;
  if (x <= 0) return b[0] + x * (b[1] - b[0]);
  if (x >= n) return b[n] + (x - n) * (b[n] - b[n - 1]);
  const k = Math.floor(x); return b[k] + (x - k) * (b[k + 1] - b[k]);
}
// The (fractional) step at time t: the inverse of stepTime.
export function stepAt(t, song = SONG) {
  const b = song.beats, n = b.length - 1;
  if (t <= b[0]) return (t - b[0]) / (b[1] - b[0]) * 4;
  if (t >= b[n]) return (n + (t - b[n]) / (b[n] - b[n - 1])) * 4;
  let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m] <= t) lo = m; else hi = m; }
  return (lo + (t - b[lo]) / (b[lo + 1] - b[lo])) * 4;
}
export const barTime = (bar, song = SONG) => stepTime(bar * 16, song);
export const barAt = (t, song = SONG) => Math.floor(stepAt(t, song) / 16);
// Average step and bar lengths (for effects that only need the pace: the gun echo, pulses, the BPM shown).
export function stepDur(song = SONG) { const b = song.beats; return (b[b.length - 1] - b[0]) / (b.length - 1) / 4; }
export function barDur(song = SONG) { return stepDur(song) * song.stepsPerBar; }
export function totalBars(song = SONG) { return song.sections.reduce((a, s) => a + s.bars, 0); }
export function songLength(song = SONG) { return Math.min(barTime(totalBars(song), song), song.dur) + 2.5; }
export function sectionStart(key, song = SONG) { let b = 0; for (const s of song.sections) { if (s.key === key) return b; b += s.bars; } return b; }
// The boss fight is the whole finale: phase I for its first half, phase II from bossPhaseBar().
export function bossBar(song = SONG) { return sectionStart('finale', song); }
export function bossPhaseBar(song = SONG) { if (song.phase2 != null) return song.phase2; const f = song.sections.find((s) => s.key === 'finale'); return bossBar(song) + Math.ceil((f ? f.bars : 8) / 2); }

export function sectionAtBar(bar, song = SONG) {
  let b = 0;
  for (const s of song.sections) { if (bar < b + s.bars) return { ...s, start: b }; b += s.bars; }
  const last = song.sections[song.sections.length - 1];
  return { ...last, start: b - last.bars };
}
export function sectionAtTime(t, song = SONG) { return sectionAtBar(barAt(t, song), song); }

// Per-section pattern lists cycle to fill the section.
// (A recorded track lists one entry per bar already.)
export function expandBars(perSection, song = SONG) {
  if (Array.isArray(perSection)) return perSection;
  const out = [];
  for (const s of song.sections) {
    const list = perSection[s.key] || [null];
    for (let i = 0; i < s.bars; i++) out.push(list[i % list.length]);
  }
  return out;
}

export function buildSongEvents(song = SONG) {
  const T = (i) => stepTime(i, song);
  const ev = [];
  expandBars(song.drums, song).forEach((bar, bi) => {
    if (!bar) return;
    for (const lane of Object.keys(bar)) { const p = bar[lane]; for (let i = 0; i < p.length; i++) if (p[i] === 'x') ev.push({ t: T(bi * 16 + i), type: lane, bar: bi, step: i }); }
  });
  const gtr = [];
  expandBars(song.guitar, song).forEach((p, bi) => {
    if (!p) return;
    for (let i = 0; i < p.length; i++) {
      const c = p[i]; if (c === '-' || c === '.') continue;
      let len = 1; while (i + len < p.length && p[i + len] === '-') len++;
      const at = bi * 16 + i;
      gtr.push({ t: T(at), dur: T(at + len) - T(at), len, semi: parseInt(c, 16), muted: len <= 1, bar: bi, step: i });
    }
  });
  const soloStart = sectionStart('solo', song);
  const lead = song.lead.map(([st, len, midi]) => ({ t: T(soloStart * 16 + st), dur: T(soloStart * 16 + st + len) - T(soloStart * 16 + st), midi }));
  ev.sort((a, b) => a.t - b.t);
  return { drums: ev, guitar: gtr, lead };
}

// ---------------------------------------------------------------- chart generation
// Which 16th steps each difficulty may use, per section (a smooth curve: Easy half-bars, Medium adds the
// backbeat, Hard quarters plus eighths in the loud sections, Expert eighths plus 16ths in the loud sections). Kick = left gun, snare = right gun, crash = both; riff-only
// attacks alternate hands. Same-hand notes are kept further apart than the difficulty's widest window.
const LEAD = { rookie: 1.9, headbanger: 1.75, moshpit: 1.6, brutal: 1.45 }; // indicator travel time (mirrors rules.js)
const MIN_GAP = { rookie: 0.197, headbanger: 0.177, moshpit: 0.157, brutal: 0.137 };
const HOT = new Set(['chorus', 'finale', 'solo']);
const SLOW = new Set(['bridge']); // half-time: the chart follows the toms and the ringing chords
// slow: a track charted under 160 BPM, whose beats are far enough apart to take a little more (a drum hit on the
// off quarter in the loud sections on Easy, eighths on drum hits in the verses on Hard, 16ths on drum hits on Expert).
function allowed(diff, step, sec, c = {}, slow = false) {
  const drum = c.s || c.k || c.c || c.n || c.f;
  if (diff === 'rookie') return step % 8 === 0 || (step === 12 && HOT.has(sec)) || (slow && step === 4 && HOT.has(sec) && (c.s || c.k || c.c));
  // Medium: half-bars plus off quarters that land on a drum hit (all quarters in the hot sections)
  if (diff === 'headbanger') return step % 8 === 0 || (step % 8 === 4 && (HOT.has(sec) || c.s || c.c || c.n || c.k || c.f));
  // Hard: quarters everywhere, plus eighths on drum hits in the chorus and finale
  if (diff === 'moshpit') return step % 4 === 0 || (step % 2 === 0 && (sec === 'chorus' || sec === 'finale' || sec === 'breakdown' || (slow && sec !== 'intro')) && drum) || (step % 2 === 0 && SLOW.has(sec) && (c.f || c.s));
  // Expert: every attack in the chorus, finale and breakdown; elsewhere eighths that land on a drum hit
  if (sec === 'chorus' || sec === 'finale' || sec === 'breakdown') return true;
  return step % 4 === 0 || (step % 2 === 0 && drum) || (slow && sec !== 'intro' && (c.s || c.k)) || (SLOW.has(sec) && c.f);
}
const RAMPAGE_S = 9.6; // RULES.rampageDuration (rules.js)
export function phrasesFor(song = SONG) {
  const st = (k) => sectionStart(k, song);
  if (song.beats) { // a recorded track: Rage phrases come in pairs (two fill the meter), each pair spaced so the Rampage
    // it earns is over before the next pair begins: three pairs before the boss when the track has room, so a flawless
    // run can unleash three Rampages. Then the finale's phrase. Phrases sit on bars busy enough to chart on every level.
    const f = st('finale'), T = (b) => barTime(b, song), out = [];
    const busy = (b) => { let n = 0; for (const k of [b, b + 1]) { const d = song.drums[k] || {}, g = song.guitar[k] || '';
      for (const i of [0, 4, 8, 12]) if ((d.k && d.k[i] === 'x') || (d.s && d.s[i] === 'x') || (d.c && d.c[i] === 'x') || (g[i] && g[i] !== '.' && g[i] !== '-')) n++; } return n >= 4; };
    const find = (from, t0) => { for (let b = from; b + 1 < f; b++) if (T(b) >= t0 && busy(b)) return b; return null; };
    let t = T(st('intro') + 1);
    for (let pair = 0; pair < 3; pair++) {
      const A = find(st('intro') + 1, t); if (A == null) break;
      const B = find(A + 2, T(A) + 4); if (B == null) break;
      out.push([A, A + 1], [B, B + 1]);
      t = T(B + 2) + RAMPAGE_S + 0.6; // the pair's Rampage starts as B completes
    }
    out.push([f + 1, f + 3]);
    return out;
  }
  return [[st('intro') + 2, st('intro') + 3], [st('verse') + 4, st('verse') + 5], [st('chorus') + 2, st('chorus') + 3], [st('solo') + 2, st('solo') + 3], [st('finale') + 1, st('finale') + 3]];
}
const cache = new Map();
export function chartPattern(diff, song = SONG) {
  const key = song.id + diff; if (cache.has(key)) return cache.get(key);
  const T = (i) => stepTime(i, song), nb = totalBars(song), gap = MIN_GAP[diff];
  const grid = Array.from({ length: nb * 16 }, () => ({}));
  const ev = buildSongEvents(song);
  for (const e of ev.drums) grid[e.bar * 16 + e.step][e.type] = true;
  for (const g of ev.guitar) grid[g.bar * 16 + g.step].g = true;
  const out = Array.from({ length: nb }, () => '.'.repeat(16).split(''));
  const last = { L: -9, R: -9 }; let alt = 0;
  const outroStart = sectionStart('outro', song);
  for (let i = 16; i < nb * 16; i++) {
    const bar = Math.floor(i / 16), step = i % 16, sec = sectionAtBar(bar, song).key, c = grid[i];
    if (song.last != null ? i > song.last : bar > outroStart || (bar === outroStart && step > 0)) continue; // up to the final hit
    if (!allowed(diff, step, sec, c, song.bpm < 160) && i !== song.last) continue; // the final hit is always charted
    const crash = c.c || c.n, any = c.k || c.s || c.g || c.f || crash;
    if (!any) continue;
    if (diff === 'brutal' && !(c.g || c.s || c.f || crash || (c.k && (step % 2 === 0 || ((sec === 'finale' || sec === 'chorus') && bar % 2 === 1))))) continue; // double-bass bursts on alternate bars
    const t = T(i), free = (s) => t - last[s] > gap;
    if (t < LEAD[diff] + 0.01) continue;
    let want = crash && (diff !== 'rookie' || step === 0) ? 'B' : c.s ? 'R' : c.k && !c.g && !SLOW.has(sec) ? 'L' : (alt++ % 2 ? 'R' : 'L'); // half-time kicks alternate, like the feet
    if (want === 'B' && !(free('L') && free('R'))) want = free('L') ? 'L' : 'R';
    if (want !== 'B' && !free(want)) { const o = want === 'L' ? 'R' : 'L'; if (free(o)) want = o; else continue; }
    out[bar][step] = want;
    if (want === 'B') { last.L = last.R = t; } else last[want] = t;
  }
  const { holds, atk } = addSpecialNotes(diff, song, out, grid, ev);
  const res = { bars: out.map((a) => a.join('')), phrases: phrasesFor(song), holds, atk: atk.filter((i) => out[Math.floor(i / 16)][i % 16] !== '.') };
  cache.set(key, res); return res;
}

// ---------------------------------------------------------------- hold and boss notes
// Chart chars: 'l' / 'r' start a hold on that gun (its length in 16ths is in `holds`, keyed by bar*16+step: the tail
// lands that many steps later). Holds ride sustained riffs (a half bar where the guitar lets its chords ring), kept
// clear of other notes so each reads, and can be played, on its own. The boss's attacks are charted over the finale;
// the first note of each attack is listed in `atk` (the boss rears up a beat before it).
export const HOLD_STEPS = 6;
const HOLD_EVERY = { rookie: 32, headbanger: 24, moshpit: 16, brutal: 16 };   // min 16ths between hold starts
function addSpecialNotes(diff, song, out, grid, ev) {
  const nb = out.length, holds = {}, atk = [];
  const cell = (i) => out[Math.floor(i / 16)]?.[i % 16];
  const set = (i, ch) => { if (i >= 0 && i < nb * 16) out[Math.floor(i / 16)][i % 16] = ch; };
  const fin = sectionStart('finale', song), phase2 = bossPhaseBar(song), outro = sectionStart('outro', song);
  const clearAround = (i, r) => { for (let j = i - r; j <= i + r; j++) if (j !== i && cell(j) && cell(j) !== '.') dropAt(j); };
  const dropAt = (j) => { const ch = cell(j); if (ch === 'l' || ch === 'r') delete holds[j]; set(j, '.'); };
  // a hold on `side` from i: the same gun stays clear until 2 steps after the tail, and nothing else may be held then
  const holdFits = (i, len) => { for (const k of Object.keys(holds)) { const a = +k, b = a + holds[k] + 2; if (i <= b && a <= i + len + 2) return false; } return true; };
  const placeHold = (i, side, len = HOLD_STEPS) => {
    if (!holdFits(i, len)) return false;
    for (let j = i + 1; j <= i + len + 1; j++) {
      const ch = cell(j);
      if (ch === side) set(j, '.');
      else if (ch === 'B') set(j, side === 'L' ? 'R' : 'L');
    }
    set(i, side.toLowerCase()); holds[i] = len; return true;
  };
  const inHold = (i) => Object.keys(holds).some((h) => i >= +h - 1 && i <= +h + holds[h] + 2);
  // a sweep: a quick run across both guns, starting on `first`; a slam: both guns on one hit, with room around it
  // attacks land on the music: a planned step with no drum hit or riff attack moves to the nearest one (or is dropped)
  const hit = (i) => { const c = grid[i]; return !!c && !!(c.k || c.s || c.c || c.n || c.g || c.f); };
  const snap = (i, r) => { if (hit(i)) return i; for (let d = 1; d <= r; d++) { if (hit(i - d)) return i - d; if (hit(i + d)) return i + d; } return null; };
  const placeSweep = (at, first, easy) => {
    const steps = []; for (const st of easy ? [4, 8] : [4, 6, 8, 10]) { const j = snap(at + st, 1); if (j != null && (!steps.length || j > steps[steps.length - 1] + 1)) steps.push(j); }
    if (steps.length < 2 || steps.some((j) => inHold(j))) return;
    for (let j = steps[0] - 1; j <= steps[steps.length - 1] + 1; j++) dropAt(j);
    steps.forEach((j, q) => set(j, q % 2 ? (first === 'L' ? 'R' : 'L') : first)); atk.push(steps[0]);
  };
  const placeSlam = (i0) => { const i = snap(i0, 2); if (i == null || inHold(i)) return; set(i, 'B'); clearAround(i, 2); atk.push(i); };
  // 1. holds over sustained riffs (outside the boss fight)
  const ring = new Map(); for (const g of ev.guitar) ring.set(g.bar * 16 + g.step, g.len);
  let lastHold = -999;
  for (let i = 16; i < fin * 16; i += 8) {
    const sec = sectionAtBar(Math.floor(i / 16), song).key; if (sec === 'count' || sec === 'intro' && diff === 'rookie') continue;
    if (i - lastHold < HOLD_EVERY[diff]) continue;
    const first = ring.get(i); if (!first || first < 4) continue;
    let sustained = true; for (let j = i + 1; j < i + 8; j++) { const l = ring.get(j); if (l != null && l < 3) sustained = false; }
    if (grid[i + 8] && ring.get(i + 8) != null && ring.get(i + 8) < 2) sustained = false;
    // in a slow section a chord ringing a whole bar is held for three beats, and a crash on it becomes the hold's head
    const slow = SLOW.has(sec) && first >= 16, len = slow ? 12 : HOLD_STEPS;
    let ch = cell(i); if (slow && ch === 'B') ch = (i / 16) % 2 ? 'R' : 'L';
    if (!sustained || (ch !== 'L' && ch !== 'R')) continue;
    if (placeHold(i, ch, len)) lastHold = i;
  }
  // 2. the boss fight: each phase charts its attack pattern over the finale
  const boss = bossFor(song), easy = diff === 'rookie', hard = diff === 'moshpit' || diff === 'brutal';
  for (let bar = fin; bar < outro; bar++) {
    const ph = bar >= phase2 ? 1 : 0, k = bar - (ph ? phase2 : fin), at = bar * 16, every = ph || hard ? 1 : 2;
    const pat = boss.attacks[ph];
    if (pat === 'sweep' && k % every === (every - 1)) placeSweep(at, bar % 2 ? 'R' : 'L', easy);
    if (pat === 'slam' && k % every === (every - 1) && !(ph && k === 0)) placeSlam(at); // not on the enrage itself
    if (pat === 'volley' && (k % every === 0)) { const i = snap(at + (easy ? 0 : 8), 2), side = bar % 2 ? 'R' : 'L'; if (i != null) { if (cell(i) !== side) set(i, side); placeHold(i, side); } }
    if (pat === 'barrage' && k % 2 === (ph ? 0 : 1)) {
      for (let st = 0; st < 16; st += easy ? 8 : 4) { const i = at + st; if (grid[i] && (grid[i].k || grid[i].s || grid[i].c || grid[i].n || grid[i].g) && !Object.keys(holds).some((h) => i >= +h && i <= +h + holds[h] + 2)) { set(i, 'B'); clearAround(i, 1); } }
    }
    if (ph && hard && (pat === 'volley' || pat === 'barrage') && k === 3) placeSlam(at + 12); // enraged: a parting slam
  }
  // 3. keep every gun's notes further apart than the widest window (the boss patterns can crowd fast tracks)
  const T = (i) => stepTime(i, song), gap = MIN_GAP[diff], last = { L: -9, R: -9 };
  for (let i = 0; i < nb * 16; i++) {
    const ch = cell(i); if (!ch || ch === '.') continue;
    const t = T(i), free = (sd2) => t - last[sd2] > gap;
    if (ch === 'l' || ch === 'r') { const side = ch.toUpperCase(); if (!free(side)) { dropAt(i); continue; } last[side] = T(i + holds[i]); continue; }
    if (ch === 'B') { if (free('L') && free('R')) { last.L = last.R = t; } else if (free('L')) { set(i, 'L'); last.L = t; } else if (free('R')) { set(i, 'R'); last.R = t; } else dropAt(i); continue; }
    if (free(ch)) last[ch] = t; else dropAt(i);
  }
  return { holds, atk };
}

export function buildChart(diffKey, song = SONG) {
  const { bars, phrases, holds = {}, atk = [] } = chartPattern(diffKey, song);
  return notesFromBars(bars, phrases, holds, (i) => stepTime(i, song), bossBar(song), atk);
}
// Turns chart strings into notes (also used by the tutorial). Notes come out sorted by time.
// sd: a step's time, as a function of the step index (a track's beat map), or a fixed step length in seconds.
export function notesFromBars(bars, phrases, holds, sd, bossFrom = Infinity, atk = []) {
  const notes = []; let id = 0; const atkAt = new Set(atk);
  const T = typeof sd === 'function' ? sd : (i) => i * sd;
  bars.forEach((pat, bar) => {
    for (let i = 0; i < 16; i++) {
      const ch = pat[i]; if (ch === '.') continue;
      const at = bar * 16 + i, t = T(at);
      const phrase = phrases.findIndex(([a, b]) => bar >= a && bar <= b);
      const base = { t, bar, step: i, phrase, both: ch === 'B', judged: false, result: null, kind: 'tap', ...(atkAt.has(bar * 16 + i) && bar >= bossFrom ? { atk: true } : {}) };
      if (ch === 'l' || ch === 'r') {
        const side = ch.toUpperCase(), len = holds[bar * 16 + i] || 6, end = T(at + len), head = { ...base, id: id++, side, kind: 'hold', tick: (end - t) / len, len: end - t };
        const tail = { ...base, id: id++, side, kind: 'tail', t: end, bar: Math.floor((bar * 16 + i + len) / 16), step: (i + len) % 16, phrase: -1, head: head.id };
        head.tail = tail.id; head.end = tail.t; notes.push(head, tail); continue;
      }
      if (ch === 'L' || ch === 'B') notes.push({ ...base, id: id++, side: 'L' });
      if (ch === 'R' || ch === 'B') notes.push({ ...base, id: id++, side: 'R' });
    }
  });
  notes.sort((a, b) => a.t - b.t || a.id - b.id);
  notes.forEach((n) => { if (n.both) n.pair = notes.find((m) => m !== n && m.both && m.t === n.t).id; });
  return notes;
}
