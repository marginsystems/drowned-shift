"""Longshoreman, the lever rifle of the dock gang. From "Henry Lever-Action Rifle" by Zverev Kirill, CC BY 4.0: its lines, its wood and its checkering.
What moves, the barrel, the sights and the receiver are cut anew here. Its idea: a cargo hook, wound with the rope that it is worked with."""
import math
import os
import sys
import bpy  # noqa: F401  mathutils only comes with it
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
from scipy import ndimage
from scipy.spatial import cKDTree
import emblems
from engrave import Plate, curve, smooth
from finish import Bench
from shop import N, Mesh, field, lathe, loose, mix, noise, read, relay, rounder, scratches, shaded, skins, tone, write

RAW = os.path.join(sys.argv[1], 'weapons/lever-longshoreman/scene.gltf')
TO = sys.argv[2]
(STOCK, FOREND, RECEIVER, BARREL, BORE, TUBE, CAP, BAND, LEVER, CORD, HAMMER, TRIGGER, BOLT, WELL, LUG, TANG, BUTT, LEAF, HORN, RAMP, BEAD, SHELL, CHAMBER, CARRIER, PIN) = range(25)
BORE_Y, TUBE_Y = 0.0365, 0.0156
PIVOT, COCK = np.array([0, -0.022, -0.075]), np.array([0, 0.008, -0.022])
HOME = np.array([-0.03, -0.12, -0.06])
LINES = []      # edges that wear: (points, how much, piece)


# ---------------------------------------------------------------- cutting metal
def rounded(points, r=0.002, n=5):
    """A polygon (k, 2) with its corners rounded off. r: one radius, or one for each corner."""
    p, out = np.asarray(points, float), []
    r = np.broadcast_to(np.asarray(r, float), len(p))
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]
        u, v = a - b, c - b
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        t = min(r[i], lu * 0.48, lv * 0.48)
        if t < 1e-6:
            out.append(b)
            continue
        q0, q1 = b + u / lu * t, b + v / lv * t
        for s in np.linspace(0, 1, n):
            out.append((1 - s) ** 2 * q0 + 2 * s * (1 - s) * b + s ** 2 * q1)
    q = np.array(out)
    keep = np.linalg.norm(q - np.roll(q, 1, 0), axis=1) > 2e-6
    return q[keep]


def dense(line, step=1.2e-4):
    """A line in space with a point every `step` metres."""
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    s = np.linspace(0, far[-1], max(2, int(far[-1] / step)))
    return np.stack([np.interp(s, far, line[:, k]) for k in range(3)], 1)


def patch(P, M, U, part, skip=None):
    """A net of points (m, n, 3) with its normals and its place on the sheet, as triangles that look the way of their normals."""
    pos, nor, uv = [], [], []
    for i in range(P.shape[0] - 1):
        for k in range(P.shape[1] - 1):
            if skip is not None and skip[i, k]:
                continue
            c = [(i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k)]
            for t in ((0, 1, 2), (0, 2, 3)):
                a, b, d = (P[c[j]] for j in t)
                f = np.cross(b - a, d - a)
                if np.linalg.norm(f) < 1e-13:
                    continue
                if f @ sum(M[c[j]] for j in t) < 0:
                    t = t[::-1]
                pos.append([P[c[j]] for j in t]), nor.append([M[c[j]] for j in t]), uv.append([U[c[j]] for j in t])
    return Mesh(np.array(pos), np.array(nor), np.array(uv), np.full(len(pos), part))


