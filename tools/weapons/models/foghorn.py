"""Foghorn, the belt gun of the tide watch. Proportions, butt and carrying handle after "Bren Mk1 LMG" by maximiliaanmaene, CC BY 4.0. Its idea: it stands on the
quay next to the foghorn and is used for the same thing. The muzzle is the bell of a horn, a horn with its three rings of sound is cast on the receiver, and the barrel is
marked in fathoms like a sounding line. All of it is built anew here, with real edges, so it needs `pip install bpy`. Nothing of the model's pictures is used."""
import math
import os
import sys
import numpy as np
from scipy import ndimage
import metal
metal.AXIS = 0.020
from metal import *
from engrave import Plate, smooth
from finish import Bench
from shop import N, Mesh, lathe, mix, noise, relay, scratches, shaded, tone, write

TO = sys.argv[2]
BOLT, MAG, COVER = np.array([0.03, 0.03, -0.08]), np.array([-0.05, -0.045, -0.12]), np.array([0, 0.05, -0.02])
PARTS, made, HOLES = {}, [], []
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


def screw(at, way, r=0.0034, high=0.0010, turn=0.4, sides=11):
    """A slotted head. The slot is real, so it is dark by itself."""
    c, s, w, l = math.cos(turn), math.sin(turn), r * 0.17, r * 1.3
    o = join(rod(r, -high, 0.0010, sides, 0, 0), solid([[(a * c - b * s, a * s + b * c, h) for a, b in ((-l, -w), (l, -w), (l, w), (-l, w))] for h in (-high - 0.01, -high + min(0.00075, high * 0.8))]))
    HOLES.append([*at, r * 0.8])
    seen = way[0] < 0.5 and way[1] > -0.5           # nobody looks at the others from close by
    return facing_to(finished(o, 0.00028 if seen else 0, y=0), way, at)


def rivet(at, way, r=0.0022, high=0.0011, sides=14):
    return facing_to(facing(lathe([(0.0006, r), (0, r), (-high * 0.45, r * 0.90), (-high * 0.85, r * 0.58), (-high, 0.00001)], sides, (0, 0, r * 6, r * 1.8), crease=70)), way, at)


# ================================================================ barrel: ten lands, a fathom each, and two fins between them
LAND, STEP, FINE = 0.0262, 0.024, 30
land = lambda i: (-0.240 - STEP * i, -0.252 - STEP * i)
line = [(-0.2390, 0.0180), (-0.2390, LAND - 0.0005)]
for i in range(10):
    a, e = land(i)
    line += [(a, LAND - 0.0005), (a - 0.0005, LAND), (e + 0.0005, LAND), (e, LAND - 0.0005), (e, 0.0186)]
    if i < 9:
        for z in (e - 0.0027, e - 0.0073):
            line += [(z, 0.0186), (z - 0.0003, 0.0252), (z - 0.0017, 0.0252), (z - 0.0020, 0.0186)]
        line += [(e - 0.012, 0.0186)]
barrel = turned(line[1:], FINE)
hidden = (barrel.pos[..., 1] < -0.0005).all(1) & (barrel.pos[..., 2] > -0.428).all(1) & (barrel.pos[..., 2] < -0.2405).all(1)
add('barrel', barrel.pick(~hidden))
add('bare', turned([(-0.4680, 0.0186), (-0.4735, 0.0186), (-0.4742, 0.0194), (-0.4985, 0.0194), (-0.4995, 0.0184), (-0.4995, 0.0132), (-0.5035, 0.0118), (-0.6400, 0.0113), (-0.6440, 0.0135), (-0.6475, 0.0135), (-0.6480, 0.0128)], 32, crease=30))
# The bell. Brass, turned, with a rolled rim.
add('bell', turned([(-0.6470, 0.0120), (-0.6470, 0.0145), (-0.6477, 0.0152), (-0.6535, 0.0152), (-0.6542, 0.0145), (-0.6550, 0.0136), (-0.6680, 0.0140), (-0.6700, 0.0152), (-0.6722, 0.0152), (-0.6740, 0.0143), (-0.6860, 0.0155), (-0.6970, 0.0177), (-0.7060, 0.0206), (-0.7140, 0.0243), (-0.7205, 0.0281), (-0.7250, 0.0306),
                    (-0.7262, 0.0317), (-0.7280, 0.0322), (-0.7298, 0.0317), (-0.7308, 0.0305), (-0.7304, 0.0293)], 40, crease=42))
add('throat', turned([(-0.7304, 0.0293), (-0.7230, 0.0262), (-0.7140, 0.0212), (-0.7040, 0.0168), (-0.6920, 0.0136), (-0.6780, 0.0117), (-0.6690, 0.0112)], 40, crease=60))
add('muzzle', turned([(-0.6690, 0.0113), (-0.6690, 0.0084)], 40), turned([(-0.6690, 0.0084), (-0.6750, 0.0084), (-0.6758, 0.0076), (-0.6760, 0.0060), (-0.6750, 0.0047), (-0.6735, 0.0043)], 24, crease=28))
lands = lambda z, a: 0.00415 + 0.00022 * np.clip(np.sin(4 * (a - z * 24)) * 2.2, -1, 1)
rifled = skin(lambda z, a: np.stack([np.sin(a) * lands(z, a), 0.020 + np.cos(a) * lands(z, a), z], -1), np.linspace(-0.6735, -0.6300, 6), np.linspace(0, 2 * math.pi, 33))
rifled.nor *= np.sign((rifled.nor * (np.array([0, 0.020, 0]) - rifled.pos) * np.array([1, 1, 0])).sum())
add('bore', facing(rifled), lid(np.c_[circle(0.0046, 20), np.full(20, -0.6300)], (0, 0, -1)))

# ---------------------------------------------------------------- front sight: a post between two horns
U = [(-0.0060, 0.0360), (-0.0064, 0.0460), (-0.0120, 0.0545), (-0.0128, 0.0790), (-0.0104, 0.0790), (-0.0096, 0.0570), (-0.0040, 0.0510), (0.0040, 0.0510), (0.0096, 0.0570), (0.0104, 0.0790), (0.0128, 0.0790), (0.0120, 0.0545), (0.0064, 0.0460), (0.0060, 0.0360)]
U = rounded(U, [0, 0.006, 0.006, 0.0010, 0.0010, 0.004, 0.003, 0.003, 0.004, 0.0010, 0.0010, 0.006, 0.006, 0], 4)
side = flat(rounded([(-0.4965, 0.0340), (-0.4765, 0.0340), (-0.4775, 0.0560), (-0.4790, 0.0830), (-0.4870, 0.0830), (-0.4905, 0.0560)], [0, 0, 0.02, 0, 0, 0.02], 4), -0.02, 0.02)
post = solid([[(-w, y, z0), (w, y, z0), (w, y, z1), (-w, y, z1)] for y, w, z0, z1 in ((0.0490, 0.0024, -0.4862, -0.4790), (0.0600, 0.0015, -0.4848, -0.4806), (0.0765, 0.0012, -0.4840, -0.4814))])
add('front', finished(join(join(bar(U, -0.4965, -0.4765), side, how='INTERSECT'), post, how='UNION'), 0.0004, round_=False))
add('screws', *[screw((s * 0.0194, 0.0200, -0.4865), (s, 0, 0), 0.0030, 0.0007, 0.5 + s) for s in (-1, 1)])

# ---------------------------------------------------------------- the legs, folded forward
ring_ = join(rod(0.0158, -0.5300, -0.5140, 24), flat(rounded([(-0.5290, 0.0120), (-0.5290, 0.0012), (-0.5150, 0.0012), (-0.5150, 0.0120)], [0, 0.004, 0.004, 0], 4), -0.0100, 0.0100), how='UNION')
add('legs', finished(join(ring_, rod(0.0114, -0.54, -0.50, 12)), 0.0006))
for s in (-1, 1):
    add('legs', sweep([(s * 0.0128, 0.0052, -0.5165), (s * 0.0132, 0.0046, -0.5260), (s * 0.0140, 0.0015, -0.5330), (s * 0.0146, -0.0010, -0.5420), (s * 0.0150, -0.0014, -0.5960)], 0.0043, 10)[0], sweep([(s * 0.0150, -0.0014, -0.5955), (s * 0.0151, -0.0015, -0.5975), (s * 0.0151, -0.0015, -0.5990)], np.array([0.0050, 0.0052, 0.0050]), 10)[0],
        sweep([(s * 0.0151, -0.0015, -0.5985), (s * 0.0153, -0.0016, -0.6330)], 0.0031, 8)[0], facing_to(finished(rod(0.0051, -0.0016, 0.0016, 14, 0, 0), 0.0005, y=0), (s, 0, 0), (s * 0.0172, 0.0052, -0.5195)))
    add('legs', finished(solid([np.c_[c[:, 0] + s * 0.0153, c[:, 1] - 0.0016, np.full(len(c), z)] for z, c in ((-0.6300, oblong(0.0040, 0.0040, 0.0020, 3)), (-0.6360, oblong(0.0030, 0.0062, 0.0020, 3)), (-0.6440, oblong(0.0022, 0.0070, 0.0018, 3)))]), 0.0005, round_=False))
    add('screws', screw((s * 0.0188, 0.0052, -0.5195), (s, 0, 0), 0.0028, 0.0006, 1.1 * s))

# ================================================================ forend
f = np.linspace(-math.pi / 2, math.pi / 2, 17)


