"""Breakwater, the carbine of the watch on the sea wall. Its lines and its trigger after "US M1_carbine" by kolstow, CC BY 4.0. Its idea: along the stock a wave
breaks over the wall, carved and laid out with silver wire, and on the magazine somebody has kept the marks of the highest tides.
Stock, steel and wood are made anew here, so it needs `pip install bpy`. Nothing of the model's pictures is used: they were full of writing."""
import math
import os
import sys
import numpy as np
from scipy import ndimage
from scipy.interpolate import PchipInterpolator
import metal
from engrave import Plate, curve, smooth
from finish import Bench
from metal import bar, bent, bend, chart, circle, facing, finished, flat, join, lid, loft, oblong, polygon, rect, rod, rounded, skin, solid, sweep, tall, turned, unit
from shop import N, Mesh, lathe, loose, mix, noise, read, relay, scratches, shaded, tone, write

RAW = os.path.join(sys.argv[1], 'weapons/carbine-breakwater/scene.gltf')
TO = sys.argv[2]
AXIS = metal.AXIS = 0.026           # the height of the bore
MAG, BOLT = np.array([0, -0.05, -0.115]), np.array([0.02, 0.03, -0.07])
BREECH, REAR = -0.1400, 0.0125      # the face of the chamber, and the end of the receiver
SEAM = 0.021                        # the height where the wood of the stock ends: the steel or the wooden handguard begins
PARTS, made = {}, []
number = lambda name: PARTS.setdefault(name, len(PARTS))


def add(name, *meshes):
    m = Mesh.join(*meshes)
    m.part = np.full(len(m.pos), number(name))
    made.append(m)
    return m


# ================================================================ the wood
# From the nose to the butt, in mm: place, lower and upper line, the height of the widest place, half the width.
LINES = np.array([
    (-452.6, 13.0, 21.0, 16.5, 7.5), (-451.0, 8.0, 21.0, 15.0, 11.2), (-448.0, 2.5, 21.0, 12.5, 14.2), (-443.0, -2.5, 21.0, 10.0, 16.0), (-437.0, -5.4, 21.0, 9.0, 16.8), (-428.0, -7.4, 21.0, 9.0, 17.1),
    (-380.0, -12.4, 21.0, 9.4, 18.0), (-330.0, -16.8, 21.0, 10.2, 18.7), (-260.0, -20.2, 21.0, 11.2, 19.1), (-190.0, -21.6, 21.0, 11.8, 19.2), (-140.0, -21.6, 21.0, 11.8, 19.2), (-90.0, -21.3, 21.0, 11.0, 19.0),
    (-86.0, -20.0, 21.0, 10.8, 18.9), (-80.0, -13.6, 21.0, 10.0, 18.8), (-74.0, -9.4, 21.0, 9.0, 18.7), (-60.0, -8.4, 21.0, 8.0, 18.5), (-30.0, -8.4, 21.0, 7.4, 17.9), (-14.0, -9.8, 21.0, 6.4, 17.3),
    (0.0, -20.5, 21.0, 2.6, 16.7), (12.5, -30.0, 21.0, -3.0, 16.1), (20.0, -36.2, 16.0, -9.0, 15.8), (30.0, -45.2, 7.2, -18.0, 15.6), (40.0, -54.2, -1.8, -27.0, 15.6), (50.0, -61.6, -8.8, -34.5, 15.9),
    (60.0, -67.6, -13.0, -40.0, 16.5), (70.0, -73.0, -14.9, -44.0, 17.3), (80.0, -77.0, -14.6, -46.0, 18.2), (100.0, -80.8, -10.8, -45.6, 19.3), (120.0, -84.0, -6.4, -45.2, 20.1), (160.0, -89.2, -2.4, -46.0, 21.0),
    (200.0, -95.2, 0.4, -47.6, 21.4), (250.0, -103.8, 2.8, -50.6, 21.6), (290.0, -110.6, 4.4, -53.0, 21.7)]) / 1000
low, high, wide_at, half = (PchipInterpolator(LINES[:, 0], LINES[:, k]) for k in (1, 2, 3, 4))
_top = PchipInterpolator(np.array([-0.4526, -0.428, -0.380, -0.330, -0.260, -0.190, -0.140, 0.3]), np.array([39.6, 40.6, 42.2, 43.4, 44.6, 45.2, 45.3, 45.3]) / 1000)     # over the barrel
square = lambda z: 2.4 + 6.6 * smooth(0.055, 0.010, z).astype(float)      # the upper half is boxy under the receiver and round behind it


def stock(z, a):
    """The skin of the stock at a place along the gun. a: the angle, 90 degrees is up, 0 is the right side."""
    c, s = np.cos(a), np.sin(a)
    n = np.where(s > 0, square(z), 2.4)
    r = (np.abs(c) ** n + np.abs(s) ** n) ** (-1 / n)
    m = wide_at(z)
    return np.stack([half(z) * r * c, m + np.where(s > 0, high(z) - m, m - low(z)) * r * s, z], -1)


def over(z, v):
    """The handguard over the barrel, of the same walnut as the stock, v from 0 on the right to 1 on the left. It is let into the stock, and has a groove for the eye along its top."""
    m, w, h = wide_at(z), half(z), _top(z) - wide_at(z)
    t = np.clip((SEAM - 0.0042 - m) / h, 0, 0.98)
    x = (1 - t ** 2.4) ** (1 / 2.4)
    a0 = np.arctan2(t, x)
    a = a0 + (math.pi - 2 * a0) * v
    c, s = np.cos(a), np.sin(a)
    r = (np.abs(c) ** 2.4 + np.abs(s) ** 2.4) ** (-1 / 2.4)
    x, y = w * r * c, m + h * r * s
    return np.stack([x, y - 0.0011 * (1 - smooth(0.0036, 0.0050, np.abs(x))) * smooth(-0.424, -0.414, z), z], -1)


deg = np.radians
ROUND = {'right': np.r_[90, 70, 58, 52, 48, 45, 42, 38, 32, 22, 11, 0, -10, -20, -29], 'under': np.r_[-29, -38, -47, -56, -65, -73, -82, -90, -98, -107, -115, -124, -133, -142, -151], 'left': np.r_[-151, -160, -170, -180, -191, -202, -212, -218, -222, -225, -228, -232, -238, -250, -270]}
ALONG = dict(nose=np.r_[-452.6, -451.8, -451, -449.5, -448, -445.5, -443, -440, -437], fore=np.r_[-437, -428, np.linspace(-420, -200, 12), -187], middle=np.r_[-187, -164, -140, -115, -90, -88, -86, -83, -80, -77, -74, -70, -60, -45, -30, -20, -14, -10, -5, 0, 6, 12.5],
             wrist=np.r_[12.5, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100], butt=np.r_[100, 110, 120, 140, 160, 200, 250, 290])
for name, zs in ALONG.items():
    for side, angles in ROUND.items():
        m = skin(stock, zs / 1000, deg(angles))
        m = metal.outward(m, lambda P: np.stack([0 * P[..., 0], wide_at(P[..., 2]), P[..., 2]], -1))
        c = m.pos.mean(1)
        # What lies under the receiver nobody sees, and through the well of the magazine one looks up into the steel.
        gone = (c[:, 2] < REAR) & (c[:, 1] > SEAM - 0.0006) & (np.abs(c[:, 0]) < 0.0136) | (np.abs(c[:, 2] - MAG[2]) < 0.0250) & (np.abs(c[:, 0]) < 0.0125)
        add(f'{name}-{side}', m.pick(~gone))
end = stock(np.full(48, -0.4526), np.linspace(0, 2 * math.pi, 48, endpoint=False))
add('nose-under', lid(end, (0, 0, -1)))
m = skin(over, np.r_[-428, np.linspace(-424, -414, 5), np.linspace(-400, -200, 9), -187.4] / 1000, np.r_[0, 0.02, 0.06, 0.12, 0.19, 0.26, 0.32, 0.36, 0.385, 0.40, 0.415, 0.43, 0.445, 0.5])
cover = [metal.outward(m, lambda P: np.stack([0 * P[..., 0], 0 * P[..., 1] + 0.012, P[..., 2]], -1))]
m = skin(over, np.r_[-428, np.linspace(-424, -414, 5), np.linspace(-400, -200, 9), -187.4] / 1000, 1 - np.r_[0, 0.02, 0.06, 0.12, 0.19, 0.26, 0.32, 0.36, 0.385, 0.40, 0.415, 0.43, 0.445, 0.5][::-1])
cover.append(metal.outward(m, lambda P: np.stack([0 * P[..., 0], 0 * P[..., 1] + 0.012, P[..., 2]], -1)))
# The two halves of the handguard are timber too, see TIMBER.
add('cover-right', cover[0])
add('cover-left', cover[1])


def contour(z, out=0.0, n=72, a0=0.0, a1=2 * math.pi):
    """The whole outline of the wood, stock and handguard, as (x, y), a little further out."""
    a = np.linspace(a0, a1, n, endpoint=a1 - a0 < 6.2)
    m = float(wide_at(z))
    c, s = np.cos(a), np.sin(a)
    r = (np.abs(c) ** 2.4 + np.abs(s) ** 2.4) ** (-1 / 2.4)
    return np.stack([(float(half(z)) + out) * r * c, m + np.where(s > 0, float(_top(z)) - m + out, m - float(low(z)) + out) * r * s], 1)


