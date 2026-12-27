"""What lies about, hangs down and leans at the walls: at any place where a player stands there are at least five things of different sizes within three metres.

What lies on the floor is flat and stops nobody. What stands there stands in a box of the layout (look 'things'). It has chance of its own, so that nothing else in the house moves for it."""

import json

import numpy as np

import cannery as c
from mesh import Mat

PI = np.pi
PAPER = Mat("tiles", (1.0, 0.93, 0.74), rough=1.0, scale=0.25)
GLASS = Mat("stained", (0.42, 0.55, 0.52), rough=0.12, scale=0.2, wet=1.0)
CLOTH = Mat("sacking", (0.5, 0.5, 0.46), scale=0.8)
OIL = Mat("concrete", (1.5, 0.85, 0.2), rough=0.5, scale=0.3)  # oilskin
ZINC = Mat("stained", (0.62, 0.7, 0.74), rough=0.5, scale=0.4)
WEED = Mat("slime", (0.9, 1.05, 0.6), rough=0.5, wet=1.0)
SHELL = Mat("tiles", (0.95, 0.9, 0.85), rough=0.6, scale=0.1)
SLAT = Mat("wood", (1.6, 1.3, 0.95), scale=0.6)
CABLE = c.RUBBER.but(tint=(0.2, 0.2, 0.22), rough=0.6)
RED, OCHRE = (1.5, 0.28, 0.16), (1.9, 1.25, 0.4)
HIGH = 0.007  # over the floor, so that nothing flickers


def flat(b, p, uv, mat, tint=None):
    """A sheet that is seen from above, whichever way it was built."""
    p = np.asarray(p, float); up = np.cross(p[1, 0] - p[0, 0], p[0, 1] - p[0, 0])[1] > 0
    turn = lambda a: a if up or a is None else np.asarray(a)[:, ::-1]
    b.grid(turn(p), turn(np.asarray(uv, float)), mat, tint=turn(tint))


# ---------------------------------------------------------------- flat on the floor. Each is put at x, z on the height y of the floor.
def paper(b, r, x, y, z):
    """Pages of the books, tally sheets and labels, a few at a time."""
    for i in range(r.integers(1, 4)):
        label = r.random() < 0.3; w, l = (0.11, 0.26) if label else (0.21, 0.3); s, t = np.meshgrid(np.linspace(0, 1, 3), np.linspace(0, 1, 9), indexing="ij")
        bend, corner = r.uniform(-0.012, 0.012), r.uniform(0, 0.035) * (r.random() < 0.5); q = np.stack([(s - 0.5) * w, HIGH + i * 0.002 + abs(bend) * np.sin(t * PI) + corner * (s * t) ** 3, (t - 0.5) * l], -1)
        k = r.uniform(0.35, 0.8) * np.where((np.arange(9) % 2 == 1) & (np.arange(9) < 8) & (not label), 0.6, 1.0)[None, :, None] * np.ones((3, 9, 1))
        with b.at(x + r.normal(0, 0.18) * (i > 0), y, z + r.normal(0, 0.18) * (i > 0), r.uniform(0, 6.3)): flat(b, q, np.stack([s * w, t * l], -1), PAPER, k * (np.array(RED if r.random() < 0.6 else OCHRE) * 0.6 if label else PAPER.tint))


def glass(b, r, x, y, z, n=9, far=0.35):
    for _ in range(n):
        a, d, k = r.uniform(0, 6.3), abs(r.normal(0, far)), r.uniform(0.012, 0.06); px, pz = x + np.cos(a) * d, z + np.sin(a) * d; w = r.uniform(0, 6.3) + np.array([0, r.uniform(1.6, 2.4), r.uniform(3.4, 4.6)])
        e = np.stack([px + np.cos(w) * k * r.uniform(0.6, 1.3, 3), y + HIGH + r.uniform(0, 0.007, 3), pz + np.sin(w) * k * r.uniform(0.6, 1.3, 3)], -1); q = np.stack([np.stack([e[0], e[1]]), np.stack([e[2], e[2]])]); flat(b, q, q[..., ::2], GLASS)


def rope(b, r, x, y, z, mat=None, thick=None, long=None):
    """A length of it, dropped: some turns, and the end that ran off."""
    m, w = mat or c.ROPE.but(tint=c.ROPE.tint * r.uniform(0.45, 0.9)), thick or r.uniform(0.009, 0.016); n = int((long or r.uniform(1.6, 3.4)) / 0.13); a, bend, out, at = r.uniform(0, 6.3), r.choice((-1, 1)) * r.uniform(1.8, 3.2), [], np.array([x, z])
    for i in range(n):
        if mat is None or i % 9 == 0: bend = bend * 0.94 + r.normal(0, 0.32)
        a += bend * 0.13; at = at + 0.13 * np.array([np.cos(a), np.sin(a)])
        if not free(at[0], at[1], 0.06): a += PI * 0.6; at = np.array(out[-1])[[0, 2]] if out else np.array([x, z]); continue
        out.append((at[0], y + w * (0.8 + 1.1 * (i % 11 == 5)), at[1]))
    if len(out) > 3: b.tube(out, w, m, 5, step=None)


