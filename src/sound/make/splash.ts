import { glide, type Dsp, type Wave } from '../dsp.ts'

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
