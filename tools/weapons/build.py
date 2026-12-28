"""Builds the knife for public/weapons/ and the hands for tools/weapons/hands.glb: shapes, unwrapping, baking, export. Nothing else is needed than Blender as a Python module:

    python -m venv .venv && .venv/bin/pip install bpy
    .venv/bin/python tools/weapons/build.py                  every gun, the knife and the hands
    .venv/bin/python tools/weapons/build.py pump hands       only these
    .venv/bin/python tools/weapons/build.py joints           only where the fingers of the hands bend, without a new bake
    node tools/weapons/knife-hand.mjs                        after the hands or their joints: the one hand that is shipped

Set THREADS=1 to run several at once. The result is the same for the same version of Blender.
"""
import json
import math
import os
import random
import struct
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
import guns
import kit
from guns import GUNS
from kit import v

OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/weapons'))
HANDS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hands.glb')
SIZE = 1024
# One tile of the glove and of the sleeve is this wide, in metres.
TILE = 0.12


def meshes():
    return [o for o in bpy.data.objects if o.type == 'MESH']


def select(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def cycles(samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.seed = 'CPU', samples, False, 1
    sc.render.threads_mode, sc.render.threads = ('FIXED', int(os.environ['THREADS'])) if 'THREADS' in os.environ else ('AUTO', 0)


# ---------------------------------------------------------------- one texture sheet for a whole gun
def unwrap(obs):
    select(obs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in obs:
        me = o.data
        share = np.ones(len(me.polygons), np.float32)
        me.attributes['detail'].data.foreach_get('value', share)
        if kit.STORY:
            # Whoever holds the gun hardly ever sees what looks forward or down.
            way = np.empty(len(me.polygons) * 3, np.float32)
            me.polygons.foreach_get('normal', way)
            way = way.reshape(-1, 3)
            share = share * np.where(way[:, 1] > 0.85, 0.55, np.where(way[:, 2] < -0.85, 0.7, 1))
        corner = np.repeat(np.where(share <= 0, 1, share), [len(p.vertices) for p in me.polygons])
        uv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers.active.data.foreach_get('uv', uv)
        me.uv_layers.active.data.foreach_set('uv', (uv.reshape(-1, 2) * corner[:, None]).ravel())
    select(obs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in obs:
        for p, again in zip(o.data.polygons, copies(o)):
            p.select = not again
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    # The tighter one leaves three dots between two pieces and a fifth more for each. The guns without a story keep the sheet they have.
    how = dict(margin_method='ADD', margin=0.0016) if kit.STORY else dict(margin_method='FRACTION', margin=0.0035)
    bpy.ops.uv.pack_islands(rotate=True, scale=True, shape_method='CONCAVE', **how)
    bpy.ops.object.mode_set(mode='OBJECT')


def copies(ob):
    a = ob.data.attributes.get('copy')
    return [x.value for x in a.data] if a else [0] * len(ob.data.polygons)


def share_place(obs, away=False):
    """What looks the same takes the place of the first of its kind on the sheet. `away`: off the sheet, so that only the first is baked."""
    first = {}
    for o in obs:
        if 'twin' not in o.data.attributes:
            continue
        uv, twin = o.data.uv_layers.active.data, o.data.attributes['twin'].data
        faces = list(zip(o.data.polygons, copies(o)))
        for p, again in faces:
            if twin[p.index].value and not again:
                first[twin[p.index].value] = [uv[i].uv.copy() for i in p.loop_indices]
        for p, again in faces:
            if again:
                for i, at in zip(p.loop_indices, first[twin[p.index].value]):
                    uv[i].uv = (at.x + 2 * away, at.y)


def bake(obs, name):
    """Colour, normal, and occlusion with roughness and metalness."""
    mats = {s.material for o in obs for s in o.material_slots}
    out = {}
    for what, kind, samples in (('color', 'EMIT', 12), ('pack', 'EMIT', 12), ('all', 'NORMAL', 8)):
        cycles(samples)
        img = bpy.data.images.new(f'{name} {what}', SIZE, SIZE, alpha=False, float_buffer=False)
        img.colorspace_settings.name = 'sRGB' if what == 'color' else 'Non-Color'
        for m in mats:
            t = m.node_tree
            t.links.new(t.nodes[what].outputs[0], t.nodes['out'].inputs[0])
            t.nodes['target'].image = img
            t.nodes.active = t.nodes['target']
        select(obs)
        bpy.ops.object.bake(type=kind, margin=5, margin_type='EXTEND', use_clear=True)
        out[what] = img
    return out


def painted(name, color, pack, normal, scale=1.0, tint=False):
    """What goes into the file: a plain material with three pictures."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    b, o = t.nodes.new('ShaderNodeBsdfPrincipled'), t.nodes.new('ShaderNodeOutputMaterial')
    t.links.new(b.outputs[0], o.inputs[0])

    def picture(img):
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = img
        return n.outputs[0]
    base = picture(color)
    if tint:
        mix, c = t.nodes.new('ShaderNodeMix'), t.nodes.new('ShaderNodeVertexColor')
        mix.data_type, mix.blend_type, mix.inputs[0].default_value, c.layer_name = 'RGBA', 'MULTIPLY', 1.0, 'tint'
        t.links.new(base, mix.inputs[6])
        t.links.new(c.outputs[0], mix.inputs[7])
        base = mix.outputs[2]
    t.links.new(base, b.inputs['Base Color'])
    split = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(picture(pack), split.inputs[0])
    t.links.new(split.outputs[1], b.inputs['Roughness'])
    t.links.new(split.outputs[2], b.inputs['Metallic'])
    group = bpy.data.node_groups.get('glTF Material Output')
    if not group:
        group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        group.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    g = t.nodes.new('ShaderNodeGroup')
    g.node_tree = group
    t.links.new(split.outputs[0], g.inputs[0])
    n = t.nodes.new('ShaderNodeNormalMap')
    n.inputs[0].default_value = scale
    t.links.new(picture(normal), n.inputs[1])
    t.links.new(n.outputs[0], b.inputs['Normal'])
    return m


def wear_one(ob, mat):
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    ob.data.polygons.foreach_set('material_index', [0] * len(ob.data.polygons))
    for a in ('detail', 'twin', 'copy'):
        if a in ob.data.attributes:
            ob.data.attributes.remove(ob.data.attributes[a])


def export(name, obs, tint=False):
    os.makedirs(OUT, exist_ok=True)
    select(obs)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_skins=False, export_morph=False, export_extras=False,
                              export_image_format='WEBP', export_image_quality=88, export_vertex_color='ACTIVE' if tint else 'NONE', export_all_vertex_colors=False, export_tangents=False)
    return os.path.getsize(path)


def opened(path):
    """The words and the numbers of a file."""
    data = open(path, 'rb').read()
    n = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + n]), data[28 + n:]


def closed(path, j, numbers):
    text = json.dumps(j, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(numbers)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(numbers), b'BIN\0') + numbers)
    return os.path.getsize(path)


def slim(path):
    """A direction needs three bytes and not twelve: a sixth of the file (KHR_mesh_quantization, which three.js reads)."""
    j, old = opened(path)
    turned = {j['accessors'][p['attributes']['NORMAL']]['bufferView'] for m in j['meshes'] for p in m['primitives']}
    new = bytearray()
    for i, view in enumerate(j['bufferViews']):
        a = view.get('byteOffset', 0)
        part = old[a:a + view['byteLength']]
        if i in turned:
            x = np.frombuffer(part, '<f4').reshape(-1, 3)
            part = np.pad(np.round(np.clip(x, -1, 1) * 127).astype(np.int8), ((0, 0), (0, 1))).tobytes()
            view['byteStride'] = 4
        new += bytes(-len(new) % 4)
        view['byteOffset'], view['byteLength'] = len(new), len(part)
        new += part
    new += bytes(-len(new) % 4)
    for a in j['accessors']:
        if a.get('bufferView') in turned:
            a['componentType'], a['normalized'] = 5120, True
    j['buffers'][0]['byteLength'] = len(new)
    for k in ('extensionsUsed', 'extensionsRequired'):
        j[k] = [*j.get(k, []), 'KHR_mesh_quantization']
    return closed(path, j, new)


def joints(path):
    """Writes to each hand where it bends, for src/weapons/fingers.ts: the points that it was built from, in the space of its gun."""
    short = lambda p: [round(float(x), 5) for x in p]
    real, found = (guns.glove, guns.pivot), {}
    for name in GUNS:
        kit.clean()
        kit.MATS.clear()
        holds = GUNS[name]()[2]
        guns.glove = lambda _, wrist, fingers, thumb, way: dict(at=[0, 0, 0], wrist=short(wrist), way=short(way), chains=[[short(p) for p in f] for f in [*fingers, thumb]])
        guns.pivot = lambda hand, *at: {**hand, 'at': short(at)}
        for k, make in holds.items():
            found[f'{name}_{k}'] = make()
        guns.glove, guns.pivot = real
    j, numbers = opened(path)
    for n in j['nodes']:
        if n.get('name') in found:
            n['extras'] = dict(joints=found.pop(n['name']))
    assert not found, f'no such hands: {[*found]}'
    return closed(path, j, numbers)


def gun(name):
    kit.clean()
    kit.MATS.clear()
    random.seed(name)
    parts, marks, _ = GUNS[name]()
    obs = list(parts.values())
    unwrap(obs)
    share_place(obs, True)
    maps = bake(obs, name)
    share_place(obs)
    mat = painted(name, maps['color'], maps['pack'], maps['all'])
    for o in obs:
        wear_one(o, mat)
    # Not by the name of the gun: the pump and the lever are parts as well.
    root = bpy.data.objects.new('gun', None)
    bpy.context.collection.objects.link(root)
    ends = [kit.empty(k, *p) for k, p in marks.items()]
    for o in obs + ends:
        o.parent = root
    # A flare lies in the barrel and swings down with it.
    if 'barrel' in parts and 'shell' in parts:
        parts['shell'].location = parts['shell'].location - parts['barrel'].location
        parts['shell'].parent = parts['barrel']
    size = export(name, [root, *obs, *ends])
    return size, sum(len(p.vertices) - 2 for o in obs for p in o.data.polygons)


# ---------------------------------------------------------------- hands: a colour per corner, and two small tiles that they all share
def noise(low, high, seed, stretch=(1, 1)):
    """Noise without a seam: random waves of `low` to `high` periods across the tile. Mean 0, spread 1."""
    f = np.fft.fft2(np.random.default_rng(seed).standard_normal((SIZE, SIZE)))
    a = np.fft.fftfreq(SIZE) * SIZE
    r = np.hypot(a[None, :] * stretch[0], a[:, None] * stretch[1])
    f *= np.exp(-np.maximum(0, np.log(np.maximum(r, 1e-6) / high)) ** 2 * 4) * np.exp(-np.maximum(0, np.log(low / np.maximum(r, 1e-6))) ** 2 * 4) / np.maximum(r, 1) ** 0.6
    n = np.fft.ifft2(f).real
    return (n - n.mean()) / n.std()


def soft(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def picture(name, rgb, srgb=False):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    px = np.ones((SIZE, SIZE, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px.ravel())
    img.update()
    img.pack()
    return img


def tile(name, height, shade, rough):
    """height in metres."""
    step = TILE / SIZE
    dx, dy = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * step), (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * step)
    n = np.dstack([-dx, -dy, np.ones_like(dx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    pack = np.dstack([np.ones_like(rough), rough, np.zeros_like(rough)])
    return picture(name + ' color', np.dstack([shade] * 3), True), picture(name + ' pack', pack), picture(name + ' normal', n * 0.5 + 0.5)


def glove_tile():
    # The shape has the large folds. Here are the shallow ones between them, a fine pebbled grip, a thin film of water in patches. No thin lines: they read as worms up close.
    folds = 1 - soft(np.abs(noise(8, 24, 1, (1, 0.6))), 0.0, 1.1)
    small = 1 - soft(np.abs(noise(30, 70, 7)), 0.0, 1.0)
    pebble, wide_, wet = noise(120, 260, 2), noise(3, 10, 3), soft(noise(3, 11, 4), -0.4, 1.4)
    folds *= soft(wide_, -1.0, 1.0)
    dirt = soft(noise(8, 90, 5), 0.9, 2.6)
    height = -folds * 0.00007 - small * 0.000026 + pebble * 0.000015 * (1 - wet * 0.6) + wide_ * 0.00006
    shade = 0.93 - folds * 0.10 - small * 0.03 - soft(noise(10, 40, 6), 0.6, 2.2) * 0.12 - dirt * 0.16 + pebble * 0.012
    return tile('glove', height, shade, 0.42 - wet * 0.20 + folds * 0.06 + dirt * 0.18 + pebble * 0.02)


def oilskin_tile():
    y, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE * math.tau
    weave = np.sin(x * 105) * np.sin(y * 105)
    cracks = 1 - soft(np.abs(noise(9, 44, 11)), 0.0, 0.07)
    cracks *= soft(noise(3, 8, 12), -0.3, 0.8)
    wet, wide_ = soft(noise(2, 7, 13), -0.6, 1.6), noise(3, 14, 14)
    height = weave * 0.000014 * (1 - wet * 0.6) - cracks * 0.00004 + wide_ * 0.00010
    shade = 0.82 + cracks * 0.09 + weave * 0.03 - soft(noise(6, 30, 15), 0.2, 2.2) * 0.16
    return tile('oilskin', height, shade, 0.70 - wet * 0.24 + cracks * 0.05)


def wrap(ob):
    """Each face takes the tile from the side it looks to."""
    me = ob.data
    uv = me.uv_layers.new(name='UVMap').data if not me.uv_layers else me.uv_layers.active.data
    for p in me.polygons:
        n = p.normal
        a = max(range(3), key=lambda i: abs(n[i]))
        i, j = ((1, 2), (0, 2), (0, 1))[a]
        for k in p.loop_indices:
            c = me.vertices[me.loops[k].vertex_index].co
            uv[k].uv = (c[i] / TILE, c[j] / TILE)


def tinted(ob):
    c = ob.data.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
    ob.data.color_attributes.active_color = c
    ob.data.color_attributes.render_color_index = 0


def hands():
    kit.clean()
    kit.MATS.clear()
    done = []
    for name in GUNS:
        # The gun is there while the shade in the hands is worked out, then it goes.
        random.seed(name)
        parts, _, holds = GUNS[name]()
        loose = [o for k, o in parts.items() if k == 'shell' and name in ('pump', 'lever')]
        for o in loose:
            bpy.data.objects.remove(o, do_unlink=True)
        mine = []
        for k, make in holds.items():
            o = make()
            o.name = o.data.name = f'{name}_{k}'
            wrap(o)
            tinted(o)
            mine.append(o)
        cycles(48)
        for m in bpy.data.materials:
            m.node_tree.links.new(m.node_tree.nodes['color'].outputs[0], m.node_tree.nodes['out'].inputs[0])
        # The hand that brings a round is never there together with the one it stands in for: neither throws shade on the other.
        for some in ([o for o in mine if 'pinch' not in o.name], [o for o in mine if 'pinch' in o.name]):
            for o in mine:
                o.hide_render = o not in some
            if some:
                select(some)
                bpy.ops.object.bake(type='EMIT', target='VERTEX_COLORS')
        for o in [o for o in meshes() if o not in mine and o not in done]:
            bpy.data.objects.remove(o, do_unlink=True)
        for o in mine:
            o.hide_render = True
        done += mine
    looks = [painted('glove', *glove_tile(), tint=True), painted('oilskin', *oilskin_tile(), tint=True)]
    for o in done:
        o.hide_render = False
        for s in o.material_slots:
            s.material = looks[0 if s.material.name == 'rubber' else 1]
        o.data.attributes.remove(o.data.attributes['detail'])
        kit.looking(o)
    export('hands', done, tint=True)
    path = os.path.join(OUT, 'hands.glb')
    slim(path)
    # All of them stay here: the arms of arms.glb hold the guns. knife-hand.mjs takes out the one that is shipped.
    os.replace(path, HANDS)
    return joints(HANDS), sum(len(p.vertices) - 2 for o in done for p in o.data.polygons)


if __name__ == '__main__':
    # These come from tools/weapons/models/ now. Their shapes stay in guns.py: the hands are baked around them.
    made = ('lmg', 'carbine', 'pump', 'flare', 'harpoon', 'lever', 'smg', 'sidearm')
    if old := [name for name in sys.argv[1:] if name in made]:
        sys.exit(f"{', '.join(old)}: made by a recipe in tools/weapons/models/ now, and this would write the old gun over it")
    for name in sys.argv[1:] or [*(g for g in GUNS if g not in made), 'hands']:
        t = time.time()
        if name == 'joints':
            print(f"JOINTS: {joints(HANDS) / 1e6:.2f} MB")
            continue
        size, faces = hands() if name == 'hands' else gun(name)
        print(f'BUILT {name}: {faces} triangles, {size / 1e6:.2f} MB, {time.time() - t:.0f} s', flush=True)
