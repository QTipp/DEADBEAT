// The Final Beat. This module has no DOM, audio or dependency on game state.
export const keys = ['rookie','headbanger','moshpit','brutal'];
export const levels = ['Easy','Medium','Hard','Expert'];
export const grades = ['D','C','B','A','S','SS','SSS'];
export const floors = [0,60,70,80,90,95,99];
export const titles = [
  ['Lost Soul','The Forsaken','Soul Hunter','Undying','Risen','Death Defier','Immortal'],
  ['Grave Walker','Bone Collector','Demon Hunter','Hellraiser','Soul Reaper',"Hell’s Executioner",'Conqueror of Hell'],
  ['Bloodletter','Skullcrusher','Flesh Reaper','Abyss Walker','Doom Herald','Lord of Carnage','The Apocalypse'],
  ['Hellbound','Death Dealer','Harbinger','Hellbreaker','Death Incarnate','Godslayer','The Eternal Beat']
];
export const lines = [
  ['You survived. Barely.','No one answered. You kept firing.','The hunter found a trail.','Your pulse refused to fade.','You walked out of the grave.','The grave will have to wait.','The last bell rang for someone else.'],
  ['You crossed the graves of kings.','You left the catacombs empty.','The hunt ends at your feet.','Hell remembers your name.','Every beat claimed another soul.','Your revolvers passed sentence.','You took the gates and kept the key.'],
  ['You drew first blood.','The choir fell silent.','Only echoes remain.','The abyss learned your footsteps.','The bells toll at your command.','The throne stands empty for you.','You became the end of all things.'],
  ['The gates closed behind you.','Your hands dealt the final blow.','Hell heard you coming.','You broke what eternity could not.','They prayed for death. You answered.','Even gods bleed to the rhythm.','Even death bows to your rhythm.']
];
export const storageKey = 'finalBeat1';
export const gradeFor = n => floors.reduce((r,f,i) => n >= f ? i : r,0);
const unit = x => Math.max(0, Math.min(1, Number(x)||0));
const sum = a => a.reduce((s,x)=>s+x,0);
export function measure(g) {
  const p=g.perf, c=p.counts, n=p.totalNotes;
  const hits=c.perfect+c.great+c.good;
  // A missed hold can void its tail. A dropped tail also cannot be a perfect clear.
  const parts=[60*unit(p.accuracy()),20*unit(hits/n),10*unit(p.maxCombo/n),10*unit(p.health/100)];
  const score100=+sum(parts).toFixed(8);
  return {parts,score100,points:p.score,combo:p.maxCombo,perfect:c.perfect,kills:g.kills,ramp:p.rampages,
    flawless:n>0 && hits===n && c.miss===0 && p.dodges===p.dodgeTotal && score100>=99 && !p.failed};
}
export function eligible(g) {
  return g?.kind==='campaign' && !g.demo && !g.assist && !g.training && !g.daily && !g.tut && !g.free && keys.includes(g.diff);
}
export function fresh() {
  return {version:1, runs:{}, high:[-1,-1,-1,-1], secret:false, chain:0, seconds:0, deaths:0};
}
export class Ledger {
  constructor(songs,prog,store) {
    this.ids=songs.map(s=>s.id);
    this.prog=prog;
    this.store=store;
    const saved=store.get(storageKey,null);
    this.data=saved?.version===1 && saved.runs && saved.high?.length===4 ? saved : fresh();
    this.active=null;
    this.saved=true;
  }
  save() {
    this.store.set(storageKey,this.data);
    this.saved=JSON.stringify(this.store.get(storageKey,null))===JSON.stringify(this.data);
  }
  // Consume the next Expert step at launch, including across reloads. A restart or
  // an abandoned chart cannot be used to stitch a flawless campaign together.
  start(g) {
    this.active=null;
    if(!eligible(g))return;
    const d=this.data,i=this.ids.indexOf(g.song.id);
    if(g.diff==='brutal' && i===d.chain)this.active=g;
    if(d.chain){d.chain=0;this.save();}
  }
  has(id,k) {
    return !!this.data.runs[id]?.[k] || /^[SABCD]$/.test(this.prog.best?.[id]?.[k]?.grade||'');
  }
  report(tier) {
    const slots=this.ids.map((id,i)=>{
      const available=keys.filter((k,j)=>j>=tier && this.has(id,k));
      const list=available.map(k=>({k,item:this.data.runs[id]?.[k]})).filter(a=>a.item);
      list.sort((a,b)=> b.item.score100-a.item.score100 || b.item.points-a.item.points || keys.indexOf(b.k)-keys.indexOf(a.k));
      return {i,id,k:list[0]?.k||available.at(-1),item:list[0]?.item};
    });
    const runs=slots.map(s=>s.item).filter(Boolean);
    const complete=slots.every(s=>s.k), ready=runs.length===this.ids.length;
    const parts=ready?[0,1,2,3].map(j=>sum(runs.map(r=>r.parts[j]))/runs.length):[];
    const value=ready?+sum(parts).toFixed(8):null;
    const total=field=>sum(runs.map(r=>r[field]));
    return {tier,slots,complete,ready,parts,value,grade:ready?gradeFor(value):-1,
      count:slots.filter(s=>s.k).length, measured:runs.length, score:total('points'),
      best:Math.max(0,...runs.map(r=>r.combo)),perfect:total('perfect'),kills:total('kills'),ramp:total('ramp'),
      deaths:this.data.deaths,seconds:this.data.seconds};
  }
  highest(rankedOnly=false) {
    for(let i=3;i>=0;i--){const r=this.report(i);if(rankedOnly?r.ready:r.complete)return r;}
    return null;
  }
  finish(g,cleared) {
    if(!eligible(g))return null;
    const i=this.ids.indexOf(g.song.id);
    if(i<0)return null;
    const d=this.data, level=keys.indexOf(g.diff);
    d.seconds+=Math.max(0,Math.min(g.st||0,g.song.dur||g.lastT||Infinity));
    const chain=this.active===g;
    this.active=null;
    if(!cleared){if(g.perf.failed)d.deaths++;this.save();return null;}
    const item=measure(g);
    const byLevel=d.runs[g.song.id] ||= {};
    const prior=byLevel[g.diff];
    if(!prior || item.score100>prior.score100 || (item.score100===prior.score100 && item.points>prior.points))byLevel[g.diff]=item;
    const oldSecret=d.secret;
    if(chain && item.flawless && !d.secret){
      d.chain=i+1;
      if(d.chain===20){d.secret=true;d.chain=0;}
    }
    let earned=null;
    // Do not hand out lower difficulty collections merely for playing a harder campaign.
    for(let t=0;t<=level;t++){
      if(!this.ids.some(id=>this.has(id,keys[t])))continue;
      const r=this.report(t);
      if(r.ready && r.grade>d.high[t]){d.high[t]=r.grade;earned=r;}
    }
    this.save();
    return {earned,secret:d.secret&&!oldSecret,final:i===19 && this.ids.length===20,
      report:this.report(level).complete?this.report(level):this.highest()};
  }
}
