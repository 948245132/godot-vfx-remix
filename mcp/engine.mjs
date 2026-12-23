/**
 * Godot VFX Remix — Pure-Node MCP Engine
 *
 * Bridges AI agents to:
 *  - 142 built-in Three.js/GLSL VFX effects (00GameDevs + Vision PCG)
 *  - 119 prebuilt atom modules + on-the-fly decomposition of any of the 142 effects
 *  - 7-Slot Atom Workshop & deterministic seeded mutation
 *  - Shared `saved_compositions/` library (synced directly with the Web Workbench "我的技能")
 *  - Godot 4 shader/scene compilation, headless verification, studio preview rendering, and export
 */
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gunzipSync, zipSync, strToU8 } from 'fflate';

import { allEffects, allCategories, loadEffectModule } from '../src/catalog.js';
import { extractAndCompileEffect } from '../src/compiler/sceneExtractor.js';
import { emitGodotProjectFiles } from '../src/compiler/godotEmitter.js';
import { compileCompositionToGodot } from '../src/compiler/compositionCompiler.js';
import { compositionItem, optionsKey, safeSkillId, slugifySkillId } from '../src/composer/compositionRecipe.js';
import { buildInstancePlan, normalizeClip, TRAIL_PRESETS } from '../src/composer/motionEvaluator.js';
import { PALETTE_PRESETS } from '../src/composer/palettePresets.js';
import { TICK_RATE, computeCompositionDurationTicks, secToTicks, ticksToSec } from '../src/composer/timelineEvaluator.js';
import {
  ATOM_SLOTS,
  classifyClipToAtomSlot,
  mutateComposition,
  summarizeAtomSlots,
} from '../src/composer/atomWorkshop.js';
import { classifyModule, stripNodeIndexSuffix } from '../src/modules/moduleClassifier.js';

// Minimal Canvas2D shim so Vision PCG CanvasTexture effects work in headless Node.js.
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') return {};
      const c = { width: 256, height: 256, data: null };
      const noopGrad = () => ({ addColorStop() {} });
      c.getContext = () => ({
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: (img) => { c.data = img.data; },
        getImageData: (x, y, w, h) => ({ data: c.data || new Uint8ClampedArray(w * h * 4) }),
        createRadialGradient: noopGrad,
        createLinearGradient: noopGrad,
        fillRect() {}, clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {},
        quadraticCurveTo() {}, bezierCurveTo() {}, fill() {}, stroke() {}, drawImage() {},
      });
      return c;
    },
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const MODULES_DIR = path.join(ROOT_DIR, 'public', 'modules');
export const VERIFY_PROJECT_DIR = path.join(ROOT_DIR, 'godot_verify');
export const SAVED_DIR = process.env.VFX_SAVED_DIR
  ? path.resolve(process.env.VFX_SAVED_DIR)
  : path.join(ROOT_DIR, 'saved_compositions');
export const DEFAULT_EXPORT_DIR = process.env.VFX_EXPORT_DIR
  ? path.resolve(process.env.VFX_EXPORT_DIR)
  : path.join(ROOT_DIR, 'exports');
export const DEFAULT_RES_PREFIX = (process.env.VFX_RES_PREFIX || 'res://vfx').replace(/\/+$/, '');
export const WORKBENCH_URL = process.env.VFX_WORKBENCH_URL || 'http://localhost:5178';
export const GODOT_BIN =
  process.env.GODOT_BIN ||
  (process.platform === 'darwin' ? '/Applications/Godot.app/Contents/MacOS/Godot' : 'godot');
export const LIVE_GODOT_PORT = Number(process.env.LIVE_GODOT_PORT) || 5179;
export const PREVIEW_OUT_DIR = path.join(ROOT_DIR, 'mcp', '.previews');

const EMITTER_RENDER_KINDS = ['spark', 'glow', 'shard', 'smoke'];
const EMITTER_SHAPES = ['point', 'ring', 'sphere', 'cone'];

let cachedGodotAvailable = null;
export function isGodotAvailable() {
  if ((path.isAbsolute(GODOT_BIN) || GODOT_BIN.includes(path.sep)) && !fs.existsSync(GODOT_BIN)) {
    return false;
  }
  if (path.isAbsolute(GODOT_BIN) || GODOT_BIN.includes(path.sep)) return true;
  if (cachedGodotAvailable !== null) return cachedGodotAvailable;
  try {
    const res = spawnSync(GODOT_BIN, ['--version'], { stdio: 'ignore', timeout: 2500 });
    cachedGodotAvailable = !res.error && res.status === 0;
  } catch {
    cachedGodotAvailable = false;
  }
  return cachedGodotAvailable;
}

// ---------- Prebuilt Atom Module Index ----------
let _moduleIndexCache = null;
function loadModuleIndex() {
  if (_moduleIndexCache) return _moduleIndexCache;
  const indexPath = path.join(MODULES_DIR, 'modules_index.json');
  const raw = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : { modules: [] };
  const list = (raw.modules || []).map((m) => ({
    ...m,
    slot: classifyClipToAtomSlot({ kind: 'module', role: m.role }),
  }));
  const byId = new Map(list.map((m) => [m.id, m]));
  _moduleIndexCache = { list, byId };
  return _moduleIndexCache;
}

