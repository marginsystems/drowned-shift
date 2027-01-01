import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { createAction, type Slot } from '../../src/weapons/action.ts'
import { GUNS, reloadTime, type Gun } from '../../src/weapons/table.ts'
import { createDice } from '../player/room.ts'

const like = (over: { stats?: Partial<Gun['stats']>; feel?: Partial<Gun['feel']> }): Gun => ({
  stats: { ...GUNS.sidearm.stats, ...over.stats },
  feel: { ...GUNS.sidearm.feel, ...over.feel },
})
const single = (stats: Partial<Gun['stats']> = {}) =>
  like({ stats: { mag: 6, ...stats }, feel: { reload: { kind: 'single', open: 0.3, each: 0.5, close: 0.3 } } })
/** @param lot which round of a magazine jams the gun, from 0. As it is: none. */
function hold(gun: Gun, mag = gun.stats.mag, reserve = gun.stats.reserve, lot = () => Infinity, pair?: () => boolean) {
  const log: string[] = [],
    shots: number[] = [],
    slot: Slot = { id: gun.stats.id, mag, reserve }
  let now = 0
  const action = createAction({
    shoot: late => {
      shots.push(now - late)
      log.push('shot')
    },
    dry: () => log.push('dry'),
    stage: s => log.push(s),
    cycle: () => log.push('cycle'),
    lot,
    pair,
    jam: what => log.push(what),
  })
  action.take(gun, slot)
  return {
    action,
    slot,
    log,
    shots,
    step(seconds: number, held = false, pressed = false, dt = STEP, rate = 1) {
      for (let i = Math.round(seconds / dt); i > 0; i--) {
        now += dt
        action.step(dt, pressed, held, true, rate)
        pressed = false
      }
    },
  }
}

describe('rate of fire', () => {
  it('is exact, whatever the step', () => {
    for (const rpm of [380, 560, 840, 1100])
      for (const dt of [1 / 30, STEP, 1 / 144]) {
        const g = hold(like({ stats: { rpm, auto: true, mag: 9999 } }))
        g.step(10, true, true, dt)
        expect(
          Math.abs(g.shots.length - (1 + Math.floor(((10 - dt) * rpm) / 60))),
          `${rpm} at ${dt}`,
        ).toBeLessThanOrEqual(1)
        for (let i = 1; i < g.shots.length; i++) expect(g.shots[i] - g.shots[i - 1]).toBeCloseTo(60 / rpm, 6)
      }
  })
  it('answers in the step that sees the click', () => {
    const g = hold(GUNS.sidearm)
    g.step(1)
    g.step(STEP, true, true)
    expect(g.shots).toHaveLength(1)
  })
  it('a gun that is not automatic fires once per pull, and never faster than it can', () => {
    const g = hold(like({ stats: { mag: 9999 } }))
    g.step(1, true, true)
    expect(g.shots).toHaveLength(1)
    const h = hold(like({ stats: { mag: 9999, rpm: 400 } }))
    for (let i = 0; i < 600; i++) h.step(STEP, true, i % 2 === 0)
    expect(h.shots.length).toBeLessThanOrEqual(67)
    expect(h.shots.length).toBeGreaterThanOrEqual(66)
  })
  it('a click just before it is ready counts', () => {
    const g = hold(GUNS.sidearm)
    g.step(0.06, true, true)
    g.step(0.2, false, true)
    expect(g.shots).toHaveLength(2)
  })
})

describe('every weapon', () => {
  for (const [id, gun] of Object.entries(GUNS))
    it(`${id} keeps its own time and is empty after its last round`, () => {
      const g = hold(gun, gun.stats.mag, 0)
      let i = 0
      while (g.slot.mag > 0 && i++ < 60 * 40) g.step(STEP, true, i % 2 === 0)
      expect(g.shots).toHaveLength(gun.stats.mag)
      const each = 60 / gun.stats.rpm
      for (let n = 1; n < g.shots.length; n++) {
        const gap = g.shots[n] - g.shots[n - 1]
        expect(gap).toBeGreaterThan(each - 1e-6)
        expect(gap).toBeLessThan(each + STEP * 3)
      }
      if (gun.feel.cycle) expect(gun.feel.cycle).toBeLessThan(each)
      expect(gun.feel.pattern[gun.feel.loop]).toBeDefined()
      expect(gun.stats.reload).toBeCloseTo(reloadTime(gun, false, gun.stats.mag), 6)
    })
  it('the lever is worked once after each shot, and a reload waits for it', () => {
    const g = hold(GUNS.lever, 7, 10)
    g.step(STEP, true, true)
    g.action.start()
    expect(g.action.busy).toBe(false)
    g.step(0.4)
    expect(g.log).toEqual(['shot', 'cycle', 'start'])
    expect(g.action.busy).toBe(true)
  })
})

