import numpy as np

from building.materials import DARK, FLOOR, IRON, PAINT, PI, RUBBER, STEEL, THING, TOP, TREAD, WOOD
from building.things import a_fish, barrels, cabinet, coil, crate, dial, pallet, pipe, prop, props_of, purlins, stack, truss, valve
from mesh import Mat


def packing(b, L):
    b.placed = [] if b.placed is None else b.placed
    rng = b.rng
    with b.room("packing"):
        for x in (-20.6, -14.75, -8.6, -1.2): truss(b, "z", x, -17, 1, 4.95, 5.6)
        purlins(b, "x", np.arange(-15.6, 1, 2.4), -22, 2, 5.6)
        for q in props_of(L, "table"): table(b, q)
        b.rng.bit_generator.advance(1475)
        for z in (-8.3, -4.0):
            b.ibeam((-20.5, 3.12, z), (-1.5, 3.12, z), 0.07, 0.12, DARK)
            for x in np.arange(-20, -1.6, 2.9): b.tube([(x, 3.18, z), (x, 5.5, z)], 0.012, DARK, 5, step=1.2)
            for x in np.arange(-20.2, -1.7, 0.62):
                if rng.random() < 0.18: continue
                x += rng.uniform(-0.12, 0.12)
                b.tube([(x, 3.06, z), (x, 2.86, z), (x + 0.035, 2.8, z), (x + 0.05, 2.74, z), (x + 0.02, 2.7, z), (x - 0.02, 2.735, z)], 0.007, STEEL, 5, step=None)
        b.rng.bit_generator.advance(30)
        for z in (-6.15, -10.4): b.rect((-20.5, 0.004, z + 0.12), (18.5, 0, 0), (0, 0, -0.24), TREAD.but(wet=1.0), density=FLOOR)
        conveyor(b, props_of(L, "conveyor")[0])
        scales(b, props_of(L, "scales")[0])
        for q in props_of(L, "fish-crates"):
            if q["x1"] <= 2.01: stack(b, q, fish=True)
        for q in props_of(L, "barrels"):
            if q["x1"] <= 2.01: barrels(b, q)
        q = props_of(L, "pallets")[0]
        for k in range(4): pallet(b, (q["x0"] + q["x1"]) / 2 + rng.uniform(-0.03, 0.03), k * 0.155, (q["z0"] + q["z1"]) / 2, q["x1"] - q["x0"] - 0.08, q["z1"] - q["z0"] - 0.08)
        pipe(b, [(-21.9, 2.45, -16.6), (-21.9, 2.45, 0.6)], 0.035); pipe(b, [(-21.88, 2.6, -16.6), (-21.88, 2.6, 0.6)], 0.022, STEEL)
        pipe(b, [(-15.8, 2.5, 0.9), (1.7, 2.5, 0.9)], 0.045); pipe(b, [(1.88, 3.7, -16.8), (1.88, 3.7, 0.8)], 0.06)
        for z in (-14.2, -12.4): pipe(b, [(-21.9, 2.45, z), (-21.9, 0.9, z), (-21.8, 0.75, z)], 0.02, STEEL, False); valve(b, -21.88, 1.2, z, 0, 0, 0.05)
        cabinet(b, "x", 1, -1, -13.2, 1.25, 0.6, 0.85, 0.16); cabinet(b, "x", 1, -1, -12.55, 1.5, 0.35, 0.5, 0.12, STEEL)
        pipe(b, [(-13.2, 2.1, 0.94), (-13.2, 5.4, 0.94)], 0.016, STEEL, False); pipe(b, [(-12.55, 2.0, 0.95), (-12.55, 2.9, 0.95), (-6.1, 2.9, 0.95), (-6.1, 5.4, 0.95)], 0.013, STEEL, False)
        clock(b, -10.2, 0.98)
        prop(b, "hose", 1.98, 1.45, -5.6, PI / 2); prop(b, "hose", -21.98, 1.45, -10.5, -PI / 2)
        prop(b, "broom", -14.9, 0.02, 0.84, 0, 0.13, 0.05)
        for x, z in ((-13.1, -6.0), (-3.6, -9.6)): coil(b, x, 0, z, 0.22, 3)
        aprons(b, -8.6, 0.97)