def slab(outline, lo, hi, r, part, axis=0, holes=(), slots=(), cuts=(), wall=0.003, steps=4, worn=1.0, back=True):
    """A plate cut to an outline (a, b), its rim rounded by r (one number or one for each point), from lo to hi along `axis`. For axis 0 the outline is
    (z, y), for axis 2 it is (x, y). holes: outlines through the face at `hi`, with walls that go `wall` deep. slots: (from, to, half width) in points of the
    outline, left open in the rim. cuts: points where the rim starts a new piece on the sheet."""
    p = np.asarray(outline, float)
    if np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]) < 0:
        raise ValueError('the outline has to run against the clock')
    n = len(p)
    r = np.broadcast_to(np.asarray(r, float), n)
    d = np.roll(p, -1, 0) - p
    d /= np.linalg.norm(d, axis=1)[:, None]
    e = np.stack([d[:, 1], -d[:, 0]], 1)
    out = e + np.roll(e, 1, 0)
    out /= np.maximum(np.linalg.norm(out, axis=1), 1e-9)[:, None] ** 2 / 2       # a mitre
    long = np.linalg.norm(out, axis=1)
    out *= (np.minimum(long, 1.3) / long)[:, None]
    way = out / np.linalg.norm(out, axis=1)[:, None]

    def space(a, x):
        q = np.empty((*np.shape(x), 3)) if np.ndim(x) else np.empty(3)
        q[..., axis], q[..., 1] = x, a[..., 1]
        q[..., 2 if axis == 0 else 0] = a[..., 0]
        return q
    out_, face = [], p - out * r[:, None]
    # The rim.
    f = np.linspace(0, math.pi / 2, steps + 1)
    wide = sorted({w for *_, w in slots})
    mid = (lo + hi) / 2
    inner = [mid - w for w in wide[::-1]] + [mid + w for w in wide]
    col = steps * 2 + 2 + len(inner)
    P, M, U = np.zeros((n + 1, col, 3)), np.zeros((n + 1, col, 3)), np.zeros((n + 1, col, 2))
    far = np.r_[0, np.cumsum(np.linalg.norm(np.roll(p, -1, 0) - p, axis=1))]
    for i in range(n + 1):
        j = i % n
        a = [(p[j] + out[j] * r[j] * (math.sin(q) - 1), lo + r[j] * (1 - math.cos(q)), way[j] * math.sin(q), -math.cos(q)) for q in f]
        a += [(p[j], x, way[j], 0.0) for x in inner]
        a += [(p[j] + out[j] * r[j] * (math.sin(q) - 1), hi - r[j] * (1 - math.cos(q)), way[j] * math.sin(q), math.cos(q)) for q in f[::-1]]
        for k, (q, x, m, s) in enumerate(a):
            P[i, k], M[i, k] = space(q, x), space(m, s)
        U[i, :, 0] = far[i]
        U[i, :, 1] = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[i], axis=0), axis=1))]
    skip = np.zeros((n, col - 1), bool)
    for a, b, w in slots:
        x = [lo + r.max()] + inner + [hi - r.max()]
        for k in range(steps, col - 1 - steps):
            m = (P[a, k, axis] + P[a, k + 1, axis]) / 2
            if abs(m - mid) < w:
                skip[a:b, k] = True
    ends = [0, *sorted(cuts), n]
    for a, b in zip(ends, ends[1:]):
        out_.append(patch(P[a:b + 1], M[a:b + 1], U[a:b + 1] + np.array([0, a * 0.01]), part, skip[a:b]))
    if worn:
        k = steps // 2 + 1
        for c in (k, col - 1 - k):
            LINES.append((dense(P[:, c]), worn, part))
    # The two faces.
    for x, s in ((lo, -1), (hi, 1)) if back else ((hi, 1),):
        rings = [face] + ([np.asarray(h, float) for h in holes] if s > 0 else [])
        q = np.concatenate(rings)
        tri = np.array(tessellate_polygon([[Vector((a, b, 0)) for a, b in g] for g in rings]))
        a, b, c = (q[tri[:, k]] for k in range(3))
        area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
        tri = tri[np.abs(area) > 1e-13]
        P = space(q[tri], np.full(tri.shape, x))
        want = np.zeros(3)
        want[axis] = s
        bad = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]) @ want < 0
        tri[bad] = tri[bad][:, ::-1]
        out_.append(Mesh(space(q[tri], np.full(tri.shape, x)), np.tile(want, (len(tri), 3, 1)), q[tri] + np.array([0, 10.0 * s]), np.full(len(tri), part)))
    for h in holes:
        h = np.asarray(h, float)
        m = len(h)
        t = np.roll(h, -1, 0) - np.roll(h, 1, 0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        c = h.mean(0)
        w = np.stack([-t[:, 1], t[:, 0]], 1)
        w *= np.sign(np.sum((c - h) * w, 1))[:, None]        # into the hole
        P, M, U = np.zeros((m + 1, 5, 3)), np.zeros((m + 1, 5, 3)), np.zeros((m + 1, 5, 2))
        far = np.r_[0, np.cumsum(np.linalg.norm(np.roll(h, -1, 0) - h, axis=1))]
        for i in range(m + 1):
            j = i % m
            for k, q in enumerate((0, math.pi / 4, math.pi / 2, math.pi / 2)):
                b = 0.0007
                P[i, k] = space(h[j] + w[j] * b * math.sin(q), hi - b * (1 - math.cos(q)) if k < 3 else hi - wall)
                M[i, k] = space(w[j] * math.sin(q), math.cos(q))
            P[i, 4], M[i, 4] = P[i, 3], M[i, 3]
            U[i, :, 0], U[i, :, 1] = far[i], np.array([0, 0.0005, 0.001, wall, wall])
        out_.append(patch(P, M, U, part))
        LINES.append((dense(P[:, 1]), 0.7 * worn, part))
    return Mesh.join(*out_)


def sweep(path, wide, thick, r, part, n=120, closed=False, steps=4, worn=0.0, cuts=(), flat=False, straight=False):
    """A bar along a line (z, y) in the middle plane of the gun. wide, thick: half of it, a number or values along the line. r: how round its edges are."""
    c = np.asarray(path, float) if straight else curve(np.vstack([path, path[:1]]) if closed else path, n)
    n = len(c)
    t = np.linspace(0, 1, n)
    val = lambda v: np.interp(t, np.linspace(0, 1, len(v)), v) if np.ndim(v) else np.full(n, float(v))
    wide, thick, r = val(wide), val(thick), val(r)
    way = np.gradient(c, axis=0)
    if closed:
        way[0] = way[-1] = c[1] - c[-2]
    way /= np.linalg.norm(way, axis=1)[:, None]
    up = np.stack([-way[:, 1], way[:, 0]], 1)
    a = np.concatenate([np.linspace(q, q + math.pi / 2, steps + 1) for q in (0, math.pi / 2, math.pi, math.pi * 1.5)] + [[0]])
    sx = np.concatenate([np.full(steps + 1, s) for s in (1, -1, -1, 1)] + [[1]])
    sy = np.concatenate([np.full(steps + 1, s) for s in (1, 1, -1, -1)] + [[1]])
    a, sx, sy = (np.roll(v[:-1], -(steps + 1) * 3) for v in (a, sx, sy))    # the seam lies on the lower side
    a, sx, sy = (np.r_[v, v[:1]] for v in (a, sx, sy))
    P, M, U = np.zeros((n, len(a), 3)), np.zeros((n, len(a), 3)), np.zeros((n, len(a), 2))
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    for i in range(n):
        q = min(r[i], wide[i], thick[i])
        x, y = sx * (wide[i] - q) + q * np.cos(a), sy * (thick[i] - q) + q * np.sin(a)
        P[i, :, 0], P[i, :, 1], P[i, :, 2] = x, c[i, 1] + up[i, 1] * y, c[i, 0] + up[i, 0] * y
        M[i, :, 0], M[i, :, 1], M[i, :, 2] = np.cos(a), up[i, 1] * np.sin(a), up[i, 0] * np.sin(a)
        U[i, :, 0], U[i, :, 1] = far[i], np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
    ends = [0, *cuts, n - 1]
    out = [patch(P[i:j + 1], M[i:j + 1], U[i:j + 1] + np.array([0, i * 0.01]), part) for i, j in zip(ends, ends[1:])]
    if worn:
        for k in range(steps // 2, len(a) - 1, steps + 1):
            LINES.append((dense(P[:, k]), worn, part))
    if not closed:
        for i, s in ((0, -1), (n - 1, 1)):
            m = np.array([0, way[i, 1] * s, way[i, 0] * s])
            mid = P[i, :-1].mean(0)
            tri = [[mid, P[i, k], P[i, k + 1]] for k in range(len(a) - 1) if np.linalg.norm(P[i, k + 1] - P[i, k]) > 1e-7]
            tri = np.array([q if np.cross(q[1] - q[0], q[2] - q[0]) @ m > 0 else q[::-1] for q in tri])
            out.append(Mesh(tri, np.tile(m, (len(tri), 3, 1)), np.stack([tri[..., 0], tri @ np.array([0, up[i, 1], up[i, 0]])], -1) + np.array([0, 5 + s]), np.full(len(tri), part)))
    return Mesh.join(*out)


def turned(points, sides, part, y=0.0, axis=None, **k):
    """lathe(), with its place on the sheet in metres."""
    p = np.array(points, float)
    long = np.linalg.norm(np.diff(p, axis=0), axis=1).sum()
    m = lathe(points, sides, (0, 0, 2 * math.pi * max(np.median(p[:, 1]), 0.6 * p[:, 1].max()), long), (0, y, 0) if axis is None else axis, **k)
    m.part[:] = part
    return m


def split(m, at, way=(0, 0, 1)):
    """Cuts the triangles where they cross a plane, so that a piece can be parted there."""
    d = m.pos @ np.asarray(way, float) - at
    over = (d.min(1) < -1e-7) & (d.max(1) > 1e-7)
    P, M, U, Q = [], [], [], []
    for i in np.nonzero(over)[0]:
        for side in (1, -1):
            ring = []
            for k in range(3):
                j = (k + 1) % 3
                a, b = d[i, k] * side, d[i, j] * side
                if a >= 0:
                    ring.append((m.pos[i, k], m.nor[i, k], m.uv[i, k]))
                if a * b < 0:
                    t = a / (a - b)
                    ring.append(tuple(v[i, k] + (v[i, j] - v[i, k]) * t for v in (m.pos, m.nor, m.uv)))
            for k in range(1, len(ring) - 1):
                P.append([ring[0][0], ring[k][0], ring[k + 1][0]]), M.append([ring[0][1], ring[k][1], ring[k + 1][1]]), U.append([ring[0][2], ring[k][2], ring[k + 1][2]]), Q.append(m.part[i])
    if not P:
        return m
    return Mesh.join(m.pick(~over), Mesh(np.array(P), np.array(M), np.array(U), np.array(Q)))


# ---------------------------------------------------------------- the wood of the model
raw = loose(read(RAW)['rifle'], 1e-3)
raw.pos, raw.nor = raw.pos * np.array([-0.01, 0.01, -0.01]) + np.array([0, -0.147, -0.163]), raw.nor * np.array([-1, 1, -1])
raw = raw.pick(raw.part == 0)
z = raw.pos.mean(1)[:, 2]
lo, hi = raw.uv.min(1), raw.uv.max(1)
within = lambda x0, y0, x1, y1: (lo[:, 0] > x0) & (lo[:, 1] > y0) & (hi[:, 0] < x1) & (hi[:, 1] < y1)
where = np.where((z < -0.166) & (within(0.11, 0.385, 0.36, 0.79) | within(0.42, 0.87, 0.49, 0.95)), FOREND, np.where(within(0.30, 0.225, 0.83, 0.87) & (z > -0.045), STOCK, -1))
raw.part = where
raw = raw.pick(where >= 0)
raw = rounder(raw, np.ones(len(raw.pos), bool), 9e-5)
for cut in (-0.1736, -0.0130, -0.0040, 0.0050, 0.0140, 0.0240, 0.0360, 0.045, 0.115):
    raw = split(raw, cut)
raw = raw.pick((raw.part == STOCK) | (raw.pos.mean(1)[:, 2] < -0.1736))
fore = raw.part == FOREND
bend = lambda z: -0.0095 * smooth(-0.022, 0.050, z).astype(float)


def crest(zs, up=1, wide=0.0035, axis=1):
    """The upper or the lower line of the stock, or with axis=0 how wide it is."""
    out, w = [], raw.pos[raw.part == STOCK]
    for q in zs:
        d = w[:, :, 2] - q
        best = -9.0
        for i in np.nonzero((d.min(1) <= 0) & (d.max(1) >= 0))[0]:
            for a, b in ((0, 1), (1, 2), (2, 0)):
                if d[i, a] * d[i, b] < 0:
                    c = w[i, a] + (w[i, b] - w[i, a]) * d[i, a] / (d[i, a] - d[i, b])
                    if abs(c[0]) < wide:
                        best = max(best, c[axis] * up)
        out.append(best * up)
    return np.array(out)


# The hand hangs lower than on the model, and where the stock meets the receiver the wood takes its shape and stands a hair above the steel.
zs = np.linspace(-0.0085, 0.046, 16)
lines = [crest(zs) + bend(zs), crest(zs, -1) + bend(zs), crest(zs, 1, 1.0, 0)]


def polar(P):
    x, y, z = P[..., 0], P[..., 1] + bend(P[..., 2]), P[..., 2]
    t, u = (np.where(z < zs[0], v[0] + (z - zs[0]) * (v[3] - v[0]) / (zs[3] - zs[0]), np.interp(z, zs, v)) for v in lines[:2])
    a, c, h = np.interp(z, zs, lines[2]), (t + u) / 2, (t - u) / 2
    return x, y, z, a, c, h, np.arctan2((y - c) / h, x / a), np.hypot((y - c) / h, x / a)


def fitted(P, far):
    """Where a point of the stock goes. far: how far it lies from the middle, 1 on an even oval."""
    x, y, z, _, c, h, ang, _ = polar(P)
    k = smooth(0.036, -0.004, z).astype(float)
    n = 2 + 3.2 * k
    box = far / (np.abs(np.cos(ang)) ** n + np.abs(np.sin(ang)) ** n) ** (1 / n)
    out = np.stack([np.cos(ang) * box * 0.01600, c + np.sin(ang) * box * h + 0.0021 * np.clip(np.sin(ang), 0, 1) ** 2, z], -1)
    return mix(np.stack([x, y, z], -1), out, k[..., None])


def widened(P, _):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    return np.stack([x * 1.13, np.where(y < 0.028, 0.028 - (0.028 - y) * 1.19, y), z], -1)


for on, to in ((fore, widened), (~fore, fitted)):
    P, M = raw.pos[on], raw.nor[on]
    far = np.minimum(polar(P)[-1], 1.0)
    side = np.cross(M, np.where(np.abs(M[..., 2:]) < 0.8, [[[0.0, 0, 1]]], [[[1.0, 0, 0]]]))
    side /= np.linalg.norm(side, axis=-1)[..., None]
    other = np.cross(M, side)
    e = 2e-4
    m = np.cross(to(P + side * e, far) - to(P - side * e, far), to(P + other * e, far) - to(P - other * e, far))
    raw.pos[on], raw.nor[on] = to(P, far), m / np.maximum(np.linalg.norm(m, axis=-1), 1e-15)[..., None]
joint = np.array([0, -0.0143, 0.0406]) / math.hypot(0.0143, 0.0406)       # the plane of the joint, looking back
at = joint @ np.array([0, 0.0168, -0.0062]) + 1e-4
raw = split(raw, at, joint)
raw = raw.pick((raw.part == FOREND) | (raw.pos.mean(1) @ joint > at))
# The forend is a little wider than the receiver: its end is closed with a face.
ends = []
for t in raw.pos[raw.part == FOREND]:
    on = np.abs(t[:, 2] + 0.1736) < 2e-6
    if on.sum() == 2:
        a, b = t[on]
        c = np.array([0, 0.0120, -0.1736])
        q = [a, b, c + (b - c) * 0.6], [a, c + (b - c) * 0.6, c + (a - c) * 0.6]
        ends += [g if np.cross(g[1] - g[0], g[2] - g[0])[2] > 0 else g[::-1] for g in map(np.array, q)]
ends = np.array(ends)
ends = ends[np.linalg.norm(np.cross(ends[:, 1] - ends[:, 0], ends[:, 2] - ends[:, 0]), axis=1) > 1e-11]
x, y, z = raw.pos[..., 0], raw.pos[..., 1], raw.pos[..., 2]
fore = raw.part == FOREND
mid = raw.pos.mean(1)[:, 2]
raw.uv += np.where(raw.part == STOCK, np.where(mid < 0.045, 1.0, np.where(mid < 0.115, 2.0, 0.0)), 0)[:, None, None]
print(f'  wood: {len(raw.pos)} triangles, forend {np.ptp(x[fore]):.4f} wide, y {y[fore].min():.4f} to {y[fore].max():.4f}')

# ---------------------------------------------------------------- the receiver
W = 0.0158
corners = [(-0.1745, -0.0068, 0.0012), (-0.1250, -0.0068, 0.02), (-0.0900, -0.0082, 0.02), (-0.0560, -0.0112, 0.02), (-0.0205, -0.0238, 0.0012),
           (-0.0062, 0.0168, 0.0012), (-0.0200, 0.0222, 0.010), (-0.0345, 0.0365, 0.010), (-0.0445, 0.0492, 0.0035), (-0.1500, 0.0492, 0.002), (-0.1540, 0.0470, 0.002), (-0.1745, 0.0470, 0.0008)]
shape = rounded([c[:2] for c in corners], [c[2] for c in corners], 6)
near = lambda z, y: int(np.argmin(np.hypot(shape[:, 0] - z, shape[:, 1] - y)))


def between(z0, z1, y, s):
    """Adds two points to the outline, on its upper or lower side, for the ends of a slot, and gives their numbers."""
    global shape
    for z in (z0, z1):
        k = [i for i in range(len(shape)) if min(shape[i, 0], shape[(i + 1) % len(shape), 0]) < z < max(shape[i, 0], shape[(i + 1) % len(shape), 0]) and (shape[i, 1] > 0.012) == (y > 0.012)][0]
        a, b = shape[k], shape[(k + 1) % len(shape)]
        shape = np.insert(shape, k + 1, a + (b - a) * (z - a[0]) / (b[0] - a[0]), 0)


between(-0.0960, -0.0375, 0.0, 1), between(-0.0078, -0.0452, 0.04, 1)
index = lambda z, up: min((i for i in range(len(shape)) if (shape[i, 1] > 0.012) == up), key=lambda i: abs(shape[i, 0] - z))
below, above = (index(-0.0960, False), index(-0.0375, False), 0.0050), (index(-0.0078, True), index(-0.0452, True), 0.0044)
soft = np.where(shape[:, 1] > 0.045, 0.0042, np.where(shape[:, 1] > 0.0150, 0.0034, 0.0024))
soft = np.where((shape[:, 0] < -0.1740) | ((shape[:, 0] > -0.0203) & (shape[:, 1] < 0.0166)), 0.0009, soft)
PORT = rounded([(-0.1420, 0.0282), (-0.0960, 0.0282), (-0.0960, 0.0432), (-0.1420, 0.0432)], 0.0060, 8)
receiver = slab(shape, -W, W, soft, RECEIVER, holes=[PORT], slots=[below, above], cuts=(index(-0.1255, False), index(-0.0206, False), index(-0.0063, True), index(-0.0447, True), index(-0.1500, True)), steps=6)


def trim(P):
    """The ends of the receiver get the round corners of its sides."""
    P = P.reshape(-1, 3)
    A, B = np.array([-0.0062, 0.0168]), np.array([-0.0205, -0.0238])
    d = (B - A) / np.linalg.norm(B - A)
    q = P[:, [2, 1]] - A
    off, run, long = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]), q @ d, np.linalg.norm(B - A)
    for on, v, r in ((P[:, 2] < -0.1700, 0.0470 - P[:, 1], 0.0042), (P[:, 2] < -0.1700, P[:, 1] + 0.0068, 0.0024), (off < 0.0013, run, 0.0034), (off < 0.0013, long - run, 0.0024)):
        a, b_ = np.abs(P[:, 0]) - (W - r), r - v
        far = np.hypot(a, b_)
        bad = on & (a > 0) & (b_ > 0) & (far > r)
        s = np.where(bad, r / np.maximum(far, 1e-9), 1)
        P[:, 0] = np.where(bad, np.sign(P[:, 0]) * (W - r + a * s), P[:, 0])
        shift = b_ - b_ * s
        if v is run or r == 0.0024 and on is not None and np.array_equal(v, long - run):
            way = d if v is run else -d
            P[:, 2], P[:, 1] = P[:, 2] + np.where(bad, shift * way[0], 0), P[:, 1] + np.where(bad, shift * way[1], 0)
        else:
            P[:, 1] += np.where(bad, shift * (-1 if r == 0.0042 else 1), 0)
    return P


