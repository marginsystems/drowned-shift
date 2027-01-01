// The dock shutter with its motor: forty-three slats, a drum, a chain, a gearbox and a brake, all of it wet and too old. Each thing that the
// machine does is a sound of its own, because stations says when it happens (door:machine) and no two openings have to be alike.
import { type Dsp, glide, path, swell, type Mode, type Wave } from '../dsp.ts'
import { clack, rattle } from './guns.ts'

/** How long motor and curtain are made, in seconds. The gate at the dock needs 3.5 of them. */
export const RUN = 4.2
/**
 * How the machine at the dock goes, as stations works it out, and the same each time. TURNS: how fast the motor turns, 0 .. 1, from its start: it takes up the
 * slack, stalls against a curtain that sticks to the floor, is free, and stalls half once more when a slat hangs. SLATS: how many go over the drum in a second,
 * from when the bar comes free: it leaps, waits for the motor, and later hangs and jumps. The roll grows, so that they come quicker and quicker.
 */
export const TURNS = path(
  [0, 0.05],
  [0.08, 0.53],
  [0.18, 1],
  [0.28, 0.95],
  [0.38, 0.8],
  [0.48, 0.38],
  [0.56, 0.06],
  [0.66, 0.1],
  [0.78, 0.57],
  [0.88, 0.95],
  [1, 1],
  [2.12, 1],
  [2.2, 0.9],
  [2.38, 0.45],
  [2.5, 0.96],
  [2.6, 1],
)
export const SLATS = path(
  [0, 11],
  [0.12, 7.4],
  [0.2, 1.5],
  [0.26, 1.5],
  [0.34, 10.2],
  [0.9, 10.6],
  [1.52, 11.9],
  [1.6, 4.6],
  [1.77, 5],
  [1.8, 20],
  [1.88, 13],
  [2.9, 15],
  [RUN, 15.5],
)
const BOX: Mode[] = [
    [176, 0.9, 0.13],
    [322, 0.8, 0.1],
    [548, 0.6, 0.08],
    [905, 0.4, 0.05],
  ],
  SLAT: Mode[] = [
    [298, 0.8, 0.12],
    [512, 0.9, 0.1],
    [873, 0.8, 0.08],
    [1460, 0.6, 0.06],
    [2510, 0.4, 0.035],
  ],
  HOUSING: Mode[] = [
    [96, 1, 0.3],
    [187, 0.8, 0.24],
    [341, 0.6, 0.2],
    [702, 0.35, 0.12],
  ]
const some = (d: Dsp, list: readonly Mode[], by: number): Mode[] =>
  list.map(([f, g, t]) => [f * d.about(1, by), g * d.rand(0.6, 1.1), t * d.about(1, 0.2)])
/** Something heavy that comes to rest: the blow, and what it stands in. */
function thud(d: Dsp, hz: number, sec: number, ring: readonly Mode[]): Wave {
  return d.mix(
    [d.env(d.sine(sec * 1.6, glide(hz * 1.5, hz * 0.8, 0.05)), 0.0012, sec), 1],
    [d.modes(sec * 2, ring, 0.03), 0.7],
    [d.env(d.low(d.white(0.05), 900), 0.0006, 0.03), 0.6],
  )
}

/** The switch in its box: a coil pulls three contacts shut, which bounce once, and the lid buzzes with it. */
export function contactor(d: Dsp): Wave {
  const x = d.buf(0.7)
  d.add(x, d.peak(clack(d, 1.9, 0.7, 0.85)), 1, 0.002)
  d.add(x, thud(d, 118, 0.07, BOX), 0.9, 0.003)
  d.add(x, d.peak(clack(d, 1.4, 0.4, 1.1)), 0.4, d.rand(0.014, 0.02))
  const hum = d.drive(
    d.fill(0.62, t => Math.sin(628.3 * t) + 0.5 * Math.sin(1256.6 * t + 1) + 0.3 * Math.sin(1885 * t)),
    1.8,
  )
  d.add(x, d.env(hum, 0.01, 0.5), 0.13, 0.03)
  return d.seal(x, 0.0004, 0.1)
}
/**
 * The motor under its load: the hum of the current, which sags while the curtain is still stuck, the whine of the first pair of wheels that
 * climbs with it, and the growl of the second. It runs until it is stopped, for RUN seconds at most.
 */
