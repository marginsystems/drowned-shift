import type { Wounds } from '../wounds.ts'

export interface Shown {
  body: number
  wq: Float32Array
  wp: Float32Array
  pq: Float32Array
  pp: Float32Array
  size: number
  gone: Float32Array
  stump?: Float32Array
  cutBone?: number
  cutFrom?: number
  wounds: Wounds
  fade: number
  seed: number
  wet: number
  moon: number
  outfit: number
  gaze?: Float32Array
  face?: { was: Float32Array; now: Float32Array }
  swings?: { pq: Float32Array; wq: Float32Array }
}
