import { buildExportPlan, evaluateLocalMotionTransform, instanceChain } from '../composer/motionEvaluator.js';
import { computeCompositionDurationTicks, resolveClipTimings } from '../composer/timelineEvaluator.js';
import { normalizeOrbitBend, normalizePalette } from '../composer/palettePresets.js';
import { createTrailSampler, trailChain } from '../composer/trailSimulator.js';
import { buildTrailGodotShader } from '../composer/trailMaterials.js';
import { createParticleSimulator } from '../composer/particleSimulator.js';
import { buildEmitterGodotShader, createEmitterGeometry } from '../composer/emitterMaterials.js';
import { upgradeGodotShaderSource } from './glslToGdshader.js';
import { createEmission } from './emittedFiles.js';
import { uint8ToBase64 } from './pngEncoder.js';

/**
 * BinaryLinker + Composite Godot 4.8 Compiler.
 *
 * Links an arbitrary multi-track CompositionRecipe (multiple modules from different
 * 00GameDevs effects placed at any [startTick, endTick) with independent transforms & tints)
 * into a single deduplicated, zero-conflict Godot 4.8 `.tscn` + `vfx_driver.gd` + `vfx_bundle.bin`!
 *
 * Key guarantees:
 * - Same module used 3x -> geometry, shaders, textures, and animation frames are stored ONLY ONCE!
 * - Each Clip gets its own `Clip_N` Node3D root with independent [startTick, endTick), TRS,
 *   `u__root_world`, `u__vfx_tint`, `u__vfx_opacity`, `u__vfx_emission`, and `resource_local_to_scene = true`.
 * - Single 240Hz master clock (`seek_tick(tick)` + backwards-compatible `seek(seconds)`).
 */

function f(n) {
  if (!Number.isFinite(n)) return '0';
  return Number(n.toFixed(6)).toString();
}

// Godot 4 `.tscn` VariantParser parses bare `1` as TYPE_INT, which ShaderMaterial silently ignores
// for `uniform float`! Always emit a decimal point for float shader_parameters.
function ff(n) {
  if (!Number.isFinite(n)) return '0.0';
  const clamped = Math.max(-1e12, Math.min(1e12, n));
  const s = clamped.toFixed(6).replace(/\.?0+$/, '').replace(/^-0$/, '0');
  return s.includes('.') ? s : `${s}.0`;
}

