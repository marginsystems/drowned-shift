// The pictures of particles and marks, worked out here point by point: two sheets of 4 x 4, nothing to download.
import * as THREE from 'three'

export const TILES = 4
export const TILE = {
  glow: 0,
  streak: 1,
  puff: 2,
  puffB: 3,
  wisp: 4,
  chip: 5,
  blood: 6,
  splinter: 7,
  drop: 8,
  flash: 9,
  flashB: 10,
  ring: 11,
  mist: 12,
  shard: 13,
  clot: 14,
  ember: 15,
} as const
export const MARK = {
  hole: 0,
  holeB: 1,
  dent: 2,
  torn: 3,
  frost: 4,
  crack: 5,
  brick: 6,
  burn: 7,
  blood: 8,
  bloodB: 9,
  bloodC: 10,
  bloodD: 11,
  run: 12,
  puddle: 13,
  spray: 14,
  smear: 15,
} as const

const N = 128
type Dot = [r: number, g: number, b: number, a: number]
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Smooth noise, the same on every computer. */
function hash(x: number, y: number, s: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
function noise(x: number, y: number, s: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g)
  return (
    (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) +
    (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v
  )
}
function cloud(x: number, y: number, s: number, turns = 4) {
  let a = 0.5,
    sum = 0,
    all = 0
  for (let i = 0; i < turns; i++) {
    sum += noise(x, y, s + i) * a
    all += a
    a *= 0.5
    x *= 2.1
    y *= 2.1
  }
  return sum / all
}
/** Distance to the edge of a crooked polygon, below zero inside. */
function shard(x: number, y: number, s: number, sides: number, k = 0.72) {
  let d = -9
  for (let i = 0; i < sides; i++) {
    const a = ((i + hash(i, 1, s) * 0.7) / sides) * Math.PI * 2
    d = Math.max(d, x * Math.cos(a) + y * Math.sin(a) - k * (0.45 + 0.55 * hash(i, 2, s)))
  }
  return d
}

/** fine: the cover is kept as its root, or the faint edge of a glow ends in a visible ring where eight bits run out. */
function sheet(tiles: ((x: number, y: number) => Dot)[], fine: boolean): THREE.DataTexture {
  const W = N * TILES,
    data = new Uint8Array(W * W * 4)
  tiles.forEach((dot, t) => {
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = ((i + 0.5) / N) * 2 - 1,
          y = ((j + 0.5) / N) * 2 - 1,
          [r, g, b, a] = dot(x, y),
          edge = ease(1, 0.93, Math.max(Math.abs(x), Math.abs(y)))
        const o = ((Math.floor(t / TILES) * N + j) * W + (t % TILES) * N + i) * 4
        data[o] = clamp(r) * 255
        data[o + 1] = clamp(g) * 255
        data[o + 2] = clamp(b) * 255
        data[o + 3] = (fine ? Math.sqrt(clamp(a) * edge) : clamp(a) * edge) * 255
      }
  })
  const t = new THREE.DataTexture(data, W, W)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}
const white = (a: number, k = 1): Dot => [k, k, k, a]

