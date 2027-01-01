import { BONES } from './bones.ts'
import type { Drowned } from './sim/drowned.ts'
import { SEVER } from './tuning.ts'
import type { Shown } from './view/shown.ts'
import { Wounds } from './wounds.ts'

export class Loose implements Shown {
  body = -1
  size = 1
  outfit = 0
  seed = 0
  wet = 0
  moon = 0
  fade = 0
  wq = new Float32Array(BONES * 4)
  pq = new Float32Array(BONES * 4)
  wp = new Float32Array(BONES * 3)
  pp = new Float32Array(BONES * 3)
  gone = new Float32Array(BONES)
  wounds = new Wounds()
  protected life = 0

  protected takeFrom(z: Drowned): void {
    this.body = z.body
    this.size = z.size
    this.outfit = z.outfit
    this.seed = z.seed
    this.wet = z.wet
    this.moon = z.moon
    this.fade = this.life = 0
    this.wp.set(z.wp)
    this.wq.set(z.wq)
    this.wounds.copyFrom(z.wounds)
  }

  protected lasts(dt: number): boolean {
    if (this.body < 0) return false
    this.life += dt
    if (this.life >= SEVER.seconds) {
      this.body = -1
      return false
    }
    this.fade = Math.max(0, 1 - (SEVER.seconds - this.life) / SEVER.fade)
    this.wounds.step(this.wq, dt)
    return true
  }
}
