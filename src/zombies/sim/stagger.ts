import type { ZombieHit } from '../../contract.ts'
import type { How } from '../contact.ts'
import { travel } from '../motion.ts'
import { STAGGER } from '../tuning.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Voice } from './voice.ts'
import type { Walk } from './walk.ts'

export interface Staggering {
  reels: (z: Drowned, share: number, push: number) => boolean
  reel: (z: Drowned, h: ZombieHit, o: How, share: number, stepBack: boolean) => void
  stagger: (z: Drowned, dt: number) => void
}

interface StaggeringNeeds {
  dice: Dice
  voice: Voice
  playback: Playback
  modes: Modes
  walk: Walk
}

export function createStaggering(ctx: SimCtx, needs: StaggeringNeeds): Staggering {
  const { dice, voice, playback, modes, walk } = needs

  const reels = (z: Drowned, share: number, push: number) =>
    (share > STAGGER.share || push > STAGGER.push) && ctx.now > z.staggerAt + STAGGER.again

  function reel(z: Drowned, h: ZombieHit, o: How, share: number, stepBack: boolean) {
    const f = playback.cast.flinch,
      from = o.dir.x * -Math.sin(z.yaw) + o.dir.z * -Math.cos(z.yaw),
      n = dice.oneOf(h.part === 'head' ? f.head : o.push > STAGGER.push && from < 0 ? f.knock : f.body)
    z.staggerAt = ctx.now
    modes.enter(z, Mode.Stagger)
    z.impact.stagger = stepBack
    z.until = 0.42 + Math.min(0.5, share * 0.6)
    playback.play(z, n, 0.09, 0, 1.15)
    voice.growl(z, 'hurt')
  }

  function ahead(z: Drowned, dt: number) {
    if (z.impact.stagger) return 0
    if (z.clip.travel) return travel(z.clip, z.at + dt * z.rate) - travel(z.clip, z.at)
    return -0.9 * Math.max(0, 1 - z.since / 0.3) * dt
  }

  function stagger(z: Drowned, dt: number) {
    walk.go(z, ahead(z, dt), dt)
    if (z.since > z.until) modes.chase(z)
  }

  return { reels, reel, stagger }
}
