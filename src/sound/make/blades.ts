// What cuts: air along an edge, the edge in somebody, and the engine of the saw. The engine was recorded (see tape.ts and tools/sound/engine.py). Without
// the tape it is made here, out of strokes that come a little unevenly and a pipe they go through.
import { type Dsp, glide, path, type Mode, type Wave } from '../dsp.ts'
import { cut, TAPE_RATE } from '../tape.ts'
import { BONE } from './dead.ts'
import { flesh } from './hits.ts'

/** Half a metre of thin steel, held at one end by a hand: it has a voice, and not for long. */
const PLATE: Mode[] = [
  [1140, 0.5, 0.2],
  [2270, 0.8, 0.26],
  [3480, 1, 0.22],
  [5210, 0.7, 0.16],
  [7900, 0.4, 0.09],
]
/** The exhaust and the tin around it. */
const PIPE: Mode[] = [
  [165, 1, 0.03],
  [390, 1, 0.022],
  [760, 0.7, 0.016],
  [1480, 0.45, 0.01],
  [3150, 0.5, 0.007],
  [5200, 0.25, 0.005],
]

/** Air along the flat and off the back of it: a rush that opens and shuts, and over it the thin note of the edge. hard: from above, with the shoulders. */
export function swing(d: Dsp, hard: boolean): Wave {
  const s = hard ? 0.36 : 0.25,
    peak = hard ? 0.62 : 0.5,
    top = d.hz(hard ? 1500 : 2300, hard ? 1900 : 3000),
    hump = (t: number) => {
      const u = t / s
      return u >= 1
        ? 0
        : u < peak
          ? Math.sin(((Math.PI / 2) * u) / peak) ** 2.4
          : Math.cos(((Math.PI / 2) * (u - peak)) / (1 - peak)) ** 1.6
    }
  const rush = d.gain(d.band(d.pink(s), path([0, 260], [s * peak, top * 0.5], [s, 320]), 1.1), hump),
    edge = d.gain(d.band(d.white(s), path([0, 900], [s * peak, top * 2], [s, 1300]), 3.2), t => hump(t) ** 2)
  return d.seal(d.mix([rush, 1.5], [edge, 0.5], [d.gain(d.low(d.brown(s), 190), hump), hard ? 1.6 : 0.7]), 0.004, 0.04)
}
/** Out of its strap: a hand's width of steel along leather, and it rings on for a moment. */
export function draw(d: Dsp): Wave {
  const s = 0.24,
    x = d.buf(0.7),
    slide = d.gain(
      d.band(d.white(s), path([0, 2400], [s, 5600]), 1.6),
      t => Math.min(1, t / 0.03) * (t < s ? 0.4 + (0.6 * t) / s : 0),
    )
  d.add(x, slide, 0.5)
  d.add(x, d.ring(slide, PLATE, 0.02), 0.8)
  d.add(
    x,
    d.modes(
      0.45,
      PLATE.map(([f, g, t]) => [f, g, t * 1.6] as Mode),
      0.01,
    ),
    0.16,
    s,
  )
  return d.seal(x, 0.003, 0.08)
}
/** Through somebody: skin that parts, wet weight behind it, and fibres that go one after the other. deep: and what lies under that. */
export function slice(d: Dsp, deep: boolean): Wave {
  const x = d.buf(deep ? 0.55 : 0.4),
    part = d.env(d.band(d.white(0.14), glide(d.hz(4600, 6200), 1300, 0.07), 1.2), 0.001, deep ? 0.12 : 0.085)
  d.add(x, part, 1)
  d.add(x, flesh(d), 0.9, 0.006)
  let t = 0.008
  for (let i = 0; i < (deep ? 16 : 10); i++) {
    d.add(x, d.env(d.band(d.white(0.02), d.hz(900, 3600), 2.4), 0.0003, d.rand(0.004, 0.012)), d.rand(0.2, 0.7), t)
    t += d.rand(0.003, 0.011)
  }
  if (deep) {
    for (const at of [0.012, 0.026])
      d.add(
        x,
        d.modes(
          0.06,
          BONE.map(([f, g, k]) => [f * d.rand(0.62, 0.85), g, k * 1.3] as Mode),
          0.06,
        ),
        0.8,
        at,
      )
    const drop = d.env(d.sine(0.3, glide(150, 52, 0.08)), 0.001, 0.22)
    d.drive(drop, 1.8)
    d.add(x, drop, 0.9, 0.004)
  }
  d.drive(d.peak(x), 1.5)
  return d.seal(x, 0.0004, 0.06)
}
/** It has met something that is harder: the plate sings, and the hand feels it. */
export function clang(d: Dsp): Wave {
  const x = d.modes(
    0.5,
    PLATE.map(([f, g, t]) => [f * d.about(1, 0.02), g, t * 1.3] as Mode),
    0.02,
  )
  d.add(x, d.env(d.high(d.white(0.02), 3200), 0.0002, 0.012), 1.2)
  d.add(x, d.env(d.sine(0.1, glide(260, 140, 0.03)), 0.0006, 0.06), 0.6)
  return d.seal(x, 0.0001, 0.08)
}

