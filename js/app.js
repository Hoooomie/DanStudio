import { ERAS, VAULT_ITEMS, COLLABORATORS } from './data.js';
import { readPreset } from './preset.js';
import { songLinks, mixLink, initTools, sameWords, message } from './studioTools.js';
import { AmbientDawEngine, startSpectrumVisualizer } from './audioEngine.js';

// ============================================================================
// APPLICATION STATE
// ============================================================================
const state = {
  activeView: 'studio', // 'studio' | 'vault' | 'credits'
  activeEraId: 'freudian',
  selectedTrackKey: 'freudian::01',
  filterMode: 'all', // 'all' | 'sampled' | 'featured' | 'choir' | 'unreleased'
  searchQuery: '',
  mixerState: {} // trackKey -> { muted: Set, soloed: Set, levels: {} }
};

const engine = new AmbientDawEngine();
const knobs = new Map();
const firstOpen = new URLSearchParams(location.search);

// ============================================================================
// DOM REFERENCES
// ============================================================================
const els = {
  playBtn: document.getElementById('playAmbientBtn'),
  playIcon: document.getElementById('playIcon'),
  playLabel: document.getElementById('playLabel'),
  audioLed: document.getElementById('audioLed'),
  monitorModeChip: document.getElementById('monitorModeChip'),
  monitorChordReadout: document.getElementById('monitorChordReadout'),
  spectrumCanvas: document.getElementById('spectrumCanvas'),

  timelineTrack: document.getElementById('timelineTrack'),
  timelineProgress: document.getElementById('timelineProgress'),
  timelinePlayhead: document.getElementById('timelinePlayhead'),
  timelineNodes: document.getElementById('timelineNodes'),

  viewTabs: document.querySelectorAll('.view-tab'),
  viewPanels: document.querySelectorAll('.view-panel'),

  searchInput: document.getElementById('searchInput'),
  filterPills: document.querySelectorAll('.pill'),
  statsReadout: document.getElementById('statsReadout'),

  eraList: document.getElementById('eraList'),
  eraAmbientCard: document.getElementById('eraAmbientCard'),
  tracksContainer: document.getElementById('tracksContainer'),
  inspectorPane: document.getElementById('inspectorPane'),

  vaultGrid: document.getElementById('vaultGrid'),
  creditsGrid: document.getElementById('creditsGrid')
};

// ============================================================================
// INITIALIZATION
// ============================================================================
function init() {
  initAudioAndKnobs();
  initTimeline();
  initTabsAndFilters();
  initTools(state,engine,knobs,renderInspector);
  if(firstOpen.get('return')==='room') {
    const link=document.querySelector('.studio-nav a[href$="#/room"]');
    link.textContent='返回原听音室';
    link.addEventListener('click',e=>{
      e.preventDefault();
      if(engine.isPlaying)els.playBtn.click();
      window.close();
      setTimeout(()=>message('播放队列还在原标签页','<p>请关闭当前混音台标签，或切回刚才打开听音室的标签页。本机音频不会传给其他页面。</p>'),120);
    });
  }
  const era=ERAS.find(e=>e.id===firstOpen.get('album'))||ERAS.find(e=>e.id==='freudian');
  const track=era.tracks[Number(firstOpen.get('track'))-1]||era.tracks[0];
  const preset=readPreset(new URLSearchParams(location.hash.slice(1)).get('mix'),track.stems.length);
  state.selectedTrackKey=era.id+'::'+track.num;
  if (preset) {
    state.mixerState[state.selectedTrackKey]=preset.mix;
    for(const [key,v] of Object.entries(preset.params)) knobs.get(key)?.set(v);
    document.getElementById('studioStatus').textContent='已载入分享的设置，点播放试听';
  }
  selectEra(era.id);
  const requested=firstOpen.get('view');
  switchView(['vault','credits'].includes(requested)?requested:'studio');
  els.searchInput.value=(firstOpen.get('q')||'').slice(0,150);
  searchAll();
  if(els.searchInput.value)requestAnimationFrame(()=>document.querySelector('.filter-bar').scrollIntoView({block:'start'}));
  startSpectrumVisualizer(els.spectrumCanvas, engine);
}

