import { TICK_RATE, attachmentWindow, resolveClipTimings, secToTicks, ticksToSec } from './timelineEvaluator.js';
import { ATOM_SLOTS, ATOM_SLOT_MAP, classifyClipToAtomSlot, summarizeAtomSlots } from './atomWorkshop.js';

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const ROLE_COLORS = {
  pivot: '#22d3ee',
  core: '#f97316',
  sigil: '#38bdf8',
  spark: '#facc15',
  smoke: '#94a3b8',
  shockwave: '#fb7185',
  slash: '#a78bfa',
  beam: '#22d3ee',
  lightning: '#60a5fa',
  crack: '#d97706',
  trail: '#34d399',
  shield: '#2dd4bf',
  vortex: '#f43f5e',
  aura: '#c084fc',
  debris: '#818cf8',
  other: '#64748b',
};

function clipTitle(clip) {
  if (clip.kind === 'emitter') return '✨ ' + clip.titleZh.replace(/^✨\s*/, '');
  if (clip.kind === 'trail') return '🌊 ' + clip.titleZh.replace(/^🌊\s*/, '');
  const prefix = clip.kind === 'pivot' ? '🎯 ' : clip.runtimeSource?.live ? '实时 · ' : '';
  return prefix + clip.titleZh;
}

/**
 * Bottom Multi-Track 240Hz Timeline Composer.
 * Supports:
 *  - Drag & drop module cards from the right library onto ANY track and ANY time offset
 *  - Dragging clip bodies to move startTick and/or switch tracks
 *  - Dragging left/right clip handles to trim startTick / endTick
 *  - Scrubbing the 240Hz playhead ruler
 *  - Track Mute (M) / Solo (S) / +Track / Undo / Redo / Clear
 */
export class TimelineView {
  constructor(container, store, { onSeekTick, onDropModule, onSave, onSaveAs, onRename, onAddPivot, onAddTrail, onAddEmitter, onMutate }) {
    this.container = container;
    this.store = store;
    this.onSeekTick = onSeekTick;
    this.onDropModule = onDropModule;
    this.onMutate = onMutate;

    this.pxPerSec = 140;
    this.currentTick = 0;
    this.dragGhost = null;
    this.workshopOpen = false;
    this.lockedSlots = new Set();
    this.mutateSeed = 101;
    this.mutateIntensity = 0.7;
    this.lastMutateNote = '';

    this._renderShell();
    this.container.querySelector('#tlAddPivotBtn').onclick = onAddPivot;
    this.container.querySelector('#tlAddTrailBtn').onclick = onAddTrail;
    this.container.querySelector('#tlAddEmitterBtn').onclick = onAddEmitter;
    this.mutateBtn.onclick = () => this._runMutate();
    this.workshopBtn.onclick = () => {
      this.workshopOpen = !this.workshopOpen;
      this.workshopBtn.setAttribute('aria-pressed', String(this.workshopOpen));
      this.workshopBar.classList.toggle('hidden', !this.workshopOpen);
      if (this.workshopOpen) this._renderWorkshopBar();
    };
    this.saveBtn.onclick = onSave;
    this.saveAsBtn.onclick = onSaveAs;
    this.renameBtn.onclick = onRename;
    this.store.subscribe(() => this.render());
    this.render();
  }

  _readSeedFromControl() {
    if (!this.workshopOpen) return this.mutateSeed;
    const seedInp = this.workshopBar?.querySelector('#tlWsSeed');
    if (seedInp) {
      const n = seedInp.valueAsNumber;
      if (Number.isFinite(n)) {
        this.mutateSeed = Math.max(1, Math.min(999999, Math.trunc(n)));
      }
    }
    return this.mutateSeed;
  }

  _runMutate() {
    try {
      const seed = this._readSeedFromControl();
      const res = this.store.applyMutation({
        seed,
        lockedSlots: this.lockedSlots,
        intensity: this.mutateIntensity,
      });
      this.mutateSeed = res.nextSeed;
      this.lastMutateNote = res.summaryZh;
      this.onMutate?.(res);
      if (this.workshopOpen) this._renderWorkshopBar();
    } catch (err) {
      this.lastMutateNote = err.message || '变异失败';
      this.onMutate?.({ summaryZh: this.lastMutateNote, error: true });
      if (this.workshopOpen) this._renderWorkshopBar();
    }
  }