def forend(t, shrink=0.0):
    """Its outline across the gun: a trough around the barrel."""
    w, d = 0.0246 + 0.0009 * math.sin(t * math.pi) - 0.0022 * t ** 3 - shrink, 0.0334 + 0.0006 * math.sin(t * math.pi) - 0.0030 * t ** 3 - shrink
    k = (np.abs(np.sin(f)) ** 2.5 + np.abs(np.cos(f)) ** 2.5) ** (-1 / 2.5)
    out = np.c_[np.sin(f) * k * w, 0.0020 - np.cos(f) * k * d]
    g = np.linspace(math.radians(131), math.radians(229), 9)
    return np.vstack([[(-w, 0.0030)], out[1:-1], [(w, 0.0030)], np.c_[np.sin(g) * 0.0268, 0.020 + np.cos(g) * 0.0268]])


stations = np.linspace(0, 1, 9)
wood = solid([np.c_[forend(t), np.full(26, -0.2410 - 0.1870 * t)] for t in stations])
for s in (-1, 1):
    ends = [(-0.2600, 0.0002), (-0.2630, 0.0040), (-0.2700, 0.0058), (-0.4000, 0.0058), (-0.4070, 0.0040), (-0.4100, 0.0002)]
    wood = join(wood, solid([np.c_[circle(r, 18, s * 0.0296, -0.0085) * 1.0, np.full(18, z)] for z, r in ends]))
add('forend', finished(wood, 0.0011, y=0.0, round_=False, segments=2))
add('cap', finished(solid([np.c_[forend(t, k), np.full(26, z)] for z, t, k in ((-0.4275, 1.0, -0.0010), (-0.4350, 1.0, -0.0010), (-0.4385, 1.0, 0.0012))]), 0.0006, round_=False, segments=2))
add('screws', *[screw((s * 0.0236, 0.0040 - 0.0065, -0.4310), (s, 0, 0), 0.0024, 0.0008, 0.3 + s) for s in (-1, 1)], screw((0, -0.0311, -0.4180), (0, -1, 0), 0.0036, 0.0006), screw((0, -0.0320, -0.2600), (0, -1, 0), 0.0036, 0.0006))

# ---------------------------------------------------------------- the handle to carry it by
C0 = -0.2580
hub = join(rod(0.0283, C0 - 0.0052, C0 + 0.0052, 36), bar(rounded([(-0.0150, 0.0380), (-0.0280, 0.0310), (-0.0372, 0.0405), (-0.0322, 0.0492), (-0.0170, 0.0470)], [0, 0, 0.0046, 0.0046, 0], 6), C0 - 0.0046, C0 + 0.0046), how='UNION')
hub = join(hub, rod(0.0240, C0 - 0.02, C0 + 0.02, 20), bar([(-0.03, -0.02), (0.03, -0.02), (0.03, 0.0005), (-0.03, 0.0005)], C0 - 0.02, C0 + 0.02))
add('hub', finished(hub, 0.0007), screw((-0.0288, 0.0402, C0 + 0.0046), (0, 0, 1), 0.0028, 0.0008, 0.9, 14))
add('hub', facing_to(facing(lathe([(0.0030, 0.0058), (-0.0012, 0.0058), (-0.0018, 0.0052), (-0.0018, 0.0030)], 20, (0, 0, 0.034, 0.008), crease=40)), unit(np.array([-0.0210, 0.0130, 0])), (-0.0362, 0.0468, C0)))
way = bent([(-0.0300, 0.0430, C0), (-0.0510, 0.0560, C0), (-0.0510, 0.0560, -0.3520)], 0.0100, arc=9)
add('rod', sweep(way, 0.0033, 12, up=(0, 0, 1))[0])
add('hold', turned([(-0.2720, 0.0034), (-0.2720, 0.0068), (-0.2730, 0.0082), (-0.2760, 0.0090), (-0.2800, 0.0086), (-0.2860, 0.0080), (-0.2960, 0.0088), (-0.3080, 0.0094), (-0.3200, 0.0092), (-0.3300, 0.0083), (-0.3360, 0.0080), (-0.3410, 0.0087), (-0.3440, 0.0088), (-0.3465, 0.0076), (-0.3470, 0.0060), (-0.3470, 0.0030)], 24, y=0.0560, crease=50, x=-0.0510))
add('nut', turned([(-0.3470, 0.0030), (-0.3470, 0.0056), (-0.3476, 0.0060), (-0.3500, 0.0060), (-0.3508, 0.0054), (-0.3528, 0.0040), (-0.3536, 0.0001)], 16, y=0.0560, crease=40, x=-0.0510), turned([(-0.2690, 0.0030), (-0.2690, 0.0058), (-0.2696, 0.0062), (-0.2716, 0.0062), (-0.2722, 0.0056), (-0.2722, 0.0030)], 20, y=0.0560, crease=40, x=-0.0510))

# ================================================================ receiver
W = 0.0235
shape = flat(rounded([(-0.2300, 0.0045), (0.0040, 0.0045), (0.0200, 0.0105), (0.0350, 0.0105), (0.0350, 0.0420), (-0.2300, 0.0420)], [0, 0.012, 0.010, 0, 0, 0], 6), -W, W)
shape = join(shape, bar(rect(-W, W, -0.0050, 0.0420, 0.0026, 5), -0.30, 0.10), how='INTERSECT')
low = flat(rounded([(-0.2350, 0.0140), (-0.2350, -0.0200), (-0.2290, -0.0260), (-0.1130, -0.0260), (-0.0960, -0.0110), (-0.0960, 0.0140)], [0, 0.003, 0.003, 0.010, 0.006, 0], 5), -0.0222, 0.0222)
frame = flat(rounded([(-0.1000, 0.0140), (-0.1000, -0.0088), (0.0230, -0.0088), (0.0238, 0.0040), (0.0238, 0.0140)], [0, 0, 0.002, 0.006, 0], 4), -0.0160, 0.0160)
trunnion = rod(0.0285, -0.2388, -0.2270, 48)
panel = flat(rect(-0.2245, -0.0680, 0.0075, 0.0290, 0.0032), -W - 0.0011, 0)
guard_ = flat(rect(-0.1530, -0.0930, -0.0040, 0.0215, 0.0040), 0, W + 0.0011)
rail = flat(rect(-0.0960, 0.0100, 0.0195, 0.0232, 0.0012, 3), 0, W + 0.0013)
rail2 = flat(rect(-0.0960, 0.0100, 0.0368, 0.0396, 0.0012, 3), 0, W + 0.0013)
shape = join(shape, low, frame, trunnion, panel, guard_, rail, rail2, how='UNION')
cuts = [tall(rect(-0.0205, 0.0205, -0.2045, -0.0265, 0.0022), 0.0225, 0.06), rod(0.0135, -0.2045, 0.10, 40),
        box(-0.04, -0.0190, 0.0322, 0.06, -0.1660, -0.0720), box(0.0190, 0.04, 0.0345, 0.06, -0.1600, -0.0990),
        flat(rect(-0.0868, 0.0006, 0.0253, 0.0347, 0.0030), 0.0100, 0.04),
        flat(rect(-0.1440, -0.1010, 0.0010, 0.0172, 0.0035), 0.0050, 0.04),
        tall(oblong(0.0036, 0.0150, 0.0015, 3, z=-0.0500), -0.02, 0.0060),
        # where the horn is cast in
        flat(rect(-0.0590, 0.0310, 0.0120, 0.0385, 0.0040), -0.04, -W + 0.0010)]
add('receiver', finished(join(shape, *cuts), 0.0006, y=0.0, round_=False))
back = join(bar(rect(-0.0252, 0.0252, 0.0080, 0.0440, 0.0045), 0.0340, 0.0400), bar(rect(-0.0180, 0.0180, 0.0100, 0.0420, 0.0040), 0.0380, 0.0420), how='UNION')
add('back', finished(back, 0.0008, round_=False))
add('screws', *[screw((s * 0.0214, 0.0150, 0.0400), (0, 0, 1), 0.0024, 0.0006, 0.8 * s, 14) for s in (-1, 1)], *[screw((s * 0.0214, 0.0370, 0.0400), (0, 0, 1), 0.0024, 0.0006, 0.3 - s, 14) for s in (-1, 1)])
edge_ = [(z, y) for z in (-0.2195, -0.1950, -0.1700, -0.0730) for y in (0.0110, 0.0255)]
add('rivets', *[rivet((-W - 0.0011, y, z), (-1, 0, 0), 0.0019, 0.0009, 10) for z, y in edge_], *[rivet((W + 0.0011, y, z), (1, 0, 0), 0.0017, 0.0008, 10) for z in (-0.1490, -0.0970) for y in (0.0002, 0.0180)])
add('screws', screw((-W, 0.0072, -0.0820), (-1, 0, 0), 0.0030, 0.0008, 0.9), screw((-W, 0.0345, -0.2130), (-1, 0, 0), 0.0036, 0.0010, 2.2), screw((-W, 0.0345, -0.1800), (-1, 0, 0), 0.0030, 0.0009, 0.2),
    screw((W, 0.0345, -0.2130), (1, 0, 0), 0.0036, 0.0010, 1.2), screw((W, 0.0100, -0.2000), (1, 0, 0), 0.0036, 0.0010, 0.5), screw((W, 0.0100, -0.0600), (1, 0, 0), 0.0032, 0.0009, 2.5), screw((W, 0.0150, 0.0200), (1, 0, 0), 0.0032, 0.0009, 1.7),
    *[screw((s * 0.0222, -0.0165, -0.2190), (s, 0, 0), 0.0034, 0.0009, 1.0 + s) for s in (-1, 1)], *[screw((s * 0.0160, -0.0020, z), (s, 0, 0), 0.0028, 0.0007, z * 90 + s, 14) for s in (-1, 1) for z in (-0.0830, -0.0130)])
