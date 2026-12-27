"""Gaffer, the harpoon gun of the slipway gang. The strapped-on bottle of air, the barbed iron and the butt with a hole in it are after "Harpoon rifle" by Horizzon, CC BY 4.0.
Its idea: a gaffer is a foreman, and a gaff is a hook on a pole. So the bottle wears a foreman's bowler hat, and below it a moustache of two gaff hooks lashed together.
All of it is built anew here, with real edges, so it needs `pip install bpy`. Nothing of the model's pictures is used."""
import math
import os
import sys
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
import metal
metal.AXIS = 0.028
from metal import *
from engrave import FONTS, Plate, curve, smooth
from finish import Bench
from shop import N, Mesh, lathe, mix, noise, relay, scratches, shaded, tone, write

TO = sys.argv[2]
Y0 = metal.AXIS
BOLT, ROUND = np.array([0.028, 0.030, -0.030]), np.array([0, 0.028, -0.36])
TX, TY, TR = -0.0425, 0.0260, 0.0190        # the bottle of air: its axis and how thick it is
PARTS, made, HOLES, ROPES = {}, [], [], {}
number = lambda name: PARTS.setdefault(name, len(PARTS))
box = lambda x0, x1, y0, y1, z0, z1: flat([(z0, y0), (z1, y0), (z1, y1), (z0, y1)], x0, x1)


def add(name, *meshes):
    m = Mesh.join(*meshes)
    m.part = np.full(len(m.pos), number(name))
    made.append(m)
    return m


def facing_to(m, way, at):
    """Something made around z that looks along -z is turned until it looks along `way`, and put at `at`."""
    way = unit(np.asarray(way, float))
    a = unit(np.cross([0, 0, 1.0] if abs(way[2]) < 0.9 else [0, 1.0, 0], way))
    turn = np.stack([a, np.cross(-way, a), -way])
    m.pos, m.nor = m.pos @ turn + np.asarray(at, float), m.nor @ turn
    return facing(m)


def screw(at, way, r=0.0034, high=0.0010, turn=0.4, sides=12):
    """A slotted head. The slot is real, so it is dark by itself."""
    c, s, w, l = math.cos(turn), math.sin(turn), r * 0.17, r * 1.3
    o = join(rod(r, -high, 0.0010, sides, 0, 0), solid([[(a * c - b * s, a * s + b * c, h) for a, b in ((-l, -w), (l, -w), (l, w), (-l, w))] for h in (-high - 0.01, -high + min(0.00075, high * 0.8))]))
    HOLES.append([*at, r * 0.8])
    seen = way[0] < 0.5 and way[1] > -0.5           # nobody looks at the others from close by
    return facing_to(finished(o, 0.00028 if seen else 0, y=0), way, at)


def rivet(at, way, r=0.0022, high=0.0011, sides=12):
    return facing_to(facing(lathe([(0.0006, r), (0, r), (-high * 0.45, r * 0.90), (-high * 0.85, r * 0.58), (-high, 0.00001)], sides, (0, 0, r * 6, r * 1.8), crease=70)), way, at)


def nut(at, way, r=0.0034, high=0.0030, turn=0.0, stud=0.0, washer=True, fine=14):
    """A hexagon with its corners turned off, on a washer. stud: the end of the bolt that looks out of it."""
    six = lambda q, z: np.c_[circle(q, 6, 0, 0) @ np.array([[math.cos(turn), math.sin(turn)], [-math.sin(turn), math.cos(turn)]]), np.full(6, z)]
    o = join(solid([six(r * 1.12, 0.0003), six(r * 1.12, -high)]), solid([np.c_[circle(q, fine, 0, 0), np.full(fine, z)] for z, q in ((0.0010, r * 1.3), (-high * 0.72, r * 1.3), (-high - 0.0002, r * 0.98))]), how='INTERSECT')
    if stud:
        o = join(o, solid([np.c_[circle(q, 10, 0, 0), np.full(10, z)] for z, q in ((-high * 0.5, r * 0.55), (-high - stud + 0.0004, r * 0.55), (-high - stud, r * 0.40))]), how='UNION')
    out = [facing_to(finished(o, 0.0002 if fine > 12 else 0, y=0, segments=1), way, at)]
    if washer:
        out.append(facing_to(facing(lathe([(0.0004, r * 1.38), (-0.0005, r * 1.38), (-0.0007, r * 1.3), (-0.0007, r * 0.9)], 12, (0, 0, r * 8, r), crease=30)), way, at))
    return Mesh.join(*out)


def pieces(m, long=0.120):
    """Something long in pieces on the sheet, or one line of twine decides how sharp the whole gun is."""
    k = int(np.ptp(m.uv.reshape(-1, 2), 0).argmax())
    m.uv = m.uv.copy()
    m.uv[..., k] += 5.0 * np.floor(m.uv[..., k].mean(1) / long)[:, None]
    return m


def rope(name, points, r, sides=8, lay=None, up=(0, 1, 0), closed=False):
    """A line of three strands. The strands are cut into it later, by the way along it and around it. points: close together."""
    m, _ = sweep(points, r, sides, up=up)
    p = np.asarray(points, float)
    way = unit(np.gradient(p, axis=0))
    a, side = np.asarray(up, float), []
    for w in way:
        a = unit(a - w * (a @ w))
        side.append(a)
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    # Dense enough that every dot of the sheet finds its place along the line.
    t = np.arange(0, far[-1], 0.0002)
    dense = lambda q: np.stack([np.interp(t, far, q[:, k]) for k in range(3)], 1)
    ROPES.setdefault(name, []).append((dense(p), unit(dense(np.array(side))), unit(dense(way)), t + 0.013 * len(ROPES[name]), lay or r * 7.0, r))
    ends = [lid(p[i] + r * 0.98 * (np.cos(q)[:, None] * side[i] + np.sin(q)[:, None] * np.cross(way[i], side[i])), way[i] * s) for i, s in ((0, -1), (-1, 1)) for q in [np.linspace(0, 2 * math.pi, sides, endpoint=False)]] if not closed else []
    return add(name, pieces(m), *ends)


# ================================================================ breech: a piece of steam pipe
breech = rod(0.0226, -0.1772, 0.0420, 64)
slot = flat(rect(-0.0350, 0.0052, 0.0259, 0.0341, 0.0036), 0.0080, 0.04)
add('breech', finished(join(breech, rod(0.0160, -0.0420, 0.0600, 40), slot), 0.0006, segments=1))
# In the slot: the seat of the valve and its pin, which the hammer strikes, and a spring.
add('seat', turned([(-0.0380, 0.0001), (-0.0380, 0.0030), (-0.0405, 0.0034), (-0.0405, 0.0110), (-0.0415, 0.0116), (-0.0415, 0.0160)], 24, crease=30))
# The two flanges that are bolted together, with packing between them.
add('flange', turned([(-0.1765, 0.0220), (-0.1765, 0.0290), (-0.1773, 0.0298), (-0.1822, 0.0298), (-0.1828, 0.0292), (-0.1828, 0.0270)], 40, crease=30), turned([(-0.1842, 0.0270), (-0.1842, 0.0292), (-0.1848, 0.0298), (-0.1897, 0.0298), (-0.1905, 0.0290), (-0.1905, 0.0240), (-0.1920, 0.0225)], 40, crease=30))
add('packing', turned([(-0.1826, 0.0286), (-0.1844, 0.0286)], 40))
for i in range(6):
    a = math.radians(30 + 60 * i)
    x, y = math.sin(a) * 0.0263, Y0 + math.cos(a) * 0.0263
    add('nuts', nut((x, y, -0.1765), (0, 0, 1), 0.0030, 0.0030, i * 1.3, 0, False, 12), nut((x, y, -0.1905), (0, 0, -1), 0.0030, 0.0028, i * 0.9 + 0.4, 0.0020, False, 12))
# ---------------------------------------------------------------- barrel, with its brass mouth
add('barrel', turned([(-0.1915, 0.0225), (-0.2500, 0.0225), (-0.3335, 0.0225)], 64))
add('mouth', turned([(-0.3260, 0.0225), (-0.3260, 0.0250), (-0.3268, 0.0258), (-0.3290, 0.0258), (-0.3298, 0.0252), (-0.3312, 0.0252), (-0.3320, 0.0260), (-0.3556, 0.0260), (-0.3564, 0.0254), (-0.3578, 0.0254), (-0.3586, 0.0264), (-0.3600, 0.0271), (-0.3622, 0.0271), (-0.3638, 0.0262), (-0.3642, 0.0245), (-0.3634, 0.0222), (-0.3612, 0.0192), (-0.3580, 0.0168), (-0.3550, 0.0157)], 44, crease=34))
bore = turned([(-0.3550, 0.0157), (-0.3535, 0.0150), (-0.2480, 0.0150)], 36, crease=30)
add('bore', bore, lid(np.c_[circle(0.0150, 24), np.full(24, -0.2480)], (0, 0, -1)))

# ---------------------------------------------------------------- the brass sign on the breech, bent around it
SIGN = (-0.27, -0.0665, 0.0236)             # the angle of its middle, its middle along the gun, how far out
half, long = 0.62, 0.0232
arc = np.linspace(SIGN[0] - half, SIGN[0] + half, 15)
ring = lambda r, z: np.vstack([np.c_[np.sin(arc) * r, Y0 + np.cos(arc) * r, np.full(15, z)], np.c_[np.sin(arc[::-1]) * 0.0220, Y0 + np.cos(arc[::-1]) * 0.0220, np.full(15, z)]])
add('sign', finished(solid([ring(SIGN[2], z) for z in (SIGN[1] - long, SIGN[1] + long)]), 0.0003))
for s in (-1, 1):
    for z in (-1, 1):
        a = SIGN[0] + s * (half - 0.085)
        add('pegs', rivet((math.sin(a) * SIGN[2], Y0 + math.cos(a) * SIGN[2], SIGN[1] + z * (long - 0.0022)), (math.sin(a), math.cos(a), 0), 0.0012, 0.0007, 9))

# ---------------------------------------------------------------- the end cap, brass
teeth = np.linspace(0, 2 * math.pi, 64, endpoint=False)
wave = np.where(np.arange(64) % 2, 0.0246, 0.0240)
cap = solid([np.c_[np.sin(teeth) * (wave + o), Y0 + np.cos(teeth) * (wave + o), np.full(64, z)] for z, o in ((0.0408, -0.0008), (0.0416, 0), (0.0504, 0), (0.0512, -0.0008))])
add('cap', finished(cap, 0, smooth_=20), turned([(0.0545, 0.0100), (0.0545, 0.0226), (0.0537, 0.0234), (0.0514, 0.0234), (0.0510, 0.0230)], 44), turned([(0.0409, 0.0232), (0.0395, 0.0236), (0.0372, 0.0236), (0.0366, 0.0230), (0.0366, 0.0224)], 44))

