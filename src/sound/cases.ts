import * as THREE from 'three'
import type { Ctx, Surface } from '../contract.ts'
import type { PlayAt } from './mixer.ts'

export type FloorOf = (surface: Surface | undefined, at: THREE.Vector3) => string

const THROWN: Record<string, readonly [cue: 'case' | 'hull', pitch: number]> = {
  sidearm: ['case', 1.06],
  smg: ['case', 1.1],
  carbine: ['case', 0.92],
  lever: ['case', 0.86],
  lmg: ['case', 0.82],
  pump: ['hull', 1],
}

const OUT = 1.9,
  HIGH = 1.55,
  PULL = 9.8,
  DEEP = 9

const DOWN = new THREE.Vector3(0, -1, 0)

export class Cases {
  private way = new THREE.Vector3()
  private at = new THREE.Vector3()
  private ctx: Ctx
  private floor: FloorOf
  private there: PlayAt

  constructor(ctx: Ctx, floor: FloorOf, there: PlayAt) {
    this.ctx = ctx
    this.floor = floor
    this.there = there
  }

  fly(id: string, from: THREE.Vector3, look: THREE.Vector3): void {
    const what = THROWN[id]
    if (!what) return
    const {
        way,
        at,
        ctx: { world, player },
      } = this,
      l = Math.hypot(look.x, look.z) || 1,
      run = player.velocity
    way.set((-look.z / l) * OUT + (run?.x ?? 0), 0, (look.x / l) * OUT + (run?.z ?? 0))
    const fast = way.length()
    at.copy(from)

    if (fast > 0.1) {
      way.multiplyScalar(1 / fast)
      const far = fast * fall(1.5),
        wall = world.ray(from, way, far + 0.1)
      at.addScaledVector(way, wall ? Math.max(0, wall.distance - 0.1) : far)
    }
    const h = world.ray(at, DOWN, DEEP)
    if (!h) return
    at.y = h.point.y
    this.there(`${what[0]}.${this.floor(h.surface, at)}`, at, 0, what[1], fall(h.distance))
  }
}

const fall = (deep: number) => (HIGH + Math.sqrt(HIGH * HIGH + 2 * PULL * deep)) / PULL
