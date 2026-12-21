// Only ranked campaign wins write grades. Older saves already contain these
// by difficulty. Keep the global cleared flags for lifetime achievements only.
export function campaignAccess(songs, prog, order) {
  const ids = songs.map(s => s.id);
  const cleared = (id,d) => /^[SABCD]$/.test(prog.best?.[id]?.[d]?.grade);
  const completed = d => ids.filter(id => cleared(id,d)).length;
  const available = d => order.includes(d) && (d !== 'brutal' || completed('moshpit') === ids.length);
  function count(d) {
    if (!available(d)) return 0;
    const first = ids.findIndex(id => !cleared(id,d));
    return first < 0 ? ids.length : first + 1;
  }
  return {cleared, completed, available, count,
    open: d => ids.slice(0,count(d)),
    unlocked: (id,d) => ids.includes(id) && ids.indexOf(id) < count(d)};
}

// Keep preferences, calibration, first-run setup choice and unsent feedback.
export const progressKeys=['prog','best','diff','song','ach','daily','loot','crusade','tutorialDone','trouble','finalBeat1'];
export function eraseProgress(storage) {
  const keys=progressKeys.map(k=>'deadbeat.'+k);
  const backup=keys.map(k=>storage.getItem(k));
  try {
    for(const k of keys)storage.removeItem(k);
    if(keys.some(k=>storage.getItem(k)!==null))throw Error('Save is read-only');
  } catch(err) {
    keys.forEach((k,i)=>{if(backup[i]!=null)storage.setItem(k,backup[i]);});
    throw err;
  }
}
