// You: boots, breath, heart, and what a blow does to them.
import type { Surface } from '../../contract.ts'
import { deal, type Dsp, glide, path, swell, type Mode, type Wave } from '../dsp.ts'
import { splash } from './dead.ts'

const GRATE: Mode[] = [
  [312, 0.7, 0.12],
  [688, 0.8, 0.1],
  [1290, 0.5, 0.08],
  [2460, 0.3, 0.05],
]
/** i is the foot: no two of the same five come down alike. */
export function boot(d: Dsp, surface: Surface, i: number): Wave {
  const x = d.buf(0.4),
    k = 1 + deal(i * 2, 5) * 0.17,
    much = d.rand(0.65, 1),
    heel = (f: number, v: number) =>
      d.add(x, d.env(d.sine(0.09, glide(f * k * 1.6, f * k, d.rand(0.018, 0.034))), 0.0015, 0.06), v * much),
    sole = (f: number, q: number, fade: number, v: number, when = 0) =>
      d.add(x, d.env(d.band(d.white(fade * 1.6), f, q), 0.002, fade), v, when),
    roll = d.rand(0.055, 0.08)
  if (surface === 'metal') {
    heel(105, 0.7)
    d.add(x, d.modes(0.16, GRATE, 0.06), 0.5)
    sole(1900, 0.7, 0.04, 0.35)
    d.add(x, d.modes(0.1, GRATE, 0.1), 0.2, roll)
  } else if (surface === 'wood') {
    heel(92, 0.8)
    d.add(
      x,
      d.modes(
        0.1,
        [
          [186, 1, 0.07],
          [342, 0.7, 0.05],
          [655, 0.3, 0.03],
        ],
        0.08,
      ),
      0.9,
    )
    sole(900, 0.8, 0.04, 0.4)
    sole(1300, 0.8, 0.04, 0.22, roll)
  } else if (surface === 'water') {
    heel(78, 0.5)
    d.add(x, splash(d, 0.34, 0.45), 1)
  } else if (surface === 'ice') {
    heel(98, 0.6)
    for (let i = 0; i < 9; i++) sole(d.hz(1700, 6200), 1.6, d.rand(0.008, 0.02), d.rand(0.15, 0.6), i * 0.011)
    sole(3100, 0.8, 0.05, 0.25, roll)
  } else if (surface === 'flesh') {
    heel(74, 0.8)
    sole(520, 1.4, 0.08, 0.9)
    sole(1100, 2.4, 0.05, 0.5, 0.05)
  } else if (surface === 'glass') {
    heel(100, 0.5)
    for (let i = 0; i < 8; i++)
      d.add(x, d.modes(0.05, [[d.hz(2600, 8200), 0.5, 0.035]]), d.rand(0.2, 0.6), d.r() * 0.09)
  } else {
    const b = surface === 'brick'
    heel(b ? 88 : 96, 0.9)
    sole(b ? 850 : 1250, 0.7, 0.05, 0.65)
    sole(b ? 1500 : 2300, 0.9, 0.055, 0.32, roll)
    for (let i = 0; i < 4; i++) sole(d.hz(1800, 4800), 2, 0.012, d.rand(0.05, 0.2), d.rand(0.01, 0.12))
  }
  return d.seal(x, 0.0006, 0.04)
}
/** Both feet, and the knees. */
export function land(d: Dsp, i: number): Wave {
  const x = d.buf(0.5),
    k = 1 + deal(i, 3) * 0.14,
    t = d.env(d.sine(0.3, glide(120 * k, 46 * k, 0.07)), 0.002, 0.2)
  d.drive(t, 1.6)
  d.add(x, t, 1)
  d.add(x, d.env(d.low(d.white(0.15), glide(2400, 320, 0.08)), 0.001, 0.11), 0.6)
  d.add(x, d.env(d.band(d.pink(0.3), 800, 0.7), 0.03, 0.24), 0.6, 0.03)
  return d.seal(x, 0.0006, 0.05)
}
/** Nails through a coat, and the air knocked out. No voice of anyone in particular. */
export function hurt(d: Dsp): Wave {
  const x = d.buf(0.75),
    hit = d.env(d.sine(0.24, glide(150, 52, 0.06)), 0.0008, 0.17)
  d.drive(hit, 2.4)
  d.add(x, hit, 1)
  d.add(x, d.env(d.low(d.white(0.12), glide(3800, 420, 0.06)), 0.0006, 0.08), 0.8)
  const rip = d.band(d.white(0.15), path([0, 1700], [0.15, 3300]), 1.2)
  d.gain(rip, t => (d.r() < 0.5 ? 1 : 0.35) * Math.sin((Math.PI * t) / 0.15))
  d.add(x, rip, 0.4, 0.015)
  const air = d.mix(
    [d.band(d.white(0.34), path([0, 620], [0.34, 420]), 3), 1],
    [d.band(d.white(0.34), path([0, 1380], [0.34, 1050]), 4), 0.6],
    [d.band(d.pulses(0.34, glide(148, 96, 0.3), 0.25), 560, 2), 0.3],
  )
  d.gain(air, swell([0, 0], [0.05, 1], [0.15, 0.6], [0.34, 0]))
  d.add(x, d.peak(air), 0.5, 0.07)
  return d.seal(x, 0.0004, 0.06)
}
/** Down: knees, the lamp swings away, water in the ears. */
export function down(d: Dsp): Wave {
  const x = d.buf(2.4)
  d.add(x, land(d, 0), 1)
  d.add(x, land(d, 2), 0.8, 0.32)
  const low = d.env(d.sine(2, glide(96, 31, 1.4)), 0.05, 2.2)
  d.add(x, low, 0.8, 0.3)
  const w = d.low(d.pink(2), path([0, 2600], [0.8, 420], [2, 160]))
  d.gain(w, swell([0, 0], [0.35, 1], [2, 0]))
  d.add(x, w, 1, 0.35)
  d.add(
    x,
    d.gain(d.bubbles(1.8, 26, 120, 600, 0.2), t => Math.exp(-t)),
    0.5,
    0.5,
  )
  return d.seal(x, 0.0006, 0.3)
}
/** Up again, once: the breath a drowning man gets. */
export function gasp(d: Dsp): Wave {
  const s = 0.8,
    x = d.mix(
      [d.band(d.white(s), path([0, 500], [0.6, 1500]), 2), 1],
      [d.band(d.white(s), path([0, 1500], [0.6, 2900]), 3), 0.6],
    )
  d.gain(x, swell([0, 0], [0.55, 1], [0.68, 0.2], [s, 0]))
  const y = d.buf(2)
  d.add(y, d.peak(x), 0.8)
  d.add(y, d.env(d.sine(1.1, glide(55, 165, 0.8)), 0.2, 1.2), 0.6, 0.1)
  d.add(
    y,
    d.modes(
      1.1,
      [
        [220, 0.5, 1],
        [330, 0.4, 0.9],
        [495, 0.25, 0.7],
      ],
      0.003,
    ),
    0.4,
    0.62,
  )
  return d.seal(y, 0.01, 0.2)
}
/** One beat: two valves. The second is the smaller. */
export function heart(d: Dsp): Wave {
  const x = d.buf(0.5),
    b = (f: number) => d.env(d.sine(0.16, glide(f * 1.5, f, 0.04)), 0.006, 0.12)
  d.add(x, b(50), 1)
  d.add(x, b(62), 0.68, 0.2)
  d.add(x, d.env(d.band(d.white(0.06), 210, 1), 0.004, 0.04), 0.35)
  d.add(x, d.env(d.band(d.white(0.06), 260, 1), 0.004, 0.035), 0.25, 0.2)
  return d.seal(d.drive(x, 1.5), 0.003, 0.06)
}
/** What stays in the ear after a blast. */
export function whine(d: Dsp): Wave {
  const s = 4.5,
    x = d.buf(s)
  for (const [f, v] of [
    [3310, 1],
    [3311.3, 0.7],
    [4730, 0.4],
    [6120, 0.2],
  ])
    d.add(x, d.sine(s, f), v)
  d.gain(x, t => Math.min(1, t / 0.06) * Math.exp(-t * 1.05))
  return d.seal(x, 0.02, 0.5)
}
