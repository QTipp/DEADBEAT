// Fast initial shove and damped return. Camera and weapons only.
export function drawWorld(w,a){
 if(!a?.miss||a.age>.62)return w.draw();
 // Keep recoil transient even when paused, or firing again on the following beat.
 const {y,z,roll}=w.cam, hz=w.HZ, raise=w.gunRaise, l=w.guns.L.kick, r=w.guns.R.kick;
 flinch(w,a);w.draw();
 w.cam.y=y;w.cam.z=z;w.cam.roll=roll;w.HZ=hz;w.gunRaise=raise;
 w.guns.L.kick=l;w.guns.R.kick=r;
}
function flinch(w,a){
 if(!a?.miss||a.age>.62)return;
 const t=a.age;
 const k=(1-Math.exp(-t*76))*Math.exp(-t*7.1),shock=Math.cos(19*t)*k;
 w.cam.z-=.84*k;w.cam.y-=.28*k;
 w.cam.roll+=a.dir*.073*shock;
 w.HZ+=w.H*(.116*shock+.06*k);
 w.gunRaise-=.38*k;
 for(const [s,d] of [['L',-1],['R',1]]){
  w.guns[s].kick+=k*(d===a.dir?.69:.45)
 }
}
const sparks=Array.from({length:41},(_,i)=>({dir:i*2.39996,wait:i%5*.009,span:.23+(i%9)*.04,speed:.22+(i*13%23)/27,w:.002+(i%4)*.0013}))
export function burst(c,a,w,h){
 const t=a.age;
 if(t>.68)return;
 const x=w*.5,y=h*.635;
 c.save();
 const fade=Math.pow(1-t/.68,2.2);
 c.globalAlpha=fade;c.drawImage(haze,0,0,w,h);
 c.globalCompositeOperation='lighter';
 const dt=t-.042;
 if(dt>0&&dt<.16){
  const s=h*(.14+2.7*dt);
  c.globalAlpha=(1-dt/.16)**2;c.drawImage(flare,x-s,y-s,s*2,s*2)
 }
 for(const b of sparks){
  const q=(dt-b.wait)/b.span;
  if(q<=0||q>=1)continue;
  const r=(.024+b.speed*(1-(1-q)**2))*h,dx=Math.cos(b.dir),dy=Math.sin(b.dir)*.8;
  const x1=x+r*dx,y1=y+r*dy+q*q*h*.25,tail=Math.max(0,(1-q)*.12*b.speed)*h;
  c.globalAlpha=1-q*q;c.lineWidth=(1-q)*b.w*h;c.strokeStyle=q<.21?'#fffed8':q<.39?'#ffa519':'#ed3d07';
  c.beginPath();c.moveTo(x1,y1);c.lineTo(x1-tail*dx,y1-tail*dy-q*q*.05*h);c.stroke()
 }
 c.restore()
}

let haze,flare;
export function primeImpact(){
 if(haze)return;
 function texture(w,h,y,start,end,colors){
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;
  const c=cv.getContext('2d'),g=c.createRadialGradient(w/2,y,start,w/2,y,end);
  for(const [t,col] of colors)g.addColorStop(t,col);
  c.fillStyle=g;c.fillRect(0,0,w,h);return cv;
 }
 haze=texture(384,180,114,22,226,[[0,'#78000500'],[.65,'#b5010c85'],[1,'#f10a04fa']]);
 flare=texture(192,192,96,0,96,[[0,'#ffffcd'],[.26,'#ffb028'],[.56,'#ff370f9f'],[1,'#ef120000']]);
}
