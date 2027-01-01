import * as THREE from 'three'
import type { Geo } from './build.ts'
import { KIND } from './kinds.ts'
import { isRecord, unpack } from './packed.ts'

const NAMES = [
  'grip',
  'palm',
  'hold',
  'hug',
  'pinch',
  'drowned',
  'claw',
  'reach',
  'forearm',
  'glove-left',
  'glove-right',
  'boot',
] as const
export type ShapeName = (typeof NAMES)[number]
export const WRIST = [0.002, 0.004, -0.112] as const

const GLOVED: readonly ShapeName[] = ['grip', 'palm', 'hold', 'hug', 'pinch']

const RUBBER: readonly ShapeName[] = ['glove-left', 'glove-right', 'boot']
export type Shapes = Map<ShapeName, Geo & { k: number[] }>

interface ShapeHead {
  name: ShapeName
  points: number
  corners: number
}
interface ShapesHead {
  scale: number
  shapes: ShapeHead[]
}

const isShape = (x: unknown): x is ShapeHead =>
  isRecord(x) && NAMES.some(name => name === x.name) && typeof x.points === 'number' && typeof x.corners === 'number'

const isShapesHead = (x: unknown): x is ShapesHead =>
  isRecord(x) && typeof x.scale === 'number' && Array.isArray(x.shapes) && x.shapes.every(isShape)

export function shapesHead(x: unknown): ShapesHead {
  if (!isShapesHead(x)) throw new Error('this is no file of shapes')
  return x
}

export function readShapes(file: ArrayBuffer): Shapes {
  const packed = unpack(file),
    head = shapesHead(packed.head),
    out: Shapes = new Map(),
    c = new THREE.Color()
  for (const s of head.shapes) {
    const p = packed.take(Int16Array, s.points * 3),
      n = packed.take(Int8Array, s.points * 3),
      rgba = packed.take(Uint8Array, s.points * 4),
      i = packed.take(Uint16Array, s.corners),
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
