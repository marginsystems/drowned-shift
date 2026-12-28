"""Keelhauler, the saw of the slip. Made here from nothing but numbers. Its idea: the yard built it itself, out of a winch engine, to cut hulls and piles off the slip when
they had to go. It burns what the cannery has: the tank is a tin of cod liver oil, strapped on. The holes that make its bar lighter are the bones of a herring, the cover of the
starter is a scallop, the cord ends in a cork off a net, and both handles are bound with tarred twine.

    python -B tools/weapons/models/keelhauler.py <anything> <out.glb>        an .npz instead dumps the shape alone, for a quick look

The gun lies as in the game: metres, the bar along -z, y up, the right palm at the origin. The numbers of the chain are the same as in src/weapons/saw.ts, and a test compares them."""
import math
import sys
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
import metal
metal.AXIS = 0.0
from metal import *
from engrave import Plate, smooth
from finish import Bench
from shop import N, Mesh, lathe, mix, noise, relay, scratches, shaded, tone, write

TO = sys.argv[2]
PARTS, made, HOLES = {}, [], []
number = lambda name: PARTS.setdefault(name, len(PARTS))
box = lambda x0, x1, y0, y1, z0, z1: flat([(z0, y0), (z1, y0), (z1, y1), (z0, y1)], x0, x1)

# ================================================================ where things are
BX, BY = 0.012, -0.018                      # the bar: its middle plane, and its middle line
SPROCKET, NOSE, RIDE = -0.235, -0.690, 0.0365   # the wheels the chain runs round, and how far its rivets are from their middle
LINKS = 120
AROUND = math.pi * RIDE
LONG = 2 * (SPROCKET - NOSE) + 2 * AROUND
PITCH = LONG / LINKS
TRIGGER = np.array([0, -0.0120, -0.0430])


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


def screw(at, way, r=0.0034, high=0.0012, turn=0.4, sides=12):
    c, s, w, l = math.cos(turn), math.sin(turn), r * 0.18, r * 1.3
    o = join(rod(r, -high, 0.0010, sides, 0, 0), solid([[(a * c - b * s, a * s + b * c, h) for a, b in ((-l, -w), (l, -w), (l, w), (-l, w))] for h in (-high - 0.01, -high + min(0.0008, high * 0.7))]))
    HOLES.append([*at, r * 0.8])
    return facing_to(finished(o, 0.00028, y=0), way, at)


def nut(at, way, r=0.0062, high=0.0052):
    """Six sides, a washer under it and the end of a stud in it."""
    six = [(r * math.sin(i * math.pi / 3 + 0.3), r * math.cos(i * math.pi / 3 + 0.3)) for i in range(6)]
    o = finished(bar(six, -high, 0.0004), 0.0006, y=0, round_=False)
    washer = turned([(0.0004, r * 1.35), (-0.0008, r * 1.35), (-0.0010, r * 1.25), (-0.0010, r * 0.6)], 18, y=0)
    stud = turned([(-high + 0.001, r * 0.52), (-high - 0.0022, r * 0.52), (-high - 0.0028, r * 0.42), (-high - 0.0028, 0.00001)], 12, y=0)
    return facing_to(Mesh.join(o, washer, stud), way, at)


# ================================================================ the rear handle: a loop, cast in one piece, bound where the palm lies
loop = flat(rounded([(-0.0700, 0.0150), (0.0400, 0.0155), (0.0760, 0.0050), (0.0880, -0.0300), (0.0820, -0.0780), (0.0600, -0.0920), (-0.0700, -0.0900)], [0, 0.03, 0.03, 0.03, 0.016, 0.016, 0], 7), -0.0130, 0.0130)
hole = flat(rounded([(-0.0520, -0.0155), (0.0340, -0.0150), (0.0580, -0.0230), (0.0650, -0.0400), (0.0600, -0.0660), (0.0460, -0.0745), (-0.0520, -0.0730)], [0.004, 0.02, 0.014, 0.014, 0.010, 0.010, 0.006], 6), -0.03, 0.03)
add('loop', finished(join(loop, hole), 0.0058, y=0, round_=False, segments=3))
add('lock', finished(flat(rounded([(-0.0120, 0.0140), (0.0260, 0.0140), (0.0260, 0.0168), (0.0120, 0.0196), (-0.0060, 0.0190), (-0.0120, 0.0168)], [0, 0, 0.001, 0.004, 0.003, 0.001], 3), -0.0050, 0.0050), 0.0009, round_=False))
add('trigger', finished(flat(rounded([(-0.0500, -0.0100), (-0.0200, -0.0100), (-0.0235, -0.0190), (-0.0330, -0.0310), (-0.0420, -0.0345), (-0.0440, -0.0310), (-0.0380, -0.0240), (-0.0400, -0.0170), (-0.0500, -0.0150)], [0, 0, 0.006, 0.006, 0.0012, 0.0012, 0.006, 0.005, 0], 4), -0.0045, 0.0045), 0.0014, round_=False, segments=2))

# ================================================================ the case of the engine
side = rounded([(-0.0600, 0.0100), (-0.0600, -0.0900), (-0.0680, -0.0960), (-0.2700, -0.0960), (-0.2960, -0.0720), (-0.2960, 0.0080), (-0.2720, 0.0270), (-0.1580, 0.0270), (-0.1480, 0.0100)], [0.006, 0.004, 0.008, 0.016, 0.014, 0.010, 0.010, 0.006, 0.006], 5)
case = join(flat(side, -0.0480, 0.0380), bar(rect(-0.0480, 0.0380, -0.0960, 0.0270, 0.0120, 5), -0.31, -0.05), how='INTERSECT')
case = join(case, bar(rect(-0.0505, 0.0405, -0.0350, -0.0290, 0.0010, 2), -0.2900, -0.0660), flat(rect(-0.1400, -0.0700, -0.0840, -0.0480, 0.006), -0.0505, 0), how='UNION')
# Where the bar goes in, and what somebody cut out of the foot to save weight.
case = join(case, box(BX - 0.0085, BX + 0.0085, BY - 0.0520, BY + 0.0520, -0.31, -0.2560), box(-0.0600, -0.0440, -0.0790, -0.0530, -0.1345, -0.0755), tall(rect(-0.030, 0.022, -0.235, -0.115, 0.010), -0.12, -0.0880))
add('case', finished(case, 0.0016, round_=False, segments=2))
# The plate of the yard sits in the pocket on the left.
PLATE = (-0.0450, -0.0660, -0.1050)
add('plate', finished(flat(rect(-0.1330, -0.0770, -0.0775, -0.0545, 0.0020, 3), -0.0452, -0.0430), 0.0004, round_=False))
add('screws', *[screw((-0.0452, y, z), (-1, 0, 0), 0.0021, 0.0008, 0.5 + 9 * z) for y in (-0.0570, -0.0750) for z in (-0.0800, -0.1300)])
add('screws', *[screw((-0.0480, y, z), (-1, 0, 0), 0.0038, 0.0016, 7 * y + 30 * z) for y, z in ((0.0150, -0.2700), (-0.0840, -0.2700), (-0.0840, -0.1560), (0.0000, -0.0720), (0.0180, -0.1660))])

