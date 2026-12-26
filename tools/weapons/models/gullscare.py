"""Gullscare, the yard shotgun. From "Ithaca Model 37 Riot Shotgun" by 8sianDude, CC BY 4.0. Its idea: the gulls that steal from the drying racks."""
import math
import os
import sys
import numpy as np
from scipy import ndimage
import emblems
from engrave import Plate, smooth
from shop import N, OUT, Mesh, Paint, Sheet, field, lathe, loose, mix, noise, picture, read, scratches, tone, write

RAW = os.path.join(sys.argv[1], 'weapons/pump-gullscare')
TO = sys.argv[2] if len(sys.argv) > 2 else os.path.join(OUT, 'pump.glb')
D = N / 1500    # the notes on where things lie on the sheet are for a picture of 1500 dots
dots = lambda *v: [round(x * D) for x in v]

# ---------------------------------------------------------------- the pieces
raw = loose(read(os.path.join(RAW, 'scene.gltf'))['ithaca_m37_riot'])
# 0.967 m long, as it was. The trigger, the pump and the barrel lie where the hands look for them.
SCALE = 0.967 / 8.361
raw.pos = (raw.pos - np.array([0, 0.400, 1.589])) * SCALE
PUMP, RECEIVER, STOCK, BARREL, CAP, BAND, GUARD, BUTT, BEAD, SAFETY, TUBE = range(11)
CARRIER, BOLT, BAR, SHELL = 12, 13, 26, 99
TUBE_Y, BORE_Y, BORE_R = 0.0, 0.0338, 0.0142

# Nobody sees the inside of the receiver from close by: it gets a third of its place, and a shell gets the rest.
lo, hi = raw.uv.min(1) * 1500, raw.uv.max(1) * 1500
within = lambda x0, y0, x1, y1: (lo[:, 0] >= x0) & (lo[:, 1] >= y0) & (hi[:, 0] <= x1) & (hi[:, 1] <= y1)
inner = (raw.part == RECEIVER) & within(4, 762, 494, 1168)
y = raw.uv[inner][:, :, 1] * 1500
raw.uv[inner, :, 1] = (1165 - (1165 - y) * 0.38) / 1500
ROOM = (12, 772, 484, 1002)
hull = [(-0.0205, 0.0), (-0.0205, 0.0072), (-0.0212, 0.0088), (-0.0204, 0.0098), (0.0215, 0.0099), (0.0218, 0.0102), (0.0350, 0.0102), (0.0354, 0.0111), (0.0364, 0.0111), (0.0367, 0.0104), (0.0367, 0.0036), (0.0364, 0.0034), (0.0364, 0.0)]
shell = lathe(hull, 40, [v / 1500 for v in ROOM])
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
steel = sheet.on & (p.metal > 0.5) & (part != SHELL) & (part != BEAD)
wood = sheet.on & (p.metal < 0.5) & np.isin(part, (PUMP, STOCK))
inside = sheet.on & (p.shade < 0.25)
high = np.zeros((N, N), np.float32)     # what is cut or worn away, in metres

broad, middle, small = field(sheet, 0.06, 4, 1), field(sheet, 0.014, 4, 2), field(sheet, 0.0035, 3, 3)
along = np.zeros((N, N), np.float32)    # streaks that run along the gun
half = pos[::2, ::2] * np.array([1, 1, 0.045])
on = sheet.on[::2, ::2]
v = np.zeros(on.shape, np.float32)
v[on] = noise(half[on], 0.0035, 3, 4)
along = np.repeat(np.repeat(v, 2, 0), 2, 1)
points, much = sheet.edges(30, only=~np.isin(mesh.part, (SHELL, BEAD)) & ~np.r_[inner, np.zeros(len(shell.pos), bool)])
edge = sheet.near(points, much, steel & ~inside, 0.0050)
print('  worn edges found')