# ================================================================ the receiver
HALF = 0.0153
ring_ = contour(-0.163, 0.0002, 60, math.asin(0.20), math.pi - math.asin(0.20))
ring_ = np.vstack([ring_, [(-0.0170, 0.0145), (0.0170, 0.0145)]])
bridge = rounded([(HALF, 0.0140), (HALF, 0.0350), (0.0112, 0.0436), (-0.0112, 0.0436), (-HALF, 0.0350), (-HALF, 0.0140)], [0, 0.006, 0.004, 0.004, 0.006, 0], 7)
receiver = join(bar(ring_, -0.1870, BREECH), bar(rect(-HALF, HALF, 0.0140, 0.0274, 0.0004), -0.1500, REAR), bar(rounded([(-HALF, 0.0200), (-0.0088, 0.0200), (-0.0088, 0.0352), (-HALF, 0.0352)], [0, 0, 0.0016, 0.0026]), -0.1500, -0.0400), bar(bridge, -0.0465, REAR), how='UNION')
receiver = join(receiver, rod(0.0094, BREECH, 0.0085, 64), tall(oblong(0.0113, 0.0232, 0.0032, z=MAG[2]), 0.0, 0.0290), rod(0.0052, -0.1700, -0.13, 40),
                flat(rect(-0.0700, 0.0036, 0.0274, 0.0390, 0.0050, 8), 0.0050, 0.0300),
                bar(rect(-0.0080, 0.0080, 0.0365, 0.06, 0.0015), -0.0500, -0.0432),
                *[bar(rect(-0.0095, 0.0095, 0.0431, 0.05, 0.0001), z, z + 0.0008) for z in np.arange(0.0008, 0.0108, 0.0016)],
                solid([polygon(circle(0.0052, 32, 0, 0.0120), -0.1370), polygon(circle(0.0052, 32, 0, 0.0262), -0.1435)]),       # the ramp up to the chamber
                flat(rect(-0.1300, -0.0560, 0.0302, 0.05, 0.004), -0.0200, -0.0128))
add('receiver', finished(receiver, 0.0006))
add('breech', turned([(-0.1700, 0.0047), (-0.1440, 0.0049), (-0.1436, 0.0053)], 40), lid(polygon(circle(0.0047, 24), -0.1700), (0, 0, 1)))
# On the left of the bridge a catch that holds the bolt, and the pin it turns against. Ridges across the top against the light.
LATCH = (0.0036, 0.0256)        # z, y of what it turns around
arm = rounded([(LATCH[0], LATCH[1] + 0.0026), (-0.0120, LATCH[1] + 0.0020), (-0.0178, LATCH[1] + 0.0027), (-0.0196, LATCH[1] + 0.0004), (-0.0178, LATCH[1] - 0.0021), (-0.0120, LATCH[1] - 0.0016), (LATCH[0], LATCH[1] - 0.0026)], [0, 0.006, 0.0014, 0.0012, 0.0014, 0.006, 0], 6)
catch = join(flat(circle(0.0045, 40, *LATCH), -0.0176, -0.0140), flat(arm, -0.0169, -0.0140), how='UNION')
catch = join(catch, solid([[(x, LATCH[1] + 0.0005 + s * 0.6, LATCH[0] + s) for s in (-0.0040, 0.0040)] + [(x, LATCH[1] - 0.0005 + s * 0.6, LATCH[0] + s) for s in (0.0040, -0.0040)] for x in (-0.0200, -0.0169)]),
             *[flat(rect(-0.0181 + 0.0011 * i, -0.0176 + 0.0011 * i, LATCH[1] - 0.004, LATCH[1] + 0.004, 0.0001), -0.02, -0.0165) for i in range(4)])
add('catch', finished(catch, 0.0003, round_=False))
for z in (-0.0415, 0.0): 
    add('pins', finished(flat(circle(0.0021 if z else 0.0014, 28, z if z else -0.0236, LATCH[1]), -0.0157, -0.0140), 0.0003, round_=False))
# The well goes up through the wood between housing and receiver.
P = np.stack([np.c_[oblong(0.0113, 0.0232, 0.0032, z=MAG[2])[:, 0], np.full(20, y), oblong(0.0113, 0.0232, 0.0032, z=MAG[2])[:, 1]] for y in (-0.0225, 0.0145)])
m = loft(P)
m.nor = -m.nor
add('well', facing(m))
housing = join(tall(oblong(0.0152, 0.0305, 0.0060, z=MAG[2] - 0.0005), -0.0236, -0.0090), tall(oblong(0.0136, 0.0262, 0.0045, z=MAG[2]), -0.0285, -0.0170),
               flat(rounded([(-0.0890, -0.0236), (-0.0868, -0.0232), (-0.0736, -0.0112), (-0.0120, -0.0106), (-0.0020, -0.0190), (0.0020, -0.0190), (0.0020, -0.0100), (-0.0120, -0.0040), (-0.0890, -0.0040)], [0, 0.003, 0.008, 0.008, 0.001, 0, 0, 0, 0]), -0.0076, 0.0076), how='UNION')
housing = join(housing, tall(oblong(0.0113, 0.0232, 0.0032, z=MAG[2]), -0.06, 0.03), tall(oblong(0.0036, 0.0130, 0.002, z=-0.0430), -0.03, 0.03))
add('housing', finished(housing, 0.0006, round_=False))
box = lambda n: lambda far, a: 0.0056 * (np.abs(np.cos(a)) ** n + np.abs(np.sin(a)) ** n) ** (-1 / n) + 0 * far
guard, _ = sweep(bent([(0, -0.0130, -0.0812), (0, -0.0420, -0.0745), (0, -0.0428, -0.0260), (0, -0.0110, -0.0095)], 0.0125, arc=12), box(5), 20, up=(1, 0, 0), wide=0.24)
add('guard', guard)
raw = loose(next(iter(read(RAW).values())))
trigger = raw.pick(raw.part == 21)
q = trigger.pos.reshape(-1, 3)
mid = (q.min(0) + q.max(0)) / 2
v = trigger.pos - mid                                                   # there the muzzle looks along +x
trigger.pos = np.stack([v[..., 2] * 2.0, v[..., 1] * 1.02 - 0.0190, -v[..., 0] * 1.02 - 0.0478], -1)
trigger.nor = unit(np.stack([trigger.nor[..., 2] / 2.0, trigger.nor[..., 1], -trigger.nor[..., 0]], -1))
add('trigger', chart(facing(trigger), round_=False))


SLOTS = np.random.default_rng(12)            # how far each screw is turned, the same in every run


def screw(place, way, r, high_=0.0008, slot=True, turn=None, soft=0.00035):
    """The head of a screw that looks along `way`."""
    o = rod(r, -high_, 0.0012, 24, 0, 0)
    if slot:
        o = join(o, solid([[(-0.02, -0.00048, h), (0.02, -0.00048, h), (0.02, 0.00048, h), (-0.02, 0.00048, h)] for h in (-high_ - 0.01, -high_ + 0.0011)]))
    m = finished(o, soft, y=0)
    t = SLOTS.random() * math.pi if turn is None else turn
    way = unit(np.asarray(way, float))
    a = unit(np.cross(way, [0, 0, 1.0]) if abs(way[2]) < 0.9 else np.cross(way, [0, 1.0, 0]))
    b_ = np.cross(way, a)
    w = np.array([math.cos(t) * a + math.sin(t) * b_, math.cos(t) * b_ - math.sin(t) * a, -way])
    m.pos, m.nor = m.pos @ w + np.asarray(place), m.nor @ w
    return facing(m)


# The tang lies in the wrist behind the receiver, its screw holds it all together.
zs = np.linspace(REAR - 0.001, 0.0560, 26)
wide = 0.0062 * (1 - 0.25 * smooth(0.02, 0.05, zs)) * np.sqrt(np.clip((zs[-1] + 0.0002 - zs) / 0.0055, 0.002, 1))
bow = np.stack([np.zeros(26), high(zs) + 0.0001, zs], 1)
tang, _ = sweep(bow, lambda far, a: wide[:, None] * (np.abs(np.cos(a)) ** 6 + np.abs(np.sin(a)) ** 6) ** (-1 / 6), 24, up=(1, 0, 0), wide=0.16)
add('tang', tang)
way = unit(np.array([0, 1.0, float((high(0.0385) - high(0.0365)) / -0.002)]))
add('screws', screw(np.array([0, float(high(0.0375)) + 0.0008, 0.0375]), way, 0.0036, 0.0005, turn=0.3),
    *[screw((s * float(stock(np.array(-0.0090), np.array(math.radians(8.0 if s > 0 else 172.0)))[0] * s), 0.0095, -0.0090), (s, 0.03, 0.03), 0.0042, 0.0006) for s in (1, -1)],
    screw((0, -0.0238, -0.1435), (0, -1, 0), 0.0030, 0.0004))

