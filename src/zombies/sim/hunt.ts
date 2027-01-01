import { APART, ATTACK, CHARGE, GAITS, LISTEN } from '../tuning.ts'
import { long, wrap, yawTo } from '../turns.ts'
import type { Attack } from './attack.ts'
import type { Clock, SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Listening } from './listen.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Route } from './route.ts'
import type { Voice } from './voice.ts'
import type { Walk } from './walk.ts'

interface HuntNeeds {
  clock: Clock
  dice: Dice
  voice: Voice
  playback: Playback
  modes: Modes
  walk: Walk
  route: Route
  attack: Attack
  listening: Listening
}

export function createHunt(ctx: SimCtx, needs: HuntNeeds): (z: Drowned, dt: number) => void {
  const { clock, dice, voice, playback, modes, walk, route, attack, listening } = needs,
    { cast, clip, play, like, stride } = playback,
    { enter, spent } = modes,
    { turnTo, walked, go, halt, out } = walk,
    { growl } = voice,
    { inDoor } = route

  function beginsCharge(z: Drowned, d: number, dt: number) {
    const may =
      !z.charging &&
      ctx.player.alive &&
      ctx.now >= z.chargeAgain &&
      z.direct &&
      d > CHARGE.near &&
      !inDoor(z) &&
      z.impact.drive > 0.9
    if (!may) return false
    if (!halt(z, dt, 0.22)) return true
    z.stared = z.seen = true
    enter(z, Mode.Stare)
    z.charging = true
    z.twitchAt = Math.max(z.twitchAt, ctx.now + CHARGE.wind + CHARGE.run)
    growl(z, 'scream')
    return true
  }

  function stopsToListen(z: Drowned, d: number, dt: number) {
    if (d < 2.6) {
      z.hark = 0
      return false
    }
    if (halt(z, dt, 0.4)) {
      enter(z, Mode.Stare)
      z.hark = 2
      z.until = dice.between(LISTEN.still)
    }
    return true
  }

  function beginsToListen(z: Drowned, dx: number, dz: number, d: number) {
    const looks =
      !z.seen && ((clock.tick + z.id) % 8 === 0 || !z.stared || ctx.now > z.stareAt) && d < LISTEN.far && !inDoor(z)
    if (!looks) return false
    const open = listening.sees(z),
      away = Math.abs(wrap(yawTo(dx, dz) - z.yaw)) > LISTEN.side
    z.seen = open && !away
    return !z.seen && (open || d < LISTEN.heard) && listening.harks(z, d)
  }

  function stopsToStare(z: Drowned, d: number, dt: number) {
    const may = ((!z.stared && d > 3.2) || ctx.now > z.stareAt) && d > 2.4 && !inDoor(z)
    if (!may) return false
    if (!halt(z, dt, 0.22)) return true
    z.stareAt = ctx.now + 9 + ctx.random() * 16
    z.seen = true
    z.until = z.stared ? 0.5 + ctx.random() * 0.9 : 0.8 + ctx.random() * 0.8
    enter(z, Mode.Stare)
    if (!z.stared && z.gait !== 'crawl' && dice.chance(0.4)) {
      const n = dice.oneOf(cast.stare)
      play(z, n, 0.25, 0, 1.25)
      z.until = clip(n).loop ? z.until : (clip(n).seconds / 1.25) * 0.9
      z.stared = true
      growl(z, 'scream')
    }
    return true
  }

  function steer(z: Drowned, dt: number) {
    const p = ctx.player.position
    let tx = p.x,
      tz = p.z
    while (z.leg < z.ways) {
      tx = z.way[z.leg * 3]
      tz = z.way[z.leg * 3 + 2]
      if (z.leg === z.ways - 1 || long(tx - z.position.x, tz - z.position.z) > 0.3) break
      z.leg++
    }
    let wx = tx - z.position.x,
      wz = tz - z.position.z
    const far = long(wx, wz)
    if (z.lane === 0) z.lane = route.lane(z, wx, wz, far)
    if (far > 1) {
      const l = z.lane * Math.min(1, (far - 1) * 0.7),
        x = wx
      wx -= wz * l
      wz += x * l
    }
    return wx * wx + wz * wz > 1e-4 ? turnTo(z, yawTo(wx, wz), dt * (z.charging ? CHARGE.turn : GAITS[z.gait].turn)) : 0
  }

  function follow(z: Drowned, level: boolean, d: number, foreman: boolean, dt: number) {
    const turn = steer(z, dt)
    let speed = z.speed * (turn > 1.2 ? 0.35 : 1) * (ctx.now < z.keen ? LISTEN.keen : 1)
    if (level && d < 1 && z.nextBlow > ctx.now) speed *= 0.3
    if (z.charging) speed = GAITS.sprint.speed[1] * z.quick
    else if (foreman && z.chargeAgain - ctx.now > CHARGE.again - CHARGE.rest) speed *= 0.45

    speed = Math.min(speed, z.gapGoes + z.gap / APART.follow + Math.max(0, z.speed - 1.5) * APART.shove)
    const moves = z.clip.travel > 0.05,
      waits = speed < (moves ? 0.3 : 0.5)
    if (waits || (level && d < (moves ? 0.9 + (z.going * z.pace) / like(z, z.clip) / 16 : 0.95))) halt(z, dt, 0.3)
    else {
      stride(z, speed)
      go(z, walked(z, dt) * Math.max(0.25, Math.cos(Math.min(1.5, turn))), dt)
    }
    if (ctx.now > z.growlAt) growl(z, d < 6 ? 'chase' : 'idle')
  }

  return function hunt(z, dt) {
    const p = ctx.player.position,
      dx = p.x - z.position.x,
      dz = p.z - z.position.z,
      d = long(dx, dz),
      level = Math.abs(p.y - z.position.y) < ATTACK.high
    z.look = Math.min(1, z.look + dt * 1.5)
    z.hands = 0
    z.curlL += (0.5 - z.curlL) * 4 * dt
    z.curlR += (0.5 - z.curlR) * 4 * dt
    if (ctx.now >= z.wayAt) route.findWay(z)
    const foreman = ctx.rules.foreman?.id === z.id && z.gait !== 'crawl'
    if (z.charging && (!foreman || !z.direct || z.since >= CHARGE.run || !ctx.player.alive)) spent(z)
    if (foreman && beginsCharge(z, d, dt)) return
    if (z.hark === 1) {
      if (stopsToListen(z, d, dt)) return
    } else if (!foreman && beginsToListen(z, dx, dz, d)) return

    if (!ctx.player.alive) {
      halt(z, dt)
      turnTo(z, yawTo(dx, dz), dt)
      return
    }
    if (!foreman && stopsToStare(z, d, dt)) return
    if (z.impact.drive > 0.5 && level && attack.mayStrike(z, dx, dz, d)) {
      attack.attack(z)
      go(z, out(z, dt), dt)
      return
    }
    follow(z, level, d, foreman, dt)
  }
}
