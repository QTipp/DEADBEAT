// DEADBEAT — gameplay rules. Pure logic, driven only by song time (seconds), so it can be unit-tested
// and simulated without a browser. The renderer reads state and the events each call returns.

export const DIFFS = {
  // Windows sized for touch screens and ordinary players (a typical player's taps land within about +-45 ms of the
  // beat, with the odd lapse): Easy and Medium forgive a sloppy run, Hard asks for steady hands, Expert for clean ones.
  rookie: {
    name: 'Easy', sub: 'Learning the ropes',
    win: { perfect: 0.075, great: 0.130, good: 0.190, early: 0.250 },
    lead: 1.9, missDmg: 4,
    regen: [0, 0.9, 1.3, 1.7, 2.0], milestoneHeal: 14,
    phraseBase: 60, rampageHeal: 70,
  },
  headbanger: {
    name: 'Medium', sub: 'Steady and fair',
    win: { perfect: 0.065, great: 0.115, good: 0.170, early: 0.230 },
    lead: 1.75, missDmg: 5,
    regen: [0, 0.8, 1.15, 1.5, 1.8], milestoneHeal: 12,
    phraseBase: 60, rampageHeal: 65,
  },
  moshpit: {
    name: 'Hard', sub: 'Dense and demanding',
    win: { perfect: 0.055, great: 0.100, good: 0.150, early: 0.210 },
    lead: 1.6, missDmg: 6,
    regen: [0, 0.65, 0.95, 1.25, 1.5], milestoneHeal: 10,
    phraseBase: 60, rampageHeal: 60,
  },
  brutal: {
    name: 'Expert', sub: 'Fast, tight and relentless',
    win: { perfect: 0.045, great: 0.085, good: 0.130, early: 0.190 },
    lead: 1.45, missDmg: 8,
    regen: [0, 0.5, 0.8, 1.05, 1.3], milestoneHeal: 8,
    phraseBase: 60, rampageHeal: 55,
  },
};

export const RULES = {
  maxHealth: 100,
  comboTiers: [5, 15, 30, 50],        // regen tier thresholds
  mult2: 10, mult4: 30,               // standard multiplier thresholds
  maxMult: 8,
  points: { perfect: 300, great: 200, good: 100, tick: 25 }, // tick: each 16th of full-auto fire while a hold note is held
  quality: { perfect: 1, great: 0.75, good: 0.4 },
  // Rage for a completed phrase: phraseBase (60, the same on every difficulty) times the average of these, one per
  // note: an all-Perfect phrase gives 60, all Great 45, all Good 30, and mixed hits land in between.
  phraseRage: { perfect: 1, great: 0.75, good: 0.5 },
  milestones: [10, 25, 50, 100, 150, 200, 300],
  healMilestones: [25, 50, 100, 150, 200, 300],
  rampageDuration: 9.6,               // six bars at 150 BPM
  rampageMissDrain: 0.8,              // seconds removed from Rampage per miss
  rampageHealTime: 2.5,
  // Taps on one gun while the other is held on a long note: a split-hand move, and phones can deliver the second
  // finger late. Those notes get wider windows (and no early-miss zone: a press that's too early just doesn't fire).
  holdAssist: { perfect: 1.5, great: 1.6, good: 1.7, min: 0.24, cap: 0.3 },
};

export function baseMultiplier(combo) {
  return combo >= RULES.mult4 ? 4 : combo >= RULES.mult2 ? 2 : 1;
}

export function judgeOffset(dt, win) {
  const a = Math.abs(dt);
  if (a <= win.perfect) return 'perfect';
  if (a <= win.great) return 'great';
  if (a <= win.good) return 'good';
  return 'miss';
}

// Note kinds: 'tap' (default), 'hold' (a tap that starts a hold; .tail is the id of its tail), 'tail' (the end of a
// hold: completed by still holding when it arrives, dropped by letting go early). Taps never hit tails.
const isTap = (n) => n.kind !== 'tail' && n.kind !== 'dodge';
const GRADE = { perfect: 2, great: 2, good: 1, miss: 0 }; // a shot goes to the earliest note it would judge great or better

