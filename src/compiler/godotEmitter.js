import { createEmission } from './emittedFiles.js';
import { uint8ToBase64 } from './pngEncoder.js';

function f(n) {
  if (!Number.isFinite(n)) return '0';
  return Number(n.toFixed(6)).toString();
}

function ff(n) {
  if (!Number.isFinite(n)) return '0.0';
  const clamped = Math.max(-1e12, Math.min(1e12, n));
  const s = clamped.toFixed(6).replace(/\.?0+$/, '').replace(/^-0$/, '0');
  return s.includes('.') ? s : `${s}.0`;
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

function makeTransform3D(frame) {
  const b = quatToBasis(frame.quat);
  const [sx, sy, sz] = frame.scale;
  const [px, py, pz] = frame.pos;
  // Scale columns of Basis
  const c = [
    b[0] * sx, b[1] * sy, b[2] * sz,
    b[3] * sx, b[4] * sy, b[5] * sz,
    b[6] * sx, b[7] * sy, b[8] * sz,
  ];
  return `Transform3D(${c.map(f).join(', ')}, ${f(px)}, ${f(py)}, ${f(pz)})`;
}

function formatGodotUniformParam(uVal) {
  if (!uVal) return null;
  switch (uVal.kind) {
    case 'float':
      return ff(uVal.v);
    case 'bool':
      return uVal.v ? 'true' : 'false';
    case 'vec2':
      return `Vector2(${f(uVal.v[0])}, ${f(uVal.v[1])})`;
    case 'vec3':
      return `Vector3(${f(uVal.v[0])}, ${f(uVal.v[1])}, ${f(uVal.v[2])})`;
    case 'vec4':
      return `Vector4(${f(uVal.v[0])}, ${f(uVal.v[1])}, ${f(uVal.v[2])}, ${f(uVal.v[3])})`;
    case 'color': {
      // Three.js linear RGB -> sRGB Color for Godot shader_parameter matching : source_color
      const linToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055);
      return `Color(${f(linToSrgb(uVal.v[0]))}, ${f(linToSrgb(uVal.v[1]))}, ${f(linToSrgb(uVal.v[2]))}, 1)`;
    }
    case 'mat4': {
      const m = uVal.v;
      return `Projection(Vector4(${f(m[0])}, ${f(m[1])}, ${f(m[2])}, ${f(m[3])}), Vector4(${f(m[4])}, ${f(m[5])}, ${f(m[6])}, ${f(m[7])}), Vector4(${f(m[8])}, ${f(m[9])}, ${f(m[10])}, ${f(m[11])}), Vector4(${f(m[12])}, ${f(m[13])}, ${f(m[14])}, ${f(m[15])}))`;
    }
    default:
      return null;
  }
}

function buildTextureImportFile(tex) {
  return `[remap]

importer="texture"
type="CompressedTexture2D"
path="res://.godot/imported/${tex.fileName}-vfx.ctex"
metadata={
"vram_texture": false
}

[deps]

source_file="res://textures/${tex.fileName}"

[params]

compress/mode=0
compress/high_quality=false
compress/lossy_quality=1.0
compress/hdr_compression=0
compress/normal_map=0
compress/channel_pack=0
mipmaps/generate=false
mipmaps/limit=-1
roughness/mode=0
roughness/src_normal=""
process/fix_alpha_border=false
process/premult_alpha=false
process/normal_map_invert_y=false
process/hdr_as_srgb=false
process/hdr_clamp_exposure=false
process/size_limit=0
detect_3d/compress_to=0
`;
}