// ============================================================================
// AUDIO TRANSPORT & ROTARY KNOBS
// ============================================================================
function initAudioAndKnobs() {
  els.playBtn.addEventListener('click', async () => {
    let playing=false;
    try { playing=await engine.toggle(); }
    catch {message('合成音暂不可用','<p>请检查浏览器播放权限，或用原曲按钮前往音乐平台。</p>');return;}
    els.playBtn.setAttribute('aria-pressed',String(playing));
    els.playBtn.classList.toggle('playing', playing);
    els.audioLed.classList.toggle('active', playing);
    els.playIcon.textContent = playing ? '❚❚' : '▶';
    els.playLabel.textContent = playing ? '暂停合成音' : '播放合成音';
    els.monitorModeChip.textContent = playing ? '合成中' : '合成环境音';
    const shortcut=document.getElementById('quickListen');
    if(shortcut) shortcut.textContent=els.playLabel.textContent;
  });

  document.querySelectorAll('.knob-unit').forEach((unit) => {
    const param = unit.dataset.param;
    const min = Number(unit.dataset.min);
    const max = Number(unit.dataset.max);
    const unitLabel = unit.dataset.unit || '';
    let value = Number(unit.dataset.value);

    const dial = unit.querySelector('.knob-dial');
    const tips = { reverb: '增加空间回响', cutoff: '频率越高，声音越明亮', noise: '调节磁带沙沙声', gain: '调节整体音量' };
    dial.title = tips[param] + '，上下拖动或用方向键调节';
    dial.setAttribute('aria-label', unit.querySelector('.knob-label').textContent);
    const indicator = unit.querySelector('.knob-indicator');
    const valueEl = unit.querySelector('.knob-value');

    const updateKnob = (newVal) => {
      value = Math.max(min, Math.min(max, Math.round(newVal)));
      const ratio = (value - min) / (max - min);
      const deg = -135 + ratio * 270;
      indicator.style.transform = `rotate(${deg}deg)`;
      dial.style.setProperty('--sweep', `${ratio * 270}deg`);
      valueEl.textContent = `${value}${unitLabel}`;
      dial.setAttribute('aria-valuenow', String(value));
      engine.setParam(param, value);
    };

    knobs.set(param,{initial:value,set:updateKnob});
    updateKnob(value);

    let dragging = false;
    let startY = 0;
    let startVal = value;

    dial.addEventListener('pointerdown', (e) => {
      dragging = true;
      startY = e.clientY;
      startVal = value;
      dial.setPointerCapture(e.pointerId);
    });

    dial.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = startY - e.clientY;
      const step = (max - min) / 140;
      updateKnob(startVal + dy * step);
    });

    dial.addEventListener('lostpointercapture',()=>{dragging=false;});
    dial.addEventListener('pointerup', () => {
      dragging = false;
    });

    dial.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 1 : -1;
        const step = Math.max(1, Math.round((max - min) / 40));
        updateKnob(value + delta * step);
      },
      { passive: false }
    );

    dial.addEventListener('keydown', (e) => {
      const step = Math.max(1, Math.round((max - min) / 25));
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
        e.preventDefault();
        updateKnob(value + step);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
        e.preventDefault();
        updateKnob(value - step);
      }
    });
  });
}

