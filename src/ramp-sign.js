// Hand-cut title alphabet. Prebake the brass and enamel once.
const cuts={
 R:[68,'M0 0H48L60 12V46L48 57L67 98L44 95L29 61H24V91L2 113L5 85V10ZM24 17V44H35L40 39V22L35 17Z'],
 A:[68,'M0 96L5 84L19 9L14 0H52L48 9L61 85L67 96H38L41 86L39 74H24L22 86L25 96ZM26 59H37L32 19Z'],
 M:[85,'M0 0H27L42 42L57 0H83L79 10V86L84 96H56L60 86V41L42 84L24 41V86L28 96H0L5 86V10Z'],
 P:[61,'M0 0H48L60 12V51L48 63H25V85L31 96H1L5 86V10ZM25 17V46H34L40 41V22L35 17Z'],
 G:[67,'M17 0H62V29L49 17H30L24 23V73L30 79H42V58L34 51V42H66L62 52V96H17L4 84V12Z'],
 E:[58,'M0 0H55V26L44 17H24V39H47L53 33V61L46 55H24V79H45L57 67V110L39 96H1L5 86V10Z']
};
let art;
export function preheat(){
 if(art)return;
 const plate=document.createElement('canvas');plate.width=1056;plate.height=248;
 const c=plate.getContext('2d');c.translate(528,119);
 const grad=(y,y2,...colors)=>{const g=c.createLinearGradient(0,y,0,y2);colors.forEach((a,i)=>g.addColorStop(i/(colors.length-1),a));return g};
 const steel=grad(-49,49,'#fffdf4','#ffebc7','#f6d39d','#bb7545','#ffce92','#ee9760','#ab3619');
 const brass=grad(-54,38,'#fff8bd','#fdb76a','#953919','#f48944','#662213');
 const ink='#0e0407';
 c.lineJoin='round';
 function fill(p,col,edge,w){if(typeof p==='string')p=new Path2D(p);if(edge){c.lineWidth=w;c.strokeStyle=edge;c.stroke(p)}c.fillStyle=col;c.fill(p,'evenodd')}
 c.save();c.scale(1,.27);const heat=c.createRadialGradient(0,0,0,0,0,464);heat.addColorStop(0,'#ff3105ed');heat.addColorStop(.63,'#bd0000b8');heat.addColorStop(1,'#e00a0000');c.fillStyle=heat;c.fillRect(-475,-475,950,950);c.restore();
 for(let s of [-1,1]){
  c.save();c.scale(s,1);
  for(let i=0;i<3;i++){
   c.save();c.translate(249,-33+i*30);c.scale(1-i*.213,1);
   fill('M -28 2 L 203 -37 L 156 -2 L 31 18 L 4 31 Z',ink,ink,7);
   fill('M -15 2 L 202 -37 L 153 -4 L 30 15 L 5 29 Z',brass,'#ffce7d',1.1);
   fill('M -7 3 L200 -36 L151 -15 L28 7Z','#ffe1a1');
   fill('M 30 15 L152 -4 L193 -32 L143 -9Z','#7e2111');
   fill('M 3 7 L126 -10 L24 17 Z','#630d0b');c.restore()
  }
  fill('M245 -33L279 0L245 35L212 0Z','#6c110e',ink,7);
  fill('M245 -29L274 0L245 31L217 0Z',ink,'#e19958',3);
  fill('M248 -10L258 0L248 10L237 0Z','#f93418','#ffb460',2);
  c.restore()
 }
 const letters=new Path2D();let x=-242;
 for(const ch of 'RAMPAGE'){const [w,p]=cuts[ch];letters.addPath(new Path2D(p),new DOMMatrix([1,0,0,1,x,-49]));x+=w+2}
 c.save();c.translate(0,7);fill(letters,'#610509',ink,13);c.restore();
 fill(letters,'#660007',ink,11);fill(letters,steel,'#ff6929',3);
 c.save();c.clip(letters,'evenodd');
 c.strokeStyle='#fff9d3';c.lineWidth=4;c.stroke(letters);
 let seed=591;const r=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 for(let i=0;i<1480;i++){
  const x=r()*492-246,y=r()*104-50;
  c.fillStyle=r()<.21?'#fff9c2':'#470906';c.globalAlpha=r()*.54;
  const z=.5+3*r()**3;c.beginPath();c.moveTo(x,y);c.lineTo(x+z,y-.5);c.lineTo(x-1.4*z,y+z);c.fill();
 }
 c.restore();
 const ekg=new Path2D('M-209 65H-41L-29 55L-18 69L-5 28L9 87L23 58L32 65H207');
 c.lineWidth=9;c.strokeStyle=ink;c.stroke(ekg);c.shadowBlur=8;c.shadowColor='#ff0900';c.lineWidth=5;c.strokeStyle='#ff1700';c.stroke(ekg);
 c.lineWidth=1.4;c.strokeStyle='#ffb361';c.stroke(ekg);
 art=plate
}
export function stamp(c,cx,cy,u,a){
 preheat();
 const scale=u*.107*(1+.35*Math.exp(-a*20)-.05*Math.sin(23*a)*Math.exp(-a*6));
 c.save();c.translate(cx,cy);c.scale(scale,scale);
 c.globalAlpha=Math.min(1,a*21,(1-a)*4);
 c.drawImage(art,-528,-119);
 const flare=Math.max(0,1-Math.abs(a-.39)*3.4);
 c.globalCompositeOperation='lighter';
 for(let s of [-1,1]){
   for(let j=0;j<18;j++){
    let dt=(a-j%4*.035);if(dt<0)continue;
    c.globalAlpha=Math.max(0,1-dt*1.35)*.9;
    c.fillStyle=j%2?'#ff3f0a':'#ff9e21';
    const x=(290+dt*(198+j*14))*s,y=((j*13)%23-11)*(3.1+dt*8);
    c.fillRect(x,y,s*(3+j%5*3),1.7+j%2);
   }
 }
 c.globalAlpha=flare; c.fillStyle='#ffe3bb';c.fillRect(-9,62,11,6);
 c.restore()
}