# ---------------------------------------------------------------- blued steel that has stood in salt air
k = steel.astype(np.float32)
own = p.base.copy()
blue = mix(tone('#2b3038'), tone('#33302f'), smooth(-0.3, 0.7, broad)[..., None]) * (1 + 0.22 * middle + 0.10 * small)[..., None]
p.to(k, blue * (0.35 + 0.65 * np.clip(own / tone('#40403e'), 0.3, 2.2)), np.clip(0.37 + 0.10 * middle + 0.05 * small + 0.4 * (p.rough - 0.44), 0.2, 0.9), 1.0)
# Thin where it is carried and gone where it is touched: first grey, then bare.
hands = np.zeros((N, N), np.float32)
hands = np.maximum(hands, np.where(part == RECEIVER, smooth(0.012, -0.012, Y) * smooth(-0.185, -0.150, -np.abs(Z)) * 0.6, 0))
rub = np.where(np.isin(part, (TUBE, BAR)), smooth(-0.32, -0.27, Z) * 0.55 + 0.35, 0) * smooth(-0.2, 0.9, along)
grey = np.clip(smooth(0.05, 0.9, edge) * 0.75 + rub + hands * smooth(-0.1, 0.8, middle) * 0.5, 0, 1) * k * ~inside
p.to(grey * 0.62, tone('#6c6a66'), 0.36)
bare = smooth(0.62, 0.80, edge + 0.20 * middle + 0.16 * small) * k
bare = np.maximum(bare, smooth(0.75, 1.25, rub * 1.4 + along * 0.55) * k * ~inside * np.isin(part, (TUBE, BAR)))
p.to(bare, tone('#a8a39a') * (1 + 0.12 * small[..., None]), 0.30 + 0.08 * small)
high -= bare * 1.2e-5
# Hair scratches.
hair = scratches(2600, 330, 1) * k
p.to(hair * 0.30, tone('#8d8a84'), 0.42)
high -= hair * 0.8e-5
# Rust: a freckle here and there, more where salt water has run and nobody wipes.
damp = np.clip(0.35 + 0.5 * broad + 0.35 * smooth(-0.55, -0.64, Z) * (part == BARREL) + 0.25 * (part == CAP) + 0.2 * (part == BAND) + 0.3 * smooth(0.9, 0.4, p.shade), 0, 1)
rust = smooth(0.80, 1.05, damp * 0.75 + small * 0.55 + middle * 0.35) * k * ~inside * (1 - bare)
p.to(rust * 0.85, mix(tone('#4a2c1a'), tone('#7a4526'), smooth(0, 1, small)[..., None]), 0.86, 0.15)
high -= rust * (2.0e-5 + 2.5e-5 * smooth(0, 1, small))
# Old oil and dirt in the corners.
dirt = np.clip(smooth(0.85, 0.35, p.shade) + 0, 0, 1) * k * ~inside
p.to(dirt * 0.55, tone('#15120f'), 0.62, 0.6)

# ---------------------------------------------------------------- the inside of the barrel: wiped bright, with soot at the mouth
bore = (part == BARREL) & inside
p.to(bore.astype(np.float32), tone('#6f6d69') * (1 + 0.25 * along[..., None]), np.clip(0.26 + 0.05 * along, 0.12, 1), 1.0)
p.to(bore * smooth(-0.560, -0.645, Z) * (0.35 + 0.3 * middle), tone('#1a1817'), 0.7, 0.4)
p.shade[bore] = smooth(-0.50, -0.645, Z[bore])
# The mouth itself is polished by every rag that went through it.
mouth = (part == BARREL) & (Z < -0.6425) & (np.abs(sheet.nor[..., 2]) > 0.5)
p.to(mouth * 0.9, tone('#b0aaa0'), 0.26, 1.0)

# ---------------------------------------------------------------- walnut
w = wood.astype(np.float32)
light = p.base.mean(-1, keepdims=True)
p.base = np.where(wood[..., None], mix(p.base, light * np.array([1.62, 0.98, 0.56]), 0.35) * 1.28 * (1 + 0.18 * broad[..., None]), p.base)
p.rough = np.where(wood, np.clip(0.50 + 0.10 * broad + 0.8 * (p.rough - 0.47), 0.24, 0.9), p.rough)
points, much = sheet.edges(24, only=np.isin(mesh.part, (PUMP, STOCK)))
rim = sheet.near(points, much, wood, 0.0040)
# Hands have made it dark and smooth on the pump and at the wrist, the finish is gone on the edges.
grip = np.where(part == PUMP, 0.75, np.where(part == STOCK, smooth(0.085, 0.045, Z), 0)) * smooth(-0.9, 0.5, middle)
p.base *= (1 - 0.34 * grip * w)[..., None]
p.rough -= 0.15 * grip * w
pale = smooth(0.45, 0.85, rim + 0.25 * middle + 0.15 * small) * w
p.to(pale * 0.55, tone('#a07a50') * (1 + 0.2 * small[..., None]), 0.66)
grime = np.clip(1 - p.shade, 0, 1) * w
p.to(np.clip(grime * 1.4, 0, 0.85), tone('#1d120a'), 0.68)
nicks = scratches(500, 150, 5, along=0.3, thin=2) * w
p.to(nicks * 0.45, tone('#2c1a0f'), 0.7)
high -= nicks * 5e-5

