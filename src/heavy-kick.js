// DEADBEAT • Heavy Kick. One packed, transparent 5 × 5 sheet per hand.
// Ivory flash, tracer, bob, dodge and illumination still belong to the game.
const art = {};
if (typeof Image !== 'undefined') {
  for (const side of ['L','R']) {
    const im = new Image();
    im.onload = () => {
      if (im.naturalWidth !== 1600 || im.naturalHeight !== 1280) return;
      art[side] = im;
      // Decode each sheet once, off the main thread, so a mission's first shot doesn't stall on it (about 50 ms on a phone).
      if (typeof createImageBitmap === 'function') createImageBitmap(im).then((bm) => { art[side] = bm; }).catch(() => {});
    };
    im.src = new URL('../art/heavy-' + side + '.webp?v=1', import.meta.url).href;
  }
}

// Muzzle in the wrist coordinate system, measured on each projected pose.
const tip = [[-163.475, -141.872], [-163.47, -141.867], [-164.434, -142.533], [-165.082, -142.736], [-165.389, -142.628], [-165.375, -142.33], [-165.09, -141.937], [-164.608, -141.518], [-164.014, -141.124], [-163.392, -140.787], [-162.816, -140.526], [-162.342, -140.35], [-162.002, -140.26], [-161.809, -140.252], [-161.758, -140.317], [-161.829, -140.444], [-161.995, -140.617], [-162.226, -140.824], [-162.493, -141.048], [-162.771, -141.276], [-163.038, -141.495], [-163.28, -141.695], [-163.486, -141.869], [-163.652, -142.011], [-163.775, -142.119]];
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
function pulse(t,peak) {
  const a=t/peak;
  return a*Math.exp(1-a);
}
function spring(t,peak,damping) {
  const w=Math.atan(1/damping), a=t*w/peak;
  return Math.exp(damping*(w-a))*Math.sin(a)/Math.sin(w);
}

export function resetHeavy(g) {
  g.heavy = {age:1, speed:1, both:false, carry:0, amplitude:1, frame:0,
             rotation:0, x:0, y:0, zoom:1, restKick:0};
}
export function fireHeavy(g,both,interval=0) {
  if (!g.heavy) resetHeavy(g);
  const h=g.heavy;
  // Use the shot clock, never a timer or a lock on the next input.
  // A hold uses shorter cycles, and the hammer falls again on every tick.
  const rapid=interval>0 || h.age<.19;
  const cycle=interval>0 ? interval : (rapid ? h.age : .23);
  h.speed=rapid ? clamp(.235/Math.max(.055,cycle),1,4.2) : 1;
  h.carry=clamp(h.rotation,-.06,.40);
  h.amplitude=clamp(1-h.carry*.94,.55,1) * (interval>0 ? .74 : 1);
  h.age=0;
  h.both=both;
  stepHeavy(g,0);
}
export function stepHeavy(g,dt) {
  const h=g.heavy;
  if (!h) return;
  h.restKick=g.kick;
  if (h.age>=.65) return;
  h.age+=dt;
  const t=h.age, k=t*h.speed;
  // Frame 0 is ready to fire. Frames 1–24 contain the cylinder, hammer
  // and relative forearm flex. The wrist moves continuously between poses.
  h.frame=k>=.392 ? 0 : 1+Math.min(23, Math.round(k*60));
  const u=t*Math.min(2.25,h.speed);
  const p=spring(u,.068,.595), q=spring(u,.089,.71);
  const a=h.amplitude*clamp((.65-u)/.16,0,1);
  const carry=h.carry*Math.exp(-u/.053);
  h.rotation=.56*p*a*(h.both?1.035:1)+carry;
  h.x=(13*q+8*pulse(u,.026))*a+26*carry;
  h.y=(16*pulse(u,.027)-48*q)*a-62*carry;
  h.zoom=1+.226*pulse(u,.053)*a+.31*carry;
}

// Return false during loading or in a stripped-down build so the existing
// drawPiece path (and its sprite fallback) remains available.
// Before a song: draw each sheet once, nearly invisibly in a corner, so the canvas has it ready for the first real frame.
export function warmHeavy(c) {
  if (!c || !art.L || !art.R) return;
  c.save(); c.globalAlpha = 0.004;
  for (const side of ['L','R']) c.drawImage(art[side], 0, 0, 320, 256, 0, 0, 4, 3);
  c.restore();
}

export function drawHeavy(w,c,side,s,g,beat) {
  const sheet=art[side], h=g.heavy;
  if (!sheet || !h || !art.L || !art.R) return false;
  const W=w.W,H=w.H;
  const a=Math.min(.408*W,.89*H), b=Math.min(.55*H,.405*W);
  const bob=Math.sin(w.railZ*1.98+s*.55)*.009*H+beat*H*.005;
  const f=h.frame;
  const delta=g.kick-h.restKick; // signed dodge flinch, excluding legacy shot motion
  const x=W*.5+Math.sin(w.railZ*.99)*H*.009+s*(Math.min(.16*W,.37*H)+a*.49755+h.x*H/450);
  const y=H-.24645*b+bob+(1-w.gunRaise)*H*.72+h.y*H/450;
  c.save();
  c.translate(x,y);
  c.scale(s*a/326.4,b/247.5);
  c.rotate(h.rotation+.275*delta);
  c.scale(h.zoom,h.zoom);
  c.imageSmoothingEnabled=true;
  c.drawImage(sheet,(f%5)*320,Math.floor(f/5)*256,320,256,-200,-190,400,320);
  const [tx,ty]=tip[f];
  w.drawTrace(c,g,tx,ty,side);
  if (g.flash>0) {
    const F=w.flashFr, fr=F[side][g.shot%F[side].length];
    const r=247.5*(.25+.31*g.flash)*F.span;
    c.globalCompositeOperation='lighter';
    c.globalAlpha=g.flash;
    c.drawImage(w.glow,tx-r*1.6,ty-r*1.6,r*3.2,r*3.2);
    c.drawImage(fr,tx-r,ty-r,r*2,r*2);
    c.fillStyle='#ffebaf';
    c.beginPath(); c.moveTo(tx,ty-11.63); c.lineTo(tx-.6*r,ty-.41*r);
    c.lineTo(tx,ty+9.9); c.fill();
  }
  c.restore();
  return true;
}
