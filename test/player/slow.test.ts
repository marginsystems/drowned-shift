// Bullet time and shots: steps come three or more pictures apart, and the camera may be somewhere else.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { STEP, type Action, type Ctx, type Fx } from '../../src/contract.ts'
import { createPlayer, type Body } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { box, createStage } from './room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  KEYS: Action[] = ['fire', 'aim', 'reload', 'melee', 'use', 'swap', 'jump', 'sprint', 'crouch', 'slot1', 'slot2']
const SHOT = { kind: 'last', seconds: 1, k: 0 } as NonNullable<Fx['shot']>

async function play(gun = 'carbine') {
  const s = createStage([box(-20, -1, -40, 20, 0, 20), box(-20, 0, -30.2, 20, 6, -30, 'metal')], [], V(0, 0, 0), 1e6),
    { ctx, keys } = s
  const me = (ctx.player = createPlayer(ctx) as Body),
    w = (ctx.weapons = createWeapons(ctx))
  await me.init()
  await w.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  let owed = 0,
    fired = 0
  ctx.bus.on('weapon:fire', () => {
    fired++
  })
  /** One picture. The keys go up again after a step, as those of core do. */
  const frame = (scale = 1, dt = STEP) => {
    for (owed += dt * scale; owed >= STEP - 1e-9; owed -= STEP) {
      ctx.now += STEP
      me.step(STEP)
      w.step(STEP)
      for (const k of KEYS) keys.input.pressed(k)
    }
    const alpha = Math.max(0, owed) / STEP
    me.frame(dt, alpha)
    w.frame(dt, alpha)
  }
  const frames = (n: number, scale = 1, dt = STEP) => {
    for (let i = 0; i < n; i++) frame(scale, dt)
  }
  if (gun !== 'sidearm') w.give(gun)
  frames(120)
  const root = ctx.scene.getObjectByName('gun in hand')!,
    arm = root.children[0]!
  return {
    ...s,
    me,
    w,
    frame,
    frames,
    root,
    arm,
    get fired() {
      return fired
    },
  }
}
/** What each picture adds to the one before. */
function watch(see: () => number, n: number, frame: () => void) {
  const out: number[] = []
  let was = see()
  for (let i = 0; i < n; i++) {
    frame()
    const now = see()
    out.push(now - was)
    was = now
  }
  return out
}

describe('bullet time', () => {
  for (const [name, scale, dt] of [
    ['at 0.3', 0.3, STEP],
    ['on a screen with 144 pictures a second', 1, 1 / 144],
  ] as const)
    it(`the zoom comes up without a halt ${name}`, async () => {
      const { ctx, keys, frame } = await play()
      keys.press('aim')
      const all = watch(
          () => ctx.camera.fov,
          Math.round(0.3 / dt / scale),
          () => frame(scale, dt),
        ).map(v => -v),
        from = all.findIndex(v => v > 0.02),
        to = all.findLastIndex(v => v > 0.02),
        way = all.slice(from, to + 1),
        most = Math.max(...way)
      expect(way.length).toBeGreaterThan(20)
      expect(Math.min(...way), `${way.map(v => v.toFixed(2))}`).toBeGreaterThan(0)
      way.forEach((v, i) => {
        if (i && v > most / 2 && way[i - 1]! > most / 2)
          expect(
            Math.max(v / way[i - 1]!, way[i - 1]! / v),
            `picture ${i}: ${way.map(v => v.toFixed(2))}`,
          ).toBeLessThan(1.35)
      })
    })
  it('the view comes back from a kick evenly', async () => {
    const { ctx, keys, frame, frames } = await play('pump')
    keys.press('fire')
    frame()
    keys.release('fire')
    frames(70, 0.3)
    const way = watch(
      () => ctx.camera.rotation.x * 1000,
      60,
      () => frame(0.3),
    )
    expect(Math.max(...way)).toBeLessThan(0)
    for (let i = 1; i < way.length - 1; i++) {
      const [a, b, c] = way.slice(i - 1, i + 2) as [number, number, number],
        lo = Math.max(a, c),
        hi = Math.min(a, c)
      expect(b, `picture ${i}: ${way.map(v => v.toFixed(2))}`).toBeLessThanOrEqual(lo + Math.abs(lo) * 0.1)
      expect(b).toBeGreaterThanOrEqual(hi - Math.abs(hi) * 0.1)
    }
  })
  it('the gun keeps up with a quick turn as at full speed', async () => {
    const settled = async (scale: number) => {
      const s = await play()
      const rest = s.arm.position.x
      let most = 0
      for (let i = 0; i < 12; i++) {
        s.keys.look.yaw += 0.05
        s.frame(scale)
        most = Math.max(most, Math.abs(s.arm.position.x - rest))
      }
      let n = 0
      while (Math.abs(s.arm.position.x - rest) > most * 0.15 && n < 300) {
        s.frame(scale)
        n++
      }
      return { n, most }
    }
    const full = await settled(1),
      slow = await settled(0.3)
    expect(full.most).toBeGreaterThan(0.004)
    expect(slow.most / full.most).toBeGreaterThan(0.8)
    expect(slow.most / full.most).toBeLessThan(1.2)
    expect(Math.abs(slow.n - full.n), `${slow.n} and ${full.n} pictures`).toBeLessThanOrEqual(full.n * 0.2)
  })
  it('changes nothing in a run: the same keys at the same steps end in the same place to the last digit', async () => {
    const run = async (scale: number) => {
      const { ctx, keys, me, w, frame } = await play('smg'),
        from = ctx.now
      let last = -1
      while (true) {
        const step = Math.round((ctx.now - from) / STEP)
        if (step >= 200) break
        if (step !== last) {
          last = step
          keys.input.move.y = step < 80 ? 1 : 0
          keys.input.move.x = step > 60 ? 0.5 : 0
          if (step === 10) keys.press('fire')
          if (step === 70) keys.release('fire')
          if (step === 90) keys.press('aim')
          if (step === 120) keys.press('fire')
          if (step === 124) keys.release('fire')
          if (step === 140) keys.tap('melee')
        }
        frame(scale)
      }
      return [
        ...me.position.toArray(),
        me.yaw,
        me.pitch,
        me.health,
        me.breath,
        w.slots[1]!.mag,
        w.slots[1]!.reserve,
        w.aiming,
        w.spread,
        ctx.random(),
      ]
    }
    expect(await run(0.3)).toEqual(await run(1))
  })
})

