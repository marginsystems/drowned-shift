"""The cannery, drawn round what src/world/layout.ts says is solid. Every room is a function; furniture stands inside its box in the layout."""

import numpy as np

from mesh import METRES, Builder, Mat

PI = np.pi
FLOOR, WALL, CEILING, THING, FAR = 26, 18, 7, 16, 5  # texels a metre

# The scans are yellow with age. The tints take that out again, so that the colour of a room is that of its lamps.
TILE = Mat("tiles", (0.54, 0.655, 0.75), rough=0.9)
PLASTER = Mat("painted-brick", (0.47, 0.67, 1.12))
BRICK = Mat("brick", (0.85, 0.85, 0.9))
SOOT = Mat("brick", (0.55, 0.5, 0.48))
NIGHT = Mat("brick", (0.27, 0.27, 0.3), wet=1.0)  # the walls outside: black with rain, so that the light in the windows counts
TILE_FLOOR = Mat("tile-floor", (1.35, 1.35, 1.3), wet=0.85)
CONCRETE = Mat("concrete", (1.25, 1.3, 1.4), wet=0.55)
YARD = Mat("concrete", (1.1, 1.15, 1.25), wet=0.8)
INSULATED = Mat("enamel", (0.39, 0.4, 0.36), frost=0.7)
RIME = Mat("stained", (1.0, 1.1, 1.2), frost=1.0)
ICE_FLOOR = Mat("concrete", (0.95, 1.35, 1.75), wet=0.6, frost=0.5)
STAINED = Mat("stained", (0.62, 0.62, 0.6))
SLIME = Mat("slime", (1.0, 1.0, 1.2), wet=1.0)
SHEET = Mat("corrugated", (0.62, 0.68, 0.72))
ROOF = Mat("corrugated", (0.5, 0.52, 0.54))
PLANKS = Mat("planks", (1.25, 1.2, 1.15), wet=0.6)
WOOD = Mat("wood", (1.5, 1.35, 1.15))
CRATE = Mat("wood", (1.9, 1.5, 1.05), scale=0.6)
STEEL = Mat("stained", (0.75, 0.82, 0.86), rough=0.45, scale=0.7)
TOP = STEEL.but(tint=(0.45, 0.49, 0.52))  # of the tables. Right under a lamp paler steel flashes with every kick of a gun: tools/flashes.mjs
IRON = Mat("flaking", (0.8, 0.8, 0.85))
DARK = Mat("flaking", (0.42, 0.42, 0.45))
RUST = Mat("rust", (0.9, 0.9, 0.9))
PAINT = Mat("painted", (1.2, 1.2, 1.2))
ENAMEL = Mat("enamel", (0.075, 0.12, 0.075))  # the shader tints the coat alone: where it is chipped off, there is steel and rust
PLATE = Mat("plate", (1.1, 1.1, 1.15))
TREAD = Mat("tread", (1.7, 1.9, 2.0))
ROCK = Mat("rock", (0.95, 1.0, 1.1), wet=0.8)
COAL = Mat("rock", (0.24, 0.24, 0.27), rough=0.7, scale=0.5)
SACK = Mat("sacking", (0.62, 0.55, 0.42), scale=1.6)
ODD = (-15, 4.2)  # the rack with one that is no fish: the middle of it, and where it begins
SHIFT = (-7.4, 11)  # the rack with no fish at all
TIN = Mat("corrugated", (0.95, 1.05, 1.1), rough=0.6, scale=0.16)
CAST = Mat("flaking", (0.55, 0.5, 0.48), rough=0.9)  # the wheels of the winch
RUBBER = Mat("flaking", (0.22, 0.22, 0.24), rough=0.9)
ROPE = Mat("wood", (1.9, 1.7, 1.2), scale=0.3)
NET = Mat("sacking", (0.24, 0.42, 0.42), scale=3.2, wet=0.5)
CORK = Mat("rust", (1.6, 1.1, 0.9))
SKIN = Mat("stained", (0.9, 1.0, 1.05), rough=0.42, scale=0.5, wet=0.4)
ICE = Mat("ice", (0.85, 1.05, 1.15), rough=0.6, frost=0.2)


def build(L):
    b = Builder()
    shell(b, L)
    doors(b, L)
    packing(b, L)
    cold(b, L)
    boiler(b, L)
    slipway(b, L)
    rails(b, L)
    outside(b, L)
    above(b, L)
    lamps(b, L)
    left(b, L)
    import litter
    b.things = litter.scatter(b, L)
    return b


# ---------------------------------------------------------------- walls, floors, roofs, holes
def holes(L, axis, mid):
    """What is cut out of the wall that runs along `axis` with its middle at `mid`: (a0, a1, y0, y1, kind)."""
    out = []
    i, j = (0, 2) if axis == "x" else (2, 0)
    for w in L["WINDOWS"]:
        if not w.get("open") and abs(w["at"][j] - mid) < 0.5 and (abs(np.sin(w["yaw"])) < 0.5) == (axis == "x"):
            out.append((w["at"][i] - w["width"] / 2, w["at"][i] + w["width"] / 2, L["WINDOW"]["sill"], L["WINDOW"]["top"], "window"))
    for d in L["DOORS"]:
        if d["axis"] == axis and abs(d["at"][j] - mid) < 0.5:
            out.append((d["at"][i] - d["w"] / 2, d["at"][i] + d["w"] / 2, d["at"][1], d["at"][1] + d["h"], "door"))
    for h in L["HIGH"]:
        if h["axis"] == axis and abs(h["wall"] - mid) < 0.5:
            out.append((h["at"] - h["w"] / 2, h["at"] + h["w"] / 2, h["y0"], h["y1"], "high"))
    if axis == "x" and abs(mid + 17.2) < 0.1:
        out.append((L["SLIP"]["x0"], L["SLIP"]["x1"], -3.2, L["SLIP"]["mouth"], "mouth"))
    return out


def face(b, L, axis, at, mid, side, a0, a1, bands, density=WALL):
    """One side of a wall. bands: (y0, y1, mat) from the floor up."""
    cut = [h for h in holes(L, axis, mid) if h[1] > a0 and h[0] < a1]
    aa = sorted({a0, a1, *(max(a0, min(a1, v)) for h in cut for v in h[:2])})
    for y0, y1, mat in bands:
        yy = sorted({y0, y1, *(max(y0, min(y1, v)) for h in cut for v in h[2:4])})
        for p, q in zip(aa, aa[1:]):
            # Join cells above one another where nothing is between them.
            run = None
            for r, s in zip(yy, yy[1:]):
                free = not any(h[0] < (p + q) / 2 < h[1] and h[2] < (r + s) / 2 < h[3] for h in cut)
                if free:
                    run = (run[0], s) if run else (r, s)
                if run and (not free or s == yy[-1]):
                    wall_rect(b, axis, at, side, p, q, run[0], run[1], mat, density)
                    run = None


def wall_rect(b, axis, at, side, a0, a1, y0, y1, mat, density=WALL, lit="map"):
    up, w = (0, y1 - y0, 0), a1 - a0
    if axis == "x":
        return b.rect((a0, y0, at), (w, 0, 0), up, mat, density=density, lit=lit) if side > 0 else b.rect((a1, y0, at), (-w, 0, 0), up, mat, density=density, lit=lit)
    return b.rect((at, y0, a1), (0, 0, -w), up, mat, density=density, lit=lit) if side > 0 else b.rect((at, y0, a0), (0, 0, w), up, mat, density=density, lit=lit)


def reveal(b, axis, hole, n0, n1, mat, density=WALL, sill=None):
    """The inside of a hole between depth n0 and n1 across the wall."""
    a0, a1, y0, y1 = hole[:4]
    d = n1 - n0
    if axis == "x":
        b.rect((a0, y0, n1), (0, 0, -d), (0, y1 - y0, 0), mat, density=density)
        b.rect((a1, y0, n0), (0, 0, d), (0, y1 - y0, 0), mat, density=density)
        b.rect((a0, y0, n1), (a1 - a0, 0, 0), (0, 0, -d), sill or mat, density=density)
        b.rect((a0, y1, n0), (a1 - a0, 0, 0), (0, 0, d), mat, density=density)
    else:
        b.rect((n0, y0, a0), (d, 0, 0), (0, y1 - y0, 0), mat, density=density)
        b.rect((n1, y0, a1), (-d, 0, 0), (0, y1 - y0, 0), mat, density=density)
        b.rect((n0, y0, a1), (d, 0, 0), (0, 0, a0 - a1), sill or mat, density=density)
        b.rect((n0, y1, a0), (d, 0, 0), (0, 0, a1 - a0), mat, density=density)


def across(axis, a, y, n):
    return (a, y, n) if axis == "x" else (n, y, a)


CLEAR = (0.0, 0.0, 0.0)  # In the room "glass" the tint says something else: red is a broken edge that catches the light, green is dirt. Both from 0 to 2: build.py stores the half, and the shader of the glass reads that as 0 to 1.


def splinter(g, l, r, tip):
    """The outline of a splinter that still sits in its frame, from one end of the side in the frame to the other: r to both sides of the middle, l long."""
    def broken(a, c, bend):  # a corner somewhere along a side, a little out or in
        a, c = np.array(a, float), np.array(c, float); d = c - a
        return a + d * g.uniform(0.3, 0.7) + np.array([-d[1], d[0]]) * bend
    low, high, top = (-r, 0.0), (r, 0.0), (tip, l)
    line = [low, broken(low, top, g.uniform(-0.07, 0.16)), top, broken(top, high, g.uniform(-0.07, 0.16)), high]
    if g.random() < 0.4: del line[1 if g.random() < 0.5 else 3]
    return np.array(line, float)


def meet(p, q):
    """Whether two outlines in one plane lie over each other. Two that stand side by side on one edge do not."""
    turn = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    sides = lambda k: list(zip(k, np.roll(k, -1, axis=0)))
    if any(turn(a, b, c) * turn(a, b, d) < 0 and turn(c, d, a) * turn(c, d, b) < 0 for a, b in sides(p) for c, d in sides(q)): return True
    inside = lambda v, k: sum((a[1] > v[1]) != (b[1] > v[1]) and v[0] < (b[0] - a[0]) * (v[1] - a[1]) / (b[1] - a[1]) + a[0] for a, b in sides(k)) % 2 == 1
    return any(inside(v, q) for v in p[1:-1]) or any(inside(v, p) for v in q[1:-1])  # no sides cross, so if one is in the other, all of it is. The two ends are on the frame, where both begin


