"""Kelpcutter, the machete of the slip. The handle is that of "Machete" by Ulan Cabanilla, Poly Haven, CC0; the blade is ours. Its idea: twice a day the weed on the slip was cut
back with it, so that the boats would run. It is as broad as an oar where it hits, and whoever forged it has let a strand of kelp grow along its back.

    bash tools/weapons/models/scan.sh machete <raw folder>
    python -B tools/weapons/models/kelpcutter.py <raw folder> <out.glb>

It lies as in the game: metres, the blade along -z with its edge down, the middle of the right palm at the origin."""
import math
import os
import sys
import numpy as np
from scipy import ndimage
import metal
metal.AXIS = 0.0
from metal import *
from engrave import Plate, smooth
from finish import Bench
from shop import N, Mesh, loose, mix, noise, read, relay, scratches, shaded, skins, tone, write

RAW, TO = sys.argv[1], sys.argv[2]
WOOD, COLLAR, BLADE, PEGS = 0, 1, 2, 3

# ================================================================ the handle, slimmer than it was: the hands are made for 26 mm
raw = loose(next(iter(read(os.path.join(RAW, 'scene.gltf')).values())))
raw = raw.pick(raw.part < 2)
THIN, DEEP, SHORT, MIDDLE = 0.70, 0.80, 0.74, -0.0860
way = np.array([[1, 0, 0], [0, 0, -1], [0, -1, 0]], float)         # the file has the blade along y and its broad side along z
raw.pos = (raw.pos - np.array([0, MIDDLE, 0.0048])) @ way.T * np.array([THIN, DEEP, SHORT])
raw.nor = unit(raw.nor @ way.T / np.array([THIN, DEEP, SHORT]))
f = np.cross(raw.pos[:, 1] - raw.pos[:, 0], raw.pos[:, 2] - raw.pos[:, 0])
back = (f * raw.nor.sum(1)).sum(1) < 0
for a in (raw.pos, raw.nor, raw.uv):
    a[back] = a[back][:, ::-1]
FRONT = raw.pos[..., 2].min()
print('  handle from', raw.pos.reshape(-1, 3).min(0).round(4), 'to', raw.pos.reshape(-1, 3).max(0).round(4))

# ================================================================ the blade
LONG, HEEL = 0.505, FRONT + 0.004                                  # from the collar to the tip
END = HEEL - LONG
t = np.r_[np.linspace(0, 0.80, 21), 0.80 + 0.20 * np.sin(np.linspace(0, math.pi / 2, 17))[1:]]
over = lambda u: np.interp(u, [0, 0.03, 0.40, 0.78, 1], [0.0120, 0.0150, 0.0160, 0.0195, 0.0195])
under = lambda u: np.interp(u, [0, 0.03, 0.06, 0.12, 0.25, 0.40, 0.55, 0.68, 0.78, 1], [-0.0130, -0.0150, -0.0225, -0.0255, -0.0275, -0.0310, -0.0365, -0.0415, -0.0430, -0.0430])
soft_ = lambda g: (lambda u: np.mean([g(np.clip(u + d, 0, 1)) for d in np.linspace(-0.035, 0.035, 9)], 0))
TIPY = 0.0060


def outline(u):
    """Spine and edge at u, 0 at the collar and 1 at the tip. The spine drops in a soft line at the end, and the belly comes up to meet it."""
    s, e = soft_(over)(u), soft_(under)(u)
    k = np.clip((u - 0.80) / 0.20, 0, 1)
    s = TIPY + (s - TIPY) * np.sqrt(np.clip(1 - k ** 2.1, 0, 1))
    e = TIPY + (e - TIPY) * np.sqrt(np.clip(1 - k ** 2.5, 0, 1))
    return s, e


rings = []
for u in t:
    s, e = outline(u)
    h = max(s - e, 0.0012)
    s, e = (s + e) / 2 + h / 2, (s + e) / 2 - h / 2
    thick = 0.00175 - 0.00045 * u
    sharp = smooth(0.045, 0.075, u)                                # square in front of the collar, ground from there on
    b = min(0.0125, h * 0.42)
    lip = 0.00012 + (thick - 0.00012) * (1 - sharp)
    rings.append(np.array([(x, y, HEEL - LONG * u) for x, y in ((thick, s), (thick * 0.96, e + b), (lip, e), (-lip, e), (-thick * 0.96, e + b), (-thick, s))]))
