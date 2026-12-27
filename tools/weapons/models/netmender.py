"""Netmender, the gun of the net loft. Shape and trigger after "Sten Submachine Gun - War Quotes" by Moreno Huisman, CC BY 4.0. Its idea: the women who
mended the nets owned it. The jacket is cut as a net, the knot that every net is made of is let into the housing of the magazine, and what was mended is brass.
Most of it is built anew here, round and with real edges, so it needs `pip install bpy`. Nothing of the model's pictures is used: they were full of writing."""
import math
import os
import sys
import bpy
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from engrave import Plate, curve, smooth
from finish import Bench
from shop import N, Mesh, lathe, loose, mix, noise, read, relay, scratches, shaded, tone, write

RAW = os.path.join(sys.argv[1], 'weapons/smg-netmender')
TO = sys.argv[2]
AXIS = 0.022                        # the height of the barrel and the tube
PARTS = {}
number = lambda name: PARTS.setdefault(name, len(PARTS))
made = []


def add(name, *meshes):
    m = Mesh.join(*meshes)
    m.part = np.full(len(m.pos), number(name))
    made.append(m)
    return m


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


def turned(points, sides=48, y=AXIS, crease=35, x=0.0):
    """On the lathe around the axis of the gun. points: (z, radius); outside if z falls."""
    return chart(lathe(points, sides, (0, 0, 1, 1), (x, y, 0), crease=crease), y=y, x=x)


def chart(m, y=AXIS, x=0.0, round_=True):
    """Lays a piece out flat, in metres: what is round about the axis unrolled, the rest seen from the six sides."""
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


circle = lambda r, n, x=0.0, y=AXIS: np.stack([x + r * np.sin(np.linspace(0, 2 * math.pi, n, endpoint=False)), y + r * np.cos(np.linspace(0, 2 * math.pi, n, endpoint=False))], 1)
rod = lambda r, z0, z1, n=64, x=0.0, y=AXIS: solid([np.c_[circle(r, n, x, y), np.full(n, z)] for z in (z0, z1)])
flat = lambda p, x0, x1: solid([np.c_[np.full(len(p), x), np.asarray(p)[:, 1], np.asarray(p)[:, 0]] for x in (x0, x1)])     # an outline of (z, y) from x0 to x1
tall = lambda p, y0, y1: solid([np.c_[np.asarray(p)[:, 0], np.full(len(p), y), np.asarray(p)[:, 1]] for y in (y0, y1)])       # an outline of (x, z) from y0 to y1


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


def finished(o, soft=0.0004, smooth_=34, y=AXIS, round_=True, x=0.0):
    """Takes the sharpness off its edges and brings it here."""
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
        m.width, m.segments, m.limit_method, m.angle_limit, m.harden_normals, m.use_clamp_overlap = soft, 1, 'ANGLE', math.radians(38), True, True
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


bpy.ops.wm.read_factory_settings(use_empty=True)
np.random.seed(7)
# ================================================================ the shapes
TUBE, SLEEVE, BORE = 0.0185, 0.0205, 0.0163
FRONT, REAR = -0.192, -0.100        # the sleeve that holds the barrel and the magazine
MAG = np.array([0, -0.1, -0.135])
BOLT = np.array([0.02, 0.03, -0.08])
beam = lambda a: np.array([math.cos(math.radians(a)), math.sin(math.radians(a)), 0])


def window(outline, angle, near=0.006, far=0.032):
    """A hole through the wall of the tube, seen along `angle` degrees above the right side. outline: (z, up)."""
    e, up = beam(angle), beam(angle + 90)
    p = np.asarray(outline)
    return solid([np.array([0, AXIS, 0]) + e * h + up * p[:, 1:2] + np.array([0, 0, 1.0]) * p[:, 0:1] for h in (near, far)])


rect = lambda z0, z1, y0, y1, r, k=5: rounded([(z0, y0), (z1, y0), (z1, y1), (z0, y1)], r, k)
FACE, FLOOR = -0.0148, -0.0137      # the left side of the housing, and the ground of the panel in it
KNOT = np.array([FLOOR, -0.0224, -0.135])
PANEL = rect(-0.1540, -0.1160, -0.0458, 0.0010, 0.004)
receiver = join(rod(SLEEVE, FRONT, REAR, 80), rod(TUBE, REAR - 0.01, 0.034, 80), tall(oblong(0.0148, 0.0235, 0.0036, z=MAG[2]), -0.054, 0.016),
                tall(oblong(0.0163, 0.0250, 0.0050, z=MAG[2]), -0.0545, -0.0485), how='UNION')
receiver = join(receiver, rod(BORE, -0.1512, 0.05, 64), rod(0.0120, -0.20, -0.14, 48), tall(oblong(0.0113, 0.0183, 0.0040, z=MAG[2]), -0.06, 0.012),
                window(rect(-0.1420, -0.1060, -0.0078, 0.0078, 0.0028), 27), window(rect(-0.112, -0.0125, -0.0039, 0.0039, 0.00385), 16.7), flat(PANEL, -0.03, FLOOR))
add('receiver', finished(receiver))
# Welded by hand where the housing meets the sleeve.
y = AXIS - math.sqrt(SLEEVE ** 2 - 0.0148 ** 2)
bead = lambda t, a: 0.0018 * (1 + 0.05 * np.sin(t / 0.0040 * 2 * math.pi)) * np.sqrt(np.clip(np.minimum(t, 0.0424 - t) / 0.0030, 0.02, 1))
add('weld', *[sweep(np.c_[np.full(16, s * 0.0147), np.full(16, y + 0.0002) + np.random.normal(0, 0.0001, 16), np.linspace(-0.1562, -0.1138, 16)], bead, 8)[0] for s in (-1, 1)])

# ---------------------------------------------------------------- the jacket: a net cut out of steel tube
ROUND, HALF, NET0, NET1 = 6, 0.01235, -0.3405, -0.1920
NET = 0.0172                        # the radius of the face, the cords stand out of it
ROWS = round((NET1 - NET0) / HALF)
HALF = (NET1 - NET0) / ROWS
ARC = math.pi / ROUND               # half a mesh, around


