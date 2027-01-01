// The voices of the drowned. A throat with water in it: pulses that stumble, breath, three or four resonances that move
// like a mouth does, and bubbles that open and close the sound. Then what is left of the body: feet, cloth and water.
import { deal, type Dsp, glide, path, swell, type Curve, type Mode, type Wave } from '../dsp.ts'

type Mood = 'idle' | 'chase' | 'attack' | 'hurt' | 'run' | 'scream' | 'die'
interface Throat {
  sec: number
  pitch: Curve
  loud: Curve
  rough: number
  breath: number
  wet: number
  push: number
  mouth: [t: number, f1: number, f2: number, f3: number][]
  size: number
}

/** One utterance. size stretches the resonances: a big chest is below 1, a small one above. */
function voice(d: Dsp, v: Throat): Wave {
  const f = (k: 1 | 2 | 3) => path(...v.mouth.map(m => [m[0] * v.sec, m[k] * v.size] as [number, number]))
  // Two cords that do not agree, and air that leaks past them in time with them.
  const cords = d.pulses(v.sec, v.pitch, v.rough),
    second = d.pulses(
      v.sec,
      t => (typeof v.pitch === 'number' ? v.pitch : v.pitch(t)) * 0.507,
      Math.min(1, v.rough * 1.3),
    ),
    air = d.high(d.white(v.sec), 500)
  let flow = 0
  for (let i = 0; i < air.length; i++) {
    flow = Math.max(flow * 0.997, Math.min(1, Math.abs(cords[i]) * 2))
    air[i] *= 0.3 + flow * 0.7
  }
  const src = d.mix([cords, 1 - v.breath * 0.6], [second, 0.55 * v.rough], [air, v.breath * 0.5])
  const wide = (x: Wave, c: Curve, q: number) => d.band(x, c, q)
  const out = d.mix(
    [wide(src.slice(), f(1), 4.2), 1],
    [wide(src.slice(), f(2), 6), 0.62],
    [wide(src.slice(), f(3), 7), 0.36],
    [wide(src.slice(), t => f(3)(t) * 1.38, 7), 0.16],
    [d.low(src.slice(), 260 * v.size), 0.42],
  )
  // Water in the throat closes it for a moment, many times a second and never evenly. What is left gets through dull.
  if (v.wet > 0) {
    const shut = d.buf(v.sec)
    let g = 1,
      to = 1,
      left = 0
    for (let i = 0; i < shut.length; i++) {
      if (left-- <= 0) {
        to = d.r() < 0.5 ? 1 : 1 - v.wet * d.rand(0.35, 1)
        left = d.rate / d.rand(16, 52)
      }
      g += (to - g) * 0.0032
      shut[i] = g
    }
    const dull = d.low(out.slice(), 520)
    for (let i = 0; i < out.length; i++) out[i] = out[i] * shut[i] + dull[i] * (1 - shut[i]) * 0.8
    const b = d.bubbles(
      v.sec,
      t => 50 + 110 * v.wet * (typeof v.loud === 'number' ? v.loud : v.loud(t)),
      260,
      1900,
      0.16,
    )
    d.peak(out)
    d.add(out, d.peak(b), 0.2 * v.wet)
  }
  d.gain(d.peak(out), v.loud)
  d.drive(out, v.push, 0.1)
  return d.high(out, 70)
}
/** The small sticky knock of a wet mouth or a joint. */
function click(d: Dsp, f: number): Wave {
  return d.mix(
    [
      d.modes(
        0.03,
        [
          [f, 1, 0.012],
          [f * 1.9, 0.5, 0.008],
          [f * 3.1, 0.3, 0.006],
        ],
        0.05,
      ),
      1,
    ],
    [d.env(d.band(d.white(0.02), f * 2, 1), 0.0005, 0.012), 0.5],
  )
}

/** A voice that gives way: once or twice it falls or jumps for a moment, and finds its note again. */
function breaks(d: Dsp, sec: number, line: (t: number) => number): (t: number) => number {
  const at = d.rand(0.25, 0.75) * sec,
    len = d.rand(0.05, 0.14),
    to = d.r() < 0.5 ? d.rand(1.5, 1.9) : d.rand(0.5, 0.66),
    next = at + d.rand(0.15, 0.4)
  return t => line(t) * ((t > at && t < at + len) || (t > next && t < next + len * 0.6) ? to : 1)
}
/** The jaw works by itself. */
function teeth(d: Dsp, out: Wave, from: number) {
  for (let k = 0, t = from, n = 3 + d.r() * 5; k < n; k++, t += d.rand(0.05, 0.16))
    d.add(out, click(d, d.hz(900, 2100)), d.rand(0.15, 0.4), t)
}

