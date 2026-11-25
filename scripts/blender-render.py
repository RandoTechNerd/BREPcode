# Run with:  python scripts/blender-render.py <shot.glb> <out.png> [--camera=camera.json] [--samples=256]
#        or: python scripts/blender-render.py <scene.glb> --shots=hero,front,back   (each <name>.camera.json -> <name>.png)
#                                             [--scale=1] [--backdrop=white|#rrggbb] [--blender=path] [--fast]
#
# A path-traced product shot of a BREPcode scene, in Blender Cycles: what the
# app's live renderer cannot do (light bouncing between parts, soft area
# shadows, real reflections in chrome, glass you see into). Make the scene
# with the render tool's glb: true; it writes <name>.glb and <name>.camera.json
# beside the picture. --camera takes either that file or the camera
# scripts/camera-match.py solved from a reference photo, so the Cycles render
# lands on the photo pixel for pixel (then compare-shot.py --raw).
#
# Materials are made here from each part's finish and colour (carried in the
# GLB as extras), tuned against product photos: they are the ones to change
# when a finish looks wrong, in FINISH below, not in the model.
#
# This file is two things: run with python it finds Blender and runs itself
# inside it (blender -b -P this.py -- args); inside Blender it builds and renders.
import sys, os, json, subprocess, math

if "bpy" not in sys.modules:
    try:
        import bpy  # noqa: F401
    except ImportError:
        args = sys.argv[1:]
        exe = next((a.split("=", 1)[1] for a in args if a.startswith("--blender=")), None)
        if not exe:
            cands = [r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe", r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe",
                     "/Applications/Blender.app/Contents/MacOS/Blender", "blender"]
            exe = next((c for c in cands if c == "blender" or os.path.exists(c)), "blender")
        r = subprocess.run([exe, "-b", "--factory-startup", "-P", os.path.abspath(__file__), "--", *args])
        sys.exit(r.returncode)

import bpy
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
pos = [a for a in argv if not a.startswith("--")]
opt = dict((a[2:].split("=", 1) + [True])[:2] for a in argv if a.startswith("--"))
GLB = os.path.abspath(pos[0]); OUT = os.path.abspath(pos[1]) if len(pos) > 1 else None
camFile = opt.get("camera") or GLB[:-4] + ".camera.json"
SAMPLES = int(opt.get("samples", 256))
SCALE = float(opt.get("scale", 1))

# ---- the finishes: Principled BSDF settings per finish (colour comes from the part unless set here)
FINISH = {
    "chrome":      dict(metallic=1, roughness=0.035, color=(0.93, 0.94, 0.95)),
    "nickel":      dict(metallic=1, roughness=0.22, color=(0.72, 0.68, 0.61)),
    "brushed":     dict(metallic=1, roughness=0.28, anisotropic=0.7, color=(0.78, 0.79, 0.8)),
    "steel":       dict(metallic=1, roughness=0.3, color=(0.72, 0.73, 0.74)),
    "metal":       dict(metallic=1, roughness=0.3),
    "aluminium":   dict(metallic=1, roughness=0.35, color=(0.86, 0.87, 0.88)),
    "brass":       dict(metallic=1, roughness=0.25, color=(0.9, 0.7, 0.38)),
    "copper":      dict(metallic=1, roughness=0.25, color=(0.93, 0.55, 0.42)),
    "anodised":    dict(metallic=1, roughness=0.4),
    "black-oxide": dict(metallic=1, roughness=0.45, color=(0.05, 0.05, 0.055)),
    # painted sheet steel as on appliances: a satin base under a glossy clear coat
    "powder-coat": dict(roughness=0.42, coat=0.75, coat_roughness=0.09),
    "enamel":      dict(roughness=0.2, coat=1.0, coat_roughness=0.03),
    "gloss":       dict(roughness=0.16, coat=0.6, coat_roughness=0.05),
    "plastic":     dict(roughness=0.38),
    "matte":       dict(roughness=0.75),
    "rubber":      dict(roughness=0.82, specular=0.25),
    "silicone":    dict(roughness=0.6, specular=0.3),
    "tpu":         dict(roughness=0.62, sheen=0.4, specular=0.35),
    "printed":     dict(roughness=0.5), "pla": dict(roughness=0.45), "petg": dict(roughness=0.3),
    "wood":        dict(roughness=0.5, coat=0.3, coat_roughness=0.3),
    "ptfe":        dict(roughness=0.55),
    "pcb":         dict(roughness=0.4, coat=0.4, coat_roughness=0.2),
    # clear parts: tinted by their colour, lightened so a dark "smoky" colour still lets the eye in
    "glass":       dict(transmission=1, roughness=0.02, ior=1.49, clear=True),
    "clear":       dict(transmission=1, roughness=0.03, ior=1.49, clear=True),
    "lamp":        dict(roughness=0.2, coat=0.6, coat_roughness=0.05, emission=6.0),
}