// ============================================================================
// CHRONOLOGICAL TIMELINE SCRUBBER
// ============================================================================
function initTimeline() {
  const timelineItems = [
    ...ERAS.map((e) => ({ id: e.id, year: e.year, name: e.title, isVault: false })),
    { id: 'vault', year: '更多', name: '单曲与未收录', isVault: true }
  ];

  els.timelineTrack.style.setProperty('--node-count', timelineItems.length);
  const scroller = els.timelineTrack.parentElement;
  new ResizeObserver(() => centerActiveEra()).observe(scroller);
  els.timelineNodes.innerHTML = timelineItems
    .map(
      (item, idx) => `
      <button class="timeline-node" data-id="${item.id}" data-idx="${idx}" type="button">
        <span class="node-year">${item.year}</span>
        <span class="node-name">${item.name}</span>
      </button>
    `
    )
    .join('');

  els.timelineNodes.querySelectorAll('.timeline-node').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.id;
      clearSearch();
      if (id === 'vault') {
        switchView('vault');
      } else {
        switchView('studio');
        selectEra(id);
      }
    });
  });

  // Allow dragging anywhere on the timeline track
  let scrubbing = false, pointerOrigin=null;
  const scrubToClientX = (clientX) => {
    const rect = els.timelineTrack.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    // Each release sits at the center of an equal-width column.
    const idx = Math.min(Math.floor(ratio * timelineItems.length), timelineItems.length - 1);
    const target = timelineItems[idx];
    if (els.timelineNodes.children[idx].classList.contains('active') && state.activeView !== 'credits') return;
    clearSearch();
    if (target.isVault) {
      switchView('vault');
    } else {
      switchView('studio');
      selectEra(target.id);
    }
  };

  els.timelineTrack.addEventListener('pointerdown', (e) => {
    if (e.button!==0||e.pointerType==='touch')return;
    pointerOrigin=e.clientX;
  });
  els.timelineTrack.addEventListener('pointermove', (e) => {
    if(pointerOrigin!==null && !scrubbing && Math.abs(e.clientX-pointerOrigin)>5 && e.buttons&1) {
      scrubbing=true;
      els.timelineTrack.setPointerCapture(e.pointerId);
    }
    if(scrubbing)scrubToClientX(e.clientX);
  });
  const stopScrub=()=>{pointerOrigin=null;scrubbing=false;};
  els.timelineTrack.addEventListener('lostpointercapture',stopScrub);
  els.timelineTrack.addEventListener('pointerup',stopScrub);
  els.timelineTrack.addEventListener('pointercancel',stopScrub);
  els.timelineTrack.addEventListener('pointerleave',()=>{if(!scrubbing)stopScrub();});
}

function updateTimelineScrubber(activeIdx, totalCount) {
  const pct = totalCount > 1 ? (activeIdx / (totalCount - 1)) * 100 : 0;
  els.timelineProgress.style.width = `${pct}%`;
  els.timelinePlayhead.style.left = `${pct}%`;

  els.timelineNodes.querySelectorAll('.timeline-node').forEach((node, idx) => {
    node.classList.toggle('active', idx === activeIdx);
    node.setAttribute('aria-pressed', String(idx === activeIdx));
  });
  centerActiveEra();
}

function centerActiveEra() {
  const scroller = els.timelineTrack.parentElement;
  const node = els.timelineNodes.querySelector('.active');
  if (!node || scroller.scrollWidth <= scroller.clientWidth) return;
  scroller.scrollLeft = node.offsetLeft + (node.offsetWidth - scroller.clientWidth) / 2;
}