# The lugs of the hinge, its pin, and the plate that throws the empty cases down and forward.
lug = lambda a, e: flat(rounded([(-0.0300, 0.0405), (-0.0100, 0.0405), (-0.0125, 0.0560), (-0.0275, 0.0560)], [0, 0, 0.0070, 0.0070], 7), a, e)
add('lugs', *[finished(lug(*sorted((s * 0.0124, s * 0.0222))), 0.0006, y=0.0, round_=False) for s in (-1, 1)])
add('screws', *[screw((s * 0.0222, 0.0500, -0.0200), (s, 0, 0), 0.0040, 0.0012, 0.7 * s) for s in (-1, 1)])

# ---------------------------------------------------------------- what one sees when the lid is up: tray, guides, chamber
slot = tall(oblong(0.0060, 0.0480, 0.0030, 5, z=-0.1130), 0.02, 0.05)
tray = join(tall(rect(-0.0236, 0.0204, -0.1655, -0.0560, 0.0010, 2), 0.0310, 0.0332), slot, box(-0.03, -0.0204, 0.02, 0.05, -0.0725, -0.04))
guides = [box(x, x + 0.0024, 0.0320, 0.0348, a, e) for x in (-0.0125, 0.0092) for a, e in ((-0.1640, -0.0580),)]
stop = join(tall(rect(0.0160, 0.0204, -0.1560, -0.0860, 0.0010, 2), 0.0320, 0.0400), tall(rect(-0.0204, 0.0204, -0.0620, -0.0560, 0.0010, 2), 0.0320, 0.0362), how='UNION')
add('tray', finished(join(tray, *guides, how='UNION'), 0.0003, y=0.0, round_=False), finished(stop, 0.0004, y=0.0, round_=False))
block = tall(rect(-0.0204, 0.0204, -0.2044, -0.1660, 0.0012, 2), 0.0020, 0.0330)
block = join(block, solid([np.c_[circle(r, 28), np.full(28, z)] for z, r in ((-0.2100, 0.0050), (-0.1700, 0.0052), (-0.1655, 0.0078))]), solid([[(-0.0055, 0.0240, z) if k else (-0.0055, 0.0400, z) for k in (0, 1)] + [(0.0055, 0.0240, z), (0.0055, 0.0400, z)] for z in (-0.1700, -0.1600)]))
add('chamber', finished(block, 0.0005, segments=1))
add('screws', *[screw((s * 0.0135, 0.0330, -0.1950), (0, 1, 0), 0.0032, 0.0008, 1 + s) for s in (-1, 1)])
# The lip that leads the belt in, bent from plate.
lip = bend([(-0.0215, 0.0320), (-0.0262, 0.0302), (-0.0325, 0.0248), (-0.0370, 0.0176), (-0.0396, 0.0112), (-0.0436, 0.0082)], 15)
n = unit(np.c_[-np.gradient(lip[:, 1]), np.gradient(lip[:, 0])])
add('lip', finished(bar(np.vstack([lip + n * 0.0008, (lip - n * 0.0008)[::-1]]), -0.1610, -0.0790), 0.0005, y=0.0, round_=False),
    *[finished(bar([(-0.0230, 0.0300), (-0.0270, 0.0282), (-0.0324, 0.0224), (-0.0352, 0.0168), (-0.0230, 0.0060)], z - 0.0010, z + 0.0010), 0.0004, y=0.0, round_=False) for z in (-0.1560, -0.0840)])
# The bracket that the box hangs from, and its catch.
bracket = join(flat(rect(-0.1640, -0.0990, -0.0215, -0.0065, 0.0020, 3), -0.0262, -0.0215), flat(rect(-0.1620, -0.1010, -0.0110, -0.0075, 0.0010, 3), -0.0290, -0.0255), how='UNION')
add('bracket', finished(join(bracket, *[box(-0.04, -0.0240, -0.03, 0.0, z - 0.0040, z + 0.0040) for z in (-0.1460, -0.1170)]), 0.0005, y=0.0, round_=False))
add('screws', *[screw((-0.0262, -0.0165, z), (-1, 0, 0), 0.0026, 0.0007, z * 50, 14) for z in (-0.1560, -0.1070)])

# ---------------------------------------------------------------- the horn, cast in brass, and three rings of its sound
HX, HY, HZ = -W + 0.0010, 0.0252, -0.0160           # the ground it lies on, its axis, the mouth of its bell
horn = [(0.0268, 0.0001), (0.0268, 0.0026), (0.0262, 0.0032), (0.0248, 0.0034), (0.0240, 0.0030), (0.0236, 0.0021), (0.0180, 0.0021), (0.0174, 0.0030), (0.0158, 0.0030), (0.0152, 0.0022), (0.0100, 0.0025), (0.0040, 0.0031), (-0.0020, 0.0041), (-0.0070, 0.0056), (-0.0110, 0.0076), (-0.0138, 0.0096), (-0.0150, 0.0107), (-0.0156, 0.0112), (-0.0166, 0.0113), (-0.0172, 0.0107), (-0.0166, 0.0096), (-0.0150, 0.0070), (-0.0138, 0.0001)]
cast = turned(horn, 32, y=HY, crease=45)
cast.pos = cast.pos * np.array([0.60, 1, 1]) + np.array([HX, 0, 0])
cast.nor = unit(cast.nor * np.array([1 / 0.60, 1, 1]))
add('horn', facing(cast.pick((cast.pos[..., 0] < HX - 0.0001).any(1))))
feet = [finished(flat(rounded([(z - 0.0022, 0.0136), (z + 0.0022, 0.0136), (z + 0.0011, 0.0180), (z + 0.0011, HY), (z - 0.0011, HY), (z - 0.0011, 0.0180)], [0.0008, 0.0008, 0.002, 0, 0, 0.002], 3), HX - 0.0014, HX + 0.0003), 0.0003, y=0.0, round_=False) for z in (0.0166, 0.0010)]
add('horn', *feet, finished(flat(rect(-0.0024, 0.0206, 0.0131, 0.0150, 0.0008, 3), HX - 0.0019, HX + 0.0003), 0.0003, y=0.0, round_=False))
for r, open_, thick in ((0.0125, 40, 0.00110), (0.0200, 35, 0.00125), (0.0275, 28, 0.00140)):
    t = np.linspace(-1, 1, 17)
    t = np.sign(t) * (1 - (1 - np.abs(t)) ** 1.5)                     # close together at its ends, which are round
    a, high = np.radians(t * open_), np.sqrt(np.clip(1 - ((np.abs(t) * r * math.radians(open_) - (r * math.radians(open_) - thick)).clip(0) / thick) ** 2, 0.02, 1))
    arc, _ = sweep(np.stack([np.full(17, HX), HY + np.sin(a) * r, HZ + 0.0010 - np.cos(a) * r], -1), thick * high, 10, up=(1, 0, 0), wide=1.0)
    add('rings', arc.pick((arc.pos[..., 0] < HX + 0.0001).any(1)))

# ---------------------------------------------------------------- trigger, guard, grip, butt
blade = rounded([(-0.0520, -0.0060), (-0.0425, -0.0060), (-0.0420, -0.0150), (-0.0440, -0.0215), (-0.0480, -0.0290), (-0.0505, -0.0295), (-0.0486, -0.0215), (-0.0482, -0.0150)], [0, 0, 0.01, 0.01, 0.001, 0.0010, 0.012, 0.012], 5)
add('trigger', finished(flat(blade, -0.0031, 0.0031), 0.0011, y=0.0, round_=False))
line = bent([(0, -0.0240, -0.1080), (0, -0.0345, -0.0880), (0, -0.0350, -0.0350), (0, -0.0390, -0.0120), (0, -0.0400, 0.0)], 0.010, arc=6)
add('guard', sweep(line, 0.0021, 10, up=(0, 1, 0), wide=2.3)[0])
a = np.linspace(0, 2 * math.pi, 28, endpoint=False)


def grip(y, out=0.0):
    front = np.interp(y, [-0.10, -0.08, -0.05, -0.030, -0.0088], [0.0012, -0.0027, -0.0086, -0.0135, -0.0190])
    rear = np.interp(y, [-0.10, -0.08, -0.05, -0.032, -0.018, -0.0088], [0.0470, 0.0434, 0.0378, 0.0330, 0.0268, 0.0238])
    w = np.interp(y, [-0.10, -0.075, -0.045, -0.0088], [0.0166, 0.0158, 0.0154, 0.0148]) + out
    k = (np.abs(np.cos(a)) ** 2.4 + np.abs(np.sin(a)) ** 2.4) ** (-1 / 2.4)
    return np.c_[np.sin(a) * k * w, np.full(28, y), (front + rear) / 2 + np.cos(a) * k * ((rear - front) / 2 + out)]


add('grip', finished(solid([grip(y) for y in np.linspace(-0.0088, -0.0975, 12)]), 0.0008, round_=False))
add('foot', finished(solid([grip(y, o) for y, o in ((-0.0970, 0.0008), (-0.1010, 0.0008), (-0.1024, -0.0015))]), 0.0005, round_=False))
# The butt: narrow where the cheek lies, wide below, with a tongue of steel let into its top.
STOCK = [(0.0405, 0.0405, 0.0125, 0.0166), (0.0500, 0.0405, 0.0120, 0.0166), (0.0600, 0.0404, 0.0100, 0.0166), (0.0750, 0.0402, 0.0040, 0.0168), (0.1000, 0.0398, -0.0070, 0.0176), (0.1400, 0.0394, -0.0220, 0.0190), (0.1800, 0.0392, -0.0355, 0.0202), (0.2220, 0.0390, -0.0480, 0.0210)]
a32 = np.linspace(0, 2 * math.pi, 32, endpoint=False)


