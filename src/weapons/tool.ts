// What the machete and the saw have in common: they are in a slot like a gun, but no trigger of action.ts works them.
import type * as THREE from 'three'
import type { Motor } from '../contract.ts'
import type { Body } from '../player/index.ts'
import type { Slot } from './action.ts'
import type { Frame, Now } from './moves.ts'
import type { Model } from './rig.ts'
import type { Gun } from './table.ts'

/** What the player asks for in a step. */
export interface Ask {
  /** The trigger was pulled in this step, or is held. */
  pull: boolean
  held: boolean
  /** The sights of a gun: here it is held up, for the other way to strike. */
  aim: boolean
  /** The key of the knife, whose work these do themselves. */
  hard: boolean
  /** Both hands are at it, and it is up. */
  ready: boolean
}
export interface Tool {
  /** Whatever has to be built out of the file, before it gets materials of its own, and what goes over these. */
  build?(root: THREE.Object3D): void
  dress?(root: THREE.Object3D): void
  /** It is in the hand from now on. */
  take(): void
  reset(): void
  clearBlood(): void
  step(dt: number, b: Body, ask: Ask, gun: Gun, slot: Slot): void
  /** In place of a reload: where the hands are, and it. */
  move(n: Now, f: Frame): void
  /** Before the picture. `now`: the clock of the simulation there. */
  frame(dt: number, now: number, model: Model | null): void
  readonly motor?: Motor
  /** Blood on it, 0..1. */
  readonly red?: { value: number }
}
