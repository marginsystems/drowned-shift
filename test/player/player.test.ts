import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type PerkId } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { Spring } from '../../src/player/spring.ts'
import { TUNE } from '../../src/player/tune.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { box, createStage, type Box } from './room.ts'

const FLOOR = box(-60, -1, -60, 60, 0, 60)
async function stage(boxes: Box[] = [], start = new THREE.Vector3()) {
  const s = createStage([FLOOR, ...boxes], [], start),
    player = createPlayer(s.ctx)
  s.ctx.player = player
  s.ctx.weapons = createWeapons(s.ctx)
  await player.init()
  await s.ctx.weapons.init()
  s.ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  const run = (seconds: number, each?: () => void) => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) {
      s.ctx.now += STEP
      player.step(STEP)
      each?.()
    }
  }
  return { ...s, player, run }
}
const speed = (v: THREE.Vector3) => Math.hypot(v.x, v.z)

describe('moving', () => {
  it('walks and sprints at the speeds of the design, and gets there quickly', async () => {
    const { player, keys, run } = await stage()
    keys.input.move.y = 1
    run(0.15)
    expect(speed(player.velocity)).toBeGreaterThan(4)
    run(0.5)
    expect(speed(player.velocity)).toBeCloseTo(4.2, 5)
    keys.press('sprint')
    run(0.4)
    expect(speed(player.velocity)).toBeCloseTo(6.4, 5)
    keys.clear()
    run(0.2)
    expect(speed(player.velocity)).toBe(0)
  })
  it('sprints for 4 s, then needs a rest', async () => {
    const { player, keys, run } = await stage()
    keys.input.move.y = 1
    keys.press('sprint')
    let time = 0
    run(6, () => {
      if (player.sprinting && time >= 0) time += STEP
      else if (time > 0) time = -time
    })
    expect(Math.abs(time)).toBeCloseTo(4, 1)
  })
  it('is as fast on the diagonal', async () => {
    const { player, keys, run } = await stage()
    keys.input.move.y = 1
    keys.input.move.x = 1
    run(1)
    expect(speed(player.velocity)).toBeCloseTo(4.2, 5)
  })
  it('never goes through a thin wall, whatever its speed', async () => {
    for (const v of [4, 20, 60, 200]) {
      const { player, keys, run } = await stage([box(-20, 0, -5.1, 20, 4, -5)])
      keys.input.move.y = 1
      run(1, () => {
        player.velocity.z = -v
      })
      expect(player.position.z, `${v} m/s`).toBeGreaterThan(-5)
    }
  })
  it('falls onto a thin floor from high up', async () => {
    const { player, run } = await stage([box(-5, 5, -5, 5, 5.05, 5)], new THREE.Vector3(0, 60, 0))
    run(6)
    expect(player.position.y).toBeCloseTo(5.05, 3)
  })
  it('climbs a step but not a table, and walks down again without leaving the ground', async () => {
    const { player, keys, run } = await stage([
      box(-2, 0, -4, 2, 0.2, -2),
      box(-2, 0, -4, 2, 0.4, -3),
      box(-2, 0, -9, 2, 0.9, -8),
    ])
    keys.input.move.y = 1
    let high = 0,
      air = 0
    run(1.6, () => {
      high = Math.max(high, player.position.y)
      if (!player.grounded) air++
    })
    expect(high).toBeCloseTo(0.4, 2)
    expect(air).toBe(0)
    expect(player.position.y).toBeCloseTo(0, 2)
    run(2)
    expect(player.position.z).toBeCloseTo(-8 + player.radius, 2)
  })
  it('jumps about 0.9 m, once per press', async () => {
    const { player, keys, run } = await stage()
    keys.press('jump')
    let high = 0
    run(2, () => {
      high = Math.max(high, player.position.y)
    })
    expect(high).toBeGreaterThan(0.8)
    expect(high).toBeLessThan(1)
    expect(player.position.y).toBe(0)
  })
  it('still jumps just after the edge, and not long after it', async () => {
    for (const [late, works] of [
      [0.06, true],
      [0.2, false],
    ] as const) {
      const { player, keys, run } = await stage([box(-2, 0, -2, 2, 3, 2)], new THREE.Vector3(0, 3, 0))
      keys.input.move.y = 1
      while (player.grounded) run(STEP)
      run(late)
      const y = player.position.y
      keys.tap('jump')
      run(0.1)
      expect(player.position.y > y, `${late} s`).toBe(works)
    }
  })
  it('stays crouched under something low', async () => {
    const { player, keys, run } = await stage([box(-2, 1.3, -6, 2, 2, -1)])
    keys.press('crouch')
    run(0.3)
    keys.input.move.y = 1
    run(1.2)
    keys.release('crouch')
    run(0.3)
    expect(player.crouch).toBe(1)
    run(3)
    expect(player.crouch).toBe(0)
    expect(player.position.z).toBeLessThan(-6)
  })
  it('draws smoothly at 144 Hz', async () => {
    const { ctx, player, keys, run } = await stage()
    ctx.settings.shake = 0
    keys.input.move.y = 1
    run(1)
    let owed = 0,
      last = NaN,
      min = 9,
      max = 0
    for (let i = 0; i < 144; i++) {
      owed += 1 / 144
      while (owed >= STEP) {
        owed -= STEP
        run(STEP)
      }
      player.frame(1 / 144, owed / STEP)
      const z = ctx.camera.position.z
      if (!Number.isNaN(last)) {
        min = Math.min(min, last - z)
        max = Math.max(max, last - z)
      }
      last = z
    }
    expect(max - min).toBeLessThan(1e-6)
    expect(max * 144).toBeCloseTo(4.2, 3)
  })
})

