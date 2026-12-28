"""Builds the cannery and bakes its light. pip install bpy pillow numpy, then

node --experimental-strip-types tools/world/export-layout.mjs layout.json
python tools/world/build.py layout.json SCANS public/world [--size 2048] [--samples 256] [--view out.png@x,y,z,yaw,pitch ...]

SCANS is the folder textures.py uses. With --view it renders pictures instead of baking.
"""

import argparse, tempfile
import json
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from cannery import build  # noqa: E402
from mesh import LAYERS, PROPS, SET, light_uv, pack, triangles  # noqa: E402
from shift import shift  # noqa: E402

MEANS = json.loads((HERE / "means.json").read_text())
KINDS = ("moon", "lamps", "live")
B = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)  # the game's axes to Blender's


def say(*a):
    print(f"[{time.time() - T0:6.1f} s]", *a, flush=True)


T0 = time.time()


# ---------------------------------------------------------------- scans
def load_prop(spec, scans):
    """A scan as triangles: joined, thinned out, standing on y = 0 (what hangs keeps its own origin)."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(scans / spec["scan"] / "model.glb"))
    new = [o for o in bpy.data.objects if o not in before]
    v, n, uv, tri, at = [], [], [], [], 0
    only = spec.get("parts") == "0"
    for o in new:
        if o.type != "MESH" or o.name.startswith("Icosphere"):
            continue
        me = o.data
        me.calc_loop_triangles()
        keep = sum(1 for t in me.loop_triangles if not only or t.material_index == 0)
        o["keep"] = keep
    total = sum(o.get("keep", 0) for o in new if o.type == "MESH")
    for o in new:
        if o.type != "MESH" or o.name.startswith("Icosphere") or not o.get("keep"):
            continue
        # Same smooth look with fewer triangles: a quarter of them go where the surface is flat.
        ratio = min(1.0, spec["tris"] / max(total, 1))
        if ratio < 0.98:
            weld = o.modifiers.new("w", "WELD")
            weld.merge_threshold = 1e-5
            m = o.modifiers.new("d", "DECIMATE")
            m.ratio = ratio
        deps = bpy.context.evaluated_depsgraph_get()
        me = o.evaluated_get(deps).to_mesh()
        me.calc_loop_triangles()
        w = np.array(o.matrix_world)
        co = np.empty(len(me.vertices) * 3, "f"); me.vertices.foreach_get("co", co)
        nor = np.empty(len(me.loops) * 3, "f"); me.corner_normals.foreach_get("vector", nor)
        tuv = np.empty(len(me.loops) * 2, "f"); me.uv_layers[0].data.foreach_get("uv", tuv)
        vi = np.empty(len(me.loops), "i"); me.loops.foreach_get("vertex_index", vi)
        t = np.empty(len(me.loop_triangles) * 3, "i"); me.loop_triangles.foreach_get("loops", t)
        mi = np.empty(len(me.loop_triangles), "i"); me.loop_triangles.foreach_get("material_index", mi)
        t = t.reshape(-1, 3)[mi == 0] if only else t.reshape(-1, 3)
        co = co.reshape(-1, 3)[vi] @ w[:3, :3].T + w[:3, 3]
        nor = nor.reshape(-1, 3) @ np.linalg.inv(w[:3, :3])
        nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
        loops = np.c_[co, nor, tuv.reshape(-1, 2)].astype("f")
        used, idx = np.unique(np.round(loops[t.ravel()], 4), axis=0, return_inverse=True)
        v.append(used[:, :3]); n.append(used[:, 3:6]); uv.append(used[:, 6:]); tri.append(idx.reshape(-1, 3) + at)
        at += len(used)
    for o in new:
        bpy.data.objects.remove(o, do_unlink=True)
    v, n, uv, tri = np.concatenate(v), np.concatenate(n), np.concatenate(uv), np.concatenate(tri)
    # Blender's axes back to the game's. The front of a scan looks along +Z here, so a turn of half a circle makes it look along -Z.
    back = lambda a: np.stack([-a[:, 0], a[:, 2], a[:, 1]], -1)
    v, n = back(v), back(n)
    if spec["id"] in ("cask", "drum", "tub", "toolbox", "vice", "stool", "chest", "ladder", "broom", "thermos", "board"):
        v[:, 1] -= v[:, 1].min()
    say(spec["id"], len(tri), "triangles", len(v), "vertices", np.round(np.ptp(v, 0), 2), "low", np.round(v.min(0), 2))
    return v, n, uv, tri


def gather(b, props):
    """Every patch and every placed scan as {zone: [parts]} of plain arrays."""
    parts = []
    for q in b.patches:
        m, n = q.p.shape[:2]
        k = m * n
        t = q.tris if q.tris is not None else triangles(m, n)
        parts.append(dict(zone=q.zone, props=False, p=q.p.reshape(-1, 3), n=q.n.reshape(-1, 3), uv=q.uv.reshape(-1, 2), t=t, tint=q.tint.reshape(-1, 3), sway=q.sway.reshape(-1), lm=None if q.lit != "map" else q, layer=LAYERS.index(q.mat.layer), mat=q.mat, mean=np.array(MEANS["surfaces"][q.mat.layer]), k=k))
    for zone, name, x, y, z, yaw, pitch, roll, scale, tint in b.placed:
        v, n, uv, t = props[name]
        cy, sy, cp, sp, cr, sr = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch), np.cos(roll), np.sin(roll)
        turn = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
        parts.append(dict(zone=zone, props=True, p=v @ turn.T * scale + (x, y, z), n=n @ turn.T, uv=uv, t=t, tint=np.full((len(v), 3), tint), sway=np.zeros(len(v)), lm=None, layer=PROPS.index(name), mat=None, mean=np.array(MEANS["props"][name]), k=len(v)))
    # Points no triangle uses (cut out of the ground) go.
    for a in parts:
        used = np.unique(a["t"])
        if len(used) < a["k"]:
            new = np.full(a["k"], -1); new[used] = np.arange(len(used))
            a["t"] = new[a["t"]]
            for f in ("p", "n", "uv", "tint", "sway"): a[f] = a[f][used]
            a["k"] = len(used)
    return parts


# ---------------------------------------------------------------- the scene for Cycles
def material():
    mat = bpy.data.materials.new("Cannery")
    mat.use_nodes = True  # still needed before Blender 6
    t = mat.node_tree
    p = t.nodes.get("Principled BSDF")
    p.inputs["Roughness"].default_value = 1
    p.inputs["Specular IOR Level"].default_value = 0
    a = t.nodes.new("ShaderNodeAttribute"); a.attribute_name = "albedo"
    t.links.new(a.outputs["Color"], p.inputs["Base Color"])
    return mat


def to_object(name, parts, mat, size=None):
    first = np.r_[0, np.cumsum([a["k"] for a in parts])]
    p = B(np.concatenate([a["p"] for a in parts]))
    t = np.concatenate([a["t"] + f for a, f in zip(parts, first)])
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(p)); me.vertices.foreach_set("co", p.astype("f").ravel())
    me.loops.add(t.size); me.loops.foreach_set("vertex_index", t.astype("i").ravel())
    me.polygons.add(len(t)); me.polygons.foreach_set("loop_start", np.arange(0, t.size, 3, dtype="i"))
    c = np.concatenate([np.minimum(a["tint"] * a["mean"], 0.8) for a in parts])
    at = me.attributes.new("albedo", "FLOAT_COLOR", "POINT")
    at.data.foreach_set("color", np.c_[c, np.ones(len(c))].astype("f").ravel())
    if size:
        uv = np.concatenate([light_uv(a["lm"], size).reshape(-1, 2) for a in parts])
        layer = me.uv_layers.new(name="light")
        layer.data.foreach_set("uv", uv[t.ravel()].astype("f").ravel())
    me.materials.append(mat)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def lights(L, sky):
    """Three sets: the moon with the sky, everything that burns or needs current, and the lamps that move. Of those each has a colour of its own, red, green or blue, so that one bake holds three
    pictures that know nothing of each other: what is red bounces off as red and never becomes green."""
    scene = bpy.context.scene
    world = bpy.data.worlds.new("Night"); scene.world = world; world.use_nodes = True
    t = world.node_tree
    bg = t.nodes.get("Background")
    # The sea occludes the lower hemisphere. Keep the original lighting boundary 64 rows below the horizon.
    im = np.asarray(sky, float)[:1088] / 255
    full = np.concatenate([im, np.repeat(im[-1:] * 0.25, 2048 - im.shape[0], 0)])[::8, ::8] ** 2.2
    img = bpy.data.images.new("sky", full.shape[1], full.shape[0], float_buffer=True)
    img.pixels.foreach_set(np.concatenate([full[::-1], np.ones((*full.shape[:2], 1))], -1).astype("f").ravel())
    env = t.nodes.new("ShaderNodeTexEnvironment"); env.image = img
    turn = t.nodes.new("ShaderNodeMapping"); co = t.nodes.new("ShaderNodeTexCoord")
    turn.inputs["Rotation"].default_value = (0, 0, np.pi + L["SKY_TURN"])
    t.links.new(co.outputs["Generated"], turn.inputs["Vector"]); t.links.new(turn.outputs["Vector"], env.inputs["Vector"]); t.links.new(env.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = L["SKY_LIGHT"]
    out = {"moon": [], "lamps": [], "live": []}
    def add(kind, name, at, way, color, set_):
        d = bpy.data.lights.new(name, kind); d.color = color
        ob = bpy.data.objects.new(name, d); scene.collection.objects.link(ob)
        ob.location = B(np.array(at, float)); ob.rotation_euler = Vector(B(np.array(way, float))).to_track_quat("-Z", "Y").to_euler()
        out[set_].append(ob)
        return d
    d = add("SUN", "moon", (0, 20, 0), L["MOON"], L["MOON_COLOR"], "moon"); d.energy = L["MOON_LIGHT"]; d.angle = 0.03
    for l in L["LAMPS"]:
        d = add("SPOT", l["id"], l["at"], l["dir"], l["color"], "lamps")
        d.energy = l["power"]; d.spot_size = min(l["cone"], 3.1); d.spot_blend = 0.6
        d.shadow_soft_size = {"fire": 0.28, "tube": 0.3, "flood": 0.12}.get(l["kind"], 0.06)
        # A bulb in a cage shines every way, and a shade lets some light past.
        spill = {"wall": 0.25, "red": 0.25, "fire": 0.0}.get(l["kind"], 0.09)
        if spill:
            d = add("POINT", l["id"] + " all round", np.array(l["at"]) + np.array(l["dir"]) * (0 if l["kind"] in ("wall", "red") else 0.35), l["dir"], l["color"], "lamps"); d.energy = l["power"] * spill; d.shadow_soft_size = 0.05
    for l in L["SIGNALS"].values():
        pure = [float(i == l["field"]) for i in range(3)]
        if l["id"] == "lighthouse": d = add("SUN", l["id"], (0, 20, 0), -np.array(l["at"], float), pure, "live"); d.energy = l["power"]; d.angle = 0.012
        else: d = add("POINT", l["id"], l["at"], (0, -1, 0), pure, "live"); d.energy = l["power"]; d.shadow_soft_size = 0.05
    return out, bg


def only(sets, bg, which, L):
    for k, obs in sets.items():
        for o in obs: o.hide_render = k != which
    bg.inputs["Strength"].default_value = L["SKY_LIGHT"] if which == "moon" else 0


def settings(samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    c = s.cycles
    c.device, c.samples, c.max_bounces, c.diffuse_bounces, c.transparent_max_bounces = "CPU", samples, 6, 6, 32
    c.use_adaptive_sampling = False
    c.sample_clamp_indirect = 4
    s.render.bake.margin = 2; s.render.bake.margin_type = "EXTEND"; s.render.bake.use_clear = True


# How high each locker of a row is, from its own left to its right, and the size of one: ROW and BOX of src/stations.
LOCKERS = dict(ironbelly=(1.82, 1.82, 1.82), quickhands=(0.98, 1.82, 0.98), sealegs=(1.82, 1.82, 0), secondwind=(1.42, 1.82, 1.42))

# What `place` in src/stations/crane.ts finds out about the room of each crane: how far the rail goes to the left and to the right of the place, how high it hangs,
# where its hangers end, and how deep and how high the casing is that the hoist drives into at the left end. 0 deep: a wall is right behind it.
CRANES = {"crane-dock": (-5.5, 5.5, 3.35, 5.75, 1.3, 2.39), "crane-boiler": (-5.5, 4.8, 3.35, 5.75, 1.4, 1.02), "crane-cold": (-1.7, 5.5, 3.1, 3.4, 0, 2.39)}


def wall_behind(L, p, x, y=1.0, reach=1.0):
    """How far before a place the wall behind it is, x metres to its side: as wallAt of src/stations finds it, from one metre in front of the place backwards."""
    way = np.array([-np.sin(p["yaw"]), 0, -np.cos(p["yaw"])]).round(); eye = np.array(p["at"]) + way * reach + np.array([way[2], y, -way[0]]) * (x, 1, x)
    k, near = int(np.abs(way).argmax()), reach * 2
    for s in L["SOLIDS"]:
        if s["blocks"] == "only" or "corners" not in s: continue
        lo, hi = np.min(s["corners"], 0), np.max(s["corners"], 0)
        if any(not lo[i] <= eye[i] <= hi[i] for i in range(3) if i != k): continue
        far = (eye[k] - (hi[k] if way[k] > 0 else lo[k])) * way[k]
        if 0 <= far < near: near = far
    if near >= reach * 2: raise RuntimeError(f"no wall behind {p['id']}")
    return reach - near


def guests(L):
    """The lockers with the tins and what stays of the crane in each of its three places belong to src/stations, and the game draws them. Here they only stand in the light,
    so that the floor and the wall are dark where they stand. The light maps see them, the probes do not: those light the lockers themselves, and one inside a locker would make it black."""
    at, faces, hangs = [], [], []  # hangs: the faces of what is overhead
    def put(p, start):  # from the space of a place, where +z is to the one who stands before it, into the world
        way = (round(-np.sin(p["yaw"])), round(-np.cos(p["yaw"])))  # where it faces, and its own right is (way z, -way x)
        at[start:] = [(p["at"][0] + x * way[1] + z * way[0], p["at"][1] + y, p["at"][2] - x * way[0] + z * way[1]) for x, y, z in at[start:]]
    def box(x0, x1, y0, y1, z0, z1):
        faces.extend([tuple(len(at) + i for i in f) for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))])
        at.extend((x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1))
    for p in L["PERKS"]:
        start = len(at)
        back = max(wall_behind(L, p, 0), wall_behind(L, p, 0.5)); say(p["id"], "wall at", round(float(back), 4))
        for i, h in zip((-1, 0, 1), LOCKERS[p["perk"]]):
            if not h: continue
            box(i * 0.36 - 0.175, i * 0.36 + 0.175, 0.125, 0.12 + h, back + 0.005, back + 0.455)
            for x in (-0.13, 0.13):
                for z in (back + 0.05, back + 0.41): box(i * 0.36 + x - 0.02, i * 0.36 + x + 0.02, 0, 0.125, z - 0.02, z + 0.02)
        put(p, start)
    for p in L["CRATES"]:
        start = len(at); left, right, rail, ceiling, deep, tall = CRANES[p["id"]]; top = rail + 0.225; first = len(faces)
        for y in (0, 0.16): box(left - deep, right, rail + y - 0.007, rail + y + 0.007, -0.06, 0.06)  # the joist
        box(left - deep, right, rail, rail + 0.16, -0.005, 0.005)
        for x in np.arange(left + 0.5, right, 1.6): box(x - 0.025, x + 0.025, rail + 0.16, ceiling, -0.025, 0.025)
        for x, way, far, h, low in ((left, 1, deep, tall, 2.3), (right, -1, 0, 1.02, 0.93)):  # a curtain of rubber at each end, its frame, and the dark behind it
            for z in (-0.45, 0.45): box(*sorted((x, x + way * 0.1)), top - h, top, z - 0.03, z + 0.03)
            box(*sorted((x, x + way * 0.1)), rail + 0.21, rail + 0.27, -0.48, 0.48); box(*sorted((x + way * 0.077, x + way * 0.091)), rail + 0.2 - low, rail + 0.2, -0.418, 0.418)
            box(*sorted((x + way * 0.005 - far, x + way * 0.055 - far)), top - h + 0.035, top - 0.035, -0.45, 0.45)
            if far:
                for z in (-0.47, 0.47): box(x - far, x, top - h, top, z - 0.01, z + 0.01)
                for y in (top - h, top): box(x - far, x, y - 0.01, y + 0.01, -0.48, 0.48)
                box(x - far - 0.01, x - far + 0.01, top - h, top, -0.48, 0.48)
        hangs.extend(range(first, len(faces)))
        for z in (-0.53, 0.53): box(-1.61, -0.11, 0, 0.035, z - 0.05, z + 0.05)  # the hatch, with the plate over it
        for x in (-1.56, -0.16): box(x - 0.05, x + 0.05, 0, 0.035, -0.53, 0.53)
        box(-1.52, -0.2, 0.021, 0.035, -0.49, 0.49)
        for x in (0.42, 1.14):  # the two trestles that the crate is set down on
            box(x - 0.05, x + 0.05, 0.33, 0.4, -0.38, 0.38); box(x - 0.015, x + 0.015, 0.11, 0.15, -0.32, 0.32)
            for z in (-0.32, 0.32): box(x - 0.0225, x + 0.0225, 0, 0.33, z - 0.0225, z + 0.0225); box(x - 0.065, x + 0.065, 0, 0.01, z - 0.065, z + 0.065)
        for z in (-0.32, 0.32): box(0.42, 1.14, 0.2525, 0.2875, z - 0.015, z + 0.015)
        box(0.4, 1.16, 0.13, 0.33, 0.349, 0.361)
        put(p, start)
    me = bpy.data.meshes.new("guests"); me.from_pydata(B(np.array(at, float)).tolist(), [], faces); me.update()
    # What hangs overhead lets a part of the light through. At full strength it turns whole pieces of wall almost black, the eye in src/fx opens for that by up to 4 %,
    # and then every shot is brighter too: that is more flash than the limit has to spare.
    for name, through in (("guests", 0), ("guests overhead", 0.85)):
        mat = bpy.data.materials.new(name); mat.use_nodes = True; t = mat.node_tree; q = t.nodes.get("Principled BSDF")
        q.inputs["Base Color"].default_value = (0.12, 0.21, 0.19, 1); q.inputs["Roughness"].default_value = 1; q.inputs["Specular IOR Level"].default_value = 0
        if through:
            mix = t.nodes.new("ShaderNodeMixShader"); mix.inputs["Fac"].default_value = through
            t.links.new(q.outputs[0], mix.inputs[1]); t.links.new(t.nodes.new("ShaderNodeBsdfTransparent").outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], t.nodes.get("Material Output").inputs["Surface"])
        me.materials.append(mat)
    for i in hangs: me.polygons[i].material_index = 1
    ob = bpy.data.objects.new("guests", me); bpy.context.scene.collection.objects.link(ob)
    return ob


def bake(ob, w, h, margin=2):
    img = bpy.data.images.new("target", w, h, float_buffer=True); img.colorspace_settings.name = "Non-Color"
    t = ob.data.materials[0].node_tree
    node = t.nodes.new("ShaderNodeTexImage"); node.image = img; t.nodes.active = node
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.context.scene.render.bake.margin = margin
    if "FINISHED" not in bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=margin): raise RuntimeError("the bake failed")
    out = np.empty(w * h * 4, "f"); img.pixels.foreach_get(out)
    t.nodes.remove(node); bpy.data.images.remove(img)
    return out.reshape(h, w, 4)[..., :3]


def denoise(m, islands):
    """Blender's own denoiser over a light map. The gaps between the islands are filled first, so that no black creeps in."""
    raw = m; m, full = m.copy(), m.sum(-1) > 0
    for _ in range(12):
        total, n = np.zeros_like(m), np.zeros(full.shape)
        for ax in (0, 1):
            for s in (1, -1): total += np.roll(m * full[..., None], s, ax); n += np.roll(full, s, ax)
        new = ~full & (n > 0)
        m[new] = total[new] / n[new][:, None]; full |= new
    h, w = m.shape[:2]
    img = bpy.data.images.new("noisy", w, h, float_buffer=True); img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.concatenate([m, np.ones((h, w, 1), "f")], -1).astype("f").ravel())
    # A glowing picture in front of a flat camera, one sample for each texel: this way the denoiser of Cycles does it, without a graphics card.
    s = bpy.data.scenes.new("denoise"); s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.render.engine = "CYCLES"; c = s.cycles; c.device, c.samples, c.use_adaptive_sampling, c.use_denoising, c.denoiser, c.denoising_input_passes = "CPU", 1, False, True, "OPENIMAGEDENOISE", "RGB"
    c.pixel_filter_type = "BOX"; c.filter_width = 0.01
    s.render.image_settings.file_format = "OPEN_EXR"; s.render.image_settings.color_depth = "32"
    mat = bpy.data.materials.new("noisy"); mat.use_nodes = True; t = mat.node_tree; t.nodes.clear()
    tex, glow, end = t.nodes.new("ShaderNodeTexImage"), t.nodes.new("ShaderNodeEmission"), t.nodes.new("ShaderNodeOutputMaterial")
    tex.image = img; tex.interpolation = "Closest"; t.links.new(tex.outputs["Color"], glow.inputs["Color"]); t.links.new(glow.outputs[0], end.inputs["Surface"])
    me = bpy.data.meshes.new("noisy"); me.from_pydata([(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0)], [], [(0, 1, 2, 3)])
    me.uv_layers.new(name="uv").data.foreach_set("uv", [0, 0, 1, 0, 1, 1, 0, 1]); me.materials.append(mat)
    cam = bpy.data.cameras.new("flat"); cam.type = "ORTHO"; cam.ortho_scale = 1; s.camera = bpy.data.objects.new("flat", cam); s.camera.location = (0, 0, 1)
    s.collection.objects.link(s.camera); s.collection.objects.link(bpy.data.objects.new("noisy", me))
    path = Path(tempfile.mkdtemp()) / "clean.exr"; s.render.filepath = str(path)
    bpy.ops.render.render(write_still=True, scene=s.name)
    back = bpy.data.images.load(str(path)); back.colorspace_settings.name = "Non-Color"
    out = np.empty(w * h * 4, "f"); back.pixels.foreach_get(out)
    for i in (img, back): bpy.data.images.remove(i)
    bpy.data.scenes.remove(s)
    out = np.maximum(out.reshape(h, w, 4)[..., :3], 0)
    if abs(out.mean() / m.mean() - 1) > 0.1: raise RuntimeError(f"the denoiser changed the light: {m.mean()} became {out.mean()}")
    return at_home(out, raw, islands)


