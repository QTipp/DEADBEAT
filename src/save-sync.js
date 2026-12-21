// Keeps the player's save in their Claude account when the game runs as a Claude artifact.
//
// The game saves everything (progress, records, calibration, settings) as `deadbeat.*` keys in localStorage. Inside
// the Claude app that storage may not outlive the app, so this module mirrors those keys into the artifact's private
// per-player database (data/users/<id>, one document per key, plus `_meta` with the time of the last change) and puts
// them back before the game starts. Elsewhere (the installed web app, a local server) `window.claude` is absent, and
// localStorage is the save on its own.
//
// Rules that keep a save from being lost:
// - Nothing is written to the account until one full read of it has answered from the server. A slow or failed
//   read never counts as "no save", so a fresh device can't overwrite a real save.
// - The newer side wins, by the time of its last change. A device whose storage was wiped has no time, so the account
//   wins there.
// - Reset Progress removes the progress keys locally; those removals are mirrored, so a reset lasts. Nothing else
//   erases the account save.

const PREFIX = 'deadbeat.', STAMP = 'deadbeatSync.at', META = '_meta';
const BOOT_WAIT = 9000, RETRY = 10000, DEBOUNCE = 1200;

const proto = typeof Storage !== 'undefined' ? Storage.prototype : null;
const raw = proto && { set: proto.setItem, remove: proto.removeItem, clear: proto.clear, get: proto.getItem, key: proto.key };
let ls = null;
try { ls = window.localStorage; const t = '__deadbeat_probe'; ls.setItem(t, '1'); ls.removeItem(t); } catch (e) { ls = null; }

// Where the browser refuses storage outright, give the game an in-memory store that the account save fills.
if (!ls) {
  const mem = new Map();
  const shim = {
    get length() { return mem.size; },
    key: (i) => [...mem.keys()][i] ?? null,
    getItem: (k) => (mem.has(String(k)) ? mem.get(String(k)) : null),
    setItem: (k, v) => { mem.set(String(k), String(v)); changed(String(k)); },
    removeItem: (k) => { mem.delete(String(k)); changed(String(k)); },
    clear: () => { const ks = [...mem.keys()]; mem.clear(); ks.forEach(changed); },
  };
  try { Object.defineProperty(window, 'localStorage', { configurable: true, get: () => shim }); ls = shim; } catch (e) {}
}

const own = (k) => typeof k === 'string' && k.startsWith(PREFIX);
const get = (k) => { try { return !ls ? null : ls instanceof Storage ? raw.get.call(ls, k) : ls.getItem(k); } catch (e) { return null; } };
const quietSet = (k, v) => { try { ls instanceof Storage ? raw.set.call(ls, k, v) : ls.setItem(k, v); } catch (e) {} };
const quietRemove = (k) => { try { ls instanceof Storage ? raw.remove.call(ls, k) : ls.removeItem(k); } catch (e) {} };
function localKeys() {
  const out = {};
  if (!ls) return out;
  try { for (let i = 0; i < ls.length; i++) { const k = ls instanceof Storage ? raw.key.call(ls, i) : ls.key(i); if (own(k)) out[k] = get(k); } } catch (e) {}
  return out;
}
const docId = (k) => k.slice(PREFIX.length).replace(/[^A-Za-z0-9_-]/g, (c) => '~' + c.charCodeAt(0).toString(16));

// ---- watching the game's writes ----
const dirty = new Set();
let col = null, known = false, timer = 0, busy = false, applying = false, stale = false;
function changed(k) {
  if (applying || !own(k)) return;
  dirty.add(k);
  // Only a change made after the account answered is newer than the account. Before that the game is just writing
  // its defaults into an empty store, which must not outrank a real save.
  if (known && !stale) quietSet(STAMP, String(Date.now()));
  schedule(DEBOUNCE);
}
if (proto && ls instanceof Storage) {
  proto.setItem = function (k, v) { const r = raw.set.call(this, k, v); if (this === ls) changed(String(k)); return r; };
  proto.removeItem = function (k) { const r = raw.remove.call(this, k); if (this === ls) changed(String(k)); return r; };
  proto.clear = function () { const ks = this === ls ? Object.keys(localKeys()) : []; const r = raw.clear.call(this); ks.forEach(changed); return r; };
}
function schedule(ms) { if (!col || !known) return; clearTimeout(timer); timer = setTimeout(flush, ms); }

