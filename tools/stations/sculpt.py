"""Models the round shapes of the stations: gloved hands, the bare ones that come through the windows, and who else came up in the
crate. Made here, from nothing but numbers. The gloves are those of the hands on the guns, from tools/weapons/hand.py: they are the same hands.

  pip install numpy scikit-image fast-simplification
  python3 tools/stations/sculpt.py public/stations/sculpt.bin [name ...]

With names only those are made anew, and the others stay in the file as they are. So do the gloves and boots of rubber.ts.
Then thin out what is new: node tools/stations/lighter.mjs public/stations/sculpt.bin

A shape is a distance function: smooth unions of capsules and balls. Marching cubes gives the surface, the function itself
gives the normals and how deep a point lies in a fold, so few triangles look round. Metres.

The file: u32 length of a JSON head, the head, then for each shape in it: positions (int16 x 3, times head.scale), normals
(int8 x 3), colours in sRGB and roughness (uint8 x 4), index (uint16). On a gloved hand the fourth is not how rough it is but what
it is: 1 for rubber, 0 for the sleeve. Their fine grain is made in the shader, see the kind glove in src/stations/materials.ts.
"""
import json
import struct
import sys
from pathlib import Path
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification
sys.path.append(str(Path(__file__).resolve().parents[1] / 'weapons')); sys.dont_write_bytecode = True
from hand import Glove

V = lambda *a: np.array(a, np.float64)
rng = np.random.default_rng(1961)


# ---------------------------------------------------------------- distance functions. P is (n, 3).
def ball(P, c, r):
    return np.linalg.norm(P - V(*c), axis=1) - r


def egg(P, c, r):
    q = (P - V(*c)) / V(*r)
    k = np.linalg.norm(q, axis=1)
    return k * (k - 1) / np.maximum(np.linalg.norm(q / V(*r), axis=1), 1e-9)


def rod(P, a, b, ra, rb=None):
    a, b = V(*a), V(*b)
    rb = ra if rb is None else rb
    d = b - a
    t = np.clip((P - a) @ d / (d @ d), 0, 1)
    return np.linalg.norm(P - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)


def slab(P, c, half, r):
    q = np.abs(P - V(*c)) - V(*half) + r
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r


def melt(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def cut(a, b, k):
    return -melt(-a, b, k)


def turn(P, axis, angle, about=(0, 0, 0)):
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]
    q = P - V(*about)
    c, s = np.cos(-angle), np.sin(-angle)
    out = q.copy()
    out[:, i], out[:, j] = q[:, i] * c - q[:, j] * s, q[:, i] * s + q[:, j] * c
    return out + V(*about)


def grain(P, f, seed=0):
    """Cheap smooth noise, -1..1."""
    r = np.random.default_rng(seed)
    s = np.zeros(len(P))
    for _ in range(6):
        d = r.normal(size=3)
        s += np.sin(P @ (d / np.linalg.norm(d)) * f * r.uniform(.7, 1.5) + r.uniform(0, 6.3))
    return s / 6


# ---------------------------------------------------------------- hands
GLOVE, CLOTH, SKIN = 0, 1, 2
Y = [.033, .011, -.011, -.031]  # index, middle, ring, little finger, from the thumb down
LONG = [(.043, .026, .021), (.047, .030, .022), (.044, .027, .021), (.036, .021, .019)]
THICK = [.0108, .0112, .0106, .0094]


def round_grip(R, squeeze=1.):
    """A right hand round a rod or a tin that stands along y: the palm at -x, the wrist at -z, the thumb up."""
    chains = []
    for y, long, f in zip(Y, LONG, THICK):
        y *= squeeze
        M = V(-(R + .013), y, .030 + (.004 if y > -.02 else -.002))
        chain, r = [M], R + f * .92
        at = np.pi - .05
        for l in long:
            # Along the circle until the next joint is l away.
            while True:
                p = V(np.cos(at) * r, y, np.sin(at) * r)
                if np.linalg.norm(p - chain[-1]) >= l and p[2] > -.5 and (len(chain) > 1 or at < np.pi * .8):
                    break
                at -= .01
            chain.append(p)
        chains.append(chain)
    r, thumb = R + .0115, [V(-(R + .022), .004, -.040)]
    for s, y in ((.034, .034), (.064, .037), (.088, .031)):
        a = np.pi + min(s / r, 2.9)
        thumb.append(V(np.cos(a) * r, y * squeeze, np.sin(a) * r))
    return chains, thumb, V(-(R + .028), -.002, -.058)


