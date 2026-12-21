// Silhouettes traced in the 300 x 300 local space of each boss sprite.
// Each contour starts and ends on a joint. The third contour is the head.
export const cuts=[
 [ // Cantor
  '113 127 93 134 74 128 57 116 22 119 1 151 8 187 31 205 48 173 64 162 86 189 111 165',
  '206 148 223 155 245 144 282 155 292 186 276 221 251 210 256 191 225 186 206 177',
  '145 146 135 121 142 91 165 81 184 99 185 132 174 147',
  '114 213 103 244 106 266 94 299 153 299 139 251 142 213'],
 [
  '129 96 113 92 79 76 39 80 25 115 47 130 81 108 114 119',
  '192 112 217 123 256 132 283 140 299 172 270 180 250 165 223 145 200 143',
  '152 95 128 76 137 44 162 32 186 49 190 77 174 97'],
 [
  '131 98 103 103 80 116 52 88 28 87 1 122 1 178 31 191 58 160 93 144 112 174 126 147',
  '213 107 233 119 252 127 282 155 299 201 274 226 243 213 254 185 233 161 206 141',
  '142 104 125 73 130 42 146 29 149 1 173 1 182 36 196 49 190 91 173 111',
  '175 201 184 237 180 299 259 299 229 247 211 195'],
 [
  '68 109 39 119 14 144 2 204 33 223 58 185 63 154 94 137',
  '217 114 246 107 278 127 298 167 287 234 250 209 239 177 190 207 165 204 181 164 202 145',
  '133 124 110 93 121 60 150 44 179 60 191 95 166 127',
  '78 223 42 250 32 299 133 299 130 265 124 226'],
 [
  '87 103 66 106 49 128 24 175 3 186 0 296 49 282 85 201 70 178 105 134',
  '212 78 247 68 272 86 279 120 259 135 238 115 217 126',
  '145 89 129 64 136 38 161 27 186 43 188 73 173 91'],
 [
  '129 85 108 91 81 109 54 102 43 135 60 157 83 139 113 153 132 118',
  '205 107 220 131 259 145 293 173 273 193 245 172 225 169 192 135',
  '151 92 137 70 140 39 159 19 185 26 195 59 181 94'],
 [
  '104 114 81 106 57 123 30 117 6 150 20 210 46 218 54 165 81 188 89 154 113 139',
  '206 98 237 84 274 88 297 133 275 150 257 136 229 152 211 133',
  '135 87 114 54 123 18 152 1 182 21 198 54 176 92'],
 [
  '100 86 68 50 35 55 15 91 31 124 56 102 75 143 104 116',
  '197 84 214 63 255 42 289 62 296 98 287 144 264 116 248 124 213 109 197 125',
  '135 102 117 72 131 47 151 23 181 53 185 78 164 103'],
 [
  '113 88 81 51 51 45 35 67 80 86 113 120 132 124 145 109',
  '187 94 217 69 242 77 219 139 202 162 169 143',
  '140 92 134 63 154 43 170 53 181 86 165 98'],
 [
  '118 103 88 107 62 141 23 197 4 280 55 247 85 192 109 151 136 129',
  '193 103 218 98 245 105 281 120 292 158 274 186 251 155 212 185 198 151',
  '132 110 92 69 55 25 59 0 112 41 143 54 177 58 228 3 242 18 193 85 177 110',
  '111 185 92 224 89 299 148 299 147 238 155 177'],
 [
  '116 104 95 91 86 31 144 2 56 4 14 35 1 113 47 68 60 92 47 121 71 151 99 151 128 135',
  '211 105 243 90 287 113 299 182 265 211 247 167 208 183 195 159',
  '139 131 122 101 135 68 162 50 185 70 185 103 163 139',
  '114 214 88 243 80 299 192 299 174 219'],
 [
  '110 96 79 112 54 151 7 203 1 298 44 280 84 219 101 173 132 128',
  '213 105 256 101 287 131 299 181 281 205 248 164 205 184 191 144',
  '143 112 124 81 141 43 160 11 184 53 187 90 169 116',
  '119 211 101 254 93 299 177 299 155 218'],
 [
  '135 79 107 78 88 86 61 104 56 141 80 155 93 122 119 139 124 110 140 105',
  '201 97 219 115 245 151 250 183 220 181 200 149 185 121',
  '154 103 140 77 150 54 171 43 198 63 184 96 172 107',
  '126 176 118 247 117 299 164 299 147 246 159 175'],
 [
  '139 95 118 107 88 104 73 122 83 147 115 135 145 118',
  '184 84 216 70 230 43 262 22 290 51 267 101 248 83 222 100 192 105',
  '155 86 127 48 108 10 151 27 183 0 205 37 184 84 175 91',
  '126 206 115 267 122 299 148 299 151 249 158 203'],
 [
  '137 84 111 96 90 110 67 151 98 160 122 133 145 106',
  '193 103 229 104 245 145 240 176 222 142 190 125',
  '151 94 127 73 124 49 144 26 181 35 198 64 175 94',
  '154 183 175 244 169 299 210 299 196 241 178 174'],
 [
  '115 79 85 85 60 113 32 148 1 290 42 242 77 164 106 127 132 117',
  '207 86 222 52 246 42 295 77 284 142 245 156 203 133',
  '147 94 129 65 128 18 172 0 187 36 179 91 165 97',
  '97 173 64 237 57 299 128 299 138 226 148 175'],
 [
  '111 91 58 79 27 95 4 171 31 202 74 175 107 189 126 143',
  '231 115 269 131 298 178 285 235 254 215 230 188 208 148',
  '148 101 118 65 128 29 155 7 193 28 202 72 180 110',
  '167 184 160 230 166 299 255 299 231 250 213 174'],
 [
  '117 98 93 109 57 112 34 141 52 160 82 146 100 132 124 129',
  '198 106 222 104 254 96 274 129 251 153 226 138 195 132',
  '142 116 134 66 154 12 182 50 178 87 165 117'],
 [
  '116 103 80 123 56 147 2 297 31 272 85 194 109 144 135 134',
  '194 76 218 53 260 51 296 80 283 125 253 112 236 127 209 105 192 115',
  '147 86 125 43 146 3 179 0 189 51 174 85',
  '183 194 187 245 188 297 259 297 217 193'],
 [
  '126 89 95 76 132 18 31 78 26 103 49 139 96 120 119 114',
  '209 128 239 112 272 110 294 147 288 191 254 186 208 167',
  '147 120 109 73 128 34 140 63 176 63 197 33 199 75 172 122',
  '174 207 166 260 169 299 223 299 209 212']
];

