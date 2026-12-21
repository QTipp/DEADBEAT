import {createFinalBeat} from './final-beat.js?v=7';
import {logPractice,nextSpeed,sections,rehearsalNotes} from './rehearsal.js?v=5';
import {burnFrames} from './embers.js?v=111';
import {menuScene} from './nocturne.js?v=112';
import {campaignAccess,eraseProgress} from './access.js?v=109-final1';
import {paintMarker,NOTE_SCALE as BASE_NOTE_SCALE} from './raven.js?v=110';
import {paintRank,ranksReady,railInset} from './ranks.js?v=109';
import {preheat,stamp} from './ramp-sign.js';
import {drawWorld} from './impact.js';
import {art,preloadRealm} from './requiem.js?v=109';
// DEADBEAT — game loop, input, HUD, rhythm indicators, menus.
import { SONG, SONGS, TUTORIAL, setSong, DIFF_ORDER, buildSongEvents, sectionAtBar, sectionAtTime, barDur, stepDur, stepTime, stepAt, barTime, barAt, bossBar, bossPhaseBar, totalBars, sectionStart, notesFromBars } from './song.js?v=61';
import { bossFor } from './bosses.js?v=53';
import { DIFFS, RULES, Performance } from './rules.js?v=106-rage-tiers';
import { AudioEngine, loadAssets, loadTrack, practiceTrack } from './audio.js?v=123';
import { World, planEncounters } from './world.js?v=111';
import { Post } from './post.js?v=105';
import { Achievements } from './achievements.js?v=36';
import { PerfMon } from './perfmon.js?v=50';
import { playableChart, dodgeNote } from './dodge.js?v=107';
import { primeDodge, drawThreat, evade, advanceDodge } from './sidestep.js?v=104';
import { Daily, MODS, applyMods, hiddenAlpha, dateKey } from './daily.js?v=103';
import { fireFrames } from './effects.js?v=102';
import { buildLogo, Title, Sting } from './title.js?v=113';
import { DeathScreen, VictoryScreen } from './endings.js?v=109';
import { hudArt } from './hudart.js?v=106';
import { CRUSADE, CrusadeBoard, legRate, legLead, nextSong, legMetres, carryPerf, rng as seeded } from './crusade.js?v=56';

const $ = (id) => document.getElementById(id);
const NOTE_SCALE=BASE_NOTE_SCALE*1.10*1.10*.90; // 90% of the previous shared scale
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const NF = new Intl.NumberFormat(); // one formatter for the HUD numbers (toLocaleString builds a new one on every call)

