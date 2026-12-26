// Human-readable percentages and channel flags. Do not include search terms or playback state.
const ranges={reverb:[0,100],cutoff:[280,4200],noise:[0,100],gain:[0,100]};
export function encodePreset(params,mix,count) {
  const knobs=Object.keys(ranges).map(k=>params[k]).join('.');
  const channels=Array.from({length:count},(_,i)=>
    String(mix.levels[i])+(mix.muted.has(i)?'m':mix.soloed.has(i)?'s':'')).join('.');
  return knobs+'-'+channels;
}
export function readPreset(value,count) {
  if(!value||value.length>100)return null;
  const [knobs,flags,...other]=value.split('-');
  if(!knobs||!flags||other.length)return null;
  const list=knobs.split('.');
  if(list.length!==Object.keys(ranges).length)return null;
  const params={};
  for(const [i,[name,[min,max]]] of Object.entries(ranges).entries()) {
    const str=list[i];
    if(!/^\d{1,4}$/.test(str)||Number(str)<min||Number(str)>max)return null;
    params[name]=Number(str);
  }
  const parts=flags.split('.');
  if(parts.length!==count)return null;
  const mix={levels:{},muted:new Set(),soloed:new Set()};
  for(const [i,channel] of parts.entries()){
    const parts=channel.match(/^(\d{1,3})([ms]?)$/);
    if(!parts||Number(parts[1])>100)return null;
    mix.levels[i]=Number(parts[1]);
    if(parts[2]==='m')mix.muted.add(i);
    if(parts[2]==='s')mix.soloed.add(i);
  }
  return {params,mix};
}