# ---------------------------------------------------------------- the cylinder, its fins and the plug
FX, FZ = -0.0050, -0.2130
fins = [finished(tall(rect(FX - 0.0385, FX + 0.0385, FZ - 0.0470, FZ + 0.0470, 0.0170, 5), y, y + 0.0021), 0.0005, round_=False) for y in np.arange(7) * 0.0053 + 0.0310]
add('fins', *fins)
barrel = facing_to(turned([(0.0400, 0.0290), (-0.0050, 0.0290)], 24, y=0), (0, 1, 0), (FX, 0.0640, FZ))
add('fins', barrel)
add('head', finished(join(tall(rect(FX - 0.0240, FX + 0.0240, FZ - 0.0300, FZ + 0.0300, 0.0100, 4), 0.0640, 0.0700), *[tall(rect(FX - 0.0300, FX + 0.0300, FZ - 0.0300 + i * 0.0120 + 0.0028, FZ - 0.0300 + i * 0.0120 + 0.0092, 0.0005, 2), 0.0668, 0.0800) for i in range(5)]), 0.0006, round_=False))
add('screws', *[screw((FX + a * 0.0310, 0.0650, FZ + c * 0.0390), (0, 1, 0), 0.0032, 0.0030, a + c) for a in (-1, 1) for c in (-1, 1)])
PLUG, OUT = np.array([-0.0180, 0.0560, -0.2590]), unit(np.array([-0.25, 0.45, -0.85]))
six = [(0.0068 * math.sin(i * math.pi / 3), 0.0068 * math.cos(i * math.pi / 3)) for i in range(6)]
add('plug', facing_to(finished(bar(six, -0.0070, 0.0040), 0.0006, y=0, round_=False), OUT, PLUG))
add('china', facing_to(turned([(-0.0070, 0.0052), (-0.0090, 0.0052), (-0.0098, 0.0044), (-0.0150, 0.0040)], 16, y=0), OUT, PLUG))
add('boot', facing_to(turned([(-0.0140, 0.0030), (-0.0140, 0.0062), (-0.0150, 0.0070), (-0.0240, 0.0066), (-0.0262, 0.0050), (-0.0268, 0.00001)], 16, y=0), OUT, PLUG))
end = PLUG + OUT * 0.0215
add('cable', sweep(bend([end, end + np.array([-0.0150, 0.0050, 0.0040]), (-0.0520, 0.0520, -0.2450), (-0.0540, 0.0330, -0.2300), (-0.0460, 0.0180, -0.2260)], 26), 0.0031, 8)[0])

# ================================================================ the tank: a tin of oil on its side, and two bands that hold it
TIN = np.array([-0.0040, 0.0500, -0.1060])
R, HALF = 0.0360, 0.0490
rim = lambda z, s: [(z + s * 0.0000, R), (z - 0.0006, R + 0.0012), (z - 0.0022, R + 0.0014), (z - 0.0030, R + 0.0004)]
tin = [(HALF - 0.0024, 0.00001), (HALF - 0.0024, R - 0.0030), (HALF - 0.0004, R - 0.0022), (HALF, R - 0.0006), (HALF, R + 0.0010), (HALF - 0.0010, R + 0.0015), (HALF - 0.0024, R + 0.0014), (HALF - 0.0032, R + 0.0002)]
tin += [(0.0200, R), (0.0190, R - 0.0009), (0.0180, R)] + [(-0.0180, R), (-0.0190, R - 0.0009), (-0.0200, R)] + [(-z, r) for z, r in tin[::-1]]
add('tin', facing_to(turned(tin, 44, y=0, crease=32), (-1, 0, 0), TIN))
for x in (-0.0290, 0.0290):
    add('bands', facing_to(turned([(0.0045, R - 0.001), (0.0045, R + 0.0011), (0.0040, R + 0.0015), (-0.0040, R + 0.0015), (-0.0045, R + 0.0011), (-0.0045, R - 0.001)], 44, y=0, crease=32), (-1, 0, 0), TIN + np.array([x, 0, 0])))
    lug = flat(rounded([(-0.1500, 0.0060), (-0.1500, 0.0300), (-0.1440, 0.0300), (-0.1400, 0.0440), (-0.1420, 0.0560), (-0.1450, 0.0560), (-0.1550, 0.0300), (-0.1550, 0.0060)], 0.001, 2), TIN[0] + x - 0.0045, TIN[0] + x + 0.0045)
    add('bands', finished(lug, 0.0005, round_=False))
    add('nuts', nut(TIN + np.array([x, 0.0130, -0.0405]), (0, 0.35, -1), 0.0040, 0.0040))
add('cradle', finished(flat(rounded([(-0.1440, 0.0060), (-0.1440, 0.0240), (-0.1330, 0.0240), (-0.1200, 0.0150), (-0.0920, 0.0150), (-0.0790, 0.0240), (-0.0690, 0.0240), (-0.0690, 0.0060)], 0.002, 3), -0.0400, 0.0320), 0.0010, round_=False))
CAP = TIN + np.array([-0.0050, R - 0.0010, 0.0060])
add('cap', facing_to(turned([(0.0010, 0.0135), (-0.0016, 0.0135), (-0.0022, 0.0125), (-0.0022, 0.0100)], 28, y=0), (0, 1, 0.16), CAP))
knurl = [((0.0112 + 0.0007 * (i % 2)) * math.sin(i * math.pi / 18), (0.0112 + 0.0007 * (i % 2)) * math.cos(i * math.pi / 18)) for i in range(36)]
add('cap', facing_to(finished(bar(knurl, -0.0102, -0.0020), 0.0005, y=0, round_=False), (0, 1, 0.16), CAP))
# The oil goes down to the engine through a thin copper pipe.
add('pipe', sweep(bent([TIN + np.array([-HALF + 0.004, -0.0200, -0.0180]), TIN + np.array([-HALF - 0.0060, -0.0200, -0.0180]), (-0.0590, 0.0180, -0.1560), (-0.0560, -0.0020, -0.1700), (-0.0460, -0.0020, -0.1700)], 0.007, arc=6), 0.0021, 8)[0])

