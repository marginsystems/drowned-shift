# Which piece of clothing every corner of a body belongs to, so that the game can colour copies apart and take a hat off one of them.
# The pieces are joined to one mesh when they are baked. But each has islands of its own in the atlas, in its own colour, at its own height.
import io, json, struct, sys
import numpy as np

REST, MAIN, OTHER, HEAD, LOOSE, HAIR, WEED, SHOES = range(8) # what stays as it is; two cloths; what they wear on the head; what hangs on them; strands; kelp; boots and gloves
HANDS = {10, 14, *range(23, 43)}

def islands(I, n):
    """Corners that hang together. The atlas has cut the mesh at every seam."""
    c = np.arange(n); I = I.reshape(-1, 3)
    while True:
        low = c[I].min(1); new = c.copy()
        for k in range(3): np.minimum.at(new, I[:, k], low)
        new = new[new]
        if (new == c).all(): return np.unique(c, return_inverse=True)[1]
        c = new

def rule(name, r, g, b, y0, y1, bone, tile):
    """r, g, b: the middle colour 0..255; y0, y1: from where to where in metres; bone: which one moves it; tile: many islands share this piece of the atlas."""
    if g > 1.12 * r and g > 1.6 * b: return WEED
    if tile and bone in (4, 5, 6) or tile and y1 > 1.35 and name in ('packer', 'clerk') and (r > 1.5 * b or r < 45): return HAIR
    if name == 'gutter':
        if bone in HANDS: return SHOES
        if r > 1.6 * b and r > 60: return HEAD if bone == 5 and y0 > 1.55 else MAIN
        if y1 < 1.1 and r < 60 and not tile: return OTHER if y1 > .9 else SHOES
    if name == 'packer':
        if r > 1.9 * b and not tile: return SHOES
        if y0 < .5 and y1 > 1.05 and not tile: return LOOSE
        if tile and (abs(r - b) < 12 and y1 - y0 > .05 or y1 < 1) and bone not in (4, 5, 6): return LOOSE # the bands and the cord of the apron, and what grows on it
        if y0 > .15 and y1 > .8 and y1 < 1 and r < 70: return OTHER
        if g > 1.03 * r and bone not in (4, 5, 6) and not tile: return MAIN
        if y1 < .2: return SHOES
    if name == 'stoker':
        if b > 1.1 * r: return MAIN
        if r > 1.5 * g and y0 > 1.2: return LOOSE
        if bone == 5 and y0 > 1.7 and r < 100 and not tile: return HEAD
        if y1 < .2: return SHOES
    if name == 'deckhand' and y1 < 1.25 and r < 60 and r > 1.15 * b and not tile and bone not in HANDS: return MAIN
    if name == 'diver':
        if y1 < .2: return SHOES
        if y0 > 1.5 and y1 < 1.68 and r < 125 and bone not in (5, 6): return LOOSE # its collar and bolts
        if bone in (4, 5, 6) or bone in HANDS: return REST
        if r - g > 8 and r > 1.3 * b and r > 90 and not tile: return MAIN
        if y1 > 1.25 or b >= r: return LOOSE # the breastplate, its weights, cords and hose, and what grows on it
    if name == 'clerk':
        if bone == 5 and max(r, g, b) < 60 and not tile and y0 > 1.55: return HEAD
        if b >= r and bone not in HANDS and bone not in (4, 5, 6, 17, 18, 21, 22) and r < 95: return OTHER if y1 < 1.1 else MAIN
    return REST

def parts(name, m, color, best=None):
    """A piece for every corner of m. best: (corners, pieces) of the finest level, from which the coarser ones take theirs."""
    n = len(m['P']); c = islands(m['I'], n); I = m['I'].reshape(-1, 3); H, W = color.shape[:2]; UV = m['UV']
    if best is not None: # By the place in the atlas, and in the room where a tile is shared.
        P, U, Q = best; out = np.zeros(n, np.uint8); K = int(c.max()) + 1; votes = np.zeros((K, 8))
        for i in range(n): d = ((U - UV[i]) ** 2).sum(1) * 40 + ((P - m['P'][i]) ** 2).sum(1); votes[c[i], Q[d.argmin()]] += 1
        return votes.argmax(1)[c].astype(np.uint8)
    mid = (UV[I[:, 0]] + UV[I[:, 1]] + UV[I[:, 2]]) / 3; rgb = color[np.clip((mid[:, 1] * H).astype(int), 0, H - 1), np.clip((mid[:, 0] * W).astype(int), 0, W - 1)].astype(float); K = int(c.max()) + 1; box = np.array([[*UV[c == k].min(0), *UV[c == k].max(0)] for k in range(K)]); out = np.zeros(K, np.uint8)
    for k in range(K):
        at = c == k; f = c[I[:, 0]] == k
        if not f.any(): continue
        x = (box[k, 0] + box[k, 2]) / 2; y = (box[k, 1] + box[k, 3]) / 2; tile = int(((box[:, 0] <= x) & (box[:, 2] >= x) & (box[:, 1] <= y) & (box[:, 3] >= y)).sum()) > 2; bone = int(np.bincount(m['J'][at][:, 0], minlength=43).argmax()); py = m['P'][at][:, 1]
        out[k] = rule(name, *np.median(rgb[f], 0), py.min(), py.max(), bone, tile)
    return out[c]

