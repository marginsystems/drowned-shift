"""Breakwater, the carbine. From "US M1_carbine" by kolstow, CC BY 4.0. Its idea: a wave that breaks along the stock, and the high tides counted on the magazine.

NOT FINISHED: this is the raw cut. It does not make public/weapons/carbine.glb yet, the old file is still in use.
Works: takes the model apart, names the pieces, leaves the folded stock away, puts the trigger in its place, wipes the two marks found so far, writes a file.
Next, in this order:
1. The wood of the left side is whole, but the shade of the folded stock is baked into it, a dark box above the magazine. Bake the shade anew with shaded().
   The wiped place on the receiver shows as a flat rectangle in the normals, because the steel around it leans: fill it like clean() in tallyman.py does.
2. The grip and the foregrip against the hands: only the trigger is placed, see the numbers this prints. The bolt handle lies 9 cm further forward than the old one.
3. Close what the bolt and the magazine lay bare: chamber, bolt face, well, bore. Cartridges on top of the magazine, loose, more than 0.031 above its origin.
4. Search all three pictures at full size for more marks. Only the receiver and the grip have been looked at closely.
5. Steel and wood from finish.Bench, then the wave: burnt with b.carved(), left side. wave() is a first sketch. The tide marks and their dates are not drawn.
6. Give the trigger guard, the grip and the front sight more triangles with rounder(), look, play, test."""
import os
import sys
import numpy as np
from engrave import Plate, curve
from shop import N, Mesh, Paint, loose, picture, read, write

RAW = os.path.join(sys.argv[1], 'weapons/carbine-breakwater')
D = N / 1500    # the notes on where things lie on the sheet are for a picture of 1500 dots
dots = lambda *v: [round(x * D) for x in v]

# ---------------------------------------------------------------- the pieces, by loose(), the largest first
STOCK, GRIP, RECEIVER, HANDGUARD, GUARD, REAR, BARREL, FRONT, BAND, TRIGGER = 1, 2, 7, 8, 9, 10, 13, 5, 11, 21
SLIDE = 6                                       # the operating slide with the handle, on the right
MAGAZINE = (34, 36, 37, 39)                     # the floor, two dots on it and the box
SIGHTS = (12, 14, 27, 38, 47)                   # the rear sight
FOLDED = (0, 3, 4, 15, 16, 17, 18, 20, 22, 25, 26, 30, 31, 32, 35)    # the wire stock that is folded to the left, its butt, plate, screws and hinges. 32 and 35 are a guess
UNKNOWN = (19, 23, 24, 28, 29, 33, 40, 41, 42, 43, 44, 45, 46, 48)    # small: pins, the sling loop, the strips beside the band, the bolt (33, 48?)


def wave():
    """A first sketch of the breaking wave, 150 x 24 mm, the muzzle to the left: a long swell that rises, curls over and falls, with three lines of its back and drops off its lip."""
    p = Plate(150, 24, 20)
    lip = curve([(-72, -8), (-40, -5), (-14, 3), (4, 9.5), (20, 9), (28, 3), (24, -2.5), (17, -1.5)], 300)
    back = curve([(17, -1.5), (20, 3), (14, 6), (4, 4.5), (-12, -2), (-38, -8.5), (-72, -10)], 300)
    p.engrave(p.mask(np.vstack([lip, back])), 0.9, 0.6)
    for k in (0, 1, 2):
        p.stroke([(-60 + 9 * k, -10.6 - 0.2 * k), (-22 + 5 * k, -8.0 - 1.1 * k), (2 + 4 * k, -1.5 - 2.6 * k), (12 + 5 * k, 1.0 - 3.6 * k)], 1.5, 0.6, (0.1, 0.1))
    p.stroke([(14, -9.5), (34, -7), (52, -9.6), (72, -8.5)], 1.7, 0.6, (0.4, 0.1))
    for x, y, r in ((31, 6.5, 0.9), (34.5, 2.5, 0.7), (29, -3.8, 0.8), (37, 7.6, 0.5)):
        p.stroke([(x, y), (x + r, y - r * 1.4)], r * 1.6, 0.5, (0.6, 0.3))
    return p


if __name__ == '__main__':
    TO = sys.argv[2]
    raw = loose(next(iter(read(os.path.join(RAW, 'scene.gltf')).values())))
    turn = lambda a: np.stack([a[..., 2], a[..., 1], -a[..., 0]], -1)       # there the muzzle looks along +x
    raw.pos, raw.nor = turn(raw.pos), turn(raw.nor)
    raw = raw.pick(~np.isin(raw.part, FOLDED))
    # The middle of the trigger comes to (0, -0.019, -0.052), the muzzle to z -0.630.
    q = raw.pos[raw.part == TRIGGER].reshape(-1, 3)
    at, end = (q.min(0) + q.max(0)) / 2, raw.pos[..., 2].min()
    SCALE = (0.630 - 0.052) / (at[2] - end)
    side = raw.pos[raw.part == BARREL][..., 0]
    raw.pos = (raw.pos - np.array([(side.min() + side.max()) / 2, at[1], at[2]])) * SCALE + np.array([0, -0.019, -0.052])
    box = lambda *n: [raw.pos[np.isin(raw.part, n)].reshape(-1, 3).min(0).round(4).tolist(), raw.pos[np.isin(raw.part, n)].reshape(-1, 3).max(0).round(4).tolist()]
    print(f'  scale {SCALE:.4f}')
    for name, n in dict(barrel=[BARREL], grip=[GRIP], trigger=[TRIGGER], slide=[SLIDE], magazine=MAGAZINE, front=[FRONT], rear=SIGHTS).items():
        print(f'  {name}', *box(*n))
    s = raw.pos[raw.part == STOCK].reshape(-1, 3)
    s = s[np.abs(s[:, 2] + 0.330) < 0.06]
    print(f'  stock at the left palm: y {s[:, 1].min():.4f}, half as wide as {np.abs(s[:, 0]).max():.4f}. The hands want y -0.017, half 0.0188')

    pic = lambda name: picture(os.path.join(RAW, 'textures', f'Scene_-_Root_{name}.png'))
    p = Paint(pic('baseColor'), pic('normal'), pic('metallicRoughness'))
    # Behind the rear sight: a number of seven digits, maker, calibre and model in five lines, in all three pictures. The clean steel comes from another piece.
    p.wipe(*dots(1383, 751, 1430, 791), *dots(950, 1380))
    # On the grip a letter in a ring, in the normals and the roughness.
    p.wipe(*dots(1449, 109, 1474, 135), *dots(1400, 109))

    class All:
        on = np.ones((N, N), bool)
    pictures = p.pictures(All, 2048)
    slide, mag = np.array([0.02, 0.03, -0.07]), np.array([0, -0.05, -0.115])        # where docs/GUNS.md wants them, not where this model has them
    nodes = dict(body=(raw.pick(~np.isin(raw.part, (SLIDE, *MAGAZINE))), np.zeros(3)), bolt=(raw.pick(raw.part == SLIDE), slide), mag=(raw.pick(np.isin(raw.part, MAGAZINE)), mag))
    bore = box(BARREL)
    write(TO, 'carbine', nodes, dict(sight=(0, box(*SIGHTS)[1][1], box(*SIGHTS)[1][2]), muzzle=(0, (bore[0][1] + bore[1][1]) / 2, bore[0][2]), eject=(0.018, 0.034, -0.080)), pictures)
