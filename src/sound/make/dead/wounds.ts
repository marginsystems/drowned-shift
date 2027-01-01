import { glide, type Dsp, type Mode, type Wave } from '../../dsp.ts'
import { BONE, palm, squelch } from '../flesh.ts'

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
