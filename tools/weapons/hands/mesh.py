"""What one does with a net of triangles: normals, halving, smoothing over, cutting."""
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def normals(p, f):
    n, side = np.zeros_like(p), np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for i in range(3):
        np.add.at(n, f[:, i], side)
    return unit(n)


def edges(f):
    """Every edge once, and for each face which three are its own: between its corners 0-1, 1-2 and 2-0."""
    e, of = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0, return_inverse=True)
    return e, of.reshape(3, -1).T


def halve(p, f, *more):
    """Each face in four. `more`: other values of the corners, halved the same way."""
    e, of = edges(f)
    m = len(p) + of
    f = np.concatenate([np.stack([f[:, 0], m[:, 0], m[:, 2]], 1), np.stack([m[:, 0], f[:, 1], m[:, 1]], 1), np.stack([m[:, 2], m[:, 1], f[:, 2]], 1), m])
    return [np.concatenate([a, a[e].mean(1)]) for a in (p, *more)], f


def stiff(p, f):
    """How strongly each corner is tied to its neighbours, by the angles of the faces between them."""
    n, i, j, w = len(p), [], [], []
    for a, b, c in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
        u, v = p[f[:, a]] - p[f[:, c]], p[f[:, b]] - p[f[:, c]]
        cot = np.clip((u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-14), 0, 20) / 2 + 1e-3
        i += [f[:, a], f[:, b]]
        j += [f[:, b], f[:, a]]
        w += [cot, cot]
    tie = coo_matrix((np.concatenate(w), (np.concatenate(i), np.concatenate(j))), (n, n)).tocsr()
    return diags(np.asarray(tie.sum(1)).ravel()) - tie


def area(p, f):
    out, each = np.zeros(len(p)), np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1) / 6
    for i in range(3):
        np.add.at(out, f[:, i], each)
    return np.maximum(out, 1e-12)


def fair(p, f, free, keep=0.0):
    """Lays the smoothest skin over the free corners that still meets the others without an edge. `keep`: how much of the old place they hold on to."""
    s = stiff(p, f)
    q = (s @ diags(1 / area(p, f)) @ s).tocsr()
    i, k = np.flatnonzero(free), np.flatnonzero(~free)
    a, b = q[i][:, i], -q[i][:, k] @ p[k]
    if keep:
        hold = keep * abs(a.diagonal())
        a, b = a + diags(hold), b + hold[:, None] * p[i]
    out = p.copy()
    out[i] = splu(a.tocsc()).solve(b)
    return out


def flow(p, f, values, steps, share=0.5):
    """Lets values run evenly over the net."""
    e, _ = edges(f)
    n = len(p)
    tie = coo_matrix((np.ones(len(e) * 2), (np.concatenate([e[:, 0], e[:, 1]]), np.concatenate([e[:, 1], e[:, 0]]))), (n, n)).tocsr()
    tie = diags(1 / np.maximum(np.asarray(tie.sum(1)).ravel(), 1)) @ tie
    for _ in range(steps):
        values = values * (1 - share) + (tie @ values) * share
    return values


def rim(p, f, at, way):
    """The loops in which a plane cuts the net, each a set of points."""
    d = (p - at) @ way
    over = d[f] > 0
    cut = f[over.any(1) & ~over.all(1)]
    ends = {}
    for t in cut:
        two = []
        for i, j in ((0, 1), (1, 2), (2, 0)):
            a, b = sorted((t[i], t[j]))
            if (d[a] > 0) != (d[b] > 0):
                two.append((a, b))
        ends.setdefault(two[0], []).append(two[1])
        ends.setdefault(two[1], []).append(two[0])
    out, seen = [], set()
    for start in ends:
        if start in seen:
            continue
        loop, todo = [], [start]
        seen.add(start)
        while todo:
            a, b = e = todo.pop()
            loop.append(p[a] + (p[b] - p[a]) * d[a] / (d[a] - d[b]))
            for q in ends[e]:
                if q not in seen:
                    seen.add(q)
                    todo.append(q)
        out.append(np.array(loop))
    return out
