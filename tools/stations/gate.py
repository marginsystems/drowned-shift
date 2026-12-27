"""The solids of the roller gate: motor, brake, gearbox, chain, sprockets, drum, guides, bar and control box.

    pip install build123d trimesh embreex scipy numpy
    python tools/stations/gate.py public/stations/gate.bin [--no-check]
    node tools/stations/lighter.mjs public/stations/gate.bin

The second step leaves out the corners that nobody can see; the tests hold the file to what it weighs after that.

Every measure that another part of the game knows too comes from src/stations/machine.json. Solids are made in millimetres in the axes of the game: x to
the right, y up, z out of the wall. Each part has its origin at the point it turns about or is bolted to. The file is described in src/stations/solids.ts.
"""
import json, math, os, struct, sys
import numpy as np
import trimesh
from build123d import Axis, Compound, Edge, Face, GeomType, Location, Plane, Solid, Vector, Wire
from nanocct.BRep import BRep_Tool
from nanocct.BRepExtrema import BRepExtrema_DistShapeShape
from nanocct.BRepMesh import BRepMesh_IncrementalMesh
from nanocct.StdPrs import StdPrs_ToolTriangulatedShape
from nanocct.TopAbs import TopAbs_REVERSED
from nanocct.TopLoc import TopLoc_Location

HERE = os.path.dirname(os.path.abspath(__file__))
M = json.load(open(os.path.join(HERE, '../../src/stations/machine.json')))
mm = lambda x: x * 1000
sin, cos, tan, pi = math.sin, math.cos, math.tan, math.pi

# ---------------------------------------------------------------- the same sums as in src/stations/machine.ts
PITCH, ROLLER = mm(M['chain']['pitch']), mm(M['chain']['roller'])
BIG, SMALL = M['teeth']['big'], M['teeth']['small']
wheel = lambda teeth: PITCH / (2 * sin(pi / teeth))
CX, DY, DZ, DR, HALF = (mm(x) for x in (M['chain']['x'], M['drum']['y'], M['drum']['z'], M['drum']['r'], M['drum']['half']))
SLACK, LINKS, AZ = mm(M['chain']['slack']), M['chain']['links'], mm(M['motor']['z'])


def drive():
    R, r, dz, long, c = wheel(BIG), wheel(SMALL), AZ - DZ, LINKS * PITCH - SLACK, 500.
    for _ in range(60):
        a = math.asin((R - r) / c)
        c += (long - (2 * c * cos(a) + R * (pi + 2 * a) + r * (pi - 2 * a))) / 2
    y = DY - math.sqrt(c * c - dz * dz)
    return R, r, c, y, math.asin((R - r) / c), math.atan2(y - DY, dz)


BR, SR, CENTRES, AY, LEAN, DOWN = drive()


def roller(u, slack):
    """Where a roller of the chain is, as y and z: roller() of machine.ts."""
    straight = CENTRES * cos(LEAN)
    a1, a2 = DOWN + pi / 2 - LEAN, DOWN - pi / 2 + LEAN
    s1, w1, s2 = straight + slack, SR * (pi - 2 * LEAN), straight + SLACK - slack
    s = (u % LINKS) * PITCH

    def line(f, a, forth, loose):
        g, ny, nz = f if forth else 1 - f, sin(a), cos(a)
        by, bz, ey, ez = DY + BR * ny, DZ + BR * nz, AY + SR * ny, AZ + SR * nz
        bow = math.sqrt(3 * loose * straight / 8) * 4 * g * (1 - g) * (.72 + .56 * g)
        return by + (ey - by) * g + ny * bow, bz + (ez - bz) * g + nz * bow
    if s < s1:
        return line(s / s1, a1, True, slack)
    s -= s1
    if s < w1:
        return AY + SR * sin(a1 - s / SR), AZ + SR * cos(a1 - s / SR)
    s -= w1
    if s < s2:
        return line(s / s2, a2, False, SLACK - slack)
    s -= s2
    return DY + BR * sin(a2 - s / BR), DZ + BR * cos(a2 - s / BR)


# ---------------------------------------------------------------- shapes
# Along an axis a the plane across it has the coordinates u and v, so that a, u, v is always right-handed.
def at3(axis, a, u, v):
    return {'x': (a, u, v), 'y': (v, a, u), 'z': (u, v, a)}[axis]


def box(x0, x1, y0, y1, z0, z1, c=0.):
    s = Solid.make_box(x1 - x0, y1 - y0, z1 - z0, Plane((x0, y0, z0)))
    return soft(s, c) if c else s


def soft(s, c, pick=None):
    """Breaks the edges. Where the kernel cannot do all of them at once, as many as it can."""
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
    """A closed line through u, v. A third number rounds that corner."""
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
    """A plate cut along a line, from a0 to a1 along the axis. holes: u, v, r."""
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
    """A profile of a, r turned about the axis, starting at u and going towards v."""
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
    """Turns what was modelled along z so that it looks along to, and moves it there. to is a name or a direction."""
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
    """A hexagon head of thread d on a washer, or with stud a nut on a bolt that sticks out."""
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
    """A round head. Where it is large enough to be seen, a dark stripe lies on it as its slot."""
    h, slot = h or r * .7, r >= 4 if slot is None else slot

    def make():
        out = turn('z', [(0, 0), (0, r), (h, r * .8), (h, 0)])
        if slot:
            out = Compound([out, Face(Wire.make_polygon([(u * r * .74, v * r * .15, h + .12) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))], close=True))])
        out.few, out.slot = 8, slot
        return out
    return put(once(('screw', r, h, slot), make), to, at, roll)


class Own:
    """A mesh of its own, with the solid that it stands for, to measure gaps with."""
    def __init__(self, p, n, f, solid):
        self.mesh, self.solid = (np.array(p, float), np.array(n, float), np.array(f)), solid

    def solids(self):
        return self.solid.solids()


class Tube:
    """A mesh of its own for what is bent or coiled: a line with a thickness. The kernel gets rods for it, to measure gaps with."""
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
    """A line with its corners rounded."""
    P = [np.array(p, float) for p in pts]; out = [P[0]]
    for a, q, b in zip(P, P[1:], P[2:]):
        e, f = a - q, b - q; le, lf = np.linalg.norm(e), np.linalg.norm(f); e /= le; f /= lf
        half = math.acos(np.clip(e @ f, -1, 1)) / 2; t = min(r / tan(half), le * .49, lf * .49); rr = t * tan(half); m = (e + f) / np.linalg.norm(e + f); c = q + m * rr / sin(half)
        s, o = q + e * t - c, q + f * t - c; w = math.acos(np.clip(s @ o / (rr * rr), -1, 1))
        out += [c + (s * sin(w * (1 - k / steps)) + o * sin(w * k / steps)) / sin(w) for k in range(steps + 1)]
    return out + [P[-1]]


def coil(axis, a0, a1, r, wire, turns, at=(0, 0), steps=10, sides=5):
    """A spring with its ends closed."""
    n, line = int(turns * steps), []
    for i in range(n + 1):
        u = i / n; w = 2 * pi * turns * u; k = turns * u
        # The first and the last turn lie flat on their seats.
        h = np.interp(k, [0, 1, turns - 1, turns], [0, wire * 2, a1 - a0 - wire * 4, a1 - a0 - wire * 2])
        line.append(at3(axis, a0 + wire + h, at[0] + r * cos(w), at[1] + r * sin(w)))
    return Tube(line, wire, sides)


# ---------------------------------------------------------------- what they are made of
GREEN, GREY, RED, YELLOW = (.115, .185, .135), (.24, .27, .26), (.40, .095, .045), (.80, .43, .03)
ZINC, IRON, DARK, BRIGHT = (1., 1.02, 1.04), (.74, .70, .68), (.42, .39, .38), (.88, .87, .84)
BLACK, LINING, OIL, CREAM, SLATE = (.014, .014, .014), (.055, .042, .030), (.22, .085, .012), (.46, .43, .34), (.035, .038, .040)


SLOT = ('plain', (.012, .011, .010), None, .9)


class Part:
    def __init__(self, name, origin, wall=False):
        # origin is where it stands in the machine, in millimetres. wall: it is bolted there, so what looks at the wall is never seen.
        self.name, self.origin, self.wall, self.runs, self.solids = name, origin, wall, {}, []

    def add(self, shape, kind, tint=(1, 1, 1), rust=None, rough=None, n=12, bevel=2.2, faces=None, drop=None, solid=None):
        """n: how many corners a full circle gets. faces gives single faces another look, drop leaves some away that are never seen.
        solid is what the gaps are measured with, when it has a hole that nobody can look into."""
        for s in shape if isinstance(shape, (list, tuple)) else [shape]:
            if isinstance(s, (Tube, Own)):
                self.solids += s.solids(); self.keep((kind, tint, rust, rough), *s.mesh); continue
            self.solids += (solid or s).solids()
            for look, p, nn, f in mesh(s, n, bevel, faces, drop):
                self.keep(look or (kind, tint, rust, rough), p, nn, f)
        return self

    def keep(self, look, p, n, f):
        self.runs.setdefault(look, []).append((p, n, f))

    def placed(self, move=(0, 0, 0), about=(1, 0, 0), deg=0., mirror=None, only=None):
        """Its solids where they stand in the machine, turned about its own origin and moved from there."""
        out = []
        for i, q in enumerate(self.solids):
            if only is None or only(i, q):
                q = (q.rotate(Axis((0, 0, 0), about), deg) if deg else q).moved(Location(tuple(np.add(self.origin, move))))
                out += (q.mirror(Plane.YZ) if mirror == 'x' else q).solids()
        return out

    def size(self):
        return sum(len(f) for r in self.runs.values() for _, _, f in r)