def flat_hand(bend=.12, fan=.10):
    """The same hand laid flat: it presses against a wall at x 0."""
    chains = []
    for i, (y, long, f) in enumerate(zip(Y, LONG, THICK)):
        a, d, p = bend, (1.2 - i) * fan, V(-.013, y, .034)
        chain = [p]
        for l in long:
            p = p + V(np.sin(a), np.sin(d) * np.cos(a), np.cos(a)) * l
            p[0] = min(p[0], -f * .93)
            chain.append(p)
            a -= bend * 1.1
        chains.append(chain)
    return chains, [V(-.022, .010, -.034), V(-.016, .046, -.008), V(-.0125, .072, .012), V(-.0105, .088, .031)], V(-.030, -.002, -.058)


def pinch():
    """Thumb and first finger hold something flat between them at the origin, the others are folded away."""
    chains = [[V(-.036, .024, .024), V(-.012, .026, .052), V(.004, .013, .034), V(.0035, .0095, .012)]]
    for y, x in ((.004, .0), (-.016, .003), (-.034, .004)):
        chains.append([V(-.037, y, .020), V(-.008 + x, y, .040), V(.006 + x, y - .002, .018), V(-.006 + x, y - .002, .004)])
    return chains, [V(-.046, .006, -.042), V(-.024, .026, -.030), V(-.008, .012, -.018), V(-.001, .001, -.0095)], V(-.052, -.002, -.060)


class Gloved:
    """A hand in a work glove and the sleeve it comes out of. bend: axis and angle of the wrist. left: the pose is that of a right hand, and this is its mirror image."""
    CUFF = .085

    def __init__(self, pose, seed, sleeve, bend, left=False):
        chains, thumb, self.wrist = pose
        self.way = turn(V(0, 0, -1)[None], bend[0], -bend[1])[0]
        self.glove, self.left, self.sleeve = Glove(self.wrist, chains, thumb, self.way, self.CUFF, seed), left, sleeve
        self.a = np.cross(self.way, V(0, 1, 0)); self.a /= np.linalg.norm(self.a); self.b = np.cross(self.way, self.a)
        r = np.random.default_rng(sum(map(ord, seed)))
        # Folds of the cloth: how far up, on which side, how deep, how wide, how slanted. More of them near the hand, where one sees them.
        self.folds = [(sleeve * r.uniform(.04, 1) ** 1.5, r.uniform(0, 6.3), r.uniform(.0028, .0062), r.uniform(.007, .016), r.uniform(-.026, .026)) for _ in range(26)]

    def rubber(self, P):
        q = P - self.wrist; z = q @ self.way; out = np.hypot(q @ self.a, q @ self.b)
        d = np.maximum(self.glove(P), z - self.CUFF + .008)
        # The rolled hems of the cuff.
        for at in (.026, .034, .042):
            d = np.minimum(d, np.hypot(out - (.0385 - .0157 * at / (self.CUFF - .024) + .0004), (z - self.CUFF + at) / 1.3) - .0016)
        return d

    def cloth(self, P):
        q = P - self.wrist; u, s = q @ self.a, q @ self.b; z = q @ self.way - (self.CUFF - .020); round_ = np.arctan2(s, u)
        r = .0400 + .006 * np.clip(z / .12, 0, 1) + .007 * np.clip((z - .12) / .4, 0, 1)
        for at, side, deep, wide, slant in self.folds:
            r = r + deep * np.exp(-((z - at - slant * np.sin(round_ - side)) / wide) ** 2) * (.35 + .65 * np.clip(np.cos(round_ - side), 0, 1))
        d = np.hypot(u, s) - r
        # It is hollow at its opening, where the cuff goes in, but not as far as that reaches: the two are one skin, and the veins find their way over it.
        return np.maximum(np.maximum(d, z - self.sleeve), np.maximum(-z, np.where(z < .009, -(np.hypot(u, s) - r + .0035), -1)))

    def __call__(self, P):
        P = P * V(-1, 1, 1) if self.left else P
        a, b = self.rubber(P), self.cloth(P)
        return np.minimum(a, b), np.where(b < a, CLOTH, GLOVE)

    def curve(self, P):
        """Over 0 where the rubber is stretched over a knuckle, under 0 in a crease."""
        return self.glove.curve(P * V(-1, 1, 1) if self.left else P)


