"""Tallyman, the pistol of the tally office. From "Service Pistol" by Mateusz Sadek, Poly Haven, CC0. Its idea: the clerk who counted the catch owned it, and every hand
since has kept the count on its slide, four strokes and one across."""
import math
import os
import sys
import numpy as np
from scipy import ndimage
from engrave import Plate, smooth
from finish import BARE, GREY, Bench
from shop import N, Mesh, Paint, loose, picture, read, relay, rounder, scratches, srgb, tone, write

RAW = sys.argv[1]
TO = sys.argv[2]

# ---------------------------------------------------------------- the pieces
FRAME, LEFT, RIGHT, SCREW, STOP, FRONT, BUTTON, PIN = 0, 1, 2, 4, 7, 8, 9, 10
SLIDE, RAMP, SAFETY, RIDER, LEAF, NEEDLE = range(20, 26)
HAMMER, TRIGGER, MAG, ROUND, TAG = 30, 31, 40, 41, 50
raw = read(os.path.join(RAW, 'service_pistol.gltf'), by='node')


def part(name, first, home=(0, 0, 0)):
    """One node of the file on our axes: there the barrel looks along x."""
    m = raw['service_pistol_' + name]
    m = loose(Mesh(*(np.stack([a[..., 2], a[..., 1], -a[..., 0]], -1) for a in (m.pos + np.array(home), m.nor)), m.uv))
    m.part += first
    return m


def turned(m, at, angle):
    """Around x through (y, z)."""
    c, s = math.cos(angle), math.sin(angle)
    way = np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    at = np.array([0, *at])
    m.pos, m.nor = (m.pos - at) @ way.T + at, m.nor @ way.T
    return m


frame, slide, mag = part('pistol_a', FRAME), part('slide_a', SLIDE), part('magazine_loaded', MAG, (0.1, 0, 0))
hammer, trigger = turned(part('hammer_a', HAMMER), (0.0494, 0.0290), 0.55), part('trigger_a', TRIGGER)
frame = frame.pick(frame.part != 3)                     # one screw of the left grip makes room for the tag
frame.part[np.isin(frame.part, (4, 5, 6))] = SCREW
for m, on in ((frame, np.isin(frame.part, (FRAME, FRONT, PIN))), (trigger, trigger.part == TRIGGER)):
    m.pos[on, :, 0] += 0.00055                          # the barrel and its sight stood a hair to the left

# A little larger than it was and with a longer grip: the hands are made for that. A magazine is as long as its grip.
SCALE, HOME, LONG = 1.05, np.array([0, -0.038, 0.011]), 1.12


def fit(p):
    p = p.copy()
    under = np.minimum(p[..., 1] - 0.004, 0) * (LONG - 1)
    p[..., 1] += under
    p[..., 2] -= under * 0.13
    return p * SCALE + HOME


rounds = [mag.pick(mag.part == i) for i in range(MAG + 1, MAG + 10)]
rounds.sort(key=lambda m: -m.pos[..., 1].mean())
steps = [fit(m.pos.reshape(-1, 3).mean(0)) - fit(rounds[0].pos.reshape(-1, 3).mean(0)) for m in rounds]
top = rounds[0]                                          # they are all the same: one place on the sheet for all of them
top.pos, top.part[:] = (top.pos - top.pos.reshape(-1, 3).mean(0)) * SCALE + fit(top.pos.reshape(-1, 3).mean(0)), ROUND
mag = mag.pick(mag.part == MAG)
for m in (frame, slide, hammer, trigger, mag):
    m.pos = fit(m.pos)
