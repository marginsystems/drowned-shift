import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { PickupId } from '../../src/contract.ts'
import { createFinds } from '../../src/rules/finds.ts'
import { CRANE, FIND, OVERHAUL, TIDE, TIN } from '../../src/rules/table.ts'
import { GUNS, seeded, startCannery, type Cannery } from '../../tools/rules/cannery.ts'
import { by, clearTo, hold, press, risen, shoot, standAt, state } from './kit.ts'

async function rich(seed = 1) {
  const c = await startCannery(seed)
  c.zombies.max = 0
  c.rules.earn(100000, 'kill')
  return c
}
const atCrane = (c: Cannery, i = 0) => {
  standAt(c, c.world.crates[i]!, 1.8)
  c.step()
}
const stages = (c: Cannery) => c.of('crate').map(e => e.stage)

describe('the salvage crane', () => {
  it('takes 900, lifts, rolls, offers, and gives the weapon once', async () => {
    const c = await rich()
    atCrane(c)
    expect(c.rules.prompt).toMatchObject({ kind: 'crate', cost: 900, can: true })
    const was = c.rules.scrip
    press(c)
    expect(was - c.rules.scrip).toBe(900)
    expect(stages(c)).toEqual(['lift'])
    press(c)
    expect(c.of('buy:refused')).toEqual([{ reason: 'busy', at: expect.anything() }])
    c.run(CRANE.lift + CRANE.roll)
    expect(stages(c)).toEqual(['lift', 'roll', 'offer'])
    const { weapon, seconds } = c.of('crate')[2]!
    expect(seconds).toBe(10)
    expect(weapon).toBe(c.of('crate')[1]!.weapon)
    expect(c.rules.prompt).toMatchObject({ kind: 'take', cost: 0, can: true })
    press(c)
    expect(c.weapons.has(weapon!)).toBe(true)
    expect(stages(c).at(-1)).toBe('taken')
    press(c)
    expect(was - c.rules.scrip).toBe(1800)
    expect(c.of('buy').map(b => b.kind)).toEqual(['crate', 'crate'])
  })
  it('lets a weapon sink that nobody takes', async () => {
    const c = await rich()
    atCrane(c)
    press(c)
    c.player.position.set(2, 0, 2)
    c.run(CRANE.lift + CRANE.roll + CRANE.offer + 0.1)
    expect(c.of('crate').at(-1)).toMatchObject({ stage: 'sunk', weapon: c.of('crate')[1]!.weapon })
    expect(c.weapons.slots[1]).toBeNull()
    c.run(CRANE.sunk + 0.1)
    atCrane(c)
    expect(c.rules.prompt).toMatchObject({ kind: 'crate', can: true })
  })
  it('never offers what is already carried, and follows the odds', async () => {
    const got = new Map<string, number>()
    for (let seed = 0; seed < 400; seed++) {
      const c = await rich(seed)
      c.weapons.give('smg')
      atCrane(c)
      press(c)
      c.run(CRANE.lift + 0.1)
      const w = c.of('crate')[1]!.weapon!
      got.set(w, (got.get(w) ?? 0) + 1)
    }
    expect(got.has('smg')).toBe(false)
    expect(got.has('sidearm')).toBe(false)
    expect(got.size).toBe(6)
    const sum = 400 / Object.values(GUNS).reduce((n, g) => n + (g.id === 'smg' ? 0 : g.crateOdds), 0)
    for (const [id, n] of got) expect(Math.abs(n - GUNS[id]!.crateOdds * sum)).toBeLessThan(35)
  })
  it('refuses, unpaid, when there is nothing left to draw', async () => {
    const c = await rich()
    c.weapons.has = () => true
    atCrane(c)
    const was = c.rules.scrip
    press(c)
    expect(c.rules.scrip).toBe(was)
    expect(c.of('buy:refused')[0]!.reason).toBe('owned')
    expect(c.count('crate')).toBe(0)
  })
  it('fills up a weapon that was bought while it was at work', async () => {
    const c = await rich()
    atCrane(c)
    press(c)
    c.run(CRANE.lift + CRANE.roll + 0.1)
    const w = c.of('crate')[2]!.weapon!
    c.weapons.give(w)
    c.weapons.slots[1]!.reserve = 0
    press(c)
    expect(c.weapons.slots.filter(s => s?.id === w)).toHaveLength(1)
    expect(c.weapons.slots[1]!.reserve).toBe(GUNS[w]!.reserve)
  })
  it('has something drowned in it now and then, never before the fourth pull, and moves on', async () => {
    let moved = 0
    for (let seed = 0; seed < 40; seed++) {
      const c = await rich(seed)
      let at = 0,
        pulls = 0
      for (let n = 0; n < 12; n++) {
        atCrane(c, at)
        press(c)
        pulls++
        c.run(CRANE.lift + CRANE.roll + 0.1)
        if (c.rules.prompt!.kind === 'take') {
          press(c)
          continue
        }
        moved++
        expect(pulls).toBeGreaterThan(CRANE.safe)
        c.run(CRANE.sunk)
        const [sunk, move] = c.of('crate').slice(-2)
        expect(sunk).not.toHaveProperty('weapon')
        expect(sunk!.stage).toBe('sunk')
        expect(move!.stage).toBe('move')
        const next = c.world.crates.findIndex(s => s.position.equals(move!.at))
        expect(next).not.toBe(at)
        c.run(0.1)
        expect(c.rules.prompt).toBeNull()
        c.run(CRANE.move)
        at = next
        pulls = 0
      }
    }
    expect(moved).toBeGreaterThan(20)
  })
  it('stays where it is when there is no other place', async () => {
    const c = await rich()
    c.world.crates.length = 1
    for (let n = 0; n < 40; n++) {
      atCrane(c)
      press(c)
      c.run(CRANE.lift + CRANE.roll + 0.1)
      press(c)
    }
    expect(stages(c).filter(s => s === 'taken')).toHaveLength(40)
  })
})

