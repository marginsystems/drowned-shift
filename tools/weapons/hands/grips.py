"""The grips. Each one is worked out against the shape it holds: the hand is laid on roughly, and then all its joints and its place are moved until
the pads touch, and nothing goes through anything.

A held thing lies in the space of `hold`, which has the axes of a gun: -z to the muzzle, y up, x to the right. All of this is for the right hand; the
left one is its mirror image, so a shape for the left hand is written down here as the mirror shows it.
"""
import numpy as np
from scipy.optimize import least_squares

import rig
from body import AXES, FINGERS, edge
from mesh import unit

MM = 1000.0


# --- Shapes: how far a point (in mm) lies outside of each. ---
def box(mid, size, r=2.0, tilt=0.0):
    """A block with round edges. `tilt`: how far its foot is swung back, in degrees, around the x axis."""
    mid, half, t = np.array(mid, float), np.array(size, float) / 2 - r, np.radians(tilt)
    c, s = np.cos(t), np.sin(t)

    def d(p):
        q = p - mid
        q = np.stack([q[..., 0], c * q[..., 1] - s * q[..., 2], s * q[..., 1] + c * q[..., 2]], -1)
        e = abs(q) - half
        return np.linalg.norm(np.maximum(e, 0), axis=-1) + np.minimum(e.max(-1), 0) - r
    return d


def rod(a, b, r, flat=1.0):
    """A round bar from a to b, its ends cut off straight and their edges a little round."""
    a, b = np.array(a, float), np.array(b, float)
    way, long = unit(b - a), np.linalg.norm(b - a)

    def d(p):
        t = (p - a) @ way
        out = np.linalg.norm(p - a - t[..., None] * way, axis=-1) - r + flat
        end = abs(t - long / 2) - long / 2 + flat
        return np.hypot(np.maximum(out, 0), np.maximum(end, 0)) + np.minimum(np.maximum(out, end), 0) - flat
    return d


def ball(mid, r):
    return lambda p: np.linalg.norm(p - np.array(mid, float), axis=-1) - r


def all_of(*shapes):
    return lambda p: np.min([s(p) for s in shapes], axis=0)


# --- The places on a hand that touch. ---
class Pads:
    def __init__(self, parts):
        tag, places = [], []
        for p in parts:
            if p.name in ('sleeve', 'cuff', 'wrist', 'wrap'):
                continue
            if p.name in ('back', 'palm', 'thumb') and 'scale' in p.more:
                keep = np.ones(len(p.p), bool)
                keep[-1] = True
            places.append(p.p)
            tag += [('leather' if 'scale' in p.more else 'skin')] * len(p.p)
        p = np.concatenate(places)
        _, first = np.unique(np.round(p, 6), axis=0, return_index=True)
        first.sort()
        self.p, self.leather = p[first], np.array(tag)[first] == 'leather'
        self.w = rig.weights(self.p)
        self.set = {}
        near = {k: rig.along(k, self.p) for k in FINGERS}
        for k in FINGERS:
            a = AXES[k]
            s, d = near[k]
            own = d < (0.021 if k == 'thumb' else 0.0135)
            for o in FINGERS:
                if o != k:
                    own &= d <= near[o][1] + (0.0 if k != 'thumb' else 0.002)
            c = a.point(np.clip(s, 0, a.at[3]))
            y, z, x = a.frame(np.clip(s, 0, a.at[3]))
            r = unit(self.p - c - y * (((self.p - c) * y).sum(1))[:, None])
            under = (r * z).sum(1) < -0.55
            tip = s > a.at[2] + 0.004
            mid = (s > a.at[1] + 0.004) & (s < a.at[2] - 0.003)
            low = (s > a.at[0] + 0.016) & (s < a.at[1] - 0.004)
            self.set[f'{k} 3'], self.set[f'{k} 2'], self.set[f'{k} 1'] = own & under & tip, own & under & mid, own & under & low
            self.set[f'{k} side'] = own & (s > a.at[1]) & ((r * x).sum(1) * (-1 if k != 'thumb' else 1) > 0.5)
            self.set[f'{k} all'] = own & (s > a.at[1] - 0.01)
            self.set[f'{k} end'] = own & (s > a.at[3] - 0.004)
        x, y, z = self.p.T
        under = self.leather & (z < 0)
        self.set['palm'] = under & (y > 0.040) & (y < 0.085) & (x > -0.03) & (x < 0.035)
        self.set['heel'] = under & (y > 0.004) & (y < 0.045) & (x > -0.02) & (x < 0.035)
        self.set['ball'] = under & (np.linalg.norm(self.p - [-0.038, 0.038, -0.032], axis=1) < 0.016)
        self.set['web'] = self.leather & (np.linalg.norm(self.p - [-0.034, 0.063, -0.012], axis=1) < 0.013)
        self.set['knuckles'] = under & (y > 0.080) & (y < 0.105)
        self.index = {k: np.flatnonzero(v) for k, v in self.set.items()}
        # For the search every third corner is enough; the measuring takes them all.
        keep = np.zeros(len(self.p), bool)
        keep[::3] = True
        self.some = np.flatnonzero(keep)


