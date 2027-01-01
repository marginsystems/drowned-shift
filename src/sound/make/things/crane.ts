import { glide, path, swell, type Dsp, type Wave } from '../../dsp.ts'
import { splash } from '../splash.ts'
import { clack } from '../steel.ts'
import { BOARD, creak, knock } from '../wood.ts'
import { tokens } from './counter.ts'

export function hoist(d: Dsp): Wave {
  const s = 2.2,
    x = d.buf(s),
    motor = d.pulses(s, t => 47 + 1.6 * Math.sin(t * 5.71), 0.12, 0.4)
  d.add(
    x,
    d.peak(
      d.low(
        d.ring(motor, [
          [94, 1, 0.05],
          [188, 0.8, 0.04],
          [410, 0.6, 0.03],
          [1180, 0.3, 0.02],
        ]),
        1900,
      ),
    ),
    0.6,
  )
  for (let t = 0.01; t < s - 0.1; t += 0.1)
    d.add(
      x,
      d.modes(0.12, [
        [d.about(735, 0.05), 0.6, 0.08],
        [d.about(1620, 0.05), 0.6, 0.07],
        [d.about(2950, 0.05), 0.4, 0.04],
      ]),
      d.rand(0.3, 0.5),
      t,
    )
  d.add(x, d.gain(d.bubbles(s, 34, 600, 2600, 0.1), 0.35), 0.4)
  return d.loop(d.drive(d.peak(x), 1.3), 0.15)
}

export function crateUp(d: Dsp): Wave {
  const x = d.buf(2.6)
  d.add(x, splash(d, 1.5, 3), 1, 0.05)
  const pour = d.band(d.white(2.2), path([0, 900], [2.2, 2400]), 0.5)
  d.gain(pour, swell([0, 0], [0.25, 1], [1, 0.5], [2.2, 0]))
  d.add(x, pour, 0.4, 0.15)
  d.add(
    x,
    d.gain(
      d.bubbles(2.2, t => 170 * Math.exp(-t) + 10, 300, 2400),
      t => Math.exp(-t * 0.9),
    ),
    0.5,
    0.2,
  )
  d.add(
    x,
    d.modes(
      0.8,
      [
        [86, 1, 0.6],
        [173, 0.7, 0.5],
        [402, 0.4, 0.3],
      ],
      0.03,
    ),
    0.8,
  )
  return d.seal(x, 0.004, 0.25)
}

export function crateJack(d: Dsp): Wave {
  const x = d.buf(0.8)
  for (let i = 0, t = 0.02; i < 5; i++, t += 0.062) d.add(x, clack(d, 1.1, 0.7, 0.8), 0.5 + 0.1 * i, t)
  d.add(x, creak(d, 0.36, 74, 118, BOARD, 0.5), 0.55, 0.2)
  return d.seal(x, 0.002, 0.12)
}

export function crateKnock(d: Dsp): Wave {
  const x = d.buf(0.62)
  d.add(
    x,
    d.modes(
      0.34,
      [
        [94, 1, 0.1],
        [167, 0.95, 0.085],
        [312, 0.65, 0.055],
        [574, 0.35, 0.03],
      ],
      0.05,
    ),
    1,
  )
  d.add(x, d.env(d.low(d.white(0.06), 820), 0.0008, 0.035), 0.7)
  d.add(
    x,
    d.low(
      d.bubbles(0.4, t => 60 * Math.exp(-t * 6), 160, 620, 0.2),
      900,
    ),
    0.22,
    0.03,
  )
  d.add(
    x,
    d.modes(
      0.16,
      [
        [1190, 0.7, 0.04],
        [1870, 0.5, 0.03],
      ],
      0.08,
    ),
    0.09,
    0.012,
  )
  return d.seal(d.drive(d.peak(d.low(x, 2600)), 2.4), 0.001, 0.1)
}

export function crateLid(d: Dsp): Wave {
  const x = d.buf(1.55)
  d.add(x, creak(d, 0.47, 58, 168, BOARD, 0.45), 0.8)
  d.add(
    x,
    d.modes(
      0.7,
      [
        [71, 1, 0.22],
        [118, 0.9, 0.17],
        [233, 0.7, 0.11],
        [466, 0.4, 0.06],
        [905, 0.25, 0.04],
      ],
      0.03,
    ),
    1.3,
    0.48,
  )
  d.add(x, d.env(d.low(d.white(0.12), 2100), 0.0007, 0.06), 0.9, 0.48)
  d.add(x, clack(d, 1.7, 1.3, 0.7), 0.5, 0.495)
  d.add(x, knock(d, 1.4), 0.34, 0.66)
  d.add(x, knock(d, 1.2), 0.16, 0.77)
  return d.seal(x, 0.003, 0.2)
}

