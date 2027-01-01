// Reads the solids of the roller gate that tools/stations/gate.py makes: motor, brake, gearbox, chain wheels, drum, guides, bar and control box.
import type { Geo } from './build.ts'
import { KIND } from './materials.ts'

/**
 * Every solid lies in the axes of the game with its origin at what it turns about or is bolted to. The angle of a wheel is 0 when the middle of a gap
 * between two of its teeth is at +z, and the drum's when the first hinge of the curtain is there.
 */
export type SolidName =
  | 'sprocket-big'
  | 'sprocket-small'
  | 'link-inner'
  | 'link-outer'
  | 'drum'
  | 'cheek'
  | 'gearbox'
  | 'motor'
  | 'fan'
  | 'brake-drum'
  | 'brake-arm'
  | 'brake-coil'
  | 'brake-core'
  | 'bracket'
  | 'bar'
  | 'guide'
  | 'limit-body'
  | 'limit-lever'
  | 'box'
  | 'contactor'
  | 'contactor-bridge'
  | 'hand-box'
  | 'hand-wheel'
export type Solid = Geo & { k: number[] }
export interface Solids {
  parts: Map<SolidName, Solid>
  /** Where the origins lie that machine.json does not say, in metres. What sits in the control box is measured from the origin of the box. */
  places: Record<string, [number, number, number]>
}

interface Run {
  kind: keyof typeof KIND
  tint: [number, number, number]
  rust?: number
  rough?: number
  points: number
}
interface Head {
  places: Solids['places']
  parts: { name: SolidName; points: number; corners: number; scale: number; runs: Run[] }[]
}

export function readSolids(file: ArrayBuffer): Solids {
  const size = new DataView(file).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as Head
  const parts: Solids['parts'] = new Map()
  let at = 4 + size
  const take = <T extends ArrayLike<number> & { byteLength: number }>(
    Kind: new (b: ArrayBuffer, at: number, n: number) => T,
    n: number,
  ) => {
    const a = new Kind(file, at, n)
    at += Math.ceil(a.byteLength / 4) * 4
    return a
  }
  for (const s of head.parts) {
    const p = Array.from(take(Int16Array, s.points * 3), x => x * s.scale),
      n = Array.from(take(Int8Array, s.points * 3), x => x / 127),
      shade = take(Uint8Array, s.points),
      i = Array.from(take(Uint16Array, s.corners))
    const g: Solid = { p, n, uv: [], i, c: [], k: [] }
    let j = 0
    for (const run of s.runs) {
      // The fourth number of a colour means something else for each surface, see materials.ts.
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
        // The picture lies on it from the side that it faces most.
        if (x >= y && x >= z) g.uv.push(p[j * 3 + 2], p[j * 3 + 1])
        else if (y >= z) g.uv.push(p[j * 3], p[j * 3 + 2])
        else g.uv.push(p[j * 3], p[j * 3 + 1])
      }
    }
    parts.set(s.name, g)
  }
  return { parts, places: head.places }
}
