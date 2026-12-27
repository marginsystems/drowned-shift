"""The packing hall as the shift left it: what lies on the four tables, and what hangs over the last of them. Each table is one step of the work, and each place on it was somebody's.

Along a table u runs from 0 to its length, east, and v from the middle to the south. Nothing here is rolled by chance, but for how crooked it lies."""

import numpy as np

from cannery import IRON, PAINT, PI, ROPE, SACK, SKIN, STEEL, TIN, TOP, WOOD, a_fish, crate, dial, prop, props_of, tin
from coats import GAP, piece
from mesh import METRES, Mat

HIGHEST = 0.45  # over a table, so that one sees who comes behind it. test/world/world.test.ts holds the build to it
BLOOD, WASTE, PALE = SKIN.but(tint=(0.2, 0.03, 0.02), rough=0.5, wet=0.6), SKIN.but(tint=(0.34, 0.07, 0.05), rough=0.4), SKIN.but(tint=(1.5, 1.25, 1.0), rough=0.7)
SALT, PAPER, ENAMEL = Mat("stained", (2.0, 2.0, 2.0), rough=1.2), Mat("stained", (1.7, 1.5, 1.1), rough=1.3), Mat("stained", (1.6, 1.6, 1.45), rough=0.35)
INK, OIL = Mat("flaking", 0.12), Mat("stained", rough=0.55, scale=0.25)
RED, OCHRE = (1.15, 0.22, 0.13), (1.5, 1.0, 0.34)


# ---------------------------------------------------------------- small things, each at the origin
def scan(b, name, x, y, z, yaw=0.0, pitch=0.0, roll=0.0, **k):
    """A scan on this table. Scans are not turned and moved with the rest."""
    prop(b, name, b.base[0] + x, b.top + y, b.base[1] + z, yaw, pitch, roll, **k)


def stain(b, x, z, r, mat=BLOOD, y=0.0015):
    """What ran out and dried, or was spilled: flat, and at its edge it is the steel of the table again."""
    a = np.linspace(0, 2 * PI, 15); k = 1 + b.rng.normal(0, 0.16, 15); k[-1] = k[0]; w = np.array([0, 0.5, 0.82, 1.15])[:, None]; tint = mat.tint * np.array([1, 1, 0.9, 0])[:, None, None] + TOP.tint * np.array([0, 0, 0.1, 1.0])[:, None, None]
    p = np.stack([x + np.cos(a) * r * k * w, np.full((4, 15), y), z - np.sin(a) * r * 0.7 * k * w], -1)
    b.grid(p, p[..., ::2], mat.but(wet=0.7), normal=np.broadcast_to((0, 1.0, 0), p.shape), tint=np.broadcast_to(tint, p.shape))


def cup(b, lies=False):
    with b.at(0, 0.042 if lies else 0, 0, 0.6, 0, PI / 2 * 0.97 if lies else 0):
        b.turned([(0.036, 0), (0.041, 0.006), (0.042, 0.078)], ENAMEL, 12); b.turned([(0.042, 0.078), (0.044, 0.081), (0.04, 0.081)], Mat("flaking", (0.25, 0.4, 1.0)), 12)
        b.turned([(0.04, 0.08), (0.039, 0.008), (0.0, 0.007)], ENAMEL.but(tint=(1.2, 1.1, 0.9)), 12); b.disc((0, 0, 0), (0, -1, 0), 0.037, ENAMEL, 12)
        b.tube([(0.041, 0.066, 0), (0.066, 0.062, 0), (0.07, 0.036, 0), (0.042, 0.018, 0)], 0.005, ENAMEL, 5, step=None)


