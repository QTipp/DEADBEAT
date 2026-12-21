// Fang singles, Set B split diamonds and Set C dodge arrows.
// All three use a shared visible height.
export const NOTE_SCALE=.85;
const width=54*.085, height=47*.085;
function single(c,kind,x,y,size,sg){
 const [hot,bright,face,shade]=kind==='L'?['#fff9dd','#ffdf70','#ffac0e','#fb6409']:['#efffff','#8bfaff','#13dfff','#008dff'];
 const ink='#070612';
 c.save();c.translate(x,y);let u=size*height/44;c.scale(-sg*u,u);c.lineJoin='round';c.lineCap='round';
 const path=(s,col,stroke=0)=>{
  const p=new Path2D(s);if(stroke){c.strokeStyle=ink;c.lineWidth=stroke;c.stroke(p)}
  c.fillStyle=col;c.fill(p)
 };
 const glow=c.createRadialGradient(0,0,0,0,0,35);
 glow.addColorStop(0,face+'e8');glow.addColorStop(.5,face+'52');glow.addColorStop(1,face+'00');
 c.fillStyle=glow;c.fillRect(-35,-35,70,70);
  // Sole forward chevron of the dodge, with a cut jewel on its heel.
  path('M17 0L0 -16L-16 -19L-2 0L-16 19L0 16Z',face,6);
  path('M17 0L0 -16L-16 -19L-2 0Z',bright);
  path('M17 0L0 -16L-16 -19L-4 -11Z',hot);
  path('M17 0L0 16L-16 19L-4 12Z',shade);
  path('M-16 19L-2 0H3Z',bright);
  path('M-16 -6L-8 0L-16 6L-14 0Z',face,4.6);path('M-16 -6L-8 0H-14Z',hot)
 c.restore();
}

export function paintMarker(c,k,x,y,size,sg){
 if(k==='L'||k==='R')return single(c,k,x,y,size,sg);
 const dodge=k==='D',ink='#070612',hot=dodge?'#ecfff3':'#fff5ff',bright=dodge?'#8dffd3':'#ffadfd',face=dodge?'#1fffa2':'#ff38db',shade=dodge?'#04b997':'#b4199a',deep=dodge?'#023934':'#47093a';
 // Include the split diamond strokes and the outer two chevrons, excluding the glow.
 const left=dodge?18+18.8*.64:29.5, right=dodge?18+15.8:29.5;
 const h=dodge?43.6:47*1.05;
 c.save();c.translate(x,y);c.scale(-sg*size*width/(left+right),size*height/h);
 c.translate((left-right)/2,0);c.lineJoin='round';
 function shape(path,col,stroke=null,width=1){
  let p=new Path2D(path);if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p)}
  c.fillStyle=col;c.fill(p);
 }
 function mirror(f){for(const s of [-1,1]){c.save();c.scale(s,1);f();c.restore()}}
 const glow=c.createRadialGradient(0,0,1,0,0,37);glow.addColorStop(0,face+'ef');glow.addColorStop(.53,face+'54');glow.addColorStop(1,face+'00');
 c.fillStyle=glow;c.fillRect(-37,-37,74,74);
 const diamond=(w,h,main=face)=>{
  c.save();c.scale(w/14,h/20);
  const p='M0 -20 L14 0 L0 20 L-14 0Z';
  shape(p,main,ink,7);shape(p,main,bright,1.8);
  shape('M 0 -18 L12 0 H-12Z',bright);shape('M -12 0 L0 -18 V0Z',hot);
  shape('M 0 18 L12 0 H0Z',shade);
  shape('M0 -12 L8 0 L0 12 L-8 0Z',deep);
  shape('M0 -8 L5 0 L0 8 L-5 0Z',hot);
  c.restore()
 };
 if(!dodge){
  mirror(()=>{
   shape('M 27 -18 L 14 -15 L 1 0 L 14 15 L 27 18 L 15 0Z',ink,ink,5);
   shape('M 26 -17 L14 -14 L2 0 L14 14 L26 17 L13 0Z',face);
   shape('M26 -17 L14 -14 L2 0 H9 L16 -10Z',hot);
   shape('M26 17 L13 0 H10 L16 11Z',shade);
   shape('M28 0 L19 -5 L22 0 L19 5Z',bright,ink,2.4);
  });
  diamond(10,21)
 }

 function chevron(px,scale,cap,base){
  c.save();c.translate(px,0);c.scale(scale,scale);
  const v='M 13 0 L -2 -16 L -16 -19 L -1 0 L-16 19 L-2 16 Z';
  shape(v,base,ink,5.6);shape('M 13 0 L-2 -16 L-16 -19 L-1 0Z',cap);
  shape('M 13 0 L-2 16 L-16 19 L-3 12Z',bright);
  shape('M -15 -18 L -2 -15 L 12 0 L-4 -12Z',hot);c.restore();
 }
 if(dodge){
  chevron(-18,.64,face,shade);chevron(-1,.83,bright,face);chevron(18,1,hot,face);
 }
 c.restore();
}