function surface(w,h){
  const a=document.createElement('canvas');a.width=w;a.height=h;return a;
}
// The active boss alone is prepared, once, before the fight.
export function carve(image,index){
  const body=surface(300,300),base=body.getContext('2d');
  base.drawImage(image,0,0,300,300);
  const limbs=cuts[index].map((outline,i)=>{
    const v=outline.split(' ').map(Number),n=v.length;
    const jointX=(v[0]+v[n-2])/2,jointY=(v[1]+v[n-1])/2;
    const dx=v[0]-v[n-2],dy=v[1]-v[n-1],width=Math.sqrt(dx*dx+dy*dy);
    const path=new Path2D();path.moveTo(v[0],v[1]);
    let x0=300,x1=0,y0=300,y1=0;
    for(let j=0;j<n;j+=2){
      x0=Math.min(x0,v[j]);x1=Math.max(x1,v[j]);
      y0=Math.min(y0,v[j+1]);y1=Math.max(y1,v[j+1]);path.lineTo(v[j],v[j+1]);
    }
    for(let j=1;j<10;j++){
      const notch=Math.sin(j*8.2+i)*.13;
      path.lineTo(v[n-2]+dx*j/10-dy*notch,v[n-1]+dy*j/10+dx*notch);
    }
    path.closePath();
    const tile=surface(x1-x0+36,y1-y0+36),g=tile.getContext('2d');
    const x=(x0+x1)/2,y=(y0+y1)/2;
    g.translate(18-x0,18-y0);g.save();g.clip(path);g.drawImage(body,0,0);g.restore();
    base.save();base.globalCompositeOperation='destination-out';base.fill(path);base.restore();
    // Ragged cut edge and a sliver of exposed bone. Both rotate with the piece.
    g.translate(jointX,jointY);g.rotate(Math.atan2(dy,dx));
    if(dx*(y-jointY)-dy*(x-jointX)<0)g.scale(1,-1);
    g.scale(Math.min(1.45,width/29),Math.min(1.2,width/29));
    const cut=(col,pts)=>{g.fillStyle=col;g.fill(new Path2D(pts))};
    cut('#480511','M-16 3L-14 -3L-9 -6L-7 0L-2 -7L2 -3L9 -6L14 -3L16 6L8 9L6 6L1 11L-6 5L-14 7Z');
    cut('#cb0616','M-14 2L-8 -4L-6 2L2 -4L5 1L13 -3L11 3L5 5L-3 3L-6 5Z');
    cut('#ffd59c','M-3 2L-4 -7L-2 -12L0 -8L3 -10L2 1Z');
    cut('#ff4952','M-13 1L-7 0L-12 3ZM5 1L9 -1L8 2Z');
    return {tile,x,y,jointX,jointY,side:i===0?-1:i===1?1:i===2?0:Math.sign(x-150)};
  });
  return {body,limbs};
}