receiver.pos = trim(receiver.pos.copy()).reshape(-1, 3, 3)
LINES[:] = [(trim(l[0].copy()), l[1], l[2]) if l[2] == RECEIVER else l for l in LINES]
# Slots have walls, and what lies in them.
parts = [receiver, Mesh(ends, np.tile([0.0, 0, 1], (len(ends), 3, 1)), ends[..., :2] + 30, np.full(len(ends), WELL))]


def well(a, b, x, deep):
    """The walls of a slot in the rim, from point a to point b of the outline, `deep` a way (z, y)."""
    q = shape[a:b + 1]
    long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    for s in (-1, 1):
        P = np.stack([np.stack([np.full(len(q), s * x), q[:, 1] + deep[1] * k, q[:, 0] + deep[0] * k], -1) for k in (0, 1)], 1)
        parts.append(patch(P, np.tile([-s, 0, 0], (*P.shape[:2], 1)).astype(float), np.stack([np.stack([long, np.full(len(q), k * np.hypot(*deep) + 1 + s)], -1) for k in (0, 1)], 1), WELL))
    for i, s in ((0, 1), (-1, -1)):
        way = (q[1] - q[0]) if i == 0 else (q[-2] - q[-1])
        P = np.array([[[u * x, q[i, 1] + deep[1] * k, q[i, 0] + deep[0] * k] for u in (-1, 1)] for k in (0, 1)])
        m = np.array([0, way[1], way[0]]) / np.linalg.norm(way)
        parts.append(patch(P, np.tile(m, (2, 2, 1)), np.array([[[u * x, k * np.hypot(*deep) + 5 + s] for u in (-1, 1)] for k in (0, 1)]), WELL))


well(below[0], below[1], 0.0050, (0, 0.0190)), well(above[0], above[1], 0.0044, (0, -0.0240))
# The carrier lifts the cartridge out of the tube: it closes the well from above. Behind it the locking block.
parts.append(slab(rounded([(-0.0958, 0.0022), (-0.0610, 0.0000), (-0.0600, 0.0085), (-0.0958, 0.0085)], 0.0012), -0.0046, 0.0046, 0.0008, CARRIER, worn=0.6))
parts.append(slab(rounded([(-0.0590, -0.0040), (-0.0378, -0.0100), (-0.0378, 0.0090), (-0.0590, 0.0090)], 0.0012), -0.0042, 0.0042, 0.0008, CARRIER, worn=0.6))
# The bolt, round, with its extractor. Its tail looks out behind, where the hammer strikes it.
bolt = turned([(-0.0326, 0.0), (-0.0326, 0.0022), (-0.0331, 0.0023), (-0.0331, 0.0074), (-0.0339, 0.0084), (-0.1476, 0.0084), (-0.1480, 0.0080), (-0.1480, 0.0062), (-0.1468, 0.0060), (-0.1468, 0.0)], 40, BOLT, BORE_Y, crease=30)
claw = slab(rounded([(-0.1484, BORE_Y - 0.0021), (-0.1120, BORE_Y - 0.0021), (-0.1120, BORE_Y + 0.0021), (-0.1484, BORE_Y + 0.0021)], 0.0008), 0.0060, 0.0092, 0.0006, BOLT, worn=0.8)
bolt = Mesh.join(bolt, claw)
# The way it runs in, open on the right where the port is, and the chamber in front of it.
f = np.linspace(math.radians(52), math.radians(308), 22)
q = np.vstack([[0.0131, 0.0443], np.stack([0.0104 * np.cos(f), BORE_Y + 0.0104 * np.sin(f)], 1), [0.0131, 0.0272]])
m = np.vstack([[0, -1], np.stack([-np.cos(f), -np.sin(f)], 1), [0, 1]])
far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
P = np.stack([np.concatenate([q, np.full((24, 1), z)], 1) for z in (-0.1505, -0.0470)])
parts.append(patch(P, np.stack([np.concatenate([m, np.zeros((24, 1))], 1)] * 2), np.stack([np.stack([far, np.full(24, z)], -1) for z in (0, 0.1035)]), WELL))
parts.append(turned([(-0.1500, 0.0118), (-0.1500, 0.0066), (-0.1506, 0.0062)], 36, CHAMBER, BORE_Y))
parts.append(turned([(-0.1506, 0.0062), (-0.1830, 0.0060), (-0.1845, 0.0056), (-0.2000, 0.0056), (-0.2000, 0.0)], 28, CHAMBER, BORE_Y))
# Two cheeks below hold the lever and its pin.
cheek = rounded([(-0.0990, -0.0060), (-0.0900, -0.0130), (-0.0836, -0.0262), (-0.0750, -0.0300), (-0.0672, -0.0262), (-0.0640, -0.0165), (-0.0560, -0.0110), (-0.0560, -0.0040), (-0.0990, -0.0040)], [0.004, 0.008, 0.006, 0.006, 0.005, 0.006, 0.003, 0.001, 0.001], 6)
for s in (-1, 1):
    parts.append(slab(cheek, *sorted((s * 0.0052, s * 0.0098)), 0.0011, LUG, worn=0.8))
    parts.append(slab(rounded([(PIVOT[2] + 0.0037 * math.cos(a), PIVOT[1] + 0.0037 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 24, endpoint=False)], 0), *sorted((s * 0.0090, s * 0.0104)), 0.0005, PIN, worn=0.6))

# ---------------------------------------------------------------- the barrel: eight flats, then round
AP, MUZZLE = 0.0098, -0.7550


def octagon(z):
    """Half the width over the flats and the radius of its edges."""
    a = np.interp(z, [-0.755, -0.40, -0.166], [0.0089, 0.0093, AP])
    return a, 0.0007 + (a - 0.0007) * float(smooth(-0.462, -0.476, z))


def skin(z, dy=BORE_Y, steps=4):
    a, r = octagon(z)
    ring, way = [], []
    for k in range(9):
        t = math.radians(45 * k - 90)
        for q in np.linspace(t, t + math.pi / 4, steps + 1) if k < 8 else [t]:
            c = t + math.pi / 8
            ring.append((math.cos(c) * (a - r) / math.cos(math.pi / 8) + r * math.cos(q), dy + math.sin(c) * (a - r) / math.cos(math.pi / 8) + r * math.sin(q), z)), way.append((math.cos(q), math.sin(q), 0))
    ring[-1], way[-1] = ring[0], way[0]
    return np.array(ring), np.array(way)


places = np.r_[np.linspace(-0.166, -0.30, 3), np.linspace(-0.376, -0.460, 3), np.linspace(-0.462, -0.476, 13), np.linspace(-0.56, MUZZLE + 0.0012, 4)]
rings = [skin(z) for z in places]
P, M = np.stack([r[0] for r in rings]), np.stack([r[1] for r in rings])
U = np.stack([np.stack([np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))], np.full(len(p), -z)], -1) for (p, _), z in zip(rings, places)])
for a, b in ((0, 2), (2, 5), (5, 18), (18, len(places) - 1)):
    parts.append(patch(P[a:b + 1], M[a:b + 1], U[a:b + 1] + np.array([a * 0.2, 0]), BARREL))
for k in range(8):      # the flats end in edges, and those wear
    c = math.radians(45 * k - 67.5)
    z = np.arange(-0.468, -0.166, 1.2e-4)
    a = np.interp(z, [-0.755, -0.40, -0.166], [0.0089, 0.0093, AP]) / math.cos(math.pi / 8) - 0.0002
    LINES.append((np.stack([np.cos(c) * a, BORE_Y + np.sin(c) * a, z], 1), 0.8 if 0 < k < 7 else 0.5, BARREL))