def hose(b, r, x, y, z): rope(b, r, x, y, z, CABLE, 0.017, 4.2)
def cable(b, r, x, y, z): rope(b, r, x, y, z, CABLE, 0.008, 3.0)


def slats(b, r, x, y, z):
    """A fish box that somebody stepped on."""
    for i in range(r.integers(2, 6)):
        with b.at(x + r.normal(0, 0.16), y + HIGH + 0.013 * (i % 3), z + r.normal(0, 0.16), r.uniform(0, 3.2), r.uniform(-0.03, 0.03), r.uniform(-0.05, 0.05)): l = r.uniform(0.12, 0.31); b.box(-l, l, 0, 0.013, -0.042, 0.042, SLAT.but(tint=SLAT.tint * r.uniform(0.35, 0.9)), faces="xXzZY", step=1, along="x")


def rag(b, r, x, y, z, mat=None):
    m = mat or CLOTH.but(tint=np.array([(0.5, 0.5, 0.46), (0.3, 0.36, 0.46), (0.5, 0.24, 0.18)][r.integers(3)])); s, t = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(-1, 1, 9), indexing="ij"); w = r.uniform(0.16, 0.26); k = r.uniform(0, 6.3, 6)
    h = 0.5 + 0.25 * np.sin(s * 4.2 + t * 2.0 + k[0]) + 0.2 * np.sin(t * 5.3 - s * 1.7 + k[1]) + 0.15 * np.sin(s * 8 + k[2]); edge = np.clip(1.15 - np.maximum(abs(s), abs(t)), 0.05, 1)
    q = np.stack([s * w * (1 + 0.16 * np.sin(t * 3 + k[3])), HIGH + 0.075 * h * np.sqrt(edge), t * w * 1.25 * (1 + 0.16 * np.sin(s * 3.5 + k[4]))], -1)
    with b.at(x, y, z, r.uniform(0, 6.3)): flat(b, q, np.stack([s * w, t * w], -1), m)


def oilskin(b, r, x, y, z): rag(b, r, x, y, z, OIL.but(tint=OIL.tint * r.uniform(0.5, 0.9)))


def net(b, r, x, y, z):
    """A piece of net with three corks on its line."""
    s, t = np.meshgrid(np.linspace(-1, 1, 10), np.linspace(-1, 1, 8), indexing="ij"); k = r.uniform(0, 6.3, 5); w = r.uniform(0.35, 0.55)
    q = np.stack([s * w * (1 + 0.2 * np.sin(t * 2.4 + k[0])), HIGH + 0.03 * (1 + np.sin(s * 5 + k[1]) * np.sin(t * 4 + k[2])) * np.clip(1.3 - np.hypot(s, t), 0.1, 1), t * w * 0.6 * (1 + 0.25 * np.sin(s * 2.7 + k[3]))], -1)
    with b.at(x, y, z, r.uniform(0, 6.3)):
        flat(b, q, np.stack([s * w, t * w], -1), c.NET); edge = q[:, -1] + (0, 0.012, 0.01); b.tube(edge, 0.008, c.ROPE, 4, step=None)
        for i in (1, 5, 8): b.lump(edge[i] + (0, 0.02, 0), (0.09, 0.07, 0.09), c.CORK, 7, 5, 0.03)


def hooks(b, r, x, y, z):
    for _ in range(r.integers(1, 4)):
        with b.at(x + r.normal(0, 0.14), y + HIGH + 0.006, z + r.normal(0, 0.14), r.uniform(0, 6.3), PI / 2): b.tube([(0, 0.18, 0), (0, 0.03, 0), (0.035, -0.03, 0), (0.05, -0.09, 0), (0.02, -0.13, 0), (-0.02, -0.095, 0)], 0.0065, c.STEEL, 5, step=None)


def tins(b, r, x, y, z):
    """Flattened tins and lids."""
    for _ in range(r.integers(2, 6)):
        a = r.uniform(0.03, 0.05)
        with b.at(x + r.normal(0, 0.2), y + HIGH, z + r.normal(0, 0.2), r.uniform(0, 6.3), r.uniform(-0.12, 0.12), r.uniform(-0.12, 0.12)): b.disc((0, 0.012, 0), (0, 1, 0), a, c.TIN, 9); b.turned([(a, 0), (a * 1.04, 0.012)], c.TIN, 9)
    if r.random() < 0.6: c.tin(b, x + r.normal(0, 0.15), y + 0.06, z + r.normal(0, 0.15), 0.052, 0.09, RED if r.random() < 0.6 else OCHRE, r.uniform(0, 6.3), PI / 2)


def bottle(b, r, x, y, z):
    m = Mat("stained", (0.1, 0.22, 0.12) if r.random() < 0.6 else (0.26, 0.15, 0.06), rough=0.1, scale=0.3, wet=1.0)
    with b.at(x, y + 0.037, z, r.uniform(0, 6.3), PI / 2): b.turned([(0.0, 0), (0.034, 0.002), (0.037, 0.02), (0.037, 0.16), (0.026, 0.2), (0.013, 0.23), (0.013, 0.28), (0.0, 0.281)], m, 10)