blade = solid(rings)
# What stones and bones have taken out of the edge, and the hole it hung from.
rng = np.random.default_rng(12)
nicks = []
for u, deep in ((0.17, 0.8), (0.29, 1.5), (0.335, 0.9), (0.47, 1.1), (0.515, 2.1), (0.60, 0.8), (0.655, 1.3), (0.70, 0.9), (0.745, 0.8)):
    e = outline(u)[1]
    z, w = HEEL - LONG * u, deep * rng.uniform(0.8, 1.5)
    nicks.append(flat([(z - w * 1e-3, e - 0.002), (z + rng.uniform(-0.3, 0.3) * 1e-3, e + deep * 1e-3), (z + w * 0.8e-3, e - 0.002)], -0.01, 0.01))
hole = flat([(END + 0.052 + 0.0046 * math.cos(a), 0.0040 + 0.0046 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 22, endpoint=False)], -0.01, 0.01)
steel = finished(join(blade, hole, *nicks), 0.00022, smooth_=24, y=0, round_=False)
steel.part = np.full(len(steel.pos), BLADE)

# Three brass pins hold the tang.
pins = []
for z in (0.0520, 0.0040, -0.0440):
    near = np.abs(raw.pos[..., 2].mean(1) - z) < 0.006
    x = np.abs(raw.pos[near & (np.abs(raw.pos[..., 1].mean(1)) < 0.007)][..., 0]).max()
    for s in (-1, 1):
        head = turned([(0.002, 0.0036), (-0.0002, 0.0036), (-0.0007, 0.0031), (-0.0009, 0.0018), (-0.00095, 0.00001)], 20, y=0)
        turn = np.array([[0, 0, -s], [0, 1, 0], [s, 0, 0]], float)
        head.pos, head.nor = head.pos @ turn.T, head.nor @ turn.T
        head.pos += np.array([s * (x - 0.0004), 0.0, z])
        pins.append(facing(head))
pins = Mesh.join(*pins)
pins.part = np.full(len(pins.pos), PEGS)
if (pins.nor[pins.pos[..., 0] > 0][..., 0].mean() < 0):
    raise SystemExit('the pins look the wrong way')


def weight(m):
    n = unit(np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0]))
    if m.part[0] == BLADE:
        return np.where(np.abs(n[:, 0]) > 0.5, 1.0, 0.7)
    return np.where(m.part == PEGS, 1.1, 0.72)


pics = next(iter(skins(os.path.join(RAW, 'scene.gltf')).values()))
mesh, sheet, p = relay([(raw, pics), (steel, None), (pins, None)], weight)
sheet.part = sheet.part.astype(np.int16)
part, on = sheet.part, sheet.on
X, Y, Z = (sheet.pos[..., i] for i in range(3))
NX, NY, NZ = (sheet.nor[..., i] for i in range(3))
print('  triangles', len(mesh.pos), 'dots per mm on the blade', round(float(1 / np.median(sheet.mpu[sheet.at[on & (part == BLADE)]]) / 2000), 2))
p.shade = np.where(on, np.minimum(p.shade, shaded(mesh, reach=0.018)), p.shade)
wood, collar, iron, pegs = (on & (part == i) for i in (WOOD, COLLAR, BLADE, PEGS))
p.metal = (collar | iron | pegs).astype(np.float32)
b = Bench(sheet, p, seed=9)
b.wear(iron | collar | pegs, mesh, sharp=17)
U = (HEEL - Z) / LONG
S, E = outline(np.clip(U[iron], 0, 1))
SPINE, EDGE = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32)
SPINE[iron], EDGE[iron] = S, E
b.edge = np.where(iron, b.edge * smooth(0.45, 0.95, 0.8 * b.middle + 0.6 * b.broad + 0.75), b.edge)


def paint(k, much, base=None, rough=None, metal_=None):
    much = np.broadcast_to(np.clip(np.asarray(much, np.float32), 0, 1), (int(k.sum()),))
    if base is not None:
        p.base[k] = mix(p.base[k], np.asarray(base, np.float32), much[:, None])
    if rough is not None:
        p.rough[k] = mix(p.rough[k], rough, much)
    if metal_ is not None:
        p.metal[k] = mix(p.metal[k], metal_, much)


