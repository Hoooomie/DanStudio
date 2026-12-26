import { refs, pathOf, fold } from './catalog.js';
import { esc, sourceLabel } from './ui.js';
import { encodePreset } from './preset.js';

const $=selector=>document.querySelector(selector);
const dialog=$('#studioDialog');

export function message(title,body) {
  $('#guideTitle').textContent=title;
  $('#guideBody').innerHTML=body;
  if(!dialog.open)dialog.showModal();
}
export function mixLink(era,track) {
  const page=new URL(location.pathname,location.origin);
  page.searchParams.set('album',era.id);page.searchParams.set('track',Number(track.num));
  return page;
}
export function sameWords(text,query) {
  const q=fold(query);
  if(!q)return !query;
  const terms=fold(text);
  return q.split(' ').every(p=>/^[a-z0-9]{1,3}$/.test(p)?(' '+terms+' ').includes(' '+p+' '):terms.includes(p));
}
export function songLinks(era,track) {
  const song=refs.get(era.id+'.'+Number(track.num));
  const source=sourceLabel(song);
  return `<a class="original-link" href="${esc(song.url)}" target="_blank" rel="noopener noreferrer">${source} 听原曲 ↗</a>
    <a class="entry-link" href="./${pathOf(song)}">曲目详情与听记 →</a>`;
}
export function initTools(state,engine,knobs,rerender) {
  $('.studio-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{
    const r=dialog.getBoundingClientRect();
    if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
  });
  $('#howTo').onclick=()=>message('第一次用混音台',`
    <ol>
      <li><strong>想听原曲</strong>　点曲目旁的 Apple Music 或 SoundCloud。原曲将在新标签页打开，播放条件由平台决定。</li>
      <li><strong>试听合成音</strong>　点「播放合成音」。切换专辑和曲目，听合成声部的音色与高低变化。这里没有原曲录音或独立人声。</li>
      <li><strong>调一遍</strong>　上下拖或按方向键调旋钮。混响改变空间感，滤波改变明暗，底噪增加磁带质感。静音会关闭一层，独奏只留下选中的层。</li>
      <li><strong>带走设置</strong>　复制设置链接，朋友打开后再点播放，可以用同一组参数试听。重置只影响当前曲目推子和四枚旋钮。</li>
    </ol>
    <p>曲目旁的小波形是装饰。顶部频谱在播放时才反映实时合成声音。</p>
    <a href="./#/room">去听音室播放自己的音频 →</a>`);
  $('#resetMix').onclick=()=>{
    for(const v of knobs.values()) v.set(v.initial);
    delete state.mixerState[state.selectedTrackKey];
    rerender();
    $('#studioStatus').textContent='旋钮和当前推子已还原';
  };
  $('#copyMix').onclick=()=>{
    const [album,num]=state.selectedTrackKey.split('::');
    const song=refs.get(album+'.'+Number(num));
    const mix=state.mixerState[state.selectedTrackKey];
    if(!mix||!song)return;
    const url=mixLink(song.album,{num});
    url.hash='mix='+encodePreset(engine.params,mix,Object.keys(mix.levels).length);
    message('分享混音设置',`
      <p>《${esc(song.name)}》的合成音色、旋钮、推子与静音独奏状态会随链接一起保存。打开后由听者手动播放。</p>
      <input id="mixUrl" type="text" readonly aria-label="混音设置链接" value="${esc(url.href)}">
      <button class="daw-btn" id="copyPreset" type="button">复制链接</button>
      <p id="copyState" role="status"></p>`);
    $('#copyPreset').onclick=async()=>{
      try{await navigator.clipboard.writeText(url.href);$('#copyState').textContent='链接已复制';}
      catch{$('#mixUrl').focus();$('#mixUrl').select();$('#copyState').textContent='已选中链接，请使用系统菜单复制。';}
    };
  };
  document.addEventListener('click',e=>{
    if(!e.target.closest('a.original-link'))return;
    if(navigator.onLine===false) {
      e.preventDefault();
      message('当前离线','<p>恢复网络后即可前往音乐平台。混音台和听音室仍然可以使用。</p>');
    } else if(engine.isPlaying)$('#playAmbientBtn').click();
  });
  window.addEventListener('pagehide',()=>{
    if(engine.isPlaying)$('#playAmbientBtn').click();
  });
}
