import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { SPECIAL, TIDE } from '../../src/rules/table.ts'
import { startCannery, type Cannery } from '../../tools/rules/cannery.ts'
import { clearTo, risen, shoot } from './kit.ts'

const over = (c: Cannery) => c.of('run:over').at(-1)!
/** Puts one of them somewhere around the player: metres to the right and ahead of where it looks. */
function put(c: Cannery, i: number, right: number, ahead: number, state: 'chase' | 'dying' = 'chase') {
  const b = c.zombies.bodies[i]!,
    s = Math.sin(c.player.yaw),
    k = Math.cos(c.player.yaw),
    { position: p } = c.player
  b.state = state
  b.position.set(p.x + right * k - ahead * s, p.y, p.z - right * s - ahead * k)
  return b
}
/** Enough of them up, and none of them moves any more. */
async function crowded(seed = 1) {
  const c = await risen(seed)
  while (c.zombies.bodies.length < 5) c.step()
  return c
}
const strike = (c: Cannery, i: number, damage = 1e3) => {
  c.player.hurt(damage, c.zombies.bodies[i]!.position.clone().setY(1.2))
}

describe('the last blow', () => {
  it.each([
    [0, 1, false],
    [0.9, 0.2, false],
    [0, -1, true],
    [-0.9, -0.3, true],
  ])(
    'from %d to the right and %d ahead: behind is %s, whichever way the player looks',
    async (right, ahead, behind) => {
      for (const yaw of [0, 0.8, 2.4, -1.7, Math.PI]) {
        const c = await crowded()
        c.player.yaw = yaw
        for (let i = 0; i < 5; i++) put(c, i, 30 + i, 0)
        put(c, 2, right, ahead).gait = 'sprint'
        strike(c, 2)
        expect(over(c).blow).toEqual({ by: 'sprint', near: 1, behind })
      }
    },
  )
  it('is told by the gait it had then, with how many were within four metres', async () => {
    const c = await crowded()
    for (let i = 0; i < 5; i++) put(c, i, 30 + i, 0)
    put(c, 0, 0, 0.8).gait = 'crawl'
    put(c, 1, 3, 2)
    put(c, 2, 0, -3.9)
    put(c, 3, 1, 1, 'dying')
    put(c, 4, 0, 4.2)
    strike(c, 0)
    expect(over(c).blow).toEqual({ by: 'crawl', near: 3, behind: false })
  })
  it('may be the blast of the player', async () => {
    const c = await crowded()
    for (let i = 0; i < 5; i++) put(c, i, 30 + i, 0)
    put(c, 0, 0, 1)
    const at = c.player.position.clone().setY(0.2)
    c.bus.emit('blast', { at, radius: 3, weapon: 'flare' })
    c.player.hurt(1e3, at)
    expect(over(c).blow).toMatchObject({ by: 'blast', near: 1 })
  })
  it('is not the blast that went up a moment before', async () => {
    const c = await crowded()
    put(c, 0, 0, 1).gait = 'run'
    const at = c.zombies.bodies[0]!.position.clone()
    c.bus.emit('blast', { at, radius: 3, weapon: 'flare' })
    c.step()
    put(c, 0, 0, 1)
    strike(c, 0)
    expect(over(c).blow!.by).toBe('run')
  })
  it('is not told when nothing struck', async () => {
    const c = await crowded()
    put(c, 0, 0, 1)
    strike(c, 0, 10)
    c.bus.emit('player:down', { revives: false })
    expect(over(c)).not.toHaveProperty('blow')
  })
})

describe('the streak', () => {
  it('is the most in a row without being hurt, and the last blow does not take it away', async () => {
    const c = await risen()
    c.player.position.set(0, -50, 0) // Nobody gets there: only this test hurts.
    const down = (n: number) => {
      for (let k = 0; k < n; k++) {
        while (!c.zombies.bodies.some(b => b.state !== 'dying' && b.state !== 'gone')) c.step()
        shoot(c)
        c.run(0.5)
      }
    }
    down(3)
    c.player.hurt(1, new Vector3())
    down(4)
    c.player.hurt(1, new Vector3())
    down(2)
    c.player.hurt(1e3, new Vector3())
    expect(over(c)).toMatchObject({ kills: 9, streak: 4 })
    expect(c.rules.best!.streak).toBe(4)
  })
  it('begins at nothing in a new run', async () => {
    const c = await risen()
    shoot(c)
    c.bus.emit('player:down', { revives: false })
    expect(over(c).streak).toBe(1)
    c.reset()
    c.run(TIDE.first + 1)
    c.bus.emit('player:down', { revives: false })
    expect(over(c)).toMatchObject({ streak: 0, before: { streak: 1 } })
  })
})

describe('what is left to beat', () => {
  it('is how many of the tide were still to come or up, and the best before this run', async () => {
    const c = await crowded()
    const { total } = c.of('tide:start')[0]!
    shoot(c)
    c.bus.emit('player:down', { revives: false })
    expect(over(c)).toMatchObject({ tide: 1, left: total - 1, before: { tide: 0, scrip: 0, streak: 0 } })
    expect(c.rules.best!.tide).toBe(1)
  })
  it('names a special tide only when the run ended in it', async () => {
    const c = await startCannery(4)
    while (!c.rules.special) {
      clearTo(c, c.rules.tide + 1)
      c.run(0.1)
    }
    const kind = c.rules.special,
      was = c.rules.tide
    const d = await startCannery(4)
    clearTo(d, was)
    expect(d.rules.special).toBe(kind)
    d.bus.emit('player:down', { revives: false })
    expect(over(d)).toMatchObject({ tide: was, left: 0 })
    expect(over(d)).not.toHaveProperty('special')
    c.run(SPECIAL.slack + 1)
    c.bus.emit('player:down', { revives: false })
    expect(over(c)).toMatchObject({ tide: was + 1, special: kind })
    expect(over(c).left).toBeGreaterThan(5)
  })
})
