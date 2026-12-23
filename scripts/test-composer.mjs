// In-process regression checks. No dev server or display is required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'fflate';
import * as THREE from 'three';
import { CompositionStore, slugifySkillId } from '../src/composer/compositionStore.js';
import { evaluateClip } from '../src/composer/timelineEvaluator.js';
import { wrapFragmentWithAppearance } from '../src/modules/shaderAppearance.js';
import { ThreeModulePlayer } from '../src/modules/threeModulePlayer.js';
import { CompileHistory } from '../src/compiler/compileHistory.js';
import { createEmission } from '../src/compiler/emittedFiles.js';
import { compileCompositionToGodot } from '../src/compiler/compositionCompiler.js';
import { extractAndCompileEffect } from '../src/compiler/sceneExtractor.js';
import { emitGodotProjectFiles } from '../src/compiler/godotEmitter.js';

const preamble = `#version 300 es
// Keep extension order
#ifdef GL_ES
#extension GL_OES_standard_derivatives : enable
precision highp float;
#endif
`;
const wrapped = wrapFragmentWithAppearance(preamble + 'void main(void) { gl_FragColor = vec4(1.0); }');
assert(wrapped.startsWith(preamble));
for (const name of ['uVfxTint', 'uVfxOpacity', 'uVfxEmission']) assert(wrapped.indexOf(name) >= preamble.length);

const readAsset = (path) => readFileSync(new URL('../public' + path, import.meta.url));
const { modules } = JSON.parse(readAsset('/modules/modules_index.json'));
const vortex = modules.filter((entry) => entry.sourceEffectId === 'fire-vortex');
const assets = new Map();
const kinds = new Set();
for (const entry of modules) {
  const ir = JSON.parse(readAsset(entry.moduleUrl));
  const asset = { entry, ir, bundleBytes: gunzipSync(readAsset(entry.bundleUrl)), textures: {} };
  if (vortex.includes(entry)) assets.set(entry.id, asset);
  const player = new ThreeModulePlayer(asset);
  player.setTransform({ offset: [2, 0, 1] });
  player.setAppearance({ opacity: 0.65, tint: '#22eeff' });
  for (const tick of [0, ir.durationTicks / 2, ir.durationTicks - 1]) {
    player.seekTicks(tick);
    assert.equal(player.root.matrixWorld.elements[12], 2);
    for (const { meta, obj, geom, mat } of player.nodeStates) {
      kinds.add(meta.sourceKind);
      assert(obj.matrixWorld.elements.every(Number.isFinite), entry.id);
      if (!meta.transformTrack) assert.equal(obj.visible, meta.initialFrame.visible);
      if (meta.sourceKind === 'instanced_mesh') assert(obj.isInstancedMesh && obj.count <= meta.instancing.maxInstances);
      if (meta.sourceKind === 'instanced_buffer_mesh') assert(geom.isInstancedBufferGeometry && Number.isFinite(geom.instanceCount));
      if (mat?.uniforms?.uGroupToClip) {
        obj.onBeforeRender(null, null, new THREE.PerspectiveCamera());
        assert(mat.uniforms.uGroupToClip.value.elements.every(Number.isFinite));
      }
    }
  }
  player.dispose();
}
assert(kinds.has('instanced_mesh') && kinds.has('instanced_buffer_mesh'));
console.log(`Replayed ${modules.length} modules at start, midpoint and end.`);