def net():
    K, out = 4, []
    P, W = [], []
    t = np.arange(4 * K) / K
    corner = np.array([(1, 0), (0, 1), (-1, 0), (0, -1), (1, 0)], float)
    i = t.astype(int)
    edge = corner[i] + (corner[i + 1] - corner[i]) * (t - i)[:, None]       # a diamond, in half meshes
    k = (np.abs(edge[:, 0] / 0.60) ** 1.35 + np.abs(edge[:, 1] / 0.63) ** 1.35) ** (-1 / 1.35)
    hole = edge * k[:, None]
    knot = np.exp(-(((t - i) - 0) / 0.20) ** 2) + np.exp(-(((t - i) - 1) / 0.20) ** 2)
    rows = [(0.0, 0.00075 + 0.00065 * knot), (0.55, 0.00045 + 0.0003 * knot), (1.0, np.full(4 * K, -0.0006)), (1.0, np.full(4 * K, -0.0019)), (0.0, np.full(4 * K, -0.0021))]
    for j in range(ROWS + 1):
        for c in range(ROUND):
            if j in (0, ROWS):
                continue
            mid = np.array([(c + 0.5 * (j % 2)) * 2 * ARC, NET0 + j * HALF])
            ring, flat_ = [], []
            for (s, h), (g, w) in zip(rows, ((0, edge), (0.55, None), (1, hole), (1, hole * 0.80), (1, hole * 0.45))):
                f = edge + (hole - edge) * g if w is None else w
                flat_.append(np.stack([(mid[0] + f[:, 0] * ARC) * NET, mid[1] + f[:, 1] * HALF], -1))
                q = edge + (hole - edge) * s
                ang, z = mid[0] + q[:, 0] * ARC, mid[1] + q[:, 1] * HALF
                r = NET + h
                ring.append(np.stack([np.sin(ang) * r, AXIS + np.cos(ang) * r, z], -1))
            P.append(ring)
            W.append(flat_)
    P, W = np.array(P), np.array(W)     # (meshes, rows, around, 3)
    flatn = unit(P * np.array([1, 1, 0]) - np.array([0, AXIS, 0]))
    for a in range(len(rows) - 1):
        A, B = P[:, a], P[:, a + 1]
        # Which way the skin looks: up on the crown, over the shoulder down into the hole, and inside.
        away = P.mean((1, 2))[:, None] - P[:, 2]
        away = unit(away - flatn[:, 2] * (away * flatn[:, 2]).sum(-1, keepdims=True))
        n = [flatn[:, 0], unit(flatn[:, 1] * 0.88 + away * 0.45), unit(flatn[:, 2] * 0.45 + away * 0.9), away, -flatn[:, 4]]
        na, nb = n[a], n[a + 1]
        if a == 2:
            na, nb = away, away
        if a == 3:
            na, nb = -flatn[:, 3], -flatn[:, 4]
        for i0, i1, i2 in (((A, 0), (A, 1), (B, 1)), ((A, 0), (B, 1), (B, 0))):
            sh = lambda q, d: np.roll(q, -d, 1).reshape(-1, 3)
            pick = lambda w: sh(na if w[0] is A else nb, w[1])
            pos, nor = np.stack([sh(*w) for w in (i0, i1, i2)], 1), np.stack([pick(w) for w in (i0, i1, i2)], 1)
            uv = np.stack([np.roll(W[:, a if w[0] is A else a + 1], -w[1], 1).reshape(-1, 2) for w in (i0, i1, i2)], 1)
            out.append(facing(Mesh(pos, nor, uv)))
    # At both ends the halves of the outermost meshes stay whole.
    for end, d in ((0, 1), (ROWS, -1)):
        for c in range(ROUND):
            m0 = (c + 0.5 * (end % 2)) * 2 * ARC
            for a in range(2 * K):
                q = [(-1 + a / K, 0), (-1 + (a + 1) / K, 0)]
                top = [(x, 1 - abs(x)) for x, _ in q]
                at = lambda x, y, h: np.array([math.sin(m0 + x * ARC) * (NET + h), AXIS + math.cos(m0 + x * ARC) * (NET + h), NET0 + end * HALF + d * y * HALF])
                h = lambda x, y: 0.00075 + 0.00065 * (math.exp(-((1 - abs(x)) / 0.2) ** 2) + math.exp(-((1 - y) / 0.2) ** 2)) if y > 0 or abs(x) == 1 else 0.0003
                four = [at(*q[0], h(*q[0])), at(*q[1], h(*q[1])), at(*top[1], h(*top[1])), at(*top[0], h(*top[0]))]
                nor = [unit(p * np.array([1, 1, 0]) - np.array([0, AXIS, 0])) for p in four]
                lies = [((m0 + x * ARC) * NET, NET0 + (end + d * y) * HALF) for x, y in (q[0], q[1], top[1], top[0])]
                for w in ((0, 1, 2), (0, 2, 3)):
                    out.append(facing(Mesh(np.array([[four[x] for x in w]]), np.array([[nor[x] for x in w]]), np.array([[lies[x] for x in w]]))))
    return Mesh.join(*out)


add('jacket', net())
add('collar', turned([(-0.3405, 0.0160), (-0.3405, 0.0186), (-0.3412, 0.0193), (-0.3432, 0.0193), (-0.3440, 0.0186), (-0.3450, 0.0186), (-0.3458, 0.0193), (-0.3560, 0.0193), (-0.3576, 0.0180), (-0.3580, 0.0172), (-0.3580, 0.0120), (-0.3570, 0.0110), (-0.3570, 0.0081)], 64))

# ---------------------------------------------------------------- the barrel, its rifling, the chamber
add('inbarrel', turned([(-0.1500, 0.0080), (-0.3450, 0.0080)], 32))
add('barrel', turned([(-0.3450, 0.0080), (-0.3845, 0.0080), (-0.3850, 0.0092), (-0.3856, 0.0097), (-0.3985, 0.0097), (-0.3997, 0.0092), (-0.4000, 0.0084), (-0.4000, 0.0064), (-0.3996, 0.0060), (-0.3985, 0.0051), (-0.3975, 0.0046)], 48, crease=30))
lands = lambda z, a: 0.00435 + 0.00030 * np.clip(np.sin(6 * (a - z * 24)) * 2.2, -1, 1) * smooth(-0.3984, -0.3974, z) + 0.00065 * smooth(-0.3974, -0.3984, z)
rifled = skin(lambda z, a: np.stack([np.sin(a) * lands(z, a), AXIS + np.cos(a) * lands(z, a), z], -1), np.r_[-0.3984, -0.3979, -0.3974, np.linspace(-0.393, -0.335, 10)], np.linspace(0, 2 * math.pi, 49))
rifled.nor *= np.sign((rifled.nor * (np.array([0, AXIS, 0]) - rifled.pos) * np.array([1, 1, 0])).sum())
add('bore', facing(rifled), lid(np.c_[circle(0.0047, 24), np.full(24, -0.335)], (0, 0, -1)))
add('breech', turned([(-0.1720, 0.0046), (-0.1715, 0.0050), (-0.1540, 0.0052), (-0.1510, 0.0072), (-0.1507, 0.0085), (-0.1507, 0.0164)], 48), lid(np.c_[circle(0.0046, 24), np.full(24, -0.1720)], (0, 0, 1)))

# ---------------------------------------------------------------- the bolt behind its slot
turnedbolt = turned([(-0.0400, 0.0020), (-0.0400, 0.0145), (-0.0412, 0.0157), (-0.0640, 0.0157), (-0.0646, 0.0150), (-0.0668, 0.0150), (-0.0674, 0.0157), (-0.1090, 0.0157), (-0.1096, 0.0151), (-0.1114, 0.0151), (-0.1120, 0.0157), (-0.1492, 0.0157), (-0.1504, 0.0146), (-0.1504, 0.0062), (-0.1484, 0.0058), (-0.1484, 0.0011), (-0.1496, 0.0007), (-0.1500, 0.0001)], 48)
e = beam(16.7)
stem = [(0.012, 0.0036), (0.0205, 0.0036), (0.0207, 0.0050), (0.0214, 0.0056), (0.0300, 0.0054), (0.0365, 0.0062), (0.0395, 0.0060), (0.0412, 0.0048), (0.0417, 0.0034), (0.0419, 0.0024), (0.0419, 0.0001)]
handle = lathe([(-a, b) for a, b in stem], 24, (0, 0, 0.034, 0.045), crease=40)
frame = np.array([[0, 0, 1], np.cross(-e, [0, 0, 1]), -e])
handle.pos, handle.nor = handle.pos @ frame + np.array([0, AXIS, BOLT[2]]), handle.nor @ frame
add('bolt', turnedbolt)
add('handle', facing(handle))
turns = np.linspace(0, 9 * 2 * math.pi, 9 * 13)
add('spring', sweep(np.stack([np.sin(turns) * 0.0095, AXIS + np.cos(turns) * 0.0095, np.interp(turns, [0, turns[-1]], [-0.040, 0.030])], -1), 0.00105, 4)[0])

