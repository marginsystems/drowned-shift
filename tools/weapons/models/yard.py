"""Gullscare's two barrels, swinging fore-end, standing breech and top lever.
All dimensions are in the game's gun frame, in metres. Each assembly is a
single mesh on the original PBR atlas. See gullscare.py for the walnut.
"""
import json
from pathlib import Path
import re
import numpy as np
from metal import bar, finished, flat, join, laid, oblong, rod, rounded, tall
from shop import Mesh, lathe


# Read the same numeric literals as the animation and muzzle effects.
source = (Path(__file__).resolve().parents[3] / 'src/weapons/gullscare.ts').read_text()
numbers = source.split('export const TWIN = {')[1].split('}')[0].strip().rstrip(',')
TWIN = json.loads('{' + re.sub(r'(\w+)\s*:', r'"\1":', numbers) + '}')
AXIS, BACK, TIP = TWIN['axis'], TWIN['breech'], TWIN['muzzleZ']
HALF = TWIN['half']
SILVER = np.array([367, 878, 398, 896]) / 1500  # the brushed metal of the primer
BRASS = np.array([115, 815, 220, 834]) / 1500


def steel(solid, soft=0.00042, brass=False):
    """Weathered steel. Project the three pairs of faces onto clean strips
    of the original maps, away from the lettering. The yellow metal shares
    the sheet with the shell heads."""
    m = finished(solid, soft, round_=False)
    side = np.argmax(np.abs(m.nor.mean(1)), axis=1)
    x, y, z = m.pos.transpose(2, 0, 1)
    u = np.where(side[:, None] == 0, y - AXIS, x)
    v = np.where(side[:, None] == 2, y - AXIS, z + 0.4)
    if brass:
        m.uv = np.stack([156 + u * 2200, 824 + v * 50], -1) / 1500
    else:
        m.uv = np.stack([1280 + u * 1280, 798 + v * 790], -1) / 1500
    return m


def tubes(x):
    """Concentric lands. The full-depth bore passes through separate chamfers
    at each end. The brass rim sits in the wider counterbore at the back."""
    def ring(points, rect):
        return lathe(points, 48, np.array(rect) / 1500, (x, AXIS, 0), start=-np.pi / 2)
    outer = [(BACK, 0.0124), (BACK - 0.0005, 0.01275), (-0.216, 0.01275),
             (-0.225, 0.01247), (-0.295, 0.0114), (-0.604, 0.0114),
             (-0.633, 0.0116), (-0.636, 0.0123), (TIP + 0.001, 0.0123)]
    crown = [outer[-1], (TIP, 0.0117), (TIP, 0.00989), (TIP + 0.0006, 0.00942)]
    bore = [crown[-1], (-0.243, 0.00942), (-0.217, 0.01055), (BACK - 0.0025, 0.01055)]
    lip = [bore[-1], (BACK - 0.002, 0.0114), (BACK - 0.00045, 0.0114),
           (BACK, 0.0118), outer[0]]
    steel_map = (1219, 1381, 1341, 498) if x < 0 else (1342, 1154, 1218, 496)
    return [ring(outer, steel_map), ring(crown, SILVER * 1500),
            ring(bore, (1350, 1374, 1452, 498)), ring(lip, SILVER * 1500)]


def standing():
    """Wide shoulders taper into the standing breech. Two narrow cheeks
    either side of the hinge leave the swinging lug free to turn."""
    z = TWIN['hinge'][2]
    pieces = [steel(bar(oblong(0.0272, 0.0165, 0.012, z=0.0287), BACK + 0.00085, -0.123), 0.00075),
              steel(flat(rounded([(BACK + 0.001, 0.014), (-0.122, 0.020), (-0.122, -0.015),
                                  (-0.177, -0.014), (-0.186, -0.008), (-0.186, 0.011),
                                  (BACK + 0.001, 0.011)], 0.002), -0.0175, 0.0175))]
    for side in [-1, 1]:
        cheek = rounded([(-0.128, -0.015), (z, -0.010), (z - 0.010, -0.007),
                         (z - 0.010, 0.010), (-0.128, 0.012)], 0.007)
        pieces.append(steel(flat(cheek, *sorted([side * 0.010, side * 0.018])), 0.00085))
        pin = lathe([(0.0193, 0), (0.0193, 0.0039), (0.0188, 0.0043), (0.0188, 0.0048),
                     (0.0193, 0.005), (0.0185, 0.0063), (0.0175, 0.0063)],
                    28, BRASS)
        for v in pin.pos, pin.nor:
            v[..., [0, 2]] = v[..., [2, 0]] * np.array([side, -side])
        pieces.append(pin.move(TWIN['hinge']))
        pieces.append(steel(flat(oblong(0.0033, 0.00062, 0.0005, x=z),
                                 *sorted([side * 0.01915, side * 0.0194])), 0.0001))
        # Two concentric striker bushes face the primers in the closed gun.
        bush = [(BACK + 0.001, 0.0104), (BACK + 0.00048, 0.0102), (BACK + 0.00048, 0.0096),
                (BACK + 0.00062, 0.0094), (BACK + 0.00062, 0.003), (BACK + 0.00035, 0.0027),
                (BACK + 0.00035, 0.0016), (BACK + 0.001, 0.00135)]
        pieces.append(lathe(bush, 32, SILVER, (HALF * side, AXIS, 0)))
    return pieces


