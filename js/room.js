import { duration, refs, displayName, pathOf } from './catalog.js';
import { icon, iconBtn, esc, two, image } from './ui.js';
import { suggestFiles } from './matching.js';
import { cueLabel, validCue, validGap, fitsCue } from './cues.js';
import { tone, presets, bands, scenes, levels, startEngine, stopBed, startBed, measure } from './sound.js';

const $=s=>document.querySelector(s);
const audio=$('#localAudio'), files=$('#audioInput'), player=$('#player');
const queue=[];
const bindings=new WeakMap();
const unusable=new WeakMap();
let selection=0;
let targetId='',sequence=null,targetCue=null,pendingCue=null;
let index=-1, url='', request=0, peaks=null, status='', start=null, end=null, rate=1;
let frame=0, interval=null, sleepAt=0, sleepCheck=null;
let notify=()=>{}, analyser=null, canProcess=true;
const file=()=>queue[index];
export const fileFor=i=>queue[i];
export const pairedSong=i=>refs.get(bindings.get(queue[i]));
const localIndex=id=>queue.findIndex(f=>bindings.get(f)===id);
// Keep the requested song IDs. Resolving them again includes files paired mid-playback.
const order=()=>sequence?playable(sequence):queue;
const sameOrder=ids=>sequence?.length===ids.length && sequence.every((id,i)=>id===ids[i]);
const position=()=>order().indexOf(file());
const playable=ids=>ids.map(id=>queue[localIndex(id)]).filter(Boolean);
const stepTrack=(delta,cycle=false)=>{
  const files=order();
  const pos=position()+delta;
  const track=files[cycle?(pos+files.length)%files.length:pos];
  return queue.indexOf(track);
};
const length=()=>Number.isFinite(audio.duration)?audio.duration:0;
const looped=()=>start!==null && end!==null;
const bedName=()=>scenes.find(([id])=>id===tone.ambience)?.[1] || '';
const nameOf=f=>f.name.replace(/\.[a-z0-9]{1,6}$/i,'') || f.name;
const stamp=sec=>sec===null?'—':duration(sec)+'.'+Math.floor(sec*10)%10;
export const hasLocalQueue=()=>queue.length>0||!!tone.ambience;

