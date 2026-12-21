import {resetHeavy, fireHeavy, stepHeavy, drawHeavy, warmHeavy} from './heavy-kick.js?v=2';
import {drawLimb,trail} from './remains.js';
import {orbitHunter} from './procession.js?v=102';
import {art,hall,spatter,prepare,scatterBoss,sovereign,hunter,mob,drawPiece,revolver} from './requiem.js?v=109';
// DEADBEAT — 2.5D world: gothic nave on rails, enemies, boss, gore, guns. Drawn to a low-res canvas.
// Blood goes to a separate canvas that is never desaturated, so Rampage leaves it vividly red.
// Floor and walls are texture-mapped (floor rows via transformed patterns, walls via per-column ray casts).

import { makeTextures, makeGuns } from './textures.js?v=36';
import { bakeSprites, lightSprite, makeRevolvers } from './sprites.js?v=102';
import { muzzleFrames } from './effects.js?v=102';
import { bakeCast } from './pixsprites.js?v=36';
import { makeStageTextures } from './envtex.js?v=36';
import { EnvRaster } from './envraster.js?v=58';
import { stageTextures } from './envtex2.js?v=36';
import { stageProps } from './pixprops2.js?v=36';
import { STAGES2, STAGE_OF2, LAMPS2, STAGE_PROPS, PROPS2, SKIES, BACKDROPS, spawnFlakes, drawFlake } from './stages-8-20.js?v=36';

// ---------------------------------------------------------------- the seven stages, one per mission (HD-2D dioramas)
// fog: distance colour. sky: gradient behind open roofs. floor/wall/ceil/pillar: texture names (null = none).
// lamp: the light source along the path. light: what the light rays pour from. parts: weather.
const STAGES = {
  nave: { fog: [14, 6, 12], sky: ['#07040a', '#1c0a14'], floor: 'floor', wall: 'wall', wallH: 13, wallX: 5.5, ceil: 'ceil', ceilH: 13,
    pillar: 'pillar', pillarH: 12, arches: [58, 48, 54], shafts: true, lamp: 'candelabra', props: 'nave', light: 'rose', parts: 'ash' },
  tower: { fog: [14, 18, 34], sky: ['#04060e', '#2a3450'], floor: 'planks', wall: 'parapet', wallH: 3, wallX: 4.6, ceil: null,
    pillar: 'post', pillarH: 11, beams: true, lamp: 'lantern', props: 'tower', light: 'moon', parts: 'rain', backdrop: 'towers' },
  ossuary: { fog: [14, 13, 5], sky: ['#060504', '#100c06'], floor: 'boneFloor', wall: 'skullWall', wallH: 8, wallX: 4.4, ceil: 'boneVault', ceilH: 8,
    pillar: 'boneCol', pillarH: 7.2, arches: [120, 108, 84], archUp: 0.8, lamp: 'skullCandle', props: 'ossuary', light: null, parts: 'dust' },
  organ: { fog: [30, 10, 5], sky: ['#080202', '#2a0a03'], floor: 'grate', floorGlow: 'furnace', wall: 'pipes', wallH: 16, wallX: 5.8, ceil: null,
    pillar: 'bigPipe', pillarH: 16, lamp: 'brazier', props: 'organ', light: 'furnace', parts: 'embers', bloomK: 0.45, raysK: 0.5 },
  yard: { fog: [30, 12, 26], sky: ['#0e0516', '#6a1a26'], floor: 'cobbles', wall: 'palisade', wallH: 4, wallX: 6.6, ceil: null,
    pillar: null, lamp: 'lantern', props: 'yard', light: 'bloodmoon', parts: 'ash', backdrop: 'spires' },
  crypt: { fog: [5, 18, 20], sky: ['#020606', '#06141a'], floor: 'water', floorGlow: 'water', wall: 'mossWall', wallH: 10, wallX: 5.0, ceil: 'mossVault', ceilH: 10,
    pillar: 'mossCol', pillarH: 9, arches: [60, 76, 70], archUp: 1, lamp: 'sarcophagus', props: 'crypt', light: null, parts: 'drip' },
  throat: { fog: [70, 44, 44], sky: ['#e6cfa0', '#a85a3c'], floor: 'marble', wall: 'flesh', wallH: 16, wallX: 5.6, ceil: null,
    pillar: 'ribCol', pillarH: 13, ribs: true, lamp: 'candelabra', props: 'throat', light: 'heaven', parts: 'feathers' },
  hell: { fog: [70, 8, 4], sky: ['#2a0303', '#ff5a14'], floor: 'hell', wall: null, ceil: null, pillar: null, parts: 'embers' },
};
Object.assign(STAGES, STAGES2); // missions 8-20 (src/stages-8-20.js)
function mixHex(a, b, k) {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (n, sh) => Math.round(lerp((n >> sh) & 255, (B >> sh) & 255, k));
  return `rgb(${ch(A, 16)},${ch(A, 8)},${ch(A, 0)})`;
}
const STAGE_OF = { 'rip-and-rattle': 'nave', 'iron-communion': 'tower', 'marrow-engine': 'ossuary', 'hymn-for-a-furnace': 'organ',
  'gallows-gallop': 'yard', 'sepulchre-stomp': 'crypt', 'thousand-mouth-choir': 'throat', ...STAGE_OF2 };
// rgba() strings with the alpha in 1/64 steps, built once and reused: particles and splats set a fill colour each, every
// frame, and building a new string each time was the bulk of the world's garbage (garbage collection pauses on iPhone)
const byDz = (a, b) => b.dz - a.dz;
// fog() colours that the hot paths ask for every frame (module constants: an array literal per call is garbage too)
const FOG_GIB = [80,8,17];
const FOG_BANNER = [70, 56, 40], FOG_CHAIN = [60, 54, 54], FOG_STUMP = [64, 56, 64], FOG_RIB = [236, 226, 200], FOG_RIBG = [200, 150, 70], FOG_BEAM = [90, 64, 46], FOG_MOSS = [50, 60, 56], FOG_BONE = [225, 215, 195];
const RGBAQ = new Map();
function rgbaQ(rgb, a) {
  let t = RGBAQ.get(rgb); if (!t) RGBAQ.set(rgb, t = []);
  const i = a > 0 ? (a < 1 ? Math.round(a * 64) : 64) : 0;
  return t[i] || (t[i] = `rgba(${rgb},${i / 64})`);
}
// lamps along the path: sprite, flame offsets [x, y] in units (x mirrors with the side), glow size
const LAMPS = {
  candelabra: { x: 3.9, flames: [[-0.3, 1.55], [0, 1.55], [0.3, 1.55]], r: 0.35, pool: 1 },
  skullCandle: { x: 3.4, flames: [[0, 0.7]], r: 0.4, pool: 0.7, col: 'green' },
  brazier: { x: 4.0, flames: [[0, 1.2]], r: 0.9, pool: 1.6 },
  lantern: { x: 3.7, flip: true, flames: [[0.42, 2.3]], r: 0.5, pool: 1.2 },
  sarcophagus: { x: 3.3, flames: [[0.86, 1.2], [0.98, 1.2]], r: 0.35, pool: 0.8 },
  ...LAMPS2,
};

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (n, m) => ((n % m) + m) % m;

export const SPEED = 6; // world units per second along the rail

// ---------------------------------------------------------------- enemy archetypes (original designs)
export const ENEMY_TYPES = {
  husk:     { name: 'Husk', hpMul: 1, h: 2.1, w: 1.0, fly: false },       // gaunt shambling ghoul
  bellow:   { name: 'Gorebellow', hpMul: 2.5, h: 2.5, w: 2.0, fly: false },// bloated demon with a belly-mouth
  shrieker: { name: 'Shrieker', hpMul: 0.5, h: 0.9, w: 1.6, fly: true },   // winged screaming skull
};
const ROSTER = {
  intro: ['husk'],
  verse: ['husk', 'husk', 'shrieker'],
  chorus: ['bellow', 'husk', 'husk', 'shrieker'],
  breakdown: ['bellow', 'husk'],
  solo: ['shrieker', 'shrieker', 'husk'],
  bridge: ['bellow', 'bellow', 'husk'], // the slow section brings the heavy, slow demons
  finale: ['bellow', 'husk', 'shrieker', 'husk'],
  outro: ['husk'],
};
const BASE_HP = { rookie: 2, headbanger: 3, moshpit: 4, brutal: 5 };
export const BOSS_BAR = 37; // notes from this bar onward belong to the boss

// Deterministic choreography: notes are grouped, in order, into the enemies they will kill.
export function planEncounters(notes, diffKey, sectionAtBar, BB = BOSS_BAR) {
  const plan = [];
  const slots = [-2.1, 2.1, 0, -1.1, 1.1, -2.6, 2.6, 0.5];
  let cur = null, typeIdx = 0, lastSec = null, n = 0;
  const bossNotes = [];
  for (const note of notes) {
    if (note.kind === 'dodge') continue; // no gun target or boss HP for evasions
    if (note.bar >= BB) { bossNotes.push(note); continue; }
    const sec = sectionAtBar(note.bar).key;
    if (sec !== lastSec) { typeIdx = 0; lastSec = sec; if (cur && cur.notes.length) cur = null; }
    if (!cur) {
      const roster = ROSTER[sec] || ROSTER.verse;
      const type = roster[typeIdx++ % roster.length];
      const hp = Math.max(1, Math.round(BASE_HP[diffKey] * ENEMY_TYPES[type].hpMul));
      cur = { id: plan.length, type, hp, notes: [], slot: slots[n++ % slots.length] };
      plan.push(cur);
    }
    cur.notes.push(note.id);
    if (cur.notes.length >= cur.hp) cur = null;
  }
  for (const e of plan) { e.hp = e.notes.length; }
  return { plan, bossNotes: bossNotes.map((n) => n.id) };
}

// remove the items failing `ok`, in place and in order (Array.filter would allocate a new array every frame)
function keep(arr, ok) { let j = 0; for (let i = 0; i < arr.length; i++) { const v = arr[i]; if (ok(v)) arr[j++] = v; } arr.length = j; }

