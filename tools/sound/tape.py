#!/usr/bin/env python3
"""Cuts the recorded gun sounds out of the Free Firearm Sound Library (Still North Media, CC0) into public/sound/guns.bin.

    python3 tools/sound/tape.py <folder>            needs numpy and scipy; the tracks that are missing in <folder> are fetched

The library is one ZIP of 3.3 GB at archive.org. Only the tracks named below are read out of it, by byte ranges.
Every cut is mono and 48 kHz, and src/sound/tape.ts reads it back:
    u32 length of the list | the list, JSON: name -> [[first byte, samples, first step], ...] | the bytes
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
    fetch(folder, {t[0] for g in SHOTS.values() for l in g.values() for t in l})
    cuts = {f'{id}.{side}': [shot(folder, *t, side == 'back') for t in l] for id, g in SHOTS.items() for side, l in g.items()}
    data, table = b'', {}
    for name, takes in cuts.items():
        table[name] = []
        for x in takes: first, b, n, clean = (pack8 if name.endswith('.near') else pack)(x); table[name].append([len(data), n, first]); data += b; print(f'{name:14} {n / RATE:5.3f} s, {clean:4.1f} dB over what the coding adds')
    head = json.dumps(table, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    if len(head) + len(data) + 4 > MOST: raise SystemExit(f'{len(data)} bytes are more than all recorded sounds may take')
    open(OUT, 'wb').write(struct.pack('<I', len(head)) + head + data); print(f'{OUT}: {(len(head) + len(data) + 4) / 1e3:.0f} kB')


if __name__ == '__main__': main(sys.argv[1])