def head(b, r, x, y, z):
    """Heads of fish that missed the tub."""
    for _ in range(r.integers(1, 3)):
        with b.at(x + r.normal(0, 0.15), y + 0.045, z + r.normal(0, 0.15), r.uniform(0, 6.3), PI / 2, PI / 2 * r.choice((-1, 1))): c.a_fish(b, 0.7, plain=True, part="head", dim=0.7)


def weed(b, r, x, y, z, n=None):
    for _ in range(n or r.integers(3, 7)):
        a, l, k = r.uniform(0, 6.3), r.uniform(0.2, 0.6), r.normal(0, 0.5); u = np.linspace(0, 1, 6); w = r.uniform(0.012, 0.035) * np.sin(u * 2.6 + 0.5); qx, qz = x + r.normal(0, 0.12) + np.cumsum(np.cos(a + k * u)) * l / 6, z + r.normal(0, 0.12) + np.cumsum(np.sin(a + k * u)) * l / 6
        nx, nz, h = -np.sin(a + k * u) * w, np.cos(a + k * u) * w, y + 0.013 + 0.007 * np.sin(u * 9 + a); q = np.stack([np.stack([qx + nx, h, qz + nz], -1), np.stack([qx - nx, h, qz - nz], -1)], 1); flat(b, q, q[..., ::2], WEED)


def shells(b, r, x, y, z):
    for _ in range(r.integers(4, 9)): k = r.uniform(0.02, 0.05); b.lump((x + r.normal(0, 0.2), y + k * 0.2, z + r.normal(0, 0.2)), (k * 1.5, k * 0.7, k), SHELL.but(tint=(SHELL.tint if r.random() < 0.6 else np.array((0.22, 0.24, 0.34))) * r.uniform(0.5, 1)), 6, 4, 0.12)


def coal(b, r, x, y, z):
    for _ in range(r.integers(4, 11)): k = r.uniform(0.018, 0.05); b.lump((x + r.normal(0, 0.24), y + k * 0.3, z + r.normal(0, 0.24)), (k * 1.2, k * 0.8, k), c.COAL, 6, 4, 0.14)


def ice(b, r, x, y, z):
    for _ in range(r.integers(4, 9)): k = r.uniform(0.02, 0.07); b.lump((x + r.normal(0, 0.2), y + k * 0.25, z + r.normal(0, 0.2)), (k * 1.3, k * 0.7, k), c.ICE, 6, 4, 0.2)


def bolts(b, r, x, y, z):
    for _ in range(r.integers(4, 10)):
        px, pz = x + r.normal(0, 0.16), z + r.normal(0, 0.16)
        if r.random() < 0.6: b.stud((px, y + 0.002, pz), (0, 1, 0), r.uniform(0.009, 0.017), c.RUST, 0.9, 6)
        else: a = r.uniform(0, 6.3); b.tube([(px, y + 0.009, pz), (px + np.cos(a) * 0.06, y + 0.009, pz + np.sin(a) * 0.06)], 0.006, c.STEEL, 5, caps=True)


def spanner(b, r, x, y, z):
    with b.at(x, y + 0.012, z, r.uniform(0, 6.3)):
        b.beam((0, 0, -0.11), (0, 0, 0.11), 0.022, 0.009, c.STEEL, step=1, ends=True)
        for s in (-1, 1): t = np.linspace(0.6, 5.7, 7); b.tube([(np.sin(v) * 0.021, 0, s * (0.13 - np.cos(v) * 0.021)) for v in t], 0.0075, c.STEEL, 4, step=None)


def pipes(b, r, x, y, z):
    a = r.uniform(0, 6.3)
    for i in range(r.integers(1, 4)):
        l, w = r.uniform(0.25, 0.6), r.uniform(0.012, 0.024); v = a + r.normal(0, 0.25); px, pz = x + r.normal(0, 0.1), z + r.normal(0, 0.1); d = np.array([np.cos(v), 0, np.sin(v)]) * l; b.tube([np.array([px, y + w, pz]) - d, np.array([px, y + w, pz]) + d], w, c.RUST if i else c.STEEL, 7, caps=True, step=1)


def buoy(b, r, x, y, z): b.lump((x, y + 0.045, z), (0.12, 0.1, 0.12), Mat("rust", [(2, 0.8, 0.4), (0.9, 1.5, 1.4), (2, 1.6, 0.6)][r.integers(3)]), 9, 6, 0.02)


