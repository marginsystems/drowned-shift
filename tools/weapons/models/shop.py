"""The gun workshop: from a downloaded model (glTF, triangles, one texture sheet) to public/weapons/<gun>.glb.

    python -m venv .venv && .venv/bin/pip install numpy scipy pillow brotli
    git clone --depth 1 -b raw-models <the private repository with the raw files> <raw>       never into public/
    .venv/bin/python tools/weapons/models/gullscare.py <raw> [out.glb]

A recipe such as gullscare.py takes the parts apart, puts them on the axes of the game (metres, the muzzle along -z, y up, the grip at the origin),
wipes out every mark of the real maker, cuts our own emblem, wears the finish down and writes the file. The sheet keeps its layout, and all work
on it is done at 4096 dots with the place in space of every dot at hand: so wear follows the edges, and an emblem has the size it has in millimetres."""
import json
import math
import os
import struct
import subprocess
import tempfile
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from engrave import smooth

Image.MAX_IMAGE_PIXELS = None
N = 4096
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../public/weapons'))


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


def read(path):
    """name of the material -> Mesh, in the space of the file."""
    with open(path) as f:
        g = json.load(f)
    raw = open(os.path.join(os.path.dirname(path), g['buffers'][0]['uri']), 'rb').read()

    def data(i):
        a = g['accessors'][i]
        v = g['bufferViews'][a['bufferView']]
        kind, wide = {5126: ('<f4', 4), 5125: ('<u4', 4), 5123: ('<u2', 2), 5121: ('u1', 1)}[a['componentType']], {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        at, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or kind[1] * wide
        rows = np.lib.stride_tricks.as_strided(np.frombuffer(raw, 'u1', offset=at), (a['count'], kind[1] * wide), (step, 1)) if a['count'] else np.zeros((0, 1), 'u1')
        return np.ascontiguousarray(rows).view(kind[0]).reshape(a['count'], wide)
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
                a, i_ = p['attributes'], data(p['indices']).ravel().astype(int).reshape(-1, 3)
                pos, nor = data(a['POSITION']) @ m[:3, :3].T + m[:3, 3], data(a['NORMAL']) @ np.linalg.inv(m[:3, :3])
                nor /= np.maximum(np.linalg.norm(nor, axis=1), 1e-9)[:, None]
                mesh, name = Mesh(pos[i_], nor[i_], data(a['TEXCOORD_0'])[i_]), g['materials'][p['material']]['name']
                out[name] = Mesh.join(out[name], mesh) if name in out else mesh
        for c in n.get('children', ()):
            walk(c, m)
    for r in g['scenes'][g.get('scene', 0)]['nodes']:
        walk(r, np.eye(4))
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


def picture(path):
    im = Image.open(path)
    return np.asarray(im.convert('RGB') if im.size == (N, N) else im.convert('RGB').resize((N, N), Image.LANCZOS), np.float32) / 255


# ---------------------------------------------------------------- where every dot of the sheet lies on the gun
class Sheet:
    """at: which triangle (-1: none). pos, nor: the place in metres and the way it faces. grain: metres per dot along u and v."""

    def __init__(self, mesh):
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
        on, u, v = self.on, np.where(self.on, self.mpu[self.at], 1), np.where(self.on, self.mpv[self.at], 1)
        out = []
        for axis, step in ((1, u), (0, v)):
            a, b = np.roll(high, 1, axis), np.roll(high, -1, axis)
            oa, ob = np.roll(on, 1, axis) & on, np.roll(on, -1, axis) & on
            out.append((np.where(ob, b, high) - np.where(oa, a, high)) / np.maximum(oa.astype(int) + ob, 1) / step)
        return -out[0].astype(np.float32), out[1].astype(np.float32)

    def edges(self, sharp=28, only=None):
        """Points along the outer edges that are sharper than so many degrees, one every half millimetre, and how sharp each is, 0 to 1."""
        m = self.mesh
        use = np.ones(len(m.pos), bool) if only is None else only
        idx = np.nonzero(use)[0]
        pos = m.pos[idx]
        face = np.cross(pos[:, 1] - pos[:, 0], pos[:, 2] - pos[:, 0])
        size = np.linalg.norm(face, axis=1)
        face /= np.maximum(size, 1e-15)[:, None]
        _, at = np.unique(np.round(pos.reshape(-1, 3) / 2e-5).astype(np.int64), axis=0, return_inverse=True)
        t, seen, points, much = at.reshape(-1, 3), {}, [], []
        for i in np.nonzero(size > 1e-12)[0]:
            for k in range(3):
                a, b = int(t[i, k]), int(t[i, (k + 1) % 3])
                j = seen.get((b, a))
                if j is None:
                    seen[(a, b)] = i
                    continue
                turn = math.degrees(math.acos(float(np.clip(face[i] @ face[j], -1, 1))))
                if turn < sharp:
                    continue
                far = pos[j].mean(0) - pos[i].mean(0)
                if face[i] @ far > 0:
                    continue    # it bends inward
                A, B = pos[i, k], pos[i, (k + 1) % 3]
                n = max(2, int(np.linalg.norm(B - A) / 5e-4))
                points.append(A + (B - A) * np.linspace(0, 1, n)[:, None])
                much.append(np.full(n, min(1, (turn - sharp) / 50 + 0.35)))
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


# ---------------------------------------------------------------- the paint on the sheet
class Paint:
    """The three pictures while we work: light (linear), slopes of the normal, rough, metal, shade (ambient occlusion)."""

    def __init__(self, base, normal, orm):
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
    """Turned around z. points: (z, radius) from one end to the other, along the outside; the faces look away from the axis if z falls.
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
    """nodes: name -> (Mesh, the place of its origin). marks: name -> place. Goes through pack.mjs, which makes the numbers small."""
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
