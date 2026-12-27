"""A small machine shop for the parts of a gun that are cut anew: rods and tubes, plates and blocks, milled into one another with real, soft edges.
All lengths are metres, the gun lies as in the game. Needs `pip install bpy`.

    metal.AXIS = 0.026                                                   the height of the bore: what is round about it is unrolled on the sheet
    o = join(rod(0.015, -0.2, 0), flat(outline, -0.01, 0.01), how='UNION')
    o = join(o, rod(0.009, -0.3, 0.1))                                    takes the bore out
    mesh = finished(o)                                                   soft edges, true normals, its place on the sheet in metres"""
import math
import bpy
import numpy as np
from engrave import curve
from shop import Mesh, lathe

AXIS = 0.0


# ---------------------------------------------------------------- round and drawn things
def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def loft(P, out=None):
    """A skin over rings of points, (rings, points around, 3), closed around. out: a point per ring that lies inside, or None for the middle of the ring."""
    P = np.asarray(P, float)
    n, m = P.shape[:2]
    along = np.gradient(P, axis=0)
    nor = unit(np.cross(np.roll(P, -1, 1) - np.roll(P, 1, 1), along))
    inside = P.mean(1, keepdims=True) if out is None else out
    if (nor * (P - inside)).sum() < 0:
        nor = -nor
    around = np.r_[0, np.cumsum(np.linalg.norm(np.roll(P, -1, 1) - P, axis=-1).mean(0))]
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))]
    i, k = [a.ravel() for a in np.meshgrid(np.arange(n - 1), np.arange(m), indexing='ij')]
    q = [(i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k)]
    c = [(P[a, b % m], nor[a, b % m], np.stack([around[b], far[a]], -1)) for a, b in q]
    return facing(Mesh(*(np.concatenate([np.stack([c[a][w], c[b][w], c[d][w]], 1) for a, b, d in ((0, 1, 2), (0, 2, 3))]) for w in range(3))))


def facing(m):
    """Turns the triangles the way their normals look, and leaves out those without a size."""
    f = np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0])
    back = (f * m.nor.sum(1)).sum(1) < 0
    for a in (m.pos, m.nor, m.uv):
        a[back] = a[back][:, ::-1]
    return m.pick(np.linalg.norm(f, axis=1) > 1e-14)


def lid(ring, way):
    """A flat end on a ring of points."""
    ring, way = np.asarray(ring, float), unit(np.asarray(way, float))
    mid, m = ring.mean(0), len(ring)
    a = unit(np.cross(way, [0.0, 1, 0]) if abs(way[1]) < 0.9 else np.cross(way, [1.0, 0, 0]))
    b = np.cross(way, a)
    flat = lambda p: np.stack([(p - mid) @ a, (p - mid) @ b], -1)
    pos = np.stack([np.repeat(mid[None], m, 0), ring, np.roll(ring, -1, 0)], 1)
    return facing(Mesh(pos, np.broadcast_to(way, pos.shape).copy(), flat(pos)))


def sweep(points, radius, sides=12, up=(0, 1, 0), wide=1.0):
    """A rod along a line of points. radius: one, one for each point, or a function of (far, angle)."""
    c = np.asarray(points, float)
    way = unit(np.gradient(c, axis=0))
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    a, side = np.asarray(up, float), []
    for w in way:
        a = unit(a - w * (a @ w))
        side.append(a)
    side = np.array(side)
    other = np.cross(way, side)
    t = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    r = radius(far[:, None], t[None]) if callable(radius) else np.broadcast_to(np.asarray(radius, float).reshape(-1, 1), (len(c), sides))
    P = c[:, None] + (side[:, None] * np.cos(t)[None, :, None] + other[:, None] * np.sin(t)[None, :, None] * wide) * r[..., None]
    return loft(P, c[:, None]), P


def bend(points, n):
    """A soft line in space through the points, n steps of equal length."""
    p = np.asarray(points, float)
    if p.shape[1] == 2:
        return curve(p, n)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, 1, 40, endpoint=False)[:, None]
    c = np.vstack([*[0.5 * (2 * q[i] + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t ** 2 + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3) for i in range(1, len(q) - 2)], p[-1:]])
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    return np.stack([np.interp(np.linspace(0, far[-1], n), far, c[:, k]) for k in range(3)], 1)


