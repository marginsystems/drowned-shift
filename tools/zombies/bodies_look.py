# What sixty years under water did to them: the shaders that are baked into the atlas.
import bpy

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
        v = s.n('TexVoronoi', feature='DISTANCE_TO_EDGE'); s.put(v.inputs['Vector'], warp.outputs[0]); v.inputs['Scale'].default_value = scale
        return s.step(v.outputs['Distance'], width, 0)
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
    g = G(m); base = g.image(d) if d else None; z = g.z(); height = None; tint = spec['tint'].get(kind, (.1, .1, .1))
    big = g.noise(3.1, 5, off=sd); mid = g.noise(14, 6, .62, off=sd + 3); fine = g.noise(90, 5, .6, off=sd + 5)
    if kind == 'skin':
        lum = g.grey(base); pale = g.mix(.74, base, g.mix(g.step(lum, .05, .5), (.05, .055, .06), (.52, .56, .50)))
        livid = g.mix(g.math('MULTIPLY', g.step(big, .46, .68), .55), pale, (.17, .13, .19), 'MIX')
        green = g.mix(g.math('MULTIPLY', g.step(mid, .5, .72), .42), livid, (.17, .22, .13))
        vein = g.math('MULTIPLY', g.math('MULTIPLY', g.veins(26, .055), g.step(big, .38, .6)), .62); c = g.mix(vein, green, (.05, .06, .11))
        eye = [J['head'].lerp(J['top'], .30)]; eyes = spec['eyes']
        for e in eyes: c = g.mix(g.math('MULTIPLY', g.near(e, .012, .036), .86), c, (.022, .016, .022))
        c = g.mix(g.math('MULTIPLY', g.near(spec['mouth'], .008, .034), .7), c, (.05, .02, .03))
        for s in 'lr': c = g.mix(g.math('MULTIPLY', g.near(J['hand_' + s] + (J['hand_' + s] - J['lowerarm_' + s]) * .72, .03, .11), .72), c, (.045, .04, .045))
        color = g.mix(g.math('MULTIPLY', g.step(g.math('ADD', z, g.math('MULTIPLY', big, .5)), .75, .15), .6), c, (.05, .055, .035))
        rough = g.math('ADD', .30, g.math('MULTIPLY', g.step(mid, .35, .7), .28)); height = g.math('ADD', g.math('MULTIPLY', mid, .5), g.math('ADD', g.math('MULTIPLY', fine, .16), g.math('MULTIPLY', vein, .35))); dist = .004
    elif kind == 'eyes':
        color = g.mix(.93, base, g.mix(g.step(mid, .4, .65), (.62, .66, .60), (.40, .42, .36))); rough = .07; height = None; dist = 0
    elif kind == 'teeth':
        color = g.mix(.75, base, g.mix(g.step(fine, .4, .6), (.22, .19, .11), (.07, .05, .03))); rough = .25; dist = 0
    else:
        lum = g.step(g.grey(base), 0, .62) if base and kind != 'cotton' else .6 # the cotton shirt has a print: plain cloth instead
        shade = g.mix(lum, tuple(x * .22 for x in tint), tuple(min(1, x * 1.35) for x in tint)); fade = g.mix(g.math('MULTIPLY', g.step(big, .45, .7), .4), shade, tuple(.5 * x + .5 * sum(tint) / 3 for x in tint))
        rot = g.mix(g.math('MULTIPLY', g.step(mid, .52, .74), .75), fade, (.035, .045, .022))
        silt = g.step(g.math('ADD', z, g.math('MULTIPLY', big, .55)), .85, .25); color = g.mix(g.math('MULTIPLY', silt, .62), rot, (.06, .052, .036))
        slime = g.math('MULTIPLY', g.step(g.noise(7, 6, .7, stretch=(1, 1, .25), off=sd + 11), .56, .7), .8); color = g.mix(slime, color, (.03, .042, .015))
        gloss = dict(oilskin=.24, rubber=.22, boots=.22, wool=.62, cotton=.42, canvas=.46, felt=.7).get(kind, .5)
        rough = g.math('ADD', gloss, g.math('MULTIPLY', g.step(mid, .4, .7), .22)); fold = g.noise(9, 3, .5, stretch=(1, 1, .45), off=sd + 17)
        weave = dict(oilskin=.03, rubber=.03, boots=.04, wool=.22, cotton=.12, canvas=.14, felt=.2).get(kind, .1)
        height = g.math('ADD', g.math('MULTIPLY', fold, 1.6), g.math('ADD', g.math('MULTIPLY', fine, weave), g.math('MULTIPLY', slime, .25))); dist = .011
    ao = g.n('AmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = .12; aov = g.math('POWER', ao.outputs['AO'], 1.4)
    color = g.mix(g.math('MULTIPLY', g.math('SUBTRACT', 1, aov), .55), color, (.01, .01, .012))
    e = g.n('Emission', 'E_COLOR'); g.put(e.inputs[0], color)
    orm = g.n('CombineColor'); g.put(orm.inputs[0], aov); g.put(orm.inputs[1], rough); orm.inputs[2].default_value = 0
    e2 = g.n('Emission', 'E_ORM'); g.put(e2.inputs[0], orm)
    b = g.n('BsdfPrincipled', 'BSDF'); g.put(b.inputs['Roughness'], rough); nor = None
    if n:
        x = g.n('NormalMap', uv_map='src'); g.put(x.inputs['Color'], g.image(n, True)); nor = x.outputs[0]
    if height is not None:
        x = g.n('Bump'); x.inputs['Distance'].default_value = dist; x.inputs['Strength'].default_value = 1; g.put(x.inputs['Height'], height); g.put(x.inputs['Normal'], nor); nor = x.outputs[0]
    g.put(b.inputs['Normal'], nor); g.put(b.inputs['Base Color'], color); out = g.n('OutputMaterial', 'OUT'); g.put(out.inputs[0], b)

def dress(parts, spec):
    eyes = next(o for o, k in parts if k == 'eyes'); L = [v.co for v in eyes.data.vertices if v.co.x > 0]; c = sum(L[1:], L[0].copy()) / len(L)
    spec['eyes'] = [c.copy(), c.copy()]; spec['eyes'][1].x *= -1
    teeth = next(o for o, k in parts if k == 'teeth'); T = [v.co for v in teeth.data.vertices]; t = sum(T[1:], T[0].copy()) / len(T); t.y = min(v.y for v in T) - .008; spec['mouth'] = t
    for o, k in parts: look(o, k, spec)
    return parts