# ================================================================ the barrel, the band around the wood, the sights
add('barrel', turned([(-0.4300, 0.0095), (-0.4700, 0.0094), (-0.5870, 0.0089)], 56), turned([(-0.6100, 0.0088), (-0.6158, 0.0088), (-0.6162, 0.0084), (-0.6172, 0.0084), (-0.6176, 0.0098), (-0.6184, 0.0104), (-0.6276, 0.0104), (-0.6290, 0.0098), (-0.6300, 0.0086), (-0.6300, 0.0066), (-0.6294, 0.0060), (-0.6284, 0.0051)], 72, crease=28))
TWIST = 2 * math.pi / 0.30
edge = np.sort(np.concatenate([np.array([-0.262, -0.250, 0.250, 0.262]) + k * math.pi / 3 for k in range(6)] + [[2 * math.pi - 0.262]]))
grooves = lambda a: 0.00450 + 0.00034 * smooth(0.262, 0.250, np.abs((a + math.pi / 6) % (math.pi / 3) - math.pi / 6)) * 1.0
rifled = skin(lambda z, a: np.stack([np.sin(a + TWIST * z) * grooves(a), AXIS + np.cos(a + TWIST * z) * grooves(a), z], -1), np.linspace(-0.6284, -0.560, 24), edge, 1e-5)
rifled.nor = unit(np.stack([-rifled.pos[..., 0], AXIS - rifled.pos[..., 1], 0 * rifled.pos[..., 2]], -1))
add('bore', facing(rifled), lid(polygon(circle(0.0049, 24), -0.560), (0, 0, -1)), turned([(-0.6284, 0.0051), (-0.6283, 0.0045)], 72))
band = join(bar(contour(-0.4330, 0.0012), -0.4375, -0.4280), bar(rect(-0.0024, 0.0024, float(low(-0.433)) - 0.0062, 0.0, 0.0012), -0.4365, -0.4290), how='UNION')
band = join(band, solid([np.stack([np.full(20, x), float(low(-0.433)) - 0.0034 + 0.0013 * np.cos(np.linspace(0, 2 * math.pi, 20, endpoint=False)), -0.43275 + 0.0013 * np.sin(np.linspace(0, 2 * math.pi, 20, endpoint=False))], 1) for x in (-0.01, 0.01)]))
add('band', finished(band, 0.0005))
y0 = float(low(-0.433)) - 0.0034
loop = bend([(-0.0125, y0, 0), (-0.0150, y0 - 0.004, 0.003), (-0.0145, y0 - 0.0105, 0.0075), (-0.009, y0 - 0.0135, 0.0095), (0.009, y0 - 0.0135, 0.0095), (0.0145, y0 - 0.0105, 0.0075), (0.0150, y0 - 0.004, 0.003), (0.0125, y0, 0)], 44) + np.array([0, 0, -0.43275])
add('swivel', sweep(np.vstack([loop, loop[:1]]), 0.0012, 10)[0])
add('screws', screw((float(contour(-0.433, 0.0012, 3, 0, 1)[0, 0]) - 0.0003, float(wide_at(-0.433)), -0.43275), (1, 0, 0), 0.0032, 0.0007))

horn = [(0.0060, 0.0300), (0.0088, 0.0360), (0.0100, 0.0440), (0.0122, 0.0530), (0.0126, 0.0590), (0.0112, 0.0640), (0.0092, 0.0650), (0.0098, 0.0590), (0.0096, 0.0540), (0.0074, 0.0450), (0.0042, 0.0390), (0.0, 0.0376)]
horns = rounded(horn + [(-x, y) for x, y in horn[-2::-1]], [0, 0.004, 0.006, 0.008, 0.005, 0.002, 0.0006, 0.004, 0.006, 0.006, 0.004, 0.004, 0.004, 0.006, 0.006, 0.004, 0.0006, 0.002, 0.005, 0.008, 0.006, 0.004, 0], 5)
front = join(rod(0.0118, -0.6140, -0.5860, 72), bar(horns, -0.6085, -0.5910), flat(rounded([(-0.6095, 0.0340), (-0.5880, 0.0340), (-0.5962, 0.0480), (-0.5975, 0.0570), (-0.6010, 0.0570), (-0.6020, 0.0480)], [0, 0, 0.008, 0.0004, 0.0008, 0.008]), -0.0011, 0.0011), how='UNION')
add('front', finished(front, 0.0005))
eye = np.array([(0.0062 * math.cos(a), 0.0570 + 0.0062 * math.sin(a)) for a in np.linspace(math.radians(-38), math.radians(218), 40)])
base = join(bar(rounded([(0.0108, 0.0420), (0.0108, 0.0462), (0.0080, 0.0478), (-0.0080, 0.0478), (-0.0108, 0.0462), (-0.0108, 0.0420)], [0, 0.001, 0.002, 0.002, 0.001, 0]), -0.0360, -0.0020),
            *[flat(rounded([(-0.0330, 0.0440), (-0.0045, 0.0440), (-0.0070, 0.0580), (-0.0120, 0.0628), (-0.0190, 0.0628), (-0.0245, 0.0580)], [0, 0, 0.004, 0.003, 0.003, 0.006], 7), *sorted((s * 0.0082, s * 0.0106))) for s in (-1, 1)], how='UNION')
base = join(base, bar(rect(-0.0050, 0.0050, 0.0466, 0.06, 0.0006), -0.0300, -0.0080))
add('rearsight', finished(base, 0.0005, round_=False))
peep = join(bar(np.vstack([[(0.0046, 0.0440)], [(0.0046, 0.0528)], eye, [(-0.0046, 0.0528)], [(-0.0046, 0.0440)]]), -0.0185, -0.0155), rod(0.0034, -0.03, 0.0, 40, 0, 0.0570), solid([polygon(circle(0.0034, 40, 0, 0.0570), -0.0168), polygon(circle(0.0050, 40, 0, 0.0570), -0.0150)]))
add('peep', finished(peep, 0.0003, y=0.0570))
knob = lathe([(-0.0100, 0.0016), (-0.0113, 0.0016), (-0.0114, 0.0040), (-0.0120, 0.0046), (-0.0160, 0.0046), (-0.0166, 0.0040), (-0.0168, 0.0018), (-0.0164, 0.0012), (-0.0164, 0.0001)], 36, (0, 0, 0.029, 0.018), crease=40)
side = np.array([[0, 0, 1.0], [0, 1, 0], [-1, 0, 0]])      # what was turned along the gun now lies across it, its end to the right
knob.pos, knob.nor = knob.pos @ side + np.array([0, 0.0496, -0.0125]), knob.nor @ side
add('knob', facing(knob))
butt = [polygon(np.stack([stock(np.full(56, 0.290), np.linspace(0, 2 * math.pi, 56, endpoint=False))[:, k] for k in (0, 1)], 1) * np.array([1 + s, 1 + s * 0.4]) + np.array([0, s * 0.02]), z) for s, z in ((0.012, 0.2895), (0.012, 0.2940), (-0.05, 0.2965))]
add('butt', finished(solid(butt), 0.0008, round_=False))

# ================================================================ what moves
bolt = join(rod(0.0087, -0.1394, -0.0552, 64), flat(rect(-0.0760, -0.0570, 0.0282, 0.0374, 0.0016), 0.0030, 0.0162), how='UNION')
bolt = join(bolt, bar(rect(-0.02, 0.02, 0.0330, 0.05, 0.0002), -0.1350, -0.0800), bar(rect(-0.0120, -0.0076, 0.0245, 0.0275, 0.0003), -0.15, -0.0620), rod(0.0053, -0.15, -0.1383, 40))
add('bolt', finished(bolt, 0.0005))
add('bolt', turned([(-0.0530, 0.0001), (-0.0530, 0.0030), (-0.0536, 0.0036), (-0.0554, 0.0036)], 28), turned([(-0.1375, 0.0012), (-0.1390, 0.0011), (-0.1394, 0.0006), (-0.1395, 0.0001)], 14))
stem = [(0.0150, 0.0044), (0.0205, 0.0040), (0.0245, 0.0043), (0.0290, 0.0048), (0.0325, 0.0055), (0.0340, 0.0064), (0.0356, 0.0070), (0.0430, 0.0070), (0.0450, 0.0062), (0.0460, 0.0046), (0.0463, 0.0024), (0.0463, 0.0001)]
handle = lathe([(-a, r) for a, r in stem], 36, (0, 0, 0.034, 0.045), crease=32)
handle.pos, handle.nor = handle.pos @ side + np.array([0, 0.0330, -0.0660]), handle.nor @ side
add('handle', facing(handle))


def pressed(y, deep, w=0.0107, d=0.0225):
    """The outline of the magazine, with two ribs pressed out along its rear edge."""
    p = oblong(w, d, 0.0040, 5)
    row = [(z, g) for a in (0.0085, 0.0140) for z, g in ((a - 0.0021, 0), (a - 0.0011, 1), (a + 0.0011, 1), (a + 0.0021, 0))]
    right = np.array([(w + g * deep, z) for z, g in row])
    p = np.vstack([right, p[:5], p[5:10], right[::-1] * np.array([-1, 1]), p[10:15], p[15:]])
    return np.c_[p[:, 0], np.full(len(p), y), p[:, 1] + MAG[2]]


walls = [pressed(y, g) for y, g in ((0.0120, 0), (-0.0310, 0), (-0.0335, 0.0009), (-0.0955, 0.0009), (-0.0980, 0), (-0.1040, 0))]
rim = lambda w, d, r, y: np.c_[oblong(w, d, r, 5, z=MAG[2])[:, 0], np.full(20, y), oblong(w, d, r, 5, z=MAG[2])[:, 1]]
lips = [rim(0.0107, 0.0225, 0.0040, 0.0120), rim(0.0102, 0.0222, 0.0038, 0.0138), rim(0.0084, 0.0216, 0.0036, 0.0154), rim(0.0062, 0.0211, 0.0032, 0.0160), rim(0.0056, 0.0209, 0.0030, 0.0157), rim(0.0060, 0.0211, 0.0032, 0.0149), rim(0.0094, 0.0214, 0.0034, 0.0118), rim(0.0095, 0.0214, 0.0034, -0.0400)]
within = loft(lips[4:], np.array([[[0, 0.02, MAG[2]]]] * 4))
if (within.nor * (within.pos - np.array([0, 0, MAG[2]])) * np.array([1, 0, 1])).sum() > 0:
    within.nor = -within.nor
