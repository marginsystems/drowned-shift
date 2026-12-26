"""Puts one right arm together: skin, glove, cuff and sleeve, each with its place in the texture."""
import numpy as np

import body
import leather
from body import AXES, FINGERS, cast, edge
from mesh import normals, unit

#: The texture is this many points wide and high, and this is where each part lies in it: left, top, width, height.
SIZE = 2048
ROOM = {
    'index': (0, 0, 428, 440), 'middle': (432, 0, 428, 440), 'ring': (864, 0, 396, 440), 'little': (1264, 0, 336, 440), 'thumb_skin': (1604, 0, 444, 440),
    'back': (0, 448, 628, 850), 'back_L': (636, 448, 628, 850), 'palm': (1272, 448, 776, 850),
    'sleeve': (0, 1306, 1100, 742), 'thumb': (1108, 1306, 672, 330), 'wrap': (1788, 1306, 260, 330), 'wrist': (1108, 1644, 940, 196), 'cuff': (1108, 1848, 940, 200)}


class Part:
    def __init__(self, name, p, f, uv, more=None):
        self.name, self.p, self.f, self.uv, self.more = name, p, f, uv, more or {}


def tube(name, grid, down, room, flip=False):
    """A net of rings (rings, around + 1, 3), laid flat as a rectangle. `down`: how far down the rectangle each ring lies, 0 to 1."""
    n, m = grid.shape[:2]
    i = np.arange(n * m).reshape(n, m)
    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    if flip:
        f = f[:, ::-1]
    x, y, w, h = ROOM[room]
    ring = grid[:, :-1]
    u = np.broadcast_to(np.linspace(x + 3, x + w - 3, m), (n, m))
    v = np.broadcast_to((y + 3 + np.asarray(down) * (h - 6))[:, None], (n, m))
    return Part(name, grid.reshape(-1, 3), f, np.stack([u, v], -1).reshape(-1, 2), {'rings': n, 'around': m - 1})


def smooth(part):
    """Normals that do not show where the net was cut for the texture."""
    _, same = np.unique(np.round(part.p, 7), axis=0, return_inverse=True)
    same = same.ravel()
    n = np.zeros((same.max() + 1, 3))
    side = np.cross(part.p[part.f[:, 1]] - part.p[part.f[:, 0]], part.p[part.f[:, 2]] - part.p[part.f[:, 0]])
    for i in range(3):
        np.add.at(n, same[part.f[:, i]], side)
    return unit(n)[same]


def skin(bvh, k):
    grid, s, lean, turn = body.finger(bvh, k)
    a, e = AXES[k], edge(k)
    # What is under the leather keeps clear of it.
    under = np.clip((e + 0.0015 - s) / 0.004, 0, 1)
    c = a.point(s)[:, None]
    grid = c + (grid - c) * (1 - 0.0007 / 0.009 * under)[:, None, None]
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(grid, axis=0), axis=2).mean(1))])
    # The last ring closes at the very tip.
    end = grid[-1].mean(0) + (grid[-1].mean(0) - grid[-3].mean(0)) * 0.12
    grid = np.concatenate([grid, np.broadcast_to(end, (1, *grid.shape[1:]))])
    long = np.append(long, long[-1] + np.linalg.norm(grid[-2] - end, axis=1).mean())
    name = 'thumb_skin' if k == 'thumb' else k
    p = tube(name, grid, 1 - long / long[-1], name)
    # Where on the texture each ring lies, and how far it is from the edge of the leather and from the joints, in millimetres.
    p.more.update(finger=k, down=1 - long / long[-1], along=(np.append(s, s[-1]) - e) * 1000, long=long * 1000)
    return p


def fit(uv, room, way):
    """Turns a flat piece upright and moves it into its room. `way` points from the wrist to the fingers in the piece."""
    x, y, w, h = ROOM[room]
    edge = 20 if room != 'thumb' else 16
    best = None
    a0 = np.arctan2(way[0], way[1])
    for a in np.linspace(-0.7, 0.7, 57) + a0:
        c, s = np.cos(a), np.sin(a)
        q = uv @ np.array([[c, s], [-s, c]])
        size = np.ptp(q, axis=0)
        k = min((w - 2 * edge) / size[0], (h - 2 * edge) / size[1])
        if best is None or k > best[0]:
            best = (k, q)
    k, q = best
    mid = (q.min(0) + q.max(0)) / 2
    return np.stack([x + w / 2 + (q[:, 0] - mid[0]) * k, y + h / 2 - (q[:, 1] - mid[1]) * k], 1), k