# ================================================================ the bottle of air
tank = [(0.0165, 0.0060), (0.0165, 0.0078), (0.0158, 0.0086), (0.0150, 0.0088), (0.0142, 0.0104), (0.0126, 0.0131), (0.0098, 0.0158), (0.0060, 0.0178), (0.0015, 0.0188), (-0.0035, TR), (-0.1290, TR), (-0.1335, 0.0188), (-0.1375, 0.0177), (-0.1410, 0.0157), (-0.1434, 0.0130), (-0.1448, 0.0104), (-0.1455, 0.0090), (-0.1466, 0.0084), (-0.1480, 0.0084)]
add('tank', turned(tank, 48, y=TY, x=TX, crease=36))
# ---------------------------------------------------------------- two straps, each bent around pipe and bottle, with a bolt between them
for k, z in enumerate((-0.0140, -0.1320)):
    wide = 0.0058
    s = join(rod(0.0251, z - wide, z + wide, 48), rod(TR + 0.0023, z - wide, z + wide, 44, TX, TY), bar(rounded([(-0.0170, 0.0490), (-0.0370, 0.0455), (-0.0370, 0.0085), (-0.0170, 0.0085)], [0.001, 0.001, 0.001, 0.001], 3), z - wide, z + wide), how='UNION')
    s = join(s, bar([(-0.0236, 0.0575), (-0.0218, 0.0575), (-0.0218, 0.0370), (-0.0236, 0.0370)], z - 0.02, z + 0.02))
    if not k:           # the rear one is only a saddle: the handle needs the other side
        s = join(s, rod(0.0222, z - 0.02, z + 0.02, 24), box(-0.0105, 0.04, -0.04, 0.09, z - 0.02, z + 0.02))
    add('straps', finished(s, 0.0006, y=Y0))
    add('nuts', nut((-0.0290, 0.0471, z), (-0.17, 1, 0), 0.0032, 0.0032, 0.3 + k, 0.0016))
    for h in (0.0400, 0.0125):
        add('screws', screw((TX - (TR + 0.0022) * math.cos((h - TY) / 0.022), TY + (TR + 0.0022) * math.sin((h - TY) / 0.022), z), (-math.cos((h - TY) / 0.022), math.sin((h - TY) / 0.022), 0), 0.0028, 0.0009, 0.7 + h * 90 + k))
# ---------------------------------------------------------------- the valve in front of it: brass, with a wheel that looks at us, and a pipe into the breech
VZ = -0.1640
v = join(rod(0.0090, -0.1755, -0.1505, 28, TX, TY), facing_rod := solid([np.c_[np.full(28, x), c[:, 1], c[:, 0]] for x, c in ((TX - 0.0135, circle(0.0068, 28, VZ, TY)), (TX + 0.0100, circle(0.0068, 28, VZ, TY)))]), how='UNION')
add('valve', finished(v, 0.0006, y=TY, x=TX, segments=1), turned([(-0.1750, 0.0060), (-0.1760, 0.0060), (-0.1764, 0.0066), (-0.1792, 0.0066), (-0.1800, 0.0058), (-0.1806, 0.0030), (-0.1806, 0.0001)], 6, y=TY, x=TX))
add('valve', nut((TX, TY, -0.1478), (0, 0, -1), 0.0094, 0.0046, 0.2, 0, False), nut((TX + 0.0092, TY, VZ), (1, 0, 0), 0.0072, 0.0046, 0.1, 0, False), nut((TX - 0.0122, TY, VZ), (-1, 0, 0), 0.0058, 0.0036, 0.35, 0, False))
add('stem', facing_to(facing(lathe([(0.0010, 0.0022), (-0.0070, 0.0022)], 14, (0, 0, 0.014, 0.008))), (-1, 0, 0), (TX - 0.0150, TY, VZ)))
WX = TX - 0.0205                              # the wheel, cast iron
t = np.linspace(0, 2 * math.pi, 31)
add('wheel', sweep(np.stack([np.full(31, WX), TY + np.cos(t) * 0.0118, VZ + np.sin(t) * 0.0118], -1), 0.0019 * (1 + 0.10 * np.cos(5 * t)), 8, up=(1, 0, 0))[0], facing_to(facing(lathe([(0.0022, 0.0042), (-0.0014, 0.0042), (-0.0020, 0.0036), (-0.0020, 0.0010)], 20, (0, 0, 0.026, 0.007))), (-1, 0, 0), (WX, TY, VZ)))
for i in range(5):
    a = i * 2 * math.pi / 5 + 0.3
    q = np.array([[0.0002, 0.0030], [0.0010, 0.0062], [0.0006, 0.0090], [0, 0.0112]])
    add('wheel', sweep(np.stack([WX + q[:, 0], TY + math.cos(a) * q[:, 1], VZ + math.sin(a) * q[:, 1]], -1), np.array([0.0015, 0.0012, 0.0012, 0.0015]), 7, up=(1, 0, 0))[0])
add('nuts', nut((WX - 0.0018, TY, VZ), (-1, 0, 0), 0.0024, 0.0020, 0.2, 0.0010, False))
way = bent([(TX + 0.0130, TY, VZ), (-0.0150, TY, VZ)], 0.004)
add('pipe', sweep(bend([(TX + 0.0120, TY, VZ), (TX + 0.0160, TY, VZ), (-0.0200, TY + 0.0005, VZ)], 5), 0.0037, 14)[0], nut((-0.0232, TY + 0.0005, VZ), (-1, 0, 0), 0.0064, 0.0030, 0.6, 0, False))

# ---------------------------------------------------------------- the gauge: how much work is in it
GW = unit(np.array([-0.16, 0.44, 0.88]))
GR = unit(np.cross([0, 1.0, 0], GW))
GU = np.cross(GW, GR)
GC = np.array([TX + 0.0002, 0.0535, 0.0290])
DIAL = 0.0138


def at_gauge(m):
    turn = np.stack([-GR, GU, -GW])
    m.pos, m.nor = m.pos @ turn + GC, m.nor @ turn
    return facing(m)


add('gauge', at_gauge(facing(lathe([(0.0090, 0.0001), (0.0090, 0.0105), (0.0080, 0.0135), (0.0062, 0.0146), (-0.0030, 0.0146), (-0.0034, 0.0156), (-0.0040, 0.0164), (-0.0062, 0.0167), (-0.0076, 0.0165), (-0.0086, 0.0158), (-0.0088, 0.0150), (-0.0082, 0.0143), (-0.0068, 0.0139)], 40, (0, 0, 0.095, 0.045), crease=38))))
disc = circle(0.0140, 44, 0, 0)
add('dial', lid(GC + disc[:, :1] * GR + disc[:, 1:] * GU + GW * 0.0068, GW))
NEEDLE = math.radians(98)
d, e = np.array([math.sin(NEEDLE), math.cos(NEEDLE)]), np.array([math.cos(NEEDLE), -math.sin(NEEDLE)])
hand = [d * 0.0108, d * 0.0060 + e * 0.00042, e * 0.00062, -d * 0.0035 + e * 0.0011, -d * 0.0048, -d * 0.0035 - e * 0.0011, -e * 0.00062, d * 0.0060 - e * 0.00042]
add('needle', finished(solid([[GC + p[0] * GR + p[1] * GU + GW * h for p in hand] for h in (0.0074, 0.0078)]), 0, round_=False), at_gauge(facing(lathe([(-0.0070, 0.0016), (-0.0083, 0.0016), (-0.0087, 0.0012), (-0.0088, 0.0001)], 16, (0, 0, 0.01, 0.003)))))
# Its foot: a bent brass pipe out of the end of the bottle.
add('pipe', sweep(bend([(TX, TY, 0.0140), (TX, TY + 0.0005, 0.0190), (TX, TY + 0.0060, 0.0235), GC - GW * 0.0125, GC - GW * 0.0080], 12), 0.0042, 14)[0], nut((TX, TY, 0.0160), (0, 0, 1), 0.0070, 0.0034, 0.2, 0, False), at_gauge(nut((0, 0, 0.0104), (0, 0, 1), 0.0062, 0.0028, 0.1, 0, False)))

# ================================================================ the bowler and the moustache, cast in brass and laid around the bottle
MID, EZ = 0.38, -0.0730                      # how far up around the bottle its middle lies, and where along it


def around(a, b, h):
    """Millimetres to the right, up and out of the field on the bottle -> its place."""
    w, r = MID + np.asarray(b) / 1000 / TR, TR + np.asarray(h) / 1000
    a, w, r = np.broadcast_arrays(np.asarray(a, float), w, r)
    return np.stack([TX - r * np.cos(w), TY + r * np.sin(w), EZ + a / 1000], -1)


pw = lambda x, q: np.sign(x) * np.abs(x) ** q
TILT = math.radians(-7)
tilt = lambda a, b: (a * math.cos(TILT) - (b - 2) * math.sin(TILT), 2 + a * math.sin(TILT) + (b - 2) * math.cos(TILT))


def crown(q, p):
    w, b = 13.4 * pw(np.cos(p), 0.62), -1.6 + 18.2 * pw(np.sin(p), 0.92)
    a, b = tilt(w * pw(np.sin(q), 0.90), b)
    return around(a, b, -0.4 + 4.9 * pw(np.cos(q), 0.72) * pw(np.cos(p), 0.42))


hat = skin(crown, np.linspace(-math.pi / 2, math.pi / 2, 23), np.linspace(0.0, math.pi / 2 - 0.02, 14))
add('hat', outward(hat, lambda p: np.broadcast_to(around(0, 6, -4), p.shape)))
brim = bend(np.array([(-22.6, 7.4, 0), (-22.4, 4.6, 0), (-20.0, 1.6, 0), (-14.0, -0.6, 0), (-7.0, -1.9, 0), (0, -2.3, 0), (7.0, -1.9, 0), (14.0, -0.6, 0), (20.0, 1.6, 0), (22.4, 4.6, 0), (22.6, 7.4, 0)], float), 41)
t = np.linspace(-1, 1, 41)
rr = 0.00100 + 0.00085 * (1 - np.abs(t) ** 2.5)
rr[[0, -1]] = 0.0004
rr[[1, -2]] = 0.0008
a, b = tilt(brim[:, 0], brim[:, 1])
high = 2.0 + 2.2 * (1 - np.abs(t) ** 3)
add('brim', sweep(around(a, b, high), rr, 10, up=(0, 1, 0), wide=1.35)[0])
# The bow on its band.
bow = []
for s in (-1, 1):
    q = np.array([(9.0 + s * 0.2, 2.9), (9.0 + s * 1.3, 3.2), (9.0 + s * 2.6, 3.4), (9.0 + s * 3.0, 3.4)])
    a, b = tilt(q[:, 0], q[:, 1])
    bow.append(sweep(around(a, b, 4.6 - 0.30 * (q[:, 0] - 7.5)), np.array([0.0007, 0.0013, 0.0016, 0.0010]), 8)[0])
