import {carve,scatter} from './remains.js';
import {execution} from './execution.js?v=109';
import {traverse} from './procession.js?v=102';
// Requiem • texture atlas and scene renderer. All geometry uses the engine's camera.
// Decode the opening first. Only expand the active boss and current gun finish.
export const art = Object.create(null);
const loaded = Object.create(null);
function load(key,src='art/'+key+'.webp') {
  if(loaded[key])return loaded[key];
  return loaded[key]=new Promise(done=>{
    const i=new Image(); i.onload=()=>{art[key]=i;done(i)};
    i.onerror=()=>{delete loaded[key];done(null)};i.src=src;
  });
}
function canvas(w,h){const a=document.createElement('canvas');a.width=w;a.height=h;return a}
function sprite(img,col,row,n,m,height){
  const w=img.width/n,h=img.height/m,face=canvas(w,h);
  face.getContext('2d').drawImage(img,col*w+2,row*h+2,w-4,h-4,2,2,w-4,h-4);
  const tint=color=>{const a=canvas(w,h),c=a.getContext('2d');c.drawImage(face,0,0);c.globalCompositeOperation='source-in';c.fillStyle=color;c.fillRect(0,0,w,h);return a};
  return {img:face,ox:w/2,oy:h,ppu:h/height,white:tint('#fff5cd'),dark:tint('#1b0e18'),red:tint('#ff1704')};
}
export const mob={}, hunter=[];
let current,finish={},boss,requested;
export function preloadRealm(index) {
  if(typeof document!=='undefined'&&index>=0)load('realm'+Math.floor(index/4));
}
// Pre-baked transparent spray. The same pigment is foreshortened on the ground.
const ink=[];
export function spatter(g,x,y,r,age,opacity,index,floor=false,rage=0){
  if(!ink.length){
    for(let i=0;i<12;i++){
      const tile=canvas(144,144),ctx=tile.getContext('2d');
      let seed=391+i%6*621;
      const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
      ctx.translate(72,72);
      const bias=random()*6.28;
      for(let k=0;k<112;k++){
        const d=2+Math.pow(random(),1.52)*56,a=bias+(random()-.5)*(k%3?2:6.28);
        const x=d*Math.cos(a),y=d*Math.sin(a),s=(.5+random()*6)*(1-d/73);
        ctx.fillStyle=i<6?['#560007ef','#9c0015ed','#dc0314dc'][k%3]:['#8b0007','#ec0015','#ff0d1b'][k%3];
        ctx.beginPath();ctx.ellipse(x,y,s*(1+random()*1.9),s*.58,a,0,Math.PI*2);ctx.fill();
        if(k%3===0){ctx.fillStyle='#ff4f4c90';ctx.fillRect(x,y-s*.4,s*.86,.84)}
      }
      ink.push(tile);
    }
  }
  if(!g)return;
  g.globalAlpha=opacity;
  const h=floor?r*.7:r*(3.3+.42*age);
  g.drawImage(ink[index%6+(rage>.1?6:0)],x-r*1.85,y-h*.5,r*3.7,h);g.globalAlpha=1;
}
export function prepare(index=0){
  if(typeof document==='undefined')return;
  if(!ink.length)spatter(null);
  const key=index>=12?'abyss':'tribunal';
  requested=index;
  load('realm'+Math.floor(index/4));
  load(key).then(img=>{
    if(!img||current===index||index!==requested)return;
    const i=index%12;
    boss=sprite(img,i%4,i>>2,4,3,9.1);boss.pieces=carve(boss.img,index);current=index;
  });
}
if(typeof document!=='undefined'){
  load('turn');load('finale');load('reliquary'); load('word','art/title.webp');load('hunter','art/hunter.webp?v=100');load('cathedral');load('barrel');
  load('pack').then(img=>{if(img)['husk','bellow','shrieker'].forEach((type,i)=>{
    mob[type]=[0,1].map(r=>sprite(img,i,r,3,2,[2.92,3.55,2.13][i]));
  })});
  load('abyss').then(img=>{if(img)for(let i=0;i<4;i++)hunter.push(sprite(img,i,2,4,3,2.4))});
  prepare();
}
export function relic(c,i,x,y,w,h=w){
  if(art.reliquary)c.drawImage(art.reliquary,448*i,0,448,448,x-w/2,y-h/2,w,h);
}
export function hall(w,c){
  const i=w.env==='hell'?0:(w.sceneIndex||0),wide=i===0&&w.env!=='hell',
        pic=wide?art.cathedral:art['realm'+(i>>2)];
  if(!pic)return false;
  const {W,H,cam,time:t}=w, sw=pic.width/(wide?1:2),sh=pic.height/(wide?1:2);
  return traverse(w,c,pic,i,sw,sh,relic);
}
function bossHeight(w,B){return (w.W<w.H?6.55:7.12)*Math.min(1.02,Math.max(.94,B.size))}
export function scatterBoss(w,b){
  if(!boss||current!==w.sceneIndex)return;
  const B=w.bossSpr||{size:1};
  scatter(w,b,boss.pieces,bossHeight(w,B),Math.min(.53,B.lift||0));
}
export function sovereign(w,c,b,B){
  if(current!==(w.sceneIndex||0)||!boss)return false;
  const t=w.time,h=bossHeight(w,B),lift=Math.min(.53,B.lift||0);
  c.translate(0,-lift-(lift?.22:0)*Math.sin(t*2.4));
  c.rotate(Math.sin(t*1.86)*.019);c.scale(1+.012*Math.cos(t*3),1+.022*Math.sin(t*3));
  c.imageSmoothingEnabled=false;
  if(b.dying&&b.execution){execution(c,b,boss.img,h,w.songT,w.reduce,boss.pieces.body);return true;}
  const fade=c.globalAlpha;
  if(fade<.99 && boss.dark){
    c.globalAlpha=fade*(1-fade);
    c.drawImage(boss.dark,-h/2,-h,h,h);
    c.globalAlpha=fade*fade;
  }
  c.drawImage(boss.img,-h/2,-h,h,h);
  if(b.hitFlash>.02||b.enraged){
    c.globalAlpha*=b.hitFlash>.02?b.hitFlash*.6:.14+.08*Math.sin(t*8);
    c.drawImage(b.hitFlash>.02?boss.white:boss.red,-h/2,-h,h,h);
  }
  c.globalCompositeOperation='lighter';c.globalAlpha=fade*((b.dying?.12:.55)+.12*Math.sin(t*7));
  c.drawImage(w.redGlow,-.86,-h*.69,1.72,1.72);return true;
}
export function revolver(side){
  if(!art.barrel)return null;
  const key=side;if(finish[key])return finish[key];
  const a=canvas(605,403),c=a.getContext('2d');
  c.drawImage(art.barrel,0,0,605,403);
  // Replate the metal, preserving engraved highlights and the leather cuff.
  const d=c.getImageData(0,0,605,403),px=d.data;
  const rgb=h=>[1,3,5].map(j=>parseInt(h.slice(j,j+2),16));
  const steel=rgb((side==='L'?'#898a9c':'#ab704c')),trim=rgb('#edb04b');
  for(let y=0;y<240;y++)for(let x=0;x<350;x++){
    const k=(y*605+x)*4;if(!px[k+3]||x>255&&y>160)continue;
    const light=px[k]*.33+px[k+1]*.56+px[k+2]*.11;
    const color=px[k]>px[k+2]*2.5?trim:steel;
    for(let channel=0;channel<3;channel++)px[k+channel]=px[k+channel]*.43+light*(color[channel]/139+.18)*.57;
  }
  c.putImageData(d,0,0);return finish[key]=a;
}
export function drawPiece(w,c,side,s,k,beat){
  const img=revolver(side);if(!img)return false;
  const {W,H}=w, portrait=W<H, a=portrait?W*.585:Math.min(W*.408,H*.89),b=portrait?Math.min(H*.41,W*.72):Math.min(H*.55,W*.405),
        bob=Math.sin(w.railZ*1.98+s*.55)*.009*H+beat*H*.005;
  c.save();c.translate(W*.5+Math.sin(w.railZ*.99)*H*.009+s*((portrait?.056*W:Math.min(.16*W,.37*H))+.66*a+k.kick*b*.04),H-.26*b+bob+(1-w.gunRaise)*H*.72);
  c.scale(s,1);c.rotate(.275*k.kick);
  c.imageSmoothingEnabled=true;c.drawImage(img,-.66*a,-.64*b,a,b);
  // Art-space centre of the revolver bore in the original painted image.
  const x=(.018-.66)*a,y=(.094-.64)*b;
  w.drawTrace(c,k,x,y,side);
  if(k.flash>0){
    const F=w.flashFr,fr=F[side][k.shot%F[side].length],r=b*(.25+.31*k.flash)*F.span;

    c.globalCompositeOperation='lighter';c.globalAlpha=k.flash;
    c.drawImage(w.glow,x-r*1.6,y-r*1.6,r*3.2,r*3.2);c.drawImage(fr,x-r,y-r,r*2,r*2);
    c.fillStyle='#ffebaf';c.beginPath();c.moveTo(x,y-.047*b);c.lineTo(x-.6*r,y-.41*r);c.lineTo(x,y+.04*b);c.fill();
  }
  c.restore();return true;
}
