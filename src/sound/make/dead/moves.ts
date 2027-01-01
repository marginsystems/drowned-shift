import { deal, glide, path, swell, type Dsp, type Wave } from '../../dsp.ts'
import { palm, squelch } from '../flesh.ts'
import { splash } from '../splash.ts'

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

  d.add(
    x,
    d.gain(d.bubbles(0.5, 26, 700, 3400, 0.1), t => Math.exp(-t * 4)),
    0.16,
    0.06,
  )
  return d.seal(x, 0.0008, 0.05)
}

export function drag(d: Dsp, x: Wave, when: number, sec: number, level: number): void {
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

export function swing(d: Dsp): Wave {
  const s = d.rand(0.24, 0.34),
    x = d.band(d.pink(s), path([0, 260], [s * 0.6, 1250], [s, 420]), 1.1)
  d.gain(x, swell([0, 0], [s * 0.58, 1], [s, 0]))
  return d.seal(d.mix([x, 1.5], [d.gain(d.bubbles(s, 50, 900, 3500), 0.7), 0.15]), 0.004, 0.03)
}
