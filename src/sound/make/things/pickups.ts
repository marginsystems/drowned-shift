import { clamp, glide, swell, type Dsp, type Wave } from '../../dsp.ts'
import { casing, clack } from '../steel.ts'
import { tokens } from './counter.ts'
import { hammer } from './planks.ts'

export function glint(d: Dsp): Wave {
  const x = d.buf(1.5)
  for (const [f, v] of [
    [1318, 0.6],
    [1331, 0.5],
    [1980, 0.35],
    [2637, 0.2],
  ]) {
    const s = d.sine(1.5, f)
    d.gain(s, swell([0, 0], [0.18, 1], [0.6, 0.5], [1.5, 0]))
    d.add(x, s, v)
  }
  d.add(
    x,
    d.gain(d.bubbles(1, 30, 1200, 3800, 0.1), t => Math.exp(-t * 2)),
    0.3,
  )
  return d.seal(x, 0.004, 0.15)
}

export function lure(d: Dsp): Wave {
  const s = 3,
    x = d.buf(s),
    k = d.pick([1, 1.122])
  for (const [f, v, beat] of [
    [660, 0.5, 1],
    [990, 0.4, 2],
    [1320, 0.3, 1],
    [1329, 0.3, 2],
  ] as const) {
    const hz = Math.round(f * k * s) / s
    d.add(
      x,
      d.fill(s, t => Math.sin(6.28318530718 * hz * t) * (0.6 + 0.4 * Math.sin((6.28318530718 * beat * t) / s))),
      v,
    )
  }
  return x
}

export function pickup(d: Dsp, id: 'fullcrate' | 'deadcalm' | 'doublescrip' | 'boards'): Wave {
  const x = d.buf(2.4),
    chord = (notes: number[], when: number, fade: number, v: number) => {
      for (const n of notes)
        d.add(
          x,
          d.modes(
            fade * 1.1,
            [
              [n, 0.6, fade],
              [n * 2.76, 0.2, fade * 0.4],
            ],
            0.002,
          ),
          v / notes.length,
          when,
        )
    }
  if (id === 'fullcrate') {
    for (let i = 0; i < 30; i++)
      d.add(x, casing(d, d.rand(0.8, 1.7), 0.25), d.rand(0.15, 0.5), Math.pow(d.r(), 0.8) * 0.8)
    d.add(x, clack(d, 1.5, 1), 1, 0.85)
    d.add(x, clack(d, 1.3, 1.1), 1.1, 1.01)
    chord([196, 294], 0, 1.4, 0.9)
  }
  if (id === 'doublescrip') {
    d.add(x, tokens(d, 22), 0.8)
    chord([392, 588], 0, 1, 0.6)
    chord([440, 660], 0.32, 1.3, 0.7)
  }
  if (id === 'boards') {
    for (let i = 0; i < 6; i++) {
      d.add(x, hammer(d, i), 0.7 + i * 0.06, i * 0.17)
    }
    chord([165, 247], 0, 1.5, 0.9)
  }
  if (id === 'deadcalm') {
    const pull = d.band(d.pink(0.75), glide(180, 1500, 0.7), 0.9)
    d.gain(pull, t => Math.min(1, t / 0.72) ** 3 * clamp((0.725 - t) / 0.005, 0, 1))
    d.add(x, d.peak(pull), 0.9)
    const drop = d.env(d.sine(1.4, glide(74, 27, 0.7)), 0.004, 1.4)
    d.drive(drop, 2)
    d.add(x, drop, 1.2, 0.84)
    d.add(x, d.env(d.low(d.white(0.8), glide(2600, 160, 0.5)), 0.002, 0.7), 0.5, 0.84)
    chord([110, 164.8], 0.84, 1.5, 0.8)
  }
  return d.seal(x, 0.002, 0.15)
}
