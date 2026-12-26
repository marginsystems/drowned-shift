"""How dark and how different is the paint of the bodies? Reads the files that the game loads, at every corner of every body.

    python3 -I tools/zombies/paint.py [folder with bodies.glb]

Skin is to be dark, with pale and black in it; what they wear is to be darker at the hems than at the shoulders, for it is soaked from below. Ends with 1 if one of them is not."""
import io, json, struct, sys
import numpy as np
from PIL import Image

SKIN = dict(median=(.02, .075), spread=2.2) # brightness, 0 to 1 as light: the middle, and how many times brighter the light tenth is than the dark one
HEMS = .85 # at most that much of the brightness of the shoulders, on the average of all six


def read(path):
    raw = open(path, 'rb').read(); size = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + size]); start = 28 + size
    def view(i): v = j['bufferViews'][i]; o = start + v.get('byteOffset', 0); return raw[o:o + v['byteLength']], v.get('byteStride')
    def array(i):
        a = j['accessors'][i]; kind = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        data, stride = view(a['bufferView']); wide = np.dtype(kind).itemsize * n; at = a.get('byteOffset', 0); stride = stride or wide
        out = np.lib.stride_tricks.as_strided(np.frombuffer(data, 'u1')[at:], (a['count'], wide), (stride, 1)).copy().view(kind).astype(float)
        return out / {'i1': 127, 'u1': 255, '<i2': 32767, '<u2': 65535}[kind] if a.get('normalized') else out
    return j, view, array


def light(picture):
    a = np.asarray(picture.convert('RGB')) / 255.; return np.where(a < .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4) @ (.2126, .7152, .0722)


def main(folder):
    j, view, array = read(folder + '/bodies.glb'); bad = []; hems = []; print('body   skin: median  dark..light  times     worn: shoulders  hems')
    for body in range(6):
        mesh = next(m for m in j['meshes'] if m['name'].startswith(f'body{body}')); p = mesh['primitives'][0]; at = p['attributes']; where, uv, part = array(at['POSITION']), array(at['TEXCOORD_0']), array(at['_PART'])[:, 3]
        t = j['textures'][j['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]; source = t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
        paint = light(Image.open(io.BytesIO(view(j['images'][source]['bufferView'])[0]))); h, w = paint.shape; seen = paint[(uv[:, 1] % 1 * (h - 1)).astype(int), (uv[:, 0] % 1 * (w - 1)).astype(int)]
        y = where[:, 1]; low, mid, high = np.percentile(seen[part == 0], (10, 50, 90)); worn = (part > 0) & (part < 5)
        up, down = np.median(seen[worn & (y > 1.2)]) if (worn & (y > 1.2)).any() else np.nan, np.median(seen[worn & (y < .6)]) if (worn & (y < .6)).any() else np.nan; hems.append(down / up)
        print(f'{body}            {mid:.3f}   {low:.3f}..{high:.3f}   {high / low:.1f}           {up:.3f}   {down:.3f}')
        if not SKIN['median'][0] < mid < SKIN['median'][1]: bad.append(f'body {body}: the skin is {mid:.3f}')
        if high / low < SKIN['spread']: bad.append(f'body {body}: all of its skin is alike')
    soaked = float(np.nanmean(hems)); print(f'hems against shoulders: {soaked:.2f}')
    if not soaked <= HEMS: bad.append('the hems are not soaked, or nobody wears anything') # not a number is no pass either
    print('\n'.join(bad) or 'ok'); return bool(bad)


if __name__ == '__main__': sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else 'public/zombies'))
