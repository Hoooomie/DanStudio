import {
  albums, refs, routes, routeById, artistById, displayName, pathOf, coverOf, inStudio, search, randomPick, tapeLink, readTape,
} from './catalog.js';
import {
  shelf, change, toggle, today, saveLog, saveTape, newId, validateShelf, mergeShelves, listenForUpdates,
} from './shelf.js';
import { icon, iconBtn, image, esc, savedBtn, empty, recordArt } from './ui.js';
import { bindCounter, revealPick, exchange, jacketOrigin, landJacket, restock, rewind, confirmMark } from './motion.js';
import {
  masthead, picks, home, pickText, shelfStrip, catalog, artistPage, albumPage, songPage, routesPage,
  routePage, collectionPage, tapePage, vaultPage, aboutPage, notFound, searchResults, logCard,
} from './views.js';
import { roomPage, attachRoom, soundAction, leaveRoom, hasLocalQueue, pauseForExternal, fileFor, pairSong, pairedSong, batchCandidates, applyBatch, momentOf, revisit, refreshCues } from './room.js';
import { cueForm } from './cueview.js';
import { readCue } from './cues.js';
import { filenameCandidates } from './matching.js';
import { textOption, wireText, importDialog, rememberPasteName, resetPaste } from './transfer.js';

import { buildSession, choose, mixSummary } from './mixtape.js';
import { notebook, monthFor, monthPrint, journalResults } from './journal.js';
import { composer } from './mixview.js';
import { openOffline } from './offline.js';
const mixes=new Map();
function roll(options) {
  const session=mixes.get(historyKey);
  const next=choose(session,options,shelf);
  if(session.tracks.map(t=>t.id).join(',')===next.tracks.map(t=>t.id).join(','))notify('已经是这组条件下的歌单。可以取消保留，或调整时长。');
  remember(mixes,historyKey,next);
  refresh();
  rewind();
}
const $ = selector => document.querySelector(selector);
const main = $('#main'), dialog = $('#overlay'), toast = $('#notice');
const homeState={ pick:picks[0], mood:'' };
let page='', id='', params=new URLSearchParams(), lastPath='', toastTimer;
let closingFocus=null;
const scrollMemory = new Map(), searches = new Map(), drafts = new Map();
function remember(map,key,value) {
  if (map.size>=100 && !map.has(key)) map.delete(map.keys().next().value);
  map.set(key,value);
}
function draftKey(id,ref) {return 'danstudio:draft:'+(id||ref);}
function readDraft(key) {
  if(drafts.has(key)) return drafts.get(key);
  try {
    const d=JSON.parse(sessionStorage.getItem(key));
    if (d && typeof d.body==='string' && d.body.length<=800 && (d.date===''||/^\d{4}-\d\d-\d\d$/.test(d.date))
      && Number.isInteger(d.stars)&&d.stars>=0&&d.stars<=5 &&
      (d.mark==null || (typeof d.mark==='boolean' && [d.atText,d.endText].every(x=>typeof x==='string' && x.length<=11)))) {
      return {body:d.body,date:d.date,stars:d.stars,mark:d.mark,atText:d.atText,endText:d.endText};
    }
  } catch {}
  return null;
}
function discardDraft(key) {
  drafts.delete(key);
  try {sessionStorage.removeItem(key);} catch {}
}
function keepDraft() {
  const form=$('#logForm');
  if(!form) return;
  const data=new FormData(form);
  const d={date:data.get('date'),body:data.get('body'),stars:Number(data.get('stars'))};
  if (data.has('at')) Object.assign(d,{mark:data.has('mark'),atText:data.get('at'),endText:data.get('end')});
  const key=draftKey(form.dataset.id,form.dataset.ref);
  remember(drafts,key,d);
  try { sessionStorage.setItem(key,JSON.stringify(d)); } catch {}
  $('#draftInfo').hidden=false;
}
function revealChoice(bar) {
  const selected=bar?.querySelector('[aria-pressed=true]');
  if(!selected || bar.scrollWidth<=bar.clientWidth) return;
  const center=selected.getBoundingClientRect().left+selected.offsetWidth/2;
  bar.scrollLeft+=center-bar.getBoundingClientRect().left-bar.clientWidth/2;
}
function updateCrumb() {
  const link=main.querySelector('[data-back]');
  const parent=history.state?.parent;
  if(!link || !parent?.startsWith('#/')) return;
  let label;
  const [,from,key]=parent.split('?')[0].split('/');
  if(searches.has(parentKey()))label='搜索结果';
  else if(from==='mixtape')label='回到选歌';
  else if(page==='mixtape'&&from==='song')label='回到歌曲';
  else if(from==='route'&&routeById.has(key))label='回到路线';
  else if(from==='collection')label='我的唱片柜';
  else if(from==='mix'||from==='tape')label='回到歌单';
  else if(from==='artist'&&artistById.has(key))label=artistById.get(key).name;
  else if(from==='vault')label='单曲与未收录';
  if(label) {
    link.setAttribute('href',parent);
    link.querySelector('span').textContent=label;
  }
}
function parentKey() {return history.state?.parentKey;}
const base = location.origin+location.pathname;
let historyKey=history.state?.key??newId();
history.scrollRestoration='manual';
history.replaceState({...history.state,key:historyKey},'');

