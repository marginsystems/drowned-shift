"""Gullscare's ventilated jacket and raised rib. The pieces are fixed to the gun body.
The slide travels 88 mm towards the receiver. Its fingers wrap the barrel, so only the
narrow rib passes above the slide. The wide jacket starts ahead of the resting fingers.
"""
import numpy as np
from metal import bar, finished, flat, join, oblong, rod, rounded, tall
from shop import Mesh, lathe

# Axis at the front of the tapered gun, measured on the original mesh.
AXIS = 0.0308


def steel(solid, soft=0.00042):
    """Cut the new pieces from the same weathered steel as the barrel. Project the
    three pairs of faces onto clean strips of its original base, normal and ORM
    maps. Keep the rubbed company lettering on the barrel alone."""
    m = finished(solid, soft, round_=False)
    side = np.argmax(np.abs(m.nor.mean(1)), axis=1)
    x, y, z = m.pos.transpose(2, 0, 1)
    v = np.where(side[:, None] == 2, 592 + (y - AXIS) * 1900, 907 + (z + 0.4) * 1340)
    u = np.where(side[:, None] == 0, 1277 + (y - AXIS) * 1570, 1281 + x * 1580)
    m.uv = np.stack([u, v], -1) / 1500
    return m


def jacket():
    # Folded shoulders and two rows of slots. The lower seam is open to the
    # original magazine bracket. Two saddles locate it on the tapered barrel.
    edge = [(0.008, 0.046), (0.014, 0.045), (0.0215, 0.0375), (0.0215, 0.026),
            (0.0155, 0.0165), (0.009, 0.0165), (0.009, 0.020), (0.014, 0.020),
            (0.0185, 0.027), (0.0185, 0.036), (0.012, 0.0425), (0.008, 0.043)]
    profile = edge + [(-x, y) for x, y in edge[::-1]]
    shell = bar(rounded(profile, 0.0012, 4), -0.613, -0.466)
    relief = [(-0.535, 0.010), (-0.508, 0.025), (-0.461, 0.025), (-0.461, 0.009)]
    join(shell, flat(rounded(relief, 0.0015), -0.026, 0.026))
    for z in [-0.494, -0.525, -0.556, -0.587]:
        join(shell, flat(oblong(0.010, 0.0036, 0.0034, 5, z, 0.032), -0.026, 0.026))
        for x in [-0.010, 0.010]:
            join(shell, tall(oblong(0.0034, 0.010, 0.0032, 5, x, z), 0.039, 0.052))
    parts = [steel(shell)]
    for z in [-0.474, -0.605]:
        near = z > -0.5
        brace = [(0.020, 0.0253)] if near else [(0.011, 0.019), (0.016, 0.021), (0.020, 0.027)]
        brace += [(0.020, 0.036), (0.013, 0.044)]
        saddle = bar(rounded(brace + [(-x, y) for x, y in brace[::-1]], 0.001), z - 0.004, z + 0.004)
        parts.append(steel(join(saddle, rod(0.01053, z - 0.006, z + 0.006, y=AXIS))))
        # Brass pins through both cheeks, sharing the cartridge head's brass.
        for side in [-1, 1]:
            pin = lathe([(0.0208, 0.003), (0.0218, 0.003), (0.0224, 0.0024),
                         (0.0226, 0)][::-1], 20, np.array([115, 815, 220, 834]) / 1500)
            for attr in (pin.pos, pin.nor):
                attr[..., [0, 2]] = attr[..., [2, 0]] * np.array([side, -side])
            parts.append(pin.move([0, 0.032, z]))
    # A stepped ferrule carries the bead. Open through the centre, with the
    # polished original bore and mouth still visible from the front.
    rim = [(-0.613, 0.01055), (-0.613, 0.0145), (-0.615, 0.0155), (-0.618, 0.0155),
           (-0.619, 0.0142), (-0.636, 0.0142), (-0.637, 0.015), (-0.641, 0.015),
           (-0.6428, 0.0138), (-0.6428, 0.01055), (-0.613, 0.01055)]
    parts.append(lathe(rim, 48, np.array([1220, 492, 1339, 560]) / 1500, (0, AXIS, 0)))
    # The lower edge bridges all three upgrade bands. Leave the bead proud of
    # the recessed sighting channel. Keep both sides clear of the fingertips.
    rib = [(0.0045, 0.0455), (0.0045, 0.0478), (0.003, 0.0478), (0.0023, 0.0469)]
    parts.append(steel(bar(rib + [(-x, y) for x, y in rib[::-1]], -0.613, -0.184), 0.00019))
    for z in [-0.194, -0.262, -0.310, -0.356, -0.402, -0.448]:
        parts.append(steel(flat(oblong(0.007, 0.0026, 0.0012, 3, z, 0.0433), -0.0036, 0.0036)))
    return Mesh.join(*parts)
