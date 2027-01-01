import { Vector3 } from 'three'
import type { PerkId, Player } from '../../../src/contract.ts'
import { DROWNED } from './drowned.ts'
import type { Play } from './hands.ts'
import { idle, type CanneryCtx } from './parts.ts'

const HEAL = { wait: 3, time: 1 }

export interface CanneryPlayer extends Player {
  readonly perks: ReadonlySet<PerkId>
}

export function createPlayer(ctx: CanneryCtx, play: Play): CanneryPlayer {
  let perks: ReadonlySet<PerkId> = new Set(),
    sinceHurt = 99,
    breath = 4,
    winded = false,
    reviving = 0,
    grace = 0
  const delta = new Vector3()

  const player: CanneryPlayer = {
    ...idle,
    get perks() {
      return perks
    },
    position: ctx.world.start.position.clone(),
    velocity: new Vector3(),
    yaw: 0,
    pitch: 0,
    health: 100,
    maxHealth: 100,
    alive: true,
    radius: 0.32,
    eye: out => out.copy(player.position).setY(player.position.y + 1.65),
    look: out =>
      out.set(
        -Math.sin(player.yaw) * Math.cos(player.pitch),
        Math.sin(player.pitch),
        -Math.cos(player.yaw) * Math.cos(player.pitch),
      ),
    hurt(damage, from) {
      if (!player.alive || reviving > 0 || grace > 0) return
      player.health -= damage
      sinceHurt = 0
      ctx.bus.emit('player:hurt', { damage, health: Math.max(0, player.health), from: from.clone() })
      if (player.health > 0) return
      if (perks.has('secondwind')) {
        reviving = 2.6
        player.health = 0
        ctx.bus.emit('player:down', { revives: true })
      } else {
        player.alive = false
        ctx.bus.emit('player:down', { revives: false })
      }
    },
    heal(amount) {
      player.health = Math.min(player.maxHealth, player.health + amount)
    },
    setPerks(bought) {
      perks = new Set(bought)
      player.maxHealth = bought.has('ironbelly') ? 200 : 100
      player.health = Math.min(player.health, player.maxHealth)
    },
    kick() {},
    shake() {},
    reset() {
      player.position.copy(ctx.world.start.position)
      player.yaw = 0
      player.health = player.maxHealth = 100
      player.alive = true
      perks = new Set()
      sinceHurt = 99
      breath = 4
      winded = false
      reviving = grace = 0
    },
    step(dt) {
      recover(dt)
      if (play.lookAt)
        player.yaw = Math.atan2(-(play.lookAt.x - player.position.x), -(play.lookAt.z - player.position.z))
      walk(dt)
    },
  }
  return player

  function recover(dt: number) {
    grace -= dt
    if (reviving > 0 && (reviving -= dt) <= 0) {
      player.health = player.maxHealth
      grace = 1.6
      ctx.zombies.blast(player.position, 3.2, 30, 'secondwind')
    }
    sinceHurt += dt
    if (sinceHurt > HEAL.wait && player.alive && reviving <= 0) {
      const left = HEAL.wait + HEAL.time - (sinceHurt - dt)
      player.health = left <= dt ? player.maxHealth : player.health + ((player.maxHealth - player.health) * dt) / left
    }
  }

  function walk(dt: number) {
    const length = Math.hypot(play.move.x, play.move.z),
      legs = perks.has('sealegs'),
      most = legs ? 8 : 4,
      { busy } = ctx.weapons
    const fast = play.sprint && length > 0 && !winded && !busy
    breath = fast ? breath - dt : Math.min(most, breath + (dt * most) / 3.2)
    if (breath <= 0) winded = true
    else if (breath > most * 0.18 || !play.sprint) winded = false
    if (!player.alive || reviving > 0 || length === 0) return
    const speed = (fast ? (legs ? 7.2 : 6.4) : busy ? 1.2 : 4.2) * dt
    delta.set((play.move.x / length) * speed, 0, (play.move.z / length) * speed)
    slideAlongBodies()
    ctx.world.move(player.position, delta, player.radius, 0)
  }

  function slideAlongBodies() {
    for (const b of ctx.zombies.bodies) {
      if (b.state === 'outside' || b.state === 'window') continue
      const dx = b.position.x - player.position.x,
        dz = b.position.z - player.position.z,
        d = Math.hypot(dx, dz)
      if (d > DROWNED.body || d < 1e-3) continue
      const into = (delta.x * dx + delta.z * dz) / d
      if (into > 0) {
        delta.x -= (into * dx) / d
        delta.z -= (into * dz) / d
      }
    }
  }
}
