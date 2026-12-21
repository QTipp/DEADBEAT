// Fixed muzzle and Rampage effects, baked once for both revolvers.
const muzzle = {
  L: { core: '255,190,90', glow: '255,150,60' }, R: { core: '255,230,200', glow: '255,150,60' }
};
export const FLASH_FRAMES = 4;
const FLASH_PX = 64, FLASH_R = 1.45; // frame size; the frame spans ±FLASH_R flash radii

function rnd(seed) { let r = seed; return () => (r = (r * 9301 + 49297) % 233280) / 233280; }
// One flash frame. In the frame, one flash radius is FLASH_PX / 2 / FLASH_R pixels and the muzzle sits at the centre.
function flashFrame(st, side, f) {
  const cv = document.createElement('canvas'); cv.width = cv.height = FLASH_PX;
  const x = cv.getContext('2d'), c0 = FLASH_PX / 2, u = FLASH_PX / 2 / FLASH_R, P = st[side], R = rnd(311 + f * 97 + (side === 'L' ? 0 : 5));
  x.globalCompositeOperation = 'lighter';
  const g = x.createRadialGradient(c0, c0, 0, c0, c0, u);
  g.addColorStop(0, `rgba(${P.glow},0.9)`); g.addColorStop(0.4, `rgba(${P.glow},0.35)`); g.addColorStop(1, `rgba(${P.glow},0)`);
  x.fillStyle = g; x.fillRect(0, 0, FLASH_PX, FLASH_PX);
  x.fillStyle = `rgb(${P.core})`; x.beginPath();
  {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, rr = i % 2 ? 0.35 : 0.8 + R() * 0.5;
      x.lineTo(c0 + Math.cos(a) * rr * 0.6 * u, c0 + Math.sin(a) * rr * 0.8 * u - (i % 2 ? 0 : 0.3 * u * Math.max(0, -Math.sin(a))));
    }
    x.fill();
  }
  return cv;
}
let flashes;
export function muzzleFrames(){
  if(flashes)return flashes;
  const st=muzzle,out={L:[],R:[],span:FLASH_R};
  for (const side of ['L', 'R']) for (let f = 0; f < FLASH_FRAMES; f++) out[side].push(flashFrame(st, side, f));
  flashes=out;
  return out;
}

export const flame = { fire: ['255,120,20', '255,240,170', '255,170,40', '255,70,0', '140,0,0'], bolt: ['120,160,255', '235,245,255'], ember: '255,170,60' };
let fire;
export function fireFrames(){
  if(fire)return fire;
  const S=flame, [base, hot, mid, top, tip] = S.fire, F = [];
  for (let f = 0; f < 6; f++) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const x = cv.getContext('2d');
    x.globalCompositeOperation = 'lighter';
    const g0 = x.createLinearGradient(0, 160, 0, 0); g0.addColorStop(0, `rgba(${base},0.9)`); g0.addColorStop(0.35, `rgba(${top},0.35)`); g0.addColorStop(1, `rgba(${tip},0)`);
    x.fillStyle = g0; x.fillRect(0, 0, 512, 160);
    let r = 1234 + f * 77; const rr = () => (r = (r * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 34; i++) {
      const bx = (i / 34) * 512 + rr() * 10, w = 9 + rr() * 12, len = 60 + rr() * 95, sway = (rr() - 0.5) * 26, isHot = rr() < 0.35;
      const g = x.createLinearGradient(0, 160, 0, 160 - len);
      g.addColorStop(0, isHot ? `rgba(${hot},0.95)` : `rgba(${mid},0.9)`); g.addColorStop(0.45, `rgba(${top},0.6)`); g.addColorStop(1, `rgba(${tip},0)`);
      x.fillStyle = g; x.beginPath(); x.moveTo(bx - w, 160);
      x.quadraticCurveTo(bx - w * 0.3 + sway, 160 - len * 0.5, bx + sway * 1.6, 160 - len);
      x.quadraticCurveTo(bx + w * 0.3 + sway, 160 - len * 0.5, bx + w, 160); x.fill();
    }
    F.push(cv);
  }
  F.style = { bolt: S.bolt.map((c) => `rgb(${c})`), ember: `rgb(${S.ember})`, line: 'rgb(255,235,210)' };
  fire=F;
  return F;
}