describe('the odd tins', () => {
  it('are paid when they are open, once, and go to player and weapons', async () => {
    const c = await rich(),
      tin = by(c.world.perks, 'tin-ironbelly')
    standAt(c, tin)
    c.step()
    expect(c.rules.prompt).toMatchObject({ kind: 'perk', cost: 3000, can: true, hold: 1.4 })
    const was = c.rules.scrip
    hold(c, 1)
    expect(c.rules.scrip).toBe(was)
    expect(c.rules.progress).toBe(0)
    hold(c, 5)
    expect(was - c.rules.scrip).toBe(3000)
    expect(c.player.maxHealth).toBe(200)
    expect(c.rules.prompt).toBeNull()
    expect(c.of('perk')).toEqual([{ perk: 'ironbelly', owned: true }])
    expect(c.of('buy')).toHaveLength(1)
    expect(c.weapons.busy).toBe(false)
  })
  it('stay shut without the scrip', async () => {
    const c = await startCannery()
    standAt(c, by(c.world.perks, 'tin-sealegs'))
    hold(c, 3)
    expect(c.of('buy:refused')).toEqual([{ reason: 'scrip', at: expect.anything() }])
    expect(c.rules.perks.size).toBe(0)
    expect(c.rules.scrip).toBe(500)
  })
  it('make boarding faster with Quick Hands', async () => {
    const c = await rich(),
      w = by(c.world.windows, 'pack-1')
    for (let i = 0; i < 6; i++) c.rules.breakBoard('pack-1', new Vector3())
    standAt(c, w)
    c.step()
    const slow = c.rules.prompt!.hold
    standAt(c, by(c.world.perks, 'tin-quickhands'))
    hold(c, 2)
    standAt(c, w)
    c.step()
    expect(c.rules.prompt!.hold).toBeCloseTo(slow * TIN.quick)
  })
  it('are all lost with Second Wind, which gets the player up once and costs more the next time', async () => {
    const c = await rich()
    for (const id of ['tin-secondwind', 'tin-ironbelly']) {
      standAt(c, by(c.world.perks, id))
      hold(c, 2)
    }
    expect(c.rules.perks.size).toBe(2)
    c.player.hurt(500, new Vector3())
    expect(c.of('player:down')).toEqual([{ revives: true }])
    c.step()
    expect(c.rules.perks.size).toBe(0)
    expect(c.player.maxHealth).toBe(100)
    expect(c.of('perk').slice(-2)).toEqual([
      { perk: 'secondwind', owned: false },
      { perk: 'ironbelly', owned: false },
    ])
    expect(c.count('run:over')).toBe(0)
    standAt(c, by(c.world.perks, 'tin-secondwind'))
    c.step()
    expect(c.rules.prompt).toBeNull()
    c.run(5)
    expect(c.rules.prompt!.cost).toBe(3000)
    c.player.hurt(500, new Vector3())
    expect(c.count('run:over')).toBe(1)
  })
  it('cost what priceOf, the prompt and the purse say: one price', async () => {
    const c = await rich()
    for (const spot of c.world.perks) {
      standAt(c, spot)
      c.step()
      const price = c.rules.priceOf!(spot.perk),
        was = c.rules.scrip
      expect(c.rules.prompt).toMatchObject({ kind: 'perk', cost: price })
      hold(c, 2)
      expect(was - c.rules.scrip, spot.perk).toBe(price)
    }
    expect(c.rules.perks.size).toBe(4)
  })
  it('tell the next price of Second Wind as soon as it is bought, and the first one again in a new run', async () => {
    const c = await rich(),
      said: number[] = []
    c.step()
    c.bus.on('perk', () => said.push(c.rules.priceOf!('secondwind')))
    c.bus.on('run:start', () => said.push(c.rules.priceOf!('secondwind')))
    expect(c.rules.priceOf!('secondwind')).toBe(1500)
    standAt(c, by(c.world.perks, 'tin-secondwind'))
    hold(c, 2)
    c.reset()
    c.step()
    expect(said).toEqual([3000, 1500])
  })
})