describe('Gullscare chambers', () => {
  it('draws once for a full reload, seats the pair together and keeps a buffered shot behind the lock', () => {
    let picks = 0
    const pair = () => {
      picks++
      return true
    }
    for (const [mag, reserve] of [
      [1, 3],
      [0, 1],
    ]) {
      const one = hold(GUNS.pump, mag, reserve, undefined, pair)
      one.action.start()
      one.step(2)
      expect(one.slot.mag).toBe(mag + 1)
    }
    expect(picks).toBe(0)
    const g = hold(GUNS.pump, 0, 2, undefined, pair)
    g.action.start()
    expect(g.action.pair).toBe(true)
    g.action.step(1.289, false, false, true)
    expect([g.slot.mag, g.slot.reserve]).toEqual([0, 2])
    expect(g.action.done).toBeCloseTo(1.289 / 2.06, 6)
    g.action.step(0.002, true, true, true)
    expect([g.slot.mag, g.slot.reserve, g.action.loadingMag]).toEqual([2, 0, 0])
    expect(g.action.done).toBeCloseTo(1.291 / 2.06, 6)
    g.action.step(0.768, false, false, true)
    expect(g.action.done).toBeCloseTo(2.059 / 2.06, 6)
    expect(g.log).toEqual(['start', 'out', 'in'])
    g.action.step(0.002, false, false, true)
    expect(g.log).toEqual(['start', 'out', 'in', 'rack', 'done', 'shot'])
    expect([g.slot.mag, g.slot.reserve, g.slot.spent]).toEqual([1, 0, 1])
    expect(g.action.pair).toBe(false)
    expect(picks).toBe(1)
  })
  it('fires left then right, leaves both cases in the breech and loads right first', () => {
    const g = hold(GUNS.pump)
    g.step(0.35, true, true)
    expect(g.slot.spent).toBe(1)
    g.step(0.1, true, true)
    expect(g.slot.spent).toBe(3)
    expect(g.log).toEqual(['shot', 'shot'])
    g.action.start()
    expect(g.action.spent).toBe(3)
    g.step(0.6)
    expect([g.action.stage, g.slot.spent, g.slot.mag]).toEqual(['each', 0, 0])
    g.step(0.75)
    expect([g.slot.mag, g.slot.reserve, g.action.loadingMag]).toEqual([1, 41, 1])
    g.action.cancel()
    g.step(STEP, true, true)
    expect([g.slot.spent, g.slot.mag]).toEqual([2, 0])
  })
  it('commits at rim contact and holds that bore until the hand leaves', () => {
    const g = hold(GUNS.pump, 0)
    g.action.start()
    g.action.step(1.09, false, false, true)
    expect([g.slot.mag, g.action.loadingMag]).toEqual([0, 0])
    const before = g.action.done
    g.action.step(0.005, false, false, true)
    expect([g.slot.mag, g.action.loadingMag, g.slot.reserve]).toEqual([1, 0, 41])
    expect(g.action.done - before).toBeCloseTo(0.005 / 2.5, 6)
    g.action.cancel()
    expect([g.slot.mag, g.action.loadingMag]).toEqual([1, 1])
  })
  it('retains the live shell on a top-up and never invents a left shell with one in reserve', () => {
    for (const left of [0, 1]) {
      const g = hold(GUNS.pump, left, 1)
      g.action.start()
      g.step(1.85)
      expect(g.log).toEqual(['start', 'out', 'in', 'rack', 'done'])
      expect(g.slot.mag).toBe(left + 1)
      expect(g.slot.reserve).toBe(0)
      g.step(STEP, true, true)
      expect(g.slot.spent).toBe(left ? 1 : 2)
    }
  })
  it('finishes the shell in hand and locks before a buffered shot, unless interrupted', () => {
    for (const cancel of [false, true]) {
      const g = hold(GUNS.pump, 0)
      g.action.start()
      g.step(0.98)
      g.step(0.4, false, true)
      expect(g.action.stage).toBe('close')
      expect(g.log).toEqual(['start', 'out', 'in'])
      if (cancel) g.action.cancel()
      g.step(0.45)
      expect(g.log.slice(3)).toEqual(cancel ? [] : ['rack', 'done', 'shot'])
      expect([g.slot.mag, g.slot.reserve]).toEqual([cancel ? 1 : 0, 41])
    }
  })
  it('cancels at every tick of normal and Quick Hands reloads without losing or duplicating shells', () => {
    for (const rate of [1, 1.45])
      for (const [left, pair] of [
        [0, false],
        [1, false],
        [0, true],
      ] as const)
        for (let i = 0; i < 155; i++) {
          const g = hold(GUNS.pump, left, 42, undefined, () => pair)
          g.action.start()
          g.step(i * STEP, false, false, STEP, rate)
          g.action.take(GUNS.sidearm, null)
          g.action.take(GUNS.pump, g.slot)
          expect(g.action.pair).toBe(false)
          expect(g.slot.mag).toBe(g.log.filter(s => s === 'in').length * (pair ? 2 : 1) + left)
          expect(g.slot.mag + g.slot.reserve).toBe(42 + left)
          g.action.start()
          g.step(3)
          expect([g.slot.mag, g.slot.reserve, g.shots.length]).toEqual([2, 40 + left, 0])
        }
  })
})

