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
    # ---- food and the table it sits on: light goes INTO food (subsurface), and its colour is never one flat value.
    # ss = subsurface weight, ss_radius = how far each of r, g, b travels (relative), ss_scale = that distance in metres.
    # food = the procedural look in FOOD below (colour variation, browning, bump, specks)
    "roast":       dict(roughness=0.34, coat=0.55, coat_roughness=0.18, ss=0.22, ss_radius=(1.0, 0.42, 0.18), ss_scale=0.004, food="roast"),
    "pastry":      dict(roughness=0.62, ss=0.18, ss_radius=(1.0, 0.6, 0.3), ss_scale=0.002, food="pastry"),
    "custard":     dict(roughness=0.32, coat=0.25, coat_roughness=0.3, ss=0.45, ss_radius=(1.0, 0.45, 0.2), ss_scale=0.004, food="custard"),
    "mash":        dict(roughness=0.48, ss=0.55, ss_radius=(1.0, 0.85, 0.55), ss_scale=0.005, food="mash"),
    "cream":       dict(roughness=0.42, ss=0.7, ss_radius=(1.0, 0.95, 0.85), ss_scale=0.005, food="cream"),
    "butter":      dict(roughness=0.16, coat=0.4, coat_roughness=0.1, ss=0.6, ss_radius=(1.0, 0.85, 0.4), ss_scale=0.004, food="smooth"),
    "gravy":       dict(roughness=0.07, coat=0.6, coat_roughness=0.04, ss=0.15, ss_radius=(1.0, 0.5, 0.25), ss_scale=0.002, food="gravy"),
    "veg":         dict(roughness=0.24, coat=0.45, coat_roughness=0.12, ss=0.3, ss_radius=(0.5, 1.0, 0.3), ss_scale=0.003, food="veg"),
    "herb":        dict(roughness=0.42, sheen=0.3, ss=0.25, ss_radius=(0.5, 1.0, 0.3), ss_scale=0.001, food="herb"),
    "berry":       dict(roughness=0.08, coat=0.8, coat_roughness=0.04, ss=0.6, ss_radius=(1.0, 0.2, 0.15), ss_scale=0.004, food="smooth"),
    "jelly":       dict(roughness=0.06, coat=0.6, coat_roughness=0.03, transmission=0.35, ior=1.36, ss=0.5, ss_radius=(1.0, 0.15, 0.12), ss_scale=0.006, food="gravy"),
    "papery":      dict(roughness=0.55, sheen=0.4, ss=0.45, ss_radius=(1.0, 0.9, 0.7), ss_scale=0.002, food="papery"),
    "rind":        dict(roughness=0.3, coat=0.4, coat_roughness=0.2, ss=0.3, ss_radius=(1.0, 0.8, 0.3), ss_scale=0.002, food="rind"),
    "nut":         dict(roughness=0.5, ss=0.2, ss_radius=(1.0, 0.7, 0.4), ss_scale=0.002, food="pastry"),
    "ceramic":     dict(roughness=0.07, coat=1.0, coat_roughness=0.03, ss=0.08, ss_radius=(1.0, 1.0, 1.0), ss_scale=0.002, food="glaze"),
    "linen":       dict(roughness=0.88, sheen=0.7, food="linen"),
    "wine":        dict(transmission=1, roughness=0.02, ior=1.34, clear=True),
    "oak":         dict(roughness=0.45, coat=0.35, coat_roughness=0.25, food="oak"),
    # a grape's skin: deep colour, the light glowing red through it, and the dusty bloom over it
    "grape":       dict(roughness=0.38, sheen=0.5, coat=0.3, coat_roughness=0.35, ss=0.5, ss_radius=(1.0, 0.25, 0.3), ss_scale=0.005, food="smooth"),
}