add('band', *bow)
# Two gaff hooks for a moustache.
for s in (-1, 1):
    q = bend(np.array([(-1.5, -7.2, 0), (3.0, -7.8, 0), (9.0, -10.4, 0), (15.0, -13.2, 0), (20.4, -13.6, 0), (24.6, -10.9, 0), (25.9, -6.6, 0), (24.2, -2.9, 0), (20.9, -1.9, 0)], float), 30)
    t = np.linspace(0, 1, 30)
    r = np.interp(t, [0, 0.10, 0.26, 0.45, 0.66, 0.84, 0.95, 1.0], [1.7, 2.1, 2.45, 2.05, 1.65, 1.15, 0.55, 0.06])
    add('hooks', sweep(around(s * q[:, 0], q[:, 1] + (0.35 if s > 0 else -0.35), r * 0.95 + 0.1), r / 1000, 9, up=(0, 1, 0))[0])
for i in range(7):
    q = np.linspace(-0.25, math.pi + 0.25, 10)
    rope('tie', around(-3.9 + 1.3 * i + 0.25 * np.cos(q), -7.6 - 3.1 * np.cos(q), 0.2 + 4.7 * np.sin(q)), 0.00068, 6, up=(0, 0, 1), closed=True)

# ================================================================ forend, and the lashing that keeps it there
f = np.linspace(-math.pi / 2, math.pi / 2, 17)


def forend(t, shrink=0.0):
    """Its outline across the gun: a trough around the barrel."""
    w, d = 0.0226 + 0.0006 * math.sin(t * math.pi) - 0.0012 * t ** 3 - shrink, 0.0370 + 0.0014 * math.sin(t * math.pi) - 0.0050 * t ** 3 - shrink
    k = (np.abs(np.sin(f)) ** 2.5 + np.abs(np.cos(f)) ** 2.5) ** (-1 / 2.5)
    out = np.c_[np.sin(f) * k * w, 0.0172 - np.cos(f) * k * d]
    g = np.linspace(math.radians(122), math.radians(238), 11)
    return np.vstack([[(-w, 0.0180)], out[1:-1], [(w, 0.0180)], np.c_[np.sin(g) * 0.0227, Y0 + np.cos(g) * 0.0227]])


wood = solid([np.c_[forend(t), np.full(28, -0.1935 - 0.1265 * t)] for t in np.linspace(0, 1, 9)])
for s in (-1, 1):
    ends = [(-0.2080, 0.0002), (-0.2110, 0.0032), (-0.2180, 0.0048), (-0.2830, 0.0048), (-0.2890, 0.0032), (-0.2920, 0.0002)]
    wood = join(wood, solid([np.c_[circle(r, 18, s * 0.0264, 0.0010), np.full(18, z)] for z, r in ends]))
add('forend', finished(wood, 0.0011, y=0.0, round_=False, segments=2))
add('shoe', finished(solid([np.c_[forend(t, k), np.full(28, z)] for z, t, k in ((-0.3195, 1.0, -0.0008), (-0.3240, 1.0, -0.0008), (-0.3252, 1.0, 0.0004))]), 0.0005, y=0.0, round_=False))
hull = np.vstack([forend(0.93, -0.0012)[:18:2], np.c_[np.sin(q := np.linspace(math.radians(112), math.radians(-112), 17)) * 0.0238, Y0 + np.cos(q) * 0.0238]])
hull = hull[np.r_[True, np.linalg.norm(np.diff(hull, axis=0), axis=1) > 5e-4]]
many = 6
line = np.vstack([np.c_[hull, -0.3020 - 0.00225 * (i + np.arange(len(hull)) / len(hull))] for i in range(many)])
rope('lashing', line, 0.00116, 6, up=(0, 0, 1))
# The end of it, tucked under and left standing.
rope('lashing', bend(np.array([(-0.0230, 0.0330, -0.3030), (-0.0243, 0.0320, -0.3000), (-0.0247, 0.0290, -0.2960), (-0.0243, 0.0240, -0.2935), (-0.0240, 0.0200, -0.2940)]), 9), 0.00112, 7)

# ================================================================ below: lock, guard, trigger, grip
saddle = [(-0.0142, -0.0100), (0.0142, -0.0100), (0.0142, 0.0040), (0.0172, 0.0100), (0.0212, 0.0170), (-0.0212, 0.0170), (-0.0172, 0.0100), (-0.0142, 0.0040)]
lock = join(bar(rounded(saddle, [0.0016, 0.0016, 0.004, 0.004, 0, 0, 0.004, 0.004], 4), -0.0990, 0.0340), flat(rounded([(-0.0990, 0.0180), (-0.0990, 0.0050), (-0.0880, -0.0100), (0.0230, -0.0100), (0.0340, 0.0010), (0.0340, 0.0180)], [0, 0.003, 0.006, 0.003, 0.004, 0], 5), -0.03, 0.03), how='INTERSECT')
lock = join(lock, flat(rect(-0.0790, 0.0080, -0.0066, 0.0030, 0.0020, 4), -0.0152, 0.0152), how='UNION')
lock = join(lock, rod(0.0222, -0.12, 0.06, 40), tall(oblong(0.0038, 0.0150, 0.0015, 3, z=-0.0480), -0.02, 0.0040))
add('lock', finished(lock, 0.0006, y=0.0, round_=False, segments=1))
for s in (-1, 1):
    add('screws', *[screw((s * 0.0152, -0.0018, z), (s, 0, 0), 0.0028, 0.0008, z * 70 + s) for z in (-0.0740, 0.0030)], screw((s * 0.0142, -0.0060, 0.0170), (s, 0, 0), 0.0026, 0.0007, 0.9 * s))
# The catch: one way is tea, the other is work.
CATCH = (-0.0310, -0.0018)
lever_ = join(flat(circle(0.0042, 28, *CATCH), -0.0182, -0.0150), flat(rounded([(CATCH[0] - 0.0004, CATCH[1] + 0.0024), (CATCH[0] - 0.0100, CATCH[1] + 0.0030), (CATCH[0] - 0.0125, CATCH[1] + 0.0012), (CATCH[0] - 0.0100, CATCH[1] - 0.0010), (CATCH[0] - 0.0004, CATCH[1] - 0.0024)], [0, 0.001, 0.0014, 0.001, 0], 5), -0.0178, -0.0162), how='UNION')
add('catch', finished(lever_, 0.0003, y=0.0, round_=False, segments=1), rivet((-0.0182, CATCH[1], CATCH[0]), (-1, 0, 0), 0.0020, 0.0007), rivet((-0.0178, CATCH[1] + 0.0010, CATCH[0] - 0.0098), (-1, 0, 0), 0.0017, 0.0016))
blade = rounded([(-0.0520, -0.0060), (-0.0425, -0.0060), (-0.0420, -0.0150), (-0.0440, -0.0215), (-0.0480, -0.0290), (-0.0505, -0.0295), (-0.0486, -0.0215), (-0.0482, -0.0150)], [0, 0, 0.01, 0.01, 0.001, 0.0010, 0.012, 0.012], 5)
add('trigger', finished(flat(blade, -0.0031, 0.0031), 0.0011, y=0.0, round_=False))
line = bent([(0, -0.0090, -0.0850), (0, -0.0375, -0.0830), (0, -0.0385, -0.0330), (0, -0.0400, -0.0100), (0, -0.0405, 0.0)], 0.0110, arc=7)
add('guard', sweep(line, 0.0021, 10, up=(0, 0, 1), wide=2.3)[0])
c28 = np.linspace(0, 2 * math.pi, 28, endpoint=False)


def grip(y, out=0.0):
    front = np.interp(y, [-0.10, -0.08, -0.05, -0.030, -0.0088], [0.0012, -0.0027, -0.0086, -0.0135, -0.0190])
    rear = np.interp(y, [-0.10, -0.08, -0.05, -0.032, -0.018, -0.0088], [0.0470, 0.0434, 0.0378, 0.0330, 0.0268, 0.0238])
    w = np.interp(y, [-0.10, -0.075, -0.045, -0.0088], [0.0166, 0.0158, 0.0154, 0.0148]) + out
    k = (np.abs(np.cos(c28)) ** 2.4 + np.abs(np.sin(c28)) ** 2.4) ** (-1 / 2.4)
    return np.c_[np.sin(c28) * k * w, np.full(28, y), (front + rear) / 2 + np.cos(c28) * k * ((rear - front) / 2 + out)]


add('grip', finished(solid([grip(y) for y in np.linspace(-0.0088, -0.0975, 12)]), 0.0008, round_=False))
add('foot', finished(solid([grip(y, o) for y, o in ((-0.0970, 0.0008), (-0.1010, 0.0008), (-0.1024, -0.0015))]), 0.0005, round_=False))

# ================================================================ the reel with the line
RY, RZ, RR = -0.0262, -0.1235, 0.0245
plate_ = lambda x0, x1: solid([np.c_[np.full(40, x), c[:, 1], c[:, 0]] for x, c in ((x0, circle(RR, 40, RZ, RY)), (x1, circle(RR, 40, RZ, RY)))])
for s in (-1, 1):
    p = plate_(*sorted((s * 0.0150, s * 0.0170)))
    for i in range(6):
        a = i * math.pi / 3 + 0.35
        p = join(p, solid([np.c_[np.full(len(c), x), c[:, 1], c[:, 0]] for x, c in ((x, circle(0.0046, 16 if s < 0 else 10, RZ + math.sin(a) * 0.0145, RY + math.cos(a) * 0.0145)) for x in (s * 0.01, s * 0.02))]))
    add('reel', finished(p, 0.0004, y=0.0, round_=False, segments=1))
    # The arms it hangs from, riveted to the strap, and the hub.
    arm = flat(rounded([(RZ - 0.0110, 0.0160), (RZ - 0.0062, RY + 0.0040), (RZ - 0.0068, RY - 0.0040), (RZ, RY - 0.0078), (RZ + 0.0068, RY - 0.0040), (RZ + 0.0062, RY + 0.0040), (RZ + 0.0075, 0.0160)], [0, 0.006, 0.006, 0.006, 0.006, 0.006, 0], 5), *sorted((s * 0.0186, s * 0.0208)))
    add('arms', finished(arm, 0.0005, y=0.0, round_=False, segments=1))
    add('nuts', nut((s * 0.0208, RY, RZ), (s, 0, 0), 0.0042, 0.0032, 0.5, 0.0018))
    add('screws', screw((s * 0.0208, 0.0090, RZ - 0.0020), (s, 0, 0), 0.0026, 0.0008, 1.4))