const landscape={
  rain:'<path d="M3 22a7 7 0 0 1 6-11 10 10 0 0 1 20 1 6 6 0 1 1 2 11H9M13 27l-4 8m13-8-4 8m13-8-4 8"/>',
  shore:'<path d="M5 16q2-11 18-11a7 7 0 1 0 6 12M2 22q4-4 9 0t9 0 9 0 9 0M2 31q4-4 9 0t9 0 9 0 9 0"/>',
  needle:'<circle cx="16" cy="23" r="13"/><circle cx="16" cy="23" r="4"/><path d="M10 17q3-3 6-3M34 10v12l-11 6M22 26l-3 2 2 4 3-2Z"/><circle cx="34" cy="7" r="3"/>',
};
function bedButtons() {
  return scenes.map(([id,name])=>`<button class="scene ${id}" aria-pressed="${tone.ambience===id}" data-action="scene" data-id="${id}">
    <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${landscape[id]}</svg>
    <strong>${name}</strong><span>${icon(tone.ambience===id?'pause':'play',14)} ${tone.ambience===id?'关闭':'播放'}</span>
    </button>`).join('');
}
function panel() {
  const current=file();
  if (!current) return `<div class="deck-empty">
    <div class="reels" aria-hidden="true"><i></i><i></i></div>
    <div><h2>放一首自己的歌</h2>
    <p>把音频拖到这里，或从设备选择。<br>可以变速、调音色、循环一小段。</p>
    <button class="btn" data-action="chooseAudio">${icon('plus',17)}选择本机音频</button></div>
    </div>`;
  const matched=pairedSong(index);
  return `<div class="now-playing">
    <div class="deck-top"><span>${icon('tape',21)} ${sequence?'歌单顺序':'本机音频'}　${two(position()+1)} / ${two(order().length)}</span>
      <span id="fileStatus" role="status">${esc(status)}</span></div>
    <h2>${esc(matched?.name||nameOf(current))}</h2>
    ${matched?`<div class="paired-info"><a href="${pathOf(matched)}">${esc(matched.artist.name)} · ${esc(matched.album.name)} →</a><button data-action="log" data-id="${matched.id}">${icon('edit',15)} 写听记</button></div>`:''}
    <div class="waveform"><canvas id="waveform" aria-hidden="true"></canvas>
      <i class="loop-band" id="segment" hidden></i>
      <i id="needle"></i>
      <input id="seek" type="range" min="0" step=".01" aria-label="本机音频播放进度" max="${length()}" value="${audio.currentTime}" ${length()?'':'disabled'}>
    </div>
    <div class="timecode"><span id="elapsed">${duration(audio.currentTime)}</span><span id="total">${duration(length())}</span></div>
    <div class="transport">
      <div class="speed"><select aria-label="播放速度" id="speed">${[.5,.75,.9,1,1.1,1.25,1.5,2].map(speed=>`<option value="${speed}" ${rate===speed?'selected':''}>${speed}×</option>`).join('')}</select></div>
      <div class="transport-buttons">
        ${iconBtn('previousAudio','','上一首','prev',order().length<2?'disabled':'')}
        ${iconBtn('playLocal','',audio.paused?'播放本机音频':'暂停本机音频',audio.paused?'play':'pause','','icon-btn big-play')}
        ${iconBtn('nextAudio','','下一首','next',order().length<2?'disabled':'')}
      </div>
      <button class="loop-button" data-action="repeatLocal" aria-pressed="${audio.loop}">${icon('loop',16)}单曲</button>
    </div></div>`;
}
function loopControls() {
  return `<div class="loop-tools">
      <strong>片段循环</strong>
      <button class="choice" data-action="loopA" aria-pressed="${start!==null}">设 A　${stamp(start)}</button>
      <button class="choice" data-action="loopB" aria-pressed="${end!==null}" ${start===null?'disabled':''}>设 B　${stamp(end)}</button>
      <button class="underlink" data-action="loopOff" ${start===null?'disabled':''}>清除</button>
    </div>
    <small>${looped()?'正在循环 A 到 B。拖到区间外可退出循环。':'在时间轴上选起点，点「设 A」，再选终点点「设 B」。'}</small>`;
}
function queueRows() {
  return queue.map((f,i)=>`<li>
    <button data-action="queueTrack" data-id="${i}" ${i===index?'aria-current="true"':''}>
    <span>${i===index?icon('wave',19):two(i+1)}</span>
    <strong>${esc(f.name)}${pairedSong(i)?`<small>${esc(displayName(pairedSong(i))+' · '+pairedSong(i).artist.name)}</small>`:''}</strong></button>
    <button class="bind-file" data-action="lookupLocal" data-id="${i}">${pairedSong(i)?'已关联':'关联曲目'}</button>
    ${iconBtn('dropTrack',i,'移除 '+f.name,'close')}</li>`).join('');
}
const volumeRow=()=>`<div class="volume-line">
  ${iconBtn('muteLocal','',tone.muted?'取消静音':'静音',tone.muted?'mute':'volume')}
  <label>总音量<input id="masterVolume" type="range" min="0" max="100" value="${tone.volume}"></label>
  <output for="masterVolume">${tone.muted?'静音':tone.volume+'%'}</output></div>`;