// ============================================================================
// TABS & SEARCH / FILTERING
// ============================================================================
function clearSearch() {
  state.searchQuery='';els.searchInput.value='';
  state.filterMode='all';
  renderVault();renderCredits();updateStats();
}
function searchAll() {
  state.searchQuery=els.searchInput.value.trim().toLowerCase();
  renderTracks();renderVault();renderCredits();
  updateStats();
}
function setUrl() {
  const [album,num]=state.selectedTrackKey.split('::');
  const next=mixLink({id:album},{num});
  if(firstOpen.get('return')==='room')next.searchParams.set('return','room');
  if(state.activeView!=='studio') next.searchParams.set('view',state.activeView);
  if(firstOpen.has('q')&&els.searchInput.value===firstOpen.get('q'))next.searchParams.set('q',els.searchInput.value);
  if(firstOpen.get('album')===album&&Number(firstOpen.get('track'))===Number(num)&&location.hash.startsWith('#mix='))next.hash=location.hash;
  if(location.href!==next.href)history.replaceState(null,'',next);
  const title=state.activeView==='studio'?els.monitorChordReadout.textContent:state.activeView==='credits'?'制作人':'单曲与未收录';
  document.title=title+' · Daniel Caesar 混音台 · DanStudio';
}
function initTabsAndFilters() {
  els.viewTabs.forEach((tab) => {
    tab.addEventListener('keydown',e=>{
      const tabs=[...els.viewTabs];
      const direction=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
      if (!direction)return;
      e.preventDefault();
      const newTab=tabs[(tabs.indexOf(tab)+direction+tabs.length)%tabs.length];
      newTab.focus();newTab.click();
    });
    tab.addEventListener('click', () => {
      switchView(tab.dataset.view);
    });
  });

  els.searchInput.addEventListener('input', searchAll);

  els.filterPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      const mode = pill.dataset.filter;
      state.filterMode = mode==='unreleased'?'all':mode;

      if (mode === 'unreleased') {
        switchView('vault');
      } else {
        switchView('studio');
        renderTracks();
        updateStats();
      }
    });
  });
}

function switchView(viewName) {
  state.activeView = viewName;
  els.filterPills.forEach(p=>{
    const active=viewName==='studio'?state.filterMode===p.dataset.filter:viewName==='vault'&&p.dataset.filter==='unreleased';
    p.classList.toggle('active',active);p.setAttribute('aria-pressed',String(active));
  });
  const isVault = viewName === 'vault';
  document.body.dataset.era = isVault ? 'vault' : state.activeEraId;
  const eraIdx = isVault ? ERAS.length : ERAS.findIndex((era) => era.id === state.activeEraId);
  updateTimelineScrubber(eraIdx, ERAS.length + 1);
  els.viewTabs.forEach((t) => {
    const isActive = t.dataset.view === viewName;
    t.classList.toggle('active', isActive);
    t.setAttribute('aria-selected', String(isActive));
    t.tabIndex=isActive?0:-1;
    t.setAttribute('aria-controls','view-'+t.dataset.view);
  });
  els.viewPanels.forEach((p) => {
    p.classList.toggle('active', p.id === `view-${viewName}`);
  });
  setUrl();updateStats();
}

// ============================================================================
// ERA SELECTION & LEFT SIDEBAR
// ============================================================================
function selectEra(eraId) {
  state.activeEraId = eraId;
  const eraIdx = ERAS.findIndex((e) => e.id === eraId);
  const era = ERAS[eraIdx] || ERAS[0];

  // Shift the background glow and monitor to the selected release.
  document.body.setAttribute('data-era', era.id);



  // Update timeline scrubber (+1 for vault node)
  updateTimelineScrubber(eraIdx, ERAS.length + 1);

  renderEraSidebar(era);

  // Select first track of era if current track doesn't belong
  if (!state.selectedTrackKey.startsWith(`${era.id}::`) && era.tracks.length) {
    state.selectedTrackKey = `${era.id}::${era.tracks[0].num}`;
  }

  renderTracks();
  updateStats();
}

function renderEraSidebar(activeEra) {
  els.eraList.innerHTML = ERAS.map(
    (era) => `
    <button class="era-item ${era.id === activeEra.id ? 'active' : ''}" data-era-id="${era.id}" type="button" title="${era.type}">
      <img class="sleeve" src="./covers/${era.id}.jpg" alt="" />
      <span>
        <span class="era-item-title">${era.title}</span>
        <span class="era-item-sub">${era.year} · ${era.type.includes('Studio Album') ? 'Studio Album' : 'EP'}</span>
      </span>
      <span class="era-item-count">${era.tracks.length} 首</span>
    </button>
  `
  ).join('');

  els.eraList.querySelectorAll('.era-item').forEach((btn) => {
    btn.addEventListener('click', () => {clearSearch(); switchView('studio');selectEra(btn.dataset.eraId);});
  });

  els.eraAmbientCard.innerHTML = `
    <div class="era-cover-art">
      <img src="./covers/${activeEra.id}.jpg" alt="${activeEra.title} 专辑封面" />
      <div class="era-cover-meta">
        <h3>${activeEra.title}</h3>
        <span>${activeEra.releaseDate} · ${activeEra.label}</span>
      </div>
    </div>
    <p class="era-story">${activeEra.story}</p>
    <div class="era-sonic-tags">
      ${activeEra.sonicTags.map((tag) => `<span class="badge badge-era">${tag}</span>`).join('')}
    </div>
  `;
}

