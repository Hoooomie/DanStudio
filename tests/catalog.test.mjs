import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { albums, artistList, routes, refs, songs, vault, singleTracks, nextRecords, search, inStudio, displayName,
  duration, tapeLink, readTape, pathOf } from '../js/catalog.js';
import { ERAS } from '../js/data.js';
import { emptyShelf, validateShelf, mergeShelves, change, saveLog, saveTape, toggle, shelf, today } from '../js/shelf.js';
import { albumPage, artistPage, songPage, tapePage, catalog, searchResults, routePage, collectionPage } from '../js/views.js';
import { encodePreset, readPreset } from '../js/preset.js';
import { sourceLabel } from '../js/ui.js';

test('all release covers, credits, invitations and listening links resolve',()=>{
  assert.equal(refs.size,albums.length+songs.length);
  assert.equal(singleTracks.length,vault.filter(v=>v.category==='single').length);
  for(const a of albums) {
    assert.ok(a.tracks[a.lead-1]?.prompt && a.tracks[a.next-1]?.prompt && a.lead!==a.next);
    assert.equal(a.seconds,a.tracks.reduce((n,t)=>n+t.seconds,0));
    assert.ok(nextRecords(a).every(c=>c.record.artist!==a.artist && c.reason));
    assert.equal(new Set(nextRecords(a).map(c=>c.record.artist)).size,4,a.id);
    assert.equal(sourceLabel(a),a.url.includes('soundcloud.com')?'SoundCloud':'Apple Music');
  }
  for(const artist of artistList) {
    assert.equal(refs.get(artist.pick).artist,artist);
    assert.deepEqual(artist.records.map(a=>a.date),artist.records.map(a=>a.date).sort(),artist.name);
  }
  for(const s of songs) {
    assert.match(s.id,/^[a-z0-9.-]+$/);
    assert.ok(s.name.length>0&&s.seconds>0&&s.album.tracks.includes(s));
    assert.ok(existsSync(new URL('../'+s.album.cover,import.meta.url)),s.album.cover);
    assert.match(s.url,/^https:\/\/(music\.apple\.com\/us\/album\/|soundcloud\.com\/)/);
    if(s.url.includes('apple.com'))assert.match(s.url,/\?i=\d+$/);
    for(const guest of s.guests) assert.ok(guest!==s.artist && guest.appearances.includes(s));
    assert.equal(pathOf(s),'#/song/'+s.id);
  }
  assert.equal(new Set(vault.map(v=>v.id)).size,vault.length);
});

test('Daniel studio track numbers, versions and timings are identical to the shop',()=>{
  for (const era of ERAS) {
    const record=refs.get(era.id);
    assert.equal(era.tracks.length,record.tracks.length);
    assert.equal(era.releaseDate,record.date);
    era.tracks.forEach((track,i)=>{
      const song=record.tracks[i];
      assert.ok(inStudio(song));
      assert.equal(+track.num,song.n);
      assert.equal(track.duration,duration(song.seconds));
      assert.equal(track.bonus,song.bonus);
      assert.ok(track.stems.length<=era.chordFreqs.length && track.stems.length>0);
      assert.ok(track.stems.every(s=>Number.isInteger(s.level)&&s.level>=0&&s.level<=100));
    });
  }
  assert.equal(refs.get('neverenough.6').others,'');
  assert.match(displayName(refs.get('neverenough.17')),/Summer Walker · 加曲/);
  assert.ok(!inStudio(refs.get('v-japanese-denim')));
});

