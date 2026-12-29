import {
  albums, artistList, artistById, songs, singleTracks, displayName, refs, moods, routes, routeById, vault,
  pathOf, coverOf, inStudio, timeLabel, duration, nextRecords, search, asSongs, readTape,
} from './catalog.js';
import { shelf, progress, temporary } from './shelf.js';
import {
  icon, iconBtn, image, esc, two, ext, heading, empty, back, savedBtn, albumCard, albumGrid,
  songLine, recordArt, guideText, routeCard, logButton, moodTags, tapeArt, toStudio, sourceLabel,
} from './ui.js';

import { journal } from './journal.js';
import { cueControl } from './cueview.js';
import { shortCut } from './mixview.js';

export const picks = ['freudian','blonde','isolation','ctrl','lahai','rose','taketime','gemini'].map(id=>refs.get(id));
const rackOrder = ['blonde','ctrl','redmoon','process','sonder','gemini','mother','sos','alpha','her','hive','taketime','fin'];
const catalogOrder = [...rackOrder.map(key=>refs.get(key)),...albums.filter(a=>!rackOrder.includes(a.id))];
const nav = [
  ['', '发现','home'],['catalog','唱片库','disc'],['routes','导听路线','map'],
  ['collection','我的唱片柜','heart'],['room','听音室','phones'],
];
export function masthead(page) {
  const active = {song:'catalog',album:'catalog',artist:'catalog',vault:'catalog',route:'routes',mixtape:'routes',mix:'collection',tape:'collection'}[page] ?? page;
  const night=document.documentElement.dataset.theme==='night';
  const links=nav.map(([key,label,symbol])=>`<a class="nav-${key||'home'}" href="#/${key}" ${active===key?'aria-current="page"':''}>${icon(symbol,22)} <span>${label}</span></a>`);
  return `<div class="wrap mast">
    <a href="#/" class="wordmark" aria-label="DanStudio 首页"><img src="./favicon.svg" width="48" height="48" alt="">DanStudio</a>
    <nav class="main-nav" aria-label="主导航">${links.join('')}</nav>
    <div class="utilities">
      <button class="search-launch" data-action="search" aria-label="搜索歌曲、专辑和音乐人" aria-keyshortcuts="Control+k Meta+k">${icon('search',19)}<span>搜索唱片、歌曲</span><kbd>/</kbd></button>
      ${iconBtn('theme','',night?'切换日间模式':'切换夜间模式',night?'sun':'moon')}
      <a class="desk-room btn" href="#/room">${icon('phones',18)}听音室</a>
    </div>
  </div>${temporary?'<p class="temp-banner">浏览器无法读取本机存储。当前收藏仅在本次访问中有效，离开前请导出备份。</p>':''}`;
}
export const notFound = () => empty('这张唱片暂时找不到','链接可能不完整。试试按专辑名或歌手名搜索。','<a class="btn" href="#/catalog">浏览唱片库</a>');
export const moodBar=(current,action='shelfMood') =>
  `<div class="options" aria-label="按听感筛选">${Object.entries({'':action==='shelfMood'?'精选':'全部',...moods}).map(([id,label])=>`<button class="choice" data-action="${action}" data-id="${id}" aria-pressed="${id===current}">${label}</button>`).join('')}</div>`;
const shareBtn=(id,what='')=>iconBtn('share',id,'分享'+what,'share');
const shuffleButton=(action='random',label='抽一张')=>`<button class="text-link" data-action="${action}">${icon('shuffle',18)}${label}</button>`;

export function pickText(album) {
  return `<div class="pick-copy"><h1 class="hero-title ${album.name.length>12?'long':album.name.length>8?'mid':''}">${esc(album.name)}</h1>
    <div class="credits">
      <a class="hero-artist" href="#/artist/${album.artist.id}">${esc(album.artist.name)}</a>
      <span class="record-facts"><span>${album.year}</span><span>${album.tracks.length} 首</span><span>${duration(album.seconds)}</span></span>
    </div>
    <p class="intro">${guideText(album)}</p>
  </div>`;
}

