import { smooth } from '../ease.ts'
import { GAITS, RISE, WINDOW } from '../tuning.ts'
import { long, wrap, yawTo } from '../turns.ts'
import type { SimCtx } from './context.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Walk } from './walk.ts'
import { ground, leaveWindow, slotX, type Win, type Windows } from './windows.ts'

interface Arrival {
  rise: (z: Drowned, dt: number) => void
  approach: (z: Drowned, dt: number) => void
}

interface ArrivalNeeds {
  playback: Playback
  modes: Modes
  walk: Walk
  windows: Windows
}

export function createArrival(ctx: SimCtx, { playback, modes, walk, windows }: ArrivalNeeds): Arrival {
  const { stride, stand } = playback,
    { enter, chase } = modes,
    { turnTo, walked } = walk

  function rise(z: Drowned, dt: number) {
    const w = z.win!,
      s = w.spot,
      u = z.since / z.until

    const up = z.stareAt
    let h: number
    if (u < up) h = smooth(u / up) * 0.24
    else if (z.wind > 0) {
      z.wind -= dt
      z.since -= dt
      h = 0.24
    } else h = 0.24 + 0.76 * smooth((u - up) / (1 - up))
    stride(z, z.speed * 0.45)
    z.rate *= z.wind > 0 && u >= up ? 0.25 : 1
    const d = (s.position.x - z.position.x) * w.ix + (s.position.z - z.position.z) * w.iz,
      y = ground(w, d)
    z.position.y = y - RISE.under * (1 - h)
    if (z.wind <= 0) {
      const a = walked(z, dt) * h
      z.position.x -= Math.sin(z.yaw) * a
      z.position.z -= Math.cos(z.yaw) * a
    }
    z.look = Math.min(1, z.look + dt)
    if (u >= 1) {
      z.position.y = y
      enter(z, Mode.Approach)
      z.markAt = ctx.now
    }
  }

  function takePlace(z: Drowned, w: Win) {
    let best = -1,
      near = Infinity
    w.front.forEach((o, k) => {
      if (!o) {
        const d = Math.abs(slotX(w, k) - z.rowX) * 0.4 + Math.abs(slotX(w, k)) + k * 0.01
        if (d < near) {
          near = d
          best = k
        }
      }
    })
    if (best >= 0) {
      z.spotIx = best
      w.front[best] = z
    }
  }

  function pushedBack(z: Drowned, w: Win, tx: number, tz: number, dt: number) {
    const hit = z.impact,
      back = Math.max(0, -(hit.vx * w.ix + hit.vz * w.iz)) * dt,
      side = (hit.vx * w.sx + hit.vz * w.sz) * dt,
      at = (z.position.x - tx) * w.sx + (z.position.z - tz) * w.sz,
      edge = WINDOW.gap * 0.44,
      across = Math.max(Math.min(0, -edge - at), Math.min(Math.max(0, edge - at), side))
    z.position.x += w.sx * across - w.ix * back
    z.position.z += w.sz * across - w.iz * back
  }

  function approach(z: Drowned, dt: number) {
    const w = z.win!,
      s = w.spot,
      hit = z.impact
    if (z.spotIx < 0) takePlace(z, w)
    const off = z.spotIx >= 0 ? slotX(w, z.spotIx) : z.rowX * 0.8,
      back = WINDOW.front + (z.spotIx >= 0 ? 0 : WINDOW.queue) + (z.gait === 'crawl' ? 0.2 : 0),
      tx = s.position.x - w.ix * back + w.sx * off,
      tz = s.position.z - w.iz * back + w.sz * off
    if (hit.vx || hit.vz) pushedBack(z, w, tx, tz, dt)
    const dx = tx - z.position.x,
      dz = tz - z.position.z,
      d = long(dx, dz)

    if ((s.open || s.sill < 0.25) && windows.boards(w) === 0 && d < 0.5 && hit.drive === 1 && !z.hoist) {
      leaveWindow(z)
      chase(z, true)
      return
    }
    if (d > 0.09) {
      stride(z, z.speed * Math.min(1, 0.35 + d * 0.7))
      turnTo(z, yawTo(dx, dz), dt * GAITS[z.gait].turn)
      const a = Math.min(d, walked(z, dt)) * hit.drive
      z.going = a / dt
      z.position.x += (dx / d) * a + (z.spotIx < 0 ? z.pushX * dt : 0)
      z.position.z += (dz / d) * a + (z.spotIx < 0 ? z.pushZ * dt : 0)
    } else {
      stand(z)
      z.going = 0
      turnTo(z, s.yaw, dt * 3)
    }
    z.hoist = Math.max(0, z.hoist - dt * 2.4)
    z.position.y = ground(w, (s.position.x - z.position.x) * w.ix + (s.position.z - z.position.z) * w.iz) + z.hoist
    z.look = Math.min(1, z.look + dt)
    if (z.spotIx >= 0 && hit.drive === 1 && !z.hoist && d <= 0.09 && Math.abs(wrap(s.yaw - z.yaw)) < 0.25) {
      enter(z, Mode.Pull)
      z.until = 0
      z.pulled = -1
      z.hoist = 0
    }
  }

  return { rise, approach }
}