# ================================================================ the starter: a scallop
SY, SZ = -0.0300, -0.2130
a = np.linspace(0, 2 * math.pi, 112, endpoint=False)
low = smooth(-0.55, 0.15, -np.cos(a))           # its lower edge is wavy, its hinge is straight
edge = lambda r: r * (1 + 0.040 * low * np.cos(a * 16))
rings = [np.c_[edge(r) * np.sin(a), edge(r) * np.cos(a), np.full(112, z)] for r, z in ((0.0490, 0.0030), (0.0490, -0.0040), (0.0475, -0.0080), (0.0410, -0.0128), (0.0280, -0.0158), (0.0140, -0.0166))]
shell = solid(rings)
for i in range(11):
    t = math.radians(-125 + 25 * i) + math.pi
    c, s = math.sin(t), math.cos(t)
    q = rounded([(0.0170, -0.0011), (0.0400, -0.0032), (0.0430, 0), (0.0400, 0.0032), (0.0170, 0.0011)], [0.0008, 0.002, 0.002, 0.002, 0.0008], 2)
    shell = join(shell, bar(np.c_[q[:, 0] * c + q[:, 1] * s, q[:, 0] * s - q[:, 1] * c], -0.03, -0.0045))
add('shell', facing_to(finished(shell, 0.0009, y=0, round_=False), (-1, 0, 0), (-0.0480, SY, SZ)))
add('behind', facing_to(lid(np.c_[circle(0.0440, 28, 0, 0), np.zeros(28)], (0, 0, -1)), (-1, 0, 0), (-0.0505, SY, SZ)))
add('nuts', nut((-0.0640, SY, SZ), (-1, 0, 0), 0.0068, 0.0050))
CORD = np.array([-0.0600, 0.0290, -0.1700])
WAY = unit(np.array([-0.18, 0.75, 0.62]))
add('eye', facing_to(turned([(0.004, 0.0052), (-0.0030, 0.0062), (-0.0042, 0.0056), (-0.0042, 0.0026)], 16, y=0), WAY, CORD - WAY * 0.006))
add('cord', sweep([CORD - WAY * 0.012, CORD, CORD + WAY * 0.006], 0.0019, 8)[0])
add('cork', facing_to(turned([(-0.0040, 0.0026), (-0.0040, 0.0074), (-0.0052, 0.0092), (-0.0110, 0.0116), (-0.0200, 0.0126), (-0.0290, 0.0118), (-0.0350, 0.0096), (-0.0364, 0.0078), (-0.0364, 0.0030)], 24, y=0, crease=40), WAY, CORD))
add('cord', facing_to(turned([(-0.0360, 0.0044), (-0.0390, 0.0046), (-0.0410, 0.0036), (-0.0416, 0.00001)], 12, y=0), WAY, CORD))

# ================================================================ the front handle: a bent tube over the engine and down its left side
TUBE = bent([(0.0480, -0.0600, -0.1900), (0.0590, -0.0480, -0.1920), (0.0590, 0.0700, -0.2020), (0.0440, 0.0980, -0.2040), (-0.0440, 0.1060, -0.2060), (-0.0900, 0.0560, -0.2040), (-0.0930, -0.0620, -0.1960), (-0.0780, -0.0860, -0.1940), (-0.0440, -0.0860, -0.1940)], 0.020, arc=9)
FAR = np.r_[0, np.cumsum(np.linalg.norm(np.diff(TUBE, axis=0), axis=1))]
FINE = np.stack([np.interp(np.linspace(0, FAR[-1], 74), FAR, TUBE[:, i]) for i in range(3)], 1)
at = np.linspace(0, FAR[-1], 74)
corner = lambda p: FAR[np.linalg.norm(TUBE - np.asarray(p), axis=1).argmin()]
BOUND = (corner((0.0300, 0.0990, -0.2040)), corner((-0.0930, 0.0050, -0.2010)))
wrapped = smooth(BOUND[0] - 0.003, BOUND[0] + 0.002, at) * smooth(BOUND[1] + 0.003, BOUND[1] - 0.002, at)
add('tube', sweep(FINE, 0.0098 + 0.0026 * wrapped, 14, up=(0, 0, 1))[0])
add('foot', finished(flat(rounded([(-0.2100, -0.1000), (-0.2100, -0.0740), (-0.1800, -0.0740), (-0.1800, -0.1000)], 0.005, 4), -0.0640, -0.0440), 0.0015, round_=False), finished(flat(rounded([(-0.2050, -0.0740), (-0.2050, -0.0440), (-0.1770, -0.0440), (-0.1770, -0.0740)], 0.005, 4), 0.0360, 0.0560), 0.0015, round_=False))
add('nuts', nut((-0.0640, -0.0870, -0.1950), (-1, 0, 0), 0.0050, 0.0042))

# ================================================================ the exhaust, and the claws that hold on to the wood
pot = join(flat(rounded([(-0.2900, -0.0480), (-0.2900, 0.0200), (-0.3280, 0.0140), (-0.3360, 0.0020), (-0.3360, -0.0360), (-0.3260, -0.0480)], [0, 0, 0.006, 0.008, 0.008, 0.006], 4), -0.0470, -0.0060), *[flat(rect(-0.3230, -0.2990, y, y + 0.0036, 0.0016, 2), -0.06, -0.0440) for y in (-0.0380, -0.0290, -0.0200, -0.0110, -0.0020)])
add('pot', finished(pot, 0.0016, round_=False, segments=2))
add('spout', sweep(bent([(-0.0360, 0.0060, -0.3150), (-0.0360, 0.0260, -0.3180), (-0.0520, 0.0330, -0.3260)], 0.010, arc=6), 0.0072, 14)[0], sweep(bent([(-0.0520, 0.0330, -0.3260), (-0.0460, 0.0304, -0.3230), (-0.0380, 0.0268, -0.3190)], 0.010, arc=4), 0.0060, 14)[0])
claws = [(-0.2850, -0.0640), (-0.2850, 0.0260)]
for i in range(5):
    y = 0.0240 - i * 0.0195
    claws += [(-0.3010, y), (-0.3250, y - 0.0035), (-0.3300, y - 0.0085), (-0.3120, y - 0.0120)]
claws += [(-0.3010, -0.0640)]
for x in (BX - 0.0125, BX + 0.0095):
    add('claws', finished(flat(rounded(claws, 0.0016, 2), x, x + 0.0032), 0.0007, round_=False))
