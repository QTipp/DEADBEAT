// DEADBEAT — the HD-2D stages of missions 8-20: stage table, lamps, set dressing and skies, plugged into src/world.js.
// Budget: every stage here must cost no more per frame than the cathedral nave (mission 1), which holds 60 fps on iPhone.
// Walls, floor and ceiling are one software-rastered image whatever the stage, so the budget is spent on canvas draws:
// pillars, lamps (sprite + glows), at most one prop per bay, cheap skies (a handful of fills) and light particle rates.
// Measure with: node test/stagecost.mjs 1,8,9,...  (compares draw calls, covered pixels and world draw time with the nave)

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mod = (n, m) => ((n % m) + m) % m;

// Same fields as STAGES in world.js. Extra fields: threshold / rayCol (post look), bells: false (beams without a bell),
// flakes: { rate per second, c 'r,g,b', size in units, fall in units/s (negative rises), glow } for drifting particles.
export const STAGES2 = {
  ward: { fog: [12, 20, 12], sky: ['#040604', '#0c140a'], floor: 'wardTiles', wall: 'wardWall', wallH: 9, wallX: 5.2, ceil: 'wardVault', ceilH: 9,
    pillar: 'wardCol', pillarH: 8.5, arches: [110, 112, 96], archUp: 1.2, lamp: 'lantern', props: 'ward', light: null, parts: 'dust',
    flakes: { rate: 9, c: '150,230,110', size: 0.06, fall: -0.12 }, rayCol: [0.7, 1.0, 0.6] },
  scriptorium: { fog: [34, 16, 8], sky: ['#0a0402', '#5a1a06'], floor: 'parquet', wall: 'bookshelf', wallH: 14, wallX: 5.6, ceil: null,
    pillar: 'bookCol', pillarH: 12, lamp: 'lectern', props: 'scriptorium', light: 'furnace', parts: 'embers', bloomK: 0.6, raysK: 0.6,
    flakes: { rate: 7, c: '236,222,186', size: 0.13, fall: 0.7 } },
  cloister: { fog: [18, 24, 36], sky: ['#02040a', '#0a1a2a'], floor: 'snowFloor', wall: 'frostArcade', wallH: 7, wallX: 5.0, ceil: null,
    pillar: 'iceCol', pillarH: 7, arches: [150, 170, 200], archUp: 1.0, lamp: 'lantern', props: 'cloister', light: 'aurora', parts: 'dust',
    flakes: { rate: 36, c: '240,246,255', size: 0.06, fall: 1.3 }, rayCol: [0.5, 1.0, 0.8] },
  mine: { fog: [16, 12, 8], sky: ['#050403', '#0a0806'], floor: 'mineFloor', wall: 'mineWall', wallH: 6, wallX: 4.2, ceil: 'mineCeil', ceilH: 6,
    pillar: 'post', pillarH: 6, beams: true, bells: false, lamp: 'lantern', props: 'mine', light: null, parts: 'dust' },
  abattoir: { fog: [24, 8, 8], sky: ['#060202', '#140404'], floor: 'killFloor', wall: 'tileWall', wallH: 8, wallX: 5.0, ceil: 'beamCeil', ceilH: 8,
    pillar: 'girder', pillarH: 8, lamp: 'brazierS', props: 'abattoir', light: null, parts: 'dust' },
  marsh: { fog: [14, 22, 14], sky: ['#040806', '#16261a'], floor: 'bog', floorGlow: 'water', wall: 'reeds', wallH: 5, wallX: 6.4, ceil: null,
    pillar: null, lamp: 'lantern', props: 'marsh', light: 'wispmoon', parts: 'dust',
    flakes: { rate: 5, c: '170,255,140', size: 0.1, fall: -0.15, glow: true }, rayCol: [0.6, 1.0, 0.6] },
  gallery: { fog: [16, 8, 22], sky: ['#06030a', '#120818'], floor: 'violetMarble', wall: 'mirrors', wallH: 12, wallX: 5.4, ceil: 'coffer', ceilH: 12,
    pillar: 'giltCol', pillarH: 11, arches: [150, 110, 170], archUp: 1.5, lamp: 'candelabra', props: 'gallery', light: null, parts: 'dust', threshold: 0.62 },
  garden: { fog: [30, 14, 18], sky: ['#1a0610', '#a0342a'], floor: 'gardenPath', wall: 'thornHedge', wallH: 5, wallX: 6.0, ceil: null,
    pillar: null, lamp: 'lantern', props: 'garden', light: 'dusk', parts: 'ash', backdrop: 'spires',
    flakes: { rate: 9, c: '170,24,44', size: 0.08, fall: 0.5 }, rayCol: [1.0, 0.5, 0.35] },
  bridge: { fog: [6, 8, 20], sky: ['#010104', '#0a0c24'], floor: 'boneBridge', wall: 'boneRail', wallH: 2, wallX: 4.0, ceil: null,
    pillar: null, lamp: 'skullCandle', props: 'bridge', light: 'stars', parts: 'ash', rayCol: [0.6, 0.7, 1.0] },
  salt: { fog: [90, 84, 76], sky: ['#1a1820', '#8a8070'], floor: 'saltCrust', wall: null, ceil: null, pillar: null,
    lamp: 'brazierS', props: 'salt', light: 'eclipse', parts: 'dust', backdrop: 'mesas', threshold: 0.8, bloomK: 0.6, rayCol: [1.0, 0.95, 0.9] },
  hive: { fog: [30, 18, 6], sky: ['#0a0602', '#2a1806'], floor: 'combFloor', wall: 'waxWall', wallH: 10, wallX: 5.4, ceil: 'combCeil', ceilH: 10,
    pillar: 'waxCol', pillarH: 9.5, lamp: 'candles', props: 'hive', light: null, parts: 'embers', bloomK: 0.7, threshold: 0.66 },
  inquisitor: { fog: [10, 12, 20], sky: ['#020308', '#0a0e1c'], floor: 'slabFloor', wall: 'inqWall', wallH: 14, wallX: 5.6, ceil: 'inqVault', ceilH: 14,
    pillar: 'ironCol', pillarH: 13, arches: [70, 70, 84], lamp: 'brazierS', props: 'inquisitor', light: null, parts: 'ash', rayCol: [0.6, 0.75, 1.0] },
  gate: { fog: [40, 8, 6], sky: ['#1a0202', '#c02a08'], floor: 'obsidian', floorGlow: 'furnace', wall: 'spikes', wallH: 6, wallX: 6.0, ceil: null,
    pillar: 'obelisk', pillarH: 9, lamp: 'brazierS', props: 'gate', light: 'gate', parts: 'embers', bloomK: 0.6, rayCol: [1.0, 0.4, 0.15] },
};
export const STAGE_OF2 = {
  'leech-litany': 'ward', 'ink-and-cinder': 'scriptorium', 'black-frost-procession': 'cloister', 'pickaxe-requiem': 'mine',
  'cleaver-canticle': 'abattoir', 'bog-lantern': 'marsh', 'seven-cracked-mirrors': 'gallery', 'rosary-of-thorns': 'garden',
  'abyss-sermon': 'bridge', 'salt-and-sulphur': 'salt', 'wax-prophet': 'hive', 'confession-engine': 'inquisitor', 'last-rites-overdrive': 'gate',
};
export const LAMPS2 = {
  lectern: { x: 3.7, flames: [[0.33, 1.55]], r: 0.3, pool: 0.8 },
  brazierS: { x: 4.0, flames: [[0, 1.2]], r: 0.6, pool: 1.1 }, // the organ pit's brazier with smaller glows (cheaper to paint)
  candles: { x: 3.9, flames: [[0.3, 1.32], [-0.05, 1.55], [-0.45, 0.75]], r: 0.3, pool: 1.0 },
};
// pixel-art props each stage needs baked (lamps included)
export const STAGE_PROPS = {
  ward: ['cot'], scriptorium: ['lectern'], cloister: ['frozenMonk'], mine: ['minecart'], abattoir: ['carcass', 'brazierS'], marsh: ['deadTree'],
  gallery: ['mirrorStand'], garden: ['rosebush'], salt: ['cairn', 'saltPilgrim', 'brazierS'], hive: ['candles'], inquisitor: ['rack', 'brazierS'], gate: ['brazierS'],
};

