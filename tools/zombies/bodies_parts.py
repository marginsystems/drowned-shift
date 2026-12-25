# Which piece of clothing every corner of a body belongs to, so that the game can colour copies apart and take a hat off one of them.
# The pieces are joined to one mesh when they are baked. But each has islands of its own in the atlas, in its own colour, at its own height.
import json, sys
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
        if tile and (abs(r - b) < 8 or y1 < 1) and bone not in (4, 5, 6): return LOOSE # the bands and the cord of the apron, and what grows on it
        if y0 > .15 and y1 > .8 and y1 < 1 and r < 70: return OTHER
        if b > 1.02 * r and bone not in (4, 5, 6): return MAIN
        if y1 < .2: return SHOES
    if name == 'stoker':
        if b > 1.1 * r: return MAIN
        if r > 1.5 * g and y0 > 1.2: return LOOSE
        if bone == 5 and y0 > 1.7 and r < 100 and not tile: return HEAD
        if y1 < .2: return SHOES
    if name == 'deckhand' and y1 < 1.25 and r < 60 and r > 1.15 * b and not tile and bone not in HANDS: return MAIN
    if name == 'diver':
        if y1 < .2: return SHOES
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

if __name__ == '__main__': # python3 bodies_parts.py WORK OUT.png: a picture to check them by
    from PIL import Image, ImageDraw
    work, to = sys.argv[1:]; C = [(90, 90, 90), (230, 170, 40), (70, 110, 230), (240, 60, 60), (240, 90, 230), (120, 70, 30), (60, 200, 60), (60, 220, 220)]; sheet = Image.new('RGB', (6 * 330, 3 * 560), (20, 20, 24)); d = ImageDraw.Draw(sheet)
    for i in range(6):
        name = json.load(open(f'{work}/{i}.json'))['name']; color = np.asarray(Image.open(f'{work}/{i}_color.png').convert('RGB')); best = None
        for l in range(3):
            m = np.load(f'{work}/{i}_{l}.npz'); q = parts(name, m, color, best); best = best or (m['P'], m['UV'], q); I = m['I'].reshape(-1, 3); print(name, l, np.bincount(q[I[:, 0]], minlength=8))
            if l == 1: continue
            for v, (sign, ox, oy) in enumerate(((1, 0, 0), (-1, 0, 560)) if l == 0 else ((1, 0, 1120),)):
                order = np.argsort((m['P'][I][:, :, 2] * sign).mean(1))
                for t in order:
                    p = m['P'][I[t]]; nz = (m['N'][I[t]][:, 2] * sign).mean(); k = .55 + .45 * max(0, nz)
                    d.polygon([(i * 330 + 165 + ox + sign * a[0] * 270, oy + 540 - a[1] * 270) for a in p], fill=tuple(int(x * k) for x in C[q[I[t][0]]]))
    sheet.save(to)