describe('what the dead still carry', () => {
  /** Drops one of this kind by asking until it comes, and stands on it. */
  async function find(kind: PickupId) {
    for (let seed = 0; ; seed++) {
      const c = await risen(seed)
      c.player.hurt = () => {}
      for (let i = 0; i < 2; i++) for (const id of c.rules.boards.keys()) c.rules.breakBoard(id, new Vector3())
      for (let t = 0; t < 60 * 60 && !c.count('pickup:drop'); t++) {
        c.step()
        shoot(c, 1e9, 'torso', 'gun', true)
      }
      const e = c.of('pickup:drop')[0]
      if (e?.pickup === kind) return { c, e }
    }
  }
  it('lies where the player can walk, for a while, and is gone after that', async () => {
    const { c, e } = await find('fullcrate')
    expect(e.seconds).toBe(FIND.life)
    expect(c.world.zoneAt(e.at)).toBe('packing')
    expect(e.at.y).toBe(0)
    c.zombies.max = 0
    c.player.position.set(-21, 0, 1)
    c.run(FIND.life - 0.5)
    expect(c.count('pickup:gone')).toBe(0)
    c.run(1)
    expect(c.of('pickup:gone')).toEqual([{ id: e.id }])
    c.player.position.copy(e.at)
    c.run(1)
    expect(c.count('pickup:take')).toBe(0)
  })
  it('Full Crate fills every weapon', async () => {
    const { c, e } = await find('fullcrate')
    c.weapons.give('pump')
    for (const s of c.weapons.slots) s!.mag = s!.reserve = 0
    c.player.position.copy(e.at)
    c.run(0.5)
    expect(c.count('pickup:take')).toBe(1)
    expect(c.weapons.slots.map(s => s!.reserve)).toEqual([GUNS.sidearm!.reserve, GUNS.pump!.reserve])
  })
  it('Dead Calm drops every one of them, for a little each and no find', async () => {
    const { c, e } = await find('deadcalm')
    c.player.position.set(-21, 0, 1)
    c.run(6)
    const up = c.zombies.alive,
      { scrip, kills } = c.rules
    expect(up).toBeGreaterThan(1)
    c.zombies.max = 0
    c.player.position.copy(e.at)
    c.step()
    expect(c.zombies.alive).toBe(0)
    expect(c.rules.kills - kills).toBe(up)
    expect(c.rules.scrip - scrip).toBe(up * FIND.calm)
    expect(c.count('pickup:drop')).toBe(1)
  })
  it('Double Scrip counts twice for 30 s', async () => {
    const { c, e } = await find('doublescrip')
    c.player.position.copy(e.at)
    c.step()
    c.zombies.max = 0
    expect(c.rules.buffs.get('doublescrip')).toBeCloseTo(30, 1)
    const was = c.rules.scrip
    c.rules.earn(10, 'hit')
    expect(c.rules.scrip - was).toBe(20)
    c.run(30.1)
    expect(c.rules.buffs.size).toBe(0)
    c.rules.earn(10, 'hit')
    expect(c.of('scrip').at(-1)!.amount).toBe(10)
  })
  it('Fresh Boards nails up every window, unpaid', async () => {
    const { c, e } = await find('boards')
    const { scrip } = c.rules
    c.player.position.copy(e.at)
    c.step()
    expect([...c.rules.boards.values()].every(n => n === 6)).toBe(true)
    expect(c.count('board:fix')).toBe(10)
    expect(c.rules.scrip).toBe(scrip)
  })
  it('is at most one a tide at first and more later, and never the same twice in a row', async () => {
    let finds = 0
    for (let seed = 0; seed < 12; seed++) {
      const c = await startCannery(seed)
      clearTo(c, 9, true)
      let tide = 0,
        here = 0,
        last = '',
        when = -99,
        left = 0,
        special = false
      for (const l of c.log) {
        if (l.name === 'tide:start') {
          const e = l.e as { total: number; special?: string }
          tide++
          here = 0
          left = e.total
          special = !!e.special
        }
        if (l.name === 'zombie:die') left--
        if (l.name !== 'pickup:drop') continue
        const { pickup } = l.e as { pickup: string }
        // What the last one of a special tide leaves comes on top.
        if (special && left === 0) {
          expect(pickup).toBe('fullcrate')
          last = pickup
          when = l.now
          continue
        }
        finds++
        here++
        expect(here).toBeLessThanOrEqual(FIND.most(tide))
        expect(pickup).not.toBe(last)
        expect(l.now - when).toBeGreaterThanOrEqual(FIND.apart - 0.02)
        last = pickup
        when = l.now
      }
    }
    expect(finds).toBeGreaterThan(60)
    expect(finds).toBeLessThan(12 * 25)
  })
  it('turns up more often in the long tides, so that they do not get poorer by the minute', () => {
    expect([1, 3, 6].map(FIND.hope)).toEqual([2, 2, 2])
    expect(FIND.hope(12)).toBe(4)
    expect(FIND.hope(40)).toBe(4)
    for (let n = 3; n < 40; n++) {
      expect(FIND.hope(n + 1)).toBeGreaterThanOrEqual(FIND.hope(n))
      expect(FIND.most(n)).toBeGreaterThanOrEqual(FIND.hope(n))
    }
  })
  it('brings a Full Crate from the next one down when nobody sells rounds for either gun and both are empty', async () => {
    /** In how many of 12 runs the first one down leaves a Full Crate. */
    async function crates(...guns: [string, number][]) {
      let n = 0
      for (let seed = 1; seed <= 12; seed++) {
        const c = await risen(seed)
        c.weapons.slots = [0, 1].map(i => (guns[i] ? { id: guns[i][0], mag: 0, reserve: guns[i][1] } : null))
        shoot(c, 1e9, 'torso', 'melee')
        if (c.log.some(l => l.name === 'pickup:drop' && (l.e as { pickup: PickupId }).pickup === 'fullcrate')) n++
      }
      return n
    }
    expect(await crates(['harpoon', 0], ['flare', 0])).toBe(12)
    expect(await crates(['sidearm', 0], ['flare', 2])).toBe(12)
    // Rounds are left, a wall sells them, or a hand is free for a gun from the wall.
    for (const guns of [
      [
        ['harpoon', 0],
        ['flare', 9],
      ],
      [
        ['harpoon', 0],
        ['lever', 0],
      ],
      [['harpoon', 0]],
    ] as [string, number][][])
      expect(await crates(...guns)).toBeLessThan(5)
  })
  it('does that once a tide, and again only when it could not be reached', async () => {
    const c = await startCannery(3),
      here = c.player.position.clone(),
      there = here.clone(),
      got: PickupId[] = [],
      drops = () => c.log.filter(l => l.name === 'pickup:drop').map(l => (l.e as { pickup: PickupId }).pickup)
    const dry = true
    there.z -= 3
    const f = createFinds(
      c.ctx,
      new Set([c.world.zoneAt(here)!]),
      new Map(),
      p => {
        got.push(p)
      },
      () => dry,
    )
    const die = (n: number, at = there) => {
      for (let i = 0; i < n; i++) f.died(-1, at)
    }
    f.tide(12)
    die(1)
    expect(drops()).toEqual(['fullcrate'])
    die(3)
    expect(drops().length).toBe(1)
    // Nobody got to it. The next one down has another.
    f.step(FIND.life + 0.1)
    die(1, here)
    expect(drops()).toEqual(['fullcrate', 'fullcrate'])
    f.step(0.01)
    expect(got).toEqual(['fullcrate'])
    die(3)
    expect(drops().length).toBe(2)
    // It is one of the finds of its tide: not sooner after another than they are, and not one more than there may be.
    f.tide(13)
    die(1)
    expect(drops().length).toBe(2)
    f.step(FIND.apart)
    die(1)
    expect(drops().length).toBe(3)
    expect(drops()[2]).toBe('fullcrate')
    f.tide(1)
    f.step(FIND.life + 0.1)
    die(1)
    expect(drops().length).toBe(4)
    f.step(FIND.life + 0.1)
    die(1)
    expect(drops().length).toBe(FIND.most(1) + 3)
  })
  it('loses none when many die at once: the others come later, one after the other', async () => {
    for (let seed = 0; seed < 8; seed++) {
      const c = await startCannery(seed),
        at = c.player.position.clone(),
        f = createFinds(c.ctx, new Set([c.world.zoneAt(at)!]), new Map(), () => {}),
        before = c.count('pickup:drop')
      // Four shares die in one step. At least three of them had something, and there are 8 s between two.
      f.tide(12)
      for (let i = 0; i < TIDE.count(12); i++) f.died(-1, at)
      expect(c.count('pickup:drop') - before).toBe(1)
      f.died(-1, at)
      expect(c.count('pickup:drop') - before).toBe(1)
      for (let n = 2; n <= 3; n++) {
        f.step(FIND.apart + 0.1)
        f.died(-1, at)
        expect(c.count('pickup:drop') - before).toBe(n)
      }
    }
  })
  it('is spread evenly: no tide goes without, and nobody has to put down half a tide for the next one', async () => {
    const mean = [0, 0],
      tides = [0, 0]
    for (let seed = 0; seed < 10; seed++) {
      const c = await startCannery(seed)
      clearTo(c, 12, true)
      let tide = 0,
        total = 0,
        dead = 0,
        since = 0,
        here = 0,
        special = false
      // Two seconds of a crowd may die at once and there are 8 s between two finds, so some more than one and a half shares are allowed.
      const share = () => TIDE.count(tide) / FIND.hope(tide),
        done = () => {
          if (tide < 3 || dead < total) return
          expect(here).toBeGreaterThan(0)
          if (!special) {
            const k = tide < 7 ? 0 : tide > 8 ? 1 : -1
            if (k >= 0) {
              mean[k]! += here
              tides[k]!++
            }
          }
        }
      for (const l of c.log) {
        if (l.name === 'tide:start') {
          const e = l.e as { total: number; special?: string }
          done()
          tide++
          total = e.total
          special = !!e.special
          dead = since = here = 0
        }
        if (l.name === 'zombie:die') {
          dead++
          since++
          if (tide > 2 && here < FIND.most(tide)) expect(since).toBeLessThanOrEqual(1.5 * share() + 14)
        }
        if (l.name === 'pickup:drop') {
          here++
          since = 0
        }
      }
    }
    expect(mean[0]! / tides[0]!).toBeGreaterThan(1.4)
    expect(mean[1]! / tides[1]!).toBeGreaterThan((mean[0]! / tides[0]!) * 1.4)
  })
})

