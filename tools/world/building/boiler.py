import numpy as np

from building.gantry import gantry
from building.materials import COAL, DARK, ENAMEL, IRON, PI, ROPE, RUST, SACK, SOOT, STEEL, THING, WOOD
from building.things import cabinet, dial, pipe, prop, props_of, purlins, truss, valve
from mesh import METRES, Mat


def boiler(b, L):
    rng = b.rng
    with b.room("boiler"):
        for x in (4.8, 10.65, 14.25, 19.0): truss(b, "z", x, 5.4, 17.4, 6.75, 7.5)
        truss(b, "z", -0.4, 1.4, 17.4, 6.75, 7.5)
        purlins(b, "x", np.arange(6.6, 17, 2.1), -3.6, 22.4, 7.5)
        for x in (7.9, 13.4): a_boiler(b, x)
        for x in (7.9, 13.4): pipe(b, [(x, 3.45, 11.2), (x, 5.0, 11.2), (x, 5.0, 12.9)], 0.11, IRON); valve(b, x + 0.12, 4.2, 11.2, 0, 0, 0.17)
        pipe(b, [(-3.4, 5.0, 12.9), (17.9, 5.0, 12.9), (17.9, 3.75, 12.9)], 0.15, IRON); pipe(b, [(22.2, 2.95, 16.9), (-3.4, 2.95, 16.9)], 0.08); pipe(b, [(22.2, 3.25, 17.15), (-3.4, 3.25, 17.15)], 0.05, STEEL)
        pipe(b, [(5.2, 6.1, 5.6), (22.2, 6.1, 5.6)], 0.09); pipe(b, [(-3.4, 5.6, 1.7), (-3.4, 5.6, 17.0)], 0.12, IRON)
        for x in (5.4, 11.8, 20.4): pipe(b, [(x, 2.95, 16.9), (x, 0.0, 16.9)], 0.06); valve(b, x, 1.25, 16.82, 0, -PI / 2, 0.13)
        for x in np.arange(0, 22, 4.2): b.tube([(x, 5.15, 12.9), (x, 7.4, 12.9)], 0.012, DARK, 5, step=1.2)
        tank(b)
        gantry(b, L)
        q = props_of(L, "coal-bunker")[0]
        bunker(b, q)
        q = props_of(L, "workbench")[0]
        b.box(q["x0"], q["x1"], 0.87, 0.95, q["z0"], q["z1"], WOOD.but(tint=(1.2, 0.95, 0.75)), lit="map", density=20)
        for x in (q["x0"] + 0.08, q["x1"] - 0.08):
            for z in (q["z0"] + 0.1, q["z1"] - 0.1): b.beam((x, 0, z), (x, 0.87, z), 0.09, 0.09, WOOD, up=(1, 0, 0), step=0.35)
        b.box(q["x0"] + 0.06, q["x1"] - 0.04, 0.28, 0.32, q["z0"] + 0.08, q["z1"] - 0.08, WOOD, lit="map", density=12)
        prop(b, "vice", q["x0"] + 0.2, 0.95, q["z0"] + 0.4, -PI / 2, scale=1.2); prop(b, "toolbox", 1.62, 0.95, 3.75, PI / 2 + 0.2); prop(b, "tub", 1.5, 0.32, 2.9, 0.5)
        b.rect((1.985, 1.35, 2.3), (0, 0, 2.0), (0, 0.9, 0), WOOD.but(tint=(0.8, 0.7, 0.6)), density=THING)
        for i, z in enumerate(np.linspace(2.5, 4.1, 9)):
            l = rng.uniform(0.18, 0.42)
            b.beam((1.965, 2.12, z), (1.965, 2.12 - l, z + rng.normal(0, 0.01)), 0.02, 0.012, STEEL if i % 3 else RUST, up=(1, 0, 0))
            b.box(1.95, 1.975, 2.12 - l - 0.05, 2.12 - l + 0.02, z - 0.035, z + 0.035, STEEL if i % 2 else WOOD)
        q = props_of(L, "coal-sacks")[0]
        for x, y, z in ((-3.25, 0.2, 16.3), (-2.75, 0.2, 16.35), (-3.2, 0.2, 17.0), (-2.7, 0.2, 17.05), (-3.1, 0.55, 16.6), (-2.85, 0.56, 17.0)): pass
        with b.own(31, 504):
            for x, z, yaw, lean, low in ((-3.3, 16.22, 0.3, -0.06, 0.06), (-2.76, 16.2, 1.4, 0.08, 0.0), (-3.28, 16.84, 2.2, -0.05, 0.03), (-2.72, 16.9, 0.9, 0.1, 0.1)): sack(b, x, 0, z, yaw, lean, low)
            with b.at(-3.02, 0.63, 16.72, 0.5, PI / 2 - 0.12): sack(b, 0, 0, -0.02, 0.2, 0, 0.2)
        cabinet(b, "x", 5.4, 1, 13.9, 1.0, 1.3, 1.1, 0.18)
        for k in (-0.4, 0, 0.4):
            with b.at(13.9 + k, 1.75, 5.6): dial(b, 0.13)
        cabinet(b, "z", -3.6, 1, 9.2, 0.9, 1.0, 1.2, 0.2, IRON); pipe(b, [(-3.5, 2.1, 9.2), (-3.5, 5.45, 9.2)], 0.02, STEEL, False)
        prop(b, "broom", -3.42, 0.02, 6.6, -PI / 2, 0.12)


