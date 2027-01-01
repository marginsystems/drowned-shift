import numpy as np

from building.ground import noise
from building.materials import FLOOR
from building.things import props_of


def floor(b, x0, x1, z0, z1, mat, stains):
    lines = lambda lo, hi, k: np.unique(np.round(np.concatenate([[lo, hi], *(np.linspace(q[k], q[k + 1], max(2, round((q[k + 1] - q[k]) / q[4])) + 1) for q in stains)]), 4))
    X, Z = np.meshgrid(lines(x0, x1, 0), lines(z0, z1, 2)[::-1], indexing="ij"); k = np.ones(X.shape + (3,))
    for a0, a1, c0, c1, _, shade in stains:
        q = np.asarray(shade(X, Z), float); q = q if q.ndim == 3 else q[..., None]
        k *= np.where(((X > a0) & (X < a1) & (Z > c0) & (Z < c1))[..., None], q, 1)
    p = np.stack([X, np.zeros_like(X), Z], -1)
    b.grid(p, np.stack([X, -Z], -1), mat, "map", FLOOR, normal=np.broadcast_to((0, 1, 0), p.shape), tint=mat.tint * k)


def trail(t):
    return np.stack([10 * (1 - t) ** 2 + 2 * 7.2 * t * (1 - t) + 2.5 * t**2, -4.9 * (1 - t) ** 2 + 2 * -3.0 * t * (1 - t) + -2.6 * t**2 + 0.12 * np.sin(t * 17)], -1)


def worn(L, zone):
    clip = np.clip
    if zone == "packing":
        return [(-22, 2, -3.3, 1, 0.3, lambda X, Z: 1 + 0.4 * np.exp(-(((Z + 2.05) / 0.5) ** 2)) * clip((X + 21) / 1.5, 0, 1) * clip((1.4 - X) / 1.5, 0, 1) * (0.6 + 0.8 * noise(X, Z, 1.6, 3)) - 0.45 * clip(1 - np.abs(Z - 1) / 0.9, 0, 1) * (0.5 + 0.8 * noise(X, Z, 1.1, 5)))]
    if zone == "cold":
        run = lambda X, Z: 1 - 0.62 * clip(1.25 - np.abs(X + 13.1) / (0.45 + 0.5 * noise(X * 0 + 3, Z, 0.9, 8)), 0, 1) * (0.55 + 0.6 * noise(X, Z, 1.7, 4))
        blood = lambda X, Z: 1 - clip(1.1 - np.hypot((X + 7.4) / 0.9, (Z - 13) / 2.2), 0, 1)[..., None] * (0.4, 0.78, 0.84) * clip(noise(X, Z, 2.2, 6) * 1.6, 0, 1)[..., None]
        return [(-14.6, -11.6, 1.8, 17.0, 0.27, run), (-8.5, -6.3, 10.6, 15.4, 0.22, blood)]
    if zone == "boiler":
        q = props_of(L, "coal-bunker")[0]; fires = [l["at"][0] for l in L["LAMPS"] if l["kind"] == "fire"]
        def dust(X, Z):
            coal = clip(1.25 - np.hypot(np.maximum(0, np.maximum(q["x0"] - X, X - q["x1"])), np.maximum(0, np.maximum(q["z0"] - Z, Z - q["z1"]))) / 1.9, 0, 1)
            way = clip(1 - np.abs(Z - 14.6 - 0.35 * np.sin(X * 0.7)) / 0.95, 0, 1) * clip((X - 0.5) / 2, 0, 1) * clip((15.6 - X) / 1.6, 0, 1)
            k = 1 - 0.78 * clip(np.maximum(coal, way * 0.72) * (0.5 + 0.9 * noise(X, Z, 1.9, 7)), 0, 1)[..., None] * np.ones(3)
            for x in fires:
                a = (clip(1.15 - np.hypot((X - x) / 0.75, (Z - 13.2) / 0.85), 0, 1) * clip(0.4 + noise(X, Z, 3.1, 9), 0, 1))[..., None]; k = k * (1 - a) + np.array((1.6, 1.5, 1.4)) * a
            return 1 + (k - 1) * clip(np.minimum(np.minimum(X + 3.5, 17.5 - X), np.minimum(17.3 - Z, Z - 6.4)) / 0.7, 0, 1)[..., None]
        return [(-3.5, 17.5, 6.4, 17.3, 0.4, dust)]
    way = trail(np.linspace(0, 1, 60))
    def silt(X, Z):
        d = np.sqrt(((np.stack([X, Z], -1)[..., None, :] - way) ** 2).sum(-1)).min(-1) / (0.75 + 0.5 * noise(X, Z, 2.6, 12))
        edge = np.exp(-(((d - 0.62) / 0.22) ** 2)); wet = clip(1.3 - d * 2.4, 0, 1)
        return 1 + edge[..., None] * (0.62, 0.68, 0.42) - wet[..., None] * (0.7, 0.62, 0.66)
    return [(2.42, 11.2, -4.98, -1.2, 0.19, silt)]
