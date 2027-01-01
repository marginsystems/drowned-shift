// What the hand told the gun is not forgotten: a reload that was broken off goes on, and a press that came too early counts.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { STEP, type WeaponId } from '../../src/contract.ts'
import { createPlayer, type Body } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { GUNS, KNIFE } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const MAGS = (Object.keys(GUNS) as WeaponId[]).flatMap(id => {
  const r = GUNS[id].feel.reload
  return r.kind === 'mag' ? [[id, r] as const] : []
})

async function play(gun: WeaponId, mag = GUNS[gun].stats.mag) {
  const s = createStage([box(-30, -1, -60, 30, 0, 30)], [], V(0, 0, 0), 1e6),
    { ctx, keys } = s
  const me = (ctx.player = createPlayer(ctx) as Body),
    w = (ctx.weapons = createWeapons(ctx))
  await me.init()
  await w.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  const log: { what: string; at: number }[] = []
  let from = 0
  const tell = (what: string) => log.push({ what, at: ctx.now - from })
  ctx.bus.on('weapon:fire', () => tell('fire'))
  ctx.bus.on('weapon:reload', e => tell(e.stage))
  const run = (seconds: number) => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) {
      ctx.now += STEP
      me.step(STEP)
      w.step(STEP)
      me.frame(STEP, 1)
      w.frame(STEP, 1)
      for (const k of ['reload', 'swap', 'melee', 'fire', 'aim'] as const) keys.input.pressed(k)
    }
  }
  if (gun !== 'sidearm') w.give(gun)
  else w.give('carbine')
  run(2)
  if (gun === 'sidearm') {
    keys.tap('swap')
    run(2)
  }
  const slot = w.slots.find(x => x?.id === gun)!
  slot.mag = mag
  from = ctx.now
  log.length = 0
  const when = (what: string) => log.find(l => l.what === what)?.at ?? NaN,
    count = (what: string) => log.filter(l => l.what === what).length
  return {
    ...s,
    me,
    w,
    run,
    slot,
    log,
    when,
    count,
    start() {
      from = ctx.now
      log.length = 0
    },
  }
}

