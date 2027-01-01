import type { Geo } from './build.ts'
import { KIND } from './kinds.ts'
import { isRecord, unpack } from './packed.ts'

const NAMES = [
  'sprocket-big',
  'sprocket-small',
  'link-inner',
  'link-outer',
  'drum',
  'cheek',
  'gearbox',
  'motor',
  'fan',
  'brake-drum',
  'brake-arm',
  'brake-coil',
  'brake-core',
  'bracket',
  'bar',
  'guide',
  'limit-body',
  'limit-lever',
  'box',
  'contactor',
  'contactor-bridge',
  'hand-box',
  'hand-wheel',
] as const
export type SolidName = (typeof NAMES)[number]
export type Solid = Geo & { k: number[] }
type Triple = [number, number, number]
export interface Solids {
  parts: Map<SolidName, Solid>
  places: Record<string, Triple>
}

interface Run {
  kind: keyof typeof KIND
  tint: Triple
  rust?: number
  rough?: number
  points: number
}
interface Part {
  name: SolidName
  points: number
  corners: number
  scale: number
  runs: Run[]
}
interface Head {
  places: Solids['places']
  parts: Part[]
}

const isNumber = (x: unknown): x is number => typeof x === 'number',
  isMaybeNumber = (x: unknown): x is number | undefined => x === undefined || isNumber(x),
  isTriple = (x: unknown): x is Triple => Array.isArray(x) && x.length === 3 && x.every(isNumber),
  isRun = (x: unknown): x is Run =>
    isRecord(x) &&
    typeof x.kind === 'string' &&
    Object.hasOwn(KIND, x.kind) &&
    isTriple(x.tint) &&
    isMaybeNumber(x.rust) &&
    isMaybeNumber(x.rough) &&
    isNumber(x.points),
  isPart = (x: unknown): x is Part =>
    isRecord(x) &&
    NAMES.some(name => name === x.name) &&
    isNumber(x.points) &&
    isNumber(x.corners) &&
    isNumber(x.scale) &&
    Array.isArray(x.runs) &&
    x.runs.every(isRun),
  isHead = (x: unknown): x is Head =>
    isRecord(x) &&
    isRecord(x.places) &&
    Object.values(x.places).every(isTriple) &&
    Array.isArray(x.parts) &&
    x.parts.every(isPart)

export function readSolids(file: ArrayBuffer): Solids {
  const packed = unpack(file),
    { head } = packed,
    parts: Solids['parts'] = new Map()
  if (!isHead(head)) throw new Error('this is no file of solids')
  for (const s of head.parts) {
    const p = Array.from(packed.take(Int16Array, s.points * 3), x => x * s.scale),
      n = Array.from(packed.take(Int8Array, s.points * 3), x => x / 127),
      shade = packed.take(Uint8Array, s.points),
      i = Array.from(packed.take(Uint16Array, s.corners))
    const g: Solid = { p, n, uv: [], i, c: [], k: [] }
    let j = 0
    for (const run of s.runs) {
      const more =
        run.kind === 'paint'
          ? (run.rust ?? 0.09)
          : run.kind === 'plain'
            ? (run.rough ?? 0.8)
            : run.kind === 'rubber'
              ? (run.rough ?? 0.25)
              : 1
      for (const end = j + run.points; j < end; j++) {
        const l = shade[j] / 255,
          x = Math.abs(n[j * 3]),
          y = Math.abs(n[j * 3 + 1]),
          z = Math.abs(n[j * 3 + 2])
        g.c!.push(run.tint[0] * l, run.tint[1] * l, run.tint[2] * l, more)
        g.k.push(KIND[run.kind])

        if (x >= y && x >= z) g.uv.push(p[j * 3 + 2], p[j * 3 + 1])
        else if (y >= z) g.uv.push(p[j * 3], p[j * 3 + 2])
        else g.uv.push(p[j * 3], p[j * 3 + 1])
      }
    }
    parts.set(s.name, g)
  }
  return { parts, places: head.places }
}
