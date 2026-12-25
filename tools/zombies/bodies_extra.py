# What no wardrobe has: oilskin coat, sou'wester, apron, lank hair, weed and barnacles, built on the body they hang on.
# Everything here is made from the shape of the body itself, so it fits whoever wears it, and takes its weights from it.
import bpy, math, random
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

ARM = ('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')

def coords(o): a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def part_of(w, bones): return sum(x for k, x in w.items() if k.startswith(bones))
def smooth(x, a, b): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

class Fit:
    """The body as something to hang things on: the nearest place on it, the weights there, and how wide it is all round."""
    def __init__(s, human, spec):
        s.J = spec['joints']; s.rnd = random.Random(spec['seed'] * 101); s.P = coords(human); s.polys = [tuple(p.vertices) for p in human.data.polygons]; s.solid = []; s.add(human)
        s.W = s.solid[0][2]; s.arm = np.array([part_of(w, ARM) for w in s.W]); s.N = np.array([v.normal[:] for v in human.data.vertices]); s.skin = s.over
    def weights(s, o):
        ids = {g.index: g.name for g in o.vertex_groups if g.name in s.J or g.name[-5:] in ('_03_l', '_03_r')}; out = []
        for v in o.data.vertices: w = {ids[g.group]: g.weight for g in v.groups if g.group in ids and g.weight > 0}; t = sum(w.values()) or 1; out.append({k: x / t for k, x in w.items()})
        return out
    def add(s, o):
        """From now on this is part of what other things lie on."""
        s.solid.append((coords(o), [tuple(p.vertices) for p in o.data.polygons], s.weights(o))); s.allP = []; s.allF = []; s.allW = []
        for p, f, w in s.solid: n = len(s.allP); s.allP += [Vector(x) for x in p]; s.allF += [tuple(i + n for i in q) for q in f]; s.allW += w
        s.over = BVHTree.FromPolygons(s.allP, s.allF); s.trunk = np.array([p[:] for p, w in zip(s.allP, s.allW) if part_of(w, ARM) < .35])
    def weigh(s, p):
        _, _, f, _ = s.over.find_nearest(p); w = {}; q = s.allF[f]; d = [1 / (1e-4 + (s.allP[i] - p).length) for i in q]; t = sum(d)
        for i, x in zip(q, d):
            for k, y in s.allW[i].items(): w[k] = w.get(k, 0) + y * x / t
        return w
    def round(s, z, n, half=.045):
        """Radius all round at height z: the hull of torso and legs, with whatever is worn. Angle 0 is in front."""
        p = s.trunk; p = p[abs(p[:, 2] - z) < half]; cy = float(s.J['pelvis'].y)
        a = np.arange(72) * math.tau / 72; u = np.stack([np.sin(a), -np.cos(a)], 1); h = (p[:, 0:1] * u[:, 0] + (p[:, 1:2] - cy) * u[:, 1]).max(0); out = []
        for i in range(n):
            c = np.cos(i * math.tau / n - a); out.append(float((h[c > .2] / c[c > .2]).min()))
        return out, cy

def mesh(name, verts, faces, uvs, groups):
    """groups: for each vertex a dictionary of bone and weight. uvs: for each vertex, or a function of face and corner."""
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for k, l in enumerate(p.loop_indices): uv.data[l].uv = uvs(p.index, k) if callable(uvs) else uvs[me.loops[l].vertex_index]
        p.use_smooth = True
    vg = {}
    for i, w in enumerate(groups):
        for k, x in w.items():
            if x > .004: vg.setdefault(k, o.vertex_groups.get(k) or o.vertex_groups.new(name=k)).add([i], x, 'REPLACE')
    return o

def lined(verts, faces, uvs, groups, thick):
    """The same cloth again from behind, so that it can be seen from inside."""
    me = bpy.data.meshes.new('t'); me.from_pydata([tuple(v) for v in verts], [], faces); me.update(); n = len(verts); N = [v.normal.copy() for v in me.vertices]; bpy.data.meshes.remove(me)
    return [*verts, *[Vector(v) - N[i] * thick for i, v in enumerate(verts)]], [*faces, *[tuple(i + n for i in reversed(f)) for f in faces]], [*uvs, *[(u, v + 3) for u, v in uvs]], [*groups, *groups]

def legs(fit, p, top, low, share=.93):
    """How cloth that hangs from the waist follows the thighs."""
    t = smooth(top - p.z, -.03, (top - low) * .36) * share; s = smooth(p.x, -.09, .09); return {'pelvis': 1 - t, 'thigh_l': t * s, 'thigh_r': t * (1 - s)}