# ---------------------------------------------------------------- frame, trigger, guard
outline = rounded([(0.0360, 0.0085), (0.0360, 0.0000), (0.0290, -0.0072), (-0.0660, -0.0072), (-0.0760, -0.0132), (-0.0950, -0.0132), (-0.1035, -0.0040), (-0.1035, 0.0085)], [0.0, 0.004, 0.006, 0.010, 0.010, 0.006, 0.006, 0.0])
add('frame', finished(join(flat(outline, -0.0120, 0.0120), rod(BORE + 0.0004, -0.2, 0.1, 64), tall(oblong(0.0044, 0.0140, 0.002, z=-0.0430), -0.02, -0.002)), 0.0009))
raw = loose(read(os.path.join(RAW, 'scene.gltf'))['Steel'])
trigger = raw.pick(raw.part == 10)
q = trigger.pos
trigger.pos = np.stack([-(q[..., 2] + 0.2257) * 0.30, (q[..., 1] - 0.013) * 0.355 + 0.0025, (q[..., 0] - 0.184) * 0.42 - 0.0465], -1)
trigger.nor = unit(np.stack([-trigger.nor[..., 2] / 0.30, trigger.nor[..., 1] / 0.355, trigger.nor[..., 0] / 0.42], -1))
add('trigger', chart(facing(trigger), round_=False))
line = bent([(0, -0.0080, -0.0880), (0, -0.0410, -0.0830), (0, -0.0450, -0.0450), (0, -0.0720, -0.0290), (0, -0.1000, -0.0215), (0, -0.1012, 0.0)], 0.011, arc=9)
guard, _ = sweep(line, 0.0034, 12, up=(1, 0, 0), wide=0.86)
add('guard', guard)


def disc(z, y, side, r=0.0032, high=0.0009, slot=0.0, face=0.0120):
    """The head of a screw or a pin on one side of the frame."""
    o = rod(r, -high - 0.001, 0, 20, 0, 0)
    if slot:
        o = join(o, solid([[(-0.01, -0.00045, h), (0.01, -0.00045, h), (0.01, 0.00045, h), (-0.01, 0.00045, h)] for h in (-high - 0.01, -high - 0.0004)]))
    m = finished(o, 0.00035, y=0)
    t = np.random.random() * math.pi
    c, s = math.cos(t), math.sin(t)
    m.pos = m.pos @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
    m.nor = m.nor @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
    # -z looks away from the gun.
    w = np.array([[0, 0, 1.0], [0, 1, 0], [-side, 0, 0]])
    m.pos, m.nor = m.pos @ w + np.array([side * face, y, z]), m.nor @ w
    return facing(m)


add('screws', *[disc(z, y, s, r, h, sl) for s in (-1, 1) for z, y, r, h, sl in ((0.0215, 0.0012, 0.0033, 0.0008, 1), (-0.0880, -0.0045, 0.0036, 0.0008, 1), (-0.0560, 0.0005, 0.0021, 0.0004, 0))], *[disc(-0.0200, 0.0004, s, 0.0043, 0.0017 if s < 0 else 0.0006, 0) for s in (-1, 1)])

# ---------------------------------------------------------------- the grip: tarred twine around a core
TWINE = 0.0036
top, foot = np.array([0, -0.0065, 0.0035]), np.array([0, -0.0965, 0.0235])
LONG = np.linalg.norm(foot - top)


def hold(s, a, out=0.0):
    """The oval of the grip s metres down from its top, as thick as `out` over its core."""
    t = np.clip(s / LONG, -0.05, 1.05)
    z = 0.0060 + 0.0165 * t + 0.0022 * np.sin(t * math.pi)
    w = 0.0128 + 0.0006 * np.sin(t * math.pi) + 0.0002 * t + out
    d = 0.0215 - 0.0030 * t + 0.0012 * np.sin(t * 2 * math.pi) + 0.0040 * np.exp(-(t / 0.10) ** 2) + out
    c, n = np.cos(a), np.sin(a)
    k = (np.abs(c) ** 2.35 + np.abs(n) ** 2.35) ** (-1 / 2.35)
    return np.stack([n * k * w, top[1] + (foot[1] - top[1]) * t, z + c * k * d], -1)


def wound(s, a):
    f = (s / TWINE - a / (2 * math.pi)) % 1
    return hold(s, a, 0.0004 + 0.0019 * np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0.02, 1)))


steps = (np.arange(0, int(LONG / TWINE))[:, None] + np.array([0.0, 0.20, 0.5, 0.80])[None]).ravel() * TWINE
twine = skin(lambda s, a: wound(s + a / (2 * math.pi) * TWINE, a), np.r_[steps, steps[-1] + TWINE * 0.2] - TWINE * 0.5, np.linspace(0, 2 * math.pi, 29), eps=2e-4)
add('twine', outward(twine, lambda p: np.stack([p[..., 0] * 0, p[..., 1], 0.0060 + 0.0165 * (top[1] - p[..., 1]) / (top[1] - foot[1])], -1)))
ring = lambda s, out, n=40: hold(np.full(n, s), np.linspace(0, 2 * math.pi, n, endpoint=False), out)[:, [0, 2]]
add('foot', finished(join(tall(ring(LONG, 0.0032), -0.1035, -0.0945), tall(oblong(0.0050, 0.0105, 0.0045, z=-0.0125), -0.1035, -0.0985), how='UNION'), 0.0008, round_=False),
    finished(tall(ring(0.0, 0.0026), -0.0115, -0.0060), 0.0008, round_=False))

# ---------------------------------------------------------------- the magazine
def pressed(y, groove):
    """The outline of the magazine: round corners, and two long grooves pressed into each side."""
    p = oblong(0.0105, 0.0175, 0.0042, 4)
    half = lambda s: np.array([(s * (0.0105 - g * groove), z * s) for z, g in ((-0.0098, 0), (-0.0082, 1), (-0.0022, 1), (-0.0006, 0), (0.0010, 0), (0.0026, 1), (0.0086, 1), (0.0102, 0))])
    p = np.vstack([half(1), p[:4], p[4:8], half(-1), p[8:12], p[12:]])
    return np.c_[p[:, 0], np.full(len(p), y), p[:, 1] + MAG[2]]


walls = [pressed(y, g) for y, g in ((0.0020, 0), (-0.0580, 0), (-0.0625, 0.0012), (-0.1640, 0.0012), (-0.1685, 0), (-0.1840, 0))]
lips = [oblong(w, d, r, 5) for w, d, r in ((0.0105, 0.0175, 0.0042), (0.0100, 0.0170, 0.0040), (0.0082, 0.0163, 0.0035), (0.0056, 0.0158, 0.0030), (0.0051, 0.0156, 0.0028), (0.0056, 0.0160, 0.0030), (0.0095, 0.0165, 0.0032), (0.0095, 0.0165, 0.0032))]
lips = [np.c_[p[:, 0], np.full(len(p), y), p[:, 1] + MAG[2]] for p, y in zip(lips, (0.0020, 0.0034, 0.0046, 0.0050, 0.0046, 0.0036, 0.0010, -0.0400))]
inner = loft(lips[4:], np.array([[[0, 0.02, MAG[2]]]] * 4))
inner.nor = -inner.nor if (inner.nor * (inner.pos - np.array([0, 0, MAG[2]]))[..., :] * np.array([1, 0, 1])).sum() > 0 else inner.nor
add('mag', loft(walls), loft(lips[:5]), facing(inner), finished(tall(oblong(0.0122, 0.0192, 0.0050, z=MAG[2]), -0.1878, -0.1828), 0.0007, round_=False))
add('follower', finished(tall(oblong(0.0085, 0.0150, 0.003, z=MAG[2]), -0.078, -0.0044), 0.0008, round_=False))
case = [(0.0, 0.0001), (0.0, 0.0042), (-0.0004, 0.0048), (-0.0012, 0.0048), (-0.0016, 0.0041), (-0.0026, 0.0041), (-0.0032, 0.00492), (-0.0188, 0.00478), (-0.0190, 0.0045), (-0.0215, 0.00445), (-0.0245, 0.0039), (-0.0272, 0.0027), (-0.0287, 0.0014), (-0.0292, 0.0001)]
# One only, for the game hides it when the magazine is empty. Under it one sees the follower.
top_one = turned(case, 36, y=0.0017)
top_one.pos[..., 2] += -0.1205
add('round', top_one)