// ---------------------------------------------------------------- set dressing: at most one sprite per bay
export const PROPS2 = {
  props_ward(c, z, bay) { const side = bay % 2 ? -1 : 1; this.sprite(c, this.spr.props.cot, side * 3.2, 0, z + 3, side); },
  props_scriptorium() {},
  props_cloister(c, z, bay) { const side = bay % 2 ? 1 : -1; this.sprite(c, this.spr.props.frozenMonk, side * 3.0, 0, z + 2, -side); },
  props_mine(c, z, bay) {
    if (bay % 3 === 0) this.sprite(c, this.spr.props.minecart, (bay % 2 ? -1 : 1) * 2.7, 0, z + 3);
    else if (bay % 3 === 1) { const p = this.proj((bay % 2 ? 1 : -1) * (this.S.wallX - 0.05), 2.6, z + 3); if (p && p.dz < 40) this.glint(c, p, '255,210,120', 0.6); } // a relic glinting in the seam
  },
  props_abattoir(c, z, bay) { const side = bay % 2 ? -1 : 1, sw = Math.sin(this.time * 1.1 + bay) * 0.08; this.sprite(c, this.spr.props.carcass, side * 2.5 + sw, 4.6, z + 3); },
  props_marsh(c, z, bay) {
    const side = bay % 2 ? -1 : 1; this.sprite(c, this.spr.props.deadTree, side * 4.6, 0, z + 3, side);
    if (bay % 4 === 0) this.sprite(c, this.spr.props.crow[mod(Math.floor(this.time * 0.8 + bay), 2)], side * 3.6, 3.6, z + 3, -side);
  },
  props_gallery(c, z, bay) { const side = bay % 2 ? 1 : -1; this.sprite(c, this.spr.props.mirrorStand, side * 3.3, 0, z + 3, side); },
  props_garden(c, z, bay) { const side = bay % 2 ? -1 : 1; this.sprite(c, bay % 3 === 0 ? this.spr.props.angel : this.spr.props.rosebush, side * 4.4, 0, z + 3, side); },
  props_bridge(c, z, bay) { if (bay % 3 === 0) { const side = bay % 2 ? -1 : 1; this.sprite(c, this.spr.props.crow[mod(Math.floor(this.time * 0.9 + bay), 2)], side * (this.S.wallX - 0.05), 2.0, z + 2.5, -side); } },
  props_salt(c, z, bay) { const side = bay % 2 ? 1 : -1; this.sprite(c, bay % 3 === 2 ? this.spr.props.saltPilgrim : this.spr.props.cairn, side * (bay % 3 === 2 ? 5.0 : 4.2), 0, z + 3, side); },
  props_hive() {},
  props_inquisitor(c, z, bay) { if (bay % 2 === 0) { const side = bay % 4 ? -1 : 1; this.sprite(c, this.spr.props.rack, side * 3.2, 0, z + 3, side); } },
  props_gate(c, z, bay) { const side = bay % 2 ? -1 : 1; this.sprite(c, this.spr.props.stakes[mod(bay, 3)], side * 4.4, 0, z + 3); },
  // a small additive glint (one draw)
  glint(c, p, rgb, a) { const r = p.s * 0.5; c.globalCompositeOperation = 'lighter'; c.globalAlpha = clamp(1 - p.dz / 40, 0, 1) * a; c.drawImage(this.glowOf(rgb), p.x - r, p.y - r, r * 2, r * 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; },
};

// ---------------------------------------------------------------- skies (called with this = World, after the sky gradient; composite is 'lighter' on entry)
export const SKIES = {
  aurora(c, vx, add) { // curtains of green light, three bands, slow
    const { W, H, HZ, time: t } = this;
    for (let b = 0; b < 3; b++) {
      const y0 = HZ - H * (0.42 - b * 0.08), amp = H * 0.04;
      c.fillStyle = b === 1 ? 'rgba(120,255,190,0.10)' : 'rgba(90,220,160,0.08)';
      c.beginPath(); c.moveTo(-20, y0);
      for (let i = 0; i <= 16; i++) { const x = (i / 16) * (W + 40) - 20; c.lineTo(x, y0 + Math.sin(i * 0.8 + t * 0.4 + b * 2) * amp); }
      for (let i = 16; i >= 0; i--) { const x = (i / 16) * (W + 40) - 20; c.lineTo(x, y0 + H * 0.12 + Math.sin(i * 0.8 + t * 0.4 + b * 2 + 0.6) * amp); }
      c.fill();
    }
    add(this.glowOf('150,180,255'), vx + W * 0.25, HZ - H * 0.3, H * 0.2, 0.25);
    this.lightAt(vx, HZ - H * 0.3, 0.45);
  },
  wispmoon(c, vx, add) { // a sick green moon behind the marsh fog
    const { W, H, HZ } = this, mx = vx - W * 0.18, my = HZ - H * 0.24, r = H * 0.06;
    add(this.glowOf('170,255,120'), mx, my, r * 5, 0.35);
    c.globalCompositeOperation = 'source-over'; c.fillStyle = '#b8d0a0'; c.beginPath(); c.arc(Math.round(mx), Math.round(my), r, 0, TAU); c.fill();
    c.fillStyle = 'rgba(20,38,24,0.75)'; c.fillRect(Math.round(mx - r * 1.6), Math.round(my + r * 0.1), Math.round(r * 3.2), Math.max(2, Math.round(r * 0.25))); // a bar of fog over it
    this.lightAt(mx, my, 0.55);
  },
  dusk(c, vx, add) { // a swollen sun sinking at the end of the path
    const { H, HZ } = this, r = H * 0.1;
    add(this.glowOf('255,110,60'), vx, HZ, r * 4.5, 0.5);
    c.globalCompositeOperation = 'source-over'; c.fillStyle = '#ff9a5a'; c.beginPath(); c.arc(Math.round(vx), Math.round(HZ), r, Math.PI, TAU); c.fill();
    c.fillStyle = '#ffd0a0'; c.fillRect(Math.round(vx - r * 0.7), Math.round(HZ - r * 0.45), Math.round(r * 1.4), 2);
    this.lightAt(vx, HZ - r * 0.5, 0.8);
  },
  stars(c, vx, add) { // a field of cold stars over the abyss; one falls every few seconds
    const { W, H, HZ, time: t } = this;
    c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 44; i++) { const x = (i * 211.7) % (W + 40) - 20, y = ((i * 97.3) % 1) * 0 + ((i * 53) % 100) / 100 * (HZ - 6), tw = 0.5 + 0.5 * Math.sin(t * 2 + i); c.fillStyle = i % 5 ? `rgba(200,210,255,${0.4 + tw * 0.4})` : '#fff4d8'; c.fillRect(Math.round(x), Math.round(y), i % 7 ? 1 : 2, i % 7 ? 1 : 2); }
    const ph = (t * 0.35) % 1, k = Math.floor(t * 0.35); // falling star
    if (ph < 0.25) { const sx = ((k * 331) % W), sy = H * 0.08 + (k * 71 % 40), d = ph * 4 * H * 0.3; c.strokeStyle = `rgba(230,240,255,${1 - ph * 4})`; c.lineWidth = 1; c.beginPath(); c.moveTo(sx + d, sy + d * 0.5); c.lineTo(sx + d - 18, sy + d * 0.5 - 9); c.stroke(); }
    c.globalCompositeOperation = 'lighter';
    add(this.glowOf('150,180,255'), vx, HZ - H * 0.1, H * 0.3, 0.18);
    this.lightAt(vx, HZ - H * 0.12, 0.4);
  },
  eclipse(c, vx, add) { // a black sun ringed white over the salt
    const { H, HZ } = this, my = HZ - H * 0.28, r = H * 0.07;
    add(this.glowOf('255,250,236'), vx, my, r * 5, 0.75);
    add(this.glow, vx, my, r * 1.6, 1);
    c.globalCompositeOperation = 'source-over'; c.fillStyle = '#0a0806'; c.beginPath(); c.arc(Math.round(vx), Math.round(my), r, 0, TAU); c.fill();
    this.lightAt(vx, my, 1.1);
  },
  gate(c, vx, add) { // the gate itself, black against the fire, open
    const { H, HZ } = this, w = H * 0.34, h = H * 0.42;
    add(this.glowOf('255,110,30'), vx, HZ - h * 0.35, h * 0.9, 0.55 + this.intensity * 0.2);
    c.globalCompositeOperation = 'source-over'; c.fillStyle = '#120202';
    c.fillRect(Math.round(vx - w / 2), Math.round(HZ - h), Math.round(w * 0.28), Math.round(h) + 2); // left tower
    c.fillRect(Math.round(vx + w / 2 - w * 0.28), Math.round(HZ - h), Math.round(w * 0.28), Math.round(h) + 2); // right tower
    c.beginPath(); c.moveTo(vx - w / 2, HZ - h * 0.72); c.quadraticCurveTo(vx, HZ - h * 1.15, vx + w / 2, HZ - h * 0.72); c.lineTo(vx + w / 2, HZ - h * 0.62); c.quadraticCurveTo(vx, HZ - h * 0.98, vx - w / 2, HZ - h * 0.62); c.fill(); // arch
    for (const s of [-1, 1]) { const tx = vx + s * (w / 2 - w * 0.14); c.beginPath(); c.moveTo(tx - w * 0.16, HZ - h); c.lineTo(tx, HZ - h * 1.22); c.lineTo(tx + w * 0.16, HZ - h); c.fill(); }
    this.lightAt(vx, HZ - h * 0.4, 0.9 + this.intensity * 0.3);
  },
};
export const BACKDROPS = {
  mesas(c, vx, dark) { // flat-topped buttes far across the salt
    const { W, H, HZ } = this; c.fillStyle = dark;
    for (const [ox, w, h] of [[-0.42, 0.16, 0.05], [-0.18, 0.09, 0.035], [0.22, 0.2, 0.06], [0.45, 0.1, 0.03]]) {
      const x = vx + ox * W, ww = w * W, hh = h * H;
      c.beginPath(); c.moveTo(x - ww / 2 - hh, HZ + 1); c.lineTo(x - ww / 2, HZ - hh); c.lineTo(x + ww / 2, HZ - hh); c.lineTo(x + ww / 2 + hh, HZ + 1); c.fill();
    }
  },
};

