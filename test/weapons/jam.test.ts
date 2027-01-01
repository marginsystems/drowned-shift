// Once in a blue moon a gun jams: how often, what the trigger does then, and that no round is lost in it.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type WeaponId } from '../../src/contract.ts'
import { createPlayer, type Body } from '../../src/player/index.ts'
import { createAction, type Slot } from '../../src/weapons/action.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { GUNS, TRUST, type Gun } from '../../src/weapons/table.ts'
import { box, createDice, createStage } from '../player/room.ts'
import { every } from './files.ts'

const FEEDS = ['sidearm', 'carbine', 'smg', 'lmg'] as const,
  BY_HAND = ['pump', 'lever', 'harpoon', 'flare'] as const
const rack = (id: string) => GUNS[id].feel.jam!.clear + GUNS[id].feel.jam!.back

/** The trigger alone. @param lot which round of each magazine jams the gun, from 0 */
function hold(gun: Gun, lot: () => number, mag = gun.stats.mag, reserve = gun.stats.reserve) {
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
    cycle() {},
    lot,
    jam: what => log.push(what),
  })
  action.take(gun, slot)
  return {
    action,
    slot,
    log,
    shots,
    step(seconds: number, held = false, pressed = false) {
      for (let i = Math.round(seconds / STEP); i > 0; i--) {
        now += STEP
        action.step(STEP, pressed, held, true)
        pressed = false
      }
    },
  }
}

