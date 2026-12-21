// Raven Guard. Source rectangles from the approved third row, in atlas pixels.
// Sizes are in hundredths of the landscape HUD height.
const ranks={
  1: {cx:198,half:62, w:10.4,h:12.1,gem:55},
  2: {cx:464,half:130,w:18.6,h:12.9,gem:59},
  4: {cx:813,half:187,w:27.2,h:13.4,gem:64},
  8: {cx:1279,half:255,w:37.4,h:13.8,gem:71}
};
const quiet=matchMedia('(prefers-reduced-motion: reduce)');
const atlas=new Image();
const plateHeight=214;
const label={

  2:'M0 9L8 1H26L33 8V23L12 40V42H33V52H0V37L21 19V11H12V18H0Z',
  4:'M0 29L17 1H31V30H36V41H31V52H19V41H0ZM11 30H19V16Z',
  8:'M0 8L8 1H26L34 8V21L29 26L34 31V45L27 52H7L0 45V31L5 26L0 21ZM12 11V21H22V11ZM12 31V42H22V31Z'
};
function bake(rank,r){
  const tile=document.createElement('canvas'),x=r.half,y=105;
  tile.width=x*2;tile.height=plateHeight;
  const g=tile.getContext('2d');
  g.drawImage(atlas,r.cx-x,0,x*2,plateHeight,0,0,x*2,plateHeight);
  // Key the charcoal matte around the feathers once, keeping the opaque ruby.
  const pixels=g.getImageData(0,0,tile.width,tile.height), a=pixels.data;
  for(let i=0;i<a.length;i+=4){
    const u=i/4, dx=Math.abs(u%tile.width-x),dy=Math.abs((u/tile.width|0)-y);
    if(dx/r.gem+dy/(r.gem*.98+36)<1)continue;
    const light=Math.max(a[i],a[i+1],a[i+2]);
    a[i+3]=Math.min(255,Math.max(0,(light-25)*6));
  }
  g.putImageData(pixels,0,0);
  // Redraw the engraving at a consistent legible cap height on phone screens.
  g.save();g.translate(x,y);
  // Recut the centre as translucent crimson facets within the gold bezel.
  const b=r.gem*.81, h=rank===1?67:rank===2?71:78;
  const corners=[[0,-h],[b*.67,-h*.42],[b,0],[b*.6,h*.43],[0,h],[-b*.6,h*.43],[-b,0],[-b*.67,-h*.42]];
  const edges=['#ff492e','#9b0019','#ff1535','#730014','#ff3841','#aa0014','#f60d21','#ff6640'];
  for(let j=0;j<8;j++){
    const [u,v]=corners[j], [a,d]=corners[(j+1)%8];
    const facet=g.createLinearGradient(0,0,u,v);
    facet.addColorStop(0,'#780414');facet.addColorStop(.7,j%2?'#a50219':'#c60424');
    facet.addColorStop(1,edges[j]);
    g.beginPath();g.moveTo(0,0);g.lineTo(u,v);g.lineTo(a,d);g.closePath();
    g.strokeStyle=g.fillStyle=facet;g.lineWidth=1.4;g.fill();g.stroke();
  }
  // The small rank has a much narrower atlas crop than the winged ranks.
  // Its lettering is drawn separately at a uniform screen-space scale.
  if(rank!==1){
  const scale=rank===2?.96:1.01;
  g.scale(scale,scale);g.translate(-32,-26);
  g.lineJoin='round';g.lineWidth=3;g.strokeStyle='#6e0216';g.fillStyle='#fff5d6';
  const mark=new Path2D('M0 19L6 13L14 22L22 13L28 19L20 28L28 37L22 43L14 34L6 43L0 37L8 28Z');
  g.stroke(mark);g.fill(mark);g.translate(31,0);
  const number=new Path2D(label[rank]);g.stroke(number);g.fill(number,'evenodd');
  }
  g.restore();
  r.tile=tile;
  // Separate, reusable metallic specular layer for the promotion flash.
  const foil=document.createElement('canvas');foil.width=tile.width;foil.height=tile.height;
  const f=foil.getContext('2d');f.drawImage(tile,0,0);f.globalCompositeOperation='source-in';
  f.fillStyle='#fff6bd';f.fillRect(0,0,foil.width,foil.height);
  f.globalCompositeOperation='destination-out';f.beginPath();f.ellipse(x,y,b,42,0,0,Math.PI*2);f.fill();
  r.foil=foil;
}
export const ranksReady=new Promise(resolve=>{
  atlas.onload=()=>{
    try{for(const n of [1,2,4,8])bake(n,ranks[n]);}
    finally{resolve();}
  };
  atlas.onerror=()=>resolve(); // Keep the numerical HUD usable if artwork fails.
  atlas.src=new URL('../art/raven-ranks.webp',import.meta.url).href;
});
export function railInset(m){return ranks[m].w*.5+1.15;}
let firstMark;
function engraveOne(c,U){
  firstMark??=new Path2D('M-26 -6L-21 -11L-14 -4L-7 -11L-2 -6L-9 1L-2 8L-7 13L-14 6L-21 13L-26 8L-19 1Z M2 -11L12 -19H20V12H25V19H4V12H10V-8L5 -4Z');
  c.save();
  const unit=U*.082;
  c.translate(0,-U*.10);c.scale(unit,unit);
  c.lineJoin='round';c.lineWidth=2.6;c.strokeStyle='#640413';c.fillStyle='#fff7d9';
  c.stroke(firstMark);c.fill(firstMark);c.restore();
}
export function paintRank(c,m,cx,cy,U,now,age,tap){
  const r=ranks[m], reduced=quiet.matches;
  const progress=reduced?1:Math.min(1,Math.max(0,age/345));
  const hit=reduced?0:Math.sin(progress*Math.PI)*Math.exp(-2.1*progress);
  const h=r.h*U*(1+.105*hit+(reduced?0:tap*.022));
  const w=r.w*U;
  c.save();c.translate(cx,cy);c.imageSmoothingEnabled=true;
  if(!r.tile){

    c.font='bold '+3.75*U+'px sans-serif';c.fillStyle='#fff3ca';
    c.textAlign='center';c.textBaseline='middle';c.fillText('×'+m,0,0);
  }else{
    if(progress<1){
      // Slide both wing banks out from behind the stationary centre plate.
      const split=r.gem-5, left=r.half-split, dx=split*w/(2*r.half);
      const out=(w*.5-dx)*(1-.87*(1-progress)**4+.16*hit);
      c.drawImage(r.tile,0,0,left,plateHeight,-dx-out,-h/2,out,h);
      c.drawImage(r.tile,r.half+split,0,left,plateHeight,dx,-h/2,out,h);
      c.drawImage(r.tile,left,0,2*split,plateHeight,-dx,-h/2,dx*2,h);
      if(progress>.24){
        const k=(progress-.24)/.76;
        c.globalAlpha=.43*Math.sin(k*Math.PI);
        c.drawImage(r.foil,-w/2,-h/2,w,h);
        c.globalAlpha=1;
      }
    }else c.drawImage(r.tile,-w/2,-h/2,w,h);
    if(m===1)engraveOne(c,U);
    if(m===8&&!reduced){
      c.globalCompositeOperation='lighter';
      c.globalAlpha=.1+.065*Math.sin(now*.015)+.027*Math.sin(now*.039);
      c.drawImage(r.tile,-w/2,-h/2,w,h);
      // Sparks follow the outer vanes, well clear of the numeral and timer.
      if(progress>.45)for(let i=0;i<10;i++){
        const f=(now/630+i*.618)%1;
        c.globalAlpha=.85*Math.sin(f*Math.PI);
        c.fillStyle=i%3?'#ff6c15':'#ffdf65';
        c.fillRect((i%2?1:-1)*w*(.16+(i*7%11)*.024+f*.062),h*(.25-(i%3)*.16-f*.39),U*.34,U*.43);
      }
    }
  }
  c.restore();
}