# ---- the surfaces: the fine texture of each finish, the same kinds and sizes as viewer/surface.js (SURFACE there).
# kind, the size of one feature in mm, and the bump height in metres for depth 0.3 (scaled by the finish's depth)
SURFACE = {
    "brushed": ("brushed", 0.22), "steel": ("brushed", 0.12), "copper": ("brushed", 0.08), "brass": ("brushed", 0.08),
    "metal": ("bead", 0.25), "aluminium": ("bead", 0.3), "anodised": ("bead", 0.3), "black-oxide": ("bead", 0.25), "nickel": ("bead", 0.08),
    "powder-coat": ("peel", 0.07), "enamel": ("peel", 0.03),
    "plastic": ("stipple", 0.2), "matte": ("stipple", 0.15), "pcb": ("stipple", 0.12),
    "rubber": ("grain", 0.35), "silicone": ("grain", 0.3), "tpu": ("grain", 0.3),
    "wood": ("wood", 0.25),
}
#            noise scale per mm (x, y, z)   detail  bump distance (m)  roughness swing
KIND = {
    "brushed": ((0.05, 9.0, 9.0),           8, 5e-6,  0.25),
    "bead":    ((40.0, 40.0, 40.0),         2, 4e-6,  0.2),
    "peel":    ((0.7, 0.7, 0.7),            2, 6e-5,  0.1),
    "stipple": ((6.0, 6.0, 6.0),            3, 4e-5,  0.15),
    "grain":   ((8.0, 8.0, 8.0),            6, 3e-5,  0.25),
    "wood":    ((0.2, 0.2, 0.2),            3, 3e-5,  0.2),
}

def add_surface(m, b, finish, layer=None):
    """Bump (and roughness swing) from the finish's texture, in world millimetres; layer = (up, off, h) for a print"""
    nt = m.node_tree; N = nt.nodes; L = nt.links
    s = SURFACE.get(finish)
    if not s and not layer: return
    geo = N.new("ShaderNodeNewGeometry")
    mm = N.new("ShaderNodeVectorMath"); mm.operation = "SCALE"; mm.inputs["Scale"].default_value = 1000.0
    L.new(geo.outputs["Position"], mm.inputs[0])
    height = None; dist = 0
    if layer:
        up, off, h = layer
        dot = N.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"; dot.inputs[1].default_value = tuple(up)
        L.new(mm.outputs[0], dot.inputs[0])
        t = N.new("ShaderNodeMath"); t.operation = "MULTIPLY_ADD"; t.inputs[1].default_value = math.pi / h; t.inputs[2].default_value = off * math.pi / h
        L.new(dot.outputs["Value"], t.inputs[0])
        sn = N.new("ShaderNodeMath"); sn.operation = "SINE"; L.new(t.outputs[0], sn.inputs[0])
        ab = N.new("ShaderNodeMath"); ab.operation = "ABSOLUTE"; L.new(sn.outputs[0], ab.inputs[0])
        height = ab.outputs[0]; dist = h * 0.0002            # a 0.2 mm bead stands about 0.04 mm proud
    elif s:
        kind, depth = s
        scale, detail, d0, swing = KIND[kind]
        mp = N.new("ShaderNodeVectorMath"); mp.operation = "MULTIPLY"; mp.inputs[1].default_value = scale
        L.new(mm.outputs[0], mp.inputs[0])
        if kind == "wood":
            tex = N.new("ShaderNodeTexWave"); tex.wave_type = "BANDS"; tex.bands_direction = "Y"
            tex.inputs["Scale"].default_value = 1.0; tex.inputs["Distortion"].default_value = 6.0; tex.inputs["Detail"].default_value = detail
            L.new(mp.outputs[0], tex.inputs["Vector"])
            # the grain darkens the wood along its lines
            mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"; mix.inputs["Factor"].default_value = 0.35
            mix.inputs["A"].default_value = b.inputs["Base Color"].default_value[:]
            L.new(tex.outputs["Color"], mix.inputs["B"]); L.new(mix.outputs["Result"], b.inputs["Base Color"])
            out = tex.outputs["Fac"]
        else:
            tex = N.new("ShaderNodeTexNoise"); tex.inputs["Scale"].default_value = 1.0; tex.inputs["Detail"].default_value = detail
            L.new(mp.outputs[0], tex.inputs["Vector"])
            out = tex.outputs["Fac"]
        height = out; dist = d0 * depth / 0.3
        # roughness wanders across the texture
        r0 = b.inputs["Roughness"].default_value
        mr = N.new("ShaderNodeMapRange"); mr.inputs["To Min"].default_value = r0 * (1 - swing); mr.inputs["To Max"].default_value = min(1, r0 * (1 + swing))
        L.new(out, mr.inputs["Value"]); L.new(mr.outputs["Result"], b.inputs["Roughness"])
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 1.0; bump.inputs["Distance"].default_value = dist
    L.new(height, bump.inputs["Height"]); L.new(bump.outputs["Normal"], b.inputs["Normal"])
    # orange peel is IN the clear coat: the coat follows it
    if s and s[0] == "peel" and "Coat Normal" in b.inputs: L.new(bump.outputs["Normal"], b.inputs["Coat Normal"])

