import * as THREE from 'three'
import type { Ctx, ZombieHit } from '../contract.ts'
import type { Body } from '../player/index.ts'
import { clamp, smooth } from '../player/spring.ts'
import { STEP } from '../contract.ts'
import { CHOP, SWING } from './blades.ts'
import { CARRY, CROSSCUT, PORTRAIT, RETURN, SPLIT } from './cleaver.ts'
import { createEdge } from './edge.ts'
import { createGore } from './gore.ts'
import type { Key } from './reach.ts'
import { inFront } from './rig.ts'
import type { Shot } from './shot.ts'
import { createSmear } from './smear.ts'
import {
  ACROSS as SLASH,
  BACK as UP,
  DOWN as CHOP_DOWN,
  RAISED,
  READY as HIGH,
  bearing,
  facing,
  follow,
  hold,
  simple,
  type Mark,
} from './strokes.ts'
import type { Tool } from './tool.ts'

const RUN = (Math.ceil(SWING.dash / STEP) - 0.75) * STEP

const CALM = 0.75

const LOW = 0.09

const LEFT: Record<'slash' | 'back' | 'heavy' | 'raised', readonly Key[]> = {
  slash: [
    { t: 0, take: 'gun', open: 0.42 },
    { t: 0.07, take: 'fore', open: 0.42 },
    { t: 0.13, take: 'fore', open: 0.42 },
    { t: 0.24, take: 'aft', open: 0.42 },
    { t: 0.36, take: 'aft', open: 0.42 },
    { t: 0.62, take: 'gun', open: 0.42 },
  ],
  back: [
    { t: 0, take: 'gun', open: 0.42 },
    { t: 0.08, take: 'aft', open: 0.42 },
    { t: 0.13, take: 'aft', open: 0.42 },
    { t: 0.26, take: 'fore', open: 0.42 },
    { t: 0.38, take: 'fore', open: 0.42 },
    { t: 0.62, take: 'gun', open: 0.42 },
  ],
  heavy: [
    { t: 0, take: 'gun', open: 0.42 },
    { t: 0.2, take: 'fore', open: 0.42 },
    { t: 0.34, take: 'fore', open: 0.42 },
    { t: 0.46, take: 'aft', open: 0.42 },
    { t: 0.66, take: 'aft', open: 0.42 },
    { t: 1.02, take: 'gun', open: 0.42 },
  ],
  raised: [
    { t: 0, take: 'gun', open: 0.42 },
    { t: 1, take: 'fore', open: 0.42 },
  ],
}