turns, deep = 9, RR - 0.0052
t = np.linspace(0, 2 * math.pi * turns, turns * 17 + 1)
line = np.stack([-0.0132 + 0.0264 * t / t[-1], RY + deep * np.cos(t), RZ - deep * np.sin(t)], -1)
rope('coil', line, 0.00158, 6, up=(1, 0, 0), lay=0.0090)
add('drum', facing_to(facing(lathe([(0.0150, deep - 0.0008), (-0.0150, deep - 0.0008)], 28, (0, 0, 0.12, 0.03))), (1, 0, 0), (0, RY, RZ)))
# A loose turn over the others, and from there to the eye below the barrel.
t = np.linspace(-0.9, 1.7, 14)
over = np.stack([0.0060 - 0.0040 * (t + 0.9) / 2.6, RY + (deep + 0.0027) * np.cos(t), RZ - (deep + 0.0027) * np.sin(t)], -1)
up_ = bend(np.vstack([over[-1:], [[0.0010, -0.0180, -0.1580], [-0.0010, -0.0080, -0.1720], [-0.0020, -0.0045, -0.1840], [-0.0020, -0.0040, -0.1960]]]), 12)
rope('coil', np.vstack([over, up_[1:]]), 0.00158, 6, up=(1, 0, 0), lay=0.0090)
t = np.linspace(0, 2 * math.pi, 21)
add('eye', sweep(np.stack([-0.0020 + np.cos(t) * 0.0042, -0.0042 + np.sin(t) * 0.0042, np.full(21, -0.1905)], -1), 0.0014, 8, up=(0, 0, 1))[0])
# The crank, with a knob of brass.
CA = np.array([-0.58, 0.81]) * 0.0170          # y, z from the axle
arm = np.array([(RY - CA[0] * 0.28, RZ - CA[1] * 0.28), (RY + CA[0], RZ + CA[1])])
w = unit(arm[1] - arm[0])[::-1] * np.array([1, -1])
q = [(p[1] + s_ * w[1] * r, p[0] + s_ * w[0] * r) for p, s_, r in ((arm[0], 1, 0.0030), (arm[1], 1, 0.0034), (arm[1], -1, 0.0034), (arm[0], -1, 0.0030))]
crank = join(flat(rounded(q, 0.0028, 6), -0.0262, -0.0236), flat(circle(0.0050, 28, RZ, RY), -0.0268, -0.0232), how='UNION')
add('crank', finished(crank, 0.0005, y=0.0, round_=False, segments=1))
add('nuts', nut((-0.0268, RY, RZ), (-1, 0, 0), 0.0030, 0.0022, 0.9, 0.0012, False))
add('knob', facing_to(facing(lathe([(0.0004, 0.0030), (-0.0006, 0.0040), (-0.0030, 0.0036), (-0.0060, 0.0046), (-0.0095, 0.0055), (-0.0120, 0.0052), (-0.0138, 0.0038), (-0.0143, 0.0018), (-0.0143, 0.0001)], 16, (0, 0, 0.030, 0.018), crease=45)), (-1, 0, 0), (-0.0262, RY + CA[0], RZ + CA[1])))

# ================================================================ butt, after the one of the model: thin behind the grip, with a hole near its end
a32 = np.linspace(0, 2 * math.pi, 32, endpoint=False)


def oval(top, low, w):
    c, e = np.cos(a32), np.sin(a32)
    k = (np.abs(c) ** 2.5 + np.abs(e) ** 2.5) ** (-1 / 2.5)
    return np.c_[e * k * w * (1 - 0.26 * smooth(0.05, 1.0, c * k)), (top + low) / 2 + c * k * (top - low) / 2]


BUTT = [(0.0560, 0.0492, 0.0080, 0.0200), (0.0620, 0.0484, 0.0078, 0.0192), (0.0720, 0.0470, 0.0070, 0.0178), (0.0860, 0.0454, 0.0040, 0.0168), (0.1050, 0.0440, -0.0030, 0.0168), (0.1300, 0.0430, -0.0135, 0.0178), (0.1600, 0.0424, -0.0268, 0.0192), (0.1900, 0.0420, -0.0390, 0.0203), (0.2220, 0.0418, -0.0505, 0.0210)]
stock = solid([np.c_[oval(t, l, w), np.full(32, z)] for z, t, l, w in BUTT])
stock = join(stock, flat(rounded([(0.1560, -0.0060), (0.2010, 0.0110), (0.2010, -0.0300), (0.1780, -0.0215)], [0.0060, 0.0070, 0.0070, 0.0070], 6), -0.04, 0.04))
add('butt', finished(stock, 0.0010, y=0.0, round_=False, segments=2))
add('ferrule', finished(solid([np.c_[oval(t, l, w), np.full(32, z)] for z, t, l, w in ((0.0540, 0.0505, 0.0060, 0.0212), (0.0588, 0.0498, 0.0066, 0.0206), (0.0596, 0.0488, 0.0076, 0.0196))]), 0.0005, y=0.0, round_=False))
add('heel', finished(solid([np.c_[oval(0.0418 + o, -0.0505 - o, 0.0210 + o), np.full(32, z)] for z, o in ((0.2210, 0.0008), (0.2262, 0.0008), (0.2280, -0.0012))]), 0.0006, y=0.0, round_=False, segments=1))
# Tarred twine around it, where the wood once split.
turns, line = 7, []
for i in range(turns * 22 + 1):
    z = 0.0755 + 0.0022 * i / 22
    t, l, w = (np.interp(z, [b[0] for b in BUTT], [b[k] for b in BUTT]) for k in (1, 2, 3))
    e = oval(t + 0.0008, l - 0.0008, w + 0.0008)
    line.append((*[np.interp(i % 22 / 22 * 32, np.arange(33), np.r_[e[:, k], e[0, k]]) for k in (0, 1)], z))
rope('whip', np.array(line), 0.00112, 6, up=(0, 0, 1))

# ================================================================ sights
base = join(flat(rounded([(-0.0110, 0.0470), (0.0110, 0.0470), (0.0110, 0.0535), (0.0085, 0.0560), (-0.0060, 0.0560), (-0.0110, 0.0525)], [0, 0, 0.001, 0.002, 0.003, 0.001], 4), -0.0128, 0.0128), rod(0.0224, -0.03, 0.03, 48))
ears = [flat(rounded([(-0.0055, 0.0540), (0.0090, 0.0540), (0.0072, 0.0660), (0.0052, 0.0752), (0.0020, 0.0772), (-0.0010, 0.0752), (-0.0030, 0.0660)], [0, 0, 0.02, 0.003, 0.003, 0.003, 0.02], 5), *sorted((s * 0.0100, s * 0.0126))) for s in (-1, 1)]
add('sight', finished(join(base, *ears, how='UNION'), 0.0005, segments=1))
notch = rounded([(-0.0094, 0.0550), (-0.0094, 0.0686), (-0.0082, 0.0695), (-0.0026, 0.0695), (-0.0020, 0.0663), (0.0020, 0.0663), (0.0026, 0.0695), (0.0082, 0.0695), (0.0094, 0.0686), (0.0094, 0.0550)], [0, 0.0008, 0.0008, 0.0003, 0.0018, 0.0018, 0.0003, 0.0008, 0.0008, 0], 5)
add('leaf', finished(bar(notch, 0.0008, 0.0034), 0.0003, y=0.0, round_=False))
teeth = np.linspace(0, 2 * math.pi, 28, endpoint=False)
r = np.where(np.arange(28) % 2, 0.0050, 0.0045)
wheel = finished(solid([np.c_[np.sin(teeth) * (r + o), np.cos(teeth) * (r + o), np.full(28, z)] for z, o in ((0.0006, 0.0), (-0.0036, 0.0), (-0.0042, -0.0006))]), 0, smooth_=20, y=0)
add('dog', facing_to(wheel, (1, 0, 0), (0.0126, 0.0610, 0.0024)), rivet((0.0168, 0.0610, 0.0024), (1, 0, 0), 0.0020, 0.0009), rivet((-0.0126, 0.0610, 0.0024), (-1, 0, 0), 0.0028, 0.0010))
add('screws', *[screw((s * 0.0074, 0.0560, -0.0030), (0, 1, 0), 0.0019, 0.0006, 0.5 + s) for s in (-1, 1)])
fore = join(flat(rounded([(-0.3530, 0.0500), (-0.3530, 0.0560), (-0.3500, 0.0585), (-0.3460, 0.0590), (-0.3440, 0.0672), (-0.3410, 0.0672), (-0.3395, 0.0590), (-0.3330, 0.0570), (-0.3310, 0.0500)], [0, 0.002, 0.003, 0.003, 0.001, 0.001, 0.003, 0.003, 0], 4), -0.0015, 0.0015), flat(rounded([(-0.3530, 0.0500), (-0.3530, 0.0555), (-0.3505, 0.0575), (-0.3335, 0.0575), (-0.3310, 0.0555), (-0.3310, 0.0500)], [0, 0.001, 0.002, 0.002, 0.001, 0], 3), -0.0056, 0.0056), how='UNION')
add('fore', finished(join(fore, rod(0.0258, -0.40, -0.30, 48)), 0.0004, round_=False, segments=1))
add('bead', turned([(-0.3385, 0.0001), (-0.3389, 0.0012), (-0.3400, 0.0017), (-0.3445, 0.0017), (-0.3452, 0.0012), (-0.3454, 0.0001)], 18, y=0.0678, crease=60))

# ================================================================ what moves: the hammer of the valve with its handle
striker = join(rod(0.0154, -0.0385, 0.0120, 28), *[join(rod(0.02, z - 0.0008, z + 0.0008, 12), rod(0.0146, z - 0.01, z + 0.01, 28)) for z in (-0.0200, 0.0060)], rod(0.0060, -0.05, -0.0345, 16))
add('bolt', finished(striker, 0.0005, segments=1))
stem = [(0.0130, 0.0034), (0.0262, 0.0034), (0.0266, 0.0046), (0.0290, 0.0046), (0.0294, 0.0034), (0.0318, 0.0034), (0.0322, 0.0044), (0.0334, 0.0053), (0.0375, 0.0051), (0.0380, 0.0046), (0.0386, 0.0046), (0.0391, 0.0053), (0.0440, 0.0059), (0.0468, 0.0056), (0.0483, 0.0040), (0.0488, 0.0001)]
add('handle', facing_to(facing(lathe([(-x, r) for x, r in stem], 22, (0, 0, 0.036, 0.050), crease=32)), (1, 0, 0), (0, BOLT[1], BOLT[2])))

# ================================================================ the iron: forged, with three barbs that are ground sharp
g = np.random.default_rng(1851)


def forged(line, sides, rough_, corner=0.0, n=None):
    """A bar drawn out under the hammer: never quite round, never quite straight. line: (z, radius, how square it is)."""
    z, r, sq = np.array(line, float).T
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    k = (np.abs(np.cos(a)) ** 1.0 + np.abs(np.sin(a)) ** 1.0) ** -1.0
    shape_ = 1 + sq[:, None] * (k[None] * 1.18 - 1)
    lump = ndimage.gaussian_filter(g.normal(0, 1, (len(z), sides)), (0.8, 0.8), mode=('nearest', 'wrap')) * rough_
    R = r[:, None] * shape_ + lump * (r[:, None] > 0.002)
    return loft(np.stack([np.sin(a)[None] * R, Y0 + np.cos(a)[None] * R, np.broadcast_to(z[:, None], R.shape)], -1))


