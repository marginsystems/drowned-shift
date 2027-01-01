import numpy as np

from building.materials import CRATE, DARK, ENAMEL, IRON, PI, ROPE, RUST, SKIN, STEEL, THING, TIN
from mesh import Builder, Mat


def truss(b, axis, at, a0, a1, y0, y1, mat=DARK, posts=True):
    P = (lambda a, y: (a, y, at)) if axis == "x" else (lambda a, y: (at, y, a))
    for y in (y0, y1 - 0.06): b.beam(P(a0, y), P(a1, y), 0.12, 0.09, mat, step=1.2)
    n = max(4, round((a1 - a0) / 1.5) // 2 * 2)
    for i in range(n):
        p, q = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
        b.beam(P(p, y0 if i % 2 else y1 - 0.06), P(q, y1 - 0.06 if i % 2 else y0), 0.05, 0.06, mat, step=2)
        if i: b.beam(P(p, y0), P(p, y1 - 0.06), 0.04, 0.05, mat, step=2)
    if posts:
        for a, s in ((a0, 1), (a1, -1)):
            c = a + s * 0.07
            q = 0.14
            if axis == "x": b.ibeam((c, 0, at), (c, y1, at), q, 0.14, mat, up=(1, 0, 0))
            else: b.ibeam((at, 0, c), (at, y1, c), q, 0.14, mat, up=(0, 0, 1))


def purlins(b, axis, at, a0, a1, y, mat=DARK):
    for c in at:
        p, q = ((a0, y - 0.07, c), (a1, y - 0.07, c)) if axis == "x" else ((c, y - 0.07, a0), (c, y - 0.07, a1))
        b.beam(p, q, 0.07, 0.14, mat, step=1.5)


def crate(b, x, y, z, yaw=0, w=0.62, h=0.3, d=0.44, mat=CRATE, fish=0):
    t = 0.014
    m = mat.but(tint=mat.tint * b.rng.uniform(0.6, 1.1))
    with b.at(x, y, z, yaw):
        for i in range(3):
            y0 = 0.02 + i * h / 3
            y1 = y0 + h / 3 - 0.022
            for s in (-1, 1):
                lo, hi = sorted((s * d / 2, s * (d / 2 - t)))
                b.box(-w / 2, w / 2, y0, y1, lo, hi, m, step=1, along="x")
                lo, hi = sorted((s * w / 2, s * (w / 2 - t)))
                b.box(lo, hi, y0, y1, -d / 2, d / 2, m, faces="xXY", step=1, along="z")
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.box(*sorted((sx * (w / 2 - t), sx * (w / 2 - 0.05))), 0, h, *sorted((sz * (d / 2 - t), sz * (d / 2 - 0.05))), m, faces="xXzZY", step=1)
        b.rect((-w / 2 + t, 0.03, d / 2 - t), (w - 2 * t, 0, 0), (0, 0, 2 * t - d), m, lit="vertex", step=0.3)
        for i in range(fish):
            with b.at((0.25 if i % 2 else -0.25) + b.rng.uniform(-0.05, 0.05) * 0.4, 0.08 + 0.05 * (i // 4), -d / 2 + 0.085 + (i % 4) * 0.09, (PI if i % 2 else 0) + b.rng.uniform(-0.15, 0.15) * 0.6, 0, PI / 2):
                a_fish(b, 0.5, plain=True)


def stack(b, q, high=None, fish=False):
    w, d = q["x1"] - q["x0"], q["z1"] - q["z0"]
    nx, nz = max(1, int(w // 0.66)), max(1, int(d // 0.48))
    n = round((q["y1"] - q["y0"]) / 0.31)
    for i in range(nx):
        for j in range(nz):
            x, z = q["x0"] + w * (i + 0.5) / nx, q["z0"] + d * (j + 0.5) / nz
            top = n - (b.rng.random() < 0.4) - (b.rng.random() < 0.15)
            for k in range(top):
                crate(b, x + b.rng.uniform(-0.015, 0.015), q["y0"] + k * 0.305, z + b.rng.uniform(-0.012, 0.012), b.rng.normal(0, 0.03) + (PI if b.rng.random() < 0.5 else 0), fish=(8 if fish and k == top - 1 and b.rng.random() < 0.5 else 0))


COD = np.array([
    (0.00, 0.010, 0.020), (0.05, 0.012, 0.026), (0.12, 0.015, 0.031), (0.20, 0.024, 0.047), (0.30, 0.038, 0.072), (0.41, 0.052, 0.096), (0.52, 0.062, 0.113), (0.62, 0.067, 0.118),
    (0.70, 0.064, 0.112), (0.742, 0.058, 0.102), (0.750, 0.074, 0.114), (0.80, 0.071, 0.104), (0.85, 0.064, 0.090), (0.90, 0.054, 0.074), (0.945, 0.042, 0.057), (0.98, 0.030, 0.041), (1.00, 0.019, 0.027), (0.985, 0.013, 0.021), (0.93, 0.004, 0.008)])


def a_fish(b, length=0.85, sway=False, plain=False, part=None, dim=1.0):
    r = np.random.default_rng(int(b.rng.integers(1 << 31)))
    s, k = COD[:, 0], length / 0.85
    wide, deep = COD[:, 1] * r.uniform(0.88, 1.12), COD[:, 2] * r.uniform(0.92, 1.08)
    sides = 6 if plain else 8
    a = np.linspace(0, 2 * PI, sides + 1) - PI / 2
    bend, turn = r.normal(0, 0.03) * s**2, r.normal(0, 0.05) * s**2
    x, z = np.outer(wide, np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.85), np.outer(deep, np.sin(a))
    z = np.where(z < 0, z * 0.92, z)
    side_on = np.cos(a) ** 2
    lie = np.repeat((-s * length)[:, None], sides + 1, 1)
    for row, far in ((9, 0.030), (10, 0.045), (11, 0.012)): lie[row] += far * k * side_on
    for g in (x, z): g[10] = g[9] * 1.03 + (g[10] - g[9] * 1.03) * side_on
    cut = np.clip(np.minimum((s - 0.33) / 0.1, (0.73 - s) / 0.05), 0, 1)
    x[:, [1, -2]] *= 1 + 0.35 * cut[:, None]
    z[:, [0, -1]] += (cut * 0.055)[:, None]
    line = lambda t, v: np.interp(t, s[:17], v[:17])
    p = np.stack([x * k + bend[:, None], lie, z * k + turn[:, None]], -1)
    uv = np.stack(np.broadcast_arrays(s[:, None] * 2, a[None] / 6.283 * 1.5), -1) + r.uniform(0, 1, 2)
    up = np.sin(a)[None, :]
    tint = SKIN.tint * (1.2 - 0.98 * np.clip(up * 0.8 + 0.42, 0, 1) ** 0.8)[..., None] * r.uniform(0.75, 1.05) * dim * np.array([1.0, 0.97, 0.88])
    tint = np.broadcast_to(tint, p.shape) * (1 + r.normal(0, 0.22, p.shape[:2]) * np.clip(up + 0.3, 0, 1))[..., None]
    if not plain: tint[:, [3, 5]] *= 1.25
    tint[s == 0.742] *= 0.35
    red = np.array([0.30, 0.05, 0.04])
    tint[:, [0, -1]] = tint[:, [0, -1]] * (1 - cut[:, None, None]) + red * cut[:, None, None]
    tint[-2:] = (0.16, 0.05, 0.045); tint[-3] *= 0.6
    hang = (s * length)[:, None] if sway else None
    seen = [0, 2, 4, 6, 8, 9, 10, 12, 14, 16][::-1] if plain else np.arange(*{None: (0, len(s)), "body": (0, 9), "head": (9, len(s))}[part])[::-1]
    if part:
        rim = p[8 if part == "body" else 9]; q = np.stack([rim * k + rim[:-1].mean(0) * (1 - k) for k in (1, 0.55, 0.25, 0.0)]); q = q[::-1] if part == "body" else q
        shade = np.array([(1.5, 1.2, 1.0), (1.1, 0.5, 0.42), (0.45, 0.07, 0.06), (0.2, 0.03, 0.03)])[:: -1 if part == "body" else 1]; b.grid(q, q[..., ::2], SKIN, tint=np.repeat(shade[:, None], q.shape[1], 1))
    b.grid(p[seen], uv[seen], SKIN, tint=np.clip(tint, 0, 4)[seen], sway=None if hang is None else hang[seen])

    def fin(root, tip, rays=5, lean=0.0, shade=0.34):
        t = np.linspace(0, 1, rays)[:, None]
        q0, q1 = (np.array([[np.interp(v, np.linspace(0, 1, len(l)), np.array(l, float)[:, c]) for c in range(3)] for v in t[:, 0]]) for l in (root, tip))
        q1 = q0 + (q1 - q0) * (1 - r.uniform(0, 0.3, (rays, 1)) * (np.arange(rays) % 2)[:, None])
        q = np.stack([q0, (q0 + q1) / 2 + (lean, 0, 0), q1] if lean else [q0, q1], 1) * k
        q[..., 0] += line(-q[:, :1, 1] / length, bend); q[..., 2] += line(-q[:, :1, 1] / length, turn)
        c = SKIN.tint * shade * np.array([1.0, 0.95, 0.85]) * np.linspace(1, 1.7, q.shape[1])[None, :, None] * r.uniform(0.85, 1.15, (rays, 1, 1))
        for g, h in ((q, c), (q[::-1], c[::-1])): b.grid(g, g[..., 1:] * 1.0, SKIN, tint=h, sway=None if not sway else np.maximum(0, -g[..., 1]))

    if part != "head": fin([(0, 0.0, -0.02), (0, 0.0, 0.02)], [(0, 0.12, -0.085), (0, 0.085, -0.02), (0, 0.085, 0.02), (0, 0.12, 0.085)], 4, 0.012, 0.3)
    fins = 0 if part == "head" else 1 if plain else 3
    for y0, y1, h in ((0.15, 0.29, 0.055), (0.31, 0.46, 0.07), (0.48, 0.60, 0.085))[:fins]: back = np.interp((y0 / 0.85, y1 / 0.85), s[:17], deep[:17]) * 0.96; fin([(0, -y0, back[0]), (0, -y1, back[1])], [(0.012, -y0 - 0.055, back[0] + h * 0.55), (0.0, -y0 - 0.09, back[0] + h), (0, -y1 - 0.02, back[1] + h * 0.35)], 3)
    for y0, y1, h in ((0.15, 0.27, 0.05), (0.29, 0.37, 0.05))[:fins]: under = np.interp((y0 / 0.85, y1 / 0.85), s[:17], deep[:17]) * 0.88; fin([(0, -y0, -under[0]), (0, -y1, -under[1])], [(0, -y0 - 0.05, -under[0] - h), (0, -y1 - 0.02, -under[1] - h * 0.4)], 3, 0, 0.5)
    for side in () if plain or part == "body" else (-1, 1):
        fin([(side * 0.062, -0.615, 0.022), (side * 0.062, -0.615, -0.022)], [(side * 0.10, -0.70, 0.035), (side * 0.092, -0.72, 0.0), (side * 0.085, -0.69, -0.03)], 3, 0, 0.5)
        c, e = np.linspace(0, 2 * PI, 6), np.array([0.0125, 0.009, 0.0])
        eye = np.stack([np.broadcast_to((np.array([0.0, 0.0045, 0.006]) + 0.0545)[:, None] * side, (3, 6)), -0.745 + np.outer(e, np.sin(c)), 0.030 + np.outer(e, np.cos(c)) * side], -1) * k
        eye[..., 0] += line(0.876, bend) - 0.001 * side * k; eye[..., 2] += line(0.876, turn)
        white = np.array([0.12, 1.2, 1.7])[:, None, None] * np.array([1.0, 1.05, 1.05]) * np.ones((3, 6, 1))
        b.grid(eye, eye[..., 1:], SKIN.but(rough=0.2), tint=white, sway=None if not sway else -eye[..., 1])


def valve(b, x, y, z, yaw=0, pitch=0, r=0.11):
    with b.at(x, y, z, yaw, pitch):
        a = np.linspace(0, 2 * PI, 13)
        b.tube([(np.cos(t) * r, 0.09, np.sin(t) * r) for t in a], 0.012, Mat("rust", (1.8, 0.6, 0.5)), 6, step=None)
        for t in (0, PI / 2): b.beam((np.cos(t) * r, 0.09, np.sin(t) * r), (-np.cos(t) * r, 0.09, -np.sin(t) * r), 0.016, 0.01, RUST)
        b.tube([(0, 0, 0), (0, 0.1, 0)], 0.012, STEEL, 6, step=None)


def pipe(b, pts, r=0.05, mat=RUST, flanges=True, sides=10):
    b.tube(pts, r, mat, sides, step=0.9)
    if flanges:
        for p, q in zip(pts, pts[1:]):
            p, q = np.array(p, float), np.array(q, float)
            l = np.linalg.norm(q - p)
            f = (q - p) / l
            for s in np.arange(1.2, l - 0.3, 2.4):
                b.tube([p + f * (s - 0.02), p + f * (s - 0.02), p + f * (s + 0.02), p + f * (s + 0.02)], [r, r * 1.55, r * 1.55, r], mat, sides, step=None)


def coil(b, x, y, z, r=0.25, turns=4, mat=ROPE):
    t = np.linspace(0, turns * 2 * PI, turns * 14)
    b.tube([(x + np.cos(a) * r * (1 + 0.06 * np.sin(a * 0.37)), y + 0.02 + a / (2 * PI) * 0.032, z + np.sin(a) * r) for a in t], 0.018, mat, 5, step=None)


def cabinet(b, axis, at, side, a, y, w, h, d, mat=ENAMEL):
    turn = {("x", 1): 0, ("x", -1): PI, ("z", 1): PI / 2, ("z", -1): -PI / 2}[axis, side]
    with b.own(int(abs(a) * 100)), b.at(a if axis == "x" else at, y, at if axis == "x" else a, turn):
        b.block(-w / 2, w / 2, 0, h, 0, d, mat, 0.012, faces="xXyYZ", density=THING)
        b.block(-w / 2 + 0.025, w / 2 - 0.025, 0.03, h - 0.03, d - 0.004, d + 0.016, mat, 0.007, faces="xXyYZ", density=THING)
        b.block(-w / 2 - 0.02, w / 2 + 0.02, h, h + 0.014, 0, d + 0.045, mat, 0.005, faces="xXyYZ", lit="vertex")
        for v in (0.18, 0.82): b.tube([(-w / 2 + 0.018, h * v - 0.045, d + 0.012), (-w / 2 + 0.018, h * v + 0.045, d + 0.012)], 0.011, DARK, 7, caps=True, step=None)
        k = min(0.09, h * 0.12)
        b.tube([(w / 2 - 0.07, h / 2 - k, d + 0.012), (w / 2 - 0.07, h / 2 - k, d + 0.05), (w / 2 - 0.07, h / 2 + k, d + 0.05), (w / 2 - 0.07, h / 2 + k, d + 0.012)], 0.009, IRON, 6, step=None)
        b.stud((w / 2 - 0.07, h / 2 - k - 0.05, d + 0.016), (0, 0, 1), 0.014, DARK, 0.4, 8)


def prop(b, name, x, y, z, yaw=0, pitch=0, roll=0, scale=1.0, sway=False, tint=1.0):
    b.placed.append((b.zone, name, x, y, z, yaw, pitch, roll, scale, tint))


Builder.placed = None


def props_of(L, look, zone=None):
    return [p for p in L["PROPS"] if p["look"] == look]


def dial(b, r=0.15):
    b.turned([(r, -0.05), (r, 0.03), (r * 0.9, 0.035)], IRON, 20, axis="z", smooth=False)
    b.disc((0, 0, 0.02), (0, 0, 1), r * 0.92, Mat("stained", (1.4, 1.35, 1.15), rough=0.6), 20)
    for i in range(12):
        t = i / 12 * 2 * PI
        b.beam((np.sin(t) * r * 0.72, np.cos(t) * r * 0.72, 0.024), (np.sin(t) * r * 0.86, np.cos(t) * r * 0.86, 0.024), 0.008, 0.002, Mat("flaking", 0.15), up=(0, 0, 1))
    b.beam((0, -r * 0.15, 0.03), (r * 0.42, r * 0.5, 0.03), 0.012, 0.003, Mat("flaking", 0.12), up=(0, 0, 1))


def pallet(b, x, y, z, w, d):
    with b.at(x, y, z, b.rng.normal(0, 0.03)):
        for i in range(5): b.box(-w / 2, w / 2, 0.125, 0.145, -d / 2 + i * (d - 0.12) / 4, -d / 2 + i * (d - 0.12) / 4 + 0.12, CRATE, along="x", step=0.9)
        for i in range(3): b.box(-w / 2 + i * (w - 0.09) / 2, -w / 2 + i * (w - 0.09) / 2 + 0.09, 0.02, 0.125, -d / 2, d / 2, CRATE, along="z", step=0.9)


def barrels(b, q, kinds=("cask", "drum")):
    w, d = q["x1"] - q["x0"], q["z1"] - q["z0"]
    nx, nz = max(1, int(w // 0.7)), max(1, int(d // 0.7))
    for i in range(nx):
        for j in range(nz):
            k = kinds[int(b.rng.random() * len(kinds))]
            prop(b, k, q["x0"] + w * (i + 0.5) / nx + b.rng.uniform(-0.02, 0.02), 0, q["z0"] + d * (j + 0.5) / nz + b.rng.uniform(-0.02, 0.02), b.rng.uniform(0, 6.28), scale=1.0 if k == "drum" else 0.92)


def tin(b, x, y, z, r=0.078, h=0.17, label=None, yaw=0, pitch=0, roll=0, inside=None):
    with b.at(x, y, z, yaw, pitch, roll):
        b.turned([(r, 0), (r, h)], TIN, 8)
        b.disc((0, h - (0.004 if inside is None else 0.008), 0), (0, 1, 0), r, TIN if inside is None else SKIN.but(tint=inside, rough=1.0, wet=0.0), 8)
        if roll or pitch: b.disc((0, 0, 0), (0, -1, 0), r, TIN, 8)
        if label is not None: b.turned([(r + 0.002, h * 0.16), (r + 0.002, h * 0.82)], Mat("concrete", label, rough=0.55, scale=0.2), 8)