// ============================================================================
// TRACKS ARRANGEMENT PANE
// ============================================================================
function getFilteredTracks() {
  const q = state.searchQuery;
  const mode = state.filterMode;

  // When searching, search across ALL eras so user can find any song/sample/collaborator instantly
  const sourceEras = q ? ERAS : [ERAS.find((e) => e.id === state.activeEraId) || ERAS[0]];
  const list = [];

  sourceEras.forEach((era) => {
    era.tracks.forEach((track) => {
      if (mode === 'sampled' && !track.hasSample) return;
      if (mode === 'featured' && track.feats.length === 0) return;
      if (mode === 'choir' && !track.hasChoir) return;

      if (q) {
        const haystack = [
          track.title,
          era.title,
          era.year,
          ...track.feats,
          ...track.writers,
          ...track.producers,
          track.sampleInfo || '',
          ...track.stems.map((s) => `${s.ch} ${s.desc}`)
        ]
          .join(' ')
          .toLowerCase();
        if (!sameWords(haystack,q)) return;
      }

      list.push({ era, track, key: `${era.id}::${track.num}` });
    });
  });

  return list;
}

function deterministicWaveform(seedStr) {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 997;
  }
  const bars = [];
  for (let i = 0; i < 22; i++) {
    const val = ((hash * (i + 3) + i * 17) % 19) + 5;
    bars.push(`<span class="wf-bar" style="height:${val}px"></span>`);
  }
  return bars.join('');
}

function renderTracks() {
  const items = getFilteredTracks();

  if (!items.length) {
    if(state.activeView==='studio' && engine.isPlaying) els.playBtn.click();
    els.inspectorPane.innerHTML='<p class="mix-help">当前列表为空。试着切换专辑或重置搜索。</p><button type="button" class="show-all">查看本张全部曲目</button>';
    els.inspectorPane.querySelector('button').onclick=()=>{clearSearch();switchView('studio');renderTracks();updateStats();};
    els.tracksContainer.innerHTML = `
      <div style="padding: 36px 20px; text-align: center; color: var(--muted);">
        <p class="meta-label">当前列表没有匹配的曲目</p>
        <p>清空搜索关键词，或切换到「单曲与未收录」。</p>
      </div>
    `;
    return;
  }

  if(!items.some(i=>i.key===state.selectedTrackKey)) {
    state.selectedTrackKey=items[0].key;
    state.activeEraId=items[0].era.id;
    renderEraSidebar(items[0].era);
    if(state.activeView==='studio') {
      document.body.dataset.era=state.activeEraId;
      updateTimelineScrubber(ERAS.indexOf(items[0].era),ERAS.length+1);
    }
  }
  renderInspector();
  els.tracksContainer.innerHTML = items
    .map(({ era, track, key }) => {
      const isSelected = key === state.selectedTrackKey;
      const featText = track.feats.length ? `feat. ${track.feats.join(', ')}` : '';
      return `
        <button class="track-lane ${isSelected ? 'selected' : ''}" type="button" aria-pressed="${isSelected}" data-track-key="${key}">
          <span class="track-index">
            <span class="track-num">${track.num}</span>
            <span class="track-bpm">${track.duration}</span>
          </span>
          <span class="track-main">
            <span class="track-title-row">
              <span class="track-name">${track.title}${track.bonus?' · 加曲':''}</span>
              ${state.searchQuery ? `<span class="badge badge-era">${era.title} (${era.year})</span>` : ''}
              ${featText ? `<span class="badge badge-feat">${featText}</span>` : ''}
              ${track.hasSample ? `<span class="badge badge-sample">采样线索</span>` : ''}
              ${track.hasChoir ? `<span class="badge badge-choir">合唱</span>` : ''}
            </span>
            <span class="track-sub-meta">
              ${track.producers.length?'制作 · '+track.producers.join(', '):'Bonus Version'}
            </span>
          </span>
          <span class="waveform-strip" aria-hidden="true">
            ${deterministicWaveform(track.title + era.id)}
          </span>
        </button>
      `;
    })
    .join('');

  const selected=els.tracksContainer.querySelector('.selected');
  if (selected) {
    const top=selected.getBoundingClientRect().top-els.tracksContainer.getBoundingClientRect().top;
    if(top<0||top+selected.offsetHeight>els.tracksContainer.clientHeight)els.tracksContainer.scrollTop+=top;
  }
  els.tracksContainer.querySelectorAll('.track-lane').forEach((lane) => {
    lane.addEventListener('click', () => {
      state.selectedTrackKey = lane.dataset.trackKey;
      const [eraId] = state.selectedTrackKey.split('::');
      if (eraId !== state.activeEraId) {
        selectEra(eraId);
      } else {
        els.tracksContainer.querySelectorAll('.track-lane').forEach((item) => {
          item.classList.toggle('selected', item === lane);
          item.setAttribute('aria-pressed', String(item === lane));
        });
        renderInspector();
      }
      els.inspectorPane.scrollTop = 0;
      if (matchMedia('(max-width:760px)').matches) {
        els.inspectorPane.focus({preventScroll:true});
        els.inspectorPane.scrollIntoView({block:'start'});
      }
    });
  });
}

