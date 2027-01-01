import { glide, swell, type Dsp, type Mode, type Wave } from '../../dsp.ts'
import { BONE, palm, squelch } from '../flesh.ts'
import { type Floor, under } from '../floors.ts'
import { splash } from '../splash.ts'
import { drag } from './moves.ts'
import { SIZE } from './throat.ts'

const BOOM: Record<Floor, number> = { stone: 0.42, wood: 0.6, grate: 0.42, water: 0.4 }

const thud = (d: Dsp, f: number, s: number) =>
  d.mix(
    [d.env(d.sine(s * 2, glide(f * 1.6, f, 0.05)), 0.003, s * 1.5), 1],
    [d.env(d.low(d.white(s), glide(1500, 260, s)), 0.001, s), 0.7],
  )

export function knee(d: Dsp, floor: Floor): Wave {
  const x = d.buf(0.6),
    soft = floor === 'water' ? 0.5 : 1
  d.add(x, thud(d, d.rand(84, 104), 0.1), (floor === 'wood' ? 0.8 : 0.6) * BOOM[floor])
  d.add(
    x,
    d.modes(
      0.06,
      BONE.map(([f, g, t]) => [f * 0.62, g, t] as Mode),
      0.1,
    ),
    0.3 * soft,
  )
  d.add(x, d.env(d.low(d.white(0.1), 1500), 0.002, 0.06), 0.4)
  under(d, x, floor, 0.55)
  d.add(x, squelch(d, d.rand(0.07, 0.12)), 0.32, d.rand(0.05, 0.08))
  return d.seal(x, 0.0006, 0.06)
}

export function slap(d: Dsp, floor: Floor): Wave {
  const x = d.buf(0.6),
    f = d.rand(0.92, 1.12)
  d.add(x, palm(d, 1.5), 0.22)
  d.add(x, d.env(d.band(d.white(0.05), 1500 * f, 0.6), 0.0003, 0.024), 1.1)
  d.add(x, d.env(d.band(d.white(0.08), 560 * f, 0.9), 0.0008, 0.045), 0.9)
  for (let i = 0; i < 3; i++)
    d.add(
      x,
      d.env(d.band(d.white(0.02), d.hz(900, 2100), 1.2), 0.0004, 0.014),
      d.rand(0.2, 0.45),
      0.008 + i * d.rand(0.006, 0.013),
    )
  under(d, x, floor, 0.38)
  drag(d, x, d.rand(0.06, 0.1), d.rand(0.16, 0.26), 0.3)
  return d.seal(x, 0.0004, 0.08)
}

export function flop(d: Dsp, floor: Floor): Wave {
  const x = d.buf(1.1),
    after = d.rand(0.1, 0.19)
  d.add(x, thud(d, d.rand(52, 62), 0.2), 1.3 * BOOM[floor])
  d.add(x, d.env(d.low(d.pink(0.3), glide(900, 220, 0.2)), 0.004, 0.18), 0.8)
  under(d, x, floor, 1)
  d.add(x, splash(d, 0.45, 0.8), 0.24, 0.02)
  d.add(x, thud(d, d.rand(88, 112), 0.08), 0.6 * BOOM[floor], after)
  under(d, x, floor, 0.3, after)
  return d.seal(x, 0.0008, 0.1)
}

export function rest(d: Dsp, i: number): Wave {
  const x = d.buf(2.5),
    sec = d.rand(0.55, 0.95),
    size = SIZE[(i * 3) % SIZE.length],
    from = d.rand(0.02, 0.08)
  const air = d.mix(
    [d.band(d.white(sec), glide(1250 * size, 520 * size, sec), 1.7), 1],
    [d.band(d.white(sec), glide(2700 * size, 1700 * size, sec), 3), 0.35],
  )
  d.gain(air, swell([0, 0], [0.07, 1], [sec * 0.45, 0.5], [sec, 0]))
  d.add(x, d.peak(air), 0.5, from)
  d.add(
    x,
    d.gain(d.bubbles(sec, 34, 160, 620, 0.2), t => Math.sin(Math.PI * Math.min(1, t / sec))),
    0.5,
    from + 0.05,
  )
  const run = d.band(d.pink(1.5), glide(2600, 1500, 1.4), 0.7)
  let g = 0,
    to = 0
  d.gain(run, t => {
    if (d.r() < 0.003) to = d.r()
    g += (to - g) * 0.003
    return g * Math.exp(-t * 2.1)
  })
  d.add(x, run, 0.85, 0.1)
  d.add(
    x,
    d.gain(
      d.bubbles(2.1, t => 85 * Math.exp(-t * 2.2) + 5, 700, 3400, 0.1),
      t => Math.exp(-t * 1.1),
    ),
    0.38,
    0.15,
  )
  return d.seal(x, 0.01, 0.2)
}