def sheet(b, w, d, lines=0, curl=0.012, mat=PAPER, two=False):
    """Paper with a hand of writing on it, and a corner that has come up in the damp."""
    s, t = np.meshgrid(np.linspace(0, 1, 5), np.linspace(0, 1, 5), indexing="ij"); up = 0.002 + curl * (np.clip(s + t - 1.25, 0, 1) ** 1.6 * 2.2 + 0.15 * np.sin(s * 5 + t * 3) ** 2)
    p = np.stack([(t - 0.5) * w, up, (s - 0.5) * d], -1)
    b.grid(p, p[..., ::2], mat)
    for i in range(lines):
        z = -d * 0.36 + d * 0.72 * i / max(lines - 1, 1); long = w * b.rng.uniform(0.35, 0.74); q = np.array([[(-w * 0.4, 0, z - 0.0018), (-w * 0.4 + long, 0, z - 0.0018)], [(-w * 0.4, 0, z + 0.0018), (-w * 0.4 + long, 0, z + 0.0018)]])
        q[..., 1] = 0.0036 + curl * 0.16; b.grid(q, q[..., ::2], INK, normal=np.broadcast_to((0, 1.0, 0), q.shape))


def pencil(b, l=0.15): b.tube([(0, 0.005, 0), (l * 0.88, 0.005, 0), (l, 0.004, 0)], [0.0042, 0.0042, 0.0006], Mat("flaking", (3.5, 1.2, 0.4)), 6, step=None)


def book(b):
    """The foreman's, open at the night it stops."""
    b.box(-0.225, 0.225, 0, 0.006, -0.15, 0.15, Mat("flaking", (0.5, 0.35, 0.3)), faces="xXzZY", step=1)
    for side in (-1, 1):
        t = np.linspace(0, 1, 8); up = 0.008 + 0.02 * np.sin(np.clip(t * 1.15, 0, 1) * PI) ** 0.7 * (1 - 0.35 * t) + 0.004; x = side * t * 0.21
        p = np.stack([np.stack([x, up, np.full(8, z)], -1) for z in np.linspace(-0.14, 0.14, 3)]); p = p[:, ::-1] if side < 0 else p; b.grid(p, p[..., ::2], PAPER)
        e = np.stack([np.stack([x, up, np.full(8, 0.14)], -1), np.stack([x, np.full(8, 0.006), np.full(8, 0.14)], -1)]); e = e[:, ::-1] if side < 0 else e; b.grid(e, e[..., :2], PAPER.but(tint=(0.9, 0.75, 0.5)))
        for i in range(13 if side < 0 else 5):
            z, a, z2 = -0.115 + i * 0.019, 0.1, b.rng.uniform(0.6, 0.93); k = np.linspace(a, z2, 5); u = np.interp(k, t, up) + 0.0012; q = np.stack([np.stack([side * k * 0.21, u, np.full(5, z + d)], -1) for d in (-0.0016, 0.0016)]); q = q[:, ::-1] if side < 0 else q; b.grid(q, q[..., ::2], INK)


def spectacles(b):
    a = np.linspace(0, 2 * PI, 11)
    for side in (-1, 1):
        b.tube([(side * 0.032 + np.cos(t) * 0.022, 0.024 + np.sin(t) * 0.022, 0) for t in a], 0.0016, IRON, 4, step=None); b.tube([(side * 0.054, 0.03, 0), (side * 0.057, 0.028, -0.1), (side * 0.055, 0.008, -0.13)], 0.0015, IRON, 4, step=None)
    b.tube([(-0.011, 0.028, 0), (0, 0.033, 0.002), (0.011, 0.028, 0)], 0.0016, IRON, 4, step=None)


def scale(b):
    """It shows what lies in its pan, and nobody wrote it down."""
    b.box(-0.16, 0.16, 0, 0.05, -0.12, 0.12, PAINT, step=1); b.box(-0.06, 0.06, 0.05, 0.16, -0.05, 0.05, PAINT, faces="xXzZ", step=1)
    b.beam((0, 0.05, -0.09), (0, 0.24, -0.09), 0.05, 0.04, PAINT, up=(0, 0, 1))
    with b.at(0, 0.3, -0.08): dial(b, 0.11)
    b.disc((0, 0.3, -0.13), (0, 0, -1), 0.11, IRON, 14)
    b.turned([(0.05, 0.16), (0.12, 0.165), (0.16, 0.19), (0.165, 0.2), (0.155, 0.192), (0.115, 0.172), (0, 0.168)], STEEL.but(rough=0.35), 16)