def bare_hand(P, pose):
    """Distance, and what it is made of: the thin hand of a dead man, without a sleeve."""
    chains, thumb, wrist = pose
    d, slim = None, .78
    for chain, f, y in zip(chains, THICK, Y):
        f *= slim
        one = None
        for i in range(3):
            part = rod(P, chain[i], chain[i + 1], f * (1.09 - .07 * i), f * (1.02 - .07 * i))
            one = part if one is None else melt(one, part, .0035)
        for j in (1, 2):
            one = melt(one, ball(P, chain[j], f * 1.12), .004)
        back = rod(P, chain[0], wrist + V(0, y * .55, .012), .0125 * slim, .0150 * slim)
        one = melt(one, back, .008)
        d = one if d is None else melt(d, one, .0032)
    t = None
    for i, (ra, rb) in enumerate(((.0165, .0130), (.0125, .0118), (.0118, .0100))):
        part = rod(P, thumb[i], thumb[i + 1], ra * slim, rb * slim)
        t = part if t is None else melt(t, part, .006)
    d = melt(d, melt(t, rod(P, thumb[0], wrist, .0165 * slim, .019 * slim), .010), .009)
    d = melt(d, rod(P, wrist, wrist - V(0, 0, .024), .0175, .019), .014)
    return d, np.zeros(len(P), int) + SKIN


# ---------------------------------------------------------------- the ones outside
# A left hand that comes over the edge of a plank from outside. The edge runs along x at y 0, the plank is below it from z -.012
# to .012, the room is at +z and the thumb at -x. Thin, with thick joints: skin that has hung on its bones in the sea for years.
SEA, NAIL, RAG = 9, 10, 11
REACH = [-.040, -.0135, .0125, .0375]  # index, middle, ring, little finger
BONE = [(.052, .036, .030), (.056, .040, .031), (.053, .037, .030), (.044, .028, .025)]
LEAN = [-.10, -.02, .05, .16]  # how far each one is spread
WRIST = V(.002, .004, -.112)


def claw(shut):
    """shut 1: the fingers lie over the edge and press on the front of the plank. 0: they come over it, open."""
    chains = []
    for i, (x, long, s) in enumerate(zip(REACH, BONE, LEAN)):
        p = V(x * 1.02, .026 - .004 * abs(i - 1.2), -.040)
        chain = [p]
        # The angle under the horizontal of each bone. Every finger does it a little otherwise.
        grip = ((-.10, 1.30, 1.74), (.00, 1.24, 1.66), (-.06, 1.36, 1.70), (-.16, 1.12, 1.82))[i]
        wide = ((-.42, .22, .85), (-.52, .10, .62), (-.44, .20, .80), (-.30, .38, 1.05))[i]
        for l, a, b in zip(long, grip, wide):
            t = b + (a - b) * shut
            lean = s * (2.1 - 1.1 * shut)
            p = p + V(np.sin(lean) * (np.cos(t) if t < 1.2 else .35), -np.sin(t), np.cos(t)) * l
            chain.append(p)
        if shut:
            for j in (2, 3):  # on the wood, not in it
                chain[j][2] = max(chain[j][2], .012 + .0088)
        chains.append(chain)
    thumb = [V(-.030, .004, -.088), V(-.052, -.010, -.062), V(-.056, -.036, -.040), V(-.046, -.060, -.024)]
    if not shut:
        thumb = [V(-.030, .004, -.088), V(-.062, .004, -.066), V(-.078, -.006, -.034), V(-.080, -.018, -.006)]
    return chains, thumb


