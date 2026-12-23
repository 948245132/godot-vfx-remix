extends Node

## Batch-bakes real Metal 4.0 GPU 256x192 WebP thumbnails for decomposed VFX modules.
## Samples 7 timestamps per module, scores visible coverage + contrast - overexposure,
## and saves the clearest peak frame automatically (never blank frame 0!).

var _jobs: Array = []
var _job_idx := 0
var _sample_idx := 0
var _sample_times: Array[float] = [0.15, 0.28, 0.42, 0.56, 0.70, 0.84]

var _sub_vp := SubViewport.new()
var _scene_root := Node3D.new()
var _cam := Camera3D.new()
var _env := Environment.new()
var _vfx: Node3D = null

var _best_score := -999.0
var _best_img: Image = null
var _best_time := 0.5
var _best_cov := 0.0
var _stats := {}
var _jobs_path := ""
var _wait_frames := 0

func _ready() -> void:
	var win := get_window()
	win.transparent = true
	win.transparent_bg = true
	win.borderless = true
	win.unfocusable = true
	win.always_on_top = true
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	DisplayServer.window_set_size(Vector2i(1, 1))
	DisplayServer.window_set_position(Vector2i(8, 44))

	var args := OS.get_cmdline_user_args()
	if args.size() < 1:
		get_tree().quit(2)
		return
	_jobs_path = args[0]
	var parsed = JSON.parse_string(FileAccess.get_file_as_string(_jobs_path))
	if typeof(parsed) != TYPE_ARRAY:
		get_tree().quit(3)
		return
	_jobs = parsed

	_sub_vp.own_world_3d = true
	_sub_vp.size = Vector2i(256, 192)
	_sub_vp.msaa_3d = Viewport.MSAA_2X
	_sub_vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	add_child(_sub_vp)
	_sub_vp.add_child(_scene_root)

	_env.background_mode = Environment.BG_COLOR
	_env.background_color = Color(0.035, 0.043, 0.063, 1.0)
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	_env.ambient_light_color = Color(0.55, 0.62, 0.75, 1.0)
	_env.ambient_light_energy = 0.65
	_env.tonemap_mode = Environment.TONE_MAPPER_ACES
	_env.glow_enabled = true
	_env.glow_normalized = true
	_env.glow_intensity = 0.45
	_env.glow_strength = 0.85
	_env.glow_bloom = 0.0
	_env.glow_hdr_threshold = 0.95
	var we := WorldEnvironment.new()
	we.environment = _env
	_scene_root.add_child(we)

	var dl := DirectionalLight3D.new()
	dl.rotation_degrees = Vector3(-52, 35, 0)
	_scene_root.add_child(dl)

	_cam.fov = 45.0
	_cam.near = 0.05
	_cam.far = 300.0
	_scene_root.add_child(_cam)
	_cam.current = true

	_start_job()

func _set_camera_for_role(role: String) -> void:
	match role:
		"sigil", "crack", "shockwave":
			_cam.look_at_from_position(Vector3(0.0, 4.4, 3.0), Vector3(0.0, 0.1, 0.0), Vector3.UP)
		"beam", "slash":
			_cam.look_at_from_position(Vector3(3.6, 2.2, 5.8), Vector3(0.0, 0.6, 0.0), Vector3.UP)
		"vortex", "smoke":
			_cam.look_at_from_position(Vector3(3.0, 2.0, 4.8), Vector3(0.0, 0.8, 0.0), Vector3.UP)
		_:
			_cam.look_at_from_position(Vector3(2.8, 2.1, 4.6), Vector3(0.0, 0.5, 0.0), Vector3.UP)

