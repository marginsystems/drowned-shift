import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { createCycle, pullAt } from '../../src/weapons/cycle.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { TWIN } from '../../src/weapons/gullscare.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import type { Now } from '../../src/weapons/moves.ts'
import { createRecoil } from '../../src/weapons/recoil.ts'
import type { Model } from '../../src/weapons/rig.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'
import { gltf, skinned } from './files.ts'

// The shipped gun, in the player's hands. Sample the part in its parent frame so the wrist and camera can move freely.
const arms = skinned('weapons/arms.glb')
async function range(id: string) {
  const { ctx, keys } = createStage([box(-10, -1, -20, 10, 0, 10)])
  Object.assign(ctx.assets, { gltf: (path: string) => (path === 'weapons/arms.glb' ? arms : gltf(path)) })
  const player = (ctx.player = createPlayer(ctx)),
    w = (ctx.weapons = createWeapons(ctx))
  await player.init()
  await w.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  function draw(alpha = 1) {
    player.frame(STEP, alpha)
    w.frame(STEP, alpha)
  }
  function step() {
    ctx.now += STEP
    player.step(STEP)
    w.step(STEP)
    draw()
  }
  if (id !== 'sidearm') w.give(id)
  for (let i = 0; i < 90; i++) step()
  const guns = ctx.scene.getObjectByName('arms in the game')!.userData.known as Map<string, { model: Model }>
  return { ctx, keys, w, draw, step, guns, parts: guns.get(id)!.model.parts }
}

describe('a shot works the action', () => {
  it('the lever opens before it ejects, then seats before the next shot', async () => {
    const id = 'lever'
    const { ctx, keys, step, parts } = await range(id),
      part = parts.get(id)!
    const travel = () => (part.node.rotation.x - part.turn.x) / 0.95
    const cases: number[] = []
    ctx.bus.on('weapon:cycle', e => {
      if (e.eject) cases.push(travel())
    })
    keys.tap('fire')
    for (let i = 0; i < 44; i++) step()
    expect(cases).toHaveLength(1)
    expect(cases[0]).toBeGreaterThan(0.74)
    expect(travel()).toBeLessThan(0.01)
  })

  for (const aimed of [false, true])
    it(`fires each bore, keeps cases until the break and locks again (aimed ${aimed})`, async () => {
      const { ctx, keys, w, guns, step, parts } = await range('pump'),
        m = guns.get('pump')!.model,
        hinge = parts.get('pump')!.node
      // Replay one of each throw from a known run seed.
      ctx.bus.emit('run:start', { seed: aimed ? 3 : 7 })
      const fired: number[] = [],
        events: string[] = [],
        ticks = (n: number) => {
          for (let i = 0; i < n; i++) step()
        }
      ctx.bus.on('weapon:fire', e => {
        expect(e.eject).toBeUndefined()
        fired.push(m.muzzle.position.x)
      })
      ctx.bus.on('weapon:cycle', () => events.push('cycle'))
      ctx.bus.on('weapon:reload', e => events.push(e.stage))
      ctx.bus.on('weapon:handle', e => events.push(e.what))
      if (aimed) keys.press('aim')
      ticks(25)
      keys.tap('fire')
      ticks(26)
      expect(hinge.rotation.x).toBeCloseTo(0, 5)
      keys.tap('fire')
      ticks(10)
      expect(fired).toEqual([-TWIN.half, TWIN.half])
      expect(events).toEqual([])
      ticks(60)
      expect(hinge.rotation.x).toBeCloseTo(TWIN.swing, 3)
      ticks(145)
      expect(events).toEqual([
        'start',
        'knock',
        'drop',
        'out',
        'spin',
        'in',
        ...(aimed ? [] : ['spin', 'in']),
        'throw',
        'rack',
        'done',
      ])
      expect(hinge.rotation.x).toBeCloseTo(0, 5)
      expect(w.slots[w.active]).toMatchObject({ mag: 2, reserve: 40 })
      expect(w.aiming).toBe(aimed ? 1 : 0)
    })

  it('keeps the unfired shell and never extracts the same case twice across interruptions', async () => {
    const { ctx, keys, w, step, parts } = await range('pump'),
      hinge = parts.get('pump')!.node
    const drops: number[] = [],
      ticks = (n: number) => {
        for (let i = 0; i < n; i++) step()
      }
    ctx.bus.on('weapon:handle', e => {
      if (e.what === 'drop') drops.push(ctx.now)
    })
    w.overhaul!('pump', 1.5)
    ticks(120)
    expect(hinge.getObjectByName('ring')!.visible).toBe(true)
    keys.tap('fire')
    ticks(32)
    for (const at of [10, 30, 53]) {
      keys.tap('reload')
      ticks(at)
      expect(parts.get('starboard')!.node.visible).toBe(true)
      if (at > 30) expect(parts.get('port')!.node.visible).toBe(false)
      keys.tap('swap')
      ticks(60)
      keys.tap('swap')
      ticks(60)
      expect(w.slots[w.active]).toMatchObject({ mag: 1, reserve: 42 })
      expect(drops.length).toBe(at === 10 ? 0 : 1)
    }
    keys.tap('reload')
    ticks(120)
    expect(drops.length).toBe(1)
    expect(w.slots[w.active]).toMatchObject({ mag: 2, reserve: 41 })
  })

  for (const cancel of ['tap', 'crate'])
    it(`lowers the open action before resetting it after a ${cancel}`, async () => {
      const { keys, w, step, parts } = await range('pump'),
        hinge = parts.get('pump')!.node
      const ticks = (n: number) => {
        for (let i = 0; i < n; i++) step()
      }
      keys.tap('fire')
      ticks(30)
      keys.tap('reload')
      ticks(52)
      expect(hinge.rotation.x).toBeCloseTo(TWIN.swing, 3)
      if (cancel === 'tap') {
        w.setBusy(true)
        step()
        w.setBusy(false)
      } else w.refill()
      ticks(3)
      expect(hinge.rotation.x).toBeCloseTo(TWIN.swing, 3)
      ticks(52)
      expect(hinge.rotation.x).toBeCloseTo(0, 4)
      expect(w.slots[w.active]!.mag).toBe(cancel === 'tap' ? 1 : 2)
    })

  it('a shot before a swap does not work the next gun', async () => {
    const { w, keys, step, guns } = await range('sidearm'),
      pump = guns.get('pump')!.model.parts.get('pump')!
    keys.tap('fire')
    step()
    w.give('pump')
    for (let i = 0; i < 42; i++) {
      step()
      expect(pump.node.position.z).toBeCloseTo(pump.home.z, 6)
    }
  })

  for (const [id, distance] of Object.entries({ sidearm: 0.034, smg: 0.06, carbine: 0.062, lmg: 0.075 })) {
    it(`the ${id} bolt runs out and back within its stops and holds a jam halfway`, async () => {
      const { ctx, keys, draw, step, parts, w } = await range(id),
        bolt = parts.get('bolt')!
      const sweep = () => {
        const travel: number[] = []
        keys.tap('fire')
        for (let i = 0; i < 8; i++) {
          ctx.now += STEP
          ctx.player.step(STEP)
          w.step(STEP)
          for (let j = 0; j < 10; j++) {
            draw(j / 10)
            travel.push((bolt.node.position.z - bolt.home.z) / distance)
          }
        }
        return travel
      }
      const open = sweep()
      expect(open[0]).toBeGreaterThan(0.5)
      expect(open[0]).toBeLessThan(0.85)
      expect(Math.min(...open)).toBeCloseTo(0, 6)
      expect(Math.max(...open)).toBeCloseTo(1, 6)
      expect(open.at(-1)).toBeCloseTo(0, 6)
      for (let i = 0; i < 15; i++) step()
      Object.assign(w.slots[w.active]!, { lot: 0 })
      expect(sweep().at(-1)).toBeCloseTo(0.5, 6)
    })
  }
})

