import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { Events } from '../../src/contract.ts'
import { createCombo } from '../../src/rules/combo.ts'
import { COMBO, MOMENT, STRAGGLER, TIDE } from '../../src/rules/table.ts'
import { startCannery, type Cannery } from '../../tools/rules/cannery.ts'
import { createPlayer, SKILLS } from '../../tools/rules/player.ts'
import { clearTo } from './kit.ts'

type Moment = Events['moment']
const STEP = 1 / 60
/** A tide in which nobody moves or bites, so that only the test decides who falls when. A late one has more of them. */
async function calm(tide = 1, seed = 1) {
  const c = await startCannery(seed)
  if (tide > 1) clearTo(c, tide - 1)
  c.zombies.step = () => {}
  while (c.rules.phase !== 'rising' || c.zombies.bodies.length < 5) c.step()
  return c
}
/** Puts n of them down in this very moment, far away from the player, and lets the step pass. */
function fell(c: Cannery, n = 1, by: 'gun' | 'melee' | 'blast' | 'pickup' = 'gun') {
  for (let i = 0; i < n; i++) {
    const b = c.zombies.bodies[0]!
    c.zombies.damage(c.aim(b), 1e9, { weapon: 'sidearm', dir: new Vector3(0, 0, -1), push: 0, by })
  }
  c.step()
}
/** So many one after the other, half a second apart, which is too slow for a multi. Waits when nobody is up. */
function row(c: Cannery, n: number) {
  for (let i = 0; i < n; i++) {
    c.run(0.5)
    while (!c.zombies.bodies.length) c.step()
    fell(c)
  }
}
const moments = (c: Cannery) => c.log.flatMap(l => (l.name === 'moment' ? [{ ...(l.e as Moment), now: l.now }] : []))
/** What c.of gives from here on. */
function since(c: Cannery) {
  const from = c.log.length
  return <K extends keyof Events>(name: K) =>
    c.log
      .slice(from)
      .filter(l => l.name === name)
      .map(l => l.e as Events[K])
}

