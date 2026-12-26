"""Building blocks for the guns and the hands that hold them. Run through build.py with Blender's own Python (pip install bpy).

The game looks along -z with y up. Everything here is written in those coordinates and turned into Blender's once, in `v`.
Lengths are metres. Shapes are plain solids; the rounded edges, the wear, the grain and the grime are baked into textures.
"""
import math
import random
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from hand import Glove

TAU = math.tau


def v(x, y, z):
    """Game (x, y, z) to Blender (x, -z, y)."""
    return Vector((x, -z, y))


def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    STORY.clear()


# What has happened to the gun that is being built. Empty: nothing in particular, and its materials are the plain ones.
STORY = {}


def tell(**story):
    """Comes before the first solid of a gun. In the coordinates of the game, all of them lists:

    rub, oil     (from, to, radius): where hands and slings rub, where it is oiled
    seams        (from, to): a weld
    marks        (text, 'stamp' or 'stencil', middle, reading direction, up, height of a letter)
    """
    STORY.update({k: [] for k in ('rub', 'oil', 'seams', 'marks')} | story)


# ---------------------------------------------------------------- meshes
def finish(bm, name, mat, smooth=40.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(material(mat))
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(smooth))
    detail(1.0, ob)
    return ob


def detail(share, *obs):
    """How much texture a solid gets for its size: less where nobody looks closely."""
    for ob in flat(obs):
        a = ob.data.attributes.get('detail') or ob.data.attributes.new('detail', 'FLOAT', 'FACE')
        a.data.foreach_set('value', [share] * len(ob.data.polygons))
    return obs[0] if len(obs) == 1 else list(obs)


def twins(*obs):
    """Pieces of one shape share one place on the sheet, that of the first."""
    twin([(ob, 0) for ob in obs], len(obs[0].data.polygons))
    return list(obs)


def repeats(ob, first, many, each):
    """The same within one solid: `many` times `each` faces, from face `first`."""
    twin([(ob, first + i * each) for i in range(many)], each)
    return ob


def twin(places, many):
    for i, (ob, first) in enumerate(places):
        for name, x in (('twin', TWINS[0]), ('copy', None)):
            a = ob.data.attributes.get(name) or ob.data.attributes.new(name, 'INT', 'FACE')
            for k in range(many):
                a.data[first + k].value = int(i > 0) if x is None else x + k
    TWINS[0] += many


# The next free number for a face that has twins. 0 stands for none.
TWINS = [1]


def bevel(bm, width, segments=2, angle=30.0):
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
    if width > 0 and edges:
        bmesh.ops.bevel(bm, geom=edges, offset=width, segments=segments, profile=0.6, affect='EDGES', clamp_overlap=True)


def box(mat, w, h, d, x=0.0, y=0.0, z=0.0, rx=0.0, ry=0.0, rz=0.0, r=0.0015, seg=2, taper=None):
    """A block. taper=(sx, sy) scales its front face, the one towards the muzzle."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for q in bm.verts:
        c = q.co.copy()
        gx, gy, gz = c.x * w, c.z * h, -c.y * d
        if taper and gz < 0:
            gx, gy = gx * taper[0], gy * taper[1]
        q.co = v(gx, gy, gz)
    bevel(bm, r, seg)
    place(bm, x, y, z, rx, ry, rz)
    return finish(bm, 'box', mat)


def place(bm, x, y, z, rx=0.0, ry=0.0, rz=0.0):
    """Turned like three.js does it (order XYZ) and then moved."""
    bmesh.ops.transform(bm, matrix=Matrix.Translation(v(x, y, z)) @ turn(rx, ry, rz), verts=bm.verts)


def turn(rx, ry, rz):
    # Axes of the game in Blender: x stays, y becomes z, z becomes -y.
    return Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry, 4, 'Z') @ Matrix.Rotation(rz, 4, v(0, 0, 1))


def lathe(mat, profile, y=0.0, x=0.0, sides=28, r=0.0, name='lathe', smooth=35.0, axis='z', at=0.0):
    """A turned part: profile is [(z, radius), ...] from the back to the front, closed at both ends when the radius is 0."""
    bm = bmesh.new()
    rings = []
    for z, rad in profile:
        if rad <= 1e-6:
            rings.append([bm.verts.new(v(x, y, z))])
        else:
            rings.append([bm.verts.new(v(x + math.sin(i / sides * TAU) * rad, y + math.cos(i / sides * TAU) * rad, z)) for i in range(sides)])
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        for i in range(sides):
            j = (i + 1) % sides
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    if r:
        bevel(bm, r, 2, 40)
    if axis != 'z':
        # About the point (x, y, at): lying across the gun or standing up in it.
        m = Matrix.Translation(v(x, y, at)) @ (turn(0, math.pi / 2, 0) if axis == 'x' else turn(math.pi / 2, 0, 0)) @ Matrix.Translation(-v(x, y, at))
        bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return finish(bm, name, mat, smooth)


def tube(mat, rad, back, front, y=0.0, x=0.0, sides=28, bore=0.0, r=0.001, deep=0.03):
    """A round bar, or a barrel with a hole of radius `bore` in its front end."""
    p = [(back, 0), (back, rad - r), (back - r, rad), (front + r, rad), (front, rad - r)]
    p += [(front, bore), (front + deep, bore * 0.96), (front + deep, 0)] if bore else [(front, 0)]
    return lathe(mat, p, y, x, sides)


def plate(mat, outline, thick, x=0.0, r=0.0012, seg=2):
    """A side view cut out of a plate: outline is [(z, y), ...], thick is across the gun."""
    bm = bmesh.new()
    left = [bm.verts.new(v(x - thick / 2, y, z)) for z, y in outline]
    right = [bm.verts.new(v(x + thick / 2, y, z)) for z, y in outline]
    n = len(outline)
    bm.faces.new(left)
    bm.faces.new(list(reversed(right)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((left[j], left[i], right[i], right[j]))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.dissolve_limit(bm, angle_limit=0.001, verts=bm.verts, edges=bm.edges)
    bevel(bm, r, seg, 25)
    return finish(bm, 'plate', mat)


def bar(mat, section, back, front, r=0.0015, seg=1, x=0.0, y=0.0):
    """A cross-section [(x, y), ...] drawn out along the gun."""
    bm = bmesh.new()
    a = [bm.verts.new(v(x + p, y + q, back)) for p, q in section]
    b = [bm.verts.new(v(x + p, y + q, front)) for p, q in section]
    n = len(section)
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[j], a[i], b[i], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bevel(bm, r, seg, 25)
    return finish(bm, 'bar', mat)


def dome(w, h, arch, steps=6):
    """A section with a flat bottom and a rounded top: w wide, h high in all, arch the height of the round part."""
    top = [(math.cos(i / steps * math.pi) * w / 2, h / 2 - arch + math.sin(i / steps * math.pi) * arch) for i in range(steps + 1)]
    return [(-w / 2, -h / 2), (w / 2, -h / 2), *top]


def loft(mat, rings, sides=20, power=2.6, cap=True, smooth=50.0, name='loft'):
    """A carved shape, like a stock: rings of (x, y, z, half width, half height, tilt), squarer the higher `power` is."""
    bm = bmesh.new()
    all_rings = []
    for x, y, z, hw, hh, tilt in rings:
        ring = []
        for i in range(sides):
            a = i / sides * TAU
            c, s = math.cos(a), math.sin(a)
            px = math.copysign(abs(c) ** (2 / power), c) * hw
            py = math.copysign(abs(s) ** (2 / power), s) * hh
            ring.append(bm.verts.new(v(x + px, y + py * math.cos(tilt), z + py * math.sin(tilt))))
        all_rings.append(ring)
    for a, b in zip(all_rings, all_rings[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap:
        bm.faces.new(all_rings[0])
        bm.faces.new(list(reversed(all_rings[-1])))
    return finish(bm, name, mat, smooth)


def wire(mat, points, rad, sides=10, closed=False, name='wire'):
    """A bent rod through points of the game, soft at the corners."""
    pts = [v(*p) for p in points]
    path = []
    n = len(pts)
    for i in range(n if closed else n - 1):
        p0, p1, p2, p3 = pts[(i - 1) % n if closed or i else 0], pts[i], pts[(i + 1) % n], pts[(i + 2) % n if closed or i + 2 < n else n - 1]
        for k in range(6):
            t = k / 6
            path.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not closed:
        path.append(pts[-1])
    bm = bmesh.new()
    rings, up = [], None
    for i, p in enumerate(path):
        a = path[(i - 1) % len(path)] if closed or i else p
        b = path[(i + 1) % len(path)] if closed or i + 1 < len(path) else p
        t = (b - a).normalized()
        if up is None:
            up = t.orthogonal().normalized()
        up = (up - t * up.dot(t)).normalized()
        side = t.cross(up)
        rings.append([bm.verts.new(p + (up * math.cos(j / sides * TAU) + side * math.sin(j / sides * TAU)) * rad) for j in range(sides)])
    pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
    for a, b in pairs:
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return finish(bm, name, mat, 60)


def cut(ob, *tools):
    """Takes the shape of `tools` out of `ob`."""
    for t in tools:
        m = ob.modifiers.new('cut', 'BOOLEAN')
        m.object, m.operation, m.solver = t, 'DIFFERENCE', 'EXACT'
        apply(ob)
        bpy.data.objects.remove(t, do_unlink=True)
    ob.data.set_sharp_from_angle(angle=math.radians(40))
    return ob


def apply(ob):
    dep = bpy.context.evaluated_depsgraph_get()
    dep.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dep), preserve_all_data_layers=True, depsgraph=dep)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)


def screw(x, y, z, rad=0.0032, side=1, mat='steel'):
    """The head of a screw on the side of the gun, with its slot."""
    ob = lathe(mat, [(0.0008, 0), (0.0008, rad), (-0.0004, rad * 0.86), (-0.0004, 0)], 0, 0, 16)
    slot = box('dark', rad * 0.42, rad * 3, 0.0012, 0, 0, -0.0004, 0, 0, random.uniform(0, 3), 0)
    ob = cut(ob, slot)
    ob.data.transform(Matrix.Translation(v(x, y, z)) @ turn(0, -side * math.pi / 2, 0))
    return ob


def join(name, *parts):
    """One object out of many, keeping each one's material."""
    obs = [p for p in flat(parts)]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    return ob


