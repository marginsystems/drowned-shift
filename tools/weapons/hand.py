"""A hand in a rubber work glove, as a function that says how far any point is from it, and the net that is laid over it. Needs nothing but numpy.

Rubber shows what is under it only where it is stretched: over knuckles that bend. Everywhere else it gathers, in the crook of a finger, between two
fingers and around the wrist. So each joint gets its crease or its knuckle by how far it is bent, and the pose of the hand alone makes the folds.
All lengths in metres, all points as the game has them.
"""
import math
import random

import numpy as np


def unit(a):
    n = np.linalg.norm(a)
    return a / n if n > 1e-9 else a


def square(a, d):
    """a without its share along d."""
    return unit(a - d * (a @ d))


def blend(a, b, k):
    """Both together, soft over the width k, which may differ from point to point."""
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def bell(x, wide):
    return np.exp(-(x / wide) ** 2)


def bone(p, a, b, ra, rb, up=None, flat=1.0, full=0.0):
    """A cone with round ends from a to b. `flat`: how high it is on the side of `up`, as a share. `full`: how much thicker in the middle."""
    ab = b - a
    t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
    q = p - a - t[:, None] * ab
    if up is not None and flat != 1:
        q = q + np.outer(np.maximum(q @ up, 0) * (1 / flat - 1), up)
    return np.sqrt((q * q).sum(1)) - (ra + (rb - ra) * t + full * 4 * t * (1 - t))


class Finger:
    """Three bones through four points. `back`: which way the back of the hand looks, for a finger that is straight."""

    def __init__(self, points, radii, back, rnd, flat=0.93):
        self.p, self.r, self.flat = [np.array(q, float) for q in points], radii, flat
        self.d = [unit(b - a) for a, b in zip(self.p, self.p[1:])]
        curl = sum((b - a for a, b in zip(self.d, self.d[1:])), np.zeros(3)) - back * 0.25
        self.up = [square(-curl, d) for d in self.d]
        # Folds where the rubber is not filled: at which bone, how far along, on which side, how deep, how wide, how slanted.
        self.folds = [(rnd.choice((0, 0, 1, 1, 2)), rnd.uniform(0.15, 0.85), rnd.uniform(0, math.tau), rnd.uniform(0.00018, 0.00042), rnd.uniform(0.0008, 0.0016), rnd.uniform(-0.5, 0.5)) for _ in range(9)]

    def __call__(self, p):
        (a, b, c, e), (ra, rb, rc, re) = self.p, self.r
        tip = c + (e - c) * 0.72 - self.up[2] * 0.0011
        d = bone(p, a, b, ra, rb * 0.985, self.up[0], self.flat, 0.0009)
        d = blend(d, bone(p, b, c, rb * 0.985, rc * 0.975, self.up[1], self.flat, 0.0010), 0.0035)
        d = blend(d, bone(p, c, e, rc * 0.975, re, self.up[2], 0.84), 0.0025)
        d = blend(d, bone(p, tip, c + (e - c) * 0.95 - self.up[2] * 0.0004, re * 1.05, re * 0.93, self.up[2], 0.84), 0.003)
        for i, (j, r) in enumerate(((b, rb), (c, rc))):
            before, after = self.d[i], self.d[i + 1]
            bent = min(1.0, math.acos(max(-1, min(1, float(before @ after)))) / math.radians(72))
            across, up, q = unit(before + after), unit(self.up[i] + self.up[i + 1]), p - j
            far = np.sqrt((q * q).sum(1)); s = q @ across; high = q @ up / r
            near = np.exp(-(far / (1.75 * r)) ** 4); inside, outside = np.clip(-high * 1.5 + 0.1, 0, 1) * near, np.clip(high * 1.5, 0, 1) * near
            # The crook: a deep line, and what it pushes out on both sides.
            d = d + (0.0005 + 0.0014 * bent) * bell(s, 0.0010) * inside - 0.0008 * bent * bell(np.abs(s) - 0.0042, 0.0026) * inside
            # The knuckle: smooth and round when it is bent, a few lines across when it is not.
            for line, deep in ((-0.0044, 0.00026), (-0.0013, 0.00038), (0.0021, 0.00034), (0.0052, 0.00020)):
                d = d + deep * (1 - bent) * bell(s - line, 0.0010) * outside
            d = d - 0.0007 * bent * np.exp(-((q - up * r * 0.7) ** 2).sum(1) / (0.85 * r) ** 2)
        for i, at, side, deep, wide, slant in self.folds:
            o, up = self.p[i], self.up[i]; out = np.cross(self.d[i], up); q = p - o; x, y = q @ out, q @ up
            turn = np.cos(np.arctan2(y, x) - side); along = q @ self.d[i] - at * np.linalg.norm(self.p[i + 1] - o) - slant * (x * math.cos(side + 1.57) + y * math.sin(side + 1.57))
            d = d + deep * bell(along, wide) * np.clip(turn * 1.4, 0, 1) * (np.abs(d) < 0.004)
        return d


