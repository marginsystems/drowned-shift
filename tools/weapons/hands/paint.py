"""Paints the arms: skin that is cold and wet, a worn leather glove, a knitted cuff, an oilskin sleeve.

    Every part is painted in its own room of the texture, from the place of each point in space, so that a stain runs on over a seam. Colours are
    sRGB from 0 to 1, heights and lengths are millimetres.
"""
import io
import os

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates

import source
from arm import ROOM, SIZE, smooth
from mesh import unit


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t)
    return a + (np.asarray(b) - a) * (t[..., None] if np.ndim(a) == 3 and t.ndim == 2 else t)


def rgb(*c):
    return np.array(c, float) / 255


def noise(p, size, seed, rounds=3):
    """Soft noise in space with grains of `size` millimetres, about -1 to 1, each round half as large."""
    grid = np.random.default_rng(seed).standard_normal((32, 32, 32))
    out, k, sum_ = 0, 1.0, 0
    for i in range(rounds):
        q = p / size * 2 ** i + np.array([3.1, 7.7, 5.3]) * (i + 1)
        out = out + k * map_coordinates(grid, np.moveaxis(q, -1, 0), order=1, mode='grid-wrap')
        sum_ += k * k
        k *= 0.55
    return out / sum_ ** 0.5


class Field:
    """One part spread over its room: for every point of the texture its place, its normal and the size of a point."""

    def __init__(self, part, room=None, top=None):
        x, y, self.w, self.h = ROOM[room or part.name]
        self.part = part
        uv = part.uv - [x, y] - 0.5
        n = smooth(part)
        who = np.full((self.h, self.w), -1)
        bary = np.zeros((self.h, self.w, 3))
        for i, (a, b, c) in enumerate(uv[part.f]):
            lo, hi = np.floor(np.minimum(np.minimum(a, b), c)).astype(int), np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
            lo, hi = np.maximum(lo, 0), np.minimum(hi, [self.w - 1, self.h - 1])
            if (hi < lo).any():
                continue
            u, v = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
            d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(d) < 1e-9:
                continue
            s = ((u - a[0]) * (c[1] - a[1]) - (v - a[1]) * (c[0] - a[0])) / d
            t = ((b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0])) / d
            ok = (s >= -1e-4) & (t >= -1e-4) & (s + t <= 1 + 1e-4)
            who[v[ok], u[ok]] = i
            bary[v[ok], u[ok]] = np.stack([1 - s - t, s, t], -1)[ok]
        self.mask = who >= 0
        self.top = self.mask if top is None else self.mask & (who < top)
        near = distance_transform_edt(~self.mask, return_distances=False, return_indices=True)
        self.near = tuple(near)
        f = part.f[who[self.near]]
        bary = bary[self.near][..., None]
        self.p = (part.p[f] * bary).sum(2) * 1000
        self.n = unit((n[f] * bary).sum(2))
        # The size of a point: measured where the part really is.
        tri = part.p[part.f] * 1000
        e = uv[part.f]
        m = np.stack([e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]], 1)
        flat = abs(np.linalg.det(m)) < 1e-6
        m[flat] = np.eye(2)
        d = np.linalg.inv(m) @ np.stack([tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]], 1)
        d[flat] = np.eye(3)[:2]
        self.along = d[who[self.near]]  # how the place changes with a step to the right and a step down
        size = np.linalg.norm(self.along, axis=-1)
        self.du, self.dv = gaussian_filter(size[..., 0], 4), gaussian_filter(size[..., 1], 4)

    def normal(self, height, tilt=None):
        """The normal map of a height: x to the right, y up. `tilt` is a slope there already is."""
        hv, hu = np.gradient(height)
        m = np.minimum(self.du, self.dv)
        x, y = -hu / m, hv / m
        if tilt is not None:
            x, y = x + tilt[0], y + tilt[1]
        n = unit(np.stack([x, y, np.ones_like(x)], -1))
        return n * 0.5 + 0.5

    def blur(self, a, size):
        """Softened by so many millimetres."""
        s = (size / np.median(self.dv[self.mask]), size / np.median(self.du[self.mask]))
        return gaussian_filter(a, s + (0,) * (a.ndim - 2))


