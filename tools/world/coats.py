"""What the night shift took off: five things of oiled cloth on five hooks. cloth.py lets them fall, this says how each is cut, how it was hung up, and what years of work did to it.

piece(number) gives a Piece. Its `parts` are a list of (points, normals, colour, how far it swings, cells that are cut out, what it is) in metres round the hook, which is at the origin. Everything opens to -Z.
The normals look along (d/dj) x (d/di), and the other way for what is "inside"."""

import numpy as np

from cloth import Cloth, along, round_the_body, rows

GAP, COLUMNS, ARM = 0.04, 34, 11


def soft(v, a, b): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def cloud(p, size, seed):
    """Noise without a seam, in space: stains and dirt."""
    r = np.random.default_rng(seed); out = np.zeros(p.shape[:-1])
    for k in range(7): out += np.sin(p @ (r.normal(0, 1, 3) * 6.28 / size * (0.6 + 0.25 * k)) + r.uniform(0, 6.28)) / (1 + 0.35 * k)
    return np.clip(0.5 + out * 0.17, 0, 1)


def normals(p, closed):
    du = np.gradient(p, axis=0)
    dv = np.gradient(p, axis=1)
    if closed: dv[:, 0] = dv[:, -1] = (p[:, 1] - p[:, -2]) / 2; du[:, 0] = du[:, -1] = (du[:, 0] + du[:, -1]) / 2
    n = np.cross(dv, du)
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)


