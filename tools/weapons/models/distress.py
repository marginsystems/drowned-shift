"""Distress Call, the signal pistol out of the lifeboat's locker. Its lines and its trigger after "Walther Model SLD" by linx_567, CC BY 4.0. Its idea: on the frame,
in enamel like on an old badge, three in a rowing boat send up a red star. Along the rib the call itself, in dots and dashes.
Everything else is made anew here, so it needs `pip install bpy`. Nothing of the model's pictures is used: they were full of marks."""
import math
import os
import sys
import numpy as np
from scipy import ndimage
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import map_coordinates
import metal
from engrave import Plate, curve, smooth
from finish import Bench
from metal import bar, bent, bend, chart, circle, facing, finished, flat, join, lid, loft, polygon, rect, rod, rounded, solid, sweep, tall, turned, unit
from shop import N, Mesh, lathe, loose, mix, noise, read, relay, scratches, shaded, tone, write

RAW = os.path.join(sys.argv[1], 'weapons/flare-distress-call/scene.gltf')
TO = sys.argv[2]
AXIS = metal.AXIS = 0.028                   # the height of the bore
HINGE, SHELL, HAMMER = np.array([0, -0.002, -0.066]), np.array([0, 0.028, -0.064]), np.array([0, 0.034, 0.027])
PARTS, made = {}, []
number = lambda name: PARTS.setdefault(name, len(PARTS))


def add(name, *meshes):
    m = Mesh.join(*meshes)
    m.part = np.full(len(m.pos), number(name))
    made.append(m)
    return m


def screw(place, way, r, high=0.0008, turn=0.0, soft=0.00035):
    """The head of a screw that looks along `way`."""
    o = join(rod(r, -high, 0.0012, 32, 0, 0), solid([[(-0.02, -0.00055, h), (0.02, -0.00055, h), (0.02, 0.00055, h), (-0.02, 0.00055, h)] for h in (-high - 0.01, -high + 0.0011)]))
    m = finished(o, soft, y=0)
    way = unit(np.asarray(way, float))
    a = unit(np.cross(way, [0, 0, 1.0]) if abs(way[2]) < 0.9 else np.cross(way, [0, 1.0, 0]))
    b_ = np.cross(way, a)
    w = np.array([math.cos(turn) * a + math.sin(turn) * b_, math.cos(turn) * b_ - math.sin(turn) * a, -way])
    m.pos, m.nor = m.pos @ w + np.asarray(place), m.nor @ w
    return facing(m)


# ================================================================ the frame, cast in gunmetal
SIDE = 0.0140
outline = rounded([(-0.0535, 0.0425), (-0.0535, 0.0068), (-0.0746, 0.0068), (-0.0746, -0.0112), (-0.0560, -0.0122), (-0.0160, -0.0122), (0.0100, -0.0122), (0.0345, -0.0122), (0.0360, -0.0060), (0.0432, 0.0030), (0.0430, 0.0200), (0.0385, 0.0330), (0.0290, 0.0398), (0.0120, 0.0425)],
                  [0.001, 0.001, 0.0050, 0.0075, 0.004, 0, 0, 0.001, 0.006, 0.006, 0.012, 0.008, 0.008, 0.01], 7)
frame = join(flat(outline, -SIDE, SIDE), bar(rect(-SIDE, SIDE, -0.02, 0.0425, 0.0078, 9), -0.08, 0.05), tall(rect(-SIDE, SIDE, -0.09, 0.0433, 0.0075, 8), -0.03, 0.05), how='INTERSECT')
shield = [(-0.0535, 0.0232), (-0.0528, 0.0238), (-0.0452, 0.0238), (-0.0444, 0.0232), (-0.0432, 0.0214), (-0.0405, 0.0192), (-0.0360, 0.0168), (-0.0300, 0.0148), (-0.0220, 0.0128), (-0.0120, 0.0110)]
frame = join(frame, solid([polygon(circle(r, 88), z) for z, r in shield]), how='UNION')
frame = join(frame, rod(0.0246, -0.0800, -0.0535, 88), flat(rect(-0.0800, -0.0572, -0.03, 0.03, 0.0001), -0.0088, 0.0088),
             flat(rect(0.0186, 0.06, 0.0250, 0.07, 0.0030), -0.0047, 0.0047),              # where the hammer swings
             rod(0.0017, -0.06, 0.03, 24), rod(0.0060, -0.06, -0.0523, 48),                  # the hole of the pin, and the plate around it
             tall(np.array([(math.cos(a) * 0.0068, math.sin(a) * 0.0068 - 0.0250) for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)]), 0.0419, 0.06))
add('frame', finished(frame, 0.0008))
add('pinplate', turned([(-0.0523, 0.0058), (-0.0529, 0.0056), (-0.0531, 0.0050), (-0.0531, 0.0019), (-0.0527, 0.0015)], 40), turned([(-0.0522, 0.0014), (-0.0526, 0.0010), (-0.0528, 0.0001)], 16))

# The grip: a strap of the same casting, and a scale of wood on each side.
LINE = np.array([(-0.0122, -0.0165, 0.0338, 0.0140), (-0.0180, -0.0156, 0.0322, 0.0146), (-0.0260, -0.0136, 0.0316, 0.0153), (-0.0340, -0.0116, 0.0332, 0.0158), (-0.0500, -0.0086, 0.0375, 0.0160), (-0.0660, -0.0054, 0.0407, 0.0157), (-0.0820, -0.0023, 0.0440, 0.0154), (-0.0935, 0.0002, 0.0466, 0.0158)])[::-1]
front, back, wide = (PchipInterpolator(LINE[:, 0], LINE[:, i]) for i in (1, 2, 3))
tilt = lambda y: 0.21 * smooth(-0.0350, -0.0900, y)


def around(y, out=0.0, n=2.7, many=56):
    """A section of the grip, as points in space."""
    a = np.linspace(0, 2 * math.pi, many, endpoint=False)
    c, s = np.cos(a), np.sin(a)
    r = (np.abs(c) ** n + np.abs(s) ** n) ** (-1 / n)
    z0, d = float(front(y) + back(y)) / 2, float(back(y) - front(y)) / 2
    z = z0 + (d + out) * r * s
    return np.stack([(float(wide(y)) + out) * r * c, y - float(tilt(y)) * (z - z0), z], 1)


rings = [around(y, o) for y, o in ((-0.0126, -0.0032), (-0.0127, -0.0014), (-0.0134, -0.0004), (-0.0146, 0.0), *((y, 0.0) for y in np.linspace(-0.0200, -0.0890, 16)))]
scales = loft(rings)
add('scale-left', scales.pick(scales.pos.mean(1)[:, 0] < 0))
add('scale-right', scales.pick(scales.pos.mean(1)[:, 0] >= 0))
ys = np.linspace(-0.0100, -0.0900, 22)
strap = np.vstack([[(float(front(y)) - 0.0004, y + float(tilt(y)) * float(back(y) - front(y)) / 2) for y in ys], [(float(back(y)) + 0.0004, y - float(tilt(y)) * float(back(y) - front(y)) / 2) for y in ys[::-1]]])
add('strap', finished(flat(strap, -0.0046, 0.0046), 0.0008, round_=False))
cap = solid([around(-0.0888, 0.0004), around(-0.0893, 0.0010), around(-0.0925, 0.0012), around(-0.0938, 0.0004), around(-0.0943, -0.0025)])
add('cap', finished(cap, 0.0003, round_=False))
low = around(-0.0943)[:, 1].min()
stud = lathe([(-0.0020, 0.0040), (0.0012, 0.0040), (0.0018, 0.0032), (0.0024, 0.0024), (0.0052, 0.0024), (0.0060, 0.0016), (0.0061, 0.0001)], 28, (0, 0, 0.02, 0.01), crease=40)
down = np.array([[1.0, 0, 0], [0, 0, 1], [0, -1, 0]])
stud.pos, stud.nor = stud.pos @ down + np.array([0, low + 0.0010, 0.0300]), stud.nor @ down
add('ring', facing(stud), sweep(np.array([(0.0078 * math.sin(a), low - 0.0118 + 0.0085 * math.cos(a), 0.0300 + 0.0024 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 45)]), 0.0014, 12, up=(0, 0, 1))[0])
for s in (-1, 1):
    x = float(around(-0.0540)[:, 0].max()) - 0.0004
    add('bush', finished(join(rod(0.0062, -0.0008, 0.0010, 40, 0, 0), rod(0.0040, -0.002, -0.0002, 40, 0, 0)), 0.0003, y=0))
    m, w = made[-1], np.array([[0, 0, 1.0], [0, 1, 0], [-s, 0, 0]])
    m.pos, m.nor = m.pos @ w + np.array([s * x, -0.0540, 0.0145]), m.nor @ w
    m.pos, m.nor, m.uv = (getattr(facing(m), q) for q in ('pos', 'nor', 'uv'))
    add('screws', screw((s * x, -0.0540, 0.0145), (s, 0, 0), 0.0037, 0.0003, turn=0.5 + s))

