from build123d import GeomType
from measures import cos, CX, DR, DY, DZ, HALF, pi, sin
from shapes import bolt, cut, fuse, put, rod, screw, slab, turn
from parts import BRIGHT, DARK, GREEN, IRON, part


def drum():
    p = part('drum', (0, DY, DZ))
    tube = turn('x', [(-HALF, 40), (-HALF, DR - 1.5), (-HALF + 1.5, DR), (HALF - 1.5, DR), (HALF, DR - 1.5), (HALF, 40)])
    p.add(tube, 'steel', IRON, n=36, drop=lambda f: abs(f.center().X) < HALF - 30 and f.geom_type == GeomType.CYLINDER and f.radius < 50)
    for s in (1, -1):
        a, b, c = s * HALF, s * (HALF + 9), s * (HALF + 24)
        p.add(turn('x', [(a, 0), (a, 58), (b, 58), (b, 30), (c, 27), (c, 0)]), 'steel', DARK, n=24)
        for i in range(4):
            w = pi / 2 * i + .3; p.add(bolt(8, '+x' if s > 0 else '-x', (b, 46 * cos(w), 46 * sin(w)), washer=False), 'steel', IRON)
    p.add(rod('x', HALF, CX + 40, 20, c=2), 'bright', BRIGHT, n=24)
    p.add(rod('x', -1620, -HALF, 20, c=2), 'bright', BRIGHT, n=24)
    for s in (1, -1):
        a = s * 1532; p.add(rod('x', min(a, a + s * 10), max(a, a + s * 10), 30, c=1.5), 'steel', DARK, n=20)
    strip = slab('x', [(-34, DR - 9), (-34, DR + 1.5), (-30, DR + 5), (-6, DR + 5), (2, 75), (2, 72), (-6, DR - 3)], -1440, 1440)
    p.add(strip, 'steel', IRON)
    for x in (-1420, -1330, 1330, 1420):
        p.add(screw(7, (0, -.16, 1), (x, -19, DR + 4.6), roll=x, h=4), 'steel', DARK, n=10)


def cheek():
    p = part('cheek', (1550, DY, DZ), wall=True); W = -DZ
    plate = slab('x', [(-150, W + 1, 4), (-150, W + 70, 20), (-66, 74, 52), (66, 74, 52), (130, W + 70, 20), (130, W + 1, 4)], -5, 5, c=1.2, holes=[(0, 0, 24)])
    rim = lambda f: ('paint', GREEN, .78, None) if 2 * f.area / sum(e.length for e in f.edges()) < 11 else None
    p.add(plate, 'paint', GREEN, rust=.34, n=24, faces=rim)
    iron = slab('x', [(-156, W + .5), (-156, W + 8), (136, W + 8), (136, W + .5)], 5, 76, c=1)
    leg = slab('x', [(-156, W + .5), (-156, W + 72), (136, W + 72), (136, W + .5)], 5, 13, c=1)
    p.add(fuse(iron, leg), 'paint', GREEN, rust=.42, faces=rim)
    for y in (-128, -50, 30, 108):
        p.add(bolt(14, '+z', (52, y, W + 8), stud=9, roll=y), 'steel', IRON)
    for y in (-110, -10, 90):
        p.add(bolt(12, '+x', (13, y, W + 46), roll=y), 'steel', IRON); p.add(bolt(12, '-x', (-5, y, W + 46), washer=False, stud=5, roll=y), 'steel', IRON)
    flange = slab('x', [(-52, -52, 13), (52, -52, 13), (52, 52, 13), (-52, 52, 13)], 5, 17, c=1.5)
    p.add(flange, 'paint', GREEN, rust=.22, n=20, solid=cut(flange, rod('x', 0, 20, 27)))
    p.add(turn('x', [(17, 28), (17, 44), (20, 41), (32, 37), (35, 34), (35, 28)]), 'paint', GREEN, rust=.2, n=24)
    p.add(turn('x', [(20, 21.5), (20, 29), (33.5, 29), (33.5, 25), (38, 25), (38, 21.5)]), 'steel', DARK, n=20, drop=lambda f: f.center().X < 21)
    for u in (-38, 38):
        for v in (-38, 38):
            p.add(bolt(11, '+x', (17, u, v), roll=u + v), 'steel', IRON); p.add(bolt(11, '-x', (-5, u, v), washer=False, stud=4, roll=u), 'steel', IRON)
    p.add(put(turn('z', [(0, 0), (0, 5), (5, 5), (5, 3), (9, 3), (10, 4.2), (13, 2.6), (13, 0)]), (0, .55, 1), (25, 18, 33)), 'brass', n=10)
    return p
