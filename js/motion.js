// All changes to selection, URLs and focus are synchronous. Animation is disposable.
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const ease = 'cubic-bezier(.19,.79,.21,1)';
const active = new Set();
const enabled = () => !quiet.matches && !document.hidden && !!Element.prototype.animate;

function settle() {
  for (const animation of active) animation.cancel();
}
quiet.addEventListener?.('change', settle);
document.addEventListener('visibilitychange', () => { if (document.hidden) settle(); });

function run(node, frames, duration, {delay=0, easing=ease, fill='backwards', done}={}) {
  if (!node || !enabled()) { done?.(); return; }
  const animation = node.animate(frames, {duration, delay, easing, fill});
  active.add(animation);
  const clean = () => { active.delete(animation); done?.(); };
  animation.onfinish = animation.oncancel = clean;
}

// The sleeve and disc move independently. The outer anchor stays still for the pointer.
export function exchange(art, markup, copy, direction) {
  const text=art.parentNode.querySelector('.hero-text');
  const interrupted=art.querySelector('.leaving');
  interrupted?.remove();
  text.querySelector('.leaving')?.remove();
  const old=art.firstElementChild;
  const caption=text.querySelector('.pick-copy');
  caption.insertAdjacentHTML('beforebegin',copy);
  const nextCaption=caption.previousElementSibling;
  if (!enabled() || interrupted) {
    caption.remove();
    art.innerHTML=markup;
    return;
  }

  // A match cut at the same tilt keeps the two covers opaque. The title, credits
  // and notes change on that same frame. The buttons never leave the document.
  const from=getComputedStyle(old).transform;
  old.getAnimations({subtree:true}).forEach(a=>a.cancel());
  const handoff=140;
  const pose=`translateX(${-direction*3}%) rotate(${-direction*4}deg) scale(.965)`;
  // Put the cut inside both opacity tracks. Reaching the boundary never relies
  // on an end event or on when the browser drops a finished animation.
  const changeover=handoff+20;
  const edge=handoff/changeover;
  const cut=(from,to)=>[
    {opacity:from}, {opacity:from,offset:edge}, {opacity:to,offset:edge}, {opacity:to}
  ];
  art.insertAdjacentHTML('afterbegin',markup);
  const next=art.firstElementChild;
  for (const node of [old,caption]) {
    node.classList.add('leaving');
    node.setAttribute('aria-hidden','true');
    node.inert=true;
    run(node,cut(1,0),changeover,{
      easing:'linear',fill:'both',done:()=>node.remove()
    });
  }
  for (const node of [next,nextCaption]) {
    run(node,cut(0,1),changeover,{easing:'linear'});
  }
  run(old.querySelector('.disc-slot'),[
    {transform:'none'}, {transform:'translateX(-55%)'}
  ],handoff,{fill:'both'});
  run(old,[{transform:from},{transform:pose}],handoff,{easing:'ease-in-out',fill:'both'});
  run(next,[{transform:pose},{transform:'none'}],340,{delay:handoff});
  run(next.querySelector('.disc-slot'),[
    {transform:'translateX(-55%)'}, {transform:'none'}
  ],475,{delay:handoff});
  run(next.querySelector('.label'),[
    {transform:`rotate(${-direction*108}deg)`}, {transform:'none'}
  ],485,{delay:handoff});
}

// Only scroll inside the row. scrollIntoView() would also move the whole page.
export function revealPick(strip, animate=true) {
  if (strip.scrollWidth<=strip.clientWidth+1) return;
  const current=strip.querySelector('[aria-pressed=true]');
  const left=current.offsetLeft;
  const right=left+current.offsetWidth-strip.clientWidth;
  const target=Math.max(right,Math.min(strip.scrollLeft,left));
  strip.scrollTo({left:target,behavior:animate&&enabled()?'smooth':'instant'});
}