describe('a gun that has jammed', () => {
  it('is one that feeds itself: what a hand feeds never does', () => {
    expect(
      Object.keys(GUNS)
        .filter(id => GUNS[id].feel.jam)
        .sort(),
    ).toEqual([...FEEDS].sort())
    for (const id of FEEDS) {
      expect(rack(id), id).toBeGreaterThan(0.5)
      expect(rack(id), id).toBeLessThan(0.75)
    }
  })
  for (const id of FEEDS)
    it(`${id}: shoots, clicks once, waits for another pull, is racked and shoots again, and every round is still there`, () => {
      const g = hold(GUNS[id], () => 0),
        all = g.slot.mag,
        wait = 60 / GUNS[id].stats.rpm + STEP * 2
      g.step(STEP, true, true)
      expect(g.log).toEqual(['shot', 'stops'])
      expect(g.slot.jam).toBe('caught')
      g.step(wait)
      expect(g.log).toHaveLength(2)
      g.step(3, true, true)
      expect(g.log).toEqual(['shot', 'stops', 'dry'])
      expect(g.slot).toMatchObject({ mag: all - 1, jam: 'felt' })
      expect(g.action.busy).toBe(false)
      g.step(1)
      g.step(STEP, true, true)
      g.step(GUNS[id].feel.jam!.clear - STEP * 2)
      expect(g.action.busy).toBe(true)
      expect(g.action.done, 'it is no reload').toBe(0)
      expect(g.log.slice(3)).toEqual(['racks'])
      g.step(STEP * 3)
      expect(g.log.slice(3)).toEqual(['racks', 'clears'])
      g.step(GUNS[id].feel.jam!.back)
      expect(g.action.busy).toBe(false)
      expect(g.slot).toMatchObject({ mag: all - 1, jam: undefined })
      g.step(STEP, true, true)
      expect(g.log.at(-1)).toBe('shot')
      expect(g.slot.mag).toBe(all - 2)
    })
  it('an automatic gun stops in the middle of a burst, and goes on at its own rate for whoever holds the click that clears it', () => {
    for (const id of ['smg', 'lmg'] as const) {
      const g = hold(GUNS[id], () => 4)
      g.step(4, true, true)
      expect(g.shots).toHaveLength(5)
      expect(g.log.slice(-2)).toEqual(['stops', 'dry'])
      g.step(rack(id) + 0.5, true, true)
      expect(g.shots.length).toBeGreaterThan(8)
      for (let i = 6; i < g.shots.length; i++)
        expect(g.shots[i]! - g.shots[i - 1]!, id).toBeCloseTo(60 / GUNS[id].stats.rpm, 6)
    }
  })
  it('jams once in a magazine at most, and never on the last round of it', () => {
    for (const id of FEEDS) {
      const g = hold(GUNS[id], () => 0)
      let i = 0
      while (g.slot.mag > 0 && i++ < 60 * 60) g.step(STEP, true, i % 2 === 0)
      expect(
        g.log.filter(x => x === 'stops'),
        id,
      ).toHaveLength(1)
      expect(g.shots).toHaveLength(GUNS[id].stats.mag)
      const h = hold(GUNS[id], () => GUNS[id].stats.mag - 1, undefined, 0)
      for (i = 0; i < 60 * 40; i++) h.step(STEP, true, i % 2 === 0)
      expect(h.log, id).not.toContain('stops')
      expect(h.shots).toHaveLength(GUNS[id].stats.mag)
    }
  })
  it('a reload clears it when the old magazine is out, and not before: called off sooner, the gun is as it was', () => {
    for (const id of FEEDS) {
      const r = GUNS[id].feel.reload as { out: number; end: number },
        all = GUNS[id].stats.mag + GUNS[id].stats.reserve,
        g = hold(GUNS[id], () => 0)
      g.step(STEP, true, true)
      g.step(0.2)
      g.step(STEP, false, true)
      expect(g.slot.jam).toBe('felt')
      g.action.start()
      g.step(r.out * 0.6)
      g.action.cancel()
      expect(g.slot.jam, id).toBe('felt')
      expect(g.shots).toHaveLength(1)
      // Nor does a click in it shoot: it goes to the bolt. And the reload takes over from there.
      g.action.start()
      g.step(r.out * 0.4)
      g.step(STEP, false, true)
      expect(g.action.stage, id).toBe('clear')
      expect(g.shots).toHaveLength(1)
      g.log.length = 0
      g.action.start()
      g.step(GUNS[id].stats.reload + 0.05)
      expect(g.log, id).toEqual(['start', 'clears', 'out', 'in', ...(id === 'sidearm' ? ['rack'] : []), 'done'])
      expect(g.slot).toMatchObject({ mag: GUNS[id].stats.mag, reserve: all - 1 - GUNS[id].stats.mag, jam: undefined })
      g.step(STEP, true, true)
      expect(g.shots).toHaveLength(2)
    }
  })
  it('is cleared as well for whoever reloads before the trigger has found it out', () => {
    const g = hold(GUNS.carbine, () => 0)
    g.step(STEP, true, true)
    g.step(0.3)
    g.action.start()
    g.step(3)
    expect(g.log).toEqual(['shot', 'stops', 'start', 'clears', 'out', 'in', 'done'])
    expect(g.slot.jam).toBeUndefined()
  })
  it('no order of firing, racking, reloading and cancelling loses or doubles a round, or shoots a jammed gun', () => {
    let jams = 0,
      cleared = 0
    for (let seed = 1; seed <= 40; seed++) {
      const dice = createDice(seed),
        id = FEEDS[seed % 4]!,
        gun = GUNS[id],
        g = hold(gun, () => Math.floor(dice() * 6), Math.floor(dice() * gun.stats.mag), 60),
        all = g.slot.mag + g.slot.reserve
      let fired = 0
      for (let i = 0; i < 1500; i++) {
        const r = dice()
        if (r < 0.01) g.action.start()
        else if (r < 0.02) g.action.cancel()
        else if (r < 0.025) g.action.take(gun, g.slot)
        else if (r < 0.03) g.action.hold(0.3)
        const jam = g.slot.jam
        g.action.step(STEP, dice() < 0.1, dice() < 0.4, dice() < 0.95, dice() < 0.5 ? 1 : 1.45)
        const { mag, reserve } = g.slot
        if (mag < 0 || reserve < 0 || mag > gun.stats.mag || mag + reserve + g.shots.length !== all)
          expect.fail(`seed ${seed}, step ${i}: ${mag} in the gun, ${reserve} spare, ${g.shots.length} fired of ${all}`)
        if (jam && g.slot.jam && g.shots.length > fired)
          expect.fail(`seed ${seed}, step ${i}: a shot from a jammed gun`)
        fired = g.shots.length
      }
      jams += g.log.filter(x => x === 'stops').length
      cleared += g.log.filter(x => x === 'clears').length
      expect(
        g.log.filter(x => x === 'stops' || x === 'clears').every((x, i) => x === (i % 2 ? 'clears' : 'stops')),
        `seed ${seed}`,
      ).toBe(true)
    }
    expect(jams).toBeGreaterThan(100)
    expect(jams - cleared).toBeLessThanOrEqual(40)
  })
})

