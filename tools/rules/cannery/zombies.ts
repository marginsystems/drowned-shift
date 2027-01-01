import { Vector3 } from 'three'
import type { Events, HitPart, WeaponId, ZombieHit, Zombies, ZombieView, ZoneId } from '../../../src/contract.ts'
import { DROWNED, type Body } from './drowned.ts'
import { roomAt } from './map.ts'
import { idle, type CanneryCtx } from './parts.ts'

export interface CanneryZombies extends Zombies {
  readonly bodies: Body[]
  aim(b: ZombieView, part?: HitPart): ZombieHit
  hurry(): void
}

interface Blow {
  weapon: WeaponId
  dir: Vector3
  by: Events['zombie:die']['by']
}

const UP = new Vector3(0, 1, 0)
const SKIN = 0.3
const inside = (b: Body) => b.state === 'chase' || b.state === 'attack'

export function createZombies(ctx: CanneryCtx, spawns: boolean): CanneryZombies {
  const bodies: Body[] = [],
    to = new Vector3()
  let nextId = 1,
    lastBlow = 0,
    swinging = 0
  const between = (range: readonly number[]) => range[0] + (range[1] - range[0]) * ctx.random()
  const plankTime = (b: Body) => (DROWNED.gait[b.gait].board / b.quick) * (0.85 + ctx.random() * 0.3)

  const zombies: CanneryZombies = {
    ...idle,
    max: 24,
    alive: 0,
    list: bodies,
    bodies,
    spawn(at, o) {
      if (!spawns || bodies.length >= zombies.max) return null
      const quick = Math.min(DROWNED.most, 1 + DROWNED.quicker * Math.max(0, ctx.rules.tide - 1))
      const b: Body = {
        id: nextId++,
        position: at.outside.clone(),
        yaw: 0,
        gait: o.gait,
        state: 'outside',
        health: o.health,
        damage: o.damage,
        at,
        timer: between(DROWNED.rise) + between(DROWNED.look),
        swing: false,
        rest: 0,
        full: o.health,
        quick,
        speed: between(DROWNED.gait[o.gait].speed) * quick,
        stared: o.gait === 'walk',
        way: between(at.open ? DROWNED.slip : DROWNED.way),
        glance: 0,
        steady: 0,
        lies: 0,
        up: 0,
      }
      bodies.push(b)
      zombies.alive = bodies.length
      ctx.bus.emit('zombie:spawn', { id: b.id, gait: o.gait, at: b.position.clone() })
      return b.id
    },
    ray: () => [],
    near: () => [],
    aim: (b, part = 'torso') => ({
      id: b.id,
      part,
      point: b.position.clone().setY(part === 'head' ? 1.7 : 1.2),
      normal: UP,
      distance: b.position.distanceTo(ctx.player.position),
    }),
    damage(hit, amount, o) {
      const b = bodies.find(x => x.id === hit.id)
      if (!b) return
      b.health -= amount
      ctx.bus.emit('zombie:hit', {
        id: b.id,
        part: hit.part,
        damage: amount,
        point: hit.point.clone(),
        dir: o.dir.clone(),
        weapon: o.weapon,
        lethal: b.health <= 0,
      })
      if (b.health <= 0) die(b, hit, o)
      else if (b.gait !== 'crawl' && inside(b)) shake(b, amount, o.push, o.by === 'blast')
    },
    blast(at, radius, amount, weapon) {
      for (const b of [...bodies]) {
        if (b.state === 'outside' || b.state === 'window' || b.position.distanceTo(at) >= radius) continue
        const room = roomAt(b.position)
        to.copy(b.position).sub(at).setY(0).normalize()
        b.position.copy(at).addScaledVector(to, radius)
        if (room) ctx.world.keepIn(room, b.position, SKIN)
        b.state = 'chase'
        b.rest = b.timer = 1
        zombies.damage(zombies.aim(b), amount, { weapon, dir: UP, push: 2, by: 'blast' })
      }
    },
    killAll(by) {
      for (const b of [...bodies]) die(b, zombies.aim(b), { weapon: '', dir: UP, by })
    },
    hurry() {
      for (const b of bodies)
        if (b.gait === 'walk') {
          b.gait = 'run'
          b.speed = between(DROWNED.gait.run.speed) * b.quick
          b.stared = false
        }
    },
    reset() {
      bodies.length = 0
      zombies.alive = 0
      nextId = 1
      lastBlow = 0
    },
    step(dt) {
      const here = roomAt(ctx.player.position)?.id
      swinging = 0
      for (const b of bodies) if (b.state === 'attack') swinging++
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i]
        b.rest -= dt
        if (b.state === 'outside') comeUp(b, dt)
        else if (b.state === 'window') climbIn(b, dt)
        else hunt(b, here, dt)
      }
      for (let i = bodies.length - 1; i > 0; i--) keepApart(bodies[i], bodies[Math.floor(ctx.random() * i)])
    },
  }
  return zombies

  function die(b: Body, hit: ZombieHit, { weapon, dir, by }: Blow) {
    b.state = 'gone'
    bodies.splice(bodies.indexOf(b), 1)
    zombies.alive = bodies.length
    ctx.bus.emit('zombie:die', {
      id: b.id,
      part: hit.part,
      point: hit.point.clone(),
      dir: dir.clone(),
      weapon,
      by,
      gibbed: false,
    })
  }

  function shake(b: Body, amount: number, push: number, blast: boolean) {
    const { now } = ctx,
      { down } = DROWNED
    if (now >= b.lies && (push > down.push || (blast && amount > b.full * down.share))) {
      const lie = between(down.lie)
      b.lies = now + lie
      b.timer = b.rest = lie + between(down.up)
      b.up = now + b.timer
      b.state = 'chase'
    } else if (now >= b.up && (amount > b.full * DROWNED.stagger || push > DROWNED.push) && now > b.steady) {
      const stun = DROWNED.stun(amount / b.full)
      b.steady = now + DROWNED.steady
      b.state = 'chase'
      b.rest = Math.max(b.rest, stun)
      b.timer = stun
    }
  }

  function comeUp(b: Body, dt: number) {
    if ((b.timer -= dt) <= 0 && (b.way -= b.speed * dt) <= 0) {
      b.state = 'window'
      b.timer = plankTime(b)
    }
  }

  function climbIn(b: Body, dt: number) {
    if ((b.timer -= dt) > 0) return
    const planks = ctx.rules.boards.get(b.at.id) ?? 0
    if (planks > 0) {
      ctx.rules.breakBoard(b.at.id, to.copy(b.at.inside).sub(b.at.outside).normalize())
      b.timer = plankTime(b)
      return
    }
    if (!b.swing) {
      if (b.at.open || !bodies.some(o => o !== b && o.at === b.at && o.state === 'window' && o.swing)) {
        b.swing = true
        b.timer = b.at.open ? 0 : DROWNED.gait[b.gait].climb / b.quick
      }
      return
    }
    b.state = 'chase'
    b.swing = false
    b.position.copy(b.at.inside)
    b.glance = ctx.now + between(DROWNED.first)
  }

  function hunt(b: Body, here: ZoneId | undefined, dt: number) {
    const p = ctx.player.position,
      room = roomAt(b.position)?.id,
      door = room && here && room !== here ? ctx.world.via(room, here) : null
    if (room !== here && !door && b.state !== 'attack') return
    to.copy(door ? door.position : p)
      .sub(b.position)
      .setY(0)
    const dist = to.length(),
      away = Math.hypot(p.x - b.position.x, p.z - b.position.z)
    if (b.state === 'attack') strike(b, away, dt)
    else if (away < DROWNED.start && !door) windUp(b)
    else walk(b, dist, away, !!door, dt)
  }

  function windUp(b: Body) {
    if (b.rest > 0 || !ctx.player.alive || swinging >= DROWNED.atOnce || ctx.now <= lastBlow + DROWNED.apart) return
    const { windup, after } = DROWNED.gait[b.gait]
    swinging++
    lastBlow = ctx.now
    b.state = 'attack'
    b.swing = false
    b.timer = (windup / b.quick) * (0.9 + ctx.random() * 0.25) + after
  }

  function strike(b: Body, away: number, dt: number) {
    b.timer -= dt
    if (!b.swing && b.timer <= DROWNED.gait[b.gait].after) {
      b.swing = true
      const hit = away < DROWNED.reach
      if (hit) ctx.player.hurt(b.damage, b.position)
      ctx.bus.emit('zombie:swing', { id: b.id, at: b.position.clone(), hit })
    }
    if (b.timer <= 0) {
      b.state = 'chase'
      b.rest = between(DROWNED.pause)
    }
  }

  function walk(b: Body, dist: number, away: number, toDoor: boolean, dt: number) {
    if (((!b.stared && away > 3.2) || ctx.now > b.glance) && away > 2.4 && !(toDoor && dist < 1)) {
      b.timer = between(b.stared ? DROWNED.glance : DROWNED.stare)
      b.stared = true
      b.glance = ctx.now + between(DROWNED.again)
    }
    if (b.rest <= 0 && away < 2) b.timer = 0
    if ((b.timer > 0 && (b.timer -= dt) > 0) || dist < 0.05) return
    b.position.addScaledVector(to.divideScalar(dist), Math.min(dist, b.speed * dt))
    if (toDoor && dist < 0.4) b.position.addScaledVector(to, 0.8)
  }

  function keepApart(a: Body, b: Body) {
    if (a.state === 'outside' || a.state === 'window' || b.state === 'outside' || b.state === 'window') return
    const dx = a.position.x - b.position.x,
      dz = a.position.z - b.position.z,
      d = Math.hypot(dx, dz)
    if (d > DROWNED.body) return
    const k = d < 1e-3 ? 0.1 : (DROWNED.body - d) / 2 / d,
      roomA = roomAt(a.position),
      roomB = roomAt(b.position)
    a.position.x += dx * k
    a.position.z += dz * k
    b.position.x -= dx * k
    b.position.z -= dz * k
    if (roomA) ctx.world.keepIn(roomA, a.position, SKIN)
    if (roomB) ctx.world.keepIn(roomB, b.position, SKIN)
  }
}
