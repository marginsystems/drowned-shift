import math
import numpy as np
from build123d import Compound, Edge, Face, GeomType, Solid, Vector, Wire
from measures import AY, AZ, BIG, cos, CX, DY, DZ, pi, PITCH, ROLLER, sin, SMALL, wheel
from shapes import at3, bolt, box, cut, Own, rod, soft, turn
from parts import BRIGHT, DARK, IRON, part


def teeth(count, tip, x0, x1):
    R, d1, edges = wheel(count), 2 * ROLLER, []
    ri, re, seat = .505 * d1, .12 * d1 * (count + 2), math.radians(130 - 90 / count) / 2
    P = lambda w, r: np.array((r * cos(w), r * sin(w)))
    X = lambda q: Vector(x0, *q)
    ends = []
    for i in range(count):
        w = pi / 2 + 2 * pi * i / count; C, sides = P(w, R), []
        for s in (-1, 1):
            E = C + P(w + pi - s * seat, ri); F = E + (E - C) / ri * re; far = np.linalg.norm(F)
            u = (far * far + tip * tip - re * re) / (2 * far); v = math.sqrt(tip * tip - u * u); e = F / far; o = np.array((-e[1], e[0]))
            T = min((e * u + o * v, e * u - o * v), key=lambda q: np.linalg.norm(q - E)); sides.append((E, None, T))
        ends.append((C + P(w + pi, ri), sides))
    for i, (mid, (a, b)) in enumerate(ends):
        t = ends[(i + 1) % count][1][0]
        edges += [Edge.make_line(X(a[2]), X(a[0])), Edge.make_three_point_arc(X(a[0]), X(mid), X(b[0])), Edge.make_line(X(b[0]), X(b[2])), Edge.make_line(X(b[2]), X(t[2]))]
    body = Solid.extrude(Face(Wire(edges)), Vector(x1 - x0, 0, 0))
    s, e = tip - 6, 1.5
    return body.intersect(turn('x', [(x0, 0), (x0, s), (x0 + e, tip + .01), (x1 - e, tip + .01), (x1, s), (x1, 0)])).solids()[0]


def ring(p, count, tip, x, inner):
    solid, looks = teeth(count, tip, -x, x), {'steel': ([], [], []), 'bright': ([], [], [])}
    R, ri, seat, e, half = wheel(count), .505 * 2 * ROLLER, math.radians(130 - 90 / count) / 2, 1.5, pi / count
    P = lambda w, r: np.array((r * cos(w), r * sin(w))); line = []
    re = .12 * 2 * ROLLER * (count + 2)
    C = P(0, R); E = C + P(pi - seat, ri); F = E + (E - C) / ri * re; far = np.linalg.norm(F); u = (far * far + tip * tip - re * re) / (2 * far); v = math.sqrt(tip * tip - u * u); k = F / far
    T = min((k * u + np.array((-k[1], k[0])) * v, k * u - np.array((-k[1], k[0])) * v), key=lambda q: np.linalg.norm(q - E))
    side = lambda q, m: [(np.array((q[0], -q[1])), np.array((m[0], -m[1])))]
    nT, seats = (T - F) / re + T / tip, [(C + P(pi + seat * j, ri), P(seat * j, 1)) for j in (-1 / 3, 1 / 3)]
    up = [(E, C - E), (T, nT)]
    if up[0][0][1] < 0:
        up = [side(*q)[0] for q in up]
    gap = [side(*up[1])[0], side(*up[0])[0], seats[1], seats[0], up[0], up[1]]
    gap = sorted(gap, key=lambda q: math.atan2(q[0][1], q[0][0]))

    def add(kind, pts, nor, tris):
        a, b, c = looks[kind]; n0 = len(a); a += pts; b += nor; c += [tuple(n0 + i for i in t) for t in tris]
    turned = lambda q, w: np.array((q[0] * cos(w) - q[1] * sin(w), q[0] * sin(w) + q[1] * cos(w)))
    wide = lambda q: x - e * np.clip((np.linalg.norm(q) - tip + 6) / 6, 0, 1)
    for i in range(count):
        w = pi / 2 + 2 * half * i; pts = [turned(q, w) for q, _ in gap]; nor = [turned(m / np.linalg.norm(m), w) for _, m in gap]; nxt = turned(gap[0][0], w + 2 * half)
        add('bright', [(s * wide(q), *q) for q in pts for s in (-1, 1)], [(0, *m) for m in nor for s in (-1, 1)], [t for j in range(5) for t in ((2 * j, 2 * j + 1, 2 * j + 3), (2 * j, 2 * j + 3, 2 * j + 2))])
        add('bright', [(s * wide(q), *q) for q in (pts[5], nxt) for s in (-1, 1)], [(0, *k) for k in (nor[5], turned(gap[0][1] / np.linalg.norm(gap[0][1]), w + 2 * half)) for s in (-1, 1)], [(0, 1, 3), (0, 3, 2)])
        a, b = P(w - half, inner), P(w + half, inner); mid = P(w, inner)
        for s in (-1, 1):
            after = turned(gap[1][0], w + 2 * half); q = [a, *pts[1:5], b, pts[5], nxt, after]
            t = [(0, 1, 2), (0, 2, 5), (5, 2, 3), (5, 3, 4), (5, 4, 8), (4, 6, 7), (4, 7, 8)]
            add('steel', [(s * wide(z), *z) for z in q], [(s, 0, 0)] * 9, [z if s > 0 else z[::-1] for z in t])
        add('steel', [(s * x, *z) for z in (a, b) for s in (-1, 1)], [(s, 0, 0) for _ in (a, b) for s in (-1, 1)], [(0, 3, 1) if inner > 50 else (0, 0, 0), (0, 2, 3) if inner > 50 else (0, 0, 0)])
    for kind, (a, b, c) in looks.items():
        a, b, c = np.array(a), np.array(b, float), np.array(c); want = b[c].mean(1); bore = np.ptp(a[c][:, :, 0], axis=1) > x; want = np.where(bore[:, None] & (np.abs(want[:, :1]) > .2), -a[c].mean(1) * (0, 1, 1), want); g = np.cross(a[c[:, 1]] - a[c[:, 0]], a[c[:, 2]] - a[c[:, 0]]); wrong = np.einsum('ij,ij->i', g, want) < 0; c[wrong] = c[wrong][:, ::-1]
        p.add(Own(a, b, c, solid if kind == 'steel' else Compound([])), kind, IRON if kind == 'steel' else BRIGHT)


