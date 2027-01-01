import * as THREE from 'three'
import type { Ctx, Fx } from '../contract.ts'
import { upright, type Loan } from './loan.ts'

export const OPENING = { ways: [2, 1.5, 1.5], into: 0.4, ease: 0.6, focus: 0.6, clear: 0.8, last: 0.1 }

export interface Opening {
  readonly shot: Fx['shot']
  readonly focus: number
  begin(): number
  frame(dt: number, pressed: boolean): void
  cut(): boolean
  stop(): void
  put(): void
}

export function createOpening(ctx: Ctx, loan: Loan): Opening {
  const shot = { kind: 'opening', seconds: 0, k: 0 },
    p = new THREE.Vector3(),
    camera = ctx.camera
  let on = false,
    t = 0,
    way = 0,
    since = 0,
    jump = false
  const long = (i: number) => OPENING.ways[i] ?? 0,
    count = () => Math.min(ctx.world.shots?.length ?? 0, OPENING.ways.length)

  const slow = (u: number) => {
    const e = OPENING.ease,
      v = 2 / (1 + e)
    return u < e ? v * u : 1 - (v * (1 - u) ** 2) / (2 * (1 - e))
  }
  return {
    get shot() {
      return on ? shot : null
    },
    get focus() {
      return on && way === count() - 1
        ? OPENING.focus * (1 - THREE.MathUtils.smoothstep(t, shot.seconds - OPENING.clear, shot.seconds))
        : 0
    },
    begin() {
      on = false
      if (!ctx.settings.cinematic || !count()) return 0
      t = way = since = shot.k = shot.seconds = 0
      for (let i = count(); i--;) shot.seconds += long(i)
      on = jump = true
      return shot.seconds
    },
    frame(dt, pressed) {
      if (!on) return

      const end = shot.seconds - OPENING.last
      t = t < end && t + dt >= shot.seconds ? end : t + dt
      shot.k = Math.min(1, t / shot.seconds)
      if (t >= shot.seconds - 1e-6) {
        on = false
        return
      }
      if (pressed || !ctx.settings.cinematic) {
        on = false
        jump = true
        return
      }
      while (way < count() - 1 && t >= since + long(way)) {
        since += long(way)
        way++
        jump = true
      }
    },
    cut() {
      const was = jump
      jump = false
      return was
    },
    stop() {
      on = false
    },
    put() {
      if (!on || !loan.take()) return
      const s = ctx.world.shots![way],
        last = way === count() - 1,
        u = Math.min(1, (t - since) / long(way))
      loan.aim(
        p.lerpVectors(s.from, s.to, last ? slow(u) : u),
        s.look,
        Math.min(s.tall ?? 80, upright(s.fov, camera.aspect)),
      )

      const k = last ? THREE.MathUtils.smoothstep(t, shot.seconds - OPENING.into, shot.seconds) : 0
      if (k) {
        camera.position.lerp(loan.eyes.position, k)
        camera.quaternion.slerp(loan.eyes.turn, k)
        camera.fov += (loan.eyes.fov - camera.fov) * k
      }
      loan.done()
    },
  }
}