async function armed(seed = 1, files = false) {
  const s = createStage(
      [box(-20, -1, -40, 20, 0, 20), box(-20, 0, -30.2, 20, 6, -30, 'metal')],
      [],
      new THREE.Vector3(),
      1e6,
    ),
    { ctx, keys } = s,
    dice = createDice(seed),
    log: string[] = []
  let draws = 0,
    shots = 0
  // The bolt test tracks the original rigid hand poses, now kept in the workshop file.
  ctx.random = () => {
    draws++
    return dice()
  }
  if (files) (ctx as { assets: unknown }).assets = { gltf: every }
  const me = (ctx.player = createPlayer(ctx) as Body),
    w = (ctx.weapons = createWeapons(ctx))
  await me.init()
  await w.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  ctx.bus.on('weapon:fire', e => {
    shots++
    log.push(`${ctx.now.toFixed(3)} ${e.weapon} ${e.dir.x}`)
  })
  ctx.bus.on('weapon:jam', e => log.push(`${ctx.now.toFixed(3)} ${e.weapon} ${e.what}`))
  const run = (seconds: number, frames = files) => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) {
      ctx.now += STEP
      me.step(STEP)
      w.step(STEP)
      keys.input.pressed('fire')
      if (frames) {
        me.frame(STEP, 1)
        w.frame(STEP, 1)
      }
    }
  }
  const slot = () => w.slots[w.active] as Slot,
    jams = () => log.filter(x => x.endsWith('stops')).length
  /** A click every other step, for so many shots. A magazine that is empty is filled up by hand: that is a new one as well, and takes no time. */
  const shoot = (n: number, each?: () => void) => {
    for (const end = shots + n; shots < end;) {
      if (!slot().mag) w.refill()
      keys.press('fire')
      run(STEP)
      keys.release('fire')
      each?.()
      run(STEP)
      each?.()
    }
  }
  /** The next shot of the gun in hand is the last one before it jams, and then the trigger finds it out. */
  const jam = () => {
    slot().lot = 0
    while (slot().jam !== 'felt') {
      keys.tap('fire')
      run(STEP)
    }
  }
  return {
    ...s,
    me,
    w,
    run,
    slot,
    log,
    jams,
    shoot,
    jam,
    get draws() {
      return draws
    },
    get shots() {
      return shots
    },
  }
}

