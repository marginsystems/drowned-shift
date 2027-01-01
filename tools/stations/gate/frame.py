from measures import AY, AZ
from shapes import bolt, slab
from parts import IRON, part, RED


def channel(axis, a0, a1, u0, u1, v0, v1, opens, t=5, c=1.):
    pts = [(0, 0), (1, 0), (1, 1), (0, 1)]; w, h = u1 - u0, v1 - v0
    if opens[1] == 'v':
        o = [(0, 0), (w, 0), (w, h), (w - t, h), (w - t, t), (t, t), (t, h), (0, h)]
        if opens[0] == '-':
            o = [(x, h - y) for x, y in o]
    else:
        o = [(0, 0), (w, 0), (w, t), (t, t), (t, h - t), (w, h - t), (w, h), (0, h)]
        if opens[0] == '-':
            o = [(w - x, y) for x, y in o]
    return slab(axis, [(u0 + x, v0 + y) for x, y in o], a0, a1, c=c)


def bracket():
    p = part('bracket', (1930, AY, AZ), wall=True); W, paint = -AZ, dict(kind='paint', tint=RED, rust=.34)
    p.add(channel('x', -232, 292, -162, -112, 62, 102, '-v'), **paint); p.add(channel('x', -232, 292, -162, -112, -102, -62, '+v'), **paint)
    for x in (-196, 236):
        p.add(channel('z', W + .5, 104, x - 20, x + 20, -212, -162.2, '-v'), **paint)
        p.add(channel('y', -430, -150, W + .5, W + 34, x - 32, x + 32, '+u'), **paint)
        p.add(slab('x', [(-418, W + 34), (-392, W + 34), (-211, 40), (-211, 74)], x - 4, x + 4, c=1), **paint)
        p.add(slab('x', [(-424, W + 28), (-418, W + 28), (-211, 74), (-211, 82)], x - 19, x + 19, c=1), **paint)
        for s in (1, -1):
            p.add(slab('x', [(-162, s * 60), (-162, s * 34), (-116, s * 60)], x - 3, x + 3), **paint) if s < 0 else None
        for y in (-400, -262):
            p.add(bolt(13, '+z', (x, y, W + 5.5), stud=9, roll=y), 'steel', IRON)
    p.add(channel('x', -164.5, 204.5, -330, -290, W + .5, W + 26, '+v', t=4), **paint)
    return p
