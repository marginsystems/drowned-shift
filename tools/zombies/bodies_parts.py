# Which piece of clothing every corner of a body belongs to, so that the game can colour copies apart and take a hat off one of them.
# It is known from what the corner was made of. Two things are not: the suit of the clerk, whose jacket and skirt are one piece of cloth,
# and barnacles, which go with what they grow on.
#   python3 tools/zombies/bodies_parts.py public/zombies/bodies.glb OUT.png    a picture to check it by
import json, struct, sys
import numpy as np

REST, MAIN, OTHER, HEAD, LOOSE, HAIR, WEED, SHOES = range(8) # what stays as it is; two cloths; what they wear on the head; what hangs on them; strands; kelp; boots and gloves
MADE_OF = dict(skin=REST, eyes=REST, teeth=REST, tongue=REST, rope=REST, wool=OTHER, dress=OTHER, oilskin=MAIN, cotton=MAIN, canvas=MAIN, twill=MAIN, cloth=MAIN, boots=SHOES, rubber=SHOES,
    apron=LOOSE, rag=LOOSE, brass=LOOSE, lead=LOOSE, hose=LOOSE, felt=HEAD, specs=HEAD, hair=HAIR, locks=HAIR, weed=WEED, kelp=WEED, barnacle=REST)
# The same cloth or cord, another piece: by body and by the name of its material. The oilskin hat; the cord round the apron; the cords that hold the lead.
BUT = {('gutter', 'oilskin.002'): HEAD, ('packer', 'rope'): LOOSE, ('packer', 'rope.001'): LOOSE, ('diver', 'rope'): LOOSE}

def islands(I, n):
    """Corners that hang together. The atlas has cut the mesh at every seam."""
    c = np.arange(n); I = I.reshape(-1, 3)
    while True:
        low = c[I].min(1); new = c.copy()
        for k in range(3): np.minimum.at(new, I[:, k], low)
        new = new[new]
        if (new == c).all(): return np.unique(c, return_inverse=True)[1]
        c = new

def nearest(P, Q): return np.array([((Q - p) ** 2).sum(1).argmin() for p in P], int)

def pieces(name, slots, m, color=None, best=None):
    """A piece for every corner of m. slots: the names of its materials. color: the atlas, for the finest level. best: (corners, pieces, slot) of that one, for all others."""
    kind = np.array([x.split('.')[0] for x in slots]) # the second of a kind has a number behind its name
    S = m['S']; P = m['P']; q = np.array([BUT.get((name, x), MADE_OF[x.split('.')[0]]) for x in slots], np.uint8)[S]; c = islands(m['I'], len(P)); K = int(c.max()) + 1
    def vote(at, got): # a triangle must not have two pieces, so an island goes as a whole
        v = np.zeros((K, 8)); np.add.at(v, (c[at], got), 1); q[at] = v.argmax(1)[c[at]]
    here = np.flatnonzero(kind[S] == 'cloth')
    if len(here) and best is None:
        H, W = color.shape[:2]; I = m['I'].reshape(-1, 3); mid = m['UV'][I].mean(1); rgb = color[np.clip((mid[:, 1] * H).astype(int), 0, H - 1), np.clip((mid[:, 0] * W).astype(int), 0, W - 1)].astype(float)
        for k in np.unique(c[here]):
            r, g, b = np.median(rgb[c[I[:, 0]] == k], 0); q[c == k] = REST if b < r or r >= 95 else OTHER if P[c == k][:, 1].max() < 1.1 else MAIN # the blouse under it is white
    elif len(here): on = kind[best[2]] == 'cloth'; vote(here, best[1][on][nearest(P[here], best[0][on])])
    here = np.flatnonzero(kind[S] == 'barnacle')
    if len(here):
        A, Q, T = best or (P, q, S); on = ~np.isin(kind[T], ('barnacle', 'weed')); got = Q[on][nearest(P[here], A[on])]; vote(here, np.where((got == HEAD) | (got == LOOSE), got, REST))
    return q

def picture(path, to):
    """All bodies, coloured by piece: the finest level from both sides, the coarsest from the front."""
    from PIL import Image, ImageDraw
    blob = open(path, 'rb').read(); n = struct.unpack_from('<I', blob, 12)[0]; g = json.loads(blob[20:20 + n]); data = blob[28 + n:]
    def read(k, t, w): a = g['accessors'][k]; v = g['bufferViews'][a['bufferView']]; return np.frombuffer(data, t, a['count'] * w, v['byteOffset']).reshape(-1, w)
    C = [(90, 90, 90), (230, 170, 40), (70, 110, 230), (240, 60, 60), (240, 90, 230), (120, 70, 30), (60, 200, 60), (60, 220, 220)]; sheet = Image.new('RGB', (len(g['meshes']) // 3 * 330, 3 * 560), (20, 20, 24)); d = ImageDraw.Draw(sheet)
    for i, mesh in enumerate(g['meshes']):
        p = mesh['primitives'][0]; at = p['attributes']; P = read(at['POSITION'], np.float32, 3); N = read(at['NORMAL'], np.int8, 4); I = read(p['indices'], np.uint16, 1).reshape(-1, 3).astype(int); body, l = divmod(i, 3)
        for sign, oy in {0: ((1, 0), (-1, 560)), 1: (), 2: ((1, 1120),)}[l]:
            for t in np.argsort((P[I][:, :, 2] * sign).mean(1)):
                k = .55 + .45 * max(0, N[I[t]][:, 2].mean() / 127 * sign)
                d.polygon([(body * 330 + 165 + sign * a[0] * 270, oy + 540 - a[1] * 270) for a in P[I[t]]], fill=tuple(int(x * k) for x in C[N[I[t][0], 3]]))
    sheet.save(to)

if __name__ == '__main__': picture(*sys.argv[1:])
