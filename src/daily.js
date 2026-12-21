// ---------------------------------------------------------------- the daily challenge
// One mission a day with a modifier, chosen from the local date, so it is the same all day and needs no server.
export const MODS = {
  speed: { name: 'Double Time', icon: '»', desc: 'Markers fly in twice as fast.' },
  mirror: { name: 'Mirror', icon: '⇄', desc: 'Left and right are swapped.' },
  onelife: { name: 'One Life', icon: '♥', desc: 'One missed note and you are silenced.' },
  hidden: { name: 'Faith', icon: '◌', desc: 'Markers fade out before they reach the sockets.' },
  penance: { name: 'Penance', icon: '✝', desc: 'No healing at all, not even from Rampage.' },
};
const MOD_KEYS = Object.keys(MODS);
const BAD_PAIRS = [['onelife', 'penance']]; // penance means nothing next to one life

export function dateKey(d = new Date()) { // local calendar day
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function prevDay(key) { const [y, m, d] = key.split('-').map(Number); return dateKey(new Date(y, m - 1, d - 1)); }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// songIds: the missions open to the player. Sundays stack two modifiers.
export function pickDaily(key, songIds) {
  const r = rng(hash('deadbeat:' + key)), [y, m, d] = key.split('-').map(Number), sunday = new Date(y, m - 1, d).getDay() === 0;
  const songId = songIds[Math.floor(r() * songIds.length)];
  const mods = [MOD_KEYS[Math.floor(r() * MOD_KEYS.length)]];
  if (sunday) {
    const rest = MOD_KEYS.filter((k) => k !== mods[0] && !BAD_PAIRS.some((p) => p.includes(k) && p.includes(mods[0])));
    mods.push(rest[Math.floor(r() * rest.length)]);
  }
  return { date: key, songId, mods };
}

// Apply modifiers to a chart and its difficulty, before the run starts. Returns new objects; the inputs are untouched.
// notes: [{ side: 'L'|'R', ... }], d: DIFFS entry. Hidden is drawn by the HUD (see hiddenAlpha).
export function applyMods(notes, d, mods = []) {
  const has = (k) => mods.includes(k);
  let n = notes, dd = d;
  if (has('mirror')) n = n.map((x) => x.kind==='dodge' ? {...x,dir:x.dir==='L'?'R':'L'} : ({ ...x, side: x.side === 'L' ? 'R' : x.side === 'R' ? 'L' : x.side }));
  if (has('speed')) dd = { ...dd, lead: dd.lead * 0.55 };
  if (has('onelife')) dd = { ...dd, missDmg: 1000 };
  if (has('penance')) dd = { ...dd, regen: dd.regen.map(() => 0), milestoneHeal: 0, rampageHeal: 0 };
  return { notes: n, d: dd };
}
// Faith: a marker at k (1 = just appeared, 0 = in its socket) fades out over the second third of its flight.
export function hiddenAlpha(k) { return Math.max(0, Math.min(1, (k - 0.3) / 0.25)); }


// The daily challenge now owns its save. Read only the daily portion of
// older saves so players retain today's challenge, best score and streak.
export class Daily {
  constructor(store) {
    this.store = store;
    const saved = store.get('daily', null) || store.get('loot', null)?.daily;
    const {today=null,last=null,streak=0,bestStreak=0,best={},runs=0} = saved || {};
    this.data = {today,last,streak,bestStreak,best:best||{},runs};
    if (saved) this.save();
  }
  save() { this.store.set('daily', this.data); }
  // Today's challenge, fixed the first time it is asked for each day (so unlocking a mission mid-day doesn't change it).
  today(songIds, now = new Date()) {
    const key = dateKey(now), D = this.data;
    if (!D.today || D.today.date !== key || !songIds.includes(D.today.songId)) { D.today = pickDaily(key, songIds); this.save(); }
    return D.today;
  }
  // The streak as it stands today: a day missed since the last clear breaks it.
  streakNow(now = new Date()) {
    const D = this.data, key = dateKey(now);
    return D.last === key || D.last === prevDay(key) ? D.streak : 0;
  }
  clearedToday(now = new Date()) { return this.data.last === dateKey(now); }


  record({date,score,grade,cleared}) {
    const D=this.data, best=D.best[date];
    D.runs++;
    const dailyBest=!best || score>best.score;
    if (dailyBest) D.best={ [date]:{score,grade:cleared?grade:'F'} };
    if (cleared && D.last!==date) {
      D.streak=D.last===prevDay(date)?D.streak+1:1;
      D.last=date;
      D.bestStreak=Math.max(D.bestStreak,D.streak);
    }
    this.save();
    return {dailyBest,streak:this.streakNow()};
  }
}