def sea_hand(P, shut):
    chains, thumb = claw(shut)
    d, nails = None, np.full(len(P), 1.)
    for i, chain in enumerate(chains):
        f, one = (.0086, .0088, .0084, .0076)[i], None
        for j in range(3):
            part = rod(P, chain[j], chain[j + 1], f * (.98 - .08 * j), f * (.92 - .10 * j))
            one = part if one is None else melt(one, part, .003)
        for j, r in ((0, 1.32), (1, 1.26), (2, 1.13)):
            one = melt(one, ball(P, chain[j], f * r), .0045)
        # The bone behind it, with a hollow on each side, and the sinew that stands out over it.
        back = WRIST + V((REACH[i]) * .36, .006, .010)
        one = melt(one, rod(P, chain[0], back, .0088, .0110), .007)
        one = melt(one, rod(P, chain[0] + V(0, .0062, -.004), back + V(0, .0080, 0), .0030, .0026), .004)
        d = one if d is None else melt(d, one, .0040)
        way = chain[3] - chain[2]
        way = way / np.linalg.norm(way)
        side = np.cross(way, V(1, 0, 0))
        side = side / np.linalg.norm(side) * (1 if side[2] + side[1] > 0 else -1)
        nails = np.minimum(nails, egg(P, chain[3] + side * f * .52 + way * .0035, (f * .62, .0062 if abs(way[1]) < .7 else .0092, .0062 if abs(way[1]) > .7 else .0092)))
    t = None
    for j, (ra, rb) in enumerate(((.0125, .0105), (.0098, .0088), (.0090, .0072))):
        part = rod(P, thumb[j], thumb[j + 1], ra, rb)
        t = part if t is None else melt(t, part, .004)
    t = melt(t, ball(P, thumb[2], .0112), .004)
    palm = melt(rod(P, V(-.026, .006, -.052), WRIST + V(-.010, 0, .012), .0105, .0130), rod(P, V(.026, .006, -.052), WRIST + V(.010, 0, .012), .0105, .0125), .012)
    d = melt(melt(d, palm, .010), t, .010)
    d = melt(d, melt(rod(P, WRIST + V(-.011, 0, .010), WRIST + V(-.009, 0, -.02), .0145, .0140), rod(P, WRIST + V(.012, .002, .008), WRIST + V(.011, 0, -.02), .0130, .0130), .010), .012)
    d = melt(d, ball(P, WRIST + V(.019, .010, -.004), .0085), .008)  # the knob of the wrist
    d = d + .0006 * grain(P, 210, 21)
    k = np.where(nails < d + .0004, NAIL, SEA)
    return np.minimum(d, nails), k


def sea_arm(P):
    """Goes on from the wrist at the origin along -z: two bones under the skin, and what is left of a sleeve."""
    z = -P[:, 2]
    d = melt(rod(P, V(-.010, 0, .012), V(-.013, .002, -.33), .0135, .0215), rod(P, V(.011, 0, .012), V(.014, -.002, -.33), .0125, .0205), .016)
    d = melt(d, rod(P, V(-.002, .010, -.02), V(-.004, .016, -.26), .0040, .0060), .010)
    a = np.arctan2(P[:, 1], P[:, 0])
    hem = .105 + .022 * np.sin(a * 2 + 1.1) + .016 * np.sin(a * 5 + .4) + .008 * np.sin(a * 11)
    fold = .0042 * np.sin(z * 70 + 1.8 * np.sin(a * 2)) + .0026 * np.sin(a * 6 + z * 25) + .002 * grain(P, 70, 22)
    R = np.hypot(P[:, 0], (P[:, 1] + .006 * np.clip((z - .1) / .1, 0, 1)) * .94)
    sleeve = np.abs(R - (.040 + .055 * np.clip(z - .10, 0, .3) + fold)) - .0030
    sleeve = np.maximum(np.maximum(sleeve, (hem - z) * .8), z - .335)
    end = np.maximum(np.maximum(R - (.050 + fold), z - .335), .30 - z)
    sleeve = np.minimum(sleeve, end)
    return np.minimum(d, sleeve), np.where(sleeve < d, RAG, SEA)