add('mag', loft(walls), loft(lips[:5]), facing(within))
add('foot', finished(tall(oblong(0.0122, 0.0240, 0.0046, z=MAG[2]), -0.1078, -0.1030), 0.0008, round_=False))
add('follower', finished(tall(oblong(0.0086, 0.0200, 0.003, z=MAG[2]), -0.080, 0.0010), 0.0008, round_=False))
case = [(0.0, 0.0001), (0.0, 0.0022), (-0.0002, 0.0024), (0.0, 0.0026), (0.0, 0.0046), (-0.0004, 0.0051), (-0.0012, 0.0051), (-0.0016, 0.0044), (-0.0026, 0.0044), (-0.0032, 0.0051), (-0.0270, 0.0050), (-0.0272, 0.00455), (-0.0310, 0.0045), (-0.0345, 0.0041), (-0.0372, 0.0032), (-0.0388, 0.0019), (-0.0394, 0.0001)]
one = turned(case, 36, y=0.0112, crease=45)       # the top one, between the lips. The game hides it when the magazine is empty
one.pos[..., 2] += -0.0945
add('round', one)

for name in PARTS:
    print(f'  {name:12s}', sum(len(m.pos) for m in made if m.part[0] == number(name)), 'triangles')
mesh = Mesh.join(*made)
print('  altogether', len(mesh.pos))
names = np.array(sorted(PARTS, key=PARTS.get))
is_ = lambda *n: np.isin(mesh.part, [PARTS[q] for q in n])
if '--shape' in sys.argv:
    np.savez(TO, pos=mesh.pos, nor=mesh.nor, uv=mesh.uv, part=mesh.part, names=names)
    sys.exit()


# ================================================================ the emblem, on the drawing board
def surf():
    """The left side of the stock, the muzzle to the left: a sea that rises, curls over and breaks on the wall with its light. Cut with the gouge, laid out with silver wire, the light in brass."""
    p = Plate(240, 40, 24)
    far = curve([(116, 5.0), (90, 3.6), (62, 5.0), (34, 8.8), (10, 13.6), (-9, 15.8), (-26, 15.2), (-38.5, 10.8), (-45.5, 4.2), (-48.0, -4.2)], 400)        # the back of the wave, over the crest, down the lip
    close = curve([(116, -4.4), (90, -5.2), (62, -6.0), (38, -8.0), (16, -7.6), (1, -2.6), (-9, 3.0), (-18, 6.8), (-28, 7.2), (-37.5, 3.6), (-47.6, -4.4)], 400)      # and its hollow side
    flow = lambda f: far + (close - far) * f
    # Under the lip it is dark.
    hollow = np.vstack([close[130:], curve([(-47.6, -4.4), (-49.6, -8.2), (-48.6, -12.6), (-40, -15.8), (-18, -16.6), (6, -16.4), (24, -15.0), (40, -12.0), (52, -7.6)], 80), close[130:131]])
    m = p.mask(hollow)
    p.sink(m, 0.95, 3.4)
    body = p.mask(np.vstack([far, close[::-1]]))
    d = ndimage.distance_transform_edt(body > 0.5) / p.fine
    X = np.broadcast_to((np.arange(p.w) + 0.5) / p.fine - p.wide / 2, body.shape)
    end = smooth(112, 88, X)        # behind the trigger it runs out
    p.high -= (0.42 * end * smooth(2.4, 0.0, d) * (body > 0.5)).astype(np.float32)            # its body stands round between its edges
    out = ndimage.distance_transform_edt(body < 0.5) / p.fine
    p.high -= (0.55 * end * np.clip(1 - out / 2.6, 0, 1) ** 1.6 * (body < 0.5)).astype(np.float32)     # and the wood around it is taken down
    p.inside |= (body > 0.5) | (out < 2.6)
    ends = []
    for i, f in enumerate(np.linspace(0.13, 0.90, 7)):
        c = flow(f)
        stop = 400 - [6, 26, 10, 34, 16, 42, 24][i]
        start = [0, 60, 20, 96, 0, 70, 30][i]
        if i % 2 == 0:
            p.stroke(c[start:stop:6], 1.9, 0.75, (0.25, 0.35), n=420, swell=0.25)
        else:
            p.stroke(c[start:stop:6], 1.3, 0.5, (0.2, 0.3), n=420)
            p.ink = 1
            p.feather(c[start + 4:stop - 4:6], 1.05, -0.06, 0.15, tip=30, barbs=0, quill=False, root=0.85, touch=1.0)
            p.ink = 0
        ends.append((c[stop - 1], c[stop - 1] - c[stop - 12]))
    # Lines in the hollow, where the water is drawn up.
    for i, f in enumerate((0.25, 0.5, 0.75)):
        a = close[200:372:4] * (1 - f) + curve([(36, -12.6), (4, -15.0), (-28, -14.0), (-43, -9.0), (-41, -2.6)], 43) * f
        p.stroke(a[4:], 0.8, 0.30, (0.1, 0.2), n=240)
    # The foam: fingers of silver that curl in at the lip.
    p.ink = 1
    r = np.random.default_rng(8)

    def finger(x, y, a, long, w, bend_):
        t = np.linspace(0, 1, 9)
        turn = a + bend_ * t ** 1.5
        q = np.cumsum(np.stack([np.cos(turn), np.sin(turn)], 1) * long / 9, 0) + np.array([x, y])
        p.feather(np.vstack([[x, y], q]), w, 0.02, 0.26, tip=6, barbs=0, quill=False, root=0.55, touch=1.0)
        p.lump(np.stack([q[-1, 0] + w * 0.50 * np.cos(np.linspace(0, 6.28, 14)), q[-1, 1] + w * 0.50 * np.sin(np.linspace(0, 6.28, 14))], 1), 0.05, 0.26, w * 0.5, touch=1.0)
    # A bright edge along the crest and down the lip, and from it the foam reaches forward in hooks.
    p.feather(flow(0.035)[196:398:6], 1.5, 0.0, 0.22, tip=5, barbs=0, quill=False, root=0.35, touch=1.0)

    def hook(i, long, w, reach, curl):
        """A claw of foam: it leaves the edge along the wave, turns down and in, and ends in a point."""
        d = far[min(i + 3, 399)] - far[i - 3]
        a = math.atan2(d[1], d[0]) - reach
        t = np.linspace(0, 1, 14)
        q = far[i] + np.cumsum(np.stack([np.cos(a + curl * t ** 1.3), np.sin(a + curl * t ** 1.3)], 1) * long / 14, 0)
        p.feather(np.vstack([far[i] - 0.4 * unit2(q[0] - far[i]), q]), w, 0.0, 0.26, tip=long * 0.75, barbs=0, quill=False, root=0.8, touch=1.0)
        return q[-1]
    unit2 = lambda v: v / max(np.hypot(*v), 1e-6)
    for n, (i, long, w, reach, curl) in enumerate(((206, 5.0, 1.0, 0.25, 0.9), (226, 6.5, 1.3, 0.35, 1.2), (244, 5.2, 1.0, 0.25, 1.1), (262, 8.0, 1.5, 0.45, 1.5), (280, 5.6, 1.1, 0.30, 1.3), (297, 8.8, 1.6, 0.55, 1.7), (315, 6.0, 1.2, 0.35, 1.5), (331, 9.2, 1.6, 0.60, 1.9), (348, 6.4, 1.2, 0.45, 1.7), (363, 8.4, 1.5, 0.65, 2.1), (379, 5.6, 1.1, 0.5, 1.9), (394, 6.4, 1.2, 0.55, 2.2))):
        e = hook(i, long, w, reach, curl)
        if n % 3 == 1:
            p.lump(np.stack([e[0] - 2.0 + 0.55 * np.cos(np.linspace(0, 6.28, 14)), e[1] + 0.6 + 0.55 * np.sin(np.linspace(0, 6.28, 14))], 1), 0.0, 0.2, 0.5, touch=1.0)
    p.ink = 0
    # The wall: courses of dressed stone, its foot in the sea.
    top, foot = 1.4, -16.6
    rows = np.linspace(foot, top, 4)
    front_ = lambda y: -61.5 - 6.5 * (y - foot) / (top - foot)
    for k, (a, b_) in enumerate(zip(rows, rows[1:])):
        x = front_(a)
        cuts = [0, *np.cumsum([[15.5, 12.0, 14.5], [10.0, 16.0, 13.0], [14.0, 12.5, 15.0]][k])]
        for i in range(3):
            x1, x0 = front_(a) - cuts[i] - 0.45, (front_(a) - cuts[i + 1] if i < 2 else front_(foot) - 44) + 0.45
            lean = (front_(b_) - front_(a)) if i == 0 else 0
            q = np.array([(x0, a + 0.4), (x1, a + 0.4), (x1 + lean, b_ - 0.4), (x0, b_ - 0.4)])
            s = p.mask(q)
            dd = ndimage.distance_transform_edt(s > 0.5) / p.fine
            p.high -= np.where(s > 0.5, 0.45 - 0.36 * np.sqrt(np.clip(1 - (1 - np.clip(dd / 1.5, 0, 1)) ** 2, 0, 1)) + 0.05 * (r.random() - 0.3), 0).astype(np.float32)
            p.inside |= s > 0.5
            for _ in range(7):       # the blows of the mason
                u, v = r.random(2)
                X, Y = x0 + 1.4 + u * max(x1 - x0 - 3.2, 1), a + 1.4 + v * (b_ - a - 3.2)
                p.stroke([(X, Y), (X + r.normal(0.9, 0.3), Y + r.normal(0.5, 0.3))], 0.42, 0.12, (0.4, 0.2), n=20)
        for i in range(3):
            pass
    whole = p.mask(np.array([(front_(foot) - 44, foot), (front_(foot), foot), (front_(top), top), (front_(foot) - 44, top)]))
    gap = (whole > 0.5) & (p.high > -0.02)
    p.high[gap] -= 0.75
    p.inside |= whole > 0.5
    p.stroke([(front_(foot) - 46, top + 1.1), (front_(top) - 14, top + 1.1), (front_(top) + 2.0, top + 1.1)], 1.7, 0.55, (0.5, 0.6))
    # Words in the free wood over the sea that runs out, and the rain of that night.
    words = p.text('BREAKWATER', 73.0, 12.4, 5.0, gap=1.55)
    dd = ndimage.distance_transform_edt(words > 0.5) / p.fine
    p.high = np.where(words > 0.5, 0.10 * smooth(0, 0.35, dd), p.high).astype(np.float32)
    p.touch = np.where(words > 0.5, 1.0, p.touch).astype(np.float32)
    p.kind[words > 0.5] = 2
    p.inside |= words > 0.5
    free = ~ndimage.binary_dilation(p.inside, iterations=int(1.2 * p.fine))
    before = p.high.copy()
    for _ in range(330):
        x, y, l = -112 + r.random() * 165, -14 + r.random() * 31, 2.0 + 2.6 * r.random()
        p.stroke([(x, y), (x + 0.42 * l, y - l)], 0.30, 0.13 + 0.05 * r.random(), (0.2, 0.1), n=30)
    p.high = np.where(free, p.high, before)
    # The light on its end, and its beam.
    X = -84.0
    p.stroke([(X, top + 1.6), (X, top + 9.0)], 2.6, 0.7, (1, 0.8))
    p.stroke([(X - 3.0, top + 1.9), (X + 3.0, top + 1.9)], 1.5, 0.55, (0.6, 0.6))
    p.ink = 2
    ring = lambda x, y, r_: np.stack([x + r_ * np.cos(np.linspace(0, 2 * math.pi, 28)), y + r_ * np.sin(np.linspace(0, 2 * math.pi, 28))], 1)
    p.lump(ring(X, top + 10.6, 2.1), -0.02, 0.35, 1.8, touch=1.0)
    for a, l0, l1 in ((0.10, 3.4, 13), (0.38, 3.4, 9.5), (-0.18, 3.4, 9.5), (math.pi - 0.10, 3.4, 13), (math.pi - 0.38, 3.4, 9.5), (math.pi + 0.18, 3.4, 9.5), (math.pi / 2, 3.2, 6.2)):
        p.feather([(X + l0 * math.cos(a), top + 10.6 + l0 * math.sin(a)), (X + l1 * math.cos(a), top + 10.6 + l1 * math.sin(a))], 0.85, -0.04, 0.12, tip=3, barbs=0, quill=False, root=0.9, touch=1.0)
    p.ink = 0
    # Where it strikes the wall, the water stands up.
    p.ink = 1
    for x, y, a, l, w, b_ in ((-61.5, -9.5, 1.95, 19.0, 1.8, -1.0), (-59.8, -11.0, 1.62, 21.0, 1.9, -0.9), (-58.0, -12.5, 1.30, 17.0, 1.7, -1.1), (-62.6, -6.0, 2.35, 12.0, 1.3, -1.2), (-56.0, -13.6, 0.95, 11.0, 1.4, -1.0), (-53.6, -14.4, 0.6, 7.0, 1.1, -0.9)):
        t = np.linspace(0, 1, 16)
        q = np.array([x, y]) + np.cumsum(np.stack([np.cos(a + b_ * t ** 2), np.sin(a + b_ * t ** 2)], 1) * l / 16, 0)
        p.feather(q, w, 0.0, 0.26, tip=l * 0.6, barbs=0, quill=False, root=0.5, touch=1.0)
    for x, y, q in ((-66.5, 9.8, 0.75), (-62.0, 14.0, 0.62), (-55.5, 11.2, 0.9), (-52.0, 6.0, 0.6), (-58.5, 16.6, 0.45), (-70.5, 6.6, 0.55), (-49.8, 12.8, 0.5), (-66.0, 16.2, 0.4)):
        p.lump(ring(x, y, q), 0.0, 0.22, q, touch=1.0)
    p.ink = 0
    return p