def shard(b, g, where, line, l):
    """A splinter of glass from its outline. Like the panes it is see-through and not in the bake. Its broken sides have a bright rim, and it is dirty where the putty was."""
    k = len(line); mid = line[[0, len(line) // 2, -1]].mean(0) * 0.5 + line.mean(0) * 0.5
    # The rim runs along the inside of the broken sides, 4 to 8 mm wide at the corners, and fades to the inside and to the frame. Each side has its own slant, so one is bright and the next is not. The side in the frame has none.
    inner = []
    for i, v in enumerate(line):
        d = np.array([1, 0]) if i == 0 else np.array([-1, 0]) if i == k - 1 else (mid - v) / np.linalg.norm(mid - v)
        inner.append(v + d * g.uniform(0.004, 0.008))
    inner = np.array(inner)
    p, tint, tris = [], [], []
    for i in range(k - 1):
        o, bright = len(p), g.uniform(0.35, 1) if g.random() < 0.7 else g.uniform(0.1, 0.3)
        p += [line[i], line[i + 1], inner[i + 1], inner[i]]; ends = [0.1 if j in (0, k - 1) else 1 for j in (i, i + 1)]; tint += [(2 * bright * e * q, 0, 0) for e, q in zip(ends + ends[::-1], (1, 1, 0.25, 0.25))]; tris += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    o = len(p); face = [*inner, mid]; p += face; tint += [(0, 2 * (1 - 0.75 * min(1, max(0, v[1]) / l)), 0) for v in face]; tris += [(o + k, o + i, o + (i + 1) % k) for i in range(k)]  # from the middle: a corner may go in
    p = np.array([where(*v) for v in p], float)[:, None]; tint = np.array(tint, float)[:, None]
    t = np.array(tris); m = np.cross(p[t[0, 1], 0] - p[t[0, 0], 0], p[t[0, 2], 0] - p[t[0, 0], 0]); m /= np.linalg.norm(m)
    with b.room("glass"):
        for turned, normal in ((t, m), (t[:, ::-1], -m)):
            b.grid(p, np.zeros((len(p), 1, 2)), Mat("stained"), normal=np.broadcast_to(normal, p.shape), tint=tint, tris=turned)


def window(b, L, axis, mid, inner, hole):
    """A steel frame that has lost its glass, and a stone sill. inner: +1 when the room is on the high side of the wall."""
    a0, a1, y0, y1 = hole[:4]
    reveal(b, axis, hole, mid - 0.2, mid + 0.2, STAINED, 20)
    n = mid - inner * 0.1
    bar = lambda p, q, w=0.045, h=0.05: b.beam(across(axis, p[0], p[1], n), across(axis, q[0], q[1], n), w, h, DARK, step=0.5)
    bar((a0, y0 + 0.03), (a1, y0 + 0.03)); bar((a0, y1 - 0.03), (a1, y1 - 0.03))
    bar((a0 + 0.03, y0), (a0 + 0.03, y1)); bar((a1 - 0.03, y0), (a1 - 0.03, y1))
    # What is left of the glazing bars, bent where they came through.
    rng, w, h = b.rng, a1 - a0, y1 - y0
    for k in (1, 2, 3):
        a = a0 + w * k / 4
        l = rng.uniform(0.12, 0.3)
        b.tube([across(axis, a, y1 - 0.05, n), across(axis, a, y1 - l, n), across(axis, a + rng.uniform(-0.09, 0.09), y1 - l - 0.14, n + inner * rng.uniform(-0.02, 0.14))], 0.011, DARK, 5, step=None)
        l = rng.uniform(0.03, 0.14)
        b.tube([across(axis, a, y0 + 0.05, n), across(axis, a, y0 + l + 0.03, n), across(axis, a + rng.uniform(-0.05, 0.05), y0 + l + 0.09, n + inner * rng.uniform(0, 0.1))], 0.011, DARK, 5, step=None)
    # Shards along the edge. One sees through them, so none may lie over another.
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
        for size in (1, 0.8, 0.6, 0.45):  # smaller until there is room for it
            g = np.random.default_rng([int(abs(v) * 1e4) for v in (*across(axis, a, y0, n), turn)])  # numbers of its own: b.rng places everything that comes after the windows
            line = splinter(g, l * size, r * size, tip * size); here = np.array([place(v) for v in line])
            if any(meet(here, o) for o in taken): continue
            taken.append(here); shard(b, g, lambda u, v: across(axis, *place((u, v)), n), line, l * size); break
    # Sill.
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
    # Panes. Some are gone. They are a mesh of their own, and not in the bake.
    with b.room("glass"):
        for i in range(cols):
            for j in range(rows):
                if b.rng.random() < 0.2:
                    continue
                p, q = a0 + w * i / cols, a0 + w * (i + 1) / cols
                b.rng.random()  # a tint, before the glass read it: everything after this keeps its place
                wall_rect(b, axis, n + inner * 0.01, inner, p, q, y0 + h * j / rows, y0 + h * (j + 1) / rows, Mat("stained", CLEAR), lit="vertex")


def shell(b, L):
    P = lambda top, low=TILE, high=PLASTER, h=2.2: [(0, h, low), (h, top, high)]
    with b.room("packing"):
        bands = P(5.6)
        face(b, L, "x", -17, -17.2, 1, -22, 2, bands); face(b, L, "z", -22, -22.2, 1, -17, 1, bands)
        face(b, L, "x", 1, 1.2, -1, -22, 2, bands); face(b, L, "z", 2, 2.2, -1, -17, 1, bands)
        floor(b, -22, 2, -17, 1, TILE_FLOOR, worn(L, "packing"))
        b.rect((-22, 5.6, -17), (24, 0, 0), (0, 0, 18), ROOF, density=CEILING)
        for h in holes(L, "x", -17.2):
            if h[1] < 2 and h[4] == "window": window(b, L, "x", -17.2, 1, h)
            if h[1] < 2 and h[4] == "high": high_window(b, L, "x", -17.2, 1, h)
        # The rail along the top of the tiles.
        for axis, at, side, a0, a1, mid in (("x", -17, 1, -22, 2, -17.2), ("z", -22, 1, -17, 1, -22.2), ("x", 1, -1, -22, 2, 1.2), ("z", 2, -1, -17, 1, 2.2)):
            trim(b, L, axis, at, mid, side, a0, a1, 2.2, 0.05, 0.03, DARK)
            trim(b, L, axis, at, mid, side, a0, a1, 0.05, 0.1, 0.02, DARK)
    with b.room("cold"):
        bands = [(0, 3.4, INSULATED)]
        face(b, L, "x", 1.4, 1.2, 1, -22, -4, bands); face(b, L, "z", -22, -22.2, 1, 1.4, 17.4, bands)
        face(b, L, "x", 17.4, 17.6, -1, -22, -4, bands); face(b, L, "z", -4, -3.8, -1, 1.4, 17.4, bands)
        floor(b, -22, -4, 1.4, 17.4, ICE_FLOOR, worn(L, "cold"))
        b.rect((-22, 3.4, 1.4), (18, 0, 0), (0, 0, 16), RIME, density=CEILING)
        for axis, mid, inner in (("z", -22.2, 1), ("x", 17.6, -1)):
            for h in holes(L, axis, mid):
                if h[4] == "window" and (axis == "z" or h[0] < -4): window(b, L, axis, mid, inner, h)
        for axis, at, side, a0, a1, mid in (("x", 1.4, 1, -22, -4, 1.2), ("z", -22, 1, 1.4, 17.4, -22.2), ("x", 17.4, -1, -22, -4, 17.6), ("z", -4, -1, 1.4, 17.4, -3.8)):
            for y in (0.12, 1.15):
                trim(b, L, axis, at, mid, side, a0, a1, y, 0.09, 0.03, WOOD)
    with b.room("boiler"):
        bands = [(0, 7.5, SOOT)]
        face(b, L, "z", -3.6, -3.8, 1, 1.4, 17.4, bands); face(b, L, "x", 1.4, 1.2, 1, -3.6, 2, bands)
        face(b, L, "z", 2, 2.2, -1, 1.4, 5.4, bands); face(b, L, "x", 5.4, 5.2, 1, 2, 22.4, bands)
        face(b, L, "z", 22.4, 22.6, -1, 5.4, 17.4, bands); face(b, L, "x", 17.4, 17.6, -1, -3.6, 22.4, bands)
        floor(b, -3.6, 22.4, 5.4, 17.4, CONCRETE, worn(L, "boiler")); b.rect((-3.6, 0, 5.4), (5.6, 0, 0), (0, 0, -4), CONCRETE, density=FLOOR)
        b.rect((-3.6, 7.5, 5.4), (26, 0, 0), (0, 0, 12), ROOF, density=CEILING); b.rect((-3.6, 7.5, 1.4), (5.6, 0, 0), (0, 0, 4), ROOF, density=CEILING)
        for h in holes(L, "x", 17.6):
            if h[0] > -4 and h[4] == "window": window(b, L, "x", 17.6, -1, h)
            if h[0] > -4 and h[4] == "high": high_window(b, L, "x", 17.6, -1, h)
    with b.room("slipway"):
        bands = [(0, 1.2, STAINED), (1.2, 7.5, SHEET)]
        face(b, L, "z", 2.4, 2.2, 1, -17, 5, bands); face(b, L, "x", 5, 5.2, -1, 2.4, 22.4, bands)
        face(b, L, "z", 22.4, 22.6, -1, -17, 5, bands); face(b, L, "x", -17, -17.2, 1, 2.4, 22.4, bands)
        S = L["SLIP"]
        floor(b, 2.4, 22.4, -5, 5, YARD, worn(L, "slipway"))
        for x0, x1 in ((2.4, S["x0"]), (S["x1"], 22.4)):
            b.rect((x0, 0, -5), (x1 - x0, 0, 0), (0, 0, -12), PLANKS, density=FLOOR)
        drop = 3.2 / 19
        b.rect((S["x0"], 0, -5), (7, 0, 0), (0, -12 * drop, -12), SLIME, density=FLOOR)
        # The sides of the slip, down to its floor.
        for x, s in ((S["x0"], 1), (S["x1"], -1)):
            p = np.array([[(x, -0.02, -5), (x, 0, -5)], [(x, -12 * drop - 0.02, -17), (x, 0, -17)]], float)
            uv = np.array([[(0, 0), (0, 0.02)], [(12, 0), (12, 2.04)]], float)
            if s < 0: p, uv = p[::-1], uv[::-1]
            b.grid(p, uv, SLIME, "map", FLOOR * 0.6, normal=np.broadcast_to((s, 0, 0), (2, 2, 3)))
        b.rect((2.4, 7.5, -17), (20, 0, 0), (0, 0, 22), ROOF, density=CEILING)
        for axis, mid, inner in (("z", 22.6, -1), ("x", -17.2, 1)):
            for h in holes(L, axis, mid):
                if axis == "x" and h[0] < 2: continue
                if h[4] == "window": window(b, L, axis, mid, inner, h)
                if h[4] == "high": high_window(b, L, axis, mid, inner, h)
                if h[4] == "mouth": reveal(b, axis, (h[0], h[1], -2.03, h[3]), mid - 0.2, mid + 0.2, STAINED, 12)
        for axis, at, side, a0, a1, mid in (("z", 2.4, 1, -17, 5, 2.2), ("x", 5, -1, 2.4, 22.4, 5.2), ("z", 22.4, -1, -17, 5, 22.6), ("x", -17, 1, 2.4, 22.4, -17.2)):
            trim(b, L, axis, at, mid, side, a0, a1, 1.2, 0.08, 0.05, STAINED)
            for y in (2.9, 4.45): trim(b, L, axis, at, mid, side, a0, a1, y, 0.12, 0.08, DARK)


def trim(b, L, axis, at, mid, side, a0, a1, y, h, d, mat):
    """A strip along a wall that stops at the holes."""
    cut = sorted((c[0] - 0.06, c[1] + 0.06) for c in holes(L, axis, mid) if c[2] < y + h / 2 and c[3] > y - h / 2)
    a = a0
    for p, q in [*cut, (a1, a1)]:
        if q <= a0 or p >= a1 + 1e-6: continue
        if p - a > 0.05:
            lo, hi = sorted((at, at + side * d))
            if axis == "x": b.box(a, p, y - h / 2, y + h / 2, lo, hi, mat, "yY" + ("Z" if side > 0 else "z"), step=0.8, along="x" if mat is WOOD else None)
            else: b.box(lo, hi, y - h / 2, y + h / 2, a, p, mat, "yY" + ("X" if side > 0 else "x"), step=0.8, along="z" if mat is WOOD else None)
        a = max(a, q)


# ---------------------------------------------------------------- doors
def doors(b, L):
    for d in L["DOORS"]:
        axis, mid = d["axis"], d["at"][2 if d["axis"] == "x" else 0]
        a, y0 = d["at"][0 if axis == "x" else 2], d["at"][1]
        w, h = d["w"], d["h"]
        hole = (a - w / 2, a + w / 2, y0, y0 + h)
        zones = {"freezer-door": ("packing", "cold"), "dock-shutter": ("packing", "slipway"), "boiler-shutter": ("cold", "boiler"), "net-gate": ("slipway", "boiler")}[d["id"]]
        for zone, side in zip(zones, (-1, 1)):
            with b.room(zone):
                lo, hi = sorted((mid, mid + side * 0.2))
                reveal(b, axis, hole, lo, hi, DARK if d["id"] != "freezer-door" else STEEL, 16, sill=TREAD)
                # A steel frame round it, painted where the forklifts hit it.
                e = mid + side * 0.22
                for p, q in (((hole[0] - 0.06, y0), (hole[0] - 0.06, y0 + h + 0.12)), ((hole[1] + 0.06, y0), (hole[1] + 0.06, y0 + h + 0.12)), ((hole[0] - 0.12, y0 + h + 0.06), (hole[1] + 0.12, y0 + h + 0.06))):
                    b.beam(across(axis, *p, e), across(axis, *q, e), 0.12 if axis == "x" else 0.05, 0.05 if p[1] != q[1] and axis == "x" else 0.12, IRON, up=(0, 0, 1) if p[1] != q[1] else (0, 1, 0), step=0.6)
        with b.room("door:" + d["id"]):
            x = lambda p, q, r, s, n0, n1, mat, **k: b.box(p, q, r, s, mid + n0, mid + n1, mat, **k) if axis == "x" else b.box(mid + n0, mid + n1, r, s, p, q, mat, **k)
            p, q = hole[:2]
            big = "zZ" if axis == "x" else "xX"
            if d["id"] == "freezer-door":
                x(p, q, 0.01, h, -0.08, 0.08, INSULATED.but(tint=(0.37, 0.38, 0.35), frost=0.35), faces=big, lit="map", density=WALL)
                x(p, q, 0.01, 0.4, -0.09, 0.09, TREAD, faces=big + "Y", step=0.6)
                for y in (0.75, 1.9): x(p, q, y, y + 0.09, -0.1, 0.1, DARK, faces=big + "yY")
                for n in (-0.12, 0.12):
                    x(q - 0.3, q - 0.22, 0.95, 1.55, *sorted((n, n * 1.35)), IRON)
                    b.tube([(q - 0.26, 1.02, mid + n), (q - 0.26, 1.02, mid + n * 1.55), (q - 0.26, 1.48, mid + n * 1.55), (q - 0.26, 1.48, mid + n)], 0.016, STEEL, 6)
            elif d["id"] in ("dock-shutter", "boiler-shutter"):
                m = (SHEET if d["id"] == "dock-shutter" else PAINT).but(rough=0.9)
                n = round(h / 0.1)
                # Slats, each a shallow bow.
                for side in (-1, 1):
                    y = np.linspace(0.02, h, n * 2 + 1)
                    bow = mid + side * (0.02 + 0.022 * (np.arange(n * 2 + 1) % 2))
                    a_ = np.linspace(p, q, 5) if side < 0 else np.linspace(q, p, 5)
                    pts = np.stack(np.broadcast_arrays(bow[None, :], y[None, :], a_[:, None]), -1)
                    uv = np.stack(np.broadcast_arrays(a_[:, None], y[None, :]), -1)
                    b.grid(pts, uv, m, "map", WALL)
                x(p, q, 0.0, 0.1, -0.05, 0.05, IRON, faces=big + "Yy")
                x((p + q) / 2 - 0.12, (p + q) / 2 + 0.12, 0.1, 0.14, -0.09, 0.09, IRON)
            else:
                for r, s in (((p + 0.03, y0 + 0.04), (p + 0.03, y0 + h - 0.03)), ((q - 0.03, y0 + 0.04), (q - 0.03, y0 + h - 0.03)), ((p, y0 + 0.07), (q, y0 + 0.07)), ((p, y0 + h - 0.05), (q, y0 + h - 0.05)), ((p, y0 + 1.1), (q, y0 + 1.1))):
                    b.tube([(*r, mid), (*s, mid)], 0.028, IRON, 8)
                # The net: rope, knotted on the bias.
                k = 0.17
                for sgn in (1, -1):
                    for t in np.arange(-h, w + h, k):
                        # x = p + t + s, y = s (or down for sgn -1), cut to the frame
                        s0, s1 = max(0, -t), min(h - 0.1, w - t)
                        if s1 - s0 < 0.05: continue
                        f = lambda s: (p + t + s, y0 + 0.05 + (s if sgn > 0 else h - 0.1 - s), mid + 0.004 * sgn)
                        b.tube([f(s0), f(s1)], 0.007, ROPE, 4, step=0.8)


# ---------------------------------------------------------------- what the rooms share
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
    """A slatted fish box."""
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
            with b.at((0.25 if i % 2 else -0.25) + b.rng.uniform(-0.05, 0.05) * 0.4, 0.08 + 0.05 * (i // 4), -d / 2 + 0.085 + (i % 4) * 0.09, (PI if i % 2 else 0) + b.rng.uniform(-0.15, 0.15) * 0.6, 0, PI / 2):  # along the box, or they would stick out of it
                a_fish(b, 0.5, plain=True)


def stack(b, q, high=None, fish=False):
    """Fills the box of a prop in the layout with fish boxes, untidily."""
    w, d = q["x1"] - q["x0"], q["z1"] - q["z0"]
    nx, nz = max(1, int(w // 0.66)), max(1, int(d // 0.48))
    n = round((q["y1"] - q["y0"]) / 0.31)
    for i in range(nx):
        for j in range(nz):
            x, z = q["x0"] + w * (i + 0.5) / nx, q["z0"] + d * (j + 0.5) / nz
            top = n - (b.rng.random() < 0.4) - (b.rng.random() < 0.15)
            for k in range(top):
                crate(b, x + b.rng.uniform(-0.015, 0.015), q["y0"] + k * 0.305, z + b.rng.uniform(-0.012, 0.012), b.rng.normal(0, 0.03) + (PI if b.rng.random() < 0.5 else 0), fish=(8 if fish and k == top - 1 and b.rng.random() < 0.5 else 0))


# A cod from the tail to the snout: how far along, half as wide, half as deep. The step at 0.75 is the edge of the gill cover.
COD = np.array([
    (0.00, 0.010, 0.020), (0.05, 0.012, 0.026), (0.12, 0.015, 0.031), (0.20, 0.024, 0.047), (0.30, 0.038, 0.072), (0.41, 0.052, 0.096), (0.52, 0.062, 0.113), (0.62, 0.067, 0.118),
    (0.70, 0.064, 0.112), (0.742, 0.058, 0.102), (0.750, 0.074, 0.114), (0.80, 0.071, 0.104), (0.85, 0.064, 0.090), (0.90, 0.054, 0.074), (0.945, 0.042, 0.057), (0.98, 0.030, 0.041), (1.00, 0.019, 0.027), (0.985, 0.013, 0.021), (0.93, 0.004, 0.008)])


def a_fish(b, length=0.85, sway=False, plain=False, part=None, dim=1.0):
    """A gutted cod that hangs by its tail at the origin, or lies along -Y. Head down, back to +Z. plain: one of many in a crate. part: "body" or "head", when somebody has cut it. dim: how pale it still is."""
    r = np.random.default_rng(int(b.rng.integers(1 << 31)))
    s, k = COD[:, 0], length / 0.85
    wide, deep = COD[:, 1] * r.uniform(0.88, 1.12), COD[:, 2] * r.uniform(0.92, 1.08)
    sides = 6 if plain else 8
    a = np.linspace(0, 2 * PI, sides + 1) - PI / 2  # the seam runs along the belly
    bend, turn = r.normal(0, 0.03) * s**2, r.normal(0, 0.05) * s**2
    x, z = np.outer(wide, np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.85), np.outer(deep, np.sin(a))
    z = np.where(z < 0, z * 0.92, z)
    # The gill cover is a flap: it reaches back on the sides and lies flat on the neck and under the throat.
    side_on = np.cos(a) ** 2
    lie = np.repeat((-s * length)[:, None], sides + 1, 1)
    for row, far in ((9, 0.030), (10, 0.045), (11, 0.012)): lie[row] += far * k * side_on
    for g in (x, z): g[10] = g[9] * 1.03 + (g[10] - g[9] * 1.03) * side_on
    # The cut along the belly: its lips hang open, and it is dark inside.
    cut = np.clip(np.minimum((s - 0.33) / 0.1, (0.73 - s) / 0.05), 0, 1)
    x[:, [1, -2]] *= 1 + 0.35 * cut[:, None]
    z[:, [0, -1]] += (cut * 0.055)[:, None]
    line = lambda t, v: np.interp(t, s[:17], v[:17])  # how far the body has bent away there
    p = np.stack([x * k + bend[:, None], lie, z * k + turn[:, None]], -1)
    uv = np.stack(np.broadcast_arrays(s[:, None] * 2, a[None] / 6.283 * 1.5), -1) + r.uniform(0, 1, 2)
    up = np.sin(a)[None, :]
    tint = SKIN.tint * (1.2 - 0.98 * np.clip(up * 0.8 + 0.42, 0, 1) ** 0.8)[..., None] * r.uniform(0.75, 1.05) * dim * np.array([1.0, 0.97, 0.88])  # pale below, olive on the back
    tint = np.broadcast_to(tint, p.shape) * (1 + r.normal(0, 0.22, p.shape[:2]) * np.clip(up + 0.3, 0, 1))[..., None]  # spots
    if not plain: tint[:, [3, 5]] *= 1.25  # the pale line along the side
    tint[s == 0.742] *= 0.35  # the shadow under the gill cover
    red = np.array([0.30, 0.05, 0.04])
    tint[:, [0, -1]] = tint[:, [0, -1]] * (1 - cut[:, None, None]) + red * cut[:, None, None]
    tint[-2:] = (0.16, 0.05, 0.045); tint[-3] *= 0.6  # the mouth
    hang = (s * length)[:, None] if sway else None
    seen = [0, 2, 4, 6, 8, 9, 10, 12, 14, 16][::-1] if plain else np.arange(*{None: (0, len(s)), "body": (0, 9), "head": (9, len(s))}[part])[::-1]
    if part:  # the cut: flesh, and dark where the bone and the belly are
        rim = p[8 if part == "body" else 9]; q = np.stack([rim * k + rim[:-1].mean(0) * (1 - k) for k in (1, 0.55, 0.25, 0.0)]); q = q[::-1] if part == "body" else q
        shade = np.array([(1.5, 1.2, 1.0), (1.1, 0.5, 0.42), (0.45, 0.07, 0.06), (0.2, 0.03, 0.03)])[:: -1 if part == "body" else 1]; b.grid(q, q[..., ::2], SKIN, tint=np.repeat(shade[:, None], q.shape[1], 1))
    b.grid(p[seen], uv[seen], SKIN, tint=np.clip(tint, 0, 4)[seen], sway=None if hang is None else hang[seen])

    def fin(root, tip, rays=5, lean=0.0, shade=0.34):
        """Both sides of a thin sheet between two lines of (x, y, z), with an edge torn by the ice."""
        t = np.linspace(0, 1, rays)[:, None]
        q0, q1 = (np.array([[np.interp(v, np.linspace(0, 1, len(l)), np.array(l, float)[:, c]) for c in range(3)] for v in t[:, 0]]) for l in (root, tip))
        q1 = q0 + (q1 - q0) * (1 - r.uniform(0, 0.3, (rays, 1)) * (np.arange(rays) % 2)[:, None])
        q = np.stack([q0, (q0 + q1) / 2 + (lean, 0, 0), q1] if lean else [q0, q1], 1) * k
        q[..., 0] += line(-q[:, :1, 1] / length, bend); q[..., 2] += line(-q[:, :1, 1] / length, turn)
        c = SKIN.tint * shade * np.array([1.0, 0.95, 0.85]) * np.linspace(1, 1.7, q.shape[1])[None, :, None] * r.uniform(0.85, 1.15, (rays, 1, 1))
        for g, h in ((q, c), (q[::-1], c[::-1])): b.grid(g, g[..., 1:] * 1.0, SKIN, tint=h, sway=None if not sway else np.maximum(0, -g[..., 1]))

    # Head down, so the fins hang towards the head. The tail is gathered where the hook goes through.
    if part != "head": fin([(0, 0.0, -0.02), (0, 0.0, 0.02)], [(0, 0.12, -0.085), (0, 0.085, -0.02), (0, 0.085, 0.02), (0, 0.12, 0.085)], 4, 0.012, 0.3)
    fins = 0 if part == "head" else 1 if plain else 3
    for y0, y1, h in ((0.15, 0.29, 0.055), (0.31, 0.46, 0.07), (0.48, 0.60, 0.085))[:fins]: back = np.interp((y0 / 0.85, y1 / 0.85), s[:17], deep[:17]) * 0.96; fin([(0, -y0, back[0]), (0, -y1, back[1])], [(0.012, -y0 - 0.055, back[0] + h * 0.55), (0.0, -y0 - 0.09, back[0] + h), (0, -y1 - 0.02, back[1] + h * 0.35)], 3)
    for y0, y1, h in ((0.15, 0.27, 0.05), (0.29, 0.37, 0.05))[:fins]: under = np.interp((y0 / 0.85, y1 / 0.85), s[:17], deep[:17]) * 0.88; fin([(0, -y0, -under[0]), (0, -y1, -under[1])], [(0, -y0 - 0.05, -under[0] - h), (0, -y1 - 0.02, -under[1] - h * 0.4)], 3, 0, 0.5)
    for side in () if plain or part == "body" else (-1, 1):
        fin([(side * 0.062, -0.615, 0.022), (side * 0.062, -0.615, -0.022)], [(side * 0.10, -0.70, 0.035), (side * 0.092, -0.72, 0.0), (side * 0.085, -0.69, -0.03)], 3, 0, 0.5)
        # Eyes gone white.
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
    """A sheet metal cabinet on a wall: a body, a door that stands proud of it, two hinges, a handle and a roof that throws the water off."""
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
    """A scan, put where build.py can find it."""
    b.placed.append((b.zone, name, x, y, z, yaw, pitch, roll, scale, tint))


Builder.placed = None


def props_of(L, look, zone=None):
    return [p for p in L["PROPS"] if p["look"] == look]


# ---------------------------------------------------------------- packing floor
def packing(b, L):
    b.placed = [] if b.placed is None else b.placed
    rng = b.rng
    with b.room("packing"):
        for x in (-20.6, -14.75, -8.6, -1.2): truss(b, "z", x, -17, 1, 4.95, 5.6)
        purlins(b, "x", np.arange(-15.6, 1, 2.4), -22, 2, 5.6)
        for q in props_of(L, "table"): table(b, q)
        b.rng.bit_generator.advance(1475)  # as far as the things on them took it ...
        # The dead line: a rail over the tables with hooks, hung from the roof.
        for z in (-8.3, -4.0):
            b.ibeam((-20.5, 3.12, z), (-1.5, 3.12, z), 0.07, 0.12, DARK)
            for x in np.arange(-20, -1.6, 2.9): b.tube([(x, 3.18, z), (x, 5.5, z)], 0.012, DARK, 5, step=1.2)
            for x in np.arange(-20.2, -1.7, 0.62):
                if rng.random() < 0.18: continue
                x += rng.uniform(-0.12, 0.12)
                b.tube([(x, 3.06, z), (x, 2.86, z), (x + 0.035, 2.8, z), (x + 0.05, 2.74, z), (x + 0.02, 2.7, z), (x - 0.02, 2.735, z)], 0.007, STEEL, 5, step=None)
        b.rng.bit_generator.advance(30)  # ... and the five coats over them, whose three tubes each took two numbers for their place on the scan (see tube). shift.py puts all that there now, with chance of its own, and nothing else in the house moves for it
        # Drains between the rows.
        for z in (-6.15, -10.4): b.rect((-20.5, 0.004, z + 0.12), (18.5, 0, 0), (0, 0, -0.24), TREAD.but(wet=1.0), density=FLOOR)
        conveyor(b, props_of(L, "conveyor")[0])
        scales(b, props_of(L, "scales")[0])
        for q in props_of(L, "fish-crates"):
            if q["x1"] <= 2.01: stack(b, q, fish=True)
        for q in props_of(L, "barrels"):
            if q["x1"] <= 2.01: barrels(b, q)
        q = props_of(L, "pallets")[0]
        for k in range(4): pallet(b, (q["x0"] + q["x1"]) / 2 + rng.uniform(-0.03, 0.03), k * 0.155, (q["z0"] + q["z1"]) / 2, q["x1"] - q["x0"] - 0.08, q["z1"] - q["z0"] - 0.08)
        # Walls: water, current, and what people left.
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
    for z in (z0, z1 - 0.02): b.box(x0, x1, h, h + 0.03, z, z + 0.02, TOP, step=0.9)  # the lip
    with b.own(7):  # the sheet is rolled round a rod along the edge
        for z in (z0 + 0.012, z1 - 0.012): b.tube([(x0 - 0.01, h - 0.018, z), (x1 + 0.01, h - 0.018, z)], 0.028, TOP, 10, step=0.9, caps=True)
    b.box(x0 + 0.08, x1 - 0.08, 0.25, 0.28, z0 + 0.08, z1 - 0.08, STEEL.but(tint=(0.4, 0.42, 0.44)), lit="map", density=9)
    for x in (x0 + 0.1, (x0 + x1) / 2, x1 - 0.1):
        for z in (z0 + 0.1, z1 - 0.1): b.tube([(x, 0, z), (x, h - 0.05, z)], 0.026, TOP, 8, step=0.3)
        b.beam((x, h - 0.09, z0 + 0.1), (x, h - 0.09, z1 - 0.1), 0.04, 0.06, DARK)


def conveyor(b, q):
    x0, x1, z0, z1, h = q["x0"], q["x1"], q["z0"], q["z1"], q["y1"]
    zc, r = (z0 + z1) / 2, 0.09
    # The belt goes round a drum at each end.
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
    # Motor and chain case.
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


def dial(b, r=0.15):
    """A round face that looks to +Z."""
    b.turned([(r, -0.05), (r, 0.03), (r * 0.9, 0.035)], IRON, 20, axis="z", smooth=False)
    b.disc((0, 0, 0.02), (0, 0, 1), r * 0.92, Mat("stained", (1.4, 1.35, 1.15), rough=0.6), 20)
    for i in range(12):
        t = i / 12 * 2 * PI
        b.beam((np.sin(t) * r * 0.72, np.cos(t) * r * 0.72, 0.024), (np.sin(t) * r * 0.86, np.cos(t) * r * 0.86, 0.024), 0.008, 0.002, Mat("flaking", 0.15), up=(0, 0, 1))
    b.beam((0, -r * 0.15, 0.03), (r * 0.42, r * 0.5, 0.03), 0.012, 0.003, Mat("flaking", 0.12), up=(0, 0, 1))


def clock(b, x, z):
    """Where the shift clocks on: a clock, and the rack of cards. Most of them are still in the wrong half."""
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
        # Oilskins: narrow at the hook, then shoulders, and folds that open towards the hem. They look away from the wall, to -Z.
        s, t = np.linspace(0, 1, 12), np.linspace(0, 1, 13)
        S, T = np.meshgrid(s, t, indexing="ij")
        wide = np.interp(s, (0, 0.05, 0.16, 0.5, 1), (0.03, 0.07, 0.19, 0.2, 0.25))[:, None]
        fold = np.sin(T * 17 + i * 2.1) * 0.028 * S ** 0.7 + np.cos((T - 0.5) * PI) * 0.05
        p = np.stack([c - (T - 0.5) * 2 * wide, 1.77 - S * (0.98 + 0.05 * np.sin(T * 5 + i)), z - 0.05 - fold], -1)
        m = Mat("concrete", (2.0, 1.95, 1.8) if i % 2 else (0.5, 0.55, 0.6), rough=0.45, scale=0.4)
        uv = np.stack([S, T], -1)
        b.grid(p, uv, m); b.grid(p[::-1] + (0, 0, 0.004), uv[::-1], m)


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


# ---------------------------------------------------------------- cold store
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
        # Cold comes out of these.
        for x, z in ((-13.1, 3.0), (-13.1, 15.9)):
            b.box(x - 1.3, x + 1.3, 2.82, 3.36, z - 0.45, z + 0.45, INSULATED.but(tint=(0.3, 0.32, 0.29), frost=1.0), lit="map", density=THING)
            s = 1 if z < 9 else -1
            for k in (-0.65, 0.65):
                b.disc((x + k, 3.09, z + s * 0.455), (0, 0, s), 0.21, Mat("flaking", 0.12), 18)
                for r in (0.21, 0.15, 0.09): b.tube([(x + k + np.cos(t) * r, 3.09 + np.sin(t) * r, z + s * 0.475) for t in np.linspace(0, 2 * PI, 17)], 0.006, STEEL, 4, step=None)
                for t in np.arange(4) * PI / 4: b.beam((x + k + np.cos(t) * 0.21, 3.09 + np.sin(t) * 0.21, z + s * 0.475), (x + k - np.cos(t) * 0.21, 3.09 - np.sin(t) * 0.21, z + s * 0.475), 0.008, 0.008, STEEL)
            for xx in np.arange(x - 1.25, x + 1.28, 0.085): icicle(b, xx, 2.82, z + s * rng.uniform(0.3, 0.44), rng.uniform(0.04, 0.3))
        for x in np.arange(-21.8, -4.2, 0.23):  # along the ceiling edges
            if rng.random() < 0.5: icicle(b, x, 3.4, 1.4 + rng.uniform(0.03, 0.1), rng.uniform(0.05, 0.28))
            if rng.random() < 0.5: icicle(b, x, 3.4, 17.4 - rng.uniform(0.03, 0.1), rng.uniform(0.05, 0.28))
        pipe(b, [(-21.6, 3.22, 3.0), (-4.2, 3.22, 3.0)], 0.05, STEEL.but(frost=1.0)); pipe(b, [(-21.6, 3.22, 15.9), (-4.2, 3.22, 15.9)], 0.05, STEEL.but(frost=1.0)); pipe(b, [(-21.6, 3.2, 1.8), (-21.6, 3.2, 17.0)], 0.07, STEEL.but(frost=1.0))
        for x in (-19.4, -15, -11.2, -7.4): b.ibeam((x, 3.3, 1.5), (x, 3.3, 17.3), 0.08, 0.16, STEEL.but(frost=0.8))
        # Blocks of ice in the corner.
        q = props_of(L, "ice-blocks")[0]
        for i in range(2):
            for j in range(2):
                for k in range(3 - (i + j) % 2):
                    x, z = q["x0"] + 0.36 + i * 0.67, q["z0"] + 0.4 + j * 0.78
                    with b.at(x, k * 0.365, z, rng.normal(0, 0.05)): b.rng.bit_generator.advance(10); block_of_ice(b, i * 7 + j * 3 + k)


def block_of_ice(b, seed):
    with b.own(seed): b.block(-0.31, 0.31, 0.002, 0.352, -0.36, 0.36, ICE, 0.028, faces="xXzZYy", density=THING)


def shroud(b, x, y, z, yaw=0.5, seed=3, empty=False, arm=False):
    """One among the fish that is none: as long as a man, sewn into canvas, and it hangs by the feet. empty: somebody cut it open, from the inside or not. arm: one has come out."""
    r = np.random.default_rng(seed); size, broad = r.uniform(0.93, 1.02), r.uniform(0.94, 1.08); knots = (0.2, 0.55, 0.88, 1.31)
    # From the feet down to the crown: how far, half as wide, half as deep, and how far the front stands out.
    body = np.array([(0, 0.02, 0.02, 0), (0.03, 0.05, 0.05, 0.02), (0.1, 0.075, 0.085, 0.035), (0.2, 0.062, 0.055, 0), (0.36, 0.1, 0.08, -0.02), (0.54, 0.088, 0.075, 0.01), (0.74, 0.14, 0.098, 0), (0.92, 0.178, 0.118, 0), (1.08, 0.152, 0.1, 0.005), (1.26, 0.196, 0.13, 0.01),
                     (1.39, 0.215, 0.115, 0), (1.45, 0.185, 0.095, 0), (1.49, 0.115, 0.08, 0), (1.53, 0.085, 0.078, 0.005), (1.585, 0.092, 0.108, 0.012), (1.67, 0.104, 0.124, 0.012), (1.745, 0.082, 0.1, 0.005), (1.79, 0.02, 0.02, 0)])
    down = np.r_[np.linspace(0, 1.4, 20), np.linspace(1.44, 1.79, 13)]; a = np.linspace(0, 2 * PI, 19); c, f = np.cos(a), np.sin(a); front = np.clip(f, 0, 1)
    wide, deep, out = (np.interp(down, body[:, 0], body[:, i]) for i in (1, 2, 3)); wide = wide * broad
    bump = lambda at, w: np.exp(-(((down - at) / w) ** 2))
    n = np.interp(down, np.linspace(0, 1.79, 14), r.normal(0, 1, 14))[:, None] * 0.02 + sum(np.outer(bump(k, 0.11), np.sin(a * m + r.uniform(0, 6))) * 0.055 for k, m in zip(knots, (6, 7, 9, 8)))  # the cloth gathers where it is tied
    n -= sum(bump(k, 0.04) for k in knots)[:, None] * 0.1
    n -= np.outer(np.clip((0.8 - down) * 4, 0, 1) * np.clip(down * 6, 0, 1), np.exp(-((c / 0.24) ** 2))) * 0.26  # between the legs
    n += np.outer(bump(1.19, 0.045), front**2) * 0.2 + np.outer(bump(1.3, 0.04), front**2 * np.clip(c + 0.6, 0, 1)) * 0.13  # the arms, crossed
    n[:, -1] = n[:, 0]; face = -0.02 * np.outer(bump(1.66, 0.02), np.exp(-(((np.abs(c) - 0.4) / 0.2) ** 2)) * front) + 0.02 * np.outer(bump(1.635, 0.022), np.exp(-((c / 0.2) ** 2)) * front) - 0.024 * np.outer(bump(1.585, 0.015), np.exp(-((c / 0.34) ** 2)) * front)  # and it was open, the mouth
    if empty: wide, deep, out, face, n = np.interp(down, (0, 0.2, 1.8), (0.03, 0.09, 0.15)), np.interp(down, (0, 0.2, 1.8), (0.03, 0.035, 0.06)), out * 0, face * 0, np.outer(np.clip(down, 0, 1), np.sin(a * 5) * 0.32 + np.sin(a * 3 + 1) * 0.2)
    p = np.stack([np.outer(wide, c) * (1 + n), np.repeat(-down[:, None], len(a), 1), np.outer(deep, f) * (1 + n) + out[:, None] + face], -1) * size
    m = Mat("stained", (1.55, 1.62, 1.62), rough=0.95, scale=0.3, frost=0.8)  # frozen stiff, and the only pale thing on the racks
    ran = np.clip(np.clip((down - 1.05) / 0.5, 0, 1)[:, None] * 1.1 - r.uniform(0, 0.8, len(a)) - 0.12, 0, 1); ran[:, -1] = ran[:, 0]; ran = (ran + np.roll(ran[:, :-1], 1, 1)[:, np.r_[0 : len(a) - 1, 0]]) / 2  # what ran down, and dried brown
    tint = m.tint * (1 - 0.4 * np.clip(-n * 5, 0, 1))[..., None] * (1 - ran[..., None] * (0.8, 0.86, 0.88))
    s = np.repeat(np.minimum(down * 0.45, 0.8)[:, None], len(a), 1); uv = np.stack(np.broadcast_arrays(down[:, None], a[None] * 0.12), -1)
    with b.at(x, y - 0.1, z, yaw):
        if empty:  # it ends in rags, and one sees into it
            keep = 19; rag = r.uniform(-0.2, 0.2, len(a)); rag[-1] = rag[0]; p[: keep, :, 1] += rag * np.clip((down[:keep, None] - 0.95) / 0.35, 0, 1); p, tint, s, uv = p[:keep], tint[:keep], s[:keep], uv[:keep]
            b.grid(p[::-1], uv[::-1], m, tint=tint[::-1], sway=s[::-1]); b.grid(p * (0.97, 1, 0.97), uv, m, tint=tint * 0.1, sway=s)
            b.tube([(0.05, -0.5, 0.05), (0.09, -1.0, 0.07), (0.07, -1.55, 0.06)], 0.008, ROPE, 4, step=0.2, sway=0.6)
        else:
            b.grid(p[::-1], uv[::-1], m, tint=tint[::-1], sway=s[::-1])
        for k in knots[:1] if empty else knots:
            i = int(np.abs(down - k).argmin())
            b.tube([(q[0] * 1.03, q[1] + 0.014 * np.sin(v), q[2] * 1.04) for q, v in zip(p[i], a)], 0.011, ROPE, 4, step=None, sway=min(k * 0.45, 0.8))
        b.tube([(0, 0.1, 0), (0, 0.02, 0), (0, -0.2 * size, 0.012)], 0.012, ROPE, 5, step=None)
        if arm:  # the fingers nearly reach the floor
            cold = SKIN.but(tint=(0.85, 1.05, 1.15), wet=0.0, rough=0.8, frost=0.5)
            line = [(-0.17, -1.36, 0.06), (-0.205, -1.44, 0.075), (-0.225, -1.56, 0.07), (-0.235, -1.7, 0.05), (-0.228, -1.76, 0.055), (-0.215, -1.86, 0.08), (-0.2, -1.965, 0.1)]
            b.tube(line, [0.045, 0.052, 0.047, 0.037, 0.04, 0.036, 0.025], cold, 9, step=None, sway=0.62)
            b.lump((-0.196, -1.998, 0.105), (0.05, 0.095, 0.085), cold, 9, 6, 0.02); b.patches[-1].sway[:] = 0.62
            for i in range(4): b.tube([(-0.196, -2.025, 0.075 + i * 0.02), (-0.19 + 0.004 * i, -2.06, 0.07 + i * 0.023), (-0.178, -2.092 + abs(i - 1.4) * 0.008, 0.07 + i * 0.024)], [0.011, 0.0095, 0.006], cold, 5, step=None, sway=0.62)
            b.tube([(-0.18, -1.985, 0.075), (-0.162, -2.02, 0.055), (-0.156, -2.045, 0.055)], [0.013, 0.011, 0.007], cold, 5, step=None, sway=0.62)


def icicle(b, x, y, z, l):
    b.tube([(x, y, z), (x, y - l * 0.5, z), (x + b.rng.uniform(-0.004, 0.004), y - l, z)], [0.013 + l * 0.03, 0.008 + l * 0.015, 0.001], ICE.but(rough=0.15), 5, step=None)


# ---------------------------------------------------------------- boiler house
def boiler(b, L):
    rng = b.rng
    with b.room("boiler"):
        for x in (4.8, 10.65, 14.25, 19.0): truss(b, "z", x, 5.4, 17.4, 6.75, 7.5)  # between the chimneys, and never in front of a window
        truss(b, "z", -0.4, 1.4, 17.4, 6.75, 7.5)
        purlins(b, "x", np.arange(6.6, 17, 2.1), -3.6, 22.4, 7.5)
        for x in (7.9, 13.4): a_boiler(b, x)
        # Steam goes up from the domes into one main.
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
        # Tools on a board over the bench.
        b.rect((1.985, 1.35, 2.3), (0, 0, 2.0), (0, 0.9, 0), WOOD.but(tint=(0.8, 0.7, 0.6)), density=THING)
        for i, z in enumerate(np.linspace(2.5, 4.1, 9)):
            l = rng.uniform(0.18, 0.42)
            b.beam((1.965, 2.12, z), (1.965, 2.12 - l, z + rng.normal(0, 0.01)), 0.02, 0.012, STEEL if i % 3 else RUST, up=(1, 0, 0))
            b.box(1.95, 1.975, 2.12 - l - 0.05, 2.12 - l + 0.02, z - 0.035, z + 0.035, STEEL if i % 2 else WOOD)
        q = props_of(L, "coal-sacks")[0]
        for x, y, z in ((-3.25, 0.2, 16.3), (-2.75, 0.2, 16.35), (-3.2, 0.2, 17.0), (-2.7, 0.2, 17.05), (-3.1, 0.55, 16.6), (-2.85, 0.56, 17.0)): pass
        with b.own(31, 504):
            for x, z, yaw, lean, low in ((-3.3, 16.22, 0.3, -0.06, 0.06), (-2.76, 16.2, 1.4, 0.08, 0.0), (-3.28, 16.84, 2.2, -0.05, 0.03), (-2.72, 16.9, 0.9, 0.1, 0.1)): sack(b, x, 0, z, yaw, lean, low)
            with b.at(-3.02, 0.63, 16.72, 0.5, PI / 2 - 0.12): sack(b, 0, 0, -0.02, 0.2, 0, 0.2)  # one across the others
        # A desk of gauges between the boilers, on the wall behind.
        cabinet(b, "x", 5.4, 1, 13.9, 1.0, 1.3, 1.1, 0.18)
        for k in (-0.4, 0, 0.4):
            with b.at(13.9 + k, 1.75, 5.6): dial(b, 0.13)
        cabinet(b, "z", -3.6, 1, 9.2, 0.9, 1.0, 1.2, 0.2, IRON); pipe(b, [(-3.5, 2.1, 9.2), (-3.5, 5.45, 9.2)], 0.02, STEEL, False)
        prop(b, "broom", -3.42, 0.02, 6.6, -PI / 2, 0.12)


def sack(b, x, y, z, yaw, lean=0.0, low=0.0):
    """A hundredweight of coal: broad where it stands, tied at the neck, and one feels the lumps through the cloth. low: how far it has sunk into itself."""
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
    dark = np.asarray(SACK.tint) * (0.35 + 0.65 * np.clip(U * 3.5 + 0.1 + 0.25 * np.sin(A * 3 + 1), 0, 1))[..., None]  # coal dust, and it stands on a wet floor
    with b.at(x, y, z, yaw, lean, lean * 0.6):
        inside_out = np.einsum("ij,ij->i", np.cross(p[9, 5:7] - p[8, 5:7], p[8, 6:8] - p[8, 5:7]), n[8, 5:7]).mean() < 0
        b.grid(*((v[:, ::-1] if inside_out else v) for v in (p, uv)), SACK, normal=n[:, ::-1] if inside_out else n, tint=dark[:, ::-1] if inside_out else dark)
        b.turned([(0.0, h * 0.95), (0.1, h * 0.985)], COAL, 12)  # what one sees in its mouth
        for k in (0, 0.012): b.tube([(np.cos(v) * 0.064, h * 0.88 + k, np.sin(v) * 0.05) for v in np.linspace(0, 2 * PI, 13)], 0.007, ROPE, 5, step=None)


def a_boiler(b, x):
    rng, zf = b.rng, 13.2
    b.box(x - 1.4, x + 1.4, 0, 1.2, 7.5, 13.05, SOOT, faces="xXzZ", lit="map", density=THING)
    with b.at(x, 1.5, 0):
        b.turned([(1.4, 7.4), (1.4, 10.3), (1.4, 13.2)], IRON.but(tint=(0.62, 0.55, 0.52)), 48, "map", 14, axis="z")
        for z in (7.55, 9.0, 10.45, 11.9, 13.0): b.turned([(1.4, z), (1.43, z), (1.43, z + 0.1), (1.4, z + 0.1)], DARK, 48, axis="z", smooth=False)
        with b.own(5):  # Plates, each lapped over the next and riveted. Below the middle there is brick.
            for z in (7.55, 9.0, 10.45, 11.9, 13.0):
                for t in np.arange(-0.18, PI + 0.2, 0.085): b.stud((np.cos(t) * 1.43, np.sin(t) * 1.43, z + 0.05), (np.cos(t), np.sin(t), 0), 0.021, DARK, 0.6)
            for (z, e), t in zip(((7.65, 9.0), (9.1, 10.45), (10.55, 11.9), (12.0, 13.0)), (0.62, 2.35, 0.8, 2.2)):
                c, k = np.array([np.cos(t), np.sin(t), 0]), np.array([-np.sin(t), np.cos(t), 0])
                p = np.array([[c * r_ + k * w_ + (0, 0, v) for v in (z, e)] for r_, w_ in ((1.396, -0.085), (1.412, -0.075), (1.416, 0), (1.412, 0.075), (1.396, 0.085))])
                b.grid(p, np.stack(np.broadcast_arrays(np.linspace(0, 0.17, 5)[:, None], np.array([0, e - z])[None]), -1), IRON.but(tint=(0.5, 0.45, 0.43)), normal=np.array([[c + k * v] * 2 for v in (-0.5, -0.2, 0, 0.2, 0.5)]) / np.linalg.norm(c))
                for v in np.arange(z + 0.06, e - 0.03, 0.115):
                    for w_ in (-0.045, 0.045): b.stud(c * 1.415 + k * w_ + (0, 0, v), c, 0.018, DARK, 0.6)
        b.disc((0, 0, 7.4), (0, 0, -1), 1.4, IRON, 32, "map", THING)
        # The front: a plate with the fire behind it.
        b.disc((0, 0, zf), (0, 0, 1), 1.4, DARK.but(tint=(0.5, 0.48, 0.48)), 48, "map", 24)
        with b.own(6, 240):
            for t in np.arange(0, 2 * PI - 0.01, 2 * PI / 44): b.stud((np.cos(t) * 1.31, np.sin(t) * 1.31, zf), (0, 0, 1), 0.026, DARK, 0.7)
            b.turned([(1.36, zf), (1.4, zf + 0.012), (1.43, zf - 0.01)], DARK, 48, axis="z")  # the flange
        with b.at(-0.75, 0.62, zf + 0.05): dial(b, 0.14)
        with b.at(0.75, 0.62, zf + 0.05): dial(b, 0.11)
        b.tube([(0.35, 0.05, zf + 0.06), (0.35, 0.75, zf + 0.06)], 0.02, Mat("stained", (0.7, 1, 0.9), rough=0.2), 8)
        for k in (-0.35, 0.35): b.tube([(k, 0.02, zf), (k, 0.02, zf + 0.1), (k, 0.1, zf + 0.1)], 0.025, STEEL, 8, step=None)
    # Fire door (open) and ash door. The mouth is 0.75 wide, its middle at y = 0.95.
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
    # Dome and chimney.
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
            for y0, y1, turns in ((0.12, 1.05, (0.5, 2.6, 4.7)), (1.13, 2.1, (1.35, 3.6, 5.6)), (2.18, 3.1, (0.35, 2.3, 4.5))):  # three plates to a course, and no seam over a seam
                for t in turns:
                    c, k = np.array([np.cos(t), 0, np.sin(t)]), np.array([-np.sin(t), 0, np.cos(t)])
                    p = np.array([[c * r_ + k * w_ + (0, v, 0) for w_, r_ in ((-0.06, 1.048), (-0.052, 1.058), (0.052, 1.058), (0.06, 1.048))] for v in (y0, y1)])
                    b.grid(p, np.stack(np.broadcast_arrays(np.array([0, y1 - y0])[:, None], np.linspace(0, 0.12, 4)[None]), -1), ENAMEL, normal=np.array([[c + k * v for v in (-0.6, -0.1, 0.1, 0.6)]] * 2))
                    for v in np.arange(y0 + 0.05, y1 - 0.02, 0.105): b.stud(c * 1.057 + (0, v, 0), c, 0.015, ENAMEL, 0.6)
            # The hole where a man climbs in to scrape it, shut with a plate and eight bolts, and the tap below.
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


def gantry(b, L):
    D = L["DECK"]
    def deck(x0, x1, z0, z1, edges):
        b.rect((x0, D, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), TREAD.but(wet=0.2), density=FLOOR)
        b.rect((x0, D - 0.12, z0), (x1 - x0, 0, 0), (0, 0, z1 - z0), DARK, density=10)
        for e in edges:
            y = D - 0.09
            if e == "z": b.ibeam((x0, y, z0 + 0.04), (x1, y, z0 + 0.04), 0.08, 0.18, DARK)
            if e == "Z": b.ibeam((x0, y, z1 - 0.04), (x1, y, z1 - 0.04), 0.08, 0.18, DARK)
            if e == "x": b.ibeam((x0 + 0.04, y, z0), (x0 + 0.04, y, z1), 0.08, 0.18, DARK)
            if e == "X": b.ibeam((x1 - 0.04, y, z0), (x1 - 0.04, y, z1), 0.08, 0.18, DARK)
        for x in np.arange(x0 + 0.9, x1 - 0.2, 1.4): b.beam((x, D - 0.16, z0), (x, D - 0.16, z1), 0.05, 0.08, DARK)
    with b.room("boiler"):
        deck(2.6, 22.4, 8.2, 10, "zZx"); deck(2.6, 4.6, 5.4, 8.2, "xX")
        for x in (5.5, 9.4, 12.2, 15.4, 18.8):
            for z in (8.17, 10.03): b.tube([(x, D - 0.18, z), (x, 7.4, z)], 0.014, DARK, 6, step=0.9)
        steps(b, L["STAIRS"]["boiler"], "z", D)
        # What fills the room under them.
        s = L["STAIRS"]["boiler"]
        x = s["x0"]
        p = np.array([[(x, 0, 14.55), (x, 0.02, 14.55)], [(x, 0, 10), (x, 3.02, 10)]], float)
        b.grid(p[::-1], np.array([[(4.6, 0), (4.6, 3)], [(0, 0), (0, 0.02)]], float), SHEET, "map", THING, normal=np.broadcast_to((-1, 0, 0), (2, 2, 3)))
        b.grid(p + (0.01, 0, 0), np.array([[(0, 0), (0, 0.02)], [(4.6, 0), (4.6, 3)]], float), SHEET, "map", THING, normal=np.broadcast_to((1, 0, 0), (2, 2, 3)))
        b.rect((s["x1"], 0, 10), (s["x0"] - s["x1"], 0, 0), (0, 3.08, 0), SHEET, density=THING); b.rect((s["x0"], 0, 10.01), (s["x1"] - s["x0"], 0, 0), (0, 3.08, 0), SHEET, density=THING)
    with b.room("slipway"):
        deck(2.4, 6.2, 3.2, 5, "zX")
        steps(b, L["STAIRS"]["slipway"], "x", D)
        s = L["STAIRS"]["slipway"]
        z = s["z0"]
        p = np.array([[(10.75, 0, z), (10.75, 0.02, z)], [(6.2, 0, z), (6.2, 3.02, z)]], float)
        b.grid(p, np.array([[(4.6, 0), (4.6, 0.02)], [(0, 0), (0, 3)]], float), SHEET, "map", THING, normal=np.broadcast_to((0, 0, -1), (2, 2, 3)))
        b.grid(p[::-1] + (0, 0, 0.01), np.array([[(0, 0), (0, 3)], [(4.6, 0), (4.6, 0.02)]], float), SHEET, "map", THING, normal=np.broadcast_to((0, 0, 1), (2, 2, 3)))
        b.rect((s["x0"], 0, s["z0"]), (0, 0, s["z1"] - s["z0"]), (0, 3.08, 0), SHEET, density=THING); b.rect((s["x0"] + 0.01, 0, s["z1"]), (0, 0, s["z0"] - s["z1"]), (0, 3.08, 0), SHEET, density=THING)
        for x in (2.7, 6.1): b.ibeam((x, 0, 3.28), (x, D - 0.18, 3.28), 0.12, 0.12, DARK, up=(0, 0, 1))


def steps(b, s, axis, D):
    n = 16
    lo, hi = (s["z0"], s["z1"]) if axis == "z" else (s["x0"], s["x1"])
    run = (hi - lo) / n
    for i in range(n):
        y, a = D - D * (i + 0.5) / n, lo + run * i
        # The walked slope runs through the middle of each tread.
        if axis == "z": b.box(s["x0"] + 0.03, s["x1"] - 0.03, y - 0.03, y + 0.005, a - 0.02, a + run + 0.02, TREAD, faces="YyZz", step=0.6)
        else: b.box(a - 0.02, a + run + 0.02, y - 0.03, y + 0.005, s["z0"] + 0.03, s["z1"] - 0.03, TREAD, faces="YyXx", step=0.6)
    for k in (0.02, None):
        if axis == "z":
            x = s["x0"] + 0.02 if k else s["x1"] - 0.02
            b.beam((x, D - 0.05, lo), (x, -0.05, hi), 0.03, 0.24, DARK, step=0.6)
        else:
            z = s["z0"] + 0.02 if k else s["z1"] - 0.02
            b.beam((lo, D - 0.05, z), (hi, -0.05, z), 0.03, 0.24, DARK, step=0.6)


def rails(b, L):
    """Handrails: the boxes of the layout, drawn as tubes."""
    for s in L["SOLIDS"]:
        if s["look"] != "rail": continue
        c = np.array(s["corners"], float)
        lo, hi = c.min(0), c.max(0)
        mid = (lo + hi) / 2
        zone = "boiler" if mid[2] > 5.3 else "slipway"
        with b.room(zone):
            size = hi - lo
            if size[0] < 0.07 and size[2] < 0.07:
                b.tube([(mid[0], lo[1], mid[2]), (mid[0], hi[1] + 0.01, mid[2])], 0.021, PAINT, 7, step=0.35)
                continue
            k = 0 if size[0] > size[2] else 2
            ends = [c[np.abs(c[:, k] - e) < 1e-6].mean(0) for e in (lo[k], hi[k])]
            thick = np.ptp(c[np.abs(c[:, k] - lo[k]) < 1e-6][:, 1])
            if thick > 0.1: b.beam(*ends, 0.008, thick, DARK, step=0.7)
            else: b.tube(ends, 0.022, PAINT, 8, step=0.5)


# ---------------------------------------------------------------- slipway
def slipway(b, L):
    rng, S = b.rng, L["SLIP"]
    fall = lambda z: min(0.0, (z - S["top"]) * 3.2 / 19)
    with b.room("slipway"):
        for z in (-14.6, -6.6, 2.4): truss(b, "x", z, 2.4, 22.4, 6.85, 7.5)
        purlins(b, "z", np.arange(4.4, 22, 2.3), -17, 5, 7.5)
        # Rails and sleepers down the slip, and its iron edge.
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
        # The chain across the slip: this far and no further.
        z = S["boom"]
        for x in (S["x0"] - 0.12, S["x1"] + 0.12): b.tube([(x, -0.1, z), (x, 1.0, z)], 0.07, RUST, 12, caps=True)
        t = np.linspace(0, 1, 64)
        x = S["x0"] - 0.12 + t * (S["x1"] - S["x0"] + 0.24)
        y = 0.75 - 1.05 * (1 - (2 * t - 1) ** 2)
        for i in range(len(t) - 1):  # links, each turned a quarter from the last
            p, q = np.array([x[i], y[i], z]), np.array([x[i + 1], y[i + 1], z])
            f = (q - p) / np.linalg.norm(q - p)
            s = np.array([0, 0, 1.0]) if i % 2 else np.cross(f, (0, 0, 1.0))
            c, h = (p + q) / 2, np.linalg.norm(q - p) * 0.72
            a = np.linspace(0, 2 * PI, 9)
            b.tube([c + f * np.cos(v) * h + s * np.sin(v) * 0.042 for v in a], 0.013, RUST, 4, step=None)
        for k in (0.22, 0.5, 0.78):  # old floats on it
            i = int(k * 63)
            b.lump((x[i], y[i] - 0.05, z), (0.34, 0.3, 0.3), Mat("rust", (2.0, 0.75, 0.4)), 12, 8, 0.02)
        # The mouth: a lintel, posts, and what grows on them.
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
        # Things on the walls.
        for i, z in enumerate((-12.1, -11.5, -10.95)):
            b.tube([(2.44, 2.55, z), (2.52, 2.5, z), (2.56, 2.2, z)], 0.008, ROPE, 4, step=None)
            b.lump((2.58, 2.03, z), (0.3, 0.38, 0.3), Mat("rust", [(2, 0.8, 0.4), (0.9, 1.5, 1.4), (2, 1.6, 0.6)][i]), 12, 8, 0.015)
        prop(b, "lifebuoy", 22.36, 1.75, -13.3, PI / 2); prop(b, "lifebuoy", 2.44, 1.75, 1.0, -PI / 2)
        cabinet(b, "x", 5, -1, 12.4, 1.1, 0.7, 1.0, 0.2); pipe(b, [(12.4, 2.1, 4.93), (12.4, 7.3, 4.93)], 0.025, STEEL, False)
        pipe(b, [(22.3, 3.2, -16.8), (22.3, 3.2, 4.8)], 0.05); pipe(b, [(2.5, 5.2, -16.8), (2.5, 5.2, 4.8)], 0.07)


def haul(b, x, y, z):
    """The last net they brought up, still on the hoist in the mouth of the slip. There is somebody in it."""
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
    # Knees to the chest, the back to the sea, and one arm that found a way out.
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
    for i in range(9):  # weed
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
        n = 22  # turns of wire
        for i in range(n):
            x = x0 + 0.3 + i * (x1 - x0 - 0.8) / n
            b.turned([(0.2, x), (0.232, x + 0.018), (0.2, x + 0.036)], STEEL.but(tint=(0.4, 0.4, 0.4)), 14, axis="x")
        # The big wheel and its pinion.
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
    """A clinker skiff that will not go to sea again. Its bow looks out over the slip mouth."""
    x, z0, z1 = (q["x0"] + q["x1"]) / 2, q["z0"], q["z1"]
    l, half = z1 - z0, (q["x1"] - q["x0"]) / 2 - 0.05
    s = np.linspace(0, 1, 15)  # bow to stern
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
        with b.own(12):  # Eight planks to a side, each lapped over the one below, with a line of copper nails along the lap.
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
            # Outside faces out, inside faces in.
            d = np.cross(p[7, 3] - p[6, 3], p[6, 4] - p[6, 3])[0] * k
            out = d > 0
            if out: p, w = p[::-1], w[::-1]
            b.grid(p, w, mat, "map", THING)
        top = hull(k)[:, -1]
        b.tube([(a[0], a[1] + 0.01, a[2]) for a in top], 0.032, WOOD, 6, step=None)
        b.rng.bit_generator.advance(4)  # as two battens did that stood here
    # Transom.
    e = [hull(-1)[-1], hull(1)[-1]]
    for flip in (False, True):
        p = np.stack(e if not flip else e[::-1], 0) + (0, 0, 0.0 if not flip else -0.03)
        b.grid(p, p[..., :2], paint if not flip else inside, "map", THING, normal=np.broadcast_to((0, 0, 1 if not flip else -1), p.shape))
    for t in (0.3, 0.52, 0.76):
        i = int(t * 14)
        b.box(x - beam[i] * 0.9, x + beam[i] * 0.9, 1.12, 1.16, z0 + l * t - 0.13, z0 + l * t + 0.13, WOOD, lit="map", density=THING)
    b.beam((x, 0.38, z0 + 0.5), (x, 0.38, z1), 0.09, 0.16, WOOD, step=0.9)
    # The cradle it stands on.
    for t in (0.28, 0.72):
        z = z0 + l * t
        b.beam((x - 1.15, 0.12, z), (x + 1.15, 0.12, z), 0.18, 0.24, WOOD, ends=True)
        for k in (-1, 1): b.beam((x + k * 1.0, 0.2, z), (x + k * 0.72, 1.0, z), 0.12, 0.12, WOOD, up=(0, 0, 1), step=0.4)
    for k in (-0.9, 0.9): b.beam((x + k, 0.06, z0 + 0.7), (x + k, 0.06, z1 - 0.3), 0.12, 0.12, IRON)


def nets(b, q):
    """A trawl, thrown on a heap: folds that run down from the top, the mesh of the last one spread over it, the headline with its floats, and rope."""
    x0, x1, z0, z1, h = q["x0"], q["x1"], q["z0"], q["z1"], q["y1"]
    with b.own(44, 1295):
        r = b.rng; f = [(r.uniform(0, 6), k, a) for k, a in ((3, 0.09), (5, 0.08), (8, 0.055), (13, 0.035), (21, 0.018))]
        cx, cz, rx, rz = x0 + 0.42, (z0 + z1) / 2, x1 - x0 - 0.42, (z1 - z0) / 2
        def at(u, t):  # u: from the top (0) down to the hem (1). t: round about, 0..1, from wall to wall
            u, t = np.broadcast_arrays(np.asarray(u, float), np.asarray(t, float)); a = (t - 0.5) * PI * 1.16; k = sum(m * np.sin(a * n + p + u * 1.6) for p, n, m in f)
            reach = u * (1 + 0.55 * k * u ** 0.7); y = h * 0.93 * np.clip(1 - u ** 1.9, 0, 1) ** 0.72 * (1 + 0.8 * k * np.sin(np.clip(u, 0, 1) * PI)) + 0.05 * np.sin(u * 9 + a * 2) * np.sin(u * PI)
            return np.stack([np.maximum(cx + np.cos(a) * reach * rx, x0 + 0.01), np.maximum(y, 0.004), cz + np.sin(a) * reach * rz], -1)
        U, T = np.meshgrid(np.linspace(0, 1, 20) ** 0.85, np.linspace(0, 1, 74), indexing="ij"); p = at(U, T)
        n = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)); up = np.sign(n[8, 37, 1]) or 1; n = n * up / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9); n[0] = (0, 1, 0)
        uv = np.stack([U * 1.3, T * 3.6], -1); fold = np.gradient(np.gradient(p[..., 1], axis=1), axis=1); dark = np.asarray(NET.tint) * (np.clip(0.8 - fold * 22, 0.25, 1.15) * np.interp(U, (0, 0.8, 1), (1, 0.9, 0.55)))[..., None]
        flip = (lambda v: v) if up > 0 else (lambda v: v[:, ::-1])
        b.grid(flip(p), flip(uv), NET, normal=flip(n), tint=flip(dark))
        twine = NET.but(tint=(0.42, 0.62, 0.55))
        for i in range(17):  # the mesh, both ways
            for way in (-1, 1):
                t = np.linspace(0.06, 0.97, 15); w = (0.16 + i * 0.042) + way * (t - 0.5) * 0.3
                b.tube(at(t, np.clip(w, 0, 1)) + (0.004, 0.012, 0), 0.0045, twine, 3, step=None)
        for t, c in ((np.linspace(0.05, 0.62, 30), 0.42), (np.linspace(0.35, 0.98, 34), 0.78)):  # the headline
            line = at(c + 0.1 * np.sin(t * 17), t) + (0, 0.03, 0); b.tube(line, 0.013, ROPE, 6, step=None)
            for c_ in line[2::4]:
                with b.at(*(c_ + (0, 0.03, 0)), r.uniform(0, 3), r.uniform(-0.4, 0.4)): b.turned([(0.012, -0.052), (0.042, -0.046), (0.058, -0.02), (0.058, 0.02), (0.042, 0.046), (0.012, 0.052)], CORK.but(tint=CORK.tint * r.uniform(0.5, 0.95)), 11, axis="z")


# ---------------------------------------------------------------- outside
def outside(b, L):
    B, S = L["BUILDING"], L["SLIP"]
    with b.room("outside"):
        for axis, at, mid, side, a0, a1, top in (("x", B["z0"], -17.2, -1, B["x0"], 2, 5.8), ("x", B["z0"], -17.2, -1, 2, B["x1"], 7.7), ("z", B["x0"], -22.2, -1, B["z0"], B["z1"], 5.8), ("x", B["z1"], 17.6, 1, B["x0"], -4, 5.8), ("x", B["z1"], 17.6, 1, -4, B["x1"], 7.7), ("z", B["x1"], 22.6, 1, B["z0"], B["z1"], 7.7)):
            face(b, L, axis, at, mid, side, a0, a1, [(-1.2, top, NIGHT)], FAR)
        # The slip runs on between two arms of stone.
        k = 3.2 / 19
        b.rect((S["x0"], -12 * k, -17), (7, 0, 0), (0, -7 * k, -7), SLIME, density=10)
        for x0, x1 in ((5.9, 6.5), (13.5, 14.1)): b.box(x0, x1, -3.3, 0.1, -25, -17.4, Mat("stained", (0.5, 0.55, 0.55), wet=1), faces="xXzY", lit="map", density=9)
        ground(b, L)
        # Piles that once held a jetty.
        for x, z, h in ((-17, -27, 0.9), (-14.6, -28, 1.5), (-12.2, -28.6, 0.3), (-6.4, -29, 1.2), (-3.9, -29.4, 0.5), (18.4, -27, 1.4), (20.6, -28.4, 0.8), (26, -29, 1.2), (31, -6, 1.1), (31.5, -2.6, 0.4)):
            b.tube([(x, -3.4, z), (x + b.rng.uniform(-0.2, 0.2), h, z + b.rng.uniform(-0.2, 0.2))], 0.17, WOOD.but(tint=(0.6, 0.6, 0.5), wet=1), 9, step=1.2, caps=True)
        wreck(b, -3.6, 33.5)  # one sees her from the cold store and the boiler house too


def above(b, L):
    """What only an eye outside sees, in a shot from the sea: the roofs, the gables and the stacks. A room of its own, that nobody inside ever draws."""
    B = L["BUILDING"]
    x0, x1, z0, z1 = B["x0"], B["x1"], B["z0"], B["z1"]
    low, high, mid, west, cross = 5.8, 7.7, 1.2, 2.0, -4.0  # eaves, and where the low part ends: at x = west before z = mid, at x = cross behind it
    top, ridge = 11.4, (west + x1) / 2
    tin = ROOF.but(tint=(0.36, 0.38, 0.42), wet=0.9)

    def slab(o, u, v, mat=tin, step=1.5): b.rect(o, u, v, mat, lit="vertex", step=step)

    def gable(xs, ys, z, side, base):
        """A piece of brick wall under a roof line: from the height `base` up to the line."""
        n = max(2, round(abs(xs[-1] - xs[0]) / 0.8)); x = np.linspace(xs[0], xs[-1], n + 1); y = np.interp(x, xs, ys)
        if side < 0: x, y = x[::-1], y[::-1]
        p = np.stack([np.stack([x, np.full(n + 1, base), np.full(n + 1, z)], -1), np.stack([x, y, np.full(n + 1, z)], -1)], 1)
        b.grid(p, p[..., :2], NIGHT, normal=np.broadcast_to([0, 0, side], p.shape))

    with b.room("above"):
        # Saw teeth over the hall and the cold store: each goes up from the west and falls away in a wall of dirty panes.
        wide, up = (west - x0) / 4, 1.95
        for i in range(4):
            a, c, end = x0 + i * wide, x0 + (i + 1) * wide, z1 if i < 3 else mid
            slab((a, low, end), (wide, up, 0), (0, 0, z0 - end))
            slab((c, low, end), (0, 0, z0 - end), (0, up, 0), Mat("stained", (0.2, 0.23, 0.27), rough=0.4, wet=1))
            for z in np.arange(z0 + 0.1, end, 1.6): b.beam((c + 0.03, low, z), (c + 0.03, low + up, z), 0.07, 0.07, DARK, step=2)
            b.beam((c + 0.05, low + up, z0 - 0.1), (c + 0.05, low + up, end + 0.1), 0.16, 0.1, DARK, step=3)
            gable([a, c], [low, low + up], z0, -1, low - 0.01); gable([a, c], [low, low + up], end, 1, low - 0.01)
        # The wall in the step between the low roofs and the high ones.
        wall_rect(b, "z", west, -1, z0, mid, low - 0.02, high, NIGHT, lit="vertex"); wall_rect(b, "z", cross, -1, mid, z1, low - 0.02, high, NIGHT, lit="vertex"); wall_rect(b, "x", mid, -1, cross, west, low - 0.02, high, NIGHT, lit="vertex")
        # The gable over the slipway and the boiler house, and a flat roof beside it.
        over = 0.22; fall = (top - high) / (ridge - west); drop = over * fall
        long = z1 - z0 + 2 * over
        slab((west - over, high - drop, z1 + over), (ridge - west + over, top - high + drop, 0), (0, 0, -long)); slab((ridge, top, z1 + over), (x1 - ridge + over, high - top - drop, 0), (0, 0, -long))
        gable([west, ridge, x1], [high, top, high], z0, -1, high - 0.01); gable([west, ridge, x1], [high, top, high], z1, 1, high - 0.01)
        slab((cross, high, z1), (west - cross + 0.2, 0, 0), (0, 0, mid - z1), YARD)
        b.beam((ridge, top + 0.03, z0 - over), (ridge, top + 0.03, z1 + over), 0.3, 0.09, DARK, step=3)
        for z, s in ((z0 - over, -1), (z1 + over, 1)):  # boards along the edge of the roof
            for a, c in ((west - over, ridge), (x1 + over, ridge)): b.beam((a, high - drop - 0.08, z), (c, top - 0.08, z), 0.05, 0.24, WOOD.but(tint=(0.5, 0.5, 0.46), wet=1), step=2)
        for x in (cross, x1 + over): b.tube([(x, high - drop - 0.05, z0 if x > 0 else mid), (x, high - drop - 0.05, z1)], 0.09, DARK, 6, step=4)
        # Two iron stacks, where the flues of the boilers come through. Wires hold them.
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
        # Cowls on the ridge that turn in the wind, and a tank on legs.
        for z in (-12.5, -4.5):
            with b.at(ridge, 0, z): b.turned([(0.5, top - 0.2), (0.42, top + 0.5), (0.34, top + 0.55), (0.62, top + 0.75), (0.66, top + 1.05), (0.2, top + 1.35), (0.02, top + 1.4)], DARK, 12)
        tx, tz = -1.2, 6.4
        for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)): b.beam((tx + i * 1.25, high, tz + j * 1.25), (tx + i * 1.0, high + 2.7, tz + j * 1.0), 0.14, 0.14, DARK, step=1.4)
        for i, j, k, l in ((-1, -1, 1, -1), (1, -1, 1, 1), (1, 1, -1, 1), (-1, 1, -1, -1)):
            b.beam((tx + i * 1.22, high + 0.3, tz + j * 1.22), (tx + k * 1.02, high + 2.4, tz + l * 1.02), 0.05, 0.05, DARK, step=1.5)
        with b.at(tx, 0, tz):
            b.turned([(0.02, high + 2.7), (1.6, high + 2.7), (1.64, high + 5.1), (1.8, high + 5.1), (0.9, high + 5.75), (0.02, high + 6.0)], PLANKS.but(tint=(0.42, 0.4, 0.38), wet=1), 18, smooth=False)
            for y in (3.0, 3.8, 4.7): b.turned([(1.63, high + y), (1.69, high + y), (1.69, high + y + 0.07), (1.63, high + y + 0.07)], RUST, 18, smooth=False)
        # Pipes that bring the rain down, away from every window.
        for x, h, z, s in ((-22.1, low, z0, -1), (-14.7, low, z0, -1), (2.4, high, z0, -1), (22.4, high, z0, -1), (-22.1, low, z1, 1), (-3.7, high, z1, 1), (22.4, high, z1, 1), (5.2, high, z1, 1)):
            b.tube([(x, h - 0.1, z + s * 0.12), (x, 0.3, z + s * 0.12), (x, 0.12, z + s * 0.3)], 0.06, DARK, 6, step=1.6)


def wreck(b, x, z):
    """The last boat that came back, on her side on the rocks: a dead hull, a wheelhouse, a mast with what is left of its wires."""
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
        b.tube([(0, 6.2, 1.42), (0.3, 3.6, 1.7), (0.15, 2.4, 1.9)], 0.02, ROPE, 4, step=1)  # one that came loose


def outside_ground(L, x, z):
    B, S = L["BUILDING"], L["SLIP"]
    d = np.hypot(np.maximum(np.maximum(B["x0"] - x, 0), x - B["x1"]), np.maximum(np.maximum(B["z0"] - z, 0), z - B["z1"]))
    flat, end = L["SHORE"]["flat"], L["SHORE"]["end"]
    return np.maximum(L["SEABED"], L["APRON"] - np.maximum(0, d - flat) * (L["APRON"] - L["SEABED"]) / (end - flat)), d


def noise(x, z, f, seed):
    """Smooth value noise."""
    r = np.random.default_rng(seed).random((64, 64))
    u, v = x * f, z * f
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    a, c = u - i, v - j
    a, c = a * a * (3 - 2 * a), c * c * (3 - 2 * c)
    g = lambda p, q: r[p % 64, q % 64]
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - c) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * c


