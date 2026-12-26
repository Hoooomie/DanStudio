import { songs, refs, moods, fold, duration } from './catalog.js';

export const budgets=[10,15,20,30,45,60];
export const durationOf=items=>items.reduce((seconds,t)=>seconds+t.seconds,0);

// A 0/1 knapsack over seconds, with a small tie-break for variety and listening intent.
// No recommendation ever requires a network request or sends listening history elsewhere.
export function fillTape({minutes=20,mood='',prefer=true,fresh=false,pins=[],previous=[],shelf,random=Math.random}) {
  if(!budgets.includes(minutes)||(mood&&!Object.hasOwn(moods,mood)))throw new Error('请选择可用的时长和听感。');
  const fixed=[...new Set(pins)].map(id=>refs.get(id)).filter(t=>t?.album);
  const capacity=minutes*60-durationOf(fixed);
  if(capacity<0)throw new Error('已保留的曲目超过这个时长。先取消几个保留，或把时长调长。');
  if(fixed.length>=40||capacity<100)return fixed;
  const old=new Set(previous);
  const saved=new Set(shelf.later);
  const heard=new Set([...shelf.logs.map(l=>l.ref),...shelf.checked.map(s=>s.split('/')[1])]);
  const titles=new Set(fixed.map(t=>fold(t.name)));
  const eligible=songs.filter(s=>s.seconds>=100 && s.seconds<=capacity && !titles.has(fold(s.name)) &&
    (!mood||s.album.tags.includes(mood)) && !(fresh&&(heard.has(s.id)||heard.has(s.album.id))));
  const candidates=eligible.map(t=>{
    const wanted=prefer&&(saved.has(t.id)||saved.has(t.album.id));
    const weight=.28+random()*.67+(t.prompt ? .34:0)+(wanted?2.1:0)-(old.has(t.id)?2:0);
    return {t,weight};
  }).sort((a,b)=>b.weight-a.weight);
  const byArtist=new Map(),byRecord=new Map();
  function mark(t) {
    byArtist.set(t.artist,(byArtist.get(t.artist)||0)+1);
    byRecord.set(t.album,(byRecord.get(t.album)||0)+1);
  }
  fixed.forEach(mark);
  const choices=[];
  const best=new Float64Array(capacity+1).fill(-Infinity);
  const counts=new Uint8Array(capacity+1);
  best[0]=0;
  for(const {t,weight} of candidates) {
    const title=fold(t.name);
    if(titles.has(title))continue;
    titles.add(title);
    const cost=.85*Math.log2(1+(byArtist.get(t.artist)||0))+1.45*Math.log2(1+(byRecord.get(t.album)||0));
    mark(t);
    const quality=(weight-cost)*t.seconds/200;
    const chosen=new Uint8Array(capacity+1);
    for(let k=capacity;k>=t.seconds;k--) {
      const prev=k-t.seconds;
      if(counts[prev]+fixed.length>=40)continue;
      const score=best[prev]+quality;
      if(score>best[k]) {
        best[k]=score;
        counts[k]=counts[prev]+1;
        chosen[k]=1;
      }
    }
    choices.push({t,chosen});
  }
  let amount=capacity;
  while(amount>0&&!Number.isFinite(best[amount]))amount--;
  const minAmount=Math.max(1,amount-15);
  for(let i=amount-1;i>=minAmount;i--) {
    if(best[i]-.1*(amount-i)>best[amount])amount=i;
  }
  const selected=[];
  for(let i=choices.length-1;i>=0&&amount;i--) {
    const {t,chosen}=choices[i];
    if(chosen[amount]) {selected.unshift(t);amount-=t.seconds;}
  }
  const order=[...fixed];
  while(selected.length) {
    const last=order.at(-1);
    const next=last?selected.findIndex(t=>t.artist!==last.artist):-1;
    order.push(...selected.splice(Math.max(0,next),1));
  }
  return order;
}

export function buildSession(params,shelf) {
  const source=refs.get(params.get('from'));
  const track=source?.album?source:source?.tracks?.[source.lead-1];
  const target=Number(params.get('minutes'));
  const mood=params.get('mood');
  const session={
    minutes:Math.max(track?.seconds>600?15:10,budgets.includes(target)?target:20),
    mood:Object.hasOwn(moods,mood)?mood:'',
    pins:track?[track.id]:[],prefer:true,fresh:false,tracks:[],turn:0,
  };
  return choose(session,{},shelf);
}
export function choose(session,options,shelf) {
  const next={...session,...options};
  const tracks=fillTape({...next,previous:session.tracks.map(t=>t.id),shelf});
  return {...next,tracks,turn:session.turn+1};
}
export function mixSummary(session) {
  return {songs:session.tracks.map(t=>t.id),name:(moods[session.mood]||'随心听')+' · '+duration(durationOf(session.tracks))};
}
