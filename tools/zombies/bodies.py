# Builds the bodies of the drowned: public/zombies/bodies.glb and rig.json.
#
#   pip install bpy==5.3.1 numpy pillow
#   python3 tools/zombies/bodies.py --packs <folder with MakeHuman data> [--only 0,2] [--size 1024] [--preview out.png]
#
# Needs the add-on MPFB 2.0.18 (extensions.blender.org) and the CC0 asset packs listed in ASSETS.md, unpacked into the
# user data folder of MPFB. Every body comes from MakeHuman's base mesh, wears CC0 clothes, is aged, soaked and torn by
# the shaders in bodies_look.py, and is baked to one atlas. Coats, aprons, hats, hair, weed and barnacles are made in
# bodies_extra.py from the shape of the body itself. The result has no Blender skeleton: only joint positions in rig.json and
# joint numbers with weights on the vertices, because the game poses them itself.
#   python3 tools/zombies/bodies.py --sizes   writes only girth and hem from bodies_list.py into rig.json, without a bake
import bpy, os, sys, json, math, struct, io, gzip, argparse
import numpy as np
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument('--only', default=''); ap.add_argument('--size', type=int, default=1024); ap.add_argument('--samples', type=int, default=8)
ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '../../public/zombies')); ap.add_argument('--work', default='/tmp/drowned-bodies')
ap.add_argument('--preview', default='', help='only draw the body into this file, without baking'); ap.add_argument('--assemble', action='store_true', help='only join what is in --work into bodies.glb')
ap.add_argument('--sizes', action='store_true', help='only write girth and hem from bodies_list.py into rig.json, without baking')
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
os.makedirs(args.work, exist_ok=True)
sys.path.insert(0, os.path.dirname(__file__))
from bodies_list import BODIES, BONES, FACE, PARENT, MERGE
from bodies_look import dress
from bodies_parts import parts

LODS = [10000, 3600, 1100]

def log(*a): print('[bodies]', *a, flush=True)

def clear():
    bpy.ops.wm.read_userpref()
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.images):
        for x in list(c): c.remove(x)

def make(i):
    clear()
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    from bl_ext.user_default.mpfb.services.locationservice import LocationService
    data = LocationService.get_user_data(); own = LocationService.get_mpfb_data('')
    def find(kind, name, ext):
        d = os.path.join(data, kind, name)
        return next(os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith(ext))
    spec = BODIES[i]
    macro = TargetService.get_default_macro_info_dict()
    macro.update({k: v for k, v in spec['shape'].items()}); macro['race'].update(spec.get('race', {'african': 0, 'asian': 0, 'caucasian': 1}))
    human = HumanService.create_human(macro_detail_dict=macro, scale=0.1)
    for t, w in {**FACE, **spec.get('face', {})}.items():
        if w: TargetService.load_target(human, os.path.join(own, 'targets', t + '.target.gz'), weight=w)
    rig = HumanService.add_builtin_rig(human, 'game_engine')
    parts = [(human, 'skin')]
    for kind, name, look in spec['wear']:
        o = HumanService.add_mhclo_asset(find(kind, name, '.mhclo'), human, asset_type=kind.capitalize(), subdiv_levels=0)
        parts.append((o, look))
    HumanService.set_character_skin(find('skins', spec['skin'], '.mhmat'), human, skin_type='MAKESKIN')
    # The jaw comes from the weights of another rig of the same mesh, so that a mouth can open.
    with open(os.path.join(own, 'rigs/standard/weights.default.json')) as f: jaw = json.load(f)['weights'].get('jaw', [])
    vg = human.vertex_groups.new(name='jaw')
    for v, w in jaw: vg.add([v], w, 'REPLACE')
    joints = {b.name: b.head_local.copy() for b in rig.data.bones}; tails = {b.name: b.tail_local.copy() for b in rig.data.bones}
    joints['jaw'] = joints['head'] + Vector((0, -0.012, 0.052)) * (joints['head'].z / 1.7)
    joints['top'] = tails['head']; joints['toe_l'] = tails['ball_l']; joints['toe_r'] = tails['ball_r']
    # Shape keys and masks into the mesh.
    dg = bpy.context.evaluated_depsgraph_get()
    for o, _ in parts:
        for m in list(o.modifiers):
            if m.type == 'ARMATURE': o.modifiers.remove(m)
    dg.update()
    for o, _ in parts:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        o.modifiers.clear()
        if o.data.shape_keys: o.shape_key_clear()
        o.data = me; o.parent = None; o.matrix_world.identity()
    bpy.data.objects.remove(rig)
    spec = dict(spec, index=i, joints=joints)
    parts = dress(parts, spec)
    return parts, joints, spec