WIDE = 5.5


def sprocket_big():
    p = part('sprocket-big', (CX, DY, DZ)); R = wheel(BIG)
    ring(p, BIG, R + 4.2, WIDE, R - 20)
    holes = [(70 * cos(2 * pi * i / 5), 70 * sin(2 * pi * i / 5)) for i in range(5)]
    web = cut(rod('x', -4, 4, R - 18, bore=30), *[rod('x', -9, 9, 20, h) for h in holes])
    p.add(web, 'steel', IRON, n=20, drop=lambda f: f.geom_type == GeomType.CYLINDER and f.radius > 25)
    p.add(turn('x', [(-20, 24), (-20, 36), (-18, 38), (22, 38), (24, 36), (24, 24)]), 'steel', IRON, n=24)
    p.add(cut(turn('x', [(-19, 20.1), (-19, 26), (26, 26), (27, 25), (27, 20.1)]), box(0, 40, 0, 40, -5.2, 5.2)), 'steel', DARK, n=24)
    p.add(box(6, 32, 12, 22.4, -5, 5, .6), 'bright', BRIGHT)
    for i in range(3):
        w = math.radians(60 + 120 * i); p.add(bolt(5, '+x', (24, 31 * cos(w), 31 * sin(w)), washer=False), 'steel', DARK)


def sprocket_small():
    p = part('sprocket-small', (CX, AY, AZ)); R = wheel(SMALL)
    ring(p, SMALL, R + 4, WIDE, 28)
    p.add(turn('x', [(-13, 13), (-13, 30), (-11.5, 31.5), (19.5, 31.5), (21, 30), (21, 13)]), 'steel', IRON, n=20)
    p.add(rod('x', -19, 40, 14, c=1.5), 'bright', BRIGHT, n=20)
    p.add(box(-17, 12, 9, 16.5, -4, 4, .5), 'bright', BRIGHT)
    p.add(rod('y', 30.5, 34, 4, (0, 13), c=.6), 'steel', DARK, n=8)


def waist(axis, half, r, w, a0, a1):
    X = lambda u, v: Vector(*at3(axis, a0, u, v)); R = (w * w + half * half - r * r) / (2 * (r - w)); k = r / (r + R); u, v = (w + R) * k, half * (1 - k); edges = []
    for s in (1, -1):
        edges += [Edge.make_three_point_arc(X(s * u, s * v), X(0, s * (half + r)), X(-s * u, s * v)), Edge.make_three_point_arc(X(-s * u, s * v), X(-s * w, 0), X(-s * u, -s * v))]
    return Solid.extrude(Face(Wire(edges)), Vector(*at3(axis, a1 - a0, 0, 0)))


def link(name, inner):
    p = part(name, (CX, 0, 0)); h = PITCH / 2
    x0, x1 = (5.9, 7.5) if inner else (7.9, 9.4)
    for s in (1, -1):
        a, b = sorted((s * x0, s * x1))
        plate = soft(waist('x', h, 8, 5.4, a, b), .45, lambda e: abs((e @ 0).X - s * x1) < 1e-6 and abs((e @ .5).X - s * x1) < 1e-6)
        p.add(plate, 'steel', IRON, n=6 if inner else 5, bevel=1.)
    if inner:
        for s in (1, -1):
            p.add(rod('x', -5.9, 5.9, ROLLER, (0, s * h)), 'bright', BRIGHT, n=9, drop=lambda f: f.geom_type == GeomType.PLANE)
    else:
        for s in (1, -1):
            p.solids += rod('x', -9.4, 9.4, 2.85, (0, s * h)).solids()
            for t in (1, -1):
                p.add(turn('x', [(t * 9.4, 0), (t * 9.4, 3.3), (t * 10.6, 2.5), (t * 10.6, 0)], (0, s * h)), 'bright', BRIGHT, n=5, bevel=0, drop=lambda f: abs(f.center().X) < 9.5)
