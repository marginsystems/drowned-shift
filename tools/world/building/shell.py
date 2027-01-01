import numpy as np

from building.floors import floor, worn
from building.materials import CEILING, CONCRETE, DARK, FLOOR, ICE_FLOOR, INSULATED, IRON, PAINT, PLANKS, PLASTER, RIME, ROOF, ROPE, SHEET, SLIME, SOOT, STAINED, STEEL, TILE, TILE_FLOOR, TREAD, WALL, WOOD, YARD
from building.walls import across, face, holes, reveal, trim
from building.windows import high_window, window


def shell(b, L):
    P = lambda top, low=TILE, high=PLASTER, h=2.2: [(0, h, low), (h, top, high)]
    with b.room("packing"):
        bands = P(5.6)
        face(b, L, "x", -17, -17.2, 1, -22, 2, bands); face(b, L, "z", -22, -22.2, 1, -17, 1, bands)
        face(b, L, "x", 1, 1.2, -1, -22, 2, bands); face(b, L, "z", 2, 2.2, -1, -17, 1, bands)
        floor(b, -22, 2, -17, 1, TILE_FLOOR, worn(L, "packing"))
        b.rect((-22, 5.6, -17), (24, 0, 0), (0, 0, 18), ROOF, density=CEILING)
        for h in holes(L, "x", -17.2):
            if h[1] < 2 and h[4] == "window": window(b, L, "x", -17.2, 1, h)
            if h[1] < 2 and h[4] == "high": high_window(b, L, "x", -17.2, 1, h)
        for axis, at, side, a0, a1, mid in (("x", -17, 1, -22, 2, -17.2), ("z", -22, 1, -17, 1, -22.2), ("x", 1, -1, -22, 2, 1.2), ("z", 2, -1, -17, 1, 2.2)):
            trim(b, L, axis, at, mid, side, a0, a1, 2.2, 0.05, 0.03, DARK)
            trim(b, L, axis, at, mid, side, a0, a1, 0.05, 0.1, 0.02, DARK)
    with b.room("cold"):
        bands = [(0, 3.4, INSULATED)]
        face(b, L, "x", 1.4, 1.2, 1, -22, -4, bands); face(b, L, "z", -22, -22.2, 1, 1.4, 17.4, bands)
        face(b, L, "x", 17.4, 17.6, -1, -22, -4, bands); face(b, L, "z", -4, -3.8, -1, 1.4, 17.4, bands)
        floor(b, -22, -4, 1.4, 17.4, ICE_FLOOR, worn(L, "cold"))
        b.rect((-22, 3.4, 1.4), (18, 0, 0), (0, 0, 16), RIME, density=CEILING)
        for axis, mid, inner in (("z", -22.2, 1), ("x", 17.6, -1)):
            for h in holes(L, axis, mid):
                if h[4] == "window" and (axis == "z" or h[0] < -4): window(b, L, axis, mid, inner, h)
        for axis, at, side, a0, a1, mid in (("x", 1.4, 1, -22, -4, 1.2), ("z", -22, 1, 1.4, 17.4, -22.2), ("x", 17.4, -1, -22, -4, 17.6), ("z", -4, -1, 1.4, 17.4, -3.8)):
            for y in (0.12, 1.15):
                trim(b, L, axis, at, mid, side, a0, a1, y, 0.09, 0.03, WOOD)
    with b.room("boiler"):
        bands = [(0, 7.5, SOOT)]
        face(b, L, "z", -3.6, -3.8, 1, 1.4, 17.4, bands); face(b, L, "x", 1.4, 1.2, 1, -3.6, 2, bands)
        face(b, L, "z", 2, 2.2, -1, 1.4, 5.4, bands); face(b, L, "x", 5.4, 5.2, 1, 2, 22.4, bands)
        face(b, L, "z", 22.4, 22.6, -1, 5.4, 17.4, bands); face(b, L, "x", 17.4, 17.6, -1, -3.6, 22.4, bands)
        floor(b, -3.6, 22.4, 5.4, 17.4, CONCRETE, worn(L, "boiler")); b.rect((-3.6, 0, 5.4), (5.6, 0, 0), (0, 0, -4), CONCRETE, density=FLOOR)
        b.rect((-3.6, 7.5, 5.4), (26, 0, 0), (0, 0, 12), ROOF, density=CEILING); b.rect((-3.6, 7.5, 1.4), (5.6, 0, 0), (0, 0, 4), ROOF, density=CEILING)
        for h in holes(L, "x", 17.6):
            if h[0] > -4 and h[4] == "window": window(b, L, "x", 17.6, -1, h)
            if h[0] > -4 and h[4] == "high": high_window(b, L, "x", 17.6, -1, h)
    with b.room("slipway"):
        bands = [(0, 1.2, STAINED), (1.2, 7.5, SHEET)]
        face(b, L, "z", 2.4, 2.2, 1, -17, 5, bands); face(b, L, "x", 5, 5.2, -1, 2.4, 22.4, bands)
        face(b, L, "z", 22.4, 22.6, -1, -17, 5, bands); face(b, L, "x", -17, -17.2, 1, 2.4, 22.4, bands)
        S = L["SLIP"]
        floor(b, 2.4, 22.4, -5, 5, YARD, worn(L, "slipway"))
        for x0, x1 in ((2.4, S["x0"]), (S["x1"], 22.4)):
            b.rect((x0, 0, -5), (x1 - x0, 0, 0), (0, 0, -12), PLANKS, density=FLOOR)
        drop = 3.2 / 19
        b.rect((S["x0"], 0, -5), (7, 0, 0), (0, -12 * drop, -12), SLIME, density=FLOOR)
        for x, s in ((S["x0"], 1), (S["x1"], -1)):
            p = np.array([[(x, -0.02, -5), (x, 0, -5)], [(x, -12 * drop - 0.02, -17), (x, 0, -17)]], float)
            uv = np.array([[(0, 0), (0, 0.02)], [(12, 0), (12, 2.04)]], float)
            if s < 0: p, uv = p[::-1], uv[::-1]
            b.grid(p, uv, SLIME, "map", FLOOR * 0.6, normal=np.broadcast_to((s, 0, 0), (2, 2, 3)))
        b.rect((2.4, 7.5, -17), (20, 0, 0), (0, 0, 22), ROOF, density=CEILING)
        for axis, mid, inner in (("z", 22.6, -1), ("x", -17.2, 1)):
            for h in holes(L, axis, mid):
                if axis == "x" and h[0] < 2: continue
                if h[4] == "window": window(b, L, axis, mid, inner, h)
                if h[4] == "high": high_window(b, L, axis, mid, inner, h)
                if h[4] == "mouth": reveal(b, axis, (h[0], h[1], -2.03, h[3]), mid - 0.2, mid + 0.2, STAINED, 12)
        for axis, at, side, a0, a1, mid in (("z", 2.4, 1, -17, 5, 2.2), ("x", 5, -1, 2.4, 22.4, 5.2), ("z", 22.4, -1, -17, 5, 22.6), ("x", -17, 1, 2.4, 22.4, -17.2)):
            trim(b, L, axis, at, mid, side, a0, a1, 1.2, 0.08, 0.05, STAINED)
            for y in (2.9, 4.45): trim(b, L, axis, at, mid, side, a0, a1, y, 0.12, 0.08, DARK)


