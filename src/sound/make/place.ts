// The cannery itself: sea, wind, rain on tin, drips, steel that complains, lamps, a boiler, and the tide with its horn.
import { type Dsp, glide, path, swell, type Mode, type Wave } from '../dsp.ts'
import { splash } from './dead.ts'
import { creak } from './things.ts'

const pair = (f: (side: number) => Wave): [Wave, Wave] => [f(-1), f(1)]
/** Waves on a wall, some seconds apart, each its own size. */
export const sea = (d: Dsp): [Wave, Wave] => {
  const waves = Array.from({ length: 3 }, (_, i) => [i * 3.6 + d.rand(0.2, 0.9), d.rand(0.6, 1)])
  return pair(side => {
    const s = 11.4,
      x = d.low(d.brown(s), 260)
    d.gain(x, 2.4)
    for (const [t, v] of waves) {
      const w = d.pink(4.4)
      d.low(w, path([0, 260], [1.3, 2300], [4.4, 420]))
      d.gain(w, swell([0, 0], [1.2, 1], [1.7, 0.7], [4.4, 0]))
      d.add(x, w, v * 1.5, t + side * 0.05)
    }
    return d.loop(x, 1)
  })
}
/** Only the air. What it does with the gaps in the wall is played live, so that it never repeats. */
export const wind = (d: Dsp): [Wave, Wave] => pair(() => d.loop(d.high(d.pink(9), 60), 1))
/** Thousands of drops on a tin roof: each one a tick with the sheet under it. */
export const rain = (d: Dsp): [Wave, Wave] =>
  pair(() => {
    const s = 7,
      x = d.buf(s),
      drops = Array.from({ length: 24 }, () =>
        d.modes(0.05, [
          [d.hz(900, 1900), 0.7, d.rand(0.012, 0.035)],
          [d.hz(2100, 5200), 1, d.rand(0.006, 0.02)],
        ]),
      )
    for (let i = 0; i < 6200; i++) d.add(x, d.pick(drops), Math.pow(d.r(), 3) + 0.06, d.r() * (s - 0.06))
    d.peak(x, 0.8)
    d.add(x, d.high(d.low(d.pink(s), 5200), 420), 0.42)
    d.add(x, d.low(d.high(d.white(s), 5200), 12500), 0.035)
    return d.loop(x, 0.5)
  })
/** The same rain from right under the roof: big drops, the sheet that drums under them, and the patter of it. From 250 Hz to 1.5 kHz it leaves room for the voices of the drowned. */
export const roof = (d: Dsp): [Wave, Wave] =>
  pair(() => {
    const s = 7.7,
      x = d.buf(s),
      drops = Array.from({ length: 20 }, () =>
        d.modes(0.2, [
          [d.hz(95, 190), 1, d.rand(0.04, 0.08)],
          [d.hz(1700, 3300), 0.4, d.rand(0.008, 0.02)],
          [d.hz(3600, 6200), 0.22, d.rand(0.005, 0.011)],
        ]),
      )
    for (let i = 0; i < 900; i++) d.add(x, d.pick(drops), Math.pow(d.r(), 4) + 0.05, d.r() * (s - 0.2))
    d.peak(x, 0.8)
    d.add(x, d.low(d.high(d.pink(s), 70), 210), 0.3)
    d.add(x, d.low(d.high(d.high(d.pink(s), 2400), 2400), 6500), 0.25)
    return d.loop(x, 0.5)
  })
/** Fifty times a second, and all that rattles with it. */
export const lamps = (d: Dsp): Wave =>
  d.fill(2, t => {
    const p = t * 2 * Math.PI * 100
    return (
      (Math.sin(p) +
        0.5 * Math.sin(p * 2 + 0.4) +
        0.42 * Math.sin(p * 3 + 1) +
        0.2 * Math.sin(p * 5) +
        0.16 * Math.sin(p * 7 + 2) +
        0.09 * Math.sin(p * 11)) *
      (0.9 + 0.1 * Math.sin(t * Math.PI * 2 * 1.5)) *
      0.4
    )
  })