function buildVfxDriverScript() {
  return `@tool
extends Node3D

## Auto-compiled from 00GameDevs-VFX-Library for Godot 4.8.
## Hydrates exact ArrayMesh (with CUSTOM0..3 float4), MultiMesh, RGBA32F instance attribute
## textures, and drives frame-exact transforms, uniforms, dynamic vertices, and instancing.

@export var playing: bool = true
@export var loop: bool = true
@export_range(0.05, 4.0, 0.05) var playback_speed: float = 1.0
@export_range(0.0, 10.0, 0.01) var seek_time: float = 0.0:
	set(value):
		seek_time = value
		if _initialized:
			_apply_time(seek_time)
@export var auto_rebuild: bool = false:
	set(value):
		if value and is_inside_tree():
			_load_and_build()

var _initialized: bool = false
var _elapsed: float = 0.0
var _manifest: Dictionary = {}
var _bundle: PackedByteArray = PackedByteArray()
var _fps: float = 30.0
var _total_frames: int = 1
var _duration: float = 1.0
var _node_states: Array = []

func _ready() -> void:
	_load_and_build()
	_apply_time(seek_time)

func play() -> void:
	playing = true

func stop() -> void:
	playing = false

func reset() -> void:
	_elapsed = 0.0
	_apply_time(0.0)

func seek(t: float) -> void:
	_elapsed = maxf(0.0, t)
	_apply_time(_elapsed)

func seek_tick(tick: int) -> void:
	seek(float(tick) / 240.0)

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
		_apply_time(_elapsed)
	else:
		_update_node_world_uniforms()

func _get_base_dir() -> String:
	var script_res: Resource = get_script()
	if script_res and script_res.resource_path != "":
		return script_res.resource_path.get_base_dir()
	if scene_file_path != "":
		return scene_file_path.get_base_dir()
	return "."

func _load_and_build() -> void:
	var base_dir := _get_base_dir()
	var manifest_path := base_dir.path_join("data/vfx_manifest.json")
	var bundle_path := base_dir.path_join("data/vfx_bundle.bin")

	if not FileAccess.file_exists(manifest_path) or not FileAccess.file_exists(bundle_path):
		push_warning("Compiled00GameDevsVFX: missing data/vfx_manifest.json or data/vfx_bundle.bin in " + base_dir)
		return

	var json_text := FileAccess.get_file_as_string(manifest_path)
	var parsed = JSON.parse_string(json_text)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_error("Compiled00GameDevsVFX: failed to parse manifest JSON")
		return

	_manifest = parsed
	_bundle = FileAccess.get_file_as_bytes(bundle_path)
	_fps = float(_manifest.get("sampleFps", 30.0))
	_total_frames = int(_manifest.get("totalFrames", 1))
	_duration = float(_manifest.get("duration", 1.0))
	_node_states.clear()

	var nodes_arr: Array = _manifest.get("nodes", [])
	var loaded_textures: Dictionary = {}
	for nd in nodes_arr:
		var node_name: String = nd["name"]
		var target := get_node_or_null(NodePath(node_name))
		if target == null:
			continue

		var state: Dictionary = {
			"meta": nd,
			"node": target,
			"mat": null,
			"inst_attr_img": null,
			"inst_attr_tex": null,
			"dyn_arrays": null,
		}

		if nd["kind"] == "mesh" or nd["kind"] == "multimesh":
			var mesh := _build_array_mesh(nd["meshData"])
			if target is MeshInstance3D:
				target.mesh = mesh
				state["mat"] = target.material_override
				if nd["meshData"].get("dynamicPosFrames", null) != null or nd["meshData"].get("dynamicColorFrames", null) != null:
					state["dyn_arrays"] = _extract_base_arrays(nd["meshData"])
			elif target is MultiMeshInstance3D:
				var inst_info: Dictionary = nd["instancing"]
				var mm := MultiMesh.new()
				mm.transform_format = MultiMesh.TRANSFORM_3D
				mm.use_colors = inst_info.get("colors", null) != null
				mm.use_custom_data = false
				mm.mesh = mesh
				mm.instance_count = int(inst_info["maxInstances"])
				mm.visible_instance_count = int(inst_info["maxInstances"])
				target.multimesh = mm
				state["mat"] = target.material_override

				# Initialize static transforms if identity or non-dynamic
				if bool(inst_info.get("identityTransforms", false)):
					for i in range(mm.instance_count):
						mm.set_instance_transform(i, Transform3D.IDENTITY)
				elif inst_info.get("transforms", null) != null and not bool(inst_info["transforms"]["dynamic"]):
					_apply_multimesh_transforms(mm, inst_info["transforms"]["buf"], 0, mm.instance_count)

				if inst_info.get("colors", null) != null and not bool(inst_info["colors"]["dynamic"]):
					_apply_multimesh_colors(mm, inst_info["colors"]["buf"], 0, mm.instance_count)

				# Build RGBA32F instance attribute texture if needed
				if inst_info.get("attrTex", null) != null:
					var at: Dictionary = inst_info["attrTex"]
					var w: int = int(at["width"])
					var h: int = int(at["height"])
					var img := Image.create_empty(w, h, false, Image.FORMAT_RGBAF)
					var tex := ImageTexture.create_from_image(img)
					state["inst_attr_img"] = img
					state["inst_attr_tex"] = tex
					if state["mat"] is ShaderMaterial:
						state["mat"].set_shader_parameter("u__inst_attr", tex)
					if not bool(at["dynamic"]):
						_upload_rgba32f_frame(img, tex, at["buf"], 0, w * h * 4)

			# Bind lossless PNG textures directly so zero import step / zero VRAM compression loss
			if state["mat"] is ShaderMaterial:
				var tex_bindings: Dictionary = nd.get("texBindings", {})
				for u_name in tex_bindings.keys():
					var tex_file: String = tex_bindings[u_name]
					if not loaded_textures.has(tex_file):
						var tex_path := base_dir.path_join("textures").path_join(tex_file)
						var t_img := Image.new()
						var err := t_img.load(tex_path)
						if err == OK:
							loaded_textures[tex_file] = ImageTexture.create_from_image(t_img)
					if loaded_textures.has(tex_file):
						state["mat"].set_shader_parameter(u_name, loaded_textures[tex_file])

			# Bind overflow vertex attribute texture if present
			if nd["meshData"].get("vtxAttrTex", null) != null and state["mat"] is ShaderMaterial:
				var vt: Dictionary = nd["meshData"]["vtxAttrTex"]
				var vw: int = int(vt["width"])
				var vh: int = int(vt["height"])
				var vimg := Image.create_empty(vw, vh, false, Image.FORMAT_RGBAF)
				var vtex := ImageTexture.create_from_image(vimg)
				_upload_rgba32f_frame(vimg, vtex, vt["buf"], 0, vw * vh * 4)
				state["mat"].set_shader_parameter("u__vtx_attr", vtex)

		_node_states.append(state)

	_initialized = true

func _read_f32(desc: Dictionary) -> PackedFloat32Array:
	var offset: int = int(desc["offset"])
	var blen: int = int(desc["byteLength"])
	return _bundle.slice(offset, offset + blen).to_float32_array()

func _read_f32_slice(desc: Dictionary, float_offset: int, float_count: int) -> PackedFloat32Array:
	var byte_start: int = int(desc["offset"]) + float_offset * 4
	var byte_end: int = byte_start + float_count * 4
	return _bundle.slice(byte_start, byte_end).to_float32_array()

func _read_u32(desc: Dictionary) -> PackedInt32Array:
	var offset: int = int(desc["offset"])
	var blen: int = int(desc["byteLength"])
	return _bundle.slice(offset, offset + blen).to_int32_array()

func _extract_base_arrays(md: Dictionary) -> Array:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	var vcount: int = int(md["vertexCount"])

	var pos_f := _read_f32(md["position"])
	var verts := PackedVector3Array()
	verts.resize(vcount)
	for i in range(vcount):
		verts[i] = Vector3(pos_f[i * 3], pos_f[i * 3 + 1], pos_f[i * 3 + 2])
	arrays[Mesh.ARRAY_VERTEX] = verts

	if md.get("normal", null) != null:
		var n_f := _read_f32(md["normal"])
		var norms := PackedVector3Array()
		norms.resize(vcount)
		for i in range(vcount):
			norms[i] = Vector3(n_f[i * 3], n_f[i * 3 + 1], n_f[i * 3 + 2])
		arrays[Mesh.ARRAY_NORMAL] = norms

	if md.get("uv", null) != null:
		var uv_f := _read_f32(md["uv"])
		var uvs := PackedVector2Array()
		uvs.resize(vcount)
		for i in range(vcount):
			uvs[i] = Vector2(uv_f[i * 2], uv_f[i * 2 + 1])
		arrays[Mesh.ARRAY_TEX_UV] = uvs

	if md.get("uv2", null) != null:
		var uv2_f := _read_f32(md["uv2"])
		var uvs2 := PackedVector2Array()
		uvs2.resize(vcount)
		for i in range(vcount):
			uvs2[i] = Vector2(uv2_f[i * 2], uv2_f[i * 2 + 1])
		arrays[Mesh.ARRAY_TEX_UV2] = uvs2

	if md.get("color", null) != null:
		var c_f := _read_f32(md["color"])
		var cols := PackedColorArray()
		cols.resize(vcount)
		for i in range(vcount):
			cols[i] = Color(c_f[i * 4], c_f[i * 4 + 1], c_f[i * 4 + 2], c_f[i * 4 + 3])
		arrays[Mesh.ARRAY_COLOR] = cols

	if md.get("indices", null) != null:
		arrays[Mesh.ARRAY_INDEX] = _read_u32(md["indices"])

	var custom_list: Array = md.get("custom", [null, null, null, null])
	for c in range(4):
		if custom_list[c] != null:
			arrays[Mesh.ARRAY_CUSTOM0 + c] = _read_f32(custom_list[c])

	return arrays

func _build_array_mesh(md: Dictionary) -> ArrayMesh:
	var arrays := _extract_base_arrays(md)
	var flags: int = 0
	var custom_list: Array = md.get("custom", [null, null, null, null])
	for c in range(4):
		if custom_list[c] != null:
			flags |= (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << (Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT + c * Mesh.ARRAY_FORMAT_CUSTOM_BITS))

	var mesh := ArrayMesh.new()
	var prim := Mesh.PRIMITIVE_POINTS if md.get("primitive", "triangles") == "points" else Mesh.PRIMITIVE_TRIANGLES
	mesh.add_surface_from_arrays(prim, arrays, [], {}, flags)
	return mesh

func _apply_multimesh_transforms(mm: MultiMesh, buf_desc: Dictionary, frame_idx: int, count: int) -> void:
	var floats := _read_f32_slice(buf_desc, frame_idx * count * 12, count * 12)
	for i in range(count):
		var o := i * 12
		var b := Basis(
			Vector3(floats[o + 0], floats[o + 4], floats[o + 8]),
			Vector3(floats[o + 1], floats[o + 5], floats[o + 9]),
			Vector3(floats[o + 2], floats[o + 6], floats[o + 10])
		)
		var origin := Vector3(floats[o + 3], floats[o + 7], floats[o + 11])
		mm.set_instance_transform(i, Transform3D(b, origin))

func _apply_multimesh_colors(mm: MultiMesh, buf_desc: Dictionary, frame_idx: int, count: int) -> void:
	var floats := _read_f32_slice(buf_desc, frame_idx * count * 4, count * 4)
	for i in range(count):
		var o := i * 4
		mm.set_instance_color(i, Color(floats[o], floats[o + 1], floats[o + 2], floats[o + 3]))

func _upload_rgba32f_frame(img: Image, tex: ImageTexture, buf_desc: Dictionary, frame_idx: int, float_count: int) -> void:
	var byte_start: int = int(buf_desc["offset"]) + frame_idx * float_count * 4
	var byte_end: int = byte_start + float_count * 4
	var raw := _bundle.slice(byte_start, byte_end)
	img.set_data(img.get_width(), img.get_height(), false, Image.FORMAT_RGBAF, raw)
	tex.update(img)

func _update_node_world_uniforms() -> void:
	var root_xf: Transform3D = global_transform if is_inside_tree() else transform
	for st in _node_states:
		var nd: Dictionary = st["meta"]
		if st["mat"] is ShaderMaterial:
			if bool(nd.get("usesInstanceMatrix", false)):
				var n: Node3D = st["node"]
				var xf: Transform3D = n.global_transform if n.is_inside_tree() else n.transform
				st["mat"].set_shader_parameter("u__node_world", xf)
			if bool(nd.get("usesRootWorld", false)):
				st["mat"].set_shader_parameter("u__root_world", root_xf)

func _apply_time(t: float) -> void:
	var f_pos := clampf(t * _fps, 0.0, float(_total_frames - 1))
	var f0 := int(floor(f_pos))
	var f1 := mini(f0 + 1, _total_frames - 1)
	var frac := f_pos - float(f0)

	for st in _node_states:
		var nd: Dictionary = st["meta"]
		var node: Node3D = st["node"]

		# 1. Animated Transform & Visibility
		if nd.get("transformTrack", null) != null:
			var t0 := _read_f32_slice(nd["transformTrack"], f0 * 11, 11)
			var t1 := _read_f32_slice(nd["transformTrack"], f1 * 11, 11)
			node.visible = t0[0] > 0.5
			var pos := Vector3(t0[1], t0[2], t0[3]).lerp(Vector3(t1[1], t1[2], t1[3]), frac)
			var q0 := Quaternion(t0[4], t0[5], t0[6], t0[7]).normalized()
			var q1 := Quaternion(t1[4], t1[5], t1[6], t1[7]).normalized()
			var q := q0.slerp(q1, frac)
			var scl := Vector3(t0[8], t0[9], t0[10]).lerp(Vector3(t1[8], t1[9], t1[10]), frac)
			node.transform = Transform3D(Basis(q), pos).scaled_local(scl)

		# 2. Animated PointLight
		if nd["kind"] == "point_light" and node is OmniLight3D:
			var lf := _read_f32_slice(nd["lightTrack"], f0 * 5, 5)
			node.light_color = Color(lf[0], lf[1], lf[2], 1.0)
			node.light_energy = lf[3]
			node.omni_range = maxf(0.5, lf[4])
			continue

		# 3. Animated Shader Uniforms
		var mat = st["mat"]
		if mat is ShaderMaterial:
			var tracks: Array = nd.get("animatedUniformTracks", [])
			for tr in tracks:
				var stride: int = int(tr["stride"])
				var v0 := _read_f32_slice(tr["buf"], f0 * stride, stride)
				var v1 := _read_f32_slice(tr["buf"], f1 * stride, stride)
				var kind: String = tr["kind"]
				var uname: String = tr["name"]
				match kind:
					"float":
						mat.set_shader_parameter(uname, lerpf(v0[0], v1[0], frac))
					"bool":
						mat.set_shader_parameter(uname, v0[0] > 0.5)
					"vec2":
						mat.set_shader_parameter(uname, Vector2(v0[0], v0[1]).lerp(Vector2(v1[0], v1[1]), frac))
					"vec3":
						mat.set_shader_parameter(uname, Vector3(v0[0], v0[1], v0[2]).lerp(Vector3(v1[0], v1[1], v1[2]), frac))
					"color":
						var c0 := Color(v0[0], v0[1], v0[2], 1.0).linear_to_srgb()
						var c1 := Color(v1[0], v1[1], v1[2], 1.0).linear_to_srgb()
						mat.set_shader_parameter(uname, c0.lerp(c1, frac))
					"vec4":
						var a := Vector4(v0[0], v0[1], v0[2], v0[3])
						var b := Vector4(v1[0], v1[1], v1[2], v1[3])
						mat.set_shader_parameter(uname, a.lerp(b, frac))

			if bool(nd.get("usesInstanceMatrix", false)):
				var xf: Transform3D = node.global_transform if node.is_inside_tree() else node.transform
				mat.set_shader_parameter("u__node_world", xf)
			if bool(nd.get("usesRootWorld", false)):
				var rxf: Transform3D = global_transform if is_inside_tree() else transform
				mat.set_shader_parameter("u__root_world", rxf)

		# 4. Dynamic Vertex Position & Color RGBA Playback (single surface rebuild per frame)
		if nd["kind"] == "mesh" and st["dyn_arrays"] != null and node is MeshInstance3D:
			var md: Dictionary = nd["meshData"]
			var vcount: int = int(md["vertexCount"])
			var arr: Array = st["dyn_arrays"]
			if md.get("dynamicPosFrames", null) != null:
				var p0 := _read_f32_slice(md["dynamicPosFrames"], f0 * vcount * 3, vcount * 3)
				var p1 := _read_f32_slice(md["dynamicPosFrames"], f1 * vcount * 3, vcount * 3)
				var verts := PackedVector3Array()
				verts.resize(vcount)
				for i in range(vcount):
					var o := i * 3
					verts[i] = Vector3(
						lerpf(p0[o], p1[o], frac),
						lerpf(p0[o + 1], p1[o + 1], frac),
						lerpf(p0[o + 2], p1[o + 2], frac)
					)
				arr[Mesh.ARRAY_VERTEX] = verts
			if md.get("dynamicColorFrames", null) != null:
				var c0 := _read_f32_slice(md["dynamicColorFrames"], f0 * vcount * 4, vcount * 4)
				var c1 := _read_f32_slice(md["dynamicColorFrames"], f1 * vcount * 4, vcount * 4)
				var cols := PackedColorArray()
				cols.resize(vcount)
				for i in range(vcount):
					var o := i * 4
					cols[i] = Color(
						lerpf(c0[o], c1[o], frac),
						lerpf(c0[o + 1], c1[o + 1], frac),
						lerpf(c0[o + 2], c1[o + 2], frac),
						lerpf(c0[o + 3], c1[o + 3], frac)
					)
				arr[Mesh.ARRAY_COLOR] = cols
			var mesh: ArrayMesh = node.mesh
			mesh.clear_surfaces()
			var flags: int = 0
			var custom_list: Array = md.get("custom", [null, null, null, null])
			for c in range(4):
				if custom_list[c] != null:
					flags |= (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << (Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT + c * Mesh.ARRAY_FORMAT_CUSTOM_BITS))
			var prim := Mesh.PRIMITIVE_POINTS if md.get("primitive", "triangles") == "points" else Mesh.PRIMITIVE_TRIANGLES
			mesh.add_surface_from_arrays(prim, arr, [], {}, flags)

		# 5. Dynamic MultiMesh / InstancedBufferAttribute Playback
		if nd["kind"] == "multimesh" and node is MultiMeshInstance3D and node.multimesh != null:
			var mm: MultiMesh = node.multimesh
			var inst_info: Dictionary = nd["instancing"]
			var max_n: int = int(inst_info["maxInstances"])
			var counts := _read_u32(inst_info["counts"])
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
 * Generates the complete set of Godot 4.8 files for a compiled VFX.
 * Returns { files: Array<{ path, content, encoding, category, size }>, summary }.
 */
export function emitGodotProjectFiles(compiled) {
  const files = [];
  const safeId = compiled.effectId.replace(/[^a-zA-Z0-9_-]/g, '_');

  // 1. Shaders
  for (const sh of compiled.shaders) {
    files.push({
      path: sh.filePath,
      content: sh.code,
      encoding: 'utf8',
      category: 'shader',
      size: sh.code.length,
      meta: sh,
    });
  }

  // 2. Textures (.png — loaded losslessly at runtime/editor by vfx_driver.gd without needing pre-imported .ctex)
  for (const tex of compiled.textures) {
    files.push({
      path: `textures/${tex.fileName}`,
      content: tex.base64,
      encoding: 'base64',
      category: 'texture',
      size: tex.pngBytes.byteLength,
      meta: tex,
    });
  }

  // 3. Binary bundle & manifest
  const manifestObj = {
    schema: '00gamedevs-godot4-vfx-v1',
    effectId: compiled.effectId,
    sourceEffectId: compiled.meta?.id,
    titleZh: compiled.meta?.name?.zh || compiled.effectId,
    titleEn: compiled.meta?.name?.en || compiled.effectId,
    folder: compiled.meta?.folder || '',
    sampleFps: compiled.sampleFps,
    duration: compiled.duration,
    totalFrames: compiled.totalFrames,
    triggerHitAt: compiled.triggerHitAt,
    options: compiled.options,
    nodes: compiled.nodes,
  };
  const manifestJson = JSON.stringify(manifestObj, null, 2);
  files.push({
    path: 'data/vfx_manifest.json',
    content: manifestJson,
    encoding: 'utf8',
    category: 'data',
    size: manifestJson.length,
  });
  files.push({
    path: 'data/vfx_bundle.bin',
    content: uint8ToBase64(compiled.bundleBytes),
    encoding: 'base64',
    category: 'binary',
    size: compiled.bundleBytes.byteLength,
  });

  // 4. vfx_driver.gd
  const driverGd = buildVfxDriverScript();
  files.push({
    path: 'vfx_driver.gd',
    content: driverGd,
    encoding: 'utf8',
    category: 'script',
    size: driverGd.length,
  });

  // 5. Main VFX Scene: <effect_id>.tscn (Godot 4.8 format=4, using local relative paths via ./!)
  // Note: Godot 4 supports relative paths inside same folder? Wait: Godot .tscn ext_resource paths
  // require "res://..." OR let's verify! We can emit clean "res://" paths relative to a configurable
  // base path (default: res://vfx/<effect_id> or res://compiled/<effect_id> for verify, OR even better:
  // let's check if Godot 4.8 resolves relative ext_resource paths or if we should parameterize resBasePath!).
  const buildTscn = (resBase) => {
    const prefix = resBase.endsWith('/') ? resBase : `${resBase}/`;
    const extRes = [];
    const extIdMap = new Map();
    let nextExtId = 1;

    const addExt = (type, relPath) => {
      const key = `${type}:${relPath}`;
      if (extIdMap.has(key)) return extIdMap.get(key);
      const id = `${nextExtId++}_${relPath.replace(/[^a-zA-Z0-9]/g, '').slice(-8)}`;
      extIdMap.set(key, id);
      extRes.push(`[ext_resource type="${type}" path="${prefix}${relPath}" id="${id}"]`);
      return id;
    };

    const driverExtId = addExt('Script', 'vfx_driver.gd');

    const subRes = [];
    const nodeLines = [];
    let subCounter = 1;

    nodeLines.push(`[node name="${safeId}" type="Node3D"]`);
    nodeLines.push(`script = ExtResource("${driverExtId}")`);
    nodeLines.push('');

    for (const nd of compiled.nodes) {
      if (nd.kind === 'point_light') {
        nodeLines.push(`[node name="${nd.name}" type="OmniLight3D" parent="."]`);
        nodeLines.push(`transform = ${makeTransform3D(nd.initialFrame)}`);
        if (!nd.initialFrame.visible) nodeLines.push('visible = false');
        const lc = nd.lightInit.color;
        nodeLines.push(`light_color = Color(${f(lc[0])}, ${f(lc[1])}, ${f(lc[2])}, 1)`);
        nodeLines.push(`light_energy = ${f(nd.lightInit.intensity)}`);
        nodeLines.push(`omni_range = ${f(Math.max(0.5, nd.lightInit.distance))}`);
        nodeLines.push('');
        continue;
      }

      const shaderExtId = addExt('Shader', nd.shaderFile);
      const matSubId = `ShaderMaterial_${subCounter++}`;

      const matLines = [
        `[sub_resource type="ShaderMaterial" id="${matSubId}"]`,
        'resource_local_to_scene = true',
        `render_priority = ${Math.max(-128, Math.min(127, Math.round(nd.renderOrder || 0)))}`,
        `shader = ExtResource("${shaderExtId}")`,
      ];

      // Wire initial scalar/vector/color uniforms (textures are bound losslessly by vfx_driver.gd)
      for (const [uName, uVal] of Object.entries(nd.staticUniforms || {})) {
        const formatted = formatGodotUniformParam(uVal);
        if (formatted !== null) {
          matLines.push(`shader_parameter/${uName} = ${formatted}`);
        }
      }

      subRes.push(matLines.join('\n'));

      const nodeType = nd.kind === 'multimesh' ? 'MultiMeshInstance3D' : 'MeshInstance3D';
      nodeLines.push(`[node name="${nd.name}" type="${nodeType}" parent="."]`);
      nodeLines.push(`transform = ${makeTransform3D(nd.initialFrame)}`);
      if (!nd.initialFrame.visible) nodeLines.push('visible = false');
      nodeLines.push(`material_override = SubResource("${matSubId}")`);
      nodeLines.push('cast_shadow = 0');
      nodeLines.push('extra_cull_margin = 16384.0');
      nodeLines.push('');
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

  // Default install path inside user's Godot project
  const defaultResBase = `res://vfx/${safeId}`;
  const mainTscn = buildTscn(defaultResBase);
  const previewTscn = buildPreviewTscn(defaultResBase);

  files.push({
    path: `${safeId}.tscn`,
    content: mainTscn,
    encoding: 'utf8',
    category: 'scene',
    size: mainTscn.length,
    buildForBase: buildTscn,
  });

  files.push({
    path: 'preview_scene.tscn',
    content: previewTscn,
    encoding: 'utf8',
    category: 'scene',
    size: previewTscn.length,
    buildForBase: buildPreviewTscn,
  });

  const readme = `# ${compiled.meta?.name?.zh || compiled.effectId} (${compiled.effectId}) — Godot 4.8 Compiled VFX

- **Source**: 00GameDevs-VFX-Library (\`${compiled.meta?.id || compiled.effectId}\`)
- **Compiled**: ${compiled.nodes.length} nodes, ${compiled.shaders.length} shaders, ${compiled.textures.length} textures
- **Timeline**: ${compiled.duration}s @ ${compiled.sampleFps}fps (${compiled.totalFrames} frames)

## 安装到你的 Godot 4 项目
1. 将本目录完整复制到你的 Godot 项目下的 \`res://vfx/${safeId}/\`。
2. 双击打开 \`preview_scene.tscn\` 并按 **F6** 即可查看带 ACES + Glow 泛光的 100% 还原效果。
3. 在游戏场景中直接实例化 \`${safeId}.tscn\` 即可。

## 代码控制 API (vfx_driver.gd)
\`\`\`gdscript
var vfx = preload("res://vfx/${safeId}/${safeId}.tscn").instantiate()
add_child(vfx)
vfx.playback_speed = 1.0
vfx.loop = true
vfx.play()
# vfx.seek(0.5) / vfx.reset() / vfx.stop()
\`\`\`
`;
  files.push({
    path: 'README_GODOT.md',
    content: readme,
    encoding: 'utf8',
    category: 'doc',
    size: readme.length,
  });

  return createEmission(safeId, defaultResBase, files);
}