def coat(fit, long=True):
    J = fit.J; waist = J['spine_01'].z; hand = {k: J['hand_' + k] for k in 'lr'}; use = {}; verts = []; src = []
    def inside(i):
        w = fit.W[i]; return fit.P[i][2] > waist - .03 and w.get('head', 0) + w.get('jaw', 0) < .02 and w.get('neck_01', 0) < .82 and sum(x for k, x in w.items() if k.startswith(ARM[2:])) < .4
    ok = [inside(i) for i in range(len(fit.P))]; faces = [f for f in fit.polys if all(ok[i] for i in f)]
    for f in faces:
        for i in f:
            if i not in use: use[i] = len(src); src.append(i)
    faces = [tuple(use[i] for i in f) for f in faces]; P = fit.P[src].astype(np.float64).copy(); near = [set() for _ in src]
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]): near[a].add(b); near[b].add(a)
    near = [list(x) for x in near]
    for _ in range(14): P = np.array([P[i] * .5 + P[near[i]].mean(0) * .5 for i in range(len(P))])
    out = []
    for i, k in enumerate(src):
        p = Vector(P[i]); n = Vector(fit.N[k]); w = fit.W[k]; arm = fit.arm[k]; neck = w.get('neck_01', 0); d = .02 + .008 * arm
        side = 'l' if p.x > 0 else 'r'; d += .016 * arm * smooth(.16 - (p - hand[side]).length, 0, .13) + .03 * smooth(neck, .15, .8); p += n * d
        q, m, _, _ = fit.over.find_nearest(p); gap = (p - q).dot(m)
        if gap < .012: p += m * (.012 - gap)
        out.append(p + n * .009 * noise.noise(Vector((p.x * 9, p.y * 9, p.z * 5.5))) + Vector((0, 0, .025 * neck)))
    uv = [(math.atan2(p.x, -(p.y - J['pelvis'].y)) * .16 + (2 if p.x > 0 and fit.arm[k] > .5 else -2 if fit.arm[k] > .5 else 0), p.z) for p, k in zip(out, src)]
    top = mesh('coat', out, faces, uv, [fit.W[k] for k in src]); project(top); fit.add(top); parts = [top]
    if long: parts += [skirt(fit, waist + .015, J['calf_l'].z + .05, .042, .1, slit=.16), rope(fit, waist)]
    return parts

def project(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=.01); bpy.ops.object.mode_set(mode='OBJECT')

def skirt(fit, top, low, gap, flare, slit=0., n=44, rows=9, span=None, torn=.09, name='skirt'):
    """Cloth that hangs all round, or over the angle `span` in front."""
    V = []; F = []; U = []; G = []; last = None; cols = n + 1
    for r in range(rows + 1):
        t = r / rows; z = top + (low - top) * t; R, cy = fit.round(z, 72); last = R = [max(a, b * .985) for a, b in zip(R, last)] if last else R
        for c in range(cols):
            f = c / n
            if span: a = (f - .5) * 2 * (span(t) if callable(span) else span)
            else: g = slit * t; a = g + f * (math.tau - 2 * g)
            i = a / math.tau * 72 % 72; k = int(i); rr = R[k] + (R[(k + 1) % 72] - R[k]) * (i - k); e = noise.noise(Vector((math.sin(a) * 2.6, math.cos(a) * 2.6, z * .8)))
            rr += gap + flare * t * t * .6 + .035 * t * e + .012 * noise.noise(Vector((a * 5, z * 6, 1))); hem = torn * t ** 3 * (noise.noise(Vector((a * 2.4, 3, 0))) + .6 * noise.noise(Vector((a * 9, 7, 0))))
            p = Vector((math.sin(a) * rr, cy - math.cos(a) * rr, z + hem)); V.append(p); U.append((f * 1.3, z)); G.append(legs(fit, p, fit.J['pelvis'].z + .03, fit.J['calf_l'].z) if p.z < fit.J['pelvis'].z + .06 else fit.weigh(p))
    gone = set() # Below a hole nothing hangs.
    for r in range(rows):
        for c in range(n):
            if c in gone or r > rows - 3 and fit.rnd.random() < .16 * (r - rows + 3): gone.add(c); continue
            a = r * cols + c; F.append((a, a + cols, a + cols + 1, a + 1))
    F = [f if ((V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]])).dot(V[f[0]] - Vector((0, fit.J['pelvis'].y, V[f[0]].z))) > 0 else f[::-1] for f in F]
    o = mesh(name, *lined(V, F, U, G, .006)); fit.add(o); return o

def rope(fit, z, thick=.009, loose=True):
    R, cy = fit.round(z, 72, .02); path = [Vector((math.sin(i * math.tau / 28) * (R[int(i * 72 / 28) % 72] + .008), cy - math.cos(i * math.tau / 28) * (R[int(i * 72 / 28) % 72] + .008), z + .008 * math.sin(i * 1.9))) for i in range(29)]
    parts = [tube(fit, [path], thick, 'rope')]
    if loose: parts[0] = tube(fit, [path, hang(fit, path[2], .34, .012), hang(fit, path[3], .22, .012)], thick, 'rope')
    return parts[0]

