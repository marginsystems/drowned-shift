"""Gullscare, the yard shotgun. From "Ithaca Model 37 Riot Shotgun" by 8sianDude, CC BY 4.0. Its idea: the gulls that steal from the drying racks."""
import math
import os
import sys
import numpy as np
from scipy import ndimage
import emblems
from engrave import Plate, smooth
from finish import Bench
from shop import N, Mesh, Paint, Sheet, lathe, loose, picture, read, rounder, scratches, tone, write
from yard import AXIS, BACK, TIP, twin

RAW = os.path.join(sys.argv[1], 'weapons/pump-gullscare')
TO = sys.argv[2]
D = N / 1500    # the notes on where things lie on the sheet are for a picture of 1500 dots
dots = lambda *v: [round(x * D) for x in v]

# ---------------------------------------------------------------- the pieces
raw = loose(read(os.path.join(RAW, 'scene.gltf'))['ithaca_m37_riot'])
# Keep the trigger, wrist and walnut forend in their original places.
SCALE = 0.967 / 8.361
raw.pos = (raw.pos - np.array([0, 0.400, 1.589])) * SCALE
PUMP, RECEIVER, STOCK, BARREL, CAP, BAND, GUARD, BUTT, BEAD, SAFETY, TUBE = range(11)
CARRIER, BOLT, BAR, SHELL = 12, 13, 26, 99
STAMP_Y, STAMP_R = 0.0338, 0.0142

# Nobody sees the inside of the receiver from close by: it gets a third of its place, and a shell gets the rest.
lo, hi = raw.uv.min(1) * 1500, raw.uv.max(1) * 1500
within = lambda x0, y0, x1, y1: (lo[:, 0] >= x0) & (lo[:, 1] >= y0) & (hi[:, 0] <= x1) & (hi[:, 1] <= y1)
inner = (raw.part == RECEIVER) & within(4, 762, 494, 1168)
y = raw.uv[inner][:, :, 1] * 1500
raw.uv[inner, :, 1] = (1165 - (1165 - y) * 0.38) / 1500
raw.part[inner] = INNER = 98
was = len(raw.pos)
raw = rounder(raw, np.isin(raw.part, (PUMP, STOCK, BARREL, CAP, BAND, GUARD, BUTT, BEAD, TUBE, 14, 15, 17, 18, 19)), 9e-5)
raw = rounder(raw, raw.part == BARREL, 2.5e-5)
# Seat the brass bead on the new ferrule, at the centre of the original sight line.
raw.pos[raw.part == BEAD, :, 1] += 0.0038
print(f'  {was} triangles, {len(raw.pos)} with round things round')
ROOM = (12, 772, 275, 1002)
hull = [(-0.0205, 0.0), (-0.0205, 0.0072), (-0.0212, 0.0088), (-0.0204, 0.0098), (0.0215, 0.0099), (0.0218, 0.0102), (0.0350, 0.0102), (0.0354, 0.0111), (0.0364, 0.0111), (0.0367, 0.0104), (0.0367, 0.0038), (0.03635, 0.00355), (0.03635, 0.00332), (0.0366, 0.00314), (0.0366, 0.0)]
shell = lathe(hull[::-1], 40, [v / 1500 for v in ROOM])
# A flat chart for the headstamp and primer. Unrolling a disc makes every
# scratch converge on its centre and squashes the letters at the edge.
cap = shell.pos[..., 2].min(1) >= 0.03635
shell.uv[cap] = (np.array([382, 888]) + shell.pos[cap, :, :2] * [8700, -8700]) / 1500
shell.part[:] = SHELL
HOME = np.array([-0.03, -0.12, -0.08])
shell.move(HOME)
mesh = Mesh.join(raw, shell)
sheet = Sheet(mesh)
print('  sheet laid out')

# ---------------------------------------------------------------- the pictures, without the real maker
at = lambda name: picture(os.path.join(RAW, 'textures', f'ithaca_m37_riot_{name}.png'))
p = Paint(at('baseColor'), at('normal'), at('metallicRoughness'))
# Maker, town, model and calibre on the barrel, once more on its inside; the serial number; the name on the butt plate.
p.wipe(*dots(1288, 1185, 1322, 1384), *dots(1288, 960))
p.wipe(*dots(1368, 1200, 1396, 1372), *dots(1368, 960))
p.wipe(*dots(1222, 1300, 1248, 1356), *dots(1222, 1180))
p.wipe(*dots(876, 1342, 896, 1408), *dots(786, 1342), soft=4)
# The inside of the receiver, in its smaller place.
a, b, c = dots(766, 1165, 4)
top = round((1165 - 399 * 0.38) * D)
x1 = dots(494)[0]
for k in ('base', 'rough', 'metal', 'shade', 'sx', 'sy'):
    v = getattr(p, k)
    was = v[a:b, c:x1].copy()
    v[top:b, c:x1] = was[np.linspace(0, len(was) - 1, b - top).round().astype(int)]
    v[a - 8:top, c:x1] = 0