def table(b, q):
    x0, x1, z0, z1, h = q["x0"], q["x1"], q["z0"], q["z1"], q["y1"]
    b.box(x0, x1, h - 0.05, h, z0, z1, TOP.but(wet=0.7), faces="xXzZY", lit="map", density=22)
    b.box(x0, x1, h - 0.051, h - 0.05, z0, z1, TOP, faces="y", lit="map", density=8)
    for z in (z0, z1 - 0.02): b.box(x0, x1, h, h + 0.03, z, z + 0.02, TOP, step=0.9)
    with b.own(7):
        for z in (z0 + 0.012, z1 - 0.012): b.tube([(x0 - 0.01, h - 0.018, z), (x1 + 0.01, h - 0.018, z)], 0.028, TOP, 10, step=0.9, caps=True)
    b.box(x0 + 0.08, x1 - 0.08, 0.25, 0.28, z0 + 0.08, z1 - 0.08, STEEL.but(tint=(0.4, 0.42, 0.44)), lit="map", density=9)
    for x in (x0 + 0.1, (x0 + x1) / 2, x1 - 0.1):
        for z in (z0 + 0.1, z1 - 0.1): b.tube([(x, 0, z), (x, h - 0.05, z)], 0.026, TOP, 8, step=0.3)
        b.beam((x, h - 0.09, z0 + 0.1), (x, h - 0.09, z1 - 0.1), 0.04, 0.06, DARK)


def conveyor(b, q):
    x0, x1, z0, z1, h = q["x0"], q["x1"], q["z0"], q["z1"], q["y1"]
    zc, r = (z0 + z1) / 2, 0.09
    a = np.linspace(PI / 2, 3 * PI / 2, 7)
    loop = [(x1 - r, h), *[(x0 + r + np.cos(t) * r, h - r + np.sin(t) * r) for t in a], (x1 - r, h - 2 * r)]
    pts = np.array([[(x, y, z) for z in (z1 - 0.12, z0 + 0.12)] for x, y in loop], float)
    l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(loop), axis=0), axis=1))]
    uv = np.stack(np.broadcast_arrays(l[:, None], np.array([0, z1 - z0 - 0.24])[None]), -1)
    b.grid(pts[::-1], uv[::-1], RUBBER.but(wet=0.5), "map", 18)
    for x in (x0 + r, x1 - r): b.tube([(x, h - r, z0 + 0.05), (x, h - r, z1 - 0.05)], r - 0.004, STEEL, 14, caps=True)
    for z in (z0 + 0.03, z1 - 0.09): b.box(x0 + 0.02, x1 - 0.02, h - 0.2, h + 0.045, z, z + 0.06, PAINT, lit="map", density=12)
    for x in np.arange(x0 + 0.25, x1, 1.72):
        for z in (z0 + 0.06, z1 - 0.06): b.beam((x, 0, z), (x, h - 0.2, z), 0.06, 0.06, PAINT, up=(1, 0, 0), step=0.3)
        b.beam((x, 0.3, z0 + 0.06), (x, 0.3, z1 - 0.06), 0.04, 0.04, PAINT)
    b.box(x1 - 0.9, x1 - 0.35, 0.12, 0.5, z0 + 0.1, z1 - 0.15, IRON, lit="map", density=THING)
    b.tube([(x1 - 0.35, 0.31, zc), (x1 - 0.05, 0.31, zc)], 0.15, PAINT, 14, caps=True)
    b.on_belt = np.arange(x0 + 0.7, x1 - 0.6, 1.15)
    for x in b.on_belt:
        if b.rng.random() < 0.6: crate(b, x, h, zc + b.rng.uniform(-0.05, 0.05), b.rng.normal(0, 0.12), h=0.22, fish=8 if b.rng.random() < 0.6 else 0)
        else:
            with b.at(x, h + 0.045, zc, PI / 2 + b.rng.normal(0, 0.3), 0, PI / 2): a_fish(b, 0.7)