def tube(fit, paths, thick, name, sides=5, weigh=None, flat=1., taper=False):
    """Round or flat strands along paths. All of them share one strip of the atlas."""
    V = []; F = []; UV = []; G = []
    for path in paths:
        n = len(path); base = len(V)
        for i, p in enumerate(path):
            d = (path[min(n - 1, i + 1)] - path[max(0, i - 1)]).normalized(); q, m, _, _ = fit.over.find_nearest(p); out = (m - d * m.dot(d)); out = out.normalized() if out.length > 1e-3 else d.orthogonal().normalized(); side = d.cross(out).normalized()
            w = (thick(i / (n - 1)) if callable(thick) else thick) * ((1 - (i / (n - 1)) ** 2 * .9) if taper else 1)
            for s in range(sides): a = s * math.tau / sides; V.append(p + side * math.cos(a) * w + out * math.sin(a) * w * flat); G.append(weigh(p) if weigh else fit.weigh(p))
        for i in range(n - 1):
            for s in range(sides): a = base + i * sides + s; b = base + i * sides + (s + 1) % sides; F.append((a + sides, b + sides, b, a)); UV.append([(s / sides, (i + 1) / (n - 1)), ((s + 1) / sides, (i + 1) / (n - 1)), ((s + 1) / sides, i / (n - 1)), (s / sides, i / (n - 1))])
        F.append(tuple(base + s for s in range(sides))); UV.append([(s / sides, 0) for s in range(sides)]); F.append(tuple(base + (n - 1) * sides + s for s in reversed(range(sides)))); UV.append([(s / sides, 1) for s in reversed(range(sides))])
    return mesh(name, V, F, lambda f, k: (.04 + .92 * UV[f][k][0], .04 + .92 * UV[f][k][1]), G) # clear of what lies beside it in the atlas

def hang(fit, start, length, off, steps=9, sway=.35, away=None):
    """A wet strand from here: it goes down, lies on what is under it and drips off where that ends."""
    p = start.copy(); path = [p.copy()]; d = Vector((0, 0, -1)); step = length / steps
    if away is not None: d = away.normalized()
    lean = Vector((fit.rnd.uniform(-1, 1), fit.rnd.uniform(-1, 1), 0)) * sway
    for _ in range(steps):
        d = (d * .45 + Vector((0, 0, -1)) * .75 + lean * .25).normalized(); p = p + d * step; q, n, _, dist = fit.over.find_nearest(p)
        if (p - q).dot(n) < off: p = q + n * off
        d = (p - path[-1]).normalized(); path.append(p.copy())
    return path

def hair(fit, count, length, width, front=.35, back_only=False, name='hair'):
    J = fit.J; mid = J['head'].lerp(J['top'], .52); mid.y += .01; paths = []; crown = J['top'].z
    for i in range(count):
        a = i * 2.39996 + fit.rnd.uniform(-.2, .2); up = 1 - (i + .5) / count * .82; r = math.sqrt(1 - up * up); d = Vector((math.sin(a) * r, -math.cos(a) * r, up))
        if d.y < -.42 and up < .55: continue
        hit, n, _, _ = fit.skin.ray_cast(mid + d * .3, -d)
        if hit is None: continue
        face = d.y < -.1 and abs(d.x) < .62
        if face and fit.rnd.random() > front: d.x += .9 * (1 if d.x > 0 else -1)
        paths.append(hang(fit, hit + n * .004, length * fit.rnd.uniform(.55, 1.1) * (.7 if face else 1), .006, 8, .18, Vector((d.x, d.y * (1 if d.y > 0 else 1.2), .1))))
    def weigh(p): t = smooth(J['head'].z - p.z, .0, .22); w = fit.weigh(p) if t > 0 else {}; w = {k: x * t for k, x in w.items() if not k.startswith(ARM)}; s = sum(w.values()); w['head'] = w.get('head', 0) + 1 - s; w.pop('jaw', None); return w
    return tube(fit, paths, lambda t: width * (1 - .35 * t) * (1 - .92 * t ** 4), name, 3, weigh, .3)

def scalp(fit, low=.45):
    """A cap of hair close to the skull, so that no skin shows between the strands."""
    J = fit.J; h = J['top'].z - J['head'].z; use = {}; src = []
    def on(i): p = fit.P[i]; return fit.W[i].get('head', 0) > .9 and (p[2] - J['head'].z) / h > (.80 if p[1] < J['head'].y - .05 else low if p[1] < J['head'].y + .02 else .12) and abs(p[0]) < .092
    ok = [on(i) for i in range(len(fit.P))]; faces = [f for f in fit.polys if all(ok[i] for i in f)]
    for f in faces:
        for i in f:
            if i not in use: use[i] = len(src); src.append(i)
    P = [Vector(fit.P[i]) + Vector(fit.N[i]) * .005 for i in src]
    o = mesh('scalp', P, [tuple(use[i] for i in f) for f in faces], [(p.x + (.3 if p.y > 0 else 0), p.z) for p in P], [{'head': 1}] * len(P)); project(o); return o

