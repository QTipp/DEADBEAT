// DEADBEAT — achievements and full-combo records. Pure logic, no DOM, so it can be unit-tested in node.
// Nothing here runs per frame: the game calls record*() at the end of a run (or calibration) and
// takePending() when the end-of-mission screen is shown, so unlocks never interrupt play.

const DIFF_KEYS = ['rookie', 'headbanger', 'moshpit', 'brutal'];
const DIFF_NAME = { rookie: 'Easy', headbanger: 'Medium', moshpit: 'Hard', brutal: 'Expert' };
const atLeast = (diff, min) => DIFF_KEYS.indexOf(diff) >= DIFF_KEYS.indexOf(min);

// Each entry: id, name, desc (shown locked or unlocked), icon (one glyph), test(ctx) -> bool,
// optional progress(ctx) -> [current, target] for the Achievements screen.
// ctx: { prog: {cleared, best}, fc: {songId: {diff: true}}, songs: [ids], stats: {kills, runs, score, freeRuns},
//        flags: {calibrated, tutorial}, run: summary of the run that just ended or null }
const clearedOn = (ctx, diff) => ctx.songs.filter((id) => ctx.prog.best[id]?.[diff]?.grade && ctx.prog.best[id][diff].grade !== 'F').length;
const clearedAtLeast = (ctx, min) => ctx.songs.filter((id) => DIFF_KEYS.some((d) => atLeast(d, min) && ctx.prog.best[id]?.[d])).length;
const fcCount = (ctx, min = 'rookie') => ctx.songs.filter((id) => DIFF_KEYS.some((d) => atLeast(d, min) && ctx.fc[id]?.[d])).length;
const anyGrade = (ctx, g, min = 'rookie') => ctx.songs.some((id) => DIFF_KEYS.some((d) => atLeast(d, min) && ctx.prog.best[id]?.[d]?.grade === g));
const R = (ctx) => ctx.run || {};
const camp = (ctx) => R(ctx).kind === 'campaign' && R(ctx).cleared;

