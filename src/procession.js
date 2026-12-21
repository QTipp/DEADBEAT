// Procession. The runway and arcade share the encounter camera. Retain only the
// current mission's material, plus the small reusable foreground buttress.
function sheet(width,height){
  const a=document.createElement('canvas');a.width=width;a.height=height;return a;
}
const sat=x=>Math.max(0,Math.min(1,x));
let material, pier;
// Recover a rectangular paving texture from the stage's perspective artwork.
// The two ends meet via a mirrored return. Stamp joints and studs once.
function pavement(pic,i,sw,sh){
  const cv=sheet(512,256),c=cv.getContext('2d',{willReadFrequently:true});
  const x=sw*(i%2+.5),y=sh*((i>>1)&1);
  for(let v=0;v<128;v++){
    const a=1/(1+v/158),q=sw*.966*a;
    c.drawImage(pic,x-q/2,y+sh*(.511+.482*a),q,1.7,0,v,512,1);
  }
  c.fillStyle='#11091147';c.fillRect(0,0,512,128);
  for(let v=0;v<128;v+=32) {
    c.fillStyle='#0a0414ac';c.fillRect(0,v,512,2);
    c.fillStyle='#f8d59a46';c.fillRect(0,v+2,512,1);
  }
  for(let x=0;x<512;x+=64){
    c.fillStyle='#0a071496';c.fillRect(x,0,2,128);
    c.fillStyle='#ffedc152';c.fillRect(x+2,0,1,128);
  }
  for(const x of [207,305]){
    c.fillStyle='#100917aa';c.fillRect(x-4,0,8,128);
    c.fillStyle='#d39855';c.fillRect(x-2,0,1,128);c.fillRect(x+2,0,1,128);
    for(let v=0;v<128;v+=16)c.fillRect(x-1,v,3,4);
  }
  c.translate(0,256);c.scale(1,-1);c.drawImage(cv,0,0,512,128,0,0,512,128);
  return {pic,i,tex:new Uint32Array(c.getImageData(0,0,512,256).data.buffer)};
}
// Double-buffered scan lines at the world canvas resolution, never the HUD resolution.
function ground(w,c,pic,i,sw,sh){
  if(!material||pic!==material.pic||material.i!==i)material=pavement(pic,i,sw,sh);
  const {cam,W,H,HZ,F}=w,step=w.q>=2?2:1;
  const bw=Math.ceil((W+48)/step),bh=Math.ceil(.56*H)+24;
  let buf=w.paving;
  if(!buf||buf.bw!==bw||buf.bh!==bh){
    const ctx=[0,1].map(()=>sheet(bw,bh).getContext('2d')),im=ctx[0].createImageData(bw,bh);
    w.paving=buf={bw,bh,ctx,im,id:0,px:new Uint32Array(im.data.buffer)};
  }
  const {px}=buf,tex=material.tex,cs=Math.cos(cam.yaw),sn=Math.sin(cam.yaw);
  const top=Math.ceil(HZ+.041*H),left=-24-W/2;
  for(let y=0;y<bh;y++){
    const z=F*cam.y/(top+y-HZ+.5),s=z/F;
    const u=256+32*(cam.x+sn*z+cs*left*s),v=32*(cam.z+cs*z-sn*left*s);
    let a=(u*65536)|0,b=(v*65536)|0;
    const da=(step*32*s*cs*65536)|0,db=(-step*32*s*sn*65536)|0;
    const alpha=(sat((32-z)*.075)*249)<<24;
    if(!db){
      const row=(b>>7)&130560;
      for(let j=y*bw,end=j+bw;j<end;j++,a+=da)px[j]=(tex[row|((a>>16)&511)]&0xffffff)|alpha;
    }else for(let j=y*bw,end=j+bw;j<end;j++,a+=da,b+=db)
      px[j]=(tex[((b>>7)&130560)|((a>>16)&511)]&0xffffff)|alpha;
  }
  const ctx=buf.ctx[buf.id^=1];ctx.putImageData(buf.im,0,0);
  c.imageSmoothingEnabled=false;c.drawImage(ctx.canvas,-24,top,bw*step,bh);
}
function buttress(){
  const cv=sheet(144,672),c=cv.getContext('2d');
  function beam(x,y,w,h,brass=false){
    const g=c.createLinearGradient(x,0,x+w,0);
    (brass?['#25101a','#9b532e','#f2b666','#754326','#361e22','#180d13','#61361d']:['#0b080e','#382229','#604034','#271c20','#110c15','#05060e','#331c21']).forEach((col,i)=>g.addColorStop(i/6,col));
    c.fillStyle=g;c.fillRect(x,y,w,h);c.fillStyle=brass?'#efaf6c':'#80513a';c.fillRect(x,y,w,2);
    c.fillStyle='#07040a';c.fillRect(x,y+h-4,w,4);
  }
  beam(31,0,82,672);
  for(let i=0;i<5;i++)beam(34+i*15,0,15,625);
  for(const y of [62,186,420,551,571,594,617,637,651]){
    const w=y>=571?98+(y-571)*.48:95;beam(72-w/2,y,w,18,y===186||y===551||y===617);
    for(let x=39;x<110;x+=14){c.fillStyle='#140708';c.fillRect(x-2,y+6,6,6);c.fillStyle='#d79348';c.fillRect(x-2,y+6,4,3)}
  }
  for(let i=0;i<2800;i++){
    c.fillStyle=i%3?'#05030755':'#f2b27033';
    c.fillRect(34+(i*71%75),Math.sin(i*13)*333+334,i%5+1,i%3+1);
  }
  return cv;
}
// One straight aisle. Only the two ends have a vanishing point. Build one bay
// from the architecture along the edge of this stage, never its centre aisle.
function wallBay(pic,i,sw,sh,open){
  const panel=sheet(384,432),p=panel.getContext('2d');
  const sx=(i%2)*sw+3,sy=((i>>1)%2)*sh+3;
  for(let flip=0;flip<2;flip++){
    p.save();if(flip){p.translate(384,0);p.scale(-1,1)}
    p.drawImage(pic,sx,sy,sw*.211,sh*.49,0,0,192,432);p.restore();
  }
  const veil=p.createLinearGradient(0,0,0,432);
  veil.addColorStop(0,'#0d0611b8');veil.addColorStop(.5,'#10051145');veil.addColorStop(1,'#100410a8');
  p.fillStyle=veil;p.fillRect(0,0,384,432);
  if(!open){
    // Recessed iron panels and a raised sill behind the free-standing columns.
    for(const x of [0,64,320,384]){
      p.fillStyle='#08040bca';p.fillRect(x-8,0,16,432);
      p.fillStyle='#ffcd8359';p.fillRect(x-6,0,2,432);
    }
    for(const y of [58,346,392,415]){
      p.fillStyle='#0c0710e0';p.fillRect(0,y,384,17);
      p.fillStyle='#f1ba796e';p.fillRect(0,y,384,2);
      p.fillStyle='#88433090';p.fillRect(0,y+5,384,3);
    }
  }
  return panel;
}
function corridor(w,c,pic,i,sw,sh,v,u,y){
  const {cam,W,H,HZ,F}=w,cs=Math.cos(cam.yaw),sn=Math.sin(cam.yaw);
  // Pull the camera into the original, single full-width view as the orbit ends.
  const blend=sat(Math.abs(cam.yaw)*2.25);
  const sx=sw*(i%2),sy=sh*((i>>1)%2);
  if(blend<1){
    c.drawImage(pic,sx+2,sy+2,sw-4,sh-4,(W-v)/2-F*sn/cs-v*.035*cam.x-1,y,v+2,u);
  }
  ground(w,c,pic,i,sw,sh);
  if(!blend)return;
  const open=!w.S.wall||w.S.wallH<=4;
  const bay=material.bay||(material.bay=wallBay(pic,i,sw,sh,open));
  const stride=w.q>=2?3:2,wall=open?10:5.65;
  c.globalAlpha=blend;c.imageSmoothingEnabled=true;
  // Intersect each screen ray with the side planes or the distant end.
  // The same camera projects the ground, the foot of each wall and the piers.
  for(let x=-24;x<W+24;x+=stride){
    const r=(x+stride*.5-W*.5)/F,dx=sn+cs*r,dz=cs-sn*r;
    const d=(Math.sign(dx||1)*wall-cam.x)/dx,z=cam.z+dz*d;
    if(Math.abs(z)<19){
      const s=F/d,h=(open?8:9)*s,foot=HZ+cam.y*s;
      const tx=((z+4)/8-Math.floor((z+4)/8))*383;
      const top=Math.min(-24,foot-h);
      c.drawImage(bay,tx,0,1,432,x,top,stride,foot-top+1);
    }else{
      const end=Math.sign(dz),depth=(19-end*cam.z)/Math.abs(dz);
      const scale=19/depth;
      const uv=.5+end*(cam.x+depth*dx)*F/(19*v);
      const h=u*scale,top=HZ-h*.5+(cam.y-1.7)*H*.027*scale;
      const bottom=HZ+cam.y*F/depth;
      const ty=Math.min(1,(bottom-top)/h);
      c.drawImage(pic,sx+2+sat(uv)*(sw-5),sy+2,1,(sh-4)*ty,x,top,stride,h*ty+1);
    }
  }
  c.globalAlpha=1;
}

