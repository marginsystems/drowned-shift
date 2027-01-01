import { Vector3 } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startCannery, type Cannery } from '../../tools/rules/cannery.ts'
import { clearTo } from './kit.ts'

const KEY = 'drowned-shift.best'
function shelf(kept?: string) {
  const map = new Map<string, string>(kept === undefined ? [] : [[KEY, kept]])
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: vi.fn((k: string, v: string) => {
      map.set(k, v)
    }),
    map,
  }
}
function die(c: Cannery) {
  c.bus.emit('player:down', { revives: false })
}
/** Plays to the end of a tide and dies. Gives what run:over said. */
async function play(tide: number) {
  const c = await startCannery(3)
  clearTo(c, tide)
  die(c)
  return { c, over: c.of('run:over')[0]! }
}
afterEach(() => vi.unstubAllGlobals())

describe('the best run', () => {
  it('is kept, each of the three for itself, and there before run:over is heard', async () => {
    const s = shelf(JSON.stringify({ tide: 2, scrip: 999999, streak: 500 }))
    vi.stubGlobal('localStorage', s)
    const c = await startCannery(3)
    expect(c.rules.best).toEqual({ tide: 2, scrip: 999999, streak: 500 })
    let heard = 0
    c.bus.on('run:over', () => {
      heard = c.rules.best!.tide
    })
    clearTo(c, 3)
    die(c)
    expect(heard).toBe(3)
    expect(JSON.parse(s.map.get(KEY)!)).toEqual({ tide: 3, scrip: 999999, streak: 500 })
    c.reset()
    expect(c.rules.best!.tide).toBe(3)
  })
  it('is written only when it is beaten', async () => {
    const s = shelf(JSON.stringify({ tide: 50, scrip: 1e8, streak: 1e4 }))
    vi.stubGlobal('localStorage', s)
    await play(1)
    expect(s.setItem).not.toHaveBeenCalled()
  })
  it('is still known when it was kept before there was a streak', async () => {
    const s = shelf(JSON.stringify({ tide: 9, scrip: 25000 }))
    vi.stubGlobal('localStorage', s)
    const { c, over } = await play(1)
    expect(over.before).toEqual({ tide: 9, scrip: 25000, streak: 0 })
    expect(c.rules.best).toEqual({ tide: 9, scrip: 25000, streak: over.streak })
    expect(JSON.parse(s.map.get(KEY)!)).toEqual(c.rules.best)
  })
  it.each(['', 'rubbish', '[]', '7', '{"tide":"9","scrip":-4,"streak":"8"}', '{"tide":1.5,"scrip":null,"streak":-1}'])(
    'counts %j as nothing',
    async kept => {
      vi.stubGlobal('localStorage', shelf(kept))
      const c = await startCannery()
      expect(c.rules.best).toEqual({ tide: 0, scrip: 0, streak: 0 })
    },
  )
  it('stays in memory when the frame forbids it or it is full', async () => {
    const no = () => {
      throw new Error('denied')
    }
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: no })
    const full = await play(1)
    expect(full.over.streak).toBe(10)
    expect(full.c.rules.best).toEqual({ tide: 1, scrip: full.over.scrip, streak: full.over.streak })
    vi.unstubAllGlobals()
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: no })
    try {
      const { c } = await play(1)
      expect(c.rules.best!.tide).toBe(1)
    } finally {
      Reflect.deleteProperty(globalThis, 'localStorage')
    }
  })
})

describe('the arcade', () => {
  it('keeps practice earnings on the tally and scores the next regular shift normally', async () => {
    const before = { tide: 1, scrip: 10, streak: 1 },
      s = shelf(JSON.stringify(before)),
      score = vi.fn()
    vi.stubGlobal('localStorage', s)
    vi.stubGlobal('OWA', { score })
    const c = await startCannery(3)
    c.ctx.practice = true
    c.reset()
    clearTo(c, 2)
    die(c)
    const earned = c.of('scrip').reduce((total, e) => total + Math.max(0, e.amount), 0)
    expect(earned).toBeGreaterThan(before.scrip)
    expect(c.of('run:over')[0]).toMatchObject({ tide: 2, scrip: earned, before })
    expect(c.rules.best).toEqual(before)
    expect(JSON.parse(s.map.get(KEY)!)).toEqual(before)
    expect(score).not.toHaveBeenCalled()

    c.ctx.practice = false
    c.reset()
    clearTo(c, 1)
    die(c)
    const over = c.of('run:over')[0]!
    expect(over.before).toEqual(before)
    expect(c.rules.best).toMatchObject({ tide: 1, scrip: over.scrip })
    expect(JSON.parse(s.map.get(KEY)!)).toEqual(c.rules.best)
    expect(score.mock.calls).toEqual([[over.scrip, { unit: 'pts' }]])
  })
  it('hears all scrip earned in the run, once', async () => {
    const score = vi.fn()
    vi.stubGlobal('OWA', { score })
    const { c, over } = await play(2)
    c.player.hurt(500, new Vector3())
    die(c)
    c.run(3)
    expect(over.scrip).toBeGreaterThan(1000)
    expect(score.mock.calls).toEqual([[over.scrip, { unit: 'pts' }]])
  })
  it('hears nothing of a run without a tide or without scrip', async () => {
    const score = vi.fn()
    vi.stubGlobal('OWA', { score })
    const early = await startCannery()
    early.run(2)
    early.rules.earn(50, 'board')
    die(early)
    expect(early.rules.best).toEqual({ tide: 0, scrip: 0, streak: 0 })
    const poor = await startCannery()
    poor.run(8)
    die(poor)
    expect(poor.count('run:over')).toBe(1)
    expect(score).not.toHaveBeenCalled()
  })
  it('may fail in any way it likes', async () => {
    for (const OWA of [
      {},
      {
        score: () => {
          throw new Error('no')
        },
      },
      { score: () => Promise.reject(new Error('later')) },
      null,
    ]) {
      vi.stubGlobal('OWA', OWA)
      expect((await play(1)).over.tide).toBe(1)
    }
    await new Promise(r => setTimeout(r, 5))
  })
})