const compiled = await extractAndCompileEffect({
  effectId: 'test_points', duration: 1, sampleFps: 24, options: {},
  createFn() {
    const group = new THREE.Group();
    const geom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 1)]);
    const points = new THREE.Points(geom, new THREE.PointsMaterial({ size: 0.25 }));
    const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
    const shader = new THREE.Mesh(geom, new THREE.ShaderMaterial());
    mesh.visible = shader.visible = false;
    group.add(points, mesh, shader);
    return { group, update(dt) { points.material.opacity -= dt * 0.5; } };
  },
});
const pointsPlayer = new ThreeModulePlayer({ ir: compiled, bundleBytes: compiled.bundleBytes });
for (const child of pointsPlayer.root.children) child.visible = true;
pointsPlayer.seekTicks(120);
const [points, basicMesh, shaderMesh] = pointsPlayer.root.children;
assert(points.isPoints && points.material.isPointsMaterial);
assert.equal(points.material.size, 0.25);
assert(Math.abs(points.material.opacity - 0.75) < 0.01);
assert(!basicMesh.visible && !shaderMesh.visible);
pointsPlayer.dispose();

const store = new CompositionStore();
store.loadPresetFromEffectModules('fire-vortex', '捲焰風旋', vortex);
assert(store.dirty && !store.savedId);
assert(store.state.clips.length && store.state.clips.every((clip) => evaluateClip(clip, 0).active));
const id = slugifySkillId('冰火剑阵');
assert.match(id, /^custom_[a-z0-9]+$/);
assert.equal(id, slugifySkillId('冰火剑阵'));
const saved = { ...structuredClone(store.state), id, titleZh: '冰火剑阵' };
store.markSaved(saved);
assert.equal(store.savedId, id);
assert(!store.dirty);
store.clearAll();
store.undo();
assert.equal(store.state.clips.length, vortex.length);
assert(!store.dirty);
store.redo();
assert.equal(store.state.clips.length, 0);
store.loadRecipe(saved, id);
const copy = store.duplicateClip(store.selectedClipId);
assert(!saved.clips.some((clip) => clip.id === copy.id));
store.markSaved({ ...saved, id: 'renamed', titleZh: '改名' });
assert(store.dirty && store.state.clips.length === vortex.length + 1);
store.undo();
assert.equal(store.state.id, 'renamed');
assert.equal(store.state.tracks.length, vortex.length);
assert.equal(store.state.clips.length, vortex.length);

const history = new CompileHistory();
function push(label, build, emission, compositionState = null) {
  history.push({
    label,
    compileConfig: { fps: 24, duration: 1, hitAt: -1, resBase: 'res://test' },
    documentMode: compositionState ? 'composition' : 'source',
    compositionState,
    effectId: build.effectId,
    compiled: build,
    safeId: emission.safeId,
    defaultResBase: emission.defaultResBase,
    emittedFiles: emission.files,
    activeFilePath: emission.files[0].path,
  });
}
const source = emitGodotProjectFiles(compiled);
const mix = await compileCompositionToGodot(store.state, assets);
push('编译', compiled, source);
push('复合编译', mix.compiled, mix.emitted, store.state);
const shader = mix.emitted.files.find((file) => file.category === 'shader');
const original = shader.content;
shader.content += '\n// hot edit';
push('热编辑', mix.compiled, mix.emitted, store.state);
store.clearAll();
assert.equal(history.peekUndoLabel(), '复合编译');
const prev = history.undo();
assert.equal(prev.compositionState.clips.length, vortex.length);
const restored = createEmission(prev.safeId, prev.defaultResBase, prev.emittedFiles);
const base = 'res://compiled/renamed';
const files = restored.materializeForBase(base);
assert.equal(files.find((file) => file.path === shader.path).content, original);
assert(files.find((file) => file.path.endsWith('.tscn')).content.includes(base));
restored.files[0].content = 'uncommitted change';
assert.equal(history.undo().documentMode, 'source');
assert.equal(history.peekRedoLabel(), '复合编译');
assert.equal(history.redo().emittedFiles[0].content, original);
assert.equal(history.redo().emittedFiles[0].content, shader.content);
history.undo();
for (let i = 0; i < 30; i++) push(String(i), compiled, source);
assert.equal(history.getStats().undoCount, 25);
assert(!history.canRedo());
for (let i = 0; i < 25; i++) history.undo();
assert(!history.canUndo());
console.log('Static visibility, Points, store history, compile history and resource rebasing passed.');
