import numpy as np

from body import AXES, FINGERS
from mesh import unit

FOREARM = 0.27


def turn(axis, a):
    a = np.asarray(a, float)
    c, s, m = np.cos(a), np.sin(a), np.zeros(a.shape + (3, 3))
    i, j = [(1, 2), (2, 0), (0, 1)][axis]
    m[..., axis, axis] = 1
    m[..., i, i] = m[..., j, j] = c
    m[..., i, j], m[..., j, i] = -s, s
    return m


def quat(m):
    w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2
    if w > 1e-3:
        return np.array([(m[2, 1] - m[1, 2]) / 4 / w, (m[0, 2] - m[2, 0]) / 4 / w, (m[1, 0] - m[0, 1]) / 4 / w, w])
    v = np.sqrt(np.maximum(0, 1 + 2 * np.diag(m) - np.trace(m))) / 2
    i = int(np.argmax(v))
    q = (m[i] + m[:, i]) / 4 / v[i]
    q[i] = v[i]
    return np.append(q, w)


def half(m):
    q = quat(m)
    q = q * (1 if q[3] >= 0 else -1) + np.array([0, 0, 0, 1])
    x, y, z, w = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def place(at, y, z):
    m = np.eye(4)
    y = unit(np.asarray(y, float))
    z = unit(z - y * (y @ z))
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = np.cross(y, z), y, z, at
    return m


def skeleton():
    bones = [('hand', None, np.eye(4)), ('cup', 'hand', place((0.016, 0.018, 0.002), (0.12, 1, 0), np.array([0, 0, 1.0])))]
    for k in FINGERS:
        a = AXES[k]
        for i in range(3):
            y = unit(a.p[i + 1] - a.p[i])
            up = a.frame(a.at[i] + 1e-4)[1] if k != 'thumb' else a.up
            m = place(a.p[i], y, up)
            up_ = ('cup' if k in ('ring', 'little') else 'hand') if i == 0 else f'{k}{i}'
            bones += [(f'{k}{i + 1}_half', up_, m), (f'{k}{i + 1}', up_, m)]
    down = lambda y: place((0, y, 0), (0, -1, 0), np.array([0, 0, 1.0]))
    bones += [('wrist_half', 'hand', down(0)), ('forearm', 'hand', down(0)), ('twist_half', 'forearm', down(-FOREARM * 0.55)), ('twist', 'forearm', down(-FOREARM * 0.55)), ('hold', 'hand', np.eye(4))]
    return bones


BONES = skeleton()
NAMES = [b[0] for b in BONES]
AT = {n: i for i, n in enumerate(NAMES)}
PARENT = [AT[b[1]] if b[1] else -1 for b in BONES]
REST = np.array([b[2] for b in BONES])
LOCAL = np.array([REST[i] if PARENT[i] < 0 else np.linalg.inv(REST[PARENT[i]]) @ REST[i] for i in range(len(BONES))])
BACK = np.linalg.inv(REST)


def soft(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def step(w, share, parent, name, part):
    w[:, AT[parent]] += part * np.clip(1 - 2 * share, 0, 1)
    w[:, AT[name + '_half']] += part * (1 - abs(2 * share - 1))
    return part * np.clip(2 * share - 1, 0, 1)


def far(p, a, b):
    t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * (b - a), axis=1)


WIDE = {'finger': (0.0145, 0.0095, 0.0075), 'thumb': (0, 0.0145, 0.0105)}


def along(k, p):
    a = AXES[k]
    way = unit(np.diff(a.p, axis=0))
    s = np.full(len(p), -1.0)
    best = np.full(len(p), 1e9)
    for i in range(3):
        long = a.at[i + 1] - a.at[i]
        t = (p - a.p[i]) @ way[i]
        c = np.clip(t, -0.06 if i == 0 else 0, long if i < 2 else 1)
        d = np.linalg.norm(p - a.p[i] - c[:, None] * way[i], axis=1)
        s = np.where(d < best, a.at[i] + c, s)
        best = np.minimum(best, d)
    return s, best


