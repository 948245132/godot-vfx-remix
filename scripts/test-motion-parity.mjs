// Run with Node 22+ and Godot 4.8 (set GODOT_BIN if installed elsewhere).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { compositionsApi } from '../vite.config.js';
import { CompositionStore } from '../src/composer/compositionStore.js';
import { compositionItem, optionsKey } from '../src/composer/compositionRecipe.js';
import { buildExportPlan, buildInstancePlan, evaluateLocalMotionTransform, evaluateOrbitSlotTangentWorld, normalizeTrail, TRAIL_PRESETS } from '../src/composer/motionEvaluator.js';
import { resolveClipTimings, secToTicks } from '../src/composer/timelineEvaluator.js';
import { buildTrailGeometry, createTrailSampler, simulateTrail, trailChain } from '../src/composer/trailSimulator.js';
import { InstancePlayback } from '../src/composer/instancePlayback.js';
import { buildRuntimeModules, runtimeSourceFor } from '../src/modules/runtimeModules.js';
import { ModuleAssetCache } from '../src/modules/threeModulePlayer.js';
import { extractAndCompileEffect } from '../src/compiler/sceneExtractor.js';
import { compileCompositionToGodot } from '../src/compiler/compositionCompiler.js';

const godot = process.env.GODOT_BIN || (process.platform === 'darwin' ? '/Applications/Godot.app/Contents/MacOS/Godot' : 'godot');
const tmp = mkdtempSync(join(tmpdir(), 'vfx-parity-'));
const variant = { schema: 'vfx-source-variant-v1', id: 'ember', titleZh: '赤焰', sourceEffectId: 'fireball',
  options: { size: 1.15, color: '#ff631a', density: 0.45, speed: 1.25, detail: 1, nested: { flags: [true, false] } } };

async function api(route, body, expected = 200) {
  const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
  req.method = body ? 'POST' : 'GET';
  req.url = route;
  const res = { setHeader() {}, end(json) { this.json = JSON.parse(json); } };
  await compositionsApi(req, res, join(tmp, 'skills'));
  assert.equal(res.statusCode, expected, JSON.stringify(res.json));
  return res.json;
}

async function testVariants() {
  assert.equal(optionsKey({ b: 1, a: true }), optionsKey({ a: true, b: 1 }));
  assert.throws(() => compositionItem({ ...variant, options: { bad: NaN } }));
  for (const patch of [{ sourceEffectId: 'missing' }, { options: [] }, { options: null },
    { options: 3 }, { schema: 'unknown' }, { options: { nested: [null] } }]) {
    await api('/save', { recipe: { ...variant, ...patch } }, 400);
  }
  const mix = { ...new CompositionStore().state, id: variant.id };
  const saved = await api('/save', { recipe: variant, overwrite: false });
  assert.equal(saved.item.kind, 'source_variant');
  assert.deepEqual((await api('/')).items[0].recipe, variant);
  await api('/save', { recipe: variant, overwrite: false }, 409);
  await api('/save', { recipe: mix, overwrite: true }, 409);
  await api('/save', { recipe: { ...variant, titleZh: '修改' }, overwrite: true });
  const renamed = await api('/rename', { oldId: variant.id, newId: 'fire_rig', newTitleZh: '三连火球' });
  assert.deepEqual(renamed.item.recipe, { ...variant, id: 'fire_rig', titleZh: '三连火球' });
  await api('/delete', { id: variant.id }, 404);
  await api('/delete', { id: renamed.id });
  assert.deepEqual((await api('/')).items, []);
  assert.equal((await api('/save', { recipe: mix })).item.kind, 'composition');
  await api('/save', { recipe: variant, overwrite: true }, 409);
  console.log('Variant API, validation, nested options and cross-schema safeguards passed.');
}