// ============================================================================
// RIGHT PANEL: CHANNEL STRIP & SAMPLE / MIXING INSPECTOR
// ============================================================================
function renderInspector() {
  const [eraId, num] = state.selectedTrackKey.split('::');
  const era = ERAS.find((e) => e.id === eraId) || ERAS[0];
  const track = era.tracks.find((t) => t.num === num) || era.tracks[0];
  const key = `${era.id}::${track.num}`;

  if (!state.mixerState[key]) {
    state.mixerState[key] = {
      muted: new Set(),
      soloed: new Set(),
      levels: Object.fromEntries(track.stems.map((s, idx) => [idx, s.level]))
    };
  }
  const mix = state.mixerState[key];
  const hasSolo = mix.soloed.size > 0;
  const muted = i => mix.muted.has(i) || (hasSolo && !mix.soloed.has(i));
  const updateSound = () => engine.setScene(key, era.chordFreqs, Number(num),
    track.stems.map((_, i) => muted(i) ? 0 : mix.levels[i]));
  updateSound();
  els.monitorModeChip.textContent = engine.isPlaying ? '合成中' : '合成环境音';
  els.monitorChordReadout.textContent = track.title+(track.bonus?' · 加曲':'');
  document.getElementById('nowLinks').innerHTML=`<span>${els.monitorChordReadout.textContent}</span>${songLinks(era,track)}`;
  setUrl();

  els.inspectorPane.innerHTML = `
    <div class="inspector-header">
      <span class="meta-label">${era.title} (${era.year}) · 第 ${track.num} 首${track.bonus?' · 加曲':''}</span>
      <h2 class="inspector-title">${track.title}</h2>
      <div class="track-title-row">
        ${track.bpm?`<span class="meta-chip">调性参考 · ${track.key}</span>
        <span class="meta-chip">约 ${track.bpm} BPM</span>`:''}
        <span class="meta-chip">${track.duration}</span>
        ${track.feats.length ? `<span class="badge badge-feat">feat. ${track.feats.join(', ')}</span>` : ''}
      </div>
      <div class="entry-actions">${songLinks(era,track)}</div>
      <div class="mobile-options"><button type="button" id="backTracks">↑ 回曲目列表</button>
        <button type="button" id="quickListen">${engine.isPlaying?'暂停合成音':'播放合成音'}</button></div>
    </div>
    <div class="inspector-section">
      <div class="section-label">
        <span>Credits</span>
        <span>词曲与制作</span>
      </div>
      <div class="credit-card">
        <div><strong>词曲作者</strong> ${track.writers.join(' · ')||'暂无资料'}</div>
        <div><strong>制作人</strong> ${track.producers.join(' · ')||'暂无资料'}</div>
      </div>
    </div>

    ${
      track.sampleInfo
        ? `
      <div class="inspector-section">
        <div class="section-label">
          <span>Samples</span>
          <span>采样与变奏线索</span>
        </div>
        <div class="sample-box">${track.sampleInfo}</div>
      </div>
    `
        : ''
    }

    <div class="inspector-section">
      <div class="section-label">
        <span>Mixer</span>
        <span>合成声部混音</span>
      </div>
      <p class="mix-help">用推子调节合成音的层次。静音关闭一层，独奏只保留选中的层。下方配器文字是导听提示，合成音里没有原曲分轨。</p>
      <div class="mixer-channels">
        ${track.stems
          .map((stem, idx) => {
            const isMuted = muted(idx);
            const isSolo = mix.soloed.has(idx);
            const lvl = mix.levels[idx] ?? stem.level;
            const db = ((lvl - 85) * 0.4).toFixed(1);
            const dbStr = lvl === 0 ? '−∞ dB' : Number(db) >= 0 ? `+${db} dB` : `${db} dB`;
            return `
              <div class="mixer-channel ${isMuted ? 'muted' : ''} ${isSolo ? 'soloed' : ''}" data-stem-idx="${idx}">
                <div class="channel-top">
                  <span class="channel-name">${stem.ch}</span>
                  <div class="channel-controls">
                    <button class="ms-btn ${mix.muted.has(idx) ? 'active-m' : ''}" data-action="mute" data-idx="${idx}" type="button" aria-pressed="${mix.muted.has(idx)}">静音</button>
                    <button class="ms-btn ${isSolo ? 'active-s' : ''}" data-action="solo" data-idx="${idx}" type="button" aria-pressed="${isSolo}">独奏</button>
                  </div>
                </div>
                <p class="channel-desc">${stem.desc}</p>
                <div class="fader-row">
                  <input class="fader-slider" type="range" min="0" max="100" value="${lvl}" data-idx="${idx}" aria-label="${stem.ch} 合成音量" />
                  <span class="fader-db">${dbStr}</span>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;

  document.getElementById('backTracks').onclick=()=>{
    const target=els.tracksContainer.querySelector('.selected');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'center'});
  };
  document.getElementById('quickListen').onclick=()=>els.playBtn.click();
  // Wire M / S / Fader interactions
  els.inspectorPane.querySelectorAll('.ms-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const action = btn.dataset.action;
      if (action === 'mute') {
        if (mix.muted.has(idx)) mix.muted.delete(idx);
        else { mix.muted.add(idx); mix.soloed.delete(idx); }
      } else if (action === 'solo') {
        if (mix.soloed.has(idx)) mix.soloed.delete(idx);
        else { mix.soloed.add(idx); mix.muted.delete(idx); }
      }
      const scroll=els.inspectorPane.scrollTop;
      renderInspector();
      els.inspectorPane.scrollTop=scroll;
      els.inspectorPane.querySelector(`.ms-btn[data-action="${action}"][data-idx="${idx}"]`)?.focus({preventScroll:true});
    });
  });

  els.inspectorPane.querySelectorAll('.fader-slider').forEach((slider) => {
    slider.addEventListener('input', (e) => {
      const idx = Number(slider.dataset.idx);
      const val = Number(e.target.value);
      mix.levels[idx] = val;
      updateSound();
      const db = ((val - 85) * 0.4).toFixed(1);
      const dbEl = slider.parentElement.querySelector('.fader-db');
      dbEl.textContent = val === 0 ? '−∞ dB' : Number(db) >= 0 ? `+${db} dB` : `${db} dB`;
    });
  });
}

