// What stands between a sound and the ear: 0 nothing, 1 a wall. Asks the world with rays, but only a few in one frame.
import * as THREE from 'three'
import type { Ctx, ZombieView } from '../contract.ts'
import { MAX_BOARDS } from '../contract.ts'
import type { Place } from './mixer.ts'

const KNOWN = 48
export class Cover {
  private readonly from = new THREE.Vector3()
  private readonly dir = new THREE.Vector3()
  private left = 0
  /** The last answers, x z and how much, for when the rays of a frame are spent. */
  private readonly known = new Float32Array(3 * KNOWN).fill(1e6)
  private next = 0
  private readonly ctx: Ctx
  constructor(ctx: Ctx) {
    this.ctx = ctx
  }
  /** At the start of a frame, with where the ear is. */
  begin(ear: Place, rays = 6) {
    this.from.set(ear.x, ear.y, ear.z)
    this.left = rays
  }
  /** was: what it was the last time, for a thing that is asked about again and again. */
  of(p: Place, state?: ZombieView['state'], was?: number): number {
    const { world, rules } = this.ctx
    let c = 0
    if (this.left <= 0) {
      if (was !== undefined) return was
      c = this.guess(p)
    }
    if (this.left > 0) {
      this.left--
      this.dir.set(p.x - this.from.x, p.y - this.from.y, p.z - this.from.z)
      const d = this.dir.length()
      if (d > 0.6) {
        const hit = world.ray(this.from, this.dir.multiplyScalar(1 / d), d - 0.3)
        if (hit) c = hit.surface === 'glass' || hit.surface === 'wood' ? 0.55 : 0.85
      }
      const k = (this.next++ % KNOWN) * 3
      this.known[k] = p.x
      this.known[k + 1] = p.z
      this.known[k + 2] = c
    }
    // Boards are not in the level: they count for one that stands behind them.
    if (c < 0.5 && (state === 'outside' || state === 'window')) {
      let best = 3.2,
        id = ''
      for (const w of world.windows) {
        const d = Math.hypot(w.position.x - p.x, w.position.z - p.z)
        if (d < best) {
          best = d
          id = w.id
        }
      }
      if (id) c = Math.max(c, (0.5 * (rules.boards.get(id) ?? 0)) / MAX_BOARDS)
    }
    return c
  }
  /** The same, never by guess: with a ray of its own when those of the frame are spent. */
  sure(p: Place, state?: ZombieView['state']) {
    this.left = Math.max(this.left, 1)
    return this.of(p, state)
  }
  /** What was true of the nearest place asked about lately. */
  private guess(p: Place) {
    let best = 1e9,
      c = 0
    for (let k = 0; k < this.known.length; k += 3) {
      const d = (this.known[k] - p.x) ** 2 + (this.known[k + 1] - p.z) ** 2
      if (d < best) {
        best = d
        c = this.known[k + 2]
      }
    }
    return best < 1e9 ? c : 0
  }
}
