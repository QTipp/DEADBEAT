// Overlay on the original instrumental score. Use the same 16th-note grid,
// and keep every hold, two-gun chord, Rage phrase and boss attack intact.
import {buildChart, SONG, SONGS, stepTime, stepAt, sectionStart, phrasesFor} from './song.js?v=61';

const slots = {
  rookie:     [6, 13, 23, 46],
  headbanger: [6, 12, 19, 25, 36, 46],
  moshpit:    [5, 11, 18, 23, 30, 35, 40, 46],
  brutal:     [5, 8, 12, 17, 21, 25, 30, 35, 40, 46],
};
// sd: a step's time as a function of the step index (a track's beat map), or a fixed step length.
export function dodgeNote(id, tick, sd, dir) {
  return {id, kind:'dodge', side:'D', dir, bar:tick>>4, step:tick%16, t:typeof sd==='function'?sd(tick):tick*sd,
    both:false, phrase:-1, judged:false, result:null};
}
export function playableChart(diff,song=SONG) {
  const notes=buildChart(diff,song), sd=(i)=>stepTime(i,song), mission=SONGS.indexOf(song);
  const boss=sectionStart('finale',song)*16, end=sectionStart('outro',song)*16;
  const phrases=phrasesFor(song), occupied=new Map(), blocked=new Set();
  for(const n of notes) {
    const i=n.bar*16+n.step;
    occupied.set(i,n);
    if(n.kind==='hold') for(let j=i;j<=Math.round(stepAt(n.end,song));j++)blocked.add(j);
    if(n.atk) for(let j=i;j<=i+(n.both?0:6);j++)blocked.add(j);
    if(n.both||n.kind!=='tap'||n.phrase>=0)blocked.add(i);
  }
  const candidates=[];
  for(let i=4*16;i<=end-8;i+=4) {
    if(phrases.some(([a,b])=>i>=a*16 && i<(b+1)*16))continue;
    const replace=[];
    let ok=true;
    // Leave one quarter-note each side. Prefer natural rests or replacing
    // a single strike. Only trim neighbouring single taps in dense runs.
    for(let j=i-3;j<=i+3;j++){
      if(blocked.has(j)){ok=false;break;}
      if(occupied.has(j))replace.push(occupied.get(j).id);
    }
    if(ok)candidates.push({i,replace});
  }
  const removed=new Set(), added=[];
  // Pick the boss beat first so a late bridge dodge can't crowd it out.
  // the slots were laid out for a 41-bar run-up to the boss: spread them over this track's run-up
  const span=boss/16/41;
  for(const bar of [...slots[diff]].reverse()){
    const target=bar===46?boss+Math.round(80*span):Math.round(bar*span)*16;
    let best,cost=Infinity;
    for(const it of candidates){
      if((it.i>=boss)!==(bar===46)||added.some(n=>Math.abs(n.bar*16+n.step-it.i)<32))continue;
      const value=Math.abs(it.i-target)+it.replace.length*14+(it.i%8?3:0);
      if(value<cost){best=it;cost=value}
    }
    if(!best)continue;
    for(const id of best.replace)removed.add(id);
    added.push(dodgeNote(notes.length+added.length,best.i,sd,'L'));
  }
  // a short or phrase-heavy track can leave a slot without a candidate: fill it from what is left before the boss,
  // as far as possible from the other dodges (at least a bar and a half away)
  while(added.length<slots[diff].length){
    let best=null,score=-Infinity;
    for(const it of candidates){
      if(it.i>=boss||it.replace.some(id=>removed.has(id)))continue;
      const gap=Math.min(...added.map(n=>Math.abs(n.bar*16+n.step-it.i)));
      if(gap<24)continue;
      const value=gap-it.replace.length*14;
      if(value>score){best=it;score=value}
    }
    if(!best)break;
    for(const id of best.replace)removed.add(id);
    added.push(dodgeNote(notes.length+added.length,best.i,sd,'L'));
  }
  added.sort((a,b)=>a.t-b.t).forEach((n,j)=>{
    const flip=(mission+j+(j>>1)*((mission>>1)&1))&1;
    n.dir=flip?'R':'L';
  });
  return notes.filter(n=>!removed.has(n.id)).concat(added).sort((a,b)=>a.t-b.t||a.id-b.id);
}