export function scatter(w,b,parts,h,lift){
  if(!parts)return;
  const mul=h/300, rage=b.execution?.rage,sign=w.sceneIndex%2?1:-1;
  const strength=rage?1.17:1;
  for(let i=0;i<parts.limbs.length;i++){
    const piece=parts.limbs[i],side=piece.side;
    const x=b.x+(piece.x-150)*mul,y=lift+(300-piece.y)*mul,z=w.railZ+b.dz;
    const rate=1+((w.sceneIndex*3+i*7)%5)*.05;
    const d={piece,mul,x,y,z,r:Math.min(piece.tile.width,piece.tile.height)*mul*.65,
      vx:(i===2?sign*1.25:i===3?side*2.1:side*4.75)*rate*strength,
      vy:(i===2?5.4:i===3?2:i===1?3.4:4.15)*strength,
      vz:i===2?-2.4:i===1?-1.3:.5,rot:0,vr:(side||sign)*rate*(i===2?4:6),
      bleed:0,life:2.25,t:0};
    w.debris.push(d);
    w.bloodBurst(b.x+(piece.jointX-150)*mul,lift+(300-piece.jointY)*mul,z-.25,16,side,1.18);
  }
}

export function trail(w,d,dt){
  if(d.y<=d.r*.5){
    if(!d.bled){
      d.bled=true;
      w.decalAt(d.x,d.z,1.28);
      w.bloodBurst(d.x,.14,d.z,10,Math.sign(d.vx),.65);
    }
    return;
  }
  if(d.bled||d.t>1.3)return;
  d.bleed-=dt;
  if(d.bleed>0)return;
  d.bleed=.038;
  const p=d.piece,c=Math.cos(d.rot),s=Math.sin(d.rot);
  const u=(p.jointX-p.x)*d.mul,v=(p.jointY-p.y)*d.mul;
  const x=d.x+u*c-v*s,y=d.y-u*s-v*c;
  w.drop(x,y,d.z-.1,d.vx*.39,d.vy*.31,d.vz,.074,.63);
  w.drop(x,y,d.z-.1,d.vx*.09+s,d.vy*.19+c,d.vz,.042,.46);
}
export function drawLimb(c,d,p,alpha){
  const tile=d.piece.tile,scale=p.s*d.mul;
  c.save();c.translate(p.x,p.y);c.rotate(d.rot);
  c.imageSmoothingEnabled=false;c.globalAlpha=alpha;
  c.drawImage(tile,-tile.width*scale/2,-tile.height*scale/2,tile.width*scale,tile.height*scale);
  c.restore();
}
