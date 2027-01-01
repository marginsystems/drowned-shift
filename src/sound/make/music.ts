// Hardly music: loops of different length that never line up the same way twice, faded by how bad it is and by how far the
// tide has come. The notes are D, a flat second that beats against it, and a fifth, A. The horn stands on F, the third
// between them, so that it belongs. The two motifs are D and A, once climbing out of the water, once going under.
import { type Dsp, path, swell, type Wave } from '../dsp.ts'

const D = 36.71
const TAU = 2 * Math.PI
/** A note that comes back to where it began after `sec`, wobble and all, so that the loop needs no seam. */
const round = (d: Dsp, sec: number, f: number, wob: number) => {
  const p = d.r() * TAU,
    hz = Math.round(f * sec) / sec,
    w = (TAU * Math.max(1, Math.round((wob * sec) / TAU))) / sec,
    depth = (0.0025 * f * TAU) / w
  return d.fill(sec, t => Math.sin(TAU * hz * t + p + depth * Math.sin(w * t + p * 3)))
}
const slow =
  (sec: number, turns: number, low: number, at = 0) =>
  (t: number) =>
    1 - low + low * Math.sin((TAU * turns * t) / sec + at)
const tone = (d: Dsp, sec: number, f: number, wob: number) => {
  const p = d.r() * 6.28,
    q = d.r() * 6.28
  return d.sine(sec, t => f * (1 + 0.0025 * Math.sin(t * wob + p) + 0.0011 * Math.sin(t * wob * 2.7 + q)), p)
}
/** Under everything: the building's own note. */
export function under(d: Dsp): Wave {
  const s = 17,
    x = d.buf(s)
  for (const [r, v] of [
    [1, 0.5],
    [2, 1],
    [2.006, 0.7],
    [3, 0.32],
    [4.01, 0.2],
  ])
    d.add(x, round(d, s, D * r, 0.31), v)
  return d.gain(d.peak(x), slow(s, 2, 0.2))
}
/** They are near: a bowed plate, a flat second that rubs. */
export function near(d: Dsp): Wave {
  const s = 15,
    bow = d.pulses(s, t => D * 4 * (1 + 0.004 * Math.sin(t * 1.3)), 0.06, 0.2),
    x = d.ring(
      bow,
      [
        [146.8, 1, 0.3],
        [155.6, 0.8, 0.3],
        [293.7, 0.5, 0.2],
        [415, 0.5, 0.2],
        [622, 0.3, 0.15],
        [987, 0.15, 0.1],
      ],
      0.002,
    )
  d.peak(x)
  const y = d.loop(d.low(d.peak(x), 1500), 1.6),
    len = y.length / d.rate
  for (const f of [146.8, 155.6, 220]) d.add(y, round(d, len, f, 0.8), 0.25)
  return d.gain(y, slow(len, 3, 0.3, 1))
}
/** Many of them: a slow tread that will not settle on a beat. */
export function tread(d: Dsp): Wave {
  const s = 13.2,
    x = d.buf(s)
  for (let i = 0, t = 0.05; t < s - 1; i++) {
    const f = i % 4 === 3 ? 41 : 36.7,
      w = d.env(d.sine(0.8, path([0, f * 2.4], [0.05, f * 1.2], [0.8, f]), 0), 0.008, 0.7)
    d.add(x, w, i % 2 ? 0.55 : 1, t)
    d.add(x, d.env(d.low(d.pink(0.3), 700), 0.004, 0.16), i % 2 ? 0.3 : 0.5, t)
    t += [0.82, 0.55, 0.82, 1.1][i % 4]
  }
  return d.loop(d.peak(x), 0.3)
}
/** Adds a note that goes on over the end of a loop into its start. */
const wrap = (out: Wave, x: Wave, level: number, at: number) => {
  for (let i = 0; i < x.length; i++) out[(at + i) % out.length] += x[i] * level
}
/** The tide wears on: one low note after another, each leaning into the next, D with the horn's F in it now and then. gap is the time between two. */
export function climb(d: Dsp, gap: number): Wave {
  const line = [73.4, 73.4, 87.3, 73.4, 73.4, 110, 87.3, 77.8],
    n = 16,
    x = d.buf(n * gap),
    long = gap * 1.7
  for (let i = 0; i < n; i++) {
    const f = line[(i * 3 + (i > 7 ? 1 : 0)) % line.length],
      w = d.mix(
        [tone(d, long, f, 3.3), 1],
        [tone(d, long, f * 2.002, 2.6), 0.55],
        [tone(d, long, f * 3.004, 3.9), 0.4],
        [tone(d, long, f * 4.006, 4.4), 0.3],
        [tone(d, long, f * 6.01, 5.1), 0.14],
        [d.band(d.white(long), f * 4, 3), 0.05],
      )
    d.gain(w, swell([0, 0], [gap * 0.16, 1], [gap * 0.6, 0.5], [long, 0]))
    wrap(x, w, i % 4 === 0 ? 1 : d.rand(0.6, 0.8), Math.round(i * gap * d.rate))
  }
  return d.peak(x)
}
/** It is nearly over, and that is the worst of it: A and the half step above, high up and hardly there. */
export function strain(d: Dsp): Wave {
  const s = 11,
    x = d.buf(s)
  ;[
    [220, 0.34],
    [233.1, 0.28],
    [440, 0.5],
    [466.2, 0.44],
    [698.5, 0.2],
  ].forEach(([f, v], i) => d.add(x, d.gain(round(d, s, f, 1.7), slow(s, i + 1, 0.45, i * 1.9)), v))
  return d.peak(x)
}
/** You are nearly gone: glass, very high, and thin. */
export function thin(d: Dsp): Wave {
  const s = 10,
    x = d.buf(s)
  ;[
    [1174.7, 0.5],
    [1244.5, 0.5],
    [1760, 0.3],
    [2489, 0.14],
  ].forEach(([f, v], i) => d.add(x, d.gain(round(d, s, f, 2.1), slow(s, i + 2, 0.5, i)), v))
  return d.peak(x)
}