describe('reload', () => {
  it.each([0, 4])('Tallyman with %i left transfers on seating and racks once before returning to its grip', mag => {
    const g = hold(GUNS.sidearm, mag, 30),
      { action } = g
    expect(reloadTime(GUNS.sidearm, mag === 0)).toBeCloseTo(1.65, 6)
    action.start()
    let previous = 0
    for (const [time, stage] of [
      [0.299, 'out'],
      [0.301, 'in'],
      [0.819, 'in'],
      [0.821, 'rack'],
      [1.249, 'rack'],
      [1.251, 'end'],
      [1.649, 'end'],
      [1.651, 'none'],
    ] as const) {
      action.step(time - previous, false, false, true)
      previous = time
      expect(action.stage).toBe(stage)
      expect(action.empty).toBe(mag === 0)
      expect(action.done).toBeCloseTo(stage === 'none' ? 0 : time / 1.65, 6)
      expect(g.slot).toMatchObject(time < 0.82 ? { mag, reserve: 30 } : { mag: 9, reserve: 30 + mag - 9 })
    }
    expect(g.log).toEqual(['start', 'out', 'in', 'rack', 'done'])
  })
  it.each([0, 4])('Tallyman with %i left resumes insertion from the pocket across repeated interruptions', mag => {
    const g = hold(GUNS.sidearm, mag, 30),
      { action, slot } = g
    action.start()
    g.step(0.4)
    expect(action.stage).toBe('in')
    expect(action.resumed).toBe(false)
    action.cancel()
    expect(action.resumed).toBe(true)
    g.step(0.2)
    expect(action.resumed).toBe(true)
    action.take(GUNS.smg, null)
    expect(action.resumed).toBe(false)
    action.take(GUNS.sidearm, slot)
    expect(action.resumed).toBe(true)
    g.step(0.5)
    expect(slot).toMatchObject({ mag, reserve: 30 })
    g.step(0.05)
    expect(action.stage).toBe('rack')
    expect(action.resumed).toBe(false)
    g.step(1)
    expect(slot).toMatchObject({ mag: 9, reserve: 30 + mag - 9 })
    expect(g.log).toEqual(['start', 'out', 'start', 'start', 'in', 'rack', 'done'])
    g.step(STEP, true, true)
    action.start()
    g.step(0.4)
    expect(action.stage).toBe('in')
    expect(action.resumed).toBe(false)
  })
  it('takes no more than there is', () => {
    const g = hold(GUNS.sidearm, 1, 3)
    g.action.start()
    g.step(2)
    expect(g.slot).toMatchObject({ mag: 4, reserve: 0 })
    expect(g.action.start()).toBe(false)
  })
  it('does not start on a full gun', () => {
    expect(hold(GUNS.sidearm).action.start()).toBe(false)
  })
  it('can fire before the Tallyman magazine leaves or after the slide closes', () => {
    const early = hold(GUNS.sidearm, 4, 30)
    early.action.start()
    early.action.step(0.299, false, false, true)
    early.step(STEP, true, true)
    expect(early.log).toEqual(['start', 'shot'])
    expect(early.slot).toMatchObject({ mag: 3, reserve: 30 })
    const g = hold(GUNS.sidearm, 4, 30)
    g.action.start()
    g.action.step(0.301, false, false, true)
    g.step(0.6, true, true)
    expect(g.log).toEqual(['start', 'out', 'in'])
    g.action.hurry()
    expect(g.action.stage).toBe('rack')
    g.step(0.3, true)
    expect(g.shots).toHaveLength(0)
    g.step(0.1, true)
    expect(g.log).toEqual(['start', 'out', 'in', 'rack', 'shot'])
    expect(g.slot).toMatchObject({ mag: 8, reserve: 25 })
  })
  it('single rounds go in one by one and stop for a shot', () => {
    const g = hold(single(), 1, 30)
    g.action.start()
    g.step(0.3 + 0.5 * 2 + 0.05)
    expect(g.slot).toMatchObject({ mag: 3, reserve: 28 })
    g.step(STEP, true, true)
    expect(g.shots).toHaveLength(1)
    expect(g.action.busy).toBe(false)
    expect(g.slot).toMatchObject({ mag: 2, reserve: 28 })
  })
  it('counts its progress from 0 to 1 over the rounds that are missing', () => {
    const g = hold(single(), 5, 30)
    g.action.start()
    expect(g.action.done).toBe(0)
    g.step(0.55)
    expect(g.action.done).toBeCloseTo(0.5, 5)
    g.step(0.5)
    expect(g.action.done).toBeGreaterThan(0.95)
    const h = hold(GUNS.sidearm, 0, 30)
    h.action.start()
    expect(h.action.done).toBe(0)
    h.step(reloadTime(GUNS.sidearm, true) / 2)
    expect(h.action.done).toBeCloseTo(0.5, 1)
  })
  it('starts by itself when the gun is empty, with one click for the pull', () => {
    const g = hold(like({ stats: { auto: true } }), 1, 9)
    g.step(0.5, true, true)
    expect(g.log.slice(0, 3)).toEqual(['shot', 'dry', 'start'])
    const h = hold(GUNS.sidearm, 0, 0)
    h.step(1, true, true)
    expect(h.log).toEqual(['dry'])
    expect(h.slot.mag).toBe(0)
  })
  it('a trigger held down on an empty gun saves up no shots for the crate that fills it', () => {
    const g = hold(GUNS.smg, 0, 0)
    g.step(3, true, true)
    expect(g.shots).toHaveLength(0)
    g.slot.mag = 34
    const from = g.shots.length
    g.step(STEP, true)
    expect(g.shots.length - from).toBe(1)
    g.step(1, true)
    expect(g.shots.length).toBeLessThanOrEqual(1 + Math.ceil(((1 + STEP) * GUNS.smg.stats.rpm) / 60))
    for (let i = 1; i < g.shots.length; i++)
      expect(g.shots[i]! - g.shots[i - 1]!).toBeCloseTo(60 / GUNS.smg.stats.rpm, 6)
  })
  it('is 45% faster with Quick Hands', () => {
    const g = hold(GUNS.sidearm, 0, 30),
      all = reloadTime(GUNS.sidearm, true) / 1.45
    g.action.start()
    g.step(all - 0.03, false, false, STEP, 1.45)
    expect(g.action.busy).toBe(true)
    g.step(0.05, false, false, STEP, 1.45)
    expect(g.action.busy).toBe(false)
  })

  it('no order of firing, reloading and cancelling loses, doubles or overdraws a round', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const dice = createDice(seed),
        gun = seed % 2 ? single({ auto: seed % 3 === 0 }) : like({ stats: { auto: seed % 3 === 0, rpm: 700 } }),
        g = hold(gun, Math.floor(dice() * 7), Math.floor(dice() * 40)),
        all = g.slot.mag + g.slot.reserve
      let fired = 0
      for (let i = 0; i < 1500; i++) {
        const r = dice()
        if (r < 0.05) g.action.start()
        else if (r < 0.08) g.action.cancel()
        else if (r < 0.09) g.action.take(gun, g.slot)
        else if (r < 0.1) g.action.hold(0.3)
        else if (r < 0.105) g.action.hurry()
        else if (r < 0.11) g.action.forget()
        const was = g.action.stage
        g.action.step(STEP, dice() < 0.08, dice() < 0.4, dice() < 0.95, dice() < 0.5 ? 1 : 1.45)
        if (g.shots.length > fired && was === 'in') expect.fail(`seed ${seed}, step ${i}: a shot with the magazine out`)
        fired = g.shots.length
        // Checked by hand: 90,000 steps with four calls of expect() each take longer than a test may.
        const { mag, reserve } = g.slot
        if (mag < 0 || reserve < 0 || mag > gun.stats.mag || mag + reserve + g.shots.length !== all)
          expect.fail(`seed ${seed}, step ${i}: ${mag} in the gun, ${reserve} spare, ${g.shots.length} fired of ${all}`)
      }
    }
  })
})
