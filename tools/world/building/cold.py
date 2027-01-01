import numpy as np

from building.materials import ICE, INSULATED, PI, ROPE, SKIN, STEEL, THING
from building.things import a_fish, pipe, props_of
from mesh import Mat

ODD = (-15, 4.2)
SHIFT = (-7.4, 11)


def cold(b, L):
    rng = b.rng
    with b.room("cold"):
        for q in props_of(L, "fish-rack"):
            x, z0, z1 = (q["x0"] + q["x1"]) / 2, q["z0"], q["z1"]
            for xx in (x - 0.4, x + 0.4):
                for z in (z0 + 0.05, z1 - 0.05): b.beam((xx, 0, z), (xx, 2.26, z), 0.05, 0.05, STEEL.but(frost=0.6), up=(1, 0, 0), step=0.45)
                b.beam((xx, 0.18, z0), (xx, 0.18, z1), 0.035, 0.035, STEEL.but(frost=0.8))
            for z in (z0 + 0.05, z1 - 0.05): b.beam((x - 0.4, 2.24, z), (x + 0.4, 2.24, z), 0.045, 0.045, STEEL.but(frost=0.8)); b.beam((x - 0.4, 0.18, z), (x + 0.4, 0.18, z), 0.035, 0.035, STEEL.but(frost=0.8))
            odd = z0 + 2.55 if (x, z0) == ODD else None
            if odd: shroud(b, x, 2.2, odd)
            for xx in (x - 0.2, x + 0.2): b.tube([(xx, 2.22, z0), (xx, 2.22, z1)], 0.018, STEEL, 8, step=0.6)
            if (x, z0) == SHIFT:
                for i in range(6): shroud(b, x + (0.05, -0.04, 0.02, 0, -0.05, 0.04)[i], 2.2, z0 + 0.42 + i * 0.63, PI / 2 * (-1 if i in (1, 4) else 1) + (0.2, -0.3, 0.1, 0, 0.35, -0.15)[i], 4 + i, empty=i == 2, arm=i == 3)
                continue
            for xx in (x - 0.2, x + 0.2):
                for z in np.arange(z0 + 0.32, z1 - 0.2, 0.29):
                    if rng.random() < 0.09: continue
                    l = rng.uniform(0.78, 1.12)
                    z += rng.uniform(-0.03, 0.03)
                    if odd and abs(z - odd) < 0.42: continue
                    b.tube([(xx, 2.24, z), (xx, 2.12, z), (xx + 0.015, 2.06, z)], 0.006, STEEL, 4, step=None)
                    with b.at(xx, 2.0, z, PI / 2 + rng.normal(0, 0.35)): a_fish(b, l, sway=True)
        for x, z in ((-13.1, 3.0), (-13.1, 15.9)):
            b.box(x - 1.3, x + 1.3, 2.82, 3.36, z - 0.45, z + 0.45, INSULATED.but(tint=(0.3, 0.32, 0.29), frost=1.0), lit="map", density=THING)
            s = 1 if z < 9 else -1
            for k in (-0.65, 0.65):
                b.disc((x + k, 3.09, z + s * 0.455), (0, 0, s), 0.21, Mat("flaking", 0.12), 18)
                for r in (0.21, 0.15, 0.09): b.tube([(x + k + np.cos(t) * r, 3.09 + np.sin(t) * r, z + s * 0.475) for t in np.linspace(0, 2 * PI, 17)], 0.006, STEEL, 4, step=None)
                for t in np.arange(4) * PI / 4: b.beam((x + k + np.cos(t) * 0.21, 3.09 + np.sin(t) * 0.21, z + s * 0.475), (x + k - np.cos(t) * 0.21, 3.09 - np.sin(t) * 0.21, z + s * 0.475), 0.008, 0.008, STEEL)
            for xx in np.arange(x - 1.25, x + 1.28, 0.085): icicle(b, xx, 2.82, z + s * rng.uniform(0.3, 0.44), rng.uniform(0.04, 0.3))
        for x in np.arange(-21.8, -4.2, 0.23):
            if rng.random() < 0.5: icicle(b, x, 3.4, 1.4 + rng.uniform(0.03, 0.1), rng.uniform(0.05, 0.28))
            if rng.random() < 0.5: icicle(b, x, 3.4, 17.4 - rng.uniform(0.03, 0.1), rng.uniform(0.05, 0.28))
        pipe(b, [(-21.6, 3.22, 3.0), (-4.2, 3.22, 3.0)], 0.05, STEEL.but(frost=1.0)); pipe(b, [(-21.6, 3.22, 15.9), (-4.2, 3.22, 15.9)], 0.05, STEEL.but(frost=1.0)); pipe(b, [(-21.6, 3.2, 1.8), (-21.6, 3.2, 17.0)], 0.07, STEEL.but(frost=1.0))
        for x in (-19.4, -15, -11.2, -7.4): b.ibeam((x, 3.3, 1.5), (x, 3.3, 17.3), 0.08, 0.16, STEEL.but(frost=0.8))
        q = props_of(L, "ice-blocks")[0]
        for i in range(2):
            for j in range(2):
                for k in range(3 - (i + j) % 2):
                    x, z = q["x0"] + 0.36 + i * 0.67, q["z0"] + 0.4 + j * 0.78
                    with b.at(x, k * 0.365, z, rng.normal(0, 0.05)): b.rng.bit_generator.advance(10); block_of_ice(b, i * 7 + j * 3 + k)


