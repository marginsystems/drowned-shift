import { path, swell, type Curve, type Dsp, type Wave } from '../../dsp.ts'
import { click } from '../flesh.ts'
import { SIZE, type Throat, voice } from './throat.ts'

export type Mood = 'idle' | 'chase' | 'attack' | 'hurt' | 'run' | 'scream' | 'die'

interface Body {
  size: number
  deep: number
  up: (hz: number) => number
}

interface Idle {
  hz: number
  speak: (sec: number, f: number, d: Dsp) => Omit<Throat, 'sec' | 'size' | 'loud'>
}

export const KINDS = ['gargle', 'wheeze', 'rattle', 'moan'] as const

function breaks(d: Dsp, sec: number, line: (t: number) => number): (t: number) => number {
  const at = d.rand(0.25, 0.75) * sec,
    len = d.rand(0.05, 0.14),
    to = d.r() < 0.5 ? d.rand(1.5, 1.9) : d.rand(0.5, 0.66),
    next = at + d.rand(0.15, 0.4)
  return t => line(t) * ((t > at && t < at + len) || (t > next && t < next + len * 0.6) ? to : 1)
}

function teeth(d: Dsp, out: Wave, from: number) {
  for (let k = 0, t = from, n = 3 + d.r() * 5; k < n; k++, t += d.rand(0.05, 0.16))
    d.add(out, click(d, d.hz(900, 2100)), d.rand(0.15, 0.4), t)
}

const IDLE: Record<(typeof KINDS)[number], Idle> = {
  gargle: {
    hz: 56,
    speak: (sec, f) => ({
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
    }),
  },
  wheeze: {
    hz: 56,
    speak: (sec, f) => ({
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
    }),
  },
  rattle: {
    hz: 27,
    speak: (sec, f) => ({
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
    }),
  },
  moan: {
    hz: 104,
    speak: (sec, f, d) => ({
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
    }),
  },
}

function idle(d: Dsp, { size, deep, up }: Body, i: number): Wave {
  const { hz, speak } = IDLE[KINDS[i % KINDS.length]],
    sec = d.rand(1.5, 2.5) * deep,
    f = up(hz),
    loud = swell([0, 0], [sec * 0.18, 0.7], [sec * 0.55, 1], [sec * 0.8, 0.5], [sec, 0]),
    x = voice(d, { sec, size, loud, ...speak(sec, f, d) })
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

function chase(d: Dsp, { size, deep, up }: Body, i: number): Wave {
  const sec = d.rand(0.85, 1.45) * deep,
    f = up(82),
    bend = d.rand(1.25, 1.7),
    top = d.rand(0.3, 0.6)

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

function attack(d: Dsp, { size, deep, up }: Body): Wave {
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

function hurt(d: Dsp, { size, deep, up }: Body): Wave {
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

function run(d: Dsp, { size, deep, up }: Body, i: number): Wave {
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

function scream(d: Dsp, { size, up }: Body): Wave {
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

function die(d: Dsp, { size, deep, up }: Body): Wave {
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

const GROWLS: Record<Mood, (d: Dsp, body: Body, i: number) => Wave> = { idle, chase, attack, hurt, run, scream, die }

export function growl(d: Dsp, mood: Mood, i: number): Wave {
  const size = SIZE[i % SIZE.length] * d.about(1, 0.04)
  return GROWLS[mood](d, { size, deep: 1 / Math.sqrt(size), up: hz => hz * size * d.about(1, 0.06) }, i)
}