/** Kinds of idle throat, in the order of the takes: take i is of kind i % 4. */
export const KINDS = ['gargle', 'wheeze', 'rattle', 'moan'] as const
const SIZE = [0.86, 1.02, 0.93, 1.12, 0.8, 1.06, 0.97, 1.18]
export function growl(d: Dsp, mood: Mood, i: number): Wave {
  const size = SIZE[i % SIZE.length] * d.about(1, 0.04),
    deep = 1 / Math.sqrt(size),
    up = (hz: number) => hz * size * d.about(1, 0.06)
  if (mood === 'idle') {
    // A long breath out over water, not aimed at anybody. There are four kinds (see KINDS), and one that stands there keeps to its own.
    const kind = KINDS[i % KINDS.length],
      sec = d.rand(1.5, 2.5) * deep,
      f = up(kind === 'moan' ? 104 : kind === 'rattle' ? 27 : 56),
      sigh = swell([0, 0], [sec * 0.18, 0.7], [sec * 0.55, 1], [sec * 0.8, 0.5], [sec, 0]),
      base = { sec, size, loud: sigh }
    const x =
      kind === 'moan'
        ? voice(d, {
            ...base,
            rough: 0.3,
            breath: 0.5,
            wet: 0.55,
            push: 1.6,
            pitch: breaks(d, sec, swell([0, f * 0.9], [sec * 0.3, f * 1.18], [sec, f * 0.62])),
            mouth: [
              [0, 330, 780, 2300],
              [0.4, 560, 960, 2450],
              [1, 300, 700, 2200],
            ],
          })
        : kind === 'wheeze'
          ? voice(d, {
              ...base,
              rough: 0.9,
              breath: 1,
              wet: 0.35,
              push: 1.4,
              pitch: swell([0, f], [sec, f * 0.8]),
              mouth: [
                [0, 520, 1650, 2900],
                [0.45, 640, 2050, 3200],
                [1, 420, 1350, 2700],
              ],
            })
          : kind === 'rattle'
            ? voice(d, {
                ...base,
                rough: 0.85,
                breath: 0.3,
                wet: 0.6,
                push: 2,
                pitch: t => f * (1.25 - (0.45 * t) / sec),
                mouth: [
                  [0, 480, 1150, 2500],
                  [0.5, 610, 1290, 2600],
                  [1, 380, 980, 2350],
                ],
              })
            : voice(d, {
                ...base,
                rough: 0.75,
                breath: 0.72,
                wet: 1,
                push: 1.5,
                pitch: swell([0, f * 1.12], [sec * 0.4, f], [sec, f * 0.74]),
                mouth: [
                  [0, 380, 940, 2300],
                  [0.5, 520, 1080, 2450],
                  [1, 340, 820, 2250],
                ],
              })
    const out = d.buf(sec + 1)
    let at = 0
    if (i % 8 > 3) {
      const pull = d.band(d.white(0.6), path([0, 900], [0.5, 1700]), 2.2)
      d.gain(pull, swell([0, 0], [0.38, 1], [0.55, 0]))
      d.add(out, d.peak(pull), 0.34)
      at = 0.5
    }
    d.add(out, x, 0.9, at)
    if (i % 3 === 0) teeth(d, out, at + sec * 0.75)
    return d.seal(out, 0.01, 0.12)
  }
  if (mood === 'chase') {
    const sec = d.rand(0.85, 1.45) * deep,
      f = up(82),
      bend = d.rand(1.25, 1.7),
      top = d.rand(0.3, 0.6)
    // Every third one comes in two or three shoves, as running shakes it out of the chest.
    if (i % 3 === 1) {
      const out = d.buf(sec * 1.5),
        n = d.r() < 0.5 ? 2 : 3
      for (let k = 0, t = 0; k < n; k++) {
        const s = sec * d.rand(0.36, 0.5),
          g = f * d.rand(1, 1.35)
        d.add(
          out,
          voice(d, {
            sec: s,
            size,
            rough: 0.6,
            breath: 0.5,
            wet: 0.6,
            push: 3,
            pitch: swell([0, g * 1.15], [s * 0.4, g], [s, g * 0.7]),
            loud: swell([0, 0], [0.03, 1], [s * 0.6, 0.7], [s, 0]),
            mouth: [
              [0, 560, 1080, 2450],
              [0.4, 720, 1260, 2600],
              [1, 430, 930, 2300],
            ],
          }),
          d.rand(0.7, 1),
          t,
        )
        t += s + d.rand(0.03, 0.11)
      }
      return d.seal(out, 0.006, 0.08)
    }
    return d.seal(
      voice(d, {
        sec,
        size,
        rough: 0.6,
        breath: 0.42,
        wet: 0.75,
        push: 2.6,
        pitch: swell([0, f * 0.85], [sec * top, f * bend], [sec, f * 0.8]),
        loud: swell([0, 0], [0.07, 0.75], [sec * top, 1], [sec * 0.85, 0.6], [sec, 0]),
        mouth: [
          [0, 420, 900, 2350],
          [top, 700, 1240, 2600],
          [1, 450, 980, 2300],
        ],
      }),
      0.006,
      0.1,
    )
  }
  if (mood === 'attack') {
    const sec = d.rand(0.5, 0.78) * deep,
      f = up(118)
    return d.seal(
      d.mix(
        [
          voice(d, {
            sec,
            size,
            rough: 0.62,
            breath: 0.4,
            wet: 0.45,
            push: 4.2,
            pitch: breaks(d, sec, swell([0, f], [sec * 0.3, f * 1.55], [sec, f * 0.72])),
            loud: swell([0, 0], [0.03, 1], [sec * 0.5, 0.95], [sec, 0]),
            mouth: [
              [0, 560, 1050, 2500],
              [0.3, 860, 1420, 2750],
              [1, 520, 1000, 2350],
            ],
          }),
          1,
        ],
        [d.env(d.bubbles(0.4, 60, 240, 1700, 0.2), 0.01, 0.3), 0.2, sec * 0.5],
      ),
      0.003,
      0.07,
    )
  }
  if (mood === 'hurt') {
    // Struck in the middle of a breath: it catches, and spits.
    const sec = d.rand(0.3, 0.55) * deep,
      f = up(135),
      spit = d.env(d.band(d.white(0.12), d.hz(900, 1900), 0.9), 0.002, 0.09)
    return d.seal(
      d.mix(
        [
          voice(d, {
            sec,
            size: size * 1.05,
            rough: 0.5,
            breath: 0.5,
            wet: 0.65,
            push: 3,
            pitch: swell([0, f * 1.35], [sec * 0.25, f * 1.1], [sec, f * 0.55]),
            loud: swell([0, 0.5], [0.02, 1], [sec * 0.35, 0.6], [sec, 0]),
            mouth: [
              [0, 720, 1300, 2600],
              [0.4, 520, 1150, 2450],
              [1, 340, 880, 2250],
            ],
          }),
          1,
        ],
        [spit, 0.4, sec * 0.3],
        [click(d, 900), 0.5, sec * 0.82],
      ),
      0.002,
      0.06,
    )
  }
  if (mood === 'run') {
    // The one that runs, at the moment it starts: air torn in, then a bark that climbs away from you, in one or two shoves.
    const sec = d.rand(0.55, 0.85) * deep,
      f = up(168),
      climb = d.rand(1.5, 1.95),
      pull = d.band(d.white(0.24), path([0, 800 * size], [0.22, 2700 * size]), 1.8)
    d.gain(pull, swell([0, 0], [0.19, 1], [0.235, 0]))
    const bark = (s: number, g: number, loud: Curve) =>
      voice(d, {
        sec: s,
        size,
        rough: 0.52,
        breath: 0.4,
        wet: 0.35,
        push: 3.8,
        pitch: swell([0, g], [s * 0.7, g * climb], [s, g * climb * 0.8]),
        loud,
        mouth: [
          [0, 520, 1050, 2450],
          [0.35, 900, 1500, 2850],
          [1, 640, 1180, 2550],
        ],
      })
    const out = d.mix(
      [d.peak(pull), 0.34],
      [bark(sec, f, swell([0, 0], [0.03, 0.9], [sec * 0.7, 1], [sec, 0])), 0.9, 0.2],
    )
    if (i % 2) {
      const s = sec * 0.5
      return d.seal(
        d.mix(
          [out, 1],
          [bark(s, f * climb * 0.8, swell([0, 0], [0.025, 1], [s, 0])), 0.75, 0.2 + sec + d.rand(0.02, 0.07)],
        ),
        0.004,
        0.08,
      )
    }
    return d.seal(out, 0.004, 0.08)
  }
  if (mood === 'scream') {
    // Breath in, then two pitches at once that pull apart, breaking into water at the end.
    const sec = d.rand(1.5, 2.2),
      f = up(300),
      rise = d.rand(1.45, 1.85),
      wob = d.rand(5, 8)
    const pull = d.band(d.white(0.42), path([0, 700], [0.4, 2300]), 1.6)
    d.gain(pull, swell([0, 0], [0.34, 1], [0.41, 0]))
    const line = swell([0, f * 0.7], [sec * 0.22, f * rise], [sec * 0.6, f * rise * 0.93], [sec, f * 0.6]),
      pitch = (t: number) => line(t) * (1 + 0.035 * Math.sin(t * wob * 6.283) + 0.02 * Math.sin(t * 41))
    const loud = swell([0, 0], [0.1, 0.7], [sec * 0.3, 1], [sec * 0.7, 0.85], [sec, 0]),
      mouth: Throat['mouth'] = [
        [0, 620, 1300, 2700],
        [0.3, 1050, 1780, 3050],
        [0.7, 980, 1650, 2950],
        [1, 560, 1150, 2500],
      ]
    const a = voice(d, { sec, size, rough: 0.3, breath: 0.35, wet: 0.2, push: 3.4, pitch, loud, mouth }),
      b = voice(d, {
        sec,
        size: size * 1.07,
        rough: 0.45,
        breath: 0.5,
        wet: 0.5,
        push: 3,
        pitch: t => pitch(t) * (1.31 + 0.09 * t),
        loud,
        mouth,
      })
    return d.seal(
      d.mix(
        [d.peak(pull), 0.3],
        [a, 0.8, 0.34],
        [b, 0.5, 0.36],
        [d.env(d.bubbles(0.7, 90, 200, 1400, 0.2), 0.15, 0.7), 0.35, 0.34 + sec * 0.72],
      ),
      0.01,
      0.14,
    )
  }
  // The last breath: it runs out from under the voice and the water stays.
  const sec = d.rand(1, 1.5) * deep,
    f = up(88)
  return d.seal(
    d.mix(
      [
        voice(d, {
          sec,
          size,
          rough: 0.8,
          breath: 0.6,
          wet: 1,
          push: 2.1,
          pitch: swell([0, f * 1.4], [sec * 0.3, f], [sec, f * 0.48]),
          loud: swell([0, 0.4], [0.05, 1], [sec * 0.4, 0.6], [sec, 0]),
          mouth: [
            [0, 640, 1200, 2500],
            [0.5, 430, 960, 2350],
            [1, 300, 760, 2200],
          ],
        }),
        1,
      ],
      [
        d.gain(
          d.bubbles(1.5, t => 75 - 45 * t, 150, 900, 0.18),
          t => Math.exp(-t * 1.5),
        ),
        0.5,
        sec * 0.35,
      ],
    ),
    0.004,
    0.15,
  )
}
/** Four seconds of breathing that can go round: in through a throat that whistles, out through water. */
export function breath(d: Dsp, i: number): Wave {
  const size = SIZE[(i * 3 + 1) % SIZE.length],
    len = d.rand(3.4, 4.4),
    out = d.buf(len + 0.3),
    a = d.rand(0.8, 1.1),
    b = a + d.rand(0.15, 0.3),
    c = b + d.rand(1.2, 1.6)
  const pull = d.mix(
    [d.band(d.white(a), path([0, 700 * size], [a, 1500 * size]), 2.4), 1],
    [d.band(d.white(a), 2600 * size, 3), 0.4],
  )
  d.gain(pull, swell([0, 0], [a * 0.7, 1], [a, 0]))
  d.add(out, d.peak(pull), 0.42, 0.05)
  d.add(
    out,
    voice(d, {
      sec: c - b,
      size,
      rough: 1,
      breath: 0.85,
      wet: 1,
      push: 1.3,
      pitch: 48 * size,
      loud: swell([0, 0], [0.2, 1], [(c - b) * 0.6, 0.55], [c - b, 0]),
      mouth: [
        [0, 430, 1000, 2350],
        [1, 330, 850, 2250],
      ],
    }),
    0.8,
    b,
  )
  for (let k = 0; k < 4; k++) d.add(out, click(d, d.hz(500, 1300)), d.rand(0.06, 0.2), c + d.rand(0, len - c))
  return d.loop(out, 0.3)
}