function equalizer() {
  return `<section class="equalizer well">
    <div class="section-head"><h2>三段均衡器</h2>
      <button class="text-link" data-action="bypass" aria-pressed="${tone.dry}">${tone.dry?'恢复调音':'对比原声'}</button>
    </div>
    <div class="eq-presets">${presets.map(([label,...values],i)=>
      `<button class="choice" data-action="preset" data-id="${i}" aria-pressed="${!tone.dry&&tone.values.every((v,n)=>v===values[n])}">${label}</button>`).join('')}</div>
    ${bands.map(([label],i)=>`<label class="band">${label}
      <input id="band${i}" type="range" min="-10" max="10" step="1" data-band="${i}" value="${tone.values[i]}">
      <output for="band${i}">${tone.values[i]} dB</output></label>`).join('')}
    <small>只调节本机文件。对比原声会暂时跳过三段增益。</small>
  </section>`;
}
export function roomPage() {
  return `<div id="listening" class="block first">
    <header class="page-title"><div><h1>听音室</h1><p>音频留在设备上。切换唱片和歌单时可以继续听，刷新后需重新选择。</p></div>
    <a class="text-link" href="./studio.html" data-studio>${icon('wave',19)}Daniel 合成混音台 ${icon('open',15)}</a></header>
    <div class="room-grid">
      <div>
        <section id="drop" aria-label="本机播放器">
          <div id="deck" class="deck">${panel()}</div>
          <div id="ab" ${file()?'':'hidden'}>${loopControls()}</div>
          ${volumeRow()}
        </section>
        <section id="queueBlock" ${queue.length?'':'hidden'}>
          <div class="section-head"><h2>播放队列</h2><div class="actions">
            <button data-action="chooseAudio" class="text-link">${icon('plus',16)}添加</button>
            <button data-action="clearAudio" class="underlink">清空</button></div></div>
          <p class="fine">关联曲目后，可以从歌曲页或歌单播放本机文件。关联只在本标签页保留。</p>
          <button id="pairBatch" data-action="batchLocal" class="choice">${icon('link',16)}按文件名匹配</button>
          <div id="queueMode"></div><ol class="queue" id="queue">${queueRows()}</ol>
        </section>
      </div>
      <div>
        <section class="scenes well">
          <div class="section-head"><h2>留一点背景声</h2>${icon('spark',22,true)}</div>
          <p>点一下就能听。也可以放在自己的录音下面。</p>
          <div id="scenes">${bedButtons()}</div>
          <label class="band">背景声<input type="range" min="0" max="100" value="${tone.texture}" id="texture"><output for="texture">${tone.texture}%</output></label>
        </section>
        <section class="timer">
          <label for="snooze">${icon('clock',19)}定时暂停</label><small id="countdown"></small>
          <select id="snooze">${[0,10,20,30,45,60,90].map(v=>`<option value="${v}">${v?v+' 分钟':'关闭'}</option>`).join('')}</select>
        </section>
        <div id="eq" ${file()&&canProcess?'':'hidden'}>${equalizer()}</div>
      </div>
    </div>
    <p class="fine">支持浏览器可以播放的 MP3、WAV、M4A 等文件。长录音和大文件只显示进度刻度。背景声由浏览器实时合成。</p>
    </div>`;
}

function paint() {
  const canvas=$('#waveform');
  if(!canvas) return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h) return;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const g=canvas.getContext('2d');
  g.scale(dpr,dpr);
  const bars=Math.min(360,Math.floor(w/4));
  const unit=w/bars;
  const max=peaks?.length ? Math.max(...peaks,.01):1;
  for(let x=0;x<bars;x++) {
    const value=peaks?peaks[Math.floor(x*peaks.length/bars)]/max:0;
    const height=peaks?Math.max(2,h*.88*Math.sqrt(value)):x%10===0?18:5;
    g.fillStyle=peaks?'#f9c186':'#d9b493bd';
    g.fillRect(unit*x,h/2-height/2,Math.max(1,unit-1.6),height);
  }
}
function currentTime() {
  const progress=length()?Math.max(0,Math.min(1,audio.currentTime/length())):0;
  player.style.setProperty('--position',progress*100+'%');
  const seek=$('#seek');
  if(!seek)return;
  seek.disabled=!length();
  seek.max=length();
  seek.value=audio.currentTime;
  seek.setAttribute('aria-valuetext',duration(audio.currentTime)+' / '+duration(length()));
  $('#needle').style.left=progress*100+'%';
  $('#total').textContent=duration(length());
  $('#elapsed').textContent=duration(audio.currentTime);
}
function updateLoop() {
  if(!$('#ab'))return;
  $('#ab').innerHTML=loopControls();
  const bar=$('#segment');
  if(bar) {
    bar.hidden=start===null||!length();
    if(!bar.hidden) {
      bar.style.left=(100*start/length())+'%';
      bar.style.width=(100*((end??length())-start)/length())+'%';
    }
  }
}
function loopTick() {
  if(looped()&&!audio.paused&&audio.currentTime>=end) audio.currentTime=start;
}
function step() {
  frame=0;
  if(audio.paused||!file())return;
  loopTick();currentTime();
  if($('#listening')) frame=requestAnimationFrame(step);
}