  _renderWorkshopBar() {
    if (!this.workshopBar) return;
    const prevSeedInp = this.workshopBar.querySelector('#tlWsSeed');
    const editingSeed = prevSeedInp && document.activeElement === prevSeedInp;
    const seedDisplay = editingSeed ? prevSeedInp.value : String(this.mutateSeed);
    const counts = summarizeAtomSlots(this.store.state.clips);
    this.workshopBar.innerHTML = `
      <div class="tl-ws-slots" title="点击槽位可锁定/解锁（锁定后一键变异将跳过该槽位）">
        ${ATOM_SLOTS.map((slot) => {
          const locked = this.lockedSlots.has(slot.id);
          const count = counts[slot.id] || 0;
          return `<button class="tl-slot-chip ${locked ? 'locked' : ''} ${count > 0 ? 'occupied' : ''}" data-slot="${slot.id}" title="${escapeHtml(slot.desc)} · 点击${locked ? '解锁' : '锁定'}">
            <span>${slot.icon} ${escapeHtml(slot.zh.split(' ')[0])}</span>
            <span class="tl-slot-count">${count}</span>
            <span class="tl-slot-lock">${locked ? '🔒' : '🔓'}</span>
          </button>`;
        }).join('')}
      </div>
      <div class="tl-ws-controls">
        <label>种子 <input id="tlWsSeed" type="number" min="1" max="999999" step="1" value="${escapeHtml(seedDisplay)}" /></label>
        <label>幅度 <input id="tlWsIntensity" type="range" min="0.15" max="1" step="0.05" value="${this.mutateIntensity}" /><span class="mono">${Math.round(this.mutateIntensity * 100)}%</span></label>
        <button id="tlWsGoBtn" class="btn-accent" ${this.store.state.clips.length ? '' : 'disabled'}>🎲 生成变异</button>
        ${this.lastMutateNote ? `<span class="tl-ws-note" title="${escapeHtml(this.lastMutateNote)}">${escapeHtml(this.lastMutateNote)}</span>` : ''}
      </div>
    `;
    for (const btn of this.workshopBar.querySelectorAll('[data-slot]')) {
      btn.onclick = () => {
        const id = btn.dataset.slot;
        if (this.lockedSlots.has(id)) this.lockedSlots.delete(id);
        else this.lockedSlots.add(id);
        this._renderWorkshopBar();
      };
    }
    const seedInp = this.workshopBar.querySelector('#tlWsSeed');
    const intInp = this.workshopBar.querySelector('#tlWsIntensity');
    seedInp.oninput = () => {
      const n = seedInp.valueAsNumber;
      if (Number.isFinite(n) && n >= 1) {
        this.mutateSeed = Math.max(1, Math.min(999999, Math.trunc(n)));
      }
    };
    seedInp.onchange = () => {
      const n = seedInp.valueAsNumber;
      if (Number.isFinite(n)) {
        this.mutateSeed = Math.max(1, Math.min(999999, Math.trunc(n)));
        seedInp.value = String(this.mutateSeed);
      } else {
        seedInp.value = String(this.mutateSeed);
      }
    };
    intInp.oninput = () => {
      this.mutateIntensity = intInp.valueAsNumber;
      intInp.nextElementSibling.textContent = `${Math.round(this.mutateIntensity * 100)}%`;
    };
    this.workshopBar.querySelector('#tlWsGoBtn').onclick = () => this._runMutate();
  }

