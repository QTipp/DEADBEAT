// Playtesting: a feedback note and an invite link.
// Testers usually aren't signed in to Claude (or are outside the owner's organization), so the artifact can't store
// what they write. Instead the note is put together with the mission, the run's stats and the device, and copied, so
// the tester pastes it into a message to whoever sent them the game. Self-contained: it reads the results screen and
// localStorage, and switches overlays itself, so game.js is untouched.
const LINK = 'https://claude.ai/artifact/2UNkU6GCYyJ5r7M9EpU3cv';
const INVITE = `Play DEADBEAT, a heavy metal rhythm shooter. Best on a phone in landscape with the sound up: ${LINK}`;
const TAGS = ['Loved it', 'Too hard', 'Too easy', 'Confusing', 'Bug', 'Stutters'];
const $ = (id) => document.getElementById(id);
const ov = $('feedback');
const get = (k, d) => { try { const v = localStorage.getItem('deadbeat.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const put = (k, v) => { try { localStorage.setItem('deadbeat.' + k, JSON.stringify(v)); } catch (e) {} };

let back = 'menu', lastRun = null, fromResults = false;
const picked = new Set();

// remember the last results screen of this session, so feedback from the menu still carries the last run
const res = $('results');
new MutationObserver(() => { if (res.classList.contains('on')) lastRun = readResults(); }).observe(res, { attributes: true, attributeFilter: ['class'] });
function readResults() {
  const t = (id) => ($(id)?.textContent || '').trim();
  const cells = [...$('resGrid').children].map((d) => `${d.querySelector('span')?.textContent}: ${d.querySelector('b')?.textContent}`);
  return { head: [t('resTitle'), t('resRank') && t('resRank') !== '♪' ? 'grade ' + t('resRank') : ''].filter(Boolean).join(' · '), note: t('resNote'), cells };
}

function device() {
  const ua = navigator.userAgent;
  const os = /iPad|Macintosh.*Mobile|Macintosh(?=.*Safari)(?!.*Chrome)/.test(ua) && navigator.maxTouchPoints > 1 ? 'iPad' : /iPhone/.test(ua) ? 'iPhone'
    : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const br = /CriOS|Chrome/.test(ua) && !/Edg/.test(ua) ? 'Chrome' : /Edg/.test(ua) ? 'Edge' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'browser';
  const os2 = (ua.match(/OS (\d+)_(\d+)/) || ua.match(/Android (\d+)/) || [])[1];
  return `${os}${os2 ? ' ' + os2 : ''} · ${br} · ${innerWidth}×${innerHeight} @${+(devicePixelRatio || 1).toFixed(2)}x · HD-2D ${get('hd2d', true) ? 'on' : 'off'}`;
}
function build() {
  const v = (document.querySelector('script[src*="game.js"]')?.getAttribute('src') || '').split('v=')[1] || '?';
  const prog = get('prog', { cleared: {} }), cleared = Object.keys(prog?.cleared || {}).length;
  return `Build ${v} · ${cleared} mission${cleared === 1 ? '' : 's'} cleared · difficulty ${document.querySelector('#diffs .sel b')?.textContent || get('diff', 'rookie')}`;
}
function context() {
  const r = fromResults || lastRun ? lastRun : null, out = [];
  if (r) { out.push((fromResults ? 'Run: ' : 'Last run: ') + r.head + (r.note ? ' · ' + r.note : '')); if (r.cells.length) out.push(r.cells.join(' · ')); }
  out.push(build(), device());
  return out;
}
function report() {
  const note = $('fbNote').value.trim();
  return ['DEADBEAT feedback', picked.size ? 'Tags: ' + [...picked].join(', ') : '', note || '(no note)', '—', ...context()].filter(Boolean).join('\n');
}

// ---- UI
$('fbChips').innerHTML = TAGS.map((t) => `<button type="button" aria-pressed="false">${t}</button>`).join('');
$('fbChips').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const t = b.textContent, on = !picked.has(t);
  on ? picked.add(t) : picked.delete(t); b.setAttribute('aria-pressed', on);
});
$('fbLink').textContent = LINK.replace('https://', '');
$('fbNote').value = get('fbDraft', '');
$('fbNote').addEventListener('input', () => put('fbDraft', $('fbNote').value));

function swap(id) { for (const o of document.querySelectorAll('.ov')) o.classList.toggle('on', o.id === id); }
function open(from) {
  back = from; fromResults = from === 'results';
  if (fromResults) lastRun = readResults();
  $('fbCtx').textContent = `Sent with it: ${fromResults ? 'this run\'s' : lastRun ? 'your last run\'s' : 'your'} stats, your progress, the game version and your phone's model and screen size.`;
  $('fbMsg').textContent = ''; $('fbOut').hidden = true; $('fbLinkMsg').textContent = '';
  swap('feedback');
}
function close() { swap(back); }

async function copy(text, msgEl, okMsg, fallback) {
  try { await navigator.clipboard.writeText(text); msgEl.textContent = okMsg; return true; }
  catch (e) {
    if (fallback) { fallback.hidden = false; fallback.value = text; fallback.focus(); fallback.select(); }
    msgEl.textContent = 'Couldn\'t copy it automatically. Select the text below, copy it and send it.';
    return false;
  }
}
$('fbCopy').addEventListener('click', async () => {
  const text = report();
  if (await copy(text, $('fbMsg'), 'Copied! Paste it into a message to whoever sent you the game.', $('fbOut'))) {
    $('fbOut').hidden = true;
    for (const b of $('fbChips').children) b.setAttribute('aria-pressed', 'false');
    picked.clear(); $('fbNote').value = ''; put('fbDraft', '');
  }
  window.DEADBEAT_FB_LAST = text; // for the browser test
});
$('fbLinkBtn').addEventListener('click', () => copy(INVITE, $('fbLinkMsg'), 'Link copied. Send it to a friend.', $('fbOut')));
$('fbBack').addEventListener('click', close);
$('fbBtn').addEventListener('click', () => open('menu'));
$('resFbBtn').addEventListener('click', () => open('results'));
// typing a note must not fire the guns (F / J), trigger Rampage (Space) or pause (Esc / P)
for (const ev of ['keydown', 'keyup']) ov.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Escape') close(); });

window.DEADBEAT_FB = { report, open, LINK };
