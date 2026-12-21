// Starts the game. Inside the Claude app it first puts the player's account save back into storage (src/save-sync.js);
// in the installed web app it also sets up offline play (src/offline.js). Then it loads the game as before.
import { restore } from './save-sync.js?v=1';
import './offline.js?v=2';

const btn = document.getElementById('enterBtn'), msg = document.getElementById('splashMsg');
let was = null;
await restore(() => {
  if (btn) btn.disabled = true;
  if (msg) { was = msg.textContent; msg.textContent = 'Loading your save…'; }
});
if (btn) btn.disabled = false;
if (msg && was !== null && msg.textContent === 'Loading your save…') msg.textContent = was;

await import('./game.js?v=133-rage-tiers');
await import('./feedback.js?v=1');