def at_home(clean, raw, islands, pad=2):
    """The denoiser knows no borders: a dark wall outside got the glow of whatever lay beside it in the map. No texel keeps more than twice
    what the bake found round it on its own island, and the gap round an island takes its edge."""
    out = clean.copy()
    for x, y, w, h, _ in islands:
        r = np.pad(raw[y : y + h, x : x + w], ((3, 2), (3, 2), (0, 0)), "edge").cumsum(0).cumsum(1)
        near = (r[5:, 5:] - r[:-5, 5:] - r[5:, :-5] + r[:-5, :-5]) / 25
        c = np.minimum(clean[y : y + h, x : x + w], near * 2 + 1e-4)
        out[y - pad : y + h + pad, x - pad : x + w + pad] = np.pad(c, ((pad, pad), (pad, pad), (0, 0)), "edge")
    return out


def receivers(p, n):
    """A tiny white square at each point, that nothing else sees. One texel for each."""
    count = len(p)
    w = 1024
    h = -(-count // w)
    a = np.where(np.abs(n[:, 1:2]) < 0.9, np.array([[0, 1.0, 0]]), np.array([[1.0, 0, 0]]))
    s = np.cross(n, a); s /= np.linalg.norm(s, axis=1, keepdims=True)
    t = np.cross(n, s)
    r = 0.0015
    q = np.stack([p + r * (i * s + j * t) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1)
    me = bpy.data.meshes.new("receivers")
    me.vertices.add(count * 4); me.vertices.foreach_set("co", B(q).astype("f").ravel())
    me.loops.add(count * 4); me.loops.foreach_set("vertex_index", np.arange(count * 4, dtype="i"))
    me.polygons.add(count); me.polygons.foreach_set("loop_start", np.arange(0, count * 4, 4, dtype="i"))
    x, y = np.arange(count) % w, np.arange(count) // w
    uv = np.stack([np.stack([(x + i) / w, (y + j) / h], -1) for i, j in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
    me.uv_layers.new(name="light").data.foreach_set("uv", uv.astype("f").ravel())
    mat = bpy.data.materials.new("white"); mat.use_nodes = True
    me.materials.append(mat); me.update()
    ob = bpy.data.objects.new("receivers", me); bpy.context.scene.collection.objects.link(ob)
    for k in ("diffuse", "glossy", "transmission", "shadow", "volume_scatter"): setattr(ob, "visible_" + k, False)
    return ob, w, h


# ---------------------------------------------------------------- files
def grids(L):
    """One box of probes for each zone, so that no light goes through a wall between two."""
    out = []
    for z in L["ZONES"]:
        r = np.array(z["rects"])
        lo = [r[:, 0].min() + 0.2, 0.0, r[:, 2].min() + 0.2]; hi = [r[:, 1].max() - 0.2, z["ceiling"], r[:, 3].max() - 0.2]
        if z["id"] == "slipway": lo[1] = -2.0
        size = np.array(hi) - lo
        n = np.maximum(2, np.ceil(size / np.array([0.85, 0.8, 0.85])).astype(int))
        step = size / n
        out.append(dict(zone=z["id"], low=[round(float(v), 3) for v in lo], step=[round(float(v), 5) for v in step], count=[int(v) for v in n]))
    return out


def pack_probes(gs, light):
    """light: {set: (points, 6, 3)}. A texture of the widest box by the deepest, boxes above one another; a second half holds y and z of the slope."""
    w, d = max(g["count"][0] for g in gs), max(g["count"][2] for g in gs)
    h = sum(g["count"][1] for g in gs)
    out, at, y = {k: np.zeros((h * 2, d, w, 4), np.float32) for k in light}, 0, 0
    for g in gs:
        nx, ny, nz = g["count"]
        k = nx * ny * nz
        g["first"] = y
        for name, e in light.items():
            e6 = e[at : at + k]
            lum = e6 @ np.array([0.2126, 0.7152, 0.0722])
            avg = e6.mean(1)
            al = np.maximum(avg @ np.array([0.2126, 0.7152, 0.0722]), 1e-6)
            slope = np.stack([(lum[:, 0] - lum[:, 1]) / 2, (lum[:, 2] - lum[:, 3]) / 2, (lum[:, 4] - lum[:, 5]) / 2], -1) / al[:, None]
            v = np.concatenate([avg, np.clip(slope, -3, 3)], -1).reshape(ny, nz, nx, 6)
            # A probe inside a wall or a boiler sees nothing: it takes what its neighbours see.
            good = v[..., :3].sum(-1) > 1e-5
            for _ in range(6):
                if good.all(): break
                total, n = np.zeros_like(v), np.zeros(v.shape[:3])
                for ax in range(3):
                    for s in (1, -1):
                        g_ = np.roll(good, s, ax); v_ = np.roll(v, s, ax)
                        edge = [slice(None)] * 3; edge[ax] = 0 if s > 0 else -1
                        g_[tuple(edge)] = False
                        total += v_ * g_[..., None]; n += g_
                fill = ~good & (n > 0)
                v[fill] = total[fill] / n[fill][:, None]
                good |= fill
            # Out to the edges of the texture, so that filtering never reads past the box.
            v = np.pad(v, ((0, 0), (0, d - nz), (0, w - nx), (0, 0)), "edge")
            out[name][y : y + ny] = v[..., :4]; out[name][h + y : h + y + ny, ..., :2] = v[..., 4:]
        at += k; y += ny
    return out, (w, d, h * 2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("layout"); ap.add_argument("scans"); ap.add_argument("out")
    ap.add_argument("--size", type=int, default=2048); ap.add_argument("--samples", type=int, default=256)
    ap.add_argument("--view", action="append", default=[], metavar="PNG@POSE"); ap.add_argument("--light", default="both")
    ap.add_argument("--keep", help="folder for the raw light, so that encoding can be tried again"); ap.add_argument("--reuse", action="store_true")
    a = ap.parse_args()
    L = json.loads(Path(a.layout).read_text())
    scans, out = Path(a.scans), Path(a.out)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    props = {s["id"]: load_prop(s, scans) for s in SET["props"]}
    b = build(L); shift(b, L, MEANS["surfaces"])
    scale = a.size / 2048
    for q in b.patches:
        if q.lit == "map": q.density *= scale
    pack(b.patches, a.size)
    parts = gather(b, props)
    baked = [q for q in parts if q["zone"] != "glass"]
    flat, points = [q for q in baked if q["lm"]], [q for q in baked if not q["lm"]]
    say(f"{sum(len(q['t']) for q in parts)} triangles, {sum(q['k'] for q in parts)} vertices, {len(flat)} islands, {sum(q['k'] for q in points)} vertices lit one by one")
    from PIL import Image
    sky = Image.open(out / "sky.jpg")
    settings(a.samples)
    mat = material()
    big, small = to_object("flat", flat, mat, a.size), to_object("points", points, mat)
    sets, bg = lights(L, sky); there = guests(L)
    if a.view:
        return views(a, L, sets, bg)

    keep = Path(a.keep or out); keep.mkdir(parents=True, exist_ok=True)  # now, not after a quarter of an hour of baking
    gs = grids(L)
    centres = np.concatenate([np.stack(np.meshgrid(*[g["low"][i] + (np.arange(g["count"][i]) + 0.5) * g["step"][i] for i in range(3)], indexing="ij"), -1).transpose(1, 2, 0, 3).reshape(-1, 3) for g in gs])  # y, z, x
    axes = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float)
    p = np.concatenate([q["p"] + q["n"] * 0.004 for q in points] + [(centres[:, None] + axes[None] * 0.004).reshape(-1, 3)])
    n = np.concatenate([q["n"] for q in points] + [np.tile(axes, (len(centres), 1))])
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    n[np.linalg.norm(n, axis=1) < 0.5] = (0, 1, 0)
    light = {}
    if a.reuse:
        if not (keep / "light.npz").exists(): sys.exit(f"--reuse: no light.npz in {keep}. Bake once with --keep FOLDER, then run --keep FOLDER --reuse.")
        z = np.load(keep / "light.npz"); light = {k: (z[k + "_map"], z[k + "_points"]) for k in KINDS}
    else:
        ob, w, h = receivers(p, n)
        for which in KINDS:
            only(sets, bg, which, L)
            ob.hide_render, there.hide_render = True, False
            settings(a.samples)
            m = denoise(bake(big, a.size, a.size), [q["lm"].lm for q in flat]); say(which, "map, mean", m.mean(), "highest", m.max())
            ob.hide_render, there.hide_render = False, True
            settings(a.samples * 4)
            v = bake(ob, w, h, 0).reshape(-1, 3)[: len(p)]; say(which, len(p), "points, mean", v.mean())
            light[which] = (m, v)
        if a.keep: np.savez(keep / "light.npz", **{f"{k}_{s}": v for k, (m, q) in light.items() for s, v in (("map", m), ("points", q))})
    write(out, a, parts, points, light, gs, sum(q["k"] for q in points))
    (HERE / "things.json").write_text("[\n" + ",\n".join(json.dumps(t) for t in b.things) + "\n]\n") # what lies about, for the test


def within(e):
    """0..1. What is too bright keeps its colour."""
    return np.maximum(e, 0) / np.maximum(e.max(-1, keepdims=True), 1)


def write(out, a, parts, points, light, gs, npoints):
    from PIL import Image
    reach = {}
    info = dict(size=a.size, meshes=[], zones=[])
    for k, (m, v) in light.items():
        reach[k] = float(max(0.05, np.percentile(m[m.sum(-1) > 0].max(-1), 99.9)))
        # Without loss: WebP with loss keeps colour at half the size, and on dark walls that shows as red and green patches. The cube root spends the steps on the dark.
        pixels = np.rint(np.cbrt(within(m / reach[k]))[::-1] * 255).astype("uint8")
        if k == "live": pixels[pixels < 8] = 0  # a ten thousandth: nobody sees it, and it was a sixth of the file
        Image.fromarray(pixels).save(out / f"light-{k}.webp", lossless=True, quality=80, method=5)
        say(f"light-{k}.webp", round((out / f"light-{k}.webp").stat().st_size / 1e6, 2), "MB, range", round(reach[k], 3))
    info["reach"] = reach
    at = 0
    for q in points:
        q["light"] = [np.cbrt(within(light[k][1][at : at + q["k"]] / reach[k])) for k in KINDS]
        at += q["k"]
    tex, dims = pack_probes(gs, {k: light[k][1][npoints:].reshape(-1, 6, 3) for k in light})
    # Of the lamps that move only the mean is needed, for where they are is known. It fits into what the second halves of the two others leave free.
    live, half = tex.pop("live"), dims[2] // 2
    tex["moon"][half:, ..., 2:] = live[:half, ..., :2]; tex["lamps"][half:, ..., 2] = live[:half, ..., 2]
    body, offset = [], 0
    def add(arr):
        nonlocal offset
        raw = np.ascontiguousarray(arr).tobytes(); raw += b"\0" * (-len(raw) % 4)
        body.append(raw); offset += len(raw)
        return offset - len(raw)
    names = sorted({(q["zone"], q["props"]) for q in parts})
    dt = np.dtype([("p", "<f4", 3), ("n", "i1", 4), ("uv", "<u2", 2), ("lm", "<u2", 2), ("a", "u1", 4), ("b", "u1", 4), ("c", "u1", 4), ("d", "u1", 4), ("t", "u1", 4)])
    u8 = lambda v: np.rint(np.clip(v, 0, 1) * 255).astype("u1")
    for zone, isprop in names:
        mine = [q for q in parts if (q["zone"], q["props"]) == (zone, isprop)]
        k = sum(q["k"] for q in mine)
        v, tri, at, uv = np.zeros(k, dt), [], 0, np.zeros((k, 2))
        for q in mine:
            s = slice(at, at + q["k"])
            v["p"][s] = q["p"]
            nn = q["n"] / np.maximum(np.linalg.norm(q["n"], axis=1, keepdims=True), 1e-9)
            v["n"][s] = np.rint(np.c_[nn, np.clip(q["sway"], 0, 1)] * 127).astype("i1")
            shift = np.floor(q["uv"].min(0)) if not isprop else 0
            uv[s] = q["uv"] - shift
            if q["lm"] is not None:
                v["lm"][s] = np.rint(light_uv(q["lm"], a.size).reshape(-1, 2) * 65535)
            elif "light" in q:
                v["a"][s] = np.c_[u8(q["light"][0]), np.full(q["k"], 255)]; v["b"][s] = np.c_[u8(q["light"][1]), np.full(q["k"], 255)]; v["c"][s, :3] = u8(q["light"][2])
            else:
                v["a"][s] = 255
            m = q["mat"]
            v["d"][s] = (q["layer"], *(int(round(255 * x)) for x in (m.wet, m.frost, m.glow))) if m else (q["layer"], 0, 0, 0)
            v["t"][s] = np.c_[u8(q["tint"] / 2), np.full(q["k"], int(round(np.clip((m.rough if m else 1) / 2, 0, 1) * 255)))]
            tri.append(q["t"] + at); at += q["k"]
        low, wide = uv.min(0), np.maximum(np.ptp(uv, 0), 1e-6); v["uv"] = np.rint((uv - low) / wide * 65535)  # in 65,535 steps from the first to the last: less than a texel each
        short = k < 65536; tri = np.concatenate(tri).astype("<u2" if short else "<u4")  # most rooms need no more, and it saves a megabyte
        info["meshes"].append(dict(name=zone, props=isprop, vertices=k, triangles=len(tri), short=short, low=[round(float(x), 6) for x in low], wide=[round(float(x), 6) for x in wide], index=add(tri), **{f: add(v[f]) for f in dt.names}))
    info["probes"] = dict(width=dims[0], height=dims[1], depth=dims[2], boxes=gs, **{k: add(tex[k].astype("<f2")) for k in tex})
    head = json.dumps(info, separators=(",", ":")).encode(); head += b" " * (-len(head) % 4)
    (out / "cannery.bin").write_bytes(np.array([len(head)], "<u4").tobytes() + head + b"".join(body))
    say("cannery.bin", round((out / "cannery.bin").stat().st_size / 1e6, 2), "MB", {(m["name"], m["props"]): m["triangles"] for m in info["meshes"]})


def views(a, L, sets, bg):
    s = bpy.context.scene
    for k, obs in sets.items():
        for o in obs: o.hide_render = a.light not in ("both", k)
    for o, l in zip(sets["live"], L["SIGNALS"].values()): o.data.color = l["color"]
    if a.light == "lamps": bg.inputs["Strength"].default_value = 0
    s.cycles.samples = min(a.samples, 20); s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = 800, 500
    s.view_settings.view_transform = "AgX"; s.view_settings.exposure = L.get("EXPOSURE", 0)
    cam = bpy.data.cameras.new("eye"); cam.sensor_fit = "VERTICAL"; cam.angle = np.radians(72); cam.clip_start = 0.03
    ob = bpy.data.objects.new("eye", cam); s.collection.objects.link(ob); s.camera = ob
    for png, pose in (v.split("@") for v in a.view):
        x, y, z, yaw, pitch = map(float, pose.split(","))
        ob.location = (x, -z, y)
        ob.rotation_euler = (np.pi / 2 + pitch, 0, yaw)
        s.render.filepath = str(Path(png).resolve()); bpy.ops.render.render(write_still=True); say(png)


if __name__ == "__main__":
    main()