def under(raw, p):
    """The colour of the model below each point."""
    from mathutils import Vector
    from body import tree
    place, _, uv, face = source.load(raw)
    colour = source.picture(raw, 'baseColor').astype(np.float32) / 255
    bvh = tree(place * 1000, face)
    out = np.zeros((*p.shape[:2], 2))
    flat, to = p.reshape(-1, 3), out.reshape(-1, 2)
    tri, tex = place[face] * 1000, uv[face]
    hit = np.zeros(len(flat), int)
    at = np.zeros((len(flat), 3))
    for i, q in enumerate(flat.tolist()):
        a, _, j, _ = bvh.find_nearest(Vector(q))
        hit[i], at[i] = j, a
    a, b, c = tri[hit, 0], tri[hit, 1], tri[hit, 2]
    u, v, w = b - a, c - a, at - a
    uu, uv_, vv, wu, wv = (u * u).sum(1), (u * v).sum(1), (v * v).sum(1), (w * u).sum(1), (w * v).sum(1)
    d = np.maximum(uu * vv - uv_ * uv_, 1e-12)
    s, t = (vv * wu - uv_ * wv) / d, (uu * wv - uv_ * wu) / d
    to[:] = tex[hit, 0] * (1 - s - t)[:, None] + tex[hit, 1] * s[:, None] + tex[hit, 2] * t[:, None]
    h, w_ = colour.shape[:2]
    q = [out[..., 1] * h - 0.5, out[..., 0] * w_ - 0.5]
    return np.stack([map_coordinates(colour[..., i], q, order=1, mode='nearest') for i in range(3)], -1)


#: Half the width of each nail, seen from above, its length, and how far its edge lies before the tip, in millimetres.
NAIL = {'index': (5.5, 11.2, 1.6), 'middle': (5.8, 11.8, 1.6), 'ring': (5.4, 11.2, 1.6), 'little': (4.4, 9.2, 1.4), 'thumb': (7.4, 13.8, 1.8)}
COLD = rgb(190, 156, 138)


