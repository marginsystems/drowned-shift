"""Patches: grids of points that carry a surface, a tint and their own room in the light map. Everything in the cannery is made of them.

Coordinates here are the game's: metres, Y up, -Z out to sea.
"""

import json
from contextlib import contextmanager
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
SET = json.loads((HERE / "surfaces.json").read_text())
LAYERS = [s["id"] for s in SET["surfaces"]]
METRES = {s["id"]: s["metres"] for s in SET["surfaces"]}
PROPS = [p["id"] for p in SET["props"]]
GRAIN = {"planks", "wood"}  # their boards run along v in the scan, not along u


class Mat:
    """A layer of the surface array, tinted. wet and frost are 0..1, glow is light it gives off (it follows the lamps)."""

    def __init__(self, layer, tint=(1, 1, 1), rough=1.0, wet=0.0, frost=0.0, glow=0.0, scale=1.0):
        self.layer, self.rough, self.wet, self.frost, self.glow, self.scale = layer, rough, wet, frost, glow, scale
        self.tint = np.array(tint if hasattr(tint, "__len__") else (tint,) * 3, float)

    def but(self, **k):
        m = Mat(self.layer, self.tint, self.rough, self.wet, self.frost, self.glow, self.scale)
        for a, v in k.items():
            setattr(m, a, np.array(v if hasattr(v, "__len__") else (v,) * 3, float) if a == "tint" else v)
        return m


class Patch:
    __slots__ = ("zone", "p", "n", "uv", "mat", "lit", "density", "tint", "sway", "lm", "prop", "tris")