describe('jams in a run', () => {
  it('come about once in 200 shots, and once in a magazine at most', async () => {
    // Measured with 12,000 shots of each gun and three seeds: one in 207. The last round of a magazine cannot, so it is not quite one in 200.
    let all = 0,
      found = 0
    for (const id of FEEDS) {
      const g = await armed(7)
      if (id !== 'sidearm') g.w.give(id)
      g.run(1.5)
      let before = 0,
        mag = 0,
        most = 0
      g.shoot(3000, () => {
        const s = g.slot()
        if (s.mag > mag) before = g.jams()
        mag = s.mag
        most = Math.max(most, g.jams() - before)
      })
      all += 3000
      found += g.jams()
      expect(most, id).toBe(1)
      expect(g.jams(), id).toBeGreaterThan(7)
    }
    expect(all / found).toBeGreaterThan(160)
    expect(all / found).toBeLessThan(260)
  }, 60000)
  it('never come in the first shots of a run, whatever the seed, and draw nothing from the dice there', async () => {
    const g = await armed(3)
    let first = Infinity,
      runs = 0
    for (let n = 0; n < 150; n++) {
      g.w.reset()
      const id = FEEDS[n % 4]!
      if (n % 4) g.w.give(id)
      g.run(1)
      const from = g.shots,
        drawn = g.draws,
        before = g.jams()
      g.shoot(TRUST)
      expect(g.jams()).toBe(before)
      expect(g.draws - drawn, id).toBe(TRUST * 2)
      g.w.refill()
      g.shoot(30, () => {
        if (g.jams() > before) first = Math.min(first, g.shots - from)
      })
      if (g.jams() > before) runs++
    }
    expect(first).toBeGreaterThan(TRUST)
    expect(first).toBeLessThan(TRUST + 12)
    expect(runs).toBeGreaterThan(5)
  }, 30000)
  it('never happen to a gun that a hand feeds, not even with the worst luck there is', async () => {
    for (const id of [...BY_HAND, ...FEEDS]) {
      const g = await armed()
      g.run(0.5)
      g.shoot(TRUST + 1)
      g.w.give(id)
      if (id === 'sidearm') g.w.refill()
      g.run(1)
      g.ctx.random = () => 0
      g.shoot(12)
      expect(g.jams() > 0, id).toBe((FEEDS as readonly string[]).includes(id))
    }
  })
  it('the same seed gives the same run, another seed another one', async () => {
    const play = async (seed: number) => {
      const g = await armed(seed)
      g.w.give('smg')
      g.run(1)
      g.shoot(700)
      return g.log
    }
    const one = await play(11)
    expect(one.some(x => x.endsWith('stops'))).toBe(true)
    expect(await play(11)).toEqual(one)
    expect(await play(12)).not.toEqual(one)
  })
  it('stay with the gun that is put away, and the other one works', async () => {
    const g = await armed()
    g.w.give('smg')
    g.run(1.5)
    g.jam()
    const mag = g.slot().mag,
      tap = (key: string, seconds: number) => {
        g.keys.tap(key)
        g.run(seconds)
      }
    tap('fire', 0.1)
    expect(g.slot().jam, 'half way through the rack').toBe('felt')
    tap('swap', 1)
    let n = g.shots
    tap('fire', 0.3)
    expect(g.shots).toBe(n + 1)
    expect(g.w.slots[1]).toMatchObject({ mag, jam: 'felt' })
    tap('swap', 1)
    n = g.shots
    expect(g.slot().id).toBe('smg')
    g.keys.press('fire')
    g.keys.input.pressed('fire')
    g.run(1)
    expect(g.shots, 'held').toBe(n)
    g.keys.clear()
    tap('fire', rack('smg') + 0.1)
    expect(g.slot()).toMatchObject({ mag, jam: undefined })
    expect(g.shots).toBe(n)
    tap('fire', 0.05)
    expect(g.shots).toBe(n + 1)
  })
  it('take nothing away but the shot: the knife, the sights and a sprint are as before, and a cut calls off the rack', async () => {
    const g = await armed()
    let cuts = 0
    g.ctx.bus.on('melee', () => {
      cuts++
    })
    g.run(0.5)
    g.jam()
    const mag = g.slot().mag
    g.keys.press('aim')
    g.run(0.6)
    expect(g.w.aiming).toBe(1)
    g.keys.clear()
    g.run(0.5)
    g.keys.press('sprint')
    g.keys.input.move.y = 1
    g.run(0.5)
    expect(g.me.sprinting).toBe(true)
    g.keys.clear()
    g.run(0.5)
    g.keys.tap('fire')
    g.run(0.1)
    g.keys.tap('melee')
    g.run(1)
    expect(cuts).toBe(1)
    expect(g.slot()).toMatchObject({ mag, jam: 'felt' })
    expect(g.w.reloading).toBe(0)
    g.keys.tap('fire')
    g.run(1)
    expect(g.slot()).toMatchObject({ mag, jam: undefined })
  })
  it('are over when somebody fills the gun up, also the one that is put away, and no time is saved up for a held trigger', async () => {
    for (const away of [false, true]) {
      const g = await armed()
      g.w.give('smg')
      g.run(1.5)
      g.jam()
      if (away) {
        g.keys.tap('swap')
        g.run(1)
      } else {
        g.keys.press('fire')
        g.keys.input.pressed('fire')
        g.run(3)
      }
      const n = g.shots
      g.w.refill()
      expect(g.w.slots[1]).toMatchObject({ mag: GUNS.smg.stats.mag, jam: undefined })
      expect(g.log.at(-1)).toContain('smg clears')
      if (!away) {
        g.run(0.5)
        expect(g.shots - n).toBeGreaterThan(5)
        expect(g.shots - n).toBeLessThan(9)
      }
    }
    const g = await armed()
    g.jam()
    g.w.reset()
    expect(g.w.slots).toEqual([{ id: 'sidearm', mag: 9, reserve: 72 }, null])
  })
  for (const id of FEEDS)
    it(`the bolt of the ${id} stands half open until a hand draws it all the way and lets it run home`, async () => {
      const g = await armed(1, true)
      if (id !== 'sidearm') g.w.give(id as WeaponId)
      g.run(1.5)
      const root = g.ctx.scene.getObjectByName('gun in hand')!.getObjectByName(id)!,
        bolt = root.getObjectByName('bolt')!,
        hand = root.getObjectByName(id === 'sidearm' ? 'left' : 'right')!,
        home = bolt.position.z,
        rest = hand.position.clone()
      g.jam()
      g.run(1)
      const half = bolt.position.z - home
      expect(half, id).toBeGreaterThan(0.015)
      g.keys.tap('fire')
      const { clear, back } = GUNS[id].feel.jam!
      let most = 0
      const on: number[] = []
      // From a tenth of a second after it has got there, the hand goes with the bolt.
      for (let t = 0; t < clear + back; t += STEP) {
        g.run(STEP)
        most = Math.max(most, bolt.position.z - home)
        if (t > clear * 0.72 && t < clear * 0.84) on.push(hand.position.z - bolt.position.z)
      }
      expect(most, id).toBeCloseTo(half * 2, 3)
      expect(on.length).toBeGreaterThan(1)
      expect(Math.max(...on) - Math.min(...on), id).toBeLessThan(0.006)
      expect(bolt.position.z, id).toBeCloseTo(home, 6)
      g.run(0.5)
      expect(hand.position.distanceTo(rest), id).toBeLessThan(0.002)
    })
})
