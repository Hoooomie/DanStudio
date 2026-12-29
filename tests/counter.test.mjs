import { test } from 'node:test';
import assert from 'node:assert/strict';
import { albums, routes, pathOf, duration, inStudio } from '../js/catalog.js';
import { home, picks, pickText } from '../js/views.js';
import { guideText, recordArt, routeCard, esc } from '../js/ui.js';
import { toggle } from '../js/shelf.js';

test('each recommendation opens its own sleeve and names a single keyboard stop',()=>{
  assert.equal(new Set(picks).size,picks.length);
  for (const [i,pick] of picks.entries()) {
    const hero=home({pick,mood:''}).split('</section>')[0];
    assert.ok(hero.includes(pickText(pick)));
    assert.ok(hero.includes(recordArt(pick)));
    assert.ok(hero.includes(`class="showcase" href="${pathOf(pick)}"`));
    assert.ok(hero.includes(`class="btn main-btn" href="${pathOf(pick)}"`));
    assert.ok(hero.includes(`data-action="likes" data-id="${pick.id}"`));
    assert.equal(/class="text-link mix-link"[^>]+hidden/.test(hero),!inStudio(pick));
    const row=hero.split('class="pick-strip"')[1].split('</div>')[0];
    assert.equal((row.match(/<button /g)||[]).length,picks.length);
    assert.equal((row.match(/tabindex="0"/g)||[]).length,1);
    assert.ok(row.includes(`data-id="${i}" aria-pressed="true" tabindex="0"`));
    for(const album of picks) assert.ok(row.includes(`src="${album.cover}"`));
  }
});

test('liner notes link only matching tracks on the same album and escape the rest',()=>{
  for(const album of albums) {
    for(const [,path,title] of guideText(album).matchAll(/href="([^"]+)">《([^》]+)》/g)) {
      assert.ok(album.tracks.some(t=>esc(t.name)===title && path===pathOf(t)));
    }
  }
  const a=picks[0], t=a.tracks[0];
  const text=guideText({...a,summary:`<img> 《${t.name}》 《Someone Else & Me》`});
  assert.ok(text.includes(`href="${pathOf(t)}"`));
  assert.ok(text.includes('&lt;img&gt;') && text.includes('《Someone Else &amp; Me》'));
  assert.equal((text.match(/<a /g)||[]).length,1);
});

test('route sleeves follow the running order and show time and completed steps',()=>{
  for (const [i,route] of routes.entries()) {
    const first=routeCard(route,i);
    const covers=[...new Set(route.songs.map(t=>t.album.cover))].slice(0,4);
    assert.deepEqual([...first.matchAll(/<img [^>]*src="([^"]+)"/g)].map(m=>m[1]),covers);
    assert.ok(first.includes(duration(route.songs.reduce((sum,t)=>sum+t.seconds,0))));
    const key=route.id+'/'+route.songs[0].id;
    toggle('checked',key);
    try {
      assert.ok(routeCard(route,i).includes(`已听 1 / ${route.songs.length}`));
    } finally { toggle('checked',key); }
  }
});