# The cover over the wheel that drives the chain. It is on the right, where nobody looks.
cover = flat(rounded([(-0.3080, -0.0640), (-0.3080, 0.0160), (-0.2500, 0.0230), (-0.1750, 0.0160), (-0.1600, 0.0000), (-0.1600, -0.0560), (-0.1750, -0.0720), (-0.2950, -0.0720)], 0.009, 4), 0.0260, 0.0500)
add('cover', finished(cover, 0.0030, round_=False, segments=2))
add('nuts', nut((0.0500, -0.0060, -0.2650), (1, 0, 0)), nut((0.0500, -0.0330, -0.2650), (1, 0, 0)))

# ================================================================ the bar, with the bones of a herring for its holes
WIDE = 0.0320
arc = lambda z, a0, a1, r, n: [(z + r * math.cos(t), BY + r * math.sin(t)) for t in np.linspace(a0, a1, n)]
blade = flat(np.array(arc(NOSE, math.pi / 2, 3 * math.pi / 2, WIDE, 28) + [(SPROCKET, BY - WIDE), (SPROCKET, BY + WIDE)]), BX - 0.0019, BX + 0.0019)
bones = []
for i in range(9):
    z, tall_ = -0.3850 - 0.0262 * i, 0.0110 + 0.0075 * math.sin((i + 1.2) / 10.2 * math.pi)
    for s in (-1, 1):
        q = [(z, BY + s * 0.0034), (z - 0.0165, BY + s * 0.0034), (z - 0.0165 + 0.62 * tall_, BY + s * (0.0034 + tall_)), (z + 0.62 * tall_, BY + s * (0.0034 + tall_))]
        bones.append(flat(rounded(q if s > 0 else q[::-1], 0.0026, 3), 0, 0.03))
# The tail towards the engine; the head with its eye and its mouth towards the nose.
for s in (-1, 1):
    q = [(-0.3700, BY + s * 0.0040), (-0.3440, BY + s * 0.0200), (-0.3560, BY + s * 0.0040)]
    bones.append(flat(rounded(q if s > 0 else q[::-1], 0.0022, 3), 0, 0.03))
bones.append(flat([(-0.6400 + 0.0048 * math.cos(t), BY + 0.0062 + 0.0048 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 20, endpoint=False)], 0, 0.03))
bones.append(flat(rounded([(-0.6660, BY - 0.0030), (-0.6440, BY - 0.0060), (-0.6440, BY - 0.0084), (-0.6660, BY - 0.0070)], 0.0010, 2), 0, 0.03))
add('bar', finished(join(blade, *bones), 0.0005, y=BY, x=BX, round_=False))
add('nose', *[facing_to(facing(lathe([(0.0006, 0.0022), (-0.0004, 0.0021), (-0.0007, 0.0014), (-0.0007, 0.00001)], 12, (0, 0, 0.0132, 0.003))), (s, 0, 0), (BX + s * 0.0019, BY + 0.0110 * math.sin(t), NOSE + 0.0110 * math.cos(t))) for s in (-1, 1) for t in np.arange(4) * math.pi / 2 + 0.5])

# ================================================================ three links, made at the origin: they run towards -z, and y is away from the bar
half = PITCH / 2
eight = rounded([(-half - 0.0032, 0), (-half, 0.0033), (0, 0.0024), (half, 0.0033), (half + 0.0032, 0), (half, -0.0033), (0, -0.0022), (-half, -0.0033)], [0.002, 0.002, 0.004, 0.002, 0.002, 0.002, 0.004, 0.002], 2)
tie = finished(flat(eight, -0.0034, 0.0034), 0.0005, y=0, round_=False)
shark = rounded([(-half - 0.0032, -0.0006), (-half - 0.0020, 0.0058), (-half + 0.0010, 0.0062), (-half + 0.0024, 0.0030), (-0.0006, 0.0028), (-0.0014, 0.0076), (half + 0.0020, 0.0062), (half + 0.0034, 0.0), (half, -0.0033), (0, -0.0022), (-half, -0.0033)], [0.001, 0.0008, 0.001, 0.001, 0.001, 0, 0.0006, 0.002, 0.002, 0.004, 0.002], 2)
plate_ = flat(shark, 0.0020, 0.0034)
top = solid([[(-0.0030, 0.0066, -0.0022), (0.0034, 0.0066, -0.0014), (0.0034, 0.0056, half + 0.0020), (-0.0022, 0.0056, half + 0.0012)], [(-0.0030, 0.0080, -0.0022), (0.0034, 0.0080, -0.0014), (0.0034, 0.0066, half + 0.0020), (-0.0022, 0.0066, half + 0.0012)]])
cut = finished(join(plate_, top, how='UNION'), 0, y=0, round_=False)
other = finished(flat(eight, -0.0034, 0.0018), 0, y=0, round_=False)
LINK = {'tie': tie, 'cut': Mesh.join(cut, other)}
for name, m in LINK.items():
    add(name, m)

mesh = Mesh.join(*made)
print('  altogether', len(mesh.pos), 'a tie', len(tie.pos), 'a tooth', len(LINK['cut'].pos))
names = np.array(sorted(PARTS, key=PARTS.get))


def run(s):
    """The place on the round of the chain, s metres from above the wheel: where (z, y), and how far it has turned over."""
    s, flat_ = s % LONG, SPROCKET - NOSE
    if s < flat_:
        return SPROCKET - s, BY + RIDE, 0.0
    s -= flat_
    if s < AROUND:
        t = s / RIDE
        return NOSE - RIDE * math.sin(t), BY + RIDE * math.cos(t), t
    s -= AROUND
    if s < flat_:
        return NOSE + s, BY - RIDE, math.pi
    t = (s - flat_) / RIDE
    return SPROCKET + RIDE * math.sin(t), BY - RIDE * math.cos(t), math.pi + t


def laid_on(m, s, flip):
    """A link on its place, turned about x. flip: its teeth on the other side."""
    z, y, t = run(s)
    pos, nor, uv = m.pos.copy(), m.nor.copy(), m.uv.copy()
    if flip:
        pos[..., 0], nor[..., 0] = -pos[..., 0], -nor[..., 0]
        pos, nor, uv = pos[:, ::-1], nor[:, ::-1], uv[:, ::-1]
    c, k = math.cos(-t), math.sin(-t)
    turn = np.array([[1, 0, 0], [0, c, -k], [0, k, c]]).T
    return Mesh(pos @ turn + np.array([BX, y, z]), nor @ turn, uv, m.part.copy())


