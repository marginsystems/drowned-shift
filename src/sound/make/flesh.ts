import { glide, type Dsp, type Mode, type Wave } from '../dsp.ts'

export const BONE: Mode[] = [
  [780, 0.8, 0.03],
  [1340, 1, 0.022],
  [2210, 0.7, 0.016],
  [3300, 0.45, 0.012],
]

export function click(d: Dsp, f: number): Wave {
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

export const palm = (d: Dsp, k = 1): Wave =>
  d.mix(
    [d.env(d.low(d.white(0.09), glide(2600, 420, 0.05)), 0.0008, 0.06), 1],
    [d.env(d.sine(0.12, glide(115 * k, 62 * k, 0.06)), 0.002, 0.09), d.rand(0.8, 1.2)],
  )

export const squelch = (d: Dsp, sec: number): Wave => {
  const x = d.band(d.white(sec), glide(d.hz(420, 700), d.hz(1300, 2300), sec), 2.6),
    much = d.rand(0.4, 1)
  d.gain(x, t => Math.pow(t / sec, 1.6) * much)
  return d.mix([x, 1], [click(d, d.hz(800, 1700)), 0.5, sec * 0.94])
}