box = lambda n: lambda far, a: 0.0052 * (np.abs(np.cos(a)) ** n + np.abs(np.sin(a)) ** n) ** (-1 / n) + 0 * far
guard, _ = sweep(bent([(0, -0.0110, -0.0500), (0, -0.0140, -0.0640), (0, -0.0230, -0.0755), (0, -0.0420, -0.0700), (0, -0.0428, -0.0260), (0, -0.0250, -0.0100)], 0.0125, arc=12), box(5), 20, up=(1, 0, 0), wide=0.30)
add('guard', guard)
# The spur below the guard: with it the barrel is let go, as on the pistol this one comes from.
t = np.linspace(0, 1, 14)
spur, P = sweep(np.stack([0 * t, -0.0420 - 0.0165 * t, -0.0520 - 0.0100 * t], 1), lambda far, a: (0.0040 - 0.0010 * t[:, None]) * np.sqrt(np.clip((1.02 - t[:, None]) / 0.16, 0.02, 1)) * (np.abs(np.cos(a)) ** 3 + np.abs(np.sin(a)) ** 3) ** (-1 / 3), 20, up=(1, 0, 0), wide=0.62)
add('guard', spur)

raw = loose(next(m for m in read(RAW).values() if len(m.pos) > 5000))
trigger = raw.pick(raw.part == 20)
q = trigger.pos.reshape(-1, 3)
mid = (q.min(0) + q.max(0)) / 2
v = trigger.pos - mid                                                   # there the muzzle looks along +z
trigger.pos = np.stack([-v[..., 0] * 1.05, v[..., 1] - 0.0180, -v[..., 2] - 0.0440], -1)
trigger.nor = unit(np.stack([-trigger.nor[..., 0] / 1.05, trigger.nor[..., 1], -trigger.nor[..., 2]], -1))
add('trigger', chart(facing(trigger), round_=False))

# The lever on top that holds the barrel shut, with its screw.
arm = rounded([(0.0036, -0.0290), (0.0032, -0.0120), (0.0034, -0.0060), (0.0058, -0.0010), (0.0056, 0.0098), (-0.0056, 0.0098), (-0.0058, -0.0010), (-0.0034, -0.0060), (-0.0032, -0.0120), (-0.0036, -0.0290)], [0, 0.006, 0.006, 0.004, 0.003, 0.003, 0.004, 0.006, 0.006, 0], 6)
disc = np.array([(math.cos(a) * 0.0064, math.sin(a) * 0.0064 - 0.0250) for a in np.linspace(0, 2 * math.pi, 48, endpoint=False)])
lever = join(tall(disc, 0.0412, 0.0452), tall(arm, 0.0418, 0.0446), solid([[(-0.0056, 0.0430, z), (0.0056, 0.0430, z), (0.0056, h, z), (-0.0056, h, z)] for z, h in ((-0.0010, 0.0442), (0.0040, 0.0462), (0.0094, 0.0466), (0.0097, 0.0440))]), how='UNION')
lever = join(lever, *[bar(rect(-0.01, 0.01, 0.0455, 0.06, 0.0001), z, z + 0.0008) for z in np.arange(0.0030, 0.0090, 0.0015)])
add('lever', finished(lever, 0.0004, round_=False))
add('screws', screw((0, 0.0452, -0.0250), (0, 1, 0), 0.0038, 0.0004, turn=0.7), *[screw((s * SIDE, HINGE[1], HINGE[2]), (s, 0, 0), 0.0058, 0.0008, turn=0.35 * s + 0.2) for s in (-1, 1)],
    *[screw((s * SIDE, 0.0330, 0.0270), (s, 0, 0), 0.0030, 0.0005, turn=1.1 * s) for s in (-1, 1)])

# ================================================================ the barrel, and what hangs on it
add('barrel', turned([(-0.0545, 0.0179), (-0.0545, 0.0233), (-0.0550, 0.0240), (-0.0715, 0.0240), (-0.0722, 0.0236), (-0.0730, 0.0224), (-0.0738, 0.0222), (-0.1062, 0.0222), (-0.1064, 0.0219), (-0.1072, 0.0219), (-0.1074, 0.0222), (-0.1545, 0.0222), (-0.1552, 0.0219), (-0.1588, 0.0205), (-0.1596, 0.0203), (-0.2030, 0.0201), (-0.2036, 0.0205), (-0.2042, 0.0224), (-0.2050, 0.0231),
                      (-0.2095, 0.0231), (-0.2098, 0.0228), (-0.2106, 0.0228), (-0.2109, 0.0231), (-0.2154, 0.0231), (-0.2164, 0.0224), (-0.2170, 0.0206), (-0.2170, 0.0174), (-0.2163, 0.0165)], 88, crease=32))
add('bore', turned([(-0.2163, 0.0165), (-0.2140, 0.0160), (-0.1275, 0.0160), (-0.1262, 0.0168), (-0.0563, 0.0168), (-0.0563, 0.0179), (-0.0545, 0.0179)], 64, crease=32))
keel = lambda z, w, y: np.c_[rect(-w, w, y, 0.0120, 0.55 * w, 5), np.full(20, z)]
lug = join(flat(circle(0.0084, 56, HINGE[2], HINGE[1]), -0.0083, 0.0083), flat(rect(-0.0744, -0.0580, -0.0020, 0.0100, 0.0001), -0.0083, 0.0083), how='UNION')
lug = join(lug, solid([keel(z, w, y) for z, w, y in ((-0.0700, 0.0083, 0.0004), (-0.1000, 0.0076, 0.0014), (-0.1400, 0.0054, 0.0034), (-0.1540, 0.0040, 0.0052), (-0.1575, 0.0020, 0.0088))]), how='UNION')
add('lug', finished(join(lug, rod(0.0200, -0.18, -0.05, 64)), 0.0006, round_=False))
rib = join(bar(rounded([(-0.0062, 0.0470), (-0.0050, 0.0508), (-0.0050, 0.0532), (0.0050, 0.0532), (0.0050, 0.0508), (0.0062, 0.0470)], [0, 0.002, 0.0006, 0.0006, 0.002, 0]), -0.2044, -0.0716),
           bar(rect(-0.0080, 0.0080, 0.0480, 0.0595, 0.0014), -0.0712, -0.0630), how='UNION')
