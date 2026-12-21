// Keeps every menu on one screen, with no scrolling.
// Each overlay's content goes in a .ovIn wrapper. On show, resize and content change:
//   1. long lists (achievements) are split into pages that fit, How to play into tabs;
//   2. if the content is still taller or wider than the safe area, the wrapper is zoomed down to fit.
// Runs only on those events, never per frame.
const SKIP = new Set(['vcal', 'calib']);            // full-screen calibration views lay themselves out
const MIN_ZOOM = 0.62;                               // below this text gets too small: fall back to scrolling
const ovs = [...document.querySelectorAll('.ov')].filter((o) => !SKIP.has(o.id));
for (const o of ovs) {
  const w = document.createElement('div'); w.className = 'ovIn';
  while (o.firstChild) w.appendChild(o.firstChild);
  o.appendChild(w);
}
const px = (v) => parseFloat(v) || 0;
function room(o) {
  const cs = getComputedStyle(o);
  return { w: o.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight), h: o.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom) };
}

// ---- How to play: one tab per section
const tabsets = [];
for (const panel of document.querySelectorAll('.howto')) {
  const secs = [...panel.querySelectorAll('section[data-tab]')]; if (!secs.length) continue;
  const bar = document.createElement('div'); bar.className = 'tabs'; bar.setAttribute('role', 'tablist');
  const pick = (i) => {
    panel.scrollTop = 0;
    secs.forEach((s, j) => { s.hidden = j !== i; });
    [...bar.children].forEach((b, j) => { b.setAttribute('aria-selected', j === i); b.tabIndex = j === i ? 0 : -1; });
  };
  secs.forEach((s, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = s.dataset.tab; b.setAttribute('role', 'tab');
    b.addEventListener('click', () => { pick(i); fit(); });
    s.setAttribute('role', 'tabpanel'); bar.appendChild(b);
  });
  bar.addEventListener('keydown', (e) => {
    const i = [...bar.children].indexOf(document.activeElement); if (i < 0) return;
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
    e.preventDefault(); e.stopPropagation(); const n = (i + d + secs.length) % secs.length; pick(n); bar.children[n].focus(); fit();
  });
  panel.before(bar); pick(0);
  tabsets.push({ ov: panel.closest('.ov'), reset: () => pick(0) });
}

// ---- Paged grids: as many rows as fit, with ‹ 1 / 3 › controls (placed in the overlay's button row when given)
const pagers = [];
function makePager(grid, host) {
  const prev = document.createElement('button'), next = document.createElement('button'), lab = document.createElement('span');
  prev.type = next.type = 'button'; prev.className = next.className = 'minor pgBtn';
  prev.textContent = '‹'; next.textContent = '›'; prev.setAttribute('aria-label', 'Previous page'); next.setAttribute('aria-label', 'Next page');
  lab.className = 'pgLab'; lab.setAttribute('aria-live', 'polite');
  let nav = host; if (!nav) { nav = document.createElement('div'); nav.className = 'row pager'; grid.after(nav); }
  nav.prepend(prev, lab, next);
  const P = { grid, ov: grid.closest('.ov'), parts: [prev, lab, next], page: 0, per: 0, n: 0 };
  P.show = () => {
    const items = [...grid.children], pages = P.per ? Math.ceil(items.length / P.per) : 1;
    P.page = Math.max(0, Math.min(P.page, pages - 1));
    items.forEach((it, i) => { it.hidden = P.per && (i < P.page * P.per || i >= (P.page + 1) * P.per); });
    for (const e of P.parts) e.hidden = pages <= 1;
    lab.textContent = `${P.page + 1} / ${pages}`; prev.disabled = P.page === 0; next.disabled = P.page >= pages - 1;
  };
  P.layout = (inner, r) => {
    const items = [...grid.children];
    if (items.length !== P.n) { P.n = items.length; P.page = 0; }
    P.per = 0; for (const it of items) it.hidden = false; for (const e of P.parts) e.hidden = false;
    if (items.length < 2) return P.show();
    const gh = grid.getBoundingClientRect().height, other = inner.getBoundingClientRect().height - gh;
    const tops = items.map((it) => it.getBoundingClientRect().top), cols = Math.max(1, tops.filter((t) => Math.abs(t - tops[0]) < 2).length);
    const gap = px(getComputedStyle(grid).rowGap), rowH = items[0].getBoundingClientRect().height + gap;
    const rows = Math.max(1, Math.floor((r.h - other + gap - 2) / rowH));
    if (rows * cols < items.length) P.per = rows * cols;
    const f = grid.dataset.focus; // e.g. the newest unlocked mission: open on its page when it changes
    if (f != null && f !== P.focus) { P.focus = f; if (P.per) P.page = Math.floor(+f / P.per); }
    P.show();
  };
  prev.addEventListener('click', () => { P.page--; P.show(); fit(); });
  next.addEventListener('click', () => { P.page++; P.show(); fit(); });
  pagers.push(P);
}
const achList = document.getElementById('achList');
if (achList) makePager(achList, document.getElementById('achBack')?.parentElement);
const misList = document.getElementById('misList'); // twenty missions: page them rather than shrink the text
if (misList) makePager(misList, document.getElementById('misBack')?.parentElement);