// The window for a tap that lands while the other gun is holding (see RULES.holdAssist).
export function holdWindow(w) {
  const a = RULES.holdAssist, good = Math.min(a.cap, Math.max(a.min, w.good * a.good));
  return { perfect: Math.min(good, w.perfect * a.perfect), great: Math.min(good, w.great * a.great), good, early: good };
}

export class Performance {
  constructor(notes, diffKey) {
    this.diffKey = diffKey;
    this.d = DIFFS[diffKey];
    this.notes = notes.map((n) => ({ ...n, judged: false, result: null }));
    this.cursor = 0; // first possibly-unjudged note
    this.score = 0; this.combo = 0; this.maxCombo = 0; this.maxMult = 1;
    this.health = RULES.maxHealth; this.failed = false;
    this.noFail = false; this.downAt = null; // set noFail for Practice / No Fail runs
    this.counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    this.strays = 0; // shots with no note in range
    this.holding = { L: null, R: null }; // the tail note each gun is holding toward
    this.byId = new Map(this.notes.map((n) => [n.id, n]));
    // mark the taps that fall while the other gun is on a hold (from its head to its tail, with a little slack)
    for (const h of this.notes) {
      if (h.kind !== 'hold') continue;
      const end = this.byId.get(h.tail)?.t ?? h.end ?? h.t;
      for (const n of this.notes) if (n.kind !== 'tail' && n.side !== h.side && n.t >= h.t - 0.03 && n.t <= end + 0.06) n.inHold = true;
    }
    this.dodges = 0;
    this.dodgeTotal = this.notes.filter(n=>n.kind==='dodge').length;
    this.holds = 0; this.ticks = 0; this.drops = 0;
    this.meter = 0; this.rampage = false; this.rampageEnd = 0; this.rampageStart = 0; this.rampages = 0;
    this.healQueue = 0; this.healRate = 0; this.lastT = 0;
    this.healedTotal = 0; this.regenFlash = 0;
    this.phrases = {};
    for (const n of this.notes) {
      if (n.phrase < 0) continue;
      const p = (this.phrases[n.phrase] ||= { total: 0, judged: 0, q: 0, failed: false, done: false, first: n.t, last: n.t });
      p.total++; p.last = Math.max(p.last, n.t); p.first = Math.min(p.first, n.t);
    }
  }

  get multiplier() {
    return Math.min(RULES.maxMult, baseMultiplier(this.combo) * (this.rampage ? 2 : 1));
  }

  get rampageReady() { return !this.rampage && this.meter >= 100; }

  regenTier() {
    let tier = 0;
    for (const th of RULES.comboTiers) if (this.combo >= th) tier++;
    return tier;
  }

  heal(amount) {
    const before = this.health;
    this.health = Math.min(RULES.maxHealth, this.health + amount);
    this.healedTotal += this.health - before;
    return this.health - before;
  }

