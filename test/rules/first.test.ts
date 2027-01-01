import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { MAX_BOARDS, type HitPart, type Weapons } from '../../src/contract.ts'
import { DIRECTOR, GAIT, SCRIP, TIDE, pickGait } from '../../src/rules/table.ts'
import { GUNS, startCannery, type Cannery } from '../../tools/rules/cannery.ts'
import { by, clearTo, press, risen, shoot, standAt, state } from './kit.ts'

describe('the table', () => {
  it('has the numbers of the design', () => {
    expect([1, 2, 5, 10, 20].map(TIDE.count)).toEqual([10, 14, 30, 62, 90])
    expect([1, 2, 9].map(TIDE.health)).toEqual([90, 145, 530])
    expect(TIDE.health(10)).toBe(578)
  })
  it('keeps ordinary drowned walking on tides 1 and 2, with the Foreman chosen separately', () => {
    const at = (n: number) => new Set(Array.from({ length: 100 }, (_, i) => pickGait(n, i / 100)))
    expect([...at(1), ...at(2)]).toEqual(['walk', 'walk'])
    for (let n = 1; n < 80; n++) expect(GAIT(n).run + GAIT(n).sprint).toBeLessThanOrEqual(0.951)
    expect(at(3)).toEqual(new Set(['run', 'walk']))
    expect(at(8).has('sprint')).toBe(false)
    expect(at(9).has('sprint')).toBe(true)
  })
})

describe('tides', () => {
  it('come after the first slack water, count down and clear', async () => {
    const c = await startCannery()
    expect(c.rules.phase).toBe('slack')
    c.run(TIDE.first + 0.1)
    expect(c.of('tide:start')).toEqual([{ tide: 1, total: 10 }])
    expect(c.rules.left).toBe(10)
    expect(clearTo(c, 1)).toBe(true)
    expect(c.of('tide:clear')).toEqual([{ tide: 1, slack: TIDE.slack(1) }])
    expect(c.rules.left).toBe(0)
    expect(c.rules.kills).toBe(10)
    c.run(TIDE.slack(1) - 0.5)
    expect(c.rules.tide).toBe(1)
    c.run(1)
    expect(c.rules.tide).toBe(2)
  })
  it('never have more up than zombies.max', async () => {
    const c = await risen()
    c.zombies.max = 5
    let most = 0
    for (let i = 0; i < 60 * 60; i++) {
      c.step()
      most = Math.max(most, c.zombies.alive)
    }
    expect(most).toBe(5)
    expect(c.rules.left).toBe(10)
  })
  it('do not start when there is nowhere to come in', async () => {
    const c = await startCannery()
    c.world.windows.length = 0
    c.reset()
    c.run(60)
    expect(c.rules.tide).toBe(0)
    const far = await startCannery()
    far.world.windows.splice(0, 3)
    far.reset()
    far.run(60)
    expect(far.rules.tide).toBe(0)
  })
  it('end when every spawn is refused', async () => {
    const c = await startCannery(1, { spawns: false })
    c.run(TIDE.first + 25)
    expect(c.count('tide:clear')).toBe(1)
  })
  it('end when one hangs somewhere and all others are refused', async () => {
    const c = await risen()
    c.player.hurt = () => {}
    c.zombies.spawn = () => null
    const b = c.zombies.bodies[0]!
    b.timer = 1e9
    expect(c.rules.left).toBeGreaterThan(1)
    // The other one walks to its window and tears the boards off meanwhile: the clock of being stuck starts after both.
    const walkAndBoards = 40
    c.run(Math.max(DIRECTOR.giveUp, walkAndBoards) + DIRECTOR.stuck + 5)
    expect(c.count('tide:clear')).toBe(1)
  })
  it('go on when all who are up hang somewhere', async () => {
    const c = await startCannery()
    c.player.hurt = () => {}
    c.zombies.max = 3
    for (let t = 0; t < 60 * 420 && !c.count('tide:clear'); t++) {
      c.step()
      for (const b of c.zombies.bodies) b.timer = 1e9
    }
    expect(c.count('tide:clear')).toBe(1)
    expect(c.rules.kills).toBe(0)
  })
  it('end when a body vanishes without a word', async () => {
    const c = await risen()
    c.player.hurt = () => {}
    for (let t = 0; t < 60 * 60 && c.rules.phase === 'rising'; t++) {
      c.step()
      c.zombies.bodies.length = 0
    }
    expect(c.rules.phase).toBe('slack')
    expect(c.rules.kills).toBe(0)
  })
  it.each([[false], [true]])(
    'end when the last one hangs somewhere, and nobody earns it (cannot be hurt: %s)',
    async deaf => {
      const c = await risen()
      c.player.hurt = () => {}
      while (c.rules.left > 1 || !c.zombies.alive) {
        c.step()
        if (c.rules.left > 1) shoot(c)
      }
      c.zombies.bodies[0]!.timer = 1e9
      c.zombies.bodies[0]!.state = 'outside'
      // What the kills in a row pay comes when they have ended.
      c.run(4)
      const { scrip, kills } = c.rules
      if (deaf) c.zombies.damage = () => {}
      c.run(76)
      expect(c.rules.phase).toBe('slack')
      expect([c.rules.scrip, c.rules.kills]).toEqual([scrip, kills])
    },
  )
  it('come in only through zones that are open', async () => {
    const c = await risen(3)
    clearTo(c, 2)
    const zones = () =>
      new Set(c.of('zombie:spawn').map(e => c.world.windows.find(w => w.outside.distanceTo(e.at) < 0.01)!.zone))
    expect(zones()).toEqual(new Set(['packing']))
    c.rules.earn(5000, 'pickup')
    standAt(c, by(c.world.doors, 'freezer'), -1.2)
    c.step()
    press(c)
    clearTo(c, 5)
    expect(zones()).toEqual(new Set(['packing', 'cold']))
  })
})

