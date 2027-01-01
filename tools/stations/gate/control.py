import math
import numpy as np
from measures import cos, sin
from shapes import bend, bolt, box, cut, rod, screw, slab, soft, spin, Tube, turn
from parts import BLACK, BRIGHT, CREAM, DARK, GREEN, IRON, MOVES, part, PLACES, SLATE
from motor import gland

INSIDE = 9.
SITS = (6., -8., INSIDE)
DOOR = 105.


def control_box():
    p = part('box', (0, 0, 0), wall=True); W, H, D = 130., 190., 150.; paint = dict(kind='paint', tint=GREEN, rust=.24); inner = dict(kind='paint', tint=(.42, .42, .36), rust=.1)
    shell = cut(box(-W, W, -H, H, .4, D), box(-W + 2.5, W - 2.5, -H + 2.5, H - 2.5, 3, D - 2.5), box(-W + 13, W - 13, -H + 13, H - 13, D - 10, D + 10))
    p.add(soft(shell, .8), **paint)
    p.add(slab('x', [(H, .4), (H + 6, .4), (H + 3.5, D + 22), (H - 9, D + 25), (H - 9, D + 22.5), (H, D + 20)], -W - 7, W + 7, c=.6), **paint)
    for x in (-95, 95):
        for s in (1, -1):
            a, b = sorted((s * (H - 2), s * (H + 26))); p.add(slab('z', [(x - 14, a, 0 if s > 0 else 9), (x + 14, a, 0 if s > 0 else 9), (x + 14, b, 9 if s > 0 else 0), (x - 14, b, 9 if s > 0 else 0)], .4, 4.4), **paint); p.add(bolt(9, '+z', (x, s * (H + 16), 4.4), roll=x + s), 'steel', IRON)
    p.add(box(-114, 114, -172, 172, 5, INSIDE, .8), **inner)
    for x in (-104, 104):
        for y in (-162, 162):
            p.add(screw(5, '+z', (x, y, INSIDE), roll=x + y), 'steel', IRON, n=10)
    p.add(box(-100, -22, 82, 160, INSIDE, 44, 2), 'plain', SLATE, rough=.55); p.add(rod('z', 44, 52, 24, (-61, 121), c=2), 'plain', SLATE, rough=.5, n=20); p.add(soft(slab('z', [(-67, 98, 4), (-55, 98, 4), (-55, 144, 4), (-67, 144, 4)], 52, 74), 2), 'plain', (.30, .022, .014), rough=.42, n=12)
    for i in range(3):
        x = 12 + 34 * i
        p.add(box(x - 14, x + 14, 82, 160, INSIDE, 30, 2.5), 'plain', CREAM, rough=.22); p.add(turn('z', [(30, 0), (30, 12.5), (35, 12), (35, 10), (50, 10), (53, 7), (53, 0)], (x, 121)), 'plain', CREAM, rough=.2, n=12)
        for y in (90, 152):
            p.add(screw(5, '+z', (x, y, 30), roll=x + y), 'brass', n=8)
    p.add(box(-100, 100, -156, -126, INSIDE, 24, 1.5), 'plain', SLATE, rough=.5)
    for i in range(10):
        x = -88 + 176 / 9 * i; p.add(box(x - 6, x + 6, -153, -129, 24, 28), 'brass')
        p.add(screw(4, '+z', (x, -146, 28), roll=i * 41, h=2.6, slot=False), 'brass')
    hinge = (W + 1, 0, D + 1); swing = lambda s: spin(s, 'y', DOOR, hinge)

    def swung(q):
        x, z, w = q[0] - hinge[0], q[2] - hinge[2], math.radians(DOOR); return hinge[0] + x * cos(w) + z * sin(w), q[1], hinge[2] - x * sin(w) + z * cos(w)
    tray = cut(box(-W, W, -H + 4, H - 4, D + 1, D + 19), box(-W + 2.5, W - 2.5, -H + 6.5, H - 6.5, D, D + 16.5))
    p.add(swing(soft(tray, .8)), **paint)
    seal = cut(box(-W + 3, W - 3, -H + 7, H - 7, D + 12, D + 16.5), box(-W + 14, W - 14, -H + 18, H - 18, D, D + 30)); p.add(swing(seal), 'plain', BLACK, rough=.8)
    out, back = D + 19, D + 16.5
    for i, (x, tint) in enumerate(((-62, (.02, .11, .035)), (0, (.018, .018, .018)), (62, (.26, .016, .010)))):
        p.add(swing(rod('z', out, out + 5, 17, (x, 0), c=1.5, bore=11)), 'bright', BRIGHT, n=14); p.add(swing(turn('z', [(out, 0), (out, 12), (out + 8, 12), (out + 10, 10), (out + 10, 0)], (x, 0))), 'plain', tint, rough=.35, n=14)
        p.add(swing(box(x - 15, x + 15, -17, 17, back - 38, back, 1.5)), 'plain', SLATE, rough=.55)
        for y in (-10, 10):
            p.add(swing(screw(4, '-z', (x, y, back - 38), roll=y * 3 + i * 30)), 'brass', n=8)
    for name, x, tint in (('box-lamp-left', -38, (.20, .012, .008)), ('box-lamp-right', 38, (.012, .10, .03))):
        p.add(swing(turn('z', [(out, 11), (out, 18), (out + 3, 18), (out + 9, 15), (out + 9, 11)], (x, 92))), 'bright', BRIGHT, n=14); p.add(swing(turn('z', [(out, 0), (out, 12), (out + 9, 12), (out + 14, 10), (out + 17, 5.5), (out + 18, 0)], (x, 92))), 'plain', tint, rough=.12, n=12)
        p.add(swing(rod('z', back - 30, back, 13, (x, 92), c=1)), 'plain', SLATE, rough=.55, n=10); PLACES[name] = swung((x, 92, out + 12))
    p.add(swing(rod('z', out, out + 4, 11, (-W + 24, 0), c=.8)), 'bright', BRIGHT, n=16); p.add(swing(box(-W + 21, -W + 27, -18, 18, out + 4, out + 14, 1.5)), 'bright', BRIGHT)
    p.add(swing(box(-W - 6, -W + 26, -5, 5, back - 6, back - 2.5, .6)), 'bright', BRIGHT)
    for y in (-130, 130):
        p.add(rod('y', y - 24, y + 24, 5.5, (D + 1, W + 1), c=.8), 'steel', IRON, n=12)
    for name, to, at in (('box-cable-top', '+y', (-61, H + 3, 60)), ('box-cable-left', '-y', (-55, -H, 70)), ('box-cable-right', '-y', (25, -H, 70))):
        gland(p, to, at); s = 1 if to == '+y' else -1; PLACES[name] = (at[0], at[1] + s * 30, at[2])
    for a, b, tint, sag in wires():
        q = lambda e: np.array(e, float); m0, m1 = q(a) + (0, 0, 12), q(b) + (0, 0, 12)
        mid, down = (m0[1] + m1[1]) / 2 + sag, np.sign(m1[1] - m0[1]) * 12
        way = [a, m0, (m0[0], mid, 26), (m1[0], mid, 26), m1, b] if abs(m0[0] - m1[0]) > 24 else [a, m0 + (0, down, -14), m1 + (0, -down, -14), b]
        p.add(Tube(bend(way, 9, 2 if len(way) < 5 else 1), 1.9, 4, ends=False), 'plain', tint, rough=.55)
    PLACES['contactor'] = SITS
    return p