# ---------------------------------------------------------------- the knot in the panel: a sheet bend, the bight of the old mesh in steel, the new twine in brass
OLD = [(-19.6, -24.4, -5.5), (-17.2, -21.6, -0.9), (-14.6, -18.4, 0.3), (-9.5, -12, 0.2), (-7.2, -4.5, 0.4), (-6.9, 3.0, 0.0), (-4.8, 9.2, -0.4), (0.0, 11.7, 1.2), (4.8, 9.2, 2.3), (6.9, 3.0, 1.0), (7.2, -4.5, 0.4), (9.5, -12, 0.3), (14.6, -18.4, 0.3), (17.2, -21.6, -0.9), (19.6, -24.4, -5.5)]
NEW = [(19.6, 24.4, -5.5), (17.4, 21.8, -0.9), (14.8, 19.0, 0.3), (9.6, 13.8, 0.0), (4.2, 8.4, -1.6), (0.2, 3.0, 1.9), (-4.4, -2.2, 4.2), (-9.4, -5.6, 3.2), (-12.8, -9.6, 0.4), (-9.2, -13.2, -2.4), (0.0, -13.7, -2.5), (9.2, -13.0, -2.4), (12.8, -8.8, 0.4), (9.4, -3.6, 3.4), (4.0, 0.6, 2.0), (-0.8, 4.4, -0.8), (-5.6, 9.8, 3.2), (-10.6, 15.0, 0.8), (-15.0, 19.4, 0.3), (-17.4, 21.9, -0.9), (-19.6, 24.4, -5.5)]
THICK, LIES = 2.6, {}


def cord(name, points, place, size, step=1.0, sides=12, lay=11.0, floor=-1.4, deep=0.78):
    """Rope of three strands in millimetres on a face, laid at `place`, a function (right, up, out) -> metres. What lies under the ground is left out."""
    c = bend(points, max(4, int(np.linalg.norm(np.diff(np.array(points), axis=0), axis=1).sum() / step)))
    c[:, 2] *= deep
    LIES[name] = place(c * size), THICK * size * 0.001
    three = lambda s, a: THICK * (0.84 + 0.20 * np.abs(np.cos(1.5 * (a - s / lay * 2 * math.pi))) ** 0.8)
    m, _ = sweep(c, three, sides, up=(0, 0, 1))
    m = m.pick((m.pos[..., 2] > floor).any(1))
    m.uv = m.uv * 0.001 * size
    m.pos, m.nor = place(m.pos * size), unit(place(m.nor) - place(np.zeros(3)))
    return facing(m)


left = lambda p: KNOT + np.stack([-p[..., 2], p[..., 1], p[..., 0]], -1) * 0.001
rear = lambda p: np.array([0, AXIS, 0.0467]) + np.stack([p[..., 0], p[..., 1], p[..., 2]], -1) * 0.001
add('old', cord('old', OLD, left, 1.0))
add('new', cord('new', NEW, left, 1.0))

# ---------------------------------------------------------------- the cap at the end of the tube: what one sees all the time while aiming
add('cap', turned([(0.0462, 0.0001), (0.0462, 0.0150), (0.0466, 0.0156), (0.0478, 0.0160), (0.0484, 0.0168), (0.0484, 0.0192), (0.0478, 0.0202), (0.0466, 0.0206), (0.0330, 0.0206), (0.0322, 0.0200), (0.0318, 0.0192), (0.0318, 0.0180)], 60, crease=50))
trim = lambda m, r: m.pick((np.hypot(m.pos[..., 0], m.pos[..., 1] - AXIS) < r).any(1))
add('old2', trim(cord('old2', OLD, rear, 0.58, 1.6, 9), 0.0152))
add('new2', trim(cord('new2', NEW, rear, 0.58, 1.6, 9), 0.0152))

# ---------------------------------------------------------------- the stock: a rod bent twice, and corks of a net against the shoulder
SIDE, HIGH, BACK = 0.0226, 0.0145, 0.2620
clamp = join(rod(0.0204, 0.0035, 0.0175, 48), flat(rect(0.0035, 0.0175, 0.0100, 0.0190, 0.001, 2), -SIDE, SIDE), rod(0.0058, 0.0015, 0.0195, 20, SIDE, HIGH), rod(0.0058, 0.0015, 0.0195, 20, -SIDE, HIGH), how='UNION')
add('clamp', finished(join(clamp, rod(TUBE - 0.0002, -0.1, 0.1, 48)), 0.0006))
for s in (-1, 1):
    add('rods', sweep(bent([(s * SIDE, HIGH, -0.0010), (s * SIDE, HIGH, BACK), (s * SIDE, -0.0780, BACK + 0.012), (0, -0.0780, BACK + 0.012)], 0.013, arc=9), 0.0034, 14)[0], lid(np.c_[circle(0.0034, 14, s * SIDE, HIGH), np.full(14, -0.0010)], (0, 0, -1)))
add('bar', sweep(np.array([(-SIDE, 0.0060, BACK + 0.0016), (0, 0.0060, BACK + 0.0016), (SIDE, 0.0060, BACK + 0.0016)]), 0.0030, 12, up=(0, 1, 0))[0], sweep(np.array([(0, 0.0060, BACK + 0.0016), (0, -0.0780, BACK + 0.012)]), 0.0024, 10, up=(1, 0, 0))[0])
for k in range(3):
    cork = lathe([(0.0128, 0.0026), (0.0128, 0.0120), (0.0118, 0.0150), (0.0090, 0.0168), (0.0045, 0.0174), (-0.0045, 0.0174), (-0.0090, 0.0168), (-0.0118, 0.0150), (-0.0128, 0.0120), (-0.0128, 0.0026)], 30, (0, 0, 0.105, 0.052), crease=75)
    cork = laid(cork, 'y')
    cork.pos = cork.pos * (1 + 0.035 * noise(cork.pos + k, 0.02, 2, 3)[..., None])
    y = -0.0090 - k * 0.0263
    cork.pos += np.array([0, y, BACK + 0.0016 + (0.0060 - y) / 0.084 * 0.0104])
    add(f'cork{k}', facing(cork))

