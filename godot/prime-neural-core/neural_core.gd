extends Node3D
## Original, standalone visual laboratory. No camera, microphone or network input.
## Future web integration should transmit only a small, allowlisted visual state.
var shell: Node3D
var core: MeshInstance3D
var orbit: Node3D
var clock := 0.0

func glow(color: Color, transparent := false) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.albedo_color = color
	if transparent:
		material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	return material

func sphere(radius: float, color: Color, parent: Node3D) -> MeshInstance3D:
	var item := MeshInstance3D.new()
	var shape := SphereMesh.new()
	shape.radius = radius
	shape.height = radius * 2.0
	shape.radial_segments = 48
	shape.rings = 24
	item.mesh = shape
	item.material_override = glow(color, color.a < 1.0)
	parent.add_child(item)
	return item

func ring(radius: float, tilt: Vector3, color: Color, parent: Node3D) -> void:
	var instance := MeshInstance3D.new()
	var mesh := ImmediateMesh.new()
	mesh.surface_begin(Mesh.PRIMITIVE_LINE_STRIP, glow(color, color.a < 1.0))
	for i in range(129):
		var a := TAU * float(i) / 128.0
		mesh.surface_add_vertex(Vector3(cos(a) * radius, 0.0, sin(a) * radius))
	mesh.surface_end()
	instance.mesh = mesh
	instance.rotation = tilt
	parent.add_child(instance)

func _ready() -> void:
	var cam := Camera3D.new()
	add_child(cam)
	cam.position = Vector3(0.0, 0.0, 6.6)
	cam.current = true
	shell = Node3D.new()
	add_child(shell)
	orbit = Node3D.new()
	add_child(orbit)
	core = sphere(0.48, Color(0.33, 0.98, 0.70), self)
	sphere(0.74, Color(0.06, 0.55, 0.33, 0.20), self)
	for i in range(12):
		ring(1.45, Vector3(0.0, 0.0, PI * float(i) / 12.0), Color(0.16, 0.85, 0.55, 0.42), shell)
	for i in range(1, 10):
		var latitude := PI * float(i) / 10.0
		var latitude_node := Node3D.new()
		latitude_node.position.y = 1.45 * cos(latitude)
		shell.add_child(latitude_node)
		ring(1.45 * sin(latitude), Vector3.ZERO, Color(0.18, 0.85, 0.57, 0.4), latitude_node)
	for i in range(3):
		ring(1.8 + 0.13 * i, Vector3(0.3 + 0.62 * i, 0.5 * i, 0.6 * i), Color(0.27, 1.0, 0.72, 0.67), orbit)
	for i in range(64):
		var y := 1.0 - 2.0 * (float(i) + 0.5) / 64.0
		var a := float(i) * PI * (3.0 - sqrt(5.0))
		var r := sqrt(1.0 - y * y)
		var node := sphere(0.025, Color(0.56, 1.0, 0.81), shell)
		node.position = Vector3(cos(a) * r, y, sin(a) * r) * 1.45
	var ui := CanvasLayer.new()
	add_child(ui)
	var title := Label.new()
	title.text = "J.A.R.V.I.S. PRIME  /  NEURAL CORE"
	title.position = Vector2(24.0, 20.0)
	title.add_theme_color_override("font_color", Color(0.58, 1.0, 0.8))
	ui.add_child(title)
	var caption := Label.new()
	caption.text = "Laboratório visual · arraste para girar"
	caption.position = Vector2(24.0, 48.0)
	ui.add_child(caption)

func _process(delta: float) -> void:
	clock += delta
	shell.rotate_y(delta * 0.15)
	orbit.rotate_z(delta * 0.10)
	core.scale = Vector3.ONE * (1.0 + 0.08 * sin(clock * 1.8))

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
		shell.rotate_y(event.relative.x * 0.006)
		shell.rotate_x(event.relative.y * 0.006)
	elif event is InputEventScreenDrag:
		shell.rotate_y(event.relative.x * 0.006)
		shell.rotate_x(event.relative.y * 0.006)