# Sights one can find in a dark hall: a wider notch, a stronger post, and both of the same height.
SIGHT = 0.0457
rear = np.isin(slide.part, (RAMP, RIDER, LEAF))
v = slide.pos[rear]
notch = (slide.part[rear] == LEAF)[:, None] & (np.abs(v[..., 0]) < 0.0016) & (v[..., 1] > 0.0415)
v[..., 0] *= np.where(notch, 1.9, 1.25)
v[..., 1] = 0.0352 + (v[..., 1] - 0.0352) * 1.12
slide.pos[rear] = v
v = frame.pos[frame.part == FRONT]
v[..., 0] *= 1.2
v[..., 1] = 0.0371 + (v[..., 1] - 0.0371) * np.where(v[..., 1] > 0.0371, (SIGHT - 0.0001 - 0.0371) / (v[..., 1].max() - 0.0371), 1)
frame.pos[frame.part == FRONT] = v
was = sum(len(m.pos) for m in (frame, slide, hammer, trigger, mag))
gun = Mesh.join(frame, slide, hammer, trigger, mag)
far = gun.pos.mean(1)
gun = rounder(gun, np.isin(gun.part, (FRONT, PIN, SCREW, BUTTON, HAMMER, TRIGGER)) | ((gun.part == FRAME) & ((far[:, 1] < 0.004) | (far[:, 2] < -0.108))), 4e-5, 2)
print(f'  {was} triangles, {len(gun.pos)} with round things round')
muzzle = gun.pos[(gun.part == FRAME)].reshape(-1, 3)
muzzle = muzzle[muzzle[:, 2] < muzzle[:, 2].min() + 2e-4]
BORE_X, BORE_Y, END = (muzzle[:, 0].min() + muzzle[:, 0].max()) / 2, (muzzle[:, 1].min() + muzzle[:, 1].max()) / 2, muzzle[:, 2].min()
print(f'  bore at x {BORE_X:.4f}, y {BORE_Y:.4f}, muzzle at {END:.4f}')

# The tag of brass follows the round of the grip where the screw was.
TAG_AT, TAG_A, TAG_B = np.array([-0.0612, 0.0238]), 0.0125, 0.0088      # y, z, half its length and its height
near = (gun.part == LEFT) & (gun.nor[..., 0].mean(1) < -0.8) & (np.hypot(*(gun.pos[..., 1:].mean(1) - TAG_AT).T) < 0.022)
q = gun.pos[near].reshape(-1, 3)
sides = lambda y, z: np.stack([np.ones_like(y), y, z, y * y, y * z, z * z], -1)
bend = np.linalg.lstsq(sides(q[:, 1] - TAG_AT[0], q[:, 2] - TAG_AT[1]), q[:, 0], rcond=None)[0]


def disc(rings=((0, 1.0), (0.55, 1.0), (0.80, 1.0), (0.93, 0.97), (0.975, 0.86), (1.0, 0.62), (1.005, -1.2)), n=64, thick=0.0012):
    a = np.linspace(0, 2 * math.pi, n + 1)
    P, U = [], []
    for r, h in rings:
        y, z = np.sin(a) * TAG_B * r, np.cos(a) * TAG_A * r
        P.append(np.stack([sides(y, z) @ bend - thick * h, y + TAG_AT[0], z + TAG_AT[1]], -1))
        U.append(np.stack([z, -y], -1) * (1 + 0.05 * (h < 0)))
    pos, uv = [], []
    for i in range(len(P) - 1):
        for k in range(n):
            for t in (((i, k), (i + 1, k), (i + 1, k + 1)), ((i, k), (i + 1, k + 1), (i, k + 1))):
                q = [P[r][c] for r, c in t]
                f = np.cross(q[1] - q[0], q[2] - q[0])
                if np.linalg.norm(f) > 1e-13:
                    t = t if f[0] < 1e-12 else t[::-1]
                    pos.append([P[r][c] for r, c in t]), uv.append([U[r][c] for r, c in t])
    pos, uv = np.array(pos), np.array(uv)
    f = np.cross(pos[:, 1] - pos[:, 0], pos[:, 2] - pos[:, 0])
    _, at = np.unique(np.round(pos.reshape(-1, 3) / 1e-6).astype(int), axis=0, return_inverse=True)
    s = np.zeros((at.max() + 1, 3))
    np.add.at(s, at.ravel(), np.repeat(f, 3, 0))
    s /= np.linalg.norm(s, axis=1)[:, None]
    return Mesh(pos, s[at.ravel()].reshape(-1, 3, 3), uv, np.full(len(pos), TAG))


tag = disc()

# ---------------------------------------------------------------- the pictures, without what somebody wrote on them
at = lambda name: picture(os.path.join(RAW, 'textures', f'service_pistol_{name}_4k.jpg'))
p = Paint(at('diff'), at('nor_gl'), at('arm'))
red = np.clip((p.base[..., 0] - 2.5 * p.base[..., 1]) * 4, 0, 1) * (p.base[..., 0] > 0.15) * (p.base[..., 2] < 0.05)