shaft = [(z, 0.0063, 0) for z in np.linspace(-0.2880, -0.6330, 22)] + [(-0.6400, 0.0066, 0), (-0.6470, 0.0076, 0), (-0.6530, 0.0088, 0.1), (-0.6600, 0.0094, 0.2), (-0.6690, 0.0096, 0.3), (-0.6780, 0.0097, 0.5), (-0.6860, 0.0098, 0.8), (-0.6930, 0.0094, 1), (-0.7050, 0.0076, 1), (-0.7180, 0.0052, 1), (-0.7300, 0.0026, 1), (-0.7380, 0.0008, 1), (-0.7390, 0.00005, 1)]
add('iron', pieces(forged(shaft, 16, 0.00022), 0.155))
for i in range(3):
    a = 2 * math.pi * i / 3
    out = np.array([math.sin(a), math.cos(a), 0])
    q = bend(np.array([(0.0040, -0.6960, 0), (0.0080, -0.6880, 0), (0.0125, -0.6740, 0), (0.0172, -0.6560, 0), (0.0222, -0.6370, 0), (0.0262, -0.6230, 0), (0.0276, -0.6165, 0)]), 15)
    r = np.interp(np.linspace(0, 1, 15), [0, 0.12, 0.35, 0.65, 0.85, 1], [0.0048, 0.0058, 0.0054, 0.0040, 0.0024, 0.0003])
    p = np.array([0, Y0, 0]) + q[:, :1] * out + q[:, 1:2] * np.array([0, 0, 1])
    add('barbs', sweep(p, r, 12, up=out, wide=0.36)[0])
add('collar', turned([(-0.6290, 0.0062), (-0.6290, 0.0078), (-0.6296, 0.0084), (-0.6330, 0.0084), (-0.6336, 0.0078), (-0.6336, 0.0064)], 24))
# The shackle for the line, seized to the shaft.
t = np.linspace(0, 2 * math.pi * 9, 9 * 12 + 1)
rope('seize', np.stack([np.sin(t) * 0.0074, Y0 + np.cos(t) * 0.0074, -0.5980 - 0.0215 * t / t[-1]], -1), 0.00102, 6, up=(0, 0, 1))
t = np.linspace(0, 2 * math.pi, 21)
add('ring', sweep(np.stack([np.sin(t) * 0.0088, Y0 - 0.0068 - 0.0070 + np.cos(t) * 0.0088 * 0.92, -0.5940 + 0.0035 * np.cos(t)], -1), 0.0015, 7, up=(0, 0, 1))[0])
# What seals it in the barrel: a brass cup behind and a collar of leather in front.
add('piston', turned([(-0.2600, 0.0001), (-0.2600, 0.0132), (-0.2608, 0.0142), (-0.2650, 0.0142), (-0.2656, 0.0134), (-0.2676, 0.0134), (-0.2682, 0.0142), (-0.2724, 0.0142), (-0.2730, 0.0134), (-0.2750, 0.0134), (-0.2756, 0.0142), (-0.2850, 0.0142), (-0.2864, 0.0130), (-0.2884, 0.0090), (-0.2890, 0.0060)], 28, crease=32))
add('leather', turned([(-0.3420, 0.0060), (-0.3420, 0.0110), (-0.3426, 0.0142), (-0.3540, 0.0144), (-0.3552, 0.0138), (-0.3556, 0.0118), (-0.3556, 0.0100)], 24, crease=40), turned([(-0.3550, 0.0104), (-0.3572, 0.0104), (-0.3580, 0.0096), (-0.3584, 0.0060)], 6))

for name in PARTS:
    print(f'  {name:10s}', sum(len(m.pos) for m in made if m.part[0] == number(name)), 'triangles')
mesh = Mesh.join(*made)
print('  altogether', len(mesh.pos), mesh.pos.min((0, 1)).round(4), mesh.pos.max((0, 1)).round(4))
is_ = lambda *names: np.isin(mesh.part, [number(n) for n in names])
MOVES, IRON = ('bolt', 'handle'), ('iron', 'barbs', 'collar', 'seize', 'ring', 'piston', 'leather')
if TO.endswith('.npz'):
    np.savez(TO, pos=mesh.pos, nor=mesh.nor, uv=mesh.uv, part=mesh.part, names=np.array(sorted(PARTS, key=PARTS.get)))
    sys.exit()

# ================================================================ the sheet
WEIGHT = dict(breech=0.85, seat=0.4, flange=0.75, packing=0.7, nuts=0.75, barrel=0.72, mouth=1.0, bore=0.5, sign=2.7, pegs=1.3, cap=0.95, tank=1.30, straps=1.05, screws=1.1, valve=1.0, stem=0.8, wheel=1.1, pipe=0.8, gauge=1.1, dial=3.2, needle=1.6,
              hat=2.3, brim=2.3, band=1.8, hooks=2.1, tie=1.7, forend=0.75, shoe=0.45, lashing=1.0, lock=1.05, catch=1.3, trigger=0.65, guard=0.45, grip=0.42, foot=0.2, reel=0.65, arms=0.7, coil=0.75, drum=0.15, eye=0.6, crank=0.8, knob=0.9,
              butt=0.72, ferrule=0.8, heel=0.3, whip=0.85, sight=1.25, leaf=1.7, dog=1.0, fore=0.9, bead=1.0, bolt=0.6, handle=1.0, iron=0.95, barbs=1.0, collar=0.9, seize=0.95, ring=0.8, piston=0.7, leather=0.7)
names = np.array(sorted(PARTS, key=PARTS.get))


def weight(m):
    w = np.array([WEIGHT[n] for n in names])[m.part]
    f = unit(np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0]))
    of, c = names[m.part], m.pos.mean(1)
    far = np.hypot(c[:, 0], c[:, 1] - Y0)
    # What lies inside, or is turned away from the eye, gets little.
    w = np.where((of == 'breech') & ((far < 0.0165) | (np.abs(f[:, 2]) > 0.8)), 0.35, w)
    w = np.where((of == 'straps') & ((f[:, 0] > 0.5) | (f[:, 1] < -0.6)), 0.4, w)
    w = np.where((of == 'lock') & ((f[:, 1] > 0.3) | (far < 0.0225)), 0.2, np.where((of == 'lock') & (f[:, 0] > 0.4), 0.6, w))
    w = np.where((of == 'forend') & (far < 0.0232), 0.12, w)
    w = np.where((of == 'reel') & (np.abs(np.abs(c[:, 0]) - 0.0150) < 0.0003), 0.35, w)
    return np.where((of == 'butt') & (f[:, 1] < -0.45), 0.4, w)


mesh, sheet, p = relay([(mesh, None)], weight)
sheet.part = sheet.part.astype(np.int16)
part = sheet.part
X, Y, Z = (sheet.pos[..., i] for i in range(3))
NX, NY, NZ = (sheet.nor[..., i] for i in range(3))
on = lambda *n: np.isin(part, [number(q) for q in n])
print('  dots per mm where it counts', round(float(1 / np.median(sheet.mpu[sheet.at[on('tank')]]) / 2000), 2))
# What moves throws no shade on what stays, or it would be left behind there.
body = ~is_(*MOVES, *IRON)
for with_, for_ in ((body, ~on(*MOVES, *IRON)), (body | is_(*MOVES), on(*MOVES)), (is_(*IRON), on(*IRON))):
    p.shade = np.where(for_, shaded(mesh.pick(with_), reach=0.020), p.shade)
print('  shade baked')
WOOD, LINES = ('forend', 'grip', 'butt'), ('coil', 'lashing', 'whip', 'seize', 'tie')
BRASSY = ('mouth', 'sign', 'pegs', 'cap', 'valve', 'pipe', 'gauge', 'hat', 'brim', 'knob', 'bead', 'piston')
COATED, FORGED, OTHER = ('tank', 'wheel'), ('iron', 'barbs'), ('dial', 'needle', 'packing', 'leather', 'band')
wood = on(*WOOD)
metal_ = sheet.on & ~on(*WOOD, *LINES, *OTHER)
p.metal = metal_.astype(np.float32)
b = Bench(sheet, p)
FAR = np.hypot(X, Y - Y0)


def full(k, v):
    out = np.zeros((N, N), np.float32)
    out[k] = v
    return out


def paint(k, much, base=None, rough=None, metal_=None):
    """Paint.to() for the dots of k alone, everything given for those: the sheet is large, and what is worked on is small."""
    much = np.broadcast_to(np.clip(np.asarray(much, np.float32), 0, 1), (int(k.sum()),))
    if base is not None:
        p.base[k] = mix(p.base[k], np.asarray(base, np.float32), much[:, None])
    if rough is not None:
        p.rough[k] = mix(p.rough[k], rough, much)
    if metal_ is not None:
        p.metal[k] = mix(p.metal[k], metal_, much)


chance = lambda k: (b.broad[k], b.middle[k], b.small[k])
b.inside |= on('breech') & (FAR < 0.0163) | on('seat', 'bore', 'drum')
b.wear(metal_ & ~on('bore', 'seat', 'sign', *COATED), mesh, holes=np.array(HOLES))
b.wear(on(*COATED), mesh, sharp=17)       # paint goes from blunt edges too
# No edge is worn the same all along: here and there it is still blue, and corners go first.
part_way = smooth(-0.55, 0.65, 0.9 * b.middle + 0.7 * b.broad)
b.fine *= 0.34 + 0.80 * part_way
b.edge *= 0.40 + 0.75 * part_way
# Slivers where a hole was cut through a round tube are no edges.
k = on('breech') & (FAR > 0.0220) & (Z < -0.0400) & (Z > -0.1720)
b.edge[k], b.fine[k] = 0, 0
print('  worn edges found')