def ground(b, L):
    B, S = L["BUILDING"], L["SLIP"]
    xs, zs = np.arange(-37, 38.1, 0.72), np.arange(33, -34.1, -0.72)
    x, z = np.meshgrid(xs, zs, indexing="ij")
    y, d = outside_ground(L, x, z)
    rough = (noise(x, z, 0.9, 1) - 0.5) * 0.5 + (noise(x, z, 2.1, 2) - 0.5) * 0.22 + np.maximum(0, noise(x, z, 0.33, 3) - 0.62) * 2.6 * np.clip((d - 2.5) / 3, 0, 1)
    # Even under the windows, where they climb.
    calm = np.ones_like(x)
    for w in L["WINDOWS"]:
        a, c = np.array(w["at"])[[0, 2]], np.array(w["outside"])[[0, 2]]
        t = np.clip(((x - a[0]) * (c[0] - a[0]) + (z - a[1]) * (c[1] - a[1])) / max(((c - a) ** 2).sum(), 1e-6), 0, 1)
        calm = np.minimum(calm, np.clip((np.hypot(x - a[0] - t * (c[0] - a[0]), z - a[1] - t * (c[1] - a[1])) - 1.0) / 1.6, 0.18, 1))
    y = y + rough * calm * np.clip(d / 0.8, 0, 1)
    # Under the walls it dives, or it would lie in the floor of the rooms.
    depth = np.minimum(np.minimum(x - B["x0"], B["x1"] - x), np.minimum(z - B["z0"], B["z1"] - z))
    y = y - 0.3 * np.clip(depth / 0.1, 0, 1)
    p = np.stack([x, y, z], -1)
    from mesh import triangles
    t = triangles(*x.shape)
    c = p.reshape(-1, 3)[t].mean(1)
    inside = (c[:, 0] > B["x0"] + 0.4) & (c[:, 0] < B["x1"] - 0.4) & (c[:, 2] > B["z0"] + 0.4) & (c[:, 2] < B["z1"] - 0.4)
    slip = (c[:, 0] > S["x0"] - 0.3) & (c[:, 0] < S["x1"] + 0.3) & (c[:, 2] < B["z0"] + 2) & (c[:, 2] > -24.8)
    b.grid(p, p[..., ::2], ROCK, tris=t[~(inside | slip)])