  _renderShell() {
    this.container.innerHTML = `
      <div class="tl-toolbar">
        <div class="tl-tb-left">
          <span class="tl-badge">组合时间轴</span>
          <input id="tlTitleInput" class="tl-title-input" type="text" maxlength="100" title="复合特效名称" />
          <button id="tlSaveBtn" class="btn-accent">💾 保存/覆盖</button>
          <button id="tlSaveAsBtn" class="btn-ghost">📝 另存为</button>
          <button id="tlRenameBtn" class="btn-ghost">✏️ 重命名</button>
          <span id="tlSaveStatus" role="status"></span>
        </div>
        <div class="tl-tb-right">
          <select id="tlLoopSelect" class="tl-select" title="整体循环模式">
            <option value="loop">循环播放</option>
            <option value="once">单次播放</option>
          </select>
          <button id="tlAddPivotBtn" class="btn-ghost" title="创建三个等距旋转的挂载点">🎯 + 旋转枢纽</button>
          <button id="tlAddTrailBtn" class="btn-ghost" title="跟随选中的片段，沿运动路径留下世界空间拖尾">🌊 + 拖尾轨</button>
          <button id="tlAddEmitterBtn" class="btn-ghost" title="挂载到选中的片段，发射世界或局部空间粒子">✨ + 粒子发射器</button>
          <button id="tlMutateBtn" class="btn-ghost" title="按 7 槽位约束与种子安全变异整套技能（一步可撤销）">🎲 一键变异</button>
          <button id="tlWorkshopBtn" class="btn-ghost" aria-pressed="false" title="展开 7 槽位原子工坊：锁定槽位、种子与变异幅度">🧬 原子工坊</button>
          <button id="tlAddTrackBtn" class="btn-ghost">+ 轨道</button>
          <button id="tlUndoBtn" class="btn-ghost" title="撤销">↶</button>
          <button id="tlRedoBtn" class="btn-ghost" title="重做">↷</button>
          <button id="tlClearBtn" class="btn-ghost" title="清空全部轨道">清空</button>
          <span id="tlTickReadout" class="mono tl-readout">0.00s / 3.00s · T0</span>
          <label class="tl-zoom">
            <span>缩放</span>
            <input id="tlZoomRange" type="range" min="70" max="320" step="10" value="140" />
          </label>
        </div>
      </div>
      <div id="tlWorkshopBar" class="tl-workshop-bar hidden"></div>
      <div class="tl-body" id="tlBody">
        <div class="tl-ruler-row">
          <div class="tl-header-spacer">轨道 / 静音 · 独奏</div>
          <div class="tl-ruler-scroll" id="tlRulerScroll">
            <div class="tl-ruler-track" id="tlRulerTrack">
              <div class="tl-playhead-cap" id="tlPlayheadCap"></div>
            </div>
          </div>
        </div>
        <div class="tl-tracks-wrap" id="tlTracksWrap"></div>
      </div>
    `;

    this.titleInput = this.container.querySelector('#tlTitleInput');
    this.saveBtn = this.container.querySelector('#tlSaveBtn');
    this.saveAsBtn = this.container.querySelector('#tlSaveAsBtn');
    this.renameBtn = this.container.querySelector('#tlRenameBtn');
    this.saveStatus = this.container.querySelector('#tlSaveStatus');
    this.loopSelect = this.container.querySelector('#tlLoopSelect');
    this.mutateBtn = this.container.querySelector('#tlMutateBtn');
    this.workshopBtn = this.container.querySelector('#tlWorkshopBtn');
    this.workshopBar = this.container.querySelector('#tlWorkshopBar');
    this.addTrackBtn = this.container.querySelector('#tlAddTrackBtn');
    this.undoBtn = this.container.querySelector('#tlUndoBtn');
    this.redoBtn = this.container.querySelector('#tlRedoBtn');
    this.clearBtn = this.container.querySelector('#tlClearBtn');
    this.tickReadout = this.container.querySelector('#tlTickReadout');
    this.zoomRange = this.container.querySelector('#tlZoomRange');
    this.rulerScroll = this.container.querySelector('#tlRulerScroll');
    this.rulerTrack = this.container.querySelector('#tlRulerTrack');
    this.playheadCap = this.container.querySelector('#tlPlayheadCap');
    this.tracksWrap = this.container.querySelector('#tlTracksWrap');

    this.titleInput.addEventListener('change', () => {
      const titleZh = this.titleInput.value.trim() || '自定义复合特效';
      this.store.setMeta({ titleZh });
    });
    this.loopSelect.addEventListener('change', () => {
      this.store.setMeta({ loopMode: this.loopSelect.value });
    });
    this.addTrackBtn.addEventListener('click', () => this.store.addTrack());
    this.undoBtn.addEventListener('click', () => this.store.undo());
    this.redoBtn.addEventListener('click', () => this.store.redo());
    this.clearBtn.addEventListener('click', () => {
      if (this.store.state.clips.length === 0 || confirm('确定清空时间轴上的所有模块片段？')) {
        this.store.clearAll();
      }
    });
    this.zoomRange.addEventListener('input', () => {
      this.pxPerSec = parseInt(this.zoomRange.value, 10) || 140;
      this.render();
    });

    // Ruler scrubbing
    let scrubbing = false;
    const seekFromPointer = (clientX) => {
      const rect = this.rulerTrack.getBoundingClientRect();
      const x = Math.max(0, clientX - rect.left);
      const sec = x / this.pxPerSec;
      const maxSec = Math.max(3, ticksToSec(this.store.state.durationTicks));
      const clampedSec = Math.min(maxSec, Math.max(0, sec));
      const tick = secToTicks(clampedSec);
      this.setPlayheadTick(tick);
      this.onSeekTick?.(tick);
    };
    this.rulerTrack.addEventListener('pointerdown', (e) => {
      scrubbing = true;
      this.rulerTrack.setPointerCapture(e.pointerId);
      seekFromPointer(e.clientX);
    });
    this.rulerTrack.addEventListener('pointermove', (e) => {
      if (!scrubbing) return;
      seekFromPointer(e.clientX);
    });
    this.rulerTrack.addEventListener('pointerup', (e) => {
      scrubbing = false;
      try { this.rulerTrack.releasePointerCapture(e.pointerId); } catch {}
    });
  }