/** The furnace breathes; behind it water knocks in a pipe. */
export const boiler = (d: Dsp): [Wave, Wave] =>
  pair(side => {
    const s = 8.6,
      x = d.low(d.brown(s), 170)
    d.gain(x, t => 3 * (0.8 + 0.2 * Math.sin((t * Math.PI * 2) / 4)))
    const roar = d.band(d.pink(s), 380, 0.6)
    d.gain(roar, t => 0.6 + 0.4 * Math.sin(t * Math.PI + side))
    d.add(x, roar, 0.7)
    const steam = d.high(d.white(s), 4200)
    d.add(x, steam, 0.02)
    for (let t = 0.5; t < s - 0.8; t += d.rand(0.35, 1.6))
      d.add(
        x,
        d.modes(0.3, [
          [d.about(418, 0.04), 0.5, 0.2],
          [d.about(1033, 0.04), 0.4, 0.14],
          [d.about(1870, 0.04), 0.2, 0.09],
        ]),
        d.rand(0.02, 0.11),
        t,
      )
    return d.loop(x, 0.6)
  })
/** Cold pipes and a compressor two walls away. */
export const frost = (d: Dsp): Wave => {
  const s = 6.4,
    x = d.low(d.pulses(s, 24.5, 0.05, 0.5), 190)
  d.peak(x, 0.6)
  d.gain(x, t => 0.75 + 0.25 * Math.sin((t * Math.PI * 2) / 3))
  d.add(x, d.high(d.high(d.band(d.pink(s), 5600, 0.9), 3400), 3400), 0.24)
  return d.loop(x, 0.4)
}

