import * as THREE from 'three'
import { B, BODY, BONES } from '../bones.ts'
import { clasp, follow, lean } from '../clasp.ts'
import type { Crowd } from '../crowd.ts'
import { smooth } from '../ease.ts'
import type { Doing } from '../face.ts'
import { fall } from '../fall.ts'
import { Heap, held as lies, wake } from '../heap.ts'
import { place, sample, solve, type Rig } from '../motion.ts'
import { eyes } from '../scare.ts'
import { mul, turn } from '../turns.ts'
import type { SimCtx } from './context.ts'
import { Mode, type Drowned } from './drowned.ts'
import { createFeet } from './feet.ts'
import { createGaze, relax } from './gaze.ts'
import { createLanding } from './land.ts'
import { createLayers } from './layers.ts'
import { createReaching } from './reach.ts'
import type { Roster } from './roster.ts'
import type { Voice } from './voice.ts'

const DOING: Doing = { alive: true, attack: false, stare: false, hurt: false, feign: false, pace: 0 },
  V = new THREE.Vector3(),
  Q = new Float32Array(4)

function mouth(z: Drowned, much: number) {
  turn(z.face.jaw * much, 0, 0, Q, 0)
  mul(z.wq, B.jaw * 4, Q, 0, z.wq, B.jaw * 4)
}

function turnOver(z: Drowned, pitch: number, high: number) {
  const q = z.wq,
    p = z.wp,
    s = Math.sin(pitch),
    c = Math.cos(pitch),
    x0 = p[0],
    y0 = p[1],
    z0 = p[2]
  Q[0] = Math.sin(pitch / 2)
  Q[1] = Q[2] = 0
  Q[3] = Math.cos(pitch / 2)
  for (let i = 0; i < BONES; i++) {
    mul(Q, 0, q, i * 4, q, i * 4)
    const y = p[i * 3 + 1] - y0,
      w = p[i * 3 + 2] - z0
    p[i * 3] -= x0
    p[i * 3 + 1] = high + y * c - w * s
    p[i * 3 + 2] = y * s + w * c
  }
}

function evenFingers(wq: Float32Array) {
  for (let i = BODY * 4; i < BONES * 4; i += 4) {
    const n = 1 / Math.sqrt(wq[i] * wq[i] + wq[i + 1] * wq[i + 1] + wq[i + 2] * wq[i + 2] + wq[i + 3] * wq[i + 3])
    wq[i] *= n
    wq[i + 1] *= n
    wq[i + 2] *= n
    wq[i + 3] *= n
  }
}

const sleeps = (z: Drowned) => z.fall.on && z.fall.asleep && !z.fall.pin && z.grabs <= 0 && z.feign !== 2

const onlyFalls = (z: Drowned) =>
  !z.alive &&
  z.fall.on &&
  z.fall.time > z.fall.limp &&
  !z.fall.asleep &&
  !z.fall.pin &&
  !z.snap &&
  z.feign === 0 &&
  z.grabs <= 0 &&
  z.slips <= 0 &&
  z.clasp.since >= 9

function advance(z: Drowned, dt: number) {
  const c = z.clip,
    walks = (z.mode === Mode.Chase || z.mode === Mode.Approach) && c.loop && c.travel > 0.05
  z.at += dt * z.rate * (walks ? z.impact.drive : 1)
  if (c.loop && z.at > c.seconds * 64) z.at -= c.seconds * 64
  const soles = sample(c, z.at, z.shown)
  z.fadeIn.apply(z.shown, dt)
  return soles
}

function dry(z: Drowned, dt: number) {
  const outside = z.mode <= Mode.Pull || (z.win !== null && z.mode === Mode.Climb && z.since < z.until * 0.6)
  z.moon = outside ? 1 : Math.max(0, z.moon - dt * 1.2)
}

function slide(z: Drowned, dt: number) {
  if (z.slips <= 0) return
  const wp = z.wp
  if (z.slips === 1) for (let i = 0; i < z.slip.length; i++) z.slip[i] = z.pp[i] - wp[i]
  const k = smooth(z.slips)
  for (let i = 0; i < z.slip.length; i++) wp[i] += z.slip[i] * k
  z.slips = Math.max(0, z.slips - dt * 3)
}