def sack(b, x, y, z, yaw, lean=0.0, low=0.0):
    r = b.rng; u, a = np.linspace(0, 1, 22), np.linspace(0, 2 * PI, 27); U, A = np.meshgrid(u, a, indexing="ij")
    wide = np.interp(u, (0, 0.015, 0.07, 0.25, 0.5, 0.7, 0.82, 0.88, 0.93, 1), (0.02, 0.2, 0.262, 0.29 + low * 0.3, 0.275, 0.215, 0.12, 0.058, 0.085, 0.115))[:, None]
    neck = np.interp(u, (0, 0.45, 0.8, 0.88, 1), (0, 0.05, 0.3, 0.42, 0.3))[:, None]
    sag = sum(r.uniform(0.012, 0.024) * np.sin(A * k + U * r.uniform(4, 13) + r.uniform(0, 6)) for k in (2, 3, 5, 7)) * np.interp(u, (0, 0.08, 0.75, 1), (0.2, 1, 0.6, 0.1))[:, None]
    R = wide * (1 + neck * np.sin(A * 9 + U * 3) ** 3 * 0.7) + sag
    q = lambda v: np.sign(v) * np.abs(v) ** 0.82
    h = 0.76 * (1 - low * 0.8); Y = U * h + (U > 0.9) * 0.012 * np.sin(A * 5)
    p = np.stack([q(np.cos(A)) * R, Y, q(np.sin(A)) * R * 0.78], -1)
    n = -np.cross(np.gradient(p, axis=0), np.concatenate([p[:, 1:2] - p[:, -2:-1], p[:, 2:] - p[:, :-2], p[:, 1:2] - p[:, -2:-1]], 1)); n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    if (n[8] * np.stack([np.cos(A[8]), 0 * A[8], np.sin(A[8])], -1)).sum() < 0: n = -n
    n[0] = (0, -1, 0); t = METRES[SACK.layer] * SACK.scale; uv = np.stack([U * h * 1.25, A / (2 * PI) * t * round(1.75 / t)], -1)
    dark = np.asarray(SACK.tint) * (0.35 + 0.65 * np.clip(U * 3.5 + 0.1 + 0.25 * np.sin(A * 3 + 1), 0, 1))[..., None]
    with b.at(x, y, z, yaw, lean, lean * 0.6):
        inside_out = np.einsum("ij,ij->i", np.cross(p[9, 5:7] - p[8, 5:7], p[8, 6:8] - p[8, 5:7]), n[8, 5:7]).mean() < 0
        b.grid(*((v[:, ::-1] if inside_out else v) for v in (p, uv)), SACK, normal=n[:, ::-1] if inside_out else n, tint=dark[:, ::-1] if inside_out else dark)
        b.turned([(0.0, h * 0.95), (0.1, h * 0.985)], COAL, 12)
        for k in (0, 0.012): b.tube([(np.cos(v) * 0.064, h * 0.88 + k, np.sin(v) * 0.05) for v in np.linspace(0, 2 * PI, 13)], 0.007, ROPE, 5, step=None)