def mesh(shape, n, bevel, faces, drop):
    few, slot = getattr(shape, 'few', 0), getattr(shape, 'slot', False); n = few or n; shape = shape.moved(Location((0, 0, 0)))
    BRepMesh_IncrementalMesh(shape.wrapped, 5., False, 4 * pi / n * 1.001, False)
    got, all_faces = [], shape.faces()
    for number, face in enumerate(all_faces):
        loc = TopLoc_Location(); t = BRep_Tool.Triangulation_s(face.wrapped, loc)
        if t is None:
            continue
        StdPrs_ToolTriangulatedShape.ComputeNormals_s(face.wrapped, t)
        flip, mat = face.wrapped.Orientation() == TopAbs_REVERSED, loc.Transformation()
        N = range(1, t.NbNodes() + 1)
        pts = [t.Node(i).Transformed(mat) for i in N]; nor = [t.Normal(i).Transformed(mat) for i in N]
        p = np.array([(q.X(), q.Y(), q.Z()) for q in pts]); nn = np.array([(q.X(), q.Y(), q.Z()) for q in nor]) * (-1 if flip else 1)
        f = np.array([[t.Triangle(i).Value(k) - 1 for k in (1, 2, 3)] for i in range(1, t.NbTriangles() + 1)])
        if flip:
            f = f[:, ::-1]
        # The triangles say which way is out, and the normals must agree.
        c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        if np.einsum('ij,ij->', c, nn[f].mean(1)) < 0:
            nn = -nn
        look = SLOT if slot and number == len(all_faces) - 1 else faces(face) if faces else None
        if drop and drop(face):
            continue
        long = sum(e.length for e in face.edges())
        got.append([look, p, nn, f, 2 * face.area / max(long, 1e-6), face.geom_type == GeomType.PLANE])
    # A narrow broken edge takes the normals of the wider faces beside it. So it shades as a round edge and needs no points of its own.
    at = {}
    for g in got:
        for i, q in enumerate(np.round(g[1], 3)):
            at.setdefault(tuple(q), []).append((g[4], g[2][i], g[5]))
    for g in got:
        new = g[2].copy()
        for i, q in enumerate(np.round(g[1], 3)):
            here = at[tuple(q)]
            if g[4] < bevel:
                near = [w for wide, w, _ in here if wide > g[4] * 1.15 and .45 < w @ g[2][i] < .98]
                if near:
                    new[i] = max(near, key=lambda w: w @ g[2][i]); continue
            if few and any(not flat for _, _, flat in here):
                m = np.sum([w for _, w, _ in here], 0); m = m / np.linalg.norm(m) if np.linalg.norm(m) > .3 else g[2][i]
                if m @ g[2][i] > .3:
                    new[i] = m
        g.append(new)
    return [(g[0], g[1], g[6], g[3]) for g in got]


PARTS = {}
MOVES = {}
PLACES = {}


def part(name, origin, wall=False):
    PARTS[name] = p = Part(name, origin, wall)
    return p


# ---------------------------------------------------------------- the chain and its wheels
def teeth(count, tip, x0, x1):
    """The tooth form of ISO 606 for roller chain: a seat for the roller, convex flanks, and the tip. The middle of one seat lies towards +z."""
    R, d1, edges = wheel(count), 2 * ROLLER, []
    ri, re, seat = .505 * d1, .12 * d1 * (count + 2), math.radians(130 - 90 / count) / 2
    P = lambda w, r: np.array((r * cos(w), r * sin(w)))
    X = lambda q: Vector(x0, *q)
    ends = []
    for i in range(count):
        w = pi / 2 + 2 * pi * i / count; C, sides = P(w, R), []
        for s in (-1, 1):
            E = C + P(w + pi - s * seat, ri); F = E + (E - C) / ri * re; far = np.linalg.norm(F)
            # Where the flank reaches the circle of the tips.
            u = (far * far + tip * tip - re * re) / (2 * far); v = math.sqrt(tip * tip - u * u); e = F / far; o = np.array((-e[1], e[0]))
            T = min((e * u + o * v, e * u - o * v), key=lambda q: np.linalg.norm(q - E)); sides.append((E, None, T))
        ends.append((C + P(w + pi, ri), sides))
    for i, (mid, (a, b)) in enumerate(ends):
        t = ends[(i + 1) % count][1][0]
        # The flanks are so flat that a line is within 0.4 mm of them.
        edges += [Edge.make_line(X(a[2]), X(a[0])), Edge.make_three_point_arc(X(a[0]), X(mid), X(b[0])), Edge.make_line(X(b[0]), X(b[2])), Edge.make_line(X(b[2]), X(t[2]))]
    body = Solid.extrude(Face(Wire(edges)), Vector(x1 - x0, 0, 0))
    # The teeth get thinner towards their tips, so that they find their way between the plates.
    s, e = tip - 6, 1.5
    return body.intersect(turn('x', [(x0, 0), (x0, s), (x0 + e, tip + .01), (x1 - e, tip + .01), (x1, s), (x1, 0)])).solids()[0]


def ring(p, count, tip, x, inner):
    """The same teeth as a mesh with only the corners that show: a seat in three steps, two flanks and the tip."""
    solid, looks = teeth(count, tip, -x, x), {'steel': ([], [], []), 'bright': ([], [], [])}
    R, ri, seat, e, half = wheel(count), .505 * 2 * ROLLER, math.radians(130 - 90 / count) / 2, 1.5, pi / count
    P = lambda w, r: np.array((r * cos(w), r * sin(w))); line = []
    re = .12 * 2 * ROLLER * (count + 2)
    C = P(0, R); E = C + P(pi - seat, ri); F = E + (E - C) / ri * re; far = np.linalg.norm(F); u = (far * far + tip * tip - re * re) / (2 * far); v = math.sqrt(tip * tip - u * u); k = F / far
    T = min((k * u + np.array((-k[1], k[0])) * v, k * u - np.array((-k[1], k[0])) * v), key=lambda q: np.linalg.norm(q - E))
    # One gap: from the tip below it, down into the seat and up to the tip above it. Each point with its normal.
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
    # The bush that holds it on the shaft: three screws pull it into the hub.
    p.add(cut(turn('x', [(-19, 20.1), (-19, 26), (26, 26), (27, 25), (27, 20.1)]), box(0, 40, 0, 40, -5.2, 5.2)), 'steel', DARK, n=24)
    p.add(box(6, 32, 12, 22.4, -5, 5, .6), 'bright', BRIGHT)
    for i in range(3):
        w = math.radians(60 + 120 * i); p.add(bolt(5, '+x', (24, 31 * cos(w), 31 * sin(w)), washer=False), 'steel', DARK)


def sprocket_small():
    p = part('sprocket-small', (CX, AY, AZ)); R = wheel(SMALL)
    ring(p, SMALL, R + 4, WIDE, 28)
    p.add(turn('x', [(-13, 13), (-13, 30), (-11.5, 31.5), (19.5, 31.5), (21, 30), (21, 13)]), 'steel', IRON, n=20)
    # The shaft of the gearbox turns with it, so it is a piece of this.
    p.add(rod('x', -19, 40, 14, c=1.5), 'bright', BRIGHT, n=20)
    p.add(box(-17, 12, 9, 16.5, -4, 4, .5), 'bright', BRIGHT)
    p.add(rod('y', 30.5, 34, 4, (0, 13), c=.6), 'steel', DARK, n=8)


def waist(axis, half, r, w, a0, a1):
    """The plate of a link: two round ends, and a waist that runs into them without a corner."""
    X = lambda u, v: Vector(*at3(axis, a0, u, v)); R = (w * w + half * half - r * r) / (2 * (r - w)); k = r / (r + R); u, v = (w + R) * k, half * (1 - k); edges = []
    # u is along y and v along z, where the pins are.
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


# ---------------------------------------------------------------- the drum
def drum():
    p = part('drum', (0, DY, DZ))
    tube = turn('x', [(-HALF, 40), (-HALF, DR - 1.5), (-HALF + 1.5, DR), (HALF - 1.5, DR), (HALF, DR - 1.5), (HALF, 40)])
    p.add(tube, 'steel', IRON, n=36, drop=lambda f: abs(f.center().X) < HALF - 30 and f.geom_type == GeomType.CYLINDER and f.radius < 50)
    for s in (1, -1):
        a, b, c = s * HALF, s * (HALF + 9), s * (HALF + 24)
        p.add(turn('x', [(a, 0), (a, 58), (b, 58), (b, 30), (c, 27), (c, 0)]), 'steel', DARK, n=24)
        for i in range(4):
            w = pi / 2 * i + .3; p.add(bolt(8, '+x' if s > 0 else '-x', (b, 46 * cos(w), 46 * sin(w)), washer=False), 'steel', IRON)
    p.add(rod('x', HALF, CX + 40, 20, c=2), 'bright', BRIGHT, n=24)
    p.add(rod('x', -1620, -HALF, 20, c=2), 'bright', BRIGHT, n=24)
    # Collars beside the bearings keep it from wandering.
    for s in (1, -1):
        a = s * 1532; p.add(rod('x', min(a, a + s * 10), max(a, a + s * 10), 30, c=1.5), 'steel', DARK, n=20)
    # The strip that holds the end of the curtain. Its hinge is at +z, and the strip lies below that.
    strip = slab('x', [(-34, DR - 9), (-34, DR + 1.5), (-30, DR + 5), (-6, DR + 5), (2, 75), (2, 72), (-6, DR - 3)], -1440, 1440)
    p.add(strip, 'steel', IRON)
    for x in (-1420, -1330, 1330, 1420):
        p.add(screw(7, (0, -.16, 1), (x, -19, DR + 4.6), roll=x, h=4), 'steel', DARK, n=10)