# THE STUDIO, shared with the app's own path tracer: viewer/studio.json (lights, world, exposure, finishes). The
# table above is the fallback for a copy of this script without the viewer folder beside it.
STUDIO = {}
try:
    STUDIO = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "viewer", "studio.json"), encoding="utf8"))
    for k_, v_ in STUDIO.get("finish", {}).items():
        FINISH[k_] = {kk: (tuple(vv) if isinstance(vv, list) else vv) for kk, vv in v_.items()}
except Exception as e_:
    print("[blender-render] no viewer/studio.json, built-in studio:", e_)

def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hex_color(h, dflt=(0.8, 0.8, 0.8)):
    h = (h or "").lstrip("#")
    if len(h) == 3: h = "".join(ch * 2 for ch in h)
    if len(h) < 6: return dflt
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))

def set_in(node, names, v):
    for n in names:
        if n in node.inputs:
            node.inputs[n].default_value = v
            return

def make_material(name, finish, color, layer=None):
    f = FINISH.get(finish, dict(roughness=0.5))
    m = bpy.data.materials.new(f"{name}:{finish or 'matte'}")
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    col = f.get("color") or color
    if f.get("clear"):
        # a smoky colour as transmission tint: keep its hue, but no darker than a light grey or nothing shows through
        col = tuple(0.25 + 0.75 * c ** 0.5 for c in col) if max(col) < 0.2 else col
    set_in(b, ["Base Color"], (*col, 1))
    set_in(b, ["Metallic"], f.get("metallic", 0))
    set_in(b, ["Roughness"], f.get("roughness", 0.5))
    if "specular" in f: set_in(b, ["Specular IOR Level", "Specular"], f["specular"])
    if "anisotropic" in f: set_in(b, ["Anisotropic"], f["anisotropic"])
    if "coat" in f:
        set_in(b, ["Coat Weight", "Clearcoat"], f["coat"])
        set_in(b, ["Coat Roughness", "Clearcoat Roughness"], f.get("coat_roughness", 0.05))
    if "sheen" in f: set_in(b, ["Sheen Weight", "Sheen"], f["sheen"])
    if "transmission" in f:
        set_in(b, ["Transmission Weight", "Transmission"], f["transmission"])
        set_in(b, ["IOR"], f.get("ior", 1.45))
    if "emission" in f:
        set_in(b, ["Emission Color", "Emission"], (*col, 1))
        set_in(b, ["Emission Strength"], f["emission"])
    if "nosurface" not in opt:
        try: add_surface(m, b, finish, layer)
        except Exception as e: print("[blender-render] surface skipped:", finish, e)
    return m

# ---- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)
# the GLB is millimetres, Z up; the importer turned it Y-up -> Z-up: undo that and scale to metres
root = bpy.data.objects.new("brepcode", None)
sc.collection.objects.link(root)
for o in list(sc.objects):
    if o is not root and o.parent is None:
        o.parent = root
root.matrix_world = Matrix.Scale(0.001, 4) @ Matrix.Rotation(-math.pi / 2, 4, "X")
bpy.context.view_layer.update()