def film(v):
    """A soap film over the hole: only the rim of `v` counts."""
    v = v.copy()
    h, w = v.shape
    u, t = np.arange(w)[None] / (w - 1), np.arange(h)[:, None] / (h - 1)
    v[1:-1, 1:-1] = ((v[:, :1] * (1 - u) + v[:, -1:] * u + v[:1] * (1 - t) + v[-1:] * t) / 2)[1:-1, 1:-1]
    for _ in range(4000):
        v[1:-1, 1:-1] = (v[:-2, 1:-1] + v[2:, 1:-1] + v[1:-1, :-2] + v[1:-1, 2:]) / 4
    return v


def clean(x0, y0, x1, y1, from_x, from_y, soft=10):
    """Like wipe(), but the clean piece takes on the light and the shine of the place where it comes to lie, and the slopes run on through it."""
    pad = 60
    k = np.ones((y1 - y0, x1 - x0), np.float32)
    k[0], k[-1], k[:, 0], k[:, -1] = 0, 0, 0, 0
    k = np.clip(ndimage.distance_transform_edt(k) / soft, 0, 1).astype(np.float32)
    to, of = (slice(y0, y1), slice(x0, x1)), (slice(from_y, from_y + y1 - y0), slice(from_x, from_x + x1 - x0))
    for a in (p.base, p.rough, p.shade):
        new, rim = a[of].copy(), k < 0.8
        new *= np.median(a[to][rim], 0) / np.maximum(np.median(new.reshape(k.size, -1), 0), 1e-3)
        a[to] += (np.clip(new, 0, 1) - a[to]) * (k[..., None] if a.ndim == 3 else k)
    y, x = max(0, y0 - pad), max(0, x0 - pad)
    wide = slice(y, y1 + pad), slice(x, x1 + pad)
    for a in (p.sx, p.sy):
        v = a[wide]
        out = np.abs(v - np.median(v)) < 0.06
        out[y0 - y:y1 - y, x0 - x:x1 - x] = False
        blur = lambda q: ndimage.gaussian_filter(q.astype(np.float32), 25)
        run = (blur(v * out) / np.maximum(blur(out), 1e-4))[y0 - y:y1 - y, x0 - x:x1 - x]
        a[to] += (run - a[to]) * k


# The slopes came as a JPEG: on oiled steel its small squares show. What is nearly even gets even, what is an edge stays.
for a in (p.sx, p.sy):
    even = ndimage.gaussian_filter(a, 7)
    a += (even - a) * smooth(0.030, 0.012, np.abs(a - even))
clean(160, 1694, 385, 1790, 640, 1694)                  # "Military Issue, Kal. 9mm" on the slide
clean(2630, 4003, 2960, 4066, 1800, 3085, soft=5)       # the number of the frame
clean(3140, 2355, 3290, 2590, 3400, 3510)               # "9 ROUNDS, Kal. 9 mm" on the magazine
here = slice(2347, 2598), slice(3132, 3298)              # and what is left of its shadow
for a in (p.rough, p.shade, p.sx, p.sy):
    a[here] = film(ndimage.gaussian_filter(a[2300:2650, 3090:3340], 4)[47:47 + 251, 42:42 + 166])
grain = p.base[here].mean(-1)
grain = np.clip(grain / np.maximum(ndimage.gaussian_filter(grain, 12), 1e-4), 0.8, 1.25)
for i in range(3):
    p.base[here + (i,)] = film(ndimage.gaussian_filter(p.base[2300:2650, 3090:3340, i], 4)[47:47 + 251, 42:42 + 166]) * grain
clean(1394, 1426, 1444, 1476, 1340, 1436, soft=5)       # the F of the safety
clean(560, 3872, 638, 4000, 2600, 3280, soft=5)         # the numbers of the rear sight


