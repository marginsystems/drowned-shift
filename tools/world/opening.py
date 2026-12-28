"""Paints the two outside pictures of the opening: the cannery from the sea, and the walk along its windows. pip install bpy pillow numpy fonttools brotli, then

node --experimental-strip-types tools/world/export-layout.mjs layout.json
python tools/world/opening.py layout.json SCANS public/world [--only sea|windows] [--width 3840] [--samples 128] [--again]
python tools/world/opening.py layout.json SCANS out --look out/sea.jpg@sea:0.5 [--width 960] [--samples 32]

The building is the one of cannery.py. What stands round it is only in these pictures: scans at a size no game could draw, real lamps, wet surfaces and haze, lit by Cycles.
A picture knows how far away each of its points is, so the game can move its camera a little in front of it (src/world/plates.ts). The water and the smoke are not in it: those are live.
SCANS is the folder that build.py uses. What is missing there is fetched from Poly Haven (CC0). With --look it paints a whole picture as a trial, with a sea of its own. With --again it only makes the files anew, from what was painted last.
"""

import argparse
import hashlib
import json
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
AGENT = {"User-Agent": "asset-fetch"}
T0 = time.time()
B = lambda p: np.stack([np.asarray(p, float)[..., 0], -np.asarray(p, float)[..., 2], np.asarray(p, float)[..., 1]], -1)  # the game's axes to Blender's


def say(*a): print(f"[{time.time() - T0:6.1f} s]", *a, flush=True)


# ---------------------------------------------------------------- scans
def get(url, size=None, md5=None):
    data = urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=300).read()
    if size and len(data) != size or md5 and hashlib.md5(data, usedforsecurity=False).hexdigest() != md5: raise RuntimeError(f"not the file it should be: {url}")
    return data


def files(asset): return json.loads(get(f"https://api.polyhaven.com/files/{asset}"))


def fetch_model(scans, asset, size="2k"):
    """The Blender file of a scan with its pictures, as Poly Haven keeps it."""
    to = scans / f"{asset}_{size}"; done = to / "done"
    if not done.exists():
        f = files(asset)["blend"][size]["blend"]; to.mkdir(parents=True, exist_ok=True)
        for name, item in [(f"{asset}.blend", f), *f.get("include", {}).items()]:
            path = to / name; path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(get(item["url"], item["size"], item["md5"]))
        done.touch(); say("fetched", asset, size)
    return to / f"{asset}.blend"


def fetch_sky(scans, asset, size="4k"):
    path = scans / f"{asset}_{size}.hdr"
    if not path.exists(): f = files(asset)["hdri"][size]["hdr"]; path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(get(f["url"], f["size"], f["md5"])); say("fetched", asset, size)
    return path


def fetch_surface(scans, asset, size="2k"):
    to = scans / f"{asset}_{size}"
    if not (to / "done").exists():
        f = files(asset); to.mkdir(parents=True, exist_ok=True)
        for role in ("Diffuse", "nor_gl", "arm", "Displacement"):
            item = f[role][size]["jpg"]; (to / f"{role}.jpg").write_bytes(get(item["url"], item["size"], item["md5"]))
        (to / "done").touch(); say("fetched", asset, size)
    return to


def model(scans, asset, size="2k", keep=None):
    """A scan as a collection that can stand in many places without taking more room. keep: which of its objects, by a part of their names."""
    key = asset + (":" + keep if keep else "")
    if key in bpy.data.collections: return bpy.data.collections[key]
    path = fetch_model(scans, asset, size)
    with bpy.data.libraries.load(str(path), link=False) as (there, here): here.objects = list(there.objects)
    c = bpy.data.collections.new(key)
    for o in here.objects:
        if o is None or o.type not in ("MESH", "EMPTY", "CURVE") or keep and o.type == "MESH" and keep not in o.name: continue
        c.objects.link(o)
        for m in o.modifiers:  # what Cycles would cut finer by itself takes all the memory there is
            if m.type == "SUBSURF": m.render_levels = min(m.render_levels, 1)
    return c


def bounds(c):
    p = np.array([o.matrix_world @ Vector(v) for o in c.objects if o.type == "MESH" for v in o.bound_box]); return p.min(0), p.max(0)


# ---------------------------------------------------------------- surfaces
class Tree:
    """Shader nodes, written like a sum."""

    def __init__(self, mat):
        mat.use_nodes = True; self.t = mat.node_tree; self.out = self.t.nodes.get("Material Output"); self.p = next(n for n in self.t.nodes if n.type == "BSDF_PRINCIPLED")

    def node(self, kind, values=None, **k):
        n = self.t.nodes.new("ShaderNode" + kind)
        for a, v in k.items(): setattr(n, a, v)
        for i, v in (values or {}).items(): self.set(n.inputs[i], v)
        return n

    def set(self, socket, v):
        if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, socket)
        elif isinstance(v, bpy.types.Node): self.t.links.new(v.outputs[0], socket)
        else: socket.default_value = v

    def math(self, op, a, b=0.0, c=0.0, clamp=False): return self.node("Math", {0: a, 1: b, 2: c}, operation=op, use_clamp=clamp).outputs[0]
    def mul(self, a, b): return self.math("MULTIPLY", a, b)
    def add(self, a, b): return self.math("ADD", a, b)
    def ramp(self, v, lo, hi, a=0.0, b=1.0): return self.node("MapRange", {0: v, 1: lo, 2: hi, 3: a, 4: b}, interpolation_type="SMOOTHSTEP").outputs[0]
    def tint(self, color, by):  # colour times colour, or colour times number
        n = self.node("VectorMath", operation="MULTIPLY" if not isinstance(by, float) and getattr(by, "type", "") != "VALUE" else "SCALE")
        self.set(n.inputs[0], color); self.set(n.inputs[1] if n.operation == "MULTIPLY" else n.inputs[3], by); return n.outputs[0]
    def mix(self, k, a, b):
        n = self.node("Mix", data_type="RGBA"); s = [i for i in n.inputs if i.type == "RGBA"]; self.set(n.inputs[0], k); self.set(s[0], a); self.set(s[1], b); return next(o for o in n.outputs if o.type == "RGBA")
    def noise(self, at, scale, detail=5.0, rough=0.55): return self.node("TexNoise", {"Vector": at, "Scale": scale, "Detail": detail, "Roughness": rough}).outputs[0]
    def attribute(self, name, out="Fac"): return self.node("Attribute", attribute_name=name).outputs[out]
    def image(self, path, uv, data=False, box=False):
        n = self.node("TexImage", {"Vector": uv}); n.image = bpy.data.images.load(str(path), check_existing=True)
        if data: n.image.colorspace_settings.name = "Non-Color"
        if box: n.projection = "BOX"; n.projection_blend = 0.25
        return n


def rained_on(t, color, rough, wet, normal, film=0.9, smooth=0.07):
    """Rain on a surface: darker, and with a thin film that shines. Where it runs together the relief drowns in it."""
    p = t.p
    t.set(p.inputs["Base Color"], t.tint(color, t.math("SUBTRACT", 1.0, t.mul(wet, 0.42)))); t.set(p.inputs["Roughness"], rough)
    t.set(p.inputs["Coat Weight"], t.mul(wet, film)); p.inputs["Coat Roughness"].default_value = smooth; p.inputs["Coat IOR"].default_value = 1.33
    if normal: t.set(p.inputs["Normal"], normal)


