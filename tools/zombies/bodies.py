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
# Besides the three levels each body gets a close version for the nearest few (public/zombies/close.glb): head and hands as fine as they
# were made, with an atlas of their own, a tongue and hair of thin ribbons, and the rest of the body cut off along the same edge.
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
from bodies_list import BODIES, BONES, FACE, PARENT, MERGE, SHAPES
from bodies_look import dress
from bodies_extra import SWINGS
from bodies_parts import pieces

LODS = [10000, 3600, 1100]
ROUND = .0003
REST, TEETH_TRIS, CLOSE_SIZE = 6500, 1700, 1024 # the close version: triangles of all that is neither head nor hand, of the teeth, and its atlas

def log(*a): print('[bodies]', *a, flush=True)

def clear():
    bpy.ops.wm.read_userpref()
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.images):
        for x in list(c): c.remove(x)

def express(human, folder):
    """How far each shape of the face moves each corner of the skin goes with the mesh from here on, through every cut and split."""
    n = len(human.data.vertices); basis = human.data.shape_keys.key_blocks[0].data; X = np.array([v.co.x for v in basis])
    for k, name in enumerate(SHAPES):
        D = np.zeros((n, 3), np.float32)
        for unit, much, *side in SHAPES[name]:
            with gzip.open(f'{folder}/{unit}.target.gz', 'rt') as f: rows = np.array([[float(x) for x in l.split()] for l in f if l.strip() and l[0] != '#'])
            at = rows[:, 0].astype(int); by = much * np.clip(.5 + X[at] / .012, 0, 1) if side else much # its left is +x
            D[at] += (rows[:, [1, 3, 2]] * [.1, -.1, .1]) * np.reshape(by, (-1, 1)) if side else (rows[:, [1, 3, 2]] * [.1, -.1, .1]) * much
        human.data.attributes.new(f'shape{k}', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', D.ravel())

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
    express(human, os.path.join(own, 'targets/expression/units/caucasian'))
    rig = HumanService.add_builtin_rig(human, 'game_engine')
    parts = [(human, 'skin')]
    for kind, name, look in [*spec['wear'], ('tongue', 'tongue01', 'tongue')]:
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
    parts, fine = dress(parts, spec); spec['fine'] = fine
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
SHARED = dict(hair=.16, weed=.22, barnacle=.09, rope=.12, locks=.3, kelp=.24)

def atlas(o, spec, close=False):
    me = o.data
    if close: me.uv_layers.remove(me.uv_layers['atlas'])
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
    seen = np.zeros(len(bm.faces), bool); out = uv.copy(); n = 0; heads = []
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
        if close: k *= .5 if name.startswith(('oilskin', 'felt', 'rag', 'rubber', 'cloth', 'canvas', 'cotton', 'twill')) else 1.1 if name.startswith('skin') and z < hz else 1
        if close and name.startswith('skin') and z > hz: heads.append((sum(g.calc_area() for g in faces), ids, 30 + n * 5))
        out[ids] = uv[ids] * k + 30 + n * 5; n += 1
    # The inside of the mouth and what lies behind the eyes is in the dark: small, so that the face gets the room.
    heads.sort(key=lambda h: -h[0])
    for _, ids, at in heads[1:]: out[ids] = (out[ids] - at) * .35 + at
    for _, ids, _ in heads[:1]: # Twice as fine at the nose, and coarser towards the back of the head, where nobody looks.
        nose = out[min(ids, key=lambda l: co[me.loops[l].vertex_index][1])]; d = out[ids] - nose; r = np.linalg.norm(d, axis=1, keepdims=True); out[ids] = nose + d * 2 / (1 + r / r.max())
    bm.free()
    new.data.foreach_set('uv', out.ravel()); me.uv_layers.active = new
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=0.004, shape_method='CONCAVE', merge_overlap=True)
    bpy.ops.object.mode_set(mode='OBJECT'); log('islands', n)