def empty(b, x, z, y=0.0, r=0.052, h=0.075, **turn):
    """A tin that nobody filled: one looks down into it."""
    with b.at(x, y, z, **turn): b.turned([(r, 0), (r, h)], TIN, 9); b.turned([(r - 0.002, h), (r - 0.002, 0.004), (0, 0.003)], TIN.but(tint=(0.5, 0.55, 0.6)), 9); b.disc((0, 0.001, 0), (0, -1, 0), r, TIN, 9)


def board(b, x, z, yaw=0.0): scan(b, "board", x, 0, z, yaw, tint=(0.4, 0.5, 0.6)); return 0.041


def knife(b, x, y, z, yaw=0.0, stuck=False): scan(b, "knife", x, y + (0 if stuck else 0.009), z, yaw, 0.1 if stuck else PI / 2, PI + 0.12 if stuck else 0, scale=1.12)


def tray(b, x, y, z, yaw, fish):
    with b.at(x, y, z, yaw):
        w, d, h, t = 0.6, 0.4, 0.07, 0.008
        m = STEEL.but(rough=0.4, tint=(0.36, 0.4, 0.43))
        b.rect((-w / 2, 0.006, d / 2), (w, 0, 0), (0, 0, -d), m, lit="vertex", step=0.2)
        for s in (-1, 1):
            b.box(-w / 2, w / 2, 0, h, *sorted((s * d / 2, s * (d / 2 - t))), m, faces="zZY", step=0.6)
            b.box(*sorted((s * w / 2, s * (w / 2 - t))), 0, h, -d / 2, d / 2, m, faces="xXY", step=0.6)
        for i in range(fish):
            with b.at(b.rng.uniform(-0.03, 0.03) + 0.24, 0.05 + 0.02 * i, -0.13 + i * 0.085, PI + b.rng.normal(0, 0.08), 0, PI / 2): a_fish(b, 0.5, plain=True, dim=0.55)


def slab(b, x, y, z, yaw):
    """A side of cod."""
    with b.at(x, y, z, yaw):
        t = np.linspace(0, 1, 7); w = np.interp(t, (0, 0.12, 0.45, 0.8, 1), (0.012, 0.03, 0.062, 0.055, 0.02)); a = np.linspace(-1, 1, 5); h = 0.022 * (1 - np.abs(a) ** 3)[None] * np.interp(t, (0, 0.4, 1), (0.3, 1, 0.5))[:, None]
        p = np.stack([(t[:, None] - 0.5) * 0.36 + 0 * h, h, a[None] * w[:, None]], -1); b.grid(p[:, ::-1], p[:, ::-1, ::2], PALE.but(tint=PALE.tint * b.rng.uniform(0.75, 1)))


def heap(b, x, z, r, mat, y=0.0, n=4):
    for i in range(n): a = b.rng.uniform(0, 6.28); k = r * (0.35 + 0.4 * i / n); b.lump((x + np.cos(a) * k, y + r * 0.16, z + np.sin(a) * k), (r * b.rng.uniform(0.6, 1), r * 0.42, r * b.rng.uniform(0.5, 0.8)), mat, 7, 5, 0.1)


def lids(b, x, z, n):
    for i in range(0, n, 3): c = b.rng.normal(0, 0.003, 2); b.turned([(0.054, 0), (0.054, 0.013), (0.049, 0.014), (0.049, 0.011), (0, 0.011)], TIN, 10); q = b.patches[-1]; q.p = q.p + (x + c[0], i / 3 * 0.0145, z + c[1])