// ---------------------------------------------------------------- settings (remembered per device)
const store = {
  get(k, d) { try { const v = localStorage.getItem('deadbeat.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('deadbeat.' + k, JSON.stringify(v)); } catch (e) {} },
};
const options={heart:80,noteSize:100,opacity:100,brightness:100,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches};
const VOL_DEFAULTS={ music: 80, weapons: 90, fx: 80 }, OPTION_DEFAULTS={...options}; // for Reset audio
const storedOptions=store.get('options',{});
for(const k in options)if(typeof storedOptions?.[k]===typeof options[k])options[k]=storedOptions[k];
const S = {
  diff: store.get('diff', 'rookie'),
  vol: store.get('vol', { ...VOL_DEFAULTS }),
  offset: store.get('offset', 0), // ms; positive = player's presses arrive late
  vlag: store.get('vlag', null),  // ms; from the visual calibration: how late eye-led taps land after an arrow is drawn in its socket
  best: store.get('best', {}),
  shake: store.get('shake', false),
  song: store.get('song', SONGS[0].id),
  // campaign progress: cleared missions and, per mission and difficulty, the best score and best grade
  prog: store.get('prog', { cleared: {}, best: {} }),
};
if (!S.prog || !S.prog.cleared) S.prog = { cleared: {}, best: {} };
const GRADES = ['S', 'A', 'B', 'C', 'D'];
const betterGrade = (a, b) => (!a ? b : !b ? a : GRADES.indexOf(a) <= GRADES.indexOf(b) ? a : b);
S.prog.best ||= {};
const access = campaignAccess(SONGS, S.prog, DIFF_ORDER);
const unlockedCount = (d=S.diff) => access.count(d);
const isUnlocked = (id,d=S.diff) => access.unlocked(id,d);
const openIds = (d=S.diff) => access.open(d);
function selectDifficulty(d) {
  S.diff = access.available(d) ? d : d==='brutal' ? 'moshpit' : 'rookie';
  if(!isUnlocked(S.song)) S.song=SONGS[0].id;
}
selectDifficulty(S.diff);
// Achievements and full-combo records (src/achievements.js). Checked only when a run or calibration ends, never per frame;
// unlocks are held and shown on the end-of-mission screen.
const ACH = new Achievements(store, SONGS.map((s) => s.id));
ACH.backfill(S.prog, { calibrated: S.vlag != null && !store.get('ach',null), tutorial: store.get('tutorialDone', false) });
const DAILY = new Daily(store);
// Endless Crusade (src/crusade.js): the local best-distance board, and the crusade in progress (it outlives each leg's G)
const BOARD = new CrusadeBoard(store);
let CR = null;

// ---------------------------------------------------------------- canvases
const worldCv = $('world'), goreCv = $('gore'), hudCv = $('hud');
const hud = hudCv.getContext('2d');
const world = new World(worldCv, goreCv);
let W = 0, H = 0, DPR = 1, U = 1;
let pauseBox = null, rampRect = null; // DOM button bounds, measured once per layout
// HD-2D: the pixel-art world is composited in WebGL with depth of field, bloom and light rays
const postCv = $('post'), fgCv = document.createElement('canvas');
const postEngine = Post.create(postCv);
let post = null;
if (postEngine) { world.setForeground(fgCv); postEngine.onLost = () => { setHD(false); $('hdOpt').disabled = true; }; }
// ---- frame-rate governor: a rhythm game must not stutter. During play, if frames run slow consistently,
// step quality down (0 full, 1 lighter bloom and no light rays, 2 no depth of field and fewer particles, 3 lighting off).
// The level is remembered per device; each launch starts one step higher than last time, so a one-off hitch doesn't stick.
const QNAMES = ['High', 'Medium', 'Low', 'Lowest (lighting off)'];
if (store.get('perfRev', 0) < 2) { store.set('quality', 0); store.set('perfRev', 2); } // the renderer got much cheaper: start this device from High again
const Q = { level: Math.max(0, store.get('quality', 0) - 1), acc: 0, n: 0, slow: 0, busy: 0, since: 0 };
function applyQuality() {
  if (postEngine) postEngine.q = Math.min(2, Q.level);
  world.q = Q.level;
  if (Q.level >= 3 && post) { $('hdOpt').checked=false; post = null; world.post = false; worldCv.style.visibility = ''; postCv.style.display = 'none'; }
  updateLightingNote();
  if (W) resize();
}
const frameBudget = 1000/60;
function governor(gap, cpu, now) {
  if (mode !== 'play' || document.hidden || Q.level>=3) {
    Q.acc = Q.n = Q.slow = Q.busy = 0; Q.since = now; return;
  }
  if (now-Q.since < 650 || gap<=0 || gap>150) return;
  // Budget presentation and CPU work separately. Ignore a single lost refresh,
  // but drop detail quickly if several beats in a row run short of headroom.
  Q.acc += Math.min(gap,frameBudget*2); Q.n++;
  if (gap>frameBudget*1.27) Q.slow++;
  if (cpu>14.5) Q.busy++;
  if (Q.acc<950) return;
  const avg=Q.acc/Q.n, late=Q.slow>=3 && Q.slow>Q.n*.04;
  const pressure=late || avg>frameBudget*1.045 || Q.busy>Q.n*.25;
  debug.quality = { level: Q.level, avgMs: Math.round(avg*10)/10 };
  Q.acc=Q.n=Q.slow=Q.busy=0;
  if (pressure && !debug.noGovernor) {
    Q.level++; store.set('quality',Q.level); applyQuality(); Q.since=now;
  }
}
function updateLightingNote(){
  const supported=!!postEngine?.ok;
  $('hdOpt').parentElement.hidden=!supported;
  $('hdNote').hidden=!supported;
  $('hdNote').textContent=post ? `Lighting on · ${QNAMES[Q.level]}. Detail adjusts to target 60 fps.` :
    Q.level>=3 ? 'Lighting paused for performance. Turn it back on to retry.' : 'Lighting off. Enable for bloom and depth effects in missions.';
}
function setHD(on) { // Audio & timing has the switch, so the look can be compared (or turned off if it stutters)
  if (on && Q.level >= 3) { Q.level = 2; store.set('quality', 2); applyQuality(); }
  on = !!(on && postEngine && postEngine.ok);
  post = on ? postEngine : null; world.post = on;
  worldCv.style.visibility = on ? 'hidden' : ''; postCv.style.display = on ? '' : 'none';
  if (on) worldCv.style.filter = 'none';
  $('hdOpt').checked = on; if(postEngine?.ok) store.set('hd2d', on); updateLightingNote();
  if (W) resize();
}
function resize() {
  DPR = Math.min(Q.level >= 2 ? 1.5 : 2, window.devicePixelRatio || 1);
  W = Math.round(innerWidth * DPR); H = Math.round(innerHeight * DPR);
  if (hudCv.width !== W) hudCv.width = W; // assigning a canvas size, even the same one, clears and reallocates it
  if (hudCv.height !== H) hudCv.height = H;
  pauseBox = rampRect = null;
  U = Math.min(W, H) / 100;
  const lowH = [360,320,288,240][Q.level], lowW = Math.round(lowH * innerWidth / innerHeight);
  world.resize(lowW, lowH);
  if (postEngine) { const k = Math.min(1, [1360, 1080, 864, 864][Q.level] / Math.max(W,H)); postEngine.resize(lowW, lowH, Math.round(W * k), Math.round(H * k)); }
}
addEventListener('resize', resize); resize();
setHD(!new URLSearchParams(location.search).has('flat') && store.get('hd2d', true));
if (!postEngine) { $('hdOpt').disabled = true; $('hdNote').textContent = 'The lighting effects need WebGL, which this browser has turned off.'; }
$('hdOpt').addEventListener('change', () => setHD($('hdOpt').checked));
applyQuality();
const mon = new PerfMon($('perfCv'));
mon.setOn(store.get('perfHud', false));
$('perfOpt').checked = mon.on;
$('perfOpt').addEventListener('change', () => { mon.setOn($('perfOpt').checked); store.set('perfHud', mon.on); });

// ---------------------------------------------------------------- state
const audio = { eng: null, B: null, T: null };
let songEvents = buildSongEvents();
let G = null;           // current run
let mode = 'splash';    // splash | menu | loading | intro | play | paused | results | calib
let introT = 0, introDur = 2.6;
let demo = false;
const debug = { autoplay: null, log: [], skipIntro: false, vo: [] };
window.DEADBEAT = { debug, get eng() { return audio.eng; }, get voState() { const e = audio.eng; return e ? { loaded: Object.keys(e.vo || {}), err: e.voErr } : null; }, get G() { return G; }, get mode() { return mode; }, world, get post() { return postEngine; }, mon, get title() { return title; }, get sting() { return sting; } };

// Tutorial: about a minute on the menu theme, charted on its beat map (a bar here is two beats of the theme, ~1.2 s;
// the theme's bar 0 starts just before the recording does). About 7 s of music play before the first note arrives, and
// every set of notes is followed by two empty bars, so the track is clear (notes take ~1.9 s to arrive) before the next
// lesson's first note appears. Left, then right, then alternating, then both guns, then earning Rage, activating Rampage, holds and dodges.
// Two four-shot phrases. Training phrases are worth more than a mission's and forgive loose timing (TUT_RAGE), so
// that even two all-Good clears fill the meter and the swipe lesson always follows.
const TUT_PHRASES = [[27, 28], [31, 32]];
const TUT_RAGE = { phraseBase: 67, phraseRage: { perfect: 1, great: 0.875, good: 0.75 } }; // Perfect 67 then 33; all Good 50 + 50
const TUT = [
  { from: 7, to: 9, pat: 'L.......L.......' },
  { from: 12, to: 14, pat: 'R.......R.......' },
  { from: 17, to: 19, pat: 'L...R...L...R...' },
  { from: 22, to: 24, pat: 'B.......B.......' },
  ...TUT_PHRASES.map(([from, to]) => ({ from, to, pat: 'L.......R.......' })),
  { from: 37, to: 39, pat: 'L...R...L...R...', rage: true },
  { from: 42, to: 44, pat: 'l.......r.......' },
];
const TUT_DODGE = 47; // left at 47-48, right at 51-52
const TUT_END = 55;   // the tutorial fades out at this bar
const DRILL_FREE = 15, DRILL_END = 20; // dodge drills: lessons at 7-8 and 11-12, then four dodges on their own, then out
// Bullet time starts when a lesson's note is this close (song seconds): most of the way in, so it reaches the
// crosshair a couple of seconds later at TUT_SLOW speed.
const TUT_SLOW_AT = 0.6, TUT_SLOW = 0.2;
// Each lesson freezes the action in bullet time on its first note and spells out exactly what to do.
// A lesson is passed by hitting its note; a miss replays the slow-motion on the next note of that lesson.
function dodgeLessons(from){
  return ['L','R'].map((dir,i)=>({
    from:from+i*4,to:from+i*4+1,kind:'dodge',dir,col:'#69ffc5',
    title:'DODGE '+(i?'RIGHT':'LEFT'),lines:['Swipe '+(i?'right':'left')+' on the beat  ·  '+(i?'E':'Q')+' or D-pad']
  }));
}
const DRILLS=dodgeLessons(7);
const LESSONS = [
  { from: 7, to: 9, kind: 'L', title: 'LEFT GUN', col: '#ffae1a', lines: ['Tap LEFT as it lands'] },
  { from: 12, to: 14, kind: 'R', title: 'RIGHT GUN', col: '#2ee6ff', lines: ['Tap RIGHT as it lands'] },
  { from: 17, to: 19, kind: 'LR', title: 'LEFT, RIGHT, LEFT, RIGHT', col: '#fff', lines: ['Amber left, cyan right'] },
  { from: 22, to: 24, kind: 'B', title: 'BOTH GUNS', col: '#ff3df2', lines: ['Tap both sides at once'] },
  { from: 27, to: 32, kind: 'charge', title: 'EARN RAGE', col: '#ffad42', lines: ['Hit all 4 flaming notes to earn Rage'] },
  { from: 34, to: 36, kind: 'rage', title: 'RAMPAGE READY', col: '#ff5931', lines: ['Swipe up or down to activate Rampage'] },
  { from: 42, to: 44, kind: 'H', title: 'HOLD: FULL AUTO', col: '#ffe08a', lines: ['Press and keep holding'] },
  ...dodgeLessons(TUT_DODGE),
];
const lessonMatch = (n, kind) => kind==='dodge'? n.kind==='dodge' : kind === 'H' ? n.kind === 'hold' : n.kind && n.kind !== 'tap' ? false
  : kind === 'L' ? n.side === 'L' && !n.both : kind === 'R' ? n.side === 'R' && !n.both : kind === 'B' ? n.both : !n.both;
// Retry only the four training taps in the broken phrase. They are separated
// from the other drills by two empty bars. Banked Rage and earlier hits persist.
function repeatRagePhrase(p, id) {
  const ph = p.phrases[id];
  const first = p.notes.findIndex(n => n.phrase === id);
  const start = barTime(TUT_PHRASES[id][0] - 2);
  for (const n of p.notes) if (n.phrase === id) {
    n.judged = false; n.result = null; n.dt = null;
  }
  Object.assign(ph, { judged: 0, q: 0, failed: false, done: false });
  p.cursor = first; p.lastT = start;
  G.chargeRetry = true; G.chargeStarted = false;
  G.coach = G.lesFb = G.phraseMsg = G.judgeFx = G.tip = null;
  G.fx.length = 0;
  // Replay the same musical pickup and the encounters attached to these taps.
  G.drumIdx = songEvents.drums.findIndex(e => e.t >= start);
  if (G.drumIdx < 0) G.drumIdx = songEvents.drums.length;
  G.planIdx = G.plan.findIndex(e => e.notes.includes(p.notes[first].id));
  if (G.planIdx < 0) G.planIdx = G.plan.length;
  world.enemies.length = 0;
  G.vis = null; G.st = start;
  audio.eng.play(audio.play || audio.T, start, 1, 0.16);
  return true;
}

function teachRage(p, st, now, i) {
  const id = TUT_PHRASES.findIndex((_, j) => !p.phrases[j].done || p.phrases[j].failed);
  if (id < 0) return;
  const ph = p.phrases[id];
  if (ph.done && ph.failed && st >= ph.last + 0.55) return repeatRagePhrase(p, id);
  if (ph.first - st > G.d.lead) return;
  if (G.chargeId !== id) { G.chargeId = id; G.chargeStarted = false; }
  if (G.chargeStarted || ph.judged || ph.first - st >= TUT_SLOW_AT) return;
  G.chargeStarted = true;
  G.les = { i, note: p.notes.find(n => n.phrase === id), t0: now };
  audio.eng.setRate(TUT_SLOW, 0.3);
}

function tutorialStep(p, st, now) {
  const bar = barAt(st), eng = audio.eng;
  if (G.les) { // in bullet time: wait for the lesson to be answered
    const L = G.lessons[G.les.i], n = G.les.note;
    let over = false, ok = false;
    if (L.kind === 'charge') {
      // Only slow the first shot on a fresh attempt. Give a retry more time.
      if (n.judged) {
        G.les = null;
        eng.setRate(G.chargeRetry && !p.phrases[n.phrase].failed ? 0.68 : 1, 0.35);
      }
      return;
    }
    if (L.kind === 'rage') { over = p.rampage; ok = over; if (!over && now - G.les.t0 > 16000) { activateRampage(); over = ok = true; } }
    else if (L.kind === 'H') { // a hold: back to full speed once it's caught, then the lesson ends with its tail
      const tail = G.byId.get(n.tail);
      if (n.judged && n.result !== 'miss' && !G.les.caught) { G.les.caught = true; eng.setRate(1, 0.3); }
      over = n.judged && (n.result === 'miss' || tail.judged);
      ok = over && n.result !== 'miss' && tail.result !== 'miss' && tail.result !== 'dropped' && tail.result !== 'void';
    } else {
      const pair = n.both ? G.byId.get(n.pair) : null;
      over = n.judged && (!pair || pair.judged);
      ok = over && n.result !== 'miss' && (!pair || pair.result !== 'miss');
    }
    if (over) {
      if (ok) G.lessDone.add(G.les.i);
      G.lesFb = { ok, t: now, kind: L.kind }; G.les = null; eng.setRate(1, 0.45);
    }
    return;
  }
  for (let i = 0; i < G.lessons.length; i++) {
    const L = G.lessons[i]; if (G.lessDone.has(i)) continue;
    if (L.kind === 'charge') {
      if (p.rampageReady || p.rampages > 0) { G.lessDone.add(i); continue; }
      return teachRage(p, st, now, i);
    }
    if (L.kind === 'rage') {
      // The player can also swipe as soon as the second reward lands.
      if (p.rampages > 0) { G.lessDone.add(i); continue; }
      if (bar >= L.from && p.rampageReady) {
        G.les = { i, note: null, t0: now };
        eng.setRate(TUT_SLOW, 0.35);
      }
      return;
    }
    if (bar > L.to) { G.lessDone.add(i); continue; } // moved on without passing: carry on
    const n = p.notes.find((m) => !m.judged && m.bar >= L.from && m.bar <= L.to && lessonMatch(m, L.kind) && m.t > st);
    if (n && n.t - st < TUT_SLOW_AT && !(n.both && n.side === 'R')) {
      G.les = { i, note: n, t0: now };
      eng.setRate(TUT_SLOW, 0.3);
    }
    return;
  }
}

function tutorialNotes(short) {
  const bars = Array.from({ length: TUT_END }, () => '................');
  for (const seg of TUT) for (let bar = seg.from; bar <= seg.to; bar++) bars[bar] = seg.pat;
  const sd=(i)=>stepTime(i),notes=short?[]:notesFromBars(bars,TUT_PHRASES,{},sd);
  for(const lesson of short?DRILLS:LESSONS.slice(-2)) {
    for(let bar=lesson.from;bar<=lesson.to;bar++)
      notes.push(dodgeNote(notes.length,bar*16+4,sd,lesson.dir));
  }
  if(short)for(const [i,dir] of ['L','R','R','L'].entries())
    notes.push(dodgeNote(notes.length,(DRILL_FREE+i)*16+4,sd,dir));
  return notes;
}

// Practice (slowed, can't die) and No Fail (full speed, can't die) are campaign runs with an `assist`.
// They never count: no best score, grade, clear, unlock or achievement. See ranked().
function newRun(diffKey, isDemo, kind = 'campaign', assist = null, speed = 1, training = null) {
  const free = kind === 'free', short = kind==='drill', tut = short || kind === 'tutorial', crus = kind === 'crusade';
  if (tut) diffKey = 'rookie';
  if (crus) speed = legRate(CR.leg); // each leg runs faster: the song clock, the music and the markers
  let notes = free ? [] : tut ? tutorialNotes(short) : playableChart(diffKey), d = DIFFS[diffKey];
  // daily challenge: the day's modifiers reshape the chart and the rules before the run starts (nothing per frame)
  const daily = kind === 'daily' ? DAILY.today(openIds(diffKey)) : null, mods = daily ? daily.mods : [];
  if (mods.length) ({ notes, d } = applyMods(notes, d, mods));
  notes=rehearsalNotes(notes,training);
  const startAt=training?.startAt||0;
  const perf = new Performance(notes, diffKey);
  if(startAt)perf.lastT=startAt;
  if (mods.length) perf.d = { ...d, lead: DIFFS[diffKey].lead };
  if (tut && !short) perf.d = { ...perf.d, ...TUT_RAGE };
  if (assist) { // can't die. Practice keeps the windows in song time, so a slowed run is more forgiving in real time
    perf.noFail = true; // (50% speed: twice the milliseconds to land each note)
  }
  if (crus && speed > 1) { const w = perf.d.win; perf.d = { ...perf.d, win: { perfect: w.perfect * speed, great: w.great * speed, good: w.good * speed, early: w.early * speed } }; } // same windows in real time
  const { plan, bossNotes } = planEncounters(perf.notes, diffKey, sectionAtBar, tut ? 999 : bossBar());
  const byId = new Map(perf.notes.map((n) => [n.id, n]));
  for (const p of plan) { p.first = byId.get(p.notes[0]).t; p.death = byId.get(p.notes[p.notes.length - 1]).t; }
  const noteEnemy = new Map(); for (const p of plan) for (const id of p.notes) noteEnemy.set(id, p.id);
  const lastT = free ? Math.min(barTime(totalBars()), SONG.dur) - 0.5 : perf.notes[perf.notes.length - 1].t;
  const boss = bossFor(SONG);
  world.reset(); world.setStage(SONG.id); world.setBoss(boss); world.prewarm(); preheat(); FIRE = fireFrames(); fireRot(FIRE); marker(hud, 'L', -999, -999, 1, -1); hudSet(); // build everything first-use before the song
  const bossAttacks = perf.notes.filter((n) => n.atk && (!n.both || n.side === 'L')).map((n) => n.id); // the first note of each boss attack
  return {
    kind, free, tut, short, lessons:short?DRILLS:LESSONS, assist, daily, mods, hidden: mods.includes('hidden'), speed: assist || crus ? speed : 1, song: SONG, byId, les: null, lessDone: new Set(), dts: [], strayBar: null, lesFb: null, coach: null, tutDt: [], beat: 60 / SONG.bpm, freeShots: 0, freeHold: { L: null, R: null }, onBeat: 0, freeNext: 2, freeId: 1000, tip: null,
    diff: diffKey, d: mods.length ? { ...DIFFS[diffKey], lead: d.lead } : crus ? { ...DIFFS[diffKey], lead: DIFFS[diffKey].lead * legLead(CR.leg) } : DIFFS[diffKey], perf, plan, planIdx: 0, noteEnemy, bossNotes, bossSpawned: false, boss, bossAttacks, tellIdx: 0, bossPhase: 1, bossHpShown: 1, held: { L: null, R: null }, autoT: { L: 0, R: 0 },
    training,startAt,drumIdx: startAt?Math.max(0,songEvents.drums.findIndex(d=>d.t>=startAt)):0, lastT,
    endT: training?.partial?Math.max(lastT+.45, training.end):lastT+2.6, demo: isDemo, st:startAt, section: null,
    fx: [], judgeFx: null, comboPop: 0, milestone: null, sectionFlash: null, rampFx: 0, slashes: [], hurtT: -9,
    regenGlow: 0, regenBroken: 0, healNums: [], rampAmt: 0, kills: 0, finished: false, failT: 0, bossResult: null,
    crossPulse: 0, crossCol: '#fff', lastHealth: 100, phraseMsg: null, enemiesTotal: plan.length,
  };
}

// ---------------------------------------------------------------- audio boot
async function ensureAudio() {
  if (!audio.eng) audio.eng = new AudioEngine();
  await audio.eng.unlock();
  applyVolumes();
  if (!audio.B) {
    const back = mode;
    show('loading');
    const bar = document.querySelector('#loadBar i');
    const t0 = performance.now();
    audio.B = await loadAssets(audio.eng.ctx, (p) => { bar.style.width = Math.round(p * 100) + '%'; });
    audio.eng.B = audio.B;
    debug.renderMs = Math.round(performance.now() - t0);
    if (back !== 'loading') mode = back;
  }
}
function applyVolumes() {
  audio.eng?.setVolumes({ heart:options.heart/100,music: S.vol.music / 100, weapons: S.vol.weapons / 100 * 1.1, fx: S.vol.fx / 100, voice: (S.vol.voice ?? 90) / 100 });
}
function menuMusic(on) { if (!audio.eng || !audio.B) return; if (on) audio.eng.menuStart(audio.B); else audio.eng.menuStop(); }
function toMenuWorld() { world.reset(); world.camMode = 'menu'; world.introK = 0; }

let entering = false;
async function enter() { // splash: the first tap unlocks audio, loads the soundtrack and starts the menu music
  if (entering) return; entering = true;
  try {
    title.jolt(); // the tap that wakes the dead: a flash on the logo and two heartbeats
    if (!audio.eng) audio.eng = new AudioEngine();
    await audio.eng.unlock(); applyVolumes(); title.thump(audio.eng);
    await ensureAudio();
    if (!store.get('onboarded', false) && !debug.noCalAsk) { show('calAsk'); mode = 'menu'; }
    else show('menu');
    menuMusic(true);
  } catch (e) {
    show('splash');
    $('splashMsg').textContent = 'Could not start the audio (' + (e && e.message || e) + '). Tap to try again.';
  } finally { entering = false; }
}

// Startup with the sting: a black screen with only the heart waits for a tap. That tap unlocks audio (wake) and starts
// loading the soundtrack while the sting plays with its sound; as the logo glides onto the title, the menu and its
// music come up (toTitle). The splash is then never needed.
let wakeP = null;
function wake() {
  if (!audio.eng) audio.eng = new AudioEngine();
  const un = audio.eng.unlock(); applyVolumes();
  wakeP = (async () => {
    await un;
    if (!audio.B) {
      const bar = document.querySelector('#loadBar i'), t0 = performance.now();
      audio.B = await loadAssets(audio.eng.ctx, (p) => { bar.style.width = Math.round(p * 100) + '%'; });
      audio.eng.B = audio.B; debug.renderMs = Math.round(performance.now() - t0);
    }
  })();
  wakeP.catch(() => {});
  return audio.eng;
}
function toTitle() {
  const go = () => {
    if (!store.get('onboarded', false) && !debug.noCalAsk) { show('calAsk'); mode = 'menu'; } else show('menu');
    menuMusic(true);
  };
  if (audio.B) return go();
  if (!wakeP) return; // no tap reached the gate: stay on the splash
  show('loading');
  wakeP.then(go, (e) => { show('splash'); $('splashMsg').textContent = 'Could not start the audio (' + (e && e.message || e) + '). Tap to try again.'; });
}

async function ensureTrack(id) {
  if (audio.B.tracks[id]) return audio.B.tracks[id];
  show('loading');
  const bar = document.querySelector('#loadBar i'); bar.style.width = '0%';
  return loadTrack(audio.eng.ctx, audio.B, id, (p) => { bar.style.width = Math.round(p * 100) + '%'; });
}
let starting = false;
async function startRun(diffKey, isDemo = false, songId = S.song, kind = 'campaign', assist = null, speed = 1, training = null) {
  if (starting || !access.available(diffKey)) return;
  if ((kind==='campaign'||kind==='free')&&!isUnlocked(songId,diffKey)) return;
  starting = true;
  if (kind !== 'campaign' || isDemo) assist = null;
  if (assist !== 'practice') speed = 1;
  if (kind === 'daily') { songId = DAILY.today(openIds(diffKey)).songId; isDemo = false; }
  if (kind === 'crusade') { // a fresh crusade every time (Retry and Restart too): open missions, shuffled
    const seed = debug.crusadeSeed ?? (Date.now() & 0xffffff), ids = openIds(diffKey), rand = seeded(seed);
    songId = nextSong(ids, [], rand); isDemo = false;
    CR = { leg: 1, ids, rand, seed, history: [songId], metres: 0, dist: 0, bosses: 0, nextId: null, nextP: null, swapping: false };
  }
  try {
    await ensureAudio();
    if (kind === 'tutorial') { songId = TUTORIAL.id; } // voice-over (~200 KB) decodes while the track loads
    setSong(songId); songEvents = buildSongEvents();
    if (kind === 'campaign' || kind === 'free') { S.song = songId; store.set('song', songId); }
    try {
      preloadRealm(Math.max(0, SONGS.indexOf(SONG))); // the training yard is the first mission's stage
      for(const key in audio.B.tracks)if(key!==songId)delete audio.B.tracks[key];
      if(audio.T?.id!==songId){audio.T=audio.play=null;audio.eng.track=null;}
      audio.T = await ensureTrack(songId);
      if(speed>=1)audio.T.slow=null;
      audio.play = audio.T;
      if(!audio.eng.src)audio.eng.track=null;
      if (speed < 1) { // render the slowed, pitch-kept track (once per track and speed)
        const msg = $('loadMsg'), was = msg.textContent, bar = document.querySelector('#loadBar i');
        if (!audio.T.slow||audio.T.slow.speed!==speed||audio.T.slow.origin!==(training?.startAt||0)) { show('loading'); msg.textContent = `Slowing the track to ${Math.round(speed * 100)}%, keeping its pitch…`; bar.style.width = '0%'; }
        try { audio.play = await practiceTrack(audio.eng.ctx, audio.T, speed, (p) => { bar.style.width = Math.round(p * 100) + '%'; }, training); }
        finally { msg.textContent = was; }
      }
      await ranksReady;
      await audio.eng.preparePolish(SONG.root); // choir and cue buffers for this track's key (rendered in small slices)
    }
    catch (e) { show('menu'); menuMusic(true); $('menuMsg').textContent = 'Could not load the track (' + (e.message || e) + ').'; return; }
  } finally { starting = false; }
  demo = isDemo;
  menuMusic(false);
  G = newRun(diffKey, isDemo, kind, assist, speed, training);
  finalBeat.start(G);
  show(null);
  world.camMode = 'intro'; world.introK = 0; introT = 0;
  mode = 'intro';
  $('editLoop').hidden=!training;
  if(training){beginSong();return;}
  audio.eng.whoosh?.();
  if (debug.skipIntro) beginSong();
}
function beginSong() {
  world.camMode = 'fp'; world.gunRaise = 0; world.headFade = 1;
  $('rampBtn').style.display = 'block'; $('pauseBtn').style.display = 'block'; pauseBox = rampRect = null;
  mode = 'play';
  audio.eng.play(audio.play || audio.T, G.startAt, G.kind === 'crusade' ? G.speed : 1);
  if (G.kind === 'crusade') G.legFlash = { leg: CR.leg, rate: G.speed, name: SONG.mission, t: performance.now() };
  mon.startRun();
}

// ---------------------------------------------------------------- input
function songTimeInput(perfTs) { return audio.eng.songTime(perfTs) - S.offset / 1000 * (G ? G.speed : 1); }

function fire(side, perfTs) {
  if (mode === 'calib') return calibTap(perfTs);
  if (mode === 'vcal') return vcalTap(side, perfTs);
  if (mode !== 'play' || !G || G.perf.failed || G.finished) return;
  if (audio.eng.holding) return; // counting back in after a pause
  const t = songTimeInput(perfTs ?? performance.now());
  if (G.free) return freeShot(side, t);
  if (G.les?.note?.kind==='dodge') {
    G.coach={msg:'Swipe '+(G.les.note.dir==='L'?'LEFT':'RIGHT')+' as the icon lands',t:performance.now()};return;
  }
  if (G.les && G.les.note) { // bullet-time lesson: coach instead of punishing an early tap or the wrong side
    const n = G.les.note, j = G.perf.peek(side, t);
    if (j === 'miss') { G.coach = { msg: 'Too early!', t: performance.now() }; audio.eng.dryClick?.(side); return; }
    if (j === 'stray' && !n.both && side !== n.side) { G.coach = { msg: n.side === 'L' ? 'Amber = LEFT' : 'Cyan = RIGHT', t: performance.now() }; }
  }
  const r = G.perf.fire(side, t);
  if (G.tut && !G.les && r.dt != null && r.type !== 'miss' && audio.eng.rate > 0.97) G.tutDt.push(r.dt);
  handleShot(side, r, t);
  return r;
}

function dodge(dir,ts,origin) {
  if(mode!=='play'||!G||G.free||G.finished||G.perf.failed||audio.eng.holding)return;
  const t=songTimeInput(ts);
  const p=G.perf, lesson=G.les?.note;
  // Time the start of a swipe already inside the window. For a swipe begun
  // before the window opens, time the first decisive lateral movement.
  const judgedAt=origin!=null && p.upcomingDodge(origin)?origin:t;
  if(lesson?.kind==='dodge' && (!p.upcomingDodge(judgedAt)||lesson.dir!==dir)){
    G.coach={msg:dir!==lesson.dir?'Other way! Swipe '+(lesson.dir==='L'?'LEFT':'RIGHT'):'Wait for the socket',t:performance.now()};
    return;
  }
  const hit=p.dodge(dir,judgedAt);
  if(hit)handleJudge(hit);
}

// Letting go of a gun: ends a hold (early = dropped).
function release(side, perfTs) {
  if (mode === 'play' && G?.free) { G.freeHold[side] = null; return; } // free play: let go of the trigger, full auto stops
  if (mode !== 'play' || !G || G.free || G.finished || !G.perf.holding[side]) return;
  const r = G.perf.release(side, songTimeInput(perfTs ?? performance.now()));
  if (r) handleJudge(r);
}

// Free Play: no chart, every shot sounds, the nearest demon takes the hit.
function freeShot(side, t) {
  // on the beat: within 45 ms of an eighth note of the recording, on its own beat map (a doubled chart's eighth is 4 steps)
  const p = G.perf, eng = audio.eng, per = SONG.tempo < SONG.bpm ? 4 : 2, k = Math.round(stepAt(t) / per) * per;
  const off = Math.abs(t - stepTime(k)), onBeat = off < 0.045;
  G.freeShots++; if (onBeat) G.onBeat++;
  G.freeHold[side] = { next: t + Math.max(0.18, G.beat / 2) }; // keep holding and the gun goes full auto
  eng.gunshot(side, { quality: onBeat ? 'perfect' : 'great', both: false, combo: G.onBeat, songT: t });
  world.muzzle(side, false, onBeat);
  G.crossPulse = 1; G.crossCol = onBeat ? '#fff4c0' : '#c8c8c8';
  const ctx = { side, perfect: onBeat, both: false, rampage: p.rampage };
  const target = world.enemies.filter((e) => !e.dying).sort((a, b) => a.dz - b.dz)[0];
  if (!target) { world.impactSpark(side); return; }
  target.hp--; world.hitEnemy(target, ctx);
  if (target.hp <= 0) { world.killEnemy(target, ctx); G.kills++; p.score += (onBeat ? 150 : 100) * (p.rampage ? 2 : 1); eng.explode(target.type === 'bellow' ? 1.3 : 0.7); }
  else eng.splat(0.8);
}
// Free play full auto: the shot of a hold note, and it still hurts demons. Not counted in the on-the-beat stats.
function freeAuto(side, t) {
  const p = G.perf;
  audio.eng.gunshot(side, { quality: 'good', both: false, combo: G.onBeat, songT: t, auto: true });
  world.muzzle(side, false, false, false, G.beat/4); G.crossPulse = Math.max(G.crossPulse, 0.5); G.autoT[side] = performance.now();
  const target = world.enemies.filter((e) => !e.dying).sort((a, b) => a.dz - b.dz)[0];
  if (!target) { world.impactSpark(side); return; }
  const ctx = { side, perfect: false, both: false, rampage: p.rampage };
  target.hp -= 0.34; world.hitEnemy(target, ctx); // three auto rounds do a tapped shot's damage
  if (target.hp <= 0) { world.killEnemy(target, ctx); G.kills++; p.score += 100 * (p.rampage ? 2 : 1); audio.eng.explode(target.type === 'bellow' ? 1.3 : 0.7); }
}
function freeSpawn(st) {
  if (st < barTime(G.freeNext) || st > barTime(totalBars() - 3)) return;
  G.freeNext += world.enemies.filter((e) => !e.dying).length >= 4 ? 2 : 1;
  const types = ['husk', 'husk', 'shrieker', 'bellow'], type = types[Math.floor(Math.random() * types.length)];
  const hp = type === 'bellow' ? 6 : type === 'shrieker' ? 2 : 3;
  world.spawnEnemy({ id: G.freeId++, type, hp, notes: [], slot: [-2.1, 2.1, 0, -1.1, 1.1, -2.6, 2.6][G.freeId % 7], first: st + 3, death: st + 3.5 }, st);
  G.enemiesTotal++;
}

// How far a stray shot was from the nearest unjudged note on its gun (song seconds, negative = early), or null.
function strayNear(side, t) {
  let best = null;
  for (let i = G.perf.cursor; i < G.perf.notes.length; i++) { const n = G.perf.notes[i]; if (n.t - t > 1) break; if (n.judged || n.side !== side || n.kind === 'tail') continue; const d = t - n.t; if (best == null || Math.abs(d) < Math.abs(best)) best = d; }
  return best != null && Math.abs(best) < 1 ? best : null;
}
function handleShot(side, r, t) {
  const p = G.perf, eng = audio.eng;
  const good = r.type === 'perfect' || r.type === 'great' || r.type === 'good';
  const both = !!r.note?.both;
  eng.gunshot(side, { quality: r.type, both: both && good, combo: p.combo, songT: t });
  world.muzzle(side, both && good, r.type === 'perfect', r.type==='stray', r.holdStart ? G.beat/4 : 0);
  G.crossPulse = 1;
  if (r.holdStart) { G.held[side] = r.note; G.autoT[side] = 0; audio.eng.holdCue?.(side, 'start'); }
  if (r.type === 'stray') {
    world.impactSpark(side); G.crossCol = '#aaa';
    if (G.tut || G.demo || p.rampage) return; // the tutorial stays forgiving, and Rampage is a free-for-all
    const bar = barAt(t);
    const otherDown = r.inHold || [...touches.values()].some((o) => o.side !== side) || (side === 'L' ? [...keyR] : [...keyL]).some((k) => keysDown.has(k));
    const near = strayNear(side, t); if (near != null) debug.strays = (debug.strays || []).concat({ side, ms: Math.round(near * 1000 / (G.speed || 1)), hold: otherDown }).slice(-40);
    if (G.strayBar !== bar || G.diff === 'rookie' || G.diff === 'headbanger' || otherDown) { G.strayBar = bar; G.judgeFx = { type: 'strayOk', t: performance.now(), side, dt: near }; eng.strayCue(side); return; } // Easy and Medium forgive every stray, so does a shot while the other gun is on a hold; Hard and Expert one per bar
    const lost = p.strayShot(); // an accidental shot breaks the streak and the multiplier
    if(!lost)eng.dryClick(side);
    streakFeedback(lost);
    G.judgeFx = { type: 'stray', t: performance.now(), side, dt: near, label: lost ? 'STRAY SHOT · STREAK LOST' : 'STRAY SHOT' }; G.crossCol = '#ff7a3a';
    return;
  }
  handleJudge(r);
}

// The rules already report the streak lost on the exact judgement that broke
// it. A second missed chord half or a dropped hold cannot replay the cue.
function streakFeedback(lost) {
  const eng=audio.eng;
  if(lost>0){
    G.streakLost=performance.now();
    G.milestone=null;
    eng.streakLost(lost);
  }
  if(lost>=5)G.regenBroken=1;
}

function handleJudge(r) {
  const p = G.perf, eng = audio.eng;
  const n = r.note;
  if (n.kind === 'tail') { G.held[n.side] = null; eng.holdCue?.(n.side, r.type === 'miss' || r.dropped ? 'break' : 'end'); }
  if (r.dropped) { G.judgeFx = { type: 'dropped', t: performance.now(), side: r.side, dt: null, label: 'DROPPED · STREAK KEPT' }; return; } // fewer points, nothing else
  G.judgeFx = { type: r.type, t: performance.now(), side: r.side, dt: r.dt, label: r.dropped ? 'DROPPED' : n.kind === 'tail' && r.type !== 'miss' ? 'HELD' : null };
  const evasion=n.kind==='dodge';
  if(evasion) {
    evade(G,n,r.type==='miss');
    G.coach=null;
    G.judgeFx.label=r.type==='miss'?(r.wrongDirection?'WRONG WAY':'TOO LATE'):'DODGE · '+r.type.toUpperCase();
    eng.dodgeCue(n.dir,r.type==='miss');
    if(r.type==='miss')G.judgeFx.dt=null;
    else G.crossPulse=1;
  }
  G.fx.push({ k: 'burst', side: evasion?(n.dir==='L'?'R':'L'):n.side, type: r.type, t: performance.now(), both: n.both, phrase: n.phrase >= 0 });
  G.crossCol = { perfect: '#fff4c0', great: '#7fe0ff', good: '#c8c8c8', miss: '#ff2a3a' }[r.type];
  if (!evasion && r.type !== 'miss' && r.dt != null && !G.tut && !G.demo) G.dts.push(r.dt / (G.speed || 1)); // for the results timing bar
  if (r.type === 'miss') {
    streakFeedback(r.comboLost);
    G.hurtT = performance.now();
    if (evasion) { judgeEvents(r); return; } // projectile impact replaces the melee slash
    eng.hurt();
    if (!evasion && r.dt < 0) eng.dryClick(n.side);
    const pid = G.noteEnemy.get(n.id);
    let attacker = world.enemies.find((e) => e.id === pid && !e.dying) || world.enemies.find((e) => !e.dying);
    if (attacker) world.enemyAttack(attacker); else if (world.boss?.alive) { world.boss.attackT = G.st; world.cam.shake = 1.6; }
    G.slashes.push({ t: performance.now(), x: Math.random() * 0.4 + 0.3, a: (Math.random() - 0.5) * 0.6, boss: !attacker });
    world.screenSplat(1);
  } else {
    if (r.healed > 0.05) { G.regenGlow = 1; if (r.healed >= 0.5) G.healNums.push({ v: r.healed, t: performance.now() }); }
    G.comboPop = 1;
    if(evasion){judgeEvents(r);return;} // a sidestep never fires a revolver
    // who gets hit: deterministic priority = the alive enemy whose planned death is earliest
    const ctx = { side: n.side, perfect: r.type === 'perfect', both: n.both, rampage: p.rampage };
    const target = world.enemies.filter((e) => !e.dying).sort((a, b) => a.plannedDeath - b.plannedDeath || a.id - b.id)[0];
    if (target) {
      target.hp--; world.hitEnemy(target, ctx);
      if (target.hp <= 0) { world.killEnemy(target, ctx); G.kills++; eng.explode(target.type === 'bellow' ? 1.3 : 0.7); }
      else eng.splat(0.8);
    } else if (world.boss?.alive && n.bar >= bossBar()) {
      // hits wound the boss (flinch, blood, its look darkens toward phase III) but never kill it: the track does that.
      // It dies on the last note of a cleared run (bossDeath), so it can never fall early or survive the ending.
      const b = world.boss; b.hp = Math.max(1, b.hp - 1); world.hitBoss(ctx); eng.splat(1);
    } else world.impactSpark(n.side);
  }
  judgeEvents(r);
}
// ---------------------------------------------------------------- Endless Crusade: chaining the legs
function preloadNext() {
  CR.nextId = nextSong(CR.ids, CR.history, CR.rand);
  const id = CR.nextId;
  preloadRealm(SONGS.findIndex(s=>s.id===id));
  CR.nextP = audio.B.tracks[id] ? Promise.resolve(audio.B.tracks[id]) : loadTrack(audio.eng.ctx, audio.B, id).catch((e) => { CR.nextErr = String(e && e.message || e); return null; });
}
// The leg is won (its boss is dead and the collapse has played out): the next song starts under the tail of this one,
// on a new stage, one step faster. Score, streak, multiplier, health (plus a little), Rage and the tallies carry over.
async function nextLeg(now) {
  if (CR.swapping) return; CR.swapping = true;
  const old = G, cr = CR;
  if (!cr.nextP) preloadNext();
  let T = await cr.nextP;
  while (mode === 'paused' && G === old) await new Promise((r) => setTimeout(r, 100));
  if (G !== old || CR !== cr || mode !== 'play' || old.finished) { cr.swapping = false; return; } // quit or died meanwhile
  let id = cr.nextId;
  if (!T) { id = old.song.id; T = audio.B.tracks[id]; } // couldn't load the next song: march on with this one
  cr.metres = cr.dist; cr.leg++; cr.history.push(id);
  if (old.bossResult === 'slain') cr.bosses++;
  setSong(id); songEvents = buildSongEvents();
  await audio.eng.preparePolish(SONG.root);
  if (G !== old || mode !== 'play') { cr.swapping = false; return; }
  audio.T = audio.play = T;
  const p0 = old.perf;
  G = newRun(old.diff, false, 'crusade');
  carryPerf(p0, G.perf);
  G.kills = old.kills; G.enemiesTotal += old.enemiesTotal + 1; G.dts = old.dts; G.lastHealth = G.perf.health; G.lastScore = G.perf.score;
  G.legFlash = { leg: cr.leg, rate: G.speed, name: SONG.mission, t: performance.now() };
  world.camMode = 'fp'; world.gunRaise = 1; world.flash = 1; world.flashColor = '255,226,170'; // a white-gold flash hides the stage change
  audio.eng.play(T, 0, G.speed, 0.9);
  for (const k of Object.keys(audio.B.tracks)) if (k !== id) delete audio.B.tracks[k]; // keep memory flat: a decoded song is ~50 MB
  cr.nextP = null; cr.nextId = null; cr.swapping = false;
  mon.mark('crusade leg ' + cr.leg);
  debug.legs = (debug.legs || []).concat({ leg: cr.leg, id, rate: G.speed, at: Math.round(cr.dist) });
}
function bossDeath(st, now) {
  G.bossResult = 'slain'; G.kills++; world.killBoss(); mon.mark('boss death');
  audio.eng.explode(1.2); audio.eng.roar();
  const b=world.boss;
  // Cut on the chart ending. Resolve on the second subsequent quarter beat.
  const impact=stepTime((Math.ceil(stepAt(G.lastT)/4-1e-5)+2)*4);
  b.duration=impact-b.deathT;
  b.execution={impact,index:SONGS.indexOf(G.song),rage:G.perf.rampage};
  G.bossBurstAt=b.burstT=impact;
  G.endT = Math.max(G.endT, st + 3.4); // let the collapse play out before the results
}
function judgeEvents(r) {
  const p = G.perf, eng = audio.eng;
  for (const e of r.events || []) {
    if (e === 'milestone') { G.milestone = { n: p.combo, t: performance.now() }; eng.chime('milestone'); }
    if (e === 'phraseComplete') {
      const gain = r.rageAdded || 0;
      const reward = r.rampageAdded ? '+' + r.rampageAdded.toFixed(1) + 's RAMPAGE'
        : gain >= 0.5 ? '+' + Math.round(gain) + ' RAGE' : 'RAGE FULL';
      G.phraseMsg = { ok: true, reward, ready: p.rampageReady, t: performance.now() };
      // A full meter already has its own ignition cue.
      if (!p.rampageReady || !gain) eng.chime('phrase');
      if (G.tut && G.chargeRetry) { G.chargeRetry = false; eng.setRate(1, 0.35); }
    }
    if (e === 'phraseFailed') G.phraseMsg = { ok: false, t: performance.now() };
    if (e === 'rampageReady' && r.rageAdded > 0) { eng.readyCue(true); G.readyCueT = performance.now(); G.readyT = performance.now(); }
    if (e === 'failed') failRun();
    if (e === 'down') G.downMsg = performance.now();
  }
}

// Full auto: while a hold is held its gun fires on every 16th. Sound, muzzle flash and a tracer into the target;
// the points come from the rules (RULES.points.tick). No new draws beyond an ordinary shot.
function autoFire(side, t) {
  const eng = audio.eng;
  eng.gunshot(side, { quality: 'good', both: false, combo: G.perf.combo, songT: t, auto: true });
  world.muzzle(side, false, false, false, G.beat/4); G.crossPulse = Math.max(G.crossPulse, 0.5);
  const target = world.enemies.find((e) => !e.dying);
  if (target) { target.hitFlash = 0.6; target.kb = Math.min(1.2, target.kb + 0.15); }
  else if (world.boss?.alive) world.boss.hitFlash = Math.max(world.boss.hitFlash, 0.5);
  G.autoT[side] = performance.now();
}

function activateRampage() {
  if (mode !== 'play' || !G) return;
  const r = G.perf.activateRampage(G.st);
  if (!r) return;
  audio.eng.rampageCue(true); audio.eng.setRampage(true);
  G.rampFx = performance.now(); mon.mark('Rampage started');
  world.flash = .53; world.flashColor = '255,188,114'; world.cam.shake = 1.25;
  world.screenSplat(4);
}

const keyL = new Set(['KeyF', 'KeyD', 'KeyZ', 'ArrowLeft']), keyR = new Set(['KeyJ', 'KeyK', 'KeyM', 'ArrowRight', 'Slash']);
addEventListener('keyup', (e) => {
  if (keyL.has(e.code) && ![...keyL].some((k) => k !== e.code && keysDown.has(k))) release('L', e.timeStamp);
  else if (keyR.has(e.code) && ![...keyR].some((k) => k !== e.code && keysDown.has(k))) release('R', e.timeStamp);
  keysDown.delete(e.code);
});
const keysDown = new Set();
addEventListener('keydown', (e) => {
  if (upright.matches || e.repeat || $('resetDialog').open) return;
  keysDown.add(e.code);
  if (keyL.has(e.code)) { fire('L', e.timeStamp); e.preventDefault(); }
  else if (keyR.has(e.code)) { fire('R', e.timeStamp); e.preventDefault(); }
  else if ((e.code==='KeyQ'||e.code==='KeyE') && mode==='play') {
    dodge(e.code==='KeyQ'?'L':'R',evTs(e)); e.preventDefault();
  }
  else if (e.code === 'Space') { if (mode === 'play') activateRampage(); e.preventDefault(); }
  else if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
});

// Touch: tap a side to fire, and keep the finger down through a hold note. Swipe UP or DOWN on either side for Rampage.
// A press that would hit nothing (or land early) while Rampage is ready is held for a moment: if it turns into a swipe
// it never fires, otherwise it fires with its original timestamp, so timing is unchanged.
const gameEl = $('game');
const finalBeat = createFinalBeat({
  songs: SONGS, prog: S.prog, store, audio, options, music: menuMusic,
  menu: () => show('menu'),
  missions: d => {
    selectDifficulty(d); store.set('diff', S.diff); renderDiffs(); renderMissions('campaign'); snapshot();
  }
});
const touches = new Map();
const SWIPE_MS = 350, HOLD_MS = 120;
// One set of handlers, fed by Touch Events where the browser has them (iOS WebKit delivers every finger reliably that
// way, so a thumb held on a hold note never stops the other thumb from firing) and by Pointer Events otherwise (mouse,
// pens, desktop). Each finger is tracked by its own id.
const TOUCH_EV = 'ontouchstart' in window;
// on the performance.now() clock. A timeStamp older than 60 ms is not trusted: with one finger already down, iOS can
// stamp the next finger's touchstart with an old time, which put that shot far ahead of its note (a stray).
const evTs = (e) => { const now = performance.now(); return e.timeStamp > now - 60 && e.timeStamp <= now + 5 ? e.timeStamp : now; };
function pressDown(id, x, y, ts) {
  if (mode !== 'play' && mode !== 'calib' && mode !== 'vcal') return false;
  if (touches.has(id)) return true; // already down (some browsers repeat a held finger in changedTouches)
  const side = x < innerWidth / 2 ? 'L' : 'R';
  const tr = { x, y, t0: performance.now(), side, ts, pending: false, swiped: false, hold: false };
  touches.set(id, tr);
  if (mode === 'play' && G && !G.free) {
    const t = songTimeInput(ts), j = G.perf.peek(side, t);
    if(!G.finished && !audio.eng.holding && (j==='stray'||j==='miss') && G.perf.upcomingDodge(t,G.perf.d.win.early+.09)){
      tr.dodgeStart=t;tr.pending=true;tr.run=G;return true;
    }
    const swipeLikely = G.perf.rampageReady && !G.perf.rampage;
    if (swipeLikely && (j === 'stray' || j === 'miss')) { tr.pending = true; tr.timer = setTimeout(() => releasePending(tr), HOLD_MS); return true; }
  }
  const r = fire(side, ts);
  if (r?.holdStart) tr.hold = true;
  return true;
}
function releasePending(tr) { if (!tr.pending) return; tr.pending = false; clearTimeout(tr.timer); const r = fire(tr.side, tr.ts); if (r?.holdStart) tr.hold = true; }
function pressMove(id, x, y, ts=performance.now()) {
  const tr = touches.get(id); if (!tr || tr.swiped || tr.hold || mode !== 'play' || performance.now() - tr.t0 >= SWIPE_MS) return;
  const dx = x - tr.x, dy = y - tr.y;
  if (tr.dodgeStart!=null && tr.run===G && Math.abs(dx)>=Math.max(20,Math.min(38,innerHeight*.055)) && Math.abs(dx)>Math.abs(dy)*1.15) {
    tr.swiped=true;tr.pending=false;
    dodge(dx<0?'L':'R',ts,tr.dodgeStart);
    return;
  }
  if (Math.abs(dy) > Math.max(28, innerHeight * 0.07) && Math.abs(dy) > Math.abs(dx)) { // vertical: Rampage
    tr.swiped = true; tr.pending = false; clearTimeout(tr.timer);
    if (G?.free) G.freeHold[tr.side] = null; // a swipe is not a held trigger
    activateRampage();
  }
}
function pressUp(id, ts, cancel = false) {
  const tr = touches.get(id); if (!tr) return;
  if(tr.dodgeStart!=null && (cancel||tr.run!==G||mode!=='play'||performance.now()-tr.t0>SWIPE_MS))tr.pending=false;
  releasePending(tr); touches.delete(id);
  if (cancel && tr.hold) return; // the system took the touch (iOS can cancel a held finger when another lands): keep the hold, it completes at its tail
  if (tr.hold || (G?.free && ![...touches.values()].some((o) => o.side === tr.side))) release(tr.side, ts); // free play: the last finger off that side stops full auto
}
gameEl.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && TOUCH_EV) return; // fingers come through the touch handlers below
  if (e.target.closest('button, input, .panel')) return;
  if (pressDown('p' + e.pointerId, e.clientX, e.clientY, e.timeStamp)) e.preventDefault();
}, { passive: false });
gameEl.addEventListener('pointermove', (e) => { if (!(e.pointerType === 'touch' && TOUCH_EV)) pressMove('p' + e.pointerId, e.clientX, e.clientY, evTs(e)); });
for (const ev of ['pointerup', 'pointercancel']) gameEl.addEventListener(ev, (e) => { if (!(e.pointerType === 'touch' && TOUCH_EV)) {
  const id='p'+e.pointerId;
  if(ev==='pointerup' && touches.get(id)?.dodgeStart!=null)pressMove(id,e.clientX,e.clientY,evTs(e));
  pressUp(id,e.timeStamp,ev==='pointercancel');
} });
if (TOUCH_EV) {
  gameEl.addEventListener('touchstart', (e) => {
    if (e.target.closest('button, input, .panel')) return;
    let used = false;
    for (const t of e.changedTouches) used = pressDown('t' + t.identifier, t.clientX, t.clientY, evTs(e)) || used;
    if (used) e.preventDefault();
  }, { passive: false });
  gameEl.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) pressMove('t' + t.identifier, t.clientX, t.clientY,evTs(e)); if (mode === 'play') e.preventDefault(); }, { passive: false });
  for (const ev of ['touchend', 'touchcancel']) gameEl.addEventListener(ev, (e) => { for (const t of e.changedTouches) {
      const id='t'+t.identifier;
      if(ev==='touchend'&&touches.get(id)?.dodgeStart!=null)pressMove(id,t.clientX,t.clientY,evTs(e));
      pressUp(id,evTs(e),ev==='touchcancel');
    } }, { passive: false });
}