def weights(p):
    n = len(p)
    w = np.zeros((n, len(BONES)))
    x, y, z = p.T
    arm = soft((0.013 - y) / 0.036)
    rest = 1 - (np.clip(2 * arm - 1, 0, 1) + (1 - abs(2 * arm - 1)))
    w[:, AT['wrist_half']] = 1 - abs(2 * arm - 1)
    low = np.clip(2 * arm - 1, 0, 1)
    roll = soft((-0.075 - y) / 0.185)
    w[:, AT['forearm']] = low * np.clip(1 - 2 * roll, 0, 1)
    w[:, AT['twist_half']] = low * (1 - abs(2 * roll - 1))
    w[:, AT['twist']] = low * np.clip(2 * roll - 1, 0, 1)
    t = AXES['thumb']
    wrist, mid = np.array([-0.008, -0.01, 0.003]), np.minimum
    other = mid(far(p, wrist, AXES['index'].p[0]), far(p, wrist + [0.008, 0, 0], AXES['middle'].p[0]))
    other = mid(other, far(p, AXES['index'].p[0], AXES['index'].p[2]) * 0.9)
    own = mid(far(p, t.p[0], t.p[1]), far(p, t.p[1], t.p[3]))
    ball = soft((other / (own + other + 1e-9) - 0.36) / 0.36)
    first = step(w, ball, 'hand', 'thumb1', rest)
    palm = w[:, AT['hand']].copy()
    w[:, AT['hand']] = 0
    s, _ = along('thumb', p)
    for i in (1, 2):
        first = step(w, soft((s - t.at[i]) / WIDE['thumb'][i] / 2 + 0.5), f'thumb{i}', f'thumb{i + 1}', first)
    w[:, AT['thumb3']] += first
    line = [along(k, p) for k in FINGERS[:4]]
    pull = np.stack([np.exp(-(d / 0.0068) ** 2 / 2) for _, d in line], 1) + 1e-12
    beside = np.stack([abs((p - AXES[k].p[0]) @ np.cross(unit(AXES[k].p[1] - AXES[k].p[0]), AXES[k].up)) for k in FINGERS[:4]], 1)
    deep = np.stack([d for _, d in line], 1)
    pull = np.where(deep.min(1)[:, None] > 0.02, np.exp(-(beside / 0.0068) ** 2 / 2) + 1e-12, pull)
    pull /= pull.sum(1)[:, None]
    cup = soft((x - 0.001) / 0.024) * soft((y - 0.012) / 0.04)
    for i, k in enumerate(FINGERS[:4]):
        a, (s, _) = AXES[k], line[i]
        part = palm * pull[:, i]
        got = step(w, soft((s - a.at[0]) / WIDE['finger'][0] / 2 + 0.5), 'hand', f'{k}1', part)
        for j in (1, 2):
            got = step(w, soft((s - a.at[j]) / WIDE['finger'][j] / 2 + 0.5), f'{k}{j}', f'{k}{j + 1}', got)
        w[:, AT[f'{k}3']] += got
    w[:, AT['cup']] += w[:, AT['hand']] * cup
    w[:, AT['hand']] *= 1 - cup
    return w


def four(w, f=None, rounds=0):
    i = np.argsort(-w, 1)[:, :4]
    v = np.take_along_axis(w, i, 1)
    v = v / v.sum(1)[:, None]
    n = np.floor(v * 255)
    short = (255 - n.sum(1)).astype(int)
    order = np.argsort(-(v * 255 - n), 1)
    for k in range(4):
        n[np.arange(len(n)), order[:, k]] += short > k
    i = np.where(n > 0, i, 0)
    return i.astype('u1'), n.astype('u1')


PARTS = ['cup'] + [f'{k} {a}' for k in FINGERS[:4] for a in ('1', 'spread', '2', '3')] + ['thumb 1', 'thumb spread', 'thumb roll', 'thumb 2', 'thumb 3']


def turns(q):
    q = np.radians(q)
    out = {'cup': turn(0, -q[0])}
    for i, k in enumerate(FINGERS[:4]):
        a, b, c, d = q[1 + 4 * i:5 + 4 * i]
        out[f'{k}1'], out[f'{k}2'], out[f'{k}3'] = turn(2, b) @ turn(0, -a), turn(0, -c), turn(0, -d)
    a, b, r, c, d = q[17:22]
    out['thumb1'], out['thumb2'], out['thumb3'] = turn(2, b) @ turn(0, -a) @ turn(1, r), turn(0, -c), turn(0, -d)
    return out


def pose(q, more=None):
    t = turns(q)
    t.update(more or {})
    out = np.empty((len(BONES), 4, 4))
    for i, n in enumerate(NAMES):
        m = LOCAL[i]
        r = t.get(n)
        if r is None and n.endswith('_half'):
            r = t.get('forearm' if n == 'wrist_half' else n[:-5])
            r = None if r is None else half(r)
        if r is not None:
            m = m.copy()
            m[:3, :3] = m[:3, :3] @ r
        out[i] = m if PARENT[i] < 0 else out[PARENT[i]] @ m
    return out


def bend(p, w, world):
    m = np.einsum('nb,bij->nij', w, (world @ BACK)[:, :3, :])
    return np.einsum('nij,nj->ni', m[:, :, :3], p) + m[:, :, 3]