def bundle(b, x, z, yaw, colour, high=0.05):
    with b.at(x, 0, z, yaw):
        b.box(-0.09, 0.09, 0, high, -0.06, 0.06, PAPER.but(tint=(1.0, 0.85, 0.6)), faces="xXzZ", step=1); b.rect((-0.09, high, 0.06), (0.18, 0, 0), (0, 0, -0.12), Mat("concrete", colour, scale=0.2), lit="vertex", step=1)
        b.beam((0, high * 0.5, 0.061), (0, high * 0.5, -0.061), 0.004, high + 0.003, ROPE); b.beam((-0.091, high * 0.5, 0), (0.091, high * 0.5, 0), 0.004, high + 0.003, ROPE)


def press(b):
    """Closes the tins: one is still in it."""
    b.box(-0.13, 0.13, 0, 0.035, -0.17, 0.12, IRON, faces="xXzZY", step=1); b.beam((0, 0.03, -0.12), (0, 0.36, -0.12), 0.07, 0.06, PAINT, up=(0, 0, 1)); b.beam((0, 0.36, -0.16), (0, 0.36, 0.05), 0.06, 0.07, PAINT, ends=True)
    b.tube([(0, 0.36, 0.0), (0, 0.17, 0.0)], 0.016, STEEL, 8, step=None); b.turned([(0.0, 0.135), (0.055, 0.135), (0.058, 0.15), (0.03, 0.17), (0.0, 0.172)], IRON, 12); tin(b, 0, 0.035, 0, 0.052, 0.098)
    a = np.linspace(0, 2 * PI, 17); c = np.array((0.05, 0.3, -0.12))
    b.tube([c + (0.03, np.sin(t) * 0.12, np.cos(t) * 0.12) for t in a], 0.009, IRON, 6, step=None)
    for t in (0.5, 0.5 + PI / 3 * 2, 0.5 + PI / 3 * 4): b.beam(c + (0.03, 0, 0), c + (0.03, np.sin(t) * 0.115, np.cos(t) * 0.115), 0.012, 0.016, IRON)
    b.tube([c - (0.02, 0, 0), c + (0.045, 0, 0)], 0.014, IRON, 8, step=None, caps=True); b.tube([c + (0.03, 0.085, 0.085), c + (0.11, 0.085, 0.085)], [0.011, 0.013], WOOD, 7, step=None, caps=True)


def rag(b, x, edge, side, w=0.26, colour=(0.75, 0.7, 0.6)):
    """Wiped with, and left over the edge of the table."""
    m, n = 15, 12; s = np.linspace(-0.2, 0.24, m); t = np.linspace(-0.5, 0.5, n); S, T = np.meshgrid(s, t, indexing="ij"); over = np.clip(S / 0.24, 0, 1)
    fold = np.sin(T * 17 + 1.3 * S) * (0.006 + 0.014 * over) + np.sin(T * 41 + 9 * S) * 0.0035
    y = np.where(S < 0, 0.012 + np.abs(fold) * 1.4 + 0.022 * np.clip(1 + S / 0.05, 0, 1), 0.034 - 0.26 * over ** 1.15); z = np.where(S < 0, S, 0.016 + 0.012 * np.sin(np.clip(over * 6, 0, PI / 2)) + fold * over)
    p = np.stack([x + T * w * (1 - 0.3 * over) + 0.02 * np.sin(S * 9), y, edge + side * z], -1); mat = Mat("stained", colour, rough=1.3, scale=0.2); c = mat.tint * (0.65 + 0.35 * np.clip(fold * 60 + 0.5, 0, 1))[..., None] * np.where((np.sin(S * 23 + T * 11) > 0.55)[..., None], (0.55, 0.4, 0.33), 1.0)
    p, c = (p, c) if side > 0 else (p[:, ::-1], c[:, ::-1])
    b.grid(p, p[..., :2], mat, tint=c); b.grid(p[:, ::-1] - (0, 0.003, 0), p[:, ::-1, :2], mat, tint=c[:, ::-1] * 0.5)