function updateControls() {
  const playing=file()&&!audio.paused;
  for(const btn of document.querySelectorAll('[data-action=playLocal]')) {
    const title=playing?'暂停本机音频':'播放本机音频';
    btn.setAttribute('aria-label',title);btn.title=title;
    btn.innerHTML=icon(playing?'pause':'play',21);
  }
  if($('#fileStatus')) $('#fileStatus').textContent=status;
  if($('#queue')) {
    $('#queue').innerHTML=queueRows();
    $('#pairBatch').hidden=!queue.some(f=>!bindings.has(f));
    $('#queueMode').innerHTML=sequence?'<p class="fine">仅播放已关联的曲目。<button class="underlink" data-action="queueAll">恢复完整队列</button></p>':'';
  }
  if($('#scenes')) $('#scenes').innerHTML=bedButtons();
  if($('#ab')) $('#ab').hidden=!file();
  if($('#eq')) $('#eq').hidden=!file()||!canProcess;
  if($('#queueBlock')) $('#queueBlock').hidden=!queue.length;
  if($('#snooze')) {
    const selected=sleepAt?lastTimer:0;
    $('#snooze').value=selected;
    timerTick();
  }
  updateDock();
}
function updateDock() {
  updateLocalButtons();
  const hide=!!$('#listening')||!hasLocalQueue();
  document.body.classList.toggle('docked',!hide);
  player.hidden=hide;
  if(hide) {player.replaceChildren();return;}
  const playing=file()&&!audio.paused;
  const selected=pairedSong(index);
  const title=file()?(selected?.name||nameOf(file())):bedName();
  const pieces=[file()?(playing?'播放中':'已暂停'):'',file()?bedName():'背景声',[start,end].every(t=>t!==null)?'A–B':''].filter(Boolean).join(' · ');
  player.innerHTML=`<div class="wrap play-bar">
    <a href="#/room" aria-label="回到听音室，${esc(title)}">
      ${selected?image(selected.album):'<img src="./favicon.svg" width="44" height="44" alt="">'}<span><strong>${esc(title)}</strong><small>${esc(pieces)} · 听音室</small></span>
    </a>
    <div class="dock-controls">
    ${order().length>1?iconBtn('previousAudio','','上一首','prev'):''}
    ${file()?iconBtn('playLocal','',playing?'暂停本机音频':'播放本机音频',playing?'pause':'play','','icon-btn big-play'):''}
    ${order().length>1?iconBtn('nextAudio','','下一首','next'):''}
    ${tone.ambience?iconBtn('scene',tone.ambience,'关闭'+bedName(),file()?'wave':'pause'):''}
    ${iconBtn('muteLocal','',tone.muted?'取消静音':'静音',tone.muted?'mute':'volume')}
    </div></div>`;
  currentTime();
}

function refreshDeck() {
  if($('#deck')) {
    $('#deck').innerHTML=panel();
    if(analyser)analyser.disconnect();
    if($('#waveform'))analyser?.observe($('#waveform'));
    updateLoop();currentTime();paint();
  }
  updateControls();
}
function setStatus(text) {
  status=text;
  if($('#fileStatus'))$('#fileStatus').textContent=text;
}
function ensure() {
  try { canProcess=startEngine(audio); } catch { canProcess=false; }
  if(!canProcess) {audio.volume=tone.volume/100;audio.muted=tone.muted;}
  return canProcess;
}
function play() {
  if(!file())return;
  ensure();
  const token=request;
  audio.play().catch(e=>{
    if(token===request && e.name!=='AbortError') {
      setStatus(e.name==='NotAllowedError'?'请点播放继续':'无法播放，请换一个音频文件');
      notify(status);
    }
  });
}