// Optional: shake the phone to trigger Rampage (off by default; iOS asks for motion permission).
// Motion sensors are often unavailable: desktops, and pages shown inside a frame that blocks them. The option is only
// offered once real motion readings have been seen; turning it on waits briefly for one and backs out if none arrives.
let lastShake = 0, motionSeen = false;
function shakeMag(e) {
  const a = e.acceleration;
  if (a && a.x != null) return Math.hypot(a.x, a.y, a.z);
  const g = e.accelerationIncludingGravity; // some Android phones only report this one: take gravity back out
  return g && g.x != null ? Math.abs(Math.hypot(g.x, g.y, g.z) - 9.81) : 0;
}
const realMotion = (e) => (e.acceleration && e.acceleration.x != null) || (e.accelerationIncludingGravity && e.accelerationIncludingGravity.x != null);
function onMotion(e) {
  if (!S.shake || mode !== 'play') return;
  if (shakeMag(e) > 18 && performance.now() - lastShake > 1200) { lastShake = performance.now(); activateRampage(); }
}
const hasMotionApi = typeof DeviceMotionEvent !== 'undefined' && navigator.maxTouchPoints > 0;
const needsPermission = hasMotionApi && typeof DeviceMotionEvent.requestPermission === 'function'; // iOS
function showShake(on) {
  $('shakeOpt').closest('.checkRow').hidden = !on;
  for (const el of document.querySelectorAll('.shakeHint')) el.hidden = !on;
}
// Wait up to `ms` for a motion reading with real data.
function motionProbe(ms) {
  return new Promise((done) => {
    if (motionSeen) return done(true);
    const t = setTimeout(() => { removeEventListener('devicemotion', hit); done(false); }, ms);
    function hit(e) { if (!realMotion(e)) return; motionSeen = true; clearTimeout(t); removeEventListener('devicemotion', hit); done(true); }
    addEventListener('devicemotion', hit);
  });
}
async function setShake(on) {
  $('shakeNote').hidden = true;
  if (on && needsPermission) {
    try { if (await DeviceMotionEvent.requestPermission() !== 'granted') on = false; } catch (e) { on = false; }
  }
  if (on && !(await motionProbe(1500))) on = false;
  if (!on && $('shakeOpt').checked) { $('shakeNote').textContent = 'This browser isn’t sharing motion data, so shake can’t be used here. Swipe up or down instead.'; $('shakeNote').hidden = false; }
  S.shake = on; store.set('shake', on); $('shakeOpt').checked = on;
  if (on) addEventListener('devicemotion', onMotion); else removeEventListener('devicemotion', onMotion);
}
// Offer the option only where it can work. iOS gives no readings before permission, so there it is offered when the
// page isn't framed (frames block the sensors); elsewhere it appears as soon as a real reading arrives.
showShake(false);
if (hasMotionApi) {
  if (needsPermission) showShake(window.self === window.top);
  else motionProbe(4000).then((ok) => { showShake(ok); if (!ok && S.shake) { S.shake = false; store.set('shake', false); $('shakeOpt').checked = false; } });
}
gameEl.addEventListener('touchstart', (e) => { if ((mode === 'play' || mode === 'calib' || mode === 'vcal') && !e.target.closest('button')) e.preventDefault(); }, { passive: false });
$('rampBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); activateRampage(); });
// Tap to pause; hold for 0.6 s to restart the song straight away.
let pauseHold = null, pauseHeld = false;
$('pauseBtn').addEventListener('pointerdown', () => {
  pauseHeld = false; $('pauseBtn').classList.add('holding');
  clearTimeout(pauseHold); pauseHold = setTimeout(async () => {
    $('pauseBtn').classList.remove('holding');
    if (!G || G.finished || (mode !== 'play' && mode !== 'paused')) return;
    pauseHeld = true; await audio.eng.resume(); startRun(G.diff, G.demo, G.song.id, G.kind, G.assist, G.speed, G.training);
  }, 600);
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('pauseBtn').addEventListener(ev, () => { clearTimeout(pauseHold); $('pauseBtn').classList.remove('holding'); });
$('pauseBtn').addEventListener('click', () => { if (pauseHeld) { pauseHeld = false; return; } togglePause(); });

// gamepad: triggers fire on the press edge, with hysteresis so analog triggers don't double-fire
const pad = { L: false, R: false, ramp: false, start: false, dl: false, dr: false };
function pollPads() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    const b = (i) => gp.buttons[i] ? gp.buttons[i].value ?? (gp.buttons[i].pressed ? 1 : 0) : 0;
    if (finalBeat.open || (mode==='menu' && $('menu').classList.contains('on') && $('menu').classList.contains('fbWon'))) { finalBeat.pad(b); return; }
    const ts = gp.timestamp > 0 && gp.timestamp <= performance.now() + 5 ? gp.timestamp : performance.now();
    const l = Math.max(b(6), b(4)), r = Math.max(b(7), b(5));
    if (!pad.L && l > 0.45) { pad.L = true; fire('L', ts); } else if (pad.L && l < 0.25) { pad.L = false; release('L', ts); }
    if (!pad.R && r > 0.45) { pad.R = true; fire('R', ts); } else if (pad.R && r < 0.25) { pad.R = false; release('R', ts); }
    const left=b(14)>.5||b(2)>.5, right=b(15)>.5||b(1)>.5;
    if(left&&!pad.dodgeL)dodge('L',performance.now());
    if(right&&!pad.dodgeR)dodge('R',performance.now());
    pad.dodgeL=left;pad.dodgeR=right;
    const ramp = b(0) > 0.5 || b(3) > 0.5;
    if (ramp && !pad.ramp) { if (mode === 'play') activateRampage(); }
    pad.ramp = ramp;
    const st = b(9) > 0.5; if (st && !pad.start) togglePause(); pad.start = st;
    break;
  }
}

// ---------------------------------------------------------------- pause / fail / finish
const REWIND = 2.5; // seconds of music replayed after a pause
function togglePause() {
  if (mode === 'intro') return;
  if (mode === 'play') { mode = 'paused'; audio.eng.pause(); show('paused'); }
  else if (mode === 'paused' && !upright.matches) {
    show(null);
    audio.eng.resume().then(() => {
      // rewind a couple of seconds so the player can find the beat again; the game holds still and counts in meanwhile
      const back = G && !G.finished && !G.tut && !debug.noRewind ? audio.eng.rewind(REWIND, G.st) : 0;
      if (G) G.countIn = back ? { end: performance.now() + back * 1000, len: back * 1000 } : null;
      mode = 'play';
    });
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !(G && G.finished)) togglePause(); });
// Minimising the game or switching apps silences it everywhere (menus, results, the ending, calibration): the audio clock
// stops while the page is hidden and starts again when it is back, unless the game is paused or held upright.
// iOS only lets the audio start again from a tap, so the first tap after coming back wakes it too.
let hiddenHold = false, wakeArmed = false;
const WAKE_ON = ['pointerdown', 'touchend', 'mousedown', 'keydown'];
const mayPlay = () => mode !== 'paused' && !heldCal && !upright.matches;
function armWake() {
  if (wakeArmed) return;
  wakeArmed = true;
  const h = () => { wakeArmed = false; for (const t of WAKE_ON) removeEventListener(t, h, true); if (!document.hidden) audio.eng?.wake(mayPlay()); };
  for (const t of WAKE_ON) addEventListener(t, h, true);
}
function hideAudio() {
  const eng = audio.eng;
  if (!eng?.ctx) return;
  if (document.hidden) { if (eng.ctx.state !== 'closed') { hiddenHold = true; eng.sleep(); } }
  else if (hiddenHold) { hiddenHold = false; eng.wake(mayPlay()); armWake(); }
}
document.addEventListener('visibilitychange', hideAudio);
addEventListener('pagehide', () => { if (audio.eng?.ctx && audio.eng.ctx.state !== 'closed') { hiddenHold = true; audio.eng.sleep(); } });
addEventListener('pageshow', () => { if (!document.hidden) hideAudio(); });

function failRun() {
  if (G.finished || G.perf.noFail) return;
  G.finished = true; G.failT = performance.now();
  // tape-stop: the band grinds to a halt
  const src = audio.eng.src;
  if (src) { const t = audio.eng.ctx.currentTime; src.playbackRate.setValueAtTime(1, t); src.playbackRate.linearRampToValueAtTime(0.05, t + 1.6); }
  audio.eng.setRampage(false);
  world.flash = 1; world.flashColor = '200,0,0';
  // the death screen: fade to black, the heart's last beat and the flatline (src/endings.js), then the results
  $('rampBtn').style.display = 'none'; $('pauseBtn').style.display = 'none';
  const g = G;
  ending = new DeathScreen({ eng: audio.eng, host: gameEl, sub: G.kind === 'crusade' ? `Fell during song ${CR.leg}` : G.song.mission,
    onReveal: () => { if (G === g) finish(false); }, onDone: () => { ending = null; } });
  debug.lastEnding = 'death';
}
// The run is won: the victory overlay, then the results (not for Free Play, the tutorial or Crusade legs).
function winRun() {
  G.finished = true;
  $('rampBtn').style.display = 'none'; $('pauseBtn').style.display = 'none';
  const g = G;
  ending = new VictoryScreen({ eng: audio.eng, host: gameEl,
    sub: G.demo ? 'Demo complete' : G.assist ? assistLabel() + ' complete' : G.daily ? 'Daily cleared' : 'Mission cleared',
    onReveal: () => { if (G === g) finish(true); }, onDone: () => { ending = null; } });
  debug.lastEnding = 'victory';
}

