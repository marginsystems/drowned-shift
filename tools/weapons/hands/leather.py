"""The glove as a glover would cut it: a back, a palm and a thumb set in, each laid flat for the texture, with the thickness of the leather at every rim."""
import bpy
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

from body import AXES, FINGERS, NEAR, beyond, edge, read, thing
from mesh import normals, unit

THICK = 0.0015
#: Where the hem lies, and where the thumb is set in: so far along the line of the thumb.
HEM, SET = -0.0125, 0.031


def split(p, f, d, snug=0.3):
    """Cuts all faces along d = 0. Corners that lie almost on the line are moved onto it, so that no slivers are left."""
    p, d = p.copy(), d.copy()
    e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)
    e = e[(d[e[:, 0]] > 0) != (d[e[:, 1]] > 0)]
    e = e[(abs(d[e]) < 0.02).all(1)]
    t = d[e[:, 0]] / (d[e[:, 0]] - d[e[:, 1]])
    move = {}
    for (a, b), u in zip(e.tolist(), t.tolist()):
        for v, w in ((a, u), (b, 1 - u)):
            if w < snug and w < move.get(v, (1,))[0]:
                move[v] = (w, p[a] + (p[b] - p[a]) * u)
    for v, (_, q) in move.items():
        p[v], d[v] = q, 0
    new, cut, out = {}, [], []

    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in new:
            u = d[k[0]] / (d[k[0]] - d[k[1]])
            new[k] = len(p) + len(cut)
            cut.append(p[k[0]] + (p[k[1]] - p[k[0]]) * u)
        return new[k]

    crosses = lambda a, b: d[a] * d[b] < 0 and abs(d[a]) < 0.02 and abs(d[b]) < 0.02
    for a, b, c in f.tolist():
        for _ in range(3):
            if crosses(a, b) and not crosses(b, c) and not crosses(c, a):
                m = mid(a, b)
                out += [(a, m, c), (m, b, c)]
                break
            if crosses(a, b) and crosses(a, c):
                m, n = mid(a, b), mid(a, c)
                out += [(a, m, n), (m, b, c), (m, c, n)]
                break
            a, b, c = b, c, a
        else:
            out.append((a, b, c))
    p = np.concatenate([p, np.array(cut).reshape(-1, 3)])
    return p, np.array(out), np.concatenate([d, np.zeros(len(cut))])


def part(p, f, keep):
    used, g = np.unique(f[keep], return_inverse=True)
    return used, g.reshape(-1, 3)


def middle(p):
    """How deep the side seam lies in the hand: along the middle of each finger, and through the webs between them."""
    y = np.array([-0.03, 0.02, 0.06, 0.085, 0.11, 0.135])
    base = np.interp(p[:, 1], y, np.array([5.0, 4.0, 2.5, 3.0, 3.5, 4.0]) / 1000)
    pull, total = np.zeros(len(p)), np.full(len(p), 1e-9)
    for k in FINGERS[:4]:
        a = AXES[k]
        s = np.clip((p - a.p[0]) @ unit(a.p[1] - a.p[0]), 0, a.at[1])
        c = a.point(s)
        w = np.exp(-((p[:, 0] - c[:, 0]) / 0.012) ** 2)
        pull += w * c[:, 2]
        total += w
    share = np.clip((p[:, 1] - 0.06) / 0.04, 0, 1)
    return base * (1 - share) + share * pull / total


def set_in(p):
    """How far a point lies inside the thumb of the glove: beyond a cut across its base, and on its side of the web."""
    a, i = AXES['thumb'], AXES['index']
    t = a.way(np.array(SET))
    away = unit(t - i.way(np.array(0.01)))
    return np.minimum((p - a.point(np.array(SET))) @ t, (p - np.array([-0.0345, 0.068, -0.012])) @ away)


def hangs(f, some, seed):
    """Those of the chosen faces that hang together with the seed."""
    i = np.flatnonzero(some)
    tie = coo_matrix((np.ones(3 * len(i)), (f[i].ravel(), np.roll(f[i], 1, 1).ravel())), (f.max() + 1,) * 2)
    piece = connected_components(tie, False)[1][f[i, 0]]
    out = np.zeros(len(f), bool)
    out[i[piece == np.bincount(piece[np.isin(i, np.flatnonzero(seed))]).argmax()]] = True
    return out