# ---------------------------------------------------------------- the one from 1961
def drowned(P):
    """Sits in the crate with bent back, looks up, and one arm hangs over the edge. The rim of the crate is at y .2, z .3."""
    # The head is modelled upright round its own middle, then laid back and to the side.
    H = turn(turn(P - V(-.03, .47, .10), 'z', .24), 'x', .20)
    x, ax = H[:, 0], np.abs(H[:, 0])
    S = np.column_stack([ax, H[:, 1], H[:, 2]])
    h = egg(H, (0, .03, -.012), (.074, .092, .092))
    h = melt(h, egg(H, (0, -.045, .022), (.047, .058, .056)), .030)
    h = melt(h, rod(S, (.0, .036, .070), (.052, .028, .046), .011), .014)  # brow
    h = melt(h, rod(S, (.034, -.014, .058), (.060, -.004, .018), .0085), .013)  # cheek bone
    h = cut(h, egg(S, (.031, .010, .086), (.0185, .0140, .024)), .010)  # sockets
    h = cut(h, egg(S, (.050, -.044, .046), (.016, .028, .024)), .016)  # hollow cheeks
    h = melt(h, rod(H, (0, .018, .076), (0, -.014, .097), .0058, .0088), .009)  # nose
    h = melt(h, ball(S, (.0085, -.017, .087), .0062), .005)
    h = melt(h, egg(H, (0, -.087, .052), (.020, .014, .018)), .014)  # chin
    lips = np.hypot((np.hypot(H[:, 0] / 1.05, (H[:, 1] + .050) / 1.0) - .0165), (H[:, 2] - .077 + 8 * x ** 2)) - .0042
    h = melt(h, lips, .006)
    h = cut(h, egg(H, (0, -.050, .078), (.0150, .0165, .034)), .004)  # the mouth stands open
    eye = ball(S, (.031, .011, .062), .0128)
    teeth = np.maximum(np.abs(np.hypot(H[:, 0], H[:, 2] - .046) - .0235) - .002, np.abs(H[:, 1] + .0385) - .0045) + .0006 * np.sin(np.arctan2(H[:, 0], H[:, 2] - .046) * 26)
    head = np.minimum(np.minimum(h, eye), teeth)
    neck = rod(P, (-.03, .42, .06), (0, .27, .0), .044, .052) + .0022 * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 7)
    head = melt(head, neck, .018)
    # The coat: heavy wool, soaked, that hangs from the shoulders.
    hang = .006 * np.sin(np.arctan2(P[:, 0], P[:, 2] + .05) * 9 + P[:, 1] * 9) * np.clip((.24 - P[:, 1]) / .2, 0, 1) + .003 * grain(P, 60, 3)
    # Folds: sharp ridges with soft valleys, deepest where the sleeve bends and where it is pulled in at the waist.
    ridge = 1 - np.abs(np.sin(P[:, 1] * 62 + 2.2 * grain(P, 22, 11) + P[:, 0] * 14))
    hang = hang - .0075 * ridge ** 2 * np.clip(.35 + grain(P, 14, 12), 0, 1)
    coat = egg(P, (0, .02, -.03), (.215, .27, .135))
    coat = melt(coat, rod(P, (-.155, .235, -.02), (.155, .225, -.01), .066, .064), .05)
    left = melt(rod(P, (-.185, .215, -.01), (-.235, .02, .10), .056, .046), rod(P, (-.235, .02, .10), (-.12, -.06, .20), .046, .038), .02)
    elbow, cuff = V(.262, .243, .205), V(.250, .095, .368)
    right = melt(rod(P, (.175, .222, .0), elbow, .058, .046), rod(P, elbow, cuff, .045, .043), .016)
    coat = melt(melt(coat, left, .03), right, .03) + hang
    collar = np.abs(np.hypot(P[:, 0] * .92 + .008, P[:, 2] - .012) - (.076 + .55 * np.clip(P[:, 1] - .255, 0, .06))) - .0065
    coat = melt(coat, np.maximum(collar, np.maximum(P[:, 1] - .318 + .5 * np.clip(P[:, 2] - .03, 0, .1) - .010 * np.sin(P[:, 0] * 20), .235 - P[:, 1])), .010)
    coat = np.maximum(coat, -.16 - P[:, 1])
    # The hand that hangs out: the flat hand, turned so that its fingers point down.
    Q = turn(P - (cuff + V(-.002, -.070, -.022)), 'x', np.pi / 2 + .12)
    Q = turn(Q, 'z', -np.pi / 2)
    fingers, _ = bare_hand(Q, DEAD)
    # Hair: a wet cap and locks that stick to the face.
    a = np.arctan2(H[:, 0], H[:, 2] - .01)
    cap = egg(H, (0, .036, -.016), (.080, .096, .097)) + .0022 * np.sin(a * 34 + H[:, 1] * 30) + .0016 * np.sin(a * 13)
    line = .052 - 1.0 * np.maximum(-H[:, 2] + .03, 0) * 1.3 - .016 * np.sin(a * 5 + 1)
    hair = np.maximum(cap, line - H[:, 1])
    for lock in LOCKS:
        one = None
        for i in range(len(lock) - 1):
            part = rod(H * V(1, 1, 1), lock[i], lock[i + 1], .0052 - .0011 * i, .0052 - .0011 * (i + 1))
            one = part if one is None else melt(one, part, .003)
        hair = melt(hair, one, .004)
    # It lies flat on the cloth, whatever shape the cloth has: strands seen from the front, as thick as a leaf.
    weed, F = np.full(len(P), 1.), P * V(1, 1, 0)
    for strand in WEED:
        for i in range(len(strand) - 1):
            weed = np.minimum(weed, rod(F, strand[i], strand[i + 1], .0085 - .0005 * i))
    weed = np.maximum(np.maximum(weed, coat - .005), -.02 - P[:, 2])
    d = np.minimum(np.minimum(np.minimum(np.minimum(head, coat), fingers), hair), weed)
    k = np.select([weed <= d, hair <= d, eye <= d, teeth <= d, coat <= d], [8, 4, 5, 6, 3], SKIN)
    k = np.where((k == SKIN) & (egg(H, (0, -.050, .070), (.0165, .0180, .036)) < .0005) & (H[:, 1] > -.08), 7, k)
    return d, k