# ---------------------------------------------------------------- the bearing plate
def cheek():
    p = part('cheek', (1550, DY, DZ), wall=True); W = -DZ
    plate = slab('x', [(-150, W + 1, 4), (-150, W + 70, 20), (-66, 74, 52), (66, 74, 52), (130, W + 70, 20), (130, W + 1, 4)], -5, 5, c=1.2, holes=[(0, 0, 24)])
    # Its rims have rusted most, because there the paint went first.
    rim = lambda f: ('paint', GREEN, .78, None) if 2 * f.area / sum(e.length for e in f.edges()) < 11 else None
    p.add(plate, 'paint', GREEN, rust=.34, n=24, faces=rim)
    iron = slab('x', [(-156, W + .5), (-156, W + 8), (136, W + 8), (136, W + .5)], 5, 76, c=1)
    leg = slab('x', [(-156, W + .5), (-156, W + 72), (136, W + 72), (136, W + .5)], 5, 13, c=1)
    p.add(fuse(iron, leg), 'paint', GREEN, rust=.42, faces=rim)
    for y in (-128, -50, 30, 108):
        p.add(bolt(14, '+z', (52, y, W + 8), stud=9, roll=y), 'steel', IRON)
    for y in (-110, -10, 90):
        p.add(bolt(12, '+x', (13, y, W + 46), roll=y), 'steel', IRON); p.add(bolt(12, '-x', (-5, y, W + 46), washer=False, stud=5, roll=y), 'steel', IRON)
    # The bearing: a cast flange on four bolts, and a cup round the inner ring.
    flange = slab('x', [(-52, -52, 13), (52, -52, 13), (52, 52, 13), (-52, 52, 13)], 5, 17, c=1.5)
    p.add(flange, 'paint', GREEN, rust=.22, n=20, solid=cut(flange, rod('x', 0, 20, 27)))
    p.add(turn('x', [(17, 28), (17, 44), (20, 41), (32, 37), (35, 34), (35, 28)]), 'paint', GREEN, rust=.2, n=24)
    p.add(turn('x', [(20, 21.5), (20, 29), (33.5, 29), (33.5, 25), (38, 25), (38, 21.5)]), 'steel', DARK, n=20, drop=lambda f: f.center().X < 21)
    for u in (-38, 38):
        for v in (-38, 38):
            p.add(bolt(11, '+x', (17, u, v), roll=u + v), 'steel', IRON); p.add(bolt(11, '-x', (-5, u, v), washer=False, stud=4, roll=u), 'steel', IRON)
    p.add(put(turn('z', [(0, 0), (0, 5), (5, 5), (5, 3), (9, 3), (10, 4.2), (13, 2.6), (13, 0)]), (0, .55, 1), (25, 18, 33)), 'brass', n=10)
    return p


# ---------------------------------------------------------------- the gearbox
def gearbox():
    p = part('gearbox', (CX, AY, AZ)); paint = dict(kind='paint', tint=GREEN, rust=.16)
    # Its cover on the side of the chain, the housing with the seam where its halves meet, and the neck on the side of the motor.
    p.add(turn('x', [(30, 17), (30, 26), (33, 28), (33, 54), (35, 56), (44, 56), (44, 17)]), n=26, **paint)
    p.add(turn('x', [(44, 0), (44, 70), (47, 73), (70, 82), (98, 86), (98, 98), (100, 100), (109, 100), (109, 0)]), n=28, **paint)
    p.add(turn('x', [(110, 0), (110, 100), (119, 100), (121, 98), (121, 86), (150, 82), (178, 56), (188, 50), (201, 50), (202, 40), (205, 36), (205, 11.6), (196, 11.6), (196, 0)]), n=28, **paint)
    for i in range(6):
        w = pi / 3 * i + .3; p.add(bolt(7, '-x', (33, 43 * cos(w), 43 * sin(w)), washer=False, roll=i * 17), 'steel', IRON)
    for i in range(8):
        w = 2 * pi * i / 8 + .2
        if abs(cos(w) + 1) > .25:
            p.add(bolt(7, '-x', (98, 92.5 * cos(w), 92.5 * sin(w)), washer=False, roll=i * 23), 'steel', IRON); p.add(bolt(7, '+x', (121, 92.5 * cos(w), 92.5 * sin(w)), washer=False, roll=i * 31), 'steel', IRON)
    for w in (35, 90, 145, 215, 325):
        a = math.radians(w)
        rib = slab('z', [(45, 58), (98, 80), (98, 95), (92, 95), (45, 71)], -3, 3, c=1); p.add(spin(rib, 'x', w), **paint)
        rib = slab('z', [(121, 80), (178, 48), (178, 58), (150, 88), (121, 95)], -3, 3, c=1); p.add(spin(rib, 'x', w), **paint)
    # The sump with its feet.
    p.add(box(54, 172, -106, -40, -58, 58, 5), n=16, **paint)
    for s in (1, -1):
        a, b = sorted((s * 50, s * 100)); foot = box(56, 170, -112, -100, a, b, 1.5); p.add(foot, **paint)
        for x in (72, 154):
            p.add(bolt(11, '+y', (x, -100, s * 82), roll=x), 'steel', IRON)
            web = slab('x', [(-100, s * 57), (-100, s * 94), (-94, s * 94), (-62, s * 57)], x + 12, x + 18, c=0); p.add(web, **paint)
    # The cover to look at the wheels, towards the room.
    pad = [box(62, 96, -20, 20, 74, 88, 2), box(60, 97, -22, 22, 88, 92, 1)]
    for s in pad:
        p.add(spin(s, 'x', -38), **paint)
    for x in (65, 92):
        for y in (-17, 17):
            p.add(spin(screw(3.4, '+z', (x, y, 92), roll=x + y * 3), 'x', -38), 'steel', IRON, n=8)
    # Oil: a glass to see how much there is, a plug to let it out, and one on top to fill it that lets the air through.
    p.add(turn('z', [(57, 9), (57, 15), (63, 15), (65, 13), (65, 9), (61, 8), (61, 0), (57, 0)], (134, -62)), 'brass', n=16)
    p.add(rod('z', 60, 62.2, 8.6, (134, -62)), 'plain', OIL, rough=.06, n=16)
    p.add(bolt(9, '+z', (78, -90, 58)), 'brass')
    p.add(rod('y', 82, 96, 7, (0, 134), c=1), 'brass', n=12); p.add(turn('y', [(96, 0), (96, 10), (104, 10), (108, 7), (108, 0)], (0, 134)), 'brass', n=12)
    for x in (72, 104.5 + 45):
        p.add(eye((x, 82, 0)), 'steel', IRON)
    return p


def eye(at, r=11, t=4.4, n=10):
    circle = [(0, 6 + r + t * .5 + r * cos(2 * pi * i / n), r * sin(2 * pi * i / n)) for i in range(n + 1)]
    t0 = Tube(circle, t, 5, ends=False); p, nn, f = t0.mesh; t0.mesh = (p + np.array(at), nn, f); t0.line = t0.line + np.array(at)
    return [t0, turn('y', [(at[1], 0), (at[1], 11), (at[1] + 4, 11), (at[1] + 8, 6), (at[1] + 8, 0)], (at[2], at[0]))]


# ---------------------------------------------------------------- the motor
def motor():
    p = part('motor', (2000, AY, AZ)); paint = dict(kind='paint', tint=GREEN, rust=.14)
    p.add(turn('x', [(0, 12.5), (0, 31), (9, 31), (12, 62), (18, 78), (26, 93), (34, 93), (34, 12.5)]), n=30, **paint)
    p.add(turn('x', [(34, 0), (34, 82), (218, 82), (218, 0)]), n=32, **paint)
    p.add(turn('x', [(218, 0), (218, 93), (226, 93), (228, 91), (240, 84), (240, 0)]), n=32, **paint)
    for i in range(32):
        w = 360 / 32 * (i + .5)
        # None where the box for the cables and the feet are.
        if abs(w - 90) < 26 or abs(w - 180) < 12:
            continue
        fin = slab('x', [(80, -2.2), (94, -1.2), (94, 1.2), (80, 2.2)], 34, 218); p.add(spin(fin, 'x', w), bevel=2.6, **paint)
    for i in range(4):
        w = pi / 4 + pi / 2 * i; p.add(bolt(7, '-x', (22, 82 * cos(w), 82 * sin(w)), washer=False), 'steel', IRON)
    for s in (1, -1):
        a, b = sorted((s * 48, s * 98)); foot = box(40, 210, -112, -101, a, b, 1.5); p.add(foot, **paint)
        for x in (62, 188):
            p.add(bolt(11, '+y', (x, -101, s * 84), roll=x), 'steel', IRON)
        for x in (78, 172):
            p.add(slab('x', [(-102, s * 50), (-102, s * 94), (-60, s * 62), (-60, s * 50)], x - 4, x + 4), **paint)
    # The box for the cables looks into the room.
    p.add(box(70, 172, -34, 34, 70, 86, 1.5), **paint)
    p.add(box(66, 176, -44, 44, 86, 128, 3), n=16, **paint); p.add(box(64, 178, -46, 46, 129, 136, 2), **paint)
    for x in (71, 171):
        for y in (-39, 39):
            p.add(screw(4, '+z', (x, y, 136), roll=x + y), 'steel', IRON, n=10)
    gland(p, '-y', (121, -44, 108)); PLACES['motor-cable'] = (2121, AY - 76, AZ + 108)
    p.add(eye((126, 88, 0)), 'steel', IRON)
    # The cowl over the fan, with slots in rings to let the air in.
    p.add(turn('x', [(236, 90), (236, 92.5), (312, 92.5), (318, 89), (320, 84), (320, 80), (316, 80)]), n=32, **paint)
    slots = []
    for r0, r1, k in ((25, 34, 4), (42, 52, 5), (60, 71, 6)):
        for i in range(k):
            gap = math.degrees(7 / r0); slots.append(turn('x', [(310, r0), (310, r1), (330, r1), (330, r0)], start=360 / k * i + gap / 2, sweep=360 / k - gap))
    p.add(cut(rod('x', 317.2, 319.6, 82), *slots), n=20, drop=lambda f: f.geom_type == GeomType.PLANE and f.normal_at(f.center()).X < -.9 or f.geom_type == GeomType.CYLINDER and f.radius > 81, **paint)
    p.add(rod('x', 314, 321, 14.2, c=1), **paint)
    for w in (30, 150, 270):
        a = math.radians(w); p.add(screw(4, (0, cos(a), sin(a)), (243, 92 * cos(a), 92 * sin(a))), 'steel', IRON, n=8)
    return p


def gland(p, to, at, r=11):
    """Where a cable goes in: a hexagon, a nut and a collar of rubber."""
    p.add(put(slab('z', hexagon(r * 1.15), 0, 7, c=.8), to, at), 'brass')
    p.add(put(turn('z', [(7, 0), (7, r), (19, r), (24, r * .72), (24, 0)]), to, at), 'brass', n=10)
    p.add(put(turn('z', [(24, 0), (24, r * .62), (31, r * .5), (31, 0)]), to, at), 'plain', BLACK, rough=.6, n=8)


def fan():
    p = part('fan', (2284, AY, AZ)); PLACES['fan'] = (2284, AY, AZ)
    p.add(rod('x', -14, 14, 20), 'paint', DARK, rust=.3, n=14); p.add(rod('x', -14, -11.5, 77), 'paint', DARK, rust=.3, n=20)
    for i in range(6):
        p.add(spin(slab('x', [(18, -1.3), (78, -1.3), (78, 1.3), (18, 1.3)], -12, 16), 'x', 60 * i), 'paint', DARK, rust=.3)
    return p