def oval(top, low, w):
    c, e = np.cos(a32), np.sin(a32)
    k = (np.abs(c) ** 2.7 + np.abs(e) ** 2.7) ** (-1 / 2.7)
    return np.c_[e * k * w * (1 - 0.30 * smooth(0.05, 1.0, c * k)), (top + low) / 2 + c * k * (top - low) / 2]


add('butt', finished(solid([np.c_[oval(t, l, w), np.full(32, z)] for z, t, l, w in STOCK]), 0.0006, y=0.0, round_=False))
add('shoe', finished(solid([np.c_[oval(0.0390 + o, -0.0480 - o, 0.0210 + o), np.full(32, z)] for z, o in ((0.2210, 0.0008), (0.2260, 0.0008), (0.2275, -0.0010))]), 0.0006, y=0.0, round_=False))
tongue = join(flat([(0.0390, 0.0340), (0.0390, 0.0412), (0.0700, 0.0409), (0.1080, 0.0403), (0.1080, 0.0340)], -0.0100, 0.0100), tall(rounded([(-0.0066, 0.0300), (0.0066, 0.0300), (0.0056, 0.1060), (-0.0056, 0.1060)], [0, 0, 0.0055, 0.0055], 7), 0.03, 0.05), how='INTERSECT')
add('tongue', finished(tongue, 0.0005, y=0.0, round_=False))
add('screws', screw((0, 0.0410, 0.0560), (0, 1, 0), 0.0036, 0.0009, 1.9, 18), screw((0, 0.0404, 0.0960), (0, 1, 0), 0.0034, 0.0009, 0.5, 18))

# ---------------------------------------------------------------- rear sight: a ladder with a notch at 0.0765
base = flat(rounded([(0.0020, 0.0410), (0.0320, 0.0410), (0.0320, 0.0445), (0.0290, 0.0475), (0.0050, 0.0475), (0.0020, 0.0445)], [0, 0, 0.001, 0.002, 0.002, 0.001], 3), -0.0140, 0.0140)
ears = [flat(rounded([(0.0070, 0.0440), (0.0300, 0.0440), (0.0285, 0.0580), (0.0255, 0.0770), (0.0225, 0.0805), (0.0180, 0.0805), (0.0150, 0.0770), (0.0110, 0.0580)], [0, 0, 0.02, 0.003, 0.003, 0.003, 0.003, 0.02], 4), *sorted((s * 0.0110, s * 0.0140))) for s in (-1, 1)]
add('sight', finished(join(base, *ears, how='UNION'), 0.0006, y=0.0, round_=False))
notch = rounded([(-0.0104, 0.0470), (-0.0104, 0.0768), (-0.0032, 0.0768), (-0.0027, 0.0734), (0.0027, 0.0734), (0.0032, 0.0768), (0.0104, 0.0768), (0.0104, 0.0470)], [0, 0.0012, 0.0004, 0.0022, 0.0022, 0.0004, 0.0012, 0], 5)
add('leaf', finished(bar(notch, 0.0185, 0.0212), 0.0003, y=0.0, round_=False))
slide = join(bar(rect(-0.0109, 0.0109, 0.0612, 0.0662, 0.0010, 3), 0.0170, 0.0228), box(-0.0060, 0.0060, 0.0625, 0.0650, 0.0222, 0.04))
add('slide', finished(slide, 0.0004, y=0.0, round_=False))
teeth = np.linspace(0, 2 * math.pi, 36, endpoint=False)
r = np.where(np.arange(36) % 2, 0.0058, 0.0052)
wheel = finished(solid([np.c_[np.sin(teeth) * (r + o), np.cos(teeth) * (r + o), np.full(36, z)] for z, o in ((0.0006, 0.0), (-0.0044, 0.0), (-0.0050, -0.0007))]), 0, smooth_=20, y=0)
add('wheel', facing_to(wheel, (1, 0, 0), (0.0140, 0.0560, 0.0195)), rivet((0.0190, 0.0560, 0.0195), (1, 0, 0), 0.0024, 0.0010), rivet((-0.0140, 0.0560, 0.0195), (-1, 0, 0), 0.0032, 0.0011))

# ================================================================ bolt
rib = box(-0.0034, 0.0034, 0.0280, 0.0326, -0.1610, -0.0400)
body_ = join(rod(0.0124, -0.1640, -0.0300, 24), rib, flat(rounded([(-0.0520, 0.0250), (-0.0380, 0.0250), (-0.0400, 0.0395), (-0.0500, 0.0395)], [0, 0, 0.004, 0.004], 5), -0.0042, 0.0042), how='UNION')
body_ = join(body_, rod(0.0056, -0.17, -0.1622, 20), box(0.0088, 0.02, 0.0165, 0.0225, -0.1700, -0.1240), *[join(rod(0.02, z - 0.0012, z + 0.0012, 12), rod(0.0116, z - 0.01, z + 0.01, 24)) for z in (-0.0680, -0.0610)])
add('bolt', finished(body_, 0.0005))
add('bolt', finished(rod(0.0009, -0.1632, -0.1600, 10), 0.0002))
stem = [(0.0060, 0.0040), (0.0335, 0.0040), (0.0342, 0.0052), (0.0356, 0.0058), (0.0372, 0.0055), (0.0400, 0.0060), (0.0440, 0.0066), (0.0500, 0.0068), (0.0560, 0.0066), (0.0600, 0.0056), (0.0622, 0.0036), (0.0630, 0.0001)]
add('knob', facing_to(facing(lathe([(-x, r) for x, r in stem], 28, (0, 0, 0.040, 0.066), crease=40)), (1, 0, 0), (0, BOLT[1], BOLT[2])))

# ================================================================ lid
plate = tall(rect(-0.0238, 0.0238, -0.2070, -0.0300, 0.0030), 0.0428, 0.0490)
hump = solid([np.c_[c[:, 0], np.full(len(c), y), c[:, 1]] for y, c in ((0.0470, rect(-0.0202, 0.0202, -0.2030, -0.0330, 0.0040)), (0.0505, rect(-0.0202, 0.0202, -0.2030, -0.0330, 0.0040)), (0.0600, rect(-0.0176, 0.0176, -0.1985, -0.0385, 0.0036)), (0.0622, rect(-0.0158, 0.0158, -0.1965, -0.0410, 0.0030)))])
knuckle = flat(rounded([(-0.0480, 0.0450), (-0.0180, 0.0436), (-0.0134, 0.0470), (-0.0134, 0.0530), (-0.0200, 0.0566), (-0.0330, 0.0590), (-0.0480, 0.0590)], [0, 0.004, 0.004, 0.005, 0.006, 0.01, 0], 5), -0.0118, 0.0118)
nose = tall(rounded([(-0.0130, -0.2000), (0.0130, -0.2000), (0.0105, -0.2125), (-0.0105, -0.2125)], [0, 0, 0.0025, 0.0025], 4), 0.0468, 0.0524)
ribs = [solid([np.c_[c[:, 0], np.full(len(c), y), c[:, 1]] for y, c in ((0.0615, oblong(0.0140, 0.0024, 0.0022, 5, z=z)), (0.0630, oblong(0.0138, 0.0022, 0.0020, 5, z=z)), (0.0637, oblong(0.0130, 0.0013, 0.0012, 5, z=z)))]) for z in (-0.1470, -0.1570, -0.1670)]
under = join(tall(rect(-0.0160, 0.0160, -0.1900, -0.0520, 0.0030), 0.03, 0.0575), box(-0.03, -0.015, 0.03, 0.0462, -0.1640, -0.0740))
add('lid', finished(join(join(plate, hump, knuckle, nose, *ribs, how='UNION'), under), 0.0007, y=0.0, round_=False))
latch = flat(rounded([(-0.1990, 0.0600), (-0.1990, 0.0645), (-0.1965, 0.0662), (-0.1800, 0.0650), (-0.1780, 0.0615), (-0.1780, 0.0600)], [0, 0.0012, 0.0012, 0.002, 0.001, 0], 4), -0.0105, 0.0105)
add('latch', finished(join(latch, *[box(-0.02, 0.02, 0.0647, 0.07, z - 0.0007, z + 0.0007) for z in np.arange(-0.1955, -0.1820, 0.0026)]), 0.0003, y=0.0, round_=False))
SIGN = (0.0144, -0.0670, 0.0205)            # half its width, its middle, half its length
sign = tall(oblong(SIGN[0], SIGN[2], 0.0020, 4, z=SIGN[1]), 0.0616, 0.0631)
add('sign', finished(sign, 0.0004, y=0.0, round_=False))
add('pegs', *[rivet((sx * 0.0122, 0.0631, SIGN[1] + sz * 0.0182), (0, 1, 0), 0.0013, 0.0007, 12) for sx in (-1, 1) for sz in (-1, 1)])
add('caps', *[rivet((s * 0.0194, 0.0555 - 0.0008, z), (s, 0.27, 0), 0.0023, 0.0012, 10) for s in (-1, 1) for z in (-0.1880, -0.1580, -0.1280, -0.0980, -0.0680, -0.0450)])
# Under it: the curved track that the bolt works, two claws that pull the belt, and their spring.
track = bend([(0.0060, -0.0560), (0.0050, -0.0850), (-0.0020, -0.1150), (-0.0040, -0.1400), (-0.0030, -0.1800)], 13)
n = unit(np.c_[-np.gradient(track[:, 1]), np.gradient(track[:, 0])])
for s in (-1, 1):
    add('under', finished(tall(np.vstack([track + n * s * 0.0068, (track + n * s * 0.0048)[::-1]]), 0.0490, 0.0580), 0.0003, y=0.0, round_=False))