/** Many of them, far out in the water, who breathe in together and hold it: they have understood something. */
export function drawn(d: Dsp): Wave {
  const s = 2.3,
    x = d.buf(s + 0.5)
  for (let i = 0; i < 9; i++) {
    const size = SIZE[i % SIZE.length],
      from = d.rand(0, 0.6),
      sec = s - from - d.rand(0, 0.05),
      air = d.white(sec),
      y = d.mix(
        [d.band(air.slice(), path([0, 380 * size], [sec, 900 * size]), 3.4), 1],
        [d.band(air, path([0, 1050 * size], [sec, 1900 * size]), 4), 0.45],
      )
    d.gain(d.peak(y), t => (t / sec) ** 1.7 * Math.min(1, (sec - t) / 0.04))
    d.add(x, y, d.rand(0.5, 1), from)
    const low = d.pulses(sec, path([0, 41 * size], [sec, 57 * size]), 0.9, 0.5)
    d.band(low, 210 * size, 1.6)
    d.gain(d.peak(low), t => (t / sec) ** 1.4 * Math.min(1, (sec - t) / 0.05))
    d.add(x, low, 0.35, from)
  }
  return d.seal(d.slap(d.low(x, 2600), [0.31, 0.47], 0.3, 700, 0.4), 0.02, 0.25)
}
/** Somebody who was drowned sits up in a crate and breathes in, for the first time in a long while. */
export function sits(d: Dsp): Wave {
  const s = 1.9,
    x = d.mix(
      [d.band(d.white(s), path([0, 340], [1.5, 1250], [s, 700]), 2.1), 1],
      [d.band(d.white(s), path([0, 1100], [1.5, 2700], [s, 1900]), 3), 0.4],
      [
        voice(d, {
          sec: s,
          size: 0.84,
          rough: 1,
          breath: 0.85,
          wet: 0.8,
          push: 1.6,
          pitch: path([0, 31], [1.4, 58], [s, 40]),
          loud: 1,
          mouth: [
            [0, 330, 900, 2200],
            [0.75, 690, 1250, 2500],
            [1, 430, 1000, 2300],
          ],
        }),
        0.9,
      ],
    )
  d.gain(d.peak(x), swell([0, 0], [0.35, 0.3], [1.45, 1], [1.62, 0.25], [s, 0]))
  d.add(x, d.gain(d.bubbles(s, 26, 180, 760, 0.2), swell([0, 0.2], [1.2, 1], [s, 0])), 0.3)
  return d.seal(x, 0.01, 0.15)
}
/**
 * One breath of one that runs, short enough to end before the next foot: even takes go out, hoarse and torn, odd ones are the
 * gasp between. In a sprint there is hardly any air left in it.
 */