# ---------------------------------------------------------------- the brake
ARM_Y, ARM_Z, SHOE = -85., 50., 60.25
OPENS, LIFTS = .020, mm(.012)
ROLL_Y, ROLL_Z, ROLL_R, REST = 198., -14., 8., .3
WEDGE = OPENS * ROLL_Y / LIFTS


def brake_drum():
    p = part('brake-drum', (1930, AY, AZ))
    p.add(turn('x', [(-22.5, 52), (-22.5, 59), (-21.5, 60), (21.5, 60), (22.5, 59), (22.5, 52), (4, 51), (4, 24), (-4, 24), (-4, 51)]), 'steel', IRON, n=30, faces=lambda f: ('bright', BRIGHT, None, None) if f.geom_type == GeomType.CYLINDER and f.radius > 59.5 else None)
    p.add(rod('x', -61, 76, 11, c=1), 'bright', BRIGHT, n=16)
    p.add(turn('x', [(-46, 0), (-46, 20), (-44, 22), (-4, 26), (4, 26), (22, 22), (22, 0)]), 'steel', DARK, n=20)
    p.add(bolt(7, '+y', (-34, 21, 0), washer=False), 'steel', IRON)
    # The coupling to the motor: two flanges with a disc of rubber between them.
    p.add(turn('x', [(26, 0), (26, 38), (27, 39), (35, 39), (36, 38), (36, 0)]), 'steel', IRON, n=24); p.add(turn('x', [(46, 0), (46, 38), (47, 39), (55, 39), (56, 38), (60, 22), (67, 21), (67, 0)]), 'steel', IRON, n=24)
    p.add(turn('x', [(36, 0), (36, 37), (46, 37), (46, 0)]), 'plain', BLACK, rough=.75, n=20)
    for i in range(4):
        w = pi / 2 * i + .4
        p.add(bolt(7, '-x', (26, 30 * cos(w), 30 * sin(w)), washer=False, roll=40 * i), 'steel', DARK); p.add(bolt(7, '+x', (56.5, 30 * cos(w), 30 * sin(w)), washer=False, roll=70 * i), 'steel', DARK)
        p.add(rod('x', -6, -3.9, 9, (38 * cos(w), 38 * sin(w))), 'steel', DARK, n=12)
    return p


def brake_arm():
    p = part('brake-arm', (1930, AY + ARM_Y, AZ + ARM_Z)); paint = dict(kind='paint', tint=GREY, rust=.3); P = lambda y: y - ARM_Y; Z = lambda z: z - ARM_Z
    side = [(-11, -11, 10.9), (-11, 11, 10.9), (20, 22, 20), (P(-28), Z(94), 20), (P(60), Z(94), 24), (P(86), Z(94), 10), (P(125), Z(46), 8), (P(121), Z(28), 7.5), (P(105), Z(28), 7.5), (P(78), Z(72), 10), (P(-28), Z(76), 20), (12, 2, 6)]
    for s in (1, -1):
        a, b = sorted((s * 11, s * 17)); p.add(slab('x', side, a, b, c=.8), n=18, solid=slab('x', side, a, b, holes=[(0, 0, 5.4)]), **paint)
    # The shoe is cast, and hangs between the arms on a pin. Its lining is riveted on.
    at = (P(0), Z(0))
    p.add(turn('x', [(-20, SHOE), (-20, SHOE + 6), (20, SHOE + 6), (20, SHOE)], at, start=50, sweep=65), 'plain', LINING, rough=.9, n=40)
    p.add(turn('x', [(-20, SHOE + 6), (-20, SHOE + 12), (20, SHOE + 12), (20, SHOE + 6)], at, start=52, sweep=61), n=40, **paint)
    p.add(slab('x', [(P(-22), Z(68)), (P(-12), Z(90)), (P(12), Z(90)), (P(34), Z(68))], -10, 10, c=1), **paint)
    p.add(rod('x', -21, 21, 5.5, (P(0), Z(84)), c=.8), 'bright', BRIGHT, n=12)
    p.add(rod('x', -10.9, 10.9, 9, bore=5.4), n=14, **paint)
    p.add(rod('x', -10, 10, ROLL_R, (ROLL_Y, ROLL_Z), c=.8), 'bright', BRIGHT, n=14); p.add(rod('x', -20.5, 20.5, 4, (ROLL_Y, ROLL_Z), c=.6), 'steel', IRON, n=10)
    # What the spring presses on.
    p.add(cut(box(-20, 20, P(74), P(98), Z(94), Z(99), 1), rod('z', Z(80), Z(120), 7.5, (0, P(88)))), 'steel', IRON)
    p.add(coil('z', Z(99), Z(133), 11, 2.1, 5, (0, P(88)), steps=8, sides=4), 'steel', DARK)
    MOVES['brake-arm'] = {'turn': OPENS, 'axis': [1, 0, 0]}
    return p


def brake_coil():
    p = part('brake-coil', (1930, AY, AZ)); paint = dict(kind='paint', tint=GREY, rust=.25)
    p.add(box(-34, 34, -112, -105, -160, 100, 1.2), **paint)
    for z in (50, -50):
        for s in (1, -1):
            a, b = sorted((s * 18, s * 25)); p.add(slab('x', [(-105, z - 17), (-85, z - 12, 11), (-73.5, z, 5), (-85, z + 12, 11), (-105, z + 17)], a, b, c=.8), n=16, **paint)
        p.add(rod('x', -29, 29, 5, (-85, z), c=.8), 'bright', BRIGHT, n=12)
    for x in (-26, 26):
        for z in (-140, 90):
            p.add(bolt(9, '+y', (x, -105, z), roll=x), 'steel', IRON)
    # The post at the wall and the arm that holds the magnet over the drum.
    post = box(-30, 30, -106, 150, -158, -150); arm = cut(box(-30, 30, 142, 150, -158, 46), rod('y', 130, 160, 15.5))
    p.add(soft(fuse(post, arm), 1.2), n=16, **paint)
    for x in (-27, 21):
        p.add(slab('x', [(80, -150.5), (142.5, -150.5), (142.5, -60)], x, x + 6, c=.8), **paint); p.add(slab('x', [(-105.5, -150.5), (-60, -150.5), (-105.5, -112)], x, x + 6, c=.8), **paint)
    # The magnet: an iron frame open to the room, the coil in it, and brass screws for its wires.
    frame = cut(box(-44, 44, 150, 226, -24, 24), box(-32, 32, 164, 212, -30, 30), rod('y', 140, 240, 15))
    p.add(soft(frame, 1.2, lambda e: e.geom_type == GeomType.LINE), 'steel', DARK, n=16)
    p.add(turn('y', [(165, 0), (165, 29), (168, 30), (208, 30), (211, 29), (211, 0)]), 'plain', (.050, .026, .015), rough=.5, n=20, solid=rod('y', 165, 211, 30, bore=15))
    p.add(rod('y', 164, 166, 31.5), 'plain', SLATE, rough=.6, n=20, solid=rod('y', 164, 166, 31.5, bore=15)); p.add(rod('y', 210, 212, 31.5), 'plain', SLATE, rough=.6, n=20, solid=rod('y', 210, 212, 31.5, bore=15))
    p.add(box(-20, 20, 172, 196, 28, 34, 1.2), 'plain', SLATE, rough=.5)
    for x in (-11, 11):
        p.add(screw(5, '+z', (x, 184, 34), roll=x * 5), 'brass', n=10)
    p.add(coil('y', 226, 250, 9, 1.6, 4, steps=8, sides=4), 'steel', IRON)
    for x in (-37, 37):
        for y in (158, 218):
            p.add(bolt(6, '+z', (x, y, 24), washer=False, roll=x + y), 'steel', IRON)
    # The rod that joins the arms, with a nut at each end that holds the springs.
    p.add(rod('z', -146, 146, 5, (0, 88), c=1), 'bright', (.7, .68, .64), n=10)
    for s in (1, -1):
        to = '+z' if s > 0 else '-z'; p.add(put(turn('z', [(0, 0), (0, 14), (3, 15), (5, 15), (5, 0)]), to, (0, 88, s * 128.5)), 'steel', DARK, n=16); p.add(bolt(10, to, (0, 88, s * 133.5), washer=False), 'steel', IRON)
    PLACES['coil-cable'] = (1930, AY + 184, AZ + 38)
    return p


def brake_core():
    y = ARM_Y + ROLL_Y; p = part('brake-core', (1930, AY + y, AZ)); PLACES['brake-core'] = (1930, AY + y, AZ)
    # The rollers of the arms lean on its slopes. It is wider below, and so it spreads them when the magnet lifts it.
    a = math.atan(WEDGE); w = ROLL_Z + ARM_Z - (ROLL_R + REST) / cos(a); at = lambda h: w - h * WEDGE
    p.add(slab('x', [(-17, -at(-17)), (-17, at(-17)), (12, at(12)), (12, -at(12))], -9, 9, c=1), 'steel', IRON)
    p.add(rod('y', 12, 88, 13, c=1.5), 'bright', BRIGHT, n=18); p.add(rod('y', 88, 150, 4), 'bright', BRIGHT, n=10)
    p.add(rod('y', 138, 141, 12, c=.6), 'steel', IRON, n=14); p.add(bolt(8, '+y', (0, 141, 0), washer=False), 'steel', IRON)
    MOVES['brake-core'] = {'move': [0, LIFTS / 1000, 0]}
    return p


# ---------------------------------------------------------------- the frame on the wall
def channel(axis, a0, a1, u0, u1, v0, v1, opens, t=5, c=1.):
    """Rolled channel iron along an axis. opens is the side without a web: '+u', '-u', '+v' or '-v'."""
    pts = [(0, 0), (1, 0), (1, 1), (0, 1)]; w, h = u1 - u0, v1 - v0
    if opens[1] == 'v':
        o = [(0, 0), (w, 0), (w, h), (w - t, h), (w - t, t), (t, t), (t, h), (0, h)]
        if opens[0] == '-':
            o = [(x, h - y) for x, y in o]
    else:
        o = [(0, 0), (w, 0), (w, t), (t, t), (t, h - t), (w, h - t), (w, h), (0, h)]
        if opens[0] == '-':
            o = [(w - x, y) for x, y in o]
    return slab(axis, [(u0 + x, v0 + y) for x, y in o], a0, a1, c=c)


