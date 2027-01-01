import { glide, type Dsp, type Mode, type Wave } from '../dsp.ts'

export const BOARD: Mode[] = [
  [165, 1, 0.09],
  [318, 0.8, 0.07],
  [590, 0.5, 0.045],
  [1010, 0.35, 0.03],
]

export function creak(d: Dsp, sec: number, from: number, to: number, body: readonly Mode[], rough = 0.35): Wave {
  let bend = 0
  const line = glide(from, to, sec),
    x = d.pulses(
      sec,
      t => {
        bend += (d.r() - 0.5) * 0.16
        bend *= 0.985
        return line(t) * (1 + bend)
      },
      rough,
      0.2,
    )
  const y = d.ring(x, body, 0.03)
  let g = 0,
    to2 = 1
  return d.gain(d.peak(y), t => {
    if (d.r() < 0.0006) to2 = d.rand(0.15, 1)
    g += (to2 - g) * 0.002
    return g * Math.sin(Math.PI * Math.min(1, t / sec)) ** 0.5
  })
}

export const knock = (d: Dsp, size = 1): Wave =>
  d.mix(
    [
      d.modes(
        0.13,
        BOARD.map(([f, g, t]) => [f / size, g, t] as Mode),
        0.07,
      ),
      1,
    ],
    [d.env(d.band(d.white(0.03), 1700, 0.7), 0.0003, 0.018), 0.7],
  )