describe('scrip', () => {
  it('pays 10 a hit, 50 more for a kill, 40 more for the head and 70 more for a melee kill', async () => {
    const c = await risen()
    c.run(10)
    const pay = (part: HitPart, how: 'gun' | 'melee' | 'blast' | 'pickup') => {
      const was = c.rules.scrip
      c.step()
      shoot(c, 1e9, part, how)
      return c.rules.scrip - was
    }
    expect(pay('torso', 'gun')).toBe(60)
    expect(pay('head', 'gun')).toBe(100)
    expect(pay('torso', 'melee')).toBe(130)
    expect(c.rules.kills).toBe(3)
    expect(c.rules.headshots).toBe(1)
  })
  it('pays one hit per shot and body, and a body dies once', async () => {
    const c = await risen()
    c.run(5)
    const was = c.rules.scrip,
      id = c.zombies.bodies[0]!.id
    for (let i = 0; i < 8; i++) shoot(c, 1)
    expect(c.rules.scrip - was).toBe(10)
    c.step()
    shoot(c)
    const died = c.of('zombie:die')[0]!
    c.bus.emit('zombie:die', died)
    c.bus.emit('zombie:hit', {
      id,
      part: 'torso',
      damage: 5,
      point: died.point,
      dir: died.dir,
      weapon: 'sidearm',
      lethal: true,
    })
    expect(c.rules.scrip - was).toBe(70)
    expect(c.rules.kills).toBe(1)
  })
  it('stops paying hits on one body at some point', async () => {
    const c = await risen()
    c.run(5)
    const was = c.rules.scrip
    for (let i = 0; i < 40; i++) {
      c.step()
      shoot(c, 0.01)
    }
    expect(c.rules.scrip - was).toBe(SCRIP.hit * SCRIP.hitsPerBody)
  })
  it('never goes below zero, and takes no nonsense', async () => {
    const c = await startCannery()
    expect(c.rules.spend(501)).toBe(false)
    expect(c.rules.spend(-5)).toBe(false)
    expect(c.rules.spend(NaN)).toBe(false)
    c.rules.earn(NaN, 'hit')
    c.rules.earn(-50, 'hit')
    c.rules.earn(Infinity, 'hit')
    expect(c.rules.scrip).toBe(500)
    expect(c.rules.spend(500)).toBe(true)
    expect(c.rules.spend(1)).toBe(false)
    expect(c.rules.scrip).toBe(0)
  })
})