def surface(name, folder, outside, scale=1.0):
    """One layer of the building. Tint, wetness and roughness come with its points, as in the game."""
    mat = bpy.data.materials.new(name); t = Tree(mat); uv = t.node("UVMap", uv_map="uv").outputs[0]; at = t.node("NewGeometry").outputs["Position"]
    color, arm, nor = t.image(folder / "Diffuse.jpg", uv), t.image(folder / "arm.jpg", uv, True), t.image(folder / "nor_gl.jpg", uv, True)
    g = t.node("SeparateColor", {0: arm}); c = t.tint(color.outputs[0], t.attribute("tint", "Color")); wet = t.attribute("wet"); rough = t.math("MULTIPLY", g.outputs[1], t.attribute("rough"), clamp=True)
    up = t.node("SeparateXYZ", {0: t.node("NewGeometry").outputs["Normal"]}).outputs[2]
    if outside:
        # A hundred years of rain: soot in large clouds, streaks under the gutters and sills, green from the sea at the foot.
        xyz = t.node("SeparateXYZ", {0: at}); high = xyz.outputs[2]
        run = t.noise(t.node("VectorMath", {0: at, 1: (1.7, 1.7, 0.13)}, operation="MULTIPLY").outputs[0], 1.0, 7.0, 0.62)
        c = t.tint(c, t.ramp(t.noise(at, 0.22, 6.0), 0.36, 0.66, 0.55, 1.25)); c = t.tint(c, t.ramp(run, 0.38, 0.62, 0.5, 1.12))
        foot = t.mul(t.ramp(high, 0.2, 2.3, 1.0, 0.0), t.ramp(t.noise(at, 0.9, 6.0), 0.3, 0.62)); c = t.mix(t.mul(foot, 0.75), c, t.tint(c, (0.36, 0.5, 0.3)))
        wet = t.math("MULTIPLY", wet, t.ramp(run, 0.4, 0.6, 1.0, 0.45), clamp=True)
    pool = t.mul(t.ramp(t.noise(at, 0.7, 4.0), 0.5, 0.6), t.ramp(up, 0.8, 0.98)); rough = t.math("SUBTRACT", rough, t.mul(t.mul(pool, wet), 0.45), clamp=True)
    n = t.node("NormalMap", {"Strength": t.math("SUBTRACT", 1.15, t.mul(t.mul(pool, wet), 1.0)), "Color": nor}, uv_map="uv")
    rained_on(t, c, t.math("MAXIMUM", rough, 0.08), wet, n.outputs[0], *((0.4, 0.2) if outside else (0.9, 0.07))); t.set(t.p.inputs["Metallic"], t.mul(g.outputs[2], 0.6))
    t.set(t.p.inputs["Emission Color"], t.attribute("tint", "Color")); t.set(t.p.inputs["Emission Strength"], t.mul(t.attribute("glow"), 14.0))
    return mat


def scanned(name, glb, tmp):
    """A small scan out of props, with its own three pictures."""
    from textures import glb_images
    paths = []
    for k, im in zip(("color", "normal", "arm"), glb_images(glb)): q = tmp / f"{name}-{k}.png"; from_bytes(im).save(q); paths.append(q)
    mat = bpy.data.materials.new(name); t = Tree(mat); uv = t.node("UVMap", uv_map="uv").outputs[0]
    arm = t.node("SeparateColor", {0: t.image(paths[2], uv, True)}); n = t.node("NormalMap", {"Color": t.image(paths[1], uv, True)}, uv_map="uv")
    rained_on(t, t.tint(t.image(paths[0], uv).outputs[0], t.attribute("tint", "Color")), arm.outputs[1], t.attribute("wet"), n.outputs[0]); t.set(t.p.inputs["Metallic"], arm.outputs[2])
    return mat


def from_bytes(b):
    from PIL import Image
    return Image.open(b).convert("RGB")


def drenched(c, wet=0.75, dark=1.0, grey=0.0):
    """The scans from Poly Haven were dry on the day. Puts the same film of rain on every material of a collection."""
    for o in c.objects:
        for s in o.material_slots if o.type == "MESH" else []:
            m = s.material
            if not m or m.get("rain") or not m.use_nodes: continue
            m["rain"] = 1; p = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if not p: continue
            t = Tree.__new__(Tree); t.t, t.p = m.node_tree, p; i = p.inputs["Base Color"]; k = dark * (1 - 0.42 * wet)
            if i.is_linked:
                v = i.links[0].from_socket
                if grey: v = t.node("HueSaturation", {"Saturation": 1 - grey, "Color": v}).outputs[0]
                t.set(i, t.tint(v, k))
            else: i.default_value = [v * k for v in i.default_value[:3]] + [1]
            p.inputs["Coat Weight"].default_value = wet; p.inputs["Coat Roughness"].default_value = 0.09; p.inputs["Coat IOR"].default_value = 1.33
    return c


# ---------------------------------------------------------------- the building
def mesh(name, p, tri, mat, uv=None, smooth=None, **attributes):
    """Triangles in the game's axes. attributes: a number or a colour for each point."""
    me = bpy.data.meshes.new(name); p = B(p).astype("f"); t = np.asarray(tri).astype("i")
    me.vertices.add(len(p)); me.vertices.foreach_set("co", p.ravel()); me.loops.add(t.size); me.loops.foreach_set("vertex_index", t.ravel()); me.polygons.add(len(t)); me.polygons.foreach_set("loop_start", np.arange(0, t.size, 3, dtype="i"))
    if uv is not None: me.uv_layers.new(name="uv").data.foreach_set("uv", np.asarray(uv)[t.ravel()].astype("f").ravel())
    for k, v in attributes.items():
        v = np.asarray(v, "f"); a = me.attributes.new(k, "FLOAT_COLOR" if v.ndim == 2 else "FLOAT", "POINT"); a.data.foreach_set("color" if v.ndim == 2 else "value", (np.c_[v, np.ones(len(v))] if v.ndim == 2 else v).astype("f").ravel())
    me.materials.append(mat); me.update()
    if smooth is not None: me.polygons.foreach_set("use_smooth", np.ones(len(t), bool)); me.normals_split_custom_set_from_vertices(B(smooth).tolist()) if smooth is not True else None
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


WALLS = dict(NIGHT=dict(tint=(0.72, 0.68, 0.68), wet=0.85), ROOF=dict(tint=(0.5, 0.52, 0.54), wet=0.9))


def cannery(L, scans, tmp):
    """All of it, with its rooms: through the windows one sees what is really there."""
    import build, cannery as C, shift
    from mesh import LAYERS, PROPS, SET
    C.NIGHT = C.NIGHT.but(**WALLS["NIGHT"]); C.ground = lambda b, L: None; C.wreck = lambda *a: None  # both are built anew, finer, for these pictures
    props = {s["id"]: build.load_prop(s, scans) for s in SET["props"]}
    b = C.build(L); shift.shift(b, L, build.MEANS["surfaces"]); dressed(b, L, C); parts = build.gather(b, props); say("built,", sum(len(q["t"]) for q in parts), "triangles")
    layers = {(s["id"], out): surface(s["id"] + " outside" * out, scans / s["scan"], out) for s in SET["surfaces"] for out in (False, True)}
    things = {p["id"]: scanned(p["id"], scans / p["scan"] / "model.glb", tmp) for p in SET["props"]}; pane = glass()
    groups = {}
    for q in parts:
        if q["zone"].startswith("door:"): continue
        out = q["zone"] in ("outside", "above"); groups.setdefault((out, "glass" if q["zone"] == "glass" else PROPS[q["layer"]] if q["props"] else LAYERS[q["layer"]], q["props"]), []).append(q)
    for (out, name, isprop), qs in groups.items():
        first = np.r_[0, np.cumsum([q["k"] for q in qs])]; full = lambda f: np.concatenate([np.full(q["k"], f(q["mat"]) if q["mat"] else f(None)) for q in qs])
        mesh(f"{name}{' outside' if out else ''}", np.concatenate([q["p"] for q in qs]), np.concatenate([q["t"] + f for q, f in zip(qs, first)]), pane if name == "glass" else things[name] if isprop else layers[name, out],
             np.concatenate([q["uv"] for q in qs]), np.concatenate([q["n"] for q in qs]), tint=np.concatenate([q["tint"] for q in qs]),
             wet=full(lambda m: m.wet if m else 0.3), rough=full(lambda m: m.rough if m else 1), glow=full(lambda m: m.glow if m else 0))
    return b


