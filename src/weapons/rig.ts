import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { direction, type Body } from '../player/index.ts'
import { clamp, ease, lerp, smooth } from '../player/spring.ts'
import { pose, type Blow, type Hold, type Model, type Pose } from './assemble.ts'
import { handShadows } from './contact.ts'
import { createCycle, slide } from './cycle.ts'
import { createGlare } from './glare.ts'
import { PIVOT } from './grips.ts'
import type { Frame, Now } from './moves.ts'
import type { Reach } from './reach.ts'
import { createRecoil } from './recoil.ts'
import { GUN_FOV, SHOTS, inFront, uniforms } from './screen.ts'
import { createSway } from './sway.ts'

const LOOK = { pose: pose(-0.05, 0.035, -0.09, 0.2, 0.55, 0.12), long: 1.5 }

const SIDES = ['left', 'right'] as const

const SHOULDERS = {
  hip: { left: [-0.2, -0.3, -0.14], right: [0.2, -0.36, 0.05] },
  aim: { left: [-0.2, -0.36, -0.06], right: [0.15, -0.5, -0.05] },

  work: { left: [-0.2, -0.27, 0.06], right: [0.2, -0.27, 0.06] },
} satisfies Record<string, Record<'left' | 'right', [number, number, number]>>

const ELBOWS = { hold: 0.35, work: 0.75 }

const LEFT = new THREE.Vector3(-0.4, -0.56, -0.14),
  RIGHT = new THREE.Vector3(0.36, -0.46, 0.02)

const FOLLOW = 0.82,
  PULLED = 0.6

const APART = 0.34

const SINK = 2.6

const eased = (aimed: number) => 1 - (1 - aimed) ** 2

const QUICK = new Set(['bolt', 'hammer'])

const MATT = 0.3,
  DULL = 0.8

export interface Rig {
  root: THREE.Group
  arm: THREE.Group
  contact: THREE.IUniform<Float32Array>
  readonly model: Model | null
  readonly since: number
  readonly wide: number
  readonly share: number
  use(r: Reach): void
  show(next: Model | null): void
  kick(yaw: number, aimed: number, last?: boolean, more?: number): void
  jolt(blow: Blow, share?: number): void
  strike(at: keyof Hold['blows']): void
  admire(): void
  frame(dt: number, real: number, aimed: number, low: number, now: Now, move: (n: Now, f: Frame) => void): void
  contacts(): void
  seen(out: THREE.Vector3, what: 'muzzle' | 'eject'): boolean
  reset(): void
}