describe('a reload that is broken off', () => {
  const BREAKS: Record<string, { by(p: Awaited<ReturnType<typeof play>>): void; back: number }> = {
    knife: {
      by: p => {
        p.keys.tap('melee')
      },
      back: KNIFE.ready,
    },
    swap: {
      by: p => {
        p.keys.tap('swap')
        p.run(0.3)
        p.keys.tap('swap')
      },
      back: 0.3,
    },
    station: {
      by: p => {
        p.w.setBusy(true)
        p.run(0.5)
        p.w.setBusy(false)
      },
      back: 0.5,
    },
  }
  for (const [id, r] of MAGS)
    for (const [name, { by, back }] of Object.entries(BREAKS))
      it(`${id}, by ${name}: goes on with the new magazine`, async () => {
        // One round left, or none in the two that hold a single one.
        const left = GUNS[id].stats.mag > 1 ? 1 : 0,
          p = await play(id, left),
          all = p.slot.mag + p.slot.reserve,
          away = back + (name === 'swap' ? GUNS[id].feel.lower + GUNS[id].feel.raise : 0),
          into = r.in - r.out
        p.keys.tap('reload')
        p.run(r.in - 0.1)
        expect(p.count('out')).toBe(1)
        expect(p.slot.mag).toBe(left)
        p.start()
        by(p)
        p.run(away + into - (name === 'knife' ? 0 : back) + 0.06)
        expect(p.slot.mag, `${id} is loaded`).toBe(GUNS[id].stats.mag)
        expect(p.slot.mag + p.slot.reserve).toBe(all)
        expect(p.when('in')).toBeGreaterThan(away + into - 0.03)
        expect(p.when('in')).toBeLessThan(away + into + 0.06)
        expect(p.count('out')).toBe(0)
      })
  it('is dropped while the old magazine is still in', async () => {
    const p = await play('lmg', 5)
    p.keys.tap('reload')
    p.run(1.4)
    p.keys.tap('melee')
    p.run(1)
    expect(p.w.reloading).toBe(0)
    expect(p.count('out')).toBe(0)
    p.keys.tap('fire')
    p.run(STEP)
    expect(p.count('fire')).toBe(1)
  })
  for (const [name, { by, back }] of Object.entries(BREAKS))
    it.each([0, 4])(`Tallyman, ${name}, %i left: Quick Hands resumes only the slide and then fires`, async mag => {
      const p = await play('sidearm', mag),
        starts: number[] = []
      p.w.setPerks(new Set(['quickhands']))
      p.ctx.bus.on('weapon:reload', e => {
        if (e.stage === 'start') starts.push(e.seconds)
      })
      const all = p.slot.mag + p.slot.reserve,
        f = GUNS.sidearm.feel
      p.keys.tap('reload')
      p.run(1 / 1.45)
      expect(p.log.map(e => e.what)).toEqual(['start', 'out', 'in'])
      expect(p.slot).toMatchObject({ mag: 9, reserve: all - 9 })
      p.start()
      by(p)
      p.keys.press('fire')
      p.run(1.5)
      expect(p.log.map(e => e.what)).toEqual(['start', 'rack', 'fire'])
      expect(starts[0]).toBeCloseTo(1.65 / 1.45, 6)
      expect(starts[1]).toBeCloseTo((1.65 - 0.82) / 1.45, 6)
      const away = back + (name === 'swap' ? f.lower + f.raise : 0)
      expect(Math.abs(p.when('rack') - away - 0.43 / 1.45)).toBeLessThan(2 * STEP)
      expect(p.when('fire')).toBeGreaterThan(p.when('rack'))
      expect(p.slot).toMatchObject({ mag: 8, reserve: all - 9 })
    })
  it('goes on with the bolt when the magazine is in, and does not fire before', async () => {
    const r = MAGS.find(([id]) => id === 'carbine')![1],
      p = await play('carbine', 0)
    p.run(r.in + 0.1)
    while (!p.count('in')) p.run(STEP)
    p.run(0.1)
    expect(p.slot.mag).toBe(15)
    p.start()
    p.keys.tap('melee')
    p.run(0.2)
    p.keys.press('fire')
    p.run(1.5)
    expect(p.count('in')).toBe(0)
    expect(p.when('rack')).toBeCloseTo(KNIFE.ready + r.rack, 1)
    expect(p.when('fire')).toBeGreaterThan(p.when('rack'))
    expect(p.when('fire')).toBeLessThan(p.when('rack') + 0.05)
    expect(p.count('fire')).toBe(1)
  })
  it('does not fire while the magazine is out, and keeps the rounds it had', async () => {
    const p = await play('smg', 9)
    p.keys.tap('reload')
    p.run(0.7)
    p.keys.tap('melee')
    p.keys.press('fire')
    p.run(0.6)
    expect(p.count('fire')).toBe(0)
    expect(p.slot.mag).toBe(9)
    const bar = p.w.reloading
    expect(bar).toBeGreaterThan(0)
    expect(bar).toBeLessThan(1)
  })
  it('is seen without its magazine, in the hand and on the way down', async () => {
    const p = await play('lmg', 5),
      mag = () => {
        let found!: THREE.Object3D
        p.ctx.scene.getObjectByName('gun in hand')!.traverseVisible(o => {
          if (o.name === 'mag') found = o
        })
        return found
      },
      rest = mag().position.clone(),
      gone = () => mag().position.distanceTo(rest)
    p.keys.tap('reload')
    p.run(1.8)
    expect(gone()).toBeGreaterThan(0.2)
    p.keys.tap('melee')
    p.run(0.35)
    expect(gone()).toBeGreaterThan(0.2)
    p.run(0.3)
    const was = mag()
    p.keys.tap('swap')
    p.run(0.12)
    expect(mag()).toBe(was)
    expect(gone()).toBeGreaterThan(0.15)
  })
  it('is forgotten when the gun is filled, and in a new run', async () => {
    for (const fill of [
      (p: Awaited<ReturnType<typeof play>>) => p.w.refill('lmg'),
      (p: Awaited<ReturnType<typeof play>>) => p.w.give('lmg'),
    ])
      for (const away of [false, true]) {
        const p = await play('lmg', 5)
        p.keys.tap('reload')
        p.run(1.8)
        if (away) {
          p.keys.tap('swap')
          p.run(1)
        }
        fill(p)
        p.run(1)
        if (p.w.slots[p.w.active]!.id !== 'lmg') {
          p.keys.tap('swap')
          p.run(1)
        }
        expect(p.w.reloading).toBe(0)
        p.start()
        p.keys.tap('fire')
        p.run(STEP)
        expect(p.count('fire')).toBe(1)
        p.run(4)
        expect(p.count('start')).toBe(0)
      }
    const p = await play('sidearm', 3)
    p.keys.tap('reload')
    p.run(0.4)
    p.w.reset()
    p.start()
    p.run(2)
    expect(p.log).toEqual([])
    expect(p.w.reloading).toBe(0)
  })
  it('single rounds stay in, and the gun is ready', async () => {
    const p = await play('pump', 0),
      r = GUNS.pump.feel.reload as { open: number; each: number }
    p.keys.tap('reload')
    p.run(r.open + 1.5 * r.each)
    expect(p.slot.mag).toBe(1)
    p.keys.tap('melee')
    p.run(1)
    expect(p.w.reloading).toBe(0)
    expect(p.slot.mag).toBe(1)
  })
})

