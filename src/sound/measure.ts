// How loud a sound is to an ear, and how high it really peaks. The mix is set in these numbers, not by hand: see cues.ts.
import type { Wave } from './dsp.ts'

function biquad(x: Float32Array, b0: number, b1: number, b2: number, a1: number, a2: number): Wave {
  const y = new Float32Array(x.length)
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = x[i],
      w = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = v
    y2 = y1
    y1 = w
    y[i] = w
  }
  return y
}
/** The K weighting of ITU-R BS.1770 for any sample rate: a head, and an ear that is dull below 100 Hz. */
export function weigh(x: Float32Array, rate: number): Wave {
  let K = Math.tan((Math.PI * 1681.974450955533) / rate)
  const Q1 = 0.7071752369554196,
    V = Math.pow(10, 3.999843853973347 / 20),
    Vb = Math.pow(V, 0.4996667741545416),
    d = 1 + K / Q1 + K * K
  const y = biquad(
    x,
    (V + (Vb * K) / Q1 + K * K) / d,
    (2 * (K * K - V)) / d,
    (V - (Vb * K) / Q1 + K * K) / d,
    (2 * (K * K - 1)) / d,
    (1 - K / Q1 + K * K) / d,
  )
  K = Math.tan((Math.PI * 38.13547087602444) / rate)
  const Q2 = 0.5003270373238773,
    e = 1 + K / Q2 + K * K
  return biquad(y, 1, -2, 1, (2 * (K * K - 1)) / e, (1 - K / Q2 + K * K) / e)
}
/**
 * The loudest `window` seconds, in LUFS. A short window, because most sounds here are over before the usual 400 ms.
 * What is shorter still counts as if silence followed, on purpose: an ear sums over about 200 ms, so a click of 20 ms is
 * fainter than a tone of the same strength, and the levels in cues.ts are set for that.
 */
export function loudest(channels: readonly Float32Array[], rate: number, window = 0.2): number {
  const n = Math.round(window * rate),
    hop = Math.round(n / 8),
    len = channels[0].length,
    sums = new Float64Array(Math.ceil(len / hop) + 1)
  for (const c of channels) {
    const w = weigh(c, rate)
    for (let i = 0; i < len; i++) sums[(i / hop) | 0] += w[i] * w[i]
  }
  let best = 0
  for (let i = 0; i < sums.length; i++) {
    let s = 0
    for (let k = 0; k < 8 && i + k < sums.length; k++) s += sums[i + k]
    best = Math.max(best, s)
  }
  return best > 0 ? -0.691 + 10 * Math.log10(best / n) : -120
}
/** The whole of it, in LUFS, without the gate. */
export function average(channels: readonly Float32Array[], rate: number): number {
  let s = 0
  for (const c of channels) {
    const w = weigh(c, rate)
    for (let i = 0; i < w.length; i++) s += w[i] * w[i]
  }
  return s > 0 ? -0.691 + 10 * Math.log10(s / channels[0].length) : -120
}
const TAPS = 32,
  PHASES = 4
const table = Array.from({ length: PHASES }, (_, p) => {
  const h = new Float64Array(TAPS)
  let sum = 0
  for (let i = 0; i < TAPS; i++) {
    const x = i - TAPS / 2 + 1 - p / PHASES,
      w = 0.5 + 0.5 * Math.cos((Math.PI * x) / (TAPS / 2))
    h[i] = (Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w
    sum += h[i]
  }
  for (let i = 0; i < TAPS; i++) h[i] /= sum
  return h
})
/** What a converter makes of it between the samples, in dB (4 times oversampled). Skips stretches that cannot matter. */
export function truePeak(x: Float32Array): number {
  let m = 0
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]))
  const near = m * 0.6
  let best = m
  for (let i = 0; i < x.length; i++) {
    if (Math.abs(x[i]) < near) continue
    for (let p = 1; p < PHASES; p++)
      for (const o of [i, i - 1]) {
        let s = 0
        const h = table[p]
        for (let k = 0; k < TAPS; k++) {
          const j = o + k - TAPS / 2 + 1
          if (j >= 0 && j < x.length) s += x[j] * h[k]
        }
        best = Math.max(best, Math.abs(s))
      }
  }
  return best > 0 ? 20 * Math.log10(best) : -240
}