export function particleSheet() {
  const puff =
    (s: number, thin: number) =>
    (x: number, y: number): Dot => {
      const r = Math.hypot(x, y),
        n = cloud(x * 2.1 + 9, y * 2.1 + 9, s),
        a = ease(1, 0.15, r + (n - 0.5) * 0.9) * ease(thin, 0.85, n + 0.6 * (1 - r)) * ease(0.98, 0.5, r) // round at its rim, or a thick one is a square
      return white(a * 0.9, 0.56 + 0.44 * clamp(y * 0.6 + n * 1.5 - 0.25)) // lighter on top and where it is thick
    }
  const chip =
    (s: number, sides: number) =>
    (x: number, y: number): Dot =>
      white(ease(0.03, -0.03, shard(x, y, s, sides)), 0.55 + 0.45 * noise(x * 4 + 5, y * 4 + 5, s))
  /** Burning gas that tears itself out of a barrel: a hot middle and ragged tongues, none as long as the next. */
  const flash =
    (s: number, arms: number) =>
    (x: number, y: number): Dot => {
      const r = Math.hypot(x, y),
        a = Math.atan2(y, x) + (cloud(x * 3 + 7, y * 3 + 7, s + 5) - 0.5) * 1.1,
        part = (a / (Math.PI * 2) + 1) * arms,
        i = Math.floor(part),
        f = part - i,
        n = hash(i % arms, 3, s)
      // How far the tongue goes that way: a point in its middle, a gap between two of them.
      const long = 0.2 + (0.35 + 0.45 * n) * Math.pow(1 - Math.abs(f - 0.5) * 2, 0.9 + n),
        body = ease(long, long * 0.2, r),
        torn = 0.55 + 0.75 * (cloud(x * 6 + 3, y * 6 + 3, s) - 0.25)
      return white(Math.exp(-r * r * 38) + body * torn * 0.62 + Math.exp(-r * 4.6) * 0.16)
    }
  return sheet(
    [
      (x, y) => {
        const r = Math.hypot(x, y)
        return white(Math.pow(clamp(1 - r * r), 3) * Math.pow(clamp(1 - r), 0.6))
      },
      (x, y) => white(Math.exp(-x * x * 14) * ease(1, 0.4, Math.abs(y)) * (0.55 + 0.45 * ease(-1, 1, y))),
      puff(11, 0.36),
      puff(23, 0.3),
      (x, y) => {
        const n = cloud(x * 3 + 3, y * 1.3 + 8, 37),
          r = Math.hypot(x, y * 0.9)
        return white(ease(1, 0.1, r) * ease(0.42, 0.78, n) * 0.8)
      },
      chip(3, 5),
      // A drop of blood in flight: round in front, drawn out behind, uneven, and dark at its rim. Its wet shine goes into green and blue alone, see particles.ts.
      (x, y) => {
        const n = cloud(x * 2.4 + 5, y * 2.6 + 5, 63) - 0.5,
          wide =
            y > 0.3
              ? 0.66 * Math.sqrt(Math.max(0, 1 - ((y - 0.3) / 0.62) ** 2))
              : 0.66 * Math.pow(clamp((y + 0.98) / 1.28), 1.9),
          d = Math.abs(x + n * 0.55) - wide * (1 + n * 1.3)
        const shade = 0.42 + 0.3 * ease(0, -0.5, d),
          shine = 0.28 * ease(0.15, 0.03, Math.hypot((x + 0.2) * 1.4, (y - 0.42) * 0.7))
        return [shade, shade + shine, shade + shine, ease(0.04, -0.05, d)]
      },
      (x, y) =>
        white(
          ease(0.05, -0.02, Math.abs(x + 0.1 * Math.sin(y * 3)) - 0.16 * (1 - Math.abs(y) * 0.8)) *
            ease(0.98, 0.8, Math.abs(y)),
          0.6 + 0.4 * noise(x * 14, y * 1.5 + 3, 5),
        ),
      // A drop of water: one looks through it, and what light there is gathers low at its rim and in one small spot.
      (x, y) => {
        const n = cloud(x * 1.8 + 3, y * 1.8 + 3, 29) - 0.5,
          r = Math.hypot(x, y) * (1 + n * 0.5),
          low = ease(0.35, 0.85, r) * (0.3 + 0.7 * ease(0.4, -0.7, y)),
          spot = ease(0.2, 0.04, Math.hypot(x + 0.3, y - 0.34))
        return [0.8, 0.8 + 0.2 * spot, 0.8 + 0.2 * spot, ease(0.92, 0.74, r) * clamp(0.1 + 0.75 * low + spot)]
      },
      flash(1, 7),
      flash(4, 9),
      (x, y) => {
        const r = Math.hypot(x, y)
        return white(
          Math.exp(-Math.pow((r - 0.78) * 11, 2)) * (0.6 + 0.4 * noise(x * 5 + 6, y * 5 + 6, 2)) +
            Math.exp(-Math.pow((r - 0.5) * 14, 2)) * 0.35,
        )
      },
      // Mist is not smoke: a thin veil, and in it drops too small to be flown one by one.
      (x, y) => {
        const r = Math.hypot(x, y),
          n = cloud(x * 2.4 + 9, y * 2.4 + 9, 51),
          veil = ease(1, 0.1, r + (n - 0.5) * 1.1) * ease(0.3, 0.8, n) * 0.4
        let dots = 0
        for (const k of [7, 13]) {
          const i = Math.floor(x * k),
            j = Math.floor(y * k),
            u = x * k - i - 0.25 - 0.5 * hash(i, j, 7 + k),
            v = y * k - j - 0.25 - 0.5 * hash(i, j, 8 + k)
          dots = Math.max(
            dots,
            ease(0.04 + 0.26 * hash(i, j, 9 + k), 0.02, Math.hypot(u, v)) *
              (hash(i, j, 10 + k) > 0.45 + 0.5 * r ? 1 : 0),
          )
        }
        return white(clamp(veil + dots * 0.9 * ease(1, 0.75, r)))
      },
      chip(17, 3),
      (x, y) => {
        const r = Math.hypot(x, y),
          n = cloud(x * 3 + 4, y * 3 + 4, 71)
        return white(ease(0.55, 0.42, r + (n - 0.5) * 0.9), 0.5 + 0.5 * n)
      },
      (x, y) => {
        const n = cloud(x * 2.6 + 2, y * 1.9 + 2, 91)
        return white(ease(0.95, 0.05, Math.hypot(x, y) + (n - 0.5) * 0.7) * ease(0.18, 0.8, n))
      },
    ],
    true,
  )
}

