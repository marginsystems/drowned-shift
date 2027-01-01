import numpy as np

from building.ground import ground
from building.materials import DARK, FAR, NIGHT, PAINT, PLANKS, ROOF, ROPE, RUST, SLIME, WOOD, YARD
from building.walls import face, wall_rect
from mesh import Mat


def outside(b, L):
    B, S = L["BUILDING"], L["SLIP"]
    with b.room("outside"):
        for axis, at, mid, side, a0, a1, top in (("x", B["z0"], -17.2, -1, B["x0"], 2, 5.8), ("x", B["z0"], -17.2, -1, 2, B["x1"], 7.7), ("z", B["x0"], -22.2, -1, B["z0"], B["z1"], 5.8), ("x", B["z1"], 17.6, 1, B["x0"], -4, 5.8), ("x", B["z1"], 17.6, 1, -4, B["x1"], 7.7), ("z", B["x1"], 22.6, 1, B["z0"], B["z1"], 7.7)):
            face(b, L, axis, at, mid, side, a0, a1, [(-1.2, top, NIGHT)], FAR)
        k = 3.2 / 19
        b.rect((S["x0"], -12 * k, -17), (7, 0, 0), (0, -7 * k, -7), SLIME, density=10)
        for x0, x1 in ((5.9, 6.5), (13.5, 14.1)): b.box(x0, x1, -3.3, 0.1, -25, -17.4, Mat("stained", (0.5, 0.55, 0.55), wet=1), faces="xXzY", lit="map", density=9)
        ground(b, L)
        for x, z, h in ((-17, -27, 0.9), (-14.6, -28, 1.5), (-12.2, -28.6, 0.3), (-6.4, -29, 1.2), (-3.9, -29.4, 0.5), (18.4, -27, 1.4), (20.6, -28.4, 0.8), (26, -29, 1.2), (31, -6, 1.1), (31.5, -2.6, 0.4)):
            b.tube([(x, -3.4, z), (x + b.rng.uniform(-0.2, 0.2), h, z + b.rng.uniform(-0.2, 0.2))], 0.17, WOOD.but(tint=(0.6, 0.6, 0.5), wet=1), 9, step=1.2, caps=True)
        wreck(b, -3.6, 33.5)


