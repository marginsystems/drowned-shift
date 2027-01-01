// A gun that has been overhauled: harder, marked, a little rougher in the hand, and otherwise the gun one knows.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { createPlayer, type Body } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { PLACES, RINGS, overhauled } from '../../src/weapons/overhaul.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
async function range(places: THREE.Vector3[] = [], health = 1e6) {
  const s = createStage(
      [box(-20, -1, -40, 20, 0, 20), box(-20, 0, -30.2, 20, 6, -30, 'metal')],
      places,
      V(0, 0, 0),
      health,
    ),
    { ctx, keys } = s,
    blasts: number[] = []
  ctx.zombies.blast = (_at, _radius, damage) => {
    blasts.push(damage)
    return 0
  }
  ctx.player = createPlayer(ctx)
  const w = (ctx.weapons = createWeapons(ctx))
  await ctx.player.init()
  await w.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  const run = (seconds: number, each?: () => void) => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) {
      ctx.now += STEP
      ctx.player.step(STEP)
      w.step(STEP)
      ctx.player.frame(STEP, 0)
      w.frame(STEP, 0)
      each?.()
    }
  }
  const shoot = (seconds = 1.5) => {
    keys.press('fire')
    run(STEP)
    keys.release('fire')
    run(seconds)
  }
  const rings = () => {
    let n = 0
    ctx.scene.getObjectByName('gun in hand')!.traverseVisible(o => {
      if (o.name === 'ring') n++
    })
    return n
  }
  return { ...s, w, run, shoot, rings, blasts }
}

