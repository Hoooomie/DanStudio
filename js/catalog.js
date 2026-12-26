import { releases, singles } from './releases.js';
import { artists, notes, moods, routes } from './guide.js';
import { ERAS, VAULT_ITEMS, COLLABORATORS } from './data.js';

export { moods, routes };
export const vault = VAULT_ITEMS;
export const credits = COLLABORATORS;

// Normalize for matching only. Display and share the original spellings.
export function fold(value) {
  return String(value).toLowerCase().replace(/r\s*&\s*b/g,'rnb').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/['.‘’]/g, '').replace(/[^a-z0-9\u3400-\u9fff]+/g, ' ').trim();
}
const artistList = Object.entries(artists).map(([id,[name, pick, bio]]) =>
  ({ id, name, pick, bio, records: [], appearances: [], alias: fold(name) }));
export const artistById = new Map(artistList.map(a => [a.id, a]));
export { artistList };
export const albums = [];
export const songs = [];
export const refs = new Map();
export const routeById = new Map(routes.map(r => [r.id, r]));

for (const [id, raw] of Object.entries(releases)) {
  const [tags, accent, summary, lead, first, next, second] = notes[id];
  const artist = artistById.get(raw.artist);
  const album = {
    id, artist, name: raw.title, edition: raw.edition, date: raw.date,
    year: raw.date.slice(0,4), url: raw.url, source: raw.source || raw.url,
    cover: `./covers/${id}.jpg`, accent, summary, tags: tags.split(' '),
    tracks: [], seconds: 0, lead, next,
  };
  artist.records.push(album);
  albums.push(album);
  refs.set(id, album);
  const prompts = new Map([[lead, first], [next, second]]);
  for (const [i, [title, seconds, appleId, by]] of raw.tracks.entries()) {
    const n = i + 1;
    const name = title.replace(/\s*[(\[]feat\..*?[)\]]/i, '').replace(' [Bonus]', '');
    const feat = title.match(/[(\[]feat\. (.*?)[)\]]/i)?.[1];
    const others = [feat, by?.replace(artist.name, '').replace(/^[\s&,]+|[\s&,]+$/g, '')].filter(Boolean).join(' & ');
    // Exact names, not substring matches (e.g. H.E.R. must not match "mother").
    const guests = artistList.filter(a => a !== artist && others.split(/\s*(?:,|&)\s*/).some(g => fold(g) === a.alias));
    const track = {
      id: `${id}.${n}`, n, album, artist, title, name, seconds, others, guests, bonus: title.includes('[Bonus]'),
      prompt: prompts.get(n), url: appleId ? `${album.url}?i=${appleId}` : album.url,
    };
    album.tracks.push(track);
    album.seconds += seconds;
    guests.forEach(a => a.appearances.push(track));
    songs.push(track);
    refs.set(track.id, track);
  }
}

export const singleTracks = [];
const palettes = {
  'v-japanese-denim': ['#e9aa6f','warm soft'],
  'v-wont-live-here': ['#bfb0d6','blue soft'],
  'v-who-hurt-you': ['#c2a3d4','late dream'],
  'v-waiting-in-vain': ['#ddc371','groove warm'],
};
for (const spec of vault.filter(v=>singles[v.id])) {
  const {id,title:name,desc:prompt}=spec;
  const [release,date,url,appleId,seconds,n]=singles[id];
  const artist=artistById.get('daniel');
  const [accent,tags]=palettes[id];
  const album={id,name:release+' · 单曲',artist,cover:`./covers/${id}.jpg`,source:url,url,
    year:date.slice(0,4),date,accent,tags:tags.split(' '),tracks:[]};
  const song={id,single:true,album,artist,prompt,n,seconds,name,title:name,others:'',guests:[],url:`${url}?i=${appleId}`};
  album.tracks.push(song);
  singleTracks.push(song);
  songs.push(song);
  refs.set(id,song);
}

export function displayName(item) {
  if (!item.album) return item.name;
  return [item.name,item.others?'与 '+item.others:'',item.bonus?'加曲':''].filter(Boolean).join(' · ');
}

for (const route of routes) {
  route.songs = route.stops.map(([id, cue]) => {
    const song = refs.get(id);
    if (!song.prompt) song.prompt = cue;
    return song;
  });
  route.seconds = route.songs.reduce((n,s) => n+s.seconds,0);
}

export function coverOf(item) { return item.album || item; }
export function pathOf(item) { return `#/${item.album ? 'song' : 'album'}/${item.id}`; }
export function inStudio(item) {
  return !item.single && item.artist.id === 'daniel';
}
export function studioLink(item) {
  return `./studio.html?album=${coverOf(item).id}&track=${item.n || 1}`;
}
export function duration(seconds) {
  if (!Number.isFinite(seconds)) return '–:––';
  return `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
}
export function timeLabel(seconds) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} 分钟`;
  return `${Math.floor(minutes / 60)} 小时` + (minutes % 60 ? ` ${minutes % 60} 分钟` : '');
}

export function nextRecords(album, limit=4) {
  // Each recommendation has a visible, verifiable reason.
  const candidates = [];
  for (const other of albums) {
    if (other.artist === album.artist) continue;
    const shared = album.tags.filter(t => other.tags.includes(t));
    const out = album.tracks.find(t => t.guests.includes(other.artist));
    const back = other.tracks.find(t => t.guests.includes(album.artist));
    const weight = shared.length + (out ? 6 : 0) + (back ? 1 : 0);
    if (!weight) continue;
    let reason = shared.map(t => moods[t]).join('、')+' 的听感';
    if (out) reason = `《${out.name}》的合作歌手`;
    if (back && !out) reason = `${album.artist.name} 也唱了《${back.name}》`;
    candidates.push({record: other, reason, weight, incoming:!!back&&!out});
  }
  const picked = new Set();
  let incomingSeen=false;
  return candidates.sort((a,b) => b.weight-a.weight).filter(c => {
    if (c.incoming && incomingSeen) return false;
    if (picked.has(c.record.artist)) return false;
    picked.add(c.record.artist);
    if(c.incoming)incomingSeen=true;
    return true;
  }).slice(0,limit);
}

const index = [];
function entry(group,item,title,other) {
  index.push({group,item,title:fold(title),terms:fold(title+' '+other)});
}
artistList.forEach(a => entry('artists',a,a.name,a.id+' '+a.bio));
albums.forEach(a => entry('albums',a,a.name,[a.artist.name,a.year,a.edition,...a.tags.map(k=>moods[k])].join(' ')));
songs.forEach(s => {
  const studio=inStudio(s)?ERAS.find(e=>e.id===s.album.id)?.tracks[s.n-1]:null;
  const extra=studio?[...studio.writers,...studio.producers,studio.sampleInfo].join(' '):'';
  entry('songs',s,s.name,[s.artist.name,s.album.name,s.others,s.album.year,s.bonus?'加曲 bonus':'',extra].join(' '));
});
vault.filter(v=>!singles[v.id]).forEach(v => entry('vault',v,v.title,[v.categoryLabel,...v.feats,...v.producers,v.instruments,v.sampleNote].join(' ')));
credits.forEach(c => entry('credits',c,c.name,c.role+' '+c.detail));
routes.forEach(r => entry('routes',r,r.title,r.label+' '+r.intro));
export function search(q) {
  const term = fold(q);
  if (!term) return [];
  const parts = term.split(' ');
  const artist=artistList.find(a=>a.alias===term);
  const matches = index.filter(x => {
    if(artist && ['albums','artists','songs'].includes(x.group)) {
      return x.item===artist||x.item.artist===artist||x.item.guests?.includes(artist);
    }
    if(artist&&x.group==='credits') return (' '+x.terms+' ').includes(' '+term+' ');
    return parts.every(p => /^[a-z0-9]{1,3}$/.test(p)
      ? (' '+x.terms+' ').includes(' '+p+' ') : x.terms.includes(p));
  });
  const rank = x => x.title === term ? 0 : x.title.startsWith(term) ? 1 : x.title.includes(term) ? 2 : 3;
  return matches.sort((a,b) => rank(a)-rank(b));
}

export function randomPick(records, except) {
  const rest = records.filter(a => a.id!==except);
  return rest.length ? rest[Math.floor(Math.random()*rest.length)] : records[0];
}
export function asSongs(keys) { return keys.map(k=>refs.get(k)).filter(x=>x?.album); }
// Stable release codes for dense QR posters. Only append to this list; old
// links must keep their meaning when the catalog is sorted or extended.
const releaseCodes=('birds praise pilgrim freudian casestudy neverenough spergy orange blonde ctrl sos process lahai '+
  'isolation redmoon sonder wasteland larger taketime giveortake beloved rose mother heaven gold apollo gemini her '+
  'back ego hive fin broken alpha cyan v-japanese-denim v-wont-live-here v-who-hurt-you v-waiting-in-vain').split(' ');
const codes='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function shortKey(id) {
  const song=refs.get(id);
  if(!song?.album)return '';
  const album=codes[releaseCodes.indexOf(song.album.id)];
  const slot=codes[song.single?0:song.n];
  return album&&slot?album+slot:'';
}
function fullKey(pair) {
  const id=releaseCodes[codes.indexOf(pair[0])];
  const slot=codes.indexOf(pair[1]);
  if(!id || slot<0)return '';
  return slot?id+'.'+slot:id;
}
export function tapeLink(tape) {
  const plain = '#/tape?'+new URLSearchParams({name:tape.name, songs:tape.songs.join(',')});
  if(plain.length<=183) return plain;
  const keys=tape.songs.map(shortKey);
  if (keys.includes('')) return plain;
  // UTF-8 keeps long Chinese titles within the QR space without any URL shortener.
  const title=btoa(String.fromCharCode(...new TextEncoder().encode(tape.name)))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return '#/tape?v=1&n='+title+'&s='+keys.join('');
}
export function readTape(params) {
  let songs = params.get('songs')?.split(',') || [];
  let name = params.get('name')?.trim();
  if(params.has('v')) {
    const keys=params.get('s')||'', title=params.get('n')||'';
    if (params.get('v')!=='1'||name||songs.length||!/^[a-zA-Z0-9_-]{2,80}$/.test(keys)||keys.length%2||
      !/^[a-zA-Z0-9_-]{1,200}$/.test(title)) return null;
    try {
      const bytes=atob(title.replaceAll('-','+').replaceAll('_','/'));
      name=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bytes,c=>c.charCodeAt(0))).trim();
      songs=keys.match(/../g).map(fullKey);
    } catch {return null;}
  }
  if (!name || name.length>50 || !songs.length || songs.length>40 || new Set(songs).size!==songs.length ||
      songs.some(key=>!refs.get(key)?.album)) return null;
  return {name,songs};
}
