import json
import struct
import numpy as np
import trimesh
from measures import pi
from parts import MOVES, PLACES


def rays(seed, n):
    r = np.random.default_rng(seed); u, v = (np.arange(n) + r.random()) / n, (np.arange(n) * .618034 + r.random()) % 1
    return np.column_stack([np.sqrt(u) * np.cos(2 * pi * v), np.sqrt(u) * np.sin(2 * pi * v), np.sqrt(1 - u)])


def seen(world, P, N, far, n, seed=1):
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
    long = np.where((free == 0) & (np.linalg.norm(T - T[:, [1, 2, 0]], axis=2).max(1) > 6))[0]; r = np.random.default_rng(3).random((400, 2)); r = np.where(r.sum(1, keepdims=True) > 1, 1 - r, r)
    for i in long:
        q = T[i, 0] + r[:, :1] * (T[i, 1] - T[i, 0]) + r[:, 1:] * (T[i, 2] - T[i, 0]); free[i] = seen(world, q, np.repeat(fn[i:i + 1], len(q), 0), 0, 24).max()
    keep = free > 0; hidden = int((~keep).sum()); F, R = F[keep], R[keep]
    scale = max(np.abs(P[F]).max() / 32000, .02); look = np.zeros(len(P), int); look[F.ravel()] = np.repeat(R, 3); used = np.unique(F); same = {}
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