add('under', *[finished(flat(rounded([(z - 0.0070, 0.0580), (z - 0.0070, 0.0480), (z - 0.0045, 0.0440), (z + 0.0045, 0.0440), (z + 0.0070, 0.0480), (z + 0.0070, 0.0580)], 0.001, 2), -0.0145, -0.0090), 0.0004, y=0.0, round_=False) for z in (-0.1420, -0.1000)])

# ================================================================ the box with the belt
BX, BZ = -0.0625, -0.1200
mouth = lambda: tall(rect(-0.0725, -0.0425, -0.1580, -0.0820, 0.0030, 4), -0.0600, 0.02)
can = tall(oblong(0.0328, 0.0650, 0.0070, 6, BX, BZ), -0.0960, -0.0180)
can = join(can, tall(oblong(0.0338, 0.0660, 0.0080, 6, BX, BZ), -0.0985, -0.0935), flat(rect(-0.1660, -0.0740, -0.0225, -0.0110, 0.0015, 3), -0.0400, -0.0288), how='UNION')
can = join(can, flat(rect(-0.1720, -0.0680, -0.0870, -0.0310, 0.0060), -0.11, BX - 0.0328 + 0.0011), bar(rect(BX - 0.0245, BX + 0.0245, -0.0870, -0.0400, 0.0050), BZ + 0.0650 - 0.0011, 0), bar(rect(BX - 0.0245, BX + 0.0245, -0.0870, -0.0310, 0.0050), -0.3, BZ - 0.0650 + 0.0011), mouth())
add('can', finished(can, 0.0007, y=0.0, round_=False))
top = tall(oblong(0.0344, 0.0666, 0.0084, 6, BX, BZ), -0.0225, -0.0068)
top = join(top, tall(oblong(0.0298, 0.0620, 0.0055, 6, BX, BZ), -0.0078, 0.01))
top = join(join(top, tall(rect(-0.0750, -0.0400, -0.1605, -0.0795, 0.0045, 5), -0.0100, -0.0052), how='UNION'), mouth())
add('top', finished(top, 0.0006, y=0.0, round_=False))
# A clasp on the end that looks at us, and a bail on the side to carry it by.
hasp = [(BZ + 0.0600, -0.0075), (BZ + 0.0600, -0.0050), (BZ + 0.0690, -0.0050), (BZ + 0.0705, -0.0080), (BZ + 0.0694, -0.0230), (BZ + 0.0680, -0.0330), (BZ + 0.0705, -0.0370), (BZ + 0.0685, -0.0380), (BZ + 0.0645, -0.0340), (BZ + 0.0665, -0.0230), (BZ + 0.0675, -0.0085)]
add('clasp', finished(flat(rounded(hasp, [0, 0.0006, 0.002, 0.002, 0.002, 0.003, 0.0005, 0.0005, 0.003, 0.002, 0.001], 3), BX - 0.0085, BX + 0.0085), 0.0005, y=0.0, round_=False))
wire = bent([(BX - 0.0365, -0.0150, BZ + 0.0300), (BX - 0.0375, -0.0330, BZ + 0.0300), (BX - 0.0375, -0.0330, BZ - 0.0300), (BX - 0.0365, -0.0150, BZ - 0.0300)], 0.0070, arc=6)
add('clasp', sweep(wire, 0.0016, 8, up=(1, 0, 0))[0],
    *[finished(join(flat(rect(z - 0.0055, z + 0.0055, -0.0205, -0.0105, 0.0020, 3), BX - 0.0358, BX - 0.0335), rod(0.0030, z - 0.0030, z + 0.0030, 14, BX - 0.0362, -0.0155), how='UNION'), 0.0004, y=0.0, round_=False) for z in (BZ + 0.0300, BZ - 0.0300)])
CASE = [(0.0, 0.0001), (0.0, 0.0044), (-0.0004, 0.0051), (-0.0013, 0.0051), (-0.0017, 0.0043), (-0.0027, 0.0043), (-0.0033, 0.0052), (-0.0352, 0.0049), (-0.0361, 0.0048), (-0.0400, 0.0039), (-0.0408, 0.00375), (-0.0455, 0.0037), (-0.0457, 0.0033), (-0.0500, 0.0031), (-0.0550, 0.0022), (-0.0585, 0.0011), (-0.0598, 0.0001)]
BELT = np.array([(-0.0528, -0.0060), (-0.0522, 0.0064), (-0.0472, 0.0178), (-0.0390, 0.0274), (-0.0284, 0.0345), (-0.0162, 0.0385)])
for i, (x, y) in enumerate(BELT):
    c = turned(CASE, 16, y=y, crease=32, x=x)
    c.pos[..., 2] += -0.0900 + 0.0004 * math.sin(i * 2.3)
    add('rounds', c)


def hoop(c, r, open_, gap, z0, z1, thick=0.0006):
    """A spring clip around a cartridge, open towards the angle open_."""
    t = np.linspace(open_ + gap, open_ + 2 * math.pi - gap, 11)
    e = np.stack([np.cos(t), np.sin(t)], 1)
    return bar(np.vstack([c + e * r, (c + e * (r + thick))[::-1]]), z0, z1)


for i in range(len(BELT) - 1):
    a_, b_ = BELT[i], BELT[i + 1]
    d = unit(b_ - a_)
    up = np.array([-d[1], d[0]])                   # away from the gun
    open_ = math.atan2(-up[1], -up[0])
    q = np.vstack([a_ + up * 0.0052, a_ + up * 0.0058, b_ + up * 0.0058, b_ + up * 0.0052])
    link = join(hoop(a_, 0.0052, open_, 0.75, -0.1000, -0.1060), hoop(b_, 0.0051, open_, 0.75, -0.1085, -0.1145), bar(q, -0.1090, -0.1055), how='UNION')
    add('links', finished(link, 0, y=0.0, round_=False))

for name in PARTS:
    print(f'  {name:10s}', sum(len(m.pos) for m in made if m.part[0] == number(name)), 'triangles')
mesh = Mesh.join(*made)
print('  altogether', len(mesh.pos))
is_ = lambda *names: np.isin(mesh.part, [number(n) for n in names])
COVERS, MOVES, BOXED = ('lid', 'latch', 'sign', 'pegs', 'caps', 'under'), ('bolt', 'knob'), ('can', 'top', 'clasp', 'rounds', 'links')
if TO.endswith('.npz'):
    np.savez(TO, pos=mesh.pos, nor=mesh.nor, uv=mesh.uv, part=mesh.part, names=np.array(sorted(PARTS, key=PARTS.get)))
    sys.exit()

# ================================================================ the sheet, and the shade in the corners
WEIGHT = dict(barrel=0.98, bare=0.50, bell=0.95, throat=0.45, muzzle=0.6, bore=0.4, front=1.0, legs=0.45, forend=0.70, cap=0.7, hub=0.9, rod=0.8, hold=1.0, nut=0.9, receiver=1.15, back=1.0, rivets=1.0, lugs=1.3, tray=0.85, chamber=0.65,
              lip=0.9, bracket=0.6, horn=1.9, rings=1.9, trigger=0.6, guard=0.4, grip=0.40, foot=0.2, butt=0.85, tongue=1.3, shoe=0.2, sight=1.3, leaf=1.7, slide=1.7, wheel=0.9, bolt=0.75, knob=0.9, lid=1.45, latch=1.4, sign=2.3, pegs=1.4, caps=1.3, under=0.35,
              can=0.85, top=1.2, clasp=0.9, rounds=1.15, links=1.0, screws=1.1)
names = np.array(sorted(PARTS, key=PARTS.get))


def weight(m):
    w = np.array([WEIGHT[n] for n in names])[m.part]
    f = unit(np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0]))
    of, c = names[m.part], m.pos.mean(1)
    far = np.hypot(c[:, 0], c[:, 1] - 0.020)
    # An island goes as a whole: what is turned away from the eye, and what lies inside, gets little.
    w = np.where((of == 'barrel') & (np.abs(f[:, 2]) > 0.8), 0.32, w)
    w = np.where((of == 'barrel') & (far < 0.019), 0.32, w)
    r = of == 'receiver'
    w = np.where(r & (f[:, 0] > 0.7), 0.58, np.where(r & (f[:, 1] < -0.7), 0.35, np.where(r & ((np.abs(c[:, 0]) < 0.0208) & (c[:, 1] > 0.003) & (np.abs(f[:, 0]) > 0.3) | (far < 0.0140)), 0.28, w)))
    w = np.where(r & (np.abs(c[:, 0] - HX) < 0.0002) & (f[:, 0] < -0.9), 2.0, w)
    k = np.isin(of, ('can', 'top'))
    inside = k & (np.abs(c[:, 0] + 0.0575) < 0.0152) & (np.abs(c[:, 2] + 0.120) < 0.0382) & (c[:, 1] < -0.0075)
    w = np.where(k & ((f[:, 0] > 0.7) | (f[:, 1] < -0.7) | (f[:, 2] < -0.7)) | inside, 0.32, w)
    k = of == 'butt'
    w = np.where(k & (f[:, 1] < -0.35), 0.25, np.where(k & (f[:, 1] < 0.35), 0.85, np.where(k, 1.45, w)))
    k = of == 'lid'
    return np.where(k & ((f[:, 1] < -0.5) | (np.abs(c[:, 0]) < 0.0162) & (c[:, 1] < 0.0574) & (np.abs(f[:, 1]) < 0.3) & (c[:, 2] < -0.05)), 0.28, w)


