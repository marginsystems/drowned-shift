// Reads the round shapes that tools/stations/sculpt.py and rubber.ts make: gloved hands, bare ones, who else came up in the crate, and the gloves and boots on the lockers.
import * as THREE from 'three'
import type { Geo } from './build.ts'
import { KIND } from './materials.ts'

/**
 * Hands are right hands, but palm, hold and hug are left ones. hold goes round a tin, hug round the widest. Each lies along +z with its thumb to +y and its elbow behind it.
 * claw and reach are bare left hands from outside: shut over an edge that runs along x at y 0, and still open. forearm goes on
 * from the wrist of both, which is at WRIST, along -z.
 */
export type ShapeName =
  | 'grip'
  | 'palm'
  | 'hold'
  | 'hug'
  | 'pinch'
  | 'drowned'
  | 'claw'
  | 'reach'
  | 'forearm'
  | 'glove-left'
  | 'glove-right'
  | 'boot'
export const WRIST = [0.002, 0.004, -0.112] as const
/** The player's own hands: rubber and oilskin. */
const GLOVED: readonly ShapeName[] = ['grip', 'palm', 'hold', 'hug', 'pinch']
/** What stands on the lockers. Its uv is where a point lies in it. */
const RUBBER: readonly ShapeName[] = ['glove-left', 'glove-right', 'boot']
export type Shapes = Map<ShapeName, Geo & { k: number[] }>

export function readShapes(file: ArrayBuffer): Shapes {
  const size = new DataView(file).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as {
      scale: number
      shapes: { name: ShapeName; points: number; corners: number }[]
    }
  const out: Shapes = new Map(),
    c = new THREE.Color()
  let at = 4 + size
  const take = <T extends ArrayLike<number> & { byteLength: number }>(
    Kind: new (b: ArrayBuffer, at: number, n: number) => T,
    n: number,
  ) => {
    const a = new Kind(file, at, n)
    at += Math.ceil(a.byteLength / 4) * 4
    return a
  }
  for (const s of head.shapes) {
    const p = take(Int16Array, s.points * 3),
      n = take(Int8Array, s.points * 3),
      rgba = take(Uint8Array, s.points * 4),
      i = take(Uint16Array, s.corners),
      tint: number[] = []
    for (let j = 0; j < rgba.length; j += 4) {
      c.setRGB(rgba[j] / 255, rgba[j + 1] / 255, rgba[j + 2] / 255, THREE.SRGBColorSpace)
      tint.push(c.r, c.g, c.b, rgba[j + 3] / 255)
    }
    const at = Array.from(p, x => x * head.scale),
      rubber = RUBBER.includes(s.name)
    out.set(s.name, {
      p: at,
      n: Array.from(n, x => x / 127),
      uv: Array.from({ length: s.points * 2 }, (_, j) => (rubber ? at[(j >> 1) * 3 + (j % 2)] : 0)),
      i: Array.from(i),
      c: tint,
      k: new Array<number>(s.points).fill(GLOVED.includes(s.name) ? KIND.glove : rubber ? KIND.rubber : KIND.plain),
    })
  }
  return out
}
