import numpy as np

from building.floors import trail
from building.materials import COAL, CORK, DARK, FLOOR, IRON, PAINT, PI, ROPE, RUBBER, RUST, STEEL, THING, TREAD, WOOD
from building.things import pallet, pipe, prop, props_of, stack, tin, valve
from mesh import Mat


def left(b, L):
    b.rng = rng = np.random.default_rng(6161)
    red, ochre = (1.5, 0.28, 0.16), (1.9, 1.25, 0.4)
    with b.room("packing"):
        q = props_of(L, "tins")[0]
        x0, x1, z0, z1 = q["x0"], q["x1"], q["z0"], q["z1"]
        for z in (z0 + (z1 - z0) / 4, z0 + (z1 - z0) * 3 / 4): pallet(b, (x0 + x1) / 2 + 0.06, 0, z, x1 - x0 - 0.12, (z1 - z0) / 2 - 0.04)
        i, j = np.indices((8, 12)); high = 7 - (j < 3) * 2 - ((j < 5) & (i < 4)) - (i + j < 2) - (rng.random(i.shape) < 0.14)
        near = np.pad(high, 1); near[-1] = 9
        low = np.minimum.reduce([near[:-2, 1:-1], near[2:, 1:-1], near[1:-1, :-2], near[1:-1, 2:]])
        for i, j in np.ndindex(high.shape):
            for k in range(high[i, j]):
                if k < min(low[i, j], high[i, j] - 1): continue
                tin(b, x0 + 0.22 + i * 0.172 + rng.normal(0, 0.004), 0.147 + k * 0.171, z0 + 0.12 + j * 0.171 + rng.normal(0, 0.004), label=ochre if ((i + j) // 3 + k // 4) % 3 == 1 else red, yaw=rng.uniform(0, 6))
        for x, z, yaw in ((0.5, -13.3, 0.4), (0.48, -12.2, 1.4)): tin(b, x, 0.079, z, yaw=yaw, pitch=PI / 2, label=red)
        q = props_of(L, "conveyor")[0]; h = q["y1"]
        for side in (-1, 1):
            for x in np.arange(q["x0"] + 0.3, q["x1"] - 0.3, 0.176):
                if np.abs(b.on_belt - x).min() < (0.43 if side < 0 else 0.4) or rng.random() < 0.1: continue
                tin(b, x + rng.normal(0, 0.008), h, (q["z0"] + q["z1"]) / 2 + side * 0.13 + rng.normal(0, 0.012), 0.07, 0.11, inside=(0.55, 0.42, 0.34) if rng.random() < 0.7 else (0.1, 0.1, 0.1))
        trough(b, props_of(L, "trough")[0])
    with b.room("cold"):
        ice_boxes = props_of(L, "ice-boxes")[0]
        stack(b, ice_boxes, fish=True)
        joint = STEEL.but(tint=(0.5, 0.56, 0.6), frost=0.8)
        for z in (1.4, 17.4):
            s = 1 if z < 9 else -1
            for x in np.arange(-20.2, -4.4, 1.8):
                if any(abs(x - c) < w for c, w, at in ((-17.2, 1.35, 1.4), (-9.3, 0.75, 1.4), (-15.3, 0.3, 1.4), (-7.4, 0.3, 1.4), (-9.3, 1.1, 17.4), (-15, 0.1, 17.4)) if at == z): continue
                b.beam((x, 0.17, z + s * 0.008), (x, 3.4, z + s * 0.008), 0.07, 0.016, joint, up=(0, 0, 1), step=0.5)
        for x in (-22, -4):
            s = 1 if x < -9 else -1
            for z in np.arange(3.2, 17, 1.8):
                if (x < -9 and abs(z - 9.7) < 1.15) or (x > -9 and (11.6 < z < 14.4 or abs(z - 11.2) < 0.4 or abs(z - 14.95) < 0.7 or abs(z - 5.4) < 1.2)): continue
                b.beam((x + s * 0.008, 0.17, z), (x + s * 0.008, 3.4, z), 0.07, 0.016, joint, up=(1, 0, 0), step=0.5)
        for z in np.arange(3.2, 17, 1.8): b.beam((-22, 3.392, z), (-4, 3.392, z), 0.07, 0.016, joint, step=0.6)
        b.rect((-13.1 - 0.14, 0.004, 17.0), (0.28, 0, 0), (0, 0, -15.2), TREAD.but(tint=(1.0, 1.2, 1.3), wet=1.0, frost=0.3), density=FLOOR)
    with b.room("boiler"):
        q = props_of(L, "bench")[0]; x0, x1, z0, z1, h = q["x0"], q["x1"], q["z0"], q["z1"], q["y1"]
        for z in (z1 - 0.34, z1 - 0.17): b.box(x0, x1, h - 0.035, h, z, z + 0.15, WOOD.but(tint=(1.3, 1.0, 0.75)), lit="map", density=THING, along="x")
        for x in np.linspace(x0 + 0.15, x1 - 0.15, 4): b.beam((x, 0, z1 - 0.18), (x, h - 0.035, z1 - 0.18), 0.05, 0.28, WOOD, up=(0, 0, 1), step=0.3)
        x = x0 + 0.2
        for i in range(9):
            turn = rng.normal(0, 0.12); z = z0 + 0.15 + rng.uniform(0, 0.03)
            if i == 6: boot(b, x, 0, z, turn); boot(b, x + 0.2, 0, z + 0.05, 1.1, lies=True)
            elif i != 4:
                boot(b, x, 0, z, turn, k := rng.uniform(0.92, 1.06)); boot(b, x + 0.13, 0, z + rng.uniform(-0.02, 0.02), turn + rng.normal(0, 0.1), k)
            x += 0.42
        b.box(x0, x1, 1.72, 1.84, z1 - 0.03, z1, WOOD.but(tint=(1.1, 0.9, 0.7)), faces="xXyYz", lit="map", density=THING, along="x")
        for i, x in enumerate(np.linspace(x0 + 0.25, x1 - 0.25, 9)):
            b.tube([(x, 1.8, z1 - 0.03), (x, 1.78, z1 - 0.1), (x, 1.82, z1 - 0.12)], 0.007, IRON, 5, step=None)
            if i in (0, 3, 7): lantern(b, x, 1.45, z1 - 0.12)
            elif i in (1, 5, 8):
                m = Mat("concrete", [(0.3, 0.32, 0.4), (0.5, 0.42, 0.3), (0.22, 0.24, 0.24)][i % 3], scale=0.2)
                b.lump((x, 1.74, z1 - 0.11), (0.26, 0.11, 0.2), m, 12, 6, 0.04); b.lump((x + 0.02, 1.69, z1 - 0.19), (0.2, 0.02, 0.12), m, 9, 4, 0.02)
            elif i in (2, 6):
                s, t = np.meshgrid(np.linspace(0, 1, 8), np.linspace(0, 1, 9), indexing="ij")
                p = np.stack([x + (t - 0.5) * (0.12 + 0.24 * np.minimum(1, s * 4)), 1.79 - s * 0.75 + 0.03 * np.sin(t * 7), z1 - 0.09 + 0.02 * np.sin(t * 15 + i) * s], -1)
                b.grid(p[:, ::-1], np.stack([s, t], -1), Mat("concrete", (2.2, 2.1, 1.9), scale=0.3))
        for x, lid in ((x0 + 0.9, 0), (x0 + 2.6, 1)):
            with b.at(x, h, z1 - 0.18, 0.3 - lid): b.box(-0.12, 0.12, 0, 0.1, -0.075, 0.075, PAINT.but(rough=0.6, tint=(1.0, 1.1, 1.6)), faces="xXzZY", step=0.2)
            with b.at(x + 0.24, h, z1 - 0.17): b.turned([(0.035, 0), (0.035, 0.085)], Mat("tiles", (1.0, 1.05, 1.1), rough=0.6, scale=0.3), 10); b.disc((0, 0.08, 0), (0, 1, 0), 0.033, DARK.but(tint=0.05), 10)
        barrow(b, props_of(L, "barrow")[0])
        q = props_of(L, "coal-bunker")[0]
        for _ in range(70):
            side, t = rng.integers(3), rng.random(); far = rng.exponential(0.16) + 0.03
            x, z = ((q["x0"] + t * 2.4, q["z1"] + far), (q["x0"] - far, q["z0"] + t * 3), (q["x1"] + far, q["z1"] - t * 0.9))[side]
            k = rng.uniform(0.025, 0.055) if far > 0.12 else rng.uniform(0.04, 0.09)
            b.lump((x, k * 0.32, z), (k * 1.2, k * 0.8, k), COAL, 6, 4, 0.14)
    with b.room("slipway"):
        drying(b, L)
        for i, y in enumerate((1.95, 2.2, 2.45)):
            z0, z1, m = 1.6 + i * 0.07, 4.75 - i * 0.12, WOOD.but(tint=(1.5, 1.2, 0.85) if i < 2 else (0.8, 0.7, 0.6))
            b.tube([(2.53, y, z0), (2.53, y, z1)], 0.024, m, 8, step=0.5, caps=True)
            if i < 2: b.box(2.515, 2.545, y - 0.075, y + 0.075, z0 - 0.05, z0 + 0.62, m, step=0.3, along="z")
            else: b.tube([(2.53, y, z0), (2.53, y, z0 - 0.12), (2.53, y - 0.05, z0 - 0.16), (2.53, y - 0.1, z0 - 0.12)], 0.011, RUST, 6, step=None)
        for z in (2.35, 4.2): b.beam((2.46, 1.8, z), (2.46, 2.6, z), 0.06, 0.06, WOOD, up=(1, 0, 0)); [b.tube([(2.48, y - 0.035, z), (2.58, y - 0.035, z), (2.59, y + 0.02, z)], 0.008, IRON, 5, step=None) for y in (1.95, 2.2, 2.45)]
        way = trail(np.linspace(0, 1, 60))
        weed = Mat("slime", (0.9, 1.05, 0.6), rough=0.5, wet=1.0)
        for k in rng.uniform(0.02, 0.98, 34):
            x, z = way[int(k * 59)] + rng.normal(0, 0.13, 2); a, l = rng.uniform(0, 2 * PI), rng.uniform(0.25, 0.85); c = rng.normal(0, 0.5)
            u = np.linspace(0, 1, 6); px, pz = x + np.cumsum(np.cos(a + c * u)) * l / 6, z + np.cumsum(np.sin(a + c * u)) * l / 6
            w = rng.uniform(0.018, 0.045) * np.sin(u * 2.6 + 0.5); nx, nz = -np.sin(a + c * u), np.cos(a + c * u)
            p = np.stack([np.stack([px + nx * w, 0.012 + 0.006 * np.sin(u * 9), pz + nz * w], -1), np.stack([px - nx * w, 0.012 + 0.006 * np.cos(u * 9), pz - nz * w], -1)], 1)
            up = np.cross(p[1, 0] - p[0, 0], p[0, 1] - p[0, 0])[1] > 0
            b.grid(p if up else p[:, ::-1], p[..., ::2] if up else p[:, ::-1, ::2], weed, normal=np.broadcast_to((0, 1, 0), p.shape))


def boot(b, x, y, z, yaw, k=1.0, lies=False):
    m = RUBBER.but(tint=(0.2, 0.2, 0.21), rough=0.5)
    with b.at(x, y + (0.055 if lies else 0), z, yaw, 0, PI / 2 if lies else 0, k):
        b.lump((0, 0.045, -0.055), (0.105, 0.1, 0.27), m, 9, 6, 0.02)
        b.box(-0.045, 0.045, 0, 0.03, 0.0, 0.085, m, faces="xXZ", step=1)
        lean = b.rng.uniform(-0.02, 0.02)
        b.tube([(0, 0.05, 0.03), (0, 0.13, 0.035), (0, 0.25, 0.035), (lean, 0.36, 0.04)], [0.05, 0.05, 0.062, 0.068], m, 10, step=None)
        b.disc((lean, 0.35, 0.04), (0, 1, 0), 0.064, m.but(tint=0.02), 10)


def trough(b, q):
    x0, x1, z0, z1, h = q["x0"], q["x1"], q["z0"], q["z1"], q["y1"]; long, deep = z1 - z0, h - 0.3
    white = Mat("enamel", (0.42, 0.44, 0.42), scale=0.6, wet=0.7); old = white.but(tint=(0.34, 0.33, 0.26))
    b.box(x0, x1, deep, h, z0, z1, white, faces="XzZ", lit="map", density=THING)
    b.rect((x0, deep + 0.03, z1 - 0.05), (x1 - x0 - 0.05, 0, 0), (0, 0, 0.1 - long), white.but(tint=(0.26, 0.24, 0.18), wet=1.0), density=THING)
    b.rect((x1 - 0.05, deep, z0), (0, 0, long), (0, h - deep, 0), old, density=THING); b.rect((x1 - 0.05, h, z1), (0.05, 0, 0), (0, 0, -long), white, lit="vertex", step=0.4)
    for z in (z0, z1 - 0.05): b.box(x0, x1 - 0.05, h - 0.001, h, z, z + 0.05, white, faces="Y", step=0.3)
    with b.own(13):
        c, k = 0.06, np.linspace(0, PI / 2, 5); X, Z0, Z1 = x1 - 0.02, z0 + 0.02, z1 - 0.02
        b.tube([(x0, h, Z0), *[(X - c + np.sin(t) * c, h, Z0 + c - np.cos(t) * c) for t in k], *[(X - c + np.cos(t) * c, h, Z1 - c + np.sin(t) * c) for t in k], (x0, h, Z1)], 0.03, white, 10, step=0.4)
    b.rect((x0, deep, z0 + 0.05), (x1 - x0 - 0.05, 0, 0), (0, h - deep, 0), old, lit="vertex", step=0.3); b.rect((x0, deep, z1 - 0.05), (0, h - deep, 0), (x1 - x0 - 0.05, 0, 0), old, lit="vertex", step=0.3)
    for z in np.linspace(z0 + 0.2, z1 - 0.2, 4): b.beam((x1 - 0.08, 0, z), (x1 - 0.08, deep, z), 0.05, 0.05, DARK, up=(1, 0, 0), step=0.3); b.beam((x0, deep - 0.03, z), (x1 - 0.05, deep - 0.03, z), 0.05, 0.05, DARK)
    pipe(b, [(x0 + 0.06, 1.35, z0 + 0.15), (x0 + 0.06, 1.35, z1 - 0.15)], 0.022, STEEL)
    for i, z in enumerate(np.linspace(z0 + 0.35, z1 - 0.35, 5)):
        b.tube([(x0 + 0.06, 1.35, z), (x0 + 0.06, 1.28, z), (x0 + 0.14, 1.25, z), (x0 + 0.2, 1.25, z), (x0 + 0.22, 1.18, z)], 0.011, STEEL, 6, step=None); valve(b, x0 + 0.06, 1.4, z, 0, 0, 0.035)
        if i in (1, 3): b.lump((x1 - 0.03, h + 0.02, z + 0.2), (0.05, 0.035, 0.085), Mat("tiles", (1.0, 0.85, 0.5), rough=0.8, scale=0.1), 7, 5, 0.05)
    pipe(b, [(x1 - 0.27, deep, z1 - 0.5), (x1 - 0.27, 0.12, z1 - 0.5), (x0, 0.12, z1 - 0.5)], 0.035, DARK)
    prop(b, "tub", x1 - 0.27, 0, z0 + 0.8, 1.0)


def lantern(b, x, y, z):
    with b.at(x, y, z):
        b.turned([(0.06, 0), (0.065, 0.01), (0.065, 0.05), (0.03, 0.07)], RUST.but(rough=0.7), 12)
        b.turned([(0.03, 0.07), (0.046, 0.11), (0.03, 0.17)], Mat("stained", (0.5, 0.6, 0.6), rough=0.15), 12)
        b.turned([(0.035, 0.17), (0.04, 0.18), (0.022, 0.22), (0.03, 0.225), (0.0, 0.24)], RUST.but(rough=0.7), 12)
        for s in (-1, 1): b.tube([(s * 0.062, 0.03, 0), (s * 0.062, 0.18, 0), (s * 0.03, 0.2, 0)], 0.005, RUST, 4, step=None)
        a = np.linspace(0, PI, 7); b.tube([(np.cos(t) * 0.062, 0.18 + np.sin(t) * 0.15, 0) for t in a], 0.003, STEEL, 4, step=None)


def barrow(b, q):
    x, z0, z1 = (q["x0"] + q["x1"]) / 2, q["z0"], q["z1"]
    top, low = np.array([(x - 0.31, 0.62, z0 + 0.12), (x + 0.31, 0.62, z0 + 0.12), (x + 0.31, 0.58, z0 + 0.98), (x - 0.31, 0.58, z0 + 0.98)]), np.array([(x - 0.17, 0.3, z0 + 0.34), (x + 0.17, 0.3, z0 + 0.34), (x + 0.17, 0.3, z0 + 0.82), (x - 0.17, 0.3, z0 + 0.82)])
    m = RUST.but(tint=(0.5, 0.42, 0.4))
    for i in range(4):
        j = (i + 1) % 4; p = np.array([[low[j], top[j]], [low[i], top[i]]]); w = np.linalg.norm(top[j] - top[i]); uv = np.array([[(0, 0), (0, 0.4)], [(w, 0), (w, 0.4)]])
        b.grid(p, uv, m); b.grid(p[::-1], uv[::-1], m.but(tint=(0.25, 0.22, 0.22)))
        b.tube([tuple(top[i]), tuple(top[j])], 0.012, DARK, 5, step=0.4)
    b.box(x - 0.17, x + 0.17, 0.29, 0.3, z0 + 0.34, z0 + 0.82, m, faces="y", step=0.3)
    i, j = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 11), indexing="ij"); y = 0.5 + 0.17 * (np.sin(i * PI) * np.sin(j * PI)) ** 0.7 + b.rng.normal(0, 0.012, i.shape)
    p = np.stack([x - 0.27 + i * 0.54, y, z0 + 0.94 - j * 0.78], -1); b.grid(p, p[..., ::2], COAL)
    for _ in range(12): b.lump((x + b.rng.uniform(-0.18, 0.18), 0.64 + b.rng.uniform(-0.03, 0.03), z0 + b.rng.uniform(0.35, 0.8)), (0.09, 0.07, 0.08), COAL, 6, 4, 0.14)
    for s in (-1, 1):
        b.beam((x + s * 0.12, 0.27, z0 + 0.16), (x + s * 0.27, 0.55, z1 - 0.02), 0.035, 0.035, WOOD, step=0.4); b.beam((x + s * 0.2, 0.3, z0 + 0.95), (x + s * 0.24, 0.0, z0 + 1.05), 0.03, 0.03, DARK)
    b.tube([(x - 0.03, 0.17, z0 + 0.2), (x + 0.03, 0.17, z0 + 0.2)], 0.17, RUBBER, 16, caps=True); b.tube([(x - 0.14, 0.17, z0 + 0.2), (x + 0.14, 0.17, z0 + 0.2)], 0.014, STEEL, 6)
    for s in (-1, 1): b.beam((x + s * 0.12, 0.17, z0 + 0.2), (x + s * 0.14, 0.3, z0 + 0.36), 0.02, 0.03, DARK)
    b.tube([(x + 0.08, 0.55, z0 + 0.6), (x + 0.12, 0.74, z0 + 0.95), (x + 0.16, 0.9, z0 + 1.4)], 0.017, WOOD.but(tint=(1.6, 1.3, 0.9)), 7, step=0.3); b.beam((x + 0.09, 0.91, z0 + 1.42), (x + 0.24, 0.91, z0 + 1.41), 0.03, 0.03, WOOD, step=0.2)


