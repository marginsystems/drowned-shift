import math
from build123d import GeomType
from measures import AY, AZ, cos, mm, pi, sin
from shapes import bolt, box, coil, cut, fuse, put, rod, screw, slab, soft, turn
from parts import BLACK, BRIGHT, DARK, GREY, IRON, LINING, MOVES, part, PLACES, SLATE

ARM_Y, ARM_Z, SHOE = -85., 50., 60.25
OPENS, LIFTS = .020, mm(.012)
ROLL_Y, ROLL_Z, ROLL_R, REST = 198., -14., 8., .3
WEDGE = OPENS * ROLL_Y / LIFTS


def brake_drum():
    p = part('brake-drum', (1930, AY, AZ))
    p.add(turn('x', [(-22.5, 52), (-22.5, 59), (-21.5, 60), (21.5, 60), (22.5, 59), (22.5, 52), (4, 51), (4, 24), (-4, 24), (-4, 51)]), 'steel', IRON, n=30, faces=lambda f: ('bright', BRIGHT, None, None) if f.geom_type == GeomType.CYLINDER and f.radius > 59.5 else None)
    p.add(rod('x', -61, 76, 11, c=1), 'bright', BRIGHT, n=16)
    p.add(turn('x', [(-46, 0), (-46, 20), (-44, 22), (-4, 26), (4, 26), (22, 22), (22, 0)]), 'steel', DARK, n=20)
    p.add(bolt(7, '+y', (-34, 21, 0), washer=False), 'steel', IRON)
    p.add(turn('x', [(26, 0), (26, 38), (27, 39), (35, 39), (36, 38), (36, 0)]), 'steel', IRON, n=24); p.add(turn('x', [(46, 0), (46, 38), (47, 39), (55, 39), (56, 38), (60, 22), (67, 21), (67, 0)]), 'steel', IRON, n=24)
    p.add(turn('x', [(36, 0), (36, 37), (46, 37), (46, 0)]), 'plain', BLACK, rough=.75, n=20)
    for i in range(4):
        w = pi / 2 * i + .4
        p.add(bolt(7, '-x', (26, 30 * cos(w), 30 * sin(w)), washer=False, roll=40 * i), 'steel', DARK); p.add(bolt(7, '+x', (56.5, 30 * cos(w), 30 * sin(w)), washer=False, roll=70 * i), 'steel', DARK)
        p.add(rod('x', -6, -3.9, 9, (38 * cos(w), 38 * sin(w))), 'steel', DARK, n=12)
    return p


def brake_arm():
    p = part('brake-arm', (1930, AY + ARM_Y, AZ + ARM_Z)); paint = dict(kind='paint', tint=GREY, rust=.3); P = lambda y: y - ARM_Y; Z = lambda z: z - ARM_Z
    side = [(-11, -11, 10.9), (-11, 11, 10.9), (20, 22, 20), (P(-28), Z(94), 20), (P(60), Z(94), 24), (P(86), Z(94), 10), (P(125), Z(46), 8), (P(121), Z(28), 7.5), (P(105), Z(28), 7.5), (P(78), Z(72), 10), (P(-28), Z(76), 20), (12, 2, 6)]
    for s in (1, -1):
        a, b = sorted((s * 11, s * 17)); p.add(slab('x', side, a, b, c=.8), n=18, solid=slab('x', side, a, b, holes=[(0, 0, 5.4)]), **paint)
    at = (P(0), Z(0))
    p.add(turn('x', [(-20, SHOE), (-20, SHOE + 6), (20, SHOE + 6), (20, SHOE)], at, start=50, sweep=65), 'plain', LINING, rough=.9, n=40)
    p.add(turn('x', [(-20, SHOE + 6), (-20, SHOE + 12), (20, SHOE + 12), (20, SHOE + 6)], at, start=52, sweep=61), n=40, **paint)
    p.add(slab('x', [(P(-22), Z(68)), (P(-12), Z(90)), (P(12), Z(90)), (P(34), Z(68))], -10, 10, c=1), **paint)
    p.add(rod('x', -21, 21, 5.5, (P(0), Z(84)), c=.8), 'bright', BRIGHT, n=12)
    p.add(rod('x', -10.9, 10.9, 9, bore=5.4), n=14, **paint)
    p.add(rod('x', -10, 10, ROLL_R, (ROLL_Y, ROLL_Z), c=.8), 'bright', BRIGHT, n=14); p.add(rod('x', -20.5, 20.5, 4, (ROLL_Y, ROLL_Z), c=.6), 'steel', IRON, n=10)
    p.add(cut(box(-20, 20, P(74), P(98), Z(94), Z(99), 1), rod('z', Z(80), Z(120), 7.5, (0, P(88)))), 'steel', IRON)
    p.add(coil('z', Z(99), Z(133), 11, 2.1, 5, (0, P(88)), steps=8, sides=4), 'steel', DARK)
    MOVES['brake-arm'] = {'turn': OPENS, 'axis': [1, 0, 0]}
    return p


