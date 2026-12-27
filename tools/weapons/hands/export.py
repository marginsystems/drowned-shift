"""Writes both arms, their bones and their grips into one file."""
import numpy as np

import rig
from arm import SIZE, smooth
from glb import File

FLIP = np.diag([-1.0, 1, 1, 1])


def mirrored(m):
    """A place on the right arm, seen in the mirror. The x axis of a bone turns round as well, so the axes stay right-handed."""
    return FLIP @ m @ FLIP


def trs(m):
    return [round(float(x), 6) for x in m[:3, 3]], [round(float(x), 6) for x in rig.quat(m[:3, :3])]


def grips(poses, side):
    """Each grip as the turn of every bone against its parent, and the place of `hold`."""
    out = {}
    for name, (q, hold) in poses.items():
        world = rig.pose(q, {'hold': None})
        bones = {}
        for i, n in enumerate(rig.NAMES):
            if n in ('hand', 'hold') or n.startswith(('wrist', 'forearm', 'twist')):
                continue
            m = np.linalg.inv(world[rig.PARENT[i]]) @ world[i]
            bones[n] = trs(mirrored(m) if side == 'L' else m)[1]
        at, turn = trs(mirrored(hold) if side == 'L' else hold)
        out[name] = {'hold': {'at': at, 'turn': turn}, 'bones': bones}
    return out


def write(path, parts, poses, tint, images=None, extra=None):
    """`tint(part, side)`: the colour of each corner, 0 to 1."""
    g = File(generator='tools/weapons/hands/build.py')
    g.doc['extensionsUsed'] = ['KHR_mesh_quantization']
    g.doc['extensionsRequired'] = ['KHR_mesh_quantization']
    material = {'name': 'arms', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.75}}
    if images:
        g.doc['extensionsUsed'].append('EXT_texture_webp')
        g.doc['extensionsRequired'].append('EXT_texture_webp')
        g.doc['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}]
        t = {k: g.add('textures', {'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': g.image(raw)}}}) for k, raw in images.items()}
        material['pbrMetallicRoughness'].update(baseColorTexture={'index': t['colour']}, metallicRoughnessTexture={'index': t['rough']}, roughnessFactor=1)
        material['normalTexture'] = {'index': t['normal']}
    g.add('materials', material)
    first = np.cumsum([0] + [len(p.p) for p in parts])
    place, normal = np.concatenate([p.p for p in parts]), np.concatenate([smooth(p) for p in parts])
    face = np.concatenate([p.f + a for p, a in zip(parts, first)])
    uv = np.concatenate([p.uv for p in parts]) / SIZE
    joint, weight = rig.four(rig.weights(place))
    shared = {'JOINTS_0': g.array(joint, 34962), 'WEIGHTS_0': g.array(weight, 34962, True)}
    flat = lambda uv: g.array(np.round(np.clip(uv, 0, 1) * 65535).astype('u2'), 34962, True)
    from arm import ROOM
    both = {'R': uv, 'L': uv.copy()}
    for p, a in zip(parts, first):
        if p.name == 'back':
            both['L'][a:a + len(p.p), 0] += (ROOM['back_L'][0] - ROOM['back'][0]) / SIZE
    top = {'name': 'arms', 'children': [], 'extras': {'grips': {s: grips(poses, s) for s in 'RL'}, **(extra or {})}}
    for side in 'RL':
        see = (lambda a: a * [-1, 1, 1]) if side == 'L' else (lambda a: a)
        base = len(g.doc['nodes'])
        inv = []
        for i, n in enumerate(rig.NAMES):
            local, world = rig.LOCAL[i], rig.REST[i]
            if side == 'L':
                local, world = mirrored(local), mirrored(world)
            at, turn = trs(local)
            node = {'name': f'{n}_{side}', 'translation': at, 'rotation': turn}
            kids = [base + j for j, q in enumerate(rig.PARENT) if q == i]
            if kids:
                node['children'] = kids
            g.add('nodes', node)
            inv.append(np.linalg.inv(world).T.ravel())
        skin = g.add('skins', {'joints': list(range(base, base + len(rig.NAMES))), 'skeleton': base, 'inverseBindMatrices': g.array(np.array(inv).astype('f4'))})
        at = {'POSITION': g.array(see(place).astype('f4'), 34962, bounds=True), 'NORMAL': g.array(np.round(see(normal) * 32767).astype('i2'), 34962, True), 'TEXCOORD_0': flat(both[side]), **shared}
        colour = np.concatenate([tint(p, side) for p in parts])
        at['COLOR_0'] = g.array(np.round(np.clip(np.c_[colour, np.ones(len(colour))], 0, 1) * 255).astype('u1'), 34962, True)
        index = face[:, ::-1] if side == 'L' else face
        mesh = g.add('meshes', {'name': f'arm_{side}', 'primitives': [{'attributes': at, 'indices': g.array(index.astype('u2').ravel(), 34963), 'material': 0}]})
        top['children'] += [base, g.add('nodes', {'name': f'arm_{side}', 'mesh': mesh, 'skin': skin})]
    g.doc['scenes'][0]['nodes'] = [g.add('nodes', top)]
    return g.save(path), len(place), len(face)
