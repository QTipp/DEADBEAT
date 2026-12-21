// One reusable set of menu layers. The painting pans on the compositor, while
// only the small transparent lighting layers need to be redrawn in JS.
import {art} from './requiem.js?v=109';
import {eye,glow} from './embers.js?v=111';

const tau=2*Math.PI, sin=Math.sin, frac=x=>x-Math.floor(x);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const portraits=new Set(['sting','splash','menu','calAsk','tutAsk','tutCal','loading','settings']);
const scenery=new Set(['missions','practice','daily','crusade','achs','howto','feedback','results']);
const el=(name,tag='div')=>{
  const node=document.createElement(tag);
  node.className=name;node.setAttribute('aria-hidden','true');return node;
};
function layer(name,w,h){
  const cv=el(name,'canvas');cv.width=w;cv.height=h;return cv;
}
const backdrop=el('backdrop'), view=el('vista'), motes=layer('dust',640,500);
const light=layer('aura',512,512), monitor=layer('monitor',760,194);
backdrop.append(view,motes);view.append(light);
let host=null, face, logo, last=-100, still=false, stage=-1, nextCheck=0;

// Position the ECG spark on the painted trace, even when the logo is letterboxed.
const trace=[[32,124],[248,124],[256,116],[263,127],[276,96],[285,139],[294,119],[300,124],[528,124]];
function height(x){
  for(let i=1;i<trace.length;i++){
    const [l,a]=trace[i-1],[r,b]=trace[i];
    if(x<=r)return a+(b-a)*(x-l)/(r-l);
  }
  return 124;
}
function letterLight(beat,pulse){
  if(!art.word)return;
  const c=monitor.getContext('2d');
  c.save();c.scale(760/570,194/145.5);c.clearRect(0,0,570,146);
  const sweep=frac((beat+.6)/8)*8;
  if(sweep<1.8){
    c.save();c.transform(1,0,-.38,1,-115+470*sweep,0);
    c.fillStyle='#fff4c755';c.fillRect(-26,0,45,119);
    c.fillStyle='#fffdf3aa';c.fillRect(26,0,7,119);
    c.restore();c.globalCompositeOperation='destination-in';c.drawImage(art.word,0,0,570,145.5);
    c.globalCompositeOperation='source-over';
  }
  const head=32+frac(beat/2+.427)*572;
  if(head<528){
    glow(c,head,height(head),23,15,'#ff3000',.95);
    glow(c,head,height(head),7,6,'#fff5cf',1);
  }
  c.lineJoin='round';c.lineWidth=3.1;c.strokeStyle='#fff7c6';
  for(let k=0;k<19;k++){
    const r=Math.min(528,head-k*4),l=Math.max(32,head-(k+1)*4);
    if(r<=l)continue;
    c.globalAlpha=(1-k/19)**2;c.beginPath();c.moveTo(l,height(l));c.lineTo(r,height(r));c.stroke();
  }
  glow(c,277,111,79,37,'#ff3411',.13+.52*pulse);
  c.restore();
  logo.style.transform='scale('+(1+.015*pulse).toFixed(4)+')';
}

// The camera carries the glows, smoke and portrait together. The drifting ash
// in front moves independently, so the hunter stays sharp behind it.
function hunter(t,pulse){
  const c=light.getContext('2d');
  c.save();c.clearRect(0,0,512,512);c.scale(512/500,512/500);
  c.globalCompositeOperation='lighter';
  const ember=.53+.23*sin(2.6*t)+pulse*.45;
  for(const s of [-1,1]){
    eye(c,250+s*23,181,s,ember);
    glow(c,250+s*27,181,42,2,'#ff4411',.18+.52*pulse);
    const x=250+s*204;
    glow(c,x,88,25,30,'#ff5409',.57+.21*sin(7*t+2*s)+.11*sin(17*t));
    for(let j=0;j<24;j++){
      const u=frac(j/24+t*.55), r=3+u*14;
      const px=x+s*(6*sin(10*u-3*t)+10*u*sin(13*u-1.4*t)+u*7);
      glow(c,px,87-u*104,r,r*1.28,'#ffd3b7',.18*sin(Math.PI*u));
    }
    const a=1.52+.86*sin(t*.76+s);
    glow(c,250+s*149*sin(a),149-146*Math.cos(a),80,65,'#ff3704',.36+.17*sin(t*3+s));
    glow(c,250+s*147,312,108,107,'#ff490b',.16+.09*sin(t*3.8+s));
    // Light travels up the filigree on each revolver.
    const k=frac(t*.21+.35*s);
    glow(c,x-77*s*k,92+159*k,11,16,'#ffba51',.86*sin(k*Math.PI)**5);
  }
  c.restore();
}