# ---- the food looks: every number in millimetres of the model
#   cvar  (noise scale /mm, amount): the colour wanders lighter/darker across the surface
#   up    how much darker faces that look UP get (the oven browns the top first)
#   ao    how much darker the creases get (fat and juice pool there; the oven's heat does not reach)
#   bump  [(noise scale /mm, detail, height mm)]: added together
#   blister (voronoi scale /mm, height mm): the little pits and blisters of a roasted skin
#   rvar  (lo, hi): roughness wanders between these with the colour noise (glistening and dry patches)
#   speck (voronoi scale /mm, size 0..1, (r, g, b) linear): spice, pepper, toasted flecks
FOOD = {
    "roast":   dict(cvar=(0.03, 0.7), cvar2=(0.12, 0.35), up=0.5, ao=0.75, bump=[(0.22, 10, 0.55), (0.06, 4, 1.2), (1.4, 5, 0.08)], blister=(0.35, 0.35),
                    rvar=(0.14, 0.62), coatvar=(0.15, 0.85),
                    speck=[(0.3, 0.05, (0.02, 0.012, 0.006)), (0.22, 0.045, (0.04, 0.035, 0.01)), (0.15, 0.04, (0.07, 0.035, 0.01))], speck_keep=0.62, speck_alpha=0.55),
    "oak":     dict(cvar=(0.004, 0.25), up=0.0, ao=0.0, grain=True, bump=[(1.2, 3, 0.02)], rvar=(0.35, 0.6)),
    "pastry":  dict(cvar=(0.05, 0.45), up=0.35, ao=0.4, bump=[(0.35, 8, 0.25), (0.08, 2, 0.3)], rvar=(0.45, 0.75)),
    "custard": dict(cvar=(0.02, 0.18), up=0.0, ao=0.25, bump=[(0.4, 4, 0.02)], rvar=(0.26, 0.42), speck=(0.6, 0.06, (0.08, 0.03, 0.01))),
    "mash":    dict(cvar=(0.04, 0.12), up=0.0, ao=0.35, bump=[(0.35, 7, 0.12), (1.5, 3, 0.03)], rvar=(0.35, 0.6)),
    "cream":   dict(cvar=(0.05, 0.04), up=0.0, ao=0.25, bump=[(0.8, 4, 0.02)], rvar=(0.35, 0.5)),
    "smooth":  dict(cvar=(0.05, 0.08), up=0.0, ao=0.2, bump=[(0.5, 3, 0.01)], rvar=None),
    "gravy":   dict(cvar=(0.03, 0.15), up=0.0, ao=0.3, bump=[(0.06, 2, 0.04)], rvar=None, speck=(0.4, 0.04, (0.03, 0.012, 0.004))),
    "veg":     dict(cvar=(0.06, 0.3), up=0.0, ao=0.45, bump=[(0.6, 5, 0.03)], rvar=(0.16, 0.38)),
    "herb":    dict(cvar=(0.15, 0.3), up=0.0, ao=0.3, bump=[(1.5, 4, 0.02)], rvar=(0.35, 0.55)),
    "papery":  dict(cvar=(0.15, 0.25), up=0.0, ao=0.3, bump=[(2.0, 6, 0.03), (0.3, 3, 0.05)], rvar=(0.45, 0.7)),
    "rind":    dict(cvar=(0.1, 0.12), up=0.0, ao=0.2, bump=[(1.4, 3, 0.04)], blister=(1.2, 0.03), rvar=(0.22, 0.4)),
    "glaze":   dict(cvar=(0.02, 0.02), up=0.0, ao=0.0, bump=[(0.05, 2, 0.02)], rvar=None),
    "linen":   dict(cvar=(0.08, 0.12), up=0.0, ao=0.0, bump=[(0.6, 4, 0.03)], weave=1.4, rvar=None),
}

