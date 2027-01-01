import { glide, type Dsp, type Mode, type Wave } from '../../dsp.ts'
import { clack, rattle, slide } from '../steel.ts'
import { knock, ring, twang } from './metal.ts'
import { lay } from './recorded.ts'
import { GUNS, heavy } from './specs.ts'

export const JAMS = ['sidearm', 'carbine', 'smg', 'lmg'] as const

export const RACK: Record<string, number> = { sidearm: 0.266, carbine: 0.31, smg: 0.28, lmg: 0.355 },
  QUICK = 1.45

export function action(d: Dsp, id: string, i = 0): Wave {
  const x = d.buf(id === 'lever' ? 0.55 : 0.2),
    put = (w: Wave, level: number, when: number) => d.add(x, w, level, when)
  if (id === 'pump') {
    if (!lay(d, x, id, 'back', i, 0.006, 0.86, { lead: 0.006, rest: 0.025, weight: 0.4, pitch: 1.24 })) {
      put(d.peak(clack(d, 0.85, 0.95, 1.18)), 0.8, 0.005)
      put(d.peak(twang(d, 915)), 0.27, 0.008)
      put(d.peak(slide(d, 0.06, 1500, 4100)), 0.19, 0.012)
    }
  } else if (id === 'lever' && lay(d, x, id, 'back', i, 0.055, 0.62, { lead: 0.055, rest: 0.1 })) {
    lay(d, x, id, 'home', i, d.about(0.202, 0.02), 1.05, { lead: 0.1, rest: 0.2 })
    put(ring(d), 0.12, 0.204)
  } else if (id === 'lever') {
    put(clack(d, 1.05, 1.1, 1.1), 0.8, 0)
    put(slide(d, 0.06, 1700, 3400), 0.35, 0.02)
    put(
      d.modes(
        0.12,
        [
          [1510, 0.5, 0.1],
          [2660, 0.4, 0.08],
          [3890, 0.3, 0.06],
        ],
        0.03,
      ),
      0.5,
      0.085,
    )
    put(clack(d, 1.2, 1.2), 1.05, d.about(0.2, 0.05))
  } else
    for (const [n, [when, kind, level]] of GUNS[id].action.entries()) {
      const pistol = id === 'sidearm',
        t = pistol ? when : d.about(when, 0.1)
      const real =
        kind === 'knock' &&
        lay(d, x, id, n ? 'home' : 'back', i, t, level * 0.8, {
          lead: pistol ? 0.004 : 0.012,
          rest: 0.03,
          weight: pistol ? 1.15 : 0.5,
        })
      if (pistol)
        put(
          d.modes(
            0.06,
            [
              [365, 0.6, 0.046],
              [930, 0.35, 0.031],
            ],
            0.04,
          ),
          level * (real ? 0.75 : 0.28),
          t,
        )
      put(
        kind === 'belt'
          ? rattle(d, 0.06, 5, 1.1)
          : kind === 'spring'
            ? twang(d, id === 'harpoon' ? 190 : 415)
            : kind === 'air'
              ? d.env(d.high(d.white(0.12), 2600), 0.004, 0.09)
              : knock(d, GUNS[id].steel),
        real ? level * 0.5 : level,
        t,
      )
    }
  return d.seal(x, 0.0004, 0.02)
}

export function lock(d: Dsp, id: string, i = 0): Wave {
  const x = d.buf(0.34),
    { steel } = GUNS[id],
    t = id === 'sidearm' ? 0.025 : d.about(0.062, 0.06),
    real = lay(d, x, id, 'back', i, t, 1, { lead: id === 'sidearm' ? 0.004 : 0.014, rest: 0.16, weight: 0.8 })
  d.add(x, d.peak(knock(d, steel)), real ? 0.3 : 1, t)
  d.add(
    x,
    d.peak(
      d.modes(
        0.24,
        steel.map(([f, g, s]) => [f * 0.82, g, s * 3.2] as Mode),
        0.02,
      ),
    ),
    0.22,
    t + 0.002,
  )
  return d.seal(x, 0.0004, 0.04)
}

export function jam(d: Dsp, id: string, what: 'stops' | 'back' | 'home', i = 0): Wave {
  const x = d.buf(what === 'stops' ? 0.3 : 0.45),
    s = heavy(id),
    { steel } = GUNS[id]
  if (what === 'stops') {
    const t = d.about(0.05, 0.06),
      real = lay(d, x, id, 'home', i, t, 0.9, { lead: 0.045, rest: 0.008, weight: 0.7, pitch: 0.92 }),
      bite = d.env(
        d.ring(
          d.white(0.06),
          [
            [3050, 1, 0.012],
            [4720, 0.8, 0.01],
            [6900, 0.4, 0.008],
          ],
          0.05,
        ),
        0.001,
        0.045,
      )
    d.add(x, d.peak(d.low(clack(d, s * 1.2, 0.08, 0.8), 2600)), real ? 0.5 : 1, t)
    d.add(x, d.peak(bite), 0.4, t + 0.004)
    d.add(x, d.env(d.sine(0.07, glide(260 / s, 150 / s, 0.03)), 0.001, 0.04), 0.7, t)
    d.add(x, d.peak(clack(d, 0.5, 0.1, 1.2)), 0.16, t + d.rand(0.07, 0.1))
    return d.seal(x, 0.0004, 0.03)
  }
  const back = what === 'back',
    t = back ? RACK[id] / QUICK : 0.004,
    real = lay(d, x, id, what, i, t, 1, {
      lead: back ? 0.06 : 0.004,
      rest: back ? 0.08 : 0.2,
      weight: back ? 0.9 : 1.2,
    })
  d.add(x, d.peak(knock(d, steel)), real ? 0.25 : 0.9, t)
  d.add(x, d.peak(clack(d, s * (back ? 1.1 : 1.2), back ? 0.5 : 0.8, 0.95)), real ? 0.22 : back ? 0.7 : 1.1, t)
  if (back) {
    d.add(x, d.peak(clack(d, s * 0.8, 0.2, 0.8)), 0.22, 0.003)
    d.add(x, d.peak(slide(d, 0.07, 1400 / s, 2900 / s)), 0.22, t - 0.07)
  }
  return d.seal(x, 0.0004, 0.04)
}

export function dry(d: Dsp, id: string, i = 0): Wave {
  const x = d.buf(0.3)
  if (lay(d, x, id, 'dry', i, 0.02, 1, { weight: id === 'smg' ? 1 : 0.45 })) {
    if (id === 'harpoon') d.add(x, d.env(d.band(d.white(0.16), glide(3800, 1600, 0.12), 1), 0.004, 0.1), 0.3, 0.03)
    return d.seal(x, 0.0004, 0.02)
  }
  if (id === 'harpoon' || id === 'flare')
    return d.seal(
      d.mix(
        [clack(d, 1.5, 0.6, 0.9), 0.8],
        [d.env(d.band(d.white(0.16), glide(3800, 1600, 0.12), 1), 0.004, 0.1), 0.35, 0.015],
      ),
    )
  return d.seal(
    d.mix(
      [clack(d, 0.8, 0.35, 1.15), 1],
      [d.env(d.sine(0.04, 410), 0.0005, 0.02), 0.5],
      [clack(d, 0.6, 0.2, 1.3), 0.25, 0.034],
    ),
  )
}
