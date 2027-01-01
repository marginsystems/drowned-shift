import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
M = json.load(open(os.path.join(HERE, '../../../src/stations/machine.json')))
mm = lambda x: x * 1000
sin, cos, tan, pi = math.sin, math.cos, math.tan, math.pi

PITCH, ROLLER = mm(M['chain']['pitch']), mm(M['chain']['roller'])
BIG, SMALL = M['teeth']['big'], M['teeth']['small']
wheel = lambda teeth: PITCH / (2 * sin(pi / teeth))
CX, DY, DZ, DR, HALF = (mm(x) for x in (M['chain']['x'], M['drum']['y'], M['drum']['z'], M['drum']['r'], M['drum']['half']))
SLACK, LINKS, AZ = mm(M['chain']['slack']), M['chain']['links'], mm(M['motor']['z'])


def drive():
    R, r, dz, long, c = wheel(BIG), wheel(SMALL), AZ - DZ, LINKS * PITCH - SLACK, 500.
    for _ in range(60):
        a = math.asin((R - r) / c)
        c += (long - (2 * c * cos(a) + R * (pi + 2 * a) + r * (pi - 2 * a))) / 2
    y = DY - math.sqrt(c * c - dz * dz)
    return R, r, c, y, math.asin((R - r) / c), math.atan2(y - DY, dz)


BR, SR, CENTRES, AY, LEAN, DOWN = drive()


def roller(u, slack):
    straight = CENTRES * cos(LEAN)
    a1, a2 = DOWN + pi / 2 - LEAN, DOWN - pi / 2 + LEAN
    s1, w1, s2 = straight + slack, SR * (pi - 2 * LEAN), straight + SLACK - slack
    s = (u % LINKS) * PITCH

    def line(f, a, forth, loose):
        g, ny, nz = f if forth else 1 - f, sin(a), cos(a)
        by, bz, ey, ez = DY + BR * ny, DZ + BR * nz, AY + SR * ny, AZ + SR * nz
        bow = math.sqrt(3 * loose * straight / 8) * 4 * g * (1 - g) * (.72 + .56 * g)
        return by + (ey - by) * g + ny * bow, bz + (ez - bz) * g + nz * bow
    if s < s1:
        return line(s / s1, a1, True, slack)
    s -= s1
    if s < w1:
        return AY + SR * sin(a1 - s / SR), AZ + SR * cos(a1 - s / SR)
    s -= w1
    if s < s2:
        return line(s / s2, a2, False, SLACK - slack)
    s -= s2
    return DY + BR * sin(a2 - s / BR), DZ + BR * cos(a2 - s / BR)
