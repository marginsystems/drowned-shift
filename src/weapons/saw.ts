// The saw: an engine, a chain that runs, and somebody on the bar.
//
// It does not hit, it stays. Whoever the bar has got is held on it (zombies.pin) and loses a little ten times a second until it is through, while the tank empties.
// Its state is on the clock of the simulation. The shaking and the links of the chain are only for the picture.
import * as THREE from 'three'
import { STEP, type Ctx, type Motor, type WeaponId, type ZombieHit } from '../contract.ts'
import type { Body } from '../player/index.ts'
import { clamp, ease, smooth } from '../player/spring.ts'
import { SAW as K } from './blades.ts'
import { createChain, type Chain } from './chain.ts'
import { createGore } from './gore.ts'
import type { Shot } from './shot.ts'
import type { Tool } from './tool.ts'

const ID: WeaponId = 'saw'
const RUN = (Math.ceil(K.dash / STEP) - 0.75) * STEP
/** Seconds between two sprays of sparks off a wall. */
const SPARKS = 0.11
/** How far it shakes in the hands: idling, running, in somebody. Metres, and radians for each of them. */
const SHAKE = { idle: 0.0007, run: 0.0013, bite: 0.0026, turns: 2.6 }

export function createSaw(ctx: Ctx, shot: Shot): Tool & { readonly motor: Motor; readonly biting: boolean } {
  const gore = createGore(ctx.settings, [-0.27, -0.4, -0.055, 0.02])
  const motor: Motor = { weapon: ID, on: false, rev: 0, load: 0, starts: 0 }
  const eye = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    to = new THREE.Vector3(),
    blow = new THREE.Vector3()
  let chain: Chain | null = null
  /** Who is on the bar: since when, and when the last tooth was in them. */
  const who = new Int32Array(4).fill(-1),
    since = new Float64Array(4),
    last = new Float64Array(4)
  // wait: seconds until the engine has caught. tooth: until the next bite. thrust: seconds into the push forward, negative while there is none. again: until the next.
  let wait = 0,
    tooth = 0,
    thrust = -1,
    again = 0,
    fresh = false,
    flat = 0,
    grind = 0,
    sparks = 0,
    hold = 0,
    holds = -1,
    time = 0,
    seen = 0,
    went = 0,
    dried = false

  const along = (p: THREE.Vector3) => Math.hypot(p.x - eye.x, p.z - eye.z)
  const beside = (p: THREE.Vector3) => {
    const x = p.x - eye.x,
      z = p.z - eye.z
    return Math.abs(Math.atan2(dir.x * z - dir.z * x, dir.x * x + dir.z * z))
  }
  const above = (p: THREE.Vector3) => Math.abs(Math.atan2(p.y - eye.y, along(p)) - Math.asin(clamp(dir.y, -1, 1)))
  const walled = (p: THREE.Vector3) => {
    const l = to.subVectors(p, eye).length()
    return l > 0.3 && !!ctx.world.ray(eye, to.multiplyScalar(1 / l), l - 0.2)
  }

  /** Seconds that the chain has been in this one without a break. */
  function been(id: number): number {
    let i = who.indexOf(id)
    if (i >= 0 && ctx.now - last[i]! < 0.25) {
      last[i] = ctx.now
      return ctx.now - since[i]!
    }
    if (i < 0) {
      i = 0
      for (let k = 1; k < who.length; k++) if (last[k]! < last[i]!) i = k
    }
    who[i] = id
    since[i] = last[i] = ctx.now
    return 0
  }
  function left(id: number): number {
    for (const z of ctx.zombies.list) if (z.id === id) return z.health
    return Infinity
  }
  function push(b: Body) {
    thrust = 0
    again = K.again
    fresh = true
    b.steady(0.5)
    b.eye(eye)
    b.look(dir)
    ctx.bus.emit('weapon:swing', { weapon: ID, heavy: true, side: 1 })
    let best: ZombieHit | null = null,
      least = Infinity
    for (const h of ctx.zombies.near(eye, dir, Math.hypot(K.find, 0.8), 0.6)) {
      const away = along(h.point),
        off = beside(h.point)
      if (away > K.find || off > 0.5 || away * (1 + off) >= least || walled(h.point)) continue
      least = away * (1 + off)
      best = h
    }
    const far = best ? along(best.point) : 0,
      way = clamp(far - K.keep, 0, K.step)
    if (best && way > 0.02) {
      const v = way / RUN / far
      b.dash((best.point.x - eye.x) * v, (best.point.z - eye.z) * v, K.dash)
    }
  }
  /** One turn of teeth through whoever is on the bar. */
  function bite(b: Body, damage: number, head: number, most: number, shove: number): boolean {
    b.eye(eye)
    b.look(dir)
    let bodies = 0
    const straight = ctx.zombies.ray(eye, dir, K.reach + 0.35),
      wide = K.wide + flat * 0.25
    for (const h of ctx.zombies.near(eye, dir, Math.hypot(K.reach, 1.4), 1.2)) {
      if (bodies >= most) break
      const away = along(h.point)
      if (
        away > K.reach ||
        beside(h.point) > wide + (away < 0.8 ? 0.4 : 0) ||
        above(h.point) > K.high + (away < 0.7 ? 0.5 : 0) ||
        walled(h.point)
      )
        continue
      let at = h
      for (const q of straight) if (q.id === h.id) at = q
      // The bar holds one where it has got in: not nearer than the engine, not further than its tip. Whoever walks on pushes one along.
      const n = bodies++,
        k = clamp(away, K.near, K.far) / Math.max(away, 0.2)
      ctx.zombies.pin?.(
        h.id,
        to.set(eye.x + (h.point.x - eye.x) * k, h.point.y, eye.z + (h.point.z - eye.z) * k),
        K.holds,
      )
      // The chain runs away from the engine on top and comes back below: it pulls down and to the side what it tears off.
      blow.set(dir.x * 0.5 - dir.z * 0.55, -0.45, dir.z * 0.5 + dir.x * 0.55).normalize()
      let much =
        damage * (fresh ? K.first : 1) * (at.part === 'head' ? head : at.part === 'torso' ? 1 : 0.8) * (n ? 0.7 : 1)
      if (been(h.id) < K.through) much = Math.min(much, left(h.id) * 0.6) // never all of it
      ctx.zombies.damage(at, much, { weapon: ID, dir: shot.ring().copy(blow), push: shove, by: 'melee', severs: true })
    }
    if (bodies) {
      fresh = false
      gore.add(0.035)
      if (!ctx.settings.fewerFlashes) {
        b.shake(0.0045, 0.12)
        b.kick((((time * 7919) % 1) - 0.5) * 0.004, (((time * 6421) % 1) - 0.5) * 0.006)
      }
    }
    return bodies > 0
  }

  function still() {
    who.fill(-1)
    last.fill(0)
    motor.on = false
    motor.rev = motor.load = 0
    tooth = sparks = grind = flat = hold = again = 0
    thrust = holds = -1
    wait = K.catches
    fresh = dried = false
  }
  return {
    motor,
    red: gore.red,
    clearBlood: gore.reset,
    get biting() {
      return ctx.now - holds < 0.15
    },
    build(root) {
      chain ??= createChain(root)
    },
    dress(root) {
      gore.dress(root)
    },
    take() {
      still()
    },
    reset() {
      still()
      motor.starts = 0
      gore.reset()
    },
    step(dt, b, ask, gun, slot) {
      const { stats } = gun,
        dry = slot.mag <= 0
      time += dt
      again = Math.max(0, again - dt)
      if (thrust >= 0 && (thrust += dt) > K.lunge) {
        thrust = -1
        fresh = false
      }
      // Releasing and pulling again between teeth must not buy another bite or spray of sparks.
      tooth = Math.max(0, tooth - dt)
      sparks = Math.max(0, sparks - dt)
      // Whoever fills the tank of one that has run dry pulls the cord as well.
      if (dry) {
        motor.on = false
        wait = K.catches
      } else if (!motor.on && ask.ready && (wait -= dt) <= 0) {
        motor.on = true
        motor.starts++
        dried = false
      }
      if (ask.pull && dry) ctx.bus.emit('weapon:dry', { weapon: ID })
      if (motor.on && again <= 0 && ask.ready && (ask.hard || (ask.aim && ask.pull))) push(b)
      const runs = motor.on && ask.ready && (ask.held || thrust >= 0)
      motor.rev = clamp(motor.rev + dt * (runs ? K.up : -K.down), 0, motor.on ? 1 : motor.rev)
      if (!motor.on) motor.rev = Math.max(0, motor.rev - dt * K.down)
      flat = clamp(flat + (ask.aim && ask.ready ? dt : -dt) / 0.18, 0, 1)
      let into = 0
      if (runs) {
        b.steady(0.2)
        const was = slot.mag
        slot.mag = Math.max(0, slot.mag - dt * (K.burns + K.bites * motor.load))
        if (was > 0 && slot.mag <= 0 && !dried) {
          dried = true
          ctx.bus.emit('weapon:dry', { weapon: ID })
        }
        if (motor.rev >= K.cuts) {
          if (tooth <= 1e-9) {
            tooth = 60 / stats.rpm
            if (bite(b, stats.damage, stats.head, stats.pierce, gun.feel.push)) holds = ctx.now
          }
          if (ctx.now - holds < 0.15) into = 1
          else {
            b.eye(eye)
            b.look(dir)
            const wall = ctx.world.ray(eye, dir, 1.18)
            if (wall && wall.surface !== 'water') {
              into = 0.55
              grind = 0.12
              if (sparks <= 0) {
                sparks = SPARKS
                ctx.bus.emit('weapon:impact', {
                  point: shot.ring().copy(wall.point),
                  normal: shot.ring().copy(wall.normal),
                  surface: wall.surface,
                  weapon: ID,
                })
                if (!ctx.settings.fewerFlashes) b.shake(0.003, 0.1)
              }
            }
          }
        }
      }
      grind = Math.max(0, grind - dt)
      motor.load = ease(motor.load, into, into > motor.load ? 14 : 7, dt)
      hold = ease(hold, into >= 1 ? 1 : 0, 10, dt)
    },
    move(_n, f) {
      const g = f.gun,
        on = smooth(motor.rev),
        up = smooth(flat),
        p = thrust < 0 ? 0 : Math.sin(Math.PI * smooth(thrust / K.lunge)),
        calm = ctx.settings.fewerFlashes
      // Up and ahead when it runs, further when it is in somebody, and with a push all the way out. Held up it lies on its side, for a neck.
      g.z -= 0.035 * on + 0.035 * hold + 0.15 * p
      g.y += 0.02 * on + 0.03 * up + 0.025 * p
      g.x -= 0.03 * on + 0.05 * up
      g.rx += -0.03 * on + 0.03 * p
      g.ry += 0.04 * up
      g.rz += 0.62 * up
      if (!calm) {
        g.rx += Math.sin(seen * 8.3) * 0.022 * hold
        g.ry += Math.sin(seen * 5.1 + 1) * 0.018 * hold
        g.rz += Math.sin(seen * 6.7) * 0.02 * hold
      }
      f.part('lever', 0, 0, 0, 0.24 * on)
      const { model, arms } = f
      if (!model) return
      const much =
          !motor.on || calm
            ? 0
            : SHAKE.idle + (SHAKE.run - SHAKE.idle) * on + (SHAKE.bite - SHAKE.run) * Math.max(hold, motor.load * 0.6),
        a = seen * (74 + 96 * on)
      model.root.position.set(Math.sin(a) * much, Math.sin(a * 1.31 + 1) * much, Math.sin(a * 0.83 + 2) * much * 0.7)
      model.root.rotation.set(
        Math.sin(a * 1.13 + 0.6) * much * SHAKE.turns,
        Math.sin(a * 0.91) * much * SHAKE.turns * 0.6,
        Math.sin(a * 1.37 + 2) * much * SHAKE.turns * 1.4,
      )
      if (arms) {
        arms.lean('left', 0.04 * hold, 0, -(0.05 * on + 0.12 * p))
        arms.lean('right', 0, 0, -(0.03 * on + 0.1 * p))
      }
    },
    frame(dt, now, model) {
      gore.frame(dt)
      seen = now
      const fast = motor.on ? smooth((motor.rev - 0.12) / 0.6) : smooth(motor.rev)
      if (!model) return
      // At full speed whole links go by in a picture: then it is the band that one sees, and the links only shimmer through it. Idling it creeps now and then, as a worn clutch lets it.
      went =
        K.speed * motor.rev * (1 - 0.35 * motor.load) * dt +
        (motor.on ? Math.max(0, Math.sin(now * 2.1) - 0.72) * 0.35 * dt : 0)
      if (went > 0) chain?.run(went, fast)
    },
  }
}