// ---------------------------------------------------------------- the world
export class World {
  constructor(canvas, gore) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.gv = gore; this.g = gore.getContext('2d');
    this.parts = []; this.blood = []; this.decals = []; this.splats = []; this.casings = []; this.debris = [];
    this.enemies = []; this.boss = null;
    this.cam = { x: 0, y: 1.7, z: 0, yaw: 0, roll: 0, shake: 0, bob: 0, punch: 0 };
    this.flash = 0; this.flashColor = '255,255,255'; this.lightning = 0;
    this.env = 'nave'; this.stage = 'nave'; this.inf = 0; this.ruptureT = -1;
    this.broken = new Set();
    this.guns = { L: { kick: 0, flash: 0, slide: 0, shot: 0 }, R: { kick: 0, flash: 0, slide: 0, shot: 0 } };
    resetHeavy(this.guns.L); resetHeavy(this.guns.R);
    this.intensity = 0; this.rampage = 0; this.time = 0; this.songT = 0;
    this.glow = this.makeGlow();
    this.warm = this.makeGlow('255,150,60');
    this.redGlow = this.makeGlow('255,30,20');
    this.spr = bakeCast(); this.revolvers = makeRevolvers(); this.flashFr = muzzleFrames(); // HD-2D: every character and prop is a pixel-art sprite
    this.tex = { ...makeTextures(), ...makeStageTextures() }; this.gunSpr = makeGuns(); this.fogCache = new Map(); this.pats = {};
    this.dash = 0; this.camMode = 'menu'; this.introK = 0; this.gunRaise = 1; this.headFade = 0;
    this.player = { stand: 0, x: 0, fire: null, fireT: -9 };
    this.railZ = 0; this.hzK = 0.47; // the Deadbeat's place on the rail; horizon height (lower = camera tilted down)
    // HD-2D post-processing hooks (set by game.js when WebGL is available)
    this.post = false; this.fg = null; this.fx = null;
    this.raster = typeof location !== 'undefined' && /[?&]cgfloor\b/.test(location.search) ? null : new EnvRaster();
    this.focus = { y: 0.52, half: 0.17 }; this.focusT = { y: 0.52, half: 0.17 };
    this.light = { x: 0.5, y: 0.35, k: 0 };
  }

  get S() { return STAGES[this.env] || STAGES.nave; }
  setStage(songId) {
    this.sceneIndex=Math.max(0,Object.keys(STAGE_OF).indexOf(songId));prepare(this.sceneIndex);
    this.stage = this.env = STAGE_OF[songId] || 'nave'; this.inf = 0; this.fogCache.clear(); this.pats = {};
    stageTextures(this.tex, STAGES[this.env]); stageProps(this.spr.props, STAGE_PROPS[this.env] || []); // missions 8-20 build theirs on first use
  }
  fogColor(inf = this.inf) { // memoised: called hundreds of times a frame
    const S = this.S; if (this._fcInf === inf && this._fcS === S) return this._fc;
    const f = S.fog, k = inf * 0.75; this._fcInf = inf; this._fcS = S;
    return (this._fc = [lerp(f[0], 72, k), lerp(f[1], 10, k), lerp(f[2], 6, k)]);
  }
  // rgba() fill strings for the floor/ceiling fog rows, cached per fog colour (no string building per row)
  fogFill(fc, a) {
    let m = this._fogFills; if (!m || m.fc !== fc) { m = this._fogFills = { fc, s: new Array(129) }; }
    const i = Math.max(0, Math.min(128, Math.round(a * 128)));
    return m.s[i] || (m.s[i] = `rgba(${fc},${i / 128})`);
  }
  // Build every fogged texture, pattern and glow a stage needs before the song starts, so nothing is created mid-song.
  prewarm() {
    for(const side of ['L','R'])revolver(side);
    const S = this.S, names = [S.wall, S.pillar, 'banner', 'pillar'].filter((n, i, a) => n && this.tex[n] && a.indexOf(n) === i);
    for (const inf of [0, 1]) { const keep = this.inf; this.inf = inf; for (const n of names) for (let l = 0; l <= 9; l++) this.fogTex(n, l); this.inf = keep; }
    for (const st of [S, STAGES.hell]) { if (!st) continue; for (const k of ['floor', 'ceil']) if (st[k] && this.tex[st[k]]) this.pattern(st[k]); }
    this.greenGlow = this.greenGlow || this.makeGlow('170,255,120');
    for (const rgb of ['150,180,255', '255,60,40', '255,110,30', '255,220,140', '255,240,200']) this.glowOf(rgb);
    this.pixGun('L'); this.pixGun('R');
    warmHeavy(this.fx); warmHeavy(this.ctx); // the revolver sheets, on whichever layer the guns are drawn
    if (this.raster) { // the software floor reads its textures' pixels once: do that now, with the buffer, not on the first frame
      for (const st of [S, STAGES.hell]) if (st) for (const k of ['floor', 'ceil', 'wall']) if (st[k] && this.tex[st[k]]) this.raster.texel(this.tex[st[k]]);
      if (this.W) this.raster.size(this.W, this.H);
      this.raster.prewarmWalls(this);
    }
    // glows the stage skies, glints and glowing flakes of missions 8-20 ask for by colour
    for (const rgb of ['170,255,120', '255,110,60', '255,250,236', '255,210,120']) this.glowOf(rgb);
    if (S.flakes && S.flakes.glow) this.glowOf(S.flakes.c);
    { const keep = this.inf; for (let i = 0; i <= 16; i++) { this.inf = i / 16; this.skyStrip(false); } this.inf = keep; this.skyStrip(true); }
  }

  setForeground(cv) { this.fg = cv; this.fx = cv.getContext('2d'); if (this.W) { cv.width = this.W; cv.height = this.H; } }

  // look parameters for the post pass
  look() {
    const hell = this.env === 'hell', f = this.focus, t = this.focusT;
    f.y += (t.y - f.y) * 0.12; f.half += (t.half - f.half) * 0.12;
    return {
      focusY: f.y, focusHalf: f.half, blur: 1,
      threshold: hell ? 0.64 : this.S.threshold || ({ throat: 0.82, organ: 0.7, ossuary: 0.66 })[this.env] || 0.58, bloom: (0.45 + this.intensity * 0.12) * (1 - this.rampage * 0.5) * (hell ? 1 : this.S.bloomK || 1),
      raysK: this.light.k * 0.4 * (hell ? 1 : this.S.raysK || 1) * (1 - Math.min(1, this.flash * 2)) * (1 - this.rampage * 0.7) * (hell ? 0.5 : 1),
      lightX: this.light.x, lightY: this.light.y,
      rayCol: hell || this.inf > 0.5 ? [1.0, 0.45, 0.2] : this.S.rayCol || ({ moon: [0.6, 0.75, 1.0], bloodmoon: [1.0, 0.35, 0.28], furnace: [1.0, 0.55, 0.25], heaven: [1.0, 0.93, 0.78] })[this.S.light] || [1.0, 0.78, 0.55],
      ramp: this.rampage, vig: 0.55 + this.rampage * 0.25, warm: hell ? 1.04 : 1.0,
      // full-screen light painted in the shader: [lightning, flash, gunfire glow, haze], [horizon y, aspect]
      fxA: [this.lightning > 0 ? this.lightning : 0, this.flash > 0 ? this.flash : 0, this.muzLight > 0.01 ? this.muzLight : 0, hell ? 0.22 : 0.12 + this.intensity * 0.06],
      fxB: [this.HZ / this.H, this.W / this.H], flashCol: this.flashRgb(), hazeCol: hell ? [120 / 255, 30 / 255, 0] : [90 / 255, 40 / 255, 30 / 255],
    };
  }

  flashRgb() { if (this._fcStr !== this.flashColor) { this._fcStr = this.flashColor; this._fcRgb = this.flashColor.split(',').map((v) => +v / 255); } return this._fcRgb; }

  // texture pre-darkened toward the fog colour, 10 steps
  fogTex(name, lvl) {
    const hot = this.inf > 0.5, key = name + this.env + (hot ? '!' : '') + lvl;
    let c = this.fogCache.get(key); if (c) return c;
    const src = this.tex[name]; c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const x = c.getContext('2d'); x.drawImage(src, 0, 0);
    const fc = this.fogColor(hot ? 1 : 0).map((v) => v | 0).join(','); // baked at the bucket's end colour, so the burn needs no rebuild
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(${fc},${Math.min(0.97, lvl / 9)})`; x.fillRect(0, 0, c.width, c.height);
    this.fogCache.set(key, c); return c;
  }
  fogLvl(dz) { return Math.max(0, Math.min(9, Math.round(dz / 48 * 9))); }
  pattern(name) { return this.pats[name] || (this.pats[name] = this.ctx.createPattern(this.tex[name], 'repeat')); }

  makeGlow(rgb = '255,255,255') {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.3, `rgba(${rgb},0.5)`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c;
  }

  resize(w, h) {
    if (w === this.W && h === this.H) return; // a same-size reassignment would still clear and reallocate every layer
    this.cv.width = this.gv.width = w; this.cv.height = this.gv.height = h;
    this.W = w; this.H = h; this.F = h * 0.95; this.HZ = h * this.hzK;
    this.ctx.imageSmoothingEnabled = false; this.pats = {};
    if (this.fg) { this.fg.width = w; this.fg.height = h; }
  }

  reset() {
    resetHeavy(this.guns.L); resetHeavy(this.guns.R);
    this.dash = 0;
    this.parts.length = this.blood.length = this.decals.length = this.splats.length = this.casings.length = this.debris.length = 0;
    this.enemies = []; this.boss = null; this.env = 'nave'; this.stage = 'nave'; this.inf = 0; this.ruptureT = -1; this.broken.clear(); this.fogCache.clear(); this.pats = {};
    this.spray=[];this.guns.L.trace=this.guns.R.trace=0;this.cam.z = 0; this.cam.yaw = 0; this.flash = 0; this.rampage = 0; this.burning = false; this.railZ = 0; this.player.x = 0; this.player.fire = null;
  }

  // ---------------------------------------------------------------- menu camera: orbiting the Deadbeat, then into his head
  // k = 0: centred on the front of the hunter. k = 1: first person, looking down the nave.
  menuCam(k) {
    const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const u=clamp((k-.035)/.715,0,1), orbit=u*u*(3-2*u);
    const push=clamp((k-.6)/.4,0,1);
    const th=Math.PI*(1-orbit),R=2.62*(1-push*push*(3-2*push));
    const cam=this.cam;
    cam.x=Math.sin(th)*R;cam.z=-Math.cos(th)*R;
    cam.y=lerp(1.02,1.32,orbit)+.44*ease(push);
    this.hzK=.47;this.HZ=this.H*.47;
    cam.yaw=-th;cam.roll=0;
    this.headFade=clamp((.82-R)/.5,0,1);
    this.camR = R; this.camTh = th;
  }

  proj(x, y, z) {
    const cam = this.cam, ox = x - cam.x, oz = z - cam.z;
    let rx = ox, dz = oz;
    if (cam.yaw) { const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); rx = ox * c - oz * s; dz = ox * s + oz * c; }
    if (dz < 0.3) return null;
    const s = this.F / dz;
    return { x: this.W / 2 + rx * s, y: this.HZ - (y - cam.y) * s, s, dz };
  }

  // proj() into a caller-owned object: returns it, or null when behind the camera
  projTo(o, x, y, z) {
    const cam = this.cam, ox = x - cam.x, oz = z - cam.z;
    let rx = ox, dz = oz;
    if (cam.yaw) { const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); rx = ox * c - oz * s; dz = ox * s + oz * c; }
    if (dz < 0.3) return null;
    const s = this.F / dz;
    o.x = this.W / 2 + rx * s; o.y = this.HZ - (y - cam.y) * s; o.s = s; o.dz = dz;
    return o;
  }

  fog(rgb, dz, light = 1) { // the colour string is cached (a new string per call was garbage on every gib, every frame)
    const f = Math.round(clamp(dz / 48, 0, 1) * 64) / 64;
    const fc = this.fogColor();
    const r = lerp(rgb[0] * light, fc[0], f) | 0, g = lerp(rgb[1] * light, fc[1], f) | 0, b = lerp(rgb[2] * light, fc[2], f) | 0;
    const m = this._fogS || (this._fogS = new Map()), k = (r << 16) | (g << 8) | b;
    let str = m.get(k); if (str) return str;
    if (m.size > 4096) m.clear();
    m.set(k, str = `rgb(${r},${g},${b})`); return str;
  }

  // ---------------------------------------------------------------- spawning
  spawnEnemy(p, t) {
    const T = ENEMY_TYPES[p.type];
    this.enemies.push({
      ...p, maxHp: p.hp, alive: true, dying: false, deathT: 0, spawnT: t, plannedDeath: p.death, firstNote: p.first,
      x: p.slot, y: T.fly ? 2.6 : 0, dz: 26, kb: 0, hitFlash: 0, attackT: -9, wob: Math.random() * TAU, T,
    });
  }

  // The mission's boss (src/bosses.js). Its sprite set is baked here, before the song: a tinted copy of one of the cast,
  // so drawing it costs the same as drawing the Cantor.
  setBoss(def) {
    const look = def?.look || 'cantor', base = { cantor: 'cantor', wraith: 'shrieker', king: 'husk', fiend: 'bellow' }[look] || 'cantor';
    const key = look + (def?.tint || '');
    if (this.bossDef && this.bossKey === key) { this.bossDef = def; return; }
    const src = this.spr[base];
    const set = !def?.tint ? src : src.map((fr) => {
      const cv = document.createElement('canvas'); cv.width = fr.img.width; cv.height = fr.img.height;
      const x = cv.getContext('2d'); x.drawImage(fr.img, 0, 0);
      x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgb(${def.tint})`; x.fillRect(0, 0, cv.width, cv.height);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(fr.img, 0, 0); // keep the sprite's own alpha
      x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.25; x.fillStyle = `rgb(${def.tint})`; x.fillRect(0, 0, cv.width, cv.height);
      return { ...fr, img: cv };
    });
    const size = { cantor: 1, wraith: 3.5, king: 3.5, fiend: 2.4 }[look] * (def?.scale || 1);
    this.bossDef = def; this.bossKey = key; this.bossSpr = { set, look, size, lift: look === 'wraith' ? 1.6 : 0 };
  }

  spawnBoss(t, hp) {
    this.boss = { hp, maxHp: hp, spawnT: t, reveal: 0, alive: true, dying: false, deathT: 0, hitFlash: 0, x: 0, dz: 17, attackT: -9, phase: 1, pipes: 0, enraged: false, atkDir: 0 };
    for (const e of this.enemies) if (e.alive && !e.dying) this.killEnemy(e, { style: 'burn', perfect: false });
  }

  // ---------------------------------------------------------------- per frame update
  update(dt, songT, ctx) {
    this.time += dt; this.songT = songT;
    const cam = this.cam;
    cam.shake = Math.max(0, cam.shake - dt * 6);
    if (this.burning && this.inf < 1) { this.inf = Math.min(1, this.inf + dt * 0.8); }
    cam.punch = Math.max(0, cam.punch - dt * 5);
    if (this.camMode === 'fp') {
      cam.yaw = 0; this.headFade = Math.max(0, this.headFade - dt * 3);
      this.railZ = Math.max(0, songT) * SPEED;
      this.player.x = Math.sin(Math.max(0, songT) * 0.37) * 0.35;
      cam.z = this.railZ; cam.x = this.player.x + this.dash * 1.18;
      cam.y = 1.7 + Math.sin(this.railZ*1.98)*.037 - .18*Math.abs(this.dash); this.hzK = .47 + .004*Math.sin(this.railZ*1.98); this.HZ = this.H*this.hzK;
      cam.roll = -.045*this.dash + Math.sin(songT * 0.5) * 0.015 + (Math.random() - 0.5) * cam.shake * 0.04;
      this.gunRaise = Math.min(1, this.gunRaise + dt * 2.2);
    } else {
      this.player.stand = this.camMode === 'intro' ? Math.min(1, this.player.stand + dt * 2.5) : Math.max(0, this.player.stand - dt * 1.5);
      this.railZ = 0; this.player.x = 0;
      this.menuCam(this.camMode === 'intro' ? this.introK : 0);
      this.gunRaise = 0;
    }
    this.flash = Math.max(0, this.flash - dt * 3.5);
    this.muzLight = Math.max(0, (this.muzLight || 0) - dt * 9);
    this.lightning = Math.max(0, this.lightning - dt * 4);
    for (const s of ['L', 'R']) { const g = this.guns[s]; g.trace=Math.max(0,(g.trace||0)-dt);g.kick = Math.max(0, g.kick - dt * 7); g.flash = Math.max(0, g.flash - dt * 18); g.slide = Math.max(0, g.slide - dt * 10); }

    stepHeavy(this.guns.L,dt); stepHeavy(this.guns.R,dt);

    // enemies approach to their planned killing distance; survivors close in further
    for (const e of this.enemies) {
      e.wob += dt * (e.T.fly ? 6 : 3);
      e.hitFlash = Math.max(0, e.hitFlash - dt * 8);
      e.kb = Math.max(0, e.kb - dt * 3);
      if (e.dying) continue;
      const span = Math.max(0.6, e.plannedDeath - e.spawnT);
      const k = clamp((songT - e.spawnT) / span, 0, 1.6);
      const target = k <= 1 ? lerp(26, 8.5 + (e.id % 3) * 0.8, 1 - (1 - k) * (1 - k)) : lerp(8.5, 5.2, clamp(k - 1, 0, 0.6) / 0.6);
      e.dz = target + e.kb;
      if (e.T.fly) e.y = 2.4 + Math.sin(e.wob) * 0.35;
    }
    this.enemies = this.enemies.filter((e) => !(e.dying && songT - e.deathT > 1.2) && e.dz > 1);
    if (this.boss) {
      const b = this.boss; b.hitFlash = Math.max(0, b.hitFlash - dt * 6); b.reveal = clamp((songT - b.spawnT) / 2.05, 0, 1);
      b.phase = b.enraged ? (b.hp / b.maxHp > 0.33 ? 2 : 3) : 1;
      b.pipes = Math.max(0, b.pipes - dt * 3);
      if (b.dying) {
        const d = (songT - b.deathT)/(b.duration||1);
        if (d < 1) { b.hitFlash = Math.max(b.hitFlash, (Math.floor(d * 14) % 2) ? 0.9 : 0.2); this.cam.shake = Math.max(this.cam.shake, 0.8 + d * 1.2); b.pipes = 1; }
        if (b.burstT && songT >= b.burstT) { b.burstT = 0; this.bossBurst(); }
      }
    }

    this.updateParticles(dt);
    this.intensity = lerp(this.intensity, ctx.intensity, dt * 2);
    if (this.post) { // dust drifting through the light, spawned in front of the camera wherever it looks
      const fx = Math.sin(cam.yaw || 0), fz = Math.cos(cam.yaw || 0), hell = this.env === 'hell';
      this.motes = (this.motes || 0) + dt * (this.camMode === 'fp' ? 40 : 26);
      for (let i = 0; i < Math.floor(this.motes); i++) {
        const near = Math.random() < 0.18, d = near ? rand(1, 3.5) : rand(3, 26), lat = rand(-1, 1) * (near ? 1.8 : 0.6 + d * 0.55);
        this.parts.push({ k: near ? 'bokeh' : 'mote', x: cam.x + fx * d + fz * lat, y: near ? cam.y + rand(-1.5, 1.2) : rand(0.3, 8), z: cam.z + fz * d - fx * lat,
          vx: rand(-0.12, 0.12), vy: rand(-0.05, 0.12) + (hell ? 0.3 : 0), vz: rand(-0.12, 0.12) + (this.camMode === 'fp' ? SPEED * 0.85 : 0), life: rand(2.5, 5.5), t: 0, ph: rand(0, TAU),
          cool: !hell && Math.random() < 0.3, c: hell ? (Math.random() < 0.5 ? '255,140,60' : '255,90,40') : (Math.random() < 0.7 ? '255,224,170' : '200,210,255') });
      }
      this.motes %= 1;
    }
    const P = this.S.parts;
    if (P === 'rain') for (let i = 0; i < dt * 220; i++) this.parts.push({ k: 'rain', x: cam.x + rand(-9, 9), y: rand(2, 10), z: cam.z + rand(1, 26), vx: -0.8, vy: -22, life: 0.5, t: 0 });
    if (P === 'drip' && Math.random() < dt * 14) this.parts.push({ k: 'drip', x: rand(-4, 4), y: this.S.ceilH - 0.2, z: cam.z + rand(3, 24), vx: 0, vy: -1, life: 3, t: 0 });
    if (this.S.flakes && this.env !== 'hell') spawnFlakes(this, dt, rand, SPEED);
    if (P === 'feathers') for (let i = 0; i < dt * 16; i++) this.parts.push({ k: 'feather', x: cam.x + rand(-7, 7), y: rand(5, 11), z: cam.z + rand(2, 28), vx: rand(-0.3, 0.3), vy: -rand(0.5, 1.1), vz: this.camMode === 'fp' ? SPEED * 0.3 : 0, life: rand(4, 7), t: 0, ph: rand(0, TAU) });
    // ambient embers / ash, more with intensity
    const want = ((this.env === 'hell' ? 0.9 : 0.35) + this.intensity * 0.8) * (P === 'embers' ? 2.5 : P === 'rain' || P === 'drip' ? 0.3 : 1) + this.inf * 1.5;
    if (Math.random() < want * dt * 30) {
      this.parts.push({ k: 'ember', x: rand(-6, 6), y: rand(0, 6), z: cam.z + rand(4, 30), vx: rand(-0.3, 0.3), vy: rand(0.4, 1.4), vz: rand(-1, 1), life: rand(1.5, 3), t: 0, c: this.env === 'hell' ? '255,120,30' : '255,170,90' });
    }
  }

  onDrum(type, songT) {
    const cam = this.cam;
    if (type === 'k') cam.bob = 1;
    if (type === 's') { cam.punch = Math.max(cam.punch, 0.35); this.candleFlick = 1; }
    if (type === 'c' && this.S.parts === 'rain' && Math.random() < 0.35) this.lightning = 0.8;
    if (type === 'c') { this.flash = Math.max(this.flash, 0.22 + this.intensity * 0.2); this.flashColor = this.env === 'hell' ? '255,80,30' : '255,220,190'; cam.shake = Math.max(cam.shake, 0.4); }
    if (type === 'n') { // breakdown: china hits crack the nave
      this.lightning = 1; cam.shake = Math.max(cam.shake, 1);
      if (this.env === 'nave') {
        const idx = Math.floor((cam.z + 14) / 6) + (Math.random() < 0.5 ? 0 : 1);
        const side = Math.random() < 0.5 ? -1 : 1;
        if (!this.broken.has(idx * side)) { this.broken.add(idx * side); this.crumble(side * 4.6, idx * 6, 18); }
      }
    }
  }

  rupture() { // finale: the nave is torn open to the hell sky; every other stage catches fire
    if (this.env === 'nave') this.env = 'hell'; else this.burning = true; this.ruptureT = this.songT; this.flash = 1; this.flashColor = '255,60,20'; this.cam.shake = 2;
    for (let i = 0; i < 140; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.debris.push({ x: side * rand(4, 6), y: rand(0, 10), z: this.cam.z + rand(2, 30), vx: side * rand(2, 9), vy: rand(2, 10), vz: rand(-2, 4), r: rand(0.2, 0.9), rot: rand(0, TAU), vr: rand(-6, 6), life: rand(2, 4), t: 0, c: [rand(50, 80), rand(40, 60), rand(50, 70)] });
    }
  }

  crumble(x, z, n) {
    for (let i = 0; i < n; i++) this.debris.push({ x: x + rand(-0.5, 0.5), y: rand(1, 9), z: z + rand(-0.5, 0.5), vx: -Math.sign(x) * rand(0.5, 3), vy: rand(-1, 3), vz: rand(-1, 1), r: rand(0.2, 0.6), rot: rand(0, TAU), vr: rand(-5, 5), life: rand(1.5, 3), t: 0, c: [80, 70, 78] });
  }

  // ---------------------------------------------------------------- combat events
  enemyPos(e) {
    // Keep the full encounter and its hit particles in a narrow camera's field of view.
    const spread = Math.min(1, this.W / this.H * 1.08);
    const x = e.x + Math.sin(e.wob * 0.5) * 0.15;
    return { x: this.cam.x + (x-this.cam.x)*spread, y: e.y, z: this.railZ + e.dz };
  }

  // Project the barrel from the current weapon transform, including dodge, bob and recoil.
  drawTrace(c,gun,x,y,side) {
    if(!(gun.trace>0))return;
    const m=c.getTransform(),sx=m.a*x+m.c*y+m.e,sy=m.b*x+m.d*y+m.f;
    const dx=this.W*gun.tx-sx,dy=this.H*gun.ty-sy;
    const age=clamp(1-gun.trace/.112,0,1),u=Math.min(1,.32+age*2.15);
    c.save();c.resetTransform();c.globalCompositeOperation='lighter';
    c.beginPath();c.moveTo(sx,sy);c.lineTo(sx+dx*u,sy+dy*u);
    c.globalAlpha=(1-age)*.25;c.lineWidth=this.H*.010;
    c.strokeStyle=side==='L'?'#ff9032':'#7ac8ff';c.stroke();
    c.globalAlpha=(1-age)*.96;c.lineWidth=Math.max(.85,this.H*.0036);c.strokeStyle='#fff3d1';c.stroke();
    c.restore();
  }

  muzzle(side, both, perfect, stray=false, shotInterval=0) {
    const g = this.guns[side];
    g.trace=.112;g.tx=stray?rand(.12,.88):.5;g.ty=stray?rand(.12,.74):.46;
    g.kick = 1; g.flash = 1; g.slide = 1; g.shot = (g.shot || 0) + 1; this.muzLight = both ? 1 : perfect ? 0.85 : 0.65;
    fireHeavy(g,both,shotInterval);
    this.cam.shake = Math.max(this.cam.shake, both ? 0.9 : perfect ? 0.45 : 0.25);
    // shell casing ejects outward from the gun (screen space, normalized)
    // revolvers: no ejected casings
    // smoke at the muzzle
    const pl = this.player; pl.fire = both ? 'B' : side; pl.fireT = this.time;
    const m = this.muzzlePos(side);
    for (let i = 0; i < 2; i++) this.parts.push({ k: 'smoke', x: m.x, y: m.y, z: m.z, vx: rand(-0.2, 0.2), vy: rand(0.3, 0.7), vz: SPEED * 0.8 + rand(-0.3, 0.3), life: rand(0.5, 0.9), t: 0, r: rand(0.08, 0.14) });
    if (both) { const o = this.muzzlePos(side === 'L' ? 'R' : 'L'); this.parts.push({ k: 'smoke', x: o.x, y: o.y, z: o.z, vx: 0, vy: 0.5, vz: SPEED * 0.8, life: 0.7, t: 0, r: 0.1 }); }
  }

  // world position of a gun muzzle in the Deadbeat's hand
  muzzlePos(side) {
    const s = side === 'L' ? -1 : 1;
    if (this.camMode === 'fp') return { x: this.cam.x + s * 0.55, y: this.cam.y - 0.45, z: this.railZ + 1.0 }; // the guns in his hands, first person
    return { x: this.player.x + s * 0.72, y: 1.78, z: this.railZ + 0.15 };
  }
  tracer(side, x, y, z) {
    if(this.camMode==='fp')return; // traced on the weapon layer
    const m = this.muzzlePos(side);
    this.parts.push({ k: 'tracer', x: m.x, y: m.y, z: m.z, x2: x, y2: y, z2: z, life: 0.09, t: 0, c: side === 'L' ? '255,190,90' : '170,235,255' });
    if (side && this.camMode !== 'fp') { const o = side; this.parts.push({ k: 'flash', side: o, x: m.x, y: m.y, z: m.z, life: 0.07, t: 0 }); }
  }

  hitEnemy(e, { side, perfect, both, rampage }) {
    const p = this.enemyPos(e);
    this.tracer(side, p.x, p.y + (e.T.fly ? 0 : e.T.h * 0.6), p.z);
    if (both) this.tracer(side === 'L' ? 'R' : 'L', p.x, p.y + (e.T.fly ? 0 : e.T.h * 0.5), p.z);
    e.hitFlash = 1; e.kb += both ? 1.2 : 0.55;
    const n = (perfect ? 14 : 8) * (rampage ? 2 : 1);
    const hy = p.y + (e.T.fly ? 0 : e.T.h * rand(0.45, 0.85));
    this.bloodBurst(p.x + (side === 'L' ? -0.15 : 0.15), hy, p.z - 0.2, n, side === 'L' ? 1 : -1, perfect ? 1.4 : 1);
  }

  bloodBurst(x, y, z, n, dir = 0, power = 1) {
    // A short, expanding impact stain sits under the rain of individual drops.
    const spray=this.spray??=[];
    if(spray.length===8)spray.shift();
    spray.push({x,y,z,dir,power,t:0,index:(Math.random()*6)|0});
    n=Math.ceil(n*(1.19+.16*this.rampage));
    for (let i = 0; i < n; i++) {
      this.drop(x, y, z, dir * rand(0.5, 3) * power + rand(-1.5, 1.5), rand(0.5, 4.5) * power, rand(-2.5, 3), rand(.021,.068), .8);
    }
    // some blood flies at the camera -> screen splats at the edges
    if (z - this.railZ < 9 && Math.random() < (.36+.2*this.rampage) * power) this.screenSplat(1);
  }

  screenSplat(count) {
    for (let i = 0; i < count; i++) {
      // keep splats out of the central band where rhythm indicators travel
      const left = Math.random() < 0.5;
      const x = left ? rand(0.0, 0.14) : rand(0.86, 1.0);
      const y = Math.random() < 0.5 ? rand(0.0, 0.18) : rand(0.8, 1);
      this.splats.push({x,y,r:rand(.052,.094),t:0,life:rand(.63,1.32),drip:rand(.013,.034)});
    }
    const cap = 4; if (this.splats.length > cap) this.splats.splice(0, this.splats.length - cap);
  }

  killEnemy(e, { style = 'auto', perfect = false, rampage = false, side = 'R' } = {}) {
    if (e.dying) return;
    e.dying = true; e.alive = false; e.deathT = this.songT;
    const p = this.enemyPos(e);
    const big = (perfect ? 1.4 : 1) * (rampage ? 1.6 : 1);
    const type = e.type;
    e.deathStyle = style === 'auto' ? (type === 'bellow' ? 'explode' : type === 'shrieker' ? 'shatter' : (e.id % 2 ? 'split' : 'blown')) : style;
    if (rampage && e.deathStyle !== 'burn') e.deathStyle = 'explode';
    const midY = p.y + (e.T.fly ? 0 : e.T.h * 0.55);
    this.bloodBurst(p.x, midY, p.z, Math.round((type === 'bellow' ? 70 : 34) * big), side === 'L' ? 1 : -1, 1.6 * big);
    const col = type === 'bellow' ? [150, 96, 84] : type === 'shrieker' ? [220, 210, 190] : [92, 104, 84];
    const nG = type === 'bellow' ? 16 : 9; // Rampage kills throw them harder (big), not more of them: every gib costs a fill and a trail
    for (let i = 0; i < nG; i++) {
      this.debris.push({ gib: true, x: p.x, y: midY, z: p.z, vx: rand(-5, 5) * big, vy: rand(2, 9) * big, vz: rand(-2, 6), r: rand(0.047, 0.145) * (type === 'bellow' ? 1.3 : 1), rot: rand(0, TAU), vr: rand(-12, 12), life: 2.5, t: 0, c: col, bone: Math.random() < 0.3 });
    }
    if (e.deathStyle === 'explode' || e.deathStyle === 'burn') {
      this.parts.push({ k: 'boom', x: p.x, y: midY, z: p.z - 0.3, life: 0.55, t: 0, r: (type === 'bellow' ? 2.6 : 1.6) * big });
      for (let i = 0; i < 10; i++) this.parts.push({ k: 'fire', x: p.x, y: midY, z: p.z, vx: rand(-4, 4), vy: rand(0, 5), vz: rand(-2, 2), life: rand(0.4, 0.9), t: 0, r: rand(0.3, 0.7) });
    }
    if (e.deathStyle === 'shatter') for (let i = 0; i < 14; i++) this.debris.push({ gib: true, x: p.x, y: midY, z: p.z, vx: rand(-6, 6), vy: rand(-2, 6), vz: rand(-3, 3), r: rand(0.04, 0.095), rot: rand(0, TAU), vr: rand(-20, 20), life: 1.5, t: 0, c: [235, 228, 210], bone: true });
    this.cam.shake = Math.max(this.cam.shake, type === 'bellow' ? 1.3 : 0.6);
    if (perfect || rampage) this.flash = Math.max(this.flash, 0.18);
    this.decalAt(p.x, p.z, type === 'bellow' ? 2.2 : 1.3);
  }


  enemyAttack(e) {
    e.attackT = this.songT;
    this.cam.shake = Math.max(this.cam.shake, 1.2);
  }

  hitBoss({ side, perfect, both, rampage }) {
    const b = this.boss; if (!b || !b.alive) return;
    b.hitFlash = 1; b.pipes = 1;
    const z = this.railZ + b.dz;
    const wy = 5.2 + rand(-1.4, 1.4);
    this.tracer(side, b.x, wy, z - 1); if (both) this.tracer(side === 'L' ? 'R' : 'L', b.x, wy, z - 1);
    this.bloodBurst(b.x + (side === 'L' ? -1 : 1) * rand(0.3, 1.6), wy, z - 1, (perfect ? 18 : 10) * (rampage ? 2 : 1), side === 'L' ? 1 : -1, 1.5);
    if (both) this.parts.push({ k: 'boom', x: b.x + rand(-1, 1), y: wy, z: z - 1.2, life: 0.4, t: 0, r: 1.4 });
  }

  // The boss's death, about 3 s: for the first second it convulses, flickering white, with explosions bursting out
  // across its body one after another; then it bursts (bossBurst) and its remains sink, tilt and burn away.
  killBoss() {
    const b = this.boss; if (!b || !b.alive) return;
    b.alive = false; b.dying = true; b.deathT = this.songT; b.burstT = this.songT + 1.0;
    const z = this.railZ + b.dz, sz = this.bossSpr?.size || 1, sp = Math.min(3.5, 2.2 * sz);
    for (let k = 0; k < 3; k++) this.parts.push({ k: 'boom', x: b.x + rand(-sp, sp), y: rand(2.5, 8.5), z: z - 1, life: 0.45, t: -k * 0.11, r: rand(1.2, 2.4) });
    this.bloodBurst(b.x, 5.5, z - 1, 60, 0, 1.8);
    this.flash = 0.6; this.flashColor = '255,240,220'; this.cam.shake = 2.4;
  }
  bossBurst() {
    const b = this.boss; if (!b) return;
    const z = this.railZ + b.dz;
    scatterBoss(this,b);
    const rage=b.execution?.rage;
    // Two fans of blood and a low spray travel on the existing particle budget.
    for(const side of [-1,1]){
      this.bloodBurst(b.x+side*.57,4.45,z-.6,rage?35:25,side,1.85);
      for(let j=0;j<19;j++){
        const u=j/18;
        this.drop(b.x+side*.63,4.1+u,z-.8,side*(3+u*5),1.9+Math.sin(u*3)*2.5+rand(-.3,.3),-1-u,.105-.056*u,.82);
      }
    }
    this.bloodBurst(b.x,3,z-.2,20,0,1.18);
    this.flash=.31;this.flashColor='255,155,114';this.cam.shake=2.6;
    this.screenSplat(6);
  }

  impactSpark(side) { // shot that hits no enemy: sparks on the far wall
    const z = this.railZ + rand(10, 18), x = (side === 'L' ? 1 : -1) * rand(0.5, 3), y = rand(1, 4);
    this.tracer(side, x, y, z);
    for (let i = 0; i < 6; i++) this.parts.push({ k: 'spark', x, y, z, vx: rand(-3, 3), vy: rand(-1, 4), vz: rand(-3, 0), life: rand(0.2, 0.4), t: 0 });
  }

  decalAt(x, z, r) {
    this.decals.push({x,z,r:r*.8});
    if (this.decals.length > 90) this.decals.shift();
  }

  // a blood drop, from the pool when there is one (same fields in the same order either way)
  drop(x, y, z, vx, vy, vz, r, life) {
    const b = this.bloodFree && this.bloodFree.pop();
    if (!b) { this.blood.push({ x, y, z, vx, vy, vz, r, t: 0, life, landed: false, splat: false }); return; }
    b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.vz = vz; b.r = r; b.t = 0; b.life = life; b.landed = false; b.splat = false;
    this.blood.push(b);
  }

  updateParticles(dt) {
    const G = 14;
    for (const b of this.blood) {
      b.t += dt; b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y <= 0 && !b.landed) { b.landed = true; if (Math.random() < 0.22) this.decals.push({ x: b.x, z: b.z, r: b.r * 4 }); }
      if (b.z - this.cam.z < 0.6 && !b.splat) { b.splat = true; if (Math.random() < 0.25) this.screenSplat(1); }
    }
    const cz = this.cam.z, cap = [700, 420, 260, 200][this.q || 0];
    { // spent drops go back to the pool (a gib bleeds about nine a second: those were all new objects)
      const B = this.blood, free = this.bloodFree || (this.bloodFree = []); let j = 0;
      for (let i = 0; i < B.length; i++) { const b = B[i]; if (!b.landed && b.t < b.life && b.z - cz > 0.4) B[j++] = b; else if (free.length < 800) free.push(b); }
      B.length = j;
      if (j > cap) { for (let i = 0; i < j - cap; i++) if (free.length < 800) free.push(B[i]); B.splice(0, j - cap); } // oldest first
    }
    const pcap = [600, 380, 240, 180][this.q || 0];
    if (this.parts.length > pcap) this.parts.splice(0, this.parts.length - pcap);
    for (const d of this.debris) {
      d.t += dt; d.vy -= G * 0.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rot += d.vr * dt;
      if (d.y < d.r * 0.5) { d.y = d.r * 0.5; d.vy *= -0.3; d.vx *= 0.6; d.vz *= 0.6; d.vr *= 0.5; if (d.gib && !d.bled) { d.bled = true; this.decals.push({ x: d.x, z: d.z, r: d.r * 2.2 }); } }
      if(d.piece)trail(this,d,dt);
      if (d.gib && Math.random() < dt * 9) this.drop(d.x, d.y, d.z, d.vx * 0.2, 0.5, 0, 0.04, 1);
    }
    keep(this.debris, (d) => d.t < d.life && d.z - cz > 0.4);
    const gcap = [120, 80, 56, 40][this.q || 0];
    if (this.debris.length > gcap) this.debris.splice(0, this.debris.length - gcap);
    keep(this.decals, (d) => d.z - cz > -2); // floor blood behind the camera is never seen again
    const dcap = [140, 100, 70, 50][this.q || 0]; // every push counts (landed drops and gibs used to skip the cap)
    if (this.decals.length > dcap) this.decals.splice(0, this.decals.length - dcap);
    for (const p of this.parts) {
      p.t += dt;
      if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.vz) p.z += p.vz * dt; }
      if (p.k === 'fire') { p.vy += 3 * dt; }
      if (p.k === 'drip') { p.vy -= 14 * dt; if (p.y <= 0.02) { p.t = p.life; this.parts.push({ k: 'splash', x: p.x, y: 0.02, z: p.z, life: 0.4, t: 0 }); } }
      if (p.k === 'feather') { p.x += Math.sin(this.time * 2 + p.ph) * dt * 0.6; }
      if (p.k === 'spark') { p.vy -= 10 * dt; }
    }
    keep(this.parts, (p) => p.t < p.life);
    for (const c of this.casings) { c.t += dt; c.vy += 3.2 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt; }
    keep(this.casings, (c) => c.t < 1.2 && c.y < 1.2);
    if(this.spray?.length){
      for(const hit of this.spray)hit.t+=dt;
      keep(this.spray,h=>h.t<.29);
    }
    for (const s of this.splats) s.t += dt;
    keep(this.splats, (s) => s.t < s.life);
    keep(this.decals, (d) => d.z > cz - 2);
  }

  // ---------------------------------------------------------------- HD-2D look: where the light comes from, where the lens focuses
  lightAt(x, y, k) { const c = this.lightCand; if (!c || k > c.k) { const o = this._lc || (this._lc = { x: 0, y: 0, k: 0 }); o.x = x; o.y = y; o.k = k; this.lightCand = o; } } // one reused object

  updateLook() {
    const W = this.W, H = this.H, L = this.light, c = this.lightCand;
    let tk = 0;
    if (c) {
      const ex = Math.min(c.x + W * 0.1, W * 1.1 - c.x) / (W * 0.25), ey = Math.min(c.y + H * 0.1, H * 1.0 - c.y) / (H * 0.25);
      const on = clamp(Math.min(ex, ey), 0, 1);
      if (on > 0) { L.x = c.x / W; L.y = c.y / H; tk = c.k * on; }
    }
    L.k += (tk - L.k) * 0.15;
    const ft = this.focusT;
    if (this.playerFocus) { ft.y = this.playerFocus.y; ft.half = this.playerFocus.half; }
    else if (this.boss) { ft.y = 0.42; ft.half = 0.32; }
    else { ft.y = 0.5; ft.half = 0.22; }
    this.playerFocus = null; this.lightCand = null;
  }

  // ================================================================= drawing
  draw() {
    const c = this.ctx, g = this.g, W = this.W, H = this.H, cam = this.cam;
    const bob = Math.sin(this.time * 30) * cam.shake * 2;
    c.save(); g.clearRect(0, 0, W, H); g.save();
    for (const x of [c, g]) {
      x.translate(W / 2, H / 2); x.rotate(cam.roll); x.translate(-W / 2 + bob, -H / 2 + cam.punch * 3 + Math.cos(this.time * 27) * cam.shake * 1.5);
    }
    const T = this.prof ? [] : null, mark = T ? (n) => T.push([n, performance.now()]) : () => {};
    mark('start'); if(hall(this,c)) this.drawFloor(c,g,true); else { this.drawBackground(c); mark('bg');
    const soft = !!this.raster; // floor, ceiling and walls in one software-rendered image (see envraster.js)
    if (soft) { this.raster.render(this); mark('ceil'); this.raster.blit(c, this); mark('blit'); }
    else { if (this.S.ceil) this.drawCeiling(c); mark('ceil'); }
    this.drawFloor(c, g, soft); mark('floor');
    if (this.env === 'hell') this.drawHell(c);
    else { if (this.S.wall && !soft) this.drawWalls(c); mark('walls'); this.drawNave(c); }
    } mark('nave');
    // depth-sorted: enemies, boss, debris, particles
    // pooled records, no closures: this list was two new objects per enemy and per gib every frame (garbage that
    // Safari collects in pauses, and Rampage fills the air with gibs)
    const pool = this._items || (this._items = []), items = this._list || (this._list = []); let n = 0;
    const add = (dz, t, o) => { const it = pool[n] || (pool[n] = { dz: 0, t: 0, o: null }); it.dz = dz; it.t = t; it.o = o; items[n++] = it; };
    const rel = this.railZ - cam.z;
    for (const e of this.enemies) add(e.dz + rel, 0, e);
    if (this.boss) add(this.boss.dz + rel, 1, this.boss);
    for (const d of this.debris) add(d.z - cam.z, 2, d);
    const pp = this.projTo(this._pp || (this._pp = {}), this.player.x, 0, this.railZ), sp = this.camMode === 'menu' ? this.proj(-0.78, 0, 0.12) : null;
    if (pp && this.camMode !== "fp") add(pp.dz, 3, pp); // the Deadbeat himself, always on screen now (and his ruined column in the menu)
    if (sp) add(sp.dz + 0.01, 4, sp);
    items.length = n;
    items.sort(byDz);
    for (let i = 0; i < n; i++) {
      const it = items[i], o = it.o;
      if (it.t === 0) this.drawEnemy(c, o); else if (it.t === 1) this.drawBoss(c, o); else if (it.t === 2) this.drawDebris(o.gib&&!o.bone?g:c, o);
      else if (it.t === 3) this.drawPlayer(c, o); else this.drawStump(c, o);
      it.o = null;
    }
    mark('sprites'); this.drawParts(c); mark('parts');
    this.drawBlood(g); mark('blood');
    c.restore(); g.restore();
    // full-screen effects (not shaken)
    if (!this.post) { // with the lighting on, post.js applies these in its shader (look().fxA ...)
    if (this.lightning > 0) { c.fillStyle = `rgba(200,210,255,${this.lightning * 0.35})`; c.fillRect(0, 0, W, H); }
    if (this.flash > 0) { c.fillStyle = `rgba(${this.flashColor},${this.flash * 0.5})`; c.fillRect(0, 0, W, H); }
    if (this.muzLight > 0.01) { // gunfire lights up the hall
      const ov = this.gradeOv(), r = H * 1.1; // baked (no gradient built per frame), clipped to the screen
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, this.muzLight);
      c.drawImage(ov.muz, W / 2 - r, H * 0.95 - r, r * 2, r * 2);
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
    mark('fx'); this.drawGrade(c); mark('grade');
    }
    if (this.fx) this.fx.clearRect(0, 0, W, H);
    if (this.camMode === 'fp') {
      const guns = this.post && this.fx ? this.fx : c;
      if (this.dash) {
        guns.save();
        guns.translate(W/2-H*this.dash*.115,H*(1+.09*Math.abs(this.dash)));
        guns.rotate(-this.dash*.14);
        guns.translate(-W/2,-H);
      }
      this.drawGuns(guns);
      if (this.dash) guns.restore();
    } // first person: the guns ride on top, out of the bloom
    mark('guns'); this.updateLook();
    if (T) { const L = this.last || (this.last = {}); for (let i = 1; i < T.length; i++) { const k = T[i][0], v = T[i][1] - T[i - 1][1]; this.prof[k] = (this.prof[k] || v) * 0.95 + v * 0.05; L[k] = v; } } // last: this frame's parts, for the hitch log
    this.drawSplats(g);
    if (this.headFade > 0.001) { c.fillStyle = `rgba(4,1,2,${this.headFade})`; c.fillRect(0, 0, W, H); }
    if (this.post) return;
    // vignette and the cool top of the grade: one baked image (with the lighting off this was three full-screen
    // gradient fills a frame, one of them soft-light, which Safari paints on the CPU)
    const ov = this.gradeOv();
    c.drawImage(this.rampage > 0.5 ? ov.vigR : ov.vig, 0, 0, W, H);
  }

  drawBackground(c) {
    const W = this.W, H = this.H, HZ = this.HZ;
    const hell = this.env === 'hell';
    const S = this.S, sky = this.skyStrip(hell); // baked: no gradient built and painted every frame
    if (this.raster && S.ceil && !hell) { // the ceiling covers the sky except a band near the horizon (beyond 60 units)
      const top = Math.max(-20, Math.floor(HZ - this.F * (S.ceilH - this.cam.y) / 60 - W * 0.06 - 8));
      const sh = Math.min(sky.height - top - 20, HZ + 10 - top); if (sh > 0) c.drawImage(sky, 0, top + 20, 1, sh, -20, top, W + 40, sh); // source kept inside the strip (Safari skips the draw otherwise)
    } else c.drawImage(sky, -20, -20, W + 40, HZ + 30);
    const far = this.proj(this.cam.x, 0, this.cam.z + 400);
    const vx = far ? far.x : -9999;
    if (!hell && this.env !== 'nave') { this.drawStageSky(c, vx); return; }
    if (hell) {
      // black sun with a red corona
      const r = H * 0.16, cy = HZ - H * 0.2;
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.9;
      c.drawImage(this.glow, vx - r * 2.6, cy - r * 2.6, r * 5.2, r * 5.2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#050000'; c.beginPath(); c.arc(vx, cy, r, 0, TAU); c.fill();
      this.lightAt(vx, cy - r * 0.2, 0.9 + this.intensity * 0.4);
      c.strokeStyle = '#ffb070'; c.lineWidth = 1; c.stroke();
      // jagged spires on the horizon
      c.fillStyle = '#120202'; c.beginPath(); c.moveTo(-20, HZ + 2);
      for (let i = 0; i <= 40; i++) { const x = (i / 40) * (W + 40) - 20; const h = (Math.sin(i * 1.7) * 0.5 + 0.5) * H * 0.12 + (i % 5 === 0 ? H * 0.14 : 0); c.lineTo(x - 3, HZ - h * 0.3); c.lineTo(x, HZ - h); c.lineTo(x + 3, HZ - h * 0.3); }
      c.lineTo(W + 20, HZ + 2); c.fill();
    } else {
      // distant rose window at the end of the nave (the rail's destination)
      const r = H * 0.075, cy = HZ - H * 0.12;
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35 + this.intensity * 0.3;
      c.drawImage(this.glow, vx - r * 3, cy - r * 3, r * 6, r * 6); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      const cols = ['#a0142a', '#5a1a8a', '#c8781a', '#1a3a8a'];
      for (let i = 0; i < 12; i++) { c.fillStyle = cols[i % 4]; c.beginPath(); c.moveTo(vx, cy); c.arc(vx, cy, r, (i / 12) * TAU, ((i + 1) / 12) * TAU); c.fill(); }
      c.strokeStyle = '#0a0508'; c.lineWidth = 1.5; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(vx, cy); c.lineTo(vx + Math.cos((i / 12) * TAU) * r, cy + Math.sin((i / 12) * TAU) * r); c.stroke(); }
      c.beginPath(); c.arc(vx, cy, r, 0, TAU); c.stroke(); c.beginPath(); c.arc(vx, cy, r * 0.35, 0, TAU); c.fillStyle = '#e8c070'; c.fill(); c.stroke();
      if (this.post) {
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5 + this.intensity * 0.3 + this.flash * 0.5;
        c.drawImage(this.warm, vx - r * 1.6, cy - r * 1.6, r * 3.2, r * 3.2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
      this.lightAt(vx, cy, 0.85 + this.intensity * 0.5 + this.flash);
    }
  }

  // the sky gradient as a 1-pixel-wide strip from y = -20 to HZ + 10, drawn stretched (Safari paints gradient fills on
  // the CPU every frame; a stretched image is a plain copy). Keyed by the burn level in 16 steps (all prewarmed), so the
  // stages that catch fire in the finale fade through cached strips.
  skyStrip(hell) {
    const HZ = Math.round(this.HZ), k = hell ? 1 : Math.round(this.inf * 16) / 16, key = `${this.stage}:${HZ}:${hell}:${k}`;
    const m = this._skies || (this._skies = new Map()); let cv = m.get(key); if (cv) return cv;
    if (m.size > 40) m.clear();
    cv = document.createElement('canvas'); cv.width = 1; cv.height = Math.max(1, HZ + 30);
    const x = cv.getContext('2d'), g = x.createLinearGradient(0, 20, 0, HZ + 30), S = this.S;
    if (hell) { g.addColorStop(0, '#2a0303'); g.addColorStop(0.6, '#8a1406'); g.addColorStop(1, '#ff5a14'); }
    else { g.addColorStop(0, mixHex(S.sky[0], '#2a0303', k)); g.addColorStop(1, mixHex(S.sky[1], '#c03008', k)); }
    x.fillStyle = g; x.fillRect(0, 0, 1, cv.height);
    m.set(key, cv); return cv;
  }

  glowOf(rgb) { const m = this.glows || (this.glows = {}); return m[rgb] || (m[rgb] = this.makeGlow(rgb)); }

  // open skies and far light sources of the stages
  drawStageSky(c, vx) {
    const S = this.S, W = this.W, H = this.H, HZ = this.HZ, t = this.time, add = (img, x, y, r, a) => { c.globalAlpha = a; c.drawImage(img, x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; };
    if (vx < -1000) vx = W / 2;
    const fc = this.fogColor();
    c.globalCompositeOperation = 'lighter';
    if (S.light === 'moon') {
      const mx = vx + W * 0.2, my = HZ - H * 0.3, r = H * 0.055;
      add(this.glowOf('150,180,255'), mx, my, r * 6, 0.45 + this.lightning * 0.5);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#dfe6f4'; c.beginPath(); c.arc(Math.round(mx), Math.round(my), r, 0, TAU); c.fill();
      c.fillStyle = '#b4bccc'; c.fillRect(Math.round(mx - r * 0.4), Math.round(my - r * 0.2), Math.round(r * 0.35), Math.round(r * 0.3)); c.fillRect(Math.round(mx + r * 0.2), Math.round(my + r * 0.3), Math.round(r * 0.25), Math.round(r * 0.2));
      for (let i = 0; i < 9; i++) { // storm clouds racing past
        const cx = ((i * 173 + t * (8 + i * 2)) % (W + 300)) - 150, cy = HZ - H * (0.12 + (i % 4) * 0.08), w = 90 + (i % 3) * 50;
        c.fillStyle = this.lightning > 0.05 ? `rgba(120,130,170,${0.7})` : 'rgba(16,20,34,0.85)';
        c.fillRect(Math.round(cx), Math.round(cy), w, 6 + (i % 2) * 4); c.fillRect(Math.round(cx + w * 0.2), Math.round(cy - 4), Math.round(w * 0.5), 4);
      }
      this.lightAt(mx, my, 0.7 + this.lightning);
    } else if (S.light === 'bloodmoon') {
      const mx = vx - W * 0.14, my = HZ - H * 0.17, r = H * 0.12;
      add(this.glowOf('255,60,40'), mx, my, r * 4, 0.55);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#c8301c'; c.beginPath(); c.arc(Math.round(mx), Math.round(my), r, 0, TAU); c.fill();
      c.fillStyle = '#e0583a'; c.beginPath(); c.arc(Math.round(mx - r * 0.2), Math.round(my - r * 0.2), r * 0.7, 0, TAU); c.fill();
      c.fillStyle = '#a0200f'; for (const [ox, oy, rr] of [[0.3, 0.1, 0.18], [-0.35, 0.35, 0.12], [0.05, -0.45, 0.1]]) { c.beginPath(); c.arc(Math.round(mx + ox * r), Math.round(my + oy * r), r * rr, 0, TAU); c.fill(); }
      this.lightAt(mx, my, 0.8);
    } else if (S.light === 'furnace') {
      add(this.glowOf('255,110,30'), vx, HZ - H * 0.02, H * 0.36, 0.38 + this.intensity * 0.18 + this.flash * 0.2);
      add(this.glowOf('255,220,140'), vx, HZ - H * 0.02, H * 0.12, 0.8);
      this.lightAt(vx, HZ - H * 0.04, 0.6 + this.intensity * 0.3);
    } else if (S.light === 'heaven') {
      const my = HZ - H * 0.24, r = H * 0.08;
      add(this.glowOf('255,240,200'), vx, my, H * 0.6, 0.6);
      add(this.glow, vx, my, r * 2.2, 1);
      c.globalCompositeOperation = 'source-over'; c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(Math.round(vx), Math.round(my), r, 0, TAU); c.fill();
      this.lightAt(vx, my, 1.4);
    } else if (SKIES[S.light]) SKIES[S.light].call(this, c, vx, add);
    c.globalCompositeOperation = 'source-over';
    // far silhouettes on the horizon
    const dark = `rgb(${fc[0] * 0.6 | 0},${fc[1] * 0.6 | 0},${fc[2] * 0.6 | 0})`;
    if (S.backdrop === 'towers') {
      for (let i = -5; i <= 5; i++) {
        if (i === 0) continue;
        const x = vx + i * W * 0.11 + (i % 2) * 9, w = 10 + (Math.abs(i * 7) % 9), h = H * (0.1 + (Math.abs(i * 13) % 7) * 0.025);
        c.fillStyle = dark; c.fillRect(Math.round(x - w / 2), Math.round(HZ - h), w, Math.round(h) + 2);
        c.beginPath(); c.moveTo(Math.round(x - w / 2 - 2), Math.round(HZ - h)); c.lineTo(Math.round(x), Math.round(HZ - h - w * 1.4)); c.lineTo(Math.round(x + w / 2 + 2), Math.round(HZ - h)); c.fill();
        if (i % 2) { c.fillStyle = '#ffc060'; c.fillRect(Math.round(x - 1), Math.round(HZ - h * 0.7), 2, 3); }
      }
    } else if (S.backdrop === 'spires') {
      c.fillStyle = dark; c.beginPath(); c.moveTo(-20, HZ + 2);
      for (let i = 0; i <= 30; i++) { const x = (i / 30) * (W + 40) - 20, h = H * (0.03 + ((i * 7) % 5) * 0.012); c.lineTo(x, HZ - h); c.lineTo(x + (W + 40) / 60, HZ - h - ((i % 4 === 0) ? H * 0.04 : 0)); }
      c.lineTo(W + 20, HZ + 2); c.fill();
      const sx = vx + W * 0.2; // the church spire with its gallows tree
      c.fillRect(Math.round(sx - 6), Math.round(HZ - H * 0.16), 12, Math.round(H * 0.16));
      c.beginPath(); c.moveTo(sx - 8, HZ - H * 0.16); c.lineTo(sx, HZ - H * 0.3); c.lineTo(sx + 8, HZ - H * 0.16); c.fill();
      c.fillRect(Math.round(sx - 1), Math.round(HZ - H * 0.34), 2, Math.round(H * 0.05)); c.fillRect(Math.round(sx - 4), Math.round(HZ - H * 0.325), 8, 2);
      for (const tx of [vx - W * 0.32, vx + W * 0.38]) { // dead trees
        c.strokeStyle = dark; c.lineWidth = 2; c.beginPath(); c.moveTo(tx, HZ); c.lineTo(tx, HZ - H * 0.12); c.lineTo(tx - 10, HZ - H * 0.17); c.moveTo(tx, HZ - H * 0.09); c.lineTo(tx + 12, HZ - H * 0.14); c.stroke();
      }
    } else if (BACKDROPS[S.backdrop]) BACKDROPS[S.backdrop].call(this, c, vx, dark);
  }

  drawFloor(c, g, soft = false) {
    const cam = this.cam, hell = this.env === 'hell', W = this.W, H = this.H, F = this.F, HZ = this.HZ;
    if (!soft) this.drawFloorRows(c);
    // Keep the stain locked to the paving and out of the foreground gun layer.
    const out=this._floorPoint||(this._floorPoint={});
    for(const d of this.decals){
      const p=this.projTo(out,d.x,0,d.z);if(!p||p.y>H*1.03||p.dz>27)continue;
      const r=p.s*d.r;if(r<1.1||p.x<-r||p.x>W+r)continue;
      const a=(.85+.15*this.rampage)*clamp((p.dz-2.8)/2.7,0,1)*clamp((27-p.dz)/12,0,1);
      spatter(g,p.x,p.y,r,0,a,Math.abs(Math.floor(d.z*3+d.x)),true,this.rampage);
    }
  }

  // reference path (canvas draws): floor rows and floor glows
  drawFloorRows(c) {
    const cam = this.cam, hell = this.env === 'hell', W = this.W, H = this.H, F = this.F, HZ = this.HZ;
    const pat = this.pattern(this.S.floor);
    const cs = Math.cos(cam.yaw || 0), sn = Math.sin(cam.yaw || 0);
    const fc = this.fogColor().map((v) => v | 0).join(',');
    const glow = 0.6 + Math.sin(this.time * 3) * 0.2;
    // one screen row at a time: each row is a straight line across the floor plane, mapped with an affine pattern transform
    for (let y = Math.ceil(HZ + 1); y < H + 24; y++) {
      const d = F * cam.y / (y + 0.5 - HZ);
      if (d > 60) continue;
      const k = d / F;
      const a = 8 * k * cs, b = 8 * k * sn;
      const u0 = 8 * (cam.x + 12 + d * sn), v0 = 8 * (cam.z + d * cs);
      pat.setTransform(this.rowMatrix(a, b, u0 - a * W / 2 - b * y, v0 + b * W / 2 - a * y));
      c.fillStyle = pat; c.fillRect(-40, y, W + 80, 1);
      const f = clamp(d / 46, 0, 1);
      c.fillStyle = this.fogFill(fc, Math.min(0.97, f * 1.05 + 0.08)); c.fillRect(-40, y, W + 80, 1);
    }
    const fg = this.S.floorGlow;
    if (fg === 'furnace') { // the furnace breathes up through the grating
      c.globalCompositeOperation = 'lighter';
      const gr = c.createLinearGradient(0, HZ, 0, H); gr.addColorStop(0, 'rgba(255,70,0,0.06)'); gr.addColorStop(1, `rgba(255,110,20,${0.03 + glow * 0.05 + this.intensity * 0.03})`);
      c.fillStyle = gr; c.fillRect(-40, HZ, W + 80, H - HZ + 30); c.globalCompositeOperation = 'source-over';
    } else if (fg === 'water') { // ripples catch the candlelight
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 40; i++) {
        const ph = (i * 0.618 + this.time * 0.05) % 1, y = HZ + 2 + Math.pow(ph, 1.6) * (H - HZ), x = ((i * 97.3 + Math.sin(this.time * 0.7 + i) * 30) % (W + 60)) - 30;
        const len = 4 + ph * 26, a = 0.08 + 0.18 * ph * (0.5 + 0.5 * Math.sin(this.time * 2 + i));
        c.fillStyle = rgbaQ('140,220,210', a); c.fillRect(Math.round(x), Math.round(y), Math.round(len), 1);
      }
      c.globalCompositeOperation = 'source-over';
    }
    if (hell) { // lava breathes
      c.globalCompositeOperation = 'lighter';
      const gr = c.createLinearGradient(0, HZ, 0, H); gr.addColorStop(0, 'rgba(255,60,0,0.25)'); gr.addColorStop(1, `rgba(255,90,10,${0.05 + glow * 0.08})`);
      c.fillStyle = gr; c.fillRect(-40, HZ, W + 80, H - HZ + 30); c.globalCompositeOperation = 'source-over';
    }
  }

  // inverse of the row's pattern matrix [a, -b, b, a, e, f], written into one reused DOMMatrix (no allocation per row)
  rowMatrix(a, b, e, f) {
    const m = this._rowM || (this._rowM = new DOMMatrix()), det = a * a + b * b;
    m.a = a / det; m.b = b / det; m.c = -b / det; m.d = a / det;
    m.e = (b * f - a * e) / det; m.f = (-b * e - a * f) / det;
    return m;
  }

  // vaulted ceiling: same row-by-row pattern mapping as the floor, 13 units up
  drawCeiling(c) {
    const cam = this.cam, W = this.W, F = this.F, HZ = this.HZ, hgt = this.S.ceilH - cam.y;
    const pat = this.pattern(this.S.ceil), fc = this.fogColor().map((v) => (v * 0.7) | 0).join(',');
    const cs = Math.cos(cam.yaw || 0), sn = Math.sin(cam.yaw || 0);
    for (let y = Math.floor(HZ - 1); y > -24; y--) {
      const d = F * hgt / (HZ - (y + 0.5));
      if (d > 60) continue;
      const k = d / F, a = 8 * k * cs, b = 8 * k * sn;
      const u0 = 8 * (cam.x + 12 + d * sn), v0 = 8 * (cam.z + d * cs);
      pat.setTransform(this.rowMatrix(a, b, u0 - a * W / 2 - b * y, v0 + b * W / 2 - a * y));
      c.fillStyle = pat; c.fillRect(-40, y, W + 80, 1);
      c.fillStyle = this.fogFill(fc, Math.min(0.97, d / 40 + 0.25)); c.fillRect(-40, y, W + 80, 1);
    }
  }

  // a pixel-art prop standing at a world position, darkened by distance fog
  sprite(c, fr, x, y, z, flip = 1) {
    const p = this.proj(x, y, z); if (!p) return null;
    const k = p.s / fr.ppu, w = fr.img.width * k, h = fr.img.height * k;
    if (w < 1) return p;
    const dx = Math.round(p.x - fr.ox * k * flip), dy = Math.round(p.y - fr.oy * k);
    c.save(); c.imageSmoothingEnabled = false; c.translate(dx, dy); c.scale(flip, 1);
    c.drawImage(fr.img, 0, 0, w, h);
    const f = clamp(p.dz / 48, 0, 1) * 0.92;
    if (f > 0.02) { c.globalAlpha = f; c.drawImage(fr.dark, 0, 0, w, h); }
    c.restore();
    return p;
  }

  // set dressing for one bay: torches, banners, hanging gibbets, skull piles
  drawProps(c, pz, bay) {
    const cam = this.cam, HZ = this.HZ;
    for (const side of [-1, 1]) {
      // torch on the pillar face
      const tp = this.proj(side * 4.05, 3.4, pz - 0.2);
      if (tp && tp.dz < 50) {
        const s = tp.s, near = clamp(1 - tp.dz / 48, 0, 1), fl = 0.75 + 0.25 * Math.sin(this.time * 19 + pz * 3) * Math.sin(this.time * 7 + side);
        c.globalCompositeOperation = 'lighter';
        if (near * 0.35 * fl > 0.025) { c.globalAlpha = near * 0.35 * fl; c.drawImage(this.warm, tp.x - s * 3.2, tp.y - s * 3.0, s * 6.4, s * 6.4); }
        c.globalAlpha = near * 0.9; c.drawImage(this.warm, tp.x - s * 0.7, tp.y - s * 0.95, s * 1.4, s * 1.4);
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        this.sprite(c, this.spr.props.sconce, side * 4.05, 2.68, pz - 0.2);
      }
      // banner on alternate pillars
      if ((bay + (side > 0 ? 1 : 0)) % 2 === 0) {
        const bp = this.proj(side * 4.0, 9.6, pz - 0.6);
        if (bp && bp.dz < 52) {
          const w = 1.1 * bp.s, h = 3.4 * bp.s, sway = Math.sin(this.time * 1.3 + pz) * 0.04 * bp.s;
          c.drawImage(this.fogTex('banner', this.fogLvl(bp.dz)), bp.x - w / 2 + sway, bp.y, w, h);
          c.fillStyle = this.fog(FOG_BANNER, bp.dz); c.fillRect(bp.x - w * 0.62, bp.y - Math.max(1, bp.s * 0.08), w * 1.24, Math.max(1, bp.s * 0.1));
        }
      }
      // skull pile under every other window
      if ((bay + (side > 0 ? 0 : 1)) % 2 === 0) {
        const sp = this.proj(side * 5.0, 0, pz + 3);
        if (sp && sp.dz < 45) this.sprite(c, this.spr.props.skulls, side * 5.0, 0, pz + 3);
      }
    }
    // a gibbet cage on a chain, over the nave every third bay
    if (bay % 3 === 1) {
      const gx = (bay % 2 ? -1 : 1) * 2.6;
      const top = this.proj(gx, 13, pz + 3), cage = this.proj(gx, 7.4, pz + 3);
      if (top && cage && cage.dz < 50) {
        const s = cage.s, swing = Math.sin(this.time * 0.9 + bay) * 0.15 * s;
        c.strokeStyle = this.fog(FOG_CHAIN, cage.dz); c.lineWidth = Math.max(1, s * 0.06);
        c.beginPath(); c.moveTo(top.x, top.y); c.lineTo(cage.x + swing, cage.y); c.stroke();
        this.sprite(c, this.spr.props.gibbet, gx + Math.sin(this.time * 0.9 + bay) * 0.15, 5.85, pz + 3);
      }
    }
  }

  // walls: one ray per screen column against the planes x = +-5.5
  drawWalls(c) {
    const cam = this.cam, W = this.W, F = this.F, HZ = this.HZ, WX = this.S.wallX, HGT = this.S.wallH;
    const tw = this.tex[this.S.wall].width, th = this.tex[this.S.wall].height;
    const cs = Math.cos(cam.yaw || 0), sn = Math.sin(cam.yaw || 0);
    for (let sx = -30; sx < W + 30; sx += 2) { // 2-pixel columns: half the draw calls, same chunky look
      const rx = (sx + 1 - W / 2) / F;
      const wx = rx * cs + sn, wz = -rx * sn + cs;
      let t = Infinity, side = 0;
      for (const sd of [-1, 1]) { if (wx * sd > 1e-5) { const tt = (sd * WX - cam.x) / wx; if (tt > 0.05 && tt < t) { t = tt; side = sd; } } }
      if (!side || t > 60) continue;
      const z = cam.z + t * wz;
      const u = Math.floor((((z % 6) + 6) % 6) / 6 * tw);
      const s = F / t, y0 = HZ - (HGT - cam.y) * s, y1 = HZ + cam.y * s;
      c.drawImage(this.fogTex(this.S.wall, this.fogLvl(t * 1.05)), side > 0 ? u : tw - 1 - u, 0, 1, th, sx, y0, 2, y1 - y0);
    }
  }

  drawNave(c) {
    const cam = this.cam, S = this.S;
    const step = 6, far = 54;
    const fwd = this.camMode === 'fp';
    const z0 = Math.floor((fwd ? cam.z : -24) / step) * step;
    const zEnd = fwd ? z0 + far : 30;
    if (S.shafts) { // light shafts from the windows (additive, warm): one baked gradient sprite, skewed onto each shaft
      // (this was a new linear gradient and a path fill per shaft, about 19 a frame)
      const img = this.shaftImg || (this.shaftImg = (() => {
        const cv = document.createElement('canvas'); cv.width = 8; cv.height = 64; const x = cv.getContext('2d');
        const gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,200,140,1)'); gr.addColorStop(1, 'rgba(255,170,100,0)');
        x.fillStyle = gr; x.fillRect(0, 0, 8, 64); return cv;
      })());
      const T0 = this._s0 || (this._s0 = {}), T1 = this._s1 || (this._s1 = {}), B0 = this._s2 || (this._s2 = {}), B1 = this._s3 || (this._s3 = {});
      c.globalCompositeOperation = 'lighter';
      const amp = 0.07 + this.intensity * 0.05 + this.flash * 0.1;
      for (let z = zEnd; z >= z0; z -= step) {
        for (let side = -1; side <= 1; side += 2) {
          const top0 = this.projTo(T0, side * 5.4, 9, z + 2.2), top1 = top0 && this.projTo(T1, side * 5.4, 9, z + 3.8);
          const bot0 = top1 && this.projTo(B0, side * 1.4, 0, z + 5.0), bot1 = bot0 && this.projTo(B1, side * 1.4, 0, z + 6.6);
          if (!bot1) continue;
          const a = clamp(1 - top0.dz / 50, 0, 1) * amp; if (a < 0.004) continue;
          // the quad as a parallelogram: across = mean of the top and bottom edges, down = top middle to bottom middle
          const ux = ((top1.x - top0.x) + (bot1.x - bot0.x)) / 2, uy = ((top1.y - top0.y) + (bot1.y - bot0.y)) / 2;
          const tx = (top0.x + top1.x) / 2, ty = (top0.y + top1.y) / 2, vx = (bot0.x + bot1.x) / 2 - tx, vy = (bot0.y + bot1.y) / 2 - ty;
          c.save(); c.transform(ux, uy, vx, vy, tx - ux / 2, ty - uy / 2); c.globalAlpha = a; c.drawImage(img, 0, 0, 1, 1); c.restore();
        }
      }
      c.globalCompositeOperation = 'source-over';
    }
    const L = S.lamp && LAMPS[S.lamp], px = S.wallX - 0.9;
    for (let z = zEnd; z >= z0; z -= step) {
      const bay = Math.round(z / step);
      for (const side of [-1, 1]) {
        const pz = z;
        if (S.pillar) {
          const p = this.proj(side * px, 0, pz);
          if (p && p.dz <= far) {
            const dz = p.dz, wpx = 1.0 * p.s, ph = S.pillarH, tex = this.tex[S.pillar];
            const broken = this.broken.has(Math.round(pz / step) * side);
            const top = broken ? Math.min(3.2, ph) : ph;
            const yTop = this.HZ - (top - cam.y) * p.s, yBot = this.HZ - (0 - cam.y) * p.s;
            const srcH = Math.max(1, Math.round(tex.height * top / ph));
            c.drawImage(this.fogTex(S.pillar, this.fogLvl(dz)), 0, tex.height - srcH, tex.width, srcH, p.x - wpx / 2, yTop, wpx, yBot - yTop);
            if (broken) { // jagged stump
              c.fillStyle = this.fog(FOG_STUMP, dz); c.beginPath(); c.moveTo(p.x - wpx / 2, yTop + 1); c.lineTo(p.x - wpx * 0.2, yTop - wpx * 0.6); c.lineTo(p.x + wpx * 0.1, yTop - wpx * 0.2); c.lineTo(p.x + wpx / 2, yTop - wpx * 0.8); c.lineTo(p.x + wpx / 2, yTop + 1); c.fill();
            } else if (S.arches) { // capital + rib arching over
              const cy = ph * 0.75, up = S.archUp ?? 2.5;
              c.fillStyle = this.fog(S._arch16 || (S._arch16 = S.arches.map((v) => v * 1.6)), dz); c.fillRect(Math.round(p.x - wpx * 0.7), Math.round(this.HZ - (cy - cam.y) * p.s), Math.round(wpx * 1.4), Math.max(1, Math.round(wpx * 0.4)));
              c.strokeStyle = this.fog(S.arches, dz); c.lineWidth = Math.max(1, wpx * 0.35);
              const q = this.proj(0, 0, pz);
              if (q) { c.beginPath(); c.moveTo(p.x, this.HZ - (cy - cam.y) * p.s); c.quadraticCurveTo(p.x, this.HZ - (ph + up - cam.y) * p.s, q.x, this.HZ - (ph + up - cam.y) * q.s); c.stroke(); }
            } else if (S.ribs) { // the throat's great ribs, bone-white, meeting overhead
              const q = this.proj(0, 0, pz + 1.5);
              if (q) {
                c.strokeStyle = this.fog(FOG_RIB, dz); c.lineWidth = Math.max(1, wpx * 0.7);
                c.beginPath(); c.moveTo(p.x, yTop); c.quadraticCurveTo(p.x - side * wpx * 0.5, this.HZ - (ph + 5 - cam.y) * p.s, q.x, this.HZ - (ph + 4.5 - cam.y) * q.s); c.stroke();
                c.strokeStyle = this.fog(FOG_RIBG, dz); c.lineWidth = Math.max(1, wpx * 0.15); c.stroke();
              }
            } else if (S.beams && side > 0) { // the bell frame: a beam across the walk and a bell under it
              const a = this.proj(-px, ph - 0.6, pz), b = this.proj(px, ph - 0.6, pz);
              if (a && b) { c.strokeStyle = this.fog(FOG_BEAM, dz); c.lineWidth = Math.max(1, wpx * 0.45); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
              if (bay % 2 === 0 && S.bells !== false) {
                const swing = Math.sin(this.time * 2.2 + bay) * 0.25;
                this.sprite(c, this.spr.props.bell, swing * 0.4, ph - 2.3, pz);
              }
            }
          }
        }
        // lamps along the path, each with a pool of light on the floor
        if (!L) continue;
        const lx = side * L.x, cp = this.proj(lx, 0, pz - 0.5); if (!cp || cp.dz > far) continue;
        const fl = 0.8 + Math.sin(this.time * 17 + pz) * 0.2 + (this.candleFlick || 0) * 0.5;
        const near = clamp(1 - cp.dz / 45, 0, 1), green = L.col === 'green';
        const glow = green ? (this.greenGlow || (this.greenGlow = this.makeGlow('170,255,120'))) : this.warm;
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = near * 0.35 * fl;
        c.drawImage(glow, cp.x - cp.s * 2.2 * L.pool, cp.y - cp.s * 0.6 * L.pool, cp.s * 4.4 * L.pool, cp.s * 1.2 * L.pool);
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        const fx = L.flip ? -side : 1;
        this.sprite(c, this.spr.props[S.lamp], lx, 0, pz - 0.5, fx);
        c.globalCompositeOperation = 'lighter';
        for (const [ox, oy] of L.flames) {
          const q = this.proj(lx + ox * fx, oy, pz - 0.5); if (!q) continue;
          const r = q.s * L.r * fl;
          c.globalAlpha = near * 0.85; c.drawImage(glow, q.x - r, q.y - r, r * 2, r * 2);
        }
        if (this.intensity > 0.55) { // lamps flare in loud sections
          const q = this.proj(lx, L.flames[0][1], pz - 0.5);
          if (q) { const r = Math.min(this.H * 0.14, q.s * (0.9 + this.intensity * 0.6) * fl * L.r * 2.5); c.globalAlpha = near * (this.intensity - 0.4); c.drawImage(glow, q.x - r, q.y - r, r * 2, r * 2); } // capped: the organ's big braziers flared over a third of the screen when close
        }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
      const fn = this['props_' + S.props]; if (fn) fn.call(this, c, z, bay);
    }
    this.candleFlick = Math.max(0, (this.candleFlick || 0) - 0.08);
  }

  // ---------------------------------------------------------------- set dressing per stage
  props_nave(c, z, bay) { this.drawProps(c, z, bay); }
  props_tower(c, z, bay) {
    for (const side of [-1, 1]) if ((bay + (side > 0 ? 1 : 0)) % 3 === 0) { // crows on the parapet
      const fr = this.spr.props.crow[mod(Math.floor(this.time * (bay % 2 ? 1.3 : 0.7) + bay), 2)];
      this.sprite(c, fr, side * (this.S.wallX - 0.05), 3.0, z + 2.5, -side);
    }
  }
  props_ossuary(c, z, bay) {
    for (const side of [-1, 1]) {
      if ((bay + (side > 0 ? 0 : 1)) % 2 === 0) this.sprite(c, this.spr.props.skulls, side * 3.9, 0, z + 3);
      const tp = this.proj(side * (this.S.wallX - 0.05), 3.0, z + 3);
      if (tp && tp.dz < 50 && bay % 2 === 0) { // green-burning sconce between the niches
        const g = this.greenGlow || (this.greenGlow = this.makeGlow('170,255,120'));
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = clamp(1 - tp.dz / 48, 0, 1) * 0.4;
        c.drawImage(g, tp.x - tp.s * 2.5, tp.y - tp.s * 2.6, tp.s * 5, tp.s * 5); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        this.sprite(c, this.spr.props.skullCandle, side * (this.S.wallX - 0.05), 2.3, z + 3);
      }
    }
  }
  props_organ(c, z, bay) {
    for (const side of [-1, 1]) if ((bay + (side > 0 ? 1 : 0)) % 2 === 0) { // gouts of steam from the pipe mouths
      const p = this.proj(side * (this.S.wallX - 0.3), 2 + ((bay * 3) % 5), z + 3);
      if (p && p.dz < 40 && Math.random() < 0.08) this.parts.push({ k: 'steam', x: side * (this.S.wallX - 0.3), y: 2 + ((bay * 3) % 5), z: z + 3, vx: -side * rand(0.5, 1.5), vy: rand(0.5, 1.2), vz: 0, life: rand(1, 1.8), t: 0, r: rand(0.4, 0.8) });
    }
  }
  props_yard(c, z, bay) {
    const side = bay % 2 ? -1 : 1;
    const fr = this.spr.props.gallows[mod(Math.floor(this.time * 1.2 + bay), this.spr.props.gallows.length)];
    this.sprite(c, fr, side * 4.6, 0, z + 3, side);
    if (bay % 3 === 0) this.sprite(c, this.spr.props.crow[mod(Math.floor(this.time * 0.8 + bay), 2)], side * 4.6 + 0.9, 4.5, z + 3, -side);
    if (bay % 2 === 0) this.sprite(c, this.spr.props.skulls, -side * 5.2, 0, z + 1);
  }
  props_crypt(c, z, bay) {
    for (const side of [-1, 1]) if ((bay + (side > 0 ? 1 : 0)) % 3 === 0) {
      const gx = side * 2.8, top = this.proj(gx, 10, z + 3), cage = this.proj(gx, 6.4, z + 3);
      if (top && cage && cage.dz < 50) { c.strokeStyle = this.fog(FOG_MOSS, cage.dz); c.lineWidth = Math.max(1, cage.s * 0.06); c.beginPath(); c.moveTo(top.x, top.y); c.lineTo(cage.x, cage.y); c.stroke(); this.sprite(c, this.spr.props.gibbet, gx, 4.85, z + 3); }
    }
  }
  props_throat(c, z, bay) {
    for (const side of [-1, 1]) if ((bay + (side > 0 ? 0 : 1)) % 2 === 0) this.sprite(c, this.spr.props.angel, side * 4.3, 0, z + 3, side);
  }


  // colour grade: cool from above, warm from below, haze on the horizon, film grain-free
  drawGrade(c) {
    const ov = this.gradeOv(), y0 = Math.round(this.HZ - this.H * 0.18);
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = this.env === 'hell' ? 1 : (0.12 + this.intensity * 0.06) / 0.18;
    c.drawImage(ov.warmLayer, 0, y0, this.W, this.H - y0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  // the lighting-off grade, vignette and muzzle light, baked once per screen size and stage (drawGradeRef is the old
  // per-frame version: a horizon haze and a warm floor, 'lighter'; a soft-light cool-to-warm wash; a radial vignette)
  gradeOv() {
    const W = Math.round(this.W), H = Math.round(this.H), HZ = this.HZ, hell = this.env === 'hell', key = `${W}x${H}:${HZ | 0}:${hell}`;
    if (this._ov && this._ov.key === key) return this._ov;
    const mk = (w, h) => { const cv = document.createElement('canvas'); cv.width = Math.max(1, w); cv.height = Math.max(1, h); return cv; };
    const y0 = Math.round(HZ - H * 0.18), wl = mk(W, H - y0), x = wl.getContext('2d');
    const hz = x.createLinearGradient(0, 0, 0, H * 0.3); // horizon haze (at full intensity: drawGrade scales it)
    hz.addColorStop(0, 'rgba(0,0,0,0)'); hz.addColorStop(0.6, hell ? 'rgba(120,30,0,0.22)' : 'rgba(90,40,30,0.18)'); hz.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = hz; x.fillRect(0, 0, W, H * 0.3);
    const wm = x.createLinearGradient(0, H * 0.45 - y0, 0, H - y0); // the warm half of the soft-light wash, as added light
    wm.addColorStop(0, 'rgba(0,0,0,0)'); wm.addColorStop(1, 'rgba(70,30,6,1)');
    x.fillStyle = wm; x.fillRect(0, H * 0.45 - y0, W, H);
    const vig = (a) => {
      const cv = mk(W, H), v = cv.getContext('2d');
      const cool = v.createLinearGradient(0, 0, 0, H * 0.45); // the cool half of the wash, as a tint
      cool.addColorStop(0, 'rgba(14,10,34,0.35)'); cool.addColorStop(1, 'rgba(14,10,34,0)');
      v.fillStyle = cool; v.fillRect(0, 0, W, H * 0.45);
      const g = v.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`);
      v.fillStyle = g; v.fillRect(0, 0, W, H);
      return cv;
    };
    const muz = mk(128, 128), m = muz.getContext('2d'), mg = m.createRadialGradient(64, 64, 0, 64, 64, 64);
    mg.addColorStop(0, 'rgba(255,190,110,0.42)'); mg.addColorStop(0.5, 'rgba(255,120,50,0.16)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
    m.fillStyle = mg; m.fillRect(0, 0, 128, 128);
    return (this._ov = { key, warmLayer: wl, vig: vig(0.6), vigR: vig(0.85), muz });
  }

  drawGradeRef(c) {
    const W = this.W, H = this.H, HZ = this.HZ, hell = this.env === 'hell';
    c.globalCompositeOperation = 'lighter';
    const hz = c.createLinearGradient(0, HZ - H * 0.18, 0, HZ + H * 0.12);
    hz.addColorStop(0, 'rgba(0,0,0,0)'); hz.addColorStop(0.6, hell ? 'rgba(120,30,0,0.22)' : `rgba(90,40,30,${0.12 + this.intensity * 0.06})`); hz.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = hz; c.fillRect(0, HZ - H * 0.18, W, H * 0.3);
    c.globalCompositeOperation = 'soft-light';
    const gr = c.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, 'rgba(60,50,90,0.5)'); gr.addColorStop(0.45, 'rgba(128,128,128,0)'); gr.addColorStop(1, 'rgba(255,140,50,0.75)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
  }

  // the ruined column the Deadbeat leans on in the menu
  drawStump(c, p) {
    const w = 0.62 * p.s, h = 1.25 * p.s;
    c.drawImage(this.fogTex('pillar', this.fogLvl(p.dz)), 0, 40, 16, 64, p.x - w / 2, p.y - h, w, h);
    c.fillStyle = '#3a3036'; c.beginPath(); c.moveTo(p.x - w / 2, p.y - h + 1); c.lineTo(p.x - w * 0.1, p.y - h - w * 0.35); c.lineTo(p.x + w * 0.2, p.y - h - w * 0.1); c.lineTo(p.x + w / 2, p.y - h - w * 0.45); c.lineTo(p.x + w / 2, p.y - h + 1); c.fill();
    // candle stubs on top
    c.globalCompositeOperation = 'lighter';
    const fl = 0.85 + Math.sin(this.time * 13) * 0.15;
    c.globalAlpha = 0.9; c.drawImage(this.warm, p.x - p.s * 0.9, p.y - h - p.s * 1.0, p.s * 1.8, p.s * 1.6); c.globalAlpha = 1;
    this.lightAt(p.x, p.y - h - p.s * 0.2, 0.28);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#e8dcc0'; c.fillRect(p.x - p.s * 0.12, p.y - h - p.s * 0.16, Math.max(1, p.s * 0.06), p.s * 0.16); c.fillRect(p.x + p.s * 0.05, p.y - h - p.s * 0.1, Math.max(1, p.s * 0.06), p.s * 0.1);
    c.fillStyle = `rgba(255,${200 * fl | 0},120,1)`; c.fillRect(p.x - p.s * 0.12, p.y - h - p.s * 0.22, Math.max(1, p.s * 0.06), p.s * 0.06);
  }

  drawHell(c) {
    const cam = this.cam;
    // impaled stakes / bone spires along the path
    for (let z = Math.floor(cam.z / 7) * 7 + 49; z >= cam.z; z -= 7) {
      for (const side of [-1, 1]) {
        const p = this.proj(side * (5 + Math.sin(z) * 1.2), 0, z); if (!p) continue;
        const h = 4 + Math.abs(Math.sin(z * 1.3)) * 4;
        this.sprite(c, this.spr.props.stakes[Math.abs(Math.round(z / 7)) % 3], side * (5 + Math.sin(z) * 1.2), 0, z, side);
      }
    }
  }

  // ---------------------------------------------------------------- enemies (procedural, original designs)
  drawEnemy(c, e) {
    const pos = this.enemyPos(e), cam = this.cam;
    let y = pos.y, rot = 0, sc = 1, alpha = 1, half = 0;
    const dt = this.songT - e.deathT;
    if (e.dying) {
      if (e.deathStyle === 'explode' || e.deathStyle === 'shatter') return;
      if (e.deathStyle === 'burn') { alpha = clamp(1 - dt / 0.8, 0, 1); }
      if (e.deathStyle === 'blown') { rot = -dt * 3; y += Math.max(0, Math.sin(Math.min(dt, 0.5) * Math.PI)) * 0.8; e.kb += 0.15; alpha = clamp(1.3 - dt, 0, 1); }
      if (e.deathStyle === 'split') { half = Math.min(1, dt * 3); alpha = clamp(1.4 - dt, 0, 1); }
    }
    const p = this.proj(pos.x, y, pos.z); if (!p || alpha <= 0) return;
    const s = p.s * sc;
    const gp = e.T.fly ? this.proj(pos.x, 0, pos.z) : p;
    if (gp) { c.fillStyle = rgbaQ('0,0,0', 0.5 * alpha * (e.T.fly ? 0.5 : 1)); c.beginPath(); c.ellipse(gp.x, gp.y, e.T.w * 0.6 * gp.s, e.T.w * 0.14 * gp.s, 0, 0, TAU); c.fill(); }
    const fogK = clamp(p.dz / 48, 0, 1);
    c.save();
    c.translate(p.x, p.y); c.scale(s, s); c.rotate(rot);
    const lunge = clamp(1 - (this.songT - e.attackT) / 0.35, 0, 1);
    if (lunge > 0) c.scale(1 + lunge * 0.25, 1 + lunge * 0.25);
    // telegraph: one beat before its next note the enemy rears back and glows red, peaking on the beat
    const wind = !e.dying && e.windT != null && e.beat ? clamp(1 - (e.windT - this.songT) / e.beat, 0, 1) * (this.songT <= e.windT + 0.06 ? 1 : 0) : 0;
    if (wind > 0) {
      c.scale(1 - wind * 0.07, 1 + wind * 0.07);
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = wind * wind * 0.9;
      c.drawImage(this.redGlow, -e.T.w * 1.1, -e.T.h * 1.05, e.T.w * 2.2, e.T.h * 1.3);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    const set = this.spr[e.type], fr = mob[e.type]?.[Math.floor(this.time*(e.T.fly?9:5)+e.id)%2] || set[Math.floor(((((e.wob / TAU) % 1) + 1) % 1) * set.length) % set.length];
    const k = 1 / fr.ppu, dx = -fr.ox * k, dy = -fr.oy * k, dw = fr.img.width * k, dh = fr.img.height * k;
    c.globalAlpha = alpha; c.imageSmoothingEnabled = false;
    const layers = [[fr.img, 1], [fr.dark, fogK * 0.52], [fr.white, Math.max(e.hitFlash * 0.85, wind > 0.85 ? (wind - 0.85) * 3 : 0)]];
    for (const [img, a] of layers) {
      if (a < 0.02) continue;
      c.globalAlpha = alpha * a;
      if (half > 0.01) { // split in two: legs stay, the torso is hurled up and away
        c.save(); c.beginPath(); c.rect(dx, -1.0, dw, 1.2); c.clip(); c.drawImage(img, dx, dy, dw, dh); c.restore();
        c.save(); c.translate(-half * 0.8, -half * 1.6); c.rotate(-half * 1.5); c.beginPath(); c.rect(dx, dy, dw, dh + 1.0 - dh); c.rect(dx, dy, dw, -dy - 1.0); c.clip(); c.drawImage(img, dx, dy, dw, dh); c.restore();
      } else c.drawImage(img, dx, dy, dw, dh);
    }
    c.imageSmoothingEnabled = false; c.globalAlpha = 1;
    c.restore();
    // hp pips for multi-hit enemies (small, above the head)
    if (!e.dying && e.maxHp > 1 && p.dz < 24) {
      const top = this.proj(pos.x, y + dh + 0.10, pos.z);
      if (top) { const n = e.hp, wpx = Math.max(2, p.s * 0.14); for (let i = 0; i < n; i++) { c.fillStyle = '#ff2a2a'; c.fillRect(top.x - (n * wpx * 1.4) / 2 + i * wpx * 1.4, top.y, wpx, Math.max(1, wpx * 0.6)); } }
    }
  }

  // ---------------------------------------------------------------- boss: THE CANTOR — an organ-backed choir demon
  drawBoss(c, b) {
    const cam = this.cam;
    const dd = b.dying ? (this.songT-b.deathT)/(b.duration||1) : 0, conv = b.dying && dd < 1 ? dd : 0; // convulsing (first second)
    const dying = b.dying ? clamp((dd - 1)*(b.duration||1) / 2, 0, 1) : 0; // then the collapse after the burst
    if (dying >= 1) return;
    const reveal=b.reveal*b.reveal*(3-2*b.reveal);
    const riseY=-dying*dying*8;
    const p = this.proj(b.x,riseY,this.railZ+b.dz+8*(1-reveal)); if (!p) return;
    const s = p.s;
    const breathe = Math.sin(this.time * 2) * 0.1;
    const B = this.bossSpr || { set: this.spr.cantor, look: 'cantor', size: 1, lift: 0 };
    c.save(); c.translate(p.x, p.y); c.scale(s, s);
    c.globalAlpha=reveal;
    if (conv && !this.reduce) { const j = 0.05 + conv * 0.12; c.translate(Math.sin(this.time * 71) * j, Math.cos(this.time * 53) * j * 0.6); c.rotate(Math.sin(this.time * 37) * 0.04 * (1 + conv)); }
    if (dying) { c.rotate(dying * 0.35 * ((b.atkDir || 1) > 0 ? 1 : -1)); c.globalAlpha = 1 - dying; }
    // telegraph: one beat before an attack the boss rears up toward the side it strikes from and glows red; then it lunges
    const bw = !dying && b.windT != null && b.beat ? clamp(1 - (b.windT - this.songT) / b.beat, 0, 1) * (this.songT <= b.windT + 0.06 ? 1 : 0) : 0;
    const lunge = clamp(1 - (this.songT - b.attackT) / 0.4, 0, 1);
    if (bw > 0 || lunge > 0) { c.rotate((b.windDir || b.atkDir || 0) * (bw * 0.12 - lunge * 0.2)); c.scale(1 + lunge * 0.12, 1 + bw * 0.06 + lunge * 0.08); }
    if (bw > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = bw * bw * 0.8; c.drawImage(this.redGlow, -4.5, -10, 9, 10); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
    if (sovereign(this,c,b,B)){c.restore();return;}
    if (B.look !== 'cantor') { c.translate(0, -B.lift - Math.sin(this.time * 3) * (B.lift ? 0.3 : 0)); c.scale(B.size, B.size); }
    // lit, baked body
    const set = B.set, fr = set[Math.floor(this.time * 2.2) % set.length], k = 1 / fr.ppu;
    c.imageSmoothingEnabled = false;
    c.drawImage(fr.img, -fr.ox * k, -fr.oy * k, fr.img.width * k, fr.img.height * k);
    const a0 = c.globalAlpha;
    if (b.hitFlash > 0.02) { c.globalAlpha = a0 * b.hitFlash * 0.5; c.drawImage(fr.white, -fr.ox * k, -fr.oy * k, fr.img.width * k, fr.img.height * k); c.globalAlpha = a0; }
    else if (b.enraged && !dying) { c.globalAlpha = a0 * (0.16 + 0.12 * Math.sin(this.time * 9)); c.drawImage(fr.red, -fr.ox * k, -fr.oy * k, fr.img.width * k, fr.img.height * k); c.globalAlpha = a0; }
    if (B.look !== 'cantor') { // the other bosses: a burning heart and nothing else, so they cost no more than the Cantor
      const hh = fr.img.height * k, pulse = 0.7 + Math.sin(this.time * 8) * 0.3;
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = (0.35 + b.phase * 0.2) * pulse;
      c.drawImage(b.enraged ? this.redGlow : this.glow, -0.5, -hh * 0.62, 1, 1);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.restore(); return;
    }
    // live glows: pipes vent fire on hits, the exposed heart pulses, the eyes burn
    c.globalCompositeOperation = 'lighter';
    for (let i = -5; i <= 5; i++) {
      if (!(b.pipes > 0.05 || b.phase >= 2) || dying) break;
      const x = i * 0.55, h = 6.5 + (5 - Math.abs(i)) * 0.7;
      c.globalAlpha = b.pipes * 0.8 + (b.phase >= 2 ? 0.3 : 0); c.drawImage(this.warm, x - 0.7, -h - 3.4, 1.4, 2.0);
    }
    const pulse = 0.7 + Math.sin(this.time * 8) * 0.3;
    c.globalAlpha = (0.4 + b.phase * 0.2) * pulse; c.drawImage(this.glow, -1.1, -5.7 + breathe, 2.2, 2.2);
    c.globalAlpha = 1;
    c.fillStyle = b.phase === 3 ? '#ffffff' : '#ffb020';
    for (const [hx, hs] of [[-0.95, 0.65], [0.95, 0.65], [0, 0.85]]) { c.fillRect(hx - 0.25 * hs, -6.75, 0.14 * hs, 0.08); c.fillRect(hx + 0.11 * hs, -6.75, 0.14 * hs, 0.08); }
    c.globalCompositeOperation = 'source-over';
    c.restore();
  }

  drawDebris(c, d) {
    const p = this.projTo(this._pd || (this._pd = {}), d.x, d.y, d.z); if (!p || p.dz < 1.2) return;
    const r = clamp(d.r * p.s, 1, this.H * 0.05);
    const fade = clamp((d.life - d.t) / 0.5, 0, 1) * clamp((p.dz - 1.2) / 1.5, 0, 1);
    if(d.piece)return drawLimb(c,d,p,fade);
    c.globalAlpha = fade; c.fillStyle = d.gib&&!d.bone?(this.rampage>.1?'#d40013':'#990012'):this.fog(d.bone?FOG_BONE:d.c,p.dz);
    if (r < 2) { c.fillRect(p.x - r, p.y - r, r * 2, r * 2); c.globalAlpha = 1; return; } // far or tiny: a square is all it shows
    // the shard, rotated by hand (no save / rotate / restore per gib)
    const cs = Math.cos(d.rot) * r, sn = Math.sin(d.rot) * r, X = (u, v) => p.x + u * cs - v * sn, Y = (u, v) => p.y + u * sn + v * cs;
    c.beginPath(); c.moveTo(X(-1, -0.4), Y(-1, -0.4)); c.lineTo(X(-0.2, -1), Y(-0.2, -1)); c.lineTo(X(1, -0.3), Y(1, -0.3)); c.lineTo(X(0.6, 0.7), Y(0.6, 0.7)); c.lineTo(X(-0.5, 0.8), Y(-0.5, 0.8)); c.fill();
    c.globalAlpha = 1;
  }

  drawParts(c) {
    const cam = this.cam, P1 = this._p1 || (this._p1 = {}), P2 = this._p2 || (this._p2 = {});
    c.globalCompositeOperation = 'lighter';
    for (const p of this.parts) {
      if (p.k === 'smokeS' || p.k === 'smoke' || p.k === 'steam') continue;
      const q = this.projTo(P1, p.x, p.y, p.z); if (!q) continue;
      const k = p.t / p.life;
      if (p.k === 'ember') {
        if (this.post && q.dz < 5) { const r = q.s * 0.09; c.globalAlpha = (1 - k) * 0.5; c.drawImage(this.warm, q.x - r, q.y - r, r * 2, r * 2); c.globalAlpha = 1; }
        else { c.fillStyle = rgbaQ(p.c, (1 - k) * 0.9); const r = Math.max(1, q.s * 0.05); c.fillRect(q.x, q.y, r, r); }
      }
      else if (p.k === 'mote') {
        const a = Math.sin(k * Math.PI) * (0.35 + 0.35 * Math.sin(this.time * 3 + p.ph)) * clamp(1.3 - q.dz / 26, 0, 1);
        if (a > 0.02) { c.fillStyle = rgbaQ(p.c, a); c.fillRect(Math.round(q.x), Math.round(q.y), 1, 1); }
      }
      else if (p.k === 'bokeh') {
        const r = clamp(q.s * 0.05, 2, this.H * 0.05), a = Math.sin(k * Math.PI) * 0.22;
        c.globalAlpha = a; c.drawImage(p.cool ? this.glow : this.warm, q.x - r, q.y - r, r * 2, r * 2); c.globalAlpha = 1;
      }
      else if (p.k === 'rain') {
        const q2 = this.projTo(P2, p.x - 0.03, p.y + 0.6, p.z); if (!q2) continue;
        c.strokeStyle = rgbaQ('150,170,220', 0.35 + this.lightning * 0.4); c.lineWidth = 1; c.beginPath(); c.moveTo(Math.round(q.x), Math.round(q.y)); c.lineTo(Math.round(q2.x), Math.round(q2.y)); c.stroke();
      }
      else if (p.k === 'drip') { c.fillStyle = 'rgba(150,230,220,0.8)'; c.fillRect(Math.round(q.x), Math.round(q.y), 1, Math.max(1, Math.round(q.s * 0.08))); }
      else if (p.k === 'splash') { const r = q.s * (0.1 + k * 0.3); c.strokeStyle = rgbaQ('150,230,220', (1 - k) * 0.6); c.lineWidth = 1; c.beginPath(); c.ellipse(q.x, q.y, r, r * 0.3, 0, 0, TAU); c.stroke(); }
      else if (p.k === 'flake') drawFlake(this, c, p, q, k);
      else if (p.k === 'feather') { const sz = Math.max(1, Math.round(q.s * 0.07)); c.fillStyle = rgbaQ('255,250,236', Math.sin(k * Math.PI) * 0.8); const tw = Math.sin(this.time * 3 + p.ph) > 0; c.fillRect(Math.round(q.x), Math.round(q.y), tw ? sz * 2 : sz, tw ? sz : sz * 2); }
      else if (p.k === 'tracer') {
        const q2 = this.projTo(P2, p.x2, p.y2, p.z2); if (!q2) continue;
        c.strokeStyle = rgbaQ(p.c, 1 - k); c.lineWidth = 1.5; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q2.x, q2.y); c.stroke();
      }
      else if (p.k === 'flash') {
        const r = q.s * (0.55 - k * 2), col = p.side === 'L' ? '#ffd27a' : '#dff4ff';
        c.globalAlpha = 1 - k; c.drawImage(this.warm, q.x - r * 1.6, q.y - r * 1.6, r * 3.2, r * 3.2); c.globalAlpha = 1;
        const px = Math.max(1, Math.round(q.s * 0.06)); c.fillStyle = col;
        c.fillRect(Math.round(q.x - px), Math.round(q.y - px * 3), px * 2, px * 3); c.fillRect(Math.round(q.x - px * 2), Math.round(q.y - px), px * 4, px * 2);
      }
      else if (p.k === 'spark') { c.fillStyle = rgbaQ('255,220,140', 1 - k); c.fillRect(q.x, q.y, 2, 2); }
      else if (p.k === 'fire') { const r = q.s * p.r * (1 + k); c.globalAlpha = (1 - k) * 0.9; c.drawImage(this.glow, q.x - r, q.y - r, r * 2, r * 2); c.globalAlpha = 1; }
      else if (p.k === 'boom') {
        if (p.t < 0) continue;
        const r = q.s * p.r * (0.4 + k * 1.2);
        c.globalAlpha = (1 - k) * (0.7 - this.rampage * 0.35);
        c.drawImage(this.glow, q.x - r * 1.15, q.y - r * 1.15, r * 2.3, r * 2.3);
        c.fillStyle = `rgba(255,${(200 - k * 150) | 0},${(80 - k * 80) | 0},${(1 - k) * 0.8})`;
        c.beginPath(); c.arc(q.x, q.y, r, 0, TAU); c.fill();
        c.globalAlpha = 1;
      }
    }
    c.globalCompositeOperation = 'source-over';
    for (const p of this.parts) { // gun smoke drifting off the muzzles (world space, soft)
      if (p.k !== 'smoke' && p.k !== 'steam') continue;
      const q = this.projTo(P1, p.x, p.y, p.z); if (!q) continue;
      const k = p.t / p.life, r = Math.max(1, q.s * p.r * (1 + k * 1.5));
      c.fillStyle = p.k === 'steam' ? rgbaQ('230,200,180', (1 - k) * 0.22) : rgbaQ('170,160,160', (1 - k) * 0.35); c.beginPath(); c.arc(q.x, q.y, r, 0, TAU); c.fill();
    }
    // smoke (screen space at the muzzles)
    for (const p of this.parts) {
      if (p.k !== 'smokeS') continue;
      const k = p.t / p.life;
      c.fillStyle = rgbaQ('160,150,150', (1 - k) * 0.35);
      c.beginPath(); c.arc(p.x * this.W, p.y * this.H, (p.r + k * 0.04) * this.H, 0, TAU); c.fill();
    }
  }

  drawBlood(g) {
    // Thin tapered streaks follow the projected velocity, with a copper lit edge.
    const q=this._dropPoint||(this._dropPoint={});
    if(this.spray?.length)for(const hit of this.spray){
      const u=hit.t/.29,p=this.projTo(q,hit.x+hit.dir*u*.74,hit.y+u*.31,hit.z);
      if(!p||p.dz<1.7)continue;
      const r=Math.min(this.H*.14,p.s*(.28+.54*u)*hit.power);
      spatter(g,p.x,p.y,r,u,(1-u*u)*.95,hit.index,false,this.rampage);
    }
    for(let k=0;k<3;k++){
      g.beginPath();
      for(let i=k;i<this.blood.length;i+=3){
        const b=this.blood[i],p=this.projTo(q,b.x,b.y,b.z);
        if(!p||p.dz<1.9||p.x<0||p.x>this.W||p.y>this.H)continue;
        const dx=b.vx+(b.x-this.cam.x)*(SPEED-b.vz)/p.dz;
        const dy=-b.vy+(this.cam.y-b.y)*(SPEED-b.vz)/p.dz;
        const v=Math.sqrt(dx*dx+dy*dy)+.001,ux=dx/v,uy=dy/v;
        const r=clamp(b.r*p.s*(.96+.39*this.rampage),.62,3.2)*(1-.65*clamp(b.t/.75,0,1));
        const l=Math.min(7*r,r+p.s*v*.032);
        g.moveTo(p.x-ux*l,p.y-uy*l);
        g.lineTo(p.x-uy*r,p.y+ux*r);g.lineTo(p.x+ux*r,p.y+uy*r);
        g.lineTo(p.x+uy*r,p.y-ux*r);g.closePath();
      }
      g.fillStyle=this.rampage>.1?['#970008','#ed0014','#ff1724'][k]:['#69000b','#c40016','#f01020'][k];g.fill();
    }
  }

  drawSplats(g) {
    for(const s of this.splats){
      const a=(.84+this.rampage*.16)*(1-s.t/s.life)**1.6;
      spatter(g,s.x*this.W,(s.y+s.t*s.drip)*this.H,s.r*Math.min(this.H,this.W),s.t,a,Math.floor(s.x*100),false,this.rampage);
    }
  }

  // ---------------------------------------------------------------- the guns: WIDOW (left revolver) and HYMNAL (right autopistol)
  // the revolver sprite re-drawn as pixel art: downsampled, hard alpha, a few colour steps, dark outline
  pixGun(side) {
    const etched=revolver(side);if(etched)return etched;
    this._pixGun = this._pixGun || {};
    const key = side;
    if (this._pixGun[key]) return this._pixGun[key];
    const R = this.revolvers[side], h = 120, w = Math.round(R.img.width * h / R.img.height);
    const cv = document.createElement('canvas'); cv.width = w + 2; cv.height = h + 2;
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(R.img, 1, 1, w, h);
    const im = x.getImageData(0, 0, w + 2, h + 2), d = im.data, W2 = w + 2, solid = new Uint8Array(W2 * (h + 2));
    const q = (v) => Math.min(255, Math.round(v / 16) * 16 + 4);
    for (let i = 0; i < solid.length; i++) {
      const a = d[i * 4 + 3]; solid[i] = a > 110 ? 1 : 0;
      if (solid[i]) { const k = 255 / a; d[i * 4] = q(d[i * 4] * k); d[i * 4 + 1] = q(d[i * 4 + 1] * k); d[i * 4 + 2] = q(d[i * 4 + 2] * k); d[i * 4 + 3] = 255; } else d[i * 4 + 3] = 0;
    }
    for (let y = 0; y < h + 2; y++) for (let X = 0; X < W2; X++) { // outline
      const i = y * W2 + X; if (solid[i]) continue;
      if ((X > 0 && solid[i - 1]) || (X < W2 - 1 && solid[i + 1]) || (y > 0 && solid[i - W2]) || (y < h + 1 && solid[i + W2])) { d[i * 4] = 14; d[i * 4 + 1] = 8; d[i * 4 + 2] = 10; d[i * 4 + 3] = 255; }
    }
    x.putImageData(im, 0, 0);
    return (this._pixGun[key] = cv);
  }

  // forearm in the hunter's oxblood coat sleeve, from off-screen at the lower corner up to the grip (local gun units)
  drawArm(c) {
    const pts = [[-7, 30], [9, 31], [70, 92], [34, 104]];
    c.fillStyle = '#0e080a'; c.beginPath(); for (const [x, y] of pts) c.lineTo(x + (x > 0 ? 2 : -2), y + 1); c.closePath(); c.fill();
    c.fillStyle = '#4a1418'; c.beginPath(); for (const [x, y] of pts) c.lineTo(x, y); c.closePath(); c.fill();
    c.fillStyle = '#6e2428'; c.beginPath(); c.moveTo(-5, 32); c.lineTo(1, 32); c.lineTo(48, 100); c.lineTo(38, 103); c.closePath(); c.fill(); // light along the top
    c.fillStyle = '#2c0a0e'; c.beginPath(); c.moveTo(6, 33); c.lineTo(9, 31); c.lineTo(70, 92); c.lineTo(62, 96); c.closePath(); c.fill(); // shade underneath
    c.fillStyle = '#d8ccb0'; c.beginPath(); c.moveTo(-7, 30); c.lineTo(9, 31); c.lineTo(11, 35); c.lineTo(-6, 35); c.closePath(); c.fill(); // shirt cuff
  }

  drawGuns(c) {
    const W = this.W, H = this.H;
    const beat = this.cam.bob; this.cam.bob = Math.max(0, beat - 0.12);
    for (const side of ['L', 'R']) {
      const gk = this.guns[side], s = side === 'L' ? -1 : 1;
      if(drawHeavy(this,c,side,s,gk,beat))continue;
      if(drawPiece(this,c,side,s,gk,beat))continue;
      // held out in front, low and near the centre, arms reaching in from the lower corners (as in Tom's reference)
      const base = { x: W / 2 + s * H * 0.6, y: H * 0.9 };
      const kick = gk.kick;
      const headbang = Math.sin(this.songT * Math.PI * 2.5) * 2 + beat * 2;
      const by = base.y + kick * H * 0.035 + headbang + (1 - this.gunRaise) * H * 0.7;
      c.save();
      c.translate(base.x + s * kick * H * 0.015, by);
      c.rotate(-s * 0.13 + s * kick * -0.4); // angled in towards the centre for depth; // recoil flips the muzzle up and out
      const u = H / 100 * 0.82;
      c.scale(u * (side === 'L' ? -1 : 1), u);
      c.translate(0, -10); // the fist sits a little above the base so it stays on screen; the sleeve follows
      this.drawArm(c);
      // revolver + gloved hand (high-res lit sprite, scaled down smoothly)
      const R = this.revolvers[side], f = 64 / R.img.height; // sprite height in local units
      const ox = -R.grip[0] * f, oy = 32 - R.grip[1] * f;
      const px = this.pixGun(side);
      c.imageSmoothingEnabled = false; c.drawImage(px, ox, oy, R.img.width * f, R.img.height * f);
      const mz = [ox + R.muzzle[0] * f, oy + R.muzzle[1] * f];
      this.drawTrace(c,gk,mz[0],mz[1],side);
      // muzzle flash: one pre-rendered frame (src/effects.js), a new one for each shot
      if (gk.flash > 0) {
        const F = this.flashFr, fr = F[side][gk.shot % F[side].length], r = (16 + gk.flash * 22) * F.span;
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = gk.flash;
        c.drawImage(fr, mz[0] - r, mz[1] - r, r * 2, r * 2);
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
      c.restore();
    }
    // brass casings
    for (const k of this.casings) {
      c.save(); c.translate(k.x * W, k.y * H); c.rotate(k.rot); c.fillStyle = '#d8a83a'; const s = H * 0.012; c.fillRect(-s, -s * 2, s * 2, s * 4); c.fillStyle = '#8a6418'; c.fillRect(-s, s * 1.4, s * 2, s * 0.6); c.restore();
    }
  }

  // ---------------------------------------------------------------- the Deadbeat himself (menu + intro camera move)
  // Original character: a human vampire hunter. Wide-brimmed hat, long oxblood leather coat with a shoulder cape,
  // silver-bullet bandolier, a cigarette. The WIDOW and the HYMNAL in hand. Lit per pixel each frame.
  drawPlayer(c, p) {
    if(this.camMode==='intro' && art.turn)return orbitHunter(this,c,p,art.turn);
    const H = this.spr.hunter, t = this.time, st = this.player.stand;
    let fr, flip = 1, front = false;
    if (this.camMode === 'fp') { // running down the nave, guns levelled
      const pl = this.player, firing = t - pl.fireT < 0.11 ? pl.fire : null;
      const set = firing ? H.back['fire' + firing] : H.back.run;
      fr = set[Math.floor(t * 2.6 * set.length) % set.length];
      this.playerFocus = null;
    } else {
      const th = this.camTh ?? Math.PI, cv = Math.cos(th), sv = Math.sin(th);
      if (cv < -0.42) { front = true; const set = st > 0.5 ? H.ready : H.front; fr = set[Math.floor(t * (st > 0.5 ? 1.5 : 0.8)) % set.length]; }
      else if (cv > 0.42) fr = H.stand[Math.floor(t * 1.5) % H.stand.length];
      else { fr = H.side[Math.floor(t * 1.5) % H.side.length]; flip = sv < 0 ? 1 : -1; }
      this.playerFocus = { y: (p.y - 1.0 * p.s) / this.H, half: clamp(0.55 * p.s / this.H, 0.12, 0.34) };
    }
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(p.x, p.y, 0.5 * p.s, 0.12 * p.s, 0, 0, TAU); c.fill();
    fr=hunter[front?(st>.5?1:0):flip<0?2:3]||fr;
    const k = p.s / fr.ppu;
    c.save(); c.translate(Math.round(p.x), Math.round(p.y)); c.scale(flip, 1); c.imageSmoothingEnabled = false;
    c.drawImage(fr.img, -fr.ox * k, -fr.oy * k, fr.img.width * k, fr.img.height * k);
    c.restore();
    // cigarette ember + smoke in the menu
    if (!hunter.length && front && st < 0.5) {
      const ex = p.x + H.mouth[0] * p.s, ey = p.y + H.mouth[1] * p.s, puff = 0.6 + 0.4 * Math.sin(t * 0.9);
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.8 * puff;
      c.drawImage(this.warm, ex - p.s * 0.08, ey - p.s * 0.08, p.s * 0.16, p.s * 0.16); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 9; i++) {
        const ph = (t * 0.22 + i / 9) % 1, r = Math.max(1, Math.round(p.s * (0.02 + ph * 0.07)));
        const sx = ex + Math.sin(t * 1.3 + i * 1.7 + ph * 4) * p.s * 0.06 * ph + ph * p.s * 0.04, sy = ey - ph * p.s * 0.7;
        c.fillStyle = rgbaQ('200,190,185', (1 - ph) * 0.25); c.fillRect(Math.round(sx - r), Math.round(sy - r), r * 2, r * 2);
      }
    }
  }
}
Object.assign(World.prototype, PROPS2); // set dressing for missions 8-20
