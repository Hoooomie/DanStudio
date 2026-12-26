import { fold, songs } from './catalog.js';

// Suggest from an exact title or artist/title combination only. No audio decoding,
// network requests or persisted file names. Repeated titles stay manual.
let names;
function makeIndex() {
  const index = new Map();
  function insert(text, track) {
    const token = fold(text);
    if (!token) return;
    if (!index.has(token)) index.set(token, new Set());
    index.get(token).add(track);
  }
  for (const track of songs) {
    const artist = track.artist.name;
    const titles = new Set([track.title, track.name]);
    if (track.others) {
      titles.add(track.name + ' feat ' + track.others);
      titles.add(track.name + ' ft ' + track.others);
    }
    for (const title of titles) {
      insert(title, track);
      insert(artist + ' ' + title, track);
      insert(title + ' ' + artist, track);
      insert(artist + ' ' + track.album.name + ' ' + title, track);
      if (track.others) {
        const credits=artist + ' ' + track.others;
        insert(credits + ' ' + title, track);
        insert(title + ' ' + credits, track);
      }
    }
  }
  return index;
}

export function filenameCandidates(filename) {
  names ||= makeIndex();
  const base = filename.replace(/\.(?:mp3|wav|wave|m4a|aac|aiff?|flac|ogg|oga|opus|webm|wma|alac|mp4)$/i,'').trim();
  const exact = names.get(fold(base));
  if (exact) return [...exact];
  // Prefer a complete numeric title (e.g. "20 Something") to stripping a track number.
  const results = new Set();
  const split = base.split(/\s+[-–—]\s+/);
  for (let i=0; i<split.length; i++) {
    const variant = [...split];
    variant[i] = split[i].replace(/^(?:\d{1,3}|\[\d{1,3}\])(?:[\s._–—-]+|$)/,'');
    if (variant[i] === split[i]) continue;
    for (const t of names.get(fold(variant.join(' '))) || []) results.add(t);
  }
  return [...results];
}

export function suggestFiles(rows) {
  const taken = new Set(rows.map(r=>r.song?.id).filter(Boolean));
  const free = rows.filter(row=>!row.song);
  const candidates = new Map();
  const duplicates = new Set();
  for (const {file,index} of free) {
    const matches = filenameCandidates(file.name);
    if (matches.length !== 1 || taken.has(matches[0].id)) continue;
    const song = matches[0];
    if (candidates.has(song.id)) duplicates.add(song.id);
    else candidates.set(song.id, {file,index,song});
  }
  for (const id of duplicates) candidates.delete(id);
  return {free:free.length, matches:[...candidates.values()]};
}

export function trackSheet(tracks) {
  return tracks.map(song=>song.artist.name+' — '+song.title).join('\n');
}

function exactCredits(line) {
  const parts=line.split(/\s+[-–—]\s+/);
  if(parts.length!==2)return [];
  const [a,b]=parts.map(fold);
  return songs.filter(t=>(a===t.artist.alias && b===fold(t.title)) || (b===t.artist.alias && a===fold(t.title)));
}

export function pastedTracks(value) {
  const lines=value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(lines.length>100 || value.length>16000) throw new Error('一次最多识别 100 行，每份歌单最多 40 首。请分几次粘贴。');
  return lines.map(line=>{
    const exact=exactCredits(line);
    if(exact.length)return {line,matches:exact};
    const matches=filenameCandidates(line);
    return {line,matches};
  });
}
