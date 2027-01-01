import { STEP } from '../../contract.ts'
import { B } from '../bones.ts'
import { smooth } from '../ease.ts'
import type { Fall } from '../fall/body.ts'
import { luck, prop } from '../scare.ts'
import { ATTACK, CORPSE } from '../tuning.ts'
import { long, yawTo } from '../turns.ts'
import type { Attack } from './attack.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { Mode, rightHand, type Drowned } from './drowned.ts'
import type { Roster } from './roster.ts'
import type { Voice } from './voice.ts'

export interface Feigning {
  mayFeign: (z: Drowned) => void
  playDead: (z: Drowned, dt: number) => void
  step: () => void
  reset: () => void
}

interface FeigningNeeds {
  dice: Dice
  voice: Voice
  roster: Roster
  attack: Attack
}

function twitch(z: Drowned, { x, o }: Fall) {
  for (let i = 0; i < x.length; i += 3) {
    const a = Math.sin(i * 1.7 + z.seed * 50)
    o[i] -= a * STEP
    o[i + 1] -= (0.5 + 0.5 * a) * 1.25 * STEP
    o[i + 2] -= Math.cos(i * 2.3 + z.seed * 50) * STEP
  }
}

export function createFeigning(ctx: SimCtx, { dice, voice, roster, attack }: FeigningNeeds): Feigning {
  let feignAt = CORPSE.first,
    corpse: Drowned | null = null

  function mayFeign(z: Drowned) {
    if (corpse || ctx.now <= feignAt || roster.alive < CORPSE.up || luck(z, 8513) >= CORPSE.share) return
    corpse = z
    z.feign = 1
    z.until = dice.between(CORPSE.lie)
  }

  function wait(z: Drowned) {
    const f = z.fall,
      p = ctx.player.position
    if (roster.alive < CORPSE.up) z.until = Math.min(z.until, z.since + 1)
    if (z.since >= z.until) {
      z.feign = 0
      return
    }
    if (z.since < CORPSE.dead || (!f.asleep && z.since < 2.5)) return
    const l = B.armL * 3,
      r = B.armR * 3,
      dl = long(z.wp[l] - p.x, z.wp[l + 2] - p.z),
      dr = long(z.wp[r] - p.x, z.wp[r + 2] - p.z)
    if (!ctx.player.alive || Math.min(dl, dr) > CORPSE.reach || Math.abs(p.y - z.position.y) > 0.6 || !attack.clear(z))
      return
    z.feign = 2
    z.grab = 0
    z.struck = false
    z.palm = rightHand(z, dr < dl)
    voice.growl(z, 'attack')
    twitch(z, f)
  }

  function reachFor(z: Drowned, t: number, sh: number) {
    const p = ctx.player.position
    if (t < CORPSE.wind * 0.75) {
      z.faceX = p.x
      z.faceY = p.y
      z.faceZ = p.z
    }
    const up = smooth(t / (CORPSE.wind * 0.55)),
      on = smooth((t - CORPSE.wind * 0.8) / (CORPSE.wind * 0.2)),
      ax = z.faceX - z.wp[sh],
      az = z.faceZ - z.wp[sh + 2],
      l = long(ax, az) || 1,
      far = Math.max(0.1, l - 0.1)
    z.gropeX = z.wp[sh] + (ax / l) * (0.3 + (far - 0.3) * on)
    z.gropeY = z.wp[sh + 1] + 0.42 + (z.faceY + 0.13 - z.wp[sh + 1] - 0.42) * on
    z.gropeZ = z.wp[sh + 2] + (az / l) * (0.3 + (far - 0.3) * on)
    z.grabs = up * (1 - smooth((t - CORPSE.wind - CORPSE.hold) / CORPSE.back))
  }

  function grab(z: Drowned, dt: number) {
    const f = z.fall,
      p = ctx.player.position,
      t = (z.grab += dt)
    f.asleep = false
    f.still = 0
    f.time = Math.min(f.time, 4)
    if (t < CORPSE.wind + CORPSE.hold) prop(f, dt)
    const sh = (z.palm ? B.armR : B.armL) * 3,
      grip = t > CORPSE.wind - 0.06 ? 0.95 : 0.02
    if (z.palm) z.curlR += (grip - z.curlR) * Math.min(1, dt * 25)
    else z.curlL += (grip - z.curlL) * Math.min(1, dt * 25)
    reachFor(z, t, sh)
    if (!z.struck && t >= CORPSE.wind) {
      z.struck = true
      z.yaw = yawTo(p.x - z.position.x, p.z - z.position.z)
      const caught =
        long(p.x - z.faceX, p.z - z.faceZ) < CORPSE.step && long(p.x - z.wp[sh], p.z - z.wp[sh + 2]) < CORPSE.arm
      attack.strike(z, caught ? 9 : 0)
    }
    if (t > CORPSE.wind + CORPSE.hold + CORPSE.back) {
      z.feign = 0
      z.grabs = 0
      z.until = z.since
      z.nextBlow = ctx.now + dice.between(ATTACK.pause)
    }
  }

  return {
    mayFeign,
    playDead(z, dt) {
      if (z.feign === 1) wait(z)
      else grab(z, dt)
    },
    step() {
      if (!corpse || (corpse.mode === Mode.Down && corpse.feign)) return
      corpse.feign = 0
      corpse = null
      feignAt = ctx.now + dice.between(CORPSE.pause)
    },
    reset() {
      feignAt = ctx.now + CORPSE.first
      corpse = null
    },
  }
}