// ---------------------------------------------------------------- drifting particles (spores, pages, snow, petals, wisps)
export function spawnFlakes(w, dt, rand, SPEED) {
  const F = w.S.flakes, cam = w.cam;
  for (let i = 0, n = F.rate * dt + Math.random(); i < n - 1; i++) {
    const rise = F.fall < 0;
    w.parts.push({ k: 'flake', x: cam.x + rand(-7, 7), y: rise ? rand(0, 3) : rand(4, 10), z: cam.z + rand(2, 28), vx: rand(-0.3, 0.3), vy: -F.fall * rand(0.6, 1.2),
      vz: w.camMode === 'fp' ? SPEED * 0.25 : 0, life: rand(3, 6), t: 0, ph: rand(0, TAU), c: F.c, sz: F.size, glow: !!F.glow });
  }
}
export function drawFlake(w, c, p, q, k) {
  const a = Math.sin(k * Math.PI);
  if (p.glow) { const r = q.s * p.sz * 3; c.globalAlpha = a * 0.7; c.drawImage(w.glowOf(p.c), q.x - r, q.y - r, r * 2, r * 2); c.globalAlpha = 1; return; } // drawParts draws additively
  const sz = Math.max(1, Math.round(q.s * p.sz)), tw = Math.sin(w.time * 3 + p.ph) > 0;
  c.fillStyle = `rgba(${p.c},${a * 0.85})`; c.fillRect(Math.round(q.x), Math.round(q.y), tw ? sz * 2 : sz, tw ? sz : sz * 2);
}