function loadPrebuiltAssetFromDisk(moduleId) {
  const { byId } = loadModuleIndex();
  const entry = byId.get(moduleId);
  if (!entry) return null;
  const rel = String(entry.baseUrl || '').replace(/^\/modules\//, '');
  const dir = path.join(MODULES_DIR, rel);
  const ir = JSON.parse(fs.readFileSync(path.join(dir, 'module.json'), 'utf8'));
  const bundleBytes = gunzipSync(new Uint8Array(fs.readFileSync(path.join(dir, 'data.bin.gz'))));
  const textureBytes = {};
  for (const t of ir.textures || []) {
    const tp = path.join(dir, 'textures', t.fileName);
    if (fs.existsSync(tp)) textureBytes[t.fileName] = new Uint8Array(fs.readFileSync(tp));
  }
  return { entry, ir, bundleBytes, textureBytes };
}

// ---------- Pure-Node Runtime Decomposition Cache ----------
const runtimeAssetCache = new Map();
const runtimeDecomposeGroupCache = new Map();

async function canonicalRuntimeSource(options, duration = 2.5, live = false) {
  const cleanDur = Math.max(1.5, Math.min(4.0, Number(duration) || 2.5));
  const source = { options: structuredClone(options || {}), duration: cleanDur, live: Boolean(live) };
  const bytes = new TextEncoder().encode(optionsKey(source));
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)).subarray(0, 16);
  source.variant = '_' + Array.from(digest, (v) => v.toString(16).padStart(2, '0')).join('');
  return source;
}

export async function decomposeEffectToAtoms({ effectId, options = null, duration = 2.5 }) {
  const meta = allEffects.find((e) => e.id === effectId);
  if (!meta) throw new Error(`Unknown effectId: "${effectId}". Call search_vfx_library to find valid IDs.`);

  const mod = await loadEffectModule(effectId);
  const mergedOptions = { ...(mod.defaultOptions || {}), ...(options || {}) };
  const runtimeSource = await canonicalRuntimeSource(mergedOptions, duration, false);
  const cacheKey = `${effectId}${runtimeSource.variant}`;

  if (runtimeDecomposeGroupCache.has(cacheKey)) {
    return runtimeDecomposeGroupCache.get(cacheKey);
  }

  const sampleFps = 30;
  const compiled = await extractAndCompileEffect({
    effectId,
    meta,
    createFn: mod.default,
    options: structuredClone(mergedOptions),
    sampleFps,
    duration: runtimeSource.duration,
    triggerHitAt: -1,
  });

  const textureBytes = {};
  for (const tex of compiled.textures) {
    textureBytes[tex.fileName] = tex.pngBytes;
  }

  const atoms = [];
  compiled.nodes.forEach((node, idx) => {
    if (node.kind === 'point_light' || node.everVisible === false) return;
    const cls = classifyModule(node.name, [node], meta);
    const id = `${effectId}.rt_${String(idx).padStart(2, '0')}_${stripNodeIndexSuffix(node.name)}${runtimeSource.variant}`;
    const used = new Set(Object.values(node.texBindings || {}));
    const shader = compiled.shaders[node.shaderIndex];
    const durationTicks = secToTicks(runtimeSource.duration);
    const entry = {
      id,
      contentHash: `rt_${idx}${runtimeSource.variant}`,
      sourceEffectId: effectId,
      sourceTitleZh: meta.name?.zh || effectId,
      runtimeSource,
      titleZh: cls.titleZh,
      role: cls.role,
      roleZh: cls.roleZh,
      slot: classifyClipToAtomSlot({ kind: 'module', role: cls.role }),
      elements: meta.elements || [],
      duration: runtimeSource.duration,
      durationTicks,
      sampleFps,
      activeRangeTicks: node.activeRangeTicks || [0, durationTicks],
      nodeCount: 1,
      vertexCount: node.meshData?.vertexCount || 0,
      instanceCount: node.instancing?.maxInstances || 0,
      baseUrl: `runtime://${id}`,
      thumbUrl: '',
    };
    const ir = {
      ...entry,
      schema: 'vfx-module-v1',
      totalFrames: compiled.totalFrames,
      nodes: [shader ? { ...node, shaderIndex: 0 } : node],
      shaders: shader ? [shader] : [],
      textures: compiled.textures
        .filter((t) => used.has(t.fileName))
        .map(({ pngBytes, base64, ...info }) => info),
    };
    runtimeAssetCache.set(id, { entry, ir, bundleBytes: compiled.bundleBytes, textureBytes });
    atoms.push(entry);
  });

  const result = {
    effectId,
    titleZh: meta.name?.zh || effectId,
    titleEn: meta.name?.en || effectId,
    duration: runtimeSource.duration,
    durationTicks: secToTicks(runtimeSource.duration),
    runtimeSource,
    atomCount: atoms.length,
    atoms,
  };
  runtimeDecomposeGroupCache.set(cacheKey, result);
  return result;
}

// ---------- Saved Compositions (Shared with Web UI "我的技能") ----------
function skillFilePath(id) {
  return path.join(SAVED_DIR, `${id}.json`);
}

function readSkillFile(filePath) {
  const { updatedAt, ...recipe } = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return compositionItem(recipe, updatedAt || fs.statSync(filePath).mtimeMs);
}

function writeSkillFile(filePath, item) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ ...item.recipe, updatedAt: item.updatedAt }, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

export function listSavedSkills() {
  fs.mkdirSync(SAVED_DIR, { recursive: true });
  const items = [];
  for (const dirent of fs.readdirSync(SAVED_DIR, { withFileTypes: true })) {
    if (!dirent.isFile() || dirent.name.startsWith('._') || !dirent.name.endsWith('.json')) continue;
    try {
      const item = readSkillFile(path.join(SAVED_DIR, dirent.name));
      items.push({
        id: item.id,
        titleZh: item.titleZh,
        kind: item.kind,
        sourceEffectId: item.sourceEffectId || null,
        clipCount: item.kind === 'composition' ? item.recipe.clips.length : 0,
        durationTicks: item.kind === 'composition' ? item.durationTicks : null,
        durationSec: item.kind === 'composition' ? Number(ticksToSec(item.durationTicks).toFixed(2)) : null,
        slots: item.kind === 'composition' ? summarizeAtomSlots(item.recipe.clips) : null,
        updatedAt: item.updatedAt,
      });
    } catch {
      // Skip malformed files safely
    }
  }
  items.sort((a, b) => b.updatedAt - a.updatedAt);
  return items;
}

