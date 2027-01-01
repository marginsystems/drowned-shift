import * as THREE from 'three'
import { STEP, type ZombieHit } from '../../contract.ts'
import { B, BODY, BONES } from '../bones.ts'
import type { How } from '../contact.ts'
import { begin as startFall, faceUp, type Hurt } from '../fall.ts'
import { Pose, sample, solve, travel, type Clip, type Rig } from '../motion.ts'
import { DOWN, HEIGHT, RADIUS } from '../tuning.ts'
import { conj, mul, rotate, wrap } from '../turns.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Feigning } from './feign.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Voice } from './voice.ts'
import type { Walk } from './walk.ts'

export interface Floor {
  throwDown: (z: Drowned, h: ZombieHit, dir: THREE.Vector3, push: number, limp: number) => void
  knock: (z: Drowned, h: ZombieHit, dir: THREE.Vector3, push: number, limp: number, lie: number) => void
  down: (z: Drowned, dt: number) => void
  up: (z: Drowned, dt: number) => void
}

interface FloorNeeds {
  dice: Dice
  voice: Voice
  playback: Playback
  modes: Modes
  walk: Walk
  feigning: Feigning
}

const D = new THREE.Vector3(),
  NEXT = new Pose(),
  TQ = new Float32Array(BONES * 4),
  TP = new Float32Array(BONES * 3),
  HURT: Hurt = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, push: 0 }

export function jolt(z: Drowned, o: How, much: number): void {
  const f = z.fall,
    k = ((o.push * much) / (o.dir.length() || 1)) * STEP
  f.asleep = false
  for (let i = 0; i < f.o.length; i += 3) {
    f.o[i] -= o.dir.x * k
    f.o[i + 2] -= o.dir.z * k
  }
}

export function createFloor(ctx: SimCtx, rig: Rig, needs: FloorNeeds): Floor {
  const { dice, voice, playback, modes, walk, feigning } = needs,
    { cast, clip, play, gaitClip } = playback,
    { enter, chase } = modes,
    { go, shift, settle } = walk

  function crown(z: Drowned) {
    const b = rig.bodies[z.body],
      h = B.head * 3
    rotate(
      z.wq,
      B.head * 4,
      (b.top[0] - b.rest[h]) * z.size,
      (b.top[1] - b.rest[h + 1]) * z.size,
      (b.top[2] - b.rest[h + 2]) * z.size,
      TP,
      0,
    )
    for (let k = 0; k < 3; k++) TP[k] += z.wp[h + k]
    return TP
  }

  function throwDown(z: Drowned, h: ZombieHit, dir: THREE.Vector3, push: number, limp: number) {
    z.impact.stop()
    z.limbs.clear()
    const l = dir.length() || 1
    HURT.x = h.point.x
    HURT.y = h.point.y
    HURT.z = h.point.z
    HURT.dx = dir.x / l
    HURT.dy = dir.y / l
    HURT.dz = dir.z / l
    HURT.push = push
    z.downAt = ctx.now
    startFall(z.fall, rig.bodies[z.body], z.size, z.wq, z.wp, z.pp, HURT, limp, crown(z), z.position, STEP)
  }

  function knock(z: Drowned, h: ZombieHit, dir: THREE.Vector3, push: number, limp: number, lie: number) {
    throwDown(z, h, dir, push, limp)
    enter(z, Mode.Down)
    z.until = lie
  }

  function down(z: Drowned, dt: number) {
    const f = z.fall
    z.look = 0
    z.hands = 0
    z.markAt = ctx.now
    shift(z, z.wp[0] - z.position.x, z.wp[2] - z.position.z, 2 * dt)
    if (z.feign) {
      feigning.playDead(z, dt)
      return
    }
    if (z.since < z.until || !(f.asleep || z.since > z.until + 0.8)) return
    if (z.gait === 'crawl') crawlOn(z)
    else getUp(z)
  }

  function crawlOn(z: Drowned) {
    const name = gaitClip(z),
      blend = 0.5
    rebone(z, clip(name))
    play(z, name, blend, 0, 0)
    z.pace = z.going = 0
    z.stared = z.seen = true
    z.nextBlow = Math.max(z.nextBlow, ctx.now + blend)
    chase(z, true)
  }

  function getUp(z: Drowned) {
    const back = faceUp(z.fall) > 0
    let best = cast.up[0]
    for (const n of cast.up) if (onBack(n) === back && (onBack(best) !== back || dice.chance(0.5))) best = n
    rebone(z, clip(best))
    play(z, best, 0.5, 0, DOWN.rate * (z.gait === 'walk' ? 1 : 1.25))
    enter(z, Mode.Up)
    if (dice.chance(0.5)) voice.growl(z, 'hurt')
  }

  function up(z: Drowned, dt: number) {
    const c = z.clip,
      t = z.at + dt * z.rate
    go(z, travel(c, t) - travel(c, z.at), dt)
    z.markAt = ctx.now
    z.look = Math.min(1, z.look + dt)
    if (c.loop ? z.since > 0.6 : t >= c.seconds * 0.96) {
      settle(z)
      chase(z)
    }
  }

  const sides = new Map<string, boolean>()

  function onBack(name: string) {
    let b = sides.get(name)
    if (b === undefined) {
      sample(clip(name), 0, NEXT)
      solve(rig, rig.bodies[0], NEXT, null, 0.5, 0.5, 1, TQ, TP)
      rotate(TQ, B.spine3 * 4, 0, 0, 1, TP, 0)
      b = TP[1] > 0
      sides.set(name, b)
    }
    return b
  }

  function rebone(z: Drowned, c: Clip) {
    const body = rig.bodies[z.body],
      n = B.neck * 3,
      wp = z.wp,
      wq = z.wq
    sample(c, 0, NEXT)
    solve(rig, body, NEXT, null, 0.5, 0.5, z.size, TQ, TP)
    const a = Math.atan2(wp[n] - wp[0], wp[n + 2] - wp[2]) - Math.atan2(TP[n] - TP[0], TP[n + 2] - TP[2]),
      s = Math.sin(a),
      co = Math.cos(a)
    z.yaw = wrap(a - Math.PI)

    const own = z.position.y
    if (z.fall.floor[0] > -1e8) {
      z.position.y = z.fall.floor[0] + 0.02
      if (!ctx.world.move(z.position, D.set(0, -0.04, 0), RADIUS, HEIGHT).ground) z.position.y = own
    }
    shift(z, wp[0] - z.position.x, wp[2] - z.position.z)
    const dx = wp[0] - z.position.x,
      dz = wp[2] - z.position.z
    z.shown.p[0] = (dx * co - dz * s) / z.size
    z.shown.p[1] = (wp[1] - z.position.y) / (body.hip * z.size)
    z.shown.p[2] = (dx * s + dz * co) / z.size
    TQ[0] = 0
    TQ[1] = -Math.sin(a / 2)
    TQ[2] = 0
    TQ[3] = Math.cos(a / 2)
    mul(TQ, 0, wq, 0, z.shown.q, 0)
    for (let i = 1; i < BODY; i++) {
      conj(wq, rig.parent[i] * 4, TQ, 0)
      mul(TQ, 0, wq, i * 4, z.shown.q, i * 4)
    }
    z.fall.on = false
    z.slips = 1
    z.pitch = 0
    z.fadeIn.left = 0
    z.spring.fill(0)
    z.fling.fill(0)
    z.dip = z.dipping = 0
    z.vy = 0
  }

  return { throwDown, knock, down, up }
}
