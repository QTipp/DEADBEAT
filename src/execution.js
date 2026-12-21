// One choreography per realm. Angles are in turns, relative to the boss sprite.
const choreography=[
 ['cleave',2,.12],['bell',3,.25],['rack',5,0],['pyre',3,.54],
 ['impale',6,.1],['cleave',4,.04],['pyre',5,.14],['bell',5,0],
 ['rack',3,.25],['impale',3,.75],['pyre',4,.82],['bell',2,.14],
 ['cleave',3,.25],['rack',7,.1],['impale',8,0],['bell',4,.22],
 ['pyre',7,.75],['rack',4,.36],['cleave',5,.19],['impale',12,.55]
];
const TAU=Math.PI*2;
const sat=v=>Math.min(1,Math.max(v,0));
export function execution(c,b,img,h,st,reduce,body=img){
  const {index,impact,rage}=b.execution;
  const [kind,count,turn]=choreography[index];
  const t=st-impact, wind=sat((st-b.deathT)/(impact-b.deathT)), k=sat(t/1.25);
  const gold=rage?'#fff1a2':'#ffc27b', ember=rage?'#ff7c19':'#c41613';
  c.save(); c.translate(0,-h*.55);c.scale(h,h);
  const alpha=c.globalAlpha;
  if(t<0){
    c.drawImage(img,-.5,-.45,1,1);
    c.save();c.rotate(TAU*turn);
    c.globalAlpha*=reduce?.52:.94;
    for(let i=0;i<count;i++){
      c.save();
      const u=sat(wind*1.65-i/count*.65);
      if(kind==='bell'){
        c.strokeStyle=i%2?gold:ember;c.lineWidth=.012;
        c.beginPath();c.arc(0,0,.72-.61*u,i*1.7+wind*3,i*1.7+wind*3+5);c.stroke();
      }else{
        if(kind==='rack')c.translate(0,(i-(count-1)/2)*.1);
        if(kind==='pyre')c.translate((i-(count-1)/2)*.09,Math.sin(i)*.06);
        c.rotate(kind==='cleave'?i*Math.PI/count:kind==='rack'?(i%2)*Math.PI:kind==='pyre'?Math.PI/2:i*TAU/count);
        const x=kind==='cleave'?.72-u*1.44:.85-u*.94;
        c.translate(x,0);
        c.beginPath();c.moveTo(0,0);c.lineTo(.42,-.026);c.lineTo(.91,0);c.lineTo(.42,.026);c.closePath();
        c.fillStyle=ember;c.fill();
        c.fillStyle=gold;c.fillRect(.04,-.005,.66,.01);
        if(kind==='cleave'){c.fillStyle='#830716';c.fillRect(0,.008,.79,.013);}
      }
      c.restore();
    }
    c.restore();
  }else{
    // Once the limbs have separated the remaining torso buckles, then sinks.
    const fall=sat(t/.97);
    c.save();
    c.globalAlpha=alpha*(1-fall*fall);
    c.translate(0,.45);c.rotate((index%2?1:-1)*fall*.38);
    c.scale(1+.06*fall,1-.52*fall*fall);
    c.drawImage(body,-.5,-1,1,1);
    c.restore();
    // Pointed gold impact sparks. All blood is projected on the red layer.
    c.globalAlpha=alpha*(1-sat(k*3))*(reduce?.22:.83);
    c.fillStyle=gold;c.beginPath();
    for(let i=0;i<(rage?16:9);i++){
      const a=i*2.4+turn*TAU,dx=Math.cos(a),dy=Math.sin(a);
      const r=.04+k*(1+i%7*.18);
      c.moveTo(r*dx-.005*dy,r*dy+.005*dx);
      c.lineTo((r+.075)*dx,(r+.075)*dy);
      c.lineTo(r*dx+.005*dy,r*dy-.005*dx);c.closePath();
    }
    c.fill();
  }
  if(rage){
    c.globalAlpha=alpha*(1-k)*(reduce?.4:.93);
    for(const sign of [-1,1])for(let i=0;i<7;i++){
      c.save();c.scale(sign,1);c.translate(.18,.06);c.rotate(-.88+i*.19+k*.65);
      c.fillStyle=i%2?gold:ember;
      c.beginPath();c.moveTo(.04,0);c.lineTo(.14+wind*(.61-i*.052),-.07);c.lineTo(.19,.052);c.fill();c.restore();
    }
  }
  c.restore();
}
