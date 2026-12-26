"""An engraver's tools: a plate of metal or wood as a field of heights, in millimetres, y up. What is cut into it has real depth,
and the light of the game finds it there. Everything on the guns is drawn with these from numbers, so it is ours and can be made again."""
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from scipy.spatial import cKDTree

FONTS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/ui/fonts'))


def smooth(a, b, x):
    t = np.clip((np.asarray(x, np.float32) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def curve(points, n=160):
    """A soft line through the points (Catmull-Rom), n steps of equal length."""
    p = np.asarray(points, float)
    if len(p) == 2:
        return p[0] + (p[1] - p[0]) * np.linspace(0, 1, n)[:, None]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, 1, 40, endpoint=False)[:, None]
    out = [0.5 * (2 * q[i] + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t ** 2 + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3) for i in range(1, len(q) - 2)]
    c = np.vstack([*out, p[-1:]])
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    s = np.linspace(0, far[-1], n)
    return np.stack([np.interp(s, far, c[:, 0]), np.interp(s, far, c[:, 1])], 1)


class Plate:
    """`high`: millimetres above the face, below 0 is cut away. `touch`: 0 to 1, where the finish has gone first. `inside`: what belongs to the picture.
    `kind`: what it is made of, the number in `ink` while it was drawn: 0 the plate itself, 1 an inlay."""

    def __init__(self, wide, tall, fine=20):
        self.wide, self.tall, self.fine = wide, tall, fine
        self.w, self.h = round(wide * fine), round(tall * fine)
        self.high = np.zeros((self.h, self.w), np.float32)
        self.touch = np.zeros((self.h, self.w), np.float32)
        self.inside = np.zeros((self.h, self.w), bool)
        self.kind, self.ink = np.zeros((self.h, self.w), np.uint8), 0

    # Plate millimetres, the middle is (0, 0).
    def px(self, p):
        p = np.asarray(p, float)
        return np.stack([(p[..., 0] + self.wide / 2) * self.fine, (self.tall / 2 - p[..., 1]) * self.fine], -1)

    def grid(self, lo, hi):
        a, b = self.px(lo), self.px(hi)
        x0, x1, y0, y1 = max(0, int(a[0])), min(self.w, int(b[0]) + 2), max(0, int(b[1])), min(self.h, int(a[1]) + 2)
        X, Y = np.meshgrid((np.arange(x0, x1) + 0.5) / self.fine - self.wide / 2, self.tall / 2 - (np.arange(y0, y1) + 0.5) / self.fine)
        return (slice(y0, y1), slice(x0, x1)), X, Y

    def mask(self, *polygons, less=()):
        im = Image.new('L', (self.w * 2, self.h * 2))
        d = ImageDraw.Draw(im)
        for fill, group in ((255, polygons), (0, less)):
            for q in group:
                d.polygon([tuple(v * 2) for v in self.px(q)], fill=fill)
        return np.asarray(im.resize((self.w, self.h), Image.BOX), np.float32) / 255

    def text(self, words, x, y, tall, font='plex-condensed-700.woff2', gap=0.0, spread=1.0):
        """Letters as a mask, `tall` the height of a capital in mm, the middle of the line at (x, y). `gap`: mm more between two letters."""
        size = round(tall * self.fine * 2 / 0.70)
        f = ImageFont.truetype(os.path.join(FONTS, font), size)
        at, places = 0.0, []
        for c in words:
            places.append(at)
            at += f.getlength(c) * spread + gap * self.fine * 2
        im = Image.new('L', (self.w * 2, self.h * 2))
        d = ImageDraw.Draw(im)
        px = self.px((x, y)) * 2
        for c, a in zip(words, places):
            d.text((px[0] - (at - gap * self.fine * 2) / 2 + a, px[1] + tall * self.fine), c, font=f, fill=255, anchor='ls')
        return np.asarray(im.resize((self.w, self.h), Image.BOX), np.float32) / 255

    # ---------------------------------------------------------------- cutting
    def sink(self, mask, deep, wall=0.5):
        """Takes the ground away inside the mask. The wall leans over `wall` mm."""
        d = ndimage.distance_transform_edt(mask > 0.5) / self.fine
        self.high -= deep * smooth(0, wall, d)
        self.inside |= mask > 0.5

    def engrave(self, mask, deep, slope=1.0):
        """Cut with a pointed tool: deeper where the shape is wider, at most `deep`."""
        d = ndimage.distance_transform_edt(mask > 0.5) / self.fine
        self.high -= np.minimum(d * slope, deep).astype(np.float32)
        self.inside |= mask > 0.5

    def stroke(self, points, width, deep, ends=(0.0, 0.0), n=160, swell=0.0):
        """One pull of the graver: it swells and thins out. `ends`: the share of the width at the beginning and at the end."""
        c = curve(points, n)
        t = np.linspace(0, 1, n)
        w = width / 2 * np.minimum(1, np.minimum(ends[0] + (1 - ends[0]) * t / 0.25, ends[1] + (1 - ends[1]) * (1 - t) / 0.35)) * (1 + swell * np.sin(t * math.pi))
        lo, hi = c.min(0) - width, c.max(0) + width
        at, X, Y = self.grid(lo, hi)
        if not X.size:
            return
        d, i = cKDTree(c).query(np.stack([X.ravel(), Y.ravel()], 1))
        cut = np.clip(1 - d / np.maximum(w[i], 1e-4), 0, 1).reshape(X.shape) * deep * (w[i].reshape(X.shape) * 2 / width)
        self.high[at] -= cut.astype(np.float32)
        self.inside[at] |= cut > 0

    # ---------------------------------------------------------------- what stands out of the ground
    def feather(self, points, width, base, dome=0.16, tip=5.0, barbs=0.62, root=0.4, quill=True, touch=0.8, rise=0.0):
        """One feather over what is there: a rounded blade with a quill and barbs. `base`: how high its edge lies, `rise`: how much higher at its tip."""
        n = 220
        c = curve(points, n)
        t = np.linspace(0, 1, n)
        half = width / 2 * np.maximum(1e-3, (root + (1 - root) * smooth(0, 0.35, t)) * np.power(np.maximum(1 - np.power(t, tip), 0), 0.5))
        way = np.gradient(c, axis=0)
        way /= np.linalg.norm(way, axis=1)[:, None]
        at, X, Y = self.grid(c.min(0) - width, c.max(0) + width)
        if not X.size:
            return
        q = np.stack([X.ravel(), Y.ravel()], 1)
        d, i = cKDTree(c).query(q)
        side = way[i, 0] * (q[:, 1] - c[i, 1]) - way[i, 1] * (q[:, 0] - c[i, 0])
        s = side / half[i]
        long = np.linalg.norm(np.diff(c, axis=0), axis=1).sum()
        high = base + rise * t[i] + dome * (1 - np.clip(np.abs(s), 0, 1) ** 2.2)
        if quill:
            high += 0.05 * np.exp(-(side / 0.14) ** 2) * (1 - t[i] ** 4)
        if barbs:
            high -= 0.045 * np.clip(np.cos(2 * math.pi * (t[i] * long + np.abs(side) * -0.9) / barbs), 0, 1) ** 2 * smooth(0.10, 0.3, np.abs(s)) * (1 - smooth(0.8, 1, np.abs(s)))
        on = (np.abs(s) <= 1) & (d <= half[i] * 1.02)
        on, high = on.reshape(X.shape), high.reshape(X.shape).astype(np.float32)
        self.high[at] = np.where(on, high, self.high[at])
        self.touch[at] = np.where(on, touch * (1 - np.abs(s).reshape(X.shape) ** 2), self.touch[at])
        self.inside[at] |= on
        self.kind[at] = np.where(on, self.ink, self.kind[at])

    def lump(self, polygon, base, dome, round_=2.0, touch=0.9):
        """A rounded body with this outline: a head, a breast, a beak."""
        m = self.mask(polygon) > 0.5
        d = ndimage.distance_transform_edt(m) / self.fine
        k = np.clip(d / round_, 0, 1)
        high = base + dome * np.sqrt(np.clip(1 - (1 - k) ** 2, 0, 1))
        self.high = np.where(m, high, self.high).astype(np.float32)
        self.touch = np.where(m, touch * k, self.touch).astype(np.float32)
        self.inside |= m
        self.kind[m] = self.ink

    def rope(self, points, width, base, dome=0.2, lay=1.9, touch=0.8):
        """Two strands laid around each other along a line."""
        c = curve(points, 900) if len(points) > 2 else curve(points, 900)
        at, X, Y = self.grid(c.min(0) - width, c.max(0) + width)
        q = np.stack([X.ravel(), Y.ravel()], 1)
        d, i = cKDTree(c).query(q)
        way = np.gradient(c, axis=0)
        way /= np.linalg.norm(way, axis=1)[:, None]
        far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
        side = (way[i, 0] * (q[:, 1] - c[i, 1]) - way[i, 1] * (q[:, 0] - c[i, 0])) / (width / 2)
        turn = np.abs(((far[i] / lay - side * 0.32) % 1) * 2 - 1)
        high = base + dome * np.sqrt(np.clip(1 - side ** 2, 0, 1)) * (0.35 + 0.65 * np.sqrt(np.clip(1 - (1 - turn) ** 3, 0, 1)))
        on = (np.abs(side) <= 1).reshape(X.shape) & (d.reshape(X.shape) < width)
        self.high[at] = np.where(on, high.reshape(X.shape), self.high[at])
        self.touch[at] = np.where(on, touch * (1 - side.reshape(X.shape) ** 2), self.touch[at])
        self.inside[at] |= on
        self.kind[at] = np.where(on, self.ink, self.kind[at])

    def punch(self, where, pitch=0.62, deep=0.07, seed=1):
        """The ground beaten matt with a round punch, one blow beside the other."""
        r = np.random.default_rng(seed)
        n = int(self.wide * self.tall / pitch ** 2 * 1.5)
        spots = np.zeros((self.h, self.w), bool)
        x, y = (r.random(n) * (self.w - 1)).astype(int), (r.random(n) * (self.h - 1)).astype(int)
        spots[y, x] = True
        d = ndimage.distance_transform_edt(~spots) / self.fine
        self.high -= np.where(where, deep * np.clip(1 - (d / (pitch * 0.55)) ** 2, 0, 1), 0).astype(np.float32)

    # ---------------------------------------------------------------- looking at it
    def proof(self, steel=(0.62, 0.62, 0.60), dark=0.10, light=(-0.45, 0.6, 0.66)):
        """How it looks on worn steel under a lamp from the upper left. For the drawing board only."""
        gy, gx = np.gradient(ndimage.gaussian_filter(self.high, 0.6) * self.fine)
        n = np.stack([-gx, gy, np.ones_like(gx)], -1)
        n /= np.linalg.norm(n, axis=-1)[..., None]
        l = np.array(light) / np.linalg.norm(light)
        h = l + np.array([0, 0, 1])
        h /= np.linalg.norm(h)
        lit = np.clip(n @ l, 0, 1) * 0.55 + np.clip(n @ h, 0, 1) ** 40 * 0.9 + 0.10
        pit = np.clip(1 + (self.high - ndimage.gaussian_filter(self.high, self.fine * 0.5)) * 2.2, 0.25, 1.1)
        worn = dark + (1 - dark) * np.clip(self.touch, 0, 1)
        c = np.clip((lit * pit * (0.16 + 0.84 * worn))[..., None] * np.where(self.kind[..., None] == 1, np.array([0.85, 0.60, 0.24]), np.array(steel)) * 1.5, 0, 1)
        return Image.fromarray((c ** (1 / 2.2) * 255).astype(np.uint8))
