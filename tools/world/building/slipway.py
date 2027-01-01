import numpy as np

from building.materials import CAST, CORK, ENAMEL, IRON, NET, PAINT, PI, ROPE, RUBBER, RUST, SKIN, STEEL, THING, WOOD
from building.things import barrels, cabinet, coil, pipe, prop, props_of, purlins, stack, truss
from mesh import Mat


def slipway(b, L):
    rng, S = b.rng, L["SLIP"]
    fall = lambda z: min(0.0, (z - S["top"]) * 3.2 / 19)
    with b.room("slipway"):
        for z in (-14.6, -6.6, 2.4): truss(b, "x", z, 2.4, 22.4, 6.85, 7.5)
        purlins(b, "z", np.arange(4.4, 22, 2.3), -17, 5, 7.5)
        for x in (8.7, 11.3): b.ibeam((x, 0.03, -4.6), (x, fall(-17.4) + 0.05, -17.4), 0.07, 0.1, RUST)
        for z in np.arange(-5.6, -17, -1.15): b.beam((8.2, fall(z) + 0.0, z), (11.8, fall(z) + 0.0, z), 0.16, 0.05, WOOD.but(tint=(0.5, 0.55, 0.45), wet=1.0), step=0.9)
        for x in (S["x0"], S["x1"]): b.box(x - 0.07, x + 0.07, -0.18, 0.025, -17, -5, RUST, step=0.8)
        b.box(S["x0"], S["x1"], -0.02, 0.02, -5.06, -4.94, RUST, faces="YzZ", step=0.7)
        winch(b, props_of(L, "winch")[0], fall)
        boat(b, props_of(L, "boat")[0])
        for q in props_of(L, "fish-crates"):
            if q["x1"] > 3: stack(b, q)
        for q in props_of(L, "barrels"):
            if q["x1"] > 3: barrels(b, q)
        nets(b, props_of(L, "nets")[0])
        z = S["boom"]
        for x in (S["x0"] - 0.12, S["x1"] + 0.12): b.tube([(x, -0.1, z), (x, 1.0, z)], 0.07, RUST, 12, caps=True)
        t = np.linspace(0, 1, 64)
        x = S["x0"] - 0.12 + t * (S["x1"] - S["x0"] + 0.24)
        y = 0.75 - 1.05 * (1 - (2 * t - 1) ** 2)
        for i in range(len(t) - 1):
            p, q = np.array([x[i], y[i], z]), np.array([x[i + 1], y[i + 1], z])
            f = (q - p) / np.linalg.norm(q - p)
            s = np.array([0, 0, 1.0]) if i % 2 else np.cross(f, (0, 0, 1.0))
            c, h = (p + q) / 2, np.linalg.norm(q - p) * 0.72
            a = np.linspace(0, 2 * PI, 9)
            b.tube([c + f * np.cos(v) * h + s * np.sin(v) * 0.042 for v in a], 0.013, RUST, 4, step=None)
        for k in (0.22, 0.5, 0.78):
            i = int(k * 63)
            b.lump((x[i], y[i] - 0.05, z), (0.34, 0.3, 0.3), Mat("rust", (2.0, 0.75, 0.4)), 12, 8, 0.02)
        b.ibeam((S["x0"] - 0.3, S["mouth"] + 0.14, -16.92), (S["x1"] + 0.3, S["mouth"] + 0.14, -16.92), 0.2, 0.3, RUST)
        for x in (S["x0"] - 0.1, S["x1"] + 0.1): b.ibeam((x, 0, -16.92), (x, S["mouth"], -16.92), 0.18, 0.2, RUST, up=(0, 0, 1))
        for x in np.arange(S["x0"] + 0.2, S["x1"], 0.27):
            l = rng.uniform(0.15, 1.0) ** 1.6
            y0 = S["mouth"] - 0.01
            b.tube([(x, y0, -17.2), (x + rng.uniform(-0.03, 0.03), y0 - l * 0.5, -17.2 + rng.uniform(-0.03, 0.03)), (x, y0 - l, -17.2)], [0.018, 0.013, 0.004], Mat("slime", (0.8, 0.9, 0.6), wet=1), 4, step=None, sway=None)
        haul(b, 10.4, 6.85, -14.6)
        for x, z in ((S["x0"] + 0.1, -7.5), (S["x0"] + 0.1, -13.5), (S["x1"] - 0.1, -7.5), (S["x1"] - 0.1, -13.5)): fender(b, x, -0.36, z)
        for z in (-15.9, -8.6):
            for x in (S["x0"] - 0.42, S["x1"] + 0.42): bollard(b, x, z)
        coil(b, 5.6, 0, -14.9, 0.3, 5); coil(b, 14.5, 0, -12.4, 0.28, 4)
        for i, z in enumerate((-12.1, -11.5, -10.95)):
            b.tube([(2.44, 2.55, z), (2.52, 2.5, z), (2.56, 2.2, z)], 0.008, ROPE, 4, step=None)
            b.lump((2.58, 2.03, z), (0.3, 0.38, 0.3), Mat("rust", [(2, 0.8, 0.4), (0.9, 1.5, 1.4), (2, 1.6, 0.6)][i]), 12, 8, 0.015)
        prop(b, "lifebuoy", 22.36, 1.75, -13.3, PI / 2); prop(b, "lifebuoy", 2.44, 1.75, 1.0, -PI / 2)
        cabinet(b, "x", 5, -1, 12.4, 1.1, 0.7, 1.0, 0.2); pipe(b, [(12.4, 2.1, 4.93), (12.4, 7.3, 4.93)], 0.025, STEEL, False)
        pipe(b, [(22.3, 3.2, -16.8), (22.3, 3.2, 4.8)], 0.05); pipe(b, [(2.5, 5.2, -16.8), (2.5, 5.2, 4.8)], 0.07)