export function getSkillRecipe(skillId) {
  const id = safeSkillId(skillId);
  if (!id) throw new Error('skillId is required');
  const filePath = skillFilePath(id);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Saved skill "${id}" not found in ${SAVED_DIR}. Call list_saved_skills to see available skills.`);
  }
  const item = readSkillFile(filePath);
  const summary = {
    id: item.id,
    titleZh: item.titleZh,
    kind: item.kind,
    updatedAt: item.updatedAt,
    workbenchUrl: WORKBENCH_URL,
  };
  if (item.kind === 'composition') {
    const plan = buildInstancePlan(item.recipe.clips.map(normalizeClip));
    summary.durationTicks = item.durationTicks;
    summary.durationSec = Number(ticksToSec(item.durationTicks).toFixed(2));
    summary.clipCount = item.recipe.clips.length;
    summary.instanceCount = plan.length;
    summary.slots = summarizeAtomSlots(item.recipe.clips);
  }
  return { ...summary, recipe: item.recipe };
}

export async function saveSkillRecipe({ recipe, overwrite = true }) {
  if (!recipe || typeof recipe !== 'object') {
    throw new Error('recipe object is required');
  }
  const id = safeSkillId(recipe.id) || slugifySkillId(recipe.titleZh || 'ai_vfx');
  if (!id) throw new Error('Could not derive a valid skill id; provide recipe.id or recipe.titleZh');

  const schema = recipe.schema || (recipe.sourceEffectId && !Array.isArray(recipe.clips)
    ? 'vfx-source-variant-v1'
    : 'vfx-composition-v1');

  let finalRecipe;
  let instanceCount = 0;
  let slots = null;

  if (schema === 'vfx-source-variant-v1') {
    finalRecipe = {
      schema: 'vfx-source-variant-v1',
      id,
      titleZh: String(recipe.titleZh || id).trim(),
      sourceEffectId: recipe.sourceEffectId,
      options: recipe.options || {},
    };
  } else {
    const { byId: prebuiltById } = loadModuleIndex();
    const rawClips = Array.isArray(recipe.clips) ? recipe.clips : [];
    if (!rawClips.length) {
      throw new Error('vfx-composition-v1 requires at least 1 clip in recipe.clips');
    }

    const trackMap = new Map();
    for (const t of Array.isArray(recipe.tracks) ? recipe.tracks : []) {
      if (t?.id) trackMap.set(String(t.id), { id: String(t.id), name: String(t.name || t.id), muted: Boolean(t.muted) });
    }

    const normalizedClips = [];
    for (let i = 0; i < rawClips.length; i++) {
      const c = { ...rawClips[i] };
      if (!c.id) c.id = `clip_${i + 1}`;
      const kind = ['pivot', 'trail', 'emitter'].includes(c.kind) ? c.kind : 'module';
      c.kind = kind;

      if (kind === 'module') {
        if (!c.moduleId || typeof c.moduleId !== 'string') {
          throw new Error(`Clip "${c.id}" (kind="module") must specify a valid moduleId`);
        }
        const prebuilt = prebuiltById.get(c.moduleId);
        if (prebuilt) {
          c.titleZh = c.titleZh || prebuilt.titleZh;
          c.role = c.role || prebuilt.role;
          c.roleZh = c.roleZh || prebuilt.roleZh;
          c.sourceEffectId = c.sourceEffectId || prebuilt.sourceEffectId;
          c.thumbUrl = c.thumbUrl ?? prebuilt.thumbUrl;
          c.moduleHash = c.moduleHash || prebuilt.contentHash;
          c.inTick = Number.isFinite(c.inTick) ? c.inTick : 0;
          c.outTick = Number.isFinite(c.outTick) ? c.outTick : prebuilt.durationTicks;
        } else {
          // Allow runtime-decomposed modules if sourceEffectId is provided (or inferred from prefix before .rt_)
          const inferredSource = c.sourceEffectId || (c.moduleId.includes('.rt_') ? c.moduleId.split('.rt_')[0] : null);
          if (!inferredSource || !allEffects.some((e) => e.id === inferredSource)) {
            throw new Error(
              `Clip "${c.id}" references unknown moduleId "${c.moduleId}". Use search_atom_modules or decompose_effect_to_atoms first.`
            );
          }
          c.sourceEffectId = inferredSource;
          const cached = runtimeAssetCache.get(c.moduleId);
          if (cached) {
            c.runtimeSource = c.runtimeSource || cached.entry.runtimeSource;
            c.titleZh = c.titleZh || cached.entry.titleZh;
            c.role = c.role || cached.entry.role;
            c.roleZh = c.roleZh || cached.entry.roleZh;
            c.moduleHash = c.moduleHash || cached.entry.contentHash;
            c.inTick = Number.isFinite(c.inTick) ? c.inTick : 0;
            c.outTick = Number.isFinite(c.outTick) ? c.outTick : cached.entry.durationTicks;
          } else if (!c.runtimeSource) {
            c.runtimeSource = await canonicalRuntimeSource({}, 2.5, false);
          }
        }
      } else if (kind === 'pivot') {
        c.role = c.role || 'pivot';
        c.roleZh = c.roleZh || '枢纽';
        c.titleZh = c.titleZh || '旋转枢纽';
      } else if (kind === 'trail') {
        c.role = c.role || 'trail';
        c.roleZh = c.roleZh || '拖尾';
        c.titleZh = c.titleZh || '世界空间拖尾';
      } else if (kind === 'emitter') {
        c.role = c.role || 'spark';
        c.roleZh = c.roleZh || '发射器';
        c.titleZh = c.titleZh || '粒子发射器';
      }

      if (!c.trackId) c.trackId = `track_${i + 1}`;
      if (!trackMap.has(c.trackId)) {
        trackMap.set(c.trackId, { id: c.trackId, name: c.titleZh || c.trackId, muted: false });
      }
      c.startTick = Number.isFinite(c.startTick) ? Math.max(0, Math.round(c.startTick)) : 0;
      c.endTick = Number.isFinite(c.endTick) ? Math.max(c.startTick + 12, Math.round(c.endTick)) : Math.max(c.startTick + 48, 720);
      c.speed = Number.isFinite(c.speed) ? c.speed : 1.0;
      c.loopMode = ['loop', 'once', 'clamp'].includes(c.loopMode) ? c.loopMode : 'loop';
      c.tint = typeof c.tint === 'string' && /^#[0-9a-f]{6}$/i.test(c.tint) ? c.tint : '#ffffff';
      c.opacity = Number.isFinite(c.opacity) ? Math.max(0, Math.min(2, c.opacity)) : 1.0;
      c.emission = Number.isFinite(c.emission) ? Math.max(0, Math.min(8, c.emission)) : 1.0;
      c.renderOrder = Number.isFinite(c.renderOrder) ? Math.round(c.renderOrder) : i * 2;
      c.enabled = c.enabled !== false;

      normalizedClips.push(normalizeClip(c));
    }

    // Strict DAG / parentId / 256-anchor budget validation
    const plan = buildInstancePlan(normalizedClips);
    instanceCount = plan.length;
    slots = summarizeAtomSlots(normalizedClips);

    const computedDuration = computeCompositionDurationTicks(normalizedClips);
    finalRecipe = {
      schema: 'vfx-composition-v1',
      id,
      titleZh: String(recipe.titleZh || id).trim(),
      tickRate: TICK_RATE,
      durationTicks: Number.isFinite(recipe.durationTicks)
        ? Math.max(24, Math.round(recipe.durationTicks))
        : computedDuration,
      loopMode: ['loop', 'once'].includes(recipe.loopMode) ? recipe.loopMode : 'loop',
      revision: Number.isFinite(recipe.revision) ? Math.max(1, Math.round(recipe.revision)) : 1,
      tracks: [...trackMap.values()],
      clips: normalizedClips,
    };
  }

  const dest = skillFilePath(id);
  const item = compositionItem(finalRecipe);
  if (fs.existsSync(dest)) {
    if (!overwrite) throw new Error(`Skill "${id}" already exists (overwrite=false).`);
    const existing = readSkillFile(dest);
    if (existing.kind !== item.kind) {
      throw new Error(`Skill "${id}" already exists with kind="${existing.kind}" (cannot overwrite with "${item.kind}").`);
    }
    if (item.kind === 'composition') {
      item.recipe.revision = Math.max(item.recipe.revision || 1, (existing.recipe.revision || 1) + 1);
    }
  }
  writeSkillFile(dest, item);

  return {
    ok: true,
    id: item.id,
    titleZh: item.titleZh,
    kind: item.kind,
    filePath: dest,
    workbenchUrl: WORKBENCH_URL,
    clipCount: item.kind === 'composition' ? item.recipe.clips.length : 0,
    instanceCount,
    durationTicks: item.kind === 'composition' ? item.durationTicks : null,
    durationSec: item.kind === 'composition' ? Number(ticksToSec(item.durationTicks).toFixed(2)) : null,
    slots,
    hint: `Saved to "${item.titleZh}" (${item.id}). Open ${WORKBENCH_URL} → click "我的技能" tab to preview and fine-tune visually.`,
  };
}

export async function mutateSkillRecipe({
  skillId,
  seed = 101,
  intensity = 0.7,
  lockedSlots = [],
  saveAsId = null,
  saveAsTitleZh = null,
  overwrite = true,
}) {
  const loaded = getSkillRecipe(skillId);
  if (loaded.kind !== 'composition') {
    throw new Error(`Skill "${skillId}" is a source_variant; mutate_skill_recipe operates on vfx-composition-v1 skills.`);
  }
  const lockSet = new Set(Array.isArray(lockedSlots) ? lockedSlots : []);
  const res = mutateComposition(loaded.recipe.clips, {
    seed,
    lockedSlots: lockSet,
    intensity,
  });

  const targetId = saveAsId ? safeSkillId(saveAsId) : `${loaded.id}_s${res.seed}`;
  const targetTitle = saveAsTitleZh || `${loaded.titleZh} · ${res.themeZh} #${res.seed}`;
  const saved = await saveSkillRecipe({
    overwrite,
    recipe: {
      ...loaded.recipe,
      id: targetId,
      titleZh: targetTitle,
      clips: res.clips,
    },
  });

  return {
    ...saved,
    sourceSkillId: loaded.id,
    seed: res.seed,
    nextSeed: res.nextSeed,
    themeZh: res.themeZh,
    summaryZh: res.summaryZh,
    changedCount: res.changedCount,
    lockedSlots: [...lockSet],
  };
}