function fmtTime(t) { t = Math.max(0, t); return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; }
function setAssistRow(on) { // after a failed run (or a Practice / No Fail run): offer the other ways to play this mission
  $('rankedBtn').hidden = !on || !G.assist;
  $('practiceBtn').hidden = !on; $('practiceBtn').textContent = G.assist === 'practice' ? 'Practice setup' : 'Practice';
  $('noFailBtn').hidden = !on || G.assist === 'nofail';
}
function ranked(g = G) { return !!g && g.kind === 'campaign' && !g.demo && !g.assist; } // counts for scores, grades, unlocks, achievements
function assistLabel(g = G) { return g.assist === 'practice' ? `${g.training?.loop?'Loop '+g.training.round:'Practice'} ${Math.round(g.speed*100)}%` : g.assist === 'nofail' ? 'No Fail' : ''; }
function finish(cleared) {
  if (mode === 'results') return;
  audio.eng.stop(); for (const id of ['rankedBtn', 'practiceBtn', 'noFailBtn', 'nextBtn', 'resErrW']) $(id).hidden = true;
  mode = 'results'; recordAttempts();perfReport(); finalBeat.clear();
  toMenuWorld(); menuMusic(true);
  $('rampBtn').style.display = 'none'; $('pauseBtn').style.display = 'none';
  const p = G.perf, c = p.counts;
  $('menuBtn').textContent = G.kind === 'campaign' && !G.demo ? 'Missions' : G.daily ? 'Back' : 'Menu';
  if (G.free) return finishFree();
  if (G.short) {
    $('drillScore').textContent=G.perf.dodges+' / '+G.perf.dodgeTotal+' projectiles dodged';
    show('drillDone');return;
  }
  if (G.tut) return finishTutorial(cleared);
  if (G.kind === 'crusade') return finishCrusade();
  if (cleared && G.bossSpawned && G.bossResult !== 'slain') { // safety net: a cleared run always ends with the boss dead
    if (world.boss?.alive) world.killBoss(); G.bossResult = 'slain'; G.kills++;
  }
  const acc = Math.round(p.accuracy() * 1000) / 10;
  const id = G.song.id, rec = (S.prog.best[id] ||= {}), prev = rec[G.diff] || { score: 0, grade: null };
  const best = prev.score || 0, grade = cleared ? p.rank() : 'F';
  const isBest = cleared && ranked() && !!prev.grade && p.score > best;
  let unlockMsg = '';
  if (cleared && ranked()) {
    const before = unlockedCount(G.diff), expertWasOpen = access.available('brutal');
    rec[G.diff] = { score: Math.max(best, p.score), grade: betterGrade(prev.grade, grade) };
    S.prog.cleared[id] = true; store.set('prog', S.prog);
    const after = unlockedCount(G.diff);
    if (after > before) unlockMsg = ` Mission ${after} unlocked on ${DIFFS[G.diff].name}.`;
    if (!expertWasOpen && access.available('brutal')) unlockMsg = ' All Hard missions cleared. Expert unlocked!';
  }
  // Practice / No Fail runs (G.assist) never count, like demos.
  const achRun = ACH.recordRun({ kind: G.daily ? 'daily' : 'campaign', demo: G.daily ? G.demo : !ranked(), songId: id, diff: G.diff, cleared, notes: p.totalNotes, miss: c.miss + p.strays, maxCombo: p.maxCombo,
    maxMult: p.maxMult, rampages: p.rampages, health: p.health, boss: G.bossResult, kills: G.kills, score: p.score }, S.prog);
  const fc = achRun.fc || (!!G.daily && cleared && p.totalNotes > 0 && c.miss + p.strays === 0);
  const dailyResult = G.daily && !G.demo && !G.assist
    ? DAILY.record({date:G.daily.date,score:p.score,grade,cleared})
    : {streak:DAILY.streakNow(),dailyBest:false};
  $('resFC').className = 'fcBadge' + (fc ? ' on' : '');
  $('resFC').textContent = achRun.newFC ? 'New full combo' : 'Full combo';
  $('resTitle').textContent = G.demo ? 'Demo complete' : G.assist ? assistLabel() + ' complete' : G.daily && cleared ? 'Daily cleared' : cleared ? 'Mission cleared' : 'Silenced';
  $('resRank').textContent = grade;
  const cells = [
    [isBest?'New personal best':'Final score', p.score.toLocaleString()], ['Accuracy', acc + '%'], ['Difficulty', G.d.name],
    ['Highest streak', p.maxCombo], ['Max multiplier', '×' + p.maxMult], ['Rampages', p.rampages],
    ['Perfect / Great', `${c.perfect} / ${c.great}`], ['Good / Miss / Stray', `${c.good} / ${c.miss} / ${p.strays}`], ['Health left', Math.round(p.health)],
    ['Demons slain', `${G.kills} / ${G.enemiesTotal + (G.training?.partial&&!G.bossSpawned?0:1)}`], [G.boss.name, G.bossResult === 'slain' ? 'Slain' : G.bossResult === 'escaped' ? 'Escaped' : cleared ? '—' : 'Survived'], ['Holds caught', p.holds],
  ];
  $('resGrid').innerHTML = cells.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  if(isBest)$('resGrid').firstElementChild.classList.add('personalBest');
  $('resNote').textContent = `${G.daily ? 'Daily: ' : ''}${G.song.mission} · ${G.song.title}. ` + (G.daily
    ? `${G.mods.map((m) => MODS[m].name).join(' + ')}. ` + (dailyResult.dailyBest && !G.demo ? 'Best score today. ' : '') + (dailyResult.streak ? `Streak: ${dailyResult.streak} day${dailyResult.streak > 1 ? 's' : ''}.` : 'Clear it to start a streak.')
    : G.assist
    ? (p.downAt != null ? `You'd have been silenced at ${fmtTime(p.downAt)}. ` : 'You never ran out of health. ') + 'Practice and No Fail runs don\'t count toward grades, unlocks or achievements.'
    : (isBest ? 'Previous best '+best.toLocaleString()+' · +'+(p.score-best).toLocaleString()+' points.' : best ? `Best on ${G.d.name}: ${best.toLocaleString()}.` : '') + unlockMsg);
  $('resNote').textContent += '  ·  Dodges '+p.dodges+'/'+p.dodgeTotal;
  $('resRank').classList.toggle('unranked', !!G.assist);
  setAssistRow(!G.demo && !G.daily && (G.assist || !cleared));
  if(!G.daily&&!G.demo)$('practiceBtn').hidden=false;
  const ni = SONGS.findIndex((s) => s.id === id) + 1; // Next mission: same difficulty, if it's unlocked
  $('nextBtn').hidden = !(G.kind === 'campaign' && !G.demo && !G.assist && ni > 0 && ni < SONGS.length && isUnlocked(SONGS[ni].id,G.diff));
  $('nextBtn').dataset.id = $('nextBtn').hidden ? '' : SONGS[ni].id;
  $('retryBtn').className = $('nextBtn').hidden ? 'big' : '';
  drawErrorBar();
  showHeldAch('resAch');
  show('results');
  finalBeat.finish(G, cleared);
  debug.lastResult = { dodges:p.dodges,dodgeTotal:p.dodgeTotal,daily: G.daily ? { ...G.daily, streak: dailyResult.streak } : null, fcShown: fc, ranked: ranked(), assist: G.assist, speed: G.speed, downAt: p.downAt, fc: achRun.fc, unlocked: achRun.unlocked, cleared, score: p.score, acc, maxCombo: p.maxCombo, maxMult: p.maxMult, rampages: p.rampages, counts: { ...c }, strays: p.strays, kills: G.kills, boss: G.bossResult, health: p.health, healed: p.healedTotal };
}

// results screen: the run's frame-time summary and worst hitches (shown when the frame-time graph is on)
function finishCrusade() {
  const p = G.perf, c = p.counts, cr = CR, diff = G.diff;
  const dist = Math.round(cr.dist), legs = cr.leg - 1, rate = G.speed, acc = Math.round(p.accuracy() * 1000) / 10;
  const prev = BOARD.best(diff);
  const place = BOARD.record(diff, { dist, legs, score: p.score, rate, date: dateKey() });
  const record = place === 1 && dist > 0;
  ACH.recordRun({ kind: 'crusade', demo: false, songId: G.song.id, diff, cleared: false, notes: p.totalNotes, miss: c.miss + p.strays, maxCombo: p.maxCombo,
    maxMult: p.maxMult, rampages: p.rampages, health: p.health, kills: G.kills, score: p.score }, S.prog);
  $('resFC').className = 'fcBadge';
  $('resTitle').textContent = G.retreat ? 'You turned back' : 'Crusade over';
  $('resRank').textContent = place ? '#' + place : '✠';
  $('resRank').classList.remove('unranked');
  const cells = [
    ['Distance', NF.format(dist) + ' m'], ['Songs survived', legs], ['Top speed', Math.round(rate * 100) + '%'],
    ['Final score', NF.format(p.score)], ['Accuracy', acc + '%'], ['Difficulty', G.d.name],
    ['Highest streak', p.maxCombo], ['Max multiplier', '×' + p.maxMult], ['Rampages', p.rampages],
    ['Bosses slain', cr.bosses], ['Demons slain', G.kills], ['Good / Miss / Stray', `${c.good} / ${c.miss} / ${p.strays}`],
  ];
  $('resGrid').innerHTML = cells.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  const route = cr.history.map((id) => SONGS.find((s) => s.id === id)?.title || id);
  $('resNote').textContent = (record ? `New best distance on ${G.d.name}!` : place ? `#${place} on the ${G.d.name} board.` + (prev ? ` Best: ${NF.format(prev.dist)} m.` : '')
    : prev ? `Best on ${G.d.name}: ${NF.format(prev.dist)} m.` : '') + ` Fell during ${G.song.title} (song ${cr.leg}).` + (route.length > 1 ? ` Route: ${route.join(' → ')}.` : '');
  $('menuBtn').textContent = 'Back';
  setAssistRow(false); $('nextBtn').hidden = true; $('retryBtn').className = 'big';
  drawErrorBar();
  showHeldAch('resAch');
  show('results');
  debug.lastResult = { crusade: true, dist, legs, rate, place, record, score: p.score, route: cr.history.slice(), bosses: cr.bosses, kills: G.kills, counts: { ...c }, maxCombo: p.maxCombo };
}
function perfReport() {
  const r = mon.endRun() || mon.lastRun; mon.lastRun = r; debug.hitches = r;
  const el = $('resPerf'), rp = PerfMon.report(r, fmtTime);
  el.hidden = !mon.on || !rp;
  if (!el.hidden) el.innerHTML = `<b>${rp.head}</b>` + (rp.lines.length ? '<br>' + rp.lines.map((l) => l.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch])).join('<br>') : '');
}
function finishFree() {
  const p = G.perf, acc = G.freeShots ? Math.round(G.onBeat / G.freeShots * 100) : 0;
  $('resTitle').textContent = 'Free Play'; $('resRank').textContent = '♪';
  const cells = [['Track', G.song.title], ['Shots fired', G.freeShots], ['On the beat', acc + '%'], ['Demons slain', G.kills], ['Rampages', p.rampages], ['Score', p.score.toLocaleString()]];
  $('resGrid').innerHTML = cells.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  $('resNote').textContent = 'Shots within 45 ms of an eighth note count as on the beat.';
  $('resFC').className = 'fcBadge';
  ACH.recordRun({ kind: 'free', demo: !!G.assist, songId: G.song.id, diff: G.diff, shots: G.freeShots, onBeat: G.onBeat, kills: G.kills, rampages: p.rampages }, S.prog);
  showHeldAch('resAch');
  show('results');
  debug.lastResult = { free: true, shots: G.freeShots, onBeat: G.onBeat, kills: G.kills, score: p.score };
}
let tutSuggest = null;
function finishTutorial(cleared) {
  const p = G.perf, c = p.counts;
  store.set('tutorialDone', true);
  ACH.recordRun({ kind: 'tutorial', songId: G.song.id, diff: G.diff, kills: G.kills, rampages: p.rampages, maxCombo: p.maxCombo }, S.prog);
  ACH.flag('tutorial', S.prog);
  showHeldAch('tutAch');
  // the taps at full speed tell us whether this device's timing still runs early or late
  const d = [...G.tutDt].sort((a, b) => a - b), med = d.length >= 6 ? d[Math.floor(d.length / 2)] * 1000 : null;
  tutSuggest = med != null && Math.abs(med) >= 12 ? clamp(Math.round((S.offset + med) / 5) * 5, -150, 150) : null;
  G.tutStats = `Dodges ${p.dodges}/${p.dodgeTotal} · Perfect ${c.perfect} · Great ${c.great} · Good ${c.good} · Miss ${c.miss}`;
  G.tutMsg = med == null ? 'Not enough taps at full speed to judge your timing. If it felt off, nudge the slider or redo the tap test.'
    : Math.abs(med) < 12 ? `Your taps averaged ${Math.abs(Math.round(med))} ms ${med < 0 ? 'early' : 'late'}: that's spot on. You're ready.`
    : `Your taps averaged ${Math.abs(Math.round(med))} ms ${med < 0 ? 'early' : 'late'}. We suggest an offset of ${tutSuggest > 0 ? '+' : ''}${tutSuggest} ms.`;
  showTutCal();
  debug.lastResult = { tutorial: true, counts: { ...c }, rampages: p.rampages, medianMs: med, suggest: tutSuggest, lessons: [...G.lessDone] };
}
function showTutCal() {
  $('tutCalStats').textContent = G?.tutStats || ''; $('tutCalMsg').textContent = G?.tutMsg || '';
  $('tutOff').value = S.offset; $('tutOffV').textContent = (S.offset > 0 ? '+' : '') + S.offset + ' ms';
  $('tutCalApply').style.display = tutSuggest != null && tutSuggest !== S.offset ? '' : 'none';
  $('tutCalApply').textContent = tutSuggest != null ? `Use suggestion (${tutSuggest > 0 ? '+' : ''}${tutSuggest} ms)` : '';
  show('tutCal'); mode = 'results';
}
function setOffset(v) { S.offset = clamp(Math.round(v), -150, 150); store.set('offset', S.offset); snapshot(); }
$('tutOff').addEventListener('input', () => { setOffset(+$('tutOff').value); $('tutOffV').textContent = (S.offset > 0 ? '+' : '') + S.offset + ' ms'; });
$('tutCalApply').addEventListener('click', () => { setOffset(tutSuggest); showTutCal(); });
$('tutCalRerun').addEventListener('click', () => { cal.back = 'tutCal'; startCalib(); });
$('tutCalRetry').addEventListener('click', () => startTutorial());
$('tutCalGo').addEventListener('click', () => { store.set('onboarded', true); show('menu'); });

// ---------------------------------------------------------------- main loop
let lastFrame = performance.now(), menuT = 0;
// title art: the DEADBEAT wordmark on the splash and menu, and the startup sting (src/title.js)
const LOGO = buildLogo(), title = new Title(LOGO);
for (const cv of document.querySelectorAll('.logoCv')) title.attach(cv);
let ending = null; // the death or victory screen while it plays (src/endings.js)
let sting = null, stingEnd = -1e9; // a tap that skips the sting must not also start the game
const fpsAcc = new Float32Array(120); let fpsI = 0, fpsSum = 0, fpsN = 0;
const work = { world: 0, post: 0, hud: 0, step: 0, total: 0 }; // what the last frame spent in game code (ms)
let previousStamp;
function frame(stamp) {
  const now = performance.now();
  requestAnimationFrame(frame);
  const gap = now - lastFrame, dt = Math.min(0.05, gap / 1000); lastFrame = now;
  const interval=previousStamp==null?gap:stamp-previousStamp; previousStamp=stamp;
  if (upright.matches) {
    if (!gameEl.inert || (mode==='play'&&!G?.finished) || (mode==='calib'&&!heldCal)) orient();
    Q.since=now;Q.acc=Q.n=Q.slow=Q.busy=0;return;
  }
  const elapsed=Math.min(.25,Math.max(0,interval*.001));
  fpsSum += elapsed - fpsAcc[fpsI]; fpsAcc[fpsI] = elapsed; fpsI = (fpsI + 1) % 120; fpsN = Math.min(120, fpsN + 1); governor(interval,work.total,now); debug.fps = fpsN / fpsSum;
  mon.frame(gap, work, mode === 'play' && G && !G.finished ? { t: G.st, sec: G.section, rampage: G.perf.rampage, parts: world.parts.length } : null);
  work.total = work.step = work.world = work.post = work.hud = 0;
  pollPads();
  if (finalBeat.open) {
    finalBeat.draw(now);
    if (!ending) return;
  }
  if (sting || mode==='menu' || mode==='splash' || mode==='loading' || mode==='settings' || mode==='results') {
    const host = sting ? (sting.state==='gate' ? sting.root : null) : document.querySelector('.ov.on');
    const beat=title.beatOf(audio.eng, now);
    menuScene(host, now, beat, options.reduce);
    if (!finalBeat.open && host?.classList.contains('fbWon')) finalBeat.draw(now,beat);
  }
  if (sting) { const first = !sting.warm; sting.warm = true; sting.frame(now); if (sting && sting.opaque && !first) return; } // the world is hidden: draw nothing else
  if (ending) { ending.frame(now); if (ending && ending.opaque) return; } // death / victory screen covers everything
  // The painted front end is opaque. Avoid drawing the entire combat scene underneath it.
  if ((mode==='menu'||mode==='splash'||mode==='settings') && !ending) {
    if(world.camMode!=='menu')toMenuWorld();
    return;
  }
  if (mode === 'vcal') { drawVcal(now); return; } // opaque timing lane
  const t0 = performance.now();
  if (mode === 'play' && G) step(now, dt);
  else if (mode === 'intro') {
    introT += dt; world.introK = Math.min(1, introT / introDur);
    world.update(dt, 0, { intensity: 0.2 });
    if (introT >= introDur) beginSong();
  } else if (mode !== 'paused') { menuT += dt; if (world.camMode !== 'menu') toMenuWorld(); world.update(dt, 0, { intensity: 0.2 }); }
  // Rampage look: CSS filter on the world layer only — the blood layer above keeps its colour
  const ra = G && (mode === 'play' || mode === 'paused') ? G.rampAmt : 0;
  world.rampage = ra;
  if (!post) { const f = ra > 0.01 ? `grayscale(${ra.toFixed(2)}) contrast(${(1 + ra * 0.105).toFixed(2)}) brightness(${(1 + ra * 0.13).toFixed(2)})` : 'none'; if (f !== lastFilter) worldCv.style.filter = lastFilter = f; }
  if (mon.on && mode === 'play' && !world.prof) world.prof = {}; // per-part world timings, so a hitch says which part
  world.reduce=options.reduce;
  if(world.reduce){
    world.flash=Math.min(.055,world.flash);world.lightning=0;world.muzLight=0;
    world.guns.L.flash=Math.min(.16,world.guns.L.flash);world.guns.R.flash=Math.min(.16,world.guns.R.flash);
    if(world.boss)world.boss.hitFlash=Math.min(.08,world.boss.hitFlash);
    if(G)G.rampPulse=0;
  }
  const t1 = performance.now(); drawWorld(world,mode==="play"||mode==="paused"?G?.evade:null); const t1b = performance.now(); if (post) {const look=world.look();look.pulse=ra>0?G.rampPulse||0:0;post.render(worldCv,fgCv,look);} const t2 = performance.now(); drawHud(now);
  const t3 = performance.now();
  work.step = t1 - t0; work.world = t1b - t1; work.wparts = world.last; work.post = t2 - t1b; work.hud = t3 - t2; work.total = t3 - t0;
  if (mon.on) mon.draw({ js: debug.tJs = lerp(debug.tJs || 0, work.total, 0.1), world: debug.tDraw || 0, post: debug.tPost || 0, hud: debug.tHud || 0, q: (post ? 'HD ' : 'flat ') + QNAMES[Q.level], res: `${world.W}x${world.H}>${post ? postCv.width + 'x' + postCv.height : W + 'x' + H}` });
  debug.tDraw = lerp(debug.tDraw || 0, t1b - t1, 0.05); debug.tPost = lerp(debug.tPost || 0, t2 - t1b, 0.05);
  debug.tWorld = lerp(debug.tWorld || 0, t2 - t1, 0.05); debug.tHud = lerp(debug.tHud || 0, t3 - t2, 0.05);
}

// Visual song clock. The audio clock drives all timing, but on iOS it advances in audio-buffer-sized steps, so reading it
// raw each frame makes the markers and the camera judder even at a steady 60 fps. Here it is extrapolated by the frame
// time and pulled gently toward the audio clock; a real jump (pause, rewind, a long hitch) snaps straight to it.
// Taps are still judged against the raw audio clock.
let lastFilter = 'none';
function visualClock(raw, now) {
  const V = G.vis, rate = audio.eng.rate || 1;
  if (!V || now - V.at > 100) { G.vis = { t: raw, at: now }; return raw; }
  const pred = V.t + (now - V.at) / 1000 * rate, err = raw - pred;
  mon.jit = lerp(mon.jit, Math.abs(err) * 1000, 0.05);
  V.t = Math.abs(err) > 0.04 ? raw : pred + err * 0.12; V.at = now;
  return V.t;
}

function step(now, dt) {
  const p = G.perf;
  const st = visualClock(audio.eng.songTime(now), now);
  if (G.finished) { if(G.evade)G.evade.age+=dt; world.update(dt * 0.4, G.st + dt * 0.4, { intensity: 0 }); G.st += dt * 0.4; G.rampAmt = Math.max(0, G.rampAmt - dt * 2); return; }
  G.st = st;
  const ti = st - S.offset / 1000 * G.speed;
  // autoplay (demo + automated tests)
  const ap = G.demo ? 'demo' : debug.autoplay;
  if (ap) {
    for (let i = p.cursor; i < p.notes.length; i++) {
      const n = p.notes[i]; if (n.t > ti + 0.02) break;
      if (n.judged || n.kind === 'tail') continue; // autoplay keeps holds held until their tails complete them
      if (ap === 'miss') continue;
      if (ap === 'demo' || ap === 'perfect') { if (ti >= n.t) {
        const at = n.t + (ap === 'demo' ? (Math.random() - 0.5) * 0.03 : 0);
        if(n.kind==='dodge'){const r=p.dodge(n.dir,at);if(r)handleJudge(r);}
        else {const r = p.fire(n.side, at); handleShot(n.side, r, n.t);}
      } }
    }
    if ((!G.tut || lessonKind() === 'rage') && (ap === 'demo' || ap === 'perfect') && !debug.holdRampage && p.rampageReady && (p.combo >= 30 || p.health < 40)) activateRampage();
  }
  // gameplay rules tick
  for (const ev of p.update(ti)) {
    if (ev.type === 'miss' || ev.holdDone) handleJudge(ev);
    else if (ev.type === 'tick') autoFire(ev.side, ev.t);
    if (ev.type === 'rampageEnd') { audio.eng.rampageCue(false); audio.eng.setRampage(false); G.rampEndFx = now; }
  }
  if (G.free) { // no chart, no damage: Rage refills over time, demons keep coming
    if (!p.rampage) p.meter = Math.min(100, p.meter + dt * 9);
    freeSpawn(st);
    for (const side of ['L', 'R']) { // a held trigger fires full auto on every 16th, like a hold note
      const h = G.freeHold[side]; if (!h || st < h.next) continue;
      h.next = Math.max(h.next + G.beat / 4, st - 0.05); freeAuto(side, st);
    }
  }
  if (G.tut) { // Training uses real phrase rewards and keeps the player alive.
    p.health = Math.max(p.health, 40); p.failed = false;
    if (tutorialStep(p, st, now)) return; // a missed training phrase has rewound
    const bar = barAt(st);
    // no prompts ahead of the lessons (the slow-motion card explains each one); only a nudge to keep firing in Rampage
    const seg = !G.short && TUT.find((x) => bar >= x.from && bar <= x.to);
    G.tip = !G.les && seg?.rage && p.rampage ? 'RAMPAGE! Keep firing!' : null;
    if (!G.short && !G.les && !p.rampages && !p.rampageReady && G.chargeId != null) {
      const ph = p.phrases[G.chargeId];
      if (ph.failed) G.tip = 'Phrase broken. Try all 4 again.';
      else if (!ph.done && ph.judged) G.tip = 'RAGE PHRASE   ' + ph.judged + ' / ' + ph.total + '     ·     Hit every flame';
      else if (ph.done) G.tip = 'Finish one more phrase to fill the meter';
      else if (G.chargeRetry) G.tip = 'Try again. Hit every flaming note.';
    }
  }
  if (p.failed && !G.finished) failRun();
  if (!G.finished) audio.eng.lifeTick?.(G.free ? 1 : p.health / RULES.maxHealth); // low health: muffle + heartbeat
  // telegraphs: each demon rears up one beat before the note that will strike it
  for (const e of world.enemies) {
    if (e.dying || !e.notes) continue;
    const nid = e.notes.find((id) => !G.byId.get(id).judged);
    e.windT = nid == null ? null : G.byId.get(nid).t; e.beat = G.beat;
  }
  if (world.boss?.alive) { // the boss telegraphs its next attack: rears up toward that side one beat before it lands
    while (G.tellIdx < G.bossAttacks.length && G.byId.get(G.bossAttacks[G.tellIdx]).judged) G.tellIdx++;
    const a = G.tellIdx < G.bossAttacks.length ? G.byId.get(G.bossAttacks[G.tellIdx]) : null, b = world.boss;
    b.windT = a ? a.t : null; b.windDir = a && !a.both ? (a.side === 'L' ? -1 : 1) : 0; b.beat = G.beat;
    if (a && st >= a.t - G.beat && G.toldId !== a.id) { G.toldId = a.id; audio.eng.bossCue?.('tell', st); }
    if (G.bossPhase === 1 && st >= barTime(bossPhaseBar())) { // halfway through the finale: phase II
      G.bossPhase = 2; b.enraged = true; world.flash = 0.8; world.flashColor = '255,40,20'; world.cam.shake = 2.5;
      audio.eng.roar(); audio.eng.bossCue?.('phase', st); mon.mark('boss phase II');
      G.sectionFlash = { name: 'PHASE II · ENRAGED', t: now, boss: true };
    }
  }
  // drums drive the world (camera bob, flashes, cracking pillars)
  const evs = songEvents.drums;
  while (G.drumIdx < evs.length && evs[G.drumIdx].t <= st) {
    const ty = evs[G.drumIdx++].type; world.onDrum(ty, st);
    if (p.rampage && (ty === 'k' || ty === 's' || ty === 'c')) { G.rampPulse = ty === 'k' ? Math.max(G.rampPulse || 0, 0.7) : 1; world.cam.shake = Math.max(world.cam.shake, ty === 'k' ? 0.5 : 0.9); }
  }
  G.rampPulse = Math.max(0, (G.rampPulse || 0) - dt * 7);
  // choreographed enemy spawns
  while (G.planIdx < G.plan.length && G.plan[G.planIdx].first - 2.4 <= st) world.spawnEnemy(G.plan[G.planIdx++], st);
  // sections
  const sec = sectionAtTime(Math.max(0, st));
  if (sec.key !== G.section) {
    G.section = sec.key; G.sectionFlash = { name: sec.name, t: now };
    if (sec.key === 'finale') { world.rupture(); mon.mark('finale'); }
  }
  if (!G.bossSpawned && (!G.training?.partial||G.training.key==="finale") && !G.free && !G.tut && st >= stepTime((bossBar() - 1.6) * 16)) {
    G.bossSpawned = true;
    const bossHp = Math.max(1, G.bossNotes.length);
    world.spawnBoss(st, bossHp); audio.eng.roar(); audio.eng.bossCue?.('enter', st); mon.mark('boss appears');
    G.sectionFlash = { name: G.boss.name.toUpperCase(), t: now, boss: true };
  }
  const intensity = { count: 0.1, intro: 0.25, verse: 0.45, chorus: 0.8, breakdown: 0.7, solo: 0.6, bridge: 0.65, finale: 1, outro: 0.5 }[sec.key] + Math.min(0.3, p.combo / 200) + (p.rampage ? 0.3 : 0);
  G.rate = audio.eng.rate;
  advanceDodge(G,world,audio.eng,ti,dt);
  world.update(dt * G.rate, st, { intensity });
  G.rampAmt = clamp(G.rampAmt + (p.rampage ? dt / 0.35 : -dt / 0.6), 0, 1);
  // UI decays
  G.crossPulse = Math.max(0, G.crossPulse - dt * 6); G.comboPop = Math.max(0, G.comboPop - dt * 5);
  G.regenGlow = Math.max(0, G.regenGlow - dt * 2.5); G.regenBroken = Math.max(0, G.regenBroken - dt * 1.2);
  const rc = p.rampage ? 'live' : p.rampageReady ? 'ready' : '';
  if (rc !== G.rampCls) $('rampBtn').className = G.rampCls = rc;
  // Rampage waiting: remind by ear every few seconds (softer after the first call)
  if (p.rampageReady && !p.rampage && !G.finished) {
    if (!G.readyT) G.readyT = now;
    if (!G.readyCueT || now - G.readyCueT > 4500) { audio.eng.readyCue(!G.readyCueT); G.readyCueT = now; }
  } else { G.readyT = 0; G.readyCueT = 0; }
  // points gained recently, shown under the score
  if (p.score !== G.lastScore) { const d = p.score - (G.lastScore || 0); if (d > 0) { G.gain = (now - (G.gainT || 0) < 120 ? G.gain : 0) + d; G.gainT = now; } G.lastScore = p.score; }
  // The track is complete: once the last note has been played (or its window has passed) and the run is alive, the boss
  // dies. Cinematic: it convulses with explosions across its body for a beat and a bit, then bursts and collapses.
  if (G.bossSpawned && !G.bossResult && !G.failT && world.boss?.alive && (st >= G.lastT + 0.18 || p.cursor >= p.notes.length && st >= G.lastT - 0.1)) bossDeath(st, now);
  if (G.bossBurstAt && st >= G.bossBurstAt) { // the final burst
    G.bossBurstAt = 0; audio.eng.explode(2.4); audio.eng.roar(); audio.eng.bossCue?.('defeat', st); mon.mark('boss burst');
    G.sectionFlash = { name: G.boss.name.toUpperCase() + ' DESTROYED', t: now, boss: true };
  }
  if (G.kind === 'crusade') {
    CR.dist = CR.metres + legMetres(G.song.bpm, st);
    if (!CR.nextP && st > 4) preloadNext(); // fetch and decode the next song while this one plays
    if (st >= G.endT) { nextLeg(now); return; }
  }
  if (st >= G.endT && !G.finished) { if(G.training?.loop)repeatPractice();else if(G.training||G.free||G.tut)finish(true);else winRun(); }
  if (G.tut && st >= barTime(G.short?DRILL_END:TUT_END) && !G.finished) { G.finished = true; audio.eng.fadeOut?.(1.2); setTimeout(() => finish(true), 1300); }
}