def bracket():
    p = part('bracket', (1930, AY, AZ), wall=True); W, paint = -AZ, dict(kind='paint', tint=RED, rust=.34)
    p.add(channel('x', -232, 292, -162, -112, 62, 102, '-v'), **paint); p.add(channel('x', -232, 292, -162, -112, -102, -62, '+v'), **paint)
    for x in (-196, 236):
        p.add(channel('z', W + .5, 104, x - 20, x + 20, -212, -162.2, '-v'), **paint)
        p.add(channel('y', -430, -150, W + .5, W + 34, x - 32, x + 32, '+u'), **paint)
        p.add(slab('x', [(-418, W + 34), (-392, W + 34), (-211, 40), (-211, 74)], x - 4, x + 4, c=1), **paint)
        p.add(slab('x', [(-424, W + 28), (-418, W + 28), (-211, 74), (-211, 82)], x - 19, x + 19, c=1), **paint)
        for s in (1, -1):
            p.add(slab('x', [(-162, s * 60), (-162, s * 34), (-116, s * 60)], x - 3, x + 3), **paint) if s < 0 else None
        for y in (-400, -262):
            p.add(bolt(13, '+z', (x, y, W + 5.5), stud=9, roll=y), 'steel', IRON)
    p.add(channel('x', -164.5, 204.5, -330, -290, W + .5, W + 26, '+v', t=4), **paint)
    return p


# ---------------------------------------------------------------- the bar, the guides and the switch that ends the way
BAR_H, SEAL, BAR_W, GZ, GAP, DEEP, OPEN_W = (mm(x) for x in (M['bar']['h'], M['bar']['seal'], M['bar']['w'], M['guide']['z'], M['guide']['gap'], M['guide']['deep'], M['opening']['w']))
PIN_X, PIN_Y, PIN_R, WHEEL_R, LEVER = 1395., 62., 7., 9., 55.
# The strips are 3 thick and the steel 4. In front of that stands the switch.
FRONT = GZ + GAP / 2 + 7
PIVOT = (PIN_X + LEVER, mm(M['run']['limit']) + PIN_Y + PIN_R + WHEEL_R, FRONT + 51)


def bar():
    p = part('bar', (0, 0, GZ)); L, paint = 1382, dict(kind='paint', tint=YELLOW, rust=.2)
    seal = cut(slab('x', [(SEAL, -19), (SEAL, 19), (0, 19, 15), (0, -19, 15)], -L + 4, L - 4), slab('x', [(SEAL - 4, -15), (SEAL - 4, 15), (4, 15, 11), (4, -15, 11)], -L, L))
    p.add(seal, 'plain', BLACK, rough=.62, n=20)
    # A plate in the middle that carries the hinge, and rolled angle iron on both sides of it.
    e = BAR_W / 2 - 6
    p.add(box(-e, e, 34, BAR_H - 6.8, -2.5, 2.5, .8), 'steel', IRON)
    p.add(turn('x', [(-e, 5.9), (-e, 7.4), (e, 7.4), (e, 5.9)], (BAR_H, 0), start=52, sweep=256), 'steel', ZINC, n=18)
    p.add(slab('x', [(SEAL, 2.6), (SEAL, 44), (SEAL + 6, 44, 2), (SEAL + 6, 8.5, 5), (84, 8.5, 2), (84, 2.6)], -L, L, c=.8), n=12, **paint)
    p.add(slab('x', [(SEAL, -2.6), (SEAL, -31), (SEAL + 6, -31, 2), (SEAL + 6, -8.5, 5), (84, -8.5, 2), (84, -2.6)], -L, L, c=.8), n=12, **paint)
    for i in range(12):
        x = -1250 + i * 2500 / 11
        if abs(abs(x) - 620) > 90:
            p.add(bolt(9, '+z', (x, 66, 8.5), roll=i * 37), 'steel', IRON)
            if i % 2:
                p.add(bolt(9, '-z', (x, 66, -8.5), washer=False, roll=i * 53), 'steel', IRON)
    # The shoes that run in the guides.
    for s in (1, -1):
        a, b = sorted((s * (L + 4), s * BAR_W / 2)); p.add(box(a, b, 34, 94, -12, 12, 3), 'steel', DARK, bevel=3.4)
    for x in (-620, 620):
        p.add(Tube(bend([(x - 70, 54, 8), (x - 70, 54, 48), (x + 70, 54, 48), (x + 70, 54, 8)], 16), 7.5, 8, ends=False, solid=True), 'steel', DARK)
        for s in (-70, 70):
            p.add(rod('z', 8.4, 13, 15, (x + s, 54), c=1), 'steel', DARK, n=14)
    # The finger that strikes the switch stands out past the edge of the guide.
    f = FRONT - GZ + 5
    lug = fuse(box(1336, 1386, PIN_Y - 13, PIN_Y + 13, 8.4, 14), box(1380, 1386, PIN_Y - 13, PIN_Y + 13, 8.4, f + 6), box(1380, 1404, PIN_Y - 9, PIN_Y + 9, f, f + 6))
    p.add(soft(lug, .8), **paint)
    for x in (1347, 1367):
        p.add(bolt(6, '+z', (x, PIN_Y, 14), washer=False, roll=x), 'steel', IRON)
    p.add(rod('z', f + 5.5, PIVOT[2] - GZ + 1.2, PIN_R, (PIN_X, PIN_Y), c=1), 'bright', BRIGHT, n=14)
    return p


def guide():
    p = part('guide', (OPEN_W / 2, 0, 0), wall=True); zinc = dict(kind='steel', tint=ZINC); g, y1 = GAP / 2, mm(M['guide']['y'])
    a, b = GZ - g - 7, GZ + g + 7
    p.add(channel('y', 0, y1 - 60, a, b, .5, DEEP + 4, '-v', t=4, c=.8), **zinc)
    for z0, z1 in ((a + 4, GZ - g), (GZ + g, b - 4)):
        p.add(box(2.5, 28, 4, y1 - 62, z0, z1, .6), 'plain', BLACK, rough=.7)
    # The mouth where the curtain comes down from the drum. Its lip towards the room ends lower, because the roll grows
    # until it is close above it, and it leaves room at the side for the finger of the bar.
    y0 = y1 - 60
    p.add(slab('x', [(y0, b - 4), (y0, b), (y1 - 20, b + 11), (y1 - 14, b + 15), (y1 - 14, b + 10), (y1 - 20, b + 7)], 8, DEEP + 4), **zinc)
    p.add(slab('x', [(y0, a), (y0, a + 4), (y1 - 2, a - 9), (y1 - 2, a - 13)], .5, DEEP + 4), **zinc)
    p.add(slab('x', [(y0, a), (y0, b), (y1 - 20, b + 11), (y1 - 2, a + 30), (y1 - 2, a - 13)], DEEP, DEEP + 4), **zinc)
    x = DEEP + 4.2
    p.add(slab('y', [(45.6, x), (45.6, x + 54), (51, x + 54), (51, x + 9, 4), (55, x + 5, 0), (b - 3, x + 5), (b - 3, x)], 0, y1 - 24, c=.8), n=12, kind='steel', tint=IRON)
    for i in range(6):
        y = 130 + 505 * i; p.add(bolt(12, '+z', (x + 32, y, 51), stud=8, roll=y), 'steel', DARK)
    for i in range(5):
        y = 380 + 505 * i; p.add(Tube([(x + 1.5, y - 22, b - 3), (x + 2, y - 14, b - 1.6), (x + 2, y + 14, b - 1.6), (x + 1.5, y + 22, b - 3)], [1.4, 3.2, 3.2, 1.4], 6), 'steel', DARK)
    return p


def limit_body():
    p = part('limit-body', PIVOT); paint = dict(kind='paint', tint=GREY, rust=.22); PLACES['limit-body'] = PLACES['limit-lever'] = PIVOT
    p.add(box(-46, 34, -82, 30, -50.5, -45, 1), **paint)
    p.add(box(-27, 27, -72, 24, -45, -14, 3.5), bevel=4, **paint); p.add(box(-29, 29, -74, 26, -14, -9.5, 1.5), **paint)
    for x in (-23, 23):
        for y in (-68, 20):
            p.add(screw(3.6, '+z', (x, y, -9.5), roll=x + y, h=2.4), 'steel', IRON, n=8)
    p.add(rod('z', -9.5, -6.5, 10, c=1), n=14, **paint)
    for x, y in ((-38, -60), (-38, 16)):
        p.add(bolt(6, '+z', (x, y, -45), roll=x + y), 'steel', IRON)
    gland(p, '-y', (0, -72, -29), 9); PLACES['limit-cable'] = (PIVOT[0], PIVOT[1] - 102, PIVOT[2] - 29)
    return p


def limit_lever():
    p = part('limit-lever', PIVOT)
    p.add(slab('z', [(9, -9, 8.9), (9, 9, 8.9), (-LEVER - 6, 7, 6.9), (-LEVER - 6, -7, 6.9)], 1.6, 5, c=.6), 'steel', ZINC, n=14)
    p.add(rod('z', -6, 1.6, 6, c=.4), 'bright', BRIGHT, n=12); p.add(bolt(6, '+z', (0, 0, 5)), 'steel', IRON)
    p.add(turn('z', [(-6, 0), (-6, WHEEL_R - 1.5), (-4.5, WHEEL_R), (0, WHEEL_R), (1.2, WHEEL_R - 1), (1.2, 0)], (-LEVER, 0)), 'brass', n=18)
    p.add(rod('z', 5, 6.6, 3.4, (-LEVER, 0), c=.6), 'bright', BRIGHT, n=10); p.add(rod('z', -7.2, -6, 3.4, (-LEVER, 0), c=.5), 'bright', BRIGHT, n=10)
    MOVES['limit-lever'] = {'arm': LEVER / 1000, 'gap': (WHEEL_R + PIN_R) / 1000, 'pin': [PIN_X / 1000, PIN_Y / 1000]}
    return p


# ---------------------------------------------------------------- the control box
INSIDE = 9.
SITS = (6., -8., INSIDE)
DOOR = 105.