export function traverse(w,c,pic,i,sw,sh,relic){
  const {W,H,cam,time:t}=w,fp=w.camMode==='fp',narrow=Math.min(1,W/H);
  const travel=fp?1+.64*sat(cam.z/425):1;
  const v=Math.max(W*1.12,H*1.88)*travel,u=H*1.09*travel;
  const y=w.HZ-u*.50+(cam.y-1.7)*H*.027;
  c.save();c.imageSmoothingEnabled=true;
  if(w.camMode==='intro' && cam.yaw){
    c.fillStyle='#140910';c.fillRect(-24,-24,W+48,H+48);
    corridor(w,c,pic,i,sw,sh,v,u,y);
    c.fillStyle='rgba(7,2,11,.17)';c.fillRect(-24,-24,W+48,H*.5);
  }else{
    const x=(W-v)/2-v*.035*cam.x;
    c.drawImage(pic,(i%2)*sw+2,((i>>1)%2)*sh+2,sw-4,sh-4,x-1,y,v+2,u);
    c.fillStyle='rgba(7,2,11,.17)';c.fillRect(-24,-24,W+48,H+48);
    ground(w,c,pic,i,sw,sh);
  }
  w.lightAt(W/2-v*.035*cam.x,H*.31,.52+w.intensity*.25);
  c.globalCompositeOperation='lighter';c.globalAlpha=.14+.06*Math.sin(t*2.2)+.08*w.intensity;
  c.drawImage(w.redGlow,W/2-H*.33,H*.04,H*.66,H*.66);
  c.globalCompositeOperation='source-over';c.globalAlpha=1;
  if(!pier)pier=buttress();
  // Project several bays down both sides. The reverse aisle is visible during the orbit.
  const stride=8,first=Math.floor(cam.z/stride),pool=w.bays||(w.bays=[]),list=w.arcade||(w.arcade=[]);let n=0;
  for(let j=5;j>=(fp?0:-5);j--)for(let side=-1;side<=1;side+=2){
    const id=first+j,z=id*stride+4;
    const o=pool[n]||(pool[n]={}),p=w.projTo(o,side*(fp?4.35*narrow:4.35),0,z);
    if(!p||p.dz<1.3||p.x<-2.1*p.s||p.x>W+2.1*p.s||p.dz>39)continue;
    p.side=side;p.id=id;list[n++]=p;
  }
  list.length=n;if(!fp)list.sort((a,b)=>b.dz-a.dz);
  for(let j=0;j<n;j++){
    const p=list[j],s=p.s,sd=p.side,x=p.x,y=p.y,alpha=sat((39-p.dz)/22)*sat((p.dz-1.3)/1.6);
    const f=.94+.07*Math.sin(t*13+p.id*3+sd)+.035*Math.sin(27*t+p.id);
    const wid=s*(1.3+.8*narrow),tall=10.6*s;
    c.globalAlpha=alpha;c.imageSmoothingEnabled=true;
    if(y>tall)c.drawImage(pier,0,260,144,140,x-wid/2,-24,wid,y-tall+25);
    c.drawImage(pier,x-wid/2,y-tall,wid,tall);
    if((p.id&1)===0){
      c.save();c.translate(x-sd*s*.44,y-7.55*s);c.rotate(.036*Math.sin(t*2+p.id));
      relic(c,2,0,s*2.12,s*3.1,s*4.3);c.restore();
    }
    const bx=x-sd*.68*s*narrow;
    c.fillStyle='#0c0408c4';c.beginPath();c.ellipse(x,y,1.15*s,.22*s,0,0,Math.PI*2);c.fill();
    relic(c,1,bx,y-1.18*s,2.25*s,2.4*s);
    c.globalCompositeOperation='lighter';c.globalAlpha*=.6*f;
    c.drawImage(w.glow,bx-s*1.52,y-3.54*s,3.04*s,3.04*s);
    c.drawImage(w.glow,bx-.63*s,y-.75*s,1.26*s,2.22*s);
    c.globalCompositeOperation='source-over';
  }
  c.restore();return true;
}

export function orbitHunter(w,c,p,img){
  const turn=sat(1-w.camTh/Math.PI);
  const at=turn*11,a=Math.floor(at),d=at-a,b=Math.min(a+1,11);
  const h=p.s*(2.15+.009*Math.sin(w.time*5.9)),x=p.x-h*.5,y=p.y-h*.967;
  c.save();c.imageSmoothingEnabled=true;
  c.fillStyle='#030208bb';c.beginPath();c.ellipse(p.x,p.y,h*.41,h*.06,0,0,Math.PI*2);c.fill();
  const cell=img.width/4;
  const pose=k=>c.drawImage(img,k%4*cell,(k>>2)*cell,cell,cell,x,y,h,h);
  // Only overlap adjacent exposures in the centre of each angular interval.
  const f=sat((d-.22)/.56);
  if(f<1){c.globalAlpha=1-f*f;pose(a)}
  if(f>0){c.globalAlpha=1-(1-f)*(1-f);pose(b)}
  c.restore();
  w.playerFocus={y:(p.y-h*.58)/w.H,half:.32};
}
