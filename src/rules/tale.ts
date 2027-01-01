import { Vector3 } from 'three'
import type { Ctx, Gait, LastBlow } from '../contract.ts'

const AROUND = 4

interface Tale {
  readonly streak: number
  reset(): void
  kill(): void
  blast(at: Vector3): void
  hurt(at: Vector3, health: number): void
  blow(): LastBlow | undefined
}

export function createTale(ctx: Ctx): Tale {
  const from = new Vector3(),
    burst = new Vector3()
  let burstAt = -1,
    now = 0,
    by: Gait | 'blast' | null = null
  const tale = {
    streak: 0,
    reset() {
      burstAt = -1
      by = null
      now = tale.streak = 0
    },
    kill() {
      if (++now > tale.streak) tale.streak = now
    },
    blast(at: Vector3) {
      burst.copy(at)
      burstAt = ctx.now
    },
    hurt(at: Vector3, health: number) {
      now = 0
      by = null
      if (health > 0) return
      from.copy(at)
      if (burstAt === ctx.now && burst.distanceToSquared(at) < 1e-4) {
        by = 'blast'
        return
      }
      let least = Infinity
      for (const z of ctx.zombies.list) {
        const d = Math.hypot(z.position.x - at.x, z.position.z - at.z)
        if (z.state !== 'gone' && z.state !== 'dying' && d < least) {
          least = d
          by = z.gait
        }
      }
    },
    blow(): LastBlow | undefined {
      if (!by) return undefined
      const { position: p, yaw } = ctx.player
      let near = 0
      for (const z of ctx.zombies.list)
        if (z.state !== 'gone' && z.state !== 'dying' && z.position.distanceTo(p) <= AROUND) near++
      return { by, near, behind: (from.x - p.x) * Math.sin(yaw) + (from.z - p.z) * Math.cos(yaw) > 0 }
    },
  }
  return tale
}
