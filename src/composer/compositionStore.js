import { TICK_RATE, computeCompositionDurationTicks, resolveClipTimings } from './timelineEvaluator.js';
import { buildInstancePlan, normalizeClip } from './motionEvaluator.js';
import { safeSkillId } from './compositionRecipe.js';
export { slugifySkillId } from './compositionRecipe.js';

const STORAGE_KEY = '00gd_godot_vfx_composition_v1';

// Round 2 verified: at R=2.2 with Bend=1.0, Fireball spans 107.8 deg (< 120 deg) leaving ~12 deg breathing gap.
export const ORBIT_PRESET = Object.freeze({
  mode: 'orbit', cloneCount: 3, radius: 2.2, orbitSpeed: 180, faceTangent: true,
});

function makePivot(id, titleZh, startTick, endTick, motion) {
  return normalizeClip({
    kind: 'pivot', id, titleZh, role: 'pivot', roleZh: '枢纽',
    startTick, endTick: Math.max(startTick + 48, endTick), enabled: true, loopMode: 'loop', motion,
  });
}

function makeTrail(id, titleZh, parentId, startTick, endTick, trail) {
  return normalizeClip({
    kind: 'trail', id, titleZh, parentId, role: 'trail', roleZh: '拖尾', trail,
    startTick, endTick: Math.max(startTick + 12, endTick), enabled: true, loopMode: 'loop',
    tint: '#ffffff', opacity: 1, emission: 1, renderOrder: 0,
  });
}

function recipeContent({ revision, ...recipe }) {
  return JSON.stringify(recipe);
}

function nextNumber(items) {
  return items.reduce((n, item) => Math.max(n, Number(String(item.id).match(/\d+$/)?.[0] || 0) + 1), 1);
}

function emptyRecipe() {
  return {
    schema: 'vfx-composition-v1',
    id: 'custom_vfx_01',
    titleZh: '自定义复合特效',
    tickRate: TICK_RATE,
    durationTicks: 720,
    loopMode: 'loop',
    revision: 1,
    tracks: [
      { id: 'track_1', name: '轨道 1', muted: false },
      { id: 'track_2', name: '轨道 2', muted: false },
      { id: 'track_3', name: '轨道 3', muted: false },
    ],
    clips: [],
  };
}

export class CompositionStore {
  constructor() {
    this.listeners = new Set();
    this.undoStack = [];
    this.redoStack = [];
    this.soloTrackId = null;
    this.selectedClipId = null;
    this.savedId = null;
    this.dirty = false;
    this._savedContent = null;

    this.state = emptyRecipe();
    this.trackSeq = 4;
    this.clipSeq = 1;

    this._tryRestore();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    this._persist();
    for (const fn of this.listeners) fn(this.state);
  }

  _emit() {
    this.state.durationTicks = computeCompositionDurationTicks(this.state.clips);
    this.state.revision++;
    this.dirty = true;
    this._notify();
  }

  _pushUndo() {
    this.undoStack.push(JSON.stringify({
      recipe: this.state,
      savedId: this.savedId,
      savedContent: this._savedContent,
    }));
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  undo() {
    this._step(this.undoStack, this.redoStack);
  }

  redo() {
    this._step(this.redoStack, this.undoStack);
  }

  _step(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify({
      recipe: this.state,
      savedId: this.savedId,
      savedContent: this._savedContent,
    }));
    const entry = JSON.parse(from.pop());
    const recipe = entry.recipe || entry;
    if ('savedId' in entry) {
      this.savedId = entry.savedId;
      this._savedContent = entry.savedContent;
    }
    if (this.savedId) recipe.id = this.savedId;
    recipe.revision = this.state.revision + 1;
    const selection = this.selectedClipId;
    this._replaceState(recipe);
    if (recipe.clips.some((c) => c.id === selection)) this.selectedClipId = selection;
    this.dirty = recipeContent(this.state) !== this._savedContent;
    this._notify();
  }

  _replaceState(recipe) {
    this.state = recipe;
    this.clipSeq = nextNumber(recipe.clips);
    this.trackSeq = nextNumber(recipe.tracks);
    this.selectedClipId = recipe.clips[0]?.id || null;
    this.soloTrackId = null;
  }

  loadRecipe(recipe, savedId = null, dirty = false) {
    if (!Array.isArray(recipe?.clips) || !Array.isArray(recipe.tracks)) throw new Error('技能数据不完整');
    const state = structuredClone(recipe);
    state.clips = state.clips.map(normalizeClip);
    buildInstancePlan(state.clips);
    resolveClipTimings(state.clips);
    state.durationTicks = computeCompositionDurationTicks(state.clips);
    state.revision ||= 1;
    this._replaceState(state);
    this.undoStack.length = this.redoStack.length = 0;
    this.savedId = savedId;
    this.dirty = dirty;
    this._savedContent = dirty ? null : recipeContent(state);
    this._notify();
  }