describe('buying', () => {
  it('says what the key does, without the key or the price', async () => {
    const c = await startCannery()
    c.rules.earn(9000, 'kill')
    c.rules.breakBoard('pack-1', new Vector3())
    const says = [
      ...c.world.doors,
      ...c.world.wallWeapons,
      ...c.world.perks,
      c.world.crates[0]!,
      by(c.world.windows, 'pack-1'),
    ].map(s => {
      standAt(c, s)
      c.step()
      return c.rules.prompt!.label
    })
    expect(says).toContain('Open the freezer door')
    expect(says).toContain('Open the net gate')
    for (const l of says) expect(l).toMatch(/^(Open|Sign out|Take|Work|Nail up) [^0-9\[\]]+$/)
  })
  it('shows a door from both sides, opens it once and takes the price once', async () => {
    const c = await startCannery(),
      door = by(c.world.doors, 'freezer')
    for (const side of [1.2, -1.2]) {
      standAt(c, door, side)
      c.step()
      expect(c.rules.prompt).toMatchObject({ kind: 'door', id: 'freezer', cost: 750, can: false })
    }
    press(c)
    expect(c.of('buy:refused')).toHaveLength(1)
    expect(c.rules.scrip).toBe(500)
    c.rules.earn(1500, 'kill')
    c.step()
    expect(c.rules.prompt!.can).toBe(true)
    press(c)
    press(c)
    press(c)
    expect(c.of('door:open')).toHaveLength(1)
    expect(c.rules.scrip).toBe(1250)
    expect(c.rules.openDoors.has('freezer')).toBe(true)
    expect(c.rules.prompt).toBeNull()
  })
  it('sells a weapon, then ammo for it at half price, and refuses when it is full', async () => {
    const c = await startCannery(),
      { cost, reserve } = GUNS.carbine!
    standAt(c, by(c.world.wallWeapons, 'wall-carbine'))
    c.rules.earn(cost - 500, 'kill')
    c.step()
    // While the weapons part has no overhaul nothing else is offered.
    delete (c.ctx.weapons as Weapons).overhaul
    expect(c.rules.prompt).toMatchObject({ kind: 'weapon', cost, can: true })
    press(c)
    expect(c.weapons.has('carbine')).toBe(true)
    expect(c.rules.scrip).toBe(0)
    c.rules.earn(1000, 'kill')
    c.step()
    expect(c.rules.prompt).toMatchObject({ kind: 'ammo', cost: cost / 2, can: false })
    press(c)
    expect(c.of('buy:refused')).toEqual([{ reason: 'owned', at: expect.anything() }])
    expect(c.rules.scrip).toBe(1000)
    c.weapons.slots[1]!.reserve = 3
    c.step()
    press(c)
    expect(c.weapons.slots[1]!.reserve).toBe(reserve)
    expect(c.rules.scrip).toBe(1000 - cost / 2)
    expect(c.of('buy').map(b => b.kind)).toEqual(['weapon', 'ammo'])
  })
  it('does one thing for one press, however long it is held', async () => {
    const c = await startCannery()
    c.rules.earn(5000, 'kill')
    standAt(c, by(c.world.wallWeapons, 'wall-pump'))
    c.play.use = true
    c.run(3)
    expect(c.of('buy')).toHaveLength(1)
  })
  it('sees nothing behind the player, out of reach, on another floor or behind a wall', async () => {
    const c = await startCannery(),
      rack = by(c.world.wallWeapons, 'wall-pump')
    standAt(c, rack)
    c.step()
    expect(c.rules.prompt).not.toBeNull()
    c.play.lookAt = c.player.position.clone().add(new Vector3(5, 0, 0))
    c.step()
    expect(c.rules.prompt).toBeNull()
    standAt(c, rack, 2.5)
    c.step()
    expect(c.rules.prompt).toBeNull()
    standAt(c, rack)
    c.player.position.y = 3
    c.step()
    expect(c.rules.prompt).toBeNull()
    c.player.position.y = 0
    c.world.ray = () => ({ distance: 0.2 }) as never
    c.run(0.3)
    expect(c.rules.prompt).toBeNull()
  })
})