def add_food(m, b, kind):
    """A food or fabric look, as Cycles nodes on world-millimetre coordinates"""
    F = FOOD[kind]; nt = m.node_tree; N = nt.nodes; L = nt.links
    geo = N.new("ShaderNodeNewGeometry")
    mm = N.new("ShaderNodeVectorMath"); mm.operation = "SCALE"; mm.inputs["Scale"].default_value = 1000.0
    L.new(geo.outputs["Position"], mm.inputs[0])
    def noise(scale, detail, rough=0.55):
        t = N.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = detail
        if "Roughness" in t.inputs: t.inputs["Roughness"].default_value = rough
        L.new(mm.outputs[0], t.inputs["Vector"]); return t.outputs["Fac"]
    def math_(op, a, bv=None, c=None):
        n = N.new("ShaderNodeMath"); n.operation = op
        for i, v in enumerate((a, bv, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]
    base = tuple(b.inputs["Base Color"].default_value[:3])
    # colour: a light/dark wander, darker on the tops, darker in the creases
    cs, ca = F["cvar"]
    cn = noise(cs, 4)
    shade = math_("MULTIPLY_ADD", math_("SUBTRACT", cn, 0.5), ca * 2, 1.0)          # 1 +- amount
    if F.get("cvar2"):
        cs2, ca2 = F["cvar2"]
        shade = math_("MULTIPLY", shade, math_("MULTIPLY_ADD", math_("SUBTRACT", noise(cs2, 6), 0.5), ca2 * 2, 1.0))
    if F.get("grain"):
        # wood along X: growth rings (distorted bands) and fine pores streaked along the grain
        st = N.new("ShaderNodeVectorMath"); st.operation = "MULTIPLY"; st.inputs[1].default_value = (0.08, 1.0, 1.0)
        L.new(mm.outputs[0], st.inputs[0])
        w = N.new("ShaderNodeTexWave"); w.wave_type = "BANDS"; w.bands_direction = "Y"
        w.inputs["Scale"].default_value = 0.03; w.inputs["Distortion"].default_value = 9.0; w.inputs["Detail"].default_value = 5
        if "Detail Scale" in w.inputs: w.inputs["Detail Scale"].default_value = 1.5
        L.new(st.outputs[0], w.inputs["Vector"])
        rings = math_("POWER", w.outputs["Fac"], 2.5)
        shade = math_("MULTIPLY", shade, math_("MULTIPLY_ADD", rings, -0.45, 1.15))
        pst = N.new("ShaderNodeVectorMath"); pst.operation = "MULTIPLY"; pst.inputs[1].default_value = (0.04, 2.2, 2.2)
        L.new(mm.outputs[0], pst.inputs[0])
        pn = N.new("ShaderNodeTexNoise"); pn.inputs["Scale"].default_value = 1.0; pn.inputs["Detail"].default_value = 6
        L.new(pst.outputs[0], pn.inputs["Vector"])
        pores = math_("GREATER_THAN", pn.outputs["Fac"], 0.62)
        shade = math_("MULTIPLY", shade, math_("MULTIPLY_ADD", pores, -0.25, 1.0))
        F = dict(F); F["_grainh"] = (rings, pores)
    if F.get("up"):
        sep = N.new("ShaderNodeSeparateXYZ"); L.new(geo.outputs["Normal"], sep.inputs[0])
        upf = math_("MAXIMUM", sep.outputs["Z"], 0.0)
        shade = math_("MULTIPLY", shade, math_("MULTIPLY_ADD", upf, -F["up"], 1.0))
    if F.get("ao"):
        ao = N.new("ShaderNodeAmbientOcclusion"); ao.inputs["Distance"].default_value = 0.025; ao.samples = 8
        shade = math_("MULTIPLY", shade, math_("MULTIPLY_ADD", ao.outputs["AO"], F["ao"], 1 - F["ao"]))
    # darker is also more saturated in food (caramel, not grey): raise the colour to a power instead of scaling it
    pw = math_("DIVIDE", 1.0, math_("MAXIMUM", shade, 0.05))
    comb = N.new("ShaderNodeCombineXYZ")
    for i, ch in enumerate(("X", "Y", "Z")):
        L.new(math_("POWER", max(base[i], 1e-4), pw), comb.inputs[ch])
    col = comb.outputs[0]
    specks = F.get("speck") or []
    if specks and not isinstance(specks, list): specks = [specks]
    for j, (sc_, sz, sc_col) in enumerate(specks):
        v = N.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value = sc_
        if "Randomness" in v.inputs: v.inputs["Randomness"].default_value = 1.0
        off = N.new("ShaderNodeVectorMath"); off.operation = "ADD"; off.inputs[1].default_value = (17.3 * j, 5.1 * j, 9.7 * j)
        L.new(mm.outputs[0], off.inputs[0]); L.new(off.outputs[0], v.inputs["Vector"])
        # not every cell gets a fleck, and each one its own size: seasoning, not polka dots
        rc = N.new("ShaderNodeSeparateColor"); L.new(v.outputs["Color"], rc.inputs[0])
        size_ = math_("MULTIPLY", math_("MULTIPLY_ADD", rc.outputs[1], 1.4, 0.3), sz)
        mask = math_("LESS_THAN", v.outputs["Distance"], size_)
        mask = math_("MULTIPLY", mask, math_("GREATER_THAN", rc.outputs[0], F.get("speck_keep", 0.45)))
        # and they gather in drifts, more where the seasoning was rubbed on top
        mask = math_("MULTIPLY", mask, math_("GREATER_THAN", noise(0.015, 3), 0.42))
        if F.get("up"):
            sepu = N.new("ShaderNodeSeparateXYZ"); L.new(geo.outputs["Normal"], sepu.inputs[0])
            mask = math_("MULTIPLY", mask, math_("GREATER_THAN", sepu.outputs["Z"], -0.2))
        mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"
        L.new(math_("MULTIPLY", mask, F.get("speck_alpha", 1.0)), mix.inputs["Factor"]); L.new(col, mix.inputs["A"]); mix.inputs["B"].default_value = (*sc_col, 1)
        col = mix.outputs["Result"]
    L.new(col, b.inputs["Base Color"])
    if "Subsurface Color" in b.inputs: L.new(col, b.inputs["Subsurface Color"])
    if F.get("rvar"):
        lo_, hi_ = F["rvar"]
        mr = N.new("ShaderNodeMapRange"); mr.inputs["To Min"].default_value = lo_; mr.inputs["To Max"].default_value = hi_
        L.new(noise(cs * 2.3, 3), mr.inputs["Value"]); L.new(mr.outputs["Result"], b.inputs["Roughness"])
    if F.get("coatvar") and "Coat Weight" in b.inputs:
        lo_, hi_ = F["coatvar"]
        mc = N.new("ShaderNodeMapRange"); mc.inputs["To Min"].default_value = lo_; mc.inputs["To Max"].default_value = hi_
        L.new(noise(cs * 1.7, 4), mc.inputs["Value"]); L.new(mc.outputs["Result"], b.inputs["Coat Weight"])
    # relief, in mm, then to metres for the bump node
    h = None
    if F.get("_grainh"):
        rings, pores = F["_grainh"]
        h = math_("ADD", math_("MULTIPLY", rings, 0.04), math_("MULTIPLY", pores, -0.05))
    for (s, d, amp) in F.get("bump", []):
        t = math_("MULTIPLY", noise(s, d), amp)
        h = t if h is None else math_("ADD", h, t)
    if F.get("blister"):
        s, amp = F["blister"]
        v = N.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value = s; L.new(mm.outputs[0], v.inputs["Vector"])
        t = math_("MULTIPLY", math_("POWER", v.outputs["Distance"], 0.5), amp)
        h = t if h is None else math_("ADD", h, t)
    if F.get("weave"):
        k = F["weave"]
        for axis in ("X", "Y"):
            w = N.new("ShaderNodeTexWave"); w.wave_type = "BANDS"; w.bands_direction = axis
            w.inputs["Scale"].default_value = k; w.inputs["Distortion"].default_value = 0.4
            L.new(mm.outputs[0], w.inputs["Vector"])
            t = math_("MULTIPLY", w.outputs["Fac"], 0.06)
            h = t if h is None else math_("ADD", h, t)
    if h is not None:
        bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 1.0; bump.inputs["Distance"].default_value = 0.001
        L.new(h, bump.inputs["Height"]); L.new(bump.outputs["Normal"], b.inputs["Normal"])
        if "Coat Normal" in b.inputs and F is not FOOD.get("glaze"): L.new(bump.outputs["Normal"], b.inputs["Coat Normal"])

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
    if "ss" in f:
        set_in(b, ["Subsurface Weight", "Subsurface"], f["ss"])
        set_in(b, ["Subsurface Radius"], f.get("ss_radius", (1.0, 0.5, 0.25)))
        set_in(b, ["Subsurface Scale"], f.get("ss_scale", 0.003))
    if f.get("food") and "nosurface" not in opt:
        try: add_food(m, b, f["food"])
        except Exception as e: print("[blender-render] food look skipped:", finish, e)
        return m
    if "nosurface" not in opt:
        try: add_surface(m, b, finish, layer)
        except Exception as e: print("[blender-render] surface skipped:", finish, e)
    return m

# ---- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)
# --extra=a.glb,b.glb: more parts exported from the same model frame (a variant's extra pieces), rendered with it
for x_ in [x_ for x_ in str(opt.get("extra", "")).split(",") if x_]:
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(x_))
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
    # a part with a decal (assembly decal:) came with its picture and UVs: keep the imported textured material
    if (o.get("decal") or o.data.get("decal")) and o.data.materials and o.data.materials[0] and o.data.materials[0].node_tree \
            and any(n.type == "TEX_IMAGE" for n in o.data.materials[0].node_tree.nodes):
        for p in o.data.polygons: p.use_smooth = True
        continue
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
# --hide=a,b: leave out the parts with these names (a variant that moves them supplies its own through --extra)
hide_ = [n for n in str(opt.get("hide", "")).split(",") if n]
for o in [o for o in sc.objects if o.type == "MESH" and str(o.get("part", "")) in hide_]:
    bpy.data.objects.remove(o, do_unlink=True)