def haul(b, x, y, z):
    r = np.random.default_rng(8); top, low = 4.5, 2.5
    wet = Mat("wood", (0.45, 0.6, 0.5), rough=0.6, scale=0.35, wet=1.0); cloth = Mat("concrete", (0.3, 0.33, 0.34), rough=0.6, scale=0.3, wet=1.0); skin = SKIN.but(tint=(0.75, 0.86, 0.84), wet=1.0)
    b.ibeam((x - 0.5, y + 0.02, z), (x + 0.5, y + 0.02, z), 0.1, 0.14, RUST)
    b.lump((x, y - 0.22, z), (0.2, 0.3, 0.16), IRON, 10, 7, 0.01)
    b.tube([(x, y - 0.3, z), (x, top + 0.22, z)], 0.013, STEEL, 5, step=0.8); b.tube([(x + 0.03, y - 0.3, z), (x + 0.03, top + 0.22, z)], 0.013, STEEL, 5, step=0.8)
    a = np.linspace(-0.6, 4.2, 9); b.tube([(x + 0.075 * np.cos(t), top + 0.13 + 0.09 * np.sin(t), z) for t in a], 0.018, IRON, 6, step=None)
    v = np.linspace(0, 1, 13); wide = 0.05 + 0.66 * np.sin(np.clip(v, 0, 1) ** 1.35 * PI * 0.93) ** 0.8; lie = top - v ** 0.9 * (top - low)
    for i in range(13):
        for way in (-1, 1):
            t = i / 13 * 2 * PI + way * v * 1.5; k = 1 + 0.06 * np.sin(t * 3 + v * 5)
            b.tube(np.stack([x + np.cos(t) * wide * k, lie, z + np.sin(t) * wide * k * 0.9], -1), 0.0085, wet, 3, step=None, sway=0.35)
    def soft(c, size, mat, **k): b.lump(c, size, mat, rough=0.03, **k); b.patches[-1].sway = np.full(b.patches[-1].p.shape[:2], 0.35)
    c = lambda *q: [(x + u, low + v, z + w) for u, v, w in q]
    b.tube(c((0.0, 0.16, 0), (0.17, 0.2, 0), (0.29, 0.42, 0), (0.27, 0.68, 0), (0.12, 0.88, 0), (-0.02, 0.93, 0), (-0.09, 0.93, 0)), [0.08, 0.155, 0.16, 0.175, 0.185, 0.12, 0.06], cloth, 14, step=0.1, sway=0.35)
    soft((x - 0.2, low + 0.87, z), (0.2, 0.25, 0.18), skin.but(tint=(0.34, 0.37, 0.36)), sides=12, rings=9)
    for side, knee in ((-0.11, 0.62), (0.12, 0.54)):
        b.tube(c((0.14, 0.2, side), (-0.02, 0.36, side * 1.2), (-0.19, knee, side * 1.3), (-0.16, knee - 0.1, side * 1.3), (-0.06, 0.2, side * 1.1), (-0.04, 0.12, side)), [0.1, 0.1, 0.075, 0.07, 0.055, 0.045], cloth, 9, step=0.1, sway=0.35)
        soft((x - 0.1, low + 0.08, z + side), (0.27, 0.11, 0.1), RUBBER, sides=10, rings=7)
    hand = np.array([x - 0.46, low - 0.42, z + 0.1])
    b.tube([(x + 0.06, low + 0.84, z + 0.17), (x - 0.2, low + 0.5, z + 0.27), (x - 0.42, low + 0.2, z + 0.14), hand + (0.02, 0.2, 0)], [0.08, 0.062, 0.055, 0.045], cloth, 9, step=0.1, sway=0.35); b.tube([hand + (0.02, 0.24, 0), hand + (0, 0.06, 0), hand + (0, 0, 0)], [0.032, 0.026, 0.036], skin, 8, step=0.06, sway=0.35)
    soft(hand + (0, -0.03, 0), (0.05, 0.1, 0.09), skin, sides=8, rings=6)
    for i in range(5):
        c = (i - 2) * 0.02; l = [0.055, 0.085, 0.095, 0.085, 0.065][i]
        b.tube([hand + (0, -0.06, c), hand + (0.012, -0.06 - l * 0.55, c * 1.5), hand + (0.035, -0.06 - l, c * 1.6)], [0.011, 0.0095, 0.006], skin, 5, step=None, sway=0.35)
    for i in range(9):
        t, l = r.uniform(0, 2 * PI), r.uniform(0.2, 0.75); q = np.array([x + np.cos(t) * 0.3, low + 0.12, z + np.sin(t) * 0.28]); b.tube([q, q - (0.02, l * 0.5, 0), q - (0.0, l, 0.02)], [0.014, 0.011, 0.003], Mat("slime", (0.7, 0.8, 0.5), wet=1), 4, step=None, sway=0.35)