def a_boiler(b, x):
    rng, zf = b.rng, 13.2
    b.box(x - 1.4, x + 1.4, 0, 1.2, 7.5, 13.05, SOOT, faces="xXzZ", lit="map", density=THING)
    with b.at(x, 1.5, 0):
        b.turned([(1.4, 7.4), (1.4, 10.3), (1.4, 13.2)], IRON.but(tint=(0.62, 0.55, 0.52)), 48, "map", 14, axis="z")
        for z in (7.55, 9.0, 10.45, 11.9, 13.0): b.turned([(1.4, z), (1.43, z), (1.43, z + 0.1), (1.4, z + 0.1)], DARK, 48, axis="z", smooth=False)
        with b.own(5):
            for z in (7.55, 9.0, 10.45, 11.9, 13.0):
                for t in np.arange(-0.18, PI + 0.2, 0.085): b.stud((np.cos(t) * 1.43, np.sin(t) * 1.43, z + 0.05), (np.cos(t), np.sin(t), 0), 0.021, DARK, 0.6)
            for (z, e), t in zip(((7.65, 9.0), (9.1, 10.45), (10.55, 11.9), (12.0, 13.0)), (0.62, 2.35, 0.8, 2.2)):
                c, k = np.array([np.cos(t), np.sin(t), 0]), np.array([-np.sin(t), np.cos(t), 0])
                p = np.array([[c * r_ + k * w_ + (0, 0, v) for v in (z, e)] for r_, w_ in ((1.396, -0.085), (1.412, -0.075), (1.416, 0), (1.412, 0.075), (1.396, 0.085))])
                b.grid(p, np.stack(np.broadcast_arrays(np.linspace(0, 0.17, 5)[:, None], np.array([0, e - z])[None]), -1), IRON.but(tint=(0.5, 0.45, 0.43)), normal=np.array([[c + k * v] * 2 for v in (-0.5, -0.2, 0, 0.2, 0.5)]) / np.linalg.norm(c))
                for v in np.arange(z + 0.06, e - 0.03, 0.115):
                    for w_ in (-0.045, 0.045): b.stud(c * 1.415 + k * w_ + (0, 0, v), c, 0.018, DARK, 0.6)
        b.disc((0, 0, 7.4), (0, 0, -1), 1.4, IRON, 32, "map", THING)
        b.disc((0, 0, zf), (0, 0, 1), 1.4, DARK.but(tint=(0.5, 0.48, 0.48)), 48, "map", 24)
        with b.own(6, 240):
            for t in np.arange(0, 2 * PI - 0.01, 2 * PI / 44): b.stud((np.cos(t) * 1.31, np.sin(t) * 1.31, zf), (0, 0, 1), 0.026, DARK, 0.7)
            b.turned([(1.36, zf), (1.4, zf + 0.012), (1.43, zf - 0.01)], DARK, 48, axis="z")
        with b.at(-0.75, 0.62, zf + 0.05): dial(b, 0.14)
        with b.at(0.75, 0.62, zf + 0.05): dial(b, 0.11)
        b.tube([(0.35, 0.05, zf + 0.06), (0.35, 0.75, zf + 0.06)], 0.02, Mat("stained", (0.7, 1, 0.9), rough=0.2), 8)
        for k in (-0.35, 0.35): b.tube([(k, 0.02, zf), (k, 0.02, zf + 0.1), (k, 0.1, zf + 0.1)], 0.025, STEEL, 8, step=None)
    w, y0, y1 = 0.42, 0.66, 1.2
    fire = Mat("rust", (1.0, 0.36, 0.06), glow=1.0)
    b.rect((x - w, y0, zf + 0.012), (2 * w, 0, 0), (0, y1 - y0, 0), fire, lit="vertex", step=0.2)
    for i in range(7):
        xx = x - w + 0.06 + i * 0.12
        b.tube([(xx, y0, zf + 0.03), (xx, y1 - 0.25, zf + 0.03)], 0.012, DARK, 5, step=None)
    for p, q in (((-w - 0.04, y0 - 0.06), (-w - 0.04, y1 + 0.06)), ((w + 0.04, y0 - 0.06), (w + 0.04, y1 + 0.06)), ((-w - 0.08, y1 + 0.04), (w + 0.08, y1 + 0.04)), ((-w - 0.08, y0 - 0.04), (w + 0.08, y0 - 0.04))):
        b.beam((x + p[0], p[1], zf + 0.04), (x + q[0], q[1], zf + 0.04), 0.08, 0.08, DARK, step=0.3)
    with b.at(x - w - 0.05, 0, zf + 0.09, -1.95):
        b.box(0, 0.9, y0 - 0.03, y1 + 0.03, -0.03, 0.03, DARK, lit="map", density=THING)
        b.tube([(0.78, 0.86, 0.03), (0.78, 0.86, 0.09), (0.78, 1.0, 0.09), (0.78, 1.0, 0.03)], 0.012, STEEL, 6)
    b.box(x - 0.36, x + 0.36, 0.2, 0.46, zf - 0.1, zf + 0.05, DARK, lit="map", density=THING)
    b.rect((x - 0.3, 0.44, zf + 0.056), (0.6, 0, 0), (0, 0.022, 0), fire, lit="vertex", step=0.2)
    b.box(x - 1.4, x + 1.4, 0, 0.35, 13.05, 13.2, SOOT, faces="xXZ", lit="map", density=THING)
    b.box(x - 1.4, x - 1.0, 0.35, 0.8, 13.05, 13.19, SOOT, faces="ZxXY", lit="map", density=THING); b.box(x + 1.0, x + 1.4, 0.35, 0.8, 13.05, 13.19, SOOT, faces="ZxXY", lit="map", density=THING)
    with b.at(x, 0, 11.2): b.turned([(0.4, 2.78), (0.36, 2.95), (0.36, 3.25), (0.28, 3.4), (0.1, 3.46)], IRON, 18)
    with b.at(x, 0, 12.35):
        b.turned([(0.44, 2.7), (0.36, 2.98), (0.33, 3.1), (0.33, 7.5)], RUST.but(tint=(0.6, 0.55, 0.55)), 18, "map", 12)
        for y in (3.1, 4.6, 6.1): b.turned([(0.33, y), (0.39, y), (0.39, y + 0.05), (0.33, y + 0.05)], DARK, 18, smooth=False)


