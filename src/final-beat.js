// Post-campaign UI. Artwork is local. Only the illustration areas of the
// concept sheets are displayed. Buttons, results and unlocks are live DOM.
import {sceneLights} from './final-light.js?v=1';
import {Ledger, fresh, grades, floors, levels, keys, titles, lines, eligible} from './final-record.js?v=2';
const $=id=>document.getElementById(id);
const number=n=>Math.round(n).toLocaleString('en-GB');
const duration=n=>[Math.floor(n/3600),Math.floor(n/60)%60,Math.floor(n)%60].map(x=>(''+x).padStart(2,'0')).join(':');
const tag=(label,action,css='')=>'<button type="button" class="'+css+'" data-do="'+action+'">'+label+'</button>';
const image=name=>'art/final-beat/'+name+'.png';
function art(name,x,y,w,h,cls=''){
  return `<span class="fbArt ${cls}" aria-hidden="true" style="aspect-ratio:${w}/${h}"><img src="${image(name)}" alt="" draggable="false" style="width:${167200/w}%;left:${-100*x/w}%;top:${-100*y/h}%"></span>`;
}
// The ending's artwork is large (about 2 MB a sheet), so it is fetched and decoded ahead of time, from the launch of a
// ranked Mission 20 run (off the main thread; nothing is drawn during combat), and the Mission 20 results open with it.
const warmed=[];
function warm(){
  if(warmed.length)return;
  for(const src of [...['gate','throne','crown','hall','heart','king'].map(image),'art/cathedral.webp','art/final-beat/ending-clean.webp?v=1']){
    const im=new Image();im.decoding='async';im.src=src;im.decode?.().catch(()=>{});warmed.push(im);
  }
}
const portrait=name=>art(name,0,0,{gate:716,throne:786,king:825}[name],941,'fbPortrait');
const crests=[[59,185,345,350],[445,185,362,350],[818,185,351,350],[1210,178,414,357]];
function crest(i,rank=0) {
  return art('hall',...crests[i],'fbCrest power'+rank);
}
const rule='<div class="fbRule" aria-hidden="true"><svg viewBox="0 0 96 32"><path d="M0 16H23L29 12L37 22L45 2L54 30L62 11L68 16H96"/></svg></div>';
// Mission numbers as ranges: 1–20, or 1–5, 8, 10–12.
const span=list=>list.reduce((out,n)=>{const last=out.at(-1);if(last&&n===last[1]+1)last[1]=n;else out.push([n,n]);return out;},[]).map(([a,b])=>a===b?''+a:b===a+1?a+', '+b:a+'–'+b).join(', ');
const row=(a,b)=>'<div class="fbLine"><span>'+a+'</span><b>'+b+'</b></div>';
const named=(t,r)=>titles[t][r];
const label=(t,r)=>levels[t]+' &nbsp; ◆ &nbsp; '+grades[r];
// The film follows the ending theme (The End Is Near, src/audio.js): it enters at THEME_AT ms, from a bar line 6.42 s
// into the song, so the heartbeats, the flatline (a downbeat) and the returning beat (the chorus's first hit) land on its
// beats (times from its beat map).
const THEME_AT=1336,ENDING_START=6.4193,FLAT=8458,STRIKE=13200,SWEEP=9600,BEAT=583.17,PULSES=[850,2525,4306,6678];
// The ECG trace as the game draws it (src/endings.js): a red monitor sweep with a blip per heartbeat, then the flatline;
// after the returning beat a gold sweep with a blip on every beat of the music, as on the victory screen.
function trace(cv,ft,quiet){
  const box=cv.parentNode.getBoundingClientRect(),r=Math.min(1.5,1460/Math.max(box.width,box.height,1));
  const W=Math.round(box.width*r),H=Math.round(box.height*r);
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;}
  const g=cv.getContext('2d');g.clearRect(0,0,W,H);
  const win=ft>=STRIKE,period=3*BEAT,xs=win?[1/6,1/2,5/6]:PULSES.map(t=>t/SWEEP);
  const reach=quiet?1:win?((ft-STRIKE)/period+1/6)%1:Math.min(1,ft/SWEEP);
  const y=H*.56,dy=Math.min(H*.034,W*.032);
  g.beginPath();g.moveTo(0,y);
  for(const x of xs){
    if(reach<x)break;
    g.lineTo(x*W-dy*1.4,y);g.lineTo(x*W-dy*.65,y+dy*.46);
    g.lineTo(x*W,y-dy);g.lineTo(x*W+dy*.5,y+dy*.65);g.lineTo(x*W+dy*1.25,y);
  }
  g.lineTo(reach*W,y);g.lineJoin='round';
  if(!win&&ft>=FLAT){
    g.beginPath();g.moveTo(0,y);g.lineTo(W,y);
  }
  g.lineWidth=H*.009;g.strokeStyle=win?'#ef982339':'#f800144d';g.stroke();
  g.lineWidth=Math.max(1.5,H*.0027);g.strokeStyle=win?'#ffbd53':'#ff3542';g.stroke();
  if(!quiet&&(win||ft<FLAT)){
    const x=reach*W,r=H*.042,flare=g.createRadialGradient(x,y,0,x,y,r);
    flare.addColorStop(0,'#fffde4');flare.addColorStop(.16,win?'#ffd173':'#ff7774');flare.addColorStop(1,win?'#ff791000':'#ff090000');
    g.fillStyle=flare;g.fillRect(x-r,y-r,2*r,2*r);
  }
}
const intro=['You fought through Hell.','You silenced its kings.','You killed everything that stood between you and death.','But death was never your enemy.'];
export function createFinalBeat({songs,prog,store,audio,options,music,menu,missions}){
  const book=new Ledger(songs,prog,store),light=sceneLights();
  let filmTime=0,pausedFilm=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function draw(now,menuBeat){
    const node=screen?root.firstElementChild:$('menu');
    if(!node||document.hidden)return;
    const quiet=low(),kind=screen==='final'?'gate':screen==='summary'?'throne':screen==='award'&&root.dataset.secret==='yes'?'secret':screen||'king';
    if(!light.active(node)||light.resting()!==quiet){
      if(screen)root.classList.toggle('quiet',quiet);
      light.mount(node,kind,quiet,now);
    }
    if(quiet)return;
    const e=audio.eng;
    let beat=menuBeat ?? e?.menuBeat?.() ?? now*.0017;
    if(theme&&e?.endSrc){
      let pos=e.ctx.currentTime-e.endOrigin;
      const [a,b]=audio.B.endingLoop;
      beat=pos<a?(pos-ENDING_START-(STRIKE-THEME_AT)*.001)*1000/BEAT:(pos-a)*16/(b-a);
    }
    light.paint(now,beat,filmTime/1000);
  }
  const root=document.createElement('section');
  root.id='finalBeat';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
  $('game').append(root);
  const go=document.createElement('button');
  go.className='big';go.id='theFinalBeat';go.hidden=true;go.textContent='The Final Beat';
  $('retryBtn').before(go);
  const banner=document.createElement('div');
  banner.id='fbBanner';$('menu').querySelector('.seal').before(banner);
  const hallButton=document.createElement('button');
  hallButton.id='fbHall';hallButton.textContent='◆   Hall of the Damned   ◆';
  $('menu').querySelector('.options').before(hallButton);
  let theme=false,screen='',pending=null,tier=0,rank=0,returnTo=null,sequence=[],hold=0,holdTimer=0,timer=0,frame=0,priorButtons=[];
  const low=()=>options.reduce||reduced.matches;
  const bestRank=t=>Math.max(0,book.data.high[t]);
  function refresh(){
    const done=book.highest();
    const active=Boolean(done),host=$('menu');
    host.classList.toggle('fbWon',active);
    banner.hidden=hallButton.hidden=!active;
    if(!active){host.querySelector('.fbPortrait')?.remove();if(light.active(host))light.mount(null,'',true,0);}
    if(!active){banner.innerHTML='';return;}
    if(!host.querySelector('.fbPortrait'))host.insertAdjacentHTML('beforeend',portrait('king'));
    const d=book.data, top=d.high.findLastIndex(n=>n>=0),r=d.high[top];
    const headline=d.secret?'The Deadbeat':top<0?'Campaign complete':named(top,r);
    const detail=top<0?levels[done.tier]+' · 20 / 20':label(top,r);
    banner.innerHTML=(d.secret?art('heart',185,52,1300,483,'fbCrest'):crest(top<0?done.tier:top,r))+
      '<div>'+headline+'<small>'+detail+'</small></div>';
  }
  function hallEntry(){
    warm();
    themeLoad().catch(()=>{});
    tier=book.highest()?.tier||0;rank=bestRank(tier);hall();
  }
  hallButton.onclick=hallEntry;
  refresh();
  function stopHold(){clearTimeout(holdTimer);hold=0;root.classList.remove('holding');}
  function cleanup(){
    clearTimeout(timer);cancelAnimationFrame(frame);stopHold();
    if(screen==='film'&&!theme)music(true);
    pausedFilm=false;
  }
  // The ending theme plays from the film until the player leaves the ending (or the Hall) for the menu or a mission.
  function themeStop(){if(!theme)return;theme=false;audio.eng?.endingStop();music(true);}
  const themeLoad=()=>audio.eng?.ctx&&audio.B?audio.eng.endingLoad(audio.B):Promise.reject(new Error('audio not ready'));
  function show(name,html,focus='primary',secret=false){
    cleanup();
    if(!screen){
      returnTo=document.querySelector('.ov.on');
      if(returnTo)returnTo.inert=true;
    }
    const previous=screen;screen=name;
    root.dataset.secret=secret?'yes':'no';
    root.dataset.enter=previous===screen?'no':'yes';
    root.className=low()?'quiet':'';
    root.dataset.screen=name;root.setAttribute('aria-label',name==='film'?'The Final Beat':name);
    const nave=['award','record','hall'].includes(name)?'<div class="fbNave" aria-hidden="true"></div>':'';
    root.innerHTML='<div class="fbWrap">'+nave+html+'</div>'+(!book.saved?'<span class="fbWarning">Storage unavailable · Changes are temporary</span>':'');
    root.hidden=false;
    for(const choice of root.querySelectorAll('.fbCrests button,.fbRanks button')){
      choice.setAttribute('aria-pressed',choice.classList.contains('chosen'));
    }
    draw(performance.now());
    const target=root.querySelector('[data-do="'+focus+'"]')||root.querySelector('.primary')||root.querySelector('button');
    target?.focus({preventScroll:true});
  }
  function close(){
    cleanup();themeStop();light.mount(null,'',true,0);screen='';root.hidden=true;root.innerHTML='';
    if(returnTo)returnTo.inert=false;returnTo=null;
  }
  function leave(){close();menu();hallButton.focus({preventScroll:true});}
  function sound(kind) {
    const e=audio.eng;if(!e?.ctx)return;
    const c=e.ctx,t=c.currentTime;
    if(kind==='pulse'){e.heartbeat(t+.01,.87);return;}
    if(kind==='metal'){e.shot(audio.B?.dry,{dest:e.fxBus,gain:.37,rate:1.22});return;}
    if(kind==='strike'){e.shot(audio.B?.triumph,{dest:e.vol.music,gain:.39});if(theme)return;} // no chord over the theme
    // A low, saturated power chord, or the short flatline before the return.
    const flat=kind==='flat',g=c.createGain(),lp=c.createBiquadFilter();
    lp.frequency.value=flat?1500:820;lp.connect(g);g.connect(flat?e.heartG:e.vol.music);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(flat?.052:.095,t+.016);
    g.gain.exponentialRampToValueAtTime(.00001,t+(flat?.86:2.9));
    for(const freq of flat?[988]:[36.71,73.42,73.73,110,146.84]){
      const o=c.createOscillator();o.type=flat?'sine':'sawtooth';o.frequency.value=freq;o.connect(lp);o.start(t);o.stop(t+(flat?.9:3));
    }
  }
  function film(){
    filmTime=0;show('film','<div class="fbScene"></div><canvas class="fbEcg" aria-hidden="true"></canvas><div class="fbCaption" aria-live="polite"></div>'+
      '<div class="fbFinal" aria-live="polite"></div>'+tag('Hold to skip','skip','fbSkip'));
    music(false);
    const caption=root.querySelector('.fbCaption'),scene=root.querySelector('.fbScene'),ecg=root.querySelector('.fbEcg'),last=root.querySelector('.fbFinal');
    const events=[[80,'metal'],[420,'metal'],[850,'pulse',intro[0]],[PULSES[1],'pulse'],[3250,null,intro[1]],[PULSES[2],'pulse'],
      [5400,null,intro[2]],[PULSES[3],'pulse'],[FLAT,'flat',''],[9600,null,intro[3]],[12200,null,''],[STRIKE,'strike'],
      [14377,'pulse'],[15545,'pulse'],[17100,'end']];
    let lastFrame=performance.now();
    // The theme: on time if it is loaded, otherwise from the moment it arrives, still on the film's clock.
    theme=false;audio.eng?.endingStop(0.05);
    themeLoad().catch(()=>{});
    function play(ft){
      if(theme||!audio.B?.ending)return;
      theme=ft<THEME_AT?audio.eng.endingStart(audio.B,undefined,(THEME_AT-ft)/1000):audio.eng.endingStart(audio.B,ENDING_START+(ft-THEME_AT)/1000);
    }
    function step(now){
      if(screen!=='film')return;
      const covered=document.hidden||$('game').inert;
      if(covered){freezeFilm();frame=requestAnimationFrame(step);return;}
      if(pausedFilm){
        pausedFilm=false;lastFrame=now;
        for(const a of root.getAnimations({subtree:true}))if(a.playState==='paused')a.play();
        root.querySelector('.fbSkip')?.focus({preventScroll:true});
      }
      // Tie the timeline to the playing source. On rotation the source is
      // stopped, then resumed at the corresponding sample on the first frame.
      const origin=audio.eng?.endOrigin;
      const delta=Math.max(0,now-lastFrame);lastFrame=now;
      const ft=filmTime=theme&&audio.eng?.endSrc&&origin!=null?
        Math.max(filmTime,THEME_AT+(audio.eng.ctx.currentTime-origin-ENDING_START)*1000):
        filmTime+delta;
      play(ft);
      let fx0=null;
      while(events.length && ft>=events[0][0]){
        const [time,fx,text]=events.shift();
        if(fx==='end'){advance();return;}
        if(text!==undefined){
          caption.textContent=text;
          if(text&&!low())caption.animate([{opacity:0,transform:'translateY(1.3vh)'},{opacity:1,transform:'translateY(0)'}],{duration:350,easing:'ease-out'});
        }
        if(fx==='flat')scene.classList.add('flat');
        if(fx)fx0=fx;
        if(fx==='strike'){scene.classList.add('return');last.innerHTML='<b>Hell’s heart stopped…</b><b>Yours didn’t.</b>';}
      }
      if(fx0){
        sound(fx0);
        if(fx0==='strike')sound('pulse');
      }
      trace(ecg,ft,low());
      frame=requestAnimationFrame(step);
    }
    frame=requestAnimationFrame(step);
  }
  function freezeFilm(){
    if(screen!=='film'||pausedFilm)return;
    pausedFilm=true;stopHold();
    for(const a of root.getAnimations({subtree:true}))if(a.playState==='running')a.pause();
    if(theme){audio.eng?.endingStop(.045);theme=false;}
  }
  matchMedia('(orientation: portrait)').addEventListener('change',e=>{if(e.matches)freezeFilm();});
  function startHold(){
    if(hold||screen!=='film'||pausedFilm||document.hidden||$('game').inert)return;
    hold=1;root.classList.add('holding');holdTimer=setTimeout(()=>{if(screen==='film')advance();},680);
  }
  function advance(){const next=sequence.shift();if(next)next();else leave();}
  function ending(result){
    const r=result.report||book.highest();if(!r)return;
    tier=r.tier;rank=bestRank(tier);
    sequence=[()=>summary(r)];
    if(r.ready)sequence.push(()=>award(tier,r.grade,false,result.earned?.tier===r.tier));
    if(result.secret)sequence.push(()=>award(3,6,true,true));
    film();
  }
  function summary(r){
    const stats=[['Campaign score',number(r.score)],['Timing accuracy',(r.parts[0]/.6).toFixed(2)+'%'],
      ['Perfect hits',number(r.perfect)],['Highest combo',number(r.best)],['Demons slain',number(r.kills)],['Rampages',number(r.ramp)],
      ['Deaths · all attempts',number(r.deaths)],['Playtime · all attempts',duration(r.seconds)]];
    show('summary',portrait('throne')+`<div class="fbSide"><div class="fbTitle">Campaign complete</div>${rule}
      <div class="fbKicker">20 / 20 missions &nbsp; ◆ &nbsp; ${levels[r.tier]}</div>
      ${r.ready?'<div class="fbGrade">'+art('throne',838,209,219,165,'wing')+grades[r.grade]+art('throne',1380,209,224,165,'wing')+'</div><div class="fbStats">'+stats.map(([a,b])=>row(a,b)).join('')+'</div>':
      '<div class="fbLegacy">Your original clears are safe.<br>'+r.measured+' / 20 complete performance records.<br>Replay the remaining missions to earn a title.</div>'}
      ${tag('Continue','continue','primary')}</div>`);
    if(r.ready&&!low()){
      const nodes=[...root.querySelectorAll('.fbLine b')],start=performance.now();
      const values=[r.score,r.parts[0]/.6,r.perfect,r.best,r.kills,r.ramp,r.deaths,r.seconds];
      let sounded=-1;
      function count(now){
        const phase=(now-start)/120;
        nodes.forEach((el,i)=>{
          const v=values[i]*Math.max(0,Math.min(1,(phase-i)/3));
          el.textContent=i===1?v.toFixed(2)+'%':i===7?duration(v):number(v);
        });
        if(Math.floor(phase)>sounded&&phase<8){sound('metal');sounded=Math.floor(phase);}
        if(phase<11)frame=requestAnimationFrame(count);else sound('strike');
      }
      frame=requestAnimationFrame(count);
    }
  }
  function award(t,r,secret,isNew){
    const title=secret?'The Deadbeat':named(t,r);
    const emblem=secret?art('heart',104,54,1464,480,'fbPrize'):t===3&&r===6?art('crown',285,60,1100,432,'fbPrize'):crest(t,r);
    show('award',`<div class="fbKicker">${secret?'Secret title unlocked':isNew?'New title unlocked':'Campaign title'}</div>
      ${emblem}<div class="fbRibbon">${label(t,r)}</div><div class="fbTitle">${title}</div>${rule}
      <div class="fbQuote">${secret?'Your heart stopped… the beat didn’t.':lines[t][r]}</div>
      ${secret?'<div class="fbHint">20 flawless Expert missions in order ◆ No retries ◆ No deaths</div>':''}
      ${tag('Continue','continue','primary')}`,'primary',secret);
    sound('strike');
  }
  function hall(focus){
    const owned=book.data.high[tier]>=rank, rep=book.report(tier);
    const req=rep.ready&&book.data.high[tier]<0?'Clear one ranked mission on '+levels[tier]+' to claim this tier.':!rep.ready?rep.measured+' / 20 recorded · Clear all 20 on '+levels[tier]+' or higher.':'Reach '+floors[rank]+'% on '+levels[tier]+' or higher.';
    show('hall',`<div class="fbTitle">Hall of the Damned</div>${rule}
      <div class="fbCrests">${levels.map((l,i)=>tag(crest(i,bestRank(i))+'<span>'+l+'</span>','tier'+i,i===tier?'chosen':'')).join('')}</div>
      <div class="fbRanks">${grades.map((g,i)=>tag((i>book.data.high[tier]?'<i class="fbLock" aria-label="Locked"></i> ':'')+g,'rank'+i,i===rank?'chosen':'')).join('')}</div>
      <div class="fbName">${owned?named(tier,rank):'Title locked'}</div>
      <div class="fbQuote">${owned?lines[tier][rank]:req}</div>
      <div class="fbActions">${tag('Back','back')}${tag('Replay ending','replay')}${book.data.secret?tag('The Deadbeat','secret'):''}${tag('Campaign Record','record')}</div>`,focus||'tier'+tier);
  }
  function record(){
    const r=book.report(tier),next=tier<3?book.report(tier+1):null;
    const missing=r.slots.filter(a=>!a.item).map(a=>a.i+1);
    const unlocked=book.data.high[tier]>=0;
    const tip=r.ready&&!unlocked?'Clear one ranked mission on '+levels[tier]+' to claim this tier.':!r.ready?'Needed on '+levels[tier]+' or higher · '+span(missing):
      next&&!next.ready?'For '+levels[tier+1]+', clear missions '+span(next.slots.filter(a=>!a.item).map(a=>a.i+1))+' on '+levels[tier+1]+' or higher.':'All 20 performances recorded.';
    const expertLocked=tier===3&&!book.ids.every(id=>book.has(id,'moshpit'));
    const counts=keys.map((k,i)=>[levels[i],r.slots.filter(s=>s.k===k).length]).filter(x=>x[1]);
    const breakdown=['Timing accuracy','Notes hit','Combo consistency','Survival'];
    show('record',`<div class="fbTitle">Campaign Record</div>${rule}
      <div class="fbSplit"><div>${crest(tier,r.grade)}<div class="fbName">${r.ready&&unlocked?named(tier,r.grade):'Title locked'}</div>
        <div class="fbKicker">${r.ready&&unlocked?label(tier,r.grade):levels[tier]}</div></div>
      <div><div class="fbKicker">Mission clears</div><div class="fbCounts">${counts.map(([l,n])=>row(l,n+' / 20')).join('')||row('Ranked clears','0 / 20')}</div>
      <div class="fbHint">${expertLocked?'Expert unlocks after all 20 Hard missions.':tip}</div><div class="fbKicker">Rank breakdown</div>
      ${breakdown.map((l,i)=>'<div class="fbMeter" style="--amount:'+(r.ready?r.parts[i]*100/[60,20,10,10][i]:0)+'%">'+row(l,(r.ready?r.parts[i].toFixed(2):'—')+' / '+[60,20,10,10][i])+'</div>').join('')}
      ${row('Total',r.ready?r.value.toFixed(2)+' / 100':'Pending')}</div></div>
      <div class="fbActions">${tag('Back','toHall')}${r.ready?tag('View stats','stats'):''}${tag(expertLocked?'Play Hard':'Mission select','missions','primary')}</div>`);
  }
  function results(){
    const v=[...$('resGrid').children].slice(0,6).map(cell=>row(cell.firstElementChild.textContent,cell.lastElementChild.textContent)).join('');
    show('final',portrait('gate')+`<div class="fbSide"><div class="fbKicker">Mission 20 &nbsp; ◆ &nbsp; The Gate of Hell</div>
      <div class="fbTitle">Mission cleared <b>${$('resRank').textContent}</b></div>${rule}<div class="fbGrid">${v}</div>
      <div class="fbKicker">The Hollow Conductor slain</div>
      <div class="fbActions">${tag('The Final Beat','film','primary')}${tag('Retry','retry')}${tag('Menu','back')}</div>
      ${tag('Full results & options','details','fbMore')}</div>`);
  }
  go.onclick=()=>ending(pending);
  const actions={
    film:()=>ending(pending),continue:advance,back:leave,details:()=>{close();go.focus();},
    retry:()=>{close();$('retryBtn').click();},record,toHall:()=>hall('record'),
    stats:()=>{sequence=[record];summary(book.report(tier));},
    missions:()=>{close();missions(keys[tier]);},
    secret:()=>{sequence=[()=>hall('secret')];award(3,6,true,false);},
    replay:()=>{sequence=[()=>hall('replay')];film();}
  };
  root.addEventListener('click',e=>{
    const act=e.target.closest('button')?.dataset.do;if(!act)return;
    if(act.startsWith('tier')){tier=+act.slice(4);rank=bestRank(tier);hall(act);}
    else if(act.startsWith('rank')){rank=+act.slice(4);hall(act);}
    else actions[act]?.();
  });
  root.addEventListener('pointerdown',e=>{if(e.target.closest('.fbSkip')){e.preventDefault();root.setPointerCapture(e.pointerId);startHold();}});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(ev,stopHold);
  window.addEventListener('blur',stopHold);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stopHold();freezeFilm();}});
  function move(delta){
    const list=[...root.querySelectorAll('button')];
    list[(list.indexOf(document.activeElement)+delta+list.length)%list.length]?.focus();
  }
  function back(){
    if(screen==='record')hall('record');
    else if(screen==='final'){close();go.focus();}
    else if(screen==='hall')leave();
    else advance();
  }
  const confirmKeys=['Enter','Space','Escape'];
  window.addEventListener('keydown',e=>{
    if(!screen||$('game').inert||e.ctrlKey||e.metaKey||e.altKey)return;
    e.stopImmediatePropagation();e.preventDefault();if(e.repeat)return;
    if(screen==='film'){if(confirmKeys.includes(e.code))startHold();return;}
    if(e.code==='Escape')back();
    else if(e.code==='Space'||e.code==='Enter')root.querySelector('button:focus')?.click();
    else if(['Tab','ArrowDown','ArrowRight','ArrowUp','ArrowLeft'].includes(e.code))move(e.shiftKey||['ArrowLeft','ArrowUp'].includes(e.code)?-1:1);
  },true);
  window.addEventListener('keyup',e=>{if(screen==='film'&&confirmKeys.includes(e.code))stopHold();},true);
  function pad(b){
    const current=[0,1,12,13,14,15].map(i=>b(i)>.5),edge=i=>current[i]&&!priorButtons[i];
    if(!screen){
      const buttons=[...$('menu').querySelectorAll('button')].filter(el=>el.offsetWidth&&!el.disabled);
      const i=buttons.indexOf(document.activeElement);
      if(edge(0)){if(i<0)hallButton.focus();else buttons[i].click();}
      else if(edge(1))hallButton.focus();
      else if(edge(2)||edge(3)||edge(4)||edge(5)){
        if(i<0)hallButton.focus();
        else buttons[(i+(edge(2)||edge(4)?-1:1)+buttons.length)%buttons.length].focus();
      }
    }
    else if(screen==='film'){if(edge(0)||edge(1))startHold();if(!current[0]&&!current[1]&&priorButtons.some((x,i)=>x&&i<2))stopHold();}
    else if(screen){
      if(edge(1))back();
      else if(edge(0))root.querySelector('button:focus')?.click();
      else if(edge(2)||edge(4))move(-1);
      else if(edge(3)||edge(5))move(1);
    }
    priorButtons=current;
  }
  return {
    start:g=>{book.start(g);if(eligible(g)&&g.song?.id===songs.at(-1)?.id)warm();},
    finish(g,cleared){
      pending=book.finish(g,cleared);
      if(!pending)return;
      if(book.highest())refresh();
      if(pending.final && pending.report){
        go.hidden=false;$('retryBtn').className='';results();themeLoad().catch(()=>{});
      }else if(pending.earned){
        $('resNote').textContent+=' · New title: '+named(pending.earned.tier,pending.earned.grade);
      }
    },
    reset(){book.data=fresh();book.active=null;book.saved=true;pending=null;go.hidden=true;refresh();},
    clear(){go.hidden=true;},
    draw,pad,get open(){return !!screen;}
  };
}
