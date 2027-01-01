import { glide, swell, type Dsp, type Mode, type Wave } from '../../dsp.ts'
import { casing, clack, rattle, slide } from '../steel.ts'
import { knock } from '../wood.ts'

const TOKEN: Mode[] = [
  [2890, 1, 0.16],
  [4370, 0.75, 0.13],
  [6480, 0.5, 0.09],
  [8950, 0.3, 0.05],
]

export function tokens(d: Dsp, count: number): Wave {
  const x = d.buf(0.3 + count * 0.06),
    one = () => {
      const f = d.about(1, 0.09)
      return d.modes(
        0.17,
        TOKEN.map(([a, g, t]) => [a * f, g, t] as Mode),
        0.008,
      )
    }
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i * 0.042 * d.rand(0.6, 1.4) : 0
    d.add(x, one(), d.rand(0.5, 1), t)
    if (count > 1) d.add(x, one(), d.rand(0.15, 0.4), t + d.rand(0.03, 0.07))
  }
  return d.seal(x, 0.0004, 0.04)
}

export function pay(d: Dsp): Wave {
  const x = d.buf(0.75)
  d.add(x, tokens(d, 5), 0.7)
  d.add(x, slide(d, 0.16, 1300, 700), 0.5, 0.2)
  d.add(x, knock(d, 1.2), 0.9, 0.36)
  d.add(x, tokens(d, 3), 0.3, 0.37)
  return d.seal(x, 0.0004, 0.05)
}

export function refused(d: Dsp): Wave {
  const x = d.buf(0.4),
    shut = () =>
      d.mix(
        [
          d.modes(
            0.08,
            [
              [128, 1, 0.07],
              [247, 0.8, 0.05],
              [530, 0.3, 0.03],
            ],
            0.02,
          ),
          1,
        ],
        [clack(d, 1.6, 0.15, 0.6), 0.4],
      )
  d.add(x, shut(), 1)
  d.add(x, shut(), 0.8, 0.115)
  return d.seal(x, 0.0008, 0.04)
}

export function unhook(d: Dsp): Wave {
  const x = d.buf(0.7)
  d.add(x, clack(d, 1.5, 1.6, 0.9), 0.8)
  d.add(
    x,
    d.modes(
      0.5,
      [
        [705, 0.5, 0.35],
        [1533, 0.4, 0.28],
        [2610, 0.3, 0.2],
      ],
      0.04,
    ),
    0.5,
    0.01,
  )
  d.add(x, rattle(d, 0.12, 5, 1.2), 0.5, 0.16)
  d.add(x, clack(d, 1.2, 0.6), 0.9, 0.36)
  return d.seal(x, 0.0004, 0.06)
}

export function overhaul(d: Dsp, level: number): Wave {
  const x = d.buf(2.3),
    pace = [0.46, 0.34, 0.27][level - 1]
  let t = 0.27
  d.add(x, slide(d, 0.12, 1700, 800), 0.5)
  d.add(x, clack(d, 1.5, 0.6, 0.9), 0.8, 0.09)
  for (let k = 0; k < level; k++, t += pace)
    for (const [after, tune, v] of [
      [0, 1, 0.75],
      [pace * 0.42, 1.12, 1],
    ]) {
      const f = 610 * tune * (1 + k * 0.09)
      d.add(
        x,
        d.modes(
          0.34,
          [
            [f, 1, 0.2 / tune],
            [f * 2.71, 0.6, 0.11],
            [f * 4.9, 0.25, 0.05],
          ],
          0.01,
        ),
        0.5 * v,
        t + after,
      )
      d.add(x, d.env(d.sine(0.12, glide(190, 105, 0.04)), 0.0008, 0.07), 0.9 * v, t + after)
      d.add(x, d.env(d.low(d.white(0.04), 1500), 0.0005, 0.014), 0.6 * v, t + after)
    }
  t += 0.02
  d.add(x, slide(d, 0.16, 700, 1500), 0.3, t)
  d.add(x, slide(d, 0.16, 1500, 700), 0.34, t + 0.17)
  d.add(x, slide(d, 0.07, 900, 2100), 0.5, t + 0.37)
  d.add(x, clack(d, 2.1, 0.9, 0.85), 1.1, t + 0.43)
  d.add(x, d.env(d.sine(0.12, glide(150, 78, 0.05)), 0.001, 0.08), 0.8, t + 0.435)

  const ring = [293.7, 349.2, 440][level - 1]
  const charge = d.band(d.pulses(0.43, glide(43, 140, 0.42), 0.25), glide(315, ring * 3, 0.41), 1.2)
  d.add(x, d.gain(d.peak(charge), swell([0, 0], [0.34, 0.17], [0.41, 0.4], [0.43, 0])), 1, t)

  d.add(
    x,
    d.modes(
      0.21,
      [
        [ring, 0.42, 0.16],
        [ring * 1.5, 0.32, 0.13],
        [ring * 2.71, 0.2, 0.08],
      ],
      0.003,
    ),
    1,
    t + 0.435,
  )
  return d.seal(x.subarray(0, Math.ceil((t + 0.65) * d.rate)), 0.0006, 0.075)
}

export function ringing(d: Dsp): Wave {
  const f = d.hz(560, 610),
    x = d.modes(
      0.9,
      [
        [f, 1, 0.62],
        [f * 1.49, 0.7, 0.5],
        [f * 2.76, 0.28, 0.26],
        [f * 4.05, 0.08, 0.12],
      ],
      0.01,
    )
  return d.seal(
    d.gain(x, t => Math.min(1, t / 0.006)),
    0.002,
    0.2,
  )
}

export function ammo(d: Dsp): Wave {
  const x = d.buf(0.8)
  d.add(x, knock(d, 1.3), 0.8)
  for (let i = 0; i < 14; i++) d.add(x, casing(d, d.rand(0.8, 1.5), 0.2), d.rand(0.12, 0.4), 0.04 + d.r() * 0.4)
  d.add(x, clack(d, 1.3, 0.5), 0.9, 0.52)
  return d.seal(x, 0.0006, 0.05)
}