export function motor(d: Dsp): Wave {
  // The slower it is held, the more current it draws, and the louder it hums and growls.
  const sway = d.rand(0, 6),
    speed = (t: number) => TURNS(t) * (1 + 0.018 * Math.sin(t * 5.1 + sway) + 0.012 * Math.sin(t * 11.7)),
    stalls = (t: number) => (t < 0.18 ? 0 : 1 - TURNS(t)),
    load = (t: number) => 0.66 + 0.75 * stalls(t) + (t < 0.18 ? 0.5 : 0)
  const hum = d.drive(
    d.fill(
      RUN,
      t =>
        load(t) *
        (Math.sin(628.32 * t) +
          0.55 * Math.sin(1256.6 * t + 0.7) +
          0.35 * Math.sin(1884.9 * t + 2) +
          0.2 * Math.sin(3769.9 * t)),
    ),
    1.5,
  )
  const whine = d.mix(
    [d.sine(RUN, t => 412 * speed(t)), 1],
    [d.sine(RUN, t => 824 * speed(t), 1), 0.5],
    [d.sine(RUN, t => 1236 * speed(t), 2), 0.28],
  )
  d.gain(whine, t => 0.55 + 0.45 * Math.sin(2 * Math.PI * 23.4 * t) ** 2)
  const growl = d.band(
      d.pulses(RUN, t => 74 * speed(t), 0.16, 0.5),
      340,
      0.8,
    ),
    grease = d.gain(d.band(d.pink(RUN), 1500, 0.6), t => 0.4 + 0.6 * Math.sin(Math.PI * 11.6 * t) ** 4)
  d.gain(d.peak(growl), t => 0.7 + 0.45 * stalls(t))
  const x = d.mix(
    [d.peak(hum), 0.5],
    [d.peak(whine), 0.34],
    [growl, 1],
    [d.peak(grease), 0.22],
    [d.peak(d.ring(d.brown(RUN), HOUSING, 0.02)), 0.4],
  )
  d.peak(d.gain(x, path([0, 0], [0.02, 0.9], [0.2, 1], [0.9, 0.82], [RUN - 0.3, 0.8], [RUN, 0])))
  // The slack of the chain: link after link lifts off, quicker and quicker.
  for (let t = 0.02, gap = 0.024; t < 0.1; t += gap * d.rand(0.85, 1.1), gap *= 0.8)
    d.add(x, d.peak(clack(d, d.rand(1, 1.5), 0.45, d.rand(0.85, 1.15))), 0.35 + (0.024 - gap) * 14, t)
  return d.seal(x, 0.002, 0.2)
}
/** The curtain going over the drum, slat by slat: each lies down on the last one with a knock, the hinges grate, and the ends scrape in the channels. */
export function curtain(d: Dsp): Wave {
  const x = d.buf(RUN)
  let t = 0.03,
    k = 0
  while (t < RUN - 0.25) {
    const pace = SLATS(t) / 15,
      v = (0.55 + 0.45 * pace) * (k % 5 === 3 ? 1.15 : 1) * d.rand(0.7, 1.05)
    d.add(x, d.peak(d.modes(0.16, some(d, SLAT, 0.07), 0.02)), 0.62 * v, t)
    d.add(x, d.env(d.band(d.white(0.05), d.hz(1700, 3400), 0.8), 0.0004, 0.03), 0.5 * v, t + d.rand(0, 0.006))
    d.add(x, d.env(d.sine(0.09, glide(d.rand(120, 150), 84, 0.04)), 0.001, 0.06), 0.55 * v, t)
    if (d.r() < 0.3) d.add(x, clack(d, d.rand(1, 1.6), 0.4, d.rand(0.8, 1.1)), 0.2 * v, t + d.rand(0.02, 0.05))
    t += d.about(1 / (15 * pace), 0.1)
    k++
  }
  const scrape = d.band(d.pink(RUN), t => 1250 + 340 * Math.sin(t * 7.3) + 180 * Math.sin(t * 19), 0.9)
  d.gain(scrape, t => 0.45 + 0.55 * Math.sin(Math.PI * 6.4 * t) ** 2)
  d.gain(scrape, t => Math.min(1, SLATS(t) / 12))
  d.gain(scrape, path([0, 0], [0.04, 0.6], [1, 1], [RUN - 0.2, 0.9], [RUN, 0]))
  d.add(x, d.peak(scrape), 0.2)
  return d.seal(x, 0.002, 0.15)
}
/** The chain has no slack left: it stands like a bar, and rings. The links that lifted off before that belong to the start of the motor. */
export function chain(d: Dsp): Wave {
  const x = d.buf(0.9)
  d.add(x, thud(d, 92, 0.16, HOUSING), 1, 0.004)
  d.add(
    x,
    d.peak(
      d.modes(
        0.7,
        [
          [213, 0.7, 0.5],
          [437, 0.9, 0.42],
          [911, 0.6, 0.3],
          [1530, 0.4, 0.2],
          [2740, 0.2, 0.1],
        ],
        0.03,
      ),
    ),
    0.55,
    0.004,
  )
  d.add(x, d.peak(clack(d, 2.1, 0.9, 0.8)), 0.6, 0.004)
  for (let i = 0; i < 4; i++)
    d.add(x, d.peak(clack(d, d.rand(1, 1.5), 0.45, d.rand(0.85, 1.15))), 0.22 - i * 0.04, 0.06 + i * d.rand(0.04, 0.06))
  return d.seal(x, 0.0005, 0.12)
}
/** The bar lets go of the floor: the rubber was stuck in the wet for years and comes off with a smack, the bar groans, and what stood on it runs off. */
export function free(d: Dsp): Wave {
  const x = d.buf(1.35),
    at = 0.03,
    suck = d.band(d.white(at + 0.01), glide(420, 1700, at), 1.6)
  d.gain(suck, t => Math.min(1, t / at) ** 2)
  d.add(x, d.peak(suck), 0.5)
  d.add(x, d.env(d.sine(0.24, glide(150, 58, 0.1)), 0.002, 0.18), 1, at)
  d.add(x, d.env(d.low(d.white(0.09), 1500), 0.0006, 0.05), 0.7, at)
  const groan = d.ring(
    d.pulses(0.6, glide(52, 88, 0.5), 0.4, 0.3),
    [
      [172, 1, 0.12],
      [391, 0.9, 0.1],
      [806, 0.6, 0.07],
      [1630, 0.3, 0.04],
    ],
    0.03,
  )
  d.gain(groan, swell([0, 0], [0.08, 1], [0.6, 0]))
  d.add(x, d.peak(groan), 0.45, at + 0.02)
  const drops = d.bubbles(1.2, path([0, 90], [0.4, 40], [1.2, 4]), 700, 3800, 0.12),
    rain = d.gain(d.band(d.white(1.1), 3600, 0.7), path([0, 1], [0.3, 0.45], [1.1, 0]))
  d.add(x, d.peak(drops), 0.3, at + 0.06)
  d.add(x, d.peak(rain), 0.16, at + 0.02)
  return d.seal(x, 0.001, 0.15)
}
/** A slat that hung in its channel jumps out, and all of the sheet above it shakes and groans. */
export function slat(d: Dsp): Wave {
  const x = d.buf(1),
    at = 0.012,
    groan = d.ring(d.pulses(0.3, glide(120, 58, 0.3), 0.5, 0.3), SLAT, 0.06)
  d.gain(groan, swell([0, 0], [0.04, 1], [0.3, 0]))
  d.add(x, d.peak(groan), 0.26, 0.06)
  d.add(x, thud(d, 104, 0.1, some(d, SLAT, 0.05)), 1, at)
  d.add(
    x,
    d.peak(
      d.modes(
        0.7,
        [
          [143, 0.8, 0.4],
          [231, 1, 0.36],
          [388, 0.8, 0.3],
          [745, 0.5, 0.2],
          [1320, 0.3, 0.12],
        ],
        0.05,
      ),
    ),
    0.8,
    at,
  )
  d.add(x, d.peak(clack(d, 1.7, 0.8, 0.9)), 0.7, at)
  d.add(x, rattle(d, 0.34, 11, 1.5), 0.4, 0.05)
  return d.seal(x, 0.001, 0.12)
}
/** The limit switch: a small click up at the drum, the contacts fall open, and the motor is braked down to nothing in a quarter of a second. */
export function off(d: Dsp): Wave {
  const x = d.buf(0.6)
  d.add(x, d.peak(clack(d, 0.7, 0.3, 1.3)), 0.5, 0.002)
  d.add(x, d.peak(clack(d, 1.8, 0.6, 0.85)), 1, 0.016)
  d.add(x, thud(d, 126, 0.06, BOX), 0.7, 0.017)
  const top = d.rand(385, 425),
    long = d.rand(0.21, 0.25),
    down = d.mix(
      [d.sine(0.3, glide(top, 48, long), d.rand(0, 6)), 1],
      [d.sine(0.3, glide(top * 2, 96, long), d.rand(0, 6)), 0.45],
      [d.band(d.pulses(0.3, glide(73, 9, long), 0.2, 0.5), 320, 0.8), 0.7],
    )
  d.gain(down, path([0, 0], [0.012, 1], [0.16, 0.5], [0.27, 0], [0.3, 0]))
  d.add(x, d.peak(down), 0.34, 0.01)
  return d.seal(x, 0.0005, 0.12)
}
/** The two shoes of the brake clap onto their drum and rub until the shaft stands. */
export function shoes(d: Dsp): Wave {
  const x = d.buf(0.45),
    rub = d.ring(
      d.white(0.24),
      [
        [640, 0.6, 0.05],
        [1290, 1, 0.06],
        [2130, 0.7, 0.04],
      ],
      0.04,
    )
  d.add(x, thud(d, 98, 0.09, HOUSING), 0.9, 0.002)
  d.add(x, d.peak(clack(d, 2.2, 0.8, 0.8)), 0.8, 0.002)
  d.add(x, d.peak(clack(d, 1.9, 0.5, 0.9)), 0.5, d.rand(0.012, 0.02))
  d.gain(rub, path([0, 0], [0.012, 1], [0.15, 0.55], [0.2, 0.7], [0.215, 0], [0.24, 0]))
  d.add(x, d.peak(rub), 0.4, 0.006)
  return d.seal(x, 0.0005, 0.06)
}
/** The shaft stands and all that hangs from it does not: the bar bounces, the chain whips, and it swings until it is still. */
export function rest(d: Dsp): Wave {
  const x = d.buf(1.3)
  d.add(x, thud(d, 74, 0.2, some(d, SLAT, 0.05)), 1, 0.004)
  d.add(
    x,
    d.peak(
      d.modes(
        0.5,
        [
          [143, 0.8, 0.34],
          [231, 1, 0.3],
          [388, 0.8, 0.24],
          [745, 0.5, 0.16],
        ],
        0.05,
      ),
    ),
    0.6,
    0.004,
  )
  d.add(x, rattle(d, 0.24, 10, 1.5), 0.5, 0.02)
  for (let i = 0, v = 0.5, t = 0.2; i < 3; i++) {
    d.add(x, d.peak(d.modes(0.3, some(d, SLAT, 0.05), 0.02)), v * 0.6, t)
    d.add(x, rattle(d, 0.07, 3, 1.5), v * 0.35, t + 0.01)
    const moan = d.ring(
      d.pulses(0.18, d.rand(38, 58), 0.5, 0.3),
      [
        [188, 1, 0.1],
        [402, 0.7, 0.08],
        [866, 0.4, 0.05],
      ],
      0.03,
    )
    d.add(x, d.peak(d.env(moan, 0.05, 0.16)), v * 0.22, t + 0.05)
    v *= 0.55
    t += d.about(0.22, 0.08)
  }
  return d.seal(x, 0.001, 0.2)
}
