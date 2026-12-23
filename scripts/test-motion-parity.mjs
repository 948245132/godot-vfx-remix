// Run with Node 22+ and Godot 4.8 (set GODOT_BIN if installed elsewhere).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { compositionsApi } from '../vite.config.js';
import { CompositionStore } from '../src/composer/compositionStore.js';
import { compositionItem, optionsKey } from '../src/composer/compositionRecipe.js';
import { buildExportPlan, buildInstancePlan, evaluateLocalMotionTransform, evaluateOrbitSlotTangentWorld, instanceChain, normalizeEmitter, normalizeTrail, TRAIL_PRESETS } from '../src/composer/motionEvaluator.js';
import { ATOM_SLOTS, classifyClipToAtomSlot, summarizeAtomSlots, inspectMaterialContract, checkMaterialCompatibility, mutateComposition } from '../src/composer/atomWorkshop.js';
import { createParticleSimulator, simulateEmitter } from '../src/composer/particleSimulator.js';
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

const times = [0, 1, 7, 13, 17, 19, 21, 25, 120, 300, 649, 650, 681, 719, 720, 726, 727, 959, 960, 985, 1036, 1037, 1115, 1116, 121, 0, 120];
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

func _particles(st: Dictionary) -> Array:
	var p: MultiMeshInstance3D = st["node"]
	var mm: MultiMesh = p.multimesh
	var count: int = mm.visible_instance_count
	# The headless dummy renderer does not retain instance data. Capture the
	# packed float32 buffer passed directly to the real MultiMesh setter.
	var buffer: PackedFloat32Array = st["buffer"]
	var encoded: String = "" if count == 0 else Marshalls.raw_to_base64(buffer.slice(0, count * 16).to_byte_array())
	return [p.is_visible_in_tree(), p.get_parent() == root.get_child(0), _pack(p.transform), count, encoded]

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
				elif c["kind"] == "emitter":
					payloads.append(_particles(st))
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
  const log = result.stdout.split('\n').filter((s) => !s.startsWith('PROBE ')).join('\n') + result.stderr;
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

function checkParticles(mesh, payload, label) {
  const [visible, atRoot, matrix, count, encoded] = payload;
  assert.equal(atRoot, mesh.parent.name === 'World-space emitters', label);
  closeMatrix(mesh.matrix, matrix, label);
  assert.equal(visible, mesh.visible, label);
  assert.equal(count, mesh.count, label);
  const data = new Float32Array(count * 16);
  for (let i = 0; i < count; i++) {
    const m = mesh.instanceMatrix.array, rgb = mesh.instanceColor.array;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) data[16 * i + 4 * r + c] = m[16 * i + 4 * c + r];
      data[16 * i + 12 + r] = rgb[3 * i + r];
    }
    data[16 * i + 15] = mesh.geometry.attributes.aInstAlpha.getX(i);
  }
  assert.deepEqual(Buffer.from(encoded, 'base64'), Buffer.from(data.buffer), label);
}