def bent(points, r, step=0.0025, arc=8):
    """A line with round corners of radius r: the way a rod is bent over a mandrel."""
    p, out = np.asarray(points, float), []
    out.append(p[:1])
    for a, b, c in zip(p, p[1:], p[2:]):
        u, v = unit(a - b), unit(c - b)
        half = math.acos(float(np.clip(u @ v, -1, 1))) / 2
        d = min(r / math.tan(half), 0.49 * np.linalg.norm(a - b), 0.49 * np.linalg.norm(c - b))
        rr = d * math.tan(half)
        mid = b + unit(u + v) * rr / math.sin(half)
        s, e = b + u * d - mid, b + v * d - mid
        turn = math.acos(float(np.clip(unit(s) @ unit(e), -1, 1)))
        t = np.linspace(0, 1, arc)[:, None]
        out.append(mid + (s * np.sin((1 - t) * turn) + e * np.sin(t * turn)) / math.sin(turn))
    out.append(p[-1:])
    return np.vstack(out)


def turned(points, sides=48, y=None, crease=35, x=0.0):
    """On the lathe around the axis of the gun. points: (z, radius); outside if z falls."""
    y = AXIS if y is None else y
    return chart(lathe(points, sides, (0, 0, 1, 1), (x, y, 0), crease=crease), y=y, x=x)


def chart(m, y=None, x=0.0, round_=True):
    """Lays a piece out flat, in metres: what is round about the axis unrolled, the rest seen from the six sides."""
    y = AXIS if y is None else y
    f = unit(np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0]))
    mid = m.pos.mean(1) - np.array([x, y, 0])
    r = np.hypot(mid[:, 0], mid[:, 1])
    radial = (f[:, 0] * mid[:, 0] + f[:, 1] * mid[:, 1]) / np.maximum(r, 1e-9)
    uv = np.zeros((len(f), 3, 2))
    roll = round_ & (np.abs(radial) > 0.80)
    # Around the axis, open at the bottom.
    v = m.pos - np.array([x, y, 0])
    a0 = np.arctan2(mid[:, 0], mid[:, 1])
    a = np.arctan2(v[..., 0], v[..., 1])
    a = a0[:, None] + (a - a0[:, None] + math.pi) % (2 * math.pi) - math.pi
    size = np.round(np.median(r[roll]) if roll.any() else 0.01, 4)
    uv[roll] = np.stack([a * size, m.pos[..., 2]], -1)[roll]
    uv[roll & (radial < 0)] += 7.0
    side = np.abs(f).argmax(1)
    for k, (i, j) in enumerate(((2, 1), (0, 2), (0, 1))):
        for s in (-1, 1):
            on = ~roll & (side == k) & (np.sign(f[:, k]) == s)
            uv[on] = m.pos[on][..., [i, j]] + 10 + k * 4 + s
    m.uv = uv
    return m


# ---------------------------------------------------------------- milled things
def solid(rings):
    """A closed body from rings of points, the first and the last are its ends."""
    P = [np.asarray(r, float) for r in rings]
    m = len(P[0])
    faces = [[i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k] for i in range(len(P) - 1) for k in range(m)]
    me = bpy.data.meshes.new('m')
    me.from_pydata(np.concatenate(P).tolist(), [], [*faces, list(range(m))[::-1], list(range((len(P) - 1) * m, len(P) * m))])
    import bmesh
    b = bmesh.new()
    b.from_mesh(me)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(me)
    b.free()
    o = bpy.data.objects.new('o', me)
    bpy.context.scene.collection.objects.link(o)
    return o


def circle(r, n, x=0.0, y=None):
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    return np.stack([x + r * np.sin(a), (AXIS if y is None else y) + r * np.cos(a)], 1)


def rod(r, z0, z1, n=64, x=0.0, y=None):
    """A round rod along the gun."""
    return solid([np.c_[circle(r, n, x, y), np.full(n, z)] for z in (z0, z1)])


def flat(p, x0, x1):
    """A plate cut to an outline of (z, y), from x0 to x1."""
    return solid([np.c_[np.full(len(p), x), np.asarray(p)[:, 1], np.asarray(p)[:, 0]] for x in (x0, x1)])


def tall(p, y0, y1):
    """A block with an outline of (x, z), from y0 to y1."""
    return solid([np.c_[np.asarray(p)[:, 0], np.full(len(p), y), np.asarray(p)[:, 1]] for y in (y0, y1)])


def bar(p, z0, z1):
    """A bar with an outline of (x, y), from z0 to z1."""
    return solid([np.c_[np.asarray(p), np.full(len(p), z)] for z in (z0, z1)])


def oblong(w, d, r, k=5, x=0.0, z=0.0):
    """A rectangle with round corners, w and d are half its sides."""
    out = []
    for sx, sz, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for a in np.linspace(0, math.pi / 2, k) + a0 * math.pi / 2:
            out.append((x + sx * (w - r) + r * math.cos(a), z + sz * (d - r) + r * math.sin(a)))
    return np.array(out)


def rounded(p, r, k=5):
    """An outline with its corners rounded. r: one radius or one for each."""
    p, r, out = np.asarray(p, float), np.broadcast_to(r, len(p)), []
    for i in range(len(p)):
        c = bent([p[i - 1], p[i], p[(i + 1) % len(p)]], max(r[i], 1e-5), arc=k)[1:-1] if r[i] > 0 else p[i:i + 1]
        out.append(c)
    return np.vstack(out)


