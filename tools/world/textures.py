"""Packs the scans into the files the game loads: atlases of layers that the game cuts into array textures, and the sky.

python textures.py SCANS OUT [--only surfaces|props|sky]
SCANS holds one folder for each asset: from Poly Haven as .claude/skills/threejs-photogrammetry/scripts/fetch_scan.py makes them, from ambientCG as fetch_ambient.py does.
"""

import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance

HERE = Path(__file__).parent
SET = json.loads((HERE / "surfaces.json").read_text())


def load(path_or_bytes, size, mode="RGB"):
    im = Image.open(path_or_bytes).convert(mode)
    return im.resize((size, size), Image.LANCZOS) if im.size != (size, size) else im


def atlas(images, size):
    """Four layers in a row, from the top."""
    rows = (len(images) + 3) // 4
    out = Image.new("RGB", (size * 4, size * rows))
    for i, im in enumerate(images):
        out.paste(im, ((i % 4) * size, (i // 4) * size))
    return out


def even(im, share):
    """Without its large light and dark places, by which one sees that a tile repeats."""
    a = np.asarray(im, float); n = a.shape[0]
    f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.rfftfreq(n)[None] ** 2
    blur = np.fft.irfft2(np.fft.rfft2(a, axes=(0, 1)) * np.exp(-2 * (np.pi * 0.05 * n) ** 2 * f)[..., None], s=(n, n), axes=(0, 1))  # round the edges, as the tile does
    return Image.fromarray(np.clip(a * (a.mean(axis=(0, 1)) / np.maximum(blur, 1)) ** share, 0, 255).astype("u1"))


def save(images, size, path, quality):
    im = atlas(images, size)
    im.save(path, "WEBP", quality=quality, method=6, use_sharp_yuv=True)
    print(path.name, im.size, round(path.stat().st_size / 1e6, 2), "MB")


def slopes(images, size, path, quality):
    """Normals without their z, as grey: x of every layer in the upper half, y in the lower. WebP keeps colour at half the size only, and the relief would turn to blocks."""
    im = atlas(images, size)
    x, y, _ = im.split()
    out = Image.new("L", (im.width, im.height * 2))
    out.paste(x, (0, 0)); out.paste(y, (0, im.height))
    out.convert("RGB").save(path, "WEBP", quality=quality, method=6)
    print(path.name, out.size, round(path.stat().st_size / 1e6, 2), "MB")


def glb_images(path):
    """Colour, normal and metal-roughness images of the first material of a .glb."""
    data = path.read_bytes()
    n = struct.unpack("<I", data[12:16])[0]
    doc = json.loads(data[20 : 20 + n])
    body = data[20 + n + 8 :]

    def image(texture):
        im = doc["images"][doc["textures"][texture["index"]]["source"]]
        v = doc["bufferViews"][im["bufferView"]]
        return io.BytesIO(body[v.get("byteOffset", 0) : v.get("byteOffset", 0) + v["byteLength"]])

    m = next(m for m in doc["materials"] if "normalTexture" in m and "baseColorTexture" in m["pbrMetallicRoughness"])
    pbr = m["pbrMetallicRoughness"]
    return image(pbr["baseColorTexture"]), image(m["normalTexture"]), image(pbr["metallicRoughnessTexture"])


def surfaces(scans, out, size=1024):
    color, normal, arm, mean = [], [], [], {}
    for s in SET["surfaces"]:
        d = scans / s["scan"]
        c = load(d / "Diffuse.jpg", size)
        if "saturation" in s:
            c = ImageEnhance.Color(c).enhance(s["saturation"])
        if "even" in s:
            c = even(c, s["even"])
        color.append(c)
        normal.append(load(d / "nor_gl.jpg", size // 2))  # half as wide as the colour: nobody sees it, and it takes a quarter on the graphics card
        arm.append(load(d / "arm.jpg", size // 2))
        linear = (np.asarray(c, dtype=np.float64) / 255) ** 2.2
        mean[s["id"]] = [round(float(v), 4) for v in linear.mean(axis=(0, 1))]
    save(color, size, out / "surfaces-color.webp", 80)
    slopes(normal, size // 2, out / "surfaces-slope.webp", 82)
    save(arm, size // 2, out / "surfaces-arm.webp", 95)
    return mean


def props(scans, out, size=512):
    color, normal, arm, mean = [], [], [], {}
    for p in SET["props"]:
        c, n, r = glb_images(scans / p["scan"] / "model.glb")
        c = load(c, size)
        color.append(c)
        normal.append(load(n, size // 2))
        g = np.asarray(load(r, size // 2)).copy()
        g[..., 0] = 255  # these scans carry no occlusion
        arm.append(Image.fromarray(g))
        linear = (np.asarray(c, dtype=np.float64) / 255) ** 2.2
        mean[p["id"]] = [round(float(v), 4) for v in linear.mean(axis=(0, 1))]
    save(color, size, out / "props-color.webp", 82)
    slopes(normal, size // 2, out / "props-slope.webp", 84)
    save(arm, size // 2, out / "props-arm.webp", 95)
    return mean


def radiance(path):
    """A Radiance .hdr as float RGB. Reads the run-length form that Poly Haven writes."""
    data = path.read_bytes()
    head = data.index(b"\n\n") + 2
    end = data.index(b"\n", head)
    _, h, _, w = data[head:end].split()
    h, w, at = int(h), int(w), end + 1
    raw = np.frombuffer(data, np.uint8)
    out = np.empty((h, 4, w), np.uint8)
    for y in range(h):
        if raw[at] != 2 or raw[at + 1] != 2 or (int(raw[at + 2]) << 8 | int(raw[at + 3])) != w:
            raise ValueError(f"row {y} is not run-length coded")
        at += 4
        for c in range(4):
            x = 0
            while x < w:
                n = data[at]
                if n > 128:
                    out[y, c, x : x + n - 128] = data[at + 1]
                    x, at = x + n - 128, at + 2
                else:
                    out[y, c, x : x + n] = raw[at + 1 : at + 1 + n]
                    x, at = x + n, at + 1 + n
    e = np.ldexp(1.0, out[:, 3].astype(np.int32) - 136).astype(np.float32)
    return out[:, :3].transpose(0, 2, 1).astype(np.float32) * e[..., None]


def sky(scans, out):
    """A storm by day, graded to a storm by night. Full 4096 x 2048 from the 4K panorama. The lower half is never seen: it is sea."""
    hdr = radiance(scans / "overcast_soil_puresky.hdr")
    lum = hdr @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    lum /= np.percentile(lum[: lum.shape[0] // 2], 99.5)
    # More depth between cloud and gap, then the colour of a night with a moon behind it.
    lum = np.clip(lum, 0, 1.6) ** 1.9
    night = lum[..., None] * np.array([0.52, 0.74, 1.0], dtype=np.float32)
    srgb = np.clip(night, 0, 1) ** (1 / 2.2)
    dither = np.random.default_rng(1961).uniform(-0.5, 0.5, srgb.shape)
    im = Image.fromarray(np.clip(srgb * 255 + dither, 0, 255).astype(np.uint8))
    if im.size != (4096, 2048):
        raise ValueError("Use the complete 4K Overcast Soil panorama")
    im.save(out / "sky.jpg", "JPEG", quality=84, optimize=True, progressive=True)
    print("sky.jpg", im.size, round((out / "sky.jpg").stat().st_size / 1e6, 2), "MB")


if __name__ == "__main__":
    scans, out = Path(sys.argv[1]), Path(sys.argv[2])
    only = sys.argv[4] if len(sys.argv) > 4 else ""
    out.mkdir(parents=True, exist_ok=True)
    means = HERE / "means.json"
    mean = json.loads(means.read_text()) if means.exists() else {}
    if only in ("", "surfaces"):
        mean["surfaces"] = surfaces(scans, out)
    if only in ("", "props"):
        mean["props"] = props(scans, out)
    if only in ("", "sky"):
        sky(scans, out)
    means.write_text(json.dumps(mean, indent=1) + "\n")
