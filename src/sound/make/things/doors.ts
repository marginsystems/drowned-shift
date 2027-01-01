import { glide, path, swell, type Dsp, type Wave } from '../../dsp.ts'
import { splash } from '../splash.ts'
import { clack, rattle } from '../steel.ts'
import { creak } from '../wood.ts'

export function shutter(d: Dsp): Wave {
  const x = d.buf(2.7)
  d.add(x, clack(d, 2.2, 1.6, 0.8), 1)
  d.add(
    x,
    d.modes(
      0.6,
      [
        [182, 0.8, 0.5],
        [337, 0.7, 0.42],
        [611, 0.5, 0.3],
        [1190, 0.3, 0.2],
      ],
      0.04,
    ),
    0.6,
    0.06,
  )
  let t = 0.22,
    gap = 0.085
  while (t < 1.95) {
    d.add(
      x,
      d.mix(
        [
          d.modes(0.14, [
            [d.about(410, 0.1), 0.6, 0.1],
            [d.about(890, 0.1), 0.7, 0.09],
            [d.about(1720, 0.1), 0.5, 0.06],
            [d.about(3300, 0.1), 0.3, 0.03],
          ]),
          1,
        ],
        [d.env(d.band(d.white(0.03), 2300, 0.8), 0.0005, 0.02), 0.5],
      ),
      d.rand(0.28, 0.5),
      t,
    )
    t += gap * d.rand(0.85, 1.15)
    gap = Math.max(0.034, gap * 0.95)
  }
  const roll = d.band(d.brown(1.8), 210, 0.8)
  d.gain(roll, swell([0, 0], [0.4, 1], [1.6, 1], [1.8, 0]))
  d.add(x, d.peak(roll), 0.4, 0.2)
  d.add(
    x,
    d.modes(
      0.6,
      [
        [140, 1, 0.45],
        [296, 0.8, 0.4],
        [521, 0.6, 0.3],
        [1030, 0.4, 0.2],
      ],
      0.03,
    ),
    1,
    1.98,
  )
  d.add(x, rattle(d, 0.2, 5, 1.8), 0.3, 2.02)
  return d.seal(x, 0.0006, 0.15)
}

export function freezer(d: Dsp): Wave {
  const x = d.buf(2.8)
  d.add(x, clack(d, 2.6, 1.2, 0.7), 0.9)
  d.add(x, d.env(d.sine(0.2, glide(140, 70, 0.08)), 0.001, 0.16), 1, 0.02)
  const kiss = d.band(d.white(0.18), glide(500, 1900, 0.15), 2)
  d.gain(kiss, t => (t / 0.18) ** 2)
  d.add(x, kiss, 0.8, 0.28)
  d.add(x, d.env(d.sine(0.15, glide(80, 130, 0.1)), 0.01, 0.1), 0.8, 0.44)
  const cold = d.low(d.pink(1.8), path([0, 3000], [0.4, 1300], [1.8, 300]))
  d.gain(cold, swell([0, 0], [0.12, 1], [0.7, 0.5], [1.8, 0]))
  d.add(x, cold, 0.8, 0.45)
  d.add(
    x,
    creak(
      d,
      1.1,
      46,
      74,
      [
        [230, 1, 0.12],
        [415, 0.8, 0.1],
        [820, 0.5, 0.07],
        [1530, 0.25, 0.04],
      ],
      0.45,
    ),
    0.5,
    0.7,
  )
  d.add(
    x,
    d.modes(
      0.6,
      [
        [92, 1, 0.4],
        [207, 0.7, 0.3],
        [433, 0.4, 0.2],
      ],
      0.03,
    ),
    0.8,
    1.85,
  )
  return d.seal(x, 0.0006, 0.2)
}

export function netGate(d: Dsp): Wave {
  const x = d.buf(2.3)
  for (let i = 0, t = 0; t < 1.3; i++, t += d.rand(0.07, 0.1)) {
    d.add(x, clack(d, 1.4, 0.5, 0.85 + i * 0.02), 0.55, t)
    d.add(
      x,
      d.modes(0.1, [
        [d.about(520, 0.1), 0.5, 0.07],
        [d.about(940, 0.1), 0.3, 0.05],
      ]),
      0.3,
      t + 0.01,
    )
  }
  const rope = d.band(d.pink(1.5), path([0, 500], [1.5, 1100]), 1)
  d.gain(rope, t => (0.5 + 0.5 * Math.sin(t * 38)) * Math.sin((Math.PI * t) / 1.5))
  d.add(x, rope, 0.8)
  d.add(x, rattle(d, 0.5, 14, 1.5), 0.35, 1.3)
  d.add(x, splash(d, 0.7, 1.3), 0.5, 1.42)
  return d.seal(x, 0.0006, 0.15)
}