describe('what a spot asks', () => {
  const all = (c: Cannery) =>
    [...c.world.doors, ...c.world.wallWeapons, ...c.world.perks, ...c.world.crates].map(s => c.rules.asks!(s.id))
  it('is known from everywhere, and nothing where nothing is for sale', async () => {
    const c = await startCannery()
    c.zombies.max = 0
    c.step()
    const { doors, wallWeapons, perks, crates, windows } = c.world,
      first = all(c)
    expect(first).toEqual([
      ...doors.map(d => d.cost),
      ...wallWeapons.map(w => GUNS[w.weapon]!.cost),
      ...perks.map(p => TIN.price[p.perk]),
      ...crates.map((_, i) => (i ? -1 : CRANE.price)),
    ])
    expect(windows.map(w => c.rules.asks!(w.id))).toEqual(windows.map(() => -1))
    expect(c.rules.asks!('nowhere')).toBe(-1)
    // Scrip changes nothing about a price. A purchase does, in the very step.
    c.rules.earn(100000, 'kill')
    expect(all(c)).toEqual(first)
    const buy = (s: { id: string; position: Vector3; yaw: number }, metres?: number) => {
      standAt(c, s, metres)
      c.step()
      const was = c.rules.scrip,
        asks = c.rules.asks!(s.id)
      hold(c, 2)
      expect(was - c.rules.scrip, s.id).toBe(asks)
    }
    buy(doors[0]!)
    expect(c.rules.asks!(doors[0]!.id)).toBe(-1)
    buy(by(perks, 'tin-secondwind'))
    expect(c.rules.asks!('tin-secondwind')).toBe(-1)
    expect(c.rules.priceOf!('secondwind')).toBe(TIN.price.secondwind + TIN.again)
    const gun = by(wallWeapons, 'wall-carbine'),
      slot = () => c.weapons.slots.find(s => s?.id === 'carbine')!
    standAt(c, gun)
    c.step()
    press(c)
    for (const price of OVERHAUL.price) {
      expect(c.rules.asks!(gun.id)).toBe(price)
      slot().reserve--
      expect(c.rules.asks!(gun.id)).toBe(GUNS.carbine!.ammoCost)
      slot().reserve++
      buy(gun)
    }
    expect(c.rules.asks!(gun.id)).toBe(-1)
    atCrane(c)
    press(c)
    expect(c.rules.asks!(crates[0]!.id)).toBe(-1)
    c.run(CRANE.lift + CRANE.roll + 0.1)
    expect(c.rules.prompt!.kind).toBe('take')
    expect(c.rules.asks!(crates[0]!.id)).toBe(-1)
    press(c)
    c.run(CRANE.sunk)
    expect(c.rules.asks!(crates[0]!.id)).toBe(CRANE.price)
    c.reset()
    c.step()
    expect(all(c)).toEqual(first)
  })
})