const times = [0, 1, 7, 13, 19, 120, 300, 649, 650, 681, 719, 720, 726, 727, 959, 960, 985, 1036, 1037, 121, 0, 120];
const probe = `extends SceneTree

func _init() -> void:
	call_deferred("_run")

func _pack(xf: Transform3D) -> Array:
	var values: Array = []
	for v: Vector3 in [xf.basis.x, xf.basis.y, xf.basis.z, xf.origin]:
		values.append_array([v.x, v.y, v.z])
	return values

func _ribbon(p: MeshInstance3D) -> Array:
	var mesh: ArrayMesh = p.mesh as ArrayMesh
	var material: ShaderMaterial = p.material_override as ShaderMaterial
	var result: Array = [p.is_visible_in_tree(), p.get_parent() == root.get_child(0), _pack(p.transform), material.get_shader_parameter("uTime")]
	if mesh.get_surface_count() > 0:
		var arrays: Array = mesh.surface_get_arrays(0)
		for index: int in [Mesh.ARRAY_VERTEX, Mesh.ARRAY_TEX_UV, Mesh.ARRAY_INDEX, Mesh.ARRAY_CUSTOM0]:
			result.append(Marshalls.raw_to_base64(arrays[index].to_byte_array()))
	return result

func _run() -> void:
	var id: String = OS.get_cmdline_user_args()[0]
	var scene: PackedScene = load("res://compiled/" + id + "/" + id + ".tscn")
	var rig: Node = scene.instantiate()
	root.add_child(rig)
	rig.call("stop")
	for tick: int in ${JSON.stringify(times)}:
		rig.call("seek_tick", tick)
		var result: Dictionary = {}
		for c: Dictionary in rig.get("_clips"):
			var anchor: Node3D = c["root"]
			var payloads: Array = []
			for st: Dictionary in c["states"]:
				var p: Node3D = st["node"]
				if c["kind"] == "trail":
					payloads.append(_ribbon(p as MeshInstance3D))
				else:
					payloads.append([p.visible, _pack(p.transform)])
			result[c["path"]] = [anchor.is_visible_in_tree(), _pack(anchor.global_transform), payloads]
		print("PROBE ", JSON.stringify(result, "", false, true))
	quit()
`;