def tank(b):
    with b.at(17.9, 0, 12.4):
        b.turned([(1.05, 0), (1.05, 3.2)], ENAMEL, 44, "map", 14)
        b.turned([(1.05, 3.2), (0.95, 3.38), (0.6, 3.53), (0.05, 3.6)], ENAMEL.but(tint=(0.06, 0.1, 0.062)), 44)
        for y in (0.04, 1.05, 2.1, 3.1): b.turned([(1.05, y), (1.08, y), (1.08, y + 0.08), (1.05, y + 0.08)], DARK, 44, smooth=False)
        b.tube([(0.35, 0.6, 1.04), (0.35, 0.6, 1.12), (0.35, 2.8, 1.12), (0.35, 2.8, 1.04)], 0.022, Mat("stained", (0.7, 1, 0.9), rough=0.2), 8)
        with b.at(-0.2, 1.7, 1.06): dial(b, 0.15)
        with b.own(8):
            for y in (0.04, 1.05, 2.1, 3.1):
                for t in np.arange(0, 2 * PI - 0.01, 2 * PI / 64): b.stud((np.cos(t) * 1.08, y + 0.04, np.sin(t) * 1.08), (np.cos(t), 0, np.sin(t)), 0.017, DARK, 0.6)
            for y0, y1, turns in ((0.12, 1.05, (0.5, 2.6, 4.7)), (1.13, 2.1, (1.35, 3.6, 5.6)), (2.18, 3.1, (0.35, 2.3, 4.5))):
                for t in turns:
                    c, k = np.array([np.cos(t), 0, np.sin(t)]), np.array([-np.sin(t), 0, np.cos(t)])
                    p = np.array([[c * r_ + k * w_ + (0, v, 0) for w_, r_ in ((-0.06, 1.048), (-0.052, 1.058), (0.052, 1.058), (0.06, 1.048))] for v in (y0, y1)])
                    b.grid(p, np.stack(np.broadcast_arrays(np.array([0, y1 - y0])[:, None], np.linspace(0, 0.12, 4)[None]), -1), ENAMEL, normal=np.array([[c + k * v for v in (-0.6, -0.1, 0.1, 0.6)]] * 2))
                    for v in np.arange(y0 + 0.05, y1 - 0.02, 0.105): b.stud(c * 1.057 + (0, v, 0), c, 0.015, ENAMEL, 0.6)
            t = 0.55; c = np.array([np.cos(t), 0, np.sin(t)])
            with b.at(c[0] * 1.03, 0.62, c[2] * 1.03, PI / 2 - t):
                b.turned([(0.27, 0), (0.27, 0.05), (0.25, 0.062), (0.02, 0.07)], ENAMEL.but(tint=(0.06, 0.1, 0.062)), 26, axis="z", smooth=False)
                for i in range(8): b.stud((np.cos(i * PI / 4) * 0.225, np.sin(i * PI / 4) * 0.225, 0.063), (0, 0, 1), 0.022, DARK, 0.8)
                b.tube([(-0.07, 0, 0.065), (-0.07, 0, 0.11), (0.07, 0, 0.11), (0.07, 0, 0.065)], 0.012, DARK, 6, step=None)
            b.tube([(c[0] * 1.04, 0.2, c[2] * 1.04), (c[0] * 1.2, 0.2, c[2] * 1.2), (c[0] * 1.2, 0.12, c[2] * 1.2)], 0.032, IRON, 9, step=None)


