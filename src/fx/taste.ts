import type { Vector4 } from 'three'
import type { Ctx, PerkId } from '../contract.ts'

/** When a tin works, the picture takes on its colour for a moment. after: seconds from the event `perk`, when it runs up through the glove
 *  (`EAT.veins` in src/stations/meal.ts). Before that the locker springs open and the tin comes into the hand, and nothing may lie over
 *  that. rise: seconds until it is `peak` strong. From there it fades like every wash. */
export const TASTE = { after: 1.5, rise: 0.3, peak: 0.14 }
/** The light of each tin, paler. */
const TINT: Record<PerkId, readonly [number, number, number]> = {
  ironbelly: [1.2, 0.62, 0.45],
  quickhands: [1.2, 0.85, 0.35],
  sealegs: [0.5, 1.1, 1.05],
  secondwind: [0.9, 0.7, 1.25],
}

export interface Taste {
  ask(perk: PerkId): void
  stop(): void
  /** For each picture, after the wash has faded a little. */ frame(wash: Vector4): void
}
export function createTaste(ctx: Pick<Ctx, 'now' | 'settings'>): Taste {
  let perk: PerkId | null = null,
    at = 0,
    on = false
  return {
    ask(p) {
      perk = p
      at = ctx.now + TASTE.after
      on = false
    },
    stop() {
      perk = null
    },
    frame(wash) {
      if (!perk || ctx.now < at) return
      const c = TINT[perk]
      // Another one is on the picture, such as Dead Calm, or comes while this one rises: that one stays.
      if (on ? wash.x !== c[0] || wash.y !== c[1] || wash.z !== c[2] : wash.w > 0 || ctx.settings.fewerFlashes) {
        perk = null
        return
      }
      const k = Math.min(1, (ctx.now - at) / TASTE.rise)
      on = true
      wash.set(c[0], c[1], c[2], TASTE.peak * k * k * (3 - 2 * k))
      if (k === 1) perk = null
    },
  }
}