class Builder:
    def __init__(self):
        self.patches = []
        self.zone = "packing"
        self.frames = []
        self.rng = np.random.default_rng(1961)

    # ------------------------------------------------ where things go
    @contextmanager
    def at(self, x=0, y=0, z=0, yaw=0, pitch=0, roll=0, scale=1.0):
        """Everything added inside is turned (yaw as in the game: 0 looks to -Z) and then moved."""
        cy, sy, cp, sp, cr, sr = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch), np.cos(roll), np.sin(roll)
        turn = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
        self.frames.append((turn * scale, turn, np.array([x, y, z], float)))
        try:
            yield
        finally:
            self.frames.pop()

    def place(self, p, n=None):
        for scaled, turn, move in reversed(self.frames):
            p = p @ scaled.T + move
            n = None if n is None else n @ turn.T
        return p, n

    @contextmanager
    def room(self, zone):
        was, self.zone = self.zone, zone
        try:
            yield
        finally:
            self.zone = was

    # ------------------------------------------------ the one primitive
    def grid(self, p, uv, mat, lit="vertex", density=None, normal=None, tint=None, sway=None, tris=None, prop=None):
        """p: (m, n, 3) points. The face looks along (d/di) x (d/dj). uv in metres."""
        q = Patch()
        p = np.asarray(p, float)
        if normal is None:
            du = np.gradient(p, axis=0) if p.shape[0] > 2 else np.repeat((p[-1] - p[0])[None], p.shape[0], 0)
            dv = np.gradient(p, axis=1) if p.shape[1] > 2 else np.repeat((p[:, -1] - p[:, 0])[:, None], p.shape[1], 1)
            normal = np.cross(du, dv)
            # Where a grid closes to a point, take the normal of the neighbours.
            size = np.linalg.norm(normal, axis=-1, keepdims=True)
            mean = normal.sum(axis=(0, 1))
            normal = np.where(size > 1e-12, normal / np.maximum(size, 1e-12), mean / max(np.linalg.norm(mean), 1e-9))
        q.zone, q.mat, q.lit, q.density, q.prop, q.tris = self.zone, mat, lit, density, prop, tris
        q.p, q.n = self.place(p, normal)
        metres = 1 if prop is not None else METRES[mat.layer] * mat.scale
        q.uv = np.asarray(uv, float) / metres
        q.tint = np.broadcast_to(np.asarray(mat.tint if tint is None else tint, float), p.shape)
        q.sway = np.zeros(p.shape[:2]) if sway is None else np.broadcast_to(np.asarray(sway, float), p.shape[:2])
        self.patches.append(q)
        return q

    def rect(self, o, u, v, mat, lit="map", density=None, step=None, shift=None):
        """A flat rectangle from corner o along u and v. It looks along u x v."""
        o, u, v = (np.asarray(a, float) for a in (o, u, v))
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        if lu < 1e-5 or lv < 1e-5:
            return None
        nu = nv = 1
        if lit == "vertex":
            step = step or 0.7
            nu, nv = max(1, round(lu / step)), max(1, round(lv / step))
        s, t = np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)
        p = o + s[:, None, None] * u + t[None, :, None] * v
        if shift is None and not self.frames:
            a, b = o @ u / lu, o @ v / lv  # neighbours line up
        else:
            a, b = shift if shift is not None else self.rng.uniform(0, 5, 2)
        uv = np.stack(np.broadcast_arrays(a + s[:, None] * lu, b + t[None, :] * lv), -1)
        n = np.cross(u, v) / (lu * lv)
        return self.grid(p, uv, mat, lit, density, normal=np.broadcast_to(n, p.shape))

    # ------------------------------------------------ made of it
    def box(self, x0, x1, y0, y1, z0, z1, mat, faces="xXyYzZ", lit="vertex", density=None, step=None, along=None):
        """faces: small letter for the low side, capital for the high side. along: the way the boards run, 'x', 'y' or 'z'."""
        w, h, d = x1 - x0, y1 - y0, z1 - z0
        X, Y, Z = np.array([w, 0, 0.0]), np.array([0, h, 0.0]), np.array([0, 0, d * 1.0])
        k = dict(lit=lit, density=density, step=step, shift=tuple(self.rng.uniform(0, 5, 2)) if along else None)
        todo = {
            "x": ((x0, y0, z0), Z, Y), "X": ((x1, y0, z1), -Z, Y), "z": ((x1, y0, z0), -X, Y), "Z": ((x0, y0, z1), X, Y),
            "Y": ((x0, y1, z1), X, -Z), "y": ((x0, y0, z0), X, Z),
        }
        for f in faces:
            o, u, v = todo[f]
            if along:
                axis = {"x": 0, "y": 1, "z": 2}[along]
                if abs(u[axis]) > 1e-9:  # the grain runs along v
                    o, u, v = np.asarray(o, float) + u, v, -u
            self.rect(o, u, v, mat, **k)

    def beam(self, a, b, w, h, mat, up=(0, 1, 0), lit="vertex", step=0.7, ends=False):
        """A bar from a to b, w wide and h high."""
        a, b, up = (np.asarray(v, float) for v in (a, b, up))
        d = b - a
        l = np.linalg.norm(d)
        f = d / l
        s = np.cross(f, up)
        if np.linalg.norm(s) < 1e-6:
            s = np.cross(f, (1, 0, 0))
        s /= np.linalg.norm(s)
        t = np.cross(s, f)
        shift = tuple(self.rng.uniform(0, 5, 2))
        for n, e, wn, we in ((s, t, w, h), (-s, -t, w, h), (t, -s, h, w), (-t, s, h, w)):
            # u along the bar, v across. u x v has to be n, and f x e = n.
            e = e if np.dot(np.cross(f, e), n) > 0 else -e
            o = a + n * wn / 2 - e * we / 2
            if mat.layer in GRAIN: self.rect(o + d, e * we, -d, mat, lit=lit, step=step, shift=shift)  # wood is sawn along its grain
            else: self.rect(o, d, e * we, mat, lit=lit, step=step, shift=shift)
        if ends:
            self.rect(b - s * w / 2 - t * h / 2, s * w, t * h, mat, lit=lit, shift=shift) if np.dot(np.cross(s, t), f) > 0 else self.rect(b - s * w / 2 - t * h / 2, t * h, s * w, mat, lit=lit, shift=shift)
            self.rect(a - s * w / 2 - t * h / 2, t * h, s * w, mat, lit=lit, shift=shift) if np.dot(np.cross(t, s), -f) > 0 else self.rect(a - s * w / 2 - t * h / 2, s * w, t * h, mat, lit=lit, shift=shift)

    def ibeam(self, a, b, w, h, mat, up=(0, 1, 0), step=0.9):
        a, b, u = np.asarray(a, float), np.asarray(b, float), np.asarray(up, float)
        t = 0.018
        self.beam(a + u * (h / 2 - t / 2), b + u * (h / 2 - t / 2), w, t, mat, up, step=step)
        self.beam(a - u * (h / 2 - t / 2), b - u * (h / 2 - t / 2), w, t, mat, up, step=step)
        self.beam(a, b, 0.014, h - 2 * t, mat, up, step=step)

    def tube(self, points, r, mat, sides=8, step=0.8, lit="vertex", density=None, caps=False, sway=None):
        """A pipe through the points. r may differ at each of them."""
        pts = [np.asarray(p, float) for p in points]
        rs = list(r) if hasattr(r, "__len__") else [r] * len(pts)
        rings, radii = [pts[0]], [rs[0]]
        for a, b, ra, rb in zip(pts, pts[1:], rs, rs[1:]):
            n = max(1, round(np.linalg.norm(b - a) / step)) if step else 1
            for i in range(1, n + 1):
                rings.append(a + (b - a) * i / n)
                radii.append(ra + (rb - ra) * i / n)
        rings = np.array(rings)
        d = np.gradient(rings, axis=0)
        still = np.linalg.norm(d, axis=1) < 1e-9
        d[still] = rings[-1] - rings[0]  # two rings in one place make a step
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        up = np.array([0, 1.0, 0]) if abs(d[0][1]) < 0.9 else np.array([1.0, 0, 0])
        s = np.cross(d[0], up)
        out, nor = [], []
        turn = np.linspace(0, 2 * np.pi, sides + 1)
        for p, f, rr in zip(rings, d, radii):
            s = s - f * (s @ f)
            s /= np.linalg.norm(s)
            t = np.cross(f, s)
            ring = np.cos(turn)[:, None] * s + np.sin(turn)[:, None] * t
            nor.append(ring)
            out.append(p + ring * rr)
        p, n = np.array(out), np.array(nor)
        along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(rings, axis=0), axis=1))]
        around = turn / (2 * np.pi) * max(METRES[mat.layer] * mat.scale * max(1, round(2 * np.pi * max(rs) / (METRES[mat.layer] * mat.scale))), 1e-3)
        uv = np.stack(np.broadcast_arrays(along[:, None], around[None, :]), -1) + self.rng.uniform(0, 3, 2)
        # d x (around) looks inwards for this frame, so turn the grid over.
        self.grid(p[:, ::-1], uv[:, ::-1], mat, lit, density, normal=n[:, ::-1], sway=sway)
        if caps:
            for k, sign in ((0, -1), (-1, 1)):
                self.disc(rings[k], d[k] * sign, radii[k], mat, sides, lit=lit, density=density)

    def disc(self, c, n, r, mat, sides=16, lit="vertex", density=None, inner=0.0, tint=None):
        c, n = np.asarray(c, float), np.asarray(n, float) / np.linalg.norm(n)
        s = np.cross(n, (0, 1, 0) if abs(n[1]) < 0.9 else (1, 0, 0))
        s /= np.linalg.norm(s)
        t = np.cross(n, s)
        a = np.linspace(0, 2 * np.pi, sides + 1)
        ring = np.cos(a)[:, None] * s + np.sin(a)[:, None] * t
        rr = np.array([inner, r]) if r - inner < 0.35 else np.linspace(inner, r, 3)
        p = c + rr[:, None, None] * ring[None]
        uv = np.stack([rr[:, None] * np.cos(a)[None], rr[:, None] * np.sin(a)[None]], -1) + self.rng.uniform(0, 3, 2)
        self.grid(p, uv, mat, lit, density, normal=np.broadcast_to(n, p.shape), tint=tint)

    def turned(self, profile, mat, sides=16, lit="vertex", density=None, axis="y", smooth=True):
        """profile: (radius, height) pairs from the bottom up, turned round the axis."""
        a = np.linspace(0, 2 * np.pi, sides + 1)
        prof = np.array(profile, float)
        along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]
        def ring(r, h):
            c, s = np.cos(a) * r, np.sin(a) * r
            hh = np.full_like(a, h)
            return np.stack([c, hh, s] if axis == "y" else [c, s, hh] if axis == "z" else [hh, c, s], -1)
        def slope(d):
            return np.array([d[1], -d[0]]) / max(np.linalg.norm(d), 1e-9)
        tiles = max(1, round(2 * np.pi * prof[:, 0].max() / (METRES[mat.layer] * mat.scale))) * METRES[mat.layer] * mat.scale
        off = self.rng.uniform(0, 3, 2)
        spans = [(0, len(prof))] if smooth else [(i, i + 2) for i in range(len(prof) - 1)]
        for i0, i1 in spans:
            part = prof[i0:i1]
            grad = np.gradient(part, axis=0)
            p = np.array([ring(r, h) for r, h in part])
            n = np.array([ring(*slope(g)) for g in grad])
            uv = np.stack(np.broadcast_arrays(along[i0:i1, None], a[None] / (2 * np.pi) * tiles), -1) + off
            if axis == "y":
                self.grid(p, uv, mat, lit, density, normal=n)
            else:
                self.grid(p[:, ::-1], uv[:, ::-1], mat, lit, density, normal=n[:, ::-1])

    def lump(self, c, size, mat, sides=10, rings=7, rough=0.12, tint=None):
        """A sack, a stone, a heap."""
        a, b = np.linspace(0, 2 * np.pi, sides + 1), np.linspace(-np.pi / 2, np.pi / 2, rings)
        k = 1 + self.rng.normal(0, rough, (rings, sides + 1))
        k[:, -1] = k[:, 0]
        k[0], k[-1] = k[0].mean(), k[-1].mean()
        sq = lambda v: np.sign(v) * np.abs(v) ** 0.7
        p = np.stack([sq(np.cos(b))[:, None] * sq(np.cos(a)), np.repeat(sq(np.sin(b))[:, None], sides + 1, 1), sq(np.cos(b))[:, None] * sq(np.sin(a))], -1) * k[..., None]
        p = p * np.asarray(size, float) / 2 + np.asarray(c, float)
        uv = np.stack(np.broadcast_arrays(np.linspace(0, size[1] * 1.5, rings)[:, None], a[None] / 6.283 * METRES[mat.layer]), -1)
        self.grid(p, uv, mat, tint=tint)


