import { coverOf, displayName, refs, fold } from './catalog.js';
import { shelf, today } from './shelf.js';
import { icon, esc, image, two } from './ui.js';

export const notebook={view:'list',month:'',day:'',query:'',limit:20};
export function byDate(logs) {
  return logs.slice().sort((a,b)=>b.date.localeCompare(a.date));
}

export function monthFor(logs,month,selected='') {
  const ordered=byDate(logs);
  const months=[...new Set(ordered.map(log=>log.date.slice(0,7)))].sort();
  const active=months.includes(month)?month:months.at(-1)||today().slice(0,7);
  const dates=new Map();
  const entries=ordered.filter(log=>log.date.startsWith(active+'-'));
  const tracks=new Set(),artists=new Set();
  for(const entry of entries) {
    const item=refs.get(entry.ref);
    if (item.album)tracks.add(item.id);
    artists.add(item.artist);
    if(!dates.has(entry.date))dates.set(entry.date,[]);
    dates.get(entry.date).push(entry);
  }
  const [year,n]=active.split('-').map(Number);
  const count=new Date(Date.UTC(year,n,0)).getUTCDate();
  const pad=(new Date(active+'-01T00:00:00Z').getUTCDay()+6)%7;
  const day=dates.has(selected)?selected:'';
  const label=year+' 年 '+n+' 月';
  return {months,active,pad,count,dates,entries,day,tracks:[...tracks],label,artists:artists.size};
}

export function searchLogs(logs,value) {
  const q=fold(value);
  const raw=value.trim().toLowerCase();
  if(!raw)return logs;
  if(/^\d{4}(?:-\d{2}){0,2}$/.test(raw))return logs.filter(log=>log.date.startsWith(raw));
  const rating=raw.match(/^([0-5])\s*星$/);
  if(rating)return logs.filter(log=>log.stars===Number(rating[1]));
  return logs.filter(log=>{
    const item=refs.get(log.ref);
    const text=[displayName(item),item.artist.name,coverOf(item).name,log.date,log.body,log.stars+' 星'].join(' ');
    if(text.toLowerCase().includes(raw))return true;
    const hay=fold(text);
    return q && q.split(' ').every(term=>hay.includes(term));
  });
}
function monthGrid(model) {
  const {months,active,pad,count,dates,day,tracks,label,artists,entries}=model;
  const i=months.indexOf(active);
  const monthLabel=m=>m.slice(0,4)+' 年 '+Number(m.slice(5))+' 月';
  return `<div class="calendar">
    <div class="calendar-tools">
      <button class="round" data-action="logMonth" data-id="${months[i-1]||''}" aria-label="上一个有听记的月份" ${i<=0?'disabled':''}>${icon('left',17)}</button>
      <select aria-label="听记月份" id="journalMonth">${months.map(m=>`<option value="${m}" ${m===active?'selected':''}>${monthLabel(m)}</option>`).join('')}</select>
      <button class="round" data-action="logMonth" data-id="${months[i+1]||''}" aria-label="下一个有听记的月份" ${i>=months.length-1?'disabled':''}>${icon('right',17)}</button>
    </div>
    <div class="calendar-grid" role="group" aria-label="${label}的听记">
      ${[...'一二三四五六日'].map(d=>`<span class="weekday">${d}</span>`).join('')}
      ${'<span></span>'.repeat(pad)}
      ${Array.from({length:count},(_,j)=>{
        const date=active+'-'+two(j+1);
        const set=dates.get(date);
        if(!set)return `<span class="blank-date">${j+1}</span>`;
        const album=coverOf(refs.get(set[0].ref));
        return `<button data-action="logDay" data-id="${date}" aria-pressed="${day===date}" aria-label="${j+1} 日，${set.length} 篇听记，${esc(album.name)}">
          ${image(album)}<span>${j+1}</span>${set.length>1?`<i>×${set.length}</i>`:''}
        </button>`;
      }).join('')}
    </div>
    <div class="minute-report"><strong>${dates.size} 天 · ${entries.length} 篇听记 · ${artists} 组音乐人</strong>
      <small>点封面查看当天记录，再点一次回到整月。</small>
    </div>
    <div class="calendar-actions">
      <button class="btn" data-action="monthPoster">${icon('download',17)}月历海报</button>
      ${tracks.length?`<button class="btn outlined" data-action="monthTape">${icon('tape',17)}本月歌单</button>`:''}
    </div>
    ${tracks.length?`
      <small>存为歌单时，按日期从近到远取${tracks.length>40?'最近 ':''}${Math.min(40,tracks.length)} 首不同单曲。专辑听记不计入。</small>`:''}
  </div>`;
}
function area() {
  if(notebook.view!=='month')return {entries:byDate(shelf.logs),label:'所有听记'};
  const model=monthFor(shelf.logs,notebook.month,notebook.day);
  if(!model.day)return {entries:model.entries,label:model.label};
  return {entries:model.dates.get(model.day),label:model.day};
}
export function journalResults(logCard) {
  const {entries,label}=area();
  const matches=searchLogs(entries,notebook.query);
  return `<div class="log-results-head">
    <strong>${label} · ${matches.length} 篇</strong>
    ${notebook.view==='month'&&notebook.day?'<button class="underlink" data-action="logDay" data-id="">查看整月</button>':''}
  </div>
  ${matches.length?matches.slice(0,notebook.limit).map(logCard).join(''):
    '<p class="fine">这一页没有符合的听记。换个关键词，或切换到全部记录。</p>'}
  ${notebook.limit<matches.length?`<button class="btn outlined" data-action="moreLogs">再显示 ${Math.min(20,matches.length-notebook.limit)} 篇</button>`:''}`;
}
export function journal(logCard) {
  const {view,query}=notebook;
  const model=monthFor(shelf.logs,notebook.month,notebook.day);
  notebook.month=model.active;
  notebook.day=model.day;
  return `<div class="book-head">
    <div class="options">
      <button class="choice" data-action="logView" data-id="list" aria-pressed="${view==='list'}">全部记录</button>
      <button class="choice" data-action="logView" data-id="month" aria-pressed="${view==='month'}">封面日历</button>
    </div>
    <button class="text-link" data-action="search">${icon('edit',17)}找歌写听记</button>
  </div>
  <div class="journal ${view==='month'?'monthly':''}">
    ${view==='month'?monthGrid(model):''}
    <div><label class="search-field">${icon('search',18)}
      <input type="search" id="logQuery" value="${esc(query)}" maxlength="100" autocomplete="off" placeholder="搜听记、歌名、音乐人或日期" aria-label="搜索听记">
    </label><div id="matchingLogs">${journalResults(logCard)}</div></div>
  </div>`;
}

// The printer only receives covers and totals. No note, rating, cue or local ID.
export function monthPrint(model) {
  const days=[...model.dates].map(([date,logs])=>({
    day:Number(date.slice(-2)), cover:coverOf(refs.get(logs[0].ref)).id,
  }));
  return {month:model.active, count:model.count, pad:model.pad, days,
    notes:model.entries.length, artists:model.artists};
}
