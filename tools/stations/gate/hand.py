from measures import cos, DY, DZ, pi, sin
from shapes import bolt, box, fuse, rod, slab, spin, turn
from parts import BRIGHT, GREEN, IRON, part, PLACES, RED

HAND = (-1620., DY, DZ)
CRANK = (-72., 34.)


def hand_box():
    p = part('hand-box', HAND, wall=True); PLACES['hand-box'] = HAND; paint = dict(kind='paint', tint=GREEN, rust=.24); (cy, cz) = CRANK
    p.add(slab('x', [(50, -46, 40), (50, 46, 40), (cy - 16, cz + 38, 30), (cy - 38, cz + 20, 24), (cy - 36, cz - 34, 24)], -72, -8, c=2.5), n=24, bevel=4, **paint)
    p.add(turn('x', [(14, 21), (14, 30), (12, 32), (-8, 34), (-8, 21)]), n=24, **paint)
    p.add(turn('x', [(-72, 0), (-72, 38), (-76, 36), (-76, 0)]), n=24, **paint)
    p.add(turn('x', [(-72, 0), (-72, 24), (-80, 20), (-80, 0)], CRANK), n=18, **paint)
    for i in range(6):
        w = pi / 3 * i; p.add(bolt(6, '-x', (-72, 43 * cos(w), 43 * sin(w)), washer=False, roll=i * 19), 'steel', IRON) if i not in (2, 3) else None
    p.add(bolt(8, '+z', (-40, -8, 48)), 'brass')
    p.add(fuse(box(-46, -38, -62, -26, -DZ + 7, -30), box(-70, -14, -84, -4, -DZ + .5, -DZ + 8)), **paint)
    for y in (-72, -16):
        p.add(bolt(11, '+z', (-26, y, -DZ + 8), stud=7, roll=y), 'steel', IRON)
    return p


def hand_wheel():
    at = (HAND[0] - 100, HAND[1] + CRANK[0], HAND[2] + CRANK[1]); p = part('hand-wheel', at); PLACES['hand-wheel'] = at; paint = dict(kind='paint', tint=RED, rust=.36)
    p.add(turn('x', [(-13, 58), (-13, 73), (-10, 75), (-4, 64), (4, 64), (10, 75), (13, 73), (13, 58)]), n=26, **paint)
    p.add(rod('x', -16, 16, 17, c=2), n=20, **paint)
    for i in range(5):
        p.add(spin(slab('x', [(14, -7), (59, -5), (59, 5), (14, 7)], -5, 5, c=1.5), 'x', 72 * i), **paint)
    for i in range(10):
        p.add(spin(slab('x', [(63, -3.5), (71, -2), (71, 2), (63, 3.5)], -8, 8), 'x', 36 * i), **paint)
    p.add(rod('x', -24, 19.5, 9, c=1), 'bright', BRIGHT, n=14); p.add(bolt(10, '-x', (-16, 0, 0)), 'steel', IRON)
    return p
