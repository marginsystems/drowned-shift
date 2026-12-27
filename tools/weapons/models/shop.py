"""The gun workshop: from a downloaded model (glTF, triangles, one texture sheet) to public/weapons/<gun>.glb.

    python -m venv .venv && .venv/bin/pip install numpy scipy pillow brotli
    git clone --depth 1 -b raw-models <the private repository with the raw files> <raw>       never into public/
    .venv/bin/python tools/weapons/models/gullscare.py <raw> <out.glb>

A recipe such as gullscare.py takes the parts apart, puts them on the axes of the game (metres, the muzzle along -z, y up, the grip at the origin),
wipes out every mark of the real maker, cuts our own emblem, wears the finish down and writes the file. The sheet keeps its layout, and all work
on it is done at 4096 dots with the place in space of every dot at hand: so wear follows the edges, and an emblem has the size it has in millimetres."""
import base64
import io
import json
import math
import os
import struct
import subprocess
import tempfile
from urllib.parse import unquote, unquote_to_bytes
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from engrave import smooth

Image.MAX_IMAGE_PIXELS = None
N = 4096
HERE = os.path.dirname(os.path.abspath(__file__))


# ---------------------------------------------------------------- colours
def linear(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def tone(text):
    """'#40403e' as light."""
    return linear(np.array([int(text[i:i + 2], 16) for i in (1, 3, 5)]) / 255)


def mix(a, b, k):
    return a + (b - a) * k


# ---------------------------------------------------------------- reading
class Mesh:
    """Triangles with their own corners. pos, nor: (n, 3, 3). uv: (n, 3, 2), v down. part: (n,), the number of the loose piece."""

    def __init__(self, pos, nor, uv, part=None):
        self.pos, self.nor, self.uv = pos.astype(np.float64), nor.astype(np.float64), uv.astype(np.float64)
        self.part = np.zeros(len(pos), int) if part is None else part

    def pick(self, on):
        return Mesh(self.pos[on], self.nor[on], self.uv[on], self.part[on])

    @staticmethod
    def join(*all_):
        return Mesh(*(np.concatenate([getattr(m, k) for m in all_]) for k in ('pos', 'nor', 'uv', 'part')))

    def move(self, by):
        self.pos = self.pos + np.asarray(by)
        return self


def inside(path, g, thing):
    """What a buffer or a picture of a .gltf holds: from a file beside it, from its own text, or from a piece of the buffer."""
    if 'uri' not in thing:
        v = g['bufferViews'][thing['bufferView']]
        at = v.get('byteOffset', 0)
        return inside(path, g, g['buffers'][v['buffer']])[at:at + v['byteLength']]
    if thing['uri'].startswith('data:'):
        head, text = thing['uri'].split(',', 1)
        return base64.b64decode(text) if head.endswith(';base64') else unquote_to_bytes(text)
    with open(os.path.join(os.path.dirname(path), unquote(thing['uri'])), 'rb') as f:
        return f.read()


def refuse(path, g, by='material'):
    """read() and skins() take plain files. Anything else is named here at once, instead of a gun that is wrong somewhere."""
    prims = [p for m in g['meshes'] for p in m['primitives']]
    maps = [t for m in g.get('materials', ()) for p in (m, m.get('pbrMetallicRoughness', {})) for k, t in p.items() if k.endswith('Texture')]
    twice = lambda names: len(set(names)) < len(names)
    no = [f'needs {e}' for e in g.get('extensionsRequired', ())]
    no += [f'a mesh without {k}' for k in ('POSITION', 'NORMAL', 'TEXCOORD_0') if any(k not in p['attributes'] for p in prims)]
    no += [what for what, found in {
        'lines, points or strips': any(p.get('mode', 4) != 4 for p in prims), 'morphs': any('targets' in p for p in prims), 'skins': any('skin' in n for n in g['nodes']),
        'sparse or missing numbers': any('sparse' in a or 'bufferView' not in a for a in g['accessors']), 'no scene': not g.get('scenes'), 'colours at the corners': any('COLOR_0' in p['attributes'] for p in prims), 'more than one buffer': len(g['buffers']) != 1,
        'pictures on a second set of uv': any(t.get('texCoord', 0) for t in maps), 'pictures that are moved or turned': any('KHR_texture_transform' in t.get('extensions', {}) for t in maps),
        'pictures that do not repeat': any((s.get('wrapS', 10497), s.get('wrapT', 10497)) != (10497, 10497) for s in g.get('samplers', ())),
        'glass or holes': any(m.get('alphaMode', 'OPAQUE') != 'OPAQUE' for m in g.get('materials', ())), 'materials that glow': any('emissiveTexture' in m or any(m.get('emissiveFactor', ())) for m in g.get('materials', ())),
        'two materials of one name': twice([called(g, i) for i in (*range(len(g.get('materials', ()))), None)]), 'two parts of one name': by == 'node' and twice([n.get('name', str(i)) for i, n in enumerate(g['nodes']) if 'mesh' in n]),
        'gloss instead of roughness': any('KHR_materials_pbrSpecularGlossiness' in m.get('extensions', {}) for m in g.get('materials', ()))}.items() if found]
    if no:
        raise ValueError(f'{path}: {", ".join(no)}. Open it in Blender once and export it plain')


def called(g, i):
    """The name of a material. It need not have one, and a mesh need not have a material: that one is called ''."""
    return '' if i is None else g['materials'][i].get('name', f'material {i}')


def read(path, by='material'):
    """name of the material -> Mesh, in the space of the file. by='node': name of the node -> Mesh, for files that have their parts as nodes.
    Made for the guns we start from: one .bin beside the .gltf, triangles, no compression, no skins, no morphs."""
    with open(path) as f:
        g = json.load(f)
    refuse(path, g, by)
    raw = inside(path, g, g['buffers'][0])

    def data(i):
        a = g['accessors'][i]
        v = g['bufferViews'][a['bufferView']]
        kind, wide = {5126: ('<f4', 4), 5125: ('<u4', 4), 5123: ('<u2', 2), 5122: ('<i2', 2), 5121: ('u1', 1), 5120: ('i1', 1)}[a['componentType']], {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        at, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or kind[1] * wide
        rows = np.lib.stride_tricks.as_strided(np.frombuffer(raw, 'u1', offset=at), (a['count'], kind[1] * wide), (step, 1)) if a['count'] else np.zeros((0, 1), 'u1')
        got = np.ascontiguousarray(rows).view(kind[0]).reshape(a['count'], wide)
        return np.maximum(got / np.iinfo(got.dtype).max, -1) if a.get('normalized') else got
    out = {}

    def walk(i, m):
        n = g['nodes'][i]
        if 'matrix' in n:
            m = m @ np.array(n['matrix']).reshape(4, 4).T
        else:
            t = np.eye(4)
            x, y, z, w = n.get('rotation', (0, 0, 0, 1))
            t[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(n.get('scale', (1, 1, 1)))
            t[:3, 3] = n.get('translation', (0, 0, 0))
            m = m @ t
        if 'mesh' in n:
            for p in g['meshes'][n['mesh']]['primitives']:
                a = p['attributes']
                i_ = (data(p['indices']).ravel().astype(int) if 'indices' in p else np.arange(g['accessors'][a['POSITION']]['count'])).reshape(-1, 3)
                pos = data(a['POSITION']) @ m[:3, :3].T + m[:3, 3]
                nor = data(a['NORMAL']) @ np.linalg.inv(m[:3, :3])
                nor /= np.maximum(np.linalg.norm(nor, axis=1), 1e-9)[:, None]
                if np.linalg.det(m[:3, :3]) < 0:  # a mirrored part: its triangles would face inwards
                    i_ = i_[:, ::-1]
                mesh, name = Mesh(pos[i_], nor[i_], data(a['TEXCOORD_0'])[i_]), called(g, p.get('material')) if by == 'material' else n.get('name', str(i))
                out[name] = Mesh.join(out[name], mesh) if name in out else mesh
        for c in n.get('children', ()):
            walk(c, m)
    for r in g['scenes'][g.get('scene', 0)]['nodes']:
        walk(r, np.eye(4))
    return out


def zoom_to(a, shape):
    """A picture in the size of another one."""
    return a if a.shape[:2] == tuple(shape[:2]) else ndimage.zoom(a, (shape[0] / a.shape[0], shape[1] / a.shape[1], 1), order=1, grid_mode=True, mode='nearest')


def skins(path):
    """name of the material -> (base, normal, orm), ready for Paint or relay(). A material without a picture gets an even one."""
    with open(path) as f:
        g = json.load(f)
    refuse(path, g)

    def one(t, colour):
        if t is None:
            return np.ones((8, 8, 3), np.float32) * np.array(colour, np.float32)
        return picture(io.BytesIO(inside(path, g, g['images'][g['textures'][t['index']]['source']])))
    out = {}
    for i, m in [*enumerate(g.get('materials', ())), (None, {})]:
        pbr = m.get('pbrMetallicRoughness', {})
        # A file may turn each picture down with a factor. Without a picture the factor is all there is.
        base = one(pbr.get('baseColorTexture'), (1, 1, 1))
        tint = np.array(pbr.get('baseColorFactor', (1, 1, 1, 1))[:3], np.float32)
        if (tint != 1).any():
            base = srgb(linear(base) * tint)
        normal = one(m.get('normalTexture'), (0.5, 0.5, 1))
        steep = m.get('normalTexture', {}).get('scale', 1)
        if steep != 1:
            way = (normal * 2 - 1) * (steep, steep, 1)
            length = np.linalg.norm(way, axis=2, keepdims=True)
            normal = np.where(length > 1e-6, way / np.maximum(length, 1e-6), (0, 0, 1)) * 0.5 + 0.5
        orm = one(pbr.get('metallicRoughnessTexture'), (1, 1, 1)) * np.array((1, pbr.get('roughnessFactor', 1), pbr.get('metallicFactor', 1)), np.float32)
        # The red channel is only shade if the file says so. Otherwise it may hold anything, and the shade may lie in a picture of its own.
        shade = m.get('occlusionTexture')
        if shade is None:
            orm[..., 0] = 1
        elif shade['index'] != pbr.get('metallicRoughnessTexture', {}).get('index', -1):
            red = one(shade, (1, 1, 1))[..., :1]
            orm = np.concatenate([red, zoom_to(orm, red.shape)[..., 1:]], 2)
        if shade is not None:
            orm[..., 0] = 1 + shade.get('strength', 1) * (orm[..., 0] - 1)
        out[called(g, i)] = base, normal, orm
    return out


def loose(m, snap=1e-4):
    """Numbers the pieces that do not touch, the largest first."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    _, at = np.unique(np.round(m.pos.reshape(-1, 3) / snap).astype(np.int64), axis=0, return_inverse=True)
    t = at.reshape(-1, 3)
    e = np.concatenate([t[:, :2], t[:, 1:]])
    _, label = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(at.max() + 1,) * 2), directed=False)
    p = label[t[:, 0]]
    names, count = np.unique(p, return_counts=True)
    place = {int(n): i for i, n in enumerate(names[np.lexsort((names, -count))])}
    m.part = np.array([place[int(x)] for x in p])
    return m


def rounder(m, on, off=4e-5, times=3):
    """Round things get round: an edge whose curve leaves it by more than `off` metres is split there, up to `times` times. The curve comes from
    the normals. Where two faces meet in a crease it runs along both of them, so that the mouth of a barrel turns into a circle. Flat stays flat."""
    rest, m = m.pick(~on), m.pick(on)
    unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
    for _ in range(times):
        face = np.cross(m.pos[:, 1] - m.pos[:, 0], m.pos[:, 2] - m.pos[:, 0])
        face /= np.maximum(np.linalg.norm(face, axis=1), 1e-15)[:, None]
        _, at = np.unique(np.round(m.pos.reshape(-1, 3) / 5e-6).astype(np.int64), axis=0, return_inverse=True)
        t = at.reshape(-1, 3)
        sides = {}
        for i in range(len(t)):
            for k in range(3):
                a, b = int(t[i, k]), int(t[i, (k + 1) % 3])
                if a != b:
                    sides.setdefault((min(a, b), max(a, b)), []).append((i, k, a < b))
        middle = {}
        for key, users in sides.items():
            i, k, fwd = users[0]
            j = (k + 1) % 3
            c = (k, j) if fwd else (j, k)
            A, B = m.pos[i, c[0]], m.pos[i, c[1]]
            n = [m.nor[i, c[0]], m.nor[i, c[1]]]
            long, half = np.linalg.norm(B - A), (A + B) / 2
            if len(users) == 1:
                continue
            i2, k2, fwd2 = users[1]
            c2 = (k2, (k2 + 1) % 3) if fwd2 else ((k2 + 1) % 3, k2)
            o = [m.nor[i2, c2[0]], m.nor[i2, c2[1]]]
            if min(n[0] @ face[i], n[1] @ face[i], o[0] @ face[i2], o[1] @ face[i2]) < 0.90:
                continue
            if n[0] @ o[0] > 0.99 and n[1] @ o[1] > 0.99:
                p = (A + 3 * ((2 * A + B - ((B - A) @ n[0]) * n[0]) / 3) + 3 * ((2 * B + A - ((A - B) @ n[1]) * n[1]) / 3) + B) / 8
            else:
                run = []
                for q in (0, 1):
                    way = np.cross(n[q], o[q])
                    way = (B - A) / long if np.linalg.norm(way) < 0.2 else unit(way)
                    run.append(way if way @ (B - A) > 0 else -way)
                if min(run[0] @ (B - A), run[1] @ (B - A)) < 0.85 * long:
                    continue
                p = half + (run[0] - run[1]) * long / 8
            if np.linalg.norm(p - half) > off and np.linalg.norm(p - half) < long * 0.2:
                middle[key] = p
        if not middle:
            break
        out = []
        for i in range(len(t)):
            c = [(m.pos[i, k], m.nor[i, k], m.uv[i, k]) for k in range(3)]
            h = []
            for k in range(3):
                a, b = int(t[i, k]), int(t[i, (k + 1) % 3])
                p, q = middle.get((min(a, b), max(a, b))), (k + 1) % 3
                h.append(None if p is None else (p, unit(c[k][1] + c[q][1]), (c[k][2] + c[q][2]) / 2))
            cut = [k for k in range(3) if h[k] is not None]
            if len(cut) == 3:
                new = [(c[0], h[0], h[2]), (h[0], c[1], h[1]), (h[2], h[1], c[2]), (h[0], h[1], h[2])]
            elif len(cut) == 2:
                k = next(x for x in range(3) if h[x] is None)    # the side that stays whole, from corner k to corner k + 1
                a, b, d = c[k], c[(k + 1) % 3], c[(k + 2) % 3]
                e, g = h[(k + 1) % 3], h[(k + 2) % 3]
                new = [(a, b, e), (a, e, g), (g, e, d)]
            elif len(cut) == 1:
                k = cut[0]
                new = [(c[k], h[k], c[(k + 2) % 3]), (h[k], c[(k + 1) % 3], c[(k + 2) % 3])]
            else:
                new = [tuple(c)]
            out += [(x, m.part[i]) for x in new]
        m = Mesh(*(np.array([[v[w] for v in x] for x, _ in out]) for w in range(3)), np.array([q for _, q in out]))
    return Mesh.join(rest, m)


def picture(path):
    im = Image.open(path)
    return np.asarray(im.convert('RGB') if im.size == (N, N) else im.convert('RGB').resize((N, N), Image.LANCZOS), np.float32) / 255


# ---------------------------------------------------------------- where every dot of the sheet lies on the gun
class Sheet:
    """at: which triangle (-1: none). pos, nor: the place in metres and the way it faces. grain: metres per dot along u and v."""

    def __init__(self, mesh):
        if mesh.uv.min() < -1e-4 or mesh.uv.max() > 1 + 1e-4:
            raise ValueError('some triangles lie outside the sheet, on a repeat of it, and nothing done to the sheet would fit them. relay() lays them out anew')
        self.mesh, self.at = mesh, np.full((N, N), -1, np.int32)
        self.pos, self.nor = np.zeros((N, N, 3), np.float32), np.zeros((N, N, 3), np.float32)
        uv = mesh.uv * N
        a, b = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
        det = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]
        ok = np.abs(det) > 1e-9
        safe = np.where(ok, det, 1)
        P, Q = mesh.pos[:, 1] - mesh.pos[:, 0], mesh.pos[:, 2] - mesh.pos[:, 0]
        self.du, self.dv = (P * b[:, 1:2] - Q * a[:, 1:2]) / safe[:, None], (Q * a[:, 0:1] - P * b[:, 0:1]) / safe[:, None]
        for i in np.nonzero(ok)[0]:
            t = uv[i]
            x0, y0 = np.maximum(np.floor(t.min(0) - 0.5).astype(int), 0)
            x1, y1 = np.minimum(np.ceil(t.max(0) + 0.5).astype(int) + 1, N)
            X, Y = np.meshgrid(np.arange(x0, x1) + 0.5 - t[0, 0], np.arange(y0, y1) + 0.5 - t[0, 1])
            q, r = (X * b[i, 1] - Y * b[i, 0]) / det[i], (Y * a[i, 0] - X * a[i, 1]) / det[i]
            on = (q >= -1e-3) & (r >= -1e-3) & (q + r <= 1.001)
            if not on.any():
                continue
            yy, xx = np.nonzero(on)
            q, r = q[on][:, None], r[on][:, None]
            yy, xx = yy + y0, xx + x0
            self.at[yy, xx] = i
            self.pos[yy, xx] = mesh.pos[i, 0] * (1 - q - r) + mesh.pos[i, 1] * q + mesh.pos[i, 2] * r
            self.nor[yy, xx] = mesh.nor[i, 0] * (1 - q - r) + mesh.nor[i, 1] * q + mesh.nor[i, 2] * r
        self.nor /= np.maximum(np.linalg.norm(self.nor, axis=-1, keepdims=True), 1e-9)
        self.on = self.at >= 0
        self.part = np.where(self.on, mesh.part[self.at], -1)
        self.mpu, self.mpv = np.maximum(np.linalg.norm(self.du, axis=1), 1e-7), np.maximum(np.linalg.norm(self.dv, axis=1), 1e-7)

    def slopes(self, high):
        """A field of heights in metres as the two slopes of a normal map, y up. None across the border of a piece of the sheet."""
        piece = np.where(self.on, islands(self.mesh)[self.at], -1)     # two pieces may touch on the sheet and lie far apart on the gun
        on, u, v = self.on, np.where(self.on, self.mpu[self.at], 1), np.where(self.on, self.mpv[self.at], 1)
        out = []
        for axis, step in ((1, u), (0, v)):
            a, b = np.roll(high, 1, axis), np.roll(high, -1, axis)
            oa, ob = (np.roll(piece, 1, axis) == piece) & on, (np.roll(piece, -1, axis) == piece) & on
            # The far border of the sheet is no neighbour.
            np.moveaxis(oa, axis, 0)[0] = np.moveaxis(ob, axis, 0)[-1] = False
            out.append((np.where(ob, b, high) - np.where(oa, a, high)) / np.maximum(oa.astype(int) + ob, 1) / step)
        return -out[0].astype(np.float32), out[1].astype(np.float32)

    def edges(self, sharp=28, only=None, rims=False):
        """Points along the outer edges that are sharper than so many degrees, one every half millimetre, and how sharp each is, 0 to 1.
        A border where the surface just ends is left out: on a model that is mostly a joint, and wear would draw a line around every part. rims=True takes those too."""
        m = self.mesh
        use = np.ones(len(m.pos), bool) if only is None else only
        idx = np.nonzero(use)[0]
        pos = m.pos[idx]
        face = np.cross(pos[:, 1] - pos[:, 0], pos[:, 2] - pos[:, 0])
        size = np.linalg.norm(face, axis=1)
        face /= np.maximum(size, 1e-15)[:, None]
        _, at = np.unique(np.round(pos.reshape(-1, 3) / 2e-5).astype(np.int64), axis=0, return_inverse=True)
        t, seen, points, much = at.reshape(-1, 3), {}, [], []

        def line(i, k, strength):
            A, B = pos[i, k], pos[i, (k + 1) % 3]
            n = max(2, int(np.linalg.norm(B - A) / 5e-4))
            points.append(A + (B - A) * np.linspace(0, 1, n)[:, None])
            much.append(np.full(n, strength))
        for i in np.nonzero(size > 1e-12)[0]:
            for k in range(3):
                a, b = int(t[i, k]), int(t[i, (k + 1) % 3])
                if (b, a) not in seen:
                    seen[(a, b)] = i, k
                    continue
                j = seen[(b, a)][0]
                seen[(b, a)] = j, None      # it has a neighbour
                turn = math.degrees(math.acos(float(np.clip(face[i] @ face[j], -1, 1))))
                if turn < sharp:
                    continue
                far = pos[j].mean(0) - pos[i].mean(0)
                if face[i] @ far > 0:
                    continue    # it bends inward
                line(i, k, min(1, (turn - sharp) / 50 + 0.35))
        for i, k in seen.values() if rims else ():
            if k is not None:
                line(i, k, 1)
        return np.concatenate(points), np.concatenate(much)

    def near(self, points, much, where, reach):
        """1 on the points, 0 at `reach` metres from them."""
        out = np.zeros((N, N), np.float32)
        d, i = cKDTree(points).query(self.pos[where], distance_upper_bound=reach, workers=-1)
        hit = np.isfinite(d)
        v = np.zeros(len(d), np.float32)
        v[hit] = (1 - d[hit] / reach) * much[i[hit]]
        out[where] = v
        return out


# ---------------------------------------------------------------- chance
def noise(pos, size, layers=4, seed=0):
    """Soft chance in space, -1 to 1, without a seam anywhere. `size`: metres of the largest lumps."""
    r = np.random.default_rng(1961 + seed)
    table = r.random(1 << 16).astype(np.float32) * 2 - 1
    out, amp, total = np.zeros(pos.shape[:-1], np.float32), 1.0, 0.0
    for k in range(layers):
        p = pos / (size / 2 ** k) + 37.1 * k + 500
        i = np.floor(p).astype(np.int32)
        f = (p - i).astype(np.float32)
        f = f * f * (3 - 2 * f)
        v = 0
        for c in range(8):
            o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
            h = (i[..., 0] + o[0]) * 73856093 ^ (i[..., 1] + o[1]) * 19349663 ^ (i[..., 2] + o[2]) * 83492791
            w = np.where(o[0], f[..., 0], 1 - f[..., 0]) * np.where(o[1], f[..., 1], 1 - f[..., 1]) * np.where(o[2], f[..., 2], 1 - f[..., 2])
            v = v + table[(h ^ h >> 15) & 0xffff] * w
        out += v * amp
        total += amp
        amp *= 0.55
    return out / total * 1.6


def field(sheet, size, layers=4, seed=0):
    """noise() on the whole sheet, made at half its size."""
    half = np.zeros((N // 2, N // 2), np.float32)
    on = sheet.on[::2, ::2]
    half[on] = noise(sheet.pos[::2, ::2][on], size, layers, seed)
    return np.repeat(np.repeat(half, 2, 0), 2, 1)


def scratches(many, long, seed=0, along=0.75, thin=1.0):
    """Hair scratches over the whole sheet, 0 to 1. `along`: the share that runs up and down or across."""
    from PIL import ImageDraw
    r = np.random.default_rng(77 + seed)
    im = Image.new('L', (N, N))
    d = ImageDraw.Draw(im)
    for _ in range(many):
        x, y = r.random(2) * N
        a = r.choice([0, math.pi / 2]) + r.normal(0, 0.12) if r.random() < along else r.random() * math.pi
        l = long * (0.15 + r.random() ** 3 * 1.6)
        bend = r.normal(0, 0.05)
        q = [(x + math.cos(a + bend * t) * l * t, y + math.sin(a + bend * t) * l * t) for t in np.linspace(0, 1, 6)]
        d.line(q, fill=int(70 + 185 * r.random() ** 2), width=max(1, round(thin + r.random() ** 4 * 2)))
    return ndimage.gaussian_filter(np.asarray(im, np.float32) / 255, 0.6)


# ---------------------------------------------------------------- one new sheet out of many
def islands(m):
    """The number of the island on the sheet for each triangle: what hangs together there and on the gun."""
    a = np.concatenate([m.pos / 2e-5, m.uv * 65536], -1)
    _, at = np.unique(np.round(a.reshape(-1, 5)).astype(np.int64), axis=0, return_inverse=True)
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    t = at.reshape(-1, 3)
    n = at.max() + 1
    g = coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 0]], np.r_[t[:, 1], t[:, 2]])), (n, n))
    _, of = connected_components(g, directed=False)
    return np.unique(of[t[:, 0]], return_inverse=True)[1]


def relay(sources, weight=None, cell=8, gap=1):
    """Lays every island of several meshes out anew on ONE sheet: for models with several materials, and for those whose halves share a place.
    sources: a list of (Mesh, pictures), pictures as (base, normal, orm) from picture(), or None for new pieces (their uv in metres or any even scale).
    weight(mesh): how large each triangle's island gets, for one mesh: an array, 1 is usual, 2 twice as sharp. By it the sheet goes to what is seen.
    Returns the joined mesh, its Sheet and the Paint, all on the new sheet. Dots per millimetre are the same all over, but for the weight.
    `cell`: the grid for finding room, in dots."""
    from PIL import Image as I, ImageDraw
    from scipy.signal import fftconvolve
    all_, tables, offset = [], [], 0
    for k, (m, pics) in enumerate(sources):
        i = islands(m)
        w = np.ones(len(m.pos)) if weight is None else np.broadcast_to(np.asarray(weight(m), float), len(m.pos))
        for j in range(i.max() + 1):
            on = i == j
            p, u = m.pos[on], m.uv[on]
            real = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1).sum() / 2
            d1, d2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]
            flat = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 2
            tables.append([math.sqrt(real / max(flat, 1e-14)) * w[on].mean(), k])      # metres for one whole sheet
        all_.append(i + offset)
        offset += i.max() + 1
    mesh, of = Mesh.join(*[m for m, _ in sources]), np.concatenate(all_)
    size, low = np.array([t[0] for t in tables]), np.zeros((offset, 2))
    uv = mesh.uv.copy()
    for j in range(offset):
        on = of == j
        low[j] = uv[on].reshape(-1, 2).min(0)
        uv[on] = (uv[on] - low[j]) * size[j]
    G = N // cell
    order = sorted(range(offset), key=lambda j: -np.prod(uv[of == j].reshape(-1, 2).max(0) + 1e-4))
    shapes = [uv[of == j] for j in range(offset)]

    def place(scale):
        """scale: cells per metre. None if it does not fit."""
        full, out = np.zeros((G, G), np.float32), {}
        for j in order:
            best = None
            for turned in (0, 1):
                q = shapes[j] * scale
                if turned:
                    q = np.stack([q[..., 1], shapes[j][..., 0].max() * scale - q[..., 0]], -1)
                wide, tall = (np.ceil(q.reshape(-1, 2).max(0)).astype(int) + 1 + 2 * gap)
                if wide > G or tall > G:
                    continue
                im = I.new('L', (int(wide), int(tall)))
                d = ImageDraw.Draw(im)
                for t in q + gap:
                    d.polygon([tuple(c) for c in t], fill=1, outline=1)
                mask = ndimage.binary_dilation(np.asarray(im) > 0, np.ones((3, 3)), iterations=gap).astype(np.float32)
                if mask.size <= 100:
                    s = np.pad(full.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
                    free = s[tall:, wide:] - s[:-tall, wide:] - s[tall:, :-wide] + s[:-tall, :-wide] < 0.5
                    mask = np.ones_like(mask)
                else:
                    free = fftconvolve(full, mask[::-1, ::-1], 'valid') < 0.5
                if not free.any():
                    continue
                y = int(np.argmax(free.any(1)))
                x = int(np.argmax(free[y]))
                if best is None or y + tall * 0.5 < best[0]:
                    best = (y + tall * 0.5, x, y, turned, mask)
            if best is None:
                return None
            _, x, y, turned, mask = best
            full[y:y + mask.shape[0], x:x + mask.shape[1]] += mask
            out[j] = (x + gap, y + gap, turned)
        return out, full.mean()

    area = sum(np.abs((s[:, 1, 0] - s[:, 0, 0]) * (s[:, 2, 1] - s[:, 0, 1]) - (s[:, 1, 1] - s[:, 0, 1]) * (s[:, 2, 0] - s[:, 0, 0])).sum() / 2 for s in shapes)
    lo_, hi_, found = 0.0, G / math.sqrt(area), None
    for _ in range(9):
        mid = (lo_ + hi_) / 2 if found else hi_ * 0.6
        got = place(mid)
        if got:
            lo_, found = mid, (mid, *got)
        else:
            hi_ = mid
        if found and hi_ / lo_ < 1.03:
            break
    scale, where, used = found
    print(f'  {offset} islands on one sheet, {used * 100:.0f} % of it used, {scale * cell / 1000:.1f} dots per mm at 4096')
    back = np.zeros((offset, 2, 3))     # from a dot of the new sheet to a place on the old one
    for j, (x, y, turned) in where.items():
        on, tall = of == j, shapes[j][..., 0].max()
        q = shapes[j]
        mesh.uv[on] = (np.stack([q[..., 1], tall - q[..., 0]], -1) if turned else q) * scale / G + np.array([x, y]) / G
        s = 1 / (scale * cell * size[j])
        if turned:
            back[j] = [[0, -s, tall / size[j] + low[j][0] + y * cell * s], [s, 0, low[j][1] - x * cell * s]]
        else:
            back[j] = [[s, 0, low[j][0] - x * cell * s], [0, s, low[j][1] - y * cell * s]]
    sheet = Sheet(mesh)
    yy, xx = np.nonzero(sheet.on)
    j = of[sheet.at[yy, xx]]
    u = back[j, 0, 0] * (xx + 0.5) + back[j, 0, 1] * (yy + 0.5) + back[j, 0, 2]
    v = back[j, 1, 0] * (xx + 0.5) + back[j, 1, 1] * (yy + 0.5) + back[j, 1, 2]
    source, turned = np.array([t[1] for t in tables])[j], np.array([where[i][2] for i in range(offset)], bool)[j]
    out = [np.zeros((N, N, 3), np.float32) for _ in range(3)]
    out[0][:], out[1][:], out[2][:] = (0.5, 0.5, 0.5), (0.5, 0.5, 1), (1, 0.5, 1)
    for k, (_, pics) in enumerate(sources):
        if pics is None:
            continue
        me = source == k
        for o, pic in zip(out, pics):
            h, w = pic.shape[:2]
            # Smoothed first where the new place is smaller than the old one.
            steps = 1 / (scale * cell * size[[t[1] == k for t in tables]]) * max(h, w)
            blur = float(np.median(steps))
            src = ndimage.uniform_filter(pic, (round(blur), round(blur), 1)) if blur >= 1.7 else pic
            for c in range(3):
                o[yy[me], xx[me], c] = ndimage.map_coordinates(src[..., c], [(v[me] % 1) * h - 0.5, (u[me] % 1) * w - 0.5], order=1, mode='wrap')
    # A turned island has its slopes turned with it.
    ny, nx = yy[turned], xx[turned]
    a = out[1][ny, nx].copy()
    out[1][ny, nx, 0], out[1][ny, nx, 1] = 1 - a[:, 1], a[:, 0]
    return mesh, sheet, Paint(*out)


def shaded(mesh, size=1024, samples=48, reach=0.03):
    """The shade in the corners (ambient occlusion) as a picture of N x N dots, 0 to 1, baked in Cycles, for a model that came without or that got new
    pieces: paint.shade = shaded(mesh). Leave out what moves away in the game. `reach`: from how far something still shades, in metres."""
    import sys
    with tempfile.TemporaryDirectory() as d:
        np.savez(os.path.join(d, 'in.npz'), pos=mesh.pos, nor=mesh.nor, uv=mesh.uv, size=size, samples=samples, reach=reach)
        subprocess.run([sys.executable, '-B', os.path.join(HERE, 'shade.py'), os.path.join(d, 'in.npz'), os.path.join(d, 'out.npy')], check=True, stdout=subprocess.DEVNULL)
        a = np.load(os.path.join(d, 'out.npy')).astype(np.float32)
    return np.clip(ndimage.zoom(ndimage.gaussian_filter(a, 0.7), N // size, order=1), 0, 1)


# ---------------------------------------------------------------- the paint on the sheet
class Paint:
    """The three pictures while we work: light (linear), slopes of the normal, rough, metal, shade (ambient occlusion)."""

    def __init__(self, base, normal, orm):
        base, normal, orm = (zoom_to(a, (N, N)) for a in (base, normal, orm))  # skins() gives a small even picture where the model has none
        self.base = linear(base)
        n = normal * 2 - 1
        z = np.maximum(n[..., 2], 0.08)
        self.sx, self.sy = n[..., 0] / z, n[..., 1] / z
        self.shade, self.rough, self.metal = (orm[..., i].copy() for i in range(3))

    def wipe(self, x0, y0, x1, y1, from_x, from_y, soft=14, flat=True):
        """Puts a clean piece of the same sheet over a mark. Dots of the 4096 sheet; the piece comes from (from_x, from_y)."""
        k = np.ones((y1 - y0, x1 - x0), np.float32)
        k[0], k[-1], k[:, 0], k[:, -1] = 0, 0, 0, 0
        k = np.clip(ndimage.distance_transform_edt(k) / soft, 0, 1).astype(np.float32)
        to, of = (slice(y0, y1), slice(x0, x1)), (slice(from_y, from_y + y1 - y0), slice(from_x, from_x + x1 - x0))
        for a in (self.base, self.rough, self.metal, self.shade):
            a[to] = mix(a[to], a[of].copy(), k[..., None] if a.ndim == 3 else k)
        for a in (self.sx, self.sy):
            a[to] = mix(a[to], 0 if flat else a[of].copy(), k)

    def to(self, k, base=None, rough=None, metal=None):
        """Mixes in another finish, k: how much of it, 0 to 1."""
        if base is not None:
            self.base = mix(self.base, np.asarray(base, np.float32), k[..., None])
        if rough is not None:
            self.rough = mix(self.rough, rough, k)
        if metal is not None:
            self.metal = mix(self.metal, metal, k)

    def cut(self, sheet, high):
        """Heights in metres go into the normals."""
        x, y = sheet.slopes(high)
        self.sx += x
        self.sy += y

    def pictures(self, sheet, size):
        """Fills the gaps between the pieces, takes it down to its size and gives colour, normal and pack as bytes."""
        near = ndimage.distance_transform_edt(~sheet.on, return_distances=False, return_indices=True)
        fill = lambda a: a[near[0], near[1]]
        k = N // size
        down = lambda a: a.reshape(size, k, size, k, *a.shape[2:]).mean((1, 3))
        sx, sy = fill(self.sx), fill(self.sy)
        mx, my = down(sx), down(sy)
        # What gets too small to see as a slope goes into the roughness, or a fine engraving glitters.
        lost = np.clip(down(sx * sx + sy * sy) - mx * mx - my * my, 0, 0.35)
        rough = down(fill(self.rough))
        rough = np.clip(np.sqrt(np.sqrt(np.clip(rough ** 4 + lost * 0.5, 0, 1))), 0.05, 1)
        n = np.stack([mx, my, np.ones_like(mx)], -1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        byte = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
        return byte(srgb(down(fill(self.base)))), byte(n * 0.5 + 0.5), byte(np.stack([down(fill(self.shade)), rough, down(fill(self.metal))], -1))


# ---------------------------------------------------------------- new pieces
def lathe(points, sides, rect, axis=(0, 0, 0), start=0.0, crease=35):
    """Turned around z. points: (z, radius) from one end to the other, along the outside. The faces look away from the axis if z falls, and at it if z rises, as in a bore.
    rect: x0, y0, x1, y1 on the sheet in shares of it: around it goes along x, along it goes along y."""
    p = np.array(points, float)
    step = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    step /= step[-1]
    a = start + np.linspace(0, 2 * math.pi, sides + 1)
    ring = np.stack([np.cos(a), np.sin(a)], 1)
    x0, y0, x1, y1 = rect
    seg = np.diff(p, axis=0)
    out = np.stack([-seg[:, 1], seg[:, 0]], 1)     # (z, r) of the way a face looks: the other way round for a falling z
    out /= np.maximum(np.linalg.norm(out, axis=1), 1e-12)[:, None]
    out = -out
    soft = lambda i, j: out[i] if j < 0 or j >= len(out) or math.degrees(math.acos(float(np.clip(out[i] @ out[j], -1, 1)))) > crease else (out[i] + out[j]) / np.linalg.norm(out[i] + out[j])
    pos, nor, uv = [], [], []
    for i in range(len(p) - 1):
        n0, n1 = soft(i, i - 1), soft(i, i + 1)
        for k in range(sides):
            q = [(i, k, n0), (i, k + 1, n0), (i + 1, k + 1, n1), (i + 1, k, n1)]
            P = [np.r_[ring[c] * p[r, 1], p[r, 0]] for r, c, _ in q]
            M = [np.r_[ring[c] * m[1], m[0]] for _, c, m in q]
            U = [(x0 + (x1 - x0) * c / sides, y0 + (y1 - y0) * step[r]) for r, c, _ in q]
            for t in ((0, 1, 2), (0, 2, 3)):
                f = np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]])
                if np.linalg.norm(f) < 1e-14:
                    continue
                t = t if f @ (M[t[0]] + M[t[1]] + M[t[2]]) > 0 else t[::-1]
                pos.append([P[j] for j in t]), nor.append([M[j] for j in t]), uv.append([U[j] for j in t])
    return Mesh(np.array(pos) + np.array(axis), np.array(nor), np.array(uv))


# ---------------------------------------------------------------- writing
def write(path, name, nodes, marks, pictures, quality=(84, 88, 80)):
    """nodes: name -> (Mesh, the place of its origin), and 'barrel/shell' for a part that hangs on another. marks: name -> place. Goes through pack.mjs, which makes the numbers small."""
    with tempfile.TemporaryDirectory() as d:
        blob, out = b'', dict(name=name, nodes=[], marks={k: [float(x) for x in v] for k, v in marks.items()}, images=[])
        for key, (m, home) in nodes.items():
            rows = np.concatenate([m.pos.reshape(-1, 3) - np.asarray(home), m.nor.reshape(-1, 3), m.uv.reshape(-1, 2)], 1)
            # Corners that are the same to 5 micrometres, half a degree and an eighth of a dot are one point.
            _, first, back = np.unique(np.round(rows * np.repeat([2e5, 200, 16384], [3, 3, 2])).astype(np.int64), axis=0, return_index=True, return_inverse=True)
            data = rows[first].astype('<f4').tobytes() + back.ravel().astype('<u4').tobytes()
            out['nodes'].append(dict(name=key, home=[float(x) for x in home], at=len(blob), points=len(first), corners=len(rows)))
            blob += data
        for label, im, q in zip(('color', 'normal', 'pack'), pictures, quality):
            f = os.path.join(d, label + '.webp')
            Image.fromarray(im).save(f, quality=q, method=6, exact=False)
            out['images'].append(dict(name=label, file=f))
        open(os.path.join(d, 'mesh.bin'), 'wb').write(blob)
        json.dump(out, open(os.path.join(d, 'gun.json'), 'w'))
        subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), d, path], check=True)
    return os.path.getsize(path)