export function createRig(ctx: Ctx, body: () => Body): Rig {
  const root = new THREE.Group(),
    arm = new THREE.Group(),
    glare = createGlare(inFront(ctx.renderer.capabilities.reversedDepthBuffer))
  root.add(arm, glare.mesh)
  root.name = 'gun in hand'
  root.visible = false
  const shadows = handShadows(),
    recoil = createRecoil(),
    cycle = createCycle(recoil),
    sway = createSway()

  let loose = true,
    shotAt = -9
  let ride = 0,
    pushed = 0,
    ridden = 9
  let falls = 0
  let gaze = -1
  let whirl = 0,
    twirled = false
  let model: Model | null = null,
    reach: Reach | null = null,
    run = 0,
    tuck = 0,
    crouch = 0,
    busy = 0,
    time = 0,
    settle = true,
    tick = 1 / 60
  const eye = new THREE.Vector3(),
    look = new THREE.Vector3(),
    tip = new THREE.Vector3(),
    extra = pose(),
    soft = pose(),
    elbow = new THREE.Vector3(),
    unturn = new THREE.Quaternion()
  const HIP = [0, 0, 0, 0, 0, 0]
  const mover: Frame = {
    gun: extra,
    hip: HIP,
    part(name, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
      const p = model?.parts.get(name)
      if (p) {
        const w = p.want
        w[0] += x
        w[1] += y
        w[2] += z
        w[3] += rx
        w[4] += ry
        w[5] += rz
      }
    },
    hide(name, on) {
      if (name === 'ammo') {
        if (model) model.spent = on
        return
      }
      const p = model?.parts.get(name)
      if (p) p.hidden = on
    },
    hold(hand, name, k, x = 0, y = 0, z = 0) {
      const r = model?.hands.get(hand)?.by.get(name)
      if (r) {
        r.want = k
        r.off.set(x, y, z)
      }
      const s = model?.stiff.get(hand)?.get(name),
        w = model?.parts.get(hand)?.want
      if (s && w) {
        const t = s.to?.want
        w[0] += (s.by.x + x + (t ? t[0] : 0)) * k
        w[1] += (s.by.y + y + (t ? t[1] : 0)) * k
        w[2] += (s.by.z + z + (t ? t[2] : 0)) * k
      }
    },
    open(hand, k) {
      const h = model?.hands.get(hand)
      if (h) h.want = k
    },
    spin(angle) {
      whirl = angle
      twirled = true
    },
    swap(name, other, on) {
      const p = model?.parts.get(name),
        q = model?.parts.get(other)
      if (q) {
        q.hidden = !on
        if (p) p.hidden = on
      }
    },
  }

  function turnMetal() {
    if (!model) return
    const s = Math.sin(whirl),
      c = Math.cos(whirl),
      { y, z } = PIVOT
    model.metal.rotation.x = whirl
    model.metal.position.set(0, y - (y * c - z * s), z - (y * s + z * c))
  }

  function asSeen(node: THREE.Object3D): THREE.Vector3 {
    node.getWorldPosition(tip).applyMatrix4(ctx.camera.matrixWorldInverse)
    tip.x *= uniforms.gunView.value
    tip.y *= uniforms.gunView.value
    return tip
  }

  function contacts() {
    root.updateMatrixWorld(true)
    shadows.frame(ctx.camera.matrixWorldInverse, !!reach?.root.visible)
  }

  function jolt([z, up, roll]: Blow, share = 1) {
    recoil.jolt(z * share, up * share, roll * share)
  }

  function unsoften() {
    arm.position.x -= soft.x
    arm.position.y -= soft.y
    arm.position.z -= soft.z
    arm.rotation.x -= soft.rx
    arm.rotation.y -= soft.ry
    arm.rotation.z -= soft.rz
    for (const c in soft) soft[c as keyof Pose] = 0
  }

  function followCamera() {
    const cam = ctx.camera
    root.position.copy(cam.position)
    root.quaternion.copy(cam.quaternion)
    uniforms.gunView.value =
      Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(GUN_FOV) / 2)
  }

  function clear(m: Model) {
    for (const c in extra) extra[c as keyof Pose] = 0
    twirled = false
    for (const p of m.parts.values()) {
      p.want.fill(0)
      p.hidden = false
    }
    m.spent = false
    for (const h of m.hands.values()) {
      h.want = 0
      for (const r of h.reaches) r.want = 0
    }
  }

  function prepare(m: Model, now: Now) {
    mover.aspect = ctx.camera.aspect
    now.edgeLock = 0
    now.tuck = tuck
    mover.arms = reach?.knows(m.root.name) ? reach : null
    mover.model = m
    const o = m.hold.hip
    mover.out = m.hold.out
    HIP[0] = o.x
    HIP[1] = o.y
    HIP[2] = o.z
    HIP[3] = o.rx
    HIP[4] = o.ry
    HIP[5] = o.rz
  }

  function freeTheKnifeHand(m: Model, now: Now) {
    if (!now.cutting) return
    if (!mover.arms) {
      mover.hide('left', true)
      mover.hide('pinch', true)
    } else if (now.stage === 'in') {
      const held = m.parts.get('mag') ?? m.parts.get('round') ?? m.parts.get('shell')
      if (held) held.hidden = true
    }
  }

  function unwind(dt: number) {
    if (twirled || !whirl) return
    const home = whirl > Math.PI ? Math.PI * 2 : 0
    whirl = settle || Math.abs(whirl - home) < 0.02 ? 0 : ease(whirl, home, 26, dt)
  }

  function lookOver(dt: number, allowed: boolean) {
    if (gaze < 0) return
    gaze += dt
    if (gaze > LOOK.long || !allowed) {
      gaze = -1
      return
    }
    const t = smooth(gaze / 0.3) * smooth((LOOK.long - gaze) / 0.35),
      h = LOOK.pose
    for (const c in extra) {
      const k = c as keyof Pose
      extra[k] += h[k] * t
    }
    extra.rz += Math.sin(gaze * 3.4) * 0.12 * t
  }

  function holdStill(m: Model, now: Now) {
    if (!ctx.settings.fewerFlashes || now.stage !== 'none' || now.mag <= 0 || now.jam || m.root.name === 'harpoon')
      return
    for (const what of QUICK) m.parts.get(what)?.want.fill(0)
  }

  function drawParts(m: Model, now: Now, dt: number) {
    for (const [name, p] of m.parts) {
      const linked =
        (m.root.name === 'pump' && name !== 'body' && name !== 'left' && name !== 'right') ||
        (m.root.name === 'sidearm' && now.stage !== 'none' && (name === 'mag' || name === 'next'))
      const k =
          settle || linked || QUICK.has(name) || p.hidden || (!p.node.visible && name !== 'left')
            ? 1
            : 1 - Math.exp(-32 * dt),
        v = p.now
      for (let i = 0; i < 6; i++) v[i] += (p.want[i] - v[i]) * k
      p.node.position.set(p.home.x + v[0], p.home.y + v[1], p.home.z + v[2])
      p.node.rotation.set(p.turn.x + v[3], p.turn.y + v[4], p.turn.z + v[5])
      p.node.visible = !p.hidden
    }
    turnMetal()
    m.ammo?.show(!m.spent)
  }

  function drawHands(m: Model, now: Now, dt: number) {
    for (const [name, h] of m.hands) {
      h.press = now.since < (now.held ?? 0) ? 1 : 0
      elbow.copy(name === 'right' ? RIGHT : LEFT)
      for (const r of h.reaches) if (r.elbow) elbow.lerp(r.elbow, r.now)
      elbow.sub(arm.position).applyQuaternion(unturn.copy(arm.quaternion).invert())
      h.frame(dt, settle || m.parts.get(name)!.hidden, elbow, smooth((Math.abs(soft.rz) + Math.abs(soft.ry)) * 1.5))
    }
  }

  function soften(dt: number) {
    for (const c in soft) {
      const k = c as keyof Pose
      soft[k] = settle ? extra[k] : ease(soft[k], extra[k], 26, dt)
    }
  }

  function fallForward(h: Hold, dt: number, aimed: number) {
    if (falls <= 0 || (falls -= dt) > 0) return
    falls = 0
    ridden = 9
    recoil.drop()
    jolt(h.last.fall, lerp(1, 0.45, aimed))
  }

  function carry(b: Body, interval: number, dt: number) {
    ridden += dt
    if (ridden > interval * 1.35) ride = ease(ride, 0, 9, dt)
    pushed = ease(pushed, ride, 30, dt)
    run = ease(run, b.sprinting ? 1 : 0, b.sprinting ? 9 : 20, dt)
    crouch = ease(crouch, b.crouch, 10, dt)
  }

  function pullIn(b: Body, h: Hold, now: Now, dt: number) {
    direction(look, b.yaw, b.pitch)
    eye.copy(ctx.camera.position)
    const wall = ctx.world.ray(eye, look, h.length + 0.45),
      near = wall ? clamp((h.length + 0.4 - wall.distance) / (h.length * 0.8), 0, 1) : 0

    if (now.calm && now.lit) return
    tuck = ease(tuck, near, 12, dt)
    if (!near && tuck < 1e-3) tuck = 0
  }

  function light(m: Model) {
    const less = ctx.settings.fewerFlashes,
      fill = m.root.name === 'cleaver' ? 0.17 : 1
    uniforms.gunGloss.value = fill * (less ? MATT : lerp(1, DULL, tuck))
    uniforms.gunShots.value = less ? SHOTS.gentle : SHOTS.full
  }

  function place(m: Model, b: Body, now: Now, aimed: number, a: number, low: number) {
    const h = m.hold,
      free = 1 - aimed,
      heavy = 0.7 + h.length * 0.5
    const stride = b.strideDrawn * Math.PI,
      pace = Math.min(b.pace, 1.6) * lerp(1, 0.045, aimed)

    const foot = Math.abs(Math.sin(stride - 0.42)),
      thud = 1 + 0.7 * run * free
    const breath = Math.sin(time * 1.7),
      idle = lerp(1, 0.22, aimed)

    const s = m.sight,
      r = run * free,
      p = arm.position
    p.set(
      lerp(h.hip.x, -s.x, a) + (h.run.x - h.hip.x) * r,
      lerp(h.hip.y, -s.y, a) + (h.run.y - h.hip.y) * r,
      lerp(h.hip.z, -h.eye - s.z, a) + (h.run.z - h.hip.z) * r,
    )
    const over = h.over
    if (over) p.y -= Math.sin(over.tip) * over.at * a

    p.y -= Math.sin(a * Math.PI) * 0.012
    p.x +=
      Math.sin(stride) * 0.0085 * pace +
      sway.yaw.x * 0.34 * heavy * lerp(1, 0.03, a) +
      sway.aside.x * lerp(1, 0.04, a) +
      Math.sin(time * 0.9) * 0.0011 * idle
    p.y +=
      (foot - 1) * 0.0096 * thud * pace -
      sway.pitch.x * 0.3 * heavy * lerp(1, 0.04, a) +
      breath * 0.0014 * idle +
      sway.fall.x * lerp(1, 0.12, a) +
      Math.min(0, -Math.abs(sway.along.x)) * 0.5 * free -
      crouch * 0.006 * free
    p.z +=
      recoil.z +
      h.ride.back * pushed +
      (tuck * 0.13 * h.length) / 0.4 +
      Math.sin(stride * 2) * 0.003 * pace -
      sway.along.x * lerp(1, 0.1, a)

    const swing = m.root.name === 'machete' || m.root.name === 'cleaver' ? 0.24 : 1
    const sunk = low ** SINK,
      turn = Math.min(1, low * 2.2) * free * swing
    p.y += recoil.y
    p.y -= sunk * 0.34
    p.z += low * 0.05
    p.y -= tuck * 0.035
    p.x -= turn * 0.03
    p.x += soft.x
    p.y += soft.y
    p.z += soft.z
    arm.rotation.set(
      lerp(h.hip.rx, over?.tip ?? 0, a) +
        (h.run.rx - h.hip.rx) * r +
        recoil.rx +
        h.ride.up * pushed * free +
        sway.pitch.x * lerp(0.9, 0.04, a) -
        sunk * 0.6 +
        tuck * 0.62 +
        breath * 0.0022 * idle +
        (foot - 0.6) * 0.014 * thud * pace +
        (sway.fall.x * 1.2 - sway.along.x * 0.9) * free +
        soft.rx,
      lerp(h.hip.ry, 0, a) +
        (h.run.ry - h.hip.ry) * r +
        recoil.ry -
        sway.yaw.x * lerp(1.1, 0.04, a) +
        Math.sin(stride) * 0.011 * pace +
        turn * 0.72 +
        soft.ry,
      lerp(h.hip.rz, 0, a) +
        (h.run.rz - h.hip.rz) * r +
        recoil.rz -
        sway.yaw.x * lerp(1.6, 0.08, a) -
        sway.aside.x * 2.2 * free +
        Math.sin(stride) * 0.017 * pace +
        crouch * 0.05 * free +
        tuck * 0.12 +
        turn * 0.2 +
        soft.rz,
    )

    if (now.edgeLock) {
      const hold = now.edgeLock
      p.set(lerp(p.x, h.hip.x, hold), lerp(p.y, h.hip.y, hold), lerp(p.z, h.hip.z, hold))
      arm.rotation.set(arm.rotation.x * (1 - hold), arm.rotation.y * (1 - hold), arm.rotation.z * (1 - hold))
    }
  }

  function reachOut({ arms }: Reach, a: number) {
    for (const side of SIDES) {
      const x = SHOULDERS.hip[side],
        y = SHOULDERS.aim[side],
        z = SHOULDERS.work[side],
        out = lerp(ELBOWS.hold, ELBOWS.work, busy)
      arms[side].shoulder.set(
        lerp(lerp(x[0], y[0], a), z[0], busy),
        lerp(lerp(x[1], y[1], a), z[1], busy),
        lerp(lerp(x[2], y[2], a), z[2], busy),
      )
      arms[side].pole.set(side === 'left' ? -out : out, -1, 0).normalize()
    }
  }

  function drawArms(m: Model, now: Now, dt: number, fresh: boolean, a: number, low: number) {
    const work = now.stage === 'none' && m.hold.out !== undefined ? 0 : 1
    busy = fresh ? work : ease(busy, work, 9, dt)
    if (!reach) return
    reachOut(reach, a)
    reach.pull = now.since < (now.held ?? 0) ? 1 : fresh ? 0 : ease(reach.pull, 0, 22, dt)
    reach.frame(dt, m.root.name, m, arm, fresh, low ** SINK * 0.34)
  }

  return {
    root,
    arm,

    contact: shadows.uniform,
    contacts,
    jolt,
    use(r) {
      reach = r
      root.add(r.root)
      shadows.bind(r.arms)
    },
    get model() {
      return model
    },

    get since() {
      return ctx.now - shotAt
    },

    get wide() {
      return uniforms.gunView.value
    },
    show(next) {
      if (model) model.root.visible = false
      model = next
      settle = true
      cycle.clear()
      shotAt = -9
      if (next) {
        ride = pushed = falls = 0
        next.root.visible = true
        recoil.take(next.hold.kick)
      }
    },

    kick(yaw, aimed, last = false, more = 1) {
      if (!model) return

      gaze = -1
      if (whirl) {
        whirl = 0
        turnMetal()
      }
      unsoften()
      loose = ctx.now - shotAt >= APART
      shotAt = ctx.now
      if (ctx.settings.fewerFlashes) return
      aimed = eased(aimed)
      const k = model.hold.kick
      const hard =
          (last ? model.hold.last.kick : 1) * lerp(more, 1, aimed) * (loose ? 1 : FOLLOW) * lerp(1, PULLED, tuck),
        give = lerp(1, 0.55, aimed) * hard,
        rise = lerp(1, k.sights ?? 0.62, aimed) * hard
      recoil.show(k, aimed)
      const { z, y, rx, ry, rz } = recoil
      recoil.fire(k, give, rise, yaw, lerp(1, 0.55, aimed))
      cycle.fire(model.root.name, give * (1 - 0.7 * tuck))

      recoil.ahead(tick, k, aimed)
      arm.position.z += recoil.z - z
      arm.position.y += recoil.y - y
      arm.rotation.x += recoil.rx - rx
      arm.rotation.y += recoil.ry - ry
      arm.rotation.z += recoil.rz - rz
      ride += (1 - ride) * model.hold.ride.take
      ridden = 0
      falls = last ? model.hold.last.after : 0
      glare.fire(model.hold.glare, aimed, model.hold.bell)
    },

    strike(at) {
      if (model) jolt(model.hold.blows[at])
    },

    admire() {
      gaze = 0
    },
    reset() {
      gaze = -1
      recoil.anew()
      cycle.clear()
      sway.rest()
      run = tuck = crouch = ride = pushed = falls = 0
      ridden = 9
      loose = true
      shotAt = -9
      glare.clear()
    },

    get share() {
      return loose ? 1 : FOLLOW
    },

    frame(dt, real, aimed, low, now, move) {
      const b = body(),
        m = model
      followCamera()
      if (!m) {
        b.turned.yaw = b.turned.pitch = 0
        return
      }
      aimed = eased(aimed)
      time += dt
      if (dt > 0) tick = Math.min(dt, 1 / 30)
      clear(m)
      prepare(m, now)
      move(now, mover)
      freeTheKnifeHand(m, now)
      slide(m, now)
      unwind(dt)
      lookOver(dt, aimed <= 0 && low <= 0.5 && now.stage === 'none' && !b.sprinting)
      const wrist = m.parts.get('right')
      if (wrist) wrist.want[1] -= (m.hold.sink ?? 0) * aimed * (1 - tuck)
      holdStill(m, now)
      drawParts(m, now, dt)
      drawHands(m, now, dt)
      soften(dt)
      const fresh = settle,
        h = m.hold
      settle = false

      sway.step(dt, real, b, 0.7 + h.length * 0.5)
      fallForward(h, dt, aimed)
      cycle.step(now, dt)
      recoil.show(h.kick, aimed)
      carry(b, now.interval, dt)
      pullIn(b, h, now, dt)
      light(m)
      const a = aimed * (1 - tuck)
      place(m, b, now, aimed, a, low)
      drawArms(m, now, dt, fresh, a, low)
      contacts()
      glare.frame(dt, asSeen(m.muzzle), uniforms.gunView.value)
    },

    seen(out, what) {
      const node = model?.[what]
      if (!node || !root.visible) return false
      root.updateMatrixWorld(true)
      out.copy(asSeen(node)).applyMatrix4(ctx.camera.matrixWorld)
      return true
    },
  }
}
