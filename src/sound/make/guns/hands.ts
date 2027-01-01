import { glide, swell, type Dsp, type Wave } from '../../dsp.ts'
import { clack, rattle, slide } from '../steel.ts'
import { knock, lid } from './metal.ts'
import { lay } from './recorded.ts'

export function hinge(d: Dsp, i: number): Wave {
  const x = d.buf(0.32)
  lay(d, x, 'pump', 'dry', i, 0.005, 0.8, { lead: 0.005, rest: 0.038, pitch: 0.92 })
  d.add(x, d.peak(clack(d, 1.12, 0.95)), 0.85, 0.004)
  d.add(x, d.peak(clack(d, 1.45, 0.45)), 0.44, d.rand(0.018, 0.026))
  d.add(x, d.peak(slide(d, 0.2, 1450, 460)), 0.27, 0.035)
  d.add(x, d.peak(slide(d, 0.14, 2200, 3600)), 0.1, 0.051)
  return d.seal(x, 0.0004, 0.03)
}

export function thrown(d: Dsp, id: string, i = 0): Wave {
  const x = d.buf(0.6),
    s = id === 'pump' ? 1.4 : id === 'flare' ? 1.45 : 1.15,
    real = lay(d, x, id, 'home', i, 0.004, 1, { lead: 0.004, rest: 0.3, weight: 1.6 })
  d.add(x, d.peak(clack(d, s, id === 'lever' ? 1.2 : 0.8, id === 'lever' ? 1.08 : 0.92)), real ? 0.25 : 1)
  d.add(x, d.env(d.sine(0.12, glide(id === 'lever' ? 210 : 165, 82, 0.04)), 0.0008, 0.07), 0.8)
  d.add(x, d.peak(clack(d, s * 0.8, 0.4, 1.15)), real ? 0.1 : 0.3, d.rand(0.014, 0.03))
  if (id === 'lever')
    d.add(
      x,
      d.peak(
        d.modes(
          0.3,
          [
            [1510, 0.5, 0.2],
            [2660, 0.4, 0.15],
            [3890, 0.3, 0.1],
          ],
          0.03,
        ),
      ),
      0.5,
      0.002,
    )
  else if (id === 'pump') {
    d.add(
      x,
      d.peak(
        knock(d, [
          [354, 1, 0.13],
          [739, 0.84, 0.094],
          [1810, 0.64, 0.072],
        ]),
      ),
      0.79,
      0.004,
    )
    d.add(x, d.peak(clack(d, 1.04, 1.2)), 0.64, 0.022)
  } else d.add(x, lid(d), 0.4, 0.002)
  const air = d.band(d.pink(0.12), glide(1500, 500, 0.12), 0.8)
  d.gain(air, swell([0, 0.6], [0.02, 1], [0.12, 0]))
  d.add(x, d.peak(air), 0.1, 0.02)
  return d.seal(x, 0.0004, 0.05)
}

export function blow(d: Dsp, id: string): Wave {
  const x = d.buf(0.5),
    flat = (f: number) =>
      d.mix(
        [d.env(d.band(d.white(0.05), f, 0.7), 0.0004, 0.022), 1.2],
        [d.env(d.sine(0.08, glide(f * 0.26, f * 0.16, 0.03)), 0.0008, 0.05), 0.7],
      )
  d.add(x, d.peak(flat(id === 'smg' ? 820 : id === 'carbine' ? 700 : 620)), 0.7)
  if (id === 'smg') {
    d.add(x, d.peak(clack(d, 1, 0.35, 0.85)), 0.75, 0.003)
    d.add(x, rattle(d, 0.03, 2, 0.9), 0.16, 0.03)
  } else if (id === 'carbine') {
    d.add(
      x,
      d.peak(
        d.modes(
          0.14,
          [
            [335, 1, 0.05],
            [610, 0.6, 0.035],
            [1640, 0.5, 0.06],
            [2870, 0.35, 0.045],
          ],
          0.04,
        ),
      ),
      0.6,
      0.001,
    )
    d.add(x, rattle(d, 0.07, 4, 0.9), 0.2, 0.012)
  } else if (id === 'lmg') {
    d.add(
      x,
      d.peak(
        d.modes(
          0.26,
          [
            [228, 1, 0.11],
            [415, 0.8, 0.09],
            [702, 0.6, 0.06],
            [1180, 0.35, 0.04],
          ],
          0.04,
        ),
      ),
      0.85,
      0.001,
    )
    d.add(x, rattle(d, 0.16, 7, 1.1), 0.3, 0.02)
  } else
    d.add(
      x,
      d.peak(
        d.modes(
          0.42,
          [
            [486, 1, 0.2],
            [1015, 0.7, 0.16],
            [1790, 0.45, 0.1],
            [2960, 0.2, 0.06],
          ],
          0.02,
        ),
      ),
      0.7,
      0.001,
    )
  return d.seal(x, 0.0004, 0.05)
}

export function spin(d: Dsp): Wave {
  const s = d.rand(0.27, 0.32),
    x = d.band(
      d.pink(s),
      t => 480 + 620 * Math.sin((Math.PI * t) / s) ** 2 + 260 * Math.sin((4 * Math.PI * t) / s),
      1.2,
    )
  d.gain(x, t => (0.25 + 0.75 * Math.sin((2 * Math.PI * t) / s) ** 2) * Math.sin(Math.PI * Math.min(1, t / s)) ** 0.5)
  const y = d.buf(s + 0.05)
  d.add(y, d.peak(x), 0.8)
  for (let i = 0; i < 3; i++)
    d.add(y, clack(d, 0.55, 0.2, 1.3), d.rand(0.05, 0.12), s * (0.12 + 0.3 * i + d.r() * 0.08))
  return d.seal(y, 0.008, 0.05)
}

export function flick(d: Dsp): Wave {
  const leather = d.env(d.band(d.white(0.03), glide(1900, 3900, 0.015), 1.2), 0.003, 0.026)
  const air = d.env(d.band(d.pink(0.105), glide(d.rand(1450, 1850), 460, 0.065), 0.85), 0.014, 0.09)
  return d.seal(d.mix([d.peak(leather), 0.72], [d.peak(air), 1, 0.002]), 0.001, 0.015)
}

export function swap(d: Dsp): Wave {
  const x = d.env(d.band(d.pink(0.34), glide(420, 1700, 0.2), 0.6), 0.06, 0.26)
  return d.seal(
    d.mix(
      [x, 1.4],
      [clack(d, d.rand(0.9, 1.3), 0.35), 0.5, 0.13],
      [d.env(d.sine(0.1, 150), 0.003, 0.07), 0.5, 0.14],
      [rattle(d, 0.05, 3, 1), 0.16, 0.17],
    ),
    0.002,
    0.04,
  )
}
