import math
import numpy as np
from build123d import Axis, Location, Plane
from nanocct.BRepExtrema import BRepExtrema_DistShapeShape
from measures import BIG, CX, DY, DZ, LINKS, M, mm, PITCH, roller, SLACK, SMALL
from shapes import box, rod
from parts import PARTS
from brake import ARM_Z, LIFTS, OPENS
from bar import LEVER, OPEN_W, PIN_R, PIN_Y, PIVOT, WHEEL_R
from control import CLOSES


def bounds(solids):
    out = []
    for s in solids:
        b = s.bounding_box(); out.append((tuple(b.min), tuple(b.max)))
    return np.array(out, float).reshape(-1, 2, 3)


def gap(A, B, stop=1e9):
    a, b, best = bounds(A), bounds(B), stop
    far = np.linalg.norm(np.maximum(0, np.maximum(a[:, None, 0] - b[None, :, 1], b[None, :, 0] - a[:, None, 1])), axis=2)
    for k in np.argsort(far, axis=None):
        i, j = np.unravel_index(k, far.shape)
        if far[i, j] >= best:
            break
        best = min(best, BRepExtrema_DistShapeShape(A[i].wrapped, B[j].wrapped).Value())
    return best


def lever_angle(lift):
    up, reach = lift + PIN_Y - PIVOT[1], WHEEL_R + PIN_R; far = math.hypot(up, LEVER)
    if up <= -reach or up > 0 and far >= LEVER + reach:
        return 0.
    return math.atan2(up, LEVER) + math.acos(min(1, (far * far + LEVER * LEVER - reach * reach) / (2 * LEVER * far)))