rib = join(rib, bar(np.vstack([[(0.0021, 0.07), (-0.0021, 0.07)], [(0.0021 * math.cos(a), 0.0562 + 0.0021 * math.sin(a)) for a in np.linspace(math.pi, 2 * math.pi, 14)]]), -0.09, -0.05), solid([[(-0.01, y0, z), (0.01, y0, z), (0.01, 0.07, z), (-0.01, 0.07, z)] for z, y0 in ((-0.0722, 0.0532), (-0.0690, 0.0600))]))
add('rib', finished(rib, 0.0004, round_=False))
post = flat(rounded([(-0.2140, 0.0490), (-0.1930, 0.0490), (-0.1935, 0.0536), (-0.1985, 0.0560), (-0.2000, 0.0595), (-0.2026, 0.0595), (-0.2060, 0.0560), (-0.2136, 0.0515)], [0, 0, 0.001, 0.006, 0.0004, 0.0008, 0.010, 0.002], 6), -0.0015, 0.0015)
add('post', finished(post, 0.0003, round_=False))
hook = np.array([(0.0205 * math.sin(a), AXIS - 0.0205 * math.cos(a)) for a in np.linspace(-0.30, 0.30, 12)])
hook = np.vstack([hook, [(0.0171 * math.sin(a), AXIS - 0.0171 * math.cos(a)) for a in np.linspace(0.30, -0.30, 12)]])
add('hook', finished(bar(hook, -0.0580, -0.0541), 0.0002, round_=False))

# ================================================================ the cartridge, and the hammer
add('case', turned([(-0.0540, 0.0001), (-0.0540, 0.0026), (-0.0536, 0.0034), (-0.0536, 0.0037), (-0.0541, 0.0039), (-0.0541, 0.0043), (-0.0535, 0.0046), (-0.0535, 0.0170), (-0.0539, 0.0175), (-0.0554, 0.0175), (-0.0558, 0.0170), (-0.0561, 0.0161), (-0.0600, 0.0161), (-0.0604, 0.0163), (-0.0616, 0.0163), (-0.0620, 0.0161), (-0.0716, 0.0161), (-0.0722, 0.0158)], 72, crease=32))
add('hull', turned([(-0.0720, 0.0159), (-0.1208, 0.0159), (-0.1224, 0.0156), (-0.1234, 0.0146), (-0.1235, 0.0135), (-0.1228, 0.0126), (-0.1212, 0.0122), (-0.1210, 0.0118), (-0.1210, 0.0001)], 56, crease=45))
hammer = join(flat(rounded([(0.0192, 0.0262), (0.0190, 0.0400), (0.0212, 0.0446), (0.0300, 0.0484), (0.0392, 0.0530), (0.0426, 0.0520), (0.0408, 0.0484), (0.0352, 0.0446), (0.0336, 0.0380), (0.0338, 0.0262)], [0.002, 0.004, 0.004, 0.008, 0.0016, 0.0014, 0.004, 0.006, 0.006, 0.003], 6), -0.0043, 0.0043),
              solid([[(-w, y - 0.0016, z), (w, y - 0.0016, z), (w, y, z), (-w, y, z)] for z, y, w in ((0.0290, 0.0484, 0.0043), (0.0330, 0.0503, 0.0058), (0.0400, 0.0537, 0.0060), (0.0422, 0.0532, 0.0050))]), how='UNION')
add('hammer', finished(hammer, 0.0004, round_=False))

for name in PARTS:
    print(f'  {name:12s}', sum(len(m.pos) for m in made if m.part[0] == number(name)), 'triangles')
mesh = Mesh.join(*made)
print('  altogether', len(mesh.pos))
names = np.array(sorted(PARTS, key=PARTS.get))
is_ = lambda *n: np.isin(mesh.part, [PARTS[q] for q in n])
if '--shape' in sys.argv:
    np.savez(TO, pos=mesh.pos, nor=mesh.nor, uv=mesh.uv, part=mesh.part, names=names)
    sys.exit()


# ================================================================ what is drawn on it
ball = lambda x, y, r, n=36: np.stack([x + r * np.cos(np.linspace(0, 2 * math.pi, n)), y + r * np.sin(np.linspace(0, 2 * math.pi, n))], 1)
SKY = [(-31, -15.5), (25, -15.5), (31, -8.5), (30.5, 5), (22, 13.6), (-31, 13.6)]


