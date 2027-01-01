// What a run was like, told when it is over: the longest streak and what gave the last blow. Works on events only, never per step.
import { Vector3 } from 'three'
import type { Ctx, Gait, LastBlow } from '../contract.ts'

/** Metres in which the drowned count as being around the player. */
const AROUND = 4

export function createTale(ctx: Ctx) {
  /** Where the last blow came from, and where and when something last went up. */
  const from = new Vector3(),
    burst = new Vector3()
  let burstAt = -1,
    now = 0,
    by: Gait | 'blast' | null = null
  const tale = {
    /** The most put down in a row without being hurt. */
    streak: 0,
    reset() {
      burstAt = -1
      by = null
      now = tale.streak = 0
    },
    kill() {
      if (++now > tale.streak) tale.streak = now
    },
    /** What goes up hurts whoever fired it in the same moment and from the same place. */
    blast(at: Vector3) {
      burst.copy(at)
      burstAt = ctx.now
    },
    /** Only the blow that takes the last of the health is looked into. */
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
    /** What ended the run, asked in the moment it ends. */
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