# ---------------------------------------------------------------- lamps
def lamps(b, L):
    x, y, z = L["SIGNALS"]["tide"]["at"]  # the tide lamp turns in the game; here is what it stands on: a plate at the wall, two arms, a pipe with its cable
    with b.room("packing"):
        b.box(1.93, 2.0, y - 0.42, y - 0.06, z - 0.12, z + 0.12, IRON, faces="xXzZyY", density=30)
        for s in (-0.07, 0.07): b.beam((1.94, y - 0.36, z + s), (x, y - 0.19, z + s * 0.6), 0.03, 0.03, IRON, step=0.5)
        b.box(x - 0.12, x + 0.12, y - 0.2, y - 0.165, z - 0.12, z + 0.12, IRON, faces="xXzZyY", density=30)
        b.tube([(1.96, y - 0.06, z), (1.96, y + 0.2, z), (1.96, y + 0.3, z + 0.1), (1.96, y + 0.3, z + 2.6), (1.96, 5.4, z + 2.7)], 0.014, DARK, 5, step=0.6)
    for l in L["LAMPS"]:
        x, y, z = l["at"]
        glow = Mat("stained", l["color"], glow=1.0)
        yaw = np.arctan2(-l["dir"][0], -l["dir"][2])
        with b.room(l["zone"] if L["BUILDING"]["z0"] < z else "outside"):
            if l["kind"] == "pendant":
                top = 5.6 if l["zone"] == "packing" else 7.5
                prop(b, "pendant", x, y + 1.42, z, 0.4)
                b.tube([(x, y + 1.38, z), (x, top, z)], 0.008, DARK, 5, step=0.8)
                b.lump((x, y + 0.13, z), (0.11, 0.15, 0.11), glow, 10, 7, 0)
            elif l["kind"] == "tube":
                prop(b, "tube", x, y + 0.68, z, 0, scale=0.9)
                b.tube([(x - 0.46, y + 0.1, z), (x + 0.46, y + 0.1, z)], 0.02, glow, 8, step=0.3)
            elif l["kind"] in ("wall", "red"):
                f = np.array([-np.sin(yaw), -np.cos(yaw)])
                q = "red" if l["kind"] == "red" else "wall"
                # Back to the face of the wall.
                k = 0.2 if l["kind"] == "wall" else 0.22
                prop(b, "wall", x - f[0] * k, y + 0.05, z - f[1] * k, yaw)
                b.lump((x - f[0] * (k - 0.085), y - 0.0, z - f[1] * (k - 0.085)), (0.1, 0.17, 0.1), glow, 10, 7, 0)
            elif l["kind"] == "flood":
                f = np.array([-np.sin(yaw), -np.cos(yaw)])
                wall = 5.0 - z if abs(f[1]) > 0.7 else 22.4 - x
                f = np.round(f)
                prop(b, "flood", x - f[0] * wall, y + 0.12, z - f[1] * wall, np.arctan2(-f[0], -f[1]), scale=1.25)
                b.lump((x - f[0] * (wall - 0.3), y - 0.12, z - f[1] * (wall - 0.3)), (0.3, 0.07, 0.3), glow, 12, 6, 0)


