import { glide, type Dsp, type Mode, type Wave } from '../dsp.ts'

const STEEL: Mode[] = [
  [1870, 0.7, 0.05],
  [2960, 0.9, 0.06],
  [4130, 0.6, 0.045],
  [5720, 0.45, 0.035],
  [7480, 0.25, 0.02],
]

export function clack(d: Dsp, size: number, ring: number, bright = 1): Wave {
  const hit = d.env(d.band(d.white(0.03), (2600 * bright) / size, 0.7), 0.0003, 0.014 * size)
  return d.mix(
    [
      d.modes(
        0.02 + 0.16 * ring,
        STEEL.map(([f, g, t]) => [((f * bright) / size) * d.about(1, 0.05), g, t * ring] as Mode),
      ),
      0.55,
    ],
    [hit, 0.9],
    [d.env(d.sine(0.05, 260 / size), 0.0006, 0.03), 0.5],
  )
}

export function slide(d: Dsp, sec: number, from: number, to: number): Wave {
  const x = d.band(d.white(sec), glide(from, to, sec), 1.1)
  d.gain(x, t => {
    const u = t / sec
    return (0.35 + 0.65 * Math.sin(Math.PI * u)) * (0.7 + 0.3 * d.r())
  })
  return d.env(x, sec * 0.2, sec * 3)
}

export function rattle(d: Dsp, sec: number, count: number, size: number): Wave {
  const x = d.buf(sec + 0.08)
  for (let i = 0; i < count; i++)
    d.add(x, clack(d, size * d.rand(0.6, 1.1), 0.5, d.rand(0.8, 1.3)), d.rand(0.25, 0.8), (sec * (i + d.r())) / count)
  return x
}

export function casing(d: Dsp, size: number, sec = 0.7): Wave {
  const x = d.buf(sec),
    f = 3900 / size
  let t = 0,
    gap = d.rand(0.1, 0.15),
    v = 1
  while (t < sec - 0.05 && gap > 0.012) {
    d.add(
      x,
      d.modes(
        0.09,
        [
          [f, 0.7, 0.06],
          [f * 1.73, 0.5, 0.045],
          [f * 2.41, 0.3, 0.03],
        ],
        0.05,
      ),
      v,
      t,
    )
    t += gap
    gap *= 0.68
    v *= 0.62
  }
  return d.seal(x, 0.0004, 0.04)
}