def above(b, L):
    B = L["BUILDING"]
    x0, x1, z0, z1 = B["x0"], B["x1"], B["z0"], B["z1"]
    low, high, mid, west, cross = 5.8, 7.7, 1.2, 2.0, -4.0
    top, ridge = 11.4, (west + x1) / 2
    tin = ROOF.but(tint=(0.36, 0.38, 0.42), wet=0.9)

    def slab(o, u, v, mat=tin, step=1.5): b.rect(o, u, v, mat, lit="vertex", step=step)

    def gable(xs, ys, z, side, base):
        n = max(2, round(abs(xs[-1] - xs[0]) / 0.8)); x = np.linspace(xs[0], xs[-1], n + 1); y = np.interp(x, xs, ys)
        if side < 0: x, y = x[::-1], y[::-1]
        p = np.stack([np.stack([x, np.full(n + 1, base), np.full(n + 1, z)], -1), np.stack([x, y, np.full(n + 1, z)], -1)], 1)
        b.grid(p, p[..., :2], NIGHT, normal=np.broadcast_to([0, 0, side], p.shape))

    with b.room("above"):
        wide, up = (west - x0) / 4, 1.95
        for i in range(4):
            a, c, end = x0 + i * wide, x0 + (i + 1) * wide, z1 if i < 3 else mid
            slab((a, low, end), (wide, up, 0), (0, 0, z0 - end))
            slab((c, low, end), (0, 0, z0 - end), (0, up, 0), Mat("stained", (0.2, 0.23, 0.27), rough=0.4, wet=1))
            for z in np.arange(z0 + 0.1, end, 1.6): b.beam((c + 0.03, low, z), (c + 0.03, low + up, z), 0.07, 0.07, DARK, step=2)
            b.beam((c + 0.05, low + up, z0 - 0.1), (c + 0.05, low + up, end + 0.1), 0.16, 0.1, DARK, step=3)
            gable([a, c], [low, low + up], z0, -1, low - 0.01); gable([a, c], [low, low + up], end, 1, low - 0.01)
        wall_rect(b, "z", west, -1, z0, mid, low - 0.02, high, NIGHT, lit="vertex"); wall_rect(b, "z", cross, -1, mid, z1, low - 0.02, high, NIGHT, lit="vertex"); wall_rect(b, "x", mid, -1, cross, west, low - 0.02, high, NIGHT, lit="vertex")
        over = 0.22; fall = (top - high) / (ridge - west); drop = over * fall
        long = z1 - z0 + 2 * over
        slab((west - over, high - drop, z1 + over), (ridge - west + over, top - high + drop, 0), (0, 0, -long)); slab((ridge, top, z1 + over), (x1 - ridge + over, high - top - drop, 0), (0, 0, -long))
        gable([west, ridge, x1], [high, top, high], z0, -1, high - 0.01); gable([west, ridge, x1], [high, top, high], z1, 1, high - 0.01)
        slab((cross, high, z1), (west - cross + 0.2, 0, 0), (0, 0, mid - z1), YARD)
        b.beam((ridge, top + 0.03, z0 - over), (ridge, top + 0.03, z1 + over), 0.3, 0.09, DARK, step=3)
        for z, s in ((z0 - over, -1), (z1 + over, 1)):
            for a, c in ((west - over, ridge), (x1 + over, ridge)): b.beam((a, high - drop - 0.08, z), (c, top - 0.08, z), 0.05, 0.24, WOOD.but(tint=(0.5, 0.5, 0.46), wet=1), step=2)
        for x in (cross, x1 + over): b.tube([(x, high - drop - 0.05, z0 if x > 0 else mid), (x, high - drop - 0.05, z1)], 0.09, DARK, 6, step=4)
        roof = lambda x: top - abs(x - ridge) * fall
        for x, tall, lean in ((7.9, 19.2, 0.12), (13.4, 17.6, -0.2)):
            z, y = 12.35, roof(x) - 0.3
            b.tube([(x, y, z), (x + lean * 0.5, (y + tall) / 2, z), (x + lean, tall, z)], [0.46, 0.43, 0.4], RUST.but(tint=(0.42, 0.38, 0.38), wet=0.6), 14, step=1.2)
            for k in (0.03, 0.34, 0.66, 0.985):
                at = y + (tall - y) * k
                with b.at(x + lean * k, 0, z): b.turned([(0.44, at), (0.53, at), (0.53, at + 0.12), (0.44, at + 0.12)], DARK, 14, smooth=False)
            with b.at(x, 0, z): b.turned([(0.85, y + 0.12), (0.62, y + 0.5), (0.46, y + 0.75)], DARK, 14)
            for a in (0.6, 2.7, 4.75):
                q = np.array([x + 5.2 * np.cos(a), 0, z + 4.6 * np.sin(a)]); q[1] = roof(min(q[0], x1)) if q[0] > west else high
                b.tube([(x + lean * 0.8, y + (tall - y) * 0.8, z), tuple(q)], 0.014, DARK, 3, step=4)
        for z in (-12.5, -4.5):
            with b.at(ridge, 0, z): b.turned([(0.5, top - 0.2), (0.42, top + 0.5), (0.34, top + 0.55), (0.62, top + 0.75), (0.66, top + 1.05), (0.2, top + 1.35), (0.02, top + 1.4)], DARK, 12)
        tx, tz = -1.2, 6.4
        for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)): b.beam((tx + i * 1.25, high, tz + j * 1.25), (tx + i * 1.0, high + 2.7, tz + j * 1.0), 0.14, 0.14, DARK, step=1.4)
        for i, j, k, l in ((-1, -1, 1, -1), (1, -1, 1, 1), (1, 1, -1, 1), (-1, 1, -1, -1)):
            b.beam((tx + i * 1.22, high + 0.3, tz + j * 1.22), (tx + k * 1.02, high + 2.4, tz + l * 1.02), 0.05, 0.05, DARK, step=1.5)
        with b.at(tx, 0, tz):
            b.turned([(0.02, high + 2.7), (1.6, high + 2.7), (1.64, high + 5.1), (1.8, high + 5.1), (0.9, high + 5.75), (0.02, high + 6.0)], PLANKS.but(tint=(0.42, 0.4, 0.38), wet=1), 18, smooth=False)
            for y in (3.0, 3.8, 4.7): b.turned([(1.63, high + y), (1.69, high + y), (1.69, high + y + 0.07), (1.63, high + y + 0.07)], RUST, 18, smooth=False)
        for x, h, z, s in ((-22.1, low, z0, -1), (-14.7, low, z0, -1), (2.4, high, z0, -1), (22.4, high, z0, -1), (-22.1, low, z1, 1), (-3.7, high, z1, 1), (22.4, high, z1, 1), (5.2, high, z1, 1)):
            b.tube([(x, h - 0.1, z + s * 0.12), (x, 0.3, z + s * 0.12), (x, 0.12, z + s * 0.3)], 0.06, DARK, 6, step=1.6)


