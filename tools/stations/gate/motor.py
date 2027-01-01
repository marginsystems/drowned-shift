import math
from build123d import GeomType
from measures import AY, AZ, cos, pi, sin
from shapes import bolt, box, cut, hexagon, put, rod, screw, slab, spin, turn
from parts import BLACK, DARK, GREEN, IRON, part, PLACES
from gearbox import eye


def motor():
    p = part('motor', (2000, AY, AZ)); paint = dict(kind='paint', tint=GREEN, rust=.14)
    p.add(turn('x', [(0, 12.5), (0, 31), (9, 31), (12, 62), (18, 78), (26, 93), (34, 93), (34, 12.5)]), n=30, **paint)
    p.add(turn('x', [(34, 0), (34, 82), (218, 82), (218, 0)]), n=32, **paint)
    p.add(turn('x', [(218, 0), (218, 93), (226, 93), (228, 91), (240, 84), (240, 0)]), n=32, **paint)
    for i in range(32):
        w = 360 / 32 * (i + .5)
        if abs(w - 90) < 26 or abs(w - 180) < 12:
            continue
        fin = slab('x', [(80, -2.2), (94, -1.2), (94, 1.2), (80, 2.2)], 34, 218); p.add(spin(fin, 'x', w), bevel=2.6, **paint)
    for i in range(4):
        w = pi / 4 + pi / 2 * i; p.add(bolt(7, '-x', (22, 82 * cos(w), 82 * sin(w)), washer=False), 'steel', IRON)
    for s in (1, -1):
        a, b = sorted((s * 48, s * 98)); foot = box(40, 210, -112, -101, a, b, 1.5); p.add(foot, **paint)
        for x in (62, 188):
            p.add(bolt(11, '+y', (x, -101, s * 84), roll=x), 'steel', IRON)
        for x in (78, 172):
            p.add(slab('x', [(-102, s * 50), (-102, s * 94), (-60, s * 62), (-60, s * 50)], x - 4, x + 4), **paint)
    p.add(box(70, 172, -34, 34, 70, 86, 1.5), **paint)
    p.add(box(66, 176, -44, 44, 86, 128, 3), n=16, **paint); p.add(box(64, 178, -46, 46, 129, 136, 2), **paint)
    for x in (71, 171):
        for y in (-39, 39):
            p.add(screw(4, '+z', (x, y, 136), roll=x + y), 'steel', IRON, n=10)
    gland(p, '-y', (121, -44, 108)); PLACES['motor-cable'] = (2121, AY - 76, AZ + 108)
    p.add(eye((126, 88, 0)), 'steel', IRON)
    p.add(turn('x', [(236, 90), (236, 92.5), (312, 92.5), (318, 89), (320, 84), (320, 80), (316, 80)]), n=32, **paint)
    slots = []
    for r0, r1, k in ((25, 34, 4), (42, 52, 5), (60, 71, 6)):
        for i in range(k):
            gap = math.degrees(7 / r0); slots.append(turn('x', [(310, r0), (310, r1), (330, r1), (330, r0)], start=360 / k * i + gap / 2, sweep=360 / k - gap))
    p.add(cut(rod('x', 317.2, 319.6, 82), *slots), n=20, drop=lambda f: f.geom_type == GeomType.PLANE and f.normal_at(f.center()).X < -.9 or f.geom_type == GeomType.CYLINDER and f.radius > 81, **paint)
    p.add(rod('x', 314, 321, 14.2, c=1), **paint)
    for w in (30, 150, 270):
        a = math.radians(w); p.add(screw(4, (0, cos(a), sin(a)), (243, 92 * cos(a), 92 * sin(a))), 'steel', IRON, n=8)
    return p


def gland(p, to, at, r=11):
    p.add(put(slab('z', hexagon(r * 1.15), 0, 7, c=.8), to, at), 'brass')
    p.add(put(turn('z', [(7, 0), (7, r), (19, r), (24, r * .72), (24, 0)]), to, at), 'brass', n=10)
    p.add(put(turn('z', [(24, 0), (24, r * .62), (31, r * .5), (31, 0)]), to, at), 'plain', BLACK, rough=.6, n=8)


def fan():
    p = part('fan', (2284, AY, AZ)); PLACES['fan'] = (2284, AY, AZ)
    p.add(rod('x', -14, 14, 20), 'paint', DARK, rust=.3, n=14); p.add(rod('x', -14, -11.5, 77), 'paint', DARK, rust=.3, n=20)
    for i in range(6):
        p.add(spin(slab('x', [(18, -1.3), (78, -1.3), (78, 1.3), (18, 1.3)], -12, 16), 'x', 60 * i), 'paint', DARK, rust=.3)
    return p