export const ACHIEVEMENTS = [
  // getting started
  { id: 'tuned', name: 'Tuned Down', icon: '⏱', desc: 'Finish the timing calibration.', test: (c) => !!c.flags.calibrated },
  { id: 'tutorial', name: 'First Sermon', icon: '✝', desc: 'Complete the tutorial.', test: (c) => !!c.flags.tutorial },
  { id: 'firstClear', name: 'Opening Act', icon: '†', desc: 'Clear your first mission.', test: (c) => Object.keys(c.prog.cleared).length > 0 },
  // difficulty
  ...DIFF_KEYS.map((d) => ({ id: 'clear_' + d, name: { rookie: 'Easy Does It', headbanger: 'Headbanger', moshpit: 'Into the Pit', brutal: 'No Mercy' }[d], icon: 'ⅠⅡⅢⅣ'[DIFF_KEYS.indexOf(d)],
    desc: `Clear a mission on ${DIFF_NAME[d]}.`, test: (c) => clearedOn(c, d) > 0 })),
  // campaign
  { id: 'campaign', name: 'Every Seal Broken', icon: '☩', desc: 'Clear every campaign mission on any difficulty.', test: (c) => c.songs.every((id) => c.prog.cleared[id]),
    progress: (c) => [c.songs.filter((id) => c.prog.cleared[id]).length, c.songs.length] },
  { id: 'campaignHard', name: 'Iron Liturgy', icon: '⚔', desc: 'Clear every campaign mission on Hard or Expert.', test: (c) => clearedAtLeast(c, 'moshpit') === c.songs.length,
    progress: (c) => [clearedAtLeast(c, 'moshpit'), c.songs.length] },
  { id: 'campaignExpert', name: 'Heaven\'s Throat', icon: '♛', desc: 'Clear every campaign mission on Expert.', test: (c) => clearedOn(c, 'brutal') === c.songs.length,
    progress: (c) => [clearedOn(c, 'brutal'), c.songs.length] },
  // full combos and grades
  { id: 'fc', name: 'Unbroken', icon: '◈', desc: 'Full combo a mission: hit every note, miss none.', test: (c) => fcCount(c) > 0 },
  { id: 'fcHard', name: 'Iron Hands', icon: '◆', desc: 'Full combo a mission on Hard or Expert.', test: (c) => fcCount(c, 'moshpit') > 0 },
  { id: 'fcExpert', name: 'Flawless Requiem', icon: '✦', desc: 'Full combo a mission on Expert.', test: (c) => fcCount(c, 'brutal') > 0 },
  { id: 'fcAll', name: 'The Perfect Mass', icon: '❂', desc: 'Full combo every campaign mission on any difficulty.', test: (c) => fcCount(c) === c.songs.length,
    progress: (c) => [fcCount(c), c.songs.length] },
  { id: 'rankS', name: 'Saint of Slaughter', icon: 'S', desc: 'Earn an S grade.', test: (c) => anyGrade(c, 'S') },
  { id: 'rankSExpert', name: 'Canonised', icon: '☼', desc: 'Earn an S grade on Expert.', test: (c) => anyGrade(c, 'S', 'brutal') },
  // feats within one run
  { id: 'streak100', name: 'Hundredfold', icon: 'Ⅽ', desc: 'Reach a 100-hit streak.', test: (c) => (R(c).maxCombo || 0) >= 100 },
  { id: 'streak300', name: 'Endless Litany', icon: '∞', desc: 'Reach a 300-hit streak.', test: (c) => (R(c).maxCombo || 0) >= 300 },
  { id: 'rampage', name: 'Seeing Red', icon: '☠', desc: 'Unleash a Rampage.', test: (c) => (R(c).rampages || 0) > 0 && R(c).kind !== 'tutorial' },
  { id: 'rampage3', name: 'Wrath Unending', icon: '♨', desc: 'Unleash three Rampages in one mission.', test: (c) => camp(c) && R(c).rampages >= 3 },
  { id: 'mult8', name: 'Eightfold Fury', icon: '✕', desc: 'Hit the ×8 multiplier.', test: (c) => camp(c) && R(c).maxMult >= 8 },
  { id: 'cantor', name: 'Bossbreaker', icon: '♰', desc: 'Slay the boss at the end of a mission.', test: (c) => camp(c) && R(c).boss === 'slain' },
  { id: 'lastBreath', name: 'Last Breath', icon: '♥', desc: 'Clear a mission with less than 15 health left.', test: (c) => camp(c) && R(c).health < 15 },
  { id: 'untouched', name: 'Untouched', icon: '✚', desc: 'Clear a mission on Medium or harder at full health.', test: (c) => camp(c) && atLeast(R(c).diff, 'headbanger') && R(c).health >= 100 },
  // free play
  { id: 'freePlay', name: 'Off the Chart', icon: '♪', desc: 'Finish a Free Play run.', test: (c) => (c.stats.freeRuns || 0) > 0 },
  { id: 'freeBeat', name: 'Human Metronome', icon: '♬', desc: 'Free Play: fire 100+ shots with 90% on the beat.', test: (c) => R(c).kind === 'free' && R(c).shots >= 100 && R(c).onBeat / R(c).shots >= 0.9 },
  // career
  { id: 'kills500', name: 'Gravedigger', icon: '⚰', desc: 'Slay 500 demons.', test: (c) => (c.stats.kills || 0) >= 500, progress: (c) => [Math.min(500, c.stats.kills || 0), 500] },
  { id: 'kills2500', name: 'Charnel King', icon: '☗', desc: 'Slay 2,500 demons.', test: (c) => (c.stats.kills || 0) >= 2500, progress: (c) => [Math.min(2500, c.stats.kills || 0), 2500] },
  { id: 'score1m', name: 'Tithe of Blood', icon: '✠', desc: 'Score 1,000,000 points across all missions.', test: (c) => (c.stats.score || 0) >= 1e6, progress: (c) => [Math.min(1e6, c.stats.score || 0), 1e6] },
];
export const ACH_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

// A cleared run with no missed notes. Demos and the tutorial never count.
export function isFullCombo(run) {
  return !!run && run.kind === 'campaign' && !run.demo && run.cleared && run.notes > 0 && run.miss === 0;
}