# ---------------------------------------------------------------- the emblem, cut into the left side
from scipy.ndimage import map_coordinates


def lay(plate, where, a, b, turn=0.0):
    """A plate on the gun. a, b: millimetres to the right and up from its middle, for every dot. Returns height (m), touch and what belongs to it."""
    c, s = math.cos(turn), math.sin(turn)
    a, b = a[where], b[where]
    q = plate.px(np.stack([a * c + b * s, b * c - a * s], -1))
    out = []
    for src in (plate.high / 1000, plate.touch, plate.inside.astype(np.float32)):
        v = np.zeros((N, N), np.float32)
        v[where] = map_coordinates(src, [q[:, 1] - 0.5, q[:, 0] - 0.5], order=1, cval=0)
        out.append(v)
    return out


left = (part == RECEIVER) & (sheet.nor[..., 0] < -0.9) & ~inside
cut, touch, there = lay(emblems.gullscare(), left, (Z + 0.1085) * 1000, (Y - 0.0131) * 1000)
high = high * (1 - 0.7 * there) + cut
deep = smooth(-0.10e-3, -0.50e-3, cut) * there
p.to(there, blue * 0.62, 0.52 + 0.06 * small, 1.0)
p.to(deep * (1 - touch) * 0.85, tone('#121110'), 0.74, 0.5)
# Eighty years of sleeves have polished what stands highest.
shine = np.clip(touch, 0, 1) * smooth(-0.62e-3, -0.05e-3, cut) * np.clip(0.80 + 0.35 * middle, 0, 1)
p.to(shine, tone('#aaa59b') * (1 + 0.10 * small[..., None]), 0.33 + 0.07 * small, 1.0)
low = ndimage.gaussian_filter(cut, 7) - cut
p.shade *= 1 - 0.75 * np.clip(low * 5200, 0, 1) * there
print('  the gull is in')

# ---------------------------------------------------------------- where the maker's name was, the owner's
words = Plate(84, 9, 24)
words.engrave(words.text('COMPANY PROPERTY · YARD GUN No. 3', 0, 1.9, 2.3, gap=0.16), 0.24, 1.0)
words.engrave(words.text('FOR GULLS ONLY', 0, -2.1, 2.3, gap=0.32), 0.24, 1.0)
arc = np.arcsin(np.clip((Y - BORE_Y) / BORE_R, -1, 1)) * BORE_R
cut, _, there = lay(words, (part == BARREL) & (sheet.nor[..., 0] < -0.3) & ~inside, (Z + 0.2345) * 1000, (arc - 0.0035) * 1000)
high += cut
p.to(smooth(0.02e-3, 0.12e-3, -cut) * 0.9, tone('#9a958b'), 0.45, 1.0)

# On the right side somebody has painted what it is booked under.
sign = Plate(70, 26, 24)
from PIL import Image
m = np.maximum(sign.text('YARD', -9.0, 0.0, 9.5, 'stardos-stencil.woff2', gap=0.7), sign.text('3', 22.0, 0.0, 15.0, 'stardos-stencil.woff2'))
sign.touch, sign.high = ndimage.gaussian_filter(m, 1.2), np.zeros_like(m)
right = (part == RECEIVER) & (sheet.nor[..., 0] > 0.9) & ~inside
_, touch, _ = lay(sign, right, -(Z + 0.112) * 1000, (Y - 0.0131) * 1000, 0.02)
paint = smooth(0.35, 0.65, touch) * smooth(-0.55, -0.05, 0.55 * middle + 0.45 * small + 0.35 * broad - 0.45 * edge + 0.12) * (1 - hair * 0.7)
p.to(paint * 0.94, tone('#c9bfa4') * (1 + 0.08 * small[..., None]), 0.70, 0.0)
high += ndimage.gaussian_filter(paint, 1.0) * 3e-5

