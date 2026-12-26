#!/usr/bin/env python3
"""Cuts the recorded gun sounds out of the Free Firearm Sound Library (Still North Media, CC0) into public/sound/guns.bin.

    python3 tools/sound/tape.py <folder>            needs numpy and scipy; the tracks that are missing in <folder> are fetched

The library is one ZIP of 3.3 GB at archive.org. Only the tracks named below are read out of it, by byte ranges.
Every cut is mono and 48 kHz, and src/sound/tape.ts reads it back:
    u32 length of the list | the list, JSON: name -> [[first byte, samples, first step, loudest sample], ...] | the bytes
A first step of -1 means 8 bits a sample, the cube root of it, for the blasts, which 4 bits would tear. Anything else is IMA ADPCM, 4 bits
a sample, low half first, and that is the step it begins with.
All recorded sounds of the game together may take 2 MB.
"""
import io, json, os, re, struct, sys, urllib.request, zipfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, resample_poly, sosfiltfilt

SOURCE = 'https://archive.org/download/the-free-firearm-sound-effects-library-by-still-north-media/Raw%20Master%20Tracks.zip'
RATE, MOST = 48000, 2_000_000
OUT = os.path.join(os.path.dirname(__file__), '../../public/sound/guns.bin')

# ---------------------------------------------------------------- what is cut
# A shot: track, which shot in it, channel. `near` is the microphone at the muzzle: the pressure wave and what the gun itself does in the
# next milliseconds. `back` is the pair behind the shooter: the same shot as it leans on the air around it.
SHOTS = {
    'sidearm': dict(near=[('A_42', 0, 1), ('A_41', 1, 0), ('A_42', 1, 0), ('A_41', 2, 1)], back=[('A_36', 0, 0), ('A_35', 1, 1), ('A_36', 1, 1)]),           # Colt 1911, .45
    'pump': dict(near=[('K_22', 0, 0), ('K_20', 1, 1), ('K_22', 1, 1), ('K_20', 0, 0)], back=[('K_21', 0, 0), ('K_19', 1, 1), ('K_21', 1, 1)]),              # Winchester Model 12, 12 gauge
    'carbine': dict(near=[('U_14', 0, 1), ('U_12', 1, 0), ('U_14', 2, 0), ('U_12', 3, 1)], back=[('U_13', 0, 0), ('U_13', 3, 1), ('U_13', 2, 0)]),           # SKS, 7.62 x 39
    'smg': dict(near=[('G_31', 0, 0), ('G_25', 1, 1), ('G_31', 1, 1), ('G_25', 2, 0)], back=[('G_32', 0, 0), ('G_26', 1, 1), ('G_32', 1, 1)]),               # Carl Gustaf m/45, 9 mm, fires from an open bolt
    'lever': dict(near=[('L_23', 0, 1), ('L_21', 1, 0), ('L_23', 1, 0), ('L_21', 0, 1)], back=[('L_22', 0, 0), ('L_20', 1, 1), ('L_22', 1, 1)]),             # Winchester 1894, .32 Special
    'lmg': dict(near=[('B_24', 0, 1), ('B_23', 1, 0), ('B_24', 1, 0), ('B_23', 0, 1)], back=[('B_18', 0, 0), ('B_17', 1, 1), ('B_18', 1, 1)]),               # Springfield 1917, .30-06
}

