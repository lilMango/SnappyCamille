"""Generate a MakeHuman (MPFB) character from a JSON spec.
Usage: Blender --background --python chargen.py -- spec.json outdir
Writes <name>.blend, <name>.glb (rigged, game-engine skin) and preview_<name>.png."""
import bpy, sys, json, os, math, traceback
from mathutils import Vector

spec_path, outdir = sys.argv[sys.argv.index("--") + 1:][:2]
spec = json.load(open(spec_path))
name = spec["name"]
os.makedirs(outdir, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

from bl_ext.blender_org.mpfb.services import HumanService  # noqa: E402

info = HumanService._create_default_human_info_dict()
info.setdefault("alternative_materials", {})
info.setdefault("color_adjustments", {})
for k, v in spec.items():
    if k == "phenotype":
        info["phenotype"].update({kk: vv for kk, vv in v.items() if kk != "race"})
        if "race" in v: info["phenotype"]["race"].update(v["race"])
    elif k not in ("name", "export", "offsets", "trim"):
        info[k] = v
info["name"] = name
settings = HumanService.get_default_deserialization_settings()
settings["subdiv_levels"] = 0
settings["material_instances"] = "NEVER"
try:
    basemesh = HumanService.deserialize_from_dict(info, settings)
except Exception:
    traceback.print_exc(); sys.exit(2)
print("BASEMESH", basemesh.name, len(basemesh.data.vertices))
for o in bpy.data.objects: print("  OBJ", o.type, o.name, len(o.data.vertices) if o.type == "MESH" else "")

# trim hidden parts of inner garments (e.g. sweater sleeves under a long-sleeved cardigan)
import bmesh
for key, rule in spec.get("trim", {}).items():
    for o in bpy.data.objects:
        if o.type == "MESH" and o.name.endswith(key):
            bm = bmesh.new(); bm.from_mesh(o.data)
            mw = o.matrix_world
            kill = [v for v in bm.verts if abs((mw @ v.co).x) > rule.get("maxAbsX", 99)]
            bmesh.ops.delete(bm, geom=kill, context="VERTS")
            bm.to_mesh(o.data); bm.free()
            print("TRIM", o.name, len(kill))
# push layered garments apart along their normals to stop poke-through
for key, amount in spec.get("offsets", {}).items():
    for o in bpy.data.objects:
        if o.type == "MESH" and o.name.endswith(key):
            m = o.modifiers.new("layer_offset", "DISPLACE")
            m.strength = amount; m.mid_level = 0.0
            print("OFFSET", o.name, amount)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(outdir, f"{name}.blend"))

# --- preview render: front + three-quarter, soft studio light ---
scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x, scene.render.resolution_y = 900, 1200
scene.render.film_transparent = False
world = bpy.data.worlds.new("w"); scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.08, 0.075, 0.09, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
def light(kind, loc, energy, size=2.0, color=(1, 1, 1)):
    ld = bpy.data.lights.new(kind + str(len(bpy.data.lights)), kind)
    ld.energy = energy; ld.color = color
    if kind == "AREA": ld.size = size
    lo = bpy.data.objects.new(ld.name, ld); scene.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (Vector((0, 0, 1)).rotation_difference(Vector(loc) - Vector((0, 0, 1.0)))).to_euler()
light("AREA", (-2.2, -2.6, 2.4), 650, 2.5, (1.0, 0.95, 0.9))
light("AREA", (2.6, -1.8, 1.6), 220, 3.0, (0.85, 0.9, 1.0))
light("AREA", (0.8, 2.8, 2.6), 500, 2.0, (0.9, 0.95, 1.0))
cam_d = bpy.data.cameras.new("cam"); cam_d.lens = 70
cam = bpy.data.objects.new("cam", cam_d); scene.collection.objects.link(cam); scene.camera = cam
top = max((o.matrix_world @ Vector(c)).z for o in bpy.data.objects if o.type == "MESH" for c in o.bound_box)
for tag, ang, dist, aim, lens in (("full", -0.35, top * 1.85, top * 0.5, 55), ("face", -0.5, 1.0, top - 0.11, 85)):
    cam_d.lens = lens
    cam.location = (math.sin(ang) * -dist, -math.cos(ang) * dist, aim)
    d = Vector((0, 0, aim)) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(outdir, f"preview_{name}_{tag}.png")
    bpy.ops.render.render(write_still=True)
print("TOP", round(top, 3))

# --- export glTF (skinned, modifiers applied, Y-up), web-sized textures ---
mx = spec.get("export", {}).get("maxTex", 0)
if mx:
    for img in bpy.data.images:
        if img.size[0] > mx or img.size[1] > mx:
            f = mx / max(img.size[0], img.size[1])
            img.scale(max(1, int(img.size[0] * f)), max(1, int(img.size[1] * f)))
bpy.ops.export_scene.gltf(filepath=os.path.join(outdir, f"{name}.glb"), export_format="GLB", export_apply=True, export_skins=True, export_animations=False, export_yup=True, use_visible=True, export_image_format="JPEG" if mx else "AUTO", export_jpeg_quality=88, export_lights=False, export_cameras=False)
print("EXPORTED", os.path.getsize(os.path.join(outdir, f"{name}.glb")))