def fender(b, x, y, z):
    a = np.linspace(0, 2 * PI, 17)
    b.tube([(x, y + np.cos(t) * 0.24, z + np.sin(t) * 0.24) for t in a], 0.085, RUBBER, 8, step=None)
    b.tube([(x, y + 0.24, z), (x, 0.0, z)], 0.012, ROPE, 5, step=None)


def bollard(b, x, z):
    with b.at(x, 0, z): b.turned([(0.19, 0), (0.19, 0.03), (0.1, 0.05), (0.085, 0.22), (0.15, 0.27), (0.15, 0.33), (0.02, 0.36)], RUST, 12)


def winch(b, q, fall):
    x0, x1, z0, z1 = q["x0"], q["x1"], q["z0"], q["z1"]
    zc, y = (z0 + z1) / 2, 0.62
    b.box(x0, x1, 0, 0.12, z0, z1, IRON, lit="map", density=THING)
    for x in (x0 + 0.12, x1 - 0.18):
        p = np.array([[(x, 0.12, z1 - 0.1), (x, 0.92, zc + 0.14)], [(x, 0.12, z0 + 0.1), (x, 0.92, zc - 0.14)]], float)
        b.grid(p[::-1], p[::-1][..., [2, 1]], PAINT, "map", THING, normal=np.broadcast_to((-1, 0, 0), (2, 2, 3)))
        p = p + (0.06, 0, 0)
        b.grid(p, p[..., [2, 1]], PAINT, "map", THING, normal=np.broadcast_to((1, 0, 0), (2, 2, 3)))
        for s in (0, 1): b.beam((x + 0.03, 0.12, (z1 - 0.1) if s else (z0 + 0.1)), (x + 0.03, 0.92, zc + (0.14 if s else -0.14)), 0.06, 0.02, PAINT, up=(1, 0, 0))
    with b.at(0, y, zc):
        b.turned([(0.1, x0 + 0.19), (0.36, x0 + 0.19), (0.36, x0 + 0.24), (0.2, x0 + 0.26), (0.2, x1 - 0.45), (0.36, x1 - 0.43), (0.36, x1 - 0.38), (0.1, x1 - 0.38)], IRON, 20, axis="x", smooth=False)
        n = 22
        for i in range(n):
            x = x0 + 0.3 + i * (x1 - x0 - 0.8) / n
            b.turned([(0.2, x), (0.232, x + 0.018), (0.2, x + 0.036)], STEEL.but(tint=(0.4, 0.4, 0.4)), 14, axis="x")
        with b.own(9, 314):
            l, r_ = x1 - 0.105, x1 - 0.035; m = (l + r_) / 2
            b.turned([(0.345, l), (0.415, l), (0.415, r_), (0.345, r_), (0.345, l)], CAST, 40, axis="x", smooth=False)
            for w, e in ((0.034, 0), (0.0, 0)): b.turned([(0.05, m - 0.055 - w), (0.095 - w * 0.6, m - 0.055 - w), (0.095 - w * 0.6, m + 0.05 + w), (0.05, m + 0.05 + w)], CAST, 20, axis="x", smooth=False)
            for i in range(6):
                t = i / 6 * 2 * PI + 0.2; d, k = np.array([0, np.cos(t), np.sin(t)]), np.array([0, -np.sin(t), np.cos(t)])
                b.beam((m, *(d * 0.085)[1:]), (m, *(d * 0.352)[1:]), 0.05, 0.022, CAST, up=(1, 0, 0), step=0.3); b.beam((m, *(d * 0.085)[1:]), (m, *(d * 0.352)[1:]), 0.016, 0.055, CAST, up=(1, 0, 0), step=0.3)
            for i in range(40):
                with b.at(0, 0, 0, 0, i / 40 * 2 * PI):
                    for f in (1, -1): b.rect((l, 0.413, f * 0.02) if f > 0 else (r_, 0.413, f * 0.02), ((r_ - l) * f, 0, 0), (0, 0.042, -f * 0.009), CAST, lit="vertex", step=1)
                    b.rect((l, 0.455, 0.011), (r_ - l, 0, 0), (0, 0, -0.022), CAST, lit="vertex", step=1)
                    for x_, f in ((l, -1), (r_, 1)): b.rect((x_, 0.413, f * 0.018), (0, 0, -f * 0.036), (0, 0.042, 0), CAST, lit="vertex", step=1)
        b.tube([(x0, 0, 0), (x1, 0, 0)], 0.045, STEEL, 10, caps=True)
    b.tube([(x0 + 0.03, 0.86, zc), (x0 - 0.02, 0.86, zc), (x0 - 0.02, 1.12, zc + 0.05), (x0 - 0.16, 1.12, zc + 0.05)], 0.018, STEEL, 8, step=None)
    pts = [(10.0, 0.42, zc - 0.2), (10.0, 0.06, -4.8)] + [(10.0, fall(z) + 0.05, z) for z in (-5.2, -9, -13, -17)]
    b.tube(pts, 0.013, STEEL.but(tint=(0.4, 0.4, 0.4)), 6, step=1.5)