def mark(path, sheet=None):
    """Writes the pieces into a bodies.glb: into the fourth byte of the normals, which is there and unused, and as _PART, which reads the same bytes. Nothing else changes."""
    from PIL import Image
    blob = bytearray(open(path, 'rb').read()); n = struct.unpack_from('<I', blob, 12)[0]; g = json.loads(blob[20:20 + n]); data = blob[28 + n:]; views = g['bufferViews']
    def read(k):
        a = g['accessors'][k]; v = views[a['bufferView']]; t = {5120: np.int8, 5121: np.uint8, 5123: np.uint16, 5126: np.float32}[a['componentType']]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; step = v.get('byteStride', w * t().itemsize)
        raw = np.frombuffer(data, np.uint8, a['count'] * step, v.get('byteOffset', 0)).reshape(a['count'], step)[:, :w * t().itemsize]; return np.ascontiguousarray(raw).view(t).reshape(a['count'], w)
    best = {}; color = {}; done = []
    for mesh in g['meshes']: # the levels of a body stand one behind the other, the finest first
        p = mesh['primitives'][0]; at = p['attributes']; k = p['material']; name = g['materials'][k]['name']
        if k not in color:
            v = views[g['images'][g['textures'][g['materials'][k]['pbrMetallicRoughness']['baseColorTexture']['index']]['extensions']['EXT_texture_webp']['source']]['bufferView']]
            color[k] = np.asarray(Image.open(io.BytesIO(data[v['byteOffset']:v['byteOffset'] + v['byteLength']])).convert('RGB'))
        m = {'P': read(at['POSITION']), 'N': read(at['NORMAL']), 'UV': read(at['TEXCOORD_0']) / 65535, 'J': read(at['JOINTS_0']), 'I': read(p['indices']).ravel().astype(int)}
        q = parts(name, m, color[k], best.get(k)); best.setdefault(k, (m['P'], m['UV'], q)); v = views[g['accessors'][at['NORMAL']]['bufferView']]; np.frombuffer(data, np.uint8)[v['byteOffset'] + 3:v['byteOffset'] + v['byteLength']:4] = q
        if '_PART' not in at: g['accessors'].append({'bufferView': g['accessors'][at['NORMAL']]['bufferView'], 'componentType': 5120, 'count': len(q), 'type': 'VEC4'}); at['_PART'] = len(g['accessors']) - 1
        done.append((name, m, q)); print(mesh['name'], name, dict(zip('rest main other head loose hair weed shoes'.split(), np.bincount(q[m['I'].reshape(-1, 3)[:, 0]], minlength=8).tolist())))
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(data))); f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j); f.write(struct.pack('<II', len(data), 0x004E4942)); f.write(data)
    if sheet: picture(done, sheet)

def picture(done, to):
    """All bodies, coloured by piece: the finest level from both sides, the coarsest from the front."""
    from PIL import Image, ImageDraw
    C = [(90, 90, 90), (230, 170, 40), (70, 110, 230), (240, 60, 60), (240, 90, 230), (120, 70, 30), (60, 200, 60), (60, 220, 220)]; sheet = Image.new('RGB', (len(done) // 3 * 330, 3 * 560), (20, 20, 24)); d = ImageDraw.Draw(sheet)
    for i, (name, m, q) in enumerate(done):
        body, l = divmod(i, 3); I = m['I'].reshape(-1, 3)
        for sign, oy in {0: ((1, 0), (-1, 560)), 1: (), 2: ((1, 1120),)}[l]:
            for t in np.argsort((m['P'][I][:, :, 2] * sign).mean(1)):
                k = .55 + .45 * max(0, m['N'][I[t]][:, 2].mean() / 127 * sign)
                d.polygon([(body * 330 + 165 + sign * a[0] * 270, oy + 540 - a[1] * 270) for a in m['P'][I[t]]], fill=tuple(int(x * k) for x in C[q[I[t][0]]]))
    sheet.save(to)

if __name__ == '__main__': mark(*sys.argv[1:]) # python3 bodies_parts.py public/zombies/bodies.glb [OUT.png]: the second is a picture to check it by
