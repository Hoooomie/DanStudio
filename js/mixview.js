import { moods, duration } from './catalog.js';
import { icon, esc, back, songLine, empty } from './ui.js';
import { budgets, durationOf } from './mixtape.js';
import { shelf } from './shelf.js';

const colors={warm:'#ffc577',late:'#bdbae6',groove:'#ffa07a',blue:'#98c6db',soft:'#c7d695',dream:'#edb4ce'};
function cassette(session) {
  const {minutes,mood,tracks}=session;
  const full=durationOf(tracks);
  const side=session.turn%2?'A':'B';
  return `<div class="cartridge-wrap" aria-hidden="true">
    <div class="cartridge" style="--label:${colors[mood]||'#ffc67b'};--turn:${session.turn*32}deg">
      <i class="stud"></i><i class="stud"></i><i class="stud"></i><i class="stud"></i>
      <div class="cassette-label">
        <div class="hand-title"><b>${side}</b> <span>${moods[mood]||'随心听'}　${duration(full)}</span></div>
        <div class="ribbon"><i></i><span></span><i></i></div>
        <div class="tape-foot">DanStudio <small>${tracks.length} TRACKS</small><strong>C-${minutes}</strong></div>
      </div>
      <div class="cassette-base"><i></i><i></i><i></i><i></i></div>
    </div></div>`;
}
export function shortCut() {
  return `<div class="time-picker">
    <div>${icon('tape',24)} <h3>还有几分钟？</h3><span>按时长和心情组一份歌单</span></div>
    <div>${[10,20,30].map(n=>`<a href="#/mixtape?minutes=${n}" class="choice">${n} 分钟</a>`).join('')}
    <a class="text-link" href="#/mixtape">自己选 ${icon('right',16)}</a></div>
  </div>`;
}
export function composer(session) {
  const {minutes,mood,prefer,fresh,pins,tracks}=session;
  const values={'':'随心听',...moods};
  const total=durationOf(tracks);
  const chosen=tracks.filter(t=>shelf.later.includes(t.id)||shelf.later.includes(t.album.id)).length;
  const fixedTime=durationOf(tracks.filter(t=>pins.includes(t.id)));
  return `${back('#/routes','导听路线')}
    <section class="make-mix" style="--label:${colors[mood]||'#ffc67b'}">
      <div>
        <h1>按时长选歌</h1>
        <p>挑个心情，组一份能在这段时间里听完的歌单。</p>
        <fieldset><legend>留给音乐的时间</legend>
          <div class="options">${budgets.map(n=>`<button class="choice" data-action="budget" data-id="${n}"
            aria-pressed="${minutes===n}" ${fixedTime>n*60?'disabled title="已保留的歌超过此时长"':''}>${n} 分钟</button>`).join('')}</div>
        </fieldset>
        <fieldset><legend>想要的听感</legend><div class="options">
          ${Object.entries(values).map(([k,n])=>`<button class="choice" data-action="mixMood" data-id="${k}" aria-pressed="${mood===k}">${n}</button>`).join('')}
        </div></fieldset>
        <div class="mix-checks">
          <label><input type="checkbox" id="preferLater" ${prefer?'checked':''}>优先从「想听」选</label>
          <label><input type="checkbox" id="freshOnly" ${fresh?'checked':''}>跳过写过听记或标记听过的歌${pins.length?'（已保留的除外）':''}</label>
        </div>
      </div>
      ${cassette(session)}
    </section>
    <section class="block mix-result">
      <div class="section-head">
        <div><h2>${tracks.length} 首 · ${duration(total)}</h2>
          <small role="status">${minutes*60===total?'刚好 '+minutes+' 分钟':minutes+' 分钟内还剩 '+duration(minutes*60-total)}${pins.length?' · 保留 '+pins.length+' 首':''}${chosen?' · 来自想听 '+chosen+' 首':''}</small>
        </div>
        <div class="actions">
          <button class="btn outlined" data-action="remix">${icon('shuffle',17)}换一批</button>
          ${tracks.length?`<button class="btn" data-action="saveRoll">${icon('tape',17)}存为歌单</button>
            <button class="text-link" data-action="shareRoll">${icon('share',17)}分享</button>`:''}
        </div></div>
      <div class="local-songs" data-local-songs="${tracks.map(t=>t.id).join(',')}"></div>
      ${tracks.length?`<p class="fine">点「保留」后换一批，这首歌会排在开头。时长按发行目录估算，点击外链可前往音乐平台。</p>
        <div class="song-list">${tracks.map(t=>{
          const held=pins.includes(t.id);
          return songLine(t,{cover:true,controls:`<button class="hold-track choice" data-action="holdTrack" aria-pressed="${held}" data-id="${t.id}" aria-label="${held?'取消保留':'保留'} ${esc(t.name)}">${icon('pin',15,held)}${held?'已保留':'保留'}</button>
            <a class="icon-btn" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer" title="前往音乐平台" aria-label="前往音乐平台听 ${esc(t.name)}">${icon('open',18)}</a>`});
        }).join('')}</div>`:empty('这个条件暂时选不出歌','试试关闭「跳过听过的歌」，或换一种听感。')}
    </section>`;
}