function simpleHash(strOrBytes) {
  let h = 2166136261 >>> 0;
  if (typeof strOrBytes === 'string') {
    for (let i = 0; i < strOrBytes.length; i++) {
      h ^= strOrBytes.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  } else {
    for (let i = 0; i < strOrBytes.length; i++) {
      h ^= strOrBytes[i];
      h = Math.imul(h, 16777619);
    }
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function quatToBasis(q) {
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const wx = w * x, wy = w * y, wz = w * z;
  return [
    1 - 2 * (yy + zz), 2 * (xy - wz),     2 * (xz + wy),
    2 * (xy + wz),     1 - 2 * (xx + zz), 2 * (yz - wx),
    2 * (xz - wy),     2 * (yz + wx),     1 - 2 * (xx + yy),
  ];
}

function makeTransform3DFromFrame(frame) {
  const b = quatToBasis(frame.quat);
  const [sx, sy, sz] = frame.scale;
  const [px, py, pz] = frame.pos;
  const c = [
    b[0] * sx, b[1] * sy, b[2] * sz,
    b[3] * sx, b[4] * sy, b[5] * sz,
    b[6] * sx, b[7] * sy, b[8] * sz,
  ];
  return `Transform3D(${c.map(f).join(', ')}, ${f(px)}, ${f(py)}, ${f(pz)})`;
}

function makeClipTransform3D(clip) {
  const e = evaluateLocalMotionTransform(clip, clip.slotIndex, 0).elements;
  return `Transform3D(${[0, 4, 8, 1, 5, 9, 2, 6, 10, 12, 13, 14].map((i) => f(e[i])).join(', ')})`;
}

function hexToSrgbVec(hex) {
  const h = String(hex || '#ffffff').replace('#', '');
  if (h.length !== 6) return [1, 1, 1];
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
}

function formatGodotUniformParam(uVal) {
  if (!uVal) return null;
  switch (uVal.kind) {
    case 'float': return ff(uVal.v);
    case 'bool': return uVal.v ? 'true' : 'false';
    case 'vec2': return `Vector2(${f(uVal.v[0])}, ${f(uVal.v[1])})`;
    case 'vec3': return `Vector3(${f(uVal.v[0])}, ${f(uVal.v[1])}, ${f(uVal.v[2])})`;
    case 'vec4': return `Vector4(${f(uVal.v[0])}, ${f(uVal.v[1])}, ${f(uVal.v[2])}, ${f(uVal.v[3])})`;
    case 'color': {
      const linToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055);
      return `Color(${f(linToSrgb(uVal.v[0]))}, ${f(linToSrgb(uVal.v[1]))}, ${f(linToSrgb(uVal.v[2]))}, 1)`;
    }
    case 'mat4': {
      const m = uVal.v;
      return `Projection(Vector4(${f(m[0])}, ${f(m[1])}, ${f(m[2])}, ${f(m[3])}), Vector4(${f(m[4])}, ${f(m[5])}, ${f(m[6])}, ${f(m[7])}), Vector4(${f(m[8])}, ${f(m[9])}, ${f(m[10])}, ${f(m[11])}), Vector4(${f(m[12])}, ${f(m[13])}, ${f(m[14])}, ${f(m[15])}))`;
    }
    default: return null;
  }
}

class BinaryLinker {
  constructor() {
    this.chunks = [];
    this.byteLength = 0;
    this.dedup = new Map(); // contentHash:byteLength -> relocated BufferView
  }

  intern(srcBytes, desc) {
    if (!desc) return null;
    const slice = srcBytes.subarray(desc.offset, desc.offset + desc.byteLength);
    const key = `${simpleHash(slice)}:${desc.byteLength}:${desc.count}`;
    if (this.dedup.has(key)) return this.dedup.get(key);

    const rem = this.byteLength % 4;
    if (rem !== 0) {
      const pad = 4 - rem;
      this.chunks.push(new Uint8Array(pad));
      this.byteLength += pad;
    }
    const view = { offset: this.byteLength, count: desc.count, byteLength: desc.byteLength };
    this.chunks.push(slice);
    this.byteLength += slice.byteLength;
    this.dedup.set(key, view);
    return view;
  }

  internArray(values) {
    const bytes = new Uint8Array(values.buffer, values.byteOffset, values.byteLength);
    return this.intern(bytes, { offset: 0, byteLength: bytes.length, count: values.length });
  }

  toUint8Array() {
    const out = new Uint8Array(this.byteLength);
    let p = 0;
    for (const c of this.chunks) {
      out.set(c, p);
      p += c.byteLength;
    }
    return out;
  }
}

function relocateNodeWithLinker(node, srcBytes, linker) {
  const copy = JSON.parse(JSON.stringify(node));
  delete copy.threeMaterial; // not needed in Godot manifest
  if (copy.transformTrack) copy.transformTrack = linker.intern(srcBytes, copy.transformTrack);
  if (copy.lightTrack) copy.lightTrack = linker.intern(srcBytes, copy.lightTrack);
  if (copy.animatedUniformTracks) {
    for (const tr of copy.animatedUniformTracks) tr.buf = linker.intern(srcBytes, tr.buf);
  }
  if (copy.meshData) {
    const md = copy.meshData;
    for (const k of ['position', 'normal', 'uv', 'uv2', 'color', 'indices', 'dynamicPosFrames', 'dynamicColorFrames']) {
      if (md[k]) md[k] = linker.intern(srcBytes, md[k]);
    }
    if (md.custom) md.custom = md.custom.map((ch) => (ch ? linker.intern(srcBytes, ch) : null));
    if (md.vtxAttrTex?.buf) md.vtxAttrTex.buf = linker.intern(srcBytes, md.vtxAttrTex.buf);
  }
  if (copy.instancing) {
    const inst = copy.instancing;
    if (inst.counts) inst.counts = linker.intern(srcBytes, inst.counts);
    if (inst.transforms?.buf) inst.transforms.buf = linker.intern(srcBytes, inst.transforms.buf);
    if (inst.colors?.buf) inst.colors.buf = linker.intern(srcBytes, inst.colors.buf);
    if (inst.attrTex?.buf) inst.attrTex.buf = linker.intern(srcBytes, inst.attrTex.buf);
  }
  return copy;
}

function linkEmitter(linker, plan, path, timings, duration, rootName, shader) {
  const sim = createParticleSimulator(instanceChain(plan, path), timings);
  const { counts, offsets, transforms, colors, steps, motion, appearance, ...baked } = sim.bake(duration);
  baked.steps = linker.internArray(steps);
  baked.motion = linker.internArray(motion);
  baked.appearance = linker.internArray(appearance);
  const geometry = createEmitterGeometry(sim.config.renderKind);
  const { position, normal, uv } = geometry.attributes;
  const meshData = {
    vertexCount: position.count, primitive: 'triangles',
    position: linker.internArray(position.array), normal: linker.internArray(normal.array),
    uv: linker.internArray(uv.array), indices: linker.internArray(Uint32Array.from(geometry.index.array)),
  };
  geometry.dispose();
  return {
    name: `Emitter_${rootName}`, kind: 'multimesh', sourceKind: 'emitter', worldSpace: sim.config.space === 'world',
    shaderFile: shader.filePath, meshData, baked,
    instancing: {
      maxInstances: sim.config.maxParticles, counts: linker.internArray(counts), offsets: linker.internArray(offsets),
      transforms: { dynamic: true, buf: linker.internArray(transforms) },
      colors: { dynamic: true, buf: linker.internArray(colors) },
    },
  };
}

function buildCompositeDriverScript() {
  return `@tool
extends Node3D

## Composite Multi-Clip VFX Driver (240Hz Integer Tick Master Clock)
## Generated by 00GameDevs -> Godot 4.8 Modular VFX Compiler.

const TICK_RATE: float = 240.0

@export var playing: bool = true
@export var loop: bool = true
@export_range(0.05, 4.0, 0.05) var playback_speed: float = 1.0
@export_range(0.0, 20.0, 0.01) var seek_time: float = 0.0:
	set(value):
		seek_time = value
		if _initialized:
			seek(seek_time)

var _initialized: bool = false
var _elapsed: float = 0.0
var _manifest: Dictionary = {}
var _bundle: PackedByteArray = PackedByteArray()
var _duration_ticks: int = 240
var _duration: float = 1.0
var _clips: Array = []

func _ready() -> void:
	_load_and_build()
	seek(seek_time)

func play() -> void:
	playing = true

func stop() -> void:
	playing = false

func reset() -> void:
	_elapsed = 0.0
	seek(0.0)

func seek(seconds: float) -> void:
	_elapsed = maxf(0.0, seconds)
	seek_tick(roundi(_elapsed * TICK_RATE))

func _vec(v: Array) -> Vector3:
	return Vector3(float(v[0]), float(v[1]), float(v[2]))

# Mirror motionEvaluator.js. Motion uses continuous clip age, independent of payload looping.
func _local_motion(clip: Dictionary, t: float) -> Transform3D:
	var m: Dictionary = clip["motion"]
	var mode: String = str(m["mode"])
	var n: int = clampi(roundi(float(m["cloneCount"])), 1, 12)
	var orbital: bool = mode == "orbit" or mode == "spiral"
	var omega: float = float(m["orbitSpeed"]) if orbital else 0.0
	var radius: float = float(m["radius"]) if orbital or n > 1 else 0.0
	var theta: float = deg_to_rad(float(m["startAngle"]) + 360.0 * float(clip["slotIndex"]) / float(n) + omega * t)
	var tilt: Array = m["tilt"]
	var q: Basis = Basis(Vector3.RIGHT, deg_to_rad(float(tilt[0]))) * Basis(Vector3.BACK, deg_to_rad(float(tilt[1])))
	var bob: float = float(m["bobAmp"]) * sin(TAU * float(m["bobFreq"]) * t)
	var rise: float = float(m["riseSpeed"]) * t if mode == "spiral" else 0.0
	var displacement: Vector3 = q * Vector3(radius * cos(theta), bob + rise, -radius * sin(theta))
	if mode == "linear":
		displacement += _vec(m["linearVel"]) * t
	var facing: Basis = Basis.IDENTITY
	if bool(m["faceTangent"]) and radius > 0.0001:
		var direction: float = -1.0 if omega < 0.0 else 1.0
		var x: Vector3 = direction * (q * Vector3(-sin(theta), 0.0, -cos(theta)))
		var y: Vector3 = q * Vector3.UP
		facing = Basis(x, y, x.cross(y))
	var base: Basis = Basis.from_euler(_vec(clip["rotation"]) * (PI / 180.0), EULER_ORDER_YXZ)
	var spin: Basis = Basis.from_euler(_vec(m["selfSpin"]) * (t * PI / 180.0), EULER_ORDER_YXZ)
	var origin: Vector3 = _vec(clip["offset"]) + base * displacement
	return Transform3D(base * facing * spin, origin).scaled_local(_vec(clip["scale"]))

func _orbit_slot_tangent_world(clip: Dictionary, t: float, parent_world: Transform3D) -> Dictionary:
	var m: Dictionary = clip["motion"]
	var mode: String = str(m["mode"])
	var n: int = clampi(roundi(float(m["cloneCount"])), 1, 12)
	var orbital: bool = mode == "orbit" or mode == "spiral"
	var omega: float = float(m["orbitSpeed"]) if orbital else 0.0
	var radius: float = float(m["radius"]) if orbital or n > 1 else 0.0
	if radius <= 0.05:
		return {}
	var theta: float = deg_to_rad(float(m["startAngle"]) + 360.0 * float(clip["slotIndex"]) / float(n) + omega * t)
	var c: float = cos(theta)
	var s: float = sin(theta)
	var direction: float = -1.0 if omega < 0.0 else 1.0
	var tilt: Array = m["tilt"]
	var plane: Basis = Basis(Vector3.RIGHT, deg_to_rad(float(tilt[0]))) * Basis(Vector3.BACK, deg_to_rad(float(tilt[1])))
	var bob: float = float(m["bobAmp"]) * sin(TAU * float(m["bobFreq"]) * t)
	var rise: float = float(m["riseSpeed"]) * t if mode == "spiral" else 0.0
	var center: Vector3 = plane * Vector3(0.0, bob + rise, 0.0)
	if mode == "linear":
		center += _vec(m["linearVel"]) * t
	var base_b: Basis = Basis.from_euler(_vec(clip["rotation"]) * (PI / 180.0), EULER_ORDER_YXZ)
	var local_frame: Transform3D = Transform3D(base_b * plane, _vec(clip["offset"]) + base_b * center)
	var world_frame: Transform3D = parent_world * local_frame
	var slot_pos: Vector3 = world_frame * Vector3(radius * c, 0.0, -radius * s)
	var dir_basis: Basis = world_frame.basis
	var radial_w: Vector3 = dir_basis * Vector3(c, 0.0, -s)
	var eff_radius: float = radius * maxf(0.05, radial_w.length())
	var x_axis: Vector3 = (dir_basis * Vector3(-s * direction, 0.0, -c * direction)).normalized()
	var y_raw: Vector3 = (dir_basis * Vector3.UP).normalized()
	var z_axis: Vector3 = x_axis.cross(y_raw).normalized()
	var y_axis: Vector3 = z_axis.cross(x_axis).normalized()
	var orbit_world: Transform3D = Transform3D(Basis(x_axis, y_axis, z_axis), slot_pos)
	return {
		"orbit_world": orbit_world,
		"orbit_inv": orbit_world.affine_inverse(),
		"radius": eff_radius,
		"sign_omega": direction,
	}

func seek_tick(tick: int) -> void:
	if not _initialized:
		return
	var orbit_ctx_by_path: Dictionary = {}
	var fading_local: Array[Node3D] = []
	var self_world: Transform3D = global_transform if is_inside_tree() else Transform3D.IDENTITY
	for clip: Dictionary in _clips:
		var root_node: Node3D = clip["root"]
		var start_t: int = int(clip["startTick"])
		var end_t: int = int(clip["endTick"])
		var clip_age_sec: float = float(tick - start_t) / TICK_RATE
		root_node.transform = _local_motion(clip, clip_age_sec)
		var parent_path: Variant = clip["parentPath"]
		var parent_node: Node3D = root_node.get_parent_node_3d()
		var parent_world: Transform3D = (parent_node.global_transform if parent_node != null and parent_node.is_inside_tree() else self_world)
		var own_orbit: Dictionary = _orbit_slot_tangent_world(clip, clip_age_sec, parent_world)
		var inherited_orbit: Dictionary = own_orbit
		if inherited_orbit.is_empty() and parent_path != null and orbit_ctx_by_path.has(str(parent_path)):
			inherited_orbit = orbit_ctx_by_path[str(parent_path)]
		if not inherited_orbit.is_empty():
			orbit_ctx_by_path[str(clip["path"])] = inherited_orbit

		# The logical anchor follows its parent, the root-level mesh outlives it.
		if clip["kind"] == "trail":
			_apply_trail(clip, tick, clip_age_sec)
		elif clip["kind"] == "emitter":
			if _apply_emitter(clip, tick) and clip["emitter"]["space"] == "local":
				fading_local.append(root_node)
		var parent_active: bool = parent_path == null or (parent_node != null and parent_node.visible)
		var in_t: int = int(clip["inTick"])
		var out_t: int = int(clip["outTick"])
		var span: float = maxf(1.0, float(out_t - in_t))
		var speed: float = maxf(0.05, float(clip["speed"]))
		var age_ticks: float = float(tick - start_t) * speed
		var mode: String = str(clip["loopMode"])
		root_node.visible = parent_active and tick >= start_t and tick < end_t and (mode != "once" or age_ticks < span)
		if not root_node.visible:
			if clip["kind"] == "module":
				for st: Dictionary in clip["states"]:
					var payload: Node3D = st["node"]
					payload.visible = false
			continue
		var local_tick: float = 0.0
		match mode:
			"once":
				local_tick = age_ticks
			"hold":
				local_tick = minf(age_ticks, span - 1.0)
			_:
				local_tick = fposmod(age_ticks, span)
		if clip["kind"] == "module":
			_apply_clip_time(clip, (float(in_t) + local_tick) / TICK_RATE, inherited_orbit)

	# Keep the transform chain for local fades without reactivating expired payloads.
	for anchor: Node3D in fading_local:
		var ancestor: Node3D = anchor
		while ancestor != self and not ancestor.visible:
			ancestor.visible = true
			ancestor = ancestor.get_parent_node_3d()

func _process(delta: float) -> void:
	if not _initialized:
		return
	if playing:
		_elapsed += delta * playback_speed
		if loop and _duration > 0.0001:
			_elapsed = fmod(_elapsed, _duration)
		elif _elapsed > _duration:
			_elapsed = _duration
			playing = false
		seek_tick(roundi(_elapsed * TICK_RATE))

func _get_base_dir() -> String:
	var script_res: Resource = get_script()
	if script_res and script_res.resource_path != "":
		return script_res.resource_path.get_base_dir()
	if scene_file_path != "":
		return scene_file_path.get_base_dir()
	return "."

func _load_and_build() -> void:
	var base_dir: String = _get_base_dir()
	var manifest_path: String = base_dir.path_join("data/vfx_manifest.json")
	var bundle_path: String = base_dir.path_join("data/vfx_bundle.bin")
	if not FileAccess.file_exists(manifest_path) or not FileAccess.file_exists(bundle_path):
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(manifest_path))
	if typeof(parsed) != TYPE_DICTIONARY:
		return

	_manifest = parsed
	_bundle = FileAccess.get_file_as_bytes(bundle_path)
	_duration_ticks = int(_manifest.get("durationTicks", 240))
	_duration = float(_duration_ticks) / TICK_RATE
	loop = str(_manifest.get("loopMode", "loop")) == "loop"
	_clips.clear()

	var loaded_textures: Dictionary = {}
	for cd: Dictionary in _manifest.get("clips", []):
		var clip_root: Node3D = get_node_or_null(NodePath(str(cd["rootPath"]))) as Node3D
		if clip_root == null:
			continue
		var states: Array = []
		for nd: Dictionary in cd.get("nodes", []):
			var target_parent: Node = self if nd["kind"] == "trail" or bool(nd.get("worldSpace", false)) else clip_root
			var target: Node = target_parent.get_node_or_null(NodePath(str(nd["name"])))
			if target == null:
				continue
			var st: Dictionary = {
				"meta": nd,
				"node": target,
				"mat": null,
				"inst_attr_img": null,
				"inst_attr_tex": null,
				"dyn_arrays": null,
			}
			if nd["kind"] == "trail" and target is MeshInstance3D:
				var baked: Dictionary = nd["baked"]
				target.mesh = ArrayMesh.new()
				target.transform = Transform3D.IDENTITY
				st["mat"] = target.material_override as ShaderMaterial
				st["points"] = _read_f32(baked["points"])
				st["grid"] = _read_u32(baked["grid"])
				st["frames"] = _read_u32(baked["frames"])
			elif nd["kind"] == "mesh" or nd["kind"] == "multimesh":
				var mesh: ArrayMesh = _build_array_mesh(nd["meshData"])
				if target is MeshInstance3D:
					target.mesh = mesh
					state_mat_setup(target, st, nd, base_dir, loaded_textures)
					if nd["meshData"].get("dynamicPosFrames", null) != null or nd["meshData"].get("dynamicColorFrames", null) != null:
						st["dyn_arrays"] = _extract_base_arrays(nd["meshData"])
				elif target is MultiMeshInstance3D:
					var inst_info: Dictionary = nd["instancing"]
					var mm: MultiMesh = MultiMesh.new()
					mm.transform_format = MultiMesh.TRANSFORM_3D
					mm.use_colors = inst_info.get("colors", null) != null
					mm.use_custom_data = false
					mm.mesh = mesh
					mm.instance_count = int(inst_info["maxInstances"])
					mm.visible_instance_count = int(inst_info["maxInstances"])
					target.multimesh = mm
					state_mat_setup(target, st, nd, base_dir, loaded_textures)
					if cd["kind"] == "emitter":
						target.transform = Transform3D.IDENTITY
						var buffer: PackedFloat32Array = PackedFloat32Array()
						buffer.resize(mm.instance_count * 16)
						st["buffer"] = buffer
						st["counts"] = _read_u32(inst_info["counts"])
						st["offsets"] = _read_u32(inst_info["offsets"])
						st["steps"] = _read_u32(nd["baked"]["steps"])
						st["appearance"] = _read_f32(nd["baked"]["appearance"])

					if bool(inst_info.get("identityTransforms", false)):
						for i: int in range(mm.instance_count):
							mm.set_instance_transform(i, Transform3D.IDENTITY)
					elif inst_info.get("transforms", null) != null and not bool(inst_info["transforms"]["dynamic"]):
						_apply_multimesh_transforms(mm, inst_info["transforms"]["buf"], 0, mm.instance_count)
					if inst_info.get("colors", null) != null and not bool(inst_info["colors"]["dynamic"]):
						_apply_multimesh_colors(mm, inst_info["colors"]["buf"], 0, mm.instance_count)
					if inst_info.get("attrTex", null) != null:
						var at: Dictionary = inst_info["attrTex"]
						var w: int = int(at["width"])
						var h: int = int(at["height"])
						var img: Image = Image.create_empty(w, h, false, Image.FORMAT_RGBAF)
						var tex: ImageTexture = ImageTexture.create_from_image(img)
						st["inst_attr_img"] = img
						st["inst_attr_tex"] = tex
						if st["mat"] is ShaderMaterial:
							st["mat"].set_shader_parameter("u__inst_attr", tex)
						if not bool(at["dynamic"]):
							_upload_rgba32f_frame(img, tex, at["buf"], 0, w * h * 4)

				if nd["meshData"].get("vtxAttrTex", null) != null and st["mat"] is ShaderMaterial:
					var vt: Dictionary = nd["meshData"]["vtxAttrTex"]
					var vw: int = int(vt["width"])
					var vh: int = int(vt["height"])
					var vimg: Image = Image.create_empty(vw, vh, false, Image.FORMAT_RGBAF)
					var vtex: ImageTexture = ImageTexture.create_from_image(vimg)
					_upload_rgba32f_frame(vimg, vtex, vt["buf"], 0, vw * vh * 4)
					st["mat"].set_shader_parameter("u__vtx_attr", vtex)
			states.append(st)

		var clip_entry: Dictionary = (cd as Dictionary).duplicate()
		clip_entry["root"] = clip_root
		clip_entry["states"] = states
		_clips.append(clip_entry)
	_initialized = true

func state_mat_setup(target: GeometryInstance3D, st: Dictionary, nd: Dictionary, base_dir: String, loaded_textures: Dictionary) -> void:
	if target.material_override is ShaderMaterial:
		# Ensure each clip instance owns an isolated ShaderMaterial
		var mat: ShaderMaterial = (target.material_override as ShaderMaterial).duplicate() as ShaderMaterial
		target.material_override = mat
		st["mat"] = mat
		var tex_bindings: Dictionary = nd.get("texBindings", {})
		for u_name: String in tex_bindings.keys():
			var tex_file: String = tex_bindings[u_name]
			if not loaded_textures.has(tex_file):
				var tex_path: String = base_dir.path_join("textures").path_join(tex_file)
				var t_img: Image = Image.new()
				if t_img.load(tex_path) == OK:
					loaded_textures[tex_file] = ImageTexture.create_from_image(t_img)
			if loaded_textures.has(tex_file):
				mat.set_shader_parameter(u_name, loaded_textures[tex_file])

func _read_f32(desc: Dictionary) -> PackedFloat32Array:
	var offset: int = int(desc["offset"])
	var blen: int = int(desc["byteLength"])
	return _bundle.slice(offset, offset + blen).to_float32_array()

func _read_f32_slice(desc: Dictionary, float_offset: int, float_count: int) -> PackedFloat32Array:
	var byte_start: int = int(desc["offset"]) + float_offset * 4
	return _bundle.slice(byte_start, byte_start + float_count * 4).to_float32_array()

func _read_u32(desc: Dictionary) -> PackedInt32Array:
	var offset: int = int(desc["offset"])
	var blen: int = int(desc["byteLength"])
	return _bundle.slice(offset, offset + blen).to_int32_array()

func _apply_emitter(clip: Dictionary, tick: int) -> bool:
	var st: Dictionary = clip["states"][0]
	var baked: Dictionary = st["meta"]["baked"]
	var inst: Dictionary = st["meta"]["instancing"]
	var target: MultiMeshInstance3D = st["node"]
	var mm: MultiMesh = target.multimesh
	var age: int = tick - int(baked["startTick"])
	var lifetime: int = int(baked["lifetimeTicks"])
	var frame_step: int = int(baked["frameStep"])
	var frame: int = floori(float(age) / frame_step)
	var buffer: PackedFloat32Array = st["buffer"]
	var count: int = 0
	if age >= 0 and tick < int(baked["endTick"]) + lifetime and frame < int(baked["totalFrames"]):
		if age % frame_step == 0:
			count = int(st["counts"][frame])
			if count > 0:
				var first: int = int(st["offsets"][frame])
				var transforms: PackedFloat32Array = _read_f32_slice(inst["transforms"]["buf"], first * 12, count * 12)
				var colors: PackedFloat32Array = _read_f32_slice(inst["colors"]["buf"], first * 4, count * 4)
				for i: int in range(count):
					for j: int in range(12):
						buffer[i * 16 + j] = transforms[i * 12 + j]
					for j: int in range(4):
						buffer[i * 16 + 12 + j] = colors[i * 4 + j]
		else:
			count = _emitter_subframe(st, buffer, baked, age, lifetime)
	if count > 0:
		mm.buffer = buffer
	mm.visible_instance_count = count
	target.visible = count > 0
	return target.visible

# A motion record holds three rows of (unscaled basis, position, drift per tick)
# and the particle age. Never interpolate across a birth or a change in ordering.
func _emitter_subframe(st: Dictionary, buffer: PackedFloat32Array, baked: Dictionary, age: int, lifetime: int) -> int:
	var step_ticks: int = int(baked["stepTicks"])
	var step_index: int = floori(float(age) / step_ticks)
	var sub: int = age % step_ticks
	var steps: PackedInt32Array = st["steps"]
	if step_index < 0 or step_index + 1 >= steps.size():
		return 0
	var first: int = steps[step_index]
	var size: int = steps[step_index + 1] - first
	if size == 0:
		return 0
	var m: PackedFloat32Array = _read_f32_slice(baked["motion"], first * 16, size * 16)
	var lut: PackedFloat32Array = st["appearance"]
	var count: int = 0
	for i: int in range(0, m.size(), 16):
		var particle_age: int = int(m[i + 15]) + sub
		if particle_age >= lifetime:
			continue
		var k: int = particle_age * 5
		var s: float = lut[k + 4]
		var out: int = count * 16
		for row: int in range(3):
			var j: int = i + row * 5
			buffer[out] = m[j] * s
			buffer[out+1] = m[j+1] * s
			buffer[out+2] = m[j+2] * s
			buffer[out+3] = m[j+3] + m[j+4] * sub
			out += 4
		for j: int in range(4):
			buffer[out+j] = lut[k+j]
		count += 1
	return count

func _apply_trail(clip: Dictionary, tick: int, seconds: float) -> void:
	var st: Dictionary = clip["states"][0]
	var baked: Dictionary = st["meta"]["baked"]
	var cfg: Dictionary = clip["trail"]
	var target: MeshInstance3D = st["node"]
	var mesh: ArrayMesh = target.mesh as ArrayMesh
	var material: ShaderMaterial = st["mat"]
	material.set_shader_parameter("uTime", seconds)
	target.visible = false
	if mesh.get_surface_count() > 0:
		mesh.clear_surfaces()
	var age: int = tick - int(baked["startTick"])
	var span: int = int(baked["endTick"]) - int(baked["startTick"])
	var lifetime: int = int(baked["lifetimeTicks"])
	if span <= 0 or age <= 0 or age >= span + lifetime:
		return

	# Each frame indexes the union of grid samples for its sub-ticks. Clip
	# that slice to the exact 240 Hz window, including both moving endpoints.
	var first: int = maxi(0, age - lifetime)
	var last: int = mini(span, age)
	var frame: int = floori(float(age) / float(baked["frameStep"]))
	var frames: PackedInt32Array = st["frames"]
	var grid: PackedInt32Array = st["grid"]
	var points: PackedFloat32Array = st["points"]
	var times: PackedInt32Array = PackedInt32Array([first])
	for j: int in range(frames[frame * 2], frames[frame * 2 + 1]):
		if grid[j] > first and grid[j] < last:
			times.append(grid[j])
	times.append(last)

	var camera: bool = str(cfg["alignMode"]) == "camera"
	var width_start: float = float(cfg["widthStart"])
	var width_end: float = float(cfg["widthEnd"])
	var break_dist: float = float(baked["breakDist"])
	var verts: PackedVector3Array = PackedVector3Array()
	var normals: PackedVector3Array = PackedVector3Array()
	var uvs: PackedVector2Array = PackedVector2Array()
	var indices: PackedInt32Array = PackedInt32Array()
	verts.resize(times.size() * 2)
	normals.resize(verts.size())
	uvs.resize(verts.size())
	indices.resize((times.size() - 1) * 6)
	var count: int = 0
	var previous: Vector3 = Vector3.ZERO
	for i: int in range(times.size()):
		var t: int = times[i]
		var p: int = t * 6
		var v: int = i * 2
		var center: Vector3 = Vector3(points[p], points[p + 1], points[p + 2])
		var axis: Vector3 = Vector3(points[p + 3], points[p + 4], points[p + 5])
		var age01: float = float(age - t) / float(lifetime)
		var width: float = width_start + (width_end - width_start) * age01
		var shift: Vector3 = Vector3.ZERO if camera else axis * (width * 0.5)
		verts[v] = center - shift
		verts[v + 1] = center + shift
		normals[v] = axis
		normals[v + 1] = axis
		uvs[v] = Vector2(age01, 0.0)
		uvs[v + 1] = Vector2(age01, 1.0)
		var dx: float = center.x - previous.x
		var dy: float = center.y - previous.y
		var dz: float = center.z - previous.z
		var distance: float = sqrt(dx * dx + dy * dy + dz * dz)
		if i > 0 and distance > 0.000001 and distance <= break_dist:
			indices[count] = v - 2
			indices[count + 1] = v - 1
			indices[count + 2] = v
			indices[count + 3] = v
			indices[count + 4] = v - 1
			indices[count + 5] = v + 1
			count += 6
		previous = center
	if count == 0:
		return
	indices.resize(count)
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_TEX_UV] = uvs
	arrays[Mesh.ARRAY_INDEX] = indices
	# ArrayMesh quantizes NORMAL. Preserve the canonical f32 frame as CUSTOM0
	# for the camera shader and exact round trips in either alignment.
	arrays[Mesh.ARRAY_CUSTOM0] = normals.to_byte_array().to_float32_array()
	var flags: int = Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, flags)
	target.visible = true

func _extract_base_arrays(md: Dictionary) -> Array:
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	var vcount: int = int(md["vertexCount"])
	var pos_f: PackedFloat32Array = _read_f32(md["position"])
	var verts: PackedVector3Array = PackedVector3Array()
	verts.resize(vcount)
	for i: int in range(vcount):
		verts[i] = Vector3(pos_f[i * 3], pos_f[i * 3 + 1], pos_f[i * 3 + 2])
	arrays[Mesh.ARRAY_VERTEX] = verts
	if md.get("normal", null) != null:
		var n_f: PackedFloat32Array = _read_f32(md["normal"])
		var norms: PackedVector3Array = PackedVector3Array()
		norms.resize(vcount)
		for i: int in range(vcount):
			norms[i] = Vector3(n_f[i * 3], n_f[i * 3 + 1], n_f[i * 3 + 2])
		arrays[Mesh.ARRAY_NORMAL] = norms
	if md.get("uv", null) != null:
		var uv_f: PackedFloat32Array = _read_f32(md["uv"])
		var uvs: PackedVector2Array = PackedVector2Array()
		uvs.resize(vcount)
		for i: int in range(vcount):
			uvs[i] = Vector2(uv_f[i * 2], uv_f[i * 2 + 1])
		arrays[Mesh.ARRAY_TEX_UV] = uvs
	if md.get("uv2", null) != null:
		var uv2_f: PackedFloat32Array = _read_f32(md["uv2"])
		var uvs2: PackedVector2Array = PackedVector2Array()
		uvs2.resize(vcount)
		for i: int in range(vcount):
			uvs2[i] = Vector2(uv2_f[i * 2], uv2_f[i * 2 + 1])
		arrays[Mesh.ARRAY_TEX_UV2] = uvs2
	if md.get("color", null) != null:
		var c_f: PackedFloat32Array = _read_f32(md["color"])
		var cols: PackedColorArray = PackedColorArray()
		cols.resize(vcount)
		for i: int in range(vcount):
			cols[i] = Color(c_f[i * 4], c_f[i * 4 + 1], c_f[i * 4 + 2], c_f[i * 4 + 3])
		arrays[Mesh.ARRAY_COLOR] = cols
	if md.get("indices", null) != null:
		arrays[Mesh.ARRAY_INDEX] = _read_u32(md["indices"])
	var custom_list: Array = md.get("custom", [null, null, null, null])
	for c: int in range(4):
		if custom_list[c] != null:
			arrays[Mesh.ARRAY_CUSTOM0 + c] = _read_f32(custom_list[c])
	return arrays

func _build_array_mesh(md: Dictionary) -> ArrayMesh:
	var arrays: Array = _extract_base_arrays(md)
	var flags: int = 0
	var custom_list: Array = md.get("custom", [null, null, null, null])
	for c: int in range(4):
		if custom_list[c] != null:
			flags |= (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << (Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT + c * Mesh.ARRAY_FORMAT_CUSTOM_BITS))
	var mesh: ArrayMesh = ArrayMesh.new()
	var prim: Mesh.PrimitiveType = Mesh.PRIMITIVE_POINTS if md.get("primitive", "triangles") == "points" else Mesh.PRIMITIVE_TRIANGLES
	mesh.add_surface_from_arrays(prim, arrays, [], {}, flags)
	return mesh

func _apply_multimesh_transforms(mm: MultiMesh, buf_desc: Dictionary, frame_idx: int, count: int) -> void:
	var floats: PackedFloat32Array = _read_f32_slice(buf_desc, frame_idx * count * 12, count * 12)
	for i: int in range(count):
		var o: int = i * 12
		var b: Basis = Basis(
			Vector3(floats[o + 0], floats[o + 4], floats[o + 8]),
			Vector3(floats[o + 1], floats[o + 5], floats[o + 9]),
			Vector3(floats[o + 2], floats[o + 6], floats[o + 10])
		)
		mm.set_instance_transform(i, Transform3D(b, Vector3(floats[o + 3], floats[o + 7], floats[o + 11])))

func _apply_multimesh_colors(mm: MultiMesh, buf_desc: Dictionary, frame_idx: int, count: int) -> void:
	var floats: PackedFloat32Array = _read_f32_slice(buf_desc, frame_idx * count * 4, count * 4)
	for i: int in range(count):
		var o: int = i * 4
		mm.set_instance_color(i, Color(floats[o], floats[o + 1], floats[o + 2], floats[o + 3]))

func _upload_rgba32f_frame(img: Image, tex: ImageTexture, buf_desc: Dictionary, frame_idx: int, float_count: int) -> void:
	var byte_start: int = int(buf_desc["offset"]) + frame_idx * float_count * 4
	var raw: PackedByteArray = _bundle.slice(byte_start, byte_start + float_count * 4)
	img.set_data(img.get_width(), img.get_height(), false, Image.FORMAT_RGBAF, raw)
	tex.update(img)

func _apply_clip_time(clip: Dictionary, local_sec: float, orbit_ctx: Dictionary = {}) -> void:
	var fps: float = float(clip.get("sampleFps", 30.0))
	var total_frames: int = int(clip.get("totalFrames", 1))
	var f_pos: float = clampf(local_sec * fps, 0.0, float(total_frames - 1))
	var f0: int = int(floor(f_pos))
	var f1: int = mini(f0 + 1, total_frames - 1)
	var frac: float = f_pos - float(f0)
	var clip_root: Node3D = clip["root"]
	var clip_root_xf: Transform3D = clip_root.global_transform if clip_root.is_inside_tree() else clip_root.transform
	var bend_cfg: Dictionary = clip.get("orbitBend", {})
	var bend_active: bool = bool(bend_cfg.get("enabled", false)) and float(bend_cfg.get("strength", 0.0)) > 0.001 and not orbit_ctx.is_empty()
	var bend_params: Vector4 = Vector4(0.0, 1.0, 1.0, 0.0)
	var orbit_world_xf: Transform3D = Transform3D.IDENTITY
	var orbit_inv_xf: Transform3D = Transform3D.IDENTITY
	if bend_active:
		var axis_mode: float = 1.0 if str(bend_cfg.get("axis", "x")) == "z" else 0.0
		bend_params = Vector4(float(bend_cfg.get("strength", 1.0)), float(orbit_ctx["radius"]), float(orbit_ctx["sign_omega"]), axis_mode)
		orbit_world_xf = orbit_ctx["orbit_world"]
		orbit_inv_xf = orbit_ctx["orbit_inv"]

	var origin: Vector3 = Vector3.ZERO
	if bool(clip["lockOrigin"]):
		for ref_state: Dictionary in clip["states"]:
			var ref_meta: Dictionary = ref_state["meta"]
			if ref_meta.get("transformTrack") != null:
				var track: Dictionary = ref_meta["transformTrack"]
				var a: PackedFloat32Array = _read_f32_slice(track, f0 * 11 + 1, 3)
				var b: PackedFloat32Array = _read_f32_slice(track, f1 * 11 + 1, 3)
				origin = Vector3(a[0], a[1], a[2]).lerp(Vector3(b[0], b[1], b[2]), frac)
				break

	for st: Dictionary in clip["states"]:
		var nd: Dictionary = st["meta"]
		var node: Node3D = st["node"]

		if nd.get("transformTrack", null) != null:
			var t0: PackedFloat32Array = _read_f32_slice(nd["transformTrack"], f0 * 11, 11)
			var t1: PackedFloat32Array = _read_f32_slice(nd["transformTrack"], f1 * 11, 11)
			node.visible = t0[0] > 0.5
			var pos: Vector3 = Vector3(t0[1], t0[2], t0[3]).lerp(Vector3(t1[1], t1[2], t1[3]), frac)
			var q: Quaternion = Quaternion(t0[4], t0[5], t0[6], t0[7]).normalized().slerp(Quaternion(t1[4], t1[5], t1[6], t1[7]).normalized(), frac)
			var scl: Vector3 = Vector3(t0[8], t0[9], t0[10]).lerp(Vector3(t1[8], t1[9], t1[10]), frac)
			node.transform = Transform3D(Basis(q), pos - origin).scaled_local(scl)
		else:
			node.visible = bool(nd["initialFrame"].get("visible", true))
			if bool(clip["lockOrigin"]):
				node.position = _vec(nd["initialFrame"]["pos"]) - origin

		if nd["kind"] == "point_light" and node is OmniLight3D:
			var lf: PackedFloat32Array = _read_f32_slice(nd["lightTrack"], f0 * 5, 5)
			node.light_color = Color(lf[0], lf[1], lf[2], 1.0)
			node.light_energy = lf[3] * float(clip.get("emission", 1.0)) * float(clip.get("opacity", 1.0))
			node.omni_range = maxf(0.5, lf[4])
			continue

		var mat: ShaderMaterial = st["mat"] as ShaderMaterial
		if mat is ShaderMaterial:
			for tr: Dictionary in nd.get("animatedUniformTracks", []):
				var stride: int = int(tr["stride"])
				var v0: PackedFloat32Array = _read_f32_slice(tr["buf"], f0 * stride, stride)
				var v1: PackedFloat32Array = _read_f32_slice(tr["buf"], f1 * stride, stride)
				var uname: String = tr["name"]
				match str(tr["kind"]):
					"float": mat.set_shader_parameter(uname, lerpf(v0[0], v1[0], frac))
					"bool": mat.set_shader_parameter(uname, v0[0] > 0.5)
					"vec2": mat.set_shader_parameter(uname, Vector2(v0[0], v0[1]).lerp(Vector2(v1[0], v1[1]), frac))
					"vec3": mat.set_shader_parameter(uname, Vector3(v0[0], v0[1], v0[2]).lerp(Vector3(v1[0], v1[1], v1[2]), frac))
					"color":
						var c0: Color = Color(v0[0], v0[1], v0[2], 1.0)
						var c1: Color = Color(v1[0], v1[1], v1[2], 1.0)
						mat.set_shader_parameter(uname, c0.lerp(c1, frac).linear_to_srgb())
					"vec4":
						mat.set_shader_parameter(uname, Vector4(v0[0], v0[1], v0[2], v0[3]).lerp(Vector4(v1[0], v1[1], v1[2], v1[3]), frac))
			if bool(nd.get("usesInstanceMatrix", false)):
				var xf: Transform3D = node.global_transform if node.is_inside_tree() else node.transform
				mat.set_shader_parameter("u__node_world", xf)
			if bool(nd.get("usesRootWorld", false)):
				mat.set_shader_parameter("u__root_world", clip_root_xf)
			mat.set_shader_parameter("u__bend_params", bend_params)
			if bend_active:
				mat.set_shader_parameter("u__orbit_world", orbit_world_xf)
				mat.set_shader_parameter("u__orbit_inv", orbit_inv_xf)

		if nd["kind"] == "mesh" and st["dyn_arrays"] != null and node is MeshInstance3D:
			var md: Dictionary = nd["meshData"]
			var vcount: int = int(md["vertexCount"])
			var arr: Array = st["dyn_arrays"]
			if md.get("dynamicPosFrames", null) != null:
				var p0: PackedFloat32Array = _read_f32_slice(md["dynamicPosFrames"], f0 * vcount * 3, vcount * 3)
				var p1: PackedFloat32Array = _read_f32_slice(md["dynamicPosFrames"], f1 * vcount * 3, vcount * 3)
				var verts: PackedVector3Array = PackedVector3Array()
				verts.resize(vcount)
				for i: int in range(vcount):
					var o: int = i * 3
					verts[i] = Vector3(lerpf(p0[o], p1[o], frac), lerpf(p0[o + 1], p1[o + 1], frac), lerpf(p0[o + 2], p1[o + 2], frac))
				arr[Mesh.ARRAY_VERTEX] = verts
			if md.get("dynamicColorFrames", null) != null:
				var c0: PackedFloat32Array = _read_f32_slice(md["dynamicColorFrames"], f0 * vcount * 4, vcount * 4)
				var c1: PackedFloat32Array = _read_f32_slice(md["dynamicColorFrames"], f1 * vcount * 4, vcount * 4)
				var cols: PackedColorArray = PackedColorArray()
				cols.resize(vcount)
				for i: int in range(vcount):
					var o: int = i * 4
					cols[i] = Color(lerpf(c0[o], c1[o], frac), lerpf(c0[o + 1], c1[o + 1], frac), lerpf(c0[o + 2], c1[o + 2], frac), lerpf(c0[o + 3], c1[o + 3], frac))
				arr[Mesh.ARRAY_COLOR] = cols
			var mesh: ArrayMesh = node.mesh
			mesh.clear_surfaces()
			var flags: int = 0
			var custom_list: Array = md.get("custom", [null, null, null, null])
			for c: int in range(4):
				if custom_list[c] != null:
					flags |= (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << (Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT + c * Mesh.ARRAY_FORMAT_CUSTOM_BITS))
			var prim: Mesh.PrimitiveType = Mesh.PRIMITIVE_POINTS if md.get("primitive", "triangles") == "points" else Mesh.PRIMITIVE_TRIANGLES
			mesh.add_surface_from_arrays(prim, arr, [], {}, flags)

		if nd["kind"] == "multimesh" and node is MultiMeshInstance3D and node.multimesh != null:
			var mm: MultiMesh = node.multimesh
			var inst_info: Dictionary = nd["instancing"]
			var max_n: int = int(inst_info["maxInstances"])
			var counts: PackedInt32Array = _read_u32(inst_info["counts"])
			mm.visible_instance_count = clampi(counts[f0], 0, max_n)
			if inst_info.get("transforms", null) != null and bool(inst_info["transforms"]["dynamic"]):
				_apply_multimesh_transforms(mm, inst_info["transforms"]["buf"], f0, max_n)
			if inst_info.get("colors", null) != null and bool(inst_info["colors"]["dynamic"]):
				_apply_multimesh_colors(mm, inst_info["colors"]["buf"], f0, max_n)
			if inst_info.get("attrTex", null) != null and bool(inst_info["attrTex"]["dynamic"]):
				var at: Dictionary = inst_info["attrTex"]
				_upload_rgba32f_frame(st["inst_attr_img"], st["inst_attr_tex"], at["buf"], f0, int(at["width"]) * int(at["height"]) * 4)
`;
}

/**
 * Compiles a multi-track CompositionRecipe into a complete, deduplicated Godot 4.8 VFX package.
 */
export async function compileCompositionToGodot(recipe, loadedAssetsMap) {
  const tStart = performance.now();
  const safeId = (recipe.id || 'custom_vfx').replace(/[^a-zA-Z0-9_-]/g, '_');
  const plan = buildExportPlan(recipe);
  const activeClips = [...new Set(plan.map((instance) => instance.clip))];

  const linker = new BinaryLinker();
  const shaderByHash = new Map(); // hash -> { filePath, code, meta }
  const textureByHash = new Map(); // hash -> { fileName, pngBytes, base64, meta }
  const manifestClips = [];
  const diagnostics = [];

  // Fetch PNG bytes for all textures referenced by active clips (or read from in-memory runtime asset)
  const texBytesCache = new Map();
  for (const clip of activeClips) {
    if (clip.kind !== 'module') continue;
    const asset = loadedAssetsMap.get(clip.moduleId);
    if (!asset) continue;
    for (const t of asset.ir.textures || []) {
      const url = `${asset.entry.baseUrl}/textures/${t.fileName}`;
      if (!texBytesCache.has(url)) {
        if (asset.textureBytes?.[t.fileName]) {
          texBytesCache.set(url, asset.textureBytes[t.fileName]);
        } else if (asset.entry.baseUrl) {
          const resp = await fetch(url);
          if (resp.ok) texBytesCache.set(url, new Uint8Array(await resp.arrayBuffer()));
        }
      }
    }
  }

  // Link each immutable module just once, independently of the number of inherited slots.
  const linkedModules = new Map();
  for (const clip of activeClips) {
    if (clip.kind !== 'module' || linkedModules.has(clip.moduleId)) continue;
    const asset = loadedAssetsMap.get(clip.moduleId);
    if (!asset) throw new Error(`找不到模块资产 ${clip.moduleId}`);
    if (asset.createLiveEffect || clip.runtimeSource?.live) throw new Error('实时片段仅支持 Three.js 预览');
    const ir = asset.ir;

    // Map this module's textures -> deduplicated output texture file names
    const localTexRename = new Map();
    for (const t of ir.textures || []) {
      const url = `${asset.entry.baseUrl}/textures/${t.fileName}`;
      const bytes = texBytesCache.get(url);
      if (!bytes) continue;
      const h = simpleHash(bytes);
      if (!textureByHash.has(h)) {
        const fileName = `tx_${h}.png`;
        textureByHash.set(h, {
          fileName,
          pngBytes: bytes,
          base64: uint8ToBase64(bytes),
          width: t.width,
          height: t.height,
          repeat: t.repeat,
          nearest: t.nearest,
          isColor: t.isColor,
        });
      }
      localTexRename.set(t.fileName, textureByHash.get(h).fileName);
    }

    // Relocate nodes & deduplicate shaders
    const linkedNodes = [];
    for (const origNd of ir.nodes || []) {
      const nd = relocateNodeWithLinker(origNd, asset.bundleBytes, linker);
      // Remap texture bindings
      if (nd.texBindings) {
        const mapped = {};
        for (const [uName, oldFile] of Object.entries(nd.texBindings)) {
          mapped[uName] = localTexRename.get(oldFile) || oldFile;
        }
        nd.texBindings = mapped;
      }
      // Deduplicate shader by upgraded code hash (adds Palette & Orbit Bend to prebuilt shaders on-the-fly!)
      if (origNd.shaderIndex !== undefined && ir.shaders?.[origNd.shaderIndex]) {
        const sh = ir.shaders[origNd.shaderIndex];
        const upgradedCode = upgradeGodotShaderSource(sh.code);
        const h = simpleHash(upgradedCode);
        if (!shaderByHash.has(h)) {
          shaderByHash.set(h, {
            filePath: `shaders/sh_${h}.gdshader`,
            code: upgradedCode,
            nodeName: sh.nodeName,
            renderModes: sh.renderModes,
          });
        }
        nd.shaderFile = shaderByHash.get(h).filePath;
      }
      linkedNodes.push(nd);
    }

    linkedModules.set(clip.moduleId, { ir, linkedNodes });
  }

  const resolvedTimings = resolveClipTimings(recipe.clips || []);
  const resolvedDurationTicks = Math.max(recipe.durationTicks || 0, computeCompositionDurationTicks(recipe.clips || []));
  const rootPaths = new Map();
  for (const { clip, path, parentPath, slotIndex } of plan) {
    const { ir, linkedNodes } = clip.kind === 'module' ? linkedModules.get(clip.moduleId) : { ir: {}, linkedNodes: [] };
    const rootName = `Clip_${String(manifestClips.length).padStart(2, '0')}_${clip.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    if (clip.kind === 'trail') {
      const sampler = createTrailSampler(trailChain(plan, path), resolvedTimings);
      const { points, grid, frames, ...baked } = sampler.bake(resolvedDurationTicks);
      baked.points = linker.internArray(points);
      baked.grid = linker.internArray(grid);
      baked.frames = linker.internArray(frames);
      ir.sampleFps = baked.sampleFps;
      ir.totalFrames = baked.totalFrames;
      const shader = buildTrailGodotShader(clip.trail);
      shaderByHash.set(shader.filePath, shader);
      linkedNodes.push({
        name: `Trail_${rootName}`, kind: 'trail', shaderFile: shader.filePath, baked,
        staticUniforms: clip.trail.alignMode === 'camera' ? {
          uTrailWidth: { kind: 'vec2', v: [clip.trail.widthStart, clip.trail.widthEnd] },
        } : {},
      });
    } else if (clip.kind === 'emitter') {
      const shader = buildEmitterGodotShader(clip.emitter.renderKind);
      shaderByHash.set(shader.filePath, shader);
      const node = linkEmitter(linker, plan, path, resolvedTimings, resolvedDurationTicks, rootName, shader);
      ir.sampleFps = node.baked.sampleFps;
      ir.totalFrames = node.baked.totalFrames;
      linkedNodes.push(node);
    }
    const parentRoot = rootPaths.get(parentPath) || '.';
    const rootPath = parentPath ? parentRoot + '/' + rootName : rootName;
    rootPaths.set(path, rootPath);
    const timing = resolvedTimings.get(clip.id);
    const palette = normalizePalette(clip.palette);
    const orbitBend = normalizeOrbitBend(clip.orbitBend);
    manifestClips.push({
      id: clip.id,
      kind: clip.kind,
      parentId: clip.parentId,
      path, parentPath, slotIndex, rootName, rootPath, parentRoot,
      motion: clip.motion,
      trail: clip.trail,
      emitter: clip.emitter,
      palette,
      orbitBend,
      lockOrigin: clip.lockOrigin,
      moduleId: clip.moduleId,
      titleZh: clip.titleZh,
      startTick: timing ? timing.startTick : clip.startTick,
      endTick: timing ? timing.endTick : clip.endTick,
      inTick: clip.inTick || 0,
      outTick: clip.outTick || clip.sourceDurationTicks || ir.durationTicks || 600,
      speed: clip.speed || 1.0,
      loopMode: clip.loopMode || 'loop',
      sampleFps: ir.sampleFps || 30,
      totalFrames: ir.totalFrames ?? 1,
      offset: clip.offset || [0, 0, 0],
      rotation: clip.rotation || [0, 0, 0],
      scale: clip.scale || [1, 1, 1],
      tint: clip.tint || '#ffffff',
      opacity: clip.opacity ?? 1.0,
      emission: clip.emission ?? 1.0,
      renderOrder: clip.renderOrder || 0,
      nodes: linkedNodes,
    });
  }

  const bundleBytes = linker.toUint8Array();
  const shadersArr = Array.from(shaderByHash.values());
  const texturesArr = Array.from(textureByHash.values());
  const durationSec = (resolvedDurationTicks || 720) / 240.0;

  const manifestObj = {
    schema: '00gamedevs-godot4-composite-v1',
    effectId: safeId,
    titleZh: recipe.titleZh || safeId,
    folder: 'composite',
    duration: durationSec,
    durationTicks: resolvedDurationTicks || 720,
    loopMode: recipe.loopMode || 'loop',
    clips: manifestClips,
  };
  const manifestJson = JSON.stringify(manifestObj, null, 2);
  const driverGd = buildCompositeDriverScript();

  const buildTscn = (resBase) => {
    const prefix = resBase.endsWith('/') ? resBase : `${resBase}/`;
    const extRes = [];
    const extIdMap = new Map();
    let nextExt = 1;
    const addExt = (type, relPath) => {
      const key = `${type}:${relPath}`;
      if (extIdMap.has(key)) return extIdMap.get(key);
      const id = `${nextExt++}_${relPath.replace(/[^a-zA-Z0-9]/g, '').slice(-8)}`;
      extIdMap.set(key, id);
      extRes.push(`[ext_resource type="${type}" path="${prefix}${relPath}" id="${id}"]`);
      return id;
    };

    const driverExtId = addExt('Script', 'vfx_driver.gd');
    const subRes = [];
    const nodeLines = [
      `[node name="${safeId}" type="Node3D"]`,
      `script = ExtResource("${driverExtId}")`,
      '',
    ];
    let subCounter = 1;

    for (const clip of manifestClips) {
      nodeLines.push(`[node name="${clip.rootName}" type="Node3D" parent="${clip.parentRoot}"]`);
      nodeLines.push(`transform = ${makeClipTransform3D(clip)}`);
      nodeLines.push('');

      const tintRgb = hexToSrgbVec(clip.tint);
      const pal = normalizePalette(clip.palette);
      const edgeSrgb = hexToSrgbVec(pal.edge);
      const midSrgb = hexToSrgbVec(pal.mid);
      const coreSrgb = hexToSrgbVec(pal.core);

      for (const nd of clip.nodes) {
        if (nd.kind === 'point_light') {
          nodeLines.push(`[node name="${nd.name}" type="OmniLight3D" parent="${clip.rootPath}"]`);
          nodeLines.push(`transform = ${makeTransform3DFromFrame(nd.initialFrame)}`);
          if (!nd.initialFrame.visible) nodeLines.push('visible = false');
          const lc = nd.lightInit?.color || [1, 1, 1];
          nodeLines.push(`light_color = Color(${f(lc[0])}, ${f(lc[1])}, ${f(lc[2])}, 1)`);
          nodeLines.push(`light_energy = ${f((nd.lightInit?.intensity || 1) * clip.emission)}`);
          nodeLines.push(`omni_range = ${f(Math.max(0.5, nd.lightInit?.distance || 8))}`);
          nodeLines.push('');
          continue;
        }

        const shaderExtId = addExt('Shader', nd.shaderFile);
        const matSubId = `ShaderMaterial_${subCounter++}`;
        const prio = Math.max(-128, Math.min(127, Math.round((clip.renderOrder || 0) + (nd.renderOrder || 0))));

        const matLines = [
          `[sub_resource type="ShaderMaterial" id="${matSubId}"]`,
          'resource_local_to_scene = true',
          `render_priority = ${prio}`,
          `shader = ExtResource("${shaderExtId}")`,
          `shader_parameter/u__vfx_tint = Color(${f(tintRgb[0])}, ${f(tintRgb[1])}, ${f(tintRgb[2])}, 1)`,
          `shader_parameter/u__vfx_opacity = ${ff(clip.opacity)}`,
          `shader_parameter/u__vfx_emission = ${ff(clip.emission)}`,
          `shader_parameter/u__vfx_pal_enabled = ${pal.enabled ? '1.0' : '0.0'}`,
          `shader_parameter/u__vfx_pal_edge = Color(${f(edgeSrgb[0])}, ${f(edgeSrgb[1])}, ${f(edgeSrgb[2])}, 1)`,
          `shader_parameter/u__vfx_pal_mid = Color(${f(midSrgb[0])}, ${f(midSrgb[1])}, ${f(midSrgb[2])}, 1)`,
          `shader_parameter/u__vfx_pal_core = Color(${f(coreSrgb[0])}, ${f(coreSrgb[1])}, ${f(coreSrgb[2])}, 1)`,
          `shader_parameter/u__vfx_pal_strength = ${ff(pal.strength)}`,
          `shader_parameter/u__vfx_pal_exposure = ${ff(pal.exposure)}`,
        ];

        for (const [uName, uVal] of Object.entries(nd.staticUniforms || {})) {
          const formatted = formatGodotUniformParam(uVal);
          if (formatted !== null) matLines.push(`shader_parameter/${uName} = ${formatted}`);
        }
        subRes.push(matLines.join('\n'));

        const nodeType = nd.kind === 'multimesh' ? 'MultiMeshInstance3D' : 'MeshInstance3D';
        const attachment = clip.kind === 'trail' || clip.kind === 'emitter';
        const atRoot = nd.kind === 'trail' || nd.worldSpace;
        nodeLines.push(`[node name="${nd.name}" type="${nodeType}" parent="${atRoot ? '.' : clip.rootPath}"]`);
        nodeLines.push(attachment ? 'transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0)'
          : `transform = ${makeTransform3DFromFrame(nd.initialFrame)}`);
        if (attachment || !nd.initialFrame.visible) nodeLines.push('visible = false');
        nodeLines.push(`material_override = SubResource("${matSubId}")`);
        nodeLines.push('cast_shadow = 0');
        nodeLines.push('extra_cull_margin = 16384.0');
        nodeLines.push('');
      }
    }

    const loadSteps = extRes.length + subRes.length + 1;
    return [
      `[gd_scene load_steps=${loadSteps} format=4]`,
      '',
      ...extRes,
      '',
      ...subRes.flatMap((s) => [s, '']),
      ...nodeLines,
    ].join('\n');
  };

  const buildPreviewTscn = (resBase) => {
    const prefix = resBase.endsWith('/') ? resBase : `${resBase}/`;
    return `[gd_scene load_steps=4 format=4]

[ext_resource type="PackedScene" path="${prefix}${safeId}.tscn" id="1_vfx"]

[sub_resource type="Environment" id="Environment_1"]
background_mode = 1
background_color = Color(0.035, 0.04, 0.06, 1)
tonemap_mode = 3
tonemap_exposure = 1.0
glow_enabled = true
glow_normalized = true
glow_intensity = 0.45
glow_strength = 0.85
glow_bloom = 0.0
glow_blend_mode = 1
glow_hdr_threshold = 0.95

[sub_resource type="PlaneMesh" id="PlaneMesh_1"]
size = Vector2(24, 24)

[sub_resource type="StandardMaterial3D" id="StandardMaterial3D_1"]
albedo_color = Color(0.07, 0.08, 0.11, 1)
roughness = 0.85

[node name="VFXPreview" type="Node3D"]

[node name="WorldEnvironment" type="WorldEnvironment" parent="."]
environment = SubResource("Environment_1")

[node name="Camera3D" type="Camera3D" parent="."]
transform = Transform3D(0.866025, -0.17101, 0.469846, 0, 0.939693, 0.34202, -0.5, -0.296198, 0.813798, 3.2, 2.4, 5.4)
fov = 45.0

[node name="Floor" type="MeshInstance3D" parent="."]
transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, -0.02, 0)
mesh = SubResource("PlaneMesh_1")
surface_material_override/0 = SubResource("StandardMaterial3D_1")

[node name="${safeId}" parent="." instance=ExtResource("1_vfx")]
`;
  };

  const defaultResBase = `res://vfx/${safeId}`;
  const files = [];
  for (const sh of shadersArr) {
    files.push({ path: sh.filePath, content: sh.code, encoding: 'utf8', category: 'shader', size: sh.code.length, meta: sh });
  }
  for (const tex of texturesArr) {
    files.push({ path: `textures/${tex.fileName}`, content: tex.base64, encoding: 'base64', category: 'texture', size: tex.pngBytes.byteLength, meta: tex });
  }
  files.push({ path: 'data/vfx_manifest.json', content: manifestJson, encoding: 'utf8', category: 'data', size: manifestJson.length });
  files.push({ path: 'data/vfx_bundle.bin', content: uint8ToBase64(bundleBytes), encoding: 'base64', category: 'binary', size: bundleBytes.byteLength });
  files.push({ path: 'data/composition.json', content: JSON.stringify(recipe, null, 2), encoding: 'utf8', category: 'data', size: JSON.stringify(recipe).length });
  files.push({ path: 'vfx_driver.gd', content: driverGd, encoding: 'utf8', category: 'script', size: driverGd.length });

  const mainTscn = buildTscn(defaultResBase);
  const previewTscn = buildPreviewTscn(defaultResBase);
  files.push({ path: `${safeId}.tscn`, content: mainTscn, encoding: 'utf8', category: 'scene', size: mainTscn.length, buildForBase: buildTscn });
  files.push({ path: 'preview_scene.tscn', content: previewTscn, encoding: 'utf8', category: 'scene', size: previewTscn.length, buildForBase: buildPreviewTscn });

  const compileMs = Math.round(performance.now() - tStart);
  diagnostics.push(
    `Composite Compiled "${safeId}" in ${compileMs}ms`,
    `Clips: ${activeClips.length} | Instances: ${manifestClips.length} | Duration: ${durationSec.toFixed(2)}s (${resolvedDurationTicks} ticks @ 240Hz)`,
    `Deduplicated Shaders: ${shadersArr.length} | Textures: ${texturesArr.length} | Binary: ${(bundleBytes.byteLength / 1024).toFixed(1)} KB`
  );

  const flatNodes = manifestClips.flatMap((c) => c.nodes);
  return {
    compiled: {
      effectId: safeId,
      isComposite: true,
      duration: durationSec,
      durationTicks: resolvedDurationTicks,
      sampleFps: 240,
      nodes: flatNodes,
      shaders: shadersArr,
      textures: texturesArr,
      bundleBytes,
      diagnostics,
      warnings: [],
      compileMs,
    },
    emitted: createEmission(safeId, defaultResBase, files),
  };
}