def badge():
    """The left side of the frame, the muzzle to the left. Cells of enamel between walls of metal: night, sea, and a star that three in a boat have sent up.
    What each dot is made of lies in p.cells: 1 sky, 2 sea, 3 red, 4 silver, 5 bronze."""
    p = Plate(68, 36, 28)
    p.cells = np.zeros((p.h, p.w), np.uint8)
    X, Y = np.meshgrid((np.arange(p.w) + 0.5) / p.fine - p.wide / 2, p.tall / 2 - (np.arange(p.h) + 0.5) / p.fine)
    field_ = p.mask(rounded(SKY, [3, 3, 4, 4, 5, 3], 9))
    p.sink(field_, 0.55, 0.35)
    p.cells[field_ > 0.5] = 1
    inner = ndimage.distance_transform_edt(field_ > 0.5) / p.fine
    r = np.random.default_rng(12)
    ground = float(p.high.min())

    def lay(polygon_, what, base, dome=0.0, round_=1.0):
        m = polygon_ if isinstance(polygon_, np.ndarray) and polygon_.shape == p.high.shape else p.mask(polygon_)
        d = np.clip(ndimage.distance_transform_edt(m > 0.5) / p.fine / round_, 0, 1)
        on_ = (m > 0.5) & (field_ > 0.5)
        p.high = np.where(on_, ground + base + dome * np.sqrt(1 - (1 - d) ** 2), p.high).astype(np.float32)
        p.cells[on_] = what

    def wire(points, w, what=4, base=0.22, ends=0.35):
        """A thin wall of metal along a line, thinner towards its ends."""
        c = curve(np.asarray(points, float), 220) if len(points) > 2 else np.linspace(points[0], points[1], 220)
        way = np.gradient(c, axis=0)
        n = np.stack([-way[:, 1], way[:, 0]], 1) / np.maximum(np.hypot(*way.T), 1e-6)[:, None]
        t = np.linspace(0, 1, 220)
        half = w / 2 * (ends + (1 - ends) * np.sin(np.clip(t, 0.0, 1) * math.pi) ** 0.5)
        lay(np.vstack([c + n * half[:, None], (c - n * half[:, None])[::-1]]), what, base, 0.10, w / 2)

    # The sea: three swells, one behind the other.
    lines = [lambda x: -4.6 + 1.5 * np.sin((x + 9) / 9.5) + 0.5 * np.sin(x / 3.7), lambda x: -8.2 + 1.7 * np.sin((x - 4) / 8.0) + 0.4 * np.sin(x / 3.1 + 1), lambda x: -12.0 + 1.4 * np.sin((x + 17) / 7.2)]
    xs = np.linspace(-33, 33, 260)
    for i, f in enumerate(lines):
        lay(np.vstack([np.stack([xs, f(xs)], 1), [(33, -20), (-33, -20)]]), 2, 0.02 + 0.05 * i)
        wire(np.stack([xs, f(xs)], 1)[::6], 0.62, 4, 0.24 + 0.03 * i, 1.0)
        for k in range(7):                                                       # short lines where the light lies on the water
            x = -28 + 8.6 * k + r.normal(0, 1.2)
            q = np.linspace(x, x + 3.5 + 2.5 * r.random(), 12)
            wire(np.stack([q, f(q) - 1.55 - 0.7 * r.random()], 1), 0.34, 4, 0.14)
    # The star, eight long rays and eight short ones, not one like the other, and its fire.
    cx, cy = 13.0, 5.4
    a = np.linspace(0, 2 * math.pi, 17)[:-1] + 0.12
    for i, q in enumerate(a):
        l0, l1 = 4.3, (9.4 if i % 4 == 0 else 7.6 if i % 2 == 0 else 6.0) + r.normal(0, 0.25)
        wire([(cx + l0 * math.cos(q), cy + l0 * math.sin(q)), (cx + l1 * math.cos(q), cy + l1 * math.sin(q))], 0.62 if i % 2 == 0 else 0.44, 4, 0.20, 0.5)
    tips = np.linspace(0, 2 * math.pi, 33)[:-1] + 0.12
    burst = np.stack([cx + np.where(np.arange(32) % 2 == 0, 5.2, 3.0) * np.cos(tips), cy + np.where(np.arange(32) % 2 == 0, 5.2, 3.0) * np.sin(tips)], 1)
    lay(p.mask(np.stack([cx + np.where(np.arange(32) % 2 == 0, 5.8, 3.5) * np.cos(tips), cy + np.where(np.arange(32) % 2 == 0, 5.8, 3.5) * np.sin(tips)], 1)), 5, 0.24, 0.06, 0.4)
    lay(burst, 3, 0.16, 0.16, 1.6)
    lay(ball(cx, cy, 1.25), 4, 0.36, 0.14, 1.2)
    # Its way up, in dots that come closer together the slower it gets.
    way = curve(np.array([(-9.8, 6.6), (-5.2, 10.4), (1.0, 11.0), (7.2, 8.4)]), 200)
    for t_ in (0.02, 0.17, 0.31, 0.44, 0.56, 0.67, 0.77, 0.86, 0.94):
        lay(ball(*way[int(t_ * 199)], 0.42), 5, 0.22, 0.12, 0.4)
    for x, y, q in ((9.5, -2.2, 0.36), (14.5, -2.9, 0.42), (17.6, -1.6, 0.32), (11.8, -3.6, 0.30), (20.6, 0.6, 0.3)):       # sparks that fall
        lay(ball(x, y, q), 3, 0.2, 0.12, 0.3)
    for f, dx, l in ((1, 13.6, 5.2), (1, 7.8, 2.6), (2, 12.4, 6.0), (2, 19.6, 3.0), (0, 13.0, 3.2)):                                 # and lie red on the sea
        q = np.linspace(dx - l / 2, dx + l / 2, 12)
        wire(np.stack([q, lines[f](q) - 1.05], 1), 0.62, 3, 0.16)
    for x, y, q in ((-26.5, 9.8, 0.34), (-20.4, 11.6, 0.24), (-15.4, 9.2, 0.26), (-27.6, 3.6, 0.24), (24.6, 9.6, 0.28), (27.4, 1.6, 0.3), (-3.8, 5.0, 0.22), (2.2, 3.4, 0.26), (22.8, -1.2, 0.2)):
        lay(ball(x, y, q), 4, 0.18, 0.1, 0.2)
    # The boat, built of planks, its bow up on the swell.
    lean = math.radians(-7)
    put = lambda q: np.asarray(q, float) @ np.array([[math.cos(lean), math.sin(lean)], [-math.sin(lean), math.cos(lean)]]) + np.array([-12.6, -3.2])
    sheer = curve(np.array([(-12.6, 4.4), (-8.5, 2.2), (-2.5, 0.9), (4.0, 1.0), (9.0, 2.3), (12.4, 4.6)]), 60)
    keel_ = curve(np.array([(12.4, 4.6), (10.9, 0.6), (7.4, -2.6), (0.0, -3.9), (-7.4, -2.8), (-11.0, 0.5), (-12.6, 4.4)]), 80)
    # Those who sit in it: two at the oars, one stands and holds the pistol up.
    for x, h, w in ((-3.6, 3.2, 1.6), (4.6, 3.3, 1.6)):
        lay(put([(x - w, 0.6), (x - w * 0.85, h - 0.6), (x - 0.5, h + 0.3), (x + 0.5, h + 0.3), (x + w * 0.85, h - 0.6), (x + w, 0.6)]), 5, 0.26, 0.20, 0.9)
        lay(ball(*put([(x - 0.1, h + 1.45)])[0], 1.02), 5, 0.28, 0.26, 0.9)
        lay(put([(x - 1.25, h + 1.75), (x + 1.25, h + 1.75), (x + 0.75, h + 2.75), (x - 0.75, h + 2.75)]), 5, 0.44, 0.10, 0.4)       # a sou'wester
    lay(put([(-0.9, 0.6), (-0.8, 5.4), (-0.3, 6.1), (0.9, 6.1), (1.5, 5.3), (1.5, 0.6)]), 5, 0.30, 0.22, 0.9)
    lay(ball(*put([(0.35, 7.2)])[0], 1.05), 5, 0.32, 0.26, 0.9)
    lay(put([(-0.95, 7.5), (1.6, 7.5), (1.1, 8.5), (-0.4, 8.5)]), 5, 0.46, 0.10, 0.4)
    wire(put([(0.0, 5.3), (1.3, 6.8), (2.3, 9.1)]), 0.95, 5, 0.50, 0.9)
    wire(put([(1.95, 8.8), (2.9, 10.2)]), 0.66, 4, 0.54, 0.9)
    lay(np.vstack([put(sheer), put(keel_)]), 5, 0.30, 0.22, 1.4)
    hull = p.mask(np.vstack([put(sheer), put(keel_)])) > 0.5
    for f in (0.30, 0.58, 0.82):                                                 # the planks
        q = put(np.stack([np.interp(np.linspace(0, 1, 60), np.linspace(0, 1, 60), sheer[:, 0]) * (1 - 0.10 * f), sheer[:, 1] * (1 - f) + (-3.9 + 0.036 * sheer[:, 0] ** 2) * f], 1))
        s = p.mask(np.vstack([q + [0, 0.13], (q - [0, 0.13])[::-1]])) * hull
        p.high -= (0.20 * s).astype(np.float32)
    wire(put(sheer[::4] + [0, 0.15]), 0.75, 5, 0.52, 0.9)
    for x in (-3.0, 5.2):                                                        # and the oars
        wire(put([(x, 2.6), (x - 3.2, -1.2), (x - 5.6, -4.8)]), 0.50, 4, 0.56, 0.9)
        lay(put([(x - 5.0, -4.0), (x - 5.9, -3.6), (x - 7.6, -6.6), (x - 6.7, -7.2)]), 4, 0.50, 0.08, 0.4)
    line = ndimage.gaussian_filter((inner < 0.72).astype(np.float32), 0.6)       # a wall of bronze runs round it all
    p.high = np.maximum(p.high, (ground + 0.40 * smooth(0.3, 0.7, line)) * (field_ > 0.5) + p.high * (field_ < 0.5)).astype(np.float32)
    p.cells[(line > 0.5) & (field_ > 0.5)] = 5
    p.high = ndimage.gaussian_filter(p.high, 0.7)
    p.inside = field_ > 0.5
    return p


def proof(p):
    """The badge in its colours, on the drawing board."""
    from PIL import Image
    c = np.array([(0.34, 0.25, 0.13), (0.03, 0.06, 0.10), (0.05, 0.17, 0.17), (0.62, 0.07, 0.04), (0.78, 0.77, 0.72), (0.66, 0.48, 0.22)])[p.cells]
    gy, gx = np.gradient(p.high * p.fine)
    n = np.stack([-gx, gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    l = np.array([-0.45, 0.6, 0.66])
    return Image.fromarray((np.clip(c * (0.25 + 0.9 * np.clip(n @ (l / np.linalg.norm(l)), 0, 1))[..., None] + 0.5 * np.clip(n @ unit(l + [0, 0, 1]), 0, 1)[..., None] ** 40, 0, 1) * 255).astype(np.uint8))


if '--draw' in sys.argv:
    proof(badge()).save(f'{TO}-badge.png')
    sys.exit()

# ================================================================ the sheet, and the shade in the corners
WEIGHT = {'frame': 1.25, 'pinplate': 1.0, 'scale': 0.75, 'strap': 0.7, 'cap': 0.5, 'ring': 0.5, 'bush': 0.7, 'screws': 1.3, 'guard': 0.75, 'trigger': 0.9, 'lever': 1.7, 'barrel': 1.25, 'bore': 0.55, 'lug': 0.7, 'rib': 1.6, 'post': 1.6, 'hook': 0.9, 'case': 1.35, 'hull': 1.1, 'hammer': 1.5}


def weight(m):
    n = names[m.part]
    w = np.array([WEIGHT[q.split('-')[0]] for q in names])[m.part]
    c = m.pos.mean(1)
    f = unit(np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0]))
    w = np.where((n == 'frame') & (f[:, 0] < -0.9) & (c[:, 0] < -0.0130), 1.75, w)       # the badge
    w = np.where((n == 'frame') & ((np.abs(c[:, 0]) < 0.0089) & (c[:, 2] < -0.0540) | (f[:, 1] < -0.8)), 0.5, w)
    return np.where((n == 'barrel') & (c[:, 1] < 0.0120), 0.8, w)