def check():
    rows, P = [], {k: v.placed() for k, v in PARTS.items()}

    def row(what, value, least, most=None):
        rows.append((what, value, least, most, value >= least - 1e-6 and (most is None or value <= most + 1e-6)))

    def least(what, moving, still, want):
        got = {}
        for pose, solids in moving.items():
            for name, others in still.items():
                got[f'{what}{pose and " " + pose} - {name}'] = gap(solids, others)
        k = min(got, key=got.get); row(k, got[k], want)
    x0, x1, z1, top = OPEN_W / 2, OPEN_W / 2 + 120, 45, 2920
    frame = [box(x0, x1, 0, top, 0, z1), box(-x1, -x0, 0, top, 0, z1), box(-x0, x0, mm(M['opening']['h']), top, 0, z1)]
    left = {k: PARTS[k].placed(mirror='x') for k in ('cheek', 'guide')}; roll = [rod('x', -1450, 1450, 170, (DY, DZ))]
    room = {'cheek': P['cheek'], 'left cheek': left['cheek'], 'gearbox': P['gearbox'], 'bracket': P['bracket'], 'frame': frame, 'guide': P['guide'], 'left guide': left['guide'], 'brake-coil': P['brake-coil'], 'hand-box': P['hand-box'], 'limit-body': P['limit-body']}
    least('drum', {f'at {d}': PARTS['drum'].placed(deg=d) for d in (0, 22, 45, 67, 180)}, room, 1)
    tooth = 180 / BIG
    least('sprocket-big', {f'at {d:.1f}': PARTS['sprocket-big'].placed(deg=d) for d in (0, tooth, 90)}, room, 5)
    least('sprocket-small', {f'at {d:.1f}': PARTS['sprocket-small'].placed(deg=d) for d in (0, 180 / SMALL)}, room, 1)
    trains = {}
    for loose in (0, SLACK / 2, SLACK):
        for step in (0, .5):
            Q, out = [roller(i + step, loose) for i in range(LINKS)], []
            for i in range(LINKS):
                (ya, za), (yb, zb) = Q[i], Q[(i + 1) % LINKS]; s = box(-10.6, 10.6, -8, 8, -PITCH / 2 - 8, PITCH / 2 + 8).rotate(Axis((0, 0, 0), (1, 0, 0)), math.degrees(math.atan2(ya - yb, zb - za)))
                out.append(s.moved(Location((CX, (ya + yb) / 2, (za + zb) / 2))))
            trains[f'loose {loose:.0f}, {step}'] = out
    least('chain', trains, {**room, 'wall': [box(1000, 2400, 1500, 3500, -20, 0)]}, 5)
    least('rolled curtain', {'': roll}, {k: v for k, v in room.items() if k not in ('hand-box',)}, 5)
    finger = len(PARTS['bar'].solids) - 1; lifts = (0, 700, 1360, 2050, 2500, 2530, 2560, 2642, 2696, 2720)
    least('bar', {f'at {h}': PARTS['bar'].placed((0, h, 0)) for h in lifts}, {'guide': P['guide'], 'left guide': left['guide'], 'frame': frame, 'limit-body': P['limit-body'], 'cheek': P['cheek'], 'drum': P['drum']}, 1)
    least('bar', {f'at {h}': PARTS['bar'].placed((0, h, 0)) for h in (2500, 2560, 2642, 2696)}, {'rolled curtain': roll}, 5)
    turned = {h: PARTS['limit-lever'].placed(about=(0, 0, 1), deg=-math.degrees(lever_angle(h))) for h in (2480, 2500, 2510, 2525, 2540, 2555, 2560, 2580, 2642)}
    least('limit-lever', {f'at {h}': v for h, v in turned.items()}, {'guide': P['guide']}, 5)
    got = {h: gap(v, PARTS['bar'].placed((0, h, 0), only=lambda i, q: i != finger)) for h, v in turned.items()}; h = min(got, key=got.get); row(f'limit-lever - bar without its finger at {h}', got[h], 5)
    for h in (2500, 2540):
        row(f'limit-lever - finger at {h}, they touch', gap(turned[h], PARTS['bar'].placed((0, h, 0), only=lambda i, q: i == finger)), 0, .05)
    others = {k: P[k] for k in ('gearbox', 'motor', 'bracket')}; arm, core = PARTS['brake-arm'], PARTS['brake-core']
    for f, a, b in ((0, 0, .5), (1, 1, 5)):
        for side in ('front', 'back'):
            deg = math.degrees(OPENS * f); q = arm.placed(deg=deg) if side == 'front' else back_arm(deg); row(f'{side} brake shoe - brake-drum, {"open" if f else "shut"}', gap(q, P['brake-drum']), a, b)
    for f in (0, .5, 1):
        up = core.placed((0, LIFTS * f, 0)); row(f'brake-core - brake-arm at {f}', gap(up, arm.placed(deg=math.degrees(OPENS * f))), 0, .6)
        least(f'brake-core at {f}', {'': up}, {'brake-coil': P['brake-coil'], 'brake-drum': P['brake-drum']}, 1)
        least(f'brake-arm at {f}', {'front': arm.placed(deg=math.degrees(OPENS * f)), 'back': back_arm(math.degrees(OPENS * f))}, {**others, 'brake-coil': P['brake-coil']}, .2)
    least('brake-drum', {'': P['brake-drum'], 'at 45': PARTS['brake-drum'].placed(deg=45)}, {'gearbox': P['gearbox'], 'motor': P['motor'], 'brake-coil': P['brake-coil'], 'bracket': P['bracket']}, .5)
    least('fan', {'': P['fan'], 'at 30': PARTS['fan'].placed(deg=30)}, {'motor': P['motor']}, 1)
    least('hand-wheel', {'': P['hand-wheel']}, {'hand-box': P['hand-box'], 'left cheek': left['cheek']}, .4)
    least('hand-box', {'': P['hand-box']}, {'left cheek': left['cheek'], 'frame': frame}, 1)
    least('contactor-bridge', {'': P['contactor-bridge']}, {'contactor': P['contactor']}, 1)
    row('contactor-bridge - contactor, pulled in', gap(PARTS['contactor-bridge'].placed((0, 0, -CLOSES + .02)), P['contactor']), 0, .1)
    least('contactor', {'': P['contactor'], 'bridge': P['contactor-bridge']}, {'box': PARTS['box'].placed(only=lambda i, q: q.bounding_box().max.Z > 40)}, 1)
    print(f"\n{'gap, in millimetres':72}{'is':>8}{'at least':>10}{'at most':>9}")
    for what, value, a, b, ok in rows:
        print(f"{what:72}{value:8.2f}{a:10.2f}{'' if b is None else f'{b:.2f}':>9}{'' if ok else '  WRONG'}")
    free = min((r for r in rows if r[3] is None), key=lambda r: r[1]); print(f'the smallest gap where nothing may touch: {free[1]:.2f}, {free[0]}')
    return all(r[4] for r in rows)


def back_arm(deg):
    p = PARTS['brake-arm']; at = (p.origin[0], p.origin[1], p.origin[2] - 2 * ARM_Z)
    return [q for s in p.solids for q in s.rotate(Axis((0, 0, 0), (1, 0, 0)), deg).mirror(Plane.XY).moved(Location(at)).solids()]