test('catalog search recognizes exact artist credits and punctuation, studio terms and singles',()=>{
  const names=q=>search(q).map(r=>r.item.id);
  assert.deepEqual(names('H.E.R.'),names('her'));
  assert.ok(names('H.E.R.').includes('freudian.2'));
  assert.ok(!names('H.E.R.').includes('mother'));
  assert.equal(names('GIVEON')[0],'giveon');
  assert.equal(names('Japanese Denim')[0],'v-japanese-denim');
  assert.deepEqual(names('Kirk Franklin'),['freudian.3']);
  assert.deepEqual(names('oppenheimer'),['casestudy.1']);
  assert.ok(!names('Summer Walker').includes('neverenough.6'));
  assert.ok(names('Summer Walker').includes('neverenough.17'));
  assert.ok(names("wont live here").includes('v-wont-live-here'));
  assert.equal(search('...').length,0);
});
test('routes link to real tracks and credited musicians',()=>{
  for(const r of routes) {
    assert.equal(new Set(r.songs).size,r.stops.length);
    assert.ok(r.songs.length>=4);
    assert.equal(r.seconds,r.songs.reduce((n,t)=>n+t.seconds,0));
    assert.ok(r.songs.every((song,i)=>song.id===r.stops[i][0] && r.stops[i][1].length>5));
  }
  const relay=routes.find(r=>r.id==='relay');
  relay.songs.forEach((song,i)=>{
    const next=relay.songs[(i+1)%relay.songs.length];
    assert.ok([song.artist,...song.guests].some(a=>[next.artist,...next.guests].includes(a)));
  });
});
test('every page renders with complete content using local data',()=>{
  const html=[
    ...albums.map(a=>albumPage(a.id)),...songs.map(t=>songPage(t.id)),...artistList.map(a=>artistPage(a.id)),
    ...routes.map(r=>routePage(r.id)),catalog(new URLSearchParams()),searchResults('Daniel'),
  ];
  for(const page of html) {
    assert.doesNotMatch(page,/undefined|NaN|href="javascript:|<script|暂时找不到/);
    for (const found of page.matchAll(/href="#\/(album|song)\/([^"]+)"/g)) {
      assert.equal(pathOf(refs.get(found[2])),found[0].slice(6,-1));
    }
  }
});
test('the cabinet validates a backup before merging, repeated imports do not duplicate entries',()=>{
  const ref='freudian.2', log={id:'first-id',ref,body:'first',date:'2025-06-02',stars:5};
  change(s=>Object.assign(s,emptyShelf()));
  toggle('likes',ref);toggle('later',ref);
  saveLog(log);saveLog({...log,id:'second-id',stars:0});
  assert.deepEqual(shelf.likes,[ref]);assert.deepEqual(shelf.later,[]);
  assert.equal(shelf.logs.length,2);
  saveTape({id:'tape-01',name:'warmth',songs:[ref]});
  const copy=validateShelf(shelf);
  assert.deepEqual(mergeShelves(shelf,copy),shelf);
  for(const bad of [{likes:['../foo']},{later:[ref,ref]},{checked:['bad/step']},{logs:[{...log,date:'2024-02-30'}]},
    {logs:[{...log,stars:-1}]},{tapes:[{id:'tape-02',name:'foo',songs:['freudian']}]}]) {
    assert.throws(()=>mergeShelves(shelf,{...copy,...bad}));
    assert.deepEqual(copy,shelf);
  }
  assert.equal(today(new Date(2026,11,26,0,15)),'2026-12-26');
  toggle('later','freudian');
  assert.match(collectionPage('later'),/data-action="later" data-id="freudian"/);
});
test('shared playlists contain no note, local record ID, audio, or markup',()=>{
  const tape={name:'<svg onload="bad"> + # 测试 &',songs:['freudian.1','v-japanese-denim'],id:'private',body:'secret'};
  const url=tapeLink(tape), params=new URLSearchParams(url.split('?')[1]);
  assert.doesNotMatch(url,/private|secret|<svg/);
  assert.deepEqual(readTape(params),{name:tape.name,songs:tape.songs});
  assert.doesNotMatch(tapePage('',params),/<svg onload/);
  for (const bad of ['', 'freudian','unknown','freudian.1,freudian.1','freudian.1,','__proto__']) {
    params.set('songs',bad);assert.equal(readTape(params),null);
  }
});
test('mix links restore levels and reject malformed or out-of-bounds inputs',()=>{
  const params={reverb:42,cutoff:950,noise:24,gain:37};
  const mix={levels:{0:93,1:0,2:54},muted:new Set([1]),soloed:new Set([2])};
  const text=encodePreset(params,mix,3);
  assert.deepEqual(readPreset(text,3),{params,mix});
  for(const invalid of ['','no','101.950.26.20-90.90.90','0.5.5.1-1.1.1',text+'-bad',text+'s']) {
    assert.equal(readPreset(invalid,3),null);
  }
  assert.equal(readPreset(text,4),null);
});
test('source data contains no remote audio assets',()=>{
  const content=readFileSync(new URL('../js/releases.js',import.meta.url),'utf8');
  assert.doesNotMatch(content,/previewUrl|\.mp3|\.m4a|audio-ssl|streaming\.audio/i);
});

