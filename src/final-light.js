// The Final Beat · light the plates in their own coordinates. Never scale the
// UI with the camera. All surfaces are shared by one active scene at a time.
import {glow,eye} from './embers.js?v=111';
const {sin,cos,PI,abs,exp}=Math, tau=PI*2, phase=n=>n-Math.floor(n);
const gold='#ffad45', fire='#ff4309', red='#ff1604', white='#fff6cd';
const flicker=(t,i)=>.74+.14*sin(10*t+i)+.08*sin(19*t-i*4)+.04*cos(31*t+i);
const clamp=v=>Math.max(0,Math.min(1,v));
function layer(cls,w,h){
  const cv=document.createElement('canvas');
  cv.className=cls;cv.width=w;cv.height=h;cv.setAttribute('aria-hidden','true');
  return cv;
}
function glint(c,x,y,k,color=gold){
  if(k<.015)return;
  glow(c,x,y,52,39,color,k*.78);
  glow(c,x,y,55,2.8,white,k*.98);
  glow(c,x,y,4,18,white,k*.92);
  glow(c,x,y,6,6,white,k);
}
function steel(c,t,x,y,X,Y,offset){
  const u=phase(t*.205+offset);
  glint(c,x+(X-x)*u,y+(Y-y)*u,sin(PI*u)**10);
}
// Sparks are parametric, with a fixed seed. Small particles are slower,
// while the nearest ones turn, leave short hot streaks and cool as they rise.
const motes=Array.from({length:118},(_,i)=>{
  const n=phase(i*.61803398875),z=phase(i*.391216+.45)**3;
  return {n,z,x:phase(17.32*sin(17.61*i)),s:.061+.137*z+.042*phase(i*.414),i};
});
function sparks(c,t,w,h,amount=1,colour=fire,drift=0){
  for(const {n,z,x,s,i} of motes){
    const u=phase(n+t*s),v=sin(PI*u);
    const px=w*(x+.026*sin(7*u+i*17)+.018*sin(t*1.2+i)+drift*(u-.5));
    const py=h*(1.06-u*1.17),size=h*(.0012+.003*z),a=v*amount*(.35+.63*z)*(.73+.26*sin(6*t+i));
    if(a<.055)continue;
    glow(c,px,py,size*4,size*4,colour,.56*a);
    c.strokeStyle=z>.44?'#fff0a1':'#ff9b39';c.globalAlpha=Math.min(1,a*1.4);
    c.lineWidth=Math.max(1.15,size*.73);c.beginPath();c.moveTo(px,py);
    c.lineTo(px+size*(1.65*sin(i+t*2)+drift*6),py-size*(1.3+2*z));c.stroke();
  }
}
function mist(c,t,w,h,y,speed=1,amount=1){
  for(let i=0;i<22;i++){
    const u=phase(i*.783+t*.044*speed),k=sin(u*PI);
    const px=(u*1.4-.2)*w,py=(y+.068*sin(i*2+t*.74)+.023*cos(8*u+i))*h;
    glow(c,px,py,w*(.12+.06*sin(i)),h*(.079+.045*cos(i)),i%3?'#a93b2c':'#f6b293',k*.095*amount);
  }
}
function brazier(c,t,x,y,s){
  const k=flicker(t,x);
  glow(c,x,y-24*s,98*s,125*s,fire,.63*k);
  glow(c,x,y-12*s,39*s,45*s,gold,.86*k);
  for(let j=0;j<19;j++){
    const u=phase(j*.38196+t*(.8+.35*sin(j))),r=s*(1-u);
    const px=x+s*(24*cos(6*j)+u*(12*sin(11*u-6*t+x)+14*cos(j+4*u)));
    glow(c,px,y-s*(10+u*(82+44*cos(j))),11*r+2,28*r+4,j%4?fire:gold,.8*sin(PI*u));
  }
}
function eclipse(c,t,x,y,r,pulse){
  for(let i=0;i<13;i++){
    const a=t*.34+i*.097+sin(t*.57)*.39;
    const u=.5+.5*sin(i*.52);
    glow(c,x+r*cos(a),y+r*sin(a),r*.31,r*.33,fire,.21*u*(.63+pulse));
  }
  for(let i=0;i<2;i++){
    const a=PI*i-t*.21;
    glow(c,x+r*cos(a),y+r*sin(a),r*.43,r*.48,red,.43+.21*pulse);
  }
}
function portrait(c,kind,w,t,p){
  if(kind==='gate'){
    const heat=flicker(t,7);
    glow(c,143,323,218,264,fire,.44*heat+.12*p);
    for(let i=0;i<20;i++){
      const u=phase(t*.5+i*.78);
      glow(c,143+65*sin(i*7)+20*cos(7*u+t),411-u*240,16+14*u,55,gold,.29*sin(PI*u));
    }
    for(const s of [-1,1])eye(c,499+s*21,239+s*8,s,.51+.54*p+.19*sin(3*t));
    glow(c,497,239,88,3,fire,p*.68);
    steel(c,t,261,726,164,924,.2);steel(c,t,415,411,543,464,.72);
    glow(c,568,254,91,86,red,.17+.1*p);
  }else if(kind==='throne'){
    eclipse(c,t,445,163,116,p);
    glow(c,450,263,235,300,fire,.10+.1*p);
    glow(c,450,383,130,131,red,.16+.17*p);
    for(const s of [-1,1]){
      const x=s<0?321:665;
      eye(c,473+11*s,273,s,.24+.64*p);
      for(const sign of [-1,1])eye(c,x+sign*19,s<0?570:602,sign,.24+.62*p);
      glow(c,450+s*191,482,120,32,fire,.14+.18*p);
      steel(c,t,451+s*125,471,451+s*245,515,.46+s*.06);
    }
    glint(c,472,249,.59*p);
  }else{
    eclipse(c,t,470,247,243,p);
    for(const s of [-1,1]){
      eye(c,496+s*24,276+s*5,s,.56+.44*p);
      eye(c,702+s*26,649, s,.41+.53*p);
    }
    glow(c,495,276,85,4,fire,.32+.32*p);
    glow(c,193,41,60,75,fire,.14+.15*p);
    for(let i=0;i<16;i++){
      const u=phase(t*.42+i*.43);
      glow(c,195+u*19*sin(6*t+u*9),44-u*94,8+u*16,12+13*u,'#ffd5b5',.24*sin(PI*u));
    }
    steel(c,t,242,288,194,35,.7);steel(c,t,601,427,730,365,.13);
    glint(c,489,222,.76*p);
  }
  mist(c,t,w,941,.87,1,.74);
}
function ruin(c,t,p,ft){
  const gone=ft>=8.458&&ft<13.2,won=ft>=13.2;
  const hit=won?exp(-(ft-13.2)*4):0;
  eclipse(c,t,1039,136,117,p);
  if(!gone){
    const hue=won?gold:red;
    glow(c,838,671,110,115,hue,.23+.65*p);
    for(let i=0;i<38;i++){
      const a=phase(i*.419),y=613+201*a,x=835+52*a*sin(i*4+2*t);
      glow(c,x,y,20+49*a,2+3*a,hue,.18+.58*flicker(t,i)*p);
    }
    steel(c,t,174,634,480,610,.21);steel(c,t,1472,620,1235,596,.8);
    glint(c,558,763,.89*p);glint(c,962,725,.71*p);
    glow(c,835,530,710,62,hue,.09+.12*p);
    if(hit>.001){
      glow(c,836,525,760,450,gold,.77*hit);
      glow(c,836,525,840,9,white,.9*hit);
    }
  }
  mist(c,t,1672,941,.55,.72,1.15);
  mist(c,t,1672,941,.69,-.43,.58);
}
function chapel(c,t,p){
  const w=1440;
  for(const s of [-1,1]){
    for(const [x,y,r] of [[84,190,1],[193,280,.47],[315,278,.4],[497,278,.35]]){
      const px=s===-1?x:w-x;
      brazier(c,t,px,y,r);
      for(let j=0;j<6;j++)glow(c,px+12*sin(j+t*2),466+23*j,28+10*sin(j+t),4,gold,.25*flicker(t,j+x));
    }
    glow(c,720+s*188,66,184,281,red,.08+.09*p);
  }
  glow(c,720,133,137,138,red,.27+.26*p);
  glow(c,720,341,122,141,gold,.13+.18*p);
  mist(c,t,1440,669,.74,.8,.92);
}
function rays(c,t,p,w,h,kind){
  const x=.5*w,y=h*.32,hue=kind==='secret'?gold:fire;
  c.save();c.translate(x,y);
  for(let i=0;i<28;i++){
    const a=t*.064+i*2.39996,r=h*(.36+.12*sin(i*129.47));
    c.save();c.rotate(a);c.fillStyle=hue;c.globalAlpha=(.022+.016*sin(i+2*t))*(1+p);
    c.beginPath();c.moveTo(0,0);c.lineTo(r,-r*.06);c.lineTo(r,0);c.fill();c.restore();
  }
  c.restore();glow(c,x,y,h*.57,h*.43,hue,.2+.22*p);
}
// Simulated hot fragments for the rank impact and the first downbeat.
function burst(c,age,x,y,h){
  if(age<0||age>1.6)return;
  for(const {n,z,i} of motes){
    const u=age/(.66+.92*z);
    if(u>1)continue;
    const a=n*tau,sc=h*(.27+z*.42),r=(1-(1-u)**3)*sc;
    const px=x+r*cos(a),py=y+r*.65*sin(a)+u*u*h*.31;
    glow(c,px,py,6,6,fire,.76*(1-u));
    c.globalAlpha=1-u;c.strokeStyle='#ffdf89';c.lineWidth=1.6;c.beginPath();c.moveTo(px,py);
    c.lineTo(px+13*cos(a)*(1-u),py+11*sin(a)*(1-u)+7*u);c.stroke();
  }
}
function crestLight(c,kind,t,p){
  const secret=kind==='secret',hue=secret?gold:fire;
  const x=240,y=secret?145:132;
  glow(c,x,y,97,87,red,.19+.44*p);glow(c,x,y,26,32,hue,.43*p);
  if(!secret)for(const s of [-1,1])eye(c,x+s*18,78,s,p*.62);
  for(const s of [-1,1])steel(c,t,240+s*69,103,240+s*186,28,.31+s*.044);
  glint(c,235,secret?108:147,.55*p);
}