cache = {}
lo = Vector((1e9, 1e9, 1e9)); hi = Vector((-1e9, -1e9, -1e9))
for o in sc.objects:
    if o.type != "MESH": continue
    finish = str(o.get("finish", "") or o.data.get("finish", "") or "")
    color = hex_color(str(o.get("color", "") or o.data.get("color", "") or ""))
    if not o.get("color") and o.data.materials and o.data.materials[0]:
        try:
            bs = next(n for n in o.data.materials[0].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            color = tuple(bs.inputs["Base Color"].default_value[:3])
        except Exception: pass
    # a printed part's layer lines: which way is up in its print pose (the render tool's GLB extras)
    lu = o.get("layerUp") or o.data.get("layerUp")
    layer = (tuple(float(v) for v in lu), float(o.get("layerOff", 0) or 0), float(o.get("layerH", 0.2) or 0.2)) if lu else None
    key = (finish, tuple(round(c, 4) for c in color), layer)
    if key not in cache: cache[key] = make_material(o.name, finish, color, layer)
    o.data.materials.clear(); o.data.materials.append(cache[key])
    for p in o.data.polygons: p.use_smooth = True
    try:
        o.data.set_sharp_from_angle(angle=math.radians(35))
    except Exception:
        mod = o.modifiers.new("smooth", "SMOOTH_BY_ANGLE") if hasattr(bpy.types, "NodesModifier") else None
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
centre = (lo + hi) / 2
size = max((hi - lo).length, 0.05)
print(f"[blender-render] {len(cache)} materials, scene {tuple(round(v, 3) for v in (hi - lo))} m")

def render_shot(camFile, OUT):
    # a fresh camera, lights and floor for each shot (the soft boxes stand round the camera's side of the model)
    for o_ in [o_ for o_ in sc.objects if o_.type in ("LIGHT", "CAMERA") or o_.name.startswith("floor")]:
        bpy.data.objects.remove(o_, do_unlink=True)
    # ---- camera: model mm (the render tool's frame) -> metres
    cam_spec = json.load(open(camFile, encoding="utf8"))
    cs = cam_spec.get("camera", cam_spec)
    W = int(cam_spec.get("width", cs.get("width", 1600)) * SCALE); H = int(cam_spec.get("height", cs.get("height", 1200)) * SCALE)
    if "width" in opt: W = int(opt["width"])
    if "height" in opt: H = int(opt["height"])
    camd = bpy.data.cameras.new("cam")
    camd.sensor_fit = "VERTICAL"; camd.sensor_height = 24
    camd.lens = float(cs.get("lens", 50))
    sh = cs.get("shift", [0, 0])
    camd.shift_x = float(sh[0]) * W / max(W, H) if sh else 0
    camd.shift_y = -float(sh[1]) * H / max(W, H) if sh else 0
    camd.clip_start = 0.01; camd.clip_end = 100
    cam = bpy.data.objects.new("cam", camd); sc.collection.objects.link(cam)
    p = Vector(cs["position"]) * 0.001; t = Vector(cs["target"]) * 0.001; up = Vector(cs.get("up", [0, 0, 1]))
    fwd = (t - p).normalized(); right = fwd.cross(up).normalized(); up2 = right.cross(fwd)
    cam.matrix_world = Matrix((
        (right.x, up2.x, -fwd.x, p.x), (right.y, up2.y, -fwd.y, p.y), (right.z, up2.z, -fwd.z, p.z), (0, 0, 0, 1)))
    sc.camera = cam

    # ---- studio: soft boxes (seen in chrome, not by the camera), a shadow-catching floor, a pale grey world
    floor_z = lo.z
    bpy.ops.mesh.primitive_plane_add(size=size * 30, location=(centre.x, centre.y, floor_z))
    floor = bpy.context.object; floor.name = "floor"
    floor.is_shadow_catcher = True

    def softbox(name, loc, energy, sz, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name, "AREA"); ld.shape = "RECTANGLE"
        ld.size, ld.size_y = sz
        ld.energy = energy * 0.06 * (size / 0.6) ** 2; ld.color = color          # watts for a ~0.6 m subject
        lo_ = bpy.data.objects.new(name, ld); sc.collection.objects.link(lo_)
        lo_.location = centre + Vector(loc) * size
        d = (centre - lo_.location).normalized()
        lo_.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        lo_.visible_camera = False
        return lo_

    camdir = (p - centre); camdir.z = 0; camdir.normalize()
    side = Vector((-camdir.y, camdir.x, 0))
    # a product-photo rig (tuned against a studio product shot by compare-colors.py): a big overhead key a little in
    # front, a weak broad fill from the camera's side, a front-right strip, two rims behind; nothing low in front of the
    # subject, where a gloss black front would mirror it and go grey
    RIG = STUDIO.get("lights") or [
        dict(name="key", toCam=0.5, side=-0.3, up=1.5, energy=700, w=1.8, h=1.2), dict(name="fill", toCam=1.2, side=0.9, up=0.9, energy=420, w=1.6, h=1.2),
        dict(name="strip", toCam=0.7, side=-1.3, up=0.7, energy=90, w=0.35, h=1.6), dict(name="card", toCam=1.6, side=0, up=1.0, energy=160, w=2.2, h=0.9),
        dict(name="rimL", toCam=-1.2, side=0.9, up=0.6, energy=300, w=0.4, h=1.4), dict(name="rimR", toCam=-1.2, side=-0.9, up=0.6, energy=260, w=0.4, h=1.4)]
    only_ = [n for n in str(opt.get("lights", "")).split(",") if n]       # debug: --lights=key,card renders only those
    for L_ in RIG:
        if only_ and L_["name"] not in only_: continue
        softbox(L_["name"], (camdir * L_["toCam"] + side * L_["side"] + Vector((0, 0, L_["up"])))[:], L_["energy"], (size * L_["w"], size * L_["h"]))
    world = bpy.data.worlds.new("w"); sc.world = world; world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    # a vertical gradient (darker below the horizon) so chrome reads as chrome, not as white
    tc = world.node_tree.nodes.new("ShaderNodeTexCoord"); sep = world.node_tree.nodes.new("ShaderNodeSeparateXYZ")
    ramp = world.node_tree.nodes.new("ShaderNodeValToRGB")
    world.node_tree.links.new(tc.outputs["Generated"], sep.inputs[0])
    world.node_tree.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    W_ = STUDIO.get("world", {})
    ramp.color_ramp.elements[0].position = W_.get("from", 0.42); ramp.color_ramp.elements[0].color = (*W_.get("below", (0.02, 0.02, 0.022)), 1)
    ramp.color_ramp.elements[1].position = W_.get("to", 0.62); ramp.color_ramp.elements[1].color = (*W_.get("above", (0.8, 0.81, 0.83)), 1)
    world.node_tree.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = float(opt.get("world", STUDIO.get("world", {}).get("strength", 0.3)))

    # ---- render
    sc.render.engine = "CYCLES"
    cyc = sc.cycles
    cyc.samples = SAMPLES if "fast" not in opt else 48
    cyc.use_denoising = True
    cyc.max_bounces = 16; cyc.glossy_bounces = 8; cyc.transmission_bounces = 12; cyc.transparent_max_bounces = 12
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
            try:
                prefs.compute_device_type = kind
                prefs.get_devices()
                devs = [d for d in prefs.devices if d.type == kind]
                if devs:
                    for d in prefs.devices: d.use = d.type == kind
                    cyc.device = "GPU"
                    print(f"[blender-render] GPU: {kind} {[d.name for d in devs]}")
                    break
            except Exception:
                continue
    except Exception as e:
        print("[blender-render] CPU", e)
    sc.render.resolution_x, sc.render.resolution_y = W, H
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = True
    vs = sc.view_settings
    looks = [i.identifier for i in bpy.types.ColorManagedViewSettings.bl_rna.properties["view_transform"].enum_items]
    # Standard keeps a product's saturated colours (AgX rolls a bright red off to salmon); --view=agx for scenes with
    # hot highlights
    vs.view_transform = "Standard" if str(opt.get("view", "standard")).lower() == "standard" or "AgX" not in looks else "AgX"
    vs.exposure = float(opt.get("exposure", STUDIO.get("exposure", -2.6)))
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    tmp = OUT[:-4] + "-alpha.png"
    sc.render.filepath = tmp
    bpy.ops.render.render(write_still=True)

    # onto the backdrop (white by default): the floor shadow stays, as in a studio shot
    img = bpy.data.images.load(tmp)
    px = list(img.pixels)
    bdc = opt.get("backdrop", "white")
    bd = (1.0, 1.0, 1.0) if bdc in (True, "white") else tuple(int(str(bdc).lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4))
    out = bpy.data.images.new("out", img.size[0], img.size[1], alpha=False)
    o2 = [0.0] * len(px)
    for i in range(0, len(px), 4):
        a = px[i + 3]
        for k in range(3): o2[i + k] = px[i + k] * a + bd[k] * (1 - a)
        o2[i + 3] = 1.0
    out.pixels = o2
    out.filepath_raw = OUT; out.file_format = "PNG"; out.save()
    print(f"[blender-render] saved {OUT}")

# --shots=a,b,c renders several shots of the one scene in one run (Blender starts and imports once): each
# <name>.camera.json beside the GLB to <name>.png there (the MCP shots tool, engine cycles, writes them so)
if "shots" in opt:
    d_ = os.path.dirname(GLB)
    for n_ in str(opt["shots"]).split(","):
        if n_: render_shot(os.path.join(d_, n_ + ".camera.json"), os.path.join(d_, n_ + ".png"))
else:
    render_shot(camFile, OUT)
