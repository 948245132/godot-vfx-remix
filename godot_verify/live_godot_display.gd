extends Node

## Invisible offscreen Godot 4.8 SubViewport renderer embedded into the Web UI.
## Supports full Retina 2x DPR (up to 2560px proportional), dual codec (JPEG 0.93 interactive /
## Lossless WebP on settle), zero glow_bloom haze, and binary metadata framing over TCP 5179.

const PORT := 5179

var _server := TCPServer.new()
var _peers: Array[Dictionary] = []
var _pending_peer: StreamPeerTCP = null
var _pending_req: Dictionary = {}
var _skip_draws := 0
var _last_req_msec := 0

var _sub_vp := SubViewport.new()
var _scene_root := Node3D.new()
var _cam := Camera3D.new()
var _env := Environment.new()
var _we := WorldEnvironment.new()
var _grid_node := MeshInstance3D.new()
var _dir_light := DirectionalLight3D.new()

var _current_id := ""
var _vfx: Node3D = null
var _driver_name := ""
var _adapter_name := ""
var _render_method := ""

func _ready() -> void:
	var win := get_window()
	win.transparent = true
	win.transparent_bg = true
	win.borderless = true
	win.unfocusable = true
	win.always_on_top = true
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_BORDERLESS, true)
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_TRANSPARENT, true)
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_NO_FOCUS, true)
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_ALWAYS_ON_TOP, true)
	DisplayServer.window_set_flag(DisplayServer.WINDOW_FLAG_MOUSE_PASSTHROUGH, true)
	DisplayServer.window_set_size(Vector2i(1, 1))
	DisplayServer.window_set_position(Vector2i(8, 44))
	Engine.max_fps = 30
	_last_req_msec = Time.get_ticks_msec()

	_driver_name = RenderingServer.get_current_rendering_driver_name()
	_render_method = RenderingServer.get_current_rendering_method()
	_adapter_name = RenderingServer.get_video_adapter_name()

	# Crisp native-resolution SubViewport (no TAA / no MetalFX temporal blur / no downscale)
	_sub_vp.own_world_3d = true
	_sub_vp.size = Vector2i(1280, 960)
	_sub_vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR
	_sub_vp.scaling_3d_scale = 1.0
	_sub_vp.use_taa = false
	_sub_vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
	_sub_vp.msaa_3d = Viewport.MSAA_4X
	_sub_vp.texture_mipmap_bias = 0.0
	_sub_vp.render_target_update_mode = SubViewport.UPDATE_ONCE
	_sub_vp.transparent_bg = false
	add_child(_sub_vp)
	_sub_vp.add_child(_scene_root)

	# ACES + clean HDR-only Glow (glow_bloom = 0.0 eliminates full-screen haze!)
	_env.background_mode = Environment.BG_COLOR
	_env.background_color = Color(0.035, 0.043, 0.063, 1.0)
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	_env.ambient_light_color = Color(0.53, 0.60, 0.73, 1.0)
	_env.ambient_light_energy = 0.6
	_env.tonemap_mode = Environment.TONE_MAPPER_ACES
	_env.tonemap_exposure = 1.0
	_env.glow_enabled = true
	_env.glow_normalized = true
	_env.glow_intensity = 0.45
	_env.glow_strength = 0.85
	_env.glow_bloom = 0.0
	_env.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	_env.glow_hdr_threshold = 0.95
	_env.glow_hdr_scale = 1.0
	_we.environment = _env
	_scene_root.add_child(_we)

	_dir_light.rotation_degrees = Vector3(-52, 35, 0)
	_dir_light.light_energy = 1.0
	_scene_root.add_child(_dir_light)

	_cam.fov = 45.0
	_cam.keep_aspect = Camera3D.KEEP_HEIGHT
	_cam.near = 0.05
	_cam.far = 300.0
	_scene_root.add_child(_cam)
	_cam.look_at_from_position(Vector3(3.2, 2.4, 5.4), Vector3(0, 0.6, 0), Vector3.UP)
	_cam.current = true

	_build_grid()

	RenderingServer.frame_post_draw.connect(_on_frame_post_draw)

	var err := _server.listen(PORT, "127.0.0.1")
	if err != OK:
		printerr("LIVE_GODOT_LISTEN_FAIL port=%d err=%d" % [PORT, err])
		get_tree().quit(2)
		return
	print("LIVE_GODOT_DISPLAY_READY port=%d driver=%s method=%s gpu=%s" % [PORT, _driver_name, _render_method, _adapter_name])