// One write at a time; a failed write keeps its key dirty and tries again later.
async function flush() {
  if (busy || !col || !known || !dirty.size) return;
  busy = true;
  try {
    for (const k of [...dirty]) {
      const v = get(k), ref = col.doc(docId(k));
      if (v == null) await ref.delete(); else await ref.set({ k, v, at: Date.now() });
      dirty.delete(k);
    }
    await col.doc(META).set({ at: Number(get(STAMP)) || Date.now(), v: 1 });
    status('saved');
  } catch (e) {
    status('retry');
    clearTimeout(timer); timer = setTimeout(flush, RETRY);
  } finally { busy = false; }
  if (dirty.size) schedule(DEBOUNCE);
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
addEventListener('pagehide', () => flush());

// ---- the account save ----
let state = 'local', note = null;
function status(s) {
  state = s;
  const el = document.getElementById('saveStatus');
  if (!el) return;
  if (!note) note = el.textContent;
  const msg = {
    saved: 'Your progress, records, calibration and settings are saved to your Claude account and load automatically next time. Only Reset Progress erases progress; settings and calibration stay.',
    retry: 'Saved on this device. Your Claude account save will catch up when the connection returns.',
    offline: 'Saved on this device only: your Claude account save could not be reached.',
  }[s];
  if (msg) el.textContent = msg;
}
const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

async function readAccount() {
  const claude = window.claude;
  if (!claude?.use) return null;
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
  if (!db || !user) return null;
  const id = await user.id();
  if (!id) return null;
  col = db.collection('data/users/' + id);
  const snap = await col.get();
  if (snap.metadata?.fromCache) throw new Error('cached read'); // not proof of anything; try again later
  const keys = {}; let at = 0;
  for (const d of snap.docs) {
    const x = d.data();
    if (d.id === META) at = Number(x.at) || 0;
    else if (own(x?.k) && typeof x.v === 'string') keys[x.k] = x.v;
  }
  return { keys, at };
}

// Which side to keep. Times decide; a device with no time but real progress keeps whichever holds more of it.
function choose(remote) {
  const local = localKeys(), localAt = Number(get(STAMP)) || 0, has = Object.keys(remote.keys).length;
  if (!has) return 'local';
  if (localAt && remote.at) return remote.at > localAt ? 'remote' : 'local';
  if (!localAt && local[PREFIX + 'prog']) {
    const size = (o) => (o[PREFIX + 'prog'] || '').length + (o[PREFIX + 'finalBeat1'] || '').length + (o[PREFIX + 'ach'] || '').length;
    return size(remote.keys) >= size(local) ? 'remote' : 'local';
  }
  return localAt > remote.at ? 'local' : 'remote';
}
function same(remote) {
  const local = localKeys(), ks = new Set([...Object.keys(local), ...Object.keys(remote.keys)]);
  for (const k of ks) if (local[k] !== remote.keys[k]) return false;
  return true;
}
function apply(remote) {
  applying = true;
  try {
    for (const k of Object.keys(localKeys())) if (!(k in remote.keys)) quietRemove(k);
    for (const [k, v] of Object.entries(remote.keys)) quietSet(k, v);
    quietSet(STAMP, String(remote.at || Date.now()));
  } finally { applying = false; }
}
function pushAll(remote) {
  const local = localKeys();
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote.keys)])) if (local[k] !== remote.keys[k]) dirty.add(k);
  if (!get(STAMP)) quietSet(STAMP, String(Date.now()));
}

let started = false;
// Called before the game loads. Resolves once the account save is in place, or after BOOT_WAIT, whichever is first;
// a late answer that holds a newer save reloads the page while the title screen is up, or offers to.
export async function restore(onWait) {
  // Inside the Claude app the page sits in a frame and window.claude may arrive a moment after the page starts.
  if (!window.claude?.use && window.top !== window) for (let i = 0; i < 20 && !window.claude?.use; i++) await new Promise((r) => setTimeout(r, 100));
  if (started || !window.claude?.use) return 'standalone';
  started = true;
  let booted = false, settle;
  const done = new Promise((r) => (settle = r));
  const slow = setTimeout(() => onWait?.(), 700);
  const finish = (s) => { if (!booted) { booted = true; clearTimeout(slow); settle(s); } };
  setTimeout(() => finish('timeout'), BOOT_WAIT);
  (async function attempt(tries) {
    let remote;
    try { remote = await within(20000, readAccount()); }
    catch (e) { if (tries < 6) return setTimeout(() => attempt(tries + 1), RETRY); status('offline'); return finish('offline'); }
    if (!remote) { status('offline'); return finish('unavailable'); }
    known = true;
    const side = choose(remote);
    if (side === 'remote' && !same(remote)) {
      if (!booted) { apply(remote); dirty.clear(); status('saved'); return finish('restored'); }
      return lateSave(remote);
    }
    if (side === 'local') { pushAll(remote); quietSet(STAMP, String(Date.now())); }
    status('saved'); schedule(50); finish('synced');
  })(0);
  return done;
}

// The account answered after the game started and holds a newer save. On the title screen it is loaded at once.
// Otherwise the player chooses; until then this session's changes stay on this device, unstamped, so that they can't
// later count as newer than the account save.
function lateSave(remote) {
  if (document.getElementById('splash')?.classList.contains('on')) { apply(remote); dirty.clear(); location.reload(); return; }
  known = false; stale = true; quietSet(STAMP, '0');
  const bar = document.createElement('div');
  bar.setAttribute('role', 'alertdialog'); bar.setAttribute('aria-label', 'Saved progress found');
  bar.style.cssText = 'position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9999;display:flex;gap:10px;align-items:center;padding:10px 14px;background:#140a0dee;border:1px solid #ffc79c80;color:#f3e6d8;font:600 15px/1.3 Oswald,system-ui,sans-serif;letter-spacing:.02em;max-width:92vw';
  const msg = document.createElement('span'); msg.textContent = 'Your saved progress was found.';
  const load = document.createElement('button'); load.textContent = 'Load it';
  const later = document.createElement('button'); later.textContent = 'Not now'; later.className = 'minor';
  load.onclick = () => { apply(remote); location.reload(); };
  later.onclick = () => bar.remove();
  bar.append(msg, load, later); document.body.append(bar);
}