r1, _ = octagon(MUZZLE)
crown = [(MUZZLE + 0.0012, r1), (MUZZLE + 0.0004, r1 - 0.0004), (MUZZLE, r1 - 0.0012), (MUZZLE, 0.0074), (MUZZLE + 0.0008, 0.0064), (MUZZLE + 0.0012, 0.0061)]
parts.append(turned(crown, 72, BARREL, BORE_Y, crease=60))
q = np.linspace(0, 2 * math.pi, 500)
LINES.append((np.stack([np.cos(q) * (r1 - 0.0004), BORE_Y + np.sin(q) * (r1 - 0.0004), np.full(500, MUZZLE + 0.0004)], 1), 0.9, BARREL))
# Six grooves that turn to the right.
a = np.linspace(0, 2 * math.pi, 97)
zz = np.linspace(MUZZLE + 0.0012, -0.655, 9)
P, M = np.zeros((9, 97, 3)), np.zeros((9, 97, 3))
for i, z in enumerate(zz):
    h = np.cos((a - (z - MUZZLE) * 13) * 6)
    r = 0.0056 + 0.00045 * smooth(-0.25, 0.25, h)
    P[i] = np.stack([np.cos(a) * r, BORE_Y + np.sin(a) * r, np.full(97, z)], 1)
    t = np.gradient(P[i], axis=0)
    t[0] = t[-1] = P[i, 1] - P[i, -2]
    m = np.stack([-t[:, 1], t[:, 0], 0 * a], 1)
    M[i] = m / np.linalg.norm(m, axis=1)[:, None]
parts.append(patch(P, M, np.stack([np.stack([a * 0.006, np.full(97, z)], -1) for z in zz]), BORE))
face = np.stack([np.stack([np.cos(a) * 0.0061, BORE_Y + np.sin(a) * 0.0061, np.full(97, zz[0])], 1), P[0]])
parts.append(patch(face, np.tile([0.0, 0, -1], (2, 97, 1)), np.stack([np.stack([a * 0.006, np.full(97, 2 + k * 0.0004)], -1) for k in (0, 1)]), BORE))
parts.append(turned([(-0.655, 0.0058), (-0.500, 0.0058), (-0.500, 0.0)][::1], 24, BORE, BORE_Y))

# ---------------------------------------------------------------- the tube below it, its cap and its band
parts.append(turned([(-0.366, 0.0080), (-0.700, 0.0080)], 60, TUBE, TUBE_Y))
parts.append(turned([(-0.372, 0.0080), (-0.372, 0.0094), (-0.3728, 0.0100), (-0.3782, 0.0100), (-0.3790, 0.0092), (-0.3790, 0.0080)], 40, CAP, TUBE_Y, crease=50))
parts.append(turned([(-0.6985, 0.0080), (-0.6985, 0.0086), (-0.6990, 0.0089), (-0.7100, 0.0089), (-0.7112, 0.0083), (-0.7118, 0.0070), (-0.7118, 0.0)], 60, CAP, TUBE_Y, crease=50))
top, low = octagon(-0.640)[0] + 0.0014, 0.0080 + 0.0014
hull = [(top * math.cos(a), BORE_Y + top * math.sin(a)) for a in np.linspace(-0.42, math.pi + 0.42, 26)] + [(low * math.cos(a), TUBE_Y + low * math.sin(a)) for a in np.linspace(math.pi - 0.50, 2 * math.pi + 0.50, 24)]
parts.append(slab(np.array(hull), -0.6490, -0.6360, 0.0007, BAND, axis=2, worn=0.9))
parts.append(slab(np.array([(-0.0042 + 0.0022 * math.cos(a), 0.0262 + 0.0022 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)]) + np.array([0.0042 - 0.6425, 0]), -0.0104, 0.0104, 0.0004, PIN))

# ---------------------------------------------------------------- the sights
SIGHT, LINE = -0.1850, 0.0607
parts.append(sweep([(-0.2640, 0.0464), (-0.2300, 0.0466), (-0.1760, 0.0470)], [0.0062, 0.0062, 0.0050, 0.0050, 0.0050], 0.0008, 0.0005, LEAF, 12, worn=0.7))
parts.append(slab(rounded([(-0.2160, 0.0474), (SIGHT - 0.0010, 0.0474), (SIGHT - 0.0010, 0.0548), (-0.1900, 0.0548), (-0.1905, 0.0535), (-0.1946, 0.0535), (-0.1951, 0.0521), (-0.1992, 0.0521), (-0.1997, 0.0507), (-0.2040, 0.0507), (-0.2045, 0.0493), (-0.2160, 0.0490)], 0.0003, 3), -0.0030, 0.0030, 0.0005, LEAF, steps=2, worn=0.7))
half = [(0.0074, 0.0474), (0.0078, 0.0500), (0.0098, 0.0545), (0.0102, 0.0590), (0.0090, 0.0640), (0.0066, 0.0676), (0.0056, 0.0680), (0.0054, 0.0670), (0.0066, 0.0640), (0.0064, 0.0617), (0.0045, 0.0603), (0.0021, 0.0599), (0.0014, 0.0595), (0.0011, 0.0585)]
horns = rounded(half + [(-x, y) for x, y in half[::-1]], [0.0005, 0.003, 0.004, 0.004, 0.004, 0.002, 0.0006, 0.0006, 0.002, 0.002, 0.002, 0.001, 0.0006, 0.0010, 0.0010, 0.0006, 0.001, 0.002, 0.002, 0.002, 0.0006, 0.0006, 0.002, 0.004, 0.004, 0.004, 0.003, 0.0005], 4)
parts.append(slab(horns, SIGHT - 0.0013, SIGHT + 0.0013, 0.0004, HORN, axis=2, steps=3, worn=0.8))
TIP = -0.7360
floor = BORE_Y + 0.0086
parts.append(slab(rounded([(TIP - 0.0070, floor), (TIP + 0.0250, floor), (TIP + 0.0080, 0.0540), (TIP - 0.0060, 0.0540), (TIP - 0.0082, 0.0500)], [0.0003, 0.0003, 0.004, 0.003, 0.003], 5), -0.0032, 0.0032, 0.0006, RAMP, steps=3, worn=0.8))
parts.append(slab(rounded([(TIP - 0.0056, 0.0530), (TIP + 0.0062, 0.0530), (TIP + 0.0046, LINE + 0.0003), (TIP - 0.0024, LINE + 0.0003)], [0.0002, 0.0002, 0.0006, 0.003], 5), -0.0009, 0.0009, 0.0003, RAMP, steps=2, worn=0.8))
parts.append(turned([(TIP + 0.0068, 0.0), (TIP + 0.0066, 0.0011), (TIP + 0.0058, 0.0018), (TIP + 0.0046, 0.0021), (TIP + 0.0030, 0.0021), (TIP + 0.0026, 0.0017), (TIP + 0.0026, 0.0)], 20, BEAD, LINE - 0.0001, crease=60))

# ---------------------------------------------------------------- tang, trigger, butt plate
wood = raw.pick(raw.part == STOCK)
flat = wood.pos.reshape(-1, 3)


zs = np.r_[-0.0072, np.linspace(0.002, 0.062, 11), 0.0635]
ys = np.r_[0.0172, crest(zs[1:-1])]
line = np.stack([zs, np.r_[ys, ys[-1] - 0.0004]], 1)
print('  the wrist from above', np.round(ys, 4))
parts.append(sweep(line, [0.0098, 0.0078, 0.0061, 0.0053, 0.0050, 0.0049, 0.0049, 0.0049, 0.0049, 0.0050, 0.0050, 0.0040, 0.0012], 0.0013, 0.0010, TANG, 70, worn=0.7))
blade = rounded([(-0.0445, -0.0060), (-0.0478, -0.0110), (-0.0472, -0.0190), (-0.0492, -0.0270), (-0.0542, -0.0345), (-0.0520, -0.0362), (-0.0462, -0.0300), (-0.0425, -0.0210), (-0.0405, -0.0120), (-0.0395, -0.0060)], [0.001, 0.004, 0.006, 0.006, 0.0008, 0.0014, 0.006, 0.006, 0.004, 0.001], 6)
parts.append(slab(blade[::1], -0.0034, 0.0034, 0.0012, TRIGGER, worn=0.5))
end = flat[flat[:, 2] > flat[:, 2].max() - 0.02]
rim = []
last = 0.2880
for i in range(len(wood.pos)):
    d = wood.pos[i, :, 2] - last
    for a, b in ((0, 1), (1, 2), (2, 0)):
        if d[a] * d[b] < 0:
            rim.append((wood.pos[i, a] + (wood.pos[i, b] - wood.pos[i, a]) * d[a] / (d[a] - d[b]))[:2])
rim = np.array(rim)
c = (rim.max(0) + rim.min(0)) / 2
ang = np.arctan2((rim[:, 1] - c[1]) / 3, rim[:, 0] - c[0])
order = np.argsort(ang)
rad = np.hypot(rim[:, 0] - c[0], (rim[:, 1] - c[1]) / 3)
t = np.linspace(-math.pi, math.pi, 120, endpoint=False)
rr = np.interp(t, ang[order], rad[order], period=2 * math.pi)
plate_line = np.stack([c[0] + rr * np.cos(t), c[1] + rr * np.sin(t) * 3], 1)
raw = split(raw, last)
raw = raw.pick(raw.pos.mean(1)[:, 2] < last)
rr = ndimage.gaussian_filter1d(rr, 1.5, mode='wrap') + 0.0004
plate_line = np.stack([c[0] + rr * np.cos(t), c[1] + (rr * 3 - 0.0006) * np.sin(t)], 1)
butt = slab(plate_line, last - 0.0010, last + 0.0060, 0.0020, BUTT, axis=2, worn=0.9, steps=3)
parts.append(butt)
print('  butt', np.round([rim.min(0), rim.max(0)], 4))

