import { Quaternion, type Vector3 } from 'three'

export const FINGERS = ['index', 'middle', 'ring', 'little', 'thumb'] as const
export const JOINTS = ['cup', ...FINGERS.flatMap(f => [1, 2, 3].map(i => f + i))]
export const INDEX = 1

export interface Pose {
  at: Vector3
  turn: Quaternion
  q: Float32Array
  trigger: Float32Array | null
  up?: Vector3
}

type Numbers = Float32Array | number[]

export function slerp(to: Numbers, i: number, a: Numbers, j: number, b: Numbers, k: number, t: number): void {
  Quaternion.slerpFlat(to as number[], i, a as number[], j, b as number[], k, t)
}

export function blend(
  to: Float32Array,
  a: Float32Array,
  b: Float32Array,
  t: number,
  first = 0,
  count = to.length / 4,
): void {
  for (let i = first * 4, end = i + count * 4; i < end; i += 4) slerp(to, i, a, i, b, i, t)
}