// Measure after pagination and zoom. The panel and the full-screen painting
// share one fade endpoint, expressed in each element's own coordinates.
function alignMissionFade(host, panel) {
  const h = host.getBoundingClientRect(), p = panel.getBoundingClientRect();
  if (!h.width || !p.width) return;
  const button = document.getElementById('practicePick').getBoundingClientRect();
  // Free Play hides the Practice toggle. Keep the same approximate balance.
  const end = button.width ? button.left + button.width / 2 : p.left + p.width * 0.6;
  host.style.setProperty('--mission-start', (p.left - h.left) / h.width * 100 + '%');
  host.style.setProperty('--mission-end', (end - h.left) / h.width * 100 + '%');
  host.style.setProperty('--mission-panel-end', (end - p.left) / p.width * 100 + '%');
}

// Fonts and responsive buttons can settle after the first fit.
const missionPanel = misList?.closest('.ovIn');
if (missionPanel && typeof ResizeObserver !== 'undefined') {
  const host = missionPanel.parentElement;
  const toggle = document.getElementById('practicePick');
  const fadeLayout = new ResizeObserver(() => {
    if (host.classList.contains('on')) alignMissionFade(host, missionPanel);
  });
  for (const node of [host, missionPanel, toggle.parentElement, toggle]) fadeLayout.observe(node);
}

// ---- Fit the visible overlay
let busy = false, queued = false;
function fit() {
  queued = false; busy = true;
  for (const o of ovs) {
    if (!o.classList.contains('on')) continue;
    const inner = o.firstElementChild; if (!inner) continue;
    inner.style.zoom = ''; o.classList.remove('fitScroll');
    const r = room(o);
    for (const P of pagers) if (P.ov === o) P.layout(inner, r);
    const b = inner.getBoundingClientRect();
    let z = Math.min(1, r.h / Math.max(1, b.height), r.w / Math.max(1, b.width));
    if (z < 0.995) {
      z = Math.max(MIN_ZOOM, Math.floor(z * 1000) / 1000); inner.style.zoom = z;
      const b2 = inner.getBoundingClientRect();                         // zoom may rewrap text: settle once more
      if (b2.height > r.h + 1 && z > MIN_ZOOM) { z = Math.max(MIN_ZOOM, Math.floor(z * r.h / b2.height * 1000) / 1000); inner.style.zoom = z; }
      if (inner.getBoundingClientRect().height > r.h + 1) o.classList.add('fitScroll');
    }
    if (o.id === 'missions') alignMissionFade(o, inner);
    o.dataset.zoom = z.toFixed(3);
  }
  mo.takeRecords(); busy = false;
}
const later = () => { if (!queued) { queued = true; requestAnimationFrame(fit); } };
const mo = new MutationObserver((recs) => {
  if (busy) return;
  for (const r of recs) if (r.type === 'attributes' && r.target.classList.contains('on') && r.oldValue && !/\bon\b/.test(r.oldValue)) {
    for (const t of tabsets) if (t.ov === r.target) t.reset();
  }
  later();
});
for (const o of ovs) {
  mo.observe(o, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  mo.observe(o.firstElementChild, { childList: true, subtree: true, characterData: true });
}
for (const id of ['retryBtn', 'rankedBtn', 'practiceBtn', 'noFailBtn']) { const e = document.getElementById(id); if (e) mo.observe(e, { attributes: true, attributeFilter: ['hidden'] }); }
addEventListener('resize', later); addEventListener('orientationchange', () => setTimeout(fit, 250));
window.visualViewport?.addEventListener('resize', later);
document.fonts?.ready.then(later); later();
window.DEADBEAT_FIT = fit;