function runGodot(script, id) {
  const result = spawnSync(godot, ['--headless', '--log-file', join(tmp, 'run.log'), '--path', tmp,
    '-s', 'res://' + script, '--', id], { encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  const log = result.stdout + result.stderr;
  assert.equal(result.status, 0, log);
  assert.match(log, /Godot Engine v4\.8\./);
  assert.doesNotMatch(log, /ERROR:|Parse Error|_FAIL|SCRIPT ERROR|SHADER ERROR/i);
  return result.stdout;
}

let maxError = 0;
function closeMatrix(matrix, values, name) {
  const expected = matrix.elements.filter((_, i) => i % 4 !== 3);
  assert.equal(values.length, 12);
  expected.forEach((v, i) => {
    const error = Math.abs(v - values[i]);
    assert(error < 0.00002, `${name} [${i}] Three ${v}, Godot ${values[i]}`);
    maxError = Math.max(maxError, error);
  });
}

async function buildAndProbe(recipe, assets) {
  const { compiled, emitted } = await compileCompositionToGodot(recipe, assets);
  const id = emitted.safeId;
  for (const file of emitted.materializeForBase('res://compiled/' + id)) {
    const path = join(tmp, 'compiled', id, file.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.content, file.encoding);
  }
  const verified = runGodot('verify_runner.gd', id);
  assert.match(verified, /GODOT_VERIFY_OK .*shader_errors=0/);
  console.log(verified.trim().split('\n').at(-1));
  const frames = runGodot('probe.gd', id).split('\n').filter((s) => s.startsWith('PROBE ')).map((s) => JSON.parse(s.slice(6)));
  assert.equal(frames.length, times.length);
  return { frames, compiled, verified, emitted };
}

function checkRibbon(mesh, payload, label) {
  const [visible, atRoot, matrix, time, positions, uvs, indices, normals] = payload;
  assert(atRoot && mesh.parent.parent && mesh.parent.name === 'World-space trails');
  closeMatrix(mesh.matrix, matrix, label);
  assert.equal(visible, mesh.visible, label);
  assert(Math.abs(mesh.material.uniforms.uTime.value - time) < 1e-6, label);
  const { attributes, index, drawRange } = mesh.geometry;
  assert.equal(drawRange.count, index.count);
  if (!visible) {
    assert.equal(positions, undefined);
    assert.equal(drawRange.count, 0);
    return;
  }
  for (const [attribute, encoded] of [[attributes.position, positions], [attributes.uv, uvs], [index, indices], [attributes.normal, normals]]) {
    const bytes = Buffer.from(encoded, 'base64');
    const expected = Buffer.from(attribute.array.buffer, attribute.array.byteOffset, attribute.count * attribute.itemSize * 4);
    assert.deepEqual(bytes, expected, label);
  }
}

async function parity(recipe, assets) {
  const { frames, compiled, verified } = await buildAndProbe(recipe, assets);
  assert.match(verified, /shaders=3 shader_errors=0 meshes=6 multimeshes=6/);
  const playback = new InstancePlayback(new Group(), async (clip) => assets.get(clip.moduleId));
  await Promise.all(playback.sync(recipe.clips));
  assert.equal(playback.plan.length, 15);
  assert.equal(new Set([...playback.instances.values()].flatMap((v) => v.player?.nodeStates.map((n) => n.mat) || [])).size, 9);
  for (const [index, tick] of times.entries()) {
    playback.evaluate(tick, new Set(), null);
    const frame = frames[index];
    assert.equal(Object.keys(frame).length, 15);
    for (const [path, { anchor, player, trailMesh }] of playback.instances) {
      const [visible, world, payloads] = frame[path];
      assert.equal(visible, anchor.visible, path);
      closeMatrix(anchor.matrixWorld, world, path + '@' + tick);
      if (trailMesh) checkRibbon(trailMesh, payloads[0], path + '@' + tick);
      if (!visible || !player) continue;
      player.nodeStates.forEach(({ obj }, i) => {
        assert.equal(payloads[i][0], obj.visible);
        closeMatrix(obj.matrix, payloads[i][1], path + ':payload');
      });
    }
  }
  playback.evaluate(120, new Set(), recipe.clips.find((c) => c.role === 'spark').trackId);
  assert.equal([...playback.instances.values()].filter((v) => v.player?.root.visible).length, 6);
  assert(!playback.trailGroup.children.some((mesh) => mesh.visible));
  playback.sync([]);
  assert.equal(playback.group.children.length, 0);
  return compiled;
}

function testStore() {
  const store = new CompositionStore();
  const legacy = { ...store.state, clips: [{ id: 'legacy', trackId: 'track_1', moduleId: 'm',
    startTick: 0, endTick: 720, rotation: [15, 0, 0] }] };
  store.loadRecipe(legacy, legacy.id);
  const old = store.getSelectedClip();
  assert.equal(old.kind, 'module');
  assert.equal(old.motion.mode, 'static');
  assert.equal(old.motion.cloneCount, 1);
  assert.equal(old.lockOrigin, false);
  assert.equal(old.parentId, null);
  const parent = store.addPivot({ titleZh: '第一层', motion: { cloneCount: 20, mode: 'orbit', radius: 30 } });
  const child = store.addPivot({ titleZh: '第二层', motion: { cloneCount: 12 } });
  assert.equal(parent.motion.cloneCount, 12);
  assert.equal(parent.motion.radius, 10);
  store.setParent(child.id, parent.id);
  assert.equal(buildInstancePlan(store.state.clips).length, 157);
  const before = JSON.stringify(store.state);
  const count = store.undoStack.length;
  assert.throws(() => store.setParent(old.id, child.id), /256/);
  assert.throws(() => store.duplicateClip(child.id), /256/);
  assert.throws(() => store.addTrail({ parentId: child.id }), /256/);
  assert.equal(store.undoStack.length, count);
  assert.equal(JSON.stringify(store.state), before);
  store.updateClip(child.id, { motion: { cloneCount: 4.4, bobAmp: 10, tilt: [NaN, 35] }, scale: [0, -1, 1] });
  assert.equal(child.motion.cloneCount, 4);
  assert.equal(child.motion.bobAmp, 3);
  assert.deepEqual(child.motion.tilt, [0, 35]);
  assert(child.scale.every((v) => v > 0));
  store.setParent(old.id, child.id);
  assert.throws(() => store.updateClip(old.id, { motion: { cloneCount: 8 } }), /256/);
  assert.equal(old.motion.cloneCount, 1);
  store.toggleMute(parent.trackId);
  assert.equal(buildExportPlan(store.state).length, 0);
  store.discardChanges();
  assert.deepEqual(store.state.clips.map((c) => c.id), ['legacy']);
  assert(!store.dirty && !store.undoStack.length);
  console.log('Legacy clip defaults, hierarchy limits, muted ancestors and discard passed.');
}

async function testLockOrigin() {
  // A static node before the reference and another moving node after it expose
  // accidental "first node", absolute-position, visibility and cumulative-offset bugs.
  const ir = await extractAndCompileEffect({
    effectId: 'lock_test', duration: 3, sampleFps: 24,
    createFn() {
      const group = new Group();
      const [, ref, other] = ['static', 'reference', 'follower'].map((name, i) => {
        const mesh = new Mesh(new BoxGeometry(0.2, 0.2, 0.2), new MeshBasicMaterial());
        mesh.name = name;
        mesh.position.set(i + 1, i - 1, i);
        group.add(mesh);
        return mesh;
      });
      return {
        group,
        update(dt) {
          ref.position.x += dt;
          other.position.x -= dt;
          other.rotation.z += dt;
          other.scale.y += dt;
          other.visible = ref.position.x < 3.2;
        },
      };
    },
  });
  const entry = { id: 'moving', durationTicks: 720 };
  const asset = { entry, ir, bundleBytes: ir.bundleBytes };
  const store = new CompositionStore();
  store.setMeta({ id: 'lock_test' });
  const clip = store.addClip(entry);
  store.updateClip(clip.id, { lockOrigin: true, loopMode: 'loop', endTick: 960 });
  const { frames } = await buildAndProbe(store.state, new Map([[entry.id, asset]]));
  const playback = new InstancePlayback(new Group(), async () => asset);
  await Promise.all(playback.sync(store.state.clips));
  const { player } = playback.instances.get(clip.id + ':0');
  times.forEach((tick, index) => {
    if (tick >= 960) return;
    playback.evaluate(tick);
    const payload = frames[index][clip.id + ':0'][2];
    const [fixed, ref] = player.nodeStates;
    assert.equal(ref.obj.position.length(), 0);
    const referenceX = ir.nodes[1].initialFrame.pos[0] + (tick % 720) / 240;
    assert(Math.abs(fixed.obj.position.x - (1 - referenceX)) < 1e-5);
    player.nodeStates.forEach(({ obj }, i) => {
      assert.equal(payload[i][0], obj.visible);
      closeMatrix(obj.matrix, payload[i][1], 'lock ' + i);
    });
  });
  player.seekTicks(120, false);
  assert.deepEqual(player.nodeStates[0].obj.position.toArray(), [1, -1, 0]);
  playback.sync([]);
}

function testTrailStore() {
  assert.deepEqual(normalizeTrail(), {
    materialPreset: 'toon_flame', lifetimeSec: 0.4, widthStart: 0.34, widthEnd: 0, sampleHz: 60, minDist: 0.015, alignMode: 'transport',
  });
  assert.deepEqual(normalizeTrail({ materialPreset: 'invalid', lifetimeSec: 0, widthStart: -8, widthEnd: 7,
    sampleHz: 90, minDist: 0, alignMode: 'bad' }), {
    ...normalizeTrail(), lifetimeSec: 0.05, widthStart: 0.02, widthEnd: 3, minDist: 0.002,
  });
  const store = new CompositionStore();
  const live = store.addClip({ id: 'live', runtimeSource: { live: true } });
  const root = store.addTrail({ trail: { lifetimeSec: 10, minDist: 2, widthStart: 4, widthEnd: -1 } });
  assert.equal(root.parentId, null);
  assert.deepEqual(root.trail, { ...normalizeTrail(), lifetimeSec: 3, minDist: 0.2, widthStart: 3 });
  store.removeClip(live.id);
  const parent = store.addPivot();
  const saved = structuredClone(store.state);
  store.markSaved(saved);
  const before = structuredClone(store.state.tracks);
  const trail = store.addTrail({ trail: { materialPreset: 'ink' } });
  assert.equal(trail.role, 'trail');
  assert.equal(trail.roleZh, '拖尾');
  assert.equal(trail.parentId, parent.id);
  store.markSaved({ ...saved, id: 'renamed_trail', titleZh: '拖尾测试' });
  store.undo();
  assert.equal(store.savedId, 'renamed_trail');
  assert(!store.dirty);
  assert.deepEqual(store.state.tracks, before);
  assert(!store.state.clips.some((c) => c.id === trail.id));
  store.redo();
  assert(store.dirty && store.state.id === 'renamed_trail');
  assert.deepEqual(store.state.clips.at(-1), trail);
  store.updateClip(trail.id, { trail: { alignMode: 'camera' } });
  assert.deepEqual(store.state.clips.at(-1).trail, { ...trail.trail, alignMode: 'camera' });

  const standalone = new CompositionStore();
  const mover = standalone.addTrail({ startTick: 5, trail: { sampleHz: 120, minDist: 0.2 } });
  const simulate = (tick) => simulateTrail(buildInstancePlan([mover]), resolveClipTimings([mover]), mover.id + ':0', tick);
  assert.equal(simulate(4).vertexCount, 0);
  assert.equal(simulate(90).indexCount, 0);
  standalone.updateClip(mover.id, { motion: { mode: 'linear', linearVel: [1, 0, 0] } });
  assert(simulate(96).vertexCount <= 6, 'minDist must thin slow motion');
  standalone.updateClip(mover.id, { motion: { linearVel: [300, 0, 0] } });
  const jumps = simulate(95);
  assert(jumps.vertexCount > 2);
  assert.equal(jumps.indexCount, 0, 'teleports must split the strip');
}

function checkOrbitTrails(plan, clips) {
  const timings = resolveClipTimings(clips);
  const paths = plan.filter(({ clip }) => clip.kind === 'trail').map((slot) => slot.path);
  assert.equal(paths.length, 3);
  const arcs = paths.map((path, slot) => {
    const sim = createTrailSampler(trailChain(plan, path), timings);
    for (let t = 0; t < 301; t += 4) sim.sample(t);
    const arc = sim.sample(301);
    const initial = buildTrailGeometry(arc, sim.config.alignMode);
    assert(initial.indexCount > 0);
    assert.equal(arc[0].age01, 1);
    assert.equal(arc.at(-1).age01, 0);
    assert.equal(arc.at(-1).tick, 301);
    for (const s of arc) {
      const theta = 2 * Math.PI * slot / 3 + Math.PI * s.tick / 240;
      const expected = new Vector3(2.2 * Math.cos(theta), 0, -2.2 * Math.sin(theta));
      assert(s.position.distanceTo(expected) < 1e-6, path);
      assert(Math.abs(s.axis.length() - 1) < 1e-6);
    }
    sim.sample(0);
    const again = buildTrailGeometry(sim.sample(301), sim.config.alignMode);
    const cold = simulateTrail(plan, timings, path, 301);
    for (const field of ['positions', 'normals', 'uvs', 'indices']) {
      const bytes = (array) => Buffer.from(array.buffer, array.byteOffset, array.byteLength);
      assert.deepEqual(bytes(again[field]), bytes(initial[field]));
      assert.deepEqual(bytes(cold[field]), bytes(initial[field]));
    }
    const stopped = sim.sample(sim.endTick);
    const fading = sim.sample(sim.endTick + 40);
    assert(fading.length > 1 && fading.length < stopped.length);
    assert.deepEqual(fading.at(-1).position, stopped.at(-1).position);
    assert(fading.at(-1).width < stopped.at(-1).width);
    assert(buildTrailGeometry(sim.sample(sim.endTick + sim.lifetimeTicks - 1)).indexCount > 0);
    for (const t of [sim.endTick + sim.lifetimeTicks, sim.endTick + sim.lifetimeTicks + 300]) {
      assert.equal(sim.sample(t).length, 0);
      assert.equal(buildTrailGeometry(sim.sample(t)).indexCount, 0);
    }
    return arc;
  });
  for (const [i, arc] of arcs.entries()) {
    for (const a of arc) for (const b of arcs[(i + 1) % 3]) {
      assert(a.position.distanceTo(b.position) > 0.08, 'different fireball arcs must stay separated');
    }
  }
}

async function testTrailMaterials() {
  const store = new CompositionStore();
  store.setMeta({ id: 'trail_materials' });
  const pivot = store.addPivot({ startTick: 7, motion: { mode: 'spiral', radius: 1.7, orbitSpeed: -275,
    tilt: [30, 22], riseSpeed: 0.6, faceTangent: true } });
  store.updateClip(pivot.id, { endTick: 650, markers: { launch: 12 } });
  const trails = [];
  for (const materialPreset of Object.keys(TRAIL_PRESETS)) {
    for (const alignMode of ['transport', 'camera']) {
      const sampleHz = [30, 60, 120][trails.length % 3];
      const trail = store.addTrail({ parentId: pivot.id, trail: {
        materialPreset, alignMode, sampleHz, widthStart: 0.53, widthEnd: 0.07, lifetimeSec: 0.32,
      } });
      store.updateClip(trail.id, { offset: [0.31, 0.4, -0.25], endTick: 700,
        phaseRef: { clipId: pivot.id, marker: 'launch', offsetTicks: -2 },
        tint: '#ff8855', emission: 2.4, opacity: 0.65, renderOrder: 17, palette: { enabled: true, exposure: 1.5 } });
      trails.push(trail);
    }
  }
  assert.equal(trails.length, 10);
  const { frames, compiled, verified, emitted } = await buildAndProbe(store.state, new Map());
  assert.match(verified, /shaders=10 shader_errors=0 meshes=10 multimeshes=0/);
  const scene = emitted.files.find((file) => file.path === 'trail_materials.tscn').content;
  assert.equal(scene.match(/resource_local_to_scene = true/g).length, 10);
  assert.equal(scene.match(/render_priority = 17/g).length, 10);
  assert.equal(scene.match(/shader_parameter\/u__vfx_pal_enabled = 1/g).length, 10);
  assert(!emitted.files.find((file) => file.path === 'vfx_driver.gd').content.includes(':='));
  for (const { trail } of trails) {
    const shader = compiled.shaders.find((s) => s.filePath === `shaders/trail_${trail.materialPreset}_${trail.alignMode}.gdshader`);
    assert(shader.code.includes('u__vfx_pal_exposure'));
    assert.equal(shader.code.includes('CUSTOM0.xyz'), trail.alignMode === 'camera');
  }

  const playback = new InstancePlayback(new Group(), () => assert.fail('trails do not load assets'));
  playback.sync(store.state.clips);
  assert.equal(new Set(playback.trailGroup.children.map((m) => m.material)).size, trails.length);
  for (const [i, tick] of times.entries()) {
    playback.evaluate(tick);
    for (const [path, { anchor, trailMesh: mesh, sampler }] of playback.instances) {
      if (!mesh) continue;
      checkRibbon(mesh, frames[i][path][2][0], path + '@' + tick);
      assert.equal(sampler.startTick, 17);
      assert.equal(sampler.endTick, 650);
      assert.equal(mesh.visible, tick > 17 && tick < 727);
      if (tick === 681) assert(!anchor.visible && mesh.visible);
      if (tick === 121) {
        const head = sampler.sample(tick).at(-1);
        assert(head.position.distanceTo(new Vector3().setFromMatrixPosition(anchor.matrixWorld)) < 1e-6);
        assert.equal(mesh.material.uniforms.uVfxPalEnabled.value, 1);
        assert.equal(mesh.material.uniforms.uVfxPalExposure.value, 1.5);
        assert.equal(mesh.material.uniforms.uVfxEmission.value, 2.4);
        assert.equal(mesh.material.uniforms.uVfxOpacity.value, 0.65);
      }
    }
  }
  assert.deepEqual(frames.at(-1), frames[times.indexOf(120)], 'Godot T → 0 → T');
  const [first] = trails;
  const [mesh] = playback.trailGroup.children;
  playback.evaluate(120, new Set([pivot.trackId]));
  assert(!mesh.visible);
  playback.evaluate(120, new Set([first.trackId]));
  assert(!mesh.visible);
  playback.evaluate(120, new Set(), first.trackId);
  assert(mesh.visible && playback.trailGroup.children.filter((m) => m.visible).length === 1);
  let disposed = 0;
  mesh.material.addEventListener('dispose', () => disposed++);
  store.updateClip(first.id, { enabled: false, trail: { materialPreset: 'ink', alignMode: 'camera' } });
  playback.sync(store.state.clips);
  playback.evaluate(120);
  assert(!mesh.visible && mesh.material.name === 'trail_ink_camera');
  assert.equal(disposed, 1);
  mesh.material.addEventListener('dispose', () => disposed++);
  mesh.geometry.addEventListener('dispose', () => disposed++);
  playback.sync([]);
  assert.equal(disposed, 3);
  assert.equal(playback.group.children.length, 0);
  console.log('All five trail presets in both alignments, exact sub-frame poses, parent expiry and disposal passed.');
}

async function testRig() {
  const cache = new ModuleAssetCache();
  const source = await runtimeSourceFor(variant.options, 4, false);
  const reordered = Object.fromEntries(Object.entries(variant.options).reverse());
  assert.equal((await runtimeSourceFor(reordered, 4, false)).variant, source.variant);
  assert.notEqual((await runtimeSourceFor({ ...reordered, size: 2 }, 4, false)).variant, source.variant);
  const entries = await buildRuntimeModules(cache, 'fireball', source);
  const assets = new Map(await Promise.all(entries.map(async (e) => [e.id, await cache.load(e)])));
  const store = new CompositionStore();
  store.loadPresetFromEffectModules('fireball', '赤焰火球', entries, { fireballOrbit: true });
  store.setMeta({ id: 'three_fireballs', loopMode: 'once' });
  const [pivot, core, sparks, trail] = store.state.clips;
  assert.equal(pivot.motion.cloneCount, 3);
  assert.equal(pivot.motion.orbitSpeed, 180);
  assert.equal(pivot.motion.radius, 2.2);
  assert.equal(core.orbitBend.enabled, true);
  assert.equal(core.orbitBend.strength, 1.0);
  assert(pivot.motion.faceTangent && core.moduleId.includes('projectile_core'));
  assert.equal(core.parentId, pivot.id);
  assert.equal(sparks.parentId, core.id);
  assert.equal(sparks.motion.cloneCount, 2);
  assert.equal(trail.kind, 'trail');
  assert.equal(trail.parentId, core.id);
  assert.deepEqual(trail.trail, normalizeTrail({
    materialPreset: 'toon_flame', lifetimeSec: 0.65, widthStart: 0.56, widthEnd: 0.04, alignMode: 'camera',
  }));
  assert.equal(store.state.durationTicks, 960 + secToTicks(0.65));
  const plan = buildInstancePlan(store.state.clips);
  checkOrbitTrails(plan, store.state.clips);
  assert.equal(plan.filter((i) => i.clip.id === sparks.id).length, 6);
  assert.equal(plan[3].path, 'clip_1:0/clip_2:0/clip_3:1');
  assert.equal(plan[4].path, 'clip_1:0/clip_2:0/clip_4:0');
  assert.equal(plan[5].path, 'clip_1:1');
  assert.deepEqual(core.runtimeSource, source);
  const pose = evaluateLocalMotionTransform(pivot, 0, 0.5);
  assert(new Vector3().setFromMatrixPosition(pose).distanceTo(new Vector3(0, 0, -2.2)) < 1e-10);
  assert(new Vector3(1, 0, 0).transformDirection(pose).distanceTo(new Vector3(-1, 0, 0)) < 1e-10);
  const orbTan = evaluateOrbitSlotTangentWorld(pivot, 0, 0.5, null);
  assert(orbTan && Math.abs(orbTan.radius - 2.2) < 1e-10 && orbTan.signOmega === 1);
  assert.throws(() => resolveClipTimings([
    { id: 'a', startTick: 0, endTick: 100, phaseRef: { clipId: 'b', marker: 'end', offsetTicks: 0 } },
    { id: 'b', startTick: 0, endTick: 100, phaseRef: { clipId: 'a', marker: 'end', offsetTicks: 0 } },
  ]));
  const phaseRes = resolveClipTimings([
    { id: 'flight', startTick: 0, endTick: 264 },
    { id: 'impact', startTick: 0, endTick: 168, phaseRef: { clipId: 'flight', marker: 'end', offsetTicks: 8 } },
  ]);
  assert.deepEqual(phaseRes.get('impact'), { startTick: 272, endTick: 440 });
  store.updateClip(core.id, { palette: { enabled: true, edge: '#0a2e7a', mid: '#18b8ff', core: '#e6fbff', strength: 1.0, exposure: 1.0 } });
  assert.throws(() => store.setParent(pivot.id, sparks.id));
  assert.throws(() => store.setParent(core.id, core.id));
  assert.throws(() => store.setParent(core.id, 'absent'));
  assert.throws(() => buildInstancePlan([pivot, pivot]));
  assert.throws(() => buildInstancePlan(plan.slice(0, 3).map(({ clip }) =>
    ({ ...clip, motion: { cloneCount: 12 } }))), /256/);
  const compiled = await parity(store.state, assets);
  const single = structuredClone(store.state);
  for (const clip of single.clips) clip.motion.cloneCount = 1;
  const once = await compileCompositionToGodot(single, assets);
  assert.equal(compiled.shaders.length, 3);
  // Immutable modules and the first path's trail are linked once. Only the
  // distinct world poses for the other two paths add bytes.
  assert.deepEqual(compiled.bundleBytes.subarray(0, once.compiled.bundleBytes.length), once.compiled.bundleBytes);
  assert.equal(compiled.bundleBytes.length - once.compiled.bundleBytes.length, 2 * (960 + 1) * 6 * 4);
  store.setMeta({ id: 'reverse_tilt' });
  store.updateClip(pivot.id, { rotation: [21, -12, 40], scale: [1.5, 1.1, 0.65], offset: [0.2, 1, -0.2],
    motion: { orbitSpeed: -120, startAngle: 24, tilt: [38, -29], bobAmp: 0.3, bobFreq: 1.3, selfSpin: [9, -25, 12] } });
  store.updateClip(core.id, { startTick: 13, endTick: 650, speed: 1.6, rotation: [23, 12, 6],
    motion: { mode: 'spiral', orbitSpeed: -60, radius: 0.25, riseSpeed: 0.22, faceTangent: true } });
  store.updateClip(sparks.id, { offset: [0.2, 0.1, 0.15], motion: { mode: 'linear', linearVel: [0.3, 0.2, -0.1] } });
  await parity({ ...store.state, clips: [...store.state.clips].reverse() }, assets);
  store.removeClip(core.id);
  assert.equal(sparks.parentId, null);
  store.undo();
  assert.equal(store.state.clips[2].parentId, core.id);
  store.discardChanges();
  assert(!store.dirty && !store.state.clips.length && !store.undoStack.length);
  console.log('World matrices, visibility, inheritance, scrubbing and deduplication passed. Max error', maxError);
}

try {
  for (const name of ['project.godot', 'verify_runner.gd']) {
    copyFileSync(new URL('../godot_verify/' + name, import.meta.url), join(tmp, name));
  }
  // macOS sandboxed processes cannot query Keychain. Use the system CA file in this isolated project.
  if (process.platform === 'darwin' && existsSync('/etc/ssl/cert.pem')) {
    appendFileSync(join(tmp, 'project.godot'), '\n[network]\ntls/certificate_bundle_override="/etc/ssl/cert.pem"\n');
  }
  writeFileSync(join(tmp, 'probe.gd'), probe);
  await testVariants();
  testStore();
  testTrailStore();
  await testLockOrigin();
  await testTrailMaterials();
  await testRig();
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
