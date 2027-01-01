import numpy as np

from building.materials import WALL, WOOD


def holes(L, axis, mid):
    out = []
    i, j = (0, 2) if axis == "x" else (2, 0)
    for w in L["WINDOWS"]:
        if not w.get("open") and abs(w["at"][j] - mid) < 0.5 and (abs(np.sin(w["yaw"])) < 0.5) == (axis == "x"):
            out.append((w["at"][i] - w["width"] / 2, w["at"][i] + w["width"] / 2, L["WINDOW"]["sill"], L["WINDOW"]["top"], "window"))
    for d in L["DOORS"]:
        if d["axis"] == axis and abs(d["at"][j] - mid) < 0.5:
            out.append((d["at"][i] - d["w"] / 2, d["at"][i] + d["w"] / 2, d["at"][1], d["at"][1] + d["h"], "door"))
    for h in L["HIGH"]:
        if h["axis"] == axis and abs(h["wall"] - mid) < 0.5:
            out.append((h["at"] - h["w"] / 2, h["at"] + h["w"] / 2, h["y0"], h["y1"], "high"))
    if axis == "x" and abs(mid + 17.2) < 0.1:
        out.append((L["SLIP"]["x0"], L["SLIP"]["x1"], -3.2, L["SLIP"]["mouth"], "mouth"))
    return out


def face(b, L, axis, at, mid, side, a0, a1, bands, density=WALL):
    cut = [h for h in holes(L, axis, mid) if h[1] > a0 and h[0] < a1]
    aa = sorted({a0, a1, *(max(a0, min(a1, v)) for h in cut for v in h[:2])})
    for y0, y1, mat in bands:
        yy = sorted({y0, y1, *(max(y0, min(y1, v)) for h in cut for v in h[2:4])})
        for p, q in zip(aa, aa[1:]):
            run = None
            for r, s in zip(yy, yy[1:]):
                free = not any(h[0] < (p + q) / 2 < h[1] and h[2] < (r + s) / 2 < h[3] for h in cut)
                if free:
                    run = (run[0], s) if run else (r, s)
                if run and (not free or s == yy[-1]):
                    wall_rect(b, axis, at, side, p, q, run[0], run[1], mat, density)
                    run = None


def wall_rect(b, axis, at, side, a0, a1, y0, y1, mat, density=WALL, lit="map"):
    up, w = (0, y1 - y0, 0), a1 - a0
    if axis == "x":
        return b.rect((a0, y0, at), (w, 0, 0), up, mat, density=density, lit=lit) if side > 0 else b.rect((a1, y0, at), (-w, 0, 0), up, mat, density=density, lit=lit)
    return b.rect((at, y0, a1), (0, 0, -w), up, mat, density=density, lit=lit) if side > 0 else b.rect((at, y0, a0), (0, 0, w), up, mat, density=density, lit=lit)


def reveal(b, axis, hole, n0, n1, mat, density=WALL, sill=None):
    a0, a1, y0, y1 = hole[:4]
    d = n1 - n0
    if axis == "x":
        b.rect((a0, y0, n1), (0, 0, -d), (0, y1 - y0, 0), mat, density=density)
        b.rect((a1, y0, n0), (0, 0, d), (0, y1 - y0, 0), mat, density=density)
        b.rect((a0, y0, n1), (a1 - a0, 0, 0), (0, 0, -d), sill or mat, density=density)
        b.rect((a0, y1, n0), (a1 - a0, 0, 0), (0, 0, d), mat, density=density)
    else:
        b.rect((n0, y0, a0), (d, 0, 0), (0, y1 - y0, 0), mat, density=density)
        b.rect((n1, y0, a1), (-d, 0, 0), (0, y1 - y0, 0), mat, density=density)
        b.rect((n0, y0, a1), (d, 0, 0), (0, 0, a0 - a1), sill or mat, density=density)
        b.rect((n0, y1, a0), (d, 0, 0), (0, 0, a1 - a0), mat, density=density)


def across(axis, a, y, n):
    return (a, y, n) if axis == "x" else (n, y, a)


def trim(b, L, axis, at, mid, side, a0, a1, y, h, d, mat):
    cut = sorted((c[0] - 0.06, c[1] + 0.06) for c in holes(L, axis, mid) if c[2] < y + h / 2 and c[3] > y - h / 2)
    a = a0
    for p, q in [*cut, (a1, a1)]:
        if q <= a0 or p >= a1 + 1e-6: continue
        if p - a > 0.05:
            lo, hi = sorted((at, at + side * d))
            if axis == "x": b.box(a, p, y - h / 2, y + h / 2, lo, hi, mat, "yY" + ("Z" if side > 0 else "z"), step=0.8, along="x" if mat is WOOD else None)
            else: b.box(lo, hi, y - h / 2, y + h / 2, a, p, mat, "yY" + ("X" if side > 0 else "x"), step=0.8, along="z" if mat is WOOD else None)
        a = max(a, q)