def join(parts):
    bpy.ops.object.select_all(action='DESELECT')
    for o, _ in parts:
        o.select_set(True)
        uv = o.data.uv_layers.active or o.data.uv_layers.new(name='UVMap'); uv.name = 'src'
        for extra in [u.name for u in o.data.uv_layers if u.name != 'src']: o.data.uv_layers.remove(o.data.uv_layers[extra])
    body = parts[0][0]; bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    return body

# Strands and shells all use one piece of the atlas, this large in metres.
SHARED = dict(hair=.16, weed=.22, barnacle=.09, rope=.12)

def atlas(o, spec):
    me = o.data
    new = me.uv_layers.new(name='atlas'); src = me.uv_layers['src']
    buf = np.empty(len(me.loops) * 2, np.float32); src.data.foreach_get('uv', buf)
    # Texel density by what the player sees close up: the face and hands get more, boots and hair less.
    uv = buf.reshape(-1, 2); dens = np.ones(len(me.loops), np.float32)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    hz = spec['joints']['neck_01'].z
    for p in me.polygons:
        name = me.materials[p.material_index].name if me.materials else ''
        ids = list(p.loop_indices); vs = [me.loops[l].vertex_index for l in ids]
        a3 = p.area; q = uv[ids]; x, y = q[:, 0], q[:, 1]
        a2 = abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2
        dens[ids] = math.sqrt(max(a3, 1e-9) / max(a2, 1e-9))
    # One factor per island keeps the islands whole: take the middle value inside each connected UV island.
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); L = bm.loops.layers.uv['src']; bm.faces.ensure_lookup_table()
    seen = np.zeros(len(bm.faces), bool); out = uv.copy(); n = 0
    for f in bm.faces:
        if seen[f.index]: continue
        stack = [f]; seen[f.index] = True; faces = []
        while stack:
            g = stack.pop(); faces.append(g)
            for l in g.loops:
                for r in l.edge.link_loops:
                    h = r.face
                    if seen[h.index]: continue
                    a, b = l[L].uv, l.link_loop_next[L].uv
                    if r.vert == l.vert: c, d = r[L].uv, r.link_loop_next[L].uv
                    else: d, c = r[L].uv, r.link_loop_next[L].uv
                    if (a - c).length < 1e-5 and (b - d).length < 1e-5: seen[h.index] = True; stack.append(h)
        ids = [l.index for g in faces for l in g.loops]; shared = me.materials[faces[0].material_index].name.split('.')[0]
        if shared in SHARED: out[ids] = uv[ids] * SHARED[shared] + 4 + 3 * list(SHARED).index(shared); continue
        z = np.mean([v.co.z for g in faces for v in g.verts]); name = me.materials[faces[0].material_index].name
        k = float(np.median(dens[ids]))
        if name.startswith('skin'): k *= 2.3 if z > hz else 1.2
        elif name.startswith('eyes'): k *= 1.6
        elif name.startswith(('teeth', 'hair', 'boots')): k *= 0.7
        out[ids] = uv[ids] * k + 30 + n * 5; n += 1
    bm.free()
    new.data.foreach_set('uv', out.ravel()); me.uv_layers.active = new
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=0.004, shape_method='CONCAVE', merge_overlap=True)
    bpy.ops.object.mode_set(mode='OBJECT'); log('islands', n)