export function crateFind(d: Dsp): Wave {
  const x = d.buf(0.45)
  d.add(
    x,
    d.modes(
      0.36,
      [
        [d.about(262, 0.02), d.rand(0.3, 0.8), 0.075],
        [d.about(655, 0.02), d.rand(0.5, 0.9), 0.085],
        [d.about(1310, 0.06), d.rand(0.3, 0.8), 0.06],
        [d.about(2130, 0.1), d.rand(0.15, 0.6), 0.04],
      ],
      0.015,
    ),
    1,
  )
  d.add(x, d.env(d.low(d.white(0.03), 2600), 0.0006, 0.014), 0.3)
  d.add(
    x,
    d.gain(d.bubbles(0.3, 40, 700, 2200, 0.1), t => Math.exp(-t * 9)),
    0.22,
    0.02,
  )
  return d.seal(d.drive(d.peak(x), 1.8), 0.001, 0.08)
}

const bell = (d: Dsp, f: number, long: number): Wave =>
  d.modes(
    long * 1.25,
    [
      [f * 0.5, 0.45, long],
      [f, 0.9, long * 0.85],
      [f * 1.189, 0.22, long * 0.6],
      [f * 1.5, 0.3, long * 0.65],
      [f * 2.003, 0.4, long * 0.5],
      [f * 2.74, 0.16, long * 0.3],
      [f * 4.1, 0.06, long * 0.16],
    ],
    0.002,
  )

export function crateGreat(d: Dsp): Wave {
  const x = d.buf(3.1)
  d.add(x, bell(d, 587.3, 2.1), 1, 0.01)
  d.add(x, bell(d, 880, 2.1), 0.95, 0.2)
  d.add(x, d.env(d.sine(1.1, glide(116, 73.4, 0.1)), 0.004, 0.8), 0.8, 0.01)
  d.add(x, splash(d, 0.7, 0.8), 0.3, 0.03)
  d.add(x, tokens(d, 3), 0.22, 0.3)
  d.low(x, 6200)
  return d.seal(x, 0.001, 0.5)
}

export function crateGood(d: Dsp): Wave {
  const x = d.buf(1.1)
  d.add(x, bell(d, 440, 0.62), 0.8, 0.01)
  d.add(x, knock(d, 1.1), 0.6)
  d.add(x, splash(d, 0.4, 0.5), 0.16, 0.02)
  return d.seal(x, 0.0008, 0.2)
}

export function cratePoor(d: Dsp): Wave {
  const x = d.buf(0.95)
  d.add(x, d.env(d.sine(0.3, glide(126, 66, 0.07)), 0.002, 0.14), 1)
  d.add(x, d.env(d.low(d.pink(0.24), glide(1500, 320, 0.1)), 0.002, 0.12), 1.1)
  d.add(x, d.low(splash(d, 0.45, 1.1), 1500), 0.5, 0.02)
  d.add(
    x,
    d.gain(d.bubbles(0.6, 22, 240, 900, 0.25), t => Math.exp(-t * 4)),
    0.4,
    0.22,
  )
  d.low(x, 2400)
  return d.seal(x, 0.001, 0.12)
}

export function rail(d: Dsp): Wave {
  const s = 2.4,
    x = d.buf(s)
  d.add(
    x,
    d.peak(
      d.ring(d.high(d.low(d.brown(s), 700), 60), [
        [83, 1, 0.06],
        [207, 0.8, 0.05],
        [523, 0.5, 0.03],
        [1310, 0.25, 0.02],
      ]),
    ),
    0.55,
  )
  for (let t = 0.02; t < s - 0.2; t += 0.4)
    for (const k of [0, 0.07])
      d.add(
        x,
        d.modes(0.2, [
          [d.about(286, 0.03), 0.8, 0.07],
          [d.about(741, 0.03), 0.6, 0.05],
          [d.about(1530, 0.03), 0.3, 0.03],
        ]),
        k ? 0.35 : 0.6,
        t + k,
      )
  d.add(
    x,
    creak(
      d,
      0.8,
      21,
      34,
      [
        [262, 1, 0.04],
        [471, 0.8, 0.035],
        [838, 0.4, 0.02],
      ],
      0.5,
    ),
    0.45,
    0.7,
  )
  d.add(x, d.gain(d.bubbles(s, 9, 700, 2300, 0.12), 0.4), 0.5)
  return d.loop(d.peak(x), 0.15)
}

export function crateSunk(d: Dsp): Wave {
  const x = d.buf(3)
  d.add(x, d.env(d.pulses(1.4, glide(74, 41, 1.2), 0.6), 0.2, 1.6), 0.25)
  const y = d.ring(x, [
    [290, 1, 0.02],
    [690, 0.7, 0.016],
    [1900, 0.3, 0.01],
  ])
  d.peak(y, 0.5)
  d.add(y, splash(d, 1.4, 3), 1, 0.75)
  d.add(
    y,
    d.gain(
      d.bubbles(2, t => 60 * Math.exp(-t * 0.8), 130, 700, 0.2),
      t => Math.exp(-t * 0.8),
    ),
    0.7,
    0.95,
  )
  d.add(
    y,
    d.modes(
      1,
      [
        [233, 0.5, 0.9],
        [277, 0.5, 0.8],
      ],
      0.004,
    ),
    0.35,
    0.05,
  )
  return d.seal(y, 0.004, 0.3)
}