describe('a combo', () => {
  it('is told from the second kill on, once a step, and once when its time is up', async () => {
    const c = await calm(),
      of = since(c)
    fell(c)
    expect(of('combo')).toEqual([])
    c.run(1)
    fell(c)
    fell(c, 2)
    expect(of('combo').map(e => [e.count, e.over])).toEqual([
      [2, undefined],
      [4, undefined],
    ])
    expect(Math.abs(of('combo')[1]!.seconds! - COMBO.window(4))).toBeLessThan(STEP * 1.01)
    c.run(COMBO.window(4) - 2 * STEP)
    expect(of('combo').length).toBe(2)
    c.run(3 * STEP)
    expect(of('combo').slice(2)).toEqual([{ count: 4, at: expect.any(Vector3), over: true }])
    c.run(5)
    expect(of('combo').length).toBe(3)
  })
  it('of one is none', async () => {
    const c = await calm(),
      of = since(c)
    fell(c)
    c.run(5)
    fell(c)
    c.run(5)
    expect(of('combo')).toEqual([])
  })
  it('leaves less time the longer it gets, down to a floor', () => {
    for (let n = 1; n < 60; n++) {
      expect(COMBO.window(n + 1)).toBeLessThanOrEqual(COMBO.window(n))
      expect(COMBO.window(n)).toBeGreaterThanOrEqual(1.5)
    }
    expect(COMBO.window(1)).toBe(3)
    expect(COMBO.window(40)).toBe(1.5)
  })
  it('does not take one that falls in the very step in which time has run out', async () => {
    // The drowned and the guns take their step before the rules do.
    for (const late of [0, 1]) {
      const c = await calm(),
        of = since(c)
      fell(c)
      const until = c.ctx.now - STEP + COMBO.window(1)
      let done = false
      c.zombies.step = () => {
        if (!done && c.ctx.now + STEP * (1 - late) > until + 1e-6) {
          done = true
          expect(c.ctx.now > until).toBe(late === 1)
          c.zombies.damage(c.aim(c.zombies.bodies[0]!), 1e9, {
            weapon: 'sidearm',
            dir: new Vector3(0, 0, -1),
            push: 0,
            by: 'gun',
          })
        }
      }
      c.run(COMBO.window(1) + 4 * STEP)
      expect(done).toBe(true)
      expect(of('combo').map(e => e.count)).toEqual(late ? [] : [2])
    }
  })
  it('ends when the player is hurt, still pays, and the next kill is the first of a new one', async () => {
    const c = await calm(),
      of = since(c)
    row(c, 4)
    const was = c.rules.scrip
    c.player.hurt(10, new Vector3())
    expect(of('combo').at(-1)).toMatchObject({ count: 4, over: true })
    expect(c.rules.scrip - was).toBe(COMBO.pay(4))
    fell(c)
    expect(of('combo').at(-1)!.over).toBe(true)
    fell(c)
    expect(of('combo').at(-1)!.count).toBe(2)
  })
  it('pays ten for each from the third on, as scrip of its own', async () => {
    expect([1, 2, 3, 5, 12].map(COMBO.pay)).toEqual([0, 0, 10, 30, 100])
    const c = await calm(),
      of = since(c)
    row(c, 5)
    c.run(4)
    expect(
      of('scrip')
        .filter(e => e.reason === 'combo')
        .map(e => e.amount),
    ).toEqual([30])
    // Two in a row are told, but not paid.
    row(c, 2)
    c.run(4)
    expect(of('scrip').filter(e => e.reason === 'combo').length).toBe(1)
    expect(
      of('combo')
        .filter(e => e.over)
        .map(e => e.count),
    ).toEqual([5, 2])
  })
  it('is kept alive by nothing that is no deed: not by Dead Calm, not by what the sea takes back', async () => {
    const c = await calm(6)
    c.run(MOMENT.apart)
    const of = since(c)
    fell(c)
    c.run(0.2)
    fell(c, 3, 'pickup')
    expect(of('combo')).toEqual([])
    expect(of('moment')).toEqual([])
    c.run(COMBO.window(1) - 1)
    fell(c, 1, 'pickup')
    c.run(1)
    while (!c.zombies.bodies.length) c.step()
    fell(c)
    expect(of('combo')).toEqual([])
  })
  it('the best one of the run is told when it is over, also the one that ended with it', async () => {
    const c = await calm()
    row(c, 5)
    c.run(4)
    row(c, 3)
    c.bus.emit('player:down', { revives: false })
    expect(c.of('run:over')[0]!.combo).toBe(5)
    expect(c.of('combo').at(-1)).toMatchObject({ count: 3, over: true })
    // Its pay still counts for the run.
    const earned = c.of('scrip').reduce((n, e) => n + Math.max(0, e.amount), 0)
    expect(c.of('run:over')[0]!.scrip).toBe(earned)
    const d = await calm()
    row(d, 3)
    d.run(4)
    row(d, 6)
    d.bus.emit('player:down', { revives: false })
    expect(d.of('run:over')[0]!.combo).toBe(6)
    d.reset()
    d.step()
    d.bus.emit('player:down', { revives: false })
    expect(d.of('run:over').at(-1)!.combo).toBe(0)
  })
})