pos, part = sheet.pos, sheet.part
X, Y, Z = pos[..., 0], pos[..., 1], pos[..., 2]
b = Bench(sheet, p)
broad, middle, small, along, edge = b.broad, b.middle, b.small, b.along, b.edge
steel = sheet.on & (p.metal > 0.5) & (part != SHELL) & (part != BEAD)
wood = sheet.on & (p.metal < 0.5) & np.isin(part, (PUMP, STOCK))
inside = b.inside
spot = lambda y, z: [0, (y - 0.400) * SCALE, (z - 1.589) * SCALE]
screws = np.array([[x, *spot(y, z)[1:], 0.0064] for y, z in ((0.587, 1.311), (0.571, 1.362), (0.398, 1.309), (0.369, 0.645)) for x in (-0.0165, 0.0165)])
b.wear(steel & (part != GUARD) & (part != BUTT), mesh, timber=mesh.pick(mesh.part == STOCK), holes=screws)
b.wear(steel & np.isin(part, (GUARD, BUTT)), mesh)
print('  worn edges found')

# ---------------------------------------------------------------- blued steel that has stood in salt air
hands = np.where(part == RECEIVER, smooth(0.0105, 0.0150, np.abs(X)) * smooth(0.0290, 0.0345, Y) * smooth(0.0465, 0.0420, Y), 0).astype(np.float32)
hands = np.maximum(hands, np.where(part == RECEIVER, smooth(0.012, -0.012, Y) * smooth(-0.185, -0.150, -np.abs(Z)) * 0.6, 0))
rub = np.where(np.isin(part, (TUBE, BAR)), smooth(-0.32, -0.27, Z) * 0.55 + 0.35, 0)
b.blued(steel, hands, rub, 0.35 * smooth(-0.55, -0.64, Z) * (part == BARREL) + 0.25 * (part == CAP) + 0.2 * (part == BAND))

# ---------------------------------------------------------------- the inside of the barrel: wiped bright, with soot at the mouth
bore = (part == BARREL) & inside
p.to(bore.astype(np.float32), tone('#6f6d69') * (1 + 0.25 * along[..., None]), np.clip(0.26 + 0.05 * along, 0.12, 1), 1.0)
p.to(bore * smooth(-0.560, -0.645, Z) * (0.35 + 0.3 * middle), tone('#1a1817'), 0.7, 0.4)
p.shade[bore] = smooth(-0.50, -0.645, Z[bore])
# The mouth itself is polished by every rag that went through it.
mouth = (part == BARREL) & (Z < -0.6425) & (np.abs(sheet.nor[..., 2]) > 0.5)
p.to(mouth * 0.9, tone('#b0aaa0'), 0.26, 1.0)

# ---------------------------------------------------------------- walnut
p.shade[wood & (part == PUMP)] = 1 - 0.6 * (1 - p.shade[wood & (part == PUMP)])
b.walnut(wood, mesh, (PUMP, STOCK), np.where(part == PUMP, 1.15 + 0.25 * middle, np.where(part == STOCK, 0.85 * smooth(0.085, 0.045, Z), 0)), worn=np.where(part == PUMP, 0.55, 1.0))

# ---------------------------------------------------------------- the emblem, cut into the left side
left = (part == RECEIVER) & (sheet.nor[..., 0] < -0.9) & ~inside
b.relief(emblems.gullscare(), left, (Z + 0.1050) * 1000, (Y - 0.0131) * 1000)
# One more fish on the top, behind the matted rib: the eye rests there, from the hip and over the bead.
b.relief(emblems.bait(), (part == RECEIVER) & (sheet.nor[..., 1] > 0.55) & ~inside, (Z + 0.0425) * 1000, X * -1000)
print('  the gull is in')

# ---------------------------------------------------------------- where the maker's name was, the owner's
words = Plate(84, 9, 24)
words.engrave(words.text('COMPANY PROPERTY · YARD GUN No. 3', 0, 1.9, 2.4, gap=0.16), 0.34, 1.1)
words.engrave(words.text('FOR GULLS ONLY', 0, -2.1, 2.4, gap=0.32), 0.34, 1.1)
arc = np.arcsin(np.clip((Y - STAMP_Y) / STAMP_R, -1, 1)) * STAMP_R
b.letters(words, (part == BARREL) & (sheet.nor[..., 0] < -0.3) & ~inside, (Z + 0.2345) * 1000, (arc - 0.0035) * 1000)
# On the right side somebody has painted what it is booked under.
sign = Plate(70, 26, 24)
sign.touch = ndimage.gaussian_filter(np.maximum(sign.text('YARD', -9.0, 0.0, 9.5, 'stardos-stencil.woff2', gap=0.7), sign.text('3', 22.0, 0.0, 15.0, 'stardos-stencil.woff2')), 1.2)
b.stencil(sign, (part == RECEIVER) & (sheet.nor[..., 0] > 0.9) & ~inside, -(Z + 0.112) * 1000, (Y - 0.0131) * 1000, 0.02)

