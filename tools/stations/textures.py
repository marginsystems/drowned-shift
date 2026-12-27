"""Makes the surfaces in public/stations from Poly Haven originals (CC0).

  for a in weathered_planks rusty_metal_02 rusty_metal_04; do
    python3 .claude/skills/threejs-photogrammetry/scripts/fetch_scan.py $a <raw>/$a --size 2k; done
  python3 tools/stations/textures.py <raw> public/stations

Two files for each surface. <name>.webp is the colour. <name>_b.webp holds the normal in red and green, and in blue how
rough it is; for paint, blue is the order in which it rusts, so that "a fifth of it is rust" is one comparison.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

raw, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def read(a, f, size=None):
    im = Image.open(raw / a / f).convert('RGB')
    if size and im.width != size:
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255


def save(x, name, q):
    # 1024 wide at most: a picture of 2048 takes 21 MB on the graphics card, and nobody saw the difference.
    im = Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8))
    (im.resize((1024, 1024), Image.BOX) if im.width > 1024 else im).save(out / f'{name}.webp', quality=q, method=6)


def blur(x, r):
    # Wraps round, so that the surface still tiles.
    p = np.pad(x, ((r * 3, r * 3), (r * 3, r * 3)) + ((0, 0),) * (x.ndim - 2), mode='wrap')
    a = Image.fromarray((np.clip(p, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
    return np.asarray(a).astype(np.float32)[r * 3:-r * 3, r * 3:-r * 3] / 255


def relief(a, blue, name, q):
    n = read(a, 'nor_gl.jpg')
    save(np.dstack([n[..., 0], n[..., 1], blue]), f'{name}_b', q)


# Crate wood: paler and greyer than the scan, with its grain a little stronger. Boards must read against a night window.
w = read('weathered_planks', 'Diffuse.jpg')
arm = read('weathered_planks', 'arm.jpg')
g = w.mean(2, keepdims=True)
w = g + (w - g) * .62
w = (w - blur(w, 24)) * 1.25 + blur(w, 24)
save(w * np.array([1.95, 1.93, 1.86]) * arm[..., :1] ** .5, 'wood', 90)
relief('weathered_planks', arm[..., 1], 'wood', 95)

# Painted steel. Where the scan is orange it is rust: the more, and the wider the patch, the sooner.
p = read('rusty_metal_02', 'Diffuse.jpg')
save(read('rusty_metal_02', 'Diffuse.jpg', 1024), 'paint', 84)
hi, lo = p.max(2), p.min(2)
s = (hi - lo) / np.maximum(hi, .01)
order = s * .7 + blur(s, 5) * .4 + blur(s, 40) * .9 + blur(p.mean(2), 2) * -.25
rank = np.empty(order.size, np.float32)
rank[np.argsort(order.ravel(), kind='stable')] = np.linspace(0, 1, order.size, dtype=np.float32)
relief('rusty_metal_02', rank.reshape(order.shape), 'paint', 95)

# Bare, rusting steel for chains, rails, bolts and hinges.
save(read('rusty_metal_04', 'Diffuse.jpg', 1024) * 1.15, 'steel', 84)
relief('rusty_metal_04', read('rusty_metal_04', 'arm.jpg')[..., 1], 'steel', 95)
