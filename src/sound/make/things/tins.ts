import { glide, path, swell, type Dsp, type Wave } from '../../dsp.ts'
import { clack } from '../steel.ts'
import { creak, knock } from '../wood.ts'

export const MEAL = {
  catch: 0.2,
  pulls: [0.36, 0.71],
  pull: 0.29,
  air: 1,
  gulps: [1.15, 1.3],
  toss: 1.46,
  floor: [2.09, 2.43, 2.57],
} as const

export function tin(d: Dsp): Wave {
  const x = d.buf(3),
    { floor } = MEAL
  d.add(x, clack(d, 1, 0.9, 1.2), 0.6)
  d.add(x, d.env(d.sine(0.16, glide(190, 420, 0.1)), 0.001, 0.09), 0.3, 0.01)
  d.add(x, knock(d, 0.8), 0.4, 0.07)
  d.add(x, d.env(d.low(d.white(0.06), 1300), 0.0008, 0.03), 0.5, MEAL.catch)
  d.add(
    x,
    d.modes(
      0.18,
      [
        [930, 0.6, 0.05],
        [1720, 0.4, 0.04],
      ],
      0.03,
    ),
    0.3,
    MEAL.catch,
  )
  MEAL.pulls.forEach((t, k) =>
    d.add(
      x,
      creak(
        d,
        MEAL.pull,
        d.hz(170, 210) + k * 40,
        d.hz(240, 290) + k * 60,
        [
          [1240, 0.7, 0.03],
          [2380, 1, 0.03],
          [3710, 0.8, 0.022],
          [5200, 0.5, 0.015],
        ],
        0.22,
      ),
      0.55 + 0.1 * k,
      t,
    ),
  )
  d.add(x, d.env(d.sine(0.09, glide(330, 720, 0.05)), 0.001, 0.06), 0.8, MEAL.air + 0.01)
  d.add(x, d.env(d.band(d.white(0.12), glide(900, 2600, 0.08), 1.5), 0.003, 0.08), 0.6, MEAL.air)
  d.add(
    x,
    d.modes(
      0.3,
      [
        [1105, 0.6, 0.1],
        [1960, 0.5, 0.08],
        [3240, 0.4, 0.06],
      ],
      0.02,
    ),
    0.4,
    MEAL.air + 0.03,
  )
  for (const t of MEAL.gulps) {
    d.add(x, d.env(d.sine(0.11, path([0, 170], [0.045, 290], [0.11, 130])), 0.008, 0.1), 0.85, t)
    d.add(x, d.env(d.band(d.white(0.07), 700, 2), 0.008, 0.05), 0.4, t - 0.01)
  }
  d.add(
    x,
    d.gain(d.band(d.white(0.24), path([0, 500], [0.1, 1300], [0.24, 600]), 0.9), swell([0, 0], [0.1, 1], [0.24, 0])),
    0.16,
    MEAL.toss,
  )

  floor.forEach((t, k) => {
    const v = [1, 0.5, 0.22][k]
    d.add(
      x,
      d.modes(
        0.34,
        [
          [d.about(1190, 0.05), 0.8, 0.09],
          [d.about(2080, 0.05), 0.7, 0.08],
          [d.about(3370, 0.05), 0.45, 0.05],
          [d.about(4900, 0.05), 0.2, 0.03],
        ],
        0.02,
      ),
      0.55 * v,
      t,
    )
    d.add(x, d.env(d.low(d.white(0.03), 1800), 0.0004, 0.012), 0.45 * v, t)
  })
  for (let t = 2.62, v = 0.16; t < 2.85; t += d.rand(0.03, 0.05), v *= 0.75)
    d.add(
      x,
      d.modes(
        0.08,
        [
          [d.about(1320, 0.08), 0.8, 0.03],
          [d.about(2240, 0.08), 0.5, 0.02],
        ],
        0.02,
      ),
      v,
      t,
    )
  return d.seal(x, 0.0004, 0.08)
}

export function tinLost(d: Dsp): Wave {
  const x = d.modes(
      1.1,
      [
        [1105, 0.5, 0.9],
        [1960, 0.4, 0.6],
        [3240, 0.2, 0.3],
      ],
      0.01,
    ),
    y = d.env(d.sine(1, glide(220, 82, 0.8)), 0.03, 1)
  return d.seal(
    d.mix([x, 0.35], [y, 0.7], [d.env(d.low(d.pink(0.9), glide(1800, 220, 0.8)), 0.02, 0.9), 0.6]),
    0.002,
    0.12,
  )
}