mesh, sheet, p = relay([(mesh, None)], weight)
sheet.part = sheet.part.astype(np.int16)
part = sheet.part
X, Y, Z = (sheet.pos[..., i] for i in range(3))
on = lambda *n: np.isin(part, [PARTS[q] for q in n])
TUBE, ROUND = ('barrel', 'bore', 'lug', 'rib', 'post', 'hook'), ('case', 'hull')
body = ~is_(*TUBE, *ROUND, 'hammer')
for with_, for_ in ((body | is_('hammer'), ~on(*TUBE, *ROUND)), (is_(*TUBE), on(*TUBE)), (is_(*ROUND), on(*ROUND))):
    p.shade = np.where(for_, shaded(mesh.pick(with_), reach=0.018), p.shade)
print('  shade baked')
wood = sheet.on & on('scale-left', 'scale-right')
bronze_ = sheet.on & on('frame', 'strap', 'cap', 'guard', 'bush')
paper = sheet.on & on('hull')
metal_ = sheet.on & ~wood & ~paper
p.metal = metal_.astype(np.float32)
b = Bench(sheet, p)
r_ = np.hypot(X, Y - AXIS)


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


def at(plate, a, c, *pictures):
    """Pictures of the size of a plate, looked up at a, c in millimetres from its middle. A plate is finer than the sheet: smoothed first, or thin lines come out dotted."""
    q = plate.px(np.stack([a, c], -1))
    return [map_coordinates(ndimage.gaussian_filter(np.asarray(s, np.float32), 0.042 * plate.fine), [q[:, 1] - 0.5, q[:, 0] - 0.5], order=1, cval=0) for s in pictures]


chance = lambda k: (b.broad[k], b.middle[k], b.small[k])
b.inside |= on('bore', 'hook', 'pinplate') | on('frame') & ((np.abs(X) < 0.0050) & (Z > 0.0180) & (Y > 0.024) & (np.abs(sheet.nor[..., 0]) > 0.6) | (Z < -0.0530) & (sheet.nor[..., 2] < -0.7) | (np.abs(X) < 0.0090) & (Z < -0.0560) | (np.abs(X) < 0.0050) & (Z > 0.0180) & (Y > 0.0240) & (Y < 0.0264))
b.wear(metal_ & ~on('bore', 'pinplate', 'hook', 'case'), mesh)
part_way = smooth(-0.55, 0.65, 0.9 * b.middle + 0.7 * b.broad)
b.fine *= 0.90 + 0.80 * part_way
b.edge *= 0.84 + 0.80 * part_way
del part_way
k = on(*ROUND)
p.shade[k] = 0.5 + 0.5 * p.shade[k]
print('  worn edges found')


# ================================================================ gunmetal, that turns brown and green where nobody rubs it
def gunmetal():
    k = bronze_
    wide_, mid, fine = chance(k)
    x, y, z = X[k], Y[k], Z[k]
    c = mix(tone('#80592a'), tone('#684824'), smooth(-0.7, 0.8, wide_ + 0.3 * mid)[:, None]) * (1 + 0.05 * mid + 0.05 * fine)[:, None]
    p.base[k], p.rough[k], p.metal[k] = c, 0.29 + 0.035 * mid + 0.035 * fine, 1.0
    # The skin of the casting, never quite even.
    b.high[k] += 5e-6 * fine + 7e-6 * noise(sheet.pos[k], 0.0011, 2, 31)
    deep = np.clip(1.15 - 1.15 * p.shade[k], 0, 1)
    paint(k, np.clip(0.10 + 1.4 * deep + 0.14 * mid, 0, 1) * 0.75, tone('#2a1f13'), 0.50, 0.9)
    green = smooth(0.62, 1.05, 0.85 * deep + 0.45 * wide_ + 0.40 * mid + 0.25 * b.speck[k] + 0.18)
    paint(k, green * 0.62, mix(tone('#3f5f50'), tone('#547a68'), smooth(-0.5, 0.8, fine)[:, None]), 0.86, 0.12)
    b.high[k] += green * 1.2e-5
    hand = np.clip(0.9 * on('guard')[k] + 0.8 * on('strap')[k] + 0.6 * on('cap', 'bush')[k] + smooth(0.020, 0.040, z) * (y > 0) * 0.9 + 0.45 * smooth(0.034, 0.042, y) + 0.35 * smooth(0.0205, 0.0235, r_[k]) * (z < -0.044), 0, 1) * ~b.inside[k]
    rubs = 0.22 * mid + 0.35 * fine + 0.45 * b.speck[k] + 0.30 * b.along[k]
    paint(k, smooth(0.25, 1.15, hand + 0.40 * rubs) * 0.55, tone('#9c7437') * (1 + 0.07 * fine)[:, None], 0.24, 1.0)
    edge = smooth(0.12, 0.85, b.edge[k] + 0.20 * rubs) * ~b.inside[k]
    paint(k, edge * 0.75, tone('#b58d4e'), 0.30, 1.0)
    paint(k, smooth(0.40, 0.62, b.fine[k] * 0.95 + 0.14 * mid + 0.14 * fine), tone('#dcb673') * (1 + 0.10 * fine)[:, None], 0.24 + 0.05 * fine, 1.0)
    paint(k, b.hair[k] * 0.45, tone('#c39c5d'), 0.36)
    b.high[k] -= b.hair[k] * 0.8e-5
    # What burns blows back a little each time.
    paint(k, 0.70 * smooth(-0.0445, -0.0530, z) * smooth(0.0150, 0.0225, r_[k]) * (y > 0.005) * np.clip(0.55 + 0.6 * mid, 0, 1), tone('#17130f'), 0.66, 0.5)
    k = on('frame') & ((Z < -0.0530) & (sheet.nor[..., 2] < -0.7) | (np.abs(X) < 0.0050) & (Z > 0.0180) & (Y > 0.0240))
    paint(k, 0.62, tone('#1b1611'), 0.62, 0.6)


