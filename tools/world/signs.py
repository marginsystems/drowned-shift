"""Paints the signs on the walls: python signs.py OUT. Sixteen cells of 512 x 256: cell N is SIGNS[N] below, and the last two are its STENCILS.
The SIGNS of src/world/layout.ts say where each hangs, and name it by that number.

Needs pillow, numpy, fonttools and brotli. The lettering is set in the game's own fonts (public/ui/fonts, SIL OFL), as a picture.
"""

import io
import sys
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONTS = Path(__file__).parents[2] / "public/ui/fonts"
W, H, K = 512, 256, 3  # drawn three times as large


def font(name):
    f = TTFont(FONTS / name); f.flavor = None
    b = io.BytesIO(); f.save(b)
    return lambda size: ImageFont.truetype(io.BytesIO(b.getvalue()), size)


STENCIL, PLAIN = font("stardos-stencil.woff2"), font("plex-condensed-700.woff2")
CREAM, BLACK, RED, BLUE, WHITE = (214, 204, 176), (24, 24, 22), (142, 28, 20), (22, 44, 74), (205, 203, 190)
# plate colour or None for paint straight on the wall, ink, font, lines (text, size as a part of the height)
SIGNS = [
    (BLUE, WHITE, PLAIN, [("COLD STORE", 0.42), ("KEEP THIS DOOR SHUT", 0.17)]),
    (CREAM, BLACK, PLAIN, [("PACKING FLOOR", 0.36), ("WASH YOUR HANDS", 0.17)]),
    (CREAM, BLACK, PLAIN, [("SLIPWAY", 0.46), ("BOATS AND NETS", 0.17)]),
    (RED, WHITE, PLAIN, [("BOILER HOUSE", 0.38), ("STOKERS ONLY", 0.17)]),
    (CREAM, RED, PLAIN, [("DANGER", 0.4), ("HIGH TIDE", 0.24), ("OFF THE SLIP AT THE HORN", 0.13)]),
    (None, WHITE, STENCIL, [("WASTE", 0.4), ("IS THEFT", 0.4)]),
    (CREAM, BLACK, PLAIN, [("NIGHT SHIFT", 0.34), ("CLOCK ON HERE", 0.22), ("NO MAN LEAVES BEFORE THE HORN", 0.12)]),
    (None, WHITE, STENCIL, [("TEN MINUTES", 0.34), ("THEN COME OUT", 0.27)]),
    (RED, WHITE, PLAIN, [("LIVE STEAM", 0.4), ("DO NOT TOUCH THE VALVES", 0.15)]),
    (None, WHITE, STENCIL, [("CLEAN HANDS", 0.34), ("CLEAN FISH", 0.34)]),
    (None, WHITE, STENCIL, [("SLIP", 0.44), ("No. 2", 0.36)]),
    (None, WHITE, STENCIL, [("COAL", 0.6)]),
    (CREAM, BLACK, PLAIN, [("DAYS SINCE THE LAST ACCIDENT", 0.14), ("0", 0.62)]),
    (None, WHITE, STENCIL, [("KELPHOLM", 0.46), ("CANNERY", 0.3)]),  # the name of the place, which nobody bears
]


