// The empty case: out of the gun to the right, and down. fx shows it and tells nobody where it lands, so this works out the same flight and asks the world what lies there.
import * as THREE from 'three'
import type { Ctx, Surface } from '../contract.ts'
import type { Place, Strip } from './mixer.ts'

/** What each gun throws out, and how high it rings: a pistol case is short, the one of a rifle long. The Gaffer and the Distress Call throw nothing. */
const THROWN: Record<string, readonly [cue: 'case' | 'hull', pitch: number]> = {
  sidearm: ['case', 1.06],
  smg: ['case', 1.1],
  carbine: ['case', 0.92],
  lever: ['case', 0.86],
  lmg: ['case', 0.82],
  pump: ['hull', 1],
}
/** How fast it goes to the side and up, in m/s, as fx throws it on the average; what pulls it down; and how far down there still is something to hear. */
const OUT = 1.9,
  HIGH = 1.55,
  PULL = 9.8,
  DEEP = 9
const DOWN = new THREE.Vector3(0, -1, 0)

export class Cases {
  private way = new THREE.Vector3()
  private at = new THREE.Vector3()
  private ctx: Ctx
  private floor: (surface: Surface | undefined, at: THREE.Vector3) => string
  private there: (name: string, at: Place, more?: number, rate?: number, delay?: number) => Strip | null
  constructor(
    ctx: Ctx,
    floor: (surface: Surface | undefined, at: THREE.Vector3) => string,
    there: (name: string, at: Place, more?: number, rate?: number, delay?: number) => Strip | null,
  ) {
    this.ctx = ctx
    this.floor = floor
    this.there = there
  }
  /** from: where it leaves the gun. look: where the gun points. */
  fly(id: string, from: THREE.Vector3, look: THREE.Vector3) {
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
    // As far as it gets in the time to a floor that is a metre and a half below, or to the wall.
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
/** Seconds until something that goes up at HIGH is so many metres below. */
const fall = (deep: number) => (HIGH + Math.sqrt(HIGH * HIGH + 2 * PULL * deep)) / PULL