# ================================================================ steel
def steel():
    hands = 0.8 * on('trigger') + 0.70 * on('lever', 'hammer') + 0.2 * on('screws') + 0.35 * on('ring')
    spray = 0.30 * on('barrel') * smooth(-0.15, -0.21, Z) + 0.28 * on('post') + 0.25 * on('ring', 'lug')
    b.blued(metal_ & ~bronze_ & ~on('bore', 'case', 'pinplate', 'hook'), hands.astype(np.float32), 0, spray.astype(np.float32), keep=0, base=('#49525c', '#4f4c49'))
    b.white(on('bore', 'pinplate', 'hook'), 0.26)
    k = on('bore')
    ring = noise(np.stack([np.arctan2(X[k], Y[k] - AXIS) * 0.001, Z[k] * 9, 0 * X[k]], -1), 0.0035, 3, 17)
    paint(k, 0.55 + 0.25 * ring, tone('#3b3733'), 0.42, 0.9)
    paint(k, smooth(-0.0600, -0.0900, Z[k]) * smooth(-0.2140, -0.1800, Z[k]) * 0.95, tone('#0a0908'), 0.85, 0.1)
    paint(k, 0.55 * smooth(-0.1950, -0.2140, Z[k]), tone('#1c1714'), 0.72, 0.3)
    paint(on('hook'), 0.35, tone('#24201c'), 0.5)
    k = on('pinplate')
    paint(k, 0.45 + 0.4 * b.middle[k], tone('#231f1b'), 0.55)
    # The tube was turned, and it burnt blue and straw where it gets hot.
    k = on('barrel')
    b.high[k] += 1.2e-6 * np.sin(Z[k] * 2 * math.pi / 0.00042 + 2 * b.middle[k])
    m = k & (Z < -0.2040)
    paint(m, 0.45 * smooth(-0.2040, -0.2120, Z[m]) * np.clip(0.6 + 0.6 * b.middle[m], 0, 1), mix(tone('#6a5a86'), tone('#8d7446'), smooth(-0.2060, -0.2150, Z[m])[:, None]), 0.30, 1.0)
    paint(m, 0.75 * smooth(0.0205, 0.0175, r_[m]) + 0.35 * smooth(-0.2150, -0.2170, Z[m]), tone('#15120f'), 0.70, 0.4)
    # Fine lines on what stands behind the sight, against the light.
    m = on('rib') & (sheet.nor[..., 2] > 0.7) & (Y > 0.0530)
    b.high[m] -= 0.9e-4 * smooth(0.1, 0.9, np.cos(Y[m] * 2 * math.pi / 0.00080))
    paint(m, 0.6, tone('#17181a'), 0.60)
    dot = smooth(0.80, 0.68, np.hypot(np.abs(X[m]) - 0.0049, Y[m] - 0.0567) * 1000) * (Z[m] > -0.0640)
    b.high[m] -= 1.2e-4 * dot
    paint(m, dot, tone('#d6d0bd'), 0.5, 0.0)
    m = on('post') & (sheet.nor[..., 2] > 0.3) & (Y > 0.0568)
    paint(m, 0.95, tone('#b3260f'), 0.45, 0.0)
    # The spur of the hammer, cut crosswise for a wet thumb.
    m = on('hammer') & (sheet.nor[..., 1] > 0.6) & (Z > 0.0315)
    d = np.minimum(np.abs(((X[m] + Z[m]) / 0.00125) % 1 - 0.5), np.abs(((X[m] - Z[m]) / 0.00125) % 1 - 0.5)) * 2
    b.high[m] -= 1.7e-4 * smooth(0.45, 0.0, d)
    paint(m, smooth(0.5, 0.1, d) * 0.7, tone('#12100e'), 0.7, 0.4)


# ================================================================ red lead and white, as on everything that has to be found again
BANDS = (-0.1140, -0.1305, -0.1470)          # where the brass rings of an overhauled one sit: each takes the place of a white band


def painted():
    k = on('barrel') & (Z > -0.2036) & (Z < -0.1068)
    red = full(k, smooth(-0.1066, -0.1074, Z[k]) * smooth(-0.2036, -0.2028, Z[k]))
    white_ = sum(full(k, smooth(0.0042, 0.0038, np.abs(Z[k] - z0))) for z0 in BANDS)
    # It goes first along the top and the sides, where the locker, the sleeve and the thwart rub.
    flakes = 0.55 * b.middle + 0.40 * b.small + 0.30 * b.broad + 0.35 * b.speck
    rubbed = full(k, 0.38 * smooth(-0.4, 0.95, (Y[k] - AXIS) / 0.0222) + 0.30 * smooth(0.0216, 0.0223, r_[k]) + 0.42 * smooth(-0.1930, -0.2030, Z[k]))
    stays = smooth(0.10, -0.02, flakes + rubbed - 0.70 + 0.75 * b.edge) * (1 - 0.9 * smooth(0.2, 0.6, b.hair))
    coat = ndimage.gaussian_filter(red * stays, 0.8)
    wide_, mid, fine = chance(k)
    c = tone('#8e1d10') * (1 + 0.16 * wide_ + 0.10 * mid)[:, None]
    c = mix(c, tone('#b9b09a') * (1 + 0.06 * mid)[:, None], white_[k][:, None])
    # Under the red there is an older red, and under that the lead.
    under = smooth(0.18, 0.42, coat[k]) * smooth(0.86, 0.55, coat[k])
    paint(k, smooth(0.35, 0.60, coat[k]), c, 0.46 + 0.07 * mid + 0.05 * fine, 0.0)
    paint(k, under * 0.8, tone('#7a3a1c'), 0.75, 0.0)
    b.high[k] += coat[k] * 5.5e-5
    # Salt has dulled it, soot has run back from the muzzle, and dirt lies along each band.
    paint(k, coat[k] * smooth(0.1, 0.9, wide_ + 0.5 * mid) * 0.22, tone('#b98d78'), 0.72)
    paint(k, 0.60 * smooth(-0.1880, -0.2036, Z[k] + 0.004 * mid), tone('#1c1310'), 0.70)
    for z0 in BANDS:
        d = np.abs(np.abs(Z[k] - z0) - 0.0040) * 1000
        paint(k, coat[k] * smooth(0.5, 0.1, d) * 0.45, tone('#2a120c'), 0.6)
    paint(k, np.clip(1 - p.shade[k], 0, 1) * 0.8, tone('#1c0f0b'), 0.7)
    rust = smooth(0.35, 0.8, 1 - coat[k]) * smooth(0.15, 0.7, 0.6 * mid + 0.5 * b.speck[k] + 0.3 * wide_)
    paint(k, rust * red[k] * 0.75, mix(tone('#4b2413'), tone('#7c4320'), smooth(0, 1, b.speck[k])[:, None]), 0.85, 0.2)
    print('  painted')


def side(k, z0, s=-1):
    """Millimetres along the tube and around it, for its left side (s = -1) or its right one."""
    return (Z[k] - z0) * 1000 * -s, np.arctan2(Y[k] - AXIS, X[k] * s) * r_[k] * 1000


def told():
    # The name, cut into the bare steel of the chamber.
    k = on('barrel') & (X < 0) & (Z > -0.1064) & (Z < -0.0736)
    words = Plate(34, 36, 30)
    words.engrave(words.text('DISTRESS', 0, 8.6, 4.9, gap=0.42), 0.40, 1.1)
    words.engrave(words.text('CALL', 0, 2.2, 4.9, gap=1.4), 0.40, 1.1)
    words.stroke([(-13, 5.4 - 6.6), (13, 5.4 - 6.6)], 0.35, 0.2)
    words.engrave(words.text('LIFEBOAT No. 2', 0, -4.2, 2.0, gap=0.28), 0.24, 1.2)
    a, c = side(k, -0.0900)
    b.letters(words, k, full(k, a, -99), full(k, c, -99))
    # On the red, for whoever holds it for the first time.
    sign = Plate(44, 26, 26)
    sign.touch = np.maximum.reduce([sign.text('THIS END TO', 3.0, 3.6, 4.3, 'stardos-stencil.woff2', gap=0.1), sign.text('THE SKY', 3.0, -2.6, 4.3, 'stardos-stencil.woff2', gap=0.3),
                                    sign.mask([(-20.5, 0.5), (-16.6, 4.4), (-16.6, 1.7), (-12.6, 1.7), (-12.6, -0.7), (-16.6, -0.7), (-16.6, -3.4)])])
    sign.touch = ndimage.gaussian_filter(sign.touch, 1.2)
    for s in (-1, 1):
        k = on('barrel') & (X * s > 0) & (Z < -0.1595) & (Z > -0.2036)
        a, c = side(k, -0.1815, s)
        if s > 0:                                                               # the arrow looks to the muzzle on this side too
            turned_ = Plate(44, 26, 26)
            turned_.touch = ndimage.gaussian_filter(np.maximum.reduce([turned_.text('THIS END TO', -3.0, 3.6, 4.3, 'stardos-stencil.woff2', gap=0.1), turned_.text('THE SKY', -3.0, -2.6, 4.3, 'stardos-stencil.woff2', gap=0.3), turned_.mask([(20.5, 0.5), (16.6, 4.4), (16.6, 1.7), (12.6, 1.7), (12.6, -0.7), (16.6, -0.7), (16.6, -3.4)])]), 1.2)
            sign = turned_
        b.stencil(sign, k, full(k, a, -99), full(k, c - 3.0, -99), colour='#c9c0a8', left=0.50, size=0.0040)
    # The call itself along the rib: three short, three long, three short, laid in with brass.
    k = on('rib') & (sheet.nor[..., 1] > 0.8) & (Z < -0.0730)
    z, x = (Z[k] + 0.0788) * -1000, np.abs(X[k]) * 1000
    ink, at_ = np.zeros(len(z), np.float32), 0.0
    for letter in ((3.0,) * 3, (9.0,) * 3, (3.0,) * 3):
        for l in letter:
            d = np.maximum(np.abs(z - at_ - l / 2) - l / 2 + 1.45, 0)
            ink = np.maximum(ink, smooth(1.55, 1.38, np.hypot(d, x)))
            at_ += l + 2.4
        at_ += 3.6
    paint(k, smooth(0.4, 0.6, ink), tone('#d5a552') * (1 + 0.10 * b.small[k])[:, None], 0.27 + 0.05 * b.middle[k], 1.0)
    rim = ndimage.gaussian_filter(full(k, ink), 1.6)[k]
    paint(k, smooth(0.10, 0.45, rim) * smooth(0.90, 0.55, rim) * 0.8, tone('#0f0d0b'), 0.7, 0.4)
    b.high[k] += 2.5e-5 * ink


