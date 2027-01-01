from measures import M, mm
from shapes import bend, bolt, box, cut, fuse, rod, screw, slab, soft, Tube, turn
from parts import BLACK, BRIGHT, DARK, GREY, IRON, MOVES, part, PLACES, YELLOW, ZINC
from motor import gland
from frame import channel

BAR_H, SEAL, BAR_W, GZ, GAP, DEEP, OPEN_W = (mm(x) for x in (M['bar']['h'], M['bar']['seal'], M['bar']['w'], M['guide']['z'], M['guide']['gap'], M['guide']['deep'], M['opening']['w']))
PIN_X, PIN_Y, PIN_R, WHEEL_R, LEVER = 1395., 62., 7., 9., 55.
FRONT = GZ + GAP / 2 + 7
PIVOT = (PIN_X + LEVER, mm(M['run']['limit']) + PIN_Y + PIN_R + WHEEL_R, FRONT + 51)


def bar():
    p = part('bar', (0, 0, GZ)); L, paint = 1382, dict(kind='paint', tint=YELLOW, rust=.2)
    seal = cut(slab('x', [(SEAL, -19), (SEAL, 19), (0, 19, 15), (0, -19, 15)], -L + 4, L - 4), slab('x', [(SEAL - 4, -15), (SEAL - 4, 15), (4, 15, 11), (4, -15, 11)], -L, L))
    p.add(seal, 'plain', BLACK, rough=.62, n=20)
    e = BAR_W / 2 - 6
    p.add(box(-e, e, 34, BAR_H - 6.8, -2.5, 2.5, .8), 'steel', IRON)
    p.add(turn('x', [(-e, 5.9), (-e, 7.4), (e, 7.4), (e, 5.9)], (BAR_H, 0), start=52, sweep=256), 'steel', ZINC, n=18)
    p.add(slab('x', [(SEAL, 2.6), (SEAL, 44), (SEAL + 6, 44, 2), (SEAL + 6, 8.5, 5), (84, 8.5, 2), (84, 2.6)], -L, L, c=.8), n=12, **paint)
    p.add(slab('x', [(SEAL, -2.6), (SEAL, -31), (SEAL + 6, -31, 2), (SEAL + 6, -8.5, 5), (84, -8.5, 2), (84, -2.6)], -L, L, c=.8), n=12, **paint)
    for i in range(12):
        x = -1250 + i * 2500 / 11
        if abs(abs(x) - 620) > 90:
            p.add(bolt(9, '+z', (x, 66, 8.5), roll=i * 37), 'steel', IRON)
            if i % 2:
                p.add(bolt(9, '-z', (x, 66, -8.5), washer=False, roll=i * 53), 'steel', IRON)
    for s in (1, -1):
        a, b = sorted((s * (L + 4), s * BAR_W / 2)); p.add(box(a, b, 34, 94, -12, 12, 3), 'steel', DARK, bevel=3.4)
    for x in (-620, 620):
        p.add(Tube(bend([(x - 70, 54, 8), (x - 70, 54, 48), (x + 70, 54, 48), (x + 70, 54, 8)], 16), 7.5, 8, ends=False, solid=True), 'steel', DARK)
        for s in (-70, 70):
            p.add(rod('z', 8.4, 13, 15, (x + s, 54), c=1), 'steel', DARK, n=14)
    f = FRONT - GZ + 5
    lug = fuse(box(1336, 1386, PIN_Y - 13, PIN_Y + 13, 8.4, 14), box(1380, 1386, PIN_Y - 13, PIN_Y + 13, 8.4, f + 6), box(1380, 1404, PIN_Y - 9, PIN_Y + 9, f, f + 6))
    p.add(soft(lug, .8), **paint)
    for x in (1347, 1367):
        p.add(bolt(6, '+z', (x, PIN_Y, 14), washer=False, roll=x), 'steel', IRON)
    p.add(rod('z', f + 5.5, PIVOT[2] - GZ + 1.2, PIN_R, (PIN_X, PIN_Y), c=1), 'bright', BRIGHT, n=14)
    return p