mesh, sheet, p = relay([(mesh, None)], weight)
sheet.part = sheet.part.astype(np.int16)
part = sheet.part
X, Y, Z = (sheet.pos[..., i] for i in range(3))
NX, NY, NZ = (sheet.nor[..., i] for i in range(3))
on = lambda *n: np.isin(part, [number(q) for q in n])
print('  dots per mm where it counts', round(float(1 / np.median(sheet.mpu[sheet.at[on('lid')]]) / 2000), 2))
# What moves throws no shade on what stays, or it would be left behind there.
body = ~is_(*MOVES, *BOXED, *COVERS)
for with_, for_ in ((body, ~on(*MOVES, *BOXED, *COVERS)), (body | is_(*MOVES), on(*MOVES)), (is_(*BOXED), on(*BOXED)), (is_(*COVERS), on(*COVERS))):
    p.shade = np.where(for_, shaded(mesh.pick(with_), reach=0.020), p.shade)
print('  shade baked')
WOOD, BRASSY, COATED = ('forend', 'hold', 'grip', 'butt'), ('bell', 'throat', 'nut', 'horn', 'rings', 'sign', 'rounds'), ('lid', 'can', 'top', 'caps')
wood = on(*WOOD)
metal_ = sheet.on & ~wood
p.metal = metal_.astype(np.float32)
b = Bench(sheet, p)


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
receiver, can = on('receiver'), on('can', 'top')
b.inside |= receiver & (np.hypot(X, Y - 0.020) < 0.0137) | receiver & (np.abs(X) < 0.0207) & (Z > -0.2047) & (Z < -0.0262) & (Y > 0.0222)
b.inside |= can & (np.abs(X + 0.0575) < 0.0152) & (np.abs(Z + 0.120) < 0.0382) & (Y < -0.0085)
b.wear(metal_ & ~on('rounds', 'links', 'bolt', 'bore', 'muzzle', 'throat', 'sign', 'under', *COATED), mesh, holes=np.array(HOLES))
b.wear(on(*COATED), mesh, sharp=17)       # paint goes from blunt edges too
# No edge is worn the same all along: here and there it is still blue, and corners go first.
part_way = smooth(-0.55, 0.65, 0.9 * b.middle + 0.7 * b.broad)
b.fine *= 0.34 + 0.80 * part_way
b.edge *= 0.40 + 0.75 * part_way
print('  worn edges found')


# ================================================================ steel
def steel():
    hands = 0.9 * on('latch') + 0.15 * on('lugs', 'sight', 'tongue') + 0.7 * on('hub', 'rod') + 0.3 * on('back') + 0.9 * on('knob')
    hands[receiver] = 0.10 * smooth(0.036, 0.042, Y[receiver]) * smooth(-0.03, 0.0, Z[receiver]) + 0.45 * smooth(0.010, -0.004, Y[receiver]) * smooth(-0.09, -0.03, Z[receiver])
    rub = np.zeros((N, N), np.float32)
    rub[receiver] = 0.7 * (X[receiver] > 0.0225) * (np.abs(Y[receiver] - 0.030) < 0.0062) * (Z[receiver] > -0.095) * (Z[receiver] < 0.008)
    rub += 0.55 * on('lip', 'tray') * (NY > 0.2)
    b.blued(metal_ & ~on(*BRASSY, 'bolt', 'bore', 'muzzle', 'links', 'legs', 'guard', 'shoe', 'foot', 'can', 'top', 'lid'), hands.astype(np.float32), rub, 0.0, keep=0)
    b.blued(on('legs', 'guard', 'shoe', 'foot'), 0.4, 0, 0.35, keep=0, base=('#4d4f50', '#524b43'))
    # What will be painted has steel under it that was never blued, and has rusted a little wherever the paint has gone.
    b.blued(on('can', 'top', 'lid'), 0.2, 0, 0.45, keep=0, base=('#5c5b58', '#5a4d42'))
    # Old oil, dark, wiped along the gun.
    k = receiver & ~b.inside
    paint(k, (0.55 - 0.35 * (NY[k] > 0.7)) * smooth(-0.1, 0.8, b.along[k] + 0.5 * b.broad[k]), tone('#24272a'), 0.24)
    # The fins stand in the heat: brown between them.
    k = on('barrel')
    far = np.hypot(X[k], Y[k] - 0.020)
    paint(k, smooth(0.0225, 0.0190, far) * 0.7, tone('#1c1613'), 0.66, 0.6)


def white():
    b.white(on('bolt'), 0.24)
    b.white(on('links'), 0.33)
    b.white(on('under'), 0.34)
    k = on('muzzle', 'bore')
    paint(k, 1.0, tone('#8d8a84') * (1 + 0.18 * b.along[k])[:, None], 0.24, 1.0)
    paint(k, 0.30 + 0.55 * smooth(-0.655, -0.640, Z[k]), tone('#15120f'), 0.6, 0.5)
    k = on('links')
    paint(k, smooth(0.95, 0.5, p.shade[k]) * 0.7, tone('#1a1714'), 0.6, 0.6)
    k = on('chamber')
    paint(k, smooth(-0.1700, -0.1658, Z[k]) * 0.8, tone('#8d8a84') * (1 + 0.15 * b.along[k])[:, None], 0.26, 1.0)
    # Grease and powder where the empty cases fly out, and a dark line of oil under the bolt.
    k = receiver & (X > 0.0220) & ~b.inside
    d = np.hypot((Z[k] + 0.1225) / 0.040, (Y[k] - 0.0100) / 0.018)
    paint(k, 0.55 * smooth(1.6, 0.6, d) * smooth(-0.6, 0.7, b.middle[k]), tone('#151311'), 0.62, 0.4)
    k = receiver & b.inside
    paint(k, 0.62 + 0.2 * b.middle[k], tone('#100e0d'), 0.5, 0.6)
    k = on('tray', 'chamber')
    paint(k, 0.45 * smooth(0.0, 0.8, b.middle[k] + 0.6 * b.broad[k] + 0.3), tone('#141210'), 0.45, 0.6)


def yellow():
    """Brass that nobody polishes: brown, with bright places where a sleeve or a hand goes."""
    k = on('bell', 'nut', 'horn', 'rings', 'sign')
    wide, mid, fine = chance(k)
    edge, line = b.edge[k], b.fine[k]
    paint(k, 1.0, mix(tone('#7d5a2a'), tone('#a87c3a'), smooth(-0.5, 0.6, 0.8 * wide + 0.6 * mid)[:, None]) * (1 + 0.08 * fine)[:, None], np.clip(0.34 + 0.08 * mid + 0.04 * fine, 0.15, 1), 1.0)
    paint(k, smooth(0.35, 1.05, 0.9 * edge + 0.7 * line + 0.35 * mid + 0.15), tone('#d0a253') * (1 + 0.08 * fine)[:, None], 0.25, 1.0)
    paint(k, smooth(0.9, 0.45, p.shade[k]) * 0.8, tone('#1f1509'), 0.62, 0.6)
    k = on('bell')
    # Heat has blued its throat, and salt water runs green out of the groove.
    paint(k, 0.55 * smooth(-0.700, -0.655, Z[k]) * smooth(-0.5, 0.5, b.middle[k] + 0.3), tone('#3a2a1c'), 0.42, 1.0)
    paint(k, 0.55 * smooth(0.45, 0.95, b.middle[k] + 0.5 * b.broad[k] + 0.35 * smooth(0.035, 0.0, Y[k])) * (1 - smooth(0.1, 0.5, b.fine[k])), tone('#4c6a5a'), 0.72, 0.3)
    k = on('throat')
    paint(k, 1.0, tone('#8a6431') * (1 + 0.1 * b.middle[k])[:, None], 0.40, 1.0)
    paint(k, smooth(-0.735, -0.690, Z[k]) * 0.9 + 0.2 * b.middle[k], tone('#0e0c0a'), 0.75, 0.3)
    b.brass(on('rounds'))
    k = on('rounds')
    paint(k, 1.0 * (Z[k] < -0.0900 - 0.0456), tone('#9a6446') * (1 + 0.1 * b.middle[k])[:, None], 0.28, 1.0)
    # The primer, and the groove around it.
    r = np.min([np.hypot(X[k] - x, Y[k] - y) for x, y in BELT], 0) * 1000
    base = NZ[k] > 0.9
    b.high[k] -= base * (1.6e-4 * smooth(0.30, 0.10, np.abs(r - 2.35)))
    paint(k, base * smooth(0.34, 0.12, np.abs(r - 2.35)) * 0.9, tone('#1a1108'), 0.6, 0.6)
    paint(k, base * smooth(2.2, 2.0, r), tone('#a98d62'), 0.30)
    paint(k, smooth(0.8, 0.4, p.shade[k]) * 0.75, tone('#1c1107'), 0.6, 0.6)


steel()
white()
yellow()


