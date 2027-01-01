// Slow motion: the one shot that matters, the water around it, and the way back up.
import { type Dsp, glide, path, swell, type Wave } from '../dsp.ts'

/** Long and deep: a push that sinks for a second and a half, a crack with hardly any edge left, and the hull that takes it. What lies above 120 Hz is all that a small speaker gives of it. */
export function shot(d: Dsp): Wave {
  const s = 2,
    x = d.buf(s),
    f = d.rand(86, 98),
    push = d.sine(s, path([0, f * 1.5], [0.03, f], [0.5, f * 0.56], [s, f * 0.4]))
  d.add(
    x,
    d.drive(
      d.gain(push, t => Math.min(1, t / 0.006) * Math.exp(-t * 2.4)),
      2.6,
      0.35,
    ),
    0.7,
  )
  d.add(x, d.env(d.low(d.white(0.9), glide(d.rand(1700, 2300), 210, 0.5)), 0.003, 0.6), 2)
  d.add(
    x,
    d.modes(
      1.7,
      [
        [d.about(131, 0.05), 0.6, 0.8],
        [d.about(207, 0.05), 0.5, 0.7],
        [d.about(349, 0.05), 0.35, 0.5],
        [d.about(563, 0.05), 0.2, 0.3],
      ],
      0.02,
    ),
    0.6,
    0.02,
  )
  return d.seal(d.low(x, 2200), 0.0008, 0.3)
}
/** Under water: hardly more than pressure, and now and then something that rises. */
export function water(d: Dsp): Wave {
  const s = 6.5,
    x = d.high(d.low(d.pink(s), 340), 60)
  d.peak(x, 0.7)
  d.gain(x, t => 0.8 + 0.2 * Math.sin((t * Math.PI * 4) / s))
  d.add(
    x,
    d.low(
      d.bubbles(s, () => 6, 190, 700, 0.09),
      1100,
    ),
    0.8,
  )
  return d.loop(x, 0.6)
}
/** It runs off, and the air is there again. */
export function back(d: Dsp): Wave {
  const s = 0.8,
    x = d.band(d.pink(s), path([0, 260], [0.3, 2400], [s, 3800]), 0.6)
  d.gain(x, swell([0, 0], [0.24, 1], [0.4, 0.5], [s, 0]))
  d.add(
    x,
    d.gain(
      d.bubbles(s, t => 70 * Math.exp(-t * 4), 500, 2400, 0.04),
      swell([0, 0], [0.1, 1], [s, 0]),
    ),
    0.3,
  )
  return d.seal(x, 0.004, 0.15)
}