def droop():
    chains = []
    for i, (y, long) in enumerate(zip(Y, LONG)):
        a, p = -.05 + .08 * i, V(-.013, y, .034)
        chain = [p]
        for l in long:
            p = p + V(np.sin(a), (1.2 - i) * .05, np.cos(a)) * l * 1.06
            chain.append(p)
            a += .30 + .05 * i
        chains.append(chain)
    return chains, [V(-.022, .010, -.034), V(-.010, .040, -.004), V(.000, .052, .022), V(.008, .056, .044)], V(-.030, -.002, -.058)


DEAD = droop()


def locks():
    out = []
    for i in range(17):
        a = (i / 16 - .5) * 4.6 + rng.uniform(-.1, .1)
        l, w = rng.uniform(.07, .15) + .05 * abs(a) / 2.3, rng.uniform(-.25, .25)
        pts, r = [], .088
        for j in range(5):
            u = j / 4
            b = a + w * u * .5
            y = .070 - u * l
            # Follows the face: narrower towards the chin.
            rr = r - .020 * np.clip((.02 - y) / .10, 0, 1) + .004 * u
            pts.append(V(np.sin(b) * rr * .86, y, np.cos(b) * rr * 1.02 - .008))
        out.append(pts)
    return out


LOCKS = locks()


def weeds():
    out = []
    for i in range(9):
        x, sway = rng.uniform(-.19, .12), rng.uniform(-.05, .05)
        pts = []
        for j in range(9):
            u = j / 8
            pts.append(V(x + sway * u + .014 * np.sin(u * 9 + i), .30 - .30 * u * (.55 + .05 * i), 0))
        out.append(pts)
    return out


WEED = weeds()

# ---------------------------------------------------------------- what they are made of: colour and roughness
TONE = {SKIN: ('77837a', .34), 3: ('3a372a', .55), 4: ('17150f', .28), 5: ('cfd3c4', .12), 6: ('a49a78', .4), 7: ('1c0f0f', .3), 8: ('2f3a17', .22),
        SEA: ('b4bcab', .30), NAIL: ('3b3a2c', .22), RAG: ('2c2f2a', .42)}


def fit(x, lo, hi):
    return np.clip((x - lo) / (hi - lo), 0, 1)