# ---------------------------------------------------------------- sights
add('front', finished(join(flat(rounded([(-0.3565, 0.0395), (-0.3432, 0.0395), (-0.3465, 0.0470), (-0.3478, 0.0525), (-0.3512, 0.0525), (-0.3528, 0.0470)], [0, 0, 0.006, 0.001, 0.001, 0.006]), -0.0021, 0.0021), flat([(-0.3506, 0.0515), (-0.3484, 0.0515), (-0.3488, 0.0582), (-0.3502, 0.0582)], -0.0008, 0.0008), how='UNION'), 0.0003))
hoop = np.linspace(0, 2 * math.pi, 37)[:-1]
P = np.stack([np.stack([np.sin(h) * (0.0066 + 0.0009 * np.cos(np.linspace(0, 2 * math.pi, 6, endpoint=False))), 0.0588 + np.cos(h) * (0.0066 + 0.0009 * np.cos(np.linspace(0, 2 * math.pi, 6, endpoint=False))), -0.3495 + 0.0013 * np.sin(np.linspace(0, 2 * math.pi, 6, endpoint=False))], -1) for h in np.r_[hoop, 0, hoop[1]]])
hoop_ = loft(P)
add('hoop', hoop_.pick(np.r_[np.arange(36 * 6), np.arange(36 * 6) + 37 * 6]))
bead_ = lathe([(0.0011 * math.cos(a), max(0.0011 * math.sin(a), 1e-5)) for a in np.linspace(0, math.pi, 8)], 14, (0, 0, 0.007, 0.0035), (0, 0.0581, -0.3495), crease=80)
add('bead', bead_)
notch = rounded([(-0.0088, 0.0400), (-0.0076, 0.0560), (-0.0066, 0.0578), (-0.0030, 0.0578), (-0.0024, 0.0535), (0.0024, 0.0535), (0.0030, 0.0578), (0.0066, 0.0578), (0.0076, 0.0560), (0.0088, 0.0400)], [0, 0.002, 0.0012, 0.0008, 0.0022, 0.0022, 0.0008, 0.0012, 0.002, 0])
leaf = solid([np.c_[notch, np.full(len(notch), z)] for z in (0.0236, 0.0262)])
ramp = flat(rounded([(-0.0080, 0.0385), (-0.0080, 0.0410), (0.0100, 0.0440), (0.0290, 0.0440), (0.0290, 0.0385)], [0, 0.002, 0.004, 0.002, 0]), -0.0062, 0.0062)
add('rearsight', finished(join(leaf, ramp, how='UNION'), 0.0004))
# The catch of the magazine, behind its housing.
add('catch', finished(flat(rounded([(-0.1118, -0.0300), (-0.1080, -0.0300), (-0.1062, -0.0380), (-0.1040, -0.0470), (-0.1066, -0.0482), (-0.1090, -0.0420), (-0.1118, -0.0400)], [0, 0.002, 0.004, 0.001, 0.001, 0.004, 0]), -0.0050, 0.0050), 0.0004))

for name in PARTS:
    print(f'  {name:10s}', sum(len(m.pos) for m in made if m.part[0] == number(name)), 'triangles')
mesh = Mesh.join(*made)
print('  altogether', len(mesh.pos))
is_ = lambda *names: np.isin(mesh.part, [number(n) for n in names])

# ================================================================ the sheet, and the shade in the corners
WEIGHT = dict(receiver=1.05, jacket=1.05, old=1.35, new=1.35, cap=1.5, old2=1.7, new2=1.7, rearsight=1.7, front=1.4, hoop=1.4, bead=1.4, round=1.2, twine=0.75, mag=0.80, follower=0.35, foot=0.5, rods=0.5, bar=0.3, cork0=0.7, cork1=0.7, cork2=0.7, inbarrel=0.35, clamp=0.8,
              guard=0.7, screws=1.2, spring=0.4, bore=0.7, breech=0.7, barrel=1.05, bolt=0.9)
names = np.array(sorted(PARTS, key=PARTS.get))


def weight(m):
    w = np.array([WEIGHT.get(n, 1.0) for n in names])[m.part]
    f = unit(np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0]))
    mid = m.pos.mean(1) - np.array([0, AXIS, 0])
    r = np.hypot(mid[:, 0], mid[:, 1])
    within = np.isin(names[m.part], ('receiver', 'clamp', 'frame')) & ((f[:, 0] * mid[:, 0] + f[:, 1] * mid[:, 1] < -0.5 * r) & (r < 0.0186) | (np.abs(m.pos.mean(1)[:, 0]) < 0.0116) & (np.abs(mid[:, 2] - MAG[2]) < 0.0184) & (m.pos.mean(1)[:, 1] < 0.004))
    # An island goes as a whole: what lies in the inside gets little.
    return np.where(within, 0.28, w)


mesh, sheet, p = relay([(mesh, None)], weight)
sheet.part = sheet.part.astype(np.int16)
part = sheet.part
X, Y, Z = (sheet.pos[..., i] for i in range(3))
on = lambda *n: np.isin(part, [number(q) for q in n])
moving, loose_ = ('bolt', 'handle'), ('mag', 'follower', 'round')
# What moves throws no shade on what stays, or it would be left behind there.
body = ~is_(*moving, *loose_)
for with_, for_ in ((body, ~on(*moving, *loose_)), (~is_(*loose_), on(*moving)), (is_(*loose_), on(*loose_))):
    p.shade = np.where(for_, shaded(mesh.pick(with_), reach=0.022), p.shade)
print('  shade baked')
CORKS, BRASSY = ('cork0', 'cork1', 'cork2'), ('new', 'new2', 'bead', 'round')
metal = sheet.on & ~on('twine', *CORKS)
p.metal = metal.astype(np.float32)
b = Bench(sheet, p)


def far_(k):
    """Around the axis of the gun, from the top to the right, and how far from it, for the dots of k."""
    return np.arctan2(X[k], Y[k] - AXIS), np.hypot(X[k], Y[k] - AXIS)


def full(k, v):
    out = np.zeros((N, N), np.float32)
    out[k] = v
    return out


def paint(k, much, base=None, rough=None, metal_=None):
    """Paint.to() for the dots of k alone, everything given for those: the sheet is large, and what is worked on is small."""
    much = np.broadcast_to(np.clip(np.asarray(much, np.float32), 0, 1), (int(k.sum()),))
    if base is not None:
        base = np.asarray(base, np.float32)
        p.base[k] = mix(p.base[k], base, much[:, None])
    if rough is not None:
        p.rough[k] = mix(p.rough[k], rough, much)
    if metal_ is not None:
        p.metal[k] = mix(p.metal[k], metal_, much)


chance = lambda k: (b.broad[k], b.middle[k], b.small[k])
receiver_ = on('receiver')
ang, far = far_(receiver_)
b.inside[receiver_] |= (far < BORE + 0.0004) & (Y[receiver_] > 0.004) | (np.abs(X[receiver_]) < 0.0118) & (np.abs(Z[receiver_] - MAG[2]) < 0.0186) & (Y[receiver_] < 0.006)
outside = receiver_ & ~b.inside
b.wear(metal & ~on(*BRASSY, 'old', 'old2', 'bolt', 'spring', 'bore', 'breech', 'jacket', 'inbarrel'), mesh, holes=np.array([[s * 0.0128, y, z, r] for s in (-1, 1) for z, y, r in ((0.0215, 0.0012, 0.0028), (-0.0880, -0.0045, 0.0030))]))
# No edge is worn the same all along: here and there it is still blue, and corners go first.
part_way = smooth(-0.55, 0.65, 0.9 * b.middle + 0.7 * b.broad)
b.fine *= 0.50 + 0.75 * part_way
b.edge *= 0.50 + 0.70 * part_way
del part_way
# What little light there is falls on the cartridges between the lips.
k = on('round')
p.shade[k] = 0.5 + 0.5 * p.shade[k]
print('  worn edges found')


# ================================================================ steel
def steel():
    hands = 0.8 * on('cap') + 0.6 * on('frame') + 0.7 * on('collar', 'clamp') + 0.3 * on('jacket')
    hands[receiver_] = 0.55 * smooth(0.012, 0.020, np.abs(X[receiver_])) * smooth(-0.075, -0.02, Z[receiver_]) + 0.35 * smooth(0.004, -0.03, Y[receiver_])
    # Where the other hand rests while it is carried, over the tube in front of the sights.
    hands[receiver_] += 1.1 * smooth(-0.098, -0.080, Z[receiver_]) * smooth(-0.004, -0.030, Z[receiver_]) * smooth(1.5, 0.9, np.abs(ang)) * (far > TUBE - 0.0003)
    rub = np.zeros((N, N), np.float32)
    rub[receiver_] = 0.55 * (np.abs(ang - math.radians(73.3)) < 0.34) * (Z[receiver_] > -0.10) * (Z[receiver_] < -0.005)
    b.blued(metal & ~on(*BRASSY, 'old', 'old2', 'bolt', 'spring', 'bore', 'breech', 'mag', 'follower', 'catch', 'rods', 'bar', 'guard', 'foot'), hands.astype(np.float32), rub, 0.2 * on('weld'), keep=0)
    # The rods and the guard have been wet more often than oiled.
    b.blued(on('rods', 'bar', 'guard', 'foot'), 0.5, 0, 0.35, keep=0, base=('#4d4f50', '#524b43'))
    # The magazine is phosphated, grey and dull, and the well has drawn its stripes on it.
    b.blued(on('mag', 'follower', 'catch'), 0.3, 0, 0.1, keep=0, base=('#474a48', '#4b473f'), rust=0.8)
    m = on('mag', 'follower')
    _, mid, _ = chance(m)
    down = noise(sheet.pos[m] * np.array([1, 0.045, 1]), 0.0035, 3, 44)
    p.rough[m] = np.clip(p.rough[m] + 0.16, 0, 0.9)
    paint(m, 0.8 * smooth(-0.090, -0.050, Y[m]) * smooth(0.0085, 0.0104, np.abs(X[m])) * smooth(0.05, 0.75, down + 0.25 * mid), tone('#9d988f'), 0.34)