# ================================================================ steel
def steel():
    hands = 0.9 * on('handle', 'catch', 'crank') + 0.5 * on('trigger', 'dog') + 0.15 * on('sight')
    k = on('barrel')
    hands[k] = 0.30 + 0.25 * smooth(-0.215, -0.245, Z[k])
    k = on('breech')
    hands[k] = 0.18 + 0.20 * smooth(0.0, 0.03, Z[k])
    b.blued(metal_ & ~on(*BRASSY, *COATED, *FORGED, 'bolt', 'bore', 'seat', 'hooks', 'reel', 'arms', 'guard', 'shoe', 'foot', 'heel', 'flange', 'ring', 'eye'), hands.astype(np.float32), 0.0, 0.05 + 0.22 * on('barrel', 'breech', 'straps'), keep=0)
    b.blued(on('reel', 'arms', 'guard', 'shoe', 'foot', 'heel', 'ring', 'eye'), 0.35, 0, 0.35, keep=0, base=('#4d4f50', '#524b43'))
    b.blued(on('flange'), 0.1, 0, 0.40, keep=0, base=('#3f4144', '#463f39'))
    # What will be painted has steel under it that was never blued, and has rusted a little wherever the paint has gone.
    b.blued(on(*COATED), 0.2, 0, 0.45, keep=0, base=('#5c5b58', '#5a4d42'))
    # Old oil, dark, wiped along the gun, and brown where the two flanges weep.
    k = on('breech', 'barrel', 'lock') & ~b.inside
    paint(k, 0.55 * smooth(-0.1, 0.8, b.along[k] + 0.5 * b.broad[k]), tone('#24272a'), 0.24)
    paint(k, 0.55 * smooth(0.020, 0.0, np.abs(Z[k] + 0.1835) - 0.006) * smooth(-0.3, 0.7, b.along[k] + 0.5 * b.middle[k]) * smooth(0.020, -0.012, Y[k] - Y0), tone('#3d281b'), 0.58, 0.5)
    # Turned on a lathe, once: the finest of rings.
    k = on('breech', 'barrel', 'mouth', 'cap') & ~b.inside
    b.high[k] += 3.0e-6 * noise(np.stack([Z[k], Z[k] * 0, Z[k] * 0], -1), 0.0007, 2, 61)
    k = on('breech') & b.inside
    paint(k, 1.0, tone('#1a1715'), 0.45, 0.8)


def white():
    b.white(on('bolt', 'handle'), 0.25)
    b.white(on('bore', 'seat'), 0.22)
    k = on('bore', 'seat')
    # Drawn smooth, wet with oil, and black at its end.
    paint(k, 0.25 + 0.65 * smooth(-0.335, -0.265, Z[k]), tone('#14110e'), 0.42, 0.6)
    k = on('bolt', 'handle')
    paint(k, smooth(0.9, 0.45, p.shade[k]) * 0.7, tone('#1a1714'), 0.5, 0.7)
    # The moustache is polished by the sleeve that wipes past it, and dark where it lies on the bottle.
    k = on('hooks')
    paint(k, 1.0, tone('#a5a199') * (1 + 0.12 * b.middle[k] + 0.08 * b.small[k])[:, None], np.clip(0.24 + 0.07 * b.middle[k], 0.12, 1), 1.0)
    paint(k, smooth(0.88, 0.45, p.shade[k]) * 0.85, tone('#1a1612'), 0.6, 0.6)
    paint(k, b.hair[k] * 0.35, tone('#4a4741'), 0.45)


def yellow():
    """Brass that nobody polishes: brown, with bright places where a sleeve or a hand goes."""
    k = on(*BRASSY)
    wide, mid, fine = chance(k)
    edge, line = b.edge[k], b.fine[k]
    paint(k, 1.0, mix(tone('#7d5a2a'), tone('#a87c3a'), smooth(-0.5, 0.6, 0.8 * wide + 0.6 * mid)[:, None]) * (1 + 0.08 * fine)[:, None], np.clip(0.34 + 0.08 * mid + 0.04 * fine, 0.15, 1), 1.0)
    paint(k, smooth(0.35, 1.05, 0.9 * edge + 0.7 * line + 0.35 * mid + 0.15), tone('#d0a253') * (1 + 0.08 * fine)[:, None], 0.25, 1.0)
    paint(k, b.hair[k] * 0.25, tone('#5b4220'), 0.4)
    # Salt water runs green out of the corners.
    paint(k, 0.60 * smooth(0.55, 1.0, mid + 0.4 * wide + 0.75 * smooth(0.9, 0.5, p.shade[k])) * (1 - smooth(0.1, 0.5, line)) * ~np.isin(part[k], [number(n) for n in ('hat', 'brim', 'knob', 'bead')]), tone('#47614f'), 0.74, 0.3)
    paint(k, smooth(0.9, 0.45, p.shade[k]) * 0.8, tone('#1f1509'), 0.62, 0.6)
    k = on('mouth')
    # The mouth is bright from every iron that went in, and scored along.
    inner = smooth(0.0262, 0.0200, FAR[k]) * smooth(-0.352, -0.358, Z[k])
    paint(k, inner * 0.8, tone('#c79a50') * (1 + 0.20 * b.middle[k])[:, None], 0.27, 1.0)
    turn = np.arctan2(X[k], Y[k] - Y0)
    score = smooth(0.50, 0.75, noise(np.stack([turn * 0.0190, turn * 0 + 3.1, Z[k] * 0.03], -1), 0.0011, 2, 57)) * inner
    b.high[k] -= score * 7e-5
    paint(k, score * 0.5, tone('#4a3417'), 0.5)
    # The hat has been touched for luck so often that it is smooth and light on top.
    k = on('hat', 'brim')
    r = np.hypot(TX - X[k], Y[k] - TY) - TR
    paint(k, smooth(0.0018, 0.0048, r + 0.0008 * b.middle[k]) * 0.75, tone('#d2a559') * (1 + 0.07 * b.small[k])[:, None], 0.24, 1.0)


# ================================================================ the bottle: oxblood red, and the lining of a sign painter
def on_bottle(k):
    """Millimetres to the right and up from the middle of the field."""
    return (Z[k] - EZ) * 1000, (np.arctan2(Y[k] - TY, TX - X[k]) - MID) * TR * 1000


def coat():
    k = on(*COATED)
    wide, mid, fine = chance(k)
    at = sheet.pos[k]
    # It chips in sharp flakes from the edges on, and in a few places on the flat. Under it is a grey ground, under that is steel.
    flake = noise(at, 0.0075, 6, 71)
    wheel = part[k] == number('wheel')
    # The straps have chafed it, and so has whatever it was leaned against.
    chafe = np.max([smooth(0.0040, 0.0, np.abs(np.abs(Z[k] - z) - 0.0058)) for z in (-0.0140, -0.1320)], 0) * 0.56
    worn = 1.05 * b.edge[k] + 0.75 * b.fine[k] + 0.68 * flake + 0.28 * wide + 0.10 * noise(at, 0.045, 2, 73) + 0.12 * wheel + chafe
    worn += 0.20 * smooth(-0.128, -0.142, Z[k]) + 0.18 * smooth(0.002, 0.012, Z[k])
    top_ = smooth(0.685, 0.655, worn)
    under = smooth(0.770, 0.735, worn)
    paint(k, under, mix(tone('#57564d'), tone('#6b685c'), smooth(-0.4, 0.5, mid)[:, None]), 0.72, 0.0)
    red = mix(tone('#4a1410'), tone('#691d15'), smooth(-0.6, 0.6, 0.8 * wide + 0.5 * mid)[:, None]) * (1 + 0.07 * fine)[:, None]
    red = mix(red, tone('#7a3a2a'), (0.32 * smooth(0.1, 0.9, wide + 0.4 * mid) * (NY[k] > 0.4))[:, None])
    paint(k, top_, red, np.clip(0.38 + 0.10 * mid + 0.06 * fine, 0.2, 0.9), 0.0)
    b.high[k] += top_ * 9.0e-5 + under * 5.0e-5 + 0.5e-5 * noise(at, 0.0011, 2, 75) * top_
    lined(k, top_)
    down = noise(at * np.array([1, 0.06, 1]), 0.0030, 3, 77)
    paint(k, smooth(0.45, 0.95, down + 0.4 * mid) * 0.38, tone('#1a0f0b'), 0.60)
    paint(k, smooth(0.94, 0.50, p.shade[k]) * 0.80, tone('#0f0a08'), 0.72)
    h = b.hair[k] * top_
    paint(k, h * 0.26, tone('#8a5a4a'), 0.5)
    b.high[k] -= h * 2.0e-5


STENCIL = 'stardos-stencil.woff2'


def line_of(q, words, y, tall, gap, wide, x=0.0, font='plex-condensed-700.woff2'):
    """Letters that keep within `wide` mm: smaller if they have to be."""
    m = q.text(words, x, y, tall, font, gap=gap)
    at = np.nonzero(m.max(0) > 0.3)[0]
    much = (at[-1] - at[0]) / q.fine / wide if at[0] > 0 and at[-1] < q.w - 1 else 1.35
    return m if much <= 1 else line_of(q, words, y, tall / min(much * 1.01, 1.35), gap / min(much * 1.01, 1.35), wide, x, font)


def lined(k, top_):
    """A double line in old gold around the hat, with corners that turn inwards, and which slip it belongs to."""
    a, up = on_bottle(k)
    q = Plate(108, 50, 24)
    gx, gy = np.meshgrid((np.arange(q.w) + 0.5) / 24 - 54, 25 - (np.arange(q.h) + 0.5) / 24)
    x, y, w, h = np.abs(gx), np.abs(gy - 3.3), 47.5, 17.8
    inside = np.minimum(np.minimum(w - x, h - y), np.hypot(w - x, h - y) - 5.2)
    lines = np.maximum(smooth(0.55, 0.42, np.abs(inside)), smooth(0.24, 0.12, np.abs(inside - 1.7)))
    for s in (-1, 1):
        for t in (-1, 1):
            lines = np.maximum(lines, smooth(0.95, 0.75, np.hypot(gx - s * 45.7, gy - 3.3 - t * 16.0)))
    words = [line_of(q, 'SLIP', 10.6, 8.4, 0.6, 15.6, -35.6, STENCIL), line_of(q, 'No. 2', 10.6, 7.2, 0.5, 15.8, 35.8, STENCIL), line_of(q, 'MIND', 0.2, 6.4, 0.5, 14.0, -35.8, STENCIL), line_of(q, 'THE LINE', 0.2, 4.6, 0.32, 16.0, 35.6, STENCIL)]
    q.touch = ndimage.gaussian_filter(np.maximum.reduce([lines, *words]), 1.1).astype(np.float32)
    touch = b.lay(q, on(*COATED), full(k, a), full(k, up))[1][k] * (part[k] == number('tank')) * (np.abs(NZ[k]) < 0.5)
    at = sheet.pos[k]
    keep = smooth(-0.10, 0.02, 0.8 * noise(at, 0.0050, 5, 81) + 0.3 * noise(at, 0.0012, 2, 82) - 0.45 * b.edge[k] + 0.66) * smooth(0.40, 0.60, touch) * top_ * (1 - 0.7 * b.hair[k])
    paint(k, keep * 0.92, tone('#b99a5c') * (1 + 0.12 * b.middle[k] + 0.06 * b.small[k])[:, None], 0.50, 0.0)
    b.high[k] += keep * 3.5e-5


