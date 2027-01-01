import type { Vector3 } from 'three'
import type { Input } from '../../../src/contract.ts'

export interface Play {
  move: { x: number; z: number }
  sprint: boolean
  use: boolean
  lookAt: Vector3 | null
}

export const atRest = (): Play => ({ move: { x: 0, z: 0 }, sprint: false, use: false, lookAt: null })

export interface Hands extends Input {
  lift(): void
}

export function createHands(play: Play): Hands {
  let used = false
  return {
    move: { x: 0, y: 0 },
    takeLook: () => ({ yaw: 0, pitch: 0 }),
    held: action => action === 'use' && play.use,
    pressed(action) {
      if (action !== 'use' || !play.use || used) return false
      return (used = true)
    },
    device: 'mouse',
    touch: { move() {}, look() {}, press() {} },
    lift() {
      used = false
    },
  }
}