describe('a moment', () => {
  /** Nothing has happened for long enough. */
  const rest = (c: Cannery) => c.run(MOMENT.apart + 0.1)
  it('comes at a combo of five, of ten and of every ten after that', async () => {
    const c = await calm(12)
    rest(c)
    const from = c.log.length,
      at: number[] = []
    c.bus.on('moment', e => {
      if (e.kind === 'combo') at.push(c.of('combo').at(-1)!.count)
    })
    // One a second, so that there are more than 12 s between two.
    for (let i = 0; i < 32; i++) {
      c.run(1.3)
      while (!c.zombies.bodies.length) c.step()
      fell(c)
    }
    expect(c.log.slice(from).some(l => l.name === 'combo' && (l.e as Events['combo']).over)).toBe(false)
    expect(at).toEqual([5, 20, 30])
    expect(moments(c).at(-1)).toMatchObject({ kind: 'combo', safe: false })
  })
  it('comes for three within 0.4 s, not for two and not for three that take longer', async () => {
    const c = await calm(6)
    rest(c)
    const n = moments(c).length
    fell(c, 2)
    c.run(1)
    fell(c)
    c.run(0.25)
    fell(c)
    c.run(0.25)
    fell(c)
    expect(
      moments(c)
        .slice(n)
        .filter(m => m.kind === 'multi'),
    ).toEqual([])
    c.run(4)
    rest(c)
    fell(c)
    c.run(0.15)
    fell(c)
    c.run(0.15)
    const id = c.zombies.bodies[0]!.id
    fell(c)
    expect(moments(c).at(-1)).toMatchObject({ kind: 'multi', id, safe: false })
    expect(moments(c).at(-1)!.dir!.z).toBe(-1)
  })
  it.each([
    [1.9, 35, true],
    [2.1, 35, false],
    [1, 36, false],
    [1, 1, true],
    [1, 0, false],
  ])('comes for a kill at %d m with %d health: %s', async (metres, health, yes) => {
    const c = await calm(6)
    rest(c)
    const n = moments(c).length,
      b = c.zombies.bodies[0]!
    b.position.copy(c.player.position).x += metres
    c.player.health = health
    fell(c)
    expect(
      moments(c)
        .slice(n)
        .map(m => m.kind),
    ).toEqual(yes ? ['close'] : [])
  })
  it('is only one when several fall together: last, then multi, then close, then combo', async () => {
    const c = await calm(6)
    rest(c)
    row(c, 4)
    while (c.zombies.bodies.length < 3) c.step()
    let n = moments(c).length
    for (const b of c.zombies.bodies) b.position.copy(c.player.position)
    c.player.health = 20
    fell(c)
    expect(
      moments(c)
        .slice(n)
        .map(m => m.kind),
    ).toEqual(['close'])
    c.run(4)
    rest(c)
    while (c.zombies.bodies.length < 3) c.step()
    n = moments(c).length
    for (const b of c.zombies.bodies) b.position.copy(c.player.position)
    c.player.health = 20
    fell(c, 3)
    expect(
      moments(c)
        .slice(n)
        .map(m => m.kind),
    ).toEqual(['multi'])
    // All that are left of a first tide at once.
    const d = await calm()
    while (d.rules.left > 3) {
      while (!d.zombies.bodies.length) d.step()
      d.run(3.1)
      fell(d)
    }
    d.run(MOMENT.apart)
    while (d.zombies.bodies.length < 3) d.step()
    d.player.health = 20
    for (const b of d.zombies.bodies) b.position.copy(d.player.position)
    n = moments(d).length
    fell(d, 3)
    expect(moments(d).slice(n)).toMatchObject([{ kind: 'last', safe: true }])
  })
  it('never comes twice in 12 s', async () => {
    for (let seed = 1; seed <= 6; seed++) {
      const c = await startCannery(seed)
      clearTo(c, 14)
      const m = moments(c)
      expect(m.length).toBeGreaterThan(20)
      m.slice(1).forEach((e, i) => {
        expect(e.now - m[i]!.now).toBeGreaterThanOrEqual(MOMENT.apart - 1e-6)
      })
    }
  })
  it('of another kind gives way when few are left, from tide 4 on', async () => {
    const until = async (c: Cannery, left: number) => {
      while (c.rules.left > left) {
        while (!c.zombies.bodies.length) c.step()
        c.run(3.1)
        fell(c)
      }
      while (c.zombies.bodies.length < left - +(c.rules.tide >= STRAGGLER.from)) c.step()
      rest(c)
    }
    // Three at once: with seven left four stay, with eight one more.
    for (const [tide, left, yes] of [
      [4, 7, false],
      [4, 8, true],
      [3, 7, true],
    ] as const) {
      const c = await calm(tide)
      await until(c, left)
      const n = moments(c).length
      fell(c, 3)
      expect(
        moments(c)
          .slice(n)
          .map(m => m.kind),
      ).toEqual(yes ? ['multi'] : [])
    }
  })
  it('comes at the end of a tide also when Dead Calm ends it, but not as a multi, and that is no combo', async () => {
    const c = await calm()
    while (c.rules.left > 4) {
      while (!c.zombies.bodies.length) c.step()
      c.run(3.1)
      fell(c)
    }
    while (c.zombies.bodies.length < 4) c.step()
    rest(c)
    const of = since(c)
    const b = c.zombies.bodies.at(-1)!,
      at = c.aim(b).point.toArray()
    c.zombies.killAll('pickup')
    c.step()
    expect(c.rules.phase).toBe('slack')
    c.run(2)
    expect(of('moment')).toMatchObject([{ kind: 'last', id: b.id, safe: true }])
    expect(of('moment')[0]!.at.toArray()).toEqual(at)
    expect(of('combo')).toEqual([])
    // In the middle of one there is none.
    const d = await calm(6)
    rest(d)
    const od = since(d)
    d.zombies.killAll('pickup')
    d.step()
    expect(d.rules.phase).toBe('rising')
    expect(od('moment')).toEqual([])
  })
})