def join(o, *others, how='DIFFERENCE'):
    for c in others:
        m = o.modifiers.new('b', 'BOOLEAN')
        m.object, m.operation, m.solver = c, how, 'EXACT'
        done = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        o.modifiers.clear()
        o.data = done
        bpy.data.objects.remove(c)
    return o


def finished(o, soft=0.0004, smooth_=34, y=None, round_=True, x=0.0, segments=1):
    """Takes the sharpness off its edges and brings it here."""
    y = AXIS if y is None else y
    import bmesh
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-5)
    bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-5)
    bmesh.ops.dissolve_limit(b, angle_limit=math.radians(0.6), verts=b.verts, edges=b.edges)
    b.to_mesh(o.data)
    b.free()
    for f in o.data.polygons:
        f.use_smooth = True
    if soft:
        m = o.modifiers.new('s', 'BEVEL')
        m.width, m.segments, m.limit_method, m.angle_limit, m.harden_normals, m.use_clamp_overlap = soft, segments, 'ANGLE', math.radians(38), True, True
        m.miter_outer = 'MITER_ARC'
    o.data.set_sharp_from_angle(angle=math.radians(smooth_ if not soft else 60))
    w = o.modifiers.new('n', 'WEIGHTED_NORMAL')     # what is flat stays flat up to its edges
    w.mode, w.weight, w.keep_sharp = 'FACE_AREA', 100, True
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    at, corner = np.empty(n * 3, 'i4'), np.empty(n * 3, 'i4')
    me.loop_triangles.foreach_get('vertices', at)
    me.loop_triangles.foreach_get('loops', corner)
    v, w = np.empty(len(me.vertices) * 3, 'f4'), np.empty(len(me.loops) * 3, 'f4')
    me.vertices.foreach_get('co', v)
    me.corner_normals.foreach_get('vector', w)
    bpy.data.objects.remove(o)
    pos, nor = v.reshape(-1, 3)[at].reshape(-1, 3, 3).astype(float), w.reshape(-1, 3)[corner].reshape(-1, 3, 3).astype(float)
    if round_:
        # What was turned is truly round, however the cuts went through its faces.
        out = pos - np.array([x, y, 0])
        out[..., 2] = 0
        r = np.linalg.norm(out, axis=-1)
        f = unit(np.cross(pos[:, 1] - pos[:, 0], pos[:, 2] - pos[:, 0]))
        lean = (f[:, None] * unit(out)).sum(-1)
        true = (np.ptp(r, axis=1) < 4e-5) & (np.abs(lean).min(1) > 0.985) & (r.min(1) > 0.003)
        nor[true] = (unit(out) * np.sign(lean)[..., None])[true]
    return chart(facing(Mesh(pos, nor, np.zeros((n, 3, 2)))), y, x, round_)


def skin(F, u, v, eps=1e-4):
    """The surface F(u, v) -> (..., 3) over two rows of numbers, both open."""
    U, V = np.meshgrid(np.asarray(u, float), np.asarray(v, float), indexing='ij')
    P, nor = F(U, V), unit(np.cross(F(U, V + eps) - F(U, V - eps), F(U + eps, V) - F(U - eps, V)))
    a, b = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1).mean(0))], np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))]
    uv = np.stack(np.broadcast_arrays(a[None], b[:, None]), -1)
    c = lambda i, k: tuple(q[i:len(u) - 1 + i, k:len(v) - 1 + k].reshape(-1, q.shape[-1]) for q in (P, nor, uv))
    q = [c(0, 0), c(0, 1), c(1, 1), c(1, 0)]
    m = Mesh(*(np.concatenate([np.stack([q[a][w], q[b][w], q[d][w]], 1) for a, b, d in ((0, 1, 2), (0, 2, 3))]) for w in range(3)))
    return m


def outward(m, centre):
    """Lets a skin look away from what centre(pos) gives."""
    if (m.nor * (m.pos - centre(m.pos))).sum() < 0:
        m.nor = -m.nor
    return facing(m)


def laid(m, way):
    """A piece turned on the lathe around z, laid along `way`, x or y, through the origin."""
    turn = {'x': np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]]), 'y': np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]])}[way].T
    m.pos, m.nor = m.pos @ turn, m.nor @ turn
    return m


def polygon(c, z):
    """rect() and the like as a ring at one place along the gun."""
    return np.c_[np.asarray(c), np.full(len(c), z)]


rect = lambda a0, a1, b0, b1, r, k=5: rounded([(a0, b0), (a1, b0), (a1, b1), (a0, b1)], r, k)
bpy.ops.wm.read_factory_settings(use_empty=True)