def beard(fit, count=130, length=.17):
    J = fit.J; mid = J['head'].lerp(J['top'], .12); paths = []
    for i in range(count):
        a = fit.rnd.uniform(-1.2, 1.2); up = fit.rnd.uniform(-.92, -.3) * (1 - .2 * abs(a)); r = math.sqrt(1 - up * up); d = Vector((math.sin(a) * r, -math.cos(a) * r, up)); hit, n, _, _ = fit.skin.ray_cast(mid + d * .3, -d)
        if hit is None or (abs(hit.x) < .03 and hit.z > fit.mouth.z - .012): continue
        paths.append(hang(fit, hit + n * .002, length * fit.rnd.uniform(.5, 1) * (1.1 - abs(a) * .45), .008, 6, .12, d + Vector((0, -.4, -.6))))
    return tube(fit, paths, lambda t: .0046 * (1 - .9 * t ** 2), 'beard', 3, lambda p: {'jaw': .85, 'head': .15}, .4)

def ribbon(fit, paths, wide, name, weigh, free=False):
    """Flat strips along paths, seen from both sides. free: only every fourth of them may hang before the face, or nobody sees it. All of them share one strip of the atlas: across it u, from root to tip v."""
    V = []; F = []; UV = []; G = []; O = []; face = 0; e = fit.eye
    for path in paths:
        if free and any(abs(p.x) < .058 and p.y < e.y + .01 and e.z - .1 < p.z < e.z + .03 for p in path):
            face += 1
            if face % 4: continue
        n = len(path); base = len(V); turn = fit.rnd.uniform(-.6, .6)
        for i, p in enumerate(path):
            d = (path[min(n - 1, i + 1)] - path[max(0, i - 1)]).normalized(); _, m, _, _ = fit.over.find_nearest(p); out = m - d * m.dot(d); out = out.normalized() if out.length > 1e-3 else d.orthogonal().normalized(); side = d.cross(out); a = turn * i / n; side = side * math.cos(a) + out * math.sin(a); t = i / (n - 1); w = wide * (1 - .55 * t)
            for s in (-1, 1): O.extend((m * .8 + side * s * .35 + Vector((0, 0, .25))).normalized()); V.append(p + side * s * w); UV.append((.03 + .94 * (s * .5 + .5), .03 + .94 * t)); G.append(weigh(p))
        for i in range(n - 1): a = base + i * 2; F.append((a, a + 1, a + 3, a + 2))
    o = mesh(name, V, F, UV, G); o['out'] = O; return o

def locks(fit, kind, count=0, length=0, width=0, front=.35, back_only=False):
    """Hair and beard again for the close version: more and thinner strands, each a ribbon that the atlas splits into threads."""
    kept = globals()['tube']; got = []
    def catch(f, paths, thick, name, sides=5, weigh=None, *a, **k): got.append((paths, weigh)); return None
    globals()['tube'] = catch
    try: hair(fit, count * 3, length, width, front) if kind == 'hair' else beard(fit, 330, .18)
    finally: globals()['tube'] = kept
    def held(p): # Mostly by the head. Tied to the chest further down, as the thick strands are, they break where the one ends and the other begins as soon as it tilts.
        w = {k: x * .4 for k, x in got[0][1](p).items()}; w['head'] = w.get('head', 0) + .6; return w
    def round_(q): # twice as many corners, on a curve through the old ones
        n = len(q); out = []
        for i in range(n - 1): a, b, c, d = q[max(0, i - 1)], q[i], q[i + 1], q[min(n - 1, i + 2)]; out += [b, (b + c) * .5625 - (a + d) * .0625]
        return [*out, q[-1]]
    if kind == 'hair': return ribbon(fit, [round_([Vector(p) for p in q]) for q in got[0][0]], width * .95, 'locks', held, True)
    return ribbon(fit, got[0][0], .0062, 'locks', got[0][1])

