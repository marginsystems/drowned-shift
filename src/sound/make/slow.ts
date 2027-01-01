// Slow motion: the one shot that matters, the water around it, and the way back up.
import { type Dsp, glide, path, swell, type Wave } from '../dsp.ts'

/** Long and deep: a push that sinks for a second and a half, a crack with hardly any edge left, and the hull that takes it. What lies above 120 Hz is all that a small speaker gives of it. */
export function shot(d: Dsp): Wave {
  const s = 2, x = d.buf(s), f = d.rand(86, 98), push = d.sine(s, path([0, f * 1.5], [.03, f], [.5, f * .56], [s, f * .4]))
  d.add(x, d.drive(d.gain(push, t => Math.min(1, t / .006) * Math.exp(-t * 2.4)), 2.6, .35), .7)
  d.add(x, d.env(d.low(d.white(.9), glide(d.rand(1700, 2300), 210, .5)), .003, .6), 2)
  d.add(x, d.modes(1.7, [[d.about(131, .05), .6, .8], [d.about(207, .05), .5, .7], [d.about(349, .05), .35, .5], [d.about(563, .05), .2, .3]], .02), .6, .02)
  return d.seal(d.low(x, 2200), .0008, .3)
}
/** Under water: hardly more than pressure, and now and then something that rises. */
export function water(d: Dsp): Wave { const s = 6.5, x = d.high(d.low(d.pink(s), 340), 60); d.peak(x, .7); d.gain(x, t => .8 + .2 * Math.sin(t * Math.PI * 4 / s)); d.add(x, d.low(d.bubbles(s, () => 6, 190, 700, .09), 1100), .8); return d.loop(x, .6) }
/** It runs off, and the air is there again. */
export function back(d: Dsp): Wave { const s = .8, x = d.band(d.pink(s), path([0, 260], [.3, 2400], [s, 3800]), .6); d.gain(x, swell([0, 0], [.24, 1], [.4, .5], [s, 0])); d.add(x, d.gain(d.bubbles(s, t => 70 * Math.exp(-t * 4), 500, 2400, .04), swell([0, 0], [.1, 1], [s, 0])), .3); return d.seal(x, .004, .15) }