export function drip(d: Dsp): Wave {
  const f = d.hz(620, 1900),
    x = d.buf(0.6)
  d.add(x, d.env(d.sine(0.12, glide(f, f * d.rand(1.25, 1.7), 0.05)), 0.0012, 0.07), 1)
  d.add(x, d.env(d.high(d.white(0.02), 3000), 0.0002, 0.008), 0.25)
  if (d.r() < 0.5) d.add(x, d.env(d.sine(0.07, glide(f * 1.5, f * 2.3, 0.03)), 0.001, 0.04), 0.4, d.rand(0.05, 0.1))
  return d.seal(x, 0.0004, 0.04)
}
/** A drop on hot iron: it dances for a moment and is gone. */
export function sizzle(d: Dsp): Wave {
  const s = 0.75,
    x = d.buf(s),
    h = d.band(d.white(s), glide(d.rand(5200, 6800), 3300, 0.4), 0.8)
  let g = 0
  d.gain(h, t => {
    if (d.r() < 0.004) g = d.rand(0.4, 1)
    g *= 0.9975
    return g * Math.exp(-t * 6)
  })
  d.add(x, h, 0.8)
  d.add(x, d.env(d.band(d.white(s), 2600, 0.7), 0.012, 0.22), 0.3)
  d.add(
    x,
    d.modes(
      0.1,
      [
        [d.about(690, 0.1), 0.6, 0.04],
        [d.about(1730, 0.1), 0.4, 0.03],
      ],
      0.02,
    ),
    0.5,
  )
  return d.seal(x, 0.0005, 0.12)
}
/** Steel that carries a building and feels the sea: slow slips through a long beam. */
export function groan(d: Dsp): Wave {
  const s = d.rand(2, 3.6),
    f = d.hz(31, 62),
    top = d.rand(1.15, 1.6),
    beam: Mode[] = [
      [96, 1, 0.5],
      [151, 0.9, 0.45],
      [243, 0.8, 0.4],
      [389, 0.5, 0.3],
      [622, 0.35, 0.22],
      [1170, 0.15, 0.14],
    ].map(([a, g, t]) => [a * d.about(1, 0.1), g, t] as Mode)
  const x = d.ring(d.pulses(s, swell([0, f], [s * 0.45, f * top], [s, f * 0.8]), 0.28, 0.15), beam)
  d.gain(d.peak(x), swell([0, 0], [s * 0.3, 0.8], [s * 0.55, 1], [s, 0]))
  const y = d.buf(s + 1.6)
  d.add(y, x, 1)
  if (d.r() < 0.6)
    d.add(
      y,
      d.modes(
        1.4,
        beam.map(([a, g, t]) => [a * 1.5, g, t * 2.4] as Mode),
      ),
      0.5,
      s * d.rand(0.5, 0.8),
    )
  return d.seal(y, 0.02, 0.4)
}
export function thunder(d: Dsp): Wave {
  const s = 6,
    x = d.buf(s)
  for (let i = 0; i < 9; i++) {
    const t = 0.1 + Math.pow(d.r(), 1.3) * 2.6,
      w = d.low(d.brown(3), glide(d.hz(240, 620), 60, 2))
    d.env(w, d.rand(0.05, 0.35), d.rand(1.4, 3))
    d.add(x, w, d.rand(0.5, 1.2), t)
  }
  return d.seal(x, 0.05, 1)
}
/** A stroke close by. The air tears in a row of small cracks that run together, and breaks; what is left of it rolls away as thunder does. */
export function clap(d: Dsp): Wave {
  const s = 6,
    x = d.buf(s),
    tear = d.rand(0.22, 0.34)
  let t = 0.003
  for (let k = 0; t < tear; k = t / tear) {
    const w = d.low(d.white(0.045), d.hz(5200, 7600) * (1 - 0.5 * k))
    d.env(w, 0.0006, d.rand(0.008, 0.02))
    d.add(x, d.peak(w), d.rand(0.12, 0.4) * (0.5 + k), t)
    t += d.rand(0.004, 0.024)
  }
  const boom = d.low(d.white(1.1), glide(3400, 190, 0.5))
  d.env(boom, 0.002, 0.42)
  d.add(x, d.peak(boom), 1, tear)
  const deep = d.low(d.brown(1.6), 140)
  d.env(deep, 0.012, 0.7)
  d.add(x, d.peak(deep), 0.8, tear + 0.01)
  for (let i = 0; i < 10; i++) {
    const w = d.low(d.brown(3), glide(d.hz(320, 760), 60, 2))
    d.env(w, d.rand(0.05, 0.3), d.rand(1.1, 2.4))
    d.add(x, d.peak(w), d.rand(0.16, 0.42), tear + 0.15 + Math.pow(d.r(), 1.2) * 2.2)
  }
  return d.seal(x, 0.001, 1)
}
/** The buoy out in the roads: four clappers, a cracked bronze, struck when the swell says so. */
export function buoy(d: Dsp): Wave {
  const x = d.buf(6.5),
    f = 392
  let t = 0.1
  for (let i = 0; i < 4 && t < 3.4; i++) {
    const v = d.rand(0.45, 1)
    d.add(
      x,
      d.modes(
        3.4,
        [
          [f * 0.5, 0.5, 3.2],
          [f, 0.8, 2.6],
          [f * 1.189, 0.55, 2.1],
          [f * 1.502, 0.4, 1.7],
          [f * 2.01, 0.5, 1.4],
          [f * 2.74, 0.25, 0.9],
          [f * 3.76, 0.15, 0.6],
        ],
        0.003,
      ),
      v,
      t,
    )
    d.add(x, d.env(d.band(d.white(0.03), 1900, 1), 0.0005, 0.02), v * 0.35, t)
    t += d.rand(0.55, 1.25)
  }
  d.low(x, 2600)
  return d.seal(x, 0.001, 0.8)
}

