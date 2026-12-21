const tau=Math.PI*2;
function surface(w,h=w){
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv;
}
// Extract just the solid Raven silhouette, leaving its translucent halo out.
// Bake all eight frames at load. Even in Rampage each note remains one blit.
export function burnFrames(icon, unit){
  const n=144, half=n/2, src=surface(n), p=src.getContext('2d');
  const span=icon.width*16/unit;
  p.drawImage(icon,(n-span)/2,(n-span)/2,span,span);
  const data=p.getImageData(0,0,n,n), roof=new Int16Array(n).fill(n);
  for(let i=0;i<n*n;i++){
    const a=4*i+3;
    if(data.data[a]<246){data.data[a]=0;continue;}
    data.data[a]=255;
    roof[i%n]=Math.min(roof[i%n],Math.floor(i/n));
  }
  p.putImageData(data,0,0);
  const rim=surface(n), g=rim.getContext('2d');
  for(const [width,color] of [[8,'#be1605'],[5,'#ff6104'],[2.8,'#fff49a']]){
    p.globalCompositeOperation='source-in';p.fillStyle=color;p.fillRect(0,0,n,n);
    for(let i=0;i<16;i++)g.drawImage(src,width*Math.cos(i*tau/16),width*Math.sin(i*tau/16));
  }
  return Array.from({length:8},(_,f)=>{
    const cv=surface(n), c=cv.getContext('2d'), t=tau*f/8;
    c.drawImage(rim,0,0);
    for(let x=8;x<n-8;x+=5){
      if(roof[x]===n) continue;
      const y=roof[x]-1, h=Math.min(y-1,14+7*Math.sin(x*.69+t)+6*Math.cos(2*t-x*.32));
      const sway=6*Math.sin(x*.29+t);
      for(const [a,color] of [[1,'#fc3605'],[.71,'#ff9a12'],[.4,'#fff9ae']]){
        c.beginPath();c.moveTo(x-7*a,y+2);
        c.bezierCurveTo(x-5*a,y-h*a*.55,x+sway+3,y-h*a*.39,x+sway,y-h*a);
        c.quadraticCurveTo(x+8*a,y-h*a*.4,x+6*a,y+2);
        c.fillStyle=color;c.fill();
      }
    }
    c.drawImage(icon,half-span/2,half-span/2,span,span);
    return cv;
  });
}

const textures=new Map();
export function glow(c,x,y,rx,ry,col,a){
  if(a<=0)return;
  if(!textures.has(col)){
    const cv=surface(96),g=cv.getContext('2d'),r=g.createRadialGradient(48,48,0,48,48,48);
    r.addColorStop(0,col);r.addColorStop(.35,col+'80');r.addColorStop(1,col+'00');
    g.fillStyle=r;g.fillRect(0,0,96,96);textures.set(col,cv);
  }
  c.globalAlpha=Math.min(1,a);c.drawImage(textures.get(col),x-rx,y-ry,rx*2,ry*2);
}
export function eye(c,x,y,side,v){
  glow(c,x,y,26,14,'#ff1802',.84*v);
  c.save();c.translate(x,y);c.rotate(-side*.27);
  glow(c,0,0,10,3,'#ffe86a',v);c.restore();
}
// Follow the panel's own crop and camera push, in half-resolution art coordinates.
export function lightEnding(c,win,t,w,h,W,H,beat){
  c.save();c.translate((W-w)/2,Math.min(0,(H-h)/2));c.scale(w/768,h/254);
  c.globalCompositeOperation='lighter';
  if(win){
    const k=Math.exp(-6*((Math.max(0,t-beat.hitT)/beat.period)%1));
    for(const s of [-1,1]){
      eye(c,384+s*10,99,s,.42+.58*k);
      glow(c,384+s*85,56,89,87,'#ff5800',.12+k*.23);
      const x=384+s*198;
      glow(c,x,14,60,45,'#ff9b21',.44+.3*k+.17*Math.sin(26*t+s));
      for(let i=0;i<16;i++){
        const u=(i*.618+t*1.5)%1;
        glow(c,x+s*u*92,14-9*u+Math.sin(13*u-t*8+s)*u*11,12,5,'#ff5104',.6*(1-u));
      }
    }
  }else{
    const last=Math.exp(-6*Math.abs(t-beat.beatT));
    glow(c,382,135,85,72,'#f21813',last*.65);
    for(const s of [-1,1]){
      const flash=Math.pow(Math.max(0,Math.cos(t*3.2+s*1.7)),20);
      glow(c,384+s*190,28,128,83,'#dd3951',.08+.42*flash);
      glow(c,384+s*80,67,96,72,'#829acf',.055+.11*flash);
    }
    c.strokeStyle='#aecaff';c.lineWidth=.56;c.beginPath();
    for(let i=0;i<92;i++){
      const x=384+242*Math.sin(13.44*i),y=((i*.618+t*.91)%1)*254;
      c.moveTo(x,y);c.lineTo(x-1.2,y+6+i%8);
    }
    c.globalAlpha=.26;c.stroke();
  }
  c.restore();
}