def scales(b, q):
    x0, z0, z1 = q["x0"], q["z0"], q["z1"]
    for x in (x0 + 0.5, x0 + 1.75):
        b.box(x - 0.42, x + 0.42, 0.0, 0.14, z0 + 0.08, z1 - 0.05, IRON, lit="map", density=THING)
        b.box(x - 0.4, x + 0.4, 0.14, 0.165, z0 + 0.1, z1 - 0.07, TREAD, lit="map", density=THING)
        b.beam((x, 0.1, z0 + 0.13), (x, 1.0, z0 + 0.13), 0.09, 0.07, PAINT, up=(0, 0, 1))
        with b.at(x, 1.16, z0 + 0.15): dial(b, 0.2)
        b.disc((x, 1.16, z0 + 0.1), (0, 0, -1), 0.2, IRON, 20)
    crate(b, x0 + 0.5, 0.165, (z0 + z1) / 2 + 0.05, 0.1, fish=8)
    b.box(x0 + 2.5, q["x1"] - 0.05, 0.84, 0.9, z0 + 0.05, z1 - 0.05, WOOD, lit="map", density=THING)
    for x in (x0 + 2.6, q["x1"] - 0.15):
        for z in (z0 + 0.12, z1 - 0.12): b.beam((x, 0, z), (x, 0.84, z), 0.08, 0.08, WOOD, up=(1, 0, 0), step=0.4)
    b.box(x0 + 2.6, q["x1"] - 0.15, 0.3, 0.33, z0 + 0.1, z1 - 0.1, WOOD, lit="map", density=THING)
    prop(b, "tub", x0 + 3.0, 0.33, (z0 + z1) / 2, 1.0, scale=0.8); prop(b, "toolbox", x0 + 3.2, 0.9, (z0 + z1) / 2, 2.8)


def clock(b, x, z):
    b.box(x - 0.24, x + 0.24, 1.1, 1.78, z - 0.2, z + 0.02, WOOD.but(tint=(0.9, 0.7, 0.55)), faces="xXyYz", lit="map", density=20)
    with b.at(x, 1.55, z - 0.21, PI): dial(b, 0.16)
    b.box(x - 0.1, x + 0.1, 1.17, 1.25, z - 0.23, z - 0.2, IRON)
    for k in (-1, 1):
        c = x + k * 0.62
        b.box(c - 0.28, c + 0.28, 1.0, 1.85, z - 0.05, z + 0.02, WOOD.but(tint=(0.9, 0.7, 0.55)), faces="xXyYz", lit="map", density=20)
        for i in range(8):
            for j in range(4):
                b.box(c - 0.25 + j * 0.127, c - 0.14 + j * 0.127, 1.04 + i * 0.1, 1.06 + i * 0.1, z - 0.075, z - 0.05, WOOD, faces="yYz", step=1)
                if b.rng.random() < (0.8 if k > 0 else 0.12): b.rect((c - 0.15 + j * 0.127, 1.05 + i * 0.1, z - 0.062), (-0.09, 0, 0), (0, 0.075, 0.004), Mat("stained", (1.5, 1.35, 1.0)), lit="vertex", step=1)


def aprons(b, x, z):
    b.beam((x - 0.9, 1.75, z), (x + 0.9, 1.75, z), 0.03, 0.09, WOOD)
    for i, c in enumerate(np.linspace(x - 0.75, x + 0.75, 6)):
        b.tube([(c, 1.75, z - 0.01), (c, 1.74, z - 0.09), (c, 1.78, z - 0.1)], 0.007, IRON, 5, step=None)
        if i in (1, 4): continue
        s, t = np.linspace(0, 1, 12), np.linspace(0, 1, 13)
        S, T = np.meshgrid(s, t, indexing="ij")
        wide = np.interp(s, (0, 0.05, 0.16, 0.5, 1), (0.03, 0.07, 0.19, 0.2, 0.25))[:, None]
        fold = np.sin(T * 17 + i * 2.1) * 0.028 * S ** 0.7 + np.cos((T - 0.5) * PI) * 0.05
        p = np.stack([c - (T - 0.5) * 2 * wide, 1.77 - S * (0.98 + 0.05 * np.sin(T * 5 + i)), z - 0.05 - fold], -1)
        m = Mat("concrete", (2.0, 1.95, 1.8) if i % 2 else (0.5, 0.55, 0.6), rough=0.45, scale=0.4)
        uv = np.stack([S, T], -1)
        b.grid(p, uv, m); b.grid(p[::-1] + (0, 0, 0.004), uv[::-1], m)
