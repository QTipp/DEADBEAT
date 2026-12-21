// DEADBEAT — Endless Crusade: songs chained with no break, each one faster than the last, until you fall.
// Pure logic (no DOM, no audio), unit-tested in test/crusade.test.mjs. game.js runs the legs; this file decides
// the order of songs, how fast each leg plays, how far you have marched and where a run lands on the local board.

import { RULES } from './rules.js?v=62';

export const CRUSADE = {
  rateStep: 0.05,   // each leg plays 5% faster than the one before (music, markers, world: everything on the song clock)
  rateCap: 1.3,     // ...up to 130% (leg 7). The pitch rises with the speed, like a tape running hot.
  leadStep: 0.04,   // past the speed cap, the markers fly in 4% later each leg...
  leadMin: 0.72,    // ...down to 72% of the difficulty's normal lead
  legHeal: 25,      // health given back between legs ("second wind"); everything else carries over
  boardSize: 10,    // runs kept per difficulty
  metresPerBeat: 1, // distance: one metre marched per beat of music survived
};

export function legRate(leg) { return Math.min(CRUSADE.rateCap, 1 + CRUSADE.rateStep * Math.max(0, leg - 1)); }
// how much of the difficulty's marker lead (song seconds) this leg keeps
export function legLead(leg) {
  const capLeg = 1 + Math.round((CRUSADE.rateCap - 1) / CRUSADE.rateStep);
  return Math.max(CRUSADE.leadMin, 1 - CRUSADE.leadStep * Math.max(0, leg - capLeg));
}

// Small seeded RNG so a crusade's song order can be replayed in tests.
export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// The next song: random among the open missions, never the one just played, and preferring songs not heard for a while
// (a shuffled deck: every open song plays once before any repeats).
export function nextSong(ids, history, rand = Math.random) {
  if (!ids.length) return null;
  if (ids.length === 1) return ids[0];
  const last = history[history.length - 1];
  const dealt = history.slice(history.length - (history.length % ids.length)); // songs already dealt from the current deck
  let pool = ids.filter((id) => id !== last && !dealt.includes(id));
  if (!pool.length) pool = ids.filter((id) => id !== last);
  return pool[Math.floor(rand() * pool.length) % pool.length];
}

// Distance marched in metres: whole legs already done plus the beats of the current leg so far.
export function legMetres(bpm, songT) { return Math.max(0, songT) * bpm / 60 * CRUSADE.metresPerBeat; }

// Perf fields that run on from leg to leg (the score, the streak, health and Rage all carry over).
export const CARRY = ['score', 'combo', 'maxCombo', 'maxMult', 'health', 'meter', 'strays', 'holds', 'ticks', 'rampages', 'healedTotal'];
export function carryPerf(from, to) {
  for (const k of CARRY) to[k] = from[k];
  to.counts = { ...from.counts };
  to.health = Math.min(to.health + CRUSADE.legHeal, RULES.maxHealth);
  return to;
}

// ---------------------------------------------------------------- the board: best distances, per difficulty, on this device
export class CrusadeBoard {
  constructor(store) { this.store = store; this.s = this.load(); }
  load() {
    const s = this.store?.get('crusade', null);
    return s && typeof s === 'object' && s.board ? s : { board: {}, runs: 0 };
  }
  save() { this.store?.set('crusade', this.s); }
  list(diff) { return (this.s.board[diff] || []).slice(); }
  best(diff) { return this.list(diff)[0] || null; }
  // run: { dist, legs, score, rate, date }. Returns the run's place on the board (1 = best) or 0 if it didn't make it.
  record(diff, run) {
    this.s.runs++;
    const entry = { dist: Math.round(run.dist), legs: run.legs | 0, score: run.score | 0, rate: Math.round((run.rate || 1) * 100) / 100, date: run.date || '' };
    const L = (this.s.board[diff] ||= []);
    L.push(entry);
    L.sort((a, b) => b.dist - a.dist || b.score - a.score);
    const place = L.indexOf(entry) + 1;
    L.length = Math.min(L.length, CRUSADE.boardSize);
    this.save();
    return place <= CRUSADE.boardSize ? place : 0;
  }
}
