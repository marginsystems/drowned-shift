import * as THREE from 'three'
import { B } from '../bones.ts'
import { luck } from '../scare.ts'
import { LISTEN } from '../tuning.ts'
import { long, yawTo } from '../turns.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Roster } from './roster.ts'
import type { Voice } from './voice.ts'
import type { Walk } from './walk.ts'

export interface Listening {
  sees: (z: Drowned) => boolean
  harks: (z: Drowned, d: number) => boolean
  listen: (z: Drowned, dt: number) => void
  step: () => void
  reset: () => void
}

interface ListeningNeeds {
  dice: Dice
  voice: Voice
  playback: Playback
  modes: Modes
  walk: Walk
  roster: Roster
}

const V = new THREE.Vector3(),
  D = new THREE.Vector3()

export function createListening(ctx: SimCtx, needs: ListeningNeeds): Listening {
  const { dice, voice, playback, modes, walk, roster } = needs
  let harkAt = LISTEN.first,
    harker: Drowned | null = null

  function sees(z: Drowned) {
    const h = B.head * 3,
      e = ctx.player.eye(V)
    D.set(e.x - z.wp[h], e.y - z.wp[h + 1], e.z - z.wp[h + 2])
    const l = D.length()
    return l < 1e-3 || !ctx.world.ray(V.set(z.wp[h], z.wp[h + 1], z.wp[h + 2]), D.multiplyScalar(1 / l), l)
  }

  function harks(z: Drowned, d: number) {
    if (
      harker ||
      ctx.now < harkAt ||
      roster.alive < LISTEN.up ||
      d < LISTEN.near ||
      z.gait === 'crawl' ||
      luck(z, 5077) >= LISTEN.share
    )
      return false
    harker = z
    z.hark = 1
    return true
  }

  function listen(z: Drowned, dt: number) {
    const p = ctx.player.position,
      snap = z.since - z.until
    walk.go(z, 0, dt)
    playback.stand(z)
    z.rate = 0.12
    if (snap < 0) {
      z.look = Math.max(0, z.look - dt * 4)
      z.cock = Math.min(1, z.cock + dt * 2.2)
      z.twitchAt = Math.max(z.twitchAt, ctx.now + 0.5)
      if (long(p.x - z.position.x, p.z - z.position.z) < 2.2) z.until = z.since
      return
    }
    if (snap <= dt) voice.growl(z, z.gait === 'walk' ? 'chase' : 'scream')
    z.look = 1
    z.cock = Math.max(0, z.cock - dt * 7)
    walk.turnTo(z, yawTo(p.x - z.position.x, p.z - z.position.z), dt * 5)
    if (snap > LISTEN.snap) {
      z.hark = 0
      z.keen = ctx.now + LISTEN.after
      z.stared = true
      modes.chase(z)
      z.stareAt = ctx.now + 9 + ctx.random() * 16
    }
  }

  return {
    sees,
    harks,
    listen,
    step() {
      if (!harker || (harker.alive && harker.hark !== 0 && (harker.mode === Mode.Chase || harker.mode === Mode.Stare)))
        return
      harker.hark = 0
      harker = null
      harkAt = ctx.now + dice.between(LISTEN.pause)
    },
    reset() {
      harkAt = ctx.now + LISTEN.first
      harker = null
    },
  }
}