def control_box():
    p = part('box', (0, 0, 0), wall=True); W, H, D = 130., 190., 150.; paint = dict(kind='paint', tint=GREEN, rust=.24); inner = dict(kind='paint', tint=(.42, .42, .36), rust=.1)
    shell = cut(box(-W, W, -H, H, .4, D), box(-W + 2.5, W - 2.5, -H + 2.5, H - 2.5, 3, D - 2.5), box(-W + 13, W - 13, -H + 13, H - 13, D - 10, D + 10))
    p.add(soft(shell, .8), **paint)
    p.add(slab('x', [(H, .4), (H + 6, .4), (H + 3.5, D + 22), (H - 9, D + 25), (H - 9, D + 22.5), (H, D + 20)], -W - 7, W + 7, c=.6), **paint)
    for x in (-95, 95):
        for s in (1, -1):
            a, b = sorted((s * (H - 2), s * (H + 26))); p.add(slab('z', [(x - 14, a, 0 if s > 0 else 9), (x + 14, a, 0 if s > 0 else 9), (x + 14, b, 9 if s > 0 else 0), (x - 14, b, 9 if s > 0 else 0)], .4, 4.4), **paint); p.add(bolt(9, '+z', (x, s * (H + 16), 4.4), roll=x + s), 'steel', IRON)
    p.add(box(-114, 114, -172, 172, 5, INSIDE, .8), **inner)
    for x in (-104, 104):
        for y in (-162, 162):
            p.add(screw(5, '+z', (x, y, INSIDE), roll=x + y), 'steel', IRON, n=10)
    # The switch that cuts everything off, and three fuses in porcelain.
    p.add(box(-100, -22, 82, 160, INSIDE, 44, 2), 'plain', SLATE, rough=.55); p.add(rod('z', 44, 52, 24, (-61, 121), c=2), 'plain', SLATE, rough=.5, n=20); p.add(soft(slab('z', [(-67, 98, 4), (-55, 98, 4), (-55, 144, 4), (-67, 144, 4)], 52, 74), 2), 'plain', (.30, .022, .014), rough=.42, n=12)
    for i in range(3):
        x = 12 + 34 * i
        p.add(box(x - 14, x + 14, 82, 160, INSIDE, 30, 2.5), 'plain', CREAM, rough=.22); p.add(turn('z', [(30, 0), (30, 12.5), (35, 12), (35, 10), (50, 10), (53, 7), (53, 0)], (x, 121)), 'plain', CREAM, rough=.2, n=12)
        for y in (90, 152):
            p.add(screw(5, '+z', (x, y, 30), roll=x + y), 'brass', n=8)
    # The strip with the ends of the wires.
    p.add(box(-100, 100, -156, -126, INSIDE, 24, 1.5), 'plain', SLATE, rough=.5)
    for i in range(10):
        x = -88 + 176 / 9 * i; p.add(box(x - 6, x + 6, -153, -129, 24, 28), 'brass')
        p.add(screw(4, '+z', (x, -146, 28), roll=i * 41, h=2.6, slot=False), 'brass')
    # The door hangs open.
    hinge = (W + 1, 0, D + 1); swing = lambda s: spin(s, 'y', DOOR, hinge)

    def swung(q):
        x, z, w = q[0] - hinge[0], q[2] - hinge[2], math.radians(DOOR); return hinge[0] + x * cos(w) + z * sin(w), q[1], hinge[2] - x * sin(w) + z * cos(w)
    tray = cut(box(-W, W, -H + 4, H - 4, D + 1, D + 19), box(-W + 2.5, W - 2.5, -H + 6.5, H - 6.5, D, D + 16.5))
    p.add(swing(soft(tray, .8)), **paint)
    seal = cut(box(-W + 3, W - 3, -H + 7, H - 7, D + 12, D + 16.5), box(-W + 14, W - 14, -H + 18, H - 18, D, D + 30)); p.add(swing(seal), 'plain', BLACK, rough=.8)
    out, back = D + 19, D + 16.5
    for i, (x, tint) in enumerate(((-62, (.02, .11, .035)), (0, (.018, .018, .018)), (62, (.26, .016, .010)))):
        p.add(swing(rod('z', out, out + 5, 17, (x, 0), c=1.5, bore=11)), 'bright', BRIGHT, n=14); p.add(swing(turn('z', [(out, 0), (out, 12), (out + 8, 12), (out + 10, 10), (out + 10, 0)], (x, 0))), 'plain', tint, rough=.35, n=14)
        p.add(swing(box(x - 15, x + 15, -17, 17, back - 38, back, 1.5)), 'plain', SLATE, rough=.55)
        for y in (-10, 10):
            p.add(swing(screw(4, '-z', (x, y, back - 38), roll=y * 3 + i * 30)), 'brass', n=8)
    for name, x, tint in (('box-lamp-left', -38, (.20, .012, .008)), ('box-lamp-right', 38, (.012, .10, .03))):
        p.add(swing(turn('z', [(out, 11), (out, 18), (out + 3, 18), (out + 9, 15), (out + 9, 11)], (x, 92))), 'bright', BRIGHT, n=14); p.add(swing(turn('z', [(out, 0), (out, 12), (out + 9, 12), (out + 14, 10), (out + 17, 5.5), (out + 18, 0)], (x, 92))), 'plain', tint, rough=.12, n=12)
        p.add(swing(rod('z', back - 30, back, 13, (x, 92), c=1)), 'plain', SLATE, rough=.55, n=10); PLACES[name] = swung((x, 92, out + 12))
    p.add(swing(rod('z', out, out + 4, 11, (-W + 24, 0), c=.8)), 'bright', BRIGHT, n=16); p.add(swing(box(-W + 21, -W + 27, -18, 18, out + 4, out + 14, 1.5)), 'bright', BRIGHT)
    p.add(swing(box(-W - 6, -W + 26, -5, 5, back - 6, back - 2.5, .6)), 'bright', BRIGHT)
    for y in (-130, 130):
        p.add(rod('y', y - 24, y + 24, 5.5, (D + 1, W + 1), c=.8), 'steel', IRON, n=12)
    for name, to, at in (('box-cable-top', '+y', (-61, H + 3, 60)), ('box-cable-left', '-y', (-55, -H, 70)), ('box-cable-right', '-y', (25, -H, 70))):
        gland(p, to, at); s = 1 if to == '+y' else -1; PLACES[name] = (at[0], at[1] + s * 30, at[2])
    for a, b, tint, sag in wires():
        q = lambda e: np.array(e, float); m0, m1 = q(a) + (0, 0, 12), q(b) + (0, 0, 12)
        mid, down = (m0[1] + m1[1]) / 2 + sag, np.sign(m1[1] - m0[1]) * 12
        # Across only where there is room for two bends side by side.
        way = [a, m0, (m0[0], mid, 26), (m1[0], mid, 26), m1, b] if abs(m0[0] - m1[0]) > 24 else [a, m0 + (0, down, -14), m1 + (0, -down, -14), b]
        p.add(Tube(bend(way, 9, 2 if len(way) < 5 else 1), 1.9, 4, ends=False), 'plain', tint, rough=.55)
    PLACES['contactor'] = SITS
    return p


def wires():
    red, black, white = (.22, .015, .01), (.02, .02, .02), (.34, .32, .25)
    X = lambda i: -88 + 176 / 9 * i
    return [((-85, 84, 30), (X(0), -132, 28), black, 0), ((-74, 84, 30), (X(1), -132, 28), red, 6), ((12, 90, 32), (SITS[0] - 44, SITS[1] + 52, 24), red, 0), ((46, 90, 32), (SITS[0], SITS[1] + 52, 24), black, 3), ((80, 90, 32), (SITS[0] + 44, SITS[1] + 52, 24), white, 6),
            ((SITS[0] - 44, SITS[1] - 58, 24), (X(3), -132, 28), red, 0), ((SITS[0] + 34, SITS[1] - 58, 24), (X(6), -132, 28), black, 4), ((SITS[0] + 58, SITS[1] - 58, 24), (X(8), -132, 28), white, 8)]


POLES = (-44, 0, 44)
CLOSES = 6.


def contactor():
    p = part('contactor', SITS)
    p.add(box(-74, 74, -64, 60, 0, 10, 1.5), 'plain', SLATE, rough=.5)
    for x in (-67, 67):
        for y in (-57, 53):
            p.add(screw(5, '+z', (x, y, 10), roll=x * y), 'steel', IRON, n=10)
    # The magnet, and the coil round its core.
    p.add(cut(box(-34, 34, -60, -14, 10, 44, 1.2), box(-24, 24, -70, 0, 18, 60)), 'steel', DARK); p.add(box(-10, 10, -47, -27, 10, 44, .8), 'bright', BRIGHT)
    p.add(rod('z', 19, 40, 20, (0, -37), c=2, bore=10), 'plain', (.13, .035, .015), rough=.45, n=20)
    for x in POLES:
        # Two contacts that stand still, one above the other. The bridge joins them.
        for y0, y1, t in ((25, 56, 1), (-9, 3, 0)):
            p.add(box(x - 9, x + 9, y0, y1, 10, 14), 'brass'); p.add(box(x - 7, x + 7, y0 + 1, y0 + 9, 14, 40), 'brass'); p.add(box(x - 6, x + 6, y0 + 2, y0 + 8, 40, 43), 'bright', BRIGHT)
            if t:
                p.add(screw(5.5, '+z', (x, 48, 14), roll=x), 'brass', n=10)
    for x in (-66, -22, 22, 66):
        p.add(slab('z', [(x - 1.5, 23), (x + 1.5, 23), (x + 1.5, 59), (x - 1.5, 59)], 10, 72), 'plain', CREAM, rough=.8)
    return p


def contactor_bridge():
    p = part('contactor-bridge', SITS)
    z = 43 + CLOSES
    p.add(box(-60, 60, 8, 20, z + 6, z + 18, 1.5), 'plain', SLATE, rough=.45)
    for x in POLES:
        p.add(box(x - 6, x + 6, -8, 36, z + 3, z + 6, .7), 'brass')
        for y in (-3, 30):
            p.add(box(x - 5, x + 5, y - 3, y + 3, z, z + 3.2), 'bright', BRIGHT)
        p.add(screw(5, '+z', (x, 14, z + 18), roll=x * 3), 'brass', n=10)
    p.add(box(-7, 7, -30, 14, z + 8, z + 15, 1), 'plain', SLATE, rough=.45); p.add(box(-33, 33, -58, -16, 44 + CLOSES, z + 8, 1), 'steel', DARK); p.add(bolt(7, '+z', (0, -37, z + 8)), 'steel', IRON)
    MOVES['contactor-bridge'] = {'move': [0, 0, -CLOSES / 1000]}
    return p