# --decal=part:image.png[;part2:image2.png]: print the picture across the part's front (it faces -Y in the model),
# stretched over the part's width (X) and height (Z): a painted logo on a crate, a label on a jar
for spec in [s for s in str(opt.get("decal", "")).split(";") if ":" in s]:
    pname, ipath = spec.split(":", 1)
    objs = [o for o in sc.objects if o.type == "MESH" and str(o.get("part", "")) == pname]
    if not objs: print("[blender-render] decal: no part", pname); continue
    dlo = Vector((1e9, 1e9, 1e9)); dhi = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c); dlo = Vector(map(min, dlo, w)); dhi = Vector(map(max, dhi, w))
    m = bpy.data.materials.new(f"decal:{pname}"); m.use_nodes = True
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    set_in(b, ["Roughness"], 0.55)
    geo = nt.nodes.new("ShaderNodeNewGeometry"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geo.outputs["Position"], sep.inputs[0])
    def span(out, a, b_):
        sub = nt.nodes.new("ShaderNodeMath"); sub.operation = "SUBTRACT"; sub.inputs[1].default_value = a
        nt.links.new(out, sub.inputs[0])
        div = nt.nodes.new("ShaderNodeMath"); div.operation = "DIVIDE"; div.inputs[1].default_value = max(b_ - a, 1e-6)
        nt.links.new(sub.outputs[0], div.inputs[0]); return div.outputs[0]
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(span(sep.outputs["X"], dlo.x, dhi.x), comb.inputs[0])
    nt.links.new(span(sep.outputs["Z"], dlo.z, dhi.z), comb.inputs[1])
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = bpy.data.images.load(os.path.abspath(ipath)); tex.extension = "EXTEND"
    nt.links.new(comb.outputs[0], tex.inputs["Vector"]); nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    for o in objs: o.data.materials.clear(); o.data.materials.append(m)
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
    if opt.get("rig") == "food":
        # food photography: a big warm window BEHIND and to one side (it rakes across the food, so every glaze,
        # crust and drop of fat catches a highlight and throws a soft shadow toward the camera), a weak cool fill
        # from the front so the shadows keep their colour, a warm kicker on the other side, a soft lift from above
        RIG = [dict(name="window", toCam=-0.75, side=0.85, up=0.95, energy=1100, w=1.4, h=1.0, color=(1.0, 0.88, 0.74)),
               dict(name="fill", toCam=1.3, side=-0.5, up=0.7, energy=160, w=1.6, h=1.2, color=(0.92, 0.95, 1.0)),
               dict(name="kicker", toCam=-0.9, side=-0.9, up=0.45, energy=260, w=0.5, h=1.0, color=(1.0, 0.8, 0.6)),
               dict(name="top", toCam=0.1, side=0.2, up=1.6, energy=260, w=1.2, h=1.2, color=(1.0, 0.95, 0.9))]
    only_ = [n for n in str(opt.get("lights", "")).split(",") if n]       # debug: --lights=key,card renders only those
    for L_ in RIG:
        if only_ and L_["name"] not in only_: continue
        softbox(L_["name"], (camdir * L_["toCam"] + side * L_["side"] + Vector((0, 0, L_["up"])))[:], L_["energy"], (size * L_["w"], size * L_["h"]),
                tuple(L_.get("color", (1, 1, 1))))
    if "dof" in opt:
        # depth of field, focused on the camera's target (or --focus=x,y,z in model mm)
        camd.dof.use_dof = True
        fp = Vector([float(v) for v in str(opt["focus"]).split(",")]) * 0.001 if "focus" in opt else t
        camd.dof.focus_distance = (fp - p).length
        camd.dof.aperture_fstop = float(opt["dof"]) if opt["dof"] is not True else 2.8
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
    # --engine=eevee: Blender's real-time renderer (minutes, not hours, for an animation; no GPU path tracing needed)
    if str(opt.get("engine", "")).lower() == "eevee":
        for e_ in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
            try:
                sc.render.engine = e_; break
            except TypeError:
                pass
        ee = sc.eevee
        for k_, v_ in (("taa_render_samples", SAMPLES), ("use_raytracing", True), ("use_shadows", True),
                       ("shadow_ray_count", 2), ("shadow_step_count", 8), ("use_gtao", True)):
            try: setattr(ee, k_, v_)
            except Exception: pass
        print("[blender-render] engine", sc.render.engine)
    # a --setup script that renders frames itself (an animation) takes over here, with the camera and lights in place
    if globals().get("ANIM_HOOK"):
        ANIM_HOOK(cam, camd, OUT); return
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

# --setup=file.py runs a script here, with this file's names (sc, root, opt, render_shot ...): a construction
# animation that hides, moves and keyframes parts, or adds helper shapes. It may set DONE = True when it renders itself.
DONE = False
if "setup" in opt:
    exec(compile(open(opt["setup"], encoding="utf8").read(), opt["setup"], "exec"), globals())

# --shots=a,b,c renders several shots of the one scene in one run (Blender starts and imports once): each
# <name>.camera.json beside the GLB to <name>.png there (the MCP shots tool, engine cycles, writes them so)
if DONE:
    pass
elif "shots" in opt:
    d_ = os.path.dirname(GLB)
    for n_ in str(opt["shots"]).split(","):
        if n_: render_shot(os.path.join(d_, n_ + ".camera.json"), os.path.join(d_, n_ + ".png"))
else:
    render_shot(camFile, OUT)
