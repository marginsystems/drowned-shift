// Not whether the game is fair, only that a change has not thrown it over: a few runs of each player with wide limits.
// The real numbers come from tools/rules/simulate.ts with 200 seeds.
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { FEEL, roomAt, startCannery } from '../../tools/rules/cannery.ts'
import { createPlayer } from '../../tools/rules/player.ts'
import { between, PLAYERS, play, summary, type Run } from '../../tools/rules/simulate.ts'
import { by } from './kit.ts'

/** Twelve runs, stopped at tide `last` to keep this short. */
const twelve = async (name: string, last: number) => {
  const runs: Run[] = []
  for (let seed = 1; seed <= 12; seed++) runs.push(await play(PLAYERS[name]!, seed, last))
  return runs
}
const share = (runs: Run[], yes: (r: Run) => boolean) => runs.filter(yes).length / runs.length

describe('balance', () => {
  it('a beginner sees some tides and does not get far', async () => {
    const runs = await twelve('beginner', 14)
    expect(share(runs, r => r.tide >= 4)).toBeGreaterThan(0.7)
    expect(share(runs, r => r.tide <= 9)).toBeGreaterThan(0.7)
  }, 60000)
  it('a decent player gets further, and can buy what a run needs', async () => {
    const runs = await twelve('decent', 10)
    expect(share(runs, r => r.tide >= 8)).toBeGreaterThan(0.6)
    // A wall weapon and a door by tide 3; by tide 6 a tin or two pulls of the crane as well.
    expect(share(runs, r => r.earned[3]! >= 500 + 750)).toBe(1)
    expect(share(runs, r => (r.earned[6] ?? 0) >= 500 + 750 + 1800)).toBeGreaterThan(0.8)
  }, 60000)
  it('a very good one gets through the first ten', async () => {
    const runs = await twelve('good', 10)
    expect(share(runs, r => r.tide >= 10)).toBeGreaterThan(0.75)
  }, 60000)
  it('who stands in a corner does not live long', async () => {
    const runs = await twelve('holds a corner', 10)
    expect(share(runs, r => r.tide <= 6)).toBe(1)
  }, 60000)
  it('a player with scrip in hand goes on shopping, whatever room it is in', async () => {
    for (let seed = 1; seed <= 6; seed++) {
      const r = await play(PLAYERS.good!, seed, 8),
        spent = r.bought.map(b => b.split(':')[1])
      expect(spent, `seed ${seed}: ${r.bought.join(' ')}`).toEqual(
        expect.arrayContaining(['freezer', 'hatch', 'shutter', 'lmg']),
      )
    }
  }, 60000)
  it('the way in the stand-in begins with the next door or the goal, not with where one stands', async () => {
    const c = await startCannery(),
      { player, world } = c,
      carbine = by(world.wallWeapons, 'wall-carbine').position,
      tin = by(world.perks, 'tin-secondwind').position
    for (const d of world.doors) world.setDoor(d.id, true)
    expect(world.path(player.position, tin)).toEqual([tin])
    const way = world.path(player.position, carbine)
    expect(way.at(-1)).toEqual(carbine)
    expect(world.doors.map(d => d.position)).toContainEqual(way[0])
  })
  it('the table goes between its marks, and without them nothing is written', () => {
    expect(between('a <!-- table -->old<!-- /table --> b', 'table', '$& new')).toBe(
      'a <!-- table -->\n$& new\n<!-- /table --> b',
    )
    expect(() => between('a b', 'table', 'new')).toThrow('<!-- table -->')
  })
  it('a hurt player is whole four seconds later, however much was gone', async () => {
    for (const hurt of [10, 90]) {
      const c = await startCannery(1, { spawns: false })
      c.player.hurt(hurt, new Vector3())
      expect(c.player.health).toBe(100 - hurt)
      for (let i = 0; i < 60 * 2.9; i++) c.step(1 / 60)
      expect(c.player.health).toBe(100 - hurt)
      for (let i = 0; i < 60 * 0.6; i++) c.step(1 / 60)
      expect(c.player.health).toBeGreaterThan(100 - hurt * 0.6)
      expect(c.player.health).toBeLessThan(100)
      for (let i = 0; i < 60 * 0.6; i++) c.step(1 / 60)
      expect(c.player.health).toBe(100)
    }
  })
  it('nobody who got that far is not the same as no scrip', () => {
    const run: Run = {
      tide: 4,
      seconds: 60,
      kills: 9,
      scrip: 900,
      earned: [0, 500, 700, 900, 1400],
      bought: [],
      at: [],
      hurt: [],
    }
    expect(summary([run]).by3).toBe(900)
    expect(summary([run]).by6).toBeNaN()
  })
  it('a shut door stops the drowned and their blows', async () => {
    const c = await startCannery(1, { spawns: true }),
      door = by(c.world.doors, 'freezer'),
      other = c.world.windows.find(w => w.zone === 'cold')!
    let blows = 0
    c.bus.on('zombie:swing', () => {
      blows++
    })
    c.zombies.spawn(other, { health: 1e6, gait: 'run', damage: 1 })
    const b = c.zombies.bodies.at(-1)!,
      side = new Vector3(-Math.sin(door.yaw), 0, -Math.cos(door.yaw)).multiplyScalar(0.6)
    if (roomAt(door.position.clone().add(side))?.id !== 'cold') side.negate()
    const there = door.position.clone().add(side)
    b.state = 'chase'
    b.timer = 0
    b.position.copy(there)
    const stand = () => c.player.position.copy(door.position).sub(side)
    for (let i = 0; i < 240; i++) {
      stand()
      c.step(1 / 60)
    }
    expect(roomAt(c.player.position)?.id).toBe('packing')
    expect(blows).toBe(0)
    expect(b.position.distanceTo(there)).toBeLessThan(0.01)
    c.world.setDoor('freezer', true)
    for (let i = 0; i < 240; i++) {
      stand()
      c.step(1 / 60)
    }
    expect(blows).toBeGreaterThan(0)
  })
  it('a walker needs as long from the water to the window as in the real game', async () => {
    const seconds: number[] = []
    for (let seed = 1; seed <= 9; seed++) {
      const c = await startCannery(seed)
      c.zombies.spawn(
        c.world.windows.find(w => !w.open)!,
        { health: 1e6, gait: 'walk', damage: 0 },
      )
      const b = c.zombies.bodies.at(-1)!,
        from = c.ctx.now
      while (b.state === 'outside' && c.ctx.now < from + 40) c.step(1 / 60)
      seconds.push(c.ctx.now - from)
    }
    // Measured in the browser on 24 December 2026: 24 walkers, 10% 12.1 s, median 13.8 s, 90% 15.7 s.
    seconds.sort((x, y) => x - y)
    expect(seconds[0]).toBeGreaterThan(10.5)
    expect(seconds[4]).toBeGreaterThan(11.8)
    expect(seconds[4]).toBeLessThan(15.8)
    expect(seconds[8]).toBeLessThan(18)
  })
  it('the lever throws them on the floor, and again while they get up, but not one that crawls', async () => {
    const c = await startCannery(1, { spawns: true }),
      hit = (b: (typeof c.zombies.bodies)[number]) =>
        c.zombies.damage(c.aim(b), 10, {
          weapon: 'lever',
          dir: new Vector3(0, 0, -1),
          push: FEEL.lever!.push,
          by: 'gun',
        })
    const up = (gait: 'run' | 'crawl') => {
      c.zombies.spawn(c.world.windows[0]!, { health: 1e6, gait, damage: 0 })
      const b = c.zombies.bodies.at(-1)!
      b.state = 'chase'
      b.timer = 0
      return b
    }
    c.step(1 / 60)
    const b = up('run')
    hit(b)
    const first = b.timer
    expect(first).toBeGreaterThan(1.7)
    expect(first).toBeLessThan(3.8)
    hit(b)
    expect(b.timer, 'it lies already').toBe(first)
    while (c.ctx.now < b.lies) c.step(1 / 60)
    const left = b.timer
    hit(b)
    expect(b.timer, 'thrown down again').toBeGreaterThan(left)
    const low = up('crawl')
    hit(low)
    expect(low.timer).toBe(0)
  })
  it('a gun that pushes hard makes them stagger, a light one does not', async () => {
    const c = await startCannery(),
      stop = (weapon: 'lever' | 'smg') => {
        c.zombies.spawn(c.world.windows[0]!, { health: 1e6, gait: 'run', damage: 0 })
        const b = c.zombies.bodies.at(-1)!
        b.state = 'chase'
        b.timer = 0
        c.zombies.damage(c.aim(b), 10, { weapon, dir: new Vector3(0, 0, -1), push: FEEL[weapon]!.push, by: 'gun' })
        return b.timer
      }
    c.step(1 / 60)
    expect(stop('lever')).toBeGreaterThan(0.4)
    expect(stop('smg')).toBe(0)
  })
  it('whoever hangs in the window within reach gets the knife', async () => {
    const c = await startCannery(),
      w = by(c.world.windows, 'pack-1'),
      step = createPlayer(c, PLAYERS['only melee']!, 1)
    let cuts = 0
    c.bus.on('zombie:hit', e => {
      if (e.weapon === 'knife') cuts++
    })
    c.zombies.spawn(w, { health: 1e6, gait: 'walk', damage: 0 })
    const b = c.zombies.bodies[0]!
    for (let i = 0; i < 90; i++) {
      b.state = 'window'
      b.timer = 9
      b.position.copy(w.position)
      c.player.position.copy(w.position).add(w.inside.clone().sub(w.position).setLength(1.5)).setY(0)
      step(1 / 30)
      c.step(1 / 30)
    }
    expect(cuts).toBeGreaterThan(1)
  })
  it('the same seed is the same run', async () => {
    expect(await play(PLAYERS.decent!, 5, 6)).toEqual(await play(PLAYERS.decent!, 5, 6))
  }, 60000)
})