function choose(n,auto,cue=null) {
  request++;
  pendingCue=cue;
  audio.pause();
  if(url) {
    audio.removeAttribute('src');audio.load();
    URL.revokeObjectURL(url);url='';
  }
  peaks=null;start=end=null;
  index=n;
  if(file()) {
    ensure();
    setStatus('正在读取…');
    url=URL.createObjectURL(file());
    audio.src=url;
    audio.defaultPlaybackRate=rate;
    audio.playbackRate=rate;
    audio.load();
    if(auto)play();
  }
  refreshDeck();
}
function enqueue(list) {
  const accepted=[...list].filter(f=>f.size>0&&(f.type.startsWith('audio/')||/\.(mp3|wav|ogg|flac|m4a|aac|webm|aiff?|opus)$/i.test(f.name)));
  if(!accepted.length) {notify('请选择 MP3、WAV、M4A 等音频文件。');return;}
  const empty=!queue.length;
  const added=accepted.slice(0,Math.max(0,200-queue.length));
  queue.push(...added);
  sequence=null;
  if(empty)choose(0,false);
  else refreshDeck();
  if(added.length<list.length) notify('已加入 '+added.length+' 首。忽略了非音频或超出 200 首的部分。');
  else if(empty) notify('已读取 '+added.length+' 首，点击播放开始听。');
  else notify('队列已添加 '+added.length+' 首');
}

files.addEventListener('change',()=>{enqueue(files.files);files.value='';});
audio.addEventListener('loadedmetadata',()=>{
  if(!file()||url!==audio.currentSrc)return;
  const token=request;
  currentTime();
  if(pendingCue) {
    const cue=pendingCue;
    pendingCue=null;
    playCue(cue);
  }
  if(!canProcess){setStatus('基础播放模式');return;}
  setStatus('分析波形…');
  measure(file(),length(),values=>{
    if(token!==request||audio.error)return;
    peaks=values;paint();
    setStatus(values?'音频波形':'时间刻度');
  });
});
audio.addEventListener('error',()=>{
  if(!url||!audio.error||!file())return;
  unusable.set(file(),0);
  pendingCue=null;
  setStatus('无法解码，请换一个文件');
  notify(status);
  updateControls();
});
audio.addEventListener('play',()=>{
  clearInterval(interval);
  interval=setInterval(loopTick,50);
  if(!frame)step();
  updateControls();
});
audio.addEventListener('pause',()=>{
  clearInterval(interval);
  cancelAnimationFrame(frame);frame=0;
  currentTime();updateControls();
});
audio.addEventListener('timeupdate',()=>{loopTick();currentTime();});
audio.addEventListener('ended',()=>{
  if(looped()){audio.currentTime=start;play();return;}
  if(index>=0&&stepTrack(1)>=0) choose(stepTrack(1),true);
  else updateControls();
});
function volumeUI() {
  levels();
  if(!canProcess){audio.volume=tone.volume/100;audio.muted=tone.muted;}
  const v=$('.volume-line');
  if(v) {
    const b=v.querySelector('button');
    b.innerHTML=icon(tone.muted?'mute':'volume');
    b.title=tone.muted?'取消静音':'静音';b.setAttribute('aria-label',b.title);
    v.querySelector('output').textContent=tone.muted?'静音':tone.volume+'%';
  }
  updateDock();
}

let lastTimer=0;
function timerTick() {
  if(sleepAt&&Date.now()>=sleepAt) {
    clearInterval(sleepCheck);
    sleepAt=0;lastTimer=0;
    if($('#snooze'))$('#snooze').value='0';
    stopBed();audio.pause();updateControls();notify('定时结束，已暂停全部声音。');
  }
  if($('#countdown'))$('#countdown').textContent=sleepAt?'剩余 '+duration(Math.ceil((sleepAt-Date.now())/1000)):'';
}
function snooze(minutes) {
  clearInterval(sleepCheck);
  lastTimer=minutes;
  sleepAt=minutes?Date.now()+minutes*60000:0;
  if(minutes)sleepCheck=setInterval(timerTick,1000);
  timerTick();
}
document.addEventListener('visibilitychange',timerTick);
window.addEventListener('pagehide',ev=>{
  stopBed();audio.pause();
  if(!ev.persisted&&url) URL.revokeObjectURL(url);
});
window.addEventListener('pageshow',ev=>{ if(ev.persisted)updateControls(); });

