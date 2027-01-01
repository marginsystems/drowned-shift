import math
import numpy as np
from build123d import Axis, Compound, Edge, Face, GeomType, Location, Plane, Solid, Vector, Wire
from measures import cos, pi, sin, tan


def at3(axis, a, u, v):
    return {'x': (a, u, v), 'y': (v, a, u), 'z': (u, v, a)}[axis]


def box(x0, x1, y0, y1, z0, z1, c=0.):
    s = Solid.make_box(x1 - x0, y1 - y0, z1 - z0, Plane((x0, y0, z0)))
    return soft(s, c) if c else s


def soft(s, c, pick=None):
    s = s.solids()[0] if len(s.solids()) == 1 else s
    edges = [e for e in s.edges() if pick is None or pick(e)]
    lines = [e for e in edges if e.geom_type == GeomType.LINE]
    for some in (edges, lines, [e for e in edges if e not in lines]):
        try:
            if some:
                out = s.chamfer(c, None, some)
                if out.is_valid and out.volume > 0:
                    return out
        except Exception:
            pass
    print('  not chamfered:', len(edges), 'edges')
    return s


def outline(axis, a, pts):
    n, ins, outs = len(pts), [], []
    for i, p in enumerate(pts):
        q, r = np.array(p[:2], float), p[2] if len(p) > 2 else 0
        if not r:
            ins.append(q); outs.append((None, q)); continue
        e, f = np.array(pts[i - 1][:2], float) - q, np.array(pts[(i + 1) % n][:2], float) - q
        e /= np.linalg.norm(e); f /= np.linalg.norm(f)
        half = math.acos(np.clip(e @ f, -1, 1)) / 2
        if half > 1.57:
            ins.append(q); outs.append((None, q)); continue
        t, m = r / tan(half), (e + f) / np.linalg.norm(e + f)
        ins.append(q + e * t); outs.append((q + m * (r / sin(half) - r), q + f * t))
    edges = []
    for i in range(n):
        mid, end = outs[i]
        if mid is not None:
            edges.append(Edge.make_three_point_arc(*(Vector(*at3(axis, a, *p)) for p in (ins[i], mid, end))))
        nxt = ins[(i + 1) % n]
        if np.linalg.norm(nxt - end) > 1e-6:
            edges.append(Edge.make_line(at3(axis, a, *end), at3(axis, a, *nxt)))
    return Wire(edges)


def slab(axis, pts, a0, a1, c=0., holes=(), ch=0.):
    s = Solid.extrude(Face(outline(axis, a0, pts)), Vector(*at3(axis, a1 - a0, 0, 0)))
    if c:
        i = 'xyz'.index(axis)
        s = soft(s, c, lambda e: abs(tuple(e @ 0)[i] - tuple(e @ 1)[i]) < 1e-6 and abs(tuple(e @ .5)[i] - tuple(e @ 0)[i]) < 1e-6)
    for u, v, r in holes:
        s = s - rod(axis, a0 - 5, a1 + 5, r, (u, v))
        s = s.solids()[0]
        if ch:
            i = 'xyz'.index(axis)
            s = soft(s, ch, lambda e: e.geom_type == GeomType.CIRCLE and abs(e.radius - r) < 1e-6 and np.linalg.norm(np.array(tuple(e.arc_center)) - np.array(at3(axis, tuple(e.arc_center)[i], u, v))) < 1e-3)
    return s


def turn(axis, prof, at=(0, 0), start=0., sweep=360.):
    pts = [at3(axis, a, at[0] + r * cos(math.radians(start)), at[1] + r * sin(math.radians(start))) for a, r in prof]
    edges = [Edge.make_line(p, q) for p, q in zip(pts, pts[1:] + pts[:1]) if math.dist(p, q) > 1e-9]
    return Solid.revolve(Face(Wire(edges)), sweep, Axis(at3(axis, 0, *at), at3(axis, 1, 0, 0)))


def rod(axis, a0, a1, r, at=(0, 0), c=0., bore=0.):
    if bore:
        return turn(axis, [(a0, bore), (a0, r - c), (a0 + c, r), (a1 - c, r), (a1, r - c), (a1, bore)] if c else [(a0, bore), (a0, r), (a1, r), (a1, bore)], at)
    return turn(axis, [(a0, 0), (a0, r - c), (a0 + c, r), (a1 - c, r), (a1, r - c), (a1, 0)] if c else [(a0, 0), (a0, r), (a1, r), (a1, 0)], at)


def spin(s, axis, deg, at=(0, 0, 0)):
    out = s.rotate(Axis(at, at3(axis, 1, 0, 0)), deg); out.few, out.slot = getattr(s, 'few', 0), getattr(s, 'slot', False)
    return out


def shift(s, x=0, y=0, z=0):
    return s.moved(Location((x, y, z)))


def fuse(first, *more):
    s = first.fuse(*more)
    s = s.clean() if hasattr(s, 'clean') else s
    return s.solids()[0] if len(s.solids()) == 1 else s


def cut(first, *more):
    s = first.cut(*more)
    return s.solids()[0] if len(s.solids()) == 1 else s