def crest():
    """On the ring of the receiver, for the eye of whoever carries it: the light over two waves."""
    p = Plate(40, 34, 32)
    p.sink(p.mask(rounded([(-15.5, -13.5), (15.5, -13.5), (15.5, 13.5), (-15.5, 13.5)], 4.0, 12)), 0.30, 0.5)
    ring = lambda x, y, r_: np.stack([x + r_ * np.cos(np.linspace(0, 2 * math.pi, 40)), y + r_ * np.sin(np.linspace(0, 2 * math.pi, 40))], 1)
    p.punch(p.high < -0.25, 0.55, 0.06)
    p.lump([(-2.3, -4.8), (2.3, -4.8), (1.5, 3.6), (-1.5, 3.6)], -0.30, 0.36, 1.2, touch=0.9)
    p.lump([(-2.9, 3.4), (2.9, 3.4), (2.9, 4.5), (-2.9, 4.5)], -0.30, 0.42, 0.5, touch=1.0)
    p.ink = 1
    p.lump(ring(0, 7.0, 2.2), -0.30, 0.50, 2.0, touch=1.0)
    for a in np.radians([90, 58, 122, 26, 154, -3, 183]):
        l0, l1 = 3.6, 9.2 if abs(math.sin(a)) < 0.6 else 5.4 if abs(math.sin(a)) > 0.95 else 6.4
        p.feather([(l0 * math.cos(a), 7.0 + l0 * math.sin(a)), (l1 * math.cos(a), 7.0 + l1 * math.sin(a))], 0.95, -0.30, 0.34, tip=3, barbs=0, quill=False, root=0.9, touch=1.0)
    p.ink = 0
    for y, w in ((-5.6, 1.7), (-9.0, 1.5)):
        x = np.linspace(-13.2, 13.2, 45)
        for i in range(3):
            q = np.linspace(0, 1, 16)
            c = np.stack([-13.0 + 8.8 * i + 8.8 * q + 1.0 * np.sin(q * math.pi) ** 2, y + 2.3 * np.sin(q * math.pi) ** 1.6], 1)
            p.feather(c[::-1], w, -0.30, 0.38, tip=4, barbs=0, quill=False, root=0.5, touch=1.0)
    return p


STROKES = {'0': [[(0.3, 1), (0.02, 0.5), (0.3, 0)], [(0.3, 0), (0.6, 0.5), (0.3, 1)]], '1': [[(0.04, 0.76), (0.28, 1)], [(0.28, 1), (0.28, 0)]], '2': [[(0.02, 0.8), (0.34, 1), (0.56, 0.7), (0.04, 0.02)], [(0.04, 0.02), (0.62, 0.04)]], '3': [[(0.04, 0.96), (0.56, 0.98)], [(0.56, 0.98), (0.26, 0.58)], [(0.26, 0.58), (0.6, 0.32), (0.04, 0.04)]],
           '4': [[(0.42, 1), (0.02, 0.34)], [(0.02, 0.34), (0.64, 0.36)], [(0.44, 0.62), (0.44, 0)]], '6': [[(0.48, 1), (0.08, 0.45), (0.1, 0.08), (0.36, 0)], [(0.36, 0), (0.6, 0.28), (0.12, 0.42)]], '7': [[(0, 0.98), (0.6, 1)], [(0.6, 1), (0.2, 0)]], '8': [[(0.5, 0.86), (0.28, 1), (0.08, 0.78), (0.52, 0.26), (0.28, 0), (0.04, 0.22), (0.5, 0.86)]],
           '9': [[(0.54, 0.62), (0.2, 0.5), (0.06, 0.8), (0.34, 1), (0.54, 0.7)], [(0.54, 0.7), (0.4, 0)]]}
TIDES = (('1904', -23.0), ('1927', -13.5), ('1938', -3.0), ('1949', 7.0), ('1961', 24.0))