def wires():
    red, black, white = (.22, .015, .01), (.02, .02, .02), (.34, .32, .25)
    X = lambda i: -88 + 176 / 9 * i
    return [((-85, 84, 30), (X(0), -132, 28), black, 0), ((-74, 84, 30), (X(1), -132, 28), red, 6), ((12, 90, 32), (SITS[0] - 44, SITS[1] + 52, 24), red, 0), ((46, 90, 32), (SITS[0], SITS[1] + 52, 24), black, 3), ((80, 90, 32), (SITS[0] + 44, SITS[1] + 52, 24), white, 6),
            ((SITS[0] - 44, SITS[1] - 58, 24), (X(3), -132, 28), red, 0), ((SITS[0] + 34, SITS[1] - 58, 24), (X(6), -132, 28), black, 4), ((SITS[0] + 58, SITS[1] - 58, 24), (X(8), -132, 28), white, 8)]


POLES = (-44, 0, 44)
CLOSES = 6.


def contactor():
    p = part('contactor', SITS)
    p.add(box(-74, 74, -64, 60, 0, 10, 1.5), 'plain', SLATE, rough=.5)
    for x in (-67, 67):
        for y in (-57, 53):
            p.add(screw(5, '+z', (x, y, 10), roll=x * y), 'steel', IRON, n=10)
    p.add(cut(box(-34, 34, -60, -14, 10, 44, 1.2), box(-24, 24, -70, 0, 18, 60)), 'steel', DARK); p.add(box(-10, 10, -47, -27, 10, 44, .8), 'bright', BRIGHT)
    p.add(rod('z', 19, 40, 20, (0, -37), c=2, bore=10), 'plain', (.13, .035, .015), rough=.45, n=20)
    for x in POLES:
        for y0, y1, t in ((25, 56, 1), (-9, 3, 0)):
            p.add(box(x - 9, x + 9, y0, y1, 10, 14), 'brass'); p.add(box(x - 7, x + 7, y0 + 1, y0 + 9, 14, 40), 'brass'); p.add(box(x - 6, x + 6, y0 + 2, y0 + 8, 40, 43), 'bright', BRIGHT)
            if t:
                p.add(screw(5.5, '+z', (x, 48, 14), roll=x), 'brass', n=10)
    for x in (-66, -22, 22, 66):
        p.add(slab('z', [(x - 1.5, 23), (x + 1.5, 23), (x + 1.5, 59), (x - 1.5, 59)], 10, 72), 'plain', CREAM, rough=.8)
    return p


def contactor_bridge():
    p = part('contactor-bridge', SITS)
    z = 43 + CLOSES
    p.add(box(-60, 60, 8, 20, z + 6, z + 18, 1.5), 'plain', SLATE, rough=.45)
    for x in POLES:
        p.add(box(x - 6, x + 6, -8, 36, z + 3, z + 6, .7), 'brass')
        for y in (-3, 30):
            p.add(box(x - 5, x + 5, y - 3, y + 3, z, z + 3.2), 'bright', BRIGHT)
        p.add(screw(5, '+z', (x, 14, z + 18), roll=x * 3), 'brass', n=10)
    p.add(box(-7, 7, -30, 14, z + 8, z + 15, 1), 'plain', SLATE, rough=.45); p.add(box(-33, 33, -58, -16, 44 + CLOSES, z + 8, 1), 'steel', DARK); p.add(bolt(7, '+z', (0, -37, z + 8)), 'steel', IRON)
    MOVES['contactor-bridge'] = {'move': [0, 0, -CLOSES / 1000]}
    return p