export function freshState() { return { got: {}, pending: [], fc: {}, stats: { kills: 0, runs: 0, score: 0, freeRuns: 0 }, flags: {} }; }

export class Achievements {
  // store: { get(key, default), set(key, value) }; songs: ordered mission ids
  constructor(store, songs) {
    this.store = store; this.songs = songs;
    const s = store.get('ach', null);
    this.s = Object.assign(freshState(), s && typeof s === 'object' ? s : {});
    for (const k of ['got', 'fc', 'stats', 'flags']) if (!this.s[k] || typeof this.s[k] !== 'object') this.s[k] = freshState()[k];
    if (!Array.isArray(this.s.pending)) this.s.pending = [];
  }
  save() { this.store.set('ach', this.s); }
  ctx(prog, run = null) { return { prog: prog || { cleared: {}, best: {} }, fc: this.s.fc, songs: this.songs, stats: this.s.stats, flags: this.s.flags, run }; }
  has(id) { return !!this.s.got[id]; }
  hasFC(songId, diff) { return !!this.s.fc[songId]?.[diff]; }
  anyFC(songId) { return !!this.s.fc[songId] && Object.values(this.s.fc[songId]).some(Boolean); }
  get count() { return ACHIEVEMENTS.filter((a) => this.s.got[a.id]).length; }

  // Test every locked achievement; newly unlocked ones are recorded and, unless silent, queued for the results screen.
  check(prog, run = null, silent = false) {
    const ctx = this.ctx(prog, run), now = Date.now(), fresh = [];
    for (const a of ACHIEVEMENTS) {
      if (this.s.got[a.id]) continue;
      let ok = false; try { ok = !!a.test(ctx); } catch (e) { ok = false; }
      if (ok) { this.s.got[a.id] = now; fresh.push(a.id); if (!silent) this.s.pending.push(a.id); }
    }
    if (fresh.length) this.save();
    return fresh;
  }

  // First load: credit progress made before achievements existed (an S grade always means no misses), without fanfare.
  backfill(prog, flags = {}) {
    for (const id of this.songs) for (const d of DIFF_KEYS) if (prog?.best?.[id]?.[d]?.grade === 'S') (this.s.fc[id] ||= {})[d] = true;
    Object.assign(this.s.flags, Object.fromEntries(Object.entries(flags).filter(([, v]) => v)));
    this.save();
    return this.check(prog, null, true);
  }

  flag(name, prog) { if (!this.s.flags[name]) { this.s.flags[name] = true; this.save(); } return this.check(prog); }

  // run: { kind: campaign|free|tutorial, demo, songId, diff, cleared, notes, miss, maxCombo, maxMult, rampages, health, boss, kills, score, shots, onBeat }
  // Returns { fc: bool (this run was a full combo), newFC: bool (first on this mission and difficulty), unlocked: [ids] }
  recordRun(run, prog) {
    if (!run || run.demo) return { fc: false, newFC: false, unlocked: [] };
    const st = this.s.stats;
    st.runs++; st.kills += run.kills || 0;
    if (run.kind === 'campaign') st.score += run.score || 0;
    if (run.kind === 'free') st.freeRuns++;
    const fc = isFullCombo(run); let newFC = false;
    if (fc) { const m = (this.s.fc[run.songId] ||= {}); newFC = !m[run.diff]; m[run.diff] = true; }
    this.save();
    return { fc, newFC, unlocked: this.check(prog, run) };
  }

  // Held unlocks, oldest first; clears the queue.
  takePending() { const p = this.s.pending.filter((id) => ACH_BY_ID[id]); this.s.pending = []; this.save(); return p.map((id) => ACH_BY_ID[id]); }

  // For the Achievements screen.
  list(prog) {
    const ctx = this.ctx(prog);
    return ACHIEVEMENTS.map((a) => {
      let pr = null; if (a.progress && !this.s.got[a.id]) { try { pr = a.progress(ctx); } catch (e) {} }
      return { id: a.id, name: a.name, desc: a.desc, icon: a.icon, got: this.s.got[a.id] || 0, progress: pr };
    });
  }
}
