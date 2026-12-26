import { ERAS, VAULT_ITEMS, COLLABORATORS } from './data.js';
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
  selectEra('freudian');
  renderVault();
  renderCredits();
  updateStats();
  startSpectrumVisualizer(els.spectrumCanvas, engine);
}

// ============================================================================
// AUDIO TRANSPORT & ROTARY KNOBS
// ============================================================================
function initAudioAndKnobs() {
  els.playBtn.addEventListener('click', async () => {
    const playing = await engine.toggle();
    els.playBtn.classList.toggle('playing', playing);
    els.audioLed.classList.toggle('active', playing);
    els.playIcon.textContent = playing ? '❚❚' : '▶';
    els.playLabel.textContent = playing ? 'PAUSE AMBIENT' : 'PLAY AMBIENT';
    els.monitorModeChip.textContent = playing ? 'AMBIENT PAD: LIVE' : 'AMBIENT PAD: STANDBY';
  });

  document.querySelectorAll('.knob-unit').forEach((unit) => {
    const param = unit.dataset.param;
    const min = Number(unit.dataset.min);
    const max = Number(unit.dataset.max);
    const unitLabel = unit.dataset.unit || '';
    let value = Number(unit.dataset.value);

    const dial = unit.querySelector('.knob-dial');
    const indicator = unit.querySelector('.knob-indicator');
    const valueEl = unit.querySelector('.knob-value');

    const updateKnob = (newVal) => {
      value = Math.max(min, Math.min(max, Math.round(newVal)));
      const ratio = (value - min) / (max - min);
      const deg = -135 + ratio * 270;
      indicator.style.transform = `rotate(${deg}deg)`;
      valueEl.textContent = `${value}${unitLabel}`;
      dial.setAttribute('aria-valuenow', String(value));
      engine.setParam(param, value);
    };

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
    { id: 'vault', year: '2013–25', name: 'Off-Album Vault', isVault: true }
  ];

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
      if (id === 'vault') {
        switchView('vault');
        document.body.setAttribute('data-era', 'vault');
        updateTimelineScrubber(timelineItems.length - 1, timelineItems.length);
      } else {
        switchView('studio');
        selectEra(id);
      }
    });
  });

  // Allow dragging anywhere on the timeline track
  let scrubbing = false;
  const scrubToClientX = (clientX) => {
    const rect = els.timelineTrack.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (timelineItems.length - 1));
    const target = timelineItems[idx];
    if (target.isVault) {
      switchView('vault');
      document.body.setAttribute('data-era', 'vault');
      updateTimelineScrubber(idx, timelineItems.length);
    } else {
      switchView('studio');
      selectEra(target.id);
    }
  };

  els.timelineTrack.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.timeline-node')) return;
    scrubbing = true;
    els.timelineTrack.setPointerCapture(e.pointerId);
    scrubToClientX(e.clientX);
  });
  els.timelineTrack.addEventListener('pointermove', (e) => {
    if (scrubbing) scrubToClientX(e.clientX);
  });
  els.timelineTrack.addEventListener('pointerup', () => {
    scrubbing = false;
  });
}

function updateTimelineScrubber(activeIdx, totalCount) {
  const pct = totalCount > 1 ? (activeIdx / (totalCount - 1)) * 100 : 0;
  els.timelineProgress.style.width = `${pct}%`;
  els.timelinePlayhead.style.left = `${pct}%`;

  els.timelineNodes.querySelectorAll('.timeline-node').forEach((node, idx) => {
    node.classList.toggle('active', idx === activeIdx);
  });
}

// ============================================================================
// TABS & SEARCH / FILTERING
// ============================================================================
function initTabsAndFilters() {
  els.viewTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      switchView(tab.dataset.view);
    });
  });

  els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value.trim().toLowerCase();
    renderTracks();
    renderVault();
    renderCredits();
  });

  els.filterPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      const mode = pill.dataset.filter;
      state.filterMode = mode;
      els.filterPills.forEach((p) => p.classList.toggle('active', p === pill));

      if (mode === 'unreleased') {
        switchView('vault');
        document.body.setAttribute('data-era', 'vault');
      } else {
        if (state.activeView === 'vault') switchView('studio');
        renderTracks();
      }
    });
  });
}

function switchView(viewName) {
  state.activeView = viewName;
  els.viewTabs.forEach((t) => {
    const isActive = t.dataset.view === viewName;
    t.classList.toggle('active', isActive);
    t.setAttribute('aria-selected', String(isActive));
  });
  els.viewPanels.forEach((p) => {
    p.classList.toggle('active', p.id === `view-${viewName}`);
  });
}

