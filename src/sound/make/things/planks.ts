import { glide, path, swell, type Dsp, type Mode, type Wave } from '../../dsp.ts'
import { splash } from '../splash.ts'
import { BOARD, creak, knock } from '../wood.ts'

const NAIL: Mode[] = [
  [2650, 0.7, 0.05],
  [4120, 0.6, 0.04],
  [6350, 0.35, 0.025],
]

const SQUEAL: Mode[] = [
  [1460, 1, 0.02],
  [2550, 0.8, 0.016],
  [3900, 0.5, 0.012],
]

export function plankHand(d: Dsp): Wave {
  const x = d.buf(0.42),
    tap = (f: number, v: number, t: number) =>
      d.add(
        x,
        d.mix(
          [
            d.modes(
              0.07,
              [
                [f, 1, 0.03],
                [f * 1.93, 0.6, 0.02],
                [f * 3.4, 0.35, 0.012],
              ],
              0.06,
            ),
            1,
          ],
          [d.env(d.low(d.white(0.02), 2600), 0.0004, 0.012), 0.6],
        ),
        v,
        t,
      )
  d.add(
    x,
    d.mix(
      [d.env(d.low(d.white(0.08), glide(2300, 420, 0.05)), 0.001, 0.055), 1],
      [d.modes(0.12, BOARD, 0.08), 0.9],
      [d.env(d.sine(0.1, glide(150, 84, 0.05)), 0.002, 0.07), 0.5],
    ),
    0.8,
  )
  let t = d.rand(0.03, 0.045)
  for (let i = 0; i < 4; i++) {
    tap(d.hz(340, 620), d.rand(0.3, 0.6), t)
    t += d.rand(0.014, 0.03)
  }
  d.add(
    x,
    d.gain(d.bubbles(0.3, 40, 700, 3000, 0.1), t => Math.exp(-t * 9)),
    0.14,
    0.03,
  )
  return d.seal(x, 0.0006, 0.06)
}

export function plankCreak(d: Dsp, bad: number): Wave {
  const s = d.rand(0.3, 0.42) + bad * 0.04,
    x = d.buf(s + 0.22),
    low = d.hz(62, 88) * (1 + bad * 0.12)
  d.add(
    x,
    creak(
      d,
      s,
      low,
      low * d.rand(1.5, 1.9),
      [
        [240, 0.8, 0.06],
        [505, 0.9, 0.045],
        [890, 0.5, 0.03],
        [1600, 0.22, 0.02],
      ],
      0.55,
    ),
    1,
  )
  if (bad)
    d.add(x, creak(d, s * 0.8, d.hz(300, 440), d.hz(620, 980), SQUEAL, 0.35), 0.6 + 0.15 * bad, d.rand(0.02, 0.06))
  const many = [3, 7, 18][bad]
  for (let i = 0; i < many; i++)
    d.add(
      x,
      d.env(d.band(d.white(0.03), d.hz(500, 2600), 1.6), 0.0004, d.rand(0.006, 0.018)),
      d.rand(0.15, 0.45) * (1 + bad * 0.35),
      s * Math.pow((i + d.r()) / many, 0.8),
    )

  if (bad > 1) d.add(x, d.drive(knock(d, d.rand(1, 1.3)), 1.4), 0.75, s * d.rand(0.35, 0.6))
  return d.seal(x, 0.004, 0.08)
}

