"""What is cut into the guns. One idea for each, from a fish cannery on a tidal island. python emblems.py <picture.png> [name ...] shows them on worn steel."""
import math
import sys
from PIL import Image
import numpy as np
from engrave import Plate, curve, smooth


def ring(x, y, rx, ry=None, n=48):
    return np.array([(x + math.cos(a) * rx, y + math.sin(a) * (ry or rx)) for a in np.linspace(0, 2 * math.pi, n)])


def wing(p, arm, trail, base, long=6, short=11, wide=1.0):
    """`arm`: the front edge from the shoulder to the wrist. `trail`: the back edge from the tip of the wing to the body."""
    arm, trail = curve(arm, 200), curve(trail, 200)
    on, to = lambda t: arm[int(np.clip(t, 0, 1) * 199)], lambda t: trail[int(np.clip(t, 0, 1) * 199)]
    span = np.linalg.norm(np.diff(arm, axis=0), axis=1).sum()

    def reach(r, q, bow=0.0):
        m, d = (r + q) / 2, q - r
        return [tuple(r), tuple(m + np.array([-d[1], d[0]]) * bow), tuple(q)]
    turn = 1 if np.cross(np.r_[arm[-1] - arm[0], 0], np.r_[trail[-1] - arm[0], 0])[2] > 0 else -1
    n = long + short
    for i in range(n):
        # The long ones fan out from the wrist, the others stand side by side along the arm.
        far = i < long
        r = on(1 - 0.05 * i) if far else on(1 - 0.05 * long - (0.95 - 0.05 * long) * (i - long + 1) / short)
        q = to(0.5 * (i / long) ** 1.15) if far else to(0.5 + 0.5 * (i - long + 0.4) / short)
        p.feather(reach(r, q, 0.055 * turn if far else 0.02 * turn), (4.3 if far else 3.7) * wide, base + 0.012 * i, 0.16, tip=3.6 if far else 4.5)
    for row, (many, share, w, z) in enumerate(((15, 0.52, 3.3, 0.22), (17, 0.34, 2.6, 0.32), (19, 0.19, 2.1, 0.40))):
        for i in range(many):
            t = 1 - (i + 0.5 * (row % 2)) / many
            r, q = on(0.02 + 0.97 * t), to(1 - 0.93 * t)
            d = q - r
            d = d / np.linalg.norm(d) * min(np.linalg.norm(d) * share, span * (0.42, 0.26, 0.15)[row])
            p.feather([tuple(r), tuple(r + d)], w * wide, base + z + 0.003 * i, 0.12, tip=3.5, barbs=0 if row else 0.6, quill=row == 0, touch=0.95)
    p.feather([tuple(q) for q in (on(0), on(0.25), on(0.5), on(0.75), on(1), on(1) + (on(1) - on(0.93)) * 1.5)], 2.1 * wide, base + 0.48, 0.2, tip=8, barbs=0, quill=False, touch=1, root=0.7)