def flat(parts):
    for p in parts:
        if isinstance(p, (list, tuple)):
            yield from flat(p)
        elif p:
            yield p


def pivot(ob, x, y, z):
    """Moves the origin, which is what the part turns about in the game, without moving the shape."""
    p = v(x, y, z)
    ob.data.transform(Matrix.Translation(-p))
    ob.location = p
    return ob


def empty(name, x, y, z):
    ob = bpy.data.objects.new(name, None)
    ob.location = v(x, y, z)
    bpy.context.collection.objects.link(ob)
    return ob


# ---------------------------------------------------------------- hands
def glove(name, wrist, fingers, thumb, way, cuff=0.085, sleeve=0.42, faces=4900):
    """A hand in a work glove, laid around whatever it holds: every joint is given as a point of the game. See hand.py.

    fingers: index, middle, ring, little, each [knuckle, joint, joint, tip]. thumb: [base, joint, joint, tip].
    way: where the forearm goes from the wrist.
    """
    shape = Glove(wrist, fingers, thumb, way, cuff, name)
    points, squares = shape.net()
    # Its end is up the sleeve, where nobody sees it.
    squares = squares[((points - shape.wrist) @ shape.way < cuff - 0.010)[squares].all(1)]
    me = bpy.data.meshes.new(name)
    me.from_pydata([v(*p) for p in points], [], squares.tolist())
    hand = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(hand)
    me.materials.append(material('rubber'))
    tidy(hand, faces)
    me = hand.data
    # What the net has lost of the folds stays in the light on them: each corner looks the way the shape does there.
    turn, at = np.array([v(*e) for e in np.eye(3)]), np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', at)
    at = at.reshape(-1, 3) @ turn.T
    me.attributes.new('looks', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', (shape.normals(at) @ turn).ravel())
    note(hand, curve=shape.curve(at), work=shape.work(at, shape.normals(at)), up=(at - shape.wrist) @ shape.way, skin=np.ones(len(at)))
    way = Vector(way).normalized()
    # The rolled hems of the cuff.
    hems = [ring_at(Vector(wrist) + way * (cuff - at), way, 0.0385 - 0.0157 * at / (cuff - 0.024) + 0.0004, 0.0016, 'rubber', 24, 4) for at in (0.026, 0.034, 0.042)]
    return join(name, hand, *hems, arm(name + ' sleeve', Vector(wrist) + way * (cuff - 0.02), way, sleeve))


def note(ob, **what):
    """Numbers for each corner of a hand or a sleeve, which its colours are made from. They go before it is written."""
    for name, x in what.items():
        ob.data.attributes.new(name, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(x, np.float32))


def looking(ob):
    """Gives the corners of a hand their own directions. The last thing before it is written: everything else would throw them away."""
    me = ob.data
    n, now, whose = np.empty(len(me.vertices) * 3), np.empty(len(me.loops) * 3), np.empty(len(me.loops), int)
    me.attributes['looks'].data.foreach_get('vector', n)
    me.corner_normals.foreach_get('vector', now)
    me.loops.foreach_get('vertex_index', whose)
    n, now = n.reshape(-1, 3)[whose], now.reshape(-1, 3)
    # The hems and the sleeve have none of their own and keep what they had.
    me.normals_split_custom_set(np.where(np.abs(n).sum(1, keepdims=True) > 0.5, n, now).tolist())
    for name in ('looks', 'curve', 'work', 'up', 'skin', 'seed'):
        if name in me.attributes:
            me.attributes.remove(me.attributes[name])


def frame_of(way):
    d = v(*way).normalized()
    a = d.orthogonal().normalized()
    return d, a, d.cross(a)


def ring_at(centre, way, rad, thick, mat, n=24, m=5):
    d, a, b = frame_of(way)
    c = v(*centre)
    bm = bmesh.new()
    rows = []
    for i in range(n):
        t = i / n * TAU
        o = a * math.cos(t) + b * math.sin(t)
        rows.append([bm.verts.new(c + o * (rad + math.cos(j / m * TAU) * thick) + d * math.sin(j / m * TAU) * thick * 1.3) for j in range(m)])
    for i in range(n):
        for j in range(m):
            bm.faces.new((rows[i][j], rows[(i + 1) % n][j], rows[(i + 1) % n][(j + 1) % m], rows[i][(j + 1) % m]))
    return finish(bm, 'rim', mat, 180)


def arm(name, start, way, long):
    """The sleeve of an oilskin, folded where the arm bends."""
    d, a, b = frame_of(way)
    c = v(*start)
    bm = bmesh.new()
    n, rows = 28, []
    rnd = random.Random(name)
    folds = [(rnd.uniform(0.03, long), rnd.uniform(0, TAU), rnd.uniform(0.004, 0.0085), rnd.uniform(0.008, 0.018), rnd.uniform(-0.03, 0.03)) for _ in range(24)]
    # Close together at the opening, which one sees, and far apart towards the elbow.
    steps = 26
    for i in range(steps + 1):
        t = (i / steps) ** 1.5 * long
        base = 0.047 + 0.016 * min(1, t / 0.12)
        row = []
        for j in range(n):
            w = j / n * TAU
            r = base
            for at, side, deep, wide, slant in folds:
                along = t - at - slant * math.sin(w - side)
                r += deep * math.exp(-(along / wide) ** 2) * (0.35 + 0.65 * max(0, math.cos(w - side)))
            row.append(bm.verts.new(c + d * t + (a * math.cos(w) + b * math.sin(w)) * r))
        rows.append(row)
    for p, q in zip(rows, rows[1:]):
        for j in range(n):
            k = (j + 1) % n
            bm.faces.new((p[j], p[k], q[k], q[j]))
    # Turned in at the opening, so that it has a thickness.
    inner = [bm.verts.new(c + d * 0.02 + (x.co - c) * 0.84) for x in rows[0]]
    for j in range(n):
        k = (j + 1) % n
        bm.faces.new((inner[j], inner[k], rows[0][k], rows[0][j]))
    ob = finish(bm, name, 'oilskin', 70)
    # How far from the opening, and how high on a fold.
    at = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get('co', at)
    q = at.reshape(-1, 3) - np.array(c)
    up = q @ np.array(d)
    note(ob, up=up, curve=(np.linalg.norm(q - np.outer(up, np.array(d)), axis=1) - 0.047 - 0.016 * np.clip(up / 0.12, 0, 1)) / 0.006)
    return ob


def tidy(ob, faces):
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if n > faces:
        ob.modifiers.new('less', 'DECIMATE').ratio = faces / n
        apply(ob)
    for p in ob.data.polygons:
        p.use_smooth = True


# ---------------------------------------------------------------- materials
MATS = {}


def material(name):
    if name not in MATS or MATS[name].name not in bpy.data.materials:
        MATS[name] = (OLD.get(name, PAINTS[name]) if STORY else PAINTS[name])(name)
    return MATS[name]


class Nodes:
    """Short words for a node tree, so that a material reads like a formula."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.t.nodes.clear()
        self.at = self.add('ShaderNodeTexCoord').outputs['Object']

    def add(self, kind, **kw):
        n = self.t.nodes.new(kind)
        for k, x in kw.items():
            setattr(n, k, x)
        return n

    def put(self, socket, x):
        if hasattr(x, 'is_output'):
            self.t.links.new(x, socket)
        elif isinstance(x, tuple) and socket.type == 'RGBA' and len(x) == 3:
            socket.default_value = (*x, 1)
        else:
            socket.default_value = x

    def math(self, op, a, b=0.0, c=None, clamp=False):
        n = self.add('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.put(n.inputs[0], a)
        self.put(n.inputs[1], b)
        if c is not None:
            self.put(n.inputs[2], c)
        return n.outputs[0]

    def mul(self, a, b): return self.math('MULTIPLY', a, b)
    def sum(self, a, b): return self.math('ADD', a, b)
    def sub(self, a, b): return self.math('SUBTRACT', a, b)
    def top(self, a, b): return self.math('MAXIMUM', a, b)

    def fit(self, x, a, b, to_a=0.0, to_b=1.0):
        n = self.add('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        for i, y in enumerate((x, a, b, to_a, to_b)):
            self.put(n.inputs[i], y)
        return n.outputs[0]

    def stretch(self, x, y, z, turn=(0, 0, 0)):
        """Coordinates of the game: across, up, along."""
        n = self.add('ShaderNodeMapping')
        self.put(n.inputs['Vector'], self.at)
        n.inputs['Scale'].default_value = (x, z, y)
        n.inputs['Rotation'].default_value = turn
        return n.outputs[0]

    def noise(self, scale, detail=4.0, rough=0.55, where=None, warp=0.0):
        n = self.add('ShaderNodeTexNoise')
        self.put(n.inputs['Vector'], where or self.at)
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value, n.inputs['Distortion'].default_value = scale, detail, rough, warp
        return n.outputs['Fac'] if 'Fac' in n.outputs else n.outputs[0]

    def mix(self, f, a, b):
        n = self.add('ShaderNodeMix', data_type='RGBA')
        self.put(n.inputs['Factor'], f)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return n.outputs[2]

    def edge(self, radius=0.0022, low=0.02, high=0.22):
        """1 where the surface turns sharply outwards or inwards, from how far a rounded normal leans away from the real one."""
        b = self.add('ShaderNodeBevel', samples=6)
        b.inputs['Radius'].default_value = radius
        g = self.add('ShaderNodeNewGeometry')
        d = self.add('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        self.put(d.inputs[0], b.outputs[0])
        self.put(d.inputs[1], g.outputs['Normal'])
        return self.fit(self.sub(1.0, d.outputs['Value']), low * 0.5, high * 0.5)

    def hollow(self, distance=0.012, alone=True):
        # Only the part itself: a magazine must not stay black when it leaves the gun.
        n = self.add('ShaderNodeAmbientOcclusion', samples=8, only_local=alone)
        n.inputs['Distance'].default_value = distance
        return self.sub(1.0, n.outputs['AO'])

    def scratches(self, scale=60.0, along=(1, 1, 14), width=0.03, turn=(0, 0, 0)):
        n = self.noise(scale, 2.0, 0.5, self.stretch(*along, turn))
        return self.sub(1.0, self.fit(self.math('ABSOLUTE', self.sub(n, 0.5)), 0.0, width))

    # -- for a gun with a story
    def vec(self, op, a, b=None, out=0, scale=None):
        n = self.add('ShaderNodeVectorMath', operation=op)
        self.put(n.inputs[0], a)
        if b is not None:
            self.put(n.inputs[1], b)
        if scale is not None:
            self.put(n.inputs['Scale'], scale)
        return n.outputs[out]

    def line(self, a, b):
        """How far away the line from a to b is, and how far along it, in metres."""
        a, b = v(*a), v(*b)
        long = max((b - a).length, 1e-6)
        way = (b - a) / long
        if not hasattr(self, 'pos'):
            self.pos = self.add('ShaderNodeNewGeometry').outputs['Position']
        off = self.vec('SUBTRACT', self.pos, tuple(a))
        along = self.math('MINIMUM', self.top(self.vec('DOT_PRODUCT', off, tuple(way), 1), 0.0), long)
        return self.vec('LENGTH', self.vec('SUBTRACT', off, self.vec('SCALE', tuple(way), scale=along)), out=1), along

    def near(self, what, ragged):
        """1 along the lines of the story, with a ragged rim."""
        f = 0.0
        for a, b, r in STORY[what]:
            one = self.fit(self.sum(self.line(a, b)[0], self.mul(self.sub(ragged, 0.5), r * 1.3)), r * 1.15, r * 0.45)
            f = self.top(f, one) if f else one
        return f

    def welds(self):
        """Its height, and the burnt metal around it."""
        up, burnt = 0.0, 0.0
        for a, b in STORY['seams']:
            d, along = self.line(a, b)
            # Laid on in drops, each a little over the one before.
            drop = self.math('ABSOLUTE', self.math('SINE', self.sum(self.mul(along, math.pi / 0.0034), self.mul(d, 420.0))))
            bead = self.mul(self.math('SQRT', self.top(self.sub(1.0, self.mul(d, 1 / 0.0026)), 0.0)), self.sum(0.62, self.mul(drop, 0.38)))
            up, burnt = self.top(up, bead), self.top(burnt, self.fit(d, 0.011, 0.002))
        return up, burnt

    def marks(self, kind):
        f = 0.0
        for text, how, at, along, up, high in STORY['marks']:
            if how != kind:
                continue
            img, wide = lettering(text, how == 'stencil')
            along, up = v(*along).normalized(), v(*up).normalized()
            self.line((0, 0, 0), (0, 0, 1))
            off = self.vec('SUBTRACT', self.pos, tuple(v(*at)))
            uv = self.add('ShaderNodeCombineXYZ')
            for i, (way, size) in enumerate(((along, high * wide), (up, high * 8 / 6))):
                self.put(uv.inputs[i], self.sum(self.vec('DOT_PRODUCT', off, tuple(way / size), 1), 0.5))
            n = self.add('ShaderNodeTexImage', image=img, extension='CLIP', interpolation='Linear')
            self.put(n.inputs[0], uv.outputs[0])
            g = self.add('ShaderNodeNewGeometry')
            faces = self.fit(self.vec('DOT_PRODUCT', g.outputs['Normal'], tuple(along.cross(up)), 1), 0.35, 0.6)
            here = self.fit(self.math('ABSOLUTE', self.vec('DOT_PRODUCT', off, tuple(along.cross(up)), 1)), 0.012, 0.009)
            one = self.mul(self.mul(n.outputs['Color'], faces), here)
            f = self.top(f, one) if f else one
        return f

    def upward(self):
        return self.vec('DOT_PRODUCT', self.add('ShaderNodeNewGeometry').outputs['Normal'], (0, 0, 1), 1)

    def done(self, color, rough, metal, height=None, deep=0.0004, rounded=0.0011):
        # Two more outputs for the bake: the colour, and occlusion, roughness and metalness packed the way glTF wants them.
        shut = self.sub(1.0, self.mul(self.hollow(0.03), 0.85))
        pack = self.add('ShaderNodeCombineColor')
        for socket, x in zip(pack.inputs, (shut, self.math('MAXIMUM', rough, 0.05), metal)):
            self.put(socket, x)
        for name, x in (('color', color), ('pack', pack.outputs[0])):
            e = self.add('ShaderNodeEmission', name=name)
            self.put(e.inputs[0], x)
        b = self.add('ShaderNodeBsdfPrincipled', name='all')
        self.put(b.inputs['Base Color'], color)
        self.put(b.inputs['Roughness'], rough)
        self.put(b.inputs['Metallic'], metal)
        normal = None
        if rounded:
            e = self.add('ShaderNodeBevel', samples=8)
            e.inputs['Radius'].default_value = rounded
            normal = e.outputs[0]
        if height is not None:
            n = self.add('ShaderNodeBump')
            n.inputs['Distance'].default_value = deep
            n.inputs['Strength'].default_value = 1.0
            self.put(n.inputs['Height'], height)
            if normal:
                self.put(n.inputs['Normal'], normal)
            normal = n.outputs[0]
        if normal:
            self.put(b.inputs['Normal'], normal)
        self.t.links.new(b.outputs[0], self.add('ShaderNodeOutputMaterial', name='out').inputs[0])
        self.add('ShaderNodeTexImage', name='target')
        return self.mat


# Letters from strokes, in a field 4 wide and 6 high: no font, and nobody's hand but ours.
LETTERS = {
    '0': '01 10 30 41 45 36 16 05 01', '1': '04 26 20/10 30', '2': '05 16 36 45 44 00 40', '3': '05 16 36 45 44 33 13/33 42 41 30 10 01', '4': '30 36 02 42', '5': '46 06 03 33 42 41 30 10 01', '6': '45 36 16 05 01 10 30 41 42 33 03',
    '7': '06 46 10', '8': '13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33', '9': '01 10 30 41 45 36 16 05 04 13 43', 'A': '00 04 26 44 40/02 42', 'B': '00 06 36 45 44 33 03/33 42 41 30 00', 'C': '45 36 16 05 01 10 30 41', 'D': '00 06 26 44 42 20 00',
    'E': '46 06 00 40/03 33', 'F': '46 06 00/03 33', 'G': '45 36 16 05 01 10 30 41 43 23', 'H': '00 06/40 46/03 43', 'I': '20 26', 'K': '00 06/46 03 40', 'L': '06 00 40', 'M': '00 06 23 46 40', 'N': '00 06 40 46', 'O': '01 10 30 41 45 36 16 05 01',
    'P': '00 06 36 45 44 33 03', 'R': '00 06 36 45 44 33 03/23 40', 'S': '45 36 16 05 04 13 33 42 41 30 10 01', 'T': '06 46/26 20', 'U': '06 01 10 30 41 46', 'V': '06 20 46', 'W': '06 10 24 30 46', 'X': '00 46/06 40', 'Y': '06 23 46/23 20', '-': '13 33', '.': '20 20', ' ': '',
}


def lettering(text, stencil, dots=20):
    """A picture of a line of text, and how wide it is for a letter one high. A stencil has bridges."""
    many = len(text)
    w, h = (many * 6 + 1) * dots, 8 * dots
    y, x = (np.mgrid[0:h, 0:w] + 0.5) / dots - 1
    ink = np.zeros((h, w))
    for i, c in enumerate(text):
        near = np.full((h, w), 9.0)
        for stroke in LETTERS[c].split('/') if LETTERS[c] else []:
            p = [(int(q[0]) + i * 6 + 0.5, int(q[1])) for q in stroke.split()]
            for (ax, ay), (bx, by) in zip(p, p[1:]):
                dx, dy = bx - ax, by - ay
                t = np.clip(((x - ax) * dx + (y - ay) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
                near = np.minimum(near, np.hypot(x - ax - t * dx, y - ay - t * dy))
        one = np.clip(((0.52 if stencil else 0.42) - near) * 6 + 0.5, 0, 1)
        if stencil and c in '0689ABDOPR4':
            one *= np.clip((np.abs(x - i * 6 - 2.5) - 0.28) * 8 + 0.5, 0, 1)
        ink = np.maximum(ink, one)
    img = bpy.data.images.new(text, w, h, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = ink[..., None]
    img.pixels.foreach_set(px.ravel())
    img.update()
    img.pack()
    return img, w / dots / 6


def steel(name, base=(0.066, 0.072, 0.077), bright=(0.42, 0.42, 0.40), rust=0.45, rough=0.36):
    """Blued steel that has been carried for years next to the sea: bright on its edges, brown in its corners."""
    n = Nodes(name)
    cloud, fine = n.noise(38, 6, 0.65), n.noise(420, 3, 0.6)
    wear = n.fit(n.sum(n.edge(), n.mul(n.sub(cloud, 0.5), 1.1)), 0.42, 0.85)
    lines = n.mul(n.scratches(26, (1, 1, 9), 0.012), n.fit(cloud, 0.48, 0.7))
    worn = n.math('MAXIMUM', wear, n.mul(lines, 0.55), clamp=True)
    pits = n.fit(n.sum(n.noise(95, 8, 0.72), n.mul(n.hollow(), 0.32)), 0.66 - rust * 0.12, 0.8 - rust * 0.12)
    color = n.mix(worn, n.mix(cloud, base, tuple(c * 1.7 for c in base)), bright)
    color = n.mix(n.mul(pits, 0.85), color, n.mix(fine, (0.07, 0.026, 0.011), (0.19, 0.075, 0.028)))
    r = n.sum(n.sum(rough, n.mul(n.sub(cloud, 0.5), 0.3)), n.mul(n.sub(fine, 0.5), 0.12))
    r = n.sum(n.math('SUBTRACT', r, n.mul(worn, 0.08)), n.mul(pits, 0.4))
    return n.done(color, n.math('MINIMUM', r, 0.92), n.sub(1.0, n.mul(pits, 0.85)), n.sum(n.mul(fine, 0.18), n.sum(n.mul(pits, -0.8), n.mul(lines, -0.4))), 0.00022)


def paint(name, base, under=(0.33, 0.33, 0.31), rough=0.46):
    """Paint on steel, chipped along the edges, dull and a little greasy where hands go."""
    n = Nodes(name)
    cloud, fine = n.noise(30, 6, 0.65), n.noise(300, 4, 0.6)
    spots = n.sum(n.mul(n.sub(n.noise(75, 7, 0.7), 0.5), 1.7), n.mul(n.sub(n.noise(14, 3, 0.5), 0.5), 0.9))
    loose = n.sum(n.edge(0.0030, 0.01, 0.16), spots)
    chips = n.math('MAXIMUM', n.fit(loose, 0.40, 0.46), n.mul(n.scratches(22, (1, 1, 8), 0.006), n.fit(cloud, 0.5, 0.62)))
    dirt = n.fit(n.sum(n.mul(n.hollow(0.016), 0.8), n.mul(cloud, 0.55)), 0.35, 0.95)
    rim = n.math('SUBTRACT', n.fit(loose, 0.27, 0.40), chips, clamp=True)
    color = n.mix(n.mul(cloud, 0.8), base, tuple(c * 0.5 for c in base))
    color = n.mix(n.mul(dirt, 0.75), color, (0.018, 0.015, 0.011))
    color = n.mix(n.mul(rim, 0.7), color, (0.12, 0.05, 0.02))
    color = n.mix(chips, color, n.mix(fine, under, (0.15, 0.12, 0.1)))
    r = n.sum(n.sum(rough, n.mul(n.sub(cloud, 0.5), 0.35)), n.mul(dirt, 0.15))
    return n.done(color, n.sum(n.mul(r, n.sub(1.0, chips)), n.mul(chips, 0.36)), chips, n.sum(n.mul(chips, -1.0), n.mul(fine, 0.12)), 0.0003)


def wood(name, dark=(0.022, 0.009, 0.004), light=(0.125, 0.048, 0.018)):
    """Oiled walnut, wet: the grain runs along the gun, bleached on the edges and black in the corners."""
    n = Nodes(name)
    where = n.stretch(1, 1, 0.09)
    big, ring = n.noise(26, 4, 0.55, where, 1.6), n.noise(140, 5, 0.6, where, 0.4)
    pores = n.fit(n.noise(520, 2, 0.5, n.stretch(1, 1, 0.045)), 0.56, 0.72)
    cloud = n.noise(22, 5, 0.6)
    grain = n.sum(n.mul(big, 0.65), n.mul(ring, 0.4))
    wear = n.fit(n.sum(n.edge(0.003), n.mul(n.sub(cloud, 0.5), 1.2)), 0.5, 1.0)
    color = n.mix(n.fit(grain, 0.36, 0.68), dark, light)
    color = n.mix(n.mul(pores, 0.7), color, (0.01, 0.005, 0.003))
    color = n.mix(n.mul(wear, 0.55), color, (0.28, 0.15, 0.075))
    color = n.mix(n.fit(n.hollow(0.014), 0.25, 0.9), color, (0.008, 0.005, 0.004))
    # Wet in patches: smooth where the water stands.
    wet = n.fit(n.noise(17, 4, 0.55), 0.42, 0.62)
    r = n.sum(n.sum(0.52, n.mul(pores, 0.25)), n.sum(n.mul(wet, -0.3), n.mul(wear, 0.16)))
    dents = n.fit(n.noise(48, 3, 0.5), 0.6, 0.75)
    return n.done(color, r, 0.0, n.sum(n.sum(n.mul(pores, -0.6), n.mul(ring, 0.22)), n.mul(dents, -0.9)), 0.00035, 0.0016)


def brass(name):
    n = Nodes(name)
    cloud, fine = n.noise(45, 6, 0.65), n.noise(350, 3, 0.6)
    shine = n.fit(n.sum(n.edge(), n.mul(n.sub(cloud, 0.5), 1.2)), 0.35, 0.8)
    tarnish = n.fit(n.sum(n.mul(n.hollow(), 0.6), n.noise(70, 7, 0.7)), 0.55, 0.8)
    color = n.mix(shine, (0.24, 0.135, 0.042), (0.62, 0.41, 0.15))
    color = n.mix(n.mul(tarnish, 0.75), color, (0.045, 0.05, 0.03))
    return n.done(color, n.sum(n.sum(0.33, n.mul(tarnish, 0.35)), n.mul(n.sub(fine, 0.5), 0.15)), n.sub(1.0, n.mul(tarnish, 0.5)), n.mul(fine, 0.3), 0.00015)


def mine(n):
    """What note() wrote, and a place in the noise that no other hand has: left and right are not the same pair."""
    of = lambda name: n.add('ShaderNodeAttribute', attribute_name=name).outputs['Fac']
    push, there = n.add('ShaderNodeCombineXYZ'), n.add('ShaderNodeVectorMath', operation='ADD')
    for socket, by in zip(push.inputs, (7.0, 11.0, 5.0)):
        n.put(socket, n.mul(of('seed'), by))
    n.put(there.inputs[0], n.at)
    n.put(there.inputs[1], push.outputs[0])
    return of, there.outputs[0]


def rubber(name):
    """The blue gloves everybody on the packing floor has, years later: washed out, pale over the knuckles, black with oil where they hold, a stain
    of rust, a line of dried salt over the wrist. The rolled hems have the colour of raw rubber. The grain is a tile."""
    n = Nodes(name)
    of, at = mine(n)
    curve, work, up = of('curve'), of('work'), of('up')
    fine = n.noise(95, 5, 0.7, at)
    color = n.mix(n.fit(n.noise(17, 4, 0.55, at), 0.40, 0.66), (0.012, 0.054, 0.094), (0.050, 0.086, 0.103))
    color = n.mix(n.mul(n.fit(curve, 0.60, 1.15), n.fit(fine, 0.36, 0.64, 0.0, 0.8)), color, (0.128, 0.160, 0.163))
    rust = n.mul(n.fit(n.noise(30, 6, 0.65, at, 0.6), 0.52, 0.66), n.fit(n.sum(work, n.mul(n.hollow(0.02, False), 0.6)), 0.15, 0.7))
    color = n.mix(n.mul(rust, 0.8), color, (0.115, 0.046, 0.018))
    grime = n.top(n.mul(n.fit(n.sum(work, n.mul(n.sub(fine, 0.5), 1.3)), 0.30, 0.95), 0.80), n.mul(n.fit(n.noise(42, 6, 0.75, at), 0.54, 0.70), 0.30))
    crease = n.top(n.fit(n.sub(0.0, curve), -0.02, 0.60), n.mul(n.hollow(0.010), 0.8))
    color = n.mix(n.math('MINIMUM', n.sum(grime, n.mul(crease, 0.55)), 0.90), color, (0.015, 0.013, 0.011))
    # Where the water stood last: it wanders up and down, and is gone in places.
    line = n.math('ABSOLUTE', n.sub(up, n.sum(0.004, n.mul(n.noise(26, 3, 0.5, at), 0.028))))
    color = n.mix(n.mul(n.sub(1.0, n.fit(line, 0.0010, 0.0055)), n.mul(n.fit(fine, 0.36, 0.60), 0.62)), color, (0.270, 0.280, 0.260))
    raw = n.mix(n.fit(fine, 0.35, 0.65), (0.060, 0.044, 0.026), (0.185, 0.145, 0.090))
    color = n.mix(of('skin'), raw, color)
    color = n.mix(n.fit(n.hollow(0.03, False), 0.35, 1.0), color, (0.004, 0.005, 0.006))
    return n.done(color, 0.55, 0.0, None, 0.0, 0.0)


def oilskin(name):
    """The sleeve of the coat: tarred cloth, black with water from the opening on, bleached on its folds and dark between them."""
    n = Nodes(name)
    of, at = mine(n)
    cloud, fine = n.noise(16, 5, 0.6, at), n.noise(60, 6, 0.7, at)
    color = n.mix(cloud, (0.036, 0.042, 0.030), (0.082, 0.086, 0.056))
    color = n.mix(n.mul(n.fit(of('curve'), 0.25, 1.1), n.fit(fine, 0.36, 0.62)), color, (0.150, 0.146, 0.104))
    color = n.mix(n.mul(n.sub(1.0, n.fit(n.sum(of('up'), n.mul(n.sub(cloud, 0.5), 0.10)), 0.012, 0.085)), 0.68), color, (0.013, 0.014, 0.012))
    color = n.mix(n.fit(n.hollow(0.025, False), 0.2, 0.95), color, (0.008, 0.009, 0.007))
    return n.done(color, 0.6, 0.0, None, 0.0, 0.0)


def rope(name):
    """Tarred net twine."""
    n = Nodes(name)
    lay = n.noise(330, 3, 0.6, n.stretch(1, 1, 2.2, (0.0, 0.6, 0.0)))
    cloud = n.noise(40, 5, 0.6)
    color = n.mix(lay, (0.07, 0.043, 0.02), (0.27, 0.18, 0.09))
    color = n.mix(n.fit(n.sum(n.mul(n.hollow(0.004), 0.8), n.mul(cloud, 0.4)), 0.35, 0.9), color, (0.014, 0.01, 0.007))
    return n.done(color, n.sum(0.8, n.mul(cloud, -0.15)), 0.0, lay, 0.0006, 0.0)


def pad(name):
    """Black rubber, gone grey."""
    n = Nodes(name)
    cloud, fine = n.noise(45, 6, 0.65), n.noise(600, 2, 0.5)
    color = n.mix(cloud, (0.012, 0.012, 0.012), (0.04, 0.038, 0.035))
    return n.done(n.mix(n.mul(n.edge(), 0.5), color, (0.09, 0.085, 0.078)), n.sum(0.62, n.mul(cloud, 0.2)), 0.0, fine, 0.0002)


# ---------------------------------------------------------------- the same after sixty years by the sea. Heights in millimetres
RUST = (0.055, 0.018, 0.007), (0.20, 0.070, 0.022)


def old_paint(name, base, bleached, primer=(0.120, 0.026, 0.012), letters=(0.42, 0.39, 0.30)):
    """Paint, primer and steel. It goes where hands are, rust creeps in from there, and what nobody touches turns dull and salty."""
    n = Nodes(name)
    big, cloud, small, fine = n.noise(9, 3, 0.5), n.noise(32, 6, 0.65), n.noise(110, 6, 0.7), n.noise(420, 3, 0.6)
    rub, oil = n.near('rub', cloud), n.near('oil', cloud)
    bead, burnt = n.welds()
    stamp, stencil = n.marks('stamp'), n.marks('stencil')
    corner = n.hollow(0.014)
    # How little holds the paint: edges, hands, and spots where it came off by itself.
    loose = n.sum(n.mul(n.edge(0.0034, 0.01, 0.16), 0.62), n.sum(n.mul(n.sub(small, 0.5), 2.2), n.mul(n.sub(cloud, 0.5), 1.25)))
    loose = n.sum(loose, n.sum(n.mul(rub, 0.46), n.mul(bead, 0.12)))
    nicks = n.mul(n.scratches(19, (1, 1, 7), 0.010), n.fit(cloud, 0.47, 0.6))
    bare = n.math('MAXIMUM', n.fit(loose, 0.54, 0.60), n.mul(nicks, 0.9), clamp=True)
    under = n.math('MAXIMUM', n.fit(loose, 0.40, 0.45), bare, clamp=True)
    # Rust sits in corners and around the bare spots, and water has drawn it downwards.
    runs = n.fit(n.noise(52, 4, 0.6, n.stretch(1, 0.09, 1)), 0.50, 0.70)
    halo = n.mul(n.fit(loose, 0.16, 0.42), n.sum(0.35, n.mul(runs, 0.75)))
    rust = n.math('MAXIMUM', n.fit(n.sum(n.mul(corner, 0.75), n.mul(small, 0.8)), 0.62, 0.92), n.mul(halo, n.fit(cloud, 0.40, 0.62)), clamp=True)
    rust = n.mul(rust, n.sub(1.0, n.mul(n.math('MAXIMUM', rub, oil), 0.9)))
    pits = n.mul(n.fit(small, 0.50, 0.66), n.sub(1.0, n.mul(rub, 0.85)))
    salt = n.mul(n.mul(n.fit(n.sum(n.mul(big, 0.7), n.mul(small, 0.45)), 0.54, 0.74), n.fit(fine, 0.30, 0.62)), n.sub(1.0, n.math('MAXIMUM', rub, oil)))
    color = n.mix(n.fit(n.sum(big, n.mul(n.upward(), 0.10)), 0.36, 0.68), base, bleached)
    color = n.mix(n.mul(n.fit(cloud, 0.35, 0.70), 0.70), color, tuple(c * 0.45 for c in base))
    color = n.mix(n.mul(stencil, n.fit(n.sum(small, n.mul(rub, -0.3)), 0.34, 0.48)), color, letters)
    color = n.mix(n.mul(runs, 0.40), color, tuple(c * 0.35 for c in base))
    color = n.mix(n.mul(salt, 0.24), color, (0.24, 0.25, 0.22))
    color = n.mix(n.math('MAXIMUM', n.fit(n.sum(corner, n.mul(n.sub(small, 0.5), 0.5)), 0.14, 0.62), n.mul(stamp, 0.85)), color, (0.012, 0.010, 0.008))
    color = n.mix(n.mul(burnt, 0.45), color, (0.03, 0.022, 0.018))
    color = n.mix(under, color, n.mix(fine, primer, tuple(c * 0.55 for c in primer)))
    metal = n.mix(rub, n.mix(cloud, (0.10, 0.097, 0.092), (0.21, 0.205, 0.195)), (0.36, 0.352, 0.335))
    color = n.mix(bare, color, n.mix(n.mul(pits, 0.8), metal, n.mix(fine, *RUST)))
    color = n.mix(n.mul(rust, 0.85), color, n.mix(small, *RUST))
    color = n.mix(n.mul(oil, 0.72), color, (0.014, 0.011, 0.008))
    shiny = n.mul(bare, n.sub(1.0, n.math('MAXIMUM', n.mul(pits, 0.8), rust)))
    r = n.sum(n.fit(big, 0.35, 0.65, 0.46, 0.66), n.mul(n.sub(small, 0.5), 0.35))
    r = n.sum(n.sum(r, n.mul(salt, 0.22)), n.mul(rust, 0.25))
    r = n.sum(n.mul(r, n.sub(1.0, n.mul(rub, 0.42))), 0.0)
    r = n.sum(n.mul(r, n.sub(1.0, shiny)), n.mul(shiny, n.fit(rub, 0.0, 1.0, 0.36, 0.22)))
    r = n.sum(n.mul(r, n.sub(1.0, n.mul(oil, 0.9))), n.mul(oil, 0.17))
    high = n.sum(n.sum(n.mul(under, -0.10), n.mul(bare, -0.16)), n.sum(n.mul(rust, n.mul(n.sub(fine, 0.4), 0.30)), n.mul(cloud, 0.12)))
    high = n.sum(high, n.sum(n.mul(bead, 1.3), n.mul(stamp, -0.45)))
    return n.done(color, n.math('MINIMUM', n.top(r, 0.14), 0.95), shiny, high, 0.001)


def old_steel(name, base=(0.052, 0.056, 0.060), grey=(0.150, 0.148, 0.140), bright=(0.42, 0.41, 0.39), rough=0.42, rusty=1.0):
    """Blued once. Grey where the blue is gone, bright where it is used, brown in the corners."""
    n = Nodes(name)
    big, cloud, small, fine = n.noise(12, 3, 0.5), n.noise(38, 6, 0.65), n.noise(120, 6, 0.7), n.noise(420, 3, 0.6)
    rub, oil, stamp = n.near('rub', cloud), n.near('oil', cloud), n.marks('stamp')
    corner = n.hollow(0.012)
    wear = n.sum(n.mul(n.edge(0.0026, 0.02, 0.2), 0.75), n.sum(n.mul(rub, 0.40), n.mul(n.sub(cloud, 0.5), 1.2)))
    gone, shiny = n.fit(n.sum(wear, n.mul(n.sub(big, 0.5), 0.9)), 0.10, 0.52), n.fit(wear, 0.42, 0.80)
    hairs = n.mul(n.scratches(24, (1, 1, 8), 0.016), n.fit(cloud, 0.45, 0.62))
    shiny = n.math('MAXIMUM', shiny, n.mul(hairs, 0.55), clamp=True)
    rust = n.fit(n.sum(n.sum(n.mul(corner, 0.42), n.mul(small, 0.95)), n.mul(n.sub(cloud, 0.5), 0.5)), 0.70 - 0.08 * rusty, 0.86 - 0.08 * rusty)
    rust = n.mul(rust, n.sub(1.0, n.mul(n.math('MAXIMUM', rub, oil), 0.92)))
    color = n.mix(gone, n.mix(small, base, tuple(c * 1.5 for c in base)), grey)
    color = n.mix(shiny, color, bright)
    color = n.mix(n.math('MAXIMUM', n.fit(corner, 0.35, 0.95), stamp), color, (0.012, 0.010, 0.009))
    color = n.mix(n.mul(rust, 0.9), color, n.mix(fine, *RUST))
    color = n.mix(n.mul(oil, 0.55), color, (0.022, 0.019, 0.015))
    r = n.sum(n.sum(n.fit(big, 0.35, 0.65, rough - 0.08, rough + 0.14), n.mul(n.sub(small, 0.5), 0.30)), n.mul(gone, 0.08))
    r = n.sum(n.sum(n.mul(r, n.sub(1.0, n.mul(rub, 0.40))), n.mul(shiny, -0.06)), n.mul(rust, 0.42))
    r = n.sum(n.mul(r, n.sub(1.0, n.mul(oil, 0.8))), n.mul(oil, 0.15))
    high = n.sum(n.sum(n.mul(rust, n.sum(-0.10, n.mul(fine, 0.12))), n.mul(hairs, -0.05)), n.sum(n.mul(cloud, 0.10), n.mul(stamp, -0.40)))
    return n.done(color, n.math('MINIMUM', n.top(r, 0.13), 0.95), n.sub(1.0, n.mul(rust, 0.9)), high, 0.001)


def old_wood(name, dark=(0.030, 0.013, 0.006), light=(0.150, 0.066, 0.028)):
    """Dark and smooth from hands where it is held. Grey, open and dented where it is not."""
    n = Nodes(name)
    where = n.stretch(1, 1, 0.09)
    big, ring = n.noise(26, 4, 0.55, where, 1.6), n.noise(140, 5, 0.6, where, 0.4)
    pores = n.fit(n.noise(420, 2, 0.5, n.stretch(1, 1, 0.045)), 0.54, 0.70)
    cloud, small = n.noise(22, 5, 0.6), n.noise(90, 5, 0.65)
    rub, oil = n.near('rub', cloud), n.near('oil', cloud)
    edge = n.fit(n.sum(n.edge(0.004), n.mul(n.sub(cloud, 0.5), 1.3)), 0.45, 0.95)
    dry = n.mul(n.fit(n.noise(13, 4, 0.55), 0.42, 0.62), n.sub(1.0, rub))
    dents = n.fit(n.noise(56, 3, 0.5), 0.60, 0.72)
    split = n.mul(n.fit(n.math('ABSOLUTE', n.sub(n.noise(30, 3, 0.5, n.stretch(1, 1, 0.05)), 0.5)), 0.010, 0.0), n.fit(cloud, 0.48, 0.60))
    color = n.mix(n.fit(n.sum(n.mul(big, 0.65), n.mul(ring, 0.4)), 0.36, 0.68), dark, light)
    color = n.mix(n.mul(dry, 0.55), color, n.mix(ring, (0.085, 0.070, 0.055), (0.200, 0.170, 0.130)))
    color = n.mix(n.mul(rub, 0.60), color, (0.030, 0.013, 0.007))
    color = n.mix(n.mul(edge, 0.45), color, (0.25, 0.145, 0.080))
    color = n.mix(n.math('MAXIMUM', n.mul(pores, 0.6), split), color, (0.008, 0.005, 0.003))
    color = n.mix(n.math('MAXIMUM', n.fit(n.hollow(0.014), 0.25, 0.9), n.mul(oil, 0.7)), color, (0.008, 0.005, 0.004))
    r = n.sum(n.sum(0.56, n.mul(pores, 0.2)), n.sum(n.mul(dry, 0.24), n.mul(n.sub(small, 0.5), 0.25)))
    r = n.sum(n.mul(r, n.sub(1.0, n.mul(rub, 0.48))), n.mul(split, 0.3))
    high = n.sum(n.sum(n.mul(pores, -0.14), n.mul(ring, n.sum(0.08, n.mul(dry, 0.22)))), n.sum(n.mul(dents, -0.32), n.mul(split, -0.5)))
    return n.done(color, n.math('MINIMUM', n.top(r, 0.2), 0.95), 0.0, high, 0.001, 0.0016)


def old_brass(name):
    """Brown and green, and yellow where a sleeve goes over it."""
    n = Nodes(name)
    cloud, small, fine = n.noise(40, 6, 0.65), n.noise(110, 6, 0.7), n.noise(350, 3, 0.6)
    rub, stamp, corner = n.near('rub', cloud), n.marks('stamp'), n.hollow(0.010)
    shine = n.fit(n.sum(n.mul(n.edge(0.003), 0.8), n.sum(n.mul(rub, 0.5), n.mul(n.sub(cloud, 0.5), 2.0))), 0.10, 0.62)
    green = n.mul(n.fit(n.sum(n.mul(corner, 0.55), n.mul(small, 0.9)), 0.62, 0.84), n.sub(1.0, n.mul(rub, 0.9)))
    hairs = n.mul(n.scratches(30, (1, 1, 6), 0.02), n.fit(cloud, 0.42, 0.6))
    shine = n.math('MAXIMUM', shine, n.mul(hairs, 0.5), clamp=True)
    color = n.mix(shine, n.mix(small, (0.060, 0.030, 0.010), (0.190, 0.100, 0.032)), (0.58, 0.37, 0.13))
    color = n.mix(n.mul(green, 0.8), color, n.mix(fine, (0.030, 0.052, 0.040), (0.085, 0.130, 0.100)))
    color = n.mix(n.math('MAXIMUM', n.fit(corner, 0.4, 1.0), n.mul(stamp, 0.9)), color, (0.012, 0.009, 0.006))
    r = n.sum(n.sum(0.46, n.mul(shine, -0.20)), n.sum(n.mul(green, 0.35), n.mul(n.sub(small, 0.5), 0.25)))
    return n.done(color, n.math('MINIMUM', n.top(r, 0.16), 0.92), n.sub(1.0, n.mul(green, 0.85)), n.sum(n.mul(green, n.mul(fine, 0.12)), n.sum(n.mul(cloud, 0.06), n.mul(stamp, -0.35))), 0.001)


OLD = {
    'steel': old_steel,
    'dark': lambda n: old_steel(n, (0.026, 0.028, 0.030), (0.085, 0.084, 0.080), (0.26, 0.255, 0.24), 0.48, 0.6),
    'bright': lambda n: old_steel(n, (0.15, 0.15, 0.145), (0.24, 0.235, 0.225), (0.46, 0.45, 0.43), 0.36, 1.2),
    'green': lambda n: old_paint(n, (0.036, 0.052, 0.026), (0.082, 0.098, 0.056)),
    'red': lambda n: old_paint(n, (0.150, 0.010, 0.007), (0.225, 0.040, 0.026), (0.105, 0.098, 0.088)),
    'wood': old_wood,
    'brass': old_brass,
    # Paper behind glass, yellow and foxed.
    'dial': lambda n: old_paint(n, (0.40, 0.35, 0.23), (0.50, 0.45, 0.32), (0.22, 0.13, 0.06)),
}

PAINTS = {
    'steel': steel,
    'dark': lambda n: steel(n, (0.034, 0.036, 0.038), (0.2, 0.2, 0.19), 0.2, 0.44),
    'bright': lambda n: steel(n, (0.24, 0.245, 0.24), (0.5, 0.5, 0.48), 0.6, 0.34),
    'green': lambda n: paint(n, (0.062, 0.082, 0.052)),
    'red': lambda n: paint(n, (0.30, 0.022, 0.014)),
    'wood': wood,
    'brass': brass,
    'rubber': rubber,
    'oilskin': oilskin,
    'rope': rope,
    'pad': pad,
    'dial': lambda n: paint(n, (0.55, 0.52, 0.42), (0.4, 0.3, 0.2), 0.3),
    'shell': lambda n: paint(n, (0.26, 0.03, 0.02), (0.3, 0.09, 0.06), 0.5),
}