def along(x0, y0, x1, y1, dx, dy, soft=4):
    """Half a word lies across an edge: takes everything, colour, dullness and slopes, from (dx, dy) further along that edge."""
    k = np.zeros((y1 - y0 + 2, x1 - x0 + 2), np.float32)
    k[1:-1, 1:-1] = 1
    k = np.clip(ndimage.distance_transform_edt(k) / soft, 0, 1).astype(np.float32)[1:-1, 1:-1]
    to, of = (slice(y0, y1), slice(x0, x1)), (slice(y0 + dy, y1 + dy), slice(x0 + dx, x1 + dx))
    for a in (p.base, p.rough, p.shade, p.sx, p.sy):
        a[to] += (a[of].copy() - a[to]) * (k[..., None] if a.ndim == 3 else k)


along(584, 1418, 660, 1474, 76, -21)                    # half a word under an edge
along(568, 1430, 588, 1456, -2, -22)                    # and where it begins, around the corner
disc = slice(3866, 3912), slice(1824, 1876)             # a crescent on a disc, only in the slopes: there it is flat
for a in (p.sx, p.sy):
    a[disc] = np.median(a[disc])
z = 1 / np.sqrt(1 + p.sx ** 2 + p.sy ** 2)
pics = srgb(p.base).astype(np.float32), np.stack([p.sx * z, p.sy * z, z], -1) * 0.5 + 0.5, np.stack([p.shade, p.rough, p.metal], -1)
old = p


def weight(m):
    """Sharp where the eye is, small where it never looks."""
    if m.part[0] == TAG:
        return np.full(len(m.pos), 1.9)
    n, c, u = m.nor.mean(1), m.pos.mean(1), np.clip((m.uv.mean(1) * N).astype(int), 0, N - 1)
    dark = old.shade[u[:, 1], u[:, 0]] < 0.22
    w = np.ones(len(m.pos))
    w = np.where(m.part == SLIDE, np.where(n[:, 0] < -0.8, 1.75, np.where(n[:, 1] > 0.2, 1.4, 1.0)), w)
    w = np.where(np.isin(m.part, (FRONT, RAMP, RIDER, LEAF, SAFETY, HAMMER)), 1.6, w)
    w = np.where((m.part == FRAME) & (c[:, 1] < -0.02), 0.75, w)
    w = np.where(np.isin(m.part, (LEFT, RIGHT)), np.where(np.abs(n[:, 0]) * np.sign(c[:, 0] * n[:, 0]) < -0.5, 0.15, 1.15), w)
    w = np.where(m.part == MAG, 0.8, w)
    w = np.where(m.part == ROUND, 1.5, w)
    return np.where(dark & (m.part != ROUND), np.minimum(w, 0.35), w)


body = Mesh.join(gun, top)
mesh, sheet, p = relay([(body, pics), (tag, None)], weight)
b = Bench(sheet, p, seed=5)
broad, middle, small, along = b.broad, b.middle, b.small, b.along
part_, on = sheet.part, sheet.on
X, Y, Z = b.x, b.y, b.z
nor = sheet.nor
is_ = lambda *v: np.isin(part_, v)
R = np.hypot(X - BORE_X, Y - BORE_Y)
print('  sheet laid out')

# ---------------------------------------------------------------- which dot is what
wood = on & is_(LEFT, RIGHT) & (p.metal < 0.5)
dots = on & is_(FRONT, LEAF) & (p.base[..., 0] > 3 * p.base[..., 1]) & (p.base[..., 0] > 0.12)
p.metal = np.where(on & ~wood, 1.0, p.metal)
steel = on & ~wood & ~is_(ROUND, TAG)
barrel = on & (part_ == FRAME) & (R < 0.0135) & (Z < -0.005) & (Y > BORE_Y - 0.0115)
bore = barrel & (R < 0.0056)
bright = steel & is_(HAMMER, STOP, SAFETY, TRIGGER, SCREW, BUTTON, PIN, NEEDLE)
b.wear(steel & ~bright, mesh)
b.wear(bright, mesh, sharp=40)
# What rubs on an edge comes and goes: here bare, there still blue.
patchy = np.clip(0.55 + 1.1 * middle + 0.7 * broad, 0.0, 1.25)
b.edge, b.fine = b.edge * (0.35 + 0.65 * patchy), b.fine * patchy
b.edge = np.where(is_(MAG) & (np.abs(nor[..., 0]) > 0.9) & (np.abs(Z - 0.00085 + 0.224 * Y) < 0.0145), b.edge * 0.2, b.edge)     # the flat of the magazine has no edge
print('  worn edges found')