# ---------------------------------------------------------------- what moves
bow = [(-0.0800, 0.0040), (-0.0782, -0.0080), (-0.0762, -0.0200), (-0.0758, -0.0310), (-0.0725, -0.0405), (-0.0640, -0.0470), (-0.0520, -0.0490), (-0.0400, -0.0488), (-0.0290, -0.0510), (-0.0180, -0.0575), (-0.0060, -0.0685), (0.0070, -0.0820), (0.0190, -0.0935), (0.0320, -0.0995), (0.0440, -0.0975), (0.0510, -0.0880), (0.0500, -0.0760), (0.0420, -0.0650), (0.0290, -0.0545), (0.0140, -0.0430), (-0.0020, -0.0335), (-0.0180, -0.0272), (-0.0330, -0.0215), (-0.0440, -0.0150)]
lever = sweep(bow, [0.0040, 0.0044, 0.0044, 0.0044, 0.0044, 0.0044, 0.0044, 0.0046, 0.0048, 0.0050, 0.0050, 0.0050, 0.0050, 0.0050, 0.0048, 0.0044, 0.0042, 0.0042, 0.0042, 0.0042, 0.0042, 0.0042, 0.0042, 0.0042], [0.0040, 0.0040, 0.0040, 0.0030, 0.0025, 0.0023, 0.0023, 0.0024, 0.0025, 0.0025, 0.0025, 0.0025, 0.0025, 0.0024, 0.0023, 0.0022, 0.0021, 0.0021, 0.0021, 0.0021, 0.0021, 0.0021, 0.0021, 0.0021], 0.0016, LEVER, 120, worn=0.9, cuts=(40, 80), steps=3)
limb = sweep([(-0.0345, -0.0215), (-0.0338, -0.0300), (-0.0345, -0.0390), (-0.0385, -0.0485)], 0.0042, [0.0034, 0.0022, 0.0022, 0.0034], 0.0014, LEVER, 16, worn=0.7)
grip = curve(bow, 400)
on = (grip[:, 0] > -0.0210) & (grip[:, 1] < -0.054) & (np.arange(400) < 250)
cord = sweep(grip[on][::4], 0.0064, 0.0040, 0.0038, CORD, straight=True, steps=6)
lever = Mesh.join(lever, limb, cord)
lean = lambda p: (np.asarray(p, float) - COCK[[2, 1]]) @ np.array([[math.cos(0.7), -math.sin(0.7)], [math.sin(0.7), math.cos(0.7)]]) + COCK[[2, 1]]
body = rounded([(-0.0430, 0.0040), (-0.0300, -0.0020), (-0.0170, 0.0000), (-0.0120, 0.0080), (-0.0145, 0.0170), (-0.0190, 0.0245), (-0.0255, 0.0310), (-0.0325, 0.0350), (-0.0335, 0.0400), (-0.0350, 0.0436), (-0.0405, 0.0442), (-0.0430, 0.0420)], [0.002, 0.004, 0.004, 0.004, 0.008, 0.008, 0.006, 0.003, 0.003, 0.003, 0.002, 0.001], 6)
hammer = Mesh.join(slab(lean(body), -0.0038, 0.0038, 0.0009, HAMMER, worn=0.9),
                   sweep(lean([(-0.0385, 0.0405), (-0.0335, 0.0428), (-0.0288, 0.0468), (-0.0244, 0.0506), (-0.0196, 0.0514)]), [0.0036, 0.0036, 0.0037, 0.0042, 0.0048, 0.0054, 0.0060, 0.0060, 0.0056, 0.0044], [0.0028, 0.0028, 0.0027, 0.0025, 0.0023, 0.0021, 0.0019, 0.0017, 0.0013, 0.0004], 0.0011, HAMMER, 26, worn=0.8))
LINES[-4:] = [(l[0][np.abs(l[0][:, 0]) > 0.0041], *l[1:]) for l in LINES[-4:]]     # not where it is inside the hammer
shell = turned([(0.0200, 0.0), (0.0200, 0.0020), (0.0198, 0.0022), (0.0200, 0.0024), (0.0200, 0.0059), (0.0196, 0.0063), (0.0186, 0.0063), (0.0183, 0.0055), (0.0172, 0.0055), (0.0166, 0.0060), (-0.0145, 0.0058), (-0.0150, 0.0055), (-0.0150, 0.0054), (-0.0250, 0.0053), (-0.0318, 0.0046), (-0.0356, 0.0036), (-0.0366, 0.0028), (-0.0367, 0.0)][::1], 48, SHELL, crease=50)
shell.move(HOME)
body = Mesh.join(raw, *parts)
nodes = dict(body=(body, np.zeros(3)), lever=(lever, PIVOT), hammer=(hammer, COCK), bolt=(bolt, np.array([0, BORE_Y, -0.09])), shell=(shell, HOME))
print('  triangles', {k: len(v[0].pos) for k, v in nodes.items()}, sum(len(v[0].pos) for v in nodes.values()))


# ---------------------------------------------------------------- the emblem
def laid(p, points, width, base, dome=0.45, lay=2.0, closed=False, touch=0.9, over=None):
    """Three strands laid around each other along a line. over: how far a turn around a rod bends down at its ends, in mm."""
    c = np.asarray(points, float)
    c = np.vstack([c, c[:1]]) if closed else curve(c, 200)
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    s = np.arange(0, far[-1], 0.06)
    c = np.stack([np.interp(s, far, c[:, k]) for k in (0, 1)], 1)
    if closed:
        lay = far[-1] / round(far[-1] / lay)
    way = np.gradient(c, axis=0)
    way = ndimage.gaussian_filter1d(way, 6, axis=0, mode='wrap' if closed else 'nearest')
    way /= np.linalg.norm(way, axis=1)[:, None]
    at, X, Y = p.grid(c.min(0) - width, c.max(0) + width)
    q = np.stack([X.ravel(), Y.ravel()], 1)
    d, i = cKDTree(c).query(q, distance_upper_bound=width)
    ok = np.isfinite(d)
    i = np.where(ok, i, 0)
    v = q - c[i]
    along = v[:, 0] * way[i, 0] + v[:, 1] * way[i, 1]
    side = (way[i, 0] * v[:, 1] - way[i, 1] * v[:, 0]) / (width / 2)
    on = ok & (np.abs(side) <= (1 if over is None else np.sqrt(np.clip(1 - np.abs(2 * (s[i] + along) / far[-1] - 1) ** 5, 0, 1)))) & (np.abs(along) < 0.2)
    round_ = np.sqrt(np.clip(1 - side ** 2, 0, 1))
    phase = (s[i] + along) / lay - np.arcsin(np.clip(side, -1, 1)) / math.pi * 0.9
    strand = np.sqrt(np.clip(1 - (2 * (phase % 1) - 1) ** 2, 0, 1))
    yarn = np.cos(2 * math.pi * (phase * 3.0 + side * 1.6)) * 0.018
    high = base + dome * round_ * (0.45 + 0.55 * strand) + yarn * round_ * strand
    if over is not None:
        high = high - over * (1 - np.sqrt(np.clip(1 - (2 * s[i] / far[-1] - 1) ** 2, 0, 1)))
    on, high = on.reshape(X.shape), high.reshape(X.shape).astype(np.float32)
    p.high[at] = np.where(on, high, p.high[at])
    p.touch[at] = np.where(on, (touch * (0.25 + 0.75 * strand) * round_).reshape(X.shape), p.touch[at])
    p.inside[at] |= on
    p.kind[at] = np.where(on, p.ink, p.kind[at])


def hook(p, at, rod=5.6, high=-0.55, turns=6, long=1.0, pitch=4.3):
    """A cargo hook with its cross handle, in brass, and a rope wound around its shank. at: from the drawing, where the shank lies along x, to the plate. long: how much smaller widths are."""
    line = lambda pts: [tuple(at(*q)) for q in pts]
    w = rod * long
    # The handle: turned wood in the hand of a man, two ferrules, the shank riveted through it.
    p.feather(line([(35.0, -13.6), (35.0, -6), (35.0, 0), (35.0, 6), (35.0, 13.6)]), 9.4 * long, high + 0.10, 0.50, tip=14, barbs=0, quill=False, root=0.80, touch=0.70)
    for y in (-10.4, -9.0, 9.0, 10.4):
        p.stroke(line([(30.4, y), (35, y + 0.5 * np.sign(y)), (39.6, y)]), 0.75 * long, 0.22, (0.6, 0.6))
    for x, a, b in ((32.4, 3.5, 7.6), (37.4, -7.4, -2.0), (35.2, -8.0, -4.0), (37.2, 3.6, 7.4), (33.0, -6.4, -2.6)):
        p.stroke(line([(x, a), (x + 0.4, (a + b) / 2), (x, b)]), 0.34 * long, 0.10, (0.2, 0.2))
    p.ink = 1
    body = [(37.4, 0.0), (20.0, 0.0), (0.0, 0.1), (-16.0, 0.5), (-31.0, 0.6), (-43.0, -1.6), (-50.4, -8.0), (-50.6, -15.4), (-44.6, -21.0), (-35.0, -22.2), (-26.4, -19.4), (-21.4, -13.0)]
    p.feather(line(body), w, high + 0.16, 0.46, tip=9, barbs=0, quill=False, root=1, touch=1.0)
    p.lump(emblems.ring(*at(37.6, 0), 2.3 * long, 2.3 * long), high + 0.52, 0.22, 1.6 * long, touch=1)
    p.ink = 0
    # The rope: laid around the shank turn beside turn.
    r = np.linalg.norm(np.subtract(at(0, 1), at(0, 0)))
    e = (w / 2 + 0.55 * long) / r
    for i in range(turns):
        x = 23.5 - i * pitch
        laid(p, line([(x + 1.1, -e), (x, 0), (x - 1.1, e)]), pitch * long * 1.02, high + 0.52, 0.34, 2.1 * long, over=0.42)