def guide():
    p = part('guide', (OPEN_W / 2, 0, 0), wall=True); zinc = dict(kind='steel', tint=ZINC); g, y1 = GAP / 2, mm(M['guide']['y'])
    a, b = GZ - g - 7, GZ + g + 7
    p.add(channel('y', 0, y1 - 60, a, b, .5, DEEP + 4, '-v', t=4, c=.8), **zinc)
    for z0, z1 in ((a + 4, GZ - g), (GZ + g, b - 4)):
        p.add(box(2.5, 28, 4, y1 - 62, z0, z1, .6), 'plain', BLACK, rough=.7)
    y0 = y1 - 60
    p.add(slab('x', [(y0, b - 4), (y0, b), (y1 - 20, b + 11), (y1 - 14, b + 15), (y1 - 14, b + 10), (y1 - 20, b + 7)], 8, DEEP + 4), **zinc)
    p.add(slab('x', [(y0, a), (y0, a + 4), (y1 - 2, a - 9), (y1 - 2, a - 13)], .5, DEEP + 4), **zinc)
    p.add(slab('x', [(y0, a), (y0, b), (y1 - 20, b + 11), (y1 - 2, a + 30), (y1 - 2, a - 13)], DEEP, DEEP + 4), **zinc)
    x = DEEP + 4.2
    p.add(slab('y', [(45.6, x), (45.6, x + 54), (51, x + 54), (51, x + 9, 4), (55, x + 5, 0), (b - 3, x + 5), (b - 3, x)], 0, y1 - 24, c=.8), n=12, kind='steel', tint=IRON)
    for i in range(6):
        y = 130 + 505 * i; p.add(bolt(12, '+z', (x + 32, y, 51), stud=8, roll=y), 'steel', DARK)
    for i in range(5):
        y = 380 + 505 * i; p.add(Tube([(x + 1.5, y - 22, b - 3), (x + 2, y - 14, b - 1.6), (x + 2, y + 14, b - 1.6), (x + 1.5, y + 22, b - 3)], [1.4, 3.2, 3.2, 1.4], 6), 'steel', DARK)
    return p


def limit_body():
    p = part('limit-body', PIVOT); paint = dict(kind='paint', tint=GREY, rust=.22); PLACES['limit-body'] = PLACES['limit-lever'] = PIVOT
    p.add(box(-46, 34, -82, 30, -50.5, -45, 1), **paint)
    p.add(box(-27, 27, -72, 24, -45, -14, 3.5), bevel=4, **paint); p.add(box(-29, 29, -74, 26, -14, -9.5, 1.5), **paint)
    for x in (-23, 23):
        for y in (-68, 20):
            p.add(screw(3.6, '+z', (x, y, -9.5), roll=x + y, h=2.4), 'steel', IRON, n=8)
    p.add(rod('z', -9.5, -6.5, 10, c=1), n=14, **paint)
    for x, y in ((-38, -60), (-38, 16)):
        p.add(bolt(6, '+z', (x, y, -45), roll=x + y), 'steel', IRON)
    gland(p, '-y', (0, -72, -29), 9); PLACES['limit-cable'] = (PIVOT[0], PIVOT[1] - 102, PIVOT[2] - 29)
    return p


def limit_lever():
    p = part('limit-lever', PIVOT)
    p.add(slab('z', [(9, -9, 8.9), (9, 9, 8.9), (-LEVER - 6, 7, 6.9), (-LEVER - 6, -7, 6.9)], 1.6, 5, c=.6), 'steel', ZINC, n=14)
    p.add(rod('z', -6, 1.6, 6, c=.4), 'bright', BRIGHT, n=12); p.add(bolt(6, '+z', (0, 0, 5)), 'steel', IRON)
    p.add(turn('z', [(-6, 0), (-6, WHEEL_R - 1.5), (-4.5, WHEEL_R), (0, WHEEL_R), (1.2, WHEEL_R - 1), (1.2, 0)], (-LEVER, 0)), 'brass', n=18)
    p.add(rod('z', 5, 6.6, 3.4, (-LEVER, 0), c=.6), 'bright', BRIGHT, n=10); p.add(rod('z', -7.2, -6, 3.4, (-LEVER, 0), c=.5), 'bright', BRIGHT, n=10)
    MOVES['limit-lever'] = {'arm': LEVER / 1000, 'gap': (WHEEL_R + PIN_R) / 1000, 'pin': [PIN_X / 1000, PIN_Y / 1000]}
    return p