def boat(b, q):
    x, z0, z1 = (q["x0"] + q["x1"]) / 2, q["z0"], q["z1"]
    l, half = z1 - z0, (q["x1"] - q["x0"]) / 2 - 0.05
    s = np.linspace(0, 1, 15)
    beam = half * np.clip(1.0 * np.sin(np.clip(s * 0.72 + 0.0, 0, 1) * PI) ** 0.62, 0.02, 1) * np.where(s > 0.7, 1 - (s - 0.7) * 0.5, 1)
    sheer = 1.42 + 0.46 * (1 - s) ** 2.2 + 0.1 * s**2
    keel = 0.42 + 0.55 * np.clip(0.16 - s, 0, 1) / 0.16 * 0.8
    v = np.linspace(0, 1, 8)
    def hull(k, inset=0.0, v=v):
        out = np.zeros((len(s), len(v), 3))
        for i in range(len(s)):
            for j, t in enumerate(v):
                r = np.sin(t * PI / 2) ** 0.75
                y = keel[i] + inset + (sheer[i] - keel[i] - inset) * t**1.5
                out[i, j] = (x + k * max(0.0, (beam[i] - inset * 0.8)) * r, y, z0 + l * s[i] + (0.25 * (1 - s[i]) ** 3) * (1 - t))
        return out
    uv = np.stack(np.broadcast_arrays(s[:, None] * l, v[None, :] * 1.6), -1)
    paint, inside = ENAMEL.but(tint=(0.045, 0.105, 0.085)), WOOD.but(tint=(1.2, 1.1, 1.0))
    for k in (1, -1):
        with b.own(12):
            edge = np.linspace(0, 1, 9) ** 0.92
            for j in range(8):
                rows = []
                for t, out in ((edge[j], 0.004), (edge[j], 0.024), ((edge[j] + edge[j + 1]) / 2, 0.014), (edge[j + 1], 0.004)):
                    g = hull(k, 0.0, [t])[:, 0]; rows.append(g + np.stack([np.full(len(s), k * out * np.sin(max(t, 0.2) * PI / 2)), np.full(len(s), -out * np.cos(t * PI / 2) * 0.8), 0 * s], -1))
                q_ = np.stack(rows, 1); girth = 1.6 * np.array([edge[j], edge[j] + 0.012, (edge[j] + edge[j + 1]) / 2, edge[j + 1]])
                for a_, e_, lit in ((0, 2, "vertex"), (1, 4, "map")):
                    p, w = q_[:, a_:e_], np.stack(np.broadcast_arrays(s[:, None] * l, girth[None, a_:e_] + j * 0.37), -1)
                    d = np.cross(p[7, 0] - p[6, 0], p[6, 1] - p[6, 0])
                    if (d[0] * k if lit == "map" else -d[1]) < 0: p, w = p[::-1], w[::-1]
                    b.grid(p, w, paint, lit, THING)
                if j:
                    for v in np.arange(0.6, l - 0.2, 0.21):
                        c = np.array([np.interp(v, s * l, q_[:, 1, i] * 0.8 + q_[:, 2, i] * 0.2) for i in range(3)]); b.stud(c, (k, -0.3, 0), 0.009, RUST, 0.5, 5)
        for off, mat, flip in ((0.035, inside, k < 0),):
            p, w = hull(k, off), uv
            d = np.cross(p[7, 3] - p[6, 3], p[6, 4] - p[6, 3])[0] * k
            out = d > 0
            if out: p, w = p[::-1], w[::-1]
            b.grid(p, w, mat, "map", THING)
        top = hull(k)[:, -1]
        b.tube([(a[0], a[1] + 0.01, a[2]) for a in top], 0.032, WOOD, 6, step=None)
        b.rng.bit_generator.advance(4)
    e = [hull(-1)[-1], hull(1)[-1]]
    for flip in (False, True):
        p = np.stack(e if not flip else e[::-1], 0) + (0, 0, 0.0 if not flip else -0.03)
        b.grid(p, p[..., :2], paint if not flip else inside, "map", THING, normal=np.broadcast_to((0, 0, 1 if not flip else -1), p.shape))
    for t in (0.3, 0.52, 0.76):
        i = int(t * 14)
        b.box(x - beam[i] * 0.9, x + beam[i] * 0.9, 1.12, 1.16, z0 + l * t - 0.13, z0 + l * t + 0.13, WOOD, lit="map", density=THING)
    b.beam((x, 0.38, z0 + 0.5), (x, 0.38, z1), 0.09, 0.16, WOOD, step=0.9)
    for t in (0.28, 0.72):
        z = z0 + l * t
        b.beam((x - 1.15, 0.12, z), (x + 1.15, 0.12, z), 0.18, 0.24, WOOD, ends=True)
        for k in (-1, 1): b.beam((x + k * 1.0, 0.2, z), (x + k * 0.72, 1.0, z), 0.12, 0.12, WOOD, up=(0, 0, 1), step=0.4)
    for k in (-0.9, 0.9): b.beam((x + k, 0.06, z0 + 0.7), (x + k, 0.06, z1 - 0.3), 0.12, 0.12, IRON)