# ---------------------------------------------------------------- steel
side = is_(SLIDE) & (np.abs(nor[..., 0]) > 0.85)
hands = smooth(-0.030, 0.010, Z) * smooth(0.30, 0.9, nor[..., 1]) * is_(SLIDE) * 0.75 + 0.9 * is_(SLIDE) * smooth(-0.004, 0.006, Z) * smooth(0.034, 0.024, Z)
sleeve = is_(SLIDE) * 0.45 * smooth(-0.060, -0.098, Z)
b.blued(steel & is_(SLIDE, RAMP, RIDER, LEAF), hands, sleeve, 0.0, keep=0.40, base=('#575d63', '#5f5952'))
p.to(side * 0.45, tone('#33363a') * (1 + 0.15 * middle[..., None]), 0.36 + 0.05 * middle)      # flat sides rub on nothing
p.to(side * smooth(0.25, 0.95, along + 0.35 * middle) * 0.30, tone(GREY), 0.36)       # but the holster
b.blued(steel & is_(FRAME, FRONT) & ~barrel, 0.6 * smooth(0.035, 0.055, Z) + 0.8 * smooth(-0.015, -0.05, Y), 0.0, 0.05, keep=0.45)
b.blued(barrel, 0.0, 0.40 * smooth(-0.125, -0.165, Z), 0.10, keep=0.35)
b.blued(steel & is_(MAG), 0.15, 0.45, -0.1, keep=0.20)
b.white(bright & ~b.inside, 0.36)
for k in (bright & ~b.inside,):
    p.to(k * smooth(0.95, 0.45, p.shade) * 0.8, tone('#191512'), 0.6, 0.6)
    p.to(k * smooth(0.2, 0.9, broad + 0.6 * middle) * 0.45, tone('#4c4640'), 0.45)
b.white(bore, 0.22)
b.soot(bore * smooth(END + 0.02, END, Z) * 0.5)
b.soot(barrel * smooth(END + 0.0012, END, Z) * 0.35)
inner = steel & b.inside & ~barrel
p.to(inner.astype(np.float32), tone('#3b3a38') * (1 + 0.12 * middle[..., None]), 0.50, 1.0)
p.shade = np.where(inner, np.maximum(p.shade, 0.12), p.shade)
p.sx, p.sy = (np.where(inner, a * 0.6, a) for a in (p.sx, p.sy))
p.sx, p.sy = (np.where(wood, a * 1.35, a) for a in (p.sx, p.sy))       # the chequering has to bite
b.walnut(wood, mesh, (LEFT, RIGHT), 1.0, warm=0.45)
p.base = np.where(wood[..., None], p.base * np.array([0.66, 0.70, 0.74], np.float32), p.base)   # small wood, always in a hand: darker than a stock

# ---------------------------------------------------------------- the emblem: the count
def shaky(plate, seed, much=0.07, chatter=0.35):
    """No tool runs through steel like through butter: the rims get rough and the depth uneven."""
    r = np.random.default_rng(seed)
    soft = lambda size: (lambda f: f / (np.abs(f).max() + 1e-9))(ndimage.gaussian_filter(r.standard_normal(plate.high.shape).astype(np.float32), size * plate.fine))
    y, x = np.mgrid[0:plate.h, 0:plate.w].astype(np.float32)
    dx, dy = (soft(0.10) * 0.5 + soft(0.45)) * much * 2 * plate.fine, soft(0.45) * much * 2 * plate.fine
    plate.high = ndimage.map_coordinates(plate.high, [y + dy, x + dx], order=1) * (1 + chatter * soft(0.16) + chatter * soft(1.2))