  discardTarget(savedRecipe) {
    if (!this.savedId) return emptyRecipe();
    const original = savedRecipe || (this._savedContent && JSON.parse(this._savedContent));
    if (original?.id !== this.savedId || !Array.isArray(original.clips) || !Array.isArray(original.tracks)) {
      throw new Error('找不到已保存的组合，已保留当前草稿');
    }
    buildInstancePlan(original.clips);
    return original;
  }

  discardChanges(savedRecipe) {
    this.loadRecipe(this.discardTarget(savedRecipe), this.savedId);
  }

  // A rename changes disk metadata only. Keep any unsaved clip edits in the editor.
  markSaved(recipe, { preserveTitle = false } = {}) {
    const title = preserveTitle ? this.state.titleZh : recipe.titleZh;
    const savedContent = recipeContent(recipe);
    // Undoing a clip edit must not undo a disk rename or compare with an
    // obsolete saved version. Keep snapshots of other documents independent.
    for (const stack of [this.undoStack, this.redoStack]) {
      for (let i = 0; i < stack.length; i++) {
        const entry = JSON.parse(stack[i]);
        if (entry.savedId !== this.savedId || entry.recipe.id !== this.state.id) continue;
        entry.savedId = entry.recipe.id = recipe.id;
        if (entry.recipe.titleZh === this.state.titleZh) entry.recipe.titleZh = title;
        entry.savedContent = savedContent;
        stack[i] = JSON.stringify(entry);
      }
    }
    this.savedId = recipe.id;
    if (this.state.id !== recipe.id || this.state.titleZh !== title) {
      this.state.id = recipe.id;
      this.state.titleZh = title;
      this.state.revision++;
    }
    this._savedContent = savedContent;
    this.dirty = recipeContent(this.state) !== this._savedContent;
    this._notify();
  }

  detachSaved() {
    this.savedId = null;
    this._savedContent = null;
    this.dirty = true;
    this._notify();
  }