// ---------- Asset Resolution & Compilation ----------
async function loadAssetsForComposition(recipe) {
  const assetsMap = new Map();
  for (const clip of recipe.clips || []) {
    if (clip.kind && clip.kind !== 'module') continue;
    if (!clip.moduleId || assetsMap.has(clip.moduleId)) continue;

    // 1. Prebuilt disk module
    const prebuilt = loadPrebuiltAssetFromDisk(clip.moduleId);
    if (prebuilt) {
      assetsMap.set(clip.moduleId, prebuilt);
      continue;
    }

    // 2. Runtime cache
    if (runtimeAssetCache.has(clip.moduleId)) {
      assetsMap.set(clip.moduleId, runtimeAssetCache.get(clip.moduleId));
      continue;
    }

    // 3. Rebuild runtime module from sourceEffectId + runtimeSource (matches browser skillLoader!)
    const sourceId = clip.sourceEffectId || (clip.moduleId.includes('.rt_') ? clip.moduleId.split('.rt_')[0] : null);
    if (!sourceId) {
      throw new Error(`Cannot load asset for clip "${clip.id}" (moduleId="${clip.moduleId}"): missing sourceEffectId.`);
    }
    const decomposed = await decomposeEffectToAtoms({
      effectId: sourceId,
      options: clip.runtimeSource?.options || null,
      duration: clip.runtimeSource?.duration || 2.5,
    });

    if (runtimeAssetCache.has(clip.moduleId)) {
      assetsMap.set(clip.moduleId, runtimeAssetCache.get(clip.moduleId));
      continue;
    }

    // Fallback: match by node prefix (e.g. `fireball.rt_01_projectile_core`) if variant hash differed
    const stripVariant = (id) => id.replace(/_[0-9a-f]{32}$/i, '');
    const wantedPrefix = stripVariant(clip.moduleId);
    const matched = decomposed.atoms.find((a) => stripVariant(a.id) === wantedPrefix);
    if (matched && runtimeAssetCache.has(matched.id)) {
      assetsMap.set(clip.moduleId, runtimeAssetCache.get(matched.id));
      continue;
    }
    throw new Error(
      `Failed to resolve runtime module "${clip.moduleId}" from effect "${sourceId}". Available atoms: ${decomposed.atoms.map((a) => a.id).join(', ')}`
    );
  }
  return assetsMap;
}