def drying(b, L):
    q = props_of(L, "nets")[0]; r = np.random.default_rng(12); m = Mat("wood", (0.95, 1.4, 1.15), rough=0.8, scale=0.35)
    za, zb, top = -10.35, -5.3, 4.9
    def at(s, t):
        sag = 0.42 * np.abs(np.sin(s * PI * 3)) ** 1.0 * (1 - t) ** 2; narrow = (s - 0.5) * (1 - 0.52 * np.minimum(1, t / 0.55) ** 1.4) + 0.5
        y = (top - sag) * (1 - t) + (0.5 + 0.3 * np.sin(s * PI)) * t
        x = 2.56 + 0.05 * np.sin(s * 19 + t * 3) * (1 - t) + 0.62 * np.clip((t - 0.55) / 0.45, 0, 1) ** 1.6 * (0.55 + 0.45 * np.sin(s * PI)) + 0.035 * np.sin(s * 47 + 2) * t
        return np.stack([x, y, za + (zb - za) * narrow], -1)
    n, k = 30, 20
    for i in range(-k, n + 1, 2):
        for way in (1, -1):
            j = np.arange(0, k + 1); s = (i + j) if way > 0 else (n - i - j); ok = (s >= 0) & (s <= n)
            if ok.sum() > 1: b.tube(at(s[ok] / n, j[ok] / k), 0.008, m, 3, step=None)
    t = np.linspace(0, 1, 37); edge = at(t, t * 0); b.tube(edge, 0.014, ROPE, 5, step=None)
    for s in (0, 1): b.tube(at(np.full(14, float(s)), np.linspace(0, 1, 14)), 0.011, ROPE, 4, step=None)
    for s in np.arange(0.03, 1, 0.055): b.lump(at(np.array(s), np.array(0.012)), (0.1, 0.1, 0.13), CORK, 8, 6, 0.03)
    for s in (0, 1 / 3, 2 / 3, 1):
        p = at(np.array(s), np.array(0.0)); b.tube([tuple(p), (2.5, 5.2, p[2])], 0.01, ROPE, 4, step=None)