def fives(plate, r, x, y, tall, many=5, gap=2.6, width=1.0, deep=0.3, lean=0.1, wild=0.3, passes=1, ends=(0.8, 0.35), over=1.0, rise=0.25):
    """One count in somebody's hand: four strokes and one across. lean: how the hand slants. wild: how unsteady it is, in mm. passes: how often the tool went along.
    rise: how much the fifth goes up, in shares of the height."""
    j = lambda k: r.normal(0, wild * k)
    for i in range(min(many, 4)):
        a, up, off, bow = x + (i - 1.5) * gap + j(0.45), tall * (1 + r.normal(0, 0.04) + j(0.09)), y + j(0.8), j(0.35)
        slant = lean + r.normal(0, 0.025) + j(0.05)
        for _ in range(passes):
            plate.stroke([(a + slant * up / 2 + j(0.25), off + up / 2 + j(0.5)), (a + bow + j(0.2), off), (a - slant * up / 2 + j(0.25), off - up / 2 + j(0.5))], width * (1 + r.normal(0, 0.12)), deep * (1 + r.normal(0, 0.15)), ends, swell=0.12)
    if many > 4:
        w, t = gap * 1.5 + tall * 0.17 * over + 0.7, tall * rise + j(0.8)
        for _ in range(passes):
            plate.stroke([(x - w + j(0.4), y - t + j(0.3)), (x + j(0.6), y + j(0.5)), (x + w + j(0.4), y + t + j(0.3))], width, deep, ends, swell=0.12)


def count():
    """The left side of the slide, from the muzzle back: every hand has its own tool and its own time."""
    r = np.random.default_rng(55)
    old, used, fresh = (Plate(98, 24, 24) for _ in range(3))
    # The first had a cold chisel and all day.
    fives(old, r, -39.4, 1.5, 14.6, gap=3.5, width=1.5, deep=0.30, lean=0.03, wild=0.25, ends=(0.9, 0.7), rise=0.30)
    fives(old, r, -21.6, -0.9, 10.6, gap=3.2, width=1.35, deep=0.27, lean=0.10, wild=0.36, ends=(0.9, 0.6), rise=0.16)
    # Then somebody with a three-cornered file, small and neat, who wrote with the left hand.
    for x, y in ((-7.4, 3.7), (-6.2, -3.9)):
        fives(used, r, x, y, 5.6, gap=1.75, width=0.80, deep=0.28, lean=-0.08, wild=0.13, ends=(1, 1), over=0.7, rise=-0.24)
    # A gutting knife, in a hurry.
    fives(used, r, 7.6, 0.2, 12.6, gap=2.9, width=0.72, deep=0.24, lean=0.27, wild=0.55, passes=2, ends=(0.5, 0.03), over=1.25, rise=0.34)
    # And since the water came a nail, deep. The last count is not full yet.
    fives(fresh, r, 25.4, 0.4, 13.6, gap=3.5, width=1.05, deep=0.34, lean=0.13, wild=0.50, passes=2, ends=(0.7, 0.10), rise=0.20)
    fives(fresh, r, 41.0, -0.3, 13.0, many=3, gap=3.3, width=1.05, deep=0.34, lean=0.19, wild=0.55, passes=2, ends=(0.7, 0.10))
    # Where the nail slipped.
    fresh.stroke([(33.6, -3.6), (37.0, -5.2), (42.5, -6.1)], 0.35, 0.07, (0.6, 0.0))
    used.stroke([(11.5, -4.4), (17.0, -5.6), (22.0, -6.0)], 0.32, 0.06, (0.6, 0.0))
    for i, (q, much, chatter) in enumerate(((old, 0.05, 0.25), (used, 0.05, 0.30), (fresh, 0.07, 0.35))):
        shaky(q, i, much, chatter)
    return old, used, fresh


def scratched(plate, where, a, b_, age, turn=0.0):
    """age 0: today, bright, with a burr along the rims. 1: worn soft by eighty years of sleeves, dirt in the bottom."""
    if age > 0:
        plate.high = ndimage.gaussian_filter(plate.high, age * 0.10 * plate.fine)
    else:
        d = ndimage.distance_transform_edt(plate.high > -0.015) / plate.fine
        plate.high += 0.05 * np.exp(-((d - 0.10) / 0.07) ** 2) * (d > 0) * (0.5 + 0.5 * np.sin(np.arange(plate.w) * 0.31) ** 2)
    cut = b.lay(plate, where, a, b_, turn)[0]
    b.high += cut
    wall, floor = smooth(0.015e-3, 0.08e-3, -cut), smooth(0.13e-3, 0.27e-3, -cut)
    p.to(wall * (1 - 0.30 * age) * np.clip(0.9 + 0.25 * middle, 0, 1), tone('#cfcabf') * (1 - 0.30 * age) * (1 + 0.15 * small[..., None]), 0.33 + 0.12 * age, 1 - 0.15 * age)
    p.to(floor * (0.15 + 0.70 * age), tone('#2b2018'), 0.75, 0.35)
    if age:
        p.to(floor * smooth(0.2, 0.9, b.speck + 0.5 * middle) * 0.6 * age, tone('#5a3a26'), 0.85, 0.2)