// ============================================================================
// ERA SELECTION & LEFT SIDEBAR
// ============================================================================
function selectEra(eraId) {
  state.activeEraId = eraId;
  const eraIdx = ERAS.findIndex((e) => e.id === eraId);
  const era = ERAS[eraIdx] || ERAS[0];

  // Shift Dreamcore ambient environment
  document.body.setAttribute('data-era', era.id);
  engine.setChord(era.chordFreqs);
  els.monitorChordReadout.textContent = `KEY: ${era.keySignature} // ${era.bpm} BPM`;

  // Update timeline scrubber (+1 for vault node)
  updateTimelineScrubber(eraIdx, ERAS.length + 1);

  renderEraSidebar(era);

  // Select first track of era if current track doesn't belong
  if (!state.selectedTrackKey.startsWith(`${era.id}::`) && era.tracks.length) {
    state.selectedTrackKey = `${era.id}::${era.tracks[0].num}`;
  }

  renderTracks();
  renderInspector();
}

function renderEraSidebar(activeEra) {
  els.eraList.innerHTML = ERAS.map(
    (era) => `
    <button class="era-item ${era.id === activeEra.id ? 'active' : ''}" data-era-id="${era.id}" type="button">
      <div>
        <span class="era-item-title">${era.title}</span>
        <span class="era-item-sub">${era.year} · ${era.type}</span>
      </div>
      <span class="era-item-count">${era.tracks.length} TRK</span>
    </button>
  `
  ).join('');

  els.eraList.querySelectorAll('.era-item').forEach((btn) => {
    btn.addEventListener('click', () => selectEra(btn.dataset.eraId));
  });

  els.eraAmbientCard.innerHTML = `
    <div class="era-cover-art" style="background: ${activeEra.gradient};">
      <div class="era-cover-meta">
        <span class="mono-label">${activeEra.releaseDate} · ${activeEra.label}</span>
        <h3>${activeEra.title}</h3>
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
        if (!haystack.includes(q)) return;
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
    els.tracksContainer.innerHTML = `
      <div style="padding: 36px 20px; text-align: center; color: var(--text-muted);">
        <p class="mono-label">NO MATCHING TRACKS IN THIS VIEW</p>
        <p style="margin-top: 6px; font-size: 13px;">尝试清空搜索关键词，或切换至「外网未收录 & 采样库」查看独立单曲与 Demo。</p>
      </div>
    `;
    return;
  }

  els.tracksContainer.innerHTML = items
    .map(({ era, track, key }) => {
      const isSelected = key === state.selectedTrackKey;
      const featText = track.feats.length ? `feat. ${track.feats.join(', ')}` : '';
      return `
        <div class="track-lane ${isSelected ? 'selected' : ''}" data-track-key="${key}">
          <div class="track-index">
            <span class="track-num">${track.num}</span>
            <span class="track-bpm">${track.bpm}</span>
          </div>
          <div class="track-main">
            <div class="track-title-row">
              <span class="track-name">${track.title}</span>
              ${state.searchQuery ? `<span class="badge badge-era">${era.title} (${era.year})</span>` : ''}
              ${featText ? `<span class="badge badge-feat">${featText}</span>` : ''}
              ${track.hasSample ? `<span class="badge badge-sample">SAMPLE / FLIP</span>` : ''}
              ${track.hasChoir ? `<span class="badge badge-choir">CHOIR</span>` : ''}
            </div>
            <div class="track-sub-meta">
              制作: ${track.producers.join(', ')} · 词曲: ${track.writers.slice(0, 3).join(', ')}${track.writers.length > 3 ? '…' : ''}
            </div>
          </div>
          <div class="waveform-strip" aria-hidden="true">
            ${deterministicWaveform(track.title + era.id)}
          </div>
        </div>
      `;
    })
    .join('');

  els.tracksContainer.querySelectorAll('.track-lane').forEach((lane) => {
    lane.addEventListener('click', () => {
      state.selectedTrackKey = lane.dataset.trackKey;
      const [eraId] = state.selectedTrackKey.split('::');
      if (eraId !== state.activeEraId) {
        const era = ERAS.find((e) => e.id === eraId);
        if (era) {
          document.body.setAttribute('data-era', era.id);
          engine.setChord(era.chordFreqs);
        }
      }
      renderTracks();
      renderInspector();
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

  els.inspectorPane.innerHTML = `
    <div class="inspector-header">
      <span class="mono-label">CHANNEL STRIP // ${era.title.toUpperCase()} (${era.year}) · TRK ${track.num}</span>
      <h2 class="inspector-title">${track.title}</h2>
      <div class="track-title-row">
        <span class="mono-chip">${track.key}</span>
        <span class="mono-chip">${track.bpm} BPM</span>
        <span class="mono-chip">${track.duration}</span>
        ${track.feats.length ? `<span class="badge badge-feat">feat. ${track.feats.join(', ')}</span>` : ''}
      </div>
    </div>

    <div class="inspector-section">
      <div class="section-label">
        <span>SONGWRITING &amp; PRODUCTION CREDITS</span>
        <span>词曲与制作</span>
      </div>
      <div class="credit-card">
        <div><strong>词曲作者 (Writers):</strong> ${track.writers.join(' · ')}</div>
        <div style="margin-top: 5px;"><strong>制作人 (Producers):</strong> ${track.producers.join(' · ')}</div>
      </div>
    </div>

    ${
      track.sampleInfo
        ? `
      <div class="inspector-section">
        <div class="section-label">
          <span>SAMPLE &amp; INTERPOLATION LINEAGE</span>
          <span>人声 / 器乐采样溯源</span>
        </div>
        <div class="sample-box">${track.sampleInfo}</div>
      </div>
    `
        : ''
    }

    <div class="inspector-section">
      <div class="section-label">
        <span>STEMS &amp; MIXING CONSOLE</span>
        <span>分轨混声与乐器拆解</span>
      </div>
      <div class="mixer-channels">
        ${track.stems
          .map((stem, idx) => {
            const isMuted = mix.muted.has(idx) || (hasSolo && !mix.soloed.has(idx));
            const isSolo = mix.soloed.has(idx);
            const lvl = mix.levels[idx] ?? stem.level;
            const db = ((lvl - 85) * 0.4).toFixed(1);
            const dbStr = Number(db) >= 0 ? `+${db} dB` : `${db} dB`;
            return `
              <div class="mixer-channel ${isMuted ? 'muted' : ''} ${isSolo ? 'soloed' : ''}" data-stem-idx="${idx}">
                <div class="channel-top">
                  <span class="channel-name">${stem.ch}</span>
                  <div class="channel-controls">
                    <button class="ms-btn ${mix.muted.has(idx) ? 'active-m' : ''}" data-action="mute" data-idx="${idx}" type="button" title="Mute Stem">M</button>
                    <button class="ms-btn ${isSolo ? 'active-s' : ''}" data-action="solo" data-idx="${idx}" type="button" title="Solo Stem">S</button>
                  </div>
                </div>
                <p class="channel-desc">${stem.desc}</p>
                <div class="fader-row">
                  <input class="fader-slider" type="range" min="0" max="100" value="${lvl}" data-idx="${idx}" aria-label="${stem.ch} level" />
                  <span class="fader-db">${dbStr}</span>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;

  // Wire M / S / Fader interactions
  els.inspectorPane.querySelectorAll('.ms-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const action = btn.dataset.action;
      if (action === 'mute') {
        if (mix.muted.has(idx)) mix.muted.delete(idx);
        else mix.muted.add(idx);
      } else if (action === 'solo') {
        if (mix.soloed.has(idx)) mix.soloed.delete(idx);
        else mix.soloed.add(idx);
      }
      renderInspector();
    });
  });

  els.inspectorPane.querySelectorAll('.fader-slider').forEach((slider) => {
    slider.addEventListener('input', (e) => {
      const idx = Number(slider.dataset.idx);
      const val = Number(e.target.value);
      mix.levels[idx] = val;
      const db = ((val - 85) * 0.4).toFixed(1);
      const dbEl = slider.parentElement.querySelector('.fader-db');
      dbEl.textContent = Number(db) >= 0 ? `+${db} dB` : `${db} dB`;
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
    return hay.includes(q);
  });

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
            <div><strong>制作/来源:</strong> ${item.producers.join(', ')}</div>
            <div style="margin-top:4px;"><strong>乐器与混声:</strong> ${item.instruments}</div>
          </div>
          <div class="sample-box">${item.sampleNote}</div>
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
    return `${c.name} ${c.role} ${c.eras} ${c.detail}`.toLowerCase().includes(q);
  });

  els.creditsGrid.innerHTML = filtered
    .map(
      (c) => `
      <article class="credit-node-card">
        <span class="mono-label">${c.eras}</span>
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
  els.statsReadout.textContent = `${ERAS.length} ERAS · ${totalAlbumTracks} ALBUM TRACKS · ${VAULT_ITEMS.length} OFF-ALBUM / SOUNDCLOUD`;
}

init();