# ---------------------------------------------------------------- what the shift of 1961 left
def floor(b, x0, x1, z0, z1, mat, stains):
    """A floor in one piece. Where a stain lies its grid is fine enough to carry it. stains: x0, x1, z0, z1, step, and how much darker or paler the floor is at a place."""
    lines = lambda lo, hi, k: np.unique(np.round(np.concatenate([[lo, hi], *(np.linspace(q[k], q[k + 1], max(2, round((q[k + 1] - q[k]) / q[4])) + 1) for q in stains)]), 4))
    X, Z = np.meshgrid(lines(x0, x1, 0), lines(z0, z1, 2)[::-1], indexing="ij"); k = np.ones(X.shape + (3,))
    for a0, a1, c0, c1, _, shade in stains:
        q = np.asarray(shade(X, Z), float); q = q if q.ndim == 3 else q[..., None]
        k *= np.where(((X > a0) & (X < a1) & (Z > c0) & (Z < c1))[..., None], q, 1)
    p = np.stack([X, np.zeros_like(X), Z], -1)
    b.grid(p, np.stack([X, -Z], -1), mat, "map", FLOOR, normal=np.broadcast_to((0, 1, 0), p.shape), tint=mat.tint * k)


def trail(t):
    """The way from the slip to the dock shutter."""
    return np.stack([10 * (1 - t) ** 2 + 2 * 7.2 * t * (1 - t) + 2.5 * t**2, -4.9 * (1 - t) ** 2 + 2 * -3.0 * t * (1 - t) + -2.6 * t**2 + 0.12 * np.sin(t * 17)], -1)