function notify(message) {
  toast.textContent=message;
  toast.hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{toast.hidden=true;},3300);
}
function openDialog(title,html,css='',focus='') {
  if (!dialog.open) closingFocus=document.activeElement;
  dialog.className=css;
  dialog.innerHTML=`<div class="dialog-head"><h2 id="dialogTitle">${esc(title)}</h2>
    ${iconBtn('close','','关闭','close')}</div>${html}<p class="dialog-message" role="status"></p>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
  if (focus) dialog.querySelector(focus)?.focus({preventScroll:true});
}
function alertUser(text) {
  if (!dialog.open) {notify(text);return;}
  const message=dialog.querySelector('.dialog-message');
  message.textContent=text;
  message.scrollIntoView({block:'nearest'});
}
function closeDialog() {
  if (dialog.open) dialog.close();
}
dialog.addEventListener('close',()=>{
  if (!dialog.open) {
    dialog.replaceChildren();
    if (closingFocus?.isConnected) closingFocus.focus({preventScroll:true});
    closingFocus=null;
  }
});
dialog.addEventListener('click',e=>{
  if (e.target===dialog) {
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) closeDialog();
  }
});

function parse() {
  const [path,query='']=location.hash.slice(1).split('?');
  [,page='',id='']=path.split('/');
  params=new URLSearchParams(query);
}

const names={'':'发现',catalog:'唱片库',routes:'导听路线',collection:'我的唱片柜',vault:'单曲与未收录',
  mixtape:'按时长选歌',room:'听音室',about:'资料与隐私',mix:'我的歌单',tape:'分享的歌单'};
function renderPage() {
  switch(page) {
    case '':return home(homeState);
    case 'catalog':return catalog(params);
    case 'artist':return artistPage(id);
    case 'album':return albumPage(id);
    case 'song':return songPage(id);
    case 'routes':return routesPage();
    case 'route':return routePage(id);
    case 'collection':return collectionPage(id||'likes');
    case 'mix':return id?tapePage(id,params):notFound();
    case 'tape':return tapePage('',params);
    case 'mixtape':
      if(!mixes.has(historyKey)) remember(mixes,historyKey,buildSession(params,shelf));
      return composer(mixes.get(historyKey));
    case 'room':return roomPage();
    case 'vault':return vaultPage(id);
    case 'about':return aboutPage();
    default:return notFound();
  }
}
function updateHeader() {
  $('#header').innerHTML=masthead(page);
}
function rememberScroll() {
  remember(scrollMemory,historyKey,window.scrollY);
}
function render({restore=false,refresh=false}={}) {
  const scrollY=refresh?window.scrollY:restore?(scrollMemory.get(historyKey)||0):0;
  const active=document.activeElement;
  const action=active?.dataset.action, target=active?.dataset.id;
  const activeId=active?.id;
  parse();
  const release=!refresh&&!restore&&(page==='album'||page==='song')&&refs.get(id);
  const from=release && jacketOrigin(main,coverOf(release).cover);
  if (!refresh&&!toast.hidden) { toast.hidden=true;clearTimeout(toastTimer); }
  leaveRoom();
  updateHeader();
  main.innerHTML=renderPage();
  updateCrumb();
  revealChoice(main.querySelector('#moodShelf .options,.catalog-tools .options'));
  if (page==='room') attachRoom(notify);
  if (!page) bindCounter($('#spotlight'),selectPick);
  const title=(page==='artist'?artistById.get(id)?.name:refs.get(id)?.name) || routeById.get(id)?.title || names[page] || '唱片店';
  document.title=page?`${title} · DanStudio`:'DanStudio · R&B 唱片店';
  document.body.dataset.page=page||'home';
  document.documentElement.style.setProperty('--focus-color',refs.has(id)?coverOf(refs.get(id)).accent:'#efad64');
  if (!refresh && !dialog.open) main.focus({preventScroll:true});
  if (refresh && !dialog.open) {
    const next=activeId?document.getElementById(activeId):action?[...document.querySelectorAll('[data-action]')].find(x=>x.dataset.action===action && x.dataset.id===target):null;
    next?.focus({preventScroll:true});
  }
  window.scrollTo({top:scrollY,behavior:'instant'});
  lastPath=location.hash||'#/';
  if (from) landJacket(main,from);
}
function navigate(hash,replace=false) {
  rememberScroll();
  const query=$('#query');
  if(dialog.open&&query) remember(searches,historyKey,{text:query.value,group:$('#results [aria-pressed=true]')?.dataset.id||'',scroll:$('#results').scrollTop});
  const previousKey=replace?parentKey():historyKey;
  closeDialog();
  const parent=replace?history.state?.parent:lastPath;
  if (!replace) historyKey=newId();
  history[replace?'replaceState':'pushState']({key:historyKey,parent,parentKey:previousKey},'',hash);
  render({refresh:replace});
}
function refresh() { render({refresh:true}); }
function onTravel() {
  if ((location.hash||'#/')===lastPath && history.state?.key===historyKey) return;
  rememberScroll();
  closeDialog();
  historyKey=history.state?.key??newId();
  if (!history.state?.key) history.replaceState({key:historyKey},'');
  render({restore:true});
  if (searches.has(historyKey)) {
    const last=searches.get(historyKey);
    searches.delete(historyKey);showSearch(last);
  }
}
window.addEventListener('popstate',onTravel);
window.addEventListener('hashchange',onTravel);
window.addEventListener('pagehide',rememberScroll);
window.addEventListener('pageshow',e=>{if(e.persisted&&page!=='room')refresh();});
listenForUpdates(()=>{ if (!dialog.open&&page!=='room') refresh(); });

// Keep the original control so keyboard focus and an active pointer stay put.
function syncSaveButton(button, item) {
  const template=document.createElement('template');
  template.innerHTML=savedBtn(item,button.dataset.action,button.classList.contains('icon-btn'));
  const next=template.content.firstElementChild;
  for (const attr of next.attributes) button.setAttribute(attr.name,attr.value);
  button.replaceChildren(...next.childNodes);
}

function selectPick(key) {
  const current=picks.indexOf(homeState.pick);
  const offset=key==='prev'?-1:key==='next'?1:Number(key)-current;
  const index=(current+offset+picks.length)%picks.length;
  if (index===current || !picks[index]) return;
  const album=homeState.pick=picks[index];
  const hero=$('#spotlight');
  const art=hero.querySelector('.showcase');
  hero.style.setProperty('--accent',album.accent);
  hero.querySelector('.main-btn').href=pathOf(album);
  const studio=hero.querySelector('.mix-link');
  studio.hidden=!inStudio(album);
  if (!studio.hidden) studio.setAttribute('href','./studio.html?album='+album.id);
  syncSaveButton(hero.querySelector('.save'),album);
  art.setAttribute('href',pathOf(album));
  art.setAttribute('aria-label','打开 '+album.name);
  hero.querySelectorAll('.pick-strip button').forEach((button,i)=>{
    button.setAttribute('aria-pressed',String(i===index));
    button.tabIndex=i===index?0:-1;
  });
  $('#pickStatus').textContent=album.name+'，'+album.artist.name+'，'+(index+1)+' / '+picks.length;
  exchange(art,recordArt(album),pickText(album),Math.sign(offset));
  revealPick(hero.querySelector('.pick-strip'));
}
function setFilter(key,val) {
  if (val) params.set(key,val); else params.delete(key);
  navigate('#/catalog'+(params.size?'?'+params:''),true);
  restock(main.querySelector('.album-grid'));
}

function showSearch(last) {
  openDialog('搜索全店',`<label class="search-field">${icon('search')}<input type="search" id="query" autocomplete="off" maxlength="100" placeholder="歌名、专辑、音乐人或合作名单" aria-label="搜索全店"></label>
    <div class="results" id="results">${searchResults('')}</div>`,'wide-dialog','#query');
  if(last) {
    $('#query').value=last.text;
    $('#results').innerHTML=searchResults(last.text,last.group);
    $('#results').scrollTop=last.scroll;
  }
}
function randomDialog(last='') {
  const pool=albums.filter(a=>(page!=='catalog'||(!params.has('artist')||params.get('artist')===a.artist.id)) &&
    (!homeState.mood||page!==''||a.tags.includes(homeState.mood)) &&
    (page!=='catalog'||!params.has('mood')||a.tags.includes(params.get('mood'))));
  if (!pool.length) {notify('当前筛选没有唱片。请换一个条件。');return;}
  const a=randomPick(pool,last||homeState.pick.id);
  openDialog('抽到这张唱片',`<div class="draw-pick">
    <a href="${pathOf(a)}">${image(a,'sleeve',false)}</a>
    <div><h3>${esc(a.name)}</h3><small>${esc(a.artist.name)} · ${a.year}</small>
    <p>${esc(a.summary)}</p></div></div>
    <div class="actions"><a class="btn" href="${pathOf(a)}">打开专辑 ${icon('right',18)}</a>
      ${pool.length>1?`<button class="btn outlined" data-action="random" data-id="${a.id}">${icon('shuffle')}再抽一张</button>`:''}
      ${savedBtn(a,'likes',true)}
    </div>`,'draw-dialog');
}

function updateSave(button,key,ref) {
  const chosen=toggle(key,ref);
  const action=key==='likes'?'收藏':'想听';
  notify((chosen?'已加入':'已移出')+'「'+action+'」 · '+refs.get(ref).name);
  if (page==='collection' && (id||'likes')===key) refresh();
  else {
    for (const btn of document.querySelectorAll(`[data-action="${key}"][data-id="${ref}"]`)) {
      syncSaveButton(btn,refs.get(ref));
      if (chosen) confirmMark(btn);
    }
  }
}

function logForm(item,log) {
  const draft=readDraft(draftKey(log?.id,item.id));
  const initial=draft||log;
  const stars=initial?.stars||0;
  openDialog(log?'编辑听记':'写听记',`<form id="logForm" data-ref="${item.id}" data-id="${log?.id||''}">
    <div class="item-line">${image(coverOf(item))}<span><strong>${esc(displayName(item))}</strong><small>${esc(item.artist.name)}</small></span></div>
    <label>聆听日期<input name="date" type="date" required max="${today()}" value="${initial?.date??today()}"></label>
    <fieldset class="rating"><legend>喜欢程度（可选）</legend>
      <input name="stars" type="hidden" value="${stars}">
      ${[1,2,3,4,5].map(i=>`<button type="button" data-action="rate" data-id="${i}" aria-label="${i} 星" aria-pressed="${i<=stars}">${icon('star',25,i<=stars)}</button>`).join('')}
    </fieldset>
    <label>听见了什么？<textarea name="body" maxlength="800" placeholder="听感、回忆、想再听一次的地方…" rows="4">${esc(initial?.body)}</textarea></label>
    ${item.album?cueForm(initial,momentOf(item.id)):''}
    <div id="draftInfo" ${draft?'':'hidden'}><small>草稿暂存在本标签页</small><button type="button" data-action="discardDraft" class="underlink">放弃草稿</button></div>
    <p class="fine">听记只存在这台设备。保存后会从「想听」移出这条记录。</p>
    <div class="log-submit"><button class="btn" type="submit">保存听记</button></div></form>`,'log-dialog');
  $('.log-submit').prepend(dialog.querySelector('.dialog-message'));
}
function tapeForm({tape,tracks=[],name='',fromPaste=false}) {
  openDialog(tape?'修改歌单名':'新建歌单',`<form id="tapeForm" ${fromPaste?'data-from-paste':''} data-id="${tape?.id||''}" data-keys="${(tape?.songs||tracks).join(',')}">
    <label>歌单名称<input type="text" name="name" maxlength="50" required value="${esc(tape?.name||name)}" placeholder="给这张歌单取个名字"></label>
    ${fromPaste?`<button class="text-link return-paste" type="button" data-action="pasteTape">${icon('left',16)}返回核对 · 已选 ${tracks.length} 首</button>`:''}
    <p class="fine">每份歌单最多放 40 首。分享前可以调整顺序。</p>
    <button class="btn" type="submit">${tape?'保存名称':'创建歌单'}</button></form>`,'','input[name=name]');
}

function addSong(ref) {
  if (!shelf.tapes.length) {tapeForm({tracks:[ref]});return;}
  openDialog('加入歌单',`<div class="item-line">${image(refs.get(ref).album)}
    <strong>${esc(displayName(refs.get(ref)))}</strong></div>
    <div class="results">${shelf.tapes.map(t=>{
      const exists=t.songs.includes(ref);
      return `<button data-action="append" data-ref="${ref}" data-id="${t.id}" class="result-row" ${exists||t.songs.length>=40?'disabled':''}>
        ${icon('tape')}<strong>${esc(t.name)}</strong><small>${exists?'已添加':t.songs.length+' / 40'}</small>${icon(exists?'check':'plus',16)}</button>`;
    }).join('')}</div>
    <button class="btn outlined" data-action="newTape" data-id="${ref}">${icon('plus',16)}新建歌单</button>`);
}
function picker(tape) {
  openDialog('添加到「'+tape.name+'」',`<label class="search-field">${icon('search')}<input type="search" id="chooseSong" data-id="${tape.id}" aria-label="搜索要添加的歌" maxlength="100" placeholder="输入歌名、音乐人或专辑名"></label>
    <p class="fine">可以连续添加，最多 40 首</p>
    <div class="results" id="chooseResults"></div>`,'wide-dialog','#chooseSong');
  showChoices(tape,'');
}
function showChoices(tape,q) {
  const matches=q.trim()?search(q).filter(r=>r.group==='songs').map(r=>r.item):
    [...new Set([...shelf.likes.filter(k=>refs.get(k).album).map(k=>refs.get(k)),...albums.map(a=>a.tracks[a.lead-1])])];
  $('#chooseResults').innerHTML=matches.length?matches.map(t=>{
    const exists=tape.songs.includes(t.id);
    return `<button data-action="append" data-ref="${t.id}" data-id="${tape.id}" class="result-row" ${exists||tape.songs.length>=40?'disabled':''}>
      ${image(t.album)}<span><strong>${esc(displayName(t))}</strong><small>${esc(t.artist.name+' · '+t.album.name)}</small></span><small>${exists?'已添加':''}</small>${icon(exists?'check':'plus',18)}</button>`;
  }).join(''):empty('没有找到这首歌','试试换一个关键词。');
}

function confirmAction(title,summary,label,callback) {
  openDialog(title,`<p>${esc(summary)}</p><div class="actions"><button class="btn outlined" data-action="close">取消</button><button id="confirm" class="btn">${esc(label)}</button></div>`);
  $('#confirm').onclick=()=>{
    try { callback(); closeDialog(); }
    catch (e) { alertUser(e.message); }
  };
}

export function download(blob,name) {
  const a=document.createElement('a');
  const url=URL.createObjectURL(blob);
  a.href=url;
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

function share(target,tape=null) {
  const ref=refs.get(target);
  const route=target?.startsWith('route/')?routeById.get(target.slice(6)):null;
  const hash=tape?tapeLink(tape):ref?pathOf(ref):'#/'+target;
  const url=base+hash;
  openDialog('分享'+(tape?'歌单':route?'导听路线':ref?.album?'歌曲':ref?'专辑':'档案'),`
    <div id="preview"></div>
    <p class="fine">${tape?'链接包含歌单名和当前曲序。':'链接会直接打开这一页。'}不包含听记和本机音频。</p>
    <label class="share-url">分享链接<input aria-label="分享链接" readonly value="${esc(url)}"></label>
    <div class="actions"><button class="btn" data-action="copy">${icon('link',17)}复制链接</button>
    ${(ref||tape||route)?'<button class="btn outlined" id="poster" disabled>生成海报中…</button>':''}</div>
    ${textOption({ref,route,tape})}`,'share-modal');
  wireText({copy:copyField,download});
  const save=$('#poster');
  if (!save) return;
  import('./poster.js').then(({drawPoster})=>drawPoster({ref,route,tape,url})).then(canvas=>{
    if(!save.isConnected) return;
    $('#preview').replaceChildren(canvas);
    imageActions(canvas,save,'DanStudio-'+(ref?.id||route?.id||'mixtape')+'.png');
  }).catch(()=>{save.textContent='图片未加载，请复制链接';});
}

async function restore(file) {
  if (!file) return;
  try {
    if (file.size>20000000) throw new Error('文件过大，请选择 DanStudio 的 JSON 备份。');
    const data=validateShelf(JSON.parse(await file.text()));
    confirmAction('合并这份备份？',`备份中有 ${data.likes.length} 个收藏、${data.later.length} 个想听、${data.logs.length} 篇听记、${data.tapes.length} 份歌单和 ${data.checked.length} 个已听站点。已有同编号条目保留本机版本。`,'合并',()=>{
      change(s=>Object.assign(s,mergeShelves(s,data)));refresh();notify('备份已合并');
    });
  } catch { notify('无法读取这份 DanStudio 备份。原有记录未改动。'); }
}

function findTape(key) {
  const tape=shelf.tapes.find(t=>t.id===key);
  if(!tape) throw new Error('找不到这份歌单，请重新打开唱片柜。');
  return tape;
}
function changeOrder(action,index) {
  const tape=findTape(id);
  const songs=[...tape.songs];
  const from=Number(index), to=from+(action==='moveUp'?-1:1);
  if (!songs[from]) return;
  if (action==='removeSong') songs.splice(from,1);
  else if(songs[to]) [songs[to],songs[from]]=[songs[from],songs[to]];
  saveTape({...tape,songs});
  refresh();
  if (action!=='removeSong') {
    const row=main.querySelectorAll('.song-row')[to];
    (row.querySelector(`[data-action="${action}"]:not(:disabled)`)||row.querySelector('button:not(:disabled)'))?.focus();
  } else notify('已移出歌单');
}
function addTo(tape,song) {
  if (tape.songs.length>=40) throw new Error('歌单已经有 40 首了。');
  if (tape.songs.includes(song)) throw new Error('歌单里已经有这首了。');
  const updated={...tape,songs:[...tape.songs,song]};
  saveTape(updated);
  const picker=$('#chooseSong');
  if (!picker) closeDialog();
  if (page==='mix'||page==='collection') refresh();
  if (picker) {
    showChoices(updated,picker.value);
    alertUser('已添加《'+refs.get(song).name+'》 · '+updated.songs.length+' / 40');
    picker.focus({preventScroll:true});
  } else notify('已加入「'+tape.name+'」');
}
async function copyField(input,message) {
  try {
    await navigator.clipboard.writeText(input.value);
    if (input.isConnected) alertUser(message);
  } catch {
    input.focus();input.select();
    if (input.isConnected) alertUser('内容已选中，请用系统菜单或 Ctrl / ⌘ + C 复制。');
  }
}

function actionFor(button) {
  const {action,id:key,ref}=button.dataset;
  switch (action) {
    case 'top':window.scrollTo({top:0});main.focus({preventScroll:true});break;
    case 'theme':{
      const theme=document.documentElement.dataset.theme==='night'?'day':'night';
      document.documentElement.dataset.theme=theme;
      document.querySelector('meta[name=theme-color]').content=theme==='night'?'#241913':'#fff8eb';
      try { localStorage.setItem('danstudio:theme',theme); } catch {}
      updateHeader();$('[data-action=theme]').focus({preventScroll:true});
      break;
    }
    case 'logView':
      Object.assign(notebook,{view:key,limit:20,day:'',query:''});refresh();break;
    case 'logMonth':
      Object.assign(notebook,{month:key,limit:20,day:'',query:''});refresh();break;
    case 'logDay':
      Object.assign(notebook,{day:key===notebook.day?'':key,limit:20,query:''});refresh();
      if (notebook.day&&matchMedia('(max-width:760px)').matches)
        $('#matchingLogs').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
      break;
    case 'moreLogs':{
      const pos=notebook.limit;
      notebook.limit+=20;
      $('#matchingLogs').innerHTML=journalResults(logCard);refreshCues();
      $('#matchingLogs').querySelectorAll('.log a')[pos*2]?.focus({preventScroll:true});
      break;
    }
    case 'monthPoster':calendarDialog();break;
    case 'monthTape':{
      const model=monthFor(shelf.logs,notebook.month);
      tapeForm({name:model.label+'的听记',tracks:model.tracks.slice(0,40)});
      break;
    }
    case 'budget':if(button.getAttribute('aria-pressed')!=='true')roll({minutes:Number(key)});break;
    case 'mixMood':if(button.getAttribute('aria-pressed')!=='true')roll({mood:key});break;
    case 'remix':roll({});break;
    case 'holdTrack':{
      const session=mixes.get(historyKey);
      const held=session.pins.includes(key);
      session.pins=held?session.pins.filter(id=>id!==key):[...session.pins,key];
      refresh();
      notify(held?'已取消保留':'已保留《'+refs.get(key).name+'》，换一批后留在开头');
      break;
    }
    case 'saveRoll':{
      const mix=mixSummary(mixes.get(historyKey));
      tapeForm({name:mix.name,tracks:mix.songs});break;
    }
    case 'shareRoll':share(null,mixSummary(mixes.get(historyKey)));break;
    case 'search':showSearch();break;
    case 'close':closeDialog();break;
    case 'term':
      $('#query').value=key;
      $('#results').innerHTML=searchResults(key);
      $('#query').focus();break;
    case 'resultFilter':
      $('#results').innerHTML=searchResults($('#query').value,key);
      $('#results').scrollTop=0;
      $('#results [aria-pressed=true]')?.focus({preventScroll:true});
      break;
    case 'random':randomDialog(key);break;
    case 'luckyRoute':navigate('#/route/'+randomPick(routes).id);break;
    case 'pick':selectPick(key);break;
    case 'shelfMood':
      homeState.mood=key;
      $('#moodShelf').outerHTML=shelfStrip(key);
      revealChoice($('#moodShelf .options'));
      restock($('#moodShelf .album-grid'));
      $('#moodShelf [aria-pressed=true]').focus({preventScroll:true});
      break;
    case 'filter':setFilter('mood',key);break;
    case 'likes':case 'later':updateSave(button,action,key);break;
    case 'jump':{
      const stop=document.getElementById(key);
      stop.focus({preventScroll:true});
      stop.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      break;
    }
    case 'checked':{
      const added=toggle('checked',key);
      refresh();
      if (added) confirmMark(document.activeElement);
      const finished=routeById.get(id).songs.every(t=>shelf.checked.includes(id+'/'+t.id));
      notify(finished?'这一程听完了！可以把它存为自己的歌单。':added?'已记下这一站':'已取消标记');
      break;
    }
    case 'resetRoute':confirmAction('从头再听？','只清除这条路线的进度，保留听记、收藏和歌单。','重新开始',()=>{
      change(s=>{s.checked=s.checked.filter(k=>!k.startsWith(key+'/'));});refresh();
    });break;
    case 'copyRoute':{
      const route=routeById.get(key);
      tapeForm({tracks:route.songs.map(s=>s.id),name:route.title});break;
    }
    case 'copyTape':{
      const tape=readTape(params);
      tapeForm({tracks:tape.songs,name:tape.name});break;
    }
    case 'share':share(key);break;
    case 'shareTape':share(null,key?findTape(key):readTape(params));break;
    case 'copy':copyField($('.share-url input'),'分享链接已复制');break;
    case 'pasteTape':importDialog(openDialog,tapeForm);break;
    case 'log':logForm(refs.get(key));break;
    case 'playCue':{
      const log=shelf.logs.find(l=>l.id===key);
      if(log?.cue)revisit(log,notify);
      else notify('这篇听记已经更新。请重新打开听记列表。');
      break;
    }
    case 'discardDraft':{
      const {id,ref}=$('#logForm').dataset;
      confirmAction('放弃这份草稿？','尚未保存的修改会丢失。','放弃',()=>{
        discardDraft(draftKey(id,ref));notify('草稿已清除');
      });break;
    }
    case 'editLog':{
      const log=shelf.logs.find(l=>l.id===key);
      logForm(refs.get(log.ref),log);break;
    }
    case 'deleteLog':confirmAction('删除这篇听记？','删除后无法撤销。其他日期的记录会保留。','删除',()=>{
      change(s=>{s.logs=s.logs.filter(l=>l.id!==key);});discardDraft(draftKey(key));refresh();notify('已删除听记');
    });break;
    case 'rate':{
      const input=$('input[name=stars]');
      input.value=input.value===key?'0':key;
      for(const star of dialog.querySelectorAll('[data-action=rate]')) {
        const active=Number(star.dataset.id)<=Number(input.value);
        star.setAttribute('aria-pressed',String(active));
        star.innerHTML=icon('star',25,active);
      }
      keepDraft();
      break;
    }
    case 'newTape':tapeForm({tracks:key?[key]:[]});break;
    case 'rename':tapeForm({tape:findTape(key)});break;
    case 'add':addSong(key);break;
    case 'batchLocal':batchDialog();break;
    case 'lookupLocal':pairDialog(Number(key));break;
    case 'matchLocal':{
      pairSong(Number(key),ref);
      closeDialog();notify(ref?'已关联《'+refs.get(ref).name+'》':'已取消关联');
      break;
    }
    case 'append':addTo(findTape(key),ref);break;
    case 'addToTape':picker(findTape(key));break;
    case 'moveUp':case 'moveDown':case 'removeSong':changeOrder(action,key);break;
    case 'deleteTape':confirmAction('删除「'+findTape(key).name+'」？','歌单将从这台设备移除。已经分享的链接仍然有效。','删除',()=>{
      change(s=>{s.tapes=s.tapes.filter(t=>t.id!==key);});navigate('#/collection/tapes',true);notify('歌单已删除');
    });break;
    case 'offline':openOffline(openDialog);break;
    case 'backup':download(new Blob([JSON.stringify(shelf,null,2)],{type:'application/json'}),'DanStudio-'+today()+'.json');break;
    case 'restore':$('#restoreInput').click();break;
    default:soundAction(button,notify,confirmAction);
  }
}

document.addEventListener('click',e=>{
  if (e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey) return;
  const link=e.target.closest('a[href]');
  if (link) {
    const href=link.getAttribute('href');
    if (navigator.onLine === false && link.protocol.startsWith('http') && link.origin !== location.origin) {
      e.preventDefault();
      alertUser('当前离线，恢复网络后即可前往外部平台。');
      return;
    }
    if (href.startsWith('#/')) {
      e.preventDefault();
      if (link.hasAttribute('data-back')&&[history.state?.parent?.split('?')[0],history.state?.parent].includes(href)) history.back();
      else if (href===lastPath) {closeDialog();main.focus({preventScroll:true});window.scrollTo(0,0);}
      else navigate(href);
    } else if (link.hasAttribute('data-studio')&&hasLocalQueue()) {
      e.preventDefault();
      const target=new URL(link.href);
      const hadFiles=pauseForExternal();
      if(hadFiles)target.searchParams.set('return','room');
      window.open(target.href,'_blank','noopener,noreferrer');
      if(hadFiles)notify('本机队列保留在这个标签页。');
    } else if(link.target==='_blank'&&hasLocalQueue()&&/^(music\.apple\.com|soundcloud\.com)$/.test(link.hostname)) {
      pauseForExternal();
    }
    return;
  }
  const button=e.target.closest('button[data-action]');
  if (!button||button.disabled) return;
  e.preventDefault();
  try {actionFor(button);} catch(err) {alertUser(err.message);}
});

document.addEventListener('submit',e=>{
  const form=e.target;
  e.preventDefault();
  const fields=new FormData(form), key=form.dataset.id;
  try {
    if (form.id==='logForm') {
      const log={id:key||newId(),ref:form.dataset.ref,date:fields.get('date'),stars:Number(fields.get('stars')),body:fields.get('body').trim()};
      if (fields.has('mark')) log.cue=readCue(fields.get('at'),fields.get('end'));
      saveLog(log);
      discardDraft(draftKey(key,form.dataset.ref));
      closeDialog();refresh();notify('听记已存到「我的唱片柜」');
    } else if (form.id==='tapeForm') {
      const name=fields.get('name').trim();
      if (!name) {alertUser('请先输入歌单名');return;}
      const tape={name,id:key||newId(),songs:key?findTape(key).songs:form.dataset.keys.split(',').filter(Boolean)};
      saveTape(tape);
      if(form.hasAttribute('data-from-paste'))resetPaste();
      closeDialog();
      if (key) refresh();else navigate('#/mix/'+tape.id);
      notify(key?'已修改歌单名':'歌单已存到「我的唱片柜」');
    }
  } catch (err) {alertUser(err.message);}
});
document.addEventListener('input',e=>{
  const field=e.target;
  if (field.matches('#tapeForm[data-from-paste] input[name=name]'))rememberPasteName(field.value);
  if (field.id==='logQuery') {
    notebook.query=field.value;
    notebook.limit=20;
    $('#matchingLogs').innerHTML=journalResults(logCard);refreshCues();
  }
  if (field.closest('#logForm')) {
    if (field.name==='mark') {
      const controls=$('#cueFields');
      controls.hidden=!field.checked;
      if(field.checked)controls.scrollIntoView({block:'nearest'});
    }
    keepDraft();
  }
  if (field.id==='query') {
    $('#results').innerHTML=searchResults(field.value);
    $('#results').scrollTop=0;
  }
  if(field.id==='localQuery')showPairings(Number(field.dataset.id),field.value);
  if (field.id==='chooseSong') {
    showChoices(findTape(field.dataset.id),field.value);
    $('#chooseResults').scrollTop=0;
  }
});
document.addEventListener('change',e=>{
  const field=e.target;
  if (field.id==='journalMonth') {
    Object.assign(notebook,{month:field.value,limit:20,day:'',query:''});refresh();
  }
  if (field.id==='freshOnly') roll({fresh:field.checked});
  if (field.id==='preferLater') roll({prefer:field.checked});
  if (field.id==='artistFilter') setFilter('artist',field.value);
  if (field.id==='sortFilter') setFilter('order',field.value);
  if (field.id==='restoreInput') {restore(field.files[0]);field.value='';}
});
document.addEventListener('keydown',e=>{
  if (!e.isComposing&&dialog.open&&e.key==='Escape') {e.preventDefault();closeDialog();return;}
  if (e.isComposing||dialog.open||e.target.closest('input,textarea,select,[contenteditable]')) return;
  if ((e.key==='/'&&!e.ctrlKey&&!e.metaKey)||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')) {
    e.preventDefault();showSearch();
  }
});
render();

function showPairings(i,query) {
  const list=query.trim()?search(query).filter(x=>x.group==='songs').map(x=>x.item):
    [...new Set([...filenameCandidates(fileFor(i).name).map(t=>t.id),...shelf.later,...shelf.likes,'freudian.1','freudian.2','v-japanese-denim','freudian.9'])].map(k=>refs.get(k)).filter(t=>t?.album);
  $('#pairResults').innerHTML=list.length?list.map(t=>`<button class="result-row" data-action="matchLocal" data-id="${i}" data-ref="${t.id}">
    ${image(t.album)}<span><strong>${esc(displayName(t))}</strong><small>${esc(t.artist.name+' · '+t.album.name)}</small></span>
    ${icon(t===pairedSong(i)?'check':'link',17)}</button>`).join(''):empty('没有找到曲目','换个歌名、音乐人或专辑名试试。');
  $('#pairResults').scrollTop=0;
}
function pairDialog(i) {
  const file=fileFor(i);
  if(!file)return;
  const song=pairedSong(i);
  openDialog('关联曲目',`<p>${esc(file.name)}</p>
    <p class="fine">${song?'当前关联《'+esc(displayName(song))+'》。':''}只在这个标签页匹配，不上传文件或文件名。</p>
    <label class="search-field">${icon('search',18)}
      <input id="localQuery" data-id="${i}" aria-label="查找要关联的曲目" type="search" maxlength="100" autocomplete="off" placeholder="搜索歌名、专辑或音乐人">
    </label>
    <div class="results" id="pairResults"></div>
    ${song?`<button class="underlink" data-action="matchLocal" data-id="${i}" data-ref="">取消关联</button>`:''}`,'wide-dialog','#localQuery');
  showPairings(i,'');
}

function batchDialog() {
  const {free,matches}=batchCandidates();
  const title='按文件名匹配';
  if(!matches.length) {
    openDialog(title,`<p>这批文件里没有能唯一对应的曲目。碰到重名、多个版本或同一首歌的多个文件时，请点队列里的「关联曲目」手动选。</p>
      <p class="fine">只比较文件名，如 Daniel Caesar - Best Part.mp3。文件和文件名都留在本机。</p>
      <div class="actions"><button class="btn" data-action="close">回到队列</button></div>`);
    return;
  }
  openDialog(title,`<p>${free} 个待关联文件里有 ${matches.length} 个匹配。请核对版本，取消勾选不合适的曲目。</p>
    <p class="fine">只比较本机文件名，不识别录音内容。已有的关联会保留，刷新后需要重新选择文件。</p>
    <div class="results matches">${matches.map(({song,file},i)=>`
      <label class="result-row">
        <input type="checkbox" name="bind" value="${i}" checked>
        ${image(song.album)}<span>
          <strong>${esc(displayName(song))}</strong>
          <small>${esc(song.artist.name+' · '+song.album.name)}</small>
          <small class="filename">${esc(file.name)}</small>
        </span>
      </label>`).join('')}</div>
    <div class="actions">
      <button class="btn" id="applyBatch">关联所选</button>
      <button class="text-link" data-action="close">取消</button>
    </div>`,'wide-dialog');
  const list=$('.matches'), save=$('#applyBatch');
  const checked=()=>[...list.querySelectorAll('input:checked')].map(item=>matches[Number(item.value)]);
  const update=()=>{
    const n=checked().length;
    save.disabled=!n;
    save.textContent='关联所选 · '+n;
  };
  list.onchange=update;
  save.onclick=()=>{
    try {
      const rows=checked();
      applyBatch(rows);
      closeDialog();
      notify('已关联 '+rows.length+' 首，刷新后需重新选择文件。');
    } catch (err) { alertUser(err.message); }
  };
  update();
}

function imageActions(canvas,save,name) {
  const frame=save.parentElement;
  frame.querySelector('.send-image')?.remove();
  save.disabled=true;
  canvas.toBlob(blob=>{
    if (!canvas.isConnected) return;
    if (!blob) {save.textContent='生成失败，请重试';return;}
    save.onclick=()=>download(blob,name);
    save.textContent=save.id==='saveMonth'?'保存月历':'保存海报';
    save.disabled=false;
    if (!navigator.share||!navigator.canShare) return;
    const file=new File([blob],name,{type:'image/png'});
    if(!navigator.canShare({files:[file]}))return;
    const button=document.createElement('button');
    button.className='text-link send-image';
    button.innerHTML=icon('share',17)+'发送图片';
    button.onclick=async()=>{
      try {await navigator.share({files:[file]});}
      catch (err) {
        if(err.name!=='AbortError'&&canvas.isConnected)alertUser('暂时无法发送图片，请试试保存到本机。');
      }
    };
    frame.append(button);
  });
}

function calendarDialog() {
  const model=monthFor(shelf.logs,notebook.month);
  if(!model.entries.length){notify('这个月还没有听记。');return;}
  const data=monthPrint(model);
  openDialog('月历海报',`<div id="preview" aria-live="polite"></div>
    <div class="options" id="paperOptions">
      <button class="choice" id="lightPrint">奶油白</button>
      <button class="choice" id="darkPrint">夜幕紫</button>
    </div>
    <p class="fine">每个有听记的日子取一张封面。图片包含日期和统计，不含听记正文、星级或时间标记。</p>
    <div class="actions"><button class="btn" id="saveMonth" disabled>生成中…</button></div>`,'share-modal calendar-print');
  const preview=$('#preview'),save=$('#saveMonth');
  const light=$('#lightPrint'),dark=$('#darkPrint');
  let version=0;
  async function renderPaper(night) {
    const turn=++version;
    light.setAttribute('aria-pressed',String(!night));
    dark.setAttribute('aria-pressed',String(night));
    save.disabled=true;
    save.textContent='生成中…';
    preview.replaceChildren();
    save.parentElement.querySelector('.send-image')?.remove();
    dialog.querySelector('.dialog-message').textContent='';
    try {
      const {drawCalendar}=await import('./poster.js');
      const canvas=await drawCalendar(data,night);
      if(!preview.isConnected||version!==turn)return;
      preview.replaceChildren(canvas);
      imageActions(canvas,save,'DanStudio-'+data.month+(night?'-Night':'')+'.png');
    } catch {
      if(!preview.isConnected||version!==turn)return;
      save.textContent='暂时无法生成';
      alertUser('封面未能全部加载。请检查网络或更新离线唱片库，然后点纸色重试。');
    }
  }
  light.onclick=()=>renderPaper(false);
  dark.onclick=()=>renderPaper(true);
  renderPaper(document.documentElement.dataset.theme==='night');
}