export function leaveRoom() {
  cancelAnimationFrame(frame);frame=0;
  analyser?.disconnect();analyser=null;
  queueMicrotask(updateDock);
}
export function attachRoom(message) {
  notify=message;
  const panel=$('#listening');
  if (window.ResizeObserver) analyser=new ResizeObserver(paint);
  if ($('#waveform')) analyser?.observe($('#waveform'));
  updateControls();updateLoop();currentTime();paint();
  if(!audio.paused) step();
  panel.addEventListener('input',e=>{
    const field=e.target;
    const n=Number(field.value);
    if(field.id==='seek'&&length()) {
      if(looped()&&(n<start||n>=end)) {start=end=null;updateLoop();}
      audio.currentTime=Math.min(n,length());
      currentTime();
    } else if(field.id==='masterVolume') {
      tone.muted=false;tone.volume=n;volumeUI();
    } else if(field.id==='texture') {
      tone.texture=n;levels();field.nextElementSibling.textContent=n+'%';
    } else if(field.hasAttribute('data-band')) {
      const band=Number(field.dataset.band);
      tone.values[band]=n;
      tone.dry=false;
      levels();
      field.nextElementSibling.textContent=n+' dB';
      const bypass=$('[data-action=bypass]');
      bypass.setAttribute('aria-pressed','false');bypass.textContent='对比原声';
      document.querySelectorAll('.eq-presets .choice').forEach((b,i)=>{
        b.setAttribute('aria-pressed',String(presets[i].slice(1).every((v,j)=>tone.values[j]===v)));
      });
    }
  });
  panel.addEventListener('change',e=>{
    const field=e.target;
    if(field.id==='speed') {rate=Number(field.value);audio.playbackRate=rate;}
    if(field.id==='snooze')snooze(Number(field.value));
  });
  const drop=$('#drop');
  drop.addEventListener('dragover',e=>{
    if(!e.dataTransfer.types.includes('Files'))return;
    e.preventDefault();drop.classList.add('dragging');
  });
  drop.addEventListener('dragleave',e=>{
    if(!drop.contains(e.relatedTarget))drop.classList.remove('dragging');
  });
  drop.addEventListener('drop',e=>{
    e.preventDefault();
    drop.classList.remove('dragging');
    if(e.dataTransfer.files.length)enqueue(e.dataTransfer.files);
  });
}

export function soundAction(button,message,confirm) {
  notify=message;
  const {action,id}=button.dataset;
  const n=Number(id);
  const scope=button.closest('#player')||$('#listening');
  const keyboard=button.matches(':focus-visible');
  switch(action) {
    case 'chooseAudio':files.click();break;
    case 'selectLocal':selection++;targetId=id;targetCue=null;$('#pairInput').click();break;
    case 'playBound':{
      const assigned=localIndex(id);
      if(assigned===index){if(audio.paused)play();else audio.pause();}
      else if(assigned>=0){sequence=null;choose(assigned,true);}
      break;
    }
    case 'playSequence':{
      const keys=button.closest('[data-local-songs]').dataset.localSongs.split(',');
      const selected=playable(keys);
      if(selected.length) {
        if(sameOrder(keys)){if(audio.paused)play();else audio.pause();}
        else {sequence=keys;audio.loop=false;choose(queue.indexOf(selected[0]),true);}
      }
      break;
    }
    case 'playLocal':if(audio.paused)play();else audio.pause();break;
    case 'muteLocal':tone.muted=!tone.muted;volumeUI();break;
    case 'previousAudio':case 'nextAudio':
      if(order().length>1)choose(stepTrack(action==='previousAudio'?-1:1,true),!audio.paused);
      break;
    case 'repeatLocal':
      audio.loop=!audio.loop;
      if(audio.loop){start=end=null;updateLoop();}
      button.setAttribute('aria-pressed',String(audio.loop));
      notify(audio.loop?'已开启单曲循环':'已恢复顺序播放');break;
    case 'loopA':
      if(!length()||!validGap(audio.currentTime,length())) {notify('请在结束前至少 0.25 秒选择起点。');break;}
      start=audio.currentTime;end=null;audio.loop=false;
      $('[data-action=repeatLocal]').setAttribute('aria-pressed','false');
      updateLoop();break;
    case 'loopB':
      if(start===null||!length()||!validGap(start,audio.currentTime)) {notify('终点要比 A 至少晚 0.25 秒。');break;}
      end=audio.currentTime;audio.currentTime=start;updateLoop();currentTime();
      if(audio.paused)play();break;
    case 'loopOff':start=end=null;updateLoop();break;
    case 'preset':case 'bypass':
      if(action==='preset'){tone.values=presets[n].slice(1);tone.dry=false;}
      else tone.dry=!tone.dry;
      levels();
      $('#eq').innerHTML=equalizer();break;
    case 'queueAll':sequence=null;refreshDeck();break;
    case 'queueTrack':
      if(sequence){sequence=null;refreshDeck();}
      if(n===index) {if(audio.paused)play();else audio.pause();}
      else if(queue[n]) choose(n,true);
      break;
    case 'dropTrack':{
      const wasPlaying=!audio.paused;
      sequence=null;
      queue.splice(n,1);
      if(index===n)choose(Math.min(queue.length-1,n),wasPlaying);
      else {if(n<index)index--;refreshDeck();}
      break;
    }
    case 'clearAudio':
      confirm('清空播放队列？','本机原文件会保留。清空后需要重新选择音频。','清空',()=>{
        sequence=null;queue.length=0;choose(-1,false);audio.loop=false;
        notify('已清空播放队列');
      });
      break;
    case 'scene':
      if(tone.ambience===id) stopBed();
      else if(ensure()) {
        startBed(id);
        if(tone.muted||!tone.volume||!tone.texture) notify('当前音量已关闭，请调整总音量或背景声。');
      } else notify('当前浏览器不支持实时音效。');
      updateControls();break;
    default:return;
  }
  if(keyboard&&scope&&!button.isConnected) {
    const target=scope.querySelector(`[data-action="${action}"][data-id="${id}"]`)||scope.querySelector('[data-action=chooseAudio]');
    target?.focus({preventScroll:true});
  }
}

