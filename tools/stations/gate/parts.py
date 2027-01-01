import numpy as np
from build123d import Axis, GeomType, Location, Plane
from nanocct.BRep import BRep_Tool
from nanocct.BRepMesh import BRepMesh_IncrementalMesh
from nanocct.StdPrs import StdPrs_ToolTriangulatedShape
from nanocct.TopAbs import TopAbs_REVERSED
from nanocct.TopLoc import TopLoc_Location
from measures import pi
from shapes import Own, Tube

GREEN, GREY, RED, YELLOW = (.115, .185, .135), (.24, .27, .26), (.40, .095, .045), (.80, .43, .03)
ZINC, IRON, DARK, BRIGHT = (1., 1.02, 1.04), (.74, .70, .68), (.42, .39, .38), (.88, .87, .84)
BLACK, LINING, OIL, CREAM, SLATE = (.014, .014, .014), (.055, .042, .030), (.22, .085, .012), (.46, .43, .34), (.035, .038, .040)


SLOT = ('plain', (.012, .011, .010), None, .9)


class Part:
    def __init__(self, name, origin, wall=False):
        self.name, self.origin, self.wall, self.runs, self.solids = name, origin, wall, {}, []

    def add(self, shape, kind, tint=(1, 1, 1), rust=None, rough=None, n=12, bevel=2.2, faces=None, drop=None, solid=None):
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
        c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        if np.einsum('ij,ij->', c, nn[f].mean(1)) < 0:
            nn = -nn
        look = SLOT if slot and number == len(all_faces) - 1 else faces(face) if faces else None
        if drop and drop(face):
            continue
        long = sum(e.length for e in face.edges())
        got.append([look, p, nn, f, 2 * face.area / max(long, 1e-6), face.geom_type == GeomType.PLANE])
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