  revealSelection() {
    this.tracksWrap.querySelector('.tl-clip.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  _getTimelineWidthPx() {
    const durSec = Math.max(5.0, ticksToSec(this.store.state.durationTicks) + 2.0);
    return Math.max(640, Math.ceil(durSec * this.pxPerSec));
  }

  setSaveStatus(message, error = false) {
    this.saveStatus.textContent = message;
    this.saveStatus.title = message;
    this.saveStatus.classList.toggle('error', error);
  }

  setSaving(busy) {
    this.saveBtn.disabled = this.saveAsBtn.disabled = this.titleInput.disabled = busy;
    this.renameBtn.disabled = busy || !this.store.savedId;
  }

  setPlayheadTick(tick) {
    this.currentTick = Math.max(0, Math.round(tick));
    const sec = ticksToSec(this.currentTick);
    const totalSec = ticksToSec(this.store.state.durationTicks);
    const x = sec * this.pxPerSec;
    this.playheadCap.style.left = `${x}px`;
    this.tracksWrap.querySelectorAll('.tl-playhead-line').forEach((line) => {
      line.style.left = `${x}px`;
    });
    this.tickReadout.textContent = `${sec.toFixed(2)}s / ${totalSec.toFixed(2)}s · T${this.currentTick}`;
  }

  render() {
    const state = this.store.state;
    if (document.activeElement !== this.titleInput) {
      this.titleInput.value = state.titleZh || '自定义复合特效';
    }
    this.loopSelect.value = state.loopMode || 'loop';
    this.mutateBtn.disabled = state.clips.length === 0;
    this.undoBtn.disabled = this.store.undoStack.length === 0;
    this.redoBtn.disabled = this.store.redoStack.length === 0;
    if (this.workshopOpen) this._renderWorkshopBar();
    this.renameBtn.disabled = !this.store.savedId || this.saveBtn.disabled;
    this.renameBtn.title = this.store.savedId || '保存技能后即可重命名';
    if (this.lastState !== state || this.lastRevision !== state.revision || this.lastSavedId !== this.store.savedId) {
      this.setSaveStatus(this.store.dirty ? '未保存' : this.store.savedId ? '已保存' : '草稿');
      this.lastState = state;
      this.lastRevision = state.revision;
      this.lastSavedId = this.store.savedId;
    }

    const totalW = this._getTimelineWidthPx();
    const totalSec = totalW / this.pxPerSec;

    // 1. Render Ruler
    this.rulerTrack.style.width = `${totalW}px`;
    this.rulerTrack.querySelectorAll('.tl-tick').forEach((el) => el.remove());
    const majorStep = this.pxPerSec >= 180 ? 0.5 : 1.0;
    const minorStep = majorStep / 5;
    for (let s = 0; s <= totalSec + 0.001; s = Math.round((s + minorStep) * 1000) / 1000) {
      const isMajor = Math.abs((s / majorStep) - Math.round(s / majorStep)) < 0.01;
      const tickEl = document.createElement('div');
      tickEl.className = isMajor ? 'tl-tick major' : 'tl-tick minor';
      tickEl.style.left = `${s * this.pxPerSec}px`;
      if (isMajor) {
        tickEl.innerHTML = `<span>${s.toFixed(1)}s</span>`;
      }
      this.rulerTrack.appendChild(tickEl);
    }

    // 2. Render Track Rows
    this.tracksWrap.innerHTML = '';
    const playheadX = ticksToSec(this.currentTick) * this.pxPerSec;

    this.byId = new Map(state.clips.map((c) => [c.id, c]));
    try {
      this.resolvedTimings = resolveClipTimings(state.clips);
    } catch {
      this.resolvedTimings = new Map();
    }
    for (const track of state.tracks) {
      const row = document.createElement('div');
      row.className = `tl-track-row ${track.muted ? 'muted' : ''} ${this.store.soloTrackId === track.id ? 'solo' : ''}`;
      row.dataset.trackId = track.id;

      const head = document.createElement('div');
      head.className = 'tl-track-head';
      head.innerHTML = `
        <span class="tl-track-name" title="${escapeHtml(track.name)}">${escapeHtml(track.name)}</span>
        <div class="tl-track-btns">
          <button class="tl-ms-btn ${track.muted ? 'active-m' : ''}" data-act="mute" title="静音轨道">M</button>
          <button class="tl-ms-btn ${this.store.soloTrackId === track.id ? 'active-s' : ''}" data-act="solo" title="独奏轨道">S</button>
        </div>
      `;
      head.querySelector('[data-act="mute"]').onclick = () => this.store.toggleMute(track.id);
      head.querySelector('[data-act="solo"]').onclick = () => this.store.toggleSolo(track.id);

      const lane = document.createElement('div');
      lane.className = 'tl-lane';
      lane.style.width = `${totalW}px`;
      lane.dataset.trackId = track.id;

      // Playhead vertical line
      const ph = document.createElement('div');
      ph.className = 'tl-playhead-line';
      ph.style.left = `${playheadX}px`;
      lane.appendChild(ph);

      // Drop target ghost indicator
      const ghost = document.createElement('div');
      ghost.className = 'tl-drop-ghost hidden';
      lane.appendChild(ghost);

      // Drag-and-drop from right module library onto ANY time point in this track!
      lane.addEventListener('dragover', (e) => {
        if (!e.dataTransfer.types.includes('application/x-vfx-module') && !e.dataTransfer.types.includes('text/plain')) {
          return;
        }
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        lane.classList.add('drop-active');
        const rect = lane.getBoundingClientRect();
        const x = Math.max(0, e.clientX - rect.left);
        const dropSec = Math.max(0, Math.round((x / this.pxPerSec) * 20) / 20); // snap 0.05s
        ghost.style.left = `${dropSec * this.pxPerSec}px`;
        ghost.textContent = `+ ${dropSec.toFixed(2)}s`;
        ghost.classList.remove('hidden');
      });
      lane.addEventListener('dragleave', () => {
        lane.classList.remove('drop-active');
        ghost.classList.add('hidden');
      });
      lane.addEventListener('drop', (e) => {
        e.preventDefault();
        lane.classList.remove('drop-active');
        ghost.classList.add('hidden');
        const modId = e.dataTransfer.getData('application/x-vfx-module') || e.dataTransfer.getData('text/plain');
        if (!modId) return;
        const rect = lane.getBoundingClientRect();
        const x = Math.max(0, e.clientX - rect.left);
        const dropSec = Math.max(0, Math.round((x / this.pxPerSec) * 20) / 20);
        const startTick = secToTicks(dropSec);
        this.onDropModule?.(modId, { trackId: track.id, startTick });
      });

      // Render clips in this track
      const trackClips = state.clips.filter((c) => c.trackId === track.id);
      if (trackClips.length === 1) {
        const [only] = trackClips;
        const label = head.querySelector('.tl-track-name');
        label.onclick = () => this.store.selectClip(only.id);
        label.title = only.titleZh;
        let depth = 0;
        for (let p = this.byId.get(only.parentId); p; p = this.byId.get(p.parentId)) depth++;
        if (depth) {
          label.style.paddingLeft = Math.min(depth * 7, 28) + 'px';
          label.textContent = '↳ ' + only.titleZh;
          label.title += ' · 挂载于 ' + this.byId.get(only.parentId).titleZh;
        }
        if (only.kind !== 'module') label.textContent = clipTitle(only);
      } else if (trackClips.some((c) => c.kind === 'emitter')) {
        head.querySelector('.tl-track-name').textContent = '✨ ' + track.name.replace(/^✨\s*/, '');
      } else if (trackClips.some((c) => c.kind === 'trail')) {
        head.querySelector('.tl-track-name').textContent = '🌊 ' + track.name.replace(/^🌊\s*/, '');
      }
      for (const clip of trackClips) {
        if ((clip.kind === 'trail' || clip.kind === 'emitter') && clip.enabled !== false) {
          const chain = [];
          for (let p = clip; p; p = this.byId.get(p.parentId)) chain.push(p);
          const window = attachmentWindow(chain, this.resolvedTimings);
          if (window.endTick > window.startTick) {
            const fade = document.createElement('div');
            fade.className = clip.kind === 'emitter' ? 'tl-emitter-fade' : 'tl-trail-fade';
            fade.style.left = ticksToSec(window.endTick) * this.pxPerSec + 'px';
            const life = clip.kind === 'emitter' ? clip.emitter.lifetime : clip.trail.lifetimeSec;
            fade.style.width = ticksToSec(secToTicks(life)) * this.pxPerSec + 'px';
            lane.appendChild(fade);
          }
        }
        const clipEl = this._buildClipElement(clip, track.id);
        lane.appendChild(clipEl);
      }

      row.appendChild(head);
      row.appendChild(lane);
      this.tracksWrap.appendChild(row);
    }

    // 3. Extra "+ Drop here to create new track" lane at bottom
    const newRow = document.createElement('div');
    newRow.className = 'tl-track-row tl-new-row';
    newRow.innerHTML = `
      <div class="tl-track-head tl-new-head">+ 新轨道</div>
      <div class="tl-lane tl-new-lane" style="width:${totalW}px">
        <span class="tl-new-hint">将右侧粒子/模块拖到这里任意时间点，自动新建轨道</span>
        <div class="tl-drop-ghost hidden"></div>
      </div>
    `;
    const newLane = newRow.querySelector('.tl-new-lane');
    const newGhost = newRow.querySelector('.tl-drop-ghost');
    newLane.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      newLane.classList.add('drop-active');
      const rect = newLane.getBoundingClientRect();
      const x = Math.max(0, e.clientX - rect.left);
      const dropSec = Math.max(0, Math.round((x / this.pxPerSec) * 20) / 20);
      newGhost.style.left = `${dropSec * this.pxPerSec}px`;
      newGhost.textContent = `+ 新轨道 @ ${dropSec.toFixed(2)}s`;
      newGhost.classList.remove('hidden');
    });
    newLane.addEventListener('dragleave', () => {
      newLane.classList.remove('drop-active');
      newGhost.classList.add('hidden');
    });
    newLane.addEventListener('drop', (e) => {
      e.preventDefault();
      newLane.classList.remove('drop-active');
      newGhost.classList.add('hidden');
      const modId = e.dataTransfer.getData('application/x-vfx-module') || e.dataTransfer.getData('text/plain');
      if (!modId) return;
      const rect = newLane.getBoundingClientRect();
      const x = Math.max(0, e.clientX - rect.left);
      const dropSec = Math.max(0, Math.round((x / this.pxPerSec) * 20) / 20);
      this.onDropModule?.(modId, { newTrack: true, startTick: secToTicks(dropSec) });
    });
    this.tracksWrap.appendChild(newRow);