def skin(part, raw, seed=1):
    f = Field(part)
    k = part.more['finger']
    rng = np.random.default_rng(seed)
    row = 1 - (np.arange(f.h) + 0.5 - 3) / (f.h - 6)
    long = part.more['long']
    from_tip = (long[-1] - np.clip(row, 0, 1) * long[-1])[:, None] * np.ones(f.w)  # millimetres from the tip along the skin
    out = np.interp(row, 1 - part.more['down'], part.more['along'])[:, None] * np.ones(f.w)  # millimetres out of the leather
    col = ((np.arange(f.w) + 0.5 - 3) / (f.w - 6) - 0.5)[None] * np.ones((f.h, 1))  # 0 in the middle of the nail, a half at the palm
    girth = gaussian_filter1d(np.median(f.du, 1) * (f.w - 6), 3)[:, None]
    side = col * girth
    back = np.cos(col * 2 * np.pi)

    c = under(raw, f.p)
    light = c @ [0.35, 0.5, 0.15]
    fine = light / np.maximum(f.blur(light, 1.6), 0.05) - 1
    # The model is blank in places. There, and where its own nail was, the detail comes from the good skin beside it.
    busy = f.blur(abs(light - f.blur(light, 0.35)), 1.0)
    blank = ease(0.0065, 0.0035, busy)
    half, length, back_off = NAIL[k]
    # The nail is laid out flat above the finger, so that it keeps its shape where the skin closes over the tip.
    from body import AXES, edge
    a, e = AXES[k], edge(k)
    way, up, over = a.frame(np.array(a.at[3] - 0.006))
    q = f.p - a.p[-1] * 1000
    y = (q @ way)[f.mask].max() - q @ way - back_off
    side = q @ over
    side = side - np.median(side[(abs(col) < 0.02) & (y > 0) & (y < length)])
    y = y - 0.10 * side ** 2 * 0.35
    r = 3.2 if k != 'thumb' else 4.2
    qx, qy = abs(side) - (half - r), np.maximum(r - y, y - (length - r))
    round_ = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
    d = np.where(y < length * 0.45, np.maximum(abs(side) - half, -y), round_)  # square at the edge, round at the root
    d = np.where(f.n @ up > 0.12, d, np.maximum(d, 3))
    lost = np.maximum(blank, ease(2.6, 1.2, d) if k != 'thumb' else ease(8.5, 6.0, d))
    lost = np.maximum(lost, ease(5.5, 4.0, from_tip) * (back > -0.2))
    lost = np.maximum(lost, ease(0.3, 0.6, f.blur((c[..., 0] < c[..., 1] * 1.25).astype(float), 0.7) * 2))  # the green glove of the model
    pores = noise(f.p, 0.55, 11, 2) * 0.030 + noise(f.p, 1.5, 12, 2) * 0.018
    cells = -abs(noise(f.p * [1, 0.7, 1], 0.9, 13, 1)) * 0.05 + 0.03
    fine = mix(np.clip(fine, -0.5, 0.3), pores + cells, np.clip(f.blur(lost, 0.5), 0, 1))

    # Tone: cold and wet, red where the bone is near and at the tips, bluish around the nails.
    spots = noise(f.p, 9, 21, 3)
    tone = mix(np.broadcast_to(COLD, f.p.shape).copy(), rgb(170, 128, 116), 0.30 + 0.22 * spots)
    for j in (a.at[2:3] if k == 'thumb' else a.at[1:3]):
        at = (j - e) * 1000
        red = np.exp(-((out - at) / 7.5) ** 2) * np.clip(back + 0.15, 0, 1)
        tone = mix(tone, rgb(180, 110, 96), 0.42 * red)
        crease = np.exp(-((out - at) / 1.1) ** 2) * np.clip(-back, 0, 1)
        tone = mix(tone, rgb(142, 84, 74), 0.45 * crease)
    tone = mix(tone, rgb(186, 122, 110), 0.38 * ease(13, 3, from_tip) * np.clip(0.55 - back, 0, 1))
    tone = mix(tone, rgb(158, 120, 126), 0.35 * ease(7, 0.5, d) * (back > 0))
    veins = noise(f.p * [1, 0.35, 1], 6, 31, 2)
    tone = mix(tone, rgb(150, 126, 128), 0.16 * ease(0.4, 1.4, veins))
    tone = tone * (1 + np.stack([0.75 * fine, 1.0 * fine, 1.1 * fine], -1) * 1.05)
    height = np.clip(fine, -0.35, 0.2) * 0.42

    # Dirt sits in every fold, at the edge of the leather, and in patches of grease.
    deep = ease(0.03, 0.22, -fine)
    stain = ease(0.25, 1.5, noise(f.p, 5, 41, 4) + 0.35)
    tone = mix(tone, rgb(70, 48, 36), np.clip(0.38 * deep + 0.20 * stain, 0, 0.8))
    tone = mix(tone, rgb(84, 56, 40), 0.60 * ease(4.5, 0.2, out + 1.2 * noise(f.p, 2.5, 42, 2)))
    tone = tone * (0.55 + 0.45 * ease(-1.0, 2.2, out))[..., None]

    # The nail: a plate in its bed, short, ridged, with dirt below its edge.
    plate = ease(0.12, -0.12, d)
    edge_ = np.where(y < length * 0.45, 0, 1)
    ridges = np.interp(side * 6, np.arange(-80, 81), gaussian_filter1d(rng.standard_normal(161), 0.8)) * 0.012
    white = ease(1.5, 0.9, y + 0.25 * np.cos(side / half * 1.4) + 0.15 * noise(f.p, 1.2, 51, 1))
    moon = ease(0.5, -0.5, np.hypot(side / 0.62, (length - y) / 0.9) - half * 0.55)
    body_ = mix(np.broadcast_to(rgb(184, 145, 134), tone.shape).copy(), rgb(166, 131, 134), 0.35 + 0.2 * spots)
    body_ = mix(body_, rgb(200, 172, 160), 0.55 * moon)
    body_ = mix(body_, rgb(186, 172, 150), white)
    body_ = mix(body_, rgb(52, 40, 32), 0.85 * ease(0.75, 0.2, abs(y - 1.15 + 0.12 * noise(f.p, 0.8, 52, 2))) * (0.55 + 0.45 * np.clip(noise(f.p, 3, 53, 1), -1, 1)))
    body_ = body_ * (1 + ridges * 2.5 + 0.03 * noise(f.p, 1.2, 54, 2))[..., None]
    tone = mix(tone, body_, plate)
    groove = np.exp(-((d - 0.15) / 0.28) ** 2)
    tone = mix(tone, rgb(74, 44, 38), 0.62 * groove * (0.75 + 0.25 * np.clip(noise(f.p, 2, 55, 2), -1, 1)))
    fold = np.exp(-((d - 1.1) / 0.75) ** 2) * np.where(y > 0.5, 1, 0)
    height = height * (1 - plate) + plate * (0.10 + ridges * 0.8) + 0.26 * fold - 0.24 * groove
    under_edge = ease(0.1, -1.0, y) * ease(half + 0.5, half - 0.7, abs(side))
    height = height - 0.55 * under_edge * ease(-3, -1, y)
    tone = mix(tone, rgb(96, 62, 50), 0.6 * under_edge * ease(-2.4, -0.6, y))

    # A graze on one knuckle, half healed.
    if k in ('index', 'ring'):
        at = (a.at[1] - e) * 1000
        g = np.hypot((side - (2.2 if k == 'index' else -2.6)) / 1.9, (out - at - 1.6) / 1.1) + 0.35 * noise(f.p, 1.3, 61, 2)
        g = np.where(back > 0.2, g, 9)
        scab = ease(1.15, 0.75, g)
        tone = mix(tone, rgb(92, 30, 26), 0.80 * scab)
        tone = mix(tone, rgb(190, 96, 86), 0.4 * ease(2.2, 1.0, g) * (1 - scab))
        height = height + 0.16 * scab * (1 + 0.5 * noise(f.p, 0.6, 62, 2))

    # Wet: a thin film that lies in patches; between them skin is dull.
    film = ease(-0.2, 1.0, noise(f.p, 7, 71, 3))
    rough = 0.60 - 0.17 * film + 0.12 * deep - 0.06 * np.clip(-back, 0, 1) + 0.03 * noise(f.p, 0.7, 72, 2)
    rough = mix(rough, 0.36 + 0.10 * noise(f.p, 1.5, 73, 2), plate * (1 - 0.5 * white))
    return f, tone, rough, height, None