def worn(L, zone):
    """What years, coal and salt water did to the floor of a room."""
    clip = np.clip
    if zone == "packing":  # worn pale where they went to and fro, and nobody has scrubbed along the wall since
        return [(-22, 2, -3.3, 1, 0.3, lambda X, Z: 1 + 0.4 * np.exp(-(((Z + 2.05) / 0.5) ** 2)) * clip((X + 21) / 1.5, 0, 1) * clip((1.4 - X) / 1.5, 0, 1) * (0.6 + 0.8 * noise(X, Z, 1.6, 3)) - 0.45 * clip(1 - np.abs(Z - 1) / 0.9, 0, 1) * (0.5 + 0.8 * noise(X, Z, 1.1, 5)))]
    if zone == "cold":  # along the gutter, and under the rack of the shift
        run = lambda X, Z: 1 - 0.62 * clip(1.25 - np.abs(X + 13.1) / (0.45 + 0.5 * noise(X * 0 + 3, Z, 0.9, 8)), 0, 1) * (0.55 + 0.6 * noise(X, Z, 1.7, 4))
        blood = lambda X, Z: 1 - clip(1.1 - np.hypot((X + 7.4) / 0.9, (Z - 13) / 2.2), 0, 1)[..., None] * (0.4, 0.78, 0.84) * clip(noise(X, Z, 2.2, 6) * 1.6, 0, 1)[..., None]
        return [(-14.6, -11.6, 1.8, 17.0, 0.27, run), (-8.5, -6.3, 10.6, 15.4, 0.22, blood)]
    if zone == "boiler":  # coal that they trod in, and ash before the doors of the fires
        q = props_of(L, "coal-bunker")[0]; fires = [l["at"][0] for l in L["LAMPS"] if l["kind"] == "fire"]
        def dust(X, Z):
            coal = clip(1.25 - np.hypot(np.maximum(0, np.maximum(q["x0"] - X, X - q["x1"])), np.maximum(0, np.maximum(q["z0"] - Z, Z - q["z1"]))) / 1.9, 0, 1)
            way = clip(1 - np.abs(Z - 14.6 - 0.35 * np.sin(X * 0.7)) / 0.95, 0, 1) * clip((X - 0.5) / 2, 0, 1) * clip((15.6 - X) / 1.6, 0, 1)
            k = 1 - 0.78 * clip(np.maximum(coal, way * 0.72) * (0.5 + 0.9 * noise(X, Z, 1.9, 7)), 0, 1)[..., None] * np.ones(3)
            for x in fires:
                a = (clip(1.15 - np.hypot((X - x) / 0.75, (Z - 13.2) / 0.85), 0, 1) * clip(0.4 + noise(X, Z, 3.1, 9), 0, 1))[..., None]; k = k * (1 - a) + np.array((1.6, 1.5, 1.4)) * a
            return 1 + (k - 1) * clip(np.minimum(np.minimum(X + 3.5, 17.5 - X), np.minimum(17.3 - Z, Z - 6.4)) / 0.7, 0, 1)[..., None]
        return [(-3.5, 17.5, 6.4, 17.3, 0.4, dust)]
    way = trail(np.linspace(0, 1, 60))  # something came up the slip and went in at the shutter, and it was not clean
    def silt(X, Z):
        d = np.sqrt(((np.stack([X, Z], -1)[..., None, :] - way) ** 2).sum(-1)).min(-1) / (0.75 + 0.5 * noise(X, Z, 2.6, 12))
        edge = np.exp(-(((d - 0.62) / 0.22) ** 2)); wet = clip(1.3 - d * 2.4, 0, 1)
        return 1 + edge[..., None] * (0.62, 0.68, 0.42) - wet[..., None] * (0.7, 0.62, 0.66)
    return [(2.42, 11.2, -4.98, -1.2, 0.19, silt)]


