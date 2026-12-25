"""Paints the signs on the walls: python signs.py OUT. Sixteen cells of 512 x 256: cell N is SIGNS[N] below.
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


if __name__ == "__main__":
    sheet = Image.new("RGBA", (W * 4, H * 4)); rng = np.random.default_rng(1961)
    for i, s in enumerate(SIGNS): sheet.paste(sign(*s, rng), ((i % 4) * W, (i // 4) * H))
    sheet.save(Path(sys.argv[1]) / "signs.webp", quality=88, method=6, exact=True)
