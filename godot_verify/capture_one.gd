extends Node3D

var _frames := 0
var _out_path := ""
var _effect_id := "flame-magic-bolt"
var _seek_t := 0.8
var _vfx: Node3D = null

func _ready():
	var args := OS.get_cmdline_user_args()
	if args.size() >= 1: _effect_id = args[0]
	if args.size() >= 2: _seek_t = float(args[1])
	if args.size() >= 3: _out_path = args[2]

	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.035, 0.043, 0.063, 1.0)
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.0
	env.glow_enabled = true
	env.glow_normalized = true
	env.glow_intensity = 0.85
	env.glow_strength = 1.05
	env.glow_bloom = 0.25
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	env.glow_hdr_threshold = 0.9

	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	var cam := Camera3D.new()
	cam.fov = 45.0
	add_child(cam)
	cam.look_at_from_position(Vector3(3.2, 2.4, 5.4), Vector3(0, 0.6, 0), Vector3.UP)
	cam.current = true

	var packed = load("res://compiled/" + _effect_id + "/" + _effect_id + ".tscn")
	if packed is PackedScene:
		_vfx = (packed as PackedScene).instantiate() as Node3D
		_vfx.set("playing", false)
		add_child(_vfx)
		if _vfx.has_method("seek"):
			_vfx.call("seek", _seek_t)

func _process(_delta):
	_frames += 1
	if _vfx and _vfx.has_method("seek"):
		_vfx.call("seek", _seek_t)
	if _frames == 4:
		var img := get_viewport().get_texture().get_image()
		img.save_png(_out_path)
		print("CAPTURED_OK ", _out_path, " ", img.get_width(), "x", img.get_height())
		get_tree().quit(0)