def doors(b, L):
    for d in L["DOORS"]:
        axis, mid = d["axis"], d["at"][2 if d["axis"] == "x" else 0]
        a, y0 = d["at"][0 if axis == "x" else 2], d["at"][1]
        w, h = d["w"], d["h"]
        hole = (a - w / 2, a + w / 2, y0, y0 + h)
        zones = {"freezer-door": ("packing", "cold"), "dock-shutter": ("packing", "slipway"), "boiler-shutter": ("cold", "boiler"), "net-gate": ("slipway", "boiler")}[d["id"]]
        for zone, side in zip(zones, (-1, 1)):
            with b.room(zone):
                lo, hi = sorted((mid, mid + side * 0.2))
                reveal(b, axis, hole, lo, hi, DARK if d["id"] != "freezer-door" else STEEL, 16, sill=TREAD)
                e = mid + side * 0.22
                for p, q in (((hole[0] - 0.06, y0), (hole[0] - 0.06, y0 + h + 0.12)), ((hole[1] + 0.06, y0), (hole[1] + 0.06, y0 + h + 0.12)), ((hole[0] - 0.12, y0 + h + 0.06), (hole[1] + 0.12, y0 + h + 0.06))):
                    b.beam(across(axis, *p, e), across(axis, *q, e), 0.12 if axis == "x" else 0.05, 0.05 if p[1] != q[1] and axis == "x" else 0.12, IRON, up=(0, 0, 1) if p[1] != q[1] else (0, 1, 0), step=0.6)
        with b.room("door:" + d["id"]):
            x = lambda p, q, r, s, n0, n1, mat, **k: b.box(p, q, r, s, mid + n0, mid + n1, mat, **k) if axis == "x" else b.box(mid + n0, mid + n1, r, s, p, q, mat, **k)
            p, q = hole[:2]
            big = "zZ" if axis == "x" else "xX"
            if d["id"] == "freezer-door":
                x(p, q, 0.01, h, -0.08, 0.08, INSULATED.but(tint=(0.37, 0.38, 0.35), frost=0.35), faces=big, lit="map", density=WALL)
                x(p, q, 0.01, 0.4, -0.09, 0.09, TREAD, faces=big + "Y", step=0.6)
                for y in (0.75, 1.9): x(p, q, y, y + 0.09, -0.1, 0.1, DARK, faces=big + "yY")
                for n in (-0.12, 0.12):
                    x(q - 0.3, q - 0.22, 0.95, 1.55, *sorted((n, n * 1.35)), IRON)
                    b.tube([(q - 0.26, 1.02, mid + n), (q - 0.26, 1.02, mid + n * 1.55), (q - 0.26, 1.48, mid + n * 1.55), (q - 0.26, 1.48, mid + n)], 0.016, STEEL, 6)
            elif d["id"] in ("dock-shutter", "boiler-shutter"):
                m = (SHEET if d["id"] == "dock-shutter" else PAINT).but(rough=0.9)
                n = round(h / 0.1)
                for side in (-1, 1):
                    y = np.linspace(0.02, h, n * 2 + 1)
                    bow = mid + side * (0.02 + 0.022 * (np.arange(n * 2 + 1) % 2))
                    a_ = np.linspace(p, q, 5) if side < 0 else np.linspace(q, p, 5)
                    pts = np.stack(np.broadcast_arrays(bow[None, :], y[None, :], a_[:, None]), -1)
                    uv = np.stack(np.broadcast_arrays(a_[:, None], y[None, :]), -1)
                    b.grid(pts, uv, m, "map", WALL)
                x(p, q, 0.0, 0.1, -0.05, 0.05, IRON, faces=big + "Yy")
                x((p + q) / 2 - 0.12, (p + q) / 2 + 0.12, 0.1, 0.14, -0.09, 0.09, IRON)
            else:
                for r, s in (((p + 0.03, y0 + 0.04), (p + 0.03, y0 + h - 0.03)), ((q - 0.03, y0 + 0.04), (q - 0.03, y0 + h - 0.03)), ((p, y0 + 0.07), (q, y0 + 0.07)), ((p, y0 + h - 0.05), (q, y0 + h - 0.05)), ((p, y0 + 1.1), (q, y0 + 1.1))):
                    b.tube([(*r, mid), (*s, mid)], 0.028, IRON, 8)
                k = 0.17
                for sgn in (1, -1):
                    for t in np.arange(-h, w + h, k):
                        s0, s1 = max(0, -t), min(h - 0.1, w - t)
                        if s1 - s0 < 0.05: continue
                        f = lambda s: (p + t + s, y0 + 0.05 + (s if sgn > 0 else h - 0.1 - s), mid + 0.004 * sgn)
                        b.tube([f(s0), f(s1)], 0.007, ROPE, 4, step=0.8)
