import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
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