def bake(o, spec, close=False):
    size = CLOSE_SIZE if close else args.size
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = args.samples; sc.cycles.use_denoising = False
    sc.render.bake.margin = 8; sc.render.bake.use_clear = True
    out = {}
    for m in o.data.materials: m.node_tree.nodes['MARKS'].outputs[0].default_value = int(close)
    for kind in ('color', 'orm', 'normal'):
        img = bpy.data.images.new(kind, size, size, float_buffer=True, is_data=True)
        for m in o.data.materials:
            nt = m.node_tree; n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = img; nt.nodes.active = n
            surf = nt.nodes['OUT'].inputs['Surface']
            for l in list(surf.links): nt.links.remove(l)
            nt.links.new(nt.nodes[{'color': 'E_COLOR', 'orm': 'E_ORM', 'normal': 'BSDF'}[kind]].outputs[0], surf)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        o.data.uv_layers.active = o.data.uv_layers['atlas']; o.data.uv_layers['atlas'].active_render = True
        bpy.ops.object.bake(type='NORMAL' if kind == 'normal' else 'EMIT')
        px = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(size, size, 4)[::-1, :, :3]
        if kind == 'color': px = np.where(px <= 0.0031308, px * 12.92, 1.055 * np.maximum(px, 1e-9) ** (1 / 2.4) - 0.055)
        out[kind] = (np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8); bpy.data.images.remove(img)
    return out

def weights(o):
    """By the bones, and behind them by the points that swing."""
    names = [g.name for g in o.vertex_groups]; idx = {b: k for k, b in enumerate([*BONES, *[f's{k}' for k in range(SWINGS)]])}
    to = [idx.get(MERGE.get(n, n), -1) for n in names]
    W = np.zeros((len(o.data.vertices), len(idx)), np.float32); jw = idx['jaw']; hd = idx['head']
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
    g = arrays(c); bpy.data.objects.remove(c); return g

