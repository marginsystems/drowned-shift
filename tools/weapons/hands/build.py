"""Builds public/weapons/arms.glb. From the root of the repository:

    git clone --depth 1 --single-branch -b raw-models https://github.com/marginsystems/drowned-shift-private-assets.git /tmp/raw-models
    python3.13 -m venv /tmp/arms && /tmp/arms/bin/pip install bpy==5.1.2 scipy scikit-image pillow
    /tmp/arms/bin/python tools/weapons/hands/build.py /tmp/raw-models /tmp/arms-work

The second folder keeps the leather it downloads and the slow steps: `sleeve.pkl` (the cloth, 3 minutes) and `grips.pkl` (the grips, 1 minute). Delete one
of them after a change to `sleeve.py` or `grips.py`. Neither folder may lie in the repository: the raw model is not ours to pass on as it is.
"""
import os
import pickle
import sys
import urllib.request
from concurrent.futures import ProcessPoolExecutor

import bpy  # noqa: F401  first, or mathutils is not there
import numpy as np

import arm
import export
import grips
import paint
import sleeve

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../public/weapons/arms.glb')
LEATHER = 'https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/fabric_leather_02/fabric_leather_02_{}_2k.png'


def scans(folder):
    """The leather of Poly Haven (CC0)."""
    for name, short in (('Diffuse', 'diff'), ('Displacement', 'disp'), ('Rough', 'rough')):
        path = os.path.join(folder, f'fabric_leather_02_{name}_2k.png')
        if not os.path.exists(path):
            ask = urllib.request.Request(LEATHER.format(short), headers={'User-Agent': 'Mozilla/5.0'})
            # Under its real name only when it is whole: a file cut off by the network must not stay for the next run.
            with urllib.request.urlopen(ask) as a, open(path + '.part', 'wb') as b:
                b.write(a.read())
            os.replace(path + '.part', path)


def kept(path, make):
    if not os.path.exists(path):
        made = make()
        with open(path, 'wb') as f:
            pickle.dump(made, f)
    with open(path, 'rb') as f:
        return pickle.load(f)


def one(job):
    name, pads, begin = job
    g = grips.table()[name]
    # Beside another hand there is little room, and from a start moved at random it ends on the wrong side of it.
    q, hold, _ = g.solve(pads, 1 if g.over else 3, begin=begin)
    gaps, deep, _, _ = g.measure(pads, q, hold)
    print(f'{name:15s} deepest {deep:.1f} mm, widest gap {max(gaps[k] for k in gaps if g.touch.get(k, 1) > 0):.1f} mm', flush=True)
    return name, (q, hold)


def fit(parts, done):
    """All grips. Those that start from another one wait for it."""
    pads, table = grips.Pads(parts), grips.table()
    with ProcessPoolExecutor(4) as pool:
        while set(table) - set(done):
            ready = [(k, pads, done.get(g.like or g.over)) for k, g in table.items() if k not in done and (g.like or g.over or None) in (None, *done)]
            if not ready:
                raise ValueError(f'These grips start from one that is not there, or from each other: {sorted(set(table) - set(done))}')
            done.update(pool.map(one, ready))
    return done


def main(raw, work):
    os.makedirs(work, exist_ok=True)
    scans(work)
    parts, true = arm.build(raw, kept(os.path.join(work, 'sleeve.pkl'), sleeve.fold))
    path = os.path.join(work, 'grips.pkl')
    poses = fit(parts, kept(path, dict))
    with open(path, 'wb') as f:
        pickle.dump(poses, f)
    poses = {**poses, 'open': (grips.OPEN, np.eye(4))}
    colour, normal, rough = paint.sheet(parts, raw, work, true)
    dull = np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1)
    images = {'colour': paint.webp(colour, 86), 'normal': paint.webp(normal, 88), 'rough': paint.webp(dull, 80, 1024)}
    size, corners, faces = export.write(OUT, parts, poses, arm.tint, images)
    print(f'{size} bytes, {corners} corners and {faces} faces for each arm; textures:', {k: len(v) for k, v in images.items()})


if __name__ == '__main__':
    main(*sys.argv[1:3])
