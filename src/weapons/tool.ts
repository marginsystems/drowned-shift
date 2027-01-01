import type * as THREE from 'three'
import type { Motor } from '../contract.ts'
import type { Body } from '../player/index.ts'
import type { Slot } from './action.ts'
import type { Frame, Now } from './moves.ts'
import type { Model } from './assemble.ts'
import type { Gun } from './table.ts'

export interface Ask {
  pull: boolean
  held: boolean

  aim: boolean

  hard: boolean

  ready: boolean
}
export interface Tool {
  build?(root: THREE.Object3D): void
  dress?(root: THREE.Object3D): void

  take(): void
  reset(): void
  clearBlood: () => void
  step(dt: number, b: Body, ask: Ask, gun: Gun, slot: Slot): void

  move: (n: Now, f: Frame) => void

  frame(dt: number, now: number, model: Model | null): void
  readonly motor?: Motor

  readonly red?: { value: number }
}