def hide(p, f, uv, n, k):
    """The thickness of the leather: from every open rim a narrow face inwards and a strip back under it."""
    out_p, out_uv, out_f = [p], [uv], [f]
    count = len(p)
    for row in body.loops(f):
        row = np.array(row)
        at = p[row]
        hem = abs(at[:, 1] - leather.HEM) < 1e-5
        rim = hem | (abs(leather.over(at)) < 2.5e-4)
        nxt = np.roll(np.arange(len(row)), -1)
        use = rim & rim[nxt] & (hem == hem[nxt])
        if not use.any():
            continue
        who, along, _ = body.beyond(at)
        back = np.stack([AXES[FINGERS[w]].way(np.array(max(s, 0))) for w, s in zip(who, along)])
        back[hem] = (0, -1, 0)
        t = uv[row[nxt]] - uv[np.roll(row, 1)]
        side = unit(np.stack([t[:, 1], -t[:, 0]], 1))
        # Outwards is away from the faces: tried on the middle of the piece's own faces at that corner.
        tri = np.zeros((len(p), 2))
        cnt = np.zeros(len(p))
        for i in range(3):
            np.add.at(tri, f[:, i], uv[f].mean(1))
            np.add.at(cnt, f[:, i], 1)
        inward = tri[row] / cnt[row][:, None] - uv[row]
        side *= -np.sign((side * inward).sum(1))[:, None]
        a = at - n[row] * 0.0013 - back * 0.0001
        b = a - back * 0.0050 + n[row] * 0.0002
        m = len(row)
        out_p += [a, b]
        out_uv += [uv[row] + side * 0.0016 * k, uv[row] + side * 0.0030 * k]
        i = np.flatnonzero(use)
        r0, r1, a0, a1 = row[i], row[nxt[i]], count + i, count + nxt[i]
        b0, b1 = a0 + m, a1 + m
        out_f += [np.stack([r1, r0, a0], 1), np.stack([r1, a0, a1], 1), np.stack([a1, a0, b0], 1), np.stack([a1, b0, b1], 1)]
        count += 2 * m
    p, uv, f = np.concatenate(out_p), np.concatenate(out_uv), np.concatenate(out_f)
    used, f = np.unique(f, return_inverse=True)
    return p[used], f.reshape(-1, 3), uv[used]


def glove(p, f):
    net, face = body.glove(p, f)
    net, face, pieces, half = leather.tailor(net, face)
    whole = normals(net, face)
    net2, face = leather.open_slit(net, face, half)
    weld = np.unique(np.round(net2, 7), axis=0, return_inverse=True)[1].ravel()
    first = {w: i for i, w in reversed(list(enumerate(weld[:len(net)])))}
    n = whole[[first[w] for w in weld]]
    out = []
    for name, some in pieces.items():
        used, g = leather.part(net2, face, some)
        q = net2[used]
        uv, _ = leather.flat(q, g)
        # Which way is up in the flat piece: from the corners nearest the wrist to those nearest the fingers. The thumb lies on its side.
        far = q[:, 1] if name != 'thumb' else (q @ np.cross(AXES['thumb'].way(np.array(0.05)), AXES['thumb'].up))
        way = np.linalg.lstsq(np.c_[uv, np.ones(len(uv))], far, rcond=None)[0][:2]
        uv, k = fit(uv, name, unit(way))
        top = len(g)
        q, g, uv = hide(q, g, uv, n[used], k)
        out.append(Part(name, q, g, uv, {'scale': k, 'top': top}))
    return out


#: The middle of the forearm, and the outline of the bare one, for what is worn over it.
def around(bvh, ys, n, off):
    """Rings around the forearm at heights `ys`, so far off the skin."""
    a = np.linspace(-np.pi, np.pi, n + 1)
    c = np.stack([np.full(len(ys), 0.0025), ys, np.interp(ys, [-0.06, -0.01], [0.0095, 0.0055])], 1)
    way = np.stack([np.sin(a), np.zeros(n + 1), np.cos(a)], 1)
    y = np.maximum(ys, -0.080)  # the bare forearm ends a little below that
    at = np.broadcast_to(np.stack([c[:, 0], y, c[:, 2]], 1)[:, None], (len(ys), n + 1, 3)).reshape(-1, 3)
    r = cast(bvh, at, np.tile(way, (len(ys), 1)), 0.12).reshape(len(ys), n + 1)
    r[:, -1] = r[:, 0]
    return c[:, None] + way[None] * (r + np.broadcast_to(np.asarray(off, float).reshape(len(ys), -1), r.shape))[..., None]


def profile(rows):
    return np.array(rows).T / 1000


def down(grid):
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(grid, axis=0), axis=2).mean(1))])
    return long / long[-1]


def wrist(bvh):
    g = around(bvh, np.linspace(-0.006, -0.052, 13), 30, np.zeros(13) - 0.0002)
    return tube('wrist', g, down(g), 'wrist', True)