def enamelled():
    """The badge: glass that was melted into the cells, and the walls between them, rubbed bright."""
    plate = badge()
    k = on('frame') & (X < -0.0130) & (sheet.nor[..., 0] < -0.8)
    a, c = (Z[k] + 0.0055) * 1000, (Y[k] - 0.0205) * 1000
    cut, there = at(plate, a, c, plate.high, plate.inside)
    of = np.stack(at(plate, a, c, *[(plate.cells == i) for i in range(1, 6)]), 1)
    _, mid, fine = chance(k)
    b.high[k] = b.high[k] * (1 - there) + cut / 1000
    glass, wall = of[:, :3].sum(1), of[:, 3:].sum(1)
    deep = smooth(-0.55, -0.20, cut)
    c_ = (of[:, :1] * tone('#17375a') + of[:, 1:2] * tone('#1a6664') + of[:, 2:3] * tone('#c01c0c')) / np.maximum(glass, 1e-3)[:, None]
    c_ = c_ * (1 + 0.22 * b.broad[k] + 0.12 * mid)[:, None]
    much = smooth(0.35, 0.65, glass) * there
    paint(k, much, c_, 0.16 + 0.05 * np.clip(mid, 0, 1), 0.0)
    # In places the glass has gone: dark metal is left, with a pale rim where it broke.
    gone = noise(sheet.pos[k], 0.0052, 4, 91) + 0.35 * noise(sheet.pos[k], 0.0011, 2, 92)
    out = smooth(0.66, 0.70, gone) * much * (1 - 0.75 * of[:, 2])
    paint(k, smooth(0.58, 0.66, gone) * much * (1 - 0.75 * of[:, 2]) * 0.55, tone('#8f9a98'), 0.5)
    paint(k, out, tone('#2b2015') * (1 + 0.2 * fine)[:, None], 0.62, 0.8)
    b.high[k] -= out * 1.6e-4   # as deep as the glass was
    crack = np.abs(noise(sheet.pos[k], 0.0075, 2, 93))
    paint(k, smooth(0.020, 0.006, crack) * much * 0.45, tone('#04070a'), 0.4)
    silver, bronze = smooth(0.35, 0.65, of[:, 3]) * there, smooth(0.35, 0.65, of[:, 4]) * there
    paint(k, silver, tone('#d2cdc0') * 1.7 * (1 + 0.10 * fine)[:, None], 0.27 + 0.05 * fine, 1.0)        # oiled() takes half of it again
    paint(k, bronze, tone('#c79a52') * (1 + 0.10 * fine)[:, None], 0.29 + 0.05 * fine, 1.0)
    paint(k, np.clip(silver + bronze, 0, 1) * (1 - deep) * 0.65, tone('#1b130b'), 0.6, 0.8)
    rim = ndimage.gaussian_filter(full(k, wall * there), 2.0)[k]
    paint(k, much * smooth(0.06, 0.45, rim) * 0.55, tone('#050607'), 0.42)
    low = ndimage.gaussian_filter(full(k, cut / 1000), 6)[k] - cut / 1000
    p.shade[k] *= 1 - 0.6 * np.clip(low * 4200, 0, 1) * there
    print('  enamelled')


def called():
    """The right side of the frame: how often it was used, and how often somebody came."""
    k = on('frame') & (X > 0.0130) & (sheet.nor[..., 0] > 0.8)
    plate, r = Plate(68, 36, 28), np.random.default_rng(3)
    plate.engrave(plate.text('CALLED', -18.4, 5.2, 3.2, gap=0.42), 0.32, 1.1)
    plate.engrave(plate.text('ANSWERED', -14.7, -4.4, 3.2, gap=0.42), 0.32, 1.1)
    x = -6.4
    for i in range(12):
        if i % 5 == 4:
            plate.stroke([(x - 6.6, 3.2 + r.normal(0, 0.2)), (x - 0.4, 8.6 + r.normal(0, 0.2))], 0.46, 0.26, (0.5, 0.1))
            x += 1.5
        else:
            plate.stroke([(x + r.normal(0, 0.12), 8.6 + r.normal(0, 0.25)), (x + r.normal(0, 0.16) - 0.2, 3.4 + r.normal(0, 0.25))], 0.46, 0.26, (0.5, 0.1))
            x += 1.55
    for y in (1.2, -8.4):
        plate.stroke([(-27, y), (24, y)], 0.30, 0.16)
    a, c = -(Z[k] + 0.0085) * 1000, (Y[k] - 0.0205) * 1000
    cut, = at(plate, a, c, plate.high)
    b.high[k] += cut / 1000
    paint(k, smooth(0.02, 0.10, -cut) * 0.9, tone('#cfa65f'), 0.32, 1.0)
    paint(k, smooth(0.14, 0.24, -cut) * 0.92, tone('#120d08'), 0.7, 0.2)


def behind():
    """What the one who holds it sees all the time: the back of the frame."""
    k = on('frame') & (Z > 0.0335) & (sheet.nor[..., 2] > 0.70) & (Y > -0.0010) & (Y < 0.0245)
    plate = Plate(30, 26, 30)
    words = np.maximum(plate.text('FOR THOSE', 0, 7.6, 2.65, gap=0.16), plate.text('IN PERIL', 0, 3.3, 2.65, gap=0.34))
    star = plate.mask(np.stack([np.where(np.arange(16) % 2 == 0, 1.75, 0.72) * np.cos(np.linspace(0, 2 * math.pi, 17)[:-1] + math.pi / 2), -1.6 + np.where(np.arange(16) % 2 == 0, 1.75, 0.72) * np.sin(np.linspace(0, 2 * math.pi, 17)[:-1] + math.pi / 2)], 1))
    plate.engrave(np.maximum(words, star), 0.34, 1.9)
    for s in (-1, 1):
        plate.stroke([(s * 3.1, -1.6), (s * 8.6, -1.6)], 0.42, 0.24, (1.0, 0.2))
    a, c = X[k] * 1000, (Y[k] - 0.0125) * 1000
    cut, letters, red = at(plate, a, c, plate.high, words, star)
    b.high[k] += cut / 1000
    paint(k, smooth(0.03, 0.12, -cut) * 0.9, tone('#15100a'), 0.7, 0.3)
    old = smooth(0.95, 0.55, 0.5 * b.middle[k] + 0.45 * b.small[k] + 0.4 * b.speck[k])        # the white and the red have fallen out here and there
    paint(k, smooth(0.35, 0.75, letters) * smooth(0.10, 0.24, -cut) * old, tone('#d9d1b8'), 0.55, 0.0)
    paint(k, smooth(0.35, 0.75, red) * smooth(0.10, 0.24, -cut) * old, tone('#b3200e'), 0.5, 0.0)
    # The corners, bright from the pocket and the hook it hung on.
    k = on('frame') & (Z > 0.026) & ~b.inside
    round_ = smooth(0.35, 0.62, np.abs(sheet.nor[..., 0][k])) * smooth(0.96, 0.78, np.abs(sheet.nor[..., 0][k]))
    paint(k, round_ * smooth(-0.7, 0.5, b.middle[k] + 0.5 * b.small[k]) * 0.6, tone('#cfa65f'), 0.22, 1.0)


