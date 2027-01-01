import * as THREE from 'three'
import { B } from '../bones.ts'
import { ATTACK, HEIGHT, RADIUS } from '../tuning.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Roster } from './roster.ts'

interface Pins {
  pin: (id: number, to: THREE.Vector3, seconds: number) => void
  held: (z: Drowned, dt: number) => void
}

interface PinsNeeds {
  dice: Dice
  playback: Playback
  modes: Modes
  roster: Roster
}

const D = new THREE.Vector3()

export function createPins(ctx: SimCtx, { dice, playback, modes, roster }: PinsNeeds): Pins {
  const { between } = dice,
    { stand } = playback,
    { chase } = modes

  function pin(id: number, to: THREE.Vector3, seconds: number) {
    const z = roster.find(id)
    if (!z || z.mode === Mode.Climb || z.mode === Mode.Rise) return
    z.impact.stop()
    z.limbs.clear()
    z.pin.copy(to).addScaledVector(z.struckBy, -0.15)
    z.pinned = ctx.now + seconds
    z.vy = 0
    z.fall.asleep = false
    if (z.mode === Mode.Attack) {
      z.nextBlow = z.pinned + between(ATTACK.pause)
      chase(z)
    }
  }

  function held(z: Drowned, dt: number) {
    const b = B.spine3 * 3,
      k = Math.min(1, dt * 14)
    ctx.world.move(z.position, D.set((z.pin.x - z.wp[b]) * k, -0.5 * dt, (z.pin.z - z.wp[b + 2]) * k), RADIUS, HEIGHT)
    stand(z)
    z.going = z.hands = 0
    z.since -= dt
    z.markAt = ctx.now
    if (ctx.now > z.twitchAt - 0.9) z.twitchAt = 0
  }

  return { pin, held }
}