# ================================================================ paint: sea green, eighty years of it
def coat():
    k = on('lid', 'can', 'top', 'caps')
    wide, mid, fine = chance(k)
    at = sheet.pos[k]
    # It chips in sharp flakes from the edges on, and in a few places on the flat. Under it is red lead, under that is steel.
    flake = noise(at, 0.0075, 6, 71)
    worn = 1.05 * b.edge[k] + 0.75 * b.fine[k] + 0.62 * flake + 0.28 * wide + 0.10 * noise(at, 0.045, 2, 73)
    worn = worn + 0.14 * np.isin(part[k], [number('caps')]) - 0.9 * b.inside[k]
    top_ = smooth(0.670, 0.640, worn)
    under = smooth(0.755, 0.720, worn)
    lead = mix(tone('#5c2a1b'), tone('#6e3a26'), smooth(-0.4, 0.5, mid)[:, None])
    paint(k, under, lead, 0.72, 0.0)
    green = mix(tone('#23322d'), tone('#33433b'), smooth(-0.6, 0.6, 0.8 * wide + 0.5 * mid)[:, None]) * (1 + 0.07 * fine)[:, None]
    # Faded where the light has stood on it, and worn smooth where hands go.
    green = mix(green, tone('#4d5b51'), (0.40 * smooth(0.1, 0.9, wide + 0.4 * mid) * (NY[k] > 0.5))[:, None])
    paint(k, top_, green, np.clip(0.46 + 0.10 * mid + 0.06 * fine, 0.2, 0.9), 0.0)
    b.high[k] += top_ * 9.0e-5 + under * 5.0e-5 + 0.5e-5 * noise(at, 0.0011, 2, 75) * top_
    # A dark run below every rivet and every edge, and dirt where no rag gets.
    down = noise(at * np.array([1, 0.06, 1]), 0.0030, 3, 77)
    paint(k, smooth(0.45, 0.95, down + 0.4 * mid) * 0.35 * (np.abs(NY[k]) < 0.6), tone('#1a1510'), 0.60)
    paint(k, smooth(0.92, 0.45, p.shade[k]) * 0.75, tone('#0f0d0a'), 0.72)
    h = b.hair[k] * top_
    paint(k, h * 0.26, tone('#6d7a70'), 0.5)
    b.high[k] -= h * 2.0e-5
    k = can & b.inside
    paint(k, 0.80, tone('#0b0a09'), 0.8, 0.1)


coat()
print('  painted')

# ================================================================ words, marks and signs
STENCIL = 'stardos-stencil.woff2'


def marks():
    """The number on the lid, the watch on the box: put on once, with a brush, through sheet brass."""
    q = Plate(34, 40, 24)
    q.touch = ndimage.gaussian_filter(q.text('07', 0, 0, 20.0, STENCIL, gap=0.6), 1.3)
    k = on('lid') & (NY > 0.8) & (Y > 0.0610)
    stencilled(q, k, X[k] * 1000, -(Z[k] + 0.1165) * 1000, '#c4bca6', 0.42)
    q = Plate(100, 56, 24)
    q.touch = ndimage.gaussian_filter(np.maximum.reduce([q.text('TIDE WATCH', 0, 9.0, 9.4, STENCIL, gap=0.8), q.text('90 IN BELT', 0, -5.6, 6.0, STENCIL, gap=0.7), q.text('KEEP DRY', 0, -16.5, 6.0, STENCIL, gap=0.7)]), 1.2)
    k = on('can') & (NX < -0.8) & ~b.inside
    stencilled(q, k, (Z[k] + 0.1200) * 1000, (Y[k] + 0.0590) * 1000, '#b3ab95', 0.36)
    q = Plate(46, 46, 24)
    q.touch = ndimage.gaussian_filter(q.text('07', 0, 0, 15.0, STENCIL, gap=0.5), 1.2)
    k = on('can') & (NZ > 0.8) & ~b.inside
    stencilled(q, k, (X[k] - BX) * 1000, (Y[k] + 0.0640) * 1000, '#b3ab95', 0.36)
    q = Plate(62, 14, 24)
    arrow = q.mask([(16.5, 0.55), (22.0, 0.55), (22.0, 2.4), (27.0, 0), (22.0, -2.4), (22.0, -0.55), (16.5, -0.55)])
    q.touch = ndimage.gaussian_filter(np.maximum(q.text('TO THE GUN', -7.0, 0, 4.4, STENCIL, gap=0.55), arrow), 1.2)
    k = on('top') & (NY > 0.8) & (Z > -0.0790)
    stencilled(q, k, (X[k] - BX) * 1000, -(Z[k] + 0.0672) * 1000, '#b3ab95', 0.30)


def stencilled(plate, k, a, up, colour, left):
    touch = b.lay(plate, k, full(k, a), full(k, up))[1][k]
    at = sheet.pos[k]
    keep = smooth(-0.10, 0.02, 0.8 * noise(at, 0.0050, 5, 81) + 0.3 * noise(at, 0.0012, 2, 82) - 0.45 * b.edge[k] + left) * smooth(0.40, 0.60, touch)
    # Where the paint below has gone, this has gone with it.
    keep = keep * (p.metal[k] < 0.3) * (1 - 0.7 * b.hair[k])
    paint(k, keep * 0.90, tone(colour) * (1 + 0.10 * b.middle[k] + 0.06 * b.small[k])[:, None], 0.62, 0.0)
    b.high[k] += keep * 3.5e-5


def lead_line():
    """The barrel as a sounding line: every land is a fathom, painted white, with a bar at five and ten."""
    k = on('barrel') & (np.abs(np.hypot(X, Y - 0.020) - LAND) < 0.0004) & (np.abs(NZ) < 0.6)
    a, z = np.arctan2(X[k], Y[k] - 0.020), Z[k]
    white = np.zeros(len(a), np.float32)
    for i in range(10):
        mid = (land(i)[0] + land(i)[1]) / 2
        q = Plate(24, 13, 30)
        q.touch = ndimage.gaussian_filter(q.text(str(i + 1), 0, 0.2 if i % 5 < 4 else 0, 8.0 if i % 5 < 4 else 6.4, STENCIL, gap=0.3), 1.2)
        here = np.abs(z - mid) < 0.0060
        v = -(z[here] - mid) * 1000
        # One is read from behind, one from either side.
        for turn, to in ((-0.25, 0), (-1.22, -1), (1.22, 1)):
            far = ((a[here] - turn + math.pi) % (2 * math.pi) - math.pi) * LAND * 1000
            px = q.px(np.stack([far, v] if to == 0 else [v * to, -far * to], -1))
            white[here] = np.maximum(white[here], ndimage.map_coordinates(q.touch, [px[:, 1] - 0.5, px[:, 0] - 0.5], order=1, cval=0))
        # Between the numbers a scale of short strokes, at five and ten a ring on either side.
        t = (a[here] / math.radians(7.5)) % 1
        stroke = smooth(0.17, 0.10, np.abs(t - 0.5)) * (v < -3.6) * (np.abs(a[here] + 0.25) > 0.20) * (np.abs(np.abs(a[here]) - 1.22) > 0.20) if i % 5 < 4 else smooth(3.7, 3.9, np.abs(v)) * smooth(5.0, 4.8, np.abs(v))
        white[here] = np.maximum(white[here], stroke)
    at = sheet.pos[k]
    keep = smooth(-0.12, 0.00, 0.8 * noise(at, 0.0060, 5, 91) + 0.35 * noise(at, 0.0013, 2, 92) + 0.35 * b.broad[k] - 0.55 * b.edge[k] + 0.26) * smooth(0.35, 0.65, white) * (1 - 0.8 * b.hair[k])
    paint(k, keep * 0.92, tone('#bdb6a2') * (1 + 0.10 * b.middle[k] + 0.06 * b.small[k])[:, None], 0.62, 0.0)
    b.high[k] += keep * 4.0e-5


def engraved():
    q = Plate(62, 14, 24)
    q.engrave(q.text('FOGHORN', 0, 1.5, 4.8, gap=0.75), 0.36, 1.1)
    q.engrave(q.text('TIDE WATCH · No. 7', 0, -4.0, 2.4, gap=0.32), 0.30, 1.1)
    k = receiver & (NX < -0.9) & (Y > 0.0080) & (Z < -0.160) & (X < -0.0240)
    b.letters(q, k, full(k, (Z[k] + 0.1995) * 1000), full(k, (Y[k] - 0.0185) * 1000))


def stamped():
    """What the armoury has struck into it: an anchor and the year, and the number of the gun on every piece that was fitted to it."""
    q = Plate(30, 14, 30)
    for line, w in (([(-6, 3.6), (-6, -3.4)], 0.55), ([(-8.3, 2.0), (-3.7, 2.0)], 0.5), ([(-9.4, -1.0), (-8.6, -2.9), (-6, -3.9), (-3.4, -2.9), (-2.6, -1.0)], 0.6), ([(-10.2, -1.9), (-9.4, -0.7), (-8.4, -1.5)], 0.45), ([(-3.6, -1.5), (-2.6, -0.7), (-1.8, -1.9)], 0.45), ([(-6 + 0.85 * math.sin(t), 4.5 + 0.85 * math.cos(t)) for t in np.linspace(0, 6.28, 14)], 0.4)):
        q.stroke(line, w, 0.24, (1, 1))
    q.engrave(q.text('51', 4.6, 0, 4.4, gap=0.5), 0.26, 1.1)
    k = receiver & (NX < -0.9) & (Y < 0.0035) & (Z < -0.17)
    b.letters(q, k, full(k, (Z[k] + 0.1960) * 1000), full(k, (Y[k] + 0.0105) * 1000), tint='#8a857b')
    q = Plate(9, 9, 30)
    q.engrave(q.text('7', 0, 0, 3.8), 0.24, 1.1)
    for name, y, z in (('sight', 0.0670, 0.0200), ('lugs', 0.0438, -0.0200), ('receiver', 0.0092, 0.0270)):
        k = on(name) & (NX < -0.9) & (np.abs(Y - y) < 0.004) & (np.abs(Z - z) < 0.004)
        b.letters(q, k, full(k, (Z[k] - z) * 1000), full(k, (Y[k] - y) * 1000), tint='#8a857b')