def cuff(bvh):
    y, off = profile([(-46, 0.3), (-41, 0.4), (-37.6, 0.7), (-36.2, 1.5), (-36.8, 2.2), (-39, 2.5), (-43, 2.5), (-48, 2.3), (-54, 2.1), (-59, 1.8), (-66, -1.0), (-78, -7.0)])
    g = around(bvh, y, 32, off)
    return tube('cuff', g, down(g), 'cuff', True)


def sleeve(true, around=32, rows=34):
    """A light net over the folded cloth (see sleeve.py), and what the texture needs to know of the folds it leaves out."""
    from scipy.ndimage import gaussian_filter
    n, m = true.shape[:2]
    soft = lambda a, s: gaussian_filter(a, (s, s) + (0,) * (a.ndim - 2), mode=('nearest', 'wrap', 'nearest')[:a.ndim])
    step = (n / rows * 0.40, m / around * 0.40)
    coarse = gaussian_filter(true, (*step, 0), mode=('nearest', 'wrap', 'nearest'))
    # The ends stay where they are along the arm, and the hem keeps its sharp edge.
    keep = np.clip(1 - np.arange(n) / 6, 0, 1)[:, None, None]
    hem = gaussian_filter(true, (1.5, m / around, 0), mode=('nearest', 'wrap', 'nearest'))
    coarse = coarse * (1 - keep) + hem * keep
    # Rings: closer together at the hand, where the eye sees them, wider apart at the elbow.
    t = np.linspace(0, 1, rows)
    at = (n - 1) * (0.62 * t + 0.38 * t ** 2)
    i = np.clip(at.astype(int), 0, n - 2)
    ring = coarse[i] + (coarse[i + 1] - coarse[i]) * (at - i)[:, None, None]
    col = (np.arange(around + 1) * m // around) % m
    ring = ring[:, col]
    # The hem is turned in: two rings back along the inside.
    mid = ring[0, :-1].mean(0)
    out = unit((ring[0] - mid) * [1, 0, 1])
    into = np.stack([ring[1] - out * 0.0034 + [0, -0.020, 0] - (ring[1] - ring[0]), ring[0] - out * 0.0022 + [0, -0.0015, 0]])
    lip = ring[0] - out * 0.0008 + [0, 0.0010, 0]
    grid = np.concatenate([into, lip[None], ring])
    p = tube('sleeve', grid, down(grid), 'sleeve', True)
    p.more.update(down=down(grid), row=np.concatenate([[0, 0, 0], at]))
    # Normals of the cloth itself, and how deep each point lies in a fold. Three times as fine, or small folds lose half their height.
    from scipy.ndimage import map_coordinates
    v, u = np.meshgrid(np.linspace(0, n - 1, 3 * n), np.arange(3 * m) / 3, indexing='ij')
    wide = np.concatenate([true[:, -4:], true, true[:, :4]], 1)
    true = np.stack([map_coordinates(wide[..., i], [v, u + 4], order=3, mode='nearest') for i in range(3)], -1)
    du = np.roll(true, -1, 1) - np.roll(true, 1, 1)
    dv = np.gradient(true, axis=0)
    way = unit(np.cross(du, dv))
    c = true.mean(1, keepdims=True)
    way *= np.sign((way * (true - c)).sum(-1).mean())
    deep = ((true - soft(true, 15)) * way).sum(-1) * 1000
    near = ((true - soft(true, 6)) * way).sum(-1) * 1000
    pit, crest = np.clip(-deep / 2.2, 0, 1.5), np.clip(near / 0.35, 0, 1.6)
    return p, {'n': soft(way, 0.8), 'pit': soft(pit, 2.4), 'crest': soft(crest, 1.8), 'rows': n}


def build(raw, folded):
    """All parts of the right arm, and what the painter needs of the sleeve."""
    p, f = body.bare(raw)
    bvh = body.tree(p, f)
    cloth, true = sleeve(folded)
    return [skin(bvh, k) for k in FINGERS] + glove(p, f) + [wrist(bvh), cuff(bvh), cloth], true


#: Each arm has its own tint, so that the two never look like one hand in a mirror.
TINT = {'L': {'back': (0.94, 0.96, 1.0), 'palm': (0.92, 0.92, 0.95), 'thumb': (0.92, 0.94, 0.97), 'sleeve': (0.90, 0.92, 0.90), 'index': (0.95, 0.93, 0.92), 'little': (0.90, 0.88, 0.87)}}


def tint(part, side):
    """The colour every corner is multiplied with."""
    return np.tile(np.array(TINT.get(side, {}).get(part.name, (1.0, 1.0, 1.0))), (len(part.p), 1))