# ---------------------------------------------------------------- standing, in a box of the layout
def bucket(b, r, x, y, z, k=1.0):
    m = ZINC.but(tint=ZINC.tint * r.uniform(0.5, 0.95)) if r.random() < 0.7 else c.PAINT.but(tint=[(0.3, 0.75, 1.0), (1.4, 0.4, 0.3)][r.integers(2)])
    with b.at(x, y, z, r.uniform(0, 6.3), 0, 0, k):
        b.turned([(0.095, 0), (0.1, 0.012), (0.136, 0.26), (0.143, 0.265), (0.143, 0.275), (0.134, 0.275)], m, 16); b.turned([(0.132, 0.272), (0.1, 0.05)], m.but(tint=m.tint * 0.5), 16); b.disc((0, 0.06, 0), (0, 1, 0), 0.105, m.but(tint=m.tint * 0.3, wet=1.0), 16)
        t = np.linspace(0, PI, 9); low = r.random() < 0.7; b.tube([(np.cos(v) * 0.14, 0.255 + (0.03 if low else np.sin(v) * 0.15), np.sin(v) * (0.15 if low else 0.0)) for v in t], 0.004, c.STEEL, 5, step=None)


def label(b, r, w, h):
    """Paper on the long side of a box: a band of colour and what is written under it."""
    s, t = np.meshgrid(np.linspace(0, 1, 3), np.linspace(0, 1, 10), indexing="ij"); col = np.array(RED if r.random() < 0.6 else OCHRE) * 0.62; k = np.where(np.arange(10) % 2 == 0, 0.75, 0.42)[None, :, None] * np.ones((3, 10, 3)) * PAPER.tint; k[:, 6:] = col
    b.grid(np.stack([(s - 0.5) * w, (t - 0.5) * h, np.zeros_like(s)], -1), np.stack([s * w, t * h], -1), PAPER, tint=k)


def case(b, r, x, y, z, yaw, w=0.56, h=0.34, d=0.4):
    """A case for tins: boards, battens at the ends, the label of the house."""
    m = SLAT.but(tint=SLAT.tint * r.uniform(0.5, 1.0))
    with b.at(x, y, z, yaw):
        n = 3
        for i in range(n):
            lo, hi = 0.004 + i * h / n, (i + 1) * h / n - 0.004
            b.box(-w / 2, w / 2, lo, hi, -d / 2, d / 2, m.but(tint=m.tint * r.uniform(0.85, 1.12)), faces="zZ", step=0.6, along="x"); b.box(-w / 2, w / 2, lo, hi, -d / 2, d / 2, m, faces="xX", step=0.6, along="z")
        for i in range(3): b.box(-w / 2 - 0.004, w / 2 + 0.004, h - 0.002, h + 0.012, -d / 2 + i * d / 3 + 0.003, -d / 2 + (i + 1) * d / 3 - 0.003, m.but(tint=m.tint * r.uniform(0.85, 1.12)), faces="xXzZY", step=0.6, along="x")
        for sx in (-1, 1):
            for yy in (0.05, h - 0.09): b.box(*sorted((sx * w / 2, sx * (w / 2 + 0.016))), yy, yy + 0.05, -d / 2, d / 2, m.but(tint=m.tint * 0.8), faces="xXyYzZ", step=0.6, along="z")
        for s in (0, PI):
            with b.at(0, h * 0.5, 0, s), b.at(r.uniform(-0.03, 0.03), 0, d / 2 + 0.003, 0, 0, r.normal(0, 0.03)): label(b, r, 0.26, 0.2)


def pot(b, r, x, y, z, yaw):
    """For lobsters: slats below, hoops over them, net round it."""
    with b.at(x, y, z, yaw):
        b.box(-0.33, 0.33, 0, 0.03, -0.21, 0.21, SLAT.but(tint=(0.7, 0.62, 0.5)), faces="xXzZY", step=0.4, along="x"); t = np.linspace(0, PI, 9)
        for px in (-0.31, 0, 0.31): b.tube([(px, 0.03 + np.sin(v) * 0.3, np.cos(v) * 0.2) for v in t], 0.011, SLAT, 5, step=None)
        for v in (0.55, 1.57, 2.59): b.tube([(-0.33, 0.035 + np.sin(v) * 0.3, np.cos(v) * 0.2), (0.33, 0.035 + np.sin(v) * 0.3, np.cos(v) * 0.2)], 0.008, SLAT, 5, step=1)
        X, V = np.meshgrid(np.linspace(-0.31, 0.31, 14), np.linspace(0, PI, 13), indexing="ij")  # the net: strings one way and the other
        for i in range(0, 14, 1): b.tube([(X[i, 0], 0.03 + np.sin(v) * 0.292, np.cos(v) * 0.194) for v in np.linspace(0, PI, 7)], 0.003, c.NET, 3, step=None)
        for v in np.linspace(0.18, PI - 0.18, 9): b.tube([(-0.31, 0.03 + np.sin(v) * 0.292, np.cos(v) * 0.194), (0.31, 0.03 + np.sin(v) * 0.292, np.cos(v) * 0.194)], 0.003, c.NET, 3, step=1)