func _build_grid() -> void:
	var im := ImmediateMesh.new()
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = true
	im.surface_begin(Mesh.PRIMITIVE_LINES, mat)
	for i in range(-10, 11):
		var col := Color(0.15, 0.19, 0.29) if i == 0 else Color(0.08, 0.10, 0.16)
		im.surface_set_color(col)
		im.surface_add_vertex(Vector3(float(i), 0.0, -10.0))
		im.surface_set_color(col)
		im.surface_add_vertex(Vector3(float(i), 0.0, 10.0))
		im.surface_set_color(col)
		im.surface_add_vertex(Vector3(-10.0, 0.0, float(i)))
		im.surface_set_color(col)
		im.surface_add_vertex(Vector3(10.0, 0.0, float(i)))
	im.surface_end()
	_grid_node.mesh = im
	_grid_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_scene_root.add_child(_grid_node)

func _load_effect(effect_id: String, force_reload: bool) -> bool:
	if _vfx != null and _current_id == effect_id and not force_reload:
		return true
	if _vfx != null:
		_scene_root.remove_child(_vfx)
		_vfx.queue_free()
		_vfx = null
	_current_id = ""
	var scene_path := "res://compiled/%s/%s.tscn" % [effect_id, effect_id]
	if not FileAccess.file_exists(scene_path):
		return false
	if force_reload:
		var sdir := DirAccess.open("res://compiled/%s/shaders" % effect_id)
		if sdir:
			sdir.list_dir_begin()
			var fn := sdir.get_next()
			while fn != "":
				if fn.ends_with(".gdshader"):
					var sp := "res://compiled/%s/shaders/%s" % [effect_id, fn]
					ResourceLoader.load(sp, "", ResourceLoader.CACHE_MODE_REPLACE)
				fn = sdir.get_next()
			sdir.list_dir_end()
		var drv := "res://compiled/%s/vfx_driver.gd" % effect_id
		if FileAccess.file_exists(drv):
			ResourceLoader.load(drv, "", ResourceLoader.CACHE_MODE_REPLACE)
	var cache_mode := ResourceLoader.CACHE_MODE_REPLACE if force_reload else ResourceLoader.CACHE_MODE_REUSE
	var packed = ResourceLoader.load(scene_path, "PackedScene", cache_mode)
	if not (packed is PackedScene):
		return false
	var inst := (packed as PackedScene).instantiate() as Node3D
	if inst == null:
		return false
	inst.set("playing", false)
	inst.set("loop", true)
	_scene_root.add_child(inst)
	if inst.has_method("_load_and_build") and not bool(inst.get("_initialized")):
		inst.call("_load_and_build")
	_vfx = inst
	_current_id = effect_id
	return true

func _apply_request(req: Dictionary) -> void:
	# Strictly proportional clamping up to 2560px / 4.2M px (never distorts aspect ratio!)
	var req_w := maxf(2.0, float(req.get("width", 1280)))
	var req_h := maxf(2.0, float(req.get("height", 960)))
	var k := minf(1.0, minf(2560.0 / maxf(req_w, req_h), sqrt(4200000.0 / (req_w * req_h))))
	var rw := maxi(2, roundi(req_w * k))
	var rh := maxi(2, roundi(req_h * k))
	if _sub_vp.size.x != rw or _sub_vp.size.y != rh:
		_sub_vp.size = Vector2i(rw, rh)

	var effect_id := str(req.get("effectId", ""))
	var force_reload := bool(req.get("reload", false))
	if effect_id != "":
		_load_effect(effect_id, force_reload)

	var cp: Array = req.get("camPos", [3.2, 2.4, 5.4])
	var ct: Array = req.get("camTarget", [0.0, 0.6, 0.0])
	var pos := Vector3(float(cp[0]), float(cp[1]), float(cp[2]))
	var target := Vector3(float(ct[0]), float(ct[1]), float(ct[2]))
	if pos.distance_squared_to(target) > 0.0001:
		var up := Vector3.UP
		if absf((pos - target).normalized().dot(up)) > 0.995:
			up = Vector3.FORWARD
		_cam.look_at_from_position(pos, target, up)
	_cam.fov = clampf(float(req.get("fov", 45.0)), 15.0, 110.0)
	_env.glow_enabled = bool(req.get("bloom", true))
	_grid_node.visible = bool(req.get("grid", true))

	if _vfx != null:
		if req.has("tick") and _vfx.has_method("seek_tick"):
			_vfx.call("seek_tick", int(req.get("tick", 0)))
		elif _vfx.has_method("seek"):
			_vfx.call("seek", float(req.get("time", 0.0)))
	_sub_vp.render_target_update_mode = SubViewport.UPDATE_ONCE