function hero(album) {
  const index=picks.indexOf(album);
  return `<section class="hero" id="spotlight" aria-label="店主推荐" style="--accent:${album.accent}">
    <div class="hero-text">
      ${pickText(album)}
      <div class="actions">
        <a class="btn main-btn" href="${pathOf(album)}">${icon('disc',22)}打开专辑</a>
        ${savedBtn(album)}
        <a class="text-link mix-link" href="./studio.html?album=${album.id}" data-studio ${inStudio(album)?'':'hidden'}>${icon('wave',18)}混音台</a>
      </div>
    </div>
    <a class="showcase" href="${pathOf(album)}" aria-label="打开 ${esc(album.name)}" draggable="false"
      aria-describedby="turnHint" aria-keyshortcuts="ArrowLeft ArrowRight">${recordArt(album)}</a>
    <span id="turnHint" class="sr-only">横向拖动或用左右方向键切换推荐</span>
    <div class="hero-controls" role="group" aria-label="切换店主推荐">
      ${iconBtn('pick','prev','上一张推荐','left','','round')}
      <div class="pick-strip" role="group" aria-label="按专辑选推荐">
        ${picks.map((a,i)=>`<button aria-label="推荐 ${i+1}，${esc(a.name)}" title="${esc(a.name+' / '+a.artist.name)}"
          data-action="pick" data-id="${i}" aria-pressed="${i===index}" tabindex="${i===index?0:-1}">
          <img alt="" src="${a.cover}" width="64" height="64" draggable="false">
        </button>`).join('')}
      </div>
      ${iconBtn('pick','next','下一张推荐','right','','round')}
      <span class="sr-only" role="status" aria-atomic="true" id="pickStatus">${esc(album.name)}，${index+1} / ${picks.length}</span>
    </div>
  </section>`;
}

export function shelfStrip(mood) {
  const selection=catalogOrder.filter(a=>!mood||a.tags.includes(mood)).slice(0,6);
  return `<section class="block shelf-strip" id="moodShelf">
    <div class="rack-head">
      <h2>现在想听什么？</h2>${moodBar(mood)}
      <div class="rack-links">${shuffleButton()}
        <a class="text-link" href="#/catalog${mood?'?mood='+mood:''}">全部唱片 ${icon('chevron',16)}</a>
      </div>
    </div>
    ${albumGrid(selection,'six')}
  </section>`;
}