export async function compileTargetToGodot({
  skillId = null,
  effectId = null,
  options = null,
  fps = 30,
  duration = 2.5,
  hitAt = -1,
}) {
  if (skillId) {
    const loaded = getSkillRecipe(skillId);
    if (loaded.kind === 'source_variant') {
      return compileTargetToGodot({
        effectId: loaded.recipe.sourceEffectId,
        options: { ...(loaded.recipe.options || {}), ...(options || {}) },
        fps,
        duration,
        hitAt,
      });
    }
    const assetsMap = await loadAssetsForComposition(loaded.recipe);
    const { compiled, emitted } = await compileCompositionToGodot(loaded.recipe, assetsMap);
    return {
      kind: 'composition',
      id: loaded.id,
      titleZh: loaded.titleZh,
      durationSec: ticksToSec(loaded.durationTicks || 720),
      durationTicks: loaded.durationTicks || 720,
      compiled,
      emitted,
    };
  }

  if (effectId) {
    const meta = allEffects.find((e) => e.id === effectId);
    if (!meta) throw new Error(`Unknown effectId: "${effectId}"`);
    const mod = await loadEffectModule(effectId);
    const mergedOptions = { ...(mod.defaultOptions || {}), ...(options || {}) };
    const compiled = await extractAndCompileEffect({
      effectId,
      meta,
      createFn: mod.default,
      options: mergedOptions,
      sampleFps: Math.max(10, Math.min(60, Number(fps) || 30)),
      duration: Math.max(0.5, Math.min(12, Number(duration) || 2.5)),
      triggerHitAt: Number.isFinite(Number(hitAt)) ? Number(hitAt) : -1,
    });
    const emitted = emitGodotProjectFiles(compiled);
    return {
      kind: 'effect',
      id: effectId,
      titleZh: meta.name?.zh || effectId,
      durationSec: compiled.duration,
      durationTicks: secToTicks(compiled.duration),
      compiled,
      emitted,
    };
  }

  throw new Error('Provide either skillId or effectId');
}

function writeFilesToDir(targetDir, files) {
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });
  for (const file of files) {
    const rel = String(file.path || '').replace(/^\/+/, '');
    if (!rel || rel.includes('..')) throw new Error(`Invalid relative path: ${rel}`);
    const full = path.join(targetDir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    if (file.encoding === 'base64') {
      fs.writeFileSync(full, Buffer.from(file.content, 'base64'));
    } else {
      fs.writeFileSync(full, file.content, 'utf8');
    }
  }
}

// ---------- Godot 4 Headless Verification + Live Studio Preview Daemon ----------
let _spawnedGodotProc = null;
export function shutdownGodotPreviewDaemon() {
  if (_spawnedGodotProc && _spawnedGodotProc.exitCode === null) {
    try { _spawnedGodotProc.kill('SIGTERM'); } catch {}
    _spawnedGodotProc = null;
  }
}

function connectTcp(port, timeoutMs = 400) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host: '127.0.0.1', port });
    sock.setNoDelay(true);
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error('connect timeout'));
    }, timeoutMs);
    sock.once('connect', () => {
      clearTimeout(timer);
      resolve(sock);
    });
    sock.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function ensureLiveGodotSocket() {
  try {
    return await connectTcp(LIVE_GODOT_PORT, 350);
  } catch {
    // Spawn off-screen live_godot_display.tscn on demand
  }
  if (!_spawnedGodotProc || _spawnedGodotProc.exitCode !== null) {
    _spawnedGodotProc = spawn(
      GODOT_BIN,
      [
        '--path', VERIFY_PROJECT_DIR,
        '--resolution', '1x1',
        '--position', '8,44',
        'res://live_godot_display.tscn',
      ],
      { stdio: ['ignore', 'ignore', 'ignore'] }
    );
    _spawnedGodotProc.on('exit', () => { _spawnedGodotProc = null; });
  }
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      return await connectTcp(LIVE_GODOT_PORT, 400);
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  throw new Error(`Timed out waiting for Godot 4 live preview server on port ${LIVE_GODOT_PORT}`);
}