export function createMachete(
  ctx: Ctx,
  shot: Shot,
  wide: () => number,
  ID: 'cleaver' | 'machete' = 'machete',
): Tool & { readonly time: number } {
  const short = ID === 'cleaver',
    K = short ? CHOP : SWING,
    edge = short ? createEdge(ctx) : null
  const READY = short ? CARRY : HIGH,
    ACROSS = short ? CROSSCUT : SLASH,
    BACK = short ? RETURN : UP,
    DOWN = short ? SPLIT : CHOP_DOWN
  const gore = createGore(ctx.settings, short ? [-0.049, -0.224, -0.099, 0.002] : undefined)
  const smear = createSmear(inFront(ctx.renderer.capabilities.reversedDepthBuffer), short ? 0.234 : 0.56),
    before = (at: number, out: Float64Array) => {
      follow(marks, first, at, out)
    }
  const eye = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    to = new THREE.Vector3(),
    ray = new THREE.Vector3(),
    blow = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    hip = new THREE.Vector3()

  const now = hold(READY, new Float64Array(9)),
    first = hold(READY, new Float64Array(9)),
    was = new Float64Array(9),
    rest = new Float64Array(9),
    shown = new Float64Array(9)

  const cut: number[] = []

  let t = -1,
    previous = 0,
    drawn = -1,
    side: 1 | -1 = -1,
    heavy = false,
    marks: readonly Mark[] = ACROSS,
    asked = 9,
    hard = false,
    up = 0,
    upBefore = 0,
    drag = 0,
    bodies = 0,
    last = 0,
    said = false,
    look = 0

  let went = 0,
    rose = 0,
    wentFirst = 0,
    roseFirst = 0,
    carry = 1,
    carryFirst = 1
  let playing = false,
    left = LEFT.raised,
    when = 0

  function framing(at: number) {
    const k = heavy ? K.heavy : K.slash
    return carryFirst * (1 - smooth(clamp(at / k.from, 0, 1))) + smooth(clamp((at - k.next) / (k.all - k.next), 0, 1))
  }
  function display(out: Float64Array, across: number, high: number, offset: number) {
    if (ctx.settings.fewerFlashes) {
      for (let c = 0; c < 9; c++) {
        const r = READY[c + 1]
        out[c] = r + ((ACROSS[4][c + 1] - r) * across + (RAISED[c + 1] - r) * high) * CALM - (c === 1 ? LOW : 0)
      }
    }
    if (short) {
      const amount = clamp((1.1 - ctx.camera.aspect) / 0.64, 0, 1) * (ctx.settings.fewerFlashes ? 1 : offset)
      for (let c = 0; c < 9; c++) out[c] += (PORTRAIT[c] - READY[c + 1]) * amount
    }
  }
  function present(at: number, out: Float64Array) {
    const k = heavy ? K.heavy : K.slash
    follow(marks, first, at, out)
    display(out, simple(k, at, side, wentFirst), roseFirst * (1 - smooth(clamp(at / k.to, 0, 1))), framing(at))
  }

  const flat = (p: THREE.Vector3) => Math.hypot(p.x - eye.x, p.z - eye.z)

  const beside = (p: THREE.Vector3) => {
    const x = p.x - eye.x,
      z = p.z - eye.z
    return Math.atan2(dir.x * z - dir.z * x, dir.x * x + dir.z * z)
  }
  const above = (p: THREE.Vector3) => Math.atan2(p.y - eye.y, flat(p)) - Math.asin(clamp(dir.y, -1, 1))
  const walled = (p: THREE.Vector3) => {
    const l = to.subVectors(p, eye).length()
    return l > 0.3 && !!ctx.world.ray(eye, to.multiplyScalar(1 / l), l - 0.2)
  }

  function start(b: Body, down: boolean) {
    edge?.reset()
    heavy = down
    side = down ? 1 : side === 1 && t >= 0 ? -1 : 1
    marks = down ? DOWN : side === 1 ? ACROSS : BACK
    first.set(now)
    carryFirst = carry
    wentFirst = went
    roseFirst = rose
    t = down ? K.heavy.raised * smooth(up) : 0
    drawn = t
    asked = 9
    hard = false
    cut.length = 0
    bodies = 0
    drag = 0
    said = false
    b.steady(down ? 0.7 : 0.45)
    b.eye(eye)
    b.look(dir)
    ctx.bus.emit('weapon:swing', { weapon: ID, heavy, side })

    let best: ZombieHit | null = null,
      least = Infinity
    for (const h of ctx.zombies.near(eye, dir, Math.hypot(K.find, 0.8), 0.6)) {
      const off = Math.abs(beside(h.point)),
        away = flat(h.point)
      if (away > K.find || off > 0.5 || Math.abs(above(h.point)) > 0.8 || away * (1 + off) >= least || walled(h.point))
        continue
      least = away * (1 + off)
      best = h
    }
    const far = best ? flat(best.point) : 0,
      way = clamp(far - K.keep, 0, K.step)
    if (best && way > 0.02) {
      if (short) {
        const v = way / RUN / Math.max(0.01, Math.hypot(dir.x, dir.z))
        b.dash(dir.x * v, dir.z * v, K.dash)
      } else {
        const v = way / RUN / far
        b.dash((best.point.x - eye.x) * v, (best.point.z - eye.z) * v, K.dash)
      }
    }
  }

  function meets(h: ZombieHit): ZombieHit {
    const off = beside(h.point),
      l = flat(h.point)
    if (l < 0.25) return h

    const drop = Math.abs(off) < 0.16 ? 0 : -0.1 - 0.1 * off * -side
    for (const tilt of [drop, drop - 0.12, drop - 0.3, drop + 0.14]) {
      const pitch = clamp(Math.asin(clamp(dir.y, -1, 1)) + tilt, -1.4, 1.4),
        c = Math.cos(pitch)
      ray.set(((h.point.x - eye.x) / l) * c, Math.sin(pitch), ((h.point.z - eye.z) / l) * c)
      for (const q of ctx.zombies.ray(eye, ray, K.reach + 0.5)) if (q.id === h.id) return q
    }
    return h
  }
  function strike(b: Body, found: ZombieHit, damage: number, head: number, push: number, through: number) {
    const h = edge ? found : meets(found),
      n = bodies++
    cut.push(h.id)

    if (heavy) blow.set(dir.x, -0.35, dir.z)
    else
      blow.set(dir.x * 0.55 - dir.z * -side * 0.85, short ? -0.46 * side : -0.12, dir.z * 0.55 + dir.x * -side * 0.85)
    const much =
      damage * (heavy ? K.hard : 1) * (h.part === 'head' ? head : h.part === 'torso' ? 1 : 0.8) * through ** n
    ctx.zombies.damage(h, much, {
      weapon: ID,
      dir: shot.ring().copy(blow.normalize()),
      push: heavy ? K.throws : push,
      by: 'melee',
      severs: true,
    })
    ctx.fx.hitStop(heavy ? K.crash : n ? K.more : K.stop)
    drag = K.sticks
    gore.add(heavy ? 0.2 : 0.11)
    if (ctx.settings.fewerFlashes) return
    if (heavy) {
      b.kick(-0.03, 0)
      b.shake(0.016, 0.2)
      b.punch(0.03, 0)
    } else {
      b.kick(-0.006, (0.016 * side) / (n + 1))
      b.shake(0.009, 0.13)
      b.punch(0.016, 0.011 * side)
    }
  }

  function sweep(
    b: Body,
    from: number,
    end: number,
    gun: { damage: number; head: number; pierce: number },
    push: number,
    through: number,
  ) {
    const lo = Math.min(from, end) - K.pad,
      hi = Math.max(from, end) + K.pad
    for (const h of ctx.zombies.near(eye, dir, Math.hypot(K.reach, 1.4), 1.35)) {
      if (bodies >= gun.pierce) return
      const off = beside(h.point),
        away = flat(h.point)
      if (cut.includes(h.id) || away > K.reach || Math.abs(above(h.point)) > K.high + (away < 0.7 ? 0.5 : 0)) continue

      const width = Math.atan2(0.2, Math.max(0.3, away))
      if (off + width < lo || off - width > hi || walled(h.point)) continue
      strike(b, h, gun.damage, gun.head, push, through)
    }
  }

  return {
    red: gore.red,
    clearBlood: gore.reset,
    get time() {
      return t
    },
    dress(root) {
      gore.dress(root)
      root.add(smear.mesh)
    },
    take() {
      edge?.reset()
      t = drawn = -1
      asked = 9
      hard = false
      up = upBefore = 0
      hold(READY, now)
    },
    reset() {
      edge?.reset()
      t = drawn = -1
      asked = 9
      hard = false
      up = upBefore = 0
      side = -1
      carry = carryFirst = 1
      gore.reset()
      hold(READY, now)
    },
    step(dt, b, ask, gun, _slot) {
      upBefore = up
      asked += dt
      drag = Math.max(0, drag - dt)
      if (ask.pull || ask.hard) {
        asked = 0
        hard = ask.hard || ask.aim
      }
      const free = ask.ready && (t < 0 || t >= (heavy ? K.heavy.next : K.slash.next)),
        wants = asked <= K.early || ask.held
      if (free && wants) start(b, asked <= K.early ? hard : ask.aim)
      up = clamp(up + (ask.aim && ask.ready && t < 0 ? dt / 0.16 : -dt / (t >= 0 ? 0.08 : 0.22)), 0, 1)
      if (edge && !ask.ready) {
        t = -1
        edge.reset()
      }
      if (t < 0) return
      const k = heavy ? K.heavy : K.slash,
        before = t
      previous = t
      t += dt * (drag > 0 ? K.drag : 1)
      if (edge && t > k.from && before < k.to && bodies < (heavy ? 1 : gun.stats.pierce)) {
        b.eye(eye)
        b.look(dir)
        const checkWall = !bodies && !said && t >= (k.from + k.to) / 2
        if (checkWall) said = true
        const h = edge.trace(eye, dir, Math.max(k.from, before), Math.min(t, k.to), present, cut, checkWall)
        if (h) {
          t = edge.contact
          strike(b, h, gun.stats.damage, gun.stats.head, gun.feel.push, gun.feel.through)
        }
      } else if (!edge && t > k.from && before < k.to) {
        b.eye(eye)
        b.look(dir)
        const wideness = wide()
        if (before <= k.from) {
          follow(marks, first, k.from, was)
          last = heavy ? 0 : bearing(was, 0.4, wideness)
        }
        follow(marks, first, Math.min(t, k.to), was)
        const next = heavy ? 0 : bearing(was, 0.4, wideness)
        sweep(
          b,
          last,
          next,
          { damage: gun.stats.damage, head: gun.stats.head, pierce: heavy ? 1 : gun.stats.pierce },
          gun.feel.push,
          gun.feel.through,
        )
        last = next

        if (!bodies && !said && t > (k.from + k.to) / 2) {
          said = true
          const wall = ctx.world.ray(eye, dir, Math.min(K.reach, 1.2))
          if (wall) {
            ctx.bus.emit('weapon:impact', {
              point: shot.ring().copy(wall.point),
              normal: shot.ring().copy(wall.normal),
              surface: wall.surface,
              weapon: ID,
            })
            if (!ctx.settings.fewerFlashes) b.shake(0.006, 0.12)
            drag = K.sticks
          }
        }
      }
      if (t >= k.all) {
        t = -1
        hard = false
      }
    },
    frame(dt, at) {
      gore.frame(dt)
      look = at
      playing = true
    },
    move(n, f) {
      if (!playing) {
        f.arms?.hand('left', left, when)
        smear.clear()
        return
      }
      playing = false
      const a = clamp(ctx.now > 0 ? (look - ctx.now) / STEP : 0, 0, 1),
        lift = smooth(upBefore + (up - upBefore) * a)

      drawn =
        t < 0
          ? -1
          : !edge
            ? t + a * STEP * (drag > 0 ? K.drag : 1)
            : edge.contact === t
              ? t
              : previous + a * (t - previous)
      if (drawn >= 0) follow(marks, first, drawn, now)
      else {
        hold(READY, rest)
        for (let c = 0; c < 9; c++) now[c] = rest[c] + (RAISED[c + 1] - rest[c]) * lift
      }
      const { arms } = f
      if (!arms || !f.model) return

      const calm = ctx.settings.fewerFlashes,
        k = heavy ? K.heavy : K.slash,
        h = f.hip!
      hip.set(h[0], h[1], h[2])
      if (drawn < 0) {
        went = 0
        rose = lift
      } else {
        went = simple(k, drawn, side, wentFirst)
        rose = roseFirst * (1 - smooth(clamp(drawn / k.to, 0, 1)))
      }
      carry = drawn < 0 ? 1 - lift : framing(drawn)
      shown.set(now)
      display(shown, went, rose, carry)
      if (edge && drawn >= 0) {
        n.edgeLock =
          smooth(clamp((drawn - k.from + 0.08) / 0.08, 0, 1)) * (1 - smooth(clamp((drawn - k.to) / 0.11, 0, 1)))
        edge.seat(shown, 1 - smooth(clamp((drawn - edge.contact) / 0.025, 0, 1)))
      }
      f.model.root.position.set(shown[0] - hip.x, shown[1] - hip.y, shown[2] - hip.z)
      f.model.root.quaternion.copy(facing(shown, turn))

      smear.draw(
        before,
        drawn,
        shown,
        turn,
        drawn < 0 || calm
          ? 0
          : smooth(clamp((drawn - k.from + 0.03) / 0.03, 0, 1)) * (1 - smooth(clamp((drawn - k.to) / 0.05, 0, 1))),
        wide(),
      )

      arms.lean('right', (shown[0] - READY[1]) * 0.42, (shown[1] - READY[2]) * 0.3, (shown[2] - READY[3]) * 0.75)
      arms.lean('left', (shown[0] - READY[1]) * 0.18, 0, -(shown[2] - READY[3]) * 0.4)
      left = calm || drawn < 0 ? LEFT.raised : heavy ? LEFT.heavy : side === 1 ? LEFT.slash : LEFT.back
      when = calm ? 0 : drawn < 0 ? lift : short && !heavy ? (drawn * SWING.slash.all) / CHOP.slash.all : drawn
      arms.hand('left', left, when)
      n.part = 0
    },
  }
}
