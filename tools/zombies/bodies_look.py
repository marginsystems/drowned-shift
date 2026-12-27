# What sixty years under water did to them: the shaders that are baked into the atlas.
import bpy, math
from bodies_extra import Fit, locks, kelp, cords, lower_teeth, cap, coat, gumboots, skirt, souwester, apron, rope, scarf, scalp, hair, beard, weed, barnacles, cut, tear, coords, BVHTree, Vector, corselet, lead, specs

class G:
    """A short way to write a node graph."""
    def __init__(s, m): m.use_nodes = True; s.t = m.node_tree; s.t.nodes.clear()
    def n(s, kind, name=None, **k):
        x = s.t.nodes.new('ShaderNode' + kind)
        if name: x.name = name
        for a, v in k.items(): setattr(x, a, v)
        return x
    def put(s, sock, v):
        if v is None: return
        if hasattr(v, 'outputs'): v = v.outputs[0]
        if hasattr(v, 'links'): s.t.links.new(v, sock)
        elif isinstance(v, (tuple, list)) and len(sock.default_value) == 4: sock.default_value = (*v, 1) if len(v) == 3 else v
        else: sock.default_value = v
    def math(s, op, a, b=None, c=None, clamp=False):
        x = s.n('Math', operation=op, use_clamp=clamp); s.put(x.inputs[0], a); s.put(x.inputs[1], b); s.put(x.inputs[2], c); return x.outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        x = s.n('Mix', data_type='RGBA', blend_type=mode, clamp_factor=True); s.put(x.inputs[0], f); s.put(x.inputs[6], a); s.put(x.inputs[7], b); return x.outputs[2]
    def noise(s, scale, detail=4, rough=.55, at=None, stretch=None, off=0.):
        p = at or s.pos()
        x = s.n('Mapping'); s.put(x.inputs[0], p); x.inputs['Location'].default_value = (off, off * 1.7, off * .6)
        if stretch: x.inputs['Scale'].default_value = stretch
        t = s.n('TexNoise'); s.put(t.inputs['Vector'], x); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; t.inputs['Roughness'].default_value = rough
        return t.outputs[0]
    def veins(s, scale, width, off=0.):
        warp = s.n('VectorMath', operation='ADD'); s.put(warp.inputs[0], s.pos()); d = s.n('VectorMath', operation='SCALE'); t = s.n('TexNoise'); s.put(t.inputs['Vector'], s.pos()); t.inputs['Scale'].default_value = scale * .7; s.put(d.inputs[0], t.outputs[1]); d.inputs['Scale'].default_value = .55 / scale; s.put(warp.inputs[1], d.outputs[0])
        # Where a smooth noise crosses its middle is a line that wanders and never closes into tiles.
        out = None
        for k in (1, 2.1):
            n = s.n('TexNoise'); s.put(n.inputs['Vector'], warp.outputs[0]); n.inputs['Scale'].default_value = scale * k * .5; n.inputs['Detail'].default_value = 1.5
            line = s.step(s.math('ABSOLUTE', s.math('SUBTRACT', n.outputs[0], .5)), width / k ** .3, 0); out = line if out is None else s.math('MAXIMUM', out, s.math('MULTIPLY', line, .6))
        return out
    def step(s, v, a, b):
        x = s.n('MapRange', interpolation_type='SMOOTHSTEP'); s.put(x.inputs[0], v); x.inputs[1].default_value = a; x.inputs[2].default_value = b; return x.outputs[0]
    def pos(s): return s.n('NewGeometry').outputs['Position']
    def z(s): x = s.n('SeparateXYZ'); s.put(x.inputs[0], s.pos()); return x.outputs[2]
    def image(s, img, data=False):
        u = s.n('UVMap', uv_map='src'); t = s.n('TexImage', image=img); s.put(t.inputs[0], u); img.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return t.outputs[0]
    def near(s, p, r0, r1):
        x = s.n('VectorMath', operation='DISTANCE'); s.put(x.inputs[0], s.pos()); x.inputs[1].default_value = p; return s.step(x.outputs['Value'], r1, r0)
    def grey(s, c): x = s.n('RGBToBW'); s.put(x.inputs[0], c); return x.outputs[0]