function requestLiveFrame(sock, payload, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let expectedTotal = -1;
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for Godot frame response'));
    }, timeoutMs);

    const onData = (chunk) => {
      chunks.push(chunk);
      totalBytes += chunk.length;
      if (expectedTotal < 0 && totalBytes >= 4) {
        const merged = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, totalBytes);
        chunks.length = 0;
        chunks.push(merged);
        expectedTotal = merged.readUInt32LE(0);
      }
      if (expectedTotal >= 0 && totalBytes >= 4 + expectedTotal) {
        const full = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, totalBytes);
        const body = full.subarray(4, 4 + expectedTotal);
        const metaLen = body.readUInt32LE(0);
        const meta = JSON.parse(body.subarray(4, 4 + metaLen).toString('utf8'));
        const imgBytes = body.subarray(4 + metaLen);
        cleanup();
        resolve({ meta, imgBytes });
      }
    };
    const onErr = (err) => { cleanup(); reject(err); };
    const onClose = () => { cleanup(); reject(new Error('Godot preview socket closed early')); };
    const cleanup = () => {
      clearTimeout(timer);
      sock.off('data', onData);
      sock.off('error', onErr);
      sock.off('close', onClose);
    };

    sock.on('data', onData);
    sock.once('error', onErr);
    sock.once('close', onClose);
    sock.write(JSON.stringify(payload) + '\n');
  });
}

export async function verifyAndPreviewSkill({
  skillId = null,
  effectId = null,
  options = null,
  fps = 30,
  duration = 2.5,
  hitAt = -1,
  renderPreview = true,
  captureFractions = [0.2, 0.55, 0.85],
  width = 768,
  height = 480,
  camPos = [3.4, 2.4, 5.4],
  camTarget = [0.0, 0.7, 0.0],
  fov = 45,
  bloom = true,
  grid = true,
}) {
  const built = await compileTargetToGodot({ skillId, effectId, options, fps, duration, hitAt });
  const safeId = built.emitted.safeId;
  const materialized = built.emitted.materializeForBase(`res://compiled/${safeId}`);

  const summary = {
    ok: true,
    id: built.id,
    safeId,
    titleZh: built.titleZh,
    kind: built.kind,
    durationSec: Number(built.durationSec.toFixed(2)),
    shaderCount: built.compiled.shaders?.length || 0,
    textureCount: built.compiled.textures?.length || 0,
    fileCount: materialized.length,
    diagnostics: (built.compiled.diagnostics || []).slice(0, 20),
    godotAvailable: isGodotAvailable(),
    verify: null,
    previews: [],
  };

  if (!summary.godotAvailable) {
    summary.note =
      `Godot 4 binary not found (${GODOT_BIN}). Pure-JS shader/scene compilation succeeded (${summary.fileCount} files, ${summary.shaderCount} shaders). Install Godot 4 or set GODOT_BIN to enable real Godot verification & preview rendering.`;
    return { summary, images: [] };
  }

  // Stage into godot_verify/compiled/<safeId>
  const stageDir = path.join(VERIFY_PROJECT_DIR, 'compiled', safeId);
  writeFilesToDir(stageDir, materialized);

  // 1. Headless Godot 4 shader & scene verification
  const r = spawnSync(
    GODOT_BIN,
    ['--headless', '--path', VERIFY_PROJECT_DIR, '--script', 'res://verify_runner.gd', '--', safeId],
    { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30000 }
  );
  const combined = `${r.stdout || ''}\n${r.stderr || ''}`;
  const errLines = combined
    .split('\n')
    .filter((l) => /SHADER ERROR:|SCRIPT ERROR:|ERROR:|Parse Error:|SCENE_LOAD_FAIL|SHADER_LOAD_FAIL|VERIFY_FAIL/.test(l));
  const okLine = combined.split('\n').find((l) => l.includes('VERIFY_OK')) || '';

  summary.verify = {
    passed: r.status === 0 && Boolean(okLine) && errLines.length === 0,
    exitCode: r.status,
    okLine: okLine.trim(),
    errors: errLines.slice(0, 10),
  };
  if (!summary.verify.passed) {
    summary.ok = false;
  }

  // 2. Render studio preview screenshots via live_godot_display.gd
  const images = [];
  if (renderPreview && summary.verify.passed) {
    const fracs = (Array.isArray(captureFractions) && captureFractions.length ? captureFractions : [0.25, 0.6])
      .slice(0, 4)
      .map((v) => Math.max(0, Math.min(1, Number(v) || 0)));
    const w = Math.max(256, Math.min(1600, Math.round(Number(width) || 768)));
    const h = Math.max(256, Math.min(1200, Math.round(Number(height) || 480)));
    fs.mkdirSync(PREVIEW_OUT_DIR, { recursive: true });

    let sock = null;
    try {
      sock = await ensureLiveGodotSocket();
      for (let i = 0; i < fracs.length; i++) {
        const frac = fracs[i];
        const tSec = Number((frac * built.durationSec).toFixed(3));
        const tick = Math.round(frac * built.durationTicks);
        const { meta, imgBytes } = await requestLiveFrame(sock, {
          effectId: safeId,
          width: w,
          height: h,
          codec: 'jpeg',
          time: tSec,
          tick,
          frameId: i + 1,
          revision: 1,
          camPos,
          camTarget,
          fov,
          bloom,
          grid,
          reload: i === 0,
        });
        const outPath = path.join(PREVIEW_OUT_DIR, `${safeId}_f${i + 1}_${Math.round(frac * 100)}pct.jpg`);
        fs.writeFileSync(outPath, imgBytes);
        summary.previews.push({
          fraction: frac,
          timeSec: tSec,
          tick,
          width: meta.width,
          height: meta.height,
          driver: meta.driver,
          filePath: outPath,
          bytes: imgBytes.length,
        });
        images.push({
          mimeType: meta.mime || 'image/jpeg',
          base64: imgBytes.toString('base64'),
          caption: `Preview ${i + 1}/${fracs.length} @ t=${tSec}s (${Math.round(frac * 100)}%)`,
        });
      }
    } catch (err) {
      summary.previewError = err.message;
    } finally {
      if (sock) sock.destroy();
    }
  }

  return { summary, images };
}