// ================================================================= HUD
const FONT = (px, f = 'Oswald') => `${f === 'gothic' ? '' : '700 '}${Math.round(px)}px ${f === 'gothic' ? "'Pirata One', serif" : "Oswald, 'Arial Narrow', sans-serif"}`;
const COL = { L: '#ffae1a', Lg: '255,174,26', R: '#2ee6ff', Rg: '46,230,255', B: '#ff3df2', Bg: '255,61,242', ember: '#ff6a1a', teal: '#25d6b4', gold: '#ffc23a' };
const SOCK = 5.2; // marker sockets sit this many U either side of the crosshair

debug.hudBench = (n = 200) => { const t0 = performance.now(); let now = performance.now(); for (let i = 0; i < n; i++) { now += 16.7; drawHud(now); } return (performance.now() - t0) / n; };
function drawHud(now) {
  const c = hud;
  c.clearRect(0, 0, W, H);
  if (mode !== 'play' && mode !== 'paused' || !G) return;
  const p = G.perf, st = G.st;
  const cx = W / 2, cy = H * 0.46;
  const {top:safeTop,side:safeSide} = hudLayout();
  const A = hudSet();

  // low health: red pulse at the edges (a baked vignette; only its alpha changes)
  const hp = p.health / RULES.maxHealth;
  if (hp < 0.35 && !G.finished) {
    c.globalAlpha = clamp((0.35 - hp) * 1.6 * (0.6 + Math.sin(now / 130) * 0.4), 0, 1); c.drawImage(A.vignette, 0, 0, W, H); c.globalAlpha = 1;
  }
  // claw slashes when a miss lets a demon strike
  for (const s of G.slashes) {
    const k = (now - s.t) / 450; if (k > 1) continue;
    c.save(); c.translate(W * s.x, H * 0.5); c.rotate(s.a + 0.6);
    c.strokeStyle = `rgba(200,0,10,${1 - k})`; c.lineWidth = U * 1.2; c.lineCap = 'round';
    for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * U * 5, -H * 0.3 * Math.min(1, k * 4)); c.lineTo(i * U * 5 + U * 3, H * 0.3 * Math.min(1, k * 4)); c.stroke(); }
    c.restore();
  }
  G.slashes = G.slashes.filter((s) => now - s.t < 450);
  if(G.rampFx && now-G.rampFx<840 && p.rampage) {
    const age=clamp((now-G.rampFx)/840,0,1);
    const k=1-(1-age)**3;
    c.save();c.translate(cx,cy);
    c.globalAlpha=(options.reduce?.1:1)*(1-age);c.strokeStyle='#ff4927';c.lineWidth=U*(2.6-2*k);
    // Split the pressure wave at the judgement lane.
    for(const a of [0,Math.PI]){
      c.beginPath();c.arc(0,0,U*(9+65*k),a+.21,a+Math.PI-.21);c.stroke();
    }
    c.restore();stamp(c,cx,H*.251,U,age);
  }
  if (p.rampageReady && !p.rampage && !G.finished) { // pulsing ember glow up the screen edges while Rampage waits
    c.globalAlpha = 0.22 + Math.sin(now / 110) * 0.12;
    c.drawImage(A.edge.L, 0, 0, W * 0.09, H); c.drawImage(A.edge.R, W * 0.91, 0, W * 0.09, H); c.globalAlpha = 1;
  }
  if (G.rampAmt > 0.01) drawRampageBorder(c, G.rampAmt, now, p.rampage ? p.rampageRemaining(st) : 0);
  if (G.tut && G.les && !G.les.caught) drawLessonBack(c, cx, cy, now);
  drawThreat(c,G,W,H);
  if (G.free) drawFree(c, p, cx, safeTop, safeSide, now);
  else {
    drawLane(c, cx, cy, A);
    drawCrest(c, p, cx, safeTop, now);
    drawStreak(c, p, now, A);
    drawScore(c, p, safeTop, safeSide, now);
  }
  if (G.tip && !(p.rampage && now-G.rampFx<840)) drawTip(c, G.tip, cx, p.rampage ? Math.max(H*.26,safeTop+U*21.5) : H*.2, now);
  if (G.tut) drawLessonFront(c, p, cx, cy, st, now);
  drawBottom(c, p, now, st, A);
  if (G.legFlash) drawLegFlash(c, now); else if (!G.tut && !(p.rampage && now-G.rampFx<840)) drawSectionFlash(c, now); // a new crusade song's title stands in for its first section name
  drawCrosshair(c, cx, cy, now, st);
  drawIndicators(c, p, cx, cy, st, now);
  drawJudgement(c, cx, cy, now);
  if (G.downMsg && now - G.downMsg < 2200) { // No Fail / Practice: health just ran out
    const k = (now - G.downMsg) / 2200;
    c.font = FONT(U * 3.2); c.textAlign = 'center'; c.textBaseline = 'bottom';
    c.fillStyle = `rgba(255,120,110,${Math.min(1, (1 - k) * 3)})`; c.fillText("YOU'D BE SILENCED · PLAYING ON", cx, H * 0.3);
  }
  if (G.countIn && now < G.countIn.end) drawCountIn(c, cx, cy, now);
}
// After a pause the music rewinds; the frozen game counts the player back in.
function drawCountIn(c, cx, cy, now) {
  const left = (G.countIn.end - now) / 1000, n = Math.ceil(left), f = left - Math.floor(left); // f: 1 → 0 within each second
  c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, 0, W, H);
  c.font = FONT(U * 3.6, 'gothic'); c.fillStyle = COL.gold; c.fillText('GET READY', cx, cy - U * 29); // above the lane, so the incoming notes stay clear
  const sc = 1 + f * 0.35;
  c.font = FONT(U * 13 * sc, 'gothic'); c.lineWidth = U * 1.2; c.strokeStyle = '#000'; c.globalAlpha = Math.min(1, 0.4 + f);
  c.strokeText(String(n), cx, cy - U * 18); c.fillStyle = '#fff'; c.fillText(String(n), cx, cy - U * 18);
  c.restore();
}

function drawFree(c, p, cx, top, side, now) {
  shade(c);
  c.textAlign = 'center'; c.textBaseline = 'top';
  c.font = FONT(U * 3.4); c.fillStyle = COL.gold; c.fillText('FREE PLAY', cx, top);
  c.font = FONT(U * 2.4); c.fillStyle = '#e8dcc8'; c.fillText(G.song.title.toUpperCase(), cx, top + U * 4.2);
  c.textAlign = 'left'; c.font = FONT(U * 3.4); c.fillStyle = '#fff';
  const sy=Math.max(hudLayout().below,top+U*9);
  c.fillText(`${G.kills} slain`, side, sy);
  c.fillStyle = '#c8bca8'; c.font = FONT(U * 2.4);
  c.fillText(G.freeShots ? `${Math.round(G.onBeat / G.freeShots * 100)}% on the beat` : 'Fire any time', side, sy + U * 4);
  c.textAlign = 'right'; c.font = FONT(U * 3.4); c.fillStyle = '#fff'; c.fillText(NF.format(p.score), W - side, top);
  noShade(c);
}
// ---- tutorial bullet-time coaching
function lessonKind() { return G.les ? G.lessons[G.les.i].kind : null; }
function drawLessonBack(c, cx, cy, now) { // dim the world, light up the half (or halves) to tap
  const kind = lessonKind(), pulse = 0.5 + Math.sin(now / 160) * 0.5, k = Math.min(1, (now - G.les.t0) / 300);
  c.fillStyle = `rgba(0,0,0,${0.5 * k})`; c.fillRect(0, 0, W, H);
  const n = G.les.note;
  const sides = kind === 'rage' || kind === 'B' ? ['L', 'R'] : [kind==='dodge'?n.dir:n.side];
  for (const sd of sides) {
    const x0 = sd === 'L' ? 0 : W / 2, rgb = kind==='dodge'?'89,255,185':kind === 'rage' ? '255,50,30' : kind === 'B' ? COL.Bg : sd === 'L' ? COL.Lg : COL.Rg;
    const g = c.createLinearGradient(sd === 'L' ? 0 : W, 0, W / 2, 0);
    g.addColorStop(0, `rgba(${rgb},${(0.28 + pulse * 0.14) * k})`); g.addColorStop(1, `rgba(${rgb},${0.05 * k})`);
    c.fillStyle = g; c.fillRect(x0, 0, W / 2, H);
    // Side rails and machined corner brackets leave the incoming markers clear.
    const edge = sd === 'L' ? 0 : W, step = sd === 'L' ? U : -U;
    c.fillStyle = `rgba(${rgb},${0.88 * k})`;
    c.fillRect(edge, H*.12, step*.9, H*.76);
    for (const y of [H*.12, H*.88]) {
      c.fillRect(edge, y, step*10, U*.55);
      c.fillRect(edge, y+U, step*5, U*.35);
    }
    // the finger: a ripple where to tap, or arrows for the Rampage swipe
    const fx = x0 + W / 4, fy = H * 0.735;
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
    if(kind==='dodge') {
      const dir=sd==='L'?-1:1, t=((now-G.les.t0)/1050)%1;
      c.globalAlpha=k;c.fillStyle='#061418';c.fillRect(fx-17*U,fy-4*U,34*U,8*U);
      c.fillStyle='#83ffd0';c.font=FONT(U*4);c.fillText('SWIPE '+(dir<0?'LEFT':'RIGHT'),fx,fy);
      c.fillRect(fx-13*U,fy+7*U,26*U,.43*U);
      c.fillStyle='#fff';c.beginPath();c.arc(fx+dir*U*(t*26-13),fy+7*U,U*1.7,0,TAU);c.fill();
    } else if (kind === 'rage') {
      const off = Math.sin(now / 220) * U * 4;
      c.fillStyle = `rgba(255,255,255,${k})`; c.font = FONT(U * 7);
      c.fillText('▲', fx, fy - U * 7 - Math.abs(off)); c.fillText('▼', fx, fy + U * 7 + Math.abs(off));
      c.font = FONT(U * 3.6); c.fillText('SWIPE', fx, fy);
    } else {
      for (let i = 0; i < 2; i++) { const q = ((now / 900) + i / 2) % 1; c.strokeStyle = `rgba(255,255,255,${(1 - q) * k})`; c.lineWidth = U * 0.5; c.beginPath(); c.arc(fx, fy, U * (2 + q * 7), 0, TAU); c.stroke(); }
      c.fillStyle = `rgba(255,255,255,${k})`; c.beginPath(); c.arc(fx, fy, U * 1.8, 0, TAU); c.fill();
      c.font = FONT(U * 3.8);
      const action = kind === 'H' ? 'HOLD' : 'TAP';
      c.fillStyle = '#0a0809'; c.fillRect(fx-U*12, fy+U*4.7, U*24, U*6);
      c.fillStyle = `rgb(${rgb})`; c.fillText(action + (sd === 'L' ? ' LEFT' : ' RIGHT'), fx, fy+U*7.7, U*22);
    }
    c.restore();
  }
}
function drawLessonFront(c, p, cx, cy, st, now) {
  const fb = G.lesFb && now - G.lesFb.t < 1400 ? G.lesFb : null;
  const coach = G.coach && now - G.coach.t < 1300 ? G.coach : null;
  c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
  if (G.les && !G.les.caught) {
    const L = G.lessons[G.les.i], k = Math.min(1, (now - G.les.t0) / 250);
    const bw = Math.min(W * .9, U*88), bh = U*20, by = H*.115;
    c.globalAlpha = k;
    trainingPlate(c,cx,by,bw,bh,L.col);
    c.fillStyle='#e6c28a'; c.font=FONT(U*2.55);
    c.fillText(`DRILL  0${G.les.i+1} / 0${G.lessons.length}     ·     SLOW MOTION`,cx,by+U*3.4);
    c.font=FONT(U*5.1); c.fillStyle=L.col; c.fillText(L.title,cx,by+U*9.1,bw-U*9);
    c.font=FONT(U*3.55); c.fillStyle='#fff2df';
    let instruction = L.lines[0];
    if (L.kind === 'charge') {
      instruction = G.chargeRetry ? 'A miss breaks the phrase. Hit all 4 again.' :
        G.chargeId === 1 ? 'Hit all 4 to fill the Rage meter' : instruction;
    }
    c.fillText(instruction,cx,by+U*15,bw-U*6);
    for(let i=0;i<G.lessons.length;i++){
      c.fillStyle = i===G.les.i ? L.col : i<G.les.i ? '#c39b66' : '#59392d';
      c.fillRect(cx+(i-G.lessons.length*.5)*U*5,by+bh-U*1.45,U*4,U*.7);
    }
    const n = G.les.note;
    if (n) {
      // a pointer from the card to the incoming marker
      const lead = G.d.lead, sock = U * SOCK, D = W / 2 - sock - U * 2, sg = (n.kind==='dodge'?n.dir==='R':n.side==='L') ? -1 : 1;
      const kk = clamp((n.t - st - vshift()) / lead, -0.15, 1), mx = cx + sg * (sock + kk * D);
      c.strokeStyle = L.col; c.lineWidth = Math.max(2, U * 0.35); c.setLineDash([U, U * 0.8]);
      c.beginPath(); c.moveTo(cx + sg * bw * 0.25, by + bh); c.lineTo(mx, cy - U * 4.5); c.stroke(); c.setLineDash([]);
      if (n.both) { c.beginPath(); c.moveTo(cx - sg * bw * 0.25, by + bh); c.lineTo(cx - (mx - cx), cy - U * 4.5); c.setLineDash([U, U * 0.8]); c.stroke(); c.setLineDash([]); }
      // the socket it is heading for, ringed
      for (const s2 of n.both ? [-1, 1] : [sg]) {
        c.strokeStyle = `rgba(255,236,170,${0.6 + Math.sin(now / 120) * 0.4})`; c.lineWidth = U * 0.5;
        c.beginPath(); c.arc(cx + s2 * sock, cy, U * 3.6, 0, TAU); c.stroke();
      }
      drawGauge(c, cx, cy + U * 10, st - S.offset / 1000 - n.t, now);
    }
    c.globalAlpha = 1;
  }
  const okMsg = { dodge:'Clear! Watch for the next bolt', rage: 'RAMPAGE! The world turns grey, the blood stays red', H: 'Held all the way! That\'s full auto' };
  const msg = coach ? [coach.msg, '#ffb020'] : G.les?.caught ? ['Keep holding…', '#fff0a0'] : fb ? (fb.ok ? [okMsg[fb.kind] || 'Nailed it! Full speed again', '#fff0a0'] : [fb.kind === 'H' ? 'Let go too early. Hold until the bar runs out' : 'Missed. The next one will slow down again', '#ff5a5a']) : null;
  if (msg) {
    c.font = FONT(U * 3.4); c.fillStyle = 'rgba(8,4,6,0.85)';
    const w = Math.min(W*.92,c.measureText(msg[0]).width + U*7); trainingPlate(c,cx,H*.66-U*3.4,w,U*6.8,msg[1]);
    c.fillStyle = msg[1]; c.fillText(msg[0], cx, H * 0.66, w-U*4);
  }
  c.restore();
}
// Timing gauge: where the press would land right now, against the Perfect / Great / Good windows.
function drawGauge(c, x, y, d, now) {
  const w = G.d.win, span = w.good * 1.8, gw = Math.min(W * 0.5, U * 52), gh = U * 2.4;
  const X = (v) => x + clamp(v / span, -1, 1) * gw / 2;
  c.fillStyle = 'rgba(8,4,6,0.85)'; c.fillRect(x - gw / 2 - U, y - gh / 2 - U * 3.4, gw + U * 2, gh + U * 7.6);
  c.fillStyle = 'rgba(70,70,70,0.9)'; c.fillRect(x - gw / 2, y - gh / 2, gw, gh);
  c.fillStyle = 'rgba(210,210,210,0.85)'; c.fillRect(X(-w.good), y - gh / 2, X(w.good) - X(-w.good), gh);
  c.fillStyle = 'rgba(46,200,255,0.95)'; c.fillRect(X(-w.great), y - gh / 2, X(w.great) - X(-w.great), gh);
  c.fillStyle = '#ffd040'; c.fillRect(X(-w.perfect), y - gh / 2, X(w.perfect) - X(-w.perfect), gh);
  c.font = FONT(U * 1.8); c.fillStyle = '#ccc'; c.textAlign = 'left'; c.fillText('EARLY', x - gw / 2, y + gh / 2 + U * 1.8);
  c.textAlign = 'right'; c.fillText('LATE', x + gw / 2, y + gh / 2 + U * 1.8);
  c.textAlign = 'center'; c.fillStyle = '#7fe0ff'; c.fillText('GREAT', X(-(w.perfect + w.great) / 2), y + gh / 2 + U * 1.8); c.fillText('GREAT', X((w.perfect + w.great) / 2), y + gh / 2 + U * 1.8);
  c.fillStyle = '#ffd040'; c.fillText('PERFECT', x, y - gh / 2 - U * 1.6);
  const inP = Math.abs(d) <= w.perfect;
  const nx = X(d);
  c.fillStyle = inP ? '#fff' : d < -w.good ? 'rgba(255,255,255,0.6)' : '#fff';
  c.beginPath(); c.moveTo(nx, y - gh / 2 - U * 0.4); c.lineTo(nx - U * 1.1, y - gh / 2 - U * 2); c.lineTo(nx + U * 1.1, y - gh / 2 - U * 2); c.closePath(); c.fill();
  c.fillRect(nx - U * 0.25, y - gh / 2, U * 0.5, gh);
  if (inP) { c.font = FONT(U * 8, 'gothic'); c.fillStyle = `rgba(255,240,160,${0.7 + Math.sin(now / 50) * 0.3})`; c.fillText('NOW!', x, y + U * 8.5); }
}
function trainingPlate(c,cx,y,w,h,accent) {
  const l=cx-w/2, r=l+w, d=U*1.6;
  c.beginPath(); c.moveTo(l+d,y); c.lineTo(r-d,y); c.lineTo(r,y+d);
  c.lineTo(r,y+h-d); c.lineTo(r-d,y+h); c.lineTo(l+d,y+h);
  c.lineTo(l,y+h-d); c.lineTo(l,y+d); c.closePath();
  c.fillStyle='rgba(15,10,12,.97)'; c.fill();
  c.strokeStyle='#aa7c46'; c.lineWidth=U*.32; c.stroke();
  c.fillStyle=accent; c.fillRect(l,y+d,U*.85,h-d*2); c.fillRect(r-U*.85,y+d,U*.85,h-d*2);
}
function drawTip(c, text, cx, y, now) {
  c.save(); c.font = FONT(U*3.55); c.textAlign='center'; c.textBaseline='middle';
  const w=Math.min(W*.9,c.measureText(text).width+U*10);
  trainingPlate(c,cx,y-U*3.8,w,U*7.6,'#ed572b');
  c.fillStyle='#ffefd6'; c.fillText(text,cx,y,w-U*5); c.restore();
}

