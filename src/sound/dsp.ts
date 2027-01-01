// The workbench every sound is made on: plain arithmetic on Float32Array, no Web Audio, so it runs in a worker, in node
// and in a test alike. One Dsp belongs to one sound: it carries the sample rate and a seeded source of chance.
export type Wave = Float32Array<ArrayBuffer>
/** A fixed value, or one that changes over the seconds of the sound. */
export type Curve = number | ((t: number) => number)
/** Frequency in Hz, level, seconds until it has faded by 60 dB. */
export type Mode = [hz: number, level: number, t60: number]
export type Rand = () => number

/** Small seeded generator (mulberry32), 0..1. Sound never touches ctx.random(), which belongs to the simulation. */
export function seeded(seed: number): Rand {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** The same name always gives the same seed. */
export function seedOf(name: string): number {
  let h = 2166136261
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619)
  return h >>> 0
}

const at = (c: Curve, t: number) => (typeof c === 'number' ? c : c(t))
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
/** -1 .. 1, dealt out evenly over n takes: by chance alone two of them would come out nearly the same. */
export const deal = (i: number, n: number) => (n < 2 ? 0 : ((i % n) / (n - 1)) * 2 - 1)
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
/** From a to b over d seconds on a scale the ear finds even, then b. */
export const glide = (a: number, b: number, d: number) => (t: number) => (t >= d ? b : a * Math.pow(b / a, t / d))
/** Straight lines between points [t, v]. */
export const path =
  (...p: [number, number][]) =>
  (t: number) => {
    if (t <= p[0][0]) return p[0][1]
    for (let i = 1; i < p.length; i++)
      if (t < p[i][0]) return lerp(p[i - 1][1], p[i][1], (t - p[i - 1][0]) / (p[i][0] - p[i - 1][0]))
    return p[p.length - 1][1]
  }
/** The same with rounded corners, for loudness and pitch of something alive. */
export const swell = (...p: [number, number][]) => {
  const f = path(...p)
  return (t: number) => (f(t - 0.02) + f(t) * 2 + f(t + 0.02)) / 4
}