def bake(o, spec):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = args.samples; sc.cycles.use_denoising = False
    sc.render.bake.margin = 8; sc.render.bake.use_clear = True
    out = {}
    for kind in ('color', 'orm', 'normal'):
        img = bpy.data.images.new(kind, args.size, args.size, float_buffer=True, is_data=True)
        for m in o.data.materials:
            nt = m.node_tree; n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = img; nt.nodes.active = n
            surf = nt.nodes['OUT'].inputs['Surface']
            for l in list(surf.links): nt.links.remove(l)
            nt.links.new(nt.nodes[{'color': 'E_COLOR', 'orm': 'E_ORM', 'normal': 'BSDF'}[kind]].outputs[0], surf)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        o.data.uv_layers.active = o.data.uv_layers['atlas']; o.data.uv_layers['atlas'].active_render = True
        bpy.ops.object.bake(type='NORMAL' if kind == 'normal' else 'EMIT')
        px = np.empty(args.size * args.size * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(args.size, args.size, 4)[::-1, :, :3]
        if kind == 'color': px = np.where(px <= 0.0031308, px * 12.92, 1.055 * np.maximum(px, 1e-9) ** (1 / 2.4) - 0.055)
        out[kind] = (np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8); bpy.data.images.remove(img)
    return out

def weights(o):
    names = [g.name for g in o.vertex_groups]; idx = {b: k for k, b in enumerate(BONES)}
    to = [idx.get(MERGE.get(n, n), -1) for n in names]
    W = np.zeros((len(o.data.vertices), len(BONES)), np.float32); jw = idx['jaw']; hd = idx['head']
    for v in o.data.vertices:
        for g in v.groups:
            b = to[g.group]
            if b >= 0: W[v.index, b] += g.weight
    # The jaw takes its share, and what the other bones had is scaled down to make room.
    take = np.minimum(W[:, jw], 1); rest = W.copy(); rest[:, jw] = 0; s = rest.sum(1, keepdims=True); s[s == 0] = 1
    W = rest / s * (1 - take[:, None]); W[:, jw] = take
    empty = W.sum(1) < 1e-4
    if empty.any(): W[empty, idx['pelvis']] = 1; log('vertices without weights', int(empty.sum()))
    return W

def lod(o, tris):
    c = o.copy(); c.data = o.data.copy(); bpy.context.collection.objects.link(c)
    bpy.ops.object.select_all(action='DESELECT'); c.select_set(True); bpy.context.view_layer.objects.active = c
    c.modifiers.clear(); t = c.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
    now = len(c.data.polygons)
    if now > tris:
        m = c.modifiers.new('d', 'DECIMATE'); m.ratio = tris / now; m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='d')
    me = c.data; W = weights(c)
    n = len(me.loops); uv = np.empty(n * 2, np.float32); me.uv_layers['atlas'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    vi = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', vi)
    nor = np.array([cn.vector[:] for cn in me.corner_normals], np.float32)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    P = co[vi][:, [0, 2, 1]] * [1, 1, -1]; N = nor[:, [0, 2, 1]] * [1, 1, -1]; UV = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)
    top = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top, 1); w4 /= w4.sum(1, keepdims=True)
    w8 = np.round(w4 * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    J = top[vi].astype(np.uint8); J[w8[vi] == 0] = 0; K = w8[vi].astype(np.uint8)
    key = np.concatenate([np.round(P * 2e4), np.round(N * 60), np.round(UV * 4096)], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    bpy.data.objects.remove(c)
    return dict(P=P[first], N=N[first], UV=UV[first], J=J[first], K=K[first], I=inv.reshape(-1).astype(np.uint32))

def draw(o, spec, path):
    """The body from four sides and its face, with the materials as they will be baked."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 10; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.32, .36, .42, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .5
    for at, e in (((-2.5, -3, 3.4), 260), ((2.6, 2, 2.6), 160)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = .8; x = bpy.data.objects.new('l', l); sc.collection.objects.link(x); x.location = at; x.rotation_euler = (Vector((0, 0, 1)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; top = spec['joints']['top'].z; from PIL import Image; shots = []
    for a, far, at, lens, wide in ((.35, 5.2, top * .5, 90, 250), (2.0, 5.2, top * .5, 90, 250), (3.5, 5.2, top * .5, 90, 250), (.3, 1.25, top - .13, 85, 540)):
        sc.render.resolution_x = wide; sc.render.resolution_y = 540; c.data.lens = lens; c.data.sensor_width = 36; c.data.sensor_fit = 'VERTICAL'; c.data.sensor_height = 36
        p = Vector((math.sin(a) * far, -math.cos(a) * far, at)); c.location = p; c.rotation_euler = (Vector((0, spec['joints']['pelvis'].y, at)) - p).to_track_quat('-Z', 'Y').to_euler(); f = f'{args.work}/shot{len(shots)}_{spec["index"]}.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); shots.append(Image.open(f).convert('RGB'))
    out = Image.new('RGB', (sum(s.width for s in shots), 540)); x = 0
    for s in shots: out.paste(s, (x, 0)); x += s.width
    out.save(path)

def one(i):
    parts, joints, spec = make(i); o = join(parts); log(spec['name'], 'faces', len(o.data.polygons))
    if args.preview: draw(o, spec, args.preview); return
    atlas(o, spec); maps = bake(o, spec)
    from PIL import Image
    for k, a in maps.items(): Image.fromarray(a).save(f'{args.work}/{i}_{k}.png')
    for l, t in enumerate(LODS):
        g = lod(o, t); np.savez(f'{args.work}/{i}_{l}.npz', **g); log(spec['name'], 'lod', l, 'triangles', len(g['I']) // 3, 'vertices', len(g['P']))
    conv = lambda v: [round(v.x, 5), round(v.z, 5), round(-v.y, 5)]
    json.dump({'name': spec['name'], 'joints': [conv(joints[b]) for b in BONES], 'top': conv(joints['top']), 'toe': [conv(joints['toe_l']), conv(joints['toe_r'])], **sizes(spec)}, open(f'{args.work}/{i}.json', 'w'))

def sizes(spec):
    """What the game widens its hit capsules by. Not baked, so it can be changed alone."""
    return {'girth': spec.get('girth', 1), 'hem': list(spec.get('hem', (1, 1)))}

def resize():
    at = f'{args.out}/rig.json'; rig = json.load(open(at))
    for b, spec in zip(rig['bodies'], BODIES, strict=True): assert b['name'] == spec['name']; b.update(sizes(spec))
    json.dump(rig, open(at, 'w'), separators=(',', ':'))

def upright(m):
    """Where front and back of thin cloth were merged, their normals cancel each other out. A normal without a length is no light but a
    hole: such a point takes the normal of the largest face it is in."""
    N = m['N'] / np.maximum(np.linalg.norm(m['N'], axis=1, keepdims=True), 1e-6); lost = np.linalg.norm(N, axis=1) < .5
    if not lost.any(): return N
    I = m['I'].reshape(-1, 3); a, b, c = (m['P'][I[:, k]] for k in range(3)); F = np.cross(b - a, c - a); size = np.linalg.norm(F, axis=1)
    for f in np.argsort(size): # the largest comes last, and stays
        for v in I[f]:
            if lost[v] and size[f] > 0: N[v] = F[f] / size[f]
    still = np.linalg.norm(N, axis=1) < .5; N[still] = [0, 1, 0]; log('normals set anew', int(lost.sum()), 'without a face', int(still.sum())); return N

def assemble():
    from PIL import Image
    ids = range(len(BODIES)); missing = [i for i in ids if not os.path.exists(f'{args.work}/{i}.json')]
    if missing: raise SystemExit(f'{args.work} has no body {missing}: make them first with --only ' + ','.join(map(str, missing)))
    blob = bytearray(); views = []; acc = []; g = {'asset': {'version': '2.0', 'generator': 'drowned-shift tools/zombies/bodies.py'}, 'extensionsUsed': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'extensionsRequired': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [], 'textures': [], 'images': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}]}
    def view(b, **k):
        while len(blob) % 4: blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(b), **k)); blob.extend(b); return len(views) - 1
    def accessor(a, ctype, kind, norm=False, target=34962, mm=False):
        rows = np.ascontiguousarray(a); size = rows.dtype.itemsize * (rows.shape[1] if rows.ndim > 1 else 1)
        k = {'target': target}
        if target == 34962: k['byteStride'] = size
        d = dict(bufferView=view(rows.tobytes(), **k), componentType=ctype, count=len(rows), type=kind)
        if norm: d['normalized'] = True
        if mm: d['min'] = [float(x) for x in rows.min(0)]; d['max'] = [float(x) for x in rows.max(0)]
        acc.append(d); return len(acc) - 1
    bodies = []
    for n, i in enumerate(ids):
        bodies.append({**json.load(open(f'{args.work}/{i}.json')), **sizes(BODIES[i])})
        tex = []
        for k, q in (('color', 86), ('orm', 80), ('normal', 88)):
            f = io.BytesIO(); Image.open(f'{args.work}/{i}_{k}.png').save(f, 'WEBP', quality=q, method=6)
            g['images'].append({'bufferView': view(f.getvalue()), 'mimeType': 'image/webp', 'name': f'{i}_{k}'}); g['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(g['images']) - 1}}}); tex.append(len(g['textures']) - 1)
        g['materials'].append({'name': bodies[-1]['name'], 'pbrMetallicRoughness': {'baseColorTexture': {'index': tex[0]}, 'metallicRoughnessTexture': {'index': tex[1]}, 'metallicFactor': 0}, 'occlusionTexture': {'index': tex[1]}, 'normalTexture': {'index': tex[2]}})
        color = np.asarray(Image.open(f'{args.work}/{i}_color.png').convert('RGB')); fine = None
        for l in range(len(LODS)):
            m = np.load(f'{args.work}/{i}_{l}.npz')
            piece = parts(bodies[-1]['name'], m, color, fine); fine = fine or (m['P'], m['UV'], piece)
            nn = np.zeros((len(m['N']), 4), np.int8); nn[:, :3] = np.round(upright(m) * 127); nn[:, 3] = piece # a normal needs three bytes and has four: the last says which piece of clothing this is
            at = {'POSITION': accessor(m['P'].astype(np.float32), 5126, 'VEC3', mm=True), 'NORMAL': accessor(nn, 5120, 'VEC3', True), 'TEXCOORD_0': accessor(np.round(np.clip(m['UV'], 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', True), 'JOINTS_0': accessor(m['J'], 5121, 'VEC4'), 'WEIGHTS_0': accessor(m['K'], 5121, 'VEC4', True)}
            acc.append(dict(acc[at['NORMAL']], type='VEC4')); acc[-1].pop('normalized', None); at['_PART'] = len(acc) - 1 # the same bytes, all four of them
            ix = accessor(m['I'].astype(np.uint16), 5123, 'SCALAR', target=34963)
            g['meshes'].append({'name': f'body{n}_{l}', 'primitives': [{'attributes': at, 'indices': ix, 'material': n}]}); g['nodes'].append({'name': f'body{n}_{l}', 'mesh': len(g['meshes']) - 1}); g['scenes'][0]['nodes'].append(len(g['nodes']) - 1)
    while len(blob) % 4: blob.append(0)
    g['bufferViews'] = views; g['accessors'] = acc; g['buffers'] = [{'byteLength': len(blob)}]
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    os.makedirs(args.out, exist_ok=True)
    with open(f'{args.out}/bodies.glb', 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob))); f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j); f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)
    json.dump({'bones': BONES, 'parent': [BONES.index(PARENT[b]) if b in PARENT else -1 for b in BONES], 'lods': len(LODS), 'bodies': bodies}, open(f'{args.out}/rig.json', 'w'), separators=(',', ':'))
    log('bodies.glb', round(os.path.getsize(f'{args.out}/bodies.glb') / 1e6, 2), 'MB', len(ids), 'bodies')

if args.sizes: resize()
elif not args.assemble:
    for i in ([int(x) for x in args.only.split(',')] if args.only else range(len(BODIES))): one(i)
else: assemble()