def arrays(c, keep=None, faces=False):
    """What the game needs of a mesh. keep: for each corner whether it takes the normal that was stored with it."""
    me = c.data; W = weights(c)
    n = len(me.loops); uv = np.empty(n * 2, np.float32); me.uv_layers['atlas'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    vi = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', vi)
    nor = np.array([cn.vector[:] for cn in me.corner_normals], np.float32)
    if keep is not None: was = np.empty(n * 3, np.float32); me.attributes['was'].data.foreach_get('vector', was); was = was.reshape(-1, 3); ok = keep & (np.linalg.norm(was, axis=1) > .5); nor[ok] = was[ok]
    mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi); slot = np.repeat(mi, 3)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    P = co[vi][:, [0, 2, 1]] * [1, 1, -1]; N = nor[:, [0, 2, 1]] * [1, 1, -1]; UV = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)
    top = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top, 1); w4 /= w4.sum(1, keepdims=True)
    w8 = np.round(w4 * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    J = top[vi].astype(np.uint8); J[w8[vi] == 0] = 0; K = w8[vi].astype(np.uint8)
    key = np.concatenate([np.round(P * 2e4), np.round(N * 60), np.round(UV * 4096), slot[:, None]], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    more = {}
    if faces: # The shapes of the face, and what each does to the normals. Corners at one place are one here, whatever the maps do there.
        T = vi.reshape(-1, 3); _, one = np.unique(np.round(co * 1e5).astype(np.int64), axis=0, return_inverse=True); one = one.reshape(-1); D = np.empty((len(SHAPES), len(co), 3), np.float32); buf = np.empty(len(co) * 3, np.float32)
        def normals(c):
            f = np.cross(c[T[:, 1]] - c[T[:, 0]], c[T[:, 2]] - c[T[:, 0]]); v = np.zeros((one.max() + 1, 3)); [np.add.at(v, one[T[:, j]], f) for j in range(3)]; return (v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12))[one]
        for k in range(len(SHAPES)): me.attributes[f'shape{k}'].data.foreach_get('vector', buf); D[k] = buf.reshape(-1, 3)
        flat = normals(co); turn = np.stack([normals(co + d) - flat for d in D]); game = lambda a: (a[:, vi[first]][:, :, [0, 2, 1]] * [1, 1, -1]).astype(np.float32)
        moves = ((np.abs(D) > 1 / 65534).any((0, 2)) | (np.abs(turn) > 1 / 127).any((0, 2)))[vi[first]]; order = np.argsort(~moves, kind='stable'); at = np.empty(len(order), int); at[order] = np.arange(len(order)); first = first[order]; inv = at[inv.reshape(-1)] # the corners that move come first
        more = dict(D=game(D), T=game(turn))
    return dict(**more, S=slot[first].astype(np.uint8), P=P[first], N=N[first], UV=UV[first], J=J[first], K=K[first], I=inv.reshape(-1).astype(np.uint32))

HEAD_BONES = {BONES.index(b) for b in ('head', 'jaw', 'neck_01')}; HAND_BONES = {k for k, b in enumerate(BONES) if b.startswith('hand') or b.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb')}
def close(o, spec, out):
    """Cuts the joined body in two: head and hands as they are, with what sits on them, and the rest, thinned out. Both keep the corners along the cut."""
    names = [m.name for m in o.data.materials]; whole = ('eyes', 'teeth', 'felt', 'rag', 'specs'); hat = {k for k, p in enumerate(spec['order']) if p in ('hat', 'scalp')}; strands = {k for k, p in enumerate(spec['order']) if p in ('hair', 'beard', 'weed', 'rope')}
    me = o.data; nor = np.array([cn.vector[:] for cn in me.corner_normals], np.float32); a = me.attributes.new('was', 'FLOAT_VECTOR', 'CORNER'); a.data.foreach_set('vector', nor.ravel())
    W = weights(o); head = W[:, sorted(HEAD_BONES)].sum(1); hand = W[:, sorted(HAND_BONES)].sum(1); here = np.zeros(len(me.polygons), bool); gone = here.copy()
    for p in me.polygons:
        k = p.material_index; v = list(p.vertices); gone[p.index] = k in strands
        here[p.index] = k in hat or names[k].startswith(whole) or names[k].startswith(('skin', 'rubber')) and (head[v].mean() > .5 or hand[v].mean() > .5)
    def part(keep, name):
        import bmesh
        c = o.copy(); c.data = me.copy(); c.name = name; bpy.context.collection.objects.link(c); bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep[f.index]], context='FACES'); bm.to_mesh(c.data); bm.free(); return c
    def only(c):
        bpy.ops.object.select_all(action='DESELECT'); c.select_set(True); bpy.context.view_layer.objects.active = c
    near, far = part(here & ~gone, 'near'), part(~here & ~gone, 'far'); o.hide_render = True
    # The corners along the cut, and those next to them, stay where they are.
    def key(co): return tuple(int(round(x * 1e5)) for x in co)
    edge = {key(v.co) for v in near.data.vertices} & {key(v.co) for v in far.data.vertices}
    only(far); c = far; t = c.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); hold = {v.index for v in c.data.vertices if key(v.co) in edge}
    for _ in range(2): hold |= {v for e in c.data.edges if e.vertices[0] in hold or e.vertices[1] in hold for v in e.vertices}
    free = c.vertex_groups.new(name='free'); free.add([v.index for v in c.data.vertices if v.index not in hold], 1, 'REPLACE'); d = c.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, REST / len(c.data.polygons)); d.vertex_group = 'free'; d.vertex_group_factor = 1; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    left = {key(v.co) for v in c.data.vertices}; log(spec['name'], 'corners along the cut', len(edge), 'lost', len(edge - left))
    vi = np.empty(len(c.data.loops), np.int32); c.data.loops.foreach_get('vertex_index', vi); rim = np.array([key(v.co) in edge for v in c.data.vertices]); np.savez(f'{out}_far.npz', **arrays(c, rim[vi]))
    # Where the mesh is coarse, on the skull and the hats, its outline has corners. An edge that lies more than a third of a millimetre beside the curve through its ends is split, and the new corner put on the curve.
    import bmesh
    for _ in range(2):
        bm = bmesh.new(); bm.from_mesh(near.data); bm.normal_update(); soft = {k for k in range(len(names)) if names[k].startswith(('skin', 'hair', 'rubber', 'oilskin', 'felt'))}; long_ = []
        for e in bm.edges:
            if e.is_boundary or not e.is_manifold or key(e.verts[0].co) in edge and key(e.verts[1].co) in edge: continue
            turn = e.verts[0].normal.angle(e.verts[1].normal, 9)
            if e.link_faces[0].material_index in soft and turn < 1 and e.calc_length() * turn / 8 > ROUND: long_.append(e)
        bmesh.ops.subdivide_edges(bm, edges=long_, cuts=1, smooth=1.0, smooth_falloff='LINEAR', use_grid_fill=True); bm.to_mesh(near.data); bm.free(); log(spec['name'], 'split', len(long_), 'edges')
    # The cap of hair ends in the skin and not above it, or it looks like one that can be taken off.
    bm = bmesh.new(); bm.from_mesh(near.data); bm.normal_update(); rim = {v for e in bm.edges if e.is_boundary and names[e.link_faces[0].material_index].startswith('hair') for v in e.verts}; ring = {e.other_vert(v) for v in rim for e in v.link_edges} - rim
    more = {e.other_vert(v) for v in ring for e in v.link_edges} - rim - ring; mean = lambda v, edges: sum((e.other_vert(v).co for e in edges), Vector()) / max(1, len(edges))
    for _ in range(16): # and its edge is a curve, not the steps of the mesh: so the first three rows go to the middle of their neighbours
        to = {v: mean(v, [e for e in v.link_edges if e.is_boundary]) for v in rim} | {v: mean(v, v.link_edges) for v in ring | more}
        for v, q in to.items(): v.co = v.co.lerp(q, .5)
    for v in rim: v.co -= v.normal * .008
    for v in ring: v.co -= v.normal * .002
    bm.to_mesh(near.data); bm.free()
    # The teeth are finer than anyone sees.
    only(near); k = next(i for i, x in enumerate(names) if x.startswith('teeth')); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT'); t = near.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
    teeth = {v for p in near.data.polygons if p.material_index == k for v in p.vertices}; n = sum(p.material_index == k for p in near.data.polygons); g = near.vertex_groups.new(name='teeth'); g.add(sorted(teeth), 1, 'REPLACE')
    if n > TEETH_TRIS: d = near.modifiers.new('d', 'DECIMATE'); d.ratio = 1 - (n - TEETH_TRIS) / len(near.data.polygons); d.vertex_group = 'teeth'; d.vertex_group_factor = 1; bpy.ops.object.modifier_apply(modifier='d')
    if spec['fine']:
        for x, _ in spec['fine']:
            uv = x.data.uv_layers.active; uv.name = 'src'; x.data.uv_layers.new(name='atlas'); was = x.data.attributes.new('was', 'FLOAT_VECTOR', 'CORNER'); x.hide_render = False
            if 'out' in x: out_ = np.array(x['out']).reshape(-1, 3)[[l.vertex_index for l in x.data.loops]]; was.data.foreach_set('vector', out_.astype(np.float32).ravel()) # hair is lit like the head it lies on
        bpy.ops.object.select_all(action='DESELECT')
        for x, _ in spec['fine']: x.select_set(True)
        near.select_set(True); bpy.context.view_layer.objects.active = near; bpy.ops.object.join(); only(near); t = near.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t')
    # What grows on the face goes where the skin under it goes, and what is far from it does not.
    from mathutils.kdtree import KDTree
    n = len(near.data.vertices); at = np.empty(n * 3, np.float32); near.data.vertices.foreach_get('co', at); at = at.reshape(-1, 3); skin = np.unique([v for p in near.data.polygons if near.data.materials[p.material_index].name.startswith('skin') for v in p.vertices]); tree = KDTree(len(skin)); [tree.insert(at[v], int(v)) for v in skin]; tree.balance()
    grown = np.unique([v for p in near.data.polygons if near.data.materials[p.material_index].name.startswith(('locks', 'hair')) for v in p.vertices]).astype(int); got = [tree.find(at[v]) for v in grown]; on = np.array([g[1] for g in got], int); by = np.exp(-np.array([g[2] for g in got]) / .03)
    for k in range(len(SHAPES)):
        a = near.data.attributes[f'shape{k}'].data; buf = np.empty(n * 3, np.float32); a.foreach_get('vector', buf); buf = buf.reshape(-1, 3); buf[grown] = buf[on] * by[:, None] if len(grown) else 0; a.foreach_set('vector', buf.ravel())
    # Each ribbon is threads with gaps between them, but to the bake it is a board that keeps the light from the face. So they are somewhere else meanwhile.
    ribbons = {i for i, m in enumerate(near.data.materials) if m.name.startswith(('locks', 'kelp'))}; hairs = sorted({v for p in near.data.polygons if p.material_index in ribbons for v in p.vertices})
    atlas(near, spec, True)
    for v in hairs: near.data.vertices[v].co.x += 50
    maps = bake(near, spec, True)
    for v in hairs: near.data.vertices[v].co.x -= 50
    np.savez(f'{out}_near.npz', **arrays(near, np.ones(len(near.data.loops), bool), True))
    from PIL import Image
    for q, m in maps.items(): Image.fromarray(m).save(f'{out}_near_{q}.png')
    order = [*spec['order'], *[p for _, p in spec['fine']]]; json.dump({'order': order, 'slots': [m.name for m in near.data.materials]}, open(f'{out}_near.json', 'w')); count = np.bincount([p.material_index for p in near.data.polygons]); log(spec['name'], 'close', len(near.data.polygons), dict(zip([m.name for m in near.data.materials], count.tolist())), 'rest', len(far.data.polygons))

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
    parts, joints, spec = make(i)
    for x, _ in spec['fine']: x.hide_render = True
    o = join(parts); log(spec['name'], 'faces', len(o.data.polygons))
    if args.preview: draw(o, spec, args.preview); return
    atlas(o, spec); maps = bake(o, spec)
    from PIL import Image
    for k, a in maps.items(): Image.fromarray(a).save(f'{args.work}/{i}_{k}.png')
    for l, t in enumerate(LODS):
        g = lod(o, t); np.savez(f'{args.work}/{i}_{l}.npz', **g); log(spec['name'], 'lod', l, 'triangles', len(g['I']) // 3, 'vertices', len(g['P']))
    close(o, spec, f'{args.work}/{i}')
    conv = lambda v: [round(v.x, 5), round(v.z, 5), round(-v.y, 5)]
    json.dump({'name': spec['name'], 'joints': [conv(joints[b]) for b in BONES], 'top': conv(joints['top']), 'toe': [conv(joints['toe_l']), conv(joints['toe_r'])], 'swings': [{'name': k, 'on': len(BONES) + int(s['on'][1:]) if s['on'][1:].isdigit() else BONES.index(MERGE.get(s['on'], s['on'])), 'at': conv(s['at']), 'tip': conv(s['tip'])} for k, s in spec['swings'].items()], **sizes(spec)}, open(f'{args.work}/{i}.json', 'w'))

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

class Glb:
    """A file of meshes that share a few maps, with only what the game reads."""
    def __init__(s):
        s.blob = bytearray(); s.views = []; s.acc = []
        s.g = {'asset': {'version': '2.0', 'generator': 'drowned-shift tools/zombies/bodies.py'}, 'extensionsUsed': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'extensionsRequired': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [], 'textures': [], 'images': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}]}
    def view(s, b, **k):
        while len(s.blob) % 4: s.blob.append(0)
        s.views.append(dict(buffer=0, byteOffset=len(s.blob), byteLength=len(b), **k)); s.blob.extend(b); return len(s.views) - 1
    def accessor(s, a, ctype, kind, norm=False, target=34962, mm=False):
        rows = np.ascontiguousarray(a); size = rows.dtype.itemsize * (rows.shape[1] if rows.ndim > 1 else 1)
        k = {'target': target}
        if target == 34962: k['byteStride'] = size
        d = dict(bufferView=s.view(rows.tobytes(), **k), componentType=ctype, count=len(rows), type=kind)
        if norm: d['normalized'] = True
        if mm: d['min'] = [float(x) for x in rows.min(0)]; d['max'] = [float(x) for x in rows.max(0)]
        s.acc.append(d); return len(s.acc) - 1
    def few(s, a, ctype, kind, one):
        """An accessor of which only the rows that are not 0 are in the file."""
        q = np.round(np.clip(a, -1, 1) * one).astype(kind); at = np.flatnonzero(q.any(1)); at = at if len(at) else np.zeros(1, int); part = q[at]
        s.acc.append({'componentType': ctype, 'normalized': True, 'count': len(q), 'type': 'VEC3', 'min': [int(x) for x in q.min(0)], 'max': [int(x) for x in q.max(0)], 'sparse': {'count': len(at), 'indices': {'bufferView': s.view(at.astype(np.uint16).tobytes()), 'componentType': 5123}, 'values': {'bufferView': s.view(np.ascontiguousarray(part).tobytes())}}}); return len(s.acc) - 1
    def material(s, name, path):
        from PIL import Image
        g = s.g; tex = []
        for k, q in (('color', 86), ('orm', 80), ('normal', 88)):
            f = io.BytesIO(); Image.open(f'{path}_{k}.png').save(f, 'WEBP', quality=q, method=6)
            g['images'].append({'bufferView': s.view(f.getvalue()), 'mimeType': 'image/webp', 'name': f'{os.path.basename(path)}_{k}'}); g['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(g['images']) - 1}}}); tex.append(len(g['textures']) - 1)
        g['materials'].append({'name': name, 'pbrMetallicRoughness': {'baseColorTexture': {'index': tex[0]}, 'metallicRoughnessTexture': {'index': tex[1]}, 'metallicFactor': 0}, 'occlusionTexture': {'index': tex[1]}, 'normalTexture': {'index': tex[2]}}); return len(g['materials']) - 1
    def mesh(s, name, m, material, piece, extras=None):
        """piece: which piece of clothing each corner is. A normal needs three bytes and has four, so it goes into the last, and _PART reads the same bytes."""
        nn = np.zeros((len(m['N']), 4), np.int8); nn[:, :3] = np.round(upright(m) * 127); nn[:, 3] = piece
        at = {'POSITION': s.accessor(m['P'].astype(np.float32), 5126, 'VEC3', mm=True), 'NORMAL': s.accessor(nn, 5120, 'VEC3', True), 'TEXCOORD_0': s.accessor(np.round(np.clip(m['UV'], 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', True), 'JOINTS_0': s.accessor(m['J'], 5121, 'VEC4'), 'WEIGHTS_0': s.accessor(m['K'], 5121, 'VEC4', True)}
        s.acc.append({'bufferView': s.acc[at['NORMAL']]['bufferView'], 'componentType': 5120, 'count': len(nn), 'type': 'VEC4'}); at['_PART'] = len(s.acc) - 1
        ix = s.accessor(m['I'].astype(np.uint16), 5123, 'SCALAR', target=34963); g = s.g; prim = {'attributes': at, 'indices': ix}
        if 'D' in m: prim['targets'] = [{'POSITION': s.few(d, 5122, np.int16, 32767), 'NORMAL': s.few(t / 2, 5120, np.int8, 127)} for d, t in zip(m['D'], m['T'])] # a normal can turn by more than 1, so half of it
        if material is not None: prim['material'] = material
        g['meshes'].append({'name': name, 'primitives': [prim], **({'extras': extras} if extras else {})}); g['nodes'].append({'name': name, 'mesh': len(g['meshes']) - 1}); g['scenes'][0]['nodes'].append(len(g['nodes']) - 1)
    def save(s, path):
        g, blob = s.g, s.blob
        while len(blob) % 4: blob.append(0)
        g['bufferViews'] = s.views; g['accessors'] = s.acc; g['buffers'] = [{'byteLength': len(blob)}]
        j = json.dumps({k: v for k, v in g.items() if v != []}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob))); f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j); f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)
        log(os.path.basename(path), round(os.path.getsize(path) / 1e6, 2), 'MB')

def balls(m, slot):
    """Middle and radius of the left and the right eye, so that the game can lay a lid on top of it: a lid that moves in a straight line would go through."""
    out = []; P = m['P'][m['S'] == slot]
    for side in (1, -1):
        q = np.unique(np.round(P[P[:, 0] * side > 0], 6), axis=0); x = np.linalg.lstsq(np.c_[2 * q, np.ones(len(q))], (q ** 2).sum(1), rcond=None)[0]; out.append([round(float(v), 5) for v in (*x[:3], np.linalg.norm(q - x[:3], axis=1).max())])
    return out

def relax(m, far):
    """Nothing moves along the cut to the rest of the body, or it would gape. And two units pull the same skin over itself beside the nose: a hard bright edge. There the movement is spread over the neighbours until no triangle turns over. Not the lids, which have to fold."""
    P, D, T, N = m['P'].astype(float), m['D'].astype(float), m['T'].astype(float), m['N'].astype(float); _, one, same = np.unique(np.round(P, 6), axis=0, return_index=True, return_inverse=True); same = same.reshape(-1); I = m['I'].reshape(-1, 3); I = I[(np.abs(D) > 1e-5).any((0, 2))[I].any(1)]; J = same[I]; n = len(one)
    rim = P[one][np.isin(np.round(P[one] * 1e5).astype(np.int64) @ (1, 1 << 20, 1 << 40), np.round(far['P'].astype(float) * 1e5).astype(np.int64) @ (1, 1 << 20, 1 << 40))]; u = np.clip(np.array([np.sqrt(((rim - p) ** 2).sum(1).min()) for p in P[one]]) / .035, 0, 1)[same][:, None]; u = u * u * (3 - 2 * u); D *= u; T *= u
    e = np.unique(np.sort(np.concatenate([J[:, :2], J[:, 1:], J[:, ::2]]), axis=1), axis=0); e = e[e[:, 0] != e[:, 1]]; a = np.concatenate([e[:, 0], e[:, 1]]); b = np.concatenate([e[:, 1], e[:, 0]]); deg = np.maximum(np.bincount(a, minlength=n), 1)[:, None]
    def flat(Q): return np.cross(Q[J[:, 1]] - Q[J[:, 0]], Q[J[:, 2]] - Q[J[:, 0]])
    def spread(x): return np.stack([np.bincount(a, x[b, c], n) for c in range(x.shape[1])], 1) / deg
    def unit(x): return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-12)
    def normals(Q): f = flat(Q); return unit(np.stack([sum(np.bincount(J[:, k], f[:, c], n) for k in range(3)) for c in range(3)], 1))
    base = P[one]; before = unit(flat(base)); rest = normals(base); report = []
    for k in range(2, len(D)):
        d = D[k][one]; still = np.abs(d).max(1) < 1e-6; hit = np.zeros(n)
        for turn in range(120):
            bad = (unit(flat(base + d)) * before).sum(1) < .35
            if turn == 0: first = int(bad.sum())
            if not bad.any(): break
            w = np.zeros(n); w[J[bad]] = 1
            for _ in range(3): w = np.maximum(w, spread(w[:, None])[:, 0])
            w[still] = 0; d += (spread(d) - d) * (w * .7)[:, None]; d *= 1 - (.06 * w[:, None] if turn > 30 else 0); hit = np.maximum(hit, w)
        t = normals(base + d) - rest; h = hit[same][:, None]; D[k] = np.where(h > 0, d[same], D[k]); T[k] = T[k] * (1 - h) + (unit(N + t[same]) - N) * h; report.append(f'{first}>{int(bad.sum())}')
    m['D'], m['T'] = D, T; log('relaxed', *report)