def full(k, v):
    out = np.zeros((N, N), np.float32)
    out[k] = v
    return out


# ================================================================ steel: black from the forge on its flat, ground by hand at the edge, brown where the salt sat
def forged():
    k = iron
    wide, mid, fine = b.broad[k], b.middle[k], b.small[k]
    at = sheet.pos[k]
    up = Y[k] - EDGE[k]
    scale = noise(at, 0.0085, 5, 301)
    skin_ = mix(tone('#3f3b37'), tone('#51473c'), smooth(-0.5, 0.6, wide + 0.4 * mid)[:, None]) * (1 + 0.12 * fine)[:, None]
    paint(k, 1.0, skin_, np.clip(0.50 + 0.08 * mid + 0.05 * fine, 0.2, 0.9), 0.85)
    # Hammered: shallow facets, one beside the other.
    dents = noise(at * np.array([1, 1, 1.0]), 0.0110, 2, 303)
    b.high[k] += 9.0e-5 * dents * (np.abs(NX[k]) > 0.8) + 1.4e-5 * b.speck[k]
    # Where the scale has gone, grey steel, and most of it low on the blade, where it goes through things.
    low = smooth(0.034, 0.010, up)
    gone = smooth(0.42, 0.60, 0.62 * scale + 0.45 * low + 0.35 * b.edge[k] + 0.14 * b.along[k] + 0.17)
    paint(k, gone * 0.92, tone('#7e7a73') * (1 + 0.16 * b.along[k] + 0.10 * mid)[:, None], np.clip(0.34 + 0.07 * mid + 0.04 * fine, 0.16, 0.8), 1.0)
    b.high[k] -= gone * 2.6e-5
    # Rust in the lee of the collar, along the back and in spots.
    rust = smooth(0.30, 0.62, 0.55 * noise(at, 0.016, 5, 305) + 0.35 * wide + 0.30 * smooth(0.12, 0.0, U[k]) + 0.16 * smooth(0.012, 0.0, SPINE[k] - Y[k]) - 0.35 * low + 0.10)
    paint(k, rust * 0.82, mix(tone('#38211a'), tone('#6a3b22'), smooth(-0.4, 0.7, 0.6 * fine + 0.6 * b.speck[k])[:, None]), 0.80, 0.25)
    b.high[k] += rust * 1.8e-5 * b.speck[k] - rust * 1.5e-5
    # The grind: bright, across the blade, with the marks of the stone in it.
    wide_ = np.minimum(0.0125, 0.42 * (SPINE[k] - EDGE[k]))
    ground = smooth(0.0004, -0.0004, up - wide_ + 0.0007 * mid) * smooth(0.045, 0.07, U[k])
    stone = noise(at * np.array([1, 0.10, 1]) + np.array([0, 0, 0.35]) * (at[:, 1:2]), 0.0009, 2, 307)
    dull = smooth(0.35, 0.8, noise(at, 0.022, 4, 309) + 0.3 * wide)
    # Rough enough to take the light of a lamp from far to the side: polished it would be a black line in a dark room.
    paint(k, ground * (0.97 - 0.20 * dull), tone('#cdc8bd') * (1 + 0.12 * stone + 0.07 * mid)[:, None], np.clip(0.40 + 0.08 * stone + 0.05 * mid, 0.2, 0.8), 0.92)
    b.high[k] += ground * 1.3e-5 * stone
    paint(k, smooth(0.0030, 0.0006, up) * (U[k] > 0.05) * 0.95, tone('#ece7dc'), 0.30, 0.95)
    # Long cuts from sand and shell, all of them with the swing.
    long = scratches(1500, 420, 31, along=0.9, thin=1.3)[k]
    paint(k, long * 0.35, tone('#98938a'), 0.34, 1.0)
    b.high[k] -= long * 1.6e-5
    # Old sap and worse, dried in runs away from the edge.
    stain = smooth(0.30, 0.75, noise(at * np.array([1, 0.35, 1]), 0.010, 5, 311) + 0.25 * wide) * smooth(0.95, 0.75, U[k]) * (1 - 0.8 * ground)
    paint(k, stain * 0.42, tone('#1d1510'), 0.42, 0.55)
    paint(k, smooth(0.92, 0.4, p.shade[k]) * 0.7, tone('#130e0a'), 0.72, 0.4)