  // The note a shot on `side` at song time t would go to: of the unjudged taps whose window holds t, the one it would
  // judge best; on a tie the earlier one, so a late shot still lands on its own note rather than the next one.
  pick(side, t) {
    const w = this.d.win, reach = Math.max(w.early, this.holdWin().early);
    let best = null, bestQ = -1;
    for (let i = this.cursor; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.t - t > reach) break;
      if (n.judged || n.side !== side || !isTap(n)) continue;
      const wn = this.winFor(n), dt = t - n.t;
      if (dt > wn.good || -dt > wn.early) continue;
      const q = GRADE[judgeOffset(dt, wn)] ?? 0;
      if (q > bestQ) { best = n; bestQ = q; }
    }
    return best;
  }

  // Player fired `side` at song time t. Returns an event describing what happened.
  fire(side, t) {
    if (this.failed) return { type: 'stray', side };
    const best = this.pick(side, t);
    if (!best) return { type: 'stray', side, inHold: !!(this.holding.L || this.holding.R) };
    const dt = t - best.t;
    const j = judgeOffset(dt, this.winFor(best));
    return this.resolve(best, j, t, dt);
  }

  // What fire() would judge, without committing anything.
  peek(side, t) {
    if (this.failed) return 'stray';
    const best = this.pick(side, t);
    return best ? judgeOffset(t - best.t, this.winFor(best)) : 'stray';
  }

  holdWin() { const w = this.d.win; if (this._hwFor !== w) { this._hwFor = w; this._hw = holdWindow(w); } return this._hw; }
  winFor(n) { return n && n.inHold ? this.holdWin() : this.d.win; }

  // Player let go of `side` at song time t. Letting go a hair early still completes the hold. Letting go early drops
  // it: full auto stops and the tail's points are lost, but it is not a miss: no damage, the streak carries on, and it
  // stays out of the accuracy counts (catching the head is what counts).
  release(side, t) {
    const tail = this.holding[side];
    if (!tail || this.failed) return null;
    this.holding[side] = null;
    const dt = Math.min(0, t - tail.t), j = judgeOffset(dt, this.d.win);
    if (j === 'miss') {
      tail.judged = true; tail.result = 'dropped'; tail.dt = dt; this.drops++;
      return { type: 'dropped', side, note: tail, dt, t, dropped: true, events: [] };
    }
    return this.resolve(tail, j, t, dt);
  }

  // Direction is the player's movement, independent of the initiating finger.
  // A horizontal swipe outside a dodge window never spends a shot.
  upcomingDodge(t, lead = this.d.win.good) {
    if (this.failed || !this.dodgeTotal) return null;
    for (let i=this.cursor; i<this.notes.length; i++) {
      const n=this.notes[i];
      if (n.t>t+lead) break;
      if (!n.judged && n.kind==='dodge' && t-n.t<=this.d.win.good) return n;
    }
    return null;
  }

  dodge(dir,t) {
    const n=this.upcomingDodge(t);
    if (!n) return null;
    const dt=t-n.t, wrong=dir!==n.dir;
    const ev=this.resolve(n,wrong?'miss':judgeOffset(dt,this.d.win),t,dt);
    if (wrong) ev.wrongDirection=true;
    return ev;
  }

  // Convenience for simulations and autoplay: do the right thing for note n at time t.
  play(n, t) {
    if (n.kind==='dodge') return this.dodge(n.dir,t);
    if (n.kind === 'tail') return this.release(n.side, t);
    return this.fire(n.side, t);
  }

  // An accidental shot (no note in range on that side): it breaks the hit streak, and with it the multiplier. No damage.
  // Returns the streak that was lost.
  strayShot() {
    if (this.failed) return 0;
    const lost = this.combo; this.combo = 0; this.strays++;
    return lost;
  }

  resolve(n, j, t, dt = 0) {
    n.judged = true; n.result = j; n.dt = dt;
    this.counts[j]++;
    const ev = { type: j, side: n.side, note: n, dt, t, events: [] };
    if (n.kind === 'hold') { // a hold's head: hit it and the gun locks on full-auto until the tail; miss it and the tail goes with it
      const tail = this.byId.get(n.tail);
      if (j === 'miss') { if (tail && !tail.judged) { tail.judged = true; tail.result = 'void'; } }
      else if (tail) { this.holding[n.side] = tail; this.holds++; tail.nextTick = n.t + (n.tick || 0.1); ev.holdStart = true; }
    }
    if (n.kind === 'tail' && this.holding[n.side] === n) this.holding[n.side] = null;
    if (j === 'miss') {
      const lost = this.combo;
      this.combo = 0;
      const dmg = this.d.missDmg;
      this.health = Math.max(0, this.health - dmg);
      ev.comboLost = lost; ev.damage = dmg;
      if (this.rampage) this.rampageEnd -= RULES.rampageMissDrain;
      if (this.health <= 0 && !this.failed) {
        if (this.noFail) { if (this.downAt == null) { this.downAt = n.t; ev.events.push('down'); } } // No Fail / Practice: note when you'd have died, play on
        else { this.failed = true; ev.events.push('failed'); }
      }
    } else {
      if (n.kind==='dodge') this.dodges++;
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      const mult = this.multiplier;
      if (mult > this.maxMult) this.maxMult = mult;
      ev.mult = mult;
      ev.points = RULES.points[j] * mult;
      this.score += ev.points;
      const tier = this.regenTier();
      ev.healed = this.heal(this.d.regen[tier] * RULES.quality[j]);
      ev.tier = tier;
      if (RULES.healMilestones.includes(this.combo)) ev.healed += this.heal(this.d.milestoneHeal);
      if (RULES.milestones.includes(this.combo)) ev.events.push('milestone');
    }
    // Rampage phrase bookkeeping
    if (n.phrase >= 0) {
      const p = this.phrases[n.phrase];
      p.judged++;
      if (j === 'miss') { if (!p.failed) ev.events.push('phraseFailed'); p.failed = true; }
      else p.q += (this.d.phraseRage || RULES.phraseRage)[j];
      if (p.judged === p.total && !p.done) {
        p.done = true;
        if (!p.failed) {
          const q = p.q / p.total;
          const reward = this.d.phraseBase * q;
          ev.phraseReward = reward;
          // The HUD reports the actual gain, including the cap on a nearly full meter.
          if (this.rampage) {
            ev.rampageAdded = RULES.rampageDuration * reward / 100;
            this.rampageEnd += ev.rampageAdded;
          } else {
            const before = this.meter;
            this.meter = Math.min(100, before + reward);
            ev.rageAdded = this.meter - before;
          }
          ev.events.push('phraseComplete');
          if (this.meter >= 100 && !this.rampage) ev.events.push('rampageReady');
        }
      }
    }
    return ev;
  }

  activateRampage(t) {
    if (!this.rampageReady || this.failed) return null;
    this.rampage = true; this.rampages++;
    this.rampageStart = t; this.rampageEnd = t + RULES.rampageDuration;
    this.meter = 0;
    this.healQueue = this.d.rampageHeal;
    this.healRate = this.d.rampageHeal / RULES.rampageHealTime;
    const m = this.multiplier;
    if (m > this.maxMult) this.maxMult = m;
    return { type: 'rampageStart', mult: m };
  }

  rampageRemaining(t) { return this.rampage ? Math.max(0, this.rampageEnd - t) : 0; }

  // Advance to song time t: auto-miss notes that passed, tick heals and Rampage timer.
  update(t) {
    const out = [];
    const dtime = Math.max(0, t - this.lastT); this.lastT = t;
    for (const side of ['L', 'R']) { // held guns fire full-auto on every 16th, and complete their hold when the tail arrives
      const tail = this.holding[side]; if (!tail || this.failed) continue;
      const head = this.byId.get(tail.head), tick = head?.tick || 0.1;
      while (tail.nextTick < Math.min(t, tail.t - tick * 0.5)) {
        const pts = RULES.points.tick * this.multiplier; this.score += pts; this.ticks++;
        out.push({ type: 'tick', side, points: pts, t: tail.nextTick, events: [] });
        tail.nextTick += tick;
      }
      if (t >= tail.t) { this.holding[side] = null; const ev = this.resolve(tail, 'perfect', t, 0); ev.holdDone = true; out.push(ev); }
    }
    while (this.cursor < this.notes.length && (this.notes[this.cursor].judged || t - this.notes[this.cursor].t > this.winFor(this.notes[this.cursor]).good)) {
      const n = this.notes[this.cursor];
      if (!n.judged && !this.failed) out.push(this.resolve(n, 'miss', t, t - n.t));
      else if (!n.judged) { n.judged = true; n.result = 'miss'; }
      this.cursor++;
    }
    if (this.healQueue > 0 && !this.failed) {
      const amt = Math.min(this.healQueue, this.healRate * dtime);
      this.healQueue -= amt;
      this.heal(amt);
    }
    if (this.rampage && t >= this.rampageEnd) {
      this.rampage = false; this.healQueue = 0;
      out.push({ type: 'rampageEnd', events: [] });
    }
    return out;
  }

  get totalNotes() { return this.notes.length; }

  accuracy() {
    const c = this.counts;
    const judged = c.perfect + c.great + c.good + c.miss;
    if (!judged) return 0;
    return (c.perfect + c.great * 0.75 + c.good * 0.4) / judged;
  }

  rank() {
    const a = this.accuracy();
    if (this.failed) return 'F';
    if (a >= 0.95 && this.counts.miss === 0 && !this.strays) return 'S';
    if (a >= 0.9) return 'A';
    if (a >= 0.78) return 'B';
    if (a >= 0.62) return 'C';
    return 'D';
  }
}
