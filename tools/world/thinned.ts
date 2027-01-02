import { readFileSync } from 'node:fs'
import { MeshoptSimplifier as M, type Flags } from 'meshoptimizer/meshopt_simplifier.module.js'

const COUNTS = { n: 0.08, t: 1.6, a: 6.4, b: 6.4, c: 6.4, lm: 40, uv: 0.4 }
await M.ready
M.useExperimentalFeatures = true

export interface Room {
  name: string
  props: boolean
  vertices: number
  triangles: number
  short: boolean
  index: number
  p: number
  n: number
  d: number
  t: number
  a: number
  b: number
  c: number
  lm: number
  uv: number
  wide: number[]
}
interface Probes {
  width: number
  height: number
  depth: number
  moon: number
  lamps: number
}
export interface Rooms {
  raw: Buffer
  file: ArrayBuffer
  info: { meshes: Room[]; probes: Probes }
  base: number
}
type Kind = [from: ArrayLike<number>, step: number, count: number, unit: (c: number) => number, counts: number]

export function openRooms(path = 'public/world/cannery.bin'): Rooms {
  const raw = readFileSync(path),
    file = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
    head = new Uint32Array(file, 0, 1)[0],
    info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, head))) as Rooms['info']
  return { raw, file, info, base: 4 + head }
}

export const triangles = (m: Room, file: ArrayBuffer, base: number): Uint32Array =>
  m.short
    ? Uint32Array.from(new Uint16Array(file.slice(base + m.index, base + m.index + m.triangles * 6)))
    : new Uint32Array(file.slice(base + m.index, base + m.index + m.triangles * 12))

export function spans(places: Float32Array): { low: number[]; wide: number[] } {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  places.forEach((v, i) => {
    low[i % 3] = Math.min(low[i % 3], v)
    high[i % 3] = Math.max(high[i % 3], v)
  })
  return { low, wide: high.map((v, k) => v - low[k]) }
}

export function pieces(list: Uint32Array, places: Float32Array): Uint32Array {
  const first = new Map<string, number>(),
    up = Uint32Array.from({ length: places.length / 3 }, (_, i) => {
      const key = places.subarray(i * 3, i * 3 + 3).join()
      if (!first.has(key)) first.set(key, i)
      return first.get(key)!
    })
  const top = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]]
    return i
  }
  for (let i = 0; i < list.length; i += 3) {
    up[top(list[i + 1])] = top(list[i])
    up[top(list[i + 2])] = top(list[i])
  }
  const count = new Uint32Array(up.length)
  for (let i = 0; i < list.length; i += 3) count[top(list[i])]++
  return Uint32Array.from({ length: list.length / 3 }, (_, i) => count[top(list[i * 3])])
}

interface Measure {
  far: number
  loose?: boolean
  small?: number
}
export function thinned(m: Room, file: ArrayBuffer, base: number, { far, loose, small = 0 }: Measure): Uint32Array {
  const places = new Float32Array(file.slice(base + m.p, base + m.p + m.vertices * 12)),
    list = triangles(m, file, base)
  const across = Math.max(...spans(places).wide)
  const bytes = <T>(Kind: { new (from: ArrayBuffer): T; BYTES_PER_ELEMENT: number }, o: number, n: number) =>
      new Kind(file.slice(base + o, base + o + n * m.vertices * Kind.BYTES_PER_ELEMENT)),
    n = bytes(Int8Array, m.n, 4),
    data = bytes(Uint8Array, m.d, 4),
    lm = bytes(Uint16Array, m.lm, 2),
    uv = bytes(Uint16Array, m.uv, 2)
  const kinds: Kind[] = [
    [n, 4, 3, () => 1 / 127, COUNTS.n],
    ...(['t', 'a', 'b', 'c'] as const).map((k): Kind => [bytes(Uint8Array, m[k], 4), 4, 4, () => 1 / 255, COUNTS[k]]),
    [lm, 2, 2, () => 1 / 65535, COUNTS.lm],
    [uv, 2, 2, c => m.wide[c] / 65535, COUNTS.uv],
  ]
  const each = kinds.reduce((sum, k) => sum + k[2], 0),
    more = new Float32Array(each * m.vertices),
    weights: number[] = []
  let o = 0
  for (const [from, step, count, unit, counts] of kinds)
    for (let c = 0; c < count; c++, o++) {
      weights.push(counts / across)
      for (let i = 0; i < m.vertices; i++) more[i * each + o] = from[i * step + c] * unit(c)
    }
  const stay: number[] = [],
    thin: number[] = [],
    parts = small ? pieces(list, places) : null,
    glows = (i: number) => data[list[i] * 4 + 3] || data[list[i + 1] * 4 + 3] || data[list[i + 2] * 4 + 3]
  for (let i = 0; i < list.length; i += 3)
    (glows(i) || (parts && parts[i / 3] <= small) ? stay : thin).push(list[i], list[i + 1], list[i + 2])
  const how: Flags[] = loose ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute'],
    [some] = M.simplifyWithAttributes(Uint32Array.from(thin), places, 3, more, each, weights, null, 0, far, how),
    less = new Uint32Array(some.length + stay.length)
  less.set(some)
  less.set(stay, some.length)
  return less
}