describe('the blows of the moving steel', () => {
  function run(id: string, frames: number[], state: Partial<Now> = {}) {
    const recoil = createRecoil(),
      kick = HOLDS[id].kick,
      cycle = createCycle(recoil),
      hits: number[] = []
    const strike = recoil.jolt
    recoil.jolt = (z, up, roll) => {
      hits.push(Math.sign(z))
      strike(z, up, roll)
    }
    recoil.take(kick)
    cycle.fire(id, 1)
    const n: Now = {
      stage: 'none',
      part: 0,
      empty: false,
      mag: 1,
      since: 0,
      cycle: pullAt(id, GUNS[id].feel.cycle),
      interval: 60 / GUNS[id].stats.rpm,
      ...state,
    }
    for (const dt of frames) {
      n.since += dt
      cycle.step(n, dt)
    }
    recoil.show(kick, 0)
    return { hits, z: recoil.z }
  }
  it('a single slow frame gives the same two blows as twelve fast ones, and a held frame adds nothing', () => {
    const slow = run('sidearm', [0.09]),
      fast = run('sidearm', Array(12).fill(0.09 / 12))
    expect(slow.hits).toEqual([1, -1])
    expect(fast.hits).toEqual(slow.hits)
    expect(slow.z).toBeCloseTo(fast.z, 8)
    expect(run('sidearm', [0.03, 0, 0.06, 0]).hits).toEqual(slow.hits)
  })
  it('a locked or jammed slide never slams shut, and quiet play and reloads take no blows', () => {
    expect(run('sidearm', [0.1], { mag: 0 }).hits).toEqual([1])
    expect(run('smg', [0.1], { jam: true }).hits).toEqual([1])
    expect(run('sidearm', [0.1], { calm: true }).hits).toEqual([])
    expect(run('sidearm', [0.1], { stage: 'out' }).hits).toEqual([])
  })
  it('the smg can seat between frames just as the next shot leaves', () => {
    const recoil = createRecoil(),
      cycle = createCycle(recoil),
      hits: number[] = []
    recoil.jolt = z => hits.push(Math.sign(z))
    const n: Now = { stage: 'none', part: 0, empty: false, mag: 5, since: 4 * STEP, cycle: 0, interval: 60 / 840 }
    cycle.fire('smg', 1)
    cycle.step(n, n.since)
    expect(hits).toEqual([1])
    cycle.fire('smg', 1)
    expect(hits).toEqual([1, -1])
    cycle.clear()
    cycle.step(n, n.since)
    expect(hits).toEqual([1, -1])
  })
})