def nets(b, q):
    x0, x1, z0, z1, h = q["x0"], q["x1"], q["z0"], q["z1"], q["y1"]
    with b.own(44, 1295):
        r = b.rng; f = [(r.uniform(0, 6), k, a) for k, a in ((3, 0.09), (5, 0.08), (8, 0.055), (13, 0.035), (21, 0.018))]
        cx, cz, rx, rz = x0 + 0.42, (z0 + z1) / 2, x1 - x0 - 0.42, (z1 - z0) / 2
        def at(u, t):
            u, t = np.broadcast_arrays(np.asarray(u, float), np.asarray(t, float)); a = (t - 0.5) * PI * 1.16; k = sum(m * np.sin(a * n + p + u * 1.6) for p, n, m in f)
            reach = u * (1 + 0.55 * k * u ** 0.7); y = h * 0.93 * np.clip(1 - u ** 1.9, 0, 1) ** 0.72 * (1 + 0.8 * k * np.sin(np.clip(u, 0, 1) * PI)) + 0.05 * np.sin(u * 9 + a * 2) * np.sin(u * PI)
            return np.stack([np.maximum(cx + np.cos(a) * reach * rx, x0 + 0.01), np.maximum(y, 0.004), cz + np.sin(a) * reach * rz], -1)
        U, T = np.meshgrid(np.linspace(0, 1, 20) ** 0.85, np.linspace(0, 1, 74), indexing="ij"); p = at(U, T)
        n = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)); up = np.sign(n[8, 37, 1]) or 1; n = n * up / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9); n[0] = (0, 1, 0)
        uv = np.stack([U * 1.3, T * 3.6], -1); fold = np.gradient(np.gradient(p[..., 1], axis=1), axis=1); dark = np.asarray(NET.tint) * (np.clip(0.8 - fold * 22, 0.25, 1.15) * np.interp(U, (0, 0.8, 1), (1, 0.9, 0.55)))[..., None]
        flip = (lambda v: v) if up > 0 else (lambda v: v[:, ::-1])
        b.grid(flip(p), flip(uv), NET, normal=flip(n), tint=flip(dark))
        twine = NET.but(tint=(0.42, 0.62, 0.55))
        for i in range(17):
            for way in (-1, 1):
                t = np.linspace(0.06, 0.97, 15); w = (0.16 + i * 0.042) + way * (t - 0.5) * 0.3
                b.tube(at(t, np.clip(w, 0, 1)) + (0.004, 0.012, 0), 0.0045, twine, 3, step=None)
        for t, c in ((np.linspace(0.05, 0.62, 30), 0.42), (np.linspace(0.35, 0.98, 34), 0.78)):
            line = at(c + 0.1 * np.sin(t * 17), t) + (0, 0.03, 0); b.tube(line, 0.013, ROPE, 6, step=None)
            for c_ in line[2::4]:
                with b.at(*(c_ + (0, 0.03, 0)), r.uniform(0, 3), r.uniform(-0.4, 0.4)): b.turned([(0.012, -0.052), (0.042, -0.046), (0.058, -0.02), (0.058, 0.02), (0.042, 0.046), (0.012, 0.052)], CORK.but(tint=CORK.tint * r.uniform(0.5, 0.95)), 11, axis="z")