describe('a press that comes too early', () => {
  /** A swap to the gun, and the trigger so many seconds before it is up. */
  async function early(id: WeaponId, before: number, held: boolean) {
    const p = await play(id),
      up = GUNS[id].feel.lower + GUNS[id].feel.raise
    p.keys.tap('swap')
    p.run(1.5)
    p.start()
    p.keys.tap('swap')
    p.run(up - before)
    p.keys.press('fire')
    p.run(0.05)
    if (!held) p.keys.release('fire')
    p.run(0.8)
    return { up, shots: p.log.filter(l => l.what === 'fire').map(l => l.at) }
  }
  for (const id of ['pump', 'carbine', 'lmg'] as const)
    it(`${id}: on the trigger while it comes up`, async () => {
      for (const [before, held] of [
        [0.1, false],
        [0.2, false],
        [0.2, true],
        [0.4, true],
      ] as const) {
        const { up, shots } = await early(id, before, held)
        expect(shots.length, `${before} ${held}`).toBeGreaterThan(0)
        if (!GUNS[id].stats.auto || !held) expect(shots, `${before} ${held}`).toHaveLength(1)
        expect(shots[0]).toBeGreaterThan(up - 0.001)
        expect(shots[0]).toBeLessThan(up + 0.05)
      }
      expect((await early(id, 0.4, false)).shots, 'let go long before').toEqual([])
    })
  it('on the trigger while the magazine goes in', async () => {
    const r = GUNS.carbine.feel.reload as { in: number; end: number },
      p = await play('carbine', 5)
    p.keys.tap('reload')
    p.run(r.in - 0.1)
    p.keys.press('fire')
    p.run(0.05)
    p.keys.release('fire')
    p.run(1)
    expect(p.when('fire')).toBeGreaterThan(p.when('in'))
    expect(p.when('fire')).toBeLessThan(p.when('in') + 0.04)
    expect(p.count('fire')).toBe(1)
  })
  it('a trigger that was held all along is no new press: it waits for the end', async () => {
    const r = GUNS.smg.feel.reload as { in: number; end: number },
      p = await play('smg', 9)
    p.keys.press('fire')
    p.run(0.1)
    p.keys.tap('reload')
    p.start()
    p.run(r.end + 0.3)
    expect(p.when('fire')).toBeGreaterThan(p.when('done') - 0.001)
    expect(p.when('done')).toBeGreaterThan(r.end - 0.03)
  })
  it('a click just before reload is pressed does not stop it', async () => {
    const p = await play('lever', 4)
    p.keys.tap('fire')
    p.run(0.1)
    p.keys.tap('fire')
    p.run(0.05)
    p.keys.tap('reload')
    p.run(1.5)
    expect(p.count('fire')).toBe(1)
    expect(p.count('start')).toBe(1)
    expect(p.count('in')).toBeGreaterThan(0)
  })
  it('on reload in a knife stroke, or while the gun comes up: once, when the hands are free', async () => {
    for (const at of [0.02, 0.2, 0.5]) {
      const p = await play('carbine', 5)
      p.keys.tap('melee')
      p.run(at)
      p.keys.tap('reload')
      p.run(1)
      expect(p.count('start'), `${at}`).toBe(1)
      expect(p.when('start')).toBeGreaterThan(Math.max(KNIFE.ready, at) - 0.001)
      expect(p.when('start')).toBeLessThan(Math.max(KNIFE.ready, at) + 0.05)
    }
    const p = await play('lmg', 5),
      up = GUNS.lmg.feel.lower + GUNS.lmg.feel.raise
    p.keys.tap('swap')
    p.run(1.5)
    p.start()
    p.keys.tap('swap')
    p.run(0.1)
    p.keys.tap('reload')
    p.run(up + 0.5)
    expect(p.count('start')).toBe(1)
    expect(p.when('start')).toBeGreaterThan(up - 0.001)
    expect(p.when('start')).toBeLessThan(up + 0.05)
  })
  it('the last of two presses counts: a trigger after reload shoots, reload after the trigger loads', async () => {
    for (const how of ['knife', 'swap'] as const)
      for (const [first, then] of [
        ['reload', 'fire'],
        ['fire', 'reload'],
      ] as const) {
        const p = await play('carbine', 5),
          up = GUNS.carbine.feel.lower + GUNS.carbine.feel.raise,
          free = how === 'knife' ? KNIFE.ready : up
        if (how === 'swap') {
          p.keys.tap('swap')
          p.run(1.5)
        }
        p.start()
        p.keys.tap(how === 'knife' ? 'melee' : 'swap')
        p.run(free - 0.2)
        p.keys.tap(first)
        p.run(0.05)
        p.keys.tap(then)
        p.run(1)
        if (then === 'fire') {
          expect(p.count('fire'), how).toBe(1)
          expect(p.when('fire')).toBeGreaterThan(free - 0.001)
          expect(p.when('fire')).toBeLessThan(free + 0.05)
          expect(p.count('out')).toBe(0)
        } else {
          expect(p.count('fire'), how).toBe(0)
          expect(p.count('start')).toBe(1)
          expect(p.count('out')).toBe(1)
        }
      }
  })
  it('on aim cuts the way back of the hand short, once the gun is loaded. A key that was held does not', async () => {
    const r = GUNS.lmg.feel.reload as { in: number; end: number }
    for (const fresh of [true, false]) {
      const p = await play('lmg', 5)
      if (!fresh) p.keys.press('aim')
      p.keys.tap('reload')
      p.run(r.in + 0.1)
      expect(p.w.aiming).toBeLessThan(0.05)
      if (fresh) p.keys.press('aim')
      p.run(GUNS.lmg.feel.aim + 0.05)
      expect(p.w.aiming > 0.95).toBe(fresh)
      expect(p.slot.mag).toBe(GUNS.lmg.stats.mag)
    }
  })
})