class Glove:
    """fingers: index, middle, ring, little, each [knuckle, joint, joint, tip]. thumb: [base, joint, joint, tip]. way: where the forearm goes from the wrist."""

    RADII = ((0.0108, 0.0101, 0.0092, 0.0083), (0.0110, 0.0104, 0.0095, 0.0085), (0.0107, 0.0100, 0.0091, 0.0082), (0.0097, 0.0089, 0.0081, 0.0074))

    def __init__(self, wrist, fingers, thumb, way, cuff, seed):
        rnd = random.Random(seed)
        self.wrist, self.way, self.cuff = np.array(wrist, float), unit(np.array(way, float)), cuff
        self.roots = [np.array(f[0], float) for f in fingers]; mid = sum(self.roots) / 4
        self.y = unit(mid - self.wrist); self.x = square(self.roots[0] - self.roots[3], self.y); back = np.cross(self.x, self.y)
        if sum((np.array(f[3], float) - np.array(f[0], float)) @ back for f in fingers) > 0:
            back = -back
        self.z = back
        self.fingers = [Finger(f, r, back, rnd) for f, r in zip(fingers, self.RADII)]
        t = [np.array(q, float) for q in thumb]; self.base = t[0]
        # The nail of the thumb looks away from the fingers, a quarter turn from theirs.
        self.thumb = Finger(t, (0.0152, 0.0124, 0.0116, 0.0098), square(t[2] - mid, unit(t[3] - t[1])), rnd, 0.95)
        self.rings = [(at + rnd.uniform(-0.002, 0.002), rnd.uniform(0.0010, 0.0021), rnd.uniform(0.0012, 0.0021), rnd.uniform(0, math.tau), rnd.uniform(-0.30, 0.30)) for at in (-0.004, 0.0035, 0.0105, 0.018, 0.027)]
        self.waves = [(np.array([rnd.gauss(0, 1) for _ in range(3)]) * f, rnd.uniform(0, math.tau), a) for f, a in ((70, 0.00030), (95, 0.00025), (150, 0.00016), (210, 0.00012), (260, 0.00010))]

    def __call__(self, p):
        w, x, z, r = self.wrist, self.x, self.z, self.roots
        up = np.clip((p - w) @ self.y / np.linalg.norm(sum(r) / 4 - w), 0, 1)
        # The back of the hand: four bones that run apart from the wrist, one body there and four knuckles in front.
        palm = None
        for k in range(4):
            one = bone(p, w + x * (0.0105 - 0.0070 * k) + z * 0.001, r[k] - z * 0.0004, 0.0128, self.RADII[k][0] * 1.10, z, 0.92)
            palm = one if palm is None else blend(palm, one, 0.019 - 0.0075 * up)
        # Rubber lies over the hollows between them.
        for k in range(3):
            palm = blend(palm, bone(p, w + x * (0.0070 - 0.0070 * k), (r[k] + r[k + 1]) / 2 - self.y * 0.004 - z * 0.0012, 0.0124, 0.0098, z, 0.92), 0.010)
        for k in range(4):
            palm = blend(palm, bone(p, r[k] + z * 0.0016 - self.y * 0.002, r[k] + z * 0.0012 + self.fingers[k].d[0] * 0.002, self.RADII[k][0] * 1.05, self.RADII[k][0]), 0.009)
        # Below the little finger, and the ball of the thumb.
        palm = blend(palm, bone(p, w - x * 0.0085 - z * 0.005, w + (r[3] - w) * 0.60 - z * 0.0055, 0.0122, 0.0118), 0.010)
        ball = bone(p, w + x * 0.0075 - z * 0.004, self.base, 0.0138, 0.0152)
        palm = blend(palm, ball, 0.013)
        skin = r[0] + (w - r[0]) * 0.30
        palm = blend(palm, bone(p, self.base, skin, 0.0125, 0.0112), 0.013)
        palm = blend(palm, bone(p, self.base + (self.thumb.p[1] - self.base) * 0.45, r[0] + (w - r[0]) * 0.16 - z * 0.003, 0.0072, 0.0070), 0.015)
        # Between two fingers there is a web at the root, and only a line further out.
        four = None
        for k, f in enumerate(self.fingers):
            web = 0.0010 + 0.0060 * bell(np.maximum((p - r[k]) @ f.d[0], 0), 0.0070)
            four = f(p) if four is None else blend(four, f(p), web)
        d = blend(palm, four, 0.0075)
        out = np.maximum((p - self.base) @ self.thumb.d[0] - 0.006, 0)
        d = blend(d, self.thumb(p), 0.0010 + 0.0095 * bell(out, 0.011))
        # Over the wrist and into the wide cuff. The rubber folds where the hand bends against the arm.
        q = p - w; along = q @ self.way; a = square(z, self.way); b = np.cross(self.way, a); u, s = q @ a, q @ b
        bent = 0.6 + 0.8 * (1 - abs(float(self.way @ -self.y)))
        arm = bone(p, w - self.way * 0.002, w + self.way * 0.022, 0.0208, 0.0226, a, 0.88)
        arm = blend(arm, bone(p, w + self.way * 0.024, w + self.way * self.cuff, 0.0228, 0.0385), 0.010)
        d = blend(d, arm, 0.011)
        # Not on the back of a hand that is bent far over.
        round_, here = np.arctan2(u, s), np.clip(1.3 - (q @ self.y) / 0.022, 0, 1)
        for at, deep, wide, side, slant in self.rings:
            t = along - at - slant * (u * math.sin(side) + s * math.cos(side))
            # A sharp line, and the roll of rubber that it pushes up behind it.
            d = d + deep * bent * (bell(t, wide) - 0.7 * bell(t - 2.3 * wide, 1.5 * wide)) * (0.25 + 0.75 * np.clip(np.cos(round_ - side) * 1.3, 0, 1)) * here
        for k, phase, much in self.waves:
            d = d + much * np.sin(p @ k + phase)
        return d

    def normals(self, p, h=0.0005):
        n = np.stack([self(p + e) - self(p - e) for e in np.eye(3) * h], 1)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

    def curve(self, p, h=0.0016):
        """Over 0 where it bulges, about 0.5 along a finger and 1 over a knuckle. Under 0 in a crease."""
        return np.clip((sum(self(p + e) + self(p - e) for e in np.eye(3) * h) - 6 * self(p)) / (h * h * 200), -1, 1.5)

    def work(self, p, n):
        """1 where a hand does its work: the ends of the fingers and the thumb, and most of what looks inwards. 0 on its back. n: the normals there."""
        near, much = np.full(len(p), 0.024), np.clip(0.75 * -(n @ self.z), 0, 1) * np.clip(1.4 - (p - self.wrist) @ self.way / 0.012, 0, 1)
        for f in [*self.fingers, self.thumb]:
            for i, (a, b) in enumerate(zip(f.p, f.p[1:])):
                t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
                far = np.linalg.norm(p - a - t[:, None] * (b - a), axis=1)
                one = np.clip(0.8 * -(n @ f.up[i]) + 0.1, 0, 1)
                if i == 2:
                    one = np.maximum(one, np.clip((t - 0.15) / 0.6, 0, 1) * np.clip(1.15 - 0.8 * (n @ f.up[i]), 0, 1))
                much = np.where(far < near, one, much)
                near = np.minimum(near, far)
        return much

    def net(self, step=0.0008):
        """Points and squares of a net over it: surface nets on a grid that is only looked at near the surface."""
        ends = np.array([self.wrist, self.wrist + self.way * self.cuff, *[q for f in self.fingers + [self.thumb] for q in f.p]])
        low = ends.min(0) - 0.046; block = 8
        size = np.ceil((ends.max(0) + 0.046 - low) / (step * block)).astype(int)
        at = np.stack(np.meshgrid(*[np.arange(n) for n in size], indexing='ij'), -1).reshape(-1, 3)
        mid = self(low + (at + 0.5) * step * block)
        close = np.abs(mid) < step * block * 1.25
        full = np.repeat(np.repeat(np.repeat(np.where(mid < 0, -1.0, 1.0).reshape(size).astype(np.float32), block, 0), block, 1), block, 2)
        inner = np.stack(np.meshgrid(*[np.arange(block)] * 3, indexing='ij'), -1).reshape(-1, 3)
        cells = at[close]
        for some in np.array_split(cells, max(1, len(cells) // 400)):
            i = (some[:, None] * block + inner[None]).reshape(-1, 3)
            full[i[:, 0], i[:, 1], i[:, 2]] = self(low + i * step)
        return nets(full, low, step)


def nets(f, low, step):
    inside = f < 0
    corner = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cut = [slice(None, -1), slice(1, None)]
    many = sum(inside[cut[i], cut[j], cut[k]].astype(np.int8) for i, j, k in corner)
    c = np.argwhere((many > 0) & (many < 8))
    number = np.full(many.shape, -1, np.int32); number[tuple(c.T)] = np.arange(len(c))
    value = {o: f[tuple((c + o).T)] for o in corner}
    total, n = np.zeros((len(c), 3)), np.zeros(len(c))
    for axis in range(3):
        for a in corner:
            if a[axis]:
                continue
            b = tuple(v + (i == axis) for i, v in enumerate(a)); va, vb = value[a], value[b]; hit = (va < 0) != (vb < 0)
            t = np.where(hit, va / np.where(hit, va - vb, 1), 0)
            for i in range(3):
                total[:, i] += hit * (a[i] + (t if i == axis else 0))
            n += hit
    points = low + (c + total / n[:, None]) * step
    squares = []
    for axis in range(3):
        u, w = [i for i in range(3) if i != axis]
        s0, s1 = [slice(1, -1)] * 3, [slice(1, -1)] * 3; s0[axis], s1[axis] = slice(0, -1), slice(1, None)
        A, B = inside[tuple(s0)], inside[tuple(s1)]
        for sign, hit in ((1, A & ~B), (-1, ~A & B)):
            e = np.argwhere(hit) + 1; e[:, axis] -= 1
            du, dw = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[w]
            ring = [number[tuple((e - o).T)] for o in (du + dw, dw, 0 * du, du)]
            if (sign > 0) == (axis == 1):
                ring = ring[::-1]
            squares.append(np.stack(ring, 1))
    squares = np.concatenate(squares)
    return points, squares[(squares >= 0).all(1)]
