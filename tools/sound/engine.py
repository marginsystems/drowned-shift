#!/usr/bin/env python3
"""Puts the engine of the saw into public/sound/guns.bin, beside the guns that tape.py has cut (run that one first if both are made anew: it starts an empty file).

    python3 tools/sound/engine.py <folder>            needs numpy, scipy and soundfile; the recordings that are missing in <folder> are fetched

Two recordings of one saw by Joseph Sardin, BigSoundBank.com, CC0: sound 982 is started, left to idle, blipped and stopped, and with 983 somebody cuts wood.
What runs on is cut so that its end fits its beginning: the length is moved by a few milliseconds until the strokes of the engine fall on each other, and the
recipe in src/sound/make/blades.ts lays the last OVER seconds over the first."""
import json, os, struct, sys, urllib.request
import numpy as np
import soundfile
from scipy.signal import butter, sosfiltfilt
from tape import MOST, OUT, RATE, fades, pack

SOURCE = 'https://bigsoundbank.com/UPLOAD/ogg/{}.ogg?v=d'
OVER = .12
# name: recording, second it starts at, seconds, and whether it runs on
CUTS = {
    'saw.start': [('0982', 1.86, 1.35, False)],
    'saw.idle': [('0982', 13.0, 3.0, True)],
    'saw.blip': [('0982', 21.62, .95, False), ('0982', 24.42, .8, False)],
    'saw.run': [('0983', 51.75, 2.4, True)],
    'saw.stop': [('0982', 35.95, 1.55, False)],
}
loaded = {}


def track(folder, name):
    if name not in loaded:
        at = os.path.join(folder, name + '.ogg')
        if not os.path.exists(at):
            os.makedirs(folder, exist_ok=True)
            with urllib.request.urlopen(urllib.request.Request(SOURCE.format(name), headers={'User-Agent': 'Mozilla/5.0'}), timeout=120) as r, open(at + '.part', 'wb') as f: f.write(r.read())
            os.replace(at + '.part', at)
        x, rate = soundfile.read(at); assert rate == RATE; x = x if x.ndim == 1 else x.mean(1)
        # What is under 38 Hz is wind, and the hand on the microphone.
        loaded[name] = sosfiltfilt(butter(2, 38, 'hp', fs=RATE, output='sos'), x)
    return loaded[name]


def even(x, over=.3):
    """The same loudness from beginning to end, or one hears it come round."""
    n = int(over * RATE); e = np.sqrt(np.convolve(np.pad(x * x, n, 'reflect'), np.hanning(n) / np.hanning(n).sum(), 'same')[n:-n]); return x / (e / e.mean())


def pitch(x):
    """Strokes a second, by how it resembles itself a little later."""
    y = x[:RATE] - x[:RATE].mean(); f = np.fft.rfft(y, 2 * len(y)); a = np.fft.irfft(np.abs(f) ** 2); lo, hi = RATE // 260, RATE // 30; k = lo + int(a[lo:hi].argmax()); return RATE / k, a[k] / a[0]


def cut(folder, name, start, long, runs):
    x = track(folder, name); a, n, m = int(start * RATE), int(long * RATE), int(OVER * RATE)
    if not runs: return fades(x[a:a + n], .004, .12)
    first, most, best = x[a:a + m], -1.0, n
    for k in range(n - int(.04 * RATE), n + int(.04 * RATE)):
        y = x[a + k:a + k + m]; c = float(first @ y / np.sqrt((first @ first) * (y @ y)))
        if c > most: most, best = c, k
    print(f'   end and beginning are alike by {most:.2f}'); return even(x[a:a + best + m])


def main(folder):
    raw = open(OUT, 'rb').read(); n = struct.unpack('<I', raw[:4])[0]; old, bytes_ = json.loads(raw[4:4 + n]), raw[4 + n:]
    table, data = {}, b''
    for name, takes in old.items():
        if name.startswith('saw.'): continue
        table[name] = []
        for first, samples, step, mark in takes: size = samples if step < 0 else samples // 2; table[name].append([len(data), samples, step, mark]); data += bytes_[first:first + size]
    for name, takes in CUTS.items():
        table[name] = []
        for t in takes:
            x = cut(folder, *t); first, b, samples, clean = pack(x); table[name].append([len(data), samples, first, 0]); data += b
            hz, sure = pitch(x[len(x) // 4:]); print(f'{name:10} {samples / RATE:5.3f} s, {hz:5.1f} strokes a second ({sure:.2f}), {clean:4.1f} dB over what the coding adds')
    head = json.dumps(table, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    if len(head) + len(data) + 4 > MOST: raise SystemExit(f'{len(data)} bytes are more than all recorded sounds may take')
    with open(OUT, 'wb') as f: f.write(struct.pack('<I', len(head)) + head + data)
    print(f'{OUT}: {(len(head) + len(data) + 4) / 1e3:.0f} kB')


if __name__ == '__main__': main(sys.argv[1])
