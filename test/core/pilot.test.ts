import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Ctx, type Prompt, type ZombieView } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { createPilot } from '../../src/core/pilot.ts'

/** An empty floor with a gun on the wall, a player who does what the buttons say, and drowned that are only targets. */
function room({ help = false, tour = false } = {}) {
  const bus = createBus(),
    list: ZombieView[] = [],
    log = { shots: 0, turned: 0, bought: 0 }
  const player = {
    position: new Vector3(),
    yaw: 0,
    pitch: 0,
    health: 100,
    maxHealth: 100,
    alive: true,
    eye: (v: Vector3) => v.copy(player.position).setY(1.65),
    look: (v: Vector3) =>
      v.set(
        -Math.sin(player.yaw) * Math.cos(player.pitch),
        Math.sin(player.pitch),
        -Math.cos(player.yaw) * Math.cos(player.pitch),
      ),
    hurt(d: number) {
      player.health -= d
    },
    heal(n: number) {
      player.health = Math.min(100, player.health + n)
    },
  }
  const gun = { id: 'sidearm', mag: 9, reserve: 72 }
  const rules = {
    tide: 1,
    phase: 'slack',
    scrip: 500,
    perks: new Set(),
    openDoors: new Set(),
    boards: new Map(),
    prompt: null as Prompt | null,
  }
  const wall = { id: 'wall-lever', weapon: 'lever', zone: 'a', position: new Vector3(4, 0, -6), yaw: Math.PI }
  const stats = {
    damage: 34,
    pellets: 1,
    rpm: 400,
    auto: false,
    pierce: 1,
    range: 22,
    mag: 9,
    reserve: 72,
    ammoCost: 250,
    cost: 500,
  }
  const world = {
    start: { id: 'start', position: new Vector3() },
    windows: [],
    doors: [],
    perks: [],
    crates: [],
    wallWeapons: [wall],
    ray: () => null,
    path: (a: Vector3, b: Vector3) => [a.clone(), b.clone()],
    setDoor() {},
  }
  const ctx = {
    now: 0,
    bus,
    player,
    rules,
    world,
    stations: { crateAt: null },
    weapons: {
      slots: [gun, null],
      active: 0,
      reloading: 0,
      has: (id: string) => id === 'lever' && log.bought > 0,
      stats: { sidearm: stats, lever: { ...stats, damage: 90 } },
    },
    zombies: {
      list,
      alive: 0,
      spawn: () => 1,
      ray(o: Vector3, d: Vector3) {
        return list
          .filter(z => new Vector3(z.position.x, 1.3, z.position.z).sub(o).cross(d).length() < 0.3)
          .map(z => ({ id: z.id }))
      },
    },
  }
  const pilot = createPilot(ctx as unknown as Ctx, 5, { help, tour })
  /** held: something is in the way, and the player gets nowhere. */
  function run(seconds: number, held = false) {
    const here = player.position.clone()
    for (let i = 0; i < seconds / STEP; i++) {
      ctx.now += STEP
      const b = pilot.bot
      b.think!()
      log.turned = Math.max(log.turned, Math.abs(b.yaw))
      player.yaw += b.yaw
      player.pitch += b.pitch
      b.yaw = b.pitch = 0
      const s = Math.sin(player.yaw),
        c = Math.cos(player.yaw),
        v = (b.held.has('sprint') ? 6 : 4) * STEP
      player.position.x += (b.move.x * c - b.move.y * s) * v
      player.position.z += (-b.move.x * s - b.move.y * c) * v
      if (held) player.position.copy(here)
      const near = player.position.distanceTo(wall.position) < 1.9
      rules.prompt = near
        ? { id: wall.id, kind: log.bought ? 'ammo' : 'weapon', label: '', cost: 500, can: rules.scrip >= 500, hold: 0 }
        : null
      if (b.tap.has('use') && near && rules.scrip >= 500) {
        rules.scrip -= 500
        log.bought++
        bus.emit('buy', { kind: 'weapon', id: 'lever', cost: 500, at: wall.position })
      }
      if (b.tap.has('fire') && gun.mag > 0) {
        gun.mag--
        log.shots++
      }
      if (b.tap.has('reload')) {
        const n = Math.min(9 - gun.mag, gun.reserve)
        gun.mag += n
        gun.reserve -= n
      }
      b.tap.clear()
    }
  }
  const drowned = (x: number, z: number, state: ZombieView['state'] = 'chase') => {
    const o: ZombieView = {
      id: list.length + 1,
      position: new Vector3(x, 0, z),
      yaw: 0,
      gait: 'walk',
      state,
      health: 100,
    }
    list.push(o)
    return o
  }
  return { pilot, ctx, player, rules, world, gun, log, run, drowned }
}

