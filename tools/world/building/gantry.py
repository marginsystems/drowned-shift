import numpy as np

from building.materials import DARK, FLOOR, PAINT, SHEET, THING, TREAD


def gantry(b, L):
    D = L["DECK"]
    def deck(x0, x1, z0, z1, edges):
        b.rect((x0, D, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), TREAD.but(wet=0.2), density=FLOOR)
        b.rect((x0, D - 0.12, z0), (x1 - x0, 0, 0), (0, 0, z1 - z0), DARK, density=10)
        for e in edges:
            y = D - 0.09
            if e == "z": b.ibeam((x0, y, z0 + 0.04), (x1, y, z0 + 0.04), 0.08, 0.18, DARK)
            if e == "Z": b.ibeam((x0, y, z1 - 0.04), (x1, y, z1 - 0.04), 0.08, 0.18, DARK)
            if e == "x": b.ibeam((x0 + 0.04, y, z0), (x0 + 0.04, y, z1), 0.08, 0.18, DARK)
            if e == "X": b.ibeam((x1 - 0.04, y, z0), (x1 - 0.04, y, z1), 0.08, 0.18, DARK)
        for x in np.arange(x0 + 0.9, x1 - 0.2, 1.4): b.beam((x, D - 0.16, z0), (x, D - 0.16, z1), 0.05, 0.08, DARK)
    with b.room("boiler"):
        deck(2.6, 22.4, 8.2, 10, "zZx"); deck(2.6, 4.6, 5.4, 8.2, "xX")
        for x in (5.5, 9.4, 12.2, 15.4, 18.8):
            for z in (8.17, 10.03): b.tube([(x, D - 0.18, z), (x, 7.4, z)], 0.014, DARK, 6, step=0.9)
        steps(b, L["STAIRS"]["boiler"], "z", D)
        s = L["STAIRS"]["boiler"]
        x = s["x0"]
        p = np.array([[(x, 0, 14.55), (x, 0.02, 14.55)], [(x, 0, 10), (x, 3.02, 10)]], float)
        b.grid(p[::-1], np.array([[(4.6, 0), (4.6, 3)], [(0, 0), (0, 0.02)]], float), SHEET, "map", THING, normal=np.broadcast_to((-1, 0, 0), (2, 2, 3)))
        b.grid(p + (0.01, 0, 0), np.array([[(0, 0), (0, 0.02)], [(4.6, 0), (4.6, 3)]], float), SHEET, "map", THING, normal=np.broadcast_to((1, 0, 0), (2, 2, 3)))
        b.rect((s["x1"], 0, 10), (s["x0"] - s["x1"], 0, 0), (0, 3.08, 0), SHEET, density=THING); b.rect((s["x0"], 0, 10.01), (s["x1"] - s["x0"], 0, 0), (0, 3.08, 0), SHEET, density=THING)
    with b.room("slipway"):
        deck(2.4, 6.2, 3.2, 5, "zX")
        steps(b, L["STAIRS"]["slipway"], "x", D)
        s = L["STAIRS"]["slipway"]
        z = s["z0"]
        p = np.array([[(10.75, 0, z), (10.75, 0.02, z)], [(6.2, 0, z), (6.2, 3.02, z)]], float)
        b.grid(p, np.array([[(4.6, 0), (4.6, 0.02)], [(0, 0), (0, 3)]], float), SHEET, "map", THING, normal=np.broadcast_to((0, 0, -1), (2, 2, 3)))
        b.grid(p[::-1] + (0, 0, 0.01), np.array([[(0, 0), (0, 3)], [(4.6, 0), (4.6, 0.02)]], float), SHEET, "map", THING, normal=np.broadcast_to((0, 0, 1), (2, 2, 3)))
        b.rect((s["x0"], 0, s["z0"]), (0, 0, s["z1"] - s["z0"]), (0, 3.08, 0), SHEET, density=THING); b.rect((s["x0"] + 0.01, 0, s["z1"]), (0, 0, s["z0"] - s["z1"]), (0, 3.08, 0), SHEET, density=THING)
        for x in (2.7, 6.1): b.ibeam((x, 0, 3.28), (x, D - 0.18, 3.28), 0.12, 0.12, DARK, up=(0, 0, 1))


def steps(b, s, axis, D):
    n = 16
    lo, hi = (s["z0"], s["z1"]) if axis == "z" else (s["x0"], s["x1"])
    run = (hi - lo) / n
    for i in range(n):
        y, a = D - D * (i + 0.5) / n, lo + run * i
        if axis == "z": b.box(s["x0"] + 0.03, s["x1"] - 0.03, y - 0.03, y + 0.005, a - 0.02, a + run + 0.02, TREAD, faces="YyZz", step=0.6)
        else: b.box(a - 0.02, a + run + 0.02, y - 0.03, y + 0.005, s["z0"] + 0.03, s["z1"] - 0.03, TREAD, faces="YyXx", step=0.6)
    for k in (0.02, None):
        if axis == "z":
            x = s["x0"] + 0.02 if k else s["x1"] - 0.02
            b.beam((x, D - 0.05, lo), (x, -0.05, hi), 0.03, 0.24, DARK, step=0.6)
        else:
            z = s["z0"] + 0.02 if k else s["z1"] - 0.02
            b.beam((lo, D - 0.05, z), (hi, -0.05, z), 0.03, 0.24, DARK, step=0.6)


def rails(b, L):
    for s in L["SOLIDS"]:
        if s["look"] != "rail": continue
        c = np.array(s["corners"], float)
        lo, hi = c.min(0), c.max(0)
        mid = (lo + hi) / 2
        zone = "boiler" if mid[2] > 5.3 else "slipway"
        with b.room(zone):
            size = hi - lo
            if size[0] < 0.07 and size[2] < 0.07:
                b.tube([(mid[0], lo[1], mid[2]), (mid[0], hi[1] + 0.01, mid[2])], 0.021, PAINT, 7, step=0.35)
                continue
            k = 0 if size[0] > size[2] else 2
            ends = [c[np.abs(c[:, k] - e) < 1e-6].mean(0) for e in (lo[k], hi[k])]
            thick = np.ptp(c[np.abs(c[:, k] - lo[k]) < 1e-6][:, 1])
            if thick > 0.1: b.beam(*ends, 0.008, thick, DARK, step=0.7)
            else: b.tube(ends, 0.022, PAINT, 8, step=0.5)