def tides():
    """The left side of the magazine: a staff as on the harbour wall, painted, and beside it the marks of the highest tides, scratched with whatever was at hand. The top one took the whole shift."""
    p, r = Plate(26, 76, 28), np.random.default_rng(4)
    staff = np.zeros((p.h, p.w), np.float32)
    for i in range(14):
        y = -35 + 5 * i
        staff = np.maximum(staff, p.mask([(-11.6, y), (-8.8 if i % 2 else -6.4, y), (-8.8 if i % 2 else -6.4, y + 2.5), (-11.6, y + 2.5)]))
    staff = np.maximum(staff, p.mask([(-12.4, -35), (-11.5, -35), (-11.5, 35), (-12.4, 35)]))
    p.touch = ndimage.gaussian_filter(staff, 1.2)
    for words, y in TIDES:
        last = words == '1961'
        tall_, lean = (5.0 if last else 3.9) + r.normal(0, 0.2), r.normal(0, 0.05)
        x = -4.6
        for ch in words:
            for cut in STROKES[ch]:
                p.stroke([(x + u * tall_ * 0.82 + r.normal(0, 0.07), y + 0.9 + v * tall_ + (x + 4) * lean + r.normal(0, 0.07)) for u, v in cut], 0.52 if last else 0.40, 0.24 if last else 0.16, (0.7, 0.2), n=60)
            x += tall_ * (0.44 if ch == '1' else 0.72)
        for k in range(3 if last else 1):
            p.stroke([(-12.2 + r.normal(0, 0.5), y + r.normal(0, 0.12) - 0.05 * k), (0, y + r.normal(0, 0.15)), (11.4 if last else 6.0 + r.normal(0, 1.2), y + r.normal(0, 0.2))], 0.50 if last else 0.38, 0.24 if last else 0.14, (0.5, 0.1))
    return p


if '--draw' in sys.argv:
    for name, what in (('surf', surf), ('crest', crest), ('tides', tides)):
        what().proof().save(f'{TO}-{name}.png')
    sys.exit()

# ================================================================ the sheet, and the shade in the corners
WEIGHT = {'nose': 0.75, 'fore': 0.95, 'middle': 1.0, 'wrist': 0.80, 'butt': 0.50, 'cover': 1.10, 'receiver': 1.25, 'breech': 0.4, 'well': 0.4, 'housing': 0.8, 'catch': 1.6, 'pins': 1.5, 'guard': 0.75, 'trigger': 0.9, 'tang': 1.3, 'screws': 1.4, 'barrel': 0.70, 'bore': 0.5, 'band': 1.0, 'swivel': 0.6,
          'front': 1.2, 'rearsight': 1.6, 'peep': 1.9, 'knob': 1.3, 'bolt': 1.35, 'handle': 1.4, 'mag': 1.15, 'foot': 0.7, 'follower': 0.4, 'round': 1.2}


def weight(m):
    n = names[m.part]
    w = np.array([WEIGHT[q.split('-')[0]] for q in names])[m.part]
    w = np.where(n == 'middle-left', 1.45, np.where(np.char.endswith(n, '-under'), 0.62 * w, np.where(n == 'butt', 0.40, w)))
    c = m.pos.mean(1)
    f = unit(np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0]))
    r = np.hypot(c[:, 0], c[:, 1] - AXIS)
    within = (n == 'receiver') & ((f[:, 0] * c[:, 0] + f[:, 1] * (c[:, 1] - AXIS) < -0.4 * r) & (r < 0.0112) | (f[:, 1] < -0.7)) | (n == 'housing') & (np.abs(c[:, 0]) < 0.0114) & (np.abs(c[:, 2] - MAG[2]) < 0.0233) | (n == 'mag') & (np.abs(c[:, 0]) < 0.0100) & (np.abs(c[:, 2] - MAG[2]) < 0.0218)
    return np.where(within, 0.45, w)


mesh, sheet, p = relay([(mesh, None)], weight)
sheet.part = sheet.part.astype(np.int16)
part = sheet.part
X, Y, Z = (sheet.pos[..., i] for i in range(3))
on = lambda *n: np.isin(part, [PARTS[q] for q in n])
TIMBER = [f'{name}-{side}' for name in ALONG for side in ROUND] + ['cover-right', 'cover-left']       # the stock (with the cap at its front end, which is part of `nose-under`), and the guard over the barrel: it is wood as well
moving, loose_ = ('bolt', 'handle'), ('mag', 'foot', 'follower', 'round')
body = ~is_(*moving, *loose_)
for with_, for_ in ((body, ~on(*moving, *loose_)), (~is_(*loose_), on(*moving)), (is_(*loose_), on(*loose_))):
    p.shade = np.where(for_, shaded(mesh.pick(with_), reach=0.022), p.shade)
print('  shade baked')
wood = sheet.on & on(*TIMBER)
metal_ = sheet.on & ~wood
p.metal = metal_.astype(np.float32)
b = Bench(sheet, p)


def full(k, v, empty=0.0):
    out = np.full((N, N), empty, np.float32)
    out[k] = v
    return out


def paint(k, much, base=None, rough=None, shiny=None):
    """Paint.to() for the dots of k alone, everything given for those."""
    much = np.broadcast_to(np.clip(np.asarray(much, np.float32), 0, 1), (int(k.sum()),))
    if base is not None:
        p.base[k] = mix(p.base[k], np.asarray(base, np.float32), much[:, None])
    if rough is not None:
        p.rough[k] = mix(p.rough[k], rough, much)
    if shiny is not None:
        p.metal[k] = mix(p.metal[k], shiny, much)


chance = lambda k: (b.broad[k], b.middle[k], b.small[k])
receiver_ = on('receiver')
r_ = np.hypot(X, Y - AXIS)
b.inside |= on('breech', 'well', 'bore', 'follower') | receiver_ & ((r_ < 0.0099) & (Z > BREECH) | (np.abs(X) < 0.0118) & (np.abs(Z - MAG[2]) < 0.0240) & (Y < 0.0262)) | on('housing') & (np.abs(X) < 0.0114) & (np.abs(Z - MAG[2]) < 0.0233) | on('mag') & (np.abs(X) < 0.0098) & (np.abs(Z - MAG[2]) < 0.0217)
slots = mesh.pos[is_('screws')].reshape(-1, 3)
b.wear(metal_ & ~on('bolt', 'handle', 'round', 'bore', 'breech', 'well', 'follower'), mesh)
part_way = smooth(-0.55, 0.65, 0.9 * b.middle + 0.7 * b.broad)
b.fine *= 0.90 + 0.80 * part_way
b.edge *= 0.84 + 0.80 * part_way
del part_way
k = on('round')
p.shade[k] = 0.5 + 0.5 * p.shade[k]
print('  worn edges found')


# ================================================================ steel that stood in the spray
def steel():
    hands = 0.75 * on('trigger') + 0.45 * on('guard', 'tang') + 0.55 * on('knob') + 0.85 * on('catch') + 0.35 * on('housing')
    k = receiver_ & ~b.inside
    hands[k] = 0.50 * smooth(0.0120, 0.0150, np.abs(X[k])) * smooth(-0.075, -0.030, Z[k]) + 0.42 * smooth(0.040, 0.0435, Y[k]) * smooth(-0.188, -0.150, Z[k])
    rub = np.zeros((N, N), np.float32)
    rub[k] = 0.75 * (X[k] > 0.0125) * smooth(0.0262, 0.0272, Y[k]) * (sheet.nor[..., 1][k] > 0.6) * (Z[k] > -0.075)      # where the handle slides
    spray = 0.28 * on('front') + 0.22 * on('band', 'swivel') + 0.30 * on('butt') + 0.10 * on('screws') + on('barrel') * 0.24 * smooth(-0.44, -0.60, Z)
    all_ = metal_ & ~on('bolt', 'handle', 'round', 'bore', 'breech', 'mag', 'foot', 'follower', 'well')
    b.blued(all_, hands.astype(np.float32), rub, spray.astype(np.float32), keep=0, base=('#49525c', '#4f4c49'))
    b.blued(on('mag', 'foot', 'follower', 'well'), 0.25, 0, 0.08, keep=0, base=('#454a4a', '#4a473f'), rust=0.8)
    # The housing draws its stripes on the magazine each time.
    m = on('mag')
    _, mid, _ = chance(m)
    down = noise(sheet.pos[m] * np.array([1, 0.045, 1]), 0.0030, 3, 44)
    p.rough[m] = np.clip(p.rough[m] + 0.14, 0, 0.9)
    paint(m, 0.60 * smooth(-0.075, -0.035, Y[m]) * smooth(0.0100, 0.0106, np.abs(X[m])) * smooth(0.22, 0.95, down + 0.30 * mid + 0.25 * b.speck[m]), tone('#9d988f'), 0.34)
    paint(m, smooth(0.0112, 0.0116, np.abs(X[m])) * np.clip(0.30 + 0.5 * mid + 0.4 * down + 0.4 * b.speck[m], 0, 1), tone('#918c83'), 0.36)       # the ribs stand proud
    # The barrel was turned, the receiver planed.
    k = on('barrel')
    b.high[k] += 1.3e-6 * np.sin(Z[k] * 2 * math.pi / 0.00042 + 2 * b.middle[k])
    paint(k, 0.55 * smooth(-0.6275, -0.6295, Z[k]) * smooth(-0.5, 0.5, b.middle[k] + 0.4), tone('#a39c92'), 0.30, 1.0)
    paint(k, 0.65 * (r_[k] < 0.0064) + 0.30 * smooth(-0.6170, -0.6290, Z[k]), tone('#1a1817'), 0.66, 0.4)


