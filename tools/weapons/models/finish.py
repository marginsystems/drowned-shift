"""The finishes of the cannery's armoury. Every gun gets its steel, wood, brass, rust and dirt from here, so that they hang on one wall and look it.

    b = Bench(sheet, paint)
    b.wear(steel, mesh)                                   first: where edges are worn
    b.blued(steel, hands=..., rub=..., damp=...)          then the steel
    b.walnut(wood, mesh, (1, 2), grip=...)                and the wood, with the numbers of its pieces
    b.relief(plate, where, a, b)                          an emblem, cut in, with brass for what was drawn with ink = 1
    b.letters(plate, where, a, b)                         engraved words
    b.stencil(plate, where, a, b)                         worn paint
    pictures = b.pictures()

Masks are pictures of N x N dots, 0 to 1 or true and false. Lengths are metres, on a Plate they are millimetres."""
import math
import numpy as np
from scipy import ndimage
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from engrave import smooth
from shop import N, field, mix, noise, scratches, srgb, tone

BLUE, BROWN = '#50565e', '#57524d'      # blued steel, and where it has turned brown
GREY, BARE = '#8b877f', '#a8a39a'       # thin blueing, bare steel
BRASS, SILVER = '#c79a4c', '#cbc6bb'    # an inlay, polished relief
PAINT, SOOT, DIRT = '#b9ae92', '#1a1817', '#15120f'
RUST = ('#2a1e17', '#4b3020')
PALE, GRIME = '#86684a', '#1d120a'      # wood without its oil, wood full of dirt