def line_of(q, words, y, tall, gap, wide):
    """Letters that keep within `wide` mm: smaller if they have to be."""
    m = q.text(words, 0, y, tall, gap=gap)
    at = np.nonzero(m.max(0) > 0.3)[0]
    much = (at[-1] - at[0]) / q.fine / wide if at[0] > 0 and at[-1] < q.w - 1 else 1.35
    return m if much <= 1 else line_of(q, words, y, tall / min(much * 1.01, 1.35), gap / min(much * 1.01, 1.35), wide)


def plaque():
    """What the keeper of the horn has to know, cast in brass, dark between the letters."""
    q = Plate(30, 43, 30)
    w, h = SIGN[0] * 1000, SIGN[2] * 1000
    gx, gy = np.meshgrid((np.arange(q.w) + 0.5) / 30 - 15, 21.5 - (np.arange(q.h) + 0.5) / 30)
    rim = smooth(1.35, 1.05, np.minimum(w - np.abs(gx), h - np.abs(gy)))
    line = lambda y, half, t=0.16: smooth(t + 0.05, t - 0.05, np.abs(gy - y)) * (np.abs(gx) < half)
    words = np.maximum.reduce([line_of(q, 'FOGHORN', 12.0, 5.0, 0.55, 23.0), line_of(q, 'TIDE WATCH · No. 7', 7.4, 2.2, 0.22, 21.0), line(5.0, 11.0), line_of(q, 'IN FOG', 0.9, 3.0, 0.45, 20.0), line_of(q, 'ONE LONG BLAST', -4.2, 2.7, 0.22, 23.0),
                               line_of(q, 'EVERY TWO', -9.0, 2.7, 0.30, 23.0), line_of(q, 'MINUTES', -13.8, 2.7, 0.38, 17.0), rim])
    pegs = np.min([np.hypot(np.abs(gx) - 12.2, np.abs(gy) - 18.2)], 0)
    words = np.maximum(words, smooth(2.2, 1.9, pegs))
    soft = ndimage.gaussian_filter(words, 1.1)
    q.high = (-0.26 * (1 - soft)).astype(np.float32)
    q.touch = soft.astype(np.float32)
    k = on('sign') & (NY > 0.8)
    high, touch = (v[k] for v in b.lay(q, k, full(k, X[k] * 1000), full(k, -(Z[k] - SIGN[1]) * 1000))[:2])
    b.high[k] += high + (1 - touch) * 1.2e-5 * b.speck[k]
    paint(k, (1 - touch) * 0.93, tone('#15100a'), 0.70, 0.35)
    paint(k, touch * np.clip(0.75 + 0.4 * b.middle[k], 0, 1), tone('#d3a558') * (1 + 0.10 * b.small[k])[:, None], 0.27, 1.0)


def ground():
    """Behind the horn: beaten matt and dark, with the lines of a swell cut into it."""
    k = receiver & (np.abs(X + W - 0.0010) < 0.0002) & (NX < -0.9)
    q = Plate(94, 30, 24)
    q.inside[:] = True
    gx, gy = np.meshgrid((np.arange(q.w) + 0.5) / 24 - 47, 15 - (np.arange(q.h) + 0.5) / 24)
    q.punch(np.ones_like(q.inside), 0.75, 0.085, 4)
    # The swell below, closer and flatter towards the horizon.
    flat_ = q.high.copy()
    for i, (y, amp, long, wide_) in enumerate(((-10.4, 0.85, 14.8, 1.05), (-7.0, 0.65, 11.8, 0.90), (-4.3, 0.48, 9.3, 0.76), (-2.2, 0.33, 7.3, 0.62))):
        s_ = np.linspace(-44.5, 44.5, 260)
        q.stroke(np.c_[s_, y + amp * (1 - 2 * np.abs(np.sin(s_ / long * math.pi + i * 1.9)) ** 0.8)], wide_, 0.30, (1, 1), n=1600)
    q.touch = ndimage.gaussian_filter(smooth(0.03, 0.20, flat_ - q.high), 1.5)
    high, touch = (v[k] for v in b.lay(q, k, full(k, (Z[k] + 0.0140) * 1000), full(k, (Y[k] - 0.02525) * 1000))[:2])
    b.high[k] = b.high[k] * 0.3 + high
    paint(k, 0.85, tone('#2b2d2f') * (1 + 0.2 * b.small[k] + 0.2 * b.middle[k])[:, None], 0.52, 0.95)
    paint(k, touch * np.clip(0.42 + 0.30 * b.middle[k], 0, 1), tone('#77736a'), 0.36, 1.0)


def ladder():
    """Fine lines across the leaf of the sight, so that no lamp shines in the eye, and a scale of white strokes."""
    k = on('leaf') & (NZ > 0.8)
    x, y = X[k] * 1000, Y[k] * 1000
    paint(k, 0.75, tone('#17181a'), 0.62)
    row = np.abs(y - np.round(y / 3.0) * 3.0)
    long = np.where(np.round(y / 3.0) % 2 == 0, 4.0, 2.6)
    stroke = smooth(0.24, 0.12, row) * (np.abs(np.abs(x) - 9.2 + long / 2) < long / 2) * (y > 48) * (y < 73)
    line = smooth(0.42, 0.26, np.abs(x)) * (y > 69.2) * (y < 73.3)
    keep = np.maximum(stroke, line) * smooth(-0.7, -0.2, b.middle[k] + 0.4 * b.small[k] + 0.35)
    b.high[k] -= 1.0e-4 * np.maximum(stroke, line)
    paint(k, keep * 0.62, tone('#a39c88'), 0.6, 0.0)
    f = np.abs((y / 0.7) % 1 - 0.5) * 2
    fine_ = (y > 73.6) + 0.0
    b.high[k] -= 0.9e-4 * (1 - f) * fine_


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
    tone_ = mix(tone('#563823'), tone('#311d12'), np.clip(0.62 * late + 0.30 * fibre + 0.22 * b.broad[k] + 0.18, 0, 1)[:, None]) * (1 + 0.10 * fibre)[:, None] * dark
    paint(k, 1.0, tone_, np.clip(0.38 + 0.08 * mid + 0.05 * fibre, 0.2, 0.9), 0.0)
    hole = smooth(0.48, 0.80, pores + 0.15 * late)
    paint(k, hole * 0.45, tone('#1a0f08'), 0.62)
    b.high[k] -= hole * 2.0e-5 + late * 0.8e-5


def oiled_wood():
    timber(on('forend'), (0, 0, 1), (0.016, 0.040, 0), 101)
    timber(on('hold'), (0, 0, 1), (-0.060, 0.030, 0), 121)
    timber(on('butt'), (0, -0.05, 1), (0.030, 0.075, 0), 141)
    timber(on('grip'), (0, 1, -0.2), (0.020, 0, -0.030), 161, 0.8)
    points, much = sheet.edges(24, only=np.isin(mesh.part, [number(n) for n in WOOD]))
    k = wood
    rim = sheet.near(points, much, wood, 0.0030)[k]
    _, mid, fine = chance(k)
    palm = smooth(0.030, 0.0, np.abs(Z[k] + 0.325) - 0.035) * on('forend')[k] + 1.0 * on('hold', 'grip')[k]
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
    k = on('grip') & (np.abs(NX) > 0.55) & (Y < -0.020) & (Y > -0.090)
    u, v = (Y[k] + Z[k] * 0.9) / 0.0019, (Y[k] - Z[k] * 0.9) / 0.0019
    d = np.minimum(np.abs(u % 1 - 0.5), np.abs(v % 1 - 0.5)) * 2
    b.high[k] -= 2.6e-4 * smooth(0.7, 0.0, d)
    paint(k, smooth(0.45, 0.0, d) * 0.7, tone('#0f0804'), 0.75)


def grained():
    """The last pass of the emery cloth: along the gun on all that was milled, and too fine to see for itself."""
    k = metal_ & (p.metal > 0.5)
    g = np.random.default_rng(5).normal(0, 1, (N // 2, N // 2)).astype(np.float32)
    g = np.repeat(np.repeat(ndimage.gaussian_filter(g, 0.6), 2, 0), 2, 1)[k]
    p.rough[k] = np.clip(p.rough[k] + 0.030 * g, 0.08, 1)
    p.base[k] *= (1 + 0.05 * g)[:, None]


for work in (marks, lead_line, engraved, stamped, plaque, ground, ladder, oiled_wood, grained):
    work()
    print('  ' + work.__name__)

# ================================================================ done
pictures = b.pictures()
nodes = dict(body=(mesh.pick(body), np.zeros(3)), bolt=(mesh.pick(is_(*MOVES)), BOLT), mag=(mesh.pick(is_(*BOXED)), MAG), cover=(mesh.pick(is_(*COVERS)), COVER))
write(TO, 'lmg', nodes, dict(sight=(0, 0.0765, 0.020), muzzle=(0, 0.020, -0.735), eject=(0.028, 0.008, -0.120)), pictures, (92, 93, 87))