# A part of a gun at work: track, second it starts at, seconds. Its loudest moment is noted with it, so that a recipe can put that where the hands are.
PARTS = {
    'sidearm.off': [('A_5', .19, .3), ('A_3', 1.145, .3)], 'sidearm.on': [('A_4', .79, .2), ('A_4', 2.88, .18), ('A_2', 2.19, .21)],
    'sidearm.back': [('A_6', .52, .23), ('A_8', .39, .22), ('A_6', 1.96, .19)], 'sidearm.home': [('A_17', .89, .13), ('A_18', .66, .13), ('A_11', .71, .14)], 'sidearm.dry': [('A_19', .69, .11)],
    'pump.back': [('K_4', 1.27, .21), ('K_4', 4.38, .26), ('K_0', 1.37, .16)], 'pump.home': [('K_5', 1.05, .23), ('K_1', .95, .19)], 'pump.shell': [('K_3', 1.14, .25), ('K_3', 3.99, .22), ('K_3', 6.78, .3)], 'pump.dry': [('K_7', 1.08, .07), ('K_7', 3.45, .09)],
    'carbine.off': [('D_5', 1.19, .3), ('D_3', 1.41, .3)], 'carbine.on': [('D_4', 1.2, .23), ('D_2', 1.9, .27)],                                              # the magazine is that of an AR-15
    'carbine.back': [('U_3', .43, .31), ('U_1', .83, .2)], 'carbine.home': [('U_4', 1.72, .15), ('U_2', .78, .11), ('U_2', 3.28, .11)], 'carbine.dry': [('U_6', .88, .08)],
    'smg.off': [('G_9', .43, .09), ('G_9', 1.2, .08)], 'smg.on': [('G_8', .33, .27), ('G_8', 1.7, .25)], 'smg.back': [('G_10', .18, .2), ('G_10', .91, .22)], 'smg.home': [('G_10', .42, .13), ('G_10', 1.19, .13)], 'smg.dry': [('G_3', .69, .1), ('G_3', 2.4, .08)],
    'lever.back': [('L_1', .82, .35), ('L_2', .72, .35)], 'lever.home': [('L_3', .85, .31), ('L_4', .65, .3)], 'lever.shell': [('L_0', 15.39, .19), ('L_0', 4.93, .23), ('L_0', 11.44, .21)], 'lever.dry': [('L_9', .98, .12)],
    'lmg.off': [('C_11', .13, .39)], 'lmg.on': [('C_10', .2, .17)], 'lmg.back': [('C_12', .15, .28), ('C_12', .88, .26)], 'lmg.home': [('C_13', .13, .17), ('C_1', .27, .17), ('C_1', .87, .17)], 'lmg.dry': [('C_7', .32, .09)],       # an AK-47
    'harpoon.off': [('M_2', .66, .33), ('M_7', .69, .23)], 'harpoon.on': [('M_5', .82, .27)], 'harpoon.dry': [('M_10', 1.19, .07)],                                # the bolt of a Mosin-Nagant
    'flare.off': [('V_9', 1.25, .3), ('V_14', 1.45, .27)], 'flare.on': [('K_13', 3.06, .29), ('K_13', .51, .3)], 'flare.home': [('V_15', .9, .24), ('V_10', 1.38, .21)], 'flare.dry': [('V_8', 1.09, .06)],   # the cylinder of a small revolver, and a shell in a chamber
}


# ---------------------------------------------------------------- the tracks
class Remote(io.RawIOBase):
    """A file at a web address, read where it is asked for."""
    def __init__(self, url):
        r = urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=60)
        self.url, self.size, self.at = r.url, int(r.headers['Content-Length']), 0
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.at
    def seek(self, o, whence=0): self.at = o + (0, self.at, self.size)[whence]; return self.at
    def readinto(self, b):
        n = min(len(b), self.size - self.at)
        if n <= 0: return 0
        d = urllib.request.urlopen(urllib.request.Request(self.url, headers={'Range': f'bytes={self.at}-{self.at + n - 1}'}), timeout=120).read()
        b[:len(d)] = d; self.at += len(d); return len(d)


def fetch(folder, wanted):
    os.makedirs(folder, exist_ok=True)
    left = {w for w in wanted if not os.path.exists(os.path.join(folder, w + '.wav'))}
    if not left: return
    z = zipfile.ZipFile(io.BufferedReader(Remote(SOURCE), 1 << 20))
    for i in z.infolist():
        m = re.fullmatch(r'Master Tracks/[^/]+(?:/[^/]+)?/([A-Z]_\d+)\.wav', i.filename)
        if not m or m[1] not in left: continue
        # Under another name until all of it is there: a track that was cut off must not be taken for a whole one the next time.
        to = os.path.join(folder, m[1] + '.wav')
        with open(to + '.part', 'wb') as f: f.write(z.read(i))
        os.replace(to + '.part', to); left.discard(m[1]); print('fetched', m[1], flush=True)
    if left: raise SystemExit(f'not in the library: {sorted(left)}')


