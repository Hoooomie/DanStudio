import { refs, routes } from './catalog.js';
import { validCue } from './cues.js';

export const STORE_KEY = 'danstudio:shelf:1';
const steps = new Set(routes.flatMap(route => route.songs.map(song => route.id + '/' + song.id)));
const entryId = value => typeof value === 'string' && /^[a-z0-9-]{6,70}$/i.test(value);
const isDate = x => typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString().startsWith(x);
export function today(date = new Date()) {
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
export function newId() { return crypto.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2); }
export function emptyShelf() {
  return { version: 1, likes: [], later: [], checked: [], logs: [], tapes: [] };
}

function check(ok) { if (!ok) throw new Error('这份文件不是有效的 DanStudio 备份。原有记录未改动。'); }
function uniqueList(list, valid, max) {
  check(Array.isArray(list) && list.length <= max && list.every(valid) && new Set(list).size === list.length);
  return [...list];
}

// Only reconstruct allowed fields. Neither imported HTML nor file paths enter the UI.
export function validateShelf(data) {
  check(data && data.version === 1);
  const out = emptyShelf();
  for (const key of ['likes','later']) out[key]=uniqueList(data[key], ref => refs.has(ref), refs.size);
  out.checked=uniqueList(data.checked, id=>steps.has(id), steps.size);
  check(Array.isArray(data.logs) && data.logs.length<=5000);
  check(Array.isArray(data.tapes) && data.tapes.length<=200);
  out.logs=data.logs.map(l=>{
    check(l && entryId(l.id) && refs.has(l.ref) && isDate(l.date) && typeof l.body==='string' &&
      l.body.length<=800 && Number.isInteger(l.stars) && l.stars>=0 && l.stars<=5);
    const log={id:l.id,ref:l.ref,date:l.date,body:l.body,stars:l.stars};
    if (l.cue!=null) {
      check(refs.get(l.ref).album && validCue(l.cue));
      log.cue={at:l.cue.at,end:l.cue.end};
    }
    return log;
  });
  out.tapes=data.tapes.map(t=>{
    check(t && entryId(t.id) && typeof t.name==='string' && t.name.trim() && t.name.length<=50);
    return {id:t.id,name:t.name.trim(),songs:uniqueList(t.songs,s=>!!refs.get(s)?.album,40)};
  });
  for (const key of ['logs','tapes']) check(new Set(out[key].map(v=>v.id)).size===out[key].length);
  return out;
}

export function mergeShelves(current, imported) {
  const next=validateShelf(current), incoming=validateShelf(imported);
  for (const key of ['likes','later','checked']) next[key]=[...new Set([...next[key],...incoming[key]])];
  for (const key of ['logs','tapes']) {
    const existing = new Set(next[key].map(item=>item.id));
    next[key].push(...incoming[key].filter(item=>!existing.has(item.id)));
  }
  return validateShelf(next);
}

function readSaved() {
  const saved = localStorage.getItem(STORE_KEY);
  return saved===null ? emptyShelf() : validateShelf(JSON.parse(saved));
}
export let shelf=emptyShelf();
export let temporary=false;
try {
  shelf=readSaved();
} catch {
  // Don't overwrite unreadable data, and keep private browsing usable.
  temporary=true;
}

export function change(update) {
  const draft=temporary ? validateShelf(shelf) : readSaved();
  update(draft);
  const clean=validateShelf(draft);
  if (!temporary) {
    try { localStorage.setItem(STORE_KEY,JSON.stringify(clean)); }
    catch { throw new Error('浏览器没有保存成功。请检查可用空间或站点存储权限。'); }
  }
  shelf=clean;
}

export function toggle(key,id) {
  let active;
  change(s=>{
    active=!s[key].includes(id);
    s[key]=active ? [id,...s[key]] : s[key].filter(x=>x!==id);
  });
  return active;
}

export function saveLog(log) {
  change(s=>{
    const i=s.logs.findIndex(l=>l.id===log.id);
    if (i>=0) s.logs[i]=log;
    else s.logs.unshift(log);
    s.later=s.later.filter(id=>id!==log.ref);
  });
}
export function progress(route) {
  const checked = route.songs.map(song=>shelf.checked.includes(route.id+'/'+song.id));
  return {checked,count:checked.filter(Boolean).length,next:checked.indexOf(false)};
}
export function saveTape(tape) {
  change(s=>{
    const i=s.tapes.findIndex(t=>t.id===tape.id);
    if (i>=0) s.tapes[i]=tape;
    else s.tapes.unshift(tape);
  });
}
export function listenForUpdates(callback) {
  window.addEventListener('storage', e=>{
    if (!temporary && (e.key===STORE_KEY || e.key===null)) {
      try { shelf=readSaved(); callback(); } catch { temporary=true; }
    }
  });
}