def block_of_ice(b, seed):
    with b.own(seed): b.block(-0.31, 0.31, 0.002, 0.352, -0.36, 0.36, ICE, 0.028, faces="xXzZYy", density=THING)


def shroud(b, x, y, z, yaw=0.5, seed=3, empty=False, arm=False):
    r = np.random.default_rng(seed); size, broad = r.uniform(0.93, 1.02), r.uniform(0.94, 1.08); knots = (0.2, 0.55, 0.88, 1.31)
    body = np.array([(0, 0.02, 0.02, 0), (0.03, 0.05, 0.05, 0.02), (0.1, 0.075, 0.085, 0.035), (0.2, 0.062, 0.055, 0), (0.36, 0.1, 0.08, -0.02), (0.54, 0.088, 0.075, 0.01), (0.74, 0.14, 0.098, 0), (0.92, 0.178, 0.118, 0), (1.08, 0.152, 0.1, 0.005), (1.26, 0.196, 0.13, 0.01),
                     (1.39, 0.215, 0.115, 0), (1.45, 0.185, 0.095, 0), (1.49, 0.115, 0.08, 0), (1.53, 0.085, 0.078, 0.005), (1.585, 0.092, 0.108, 0.012), (1.67, 0.104, 0.124, 0.012), (1.745, 0.082, 0.1, 0.005), (1.79, 0.02, 0.02, 0)])
    down = np.r_[np.linspace(0, 1.4, 20), np.linspace(1.44, 1.79, 13)]; a = np.linspace(0, 2 * PI, 19); c, f = np.cos(a), np.sin(a); front = np.clip(f, 0, 1)
    wide, deep, out = (np.interp(down, body[:, 0], body[:, i]) for i in (1, 2, 3)); wide = wide * broad
    bump = lambda at, w: np.exp(-(((down - at) / w) ** 2))
    n = np.interp(down, np.linspace(0, 1.79, 14), r.normal(0, 1, 14))[:, None] * 0.02 + sum(np.outer(bump(k, 0.11), np.sin(a * m + r.uniform(0, 6))) * 0.055 for k, m in zip(knots, (6, 7, 9, 8)))
    n -= sum(bump(k, 0.04) for k in knots)[:, None] * 0.1
    n -= np.outer(np.clip((0.8 - down) * 4, 0, 1) * np.clip(down * 6, 0, 1), np.exp(-((c / 0.24) ** 2))) * 0.26
    n += np.outer(bump(1.19, 0.045), front**2) * 0.2 + np.outer(bump(1.3, 0.04), front**2 * np.clip(c + 0.6, 0, 1)) * 0.13
    n[:, -1] = n[:, 0]; face = -0.02 * np.outer(bump(1.66, 0.02), np.exp(-(((np.abs(c) - 0.4) / 0.2) ** 2)) * front) + 0.02 * np.outer(bump(1.635, 0.022), np.exp(-((c / 0.2) ** 2)) * front) - 0.024 * np.outer(bump(1.585, 0.015), np.exp(-((c / 0.34) ** 2)) * front)
    if empty: wide, deep, out, face, n = np.interp(down, (0, 0.2, 1.8), (0.03, 0.09, 0.15)), np.interp(down, (0, 0.2, 1.8), (0.03, 0.035, 0.06)), out * 0, face * 0, np.outer(np.clip(down, 0, 1), np.sin(a * 5) * 0.32 + np.sin(a * 3 + 1) * 0.2)
    p = np.stack([np.outer(wide, c) * (1 + n), np.repeat(-down[:, None], len(a), 1), np.outer(deep, f) * (1 + n) + out[:, None] + face], -1) * size
    m = Mat("stained", (1.55, 1.62, 1.62), rough=0.95, scale=0.3, frost=0.8)
    ran = np.clip(np.clip((down - 1.05) / 0.5, 0, 1)[:, None] * 1.1 - r.uniform(0, 0.8, len(a)) - 0.12, 0, 1); ran[:, -1] = ran[:, 0]; ran = (ran + np.roll(ran[:, :-1], 1, 1)[:, np.r_[0 : len(a) - 1, 0]]) / 2
    tint = m.tint * (1 - 0.4 * np.clip(-n * 5, 0, 1))[..., None] * (1 - ran[..., None] * (0.8, 0.86, 0.88))
    s = np.repeat(np.minimum(down * 0.45, 0.8)[:, None], len(a), 1); uv = np.stack(np.broadcast_arrays(down[:, None], a[None] * 0.12), -1)
    with b.at(x, y - 0.1, z, yaw):
        if empty:
            keep = 19; rag = r.uniform(-0.2, 0.2, len(a)); rag[-1] = rag[0]; p[: keep, :, 1] += rag * np.clip((down[:keep, None] - 0.95) / 0.35, 0, 1); p, tint, s, uv = p[:keep], tint[:keep], s[:keep], uv[:keep]
            b.grid(p[::-1], uv[::-1], m, tint=tint[::-1], sway=s[::-1]); b.grid(p * (0.97, 1, 0.97), uv, m, tint=tint * 0.1, sway=s)
            b.tube([(0.05, -0.5, 0.05), (0.09, -1.0, 0.07), (0.07, -1.55, 0.06)], 0.008, ROPE, 4, step=0.2, sway=0.6)
        else:
            b.grid(p[::-1], uv[::-1], m, tint=tint[::-1], sway=s[::-1])
        for k in knots[:1] if empty else knots:
            i = int(np.abs(down - k).argmin())
            b.tube([(q[0] * 1.03, q[1] + 0.014 * np.sin(v), q[2] * 1.04) for q, v in zip(p[i], a)], 0.011, ROPE, 4, step=None, sway=min(k * 0.45, 0.8))
        b.tube([(0, 0.1, 0), (0, 0.02, 0), (0, -0.2 * size, 0.012)], 0.012, ROPE, 5, step=None)
        if arm:
            cold = SKIN.but(tint=(0.85, 1.05, 1.15), wet=0.0, rough=0.8, frost=0.5)
            line = [(-0.17, -1.36, 0.06), (-0.205, -1.44, 0.075), (-0.225, -1.56, 0.07), (-0.235, -1.7, 0.05), (-0.228, -1.76, 0.055), (-0.215, -1.86, 0.08), (-0.2, -1.965, 0.1)]
            b.tube(line, [0.045, 0.052, 0.047, 0.037, 0.04, 0.036, 0.025], cold, 9, step=None, sway=0.62)
            b.lump((-0.196, -1.998, 0.105), (0.05, 0.095, 0.085), cold, 9, 6, 0.02); b.patches[-1].sway[:] = 0.62
            for i in range(4): b.tube([(-0.196, -2.025, 0.075 + i * 0.02), (-0.19 + 0.004 * i, -2.06, 0.07 + i * 0.023), (-0.178, -2.092 + abs(i - 1.4) * 0.008, 0.07 + i * 0.024)], [0.011, 0.0095, 0.006], cold, 5, step=None, sway=0.62)
            b.tube([(-0.18, -1.985, 0.075), (-0.162, -2.02, 0.055), (-0.156, -2.045, 0.055)], [0.013, 0.011, 0.007], cold, 5, step=None, sway=0.62)


def icicle(b, x, y, z, l):
    b.tube([(x, y, z), (x, y - l * 0.5, z), (x + b.rng.uniform(-0.004, 0.004), y - l, z)], [0.013 + l * 0.03, 0.008 + l * 0.015, 0.001], ICE.but(rough=0.15), 5, step=None)