def pile(b, r, q, zone):
    """Fills a box of the layout with what belongs to the room."""
    x0, x1, z0, z1 = q["x0"], q["x1"], q["z0"], q["z1"]; along = x1 - x0 > z1 - z0; long, deep = (x1 - x0, z1 - z0) if along else (z1 - z0, x1 - x0); n = max(1, int(long / 0.66)); at = lambda i, off=0.0: ((x0 + (i + 0.5) * long / n, (z0 + z1) / 2 + off) if along else ((x0 + x1) / 2 + off, z0 + (i + 0.5) * long / n)); yaw = 0 if along else PI / 2
    for i in range(n):
        kind = (i + int(abs(x0) * 7 + abs(z0) * 3)) % 3; x, z = at(i)
        if kind == 0:
            for k in range(2 if q["y1"] > 0.65 else 1): case(b, r, x + r.uniform(-0.02, 0.02), k * 0.355, z + r.uniform(-0.02, 0.02), yaw + r.normal(0, 0.09))
            if r.random() < 0.6: bucket(b, r, x, (2 if q["y1"] > 0.65 else 1) * 0.355, z)
        elif kind == 1:
            for s in (-1, 1): bucket(b, r, x + (s * 0.15 if along else r.uniform(-0.05, 0.05)), 0, z + (r.uniform(-0.05, 0.05) if along else s * 0.15), r.uniform(0.9, 1.05))
        elif zone == "slipway":
            for k in range(2 if q["y1"] > 0.65 else 1): pot(b, r, x, k * 0.34, z, yaw + r.normal(0, 0.12))
        elif zone == "boiler":
            for k in range(5): a = r.uniform(0.02, 0.045); lean = r.uniform(0.05, 0.2); px, pz = (x + (k - 2) * 0.1, z0 + 0.12) if along else (x0 + 0.12, z + (k - 2) * 0.1); b.tube([(px, 0, pz + (0.3 if along else 0)), (px + lean * 0.3, r.uniform(1.0, 1.9), pz)], a, c.RUST if k % 2 else c.STEEL, 8, caps=True, step=0.6)
        else:
            assert q["y1"] >= 0.61, f"two crates do not fit into {q}"  # shots go by the box of the layout
            c.crate(b, x, 0, z, yaw + r.normal(0, 0.06)); c.crate(b, x, 0.305, z, yaw + r.normal(0, 0.12), fish=0)
            with b.at(x, 0.36, z): c.coil(b, 0, 0, 0, 0.13, 3)


# ---------------------------------------------------------------- at the walls and overhead
def peg(b, r, x, y, z, yaw):
    """A coil of rope on a peg of the wall. yaw: the way the wall looks, as in the game."""
    with b.at(x, y, z, yaw):
        b.tube([(0, 0, 0.0), (0, 0.012, -0.12)], 0.011, c.IRON, 6, caps=True, step=None); m = c.ROPE.but(tint=c.ROPE.tint * r.uniform(0.5, 0.9)); t = np.linspace(0, 4 * 2 * PI, 53); k = r.uniform(0.15, 0.2)
        b.tube([(np.sin(v) * k * (1 + 0.08 * np.sin(v * 0.31)), -k * 1.45 + np.cos(v) * k * 1.45, -0.035 - 0.012 * v / 3.2 - 0.01 * np.sin(v * 1.3)) for v in t], 0.011, m, 5, step=None)


def notices(b, r, x, y, z, yaw):
    for i in range(r.integers(2, 6)):
        w, h = r.choice((0.15, 0.21, 0.3)), r.uniform(0.18, 0.32)
        with b.at(x, y, z, yaw), b.at(r.uniform(-0.45, 0.45), r.uniform(-0.25, 0.25), -0.004 - i * 0.002, PI, 0, r.normal(0, 0.07)):
            s, t = np.meshgrid(np.linspace(0, 1, 3), np.linspace(0, 1, 10), indexing="ij"); k = np.where((np.arange(10) % 2 == 0) & (np.arange(10) < 9), 0.42, 0.72)[None, :, None] * np.ones((3, 10, 1)) * r.uniform(0.6, 1)
            b.grid(np.stack([(s - 0.5) * w, (t - 1) * h, 0.03 * (1 - t) ** 3 * r.uniform(0, 1.4) + 0 * s], -1), np.stack([s * w, t * h], -1), PAPER, tint=k * PAPER.tint)


def bundle(b, r, a, e, n=4, sag=0.3):
    """Cables from a to e, each sagging as it likes."""
    a, e = np.array(a, float), np.array(e, float); t = np.linspace(0, 1, max(6, int(np.linalg.norm(e - a) / 0.7))); side = np.cross(e - a, (0, 1, 0)); side /= np.linalg.norm(side)
    for i in range(n): s, w = sag * r.uniform(0.6, 1.5), r.uniform(0.007, 0.019); b.tube(a + (e - a) * t[:, None] + side * (i - n / 2) * 0.035 - np.array([0, 1, 0]) * (s * 4 * t * (1 - t))[:, None], w, CABLE if i % 3 else c.RUST, 5, step=None)


