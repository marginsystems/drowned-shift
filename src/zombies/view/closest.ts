import { B } from '../bones.ts'
import type { Batches } from './batches.ts'
import type { Shown } from './shown.ts'
import type { Sight } from './sight.ts'
import type { Walls } from './walls.ts'

export const CLOSEST = { most: 3, within: 3.6, keep: 0.1 }

export class Closest {
  readonly picked: Uint8Array
  readonly bodies = new Set<Shown>()
  private readonly sight: Sight
  private readonly walls: Walls
  private readonly batches: Batches

  constructor(slots: number, sight: Sight, walls: Walls, batches: Batches) {
    this.picked = new Uint8Array(slots)
    this.sight = sight
    this.walls = walls
    this.batches = batches
  }

  pick(list: readonly Shown[], used: number, on: boolean): void {
    const p = this.picked
    for (let s = 0; s < p.length; s++) p[s] = p[s] && s < used && list[s].body >= 0 ? 2 : 0
    if (on)
      for (let n = 0; n < CLOSEST.most; n++) {
        const best = this.nearest(list, used)
        if (best < 0) break
        p[best] = 1
      }
    this.bodies.clear()
    for (let s = 0; s < p.length; s++) {
      p[s] &= 1
      if (p[s]) this.bodies.add(list[s])
    }
  }

  private nearest(list: readonly Shown[], used: number) {
    const p = this.picked
    let best = -1,
      least = CLOSEST.within
    for (let s = 0; s < used; s++) {
      const z = list[s]
      if (
        z.body < 0 ||
        (z.gone[B.pelvis] && z.gone[B.head]) ||
        p[s] & 1 ||
        !this.sight.inView[s] ||
        this.walls.behind[s] ||
        !this.batches.closeIsReady(z.body)
      )
        continue
      const d = this.sight.distance(s) * (p[s] ? 1 - CLOSEST.keep : 1)
      if (d < least) {
        least = d
        best = s
      }
    }
    return best
  }
}
