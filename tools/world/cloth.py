"""How oiled cloth falls: points with links between them, let go on a hook until they hang still. Only numpy, and the same numbers give the same folds every time."""

import heapq

import numpy as np

STEP = 1 / 60


class Cloth:
    def __init__(self, seed):
        self.p, self.side, self.links, self.tubes, self.count, self.rng = [], [], [], [], 0, np.random.default_rng(seed)

    def sheet(self, p, side=0, closed=False, skip=None, bend=0.25, shear=0.5, stiff=0.0):
        """p: (m, n, 3) as it was worn or cut. Gives back the number of each point. closed: the last column is sewn to the first. skip: (m, n) of cells that are cut out. side: -1 stays before the hook, +1 behind it. stiff: how much a hand's breadth of it wants to stay flat, a number or one for each row."""
        p = np.asarray(p, float); m, n = p.shape[:2]; at = np.arange(m * n).reshape(m, n) + self.count
        self.p.append(p.reshape(-1, 3)); self.side.append(np.broadcast_to(side, (m, n)).reshape(-1).astype(float)); self.count += m * n
        whole = np.ones((m - 1, n - 1), bool) if skip is None else ~np.asarray(skip)[: m - 1, : n - 1]
        near = np.zeros((m + 1, n + 1), bool); near[1:m, 1:n] = whole  # a thread is there when one of the cells beside it is
        down, over = near[1:m, :n] | near[1:m, 1:], near[:m, 1:n] | near[1:, 1:n]
        self._add(at[:-1][down], at[1:][down], 1.0); self._add(at[:, :-1][over], at[:, 1:][over], 1.0)
        self._add(at[:-1, :-1][whole], at[1:, 1:][whole], shear); self._add(at[1:, :-1][whole], at[:-1, 1:][whole], shear)
        self._add(at[:-2][down[:-1] & down[1:]], at[2:][down[:-1] & down[1:]], bend); self._add(at[:, :-2][over[:, :-1] & over[:, 1:]], at[:, 2:][over[:, :-1] & over[:, 1:]], bend)
        for a, b, k in ((at[:, :-4], at[:, 4:], np.broadcast_to(np.reshape(stiff, (-1, 1)), (m, n))[:, 4:]), (at[:-4], at[4:], np.broadcast_to(np.reshape(stiff, (-1, 1)), (m, n))[4:])):
            use = (k > 0) & ~np.isin(a, self._lost(at, near)) & ~np.isin(b, self._lost(at, near))
            if use.any(): self.links.append((a[use], b[use], k[use].astype(float), np.full(use.sum(), np.nan)))
        if closed: self.sew(at[:, 0], at[:, -1]); self._add(at[:, 1], at[:, -2], bend)
        return at

    @staticmethod
    def _lost(at, near): return at[~(near[:-1, :-1] | near[1:, :-1] | near[:-1, 1:] | near[1:, 1:])]

    def _add(self, a, b, k): self.links.append((np.ravel(a), np.ravel(b), np.full(np.size(a), float(k)), np.full(np.size(a), np.nan)))

    def sew(self, a, b, length=0.0, k=1.0): self.links.append((np.ravel(a), np.ravel(b), np.full(np.size(a), float(k)), np.full(np.size(a), float(length))))

    def pin(self, a, to, near=3):
        """Holds each point of a to the points of another sheet that lie next to it."""
        q = np.concatenate(self.p); a, to = np.ravel(a), np.ravel(to)
        d = np.linalg.norm(q[a][:, None] - q[to][None], axis=-1); k = np.argsort(d, 1)[:, :near]
        self._add(np.repeat(a, near), to[k].ravel(), 1.0)

    def sleeve(self, at, body): self.tubes.append((at, body))

    def fall(self, hooks, where, seconds=9, rounds=14, swing=0.6, loose=0.015):
        """hooks: the points that hold it, where: at which place each of them ends up."""
        p = np.concatenate(self.p); side = np.concatenate(self.side)
        a, b, k, rest = (np.concatenate(c) for c in zip(*self.links))
        own = np.linalg.norm(p[a] - p[b], axis=1); rest = np.where(np.isnan(rest), own * (1 + self.rng.normal(0, loose, len(own))), rest)
        # In groups where no point comes twice, so that a whole group moves at once.
        used, group = [], np.zeros(len(a), int)
        for i, (x, y) in enumerate(zip(a, b)):
            g = next((g for g, u in enumerate(used) if x not in u and y not in u), len(used))
            if g == len(used): used.append(set())
            used[g].update((x, y)); group[i] = g
        groups = [(a[s], b[s], k[s], rest[s]) for s in (np.flatnonzero(group == g) for g in range(len(used)))]
        hooks, where = np.ravel(hooks), np.asarray(where, float).reshape(-1, 3)
        # Nothing gets further from its hook, which is the nearest one along the cloth, than the cloth between them is long.
        near = [[] for _ in range(len(p))]
        for x, y, r in zip(a, b, rest): near[x].append((y, r)); near[y].append((x, r))
        reach = np.full(len(p), np.inf); reach[hooks] = 0; tied = np.zeros(len(p), int); tied[hooks] = np.arange(len(hooks)); todo = [(0.0, int(h)) for h in hooks]
        while todo:
            d, x = heapq.heappop(todo)
            if d > reach[x]: continue
            for y, r in near[x]:
                if d + r < reach[y] - 1e-9: reach[y] = d + r; tied[y] = tied[x]; heapq.heappush(todo, (d + r, int(y)))
        cut = np.isinf(reach); reach[cut] = 0  # points in a hole belong to nothing
        middle = where.mean(0); start = p[hooks].copy(); v = np.zeros_like(p); steps = int(seconds / STEP); turn = self.rng.uniform(0, 6.28, 2)
        for s in range(steps):
            t = s / steps; calm = np.clip(1 - t * 1.6, 0, 1)
            v[:, 1] -= 9.8 * STEP; v[:, 0] += swing * calm * np.sin(s * 0.11 + turn[0]) * STEP * 3; v[:, 2] += swing * calm * np.sin(s * 0.083 + turn[1]) * STEP * 3
            v *= 0.985 if t < 0.6 else 0.95
            q = p + v * STEP; held = start + (where - start) * min(1, t * 5)
            for r in range(rounds):
                for x, y, kk, l in groups:
                    d = q[x] - q[y]; n = np.sqrt((d * d).sum(1)) + 1e-9; m = (0.5 * kk * (n - l) / n)[:, None] * d
                    q[x] -= m; q[y] += m
                q[hooks] = held
                if r % 4 == 3 or r == rounds - 1:
                    d = q - held[tied]; n = np.linalg.norm(d, axis=1); far = n > reach + 0.02; q[far] = held[tied][far] + d[far] * ((reach[far] + 0.02) / n[far])[:, None]
                    s_ = side != 0; z = (q[:, 2] - middle[2]) * side; low = s_ & (z < 0.007); q[low, 2] = middle[2] + side[low] * 0.007
                    for sleeve, body in self.tubes: self._out(q, sleeve, body)
            v = (q - p) / STEP; p = q
        return p

    @staticmethod
    def _out(q, sleeve, body):
        """A sleeve hangs beside the body and not in it. The body is taken for an oval at each height."""
        b, s = q[body], q[sleeve[3:]]; m = s.reshape(-1, 3); y = b[..., 1].mean(1); o = np.argsort(y)
        cx, cz = b[..., 0].mean(1), b[..., 2].mean(1); w, d = np.abs(b[..., 0] - cx[:, None]).max(1), np.abs(b[..., 2] - cz[:, None]).max(1)
        cx, cz, w, d = (np.interp(m[:, 1], y[o], c[o]) for c in (cx, cz, w, d))
        w, d = w + 0.006, d + 0.006; e = np.stack([(m[:, 0] - cx) / w, (m[:, 2] - cz) / d], 1); n = np.linalg.norm(e, axis=1); inside = n < 1
        if inside.any():
            k = (1 / np.maximum(n[inside], 0.2))[:, None]; e = e[inside] * k; m = m.copy(); m[inside, 0] = cx[inside] + e[:, 0] * w[inside]; m[inside, 2] = cz[inside] + e[:, 1] * d[inside]; q[sleeve[3:]] = m.reshape(s.shape)