const warm='#ff6c19';
const palette=[warm,'#64b2ff','#ffbb4c',warm,'#ff4021','#24dfbd','#ffe48d','#b3ea42',
 '#ff971e','#69cfff','#d679ff','#e5a8ff','#ffa92d','#ff2826','#ff7234','#92ceff',
 '#ffe2ba','#ffae2f','#89bbff','#ff461b'];
// A pointed brass cage on a chain. Cache the ironwork independently of the flame.
function makeLamp(){
  const cv=layer('',88,312),c=cv.getContext('2d');
  c.translate(44,246);
  for(let i=-244;i<-38;i+=10){
    const w=i%20===-4?2:4;
    c.strokeStyle='#140a0b';c.lineWidth=5;c.beginPath();c.ellipse(0,i,w,7,0,0,tau);c.stroke();
    c.strokeStyle='#8d5938';c.lineWidth=1.5;c.beginPath();c.ellipse(-1,i,w,7,0,.4,3.7);c.stroke();
  }
  const metal=(s,col='#190d13')=>{
    const p=new Path2D(s);c.fillStyle=col;c.fill(p);c.strokeStyle='#a36431';c.lineWidth=1.45;c.stroke(p);
  };
  metal('M-19 -15L0 -34L19 -15L14 18H-14Z','#491508');
  metal('M-30 -14L-16 -26L-17 -39L-12 -32L0 -51L12 -32L17 -39L16 -26L30 -14Z');
  metal('M-22 16H22L13 25L0 49L-13 25Z');
  for(const s of [-1,1]){
    c.save();c.scale(s,1);
    metal('M13 -14L22 -15L15 18H10Z');metal('M3 -15H8L5 16H3Z');
    metal('M3 -42L13 -20H5Z','#633318');metal('M21 -14L31 -32L28 -9L20 9Z');
    c.restore();
  }
  metal('M0 20L5 25L0 34L-5 25Z','#ff6925');
  return cv;
}
let lamp;
function lantern(c,x,y,s,t,offset){
  lamp??=makeLamp();
  c.save();c.translate(x,-14);c.rotate(.065*sin(1.68*t+offset)+.016*sin(t*3.3));c.translate(0,y+14);c.scale(s,s);
  c.drawImage(lamp,-44,-246);
  const k=.76+.13*sin(t*13+offset)+.09*sin(t*23);
  c.globalCompositeOperation='lighter';
  glow(c,0,3,97,115,'#ff5311',.61*k);
  glow(c,0,1,26,35,'#ff8021',k);
  glow(c,0,4,10,19*k,'#fff295',1);
  c.restore();
}
function flock(c,t){
  const q=frac(t/12+.09)*12;
  for(let j=0;j<9;j++){
    const p=(q-.16*j)/5.4;
    if(p<0||p>=1)continue;
    const wing=sin(t*(13+j*.38)+j*4),r=(3+j%4)*(.62+1.1*p);
    c.save();c.translate(455-512*p+23*sin(j*8),169-75*p+28*sin(j*2.6)+9*sin(8*p+j));
    c.scale(r,r);c.rotate(.18*sin(j+8*p));c.fillStyle='#130b12';c.globalAlpha=.86*sin(Math.PI*p)**.36;
    c.beginPath();c.moveTo(-.15,0);
    c.lineTo(-1.9,-1.25*wing-.3);c.lineTo(-1,-wing*.6+.22);c.lineTo(-.34,.27);
    c.lineTo(.07,.68);c.lineTo(.3,.26);c.lineTo(1,-wing*.6+.17);c.lineTo(1.95,-1.25*wing-.22);
    c.lineTo(.19,-.14);c.lineTo(0,-.34);c.fill();c.restore();
  }
}
function atmosphere(t,pulse){
  const c=motes.getContext('2d'),col=face?warm:palette[stage]||warm;
  c.save();c.clearRect(0,0,640,500);
  if(!face){
    const x=228+8*sin(t*.56);
    c.globalCompositeOperation='lighter';
    glow(c,x,245,155,170,col,.15+.09*pulse+.08*sin(1.7*t));
    glow(c,x,249,26,19,'#ffe4a1',.19+.31*pulse);
    for(let j=0;j<18;j++){
      const k=frac(t*.22+j*.618);
      glow(c,x+15*sin(t+j*9),265+190*k,12+44*k,2.1+k*2,col,.28*sin(Math.PI*k));
    }
    c.globalCompositeOperation='source-over';c.globalAlpha=1;
    flock(c,t);
    lantern(c,54,166,1.28,t,0);lantern(c,389,87,.75,t,2);
  }
  c.globalCompositeOperation='lighter';
  for(let j=0;j<12;j++){
    const k=frac(j*.381+t*.031);
    glow(c,k*842-103,430+sin(t*.5+13*j)*70,153,30+17*sin(j),col,.115*sin(k*Math.PI));
  }
  for(let j=1;j<=73;j++){
    const z=frac(j*.3247),u=frac(j*.6923+t*(.082+.13*z));
    const x=frac(j*.61803)*645+32*sin(5*u+j*1.3+t*.67)+26*u, y=516-u*530;
    const a=Math.min(1,6*u,5-5*u)*(.64+.33*sin(6*t+j*12.8)),s=1+2.5*z*z*z;
    if(s>2)glow(c,x,y,s*3.2,s*3.2,col,a*.79);
    c.fillStyle=j%3?col:'#ffe7bc';c.globalAlpha=a;
    c.fillRect(x,y,s*.72,s*(1.1+Math.sin(j)*.5));
  }
  c.restore();
}