# ---------------------------------------------------------------- room in the light map
def pack(patches, size, pad=2):
    """Shelves, tall ones first. Sets patch.lm = (x, y, w, h, turned) in texels; the patch covers exactly that."""
    todo = []
    for q in patches:
        if q.lit != "map":
            continue
        lu = np.linalg.norm(np.diff(q.p, axis=0), axis=-1).sum(axis=0).max()
        lv = np.linalg.norm(np.diff(q.p, axis=1), axis=-1).sum(axis=1).max()
        w, h = max(2, round(lu * q.density)), max(2, round(lv * q.density))
        turned = h > w
        todo.append((min(w, h), max(w, h), turned, q))
    todo.sort(key=lambda t: (-t[0], -t[1]))
    shelves, y = [], 0
    for h, w, turned, q in todo:
        for s in shelves:
            if s[1] >= h + 2 * pad and s[2] + w + 2 * pad <= size and s[1] <= (h + 2 * pad) * 1.6 + 2:
                break
        else:
            s = [y, h + 2 * pad, 0]
            y += s[1]
            if y > size or w + 2 * pad > size:
                raise ValueError(f"light map is full: {len(shelves)} shelves")
            shelves.append(s)
        q.lm = (s[2] + pad, s[0] + pad, w, h, turned)
        s[2] += w + 2 * pad
    used = sum((h + 2 * pad) * (w + 2 * pad) for h, w, _, _ in todo) / size**2
    print(f"light map {size}: {len(todo)} islands, {used:.0%} covered, filled to {y / size:.0%}")


def light_uv(q, size):
    m, n = q.p.shape[:2]
    du = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q.p, axis=0), axis=-1).mean(axis=1))]
    dv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q.p, axis=1), axis=-1).mean(axis=0))]
    s, t = np.broadcast_arrays((du / max(du[-1], 1e-9))[:, None], (dv / max(dv[-1], 1e-9))[None, :])
    x, y, w, h, turned = q.lm
    if turned:
        s, t = t, s
    return np.stack([(x + s * w) / size, (y + t * h) / size], -1)


def triangles(m, n):
    """Two for every cell, looking along (d/di) x (d/dj)."""
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing="ij")
    a, b, c, d = i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1
    return np.stack([a, b, c, a, c, d], -1).reshape(-1, 3)
