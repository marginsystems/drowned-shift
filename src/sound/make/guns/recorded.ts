import { glide, type Dsp, type Wave } from '../../dsp.ts'
import { cut, TAPE_RATE } from '../../tape.ts'

export const REAL: Record<string, [name: string, pitch: number, breath: number | null]> = {
  sidearm: ['sidearm', 0.82, 0.15],
  pump: ['pump', 0.79, 0.15],
  carbine: ['carbine', 1.1, 0.62],
  smg: ['smg', 1, 0.12],
  lever: ['lever', 1.02, 0.2],
  lmg: ['lmg', 0.92, 0.12],
  flare: ['pump', 0.7, null],
}

const METAL: Record<string, [pitch: number, blow: number, weight: number, top: number]> = {
  sidearm: [1.03, 205, 0.4, 12000],
  pump: [0.86, 118, 0.85, 8500],
  carbine: [1, 168, 0.55, 11000],
  smg: [0.9, 236, 0.45, 5600],
  lever: [0.97, 150, 0.6, 9800],
  lmg: [0.74, 92, 1.1, 6800],
  harpoon: [0.7, 104, 1, 6000],
  flare: [0.62, 176, 0.7, 5200],
}

interface Played {
  x: Wave
  at: number
}

export function played(d: Dsp, name: string, i: number, pitch: number): Played | null {
  const c = cut(name, i)
  if (!c) return null
  const { x } = c,
    step = (pitch * TAPE_RATE) / d.rate,
    n = x.length,
    y: Wave = new Float32Array(Math.floor((n - 3) / step))
  for (let k = 0; k < y.length; k++) {
    const p = k * step,
      j = p | 0,
      u = p - j,
      a = j ? x[j - 1] : 0,
      b = x[j],
      c = x[j + 1],
      e = x[j + 2] ?? 0
    y[k] = b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - e + u * (3 * (b - c) + e - a)))
  }
  return { x: y, at: c.at / TAPE_RATE / pitch }
}

interface Laid {
  lead?: number
  rest?: number
  weight?: number
  pitch?: number
}

export function lay(
  d: Dsp,
  out: Wave,
  id: string,
  part: string,
  i: number,
  at: number,
  level = 1,
  o: Laid = {},
): boolean {
  const [pitch, blow, weight, top] = METAL[id],
    { lead = 0.09, rest = 0.5, weight: more = 1, pitch: bend = 1 } = o,
    p = pitch * bend * d.about(1, 0.04),
    hit = played(d, `${id}.${part}`, i, p),
    low = played(d, `${id}.${part}`, i, p * 0.36)
  if (!hit || !low) return false
  const trim = (w: Played, before: number, after: number) =>
    d.gain(w.x, t =>
      t < w.at - before
        ? 0
        : t < w.at - before + 0.006
          ? (t - w.at + before) / 0.006
          : t < w.at + after
            ? 1
            : Math.max(0, 1 - (t - w.at - after) / 0.03),
    )
  const put = (w: Played, gain: number) => d.add(out, w.x, gain * level, at - w.at)
  trim(hit, lead, rest)
  d.low(hit.x, d.about(top, 0.06), 0.6)
  d.peak(hit.x)
  put(hit, 1)
  trim(low, 0.004, 0.05)
  d.low(low.x, 1100, 0.6)
  d.high(low.x, blow)
  d.peak(low.x)
  put(low, 0.34 * weight * more)
  d.add(out, d.env(d.sine(0.12, glide(blow * 1.35, blow * 0.8, 0.04)), 0.0009, 0.085), 0.5 * weight * more * level, at)
  return true
}