def glass():
    """Panes nobody has washed since the war: half of the light goes through, the dirt takes the rest and glows with it."""
    mat = bpy.data.materials.new("glass"); t = Tree(mat); at = t.node("NewGeometry").outputs["Position"]; dirt = t.ramp(t.noise(at, 2.3, 8.0, 0.65), 0.32, 0.7, 0.25, 0.92)
    t.p.inputs["Roughness"].default_value = 0.05; t.p.inputs["Base Color"].default_value = (0.02, 0.02, 0.02, 1)
    veil = t.node("BsdfTranslucent", {0: (0.5, 0.46, 0.38, 1)}); clear = t.node("BsdfTransparent", {0: (0.75, 0.78, 0.76, 1)}); body = t.node("MixShader", {0: dirt, 1: clear, 2: veil})
    t.set(t.out.inputs[0], t.node("MixShader", {0: t.node("Fresnel", {0: 1.5}), 1: body, 2: t.p})); return mat


# ---------------------------------------------------------------- the shore
def put(c, x, y, z, yaw=0.0, scale=1.0, tilt=(0.0, 0.0), near=0):
    """A scan, its origin at a place of the game, turned as the game turns: 0 looks to -Z."""
    o = bpy.data.objects.new(c.name, None); o.instance_type = "COLLECTION"; o.instance_collection = c; o.empty_display_size = 0.1
    o.location = B(np.array([x, y, z], float)); o.rotation_euler = Euler((tilt[0], tilt[1], yaw)); o.scale = (scale,) * 3 if not hasattr(scale, "__len__") else scale
    o["near"] = near; bpy.context.scene.collection.objects.link(o); return o


PATH = (-26.0, 4.0, -21.6)  # along the wall, from x to x and as far out as z: the second shot goes there, and so did they who worked here
rise = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def bed(L, x, z):
    """How high the ground is: the shore of the game, with the stones that its own ground is too coarse for."""
    from cannery import noise, outside_ground
    y, d = outside_ground(L, x, z); far = np.clip(d / 1.2, 0, 1)
    ridge = lambda f, s: 1 - np.abs(2 * noise(x, z, f, s) - 1)
    y = y + far * ((noise(x, z, 0.33, 3) - 0.5) * 0.9 + (ridge(0.7, 5) - 0.5) * 0.45 + (ridge(1.9, 6) - 0.5) * 0.2 + (noise(x, z, 4.3, 7) - 0.5) * 0.09 + (noise(x, z, 9.7, 8) - 0.5) * 0.035)
    on = rise(x, PATH[0] - 1.5, PATH[0] + 1.5) * (1 - rise(x, PATH[1] - 1.5, PATH[1] + 1.5)) * rise(z, PATH[2] + 0.3, PATH[2] + 1.9) * (z < L["BUILDING"]["z0"] + 1)
    y = y * (1 - on) + on * (0.02 + (noise(x, z, 0.8, 11) - 0.5) * 0.11 + (noise(x, z, 2.3, 12) - 0.5) * 0.045 + 0.1 * np.exp(-(((z - PATH[2] - 1.75 - (noise(x, z, 0.45, 13) - 0.5) * 0.7 - (noise(x, z, 1.7, 14) - 0.5) * 0.25) / 0.5) ** 2)))  # trodden flat
    S = L["SLIP"]; ramp = (x > S["x0"] - 0.9) & (x < S["x1"] + 0.9) & (z < L["BUILDING"]["z0"] + 2)
    return np.where(ramp, np.minimum(y, L["SEABED"] * np.clip((S["top"] - z) / (S["top"] - S["bottom"]), 0, 1) - 0.25), y), d


def shore(L, scans, step=0.14):
    from PIL import Image
    from mesh import triangles
    s = L["BUILDING"]; to = fetch_surface(scans, "low_tide_rocks", "4k"); mat = surface("ground", to, False); wide = 2.6
    relief = np.asarray(Image.open(to / "Displacement.jpg").convert("L").resize((1024, 1024), Image.LANCZOS), "f") / 255; relief = relief - np.median(relief)
    # The path, two centimetres from point to point, with the stones of the scan raised from it, and the water that stands between them.
    x, z = np.meshgrid(np.arange(PATH[0] - 2, PATH[1] + 2, 0.02), np.arange(s["z0"] + 0.1, PATH[2] - 0.4, -0.02), indexing="ij"); y, _ = bed(L, x, z)
    y = y + relief[((-z / wide) * 1024 % 1024).astype(int), (x / wide * 1024 % 1024).astype(int)] * 0.12; p = np.stack([x, y, z], -1); k = x.size
    n = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)); n /= np.linalg.norm(n, axis=-1, keepdims=True); low = np.clip((0.05 - y) / 0.06, 0, 1).reshape(-1)
    mesh("path", p.reshape(-1, 3), triangles(*x.shape), mat, p.reshape(-1, 3)[:, ::2] / wide * (1, -1), n.reshape(-1, 3), tint=np.full((k, 3), (0.5, 0.5, 0.53)), wet=(0.5 + 0.5 * low) * (1 - 0.8 * rise(-z.reshape(-1), -PATH[2] - 2.5, -PATH[2] - 1.9)), rough=1 - 0.25 * low, glow=np.zeros(k))
    x0, x1, z0, z1 = PATH[0], PATH[1], s["z0"] + 0.1, PATH[2] + 1.8; pool = bpy.data.materials.new("pool"); t = Tree(pool); t.set(t.p.inputs["Base Color"], (0.006, 0.007, 0.008, 1)); t.p.inputs["Roughness"].default_value = 0.03; t.p.inputs["IOR"].default_value = 1.33
    t.set(t.p.inputs["Normal"], t.node("Bump", {"Strength": 0.12, "Distance": 0.02, "Height": t.noise(t.node("NewGeometry").outputs["Position"], 7.0, 3.0)})); mesh("pools", [(x0, 0.0, z0), (x1, 0.0, z0), (x1, 0.0, z1), (x0, 0.0, z1)], [(0, 1, 2), (0, 2, 3)], pool)
    xs, zs = np.arange(s["x0"] - 16, s["x1"] + 16, step), np.arange(s["z1"] + 16, s["z0"] - 16, -step)
    x, z = np.meshgrid(xs, zs, indexing="ij"); y, _ = bed(L, x, z); y = y - 0.35 * rise(x, PATH[0] - 1.9, PATH[0]) * (1 - rise(x, PATH[1], PATH[1] + 1.9)) * rise(z, PATH[2] - 0.35, PATH[2] + 0.6)
    inside = np.minimum(np.minimum(x - s["x0"], s["x1"] - x), np.minimum(z - s["z0"], s["z1"] - z)); y = y - 0.4 * np.clip(inside / 0.2, 0, 1)
    p = np.stack([x, y, z], -1); n = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    t = triangles(*x.shape); c = inside.reshape(-1)[t].min(1); t = t[c < 0.5]; k = x.size
    return mesh("shore", p.reshape(-1, 3), t, mat, p.reshape(-1, 3)[:, ::2] / 3.0 * (1, -1), n.reshape(-1, 3), tint=np.full((k, 3), (0.62, 0.62, 0.66)), wet=np.full(k, 1.0), rough=np.full(k, 1.0), glow=np.zeros(k))


# ---------------------------------------------------------------- light
def aimed(kind, name, at, way, color, energy, **k):
    d = bpy.data.lights.new(name, kind); d.color = color; d.energy = energy
    for a, v in k.items(): setattr(d, a, v)
    o = bpy.data.objects.new(name, d); o.location = B(np.array(at, float)); o.rotation_euler = Vector(B(np.array(way, float))).to_track_quat("-Z", "Y").to_euler(); o.visible_glossy = kind != "AREA"
    bpy.context.scene.collection.objects.link(o); return o


def bulb(at, r, color, strength):
    """What one sees of a lamp. Its light comes from a lamp of Blender's in the same place, which is a hundred times quicker to paint."""
    key = "bulb %.2f %.2f %.2f %.1f" % (*color, strength); mat = bpy.data.materials.get(key)
    if not mat: mat = bpy.data.materials.new(key); t = Tree(mat); t.set(t.out.inputs[0], t.node("Emission", {0: (*color, 1), 1: strength}))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=r, location=B(np.array(at, float))); o = bpy.context.object; o.data.materials.append(mat)
    for k in ("diffuse", "volume_scatter", "shadow"): setattr(o, "visible_" + k, False)
    return o


