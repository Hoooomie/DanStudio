import { duration } from './catalog.js';
import { icon, iconBtn, esc, two } from './ui.js';
import { tone, presets, bands, scenes, levels, startEngine, stopBed, startBed, measure } from './sound.js';

const $=s=>document.querySelector(s);
const audio=$('#localAudio'), files=$('#audioInput'), player=$('#player');
const queue=[];
let index=-1, url='', request=0, peaks=null, status='', start=null, end=null, rate=1;
let frame=0, interval=null, sleepAt=0, sleepCheck=null;
let notify=()=>{}, analyser=null, canProcess=true;
const file=()=>queue[index];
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
  return `<div class="now-playing">
    <div class="deck-top"><span>${icon('tape',21)} 本机音频　${two(index+1)} / ${two(queue.length)}</span>
      <span id="fileStatus" role="status">${esc(status)}</span></div>
    <h2>${esc(nameOf(current))}</h2>
    <div class="waveform"><canvas id="waveform" aria-hidden="true"></canvas>
      <i class="loop-band" id="segment" hidden></i>
      <i id="needle"></i>
      <input id="seek" type="range" min="0" step=".01" aria-label="本机音频播放进度" max="${length()}" value="${audio.currentTime}" ${length()?'':'disabled'}>
    </div>
    <div class="timecode"><span id="elapsed">${duration(audio.currentTime)}</span><span id="total">${duration(length())}</span></div>
    <div class="transport">
      <div class="speed"><select aria-label="播放速度" id="speed">${[.5,.75,.9,1,1.1,1.25,1.5,2].map(speed=>`<option value="${speed}" ${rate===speed?'selected':''}>${speed}×</option>`).join('')}</select></div>
      <div class="transport-buttons">
        ${iconBtn('previousAudio','','上一首','prev',queue.length<2?'disabled':'')}
        ${iconBtn('playLocal','',audio.paused?'播放本机音频':'暂停本机音频',audio.paused?'play':'pause','','icon-btn big-play')}
        ${iconBtn('nextAudio','','下一首','next',queue.length<2?'disabled':'')}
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
    <strong>${esc(f.name)}</strong><small>${(f.size/1048576).toFixed(1)} MB</small></button>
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
          <ol class="queue" id="queue">${queueRows()}</ol>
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
  if($('#queue')) $('#queue').innerHTML=queueRows();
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
  const hide=!!$('#listening')||!hasLocalQueue();
  document.body.classList.toggle('docked',!hide);
  player.hidden=hide;
  if(hide) {player.replaceChildren();return;}
  const playing=file()&&!audio.paused;
  const title=file()?nameOf(file()):bedName();
  const pieces=[file()?(playing?'播放中':'已暂停'):'',file()?bedName():'背景声',[start,end].every(t=>t!==null)?'A–B':''].filter(Boolean).join(' · ');
  player.innerHTML=`<div class="wrap play-bar">
    <a href="#/room" aria-label="回到听音室，${esc(title)}">
      <img src="./favicon.svg" width="44" height="44" alt=""><span><strong>${esc(title)}</strong><small>${esc(pieces)} · 听音室</small></span>
    </a>
    <div class="dock-controls">
    ${queue.length>1?iconBtn('previousAudio','','上一首','prev'):''}
    ${file()?iconBtn('playLocal','',playing?'暂停本机音频':'播放本机音频',playing?'pause':'play','','icon-btn big-play'):''}
    ${queue.length>1?iconBtn('nextAudio','','下一首','next'):''}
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

function choose(n,auto) {
  request++;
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
  if(empty)choose(0,false);
  else updateControls();
  if(added.length<list.length) notify('已加入 '+added.length+' 首。忽略了非音频或超出 200 首的部分。');
  else if(empty) notify('已读取 '+added.length+' 首，点击播放开始听。');
  else notify('队列已添加 '+added.length+' 首');
}

files.addEventListener('change',()=>{enqueue(files.files);files.value='';});
audio.addEventListener('loadedmetadata',()=>{
  if(!file()||url!==audio.currentSrc)return;
  const token=request;
  currentTime();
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
  if(index>=0&&index+1<queue.length) choose(index+1,true);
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
    case 'playLocal':if(audio.paused)play();else audio.pause();break;
    case 'muteLocal':tone.muted=!tone.muted;volumeUI();break;
    case 'previousAudio':case 'nextAudio':
      if(queue.length>1)choose((index+queue.length+(action==='previousAudio'?-1:1))%queue.length,!audio.paused);
      break;
    case 'repeatLocal':
      audio.loop=!audio.loop;
      if(audio.loop){start=end=null;updateLoop();}
      button.setAttribute('aria-pressed',String(audio.loop));
      notify(audio.loop?'已开启单曲循环':'已恢复顺序播放');break;
    case 'loopA':
      if(!length()||length()-audio.currentTime<.25) {notify('请在结束前至少 0.25 秒选择起点。');break;}
      start=audio.currentTime;end=null;audio.loop=false;
      $('[data-action=repeatLocal]').setAttribute('aria-pressed','false');
      updateLoop();break;
    case 'loopB':
      if(start===null||!length()||audio.currentTime-start<.25) {notify('终点要比 A 至少晚 0.25 秒。');break;}
      end=audio.currentTime;audio.currentTime=start;updateLoop();currentTime();
      if(audio.paused)play();break;
    case 'loopOff':start=end=null;updateLoop();break;
    case 'preset':case 'bypass':
      if(action==='preset'){tone.values=presets[n].slice(1);tone.dry=false;}
      else tone.dry=!tone.dry;
      levels();
      $('#eq').innerHTML=equalizer();break;
    case 'queueTrack':
      if(n===index) {if(audio.paused)play();else audio.pause();}
      else if(queue[n]) choose(n,true);
      break;
    case 'dropTrack':{
      const wasPlaying=!audio.paused;
      queue.splice(n,1);
      if(index===n)choose(Math.min(queue.length-1,n),wasPlaying);
      else {if(n<index)index--;refreshDeck();}
      break;
    }
    case 'clearAudio':
      confirm('清空播放队列？','本机原文件会保留。清空后需要重新选择音频。','清空',()=>{
        queue.length=0;choose(-1,false);audio.loop=false;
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