def tin(b, x, y, z, r=0.078, h=0.17, label=None, yaw=0, pitch=0, roll=0, inside=None):
    """A tin for fish. label: the colour of the paper round it. inside: it is open, and this is what one sees in it."""
    with b.at(x, y, z, yaw, pitch, roll):
        b.turned([(r, 0), (r, h)], TIN, 8)
        b.disc((0, h - (0.004 if inside is None else 0.008), 0), (0, 1, 0), r, TIN if inside is None else SKIN.but(tint=inside, rough=1.0, wet=0.0), 8)
        if roll or pitch: b.disc((0, 0, 0), (0, -1, 0), r, TIN, 8)
        if label is not None: b.turned([(r + 0.002, h * 0.16), (r + 0.002, h * 0.82)], Mat("concrete", label, rough=0.55, scale=0.2), 8)


def boot(b, x, y, z, yaw, k=1.0, lies=False):
    """A sea boot of rubber. It looks to -Z."""
    m = RUBBER.but(tint=(0.2, 0.2, 0.21), rough=0.5)
    with b.at(x, y + (0.055 if lies else 0), z, yaw, 0, PI / 2 if lies else 0, k):
        b.lump((0, 0.045, -0.055), (0.105, 0.1, 0.27), m, 9, 6, 0.02)
        b.box(-0.045, 0.045, 0, 0.03, 0.0, 0.085, m, faces="xXZ", step=1)
        lean = b.rng.uniform(-0.02, 0.02)
        b.tube([(0, 0.05, 0.03), (0, 0.13, 0.035), (0, 0.25, 0.035), (lean, 0.36, 0.04)], [0.05, 0.05, 0.062, 0.068], m, 10, step=None)
        b.disc((lean, 0.35, 0.04), (0, 1, 0), 0.064, m.but(tint=0.02), 10)