// ============================================================================
// VIEW 2: OFF-ALBUM & SOUNDCLOUD / YOUTUBE VAULT
// ============================================================================
function renderVault() {
  const q = state.searchQuery;
  const filtered = VAULT_ITEMS.filter((item) => {
    if (!q) return true;
    const hay = [
      item.title,
      item.year,
      item.categoryLabel,
      item.platform,
      ...item.feats,
      ...item.producers,
      item.instruments,
      item.sampleNote,
      item.desc
    ]
      .join(' ')
      .toLowerCase();
    return sameWords(hay,q);
  });

  els.vaultGrid.dataset.count=filtered.length;
  els.vaultGrid.innerHTML = filtered
    .map((item) => {
      const tagClass =
        item.category === 'single'
          ? 'tag-single'
          : item.category === 'soundcloud'
          ? 'tag-soundcloud'
          : 'tag-demo';
      return `
        <article class="vault-card">
          <div class="vault-card-top">
            <div>
              <h3>${item.title} ${item.feats.length ? `<span class="badge badge-feat">feat. ${item.feats.join(', ')}</span>` : ''}</h3>
              <div class="vault-meta-line">${item.year} · ${item.platform}</div>
            </div>
            <span class="tag ${tagClass}">${item.categoryLabel}</span>
          </div>
          <p class="vault-body">${item.desc}</p>
          <div class="credit-card">
            <div><strong>制作线索</strong> ${item.producers.join(', ')}</div>
            <div><strong>配器听感</strong> ${item.instruments}</div>
          </div>
          <div class="sample-box">${item.sampleNote}</div>
          <a class="entry-link" href="./#/${item.category==='single'?'song':'vault'}/${item.id}">${item.category==='single'?'打开单曲、收藏或写听记':'打开档案'} →</a>
        </article>
      `;
    })
    .join('');
}

