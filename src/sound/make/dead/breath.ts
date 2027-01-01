import { path, swell, type Dsp, type Wave } from '../../dsp.ts'
import { click } from '../flesh.ts'
import { SIZE, voice } from './throat.ts'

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
