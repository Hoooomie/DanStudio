/* Audio stays in the browser. The media element only receives object URLs made from a local File. */
export const presets=[
  ['原声',0,0,0],['人声靠前',-3,5,1],['温暖低频',5,0,-2],['清亮高频',-2,1,5],
];
export const bands=[['低频','lowshelf',180],['中频','peaking',1300],['高频','highshelf',5500]];
export const scenes=[['rain','窗边小雨'],['shore','远处海浪'],['needle','唱针沙沙']];
export const tone={ values:[0,0,0], dry:false, volume:70, muted:false, texture:35, ambience:'' };

let ctx, master, texture, stages, source, bed;
const ramp=(param,value)=>param.setTargetAtTime(value,ctx.currentTime,.025);
export function levels() {
  if (!ctx) return;
  ramp(master.gain,tone.muted?0:tone.volume/100);
  ramp(texture.gain,tone.texture/100);
  stages.forEach((filter,i)=>ramp(filter.gain,tone.dry?0:tone.values[i]));
}
export function startEngine(audio) {
  if(!ctx) {
    const Audio=window.AudioContext||window.webkitAudioContext;
    if (!Audio) return false;
    ctx=new Audio();
    master=ctx.createGain();
    texture=ctx.createGain();
    master.gain.value=0;
    texture.connect(master);
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-4;
    limiter.knee.value=4;
    limiter.ratio.value=12;
    limiter.attack.value=.003;
    limiter.release.value=.13;
    master.connect(limiter).connect(ctx.destination);
    stages=bands.map(([,type,freq])=>{
      const f=ctx.createBiquadFilter();
      f.type=type;
      f.frequency.value=freq;
      f.Q.value=.85;
      return f;
    });
    source=ctx.createMediaElementSource(audio);
    stages.reduce((before,filter)=>before.connect(filter),source).connect(master);
    levels();
  }
  if(ctx.state!=='running') ctx.resume().catch(()=>{});
  return true;
}
export function stopBed() {
  tone.ambience='';
  if(!bed) return;
  const {loop,filter,envelope}=bed;
  bed=null;
  ramp(envelope.gain,0);
  loop.onended=()=>{loop.disconnect();filter.disconnect();envelope.disconnect();};
  loop.stop(ctx.currentTime+.18);
}

// Procedural, unpitched textures. The two noise channels are independent.
export function startBed(id) {
  stopBed();
  if(!ctx||!scenes.some(([k])=>k===id)) return;
  const loop=ctx.createBufferSource();
  const filter=ctx.createBiquadFilter();
  const envelope=ctx.createGain();
  const rate=ctx.sampleRate;
  const length=Math.round(rate*12);
  const noise=ctx.createBuffer(2,length,rate);
  for (let channel=0;channel<2;channel++) {
    const samples=noise.getChannelData(channel);
    let brown=0, impulse=0;
    for (let i=0;i<length;i++) {
      const t=i/rate, white=Math.random()*2-1;
      brown=brown*.985+white*.084;
      if(id==='shore') {
        const swell=.54+.25*Math.sin(t*Math.PI/3)+.16*Math.cos(t*Math.PI/2);
        samples[i]=(.38*brown+.21*white)*swell;
      } else if(id==='rain') {
        if(Math.random()<42/rate) impulse=.16*Math.random();
        impulse*=.998;
        samples[i]=brown*.097+white*(.094+impulse);
      } else {
        if(Math.random()<13/rate) impulse=(Math.random()-.5)*.72;
        impulse*=.87;
        samples[i]=white*.035+brown*.029+impulse;
      }
      // Avoid a transient at the loop seam.
      samples[i]*=Math.min(1,i/240,(length-1-i)/240);
    }
  }
  loop.buffer=noise;
  loop.loop=true;
  filter.type='lowpass';
  filter.frequency.value={shore:1800,rain:5900,needle:4200}[id];
  filter.Q.value=.58;
  envelope.gain.value=0;
  loop.connect(filter).connect(envelope).connect(texture);
  loop.start();
  envelope.gain.linearRampToValueAtTime(1,ctx.currentTime+.28);
  bed={loop,filter,envelope};
  tone.ambience=id;
}

let reading=false,scheduled=null;
export async function measure(file,duration,ready) {
  const request={file,duration,ready};
  scheduled=request;
  if (reading) return;
  reading=true;
  try {
    while(scheduled) {
      // Decode only one local track at a time, and bound decoded memory on mobile.
      const {file,duration,ready}=scheduled;
      scheduled=null;
      if(!ctx || file.size>24*1024*1024 || !(duration>0&&duration<=660)) {ready(null);continue;}
      try {
        const data=await file.arrayBuffer();
        if(scheduled)continue;
        const buf=await ctx.decodeAudioData(data);
        if(scheduled)continue;
        const peaks=new Float32Array(360);
        const count=Math.min(buf.numberOfChannels,2);
        const channels=Array.from({length:count},(_,c)=>buf.getChannelData(c));
        const step=Math.max(1,Math.floor(buf.length/1000000));
        for(let i=0;i<buf.length;i+=step) {
          const bin=Math.floor(i*peaks.length/buf.length);
          for(const samples of channels) peaks[bin]=Math.max(peaks[bin],Math.abs(samples[i]));
        }
        ready(peaks);
      } catch { ready(null); }
    }
  } finally { reading=false; }
}