def white():
    b.white(on('bolt', 'breech'), 0.25)
    b.white(on('spring'), 0.34)
    k = on('breech', 'barrel', 'collar', 'bore', 'spring', 'inbarrel')
    a, r = far_(k)
    z, mid = Z[k], b.middle[k]
    is__ = lambda *n: np.isin(part[k], [number(q) for q in n])
    bore = is__('bore') | is__('barrel') & (r < 0.0060)
    paint(k, 1.0 * bore, tone('#8d8a84') * (1 + 0.18 * b.along[k] + 0.08 * mid)[:, None], np.clip(0.20 + 0.06 * b.along[k], 0.1, 1), 1.0)
    soot = 0.55 * bore * smooth(-0.375, -0.399, z) + is__('bore') * smooth(-0.355, -0.338, z) + is__('barrel') * (r > 0.006) * (0.55 * smooth(-0.3955, -0.4000, z) + 0.15) + 0.5 * is__('collar') * smooth(-0.3565, -0.3578, z) + 0.6 * is__('spring') + 0.7 * is__('breech') * (r < 0.0070)
    paint(k, soot * (0.8 + 0.5 * mid), tone('#1a1817'), 0.66, 0.4)
    # The mouth is polished by every rag that went through it.
    paint(k, is__('barrel') * (z < -0.3990) * (r > 0.0060) * 0.75 * smooth(-0.6, 0.6, mid + 0.4), tone('#a39c92'), 0.30, 1.0)
    # Grease and powder where the empty cases fly out.
    k = outside
    a, _ = far_(k)
    paint(k, 0.4 * np.exp(-(((a - math.radians(63)) / 0.55) ** 2 + ((Z[k] + 0.124) / 0.024) ** 2)) * smooth(-0.6, 0.7, b.middle[k]), tone('#1a1817'), 0.70, 0.4)


def claw():
    k = on('bolt') & (Z < -0.1080)
    a, r_ = far_(k)
    k[k] = r_ > 0.0145
    a, _ = far_(k)
    u, v = np.abs((a - math.radians(62)) * 15.7) - 2.6, np.abs(Z[k] * 1000 + 138) - 17
    d = np.where((u > 0) & (v > 0), np.hypot(u, v), np.maximum(u, v))
    b.high[k] -= 3e-4 * smooth(0.45, 0.15, np.abs(d))
    paint(k, smooth(0.40, 0.18, np.abs(d)) * 0.9, tone('#141210'), 0.6, 0.6)
    paint(k, smooth(-0.3, -0.6, d) * 0.55, tone('#5d5a55'), 0.36)
    pin = np.hypot((a - math.radians(62)) * 15.7, Z[k] * 1000 + 131)
    paint(k, smooth(0.35, 0.12, np.abs(pin - 1.1)) * 0.8, tone('#1a1816'), 0.6)


steel()
white()
claw()

# ================================================================ the net
AA, BB = ARC * NET * 1000, HALF * 1000       # half a mesh in mm, around and along
D, L = AA * BB / math.hypot(AA, BB), math.hypot(AA, BB)


def meshes(ang, z):
    """For every dot: how far beside the middle of its cord and how far along it, in mm, and how far from the next knot, around and along."""
    U, V = ang / ARC + (z - NET0) / HALF, ang / ARC - (z - NET0) / HALF
    du, dv = U % 2 - 1, V % 2 - 1
    first = np.abs(du) < np.abs(dv)
    return np.where(first, du, dv) * D, np.where(first, V, U) * L / 2, (du + dv) / 2 * AA, (du - dv) / 2 * BB


def strands(side, far, lay, steep=0.36):
    """The lay of a rope, side: -1 to 1 across it. 0 in the grooves between the strands, 1 on top of them."""
    turn = np.abs(((far / lay - side * steep) % 1) * 2 - 1)
    return np.sqrt(np.clip(1 - (1 - turn) ** 3, 0, 1))


def small_knot(size, wide=11, tall_=13, fine=40):
    """The same knot small: its ropes as heights seen from above, in mm. kind 1 for the new twine."""
    q = Plate(wide, tall_, fine)
    q.high[:] = -9
    for ink, line in ((0, OLD), (1, NEW)):
        c = bend(line, 700) * np.array([1, 1, 0.78]) * size
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
        way = unit(np.gradient(c[:, :2], axis=0))
        r = THICK * size
        for i in range(0, 700):
            if abs(c[i, 0]) > wide / 2 + r or abs(c[i, 1]) > tall_ / 2 + r:
                continue
            at, gx, gy = q.grid(c[i, :2] - r, c[i, :2] + r)
            if not gx.size:
                continue
            ex, ey = gx - c[i, 0], gy - c[i, 1]
            d = np.hypot(ex, ey)
            h = c[i, 2] + np.sqrt(np.clip(r * r - d * d, 0, None)) - 0.22 * r * (1 - strands((way[i, 0] * ey - way[i, 1] * ex) / r, s[i], 2.6 * r))
            up = (d < r) & (h > q.high[at])
            q.high[at] = np.where(up, h, q.high[at])
            q.kind[at] = np.where(up, ink, q.kind[at])
    q.inside = q.high > -5
    return q


def lie(plate, x, y):
    """Heights in mm, whether there is something, and what is new, for places in mm on a plate."""
    q = plate.px(np.stack([x, y], -1))
    at = [q[:, 1] - 0.5, q[:, 0] - 0.5]
    return tuple(ndimage.map_coordinates(v.astype(np.float32), at, order=1, cval=c) for v, c in ((plate.high, -9), (plate.inside, 0), (plate.kind == 1, 0)))


# One mesh was torn and is done again, in brass: on the upper left, between the housing and the hand.
MEND = (-math.pi / 6, NET1 - HALF)