def brake_coil():
    p = part('brake-coil', (1930, AY, AZ)); paint = dict(kind='paint', tint=GREY, rust=.25)
    p.add(box(-34, 34, -112, -105, -160, 100, 1.2), **paint)
    for z in (50, -50):
        for s in (1, -1):
            a, b = sorted((s * 18, s * 25)); p.add(slab('x', [(-105, z - 17), (-85, z - 12, 11), (-73.5, z, 5), (-85, z + 12, 11), (-105, z + 17)], a, b, c=.8), n=16, **paint)
        p.add(rod('x', -29, 29, 5, (-85, z), c=.8), 'bright', BRIGHT, n=12)
    for x in (-26, 26):
        for z in (-140, 90):
            p.add(bolt(9, '+y', (x, -105, z), roll=x), 'steel', IRON)
    post = box(-30, 30, -106, 150, -158, -150); arm = cut(box(-30, 30, 142, 150, -158, 46), rod('y', 130, 160, 15.5))
    p.add(soft(fuse(post, arm), 1.2), n=16, **paint)
    for x in (-27, 21):
        p.add(slab('x', [(80, -150.5), (142.5, -150.5), (142.5, -60)], x, x + 6, c=.8), **paint); p.add(slab('x', [(-105.5, -150.5), (-60, -150.5), (-105.5, -112)], x, x + 6, c=.8), **paint)
    frame = cut(box(-44, 44, 150, 226, -24, 24), box(-32, 32, 164, 212, -30, 30), rod('y', 140, 240, 15))
    p.add(soft(frame, 1.2, lambda e: e.geom_type == GeomType.LINE), 'steel', DARK, n=16)
    p.add(turn('y', [(165, 0), (165, 29), (168, 30), (208, 30), (211, 29), (211, 0)]), 'plain', (.050, .026, .015), rough=.5, n=20, solid=rod('y', 165, 211, 30, bore=15))
    p.add(rod('y', 164, 166, 31.5), 'plain', SLATE, rough=.6, n=20, solid=rod('y', 164, 166, 31.5, bore=15)); p.add(rod('y', 210, 212, 31.5), 'plain', SLATE, rough=.6, n=20, solid=rod('y', 210, 212, 31.5, bore=15))
    p.add(box(-20, 20, 172, 196, 28, 34, 1.2), 'plain', SLATE, rough=.5)
    for x in (-11, 11):
        p.add(screw(5, '+z', (x, 184, 34), roll=x * 5), 'brass', n=10)
    p.add(coil('y', 226, 250, 9, 1.6, 4, steps=8, sides=4), 'steel', IRON)
    for x in (-37, 37):
        for y in (158, 218):
            p.add(bolt(6, '+z', (x, y, 24), washer=False, roll=x + y), 'steel', IRON)
    p.add(rod('z', -146, 146, 5, (0, 88), c=1), 'bright', (.7, .68, .64), n=10)
    for s in (1, -1):
        to = '+z' if s > 0 else '-z'; p.add(put(turn('z', [(0, 0), (0, 14), (3, 15), (5, 15), (5, 0)]), to, (0, 88, s * 128.5)), 'steel', DARK, n=16); p.add(bolt(10, to, (0, 88, s * 133.5), washer=False), 'steel', IRON)
    PLACES['coil-cable'] = (1930, AY + 184, AZ + 38)
    return p


def brake_core():
    y = ARM_Y + ROLL_Y; p = part('brake-core', (1930, AY + y, AZ)); PLACES['brake-core'] = (1930, AY + y, AZ)
    a = math.atan(WEDGE); w = ROLL_Z + ARM_Z - (ROLL_R + REST) / cos(a); at = lambda h: w - h * WEDGE
    p.add(slab('x', [(-17, -at(-17)), (-17, at(-17)), (12, at(12)), (12, -at(12))], -9, 9, c=1), 'steel', IRON)
    p.add(rod('y', 12, 88, 13, c=1.5), 'bright', BRIGHT, n=18); p.add(rod('y', 88, 150, 4), 'bright', BRIGHT, n=10)
    p.add(rod('y', 138, 141, 12, c=.6), 'steel', IRON, n=14); p.add(bolt(8, '+y', (0, 141, 0), washer=False), 'steel', IRON)
    MOVES['brake-core'] = {'move': [0, LIFTS / 1000, 0]}
    return p