export function home({pick,mood}) {
  const inProgress=routes.find(r=>{const p=progress(r);return p.count && p.next>=0;});
  const featured=[...new Set([inProgress, routes[0],routes[1],routes[2]].filter(Boolean))].slice(0,3);
  return `${hero(pick)}
  ${shelfStrip(mood)}
  <section class="block listening-index">
    ${heading('跟一条线索听歌','#/routes','全部路线')}
    <div class="tickets">${featured.map(r=>routeCard(r,routes.indexOf(r))).join('')}</div>
    ${shortCut()}
  </section>
  <section class="block side-b">
    <div>
      <h2>翻到唱片的 B 面</h2>
      <p>走进 Daniel Caesar 混音台。沿时间轴读制作名单，查找采样线索，用合成声部试试混响和独奏。</p>
      <a class="btn" data-studio href="./studio.html">打开混音台 ${icon('right')}</a>
      <a class="text-link" href="#/vault">单曲与未收录 ${icon('chevron',15)}</a>
    </div>
    <a href="./studio.html" data-studio aria-label="前往 Daniel Caesar 合成混音台" class="console-art" aria-hidden="true" tabindex="-1">
      <span class="console-print">DanStudio <small>Ambient</small></span>
      <span class="console-slot"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
      <span class="console-knobs"><b></b><b></b><b></b><b></b></span>
    </a>
  </section>`;
}
export function catalog(params) {
  const mood=params.get('mood')||'', artist=params.get('artist')||'';
  const order=params.get('order')||'featured';
  const picks=catalogOrder.filter(a=>(!mood||a.tags.includes(mood)) && (!artist||artist===a.artist.id));
  if (order==='recent') picks.sort((a,b)=>b.date.localeCompare(a.date));
  if (order==='early') picks.sort((a,b)=>a.date.localeCompare(b.date));
  if (order==='quick') picks.sort((a,b)=>a.seconds-b.seconds);
  const active=artistById.get(artist);
  return `<section class="block first">
    <div class="page-title"><div><h1>唱片库</h1><p>${artistList.length} 组音乐人，${albums.length} 张专辑与 EP，${singleTracks.length} 首独立单曲，共 ${songs.length} 条曲目</p></div>
      <div class="actions">${shuffleButton()}<a class="btn outlined" href="#/vault">单曲与未收录 ${icon('right',17)}</a></div>
    </div>
    <div class="catalog-tools">
      ${moodBar(mood,'filter')}
      <div class="selects">
        <select aria-label="选择音乐人" id="artistFilter">
          <option value="">全部音乐人</option>
          ${artistList.map(a=>`<option value="${a.id}" ${a===active?'selected':''}>${esc(a.name)}</option>`).join('')}
        </select>
        <select aria-label="排序方式" id="sortFilter">
          ${Object.entries({featured:'店主排序',recent:'最新发行',early:'最早发行',quick:'短专辑优先'}).map(([id,name])=>`<option value="${id}" ${order===id?'selected':''}>${name}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="filter-summary" ${!mood&&!artist&&order==='featured'?'hidden':''}><span>${picks.length} 张唱片</span>
      ${active?`<a class="text-link" href="#/artist/${active.id}">${esc(active.name)} 的专页 ${icon('right',15)}</a>`:''}
      ${(mood||artist||order!=='featured')?'<a class="underlink" href="#/catalog">重置筛选</a>':''}
    </div>
    <h2 class="sr-only">符合条件的唱片</h2>
    ${picks.length?albumGrid(picks):empty('没有同时符合的唱片','试试其他心情或音乐人。','<a class="btn" href="#/catalog">看全部唱片</a>')}
  </section>
  <section class="block">${heading('按音乐人找')}<div class="artist-grid">${artistList.map(artistRow).join('')}</div></section>`;
}
function artistRow(artist) {
  return `<a class="artist-row" href="#/artist/${artist.id}">${image(refs.get(artist.pick))}<span><strong>${esc(artist.name)}</strong>
    <small>${artist.records.length} 张唱片${artist.appearances.length?' · '+artist.appearances.length+' 次客座或联名':''}</small></span>${icon('chevron',16)}</a>`;
}

export function artistPage(id) {
  const a=artistById.get(id);
  if (!a) return notFound();
  const songsWithGuests=a.records.flatMap(r=>r.tracks.filter(t=>t.guests.length));
  const linked=[...new Set([...a.appearances.map(t=>t.artist), ...songsWithGuests.flatMap(t=>t.guests)])];
  const connections=[...a.appearances,...songsWithGuests];
  return `${back('#/catalog','唱片库')}
    <section class="artist-intro" style="--accent:${refs.get(a.pick).accent}">
      <div class="artist-stack">${a.records.slice(-3).map(al=>image(al,'sleeve',false)).join('')}</div>
      <div><h1>${esc(a.name)}</h1><p class="intro">${esc(a.bio)}</p>
      <div class="actions"><a class="btn" href="#/album/${a.pick}">从《${esc(refs.get(a.pick).name)}》开始 ${icon('right',17)}</a>
      ${a.id==='daniel'?toStudio(refs.get('freudian')):''}</div></div>
    </section>
    <section class="block">${heading('按发行时间听')}
      <div class="album-grid">${a.records.map(al=>albumCard(al,{artist:false})).join('')}</div>
    </section>
    ${id==='daniel'?`<section class="block">${heading('独立单曲','#/vault','查看档案')}
      <div class="song-list">${singleTracks.map(t=>songLine(t,{cover:true})).join('')}</div></section>`:''}
    ${connections.length?`<section class="block">
      ${heading('在一首歌里相遇')}
      <div class="split">
        <div class="song-list">${connections.map(s=>songLine(s,{cover:true})).join('')}</div>
        <div class="well"><h3>顺着合作名单</h3>${linked.map(artistRow).join('')}</div>
      </div></section>`:''}
    <section class="block">${heading('接着听')}
      <div class="album-grid four">${nextRecords(refs.get(a.pick)).map(({record,reason})=>albumCard(record,{reason})).join('')}</div>
    </section>`;
}

function detailTop(item,crumb) {
  return `<div class="detail-top">${crumb}
    <div class="actions">
      ${item.album?`<button class="text-link" data-action="add" data-id="${item.id}">${icon('plus',17)}加入歌单</button>`:''}
      <button class="text-link" data-action="share" data-id="${item.id}">${icon('share',17)}分享</button>
    </div></div>`;
}
function localSlot(items,single=false) {
  return `<div class="local-songs" data-local-songs="${items.map(t=>t.id).join(',')}" ${single?'data-one':''}></div>`;
}

function itemActions(item) {
  return `<div class="actions detail-actions">
    ${ext(item.url,sourceLabel(item)+' 听原曲','btn')}
    ${savedBtn(item)}${savedBtn(item,'later')}
    ${logButton(item)}
  </div>${item.album?localSlot([item],true):localSlot(item.tracks)}`;
}
function annotations(item) {
  const logs=shelf.logs.filter(l=>l.ref===item.id);
  if (!logs.length) return '';
  return `<section class="block">${heading('我的听记','#/collection/logs','听记本')}
    ${logs.slice(0,5).map(l=>logCard(l)).join('')}${logs.length>5?`<a class="underlink" href="#/collection/logs">到听记本查看全部 ${logs.length} 篇</a>`:''}</section>`;
}
function moreLike(album) {
  return `<section class="block">
    ${heading('下一张听什么','#/catalog','逛唱片库')}
    <div class="album-grid four">${nextRecords(album).map(({record,reason})=>albumCard(record,{reason})).join('')}</div>
  </section>`;
}
function artistLink(a) {
  return `<a class="artist-link" href="#/artist/${a.id}">${esc(a.name)} ${icon('open',15)}</a>`;
}

export function albumPage(id) {
  const a=refs.get(id);
  if (!a||a.album) return notFound();
  return `${detailTop(a,back('#/catalog','唱片库'))}
    <section class="release-head" style="--accent:${a.accent}">
      ${image(a,'album-main-art',false)}
      <div class="release-info">
        <h1>${esc(a.name)}</h1>
        <div class="byline">${artistLink(a.artist)} <span class="record-facts"><span>${a.year}</span><span>${a.tracks.length} 首</span><span>${timeLabel(a.seconds)}</span></span></div>
        <p class="intro">${guideText(a)}</p>
        ${itemActions(a)}
      </div>
    </section>
    <div class="split block">
      <section><div class="section-head"><h2>曲目</h2><small>${esc(a.edition||'')} ${duration(a.seconds)}</small></div>
        <div class="song-list">${a.tracks.map(t=>songLine(t,{marked:t.n===a.lead})).join('')}</div>
        <p class="fine">曲序与时长 · ${ext(a.source,a.source===a.url?'Apple Music':'MusicBrainz','underlink')}
        ${a.id==='birds'?' 早期作品采用目录登记日期。':''}</p>
      </section>
      <div class="liner">
        <h2>先听这两首</h2>
        ${[a.lead,a.next].map(n=>a.tracks[n-1]).map(t=>`<a href="${pathOf(t)}" class="cue"><strong>${two(t.n)}　${esc(t.name)} ${icon('chevron',15)}</strong><p>${esc(t.prompt)}</p></a>`).join('')}
        <div class="tags">${moodTags(a)}</div>
        ${inStudio(a)?toStudio(a):''}
      </div>
    </div>
    ${annotations(a)}${moreLike(a)}`;
}

function guestLinks(t) {
  if (!t.others) return '';
  const names=t.others.split(/\s*(?:,|&)\s*/);
  return `<span>与 ${names.map(name=>{
    const guest=t.guests.find(g=>g.name.toLowerCase()===name.toLowerCase());
    return guest?`<a class="guest-link" href="#/artist/${guest.id}">${esc(name)} ${icon('open',14)}</a>`:esc(name);
  }).join('、')}</span>`;
}
function promptFor(t) {
  if (t.prompt) return t.prompt;
  if (t.others) return `把耳朵交给 ${t.others}，试着找出和 ${t.artist.name} 交接的位置。哪一句让你改变了对这首歌的第一印象？`;
  const last=t.album.tracks[t.n-2];
  if (last) return `连着听《${last.name}》的结尾和这首的开头。最先让你意识到换歌的是人声、节拍，还是声音离你的距离？`;
  return `作为《${t.album.name}》的第一首，哪一个声音为这张唱片定下了基调？记下来，听完最后一首再回头看。`;
}
export function songPage(id) {
  const t=refs.get(id);
  if (!t?.album) return notFound();
  const a=t.album;
  const cross=routes.filter(r=>r.songs.includes(t));
  const other=songs.filter(s=>s.name.toLowerCase()===t.name.toLowerCase() && s!==t);
  if(t.single) return `${detailTop(t,back('#/vault','单曲与未收录'))}
    <section class="release-head" style="--accent:${a.accent}">
      ${image(a,'album-main-art',false)}
      <div class="release-info"><h1>${esc(t.name)}</h1>
      <span class="record-facts"><span>${a.date}</span><span>独立单曲</span><span>${duration(t.seconds)}</span></span>
      <div class="byline">${artistLink(t.artist)}
        ${t.n>1?`<span>《${esc(a.name)}》第 ${t.n} 首</span>`:''}</div>
      <p class="intro">${esc(t.prompt)}</p>${itemActions(t)}</div>
    </section>
    ${annotations(t)}
    <section class="block">${heading('更多独立单曲','#/artist/daniel','Daniel 专页')}
      <div class="song-list">${singleTracks.filter(s=>s!==t).map(s=>songLine(s,{cover:true})).join('')}</div>
    </section>${moreLike(a)}`;
  const adjacent=[a.tracks[t.n-2],a.tracks[t.n]].filter(Boolean);
  return `${detailTop(t,back(pathOf(a),a.name))}
    <section class="release-head" style="--accent:${a.accent}">
      <a href="${pathOf(a)}">${image(a,'album-main-art',false)}</a>
      <div class="release-info">
        <h1>${esc(t.name)}</h1>
        <a class="record-facts" href="${pathOf(a)}"><span>${esc(a.name)}</span><span>第 ${t.n} 首</span><span>${duration(t.seconds)}</span></a>
        <div class="byline">${artistLink(t.artist)} ${guestLinks(t)}${t.bonus?'<span>加曲</span>':''}</div>
        <p class="intro">${esc(promptFor(t))}</p>
        ${itemActions(t)}
      </div>
    </section>
    <section class="block split">
      <div>${heading('在这张唱片里',pathOf(a),'完整曲目')}
        <div class="song-list">${[...adjacent,t].sort((x,y)=>x.n-y.n).map(s=>songLine(s,{marked:s===t && s.n===a.lead})).join('')}</div>
        ${other.length?`<h3 class="subhead">同名曲与其他版本</h3>${other.map(s=>songLine(s,{cover:true})).join('')}`:''}
      </div>
      <div class="well">
        <h3>沿着声音走</h3>
        ${[t.artist,...t.guests].map(artistRow).join('')}
        <div class="actions">${inStudio(t)?toStudio(t):''}<a class="text-link" href="#/room">${icon('phones',18)}对照本机音频</a>
          <a class="text-link" href="#/mixtape?from=${t.id}">${icon('tape',18)}从这首歌开始选歌</a></div>
      </div>
    </section>
    ${annotations(t)}
    ${cross.length?`<section class="block">${heading('收录这首歌的路线','#/routes')}<div class="tickets">${cross.map(r=>routeCard(r,routes.indexOf(r))).join('')}</div></section>`:moreLike(a)}`;
}

export function routesPage() {
  return `<section class="block first">
    <div class="page-title"><div><h1>导听路线</h1><p>每条路线四五首歌。听完一首，回来标记进度。</p></div>
      <div class="actions"><button class="text-link" data-action="luckyRoute">${icon('shuffle')} 随机出发</button>
        <a href="#/mixtape" class="btn">${icon('tape',18)}按时长选歌</a></div>
    </div>
    <h2 class="sr-only">所有导听路线</h2><div class="tickets">${routes.map(routeCard).join('')}</div>
    </section>
    <section class="block">
    ${heading('同一首歌里的两个人')}
    <p class="fine">下方只列本店已收录的主艺人之间，在曲名或发行署名中出现的合作。</p>
    <div class="links-grid">${songs.filter(t=>t.guests.length).map(t=>`<a class="duet" href="${pathOf(t)}">
      ${image(t.album)}
      <span><strong>${esc(t.name)}</strong><small>${esc(t.artist.name)} × ${esc(t.guests[0].name)}</small><small>收录于《${esc(t.album.name)}》</small></span>
      ${icon('chevron',15)}</a>`).join('')}</div></section>`;
}

export function routePage(id) {
  const route=routeById.get(id);
  if (!route) return notFound();
  const {checked,count,next}=progress(route);
  return `${back('#/routes','导听路线')}
    <section class="trail-top" style="--ticket:${route.color}">
      <h1>${route.title}</h1>
      <div class="record-facts"><span>Vol. ${two(routes.indexOf(route)+1)}</span><span>${route.label}</span><span>${duration(route.seconds)}</span></div>
      <p class="intro">${route.intro}</p>
      <div class="actions">
        ${next<0?'<span class="done">这条路线听完了</span>':`<button class="btn" data-action="jump" data-id="stop-${next}">${count?'继续':'开始'}听第 ${next+1} 首 ${icon('down',16)}</button>`}
        <button class="btn outlined" data-action="copyRoute" data-id="${route.id}">${icon('tape',18)}存为歌单</button>
        ${shareBtn('route/'+id,'导听路线')}
      </div>
    </section>
    <section class="route-path">
      ${localSlot(route.songs)}
      <div class="trail-progress"><strong>已听 ${count} / ${route.songs.length}</strong><progress value="${count}" max="${route.songs.length}" aria-label="导听进度"></progress>
        ${count?`<button class="underlink" data-action="resetRoute" data-id="${id}">重新听</button>`:''}</div>
      ${route.songs.map((t,i)=>`<article id="stop-${i}" class="station ${checked[i]?'heard':''}" tabindex="-1">
        <span class="step-number">${checked[i]?icon('check'):two(i+1)}</span>
        <a href="${pathOf(t)}" aria-label="${esc(t.name)}">${image(t.album)}</a>
        <div><h2><a href="${pathOf(t)}">${esc(t.name)} ${icon('chevron',18)}</a></h2>
          <small>${esc(t.artist.name)}${t.others?' 与 '+esc(t.others):''} · ${esc(t.album.name)}${t.bonus?' · 加曲':''} · ${duration(t.seconds)}</small>
          <p>${esc(route.stops[i][1])}</p>
          <div class="actions">
            ${ext(t.url,sourceLabel(t),'text-link')}
            <button class="btn outlined small" data-action="checked" data-id="${route.id}/${t.id}" aria-pressed="${checked[i]}">${icon('check',16)}${checked[i]?'已听过':'标记听过'}</button>
            ${savedBtn(t,'likes',true)}${iconBtn('log',t.id,'写听记','edit')}
          </div>
        </div>
      </article>`).join('')}
      <a class="btn outlined" href="#/routes">再选一条路线 ${icon('right',17)}</a>
    </section>`;
}

export function logCard(log) {
  const item=refs.get(log.ref);
  return `<article class="log">
    <a class="log-cover" href="${pathOf(item)}">${image(coverOf(item))}</a>
    <div>
      <small>${log.date} <span class="stars" role="img" aria-label="${log.stars?log.stars+' 星':'未评分'}">${'★'.repeat(log.stars)}</span></small>
      <h3><a href="${pathOf(item)}">${esc(displayName(item))} · ${esc(item.artist.name)}</a></h3>
      ${log.body?`<p>${esc(log.body)}</p>`:''}
      ${cueControl(log)}
    </div>
    <div class="log-actions">${iconBtn('editLog',log.id,'编辑这篇听记','edit')}${iconBtn('deleteLog',log.id,'删除这篇听记','trash')}</div>
  </article>`;
}
const tabs = {likes:'收藏',later:'想听', logs:'听记',tapes:'歌单'};
export function collectionPage(tab='likes') {
  if (!Object.hasOwn(tabs,tab)) return notFound();
  const items=shelf[tab];
  const summary=`<div class="page-title">
    <div><h1>我的唱片柜</h1><p>保存在此浏览器。切换设备前，可以先导出备份。</p></div>
    <div class="actions"><button data-action="offline" class="text-link">${icon('disc',17)}离线唱片库</button><button data-action="backup" class="text-link">${icon('download',17)}导出</button><button class="text-link" data-action="restore">${icon('share',17)}导入</button></div>
  </div>
  <nav class="collection-tabs" aria-label="我的唱片柜">${Object.entries(tabs).map(([id,label])=>`<a href="#/collection/${id}" ${id===tab?'aria-current="page"':''}>${label} <small>${shelf[id].length}</small></a>`).join('')}</nav>`;
  let content;
  if (tab==='logs') {
    content=items.length?journal(logCard):
      empty('还没有听记','从《Freudian》开始，写下今天听见的一个细节。记录过的唱片会出现在封面日历里，还能印成一张月历海报。',logButton(refs.get('freudian')));
  } else if(tab==='tapes') {
    content=`<div class="section-head tape-actions"><h2>我的歌单</h2><div class="actions"><a class="text-link" href="#/mixtape">按时长选歌</a><button class="text-link" data-action="pasteTape">${icon('list',17)}粘贴曲目</button><button class="btn outlined" data-action="newTape">${icon('plus',17)}新建歌单</button></div></div>`+
      (items.length?`<div class="links-grid">${items.map(t=>`<a class="duet" href="#/mix/${t.id}">${tapeArt(t.songs)}<span><strong>${esc(t.name)}</strong><small>${t.songs.length} 首 · ${timeLabel(asSongs(t.songs).reduce((n,t)=>n+t.seconds,0))}</small></span>${icon('chevron',16)}</a>`).join('')}</div>`:
      empty('留一份自己的曲序','点曲目旁的加号，或把一条导听路线存为歌单。','<a href="#/routes" class="btn">选条路线</a>'));
  } else {
    const records=items.map(id=>refs.get(id)).filter(x=>!x.album);
    const tracks=asSongs(items);
    content=items.length?`${records.length?heading('唱片')+albumGrid(records,'',tab):''}
      ${tracks.length?`<div class="block">${heading('单曲')}<div class="song-list">${tracks.map(t=>songLine(t,{cover:true,controls:tab==='later'?logButton(t)+savedBtn(t,'later',true):''})).join('')}</div></div>`:''}`:
      `<div class="starter">
        <div><h2>还没有${tabs[tab]}的唱片</h2>
          <p>${tab==='likes'?'点一下爱心，把唱片或单曲放进来。':'点「想听」留给以后。写下听记后，这条记录会从想听清单中移出。'}</p>
          <a href="#/catalog" class="text-link">去逛唱片库 ${icon('chevron',16)}</a>
        </div>
        <div class="starter-picks" aria-label="店主推荐">
          ${picks.slice(0,3).map(a=>albumCard(a,{button:tab})).join('')}
        </div>
      </div>`;
  }
  return `<section class="block first">${summary}<h2 class="sr-only">${tabs[tab]}记录</h2>${content}</section>`;
}

export function tapePage(id,params) {
  const personal=!!id;
  const tape=personal?shelf.tapes.find(t=>t.id===id):readTape(params);
  if (!tape) return notFound();
  const tracks=asSongs(tape.songs);
  return `${back('#/collection/tapes','我的歌单')}
    <div class="tape-header">
      ${tapeArt(tape.songs)}
      <div>
        <h1>${esc(tape.name)}</h1>
        <div class="record-facts"><span>${personal?'我的歌单':'分享的歌单'}</span><span>${tracks.length} 首</span><span>${timeLabel(tracks.reduce((n,t)=>n+t.seconds,0))}</span></div>
        <div class="actions">
         ${personal?`<button class="btn" data-action="addToTape" data-id="${id}">${icon('plus',17)}添加歌曲</button>
           ${iconBtn('rename',id,'修改歌单名','edit')}${iconBtn('deleteTape',id,'删除歌单','trash')}`:`<button class="btn" data-action="copyTape">${icon('tape')}存入唱片柜</button>`}
         ${tracks.length?`<button class="btn outlined" data-action="shareTape" data-id="${id||''}">${icon('share',17)}分享歌单</button>`:''}
        </div>
      </div>
    </div>
    ${localSlot(tracks)}
    ${tracks.length?`<section class="song-list block">
      ${tracks.map((t,i)=>songLine(t,{cover:true,controls:personal?
        iconBtn('moveUp',i,'上移 '+t.name,'up',i===0?'disabled':'')+
        iconBtn('moveDown',i,'下移 '+t.name,'down',i===tracks.length-1?'disabled':'')+
        iconBtn('removeSong',i,'移出歌单 '+t.name,'close'):''})).join('')}
    </section>`:empty('从一首歌开始','添加歌曲后，可以调整顺序，生成一条只包含歌单名称和曲目的分享链接。')}`;
}

export function vaultPage(id) {
  if (id && !vault.some(v=>v.id===id)) return notFound();
  if(refs.get(id)?.single)return songPage(id);
  const items=(id?vault.filter(v=>v.id===id):vault).filter(v=>!refs.has(v.id));
  return `${back(id?'#/vault':'#/catalog',id?'单曲与未收录':'唱片库')}
    <section><div class="page-title">
      <div><h1>${id?esc(items[0].title):'单曲与未收录'}</h1><p>Daniel Caesar · 单曲、合作和早期档案。未发行资料仅作研究线索，时间及署名有待核对。</p></div>
      <a class="text-link" href="./studio.html?view=vault" data-studio>查阅档案 ${icon('right',16)}</a>
    </div>
    ${id?'':`<div class="song-list">${singleTracks.map(t=>songLine(t,{cover:true})).join('')}</div><div class="block">${heading('未收录档案')}</div>`}
    <div class="vault-list ${id?'one':''}">${items.map(v=>`<article class="well"><small>${esc(v.year)} · ${esc(v.categoryLabel)}</small>
      ${id?'':`<h2><a href="#/vault/${v.id}">${esc(v.title)} ${icon('chevron',18)}</a></h2>`}
      <p>${esc(v.desc)}</p><p>${esc(v.instruments)}</p>
      ${id?`<p>${esc(v.sampleNote)}</p>`:''}
      <div class="actions">
      ${shareBtn('vault/'+v.id,'档案')}</div></article>`).join('')}</div>
    </section>`;
}
const resultLabels={artists:'音乐人',songs:'曲目',albums:'唱片',vault:'单曲与未收录',credits:'制作名单',routes:'路线'};

function resultRow({group,item}) {
  let title,sub,link,a;
  switch(group) {
    case 'artists': title=item.name; sub=item.records.length+' 张唱片'; link='#/artist/'+item.id;a=refs.get(item.pick);break;
    case 'albums': title=item.name; sub=item.artist.name+' · '+item.year; link=pathOf(item);a=item;break;
    case 'songs': title=item.name+(item.bonus?' · 加曲':''); sub=item.artist.name+' · '+item.album.name+(item.others?' · '+item.others:'');link=pathOf(item);a=item.album;break;
    case 'vault': title=item.title; sub=item.categoryLabel; link='#/vault/'+item.id;break;
    case 'credits':title=item.name;sub=item.role;link='./studio.html?view=credits&q='+encodeURIComponent(item.name);break;
    case 'routes':title=item.title;sub=item.label;link='#/route/'+item.id;break;
  }
  return `<a class="result-row" href="${esc(link)}" ${group==='credits'?'data-studio':''}>
    ${a?image(a):icon(group==='routes'?'map':'note',26)}
    <span><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>
    <small>${resultLabels[group]}</small>${icon('chevron',15)}
  </a>`;
}

export function searchResults(q,only='') {
  if (!q.trim()) return `<p class="fine">试试这些关键词</p><div class="options">
    ${['Get You','Japanese Denim','Kali Uchis','Best Part','Sampha','暖阳'].map(term=>`<button class="choice" data-action="term" data-id="${term}">${term}</button>`).join('')}
    </div>${['freudian.9','blonde.9','alpha.6'].map(k=>resultRow({group:'songs',item:refs.get(k)})).join('')}`;
  const all=search(q), groups=Object.keys(resultLabels).filter(k=>all.some(x=>x.group===k));
  if (!all.length) return empty('没有找到匹配内容','换个歌名、专辑、音乐人或听感试试。','<button class="btn" data-action="term" data-id="">清空搜索</button>');
  const matches=only?all.filter(s=>s.group===only):all;
  return `<div class="options result-groups">${['',...groups].map(k=>`<button data-action="resultFilter" data-id="${k}" aria-pressed="${only===k}" class="choice">${resultLabels[k]||'全部'} ${k?all.filter(x=>x.group===k).length:all.length}</button>`).join('')}</div>
    ${matches.map(resultRow).join('')}`;
}

export function aboutPage() {
  return `<article class="prose block first">
    <h1>关于 DanStudio</h1>
    <p>一家从 Daniel Caesar 的唱片开始的小店。翻唱片，沿一条客座名单找下一张专辑，或在听记里写下这一次听见的细节。</p>
    <h2>唱片资料</h2>
    <p>目录精选 ${artistList.length} 组音乐人的 ${albums.length} 张专辑与 EP、${singleTracks.length} 首独立单曲，共 ${songs.length} 条曲目记录，包含不同版本和重复收录。曲序、署名、发行信息及时长参照各专辑页注明的 Apple Music 美国区版本或 MusicBrainz 条目。时长按秒取整，唱片封面及录音权利归相应权利人所有。本项目为独立乐迷作品。</p>
    <p>导听、情绪分类和相近推荐属于编辑视角。音乐人之间的链接根据收录曲名和联名署名生成，不代表完整合作史。Daniel 混音台中的听感、配器、制作名单、采样及未发行资料仅作为探索线索，部分信息未经核实。</p>
    <h2>我能听到什么？</h2>
    <p>原曲按钮会在新窗口打开 Apple Music 或 SoundCloud，播放条件取决于当地服务。混音台只演示合成音色，不能分离原曲人声。听音室可以播放你从设备选取的音频。歌曲页也可以临时关联自己的文件，歌单中已关联的曲目可按顺序播放。曲目听记可以标记时间点，选取同一版本的本机文件就能从那里回听。</p>
    <h2>哪些东西会留下？</h2>
    <p>收藏、想听、听记、歌单、路线进度和配色保存在当前浏览器。清除站点数据或使用隐私窗口可能使记录消失。请在「我的唱片柜」导出备份。分享歌单时，只有歌单名和曲目编号进入链接，听记与本机文件不会附上。</p>
    <p>本机音频和曲目关联仅在当前标签页有效，刷新或关闭后需重新选择。听记草稿暂存在当前标签页，听记搜索只在本地进行。网站由 GitHub 托管，访问外部音乐平台时由对应平台处理请求。</p>
    <h2>离线使用</h2>
    <p>在「我的唱片柜」保存一份离线唱片库，以后可以从同一浏览器打开。在手机浏览器菜单里添加到主屏幕，下回更容易找到。浏览器可能在存储空间紧张时清理副本。</p>
    <button class="btn outlined" data-action="offline">${icon('disc',17)}离线唱片库</button>
    <h2>快捷键</h2><p><kbd>/</kbd> 或 <kbd>Ctrl / ⌘ + K</kbd> 打开搜索。<kbd>Esc</kbd> 关闭弹窗。混音台的旋钮也能用方向键微调。</p>
    <a class="btn" href="#/">回到店里 ${icon('right')}</a>
  </article>`;
}
