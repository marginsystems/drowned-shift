import numpy as np

from building.materials import DARK, STAINED, THING
from building.walls import across, reveal, wall_rect
from mesh import Mat

CLEAR = (0.0, 0.0, 0.0)


def splinter(g, l, r, tip):
    def broken(a, c, bend):
        a, c = np.array(a, float), np.array(c, float); d = c - a
        return a + d * g.uniform(0.3, 0.7) + np.array([-d[1], d[0]]) * bend
    low, high, top = (-r, 0.0), (r, 0.0), (tip, l)
    line = [low, broken(low, top, g.uniform(-0.07, 0.16)), top, broken(top, high, g.uniform(-0.07, 0.16)), high]
    if g.random() < 0.4: del line[1 if g.random() < 0.5 else 3]
    return np.array(line, float)


def meet(p, q):
    turn = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    sides = lambda k: list(zip(k, np.roll(k, -1, axis=0)))
    if any(turn(a, b, c) * turn(a, b, d) < 0 and turn(c, d, a) * turn(c, d, b) < 0 for a, b in sides(p) for c, d in sides(q)): return True
    inside = lambda v, k: sum((a[1] > v[1]) != (b[1] > v[1]) and v[0] < (b[0] - a[0]) * (v[1] - a[1]) / (b[1] - a[1]) + a[0] for a, b in sides(k)) % 2 == 1
    return any(inside(v, q) for v in p[1:-1]) or any(inside(v, p) for v in q[1:-1])