// Follow the mission pager after it has fitted the current landscape viewport.
// Keyboard or pointer focus previews a card without changing the selection.
function currentStage(){
  if(host.id==='daily')return Math.max(0,Number(document.getElementById('dlyN').textContent)-1);
  if(host.id!=='missions')return 0;
  const list=document.getElementById('misList'), cards=list.children;
  const focused=list.querySelector('.mis:not([hidden]):not(.locked):is(:hover,:focus-visible)');
  if(focused)return Array.prototype.indexOf.call(cards,focused);
  const target=Number(list.dataset.focus);
  if(cards[target]&&!cards[target].hidden)return target;
  for(let i=0;i<cards.length;i++)if(!cards[i].hidden)return i;
  return 0;
}

function stageArt(index){
  if(index===stage)return;
  stage=index;
  view.style.backgroundImage='url(art/'+(index?'realm'+(index>>2):'cathedral')+'.webp)';
  view.style.backgroundSize=index?'200% 200%':'100% 100%';
  view.style.backgroundPosition=(index%2*100)+'% '+((index>>1)%2*100)+'%';
}
export function menuScene(next,now,beat,reduce){
  const quiet=reduce||reduced.matches;
  if(next!==host || still!==quiet){
    if(logo)logo.style.removeProperty('transform');
    monitor.remove();backdrop.remove();
    host=next;stage=-1;last=-100;nextCheck=0;still=quiet;
    if(!host)return;
    face=portraits.has(host.id);
    if(!face&&!scenery.has(host.id)){host=null;return}
    backdrop.className='backdrop '+(face?'hunterView':'hallView')+(still?' still':'');
    view.removeAttribute('style');
    logo=host.querySelector('.gateLogo, h1.logo');
    if(logo&&!still)logo.append(monitor);
    host.append(backdrop);
  }
  if(!host)return;
  if(!face&&now>=nextCheck){
    stageArt(currentStage());nextCheck=now+135;
  }
  if(still||now-last<32)return;
  last=now;
  const t=now*.001,b=beat==null||beat<0?t*.94:beat;
  const pulse=Math.exp(-frac(b)*6);
  if(logo)letterLight(b,pulse);
  // The seated hunter has its own painted lighting. Keep the live logo only.
  if(host.classList.contains('fbWon'))return;
  if(face)hunter(t,pulse);
  atmosphere(t,pulse);
}