describe('boards', () => {
  const nailedUp = (c: Cannery) => {
    for (const id of c.rules.boards.keys()) (c.rules.boards as Map<string, number>).set(id, MAX_BOARDS)
  }
  it('are not all there when a run starts, and the same in every run', async () => {
    const c = await startCannery(1),
      first = [...c.rules.boards],
      full = first.filter(([, n]) => n >= MAX_BOARDS)
    expect(full).toEqual([])
    expect(Math.min(...first.map(([, n]) => n))).toBeGreaterThanOrEqual(2)
    // Something to nail in the room where it starts, for all that boards pay before the first tide.
    const here = first
      .filter(([id]) => by(c.world.windows, id).zone === 'packing')
      .reduce((sum, [, n]) => sum + MAX_BOARDS - n, 0)
    expect(here * SCRIP.board).toBeGreaterThanOrEqual(SCRIP.boardsPerTide)
    expect([...(await startCannery(2)).rules.boards]).toEqual(first)
    for (const id of c.rules.boards.keys()) c.rules.breakBoard(id, new Vector3())
    c.rules.reset()
    c.step()
    expect([...c.rules.boards]).toEqual(first)
  })
  it('come off one by one and never below none', async () => {
    const c = await startCannery(),
      dir = new Vector3(0, 0, -1)
    nailedUp(c)
    expect(Array.from({ length: 8 }, () => c.rules.breakBoard('pack-1', dir))).toEqual([5, 4, 3, 2, 1, 0, 0, 0])
    expect(c.count('board:break')).toBe(6)
    expect(c.rules.breakBoard('no such window', dir)).toBe(0)
  })
  it('go back while use is held, with both hands, and pay up to 60 a tide', async () => {
    const c = await startCannery(),
      w = by(c.world.windows, 'pack-1'),
      dir = new Vector3()
    nailedUp(c)
    c.zombies.max = 0
    c.run(TIDE.first + 0.5)
    standAt(c, w)
    c.step()
    expect(c.rules.prompt).toBeNull()
    for (let i = 0; i < 6; i++) c.rules.breakBoard('pack-1', dir)
    c.step()
    expect(c.rules.prompt).toMatchObject({ kind: 'board', cost: 0, can: true })
    c.play.use = true
    c.run(0.4)
    expect(c.rules.progress).toBeGreaterThan(0.4)
    expect(c.weapons.busy).toBe(true)
    c.play.use = false
    c.step()
    expect(c.rules.progress).toBe(0)
    expect(c.weapons.busy).toBe(false)
    expect(c.rules.boards.get('pack-1')).toBe(0)
    c.play.use = true
    for (let i = 0; i < 300; i++) {
      c.step()
      expect(c.weapons.busy, `boarding at tick ${i}`).toBe(c.rules.boards.get('pack-1')! < 6)
    }
    expect(c.rules.boards.get('pack-1')).toBe(6)
    expect(c.weapons.busy).toBe(false)
    expect(c.rules.scrip).toBe(560)
    c.play.use = false
    c.step()
    for (let i = 0; i < 3; i++) c.rules.breakBoard('pack-1', dir)
    c.play.use = true
    c.run(4)
    expect(c.rules.boards.get('pack-1')).toBe(6)
    expect(c.rules.scrip).toBe(560)
  })
  it('pay again in the slack water after a tide', async () => {
    const c = await startCannery(),
      w = by(c.world.windows, 'pack-1'),
      nailed = () => c.of('scrip').filter(e => e.reason === 'board').length
    const all = () => {
      for (let i = 0; i < 6; i++) c.rules.breakBoard('pack-1', new Vector3())
      standAt(c, w)
      c.play.use = true
      c.run(5)
      c.play.use = false
      c.step()
    }
    all()
    expect(nailed()).toBe(6)
    clearTo(c, 1)
    all()
    expect(nailed()).toBe(12)
    c.zombies.max = 0
    c.run(10)
    expect(c.rules.tide).toBe(2)
    all()
    expect(nailed()).toBe(12)
  })
  it('do not exist where the way in is open', async () => {
    const c = await startCannery()
    expect(c.rules.boards.size).toBe(10)
    expect(c.rules.boards.has('slip')).toBe(false)
  })
})