def white():
    b.white(on(*moving) | on('breech'), 0.24)
    k = on('bolt')
    a = np.arctan2(X[k], Y[k] - AXIS)
    ring = noise(np.stack([a * 0.001, Z[k] * 9, a * 0], -1), 0.0035, 3, 17)
    p.rough[k] = np.clip(p.rough[k] + 0.05 * ring, 0.10, 1)
    p.base[k] *= (1 + 0.10 * ring)[:, None]
    # An extractor lies along the right side, held by a pin.
    u, v = np.abs((a - math.radians(80)) * 8.7) - 1.7, np.abs(Z[k] * 1000 + 123) - 15.0
    d = np.where((u > 0) & (v > 0), np.hypot(u, v), np.maximum(u, v))
    b.high[k] -= 3e-4 * smooth(0.34, 0.12, np.abs(d))
    paint(k, smooth(0.34, 0.14, np.abs(d)) * 0.9, tone('#141210'), 0.6, 0.6)
    paint(k, smooth(-0.2, -0.5, d) * 0.45, tone('#55524d'), 0.34)
    pin = np.hypot((a - math.radians(80)) * 8.7, Z[k] * 1000 + 113)
    paint(k, smooth(0.30, 0.10, np.abs(pin - 0.95)) * 0.85, tone('#1a1816'), 0.6)
    paint(k, 0.5 * smooth(-0.1362, -0.1392, Z[k]) + 0.12, tone('#1a1817'), 0.6, 0.5)
    k = on('handle')
    paint(k, 0.30 * smooth(0.0200, 0.0160, X[k]) + 0.4 * smooth(0.9, 0.5, p.shade[k]), tone('#1a1817'), 0.6, 0.5)
    # Rifling: bright lands, dark grooves, and the dark behind.
    k = on('bore')
    r = r_[k]
    paint(k, 1.0, tone('#7d7a74') * (1 + 0.2 * b.along[k])[:, None], 0.24, 1.0)
    paint(k, smooth(0.00462, 0.00474, r) * 0.80, tone('#23211f'), 0.46, 0.7)
    paint(k, smooth(-0.606, -0.572, Z[k]), tone('#050505'), 0.9, 0.0)
    k = on('breech')
    paint(k, smooth(-0.1470, -0.1620, Z[k]) + 0.35, tone('#0c0b0a'), 0.8, 0.2)


def hollow():
    """Old oil and powder where no rag gets to."""
    k = b.inside & on('receiver', 'housing', 'mag', 'well', 'follower')
    _, mid, _ = chance(k)
    much = 0.42 + 0.35 * on('well', 'housing')[k] + 0.30 * smooth(0.030, 0.012, Y[k]) * receiver_[k] + 0.12 * mid
    paint(k, much, tone('#151310'), 0.60, 0.5)
    k = receiver_ & ~b.inside & (Z > -0.150) & (Z < -0.060)
    paint(k, 0.35 * smooth(0.0135, 0.0100, np.abs(X[k])) * smooth(-0.6, 0.7, b.middle[k]), tone('#1a1817'), 0.70, 0.4)


# ================================================================ walnut, grown and not painted: a picture that goes through the whole block
def walnut():
    small = wood[::2, ::2]
    at = sheet.pos[::2, ::2][small].astype(np.float64)
    long = lambda k: at * np.array([1, 1, k])
    # The heart of the tree lies under the gun and runs down towards the butt, so that the grain follows the wrist.
    warp = 0.0085 * noise(long(0.16), 0.050, 3, 71) + 0.0016 * noise(long(0.10), 0.011, 3, 72)
    lean = 0.10 * at[:, 2] + 0.16 * smooth(-0.02, 0.10, at[:, 2]) * np.clip(at[:, 2], 0, 0.1) + 0.06 * np.clip(at[:, 2] - 0.10, 0, 1)
    r = np.hypot(at[:, 0] - 0.034, at[:, 1] + 0.105 + lean) + warp
    f = (r / 0.0036 + 0.35 * noise(long(0.2), 0.02, 2, 73)) % 1
    late = np.where(f < 0.80, (f / 0.80) ** 2.2, 1 - (f - 0.80) / 0.20)
    year = 0.65 + 0.5 * noise(np.stack([np.floor(r / 0.0036) * 0.013, 0 * r, 0 * r], -1), 0.011, 2, 74)
    fibre = noise(long(0.020), 0.00052, 2, 75)
    streak = noise(np.stack([r * 1.0, at[:, 0] * 0.12, at[:, 2] * 0.035], -1), 0.0060, 3, 76)
    cloud = noise(long(0.45), 0.045, 3, 77)
    shimmer = noise(at * np.array([1, 1, 2.6]), 0.0160, 2, 78)          # the figure across the grain, only here and there
    c = mix(tone('#6f4f34'), tone('#41291a'), np.clip(0.08 + 0.80 * late * year + 0.18 * fibre, 0, 1)[:, None])
    c = mix(c, tone('#22150d'), (0.82 * smooth(0.05, 0.70, streak))[:, None])
    c = mix(c, tone('#87684a'), (0.34 * smooth(0.15, 0.8, -streak) * smooth(-0.3, 0.6, cloud))[:, None])
    c *= (1 + 0.16 * cloud + 0.10 * shimmer * smooth(-0.2, 0.5, cloud) + 0.10 * fibre)[:, None]
    pores = smooth(0.46, 0.86, noise(long(0.045), 0.00040, 2, 79) + 0.30 * (1 - late) + 0.10 * cloud)
    c = mix(c, tone('#1c110a'), (0.55 * pores)[:, None])
    rough = 0.44 + 0.07 * cloud + 0.05 * fibre + 0.16 * pores - 0.04 * late
    high = -pores * 2.6e-5 + 4e-6 * fibre - 5e-6 * late
    big = lambda v: np.repeat(np.repeat(v, 2, 0), 2, 1)
    for i in range(3):
        a = np.zeros(small.shape, np.float32)
        a[small] = c[:, i]
        p.base[..., i] = np.where(wood, big(a), p.base[..., i])
    a = np.zeros(small.shape, np.float32)
    a[small] = rough
    p.rough = np.where(wood, big(a), p.rough)
    a[small] = high
    b.high += np.where(wood, big(a), 0)
    print('  walnut grown')


def carried():
    """Sixty years of oil, hands and door frames."""
    k = wood
    wide, mid, fine = chance(k)
    x, y, z = X[k], Y[k], Z[k]
    hand = np.clip(1.0 * smooth(-0.005, 0.020, z) * smooth(0.120, 0.075, z) + 0.8 * smooth(-0.405, -0.370, z) * smooth(-0.225, -0.275, z) * smooth(0.030, 0.005, y), 0, 1) * smooth(-0.9, 0.5, mid + 0.4 * wide)
    p.base[k] *= (1 - 0.34 * hand)[:, None]
    p.rough[k] -= 0.11 * hand
    # Dry and pale where rain ran and nobody oiled: towards the muzzle and at the butt.
    dry = np.clip(smooth(-0.36, -0.44, z) * 0.7 + smooth(0.19, 0.28, z) * 0.5 + 0.12, 0, 1) * smooth(-0.35, 0.75, wide + 0.6 * mid + 0.3 * fine)
    paint(k, 0.38 * dry, tone('#7d684f') * (1 + 0.15 * fine)[:, None], 0.66)
    # The two halves of the wood meet in a dark line, their edges are rubbed round.
    seam = np.abs(y - 0.0199) * 1000
    front_ = z < -0.187
    paint(k, front_ * smooth(0.55, 0.15, seam) * 0.9, tone('#120a05'), 0.8)
    b.high[k] -= front_ * 2.2e-4 * smooth(0.9, 0.1, seam)
    paint(k, front_ * smooth(0.5, 0.9, seam) * smooth(2.0, 1.1, seam) * smooth(-0.1, 0.8, mid + 0.4 * fine) * 0.45, tone('#92724f'), 0.58)
    # Against steel the wood is dark: oil creeps under it. At its nose and along the groove for the eye it is worn pale.
    steel_ = np.full(len(z), 9.0)
    for a, low_ in ((-0.4375, -1), (-0.4280, -1), (-0.1870, 0.0165)):
        steel_ = np.where(y > low_, np.minimum(steel_, np.abs(z - a) * 1000), steel_)
    steel_ = np.where((z > -0.187) & (y > 0.015), np.minimum(steel_, np.abs(y - np.where(z < BREECH, 0.0185, SEAM)) * 1000), steel_)
    steel_ = np.where(z > 0.285, np.minimum(steel_, np.abs(z - 0.2895) * 1000), steel_)
    paint(k, 0.62 * smooth(3.2, 0.2, steel_ + 0.8 * mid), tone('#190e07'), 0.62)
    paint(k, 0.40 * smooth(-0.4470, -0.4515, z) * smooth(-0.5, 0.5, mid + 0.5 * fine), tone('#92724f'), 0.62)
    paint(k, np.clip(1 - p.shade[k], 0, 1) * 0.95, tone('#170d07'), 0.70)
    # Knocks: each has pressed the fibres in, and dirt stayed.
    g = np.random.default_rng(61)
    spots = sheet.pos[k][g.integers(0, int(k.sum()), 46)]
    tree = np.full(len(z), 9.0)
    for q in spots:
        s = np.array([1.0, 1.0, 0.35 + 0.5 * g.random()]) / (0.6 + 1.9 * g.random() ** 2) * 1000
        tree = np.minimum(tree, np.sqrt((((sheet.pos[k] - q) * s) ** 2).sum(1)) + 0.25 * fine)
    b.high[k] -= 1.5e-4 * smooth(1.0, 0.2, tree)
    paint(k, 0.42 * smooth(1.0, 0.55, tree), tone('#20130a'), 0.66)
    nicks = scratches(620, 150, 5, along=0.45, thin=2)[k]
    paint(k, nicks * 0.45, tone('#24150b'), 0.7)
    b.high[k] -= nicks * 5e-5
    pale = scratches(380, 120, 9, along=0.5, thin=1)[k]
    paint(k, pale * 0.35, tone('#a08361'), 0.6)