def panel(p, outline, deep=0.55, thick=2.5, seed=5):
    """The ground of an emblem with the outline of its place on the gun, and a rope laid around it."""
    c = np.asarray(outline)
    m = p.mask(c)
    p.sink(m, deep, 0.35)
    p.punch(m > 0.5, 0.66, 0.08, seed)
    t = np.roll(c, -1, 0) - np.roll(c, 1, 0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    laid(p, c + np.stack([-t[:, 1], t[:, 0]], 1) * (thick / 2 + 0.3), thick, -deep + 0.06, 0.47, 2.2, closed=True)


MID = (-0.0960, 0.0190)     # z, y of the middle of the plate on the left side
to_plate = lambda pts, side=-1: np.stack([(np.asarray(pts)[:, 0] - MID[0]) * 1000 * -side, (np.asarray(pts)[:, 1] - MID[1]) * 1000], 1)
PANEL = [(-0.1660, 0.0000), (-0.1250, 0.0000), (-0.0900, -0.0012), (-0.0600, -0.0040), (-0.0370, -0.0118), (-0.0290, 0.0165), (-0.0415, 0.0280), (-0.0500, 0.0412), (-0.1660, 0.0412)]


def dockers():
    """The left side: the hook of the gang, as large as the steel allows."""
    p = Plate(144, 64, 24)
    panel(p, rounded(to_plate(PANEL), [5, 9, 20, 20, 5, 6, 14, 6, 5], 14))
    # Its loose end runs off to the rope around the panel, once behind the handle and once under it.
    g, s = -0.55, 0.95
    laid(p, [(-12.0, 8.6), (-16.5, 5.6), (-19.5, 1.0), (-17.5, -4.6), (-9.0, -6.4), (0.0, -2.4), (9.0, 0.2), (18.0, -2.0), (27.0, -7.4), (38.0, -10.6), (47.0, -16.0), (56.6, -26.0)], 2.6, g + 0.05, 0.46, 2.2)
    hook(p, lambda x, y: (x * s - 6.0, y * s + 8.6), long=s)
    return p


def small_hook():
    """The same hook, alone, on the top of the receiver."""
    p = Plate(64, 16, 32)
    m = p.mask(rounded([(-27, -5.9), (27, -5.9), (27, 5.9), (-27, 5.9)], 5.8, 12))
    p.sink(m, 0.30, 0.4)
    p.punch(m > 0.5, 0.5, 0.05)
    hook(p, lambda x, y: (x * 0.50 + 3.2, y * 0.28 + 1.9), rod=5.6, high=-0.42, turns=6, long=0.44)
    return p


def gate():
    """The right side: the loading gate, and behind it the hook hangs from its handle."""
    p = Plate(144, 64, 24)
    q = lambda pts: to_plate(pts, 1)
    edge = rounded(q([(-0.1480, 0.0010), (-0.1040, 0.0010), (-0.1040, 0.0178), (-0.1480, 0.0178)][::-1]), 7.0, 14)
    d = ndimage.distance_transform_edt(p.mask(edge) > 0.5) / p.fine
    p.high -= np.where(d > 0, 0.75 * smooth(0.0, 0.25, d) * smooth(0.75, 0.45, d), 0).astype(np.float32)
    x0, y0 = q([(-0.1180, 0.0094)])[0]
    _, X, Y = p.grid((-p.wide / 2, -p.tall / 2), (p.wide / 2, p.tall / 2))
    far = np.clip(1 - ((X - x0) / 11) ** 2 - ((Y - y0) / 6.2) ** 2, 0, 1)
    p.high -= 0.75 * smooth(0, 0.8, far)
    p.touch = np.maximum(p.touch, 0.50 * smooth(0.6, 3.0, d) * (0.6 + 0.4 * smooth(0, 0.5, far))).astype(np.float32)
    p.inside |= d > 0
    back = [(-0.0905, 0.0000), (-0.0600, -0.0040), (-0.0370, -0.0118), (-0.0290, 0.0165), (-0.0415, 0.0280), (-0.0500, 0.0412), (-0.0905, 0.0412)]
    panel(p, rounded(q(back)[::-1], [5, 6, 14, 6, 5, 20, 5], 14))
    x0, y0 = q([(-0.0660, 0.0136)])[0]
    hook(p, lambda x, y: (x0 - y * 0.60 - 4.0, y0 + x * 0.345 + 6.6), rod=6.0, turns=5, long=0.52, pitch=5.2)
    return p


def knife():
    """The gang of eight, each with a knife of their own. Two are crossed out."""
    p = Plate(120, 56, 20)
    r = np.random.default_rng(11)
    glyph = dict(A=[[(0, 0), (0.42, 1), (0.85, 0)], [(0.18, 0.38), (0.68, 0.36)]], B=[[(0, 0), (0, 1)], [(0, 1), (0.6, 0.8), (0, 0.52)], [(0, 0.52), (0.72, 0.28), (0, 0)]], D=[[(0, 0), (0, 1)], [(0, 1), (0.66, 0.72), (0.66, 0.28), (0, 0)]],
                 E=[[(0, 0), (0, 1)], [(0, 1), (0.6, 0.98)], [(0, 0.52), (0.5, 0.52)], [(0, 0), (0.62, 0.02)]], F=[[(0, 0), (0, 1)], [(0, 1), (0.62, 0.97)], [(0, 0.55), (0.46, 0.53)]], H=[[(0, 0), (0, 1)], [(0.66, 0), (0.66, 1)], [(0, 0.5), (0.66, 0.52)]],
                 J=[[(0.5, 1), (0.5, 0.22), (0.24, 0), (0, 0.2)]], K=[[(0, 0), (0, 1)], [(0.62, 1), (0, 0.45)], [(0.16, 0.56), (0.66, 0)]], L=[[(0, 1), (0, 0)], [(0, 0), (0.58, 0.02)]], M=[[(0, 0), (0.04, 1)], [(0.04, 1), (0.44, 0.35)], [(0.44, 0.35), (0.84, 1)], [(0.84, 1), (0.88, 0)]],
                 N=[[(0, 0), (0, 1)], [(0, 1), (0.66, 0)], [(0.66, 0), (0.66, 1)]], R=[[(0, 0), (0, 1)], [(0, 1), (0.6, 0.78), (0, 0.5)], [(0.12, 0.48), (0.64, 0)]], S=[[(0.6, 0.86), (0.3, 1), (0.04, 0.78), (0.32, 0.52), (0.6, 0.24), (0.3, 0), (0, 0.14)]], T=[[(0.33, 0), (0.33, 1)], [(-0.04, 0.98), (0.72, 1)]],
                 V=[[(0, 1), (0.36, 0)], [(0.36, 0), (0.74, 1)]], W=[[(0, 1), (0.22, 0)], [(0.22, 0), (0.46, 0.7)], [(0.46, 0.7), (0.7, 0)], [(0.7, 0), (0.94, 1)]], O=[[(0.34, 1), (0.02, 0.5), (0.34, 0)], [(0.34, 0), (0.68, 0.5), (0.34, 1)]])
    gang = [('TM', -44, 9, 9.5, 0.05), ('AK', -20, 11, 7.6, -0.07), ('HW', 1, 8, 9.0, 0.03), ('JD', 28, 10, 8.2, 0.12), ('LN', -40, -11, 8.4, -0.04), ('SE', -16, -9, 7.0, 0.08), ('RF', 6, -13, 9.8, -0.05), ('OB', 32, -9, 7.8, 0.02)]
    for i, (words, x, y, tall, lean_) in enumerate(gang):
        wide, deep = 1.55 + r.normal(0, 0.22), 0.85 + r.normal(0, 0.12)
        c, s_ = math.cos(lean_), math.sin(lean_)
        run = 0.0
        for ch in words:
            for cut in glyph[ch]:
                pts = [((run + u * tall * 0.92) + r.normal(0, 0.12), v * tall + r.normal(0, 0.12)) for u, v in cut]
                # The knife goes a little too far.
                if len(pts) == 2:
                    a, b = np.array(pts[0]), np.array(pts[1])
                    pts = [tuple(a), tuple(b + (b - a) / np.linalg.norm(b - a) * abs(r.normal(0.3, 0.3)))]
                p.stroke([(x + a * c - b * s_, y + a * s_ + b * c) for a, b in pts], wide, deep, (0.7, 0.15))
            run += tall * 0.92 * max(q[0] for cut in glyph[ch] for q in cut) + tall * 0.30
        if i in (2, 5):
            for k in range(2):
                p.stroke([(x - 3.0, y + tall * (0.24 + 0.30 * k) + r.normal(0, 0.4)), (x + run + 1.8, y + tall * (0.46 + 0.22 * k) + r.normal(0, 0.6))], 1.8, 1.05, (0.3, 0.05))
    return p


ALL = dict(dockers=dockers, small_hook=small_hook, gate=gate, knife=knife)
if '--draw' in sys.argv:
    for name in sys.argv[sys.argv.index('--draw') + 1:]:
        ALL[name]().proof().save(f'{TO}-{name}.png')
    sys.exit()
if '--shape' in sys.argv:
    np.savez(TO, **{f'{k}_{w}': getattr(m, w) for k, (m, _) in nodes.items() for w in ('pos', 'nor', 'uv', 'part')})
    sys.exit()


# ---------------------------------------------------------------- one sheet: the most of it for what the player sees
def share(m):
    n = np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-15)[:, None]
    c = m.pos.mean(1)
    w = np.ones(len(m.pos))
    for part, k in {BARREL: 0.85, BORE: 0.30, TUBE: 0.42, CAP: 0.50, BAND: 0.75, LEVER: 0.95, CORD: 1.05, HAMMER: 1.75, TRIGGER: 0.80, BOLT: 1.20, WELL: 0.45, LUG: 0.95, TANG: 1.45, BUTT: 0.50, LEAF: 1.30, HORN: 2.20, RAMP: 1.10, BEAD: 1.2,
                    SHELL: 1.45, CHAMBER: 0.40, CARRIER: 0.70, PIN: 1.1}.items():
        w[m.part == part] = k
    r = m.part == RECEIVER
    w[r] = np.where(n[r, 0] < -0.9, 1.90, np.where(n[r, 0] > 0.9, 1.30, np.where(c[r, 1] > 0.012, 1.60, 0.60)))
    w[m.part == FOREND] = 0.95
    w[m.part == STOCK] = np.where(c[m.part == STOCK, 2] < 0.045, 1.15, np.where(c[m.part == STOCK, 2] < 0.115, 0.72, 0.62))
    b_ = m.part == BARREL
    w[b_] = np.where(c[b_, 2] > -0.31, 1.0, np.where(c[b_, 2] > -0.48, 0.70, 0.55))
    return w


fresh = Mesh.join(*parts, lever, hammer, bolt, shell)
count = {k: len(v[0].pos) for k, v in nodes.items()}
mesh, sheet, p = relay([(raw, skins(RAW)['rifle']), (fresh, None)], share)
# The same order as before: the wood, the pieces of the body, what moves.
ends = np.cumsum([len(raw.pos) + sum(len(q.pos) for q in parts), len(lever.pos), len(hammer.pos), len(bolt.pos), len(shell.pos)])
piece = np.searchsorted(ends, np.arange(len(mesh.pos)), side='right')      # 0 body, 1 lever, 2 hammer, 3 bolt, 4 shell
print('  sheet laid out')
part = sheet.part = sheet.part.astype(np.int16)
timber = np.isin(part, (STOCK, FOREND)) & sheet.on
capped = timber & (part == FOREND) & (sheet.pos[..., 2] < -0.3599)            # the steel cap on the forend
wood = timber & ~capped
own = p.shade.copy()
p.shade = shaded(mesh)
p.shade = np.where(wood, p.shade * (0.4 + 0.6 * own), p.shade)

pos = sheet.pos
X, Y, Z = pos[..., 0], pos[..., 1], pos[..., 2]
b = Bench(sheet, p)
broad, middle, small, along = b.broad, b.middle, b.small, b.along
sidep = sheet.on & (part == SHELL)
dark = sheet.on & np.isin(part, (WELL, CARRIER, CHAMBER, BORE))
bright = sheet.on & np.isin(part, (BOLT, CARRIER, CHAMBER, BORE))
steel = sheet.on & ~wood & ~np.isin(part, (CORD, SHELL, BEAD, BOLT, CARRIER, CHAMBER, BORE))
b.inside = dark | (b.inside & steel)
# Edges that were cut round have no sharp line left to find: they were written down when they were cut.
for q in np.unique([l[2] for l in LINES]):
    here = steel & (part == q) & ~b.inside
    if not here.any():
        continue
    points, much = np.concatenate([l[0] for l in LINES if l[2] == q]), np.concatenate([np.full(len(l[0]), l[1]) for l in LINES if l[2] == q])
    much = much * np.clip(0.55 + 0.75 * noise(points, 0.028, 3, 11), 0.04, 1)
    b.edge += sheet.near(points, much, here, 0.0045)
    b.fine += sheet.near(points, much, here, 0.0014)