flank = is_(SLIDE) & (nor[..., 0] < -0.85) & (X < -0.0128)
for plate, age in zip(count(), (1.0, 0.5, 0.0)):
    scratched(plate, flank, (Z + 0.0525) * 1000, (Y - 0.0191) * 1000, age)
# Where the thumb cocks it and the eye always is, the one who has it now goes on counting.
night = Plate(27, 20, 32)
r = np.random.default_rng(8)
fives(night, r, -7.4, 0.2, 9.6, gap=1.75, width=0.72, deep=0.30, lean=0.10, wild=0.24, passes=2, ends=(0.7, 0.15), over=0.75)
fives(night, r, 7.0, 0.4, 9.0, many=3, gap=1.85, width=0.72, deep=0.30, lean=0.12, wild=0.26, passes=2, ends=(0.7, 0.15))
shaky(night, 7, 0.05, 0.35)
scratched(night, is_(SLIDE) & (nor[..., 2] > 0.35) & (nor[..., 1] > 0.2) & (Z > 0.03), X * 1000, ((Y - 0.0272) * 0.76 - (Z - 0.0415) * 0.65) * 1000, 0.0)
print('  the count is in')

# ---------------------------------------------------------------- where the number and the maker's words were, the owner's
words = Plate(60, 9, 30)
words.engrave(words.text('TALLY OFFICE · No. 5', 0, 0, 2.2, gap=0.24), 0.28, 1.1)
b.letters(words, on & (part_ == FRAME) & (nor[..., 0] < -0.85) & (X < -0.0095) & ~barrel, (Z + 0.0610) * 1000, (Y - 0.0074) * 1000)
words = Plate(70, 16, 26)
words.engrave(words.text('TALLY OFFICE', 0, 2.4, 4.2, gap=0.7), 0.36, 1.1)
words.engrave(words.text('COUNT TWICE · SIGN ONCE', 0, -3.4, 2.1, gap=0.34), 0.28, 1.1)
b.letters(words, is_(SLIDE) & (nor[..., 0] > 0.85) & (X > 0.0128), -(Z + 0.062) * 1000, (Y - 0.0188) * 1000)

# ---------------------------------------------------------------- the check of a worker, let into the grip
a, h = (Z - TAG_AT[1]) * 1000, (Y - TAG_AT[0]) * 1000
far = np.hypot(a / (TAG_A * 1000), h / (TAG_B * 1000))
t = is_(TAG)
face = Plate(26, 19, 44)
ring = lambda k: [(math.cos(v) * TAG_A * 1000 * k, math.sin(v) * TAG_B * 1000 * k) for v in np.linspace(0, 2 * math.pi, 120)]
face.sink(face.mask(ring(0.905), less=[ring(0.855)]), 0.10, 0.12)
face.engrave(face.text('CHECK', 0, 4.7, 1.7, gap=0.5), 0.22, 1.2)
for word, x, y in (('5', -2.75, -1.75), ('5', 2.65, -1.25)):       # one stamp, two blows
    face.engrave(face.text(word, x, y, 7.4, 'courier-prime.woff2'), 0.42, 0.9)
for x in (-9.0, 9.0):
    d = np.hypot(*(np.stack(np.meshgrid((np.arange(face.w) + 0.5) / face.fine - face.wide / 2, face.tall / 2 - (np.arange(face.h) + 0.5) / face.fine)) - np.array([x, 0.0])[:, None, None]))
    face.high += np.where(d < 1.05, 0.22 * np.sqrt(np.clip(1 - (d / 1.10) ** 2, 0, 1)), 0) - 0.14 * np.exp(-((d - 1.12) / 0.10) ** 2)