export function plankTear(d: Dsp): Wave {
  const x = d.buf(1.15),
    s = d.rand(0.012, 0.03)
  d.add(x, creak(d, 0.16, d.hz(700, 1000), d.hz(1200, 1700), SQUEAL, 0.3), 0.3, s)
  for (let i = 0; i < 16; i++)
    d.add(
      x,
      d.env(d.band(d.white(0.03), d.hz(600, 3200), 1.6), 0.0004, d.rand(0.008, 0.02)),
      d.rand(0.2, 0.7) * (1 - i / 26),
      0.2 * Math.pow((i + d.r()) / 16, 1.3),
    )
  const snap = d.mix(
    [knock(d, 0.85), 1.1],
    [d.env(d.high(d.white(0.05), 1200), 0.0002, 0.035), 0.9],
    [d.env(d.sine(0.14, glide(190, 85, 0.05)), 0.0008, 0.1), 0.9],
  )
  d.drive(snap, 1.8)
  d.add(x, snap, 1, s)
  let t = s + d.rand(0.3, 0.42),
    v = 0.6
  for (let i = 0; i < 4; i++) {
    d.add(x, knock(d, d.rand(0.9, 1.25)), v, t)
    t += d.rand(0.05, 0.13)
    v *= 0.62
  }
  d.add(x, d.modes(0.1, NAIL, 0.1), 0.12, t)
  return d.seal(x, 0.002, 0.05)
}

export function lastPlank(d: Dsp): Wave {
  const x = d.buf(3.05),
    tear = d.rand(0.02, 0.04)
  d.add(
    x,
    creak(
      d,
      tear + 0.12,
      260,
      720,
      [
        [640, 1, 0.03],
        [1180, 0.8, 0.02],
        [2050, 0.4, 0.014],
      ],
      0.4,
    ),
    0.5,
  )
  const snap = d.mix(
    [knock(d, 1.9), 1.2],
    [knock(d, 1.1), 0.9, 0.012],
    [d.env(d.band(d.white(0.09), glide(2100, 700, 0.08), 0.5), 0.0003, 0.06), 0.9],
    [d.env(d.sine(0.34, glide(128, 44, 0.09)), 0.001, 0.26), 1.3],
  )
  d.drive(d.peak(snap), 2.6)
  d.add(x, snap, 1.7, tear)

  for (let i = 0; i < 34; i++)
    d.add(
      x,
      d.env(d.band(d.white(0.04), d.hz(420, 2200), 1.4), 0.0004, d.rand(0.01, 0.03)),
      d.rand(0.25, 0.7) * (1 - i / 48),
      tear + 0.3 * Math.pow((i + d.r()) / 34, 0.8),
    )
  for (const [t, size, v] of [
    [0.12, 1.1, 0.5],
    [0.2, 0.95, 0.42],
    [0.29, 1.3, 0.5],
  ])
    d.add(x, knock(d, size), v, tear + t * d.rand(0.85, 1.02))
  let t = tear + d.rand(0.5, 0.58),
    v = 0.6
  for (let i = 0; i < 5; i++) {
    d.add(x, knock(d, d.rand(1.3, 1.9)), v, t)
    t += d.rand(0.07, 0.16)
    v *= 0.6
  }
  d.add(x, d.modes(0.1, NAIL, 0.1), 0.1, t)
  d.add(x, splash(d, 1.5, 2), 0.5, tear + 0.1)
  const wind = d.band(d.pink(2.6), path([0, 340], [0.5, 720], [1.4, 420], [2.6, 300]), 1.5)
  d.gain(wind, swell([0, 0], [0.4, 1], [1.3, 0.55], [2.6, 0]))
  d.add(x, d.peak(wind), 0.3, tear + 0.15)
  return d.seal(x, 0.002, 0.3)
}

export function hammer(d: Dsp, step: number): Wave {
  const x = d.buf(0.62),
    blow = (tune: number, hard: number) =>
      d.mix(
        [
          d.modes(
            0.08,
            NAIL.map(([f, g, t]) => [f * tune, g, t] as Mode),
            0.02,
          ),
          0.55,
        ],
        [knock(d, 1.1), 1],
        [d.env(d.sine(0.1, glide(210, 120, 0.04)), 0.0006, 0.07), 0.8 * hard],
      )
  const tune = 0.92 + step * 0.035
  d.add(x, blow(tune, 0.7), 0.8)
  d.add(x, blow(tune * 1.13, 1), 1, d.rand(0.19, 0.22))
  d.add(x, creak(d, 0.07, 300, 190, BOARD, 0.4), 0.2, 0.27)
  return d.seal(x, 0.0004, 0.04)
}
