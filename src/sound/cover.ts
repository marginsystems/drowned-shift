import * as THREE from 'three'
import type { Ctx, ZombieView } from '../contract.ts'
import { MAX_BOARDS } from '../contract.ts'
import type { Place } from './mixer.ts'

const KNOWN = 48

export class Cover {
  private readonly from = new THREE.Vector3()
  private readonly dir = new THREE.Vector3()
  private left = 0
  private readonly known = new Float32Array(3 * KNOWN).fill(1e6)
  private next = 0
  private readonly ctx: Ctx

  constructor(ctx: Ctx) {
    this.ctx = ctx
  }

  begin(ear: Place, rays = 6): void {
    this.from.set(ear.x, ear.y, ear.z)
    this.left = rays
  }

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

  sure(p: Place, state?: ZombieView['state']): number {
    this.left = Math.max(this.left, 1)
    return this.of(p, state)
  }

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