func _start_job() -> void:
	if _vfx != null:
		_scene_root.remove_child(_vfx)
		_vfx.queue_free()
		_vfx = null
	if _job_idx >= _jobs.size():
		var stats_path := _jobs_path.get_base_dir().path_join("thumb_stats.json")
		var fa := FileAccess.open(stats_path, FileAccess.WRITE)
		if fa:
			fa.store_string(JSON.stringify(_stats, "\t"))
			fa.close()
		print("THUMBS_BAKED_OK count=%d" % _jobs.size())
		get_tree().quit(0)
		return

	var job: Dictionary = _jobs[_job_idx]
	_set_camera_for_role(str(job.get("role", "other")))
	_best_score = -999.0
	_best_img = null
	_best_time = float(job.get("duration", 2.0)) * 0.4
	_best_cov = 0.0
	_sample_idx = 0

	var packed = ResourceLoader.load(str(job["scenePath"]), "PackedScene", ResourceLoader.CACHE_MODE_IGNORE)
	if packed is PackedScene:
		_vfx = (packed as PackedScene).instantiate() as Node3D
		if _vfx:
			_vfx.set("playing", false)
			_scene_root.add_child(_vfx)
			if _vfx.has_method("_load_and_build") and not bool(_vfx.get("_initialized")):
				_vfx.call("_load_and_build")
			_seek_sample()
			return
	_job_idx += 1
	_start_job()

func _seek_sample() -> void:
	var job: Dictionary = _jobs[_job_idx]
	var dur := float(job.get("duration", 2.0))
	var t := dur * _sample_times[_sample_idx]
	if _vfx and _vfx.has_method("seek"):
		_vfx.call("seek", t)
	_wait_frames = 2 if _sample_idx == 0 else 1

func _score_image(img: Image) -> Dictionary:
	# Stride sample every 4px (64x48 = 3072 samples) for ultra-fast frame scoring
	var w := img.get_width()
	var h := img.get_height()
	var bg := Color(0.035, 0.043, 0.063)
	var active := 0
	var over := 0
	var energy := 0.0
	var total := 0
	for y in range(0, h, 4):
		for x in range(0, w, 4):
			var c := img.get_pixel(x, y)
			var diff := absf(c.r - bg.r) + absf(c.g - bg.g) + absf(c.b - bg.b)
			total += 1
			if diff > 0.06:
				active += 1
				var lum := c.r * 0.299 + c.g * 0.587 + c.b * 0.114
				energy += lum
				if c.r > 0.96 and c.g > 0.96 and c.b > 0.96:
					over += 1
	var cov := float(active) / float(maxi(1, total))
	var over_ratio := float(over) / float(maxi(1, total))
	var mean_e := energy / float(maxi(1, active))
	# Ideal coverage around 10%~55%, strong energy, low white-out overexposure
	var cov_score := 1.0 - absf(cov - 0.28) * 1.8 if cov > 0.005 else -1.0
	var score := cov_score * 0.5 + mean_e * 0.5 - over_ratio * 0.9
	return {"score": score, "cov": cov}

func _process(_delta: float) -> void:
	if _vfx == null:
		return
	_wait_frames -= 1
	if _wait_frames > 0:
		return

	var job: Dictionary = _jobs[_job_idx]
	var dur := float(job.get("duration", 2.0))
	var t := dur * _sample_times[_sample_idx]
	var img := _sub_vp.get_texture().get_image()
	var res := _score_image(img)
	var sc: float = res["score"]
	if _best_img == null or sc > _best_score:
		_best_score = sc
		_best_img = img.duplicate()
		_best_time = t
		_best_cov = res["cov"]

	_sample_idx += 1
	if _sample_idx < _sample_times.size():
		_seek_sample()
	else:
		if _best_img != null:
			var webp := _best_img.save_webp_to_buffer(false)
			var fa := FileAccess.open(str(job["outWebp"]), FileAccess.WRITE)
			if fa:
				fa.store_buffer(webp)
				fa.close()
		_stats[str(job["id"])] = {"bestTime": snappedf(_best_time, 0.01), "coverage": snappedf(_best_cov, 0.0001)}
		_job_idx += 1
		_start_job()