def loose(b, r, x, y, z, low):
    """A cable that came down: it hangs, and its copper sticks out."""
    t = np.linspace(0, 1, 10); k = r.uniform(0, 6.3); p = np.stack([x + 0.1 * np.sin(t * 5 + k) * t, y - (y - low) * t, z + 0.12 * np.sin(t * 3.7 + k * 2) * t], -1); b.tube(p, 0.009, CABLE, 5, step=None)
    for _ in range(4): b.tube([p[-1], p[-1] + r.normal(0, 0.02, 3) - (0, 0.05, 0)], 0.002, Mat("rust", (2.4, 1.2, 0.7), rough=0.5), 3, step=None)


def block(b, r, x, y, z, low):
    """A pulley on its rope, with a hook."""
    b.tube([(x - 0.03, y, z), (x - 0.045, low + 0.14, z)], 0.009, c.ROPE, 5, step=0.9); b.tube([(x + 0.03, y, z), (x + 0.045, low + 0.14, z)], 0.009, c.ROPE, 5, step=0.9)
    for s in (-1, 1): b.lump((x, low + 0.1, z + s * 0.032), (0.13, 0.22, 0.018), c.WOOD, 9, 5, 0.01)
    b.tube([(x, low + 0.12, z - 0.022), (x, low + 0.12, z + 0.022)], 0.05, c.STEEL, 10, step=1); b.tube([(x, low, z), (x, low - 0.07, z), (x + 0.05, low - 0.12, z), (x + 0.045, low - 0.18, z), (x, low - 0.2, z), (x - 0.04, low - 0.17, z)], 0.011, c.IRON, 6, step=None)


def floats(b, r, x, y, z, low):
    """A bunch of floats in what is left of a net."""
    b.tube([(x, y, z), (x, low + 0.55, z)], 0.01, c.ROPE, 5, step=0.9)
    for i in range(6): a = i * 2.4; k = r.uniform(0.2, 0.28); b.lump((x + np.cos(a) * 0.14, low + 0.1 + i * 0.075, z + np.sin(a) * 0.14), (k, k, k), Mat("rust", [(2, 0.8, 0.4), (0.9, 1.5, 1.4), (2, 1.6, 0.6)][i % 3]), 11, 8, 0.012)
    for i in range(9): a = i / 9 * 2 * PI; b.tube([(x + np.cos(a + v * 0.9) * np.sin(v * PI * 0.94 + 0.06) * 0.27, low + 0.56 - v * 0.6, z + np.sin(a + v * 0.9) * np.sin(v * PI * 0.94 + 0.06) * 0.27) for v in np.linspace(0, 1, 7)], 0.004, c.NET, 3, step=None)


# ---------------------------------------------------------------- who gets what
FLAT = {
    "packing": [(paper, 5), (tins, 4), (rope, 2), (slats, 3), (hooks, 2), (head, 2), (rag, 2), (bottle, 0.4), (weed, 1.5), (glass, 1.5), (hose, 1), (bolts, 1), (oilskin, 1)],
    "cold": [(ice, 4), (hooks, 3), (paper, 2), (rope, 2), (slats, 3), (head, 2), (rag, 2), (bolts, 1), (cable, 1), (bottle, 0.3)],
    "boiler": [(coal, 5), (bolts, 3), (rag, 3), (spanner, 2), (pipes, 2), (paper, 2), (glass, 1), (slats, 2), (cable, 2), (bottle, 1), (rope, 1)],
    "slipway": [(rope, 4), (weed, 4), (shells, 3), (net, 3), (slats, 2), (buoy, 2), (hooks, 1), (oilskin, 1), (tins, 1), (cable, 1), (bottle, 0.4), (glass, 1)],
}
FREE = {}


def free(x, z, r=0.0):
    """Is there bare floor at a place? The slip is not: the sea takes what lies there."""
    k = (float(x), float(z), r)
    if k not in FREE: FREE[k] = any(f["x0"] + r <= x <= f["x1"] - r and f["z0"] + r <= z <= f["z1"] - r for f in free.floors) and not any(q[0] - r < x < q[1] + r and q[2] - r < z < q[3] + r for q in free.full)
    return FREE[k]