# Two more are painted through a stencil and have no words: the shoal on the wall of the packing hall, and the last one in it. Outlines in parts of the width, y up from the middle: the first is paint, the others are left out of it. Then where the back ends and the pale belly begins.
SEA, BELLY = (13, 24, 33), (52, 63, 63)
COD = [
    [(0.045, 0.125), (0.115, 0.045), (0.2, 0.028), (0.3, 0.06), (0.36, 0.125), (0.43, 0.075), (0.5, 0.098), (0.56, 0.155), (0.62, 0.105), (0.67, 0.115), (0.74, 0.15), (0.8, 0.108), (0.87, 0.088), (0.93, 0.04), (0.955, 0.004), (0.925, -0.012), (0.945, -0.035),
     (0.89, -0.062), (0.875, -0.1), (0.86, -0.066), (0.78, -0.09), (0.66, -0.1), (0.6, -0.15), (0.56, -0.092), (0.47, -0.068), (0.42, -0.118), (0.37, -0.05), (0.2, -0.022), (0.115, -0.04), (0.045, -0.12), (0.082, 0.0)],
    [(0.79, 0.1), (0.765, 0.04), (0.765, -0.02), (0.79, -0.085), (0.8, -0.085), (0.777, -0.02), (0.777, 0.04), (0.802, 0.1)],  # the gill
    [(0.2, 0.006), (0.45, 0.022), (0.74, 0.034), (0.74, 0.024), (0.45, 0.01), (0.2, -0.004)],  # the line along its side
    [(0.7, 0.0), (0.64, -0.045), (0.655, -0.055), (0.725, -0.008)], "eye 0.872 0.03 0.017",
]
LAST = [
    [(0.05, 0.12), (0.06, 0.065), (0.1, 0.07), (0.2, 0.082), (0.32, 0.07), (0.42, 0.07), (0.47, 0.05), (0.53, 0.035), (0.6, 0.03), (0.66, 0.035), (0.675, -0.02), (0.668, -0.08), (0.69, -0.13), (0.7, -0.155), (0.712, -0.135), (0.722, -0.145), (0.722, -0.11), (0.706, -0.07), (0.725, -0.01), (0.735, 0.04),
     (0.775, 0.04), (0.8, 0.015), (0.835, -0.005), (0.87, 0.01), (0.885, 0.04), (0.9, 0.07), (0.93, 0.04), (0.915, 0.09), (0.88, 0.12), (0.83, 0.125), (0.79, 0.105), (0.75, 0.125), (0.66, 0.155), (0.55, 0.155), (0.47, 0.14), (0.42, 0.145), (0.3, 0.13), (0.2, 0.122), (0.1, 0.11)],
    [(0.42, 0.145), (0.435, 0.1), (0.425, 0.07), (0.436, 0.066), (0.447, 0.1), (0.432, 0.148)],  # the hem of his coat
    [(0.1, 0.092), (0.41, 0.106), (0.41, 0.098), (0.1, 0.082)], [(0.77, 0.12), (0.782, 0.07), (0.773, 0.03), (0.783, 0.03), (0.793, 0.07), (0.782, 0.115)],
]
STENCILS = [(COD, lambda x: 0.004 + 0.03 * x), (LAST, lambda x: 0.1 - 0.035 * x)]