export function pant(d: Dsp, sprint: boolean, i: number): Wave {
  const size = SIZE[(i * 3 + 2) % SIZE.length] * d.about(1, 0.05),
    sec = d.rand(0.19, 0.25) * (sprint ? 0.84 : 1)
  if (i % 2) {
    const x = d.mix(
      [d.band(d.white(sec), path([0, 850 * size], [sec, 2100 * size]), 2.2), 1],
      [d.band(d.white(sec), 3100 * size, 3), 0.35],
      [
        voice(d, {
          sec,
          size,
          rough: 1,
          breath: 1,
          wet: 0.3,
          push: 1.2,
          pitch: 60,
          loud: 0.5,
          mouth: [
            [0, 480, 1500, 2700],
            [1, 620, 1900, 3000],
          ],
        }),
        0.35,
      ],
    )
    return d.seal(d.gain(d.peak(x), swell([0, 0], [sec * 0.7, 1], [sec, 0])), 0.004, 0.03)
  }
  const f = (sprint ? 124 : 92) * size * d.about(1, 0.1)
  return d.seal(
    d.mix(
      [
        d.low(
          voice(d, {
            sec,
            size,
            rough: 0.72,
            breath: sprint ? 0.4 : 0.5,
            wet: 0.55,
            push: 2.6,
            pitch: swell([0, f * 1.3], [sec * 0.3, f * 1.1], [sec, f * 0.7]),
            loud: swell([0, 0], [0.022, 1], [sec * 0.45, 0.6], [sec, 0]),
            mouth: [
              [0, 680, 1240, 2550],
              [0.4, 600, 1120, 2450],
              [1, 400, 900, 2300],
            ],
          }),
          2900,
        ),
        1,
      ],
      [click(d, d.hz(700, 1500)), 0.18, sec * 0.8],
    ),
    0.003,
    0.03,
  )
}