# ================================================================ the storm, cut in with the gouge and laid out with wire
def inlaid():
    plate = surf()
    k = wood & (X < 0) & (Z < -0.0195) & (Z > -0.2620)
    a, c = full(k, (Z[k] + 0.1410) * 1000), full(k, Y[k] * 1000 + 0.9)
    cut, touch, there, silver = (v[k] for v in b.lay(plate, k, a, c))
    kinds, plate.kind = plate.kind, (plate.kind == 2).astype(plate.kind.dtype)
    gold = b.lay(plate, k, a, c)[3][k]
    plate.kind = kinds
    _, mid, fine = chance(k)
    metal = np.clip(silver + gold, 0, 1)
    there = there * smooth(-0.034, -0.062, Z[k])
    drawn = (metal > 0) | (cut != 0)
    b.high[k] = np.where(drawn, b.high[k] * (1 - metal) + cut * 0.80, b.high[k])       # outside the drawing the wood keeps its grain, under the wire it goes
    low = smooth(-0.04e-3, -0.55e-3, cut) * (1 - metal)
    paint(k, 0.42 * there * (1 - metal), tone('#22140b'), 0.50)
    paint(k, low * 0.80, tone('#150b05'), 0.72)
    high_ = smooth(-0.30e-3, 0.05e-3, cut)
    worn = np.clip(0.80 + 0.30 * mid, 0, 1)
    paint(k, smooth(0.35, 0.65, silver), tone('#d0cbbf') * 1.9 * (1 + 0.12 * fine + 0.10 * mid)[:, None], 0.30 + 0.05 * fine, 1.0)      # oiled() takes half of it again
    paint(k, smooth(0.35, 0.65, gold), tone('#dba850') * (1 + 0.10 * fine)[:, None], 0.27 + 0.05 * fine, 1.0)
    paint(k, smooth(0.35, 0.65, metal) * (1 - high_ * worn) * 0.40, tone('#2a231a'), 0.50, 0.9)
    around = ndimage.gaussian_filter(full(k, metal), 2.2)[k]
    paint(k, np.clip(around * 2.2, 0, 1) * (1 - smooth(0.3, 0.6, metal)) * 0.75, tone('#0f0804'), 0.75)
    line = ndimage.gaussian_filter(full(k, cut), 7)[k] - cut
    p.shade[k] *= 1 - 0.65 * np.clip(line * 4200, 0, 1) * there * (1 - metal)
    print('  the storm is in')
    k = receiver_ & ~b.inside & (Z < BREECH + 0.0004) & (Y > 0.030) & (sheet.nor[..., 2] < 0.5)
    b.relief(crest(), k, full(k, X[k] * 1000 * 1.0, -99), full(k, -(Z[k] + 0.1635) * 1000, -99), brass='#d2a557')
    for z0 in (-0.1845, -0.1425):
        k2 = receiver_ & ~b.inside & (np.abs(Z - z0) < 0.0008)
        b.high[k2] -= 1.6e-4 * smooth(0.00036, 0.00016, np.abs(Z[k2] - z0))
        paint(k2, smooth(0.00036, 0.00020, np.abs(Z[k2] - z0)) * 0.75, tone('#1a1715'), 0.6, 0.6)


def written():
    left = receiver_ & ~b.inside & (sheet.nor[..., 0] < -0.8)
    words = Plate(84, 9, 28)
    words.engrave(words.text('SEA WALL WATCH · No. 4', 0, 0, 3.6, gap=0.50), 0.34, 1.1)
    b.letters(words, left & (Z > -0.139) & (Z < -0.050), full(left, (Z[left] + 0.0945) * 1000, -99), full(left, (Y[left] - 0.0272) * 1000, -99))
    words = Plate(58, 14, 32)
    words.engrave(words.text('HOLD UNTIL RELIEVED', 0, 4.2, 2.6, gap=0.34), 0.30, 1.1)
    words.engrave(words.text('FAST', -14.0, -1.9, 1.9, gap=0.30), 0.24, 1.2)       # said of a boat that is tied up, and of a bolt that is shut
    b.letters(words, left & (Z > -0.045), full(left, (Z[left] + 0.0165) * 1000, -99), full(left, (Y[left] - 0.0275) * 1000, -99))
    k = on('bolt') & (Y > 0.0300)
    words = Plate(30, 6, 40)
    words.engrave(words.text('No. 4', 0, 0, 2.6, gap=0.2), 0.22, 1.2)
    b.letters(words, k, full(k, (Z[k] + 0.0950) * -1000, -99), full(k, X[k] * 1000, -99))
    # The staff and the tides on the magazine.
    k = on('mag') & (X < -0.0100) & (sheet.nor[..., 0] < -0.5) & (Y < -0.0290)
    _, mid, _ = chance(k)
    a, c = full(k, (Z[k] - MAG[2]) * 1000 + 6.8, -99), full(k, (Y[k] + 0.0680) * 1000, -99)
    plate = tides()
    b.painted(b.lay(plate, k, a, c)[1], '#c4bba2', left=0.30, size=0.0045)
    cut = b.lay(plate, k, a, c)[0][k]
    b.high[k] += cut
    paint(k, smooth(0.015e-3, 0.07e-3, -cut) * np.clip(0.80 + 0.35 * mid, 0, 1), tone('#b0aa9e'), 0.36, 1.0)
    # On the other side its number, through a stencil.
    k = on('mag') & (X > 0.0100) & (sheet.nor[..., 0] > 0.5) & (Y < -0.0290)
    sign = Plate(44, 70, 24)
    sign.touch = ndimage.gaussian_filter(np.maximum(sign.text('WATCH', -4.6, 20.0, 5.6, 'stardos-stencil.woff2', gap=0.2), sign.text('4', -4.6, 0.0, 21.0, 'stardos-stencil.woff2')), 1.2)
    b.stencil(sign, k, full(k, -(Z[k] - MAG[2]) * 1000, -99), full(k, (Y[k] + 0.0680) * 1000, -99), left=0.42)


def rest():
    b.brass(on('round'))
    k = on('round')
    paint(k, 1.0 * (Z[k] < -0.0945 - 0.0268), tone('#8d6148') * (1 + 0.1 * b.middle[k])[:, None], 0.32, 1.0)
    # Fine lines on what stands behind the sight, so that no lamp shines in the eye, and a point of silver on the front one.
    k = on('peep', 'rearsight') & (sheet.nor[..., 2] > 0.8)
    b.high[k] -= 0.9e-4 * smooth(0.1, 0.9, np.cos(Y[k] * 2 * math.pi / 0.00075))
    paint(k, 0.55, tone('#17181a'), 0.60)
    k = on('front') & (sheet.nor[..., 2] > 0.4) & (np.abs(X) < 0.0013) & (Y > 0.0545)
    paint(k, 0.95, tone('#dcd6c8'), 0.36, 1.0)
    # Milled edges on the wheel of the sight.
    k = on('knob') & (np.abs(sheet.nor[..., 0]) < 0.5) & (X > 0.0112)
    a = np.arctan2(Y[k] - 0.0496, Z[k] + 0.0125)
    b.high[k] -= 2.0e-4 * smooth(0.0, 0.8, np.cos(a * 26))
    paint(k, smooth(0.1, 0.9, np.cos(a * 26)) * 0.75, tone('#141311'), 0.6)
    k = on('knob') & (sheet.nor[..., 0] > 0.8)
    b.high[k] -= 3.0e-4 * (np.abs((Y[k] - 0.0496) * 0.8 + (Z[k] + 0.0125) * 0.6) < 0.00045)
    paint(k, 0.85 * (np.abs((Y[k] - 0.0496) * 0.8 + (Z[k] + 0.0125) * 0.6) < 0.00050), tone('#100e0d'), 0.7, 0.4)
    # Lines cut across the end that lies against the shoulder.
    k = on('butt') & (sheet.nor[..., 2] > 0.7)
    d = np.minimum(np.abs(((X[k] + Y[k]) / 0.0042) % 1 - 0.5), np.abs(((X[k] - Y[k]) / 0.0042) % 1 - 0.5)) * 2
    b.high[k] -= 2.4e-4 * smooth(0.22, 0.0, d)
    paint(k, smooth(0.25, 0.05, d) * 0.7, tone('#1b130e'), 0.75, 0.4)
    # The last pass of the emery cloth, too fine to see for itself.
    k = metal_ & ~on('round')
    g = np.random.default_rng(5).normal(0, 1, (N // 2, N // 2)).astype(np.float32)
    g = np.repeat(np.repeat(ndimage.gaussian_filter(g, 0.6), 2, 0), 2, 1)[k]
    p.rough[k] = np.clip(p.rough[k] + 0.035 * g, 0.08, 1)
    p.base[k] *= (1 + 0.05 * g)[:, None]


for work in (steel, white, walnut, carried, inlaid, written, rest, hollow):
    work()

# ================================================================ done
pictures = b.pictures()
nodes = dict(body=(mesh.pick(~is_(*moving, *loose_)), np.zeros(3)), bolt=(mesh.pick(is_(*moving)), BOLT), mag=(mesh.pick(is_(*loose_)), MAG))
write(TO, 'carbine', nodes, dict(sight=(0, 0.057, -0.020), muzzle=(0, AXIS, -0.630), eject=(0.018, 0.034, -0.080)), pictures, (92, 93, 87))