export async function exportGodotVfx({
  skillId = null,
  effectId = null,
  options = null,
  fps = 30,
  duration = 2.5,
  hitAt = -1,
  targetDir = null,
  resBase = null,
  createZip = false,
}) {
  const built = await compileTargetToGodot({ skillId, effectId, options, fps, duration, hitAt });
  const safeId = built.emitted.safeId;
  const resolvedResBase = (resBase || `${DEFAULT_RES_PREFIX}/${safeId}`).replace(/\/+$/, '');
  const resolvedTargetDir = targetDir
    ? path.resolve(targetDir)
    : path.join(DEFAULT_EXPORT_DIR, safeId);

  const materialized = built.emitted.materializeForBase(resolvedResBase);
  writeFilesToDir(resolvedTargetDir, materialized);

  let zipPath = null;
  if (createZip) {
    const entries = {};
    for (const file of materialized) {
      const zipEntryPath = `${safeId}/${file.path}`;
      entries[zipEntryPath] =
        file.encoding === 'base64'
          ? new Uint8Array(Buffer.from(file.content, 'base64'))
          : strToU8(file.content);
    }
    const zipped = zipSync(entries, { level: 6 });
    zipPath = path.join(path.dirname(resolvedTargetDir), `${safeId}_godot4.zip`);
    fs.writeFileSync(zipPath, zipped);
  }

  return {
    ok: true,
    id: built.id,
    safeId,
    titleZh: built.titleZh,
    resBase: resolvedResBase,
    sceneResPath: `${resolvedResBase}/${safeId}.tscn`,
    exportDir: resolvedTargetDir,
    zipPath,
    fileCount: materialized.length,
    files: materialized.map((f) => f.path),
  };
}

