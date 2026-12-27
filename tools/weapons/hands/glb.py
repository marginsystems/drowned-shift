"""Writes a glTF file from numpy arrays, and nothing that was not put in."""
import json
import struct

import numpy as np

KIND = {np.dtype('f4'): 5126, np.dtype('u4'): 5125, np.dtype('u2'): 5123, np.dtype('i2'): 5122, np.dtype('u1'): 5121, np.dtype('i1'): 5120}


class File:
    def __init__(self, **asset):
        self.doc = {'asset': {'version': '2.0', **asset}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [], 'accessors': [], 'bufferViews': [], 'buffers': []}
        self.data = bytearray()

    def blob(self, raw, target=None, stride=None):
        self.data += b'\0' * (-len(self.data) % 4)
        view = {'buffer': 0, 'byteOffset': len(self.data), 'byteLength': len(raw)}
        if target:
            view['target'] = target
        if stride:
            view['byteStride'] = stride
        self.data += raw
        return self.add('bufferViews', view)

    def add(self, what, thing):
        self.doc.setdefault(what, []).append(thing)
        return len(self.doc[what]) - 1

    def array(self, a, target=None, normalized=False, bounds=False):
        """One accessor. Corners are padded to four bytes, as the format asks for."""
        a = np.asarray(a)
        if a.ndim == 1:
            a = a[:, None]
        wide = a.shape[1] * a.itemsize
        pad = -wide % 4 if target == 34962 else 0
        raw = a.tobytes() if not pad else np.concatenate([np.ascontiguousarray(a).view(np.uint8).reshape(len(a), -1), np.zeros((len(a), pad), np.uint8)], 1).tobytes()
        out = {'bufferView': self.blob(raw, target, wide + pad if target == 34962 else None), 'componentType': KIND[a.dtype.newbyteorder('=')], 'count': len(a), 'type': {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}[a.shape[1]]}
        if normalized:
            out['normalized'] = True
        if bounds:
            out['min'], out['max'] = [float(x) if a.dtype.kind == 'f' else int(x) for x in a.min(0)], [float(x) if a.dtype.kind == 'f' else int(x) for x in a.max(0)]
        return self.add('accessors', out)

    def image(self, raw, mime='image/webp'):
        return self.add('images', {'bufferView': self.blob(raw), 'mimeType': mime})

    def save(self, path):
        self.doc['buffers'] = [{'byteLength': len(self.data)}]
        doc = {k: v for k, v in self.doc.items() if v or k in ('scene',)}
        text = json.dumps(doc, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        data = bytes(self.data) + b'\0' * (-len(self.data) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(text) + 8 + len(data)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(data), b'BIN\0') + data)
        return 12 + 8 + len(text) + 8 + len(data)
