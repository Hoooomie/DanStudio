import { refs, displayName, asSongs } from './catalog.js';
import { pastedTracks, trackSheet } from './matching.js';
import { esc, icon, image } from './ui.js';

const $=q=>document.querySelector(q);
export function textOption({route,ref,tape}) {
  const tracks=route?.songs || (tape?asSongs(tape.songs):ref?.album?[ref]:ref?.tracks);
  if(!tracks?.length)return '';
  return `<details class="text-sheet">
    <summary>${tracks.length>1?'查看曲目表 · '+tracks.length+' 首':'复制歌名与音乐人'}</summary>
    <textarea readonly aria-label="曲目表" id="trackSheet" rows="${Math.min(tracks.length+1,5)}">${esc(trackSheet(tracks))}</textarea>
    <div class="sheet-tools">
      <button id="copySheet" class="text-link">${icon('list',17)}复制文字</button>
      <button id="saveSheet" class="text-link">${icon('download',17)}保存 TXT</button>
    </div>
  </details>`;
}

export function wireText({copy,download}) {
  const output=$('#trackSheet');
  if(!output)return;
  output.closest('details').addEventListener('toggle',e=>{
    if(e.currentTarget.open)$('#saveSheet').scrollIntoView({block:'nearest'});
  });
  $('#copySheet').onclick=()=>copy(output,'曲目文字已复制');
  $('#saveSheet').onclick=()=>download(new Blob([output.value],{type:'text/plain;charset=utf-8'}),'DanStudio-tracks.txt');
}

function row({line,matches},i) {
  const label=`第 ${i+1} 行 · ${esc(line)}`;
  if(!matches.length)return `<div class="paste-skip"><strong>${label}</strong><small>未匹配 · 跳过</small></div>`;
  if(matches.length===1) {
    const t=matches[0];
    return `<label class="result-row">
        <input type="checkbox" data-pasted value="${t.id}" checked>
        ${image(t.album)}
        <span><strong>${esc(displayName(t))}</strong><small>${esc(t.artist.name+' · '+t.album.name)}</small></span>
      </label>`;
  }
  return `<label class="paste-versions">${label}
    <select data-pasted>
      <option value="">多个版本，请选择或跳过</option>
      ${matches.map(t=>`<option value="${t.id}">${esc(displayName(t)+' · '+t.artist.name+' · '+t.album.name)}</option>`).join('')}
    </select>
  </label>`;
}

// Keep a pending import while the user checks the title. Never persist pasted text.
let pending={source:'',name:'',choices:new Map()};
export function resetPaste() { pending={source:'',name:'',choices:new Map()}; }
export function rememberPasteName(name) { pending.name=name; }
function keyedRows(lines) {
  const seen=new Map();
  return lines.map(r=>{
    const n=seen.get(r.line)||0;
    seen.set(r.line,n+1);
    return JSON.stringify([r.line,n]);
  });
}

export function importDialog(openDialog,tapeForm) {
  openDialog('粘贴曲目',`<p>每行一首。只在本机匹配店内收录的曲目，列表会按原顺序去重。</p>
    <label>歌名或「音乐人 — 歌名」
      <textarea id="pasteList" rows="4" autocomplete="off" spellcheck="false" placeholder="Daniel Caesar — Get You&#10;Best Part&#10;Sampha — Spirit 2.0"></textarea>
    </label>
    <div class="sheet-tools">
      <button class="underlink" id="fillExample">试用示例</button>
      <button class="underlink" id="clearPaste" hidden>清空输入</button>
      <small>暂存于本页，刷新清空</small>
    </div>
    <div id="pasteResults" class="results matches"></div>
    <div class="paste-finish"><small role="status" id="pasteStatus"></small>
      <button id="keepList" class="btn" disabled>下一步 · 命名</button>
    </div>`,'wide-dialog paste-dialog','#pasteList');
  const input=$('#pasteList'),results=$('#pasteResults'),status=$('#pasteStatus'),save=$('#keepList');
  input.value=pending.source;
  let tracks=[], keys=[];
  function count() {
    const selected=[...results.querySelectorAll('[data-pasted]')].filter(f=>f.type!=='checkbox'||f.checked)
      .map(f=>f.value).filter(id=>refs.get(id)?.album);
    tracks=[...new Set(selected)];
    const duplicate=selected.length-tracks.length;
    const skipped=results.children.length-selected.length;
    status.textContent=tracks.length>40?'每份歌单最多 40 首，请减少勾选。':
      ['已选 '+tracks.length+' 首',duplicate?'重复 '+duplicate+' 首':'',skipped?'未选 '+skipped+' 行':''].filter(Boolean).join(' · ');
    save.disabled=!tracks.length || tracks.length>40;
  }
  function match() {
    pending.source=input.value;
    $('#fillExample').hidden=!!input.value.trim();
    $('#clearPaste').hidden=!input.value;
    const scroll=results.scrollTop;
    try {
      const lines=pastedTracks(input.value);
      keys=keyedRows(lines);
      results.innerHTML=lines.map(row).join('');
      [...results.children].forEach((element,i)=>{
        const field=element.querySelector('[data-pasted]');
        if(!field||!pending.choices.has(keys[i]))return;
        const value=pending.choices.get(keys[i]);
        if(field.type==='checkbox')field.checked=!!value;
        else field.value=value;
      });
      results.scrollTop=scroll;
      count();
    } catch(err) {
      results.replaceChildren();
      tracks=[];
      save.disabled=true;
      status.textContent=err.message;
    }
  }
  $('#fillExample').onclick=()=>{input.value=input.placeholder;match();};
  input.oninput=match;
  results.onchange=()=>{
    const choices=new Map();
    [...results.children].forEach((element,i)=>{
      const field=element.querySelector('[data-pasted]');
      if(field)choices.set(keys[i],field.type==='checkbox'?field.checked:field.value);
    });
    pending.choices=choices;
    count();
  };
  $('#clearPaste').onclick=()=>{resetPaste();input.value='';match();input.focus();};
  save.onclick=()=>tapeForm({tracks,name:pending.name,fromPaste:true});
  match();
}