import { fillTape, durationOf, budgets, buildSession } from '../js/mixtape.js';
import { moods } from '../js/catalog.js';
test('generated playlists respect every time budget, mood, pin and skip constraint',()=>{
  let seed=200;
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  for(const minutes of budgets) for(const mood of ['',...Object.keys(moods)]) {
    const tracks=fillTape({minutes,mood,shelf,random});
    assert.ok(tracks.length>=1 && tracks.length<=40);
    assert.equal(new Set(tracks).size,tracks.length);
    assert.ok(tracks.every(s=>!mood||s.album.tags.includes(mood)));
    const gap=minutes*60-durationOf(tracks);
    assert.ok(gap>=0&&gap<=15,minutes+' min '+mood+' gap '+gap);
  }
  const pins=['freudian.10','neverenough.17'];
  const next=fillTape({minutes:20,mood:'blue',pins,shelf,random});
  assert.deepEqual(next.slice(0,2).map(t=>t.id),pins);
  assert.ok(durationOf(next)<=1200);
  assert.throws(()=>fillTape({minutes:10,pins,shelf,random}));
  assert.throws(()=>fillTape({minutes:90,shelf,random}));
  const prefs={...emptyShelf(),checked:['relay/freudian.1'],logs:[{ref:'blonde'}],later:['blonde','freudian.1']};
  const filtered=fillTape({minutes:60,fresh:true,shelf:prefs,random});
  assert.ok(filtered.every(t=>t.album.id!=='blonde'&&t.id!=='freudian.1'));
  assert.deepEqual(buildSession(new URLSearchParams('from=freudian.10&minutes=10'),shelf).pins,['freudian.10']);
});

import { monthFor, searchLogs } from '../js/journal.js';
test('diary handles leap days, multiple entries per day and unique monthly tracks',()=>{
  const logs=[
    {date:'2024-02-28',ref:'freudian',stars:4,body:'很适合散步'},
    {date:'2024-02-29',ref:'freudian.9',stars:5,body:'日落'},
    {date:'2024-02-29',ref:'freudian.9',stars:0,body:'黄昏'},
    {date:'2023-12-26',ref:'v-japanese-denim',stars:3,body:'冬天'},
  ];
  const feb=monthFor(logs,'2024-02','2024-02-29');
  assert.equal(feb.count,29);assert.equal(feb.pad,3);
  assert.equal(feb.dates.get('2024-02-29').length,2);
  assert.deepEqual(feb.tracks,['freudian.9']);
  assert.equal(searchLogs(logs,'Charlotte').length,2);
  assert.equal(searchLogs(logs,'日落').length,1);
  assert.equal(searchLogs(logs,'2023-12').length,1);
  assert.equal(monthFor(logs,'2024-01','2024-01-01').day,'');
});

test('diary dates and star ratings are not accidental substrings of other dates or text',()=>{
  const entries=[
    {date:'2024-02-12',ref:'freudian.1',body:'',stars:5},
    {date:'2024-12-02',ref:'freudian.1',body:'12',stars:4},
    {date:'2025-02-15',ref:'freudian.1',body:'5 星',stars:1},
  ];
  for(const q of ['2024-02','2024-02-12','5 星','5星'])assert.deepEqual(searchLogs(entries,q),entries.slice(0,1));
});

test('offline copy contains exactly the public UI, metadata, art and typefaces',()=>{
  const root=new URL('../',import.meta.url);
  const script=readFileSync(new URL('sw.js',root),'utf8');
  const list=script.match(/const files = \[([\s\S]*?)\];/)[1];
  const files=[...list.matchAll(/'([^']+)'/g)].map(m=>m[1]);
  const expected=['index.html','studio.html','manifest.webmanifest','favicon.svg','icon-192.png','icon-512.png','vendor/qrcode.js'];
  for(const [dir,ext] of [['js/','.js'],['css/','.css'],['fonts/','.ttf'],['covers/','.jpg']]) {
    for(const path of readdirSync(new URL(dir,root))) if(path.endsWith(ext)) expected.push(dir+path);
  }
  assert.deepEqual(files.sort(),expected.sort());
  for(const file of files) assert.ok(existsSync(new URL(file,root)),file);
  const manifest=JSON.parse(readFileSync(new URL('manifest.webmanifest',root),'utf8'));
  assert.equal(manifest.scope,'./');
  assert.equal(manifest.start_url,'./');
  for(const i of manifest.icons)assert.ok(files.includes(i.src.substring(2)));
});

import { filenameCandidates, suggestFiles } from '../js/matching.js';
import { cueLabel, readCue, parseTime } from '../js/cues.js';

test('local name suggestions preserve ambiguous versions and skip existing or conflicting matches',()=>{
  const ids=name=>filenameCandidates(name).map(t=>t.id);
  assert.deepEqual(ids('01 - Get You (feat. Kali Uchis).wav'),['freudian.1']);
  assert.deepEqual(ids('Daniel Caesar - Freudian - 09. Transform.m4a'),['freudian.9']);
  assert.deepEqual(ids('20 Something.mp3'),['ctrl.14']);
  assert.deepEqual(ids('Best Part.wav'),['freudian.2','her.10']);
  assert.deepEqual(ids('Best Part - Daniel Caesar & H.E.R..wav'),['freudian.2']);
  assert.deepEqual(ids('Daniel Caesar & H.E.R. - Best Part.wav'),['freudian.2']);
  assert.deepEqual(ids('Best Part - H.E.R. & Daniel Caesar.wav'),['her.10']);
  assert.deepEqual(ids('H.E.R. & Daniel Caesar - Best Part.wav'),['her.10']);
  assert.deepEqual(ids('H.E.R. - Best Part.wav'),['her.10']);
  assert.deepEqual(ids('Daniel Caesar – Best Part.flac'),['freudian.2']);
  assert.deepEqual(ids('some best part recording.wav'),[]);
  const batch=['Get You.wav','Get You.flac','Japanese Denim.mp3','Best Part.wav','Transform.ogg','My Tape.wav'];
  const files=batch.map((name,index)=>({file:{name},index,song:index===5?refs.get('freudian.9'):null}));
  const suggestions=suggestFiles(files);
  assert.equal(suggestions.free,5);
  assert.deepEqual(suggestions.matches.map(row=>row.song.id),['v-japanese-denim']);
});