def arm_of(P, N, fn, k):
    """The paint of a gloved hand, that of the hands on the guns (rubber and oilskin in tools/weapons/kit.py): rubbed pale over the knuckles, fish, oil and rust in the creases."""
    mix = lambda t, a, b: a + (b - a) * np.reshape(t, (-1, 1))
    hollow = np.zeros(len(P))
    for h, w in ((.004, .30), (.012, .40), (.030, .30)):
        hollow += w * (1 - np.clip(fn(P + N * h)[0] / h, 0, 1))
    curve, cloud = fn.curve(P), lambda f, seed: .5 + .5 * grain(P, f, seed) * 1.5
    rubber = mix(cloud(130, 5), V(.013, .062, .128), V(.028, .104, .190))
    rubber = mix(fit(curve, .55, 1.1) * fit(cloud(420, 6), .25, .7), rubber, V(.058, .158, .245))
    rubber = mix(np.minimum(.6 * np.maximum(fit(-curve, -.02, .6), .8 * fit(hollow, .1, .6)) + .2 * fit(cloud(160, 9), .5, .75), .88), rubber, V(.013, .012, .011))
    cloth = mix(cloud(75, 7), V(.034, .045, .030), V(.072, .085, .052))
    c = np.where((k == GLOVE)[:, None], mix(fit(hollow, .40, 1.), rubber, V(.003, .005, .007)), mix(fit(hollow, .2, .95), cloth, V(.008, .009, .007)))
    c = np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
    return np.clip(np.column_stack([c, k == GLOVE]), 0, 1)


def skin_of(P, N, fn, k):
    if isinstance(fn, Gloved):
        return arm_of(P, N, fn, k)
    out = np.zeros((len(P), 4))
    # How deep in a fold: the distance function a little way out, compared with an open surface.
    ao = np.ones(len(P))
    for h, w in ((.004, .35), (.012, .4), (.035, .35)):
        ao -= w * (1 - np.clip(fn(P + N * h)[0] / h, 0, 1))
    ao = np.clip(ao, 0, 1)
    for i in np.unique(k):
        tone, rough = TONE[int(i)]
        c = V(*(int(tone[j:j + 2], 16) / 255 for j in (0, 2, 4)))
        m = k == i
        v = 1 + .10 * grain(P[m], 90, 5) + .08 * grain(P[m], 31, 6)
        rgb = c * v[:, None]
        if i == SKIN:  # blotches of purple and green under the skin
            s = np.clip(grain(P[m], 48, 8) * 1.4, -1, 1)[:, None]
            rgb = rgb * (1 + s * V(.10, -.10, .02))
        if i == SEA:  # white and swollen, blue over the joints, brown where it has begun to go
            s = np.clip(grain(P[m], 42, 23) * 1.6, 0, 1)[:, None]
            b = np.clip(grain(P[m], 75, 24) * 1.7 - .35, 0, 1)[:, None]
            rgb = rgb * (1 - .30 * s * V(1.0, .55, .35)) * (1 - .42 * b * V(.55, .85, 1.0))
        out[m, :3] = rgb * (.30 + .70 * ao[m])[:, None]
        out[m, 3] = rough + .10 * grain(P[m], 70, 7)
    return np.clip(out, 0, 1)


SHAPES = {
    # name: function, lowest corner, highest corner, voxel, triangles
    'grip': (Gloved(round_grip(.0155), 'grip', .32, ('x', -.45)), (-.13, -.34, -.48), (.05, .075, .08), .0010, 8000),
    # Its arm reaches up to a plank, so more of it is in view: it goes back towards the shoulder.
    'palm': (Gloved(flat_hand(), 'palm', .52, ('y', 1.05), left=True), (-.04, -.10, -.48), (.70, .12, .15), .0010, 9000),
    'hold': (Gloved(round_grip(.0405, 1.04), 'hold', .32, ('x', -.70), left=True), (-.08, -.42, -.48), (.15, .08, .11), .0010, 8000),
    # The same hand round the widest tin, Ironbelly, instead of a stretched one: its fingers are as thick as those of the other hand.
    'hug': (Gloved(round_grip(.0517, 1.12), 'hug', .32, ('x', -.70), left=True), (-.08, -.42, -.48), (.17, .08, .13), .0010, 8000),
    'pinch': (Gloved(pinch(), 'pinch', .32, ('x', -.35)), (-.14, -.30, -.49), (.05, .075, .08), .0010, 8000),
    'claw': (lambda P: sea_hand(P, 1), (-.085, -.10, -.150), (.075, .060, .060), .0014, 2200),
    'reach': (lambda P: sea_hand(P, 0), (-.110, -.10, -.150), (.100, .085, .110), .0014, 2200),
    'forearm': (sea_arm, (-.075, -.075, -.345), (.075, .075, .035), .0018, 1100),
    'drowned': (drowned, (-.34, -.17, -.21), (.36, .62, .47), .0033, 9500),
}