describe('looking', () => {
  it('turns on the frame the mouse moves, without waiting for a step', async () => {
    const { ctx, player, keys } = await stage()
    keys.look.yaw = 0.3
    keys.look.pitch = -0.1
    player.frame(1 / 144, 0.2)
    expect(ctx.camera.rotation.y).toBeCloseTo(0.3, 5)
    expect(ctx.camera.rotation.x).toBeCloseTo(-0.1, 2)
    expect(player.look(new THREE.Vector3()).distanceTo(ctx.camera.getWorldDirection(new THREE.Vector3()))).toBeLessThan(
      0.01,
    )
  })
  it('a kick shows at once, moves the aim and goes away by itself', async () => {
    const { ctx, player, run } = await stage(),
      dir = new THREE.Vector3()
    player.frame(1 / 60, 1)
    player.kick(0.05, 0.01)
    player.frame(1 / 60, 1)
    expect(ctx.camera.rotation.x).toBeGreaterThanOrEqual(0.025)
    expect(player.look(dir).y).toBeCloseTo(Math.sin(0.05), 5)
    run(1)
    expect(Math.abs(player.look(dir).y)).toBeLessThan(1e-3)
    expect(player.pitch).toBe(0)
  })
  it('pulling down against a kick is not paid for twice', async () => {
    const { player, keys, run } = await stage(),
      dir = new THREE.Vector3()
    player.kick(0.05, 0)
    keys.look.pitch = -0.05
    run(STEP)
    const y = player.look(dir).y
    run(1)
    expect(player.look(dir).y).toBeCloseTo(y, 3)
    expect(player.pitch).toBeCloseTo(0, 3)
  })
  it('the setting for shake turns kick and shake off', async () => {
    const { ctx, player } = await stage()
    ctx.settings.shake = 0
    player.kick(0.1, 0.1)
    player.shake(1, 1)
    player.frame(1 / 60, 1)
    expect(ctx.camera.rotation.x).toBe(0)
    expect(ctx.camera.rotation.z).toBeCloseTo(0, 9)
  })
})

describe('health', () => {
  const at = new THREE.Vector3(0, 0, -1)
  it('starts to come back 3 s after the last hit and is full at 4 s', async () => {
    const { player, run } = await stage()
    player.hurt(34, at)
    run(2)
    player.hurt(34, at)
    expect(player.health).toBe(32)
    run(2.95)
    expect(player.health).toBe(32)
    run(0.9)
    expect(player.health).toBeGreaterThan(80)
    expect(player.health).toBeLessThan(100)
    run(0.2)
    expect(player.health).toBe(100)
  })
  it('says who hurt it, and dies at the third hit', async () => {
    const { ctx, player } = await stage(),
      got: number[] = [],
      down: boolean[] = []
    ctx.bus.on('player:hurt', e => got.push(e.health))
    ctx.bus.on('player:down', e => down.push(e.revives))
    for (let i = 0; i < 5; i++) player.hurt(34, at)
    expect(got).toEqual([66, 32, 0])
    expect(down).toEqual([false])
    expect(player.alive).toBe(false)
  })
  it('Ironbelly doubles it, and losing it does not leave more than there can be', async () => {
    const { player } = await stage()
    player.setPerks(new Set<PerkId>(['ironbelly']))
    expect([player.health, player.maxHealth]).toEqual([200, 200])
    player.setPerks(new Set())
    expect([player.health, player.maxHealth]).toEqual([100, 100])
  })
  it('Second Wind gets up once, and nothing hurts on the floor', async () => {
    const { ctx, player, run } = await stage(),
      down: boolean[] = []
    ctx.bus.on('player:down', e => down.push(e.revives))
    player.setPerks(new Set<PerkId>(['secondwind']))
    player.hurt(500, at)
    expect(player.alive).toBe(true)
    player.hurt(500, at)
    player.setPerks(new Set())
    run(TUNE.downFor + 0.1)
    expect(player.health).toBe(100)
    player.hurt(500, at)
    expect(player.health).toBe(100)
    run(TUNE.graceFor + 0.1)
    player.hurt(500, at)
    expect(player.alive).toBe(false)
    expect(down).toEqual([true, false])
  })
  it('Sea Legs runs faster and longer', async () => {
    const { player, keys, run } = await stage()
    player.setPerks(new Set<PerkId>(['sealegs']))
    keys.input.move.y = 1
    keys.press('sprint')
    run(7)
    expect(player.sprinting).toBe(true)
    expect(speed(player.velocity)).toBeGreaterThan(7)
  })
})

it('a spring does the same at any frame rate', () => {
  for (const damp of [0.4, 1]) {
    const end = [30, 60, 144].map(hz => {
      const s = new Spring(4, damp)
      s.v = 3
      for (let i = 0; i < hz / 2; i++) s.step(1 / hz, 0.2)
      return s.x
    })
    expect(end[1]).toBeCloseTo(end[0], 9)
    expect(end[2]).toBeCloseTo(end[0], 9)
  }
})