export class Dsp {
  readonly rate: number
  readonly r: Rand
  constructor(rate: number, r: Rand) {
    this.rate = rate
    this.r = r
  }
  rand(a: number, b: number) {
    return a + (b - a) * this.r()
  }
  /** Even on the scale of pitch. */
  hz(a: number, b: number) {
    return a * Math.pow(b / a, this.r())
  }
  about(v: number, by: number) {
    return v * (1 + (this.r() * 2 - 1) * by)
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.r() * list.length)]
  }
  buf(sec: number): Wave {
    return new Float32Array(Math.max(1, Math.round(sec * this.rate)))
  }
  fill(sec: number, f: (t: number, i: number) => number): Wave {
    const x = this.buf(sec)
    for (let i = 0; i < x.length; i++) x[i] = f(i / this.rate, i)
    return x
  }

  // -------------------------------------------------------------- sources
  white(sec: number): Wave {
    const x = this.buf(sec),
      r = this.r
    for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1
    return x
  }
  pink(sec: number): Wave {
    const x = this.buf(sec),
      r = this.r
    let a = 0,
      b = 0,
      c = 0
    for (let i = 0; i < x.length; i++) {
      const w = r() * 2 - 1
      a = 0.99765 * a + w * 0.099046
      b = 0.963 * b + w * 0.2965164
      c = 0.57 * c + w * 1.0526913
      x[i] = (a + b + c + w * 0.1848) * 0.2
    }
    return x
  }
  brown(sec: number): Wave {
    const x = this.buf(sec),
      r = this.r
    let a = 0
    for (let i = 0; i < x.length; i++) {
      a = a * 0.998 + (r() * 2 - 1) * 0.06
      x[i] = a
    }
    return x
  }
  sine(sec: number, f: Curve, phase = 0): Wave {
    const x = this.buf(sec),
      k = (2 * Math.PI) / this.rate
    let p = phase,
      step = at(f, 0) * k
    for (let i = 0; i < x.length; i++) {
      if ((i & 7) === 0 && typeof f !== 'number') step = f(i / this.rate) * k
      x[i] = Math.sin(p)
      p += step
    }
    return x
  }
  /** Pulses that come unevenly: a throat, a stick that slips, a link of chain. rough 0 is a clean tone, 1 has lost its pitch. */
  pulses(sec: number, f: Curve, rough: number, open = 0.5): Wave {
    const x = this.buf(sec),
      n = x.length
    let i = 0,
      flip = 1
    while (i < n) {
      const t = i / this.rate,
        len = (this.rate / Math.max(5, at(f, t))) * (1 + (this.r() * 2 - 1) * rough * 0.55 + flip * rough * 0.16),
        up = len * open,
        loud = 1 - rough * 0.6 * this.r()
      flip = -flip
      for (let k = 0; k < up && i + k < n; k++) {
        const u = k / up
        x[(i + k) | 0] +=
          loud * (u < 0.7 ? 0.5 - 0.5 * Math.cos((Math.PI * u) / 0.7) : Math.cos(((Math.PI / 2) * (u - 0.7)) / 0.3))
      }
      i += Math.max(2, len) | 0
    }
    // The ear hears the change in pressure, not the pressure.
    let last = 0
    for (let k = 0; k < n; k++) {
      const v = x[k]
      x[k] = (v - last) * 6
      last = v
    }
    return x
  }
  /** The blast of a gun or a burst: pressure up in one step, down through zero, back. ms is the time to zero. */
  blast(sec: number, ms: number): Wave {
    const T = ms / 1000,
      rise = 0.00006
    return this.fill(sec, t => (t < rise ? t / rise : (1 - (t - rise) / T) * Math.exp(-(t - rise) / T)))
  }
  /** Struck metal, wood or glass: each mode rings and fades by itself. */
  modes(sec: number, list: readonly Mode[], jitter = 0): Wave {
    const x = this.buf(sec)
    for (const [f0, level, t60] of list) {
      const f = this.about(f0, jitter)
      if (f > this.rate * 0.46) continue
      const w = (2 * Math.PI * f) / this.rate,
        rr = Math.pow(0.001, 1 / (t60 * this.rate)),
        c = 2 * rr * Math.cos(w),
        d = rr * rr
      let y1 = 0,
        y2 = (-Math.sin(w) * level * this.about(1, jitter * 3)) / rr
      const n = Math.min(x.length, Math.ceil(t60 * 1.15 * this.rate))
      for (let i = 0; i < n; i++) {
        const y = c * y1 - d * y2
        y2 = y1
        y1 = y
        x[i] += y
      }
    }
    return x
  }
  /** Runs a sound through things that ring. */
  ring(src: Wave, list: readonly Mode[], jitter = 0): Wave {
    const x = new Float32Array(src.length)
    for (const [f0, level, t60] of list) {
      const f = this.about(f0, jitter)
      if (f > this.rate * 0.46) continue
      const w = (2 * Math.PI * f) / this.rate,
        rr = Math.pow(0.001, 1 / (t60 * this.rate)),
        c = 2 * rr * Math.cos(w),
        d = rr * rr,
        g = level * (1 - rr) * 2
      let y1 = 0,
        y2 = 0
      for (let i = 0; i < x.length; i++) {
        const y = src[i] * g + c * y1 - d * y2
        y2 = y1
        y1 = y
        x[i] += y
      }
    }
    return x
  }
  /** Air that closes into bubbles: each one is a very short note that rises a little. perSec is how many, small ones are common and quiet. */
  bubbles(sec: number, perSec: Curve, lo: number, hi: number, rise = 0.1): Wave {
    const x = this.buf(sec)
    let t = 0
    for (;;) {
      const rate = Math.max(0.5, at(perSec, t))
      t += -Math.log(1 - this.r() * 0.9999) / rate
      if (t >= sec) return x
      const f = this.hz(lo, hi),
        d = 26 + 0.1 * f + 0.0016 * Math.pow(f, 1.5),
        level = Math.pow(lo / f, 0.55) * (0.25 + 0.75 * this.r()) * (at(perSec, t) > 0 ? 1 : 0),
        up = rise * (this.r() < 0.3 ? 0.8 : 0.3),
        i0 = (t * this.rate) | 0,
        n = Math.min(x.length - i0, ((6.9 / d) * this.rate) | 0)
      let p = 0
      const w = (2 * Math.PI * f) / this.rate,
        fall = Math.exp(-d / this.rate)
      let a = level
      for (let i = 0; i < n; i++) {
        x[i0 + i] += Math.sin(p) * a * Math.min(1, i / 24)
        p += w * (1 + (up * d * i) / this.rate)
        a *= fall
      }
    }
  }

  // -------------------------------------------------------------- shaping, in place
  private svf(x: Wave, mode: 0 | 1 | 2 | 3, f: Curve, q: number): Wave {
    const k = 1 / q,
      top = this.rate * 0.47
    let a = 0,
      b = 0,
      a1 = 0,
      a2 = 0,
      a3 = 0
    for (let i = 0; i < x.length; i++) {
      if (i === 0 || ((i & 15) === 0 && typeof f !== 'number')) {
        const g = Math.tan((Math.PI * clamp(at(f, i / this.rate), 8, top)) / this.rate)
        a1 = 1 / (1 + g * (g + k))
        a2 = g * a1
        a3 = g * a2
      }
      const v0 = x[i],
        v3 = v0 - b,
        v1 = a1 * a + a2 * v3,
        v2 = b + a2 * a + a3 * v3
      a = 2 * v1 - a
      b = 2 * v2 - b
      x[i] = mode === 0 ? v2 : mode === 1 ? v0 - k * v1 - v2 : mode === 2 ? v1 * k : v0 - k * v1
    }
    return x
  }
  low(x: Wave, f: Curve, q = 0.707) {
    return this.svf(x, 0, f, q)
  }
  high(x: Wave, f: Curve, q = 0.707) {
    return this.svf(x, 1, f, q)
  }
  band(x: Wave, f: Curve, q = 1) {
    return this.svf(x, 2, f, q)
  }
  notch(x: Wave, f: Curve, q = 1) {
    return this.svf(x, 3, f, q)
  }
  gain(x: Wave, g: Curve): Wave {
    for (let i = 0; i < x.length; i++) x[i] *= typeof g === 'number' ? g : g(i / this.rate)
    return x
  }
  /** Up in `a` seconds, then fading by 60 dB in `d`. */
  env(x: Wave, a: number, d: number, hold = 0): Wave {
    const n = Math.max(1, a * this.rate),
      h = n + hold * this.rate,
      fall = Math.pow(0.001, 1 / (d * this.rate))
    let g = 1
    for (let i = 0; i < x.length; i++) {
      if (i < n) {
        const u = i / n
        x[i] *= u * u * (3 - 2 * u)
      } else if (i >= h) {
        x[i] *= g
        g *= fall
      }
    }
    return x
  }
  /** Louder and denser, never past 1. */
  drive(x: Wave, amount: number, lean = 0): Wave {
    const off = Math.tanh(lean)
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * amount + lean) - off
    return x
  }
  add(out: Wave, x: Wave, level = 1, when = 0): Wave {
    const o = Math.round(when * this.rate),
      n = Math.min(x.length, out.length - o)
    for (let i = Math.max(0, -o); i < n; i++) out[o + i] += x[i] * level
    return out
  }
  /** Everything to the length of the longest. */
  mix(...parts: [x: Wave, level: number, when?: number][]): Wave {
    let n = 1
    for (const [x, , t = 0] of parts) n = Math.max(n, x.length + Math.round(t * this.rate))
    const out: Wave = new Float32Array(n)
    for (const [x, level, t = 0] of parts) this.add(out, x, level, t)
    return out
  }
  peak(x: Wave, to = 1): Wave {
    let m = 0
    for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]))
    if (m > 0) {
      const g = to / m
      for (let i = 0; i < x.length; i++) x[i] *= g
    }
    return x
  }
  /** The walls nearest to it: a few early echoes, darker each time. */
  slap(x: Wave, gaps: readonly number[], level: number, dark: number, extra = 0.05): Wave {
    const out: Wave = new Float32Array(x.length + Math.ceil((Math.max(...gaps) + extra) * this.rate))
    out.set(x)
    let src = x.slice(),
      g = level
    for (const s of gaps) {
      src = this.low(src.slice(), dark)
      this.add(out, src, g, s)
      g *= level
    }
    return out
  }
  /** A loop without a seam: the end is laid over the start. */
  loop(x: Wave, over: number): Wave {
    const m = Math.round(over * this.rate),
      n = x.length - m,
      out = x.slice(0, n)
    for (let i = 0; i < m; i++) {
      const u = ((i / m) * Math.PI) / 2
      out[i] = x[i] * Math.sin(u) + x[n + i] * Math.cos(u)
    }
    return out
  }
  /** Last step of every sound that is played once: no rumble below hearing, nothing after it has faded, silent at both ends. */
  seal(x: Wave, fadeIn = 0.0004, fadeOut = 0.02): Wave {
    this.high(x, 22, 0.6)
    let m = 0
    for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]))
    let end = x.length
    const floor = m * 0.0007
    while (end > 64 && Math.abs(x[end - 1]) < floor) end--
    const out = x.slice(0, end),
      a = Math.max(2, Math.round(fadeIn * this.rate)),
      b = Math.min(end >> 1, Math.round(fadeOut * this.rate))
    for (let i = 0; i < a && i < end; i++) out[i] *= i / a
    for (let i = 0; i < b; i++) out[end - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / b)
    return out
  }
}
