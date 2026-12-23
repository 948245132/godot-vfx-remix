extends SceneTree

func _init():
	var args := OS.get_cmdline_user_args()
	if args.size() < 1:
		printerr("VERIFY_FAIL: missing effect id")
		quit(2)
		return
	var effect_id: String = args[0]
	var base_dir := "res://compiled/" + effect_id
	var shader_dir := DirAccess.open(base_dir + "/shaders")
	var shader_count := 0
	var shader_errors := 0
	if shader_dir:
		shader_dir.list_dir_begin()
		var fname := shader_dir.get_next()
		while fname != "":
			if fname.ends_with(".gdshader"):
				var sh = load(base_dir + "/shaders/" + fname)
				if sh == null or not (sh is Shader):
					printerr("SHADER_LOAD_FAIL: " + fname)
					shader_errors += 1
				else:
					var _u: Array = (sh as Shader).get_shader_uniform_list()
					shader_count += 1
			fname = shader_dir.get_next()
		shader_dir.list_dir_end()
	var scene_path := base_dir + "/" + effect_id + ".tscn"
	var packed = load(scene_path)
	if packed == null or not (packed is PackedScene):
		printerr("SCENE_LOAD_FAIL: " + scene_path)
		quit(3)
		return
	var inst: Node = (packed as PackedScene).instantiate()
	if inst == null:
		printerr("SCENE_INSTANTIATE_FAIL")
		quit(4)
		return
	root.add_child(inst)
	if inst.has_method("_load_and_build") and not bool(inst.get("_initialized")):
		inst.call("_load_and_build")
	if inst.has_method("seek"):
		inst.call("seek", 0.0)
		inst.call("seek", 0.5)
	var mesh_nodes := 0
	var multi_nodes := 0
	for child in inst.find_children("*", "", true, false):
		if child is MeshInstance3D and (child as MeshInstance3D).mesh != null:
			mesh_nodes += 1
		elif child is MultiMeshInstance3D and (child as MultiMeshInstance3D).multimesh != null:
			multi_nodes += 1
	print("GODOT_VERIFY_OK effect=%s shaders=%d shader_errors=%d meshes=%d multimeshes=%d" % [effect_id, shader_count, shader_errors, mesh_nodes, multi_nodes])
	quit(0 if shader_errors == 0 else 5)