def over(p, wave=0.0004):
    """How far each corner lies beyond the rim of its finger. The leather does not end in a dead straight line."""
    who, along, near = beyond(p)
    lim = np.array([edge(k) for k in FINGERS])
    d = along - lim[who] + wave * np.sin(p @ np.array([310, 90, 260]) + who * 2.1)
    little = AXES['little']
    d += np.where(who == 3, 0.42 * (p - little.point(np.array(0.03))) @ np.cross(little.way(np.array(0.03)), little.up), 0)  # higher towards the ring finger, or it would end in the web
    return np.where((near < NEAR[who]) & (d > -0.012), d, -1.0)


def tailor(p, f):
    """Cuts the closed net into its three pieces."""
    p, f, _ = split(p, f, over(p))
    p, f, _ = split(p, f, HEM - p[:, 1])
    f = f[~((over(p[f].mean(1)) > 0) | (p[f].mean(1)[:, 1] < HEM))]
    f = f[hangs(f, np.ones(len(f), bool), np.ones(len(f), bool))]
    a = AXES['thumb']
    s = set_in(p)
    p, f, _ = split(p, f, np.where(abs(s) < 0.02, s, -1.0))
    c = p[f].mean(1)
    thumb = hangs(f, set_in(c) > 0, np.linalg.norm(c - a.point(np.array(edge('thumb') - 0.006)), axis=1) < 0.02)
    own = np.zeros(len(p), bool)
    own[f[thumb].ravel()] = True
    side = p[:, 2] - middle(p)
    side = np.where(own | (abs(side) > 0.015), np.sign(side) * 1.0, side)
    p, f, _ = split(p, f, side)
    # The thumb is slit open on the side of the palm, so that it can be laid flat.
    y, z, x = a.frame(np.array(0.055))
    r = p - a.point(np.array(0.055))
    own = np.concatenate([own, np.zeros(len(p) - len(own), bool)])
    slit = np.where(own & (r @ z < 0), r @ x, 1.0)
    p, f, _ = split(p, f, slit)
    c = p[f].mean(1)
    thumb = hangs(f, set_in(c) > 1e-6, np.linalg.norm(c - a.point(np.array(edge('thumb') - 0.006)), axis=1) < 0.02)
    back = ~thumb & (c[:, 2] > middle(c))
    r = c - a.point(np.array(0.055))
    half = thumb & (r @ z < 0) & (r @ x > 0)
    return p, f, {'back': back, 'palm': ~thumb & ~back, 'thumb': thumb}, half


def open_slit(p, f, half):
    """Parts the corners along the slit of the thumb: the faces on one side of it get their own."""
    a = AXES['thumb']
    y, z, x = a.frame(np.array(0.055))
    r = p - a.point(np.array(0.055))
    on = (abs(r @ x) < 1e-6) & (r @ z < 0)
    f, twin = f.copy(), {}
    for t in np.flatnonzero(half):
        for i in range(3):
            v = f[t, i]
            if on[v]:
                twin.setdefault(v, len(p) + len(twin))
                f[t, i] = twin[v]
    return np.concatenate([p, p[list(twin)]]), f


def flat(p, f):
    """Lays a piece flat with as little stretching as it takes. In metres, near enough."""
    o = thing('piece', p, f)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', margin=0, no_flip=True, iterations=60)
    bpy.ops.object.mode_set(mode='OBJECT')
    m = o.data
    uv, loop = np.empty(len(m.loops) * 2), np.empty(len(m.loops), int)
    m.uv_layers.active.data.foreach_get('uv', uv)
    m.loops.foreach_get('vertex_index', loop)
    out = np.zeros((len(p), 2))
    out[loop] = uv.reshape(-1, 2)
    bpy.data.objects.remove(o)
    real = np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1).sum()
    cross = lambda a, b: a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]
    size = cross(out[f[:, 1]] - out[f[:, 0]], out[f[:, 2]] - out[f[:, 0]])
    return out * (real / abs(size).sum()) ** 0.5 * (1 if size.sum() > 0 else np.array([-1, 1])), size
