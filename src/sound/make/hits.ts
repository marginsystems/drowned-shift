// What a bullet meets, and what it did. A miss is dry and has a material. Flesh is a wet slap in the middle, the head a
// bright bone crack over it, a kill drops the floor away underneath: three places on the scale, so eyes shut still works.
import type { Surface } from '../../contract.ts'
import { deal, type Dsp, glide, path, type Mode, type Wave } from '../dsp.ts'
import { clack } from './guns.ts'
import { BONE, splash } from './dead.ts'

const PIPE: Mode[] = [
  [640, 0.8, 0.3],
  [1410, 1, 0.24],
  [2380, 0.7, 0.2],
  [3720, 0.5, 0.14],
  [5230, 0.3, 0.09],
]
const PLANK: Mode[] = [
  [210, 1, 0.06],
  [395, 0.8, 0.05],
  [730, 0.5, 0.035],
  [1240, 0.3, 0.02],
]
const PANE: Mode[] = [
  [2350, 0.7, 0.16],
  [3480, 1, 0.13],
  [4870, 0.8, 0.1],
  [6700, 0.6, 0.08],
  [9100, 0.4, 0.05],
]
const ICE: Mode[] = [
  [1250, 0.6, 0.05],
  [2140, 1, 0.06],
  [3890, 0.8, 0.05],
  [6120, 0.5, 0.03],
]

function grit(d: Dsp, x: Wave, count: number, lo: number, hi: number, level: number, from: number, over: number) {
  for (let i = 0; i < count; i++) {
    const f = d.hz(lo, hi)
    d.add(
      x,
      d.env(d.band(d.white(0.03), f, 2), 0.0006, d.rand(0.008, 0.025)),
      level * d.rand(0.2, 1),
      from + Math.pow(d.r(), 1.6) * over,
    )
  }
}

/** A shot that hits the building. */
export function impact(d: Dsp, surface: Surface): Wave {
  const x = d.buf(0.8),
    tick = (f: number, fade: number) => d.env(d.high(d.white(fade * 1.5), f), 0.00015, fade),
    thud = (f: number, fade: number) => d.env(d.sine(fade * 1.5, glide(f * 1.7, f, fade * 0.3)), 0.0006, fade)
  if (surface === 'metal') {
    d.add(x, tick(2500, 0.018), 0.8)
    d.add(
      x,
      d.modes(
        0.4,
        PIPE.map(([f, g, t]) => [f * d.about(1, 0.12), g, t] as Mode),
        0.03,
      ),
      0.75,
    )
    if (d.r() < 0.45) {
      const s = d.rand(0.18, 0.32)
      d.add(x, d.env(d.sine(s, glide(d.hz(3600, 5200), d.hz(1300, 2100), s)), 0.02, s * 0.9), 0.16, 0.015)
    }
  } else if (surface === 'wood') {
    d.add(x, tick(900, 0.02), 0.7)
    d.add(x, d.modes(0.12, PLANK, 0.12), 1.1)
    d.add(x, thud(120, 0.06), 0.5)
    grit(d, x, 9, 900, 3200, 0.4, 0.02, 0.22)
  } else if (surface === 'water') {
    d.add(x, splash(d, 0.5, 0.6), 1)
    d.add(x, tick(1500, 0.02), 0.35)
  } else if (surface === 'ice') {
    d.add(x, tick(3000, 0.015), 0.7)
    d.add(x, d.modes(0.1, ICE, 0.1), 0.9)
    grit(d, x, 22, 2200, 8000, 0.4, 0.015, 0.3)
  } else if (surface === 'glass') {
    d.add(x, tick(3500, 0.012), 0.6)
    d.add(x, d.modes(0.22, PANE, 0.08), 0.9)
    for (let i = 0; i < 14; i++)
      d.add(
        x,
        d.modes(0.08, [[d.hz(2600, 9000), 0.6, d.rand(0.03, 0.08)]]),
        d.rand(0.1, 0.5),
        0.03 + Math.pow(d.r(), 1.4) * 0.5,
      )
  } else if (surface === 'flesh') return flesh(d)
  else {
    const soft = surface === 'brick'
    d.add(x, tick(soft ? 1100 : 1900, soft ? 0.03 : 0.02), 1)
    d.add(x, d.env(d.band(d.white(0.09), soft ? 760 : 1250, 1), 0.0004, soft ? 0.055 : 0.04), 1)
    d.add(x, thud(soft ? 130 : 165, 0.05), 0.55)
    grit(d, x, soft ? 20 : 13, soft ? 500 : 1300, soft ? 2600 : 5200, 0.38, 0.025, 0.35)
  }
  return d.seal(x, 0.0001, 0.04)
}

/** A whole shell in a wall: one dull blow that shakes it, a crunch of what gives way, and no single crumb to be told from the next. */
export function slam(d: Dsp): Wave {
  const x = d.buf(0.55),
    blow = d.env(
      d.sine(0.4, glide(d.about(128, 0.22), d.about(54, 0.16), d.rand(0.05, 0.09))),
      0.0012,
      d.rand(0.15, 0.22),
    )
  d.drive(blow, 2.4)
  d.add(x, blow, 1)
  d.add(
    x,
    d.env(d.low(d.white(0.3), glide(d.about(2600, 0.25), 320, 0.12)), 0.0008, d.rand(0.08, 0.12)),
    d.rand(0.75, 1),
  )
  d.add(x, d.env(d.band(d.white(0.2), d.about(620, 0.15), 0.8), 0.004, 0.1), 0.55, 0.008)
  d.drive(x, 1.5)
  return d.seal(x, 0.0004, 0.06)
}