# Someone kept count with a gutting knife: one little gull for each, by the cheek.
count = Plate(62, 30, 24)
r = np.random.default_rng(3)
for i in range(17):
    x, y0 = -25 + (i % 6) * 8.6 + r.normal(0, 1.3), 7.6 - (i // 6) * 7.2 + r.normal(0, 1.2)
    g, t = 3.2 + r.normal(0, 0.45), r.normal(0, 0.22)
    turn = lambda a, b: (x + a * math.cos(t) - b * math.sin(t), y0 + a * math.sin(t) + b * math.cos(t))
    for s in (-1, 1):
        count.stroke([turn(0, -1.1), turn(s * g * 0.42, 1.3 + r.normal(0, 0.15)), turn(s * g, 0.2 + r.normal(0, 0.3))], 1.25, 0.75, (0.75, 0.05))
way = np.array([-0.80, 0.60])   # it looks up and to the left
comb = (part == STOCK) & (sheet.nor[..., 0] * way[0] + sheet.nor[..., 1] * way[1] > 0.35) & wood
b.carved(count, comb, (Z - 0.100) * 1000, (X * 0.60 + Y * 0.80 + 0.0165) * 1000)

# ---------------------------------------------------------------- brass bead, and a shell for gulls
high = b.high
b.brass(part == BEAD)
s = part == SHELL
z, a = Z - HOME[2], np.arctan2(Y - HOME[1], X - HOME[0])
r = np.hypot(X - HOME[0], Y - HOME[1])
paper, head = s & (z < 0.0213), s & (z >= 0.0213)
p.sx[s], p.sy[s], p.shade[s] = 0, 0, 1
p.to(paper.astype(np.float32), tone('#8e2217') * (1 + 0.16 * middle + 0.10 * small)[..., None], 0.52 + 0.08 * middle, 0.0)
b.brass(head)
high = np.where(paper & (r > 0.0090), 6e-5 * np.cos(a * 46), high)
fold = paper & (r < 0.0078)
high = np.where(fold, -7e-4 * smooth(0.55, 1, np.abs(np.cos(a * 3))) * smooth(0, 0.004, r) - 5e-4 * smooth(0.003, 0, r), high)
p.shade = np.where(fold, 1 - 0.6 * smooth(0.6, 1, np.abs(np.cos(a * 3))), p.shade)
face = head & (z > 0.0362)
p.to((face & (r < 0.0033)).astype(np.float32), tone('#8a8279'), 0.35, 1.0)
high = np.where(face, -2.5e-4 * np.exp(-((r - 0.0035) / 0.00035) ** 2), high)
label = Plate(63, 34, 24)
label.touch = np.maximum(label.text('GULL', 0, 4.0, 6.0, 'stardos-stencil.woff2', gap=0.6), label.text('YARD LOAD · No. 4', 0, -4.2, 2.4, gap=0.3))
_, touch, *_ = b.lay(label, paper & (r > 0.0090), z * 1000, (math.pi * 0.86 - np.where(a < -math.pi * 0.14, a + 2 * math.pi, a)) * 9.9)
p.to(smooth(0.3, 0.7, touch) * np.clip(0.82 + 0.4 * small, 0, 1), tone('#16110e'), 0.6, 0.0)
scuff = scratches(900, 200, 9) * s
p.to(scuff * 0.25, tone('#c9a36a'), 0.5)

# The visible heads read from the breech when a shell has seated.
stamp = Plate(22, 22, 24)
stamp.engrave(stamp.text('G U L L', 0, 6.4, 2.25), 0.34, 1.7)
stamp.engrave(stamp.text('YARD   12', 0, -6.2, 2.1, gap=0.08), 0.34, 1.7)
for side in [-1, 1]:
    stamp.engrave(stamp.text('•', side * 7.25, 0, 3.25), 0.34, 1.7)
b.high = np.where(face, high - 0.00013 * np.exp(-((r - 0.00965) / 0.00015) ** 2), high)
b.letters(stamp, face, (X - HOME[0]) * 1000, (Y - HOME[1]) * 1000, tint='#513317')
p.shade[face & (r > 0.0032) & (r < 0.00375)] *= 0.4

# ---------------------------------------------------------------- done
pictures = b.pictures()
frame = (RECEIVER, INNER, CARRIER, BOLT, 20)
stock = (STOCK, GUARD, BUTT, SAFETY, 14, 15, 16, 17, 18, 19, 21, 23, 24, 25, 27)
nodes = twin(mesh.pick(np.isin(mesh.part, frame)), mesh.pick(np.isin(mesh.part, stock)),
             mesh.pick(mesh.part == PUMP), mesh.pick(mesh.part == BEAD))
nodes['shell'] = (mesh.pick(mesh.part == SHELL), HOME)
write(TO, 'pump', nodes, dict(sight=(0, 0.0525, -0.16), muzzle=(0, AXIS, TIP), eject=(0, AXIS, BACK)), pictures, (93, 94, 89))
