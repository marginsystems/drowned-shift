"""Fetches a material from ambientCG (CC0) in the form textures.py reads: Diffuse.jpg, nor_gl.jpg and arm.jpg (occlusion, roughness, metal).

python fetch_ambient.py Metal037 SCANS/Metal037 [2K]
"""

import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

asset, out, size = sys.argv[1], Path(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else "2K"
url = f"https://ambientcg.com/get?file={asset}_{size}-JPG.zip"
data = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "asset-fetch"}), timeout=120).read()
z = zipfile.ZipFile(io.BytesIO(data))
name = {n.rsplit("_", 1)[-1].split(".")[0]: n for n in z.namelist() if n.lower().endswith(".jpg")}


def read(kind, mode):
    return Image.open(io.BytesIO(z.read(name[kind]))).convert(mode) if kind in name else None


if lacks := {"Color", "NormalGL"} - name.keys(): sys.exit(f"{asset} has no {' and no '.join(sorted(lacks))}: nothing written")
out.mkdir(parents=True, exist_ok=False)
color = read("Color", "RGB")
color.save(out / "Diffuse.jpg", quality=95)
read("NormalGL", "RGB").save(out / "nor_gl.jpg", quality=95, subsampling=0)
flat = lambda v: np.full(color.size[::-1], v, np.uint8)
planes = [flat(v) if im is None else np.asarray(im.resize(color.size)) for im, v in ((read("AmbientOcclusion", "L"), 255), (read("Roughness", "L"), 128), (read("Metalness", "L"), 0))]
Image.fromarray(np.dstack(planes)).save(out / "arm.jpg", quality=95, subsampling=0)
(out / "scan.json").write_text(json.dumps({"id": asset, "source": f"https://ambientcg.com/a/{asset}", "license": "CC0 1.0", "file": url, "size": color.size}, indent=1) + "\n")
print(asset, color.size, sorted(name))