# Someone kept count with a gutting knife: one little gull for each, by the cheek.
count = Plate(62, 30, 24)
r = np.random.default_rng(3)
for i in range(17):
    x, y0 = -25 + (i % 6) * 9.4 + r.normal(0, 0.5), 7.6 - (i // 6) * 7.4 + r.normal(0, 0.5)
    g, t = 3.5 + r.normal(0, 0.25), r.normal(0, 0.10)
    turn = lambda a, b: (x + a * math.cos(t) - b * math.sin(t), y0 + a * math.sin(t) + b * math.cos(t))
    for s in (-1, 1):
        count.stroke([turn(0, -1.1), turn(s * g * 0.42, 1.3 + r.normal(0, 0.15)), turn(s * g, 0.2 + r.normal(0, 0.3))], 1.25, 0.75, (0.75, 0.05))
way = np.array([-0.80, 0.60])   # it looks up and to the left
over = X * -way[1] * -1 + Y * way[0] * -1
comb = (part == STOCK) & (sheet.nor[..., 0] * way[0] + sheet.nor[..., 1] * way[1] > 0.35) & wood
cut, _, there = lay(count, comb, (Z - 0.100) * 1000, (X * 0.60 + Y * 0.80 + 0.0165) * 1000)
high += cut
p.to(smooth(0.05e-3, 0.45e-3, -cut) * 0.85, tone('#1a100a'), 0.8)
p.shade *= 1 - 0.5 * smooth(0.1e-3, 0.6e-3, -cut)

# ---------------------------------------------------------------- brass bead, and a shell for gulls
b = (part == BEAD).astype(np.float32)
p.to(b, tone('#b98f45') * (1 + 0.15 * small[..., None]), 0.28 + 0.1 * middle, 1.0)
s = part == SHELL
z, a = Z - HOME[2], np.arctan2(Y - HOME[1], X - HOME[0])
r = np.hypot(X - HOME[0], Y - HOME[1])
paper, head = s & (z < 0.0213), s & (z >= 0.0213)
p.sx[s], p.sy[s], p.shade[s] = 0, 0, 1
p.to(paper.astype(np.float32), tone('#8e2217') * (1 + 0.16 * middle + 0.10 * small)[..., None], 0.52 + 0.08 * middle, 0.0)
p.to(head.astype(np.float32), tone('#b48a45') * (1 + 0.14 * middle + 0.08 * small)[..., None], 0.30 + 0.10 * middle, 1.0)
high = np.where(paper & (r > 0.0090), 6e-5 * np.cos(a * 46), high)
fold = paper & (r < 0.0078)
high = np.where(fold, -7e-4 * smooth(0.55, 1, np.abs(np.cos(a * 3))) * smooth(0, 0.004, r) - 5e-4 * smooth(0.003, 0, r), high)
p.shade = np.where(fold, 1 - 0.6 * smooth(0.6, 1, np.abs(np.cos(a * 3))), p.shade)
face = head & (z > 0.0362)
p.to((face & (r < 0.0033)).astype(np.float32), tone('#8a8279'), 0.35, 1.0)
high = np.where(face, -2.5e-4 * np.exp(-((r - 0.0035) / 0.00035) ** 2), high)
label = Plate(63, 34, 24)
label.touch = np.maximum(label.text('GULL', 0, 4.0, 6.0, 'stardos-stencil.woff2', gap=0.6), label.text('YARD LOAD · No. 4', 0, -4.2, 2.4, gap=0.3))
_, touch, _ = lay(label, paper & (r > 0.0090), z * 1000, (a + math.pi / 2 + (a < -math.pi) * 2 * math.pi) * 9.9, 0)
p.to(smooth(0.3, 0.7, touch) * np.clip(0.82 + 0.4 * small, 0, 1), tone('#16110e'), 0.6, 0.0)
scuff = scratches(900, 200, 9) * s
p.to(scuff * 0.25, tone('#c9a36a'), 0.5)

# ---------------------------------------------------------------- done
p.cut(sheet, high)
pictures = p.pictures(sheet, 2048)
moving = np.isin(mesh.part, (PUMP, BAR))
home = np.array([0, 0, -0.37])
nodes = dict(body=(mesh.pick(~moving & (mesh.part != SHELL)), np.zeros(3)), pump=(mesh.pick(moving), home), shell=(mesh.pick(mesh.part == SHELL), HOME))
write(TO, 'pump', nodes, dict(sight=(0, 0.0487, -0.16), muzzle=(0, BORE_Y, -0.650), eject=(0.012, -0.006, -0.105)), pictures)