describe('while the camera is away on a shot', () => {
  const all = (s: Awaited<ReturnType<typeof play>>) => {
    for (const k of KEYS) s.keys.press(k)
    s.keys.input.move.x = s.keys.input.move.y = 1
    s.keys.look.yaw += 0.2
    s.keys.look.pitch += 0.1
  }
  const state = ({ ctx, me, w }: { ctx: Ctx; me: Body; w: Ctx['weapons'] }) => ({
    yaw: me.yaw,
    pitch: me.pitch,
    at: me.position.toArray(),
    slots: w.slots.map(s => s && [s.id, s.mag, s.reserve]),
    active: w.active,
    crouch: me.crouch,
    aiming: w.aiming,
    turn: ctx.camera.rotation.toArray().slice(0, 2),
  })
  for (const aimed of [false, true])
    it(`no key does anything, and the first picture back is the last one before${aimed ? ', aimed' : ''}`, async () => {
      const s = await play(),
        { ctx, keys, root, arm, frame, w } = s
      if (aimed) {
        keys.press('aim')
        s.frames(60)
      }
      const was = state(s),
        fov = ctx.camera.fov,
        gun = arm.position.clone()
      expect(root.visible).toBe(true)
      expect(was.aiming).toBe(aimed ? 1 : 0)
      ctx.fx.shot = SHOT
      if (aimed) keys.release('aim')
      for (let i = 0; i < 60; i++) {
        if (aimed) {
          all(s)
          keys.release('aim')
        } else all(s)
        frame()
        expect(root.visible).toBe(false)
      }
      // Trigger and aim key stay as they are: held from the hip, and the aim key let go when it was aimed.
      ctx.fx.shot = null
      keys.input.move.x = keys.input.move.y = 0
      for (const k of KEYS) if (k !== 'fire' && k !== 'aim') keys.release(k)
      frame()
      expect(root.visible).toBe(true)
      const now = state(s)
      expect(now.turn[0]).toBeCloseTo(was.turn[0] as number, 2)
      expect({ ...now, turn: 0 }).toEqual({ ...was, turn: 0 })
      expect(ctx.camera.fov).toBeCloseTo(fov, 1)
      expect(arm.position.distanceTo(gun)).toBeLessThan(0.004)
      expect(s.fired).toBe(0)
      // From the next step on the aim key counts again. The trigger does not, it was never let go.
      s.frames(40)
      expect(w.aiming).toBe(aimed ? 0 : 1)
      expect(s.fired).toBe(0)
    })
  it('the press that ends it fires nothing, and a trigger that is held has to be let go first', async () => {
    const s = await play('smg'),
      { ctx, keys } = s
    ctx.fx.shot = SHOT
    s.frames(20)
    keys.press('fire')
    ctx.fx.shot = null
    s.frames(40)
    expect(s.fired).toBe(0)
    keys.release('fire')
    s.frame()
    keys.press('fire')
    s.frame()
    expect(s.fired).toBe(1)
    s.frames(20)
    expect(s.fired).toBeGreaterThan(3)
  })
  it('a reload that had begun ends in it', async () => {
    const s = await play(),
      { ctx, keys, w } = s
    w.slots[1]!.mag = 2
    keys.tap('reload')
    s.frames(20)
    expect(w.reloading).toBeGreaterThan(0)
    expect(w.slots[1]!.mag).toBe(2)
    ctx.fx.shot = SHOT
    s.frames(130)
    expect(w.slots[1]!.mag).toBe(GUNS.carbine!.stats.mag)
    expect(w.reloading).toBe(0)
    ctx.fx.shot = null
    s.frame()
    expect(s.root.visible).toBe(true)
  })
})
