import numpy as np

from building.materials import DARK, IRON
from building.things import prop
from mesh import Mat


def lamps(b, L):
    x, y, z = L["SIGNALS"]["tide"]["at"]
    with b.room("packing"):
        b.box(1.93, 2.0, y - 0.42, y - 0.06, z - 0.12, z + 0.12, IRON, faces="xXzZyY", density=30)
        for s in (-0.07, 0.07): b.beam((1.94, y - 0.36, z + s), (x, y - 0.19, z + s * 0.6), 0.03, 0.03, IRON, step=0.5)
        b.box(x - 0.12, x + 0.12, y - 0.2, y - 0.165, z - 0.12, z + 0.12, IRON, faces="xXzZyY", density=30)
        b.tube([(1.96, y - 0.06, z), (1.96, y + 0.2, z), (1.96, y + 0.3, z + 0.1), (1.96, y + 0.3, z + 2.6), (1.96, 5.4, z + 2.7)], 0.014, DARK, 5, step=0.6)
    for l in L["LAMPS"]:
        x, y, z = l["at"]
        glow = Mat("stained", l["color"], glow=1.0)
        yaw = np.arctan2(-l["dir"][0], -l["dir"][2])
        with b.room(l["zone"] if L["BUILDING"]["z0"] < z else "outside"):
            if l["kind"] == "pendant":
                top = 5.6 if l["zone"] == "packing" else 7.5
                prop(b, "pendant", x, y + 1.42, z, 0.4)
                b.tube([(x, y + 1.38, z), (x, top, z)], 0.008, DARK, 5, step=0.8)
                b.lump((x, y + 0.13, z), (0.11, 0.15, 0.11), glow, 10, 7, 0)
            elif l["kind"] == "tube":
                prop(b, "tube", x, y + 0.68, z, 0, scale=0.9)
                b.tube([(x - 0.46, y + 0.1, z), (x + 0.46, y + 0.1, z)], 0.02, glow, 8, step=0.3)
            elif l["kind"] in ("wall", "red"):
                f = np.array([-np.sin(yaw), -np.cos(yaw)])
                q = "red" if l["kind"] == "red" else "wall"
                k = 0.2 if l["kind"] == "wall" else 0.22
                prop(b, "wall", x - f[0] * k, y + 0.05, z - f[1] * k, yaw)
                b.lump((x - f[0] * (k - 0.085), y - 0.0, z - f[1] * (k - 0.085)), (0.1, 0.17, 0.1), glow, 10, 7, 0)
            elif l["kind"] == "flood":
                f = np.array([-np.sin(yaw), -np.cos(yaw)])
                wall = 5.0 - z if abs(f[1]) > 0.7 else 22.4 - x
                f = np.round(f)
                prop(b, "flood", x - f[0] * wall, y + 0.12, z - f[1] * wall, np.arctan2(-f[0], -f[1]), scale=1.25)
                b.lump((x - f[0] * (wall - 0.3), y - 0.12, z - f[1] * (wall - 0.3)), (0.3, 0.07, 0.3), glow, 12, 6, 0)