def bunker(b, q):
    x0, x1, z0, z1, h = q["x0"], q["x1"], q["z0"], q["z1"], q["y1"]
    n = 6
    for i in range(n):
        y0, y1 = h * i / n + 0.008, h * (i + 1) / n - 0.008
        for x in (x0, x1 - 0.045): b.box(x, x + 0.045, y0, y1, z0, z1, WOOD.but(tint=(0.8, 0.7, 0.6)), along="z", step=0.6)
        for z in (z0, z1 - 0.045): b.box(x0, x1, y0, y1, z, z + 0.045, WOOD.but(tint=(0.8, 0.7, 0.6)), along="x", step=0.6)
    for x in (x0 - 0.02, x1 - 0.06):
        for z in np.linspace(z0 + 0.1, z1 - 0.1, 3): b.beam((x + 0.04, 0, z), (x + 0.04, h + 0.05, z), 0.09, 0.09, WOOD, up=(1, 0, 0), step=0.4)
    i, j = np.meshgrid(np.linspace(0, 1, 15), np.linspace(0, 1, 18), indexing="ij")
    y = 0.72 + 0.5 * np.sin(i * PI) ** 0.7 * np.sin(j * PI) ** 0.7 + b.rng.normal(0, 0.035, i.shape)
    p = np.stack([x0 + 0.045 + i * (x1 - x0 - 0.09), y, z1 - 0.045 - j * (z1 - z0 - 0.09)], -1)
    b.grid(p, p[..., ::2], COAL)
    for _ in range(26):
        x, z = b.rng.uniform(x0 + 0.2, x1 - 0.2), b.rng.uniform(z0 + 0.2, z1 - 0.2)
        k = b.rng.uniform(0.08, 0.17)
        b.lump((x, 0.76 + 0.48 * np.sin((x - x0) / (x1 - x0) * PI) ** 0.7 * np.sin((z - z0) / (z1 - z0) * PI) ** 0.7, z), (k, k * 0.8, k), COAL, 6, 4, 0.12)
