"""The arm we start from: one of the two in the raw model, at life size, in the space of the hand.

    y from the wrist to the knuckles, z out of the back of the hand, x so that both make a right-handed system: for the right hand that is away from
    the thumb. The origin is the middle of the wrist. All lengths in metres.
"""
import json
import os

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
NAME = 'hands/first-choice-exactly'
#: The model is a metre long. This makes the hand 19 cm from the wrist to the tip of the middle finger: a big man's.
SCALE = 0.46
#: Where the wrist is in the model, once it is scaled.
WRIST = np.array([0.0125, 0.034, 0.0045])


def load(raw):
    """Corners, normals, texture places and faces of the right arm."""
    at = os.path.join(raw, NAME)
    g = json.load(open(os.path.join(at, 'scene.gltf')))
    data = open(os.path.join(at, 'scene.bin'), 'rb').read()

    def read(i):
        a = g['accessors'][i]
        v = g['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        t = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']])
        first, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or n * t.itemsize
        return np.ndarray((a['count'], n), t, data, first, (step, t.itemsize)).copy()

    p = g['meshes'][0]['primitives'][0]
    place, normal, uv, face = read(p['attributes']['POSITION']), read(p['attributes']['NORMAL']), read(p['attributes']['TEXCOORD_0']), read(p['indices']).reshape(-1, 3)
    m = np.eye(4)
    for node in g['nodes'][:5]:
        m = m @ np.array(node.get('matrix', np.eye(4).ravel()), float).reshape(4, 4).T
    place, normal = place @ m[:3, :3].T + m[:3, 3], normal @ m[:3, :3].T
    # The file holds both hands, one on each side of z = 0.
    face = face[(place[face, 2] < 0).all(1)]
    used, face = np.unique(face, return_inverse=True)
    place, normal, uv = place[used], normal[used], uv[used]
    turn = lambda a: np.stack([-a[:, 2], a[:, 1], a[:, 0]], 1)
    place = turn(place) * SCALE
    place[:, 0] -= 0.2975 * SCALE
    normal = turn(normal)
    return place - WRIST, normal / np.linalg.norm(normal, axis=1)[:, None], uv, face.reshape(-1, 3)


def picture(raw, name):
    return np.asarray(Image.open(os.path.join(raw, NAME, 'textures', f'Material.001_{name}.png')).convert('RGB'))


def weld(place, face, digits=6):
    """The same corners without the cuts of the texture: which corner each one is, their places and the faces."""
    _, first, same = np.unique(np.round(place, digits), axis=0, return_index=True, return_inverse=True)
    return same.ravel(), place[first], same.ravel()[face]
