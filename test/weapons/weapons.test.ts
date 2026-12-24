import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Events } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { createShot, falloff } from '../../src/weapons/shot.ts'
import { GUNS, type Gun } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const like = (stats: Partial<Gun['stats']>, feel: Partial<Gun['feel']> = {}): Gun => ({ stats: { ...GUNS.sidearm.stats, damage: 10, range: 10, pierce: 1, ...stats }, feel: { ...GUNS.sidearm.feel, far: 0.5, through: 0.5, ...feel } })
const range = (places: THREE.Vector3[], wall = -30) => createStage([box(-20, -1, -40, 20, 0, 20), box(-20, 0, wall - 0.2, 20, 4, wall, 'metal')], places, V(0, 0, 0), 1e6)

describe('a shot', () => {
  it('goes through as many bodies as it can, weaker after each, and never hits one twice', () => {
    for (const [pierce, want] of [[1, [10, 0, 0]], [2, [10, 5, 0]], [9, [10, 5, 2.5]]] as const) {
      const { ctx, dummies } = range([V(0, 0, -3), V(0, 0, -5), V(0, 0, -7)])
      createShot(ctx).fire(like({ pierce }), V(0, 1.2, 0), V(0, 0, -1), 0)
      expect(dummies.list.map(d => d.took.reduce((s, t) => s + t.amount, 0))).toEqual(want)
    }
  })
  it('stops at a wall, and marks it only when it gets there', () => {
    const { ctx, dummies } = range([V(0, 0, -3), V(0, 0, -8)], -6), marks: Events['weapon:impact'][] = []
    ctx.bus.on('weapon:impact', e => marks.push(e)); const shot = createShot(ctx)
    shot.fire(like({ pierce: 5 }), V(0, 1.2, 0), V(0, 0, -1), 0); expect(dummies.list[0].took).toHaveLength(1); expect(dummies.list[1].took).toHaveLength(0)
    expect(marks).toHaveLength(1); expect(marks[0].surface).toBe('metal'); expect(marks[0].point.z).toBeCloseTo(-6, 5); expect(marks[0].normal.z).toBe(1)
    shot.fire(like({ pierce: 1 }), V(0, 1.2, 0), V(0, 0, -1), 0); expect(marks).toHaveLength(1)
  })
  it('counts more for the head and less for a leg', () => {
    const { ctx, dummies } = range([V(0, 0, -3)]), shot = createShot(ctx), gun = like({ head: 3 })
    for (const y of [1.62, 1.2, 0.3]) shot.fire(gun, V(0, y, 0), V(0, 0, -1), 0)
    expect(dummies.list[0].took).toEqual([{ part: 'head', amount: 30 }, { part: 'torso', amount: 10 }, { part: 'leg', amount: 8 }])
  })
  it('loses force with distance', () => {
    const g = like({ range: 10 }); expect([0, 10, 15, 20, 99].map(d => falloff(g, d))).toEqual([1, 1, 0.75, 0.5, 0.5])
    const { ctx, dummies } = range([V(0, 0, -15.22)]); createShot(ctx).fire(g, V(0, 1.2, 0), V(0, 0, -1), 0); expect(dummies.list[0].took[0].amount).toBeCloseTo(7.5, 5)
  })
  it('all pellets of a shell on one body are one hit with the sum', () => {
    const { ctx, dummies } = range([V(0, 0, -2)]), n = createShot(ctx).fire(like({ pellets: 8 }), V(0, 1.2, 0), V(0, 0, -1), 0.05)
    expect(n).toBe(1); expect(dummies.list[0].took).toHaveLength(1); expect(dummies.list[0].took[0].amount).toBe(80)
  })
  it('stays inside its cone', () => {
    const { ctx } = range([]), shot = createShot(ctx), dir = V(0.3, 0.2, -1).normalize(), out = V(0, 0, 0)
    for (let i = 0; i < 500; i++) { shot.bend(out, dir, 0.05, Math.sqrt(ctx.random()), ctx.random()); expect(out.angleTo(dir)).toBeLessThanOrEqual(0.0501); expect(out.length()).toBeCloseTo(1, 6) }
  })
})

describe('in the hand', () => {
  async function armed(places: THREE.Vector3[] = [V(0, 0, -4)]) {
    const s = range(places), { ctx } = s
    ctx.player = createPlayer(ctx); ctx.weapons = createWeapons(ctx)
    await ctx.player.init(); await ctx.weapons.init(); ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
    const run = (seconds: number) => { for (let i = Math.round(seconds / STEP); i > 0; i--) { ctx.now += STEP; ctx.player.step(STEP); ctx.weapons.step(STEP) } }
    return { ...s, run, w: ctx.weapons }
  }
  it('starts a run with the sidearm', async () => { const { w } = await armed(); expect(w.slots).toEqual([{ id: 'sidearm', mag: 9, reserve: 72 }, null]); expect(w.has('sidearm')).toBe(true) })
  it('fires in the step of the click, from the eye, at what is in the middle', async () => {
    const { ctx, keys, run, dummies, w } = await armed(), fired: number[] = []
    ctx.bus.on('weapon:fire', e => { fired.push(ctx.now); expect(e.origin.y).toBeCloseTo(1.65, 3) }); keys.press('aim'); run(0.5); expect(w.aiming).toBe(1)
    keys.look.pitch = -0.1; keys.press('fire'); const t = ctx.now; run(STEP)
    expect(fired).toEqual([t + STEP]); expect(dummies.list[0].took).toEqual([{ part: 'torso', amount: 34 }]); expect(w.slots[0]!.mag).toBe(8)
  })
  it('opens the cone with moving and firing, and closes it again', async () => {
    const { keys, run, w } = await armed(); run(0.5); const rest = w.spread; keys.press('fire'); run(STEP); expect(w.spread).toBeGreaterThan(rest); keys.clear(); run(1); expect(w.spread).toBeCloseTo(rest, 6)
    keys.input.move.y = 1; run(0.5); expect(w.spread).toBeGreaterThan(rest); keys.press('aim'); run(0.5); expect(w.spread).toBeLessThan(0.002)
  })
  it('does nothing while both hands are busy, and drops a reload', async () => {
    const { keys, run, w } = await armed(); keys.press('fire'); run(0.2); keys.clear(); keys.tap('reload'); run(0.3); expect(w.reloading).toBeGreaterThan(0)
    w.setBusy(true); keys.press('fire'); run(1); expect(w.reloading).toBe(0); expect(w.slots[0]).toMatchObject({ mag: 8, reserve: 72 }); keys.clear(); w.setBusy(false); run(0.5); keys.press('fire'); run(STEP); expect(w.slots[0]!.mag).toBe(7)
  })
  it('a gun that is owned is filled up, not taken twice, and ammo for another gun leaves a reload alone', async () => {
    const { keys, run, w } = await armed(); keys.press('fire'); run(0.2); keys.clear(); w.give('sidearm'); expect(w.slots).toEqual([{ id: 'sidearm', mag: 9, reserve: 72 }, null])
    keys.press('fire'); run(0.2); keys.clear(); keys.tap('reload'); run(0.3); w.refill('smg'); expect(w.reloading).toBeGreaterThan(0)
  })
  it('a full crate fills both, and a dead player does not shoot', async () => {
    const { ctx, keys, run, w } = await armed(); keys.press('fire'); run(0.1); w.refill(); expect(w.slots[0]).toMatchObject({ mag: 9, reserve: 72 })
    keys.clear(); ctx.player.hurt(999, V(0, 0, -1)); keys.press('fire'); run(0.5); expect(w.slots[0]!.mag).toBe(9)
  })
})
