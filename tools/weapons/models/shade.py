"""How much of the sky each dot of the sheet sees, baked with Cycles: python shade.py <in.npz> <out.npy>. Called by shop.shaded(). Needs `pip install bpy`."""
import sys
import bpy
import numpy as np

d = np.load(sys.argv[1])
pos, uv, size = d['pos'], d['uv'], int(d['size'])
bpy.ops.wm.read_factory_settings(use_empty=True)
n = len(pos)
m = bpy.data.meshes.new('gun')
m.from_pydata(pos.reshape(-1, 3).tolist(), [], np.arange(n * 3).reshape(-1, 3).tolist())
layer = m.uv_layers.new(name='uv')
flat = uv.reshape(-1, 2).copy()
flat[:, 1] = 1 - flat[:, 1]
layer.data.foreach_set('uv', flat.ravel().astype('f4'))
m.normals_split_custom_set(d['nor'].reshape(-1, 3).tolist())
o = bpy.data.objects.new('gun', m)
bpy.context.scene.collection.objects.link(o)
bpy.context.view_layer.objects.active = o
o.select_set(True)
im = bpy.data.images.new('shade', size, size, float_buffer=True, is_data=True)
mat = bpy.data.materials.new('gun')
mat.use_nodes = True
node = mat.node_tree.nodes.new('ShaderNodeTexImage')
node.image = im
mat.node_tree.nodes.active = node
m.materials.append(mat)
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.cycles.device, s.cycles.samples = 'CPU', int(d['samples'])
s.render.threads_mode, s.render.threads = 'FIXED', 2
s.world = bpy.data.worlds.new('sky')
s.world.light_settings.distance = float(d['reach'])
bpy.ops.object.bake(type='AO', margin=4)
a = np.empty(size * size * 4, 'f4')
im.pixels.foreach_get(a)
np.save(sys.argv[2], a.reshape(size, size, 4)[::-1, :, 0])
