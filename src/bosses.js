// DEADBEAT — the boss at the end of every mission. Pure data, keyed by song id.
// The fight is the whole finale: phase I for its first half, phase II (enraged) for the second half.
// look: which baked sprite the boss uses ('cantor' organ-choir demon, 'wraith' a giant shrieker, 'king' a giant husk,
//   'fiend' a giant bellow). tint: an RGB wash baked over the sprite once, so each boss reads differently at no
//   per-frame cost. scale: on-screen size. attacks: [phase I, phase II] patterns, charted into the finale by song.js:
//   sweep   claw sweeps across: a quick left-right run from the second beat, every other bar (every bar when enraged)
//   slam    overhead slams on the downbeat: both guns on beat one, with room around it
//   volley  the boss hurls a wall of bone: a hold note you shred on full auto
//   barrage a salvo of both-guns diamonds on every beat
export const BOSSES = {
  'rip-and-rattle':       { name: 'The Cantor', look: 'cantor', tint: null, scale: 1, attacks: ['sweep', 'volley'] },
  'iron-communion':       { name: 'The Bell-Wraith', look: 'wraith', tint: [120, 150, 255], scale: 1, attacks: ['slam', 'sweep'] },
  'marrow-engine':        { name: 'The Marrow King', look: 'king', tint: [235, 220, 190], scale: 1, attacks: ['volley', 'slam'] },
  'hymn-for-a-furnace':   { name: 'The Organ Fiend', look: 'fiend', tint: [255, 110, 30], scale: 1, attacks: ['barrage', 'sweep'] },
  'gallows-gallop':       { name: 'The Hanged Judge', look: 'king', tint: [150, 40, 40], scale: 1.05, attacks: ['slam', 'barrage'] },
  'sepulchre-stomp':      { name: 'The Drowned Abbess', look: 'wraith', tint: [60, 200, 180], scale: 1.1, attacks: ['sweep', 'volley'] },
  'thousand-mouth-choir': { name: 'The Thousand Mouths', look: 'cantor', tint: [200, 60, 255], scale: 1.1, attacks: ['barrage', 'slam'] },
  // missions 8-20: names match the story cards; looks, tints and attacks from the campaign thread
  'leech-litany': { name: 'The Leech Abbot', look: 'fiend', tint: [111, 174, 58], scale: 1, attacks: ['volley', 'slam'] },
  'ink-and-cinder': { name: 'The Ash Scribe', look: 'wraith', tint: [255, 138, 42], scale: 1.05, attacks: ['sweep', 'barrage'] },
  'black-frost-procession': { name: 'The Frost Prior', look: 'king', tint: [159, 216, 255], scale: 1.1, attacks: ['slam', 'sweep'] },
  'pickaxe-requiem': { name: 'The Pit Saint', look: 'fiend', tint: [176, 136, 80], scale: 1, attacks: ['slam', 'volley'] },
  'cleaver-canticle': { name: 'The Butcher Bishop', look: 'cantor', tint: [200, 30, 40], scale: 1.05, attacks: ['sweep', 'slam'] },
  'bog-lantern': { name: 'The Bog Mother', look: 'wraith', tint: [166, 255, 90], scale: 1.1, attacks: ['volley', 'barrage'] },
  'seven-cracked-mirrors': { name: 'The Reflection', look: 'wraith', tint: [176, 112, 255], scale: 1, attacks: ['sweep', 'volley'] },
  'rosary-of-thorns': { name: 'The Thorn Bride', look: 'king', tint: [122, 24, 56], scale: 1.05, attacks: ['barrage', 'sweep'] },
  'abyss-sermon': { name: 'The Bridgekeeper', look: 'cantor', tint: [90, 106, 255], scale: 1.1, attacks: ['volley', 'slam'] },
  'salt-and-sulphur': { name: 'The Pillar of Salt', look: 'fiend', tint: [240, 232, 208], scale: 1, attacks: ['sweep', 'barrage'] },
  'wax-prophet': { name: 'The Wax Prophet', look: 'cantor', tint: [255, 192, 64], scale: 1.05, attacks: ['barrage', 'volley'] },
  'confession-engine': { name: 'The Grand Inquisitor', look: 'king', tint: [104, 144, 176], scale: 1.1, attacks: ['slam', 'barrage'] },
  'last-rites-overdrive': { name: 'The Hollow Conductor', look: 'fiend', tint: [255, 48, 16], scale: 1.2, attacks: ['barrage', 'slam'] },
};
const LOOKS = ['cantor', 'wraith', 'king', 'fiend'], PATTERNS = ['sweep', 'slam', 'volley', 'barrage'];
const TITLES = ['Abbot', 'Hangman', 'Choirmaster', 'Gravewarden', 'Penitent', 'Bellringer', 'Sexton', 'Inquisitor', 'Lamplighter', 'Ferryman', 'Undertaker', 'Witchfinder', 'Prior'];
const EPITHETS = ['of Ash', 'of Nails', 'of the Pit', 'Unburied', 'of Rust', 'of Embers', 'of Teeth', 'of the Deep', 'Unhallowed', 'of Chains'];
const TINTS = [[255, 90, 60], [90, 255, 140], [255, 220, 80], [120, 120, 255], [255, 60, 160], [80, 220, 255], [200, 200, 200]];

// Bosses for tracks without an entry are made up from the id, so every mission (including new ones) gets a fight.
export function bossFor(song) {
  if (song.boss) return { ...bossFor({ id: song.id }), ...song.boss };
  if (BOSSES[song.id]) return BOSSES[song.id];
  let h = 2166136261; for (const ch of song.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const pick = (a, k) => a[(h >>> k) % a.length];
  const p1 = pick(PATTERNS, 3); let p2 = pick(PATTERNS, 11); if (p2 === p1) p2 = PATTERNS[(PATTERNS.indexOf(p1) + 1) % 4];
  return { name: `The ${pick(TITLES, 5)} ${pick(EPITHETS, 13)}`, look: pick(LOOKS, 7), tint: pick(TINTS, 17), scale: 1 + ((h >>> 19) % 3) * 0.05, attacks: [p1, p2] };
}