def fish(p, points, width, base, dome=0.42, seed=1, hung=False):
    """A herring along a line, from the tail to the mouth. In brass: the company pays in tokens, and a token melts."""
    p.ink = 1
    c = curve(points, 200)
    n, way = len(c), np.gradient(c, axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    side = np.stack([-way[:, 1], way[:, 0]], 1)
    long = np.linalg.norm(np.diff(c, axis=0), axis=1).sum()
    t = np.linspace(0, 1, n)
    # The tail, two fins, then the body over them.
    for s in (1, -1):
        r = c[int(n * 0.13)]
        p.feather([tuple(r), tuple(r - way[5] * long * 0.10 + side[5] * s * width * 0.24), tuple(r - way[5] * long * 0.21 + side[5] * s * width * 0.62)], width * 0.42, base - 0.02, 0.10, tip=6, barbs=0.4, quill=False, root=0.35)
        k = int(n * (0.52 if s > 0 else 0.45))
        p.feather([tuple(c[k] + side[k] * s * width * 0.36), tuple(c[k] + side[k] * s * width * 0.72 - way[k] * long * 0.09)], width * 0.42, base - 0.02, 0.08, tip=4, barbs=0.4, quill=False)
    half = width / 2 * np.interp(t, [0, 0.10, 0.16, 0.36, 0.62, 0.80, 0.93, 1], [0.16, 0.16, 0.30, 0.82, 1.0, 0.86, 0.46, 0.10])
    p.lump(np.vstack([c + side * half[:, None], (c - side * half[:, None])[::-1]]), base, dome, width * 0.42, touch=0.95)
    # Scales, the lid of the gills, the eye, the mouth.
    for row in range(int(long * 0.62 / 0.95)):
        k = int(n * (0.16 + 0.60 * row / (long * 0.62 / 0.95)))
        for j in range(-3, 4):
            o = (j + 0.5 * (row % 2)) * width * 0.17
            if abs(o) < half[k] * 0.86:
                a, b = c[min(n - 1, k + 4)] + side[k] * o, c[max(0, k - 5)] + side[k] * o
                p.feather([tuple(a), tuple(b)], width * 0.19, base + dome * (0.72 + 0.28 * math.sqrt(1 - (o / half[k]) ** 2)), 0.05, tip=3, barbs=0, quill=False, touch=0.95)
    k = int(n * 0.795)
    p.stroke([tuple(c[k] + side[k] * half[k] * 0.86 + way[k] * width * 0.12), tuple(c[k] - way[k] * width * 0.16), tuple(c[k] - side[k] * half[k] * 0.86 + way[k] * width * 0.12)], 0.55, 0.2, (0.5, 0.5))
    k = int(n * 0.90)
    p.engrave(p.mask(ring(*(c[k] + side[k] * width * 0.10), 0.075 * width + 0.12)), 0.25, 1.2)
    p.stroke([tuple(c[-1]), tuple(c[int(n * 0.95)] - side[-1] * width * 0.10)], 0.4, 0.12)
    p.ink = 0


def gull(p):
    """It dives away to the left with a herring in its beak, seen from above and a little from the side."""
    g = -0.55
    for i, a in enumerate((-0.40, 0.40, -0.22, 0.22, 0.0)):
        p.feather([(3.0, 0.4 + a * 3), (9.0, -0.2 + a * 10), (16.5 - abs(a) * 5, -0.6 + a * 19)], 3.7, g + 0.02 + 0.03 * i, 0.14, tip=7)
    wing(p, [(-25.0, 3.4), (-21.5, 9.2), (-14.5, 13.6), (-5.5, 15.6)], [(25.5, 15.4), (15.0, 9.6), (5.5, 6.8), (-3.0, 4.4), (-10.5, 2.6)], g + 0.05, wide=0.92)
    # The back and the breast in one, then feathers over it, from the tail to the neck.
    p.lump(curve([(-33.5, 3.9), (-26, 5.9), (-15, 5.4), (-4, 3.0), (6.0, 0.8), (6.0, -0.9), (-4, -3.4), (-15, -5.6), (-26, -5.2), (-33.5, -2.2), (-35.5, 1.0), (-33.5, 3.9)], 300), g + 0.18, 0.50, 5.0)
    for row in range(17):
        x = 4.0 - row * 2.05
        half = float(np.interp(x, [-34, -26, -15, -4, 6], [2.9, 5.0, 5.0, 2.9, 0.6]))
        many = max(1, round(half * 2 / 2.0))
        for i in range(many + 1 - row % 2):
            y = (-half + (i + 0.5 * (row % 2)) * 2 * half / many) if many > 1 else 0.0
            if abs(y) < half * 0.97:
                p.feather([(x - 1.9, y * 0.96 + 0.3), (x + 1.5, y + 0.25)], 2.35, g + 0.46 + 0.22 * (1 - (y / 6) ** 2), 0.07, tip=3, barbs=0, quill=False, touch=0.9)
    wing(p, [(-27.0, -2.4), (-23.5, -8.4), (-15.5, -13.0), (-5.0, -15.2)], [(30.5, -15.0), (17.5, -9.4), (7.0, -6.6), (-2.5, -4.0), (-12.0, -0.6)], g + 0.30, wide=1.0)
    # The neck and the head in one line with the back.
    p.lump(curve([(-28.0, 5.0), (-33.0, 5.6), (-37.0, 6.4), (-40.6, 5.6), (-42.6, 3.2), (-42.2, 0.6), (-39.6, -1.4), (-35.0, -2.9), (-29.5, -4.2), (-26.5, 0.4), (-28.0, 5.0)], 300), g + 0.48, 0.50, 4.2, touch=1)
    # Small feathers that lie over the seam, so that the neck grows out of the back.
    for row, x in enumerate((-27.4, -29.0, -30.6, -32.2, -33.9, -35.7)):
        top, low = float(np.interp(x, [-38, -28], [5.8, 5.3])), float(np.interp(x, [-38, -28], [-2.0, -4.6]))
        many = 7 - row // 3
        for i in range(many + row % 2):
            y = low + (top - low) * (i + 0.5 * (1 - row % 2)) / many
            if low + 0.3 < y < top - 0.3:
                p.feather([(x - 1.3, y + 0.1), (x + 1.9 - row * 0.12, y)], 1.75 - row * 0.10, g + 0.80 + 0.17 * (1 - ((y - 0.7) / 5.4) ** 2) - 0.012 * row, 0.05, tip=3, barbs=0, quill=False, touch=0.95)
    # The lower half of the beak, the fish it holds, the upper half with its hook over it.
    p.lump(curve([(-41.4, 1.0), (-45.6, -0.5), (-48.8, -1.9), (-50.6, -1.7), (-49.6, -0.5), (-46.0, 1.3), (-41.6, 2.4), (-41.4, 1.0)], 200), g + 0.42, 0.34, 0.9, touch=1)
    fish(p, [(-43.6, 11.6), (-45.4, 5.6), (-47.4, -0.4), (-50.2, -6.2), (-53.6, -11.2)], 5.2, g + 0.30)
    p.lump(curve([(-41.4, 4.5), (-45.0, 4.5), (-49.0, 4.0), (-51.6, 2.9), (-52.5, 1.0), (-52.0, -0.4), (-51.0, 0.6), (-49.4, 1.3), (-46.0, 1.5), (-41.4, 1.7), (-41.4, 4.5)], 200), g + 0.72, 0.34, 0.95, touch=1)
    p.stroke([(-44.0, 3.3), (-46.2, 3.1)], 0.45, 0.14)
    p.engrave(p.mask(ring(-39.4, 3.5, 0.78)), 0.32, 1.3)
    p.stroke([(-41.4, 4.7), (-39.6, 4.9), (-37.6, 4.2)], 0.4, 0.12)


def rack(p, x0, x1, y, gap):
    """The pole that the herring dry on. One of them is gone, and its loop hangs empty."""
    g = -0.55
    for x in (x0 + 1.4, x1 - 1.4):
        p.feather([(x, y + 3.2), (x + 0.2, -16.6)], 2.0, g + 0.05, 0.28, tip=40, barbs=0, quill=False, root=1, touch=0.8)
    p.feather([(x0 - 1.0, y + 0.2), ((x0 + x1) / 2, y - 0.2), (x1 + 1.0, y + 0.3)], 1.9, g + 0.28, 0.28, tip=40, barbs=0, quill=False, root=1, touch=0.9)
    places = np.arange(x0 + 5.0, x1 - 3.4, 5.0)
    for i, x in enumerate(places):
        p.rope([(x - 0.7, y - 1.3), (x - 0.7, y + 0.2), (x, y + 1.35), (x + 0.7, y + 0.2), (x + 0.7, y - 1.3)], 0.62, g + 0.55, 0.14, 0.9)
        if i == gap:
            p.rope([(x - 0.7, y - 1.2), (x - 1.0, y - 3.6), (x + 0.1, y - 4.7), (x + 0.9, y - 3.4), (x + 0.7, y - 1.2)], 0.6, g + 0.30, 0.2, 0.9)
        else:
            w = 0.5 * math.sin(i * 2.4)
            fish(p, [(x, y - 0.6), (x + w * 0.5, y - 7), (x + w, y - 13.2), (x + w * 1.3, y - 19.4 - (i % 2))], 4.3, g + 0.10, 0.40)


def frame(p, wide, tall, cut=4.0, deep=0.55, rope=True, seed=3):
    """The ground of a panel with cut corners, a rope laid around it."""
    w, h = wide / 2, tall / 2
    ring = lambda d: [(-w + cut + d * 0.42, h - d), (w - cut - d * 0.42, h - d), (w - d, h - cut - d * 0.42), (w - d, -h + cut + d * 0.42), (w - cut - d * 0.42, -h + d), (-w + cut + d * 0.42, -h + d), (-w + d, -h + cut + d * 0.42), (-w + d, h - cut - d * 0.42)]
    p.sink(p.mask(np.array(ring(0))), deep, 0.35)
    p.punch(p.mask(np.array(ring(0.4))) > 0.5, seed=seed)
    if rope:
        q = ring(1.0)
        for a, b in zip(q, q[1:] + q[:1]):
            p.rope([a, b], 1.15, -deep + 0.05, 0.42)


def gullscare():
    """What the gun is for."""
    p = Plate(132, 38)
    frame(p, 130, 36.5)
    # The air it dives through: long thin lines over the ground.
    for i, (y, a, b) in enumerate(((13.2, -58, -30), (9.6, -60, -52), (6.6, 12, 26), (3.6, 18, 29), (0.8, 19, 27), (-2.4, 14, 29), (-5.4, 20, 28), (-13.6, -60, -30), (-10.2, -44, -29), (-6.6, -42, -31), (15.0, -56, -26))):
        p.stroke([(a, y), ((a + b) / 2, y + 0.3), (b, y)], 0.6, 0.16, (0.1, 0.1))
    rack(p, 30.5, 61.5, 12.2, 1)
    gull(p)
    return p


def bait():
    """One herring let into the top of the receiver, where the eye rests."""
    p = Plate(34, 12, 40)
    p.sink(p.mask(ring(-0.4, 0, 15.6, 4.6)), 0.16, 0.5)
    p.punch(p.mask(ring(-0.4, 0, 15.2, 4.2)) > 0.5, 0.5, 0.05)
    fish(p, [(12.6, 0.1), (5, 0.35), (-3, 0.2), (-13.4, -0.1)], 6.0, -0.14, 0.34)
    return p


ALL = {'gullscare': gullscare, 'bait': bait}
if __name__ == '__main__':
    shown = [ALL[name]().proof() for name in sys.argv[2:] or ALL]
    sheet = Image.new('RGB', (max(p.width for p in shown), sum(p.height for p in shown)))
    for i, p in enumerate(shown):
        sheet.paste(p, (0, sum(q.height for q in shown[:i])))
    sheet.save(sys.argv[1])
