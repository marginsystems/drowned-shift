// The four rooms as an ear knows them. One answer to a clap for the reverb, and one long tail for guns, which are so loud
// that they wake the whole building and, on the slipway, the far side of the water.
import { type Dsp, glide, type Wave } from '../dsp.ts'

export type Room = 'floor' | 'cold' | 'boiler' | 'slip'
interface Shape {
  sec: number
  first: number[]
  top: [number, number]
  low: number
  dense: number
  ring?: [number, number, number][]
}
export const ROOMS: Record<Room, Shape> = {
  // Tiles and steel tables: bright, a flutter between hard walls.
  floor: { sec: 1.25, first: [0.011, 0.019, 0.027, 0.034, 0.046, 0.061], top: [8500, 1700], low: 140, dense: 1 },
  // Full of hanging fish and frost: it swallows everything.
  cold: { sec: 0.26, first: [0.007, 0.013, 0.021], top: [2600, 500], low: 170, dense: 0.8 },
  // Pipes, a gantry, a furnace: long, brown, and the iron answers. It rings between the notes of the horn and the music
  // (73, 87, 110, 131, 147, 220, 233 Hz), never on one: a note held for seconds would swell up in it by 20 dB.
  boiler: {
    sec: 1.95,
    first: [0.015, 0.031, 0.044, 0.068, 0.09],
    top: [3600, 500],
    low: 70,
    dense: 1,
    ring: [
      [139, 0.3, 0.8],
      [251, 0.3, 0.7],
      [391, 0.3, 0.7],
      [617, 0.2, 0.6],
    ],
  },
  // A tin roof over water and one end missing: thin, with a gap, then the sea wall.
  slip: { sec: 1.5, first: [0.024, 0.051, 0.093, 0.152], top: [5200, 900], low: 210, dense: 0.35 },
}
export const ROOM_IDS = Object.keys(ROOMS) as Room[]

export function answer(d: Dsp, room: Room): [Wave, Wave] {
  const s = ROOMS[room],
    one = (side: number) => {
      const x = d.gain(d.white(s.sec), t => s.dense * 0.5 * Math.pow(10, (-3 * t) / s.sec) * Math.min(1, t / 0.012))
      d.low(x, glide(s.top[0], s.top[1], s.sec * 0.7))
      d.high(x, s.low)
      s.first.forEach((t, i) => {
        const w = d.low(d.env(d.white(0.004), 0.0002, 0.003), s.top[0])
        d.add(x, w, 1.5 * Math.pow(0.8, i) * (d.r() < 0.5 ? -1 : 1), t * (1 + side * 0.06 * d.r()))
      })
      if (s.ring)
        d.add(
          x,
          d.modes(
            s.sec,
            s.ring.map(([f, g, t]) => [f * d.about(1, 0.02), g, t]),
            0.01,
          ),
          0.05,
        )
      const m = Math.round(0.03 * d.rate)
      for (let i = 0; i < m; i++) x[x.length - 1 - i] *= i / m
      return x
    }
  const a = one(-1),
    b = one(1)
  let e = 0
  for (let i = 0; i < a.length; i++) e += a[i] * a[i] + b[i] * b[i]
  const g = 1 / Math.sqrt(e / 2)
  d.gain(a, g)
  d.gain(b, g)
  return [a, b]
}
/** What comes back after a shot. Each room has a floor under it: the air in it is pushed once, and gives way slowly. */
export function gunTail(d: Dsp, room: Room): [Wave, Wave] {
  const push = (from: number, to: number, sec: number) =>
    d.drive(
      d.env(d.sine(sec * 1.6, glide(d.about(from, 0.05), d.about(to, 0.05), sec * 0.4)), 0.012, sec * 1.3),
      1.6,
      0.3,
    )
  const one = (side: number): Wave => {
    if (room === 'cold') {
      const x = d.buf(0.4)
      d.add(x, d.low(d.env(d.white(0.34), 0.004, 0.24), glide(1500, 260, 0.22)))
      d.add(x, push(96, 71, 0.24), 0.2)
      return x
    }
    // Twenty-four metres of tiles under a tin roof: the bright part is gone soon, the rest stands in the hall for two seconds, and the far wall gives one slap back.
    if (room === 'floor') {
      const x = d.buf(2.5)
      d.add(x, d.env(d.high(d.low(d.white(1.4), glide(5600, 900, 0.6)), 110), 0.003, 1.05), 1)
      d.add(x, d.env(d.band(d.low(d.white(2.4), glide(2100, 620, 1.4)), 520, 0.35), 0.05, 2.6), 2.1)
      d.add(x, d.env(d.low(d.white(0.35), 2600), 0.004, 0.3), 0.5, 0.142 * (1 + side * 0.05))
      d.add(x, push(104, 61, 0.62), 0.24)
      d.add(x, d.env(d.low(d.brown(1), 260), 0.02, 0.7), 0.6)
      for (let k = 0; k < 9; k++)
        d.add(
          x,
          d.env(d.band(d.white(0.03), 2400 - k * 140, 0.8), 0.0006, 0.02),
          1.4 * 0.78 ** k,
          0.021 * (k + 1) * (1 + side * 0.04),
        )
      return x
    }
    if (room === 'boiler') {
      const src = d.env(d.low(d.white(2.1), glide(2600, 260, 1.1)), 0.006, 1.8)
      const x = d.ring(
        src,
        [
          [88, 1, 0.6],
          [131, 0.9, 0.7],
          [233, 0.7, 0.6],
          [377, 0.5, 0.5],
          [905, 0.25, 0.3],
        ],
        0.02,
      )
      d.peak(x, 0.7)
      d.add(x, src, 0.8)
      d.add(
        x,
        d.modes(
          1.6,
          [
            [512, 0.3, 1.2],
            [1177, 0.2, 0.9],
            [1893, 0.12, 0.6],
          ],
          0.02,
        ),
        0.3,
        0.03,
      )
      return x
    }
    // Out over the water: the roof first, then the harbour wall, then the hill behind the town, each later and darker.
    const x = d.buf(2.9)
    d.add(x, d.env(d.high(d.low(d.white(0.5), 4600), 350), 0.002, 0.32), 0.75)
    d.add(x, push(88, 47, 0.5), 0.2)
    d.add(x, push(62, 41, 1.2), 0.1, 0.4 * (1 + side * 0.03))
    for (const [t, f, v] of [
      [0.21, 2300, 0.62],
      [0.38, 1500, 0.4],
      [0.74, 900, 0.42],
      [1.22, 560, 0.26],
    ]) {
      const w = d.low(d.white(1.3), glide(f, f * 0.45, 0.8))
      d.env(w, 0.05 + t * 0.06, 0.5 + t * 0.75)
      d.add(x, w, v, t * (1 + side * 0.035))
    }
    return x
  }
  const a = d.seal(one(-1), 0.0015, 0.1),
    b = d.seal(one(1), 0.0015, 0.1),
    n = Math.max(a.length, b.length),
    pad = (x: Wave) => {
      const y: Wave = new Float32Array(n)
      y.set(x)
      return y
    }
  return [pad(a), pad(b)]
}