def wreck(b, x, z):
    wood = PLANKS.but(tint=(0.34, 0.33, 0.33), wet=1)
    with b.at(x, -2.0, z, 0.5, 0.12, 0.42):
        n, m, long = 13, 9, 11.5
        s, a = np.meshgrid(np.linspace(0, 1, n), np.linspace(-1, 1, m), indexing="ij")
        beam = 1.75 * np.sqrt(np.clip(np.sin(np.pi * np.clip(s * 0.86 + 0.14, 0, 1)), 0.0, 1)); beam[-1] = 0.03
        rail = 1.5 + 1.1 * (s - 0.4) ** 2 * 2.2
        p = np.stack([np.sign(a) * np.abs(a) ** 0.55 * beam, np.abs(a) ** 1.9 * (rail + 0.9) - 0.9, (s - 0.5) * long], -1)
        uv = np.stack([s * long, a * 2.6], -1)
        b.grid(p, uv, wood); b.grid(p[::-1], uv[::-1], wood)
        deck = np.stack([np.stack([-beam[:, 0] * 0.97, rail[:, 0] - 0.45, p[:, 0, 2]], -1), np.stack([beam[:, 0] * 0.97, rail[:, 0] - 0.45, p[:, 0, 2]], -1)], 1)[::-1]
        b.grid(deck, deck[..., ::2], wood)
        b.box(-0.95, 0.95, 1.1, 3.3, -3.6, -1.5, PAINT.but(tint=(0.45, 0.45, 0.45), wet=1), faces="xXzZY", step=0.8); b.box(-1.1, 1.1, 3.3, 3.42, -3.75, -1.35, DARK, step=1)
        for i in (-1, 1): b.box(i * 0.5 - 0.3, i * 0.5 + 0.3, 2.3, 2.95, -1.49, -1.47, Mat("stained", (0.05, 0.05, 0.06)), faces="Z")
        head = (0.0, 8.6, 1.5)
        b.tube([(0, 1.0, 1.3), head], [0.13, 0.07], WOOD.but(tint=(0.5, 0.48, 0.42), wet=1), 7, step=1.4); b.tube([(0, 2.1, 1.35), (0.5, 4.3, -2.4)], 0.07, WOOD.but(tint=(0.5, 0.48, 0.42), wet=1), 6, step=1.4)
        for q in ((0, 2.7, long / 2 - 0.3), (1.5, 1.3, 0.2), (-1.5, 1.3, 0.2), (0.5, 4.3, -2.4)): b.tube([(0, 8.2, 1.5), q], 0.016, DARK, 3, step=3)
        b.tube([(0, 6.2, 1.42), (0.3, 3.6, 1.7), (0.15, 2.4, 1.9)], 0.02, ROPE, 4, step=1)