describe('safe', () => {
  /** One is left of the first tide, and nothing has happened for a while. */
  async function one() {
    const c = await calm()
    while (c.rules.left > 1) {
      while (!c.zombies.bodies.length) c.step()
      c.run(3.1)
      fell(c)
    }
    c.run(MOMENT.apart)
    return c
  }
  it('is the last one of a tide, with nobody else up', async () => {
    const c = await one()
    fell(c)
    expect(moments(c).at(-1)).toMatchObject({ kind: 'last', safe: true })
  })
  it('is not when somebody is up whom the tide has lost sight of', async () => {
    const c = await one()
    c.zombies.bodies.push({ ...c.zombies.bodies[0]!, id: 999, position: new Vector3(5, 0, 5) })
    fell(c)
    expect(moments(c).at(-1)).toMatchObject({ kind: 'last', safe: false })
  })
  it('is not when the player lies on the floor', async () => {
    const c = await one()
    c.player.step = () => {}
    c.player.health = 0
    fell(c)
    expect(moments(c).at(-1)).toMatchObject({ kind: 'last', safe: false })
  })
  it('is not when somebody comes sooner than in four seconds, and a new run starts without a wait', async () => {
    const c = await calm(),
      combo = createCombo(c.ctx, () => {}),
      e = {
        id: 1,
        part: 'head',
        point: new Vector3(),
        dir: new Vector3(),
        weapon: 'sidearm',
        by: 'gun',
        gibbed: false,
      } as const,
      at = c.ctx.now
    c.zombies.bodies.length = 0
    const n = moments(c).length
    for (const slack of [MOMENT.safe - 0.1, MOMENT.safe]) {
      combo.reset()
      combo.last(e)
      combo.step({ tide: 1, left: 0, slack })
    }
    expect(
      moments(c)
        .slice(n)
        .map(m => m.safe),
    ).toEqual([false, true])
    expect(c.ctx.now).toBe(at)
  })
  it('is never wrong: nobody is up, nobody comes in and nobody is hurt for four seconds, in whole runs of three players', async () => {
    let seen = 0,
      last = 0,
      tides = 0
    for (const skill of Object.values(SKILLS))
      for (let seed = 1; seed <= 6; seed++) {
        const c = await startCannery(seed),
          step = createPlayer(c, skill, seed)
        let until = -1,
          over = false
        c.keep = false
        c.bus.on('tide:clear', () => {
          tides++
        })
        c.bus.on('moment', e => {
          if (e.kind === 'last') last++
          if (e.safe) {
            seen++
            expect(e.kind).toBe('last')
            expect(c.zombies.bodies.length).toBe(0)
            expect(c.player.health).toBeGreaterThan(0)
            until = c.ctx.now + MOMENT.safe
          }
        })
        for (const name of ['zombie:spawn', 'player:hurt'] as const)
          c.bus.on(name, () => {
            expect(c.ctx.now).toBeGreaterThan(until)
          })
        c.bus.on('run:over', () => {
          over = true
        })
        while (!over && c.rules.tide < 16) {
          step(1 / 30)
          c.step(1 / 30)
        }
      }
    expect(seen).toBeGreaterThan(60)
    expect(seen).toBe(last)
    // Nearly every tide that is won ends with one.
    expect(last / tides).toBeGreaterThan(0.85)
    for (let n = 1; n < 40; n++) expect(TIDE.slack(n)).toBeGreaterThan(MOMENT.safe)
  }, 60000)
})

it('a run is the same whatever the settings say', async () => {
  const play = async (on: boolean) => {
    const c = await startCannery(4)
    Object.assign(c.ctx, { settings: { cinematic: on, fewerFlashes: on, shake: +on } })
    const step = createPlayer(c, SKILLS.decent!, 4)
    while (c.rules.tide < 7 && !c.count('run:over')) {
      step(1 / 30)
      c.step(1 / 30)
    }
    return JSON.stringify(c.log)
  }
  const a = await play(true)
  expect(a).toContain('"moment"')
  expect(a).toContain('"combo"')
  expect(await play(false)).toBe(a)
}, 60000)