def left(b, L):
    b.rng = rng = np.random.default_rng(6161)  # of its own, so that nothing else in the house moves for it
    red, ochre = (1.5, 0.28, 0.16), (1.9, 1.25, 0.4)
    with b.room("packing"):
        # Tins, packed and never shipped, and the ones that were still on the belt under the windows.
        q = props_of(L, "tins")[0]
        x0, x1, z0, z1 = q["x0"], q["x1"], q["z0"], q["z1"]
        for z in (z0 + (z1 - z0) / 4, z0 + (z1 - z0) * 3 / 4): pallet(b, (x0 + x1) / 2 + 0.06, 0, z, x1 - x0 - 0.12, (z1 - z0) / 2 - 0.04)
        i, j = np.indices((8, 12)); high = 7 - (j < 3) * 2 - ((j < 5) & (i < 4)) - (i + j < 2) - (rng.random(i.shape) < 0.14)
        near = np.pad(high, 1); near[-1] = 9  # how high they stand round each: the wall is behind the last row
        low = np.minimum.reduce([near[:-2, 1:-1], near[2:, 1:-1], near[1:-1, :-2], near[1:-1, 2:]])
        for i, j in np.ndindex(high.shape):
            for k in range(high[i, j]):
                if k < min(low[i, j], high[i, j] - 1): continue  # nobody sees this one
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
        # Insulation comes in sheets: a batten on every joint, and frost along it.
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
        # A gutter down the middle aisle, and what ran into it.
        b.rect((-13.1 - 0.14, 0.004, 17.0), (0.28, 0, 0), (0, 0, -15.2), TREAD.but(tint=(1.0, 1.2, 1.3), wet=1.0, frost=0.3), density=FLOOR)
    with b.room("boiler"):
        # The bench opposite the fires. The seat is at the wall. The boots stand before it, dry since 1961, and inside its box on purpose:
        # whatever stands on the floor has to stop people.
        q = props_of(L, "bench")[0]; x0, x1, z0, z1, h = q["x0"], q["x1"], q["z0"], q["z1"], q["y1"]
        for z in (z1 - 0.34, z1 - 0.17): b.box(x0, x1, h - 0.035, h, z, z + 0.15, WOOD.but(tint=(1.3, 1.0, 0.75)), lit="map", density=THING, along="x")
        for x in np.linspace(x0 + 0.15, x1 - 0.15, 4): b.beam((x, 0, z1 - 0.18), (x, h - 0.035, z1 - 0.18), 0.05, 0.28, WOOD, up=(0, 0, 1), step=0.3)
        x = x0 + 0.2
        for i in range(9):
            turn = rng.normal(0, 0.12); z = z0 + 0.15 + rng.uniform(0, 0.03)
            if i == 6: boot(b, x, 0, z, turn); boot(b, x + 0.2, 0, z + 0.05, 1.1, lies=True)
            elif i != 4:  # one place in the row is empty
                boot(b, x, 0, z, turn, k := rng.uniform(0.92, 1.06)); boot(b, x + 0.13, 0, z + rng.uniform(-0.02, 0.02), turn + rng.normal(0, 0.1), k)
            x += 0.42
        b.box(x0, x1, 1.72, 1.84, z1 - 0.03, z1, WOOD.but(tint=(1.1, 0.9, 0.7)), faces="xXyYz", lit="map", density=THING, along="x")
        for i, x in enumerate(np.linspace(x0 + 0.25, x1 - 0.25, 9)):
            b.tube([(x, 1.8, z1 - 0.03), (x, 1.78, z1 - 0.1), (x, 1.82, z1 - 0.12)], 0.007, IRON, 5, step=None)
            if i in (0, 3, 7): lantern(b, x, 1.45, z1 - 0.12)
            elif i in (1, 5, 8):  # a cap
                m = Mat("concrete", [(0.3, 0.32, 0.4), (0.5, 0.42, 0.3), (0.22, 0.24, 0.24)][i % 3], scale=0.2)
                b.lump((x, 1.74, z1 - 0.11), (0.26, 0.11, 0.2), m, 12, 6, 0.04); b.lump((x + 0.02, 1.69, z1 - 0.19), (0.2, 0.02, 0.12), m, 9, 4, 0.02)
            elif i in (2, 6):  # a towel
                s, t = np.meshgrid(np.linspace(0, 1, 8), np.linspace(0, 1, 9), indexing="ij")
                p = np.stack([x + (t - 0.5) * (0.12 + 0.24 * np.minimum(1, s * 4)), 1.79 - s * 0.75 + 0.03 * np.sin(t * 7), z1 - 0.09 + 0.02 * np.sin(t * 15 + i) * s], -1)
                b.grid(p[:, ::-1], np.stack([s, t], -1), Mat("concrete", (2.2, 2.1, 1.9), scale=0.3))
        for x, lid in ((x0 + 0.9, 0), (x0 + 2.6, 1)):  # what they had with them to eat
            with b.at(x, h, z1 - 0.18, 0.3 - lid): b.box(-0.12, 0.12, 0, 0.1, -0.075, 0.075, PAINT.but(rough=0.6, tint=(1.0, 1.1, 1.6)), faces="xXzZY", step=0.2)
            with b.at(x + 0.24, h, z1 - 0.17): b.turned([(0.035, 0), (0.035, 0.085)], Mat("tiles", (1.0, 1.05, 1.1), rough=0.6, scale=0.3), 10); b.disc((0, 0.08, 0), (0, 1, 0), 0.033, DARK.but(tint=0.05), 10)
        barrow(b, props_of(L, "barrow")[0])
        # Coal that fell.
        q = props_of(L, "coal-bunker")[0]
        for _ in range(70):
            side, t = rng.integers(3), rng.random(); far = rng.exponential(0.16) + 0.03
            x, z = ((q["x0"] + t * 2.4, q["z1"] + far), (q["x0"] - far, q["z0"] + t * 3), (q["x1"] + far, q["z1"] - t * 0.9))[side]
            k = rng.uniform(0.025, 0.055) if far > 0.12 else rng.uniform(0.04, 0.09)
            b.lump((x, k * 0.32, z), (k * 1.2, k * 0.8, k), COAL, 6, 4, 0.14)
    with b.room("slipway"):
        drying(b, L)
        # Two oars and a hook for boats, on brackets.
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


def trough(b, q):
    """Where they washed: a trough of enamel under the pipes on the west wall, a tap for each."""
    x0, x1, z0, z1, h = q["x0"], q["x1"], q["z0"], q["z1"], q["y1"]; long, deep = z1 - z0, h - 0.3
    white = Mat("enamel", (0.42, 0.44, 0.42), scale=0.6, wet=0.7); old = white.but(tint=(0.34, 0.33, 0.26))
    b.box(x0, x1, deep, h, z0, z1, white, faces="XzZ", lit="map", density=THING)
    b.rect((x0, deep + 0.03, z1 - 0.05), (x1 - x0 - 0.05, 0, 0), (0, 0, 0.1 - long), white.but(tint=(0.26, 0.24, 0.18), wet=1.0), density=THING)
    b.rect((x1 - 0.05, deep, z0), (0, 0, long), (0, h - deep, 0), old, density=THING); b.rect((x1 - 0.05, h, z1), (0.05, 0, 0), (0, 0, -long), white, lit="vertex", step=0.4)
    for z in (z0, z1 - 0.05): b.box(x0, x1 - 0.05, h - 0.001, h, z, z + 0.05, white, faces="Y", step=0.3)
    with b.own(13):  # the rim, rolled over, with round corners
        c, k = 0.06, np.linspace(0, PI / 2, 5); X, Z0, Z1 = x1 - 0.02, z0 + 0.02, z1 - 0.02
        b.tube([(x0, h, Z0), *[(X - c + np.sin(t) * c, h, Z0 + c - np.cos(t) * c) for t in k], *[(X - c + np.cos(t) * c, h, Z1 - c + np.sin(t) * c) for t in k], (x0, h, Z1)], 0.03, white, 10, step=0.4)
    b.rect((x0, deep, z0 + 0.05), (x1 - x0 - 0.05, 0, 0), (0, h - deep, 0), old, lit="vertex", step=0.3); b.rect((x0, deep, z1 - 0.05), (0, h - deep, 0), (x1 - x0 - 0.05, 0, 0), old, lit="vertex", step=0.3)
    for z in np.linspace(z0 + 0.2, z1 - 0.2, 4): b.beam((x1 - 0.08, 0, z), (x1 - 0.08, deep, z), 0.05, 0.05, DARK, up=(1, 0, 0), step=0.3); b.beam((x0, deep - 0.03, z), (x1 - 0.05, deep - 0.03, z), 0.05, 0.05, DARK)
    pipe(b, [(x0 + 0.06, 1.35, z0 + 0.15), (x0 + 0.06, 1.35, z1 - 0.15)], 0.022, STEEL)  # fed by the two that come down from the main
    for i, z in enumerate(np.linspace(z0 + 0.35, z1 - 0.35, 5)):
        b.tube([(x0 + 0.06, 1.35, z), (x0 + 0.06, 1.28, z), (x0 + 0.14, 1.25, z), (x0 + 0.2, 1.25, z), (x0 + 0.22, 1.18, z)], 0.011, STEEL, 6, step=None); valve(b, x0 + 0.06, 1.4, z, 0, 0, 0.035)
        if i in (1, 3): b.lump((x1 - 0.03, h + 0.02, z + 0.2), (0.05, 0.035, 0.085), Mat("tiles", (1.0, 0.85, 0.5), rough=0.8, scale=0.1), 7, 5, 0.05)
    pipe(b, [(x1 - 0.27, deep, z1 - 0.5), (x1 - 0.27, 0.12, z1 - 0.5), (x0, 0.12, z1 - 0.5)], 0.035, DARK)
    prop(b, "tub", x1 - 0.27, 0, z0 + 0.8, 1.0)


def lantern(b, x, y, z):
    """A storm lantern, cold. It hangs by its bow from 0.33 m above y."""
    with b.at(x, y, z):
        b.turned([(0.06, 0), (0.065, 0.01), (0.065, 0.05), (0.03, 0.07)], RUST.but(rough=0.7), 12)
        b.turned([(0.03, 0.07), (0.046, 0.11), (0.03, 0.17)], Mat("stained", (0.5, 0.6, 0.6), rough=0.15), 12)
        b.turned([(0.035, 0.17), (0.04, 0.18), (0.022, 0.22), (0.03, 0.225), (0.0, 0.24)], RUST.but(rough=0.7), 12)
        for s in (-1, 1): b.tube([(s * 0.062, 0.03, 0), (s * 0.062, 0.18, 0), (s * 0.03, 0.2, 0)], 0.005, RUST, 4, step=None)
        a = np.linspace(0, PI, 7); b.tube([(np.cos(t) * 0.062, 0.18 + np.sin(t) * 0.15, 0) for t in a], 0.003, STEEL, 4, step=None)


def barrow(b, q):
    """An iron barrow, half full, and the shovel still in it. It stands along z, the wheel to the bunker's far end."""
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
    """A net hung up to dry along the west wall of the slipway, from the rail under the roof down to the heap on the floor."""
    q = props_of(L, "nets")[0]; r = np.random.default_rng(12); m = Mat("wood", (0.95, 1.4, 1.15), rough=0.8, scale=0.35)
    za, zb, top = -10.35, -5.3, 4.9
    def at(s, t):  # s along the wall, t down
        sag = 0.42 * np.abs(np.sin(s * PI * 3)) ** 1.0 * (1 - t) ** 2; narrow = (s - 0.5) * (1 - 0.52 * np.minimum(1, t / 0.55) ** 1.4) + 0.5
        y = (top - sag) * (1 - t) + (0.5 + 0.3 * np.sin(s * PI)) * t
        x = 2.56 + 0.05 * np.sin(s * 19 + t * 3) * (1 - t) + 0.62 * np.clip((t - 0.55) / 0.45, 0, 1) ** 1.6 * (0.55 + 0.45 * np.sin(s * PI)) + 0.035 * np.sin(s * 47 + 2) * t
        return np.stack([x, y, za + (zb - za) * narrow], -1)
    n, k = 30, 20
    for i in range(-k, n + 1, 2):  # two ways across, so that the holes are diamonds
        for way in (1, -1):
            j = np.arange(0, k + 1); s = (i + j) if way > 0 else (n - i - j); ok = (s >= 0) & (s <= n)
            if ok.sum() > 1: b.tube(at(s[ok] / n, j[ok] / k), 0.008, m, 3, step=None)
    t = np.linspace(0, 1, 37); edge = at(t, t * 0); b.tube(edge, 0.014, ROPE, 5, step=None)
    for s in (0, 1): b.tube(at(np.full(14, float(s)), np.linspace(0, 1, 14)), 0.011, ROPE, 4, step=None)
    for s in np.arange(0.03, 1, 0.055): b.lump(at(np.array(s), np.array(0.012)), (0.1, 0.1, 0.13), CORK, 8, 6, 0.03)
    for s in (0, 1 / 3, 2 / 3, 1):
        p = at(np.array(s), np.array(0.0)); b.tube([tuple(p), (2.5, 5.2, p[2])], 0.01, ROPE, 4, step=None)