class Bench:
    """broad, middle, small, speck: soft chance of 6 cm, 14, 3.5 and 1.6 mm. along: streaks along the gun. high: what is cut or worn away, in metres."""

    def __init__(self, sheet, paint, seed=0):
        self.sheet, self.p = sheet, paint
        self.x, self.y, self.z = (sheet.pos[..., i] for i in range(3))
        self.broad, self.middle, self.small, self.speck = field(sheet, 0.06, 4, seed + 1), field(sheet, 0.014, 4, seed + 2), field(sheet, 0.0035, 3, seed + 3), field(sheet, 0.0016, 2, seed + 6)
        on, v = sheet.on[::2, ::2], np.zeros((N // 2, N // 2), np.float32)
        v[on] = noise((sheet.pos[::2, ::2] * np.array([1, 1, 0.045]))[on], 0.0035, 3, seed + 4)
        self.along = np.repeat(np.repeat(v, 2, 0), 2, 1)
        self.hair = scratches(2600, 330, seed + 1)
        self.high = np.zeros((N, N), np.float32)
        self.edge, self.fine, self.steel_tone = np.zeros((N, N), np.float32), np.zeros((N, N), np.float32), None
        self.inside = sheet.on & (paint.shade < 0.25)     # where nothing reaches: neither sleeve nor rust nor paint

    def wear(self, steel, mesh, timber=None, holes=None, sharp=30, rims=()):
        """Finds the edges that a sleeve, a hand or a table reaches. timber: a Mesh of the wood, steel that lies against it stays dark.
        holes: (n, 4) places and radii that nothing gets into, such as the slots of screws.
        rims: pieces whose open border can be touched, see Sheet.edges()."""
        tree = None if timber is None else cKDTree(timber.pos.reshape(-1, 3))
        for piece in np.unique(self.sheet.part[steel]):
            here = steel & (self.sheet.part == piece) & ~self.inside
            if not here.any():
                continue
            try:
                points, much = self.sheet.edges(sharp, mesh.part == piece, piece in rims)
            except ValueError:
                continue    # it has no sharp edge
            for h in [] if holes is None else holes:
                much = much * np.where(np.linalg.norm(points - h[:3], axis=1) < h[3], 0.12, 1)
            if tree is not None:
                much = much * (0.25 + 0.75 * smooth(0.0015, 0.006, tree.query(points)[0]))
            much = much * np.clip(0.62 + 0.62 * noise(points, 0.030, 3, 11), 0.05, 1)
            self.edge += self.sheet.near(points, much, here, 0.0045)
            self.fine += self.sheet.near(points, much, here, 0.0014)

    def blued(self, steel, hands=0.0, rub=0.0, damp=0.0, keep=1.0, base=(BLUE, BROWN), rust=1.0):
        """Blued steel that has stood in salt air. hands: carried here, thin and grey. rub: something slides here, bare in streaks. damp: more rust.
        keep: how much of the light and dark of the model's own picture stays. For parkerised or painted steel give another `base` and add to the roughness after."""
        p, k = self.p, steel.astype(np.float32)
        free = k * ~self.inside
        self.steel_tone = blue = mix(tone(base[0]), tone(base[1]), smooth(-0.4, 0.6, self.broad)[..., None]) * (1 + 0.13 * self.middle + 0.08 * self.small)[..., None]
        light = p.base.mean(-1)
        usual = float(np.median(light[steel])) if steel.any() else 0.05
        level = float(np.median(p.rough[steel])) if steel.any() else 0.44
        own = 1 + keep * (0.35 + 0.65 * np.clip(light / max(usual, 1e-3), 0.3, 2.2) - 1)
        p.to(k, blue * own[..., None], np.clip(0.27 + 0.06 * self.middle + 0.04 * self.small + 0.10 * smooth(0, 0.8, self.broad) + 0.6 * keep * (p.rough - level), 0.16, 0.9), 1.0)
        # Thin where it is carried and gone where it is touched: first grey, then bare.
        streak = rub * smooth(-0.2, 0.9, self.along)
        # Not a soft cloud: thousands of small rubs, denser where more hands go.
        rubs = 0.45 * self.middle + 0.40 * self.small + 0.45 * self.speck + 0.35 * self.along
        grey = np.clip(smooth(0.10, 0.90, self.edge + 0.22 * rubs) * 0.6 + streak + smooth(0.55, 1.15, np.asarray(hands) + 0.45 * rubs) * 0.75, 0, 1) * free
        p.to(grey * 0.62, tone(GREY), 0.31)
        bare = smooth(0.42, 0.62, self.fine * 0.95 + 0.16 * self.middle + 0.16 * self.small) * k
        bare = np.maximum(bare, smooth(0.75, 1.25, streak * 1.4 + self.along * 0.55) * free * (np.asarray(rub) > 0))
        p.to(bare, tone(BARE) * (1 + 0.12 * self.small[..., None]), 0.30 + 0.08 * self.small)
        self.high -= bare * 1.2e-5
        p.to(self.hair * k * 0.30, tone('#8d8a84'), 0.42)
        self.high -= self.hair * k * 0.8e-5
        # A freckle here and there, more where salt water has run and nobody wipes.
        wet = np.clip(0.35 + 0.5 * self.broad + damp + 0.3 * smooth(0.9, 0.4, p.shade), 0, 1)
        r = smooth(0.98, 1.22, wet * 0.75 + self.speck * 0.55 + self.middle * 0.35) * free * (1 - bare) * rust
        p.to(r * 0.8, mix(tone(RUST[0]), tone(RUST[1]), smooth(0, 1, self.speck)[..., None]), 0.84, 0.25)
        self.high -= r * (2.0e-5 + 2.5e-5 * smooth(0, 1, self.speck))
        p.to(smooth(0.85, 0.35, p.shade) * free * 0.55, tone(DIRT), 0.62, 0.6)

    def white(self, where, polish=0.28):
        """Steel in the white: a bolt, a chamber, a bore. Bright, with streaks along the gun."""
        self.p.to(where.astype(np.float32), tone('#8d8a84') * (1 + 0.18 * self.along + 0.08 * self.middle)[..., None], np.clip(polish + 0.06 * self.along + 0.05 * self.middle, 0.12, 1), 1.0)

    def soot(self, k):
        """Burnt powder. k: how much."""
        self.p.to(np.clip(k * (0.8 + 0.5 * self.middle), 0, 1), tone(SOOT), 0.72, 0.35)

    def walnut(self, wood, mesh, parts, grip=0.0, worn=1.0, warm=0.55):
        """Oiled walnut. grip: dark and smooth from hands. worn: how pale the edges are, a number or a mask. parts: the numbers of the wooden pieces."""
        p, w = self.p, wood.astype(np.float32)
        light = p.base.mean(-1, keepdims=True)
        usual = float(np.median(light[wood]))
        p.base = np.where(wood[..., None], mix(p.base, light * np.array([1.42, 1.00, 0.66]), warm) * (0.082 / max(usual, 1e-3)) ** 0.85 * (1 + 0.18 * self.broad[..., None]), p.base)
        level = float(np.median(p.rough[wood]))
        p.rough = np.where(wood, np.clip(0.50 + 0.10 * self.broad + 0.8 * (p.rough - level), 0.24, 0.9), p.rough)
        g = np.asarray(grip, np.float32) * smooth(-0.9, 0.5, self.middle) * w
        p.base = p.base * (1 - 0.40 * np.clip(g, 0, 1.3))[..., None]
        p.rough = p.rough - 0.15 * g
        try:
            points, much = self.sheet.edges(24, only=np.isin(mesh.part, parts))
            rim = self.sheet.near(points, much, wood, 0.0026)
        except ValueError:
            rim = 0
        p.to(smooth(0.45, 0.85, rim + 0.25 * self.middle + 0.15 * self.small) * w * 0.42 * worn, tone(PALE) * (1 + 0.2 * self.small[..., None]), 0.66)
        p.to(np.clip(np.clip(1 - p.shade, 0, 1) * w * 1.4, 0, 0.85), tone(GRIME), 0.68)
        nicks = scratches(500, 150, 5, along=0.3, thin=2) * w
        p.to(nicks * 0.45, tone('#2c1a0f'), 0.7)
        self.high -= nicks * 5e-5

    # ------------------------------------------------------------ what we put on it
    def lay(self, plate, where, a, b, turn=0.0):
        """A plate on the gun. a, b: millimetres to the right and up from its middle, for every dot. Returns height (m), touch, what belongs to it, and what is brass."""
        c, s = math.cos(turn), math.sin(turn)
        a, b = a[where], b[where]
        q = plate.px(np.stack([a * c + b * s, b * c - a * s], -1))
        out = []
        for src in (plate.high / 1000, plate.touch, plate.inside.astype(np.float32), (plate.kind == 1).astype(np.float32)):
            v = np.zeros((N, N), np.float32)
            v[where] = map_coordinates(src, [q[:, 1] - 0.5, q[:, 0] - 0.5], order=1, cval=0)
            out.append(v)
        return out

    def relief(self, plate, where, a, b, turn=0.0, silver=SILVER, brass=BRASS):
        """An emblem cut into steel: its ground dark and matt, what stands highest polished by eighty years of sleeves, inlays in brass."""
        p, (cut, touch, there, inlay) = self.p, self.lay(plate, where, a, b, turn)
        self.high = self.high * (1 - 0.7 * there) + cut
        deep = smooth(-0.10e-3, -0.50e-3, cut) * there
        p.to(there, tone(BLUE) * 0.62 if self.steel_tone is None else self.steel_tone * 0.62, 0.52 + 0.06 * self.small, 1.0)
        p.to(deep * (1 - touch) * 0.85, tone('#121110'), 0.74, 0.5)
        shine = np.clip(touch, 0, 1) * smooth(-0.62e-3, -0.05e-3, cut) * np.clip(0.80 + 0.35 * self.middle, 0, 1)
        p.to(shine, tone(silver) * (1 + 0.10 * self.small[..., None]), 0.34 + 0.07 * self.small, 1.0)
        p.to(inlay * np.clip(0.55 + 0.6 * touch, 0, 1), tone(brass) * (1 + 0.12 * self.small[..., None]), 0.31 + 0.06 * self.small, 1.0)
        low = ndimage.gaussian_filter(cut, 7) - cut
        p.shade *= 1 - 0.75 * np.clip(low * 5200, 0, 1) * there

    def letters(self, plate, where, a, b, turn=0.0, tint='#b5afa4'):
        """Words engraved in steel, bright at the walls and dark at the bottom."""
        cut = self.lay(plate, where, a, b, turn)[0]
        self.high += cut
        self.p.to(smooth(0.02e-3, 0.12e-3, -cut) * 0.95, tone(tint), 0.42, 1.0)
        self.p.to(smooth(0.20e-3, 0.32e-3, -cut) * 0.8, tone('#1a1715'), 0.7, 0.3)

    def stencil(self, plate, where, a, b, turn=0.0, colour=PAINT, left=0.10, size=0.0060):
        """Paint through a stencil, by plate.touch, flaked off in places. left: more of it stays the higher this is."""
        touch = self.lay(plate, where, a, b, turn)[1]
        self.painted(touch, colour, left, size)

    def painted(self, touch, colour=PAINT, left=0.10, size=0.0060):
        """The same with a mask of your own: bands, marks, a whole part."""
        flakes = field(self.sheet, size, 5, 21)
        k = smooth(0.35, 0.65, touch) * smooth(-0.16, 0.02, flakes + 0.55 * self.broad - 0.5 * self.edge + left) * (1 - smooth(0.2, 0.6, self.hair))
        self.p.to(k * (0.86 + 0.10 * self.middle), tone(colour) * (1 + 0.08 * self.small[..., None]), 0.70, 0.0)
        self.high += ndimage.gaussian_filter(k, 1.0) * 3e-5

    def carved(self, plate, where, a, b, turn=0.0, burnt=0.85):
        """Cut into wood with a knife, or burnt in, dark with years of hands."""
        cut = self.lay(plate, where, a, b, turn)[0]
        self.high += cut
        self.p.to(smooth(0.05e-3, 0.45e-3, -cut) * burnt, tone('#1a100a'), 0.8)
        self.p.shade *= 1 - 0.5 * smooth(0.1e-3, 0.6e-3, -cut)

    def brass(self, where, dull=0.0):
        k = where.astype(np.float32)
        self.p.to(k, tone('#b48a45') * (1 + 0.14 * self.middle + 0.08 * self.small)[..., None] * (1 - 0.35 * dull), 0.30 + 0.10 * self.middle + 0.2 * dull, 1.0)

    def oiled(self, dark=0.45, edge=4.0, gloss=0.78):
        """The last step for all steel. By the light of one lamp an even grey looks like paint: the flat has to go dark and shine, and only what is rubbed bare may be bright.
        dark, edge: how much of the light of the flat and of a bare edge is left. gloss: how much of the dullness."""
        p = self.p
        light, high = p.base.mean(-1), srgb(p.base)
        colour = (high.max(-1) - high.min(-1)) / np.maximum(high.max(-1), 0.02)
        steel = (np.clip((p.metal - 0.5) / 0.3, 0, 1) * np.clip((0.42 - colour) / 0.12, 0, 1)).astype(np.float32)
        wide = lambda a, r: ndimage.zoom(ndimage.gaussian_filter(a[::4, ::4], r / 4), 4, order=1)
        share = np.maximum(wide(steel, 80), 1e-3)
        flat, dull = wide(light * steel, 48) / np.maximum(wide(steel, 48), 1e-3), wide(p.rough * steel, 80) / share
        bare = smooth(1.25, 2.45, light / np.maximum(flat, 1e-3)) * steel
        p.base = np.clip(p.base * (1 + (dark + (edge - dark) * bare - 1) * steel)[..., None], 0, np.maximum(p.base, 0.72))
        p.rough = p.rough + (np.clip(dull * gloss + (p.rough - dull) * 1.35, 0.14, 1) * (1 - 0.25 * bare) - p.rough) * steel

    def pictures(self, size=2048):
        self.p.cut(self.sheet, self.high)
        self.oiled()
        return self.p.pictures(self.sheet, size)