const bowed = (d: Dsp, f: number, sec: number): Wave => {
  const x = d.mix(
    [tone(d, sec, f, 4), 1],
    [tone(d, sec, f * 2.003, 3.1), 0.5],
    [tone(d, sec, f * 3.01, 3.7), 0.24],
    [tone(d, sec, f * 4.98, 2), 0.1],
    [d.band(d.white(sec), f * 3, 4), 0.1],
  )
  return d.gain(x, swell([0, 0], [sec * 0.4, 1], [sec * 0.7, 0.7], [sec, 0]))
}
/** The tide comes: out of the low note, a fifth, and the half step above it that should not be there. */
export function rising(d: Dsp): Wave {
  const x = d.buf(7)
  d.add(x, bowed(d, 73.4, 5), 1)
  d.add(x, bowed(d, 110, 3.6), 0.7, 1.5)
  d.add(x, bowed(d, 116.5, 3.4), 0.6, 2.7)
  d.add(x, bowed(d, 233.1, 2.6), 0.22, 3.5)
  return d.seal(d.low(d.peak(x), 1800), 0.02, 0.6)
}
/** The shift is over. The same notes the other way, slower, and the last one goes under. */
export function over(d: Dsp): Wave {
  const x = d.buf(11),
    put = (f: number, sec: number, v: number, t: number) => d.add(x, bowed(d, f, sec), v, t)
  put(233.1, 3, 0.35, 0)
  put(220, 3.4, 0.5, 1.5)
  put(146.8, 4.6, 0.8, 3)
  put(110, 5, 0.7, 4.6)
  d.add(x, d.gain(d.sine(5.5, path([0, 73.4], [2.6, 73.4], [5.5, 55])), swell([0, 0], [1.4, 1], [5.5, 0])), 1, 5.4)
  d.low(x, path([0, 2400], [5, 1200], [11, 260]))
  return d.seal(d.peak(x), 0.02, 1)
}
