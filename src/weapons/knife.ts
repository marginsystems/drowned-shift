import * as THREE from 'three'
import { STEP, type Ctx, type ZombieHit } from '../contract.ts'
import type { Body } from '../player/index.ts'
import { clamp } from '../player/spring.ts'
import type { Shot } from './shot.ts'
import { KNIFE as K } from './table.ts'

const NEAR = Math.hypot(K.reach, 1.4),
  FAR = Math.hypot(K.find, 0.8)

const LUNGE = (Math.ceil(K.dash / STEP) - 0.75) * STEP

interface Knife {
  readonly time: number
  readonly side: number
  readonly struck: number
  readonly at: THREE.Vector3 | null
  start(b: Body): boolean
  step(dt: number, b: Body): void
  reset(): void
}

export function createKnife(ctx: Ctx, shot: Shot): Knife {
  const eye = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    to = new THREE.Vector3(),
    at = new THREE.Vector3()

  let t = -1,
    cut = false,
    side = 1,
    struck = -1,
    target = -1

  const flat = (p: THREE.Vector3) => Math.hypot(p.x - eye.x, p.z - eye.z)

  const aside = (p: THREE.Vector3) => {
    const x = p.x - eye.x,
      z = p.z - eye.z
    return Math.abs(Math.atan2(dir.x * z - dir.z * x, dir.x * x + dir.z * z))
  }
  const above = (p: THREE.Vector3) => Math.abs(Math.atan2(p.y - eye.y, flat(p)) - Math.asin(clamp(dir.y, -1, 1)))

  function choose(reach: number, far: number, beside: number): ZombieHit | null {
    let best: ZombieHit | null = null,
      least = Infinity
    for (const h of ctx.zombies.near(eye, dir, reach, K.wide + K.high)) {
      const off = aside(h.point),
        away = flat(h.point),
        length = to.subVectors(h.point, eye).length()
      if (off > K.wide || above(h.point) > K.high || away > (off <= K.cone ? far : beside)) continue
      const score = away * (1 + off) - (h.id === target ? 0.3 : 0)
      if (score < least && !(length > 0.3 && ctx.world.ray(eye, to.multiplyScalar(1 / length), length - 0.2))) {
        least = score
        best = h
      }
    }
    return best
  }
  function strike(b: Body): boolean {
    b.eye(eye)
    b.look(dir)
    const best = choose(NEAR, K.reach, K.reach)
    if (!best) return false
    at.copy(best.point)
    target = best.id
    struck = t
    ctx.zombies.damage(best, K.damage, { weapon: 'knife', dir: shot.ring().copy(dir), push: K.push, by: 'melee' })
    ctx.fx.hitStop(K.stop)
    b.kick(-0.012, 0.012 * side)
    b.shake(0.011, 0.16)
    b.punch(0.02, 0.008 * side)
    return true
  }
  return {
    get time() {
      return t
    },
    get side() {
      return side
    },

    get struck() {
      return struck
    },

    get at() {
      return target >= 0 ? at : null
    },
    reset() {
      t = struck = target = -1
      cut = false
    },

    start(b) {
      if (t >= 0 && t < K.ready) return false
      t = 0
      cut = false
      side = -side
      struck = target = -1
      b.eye(eye)
      b.look(dir)
      const near = choose(FAR, K.find, K.beside)
      b.steady(K.all)
      if (near) {
        target = near.id
        at.copy(near.point)
        const far = flat(at),
          way = clamp(far - K.keep, 0, K.lunge)
        if (way > 0.02) {
          const v = way / LUNGE / far
          b.dash((at.x - eye.x) * v, (at.z - eye.z) * v, K.dash)
        }
      }
      return true
    },
    step(dt, b) {
      if (t < 0) return
      t += dt
      if (!cut && t >= K.hit) {
        cut = true
        const hit = strike(b)
        if (!hit) {
          target = -1
          const wall = ctx.world.ray(eye, dir, K.reach)
          if (wall) {
            ctx.bus.emit('weapon:impact', {
              point: shot.ring().copy(wall.point),
              normal: shot.ring().copy(wall.normal),
              surface: wall.surface,
              weapon: 'knife',
            })
            b.shake(0.005, 0.1)
          }
        }
        ctx.bus.emit('melee', { hit })
      } else if (cut && struck < 0 && t < K.hit + K.late && strike(b)) ctx.bus.emit('melee', { hit: true })
      if (t >= K.all) t = -1
    },
  }
}