// Pre-render the equipped flame palette once for the outer corner flares.
let FIRE = null; // Rampage fire frames, set when a run starts
// Bake the fade where the corner flames meet the judgement lane.
function fireRot(F) {
  if (F.rot) return F.rot;
  const turn = (fr, sign) => {
    const cv=document.createElement('canvas');cv.width=fr.height;cv.height=fr.width;
    const x=cv.getContext('2d');
    x.translate(sign>0?fr.height:0,sign>0?0:fr.width);x.rotate(sign*Math.PI/2);
    x.drawImage(fr,0,0);
    const mask=x.createLinearGradient(0,0,fr.width,0);
    mask.addColorStop(0,'transparent');mask.addColorStop(.25,'#fff');
    mask.addColorStop(.75,'#fff');mask.addColorStop(1,'transparent');
    x.globalCompositeOperation='destination-in';x.fillStyle=mask;x.fillRect(0,0,fr.width,fr.height);
    return cv;
  };
  return (F.rot={r90:F.map(f=>turn(f,1)),r270:F.map(f=>turn(f,-1))});
}
// Phrase extensions enlarge the displayed interval. Miss drain still consumes it.
function rageSpan(p){
  return Math.max(RULES.rampageDuration,p.rampageEnd-p.rampageStart);
}
function drawRampageBorder(c,amt,now,left){
  const F=FIRE||(FIRE=fireFrames()),rot=fireRot(F);
  const pulse=G.rampPulse||0,beat=stepAt(G.st)/4,phase=beat-Math.floor(beat);
  const ix=Math.floor(now/68)%F.length,accent=F.style.ember;
  const heat=U*(8+pulse*3),len=H*.44;
  c.save();
  c.globalCompositeOperation='lighter';c.globalAlpha=amt*(.63+.23*pulse);
  // Four small flares leave the centre of each edge open for incoming markers.
  for(let side=0;side<=1;side++){
    const x=side?W-heat:0,strip=side?rot.r270:rot.r90;
    c.drawImage(strip[ix],x,-H*.08,heat,len);
    c.drawImage(strip[(ix+2)%F.length],x,H*1.08-len,heat,len);
  }
  if(!world.post){
    c.globalAlpha=amt*(.27+.12*pulse);
    const edge=world.redGlow,h=H*.68;
    c.drawImage(edge,-h*.55,-h*.28,h,h);c.drawImage(edge,W-h*.45,-h*.28,h,h);
    c.drawImage(edge,-h*.55,H-h*.62,h,h);c.drawImage(edge,W-h*.45,H-h*.62,h,h);
  }
  // Streaks accelerate towards the corners in song time. No random flashes.
  c.fillStyle=accent;c.globalAlpha=amt*(.54+.26*pulse);
  c.beginPath();
  for(let i=0;i<52;i++){
    const k=(i*.61803+beat*.31)%1,r=.63+k*k*.55;
    const dx=(i&1?-1:1)*W*(.22+.33*((i*71)%101)/101);
    const dy=(i&2?-1:1)*H*(.28+.28*((i*47)%103)/103);
    const x=W*.5+dx*r,y=H*.46+dy*r,d=(.025+.14*k)*(.83+pulse*.37);
    c.moveTo(x-d*dx,y-d*dy);c.lineTo(x,y);c.lineTo(x+U*.54,y-U*.41);
  }
  c.fill();
  c.globalCompositeOperation='source-over';
  // Paired, segmented time rails run inwards towards the multiplier.
  const ratio=clamp(left/rageSpan(G.perf),0,1);
  const start=railInset(G.perf.multiplier)*U;
  const width=hudLayout().rail+6*U-start;
  if(width>=6*U){
    const y=hudLayout().top+U*5.5;
    for(let side=-1;side<=1;side+=2){
      c.save();c.translate(W/2,y);c.scale(side,1);
      c.transform(1,0,.51,1,0,0);
      for(let i=0;i<12;i++){
        const x=start+i*width/12,lit=clamp(12*ratio-i,0,1);
        c.globalAlpha=amt;c.fillStyle='#190913ed';c.fillRect(x,-U*1.09,width/12,U*2.18);
        if(lit){c.fillStyle=left<2?'#ff3640':accent;c.fillRect(x,-U*.73,(width/12-U*.16)*lit,U*1.46);
          c.fillStyle='#fff0ca';c.fillRect(x,-U*.73,(width/12-U*.16)*lit,U*(.25+.42*pulse))}
      }
      c.restore();
    }
  }
  c.globalAlpha=amt*(1-phase)*.66;c.fillStyle=accent;
  const inset=U*(1+phase*2.6);
  for(let side=0;side<2;side++){
    const x=side?W-inset:inset;
    c.fillRect(x,0,U*.34,H*.29);c.fillRect(x,H*.71,U*.34,H*.29);
  }
  c.restore();
}

const shade = (c) => { c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = 0; c.shadowOffsetX = DPR; c.shadowOffsetY = 1.5 * DPR; }; // offset-only: cheap on phones

const noShade = (c) => { c.shadowBlur = 0; c.shadowOffsetX = 0; c.shadowOffsetY = 0; c.shadowColor = 'rgba(0,0,0,0)'; };

// the marker lane: a dark band along the centre line so markers read against anything behind them
function drawLane(c, cx, cy, A) { // baked band and rails: five drawImages, no gradients
  c.drawImage(A.band, 0, cy - U * 4, W, U * 8);
  const t = Math.max(1,DPR), len = cx-U*(SOCK+1.6);
  c.drawImage(A.rail.L,0,cy-t/2,len,t);c.drawImage(A.rail.R,W-len,cy-t/2,len,t);
  c.fillStyle='#ffedc26e';
  for(let i=-1;i<=1;i+=2)for(let d=12;d*U<cx;d+=8)c.fillRect(cx+i*d*U,cy-.42*U,t,U*.84);
}

// Keep the ruby anchored while the next pair of wings deploys.
function drawCrest(c, p, cx, top, now) {
  const m=p.multiplier;
  if(m!==G.lastMult){
    G.multPop=m>(G.lastMult??1)?now:-Infinity;
    G.lastMult=m;
  }
  const y=top+U*5.6;
  paintRank(c,m,cx,y,U,now,now-G.multPop,G.comboPop);
  if(p.rampage && now-G.rampFx>790){
    const left=p.rampageRemaining(G.st);
    c.save();c.translate(cx,y);
    c.fillStyle='#140b14ed';c.fillRect(-12.5*U,7.15*U,25*U,4.1*U);
    c.fillStyle=left<2?'#ff6251':'#fff1d7';c.font=FONT(3*U);
    c.textAlign='center';c.textBaseline='middle';
    c.fillText('RAMPAGE  '+left.toFixed(1)+'s',0,9.1*U);c.restore();
  }
}

// Cache the actual pause button geometry, including iPhone safe-area insets.
// All coordinates below are in HUD backing pixels, not CSS pixels.
function hudLayout(){
  if (pauseBox) return pauseBox;
  const b=$('pauseBtn').getBoundingClientRect(), k=W/innerWidth, h=H/innerHeight;
  const x=Math.ceil((b.right+Math.max(12,innerHeight*.029))*k);
  const top=Math.max(10*DPR,U*1.6,b.top*h+2*DPR);
  const side=Math.max(16*DPR,U*3,(b.left+6)*k);
  const room=W*.5-x-9*U;
  const rail=Math.max(0,Math.min(U*32,W*.215,room-13*U,W*.5-side-33*U));
  const span=Math.max(10*U,room-Math.max(11*U,rail));
  return pauseBox={x,top,side,span,rail,below:(b.bottom+6)*h};
}
function drawStreak(c, p, now, A) {
  const {x,top:y,span}=hudLayout(),compact=span<U*26;
  const n=p.combo; c.save(); c.textAlign='left'; c.textBaseline='top';shade(c,5);
  c.font=FONT(U*(compact?5.5:6.5)*(1+.08*G.comboPop));c.fillStyle=n>=50?'#ffca4b':'#ffebc3';
  c.fillText(n,x,y,compact?span:span-U*10);
  const dx=compact?0:Math.min(c.measureText(n).width+U*1.3,span-U*9);
  c.font=FONT(U*2.55);c.fillStyle=now-G.streakLost<340?'#ff4832':'#ecd1a7';
  c.fillText('STREAK',x+dx,y+U*(compact?6.2:2.65),span-dx);
  c.drawImage(A.streakLine,x,y+U*(compact?9.6:7.6),Math.min(span,dx+U*9.5),U*.45);c.restore();
  // milestone slam (upper centre, below the crest)
  if (G.milestone) {
    const k = (now - G.milestone.t) / 1100;
    if (k < 1) {
      const s = 1 + Math.max(0, 0.25 - k) * 2;
      c.save(); c.translate(W / 2, H * 0.27); c.scale(s, s);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = FONT(U * (G.milestone.n >= 50 ? 6.5 : 5.4), 'gothic');
      c.fillStyle = `rgba(255,${G.milestone.n >= 50 ? 220 : 170},${G.milestone.n >= 100 ? 220 : 70},${1 - k})`;
      c.lineWidth = U * 0.7; c.lineJoin = 'round'; c.strokeStyle = `rgba(90,8,0,${1 - k})`; // a dark burnt edge (was a blurred shadow)
      c.strokeText(`${G.milestone.n} HIT STREAK`, 0, 0); c.fillText(`${G.milestone.n} HIT STREAK`, 0, 0); c.restore();
    }
  }
}

// score, top right, with the points just gained beneath it
function drawScore(c, p, top, side, now) {
  const x = W - side;
  c.textAlign = 'right'; c.textBaseline = 'top'; shade(c, 8);
  c.font = FONT(U * 5.6); c.fillStyle = '#ffebc3';
  c.fillText(NF.format(p.score), x, top);
  if (G.gain && now - G.gainT < 900) {
    const k = (now - G.gainT) / 900;
    c.font = FONT(U * 2.9); c.fillStyle = `rgba(255,200,70,${1 - k * k})`;
    c.fillText('+' + NF.format(G.gain), x, top + U * 6.3 - k * U);
  }
  c.font = FONT(U * 2); c.fillStyle = '#a89088';
  c.fillText(`${G.d.name.toUpperCase()}${G.demo ? ' · DEMO' : ''}${G.assist ? ' · ' + assistLabel().toUpperCase() : ''}${G.kind === 'crusade' && CR ? ` · SONG ${CR.leg} · ${Math.round(G.speed * 100)}%` : ''}${G.mods.length ? ' · ' + G.mods.map((m) => MODS[m].icon + ' ' + MODS[m].name.toUpperCase()).join(' · ') : ''}`, x, top + U * 9.6);
  if (G.kind === 'crusade' && CR) { // distance marched: one metre a beat
    c.font = FONT(U * 3.6); c.fillStyle = '#ffc23a';
    c.fillText(NF.format(Math.floor(CR.dist)) + ' m', x, top + U * 12.4);
  }
  noShade(c);
}

// bottom centre: health (left), the Rampage medallion (middle, under the #rampBtn hit area), Rage (right).
// The art (src/hudart.js) is baked for the current scale, before the song starts.
const rampSize = () => clamp(innerHeight * 0.15, 56, 76) * DPR; // #rampBtn's CSS size: clamp(56px, 15vh, 76px)
function hudSet() {
  return hudArt({ U, legacyCrests:false, er: Math.max(rampSize() * 0.5, U * 4.6), bw: Math.min(W * 0.322, U * 39), bh: U * 2.85, font: FONT, lane: { L: COL.Lg, R: COL.Rg } });
}
// One bar: housing, then fills cropped to their fraction (side 'L' grows leftward from x, 'R' rightward).
function barPart(c, A, side, img, x, y, frac) {
  const B = A.bar, k = A.P, fw = img.width, sw = frac >= 1 ? fw : Math.round(B.len * clamp(frac, 0, 1));
  if (sw <= 0) return;
  if (side === 'L') c.drawImage(img, fw - sw, 0, sw, B.hb, x - sw * k, y, sw * k, B.hb * k);
  else c.drawImage(img, 0, 0, sw, B.hb, x, y, sw * k, B.hb * k);
}
function barFrame(c, A, side, x, y) {
  const B = A.bar, k = A.P, img = B[side];
  if (side === 'L') c.drawImage(img, x - (img.width - B.ox) * k, y - B.oy * k, img.width * k, img.height * k);
  else c.drawImage(img, x - B.ox * k, y - B.oy * k, img.width * k, img.height * k);
}

function drawBottom(c, p, now, st, A) {
  const cx = W / 2, rb = rampRect || (rampRect = $('rampBtn').getBoundingClientRect()); // measuring every frame forces a layout
  const ey = (rb.top + rb.height / 2) * DPR, er = A.er, k = A.P;
  const bh = A.bar.hb * k, by = ey - bh / 2 + U * 0.6;
  c.imageSmoothingEnabled = false;
  // ---- health
  const hp = p.health / RULES.maxHealth, hx = cx - er - U * 1.6, bw = A.bar.len * k;
  G.lastHealth = lerp(G.lastHealth, p.health, 0.06);
  barFrame(c, A, 'L', hx, by);
  barPart(c, A, 'L', A.fill.lag.L, hx, by, G.lastHealth / 100);
  barPart(c, A, 'L', A.fill[hp < 0.25 ? 'red' : hp < 0.5 ? 'amber' : 'teal'].L, hx, by, hp);
  if (p.rampage && p.healQueue > 0 || G.regenGlow > 0) {
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = clamp(p.rampage && p.healQueue > 0 ? 0.45 + Math.sin(now / 60) * 0.25 : G.regenGlow * 0.6, 0, 1);
    barPart(c, A, 'L', A.fill.heal.L, hx, by, hp); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  // ---- rage meter
  const mx = cx + er + U * 1.6, live = p.rampage, ready = p.rampageReady && !live;
  barFrame(c, A, 'R', mx, by);
  barPart(c, A, 'R', A.fill[live ? 'live' : 'rage'].R, mx, by, live ? p.rampageRemaining(st) / rageSpan(p) : p.meter / 100);
  if (ready) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.3 + Math.sin(now / 80) * 0.25; barPart(c, A, 'R', A.fill.rage.R, mx, by, 1); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
  c.imageSmoothingEnabled = true;
  if (!live) { c.fillStyle = 'rgba(0,0,0,0.75)'; c.fillRect(mx + bw * 0.5 - DPR, by, 2 * DPR, bh); }
  // ---- labels
  const ly = by - U * 0.5 - 2 * k;
  c.textBaseline = 'bottom'; c.font = FONT(U * 2); shade(c, 4);
  c.textAlign = 'right'; c.fillStyle = '#e8dcd4'; c.fillText(`HEALTH ${Math.round(p.health)}`, hx, ly);
  const tier = G.mods.includes('penance') || G.mods.includes('onelife') ? 0 : p.regenTier(); // no regen to show under Penance or One Life
  c.textAlign = 'left';
  if (G.regenBroken > 0 && !G.mods.includes('penance')) { c.fillStyle = `rgba(255,70,60,${G.regenBroken})`; c.fillText('REGEN BROKEN', hx - bw, ly); }
  else if (p.rampage && p.healQueue > 0) { c.fillStyle = '#fff'; c.fillText('RAMPAGE HEAL', hx - bw, ly); }
  else if (tier > 0) { c.fillStyle = '#7affd0'; c.fillText('REGEN ' + '▲'.repeat(tier), hx - bw, ly); }
  for (const h of G.healNums) { const q = (now - h.t) / 700; if (q > 1) continue; c.fillStyle = `rgba(140,255,210,${1 - q})`; c.fillText('+' + h.v.toFixed(1), hx - bw * (1 - hp) + U, ly - U * 2.1 - q * U * 2); }
  G.healNums = G.healNums.filter((h) => now - h.t < 700);
  c.fillStyle = live ? '#fff' : ready ? COL.gold : '#e8dcd4';
  c.fillText(live ? (G.free ? p.rampageRemaining(st).toFixed(1)+'s' : 'RAGE') : ready ? 'RAMPAGE READY' : 'RAGE', mx, ly);
  const ph = Object.entries(p.phrases).find(([, v]) => st >= v.first - 1.2 && st <= v.last + 0.3 && !v.done);
  c.textAlign = 'right';
  if (ph) { const v = ph[1]; c.fillStyle = v.failed ? '#ff5a50' : '#ffe9a0'; c.fillText(v.failed ? 'PHRASE BROKEN' : `RAGE PHRASE ${v.judged}/${v.total}`, mx + bw, ly); }
  else if (G.phraseMsg && !G.phraseMsg.ok && now - G.phraseMsg.t < 1400) {
    c.fillStyle = '#ff5a50'; c.fillText('PHRASE BROKEN', mx + bw, ly);
  }
  noShade(c);
  // ---- the medallion (the Rampage button sits on top of it)
  drawMedallion(c, cx, ey, er, p, now, A);
  if (G.phraseMsg?.ok) drawPhraseReward(c, G.phraseMsg, now, mx, by, bw, bh, ly, A);
}

// A single local flash on the meter, followed by a trail of sparks. Keep
// the reward separate from the next phrase counter and the judgement lane.
function drawPhraseReward(c, msg, now, x, y, w, h, labelY, A) {
  const t = Math.max(0, (now - msg.t) / 1000);
  if (t >= 1.35) return;
  // Reserve space for the centred swipe ribbon even if the player swipes mid-effect.
  const left = msg.ready ? Math.max(x, W / 2 + A.readyRib[0].width * U / (2 * A.ribU) + U * 1.5) : x;
  const width = Math.min(w, W - left - U * 3);
  const still = options.reduce, mid = left + width / 2;
  c.save();
  const sweep = Math.min(1, t / .46);
  if (!still && sweep < 1) {
    c.save();
    c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = .60 * (1 - sweep);
    c.fillStyle = '#ff7417'; c.fillRect(x, y, w, h);
    c.fillStyle = '#fff3ae'; c.fillRect(x + w * (1.18 * sweep - .18), y, .18 * w, h);
    c.restore();
  }
  const lift = still ? 0 : U * 1.6 * Math.pow(1 - Math.min(1, t / .2), 3);
  const top = labelY - U * 14.5 + lift, height = U * 10.5;
  c.globalAlpha = Math.min(1, (1.35 - t) / .28);
  trainingPlate(c, mid, top, width, height, '#ff8228');
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = FONT(U * 2.75); c.fillStyle = '#ffbd75';
  c.fillText('PHRASE COMPLETE', mid, top + U * 2.7, width - U * 3);
  c.font = FONT(U * 4.4); c.fillStyle = '#fff3cc';
  c.fillText(msg.reward, mid, top + U * 7.1, width - U * 3);
  if (!still && t < .62) {
    const q = t / .62;
    c.globalAlpha = 1 - q;
    for (let i = 0; i < 12; i++) {
      const dx = (i % 2 ? 1 : -1) * (width * .44 + U * (3 + i % 4) * q);
      const dy = top + height * .8 - U * (10 + i % 5 * 3) * q + 7 * U * q * q;
      c.fillStyle = i % 3 ? '#ff7925' : '#fff0a4';
      c.fillRect(mid + dx, dy, U * .45, U * (.45 + (i % 3) * .32));
    }
  }
  c.restore();
}


// The Rampage medallion: a skull in a thorned iron ring, with a pixel fire behind it that rises with Rage, roars out of
// the top when Rampage is ready, and drains white-hot while it runs. Three drawImages (plate, fire, ring and skull);
// ready adds a baked halo, two rings and the SWIPE scroll.
function drawMedallion(c, x, y, r, p, now, A) {
  const live = p.rampage, ready = p.rampageReady && !live, k = A.P;
  const dt = Math.min(0.1, Math.max(0, (now - (G.fireT || now)) / 1000)); G.fireT = now;
  if (ready) {
    const q = (now % 700) / 700;
    c.globalAlpha = clamp(0.6 + Math.sin(now / 90) * 0.2, 0, 1); c.drawImage(A.halo, x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8); c.globalAlpha = 1;
    c.lineWidth = U * 0.6;
    for (const qq of [q, (q + 0.5) % 1]) { c.strokeStyle = `rgba(255,200,60,${1 - qq})`; c.beginPath(); c.arc(x, y, r * (1.12 + qq * 1.3), 0, TAU); c.stroke(); }
    const rib = A.readyRib[Math.floor(now / 250) % 2], rq = U / A.ribU; c.drawImage(rib, x - rib.width * rq / 2, y - r * 1.62 - rib.height * rq, rib.width * rq, rib.height * rq);
  }
  const lvl = clamp(live ? p.rampageRemaining(G.st) / rageSpan(p) : p.meter / 100, 0, 1);
  const fire = A.fire.update(mode === 'paused' ? 0 : dt, lvl, live ? 2 : ready ? 1 : 0), M = A.med[live ? 'live' : ready ? 'ready' : 'cold'], S = M.img.width * k;
  c.imageSmoothingEnabled = false;
  c.drawImage(A.window, x - M.c0 * k, y - M.c0 * k, S, S);
  c.drawImage(fire, x - A.fire.cx * k, y - A.fire.cy * k, A.fire.w * k, A.fire.h * k);
  if(art.hunter){
    c.save(); c.translate(x,y); c.imageSmoothingEnabled=true;
    c.strokeStyle=live||ready?'#ffdc56':'#e9ae6a';
    c.lineWidth=r*.074;
    c.beginPath();c.arc(0,0,r*.95,0,TAU);c.stroke();
    c.beginPath();c.arc(0,0,r*.83,0,TAU);c.stroke();c.clip();
    const w=art.hunter.width;
    c.drawImage(art.hunter,w*.305,w*.18,w*.39,w*.39,-r*.83,-r*.83,r*1.66,r*1.66);
    c.fillStyle='rgba(183,0,15,'+(1-p.health/RULES.maxHealth)*.65+')';c.fillRect(-r,-r,2*r,2*r);
    c.restore();
  }else c.drawImage(M.img, x - M.c0 * k, y - M.c0 * k, S, S);
  c.imageSmoothingEnabled = true;
}

function drawSectionFlash(c, now) {
  const f = G.sectionFlash; if (!f) return;
  const k = (now - f.t) / 1800; if (k > 1) return;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = FONT(U * (f.boss ? 7 : 3.2), f.boss ? 'gothic' : 'Oswald');
  c.fillStyle = f.boss ? `rgba(255,80,40,${1 - k})` : `rgba(230,210,200,${(1 - k) * 0.8})`;
  shade(c); c.fillText(f.boss ? f.name : `— ${f.name} —`, W / 2, H * (f.boss ? 0.3 : 0.25)); noShade(c);
}

// Endless Crusade: a new song begins. "SONG 3" in gold blackletter with its speed and mission under it.
function drawLegFlash(c, now) {
  const f = G.legFlash, k = (now - f.t) / 2600; if (k > 1) { G.legFlash = null; return; }
  const a = k < 0.1 ? k / 0.1 : k > 0.7 ? (1 - k) / 0.3 : 1;
  c.textAlign = 'center'; c.textBaseline = 'middle'; shade(c);
  const y = H * 0.33; // under the multiplier crest, above the marker lane
  c.font = FONT(U * (7 + k * 1), 'gothic'); c.fillStyle = `rgba(255,200,80,${a})`;
  c.fillText(`SONG ${f.leg}`, W / 2, y);
  c.font = FONT(U * 2.6); c.fillStyle = `rgba(240,225,210,${a * 0.9})`;
  c.fillText(`${f.leg > 1 ? 'FASTER · ' : ''}${Math.round(f.rate * 100)}% · ${f.name.toUpperCase()}`, W / 2, y + U * 5.2);
  noShade(c);
}
function drawCrosshair(c, cx, cy, now, st) {
  const b = stepAt(st) / 4, ph = b - Math.floor(b); // on the track's own beat
  const pulse = 1 + (1 - ph) * 0.08 + G.crossPulse * 0.25;
  c.save();
  c.lineWidth=U*.36;
  for(let i=0;i<4;i++){
    const a=i*Math.PI*.5;c.strokeStyle='#ffedd5';
    c.beginPath();c.arc(cx,cy,U*3.22*(1+.04*(1-ph)),a+.29,a+1.27);c.stroke();
  }
  c.restore();
  // a plain, small cross with a gap in the middle: it stays clear of the sockets either side
  const arm = U * 1.0 * pulse, gap = U * 0.35;
  shade(c, 4);
  c.strokeStyle = G.crossCol; c.lineWidth = Math.max(2, U * 0.4); c.lineCap = 'round';
  c.beginPath();
  c.moveTo(cx - gap - arm, cy); c.lineTo(cx - gap, cy); c.moveTo(cx + gap, cy); c.lineTo(cx + gap + arm, cy);
  c.moveTo(cx, cy - gap - arm); c.lineTo(cx, cy - gap); c.moveTo(cx, cy + gap); c.lineTo(cx, cy + gap + arm);
  c.stroke(); c.lineCap = 'butt';
  // sockets where markers land: amber chevron frame left, cyan right
  const sz = U * 2.3;
  for (const sg of [-1, 1]) {
    const x = cx + sg * U * SOCK;
    c.strokeStyle = sg < 0 ? `rgba(${COL.Lg},0.9)` : `rgba(${COL.Rg},0.9)`; c.lineWidth = Math.max(2, U * 0.35);
    const o = -sg; // the socket points in at the crosshair, like its arrows: "> + <"
    c.beginPath(); c.moveTo(x - o * sz * 0.5, cy - sz); c.lineTo(x + o * sz * 0.5, cy); c.lineTo(x - o * sz * 0.5, cy + sz); c.stroke();
  }
  noShade(c);
}

// Rhythm markers: they ride the centre line straight in from the screen edges and land in the sockets on the beat.
// Each kind is painted once (paintMarker) at its largest size and drawn scaled: one drawImage per note, not a glow,
// two outlined paths and a stroke. Built for the largest scale seen, so a mid-song quality drop never rebuilds them.
const MARK = { u: 0, S0: 0, spr: {} };
function marker(c, kind, x, y, size, sg, fire=null) {
  if (!MARK.u || U > MARK.u * 1.15) {
    MARK.u = U; MARK.S0 = Math.max(18,U * 3.6); MARK.spr = {};
    for (const k of ['L', 'R', 'B', 'DL', 'DR']) {
      const half = Math.ceil(MARK.S0 * 3.24) + 4, cv = document.createElement('canvas'); cv.width = cv.height = half * 2;
      paintMarker(cv.getContext('2d'), k[0], half, half, MARK.S0, k === 'L' || k === 'DR' ? -1 : 1); MARK.spr[k] = cv; cv.fire=burnFrames(cv,MARK.S0);
    }
  }
  const icon=MARK.spr[kind];
  const cv=fire==null ? icon : icon.fire[Math.floor(fire/65)%8];
  const w=cv.width*size*NOTE_SCALE/(fire==null ? MARK.S0 : 16);
  c.drawImage(cv, x - w / 2, y - w / 2, w, w);
}
// Hold bar: from k0 to k1 along that side's lane (0 = the socket, 1 = the screen edge). Held, it burns white-hot and the
// gun's FULL AUTO tag shows; waiting, it is the arrow's colour. Two fills and, while held, one line of text.
function drawHoldBeam(c, cx, cy, sock, D, side, k0, k1, now, held) {
  if (k1 <= k0) return;
  const sg = side === 'L' ? -1 : 1, x0 = cx + sg * (sock + Math.max(0, k0) * D), x1 = cx + sg * (sock + Math.min(1, k1) * D), h = U * (held ? 1.5 : 1.1);
  const xa = Math.min(x0, x1), w = Math.abs(x1 - x0);
  if(G.perf.rampage){
    const r=U*(.94+.14*Math.sin(now*.028));
    c.fillStyle='#ff4908';c.fillRect(xa-r,cy-h/2-r,w+2*r,h+2*r);
    c.fillStyle='#ffdd68';c.fillRect(xa-r*.65,cy-h/2-r*.65,w+r*1.3,h+r*1.3);
    for(let j=0;j<w;j+=U*2.4){
      const y=cy-h/2-r, x=xa+j;
      c.beginPath();c.moveTo(x,y+U*.5);c.lineTo(x+U,y-U*(.8+.6*Math.sin(j+now*.02)));c.lineTo(x+2*U,y+U*.5);c.fill();
    }
    c.fillStyle='#ff610a';c.fillRect(x1-U,cy-2*U,2*U,4*U);
  }
  c.fillStyle = '#000'; c.fillRect(xa - U * 0.3, cy - h / 2 - U * 0.3, w + U * 0.6, h + U * 0.6);
  c.fillStyle = held ? `rgba(255,${235 + Math.sin(now / 40) * 20 | 0},190,0.95)` : side === 'L' ? COL.L : COL.R; c.fillRect(xa, cy - h / 2, w, h);
  if (k1 <= 1) { c.fillStyle = '#fff'; c.fillRect(x1 - U * 0.4, cy - U * 1.6, U * 0.8, U * 3.2); } // the tail: let go here
  if (held) { c.font = FONT(U * 2.2); c.textAlign = 'center'; c.textBaseline = 'bottom'; c.fillStyle = '#fff2c0'; c.fillText('FULL AUTO', cx + sg * (sock + U * 6), cy - U * 2.6); }
}

// Markers are drawn ahead by the visual calibration, so arrows that are tapped by eye land on the audio beat.
function vshift() { return S.vlag == null ? 0 : clamp((S.vlag - S.offset) / 1000, -0.25, 0.25); }
function drawIndicators(c, p, cx, cy, st, now) {
  const lead = G.d.lead; st += vshift() * G.speed;
  const items = G.visibleNotes??=[]; items.length=0;
  const opacity=options.opacity/100;c.save();c.globalAlpha=opacity;
  for (let i = p.cursor; i < p.notes.length; i++) {
    const n = p.notes[i];
    if (n.t - st > lead) break;
    if (!n.judged) items.push(n);
  }
  const sock = U * SOCK, D = W / 2 - sock - U * 2;
  // holds: a bar from the head (or, while held, from the socket) out to the tail, under the arrows. One fill per hold.
  for (const side of ['L', 'R']) {
    const tail = p.holding[side]; if (!tail) continue;
    drawHoldBeam(c, cx, cy, sock, D, side, 0, clamp((tail.t - st) / lead, 0, 1), now, true);
  }
  for (const n of items) {
    if (n.kind !== 'hold') continue;
    const k0 = clamp((n.t - st) / lead, -0.15, 1), k1 = Math.min(1.05, (n.end - st) / lead);
    if (G.hidden) c.globalAlpha = hiddenAlpha(k0)*opacity;
    drawHoldBeam(c, cx, cy, sock, D, n.side, k0, k1, now, false);
    c.globalAlpha = opacity;
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const n = items[i];
    if (n.kind === 'tail') continue;
    const k = clamp((n.t - st) / lead, -0.15, 1);
    const sg = (n.kind==='dodge'?n.dir==='R':n.side==='L') ? -1 : 1;
    const x = cx + sg * (sock + k * D), y = cy;
    const size = options.noteSize/100 * U * (1.45 + (1 - k) * 0.75);
    c.globalAlpha = opacity*clamp((1 - k) * 8, 0, 1) * (k < 0 ? clamp(1 + k * 8, 0, 1) : 1) * (G.hidden ? hiddenAlpha(k) : 1);
    if (G.hidden && c.globalAlpha < 0.01) continue;
    // Read the phrase each frame. A miss extinguishes even notes already travelling
    // towards the sockets. Rampage keeps every marker burning for its full duration.
    const burning = p.rampage || (n.phrase >= 0 && p.phrases[n.phrase]?.failed === false);
    const fire = burning ? now + (n.id || 0) * 73 : null;
    if(n.kind==='dodge'){
      const label=n.dir==='L'?'DODGE LEFT':'DODGE RIGHT';
      marker(c,n.dir==='L'?'DL':'DR',x,y,size,sg,fire);
      const tx=clamp(x,U*9,W-U*9);
      c.save();c.fillStyle='#041512';c.fillRect(tx-U*8.6,y-U*8.1,U*17.2,U*4);
      c.font=FONT(Math.max(10*DPR,U*2.65));c.fillStyle='#96ffcf';c.textAlign='center';c.textBaseline='middle';
      c.fillText(label,tx,y-U*6.16,U*16.2);c.restore();
    }else marker(c, n.both ? 'B' : n.side, x, y, size, sg, fire);
    c.globalAlpha = opacity;
  }
  // hit bursts at the sockets
  for (const f of G.fx) {
    const k = Math.max(0, (now - f.t) / 380); if (k > 1) continue;
    const x = cx + (f.side === 'L' ? -1 : 1) * sock;
    const col = { perfect: '255,240,170', great: '120,230,255', good: '210,210,210', miss: '255,40,50' }[f.type];
    c.strokeStyle = `rgba(${col},${1 - k})`; c.lineWidth = U * (f.type === 'perfect' ? 0.9 : 0.5);
    c.beginPath(); c.arc(x, cy, U * (2.4 + k * (f.type === 'perfect' ? 9 : 5)), 0, TAU); c.stroke();
    if (f.type === 'perfect') { for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4; c.beginPath(); c.moveTo(x + Math.cos(a) * U * (3 + k * 6), cy + Math.sin(a) * U * (3 + k * 6)); c.lineTo(x + Math.cos(a) * U * (4 + k * 11), cy + Math.sin(a) * U * (4 + k * 11)); c.stroke(); } }
    if (f.type === 'miss') { c.beginPath(); c.moveTo(x - U * 2, cy - U * 2); c.lineTo(x + U * 2, cy + U * 2); c.moveTo(x + U * 2, cy - U * 2); c.lineTo(x - U * 2, cy + U * 2); c.stroke(); }
  }
  G.fx = G.fx.filter((f) => now - f.t < 380);
  c.restore();
}