// ---- what each room does by itself, and no other
/** Packing hall: a chain over the tables swings, and its hook touches the next one. */
export function hooks(d: Dsp): Wave {
  const s = 3.4,
    x = d.buf(s + 0.8),
    beat = d.rand(0.85, 1.2),
    link = () =>
      d.modes(0.2, [
        [d.about(1130, 0.12), 0.8, 0.09],
        [d.about(1890, 0.12), 0.55, 0.07],
        [d.about(2870, 0.1), 0.2, 0.045],
      ])
  for (let t = 0.05; t < s; t += d.rand(0.03, 0.11)) {
    const u = t / s,
      way = Math.abs(Math.sin((Math.PI * t) / beat))
    d.add(x, link(), way * way * (1 - u) * d.rand(0.08, 0.3), t)
  }
  for (let k = 0; k < 3; k++)
    d.add(
      x,
      d.modes(
        0.8,
        [
          [612, 0.8, 0.5],
          [1284, 0.5, 0.34],
          [2050, 0.2, 0.2],
        ],
        0.02,
      ),
      0.6 * 0.55 ** k,
      beat * (k + 0.5) * d.rand(0.95, 1.05),
    )
  d.low(x, 4200)
  return d.seal(x, 0.002, 0.2)
}
/** Packing hall: the wind gets under a sheet of the roof and lets it go again. */
export function flap(d: Dsp): Wave {
  const s = 2.2,
    x = d.buf(s),
    gust = d.band(d.pink(s), path([0, 240], [0.9, 620], [s, 260]), 0.7)
  d.gain(gust, swell([0, 0], [0.8, 1], [s, 0]))
  d.add(x, gust, 0.7)
  for (let t = d.rand(0.5, 0.8), v = 1; t < s - 0.5; t += d.rand(0.09, 0.3), v *= d.rand(0.5, 0.85))
    d.add(
      x,
      d.ring(
        d.env(d.low(d.white(0.5), 1600), 0.001, 0.05),
        [
          [83, 1, 0.16],
          [141, 0.9, 0.2],
          [226, 0.8, 0.17],
          [391, 0.6, 0.12],
          [640, 0.3, 0.08],
        ],
        0.04,
      ),
      v * 1.5,
      t,
    )
  return d.seal(x, 0.02, 0.2)
}
/** Cold store: ice lets go somewhere in the wall. The high of the crack runs ahead of the low, as it does in a sheet. */
export function ice(d: Dsp): Wave {
  // The first one and up to seven after it, the last of them 1.88 s in at the latest.
  const x = d.buf(2.1),
    one = (hi: number, lo: number, sec: number) =>
      d.mix(
        [d.env(d.sine(sec * 3, glide(hi, lo, sec)), 0.0006, sec * 2.6), 1],
        [d.env(d.band(d.white(0.02), 1700, 0.8), 0.0003, 0.01), 0.8],
      )
  d.add(x, one(d.rand(2600, 3600), d.rand(210, 330), 0.05), 1, 0.01)
  for (let k = 0, t = d.rand(0.06, 0.2); k < 3 + d.r() * 4; k++, t += d.rand(0.03, 0.28))
    d.add(x, one(d.rand(1500, 3200), d.rand(260, 520), 0.025), d.rand(0.1, 0.4), t)
  d.low(x, 3600)
  return d.seal(x, 0.0006, 0.1)
}
/** Cold store: what hangs there turns on its hook, and knocks against its neighbour, frozen hard. */
export function sway(d: Dsp): Wave {
  const x = d.buf(2.4)
  d.add(
    x,
    creak(
      d,
      d.rand(0.7, 1.1),
      62,
      96,
      [
        [310, 0.9, 0.06],
        [545, 0.7, 0.05],
        [890, 0.4, 0.035],
      ],
      0.4,
    ),
    0.6,
  )
  for (const t of [d.rand(1, 1.25), d.rand(1.4, 1.8)])
    d.add(
      x,
      d.mix(
        [
          d.modes(
            0.2,
            [
              [148, 1, 0.09],
              [263, 0.7, 0.06],
              [470, 0.35, 0.04],
            ],
            0.06,
          ),
          1,
        ],
        [d.env(d.low(d.white(0.05), 900), 0.0008, 0.02), 0.6],
      ),
      t < 1.3 ? 0.9 : 0.4,
      t,
    )
  return d.seal(x, 0.01, 0.15)
}
/** Boiler house: a valve lifts, lets some steam go, and sits down again. */
export function valve(d: Dsp): Wave {
  const s = d.rand(1.3, 2.4),
    x = d.buf(s + 0.5),
    jet = d.band(d.white(s), path([0, 1100], [0.12, 2100], [s, 1250]), 0.55)
  d.gain(jet, swell([0, 0], [0.09, 1], [s * 0.55, 0.75], [s, 0]))
  d.low(jet, 5200)
  d.add(x, jet, 0.8, 0.03)
  const knock = () =>
    d.modes(
      0.25,
      [
        [318, 0.9, 0.12],
        [742, 0.6, 0.1],
        [1390, 0.3, 0.06],
      ],
      0.03,
    )
  d.add(x, knock(), 0.5)
  d.add(x, knock(), 0.8, s * 0.93)
  return d.seal(x, 0.001, 0.1)
}
/** Boiler house: water hammers in a pipe and runs away along it. */
export function pipe(d: Dsp): Wave {
  const x = d.buf(3.2),
    n = 4 + Math.floor(d.r() * 5),
    base = d.rand(0.85, 1.2)
  let gap = d.rand(0.12, 0.32),
    t = 0.02
  for (let k = 0; k < n && t < 2.6; k++) {
    const w = d.modes(
      0.6,
      [
        [196 * base, 1, 0.4],
        [417 * base, 0.8, 0.3],
        [705 * base, 0.5, 0.2],
        [1165 * base, 0.25, 0.12],
      ],
      0.02,
    )
    d.add(x, d.low(w, 2600 * 0.8 ** k), 0.85 ** k * d.rand(0.7, 1), t)
    t += gap
    gap *= d.rand(0.85, 1.25)
  }
  return d.seal(x, 0.0008, 0.2)
}
/** Slipway: a mooring rope takes the weight of a boat, and gives it back. */
export function rope(d: Dsp): Wave {
  const s = d.rand(1.6, 2.6),
    x = d.buf(s * 2),
    wood: Mode[] = [
      [216, 0.6, 0.035],
      [389, 1, 0.035],
      [642, 0.9, 0.028],
      [1020, 0.5, 0.02],
    ]
  d.add(x, creak(d, s, 13, 27, wood, 0.55), 1)
  d.add(x, creak(d, s * 0.6, 24, 12, wood, 0.6), 0.55, s * 1.15)
  d.high(d.high(x, 210), 210)
  return d.seal(x, 0.02, 0.2)
}
/** Slipway: a halyard beats against its mast as long as the gust lasts. */
export function halyard(d: Dsp): Wave {
  const x = d.buf(4.2),
    f = d.rand(560, 720)
  for (let t = 0.05, v = 0.35; t < 3; t += d.rand(0.22, 0.62)) {
    v = Math.min(1, v * d.rand(0.8, 1.7))
    d.add(
      x,
      d.modes(
        1.1,
        [
          [f, 0.8, 0.8],
          [f * 2.32, 0.4, 0.45],
          [f * 3.9, 0.14, 0.2],
        ],
        0.006,
      ),
      v * (1 - t / 4),
      t,
    )
  }
  d.low(x, 3000)
  return d.seal(x, 0.001, 0.5)
}
/** Slipway: a wave comes in under the boards and slaps them from below. */
export function lap(d: Dsp): Wave {
  const at = [d.rand(0.05, 0.2)]
  while (at.length < 2 || (at.length < 4 && d.r() < 0.5)) at.push(at[at.length - 1] + d.rand(0.4, 0.7))
  const x = d.buf(at[at.length - 1] + 0.8)
  at.forEach((t, k) => {
    d.add(
      x,
      d.mix(
        [d.env(d.sine(0.25, glide(128, 74, 0.08)), 0.004, 0.16), 1],
        [d.env(d.low(d.pink(0.4), 1300), 0.01, 0.2), 0.8],
      ),
      0.8 ** k,
      t,
    )
    d.add(
      x,
      d.gain(d.bubbles(0.7, 60, 300, 1700, 0.12), t => Math.exp(-t * 4)),
      0.3 * 0.8 ** k,
      t + 0.05,
    )
  })
  return d.seal(x, 0.004, 0.2)
}