print('  worn edges found')

# ---------------------------------------------------------------- blued steel, and a receiver that was hardened in colours
top = sheet.nor[..., 1] > 0.55
is_ = lambda *q: np.isin(part, q)
hands = np.zeros((N, N), np.float32)
hands = np.where(is_(RECEIVER), 0.75 * smooth(-0.110, -0.070, Z) * smooth(0.045, 0.030, np.abs(Y - 0.02)) + 0.5 * smooth(0.012, -0.004, Y), hands)
hands = np.where(is_(LEVER, TRIGGER), 0.9, np.where(is_(TANG, HAMMER), 0.35, np.where(is_(TUBE), 0.35, hands))).astype(np.float32)
rub = np.where(is_(TUBE), 0.30 * smooth(-0.40, -0.37, Z) + 0.12, np.where(is_(TANG), 0.22, np.where(is_(LEVER), 0.30, 0))).astype(np.float32)
damp = np.float32(0.30) * smooth(-0.60, -0.70, Z) * is_(BARREL, TUBE, CAP) + 0.25 * is_(BUTT) + 0.15 * is_(BAND)
hard = is_(RECEIVER, LEVER, HAMMER, LUG, BUTT, TANG)
b.blued(steel & ~hard, hands, rub, damp, keep=0.0)
b.blued(steel & hard, hands, rub, damp, keep=0.0, base=('#565a60', '#625a4f'))
# What is left of the colours: straw, violet and blue in clouds, thin.
cloud, other = field(sheet, 0.022, 4, 41), field(sheet, 0.015, 4, 43)
k = (steel & hard & ~b.inside) * np.clip(1 - 1.1 * b.edge, 0, 1) * smooth(1.0, 0.3, hands * 0.8 + 0.3 * middle)
p.to((0.50 * smooth(0.05, 0.65, cloud) * k).astype(np.float32), tone('#7a6143') * (1 + 0.1 * small)[..., None])
p.to((0.46 * smooth(0.05, 0.60, -cloud) * smooth(-0.3, 0.3, other) * k).astype(np.float32), tone('#3f4a66'))
p.to((0.34 * smooth(0.20, 0.7, other) * k).astype(np.float32), tone('#5c4a55'))
del cloud, other, k, hands, rub, damp
# How it was made: planed along the receiver and the flats, turned on the lathe, polished in bands.
p.sx[capped], p.sy[capped] = 0, 0
p.shade[capped] = np.maximum(p.shade[capped], 0.85)
on = steel | bright
half = on[::2, ::2]
w = np.zeros((N // 2, N // 2), np.float32)
w[half] = noise((sheet.pos[::2, ::2] * np.array([1, 1, 0.02]))[half], 0.0009, 2, 52)
v = np.repeat(np.repeat(w, 2, 0), 2, 1)
b.high += np.where(on & ~is_(TUBE, CAP, BOLT, SHELL), v * 1.6e-6, 0)
p.rough = np.where(on, np.clip(p.rough + 0.05 * v, 0.12, 1), p.rough)
ringed = steel & is_(TUBE, CAP)
b.high += np.where(ringed, 1.4e-6 * np.sin(Z * 2 * math.pi / 0.00042 + 2 * middle), 0)
b.soot(((is_(BARREL) & (Z < -0.690)) * smooth(-0.700, -0.753, Z) * 0.45).astype(np.float32))

# ---------------------------------------------------------------- what is inside: bolt, chamber, bore
b.white(sheet.on & is_(BOLT, CARRIER, CHAMBER), 0.30)
b.high += np.where(is_(BOLT), v * 2.5e-6, 0)
# The bolt is dressed with a turning stick: one swirl beside the other.
face = is_(BOLT) & (Z > -0.1478) & (Z < -0.0345) & (np.hypot(X, Y - BORE_Y) < 0.0086)
g, step = np.stack([0.0084 * np.arctan2(X[face], Y[face] - BORE_Y), Z[face]], 1), np.array([0.0036, 0.0040])
swirl, best = np.zeros(len(g)), np.full(len(g), 9.0)
for i in (0, 0.5):
    d = g - (np.round(g / step - i) + i) * step
    r = np.hypot(d[:, 0], d[:, 1])
    swirl = np.where(r < best, np.cos(2 * np.arctan2(d[:, 0], d[:, 1])) * smooth(0.0002, 0.0010, r) + 0.35 * np.cos(r * 2 * math.pi / 0.00052), swirl)
    best = np.minimum(best, r)
p.base[face] *= (1 + 0.20 * swirl)[:, None]
p.rough[face] = np.clip(p.rough[face] - 0.06 * swirl, 0.15, 1)
b.soot((is_(BOLT) * (0.18 + 0.4 * smooth(-0.142, -0.1475, Z)) + is_(CHAMBER) * 0.45 + is_(CARRIER) * 0.30).astype(np.float32))
bore = sheet.on & is_(BORE)
p.to(bore.astype(np.float32), tone('#6f6d69') * (1 + 0.2 * along[..., None]), 0.27, 1.0)
r = np.hypot(X, Y - BORE_Y)
groove = bore & (Z < -0.656) & (r > 0.00575)
p.to(groove * 0.72, tone('#2a2826'), 0.45, 0.8)
p.to((bore * smooth(-0.720, -0.660, Z)).astype(np.float32), tone('#050505'), 0.9, 0.0)
p.to((sheet.on & is_(WELL)).astype(np.float32) * 0.9, tone('#1b1a19') * (1 + 0.3 * middle)[..., None], 0.62, 0.7)
mouth = is_(BARREL) & (Z < MUZZLE + 0.0011) & (r < 0.0088)
p.to(mouth * np.clip(0.75 + 0.3 * middle, 0, 1), tone('#a39d93'), 0.28, 1.0)
p.to((is_(PIN) & (np.abs(X) > 0.0100)) * np.clip(0.55 + 0.6 * middle, 0, 1), tone('#8d887f'), 0.33, 1.0)

# ---------------------------------------------------------------- walnut, and the hands that held it
# The checkering of the model is soft. It is planed off, all but the wide curve of the wood, and cut anew with sharp points.
even = lambda a, s: ndimage.gaussian_filter(np.where(wood, a, 0), s) / np.maximum(ndimage.gaussian_filter(wood.astype(np.float32), s), 1e-3)


def rim_of(points, u, v, skip=()):
    """How deep a place lies inside an outline, in metres, less than nothing outside. skip: edges that are none, where both halves meet."""
    q = np.asarray(points, float)
    inside, far = np.zeros(len(u), bool), np.full(len(u), 9.0)
    for i in range(len(q)):
        (a, b), (c, d) = q[i], q[(i + 1) % len(q)]
        if (b > d) != (b < d) or b != d:
            inside ^= ((b > v) != (d > v)) & (u < (c - a) * (v - b) / (d - b if d != b else 1e-12) + a)
        if i not in skip:
            t = np.clip(((u - a) * (c - a) + (v - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1)
            far = np.minimum(far, np.hypot(u - a - t * (c - a), v - b - t * (d - b)))
    return np.where(inside, far, -far)


# The outlines, seen from the side as (z, y). On the forend they are laid around its belly.
deep_ = np.full((N, N), -1.0, np.float32)
c = wood & (part == FOREND)
around = 0.0185 * np.arctan2(np.abs(X[c]), 0.0110 - Y[c])
outline = []
for a, b_ in ((-0.3196, 0.0266), (-0.1752, 0.0266), (-0.1752, None), (-0.3120, None), (-0.2763, -0.0056), (-0.2988, 0.0029), (-0.2775, 0.0113)):
    k = (np.abs(Z[c] - a) < 0.0008) & (np.abs(Y[c] - (b_ or 0)) < 0.0006)
    outline.append((a, 0.0 if b_ is None else float(np.median(around[k]))))
deep_[c] = rim_of(outline, Z[c], around, (2,))
c = wood & (part == STOCK) & (Z < 0.14)
deep_[c] = rim_of([(-0.0058, 0.0125), (0.0080, 0.0050), (0.0230, -0.0050), (0.0380, -0.0138), (0.0599, -0.0206), (0.1170, -0.0790), (0.0580, -0.0550), (0.0380, -0.0475), (0.0280, -0.0425), (0.0080, -0.0331), (-0.0135, -0.0240)], Z[c], Y[c])
planed = smooth(-0.0016, -0.0008, deep_)
deep_[c] = np.minimum(deep_[c], -rim_of([(-0.0001, -0.0109), (0.0211, -0.0131), (0.0374, -0.0306), (0.0174, -0.0288)], Z[c], Y[c]))      # a diamond in it stays plain
# Where the model had its tang painted on.
planed = np.maximum(planed, (part == STOCK) * wood * smooth(0.0010, 0.0, np.abs(X) - np.interp(Z, [0, 0.015, 0.030], [0.0132, 0.0108, 0.0085])) * smooth(0.0800, 0.0760, Z) * (sheet.nor[..., 1] > 0.2)).astype(np.float32)
c = wood & (planed > 0)
deep, calm = deep_[c], planed[c]
yc = np.where(part[c] == STOCK, -0.0090 - 0.30 * Z[c], 0.0110)
girth, run = 0.0185 * np.arctan2(X[c], yc - Y[c]), np.where(part[c] == STOCK, 0.955, 1.0) * Z[c]
groove = np.zeros(len(girth))
for s in (-1, 1):
    f = ((girth * math.cos(math.radians(28)) + s * run * math.sin(math.radians(28))) / 0.00150) % 1
    groove = np.maximum(groove, 1 - np.minimum(f, 1 - f) * 2)
inner = smooth(0.0011, 0.0015, deep)
border = np.clip(np.exp(-((deep - 0.0005) / 0.00022) ** 2) + np.exp(-((deep - 0.0011) / 0.00018) ** 2) * 0.7, 0, 1)
left_ = wood & (planed < 0.5)
level = float(np.median(p.rough[left_]))
for i in range(3):
    p.base[..., i][c] = mix(p.base[..., i][c], mix(even(p.base[..., i], 16)[c], np.median(p.base[..., i][left_]), 0.6), calm)
p.rough[c] = mix(p.rough[c], level, calm)
p.shade[c] = mix(p.shade[c], np.maximum(p.shade[c], 0.85), calm)
p.sx[c], p.sy[c] = mix(p.sx[c], even(p.sx, 20)[c], calm), mix(p.sy[c], even(p.sy, 20)[c], calm)
print('  checkered', int((deep > 0).sum()), 'dots')
grip = np.where(part == FOREND, 1.0 * smooth(-0.40, -0.33, Z) * smooth(-0.175, -0.22, Z) + 0.15, 1.1 * smooth(0.075, 0.025, Z)).astype(np.float32)
b.walnut(wood, mesh, (FOREND, STOCK), grip)
grey = p.base.mean(-1, keepdims=True)
p.base = np.where(wood[..., None], (grey + (p.base - grey) * 0.84) * 0.80, p.base).astype(np.float32)       # old, and dark with oil
pores = np.zeros((N // 2, N // 2), np.float32)
half = wood[::2, ::2]
pores[half] = noise((sheet.pos[::2, ::2] * np.array([1, 1, 0.055]))[half], 0.0010, 2, 61)
pores = np.repeat(np.repeat(pores, 2, 0), 2, 1)
k = smooth(0.28, 0.75, pores) * wood
p.to(k * 0.50, tone('#22130a'), 0.70)
b.high -= k * 2.2e-5
rubbed = np.clip(0.75 + 0.35 * middle[c], 0.3, 1)       # its points are rubbed round where the hand lies
b.high[c] -= inner * np.maximum(groove, 0.30 * (1.2 - rubbed)) * 3.4e-4 * rubbed + border * 3.0e-4
valley, point = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32)
valley[c] = np.clip(inner * smooth(0.55, 0.95, groove) + border, 0, 1)
point[c] = inner * smooth(0.45, 0.10, groove)
p.to(valley * 0.72, tone('#1a0f08'), 0.72)
p.to(point * 0.30, tone('#8a6040'), 0.42)
p.shade *= 1 - 0.35 * valley

# ---------------------------------------------------------------- the emblem
left = is_(RECEIVER) & (sheet.nor[..., 0] < -0.9) & ~b.inside
right = is_(RECEIVER) & (sheet.nor[..., 0] > 0.9) & ~b.inside
GOLD = '#d2a557'
b.relief(dockers(), left, (Z - MID[0]) * 1000, (Y - MID[1]) * 1000, brass=GOLD)
b.relief(gate(), right, -(Z - MID[0]) * 1000, (Y - MID[1]) * 1000, brass=GOLD)
b.relief(small_hook(), is_(RECEIVER) & top & (Z < -0.052) & (Z > -0.149), (Z + 0.0800) * 1000, X * -1000, brass=GOLD)
print('  the hook is in')

# ---------------------------------------------------------------- words on the barrel, initials in the stock
words = Plate(100, 7, 24)
words.engrave(words.text('LIGHTERAGE GANG No. 8 · RETURN TO THE HOOK', 0, 0, 2.7, gap=0.26), 0.34, 1.1)
HALF = math.sqrt(0.5)
flat8 = is_(BARREL) & (sheet.nor[..., 0] * -HALF + sheet.nor[..., 1] * HALF > 0.98)
b.letters(words, flat8, (Z + 0.330) * 1000, ((X + (Y - BORE_Y)) * HALF) * 1000)
cheek_ = (part == STOCK) & (sheet.nor[..., 0] < -0.45) & wood
b.carved(knife(), cheek_, (Z - 0.205) * 1000, (Y + 0.0560 + (Z - 0.205) * 0.12) * 1000, -0.05)

number = Plate(12, 12, 40)
number.engrave(number.text('8', 0, 0, 5.4), 0.34, 1.2)
b.letters(number, is_(TANG) & top, X * 1000, -(Z - 0.0290) * 1000)
line = smooth(0.00022, 0.00008, np.abs(np.abs(X) - np.interp(Z, [0.004, 0.012, 0.052], [0.0060, 0.0039, 0.0038]).astype(np.float32))) * (is_(TANG) & top & (Z > 0.0) & (Z < 0.0420))
b.high -= line * 1.6e-4
p.to((line * 0.8).astype(np.float32), tone('#1a1715'), 0.7, 0.3)
# A line and a point of silver under the notch, for bad light.
mark = is_(HORN) & (sheet.nor[..., 2] > 0.8) & (np.abs(X) * 1.0 + np.abs(Y - 0.0560) * 0.75 < 0.00125)

# ---------------------------------------------------------------- screws and pins that hold it together
screw = Plate(12, 12, 40)
screw.engrave(np.clip(screw.mask(emblems.ring(0, 0, 3.6)) - screw.mask(emblems.ring(0, 0, 3.25)), 0, 1), 0.30, 2.0)
screw.sink(screw.mask([(-3.1, -0.42), (3.1, -0.42), (3.1, 0.42), (-3.1, 0.42)]), 0.75, 0.10)
screw.touch = np.clip(0.8 * screw.mask(emblems.ring(0, 0, 3.0)) - 2 * np.clip(-screw.high, 0, 1), 0, 1).astype(np.float32)
screw.inside |= screw.mask(emblems.ring(0, 0, 3.6)) > 0.5


def fix(where, a, b_, turn, size=1.0):
    """A screw with its slot. size: 1 is 7 mm wide."""
    cut, touch, there, _ = b.lay(screw, where, a * 1000 / size, b_ * 1000 / size, turn)
    b.high = np.where(there > 0.5, cut * min(1, size * 1.1), b.high)
    p.to(np.clip(touch, 0, 1) * np.clip(0.30 + 0.5 * middle, 0, 1), tone('#8b877f'), 0.32, 1.0)
    p.to(smooth(0.10e-3, 0.50e-3, -cut), tone('#0f0d0c'), 0.75, 0.3)
    p.shade *= 1 - 0.5 * smooth(0.1e-3, 0.5e-3, -cut)


for s, where in ((-1, left), (1, right)):
    fix(where, s * -(Z + 0.0165), Y - 0.0020, 0.5 + s, 0.95)
fix(is_(TANG) & top, Z - 0.0480, -X, 0.25, 0.95)
fix(capped & (np.abs(sheet.nor[..., 0]) > 0.6), np.sign(X) * (Z + 0.3691), Y - 0.0195, 0.9, 0.85)
fix(is_(LEAF) & top, Z + 0.2480, -X, 1.2, 1.0)
fix(is_(PIN) & (np.abs(X) > 0.0103), np.where(X < 0, 1, -1) * (Z - PIVOT[2]), Y - PIVOT[1], 0.7, 0.86)
# Ridges for the thumb, and against the light on the rear sight.
spur = is_(HAMMER) & top & (Y > 0.036) & (Z > -0.012)
b.high -= spur * 2.2e-4 * smooth(0.2, 0.9, np.cos(Z * 2 * math.pi / 0.0011)) * smooth(0.0050, 0.0040, np.abs(X))
b.high -= (is_(HORN) & (sheet.nor[..., 2] > 0.8)) * 0.35e-4 * smooth(0.0, 0.9, np.cos(Y * 2 * math.pi / 0.0008))
p.to(mark.astype(np.float32), tone('#d8d2c4'), 0.35, 1.0)
p.rough = np.where(is_(HORN, RAMP) & ~mark, np.clip(p.rough + 0.12, 0, 1), p.rough)

# ---------------------------------------------------------------- tarred twine around the lever
c = is_(CORD) & sheet.on
road = curve(bow, 2000)
far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(road, axis=0), axis=1))]
_, i = cKDTree(road).query(np.stack([Z[c], Y[c]], 1))
way = np.gradient(road, axis=0)
way /= np.linalg.norm(way, axis=1)[:, None]
up = (Y[c] - road[i, 1]) * way[i, 0] - (Z[c] - road[i, 0]) * way[i, 1]
ang = np.arctan2(up, X[c])
turnp = far[i] / 0.00190 + ang / (2 * math.pi) + 0.10 * np.sin(far[i] * 410) + 0.07 * np.sin(far[i] * 930 + 1)
q = 2 * (turnp % 1) - 1
h = np.zeros((N, N), np.float32)
twist = np.cos(2 * math.pi * (ang * 0.0066 * 1000 / (2 * math.pi) / 1.35 + q * 0.55))
h[c] = 0.00045 * np.sqrt(np.clip(1 - q ** 2, 0, 1)) + 0.00012 * twist * np.sqrt(np.clip(1 - q ** 2, 0, 1))
gap = np.zeros((N, N), np.float32)
gap[c] = smooth(0.62, 1.0, np.abs(q))
b.high = np.where(c, h, b.high)
p.to(c.astype(np.float32), tone('#4c4133') * (1 + 0.25 * middle + 0.22 * small)[..., None], 0.88 - 0.10 * middle, 0.0)
turn = np.zeros((N, N), np.float32)
turn[c] = np.sin(np.floor(turnp) * 12.9898) * 43758.5453 % 1 - 0.5 + 0.35 * twist       # no turn is as light as the next
p.base = np.where(c[..., None], p.base * (1 + 0.42 * turn)[..., None], p.base)
p.to(gap * 0.85, tone('#130d08'), 0.9)
p.to((c * smooth(0.0, 0.9, middle + 0.3) * 0.45).astype(np.float32), tone('#211a13'), 0.50)
p.shade = np.where(c, p.shade * (1 - 0.6 * gap), p.shade)

# ---------------------------------------------------------------- brass bead, and a cartridge
b.brass(is_(BEAD))
s = sidep
z, a = Z - HOME[2], np.arctan2(Y - HOME[1], X - HOME[0])
r = np.hypot(X - HOME[0], Y - HOME[1])
p.sx[s], p.sy[s], p.shade[s] = 0, 0, np.maximum(p.shade[s], 0.85)
b.brass(s & (z > -0.0150), 0.25)
lead = s & (z <= -0.0150)
p.to(lead.astype(np.float32), tone('#6d6a68') * (1 + 0.14 * middle + 0.10 * small)[..., None], 0.46 + 0.08 * middle, 0.85)
face = s & (z > 0.0197)
b.high = np.where(face, -2.2e-4 * np.exp(-((r - 0.00265) / 0.0003) ** 2), b.high)
p.to((face & (r < 0.0024)).astype(np.float32), tone('#a8763f'), 0.33, 1.0)
stamp = Plate(14, 14, 60)
stamp.engrave(np.maximum(stamp.text('8', 0, 4.2, 1.7), stamp.text('8', 0, -4.2, 1.7)), 0.16, 1.2)
b.high += b.lay(stamp, face, (X - HOME[0]) * 1000, (Y - HOME[1]) * 1000)[0]
tarnish = s * smooth(0.1, 0.8, middle) * 0.35
p.to(tarnish.astype(np.float32), tone('#5e4322'), 0.45)

# ---------------------------------------------------------------- done
pictures = b.pictures()
whole = {k: (mesh.pick(piece == i), nodes[k][1]) for i, k in enumerate(('body', 'lever', 'hammer', 'bolt', 'shell'))}
write(TO, 'lever', whole, dict(sight=(0, LINE + 0.0006, SIGHT), muzzle=(0, BORE_Y, MUZZLE - 0.002), eject=(0.018, 0.0357, -0.119)), pictures, (88, 90, 84))