const taped = (name: string, i: number): Wave | null => {
  const c = cut(name, i)
  return c && c.x.slice()
}
/** A little more chest than the microphone heard, that stood two steps off. */
const chest = (d: Dsp, x: Wave, much: number) => {
  const low = d.low(x.slice(), 240, 0.8)
  d.drive(d.peak(low), 1.6)
  return d.mix([d.peak(x), 1], [low, much])
}
/** Lays the end over the beginning. engine.py has moved the end so that the strokes fall on each other as well as they do, and so they add up to a little more than noise would: LIKE is by how much they are alike. */
const LIKE = 0.15
function round(d: Dsp, x: Wave, over: number): Wave {
  const m = Math.round(over * d.rate),
    n = x.length - m,
    out = x.slice(0, n)
  for (let i = 0; i < m; i++) {
    const u = ((i / m) * Math.PI) / 2,
      a = Math.sin(u),
      b = Math.cos(u)
    out[i] = (x[i] * a + x[n + i] * b) / Math.sqrt(1 + 2 * a * b * LIKE)
  }
  return out
}
function strokes(d: Dsp, sec: number, hz: (t: number) => number, rough: number, open: number): Wave {
  const p = d.pulses(sec, hz, rough, 0.34),
    hiss = d.high(d.white(sec), 2200)
  let e = 0
  for (let i = 0; i < hiss.length; i++) {
    e = Math.max(Math.abs(p[i]), e * 0.994)
    hiss[i] *= e
  }
  const x = d.ring(p, PIPE, 0.02)
  d.peak(x)
  d.add(x, d.peak(hiss), 0.22 * open)
  d.drive(x, 2.4)
  return d.low(x, 2600 + 7000 * open)
}
/** Must be the rate of the tape: a loop of it is not bent to another. */
export const ENGINE_RATE = TAPE_RATE
const SEAM = 0.12
export const idle = (d: Dsp): Wave => {
  const x = taped('saw.idle', 0)
  return x
    ? round(d, chest(d, x, 0.5), SEAM)
    : d.loop(
        strokes(d, 2.6, () => 44, 0.3, 0.3),
        0.3,
      )
}
export const run = (d: Dsp): Wave => {
  const x = taped('saw.run', 0)
  return x
    ? round(d, chest(d, x, 0.45), SEAM)
    : d.loop(
        strokes(d, 2.2, () => 148, 0.13, 1),
        0.3,
      )
}
export const start = (d: Dsp): Wave => {
  const x = taped('saw.start', 0)
  return d.seal(
    x
      ? chest(d, x, 0.6)
      : d.gain(
          strokes(d, 1.2, path([0, 18], [0.15, 60], [0.4, 120], [1.2, 46]), 0.4, 0.6),
          path([0, 0], [0.03, 1], [0.6, 0.9], [1.2, 0]),
        ),
    0.002,
    0.1,
  )
}
export const blip = (d: Dsp, i: number): Wave => {
  const x = taped('saw.blip', i)
  return d.seal(
    x
      ? chest(d, x, 0.5)
      : d.gain(
          strokes(d, 0.7, path([0, 50], [0.18, 150], [0.7, 60]), 0.2, 0.9),
          path([0, 0], [0.05, 1], [0.3, 0.8], [0.7, 0]),
        ),
    0.004,
    0.1,
  )
}
export const stop = (d: Dsp): Wave => {
  const x = taped('saw.stop', 0)
  return d.seal(
    x
      ? chest(d, x, 0.5)
      : d.gain(strokes(d, 1.1, path([0, 44], [0.4, 30], [1.1, 9]), 0.5, 0.25), path([0, 1], [0.4, 0.8], [1.1, 0])),
    0.01,
    0.15,
  )
}
/** The chain in somebody: every tooth takes a bit along and throws it, and it is wet in there. */
export function chew(d: Dsp): Wave {
  const s = 2.1,
    x = d.buf(s)
  for (let t = 0; t < s - 0.06; t += d.rand(0.012, 0.034))
    d.add(x, d.env(d.band(d.white(0.05), d.hz(480, 2100), 1.8), 0.0012, d.rand(0.012, 0.04)), d.rand(0.25, 1), t)
  d.add(x, d.bubbles(s, 120, 260, 1300, 0.25), 0.7)
  d.add(
    x,
    d.gain(d.low(d.pink(s), 420), t => 0.7 + 0.3 * Math.sin(t * 61) * Math.sin(t * 23)),
    1.5,
  )
  d.drive(d.peak(x), 1.8)
  return d.loop(x, 0.3)
}
/** The chain on iron or stone. */
export function screech(d: Dsp): Wave {
  const s = 1.7,
    x = d.buf(s)
  for (let t = 0; t < s - 0.1; t += d.rand(0.008, 0.02))
    d.add(
      x,
      d.modes(0.07, [
        [d.hz(1900, 2700), 1, 0.03],
        [d.hz(3600, 5200), 0.9, 0.03],
        [d.hz(6200, 8800), 0.5, 0.02],
      ]),
      d.rand(0.2, 1),
      t,
    )
  d.add(x, d.high(d.white(s), 3000), 0.1)
  return d.loop(d.peak(x), 0.3)
}
