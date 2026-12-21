// Independent of chart tempo and playback speed. Fractions are health remaining.
export function pulseAt(hp) {
  if (!(hp>0 && hp<.5)) return null;
  const u=Math.min(1,(.5-hp)/.4);
  return {bpm:72+86*u, gain:.175+.77*u, music:.96-.44*u, gap:.185-.065*u};
}

// Two distinct valve closures. A pitched body, soft membrane noise and
// saturated overtones around 180–400 Hz keep the pulse audible on small speakers.
export function heartSounds(c) {
  return [0,1].map(i=>{
    const sr=c.sampleRate, b=c.createBuffer(1,Math.ceil(sr*.28),sr), a=b.getChannelData(0);
    let phase=0, hiss=0, seed=7827+i;
    for(let n=0;n<a.length;n++){
      const t=n/sr, attack=1-Math.exp(-510*t);
      phase+=Math.PI*2*((i?74:60)+(i?52:62)*Math.exp(-30*t))/sr;
      seed=(1664525*seed+1013904223)>>>0;
      hiss+=Math.min(1,6100/sr)*(2*seed/4294967296-1-hiss);
      const body=Math.sin(phase)+.48*Math.sin(phase*2.02)+.34*Math.sin(phase*3.07)+.15*Math.sin(phase*4.15);
      const valve=(hiss*2+.34*Math.sin(phase*5.02))*Math.exp(-64*t);
      a[n]=Math.tanh(1.26*attack*(body*Math.exp(-(i?23:17)*t)+valve))*Math.min(1,(a.length-n)/(sr*.02));
    }
    return b;
  });
}