test('listening marks validate lengths and survive backup without audio or file names',()=>{
  assert.equal(cueLabel(readCue('2：05.50','130.25')),'2:05.5 – 2:10.25');
  assert.equal(cueLabel(readCue('0','')),'0:00');
  assert.equal(parseTime('１：０３'),63);
  assert.deepEqual(readCue('1.80','2.05'),{at:1.8,end:2.05});
  assert.deepEqual(readCue('1.11','1.36'),{at:1.11,end:1.36});
  for(const bad of ['1:60','-10','None','Infinity','1:2:3','',':23','1:3.256'])assert.throws(()=>parseTime(bad));
  for(const bad of ['1','3.24','999999'])assert.throws(()=>readCue('3',bad));
  const good={id:'user-001',ref:'freudian.2',stars:4,date:'2024-02-29',body:'',cue:{at:8.25,end:null}};
  const data={...emptyShelf(),logs:[{...good,cue:{...good.cue,file:'private.wav'}}]};
  assert.deepEqual(validateShelf(data).logs,[good]);
  for(const bad of [{at:-1,end:1},{at:1,end:0},{at:'2',end:null},{at:Infinity,end:null},{at:12,end:12.1}]) {
    assert.throws(()=>validateShelf({...data,logs:[{...good,cue:bad}]}));
  }
  assert.throws(()=>validateShelf({...data,logs:[{...good,ref:'freudian'}]}));
});

import { trackSheet, pastedTracks } from '../js/matching.js';
import { monthPrint } from '../js/journal.js';

test('text transfer round trips the whole catalog, including bonus and punctuation variants',()=>{
  for(let i=0;i<songs.length;i+=40) {
    const part=songs.slice(i,i+40);
    const lines=pastedTracks(trackSheet(part));
    assert.equal(lines.length,part.length);
    assert.deepEqual(lines.map(r=>r.matches.map(t=>t.id)),part.map(t=>[t.id]));
  }
  assert.equal(pastedTracks('Best Part')[0].matches.length,2);
  assert.equal(pastedTracks('  \n ').length,0);
  assert.deepEqual(pastedTracks('  01. Get You \n\n 20 Something - SZA \n').map(r=>r.matches[0].id),['freudian.1','ctrl.14']);
  assert.throws(()=>pastedTracks('x\n'.repeat(101)));
});
test('calendar printer sees cover IDs and day numbers, never personal listening notes or marks',()=>{
  const entries=[{ref:'freudian.1',date:'2024-02-29',id:'private',body:'private',stars:2,cue:{at:7.5,end:null}}];
  assert.deepEqual(monthPrint(monthFor(entries,'2024-02')),{
    month:'2024-02',count:29,pad:3,days:[{day:29,cover:'freudian'}],notes:1,artists:1
  });
});

test('compact posters resolve every title and track, and older links still open',()=>{
  const title='听'.repeat(50);
  for(let i=0;i<songs.length;i+=40) {
    const list=songs.slice(i,i+40).map(t=>t.id);
    const tape={name:title,songs:list};
    const url=tapeLink(tape);
    assert.ok(url.length<300 && url.startsWith('#/tape?v=1&'));
    assert.deepEqual(readTape(new URLSearchParams(url.split('?')[1])),tape);
    assert.deepEqual(readTape(new URLSearchParams({name:title,songs:list.join(',')})),tape);
  }
  // Regression fixture from the initial release-code order.
  assert.deepEqual(readTape(new URLSearchParams('v=1&n=U2lkZSBB&s=DBDCjA')),{name:'Side A',songs:['freudian.1','freudian.2','v-japanese-denim']});
  for (const bad of ['v=2&n=YQ&s=DC','v=1&n=YQ&s=DCDBDC','v=1&n=YQ&s=AA','v=1&n=YQ&s=D','v=1&n=YQ&s=--','v=1&n=_w&s=DB']) {
    assert.equal(readTape(new URLSearchParams(bad)),null);
  }
});