def assemble():
    ids = range(len(BODIES)); missing = [i for i in ids if not os.path.exists(f'{args.work}/{i}.json')]
    if missing: raise SystemExit(f'{args.work} has no body {missing}: make them first with --only ' + ','.join(map(str, missing)))
    from PIL import Image
    os.makedirs(args.out, exist_ok=True); f = Glb(); c = Glb(); bodies = []
    for n, i in enumerate(ids):
        W = f'{args.work}/{i}'; bodies.append({**json.load(open(f'{W}.json')), **sizes(BODIES[i])}); name = bodies[-1]['name']; f.material(name, W); slots = json.load(open(f'{W}_near.json'))['slots']; best = None
        for l in range(len(LODS)):
            m = np.load(f'{W}_{l}.npz'); q = pieces(name, slots, m, np.asarray(Image.open(f'{W}_color.png').convert('RGB')), best); best = best or (m['P'], q, m['S']); f.mesh(f'body{n}_{l}', m, n, q)
        near = dict(np.load(f'{W}_near.npz')); far = np.load(f'{W}_far.npz'); relax(near, far); I = near['I'].reshape(-1, 3)
        thin = np.array([x.startswith(('locks', 'kelp')) for x in slots])[near['S'][I[:, 0]]]; near['I'] = np.concatenate([I, I[thin][:, ::-1]]).ravel() # a ribbon is seen from both sides
        c.mesh(f'close{n}_near', near, c.material(name, f'{W}_near'), pieces(name, slots, near, None, best), {'eyes': balls(near, slots.index('eyes'))}); c.mesh(f'close{n}_far', far, None, pieces(name, slots, far, None, best))
        log(name, 'close', len(near['I']) // 3, '+', len(far['I']) // 3, 'triangles,', len(near['P']), '+', len(far['P']), 'corners')
    f.save(f'{args.out}/bodies.glb'); c.save(f'{args.out}/close.glb')
    json.dump({'bones': BONES, 'parent': [BONES.index(PARENT[b]) if b in PARENT else -1 for b in BONES], 'lods': len(LODS), 'bodies': bodies}, open(f'{args.out}/rig.json', 'w'), separators=(',', ':'))

if args.sizes: resize()
elif not args.assemble:
    for i in ([int(x) for x in args.only.split(',')] if args.only else range(len(BODIES))): one(i)
else: assemble()