class Piece:
    def __init__(self, tint, worn, seed): self.parts, self.tint, self.worn, self.seed, self.floor = [], np.array(tint, float), worn, seed, 0

    def colour(self, p, n, dirt=1.0):
        """Dirt from the hem up, stains, and pale where the folds have rubbed the oil off."""
        d, w = -p[..., 1], self.worn; low = soft(d, self.floor - 0.55, self.floor)
        bend = np.linalg.norm(np.gradient(n, axis=1), axis=-1) if n.shape[1] > 2 else np.zeros(p.shape[:2])
        k = 1 - 0.55 * w * low * (0.5 + cloud(p, 0.16, self.seed)) - 0.35 * w * soft(cloud(p, 0.33, self.seed + 1), 0.52, 0.75) + 0.45 * w * soft(bend, 0.35, 1.0) * cloud(p, 0.1, self.seed + 2)
        earth = np.array((0.55, 0.5, 0.42)) * self.tint.mean() * 1.5; mud = (dirt * w * low * soft(cloud(p, 0.12, self.seed + 3), 0.35, 0.8) * 0.8)[..., None]
        return np.maximum(self.tint * k[..., None] * (1 - mud) + earth * mud, 0.004)

    def cloth(self, p, skip=None, closed=False, inside=True):
        """inside: the cells (or rows) that are seen from within as well."""
        n = normals(p, closed); c = self.colour(p, n); s = np.maximum(0, -p[..., 1] * 0.62)
        self.parts.append((p, n, c, s, skip, "cloth"))
        if inside is not None:  # what one can look into: a row of cells or all of them
            lost = np.zeros(p.shape[:2], bool) if skip is None else skip.copy(); lost[:-1, :-1] |= ~np.broadcast_to(inside, p.shape[:2])[:-1, :-1]
            self.parts.append((p - n * 0.004, -n, c * 0.22, s, lost, "inside"))
        return n

    def strip(self, p, n, i, j, wide, tone=0.8, lift=0.004, what="cloth"):
        """A band of cloth that is sewn on, along a line of the sheet p. i, j: where, in rows and columns."""
        i, j = np.broadcast_arrays(np.asarray(i, float), np.asarray(j, float)); i, j = np.clip(i, 0, p.shape[0] - 1.001), np.clip(j, 0, p.shape[1] - 1.001); a, b = i.astype(int), j.astype(int); u, v = (i - a)[:, None], (j - b)[:, None]
        read = lambda g: (g[a, b] * (1 - u) + g[a + 1, b] * u) * (1 - v) + (g[a, b + 1] * (1 - u) + g[a + 1, b + 1] * u) * v
        c, m = read(p), read(n); m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9); t = np.gradient(c, axis=0); s = np.cross(t, m); s /= np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-9)
        q = np.stack([c - s * wide / 2 - m * 0.002, c - s * wide / 2 + m * lift, c + s * wide / 2 + m * lift, c + s * wide / 2 - m * 0.002], 1); nn = np.stack([m - s, m - s * 0.2, m + s * 0.2, m + s], 1); nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-9)
        col = self.colour(q, nn) * tone if what == "cloth" else np.broadcast_to(np.array({"metal": (0.3, 0.25, 0.16), "leather": (0.16, 0.1, 0.06)}[what]), q.shape)
        self.parts.append((q, nn, col, np.maximum(0, -q[..., 1] * 0.62), None, what))
        return c, m, s

    def lump(self, at, out, side, size, what="metal", colour=(0.3, 0.25, 0.16)):
        """A clasp, a buckle, a knot: a small box on the cloth."""
        up = np.cross(side, out); a = np.linspace(0, 2 * np.pi, 7); w, h, d = size
        ring = lambda k, l: at + out * l + np.cos(a)[:, None] * side * w * k + np.sin(a)[:, None] * up * h * k
        p = np.stack([ring(1, 0), ring(1, d), ring(0.02, d * 1.25)]); n = np.gradient(p, axis=0); n = np.stack([np.cos(a)[:, None] * side + np.sin(a)[:, None] * up + out * k for k in (0, 0.6, 3)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        self.parts.append((p[:, ::-1], n[:, ::-1], np.broadcast_to(np.array(colour, float), p.shape), np.maximum(0, -p[..., 1] * 0.62), None, what))


HOOD = [(-0.345, 0.012, 0.012), (-0.335, 0.05, 0.055), (-0.29, 0.095, 0.11), (-0.2, 0.12, 0.135), (-0.1, 0.112, 0.125), (-0.02, 0.09, 0.095)]
COLLAR = [(-0.045, 0.092, 0.088), (-0.02, 0.085, 0.082)]


def trunk(long, flare): return [(0.02, 0.095, 0.09), (0.05, 0.145, 0.1), (0.09, 0.19, 0.11), (0.13, 0.21, 0.115), (0.25, 0.22, 0.13), (0.45, 0.225, 0.135), (0.65, 0.235, 0.14), (0.9, 0.235 + flare * 0.5, 0.14 + flare * 0.3), (long, 0.235 + flare, 0.14 + flare * 0.7)]


def coat(kind, seed, tint, worn, long, flare, hood, open_, arms=(0.78, 0.78), bend=0.07, torn=0.0):
    c, w = Cloth(seed), Piece(tint, worn, seed); shape = rows((HOOD if hood else COLLAR) + trunk(long, flare), GAP); p, side = round_the_body(shape, COLUMNS); down = shape[:, 0]
    col = np.abs((np.arange(COLUMNS + 1) + 0.5) / COLUMNS * 2 - 1); skip = np.zeros(p.shape[:2], bool)
    if hood: skip |= ((down[:, None] > -0.27) & (down[:, None] < -0.05) & (col[None] > 0.74))
    if torn: x = np.arange(COLUMNS + 1); skip |= (down[:, None] > long - torn * np.clip(1 - np.abs(x - COLUMNS * 0.68) / 2.4, 0, 1)[None])  # a tear up from the hem
    stiff = (0.3 if hood else 0.5) * np.clip(1 - np.abs(down - 0.12) / 0.2, 0, 1) + 0.02 * (down > 0.3)  # two layers on the shoulders
    body = c.sheet(p, side[None], closed=not open_, skip=skip, bend=bend, stiff=stiff)
    sleeves = []
    for s, l in zip((-1, 1), arms):
        q = along([(s * 0.13, -0.13, 0), (s * 0.19, -0.16, 0), (s * 0.255, -0.36, 0), (s * 0.29, -l, -0.02)], [0.07, 0.085, 0.076, 0.08], ARM, GAP); a = c.sheet(q, closed=True, bend=bend); c.pin(a[:2], body); c.sleeve(a, body[(down > 0.12) & (down < 0.95)]); sleeves.append(a)
    if kind == "hood": hooks = body[:3].ravel(); where = p[:3].reshape(-1, 3) * (0.35, 1, 0.35) - (0, 0.345, 0) + (0, 0, 0)
    elif kind == "loop": hooks = body[0, COLUMNS // 2 - 1 : COLUMNS // 2 + 2]; where = np.array([(-0.012, -0.03, 0), (0, -0.03, 0), (0.012, -0.03, 0)])
    else: r = np.argmin(np.abs(down - 0.08)); k = COLUMNS // 4; hooks = body[r - 1 : r + 2, k - 1 : k + 2].ravel(); g = p[r - 1 : r + 2, k - 1 : k + 2].reshape(-1, 3); where = (g - g.mean(0)) * 0.35 - (0, 0.03, 0)
    q = c.fall(hooks, where); w.floor = float(-q[body][..., 1].min())
    g = q[body]; n = w.cloth(g, skip, closed=not open_, inside=True if open_ else ((down > long - 0.2) | (down < 0.06))[:, None])
    m = len(down) - 1; first = int(np.argmin(np.abs(down - 0.03)))
    hem = np.arange(0, COLUMNS + 0.01, 1)
    if not torn: w.strip(g, n, m - 0.55, hem, 0.034, 0.72)
    # Down the front: the flap over the clasps, and the edge.
    if open_:
        for j, k in ((0.45, 1), (COLUMNS - 0.45, -1)): w.strip(g, n, np.arange(0, m + 0.01, 1), j, 0.036, 0.78)
    else: w.strip(g, n, np.arange(first, m + 0.01, 1), 0.75, 0.05, 0.82, 0.007)
    r = np.random.default_rng(seed + 9)
    for k, i in enumerate(np.linspace(first + 3, m * 0.8, 5)):
        if r.random() < 0.2: continue  # that one is gone
        i, j = float(i), 0.9 if not open_ else 0.6; a, b = int(i), int(j); at, out = g[a, b + 1], n[a, b + 1]; s = g[a, b + 2] - g[a, b]; s /= np.linalg.norm(s); w.lump(at + out * 0.006, out, s, (0.02, 0.009, 0.007))
    # A yoke across the back and the shoulders, side seams, and pockets with a flap.
    i = np.argmin(np.abs(down - 0.26)); w.strip(g, n, i + 0.3, np.arange(COLUMNS * 0.27, COLUMNS * 0.73, 1), 0.02, 0.7, 0.005)
    for j in (COLUMNS * 0.25, COLUMNS * 0.75): w.strip(g, n, np.arange(i, m, 1), j, 0.012, 0.6, 0.003)
    i = np.argmin(np.abs(down - 0.72))
    for j0, j1 in ((3.2, 7.2), (COLUMNS - 7.2, COLUMNS - 3.2)): w.strip(g, n, i, np.arange(j0, j1 + 0.1, 0.75), 0.07, 0.86, 0.009)
    for a, l in zip(sleeves, arms):
        t = q[a]; nn = w.cloth(t, closed=True, inside=(np.arange(len(t)) > len(t) - 6)[:, None]); w.strip(t, nn, t.shape[0] - 1.7, np.arange(0, ARM + 0.1, 1), 0.05, 0.75, 0.005); w.strip(t, nn, 2.4, np.arange(0, ARM + 0.1, 1), 0.014, 0.62, 0.004)
    return w


def trousers(seed, tint, worn):
    """Bib and braces. The legs stand a little open, as they do when a coat of oil has gone hard."""
    c, w = Cloth(seed), Piece(tint, worn, seed); n = 26
    shape = rows([(0.0, 0.2, 0.125), (0.12, 0.215, 0.14), (0.27, 0.225, 0.15)], GAP); p, side = round_the_body(shape, n); p[..., 1] -= 0.43; seat = c.sheet(p, side[None], closed=True, bend=0.08)
    x = np.linspace(-1, 1, 10); t = np.linspace(0, 1, 10)
    bib = np.stack([x[None] * (0.115 + 0.055 * t[:, None]), np.repeat(-0.2 - 0.24 * t[:, None], 10, 1), np.repeat(-0.1 - 0.02 * t[:, None], 10, 1)], -1); front = c.sheet(bib, -1, bend=0.08); c.pin(front[-1], seat[0])
    legs = []
    for s in (-1, 1):
        q = along([(s * 0.11, -0.66, 0), (s * 0.12, -0.76, 0), (s * 0.135, -1.1, 0), (s * 0.145, -1.36, 0)], [0.118, 0.115, 0.108, 0.122], 16, GAP); a = c.sheet(q, closed=True, bend=0.08); c.pin(a[:2], seat[-3:]); legs.append(a)
    # The braces: from the corners of the bib over the hook to the back.
    ends = [front[0, 0], front[0, -1], seat[0, n // 2 - 2], seat[0, n // 2 + 2]]; hook = c.sheet(np.array([[(0, 0, 0), (0.01, 0, 0)], [(0, -0.01, 0), (0.01, -0.01, 0)]]), 0)
    for e, l in zip(ends, (0.21, 0.23, 0.41, 0.41)): c.sew([e], [hook[0, 0]], l)
    q = c.fall(hook.ravel(), np.array([(0, -0.02, 0), (0.01, -0.02, 0), (0, -0.03, 0), (0.01, -0.03, 0)])); w.floor = float(-q[legs[0]][..., 1].min())
    g = q[seat]; k = w.cloth(g, closed=True, inside=(np.arange(len(g)) < 5)[:, None]); w.strip(g, k, 0.4, np.arange(0, n + 0.1, 1), 0.03, 0.75)
    f = q[front]; k = w.cloth(f[:, ::-1]); f = f[:, ::-1]; w.strip(f, k, 0.4, np.arange(0, 9.1, 1), 0.035, 0.75); w.strip(f, k, 4.2, np.arange(2.4, 6.7, 0.5), 0.1, 0.88, 0.007)
    for a in legs:
        t = q[a]; k = w.cloth(t, closed=True, inside=(np.arange(len(t)) > len(t) - 6)[:, None]); m = t.shape[0] - 1; w.strip(t, k, m - 0.6, np.arange(0, 16.1, 1), 0.035, 0.72); w.strip(t, k, np.arange(1, m, 1), 8 if t[0, 0, 0] < 0 else 0.01, 0.012, 0.6, 0.003)
    top = np.array((0, -0.012, 0.0))
    for e, bow in zip(ends, (-0.02, -0.02, 0.03, 0.03)):
        t = np.linspace(0, 1, 9)[:, None]; a = top + (q[e] - top) * t; a[:, 2] += np.sin(np.linspace(0, np.pi, 9)) * bow; d = np.gradient(a, axis=0); s = np.cross(d, (0, 0, 1.0)); s /= np.linalg.norm(s, axis=1, keepdims=True); m = np.cross(s, d); m /= np.linalg.norm(m, axis=1, keepdims=True); m *= np.sign(m[:, 2:3]) * np.sign(bow)
        for f in (1, -1): r = np.stack([a - s * 0.017 * f + m * 0.002 * f, a + s * 0.017 * f + m * 0.002 * f], 1); w.parts.append((r, np.repeat((m * f)[:, None], 2, 1), np.broadcast_to(np.array((0.17, 0.13, 0.09)), r.shape), np.maximum(0, -r[..., 1] * 0.62), None, "leather"))
    for e in ends[:2]: w.lump(q[e] + (0, 0, -0.006), np.array((0, 0, -1.0)), np.array((1.0, 0, 0)), (0.024, 0.02, 0.008))
    return w


def apron(seed, tint, worn):
    """Black rubber, by the loop that goes round the neck."""
    c, w = Cloth(seed), Piece(tint, worn, seed); m, n = 28, 20; t = np.linspace(0, 1, m); x = np.linspace(-1, 1, n); wide = np.interp(t, (0, 0.27, 0.36, 1), (0.13, 0.17, 0.4, 0.42))
    p = np.stack([x[None] * wide[:, None], np.repeat(-0.24 - 1.02 * t[:, None], n, 1), 0.02 * np.sin(x * 7)[None] + 0.0 * t[:, None]], -1); s = c.sheet(p, 0, bend=0.3, stiff=np.linspace(0.35, 0.06, m))
    hook = c.sheet(np.array([[(0, 0, 0), (0.01, 0, 0)], [(0, -0.01, 0), (0.01, -0.01, 0)]]), 0)
    for e, l in ((s[0, 0], 0.25), (s[0, -1], 0.27)): c.sew([e], [hook[0, 0]], l)
    q = c.fall(hook.ravel(), np.array([(0, -0.02, 0), (0.01, -0.02, 0), (0, -0.03, 0), (0.01, -0.03, 0)])); w.floor = float(-q[s][..., 1].min())
    g = q[s][:, ::-1]; k = w.cloth(g); w.strip(g, k, 0.35, np.arange(0, n - 0.9, 1), 0.025, 0.7); w.strip(g, k, m - 1.4, np.arange(0, n - 0.9, 1), 0.025, 0.7)
    for e in (g[0, 0], g[0, -1]):
        t = np.linspace(0, 1, 7)[:, None]; a = np.array((0, -0.012, 0)) + (e - (0, -0.012, 0)) * t; a = np.stack([a - (0.008, 0, 0), a + (0.008, 0, 0)], 1)
        for f in (1, -1): w.parts.append((a[:, ::f], np.broadcast_to(np.array((0, 0, -1.0 * f)), a.shape), np.broadcast_to(np.array((0.2, 0.17, 0.13)), a.shape), np.maximum(0, -a[..., 1] * 0.62), None, "leather"))
    return w


def piece(i):
    """In the order of the hooks, from the west. Those under the lamp are the dark ones."""
    if i == 0: return coat("hood", 41, (0.075, 0.082, 0.05), 0.9, 1.1, 0.06, True, False)
    if i == 1: return coat("loop", 52, (0.24, 0.07, 0.012), 1.0, 0.82, 0.02, False, True, (0.74, 0.7))
    if i == 2: return trousers(63, (0.032, 0.027, 0.017), 1.0)
    if i == 3: return apron(74, (0.014, 0.015, 0.017), 0.8)
    return coat("shoulder", 85, (0.05, 0.047, 0.038), 1.0, 1.05, 0.05, True, True, (0.78, 0.8), torn=0.3)