describe('whatever is pressed', () => {
  const spots = (c: Cannery) => [
    ...c.world.doors,
    ...c.world.wallWeapons,
    ...c.world.perks,
    ...c.world.crates,
    ...c.world.windows,
  ]
  it.each(Array.from({ length: 24 }, (_, i) => [i]))('the books are right (seed %i)', async seed => {
    const c = await startCannery(seed),
      dice = seeded(seed + 1000),
      seen = new Set<string>()
    let start = 500
    c.player.hurt = (d, from) => {
      if (dice() < 0.1) {
        c.player.health = 0
        c.bus.emit('player:hurt', { damage: d, health: 0, from })
        if (c.rules.perks.has('secondwind')) c.bus.emit('player:down', { revives: true })
      }
    }
    for (let i = 0; i < 900; i++) {
      const list = spots(c),
        s = list[Math.floor(dice() * list.length)]!
      standAt(c, s, 0.6 + dice() * 1.6)
      c.play.use = dice() < 0.8
      if (dice() < 0.02) c.rules.earn(Math.floor(dice() * 4000), 'kill')
      for (let n = Math.floor(dice() * 30) + 1; n > 0; n--) {
        c.step(1 / 30)
        if (dice() < 0.06) shoot(c)
        if (!(c.rules.scrip >= 0 && c.rules.left >= 0)) throw new Error('below zero')
      }
      c.play.use = false
      c.step()
      // One price: what is asked at a spot is what its prompt says there, and whether one can have it follows from that alone.
      const p = c.rules.prompt
      if (!p || p.kind === 'board' || p.kind === 'take') continue
      const asks = c.rules.asks!(p.id)
      expect({ ...p, can: asks >= 0 && c.rules.scrip >= asks }).toEqual(p)
      if (asks >= 0) expect(asks).toBe(p.cost)
      seen.add(`${p.kind} ${asks < 0 ? 'none' : p.can ? 'yes' : 'poor'}`)
    }
    expect(seen.size).toBeGreaterThan(5)
    const paid = c.of('buy').reduce((n, b) => n + b.cost, 0)
    for (const e of c.of('scrip')) {
      start += e.amount
      expect(e.total).toBe(start)
    }
    expect(c.rules.scrip).toBe(start)
    expect(
      -c
        .of('scrip')
        .filter(e => e.amount < 0)
        .reduce((n, e) => n + e.amount, 0),
    ).toBe(paid)
    const doors = c
      .of('buy')
      .filter(b => b.kind === 'door')
      .map(b => b.id)
    expect(new Set(doors).size).toBe(doors.length)
    const has = new Set<string>()
    for (const l of c.log)
      if (l.name === 'perk') {
        const { perk, owned } = l.e as { perk: string; owned: boolean }
        expect(has.has(perk)).toBe(!owned)
        if (owned) has.add(perk)
        else has.delete(perk)
      }
    expect(c.count('buy')).toBeGreaterThan(5)
  })
  it.each(['lift', 'roll', 'offer', 'sunk', 'move'])('reset during %s leaves nothing behind', async stage => {
    for (let seed = 0; ; seed++) {
      const c = await startCannery(seed),
        clean = state(c)
      c.zombies.max = 0
      c.rules.earn(100000, 'kill')
      for (let n = 0; n < 5000 && c.of('crate').at(-1)?.stage !== stage; n++) {
        atCrane(c)
        if (n % 3 === 0 && c.rules.prompt?.kind === 'crate') press(c)
        else if (n % 60 === 1 && stage !== 'sunk') press(c)
      }
      if (c.of('crate').at(-1)?.stage !== stage) continue
      c.reset()
      c.zombies.max = 24
      expect(state(c)).toBe(clean)
      atCrane(c)
      expect(c.rules.prompt).toMatchObject({ kind: 'crate', cost: 900, can: false })
      c.run(5)
      expect(c.count('crate')).toBe(0)
      return
    }
  })
})