const palm = (d: Dsp, k = 1): Wave =>
  d.mix(
    [d.env(d.low(d.white(0.09), glide(2600, 420, 0.05)), 0.0008, 0.06), 1],
    [d.env(d.sine(0.12, glide(115 * k, 62 * k, 0.06)), 0.002, 0.09), d.rand(0.8, 1.2)],
  )
/** A foot that gives, and lets go of the floor again with a smack. */
const squelch = (d: Dsp, sec: number): Wave => {
  const x = d.band(d.white(sec), glide(d.hz(420, 700), d.hz(1300, 2300), sec), 2.6),
    much = d.rand(0.4, 1)
  d.gain(x, t => Math.pow(t / sec, 1.6) * much)
  return d.mix([x, 1], [click(d, d.hz(800, 1700)), 0.5, sec * 0.94])
}
export function step(d: Dsp, gait: 'walk' | 'run' | 'sprint' | 'crawl', wet: boolean, i: number): Wave {
  const x = d.buf(0.9),
    k = 1 + deal(i, wet ? 4 : 6) * 0.2,
    hard = gait === 'sprint' ? 1.25 : gait === 'run' ? 1.05 : 0.8
  if (gait === 'crawl') {
    d.add(x, palm(d, k), 0.8)
    drag(d, x, 0.1, 0.55, 1)
  } else {
    d.add(x, palm(d, k), hard)
    d.add(x, squelch(d, d.rand(0.08, 0.14)), 0.4, d.rand(0.05, 0.08))
    if (gait === 'walk') drag(d, x, d.rand(0.2, 0.3), d.rand(0.25, 0.4), 0.55)
  }
  if (wet) d.add(x, splash(d, 0.35, 0.5), 0.75, 0.004)
  // What it carries drips off with every step.
  d.add(
    x,
    d.gain(d.bubbles(0.5, 26, 700, 3400, 0.1), t => Math.exp(-t * 4)),
    0.16,
    0.06,
  )
  return d.seal(x, 0.0008, 0.05)
}
function drag(d: Dsp, x: Wave, when: number, sec: number, level: number) {
  const s = d.band(d.pink(sec), d.hz(420, 900), 0.8)
  let g = 0,
    to = 0
  d.gain(s, t => {
    if (d.r() < 0.004) to = d.r()
    g += (to - g) * 0.004
    return g * Math.sin(Math.PI * Math.min(1, t / sec))
  })
  d.add(x, s, level * 1.6, when)
}
export function splash(d: Dsp, sec: number, size: number): Wave {
  const f = 1 / Math.sqrt(size),
    x = d.env(d.band(d.white(sec), glide(1500 * f, 3600 * f, sec), 0.5), 0.006, sec * 0.75)
  return d.mix(
    [x, 0.7],
    [
      d.gain(
        d.bubbles(sec, t => 260 * Math.exp((-t * 5) / sec) + 18, 260 * f, 2600 * f, 0.14),
        t => Math.exp((-t * 2.4) / sec),
      ),
      0.5,
      0.01,
    ],
    [d.env(d.sine(Math.min(sec, 0.3), glide(130 * f, 60 * f, 0.1)), 0.003, 0.14 * size + 0.05), 0.6],
  )
}
/** It stands up out of the sea: water lifts, breaks and runs off. */
export function rise(d: Dsp): Wave {
  const x = d.buf(2.4),
    lift = d.band(d.pink(1), glide(260, 900, 0.7), 0.8)
  d.gain(lift, swell([0, 0], [0.55, 1], [1, 0]))
  d.add(x, lift, 1.5)
  d.add(x, splash(d, 1, 1.6), 0.7, 0.45)
  d.add(
    x,
    d.gain(
      d.bubbles(1.8, t => 150 * Math.exp(-t * 1.6), 420, 3000, 0.1),
      t => Math.exp(-t * 1.5),
    ),
    0.3,
    0.55,
  )
  return d.seal(x, 0.01, 0.2)
}
/** An arm comes round. A miss is only air and sleeve. */
export function swing(d: Dsp): Wave {
  const s = d.rand(0.24, 0.34),
    x = d.band(d.pink(s), path([0, 260], [s * 0.6, 1250], [s, 420]), 1.1)
  d.gain(x, swell([0, 0], [s * 0.58, 1], [s, 0]))
  return d.seal(d.mix([x, 1.5], [d.gain(d.bubbles(s, 50, 900, 3500), 0.7), 0.15]), 0.004, 0.03)
}
/** What a dead one can come down on, as far as the ear can tell. */
export const FLOORS = ['stone', 'wood', 'grate', 'water'] as const
export type Floor = (typeof FLOORS)[number]
const HOLLOW: Mode[] = [
    [118, 1, 0.12],
    [186, 0.9, 0.09],
    [342, 0.6, 0.06],
    [655, 0.4, 0.035],
    [1130, 0.16, 0.02],
  ],
  GRATING: Mode[] = [
    [312, 0.7, 0.16],
    [688, 0.8, 0.14],
    [1290, 0.55, 0.11],
    [2460, 0.35, 0.07],
  ]