class Hide:
    """A photographed piece of leather: its colour against its mean, its height and its roughness, by place in millimetres."""

    def __init__(self, folder, shrink=0.55, size=500.0):
        at = lambda k: np.asarray(Image.open(os.path.join(folder, f'fabric_leather_02_{k}_2k.png'))).astype(float)
        c = at('Diffuse')[..., :3] / 255
        l = c @ [0.35, 0.5, 0.15]
        blur = lambda a, s: gaussian_filter(a, s, mode='wrap')
        h = at('Displacement')
        h = (h[..., 0] if h.ndim == 3 else h)
        h = h / (65535 if h.max() > 255 else 255)
        r = at('Rough') / 255
        self.fine = l / blur(l, 14) - 1
        self.broad = blur(l, 14) / l.mean() - 1
        self.crease = blur(h, 0.8) - blur(h, 9)
        self.crease /= self.crease.std()
        self.rough = r - r.mean()
        self.step = size / 2048 * shrink

    def at(self, a, q):
        return map_coordinates(a, [q[..., 1] / self.step, q[..., 0] / self.step], order=1, mode='grid-wrap')


def rim(field):
    """For every point: how far it is from the cut edge of its piece, and how far along that edge its nearest point lies."""
    from scipy.spatial import cKDTree
    from skimage.measure import find_contours
    best = max(find_contours(np.pad(gaussian_filter(field.top.astype(float), 1.2), 1), 0.5), key=len) - 1
    closed = gaussian_filter1d(best, 5, axis=0, mode='wrap')
    k = 1 / np.median(field.du[field.mask])
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(closed, axis=0), axis=1))]) / k
    y, x = np.mgrid[:field.h, :field.w]
    d, i = cKDTree(closed).query(np.stack([y, x], -1).reshape(-1, 2), workers=2)
    d = d.reshape(y.shape) / k
    return np.where(field.top, d, -d), along[i].reshape(y.shape)


def stitch(d, along, off, pitch=2.7, thick=0.42):
    """A row of stitches `off` millimetres from a line: (thread 0 to 1, height of the thread, the dent around it)."""
    t = (along / pitch) % 1 - 0.5
    dx, dy = np.maximum(abs(t) - 0.34, 0) * pitch, d - off - 0.10 * np.sin(t * 6.28)
    r = np.hypot(dx, dy)
    thread = ease(thick + 0.12, thick - 0.12, r)
    high = np.sqrt(np.clip(1 - (r / thick) ** 2, 0, 1)) * (0.75 + 0.25 * np.cos(t * 6.28 * 1.4))
    dent = np.exp(-(dy / 0.75) ** 2)
    hole = np.exp(-(np.hypot((abs(t) - 0.5) * pitch, dy) / 0.35) ** 2)
    return thread, high, dent, hole


DARK, WORN = rgb(74, 52, 36), rgb(128, 98, 68)


