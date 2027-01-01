import { path, type Curve, type Dsp, type Wave } from '../../dsp.ts'

export interface Throat {
  sec: number
  pitch: Curve
  loud: Curve
  rough: number
  breath: number
  wet: number
  push: number
  mouth: [t: number, f1: number, f2: number, f3: number][]
  size: number
}

export const SIZE = [0.86, 1.02, 0.93, 1.12, 0.8, 1.06, 0.97, 1.18]

export function voice(d: Dsp, v: Throat): Wave {
  const f = (k: 1 | 2 | 3) => path(...v.mouth.map(m => [m[0] * v.sec, m[k] * v.size] as [number, number]))

  const cords = d.pulses(v.sec, v.pitch, v.rough),
    second = d.pulses(
      v.sec,
      t => (typeof v.pitch === 'number' ? v.pitch : v.pitch(t)) * 0.507,
      Math.min(1, v.rough * 1.3),
    ),
    air = d.high(d.white(v.sec), 500)
  let flow = 0
  for (let i = 0; i < air.length; i++) {
    flow = Math.max(flow * 0.997, Math.min(1, Math.abs(cords[i]) * 2))
    air[i] *= 0.3 + flow * 0.7
  }
  const src = d.mix([cords, 1 - v.breath * 0.6], [second, 0.55 * v.rough], [air, v.breath * 0.5])
  const wide = (x: Wave, c: Curve, q: number) => d.band(x, c, q)
  const out = d.mix(
    [wide(src.slice(), f(1), 4.2), 1],
    [wide(src.slice(), f(2), 6), 0.62],
    [wide(src.slice(), f(3), 7), 0.36],
    [wide(src.slice(), t => f(3)(t) * 1.38, 7), 0.16],
    [d.low(src.slice(), 260 * v.size), 0.42],
  )

  if (v.wet > 0) {
    const shut = d.buf(v.sec)
    let g = 1,
      to = 1,
      left = 0
    for (let i = 0; i < shut.length; i++) {
      if (left-- <= 0) {
        to = d.r() < 0.5 ? 1 : 1 - v.wet * d.rand(0.35, 1)
        left = d.rate / d.rand(16, 52)
      }
      g += (to - g) * 0.0032
      shut[i] = g
    }
    const dull = d.low(out.slice(), 520)
    for (let i = 0; i < out.length; i++) out[i] = out[i] * shut[i] + dull[i] * (1 - shut[i]) * 0.8
    const b = d.bubbles(
      v.sec,
      t => 50 + 110 * v.wet * (typeof v.loud === 'number' ? v.loud : v.loud(t)),
      260,
      1900,
      0.16,
    )
    d.peak(out)
    d.add(out, d.peak(b), 0.2 * v.wet)
  }
  d.gain(d.peak(out), v.loud)
  d.drive(out, v.push, 0.1)
  return d.high(out, 70)
}