def scatter(b, L):
    r = np.random.default_rng(7321); b.rng = r; S = L["SLIP"]
    free.floors = [f for f in L["FLOORS"] if f["y"] == 0 and not f["up"] and f["x1"] - f["x0"] > 0.5 and f["z1"] - f["z0"] > 0.5]; FREE.clear()
    side = lambda p, s: (p["at"][0] - (s["d"] if abs(np.sin(p["yaw"])) > 0.5 else s["w"]) / 2, p["at"][0] + (s["d"] if abs(np.sin(p["yaw"])) > 0.5 else s["w"]) / 2, p["at"][2] - (s["w"] if abs(np.sin(p["yaw"])) > 0.5 else s["d"]) / 2, p["at"][2] + (s["w"] if abs(np.sin(p["yaw"])) > 0.5 else s["d"]) / 2)
    free.full = [(q["x0"], q["x1"], q["z0"], q["z1"]) for q in L["PROPS"]] + [side(p, L["LOCKER"]) for p in L["PERKS"]] + [side(p, L["CRADLE"]) for p in L["CRATES"]] + [(s["x0"], s["x1"], s["z0"], s["z1"]) for s in L["STAIRS"].values()] + [(S["x0"], S["x1"], S["bottom"], S["top"])]
    things = [(q["look"], (q["x0"] + q["x1"]) / 2, (q["z0"] + q["z1"]) / 2, (q["x0"], q["x1"], q["z0"], q["z1"])) for q in L["PROPS"]]
    add = lambda kind, x, z: things.append((kind, x, z, (x, x, z, z)))
    zone = lambda x, z: next(q["id"] for q in L["ZONES"] for a in q["rects"] if a[0] <= x <= a[1] and a[2] <= z <= a[3])
    for q in L["PROPS"]:
        if q["look"] == "things":
            with b.room(zone(q["x0"], q["z0"])): pile(b, r, q, b.zone)
    # Glass and weed under every window: that is where they come in.
    for w in L["WINDOWS"]:
        if w.get("open"): continue
        x, z = w["at"][0], w["at"][2]; nx, nz = np.sin(w["yaw"]) * -1, np.cos(w["yaw"]) * -1; inward = -1 if zone_or(L, x + nx * 0.6, z + nz * 0.6) is None else 1; nx, nz = nx * inward, nz * inward
        with b.room(w["zone"]):
            glass(b, r, x + nx * 0.8, 0, z + nz * 0.8, 34, 0.5); weed(b, r, x + nx * 1.0, 0, z + nz * 1.0, 9); slats(b, r, x + nx * 0.9 + 0.3, 0, z + nz * 0.9); add("glass", x + nx * 0.8, z + nz * 0.8); add("weed", x + nx, z + nz); add("slats", x + nx * 0.9, z + nz * 0.9)
    # Pegs with rope, notices, and what hangs from the roof.
    N, SO, W, E = 0.0, PI, PI / 2, -PI / 2  # the way a wall looks
    for room, x, y, z, yaw in (("packing", -21.98, 1.75, -4.2, E), ("packing", -21.98, 1.75, -3.5, E), ("packing", -14.7, 1.7, -16.97, SO), ("packing", 1.98, 1.75, -6.9, W), ("packing", 1.98, 1.75, -14.5, W), ("cold", -21.96, 1.7, 5.9, E), ("cold", -4.04, 1.75, 8.4, W), ("boiler", 11.6, 1.8, 17.37, N), ("boiler", 19.3, 1.9, 17.37, N), ("boiler", 11, 1.8, 5.43, SO), ("boiler", -3.57, 1.75, 7.3, E),
                               ("slipway", 2.43, 1.75, -14.2, E), ("slipway", 2.43, 1.75, -13.5, E), ("slipway", 22.37, 1.75, -12.3, W), ("slipway", 22.37, 1.75, -6.4, W), ("slipway", 22.37, 1.75, 1.9, W), ("slipway", 18.6, 1.75, 4.97, N), ("slipway", 14.2, 1.8, 4.97, N)):
        with b.room(room): peg(b, r, x, y, z, yaw); add("peg", x, z)
    for room, x, y, z, yaw in (("packing", -11.2, 1.7, 0.985, N), ("packing", -4.9, 1.65, 0.985, N), ("packing", 1.985, 1.7, -0.95, W), ("packing", 1.985, 1.7, -4.75, W), ("packing", -21.985, 1.75, -9.4, E), ("cold", -13.6, 1.7, 1.42, SO), ("boiler", -3.585, 1.75, 5.9, E), ("boiler", 5.3, 1.7, 17.385, N), ("boiler", 13, 1.75, 5.415, SO), ("slipway", 2.415, 1.7, -0.6, E), ("slipway", 13.4, 1.7, 4.985, N), ("slipway", 19.9, 1.7, 4.985, N), ("slipway", 15.4, 1.7, -16.985, SO)):
        with b.room(room): notices(b, r, x, y, z, yaw); add("notices", x, z)
    with b.room("packing"):
        for x0, x1 in ((-20.6, -14.75), (-14.75, -8.6), (-8.6, -1.2)):
            for z in (-14.6, -10.6, -6.1, -1.4): bundle(b, r, (x0, 4.93, z), (x1, 4.93, z), r.integers(2, 6), r.uniform(0.2, 0.55)); add("cables", (x0 + x1) / 2, z); add("cables", x0, z)
        for x, z, low in ((-14.75, -10.6, 2.6), (-8.6, -1.4, 2.5), (-1.2, -6.1, 2.3)): loose(b, r, x, 4.93, z, low); add("loose", x, z)
        for x, z in ((-20.6, -6.3), (-8.6, -14.4), (-1.2, -10.4), (-14.75, -1.6)): block(b, r, x, 4.93, z, 2.75); add("block", x, z)
        floats(b, r, -1.2, 4.93, -14.3, 2.6); add("floats", -1.2, -14.3); floats(b, r, -20.6, 4.93, -10.2, 2.6); add("floats", -20.6, -10.2)
    with b.room("cold"):
        for z in (3.0, 9.0, 16.0): bundle(b, r, (-21.8, 3.3, z), (-13.2, 3.3, z + 0.3), 3, 0.14); bundle(b, r, (-13.2, 3.3, z + 0.3), (-4.2, 3.3, z), 3, 0.12); add("cables", -17.5, z); add("cables", -8.7, z); add("cables", -13.2, z)
        for x, z, low in ((-17.1, 9.4, 2.35), (-6.2, 9.2, 2.3)): loose(b, r, x, 3.35, z, low); add("loose", x, z)
    with b.room("boiler"):
        for x0, x1 in ((-3.4, 3), (3, 10.6), (10.6, 16.6), (16.6, 22.2)):
            for z in (6.6, 15.9): bundle(b, r, (x0, 5.6, z), (x1, 5.6, z), 4, r.uniform(0.3, 0.7)); add("cables", (x0 + x1) / 2, z); add("cables", x0, z)
        for x, z, low in ((3, 15.9, 2.5), (16.6, 15.9, 2.6), (10.6, 6.6, 2.4)): loose(b, r, x, 5.6, z, low); add("loose", x, z)
        for x, z in ((4.6, 13.3), (10.65, 15.4), (15.9, 13.9)): block(b, r, x, 6.9, z, 2.8); add("block", x, z)
    with b.room("slipway"):
        for z0, z1 in ((-14.6, -6.6), (-6.6, 2.4)):
            for x in (3.4, 14.9, 21.2): bundle(b, r, (x, 6.8, z0), (x, 6.8, z1), 4, r.uniform(0.4, 0.9)); add("cables", x, (z0 + z1) / 2); add("cables", x, z1)
        for x, z, low in ((4.6, -6.6, 2.5), (14.6, -14.6, 2.4), (19.6, 2.4, 2.6), (7.4, 2.4, 3.4)): loose(b, r, x, 6.85, z, low); add("loose", x, z)
        for x, z in ((5.2, -14.6), (14.9, -6.6), (13, 2.4), (19.9, -14.6)): block(b, r, x, 6.85, z, 2.7); add("block", x, z)
        for x, z in ((4.0, -14.6), (21, -6.6), (16.4, 2.4)): floats(b, r, x, 6.85, z, 2.55); add("floats", x, z)
    # The floor: until there are enough different things round every place where somebody can stand.
    X, Z = np.meshgrid(np.arange(-21.75, 22.4, 0.75), np.arange(-16.75, 17.4, 0.75), indexing="ij"); spots = [(x, z) for x, z in zip(X.ravel(), Z.ravel()) if free(round(x, 2), round(z, 2), 0.3)]; r.shuffle(spots)
    near = lambda x, z, far=3.0: {t[0] for t in things if np.hypot(max(t[3][0] - x, 0, x - t[3][1]), max(t[3][2] - z, 0, z - t[3][3])) < far and (zone_or(L, t[1], t[2]) or "") == (zone_or(L, x, z) or "")}
    for x, z in spots:
        room = zone(x, z); kinds, weight = zip(*FLAT[room]); weight = np.array(weight) / sum(weight)
        for _ in range(40):
            had = near(x, z); close = near(x, z, 1.5) & {k.__name__ for k in kinds}
            if len(had) >= 9 and len(close) >= 2: break
            a, d = r.uniform(0, 6.3), r.uniform(0.1, 1.4); px, pz = x + np.cos(a) * d, z + np.sin(a) * d; kind = kinds[r.choice(len(kinds), p=weight)]
            if kind.__name__ in close or zone_or(L, px, pz) != room or not free(round(px, 2), round(pz, 2), 0.22): continue
            with b.room(room): kind(b, r, px, 0, pz)
            add(kind.__name__, px, pz)
    # On the gantry and its landings, at the rails.
    for x, z, room in ((3.0, 9.0, "boiler"), (6.2, 8.5, "boiler"), (9.6, 9.7, "boiler"), (12.5, 8.5, "boiler"), (15.6, 9.7, "boiler"), (18.8, 8.5, "boiler"), (21.8, 9.5, "boiler"), (4.3, 6.6, "boiler"), (2.8, 3.6, "slipway"), (5.6, 4.7, "slipway")):
        with b.room(room):
            for kind in r.permutation(np.array([bolts, rag, spanner, paper, pipes, bottle, coal], object))[:3]: kind(b, r, x + r.uniform(-0.3, 0.3), L["DECK"], z + r.uniform(-0.12, 0.12)) if kind is not pipes else pipes(b, r, x, L["DECK"], z)
    few = sorted((len(near(x, z)), round(float(x), 2), round(float(z), 2)) for x, z in spots); print(f"things within 3 m: at least {few[0]}, in the middle {few[len(few) // 2][0]}, {len(things)} in all")
    return [[t[0], *(round(float(v), 2) for v in t[3])] for t in things]


def zone_or(L, x, z): return next((q["id"] for q in L["ZONES"] for a in q["rects"] if a[0] <= x <= a[1] and a[2] <= z <= a[3]), None)
