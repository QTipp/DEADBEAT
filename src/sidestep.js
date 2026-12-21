import {burst,primeImpact} from "./impact.js";
function make(size,draw){
  const cv=document.createElement('canvas');cv.width=cv.height=size;
  const c=cv.getContext('2d');c.translate(size/2,size/2);draw(c);
  return cv;
}
function polygon(c,pts,color,stroke,width){
  c.beginPath();
  for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
  c.closePath();c.fillStyle=color;c.fill();
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
let orb;
function forgeBolt(c){
  const g=c.createRadialGradient(0,0,0,0,0,92);
  g.addColorStop(0,'#fff7a4');g.addColorStop(.37,'#ff7306');g.addColorStop(.53,'#ef2110b0');g.addColorStop(1,'#ff1e0000');
  c.fillStyle=g;c.fillRect(-96,-96,192,192);
  for(let j=0;j<8;j++){
    c.rotate(Math.PI/4);
    polygon(c,[-21,-31,-8,-45,2,-68,12,-38,23,-30,0,-14],'#280e18','#ffad3f',2);
    polygon(c,[-11,-32,1,-57,-1,-36,12,-26,0,-14],'#ba3511');
    c.fillStyle='#fff7be';c.fillRect(-2,-44,4,10);
  }
  polygon(c,[-28,-9,-22,-21,-8,-29,8,-29,22,-21,28,-9,28,6,16,14,12,27,-12,27,-16,14,-28,6],'#fffbc2','#ff6600',4);
  for(const s of [-1,1]){
    c.save();c.scale(s,1);
    polygon(c,[3,0,23,-11,20,3,7,7],'#5c0712');
    c.fillStyle='#ff5a00';c.fillRect(8,0,7,3);c.restore();
  }
  polygon(c,[0,5,5,14,-5,14],'#571619');
  for(let x=-8;x<=8;x+=8){c.fillStyle='#ca4104';c.fillRect(x-1.5,19,3,9)}
}
export function primeDodge(){
  primeImpact();orb ||= make(192,forgeBolt);
}
const sat=x=>Math.min(1,Math.max(0,x));
const ease=x=>x*x*(3-2*x);
export function evade(g,n,miss){
  const old=g.incoming;
  g.evade={dir:n.dir==='L'?-1:1,age:0,miss,start:old?.note===n?old.approach:1};
  g.incoming=null;
}
// Tick only during play. Motion after an input runs at real speed even in
// slow-motion training. The incoming threat follows music and pause time.
export function advanceDodge(g,world,engine,t,dt){
  const n=g.perf.upcomingDodge(t,g.d.lead);
  const lead=Math.min(g.d.lead,Math.max(.76*g.speed,g.beat*2.5));
  if(n && n.t-t<=lead){
    if(g.incoming?.note!==n){
      g.incoming={note:n,approach:0};
      engine.projectile(n.dir, (n.t-t) / (g.rate || 1));
    }
    g.incoming.approach=sat(1-(n.t-t)/lead);
  } else g.incoming=null;
  const a=g.evade;
  world.dash=0;
  if(!a)return;
  a.age+=dt;
  if(a.age>(a.miss?.68:.49)){g.evade=null;return}
  if(!a.miss)world.dash=a.dir*ease(sat(a.age/.145))*(1-ease(sat((a.age-.19)/.30)));
}
export function drawThreat(c,g,w,h){
  const a=g.evade,fly=g.incoming;
  if(a?.miss){burst(c,a,w,h);if(a.age>.065)return;}
  if(!a&&!fly)return;
  const outgoing=a&&a.age<.28;
  if(!outgoing&&!fly)return;
  const sign=outgoing?-a.dir:fly.note.dir==='L'?1:-1;
  const pass=outgoing?sat(a.age/(a.miss?.112:.248)):0;
  const q=outgoing?a.start+(1-a.start)*sat(pass*2):fly.approach;
  // The bolt starts in the nave, grows in perspective, then crosses the
  // camera plane on the shoulder opposite the dodge.
  const z=1+5.8*(1-q), r=h*.096/z;
  const x0=w*.5+sign*h*.095*(1-q),y0=h*(.548+.096/z);
  const shift=outgoing&&!a.miss?sign*w*.74*pass*pass:0;
  const x=x0+shift, y=y0+h*(pass*.09), size=r*(1+pass*2.15);
  c.save();
  c.globalAlpha=sat(q*6)*(outgoing?1-sat((pass-(a.miss?.27:.85))/(a.miss?.31:.15)):1);
  c.globalCompositeOperation='lighter';
  for(let j=0;j<10;j++){
    const f=j/10,theta=j*2.4+q*6,dx=Math.cos(theta),dy=Math.sin(theta);
    c.strokeStyle=j%3?'#ff400aa6':'#ffdd87dc';c.lineWidth=Math.max(1,size*(.018+.014*(j%4)));
    c.beginPath();c.moveTo(x+dx*size*.4,y+dy*size*.4);
    c.lineTo(x-shift*(.45+.55*f)+dx*size*(.58+f*.36),y+dy*size*(.5+f*.51)-size*.35);c.stroke();
  }
  c.globalCompositeOperation='source-over';
  c.translate(x,y);c.rotate(.16*Math.sin(q*10)+sign*pass*.93);
  c.drawImage(orb,-size,-size,size*2,size*2);
  c.restore();
}