/** Wet meat: a slap around 300 to 900 Hz, hardly anything high in it. */
export function flesh(d: Dsp): Wave {
  const x = d.buf(0.3),
    slap = d.env(d.low(d.high(d.white(0.12), 240), glide(1500, 420, 0.06), 1.1), 0.0006, 0.085)
  d.drive(d.peak(slap), 2.2)
  d.add(x, slap, 0.8)
  d.add(x, d.env(d.sine(0.12, glide(d.hz(210, 260), 105, 0.05)), 0.0012, 0.09), 0.8)
  d.add(x, d.env(d.band(d.white(0.12), glide(d.hz(420, 650), d.hz(900, 1250), 0.1), 2.8), 0.02, 0.1), 0.7, 0.025)
  d.add(
    x,
    d.gain(d.bubbles(0.2, 90, 300, 1100, 0.25), t => Math.exp(-t * 14)),
    0.35,
    0.02,
  )
  return d.seal(x, 0.0002, 0.03)
}
/** Bone: two cracks a hair apart, bright, with the shell ringing for a moment. */
export function head(d: Dsp): Wave {
  const x = d.buf(0.34),
    crack = (f: number) =>
      d.mix(
        [
          d.modes(
            0.05,
            BONE.map(([a, g, t]) => [a * f, g, t] as Mode),
            0.06,
          ),
          1,
        ],
        [d.env(d.band(d.white(0.04), 3900 * f, 0.9), 0.0002, 0.03), 2.4],
      )
  d.add(x, crack(d.rand(1.15, 1.35)), 1)
  d.add(x, crack(d.rand(0.85, 1)), 0.8, d.rand(0.009, 0.016))
  d.add(
    x,
    d.modes(
      0.16,
      [
        [2680, 0.6, 0.13],
        [4020, 0.5, 0.1],
      ],
      0.03,
    ),
    0.7,
    0.002,
  )
  d.high(x, 700)
  d.add(x, flesh(d), 0.3, 0.012)
  d.drive(x, 1.6)
  return d.seal(x, 0.0001, 0.04)
}
/** It stops. A drop you feel, a gulp of water let go, and no more. */
export function kill(d: Dsp, i: number): Wave {
  const x = d.buf(0.7),
    k = 1 + deal(i, 4) * 0.12,
    drop = d.env(d.sine(0.55, glide(d.about(104, 0.03) * k, 40 * k, d.rand(0.12, 0.19))), 0.003, 0.42)
  d.drive(drop, 1.9)
  d.add(x, drop, 1)
  d.add(x, d.env(d.low(d.white(0.2), glide(1300, 240, 0.12)), 0.001, 0.14), 0.55)
  d.add(
    x,
    d.gain(
      d.bubbles(0.45, t => 90 * Math.exp(-t * 5) + 6, 240, 900, 0.3),
      t => Math.exp(-t * 5),
    ),
    0.4,
    0.05,
  )
  // A short, pitched-down reply to the initial hit. The falling bass alone disappears on a phone.
  const knock = d.env(d.sine(0.15, glide(425 * k, 161 * k, 0.042)), 0.001, 0.125)
  d.add(x, d.drive(knock, 1.8, 0.15), 0.63, 0.012)
  d.add(x, d.peak(d.env(d.band(d.pink(0.1), glide(1350, 330, 0.038), 1.3), 0.001, 0.09)), 0.75, 0.022)
  return d.seal(x, 0.0006, 0.06)
}
/** The mark on top for the head: a cracked bell under the bone, falling a little. */
export function headKill(d: Dsp): Wave {
  const f = d.about(1175, 0.02)
  return d.seal(
    d.mix(
      [
        d.modes(0.55, [
          [f, 0.7, 0.45],
          [f * 1.506, 0.5, 0.34],
          [f * 2.74, 0.35, 0.2],
          [f * 4.1, 0.2, 0.1],
        ]),
        0.6,
      ],
      [d.env(d.high(d.white(0.05), 3000), 0.0002, 0.03), 0.5],
      [d.env(d.sine(0.3, glide(180, 60, 0.1)), 0.001, 0.2), 0.6],
    ),
    0.0002,
    0.08,
  )
}
/** The pipe wrench: air, or a blunt end in something soft. */
export function melee(d: Dsp, hit: boolean): Wave {
  if (!hit) {
    const s = 0.26,
      x = d.band(d.pink(s), path([0, 380], [s * 0.55, 2100], [s, 600]), 1.3)
    d.gain(x, t => Math.sin(Math.PI * Math.min(1, t / s)) ** 2)
    return d.seal(x, 0.004, 0.03)
  }
  const x = d.buf(0.45),
    thud = d.env(d.sine(0.3, glide(165, 58, 0.07)), 0.001, 0.2)
  d.drive(thud, 2)
  d.add(x, thud, 1)
  d.add(
    x,
    d.modes(
      0.05,
      BONE.map(([a, g, t]) => [a * 0.7, g, t * 1.2] as Mode),
      0.08,
    ),
    0.5,
    0.002,
  )
  d.add(x, flesh(d), 0.7, 0.004)
  d.add(
    x,
    d.modes(
      0.35,
      [
        [530, 0.4, 0.3],
        [1460, 0.3, 0.22],
        [2790, 0.2, 0.14],
      ],
      0.02,
    ),
    0.22,
  )
  return d.seal(x, 0.0004, 0.05)
}
export { clack }