# ================================================================ the wood of the grip, and the cartridge
def teak():
    k = wood
    at_ = sheet.pos[k].astype(np.float64)
    lean = np.stack([at_[:, 0], at_[:, 1] * 0.06, at_[:, 2] + 0.24 * at_[:, 1]], 1)
    wide_, mid, fine = chance(k)
    warp = 0.0030 * noise(lean, 0.022, 3, 71)
    r = np.hypot(lean[:, 0] - 0.028, lean[:, 2] - 0.050) + warp
    f = (r / 0.0026) % 1
    late = np.where(f < 0.8, (f / 0.8) ** 2, (1 - f) / 0.2)
    fibre = noise(lean * [1, 0.5, 1], 0.00055, 2, 75)
    c = mix(tone('#5f3a22'), tone('#2e190d'), np.clip(0.10 + 0.75 * late + 0.22 * fibre, 0, 1)[:, None]) * (1 + 0.14 * mid)[:, None]
    pores = smooth(0.45, 0.85, noise(lean * [1, 0.8, 1], 0.00042, 2, 79) + 0.25 * late)
    p.base[k], p.rough[k] = mix(c, tone('#140b06'), (0.6 * pores)[:, None]), 0.40 + 0.06 * fibre + 0.14 * pores + 0.05 * mid
    b.high[k] -= pores * 2.6e-5
    # Checkered where the fingers lie, inside a cut line.
    y, z = Y[k], Z[k] - (front(Y[k]) + back(Y[k])) / 2 + 0.0
    u = z / ((back(Y[k]) - front(Y[k])) / 2)
    edge_ = np.minimum.reduce([(0.66 - np.abs(u)) * 22, (-0.0190 - y) * 1000, (y + 0.0830) * 1000, np.hypot((Z[k] - 0.0145) * 1000, (y + 0.0540) * 1000) - 9.0])
    inside_ = smooth(0.0, 0.35, edge_)
    s, t_ = (y + 1.25 * Z[k]) / 0.00215, (y - 1.25 * Z[k]) / 0.00215
    d = np.minimum(np.abs(s % 1 - 0.5), np.abs(t_ % 1 - 0.5)) * 2
    b.high[k] -= inside_ * 3.2e-4 * smooth(0.62, 0.0, d)
    paint(k, inside_ * smooth(0.55, 0.05, d) * 0.75, tone('#110904'), 0.72)
    paint(k, inside_ * smooth(0.75, 1.0, d) * smooth(-0.6, 0.4, mid) * 0.35, tone('#8a6242'), 0.44)
    line = np.abs(edge_ + 0.45)
    b.high[k] -= 3.0e-4 * smooth(0.40, 0.10, line)
    paint(k, smooth(0.42, 0.12, line) * 0.8, tone('#110904'), 0.7)
    paint(k, np.clip(1 - p.shade[k], 0, 1) * 0.9, tone('#120a05'), 0.7)
    nicks = scratches(420, 130, 5, along=0.4, thin=2)[k]
    paint(k, nicks * 0.45, tone('#1a0f08'), 0.7)
    b.high[k] -= nicks * 5e-5


def cartridge():
    k = on('case')
    b.brass(k, 0.25)
    wide_, mid, fine = chance(k)
    b.high[k] += 1.0e-6 * np.sin(r_[k] * 2 * math.pi / 0.00035) * (sheet.nor[..., 2][k] > 0.8)
    paint(k, smooth(0.1, 0.8, wide_ + 0.6 * mid) * 0.45, tone('#6d4d24'), 0.46)
    m = k & (sheet.nor[..., 2] > 0.8) & (Z > -0.0545)
    r = r_[m] * 1000
    paint(m, smooth(4.25, 3.95, r) * 0.55, tone('#b9774a'), 0.34)                 # the cap is copper
    paint(m, (smooth(0.32, 0.10, np.abs(r - 4.1)) + 0.6 * smooth(17.3, 17.0, r) * smooth(16.2, 16.9, r)) * 0.8, tone('#1a120a'), 0.7, 0.3)
    # Around the cap, stamped: what it is, and what the storekeeper thought of it.
    # The line lies on a circle of 10.6 mm, 66.6 mm round, and is 63 mm long: it closes with a gap between two words.
    plate = Plate(70, 6, 28)
    plate.engrave(plate.text('ONE RED STAR · USE ONCE ·', 0, 0, 3.1, gap=0.42), 0.30, 1.1)
    a = np.arctan2(X[m], Y[m] - AXIS)
    cut, = at(plate, a * 10.6, r - 10.6, plate.high)
    b.high[m] += cut / 1000
    paint(m, smooth(0.03, 0.16, -cut) * 0.85, tone('#20150b'), 0.62, 0.5)
    k = paper
    wide_, mid, fine = chance(k)
    fibre = noise(sheet.pos[k] * np.array([1, 1, 0.35]), 0.0007, 2, 33)
    p.base[k], p.rough[k], p.metal[k] = tone('#86190f') * (1 + 0.14 * mid + 0.10 * fibre + 0.10 * wide_)[:, None], 0.60 + 0.08 * fibre, 0.0
    b.high[k] += 7e-6 * fibre
    z = Z[k]
    paint(k, smooth(0.0, 0.7, mid + 0.5 * fine - 0.2) * 0.30 + 0.5 * smooth(-0.1205, -0.1230, z), tone('#b4705a'), 0.75)
    paint(k, smooth(0.0128, 0.0120, r_[k]) * (z < -0.1190) * 0.95, tone('#b3a88d') * (1 + 0.08 * fibre)[:, None], 0.8)      # a disc of card shuts it
    paint(k, smooth(-0.0735, -0.0722, z) * 0.6, tone('#1d0d08'), 0.7)
    sign = Plate(46, 60, 22)
    sign.touch = ndimage.gaussian_filter(np.maximum.reduce([sign.text('RED', 0, 5.6, 9.0, 'stardos-stencil.woff2', gap=0.5), sign.text('ONE STAR', 0, -3.6, 4.4, 'stardos-stencil.woff2', gap=0.2), sign.text('BEST BEFORE 1961', 0, -9.6, 2.5, gap=0.2)]), 1.1)
    for s in (-1, 1):
        q = k & (X * s > 0)
        a, c = side(q, -0.0965, s)
        b.stencil(sign, q, full(q, a, -99), full(q, c, -99), colour='#cfc5ab', left=0.45, size=0.0050)


def last():
    # The last pass of the emery cloth, too fine to see for itself.
    k = metal_ & ~on('case') & (p.metal > 0.5)
    g = np.random.default_rng(5).normal(0, 1, (N // 2, N // 2)).astype(np.float32)
    g = np.repeat(np.repeat(ndimage.gaussian_filter(g, 0.6), 2, 0), 2, 1)[k]
    p.rough[k] = np.clip(p.rough[k] + 0.035 * g, 0.08, 1)
    p.base[k] *= (1 + 0.05 * g)[:, None]


for work in (gunmetal, steel, painted, told, enamelled, called, behind, teak, cartridge, last):
    work()

# ================================================================ done
nodes = dict(body=(mesh.pick(body), np.zeros(3)), barrel=(mesh.pick(is_(*TUBE)), HINGE), hammer=(mesh.pick(is_('hammer')), HAMMER))
nodes['barrel/shell'] = (mesh.pick(is_(*ROUND)), SHELL)
write(TO, 'flare', nodes, dict(sight=(0, 0.0595, -0.0720), muzzle=(0, AXIS, -0.225)), b.pictures(), (92, 93, 87))
