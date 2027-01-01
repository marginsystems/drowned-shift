import numpy as np

from building.materials import ROCK


def outside_ground(L, x, z):
    B, S = L["BUILDING"], L["SLIP"]
    d = np.hypot(np.maximum(np.maximum(B["x0"] - x, 0), x - B["x1"]), np.maximum(np.maximum(B["z0"] - z, 0), z - B["z1"]))
    flat, end = L["SHORE"]["flat"], L["SHORE"]["end"]
    return np.maximum(L["SEABED"], L["APRON"] - np.maximum(0, d - flat) * (L["APRON"] - L["SEABED"]) / (end - flat)), d


def noise(x, z, f, seed):
    r = np.random.default_rng(seed).random((64, 64))
    u, v = x * f, z * f
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    a, c = u - i, v - j
    a, c = a * a * (3 - 2 * a), c * c * (3 - 2 * c)
    g = lambda p, q: r[p % 64, q % 64]
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - c) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * c


def ground(b, L):
    B, S = L["BUILDING"], L["SLIP"]
    xs, zs = np.arange(-37, 38.1, 0.72), np.arange(33, -34.1, -0.72)
    x, z = np.meshgrid(xs, zs, indexing="ij")
    y, d = outside_ground(L, x, z)
    rough = (noise(x, z, 0.9, 1) - 0.5) * 0.5 + (noise(x, z, 2.1, 2) - 0.5) * 0.22 + np.maximum(0, noise(x, z, 0.33, 3) - 0.62) * 2.6 * np.clip((d - 2.5) / 3, 0, 1)
    calm = np.ones_like(x)
    for w in L["WINDOWS"]:
        a, c = np.array(w["at"])[[0, 2]], np.array(w["outside"])[[0, 2]]
        t = np.clip(((x - a[0]) * (c[0] - a[0]) + (z - a[1]) * (c[1] - a[1])) / max(((c - a) ** 2).sum(), 1e-6), 0, 1)
        calm = np.minimum(calm, np.clip((np.hypot(x - a[0] - t * (c[0] - a[0]), z - a[1] - t * (c[1] - a[1])) - 1.0) / 1.6, 0.18, 1))
    y = y + rough * calm * np.clip(d / 0.8, 0, 1)
    depth = np.minimum(np.minimum(x - B["x0"], B["x1"] - x), np.minimum(z - B["z0"], B["z1"] - z))
    y = y - 0.3 * np.clip(depth / 0.1, 0, 1)
    p = np.stack([x, y, z], -1)
    from mesh import triangles
    t = triangles(*x.shape)
    c = p.reshape(-1, 3)[t].mean(1)
    inside = (c[:, 0] > B["x0"] + 0.4) & (c[:, 0] < B["x1"] - 0.4) & (c[:, 2] > B["z0"] + 0.4) & (c[:, 2] < B["z1"] - 0.4)
    slip = (c[:, 0] > S["x0"] - 0.3) & (c[:, 0] < S["x1"] + 0.3) & (c[:, 2] < B["z0"] + 2) & (c[:, 2] > -24.8)
    b.grid(p, p[..., ::2], ROCK, tris=t[~(inside | slip)])