def block():
    """The two bores pass through the solid shoulders. A separate brass
    crescent hugs the edge below each chamber, clear of its rim rebate."""
    shoulders = bar(oblong(0.0274, 0.0153, 0.0124, z=AXIS), BACK - 0.012, BACK - 0.00024)
    pieces = []
    for side in (-1, 1):
        x = side * HALF
        join(shoulders, rod(0.01268, BACK - 0.015, BACK + 0.002, n=48, x=x, y=AXIS))
        angles = np.linspace(-2.63, -0.53, 24)
        arc = np.c_[np.cos(angles), np.sin(angles)]
        extractor = np.concatenate([arc * 0.01185, arc[::-1] * 0.01396]) + [x, AXIS]
        pieces.append(steel(bar(extractor, BACK - 0.00075, BACK + 0.00008), 0.00014, brass=True))
        stud = [(BACK + 0.00020, 0), (BACK + 0.00020, 0.00072), (BACK, 0.0008)]
        pieces.append(lathe(stud, 16, SILVER, (x, AXIS - 0.013, 0)))
    pieces.append(steel(shoulders, 0.00032))
    return pieces


def top_lever():
    x, y, z = TWIN['lever']
    lever = rounded([(-0.006, z), (0.006, z), (0.0041, -0.011), (0.008, -0.001),
                     (0.008, 0.010), (0.004, 0.016), (-0.004, 0.016),
                     (-0.008, 0.010), (-0.008, -0.001), (-0.0041, -0.011)], 0.003)
    axle = laid(lathe([(y + 0.0055, 0), (y + 0.0055, 0.0048), (y + 0.005, 0.0053),
                       (y + 0.005, 0.0058), (y + 0.0055, 0.0062), (y + 0.0055, 0.0068),
                       (y + 0.005, 0.008), (y - 0.004, 0.008)], 36, BRASS), 'y').move([x, 0, z])
    slot = oblong(0.00072, 0.0042, 0.00065) @ np.array([[0.8, 0.6], [-0.6, 0.8]]) + [x, z]
    # A forked brass inlay and raised chevrons under the thumb.
    inlay = [(0, z + 0.001), (0.0016, z + 0.015), (0.00066, -0.012), (0.0038, -0.006),
             (0, -0.008), (-0.0038, -0.006), (-0.00066, -0.012), (-0.0016, z + 0.015)]
    parts = [steel(tall(lever, y, y + 0.0047), 0.0008), axle,
             steel(tall(slot, y + 0.0053, y + 0.00564), 0.0001),
             steel(tall(inlay, y + 0.0043, y + 0.00484), 0.00008, brass=True)]
    ridge = np.array([(-0.006, 0.001), (0, -0.001), (0.006, 0.001),
                      (0.006, 0.0023), (0, 0.0003), (-0.006, 0.0023)])
    for offset in np.linspace(-0.003, 0.009, 5):
        parts.append(steel(tall(ridge + [0, offset], y + 0.0043, y + 0.00535), 0.00021))
    return Mesh.join(*parts)


def twin(receiver, stock, walnut, bead):
    # Shorten the salvaged receiver in front of the trigger; lower the tang
    # beneath the top lever without shifting the grip or the guard.
    p = receiver.pos
    p[..., 2] -= np.minimum(0, p[..., 2] + 0.040) * 0.386
    p[..., 1] -= np.maximum(0, p[..., 1] - 0.032) * np.clip((p[..., 2] + 0.103) * 13, 0, 0.36)
    walnut.pos[..., 1] -= np.maximum(0, walnut.pos[..., 1] - 0.017) * 0.72
    z = TWIN['hinge'][2]
    lug = rounded([(z - 0.011, 0.018), (z - 0.010, -0.009), (z + 0.010, -0.009),
                   (z + 0.012, 0.016), (-0.135, 0.014), (-0.135, 0.018)], 0.006)
    # Centre web, recessed sight rib, cap the old magazine well in the walnut.
    rib = [(0.0015, 0.035), (0.0015, 0.038), (0.0045, 0.038), (0.0045, 0.0478), (0.003, 0.0478), (0.0023, 0.0469)]
    rib = rib + [(-x, y) for x, y in rib[::-1]]
    carrier = [*tubes(-HALF), *tubes(HALF), *block(), walnut, bead,
               steel(bar(rib, TIP + 0.003, BACK - 0.003), 0.00021),
               steel(bar(oblong(0.002, 0.006, 0.001, z=AXIS), TIP + 0.002, BACK - 0.003)),
               steel(flat(lug, -0.0095, 0.0095)),
               steel(bar(oblong(0.0158, 0.0033, 0.0016, z=0.01645), -0.449, BACK - 0.003)),
               steel(rod(0.014, -0.451, -0.289, 40, y=0))]
    return dict(body=(Mesh.join(receiver, stock, *standing()), np.zeros(3)),
                pump=(Mesh.join(*carrier), TWIN['hinge']), lever=(top_lever(), TWIN['lever']))