    // Sync horizontal scroll between tracksWrap and rulerScroll
    this.tracksWrap.onscroll = () => {
      this.rulerScroll.scrollLeft = this.tracksWrap.scrollLeft;
    };

    this.setPlayheadTick(this.currentTick);
  }

  _buildClipElement(clip, trackId) {
    const timing = this.resolvedTimings?.get(clip.id);
    const effStart = timing ? timing.startTick : clip.startTick;
    const effEnd = timing ? timing.endTick : clip.endTick;
    const startSec = ticksToSec(effStart);
    const endSec = ticksToSec(effEnd);
    const leftPx = startSec * this.pxPerSec;
    const widthPx = Math.max(26, (endSec - startSec) * this.pxPerSec);
    const color = ROLE_COLORS[clip.role] || ROLE_COLORS.other;
    const selected = this.store.selectedClipId === clip.id;

    const el = document.createElement('div');
    el.className = `tl-clip ${selected ? 'selected' : ''} ${clip.enabled === false ? 'disabled' : ''}`;
    el.style.left = `${leftPx}px`;
    el.style.width = `${widthPx}px`;
    el.style.setProperty('--clip-color', color);
    el.dataset.clipId = clip.id;

    const parent = this.byId.get(clip.parentId);
    const badge = parent ? `↳ 挂载于: ${parent.titleZh}` : '';
    const slotInfo = ATOM_SLOT_MAP[classifyClipToAtomSlot(clip)];
    const phaseTarget = clip.phaseRef?.clipId ? this.byId.get(clip.phaseRef.clipId) : null;
    const fxTags = [];
    if (clip.orbitBend?.enabled) fxTags.push('🌀弯');
    if (clip.palette?.enabled) fxTags.push('🎨');
    if (phaseTarget) fxTags.push(`⛓${phaseTarget.titleZh}`);
    el.title = [clip.titleZh, slotInfo ? `${slotInfo.icon} ${slotInfo.zh}` : '', badge, ...fxTags].filter(Boolean).join(' · ');
    const thumbHtml = clip.thumbUrl
      ? `<img class="tl-clip-thumb" src="${escapeHtml(clip.thumbUrl)}" alt="" draggable="false" />`
      : '';

    el.innerHTML = `
      <div class="tl-handle tl-handle-l" title="拖拽裁剪入点"></div>
      <div class="tl-clip-content">
        ${thumbHtml}
        <span class="tl-clip-title">${escapeHtml(clipTitle(clip))}</span>
        ${clip.motion.cloneCount > 1 ? `<span class="tl-count">×${clip.motion.cloneCount}</span>` : ''}
        ${fxTags.map((t) => `<span class="tl-fx-tag">${escapeHtml(t)}</span>`).join('')}
        ${parent ? `<span class="tl-parent">${escapeHtml(badge)}</span>` : ''}
        <span class="tl-clip-time mono">${startSec.toFixed(2)}s–${endSec.toFixed(2)}s</span>
      </div>
      <button class="tl-clip-del" title="删除片段">×</button>
      <div class="tl-handle tl-handle-r" title="拖拽裁剪出点"></div>
    `;

    el.querySelector('.tl-clip-del').addEventListener('pointerdown', (e) => e.stopPropagation());
    el.querySelector('.tl-clip-del').addEventListener('click', (e) => {
      e.stopPropagation();
      this.store.removeClip(clip.id);
    });

    // Pointer drag: move body OR trim left/right edges
    const startDrag = (mode, downEvent) => {
      downEvent.stopPropagation();
      this.store.selectClip(clip.id);
      const startX = downEvent.clientX;
      const origStart = clip.startTick;
      const origEnd = clip.endTick;
      const origEffStart = effStart;
      const origEffEnd = effEnd;
      const origPhaseOffset = clip.phaseRef ? (clip.phaseRef.offsetTicks || 0) : null;
      const origIn = clip.inTick || 0;
      const origOut = clip.outTick || clip.sourceDurationTicks || 600;
      const srcDur = clip.sourceDurationTicks || origOut || 600;
      const speed = Math.max(0.05, Number(clip.speed) || 1.0);
      const origLen = Math.max(12, origEffEnd - origEffStart);
      const origTrack = trackId;
      let pushedUndo = false;

      const onMove = (mv) => {
        const dxPx = mv.clientX - startX;
        const rawDeltaTicks = (dxPx / this.pxPerSec) * TICK_RATE;
        // Snap to 12 ticks (0.05s) unless Shift is held
        const snap = mv.shiftKey ? 1 : 12;
        const deltaTicks = Math.round(rawDeltaTicks / snap) * snap;

        if (!pushedUndo && Math.abs(dxPx) > 2) {
          this.store._pushUndo();
          pushedUndo = true;
        }
        if (!pushedUndo) return;

        if (mode === 'move') {
          const clampedDelta = Math.max(-origEffStart, deltaTicks);
          const newStart = Math.max(0, origStart + clampedDelta);
          const newEnd = newStart + origLen;
          // Detect vertical track change
          let targetTrack = origTrack;
          const rows = this.tracksWrap.querySelectorAll('.tl-track-row[data-track-id]');
          for (const r of rows) {
            const rect = r.getBoundingClientRect();
            if (mv.clientY >= rect.top && mv.clientY <= rect.bottom) {
              targetTrack = r.dataset.trackId;
              break;
            }
          }
          const patch = { startTick: newStart, endTick: newEnd, trackId: targetTrack };
          if (clip.phaseRef && origPhaseOffset !== null) {
            patch.phaseRef = { ...clip.phaseRef, offsetTicks: origPhaseOffset + clampedDelta };
          }
          this.store.updateClip(clip.id, patch, false);
        } else if (mode === 'trim-l') {
          const minDelta = Math.max(-origEffStart, Math.ceil(-origIn / speed));
          const maxDelta = Math.min(origLen - 24, Math.floor((origOut - 12 - origIn) / speed));
          const actualDelta = Math.max(minDelta, Math.min(maxDelta, deltaTicks));
          const nextIn = Math.max(0, Math.min(origOut - 12, Math.round(origIn + actualDelta * speed)));
          const nextLen = Math.max(24, origLen - actualDelta);
          const patch = {
            startTick: Math.max(0, origStart + actualDelta),
            endTick: Math.max(0, origStart + actualDelta) + nextLen,
            inTick: nextIn,
          };
          if (clip.phaseRef && origPhaseOffset !== null) {
            patch.phaseRef = { ...clip.phaseRef, offsetTicks: origPhaseOffset + actualDelta };
          }
          this.store.updateClip(clip.id, patch, false);
        } else if (mode === 'trim-r') {
          let nextLen = Math.max(24, origLen + deltaTicks);
          const patch = {};
          if ((clip.loopMode || 'once') === 'once' && clip.kind === 'module') {
            const maxAvailTicks = Math.max(24, Math.floor((srcDur - origIn) / speed));
            nextLen = Math.min(nextLen, maxAvailTicks);
            patch.outTick = Math.max(origIn + 12, Math.min(srcDur, Math.round(origIn + nextLen * speed)));
          }
          patch.endTick = origStart + nextLen;
          this.store.updateClip(clip.id, patch, false);
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    el.addEventListener('pointerdown', (e) => {
      if (e.target.classList.contains('tl-handle-l')) startDrag('trim-l', e);
      else if (e.target.classList.contains('tl-handle-r')) startDrag('trim-r', e);
      else startDrag('move', e);
    });

    return el;
  }
}
