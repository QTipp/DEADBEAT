// Offline play for the installed web app (Add to Home Screen). A service worker (sw.js) keeps every file the game
// loads, so anything played once works offline, and Settings > Progress can fetch the rest in one go. Inside the
// Claude app (window.claude) or without service workers this does nothing: the page there can't install workers.

const able = !window.claude && 'serviceWorker' in navigator && window.isSecureContext;
const MB = (b) => (b / 1e6).toFixed(b < 1e7 ? 1 : 0) + ' MB';

function musicExt() { // the container the game's loader tries first (src/audio.js musicOrder)
  const only = document.documentElement.dataset.music;
  if (only) return only.split(',')[0];
  try { const a = document.createElement('audio'); if (!a.canPlayType('audio/mp4; codecs="opus"') && a.canPlayType('audio/webm; codecs="opus"')) return 'webm'; } catch (e) {}
  return 'm4a';
}
async function ask(msg, wait = 8000) {
  const reg = await navigator.serviceWorker.ready, sw = navigator.serviceWorker.controller || reg.active;
  return new Promise((res, rej) => {
    const ch = new MessageChannel(), t = setTimeout(() => rej(new Error('no answer')), wait);
    ch.port1.onmessage = (e) => { clearTimeout(t); res(e.data); };
    sw.postMessage(msg, [ch.port2]);
  });
}

function panel() {
  const host = document.getElementById('saves');
  if (!host || document.getElementById('offlineBox')) return null;
  const box = document.createElement('div'); box.id = 'offlineBox';
  box.innerHTML = '<p class="small" id="offlineStatus">Checking offline files…</p><div><button id="offlineBtn" hidden>Download for offline play</button></div>';
  host.append(box);
  return box;
}

async function refresh() {
  const st = document.getElementById('offlineStatus'), btn = document.getElementById('offlineBtn');
  if (!st) return;
  try {
    const p = await ask({ type: 'plan', ext: musicExt() });
    if (!p.missing.length) { st.textContent = `Ready to play offline: all ${MB(p.total)} of the game is on this device.`; btn.hidden = true; }
    else {
      st.textContent = `Missions you have played work offline. To play everything without a connection, download the rest (${MB(p.missingBytes)}). Best on Wi-Fi.`;
      btn.hidden = false; btn.disabled = false; btn.textContent = 'Download for offline play';
    }
  } catch (e) { st.textContent = 'Offline play is getting ready. Open Settings again in a moment.'; btn.hidden = true; }
}

async function download() {
  const st = document.getElementById('offlineStatus'), btn = document.getElementById('offlineBtn');
  btn.disabled = true;
  try { await navigator.storage?.persist?.(); } catch (e) {}
  let p;
  try { p = await ask({ type: 'plan', ext: musicExt() }); } catch (e) { st.textContent = 'Offline play is not ready yet. Try again in a moment.'; btn.disabled = false; return; }
  let got = 0, failed = 0;
  for (const f of p.missing) {
    btn.textContent = `Downloading… ${MB(got)} of ${MB(p.missingBytes)}`;
    try { if (!(await ask({ type: 'get', path: f.path }, 180000)).ok) failed++; } catch (e) { failed++; } // the worker fetches and stores it
    got += f.size;
  }
  if (failed) { st.textContent = `${failed} file${failed > 1 ? 's' : ''} could not be downloaded. Check the connection and try again.`; btn.disabled = false; btn.textContent = 'Try again'; }
  else refresh();
}

if (able) {
  addEventListener('load', async () => {
    try { await navigator.serviceWorker.register('sw.js', { scope: './' }); } catch (e) { return; }
    try { navigator.storage?.persist?.(); } catch (e) {}
    if (!panel()) return;
    document.getElementById('offlineBtn').addEventListener('click', download);
    const saves = document.getElementById('saves'); // check whenever the Progress tab is shown
    new MutationObserver(() => { if (!saves.hidden) refresh(); }).observe(saves, { attributes: true, attributeFilter: ['hidden'] });
    if (!saves.hidden) refresh();
  });
}