# ---------------------------------------------------------------- the chain wheel for a day without current
HAND = (-1620., DY, DZ)
CRANK = (-72., 34.)


def hand_box():
    p = part('hand-box', HAND, wall=True); PLACES['hand-box'] = HAND; paint = dict(kind='paint', tint=GREEN, rust=.24); (cy, cz) = CRANK
    p.add(slab('x', [(50, -46, 40), (50, 46, 40), (cy - 16, cz + 38, 30), (cy - 38, cz + 20, 24), (cy - 36, cz - 34, 24)], -72, -8, c=2.5), n=24, bevel=4, **paint)
    p.add(turn('x', [(14, 21), (14, 30), (12, 32), (-8, 34), (-8, 21)]), n=24, **paint)
    p.add(turn('x', [(-72, 0), (-72, 38), (-76, 36), (-76, 0)]), n=24, **paint)
    p.add(turn('x', [(-72, 0), (-72, 24), (-80, 20), (-80, 0)], CRANK), n=18, **paint)
    for i in range(6):
        w = pi / 3 * i; p.add(bolt(6, '-x', (-72, 43 * cos(w), 43 * sin(w)), washer=False, roll=i * 19), 'steel', IRON) if i not in (2, 3) else None
    p.add(bolt(8, '+z', (-40, -8, 48)), 'brass')
    # An arm to the wall keeps the box from turning with the shaft.
    p.add(fuse(box(-46, -38, -62, -26, -DZ + 7, -30), box(-70, -14, -84, -4, -DZ + .5, -DZ + 8)), **paint)
    for y in (-72, -16):
        p.add(bolt(11, '+z', (-26, y, -DZ + 8), stud=7, roll=y), 'steel', IRON)
    return p


def hand_wheel():
    at = (HAND[0] - 100, HAND[1] + CRANK[0], HAND[2] + CRANK[1]); p = part('hand-wheel', at); PLACES['hand-wheel'] = at; paint = dict(kind='paint', tint=RED, rust=.36)
    p.add(turn('x', [(-13, 58), (-13, 73), (-10, 75), (-4, 64), (4, 64), (10, 75), (13, 73), (13, 58)]), n=26, **paint)
    p.add(rod('x', -16, 16, 17, c=2), n=20, **paint)
    for i in range(5):
        p.add(spin(slab('x', [(14, -7), (59, -5), (59, 5), (14, 7)], -5, 5, c=1.5), 'x', 72 * i), **paint)
    # Ribs across the groove, so that the links of the hand chain do not slip.
    for i in range(10):
        p.add(spin(slab('x', [(63, -3.5), (71, -2), (71, 2), (63, 3.5)], -8, 8), 'x', 36 * i), **paint)
    p.add(rod('x', -24, 19.5, 9, c=1), 'bright', BRIGHT, n=14); p.add(bolt(10, '-x', (-16, 0, 0)), 'steel', IRON)
    return p


# ---------------------------------------------------------------- light, and the file
def rays(seed, n):
    """Directions over the half sphere round z, more of them where they count more."""
    r = np.random.default_rng(seed); u, v = (np.arange(n) + r.random()) / n, (np.arange(n) * .618034 + r.random()) % 1
    return np.column_stack([np.sqrt(u) * np.cos(2 * pi * v), np.sqrt(u) * np.sin(2 * pi * v), np.sqrt(1 - u)])


def seen(world, P, N, far, n, seed=1):
    """How much of the half sphere over each point is free, 0 to 1."""
    d = rays(seed, n); a = np.where(np.abs(N[:, :1]) < .7, np.array([[1., 0, 0]]), np.array([[0, 1., 0]])); t = np.cross(N, a); t /= np.linalg.norm(t, axis=1)[:, None]; b = np.cross(N, t)
    D = (t[:, None] * d[None, :, :1] + b[:, None] * d[None, :, 1:2] + N[:, None] * d[None, :, 2:]).reshape(-1, 3); O = np.repeat(P + N * .05, n, 0); out = np.zeros(len(D))
    for i in range(0, len(D), 400000):
        hit = world.ray.intersects_first(O[i:i + 400000], D[i:i + 400000]); free = hit < 0
        if far:
            some = np.where(~free)[0]; f = hit[some]; A = world.triangles[f][:, 0]; nn = world.face_normals[f]
            dist = np.einsum('ij,ij->i', A - O[i + some], nn) / np.where(np.abs(np.einsum('ij,ij->i', D[i + some], nn)) < 1e-9, 1e-9, np.einsum('ij,ij->i', D[i + some], nn)); out[i + some] = np.clip(dist / far, 0, 1) ** .7
        out[i:i + 400000][free] = 1
    return out.reshape(-1, n).mean(1)


def finish(part):
    """Joins the pieces of a part by what they are made of, leaves out what nobody can see, and bakes how much light reaches each point."""
    looks, P, N, F, R = list(part.runs), [], [], [], []
    at = 0
    for r, look in enumerate(looks):
        for p, n, f in part.runs[look]:
            P.append(p); N.append(n); F.append(f + at); R.append(np.full(len(f), r)); at += len(p)
    P, N, F, R = np.concatenate(P), np.concatenate(N), np.concatenate(F), np.concatenate(R)
    area = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1); F, R = F[area > 1e-4], R[area > 1e-4]
    wall = []
    if part.wall:
        w = -part.origin[2]; a, b = P.min(0) - 3000, P.max(0) + 3000; wall = [trimesh.Trimesh([(a[0], a[1], w), (b[0], a[1], w), (b[0], b[1], w), (a[0], b[1], w)], [(0, 1, 2), (0, 2, 3)], process=False)]
    world = trimesh.util.concatenate([trimesh.Trimesh(P, F, process=False), *wall])
    T = P[F]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); fn /= np.linalg.norm(fn, axis=1)[:, None]; mid = T.mean(1); free = np.zeros(len(F))
    for w in (mid, *(mid + (T[:, k] - mid) * .85 for k in range(3))):
        free = np.maximum(free, seen(world, w, fn, 0, 48))
    # A long triangle can lie under something at all four of these points and still be seen beside it.
    long = np.where((free == 0) & (np.linalg.norm(T - T[:, [1, 2, 0]], axis=2).max(1) > 6))[0]; r = np.random.default_rng(3).random((400, 2)); r = np.where(r.sum(1, keepdims=True) > 1, 1 - r, r)
    for i in long:
        q = T[i, 0] + r[:, :1] * (T[i, 1] - T[i, 0]) + r[:, 1:] * (T[i, 2] - T[i, 0]); free[i] = seen(world, q, np.repeat(fn[i:i + 1], len(q), 0), 0, 24).max()
    keep = free > 0; hidden = int((~keep).sum()); F, R = F[keep], R[keep]
    # Points that mean the same become one, for each look by itself.
    scale = max(np.abs(P[F]).max() / 32000, .02); look = np.zeros(len(P), int); look[F.ravel()] = np.repeat(R, 3); used = np.unique(F); same = {}
    # Faces that meet at a shallow angle share their normal: that is how castings look, and it saves points.
    for v in used:
        same.setdefault((look[v], *np.round(P[v], 2)), []).append(v)
    for g in same.values():
        while g:
            mates = [v for v in g if N[v] @ N[g[0]] > .76]; mean = N[mates].sum(0); mean /= np.linalg.norm(mean); g = [v for v in g if v not in mates]; N[mates] = mean
    q, m = np.round(P / scale).astype(int), np.round(N * 127).astype(int); key = {}; points, tris, runs = [], [], []
    for r in range(len(looks)):
        start = len(points)
        for f in F[R == r]:
            t = []
            for v in f:
                k = (r, *q[v], *m[v])
                if k not in key:
                    key[k] = len(points); points.append(v)
                t.append(key[k])
            if len(set(t)) == 3:
                tris.append(t)
        if len(points) > start:
            runs.append((looks[r], len(points) - start))
    tris = np.array(tris); V = np.array(points); p, n = P[V], N[V]
    # The light at a corner is taken a little inside its triangles. Where another piece covers it, its neighbours say how dark it is.
    pull = np.zeros_like(p); count = np.zeros(len(p))
    for k in range(3):
        np.add.at(pull, tris[:, k], p[tris].mean(1)); np.add.at(count, tris[:, k], 1)
    to = pull / count[:, None] - p; to -= n * np.einsum('ij,ij->i', to, n)[:, None]; far = np.linalg.norm(to, axis=1); p2 = p + to * (np.minimum(1.2, far * .3) / np.maximum(far, 1e-6))[:, None]
    light = seen(world, p2, n, 70, 96, 5); near = np.zeros(len(p)); deep = light < .04
    for k in range(3):
        for j in range(3):
            if j != k:
                np.maximum.at(near, tris[:, k], light[tris[:, j]])
    light = np.where(deep, np.maximum(light, near * .7), light)
    return dict(name=part.name, scale=scale / 1000, pos=q[V], nor=m[V], shade=np.clip(.12 + .88 * light ** .85, 0, 1), tris=tris, runs=runs, hidden=hidden)