loaded = {}
def track(folder, name):
    if name not in loaded:
        rate, x = wavfile.read(os.path.join(folder, name + '.wav')); x = x.astype(float) / (2 ** 31 if x.dtype == np.int32 else 2 ** 15); x = x if x.ndim > 1 else x[:, None]
        # What is under 45 Hz is wind and hands on the microphone.
        loaded[name] = sosfiltfilt(butter(2, 45, 'hp', fs=RATE, output='sos'), resample_poly(x, 1, rate // RATE, axis=0), axis=0)
    return loaded[name]


def envelope(x, fall):
    """How loud it is from moment to moment: up at once, down in `fall` seconds."""
    e, v, k = np.empty_like(x), 0.0, np.exp(-1 / (fall * RATE))
    for i, s in enumerate(np.abs(x)): v = s if s > v else s + (v - s) * k; e[i] = v
    return e


def lift(x, by, fall=.006):
    """A gun is over in five milliseconds and 60 dB louder than what follows. `by` (0..1) brings up what follows, as an ear that was hit does."""
    x = x / np.abs(x).max(); return x * (envelope(x, fall) + 1e-4) ** -by


def fades(x, start, end):
    a, b = max(1, int(start * RATE)), max(1, int(end * RATE)); x = x.copy(); x[:a] *= .5 - .5 * np.cos(np.pi * np.arange(a) / a); x[-b:] *= .5 + .5 * np.cos(np.pi * np.arange(b) / b); x[0] = x[-1] = 0; return x


def shot(folder, name, which, channel, back):
    x = track(folder, name); e = np.abs(x).max(1); loud = np.flatnonzero(e > e.max() * .25); first = [loud[0]] + [b for a, b in zip(loud, loud[1:]) if b - a > .25 * RATE]
    y = x[max(0, first[which] - 480):first[which] + int(.6 * RATE), channel]; e = np.abs(y); at = max(0, np.flatnonzero(e > e.max() * .08)[0] - 24); y = y[at:]
    if not back: return fades(lift(y[:int(.075 * RATE)], .62, .004), .0002, .03)
    # Behind the shooter it is an open field: nothing comes back for a tenth of a second, and then the trees do. In a building nobody hears such a gap.
    blast, trees, seam = y[:int(.05 * RATE)], y[int(.142 * RATE):int(.142 * RATE) + int(.27 * RATE)], int(.022 * RATE)
    out = np.zeros(len(blast) + len(trees) - seam); k = np.linspace(0, 1, seam); a, b = lift(blast, .6, .005), lift(trees, .3, .03); b = b / np.abs(b).max() * .5
    a[-seam:] *= np.cos(k * np.pi / 2); b[:seam] *= np.sin(k * np.pi / 2); out[:len(a)] += a / np.abs(a).max(); out[len(a) - seam:] += b * np.exp(-np.arange(len(b)) / RATE / .11)
    return fades(out, .0002, .08)


def part(folder, name, start, long):
    x = track(folder, name); c = np.abs(x).max(0).argmax(); y = lift(x[int(start * RATE):int((start + long) * RATE), c], .25, .008); y = fades(y, .002, .02)
    e = np.sqrt(np.convolve(y * y, np.ones(96) / 96, 'same')); return y, int(e.argmax())


# ---------------------------------------------------------------- 4 bits a sample
STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767]
TURN = [-1, -1, -1, -1, 2, 4, 6, 8]


def pack(x):
    """IMA ADPCM. The first step is chosen for the first milliseconds, so that a bang does not begin with the coder catching up, but small enough that it begins near nothing."""
    s = np.round(np.clip(x / np.abs(x).max() * .97, -1, 1) * 32767).astype(int); s = np.append(s, 0) if len(s) % 2 else s
    def run(first, n):
        p, i, err, out = 0, first, 0.0, []
        for v in s[:n].tolist():
            step = STEPS[i]; d = v - p; c = 8 if d < 0 else 0; d = abs(d); q = step >> 3
            if d >= step: c |= 4; d -= step; q += step
            if d >= step >> 1: c |= 2; d -= step >> 1; q += step >> 1
            if d >= step >> 2: c |= 1; q += step >> 2
            p = max(-32768, min(32767, p - q if c & 8 else p + q)); i = max(0, min(88, i + TURN[c & 7])); out.append(c); err += (v - p) ** 2
        return err, out
    first = min(range(0, 69, 4), key=lambda i: run(i, 400)[0]); err, code = run(first, len(s)); c = np.array(code, np.uint8)
    return first, (c[::2] | c[1::2] << 4).tobytes(), len(s), 10 * np.log10((s.astype(float) ** 2).sum() / err)


def pack8(x):
    x = np.clip(x / np.abs(x).max() * .97, -1, 1); c = np.round(np.cbrt(x) * 127).astype(np.int8); y = (c / 127.0) ** 3
    return -1, c.tobytes(), len(x), 10 * np.log10((x ** 2).sum() / ((x - y) ** 2).sum())


def main(folder):
    fetch(folder, {t[0] for g in SHOTS.values() for l in g.values() for t in l} | {t[0] for l in PARTS.values() for t in l})
    # The blasts and the metal are nearly all edge, so they get 8 bits. What rolls away behind the shooter does with 4.
    cuts = [(f'{id}.{side}', pack if side == 'back' else pack8, [(shot(folder, *t, side == 'back'), 0) for t in l]) for id, g in SHOTS.items() for side, l in g.items()]
    cuts = [(name.replace('.back', '.far'), *rest) for name, *rest in cuts] + [(name, pack8, [part(folder, *t) for t in l]) for name, l in PARTS.items()]
    data, table = b'', {}
    for name, code, takes in cuts:
        table[name] = []
        for x, mark in takes: first, b, n, clean = code(x); table[name].append([len(data), n, first, mark]); data += b; print(f'{name:14} {n / RATE:5.3f} s, loudest at {mark / RATE:5.3f} s, {clean:4.1f} dB over what the coding adds')
    head = json.dumps(table, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    if len(head) + len(data) + 4 > MOST: raise SystemExit(f'{len(data)} bytes are more than all recorded sounds may take')
    with open(OUT, 'wb') as f: f.write(struct.pack('<I', len(head)) + head + data)
    print(f'{OUT}: {(len(head) + len(data) + 4) / 1e3:.0f} kB')


if __name__ == '__main__': main(sys.argv[1])