export function pauseForExternal() {
  const hadFiles=queue.length>0;
  audio.pause();
  stopBed();
  updateControls();
  return hadFiles;
}

export function batchCandidates() {
  return suggestFiles(queue.map((file,index)=>({file,index,song:pairedSong(index)})));
}
export function applyBatch(matches) {
  if (!matches.length) throw new Error('请先勾选要关联的文件。');
  for (const row of matches) {
    if (queue[row.index]!==row.file || pairedSong(row.index) || localIndex(row.song.id)>=0)
      throw new Error('队列有变化，请重新匹配。');
  }
  for (const row of matches) bindings.set(row.file,row.song.id);
  refreshDeck();
}
export function pairSong(i,id) {
  const f=queue[i];
  if(!f)throw new Error('文件已移出队列。');
  if(!id)bindings.delete(f);
  else {
    const song=refs.get(id);
    if(!song?.album)throw new Error('未找到这首歌。');
    const other=localIndex(id);
    if(other>=0&&other!==i)throw new Error('这首歌已关联其他文件。请先取消之前的关联。');
    bindings.set(f,id);
  }
  if(sequence&&!order().includes(file()))sequence=null;
  refreshDeck();
}
function updateLocalButtons() {
  refreshCues();
  document.querySelectorAll('[data-local-songs]').forEach(slot=>{
    const keys=slot.dataset.localSongs.split(',').filter(Boolean);
    const tracks=playable(keys);
    let content='';
    if (slot.hasAttribute('data-one')) {
      const id=keys[0];
      if(!tracks.length) {
        content=`<button data-action="selectLocal" data-id="${id}" class="text-link">${icon('phones',17)}用本机文件听这首</button><small>仅本次访问有效</small>`;
      } else {
        const active=tracks[0]===file()&&!audio.paused;
        content=`<button data-action="playBound" data-id="${id}" class="text-link">${icon(active?'pause':'play',16)}${active?'暂停本机音频':'播放本机音频'}</button>
          <button data-action="selectLocal" data-id="${id}" class="underlink">更换文件</button>
          <a href="#/room" class="text-link">听音室 ${icon('right',16)}</a>`;
      }
    } else if (tracks.length) {
      const active=!audio.paused&&sameOrder(keys);
      content=`<button class="text-link" data-action="playSequence">${icon(active?'pause':'play',17)}${active?'暂停本机歌单':'按顺序播放已关联的 '+tracks.length+' 首'}</button>
        <a class="underlink" href="#/room">去听音室管理</a>`;
    }
    if(content!==slot.innerHTML)slot.innerHTML=content;
  });
}
function needsNewFile(i,cue) {
  const f=queue[i];
  return unusable.has(f)&&!fitsCue(cue,unusable.get(f));
}