def shard(b, g, where, line, l):
    k = len(line); mid = line[[0, len(line) // 2, -1]].mean(0) * 0.5 + line.mean(0) * 0.5
    inner = []
    for i, v in enumerate(line):
        d = np.array([1, 0]) if i == 0 else np.array([-1, 0]) if i == k - 1 else (mid - v) / np.linalg.norm(mid - v)
        inner.append(v + d * g.uniform(0.004, 0.008))
    inner = np.array(inner)
    p, tint, tris = [], [], []
    for i in range(k - 1):
        o, bright = len(p), g.uniform(0.35, 1) if g.random() < 0.7 else g.uniform(0.1, 0.3)
        p += [line[i], line[i + 1], inner[i + 1], inner[i]]; ends = [0.1 if j in (0, k - 1) else 1 for j in (i, i + 1)]; tint += [(2 * bright * e * q, 0, 0) for e, q in zip(ends + ends[::-1], (1, 1, 0.25, 0.25))]; tris += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    o = len(p); face = [*inner, mid]; p += face; tint += [(0, 2 * (1 - 0.75 * min(1, max(0, v[1]) / l)), 0) for v in face]; tris += [(o + k, o + i, o + (i + 1) % k) for i in range(k)]
    p = np.array([where(*v) for v in p], float)[:, None]; tint = np.array(tint, float)[:, None]
    t = np.array(tris); m = np.cross(p[t[0, 1], 0] - p[t[0, 0], 0], p[t[0, 2], 0] - p[t[0, 0], 0]); m /= np.linalg.norm(m)
    with b.room("glass"):
        for turned, normal in ((t, m), (t[:, ::-1], -m)):
            b.grid(p, np.zeros((len(p), 1, 2)), Mat("stained"), normal=np.broadcast_to(normal, p.shape), tint=tint, tris=turned)


def window(b, L, axis, mid, inner, hole):
    a0, a1, y0, y1 = hole[:4]
    reveal(b, axis, hole, mid - 0.2, mid + 0.2, STAINED, 20)
    n = mid - inner * 0.1
    bar = lambda p, q, w=0.045, h=0.05: b.beam(across(axis, p[0], p[1], n), across(axis, q[0], q[1], n), w, h, DARK, step=0.5)
    bar((a0, y0 + 0.03), (a1, y0 + 0.03)); bar((a0, y1 - 0.03), (a1, y1 - 0.03))
    bar((a0 + 0.03, y0), (a0 + 0.03, y1)); bar((a1 - 0.03, y0), (a1 - 0.03, y1))
    rng, w, h = b.rng, a1 - a0, y1 - y0
    for k in (1, 2, 3):
        a = a0 + w * k / 4
        l = rng.uniform(0.12, 0.3)
        b.tube([across(axis, a, y1 - 0.05, n), across(axis, a, y1 - l, n), across(axis, a + rng.uniform(-0.09, 0.09), y1 - l - 0.14, n + inner * rng.uniform(-0.02, 0.14))], 0.011, DARK, 5, step=None)
        l = rng.uniform(0.03, 0.14)
        b.tube([across(axis, a, y0 + 0.05, n), across(axis, a, y0 + l + 0.03, n), across(axis, a + rng.uniform(-0.05, 0.05), y0 + l + 0.09, n + inner * rng.uniform(0, 0.1))], 0.011, DARK, 5, step=None)
    taken = []
    for turn in range(9):
        side = rng.integers(0, 3)
        l, r = rng.uniform(0.06, 0.17), rng.uniform(0.03, 0.09)
        if side == 2:
            a = rng.uniform(a0 + 0.1, a1 - 0.1); at, along, out, tip = (a, y1 - 0.05), (1, 0), (0, -1), rng.uniform(-r, r)
        else:
            a, d = (a0 + 0.05, 1) if side else (a1 - 0.05, -1)
            y = rng.uniform(y0 + 0.1, y1 - 0.1); at, along, out, tip = (a, y), (0, 1), (d, 0), rng.uniform(-r, r)
        place = lambda v: (at[0] + along[0] * v[0] + out[0] * v[1], at[1] + along[1] * v[0] + out[1] * v[1])
        for size in (1, 0.8, 0.6, 0.45):
            g = np.random.default_rng([int(abs(v) * 1e4) for v in (*across(axis, a, y0, n), turn)])
            line = splinter(g, l * size, r * size, tip * size); here = np.array([place(v) for v in line])
            if any(meet(here, o) for o in taken): continue
            taken.append(here); shard(b, g, lambda u, v: across(axis, *place((u, v)), n), line, l * size); break
    e = mid + inner * 0.2
    lo, hi = sorted((e - inner * 0.02, e + inner * 0.07))
    if axis == "x":
        b.box(a0 - 0.08, a1 + 0.08, y0 - 0.07, y0 + 0.004, lo, hi, STAINED, lit="map", density=THING)
    else:
        b.box(lo, hi, y0 - 0.07, y0 + 0.004, a0 - 0.08, a1 + 0.08, STAINED, lit="map", density=THING)


def high_window(b, L, axis, mid, inner, hole):
    a0, a1, y0, y1 = hole[:4]
    reveal(b, axis, hole, mid - 0.2, mid + 0.2, STAINED, 10)
    n, w, h = mid, a1 - a0, y1 - y0
    cols, rows = max(2, round(w / 0.55)), max(2, round(h / 0.6))
    for i in range(cols + 1):
        t = 0.06 if i in (0, cols) else 0.03
        b.beam(across(axis, a0 + w * i / cols, y0, n), across(axis, a0 + w * i / cols, y1, n), t, 0.05, DARK, step=0.6)
    for i in range(rows + 1):
        t = 0.06 if i in (0, rows) else 0.03
        b.beam(across(axis, a0, y0 + h * i / rows, n), across(axis, a1, y0 + h * i / rows, n), 0.05, t, DARK, step=0.6)
    with b.room("glass"):
        for i in range(cols):
            for j in range(rows):
                if b.rng.random() < 0.2:
                    continue
                p, q = a0 + w * i / cols, a0 + w * (i + 1) / cols
                b.rng.random()
                wall_rect(b, axis, n + inner * 0.01, inner, p, q, y0 + h * j / rows, y0 + h * (j + 1) / rows, Mat("stained", CLEAR), lit="vertex")