describe('out of a sprint', () => {
  for (const id of Object.keys(GUNS) as WeaponId[])
    it(`${id}: the shot leaves on the click, the sights wait their time`, async () => {
      const f = GUNS[id].feel,
        sprint = async () => {
          const p = await play(id)
          p.keys.input.move.y = 1
          p.keys.press('sprint')
          p.run(1)
          expect(p.me.sprinting).toBe(true)
          p.start()
          return p
        }
      const p = await sprint()
      p.keys.tap('fire')
      p.run(STEP)
      expect(p.count('fire')).toBe(1)
      const q = await sprint()
      q.keys.press('aim')
      let n = 0
      while (q.w.aiming < 1 && n < 90) {
        q.run(STEP)
        n++
      }
      expect(n * STEP).toBeGreaterThan(f.aim + f.wake - 0.02)
      expect(n * STEP).toBeLessThan(f.aim + f.wake + 0.06)
    })
})

describe('the Gullscare after a shot', () => {
  it('is thrown up once, hard, and comes to rest without swinging past its place before the second shot', async () => {
    const p = await play('pump', 2),
      arm = p.ctx.scene.getObjectByName('gun in hand')!.children[0]!,
      rest = arm.rotation.x,
      up: number[] = []
    p.keys.tap('fire')
    for (let i = 0; i < 50; i++) {
      p.run(STEP)
      up.push(arm.rotation.x - rest)
    }
    // Each time its lit side goes up and down across a dark wall is a flash, and two shots fall in a second.
    const ready = Math.round(60 / GUNS.pump.stats.rpm / STEP)
    expect(Math.max(...up.slice(0, 3))).toBeGreaterThan(0.12)
    expect(Math.min(...up)).toBeGreaterThan(-0.005)
    expect(Math.max(...up.slice(ready))).toBeLessThan(0.055)
  })
})