export function sceneLights(){
  const plate=layer('fbLight',560,600),ash=layer('fbAsh',960,500),jewel=layer('fbJewel',480,190);
  let host=null,kind='',quiet=true,stage=null,prize=null,age0=0,last=-100,ratio=0,width=0,height=0;
  function mount(node,mode,reduce,now){
    plate.remove();ash.remove();jewel.remove();
    const same=host===node&&kind===mode;
    if(host&&host!==node)host.classList.remove('livePlate');
    host=node;kind=mode;quiet=reduce;stage=prize=null;last=-100;ratio=0;
    if(!same)age0=now;
    if(!host)return;
    host.classList.toggle('livePlate',!quiet);
    if(quiet)return;
    stage=host.querySelector('.fbPortrait,.fbScene,.fbNave');
    if(!stage)return;
    const wide=stage.classList.contains('fbScene')||stage.classList.contains('fbNave');
    plate.width=wide?960:520;plate.height=wide?480:620;
    stage.append(plate);host.append(ash);
    prize=host.querySelector('.fbPrize');if(prize)prize.append(jewel);
  }
  function paint(now,beat,ft=0){
    if(!stage||quiet||document.hidden||now-last<31)return;
    last=now;
    const t=now/1000,age=(now-age0)/1000;
    const film=kind==='film',win=ft>=13.2;
    let p=exp(-6*phase(beat));
    if(film&&!win)p=Math.max(...[.85,2.525,4.306,6.678].map(v=>ft>=v?exp(-4.8*(ft-v)):0));
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    if(width!==w||height!==h){
      width=w;height=h;ratio=w/h;ash.width=Math.min(1152,Math.round(w*1.3));ash.height=Math.round(ash.width/ratio);
    }
    const c=plate.getContext('2d'),f=ash.getContext('2d');
    c.save();c.clearRect(0,0,plate.width,plate.height);c.globalCompositeOperation='lighter';
    const W=ash.width,H=ash.height;
    f.save();f.clearRect(0,0,W,H);f.globalCompositeOperation='lighter';
    if(kind==='gate'||kind==='throne'||kind==='king'){
      const pw={gate:716,throne:786,king:825}[kind];
      c.scale(plate.width/pw,plate.height/941);portrait(c,kind,pw,t,p);
      sparks(f,t,W*.50,H,.98,fire,.15);
      if(kind==='throne')burst(f,age-1.18,W*.708,H*.255,H*.6);
    }else if(film){
      const k=Math.max(w/1672,h/941);
      c.scale(plate.width/w,plate.height/h);c.translate((w-1672*k)*.5,(h-941*k)*.45);c.scale(k,k);
      ruin(c,t,p,ft);sparks(f,t,W,H,ft>=8.458&&!win?.16:win?1:.7,win?gold:fire,.17);
      burst(f,ft-13.2,W/2,H*.56,H);
    }else{
      c.scale(plate.width/1440,plate.height/669);chapel(c,t,p);
      sparks(f,t,W,H,.63,fire,.13);
      if(kind==='award'||kind==='secret'){
        rays(f,t,p,W,H,kind);burst(f,age-.08,W*.5,H*.33,H*.85);
        if(prize){
          const j=jewel.getContext('2d');j.save();j.clearRect(0,0,480,190);j.globalCompositeOperation='lighter';
          crestLight(j,kind,t,p);j.restore();
        }
      }
    }
    c.restore();f.restore();
  }
  return {mount,paint,active:node=>node===host,resting:()=>quiet};
}