def chained(m):
    """The whole chain, as far as it is seen."""
    out = []
    for i in range(LINKS):
        if run(i * PITCH)[0] < -0.2700:
            out.append(laid_on(m.pick(m.part == number('cut' if i % 3 == 0 else 'tie')), i * PITCH, i % 6 == 3))
    return Mesh.join(*out)


if TO.endswith('.npz'):
    whole = Mesh.join(mesh.pick(~np.isin(mesh.part, [number('tie'), number('cut')])), chained(mesh))
    np.savez(TO, pos=whole.pos, nor=whole.nor, uv=whole.uv, part=whole.part, names=names)
    sys.exit()

# ================================================================ the sheet, and the shade in the corners
WEIGHT = dict(loop=0.85, lock=1.1, trigger=0.8, case=0.95, plate=2.0, screws=1.1, fins=0.55, head=0.9, plug=1.0, china=1.0, boot=0.9, cable=0.7, tin=1.45, bands=1.0, nuts=1.1, cradle=0.4, cap=1.3, pipe=0.9, shell=1.25, behind=0.3, eye=0.9, cord=0.9, cork=1.3,
              tube=0.95, foot=0.4, pot=0.7, spout=0.8, claws=0.7, cover=0.35, bar=1.15, nose=1.0, tie=1.9, cut=1.9)


def weight(m):
    w = np.array([WEIGHT[n] for n in names])[m.part]
    f = unit(np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0]))
    of, c = names[m.part], m.pos.mean(1)
    w = np.where(np.isin(of, ('case', 'pot', 'foot')) & ((f[:, 0] > 0.6) | (f[:, 1] < -0.7)), 0.3, w)
    w = np.where((of == 'loop') & (f[:, 1] < -0.6) & (c[:, 1] < -0.06), 0.3, w)
    w = np.where((of == 'fins') & (np.abs(f[:, 1]) > 0.9) & (c[:, 1] < 0.0625), 0.25, w)
    w = np.where((of == 'bar') & (f[:, 0] > 0.8), 0.55, w)
    w = np.where((of == 'tube') & (c[:, 0] > 0.045), 0.4, w)
    return np.where((of == 'case') & (np.abs(c[:, 0] - BX) < 0.0086) & (c[:, 2] < -0.255), 0.2, w)


mesh, sheet, p = relay([(mesh, None)], weight)
sheet.part = sheet.part.astype(np.int16)
part = sheet.part
X, Y, Z = (sheet.pos[..., i] for i in range(3))
NX, NY, NZ = (sheet.nor[..., i] for i in range(3))
is_ = lambda *n: np.isin(mesh.part, [number(q) for q in n])
on = lambda *n: np.isin(part, [number(q) for q in n])
CHAIN = ('tie', 'cut')
body = ~is_(*CHAIN, 'trigger')
p.shade = np.where(~on(*CHAIN, 'trigger'), shaded(mesh.pick(body), reach=0.022), p.shade)
p.shade = np.where(on('trigger'), shaded(mesh.pick(~is_(*CHAIN)), reach=0.022), p.shade)
for name in CHAIN:
    p.shade = np.where(on(name), shaded(mesh.pick(is_(name)), reach=0.004), p.shade)
print('  shade baked')
PAINTED, CAST, BARE = ('case', 'cover', 'shell', 'foot'), ('fins', 'head', 'pot', 'spout'), ('bar', 'nose', 'claws', 'tie', 'cut', 'bands', 'nuts', 'screws', 'trigger', 'lock', 'plug')
metal_ = on(*PAINTED, *CAST, *BARE, 'plate', 'cap', 'pipe', 'tin', 'eye', 'cradle')
p.metal = metal_.astype(np.float32)
b = Bench(sheet, p)


def full(k, v):
    out = np.zeros((N, N), np.float32)
    out[k] = v
    return out


def paint(k, much, base=None, rough=None, metal_=None):
    """Paint.to() for the dots of k alone, everything given for those."""
    much = np.broadcast_to(np.clip(np.asarray(much, np.float32), 0, 1), (int(k.sum()),))
    if base is not None:
        p.base[k] = mix(p.base[k], np.asarray(base, np.float32), much[:, None])
    if rough is not None:
        p.rough[k] = mix(p.rough[k], rough, much)
    if metal_ is not None:
        p.metal[k] = mix(p.metal[k], metal_, much)


chance = lambda k: (b.broad[k], b.middle[k], b.small[k])
b.wear(metal_ & ~on(*PAINTED, 'tin', 'loop'), mesh, holes=np.array(HOLES))
b.wear(on(*PAINTED, 'tin', 'loop'), mesh, sharp=17)
part_way = smooth(-0.55, 0.65, 0.9 * b.middle + 0.7 * b.broad)
b.fine *= 0.34 + 0.80 * part_way
b.edge *= 0.40 + 0.75 * part_way
print('  worn edges found')


# ================================================================ bare metal
def steel():
    b.blued(on('bands', 'nuts', 'screws', 'trigger', 'lock', 'plug', 'claws', 'eye', 'cradle'), (0.6 * on('trigger', 'lock')).astype(np.float32), 0, 0.35, keep=0, base=('#54565a', '#57493d'))
    b.blued(on(*PAINTED), 0.2, 0, 0.5, keep=0, base=('#6a6864', '#5d4d41'))
    # The bar was painted once. The chain has polished its edges, and wood and worse have rubbed the rest.
    k = on('bar', 'nose')
    wide, mid, fine = chance(k)
    y = np.abs(Y[k] - BY)
    y = np.where(Z[k] < NOSE, np.hypot(Y[k] - BY, Z[k] - NOSE), y)
    paint(k, 1.0, tone('#7f7b74') * (1 + 0.20 * b.along[k] + 0.12 * mid)[:, None], np.clip(0.34 + 0.08 * b.along[k] + 0.06 * mid, 0.16, 0.8), 1.0)
    paint(k, smooth(0.0262, 0.0300, y) * 0.8, tone('#a9a49a') * (1 + 0.1 * b.along[k])[:, None], 0.24, 1.0)
    stain = smooth(0.25, 0.85, 0.8 * wide + 0.6 * mid + 0.35 * smooth(-0.40, -0.30, Z[k])) * smooth(0.031, 0.026, y)
    paint(k, stain * 0.75, mix(tone('#2c2119'), tone('#4a3324'), smooth(-0.4, 0.6, fine)[:, None]), 0.72, 0.35)
    b.high[k] -= stain * 2.5e-5 * smooth(0, 0.8, b.speck[k])
    long = noise(sheet.pos[k] * np.array([1, 1, 0.025]), 0.0011, 2, 61)
    b.high[k] -= smooth(0.35, 0.8, long) * 1.0e-5
    paint(k, smooth(0.45, 0.85, long) * 0.35, tone('#b4aea3'), 0.30, 1.0)
    # The wheel in its nose shows as a ring.
    r = np.hypot(Y[k] - BY, Z[k] - NOSE)
    b.high[k] -= 1.8e-4 * np.exp(-((r - 0.0215) / 0.0005) ** 2)
    paint(k, 0.8 * np.exp(-((r - 0.0215) / 0.0007) ** 2), tone('#15110e'), 0.7, 0.4)