const thud = (d: Dsp, f: number, s: number) =>
  d.mix(
    [d.env(d.sine(s * 2, glide(f * 1.6, f, 0.05)), 0.003, s * 1.5), 1],
    [d.env(d.low(d.white(s), glide(1500, 260, s)), 0.001, s), 0.7],
  )
/** How much of the deep part of a blow each floor lets through. Stone gives nothing back. */
const BOOM: Record<Floor, number> = { stone: 0.42, wood: 0.6, grate: 0.42, water: 0.4 }
/** What the floor adds, under so much weight: wood is hollow and its planks jump, a grating rings and rattles in its frame, stone only slaps. */
export function under(d: Dsp, x: Wave, floor: Floor, much: number, when = 0) {
  if (floor === 'wood') {
    d.add(
      x,
      d.modes(
        0.3,
        HOLLOW.map(([f, g, t]) => [f * d.rand(0.94, 1.06), g, t * (1 + much * 0.5)] as Mode),
        0.07,
      ),
      1.5 * much,
      when,
    )
    for (let i = 0; i < much * 4; i++)
      d.add(
        x,
        d.modes(
          0.08,
          HOLLOW.map(([f, g, t]) => [f * 1.7, g, t * 0.4] as Mode),
          0.1,
        ),
        d.rand(0.06, 0.2) * much,
        when + d.rand(0.05, 0.19),
      )
  } else if (floor === 'grate') {
    d.add(
      x,
      d.modes(
        0.45,
        GRATING.map(([f, g, t]) => [f * d.rand(0.95, 1.05), g, t * (1 + much * 0.8)] as Mode),
        0.05,
      ),
      0.62 * much,
      when,
    )
    for (let i = 0; i < much * 6; i++)
      d.add(
        x,
        d.modes(
          0.12,
          GRATING.map(([f, g, t]) => [f * 1.35, g, t * 0.5] as Mode),
          0.12,
        ),
        d.rand(0.05, 0.2) * much,
        when + d.rand(0.03, 0.24),
      )
  } else if (floor === 'water') d.add(x, splash(d, 0.3 + 0.35 * much, 0.4 + much * 0.9), 1.1 * much, when)
  else {
    d.add(x, d.env(d.band(d.white(0.09), glide(2700, 1100, 0.06), 0.7), 0.0006, 0.035 + 0.03 * much), 1.1 * much, when)
    d.add(x, d.env(d.band(d.white(0.12), glide(760, 420, 0.08), 0.8), 0.001, 0.05 + 0.03 * much), 1.3 * much, when)
    for (let i = 0; i < 3; i++)
      d.add(
        x,
        d.env(d.band(d.white(0.02), d.hz(1800, 4600), 2), 0.0004, 0.012),
        d.rand(0.04, 0.14),
        when + d.rand(0.01, 0.1),
      )
  }
}
/** A knee comes down: bone through wet cloth. */
export function knee(d: Dsp, floor: Floor): Wave {
  const x = d.buf(0.6),
    soft = floor === 'water' ? 0.5 : 1
  d.add(x, thud(d, d.rand(84, 104), 0.1), (floor === 'wood' ? 0.8 : 0.6) * BOOM[floor])
  d.add(
    x,
    d.modes(
      0.06,
      BONE.map(([f, g, t]) => [f * 0.62, g, t] as Mode),
      0.1,
    ),
    0.3 * soft,
  )
  d.add(x, d.env(d.low(d.white(0.1), 1500), 0.002, 0.06), 0.4)
  under(d, x, floor, 0.55)
  d.add(x, squelch(d, d.rand(0.07, 0.12)), 0.32, d.rand(0.05, 0.08))
  return d.seal(x, 0.0006, 0.06)
}
/** A hand slaps down flat to catch the weight, and slides off. */
export function slap(d: Dsp, floor: Floor): Wave {
  const x = d.buf(0.6),
    f = d.rand(0.92, 1.12)
  d.add(x, palm(d, 1.5), 0.22)
  d.add(x, d.env(d.band(d.white(0.05), 1500 * f, 0.6), 0.0003, 0.024), 1.1)
  d.add(x, d.env(d.band(d.white(0.08), 560 * f, 0.9), 0.0008, 0.045), 0.9)
  for (let i = 0; i < 3; i++)
    d.add(
      x,
      d.env(d.band(d.white(0.02), d.hz(900, 2100), 1.2), 0.0004, 0.014),
      d.rand(0.2, 0.45),
      0.008 + i * d.rand(0.006, 0.013),
    )
  under(d, x, floor, 0.38)
  drag(d, x, d.rand(0.06, 0.1), d.rand(0.16, 0.26), 0.3)
  return d.seal(x, 0.0004, 0.08)
}
/** The weight of all of it: a wet sack, and what follows a moment later, a shoulder or the head. */
export function flop(d: Dsp, floor: Floor): Wave {
  const x = d.buf(1.1),
    after = d.rand(0.1, 0.19)
  d.add(x, thud(d, d.rand(52, 62), 0.2), 1.3 * BOOM[floor])
  d.add(x, d.env(d.low(d.pink(0.3), glide(900, 220, 0.2)), 0.004, 0.18), 0.8)
  under(d, x, floor, 1)
  d.add(x, splash(d, 0.45, 0.8), 0.24, 0.02)
  d.add(x, thud(d, d.rand(88, 112), 0.08), 0.6 * BOOM[floor], after)
  under(d, x, floor, 0.3, after)
  return d.seal(x, 0.0008, 0.1)
}
/** What is left when it lies: the weight presses the last air through a throat that nobody closes any more, and the sea runs out of the coat, thick at first, then in drops. */
export function rest(d: Dsp, i: number): Wave {
  const x = d.buf(2.5),
    sec = d.rand(0.55, 0.95),
    size = SIZE[(i * 3) % SIZE.length],
    from = d.rand(0.02, 0.08)
  const air = d.mix(
    [d.band(d.white(sec), glide(1250 * size, 520 * size, sec), 1.7), 1],
    [d.band(d.white(sec), glide(2700 * size, 1700 * size, sec), 3), 0.35],
  )
  d.gain(air, swell([0, 0], [0.07, 1], [sec * 0.45, 0.5], [sec, 0]))
  d.add(x, d.peak(air), 0.5, from)
  d.add(
    x,
    d.gain(d.bubbles(sec, 34, 160, 620, 0.2), t => Math.sin(Math.PI * Math.min(1, t / sec))),
    0.5,
    from + 0.05,
  )
  const run = d.band(d.pink(1.5), glide(2600, 1500, 1.4), 0.7)
  let g = 0,
    to = 0
  d.gain(run, t => {
    if (d.r() < 0.003) to = d.r()
    g += (to - g) * 0.003
    return g * Math.exp(-t * 2.1)
  })
  d.add(x, run, 0.85, 0.1)
  d.add(
    x,
    d.gain(
      d.bubbles(2.1, t => 85 * Math.exp(-t * 2.2) + 5, 700, 3400, 0.1),
      t => Math.exp(-t * 1.1),
    ),
    0.38,
    0.15,
  )
  return d.seal(x, 0.01, 0.2)
}
/** A leg comes off below the knee: the bone breaks, once and once more, then wet cloth and what holds under it rip, thread by thread and faster, and it lets go. */
export function sever(d: Dsp): Wave {
  const x = d.buf(0.8),
    snap = (f: number) =>
      d.mix(
        [
          d.modes(
            0.07,
            BONE.map(([a, g, t]) => [a * f, g, t * 1.3] as Mode),
            0.06,
          ),
          1,
        ],
        [d.env(d.band(d.white(0.05), 2300 * f, 0.8), 0.0002, 0.035), 1.6],
        [d.env(d.sine(0.09, glide(230 * f, 96 * f, 0.04)), 0.0006, 0.07), 0.8],
      )
  const crack = (f: number) => {
    const c = d.peak(snap(f))
    d.drive(c, 2.2)
    return d.peak(c)
  }
  d.add(x, crack(d.rand(0.62, 0.74)), 0.8)
  d.add(x, crack(d.rand(0.86, 1)), 0.5, d.rand(0.022, 0.04))
  // Each thread that goes is a short rip of its own, higher and closer to the last one the more of them have gone.
  const from = d.rand(0.055, 0.08),
    sec = d.rand(0.2, 0.29)
  let t = 0
  while (t < sec) {
    const u = t / sec,
      s = d.rand(0.007, 0.02)
    d.add(
      x,
      d.peak(d.env(d.band(d.white(s * 2), d.hz(520, 900) * (1 + u * 1.5), 1.2), 0.0005, s)),
      d.rand(0.07, 0.4) * (0.6 + 0.4 * Math.sin(Math.PI * u)),
      from + t,
    )
    t += d.rand(0.004, 0.02) * (1.3 - 0.8 * u)
  }
  const end = from + sec
  d.add(x, d.peak(squelch(d, d.rand(0.09, 0.13))), 0.26, end - 0.06)
  d.add(x, d.peak(d.env(d.low(d.white(0.2), glide(900, 260, 0.12)), 0.001, 0.13)), 0.3, end)
  d.add(
    x,
    d.peak(
      d.gain(
        d.bubbles(0.4, t => 110 * Math.exp(-t * 5) + 8, 220, 1300, 0.22),
        t => Math.exp(-t * 4),
      ),
    ),
    0.16,
    end,
  )
  return d.seal(x, 0.0002, 0.06)
}
/** Nothing left to fall. */
export function burst(d: Dsp): Wave {
  const x = d.buf(1.3),
    wet = d.env(d.low(d.white(0.5), glide(5200, 380, 0.3)), 0.001, 0.34)
  d.drive(wet, 2.4)
  d.add(x, wet, 0.8)
  d.add(x, d.env(d.sine(0.5, glide(120, 38, 0.2)), 0.002, 0.4), 1)
  d.add(
    x,
    d.gain(
      d.bubbles(1, t => 190 * Math.exp(-t * 3) + 8, 180, 1400, 0.2),
      t => Math.exp(-t * 2),
    ),
    0.5,
    0.03,
  )
  for (let k = 0; k < 7; k++) d.add(x, palm(d), d.rand(0.12, 0.4), 0.22 + d.r() * 0.8)
  return d.seal(x, 0.0004, 0.12)
}
export const BONE: Mode[] = [
  [780, 0.8, 0.03],
  [1340, 1, 0.022],
  [2210, 0.7, 0.016],
  [3300, 0.45, 0.012],
]