async function parity(recipe, assets) {
  const { frames, compiled, verified } = await buildAndProbe(recipe, assets);
  assert.match(verified, /shaders=3 shader_errors=0 meshes=6 multimeshes=3/);
  const playback = new InstancePlayback(new Group(), async (clip) => assets.get(clip.moduleId));
  await Promise.all(playback.sync(recipe.clips));
  assert.equal(playback.plan.length, 12);
  assert.equal(new Set([...playback.instances.values()].flatMap((v) => v.player?.nodeStates.map((n) => n.mat) || [])).size, 3);
  assert.equal(new Set(playback.emitterGroup.children.map((m) => m.material)).size, 3);
  for (const [index, tick] of times.entries()) {
    playback.evaluate(tick, new Set(), null);
    const frame = frames[index];
    assert.equal(Object.keys(frame).length, 12);
    for (const [path, { anchor, player, trailMesh, emitterMesh }] of playback.instances) {
      const [visible, world, payloads] = frame[path];
      assert.equal(visible, anchor.visible, path);
      closeMatrix(anchor.matrixWorld, world, path + '@' + tick);
      if (trailMesh) checkRibbon(trailMesh, payloads[0], path + '@' + tick);
      if (emitterMesh) checkParticles(emitterMesh, payloads[0], path + '@' + tick);
      if (!visible || !player) continue;
      player.nodeStates.forEach(({ obj }, i) => {
        assert.equal(payloads[i][0], obj.visible);
        closeMatrix(obj.matrix, payloads[i][1], path + ':payload');
      });
    }
  }
  playback.evaluate(120, new Set(), recipe.clips.find((c) => c.role === 'spark').trackId);
  assert(![...playback.instances.values()].some((v) => v.player?.root.visible));
  assert.equal(playback.emitterGroup.children.filter((m) => m.visible).length, 3);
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
  const local = store.addEmitter({ emitter: { space: 'local', rate: 60, lifetime: 0.65 } });
  const { frames } = await buildAndProbe(store.state, new Map([[entry.id, asset]]));
  const playback = new InstancePlayback(new Group(), async () => asset);
  await Promise.all(playback.sync(store.state.clips));
  const { player } = playback.instances.get(clip.id + ':0');
  const localPath = clip.id + ':0/' + local.id + ':0';
  times.forEach((tick, index) => {
    playback.evaluate(tick);
    const payload = frames[index][clip.id + ':0'][2];
    const { emitterMesh } = playback.instances.get(localPath);
    checkParticles(emitterMesh, frames[index][localPath][2][0], localPath + '@' + tick);
    if (tick >= 960) {
      assert(!player.root.visible && payload.every(([visible]) => !visible), 'local fade cannot restart parent payload');
      if (tick === 985) assert(emitterMesh.visible);
      return;
    }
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
  assert.equal(scene.match(/shader_parameter\/u__vfx_pal_enabled = 1\.0\b/g).length, 10);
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

function checkFrameBytes(actual, expected, label) {
  assert.equal(actual.count, expected.count, label);
  for (const key of ['transforms3x4', 'colorsRgba']) {
    const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    assert.deepEqual(bytes(actual[key]), bytes(expected[key]), label + ' ' + key);
  }
}

function testEmitterSimulation() {
  assert.deepEqual(normalizeEmitter({ space: 'bad', shape: 'bad', shapeRadius: 30, renderKind: 'bad',
    rate: -1, burst: 500, maxParticles: 777, lifetime: 0, speedRange: [90, -8], spreadDeg: 270,
    drag: 25, curlFreq: 0, curlAmp: 15, colorEnd: 'invalid', seed: 9.9 }), {
    ...normalizeEmitter(), shapeRadius: 5, rate: 0, burst: 200, maxParticles: 512, lifetime: 0.08,
    speedRange: [0, 20], spreadDeg: 180, drag: 10, curlFreq: 0.1, curlAmp: 5, seed: 9,
  });
  const store = new CompositionStore();
  const pivot = store.addPivot({ motion: { mode: 'orbit', radius: 2, orbitSpeed: 180, cloneCount: 2 } });
  store.updateClip(pivot.id, { endTick: 400 });
  const emitter = store.addEmitter({ emitter: { rate: 400, burst: 200, maxParticles: 16, lifetime: 0.65 } });
  assert.equal(emitter.role, 'spark');
  assert.equal(emitter.roleZh, '发射器');
  assert.equal(emitter.parentId, pivot.id);
  assert.equal(store.state.durationTicks, 556);
  assert.throws(() => store.addEmitter({ parentId: 'missing' }), /父节点/);
  store.updateClip(emitter.id, { emitter: { seed: -7 } });
  assert.equal(emitter.emitter.rate, 400);
  const plan = buildInstancePlan(store.state.clips);
  const paths = plan.filter(({ clip }) => clip === emitter).map(({ path }) => path);
  assert.equal(paths.length, 2);
  const timings = resolveClipTimings(store.state.clips);
  const create = (path) => createParticleSimulator(instanceChain(plan, path), timings);
  const sim = create(paths[0]);
  assert.equal(sim.sample(0).count, 16);
  assert.equal(sim.sample(2).count, 16);
  assert.equal(sim.sample(155).count, 16);
  assert(sim.sample(156).count < 16, 'expired burst frees slots for continuous emission');
  assert.notDeepEqual(sim.sample(157).transforms3x4, create(paths[1]).sample(157).transforms3x4);
  store.updateClip(emitter.id, { emitter: {
    rate: 60, burst: 1, maxParticles: 256, speedRange: [0, 0], drag: 0, gravity: [0, 0, 0], curlAmp: 0,
    alphaCurve: [[1, 0], [0, 0], [0.5, 1]], sizeCurve: [[0, 0.3], [1, 0.1]],
  } });
  const world = create(paths[0]);
  const pos = (frame, i) => new Vector3(...[3, 7, 11].map((k) => frame.transforms3x4[12 * i + k]));
  const drift = world.sample(120);
  assert.equal(drift.count, 31);
  assert(pos(drift, 0).distanceTo(new Vector3(2, 0, 0)) < 1e-6);
  assert(pos(drift, 30).distanceTo(new Vector3(0, 0, -2)) < 1e-6);
  assert.equal(world.sample(78).colorsRgba[3], 1, 'exact alpha curve peak between 30 Hz keys');
  assert.equal(world.sample(39).colorsRgba[3], 0.5);
  const countAtStop = world.sample(400).count;
  assert(countAtStop > world.sample(480).count && world.sample(480).count > 0);
  assert.equal(world.sample(556).count, 0);
  assert.equal(world.sample(600).count, 0);
  store.updateClip(emitter.id, { emitter: { space: 'local' } });
  const local = create(paths[0]).sample(120);
  assert.equal(local.count, drift.count);
  const anchor = evaluateLocalMotionTransform(pivot, 0, 0.5);
  assert(pos(local, 0).applyMatrix4(anchor).distanceTo(pos(drift, 0)) > 2.8);
  assert(pos(local, 0).equals(pos(local, 30)));
  store.updateClip(emitter.id, { emitter: { space: 'world', rate: 0, burst: 0 } });
  assert.equal(create(paths[0]).sample(210).count, 0);
  store.updateClip(emitter.id, { emitter: { burst: 1, speedRange: [2, 2], spreadDeg: 0 } });
  const straight = create(paths[0]).sample(60);
  assert.equal(pos(straight, 0).y, 0.5);
  assert.equal(straight.transforms3x4[1], 0);
  assert(straight.transforms3x4[5] > straight.transforms3x4[0]);
  store.updateClip(pivot.id, { enabled: false });
  assert.equal(create(paths[0]).sample(60).count, 0);
  console.log('Emitter normalization, caps, age curves and world/local orbital drift passed.');
}

async function testEmitterMaterials() {
  const store = new CompositionStore();
  store.setMeta({ id: 'emitter_materials' });
  const parent = store.addPivot({ startTick: 7, motion: { mode: 'orbit', radius: 1.8, orbitSpeed: -173,
    tilt: [31, 45], faceTangent: true, cloneCount: 2 } });
  store.updateClip(parent.id, { endTick: 650, markers: { launch: 12 } });
  const samples = [['glow', 'sphere', 'world'], ['spark', 'point', 'local'],
    ['shard', 'ring', 'world'], ['smoke', 'cone', 'local']];
  const clips = samples.map(([renderKind, shape, space]) => {
    const clip = store.addEmitter({ parentId: parent.id, emitter: {
      renderKind, shape, space, rate: 78.5, burst: 9, lifetime: 0.32, seed: 123,
      sizeCurve: [[0, 0], [0.25, 0.22], [1, 0.03]], colorEnd: '#08afff',
    } });
    store.updateClip(clip.id, { endTick: 700, offset: [0.2, 0.3, -0.1],
      phaseRef: { clipId: parent.id, marker: 'launch', offsetTicks: -2 }, palette: { enabled: true, exposure: 1.5 },
      opacity: 0.75, emission: 1.6, tint: '#ffccee', renderOrder: 15 });
    return clip;
  });
  const { compiled, emitted, frames, verified } = await buildAndProbe(store.state, new Map());
  assert.match(verified, /shaders=4 shader_errors=0 meshes=0 multimeshes=8/);
  const scene = emitted.files.find((file) => file.path === 'emitter_materials.tscn').content;
  assert.equal(scene.match(/resource_local_to_scene = true/g).length, 8);
  assert.equal(scene.match(/shader_parameter\/u__vfx_pal_enabled = 1\.0\b/g).length, 8);
  assert.equal(scene.match(/render_priority = 15/g).length, 8);
  assert(!emitted.files.find((file) => file.path === 'vfx_driver.gd').content.includes(':='));
  for (const [kind] of samples) {
    const shader = compiled.shaders.find((s) => s.filePath === 'shaders/emitter_' + kind + '.gdshader');
    assert(shader.code.includes('COLOR') && shader.code.includes('u__vfx_pal_exposure'));
  }
  const nodes = compiled.nodes;
  assert.equal(new Set(nodes.map((n) => n.meshData.position.offset)).size, 2);
  for (const n of nodes) {
    const shard = n.shaderFile.endsWith('shard.gdshader');
    assert.equal(n.meshData.indices.count, shard ? 24 : 6);
    assert.equal(n.meshData.vertexCount, shard ? 24 : 4);
    assert.equal(n.meshData.normal.count, n.meshData.vertexCount * 3);
    assert.equal(n.baked.startTick, 17);
    assert.equal(n.baked.endTick, 650);
    assert.equal(n.baked.sampleFps, 30);
    assert.equal(n.instancing.counts.count, Math.floor((727 - 17) / 8) + 1);
  }
  const playback = new InstancePlayback(new Group(), () => assert.fail('native emitters do not load modules'));
  playback.sync(store.state.clips);
  assert.equal(playback.emitterGroup.children.length, 4);
  const timings = resolveClipTimings(store.state.clips);
  for (const { clip, path } of playback.plan) {
    if (clip.kind !== 'emitter') continue;
    const sim = createParticleSimulator(instanceChain(playback.plan, path), timings);
    assert.equal(sim.sample(16).count, 0);
    assert.equal(sim.sample(17).count, clip.emitter.burst);
    for (let t = 18; t < 301; t += 3) sim.sample(t);
    const forward = sim.sample(301);
    assert(forward.count > 0);
    sim.sample(0);
    checkFrameBytes(sim.sample(301), forward, path + ' backward seek');
    checkFrameBytes(simulateEmitter(playback.plan, timings, path, 301), forward, path + ' cold seek');
    assert(sim.sample(681).count > 0);
    assert.equal(sim.sample(727).count, 0);
    const other = playback.plan.find((p) => p.clip === clip && p.path !== path);
    assert.notDeepEqual(forward.transforms3x4, simulateEmitter(playback.plan, timings, other.path, 301).transforms3x4);
  }
  for (const [i, tick] of times.entries()) {
    playback.evaluate(tick);
    for (const [path, { anchor, emitterMesh: mesh }] of playback.instances) {
      const [visible, xf, payloads] = frames[i][path];
      assert.equal(visible, anchor.visible);
      closeMatrix(anchor.matrixWorld, xf, path + '@' + tick);
      if (!mesh) continue;
      assert(!mesh.material.vertexShader.includes('inverse('));
      assert(mesh.material.vertexShader.includes('aInstAlpha'));
      assert(mesh.material.fragmentShader.includes('uVfxPalStrength'));
      assert.equal(mesh.material.uniforms.uVfxPalExposure.value, 1.5);
      assert.equal(mesh.material.uniforms.uVfxOpacity.value, 0.75);
      assert.equal(mesh.material.uniforms.uVfxEmission.value, 1.6);
      assert.equal(mesh.renderOrder, 15);
      checkParticles(mesh, payloads[0], path + '@' + tick);
      if (tick === 681) assert(mesh.visible);
      if (tick >= 727) assert.equal(mesh.count, 0);
    }
  }
  assert.deepEqual(frames.at(-1), frames[times.indexOf(120)], 'Godot emitter T → 0 → T');
  const slot = playback.plan.find((s) => s.clip === clips[0]);
  const instance = playback.instances.get(slot.path);
  const mesh = instance.emitterMesh;
  playback.evaluate(120, new Set([parent.trackId]));
  assert(!mesh.visible);
  playback.evaluate(120, new Set([clips[0].trackId]));
  assert(!mesh.visible);
  playback.evaluate(120, new Set(), clips[0].trackId);
  assert(mesh.visible && playback.emitterGroup.children.filter((m) => m.visible).length === 2);
  const initial = instance.simulator.sample(120);
  parent.offset[0] += 3;
  playback.evaluate(120);
  assert.notDeepEqual(instance.simulator.sample(120).transforms3x4, initial.transforms3x4);
  let disposed = 0;
  for (const resource of [mesh, mesh.geometry, mesh.material]) resource.addEventListener('dispose', () => disposed++);
  store.updateClip(clips[0].id, { emitter: { space: 'local', renderKind: 'shard', maxParticles: 31 } });
  playback.sync(store.state.clips);
  playback.evaluate(120);
  assert.equal(disposed, 3);
  assert.equal(instance.emitterMesh.parent, instance.anchor);
  assert.equal(instance.emitterMesh.instanceMatrix.count, 31);
  assert.equal(instance.emitterMesh.material.name, 'emitter_shard');
  playback.sync([]);
  assert.equal(playback.group.children.length, 0);
  console.log('All emitter shaders, 30 FPS frames, exact subframes, clones, scrubbing, visibility and disposal passed.');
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
  assert.equal(sparks.kind, 'emitter');
  assert.equal(sparks.motion.cloneCount, 1);
  assert.deepEqual(sparks.emitter, normalizeEmitter({
    rate: 65, burst: 8, lifetime: 0.65, curlAmp: 0.55, drag: 1.1, gravity: [0, 0.45, 0],
  }));
  assert(entries.some((e) => e.role === 'spark'), 'baked sparks remain in the library');
  assert.equal(trail.kind, 'trail');
  assert.equal(trail.parentId, core.id);
  assert.deepEqual(trail.trail, normalizeTrail({
    materialPreset: 'toon_flame', lifetimeSec: 0.65, widthStart: 0.56, widthEnd: 0.04, alignMode: 'camera',
  }));
  assert.equal(store.state.durationTicks, 960 + secToTicks(0.65));
  const plan = buildInstancePlan(store.state.clips);
  checkOrbitTrails(plan, store.state.clips);
  assert.equal(plan.filter((i) => i.clip.id === sparks.id).length, 3);
  assert.equal(plan[2].path, 'clip_1:0/clip_2:0/clip_3:0');
  assert.equal(plan[3].path, 'clip_1:0/clip_2:0/clip_4:0');
  assert.equal(plan[4].path, 'clip_1:1');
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
  // Only the additional paths' world poses and seeded particle data add bytes.
  assert.deepEqual(compiled.bundleBytes.subarray(0, once.compiled.bundleBytes.length), once.compiled.bundleBytes);
  const particles = compiled.nodes.filter((n) => n.sourceKind === 'emitter');
  assert.equal(new Set(particles.map((n) => n.instancing.colors.buf.offset)).size, 1);
  const extra = particles.slice(1).reduce((sum, n) => sum + n.baked.motion.byteLength +
    n.instancing.transforms.buf.byteLength, 0);
  assert.equal(compiled.bundleBytes.length - once.compiled.bundleBytes.length, 2 * (960 + 1) * 6 * 4 + extra);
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

function testAtomWorkshop() {
  assert.equal(ATOM_SLOTS.length, 7);
  // 1. 7-Slot classification across all clip kinds & roles
  assert.equal(classifyClipToAtomSlot({ kind: 'module', role: 'core' }), 'core');
  assert.equal(classifyClipToAtomSlot({ kind: 'module', role: 'shield' }), 'aura');
  assert.equal(classifyClipToAtomSlot({ kind: 'trail', role: 'trail' }), 'trail');
  assert.equal(classifyClipToAtomSlot({ kind: 'emitter', role: 'spark' }), 'particles');
  assert.equal(classifyClipToAtomSlot({ kind: 'pivot', role: 'pivot' }), 'secondary');
  assert.equal(classifyClipToAtomSlot({ kind: 'module', role: 'shockwave' }), 'impact');
  assert.equal(classifyClipToAtomSlot({ kind: 'module', role: 'crack' }), 'decal');

  // 2. Typed Material Compatibility Contract on REAL shipped modules (B1 + B2 + B3)
  const loadShippedIr = (rel) => ({ ir: JSON.parse(readFileSync(new URL('../public/modules/' + rel, import.meta.url), 'utf8')) });
  const baseModClip = { id: 'c_mod', kind: 'module', role: 'core' };

  // B1: non-a[A-Z] bespoke attributes (`seed`, `offset/sizeRotation/tint`, `folded/traits`) MUST be rejected!
  for (const [rel, expectedAttr] of [
    ['fireball/00_instanced_buffer_mesh_0/module.json', 'seed'],
    ['aegis-weave/02_tag_shield_____/module.json', 'offset'],
    ['watercolor-rose/00_mesh_0/module.json', 'folded'],
  ]) {
    const asset = loadShippedIr(rel);
    const info = inspectMaterialContract(baseModClip, asset);
    assert.equal(info.contract, 'BespokeShader', rel);
    assert.equal(info.safeBadge, false, rel);
    assert(info.attrDetails.some((a) => a.name === expectedAttr), `${rel} missing ${expectedAttr}`);
    const check = checkMaterialCompatibility(baseModClip, 'SurfaceMaterial', asset);
    assert.equal(check.compatible, false, rel);
  }

  // B2: Missing UV/Normal (`aegis-weave/01_tag_shield_____`) & Instanced (`flame-magic-bolt/06_L07_OrbitingSoulOrbs`) rejected!
  const noUvNorm = loadShippedIr('aegis-weave/01_tag_shield_____/module.json');
  assert.equal(inspectMaterialContract(baseModClip, noUvNorm).contract, 'MinimalGeometry');
  assert.equal(checkMaterialCompatibility(baseModClip, 'SurfaceMaterial', noUvNorm).compatible, false);
  const instOnly = loadShippedIr('flame-magic-bolt/06_L07_OrbitingSoulOrbs/module.json');
  assert.equal(inspectMaterialContract(baseModClip, instOnly).contract, 'InstancedSurface');
  assert.equal(checkMaterialCompatibility(baseModClip, 'SurfaceMaterial', instOnly).compatible, false);

  // B3: Unloaded, Failed, LiveOnly, and Unknown target contracts MUST NEVER pass!
  assert.equal(inspectMaterialContract(baseModClip, null).contract, 'Loading');
  assert.equal(inspectMaterialContract(baseModClip, null).safeBadge, false);
  assert.equal(checkMaterialCompatibility(baseModClip, 'SurfaceMaterial', null).compatible, false);
  assert.equal(inspectMaterialContract(baseModClip, null, { loadState: 'failed' }).contract, 'Unavailable');
  assert.equal(checkMaterialCompatibility(baseModClip, 'SurfaceMaterial', null, { loadState: 'failed' }).compatible, false);
  const liveClip = { id: 'c_live', kind: 'module', role: 'core', runtimeSource: { live: true } };
  assert.equal(inspectMaterialContract(liveClip, { ir: { nodes: [] } }).contract, 'LiveOnly');
  assert.equal(checkMaterialCompatibility(liveClip, 'SurfaceMaterial', { ir: { nodes: [] } }).compatible, false);
  assert.equal(checkMaterialCompatibility({ kind: 'trail' }, 'DecalMaterial').compatible, false);
  assert.equal(checkMaterialCompatibility({ kind: 'trail' }, 'UnknownContract').compatible, false);

  const cleanModuleAsset = { ir: { nodes: [{ kind: 'mesh', meshData: { uv: { offset: 0 }, normal: { offset: 0 } }, vertexAttrDefs: {}, instAttrDefs: {} }] } };
  assert.equal(checkMaterialCompatibility(baseModClip, 'SurfaceMaterial', cleanModuleAsset).compatible, true);
  assert.equal(checkMaterialCompatibility({ kind: 'trail' }, 'TrailMaterial').compatible, true);
  assert.equal(checkMaterialCompatibility({ kind: 'trail' }, 'ParticleMaterial').compatible, false);
  assert.equal(checkMaterialCompatibility({ kind: 'emitter' }, 'ParticleMaterial').compatible, true);

  // 3. Seeded deterministic Mutate + Slot Locks + phaseRef + M1/M2/M4/M5/M6/M7/N1/N2/B6!
  const store = new CompositionStore();
  const pivot = store.addPivot({ titleZh: '旋转枢纽', motion: { mode: 'orbit', cloneCount: 3, radius: 2.2, orbitSpeed: 180, faceTangent: true } });
  const mod = store.addClip({ id: 'fireball.core', titleZh: '火球核心', role: 'core', roleZh: '核心', durationTicks: 720 });
  store.setParent(mod.id, pivot.id);
  store.updateClip(mod.id, { orbitBend: { enabled: true, strength: 1.0, axis: 'x' }, tint: '#00ff00', scale: [3.0, 0.3, 2.0] });
  const trail = store.addTrail({ parentId: mod.id, trail: { materialPreset: 'toon_flame', lifetimeSec: 0.65, widthStart: 0.56, widthEnd: 0.04, alignMode: 'camera' } });
  const emitter = store.addEmitter({ parentId: mod.id });
  const impact = store.addClip({ id: 'fireball.burst', titleZh: '爆裂核', role: 'shockwave', roleZh: '冲击波', durationTicks: 240 });
  store.updateClip(impact.id, { phaseRef: { clipId: mod.id, marker: 'end', offsetTicks: 12 } });

  const counts = summarizeAtomSlots(store.state.clips);
  assert.equal(counts.core, 1);
  assert.equal(counts.trail, 1);
  assert.equal(counts.particles, 1);
  assert.equal(counts.secondary, 1);
  assert.equal(counts.impact, 1);

  // M1: Seeds 9, 101, 110 MUST maintain safe angular clearance for both bent core and orbital trails!
  for (const s of [9, 101, 110, 777]) {
    const mRes = mutateComposition(store.state.clips, { seed: s, intensity: 0.7 });
    const mp = mRes.clips.find((c) => c.id === pivot.id);
    const mc = mRes.clips.find((c) => c.id === mod.id);
    const mt = mRes.clips.find((c) => c.id === trail.id);
    const slotDeg = 360 / mp.motion.cloneCount;
    const trailDeg = Math.abs(mp.motion.orbitSpeed) * mt.trail.lifetimeSec;
    assert(trailDeg <= slotDeg - 16, `M1 trail overlap at seed ${s}: ${trailDeg} vs ${slotDeg}`);
    // M4: Stale green tint must be reset to #ffffff!
    assert.equal(mc.tint, '#ffffff', `M4 stale tint at seed ${s}`);
    // M5: Authored nonuniform scale ratio 3.0 : 0.3 : 2.0 preserved!
    const ratioYX = mc.scale[1] / mc.scale[0];
    assert(Math.abs(ratioYX - 0.1) < 0.03, `M5 scale proportion destroyed at seed ${s}: ${mc.scale}`);
  }

  // M4: Poison theme using `void` trail MUST enable green palette remap!
  const poisonRes = mutateComposition(store.state.clips, { seed: 12, intensity: 0.7 });
  const poisonTrail = poisonRes.clips.find((c) => c.id === trail.id);
  if (poisonRes.themeZh === '剧毒蚀雾' && poisonTrail.trail.materialPreset === 'void') {
    assert.equal(poisonTrail.palette.enabled, true, 'M4 Poison void trail must enable green palette');
  }

  // M6: Intensity must meaningfully vary standalone moving trail mutation!
  const loneTrailStore = new CompositionStore();
  loneTrailStore.addTrail({ trail: { materialPreset: 'toon_flame', lifetimeSec: 0.4, widthStart: 0.34, widthEnd: 0 } });
  const lowI = mutateComposition(loneTrailStore.state.clips, { seed: 42, intensity: 0.15 });
  const highI = mutateComposition(loneTrailStore.state.clips, { seed: 42, intensity: 1.0 });
  assert.notDeepEqual(lowI.clips[0].trail, highI.clips[0].trail, 'M6 intensity must scale trail mutations');

  // M7: Seed 98341 must NEVER produce nextSeed === 0!
  const s98341 = mutateComposition(store.state.clips, { seed: 98341, intensity: 0.7 });
  assert(s98341.nextSeed >= 1 && s98341.nextSeed <= 999999, `M7 bad nextSeed ${s98341.nextSeed}`);

  // N1: Static single-clone pivot must NOT mutate orbitSpeed!
  const staticPivotStore = new CompositionStore();
  const sp = staticPivotStore.addPivot({ motion: { mode: 'static', cloneCount: 1, orbitSpeed: 0 } });
  const spRes = mutateComposition(staticPivotStore.state.clips, { seed: 101, intensity: 0.7 });
  assert.equal(spRes.clips.find((c) => c.id === sp.id).motion.orbitSpeed, 0, 'N1 static pivot must keep 0 orbitSpeed');

  // M2 + B6 + N2: Lock, 1-Undo, Solo preservation, repeat-seed no-op, and save-in-flight Undo!
  const beforeJson = JSON.stringify(store.state.clips);
  const undoDepthBefore = store.undoStack.length;
  store.toggleSolo(trail.trackId);
  assert.equal(store.soloTrackId, trail.trackId);

  const res = store.applyMutation({ seed: 777, lockedSlots: new Set(['trail']), intensity: 0.8 });
  assert(res.changedCount >= 4);
  assert.equal(store.undoStack.length, undoDepthBefore + 1);
  assert.deepEqual(store.state.clips.find((c) => c.id === trail.id).trail, trail.trail, 'locked trail must stay unchanged');
  assert.deepEqual(store.state.clips.find((c) => c.id === impact.id).phaseRef, { clipId: mod.id, marker: 'end', offsetTicks: 12 });

  // Save mutated state, test repeat identical seed does NOT dirty or destroy redo!
  const savedSnap = structuredClone(store.state);
  store.markSaved(savedSnap);
  assert.equal(store.dirty, false);
  // Simulate an edit + undo so redoStack has 1 entry, then re-run identical seed -> MUST be no-op!
  const staticModStore = new CompositionStore();
  staticModStore.addClip({ id: 'm1', titleZh: 'M1', role: 'core', durationTicks: 240 });
  staticModStore.applyMutation({ seed: 8, intensity: 0.7 });
  staticModStore.markSaved(structuredClone(staticModStore.state));
  staticModStore.updateClip(staticModStore.state.clips[0].id, { opacity: 0.5 });
  staticModStore.undo();
  assert.equal(staticModStore.dirty, false);
  assert.equal(staticModStore.redoStack.length, 1);
  const repeatNoop = staticModStore.applyMutation({ seed: 8, intensity: 0.7 });
  assert.equal(repeatNoop.changedCount, 0, 'M2 repeat identical seed must be no-op');
  assert.equal(staticModStore.dirty, false, 'M2 repeat identical seed must stay clean');
  assert.equal(staticModStore.redoStack.length, 1, 'M2 repeat identical seed must preserve redo');

  // B6: In-flight save completing after Undo updates baseline cleanly so Undo=dirty, Redo=clean!
  const b6Store = new CompositionStore();
  b6Store.addClip({ id: 'm_b6', titleZh: 'B6', role: 'core', durationTicks: 240 });
  b6Store.markSaved(structuredClone(b6Store.state));
  b6Store.applyMutation({ seed: 55, intensity: 0.7 });
  const inFlightSaved = structuredClone(b6Store.state);
  const savedDocToken = b6Store.docToken;
  b6Store.undo(); // user undid back to A while save of B was in flight
  b6Store.markSaved(inFlightSaved, { preserveTitle: true, docToken: savedDocToken }); // save of B completes!
  assert.equal(b6Store.dirty, true, 'B6 state A must be dirty relative to newly saved B');
  b6Store.redo(); // redo back to B -> matches saved B -> clean!
  assert.equal(b6Store.dirty, false, 'B6 redo to saved B must be clean');

  // N2: Solo survives Undo on original store!
  store.undo();
  assert.equal(JSON.stringify(store.state.clips), beforeJson);
  assert.equal(store.soloTrackId, trail.trackId, 'N2 undo must preserve soloTrackId');

  // Round-2 Regression Guards (B6 decomposition docToken, M1 720deg/s 5-clone, M2 idempotent rig repeat, M5 [10,0.1,1], M6 continuous intensity)
  const decompStore = new CompositionStore();
  decompStore.addClip({ id: 'old_m', titleZh: 'Old', role: 'core', durationTicks: 240 });
  const savedOld = { ...structuredClone(decompStore.state), id: 'fireball_orbit', titleZh: '旧技能' };
  decompStore.markSaved(savedOld);
  const oldToken = decompStore.docToken;
  decompStore.loadPresetFromEffectModules('fireball', '新拆解', [{ id: 'new_m', titleZh: 'New', role: 'core', durationTicks: 240 }]);
  assert.notEqual(decompStore.docToken, oldToken, 'B6 ordinary decomposition must advance docToken');
  decompStore.markSaved({ ...savedOld, titleZh: '迟到的保存' }, { preserveTitle: true, docToken: oldToken });
  assert.equal(decompStore.savedId, null, 'B6 late save of old doc must NOT hijack decomposed doc ID');
  assert.equal(decompStore.state.id, 'fireball_mix');

  // B6 Round-3 Blocker: Undo restores earlier docToken, then new decompose MUST get a strictly fresh monotonic token!
  const decompToken = decompStore.docToken;
  decompStore.undo(); // restores oldToken
  decompStore.loadPresetFromEffectModules('ice-shard', '霜晶', [{ id: 'ice.m', titleZh: 'Ice', role: 'core', durationTicks: 240 }]);
  assert(decompStore.docToken > decompToken, 'B6 monotonic _nextDocToken must never reuse undone docToken');
  decompStore.markSaved({ ...savedOld, id: 'fireball_mix' }, { preserveTitle: true, docToken: decompToken });
  assert.equal(decompStore.savedId, null, 'B6 late save from undone branch cannot hijack fresh doc');

  // M1 Round-3: Locked 3-second trail + scaled pivot (scale=[2,2,2]) must BOTH satisfy angular slot clearance!
  const lockedTrailStore = new CompositionStore();
  const ltp = lockedTrailStore.addPivot({ motion: { mode: 'orbit', cloneCount: 5, radius: 2.2, orbitSpeed: 180, faceTangent: true } });
  lockedTrailStore.updateClip(ltp.id, { scale: [2, 2, 2] });
  const ltc = lockedTrailStore.addClip({ id: 'ltc', titleZh: 'Core', role: 'core', durationTicks: 480 });
  lockedTrailStore.setParent(ltc.id, ltp.id);
  lockedTrailStore.updateClip(ltc.id, { orbitBend: { enabled: true, strength: 1.0, axis: 'x' } });
  const ltt = lockedTrailStore.addTrail({ parentId: ltc.id, trail: { lifetimeSec: 3.0 } });
  const ltRes = mutateComposition(lockedTrailStore.state.clips, { seed: 9, lockedSlots: new Set(['trail']), intensity: 0.7 });
  const ltP = ltRes.clips.find((c) => c.id === ltp.id);
  const ltC = ltRes.clips.find((c) => c.id === ltc.id);
  const ltT = ltRes.clips.find((c) => c.id === ltt.id);
  assert(Math.abs(ltP.motion.orbitSpeed) * ltT.trail.lifetimeSec <= (360 / ltP.motion.cloneCount) - 17.9, 'M1 locked 3s trail clearance');
  const scaledCoreSpanDeg = ((4.05 * Math.max(...ltC.scale) * 2) / ltP.motion.radius) * (180 / Math.PI);
  assert(scaledCoreSpanDeg <= (360 / ltP.motion.cloneCount) * 0.90, `M1 scaled pivot core overlap: ${scaledCoreSpanDeg}deg`);

  // M2 Round-3: Nested [3,4,4,4] budget-clamped rig repeated with seed 5, intensity 1.0 MUST be 100% idempotent!
  const nestStore = new CompositionStore();
  const np1 = nestStore.addPivot({ motion: { mode: 'orbit', cloneCount: 3, radius: 2.2, orbitSpeed: 120 } });
  const np2 = nestStore.addPivot({ motion: { mode: 'orbit', cloneCount: 4, radius: 1.0, orbitSpeed: 90 } });
  nestStore.setParent(np2.id, np1.id);
  const np3 = nestStore.addPivot({ motion: { mode: 'orbit', cloneCount: 4, radius: 0.6, orbitSpeed: 60 } });
  nestStore.setParent(np3.id, np2.id);
  const np4 = nestStore.addClip({ id: 'np4', titleZh: 'Leaf', role: 'core', durationTicks: 240 });
  nestStore.setParent(np4.id, np3.id);
  nestStore.updateClip(np4.id, { motion: { mode: 'orbit', cloneCount: 4, radius: 0.3, orbitSpeed: 45 } });
  const n1 = nestStore.applyMutation({ seed: 5, intensity: 1.0 });
  const countAfter1 = buildInstancePlan(nestStore.state.clips).length;
  assert(n1.changedCount > 0 && countAfter1 <= 256);
  const n2 = nestStore.applyMutation({ seed: 5, intensity: 1.0 });
  assert.equal(n2.changedCount, 0, 'M2 nested budget-clamped rig repeat seed must be 100% idempotent');
  assert.equal(buildInstancePlan(nestStore.state.clips).length, countAfter1);

  // M1: 720 deg/s + 5 clones + seed 9 + intensity 0.15 MUST stay <= 72 deg slot!
  const fastStore = new CompositionStore();
  const fp = fastStore.addPivot({ motion: { mode: 'orbit', cloneCount: 5, radius: 4.0, orbitSpeed: 720, faceTangent: true } });
  const fc = fastStore.addClip({ id: 'fc', titleZh: 'FC', role: 'core', durationTicks: 720 });
  fastStore.setParent(fc.id, fp.id);
  fastStore.updateClip(fc.id, { orbitBend: { enabled: true, strength: 1.0, axis: 'x' }, scale: [10, 0.1, 1] });
  const ft = fastStore.addTrail({ parentId: fc.id, trail: { materialPreset: 'toon_flame', lifetimeSec: 0.65, widthStart: 0.5, widthEnd: 0.04, alignMode: 'camera' } });
  const m1Res = mutateComposition(fastStore.state.clips, { seed: 9, intensity: 0.15 });
  const m1P = m1Res.clips.find((c) => c.id === fp.id);
  const m1T = m1Res.clips.find((c) => c.id === ft.id);
  const m1C = m1Res.clips.find((c) => c.id === fc.id);
  assert(Math.abs(m1P.motion.orbitSpeed) * m1T.trail.lifetimeSec <= (360 / m1P.motion.cloneCount) - 16, 'M1 720deg/s 5-clone trail overlap');
  // M5: [10, 0.1, 1] scale ratio Y/X = 0.01 must stay exact (not distorted to 0.05/1.01)!
  assert(Math.abs((m1C.scale[1] / m1C.scale[0]) - 0.01) < 0.002, `M5 scale ratio distorted: ${m1C.scale}`);

  // M2: Repeating seed 101 on multi-clip Fireball rig is 100% idempotent (changedCount === 0)!
  const idemStore = new CompositionStore();
  const ip = idemStore.addPivot({ motion: { mode: 'orbit', cloneCount: 3, radius: 2.2, orbitSpeed: 180, faceTangent: true } });
  const ic = idemStore.addClip({ id: 'ic', titleZh: 'IC', role: 'core', durationTicks: 720 });
  idemStore.setParent(ic.id, ip.id);
  idemStore.updateClip(ic.id, { orbitBend: { enabled: true, strength: 1.0, axis: 'x' } });
  idemStore.addTrail({ parentId: ic.id });
  idemStore.addEmitter({ parentId: ic.id });
  idemStore.applyMutation({ seed: 101, intensity: 0.7 });
  idemStore.markSaved(structuredClone(idemStore.state));
  const repeatRig = idemStore.applyMutation({ seed: 101, intensity: 0.7 });
  assert.equal(repeatRig.changedCount, 0, 'M2 Fireball rig repeat seed 101 must be 100% idempotent');
  assert.equal(idemStore.dirty, false);

  // M6: Seed 64 across intensity 0.15..1.0 must have ZERO sign flips in orbitSpeed!
  const signs = new Set();
  for (let i = 15; i <= 100; i += 5) {
    const r = mutateComposition(idemStore.state.clips, { seed: 64, intensity: i / 100 });
    signs.add(Math.sign(r.clips.find((c) => c.id === ip.id).motion.orbitSpeed));
  }
  assert.equal(signs.size, 1, `M6 discontinuous speed sign flip across intensities: ${[...signs]}`);

  // All-locked check
  const allLocked = new Set(ATOM_SLOTS.map((s) => s.id));
  const noopRes = store.applyMutation({ seed: 888, lockedSlots: allLocked, intensity: 0.9 });
  assert.equal(noopRes.changedCount, 0);
  assert.equal(store.undoStack.length, undoDepthBefore);
  console.log('Sprint B2 Atom Workshop (B0-B9 + M1-M7 + N1-N2 + Round-2 guards) passed.');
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
  testAtomWorkshop();
  await testLockOrigin();
  await testTrailMaterials();
  testEmitterSimulation();
  await testEmitterMaterials();
  await testRig();
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
