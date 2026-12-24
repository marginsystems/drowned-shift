"""Makes the surfaces in public/stations from Poly Haven originals (CC0).

  python3 .claude/skills/threejs-photogrammetry/scripts/fetch_scan.py weathered_planks <raw>/weathered_planks --size 2k
  python3 .claude/skills/threejs-photogrammetry/scripts/fetch_scan.py rusty_metal_02 <raw>/rusty_metal_02 --size 1k
  python3 .claude/skills/threejs-photogrammetry/scripts/fetch_scan.py rusty_metal_04 <raw>/rusty_metal_04 --size 1k
  python3 tools/stations/textures.py <raw> public/stations
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

raw, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def read(a, f):
    return np.asarray(Image.open(raw / a / f).convert('RGB')).astype(np.float32) / 255


def save(x, name, q):
    Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)).save(out / f'{name}.webp', quality=q, method=6)


def blur(x, r):
    # Wraps round, so that the surface still tiles.
    p = np.pad(x, ((r * 3, r * 3), (r * 3, r * 3), (0, 0)), mode='wrap')
    y = np.asarray(Image.fromarray((np.clip(p, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
    return y[r * 3:-r * 3, r * 3:-r * 3]


# Crate wood: paler and greyer than the scan, with its grain a little stronger. Boards must read against a night window.
w = read('weathered_planks', 'Diffuse.jpg')
g = w.mean(2, keepdims=True)
w = g + (w - g) * .62
w = (w - blur(w, 24)) * 1.25 + blur(w, 24)
save(np.clip(w * np.array([1.95, 1.93, 1.86]), 0, 1), 'wood', 80)
save(read('weathered_planks', 'nor_gl.jpg'), 'wood_n', 84)
save(read('weathered_planks', 'arm.jpg'), 'wood_arm', 76)
# Painted steel: the paint is neutral grey, so that the shader can tint it and leave the rust alone.
p = read('rusty_metal_02', 'Diffuse.jpg')
save(p, 'paint', 80)
save(read('rusty_metal_02', 'nor_gl.jpg'), 'paint_n', 84)
save(read('rusty_metal_02', 'arm.jpg'), 'paint_arm', 78)
# Bare, rusting steel for chains, rails, bolts and hinges.
save(read('rusty_metal_04', 'Diffuse.jpg') * 1.15, 'steel', 80)
save(read('rusty_metal_04', 'nor_gl.jpg'), 'steel_n', 84)
save(read('rusty_metal_04', 'arm.jpg'), 'steel_arm', 78)