# ================================================================ the iron
def smithy():
    """Black from the fire, with the marks of the hammer, brown where the sea has been at it, and ground bright where it has to cut."""
    k = on(*FORGED)
    at = sheet.pos[k]
    wide, mid, fine = chance(k)
    r = np.random.default_rng(1851)
    blows = np.c_[r.uniform(0, 2 * math.pi, 460), r.uniform(-0.74, -0.28, 460)]
    flat_ = lambda a, z: np.stack([np.cos(a) * 0.0075, np.sin(a) * 0.0075, z * 0.50], -1)
    turn = np.arctan2(X[k], Y[k] - Y0)
    d, i = cKDTree(flat_(blows[:, 0], blows[:, 1])).query(flat_(turn, Z[k]), k=2)
    ridge = smooth(0.0014, 0.0, d[:, 1] - d[:, 0])
    much = r.uniform(0.3, 1.4, 460)[i[:, 0]]
    b.high[k] += 0.5e-4 * ridge - 1.6e-4 * much * smooth(0.0065, 0.0, d[:, 0])
    paint(k, 1.0, mix(tone('#2b2b2c'), tone('#403a35'), smooth(-0.4, 0.6, 0.7 * wide + 0.6 * mid)[:, None]) * (0.86 + 0.20 * much)[:, None], np.clip(0.44 + 0.09 * mid + 0.06 * fine, 0.2, 1), 0.92)
    paint(k, smooth(0.75, 1.35, ridge + 0.55 * mid + 0.35 * fine) * 0.40, tone('#6b675f'), 0.36, 1.0)
    paint(k, smooth(0.1, 0.9, wide + 0.5 * mid) * 0.35, tone('#5b5851'), 0.34, 1.0)
    rust = smooth(0.40, 0.95, 0.7 * b.speck[k] + 0.6 * mid + 0.45 * wide + 0.25 * smooth(-0.55, -0.64, Z[k]))
    paint(k, rust * 0.75, mix(tone('#3a2418'), tone('#5d3a24'), smooth(-0.2, 0.8, fine)[:, None]), 0.80, 0.3)
    b.high[k] -= rust * 3e-5
    # The edges: ground, with the lines of the stone across them.
    out = NX[k] * np.sin(turn) + NY[k] * np.cos(turn)
    barb = part[k] == number('barbs')
    point = ~barb & (Z[k] < -0.690)
    ground = np.where(barb, smooth(0.10, 0.42, np.abs(out) + 0.14 * mid + 0.35 * smooth(-0.640, -0.618, Z[k])), 0) + point * smooth(-0.692, -0.699, Z[k] + 0.002 * mid)
    lines = noise(np.stack([Z[k] + 0.35 * turn * 0.004, at[:, 0] * 0.03, at[:, 1] * 0.03], -1), 0.00045, 2, 83)
    paint(k, ground * 0.95, tone('#b3afa6') * (1 + 0.16 * lines + 0.08 * mid)[:, None], np.clip(0.25 + 0.07 * lines, 0.12, 1), 1.0)
    b.high[k] = b.high[k] * (1 - 0.8 * ground) + ground * lines * 0.9e-5
    paint(k, smooth(0.85, 0.4, p.shade[k]) * 0.75, tone('#120e0b'), 0.65, 0.4)
    # Where it slides in the barrel it is smooth and oily.
    k = on('leather')
    paint(k, 1.0, tone('#2a1a10') * (1 + 0.25 * b.middle[k] + 0.12 * b.small[k])[:, None], np.clip(0.46 + 0.1 * b.middle[k], 0.2, 1), 0.0)


def returned():
    """Along the iron, on two sides: struck letter by letter, and never in vain."""
    q = Plate(92, 9, 30)
    q.engrave(q.text('IF FOUND, RETURN TO GAFFER', 0, 0, 4.0, gap=0.50), 0.34, 1.1)
    k = on('iron') & (Z < -0.45) & (Z > -0.60)
    turn = np.arctan2(X[k], Y[k] - Y0)
    for mid in (-1.05, 2.09):
        d = (turn - mid + math.pi) % (2 * math.pi) - math.pi
        b.letters(q, k, full(k, (Z[k] + 0.5290) * 1000 + 1000 * (np.abs(d) > 0.8)), full(k, d * 6.3), tint='#9b968c')


# ================================================================ line and twine
def twisted():
    """Three strands, laid to the right, tarred, with hairs that stand off."""
    for name in LINES:
        k = on(name)
        if not k.any():
            continue
        many = ROPES[name]
        P, A, W, T = (np.concatenate([r[i] for r in many]) for i in range(4))
        lay, r = many[0][4], many[0][5]
        at = sheet.pos[k].astype(np.float64)
        _, i = cKDTree(P).query(at, workers=-1)
        d = at - P[i]
        side, over = (d * A[i]).sum(1), (d * np.cross(W[i], A[i])).sum(1)
        a = np.arctan2(over, side) - 2 * math.pi * (T[i] + (d * W[i]).sum(1)) / lay
        strand = np.abs(np.cos(1.5 * a))
        yarn = np.sin(1.5 * a * 9 + 2 * math.pi * T[i] / (lay * 0.13))
        b.high[k] += r * 0.30 * (np.sqrt(np.clip(strand, 0, 1)) - 1) + r * 0.022 * yarn * smooth(0.2, 0.7, strand)
        wide, mid, fine = chance(k)
        colour = mix(tone('#5a4429'), tone('#8a6d45'), np.clip(0.45 + 0.5 * mid + 0.35 * wide + 0.12 * yarn, 0, 1)[:, None])
        paint(k, 1.0, colour * (0.80 + 0.28 * strand)[:, None], 0.80, 0.0)
        paint(k, smooth(0.42, 0.10, strand) * 0.85, tone('#120c07'), 0.9)
        # Tar has gone hard on the outside, and shines.
        paint(k, smooth(0.0, 0.8, mid + 0.6 * wide + 0.1) * 0.55, tone('#2a1c10'), 0.50)
        paint(k, smooth(0.9, 0.4, p.shade[k]) * 0.75, tone('#0e0905'), 0.9)
    k = on('packing')
    paint(k, 1.0, tone('#4a2c1c') * (1 + 0.3 * b.small[k])[:, None], 0.8, 0.0)


# ================================================================ words, marks and signs
def hatted():
    """The band of silk around the hat, and what a hatter does to its brim."""
    k = on('hat')
    a, up = on_bottle(k)
    c, s_ = math.cos(TILT), math.sin(TILT)
    over = 2 - a * s_ + (up - 2) * c
    band = smooth(4.7, 4.45, over)
    rib = np.sin((a * c + up * s_) * 2 * math.pi / 0.62)
    paint(k, band * 0.97, tone('#15161a') * (1 + 0.25 * rib + 0.2 * b.middle[k])[:, None], 0.52, 0.0)
    b.high[k] += band * 1.6e-4 + band * 1.0e-5 * rib
    paint(k, smooth(0.30, 0.10, np.abs(over - 4.75)) * 0.7, tone('#241808'), 0.6, 0.5)
    k = on('band')
    paint(k, 1.0, tone('#1b1c21') * (1 + 0.25 * b.middle[k] + 0.2 * b.small[k])[:, None], 0.48, 0.0)
    k = on('needle')
    paint(k, 1.0, tone('#100f0e'), 0.36, 0.0)


def plaque():
    """The rules of the slip, cast in brass, dark between the letters."""
    w, h = long * 1000, half * SIGN[2] * 1000
    q = Plate(50, 32, 36)
    gx, gy = np.meshgrid((np.arange(q.w) + 0.5) / 36 - 25, 16 - (np.arange(q.h) + 0.5) / 36)
    rim = smooth(1.05, 0.80, np.minimum(w - np.abs(gx), h - np.abs(gy)))
    rule = smooth(0.17, 0.09, np.abs(gy - 5.9)) * (np.abs(gx) < 17.5)
    words = np.maximum.reduce([line_of(q, 'SLIP No. 2 · RULES', 9.5, 3.5, 0.42, 34.0), rule, line_of(q, '1. THE GAFFER IS RIGHT.', 2.1, 3.7, 0.30, 40.5), line_of(q, '2. IF THE GAFFER IS WRONG,', -3.6, 3.7, 0.24, 40.5), line_of(q, 'SEE RULE 1.', -9.3, 3.7, 0.40, 26.0), rim])
    words = np.maximum(words, smooth(2.0, 1.7, np.hypot(np.abs(gx) - (w - 2.2), np.abs(gy) - (half - 0.085) * SIGN[2] * 1000)))
    soft = ndimage.gaussian_filter(words, 1.1)
    q.high, q.touch = (-0.24 * (1 - soft)).astype(np.float32), soft.astype(np.float32)
    k = on('sign') & (FAR > SIGN[2] - 0.0005) & (np.abs(NZ) < 0.6)
    turn = np.arctan2(X[k], Y[k] - Y0) - SIGN[0]
    high, touch = (v[k] for v in b.lay(q, k, full(k, (Z[k] - SIGN[1]) * 1000), full(k, turn * SIGN[2] * 1000))[:2])
    b.high[k] += high + (1 - touch) * 1.2e-5 * b.speck[k]
    paint(k, (1 - touch) * 0.93, tone('#15100a'), 0.70, 0.35)
    paint(k, touch * np.clip(0.75 + 0.4 * b.middle[k], 0, 1), tone('#d3a558') * (1 + 0.10 * b.small[k])[:, None], 0.27, 1.0)


def dial():
    """How much work is in the bottle."""
    k = on('dial')
    at = sheet.pos[k] - GC
    x, y = (at @ GR) * 1000, (at @ GU) * 1000
    r, t = np.hypot(x, y), np.degrees(np.arctan2(x, y))
    paint(k, 1.0, tone('#cdc3a6') * (1 + 0.06 * b.middle[k])[:, None], 0.24, 0.0)
    red = smooth(43.0, 43.8, t) * smooth(131.0, 130.2, t) * smooth(8.15, 8.3, r)
    paint(k, red * (0.93 + 0.1 * b.small[k]), tone('#8e2015'), 0.26)
    step = 8.7
    n = np.round(t / step)
    every = np.where(n % 5 == 0, 7.6, 8.7)
    tick = smooth(0.17, 0.09, np.abs(np.radians(t - n * step)) * r) * (np.abs(t) < 131) * smooth(every - 0.05, every + 0.05, r) * smooth(10.05, 9.95, r)
    ring = np.maximum(smooth(0.12, 0.05, np.abs(r - 10.0)), 0) * (np.abs(t) < 131)
    ink = np.maximum(tick, ring)
    cream = np.zeros(len(r), np.float32)
    for words, mid, tall, gap in (('TEA', -92, 2.5, 0.35), ('WORK', -4, 2.5, 0.35), ('OVERTIME', 87, 2.3, 0.22)):
        q = Plate(26, 5, 60)
        m = ndimage.gaussian_filter(q.text(words, 0, 0, tall, gap=gap), 1.0)
        px = q.px(np.stack([np.radians(t - mid) * 11.6, r - 11.7], -1))
        v = ndimage.map_coordinates(m, [px[:, 1] - 0.5, px[:, 0] - 0.5], order=1, cval=0)
        if words == 'OVERTIME':
            cream = v
        else:
            ink = np.maximum(ink, v)
    q = Plate(20, 20, 60)
    small = ndimage.gaussian_filter(np.maximum(line_of(q, 'SLIP No. 2', -5.9, 1.5, 0.14, 8.5), line_of(q, 'LB PER SQ. MAN', -8.1, 1.25, 0.10, 9.5)), 0.8)
    px = q.px(np.stack([x, y], -1))
    ink = np.maximum(ink, ndimage.map_coordinates(small, [px[:, 1] - 0.5, px[:, 0] - 0.5], order=1, cval=0))
    paint(k, ink * 0.93, tone('#17130f'), 0.30)
    paint(k, cream * 0.95, tone('#d8cfb4'), 0.28)
    # Water has been behind the glass.
    stain = noise(np.stack([x, y, x * 0], -1) * 0.001, 0.009, 4, 95)
    paint(k, smooth(0.15, 0.7, stain + 0.5 * smooth(10, 14, r) - 0.25 * (y > 0)) * 0.42, tone('#6b5230'), 0.35)
    paint(k, smooth(0.14, 0.05, np.abs(stain - 0.22)) * 0.22, tone('#5a4324'), 0.35)
    paint(k, smooth(0.0, 1.0, 1 - p.shade[k]) * 0.55, tone('#1c140c'), 0.4)