def pictures(o):
    d = n = None
    for m in o.data.materials:
        for x in (m.node_tree.nodes if m and m.node_tree else []):
            if x.type == 'TEX_IMAGE' and x.image:
                f = bpy.path.basename(x.image.filepath).lower()
                if 'norm' in f: n = n or x.image
                elif not any(k in f for k in ('_ao', 'spec', 'bump', 'disp', 'trans')): d = d or x.image
    return d, n

def look(o, kind, spec):
    d, n = pictures(o); J = spec['joints']; sd = spec['seed'] * 7.3
    o.data.materials.clear(); m = bpy.data.materials.new(kind); o.data.materials.append(m)
    for p in o.data.polygons: p.material_index = 0
    g = G(m); base = g.image(d) if d else None; z = g.z(); height = None; tint = spec['tint'].get(kind, (.085, .066, .038) if kind == 'rope' else (.1, .1, .1))
    big = g.noise(3.1, 5, off=sd); mid = g.noise(14, 6, .62, off=sd + 3); fine = g.noise(90, 5, .6, off=sd + 5)
    if kind == 'skin':
        pit = None
        # Dark as a whole. Pale and swollen in ragged patches, where the water was at it longest and the upper skin came off.
        lum = g.grey(base); flat = g.mix(.90, base, g.mix(g.step(lum, .05, .5), (.022, .026, .027), (.150, .176, .152))); slip = g.noise(7.5, 7, .68, off=sd + 21); high = g.near(J['head'].lerp(J['top'], .52) + Vector((0, -.09, 0)), .03, .10)
        bare = g.math('ADD', slip, g.math('MULTIPLY', high, .10)); pale = g.mix(g.step(bare, .575, .60), g.mix(g.math('MULTIPLY', g.step(bare, .52, .575), .45), flat, (.060, .058, .050)), g.mix(g.step(fine, .3, .7), (.205, .222, .190), (.275, .290, .250)))
        # When the heart stands still the blood sinks: blue-black in hands, forearms, feet, lower legs, the back and the underside, with a ragged purple edge.
        at = g.n('SeparateXYZ'); g.put(at.inputs[0], g.pos()); face = g.n('SeparateXYZ'); g.put(face.inputs[0], g.n('NewGeometry').outputs['Normal']); down = g.math('ADD', g.math('MULTIPLY', g.step(z, .62, .05), .62), g.math('ADD', g.math('MULTIPLY', g.step(g.math('ABSOLUTE', at.outputs[0]), .34, .68), .52), g.math('ADD', g.math('MULTIPLY', g.step(face.outputs[1], .1, .9), .30), g.math('MULTIPLY', g.step(face.outputs[2], -.1, -.8), .22))))
        sunk = g.math('ADD', down, g.math('ADD', g.math('MULTIPLY', g.math('SUBTRACT', big, .5), 1.5), g.math('MULTIPLY', g.math('SUBTRACT', mid, .5), .8)))
        livid = g.mix(g.math('MULTIPLY', g.step(sunk, .10, .34), .60), pale, (.105, .058, .078)); livid = g.mix(g.math('MULTIPLY', g.step(sunk, .26, .62), .82), livid, (.034, .034, .056))
        green = g.mix(g.math('MULTIPLY', g.step(mid, .48, .70), .55), livid, (.070, .098, .050))
        # Veins show through as they rot: a wide soft one in its own stain, and the net of small ones.
        net = g.veins(24, .019); trunk = g.veins(11, .009); halo = g.veins(11, .055); c = g.mix(g.math('MULTIPLY', halo, .34), green, (.050, .060, .056)); vein = g.math('MAXIMUM', g.math('MULTIPLY', trunk, .62), g.math('MULTIPLY', net, g.math('MULTIPLY', g.step(mid, .40, .58), .75))); c = g.mix(vein, c, (.020, .028, .046))
        run = g.step(g.noise(1, 4, .6, stretch=(34, 34, 2.4), off=sd + 9), .54, .70); c = g.mix(g.math('MULTIPLY', run, .45), c, (.040, .040, .030)) # what the water washed down over it
        eye = [J['head'].lerp(J['top'], .30)]; eyes = spec['eyes']
        for e in eyes: c = g.mix(g.math('MULTIPLY', g.near(e, .012, .036), .86), c, (.022, .016, .022))
        c = g.mix(g.math('MULTIPLY', g.near(spec['mouth'], .008, .034), .7), c, (.05, .02, .03))
        for (x, y, h, wide) in spec.get('gash', ()): # Flesh that something ate: (from the mouth: across, back, up), and how wide.
            d = g.n('VectorMath', operation='DISTANCE'); g.put(d.inputs[0], g.pos()); d.inputs[1].default_value = spec['mouth'] + Vector((x, y, h)); edge = g.math('ADD', d.outputs['Value'], g.math('MULTIPLY', g.math('SUBTRACT', g.noise(42, 5, .7, off=sd), .5), wide * 3.4))
            c = g.mix(g.step(edge, wide * 1.35, wide * .9), c, (.05, .02, .03)); flesh = g.step(edge, wide, wide * .82); c = g.mix(flesh, c, g.mix(g.step(fine, .35, .65), (.022, .004, .004), (.085, .017, .013))); pit = flesh if pit is None else g.math('MAXIMUM', pit, flesh)
        for s in 'lr': c = g.mix(g.math('MULTIPLY', g.near(J['hand_' + s] + (J['hand_' + s] - J['lowerarm_' + s]) * .72, .03, .11), .72), c, (.045, .04, .045))
        color = g.mix(g.math('MULTIPLY', g.step(g.math('ADD', z, g.math('MULTIPLY', big, .5)), .75, .15), .6), c, (.05, .055, .035))
        rough = g.math('ADD', .30, g.math('MULTIPLY', g.step(mid, .35, .7), .28)); height = g.math('ADD', g.math('MULTIPLY', mid, .5), g.math('ADD', g.math('MULTIPLY', fine, .16), g.math('MULTIPLY', vein, .12))); dist = .004
        if pit is not None: height = g.math('SUBTRACT', height, g.math('MULTIPLY', pit, .9)); rough = g.math('SUBTRACT', rough, g.math('MULTIPLY', pit, .22))
        if spec.get('ribs'): # Nothing left between the skin and the ribs.
            y = g.n('SeparateXYZ'); g.put(y.inputs[0], g.pos()); top, low = J['spine_03'].z + .14, J['spine_01'].z + .06
            wave = g.math('SINE', g.math('MULTIPLY', g.math('ADD', z, g.math('MULTIPLY', g.math('ABSOLUTE', y.outputs[0]), .55)), 190)); band = g.math('MULTIPLY', g.step(z, low, low + .08), g.step(z, top, top - .07)); band = g.math('MULTIPLY', band, g.step(g.math('ABSOLUTE', y.outputs[0]), .02, .06)); band = g.math('MULTIPLY', band, g.step(g.math('ABSOLUTE', y.outputs[0]), .19, .155))
            height = g.math('ADD', height, g.math('MULTIPLY', g.math('MULTIPLY', wave, band), 1.1)); color = g.mix(g.math('MULTIPLY', g.math('MULTIPLY', g.step(wave, 0, -1), band), .6), color, (.05, .045, .05))
    elif kind == 'barnacle':
        v = g.n('UVMap', uv_map='src'); y = g.n('SeparateXYZ'); g.put(y.inputs[0], v); side = y.outputs[1]
        plate = g.noise(1, 3, .7, at=v.outputs[0], stretch=(9, 1.2, 1)) # Slime at the foot, grey plates with grooves between them, a chalky lip, and a dark mouth.
        shell = g.mix(g.step(plate, .42, .56), (.045, .042, .034), g.mix(g.step(side, .30, .42), (.13, .125, .10), (.30, .285, .235))); shell = g.mix(g.step(side, .16, .02), shell, (.028, .034, .016))
        color = g.mix(g.step(side, .47, .56), shell, (.012, .009, .008)); rough = g.math('SUBTRACT', .62, g.math('MULTIPLY', g.step(side, .3, 0), .3)); height = plate; dist = .004
    elif kind == 'locks': # Ribbons: each a bundle of threads that end one after the other. How dense it is there goes where the roughness is, see below.
        v = g.n('UVMap', uv_map='src'); y = g.n('SeparateXYZ'); g.put(y.inputs[0], v); st = g.noise(1, 2, .5, at=v.outputs[0], stretch=(26, .7, 1)); fine_ = g.noise(1, 2, .6, at=v.outputs[0], stretch=(90, 1.2, 1)); tint = spec['tint']['hair']
        color = g.mix(g.step(fine_, .3, .7), tuple(x * .4 for x in tint), tuple(x * 1.7 for x in tint)); side = g.math('ABSOLUTE', g.math('SUBTRACT', y.outputs[0], .5)); thin = g.math('ADD', g.math('MULTIPLY', g.math('POWER', y.outputs[1], 2.2), .34), g.math('MULTIPLY', g.step(side, .22, .48), .3))
        thin = g.math('ADD', thin, g.math('ADD', g.math('MULTIPLY', g.step(y.outputs[1], .12, .03), .3), g.math('ADD', g.step(side, .40, .46), g.step(y.outputs[1], .90, .96)))) # The root is as ragged as the tip, and the edge of the strip is empty, or its outline shows.
        rough = g.step(g.math('SUBTRACT', g.math('ADD', g.math('MULTIPLY', st, .75), g.math('MULTIPLY', fine_, .25)), thin), .24, .36); height = fine_; dist = .002
    elif kind == 'kelp': # A blade: dark olive, a paler rib, thinner and lighter towards a torn edge, with holes where it rots. What is there goes where the roughness is, as with the hair.
        v = g.n('UVMap', uv_map='src'); y = g.n('SeparateXYZ'); g.put(y.inputs[0], v); st = g.noise(1, 3, .6, at=v.outputs[0], stretch=(9, 2.2, 1)); side = g.math('ABSOLUTE', g.math('SUBTRACT', y.outputs[0], .5)); torn = g.noise(1, 3, .65, at=v.outputs[0], stretch=(3, 13, 1)); hole = g.noise(1, 2, .5, at=v.outputs[0], stretch=(5, 17, 1))
        color = g.mix(g.step(st, .3, .7), (.014, .021, .006), (.040, .046, .012)); color = g.mix(g.math('MULTIPLY', g.step(side, .07, .02), .55), color, (.062, .062, .020)); color = g.mix(g.math('MULTIPLY', g.step(side, .24, .44), .5), color, (.062, .054, .012)) # the edge lets light through
        wide = g.math('SUBTRACT', g.math('ADD', .30, g.math('MULTIPLY', torn, .34)), g.math('MULTIPLY', g.math('POWER', y.outputs[1], 3), .30)); there = g.math('MULTIPLY', g.step(g.math('SUBTRACT', wide, side), -.012, .012), g.step(hole, .29, .32)); rough = g.math('MULTIPLY', there, g.step(y.outputs[1], .985, .955)); height = g.math('ADD', st, g.math('MULTIPLY', g.step(side, .07, .02), .7)); dist = .003
    elif kind in ('hair', 'weed'):
        v = g.n('UVMap', uv_map='src'); st = g.noise(1, 3, .6, at=v.outputs[0], stretch=(40, 1.5, 1)); a = tint if kind == 'hair' else (.022, .027, .008); color = g.mix(g.step(st, .3, .7), tuple(x * .45 for x in a), tuple(x * 1.5 for x in a)); rough = .22 if kind == 'hair' else .16; height = st; dist = .003
    elif kind == 'brass': # Dull metal on what stands out, verdigris in the rest.
        old = g.step(g.math('ADD', g.math('MULTIPLY', big, .6), g.math('MULTIPLY', mid, .5)), .42, .60); color = g.mix(g.math('MULTIPLY', old, .9), g.mix(g.step(fine, .35, .65), tuple(x * .6 for x in tint), tuple(x * 1.3 for x in tint)), g.mix(g.step(mid, .4, .6), (.05, .15, .115), (.12, .24, .18))); rough = g.math('ADD', .24, g.math('MULTIPLY', old, .4)); height = g.math('ADD', g.math('MULTIPLY', mid, .5), g.math('MULTIPLY', old, .5)); dist = .003
    elif kind == 'eyes':
        color = g.mix(.88, base, g.mix(g.step(mid, .4, .65), (.62, .66, .60), (.40, .42, .36))); rough = .07; height = None; dist = 0
    elif kind == 'teeth':
        rgb = g.n('SeparateColor', mode='HSV'); g.put(rgb.inputs[0], base); gum = g.step(rgb.outputs[1], .35, .6); bone = g.mix(g.step(mid, .4, .62), (.42, .36, .22), (.24, .17, .08)); bone = g.mix(g.math('MULTIPLY', g.step(fine, .5, .66), .7), bone, (.07, .045, .025)); color = g.mix(gum, bone, (.10, .028, .03)); rough = g.math('ADD', .3, g.math('MULTIPLY', gum, -.1)); dist = 0
    elif kind == 'tongue':
        color = g.mix(g.step(mid, .4, .6), (.12, .045, .05), (.07, .05, .055)); rough = .24; height = fine; dist = .002
    elif kind == 'rope': # Tarred hemp: three strands laid round each other, each of fine yarn that runs across the lay, and slime where they touch. The pattern ends as it begins, for every step of a rope has all of it.
        v = g.n('UVMap', uv_map='src'); y = g.n('SeparateXYZ'); g.put(y.inputs[0], v); turn = g.math('ADD', g.math('MULTIPLY', y.outputs[0], 3), g.math('MULTIPLY', y.outputs[1], 3)); lay = g.math('ABSOLUTE', g.math('SINE', g.math('MULTIPLY', turn, math.pi))); yarn = g.math('ABSOLUTE', g.math('SINE', g.math('MULTIPLY', g.math('SUBTRACT', g.math('MULTIPLY', y.outputs[0], 12), g.math('MULTIPLY', y.outputs[1], 9)), math.pi)))
        color = g.mix(g.step(lay, .08, .62), tuple(x * .16 for x in tint), g.mix(g.step(yarn, .15, .7), tuple(x * .62 for x in tint), tuple(min(1, x * 1.25) for x in tint))); color = g.mix(g.math('MULTIPLY', g.step(mid, .48, .66), .6), color, (.026, .034, .014)); rough = g.math('ADD', .42, g.math('MULTIPLY', lay, .25)); height = g.math('ADD', lay, g.math('MULTIPLY', yarn, .22)); dist = .0045
    else:
        lum = g.step(g.grey(base), 0, .62) if base and kind not in ('cotton', 'twill') else g.math('ADD', .45, g.math('MULTIPLY', g.step(big, .3, .7), .35)) # the cotton shirt has a print: plain cloth instead
        shade = g.mix(lum, tuple(x * .22 for x in tint), tuple(min(1, x * 1.35) for x in tint)); fade = g.mix(g.math('MULTIPLY', g.step(big, .45, .7), .4), shade, tuple(.5 * x + .5 * sum(tint) / 3 for x in tint))
        rot = g.mix(g.math('MULTIPLY', g.step(mid, .46, .7), .82), fade, (.03, .038, .02))
        silt = g.step(g.math('ADD', z, g.math('MULTIPLY', big, .55)), .85, .25); color = g.mix(g.math('MULTIPLY', silt, .62), rot, (.06, .052, .036))
        slime = g.math('MULTIPLY', g.step(g.noise(7, 6, .7, stretch=(1, 1, .25), off=sd + 11), .52, .68), .85); color = g.mix(slime, color, (.03, .042, .015))
        # Water drains to the hems and the cuffs and stays there: nearly black below, and above it a ragged tide mark of salt and silt.
        drinks = dict(oilskin=.62, apron=.7, rubber=.3, boots=.3, lead=0, hose=0, specs=0).get(kind, 1); level = g.math('ADD', z, g.math('ADD', g.math('MULTIPLY', g.math('SUBTRACT', big, .5), .75), g.math('MULTIPLY', g.math('SUBTRACT', mid, .5), .22)))
        hands = [g.near(J['hand_' + s], .10, .24) for s in 'lr']; soaked = g.math('MAXIMUM', g.step(level, 1.00, .62), g.step(g.math('ADD', g.math('MAXIMUM', *hands), g.math('MULTIPLY', g.math('SUBTRACT', mid, .5), .7)), .25, .6))
        mark = g.math('MULTIPLY', g.math('MULTIPLY', g.step(level, .94, 1.00), g.step(level, 1.12, 1.01)), g.step(fine, .38, .60)); color = g.mix(g.math('MULTIPLY', mark, .42 * drinks), color, (.19, .175, .135)); color = g.mix(g.math('MULTIPLY', soaked, .80 * drinks), color, g.mix(.22, (0., 0., 0.), color))
        gloss = dict(oilskin=.2, apron=.24, rag=.5, rope=.6, rubber=.22, boots=.22, wool=.62, cotton=.42, twill=.5, lead=.5, hose=.3, specs=.12, canvas=.46, felt=.7).get(kind, .5)
        rough = g.math('MULTIPLY', g.math('ADD', gloss, g.math('MULTIPLY', g.step(mid, .4, .7), .22)), g.math('SUBTRACT', 1, g.math('MULTIPLY', soaked, .4 * drinks))); fold = g.noise(9, 3, .5, stretch=(1, 1, .45), off=sd + 17)
        weave = dict(oilskin=.03, apron=.03, rag=.25, rope=.4, rubber=.03, boots=.04, wool=.22, cotton=.12, twill=.3, lead=.12, hose=.05, specs=0, canvas=.14, felt=.2).get(kind, .1)
        height = g.math('ADD', g.math('MULTIPLY', fold, 1.6), g.math('ADD', g.math('MULTIPLY', fine, weave), g.math('MULTIPLY', slime, .25))); dist = .011
    ao = g.n('AmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = .12; aov = 1. if kind in ('hair', 'locks', 'weed', 'kelp', 'barnacle', 'rope') else g.math('MAXIMUM', g.math('POWER', ao.outputs['AO'], 1.4), spec.get('open', 0) if kind in ('twill', 'cloth') else .3 if kind in ('teeth', 'tongue') else 0) # those share one piece of the atlas. open: what lies under stiff things comes out from under them when the body moves, so it must not be black
    color = g.mix(g.math('MULTIPLY', g.math('SUBTRACT', 1, aov), .9 if kind == 'skin' else .55), color, (.014, .012, .008) if kind == 'skin' else (.01, .01, .012)) # and dirt in the folds of the skin
    e = g.n('Emission', 'E_COLOR'); g.put(e.inputs[0], color)
    # Blue says what it is: 1 an eye, and in the close version .7 teeth and tongue, and up to .4 how thin the flesh is there, so that light comes through ears and nose.
    orm = g.n('CombineColor'); g.put(orm.inputs[0], rough if kind in ('locks', 'kelp') else aov); g.put(orm.inputs[1], .2 if kind == 'kelp' else rough); orm.inputs[2].default_value = 1 if kind == 'eyes' else 0; marks = g.n('Value', 'MARKS') # 1 while the close version is baked
    if kind in ('teeth', 'tongue'): g.put(orm.inputs[2], g.math('MULTIPLY', marks.outputs[0], .7))
    if kind == 'skin': # Lids, lips and cheeks are thin too, for the head is hollow. But behind them is no lamp, only the skull: so the ears and the nose alone.
        P = coords(o); e = spec['eyes'][0]; ears = P[(abs(P[:, 2] - e.z + .01) < .05) & (P[:, 1] > e.y + .04)]; front = P[(abs(P[:, 0]) < .012) & (P[:, 2] < e.z - .015) & (P[:, 2] > e.z - .075)]; tip = front[front[:, 1].argmin()]
        there = g.near(tuple(tip), .014, .026)
        for q in (ears[ears[:, 0].argmin()], ears[ears[:, 0].argmax()]): there = g.math('MAXIMUM', there, g.near(tuple(q), .026, .042))
        thin = g.n('AmbientOcclusion', samples=16, inside=True); thin.inputs['Distance'].default_value = .014; g.put(orm.inputs[2], g.math('MULTIPLY', g.math('MULTIPLY', g.math('MULTIPLY', g.step(thin.outputs['AO'], .75, .25), .4), there), marks.outputs[0]))
    e2 = g.n('Emission', 'E_ORM'); g.put(e2.inputs[0], orm)
    b = g.n('BsdfPrincipled', 'BSDF'); g.put(b.inputs['Roughness'], .3 if kind in ('locks', 'kelp') else rough); nor = None
    if n:
        x = g.n('NormalMap', uv_map='src'); g.put(x.inputs['Color'], g.image(n, True)); nor = x.outputs[0]
    if height is not None:
        x = g.n('Bump'); x.inputs['Distance'].default_value = dist; x.inputs['Strength'].default_value = 1; g.put(x.inputs['Height'], height); g.put(x.inputs['Normal'], nor); nor = x.outputs[0]
    g.put(b.inputs['Normal'], nor); g.put(b.inputs['Base Color'], color); out = g.n('OutputMaterial', 'OUT'); g.put(out.inputs[0], b)

def dress(parts, spec):
    eyes = next(o for o, k in parts if k == 'eyes'); L = [v.co for v in eyes.data.vertices if v.co.x > 0]; c = sum(L[1:], L[0].copy()) / len(L)
    spec['eyes'] = [c.copy(), c.copy()]; spec['eyes'][1].x *= -1
    teeth = next(o for o, k in parts if k == 'teeth'); T = [v.co for v in teeth.data.vertices]; t = sum(T[1:], T[0].copy()) / len(T); t.y = min(v.y for v in T) - .008; spec['mouth'] = t
    tongue = next(o for o, k in parts if k == 'tongue'); parts = [p for p in parts if p[1] != 'tongue']; lower_teeth(teeth, tongue)
    human = parts[0][0]; fit = Fit(human, spec); fit.mouth = t; x = spec.get('extra', {}); worn = [o for o, k in parts if k not in ('skin', 'eyes', 'teeth')]
    if x.get('torn'): tear(next(o for o, k in parts if k == 'canvas'), fit, x['torn'], .5, spec['seed'])
    for o in worn: fit.add(o)
    new = []; hide = list(worn)
    if x.get('coat'): c = coat(fit); new += [(c[0], 'oilskin'), (c[1], 'oilskin'), (c[2], 'rope')]; hide.append(c[0])
    if x.get('skirt'): c = skirt(fit, spec['joints']['spine_01'].z + .02, spec['joints']['calf_l'].z - .2, .012, .05, name='dress'); new.append((c, 'dress'))
    if x.get('apron'): c = apron(fit); new += [(c[0], 'apron'), (c[1], 'apron'), (c[2], 'rope')]
    if x.get('corselet'): new += [(o, 'brass') for o in corselet(fit)] + lead(fit)
    fit.eye = spec['eyes'][0]
    if x.get('specs'): new.append((specs(fit), 'specs'))
    if x.get('cap'): new.append((cap(fit), 'felt'))
    if x.get('gumboots'): c = gumboots(fit); new.append((c, 'boots')); hide.append(c)
    if x.get('hat'): new.append((souwester(fit), 'oilskin'))
    if x.get('scarf'): new.append((scarf(fit), 'rag'))
    if x.get('rope') and not x.get('coat'): new.append((rope(fit, spec['joints']['pelvis'].z + .06, .012), 'rope'))
    if x.get('beard'): new.append((beard(fit), 'hair'))
    if x.get('hair'): new += [(scalp(fit), 'hair'), (hair(fit, *x['hair']), 'hair')]
    if x.get('weed'): new.append((weed(fit, x['weed'], sunk=x.get('sunk', False)), 'weed'))
    if x.get('barnacles'): new.append((barnacles(fit, x['barnacles']), 'barnacle'))
    print('[bodies] cut away', cut(human, hide), 'faces of skin', flush=True)
    # Only for the close version, and made last, so that nothing else changes its place.
    fine = [(tongue, 'tongue')]
    if x.get('beard'): fine.append((locks(fit, 'beard'), 'locks'))
    if x.get('hair'): fine.append((locks(fit, 'hair', *x['hair']), 'locks'))
    if x.get('weed'): fine.append((kelp(fit, x['weed'], x.get('sunk', False)), 'kelp'))
    if fit.cords: fine.append((cords(fit), 'rope'))
    spec['swings'] = fit.swings; parts += new
    for o, k in parts + fine: look(o, k, spec)
    spec['order'] = [o.name.split('.')[0] for o, _ in parts]
    return parts, fine