// Check the length before replacing an association. A corrupt or too-short file
// should leave the previous choice intact and the chooser available to retry.
function probeLength(picked) {
  return new Promise(resolve=>{
    const probe=document.createElement('audio');
    const src=URL.createObjectURL(picked);
    const timer=setTimeout(()=>done(0),12000);
    const done=seconds=>{
      clearTimeout(timer);
      probe.onerror=probe.onloadedmetadata=null;
      probe.removeAttribute('src');
      probe.load();
      URL.revokeObjectURL(src);
      resolve(Number.isFinite(seconds)?seconds:0);
    };
    probe.preload='metadata';
    probe.onloadedmetadata=()=>done(probe.duration);
    probe.onerror=()=>done(0);
    probe.src=src;
  });
}

$('#pairInput').addEventListener('change',async()=>{
  const input=$('#pairInput');
  const picked=input.files[0];
  input.value='';
  if(!picked||!refs.get(targetId)?.album)return;
  if(!picked.size||!(picked.type.startsWith('audio/')||/\.(mp3|wav|ogg|flac|m4a|aac|webm|aiff?|opus)$/i.test(picked.name))) {
    notify('请选择浏览器支持的音频文件。');return;
  }
  const cue=targetCue, id=targetId;
  targetCue=null;
  if(cue||localIndex(id)>=0) {
    const token=request, generation=++selection;
    ensure();
    const seconds=await probeLength(picked);
    if(generation!==selection||request!==token)return;
    if(!seconds){notify('无法解码，请重新选择可播放的文件。');return;}
    if(cue&&!fitsCue(cue,seconds)) {
      notify('标记超出了这个文件的长度。请重选文件或编辑听记。');
      return;
    }
  }
  const previous=localIndex(id);
  if(previous<0&&queue.length>=200){notify('队列已有 200 首，请先在听音室移除一些文件。');return;}
  const i=previous<0?queue.length:previous;
  queue[i]=picked;
  bindings.set(picked,id);
  sequence=null;
  audio.loop=false;
  choose(i,!cue,cue);
  if(!cue)notify('仅在当前标签页关联《'+refs.get(id).name+'》');
});

export function refreshCues() {
  for(const slot of document.querySelectorAll('[data-cue-ref]')) {
    const prompt=slot.querySelector('.cue-prompt');
    const i=localIndex(slot.dataset.cueRef);
    const cue={at:Number(slot.dataset.cueAt),end:slot.dataset.cueEnd?Number(slot.dataset.cueEnd):null};
    const label=i<0?'选文件回听':needsNewFile(i,cue)?'换文件回听':'回听';
    if(prompt.textContent!==label)prompt.textContent=label;
  }
}

export function momentOf(id) {
  if(!length()||audio.error||audio.ended||pairedSong(index)?.id!==id)return null;
  const cue=looped()?{at:start,end}:{at:audio.currentTime,end:null};
  return validCue(cue)?cue:null;
}

function playCue(cue) {
  if(!fitsCue(cue,length())) {
    audio.pause();
    start=end=null;
    audio.loop=false;
    unusable.set(file(),length());
    refreshDeck();
    notify('标记超出了这个文件的长度。可点「换文件回听」，也可编辑听记。');
    return;
  }
  audio.loop=false;
  start=cue.end===null?null:cue.at;
  end=cue.end===null?null:Math.min(length(),cue.end);
  audio.currentTime=cue.at;
  play();
  refreshDeck();
  notify((end===null?'从这里回听 · ':'循环回听 · ')+cueLabel(cue));
}

export function revisit(log,message) {
  notify=message;
  const i=localIndex(log.ref);
  if(i<0||needsNewFile(i,log.cue)) {
    selection++;
    targetId=log.ref;
    targetCue=log.cue;
    $('#pairInput').click();
  } else {
    sequence=null;
    if(i===index&&length()&&!audio.error) playCue(log.cue);
    else choose(i,false,log.cue);
  }
}