#: Bones as round bars, so that fingers do not go through each other: joints and how thick, in mm.
THICK = {'index': (10.5, 9.3, 8.3), 'middle': (10.5, 9.5, 8.5), 'ring': (10, 9.0, 8.0), 'little': (9.5, 7.8, 7.0), 'thumb': (15, 12.5, 11)}
#: How far each angle may go, in degrees, in the order of rig.PARTS.
LOW = np.array([-2] + [-12, -14, 0, -4] * 4 + [-30, -30, -45, -12, -14.0])
HIGH = np.array([14] + [92, 14, 108, 72] * 4 + [55, 50, 45, 62, 75.0])


def between(a, b, c, d):
    """The least distance of two lines from a to b and from c to d."""
    u, v, w = b - a, d - c, a - c
    A, B, C, D, E = u @ u, u @ v, v @ v, u @ w, v @ w
    n = A * C - B * B
    s = np.clip((B * E - C * D) / n, 0, 1) if n > 1e-9 else 0.0
    t = np.clip((B * s + E) / C, 0, 1)
    s = np.clip((B * t - D) / A, 0, 1)
    return np.linalg.norm(w + s * u - t * v)


def bars(world):
    out = []
    for k in FINGERS:
        pts = [world[rig.AT[f'{k}{i}']][:3, 3] * MM for i in (1, 2, 3)]
        m = world[rig.AT[f'{k}3']]
        pts.append((m[:3, 3] + m[:3, 1] * (AXES[k].at[3] - AXES[k].at[2])) * MM)
        out += [(k, i, pts[i], pts[i + 1], THICK[k][i]) for i in range(3)]
    return out


PAIRS = None


def clash(world):
    """How deep bones lie in each other, for each pair that could meet."""
    global PAIRS
    b = bars(world)
    if PAIRS is None:
        order = {k: i for i, k in enumerate(FINGERS)}
        PAIRS = [(i, j) for i in range(15) for j in range(i) if b[i][0] != b[j][0] and (abs(order[b[i][0]] - order[b[j][0]]) == 1 or 'thumb' in (b[i][0], b[j][0])) and not (b[i][1] == 0 and b[j][1] == 0) and not (b[i][0] == 'thumb' and b[i][1] == 0)]
    return np.array([max(0.0, (b[i][4] + b[j][4]) - 1.2 - between(b[i][2], b[i][3], b[j][2], b[j][3])) for i, j in PAIRS])


def lay(fingers, back, at, on=(0, 0, 0)):
    """The place of `hold` in the hand: where the fingers point and where the back of the hand looks, in the space of the thing, and which point of the
    hand (mm) lies on which point of the thing."""
    y = unit(np.array(fingers, float))
    z = unit(np.array(back, float) - y * (np.array(back, float) @ y))
    m = np.eye(4)
    m[:3, :3] = np.stack([np.cross(y, z), y, z])
    m[:3, 3] = (np.array(at, float) - m[:3, :3] @ np.array(on, float)) / MM
    return m


