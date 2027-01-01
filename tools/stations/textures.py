"""Makes the surfaces in public/stations from Poly Haven originals (CC0)."""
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
    im = Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8))
    (im.resize((1024, 1024), Image.BOX) if im.width > 1024 else im).save(out / f'{name}.webp', quality=q, method=6)


def blur(x, r):
    p = np.pad(x, ((r * 3, r * 3), (r * 3, r * 3)) + ((0, 0),) * (x.ndim - 2), mode='wrap')
    a = Image.fromarray((np.clip(p, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
    return np.asarray(a).astype(np.float32)[r * 3:-r * 3, r * 3:-r * 3] / 255


def relief(a, blue, name, q):
    n = read(a, 'nor_gl.jpg')
    save(np.dstack([n[..., 0], n[..., 1], blue]), f'{name}_b', q)


w = read('weathered_planks', 'Diffuse.jpg')
arm = read('weathered_planks', 'arm.jpg')
g = w.mean(2, keepdims=True)
w = g + (w - g) * .62
w = (w - blur(w, 24)) * 1.25 + blur(w, 24)
save(w * np.array([1.95, 1.93, 1.86]) * arm[..., :1] ** .5, 'wood', 90)
relief('weathered_planks', arm[..., 1], 'wood', 95)

p = read('rusty_metal_02', 'Diffuse.jpg')
save(read('rusty_metal_02', 'Diffuse.jpg', 1024), 'paint', 84)
hi, lo = p.max(2), p.min(2)
s = (hi - lo) / np.maximum(hi, .01)
order = s * .7 + blur(s, 5) * .4 + blur(s, 40) * .9 + blur(p.mean(2), 2) * -.25
rank = np.empty(order.size, np.float32)
rank[np.argsort(order.ravel(), kind='stable')] = np.linspace(0, 1, order.size, dtype=np.float32)
relief('rusty_metal_02', rank.reshape(order.shape), 'paint', 95)

save(read('rusty_metal_04', 'Diffuse.jpg', 1024) * 1.15, 'steel', 84)
relief('rusty_metal_04', read('rusty_metal_04', 'arm.jpg')[..., 1], 'steel', 95)