def kelp():
    """A strand along the back: a stem that swings, a blade to each side by turns, and a float at the foot of each."""
    q = Plate(270, 20, 22)
    s = np.linspace(-130, 130, 90)
    y = 2.0 * np.sin(s / 17.0) * smooth(-130, -60, s)
    fade = lambda x: 1 - 0.55 * smooth(60, 130, x)
    q.stroke(np.c_[s, y], 1.15, 0.34, (1.0, 0.2), n=900)
    for i, x in enumerate(np.arange(-118, 122, 11.5)):
        up = 1 if i % 2 else -1
        y0 = np.interp(x, s, y)
        k = fade(x) * (0.86 + 0.14 * math.sin(i * 2.4))
        a = [(x, y0), (x + 5 * k, y0 + up * 3.1 * k), (x + 12 * k, y0 + up * 4.4 * k), (x + 21 * k, y0 + up * (3.3 + 1.2 * math.sin(i)) * k)]
        q.stroke(a, 2.7 * k, 0.40, (0.35, 0.05), n=200, swell=0.2)
        c = (x + 1.7 * k, y0 + up * 1.2 * k)
        q.engrave(q.mask([(c[0] + 1.25 * k * math.cos(v), c[1] + 1.0 * k * math.sin(v)) for v in np.linspace(0, 6.28, 20)]), 0.42, 1.1)
    for side in (-1, 1):
        k = iron & (NX * side > 0.8) & (U > 0.07) & (U < 0.72)
        b.letters(q, k, full(k, (-Z[k] + HEEL - 0.0) * 1000 - 180), full(k, (Y[k] - SPINE[k] + 0.0095) * 1000), tint='#6d665c')
    q = Plate(40, 12, 30)
    q.engrave(q.text('KELPCUTTER', 0, 0.9, 3.1, gap=0.42), 0.26, 1.1)
    q.engrave(q.text('SLIP 2', 0, -3.6, 2.2, gap=0.4), 0.22, 1.1)
    k = iron & (NX < -0.8) & (U > 0.055) & (U < 0.16) & (Y > -0.016)
    b.letters(q, k, full(k, (Z[k] - (HEEL - 0.0510)) * 1000), full(k, (Y[k] + 0.0065) * 1000), tint='#8a857b')


def handle():
    """The scan's own wood, darker where the palm lies, and its iron collar."""
    k = wood
    mid, fine = b.middle[k], b.small[k]
    light = p.base[k].mean(-1, keepdims=True)
    p.base[k] = mix(p.base[k], light * np.array([1.30, 0.98, 0.70], np.float32), 0.45) * 0.86
    p.rough[k] = np.clip(p.rough[k] - 0.06, 0.35, 0.92)
    palm = smooth(0.062, 0.030, np.abs(Z[k] + 0.004)) * smooth(-0.8, 0.5, mid)
    p.base[k] *= (1 - 0.32 * palm)[:, None]
    p.rough[k] -= 0.16 * palm
    paint(k, smooth(0.9, 0.4, p.shade[k]) * 0.7, tone('#140c07'), 0.75)
    k = collar
    paint(k, 1.0, mix(tone('#3a3430'), tone('#4c3527'), smooth(-0.4, 0.6, b.broad[k] + 0.6 * b.middle[k])[:, None]) * (1 + 0.15 * b.small[k])[:, None], 0.58 + 0.08 * b.middle[k], 0.8)
    paint(k, smooth(0.35, 0.75, b.edge[k] + 0.2 * b.middle[k]) * 0.8, tone('#8f8a80'), 0.34, 1.0)
    paint(k, smooth(0.9, 0.45, p.shade[k]) * 0.7, tone('#120d09'), 0.75, 0.4)
    b.brass(pegs, 0.6)
    paint(pegs, smooth(0.95, 0.5, p.shade[pegs]) * 0.7, tone('#1c130a'), 0.6, 0.5)


for work in (forged, kelp, handle):
    work()
    print('  ' + work.__name__)
pictures = b.pictures()
write(TO, 'machete', dict(body=(mesh, np.zeros(3))), dict(sight=(0, 0.0300, 0), muzzle=(0, TIPY, END), eject=(0, -0.0300, HEEL - LONG * 0.62)), pictures, (90, 90, 82))
