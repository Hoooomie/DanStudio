import { refs, displayName, coverOf, pathOf, duration, moods, studioLink } from './catalog.js';
import { shelf, progress } from './shelf.js';

const paths = {
  heart:'M20.9 5.8a5.45 5.45 0 0 0-7.7 0L12 7l-1.2-1.2a5.45 5.45 0 0 0-7.7 7.7L12 22l8.9-8.5a5.45 5.45 0 0 0 0-7.7Z',
  note:'M9 17V5l11-2v12M9 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm11-2a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM9 9l11-2',
  disc:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5.5 12A6.5 6.5 0 0 1 12 5.5M18.5 12a6.5 6.5 0 0 1-6.5 6.5',
  phones:'M3 13v-1a9 9 0 1 1 18 0v1M3 13h3a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM21 13h-3a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2Z',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
  home:'m3 10 9-8 9 8v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z',
  list:'M3 5h13M3 12h9M3 19h7m9-3V7l3 1M19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  library:'M3 4v16M8 4v16M13 5v15M17 4l4 16',
  map:'M7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm15 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM7 6h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10',
  moon:'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  left:'M20 12H4m7-7-7 7 7 7',
  right:'M4 12h16m-7-7 7 7-7 7',
  chevron:'m9 6 6 6-6 6',
  up:'m6 15 6-6 6 6',
  down:'m6 9 6 6 6-6',
  open:'M6 18 18 6M6 6h12v12',
  plus:'M5 12h14M12 5v14',
  close:'M6 6l12 12M6 18 18 6',
  check:'m4 13 5 5L20 6',
  share:'M12 16V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',
  download:'M12 3v13m-5-5 5 5 5-5M3 16v5h18v-5',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  edit:'m4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-6 1Zm10-10 5 5M12 21h9',
  shuffle:'M3 6h2C12 6 12 18 19 18h2m-4-4 4 4-4 4M3 18h2q2 0 5-4m4-5q2-3 5-3h2m-4-4 4 4-4 4',
  tape:'M3 4h18a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM6 20l2-5h8l2 5M8 8a2 2 0 1 0 0 4h8a2 2 0 1 0 0-4ZM10 10a2 2 0 0 1-2 2m6-2a2 2 0 0 1 2-2',
  play:'M7 4v16l13-8Z',
  pause:'M8 5v14M16 5v14',
  next:'M4 5v14l11-7ZM19 5v14',
  prev:'M20 5v14L9 12ZM5 5v14',
  volume:'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8M19 5q7 7 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3ZM16 9l6 6m0-6-6 6',
  wave:'M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4',
  pin:'M6 3h12v18l-6-4-6 4Z',
  link:'M10 13a4 4 0 0 0 6 0l4-4a4.25 4.25 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4.25 4.25 0 0 0 6 6l2-2',
  star:'m12 2 3 6.5 7 .9-5.2 5 .9 7-5.7-3.5-5.7 3.5.9-7L2 9.4l7-.9Z',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6M12 7v.3',
  filter:'M3 6h6M13 6h8M9 4v4m-6 5h11m4 0h3m-7-2v4M3 20h3m4 0h11M6 18v4',
  loop:'M3 10V8q0-3 3-3h13l-3-3m3 3-3 3M21 14v2q0 3-3 3H5l3-3m-3 3 3 3',
  trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  spark:'M12 1Q12 12 23 12 12 12 12 23 12 12 1 12 12 12 12 1Z',
};
export const icon = (id, size=20, solid=false) =>
  `<svg class="icon icon-${id}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${solid?'currentColor':'none'}" stroke="currentColor" stroke-width="${id==='pause'?4:1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
const escapeMap={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c=>escapeMap[c]);
export const two = n => String(n).padStart(2,'0');
export const image = (a,cls='sleeve',lazy=true) =>
  `<img class="${cls}" src="${a.cover}" alt="${esc(a.name)} 封面" width="600" height="600" ${lazy?'loading="lazy"':'fetchpriority="high"'}>`;
export const ext = (url,label,cls='btn') =>
  `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label} ${icon('open',16)}</a>`;
export const toStudio = item => `<a href="${studioLink(item)}" data-studio class="btn outlined">${icon('wave')}合成混音台</a>`;
export const iconBtn=(action,id,label,symbol,attr='',cls='icon-btn') =>
  `<button class="${cls}" data-action="${action}" data-id="${esc(id)}" aria-label="${esc(label)}" title="${esc(label)}" ${attr}>${icon(symbol)}</button>`;
export const heading = (title, link='', label='查看全部') =>
  `<div class="section-head"><h2>${title}</h2>${link?`<a class="text-link" href="${link}">${label} ${icon('right',18)}</a>`:''}</div>`;
export const empty = (title,desc,action='') =>
  `<div class="empty">${icon('disc',40)}<h3>${esc(title)}</h3><p>${esc(desc)}</p>${action}</div>`;
export const back = (url,label)=>`<a class="crumb" href="${url}" data-back>${icon('left',17)} <span>${esc(label)}</span></a>`;

export function savedBtn(item,type='likes',compact=false) {
  const on=shelf[type].includes(item.id);
  const heart=type==='likes';
  const label=heart ? '收藏' : '想听';
  const tip=(on?'取消':'')+label+'《'+displayName(item)+'》';
  return `<button data-action="${type}" data-id="${item.id}" class="${compact?'icon-btn':'btn outlined'} save ${type}" aria-pressed="${on}" title="${esc(tip)}" aria-label="${esc(tip)}">${icon(heart?'heart':'pin',19,on)}${compact?'':`<span>${on?(heart?'已收藏':'想听'):label}</span>`}</button>`;
}
export function albumCard(a,{reason='',artist=true,button='likes'}={}) {
  return `<article class="album-item">
    <a href="${pathOf(a)}" class="album-link" aria-label="${esc(a.name+' · '+a.artist.name)}">
      <div class="jacket" style="--accent:${a.accent}">${image(a)}</div>
      <h3>${esc(a.name)}</h3><p>${esc(artist?a.artist.name:a.year+' · '+a.tracks.length+' 首')}</p>
    </a>
    ${savedBtn(a,button,true)}
    ${reason?`<small>${esc(reason)}</small>`:''}
  </article>`;
}
export const albumGrid=(records,cls='',button='likes') =>
  `<div class="album-grid ${cls}">${records.map(a=>albumCard(a,{button})).join('')}</div>`;
export function songLine(track,opts={}) {
  const {cover=false, number=track.n, controls='', minimal=false, marked=false}=opts;
  return `<div class="song-row ${marked?'marked':''}">
    <a class="song-main" href="${pathOf(track)}">
      ${cover?image(track.album):`<span class="song-no">${two(number)}</span>`}
      <span class="song-body"><strong>${esc(track.name)}${track.bonus?' · 加曲':''}</strong>
        ${(cover||track.others)?`<small>${esc([cover?track.artist.name:'',track.others?'与 '+track.others:'',cover?track.album.name:''].filter(Boolean).join(' · '))}</small>`:''}
      </span>
      ${marked?`<span class="pick">推荐</span>`:''}
      <span class="time">${duration(track.seconds)}</span>
    </a>
    <div class="song-actions">${controls || (minimal ? icon('chevron',16) : savedBtn(track,'likes',true)+iconBtn('add',track.id,'加入歌单 · '+displayName(track),'plus')+
      `<a href="${esc(track.url)}" target="_blank" rel="noopener noreferrer" class="icon-btn platform" title="在 ${sourceLabel(track)} 打开" aria-label="到音乐平台听 ${esc(displayName(track))}">${icon('open',18)}</a>`)}
    </div></div>`;
}
// Link only tracks that actually belong to this pressing. Keep the original notes intact.
export function guideText(album) {
  return album.summary.split(/(《[^》]+》)/g).map(part=>{
    const song=album.tracks.find(t=>part==='《'+t.name+'》');
    return song?`<a class="song-mention" href="${pathOf(song)}">${esc(part)}</a>`:esc(part);
  }).join('');
}

export function recordArt(a) {
  return `<div class="record-art" style="--accent:${a.accent}">
    <div class="pressing">
      <div class="disc-slot" aria-hidden="true">
        <div class="vinyl">
          <div class="label"><span>DanStudio</span><i></i><small>${a.year}</small></div>
        </div>
      </div>
      <div class="cover-object">${image(a,'sleeve',false)}</div>
    </div>
  </div>`;
}

export function routeCard(r,index) {
  const {count}=progress(r);
  const art=[...new Set(r.songs.map(t=>t.album))].slice(0,4);
  return `<a href="#/route/${r.id}" class="route-card" style="--ticket:${r.color}">
    <span class="route-art" aria-hidden="true">${art.map(a=>image(a)).join('')}</span>
    <div class="ticket-main">
      <h3>${r.title}</h3>
      <div class="route-meta"><span>Vol. ${two(index+1)}</span><span>${r.label}</span></div>
    </div>
    <p class="route-note">${esc(r.intro)}</p>
    <span class="ticket-time"><strong>${duration(r.seconds)}</strong>
      <small>${count?`已听 ${count} / ${r.songs.length}`:`${r.songs.length} 首`}</small>
    </span>
    ${icon('right',22)}
  </a>`;
}

export function sourceLabel(item) { return coverOf(item).source!==coverOf(item).url?'SoundCloud':'Apple Music'; }
export function logButton(item) {
  return `<button class="btn outlined" data-action="log" data-id="${item.id}">${icon('edit',17)}写听记</button>`;
}
export function moodTags(album) {
  return album.tags.map(k=>`<a class="tag" href="#/catalog?mood=${k}">${moods[k]}</a>`).join('');
}
export function tapeArt(ids) {
  const art=[...new Set(ids.map(id=>refs.get(id).album))].slice(0,4);
  return `<div class="tape-art ${art.length<4?'single':''}">${art.length?(art.length<4?image(art[0]):art.map(a=>image(a)).join('')):icon('tape',34)}</div>`;
}
