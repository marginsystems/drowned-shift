import { B } from '../bones.ts'
import { smooth } from '../ease.ts'
import { luck } from '../scare.ts'
import { SILL, WINDOW } from '../tuning.ts'
import { long } from '../turns.ts'
import type { Climb } from './climb.ts'
import type { SimCtx } from './context.ts'
import type { Drowned } from './drowned.ts'
import type { Playback } from './playback.ts'
import type { Voice } from './voice.ts'
import type { Walk } from './walk.ts'
import { ground, inside, slotX, type Win, type Windows } from './windows.ts'

export interface Sill {
  creeps: (z: Drowned, w: Win) => boolean
  creep: (z: Drowned, w: Win, dt: number) => boolean
}

interface SillNeeds {
  voice: Voice
  playback: Playback
  walk: Walk
  windows: Windows
  climb: Climb
}

function sidle(z: Drowned, w: Win, y: number, by: number, up: number) {
  z.position.x += w.ix * by
  z.position.z += w.iz * by
  z.position.y += up
  z.hoist = Math.max(0, z.position.y - y)
}

export function createSill(ctx: SimCtx, { voice, playback, walk, windows, climb }: SillNeeds): Sill {
  const { boards, atSill } = windows

  function creeps(z: Drowned, w: Win) {
    const s = w.spot,
      p = ctx.player.position
    return (
      z.gait !== 'crawl' &&
      !z.caught &&
      !atSill(w) &&
      s.sill > 0.6 &&
      luck(z, 6113) < SILL.share &&
      ctx.player.alive &&
      Math.abs(p.y - s.inside.y) < 1.5 &&
      long(p.x - s.position.x, p.z - s.position.z) < SILL.seen
    )
  }

  function withdraw(z: Drowned, w: Win, y: number, dt: number) {
    const s = w.spot,
      at = (z.position.x - s.position.x) * w.ix + (z.position.z - s.position.z) * w.iz,
      f = -WINDOW.front - at,
      u = y - z.position.y,
      k = 3.4 * dt
    z.grope = Math.max(0, z.grope - dt * 6)
    z.hands = Math.max(0, z.hands - dt * 6)
    sidle(z, w, y, Math.max(-k, Math.min(k, f)), Math.max(-k, Math.min(k, u)))
    if (Math.abs(f) < 0.01 && Math.abs(u) < 0.01) z.creep = 0
  }

  function duck(z: Drowned, w: Win, y: number, t: number, end: number, dt: number) {
    const wp = z.wp,
      top = w.spot.position.y + w.spot.sill,
      down = smooth(t / SILL.sink) * (1 - smooth((t - end) / SILL.rise)),
      near = Math.max(
        inside(z, w, B.armL),
        inside(z, w, B.armR),
        inside(z, w, B.head) - 0.08,
        inside(z, w, B.spine3) + 0.1,
      ),
      low = Math.min(top - SILL.arm - wp[(z.palm ? B.armR : B.armL) * 3 + 1], top - SILL.under - wp[B.head * 3 + 1])
    sidle(
      z,
      w,
      y,
      Math.max(-1.6, Math.min(1.6, (-SILL.off - 0.12 * smooth((t - end + 0.15) / 0.3) - near) * 7)) *
        dt *
        smooth(t / 0.2),
      down > 0.02
        ? Math.max(-3.2, Math.min(3.2, low * 9)) * down * dt + (y - z.position.y) * (1 - down) * Math.min(1, dt * 4)
        : (y - z.position.y) * Math.min(1, dt * 8),
    )
    const side = z.palm ? 1 : -1
    z.fling[B.spine3 * 3 + 1] += 0.5 * side * z.grope
    z.fling[B.spine2 * 3 + 2] -= 0.45 * side * z.grope
    z.fling[B.spine3 * 3 + 2] -= 0.45 * side * z.grope
  }

  function layHands(z: Drowned, w: Win, t: number, rise: number, dt: number) {
    const s = w.spot,
      top = s.position.y + s.sill,
      u = smooth((t - SILL.sink * 0.6) / (SILL.slap - SILL.sink * 0.6 - 0.12)),
      slap = smooth((t - SILL.slap + 0.12) / 0.12),
      mid = slotX(w, z.spotIx) * 0.8,
      off = mid - 0.17 * (z.palm ? 1 : -1),
      d = -0.34 + 0.25 * smooth((u - 0.45) / 0.55)
    z.grope = Math.max(z.grope, u)
    z.gropeX = s.position.x + w.ix * d + w.sx * off
    z.gropeY = top - 0.42 * (1 - smooth(u / 0.6)) + 0.15 * u * (1 - slap) + 0.04 * slap
    z.gropeZ = s.position.z + w.iz * d + w.sz * off
    const over = -0.15 + 0.2 * smooth((rise - 0.5) / 0.5)
    if (t < SILL.sink * 0.55) z.hands = Math.max(0, z.hands - dt * 6)
    else {
      z.hands = Math.min(1, z.hands + dt * 3.5)
      z.handX = s.position.x + w.ix * over + w.sx * mid
      z.handZ = s.position.z + w.iz * over + w.sz * mid
      z.handY = top - 0.85 + smooth(rise / 0.6) - 0.11 * smooth((rise - 0.7) / 0.3)
    }
    z.curlL = z.curlR = 0.05 + 0.3 * slap + 0.22 * slap * Math.max(0, Math.sin(t * 5 + z.seed * 9))
  }

  function creep(z: Drowned, w: Win, dt: number) {
    const s = w.spot,
      y = ground(w, WINDOW.front)
    playback.stand(z)
    walk.turnTo(z, s.yaw, dt * 3)
    if (z.creep < 0) {
      withdraw(z, w, y, dt)
      return true
    }
    const t = (z.creep += dt),
      end = SILL.slap + z.until
    if (boards(w) > 0 || atSill(w)) {
      z.creep = -1
      z.caught = true
      w.climber = null
      return true
    }
    const rise = Math.max(0, (t - end) / SILL.rise)
    duck(z, w, y, t, end, dt)
    layHands(z, w, t, rise, dt)
    if (t >= SILL.slap && t - dt < SILL.slap)
      ctx.bus.emit('zombie:step', {
        id: z.id,
        at: voice.point(z.gropeX, s.position.y + s.sill, z.gropeZ),
        gait: 'walk',
      })
    if (t >= end && t - dt < end) voice.growl(z, 'idle')
    if (rise >= 1) {
      z.creep = 0
      climb.enterWindow(z)
      z.until *= SILL.quick
      if (!z.perched) z.rate /= SILL.quick
    }
    return true
  }

  return { creeps, creep }
}