describe('a run', () => {
  it('starts once and ends once', async () => {
    const c = await startCannery()
    c.run(12)
    expect(c.count('run:start')).toBe(1)
    shoot(c)
    c.rules.spend(400)
    c.player.hurt(500, new Vector3())
    c.player.hurt(500, new Vector3())
    c.run(5)
    expect(c.of('run:over')).toEqual([
      {
        tide: 1,
        kills: 1,
        headshots: 0,
        scrip: 60,
        seconds: expect.any(Number),
        streak: 1,
        combo: 0,
        left: 9,
        before: { tide: 0, scrip: 0, streak: 0 },
        blow: { by: 'walk', near: 0, behind: false },
      },
    ])
    const { scrip } = c.rules
    c.rules.earn(50, 'kill')
    expect(c.rules.spend(10)).toBe(false)
    expect(c.rules.scrip).toBe(scrip)
  })
  it('goes on while the player gets up again, and ends when nobody says why they are dead', async () => {
    const c = await startCannery()
    c.zombies.max = 0
    c.run(5)
    c.bus.emit('player:down', { revives: true })
    c.player.alive = false
    c.run(3)
    expect(c.count('run:over')).toBe(0)
    c.player.alive = true
    c.run(20)
    expect(c.count('run:over')).toBe(0)
    c.player.alive = false
    c.run(1)
    expect(c.count('run:over')).toBe(1)
  })
  it('does not start twice when core has already said so', async () => {
    const c = await startCannery()
    c.bus.emit('run:start', { seed: 7 })
    c.run(2)
    expect(c.of('run:start')).toEqual([{ seed: 7 }])
  })
  it('leaves nothing behind after reset', async () => {
    const c = await startCannery(9),
      clean = state(c)
    c.rules.earn(9000, 'kill')
    standAt(c, by(c.world.doors, 'freezer'))
    c.step()
    press(c)
    clearTo(c, 3)
    c.rules.breakBoard('pack-1', new Vector3())
    c.run(20)
    c.play.lookAt = by(c.world.windows, 'pack-1').position
    c.player.position.set(-18, 0, 16)
    c.play.use = true
    c.run(0.3)
    expect(state(c)).not.toBe(clean)
    c.reset()
    expect(state(c)).toBe(clean)
    c.run(TIDE.first + 0.1)
    expect(c.of('tide:start')).toEqual([{ tide: 1, total: 10 }])
  })
  it('is the same again with the same seed, and another one with another', async () => {
    const play = async (seed: number) => {
      const c = await startCannery(seed)
      clearTo(c, 4)
      return JSON.stringify(c.log)
    }
    const [a, b, other] = [await play(5), await play(5), await play(6)]
    expect(a.length).toBeGreaterThan(10000)
    expect(a === b).toBe(true)
    expect(a === other).toBe(false)
  })
})