def cod(b, x, z, yaw, l=0.62, y=0.045, part=None, plain=False):
    """It lies on its side, with its tail at (x, z). With yaw 0 its head is in the east."""
    with b.at(x, y, z, yaw, 0, PI / 2): a_fish(b, l, plain=plain, part=part)


# ---------------------------------------------------------------- the four tables
def cutting(b, L, n):
    """The near one on the left. Everybody stood here with a knife."""
    s, r = 0.3, b.rng
    # Who stood at the end had just taken the head off.
    k = board(b, L - 0.78, s, 0.1); cod(b, L - 1.08, s + 0.02, 0.06, 0.6, k + 0.04, "body"); cod(b, L - 0.93, s + 0.1, 0.22, 0.6, 0.043, "head"); stain(b, L - 0.57, s + 0.06, 0.15); stain(b, L - 0.36, s - 0.1, 0.05)
    knife(b, L - 0.72, 0, s + 0.19, 1.4); scan(b, "gloves", L - 0.3, 0, s - 0.27, 2.3, tint=(1.5, 0.75, 0.7)); heap(b, L - 1.5, s + 0.05, 0.075, WASTE)
    # Opposite: finished, wiped, and the knife stuck where it belongs.
    k = board(b, L - 1.75, -s, PI + 0.05); knife(b, L - 1.62, k + 0.1, -s - 0.03, 0.4, stuck=True); rag(b, L - 1.2, -0.6, -1)
    with b.at(L - 2.15, 0, -s + 0.14): cup(b)
    # A side of it done, and three more on the tray.
    k = board(b, L - 3.05, s - 0.02, -0.12); slab(b, L - 3.05, k, s, 0.1); knife(b, L - 2.72, 0, s + 0.1, 0.2); stain(b, L - 2.85, s + 0.14, 0.11)
    tray(b, L - 3.75, 0, s - 0.06, 0.05, 0)
    for i, (dx, dz) in enumerate(((-0.05, -0.1), (0.04, 0.03), (0.0, 0.0))): slab(b, L - 3.75 + dx, 0.01 + 0.018 * i, s - 0.06 + dz, 0.15 - 0.2 * i)
    # This one left in the middle of a fish, and took nothing along.
    k = board(b, L - 4.55, -s + 0.02, PI - 0.2); cod(b, L - 4.28, -s + 0.02, PI - 0.15, 0.66, k + 0.045); knife(b, L - 4.9, 0, -s + 0.25, 2.5); scan(b, "gloves", L - 4.0, 0, -s - 0.12, 0.5, tint=(1.5, 0.75, 0.7)); stain(b, L - 4.6, -s + 0.16, 0.13)
    scan(b, "tub", L - 5.25, 0, 0.12, 1.0, scale=0.62); heap(b, L - 5.25, 0.12, 0.11, WASTE, 0.13, 5)
    crate(b, L - 6.1, 0, -0.05, 0.12, h=0.24, fish=8); cod(b, L - 5.5, -0.32, 0.25, 0.7); cod(b, L - 5.75, 0.44, 0.0, 0.64)