// ---------- Search & Metadata Helpers ----------
export async function searchVfxLibrary({
  query = '',
  category = 'all',
  source = 'all',
  element = '',
  includeOptions = false,
  limit = 25,
  offset = 0,
} = {}) {
  const q = String(query || '').trim().toLowerCase();
  const cat = String(category || 'all').trim().toLowerCase();
  const src = String(source || 'all').trim().toLowerCase();
  const el = String(element || '').trim().toLowerCase();

  let matched = allEffects.filter((e) => {
    if (src !== 'all' && e.source !== src) return false;
    if (cat !== 'all') {
      if (cat === 'vision-pcg') {
        if (e.source !== 'vision-pcg') return false;
      } else if (e.folder !== cat) {
        return false;
      }
    }
    if (el && !(e.elements || []).some((x) => x.toLowerCase() === el)) return false;
    if (q) {
      const hay = [e.id, e.name?.zh, e.name?.en, e.folder, ...(e.elements || [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const total = matched.length;
  const start = Math.max(0, Math.round(Number(offset) || 0));
  const lim = Math.max(1, Math.min(100, Math.round(Number(limit) || 25)));
  const page = matched.slice(start, start + lim);

  const items = [];
  for (const e of page) {
    const row = {
      id: e.id,
      titleZh: e.name?.zh || e.id,
      titleEn: e.name?.en || e.id,
      source: e.source,
      folder: e.folder,
      elements: e.elements || [],
      complexity: e.complexity || null,
    };
    if (includeOptions) {
      try {
        const mod = await loadEffectModule(e.id);
        row.defaultOptions = mod.defaultOptions || {};
      } catch {
        row.defaultOptions = {};
      }
    }
    items.push(row);
  }

  return { total, offset: start, count: items.length, categories: allCategories, items };
}

export function searchAtomModules({
  query = '',
  slot = 'all',
  role = '',
  element = '',
  sourceEffectId = '',
  limit = 30,
  offset = 0,
} = {}) {
  const { list } = loadModuleIndex();
  const q = String(query || '').trim().toLowerCase();
  const sl = String(slot || 'all').trim().toLowerCase();
  const rl = String(role || '').trim().toLowerCase();
  const el = String(element || '').trim().toLowerCase();
  const srcId = String(sourceEffectId || '').trim().toLowerCase();

  const matched = list.filter((m) => {
    if (sl !== 'all' && m.slot !== sl) return false;
    if (rl && m.role !== rl) return false;
    if (srcId && m.sourceEffectId.toLowerCase() !== srcId) return false;
    if (el && !(m.elements || []).some((x) => x.toLowerCase() === el)) return false;
    if (q) {
      const hay = [m.id, m.titleZh, m.sourceEffectId, m.sourceTitleZh, m.role, m.roleZh, m.slot, ...(m.elements || [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const total = matched.length;
  const start = Math.max(0, Math.round(Number(offset) || 0));
  const lim = Math.max(1, Math.min(120, Math.round(Number(limit) || 30)));
  const items = matched.slice(start, start + lim).map((m) => ({
    moduleId: m.id,
    titleZh: m.titleZh,
    slot: m.slot,
    role: m.role,
    roleZh: m.roleZh,
    sourceEffectId: m.sourceEffectId,
    sourceTitleZh: m.sourceTitleZh,
    elements: m.elements || [],
    durationSec: m.duration,
    durationTicks: m.durationTicks,
    activeRangeTicks: m.activeRangeTicks,
    vertexCount: m.vertexCount,
    instanceCount: m.instanceCount,
  }));

  return { total, offset: start, count: items.length, items };
}

export function getWorkbenchStatus() {
  const { list } = loadModuleIndex();
  const saved = listSavedSkills();
  const slotCounts = Object.fromEntries(ATOM_SLOTS.map((s) => [s.id, 0]));
  for (const m of list) slotCounts[m.slot] = (slotCounts[m.slot] || 0) + 1;

  return {
    workbenchUrl: WORKBENCH_URL,
    savedDir: SAVED_DIR,
    defaultExportDir: DEFAULT_EXPORT_DIR,
    defaultResPrefix: DEFAULT_RES_PREFIX,
    godotAvailable: isGodotAvailable(),
    godotBin: GODOT_BIN,
    counts: {
      totalEffects: allEffects.length,
      gamedevsEffects: allEffects.filter((e) => e.source === '00gamedevs').length,
      visionPcgEffects: allEffects.filter((e) => e.source === 'vision-pcg').length,
      prebuiltAtomModules: list.length,
      savedSkills: saved.length,
    },
    prebuiltAtomsBySlot: slotCounts,
    atomSlots: ATOM_SLOTS,
    palettePresets: PALETTE_PRESETS,
    trailPresets: TRAIL_PRESETS,
    emitterRenderKinds: EMITTER_RENDER_KINDS,
    emitterShapes: EMITTER_SHAPES,
    tickRate: TICK_RATE,
  };
}

export function getRecipeGuideMarkdown() {
  return `# Godot VFX Remix — Recipe Authoring Guide (\`vfx-composition-v1\`)

## Core Concepts
- **Master clock**: \`tickRate = 240\` ticks/second (\`240 ticks = 1.0s\`, \`720 ticks = 3.0s\`).
- **4 clip kinds**:
  1. \`"module"\` — Prebuilt atom from \`search_atom_modules\` OR runtime atom from \`decompose_effect_to_atoms\`.
  2. \`"pivot"\` — Invisible Node3D motion anchor supporting \`orbit / spiral / linear / static\` + \`cloneCount\` (1..12). Attach child clips via \`parentId\`.
  3. \`"trail"\` — Procedural world-space ribbon trail attached to a moving parent (\`materialPreset\`: \`toon_flame | lightning | frost | void | ink\`).
  4. \`"emitter"\` — Universal world/local particle emitter (\`renderKind\`: \`spark | glow | shard | smoke\`, \`shape\`: \`point | ring | sphere | cone\`).
- **3-Color HDR Palette Remapping** (works on modules & trails):
  \`palette: { enabled: true, edge: "#0a2e7a", mid: "#18b8ff", core: "#e6fbff", strength: 0.9, exposure: 1.15 }\`
- **Origin Centering (\`lockOrigin: true\`)**:
  Some decomposed modules (e.g. projectile cast sigils) carry a baked world offset from their source effect. Set \`lockOrigin: true\` to strip the baked offset so \`offset\`, \`rotation\`, and \`scale\` apply cleanly around \`[0, 0, 0]\`.
- **Orbit Bend** (curves elongated projectiles along circular orbits):
  \`orbitBend: { enabled: true, strength: 1.0, axis: "x" }\` (or \`"z"\`)
- **Phase Chaining**:
  \`phaseRef: { clipId: "clip_charge", marker: "end", offsetTicks: -24 }\` starts a clip relative to another clip's end/start.
- **Instance Budget**: Total expanded instances across parent/child \`cloneCount\` trees must be \`<= 256\`.

## Recommended 7-Slot Layering Formula
1. **Decal** (\`offset: [0, 0.05, 0]\`): Ground sigil / crack during telegraph/charge.
2. **Core**: Main focal projectile / vortex / slash / energy orb.
3. **Aura**: Outer glow shell or shield envelope slightly scaled around Core.
4. **Secondary / Pivot**: Orbiting satellites (\`kind: "pivot"\`, \`motion: { mode: "orbit", cloneCount: 3, radius: 2.2, orbitSpeed: 180, faceTangent: true }\`).
5. **Trail**: Attached via \`parentId\` to an orbiting pivot or moving core.
6. **Particles**: Attached via \`parentId\` or at origin (\`kind: "emitter"\`, \`space: "world"\`, \`renderKind: "spark"\`).
7. **Impact**: Delayed shockwave / burst timed to \`startTick\` of detonation.

## Human-in-the-Loop Workflow
1. Search atoms (\`search_atom_modules\`) or harvest from any of the 142 effects (\`decompose_effect_to_atoms\`).
2. Compose & save via \`save_skill_recipe\` → appears immediately in the Web Workbench under **"我的技能"** (${WORKBENCH_URL}).
3. Visually inspect & verify via \`verify_and_preview_skill\` (Godot 4 shader check + studio screenshots).
4. Let the human fine-tune timing/colors/positions in the Web UI, then call \`get_skill_recipe\` if further AI iteration is needed, and \`export_godot_vfx\` when finalized.
`;
}