function drawJudgement(c, cx, cy, now) {
  const j = G.judgeFx; if (!j) return;
  const k = (now - j.t) / 450; if (k > 1) return;
  const label = j.label || { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD', miss: 'MISS', stray: 'STRAY SHOT · STREAK LOST', strayOk: 'STRAY · FORGIVEN' }[j.type];
  const col = { perfect: '#fff0a0', great: '#7fe8ff', good: '#d8d8d8', miss: '#ff3a4a', stray: '#ff8a4a', strayOk: '#b8aca4', dropped: '#b8aca4' }[j.type];
  c.textAlign = 'center'; c.textBaseline = 'top';
  const s = 1 + Math.max(0, 0.2 - k) * (j.type === 'perfect' ? 2 : 1);
  c.save(); c.translate(cx, cy + U * 6); c.scale(s, s);
  c.globalAlpha = 1 - k * k;
  c.font = 'italic '+FONT(U * 4.1); c.fillStyle = col; shade(c);
  if (j.type === 'perfect') { c.fillStyle = col; const q=c.measureText(label).width/2+U;c.fillRect(-q-U*3,U*2.1,U*3,U*.3);c.fillRect(q,U*2.1,U*3,U*.3); }
  c.fillText(label, 0, 0);
  if ((j.type === 'great' || j.type === 'good' || ((j.type === 'miss' || j.type === 'stray' || j.type === 'strayOk') && j.dt != null)) && Math.abs(j.dt) > 0.001) {
    const ms = Math.round(Math.abs(j.dt) * 1000 / (G.speed || 1)); // timing tag: how far off, and which way
    c.font = FONT(U * 2.5); c.fillStyle = j.dt < 0 ? '#8fd8ff' : '#ffb070'; c.fillText(`${j.dt < 0 ? 'EARLY' : 'LATE'} ${ms} ms`, 0, U * 4.4);
  }
  c.restore(); c.globalAlpha = 1; noShade(c);
}

// ================================================================= menus
function show(id) {
  $('expertHint').hidden=true;
  for (const o of document.querySelectorAll('.ov')) o.classList.toggle('on', o.id === id);
  if (id === 'menu') { mode = 'menu'; renderDiffs(); $('achCount').textContent = `${ACH.count} / ${ACH_TOTAL}`; menuTags(); }
  else if (id === 'missions' || id === 'daily' || id === 'crusade') mode = 'menu';
  else if (id === 'splash') mode = 'splash';
  else if (id === 'settings') mode = 'settings';
  else if (id === 'loading') mode = 'loading';
}

let lockTimer;
function expertHint() {
  return `Clear all ${SONGS.length} Hard missions to unlock Expert. ${access.completed('moshpit')}/${SONGS.length} cleared.`;
}
function renderDiffs() {
  for(const id of ['diffs','crsDiffs','dlyDiffs']) {
    $(id).innerHTML=DIFF_ORDER.map(k=>{
      const locked=!access.available(k), sel=k===S.diff, d=DIFFS[k];
      const label=locked ? 'Expert locked. '+expertHint() : d.name+', '+d.sub;
      const lock=locked ? '<svg aria-hidden="true" viewBox="0 0 16 18"><path d="M4 8V6a4 4 0 1 1 8 0v2" fill="none" stroke="currentColor" stroke-width="2"/><path fill="currentColor" fill-rule="evenodd" d="M1 8h14v9H1zM7 11v3h2v-3z"/></svg>' : '';
      const n=access.completed(k);
      const text=id==='diffs' ? `<b>${lock}${d.name}</b>${n&&!locked?`<i>${n} / ${SONGS.length} cleared</i>`:''}` : lock+d.name;
      return `<button class="diff${sel?' sel':''}" data-k="${k}" aria-disabled="${locked}" aria-pressed="${sel}" aria-label="${label}">${text}</button>`;
    }).join('');
  }
}
for (const el of [$('diffs'), $('dlyDiffs'), $('crsDiffs')]) el.addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]'); if (!b) return;
  clearTimeout(lockTimer);
  const hint=$('expertHint');
  if(!access.available(b.dataset.k)) {
    hint.textContent=expertHint();hint.hidden=false;
    lockTimer=setTimeout(()=>hint.hidden=true,2800);return;
  }
  hint.hidden=true;
  selectDifficulty(b.dataset.k); store.set('diff', S.diff); renderDiffs(); snapshot();
  if (el.id === 'dlyDiffs') renderDaily();
  if (el.id === 'crsDiffs') renderCrusade();
});
// mission select (Campaign) and track select (Free play)
let listKind = 'campaign', practicePick=false;
$('practicePick').onclick=()=>{
  practicePick=!practicePick;
  $('practicePick').textContent=practicePick?'Campaign':'Practice';
  $('misTitle').textContent=practicePick?'Practice':'Campaign';
  $('misSub').textContent=DIFFS[S.diff].name+(practicePick?' · Choose an unlocked track to rehearse.':' · Clear a mission to open the next.');
};
function renderMissions(kind) {
  listKind = kind; practicePick=false;
  $('practicePick').hidden=kind!=='campaign';$('practicePick').textContent='Practice';
  const free = kind === 'free', d = DIFFS[S.diff];
  $('misTitle').textContent = free ? 'Free Play' : 'Campaign';
  $('misSub').textContent = free ? 'Pick a track. No chart, no damage: fire whenever you like.' : `Difficulty: ${d.name}. Clear a mission to open the next.`;
  const open = unlockedCount();
  $('misList').dataset.focus = free ? 0 : open - 1; // the list is paged: open on the newest unlocked mission
  $('misList').innerHTML = SONGS.map((s, i) => {
    const locked = i >= open, rec = S.prog.best[s.id]?.[S.diff];
    const right = free || locked ? '' : rec ? `<span class="g">${rec.grade}</span>` : '<span class="g none">–</span>';
    const fc = !free && !locked && ACH.hasFC(s.id, S.diff);
    const info = locked ? `Clear mission ${i} to unlock` : free ? `${s.tempo} BPM · ${s.mission}` : `${s.title} · ${s.tempo} BPM` + (rec ? ` · Best ${rec.score.toLocaleString()}` : '');
    return `<button style="--stage:url(art/${i===0?'cathedral':'realm'+(i>>2)}.webp);--pan:${i%2*100}% ${(i>>1)%2*100}%;--scale:${i===0?100:200}%" class="mis${locked ? ' locked' : ''}${access.cleared(s.id,S.diff) && !locked ? ' cleared' : ''}${fc ? ' fc' : ''}" data-id="${s.id}" ${locked ? 'aria-disabled="true"' : ''} aria-label="Mission ${i + 1}, ${s.mission}${locked ? ', locked' : ''}${fc ? ', full combo' : ''}">
      <span class="n">${locked ? '🔒' : i + 1}</span><b>${locked ? '???' : free ? s.title : s.mission}</b>${right}<small>${info}</small>${fc ? '<span class="fcTag" title="Full combo on this difficulty">FC</span>' : ''}</button>`;
  }).join('');
  show('missions');
}
$('misList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]'); if (!b || !isUnlocked(b.dataset.id)) return;
  if(practicePick)return openPractice(b.dataset.id,S.diff,'missions');
  startRun(S.diff, false, b.dataset.id, listKind);
});
$('misBack').addEventListener('click', () => show('menu'));
$('playBtn').addEventListener('click', () => renderMissions('campaign'));
$('freeBtn').addEventListener('click', () => renderMissions('free'));
$('tutBtn').addEventListener('click', () => startTutorial());
for(const id of ['drillGo','drillAgain'])$(id).addEventListener('click',()=>startRun('rookie',false,TUTORIAL.id,'drill'));
$('drillBack').addEventListener('click',()=>show('menu'));
$('demoBtn').addEventListener('click', () => startRun(S.diff, true, S.song, 'campaign'));
$('nextBtn').addEventListener('click', () => { const id = $('nextBtn').dataset.id; if (id && isUnlocked(id)) { S.song = id; startRun(G.diff, false, id, 'campaign'); } });
// Results: a strip of every hit's timing (early left, late right) and, if they lean one way, an offset to fix it.
function drawErrorBar() {
  const d = G.dts, w = G.d.win; if (!d || d.length < 8) return;
  const cv = $('resErr'), k = Math.min(3, window.devicePixelRatio || 1), Wc = 320, Hc = 34;
  cv.width = Wc * k; cv.height = Hc * k; const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, Wc, Hc);
  const span = w.good, X = (dt) => Wc / 2 + clamp(dt / span, -1, 1) * (Wc / 2 - 6);
  c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(0, 8, Wc, 18);
  c.fillStyle = 'rgba(255,214,120,0.18)'; c.fillRect(X(-w.perfect), 8, X(w.perfect) - X(-w.perfect), 18); // the Perfect window
  c.fillStyle = 'rgba(127,232,255,0.08)'; c.fillRect(X(-w.great), 8, X(w.great) - X(-w.great), 18);
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(Wc / 2 - 0.5, 4, 1, 26);
  c.fillStyle = 'rgba(255,190,120,0.55)'; for (const dt of d) c.fillRect(X(dt) - 1, 11, 2, 12);
  const mean = d.reduce((a, b) => a + b, 0) / d.length, sd = Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length);
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(X(mean), 30); c.lineTo(X(mean) - 5, 34); c.lineTo(X(mean) + 5, 34); c.fill();
  c.font = '600 10px Oswald, sans-serif'; c.fillStyle = '#8fd8ff'; c.textBaseline = 'top'; c.fillText('EARLY', 3, 0); c.textAlign = 'right'; c.fillStyle = '#ffb070'; c.fillText('LATE', Wc - 3, 0);
  const ms = Math.round(mean * 1000), sp = Math.round(sd * 1000);
  $('resErrMsg').textContent = Math.abs(ms) < 6 ? `Timing: centred (spread ±${sp} ms)` : `Timing: ${Math.abs(ms)} ms ${ms < 0 ? 'early' : 'late'} on average (spread ±${sp} ms)`;
  const fix = Math.round(ms / 5) * 5, next = clamp(S.offset + fix, -150, 150);
  const use = $('resErrUse'); use.hidden = !(Math.abs(ms) >= 12 && d.length >= 15 && next !== S.offset);
  use.textContent = `Set offset to ${next > 0 ? '+' : ''}${next} ms`; use.dataset.v = next;
  $('resErrW').hidden = false;
}
$('resErrUse').addEventListener('click', () => { S.offset = +$('resErrUse').dataset.v; store.set('offset', S.offset); $('resErrUse').hidden = true; $('resErrMsg').textContent += ' · offset updated'; });
$('retryBtn').addEventListener('click', () => startRun(G.diff, G.demo, G.song.id, G.kind, G.assist, G.speed, G.training));
$('noFailBtn').addEventListener('click', () => startRun(G.diff, false, G.song.id, 'campaign', 'nofail'));
$('rankedBtn').addEventListener('click', () => startRun(G.diff, false, G.song.id, 'campaign'));
let rehearsal;
function recordAttempts(){
  const log=logPractice(store.get('trouble',{}),G);
  if(log)store.set('trouble',log);
}
function openPractice(id,diff,back,prior){
  const song=SONGS.find(s=>s.id===id);
  if(!song||!isUnlocked(id,diff))return;
  const choices=sections(song,playableChart(diff,song));
  const history=store.get('trouble',{})[id+'_'+diff]||{};
  rehearsal={id,diff,back,range:choices.find(r=>r.id===prior?.id)||choices[0]};
  $('pracSong').textContent=song.title+' · '+DIFFS[diff].name+' · Unranked';
  const grid=$('passages');grid.replaceChildren();
  for(const r of choices){
    const btn=document.createElement('button');
    const count=(history[r.id]||[]).reduce((a,b)=>a+b,0);
    btn.textContent=r.name;btn.classList.toggle('difficult',count>0);
    const info=document.createElement('small');
    info.textContent=count?count+' miss'+(count===1?'':'es'):r.partial?(r.to-r.from)+' bars':'All sections';
    btn.append(info);
    btn.setAttribute('aria-pressed',r===rehearsal.range);
    btn.onclick=()=>{
      rehearsal.range=r;
      for(const b of grid.children)b.setAttribute('aria-pressed',b===btn);
    };
    grid.append(btn);
  }
  const v=Math.round((prior?G.speed:store.get('pracSpeed',.75))*100);
  $('pracSpeed').value=v;$('pracSpeedV').textContent=v+'%';
  $('pracLoop').checked=!!prior?.loop;$('pracAuto').checked=!!prior?.auto;
  show('practice');mode='menu';
}
$('practiceBtn').onclick=()=>openPractice(G.song.id,G.diff,'results',G.training);
$('pracSpeed').oninput=()=>{$('pracSpeedV').textContent=$('pracSpeed').value+'%';};
$('pracLoop').onchange=()=>{if(!$('pracLoop').checked)$('pracAuto').checked=false;};
$('pracAuto').onchange=()=>{if($('pracAuto').checked)$('pracLoop').checked=true;};
$('pracBack').onclick=()=>{show(rehearsal.back);if(rehearsal.back==='results')mode='results';};
$('pracGo').onclick=()=>{
  const sp=clamp(+$('pracSpeed').value/100,.5,1);
  store.set('pracSpeed',sp);
  startRun(rehearsal.diff,false,rehearsal.id,'campaign','practice',sp,
    {...rehearsal.range,loop:$('pracLoop').checked,auto:$('pracAuto').checked,round:1});
};
$('editLoop').onclick=async()=>{
  if(mode!=='paused'||!G.training)return;
  audio.eng.stop();await audio.eng.resume();recordAttempts();
  $('rampBtn').style.display=$('pauseBtn').style.display='none';
  menuMusic(true);renderMissions('campaign');openPractice(G.song.id,G.diff,'missions',G.training);
};
function repeatPractice(){
  G.finished=true;recordAttempts();
  const speed=nextSpeed(G.speed,G.perf.accuracy(),G.training.auto);
  const tr={...G.training,round:G.training.round+1};
  audio.eng.stop();mode='loading';
  $('rampBtn').style.display=$('pauseBtn').style.display='none';
  startRun(G.diff,false,G.song.id,'campaign','practice',speed,tr);
}
$('menuBtn').addEventListener('click', () => { if (G && G.kind === 'campaign' && !G.demo) renderMissions('campaign'); else if (G && G.free) renderMissions('free'); else if (G && G.daily) renderDaily(); else if (G && G.kind === 'crusade') renderCrusade(); else show('menu'); });
$('resumeBtn').addEventListener('click', () => togglePause());
$('restartBtn').addEventListener('click', async () => { await audio.eng.resume(); startRun(G.diff, G.demo, G.song.id, G.kind, G.assist, G.speed, G.training); });
$('quitBtn').addEventListener('click', async () => {
  if (G && G.kind === 'crusade' && !G.finished) { // turning back still counts: the distance goes on the board
    audio.eng.stop(); await audio.eng.resume(); G.finished = true; G.retreat = true; finish(false); return;
  }
  audio.eng.stop(); await audio.eng.resume(); $('rampBtn').style.display = 'none'; $('pauseBtn').style.display = 'none'; G = null; toMenuWorld(); show('menu'); menuMusic(true); });