def jacket():
    k = on('jacket') & ~b.inside
    ang, far = far_(k)
    k[k] = far > NET - 0.0012
    ang, _ = far_(k)
    z = Z[k]
    wide, mid, fine = chance(k)
    side, run, kx, kz = meshes(ang, z)
    half = 2.55
    fade = np.clip(0.30 + 0.70 * smooth(-0.330, -0.235, z + 0.012 * wide), 0, 1)
    lay = strands(np.clip(side / half, -1, 1), run, 3.4, 0.75)
    flat_ = np.clip(1 - np.abs(side) / half, 0, 1)
    h, there, new = lie(small_knot(0.215), kx, kz)
    knot = (there > 0.5) & (np.hypot(kx * 1.05, kz * 0.9) < 3.7)
    b.high[k] += np.where(knot, np.clip(h * 0.75, -0.4, 2.0) * 1e-3, -0.30e-3 * (1 - lay) * smooth(0, 0.12, flat_)) * fade
    top_ = np.where(knot, np.clip(h / 1.05, 0, 1), lay * smooth(0.10, 0.75, flat_) * (0.45 + 0.55 * smooth(1.5, 4.2, np.hypot(kx, kz * 0.9))))
    paint(k, np.clip(1 - top_, 0, 1) * fade * 0.85, tone('#121110'), 0.70, 0.6)
    paint(k, smooth(0.55, 1.0, top_) * np.clip(0.62 + 0.55 * mid + 0.25 * wide, 0, 1) * 0.85, tone('#a9a49a') * (1 + 0.10 * fine[:, None]), 0.32 + 0.06 * fine, 1.0)
    da, db = ((ang - MEND[0] + math.pi) % (2 * math.pi) - math.pi) / ARC, (z - MEND[1]) / HALF
    u, v = da + db, da - db
    mine = (np.abs(np.abs(u) - 1) < 0.38) & (np.abs(v) < 1.0) | (np.abs(np.abs(v) - 1) < 0.38) & (np.abs(u) < 1.0)
    ends = np.minimum(np.hypot((np.abs(da) - 1) * AA, db * BB), np.hypot(da * AA, (np.abs(db) - 1) * BB)) < 5.0
    yellow = ndimage.gaussian_filter(full(k, np.where(knot, ends & (new > 0.5), mine)), 0.7)[k]
    paint(k, yellow, tone('#c0924a') * (1 + 0.10 * mid + 0.08 * fine)[:, None], 0.30 + 0.06 * mid, 1.0)
    paint(k, yellow * np.clip(1 - top_, 0, 1) * 0.8, tone('#2a1a0a'), 0.62, 0.7)


def big_knots():
    """Bright on the strands, dark between them."""
    for name, (line, thick) in LIES.items():
        k = on(name)
        _, mid, fine = chance(k)
        up = smooth(0.86, 1.0, cKDTree(bend(line, 1500)).query(sheet.pos[k])[0] / thick)
        new = name.startswith('new')
        paint(k, 1.0, (tone('#c0924a') if new else tone('#a29d93')) * (1 + 0.10 * mid + 0.08 * fine)[:, None], np.clip((0.27 if new else 0.30) + 0.06 * mid + 0.05 * fine, 0.1, 1), 1.0)
        paint(k, (1 - up) * 0.72, tone('#1f1408') if new else tone('#121110'), 0.60, 0.8)
        paint(k, smooth(0.95, 0.45, p.shade[k]) * 0.65, tone('#140e08'), 0.66, 0.7)


def ground(wide, tall_, pitch=5.2):
    """The ground of the panel and of the cap: a fine net, sunk and dark."""
    q = Plate(wide, tall_, 24)
    gx, gy = np.meshgrid((np.arange(q.w) + 0.5) / 24 - wide / 2, tall_ / 2 - (np.arange(q.h) + 0.5) / 24)
    u, v = (gx / (pitch * 0.5) + gy / (pitch * 0.72)) % 2 - 1, (gx / (pitch * 0.5) - gy / (pitch * 0.72)) % 2 - 1
    w = 0.20
    line = np.maximum(np.sqrt(np.clip(1 - (u / w) ** 2, 0, 1)), np.sqrt(np.clip(1 - (v / w) ** 2, 0, 1)))
    knot = np.clip(1 - np.hypot(u, v) / 0.48, 0, 1)
    q.high = (-0.34 + 0.20 * line + 0.22 * np.sqrt(knot)).astype(np.float32)
    q.touch = np.clip(0.34 * line + 0.3 * knot, 0, 1).astype(np.float32)
    q.inside[:] = True
    return q


def sunk(k, plate, x, y):
    b.relief(plate, k, full(k, x[k] * 1000), full(k, y[k] * 1000), silver='#77736b')


jacket()
big_knots()
sunk(receiver_ & (np.abs(X - FLOOR) < 0.0004) & (sheet.nor[..., 0] < -0.9), ground(50, 56), Z - KNOT[2], Y - KNOT[1])
sunk(on('cap') & (np.hypot(X, Y - AXIS) < 0.0151) & (sheet.nor[..., 2] > 0.9) & (Z < 0.0464), ground(34, 34, 4.4), X, Y - AXIS)
print('  the net is in')


# ================================================================ the sleeve: the net runs on over it, cut with a graver, and gets thin towards the rear
def sleeve():
    k = outside & (Z < REAR - 0.0008) & (Z > FRONT + 0.0010) & (np.abs(sheet.nor[..., 2]) < 0.5)
    ang, far = far_(k)
    k[k] = np.abs(far - SLEEVE) < 0.0004
    ang, _ = far_(k)
    wide, mid, fine = chance(k)
    side, run, x, y = meshes(ang, Z[k])
    line = lambda at, w: np.clip(1 - np.abs(at) / w, 0, 1)
    gone = smooth(-0.092, -0.165, Z[k] + 0.016 * wide)
    cut = np.maximum(line(np.abs(side) - 1.25, 0.26) * 0.15, line((((run - side * 1.3) / 1.55) % 1 - 0.5) * 1.55, 0.22) * (np.abs(side) < 1.15) * 0.11)
    h, there, _ = lie(small_knot(0.17, 9, 10), x, y)
    close = smooth(4.2, 3.2, np.hypot(x * 1.05, y * 0.9))
    cut = (-cut * (1 - close) + np.where(there > 0.5, np.clip(h * 0.35, -0.2, 0.4) - 0.16, -0.05) * close) * gone
    b.high[k] += cut * 1e-3
    paint(k, smooth(0.02, 0.10, -cut) * 0.62 * smooth(-0.9, 0.3, mid + 0.4), tone('#a7a196'), 0.40, 1.0)
    paint(k, smooth(0.11, 0.18, -cut) * 0.7, tone('#161412'), 0.68, 0.4)


# ================================================================ words, and what it is booked under
def written():
    words = Plate(88, 13, 24)
    words.engrave(words.text('MEND WHAT YOU TEAR', 0, 2.4, 3.8, gap=0.46), 0.36, 1.1)
    words.engrave(words.text('PROPERTY OF THE NET LOFT · No. 2', 0, -3.3, 2.2, gap=0.26), 0.30, 1.1)
    k = outside & (Z > REAR + 0.002) & (Z < 0.002) & (X < 0.004)
    a, r = far_(k)
    k[k] = r > TUBE - 0.0003
    a, _ = far_(k)
    b.letters(words, k, full(k, (Z[k] + 0.0510) * 1000), full(k, (a - math.radians(-52)) * TUBE * 1000))
    sign = Plate(44, 46, 24)
    sign.touch = ndimage.gaussian_filter(np.maximum(sign.text('LOFT', 0, 11.0, 7.4, 'stardos-stencil.woff2', gap=0.5), sign.text('2', 0, -6.5, 17.0, 'stardos-stencil.woff2')), 1.2)
    k = receiver_ & (X > 0.0140) & (sheet.nor[..., 0] > 0.9) & (Y < 0.004)
    b.stencil(sign, k, full(k, -(Z[k] - MAG[2]) * 1000), full(k, (Y[k] + 0.0215) * 1000), left=0.34)