/** What a mark does to the light of the wall under it: half is "nothing", below is darker, above is brighter. */
export function markSheet() {
  const times = (k: number, a = 1): Dot => [k / 2, k / 2, k / 2, a]
  const hole =
    (s: number, core: number, chipped: number, bright: number) =>
    (x: number, y: number): Dot => {
      const r = Math.hypot(x, y),
        a = Math.atan2(y, x),
        n = cloud(x * 3 + 5, y * 3 + 5, s),
        rim = chipped * (0.7 + 0.6 * noise(a * 1.6 + 20, 1, s))
      if (r < core * (0.8 + n * 0.4)) return times(0.06)
      if (r < rim) return times(0.45 + (bright - 0.45) * ease(core, rim, r) * (0.6 + 0.8 * n), 0.95)
      return times(0.55 + 0.35 * n, ease(rim + 0.42, rim, r + (n - 0.5) * 0.3) * 0.55) // dust and soot around it
    }
  const crack =
    (s: number, arms: number, k: number, powder = 0.3) =>
    (x: number, y: number): Dot => {
      const r = Math.hypot(x, y)
      let v = ease(0.13, 0.05, r)
      for (let i = 0; i < arms; i++) {
        const a = ((i + hash(i, 5, s) * 0.8) / arms) * Math.PI * 2,
          along = x * Math.cos(a) + y * Math.sin(a),
          off = -x * Math.sin(a) + y * Math.cos(a) + (noise(along * 5 + 4, i, s) - 0.5) * 0.2 * along,
          long = 0.45 + 0.5 * hash(i, 6, s)
        if (along > 0) v = Math.max(v, ease(0.022, 0.004, Math.abs(off)) * ease(long, long * 0.6, along))
      }
      return times(k, Math.max(v, ease(0.5, 0, r) * powder))
    }
  // Drops around a wet middle, further out ones smaller and pulled outwards.
  const splat =
    (s: number, heart: number, drops: number) =>
    (x: number, y: number): Dot => {
      const n = cloud(x * 3.4 + 6, y * 3.4 + 6, s)
      let v = ease(heart + 0.05, heart - 0.05, Math.hypot(x, y) + (n - 0.5) * 0.55)
      for (let i = 0; i < drops; i++) {
        const a = hash(i, 1, s) * 6.283,
          d = heart * 0.7 + hash(i, 2, s) * (0.86 - heart * 0.7),
          size = 0.015 + 0.075 * hash(i, 3, s) * (1.15 - d),
          along = (x * Math.cos(a) + y * Math.sin(a) - d) / 1.9,
          off = -x * Math.sin(a) + y * Math.cos(a)
        v = Math.max(v, ease(size + 0.014, size - 0.01, Math.hypot(along, off)))
      }
      return times(1 - 0.5 * v * ease(0.35, 0.7, n), v * 0.96)
    }
  return sheet(
    [
      hole(3, 0.12, 0.36, 1.85),
      hole(14, 0.15, 0.4, 1.7),
      (x, y) => {
        const r = Math.hypot(x, y),
          n = noise(x * 9 + 9, y * 9 + 9, 4)
        return r < 0.16
          ? times(0.12)
          : r < 0.3
            ? times(2 * (0.75 + 0.25 * n), 0.9)
            : times(0.6, ease(0.62, 0.3, r + n * 0.15) * 0.5)
      },
      (x, y) => {
        const n = noise(x * 16 + 20, y * 2 + 5, 6),
          r = Math.hypot(x * (1.5 - 0.3 * n), y * 0.8)
        return r < 0.13 ? times(0.05) : times(0.4 + 1.2 * n, ease(0.36 + n * 0.2, 0.2, r))
      },
      crack(5, 9, 1.75, 0.8),
      crack(9, 11, 1.6),
      hole(27, 0.13, 0.46, 1.8),
      (x, y) => {
        const r = Math.hypot(x, y),
          n = cloud(x * 2.5 + 5, y * 2.5 + 5, 33)
        return times(0.12 + 0.4 * n, ease(0.98, 0.15, r + (n - 0.5) * 0.6) * 0.95)
      },
      splat(2, 0.3, 34),
      splat(7, 0.22, 46),
      splat(12, 0.4, 28),
      splat(19, 0.12, 60),
      (x, y) => {
        let v = 0
        for (let i = 0; i < 6; i++) {
          const at = -0.7 + i * 0.28 + 0.1 * hash(i, 1, 8),
            low = 0.9 - 1.7 * hash(i, 2, 8),
            w = 0.03 + 0.03 * hash(i, 3, 8)
          v = Math.max(
            v,
            ease(w, w * 0.4, Math.abs(x - at - 0.03 * noise(y * 3 + 4, i, 8))) *
              ease(low - 0.06, low, y) *
              ease(0.95, 0.7, y),
            ease(w * 1.5, w, Math.hypot(x - at, y - low)),
          )
        }
        return times(0.9, v * 0.9)
      },
      (x, y) => {
        const n = cloud(x * 1.8 + 5, y * 1.8 + 5, 44)
        return times(1, ease(0.75, 0.6, Math.hypot(x, y) + (n - 0.5) * 0.7))
      },
      splat(31, 0.03, 90),
      (x, y) => {
        const n = cloud(x * 9 + 9, y * 1.2 + 9, 61)
        return times(
          1,
          ease(0.62, 0.3, Math.abs(x) + (n - 0.5) * 0.5) * ease(1, 0.55, Math.abs(y)) * ease(0.3, 0.62, n),
        )
      },
    ],
    false,
  )
}