def lamp(at, color, power, r=0.07, glow=60.0, way=(0, -1, 0), cone=None, near=0):
    bulb(at, r, color, glow)["near"] = near
    if cone: aimed("SPOT", "lamp", at, way, color, power, spot_size=cone, spot_blend=0.7, shadow_soft_size=r); aimed("POINT", "spill", at, way, color, power * 0.12, shadow_soft_size=r)
    else: aimed("POINT", "lamp", at, way, color, power, shadow_soft_size=r)


def rooms_lit(L, more=1.0):
    """The lamps of the game in the rooms."""
    for l in L["LAMPS"]:
        aimed("SPOT", l["id"], l["at"], l["dir"], l["color"], l["power"] * more, spot_size=min(l["cone"], 3.1), spot_blend=0.6, shadow_soft_size=0.12)
        aimed("POINT", l["id"], np.array(l["at"]) + np.array(l["dir"]) * 0.3, l["dir"], l["color"], l["power"] * more * 0.2, shadow_soft_size=0.1)


# ---------------------------------------------------------------- the sky
def heading(way): return np.arctan2(way[0], -way[2])  # clockwise from north, as one turns to the right


def night(scans, S, moon=True, size="4k"):
    """A panorama of a clouded evening as a clouded night: colder, deeper, and with a moon where the sun was. The middle column looks along the shot. Linear light."""
    from textures import radiance
    q = S["sky"]; im = radiance(fetch_sky(scans, q["scan"], size)).astype("f"); h, w = im.shape[:2]; grey = np.array([0.2126, 0.7152, 0.0722], "f"); l = im @ grey
    y, x = np.unravel_index(np.argmax(l[: h // 2]), (h // 2, w)); sun = 90 - 180 * (y + 0.5) / h
    turn = int(round(q["moon"][0] / 360 * w)); im = np.roll(im, w // 2 - x + turn, 1); lift = q["moon"][1] - sun
    if abs(lift) > 0.01:  # the sun stood at another height: the whole dome is tipped, and only overhead it is drawn together
        el = 90 - 180 * (np.arange(h) + 0.5) / h; was = np.where(el < 40, el - lift, 90 - (90 - el) * (50 + lift) / 50); r = np.clip((90 - was) / 180 * h - 0.5, 0, h - 1.001); a = np.floor(r).astype(int); k = (r - a)[:, None, None].astype("f"); im = im[a] * (1 - k) + im[a + 1] * k
    l = im @ grey; mid = np.percentile(l[: h // 2], 50); g = np.minimum((l / mid) ** q["deep"] * q["light"], q["most"])
    color = (1 - q["own"]) + q["own"] * im / np.maximum(l, 1e-6)[..., None]; out = g[..., None] * color * np.array(q["tint"], "f")
    az, el = np.meshgrid((np.arange(w) + 0.5) / w * 360 - 180, 90 - (np.arange(h) + 0.5) / h * 180); a, e, m0, m1 = np.radians(az), np.radians(el), *np.radians(q["moon"])
    off = np.degrees(np.arccos(np.clip(np.sin(e) * np.sin(m1) + np.cos(e) * np.cos(m1) * np.cos(a - m0), -1, 1)))
    thin = np.clip(g / q["most"], 0, 1); disc = np.clip((q["disc"] - off) / 0.12 + 0.5, 0, 1); halo = 0.5 * np.exp(-off / 1.6) + 0.12 * np.exp(-off / 7)
    if moon: out = out + np.array([0.8, 0.92, 1.0], "f") * ((disc * 2.6 + halo * 0.5) * (0.25 + 0.75 * thin))[..., None]
    return out.astype("f")


def heaven(sky, S, seen=1.0):
    """The sky as the light of the scene. seen: how bright it is for the eye itself; what it lights gets more, as film would."""
    h, w = sky.shape[:2]; f = np.array(S["look"], float) - S["from"]; a = np.arctan2(-f[2], f[0]); im = np.roll(sky, int(round(-a / (2 * np.pi) * w)), 1)[::2, ::2]
    im = np.minimum(im, 3.0); img = bpy.data.images.new("night", im.shape[1], im.shape[0], float_buffer=True); img.pixels.foreach_set(np.concatenate([im[::-1], np.ones((*im.shape[:2], 1))], -1).astype("f").ravel())
    world = bpy.data.worlds.new("Night"); bpy.context.scene.world = world; world.use_nodes = True; t = world.node_tree; bg = t.nodes.get("Background"); env = t.nodes.new("ShaderNodeTexEnvironment"); env.image = img
    ray = t.nodes.new("ShaderNodeLightPath"); m = t.nodes.new("ShaderNodeMapRange"); m.inputs[3].default_value = S["sky"]["lights"]; m.inputs[4].default_value = seen
    t.links.new(env.outputs[0], bg.inputs[0]); t.links.new(ray.outputs["Is Camera Ray"], m.inputs[0]); t.links.new(m.outputs[0], bg.inputs[1])


def moonlight(S):
    f = np.array(S["look"], float) - S["from"]; a = heading(f) + np.radians(S["sky"]["moon"][0]); e = np.radians(S["sky"]["moon"][1] + S["sky"].get("over", 0)); to = np.array([np.sin(a) * np.cos(e), np.sin(e), -np.cos(a) * np.cos(e)])
    aimed("SUN", "moon", (0, 50, 0), -to, (0.6, 0.79, 1.0), S["sky"]["sun"], angle=0.02)


def haze(density, color=(0.75, 0.88, 1.0), g=0.45, top=26.0):
    """Wet air over the sea. The lamps stand in it with a glow round them."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, top / 2 - 2)); o = bpy.context.object; o.scale = (260, 260, top + 4); o.name = "haze"; mat = bpy.data.materials.new("haze"); t = Tree(mat); t.t.nodes.remove(t.p)
    v = t.node("VolumeScatter", {"Color": (*color, 1), "Density": density, "Anisotropy": g}); t.set(t.out.inputs[1], v); o.data.materials.append(mat); return o


# ---------------------------------------------------------------- the camera
def frame(S, at=0.5):
    """Where the camera is at a share of its way, and its axes: ahead, right, up. In the game's space."""
    p = np.array(S["from"], float) * (1 - at) + np.array(S["to"], float) * at; f = np.array(S["look"], float) - p; f /= np.linalg.norm(f); r = np.cross(f, (0, 1, 0)); r /= np.linalg.norm(r); return p, f, r, np.cross(r, f)


def camera(S, at, x0, x1, y0, y1, width):
    """A camera that sees from x0 to x1 and from y0 to y1, as tangents from the axis of the shot."""
    p, f, r, u = frame(S, at); s = bpy.context.scene; d = bpy.data.cameras.new("eye"); d.sensor_fit = "HORIZONTAL"; d.angle = 2 * np.arctan((x1 - x0) / 2); d.shift_x = (x0 + x1) / 2 / (x1 - x0); d.shift_y = (y0 + y1) / 2 / (x1 - x0); d.clip_start = 0.05; d.clip_end = 900
    o = bpy.data.objects.new("eye", d); s.collection.objects.link(o); s.camera = o; m = Matrix(np.c_[B(r), B(u), B(-f)].tolist()).to_4x4(); m.translation = B(p).tolist(); o.matrix_world = m
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = width, round(width * (y1 - y0) / (x1 - x0)), 100


def settings(samples, clear):
    s = bpy.context.scene; s.render.engine = "CYCLES"; c = s.cycles; c.device, c.samples, c.use_adaptive_sampling, c.adaptive_threshold = "CPU", samples, True, 0.02
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces, c.volume_bounces = 6, 3, 3, 4, 16, 0
    c.sample_clamp_indirect, c.sample_clamp_direct, c.use_denoising, c.denoiser, c.blur_glossy = 2.0, 40.0, True, "OPENIMAGEDENOISE", 0.6; c.caustics_reflective = c.caustics_refractive = False
    s.render.film_transparent = clear; s.render.use_persistent_data = True; s.view_settings.view_transform = "Raw"


def render(path):
    """The picture as light: rows from the top, red, green, blue and how much hides the sky."""
    s = bpy.context.scene; s.render.image_settings.file_format = "OPEN_EXR"; s.render.image_settings.color_mode = "RGBA"; s.render.image_settings.color_depth = "32"; s.render.filepath = str(path.resolve())
    bpy.ops.render.render(write_still=True); im = bpy.data.images.load(str(path.resolve())); im.colorspace_settings.name = "Non-Color"; w, h = im.size; out = np.empty(w * h * 4, "f"); im.pixels.foreach_get(out); bpy.data.images.remove(im)
    return out.reshape(h, w, 4)[::-1]


def shown(c):
    """Light as the game shows it: the curve of src/fx/tone.ts, without the turns of colour."""
    m = np.array([[0.842479062253094, 0.0784335999999992, 0.0792237451477643], [0.0423282422610123, 0.878468636469772, 0.0791661274605434], [0.0423756549057051, 0.0784336, 0.879142973793104]]) * 0.5 + np.eye(3) * 0.5
    x = np.log2(np.maximum(c @ m.T, 1e-9)); d = 0.162 * (x + 4.07); hi = 0.3 + d / (1 + (np.maximum(d, 0) / 0.7) ** 2.6) ** (1 / 2.6); lo = 0.3 + d / (1 + (np.maximum(-d, 0) / 0.3) ** 1.62) ** (1 / 1.62); lo = np.maximum(0, lo - 0.028 * (1 - np.clip(lo / 0.3, 0, 1)) ** 10)
    v = np.where(d >= 0, hi, lo); lin = np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4) @ np.linalg.inv(m).T; lin = np.clip(lin, 0, 1); return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)


# ---------------------------------------------------------------- what stands there
AMBER, WORK, TEAL, STORM = (1.0, 0.5, 0.16), (1.0, 0.56, 0.22), (0.2, 0.82, 0.88), (0.5, 0.8, 1.0)
NECKS = [(x, 10.15, -17.4, 0.95) for x in (9.9, 12.4, 14.9)] + [(x, 5.45, -17.4, 0.75) for x in (-14.75, -7.25, 0.4)]  # lamps on a bent pipe: where on the wall, and how far out


def dressed(b, L, C):
    """What the game leaves off the walls outside, because nobody ever sees it there."""
    r = np.random.default_rng(22); wood = C.PLANKS.but(tint=(0.62, 0.58, 0.54), wet=0.8)
    with b.room("outside"):
        for w in L["WINDOWS"]:  # planks over the low windows, nailed on in a hurry
            if w.get("open"): continue
            x, _, z = w["at"]; side = abs(np.sin(w["yaw"])) < 0.5; out = np.sign(z if side else x); face = {1: L["BUILDING"]["z1" if side else "x1"], -1: L["BUILDING"]["z0" if side else "x0"]}[int(out)] + out * 0.03; y = 1.0
            while y < 2.38:
                h = r.uniform(0.17, 0.24); t = r.uniform(-0.045, 0.045); q = [(-0.98 + r.uniform(-0.12, 0.05), y + h / 2 - t), (0.98 + r.uniform(-0.05, 0.12), y + h / 2 + t)]
                b.beam(*[(x + a, v, face) if side else (face, v, z + a) for a, v in q], 0.03, h, wood, step=0.5, ends=True)
                y += h + r.uniform(0.045, 0.12)
        for x, y, z, o in NECKS:
            b.tube([(x, y - 0.35, z), (x, y - 0.35, z - 0.12), (x, y - 0.1, z - 0.3), (x, y + 0.16, z - o * 0.55), (x, y + 0.2, z - o * 0.8), (x, y + 0.1, z - o), (x, y - 0.04, z - o)], 0.02, C.DARK, 7, step=0.12)
            with b.at(x, y - 0.3, z - o): b.turned([(0.29, 0.0), (0.27, 0.03), (0.15, 0.14), (0.06, 0.2), (0.05, 0.27)], C.PAINT.but(tint=(0.7, 0.8, 0.75), wet=0.8), 20); b.turned([(0.05, 0.19), (0.145, 0.135), (0.265, 0.026), (0.285, 0.0)], C.Mat("stained", (1.6, 1.6, 1.5), rough=0.5), 20)
        for i in range(5): b.beam((26.9, 0.98 - 0.02 * (i % 2), -21.9 + i * 0.29), (23.0, 0.06 + 0.02 * (i % 3), -20.2 + i * 0.29), 0.27, 0.05, wood, step=0.6, ends=True)  # up to the pier
        # A rail along the arm of the slip.
        for z in np.arange(-18.4, -24.9, -1.6): b.tube([(14.0, 0.05, z), (14.0, 1.0, z)], 0.025, C.DARK, 6)
        for y in (0.55, 1.0): b.tube([(14.0, y, -18.4), (14.0, y, -24.8)], 0.02, C.DARK, 6)


def sign(at, tmp):
    """The name of the place, painted on the wall in plain full letters: two lines with room between them."""
    from PIL import Image, ImageDraw
    from signs import font
    bold = font("bowlby-one.woff2"); dots = 220; lines = []  # points of the picture for each metre
    for word, tall, apart in (("KELPHOLM", 0.84, 0.1), ("CANNERY", 0.62, 0.15)):  # metres: a capital letter, and the air between two
        f = bold(1000); box = f.getbbox("H"); f = bold(round(1000 * tall * dots / (box[3] - box[1]))); top = f.getbbox("H")[1]; x, spots = 0, []
        for c in word: q = f.getbbox(c); spots.append((c, x - q[0])); x += q[2] - q[0] + apart * dots
        lines.append((f, top, spots, x - apart * dots, tall * dots))
    gap = 0.4 * dots; wide = round(max(l[3] for l in lines)) + 8; high = round(sum(l[4] for l in lines) + gap) + 8; im = Image.new("L", (wide, high), 0); g = ImageDraw.Draw(im); y = 4
    for f, top, spots, long, tall in lines:
        for c, x in spots: g.text(((wide - long) / 2 + x, y - top), c, 255, font=f)
        y += tall + gap
    path = tmp / "sign.png"; im.save(path); mat = bpy.data.materials.new("sign"); t = Tree(mat); uv = t.node("UVMap", uv_map="uv").outputs[0]; spot = t.node("NewGeometry").outputs["Position"]
    worn = t.ramp(t.noise(spot, 2.2, 9.0, 0.7), 0.3, 0.52, 0.72, 1.0); t.set(t.p.inputs["Base Color"], t.tint((0.4, 0.36, 0.28), t.ramp(t.noise(spot, 0.9, 6.0), 0.35, 0.65, 0.75, 1.1))); t.p.inputs["Roughness"].default_value = 0.6; t.p.inputs["Coat Weight"].default_value = 0.15; t.set(t.p.inputs["Alpha"], t.mul(t.image(path, uv, True).outputs[0], worn))
    x, y, z = at; w, h = wide / dots / 2, high / dots / 2; mesh("sign", np.array([(x + w, y - h, z), (x - w, y - h, z), (x - w, y + h, z), (x + w, y + h, z)]), [(0, 1, 2), (0, 2, 3)], mat, [(0, 0), (1, 0), (1, 1), (0, 1)]); say("sign", round(2 * w, 2), "by", round(2 * h, 2))


def rocks(L, scans):
    """Broken stone round the foot of the walls, tipped there to hold the sea off, and a few ledges that were there before."""
    r = np.random.default_rng(7); kinds = [drenched(model(scans, "boulder_01", "2k", "LOD0"), 0.7, 0.5, 0.85), drenched(model(scans, "namaqualand_boulder_04", "2k", "LOD0"), 0.7, 0.42, 0.9), drenched(model(scans, "coast_rocks_05", "2k"), 0.7, 0.5, 0.8)]; middle = [np.mean(bounds(c), 0) for c in kinds]
    small = [drenched(model(scans, a, "2k", "LOD2"), 0.7, 0.5, 0.8) for a in ("boulder_01", "namaqualand_boulder_04")]
    s, S = L["BUILDING"], L["SLIP"]; ground = lambda x, z: [float(v[0, 0]) for v in bed(L, np.array([[x]]), np.array([[z]]))]; mouth = lambda x, z, by: S["x0"] - by < x < S["x1"] + by and z < s["z0"]
    def stone(k, x, y, z, size):  # any way up: the same scan is another stone each time
        way = Euler((r.uniform(-3.1, 3.1), r.uniform(-0.5, 0.5), r.uniform(0, 6.3))) if k < 2 else Euler((r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3), r.uniform(0, 6.3))); scale = size * r.uniform(0.75, 1.25, 3)
        o = put(kinds[k], x, y, z); o.rotation_euler = way; o.scale = scale; o.location = o.location - way.to_matrix() @ Vector(middle[k] * scale)
    n = 0
    while n < 1500:
        x, z = r.uniform(s["x0"] - 11, s["x1"] + 11), r.uniform(s["z0"] - 11, s["z1"] + 11); y, d = ground(x, z)
        if d < 1.0 or r.random() < max(0, (d - 5.0) / 5) or mouth(x, z, 1.3) or z > s["z0"] + 8 and r.random() < 0.8: continue
        if PATH[0] < x < PATH[1] and PATH[2] + 0.3 < z < s["z0"]: continue
        size = float(np.clip(r.lognormal(-0.75, 0.5), 0.2, 1.25)) * (0.5 if d < 1.8 else 1.0); k = int(r.choice(3, p=(0.6, 0.38, 0.02))); stone(k, x, y - 0.1 * size, z, size * (1 if k == 0 else 0.6)); n += 1
    for x, y, z, size, k in ((27.6, -1.4, -17.6, 1.4, 2), (22.4, -1.2, -22.6, 1.2, 2), (30.4, -1.8, -15.0, 1.7, 2), (4.0, -1.1, -21.6, 1.2, 0), (2.0, -1.3, -23.2, 1.5, 2), (-6.0, -1.3, -23.6, 1.3, 2), (-12.6, -1.4, -24.0, 1.5, 2), (-20.4, -1.3, -23.6, 1.6, 2), (-26.0, -1.2, -20.8, 1.7, 2), (-28.6, -1.6, -15.0, 1.7, 2)): stone(k, x, y, z, size)
    for _ in range(1000):  # what is too small to hold anything off lies between them and on the path
        x, z = r.uniform(PATH[0], PATH[1]), s["z0"] - 0.1 - abs(r.normal(0, 2.0)); y, _ = ground(x, z); size = float(np.clip(r.lognormal(-3.35, 0.65), 0.012, 0.16)); put(small[int(r.integers(2))], x, y - 0.2 * size, z, r.uniform(0, 6.3), size * r.uniform(0.7, 1.3, 3), r.uniform(-0.6, 0.6, 2))


def things(scans):
    """What they left along the wall."""
    for name, x, y, z, yaw, scale, tilt in (("wine_barrel_01", -9.4, 0, -18.0, 0.3, 1, (0, 0)), ("wine_barrel_01", -8.55, 0, -18.1, 2.0, 1, (0, 0)), ("wooden_crate_01", -12.6, 0, -18.0, 0.12, 1, (0, 0)), ("wooden_crate_01", -13.5, 0, -18.15, 1.5, 1, (0, 0)), ("old_tyre", -6.8, 0.02, -18.6, 0.4, 1, (0, 0)),
                                            ("wooden_bucket_01", -14.8, 0.0, -18.7, 0.4, 1, (0, 0)), ("wooden_ladder", -1.6, 0, -18.1, 0, 1, (0, 0))):
        c = drenched(model(scans, name, "2k"), 0.6, 0.8); put(c, x, y, z, yaw, scale, tilt); say(name, *[np.round(v, 2) for v in bounds(c)])


PIER = dict(parts=3, turn=0.24)
PIER["from"] = (29.5, -21.4); PIER["lamps"] = ((29.17, 4.3, -22.7), (35.0, 4.25, -24.2)); BUOY = (12.0, -1.75, -37.0)


def scene(L, scans, tmp, S):
    cannery(L, scans, tmp); shore(L, scans); rocks(L, scans); things(scans); sign((12.4, 8.38, -17.43), tmp); rooms_lit(L, 1.6)
    for x, y, z, o in NECKS: lamp((x, y - 0.26, z - o), WORK, 170 if y > 8 else 380, 0.075, 60, (0, -1, 0.28), 2.5)
    wash = aimed("AREA", "wash", (12.4, 8.6, -21.5), (0, -0.08, 1), WORK, 300, shape="RECTANGLE", size=11, size_y=3); wash.visible_camera = False; wash.visible_volume_scatter = False  # on the wall only, or it would hang in the mist as a slab of light; what the three lamps over the name throw back from wet air and wet wall
    lamp((14.9, 4.72, -17.72), AMBER, 520, 0.08, 90, (0, -0.75, -0.65), 2.7)
    for h in L["HIGH"]:  # behind the panes, and once more in front of them for the stones and the mist, since the dirty glass holds most of it back
        if h["axis"] != "x" or h["wall"] > 0: continue
        amber = h["at"] < 2; color = AMBER if amber else STORM; y, size = (h["y0"] + h["y1"]) / 2, dict(shape="RECTANGLE", size=h["w"] * 0.9, size_y=(h["y1"] - h["y0"]) * 0.9)
        aimed("AREA", "pane", (h["at"], y, -15.4), (0, 0.1, -1), color, (55 if amber else 20) * S.get("panes", 1), **size).visible_camera = False; aimed("AREA", "spill", (h["at"], y, -17.65), (0, -0.7, -1), color, 45 if amber else 55, **size).visible_camera = False
    for x in (-18.5, -11, -3.5, 18): aimed("AREA", "boards", (x, 1.7, -15.9), (0, -0.05, -1), AMBER, 90, shape="RECTANGLE", size=1.6, size_y=1.2).visible_camera = False; aimed("AREA", "spill", (x, 1.7, -17.6), (0, -0.2, -1), AMBER, 14, shape="RECTANGLE", size=1.4, size_y=1.2).visible_camera = False
    aimed("AREA", "mouth", (10, 3.6, -12.5), (0, -0.4, -1), (0.4, 0.8, 0.9), 60, shape="RECTANGLE", size=6, size_y=1.5).visible_camera = False
    # The pier goes out from the corner of the building, with a lamp at its end.
    c = drenched(model(scans, "modular_wooden_pier", "2k"), 0.7, 0.8)
    for i in range(PIER["parts"]): x, z = np.array(PIER["from"]) + i * 6.05 * np.array([np.cos(PIER["turn"]), -np.sin(PIER["turn"])]); put(c, x, -1.55 - 0.05 * i, z, PIER["turn"] + np.pi / 2 + (0.02, -0.015, 0.03)[i % 3], near=1)
    for x, y, z in PIER["lamps"]: lamp((x, y, z), AMBER, 300, 0.09, 60, near=1)
    lamp((23.55, 4.3, -8.0), AMBER, 260, 0.08, 60, (-0.1, -1, 0), 2.6)
    put(drenched(model(scans, "ocean_buoy", "2k"), 0.6), *BUOY, 0.4, 1.0, (0.1, 0.07), near=1); lamp((BUOY[0], 1.0, BUOY[2]), (1.0, 0.05, 0.02), 25, 0.06, 40, near=1)
    heaven(night(scans, S), S); moonlight(S); haze(S["haze"])


def water(level=-1.2):
    """For a trial. In the game the sea is live: there this one only throws light at the shore, and cuts off what lies under it."""
    bpy.ops.mesh.primitive_plane_add(size=1600, location=(0, 0, level)); o = bpy.context.object; mat = bpy.data.materials.new("sea"); t = Tree(mat); at = t.node("NewGeometry").outputs["Position"]; t.p.inputs["Base Color"].default_value = (0.004, 0.009, 0.011, 1); t.p.inputs["Roughness"].default_value = 0.06; t.p.inputs["IOR"].default_value = 1.33
    h = t.add(t.mul(t.noise(at, 0.35, 3.0), 1.0), t.mul(t.noise(at, 1.7, 4.0), 0.22)); t.set(t.p.inputs["Normal"], t.node("Bump", {"Strength": 0.55, "Distance": 0.35, "Height": h}).outputs[0]); o.data.materials.append(mat); return o


# ---------------------------------------------------------------- the pictures
MOON = 15.5  # degrees over the sea, in both: they share one picture of the sky
CLOUDS = dict(scan="citrus_orchard_puresky", disc=0.5, deep=1.7, light=0.0145, most=2.2, own=0.4, tint=(0.62, 0.84, 1.04), lights=2.8)
# across, up: how far each picture goes, as tangents from the middle. A window of 21:9 and a phone held upright both have to find something there.
SHOTS = {
    "sea": dict(across=(-0.95, 0.95), up=(-0.25, 0.42), haze=0.0018, sky=dict(CLOUDS, moon=(21.5, MOON), sun=1.1)),
    "windows": dict(across=(-1.2, 1.2), up=(-0.62, 0.62), haze=0.0024, panes=2.2, near=8.0, sky=dict(CLOUDS, moon=(-15.0, MOON), sun=0.22)),
}
SKY = dict(az=(-75.0, 69.0), el=(-3.0, 62.0), dots=18)  # what of the sky the two can see, from the moon to the left and right
QUALITY = dict(sea=97, windows=85)  # of the files, 0 to 100. All of them together have 1.2 MB
MOST, FINE = 4.0, 200.0  # the light in a picture: log2(1 + FINE * light) as a part of what it is for MOST
CELLS = 240
coded = lambda c: np.log2(1 + FINE * np.clip(c, 0, MOST)) / np.log2(1 + FINE * MOST)


def build_shot(L, scans, tmp, name):
    ways = {s["id"]: s for s in L["SHOTS"]}; S = {**ways[name], **SHOTS[name]}; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.preferences.filepaths.use_scripts_auto_execute = False
    scene(L, scans, tmp, S); S["water"] = water(); say(name, "is there"); return S


def save(path, im, **k):
    from PIL import Image
    Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype("u1")).save(path, method=6, **k); say(path.name, im.shape, path.stat().st_size // 1024, "KB"); return path.stat().st_size


def far_off(S, width, tmp):
    """How far each point is from the camera, straight ahead. Glass counts as a wall."""
    s = bpy.context.scene; layer = s.view_layers[0]; mat = bpy.data.materials.get("far") or bpy.data.materials.new("far"); t = Tree(mat); t.set(t.out.inputs[0], t.node("Emission", {0: (1, 1, 1, 1), 1: t.node("CameraData").outputs["View Z Depth"]}))
    was = s.render.resolution_x, s.render.resolution_y, s.cycles.samples, s.cycles.pixel_filter_type; s.render.resolution_y = round(was[1] * width / was[0]); s.render.resolution_x = width
    layer.material_override = mat; s.cycles.samples = 1; s.cycles.use_denoising = False; s.cycles.pixel_filter_type = "BOX"; s.cycles.filter_width = 0.01; c = s.cycles.sample_clamp_direct; s.cycles.sample_clamp_direct = 0; out = render(tmp / "far.exr")
    s.render.resolution_x, s.render.resolution_y, s.cycles.samples, s.cycles.pixel_filter_type = was; s.cycles.filter_width = 1.5; s.cycles.use_denoising = True; s.cycles.sample_clamp_direct = c; layer.material_override = None
    return np.where(out[..., 3] > 0.5, out[..., 0], np.inf)


def solid(S, tmp):
    """What hides the sky by itself, without the mist: sharp, and not a guess from a few hundred rays that got lost in it."""
    s = bpy.context.scene; layer = s.view_layers[0]; mist = bpy.data.objects["haze"]; mist.hide_render = True; layer.material_override = bpy.data.materials["far"]; was = s.cycles.samples; s.cycles.samples = 32; s.cycles.use_denoising = False
    a = render(tmp / "solid.exr")[..., 3]; layer.material_override = None; s.cycles.samples = was; s.cycles.use_denoising = True; mist.hide_render = False; return np.clip(a, 0, 1)


def soft(v, w, r):
    """v, as an even mean over r points each way that counts w of each."""
    def run(a, axis):
        for _ in range(3): p = np.concatenate([np.zeros_like(np.take(a, [0], axis)), np.cumsum(np.pad(a, [(r, r) if i == axis else (0, 0) for i in range(2)], mode="edge"), axis)], axis); n = p.shape[axis]; a = (np.take(p, range(2 * r + 1, n), axis) - np.take(p, range(0, n - 2 * r - 1), axis)) / (2 * r + 1)
        return a
    return run(run((v * w).astype(float), 0), 1) / np.maximum(run(run(w.astype(float), 0), 1), 1e-4)


def grid(z, across, down):
    """One number for each corner of the net that the game stretches: where something ends in front of something else, the nearer of the two, so that the net tears behind the edge and not on it. Where there is nothing, what is next to it."""
    h, w = z.shape; out = np.full((down + 1, across + 1), np.inf); r = 0.8 * w / across
    for j in range(down + 1):
        for i in range(across + 1):
            y, x = j * h / down, i * w / across; b = z[max(0, int(y - r)):int(y + r) + 1, max(0, int(x - r)):int(x + r) + 1]; v = b[np.isfinite(b)]
            if v.size: m = v.min(); c = z[min(h - 1, int(y)), min(w - 1, int(x))]; out[j, i] = c if np.isfinite(c) and v.max() < m * 1.12 and v.size == b.size else m
    k = 1 / out; least = k[k > 0].min() if (k > 0).any() else 0.02
    for _ in range(3):  # a little way outwards from what is there. Beyond that is only mist, as far away as can be
        p = np.pad(k, 1); n = sum((np.roll(p, a, (0, 1)) > 0).astype(float) for a in ((0, 1), (0, -1), (1, 0), (-1, 0))); v = sum(np.roll(p, a, (0, 1)) for a in ((0, 1), (0, -1), (1, 0), (-1, 0))); k = np.where((k == 0) & (n[1:-1, 1:-1] > 0), v[1:-1, 1:-1] / np.maximum(n[1:-1, 1:-1], 1), k)
    return np.where(k == 0, least, k)


def paint(S, name, out, width, samples, tmp):
    """Two pictures of a shot, what is close by and all the rest, for the camera in the middle of its way. Beside each how far away it is, and how it looks in a stroke of lightning."""
    s = bpy.context.scene; x0, x1 = S["across"]; y0, y1 = S["up"]; settings(samples, True); camera(S, 0.5, x0, x1, y0, y1, width); p, f = frame(S, 0.5)[:2]; drawn = [o for o in s.collection.objects if o.type in ("MESH", "EMPTY")]; mist = bpy.data.objects["haze"]; S["water"].is_holdout = True
    if "near" in S:
        for o in drawn:
            if o.type == "EMPTY": o["near"] = int((o.location - Vector(B(p))).length < S["near"])
    near = [o for o in drawn if o.get("near")]; far = [o for o in drawn if not o.get("near") and o is not S["water"] and o is not mist]; say(len(near), "things close by"); layers = []
    for kind in ("far", "near"):
        for o in near: o.visible_camera = kind == "near"
        for o in far: o.is_holdout = kind == "near"
        mist.visible_camera = kind == "far"; c = render(tmp / "plate.exr"); say(name, kind, "painted")
        mist.hide_render = True; z = far_off(S, CELLS * 8, tmp); mist.hide_render = False
        if kind == "far": a = solid(S, tmp); through = soft(np.clip((c[..., 3] - a) / np.maximum(1 - a, 0.05), 0, 1), (a < 0.02).astype("f"), max(4, width // 160)); c = np.concatenate([c[..., :3], np.clip(a + (1 - a) * through, 0, 1)[..., None]], -1)
        layers.append(dict(kind=kind, c=c, z=z))
    # The same once more under a sky that is white all over and a stroke high on the left, without a lamp.
    lights = [o for o in s.collection.objects if o.type == "LIGHT"]; mist.hide_render = True; glow = [m for m in bpy.data.materials if m.name.startswith("bulb")]
    for o in lights: o.hide_render = True
    for m in glow:
        for n in m.node_tree.nodes:
            if n.type == "EMISSION": n.inputs[1].default_value = 0
    a = heading(f) - 0.9; stroke = aimed("SUN", "stroke", (0, 60, 0), (-np.sin(a) * 0.75, -0.66, np.cos(a) * 0.75), (1, 1, 1), 2.2, angle=0.1); world = bpy.data.worlds.new("White"); world.use_nodes = True; bg = world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 0.35; s.world = world
    small = s.render.resolution_x, s.render.resolution_y; s.render.resolution_y = round(small[1] * 960 / small[0]); s.render.resolution_x = 960; s.cycles.samples = max(32, samples // 4)
    for q in layers:
        for o in near: o.visible_camera = q["kind"] == "near"
        for o in far: o.is_holdout = q["kind"] == "near"
        q["stroke"] = render(tmp / "stroke.exr")
    bpy.data.objects.remove(stroke); np.savez(tmp / f"{name}.npz", **{f"{q['kind']}-{k}": q[k] for q in layers for k in ("c", "z", "stroke")}); return pack(S, name, out, tmp)


def pack(S, name, out, tmp):
    """The files of a shot, from what was painted last."""
    from PIL import Image
    x0, x1 = S["across"]; y0, y1 = S["up"]; p, f, r, u = frame(S, 0.5); had = np.load(tmp / f"{name}.npz"); layers = [dict(kind=kind, **{k: had[f"{kind}-{k}"] for k in ("c", "z", "stroke")}) for kind in ("far", "near")]; info, depths, strokes, weight = [], [], [], 0
    for q in layers:  # each is cut to what is in it
        c = q["c"]; h, w = c.shape[:2]
        if q["kind"] == "far":  # only mist up there: it ends softly
            v = np.linspace(y1, y0, h)[:, None, None]; whole = c[..., 3:] > 0.97; c = c * np.where(whole, 1, np.clip((y1 - v) / (0.4 * (y1 - 0.2 if y1 > 0.3 else 1)), 0, 1)) if name == "sea" else c
        on = c[..., 3] > 0.004; ys, xs = np.flatnonzero(on.any(1)), np.flatnonzero(on.any(0)); step = 8 * w // (CELLS * 8); a0, a1 = xs[0] // step * step, min(w, -(-(xs[-1] + 1) // step) * step); b0, b1 = ys[0] // step * step, min(h, -(-(ys[-1] + 1) // step) * step); t = lambda im: im[round(b0 / h * im.shape[0]):round(b1 / h * im.shape[0]), round(a0 / w * im.shape[1]):round(a1 / w * im.shape[1])]
        c = c[b0:b1, a0:a1]; cells = round((a1 - a0) / step), round((b1 - b0) / step); k = grid(t(q["z"]), *cells); lo, hi = float(k.min()), float(k.max()); depths.append(np.round((k - lo) / max(hi - lo, 1e-9) * 65535).astype(int)); strokes.append(coded(t(q["stroke"])[..., :3] @ (0.27, 0.6, 0.13) * 1.0))
        d = np.random.default_rng(1).uniform(-0.5, 0.5, c.shape[:2])[..., None] / 255; file = f"open-{name}-{q['kind']}.webp"; weight += save(out / file, np.concatenate([coded(c[..., :3]) + d * (c[..., 3:] > 0), c[..., 3:]], -1), quality=QUALITY[name], exact=True)
        e = lambda v, a0_, a1_, n: a0_ + (a1_ - a0_) * v / n; info.append(dict(file=file, across=[round(float(e(a0, x0, x1, w)), 5), round(float(e(a1, x0, x1, w)), 5)], up=[round(float(e(b1, y1, y0, h)), 5), round(float(e(b0, y1, y0, h)), 5)], cells=cells, far=[round(lo, 6), round(hi, 6)], width=int(a1 - a0)))
    # Both nets in one small picture, and both strokes in another, one over the other.
    wide, rows = max(d.shape[1] for d in depths), 0; net = np.zeros((sum(d.shape[0] for d in depths), wide, 3), "u1")
    for d, i in zip(depths, info): net[rows:rows + d.shape[0], : d.shape[1], 0], net[rows:rows + d.shape[0], : d.shape[1], 1] = d >> 8, d & 255; i["row"] = net.shape[0] - rows - d.shape[0]; rows += d.shape[0]
    path = out / f"open-{name}-net.webp"; Image.fromarray(net).save(path, lossless=True, method=6, exact=True); weight += path.stat().st_size; say(path.name, net.shape, path.stat().st_size // 1024, "KB")
    wide = max(d.shape[1] for d in strokes); rows = 0; sheet = np.zeros((sum(d.shape[0] for d in strokes), wide), "f")
    for d, i in zip(strokes, info): sheet[rows:rows + d.shape[0], : d.shape[1]] = d; i["stroke"] = [0, round(1 - (rows + d.shape[0]) / sheet.shape[0], 5), round(d.shape[1] / wide, 5), round(d.shape[0] / sheet.shape[0], 5)]; rows += d.shape[0]
    weight += save(out / f"open-{name}-stroke.webp", sheet, quality=60); az = heading(f) + np.radians(S["sky"]["moon"][0]); e = np.radians(MOON); v = lambda a: [round(float(x), 6) for x in a]
    return dict(id=name, eye=v(p), ahead=v(f), right=v(r), up=v(u), moon=v((np.sin(az) * np.cos(e), np.sin(e), -np.cos(az) * np.cos(e))), layers=info), weight


def paint_sky(scans, out):
    S = dict(sky=dict(CLOUDS, moon=(0.0, MOON))); im = night(scans, S, False, "8k"); h, w = im.shape[:2]; (a0, a1), (e0, e1) = SKY["az"], SKY["el"]; c = im[round((90 - e1) / 180 * h):round((90 - e0) / 180 * h), round((a0 + 180) / 360 * w):round((a1 + 180) / 360 * w)]
    from PIL import Image
    size = round((a1 - a0) * SKY["dots"]), round((e1 - e0) * SKY["dots"]); c = np.stack([np.asarray(Image.fromarray(coded(c[..., i]).astype("f")).resize(size, Image.LANCZOS)) for i in range(3)], -1)
    SKY["width"] = size[0]; return save(out / "open-sky.webp", c + np.random.default_rng(2).uniform(-0.5, 0.5, c.shape[:2])[..., None] / 255, quality=84)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("layout"); ap.add_argument("scans"); ap.add_argument("out"); ap.add_argument("--only", default=""); ap.add_argument("--again", action="store_true"); ap.add_argument("--width", type=int, default=3840); ap.add_argument("--samples", type=int, default=128); ap.add_argument("--look", action="append", default=[], metavar="JPG@SHOT:SHARE")
    a = ap.parse_args(); L = json.loads(Path(a.layout).read_text()); scans, out = Path(a.scans), Path(a.out); tmp = Path(tempfile.gettempdir()) / "opening"; tmp.mkdir(exist_ok=True); from PIL import Image
    S = was = None
    for shot in a.look:
        jpg, _, pose = shot.partition("@"); name, share, *_ = pose.split(":")
        if was != name: S = build_shot(L, scans, tmp, name); was = name
        k = np.tan(np.radians(S["fov"] / 2)); settings(a.samples, False); camera(S, float(share), -k * 16 / 9, k * 16 / 9, -k, k, a.width); c = render(tmp / "look.exr"); say("mean light in stops", float(np.log2(np.maximum(c[..., :3] @ (0.27, 0.6, 0.13), 5e-4)).mean()))
        Image.fromarray((shown(c[..., :3]) * 255 + 0.5).astype("u1")).save(jpg, quality=92); say(jpg)
    if a.look: return
    path = HERE.parents[1] / "src/world/plates.json"; info = json.loads(path.read_text()) if path.exists() else {}; old = {s["id"]: s for s in info.get("shots", [])}; total = paint_sky(scans, out)
    for name in SHOTS:
        if a.only and name not in a.only.split(","): continue
        old[name], weight = pack({**{s["id"]: s for s in L["SHOTS"]}[name], **SHOTS[name]}, name, out, tmp) if a.again else paint(build_shot(L, scans, tmp, name), name, out, a.width, a.samples, tmp); total += weight
    path.write_text(json.dumps(dict(most=MOST, fine=FINE, sky=dict(az=SKY["az"], el=SKY["el"], width=SKY["width"]), shots=[old[n] for n in SHOTS if n in old]), indent=1) + "\n"); say("in all", total // 1024, "KB")


if __name__ == "__main__": main()