def links():
    """Dark and oily between the plates, and ground bright where the file has been."""
    k = on(*CHAIN)
    _, mid, fine = chance(k)
    paint(k, 1.0, tone('#4a4844') * (1 + 0.2 * mid + 0.1 * fine)[:, None], 0.38 + 0.08 * mid, 1.0)
    paint(k, smooth(0.9, 0.4, p.shade[k]) * 0.6, tone('#14110e'), 0.55, 0.5)
    r = np.minimum(np.hypot(Z[k] - half, Y[k]), np.hypot(Z[k] + half, Y[k]))
    head = (np.abs(NX[k]) > 0.8) * smooth(0.0019, 0.0016, r)
    b.high[k] += 1.6e-4 * head
    paint(k, head * 0.8, tone('#8d887e'), 0.30, 1.0)
    k = on('cut')
    paint(k, smooth(0.0052, 0.0070, Y[k]) * 0.9, tone('#aba69b') * (1 + 0.1 * b.small[k])[:, None], 0.24, 1.0)
    paint(k, (NZ[k] < -0.5) * (Y[k] > 0.003) * 0.9, tone('#c2bdb2'), 0.18, 1.0)


def cast():
    """The cylinder: cast light metal gone grey, black with oil and heat near the exhaust."""
    k = on('fins', 'head')
    _, mid, fine = chance(k)
    paint(k, 1.0, tone('#75736e') * (1 + 0.14 * mid + 0.10 * fine)[:, None], np.clip(0.52 + 0.08 * fine, 0.2, 0.9), 1.0)
    b.high[k] += 2.2e-5 * b.speck[k]
    paint(k, smooth(0.95, 0.45, p.shade[k]) * 0.85, tone('#14110e'), 0.72, 0.35)
    paint(k, 0.55 * smooth(-0.225, -0.262, Z[k]) * smooth(-0.6, 0.5, mid + 0.4), tone('#241a13'), 0.68, 0.5)
    paint(k, smooth(0.35, 0.8, b.edge[k] + 0.25 * mid) * 0.7, tone('#a19d95'), 0.34, 1.0)
    k = on('pot', 'spout')
    wide, mid, fine = chance(k)
    rust = mix(tone('#2a1a12'), tone('#5b3520'), smooth(-0.5, 0.6, 0.7 * mid + 0.6 * fine)[:, None])
    paint(k, 1.0, rust, 0.78 + 0.08 * fine, 0.35)
    b.high[k] += 3.0e-5 * b.speck[k] + 2.0e-5 * fine
    paint(k, smooth(0.1, 0.7, wide + 0.4 * mid) * 0.5, tone('#4c4a4c'), 0.5, 0.9)
    paint(k, smooth(0.9, 0.4, p.shade[k]) * 0.8, tone('#0a0908'), 0.85, 0.1)
    k = on('spout')
    paint(k, smooth(-0.044, -0.052, X[k]) * 0.8, tone('#0c0a09'), 0.85, 0.1)


# ================================================================ paint: the orange of the buoys, twenty summers old
def coat():
    k = on(*PAINTED)
    wide, mid, fine = chance(k)
    at = sheet.pos[k]
    flake = noise(at, 0.0085, 6, 71)
    worn = 1.05 * b.edge[k] + 0.75 * b.fine[k] + 0.60 * flake + 0.30 * wide + 0.10 * noise(at, 0.05, 2, 73)
    # Gone where the left arm rubs, and where the oil runs down.
    worn = worn + 0.20 * smooth(0.0, 0.025, Y[k]) * on('case')[k] + 0.10 * on('shell')[k]
    top_, under = smooth(0.700, 0.670, worn), smooth(0.790, 0.750, worn)
    paint(k, under, mix(tone('#4c241a'), tone('#5e3326'), smooth(-0.4, 0.5, mid)[:, None]), 0.74, 0.0)
    orange = mix(tone('#6f2c17'), tone('#8d4321'), smooth(-0.6, 0.6, 0.8 * wide + 0.5 * mid)[:, None]) * (1 + 0.07 * fine)[:, None]
    orange = mix(orange, tone('#a8764f'), (0.35 * smooth(0.1, 0.9, wide + 0.4 * mid) * (NY[k] > 0.4))[:, None])
    paint(k, top_, orange, np.clip(0.48 + 0.10 * mid + 0.06 * fine, 0.2, 0.9), 0.0)
    b.high[k] += top_ * 9.0e-5 + under * 5.0e-5 + 0.6e-5 * noise(at, 0.0011, 2, 75) * top_
    down = noise(at * np.array([1, 0.06, 1]), 0.0030, 3, 77)
    paint(k, smooth(0.40, 0.95, down + 0.4 * mid) * 0.42 * (np.abs(NY[k]) < 0.6), tone('#1a1510'), 0.55)
    paint(k, smooth(0.92, 0.45, p.shade[k]) * 0.80, tone('#0f0d0a'), 0.72)
    # Oil and sawdust below the tank and round the slot of the bar.
    oil = 0.75 * smooth(-0.015, 0.012, Y[k]) * (Z[k] > -0.165) + 0.6 * smooth(-0.262, -0.292, Z[k])
    paint(k, oil * smooth(-0.35, 0.6, mid + 0.5 * wide), tone('#17110b'), 0.34)
    h = b.hair[k] * top_
    paint(k, h * 0.30, tone('#c07a4c'), 0.5)
    b.high[k] -= h * 2.0e-5
    k = on('behind')
    paint(k, 1.0, tone('#0c0b0a'), 0.8, 0.2)


STENCIL = 'stardos-stencil.woff2'