def build(name):
    fn, lo, hi, step, many = SHAPES[name]
    # Coarse first, then fine only where the surface can be: the rest of the box is empty or solid.
    B = 6
    blocks = [np.arange(a, b, step * B) for a, b in zip(lo, hi)]
    shape = [len(a) * B + 1 for a in blocks]
    mids = np.stack(np.meshgrid(*[a + step * B / 2 for a in blocks], indexing='ij'), -1).reshape(-1, 3)
    far = fn(mids)[0]
    d = np.repeat(np.repeat(np.repeat(np.sign(far).reshape([len(a) for a in blocks]), B, 0), B, 1), B, 2)
    d = np.pad(d, ((0, 1),) * 3, mode='edge')
    i = np.stack(np.meshgrid(*[np.arange(len(a)) for a in blocks], indexing='ij'), -1).reshape(-1, 3)[np.abs(far) < step * B * 1.5]
    o = np.stack(np.meshgrid(*[np.arange(B + 1)] * 3, indexing='ij'), -1).reshape(-1, 3)
    for part in np.array_split(i, max(1, len(i) // 600)):
        at = (part[:, None] * B + o[None]).reshape(-1, 3)
        d[at[:, 0], at[:, 1], at[:, 2]] = fn(at * step + V(*lo))[0]
    assert d.shape == tuple(shape)
    p, f, _, _ = marching_cubes(d, 0, spacing=(step,) * 3)
    p += V(*lo)
    p, f = fast_simplification.simplify(p.astype(np.float32), f.astype(np.int32), target_count=many, agg=4)
    p = p.astype(np.float64)
    e = 6e-4
    n = np.column_stack([fn(p + V(*(e if i == j else 0 for j in range(3))))[0] - fn(p - V(*(e if i == j else 0 for j in range(3))))[0] for i in range(3)])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    # Outward winding.
    c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    if (np.einsum('ij,ij->i', c, n[f].mean(1)) > 0).mean() < .5:
        f = f[:, ::-1]
    k = fn(p - n * 4e-4)[1]
    print(name, len(p), 'points', len(f), 'triangles', p.min(0).round(3), p.max(0).round(3))
    return p, n, skin_of(p, n, fn, k), f


if __name__ == '__main__':
    out, only = sys.argv[1], sys.argv[2:]
    scale, head, body, old = 1 / 40000, [], b'', {}
    if only or Path(out).exists():
        file = open(out, 'rb').read()
        at = 4 + struct.unpack('<I', file[:4])[0]
        for s in json.loads(file[4:at])['shapes']:
            size = sum(b + -b % 4 for b in (s['points'] * 6, s['points'] * 3, s['points'] * 4, s['corners'] * 2))
            old[s['name']] = s, file[at:at + size]
            at += size
    for name in SHAPES:
        if only and name not in only:
            if name in old:
                head.append(old[name][0])
                body += old[name][1]
            continue
        p, n, c, f = build(name)
        head.append({'name': name, 'points': len(p), 'corners': f.size})
        for a in (np.round(p / scale).astype('<i2'), np.round(n * 127).astype('i1'), np.round(c * 255).astype('u1'), f.astype('<u2')):
            b = a.tobytes()
            body += b + b'\0' * (-len(b) % 4)
    # What rubber.ts has put there.
    for name in old:
        if name not in SHAPES:
            head.append(old[name][0])
            body += old[name][1]
    j = json.dumps({'scale': scale, 'shapes': head}).encode()
    j += b' ' * (-len(j) % 4)
    open(out, 'wb').write(struct.pack('<I', len(j)) + j + body)
    print(out, 4 + len(j) + len(body), 'bytes')