def noise(h, w, cells, rng):
    out = np.zeros((h, w))
    for k, c in enumerate(cells):
        g = Image.fromarray((rng.random((max(2, h // c), max(2, w // c))) * 255).astype("u1")).resize((w, h), Image.BICUBIC)
        out += np.asarray(g, float) / 255 / 2 ** k
    return out / sum(1 / 2 ** k for k in range(len(cells)))


def sign(plate, ink, face, lines, rng):
    w, h = W * K, H * K
    pad = 14 * K
    ink_mask = Image.new("L", (w, h), 0); d = ImageDraw.Draw(ink_mask)
    fonts = []
    for text, size in lines:
        s = int(h * size * 1.25)
        while (f := face(s)).getlength(text) > w - 6 * pad: s = int(s * 0.96)
        fonts.append((text, f, f.getbbox(text)))
    gap = 9 * K; total = sum(b[3] - b[1] for _, _, b in fonts) + gap * (len(fonts) - 1); y = (h - total) / 2
    for text, f, b in fonts:
        d.text(((w - (b[2] - b[0])) / 2 - b[0], y - b[1]), text, 255, font=f); y += b[3] - b[1] + gap
    m = np.asarray(ink_mask.filter(ImageFilter.GaussianBlur(0.8)), float) / 255
    worn, fine = noise(h, w, (150, 60, 24, 8), rng), noise(h, w, (12, 5, 3), rng)
    if plate is None:
        a = m * np.clip((worn * 0.6 + fine * 0.6 - 0.38) * 5, 0.12, 0.92)
        rgb = np.array(ink, float) * (0.8 + 0.35 * fine[..., None])
    else:
        yy, xx = np.mgrid[0:h, 0:w]
        q = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)).astype(float) - pad * 0.4
        a = np.clip(q / 2, 0, 1)
        border = (q > 5 * K) & (q < 7 * K)
        m = np.maximum(m, border * 0.9)
        rgb = np.array(plate, float) * (1 - m[..., None]) + np.array(ink, float) * m[..., None]
        rgb *= (0.78 + 0.35 * worn)[..., None]
        # Enamel chips off at the edges and round the screws, and rust runs from there.
        near = np.exp(-q / (22 * K))
        for sx in (0.05, 0.95):
            for sy in (0.12, 0.88): near = np.maximum(near, 1.15 * np.exp(-(((xx - sx * w) ** 2 + (yy - sy * h) ** 2) / (11 * K) ** 2)))
        chip = np.clip((near + (worn - 0.5) * 0.9 + (fine - 0.5) * 0.5 - 0.72) * 9, 0, 1)
        run = np.zeros_like(chip); carry = np.zeros(w)
        for r in range(h): carry = np.maximum(carry * 0.991, chip[r]); run[r] = carry
        rust = np.stack([95 + 60 * fine, 48 + 34 * fine, 24 + 14 * fine], -1)
        rgb = rgb * (1 - 0.5 * run[..., None]) + rust * 0.5 * run[..., None]
        rgb = rgb * (1 - chip[..., None]) + rust * 0.75 * chip[..., None]
    # No dark rim where the picture is filtered: the colour goes on under what cannot be seen.
    out = Image.fromarray(np.clip(np.concatenate([rgb, a[..., None] * 255], -1), 0, 255).astype("u1"), "RGBA")
    return Image.merge("RGBA", [c.resize((W, H), Image.LANCZOS) for c in out.split()])


def stencil(shapes, line, rng):
    w, h = W * K, H * K; ink = Image.new("L", (w, h), 0); d = ImageDraw.Draw(ink); at = lambda x, y: (x * w, h / 2 - y * w)

    def round_(points):  # no corner is quite sharp in a stencil cut by hand
        p = np.array(points); q = np.roll(p, -1, 0); r = np.stack([p * 0.8 + q * 0.2, p * 0.2 + q * 0.8], 1).reshape(-1, 2); return [at(*v) for v in r]
    for i, s in enumerate(shapes):
        if isinstance(s, str): x, y, r = map(float, s.split()[1:]); (a, b), k = at(x, y), r * w; d.ellipse((a - k, b - k, a + k, b + k), 0)
        else: d.polygon(round_(s), 0 if i else 255)
    m = np.asarray(ink.filter(ImageFilter.GaussianBlur(2.2)), float) / 255; worn, fine = noise(h, w, (150, 60, 24, 8), rng), noise(h, w, (12, 5, 3), rng)
    for s in shapes:  # round the eye it is still thick
        if isinstance(s, str): x, y, r = map(float, s.split()[1:]); worn = np.maximum(worn, 1.1 * np.exp(-((np.arange(w)[None] / w - x) ** 2 + (0.25 - np.arange(h)[:, None] / w - y) ** 2) / (r * 2.2) ** 2))
    a = m * np.clip((worn * 0.7 + fine * 0.6 - 0.42) * 5, 0.05, 0.95); rgb = np.array(SEA, float) * (0.75 + 0.6 * fine[..., None])
    # Two stencils, one for the back and one for what is pale below. The second never sat quite right.
    y = 0.5 - np.arange(h)[:, None] / h; x = np.arange(w)[None] / w; low = np.clip(((line(x) - y / 2) * 260) + (fine - 0.5) * 2.5, 0, 1)[..., None]; rgb = rgb * (1 - low) + np.array(BELLY, float) * (0.75 + 0.4 * fine[..., None]) * low
    out = Image.fromarray(np.clip(np.concatenate([rgb, a[..., None] * 255], -1), 0, 255).astype("u1"), "RGBA")
    return Image.merge("RGBA", [c.resize((W, H), Image.LANCZOS) for c in out.split()])


if __name__ == "__main__":
    sheet = Image.new("RGBA", (W * 4, H * 4)); rng = np.random.default_rng(1961)
    for i, s in enumerate(SIGNS): sheet.paste(sign(*s, rng), ((i % 4) * W, (i // 4) * H))
    for i, s in enumerate(STENCILS, len(SIGNS)): sheet.paste(stencil(*s, rng), ((i % 4) * W, (i // 4) * H))
    sheet.save(Path(sys.argv[1]) / "signs.webp", quality=88, method=6, exact=True)