def stencilled(plate, k, a, up, colour, left):
    touch = b.lay(plate, k, full(k, a), full(k, up))[1][k]
    at = sheet.pos[k]
    keep = smooth(-0.10, 0.02, 0.8 * noise(at, 0.0050, 5, 81) + 0.3 * noise(at, 0.0012, 2, 82) - 0.45 * b.edge[k] + left) * smooth(0.40, 0.60, touch)
    keep = keep * (p.metal[k] < 0.3) * (1 - 0.7 * b.hair[k])
    paint(k, keep * 0.90, tone(colour) * (1 + 0.10 * b.middle[k] + 0.06 * b.small[k])[:, None], 0.62, 0.0)
    b.high[k] += keep * 3.5e-5


def marks():
    q = Plate(60, 30, 24)
    q.touch = ndimage.gaussian_filter(np.maximum(q.text('SLIP', -8, 0, 11.0, STENCIL, gap=0.7), q.text('2', 20, 0, 15.0, STENCIL)), 1.2)
    k = on('case') & (NX < -0.9) & (Y > -0.030) & (Z > -0.160)
    stencilled(q, k, (Z[k] + 0.1050) * 1000, (Y[k] + 0.0120) * 1000, '#cfc4a6', 0.34)


def plaque():
    """Its name, on a plate of brass that somebody still polishes with a thumb."""
    q = Plate(58, 25, 30)
    line = lambda y, half_: smooth(0.21, 0.11, np.abs((q.tall / 2 - (np.arange(q.h) + 0.5) / 30) - y))[:, None] * (np.abs((np.arange(q.w) + 0.5) / 30 - 29) < half_)[None]
    words = np.maximum.reduce([q.text('KEELHAULER', 0, 3.6, 6.4, gap=0.55), line(-0.9, 21), q.text('YARD MADE · CUTS WHAT FLOATS', 0, -4.2, 2.35, gap=0.16), q.text('AND WHAT DOES NOT', 0, -8.0, 2.35, gap=0.30)])
    soft = ndimage.gaussian_filter(words, 1.0)
    q.high, q.touch = (-0.24 * soft).astype(np.float32), soft.astype(np.float32)
    k = on('plate')
    b.brass(k)
    q_ = k & (NX < -0.8)
    high, touch = (v[q_] for v in b.lay(q, q_, full(q_, (Z[q_] - PLATE[2]) * 1000), full(q_, (Y[q_] - PLATE[1]) * 1000))[:2])
    b.high[q_] += high
    paint(k, smooth(-0.5, 0.6, b.middle[k] + 0.5 * b.broad[k]) * 0.45, tone('#6b4a22'), 0.46, 1.0)
    paint(q_, smooth(0.2, 0.6, touch) * 0.95, tone('#140e08'), 0.72, 0.3)
    k = on('cap', 'pipe')
    b.brass(k, 0.5)
    paint(on('pipe'), 1.0, tone('#8a5234') * (1 + 0.2 * b.middle[on('pipe')])[:, None], 0.40, 1.0)
    paint(k, smooth(0.95, 0.5, p.shade[k]) * 0.7, tone('#1f1509'), 0.6, 0.5)
    paint(k, smooth(0.45, 1.0, b.middle[k] + 0.4 * b.broad[k]) * 0.5, tone('#4c6a5a'), 0.7, 0.3)


def label():
    """Printed tin: a cream band with a cod on it, blue above and below, and rust coming through."""
    k = on('tin')
    x, r = X[k] - TIN[0], np.hypot(Y[k] - TIN[1], Z[k] - TIN[2])
    a = np.arctan2(Z[k] - TIN[2], Y[k] - TIN[1])     # 0 on top, and more towards the shooter
    wide, mid, fine = chance(k)
    side_ = np.abs(NX[k]) < 0.5
    paint(k, 1.0, tone('#8b877e') * (1 + 0.12 * mid)[:, None], 0.34 + 0.06 * fine, 1.0)
    # Read from behind the saw: the words run from left to right along the tin.
    cod = np.zeros((1, 1), np.float32)
    v, u = R * 1000 * a, x * 1000
    q2 = Plate(98, 230, 16)
    for y0 in (-41.0, 72.0):
        words2 = np.maximum.reduce([q2.text('COD LIVER', 0, y0 + 11.5, 6.4, gap=0.45), q2.text('OIL', -14.5, y0 + 1.6, 6.4, gap=0.45), q2.text('THIRD PRESSING', 8.5, y0 + 3.4, 2.4, gap=0.14), q2.text('NOT FOR CHILDREN', 8.5, y0 - 0.6, 2.4, gap=0.06)])
        # The cod: a long body, a fork for a tail, three fins and the thread on its chin.
        g = lambda pts: [(px_ * 0.80, py_ * 0.80 + y0 - 9.5) for px_, py_ in pts]
        t = np.linspace(0, 1, 40)
        back, belly = 5.2 * np.sin(np.pi * t ** 0.62) ** 0.9, 4.6 * np.sin(np.pi * t ** 0.55) ** 1.0
        fish = q2.mask(g(list(zip(-26 + 44 * t, back + 0.5)) + list(zip((-26 + 44 * t)[::-1], (-belly + 0.5)[::-1]))), g([(16, 1.6), (27, 6.4), (24, 0.5), (27, -5.4), (16, -0.6)]), g([(-12, 5.0), (-7, 8.8), (-4, 4.9)]), g([(-2, 4.8), (4, 8.2), (6, 3.8)]), g([(8, 3.4), (12.5, 6.2), (13.5, 2.4)]),
                       less=[g([(-22.4 + 0.9 * math.cos(s), 1.9 + 0.9 * math.sin(s)) for s in np.linspace(0, 6.28, 12)]), g([(-18.6, 4.2), (-18.0, 4.2), (-17.4, -3.0), (-18.0, -3.0)])])
        cod = np.maximum(cod if cod.shape == (q2.h, q2.w) else 0, np.maximum(words2, fish))
    q2.touch = cod.astype(np.float32)
    px = q2.px(np.stack([u, -v], -1))
    ink = ndimage.map_coordinates(ndimage.gaussian_filter(q2.touch, 0.8), [px[:, 1] - 0.5, px[:, 0] - 0.5], order=1, cval=0)
    band = smooth(44.0, 43.6, np.abs(u))
    blue = np.maximum(smooth(38.4, 38.8, np.abs(u)), smooth(1.0, 0.7, np.abs(np.abs(u) - 36.4)))
    cream = tone('#b9a77c') * (1 + 0.08 * mid)[:, None]
    navy = tone('#23384a') * (1 + 0.10 * mid)[:, None]
    red = tone('#6d2318')
    colour = mix(cream, navy, np.clip(blue, 0, 1)[:, None])
    colour = mix(colour, navy, smooth(0.35, 0.65, ink)[:, None])
    colour = mix(colour, red, (smooth(0.35, 0.65, ink) * (np.abs(((-v - 72 + 56.5) % 113) - 56.5 - 11.5) < 4.6))[:, None])
    at = sheet.pos[k]
    keep = smooth(0.62, 0.56, 0.9 * b.edge[k] + 0.6 * b.fine[k] + 0.62 * noise(at, 0.0075, 6, 171) + 0.30 * wide) * side_
    paint(k, band * keep, colour, 0.40 + 0.08 * mid, 0.0)
    b.high[k] += band * keep * 3e-5
    rust = smooth(0.42, 0.85, 0.7 * noise(at, 0.012, 5, 173) + 0.5 * wide + 0.35 * b.edge[k] + 0.25 * (1 - keep))
    paint(k, rust * 0.85, mix(tone('#3a2115'), tone('#6b3c20'), smooth(-0.4, 0.6, fine)[:, None]), 0.80, 0.2)
    b.high[k] += rust * 2.5e-5 * b.speck[k]
    paint(k, smooth(0.95, 0.5, p.shade[k]) * 0.75, tone('#120d08'), 0.6)
    # What has run over at the cap, on its way down to the shooter.
    run_ = np.exp(-((u + 5.0 + 1.5 * mid) / 7.0) ** 2) * smooth(-0.3, 0.1, a) * smooth(2.2, 1.0, a)
    paint(k, run_ * 0.70, tone('#2a1a0a'), 0.22)
    # A dent, where it once fell.
    b.high[k] -= 9e-4 * np.exp(-(((u - 21) / 9) ** 2 + ((v - 33) / 11) ** 2))