// ============================================================================
// VIEW 3: COLLABORATORS & CREDITS NETWORK
// ============================================================================
function renderCredits() {
  const q = state.searchQuery;
  const filtered = COLLABORATORS.filter((c) => {
    if (!q) return true;
    return sameWords(`${c.name} ${c.role} ${c.eras} ${c.detail}`,q);
  });

  els.creditsGrid.dataset.count=filtered.length;
  els.creditsGrid.innerHTML = filtered
    .map(
      (c) => `
      <article class="credit-node-card">
        <span class="meta-label">${c.eras}</span>
        <h3>${c.name}</h3>
        <div class="vault-meta-line">${c.role}</div>
        <p class="vault-body">${c.detail}</p>
      </article>
    `
    )
    .join('');
}

function updateStats() {
  const totalAlbumTracks = ERAS.reduce((acc, e) => acc + e.tracks.length, 0);
  els.statsReadout.textContent = `${ERAS.length} 个时期 · ${totalAlbumTracks} 首曲目 · ${VAULT_ITEMS.length} 份档案`;
  const output=document.getElementById('studioMatches');
  output.hidden=!state.searchQuery;
  const all=[['studio','专辑曲目',getFilteredTracks().length],['vault','单曲与未收录',els.vaultGrid.dataset.count],['credits','制作名单',els.creditsGrid.dataset.count]];
  for(const grid of [els.vaultGrid,els.creditsGrid]) if(grid.dataset.count==='0') grid.innerHTML='<p>没有找到匹配条目，换个关键词试试。</p>';
  if(output.hidden)return;
  output.innerHTML=`<span>搜索结果</span>${all.map(([view,label,n])=>`<button data-switch="${view}" aria-pressed="${state.activeView===view}">${label} ${n||0}</button>`).join('')}<button id="clearQuery">清空搜索 ×</button>`;
  for(const button of output.querySelectorAll('[data-switch]'))button.onclick=()=>switchView(button.dataset.switch);
  document.getElementById('clearQuery').onclick=()=>{els.searchInput.value='';searchAll();els.searchInput.focus();};
}

init();