def write(out, done):
    head, body = [], b''
    for d in done:
        head.append({'name': d['name'], 'points': len(d['pos']), 'corners': int(d['tris'].size), 'scale': d['scale'],
                     'runs': [{k: v for k, v in (('kind', look[0]), ('tint', [round(x, 3) for x in look[1]]), ('rust', look[2]), ('rough', look[3]), ('points', n)) if v is not None} for look, n in d['runs']]})
        for a in (d['pos'].astype('<i2'), d['nor'].astype('i1'), np.round(d['shade'] * 255).astype('u1'), d['tris'].astype('<u2')):
            b = a.tobytes(); body += b + b'\0' * (-len(b) % 4)
    j = json.dumps({'scale': 1, 'places': {k: [round(x / 1000, 5) for x in v] for k, v in PLACES.items()}, 'moves': MOVES, 'parts': head}, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    open(out, 'wb').write(struct.pack('<I', len(j)) + j + body)
    print('head', len(j))
    return 4 + len(j) + len(body)


# ---------------------------------------------------------------- does anything touch?
def bounds(solids):
    out = []
    for s in solids:
        b = s.bounding_box(); out.append((tuple(b.min), tuple(b.max)))
    return np.array(out, float).reshape(-1, 2, 3)


def gap(A, B, stop=1e9):
    """The smallest distance between two lots of solids, 0 when they touch or overlap. Pairs whose boxes are farther apart than that are left out."""
    a, b, best = bounds(A), bounds(B), stop
    far = np.linalg.norm(np.maximum(0, np.maximum(a[:, None, 0] - b[None, :, 1], b[None, :, 0] - a[:, None, 1])), axis=2)
    for k in np.argsort(far, axis=None):
        i, j = np.unravel_index(k, far.shape)
        if far[i, j] >= best:
            break
        best = min(best, BRepExtrema_DistShapeShape(A[i].wrapped, B[j].wrapped).Value())
    return best


def lever_angle(lift):
    """How far the finger of the bar has turned the lever of the switch, in radians. Past the end the lever springs back."""
    up, reach = lift + PIN_Y - PIVOT[1], WHEEL_R + PIN_R; far = math.hypot(up, LEVER)
    if up <= -reach or up > 0 and far >= LEVER + reach:
        return 0.
    return math.atan2(up, LEVER) + math.acos(min(1, (far * far + LEVER * LEVER - reach * reach) / (2 * LEVER * far)))


def check():
    rows, P = [], {k: v.placed() for k, v in PARTS.items()}

    def row(what, value, least, most=None):
        rows.append((what, value, least, most, value >= least - 1e-6 and (most is None or value <= most + 1e-6)))

    def least(what, moving, still, want):
        """moving: name of a pose to its solids. The tightest pose is written down."""
        got = {}
        for pose, solids in moving.items():
            for name, others in still.items():
                got[f'{what}{pose and " " + pose} - {name}'] = gap(solids, others)
        k = min(got, key=got.get); row(k, got[k], want)
    x0, x1, z1, top = OPEN_W / 2, OPEN_W / 2 + 120, 45, 2920
    frame = [box(x0, x1, 0, top, 0, z1), box(-x1, -x0, 0, top, 0, z1), box(-x0, x0, mm(M['opening']['h']), top, 0, z1)]
    left = {k: PARTS[k].placed(mirror='x') for k in ('cheek', 'guide')}; roll = [rod('x', -1450, 1450, 170, (DY, DZ))]
    room = {'cheek': P['cheek'], 'left cheek': left['cheek'], 'gearbox': P['gearbox'], 'bracket': P['bracket'], 'frame': frame, 'guide': P['guide'], 'left guide': left['guide'], 'brake-coil': P['brake-coil'], 'hand-box': P['hand-box'], 'limit-body': P['limit-body']}
    least('drum', {f'at {d}': PARTS['drum'].placed(deg=d) for d in (0, 22, 45, 67, 180)}, room, 1)
    tooth = 180 / BIG
    least('sprocket-big', {f'at {d:.1f}': PARTS['sprocket-big'].placed(deg=d) for d in (0, tooth, 90)}, room, 5)
    least('sprocket-small', {f'at {d:.1f}': PARTS['sprocket-small'].placed(deg=d) for d in (0, 180 / SMALL)}, room, 1)
    # The chain as a train of boxes, as wide as its pins and as high as its plates, loose on one side, on the other, and on both.
    trains = {}
    for loose in (0, SLACK / 2, SLACK):
        for step in (0, .5):
            Q, out = [roller(i + step, loose) for i in range(LINKS)], []
            for i in range(LINKS):
                (ya, za), (yb, zb) = Q[i], Q[(i + 1) % LINKS]; s = box(-10.6, 10.6, -8, 8, -PITCH / 2 - 8, PITCH / 2 + 8).rotate(Axis((0, 0, 0), (1, 0, 0)), math.degrees(math.atan2(ya - yb, zb - za)))
                out.append(s.moved(Location((CX, (ya + yb) / 2, (za + zb) / 2))))
            trains[f'loose {loose:.0f}, {step}'] = out
    least('chain', trains, {**room, 'wall': [box(1000, 2400, 1500, 3500, -20, 0)]}, 5)
    least('rolled curtain', {'': roll}, {k: v for k, v in room.items() if k not in ('hand-box',)}, 5)
    # The bar on its whole way. When the gate is open it hangs at 2642, after it has swung up to 2696: OPEN and FILM in machine.ts.
    finger = len(PARTS['bar'].solids) - 1; lifts = (0, 700, 1360, 2050, 2500, 2530, 2560, 2642, 2696, 2720)
    least('bar', {f'at {h}': PARTS['bar'].placed((0, h, 0)) for h in lifts}, {'guide': P['guide'], 'left guide': left['guide'], 'frame': frame, 'limit-body': P['limit-body'], 'cheek': P['cheek'], 'drum': P['drum']}, 1)
    least('bar', {f'at {h}': PARTS['bar'].placed((0, h, 0)) for h in (2500, 2560, 2642, 2696)}, {'rolled curtain': roll}, 5)
    turned = {h: PARTS['limit-lever'].placed(about=(0, 0, 1), deg=-math.degrees(lever_angle(h))) for h in (2480, 2500, 2510, 2525, 2540, 2555, 2560, 2580, 2642)}
    least('limit-lever', {f'at {h}': v for h, v in turned.items()}, {'guide': P['guide']}, 5)
    got = {h: gap(v, PARTS['bar'].placed((0, h, 0), only=lambda i, q: i != finger)) for h, v in turned.items()}; h = min(got, key=got.get); row(f'limit-lever - bar without its finger at {h}', got[h], 5)
    for h in (2500, 2540):
        row(f'limit-lever - finger at {h}, they touch', gap(turned[h], PARTS['bar'].placed((0, h, 0), only=lambda i, q: i == finger)), 0, .05)
    # The brake shut, half open and open. The core rises and its slopes push the arms apart.
    others = {k: P[k] for k in ('gearbox', 'motor', 'bracket')}; arm, core = PARTS['brake-arm'], PARTS['brake-core']
    for f, a, b in ((0, 0, .5), (1, 1, 5)):
        for side in ('front', 'back'):
            deg = math.degrees(OPENS * f); q = arm.placed(deg=deg) if side == 'front' else back_arm(deg); row(f'{side} brake shoe - brake-drum, {"open" if f else "shut"}', gap(q, P['brake-drum']), a, b)
    for f in (0, .5, 1):
        up = core.placed((0, LIFTS * f, 0)); row(f'brake-core - brake-arm at {f}', gap(up, arm.placed(deg=math.degrees(OPENS * f))), 0, .6)
        least(f'brake-core at {f}', {'': up}, {'brake-coil': P['brake-coil'], 'brake-drum': P['brake-drum']}, 1)
        least(f'brake-arm at {f}', {'front': arm.placed(deg=math.degrees(OPENS * f)), 'back': back_arm(math.degrees(OPENS * f))}, {**others, 'brake-coil': P['brake-coil']}, .2)
    least('brake-drum', {'': P['brake-drum'], 'at 45': PARTS['brake-drum'].placed(deg=45)}, {'gearbox': P['gearbox'], 'motor': P['motor'], 'brake-coil': P['brake-coil'], 'bracket': P['bracket']}, .5)
    least('fan', {'': P['fan'], 'at 30': PARTS['fan'].placed(deg=30)}, {'motor': P['motor']}, 1)
    least('hand-wheel', {'': P['hand-wheel']}, {'hand-box': P['hand-box'], 'left cheek': left['cheek']}, .4)
    least('hand-box', {'': P['hand-box']}, {'left cheek': left['cheek'], 'frame': frame}, 1)
    least('contactor-bridge', {'': P['contactor-bridge']}, {'contactor': P['contactor']}, 1)
    row('contactor-bridge - contactor, pulled in', gap(PARTS['contactor-bridge'].placed((0, 0, -CLOSES + .02)), P['contactor']), 0, .1)
    least('contactor', {'': P['contactor'], 'bridge': P['contactor-bridge']}, {'box': PARTS['box'].placed(only=lambda i, q: q.bounding_box().max.Z > 40)}, 1)
    print(f"\n{'gap, in millimetres':72}{'is':>8}{'at least':>10}{'at most':>9}")
    for what, value, a, b, ok in rows:
        print(f"{what:72}{value:8.2f}{a:10.2f}{'' if b is None else f'{b:.2f}':>9}{'' if ok else '  WRONG'}")
    free = min((r for r in rows if r[3] is None), key=lambda r: r[1]); print(f'the smallest gap where nothing may touch: {free[1]:.2f}, {free[0]}')
    return all(r[4] for r in rows)


def back_arm(deg):
    """The other arm of the brake: the same one, mirrored at the plane of the shaft."""
    p = PARTS['brake-arm']; at = (p.origin[0], p.origin[1], p.origin[2] - 2 * ARM_Z)
    return [q for s in p.solids for q in s.rotate(Axis((0, 0, 0), (1, 0, 0)), deg).mirror(Plane.XY).moved(Location(at)).solids()]


def build():
    sprocket_big(); sprocket_small(); link('link-inner', True); link('link-outer', False); drum(); cheek(); gearbox(); motor(); fan(); brake_drum(); brake_arm(); brake_coil(); brake_core(); bracket()
    bar(); guide(); limit_body(); limit_lever(); control_box(); contactor(); contactor_bridge(); hand_box(); hand_wheel()


if __name__ == '__main__':
    build()
    done = [finish(p) for p in PARTS.values()]
    for d in done:
        print(f"{d['name']:18}{len(d['tris']):6} triangles {len(d['pos']):6} points {d['hidden']:5} hidden  {np.round(d['pos'].min(0) * d['scale'], 3)} {np.round(d['pos'].max(0) * d['scale'], 3)}")
    size = write(sys.argv[1], done)
    print(sum(len(d['tris']) for d in done), 'triangles', sum(len(d['pos']) for d in done), 'points', size, 'bytes')
    faults = [f"{d['name']} has {len(d['tris'])} triangles" for d in done if len(d['tris']) > 5000 or d['name'].startswith('link') and len(d['tris']) > 220]
    faults += ['too many triangles'] * (sum(len(d['tris']) for d in done) > 34000) + ['the file is too large'] * (size > 480000)
    if '--no-check' not in sys.argv and not check():
        faults.append('gaps')
    if faults:
        sys.exit('WRONG: ' + ', '.join(faults))