def rows(shape, gap):
    """shape: rows of numbers, the first of them how far down. Spread evenly along the cloth, gap apart."""
    s = np.array(shape, float); l = np.r_[0, np.cumsum(np.hypot(np.diff(s[:, 0]), np.diff(s[:, 1])))]; t = np.linspace(0, l[-1], max(2, round(l[-1] / gap)) + 1)
    return np.stack([np.interp(t, l, s[:, i]) for i in range(s.shape[1])], -1)


def round_the_body(shape, columns):
    """(down, half as wide, half as deep) to points. Column 0 and the last meet in front, at -Z, and it goes round by +X."""
    a = -np.pi / 2 + np.linspace(0, 2 * np.pi, columns + 1); s = np.asarray(shape)
    return np.stack([s[:, 1:2] * np.cos(a), np.repeat(-s[:, :1], columns + 1, 1), s[:, 2:3] * np.sin(a)], -1), np.sign(np.round(np.sin(a), 6))


def along(path, radius, columns, gap):
    """A tube round a path, for a sleeve or a leg."""
    path, radius = np.asarray(path, float), np.asarray(radius, float); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; t = np.linspace(0, l[-1], round(l[-1] / gap) + 1)
    c = np.stack([np.interp(t, l, path[:, i]) for i in range(3)], -1); r = np.interp(t, l, radius); d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    s = np.cross(d, (0, 0, 1.0)); s /= np.linalg.norm(s, axis=1, keepdims=True); u = np.cross(d, s); a = np.linspace(0, 2 * np.pi, columns + 1)
    return c[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * s[:, None] + np.sin(a)[None, :, None] * u[:, None])