def lower_teeth(teeth, tongue):
    """The lower row and the tongue go with the jaw."""
    me = teeth.data; at = list(range(len(me.vertices)))
    def root(i):
        while at[i] != i: at[i] = at[at[i]]; i = at[i]
        return i
    for e in me.edges: a, b = root(e.vertices[0]), root(e.vertices[1]); at[a] = b
    sets = {}
    for v in me.vertices: sets.setdefault(root(v.index), []).append(v.index)
    # 32 of the pieces are teeth, which come in two rows, and the largest is the gum of both: each corner of it goes with the nearest tooth.
    gum = max(sets, key=lambda k: len(sets[k])); mid = {k: sum((me.vertices[i].co for i in s), Vector()) / len(s) for k, s in sets.items() if k != gum}; order = sorted(mid, key=lambda k: mid[k].z); below = set(order[:len(order) // 2])
    assert len(order) == 32 and max(mid[k].z for k in below) < min(mid[k].z for k in order[16:]), 'the rows of teeth cannot be told apart'
    low = [i for k in below for i in sets[k]] + [i for i in sets[gum] if min(mid, key=lambda k: (mid[k] - me.vertices[i].co).length) in below]; print('[bodies] teeth:', len(low), 'of', len(me.vertices), 'corners go with the jaw', flush=True)
    for o, ids in ((teeth, low), (tongue, range(len(tongue.data.vertices)))):
        for g in o.vertex_groups: g.remove(list(ids))
        (o.vertex_groups.get('jaw') or o.vertex_groups.new(name='jaw')).add(list(ids), 1, 'REPLACE')

def skull(fit, n, up):
    """How wide the head is all round, above a share `up` of its height."""
    J = fit.J; band = J['head'].z + (J['top'].z - J['head'].z) * up; pts = fit.P[(fit.P[:, 2] > band - .02)]; cy = float((pts[:, 1].max() + pts[:, 1].min()) / 2); R = []
    a = np.arange(72) * math.tau / 72; u = np.stack([np.sin(a), -np.cos(a)], 1); H = (pts[:, 0:1] * u[:, 0] + (pts[:, 1:2] - cy) * u[:, 1]).max(0)
    for i in range(n): c = np.cos(i * math.tau / n - a); R.append(float((H[c > .2] / c[c > .2]).min()))
    return band, cy, R

def cap(fit):
    """A flat cap: a soft crown that hangs over the band, sagging to one side, and a short stiff peak."""
    n = 32; band, cy, R = skull(fit, n, .7); V = []; F = []; U = []; tall = fit.J['top'].z - band + .008; rows = [(1.02, -.014), (1.04, .010), (1.11, .3 * tall), (1.15, .52 * tall), (1.06, .8 * tall), (.7, .96 * tall), (.3, tall)]
    for k, (s, z) in enumerate(rows):
        for i in range(n):
            t = i * math.tau / n; sag = smooth(z, .01, tall); r = (R[i] + .006) * s + .012 * sag * noise.noise(Vector((math.sin(t) * 3, math.cos(t) * 3, k * .4))); p = Vector((math.sin(t) * r + .012 * sag, cy - math.cos(t) * r - .012 * sag, band + z - sag * (.022 * math.sin(t) - .012 * math.cos(t)))); V.append(p); U.append((i / n, k * .1))
    V.append(Vector((.012, cy - .012, band + tall + .002))); U.append((.5, .7)); tip = len(V) - 1
    for k in range(len(rows) - 1):
        for i in range(n): a0 = k * n + i; b0 = k * n + (i + 1) % n; F.append((a0, b0, b0 + n, a0 + n))
    for i in range(n): F.append(((len(rows) - 1) * n + i, (len(rows) - 1) * n + (i + 1) % n, tip))
    base = len(V); m = 15 # The peak.
    for k in range(4):
        for i in range(m):
            t = (i / (m - 1) - .5) * 2.1; j = t / math.tau * n % n; r = R[int(j)] + (R[(int(j) + 1) % n] - R[int(j)]) * (j - int(j)) - .002; out = k / 3 * .066 * math.cos(t * 1.42); V.append(Vector((math.sin(t) * (r + out), cy - math.cos(t) * (r + out), band + .004 - .022 * (k / 3) ** 1.3 - .008 * abs(math.sin(t))))); U.append((i / m, 1 + k * .05))
    for k in range(3):
        for i in range(m - 1): a0 = base + k * m + i; F.append((a0 + m, a0 + m + 1, a0 + 1, a0))
    o = mesh('cap', *lined(V, F, U, [{'head': 1}] * len(V), .005)); project(o); fit.add(o); return o

def gumboots(fit, top=.41, low=.09):
    """The shafts of rubber boots, over the trousers. The feet come from the shoes underneath."""
    V = []; F = []; U = []; G = []; n = 18; rows = 9; all_ = np.array([p[:] for p in fit.allP])
    for side in 'lr':
        a, b = fit.J['calf_' + side], fit.J['foot_' + side]; base = len(V); sign = 1 if a.x > 0 else -1; r0 = 0
        for k in range(rows + 1):
            z = low + (top - low) * k / rows; c = b.lerp(a, min(1.1, max(0, (z - b.z) / (a.z - b.z)))); q = all_[(abs(all_[:, 2] - z) < .03) & (all_[:, 0] * sign > 0)]; d = np.hypot(q[:, 0] - c.x, q[:, 1] - c.y); d = d[d < .13]; r = float(np.quantile(d, .97)) + .007 if len(d) else .07; r0 = max(r, r0 * .97, .062); lip = .004 if k >= rows - 1 else 0
            for i in range(n): t = i * math.tau / n; e = r0 + lip + .007 * noise.noise(Vector((math.sin(t) * 1.6 + sign * 5, math.cos(t) * 1.6, z * 26))); V.append(Vector((c.x + math.sin(t) * e, c.y - math.cos(t) * e, z + (.012 * math.sin(t + sign) if k == rows else 0)))); U.append((i / n + (2 if sign > 0 else 0), z)); f = smooth(b.z + .09 - z, 0, .1) * .6; G.append({'calf_' + side: 1 - f, 'foot_' + side: f})
        for k in range(rows):
            for i in range(n): p = base + k * n + i; q = base + k * n + (i + 1) % n; F.append((p, q, q + n, p + n))
    o = mesh('gumboots', *lined(V, F, U, G, .006)); project(o); fit.add(o); return o

def souwester(fit):
    """An oilskin hat with a brim that falls over the neck."""
    J = fit.J; n = 36; V = []; F = []; U = []; band, cy, R = skull(fit, n, .66); R = [r + .012 for r in R]
    crown = J['top'].z + .03
    # (share of the radius, height above the band, how far the brim is out)
    for k, (s, z, brim) in enumerate([(.16, 1, 0), (.55, .93, 0), (.86, .66, 0), (.98, .3, 0), (1.01, 0, 0), (1.02, -.02, .32), (1.02, -.02, .7), (1.02, -.02, 1)]):
        for i in range(n):
            t = i * math.tau / n; back = (1 - math.cos(t)) / 2; out = brim * (.05 + .09 * back ** 2); drop = brim ** 1.4 * (-.006 + .115 * back ** 1.8 + .022 * abs(math.sin(t))) - brim * .012 * noise.noise(Vector((math.sin(t) * 1.6, math.cos(t) * 1.6, brim)))
            r = R[i] * s + out; p = Vector((math.sin(t) * r, cy - math.cos(t) * r, band + (crown - band) * z - drop)); p += Vector((0, 0, .006 * noise.noise(p * 22))); V.append(p); U.append((i / n, k * .12))
    V.append(Vector((0, cy, crown + .004))); U.append((.5, -.1)); tip = len(V) - 1; rings = 8
    for k in range(rings - 1):
        for i in range(n): a0 = k * n + i; b0 = k * n + (i + 1) % n; F.append((a0, a0 + n, b0 + n, b0))
    for i in range(n): F.append((tip, i, (i + 1) % n))
    V, F, U, G = lined(V, F, U, [{'head': 1}] * len(V), .005); o = mesh('hat', V, F, U, G); project(o); fit.add(o); return o

def apron(fit):
    J = fit.J; chest = J['spine_03'].z + .1; low = J['calf_l'].z - .12
    o = skirt(fit, chest, low, .012, .05, n=22, rows=16, span=lambda t: .42 + .95 * smooth(t, .16, .34), torn=.1, name='apron'); z = J['spine_01'].z
    c = Vector((0, J['spine_03'].y, chest - .02)); bands = []
    for side in (-1, 1): # Bands from the bib over the shoulders.
        path = []
        for i in range(10): e = i / 9 * 2.3; d = Vector((0, -math.cos(e), math.sin(e))); at = c + Vector((side * (.085 + .012 * i / 9), 0, 0)); hit, n, _, _ = fit.over.ray_cast(at + d * .6, -d); path.append((hit or at + d * .12) + d * .005)
        bands.append(path)
    return [o, tube(fit, bands, .012, 'rope', 4, flat=.14), rope(fit, z, .008)]

def scarf(fit):
    J = fit.J; c = J['neck_01'].lerp(J['head'], .35); path = []
    for i in range(25): a = i * math.tau / 24; d = Vector((math.sin(a), -math.cos(a), 0)); hit, n, _, _ = fit.over.ray_cast(c + d * .4 + Vector((0, 0, -.02 * math.cos(a))), -d); path.append((hit or c + d * .07) + d * .012 + Vector((0, 0, -.018 * math.cos(a) + .006 * math.sin(i * 2.7))))
    return tube(fit, [path, hang(fit, path[2], .3, .012), hang(fit, path[1], .22, .012)], .021, 'rag', 6, flat=.8)

def corselet(fit):
    """The breastplate of a hard-hat diver: a stiff shell over the shoulders, the ring where the helmet was screwed on, a rim with nuts."""
    J = fit.J; c = Vector((0, J['spine_03'].y * .5 + J['neck_01'].y * .5, J['neck_01'].z - .15)); n = 36; rows = 9; H = np.zeros((rows, n)); E = []
    low = BVHTree.FromPolygons(fit.allP, [f for f in fit.allF if all(part_of(fit.allW[i], ('head', 'jaw', 'neck')) < .25 for i in f)])
    for k in range(rows): # From the neck down: in front and behind to the middle of the chest, at the sides only over the shoulders.
        s = k / (rows - 1); E.append([math.radians(58 - s * (15 + 57 * abs(math.cos(i * math.tau / n)) ** 1.3)) for i in range(n)])
        for i in range(n):
            t = i * math.tau / n; e = E[k][i]; d = Vector((math.sin(t) * math.cos(e), -math.cos(t) * math.cos(e), math.sin(e))); hit, _, _, _ = low.ray_cast(c + d * .7, -d); H[k, i] = (max((hit - c).dot(d), .15) if hit else .15) + .016 # through the hole of the neck one would hit the far side
    soft = H.copy() # Metal does not follow every fold: smooth, but never inside what is under it.
    for _ in range(14): q = np.pad(soft, ((1, 1), (0, 0)), 'edge'); soft = np.maximum(H, (soft * 2 + q[:-2] + q[2:] + np.roll(soft, 1, 1) + np.roll(soft, -1, 1)) / 6)
    V = []; F = []; U = []; R = float((soft[0] * np.cos(E[0])).mean()); top = float(np.mean([c.z + soft[0, i] * math.sin(E[0][i]) for i in range(n)]))
    for z, r in ((.052, R - .006), (.052, R + .006), (.040, R + .008), (.036, R), (.012, R)): # The ring, with a step for the thread.
        for i in range(n): t = i * math.tau / n; V.append(Vector((math.sin(t) * r, c.y - math.cos(t) * r, top + z))); U.append((i / n, .9 + z))
    for k in range(rows):
        for i in range(n): t = i * math.tau / n; e = E[k][i]; V.append(c + Vector((math.sin(t) * math.cos(e), -math.cos(t) * math.cos(e), math.sin(e))) * float(soft[k, i])); U.append((i / n, .8 - k * .1))
    for k in range(rows + 4):
        for i in range(n): a = k * n + i; b = k * n + (i + 1) % n; F.append((a + n, b + n, b, a))
    def hold(p): # One piece, but it gives where the shoulders push: a stiff one would let them through.
        w = .6 * smooth(abs(p.x), .06, .17); return {'spine_03': 1 - w, 'clavicle_l' if p.x > 0 else 'clavicle_r': w}
    shell = mesh('corselet', *lined(V, F, U, [hold(p) for p in V], .006)); project(shell); edge = [V[(rows + 4) * n + i % n] for i in range(n + 1)]; rim = [tube(fit, [edge], .010, 'rim', 6, hold)]; nuts = []
    for i in range(0, n, 3): p = edge[i]; out = (p - c).normalized(); q = V[(rows + 3) * n + i].lerp(p, .55); nuts.append([q - out * .004, q + out * .017])
    rim.append(tube(fit, nuts, .0085, 'nuts', 6, hold)); fit.add(shell); return [shell, *rim]

def lead(fit):
    """Two slabs of lead on cords over the breastplate, one before and one behind, and the end of the air hose."""
    J = fit.J; out = []; z = J['spine_02'].z + .035; cords = []
    for back in (False, True):
        d = Vector((0, 1 if back else -1, 0)); V = []; F = []; U = []; w, h, thick = .098, .112, .036; at = max((fit.over.ray_cast(Vector((x, J['spine_02'].y, z + y)) + d * .7, -d)[0] or Vector((0, 0, 0))).y * d.y for x in (-.05, 0, .05) for y in (-.06, 0, .06)) + .004
        side = Vector((-d.y, 0, 0)); prof = [(-w * .82, h), (w * .82, h), (w, h * .5), (w * .8, -h * .45), (0, -h), (-w * .8, -h * .45), (-w, h * .5)]
        for off, k in ((0, 1), (thick * .7, 1), (thick, .86), (thick, 0)):
            for x, y in prof: V.append(side * (x * k) + Vector((0, d.y * (at + off), z + y * k))); U.append((x * 3 + .5, y * 3 + .5))
        m = len(prof)
        for k in range(3):
            for i in range(m): a = k * m + i; b = k * m + (i + 1) % m; F.append((a, b, b + m, a + m))
        o = mesh('lead', V, F, U, [{'spine_02': .5, 'spine_03': .5}] * len(V)); project(o)
        for q in o.data.polygons: q.use_smooth = False
        out.append((o, 'lead'))
        for x in (-1, 1): a = side * (x * w * .7) + Vector((0, d.y * (at + thick * .5), z + h * .9)); b = Vector((x * d.y * -.105, J['neck_01'].y, J['neck_01'].z + .05)); cords.append([a, a.lerp(b, .5) + d * .045 + Vector((0, 0, .02)), b])
    out.append((tube(fit, cords, .006, 'rope', 4, lambda p: {'spine_03': 1}), 'rope'))
    s = fit.over.ray_cast(Vector((.055, 1, J['neck_01'].z - .075)), Vector((0, -1, 0)))[0]; hose = hang(fit, s, .95, .022, 12, .3, Vector((.2, 1, .5))); out.append((tube(fit, [hose], .015, 'hose', 7), 'hose')); return out

def specs(fit):
    """What is left of a pair of glasses."""
    J = fit.J; e = fit.eye; paths = []
    for x in (-1, 1):
        ring = [Vector((x * e.x + math.cos(a) * .021, e.y - .021 + .004 * abs(math.cos(a)), e.z - .003 + math.sin(a) * .0165)) for a in [i * math.tau / 14 for i in range(15)]]; paths.append(ring)
    paths.append([Vector((-e.x + .02, e.y - .021, e.z + .003)), Vector((0, e.y - .027, e.z + .006)), Vector((e.x - .02, e.y - .021, e.z + .003))]); paths.append([Vector((e.x + .021, e.y - .017, e.z)), Vector((e.x + .045, e.y + .03, e.z + .002)), Vector((e.x + .047, e.y + .085, e.z - .004))])
    return tube(fit, paths, .0021, 'specs', 4, lambda p: {'head': 1})

def weed(fit, spots, width=.017, sunk=False):
    """Strands of kelp that caught on them. spots: (from which side, height as a share of the body, how long). sunk: they begin as a point in the cloth, for an open end catches the light, and hang on the trunk: on an arm they would rise with it."""
    paths = []
    def trunk(p):
        w = {}
        for k, x in fit.weigh(p).items(): b = 'clavicle' + k[-2:] if k.startswith(ARM) else k; w[b] = w.get(b, 0) + x
        return w
    for a, z, length, k in spots:
        for _ in range(k):
            b = a + fit.rnd.uniform(-.25, .25); h = z * fit.J['top'].z + fit.rnd.uniform(-.03, .03); d = Vector((math.sin(b), -math.cos(b), .55)).normalized(); hit, n, _, _ = fit.over.ray_cast(Vector((0, fit.J['pelvis'].y, h)) + d * 1.2, -d)
            if hit: paths.append(hang(fit, hit + n * (-.003 if sunk else .006), length * fit.rnd.uniform(.6, 1.15), .009, 9, .5))
    return tube(fit, paths, lambda t: (min(1, .08 + t * 5) if sunk else 1) * width * (.35 + 1.1 * math.sin(math.pi * min(1, t * .85 + .12)) * (1 + .35 * math.sin(t * 21))), 'weed', 3, trunk if sunk else None, .22)

def barnacles(fit, spots):
    """spots: (from which side, height as a share of the body, how wide the patch, how many)."""
    V = []; F = []; UV = []; G = []
    for a, z, wide, count in spots:
        d = Vector((math.sin(a), -math.cos(a), .25)).normalized(); mid, m, _, _ = fit.over.ray_cast(Vector((0, fit.J['pelvis'].y, z * fit.J['top'].z)) + d * 1.2, -d)
        if mid is None: continue
        t1 = m.orthogonal().normalized(); t2 = m.cross(t1); put = []
        for _ in range(count * 6):
            if len(put) >= count: break
            r = wide * .62 * fit.rnd.random() ** .75; b = fit.rnd.random() * math.tau; at = mid + (t1 * math.cos(b) + t2 * math.sin(b)) * r; hit, n, _, _ = fit.over.ray_cast(at + m * .12, -m, .3)
            if hit is None: continue
            size = fit.rnd.uniform(.0045, .0115) * (1.35 - .75 * r / wide)
            if any((hit - q).length < (size + s) * .74 for q, s in put): continue
            put.append((hit, size)); x = n.orthogonal().normalized(); y = n.cross(x); lean = (x * fit.rnd.uniform(-.3, .3) + y * fit.rnd.uniform(-.3, .3)) * size; base = len(V); w = fit.weigh(hit); k = 6; tall = size * fit.rnd.uniform(.8, 1.3)
            for rad, up in ((1.1, -.2), (.46, 1), (.27, .5)):
                for i in range(k): c = i * math.tau / k; V.append(hit + (x * math.cos(c) + y * math.sin(c)) * size * rad * (1 + .16 * math.sin(i * 2.4 + base)) + n * tall * up + lean * max(0, up)); G.append(w)
            for ring in range(2):
                for i in range(k): p = base + ring * k + i; q = base + ring * k + (i + 1) % k; F.append((p, q, q + k, p + k)); UV.append([(i / k, ring * .4), ((i + 1) / k, ring * .4), ((i + 1) / k, ring * .4 + .4), (i / k, ring * .4 + .4)])
            F.append(tuple(base + 2 * k + i for i in range(k))); UV.append([(i / k, .82 + .1 * (i % 2)) for i in range(k)])
    o = mesh('barnacle', V, F, lambda f, k: UV[f][k], G)
    for p in o.data.polygons: p.use_smooth = p.index % 13 < 6 # round cones, a sharp lip
    return o

def cut(o, by, reach=.055):
    """Takes away what is always hidden under the things worn over it."""
    import bmesh
    trees = [BVHTree.FromPolygons([Vector(p) for p in coords(x)], [tuple(p.vertices) for p in x.data.polygons]) for x in by]; bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    hid = {v: any(t.ray_cast(v.co + v.normal * .0005, v.normal, reach)[0] is not None for t in trees) for v in bm.verts}
    for _ in range(2): hid = {v: h and all(hid[e.other_vert(v)] for e in v.link_edges) for v, h in hid.items()}
    gone = [f for f in bm.faces if all(hid[v] for v in f.verts)]; bmesh.ops.delete(bm, geom=gone, context='FACES'); n = len(gone); bm.to_mesh(o.data); bm.free(); return n

def tear(o, fit, below, share, seed):
    """Rips the ends of trousers or sleeves."""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); gone = [f for f in bm.faces if f.calc_center_median().z < below + .16 * noise.noise(f.calc_center_median() * 7 + Vector((seed, 0, 0))) + share * .1 * noise.noise(f.calc_center_median() * 23)]
    bmesh.ops.delete(bm, geom=gone, context='FACES'); bm.to_mesh(o.data); bm.free()