func _encode_image(img: Image, codec: String) -> Dictionary:
	match codec:
		"raw_rgba":
			if img.get_format() != Image.FORMAT_RGBA8:
				img.convert(Image.FORMAT_RGBA8)
			return {"mime": "application/octet-stream", "codec": "raw_rgba", "bytes": img.get_data()}
		"webp_lossless":
			return {"mime": "image/webp", "codec": "webp_lossless", "bytes": img.save_webp_to_buffer(false)}
		"png":
			return {"mime": "image/png", "codec": "png", "bytes": img.save_png_to_buffer()}
		_:
			return {"mime": "image/jpeg", "codec": "jpeg93", "bytes": img.save_jpg_to_buffer(0.93)}

func _send_all(peer: StreamPeerTCP, buf: PackedByteArray) -> void:
	var sent := 0
	var total := buf.size()
	while sent < total and peer.get_status() == StreamPeerTCP.STATUS_CONNECTED:
		var chunk: PackedByteArray = buf if (sent == 0 and total <= 524288) else buf.slice(sent, mini(sent + 524288, total))
		var res := peer.put_partial_data(chunk)
		var err: int = res[0]
		var n: int = res[1]
		if err != OK:
			break
		sent += n
		if n == 0:
			OS.delay_usec(20)

func _on_frame_post_draw() -> void:
	if _pending_peer == null:
		return
	_pending_peer.poll()
	if _pending_peer.get_status() != StreamPeerTCP.STATUS_CONNECTED:
		_pending_peer = null
		_pending_req = {}
		return
	if _skip_draws > 0:
		_skip_draws -= 1
		_sub_vp.render_target_update_mode = SubViewport.UPDATE_ONCE
		return
	var img := _sub_vp.get_texture().get_image()
	var codec := str(_pending_req.get("codec", "jpeg"))
	var enc := _encode_image(img, codec)
	var img_bytes: PackedByteArray = enc["bytes"]

	var meta := {
		"mime": enc["mime"],
		"codec": enc["codec"],
		"width": img.get_width(),
		"height": img.get_height(),
		"driver": _driver_name,
		"method": _render_method,
		"adapter": _adapter_name,
		"frameId": int(_pending_req.get("frameId", 0)),
		"revision": int(_pending_req.get("revision", 0)),
		"time": float(_pending_req.get("time", 0.0)),
	}
	var meta_bytes := JSON.stringify(meta).to_utf8_buffer()
	var total_len := 4 + meta_bytes.size() + img_bytes.size()

	_pending_peer.put_u32(total_len)
	_pending_peer.put_u32(meta_bytes.size())
	_send_all(_pending_peer, meta_bytes)
	_send_all(_pending_peer, img_bytes)

	_pending_peer = null
	_pending_req = {}

func _process(_delta: float) -> void:
	while _server.is_connection_available():
		var peer := _server.take_connection()
		if peer:
			peer.set_no_delay(true)
			_peers.append({"peer": peer, "buf": ""})

	if _pending_peer != null:
		return

	var now_msec := Time.get_ticks_msec()
	var target_fps := 240 if (now_msec - _last_req_msec) < 500 else 30
	if Engine.max_fps != target_fps:
		Engine.max_fps = target_fps

	var i := 0
	while i < _peers.size():
		var item: Dictionary = _peers[i]
		var peer: StreamPeerTCP = item["peer"]
		peer.poll()
		var st := peer.get_status()
		if st == StreamPeerTCP.STATUS_NONE or st == StreamPeerTCP.STATUS_ERROR:
			_peers.remove_at(i)
			continue
		var avail := peer.get_available_bytes()
		if avail > 0:
			var chunk := peer.get_utf8_string(avail)
			item["buf"] = str(item["buf"]) + chunk
		var buf: String = item["buf"]
		var nl := buf.find("\n")
		if nl >= 0:
			var line := buf.substr(0, nl).strip_edges()
			item["buf"] = buf.substr(nl + 1)
			var parsed = JSON.parse_string(line)
			if typeof(parsed) == TYPE_DICTIONARY:
				_last_req_msec = now_msec
				if Engine.max_fps != 240:
					Engine.max_fps = 240
				_pending_peer = peer
				_pending_req = parsed
				_apply_request(parsed)
				_skip_draws = 1 if bool(parsed.get("reload", false)) else 0
				return
		i += 1
