"""The oilskin sleeve: a stiff coated cloth, pushed together over the forearm by Blender's cloth, so that its folds are real ones."""
import bpy
import numpy as np

from frame import *  # noqa: F401,F403

ROWS, ROUND = 150, 108
TOP, END = -0.058, -0.400


def middle(y):
    """The middle of the forearm at height y."""
    return np.stack([np.full_like(y, 0.0025), y, np.interp(y, [-0.06, -0.01], [0.0095, 0.0055])], -1)


def wide(y):
    """Half the width of the sleeve as it was sewn: wide enough for a pullover under it."""
    return np.interp(y, [-0.40, -0.30, -0.16, TOP], [0.0620, 0.0580, 0.0515, 0.0450])


def arm(y):
    """What the sleeve lies on: the forearm in a woollen pullover, (across, through)."""
    a = np.interp(y, [-0.40, -0.28, -0.20, -0.12, -0.085, -0.05], [0.0480, 0.0455, 0.0425, 0.0405, 0.0405, 0.0400])
    return a, a * 0.88


def ring(y, r, n, flat=1.0):
    a = np.linspace(-np.pi, np.pi, n, endpoint=False)
    return middle(y)[:, None] + np.stack([np.sin(a)[None] * r[:, None], np.zeros((len(y), n)), np.cos(a)[None] * r[:, None] * flat], -1)


def tube(name, grid):
    r, n = grid.shape[:2]
    i = np.arange(r * n).reshape(r, n)
    j = np.roll(i, -1, 1)
    f = np.stack([i[:-1], i[1:], j[1:], j[:-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(name)
    me.from_pydata(grid.reshape(-1, 3).tolist(), [], f.tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def fold(squeeze=0.24, turn=0.45, frames=70, seed=5):
    """The folded sleeve as rings of points, (ROWS, ROUND, 3), from the hem at the wrist to the elbow."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.frame_start, s.frame_end = 1, frames
    y = np.linspace(-0.03, -0.44, 60)  # downwards, so that its faces look out: cloth only stops at the outside
    a, b = arm(y)
    solid = tube('arm', ring(y, a, 48, 0.88))
    solid.modifiers.new('hit', 'COLLISION')
    solid.collision.thickness_outer = 0.0015
    solid.collision.cloth_friction = 12
    # Sewn longer than the way from wrist to elbow; the elbow end is pushed towards the hand and turned a little.
    long = (TOP - END) * (1 + squeeze)
    t = np.linspace(0, 1, ROWS)
    y0 = TOP - t * long
    r = np.interp(t, np.linspace(0, 1, 40), wide(TOP - np.linspace(0, 1, 40) * (TOP - END)))
    grid = ring(y0, r, ROUND)
    rng = np.random.default_rng(seed)
    way = grid - middle(y0)[:, None]
    # Cloth that was creased before: a few broad dents to start from.
    ang = np.linspace(0, 2 * np.pi, ROUND, endpoint=False)
    dent = sum(rng.uniform(0.3, 1) * np.sin(k * ang[None] + rng.uniform(5, 40) * t[:, None] * rng.choice([-1, 1]) + rng.uniform(0, 6.3)) for k in (1, 2, 2, 3, 3, 4))
    grid = grid + way * 0.010 * dent[..., None] * np.minimum(1, t[:, None, None] * 8)
    ob = tube('sleeve', grid)
    g = ob.vertex_groups.new(name='pin')
    idx = np.arange(ROWS * ROUND).reshape(ROWS, ROUND)
    g.add(idx[-2:].ravel().tolist(), 1.0, 'REPLACE')
    g.add(idx[:3].ravel().tolist(), 0.35, 'REPLACE')
    ob.shape_key_add(name='rest')
    k = ob.shape_key_add(name='worn')
    move = np.clip((t - 0.0) * 1.0, 0, 1)
    y1 = y0 + move * squeeze * (TOP - END)
    a = turn * move
    c0, c1 = middle(y0), middle(y1)
    d = grid - c0[:, None]
    ca, sa = np.cos(a)[:, None], np.sin(a)[:, None]
    worn = c1[:, None] + np.stack([d[..., 0] * ca + d[..., 2] * sa, d[..., 1], -d[..., 0] * sa + d[..., 2] * ca], -1)
    k.data.foreach_set('co', worn.reshape(-1).astype('f4'))
    k.value = 0
    k.keyframe_insert('value', frame=1)
    k.value = 1
    k.keyframe_insert('value', frame=int(frames * 0.6))
    m = ob.modifiers.new('cloth', 'CLOTH')
    c = m.settings
    c.quality = 12
    c.mass = 0.35
    c.air_damping = 2
    c.tension_stiffness = c.compression_stiffness = 80
    c.shear_stiffness = 25
    c.bending_stiffness = 400
    c.tension_damping = c.compression_damping = 15
    c.shear_damping = 10
    c.bending_damping = 5.0
    c.vertex_group_mass = 'pin'
    c.pin_stiffness = 1.0
    h = m.collision_settings
    h.collision_quality = 2
    h.distance_min = 0.0015
    h.use_self_collision = True
    h.self_distance_min = 0.0012
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    # The forearm is held level, back of the hand up.
    s.gravity = (0, 0, -6)
    for i in range(1, frames + 1):
        s.frame_set(i)
        if i % 10 == 0:
            print('cloth, frame', i, flush=True)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    p = np.empty(ROWS * ROUND * 3, 'f4')
    ev.data.vertices.foreach_get('co', p)
    return p.reshape(ROWS, ROUND, 3).astype(float)