export function bindCounter(hero, select) {
  const art=hero.querySelector('.showcase');
  const strip=hero.querySelector('.pick-strip');
  revealPick(strip,false);
  if (window.ResizeObserver) new ResizeObserver(()=>revealPick(strip,false)).observe(strip);
  hero.addEventListener('keydown',e=>{
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
    const inRow=strip.contains(e.target);
    if (!inRow && e.target!==art && !e.target.matches('[data-action="pick"]')) return;
    const key={ArrowRight:'next',ArrowLeft:'prev',Home:'0',End:String(strip.childElementCount-1)}[e.key];
    if (!key) return;
    e.preventDefault();
    select(key);
    if (inRow) strip.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  });

  let gesture, suppressClick=false;
  function end(e) {
    if (gesture?.id!==e.pointerId) return;
    const {record, x, dragging}=gesture;
    gesture=null;
    art.classList.remove('dragging');
    if (!dragging) return;
    const dx=e.clientX-x;
    const commit=e.type==='pointerup' && Math.abs(dx)>=Math.min(56,art.clientWidth*.14);
    suppressClick=true;
    if (commit) select(dx>0?'prev':'next');
    else {
      const start=record.style.transform;
      record.style.removeProperty('transform');
      if (start) run(record,[{transform:start},{transform:'none'}],205);
    }
  }
  art.addEventListener('dragstart',e=>e.preventDefault());
  art.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    suppressClick=false;
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,record:art.firstElementChild,dragging:false};
    // Touch and pen already have implicit capture. Leave taps to the browser.
    if (e.pointerType==='mouse') art.setPointerCapture(e.pointerId);
  });
  art.addEventListener('pointermove',e=>{
    if (gesture?.id!==e.pointerId) return;
    const dx=e.clientX-gesture.x, dy=e.clientY-gesture.y;
    if (!gesture.dragging) {
      if (Math.abs(dy)>Math.max(8,Math.abs(dx))) { gesture=null; return; }
      if (Math.abs(dx)<8) return;
      gesture.dragging=true;
      art.classList.add('dragging');
    }
    if (enabled()) {
      const offset=66*Math.tanh(dx/130);
      gesture.record.style.transform=`translateX(${offset}px) rotate(${offset/16}deg)`;
    }
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) art.addEventListener(type,end);
  art.addEventListener('click',e=>{
    if (suppressClick && e.detail!==0) { e.preventDefault(); suppressClick=false; }
  });
}

// Follow the selected jacket into its liner notes, without copying the page or blocking navigation.
export function jacketOrigin(main, cover) {
  if (!cover || !enabled()) return;
  const img=Array.from(main.querySelectorAll('.showcase .record-art:not(.leaving) img, .jacket img, .album-main-art, .song-main img'))
    .find(node=>node.getAttribute('src')===cover);
  if (!img?.complete || !img.naturalWidth) return;
  const rect=img.getBoundingClientRect();
  if (rect.bottom<0 || rect.top>innerHeight) return;
  return {x:rect.left+rect.width/2, y:rect.top+rect.height/2, size:img.offsetWidth, tilted:!!img.closest('.showcase')};
}

export function landJacket(main, origin) {
  if (!origin || !enabled()) return;
  const img=main.querySelector('.release-head .album-main-art');
  if (!img) return;
  const rect=img.getBoundingClientRect();
  const x=origin.x-rect.left-rect.width/2, y=origin.y-rect.top-rect.height/2;
  const scale=origin.size/rect.width;
  if (!Number.isFinite(scale) || (Math.hypot(x,y)<4 && Math.abs(1-scale)<.02)) return;
  run(img,[
    {transform:`translate(${x}px,${y}px) rotate(${origin.tilted?-7:0}deg) scale(${scale})`},
    {transform:'none'}
  ],origin.tilted?440:320);
}

export function restock(container) {
  if (!container || !enabled()) return;
  let offset=0;
  for (const item of container.querySelectorAll('.jacket')) {
    if (offset>=6 || item.getBoundingClientRect().top>innerHeight) break;
    run(item,[
      {transform:'translateY(12px) rotate(-2deg)',opacity:.48},
      {transform:'none',opacity:1}
    ],265,{delay:offset++*27});
  }
}

export function rewind() {
  for (const wheel of document.querySelectorAll('.ribbon>i')) {
    run(wheel,[{transform:'rotate(calc(var(--turn) - 210deg))'},{transform:'rotate(var(--turn))'}],490);
  }
}

export function confirmMark(control) {
  run(control?.querySelector('svg'),[
    {transform:'scale(.68)'},{transform:'scale(1.18)',offset:.55},{transform:'none'}
  ],240);
}
