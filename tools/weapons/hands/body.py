"""The bare hand below the glove of the model, and the glove laid over it. Needs Blender's Python (bpy)."""
import bpy  # noqa: F401  first, or mathutils is not there
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

import source
from frame import FINGERS, JOINTS, Axis
from mesh import fair, halve, normals, unit

#: Where the leather ends: so far before the middle joint of a finger, or the last joint of the thumb.
EDGE = {'index': 0.0075, 'middle': 0.0085, 'ring': 0.008, 'little': 0.0050, 'thumb': 0.0105}
UP = {'index': (-0.12, 0, 1), 'middle': (0.03, 0, 1), 'ring': (0.05, 0, 1), 'little': (0.0, 0, 1)}


def axes():
    out = {k: Axis(JOINTS[k], UP[k]) for k in FINGERS if k != 'thumb'}
    a = Axis(JOINTS['thumb'], (-0.75, 0.6, 0.1))
    _, z, x = a.frame(a.at[3])
    out['thumb'] = Axis(JOINTS['thumb'], (z - x) / 2 ** 0.5)  # the nail of the thumb looks an eighth of a turn further round
    return out


AXES = axes()


def edge(k):
    """How far along its line the leather of a finger ends."""
    return AXES[k].at[2 if k == 'thumb' else 1] - EDGE[k]


def tree(p, f):
    return BVHTree.FromPolygons([Vector(x) for x in p.tolist()], f.tolist())


def cast(bvh, at, way, far=0.08):
    """How far it is from each point to the skin, looking the given way."""
    out = np.empty(len(at))
    for i, (a, w) in enumerate(zip(at.tolist(), way.tolist())):
        out[i] = bvh.ray_cast(Vector(a), Vector(w), far)[3] or np.nan
    return out


def bare(raw):
    """The hand without plates, strap and glove, closed at the end of the forearm: a net of corners and faces."""
    place, _, uv, face = source.load(raw)
    colour = source.picture(raw, 'baseColor')
    _, p, f = source.weld(place, face)
    mid = np.clip(uv[face].mean(1), 0, 0.9999)
    c = colour[(mid[:, 1] * len(colour)).astype(int), (mid[:, 0] * len(colour)).astype(int)].astype(float)
    skin = np.zeros(len(p), bool)
    skin[f[whole(f, c[:, 0] > c[:, 1] * 1.35)].ravel()] = True
    n = normals(p, f)
    x, y, z = ((p + source.WRIST) * 1000).T
    plates = ((y > 18) & (y < 143) & (x > -34) & (n[:, 2] > -0.15) & (z > 4)) | ((y >= 135) & (y < 168) & (n[:, 2] > 0.25) & (z > 8)) | ((y > 3) & (y < 60))
    p = fair(p, f, plates)
    # Then the leather itself comes off: everything under the glove moves in by its thickness, and is laid smooth with the skin around it.
    n = normals(p, f)
    glove = ~skin & (p[:, 1] > -0.03)
    near = glove.copy()
    near[f[glove[f].any(1)].ravel()] = True
    p = p - n * 0.0014 * glove[:, None]
    p = fair(p, f, near, 0.02)
    # The sleeve goes, the forearm below it is drawn on as it begins.
    keep = (p[f][:, :, 1] > -0.098).all(1)
    used, f = np.unique(f[keep], return_inverse=True)
    p, f = p[used], f.reshape(-1, 3)
    for _ in range(2):
        [p], f = halve(p, f)
        p = p - 0.35 * lift(p, f)
        p = p + 0.36 * lift(p, f)
    return p, f


def whole(f, some, least=60):
    """Only those of the chosen faces that hang together in a large piece: a brown thread in the glove is not skin."""
    i = np.flatnonzero(some)
    n = f.max() + 1
    tie = coo_matrix((np.ones(3 * len(i)), (f[i].ravel(), np.roll(f[i], 1, 1).ravel())), (n, n))
    piece = connected_components(tie, False)[1][f[i, 0]]
    out = np.zeros(len(f), bool)
    out[i[np.bincount(piece)[piece] >= least]] = True
    return out


def lift(p, f):
    """How far each corner stands out from the middle of its neighbours. Rims stay where they are."""
    from mesh import edges, flow
    e, of = edges(f)
    rim = np.zeros(len(p), bool)
    rim[e[np.bincount(of.ravel(), minlength=len(e)) == 1].ravel()] = True
    out = p - flow(p, f, p, 1, 1.0)
    out[rim] = 0
    return out


def thing(name, p, f):
    m = bpy.data.meshes.new(name)
    m.from_pydata(p.tolist(), [], f.tolist())
    m.update()
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    return o


def read(o):
    m = o.data
    m.calc_loop_triangles()
    p, f = np.empty(len(m.vertices) * 3), np.empty(len(m.loop_triangles) * 3, int)
    m.vertices.foreach_get('co', p)
    m.loop_triangles.foreach_get('vertices', f)
    return p.reshape(-1, 3), f.reshape(-1, 3)


def slice_off(o, at, way, fill=True):
    """Takes away what lies beyond a plane."""
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.bisect(plane_co=at, plane_no=way, use_fill=fill, clear_outer=True, threshold=1e-7)
    bpy.ops.object.mode_set(mode='OBJECT')


def bump(x, wide):
    return np.exp(-(x / wide) ** 2)


