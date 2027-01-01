import os, sys
import numpy as np
from PIL import Image

N, EDGE = 512, 16
rnd = np.random.default_rng(1961)
Y, X = np.meshgrid((np.arange(N) + .5) / N, (np.arange(N) + .5) / N, indexing='ij')

def noise(cx, cy, x=X, y=Y):
    d = rnd.random((cy, cx)); u, v = x * cx, y * cy; i, j = np.floor(u).astype(int), np.floor(v).astype(int); f, g = u - i, v - j
    f = f * f * f * (f * (f * 6 - 15) + 10); g = g * g * g * (g * (g * 6 - 15) + 10); at = lambda a, b: d[b % cy, a % cx]
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g

def heap(cx, cy, n, fall=.5, x=X, y=Y):
    s = a = 0; k = 1.
    for o in range(n): s = s + k * noise(cx << o, cy << o, x, y); a += k; k *= fall
    return s / a

def cells(c, x=X, y=Y):
    p = rnd.random((c, c, 2)); u, v = x * c, y * c; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a = np.full(u.shape, 9.); b = a.copy()
    for dj in range(-2, 3):
        for di in range(-2, 3):
            q = p[(j + dj) % c, (i + di) % c]; d = np.hypot(i + di + q[..., 0] - u, j + dj + q[..., 1] - v); b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
    return a, b

step = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def even(h):
    a, b = np.percentile(h, [.3, 99.7]); return np.clip((h - a) / (b - a), 0, 1)

def skin():
    wx, wy = X + .09 * (heap(3, 3, 3) - .5), Y + .09 * (heap(3, 3, 3) - .5); h = 0
    for cx, cy, deep in ((5, 13, 1.), (13, 7, .5), (11, 34, .55)): h = h - deep * (1 - np.abs(2 * heap(cx, cy, 2, .35, wx, wy) - 1)) ** 7 * (.35 + .65 * step(noise(4, 4), .3, .65))
    for c, deep, wide in ((24, .4, .3), (52, .3, .34)): a, b = cells(c, wx, wy); h = h + deep * step(b - a, 0, wide) * (.4 + .6 * step(noise(c // 4, c // 4), .25, .6))
    a, _ = cells(60); h = h - .55 * step(a, .36, .06) * step(heap(6, 6, 2), .38, .6)
    return even(h + .55 * heap(10, 10, 4, .6))

def cloth():
    t = 34; u, v = X * t + .5 * (noise(9, 9) - .5), Y * t + .5 * (noise(9, 9) - .5); i, j = np.floor(u).astype(int) % t, np.floor(v).astype(int) % t; thick = .75 + .25 * rnd.random((2, t))
    a = np.sqrt(np.clip(1 - (2 * (u % 1) - 1) ** 2, 0, 1)) * thick[0][i]; b = np.sqrt(np.clip(1 - (2 * (v % 1) - 1) ** 2, 0, 1)) * thick[1][j]; up = np.cos(np.pi * u) * np.cos(np.pi * v)
    return even(np.maximum(a * (.75 + .25 * np.sign((i + j) % 2 - .5) * np.abs(np.sin(np.pi * (v % 1)))), b * (.75 - .25 * np.sign((i + j) % 2 - .5) * np.abs(np.sin(np.pi * (u % 1))))) + .15 * up + .5 * heap(24, 24, 3))

def folds():
    wx, wy = X + .11 * (heap(3, 2, 3) - .5), Y + .10 * (heap(3, 3, 2) - .5)
    long = 1 - np.abs(2 * heap(7, 2, 2, .4, wx, wy) - 1); cross = 1 - np.abs(2 * heap(5, 9, 2, .45, wx, wy) - 1)
    return even(long ** 2.2 + .55 * cross ** 3 * step(noise(4, 4), .35, .65) + .12 * heap(16, 16, 3))

def strands():
    wx = X + .035 * (heap(3, 2, 2) - .5); return even(.9 * heap(18, 1, 2, .6, wx) + .7 * heap(75, 2, 2, .7, wx))

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../public/zombies/detail.webp')
    h = np.concatenate([np.concatenate([l[-EDGE:], l, l[:EDGE]]) for l in (skin(), cloth(), folds(), strands())]); Image.fromarray(np.round(h * 255).astype(np.uint8)).convert('RGB').save(out, 'WEBP', quality=92, method=6); print(out, os.path.getsize(out) // 1024, 'KB')