def tally():
    """One mesh for each, scratched into the magazine with a netting needle."""
    plate, r = Plate(24, 66, 24), np.random.default_rng(11)
    for i in range(16):
        x, y = -5.2 + (i % 3) * 5.2 + r.normal(0, 0.8), 25 - (i // 3) * 8.2 - (i % 3) * 1.4 + r.normal(0, 1.1)
        w, h, t = 2.0 + r.normal(0, 0.4), 3.0 + r.normal(0, 0.55), r.normal(0, 0.22)
        q = [(x + a * w + b_ * t * h, y + b_ * h - a * t * w) for a, b_ in ((r.normal(-0.1, 0.12), 1.2), (1, r.normal(0, 0.15)), (r.normal(0, 0.15), -1.1), (-1.05, r.normal(0, 0.15)), (r.normal(0.2, 0.15), 1.15))]
        for a, b_ in zip(q, q[1:]):
            plate.stroke([a, b_], 0.30 + 0.16 * r.random(), 0.08 + 0.09 * r.random(), (0.7, 0.1), n=40)
    k = on('mag') & (X < -0.0090) & (sheet.nor[..., 0] < -0.55)
    _, mid, _ = chance(k)
    cut = b.lay(plate, k, full(k, (Z[k] - MAG[2]) * 1000), full(k, (Y[k] + 0.148) * 1000))[0][k]
    b.high[k] += cut
    paint(k, smooth(0.02e-3, 0.08e-3, -cut) * np.clip(0.75 + 0.4 * mid, 0, 1), tone('#aaa498'), 0.38, 1.0)


def hollow():
    """Where no rag gets to: old oil and powder in the well and in the tube, so that one looks into the dark there."""
    k = receiver_ & b.inside
    _, mid, _ = chance(k)
    well = Y[k] < 0.004
    much = np.where(well, 0.55 + 0.35 * smooth(-0.054, -0.040, Y[k]), 0.45) + 0.12 * mid
    paint(k, much, tone('#12100e'), 0.62, 0.5)


def grained():
    """The last pass of the emery cloth: along the gun on all that was turned, and too fine to see for itself."""
    k = metal & ~on(*BRASSY, 'old', 'old2')
    g = np.random.default_rng(5).normal(0, 1, (N // 2, N // 2)).astype(np.float32)
    g = np.repeat(np.repeat(ndimage.gaussian_filter(g, 0.6), 2, 0), 2, 1)[k]
    p.rough[k] = np.clip(p.rough[k] + 0.035 * g, 0.08, 1)
    p.base[k] *= (1 + 0.05 * g)[:, None]


def knurled():
    k = on('cap') & (Z > 0.0336) & (Z < 0.0462)
    a, r = far_(k)
    k[k] = r > 0.0200
    a, _ = far_(k)
    u, v = (a * 0.0206 + (Z[k] - 0.04) * 0.9) / 0.0011, (a * 0.0206 - (Z[k] - 0.04) * 0.9) / 0.0011
    n = np.minimum(np.abs(u % 1 - 0.5), np.abs(v % 1 - 0.5)) * 2
    b.high[k] -= 2.2e-4 * (1 - smooth(0, 0.7, n))
    paint(k, smooth(0.45, 0.0, n) * 0.8, tone('#141311'), 0.66, 0.6)
    paint(k, smooth(0.55, 0.95, n) * (0.55 + 0.5 * b.middle[k]), tone('#a19c92'), 0.33)


def sighted():
    # Fine lines across the leaf, so that no lamp shines in the eye.
    k = on('rearsight') & (sheet.nor[..., 2] > 0.8) & (Z > 0.0255)
    y = Y[k] * 1000
    f = np.abs((y / 0.85) % 1 - 0.5) * 2
    inside_ = smooth(6.9, 6.3, np.abs(X[k]) * 1000) * smooth(43.0, 44.5, y) * smooth(56.9, 56.2, y) * (1 - (np.abs(X[k]) < 0.0034) * smooth(51.6, 52.4, y))
    b.high[k] -= 1.3e-4 * (1 - f) * inside_
    paint(k, inside_ * (0.35 + 0.5 * smooth(0.5, 0.1, f)), tone('#191a1b'), 0.60)


def cartridges():
    b.brass(on('bead', 'round'))
    k = on('round')
    paint(k, 1.0 * (Z[k] < -0.1205 - 0.01895), tone('#8d6148') * (1 + 0.1 * b.middle[k])[:, None], 0.32, 1.0)


# ================================================================ tarred twine
def tarred():
    k = on('twine')
    wide, mid, _ = chance(k)
    t = np.clip((top[1] - Y[k]) / (top[1] - foot[1]), -0.05, 1.05)
    a = np.arctan2(X[k] / 0.0140, (Z[k] - (0.0060 + 0.0165 * t + 0.0022 * np.sin(t * math.pi))) / 0.0205)
    f = t * LONG / TWINE - a / (2 * math.pi)
    turn, f = np.floor(f), f % 1
    # No turn lies strand on strand with the one below it.
    crest, arc = np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1)), a * (17.5 + 0.35 * np.sin(turn * 2.4)) + (turn * 0.618 % 1) * 4.2
    st = strands(2 * f - 1, arc, 4.2, 0.62)
    hair = noise(np.stack([arc * 0.10 + f * 1.3, f * 4.5, t * 40], -1), 0.55, 2, 9)
    b.high[k] += -2.4e-4 * (1 - st) + 4.0e-5 * hair
    paint(k, 1.0, mix(tone('#17100b'), tone('#2f2116'), smooth(-0.5, 0.7, wide + 0.5 * hair)[:, None]), 0.50 + 0.12 * mid + 0.08 * hair, 0.0)
    paint(k, smooth(0.55, 0.98, crest * st) * np.clip(0.30 + 0.9 * wide + 0.5 * mid + 0.4 * hair, 0, 1) * 0.75, tone('#6b5440') * (1 + 0.25 * hair)[:, None], 0.60)
    paint(k, np.clip(1 - st, 0, 1) * 0.6, tone('#0b0705'), 0.72)
    paint(k, smooth(0.85, 0.35, crest) * 0.95, tone('#070504'), 0.78)


# ================================================================ cork that has been in the sea for years
def cork():
    k = on(*CORKS)
    wide, mid, fine = chance(k)
    at = sheet.pos[k]
    grain, crumb = noise(at * np.array([1, 0.55, 1]), 0.0050, 4, 31), noise(at, 0.0011, 2, 33)
    # Dark pores run through it from the bark, longer than wide.
    pores = smooth(0.52, 0.80, noise(at * np.array([1, 0.35, 1]), 0.0034, 2, 35) + 0.25 * crumb)
    paint(k, 1.0, mix(tone('#6f4c2c'), tone('#a27a4d'), smooth(-0.7, 0.6, grain + 0.35 * crumb + 0.3 * wide)[:, None]) * (1 + 0.22 * crumb)[:, None], 0.86, 0.0)
    paint(k, smooth(0.1, 0.9, wide + 0.5 * mid) * 0.35, tone('#857a68'), 0.9)
    # A band of paint around the middle one, by which every boat knew its own net.
    band = np.isin(part[k], [number('cork1')]) * smooth(5.2, 4.8, np.abs((at[:, 1] + 0.0353) * 1000 + 0.35 * mid)) * smooth(-0.75, -0.45, 0.8 * crumb + 0.5 * grain + 0.5 * fine)
    paint(k, band * (0.86 + 0.1 * mid), tone('#6e2c22') * (1 + 0.10 * crumb)[:, None], 0.74)
    paint(k, pores * 0.9, tone('#21140b'), 0.95)
    b.high[k] -= pores * 3.0e-4 + 0.8e-4 * smooth(0.1, 0.7, -grain) - 0.5e-4 * crumb
    paint(k, smooth(0.9, 0.4, p.shade[k]) * 0.6, tone('#1d120a'), 0.9)


for work in (sleeve, written, tally, knurled, sighted, cartridges, tarred, cork, hollow, grained):
    work()

# ================================================================ done
pictures = b.pictures()
nodes = dict(body=(mesh.pick(~is_(*moving, *loose_)), np.zeros(3)), bolt=(mesh.pick(is_(*moving)), BOLT), mag=(mesh.pick(is_(*loose_)), MAG))
write(TO, 'smg', nodes, dict(sight=(0, 0.0595, 0.020), muzzle=(0, AXIS, -0.400), eject=(0.022, 0.034, -0.120)), pictures, (92, 93, 87))