  _persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...this.state, savedId: this.savedId, dirty: this.dirty }));
    } catch {}
  }

  _tryRestore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const { savedId, dirty, ...recipe } = JSON.parse(raw);
      if (recipe.schema === 'vfx-composition-v1') {
        this.loadRecipe(recipe, savedId, dirty ?? !!recipe.clips.length);
      }
    } catch {}
  }

  get mutedTrackSet() {
    return new Set(this.state.tracks.filter((t) => t.muted).map((t) => t.id));
  }

  getSelectedClip() {
    return this.state.clips.find((c) => c.id === this.selectedClipId) || null;
  }

  selectClip(clipId) {
    this.selectedClipId = clipId;
    for (const fn of this.listeners) fn(this.state);
  }

  setMeta({ id, titleZh, loopMode }) {
    this._pushUndo();
    if (id !== undefined) this.state.id = safeSkillId(id) || 'custom_vfx';
    if (titleZh !== undefined) this.state.titleZh = titleZh;
    if (loopMode !== undefined) this.state.loopMode = loopMode;
    this._emit();
  }

  addTrack(name = null) {
    this._pushUndo();
    const id = this._appendTrack(name);
    this._emit();
    return id;
  }

  _appendTrack(name) {
    const id = `track_${this.trackSeq++}`;
    this.state.tracks.push({ id, name: name || `轨道 ${this.state.tracks.length + 1}`, muted: false });
    return id;
  }

  toggleMute(trackId) {
    const tr = this.state.tracks.find((t) => t.id === trackId);
    if (!tr) return;
    this._pushUndo();
    tr.muted = !tr.muted;
    this._emit();
  }

  toggleSolo(trackId) {
    this.soloTrackId = this.soloTrackId === trackId ? null : trackId;
    for (const fn of this.listeners) fn(this.state);
  }

  /**
   * Adds a decomposed module clip onto a track at any [startTick, endTick).
   */
  addClip(moduleEntry, { startTick = 0, trackId = null, offset = [0, 0, 0], newTrack = false } = {}) {
    const clip = this._makeClip(moduleEntry, trackId, startTick, offset, 0, { autoPlaceAtActive: false });
    buildInstancePlan([...this.state.clips, clip]);
    this._pushUndo();
    this.clipSeq++;
    let targetTrackId = newTrack ? this._appendTrack(moduleEntry.titleZh) : trackId;
    if (!targetTrackId) {
      // Find first track without overlap at startTick, else create a new track
      const dur = Math.max(48, clip.endTick - clip.startTick);
      const free = this.state.tracks.find((tr) => {
        const overlapping = this.state.clips.some(
          (c) => c.trackId === tr.id && !(startTick + dur <= c.startTick || startTick >= c.endTick)
        );
        return !overlapping;
      });
      targetTrackId = free ? free.id : this._appendTrack(moduleEntry.roleZh);
    }

    clip.trackId = targetTrackId;
    this.state.clips.push(clip);
    this.selectedClipId = clip.id;
    this._emit();
    return clip;
  }

  _makeClip(moduleEntry, trackId, startTick = 0, offset = [0, 0, 0], renderOrder = 0, { autoPlaceAtActive = true } = {}) {
    const durTicks = Math.max(48, moduleEntry.durationTicks || 600);
    const active = Array.isArray(moduleEntry.activeRangeTicks) && moduleEntry.activeRangeTicks.length === 2
      ? [
          Math.max(0, Math.min(durTicks - 12, Math.round(moduleEntry.activeRangeTicks[0]))),
          Math.min(durTicks, Math.max(12, Math.round(moduleEntry.activeRangeTicks[1]))),
        ]
      : [0, durTicks];
    const inTick = active[0];
    const outTick = Math.max(inTick + 12, active[1]);
    const activeSpan = Math.max(12, outTick - inTick);
    const placedStart = autoPlaceAtActive ? inTick : Math.max(0, Math.round(startTick));
    return normalizeClip({
      id: `clip_${this.clipSeq}`,
      moduleId: moduleEntry.id,
      runtimeSource: moduleEntry.runtimeSource,
      moduleHash: moduleEntry.contentHash || '',
      titleZh: moduleEntry.titleZh || moduleEntry.id,
      role: moduleEntry.role || 'other',
      roleZh: moduleEntry.roleZh || '其他',
      sourceEffectId: moduleEntry.sourceEffectId || '',
      thumbUrl: moduleEntry.thumbUrl || '',
      trackId,
      startTick: placedStart,
      endTick: placedStart + activeSpan,
      inTick,
      outTick,
      sourceDurationTicks: durTicks,
      speed: 1.0,
      loopMode: 'once',
      offset: [...offset],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      tint: '#ffffff',
      opacity: 1.0,
      emission: 1.0,
      renderOrder,
      enabled: true,
    });
  }

  addPivot({ titleZh = '旋转枢纽', startTick = 0, motion } = {}) {
    startTick = Math.max(0, Math.round(startTick));
    return this._addOnNewTrack(makePivot(`clip_${this.clipSeq}`, titleZh, startTick, this.state.durationTicks, motion));
  }

  addTrail({ titleZh = '世界空间拖尾', parentId = null, startTick = 0, trail } = {}) {
    const { clips } = this.state;
    const parent = parentId == null ? this.getSelectedClip() : clips.find((c) => c.id === parentId);
    if (parentId != null && !parent) throw new Error('找不到父节点');
    const target = parent?.runtimeSource?.live ? null : parent;
    const timings = resolveClipTimings(clips);
    const endTick = target ? timings.get(target.id).endTick
      : clips.length ? Math.max(...Array.from(timings.values(), (t) => t.endTick)) : this.state.durationTicks;
    startTick = Math.max(0, Math.round(startTick));
    return this._addOnNewTrack(makeTrail(`clip_${this.clipSeq}`, titleZh, target?.id ?? null, startTick, endTick, trail));
  }

  _addOnNewTrack(clip) {
    buildInstancePlan([...this.state.clips, clip]);
    this._pushUndo();
    this.clipSeq++;
    clip.trackId = this._appendTrack(clip.titleZh);
    this.state.clips.push(clip);
    this.selectedClipId = clip.id;
    this._emit();
    return clip;
  }

  setParent(clipId, parentId) {
    const clip = this.state.clips.find((c) => c.id === clipId);
    if (!clip) throw new Error('找不到片段');
    if (clip.parentId !== parentId) this.updateClip(clipId, { parentId });
  }

  updateClip(clipId, patch, pushUndo = true) {
    const clip = this.state.clips.find((c) => c.id === clipId);
    if (!clip) return;
    const next = normalizeClip({
      ...clip,
      ...patch,
      id: clip.id,
      kind: clip.kind,
      motion: { ...clip.motion, ...patch.motion },
      ...(clip.kind === 'trail' ? { trail: { ...clip.trail, ...patch.trail } } : {}),
      palette: patch.palette ? { ...clip.palette, ...patch.palette } : clip.palette,
      orbitBend: patch.orbitBend ? { ...clip.orbitBend, ...patch.orbitBend } : clip.orbitBend,
      phaseRef: patch.phaseRef !== undefined ? patch.phaseRef : clip.phaseRef,
    });
    const candidateClips = this.state.clips.map((c) => c === clip ? next : c);
    if (next.parentId !== clip.parentId || next.motion.cloneCount !== clip.motion.cloneCount) {
      buildInstancePlan(candidateClips);
    }
    if (patch.phaseRef !== undefined) {
      resolveClipTimings(candidateClips);
    }
    if (pushUndo) this._pushUndo();
    Object.assign(clip, next);
    if (clip.startTick < 0) clip.startTick = 0;
    if (clip.endTick <= clip.startTick + 12) clip.endTick = clip.startTick + 12;
    this._emit();
  }

  duplicateClip(clipId) {
    const src = this.state.clips.find((c) => c.id === clipId);
    if (!src) return null;
    const copy = structuredClone(src);
    copy.id = `clip_${this.clipSeq}`;
    buildInstancePlan([...this.state.clips, copy]);
    this._pushUndo();
    this.clipSeq++;
    const len = copy.endTick - copy.startTick;
    copy.startTick = src.startTick + 48; // +0.2s offset
    copy.endTick = copy.startTick + len;
    if (copy.phaseRef) {
      copy.phaseRef = { ...copy.phaseRef, offsetTicks: (copy.phaseRef.offsetTicks || 0) + 48 };
    }
    const newTrack = this._appendTrack(`${src.titleZh} 副本`);
    copy.trackId = newTrack;
    this.state.clips.push(copy);
    this.selectedClipId = copy.id;
    this._emit();
    return copy;
  }

  removeClip(clipId) {
    const idx = this.state.clips.findIndex((c) => c.id === clipId);
    if (idx === -1) return;
    this._pushUndo();
    this.state.clips.splice(idx, 1);
    for (const child of this.state.clips) {
      if (child.parentId === clipId) child.parentId = null;
      if (child.phaseRef?.clipId === clipId) child.phaseRef = null;
    }
    if (this.selectedClipId === clipId) {
      this.selectedClipId = this.state.clips[0]?.id || null;
    }
    this._emit();
  }

  clearAll() {
    this._pushUndo();
    this.state.clips = [];
    this.state.tracks = [
      { id: 'track_1', name: '轨道 1', muted: false },
      { id: 'track_2', name: '轨道 2', muted: false },
      { id: 'track_3', name: '轨道 3', muted: false },
    ];
    this.trackSeq = 4;
    this.selectedClipId = null;
    this.soloTrackId = null;
    this._emit();
  }

  loadPresetFromEffectModules(effectId, effectTitleZh, modulesForEffect, { fireballOrbit = false } = {}) {
    // Prepare the entire replacement before changing the current document or undo history.
    const preset = {
      ...emptyRecipe(),
      id: safeSkillId(effectId + (fireballOrbit ? '_orbit' : '_mix')),
      titleZh: effectTitleZh + (fireballOrbit ? '（三火球环绕）' : '（拆解重组）'),
      tracks: [], clips: [],
    };
    const append = (clip) => {
      clip.trackId = `track_${preset.tracks.length + 1}`;
      preset.tracks.push({ id: clip.trackId, name: clip.titleZh, muted: false });
      preset.clips.push(clip);
    };
    if (fireballOrbit) {
      const core = modulesForEffect.find((m) => m.role === 'core');
      const sparks = modulesForEffect.find((m) => m.role === 'spark');
      if (!core || !sparks) throw new Error('未能提取火球核心与粒子');
      append(makePivot('clip_1', '旋转枢纽', 0, core.durationTicks, ORBIT_PRESET));
      modulesForEffect = [core, sparks];
    }
    for (const entry of modulesForEffect) {
      const index = preset.clips.length;
      const clip = this._makeClip(entry, null, 0, [0, 0, 0], index * 2, { autoPlaceAtActive: !fireballOrbit });
      clip.id = `clip_${index + 1}`;
      if (fireballOrbit) {
        clip.parentId = preset.clips.at(-1).id;
        clip.lockOrigin = true;
        clip.loopMode = 'loop';
        clip.startTick = 0;
        clip.endTick = entry.durationTicks || 960;
        clip.inTick = 0;
        clip.outTick = entry.durationTicks || 960;
        if (entry.role === 'core') {
          clip.orbitBend = { enabled: true, strength: 1.0, axis: 'x' };
        }
        if (entry.role === 'spark') Object.assign(clip.motion, { cloneCount: 2, radius: 0.15 });
      }
      append(clip);
    }
    if (fireballOrbit) {
      const core = preset.clips.find((c) => c.role === 'core');
      append(makeTrail('clip_4', '🌊 火焰拖尾', core.id, 0, core.endTick, {
        materialPreset: 'toon_flame', lifetimeSec: 0.65, widthStart: 0.56, widthEnd: 0.04, alignMode: 'camera',
      }));
    }
    buildInstancePlan(preset.clips);
    if (fireballOrbit) {
      preset.durationTicks = computeCompositionDurationTicks(preset.clips);
      this.loadRecipe(preset, null, true);
      return;
    }
    this._pushUndo();
    this.savedId = null;
    this._savedContent = null;
    preset.revision = this.state.revision;
    this._replaceState(preset);
    this._emit();
  }
}