describe('the pilot', () => {
  it('walks to the gun on the wall and buys it with a press, once', () => {
    const r = room()
    r.run(8)
    expect(r.log.bought).toBe(1)
    expect(r.rules.scrip).toBe(0)
    expect(r.pilot.report.bought).toMatchObject([{ kind: 'weapon', id: 'lever', cost: 500 }])
  })
  it('turns to a drowned behind it, no faster than a wrist, shoots and reloads', () => {
    const r = room()
    r.drowned(0, 9)
    r.run(6)
    expect(r.log.turned).toBeLessThanOrEqual(7 * STEP + 1e-9)
    expect(r.log.shots).toBeGreaterThan(9)
    expect(r.gun.reserve).toBeLessThan(72)
  })
  it('aims at the head where it hangs, and at the body when there is none', () => {
    for (const head of [new Vector3(0.24, 1.05, 0.2), new Vector3(-0.1, 1.62, 0), new Vector3(0, 0.3, 0.35), null]) {
      const r = room(),
        z = r.drowned(1, -9),
        at = { head: 0, body: 0 }
      // A ball for the head, and a post under it.
      const off = (p: Vector3, o: Vector3, d: Vector3) => p.clone().sub(o).cross(d).length()
      r.ctx.zombies.ray = ((o: Vector3, d: Vector3) =>
        head && off(z.position.clone().add(head), o, d) < 0.11
          ? [{ id: z.id, part: 'head' }]
          : off(new Vector3(z.position.x, 1.2, z.position.z), o, d) < 0.25
            ? [{ id: z.id, part: 'torso' }]
            : []) as never
      for (let i = 0, last = 0; i < 60; i++) {
        r.run(0.1)
        z.position.x += 0.02
        if (r.log.shots > last) {
          last = r.log.shots
          const [hit] = r.ctx.zombies.ray(r.player.eye(new Vector3()), r.player.look(new Vector3())) as {
            part?: string
          }[]
          if (hit) at[hit.part === 'head' ? 'head' : 'body']++
        }
      }
      if (head) expect(at.head, `head at ${head.toArray()}`).toBeGreaterThan(4 * Math.max(1, at.body))
      else expect(at.body).toBeGreaterThan(4)
    }
  })
  it('does not aim at a head behind a plank', () => {
    const r = room(),
      z = r.drowned(0, -9),
      high = new Vector3(0, 1.62, 0),
      y = () => r.player.eye(new Vector3()).y + 9 * Math.tan(r.player.pitch)
    r.ctx.zombies.ray = ((o: Vector3, d: Vector3) => [
      { id: z.id, distance: 9, part: z.position.clone().add(high).sub(o).cross(d).length() < 0.11 ? 'head' : 'torso' },
    ]) as never
    r.run(2)
    expect(Math.abs(y() - 1.62)).toBeLessThan(0.25)
    // The plank covers everything over 1.55 m, two metres in front of it.
    r.ctx.world.ray = ((o: Vector3, d: Vector3) => (o.y + d.y * 7 > 1.55 ? { distance: 7 } : null)) as never
    r.run(2)
    expect(y()).toBeLessThan(1.6)
  })
  it('does not shoot at a wall with a drowned behind it', () => {
    const r = room(),
      z = r.drowned(0, -9)
    r.ctx.zombies.ray = ((o: Vector3, _d: Vector3, max: number) => {
      const distance = Math.hypot(z.position.x - o.x, z.position.z - o.z)
      return max > distance ? [{ id: z.id, distance, part: 'torso' }] : []
    }) as never
    r.ctx.world.ray = (() => ({ distance: 7 })) as never
    r.run(4)
    expect(r.log.shots).toBe(0)
    r.ctx.world.ray = (() => null) as never
    r.run(2)
    expect(r.log.shots).toBeGreaterThan(3)
  })
  it('steps back from one that is close', () => {
    const r = room()
    r.drowned(0, -2)
    r.run(1.5)
    expect(r.player.position.distanceTo(new Vector3(0, 0, -2))).toBeGreaterThan(4)
  })
  it('says which place has no way to it, and which drowned does not move', () => {
    const r = room({ tour: true })
    r.world.path = () => []
    r.run(1)
    expect(r.pilot.report.unreachable.join()).toContain('wall-lever')
    const s = room()
    s.rules.phase = 'rising'
    s.ctx.world.ray = (() => ({ distance: 0.1 })) as never
    s.drowned(30, 30)
    s.run(40)
    expect(s.pilot.report.stuck).toMatchObject([{ id: 1, state: 'chase', tide: 1 }])
    // Somebody who stood next to the player has every reason to stand. Only the time after that counts.
    const t = room()
    t.rules.phase = 'rising'
    t.ctx.world.ray = (() => ({ distance: 0.1 })) as never
    t.world.path = (() => []) as never
    const z = t.drowned(1, 1)
    t.run(30)
    expect(t.player.position.length()).toBeLessThan(0.6)
    z.position.x += 0
    t.player.position.x = -5
    t.run(10)
    expect(t.pilot.report.stuck).toEqual([])
    t.run(20)
    expect(t.pilot.report.stuck.length).toBe(1)
  })
  it('knows a wall from a fight', () => {
    const wall = room()
    wall.run(12, true)
    expect(wall.pilot.report.blocked.join()).toContain('wall-lever')
    const fight = room()
    fight.drowned(2, -2.5)
    fight.run(12, true)
    expect(fight.pilot.report.blocked).toEqual([])
    expect(fight.log.shots).toBeGreaterThan(9)
  })
  it('tours the map', () => {
    const r = room({ tour: true })
    r.run(6)
    expect(r.pilot.report.toured).toBe(1)
    expect(r.pilot.done).toBe(true)
    expect(r.ctx.zombies.spawn()).toBeNull()
    r.pilot.stop()
    expect(r.ctx.zombies.spawn()).toBe(1)
  })
  it('calls off a deadly blow only when asked to, and gives everything back', () => {
    const r = room({ help: true }),
      hurt = r.player.hurt
    hurt.call(r.player, 60)
    hurt.call(r.player, 60)
    expect(r.player.health).toBe(100)
    expect(r.pilot.report.saves).toEqual([1])
    r.pilot.stop()
    r.player.hurt(60)
    r.player.hurt(60)
    expect(r.player.health).toBe(-20)
  })
})