/** The harbour horn. Compressed air through a slotted piston: it grunts, holds a rough low note, and falls off the end. */
export function horn(d: Dsp): Wave {
  const s = 5.4,
    f = 87.3,
    line = path([0, f * 0.62], [0.16, f * 0.97], [0.4, f], [4, f * 0.995], [4.35, f * 0.62], [5.4, f * 0.56]),
    loud = swell([0, 0], [0.1, 0.8], [0.5, 1], [3.9, 0.95], [4.15, 0.5], [4.35, 0.9], [5, 0.5], [5.4, 0])
  const reed = d.pulses(s, line, 0.05, 0.32),
    two = d.pulses(s, t => line(t) * 1.4983, 0.07, 0.36),
    air = d.band(d.white(s), 700, 0.5)
  const src = d.mix([reed, 1], [two, 0.55], [air, 0.22]),
    bell = d.mix(
      [d.band(src.slice(), 175, 1.6), 1],
      [d.band(src.slice(), 349, 2.4), 0.9],
      [d.band(src.slice(), 610, 2.2), 0.55],
      [d.band(src.slice(), 1250, 1.5), 0.22],
    )
  d.gain(d.peak(bell), loud)
  d.drive(bell, 2.1)
  // Heard across water: the sea wall and the hill give it back.
  return d.seal(d.slap(bell, [0.42, 0.55, 0.8], 0.4, 900, 0.1), 0.01, 0.6)
}
/** Slack water: the sea lets its breath go, the last of it runs out between stones, and it is quiet. */
export function release(d: Dsp): Wave {
  const s = 5.5,
    x = d.low(d.pink(s), path([0, 380], [0.9, 2200], [2.6, 700], [s, 180]))
  d.gain(x, swell([0, 0], [0.9, 1], [2.4, 0.4], [s, 0]))
  d.add(
    x,
    d.gain(
      d.bubbles(4.5, t => 120 * Math.exp(-t * 0.9), 380, 2600, 0.08),
      t => Math.min(1, t) * Math.exp(-t * 0.7),
    ),
    0.3,
    0.8,
  )
  for (const [f, v] of [
    [98, 0.5],
    [146.8, 0.4],
    [220, 0.28],
    [246.9, 0.16],
  ])
    d.add(x, d.gain(d.sine(s, f), swell([0, 0], [1.4, 1], [3, 0.6], [s, 0])), v * 0.5)
  return d.seal(x, 0.02, 0.6)
}
/** Fog on the way, told in slack water: another ship, very far out, that calls twice and gets no answer. */
export function fogComes(d: Dsp): Wave {
  const s = 7,
    x = d.buf(s),
    call = (sec: number, f: number) => {
      const r = d.pulses(sec, path([0, f * 0.9], [0.3, f], [sec - 0.4, f], [sec, f * 0.86]), 0.03, 0.4),
        y = d.mix([d.band(r.slice(), f * 2, 2), 1], [d.band(r, f * 4, 3), 0.4])
      return d.gain(d.peak(y), swell([0, 0], [0.35, 1], [sec - 0.5, 0.8], [sec, 0]))
    }
  d.add(x, call(1.5, 65.4), 1)
  d.add(x, call(2.1, 58.3), 0.8, 2)
  d.low(x, 520)
  return d.seal(d.slap(x, [0.7, 0.9], 0.45, 300, 0.2), 0.02, 0.8)
}
/** A rush on the way: the sea is drawn out over stones, much too fast, and chains go slack all along the quay. */
export function rushComes(d: Dsp): Wave {
  const s = 3.6,
    x = d.band(d.white(s), path([0, 900], [0.5, 2600], [2.6, 420], [s, 260]), 0.5)
  d.gain(x, swell([0, 0], [0.5, 1], [2.2, 0.7], [3, 0]))
  let g = 0
  const stones = d.high(d.white(s), 1500)
  d.gain(stones, t => {
    if (d.r() < 0.006) g = d.r()
    g *= 0.985
    return g * swell([0, 0], [0.6, 1], [2.6, 0])(t)
  })
  d.add(x, stones, 1.6)
  for (let k = 0; k < 26; k++)
    d.add(
      x,
      d.modes(0.12, [
        [d.about(840, 0.2), 0.5, 0.09],
        [d.about(2100, 0.2), 0.4, 0.06],
      ]),
      d.rand(0.1, 0.4),
      0.7 + d.r() * 1.9,
    )
  d.add(x, d.gain(d.sine(s, path([0, 62], [2.6, 34])), swell([0, 0], [1.8, 1], [2.9, 0])), 0.8)
  return d.seal(x, 0.01, 0.3)
}
/** The water reaches the sill. */
export const swash = (d: Dsp): Wave =>
  d.seal(
    d.mix(
      [splash(d, 1.8, 2.4), 0.8],
      [d.gain(d.low(d.pink(2.4), path([0, 500], [0.7, 2400], [2.4, 500])), swell([0, 0], [0.6, 1], [2.4, 0])), 1.4],
    ),
    0.02,
    0.3,
  )