def bound():
    """Tarred twine, turn beside turn, and the bare tube below it."""
    k = on('tube')
    tree = cKDTree(np.stack([np.interp(np.linspace(0, FAR[-1], 4000), FAR, TUBE[:, i]) for i in range(3)], 1))
    far = np.linspace(0, FAR[-1], 4000)[tree.query(sheet.pos[k])[1]]
    wide, mid, fine = chance(k)
    paint(k, 1.0, tone('#4d4a46') * (1 + 0.15 * mid)[:, None], 0.42 + 0.1 * mid, 1.0)
    paint(k, smooth(0.0, 0.7, wide + 0.5 * mid) * 0.7, tone('#3e281b'), 0.8, 0.3)
    on_ = smooth(BOUND[0] - 0.001, BOUND[0] + 0.001, far) * smooth(BOUND[1] + 0.001, BOUND[1] - 0.001, far)
    twine(k, far, on_, 0.0027)
    # The right hand's: round the bar of the loop.
    k = on('loop')
    wide, mid, fine = chance(k)
    paint(k, 1.0, tone('#1d1b1a') * (1 + 0.15 * mid)[:, None], np.clip(0.50 + 0.08 * mid, 0.2, 0.9), 0.0)
    paint(k, smooth(0.45, 0.85, b.edge[k] + 0.3 * mid) * 0.6, tone('#4b4641'), 0.52)
    paint(k, smooth(0.95, 0.5, p.shade[k]) * 0.6, tone('#0b0a09'), 0.8)
    on_ = smooth(-0.050, -0.048, Z[k]) * smooth(0.036, 0.034, Z[k]) * (Y[k] > -0.020)
    twine(k, Z[k] + 0.0015 * np.sin(np.arctan2(X[k], Y[k])), on_, 0.0027)


def twine(k, far, on_, thick):
    t = (far / thick) % 1
    turn_ = np.floor(far / thick)
    round_ = np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1))
    strand = np.sin((np.arctan2(X[k], Y[k]) * 16 + t * 5 + turn_) * 1.0)
    b.high[k] += on_ * (4.2e-4 * round_ + 0.35e-4 * strand)
    colour = mix(tone('#241b13'), tone('#3f3122'), np.clip(0.45 + 0.35 * b.middle[k] + 0.2 * strand + 0.15 * np.sin(turn_ * 2.4), 0, 1)[:, None])
    paint(k, on_, colour * (0.45 + 0.55 * round_)[:, None], 0.72 - 0.18 * smooth(0, 0.8, b.broad[k] + 0.3), 0.0)
    p.shade[k] *= 1 - 0.45 * on_ * (1 - round_)


def rest():
    k = on('cork')
    _, mid, fine = chance(k)
    at = sheet.pos[k]
    paint(k, 1.0, tone('#8a6a45') * (1 + 0.16 * mid + 0.10 * fine)[:, None], 0.80, 0.0)
    pit = smooth(0.45, 0.8, noise(at, 0.0030, 3, 201))
    b.high[k] -= pit * 3.0e-4
    paint(k, pit * 0.75, tone('#2a1b10'), 0.9)
    far = (at - CORD) @ WAY
    paint(k, smooth(0.0010, 0, np.abs(far - 0.020) - 0.0052) * smooth(-0.5, 0.1, mid + 0.5 * fine + 0.15), tone('#8d2a1a'), 0.62)
    paint(k, smooth(0.95, 0.5, p.shade[k]) * 0.5, tone('#1a110a'), 0.8)
    k = on('cord')
    paint(k, 1.0, tone('#6d604a') * (1 + 0.2 * b.small[k])[:, None], 0.85, 0.0)
    b.high[k] += 1.5e-4 * np.sin((sheet.pos[k] @ WAY) * 2600 + 3 * np.arctan2(X[k], Z[k]))
    k = on('china')
    paint(k, 1.0, tone('#c9c3b2') * (1 + 0.05 * b.middle[k])[:, None], 0.22, 0.0)
    paint(k, smooth(0.9, 0.5, p.shade[k]) * 0.6, tone('#2a2018'), 0.5)
    k = on('boot', 'cable')
    paint(k, 1.0, tone('#191716') * (1 + 0.2 * b.middle[k])[:, None], 0.48 + 0.1 * b.middle[k], 0.0)


for work in (steel, links, cast, coat, marks, plaque, label, bound, rest):
    work()
    print('  ' + work.__name__)

# ================================================================ done
pictures = b.pictures()
home = lambda name: (mesh.pick(is_(name)), np.zeros(3))
nodes = dict(body=(mesh.pick(body), np.zeros(3)), lever=(mesh.pick(is_('trigger')), TRIGGER), chain=(chained(mesh), np.zeros(3)), tie=home('tie'), cut=home('cut'))
write(TO, 'saw', nodes, dict(sight=(0, 0.1200, -0.1000), muzzle=(BX, BY, NOSE - RIDE), eject=(-0.0560, 0.0350, -0.3280)), pictures, (92, 92, 86))