export function createPosing(
  ctx: SimCtx,
  rig: Rig,
  { list }: Roster,
  voice: Voice,
  crowd: Crowd,
): (z: Drowned, dt: number) => void {
  const heap = new Heap(),
    layers = createLayers(ctx),
    gaze = createGaze(ctx),
    feet = createFeet(ctx, voice),
    reaching = createReaching(ctx, rig, crowd),
    landed = createLanding(ctx)

  function wear(z: Drowned, dt: number) {
    const m = z.mode,
      d = DOING
    d.alive = z.alive
    d.attack = m === Mode.Attack || m === Mode.Pull || z.feign === 2
    d.stare = m === Mode.Stare
    d.hurt = m === Mode.Stagger
    d.feign = z.feign === 1
    d.pace = Math.min(1, z.going / 5)
    z.face.step(z, d, ctx.now, dt)
  }

  function trail(z: Drowned, dt: number, still = false) {
    z.swings.step(
      rig.bodies[z.body],
      z.size,
      z.wq,
      z.wp,
      z.fall.on && z.fall.floor[0] > -1e8 ? z.fall.floor[0] : z.position.y,
      dt,
      still,
      z.fall.on,
    )
  }

  function watchWithEyes(z: Drowned, dt: number) {
    const e = ctx.player.eye(V)
    eyes(z, e.x, e.y, e.z, dt)
  }

  function keepLying(z: Drowned, dt: number) {
    z.pq.set(z.wq)
    z.pp.set(z.wp)
    for (let i = 0; i < 4; i++) z.wq[B.jaw * 4 + i] = z.wq[B.head * 4 + i]
    mouth(z, 1)
    if (z.feign) watchWithEyes(z, dt)
    trail(z, dt, true)
  }

  function keepFalling(z: Drowned, dt: number) {
    z.pq.set(z.wq)
    z.pp.set(z.wp)
    heap.gather(z, list)
    fall(z.fall, rig, rig.bodies[z.body], ctx.world, z.wq, z.wp, dt, ctx.player.position, heap)
    if (z.fall.fell) landed(z)
    evenFingers(z.wq)
    mouth(z, 1)
    z.brow = z.wp[B.head * 3 + 1]
    trail(z, dt)
    z.wounds.step(z.wq, dt)
  }

  function stand(z: Drowned, soles: number, dt: number) {
    const hung = z.perched || (z.fall.on && z.pitch !== 0),
      { wq, wp } = z
    layers(z, soles, hung, dt)
    const dip = z.dip + z.limbs.drop + z.brace * 0.1
    z.shown.p[1] -= dip
    solve(rig, rig.bodies[z.body], z.shown, z.layer, z.curlL, z.curlR, z.size, wq, wp)
    z.shown.p[1] += dip
    if (hung) turnOver(z, z.pitch, z.perch - (z.position.y + z.lift))
    return dip
  }

  function armsAndFeet(z: Drowned, soles: number, dip: number, s: number, co: number, dt: number) {
    const body = rig.bodies[z.body]
    reaching.hold(z, s, co, dt)
    reaching.showBroken(z)
    reaching.grope(z, s, co, dt)
    z.limbs.left.swing(z, rig, body, false)
    z.limbs.right.swing(z, rig, body, true)
    if (dip > 0.004) z.limbs.feet(z, dip * z.size)
    if (dt > 0) feet(z, z.perched ? 0 : soles, s, co, dt)
    z.limbs.land(z)
  }

  function fallDown(z: Drowned, dt: number) {
    if (z.fall.on) {
      if (!z.fall.asleep) heap.gather(z, list)
      const you = z.alive ? null : ctx.player.position
      fall(z.fall, rig, rig.bodies[z.body], ctx.world, z.wq, z.wp, dt, you, heap)
    }
    if (z.fall.fell) landed(z)
  }

  function move(z: Drowned, dt: number) {
    const { wq, wp } = z,
      hands = z.clasp,
      body = rig.bodies[z.body],
      a = z.yaw + Math.PI,
      s = Math.sin(a),
      co = Math.cos(a)
    if (!z.snap) {
      z.pq.set(wq)
      z.pp.set(wp)
    }
    const soles = advance(z, dt)
    dry(z, dt)
    const dip = stand(z, soles, dt)
    if (z.look > 0 && z.alive && !z.fall.on) gaze(z, s, co, dt)
    else relax(z, dt)

    const py = z.position.y + z.lift,
      brow = Math.fround(wp[B.head * 3 + 1] + py),
      pulls = z.holds && z.mode === Mode.Pull && z.alive
    follow(hands, pulls ? (ctx.stations?.grip?.(z.id) ?? null) : null, dt)
    lean(hands, wq, wp)
    armsAndFeet(z, soles, dip, s, co, dt)
    place(wq, wp, z.position.x, py, z.position.z, a)
    fallDown(z, dt)
    if (hands.since < 9) clasp(hands, rig, body, z.size, wq, wp, z.position, s, co, dt)
    reaching.grab(z, dt)
    reaching.keepApart(z, dt)
    reaching.weigh(z, s, co, dt)
    if (!z.fall.on) z.fall.elbows.step(wq, wp, z.snap)
    slide(z, dt)
    if (z.alive) watchWithEyes(z, dt)
    mouth(z, 1 - z.grabs)
    z.brow = hands.ahead || hands.up || hands.bow ? brow : wp[B.head * 3 + 1]
    if (z.snap) z.swings.reset()
    trail(z, dt)
    z.wounds.step(wq, dt)
    if (z.snap) {
      z.pq.set(wq)
      z.pp.set(wp)
      z.snap = false
    }
  }

  return function pose(z, dt) {
    wear(z, dt)
    if (z.fall.on) {
      z.fall.pin = z.pinned > ctx.now ? z.pin : null
      if (z.fall.asleep && !lies(z.fall)) wake(z.fall)
    }
    if (sleeps(z)) keepLying(z, dt)
    else if (onlyFalls(z)) keepFalling(z, dt)
    else move(z, dt)
  }
}
