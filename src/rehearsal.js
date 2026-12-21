import {barTime} from './song.js?v=61';

export function rehearsalNotes(notes,range){
  if(!range?.partial)return notes;
  const tails=new Set();
  return notes.filter(n=>{
    if(n.kind==='tail')return tails.has(n.id);
    if(n.bar<range.from||n.bar>=range.to)return false;
    if(n.kind==='hold')tails.add(n.tail);
    return true;
  });
}

export function sections(song,notes){
  const all=[{key:'full',id:'full',name:'Full track',startAt:0}];
  let from=0;const seen={};
  for(const {key,name,bars} of song.sections){
    // The outro is the last volley of the boss encounter, including the killing shot.
    if(key==='outro')break;
    const to=from+bars+(key==='finale'?(song.sections.find(s=>s.key==='outro')?.bars||0):0);
    seen[key]=(seen[key]||0)+1;
    const r={key,id:seen[key]>1?key+seen[key]:key,name:key==='finale'?'Boss':name,from,to,partial:true,
      startAt:Math.max(0,barTime(from-1,song)),end:barTime(to,song)};
    if(rehearsalNotes(notes,r).length)all.push(r);
    from=to;
  }
  return all;
}

export function nextSpeed(speed,accuracy,auto){
  return auto&&accuracy>=.90?Math.min(1,(Math.round(speed*100)+5)/100):speed;
}

// Keep the last five attempts at each passage for this mission and difficulty.
export function logPractice(history,g){
  if(!g||g.demo||g.kind!=='campaign'||g.logged)return;
  g.logged=true;
  const record=history[g.song.id+'_'+g.diff]??={};
  for(const r of sections(g.song,g.perf.notes).slice(1)){
    const notes=rehearsalNotes(g.perf.notes,r).filter(n=>n.judged);
    if(!notes.length)continue;
    const missed=notes.filter(n=>n.result==='miss').length;
    record[r.id]=[...(record[r.id]||[]),missed].slice(-5);
  }
  return history;
}