def leather(part, room, hide, seed=1, tear=False):
    f = Field(part, part.name, part.more['top'])
    x, y, w, h = ROOM[part.name]
    v, u = np.mgrid[:f.h, :f.w]
    k = part.more['scale'] / 1000
    # Each piece is cut from its own part of the hide, clear of the edge of the photograph.
    flat = np.stack([u, v], -1) / k + {'back': (6, 8), 'back_L': (134, 78), 'palm': (100, 6), 'thumb': (8, 190)}[room]
    d, along = rim(f)
    fine, broad, crease, gloss = (hide.at(a, flat) for a in (hide.fine, hide.broad, hide.crease, hide.rough))
    p, n = f.p, f.n
    s = 100 * seed
    big, mid, small = noise(p, 26, s + 1, 3), noise(p, 9, s + 2, 4), noise(p, 2.2, s + 3, 3)

    from body import AXES, FINGERS, beyond
    step = 4
    who, out, far = beyond(p[::step, ::step].reshape(-1, 3) / 1000)
    grow = lambda a: map_coordinates(a.reshape(p[::step, ::step].shape[:2]).astype(float), [v / step, u / step], order=1, mode='nearest')
    out = grow(out) * 1000
    knuckles = np.exp(-(out / 11) ** 2) * ease(-0.1, 0.7, n[..., 2]) if part.name == 'back' else np.zeros_like(out)

    # Folds the glove has taken from the hand: across the backs of the knuckles and between thumb and first finger.
    fold = np.zeros_like(out)
    if part.name == 'back':
        warp = out + 1.6 * noise(p, 6, s + 4, 2)
        fold = np.clip(np.cos(warp * 2 * np.pi / 4.6 + 1.4 * noise(p, 11, s + 11, 2)), -0.2, 1) * np.exp(-((out - 2) / 9) ** 2) * ease(0.0, 0.6, noise(p * [0.5, 1, 1], 7, s + 5, 2) + 0.45)
    height = 0.055 * np.clip(crease, -3, 2) + 0.35 * np.clip(fine, -0.3, 0.3) + 0.10 * mid - 0.30 * fold

    # Use: lighter where it rubs, dark with grease where it grips.
    rub = np.clip(0.75 * knuckles + 0.55 * ease(0.2, 1.4, mid + 0.5 * big) + 1.1 * ease(3.2, 0.3, d + 0.7 * small) * ease(-0.7, 0.8, mid), 0, 1)
    rub = np.clip(rub * (0.65 + 0.35 * np.clip(crease, -1, 1.5)) , 0, 1)
    tone = mix(np.broadcast_to(DARK, p.shape).copy(), WORN, 0.72 * rub)
    tone = tone * (1 + 0.9 * fine + 0.45 * broad + 0.10 * big)[..., None]
    grease = ease(0.1, 1.4, noise(p, 16, s + 6, 4) + (0.7 if part.name != 'back' else -0.2))
    tone = mix(tone, rgb(38, 29, 23), 0.55 * grease)
    tone = mix(tone, rgb(34, 24, 18), np.clip(0.50 * np.clip(fold, 0, 1) + 0.35 * ease(0.6, 2.4, -crease), 0, 0.85))
    # Salt dries at the edge of old wet patches.
    tide = noise(p, 19, s + 7, 3)
    line = np.exp(-((tide - 0.55) / 0.055) ** 2) * ease(-0.2, 0.7, small + 0.4)
    tone = mix(tone, rgb(158, 148, 130), 0.34 * line)
    # Scratches.
    rng = np.random.default_rng(s + 8)
    scratch = np.zeros((f.h, f.w))
    for _ in range(46):
        a = rng.uniform([0, 0], [f.w, f.h])
        t = rng.uniform(0, np.pi)
        l, bend = rng.uniform(12, 70), rng.uniform(-0.004, 0.004)
        q = a + np.outer(np.arange(-l / 2, l / 2, 0.5), [np.cos(t), np.sin(t)]) + np.outer(np.arange(-l / 2, l / 2, 0.5) ** 2 * bend, [-np.sin(t), np.cos(t)])
        i = np.round(q).astype(int)
        i = i[(i >= 0).all(1) & (i[:, 0] < f.w) & (i[:, 1] < f.h)]
        scratch[i[:, 1], i[:, 0]] = np.maximum(scratch[i[:, 1], i[:, 0]], rng.uniform(0.3, 1))
    scratch = np.clip(gaussian_filter(scratch, 0.6) * 2, 0, 1)
    tone = mix(tone, rgb(140, 112, 82), 0.45 * scratch)
    height = height - 0.10 * scratch

    # The seam: the edge is turned under, and sewn twice at the wrist and the fingers.
    roll = np.sqrt(np.clip(1 - ((np.clip(d, 0, 1.3) - 1.3) / 1.3) ** 2, 0, 1))
    height = height + 0.55 * roll - 0.30 * np.exp(-((d - 2.9) / 0.5) ** 2)
    tone = tone * (0.62 + 0.38 * ease(-0.2, 0.9, d))[..., None]
    rows = [(d, along, 2.0)]
    if part.name == 'back':
        # Three seams run down the back, as on every working glove.
        knuckle = [AXES[k_].p[0] * 1000 for k_ in FINGERS[:4]]
        for i in range(3):
            a = (knuckle[i] + knuckle[i + 1]) / 2 + [0, 3, 0]
            b = np.array([[-9, 34, 0], [6, 30, 0], [20, 34, 0]][i], float)
            t = np.clip(((p[..., :2] - a[:2]) @ (b - a)[:2]) / ((b - a)[:2] @ (b - a)[:2]), -0.05, 1)
            c = a[:2] + t[..., None] * (b - a)[:2]
            line = np.hypot(*(p[..., :2] - c).transpose(2, 0, 1)) * np.sign((p[..., 0] - c[..., 0]) + 1e-9)
            height = height + 0.75 * np.exp(-(line / 0.95) ** 2) - 0.25 * np.exp(-((abs(line) - 2.0) / 0.6) ** 2)
            tone = mix(tone, WORN * 1.02, 0.45 * np.exp(-(line / 0.6) ** 2) * ease(-0.6, 0.6, small + mid))
            tone = tone * (1 - 0.35 * np.exp(-((abs(line) - 1.75) / 0.6) ** 2))[..., None]
            rows.append((line, t * np.linalg.norm((b - a)[:2]), 0.0))
    for at, long, off in rows:
        thread, high, dent, hole = stitch(at, long, off, *((2.7, 0.40) if off else (3.1, 0.34)))
        worn = ease(-1.6, -1.1, noise(p, 5, s + 9, 2))  # here and there a stitch is gone
        thread = thread * worn
        height = height * 1.0 - 0.16 * dent * (off > 0) + 0.30 * high * thread - 0.2 * hole
        tone = mix(tone, rgb(112, 96, 72) * (0.8 + 0.2 * np.clip(high, 0, 1)[..., None]), 0.88 * thread)
        tone = tone * (1 - 0.45 * hole * (1 - thread))[..., None]
    if tear:
        # The left glove was cut once and sewn up by hand.
        a, b = np.array([-15.0, 66]), np.array([4.0, 48])
        t = np.clip(((p[..., :2] - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        c = a + t[..., None] * (b - a)
        e = np.hypot(*(p[..., :2] - c).transpose(2, 0, 1)) + 0.25 * small
        cut = ease(0.9, 0.35, e)
        tone = mix(tone, rgb(24, 17, 14), 0.9 * cut)
        height = height - 0.7 * cut + 0.35 * np.exp(-((e - 1.4) / 0.6) ** 2)
        long = t * np.linalg.norm(b - a)
        lace = ease(0.52, 0.30, abs((long / 3.4 + 0.12 * np.sin(long * 3)) % 1 - 0.5) * 3.4) * ease(3.0, 2.6, e) * ((t > 0.02) & (t < 0.98))
        tone = mix(tone, rgb(150, 142, 122), 0.9 * lace)
        height = height + 0.42 * lace
    wet = ease(-0.1, 1.1, noise(p, 14, s + 10, 3))
    tone = tone * (1 - 0.22 * wet)[..., None]
    rough = 0.62 + 0.45 * gloss + 0.10 * rub - 0.13 * grease - 0.17 * wet + 0.05 * scratch
    rough = np.where(f.top, rough, 0.85)
    # The strip that shows the thickness of the hide is raw and pale at the edge, dark further in.
    raw_ = rgb(120, 94, 68) * (1 + 0.12 * small)[..., None]
    strip = mix(raw_, rgb(40, 30, 24), ease(1.0, 2.6, -d))
    tone = np.where(f.top[..., None], tone, strip)
    height = np.where(d < 0, 0.1 * small, height)
    return f, tone, rough, height, None


def wool(part):
    f = Field(part)
    u = (np.arange(f.w) + 0.5 - 3)[None] / (f.w - 6) * np.ones((f.h, 1))
    v = (np.arange(f.h)[:, None] * np.median(f.dv, 1)[:, None]) * np.ones(f.w)
    v = np.cumsum(np.median(f.dv, 1))[:, None] * np.ones(f.w)
    ribs = 44
    wave = noise(f.p, 7, 201, 2)
    a = u * ribs + 0.05 * wave
    t = a % 1
    knit = np.sqrt(np.clip(1 - ((t - 0.40) / 0.40) ** 2, 0, 1))
    v2 = v / 1.75 + 0.22 * wave + 0.62 * abs((t - 0.40) / 0.40)
    loop = np.sqrt(np.clip(1 - ((v2 % 1 - 0.5) / 0.5) ** 2, 0, 1))
    split_ = 1 - 0.5 * np.exp(-((t - 0.40) / 0.05) ** 2)
    high = knit * (0.55 + 0.45 * loop) * split_
    hair = noise(f.p * [1.0, 1.0, 1.0], 0.5, 202, 2)
    tone = mix(np.broadcast_to(rgb(34, 35, 40), f.p.shape).copy(), rgb(86, 86, 90), np.clip(high * 0.85 + 0.12 * hair, 0, 1))
    tone = tone * (1 + 0.14 * noise(f.p, 11, 203, 3) + 0.10 * hair)[..., None]
    tone = mix(tone, rgb(70, 58, 46), 0.35 * ease(0.1, 1.4, noise(f.p, 9, 204, 3)))
    # Under the sleeve it is dark.
    tone = tone * (0.35 + 0.65 * ease(-68, -55, f.p[..., 1]))[..., None]
    return f, tone, 0.93 - 0.08 * ease(0, 1.2, noise(f.p, 12, 205, 2)), 0.95 * high + 0.05 * hair, None


def wrist(part):
    f = Field(part)
    palm = ease(0.2, -0.7, f.n[..., 2])
    spots = noise(f.p, 9, 21, 3)
    tone = mix(np.broadcast_to(COLD, f.p.shape).copy(), rgb(177, 128, 118), 0.25 + 0.2 * spots)
    y = f.p[..., 1] + 1.3 * noise(f.p, 14, 301, 2)
    line = sum(np.exp(-((y - at) / w) ** 2) * s for at, w, s in ((-14, 0.7, 1), (-19.5, 0.6, 0.7), (-24, 0.5, 0.35))) * palm
    cells = -abs(noise(f.p, 1.1, 302, 1)) * 0.6 - abs(noise(f.p, 0.6, 303, 1)) * 0.4
    veins = ease(0.35, 0.05, abs(noise(f.p * [1, 0.30, 1], 10, 304, 1))) * palm
    tone = mix(tone, rgb(138, 122, 134), 0.22 * veins)
    tone = tone * (1 + 0.10 * (cells + 0.5))[..., None]
    tone = mix(tone, rgb(120, 70, 60), 0.5 * line)
    tone = mix(tone, rgb(72, 50, 38), 0.30 * ease(0.2, 1.6, noise(f.p, 6, 305, 4) + 0.1))
    tone = mix(tone, rgb(72, 48, 34), 0.55 * ease(-20, -13.5, f.p[..., 1]))
    tone = tone * (1 - 0.55 * ease(-15.5, -11.5, f.p[..., 1]))[..., None] * (1 - 0.5 * ease(-34, -40, f.p[..., 1]))[..., None]
    film = ease(-0.2, 1.0, noise(f.p, 7, 306, 3))
    return f, tone, 0.60 - 0.15 * film, 0.10 * cells - 0.30 * line, None


def oilskin(part, true):
    """`true`: the folded cloth as the simulation left it, normals and cavities by (row, around)."""
    f = Field(part)
    u = (np.arange(f.w) + 0.5 - 3) / (f.w - 6)
    row = np.interp((np.arange(f.h) + 0.5 - 3) / (f.h - 6), part.more['down'], np.arange(len(part.more['down'])))
    row = np.interp(row, np.arange(len(part.more['row'])), part.more['row'])
    row = row * (true['n'].shape[0] - 1) / (true['rows'] - 1)
    q = [np.broadcast_to(row[:, None], (f.h, f.w)), np.broadcast_to(u * true['n'].shape[1], (f.h, f.w)) + 0.0]
    get = lambda a: map_coordinates(np.concatenate([a, a[:, :4]], 1), q, order=1, mode='nearest')
    n = unit(np.stack([get(true['n'][..., i]) for i in range(3)], -1))
    pit, crest = get(true['pit']), get(true['crest'])
    s, t = (unit(a - f.n * (a * f.n).sum(-1, keepdims=True)) for a in (f.along[..., 0, :], f.along[..., 1, :]))
    m = np.minimum(f.du, f.dv)
    z = np.maximum((n * f.n).sum(-1), 0.25)
    tilt = (n * s).sum(-1) / z * f.du / m, -(n * t).sum(-1) / z * f.dv / m
    inside = np.interp((np.arange(f.h) + 0.5 - 3) / (f.h - 6), part.more['down'], np.arange(len(part.more['down'])))
    show = ease(2.0, 3.0, inside)[:, None] * np.ones(f.w)  # 1 on the outside, 0 where the hem is turned in
    tilt = tuple(a * show for a in tilt)
    p = f.p
    big, mid, small = noise(p, 38, 401, 3), noise(p, 11, 402, 4), noise(p, 2.4, 403, 3)
    weave = np.sin(np.arange(f.w) * 2 * np.pi / 2.9)[None] * 0.5 + np.sin(np.arange(f.h) * 2 * np.pi / 2.9)[:, None] * 0.5
    from_hem = -58.0 - p[..., 1]
    tone = np.broadcast_to(rgb(108, 88, 56), p.shape).copy()
    tone = tone * (1 + 0.05 * big + 0.035 * mid + 0.03 * weave)[..., None]
    # The coating is rubbed off along the ridges and cracks in the folds.
    bare = ease(0.45, 1.3, crest + 0.25 * small)
    tone = mix(tone, rgb(142, 122, 86), 0.42 * bare)
    tone = mix(tone, rgb(50, 41, 28), 0.62 * ease(0.15, 1.1, pit))
    crack = ease(0.16, 0.03, abs(noise(p * [1, 0.8, 1], 5.5, 404, 3))) * ease(0.0, 1.0, noise(p, 20, 405, 2) + 0.2)
    tone = mix(tone, rgb(58, 47, 32), 0.30 * crack)
    # Fish oil and soot: a haze that grows towards the hand, not patches.
    grime = ease(-0.8, 2.0, 0.22 * noise(p, 60, 406, 3) + 0.45 * noise(p, 3.5, 409, 4) + 1.3 * ease(80, 0, from_hem) - 0.2)
    tone = mix(tone, rgb(58, 48, 34), 0.50 * grime)
    speck = ease(1.25, 1.7, noise(p, 2.0, 410, 2))
    tone = mix(tone, rgb(44, 36, 26), 0.35 * speck)
    blood = ease(0.95, 1.5, noise(p, 17, 407, 4)) * ease(170, 60, from_hem)
    tone = mix(tone, rgb(66, 26, 20), 0.55 * blood)
    height = 0.05 * weave * 0.4 + 0.05 * small - 0.10 * crack
    # A double seam at the hem and one along the underside.
    around = u[None] * np.ones((f.h, 1)) * np.median(f.du, 1)[:, None] * f.w
    for off in (11.0, 13.6):
        thread, high, dent, hole = stitch(from_hem, around, off, 3.4, 0.45)
        tone = mix(tone, rgb(140, 128, 100), 0.75 * thread * show)
        height = height + (0.30 * high * thread - 0.35 * dent) * show
    height = height + 0.5 * ease(16.5, 15.2, from_hem) * show
    tone = tone * (1 - 0.35 * np.exp(-((from_hem - 16.6) / 0.8) ** 2) * show)[..., None]
    side = (u[None] - 0.20) * np.median(f.du, 1)[:, None] * f.w
    for off in (-1.6, 1.6):
        thread, high, dent, hole = stitch(side, np.cumsum(np.median(f.dv, 1))[:, None] * np.ones(f.w), off, 3.4, 0.45)
        tone = mix(tone, rgb(136, 124, 96), 0.7 * thread * show)
        height = height + (0.3 * high * thread - 0.3 * dent) * show
    height = height + 0.55 * ease(3.4, 2.6, abs(side)) * show
    tone = tone * (0.40 + 0.60 * show)[..., None]
    wet = ease(0.2, 0.5, ease(150, 20, from_hem + 26 * noise(p * [1, 0.2, 1], 16, 408, 3)))  # the sea has run down it from the cuff
    tone = tone * (1 - 0.17 * wet)[..., None]
    rough = 0.58 - 0.17 * wet + 0.16 * bare + 0.08 * grime + 0.04 * small
    return f, tone, rough, height, tilt


def sheet(parts, raw, scans, true):
    """All rooms together: colour, normal and roughness, SIZE by SIZE."""
    colour, normal, rough = np.zeros((SIZE, SIZE, 3)), np.zeros((SIZE, SIZE, 3)) + [0.5, 0.5, 1.0], np.full((SIZE, SIZE), 0.7)
    hide = Hide(scans)

    def put(room, made):
        f, tone, dull, height, tilt = made
        x, y, w, h = ROOM[room]
        colour[y:y + h, x:x + w] = tone[f.near]
        normal[y:y + h, x:x + w] = f.normal(height, tilt)[f.near]
        rough[y:y + h, x:x + w] = dull[f.near]

    for p in parts:
        if 'finger' in p.more:
            put(p.name, skin(p, raw))
        elif p.name == 'back':
            put('back', leather(p, 'back', hide, 1))
            put('back_L', leather(p, 'back_L', hide, 2, True))
        elif p.name in ('palm', 'thumb'):
            put(p.name, leather(p, p.name, hide, 1))
        elif p.name == 'cuff':
            put('cuff', wool(p))
        elif p.name == 'wrist':
            put('wrist', wrist(p))
        elif p.name == 'sleeve':
            put('sleeve', oilskin(p, true))
        print('painted', p.name, flush=True)
    return np.clip(colour, 0, 1), normal, np.clip(rough, 0.05, 1)


def webp(a, quality, size=SIZE, **more):
    im = Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype('u1'))
    if size != SIZE:
        im = im.resize((size, size), Image.LANCZOS)
    out = io.BytesIO()
    im.save(out, 'WEBP', quality=quality, method=6, **more)
    return out.getvalue()