def engraved():
    """The two ways of the catch, and the number of the gun on every piece that was fitted to it."""
    q = Plate(60, 9, 30)
    q.engrave(q.text('WORK', -19.0, 0, 3.7, gap=0.45), 0.34, 1.1)
    q.engrave(q.text('TEA', 14.5, 0, 3.7, gap=0.45), 0.34, 1.1)
    k = on('lock') & (NX < -0.9) & (X < -0.0149)
    b.letters(q, k, full(k, (Z[k] + 0.0355) * 1000), full(k, (Y[k] + 0.0018) * 1000))
    q = Plate(9, 9, 30)
    q.engrave(q.text('2', 0, 0, 4.0), 0.24, 1.1)
    for name, y, z in (('sight', 0.0595, 0.0060), ('arms', -0.0060, RZ)):
        k = on(name) & (NX < -0.9) & (X < 0) & (np.abs(Y - y) < 0.004) & (np.abs(Z - z) < 0.004)
        b.letters(q, k, full(k, (Z[k] - z) * 1000), full(k, (Y[k] - y) * 1000), tint='#8a857b')
    # On the barrel, to be read from behind.
    q = Plate(90, 9, 30)
    q.engrave(q.text('THE GAFFER', 0, 0, 4.8, gap=0.7), 0.34, 1.1)
    k = on('barrel')
    d = np.arctan2(X[k], Y[k] - Y0) + 0.80
    b.letters(q, k, full(k, (Z[k] + 0.2690) * 1000 + 1000 * (np.abs(d) > 0.6)), full(k, d * 22.5))
    q = Plate(34, 9, 30)
    q.engrave(q.text('S-61', 0, 0, 4.8, gap=0.7), 0.34, 1.1)
    k = on('breech') & (FAR > 0.0222) & (Z < -0.139)
    d = np.arctan2(X[k], Y[k] - Y0) + 0.42
    b.letters(q, k, full(k, (Z[k] + 0.1575) * 1000 + 1000 * (np.abs(d) > 0.6)), full(k, d * 22.6))
    # For the new hand, who has tried it the other way round.
    q = Plate(28, 28, 30)
    q.engrave(np.maximum.reduce([line_of(q, 'THIS END', 4.4, 3.6, 0.30, 18.0), line_of(q, 'GOES IN', -0.6, 3.6, 0.35, 18.0), line_of(q, 'FIRST', -5.6, 3.6, 0.45, 15.0)]), 0.40, 1.4)
    k = on('piston') & (NZ > 0.9) & (Z > -0.2605)
    b.letters(q, k, full(k, X[k] * 1000), full(k, (Y[k] - Y0) * 1000), tint='#3a2810')


def sights():
    k = on('leaf') & (NZ > 0.8)
    x, y = X[k] * 1000, Y[k] * 1000
    paint(k, 0.75, tone('#17181a'), 0.62)
    line = smooth(0.42, 0.26, np.abs(x)) * (y > 60.0) * (y < 65.2)
    keep = line * smooth(-0.7, -0.2, b.middle[k] + 0.4 * b.small[k] + 0.35)
    b.high[k] -= 1.0e-4 * line
    paint(k, keep * 0.75, tone('#b3ab95'), 0.6, 0.0)
    k = on('bead')
    paint(k, 1.0, tone('#c99a4a'), 0.34, 1.0)


# ================================================================ wood
def timber(k, along, centre, seed, dark=1.0):
    """Walnut out of one tree: rings about an axis beside the piece, pores that run with the grain, and oil. along: the way of the grain."""
    at = sheet.pos[k].astype(np.float64)
    way = unit(np.asarray(along, float))
    far = at @ way
    off = at - far[:, None] * way - np.asarray(centre, float)
    flow = off + 0.0040 * np.stack([noise(np.stack([off[:, 0] * 0.6, far * 0.16, off[:, 1] * 0.6 + off[:, 2] * 0.6], -1), 0.022, 3, seed + i) for i in range(3)], -1)
    r = np.linalg.norm(flow - (flow @ way)[:, None] * way, axis=1)
    ring = (r / 0.0037 + 0.30 * noise(at, 0.03, 2, seed + 5)) % 1
    late = smooth(0.35, 0.92, ring) * smooth(1.0, 0.95, ring)
    # Every fibre begins somewhere else, or the lattice of the noise shows as bricks.
    side = flow - (flow @ way)[:, None] * way
    start = far + 0.090 * noise(side, 0.0011, 2, seed + 11) + 0.045 * noise(side, 0.0004, 1, seed + 12)
    fibre = noise(side + start[:, None] * way * 0.012, 0.0016, 3, seed + 7)
    pores = noise(side + start[:, None] * way * 0.020, 0.00065, 2, seed + 9)
    _, mid, _ = chance(k)
    tone_ = mix(tone('#5b3a22'), tone('#321d11'), np.clip(0.62 * late + 0.30 * fibre + 0.22 * b.broad[k] + 0.18, 0, 1)[:, None]) * (1 + 0.10 * fibre)[:, None] * dark
    paint(k, 1.0, tone_, np.clip(0.38 + 0.08 * mid + 0.05 * fibre, 0.2, 0.9), 0.0)
    hole = smooth(0.48, 0.80, pores + 0.15 * late)
    paint(k, hole * 0.45, tone('#1a0f08'), 0.62)
    b.high[k] -= hole * 2.0e-5 + late * 0.8e-5


def oiled_wood():
    timber(on('forend'), (0, 0, 1), (0.016, 0.050, 0), 101)
    timber(on('butt'), (0, -0.12, 1), (0.030, 0.085, 0), 141)
    timber(on('grip'), (0, 1, -0.3), (0.020, 0, -0.030), 161, 0.8)
    points, much = sheet.edges(24, only=np.isin(mesh.part, [number(n) for n in WOOD]))
    k = wood
    rim = sheet.near(points, much, wood, 0.0030)[k]
    _, mid, fine = chance(k)
    palm = smooth(0.030, 0.0, np.abs(Z[k] + 0.250) - 0.035) * on('forend')[k] + 1.0 * on('grip')[k]
    p.base[k] *= (1 - 0.28 * np.clip(palm * smooth(-0.8, 0.5, mid), 0, 1))[:, None]
    p.rough[k] -= 0.10 * palm
    paint(k, smooth(0.45, 0.85, rim + 0.28 * mid + 0.15 * fine) * 0.40, tone('#7d5c3e') * (1 + 0.2 * fine)[:, None], 0.62)
    paint(k, smooth(0.85, 0.35, p.shade[k]) * 0.85, tone('#120a05'), 0.72)
    dents = smooth(0.62, 0.86, noise(sheet.pos[k] * np.array([1, 1, 0.5]), 0.0062, 2, 181))
    b.high[k] -= dents * 1.4e-4
    paint(k, dents * 0.18, tone('#1f120a'), 0.6)
    nicks = scratches(420, 150, 5, along=0.3, thin=2)[k]
    paint(k, nicks * 0.45, tone('#24150c'), 0.7)
    b.high[k] -= nicks * 6e-5
    # The grip is checkered.
    k = on('grip') & (np.abs(NX) > 0.55) & (Y < -0.022) & (Y > -0.088)
    u, v = (Y[k] + Z[k] * 0.9) / 0.0019, (Y[k] - Z[k] * 0.9) / 0.0019
    d = np.minimum(np.abs(u % 1 - 0.5), np.abs(v % 1 - 0.5)) * 2
    b.high[k] -= 2.6e-4 * smooth(0.7, 0.0, d)
    paint(k, smooth(0.45, 0.0, d) * 0.7, tone('#0f0804'), 0.75)
    # Burnt into the butt with a hot iron.
    q = Plate(64, 26, 24)
    q.engrave(q.text('HANDS', 0, 4.8, 8.0, STENCIL, gap=0.8), 0.45, 0.9)
    q.engrave(q.text('OFF', 0, -5.6, 8.0, STENCIL, gap=1.1), 0.45, 0.9)
    k = on('butt') & (NX < -0.4)
    q.touch = ndimage.gaussian_filter(np.maximum(q.text('HANDS', 0, 4.8, 8.0, STENCIL, gap=0.8), q.text('OFF', 0, -5.6, 8.0, STENCIL, gap=1.1)), 5)
    a, up = full(k, (Z[k] - 0.1270) * 1000), full(k, (Y[k] - 0.0170) * 1000)
    b.carved(q, k, a, up)
    paint(k, smooth(0.25, 0.75, b.lay(q, k, a, up)[1][k]) * 0.72, tone('#130a05'), 0.72)


def grained():
    """The last pass of the emery cloth: along the gun on all that was milled, and too fine to see for itself."""
    k = metal_ & (p.metal > 0.5)
    g_ = np.random.default_rng(5).normal(0, 1, (N // 2, N // 2)).astype(np.float32)
    g_ = np.repeat(np.repeat(ndimage.gaussian_filter(g_, 0.6), 2, 0), 2, 1)[k]
    p.rough[k] = np.clip(p.rough[k] + 0.030 * g_, 0.08, 1)
    p.base[k] *= (1 + 0.05 * g_)[:, None]


for work in (steel, white, yellow, coat, smithy, returned, twisted, hatted, plaque, dial, engraved, sights, oiled_wood, grained):
    work()
    print('  ' + work.__name__)

# ================================================================ done
pictures = b.pictures()
nodes = dict(body=(mesh.pick(body), np.zeros(3)), round=(mesh.pick(is_(*IRON)), ROUND), bolt=(mesh.pick(is_(*MOVES)), BOLT))
write(TO, 'harpoon', nodes, dict(sight=(0, 0.0695, 0), muzzle=(0, 0.028, -0.380)), pictures, (91, 92, 87))