def packing(b, L, n):
    """The near one on the right. From here the rows are full up to where it stopped."""
    s, r = 0.26, b.rng
    def rows(x, z, yaw, wide, deep, full, inside=(1.15, 0.8, 0.62)):
        with b.at(x, 0, z, yaw):
            b.box(-wide * 0.057 - 0.02, wide * 0.057 + 0.02, 0, 0.018, -deep * 0.057 - 0.02, deep * 0.057 + 0.02, WOOD.but(tint=(1.1, 0.9, 0.65)), faces="xXzZY", step=0.4, along="x")
            for i in range(wide * deep):
                x_, z_ = (i % wide - (wide - 1) / 2) * 0.114 + r.normal(0, 0.003), (i // wide - (deep - 1) / 2) * 0.114 + r.normal(0, 0.003)
                if i < full: tin(b, x_, 0.018, z_, 0.052, 0.075, inside=np.array(inside) * r.uniform(0.7, 1.1))
                elif r.random() < 0.9: empty(b, x_, z_, 0.018)
    rows(0.62, s - 0.02, 0.06, 6, 4, 14); scan(b, "tub", 0.42, 0, -0.3, 0.4, scale=0.55); heap(b, 0.42, -0.3, 0.09, PALE, 0.115, 5); slab(b, 0.75, 0.0, -0.28, 0.5); knife(b, 1.0, 0, -0.33, 2.0)
    empty(b, 1.18, s + 0.16); empty(b, 1.33, s + 0.02, 0.052, yaw=0.7, roll=PI / 2)  # the next one, and the one that fell
    with b.at(1.85, 0, -0.15, -0.7): scale(b)  # its face to whoever comes in, and to the lamp
    with b.at(1.85, 0.205, -0.15, -0.7): cod(b, -0.21, 0.03, 0.12, 0.42, 0.03, plain=True)
    scan(b, "clipboard", 2.3, 0, s + 0.05, -0.2)
    with b.at(2.3, 0.012, s + 0.07, -0.2): sheet(b, 0.19, 0.27, 9)
    with b.at(2.52, 0, s + 0.05, 1.2): pencil(b)
    rows(3.35, 0.0, -0.04, 6, 4, 24, (0.75, 0.55, 0.45)); lids(b, 4.02, 0.3, 36); lids(b, 4.15, 0.18, 21); lids(b, 4.0, 0.12, 6)
    for x, z in ((3.98, -0.2), (4.1, -0.12), (4.24, -0.22), (4.12, -0.3), (4.4, 0.36)): empty(b, x + r.normal(0, 0.01), z)
    empty(b, 4.55, 0.42, 0.052, yaw=2.1, roll=PI / 2); empty(b, 4.62, -0.05, 0.052, yaw=0.2, roll=PI / 2)
    scan(b, "gloves", 5.0, 0, 0.25, 1.2, tint=(1.5, 0.75, 0.7)); rag(b, 5.3, 0.6, 1, 0.3); crate(b, 5.95, 0, -0.08, -0.1, h=0.26)
    for i in range(9): empty(b, 5.95 - 0.23 + (i % 5) * 0.112 + r.normal(0, 0.004), -0.08 - 0.06 + (i // 5) * 0.115, 0.032)


def salting(b, L, n):
    """The far one on the left."""
    r = b.rng
    with b.at(L - 0.95, 0, 0.05, 0.08):
        w, d, h, t = 0.68, 0.46, 0.27, 0.018; m = WOOD.but(tint=(1.3, 1.1, 0.8))
        for s in (-1, 1): b.box(-w / 2, w / 2, 0, h, *sorted((s * d / 2, s * (d / 2 - t))), m, faces="zZY", step=0.4, along="x"); b.box(*sorted((s * w / 2, s * (w / 2 - t))), 0, h, -d / 2 + t, d / 2 - t, m, faces="xXY", step=0.4, along="z")
        x, z = np.linspace(-w / 2 + t, w / 2 - t, 9), np.linspace(-d / 2 + t, d / 2 - t, 7); X, Z = np.meshgrid(x, z, indexing="ij"); y = 0.17 + 0.09 * X / w + 0.03 * np.sin(X * 11 + 1) * np.cos(Z * 9) - 0.09 * np.exp(-((X + 0.1) ** 2 + (Z - 0.05) ** 2) / 0.012)
        p = np.stack([X, y, Z], -1); b.grid(p[:, ::-1], p[:, ::-1, ::2], SALT)
        b.tube([(-0.07, 0.17, 0.05), (0.0, 0.24, 0.02), (0.13, 0.36, -0.03)], [0.012, 0.011, 0.013], WOOD, 6, step=None, caps=True); b.lump((-0.11, 0.145, 0.065), (0.12, 0.05, 0.1), STEEL, 8, 5, 0.02)
    stain(b, L - 1.5, 0.22, 0.13, SALT); stain(b, L - 0.5, 0.42, 0.07, SALT); heap(b, L - 1.48, 0.2, 0.05, SALT, 0, 3)
    for i, (u, v, yaw, fish, white) in enumerate(((2.15, 0.18, 0.05, 4, 1), (2.95, -0.2, -0.1, 4, 1), (3.75, 0.2, 0.12, 3, 0))):
        tray(b, L - u, 0, v, yaw, fish)
        if white: stain(b, L - u, v, 0.15, SALT, 0.062); heap(b, L - u + 0.04, v + 0.03, 0.07, SALT, 0.06, 3)
    cod(b, L - 4.35, 0.3, 0.7, 0.68); cod(b, L - 4.45, -0.25, 2.9, 0.6); knife(b, L - 3.2, 0, 0.34, 0.9); k = board(b, L - 5.1, -0.22, 0.3); scan(b, "gloves", L - 4.95, 0, 0.3, 0.1, tint=(1.5, 0.75, 0.7))
    for i in range(4): tray(b, L - 5.85 + r.normal(0, 0.012), i * 0.072, 0.0 + r.normal(0, 0.012), 0.1 + r.normal(0, 0.05), 0)


def closing(b, L, n):
    """The far one on the right, under the coats. Here sat the foreman."""
    r = b.rng
    with b.at(0.75, 0, 0.18, 0.12): book(b)
    with b.at(0.58, 0.031, 0.16, 0.12 + 0.5): spectacles(b)
    with b.at(0.85, 0.026, 0.27, 0.5): pencil(b)
    scan(b, "thermos", 1.22, 0, -0.02, 2.4); stain(b, 1.36, 0.36, 0.12, SKIN.but(tint=(0.13, 0.07, 0.04), rough=0.35))
    with b.at(1.2, 0, 0.3, 0.9): cup(b, lies=True)
    with b.at(0.4, 0, -0.28, 0.5): sheet(b, 0.21, 0.29, 12)
    with b.at(0.52, 0.004, -0.22, 0.1): sheet(b, 0.21, 0.29, 7, 0.03)
    for i, (x, z, yaw) in enumerate(((2.95, -0.25, 0.1), (3.17, -0.27, -0.05), (2.97, -0.1, 0.3), (3.6, 0.3, 0.8))): bundle(b, x, z, yaw, RED if i != 2 else OCHRE, 0.05 if i < 3 else 0.03)
    for i in range(9):  # and loose ones, blown about since
        with b.at(3.2 + r.uniform(-0.35, 0.45), 0.001 * i, 0.12 + r.uniform(-0.18, 0.3), r.uniform(0, 6.28)): sheet(b, 0.17, 0.11, 0, 0.02, Mat("concrete", RED if i % 4 else OCHRE, scale=0.2))
    with b.at(2.3, 0, 0.02, 0.35): press(b)
    for x, z in ((2.18, 0.42), (2.33, 0.45), (2.25, 0.33)): tin(b, x, 0, z, 0.052, 0.098)
    # What was ready to go: a wall of them that somebody has taken from.
    for k, row in enumerate((6, 5, 3)):
        for i in range(row):
            for j in range(3 - k // 2): tin(b, 3.95 + i * 0.112 + k * 0.056 + r.normal(0, 0.003), k * 0.1, -0.15 + j * 0.115 + r.normal(0, 0.003), 0.052, 0.098, label=RED if (i + j) % 5 else OCHRE, yaw=r.uniform(0, 6))
    tin(b, 4.75, 0.053, 0.34, 0.052, 0.098, label=RED, yaw=0.6, roll=PI / 2)
    # Bread for the middle of the night, in its tin.
    with b.at(5.55, 0, 0.12, -0.25):
        for s in (-1, 1): b.box(-0.12, 0.12, 0, 0.06, *sorted((s * 0.08, s * 0.077)), STEEL, faces="zZY", step=1); b.box(*sorted((s * 0.12, s * 0.117)), 0, 0.06, -0.08, 0.08, STEEL, faces="xXY", step=1)
        b.box(-0.12, 0.12, 0.002, 0.006, -0.08, 0.08, STEEL, faces="Y", step=1); b.lump((-0.03, 0.035, 0.0), (0.12, 0.06, 0.11), WOOD.but(tint=(3.0, 2.0, 1.1), scale=0.4), 9, 6, 0.05)
        with b.at(0.24, 0, -0.03, 0.4): b.box(-0.12, 0.12, 0, 0.012, -0.08, 0.08, STEEL, step=1)
        with b.at(0.02, 0.0, 0.17, 0.3): sheet(b, 0.2, 0.15, 0, 0.05)


def below(b, L, n):
    """On the shelf under a table, where nobody tidied up."""
    r = b.rng
    for u in ((0.7, 2.6, 5.4), (1.0, 3.3, 4.3), (1.2, 2.1, 4.9), (0.9, 3.0, 5.7))[n]: crate(b, u + r.normal(0, 0.05), 0, r.normal(0, 0.05), r.normal(0, 0.1), h=0.24)
    if n in (0, 3):
        for i in range(3): tray(b, (3.9, 0, 0, 2.0)[n] + r.normal(0, 0.01), i * 0.072, r.normal(0, 0.02), r.normal(0, 0.06), 0)
    if n == 2:
        for u, v, a in ((3.3, 0.05, 0.1), (3.75, -0.1, 0.5), (3.5, 0.0, -0.3)): b.lump((u, 0.1 + (u == 3.5) * 0.17, v), (0.5, 0.21, 0.36), SACK, 11, 7, 0.05)
    if n == 1: scan(b, "tub", 5.4, 0, 0.05, 2.0, scale=0.9); scan(b, "tub", 2.2, 0, -0.1, 0.4, scale=0.72)


# ---------------------------------------------------------------- over the last one
def clothes(b):
    """Five hooks, from the west. From across the room they stand there."""
    mean = np.array(MEAN["stained"])
    for i, (x, yaw) in enumerate(((-8.9, 0.35), (-7.95, -0.45), (-6.1, 0.2), (-5.35, 2.2), (-3.7, -0.25))):
        look = {"cloth": OIL.but(rough=(0.5, 0.42, 0.55, 0.4, 0.55)[i]), "inside": OIL.but(rough=1.1), "leather": OIL.but(rough=1.0), "metal": Mat("stained", rough=0.6)}
        with b.at(x, 2.71, -8.3, yaw):
            for p, n, c, s, cut, what in piece(i).parts:
                m, k = p.shape[:2]; at = np.arange(m * k).reshape(m, k); cell = np.stack([at[:-1, :-1], at[1:, :-1], at[1:, 1:], at[:-1, 1:]], -1); cell = cell.reshape(-1, 4) if cut is None else cell[~cut[: m - 1, : k - 1]]
                t = np.concatenate([cell[:, [0, 3, 2]], cell[:, [0, 2, 1]]]); t = t[:, ::-1] if what == "inside" else t
                if len(t): b.grid(p, np.stack(np.meshgrid(np.arange(m) * GAP, np.arange(k) * GAP, indexing="ij"), -1) + i * 0.37, look[what], normal=n, tint=np.clip(c / mean, 0, 2), sway=s, tris=t)


MEAN = {}


def shift(b, L, means):
    MEAN.update(means); b.rng = np.random.default_rng(1961_12)
    tables = sorted(props_of(L, "table"), key=lambda q: (-q["z0"], q["x0"]))
    with b.room("packing"):
        for n, (q, work) in enumerate(zip(tables, (cutting, packing, salting, closing))):
            for y, what in ((q["y1"], work), (0.28, below)):
                b.top, b.base = y, (q["x0"], (q["z0"] + q["z1"]) / 2)
                with b.at(q["x0"], y, (q["z0"] + q["z1"]) / 2): what(b, q["x1"] - q["x0"], n)
        clothes(b)