$('splash').addEventListener('click', () => { if (mode === 'splash' && !sting && performance.now() - stingEnd > 400) enter(); }); // the whole splash is the button
$('setBtn').addEventListener('click', () => { syncSettingsUI(); show('settings'); });
$('setDone').addEventListener('click', () => show('menu'));
const resetDialog=$('resetDialog');
$('resetProgress').addEventListener('click',()=>{
  $('resetError').hidden=true;
  resetDialog.showModal();
  $('cancelReset').focus();
});
$('cancelReset').addEventListener('click',()=>resetDialog.close());
$('confirmReset').addEventListener('click',()=>{
  if(!resetDialog.open || mode!=='settings')return;
  try { eraseProgress(localStorage); }
  catch { $('resetError').hidden=false;return; }
  // Replace the live save too. Never let the last results repopulate a new run.
  S.prog.best={};S.prog.cleared={};S.best={};S.song=SONGS[0].id;
  selectDifficulty('rookie');
  Object.assign(ACH,new Achievements(store,SONGS.map(s=>s.id)));
  ACH.save(); // Empty ledger prevents old calibration from re-awarding a badge.
  Object.assign(DAILY,new Daily(store));
  Object.assign(BOARD,new CrusadeBoard(store));
  CR=null;G=null;debug.lastResult=null;
  $('achToast').classList.remove('on');
  finalBeat.reset();
  resetDialog.close();snapshot();show('menu');
  clearTimeout(lockTimer);
  $('expertHint').textContent='Progress reset. Mission 1 is ready.';
  $('expertHint').hidden=false;
  lockTimer=setTimeout(()=>$('expertHint').hidden=true,2400);
});
$('howBtn').addEventListener('click', () => { show('howto'); mode = 'menu'; });
$('howDone').addEventListener('click', () => show('menu'));

// ---------------------------------------------------------------- achievements screen and held unlock notices
const ACH_TOTAL = ACH.list(S.prog).length;
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
function achCard(a, isNew) {
  const pr = a.progress, pct = pr ? Math.round(pr[0] / pr[1] * 100) : 0;
  const prTxt = pr ? `<span class="achPr"><i style="width:${pct}%"></i></span><em>${pr[0].toLocaleString()} / ${pr[1].toLocaleString()}</em>` : '';
  return `<div class="ach${a.got || isNew ? ' got' : ''}${isNew ? ' new' : ''}" role="listitem" aria-label="${esc(a.name)}, ${a.got || isNew ? 'unlocked' : 'locked'}: ${esc(a.desc)}">
    <span class="achI">${a.got || isNew ? esc(a.icon) : '🔒'}</span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small>${a.got || isNew ? '' : prTxt}</div>`;
}
function renderAchs() {
  const all = ACH.list(S.prog), got = all.filter((a) => a.got).length;
  $('achSum').textContent = `${got} of ${all.length} unlocked`;
  $('achBar').style.width = Math.round(got / all.length * 100) + '%';
  $('achList').innerHTML = [...all.filter((a) => a.got), ...all.filter((a) => !a.got)].map((a) => achCard(a, false)).join('');
  show('achs'); mode = 'menu';
}
// End screens show the unlocks held since the last one (never during play).
function showHeldAch(boxId) {
  const held = ACH.takePending(), box = $(boxId);
  box.innerHTML = held.length ? `<p class="achHead">Achievement${held.length > 1 ? 's' : ''} unlocked</p><div class="achChips" role="list">${held.map((a) =>
    `<span class="achChip" role="listitem" title="${esc(a.desc)}" aria-label="${esc(a.name)}: ${esc(a.desc)}"><i>${esc(a.icon)}</i>${esc(a.name)}</span>`).join('')}</div>` : '';
}
// Unlocks earned outside a run (calibration from Audio & timing) appear on the screen calibration returns to.
let toastTimer = 0;
function achToast() {
  const held = ACH.takePending(); if (!held.length) return;
  const el = $('achToast');
  el.innerHTML = `<p class="achHead">Achievement unlocked</p>${held.map((a) => achCard(a, true)).join('')}`;
  el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 4000);
}
$('achBtn').addEventListener('click', renderAchs);

// Daily challenge
function menuTags() {
  const st = DAILY.streakNow(), done = DAILY.clearedToday();
  $('dailyTag').textContent = done ? '✓' : st ? `🔥${st}` : 'New';
  $('dailyTag').className = done ? 'done' : '';
}
function untilTomorrow() {
  const n = new Date(), t = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1), m = Math.max(1, Math.round((t - n) / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m` : `${m} min`;
}
function renderDaily() {
  const t = DAILY.today(openIds()), i = SONGS.findIndex((s) => s.id === t.songId), song = SONGS[i], D = DAILY.data;
  const st = DAILY.streakNow(), done = DAILY.clearedToday(), best = D.best[t.date];
  $('dlyDate').textContent = `${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · new challenge in ${untilTomorrow()}`;
  $('dlyN').textContent = i + 1; $('dlyName').textContent = song.mission; $('dlySong').textContent = `${song.title} · ${song.tempo} BPM`;
  $('dlyMods').innerHTML = t.mods.map((m) => `<div class="mod"><i>${esc(MODS[m].icon)}</i><b>${esc(MODS[m].name)}</b><small>${esc(MODS[m].desc)}</small></div>`).join('');
  $('dlyStreak').textContent = st ? `🔥 ${st} day${st > 1 ? 's' : ''}` : '0';
  $('dlyBest').textContent = best ? `${best.grade} · ${NF.format(best.score)}` : '—';
  $('dlyRecord').textContent = D.bestStreak ? D.bestStreak + (D.bestStreak===1?' day':' days') : '—';
  $('dlyNote').textContent = done ? 'Cleared today. Play again to beat your score.'
    : st ? `Clear it today to make your streak ${st + 1} days.` : 'Clear it on any difficulty to start a streak.';
  $('dlyGo').textContent = done ? 'Play again' : 'Play';
  renderDiffs();
  show('daily');
}
$('dailyBtn').addEventListener('click', renderDaily);
$('dlyGo').addEventListener('click', () => startRun(S.diff, false, null, 'daily'));
$('dlyBack').addEventListener('click', () => show('menu'));

// Endless Crusade screen: difficulty and the top five distances on it
function renderCrusade() {
  const d = DIFFS[S.diff], L = BOARD.list(S.diff).slice(0, 5), last = debug.lastResult?.crusade ? debug.lastResult : null;
  const head = ['#', 'Distance', 'Songs', 'Top speed', 'Score'].map((h, i) => `<span class="h"${i === 0 ? ' style="text-align:left"' : ''}>${h}</span>`).join('');
  $('crsBoard').innerHTML = head + (L.length ? L.map((r, i) => {
    const me = last && last.dist === r.dist && last.score === r.score ? ' me' : '';
    return `<span class="p">${i + 1}</span><span class="d${me}">${NF.format(r.dist)} m</span><span>${r.legs}</span><span>${Math.round(r.rate * 100)}%</span><span>${NF.format(r.score)}</span>`;
  }).join('') : `<span class="none">No crusades on ${esc(d.name)} yet.</span>`);
  const n = openIds().length;
  $('crsNote').textContent = `${d.name} · ${n}/${SONGS.length} missions in rotation. Clear Campaign missions on ${d.name} to add more.`;
  renderDiffs();
  show('crusade');
}
$('crsBtn').addEventListener('click', renderCrusade);
$('crsGo').addEventListener('click', () => startRun(S.diff, false, null, 'crusade'));
$('crsBack').addEventListener('click', () => show('menu'));

$('achBack').addEventListener('click', () => show('menu'));
debug.ach = ACH;

$('shakeOpt').addEventListener('change', () => setShake($('shakeOpt').checked));
if (S.shake && hasMotionApi) addEventListener('devicemotion', onMotion);
function displayOptions(){
  $('dimStage').style.opacity=1-options.brightness/100;
  document.body.classList.toggle('reduceFx',options.reduce);
}
displayOptions();
for(const key of Object.keys(options)){
  const el=$(key),flag=el.type==='checkbox';
  if(flag)el.checked=options[key];
  else {el.value=options[key];$(key+'V').textContent=el.value+'%';}
  el.oninput=()=>{
    options[key]=flag?el.checked:+el.value;
    if(!flag)$(key+'V').textContent=el.value+'%';
    store.set('options',options);applyVolumes();displayOptions();
  };
}
const panes=document.querySelectorAll('[data-pane]');
for(const b of panes)b.onclick=()=>{
  for(const other of panes){
    other.setAttribute('aria-pressed',b===other);
    $(other.dataset.pane).hidden=b!==other;
  }
  window.DEADBEAT_FIT?.();
};
function syncSettingsUI() {
  $('shakeOpt').checked = !!S.shake;
  for (const [id, key] of [['volMusic', 'music'], ['volWeapons', 'weapons'], ['volFx', 'fx']]) { $(id).value = S.vol[key] ?? 90; $(id + 'V').textContent = S.vol[key] ?? 90; }
  $('offset').value = S.offset; $('offsetV').textContent = (S.offset > 0 ? '+' : '') + S.offset + ' ms';
}
for (const [id, key] of [['volMusic', 'music'], ['volWeapons', 'weapons'], ['volFx', 'fx']]) {
  $(id).addEventListener('input', () => { S.vol[key] = +$(id).value; $(id + 'V').textContent = S.vol[key]; store.set('vol', S.vol); applyVolumes(); snapshot(); });
}
// Reset audio: the volume sliders and heartbeat go back to their defaults (timing is left alone).
$('resetAudio').addEventListener('click', () => {
  S.vol = { ...S.vol, ...VOL_DEFAULTS }; store.set('vol', S.vol);
  for (const key of ['heart']) {
    options[key] = OPTION_DEFAULTS[key]; const el = $(key);
    if (el.type === 'checkbox') el.checked = options[key]; else { el.value = options[key]; $(key + 'V').textContent = el.value + '%'; }
  }
  store.set('options', options); applyVolumes(); syncSettingsUI(); snapshot();
  const b = $('resetAudio'); b.textContent = 'Audio reset'; clearTimeout(b.t); b.t = setTimeout(() => { b.textContent = 'Reset audio'; }, 1500);
});
$('offset').addEventListener('input', () => { S.offset = +$('offset').value; $('offsetV').textContent = (S.offset > 0 ? '+' : '') + S.offset + ' ms'; store.set('offset', S.offset); snapshot(); });

// ---------------------------------------------------------------- calibration: tap along to clicks
const cal = { ticks: [], taps: [], timer: 0, back: 'settings' };
// First launch: tap test, then straight into the tutorial, then a chance to fine-tune the timing.
$('calAskGo').addEventListener('click', () => { cal.back = 'tutorial'; startCalib(); });
$('calAskSkip').addEventListener('click', () => askTutorial());
// After calibration (or skipping it), the player chooses: tutorial, or straight to the menu.
function askTutorial() { show('tutAsk'); mode = 'menu'; menuMusic(true); }
$('tutAskGo').addEventListener('click', () => startTutorial());
$('tutAskSkip').addEventListener('click', () => { store.set('onboarded', true); show('menu'); });
// Settings: forget that the game has been set up, and run calibration and the tutorial offer again (progress is kept).
$('replayFirst').addEventListener('click', () => { try { localStorage.removeItem('deadbeat.onboarded'); } catch (e) {} show('calAsk'); mode = 'menu'; });
function startTutorial() { startRun('rookie', false, TUTORIAL.id, 'tutorial'); }
function calBack() {
  const b = cal.back; cal.back = 'settings';
  if (b === 'tutorial') return askTutorial();
  if (b === 'tutCal') { showHeldAch('tutAch'); showTutCal(); menuMusic(true); return; }
  achToast();
  if (b === 'menu') show('menu'); else { syncSettingsUI(); show('settings'); }
  menuMusic(true);
}
$('calBtn').addEventListener('click', () => { cal.back = 'settings'; startCalib(); });
// After the audio step, the visual step always follows; both then return to wherever calibration was opened from.
function afterAudioCal() { startVcal(); }
async function startCalib() {
  if (!audio.eng) audio.eng = new AudioEngine();
  await audio.eng.unlock(); applyVolumes(); menuMusic(false);
  show('calib'); mode = 'calib';
  cal.taps = []; cal.ticks = [];
  const start = audio.eng.ctx.currentTime + 1.0, iv = 0.6;
  for (let i = 0; i < 16; i++) { const t = start + i * iv; cal.ticks.push(t); audio.eng.tick(t); }
  $('calMsg').textContent = 'Tap on every click…';
  const el = $('calTarget');
  const beats = $('beatStrip').children;
  for (const b of beats) b.classList.remove('lit');
  let lit = 0;
  cancelAnimationFrame(cal.timer);
  const flashLoop = () => {
    const now = audio.eng.ctxTimeAt(performance.now());
    const near = cal.ticks.some((t) => Math.abs(now - t) < 0.06);
    while (lit < beats.length && now >= cal.ticks[lit] - 0.06) beats[lit++].classList.add('lit');
    el.style.background = near ? '#fff' : 'transparent';
    if (now < cal.ticks[15] + 0.8 && mode === 'calib') cal.timer = requestAnimationFrame(flashLoop);
    else if (mode === 'calib') calibDone();
  };
  cal.timer = requestAnimationFrame(flashLoop);
}
function calibTap(perfTs) {
  const t = audio.eng.ctxTimeAt(perfTs ?? performance.now());
  let best = null; for (const k of cal.ticks.slice(4)) if (best == null || Math.abs(t - k) < Math.abs(t - best)) best = k;
  if (best != null && Math.abs(t - best) < 0.3) { cal.taps.push((t - best) * 1000); $('calMsg').textContent = `${cal.taps.length} taps · last ${Math.round(cal.taps.at(-1))} ms`; }
}
function calibDone() {
  if (cal.taps.length < 5) { $('calMsg').textContent = 'Not enough taps registered: keeping your audio timing as it was.'; setTimeout(() => { if (mode === 'calib') afterAudioCal(); }, 1600); return; }
  const s = [...cal.taps].sort((a, b) => a - b), med = s[Math.floor(s.length / 2)];
  S.offset = clamp(Math.round(med), -150, 150); store.set('offset', S.offset);
  ACH.flag('calibrated', S.prog);
  $('calMsg').textContent = `Offset set to ${S.offset > 0 ? '+' : ''}${S.offset} ms`;
  setTimeout(() => { if (mode === 'calib') afterAudioCal(); }, 1400);
}
$('calCancel').addEventListener('click', () => { cancelAnimationFrame(cal.timer); calBack(); });

// ---------------------------------------------------------------- visual calibration: tap arrows by eye, no sound
const vc = { notes: [], taps: [], t0: 0, lead: 1.3, fb: null, done: false };
debug.vc = vc;
function startVcal() {
  menuMusic(false); show('vcal'); mode = 'vcal';
  vc.t0 = performance.now() / 1000 + 1.2; vc.taps = []; vc.fb = null; vc.done = false;
  const sides = ['L', 'R', 'L', 'R', 'L', 'L', 'R', 'R', 'L', 'R', 'L', 'R', 'R', 'L'];
  vc.notes = sides.map((side, i) => ({ t: 1.4 + i * 0.85, side, hit: false }));
  $('vcalMsg').textContent = 'Get ready…';
}
function vcalTap(side, perfTs) {
  const t = (perfTs ?? performance.now()) / 1000 - vc.t0;
  let best = null; for (const n of vc.notes) if (!n.hit && n.side === side && Math.abs(t - n.t) < 0.3 && (!best || Math.abs(t - n.t) < Math.abs(t - best.t))) best = n;
  audio.eng?.gunshot(side, { quality: 'great', both: false, combo: 0, songT: 0 });
  if (!best) { vc.fb = { txt: 'No arrow there', col: '#aaa', t: performance.now() }; return; }
  best.hit = true; const d = t - best.t, i = vc.notes.indexOf(best);
  if (i >= 2) vc.taps.push(d * 1000);
  const w = DIFFS.rookie.win, a = Math.abs(d), name = a <= w.perfect ? 'PERFECT' : a <= w.great ? 'GREAT' : a <= w.good ? 'GOOD' : 'MISS';
  vc.fb = { txt: `${name}  ${d < 0 ? '' : '+'}${Math.round(d * 1000)} ms`, col: { PERFECT: '#fff0a0', GREAT: '#7fe8ff', GOOD: '#d8d8d8', MISS: '#ff3a4a' }[name], t: performance.now(), side };
  $('vcalMsg').textContent = `${vc.taps.length} taps measured`;
}
function vcalFinish() {
  vc.done = true;
  if (vc.taps.length < 5) { $('vcalMsg').textContent = 'Not enough taps to measure. Keeping your visual timing as it was.'; setTimeout(() => { if (mode === 'vcal') calBack(); }, 1600); return; }
  const s2 = [...vc.taps].sort((a, b) => a - b), med = clamp(Math.round(s2[Math.floor(s2.length / 2)]), -200, 250);
  S.vlag = med; store.set('vlag', med);
  ACH.flag('calibrated', S.prog);
  $('vcalMsg').textContent = `Your eye-led taps land ${Math.abs(med)} ms ${med < 0 ? 'early' : 'late'}. Arrows are now timed to match.`;
  setTimeout(() => { if (mode === 'vcal') calBack(); }, 1800);
}
$('vcalCancel').addEventListener('click', () => { vc.done = true; calBack(); });
function drawVcal(now) {
  const c = hud, t = now / 1000 - vc.t0, cx = W / 2, cy = H * 0.52, lead = vc.lead;
  c.clearRect(0, 0, W, H);
  const sock = U * SOCK, D = W / 2 - sock - U * 2, sz = U * 2.3;
  // Full contrast behind the moving arrows, independent of the camera.
  c.fillStyle = '#11090c'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#09080b'; c.fillRect(0, cy - U * 6, W, U * 12);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = FONT(U * 3.4);
  for (const sd of [-1, 1]) {
    const edge = sd < 0 ? 0 : W, x = cx + sd * W * .27;
    c.fillStyle = sd < 0 ? '#ffaa32' : '#51dcff';
    c.fillText(sd < 0 ? 'LEFT' : 'RIGHT', x, cy - U * 10);
    c.globalAlpha = 0.55;
    for (let k = -1; k <= 1; k += 2) c.fillRect(edge, cy + k * U * 6, -sd * (cx - U * 8), Math.max(1,U*.24));
    c.globalAlpha = 1;
  }
  shade(c);
  c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, U * 0.4); c.beginPath(); c.arc(cx, cy, U * 2.6, 0, TAU); c.stroke();
  for (const sg of [-1, 1]) {
    const x = cx + sg * sock;
    c.strokeStyle = sg < 0 ? `rgba(${COL.Lg},0.95)` : `rgba(${COL.Rg},0.95)`; c.lineWidth = Math.max(2, U * 0.35);
    const o = -sg; // the socket points in at the crosshair, like its arrows: "> + <"
    c.beginPath(); c.moveTo(x - o * sz * 0.5, cy - sz); c.lineTo(x + o * sz * 0.5, cy); c.lineTo(x - o * sz * 0.5, cy + sz); c.stroke();
  }
  noShade(c);
  for (const n of vc.notes) {
    if (n.hit) continue;
    const k = (n.t - t) / lead; if (k > 1 || k < -0.15) continue;
    const sg = n.side === 'L' ? -1 : 1, x = cx + sg * (sock + Math.max(k, -0.15) * D), size = U * (1.45 + (1 - k) * 0.75);
    c.globalAlpha = clamp((1 - k) * 8, 0, 1) * (k < 0 ? clamp(1 + k * 8, 0, 1) : 1);
    marker(c, n.side, x, cy, size, sg); c.globalAlpha = 1;
  }
  if (vc.fb && now - vc.fb.t < 600) {
    c.font = FONT(U * 4.5); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = vc.fb.col;
    c.globalAlpha = 1 - (now - vc.fb.t) / 600; c.fillText(vc.fb.txt, cx, cy + U * 9); c.globalAlpha = 1;
  }
  if (!vc.done && t > vc.notes[vc.notes.length - 1].t + 0.8) vcalFinish();
}

// ---------------------------------------------------------------- page reloads keep your selection
function snapshot() { window.claude?.hot?.snapshot?.(() => ({ diff: S.diff, vol: S.vol, offset: S.offset })); }
// A browser may decline screen.orientation.lock (notably Safari). The same
// viewport check gates the canvas, DOM, controller and audio clock everywhere.
const upright = matchMedia('(orientation: portrait)');
let coveredAt = null, heldCal = false;
function orient() {
  gameEl.inert = upright.matches;
  if (upright.matches) {
    if (coveredAt === null) coveredAt = performance.now();
    clearTimeout(pauseHold); $('pauseBtn').classList.remove('holding');
    if (mode === 'play' && !G?.finished) togglePause();
    if (mode === 'calib' && !heldCal) { heldCal = true; audio.eng.pause(); }
  } else {
    if (mode === 'vcal' && coveredAt !== null) vc.t0 += (performance.now()-coveredAt)/1000;
    if (heldCal) audio.eng.resume();
    heldCal = false; coveredAt = null;
    pauseBox = rampRect = null;
    lastFrame = performance.now();
  }
}
upright.addEventListener('change', orient);
function requestLandscape(){
  try { screen.orientation?.lock?.('landscape')?.catch(()=>{}); } catch {}
}
document.addEventListener('fullscreenchange', () => { if(document.fullscreenElement) requestLandscape(); });
gameEl.addEventListener('click',requestLandscape,{once:true,passive:true});

function boot(data = {}) {
  orient();
  primeDodge();
  for(const cv of document.querySelectorAll('canvas[data-dodge]'))paintMarker(cv.getContext('2d'),'D',64,64,128*17/96*NOTE_SCALE,cv.dataset.dodge==='L'?1:-1);
  for(const cv of document.querySelectorAll('canvas[data-note]')){
    paintMarker(cv.getContext('2d'),cv.dataset.note,48,48,17*NOTE_SCALE,cv.dataset.note==='L'?-1:1);
  }
  if (data.diff && DIFFS[data.diff]) selectDifficulty(data.diff);
  if (data.vol) S.vol = data.vol;
  if (typeof data.offset === 'number') S.offset = data.offset;
  snapshot();
  show('splash');
  // startup logo sting: skipped on hot reloads, under automation (tests) and with ?nosting; ?sting forces it
  const q = new URLSearchParams(location.search);
  const skipSting = !q.has('sting') && (q.has('nosting') || navigator.webdriver || data.diff);
  if (skipSting) $('sting').remove();
  else sting = new Sting(LOGO, $('sting'), { gate: true, onWake: wake, onHandoff: toTitle, onDone: () => { sting = null; stingEnd = performance.now(); } });
  requestAnimationFrame(frame);
}
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