def shift(m, v):
    """Moves (mm) and turns (degrees) a place a little."""
    out = m.copy()
    out[:3, 3] += v[:3] / MM
    r = np.radians(v[3:])
    out[:3, :3] = rig.turn(2, r[2]) @ rig.turn(1, r[1]) @ rig.turn(0, r[0]) @ out[:3, :3]
    return out


class Grip:
    """`touch`: which pads must lie on the shape, and how much each matters. `free`: how far hand and thing may move against each other.
    `near`: where on the thing the middle of a pad should come to lie (mm), and how much that matters."""

    def __init__(self, shape, start, hold, touch, free=(12, 12, 12, 14, 14, 14), extra=None, stay=0.018, near=None, like=None, own=None, over=None):
        self.shape, self.start, self.hold, self.touch, self.extra, self.stay, self.near = shape, start, hold, touch, extra or [], stay, near or {}
        self.free = np.array(free, float)
        #: The grip this one starts from, and which of its angles start as written here all the same.
        self.like, self.own = like, own
        #: The grip of the other hand that this one closes around.
        self.over = over

    def solve(self, pads, tries=4, seed=3, begin=None):
        if self.over:
            self.shape = all_of(self.shape, other(*begin))
        elif begin is not None:
            q, m = begin
            q = np.array(q)
            if self.own:
                q[self.own] = self.start[self.own]
            self.start = q
            self.hold = m
        rng = np.random.default_rng(seed)
        names = list(self.touch)
        groups = [pads.index[k] for k in names]
        use = np.unique(np.concatenate([pads.some, *groups, *(pads.index[k] for _, k, _ in self.extra), *(pads.index[k] for k in self.near)]))
        back = {v: i for i, v in enumerate(use)}
        groups = [np.array([back[i] for i in g]) for g in groups]
        p, w = pads.p[use], pads.w[use]
        shapes = [(s, np.array([back[i] for i in pads.index[k]]), k2) for s, k, k2 in self.extra]
        share = np.array([self.touch[k] for k in names])
        spots = [(np.array([back[i] for i in pads.index[k]]), np.array(at, float), k2) for k, (at, k2) in self.near.items()]

        def cost(v, press=1.1):
            q, m = v[:22], shift(self.hold, v[22:])
            world = rig.pose(q)
            x = rig.bend(p, w, world)
            y = (x - m[:3, 3]) @ m[:3, :3] * MM
            d = self.shape(y)
            gap = []
            for g, k in zip(groups, share):
                e = np.sort(d[g])[:max(3, len(g) // 6)]
                gap.append(k * (e.mean() + 0.2))
            for s, g, k in shapes:
                e = np.sort(s(y[g]))[:max(3, len(g) // 6)]
                gap.append(k * (e.mean() + 0.2))
            spot = [k * (y[g].mean(0) - at) for g, at, k in spots]
            deep = np.maximum(0, -d - 0.35)
            deep = np.sqrt(np.bincount(np.argmax(w, 1), deep ** 2, len(rig.BONES))) * press
            f = q[1:17].reshape(4, 4)
            calm = [0.03 * (f[:, 3] - 0.62 * f[:, 2]), 0.05 * f[:, 1], 0.03 * np.diff(f[:, 0]), 0.02 * np.diff(f[:, 2])]
            over = np.maximum(0, q - HIGH) + np.maximum(0, LOW - q)
            return np.concatenate([gap, *spot, deep, clash(world) * 1.0, np.concatenate(calm), self.stay * (q - self.start), over * 0.8, v[22:] / self.free * 0.55])

        best = None
        for t in range(tries):
            v0 = np.concatenate([self.start + (rng.normal(0, 6, 22) if t else 0), rng.normal(0, 2, 6) if t else np.zeros(6)])
            r = least_squares(cost, v0, method='trf', x_scale=np.concatenate([np.full(22, 10.0), np.full(3, 4.0), np.full(3, 6.0)]), diff_step=1e-3, max_nfev=60)
            if best is None or r.cost < best.cost:
                best = r
        # Once more from there, with the metal harder than before.
        for press in (2.5, 6.0):
            best = least_squares(cost, best.x, method='trf', x_scale=np.concatenate([np.full(22, 10.0), np.full(3, 4.0), np.full(3, 6.0)]), diff_step=1e-3, max_nfev=40, kwargs={'press': press})
        q, m = best.x[:22], shift(self.hold, best.x[22:])
        return q, m, best.cost

    def measure(self, pads, q, m):
        """The gap of each pad that must touch, and how deep the deepest corner of skin or leather lies in the thing. In mm, over all corners."""
        x = rig.bend(pads.p, pads.w, rig.pose(q))
        y = (x - m[:3, 3]) @ m[:3, :3] * MM
        d = self.shape(y)
        gaps = {k: float(max(0, d[pads.index[k]].min())) for k in self.touch}
        for s, k, _ in self.extra:
            gaps[k + ' *'] = float(max(0, s(y[pads.index[k]]).min()))
        i = int(d.argmin())
        return gaps, float(max(0, -d.min())), rig.NAMES[int(np.argmax(pads.w[i]))], float(clash(rig.pose(q)).max())


def hand(cup, index, middle, ring, little, thumb):
    return np.array([cup, *index, *middle, *ring, *little, *thumb], float)


FIST = [(60, 0, 75, 45), (62, 0, 78, 45), (64, 0, 78, 45), (66, -2, 74, 45)]
ALL = {f'{k} {i}': s for k in FINGERS[:4] for i, s in ((1, 0.5), (2, 0.8), (3, 1.0))}
THREE = {k: v for k, v in ALL.items() if not k.startswith('index')}
AHEAD, UP, RIGHT = np.array([0, 0, -1.0]), np.array([0, 1.0, 0]), np.array([1.0, 0, 0])


#: The thumb stretched out beside the first finger.
ASIDE = np.array([-12, 0, 0, 0, 0.0])


def shapes():
    """The things of the right size, for the tests and the pictures too. In mm."""
    grip = box((0, -30, 9), (30, 104, 48), 11, 14)
    frame = box((0, 34, -52), (26, 26, 190), 4)
    guard = all_of(rod((0, -8, -32), (0, -8, -74), 2.5), rod((0, -8, -74), (0, 24, -80), 2.5))
    trigger = box((0, 9, -41), (8, 22, 7), 2.5)
    stock = box((0, -34, 12), (36, 104, 46), 13, 22)
    body = box((0, 36, -60), (44, 34, 230), 6)
    return {
        'pistol': all_of(grip, frame, guard), 'pistol_trigger': all_of(grip, frame, guard, trigger),
        'rifle': all_of(stock, body, guard), 'rifle_trigger': all_of(stock, body, guard, trigger),
        'foreend': rod((0, 0, 110), (0, 0, -110), 22), 'mag_hold': box((0, -20, 0), (26, 170, 62), 4), 'mag_push': box((0, 60, 0), (26, 120, 62), 4),
        'bolt': all_of(rod((-46, 0, 0), (0, 0, 0), 4.5), ball((0, 0, 0), 8.5)), 'cartridge': rod((0, 0, 30), (0, 0, -42), 6),
        'shell_push': rod((0, 0, 32), (0, 0, -32), 10.2), 'lever': rod((0, 90, 0), (0, -90, 0), 8), 'break_open': box((0, 0, 0), (48, 42, 200), 16),
        'knife': box((0, 0, 0), (22, 30, 130), 10)}


def other(q, m):
    """The hand that holds the pistol already, as round bars, for the hand that closes around it. Seen in the mirror, like all that is for the left."""
    out = []
    for _, _, a, b, r in bars(rig.pose(q)):
        a, b = ((x - m[:3, 3] * MM) @ m[:3, :3] * [-1, 1, 1] for x in (a, b))
        out.append(lambda p, a=a, d=b - a, r=r: np.linalg.norm(p - a - np.clip((p - a) @ d / (d @ d), 0, 1)[..., None] * d, axis=-1) - r)
    return all_of(*out)


def table():
    s = shapes()
    trigger, frame = box((0, 9, -41), (8, 22, 7), 2.5), box((0, 34, -52), (26, 26, 190), 4)
    body = box((0, 36, -60), (44, 34, 230), 6)
    over = (4, 12, 0, 6, 12)  # the thumb forward along the far side, below the slide
    high = {'thumb 3': ((-24, 13, -36), 0.16), 'web': ((3, -2, 42), 0.06)}
    wrap = {'thumb 3': ((-27, -8, -16), 0.06), 'web': ((3, -1, 43), 0.06)}
    past = {**high, 'index 3': ((17, 26, -88), 0.16)}
    side = lay((-0.10, -0.14, -1), (1, 0, -0.10), (-18, 62, -27))
    below = lay((-0.80, 0.10, -0.55), (-0.05, -1, 0.05), (0, 70, -32))
    g = {}
    g['pistol'] = Grip(s['pistol'], hand(4, (22, 4, 10, 6), *FIST[1:], over), side, {**THREE, 'web': 1.0, 'palm': 0.6, 'thumb 3': 0.7}, extra=[(frame, 'index all', 0.9), (frame, 'index 3', 0.6)], near=past, like='pistol_trigger', own=slice(0, 5))
    g['pistol_trigger'] = Grip(s['pistol_trigger'], hand(4, (34, 2, 40, 22), *FIST[1:], over), side, {**THREE, 'web': 1.0, 'palm': 0.6, 'thumb 3': 0.7}, extra=[(trigger, 'index 3', 1.4)], near=high, like='rifle_trigger')
    g['rifle'] = Grip(s['rifle'], hand(4, (22, 4, 10, 6), *FIST[1:], over), side, {**THREE, 'web': 1.0, 'palm': 0.6, 'thumb 3': 0.8}, extra=[(body, 'index all', 0.9), (body, 'index 3', 0.6)], near={**wrap, 'index 3': ((26, 27, -84), 0.10)})
    g['rifle_trigger'] = Grip(s['rifle_trigger'], hand(4, (34, 2, 40, 22), *FIST[1:], over), side, {**THREE, 'web': 1.0, 'palm': 0.6, 'thumb 3': 0.8}, extra=[(trigger, 'index 3', 1.4)], near=wrap)
    # The same with the thumb along the near side, as one aims with a stock at the cheek: across the wrist of the stock it would stand in the picture.
    for k, start, own in (('rifle', 'rifle', slice(17, 22)), ('rifle_trigger', 'stock', slice(1, 5))):
        r, near = g[k], {'thumb 3': ((31, 45, -42), 0.12), **{a: b for a, b in g[k].near.items() if a.startswith('index')}}
        g[k.replace('rifle', 'stock')] = Grip(r.shape, np.concatenate([r.start[:17], ASIDE]), side, {**THREE, 'palm': 0.6, 'thumb 3': 0.0}, extra=[*r.extra, (body, 'thumb 3', 0.9)], near=near, like=start, own=own)
    g['foreend'] = Grip(s['foreend'], hand(5, *[(40, 0, 45, 28)] * 4, (5, 25, 0, 10, 10)), below, {**ALL, 'palm': 1.0, 'thumb 3': 0.8, 'ball': 0.4})
    g['mag_hold'] = Grip(s['mag_hold'], hand(3, *[(48, 0, 62, 30)] * 4, (10, 25, 0, 10, 10)), lay((-0.05, 0.30, -1), (1, 0, -0.05), (-6, 70, -28)), {**ALL, 'palm': 0.8, 'thumb 3': 0.9, 'thumb 2': 0.4})
    g['mag_push'] = Grip(s['mag_push'], hand(4, *[(22, 0, 26, 14)] * 4, (0, 5, 0, 15, 15)), lay((-0.85, 0, -0.5), (0, -1, 0), (2, 48, -20)), {'palm': 1.2, 'heel': 1.0, 'index 3': 0.0, 'middle 3': 0.0})
    g['bolt'] = Grip(s['bolt'], hand(4, (48, 0, 72, 38), (50, 0, 75, 40), (62, 0, 88, 45), (64, 0, 88, 45), (28, 25, 0, 30, 30)), lay((0, 0.35, -1), (0, 1, 0.35), (-10, 112, -30)), {'index 2': 0.8, 'index 3': 0.8, 'middle 2': 0.9, 'middle 3': 0.9, 'thumb 3': 0.9})
    g['cartridge'] = Grip(s['cartridge'], hand(4, (52, 0, 32, 14), (56, 0, 34, 14), (62, 0, 60, 34), (66, 0, 62, 34), (22, 28, 0, 18, 22)), lay((0, -0.55, -1), (0, 1, -0.55), (-22, 118, -70)), {'index 3': 1.3, 'middle 3': 1.3, 'thumb 3': 1.4})
    g['shell_push'] = Grip(s['shell_push'], hand(5, (42, 0, 46, 26), (44, 0, 48, 28), (48, 0, 52, 30), (52, 0, 54, 32), (24, 25, 0, 12, 12)), lay((0, 0.15, -1), (0, -1, -0.15), (-6, 118, -44)), {'index 3': 1.0, 'index 2': 0.6, 'middle 3': 1.0, 'middle 2': 0.6, 'ring 3': 0.7, 'thumb 3': 1.4}, extra=[(box((0, 0, 37), (20, 20, 10), 1), 'thumb 3', 1.0)])
    g['lever'] = Grip(s['lever'], hand(5, (50, 0, 84, 42), (50, 0, 86, 42), (50, 0, 86, 42), (50, 0, 82, 42), (14, 18, 0, 25, 25)), lay((0, 0.22, -1), (1, 0, 0), (4, 92, -31)), {**{f'{k} {i}': w for k in FINGERS[:4] for i, w in ((1, 1.0), (2, 1.0), (3, 0.7))}, 'knuckles': 0.5}, free=(16, 16, 16, 20, 20, 20), stay=0.010)
    g['break_open'] = Grip(s['break_open'], hand(4, *[(30, 0, 38, 24)] * 4, (0, 20, 0, 8, 8)), lay((-0.85, 0.05, -0.45), (0, -1, 0), (0, 72, -34)), {**ALL, 'palm': 1.0, 'thumb 3': 0.8, 'ball': 0.4})
    g['knife'] = Grip(s['knife'], hand(6, *FIST, (28, 30, 0, 32, 32)), lay((-0.1, 1, -0.25), (1, 0, 0), (-6, 76, -28)), {**ALL, 'palm': 0.8, 'thumb 3': 0.8})
    # Around the other hand, for a pistol held with both: palm on the free side of the grip, fingers over the fingers, thumb forward below the slide.
    g['support'] = Grip(s['pistol'], hand(6, (50, 2, 52, 28), (52, 0, 54, 28), (54, 0, 54, 28), (56, -2, 52, 28), (-6, -10, 0, 6, 8)), lay((-0.25, -0.12, -1), (1, 0.05, -0.25), (4, 46, -33), (18, -45, 12)),
        {**{k: 0.6 * v for k, v in ALL.items()}, 'heel': 0.4, 'thumb 3': 0.4}, near={'thumb 3': ((9, -8, -60), 0.05)}, free=(10, 10, 10, 4, 4, 4), over='pistol')
    return g


#: Nothing in it: a hand on its way from one thing to the next.
OPEN = hand(2, (10, 4, 18, 10), (13, 0, 20, 12), (16, -2, 22, 13), (18, -6, 24, 14), (4, 6, 0, 12, 14))
