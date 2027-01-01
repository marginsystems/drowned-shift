import math
import numpy as np
from measures import AY, AZ, cos, CX, pi, sin
from shapes import bolt, box, rod, screw, slab, spin, Tube, turn
from parts import GREEN, IRON, OIL, part


def gearbox():
    p = part('gearbox', (CX, AY, AZ)); paint = dict(kind='paint', tint=GREEN, rust=.16)
    p.add(turn('x', [(30, 17), (30, 26), (33, 28), (33, 54), (35, 56), (44, 56), (44, 17)]), n=26, **paint)
    p.add(turn('x', [(44, 0), (44, 70), (47, 73), (70, 82), (98, 86), (98, 98), (100, 100), (109, 100), (109, 0)]), n=28, **paint)
    p.add(turn('x', [(110, 0), (110, 100), (119, 100), (121, 98), (121, 86), (150, 82), (178, 56), (188, 50), (201, 50), (202, 40), (205, 36), (205, 11.6), (196, 11.6), (196, 0)]), n=28, **paint)
    for i in range(6):
        w = pi / 3 * i + .3; p.add(bolt(7, '-x', (33, 43 * cos(w), 43 * sin(w)), washer=False, roll=i * 17), 'steel', IRON)
    for i in range(8):
        w = 2 * pi * i / 8 + .2
        if abs(cos(w) + 1) > .25:
            p.add(bolt(7, '-x', (98, 92.5 * cos(w), 92.5 * sin(w)), washer=False, roll=i * 23), 'steel', IRON); p.add(bolt(7, '+x', (121, 92.5 * cos(w), 92.5 * sin(w)), washer=False, roll=i * 31), 'steel', IRON)
    for w in (35, 90, 145, 215, 325):
        a = math.radians(w)
        rib = slab('z', [(45, 58), (98, 80), (98, 95), (92, 95), (45, 71)], -3, 3, c=1); p.add(spin(rib, 'x', w), **paint)
        rib = slab('z', [(121, 80), (178, 48), (178, 58), (150, 88), (121, 95)], -3, 3, c=1); p.add(spin(rib, 'x', w), **paint)
    p.add(box(54, 172, -106, -40, -58, 58, 5), n=16, **paint)
    for s in (1, -1):
        a, b = sorted((s * 50, s * 100)); foot = box(56, 170, -112, -100, a, b, 1.5); p.add(foot, **paint)
        for x in (72, 154):
            p.add(bolt(11, '+y', (x, -100, s * 82), roll=x), 'steel', IRON)
            web = slab('x', [(-100, s * 57), (-100, s * 94), (-94, s * 94), (-62, s * 57)], x + 12, x + 18, c=0); p.add(web, **paint)
    pad = [box(62, 96, -20, 20, 74, 88, 2), box(60, 97, -22, 22, 88, 92, 1)]
    for s in pad:
        p.add(spin(s, 'x', -38), **paint)
    for x in (65, 92):
        for y in (-17, 17):
            p.add(spin(screw(3.4, '+z', (x, y, 92), roll=x + y * 3), 'x', -38), 'steel', IRON, n=8)
    p.add(turn('z', [(57, 9), (57, 15), (63, 15), (65, 13), (65, 9), (61, 8), (61, 0), (57, 0)], (134, -62)), 'brass', n=16)
    p.add(rod('z', 60, 62.2, 8.6, (134, -62)), 'plain', OIL, rough=.06, n=16)
    p.add(bolt(9, '+z', (78, -90, 58)), 'brass')
    p.add(rod('y', 82, 96, 7, (0, 134), c=1), 'brass', n=12); p.add(turn('y', [(96, 0), (96, 10), (104, 10), (108, 7), (108, 0)], (0, 134)), 'brass', n=12)
    for x in (72, 104.5 + 45):
        p.add(eye((x, 82, 0)), 'steel', IRON)
    return p


def eye(at, r=11, t=4.4, n=10):
    circle = [(0, 6 + r + t * .5 + r * cos(2 * pi * i / n), r * sin(2 * pi * i / n)) for i in range(n + 1)]
    t0 = Tube(circle, t, 5, ends=False); p, nn, f = t0.mesh; t0.mesh = (p + np.array(at), nn, f); t0.line = t0.line + np.array(at)
    return [t0, turn('y', [(at[1], 0), (at[1], 11), (at[1] + 4, 11), (at[1] + 8, 6), (at[1] + 8, 0)], (at[2], at[0]))]