FACING = {'+x': Plane((0, 0, 0), (0, 1, 0), (1, 0, 0)), '-x': Plane((0, 0, 0), (0, 1, 0), (-1, 0, 0)), '+y': Plane((0, 0, 0), (0, 0, 1), (0, 1, 0)),
          '-y': Plane((0, 0, 0), (0, 0, 1), (0, -1, 0)), '+z': Plane.XY, '-z': Plane((0, 0, 0), (1, 0, 0), (0, 0, -1))}
MADE = {}


def put(s, to, at, roll=0.):
    p = FACING[to] if isinstance(to, str) else Plane(origin=(0, 0, 0), z_dir=to); out = s.moved(Location(at) * Location(p) * Location((0, 0, 0), (0, 0, roll)))
    out.few, out.slot = getattr(s, 'few', 0), getattr(s, 'slot', False)
    return out


def once(name, make):
    if name not in MADE:
        MADE[name] = make()
    return MADE[name]


def hexagon(r):
    return [(r * cos(pi / 3 * i), r * sin(pi / 3 * i)) for i in range(6)]


def bolt(d, to, at, washer=True, stud=0., roll=0.):
    def make():
        w = d * .18 if washer else 0
        out = [soft(slab('z', hexagon(d * .98), w, w + d * .68), d * .1, lambda e: abs((e @ .5).Z - w - d * .68) < 1e-6 and abs((e @ 0).Z - (e @ 1).Z) < 1e-6)]
        if washer:
            out.append(rod('z', 0, w, d * 1.12))
        if stud:
            out.append(rod('z', w + d * .68, w + d * .68 + stud, d * .46))
        out = Compound(out); out.few = 8
        return out
    return put(once(('bolt', d, washer, stud), make), to, at, roll)


def screw(r, to, at, roll=20., h=0., slot=None):
    h, slot = h or r * .7, r >= 4 if slot is None else slot

    def make():
        out = turn('z', [(0, 0), (0, r), (h, r * .8), (h, 0)])
        if slot:
            out = Compound([out, Face(Wire.make_polygon([(u * r * .74, v * r * .15, h + .12) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))], close=True))])
        out.few, out.slot = 8, slot
        return out
    return put(once(('screw', r, h, slot), make), to, at, roll)


class Own:
    def __init__(self, p, n, f, solid):
        self.mesh, self.solid = (np.array(p, float), np.array(n, float), np.array(f)), solid

    def solids(self):
        return self.solid.solids()


class Tube:
    def __init__(self, line, r, sides=6, ends=True, solid=False):
        P = np.array(line, float)
        T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
        up = np.array([.31, .87, .39]); up -= T[0] * (up @ T[0]); up /= np.linalg.norm(up)
        rs = np.broadcast_to(r, len(P))
        p, n, f = [], [], []
        for i in range(len(P)):
            up = up - T[i] * (up @ T[i]); up /= np.linalg.norm(up); side = np.cross(T[i], up)
            for k in range(sides):
                w = 2 * pi * k / sides; d = up * cos(w) + side * sin(w); n.append(d); p.append(P[i] + d * rs[i])
        for i in range(len(P) - 1):
            for k in range(sides):
                a, b = i * sides + k, i * sides + (k + 1) % sides; f += [(a, b, b + sides), (a, b + sides, a + sides)]
        if ends:
            for i, s in ((0, -1), (len(P) - 1, 1)):
                b = len(p); p += [p[i * sides + k] for k in range(sides)]; n += [T[i] * s] * sides
                f += [(b, b + k + 1, b + k) if s < 0 else (b, b + k, b + k + 1) for k in range(1, sides - 1)]
        self.mesh, self.line, self.r, self.solid = (np.array(p), np.array(n), np.array(f)), P, float(np.max(rs)), solid

    def solids(self):
        if not self.solid:
            return []
        out = []
        for a, b in zip(self.line, self.line[1:]):
            d = b - a; out.append(Solid.make_cylinder(self.r, float(np.linalg.norm(d)), Plane(origin=tuple(a), z_dir=tuple(d))))
        return out


def bend(pts, r, steps=4):
    P = [np.array(p, float) for p in pts]; out = [P[0]]
    for a, q, b in zip(P, P[1:], P[2:]):
        e, f = a - q, b - q; le, lf = np.linalg.norm(e), np.linalg.norm(f); e /= le; f /= lf
        half = math.acos(np.clip(e @ f, -1, 1)) / 2; t = min(r / tan(half), le * .49, lf * .49); rr = t * tan(half); m = (e + f) / np.linalg.norm(e + f); c = q + m * rr / sin(half)
        s, o = q + e * t - c, q + f * t - c; w = math.acos(np.clip(s @ o / (rr * rr), -1, 1))
        out += [c + (s * sin(w * (1 - k / steps)) + o * sin(w * k / steps)) / sin(w) for k in range(steps + 1)]
    return out + [P[-1]]


def coil(axis, a0, a1, r, wire, turns, at=(0, 0), steps=10, sides=5):
    n, line = int(turns * steps), []
    for i in range(n + 1):
        u = i / n; w = 2 * pi * turns * u; k = turns * u
        h = np.interp(k, [0, 1, turns - 1, turns], [0, wire * 2, a1 - a0 - wire * 4, a1 - a0 - wire * 2])
        line.append(at3(axis, a0 + wire + h, at[0] + r * cos(w), at[1] + r * sin(w)))
    return Tube(line, wire, sides)