def finger(bvh, k, around=20):
    """The skin of a finger as a tube of rings: places (rings, around + 1, 3), and for each ring how far along the line it is. The seam runs along the
    side of the palm. The model gives the thickness; joints, pads and creases, which it lacks, are added here."""
    a = AXES[k]
    first, tip = edge(k) - 0.007, a.at[3]
    joints = a.at[1:3] if k != 'thumb' else a.at[2:3]
    # Rings lie closest at the joints, where they have to bend.
    s = [first]
    while s[-1] < tip:
        s.append(s[-1] + 0.0031 - 0.0011 * max(bump(s[-1] - j, 0.007) for j in joints))
    s = np.array(s) * 1.0
    s = first + (s - first) * (tip - first) / (s[-1] - first)
    lean = np.concatenate([np.zeros(len(s)), np.radians([14, 28, 42, 56, 70, 82])])
    s = np.concatenate([s, np.full(6, tip)])
    turn = np.linspace(-np.pi, np.pi, around + 1)
    y, z, x = a.frame(s)
    out = z[:, None] * np.cos(turn)[None, :, None] + x[:, None] * np.sin(turn)[None, :, None]
    way = out * np.cos(lean)[:, None, None] + y[:, None] * np.sin(lean)[:, None, None]
    at = np.broadcast_to(a.point(s)[:, None], way.shape)
    r = cast(bvh, at.reshape(-1, 3), way.reshape(-1, 3)).reshape(way.shape[:2])
    r[:, -1] = r[:, 0]
    for _ in range(2):  # a little smoother than the model, whose edges show here and there
        ring = r[:, :-1]
        ring = ring * 0.6 + 0.2 * (np.roll(ring, 1, 1) + np.roll(ring, -1, 1))
        ring[1:-1] = ring[1:-1] * 0.6 + 0.2 * (ring[2:] + ring[:-2])
        r = np.concatenate([ring, ring[:, :1]], 1)
    size = {'thumb': 1.25, 'little': 0.8}.get(k, 1.0)
    up, down, side = np.clip(np.cos(turn), 0, 1) ** 1.5, np.clip(-np.cos(turn), 0, 1) ** 1.2, np.sin(turn) ** 2
    add = np.zeros_like(r)
    for i, j in enumerate(joints):
        add += bump(s - j, 0.0062)[:, None] * (0.75 * up + 0.35 * side) - bump(s - j, 0.0016)[:, None] * 0.55 * down
    end = joints[-1]
    add += bump(s - (end + (tip - end) * 0.62), 0.008)[:, None] * (0.9 * down + 0.3 * side)
    if k != 'thumb':
        add += bump(s - joints.mean(), 0.0065)[:, None] * (0.8 * down - 0.35 * up)
    r = r + add * size / 1000
    # A nail is flatter from side to side than the finger is round.
    return at + way * r[..., None], s, lean, turn


def beyond(p):
    """For each corner the finger whose line is nearest, how far along that line it lies, and how far from it."""
    far, along = [], []
    for k in FINGERS:
        a = AXES[k]
        t = np.linspace(0, a.at[3], 60)
        d = np.linalg.norm(p[:, None] - a.point(t)[None], axis=2)
        far.append(d.min(1))
        y = a.way(t[d.argmin(1)])
        along.append(t[d.argmin(1)] + ((p - a.point(t[d.argmin(1)])) * y).sum(1))
    who = np.argmin(far, 0)
    i = np.arange(len(p))
    return who, np.array(along)[who, i], np.array(far)[who, i]


#: What is further from the line of a finger than this belongs to the web between two of them.
NEAR = np.array([0.0128, 0.0128, 0.0118, 0.0112, 0.021])


def loops(f):
    """The rims of an open net, each as a row of corners in turn."""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    have = set(map(tuple, e.tolist()))
    after = {b: a for a, b in have if (b, a) not in have}
    out = []
    while after:
        first, at = next(iter(after.items()))
        row = [first]
        while at != first:
            row.append(at)
            at = after.pop(at) if at in after else first
        after.pop(first, None)
        out.append(row)
    return out


def close(p, f):
    """Lids on all rims."""
    new, lids = [], []
    for row in loops(f):
        c = len(p) + len(new)
        new.append(p[row].mean(0))
        lids += [(row[i], row[(i + 1) % len(row)], c) for i in range(len(row))]
    return np.concatenate([p, new]), np.concatenate([f, lids])


def trim(p, f, drop):
    """Without some corners and the faces at them."""
    keep = ~drop[f].any(1)
    used, f = np.unique(f[keep], return_inverse=True)
    return p[used], f.reshape(-1, 3)


def glove(p, f, thick=0.0016, size=0.0037):
    """The leather, as one closed net of even squares that runs a little beyond the places where it will be cut open."""
    q = p + normals(p, f) * thick
    who, along, near = beyond(q)
    far = np.array([edge(k) + 0.007 for k in FINGERS])
    q, f = trim(q, f, ((along > far[who]) & (near < NEAR[who])) | (q[:, 1] < -0.030))
    q, f = close(q, f)
    o = thing('glove', q, f)
    o.data.remesh_voxel_size = 0.0008
    bpy.ops.object.voxel_remesh()
    m = o.modifiers.new('soft', 'SMOOTH')
    m.iterations, m.factor = 8, 0.5
    bpy.ops.object.modifier_apply(modifier='soft')
    q, g = read(o)
    faces = int(np.linalg.norm(np.cross(q[g[:, 1]] - q[g[:, 0]], q[g[:, 2]] - q[g[:, 0]]), axis=1).sum() / 2 / size ** 2)
    if bpy.ops.object.quadriflow_remesh(mode='FACES', target_faces=faces, seed=1) != {'FINISHED'}:
        raise RuntimeError('the net of the glove did not come out')
    return read(o)