describe('an overhauled gun', () => {
  it.each(['machete', 'saw', 'cleaver'])('never puts brass rings on a %s', async id => {
    const { w } = await range()
    w.give(id)
    w.overhaul!(id, 2)
    expect(w.slots[w.active]!.level ?? 0).toBe(0)
  })
  it('does so many times the damage it came with, whatever it shoots, and not more with each level than the last number says', async () => {
    for (const id in GUNS) {
      const total = async (...levels: number[]) => {
        const s = await range([V(0, 0, -3), V(0, 0, -5)])
        if (id !== 'sidearm') s.w.give(id)
        s.run(1.5)
        for (const k of levels) s.w.overhaul!(id, k)
        s.run(0.1)
        s.shoot(2)
        return { took: s.dummies.list.map(d => d.took.reduce((sum, t) => sum + t.amount, 0)), blasts: s.blasts }
      }
      const plain = await total(),
        hard = await total(1.5, 2.2)
      expect(plain.took[0], id).toBeGreaterThan(0)
      expect(hard.blasts).toHaveLength(plain.blasts.length)
      hard.took.forEach((t, i) => expect(t, id).toBeCloseTo(plain.took[i]! * 2.2, 4))
      hard.blasts.forEach((b, i) => expect(b, id).toBeCloseTo(plain.blasts[i]! * 2.2, 4))
    }
  })
  it('is the same gun to the hand: rate, spread, the path of the aim, reload. Only the blow is stronger', () => {
    for (const id in GUNS) {
      const { stats, feel } = overhauled(id, 3, 3),
        was = GUNS[id]
      expect({ ...stats, damage: 0 }).toEqual({ ...was.stats, damage: 0 })
      const { shake: _a, punch: _b, tilt: _c, heat: _d, bite: _e, flight, ...rest } = feel,
        { shake, punch, tilt, heat: _f, bite: _g, flight: flew, ...same } = was.feel
      expect(rest).toEqual(same)
      const more = 1.2
      expect(feel.shake).toBeCloseTo(shake * more, 9)
      expect(feel.punch).toBeCloseTo(punch * more, 9)
      expect(feel.tilt).toBeCloseTo(tilt * more, 9)
      expect(flight?.blast?.self).toBe(flew?.blast?.self)
      expect(flight?.blast?.radius).toBe(flew?.blast?.radius)
      expect(overhauled(id, 3, 9).feel.shake).toBe(feel.shake)
    }
    expect(GUNS.flare.feel.flight!.blast!.damage).toBe(700)
    expect(GUNS.sidearm.stats.damage).toBe(34)
  })
  it('hits the view harder from the hip with every shot, and just as the plain gun behind the sights', async () => {
    const burst = async (id: string, level: number, aimed: boolean) => {
      const s = await range()
      s.w.give(id)
      s.run(1.5)
      for (let i = 0; i < level; i++) s.w.overhaul!(id, 2)
      s.run(2)
      if (aimed) {
        s.keys.press('aim')
        s.run(1)
      }
      const blows: number[] = [],
        me = s.ctx.player as Body,
        punch = me.punch.bind(me)
      me.punch = (by, tilt) => {
        blows.push(by)
        punch(by, tilt)
      }
      s.keys.press('fire')
      s.run(0.8)
      expect(blows.length).toBeGreaterThan(7)
      return blows
    }
    for (const id of ['smg', 'lmg']) {
      const plain = await burst(id, 0, false),
        hard = await burst(id, 3, false)
      expect(hard).toHaveLength(plain.length)
      hard.forEach((by, i) => expect(by / plain[i]!, `${id}, shot ${i + 1}`).toBeCloseTo(1.2, 6))
      const calm = await burst(id, 0, true)
      ;(await burst(id, 3, true)).forEach((by, i) => expect(by, `${id} aimed, shot ${i + 1}`).toBeCloseTo(calm[i]!, 6))
    }
  })
  it('turns the aim as before', async () => {
    const path = async (level: number) => {
      const s = await range()
      s.w.give('smg')
      s.run(1.5)
      for (let i = 0; i < level; i++) s.w.overhaul!('smg', 2)
      s.run(2)
      const at: number[] = [],
        look = V(0, 0, 0)
      s.keys.press('fire')
      s.run(0.8, () => {
        ;(s.ctx.player as Body).look(look)
        at.push(look.x, look.y)
      })
      return at
    }
    expect(await path(3)).toEqual(await path(0))
  })
  it('keeps its level through a swap, a refill and the crane, loses it with its slot, and leaves rounds, reload and the other gun alone', async () => {
    const s = await range(),
      { w } = s,
      level = (i: number) => w.slots[i]?.level ?? 0
    w.give('carbine')
    s.run(1.5)
    w.overhaul!('lmg', 9)
    expect([level(0), level(1)]).toEqual([0, 0])
    w.slots[1]!.mag = 3
    w.slots[1]!.reserve = 50
    s.keys.tap('reload')
    s.run(0.3)
    const half = w.reloading
    expect(half).toBeGreaterThan(0)
    w.overhaul!('carbine', 1.5)
    expect(w.reloading).toBe(half)
    expect(w.slots[1]).toMatchObject({ mag: 3, reserve: 50, level: 1 })
    expect(level(0)).toBe(0)
    s.run(4)
    s.keys.tap('swap')
    s.run(1)
    s.keys.tap('swap')
    s.run(1)
    w.refill()
    expect(level(1)).toBe(1)
    w.slots[1]!.mag = 0
    w.give('carbine')
    expect(w.slots[1]).toMatchObject({ mag: GUNS.carbine.stats.mag, level: 1 })
    w.overhaul!('carbine', 2.2)
    expect(level(1)).toBe(2)
    w.give('pump')
    expect(level(1)).toBe(0)
    w.give('carbine')
    expect(level(1)).toBe(0)
    w.overhaul!('carbine', 1.5)
    w.reset()
    expect([level(0), w.slots[1]]).toEqual([0, null])
  })
  it('wears a ring for each level, as many as there are, and only the gun that has earned them', async () => {
    for (const id in GUNS) expect(PLACES[id], id).toBeDefined()
    const s = await range()
    s.w.give('carbine')
    s.run(1.5)
    expect(s.rings()).toBe(0)
    for (let n = 1; n <= RINGS + 2; n++) {
      s.w.overhaul!('carbine', 2)
      s.run(0.1)
      expect(s.rings()).toBe(Math.min(n, RINGS))
    }
    s.keys.tap('swap')
    s.run(1.5)
    expect(s.rings()).toBe(0)
    s.keys.tap('swap')
    s.run(1.5)
    expect(s.rings()).toBe(RINGS)
    s.w.reset()
    s.w.give('carbine')
    s.run(1.5)
    expect(s.rings()).toBe(0)
    expect(s.w.model('carbine').getObjectByName('ring')).toBeUndefined()
  })
  it('is turned for a look, and that never holds up a shot, the sights or a reload', async () => {
    const s = await range()
    s.w.give('carbine')
    s.run(1.5)
    const arm = s.ctx.scene.getObjectByName('gun in hand')!.children[0]!,
      turned = () => arm.rotation.y
    const rest = turned()
    s.w.overhaul!('carbine', 2)
    s.run(0.6)
    expect(turned() - rest).toBeGreaterThan(0.4)
    s.run(1.4)
    expect(Math.abs(turned() - rest)).toBeLessThan(0.02)
    let shots = 0
    s.ctx.bus.on('weapon:fire', () => {
      shots++
    })
    s.w.overhaul!('carbine', 2)
    s.run(0.6)
    s.keys.press('fire')
    s.run(STEP)
    s.keys.release('fire')
    expect(shots).toBe(1)
    expect(Math.abs(turned() - rest)).toBeLessThan(0.12)
    s.run(1)
    // Half a second later the gun is where it would have been without the look.
    const at = (look: boolean, key: string, held: boolean) => {
      s.w.slots[1]!.mag = 3
      if (look) s.w.overhaul!('carbine', 2)
      s.run(0.6)
      if (held) s.keys.press(key)
      else s.keys.tap(key)
      s.run(0.45)
      const y = turned()
      s.keys.clear()
      s.run(4)
      return y
    }
    // No two reloads tip it equally far: a tenth of 0.62 more or less.
    for (const [key, held, far] of [
      ['aim', true, 0.02],
      ['reload', false, 0.13],
    ] as const)
      expect(Math.abs(at(true, key, held) - at(false, key, held)), key).toBeLessThan(far)
  })
  it('points where it shoots in the frame of a shot that breaks into a reload or its flourish', async () => {
    for (const id in GUNS) {
      const s = await range(),
        { w } = s
      if (id !== 'sidearm') w.give(id)
      s.run(1.5)
      w.overhaul!(id, 2)
      w.overhaul!(id, 2)
      s.run(3)
      const arm = s.ctx.scene.getObjectByName('gun in hand')!.children[0]!,
        metal = () => arm.children.find(o => o.name === id)!.getObjectByName('metal')!,
        slot = w.slots[w.active]!,
        kind = GUNS[id].feel.reload.kind
      const fire = () => {
        let shots = 0
        const off = s.ctx.bus.on('weapon:fire', () => {
          shots++
        })
        s.keys.press('fire')
        s.run(STEP)
        s.keys.release('fire')
        off()
        return {
          shots,
          turn: arm.rotation.toArray().slice(0, 3) as number[],
          at: arm.position.toArray(),
          spun: metal().rotation.x,
        }
      }
      // One shell in Gullscare fires the right barrel. Compare the same bore both times.
      slot.mag = id === 'pump' ? 1 : 2
      const plain = fire()
      expect(plain.shots, id).toBe(1)
      s.run(6)
      let stage = '',
        tried = 0,
        most = 0,
        blocked = 0
      s.ctx.bus.on('weapon:reload', e => {
        stage = e.stage
      })
      // From the moment on that it can fire again: some of these are in the stage before the last, where it can not.
      for (const late of [0.02, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) {
        slot.mag = 0
        slot.reserve = kind === 'single' ? 1 : 99
        stage = ''
        s.keys.tap('reload')
        for (let i = 0; i < 600 && slot.mag === 0; i++) s.run(STEP)
        s.run(late)
        const now = arm.rotation.toArray(),
          tipped = Math.max(...plain.turn.map((v, i) => Math.abs((now[i] as number) - v))),
          hit = fire()
        if (id === 'pump' && late < 0.45) {
          expect(hit.shots).toBe(0)
          blocked++
        }
        if (hit.shots) {
          tried++
          most = Math.max(most, tipped)
          hit.turn.forEach((v, i) => expect(Math.abs(v - plain.turn[i]!), `${id} ${late} turn ${i}`).toBeLessThan(0.06))
          hit.at.forEach((v, i) => expect(Math.abs(v - plain.at[i]!), `${id} ${late} at ${i}`).toBeLessThan(0.02))
          expect(hit.spun, id).toBe(0)
        }
        s.keys.clear()
        s.run(6)
      }
      expect(tried, id).toBeGreaterThan(1)
      expect(stage).not.toBe('')
      if (id === 'pump') expect(blocked).toBe(5)
      else expect(most, `${id}: it was tipped just before`).toBeGreaterThan(0.2)
    }
  }, 60000)
  it('goes on with the same reload after a cut with the knife, and does not jump into another', async () => {
    // How the gun lies when the new magazine is in: with and without a knife in between. The next reload lies differently.
    const lies = async (cut: boolean) => {
      const s = await range(),
        arm = s.ctx.scene.getObjectByName('gun in hand')!.children[0]!
      s.w.give('smg')
      s.run(1.5)
      const slot = s.w.slots[1]!,
        at: number[] = [],
        stages: string[] = []
      s.ctx.bus.on('weapon:reload', e => {
        stages.push(e.stage)
        if (e.stage === 'in') at.push(arm.rotation.z)
      })
      for (let i = 0; i < 2; i++) {
        slot.mag = 0
        slot.reserve = 99
        s.keys.tap('reload')
        for (let t = 0; t < 2 && stages.at(-1) !== 'out'; t += STEP) s.run(STEP)
        s.run(0.1)
        if (cut && !i) s.keys.tap('melee')
        s.run(5)
      }
      return { at, stages }
    }
    const plain = await lies(false),
      cut = await lies(true)
    expect(plain.stages.filter(x => x === 'start')).toHaveLength(2)
    expect(cut.stages.filter(x => x === 'start')).toHaveLength(3)
    expect(Math.abs(plain.at[0]! - plain.at[1]!)).toBeGreaterThan(0.012)
    expect(Math.abs(cut.at[0]! - plain.at[0]!)).toBeLessThan(0.006)
    expect(Math.abs(cut.at[1]! - plain.at[1]!)).toBeLessThan(0.006)
  })
  it('shows another reload each time, the same ones in the same run, and draws no lot for it', async () => {
    const film = async () => {
      const s = await range(),
        arm = s.ctx.scene.getObjectByName('gun in hand')!.children[0]!
      s.w.give('smg')
      s.run(1.5)
      s.w.overhaul!('smg', 2)
      s.run(3)
      const slot = s.w.slots[1]!,
        random = s.ctx.random
      let lots = 0
      s.ctx.random = () => {
        lots++
        return random()
      }
      const reload = () => {
        slot.mag = 0
        slot.reserve = 99
        s.keys.tap('reload')
        const out: number[] = []
        s.run(3, () => {
          out.push(arm.rotation.x, arm.rotation.y, arm.rotation.z)
        })
        return out
      }
      const both = [reload(), reload()]
      expect(lots).toBe(0)
      return both
    }
    const [a, b] = await film()
    expect(await film()).toEqual([a, b])
    expect(Math.max(...a!.map((v, i) => Math.abs(v - b![i]!)))).toBeGreaterThan(0.01)
  })
})
