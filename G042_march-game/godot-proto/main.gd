extends Node3D

# 먼 성의 깃발 — Godot Prototype
# GPT 기획 → Claude 구현

const MAP_SIZE := 100.0
const GRID_RES := 50
const NUM_SOLDIERS := 300

var camera: Camera3D
var cam_speed := 20.0
var cam_zoom := 30.0
var soldiers := []
var fortresses := {}
var fog_of_war: MeshInstance3D

# Terrain heights
var height_map := []

func _ready():
	camera = $Camera3D
	_generate_terrain()
	_place_fortresses()
	_spawn_soldiers()
	_create_fog()
	_create_river()

func _generate_terrain():
	# Procedural terrain with hills and valleys
	var plane_mesh := PlaneMesh.new()
	plane_mesh.size = Vector2(MAP_SIZE, MAP_SIZE)
	plane_mesh.subdivide_width = GRID_RES
	plane_mesh.subdivide_depth = GRID_RES
	
	var mesh_inst := MeshInstance3D.new()
	mesh_inst.mesh = plane_mesh
	
	# Green terrain material
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.35, 0.55, 0.25)
	mat.roughness = 0.9
	mesh_inst.material_override = mat
	
	$Terrain.add_child(mesh_inst)
	
	# Add mountain range (north) using CSG
	for i in range(8):
		var mountain := CSGSphere3D.new()
		mountain.radius = randf_range(3.0, 8.0)
		mountain.transform.origin = Vector3(
			randf_range(-MAP_SIZE * 0.3, MAP_SIZE * 0.3),
			mountain.radius * 0.6,
			-MAP_SIZE * 0.35 + randf_range(-5, 5)
		)
		var mtn_mat := StandardMaterial3D.new()
		mtn_mat.albedo_color = Color(0.4, 0.35, 0.3)
		mountain.material = mtn_mat
		$Terrain.add_child(mountain)

func _place_fortresses():
	# 7 fortresses matching the web prototype
	var locations = {
		"청운성": Vector3(-30, 0.5, 0),      # Player base (west)
		"적월성": Vector3(30, 0.5, 0),       # Enemy base (east)
		"솔재관": Vector3(0, 1.5, -20),      # Mountain pass (north)
		"남녘들판": Vector3(0, 0, 20),        # Southern plains
		"여울진": Vector3(0, 0.3, 0),         # River crossing (center)
		"검은고개": Vector3(15, 1.0, -15),    # Enemy approach
		"붉은들판": Vector3(-15, 0, 15),      # Player flank
	}
	
	for fname in locations:
		var pos: Vector3 = locations[fname]
		var fortress := CSGBox3D.new()
		fortress.size = Vector3(3, 2, 3)
		fortress.transform.origin = pos + Vector3(0, 1, 0)
		
		var fmat := StandardMaterial3D.new()
		if fname == "청운성":
			fmat.albedo_color = Color(0.2, 0.4, 0.8)  # Blue
		elif fname == "적월성":
			fmat.albedo_color = Color(0.8, 0.2, 0.2)  # Red
		else:
			fmat.albedo_color = Color(0.6, 0.55, 0.45)  # Neutral
		fortress.material = fmat
		
		# Tower
		var tower := CSGCylinder3D.new()
		tower.radius = 0.5
		tower.height = 3.0
		tower.transform.origin = Vector3(1.2, 1.5, 1.2)
		var tmat := StandardMaterial3D.new()
		tmat.albedo_color = fmat.albedo_color.darkened(0.2)
		tower.material = tmat
		fortress.add_child(tower)
		
		# Label
		var label := Label3D.new()
		label.text = fname
		label.font_size = 48
		label.transform.origin = Vector3(0, 3, 0)
		label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		fortress.add_child(label)
		
		$Terrain.add_child(fortress)
		fortresses[fname] = {"node": fortress, "pos": pos}

func _spawn_soldiers():
	# Spawn soldiers around player fortress
	for i in range(NUM_SOLDIERS):
		var soldier := CSGBox3D.new()
		soldier.size = Vector3(0.3, 0.8, 0.3)
		
		var side = "player" if i < NUM_SOLDIERS / 2 else "enemy"
		var base_pos: Vector3
		if side == "player":
			base_pos = fortresses["청운성"]["pos"]
		else:
			base_pos = fortresses["적월성"]["pos"]
		
		soldier.transform.origin = base_pos + Vector3(
			randf_range(-5, 5), 0.4, randf_range(-5, 5)
		)
		
		var smat := StandardMaterial3D.new()
		smat.albedo_color = Color(0.2, 0.3, 0.9) if side == "player" else Color(0.9, 0.2, 0.2)
		soldier.material = smat
		
		$Terrain.add_child(soldier)
		soldiers.append({"node": soldier, "side": side, "target": Vector3.ZERO})

func _create_river():
	# River flowing east-west through center
	var river := CSGBox3D.new()
	river.size = Vector3(MAP_SIZE * 0.8, 0.1, 4.0)
	river.transform.origin = Vector3(0, 0.05, 5)
	var rmat := StandardMaterial3D.new()
	rmat.albedo_color = Color(0.2, 0.4, 0.7, 0.7)
	rmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	river.material = rmat
	$Terrain.add_child(river)

func _create_fog():
	# Simple fog plane (will be refined)
	fog_of_war = MeshInstance3D.new()
	var fog_mesh := PlaneMesh.new()
	fog_mesh.size = Vector2(MAP_SIZE, MAP_SIZE)
	fog_of_war.mesh = fog_mesh
	fog_of_war.transform.origin = Vector3(0, 10, 0)
	var fog_mat := StandardMaterial3D.new()
	fog_mat.albedo_color = Color(0.1, 0.1, 0.15, 0.6)
	fog_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	fog_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	fog_of_war.material_override = fog_mat
	fog_of_war.visible = false  # Toggle with F key
	add_child(fog_of_war)

func _process(delta):
	_handle_camera(delta)

func _handle_camera(delta):
	var input_dir := Vector3.ZERO
	if Input.is_action_pressed("ui_right"): input_dir.x += 1
	if Input.is_action_pressed("ui_left"): input_dir.x -= 1
	if Input.is_action_pressed("ui_up"): input_dir.z -= 1
	if Input.is_action_pressed("ui_down"): input_dir.z += 1
	
	camera.transform.origin += input_dir * cam_speed * delta

func _input(event):
	# Zoom with mouse wheel
	if event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP:
			cam_zoom = max(10, cam_zoom - 2)
			camera.transform.origin.y = cam_zoom
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			cam_zoom = min(60, cam_zoom + 2)
			camera.transform.origin.y = cam_zoom
	
	# Toggle fog with F
	if event is InputEventKey and event.pressed and event.keycode == KEY_F:
		fog_of_war.visible = !fog_of_war.visible
