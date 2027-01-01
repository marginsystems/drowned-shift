import * as THREE from 'three'
import { B } from '../bones.ts'
import { smooth } from '../ease.ts'
import { travel } from '../motion.ts'
import { ATTACK, CLAW, GAITS, SEVER, SWIPE } from '../tuning.ts'
import { long, wrap, yawTo } from '../turns.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import { bites, Mode, rightHand, type Drowned } from './drowned.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Roster } from './roster.ts'
import type { Voice } from './voice.ts'
import { BRAKE, type Walk } from './walk.ts'

export interface Attack {
  mayStrike: (z: Drowned, dx: number, dz: number, d: number) => boolean
  attack: (z: Drowned) => void
  fight: (z: Drowned, dt: number) => void
  strike: (z: Drowned, reach: number) => void
  clear: (z: Drowned) => boolean
  reset: () => void
}

interface AttackNeeds {
  dice: Dice
  voice: Voice
  playback: Playback
  modes: Modes
  walk: Walk
  roster: Roster
}

const V = new THREE.Vector3(),
  D = new THREE.Vector3()

export function createAttack(ctx: SimCtx, { dice, voice, playback, modes, walk, roster }: AttackNeeds): Attack {
  const { cast, play, stand } = playback,
    { growl, point } = voice,
    { enter, chase } = modes,
    { turnTo, go, out } = walk,
    { between, oneOf } = dice,
    { list } = roster
  let blowAt = 0

  function clear(z: Drowned) {
    const p = ctx.player.position,
      height = z.gait === 'crawl' ? CLAW.leg : 1.1
    V.set(z.position.x, z.position.y + height, z.position.z)
    D.set(p.x - V.x, p.y + height - V.y, p.z - V.z)
    const l = D.length()
    return l < 1e-3 || !ctx.world.ray(V, D.multiplyScalar(1 / l), l)
  }

  function swinging() {
    let n = 0
    for (const z of list) if (z.mode === Mode.Attack && !z.struck) n++
    return n
  }

  const mayStrike = (z: Drowned, dx: number, dz: number, d: number) =>
    d < (bites(z) ? SEVER.bite : ATTACK.start * (z.gait === 'crawl' ? 0.95 : 1)) &&
    ctx.now >= z.nextBlow &&
    ctx.now >= blowAt &&
    swinging() < ATTACK.atOnce &&
    Math.abs(wrap(yawTo(dx, dz) - z.yaw)) < 0.8 &&
    clear(z)

  function attack(z: Drowned) {
    enter(z, Mode.Attack)
    blowAt = ctx.now + ATTACK.apart
    z.struck = false
    z.wind = (GAITS[z.gait].windup / z.quick) * (0.9 + ctx.random() * 0.25)
    const set = z.gait === 'walk' ? cast.blow.walk : z.gait === 'crawl' ? cast.blow.crawl : cast.blow.run
    z.blows = set.length ? oneOf(set) : null
    if (z.blows) play(z, z.blows.clip, 0.22, 0, z.blows.hit / z.wind)
    growl(z, 'attack')
  }

  function advance(z: Drowned, d: number, dt: number) {
    const standAt = bites(z) ? SEVER.bite * 0.74 : ATTACK.stand,
      own = z.blows && z.clip.travel ? travel(z.clip, z.at + dt * z.rate) - travel(z.clip, z.at) : 0
    if (d <= standAt) return out(z, dt) || Math.min(0, own)
    const room = Math.sqrt(2 * BRAKE * Math.max(0, d - standAt)) * dt,
      lunge = z.since < z.wind * 1.15 ? ATTACK.lunge[z.gait] * dt * smooth((z.since / z.wind) * 1.6) : 0
    return Math.min(room, Math.max(own, out(z, dt), lunge))
  }

  function fight(z: Drowned, dt: number) {
    const p = ctx.player.position,
      dx = p.x - z.position.x,
      dz = p.z - z.position.z,
      b = z.blows
    z.look = 1
    if (z.since < z.wind * 0.72) turnTo(z, yawTo(dx, dz), dt * 3.4)
    go(z, advance(z, long(dx, dz), dt), dt)
    if (b) swipe(z, dt)
    else {
      stand(z)
      claw(z, dt)
    }
    if (!z.struck && z.since >= z.wind) {
      z.struck = true
      if (b) z.rate = ATTACK.after
      strike(z, ATTACK.reach)
    }
    if (z.since > z.wind + (b ? (b.end - b.hit) / ATTACK.after : 0.7)) {
      z.nextBlow = ctx.now + between(ATTACK.pause)
      chase(z)
    }
  }

  function swipe(z: Drowned, dt: number) {
    const u = z.since / z.wind
    if (u < SWIPE.from) {
      z.grope = Math.max(0, z.grope - dt * 5)
      z.palm = rightHand(z, z.wp[B.handR * 3 + 1] > z.wp[B.handL * 3 + 1])
      return
    }
    if (u < 0.72) {
      ctx.player.eye(V)
      const dx = z.position.x - V.x,
        dz = z.position.z - V.z,
        l = long(dx, dz) || 1,
        near = Math.min(SWIPE.near, l * 0.6)
      z.faceX = V.x + (dx / l) * near
      z.faceY = V.y
      z.faceZ = V.z + (dz / l) * near
    }
    const pass = smooth((u - 0.6) / 0.8),
      a = z.yaw + Math.PI,
      aside = SWIPE.wide * (1 - 2 * pass) * (z.palm ? -1 : 1),
      back = smooth((z.since - z.wind - 0.12) / 0.35)
    z.grope = SWIPE.much * smooth((u - SWIPE.from) / 0.35) * (1 - back)
    z.gropeX = z.faceX + Math.cos(a) * aside
    z.gropeY = z.faceY + SWIPE.high - SWIPE.down * pass
    z.gropeZ = z.faceZ - Math.sin(a) * aside
    if (z.palm) z.curlR = 0.1 + 0.6 * back
    else z.curlL = 0.1 + 0.6 * back
  }

  function claw(z: Drowned, dt: number) {
    z.palm = rightHand(z, z.mirror)
    const p = ctx.player.position,
      u = z.since / z.wind,
      up = smooth(u / 0.5),
      down = smooth((u - 0.8) / 0.24),
      back = smooth((z.since - z.wind - 0.22) / 0.4),
      a = z.yaw + Math.PI,
      s = Math.sin(a),
      c = Math.cos(a),
      side = z.palm ? -1 : 1,
      sh = (z.palm ? B.armR : B.armL) * 3
    const x = z.wp[sh] + side * CLAW.out * c + CLAW.ahead * s,
      y = z.wp[sh + 1] + CLAW.up,
      w = z.wp[sh + 2] - side * CLAW.out * s + CLAW.ahead * c
    z.grope = up * (1 - back)
    z.gropeX = x + (p.x - x) * down
    z.gropeY = y + (p.y + CLAW.leg - y) * down
    z.gropeZ = w + (p.z - w) * down
    const rear = up * (1 - down) * CLAW.rear * dt
    z.fling[B.spine1 * 3] -= rear
    z.fling[B.spine2 * 3] -= rear
    z.fling[B.spine2 * 3 + 1] -= side * rear * 0.7
    if (z.palm) z.curlR = 0.15 + 0.7 * down
    else z.curlL = 0.15 + 0.7 * down
  }

  function strike(z: Drowned, reach: number) {
    if (bites(z)) reach = Math.min(reach, SEVER.bite)
    z.face.bite()
    const p = ctx.player.position,
      dx = p.x - z.position.x,
      dz = p.z - z.position.z,
      d = long(dx, dz),
      hit =
        ctx.player.alive &&
        d < reach &&
        Math.abs(p.y - z.position.y) < ATTACK.high &&
        (d < 0.5 || Math.abs(wrap(yawTo(dx, dz) - z.yaw)) < ATTACK.angle) &&
        clear(z)
    const y = z.position.y + (z.gait === 'crawl' ? CLAW.leg : 1.2)
    ctx.bus.emit('zombie:swing', { id: z.id, at: point(z.position.x, y, z.position.z), hit })
    if (hit) ctx.player.hurt(z.damage, point(z.position.x, y, z.position.z))
  }

  return {
    mayStrike,
    attack,
    fight,
    strike,
    clear,
    reset() {
      blowAt = 0
    },
  }
}