cut = b.lay(face, t, a, h)[0]
b.high = np.where(t, cut, b.high)
b.brass(t, 0.60)
p.shade[t] = 1
low = np.where(t, np.maximum(smooth(0.03e-3, 0.22e-3, -cut), smooth(0.84, 1.0, far) * 0.55), 0)
p.to(low * 0.85, tone('#1e160d'), 0.75, 0.4)
p.to(t * smooth(0.05, 0.9, middle + 0.4 * small) * 0.55, tone('#5b431f'), 0.55, 0.9)
p.to(t * smooth(0.55, 0.25, far) * (1 - low) * 0.5 * np.clip(0.7 + 0.6 * small, 0, 1), tone('#c8a467'), 0.29, 1.0)
nicks = scratches(1500, 130, 31, along=0.2) * t
p.to(nicks * 0.55, tone('#d9bd86'), 0.36, 1.0)
b.high -= nicks * 2.5e-5
p.to(t * smooth(0.62, 1.05, 0.55 * low + 0.45 * b.speck + 0.45 * middle + 0.35 * smooth(0.6, 1.0, far)) * 0.55, tone('#4f5a45'), 0.8, 0.25)    # verdigris in the corners
gap = is_(LEFT) & (nor[..., 0] < -0.5) & (far < 1.13)
soft = gap * smooth(1.13, 1.09, far)
p.sx *= 1 - soft
p.sy *= 1 - soft
p.to(gap * smooth(1.10, 1.03, far) * 0.9, tone('#120b07'), 0.8, 0)

# ---------------------------------------------------------------- the dots of the sights: old bone, that is what they had
p.to(ndimage.gaussian_filter(dots.astype(np.float32), 0.8) * on, tone('#d9cda6') * (1 + 0.12 * small[..., None]), 0.55, 0.0)

# ---------------------------------------------------------------- cartridges
s = is_(ROUND)
lead = s & (p.base[..., 0] > 1.9 * p.base[..., 1])
base = s & (nor[..., 2] > 0.9)
r = np.linalg.norm(sheet.pos - np.median(sheet.pos[base], 0), axis=-1)
plain = base & (r > 0.0023) & (r < 0.0044)              # "9mm LUGER" stood here
p.sx[plain], p.sy[plain] = 0, 0
b.brass(s & ~lead, 0.15)
p.to(lead.astype(np.float32), tone('#8c5a41') * (1 + 0.14 * middle)[..., None], 0.33 + 0.08 * small, 1.0)
p.to(s * smooth(0.3, 1.0, middle) * 0.35, tone('#4a3520'), 0.5)

# ---------------------------------------------------------------- the walls of the well: nobody ever sees more of them than a grey shine
well = is_(FRAME) & ~barrel & ~bore & (np.abs(nor[..., 0]) > 0.85) & (np.abs(X) < 0.0074) & (Z > -0.028) & (Y < 0.0205) & ~((Z < -0.0105) & (Y < -0.016))     # not the hinge of the guard
p.to(well.astype(np.float32), tone('#3a3834') * (1 + 0.10 * broad[..., None]), 0.52 + 0.06 * broad, 1.0)
p.sx[well], p.sy[well] = 0, 0
b.high = np.where(well, ndimage.gaussian_filter(b.high, 12), b.high)

# ---------------------------------------------------------------- done
def finish():
    pictures = b.pictures()
    moving = np.isin(mesh.part, range(SLIDE, NEEDLE + 1))
    load = mesh.pick(mesh.part == ROUND)
    clip = Mesh.join(mesh.pick(mesh.part == MAG), *[Mesh(m.pos + s, m.nor, m.uv, m.part) for s, m in zip(steps, [rounder(load, load.part == ROUND, 2.5e-5, 2)] * 2 + [load] * 7)])
    bolt, foot = np.array([0, 0.031, -0.055]), np.array([0, -0.055, 0.014])
    nodes = dict(body=(mesh.pick(~moving & ~np.isin(mesh.part, (MAG, ROUND))), np.zeros(3)), bolt=(mesh.pick(moving), bolt), mag=(clip, foot))
    write(TO, 'sidearm', nodes, dict(sight=(0, SIGHT, 0.0195), muzzle=(0, BORE_Y, END), eject=(0.006, 0.034, -0.022)), pictures, (90, 95, 88))


finish()
