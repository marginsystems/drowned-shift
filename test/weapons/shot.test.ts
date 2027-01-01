import type * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Events } from '../../src/contract.ts'
import { createShot, falloff } from '../../src/weapons/shot.ts'
import { GUNS, type Gun } from '../../src/weapons/table.ts'
import { range } from './armed.ts'
import { V } from './vector.ts'

const like = (stats: Partial<Gun['stats']>, feel: Partial<Gun['feel']> = {}): Gun => ({
  stats: { ...GUNS.sidearm.stats, damage: 10, range: 10, pierce: 1, ...stats },
  feel: { ...GUNS.sidearm.feel, far: 0.5, through: 0.5, ...feel },
})

describe('a shot', () => {
  it('goes through as many bodies as it can, weaker after each, and never hits one twice', () => {
    for (const [pierce, want] of [
      [1, [10, 0, 0]],
      [2, [10, 5, 0]],
      [9, [10, 5, 2.5]],
    ] as const) {
      const { ctx, dummies } = range([V(0, 0, -3), V(0, 0, -5), V(0, 0, -7)])
      createShot(ctx).fire(like({ pierce }), V(0, 1.2, 0), V(0, 0, -1), 0)
      expect(dummies.list.map(d => d.took.reduce((s, t) => s + t.amount, 0))).toEqual(want)
    }
  })
  it('stops at a wall, and marks it only when it gets there', () => {
    const { ctx, dummies } = range([V(0, 0, -3), V(0, 0, -8)], -6),
      marks: Events['weapon:impact'][] = []
    ctx.bus.on('weapon:impact', e => marks.push(e))
    const shot = createShot(ctx)
    shot.fire(like({ pierce: 5 }), V(0, 1.2, 0), V(0, 0, -1), 0)
    expect(dummies.list[0].took).toHaveLength(1)
    expect(dummies.list[1].took).toHaveLength(0)
    expect(marks).toHaveLength(1)
    expect(marks[0].surface).toBe('metal')
    expect(marks[0].point.z).toBeCloseTo(-6, 5)
    expect(marks[0].normal.z).toBe(1)
    shot.fire(like({ pierce: 1 }), V(0, 1.2, 0), V(0, 0, -1), 0)
    expect(marks).toHaveLength(1)
  })
  it('counts more for the head and less for a leg', () => {
    const { ctx, dummies } = range([V(0, 0, -3)]),
      shot = createShot(ctx),
      gun = like({ head: 3 })
    for (const y of [1.62, 1.2, 0.3]) shot.fire(gun, V(0, y, 0), V(0, 0, -1), 0)
    expect(dummies.list[0].took).toEqual([
      { part: 'head', amount: 30 },
      { part: 'torso', amount: 10 },
      { part: 'leg', amount: 8 },
    ])
  })
  it('loses force with distance', () => {
    const g = like({ range: 10 })
    expect([0, 10, 15, 20, 99].map(d => falloff(g, d))).toEqual([1, 1, 0.75, 0.5, 0.5])
    const { ctx, dummies } = range([V(0, 0, -15.22)])
    createShot(ctx).fire(g, V(0, 1.2, 0), V(0, 0, -1), 0)
    expect(dummies.list[0].took[0].amount).toBeCloseTo(7.5, 5)
  })
  it('all pellets of a shell on one body are one hit with the sum', () => {
    const { ctx, dummies } = range([V(0, 0, -2)]),
      n = createShot(ctx).fire(like({ pellets: 8 }), V(0, 1.2, 0), V(0, 0, -1), 0.05)
    expect(n).toBe(1)
    expect(dummies.list[0].took).toHaveLength(1)
    expect(dummies.list[0].took[0].amount).toBe(80)
  })
  it('a shell fills its cone: one pellet in the middle, some round it, most along the edge, and all round', () => {
    const { ctx } = range([]),
      dir = V(0, 0, -1),
      marks: THREE.Vector3[] = [],
      ray = ctx.world.ray.bind(ctx.world)
    ctx.world.ray = (o, d, far) => {
      marks.push(d.clone())
      return ray(o, d, far)
    }
    for (let k = 0; k < 40; k++) {
      marks.length = 0
      createShot(ctx).fire(like({ pellets: 10 }), V(0, 1.2, 0), dir, 0.08)
      const off = marks.map(m => m.angleTo(dir) / 0.08).sort((a, b) => a - b),
        edge = marks
          .filter(m => m.angleTo(dir) > 0.08 * 0.6)
          .map(m => Math.atan2(m.y, m.x))
          .sort((a, b) => a - b)
      expect(off).toHaveLength(10)
      expect(off[0]).toBeLessThan(0.16)
      expect(off[1]).toBeGreaterThan(0.25)
      expect(off[9]).toBeLessThanOrEqual(1.001)
      expect(edge).toHaveLength(6)
      for (let i = 0; i < 6; i++) expect((edge[(i + 1) % 6] - edge[i] + Math.PI * 2) % (Math.PI * 2)).toBeLessThan(2)
    }
  })
  it('tells the body where the other pellets went in, and not the one that counts twice', () => {
    const { ctx } = range([V(0, 0, -2)]),
      given: { at: THREE.Vector3; also: THREE.Vector3[] }[] = [],
      damage = ctx.zombies.damage.bind(ctx.zombies)
    ctx.zombies.damage = (h, n, o) => {
      given.push({ at: h.point.clone(), also: (o.also ?? []).map(p => p.clone()) })
      return damage(h, n, o)
    }
    createShot(ctx).fire(like({ pellets: 8 }), V(0, 1.2, 0), V(0, 0, -1), 0.05)
    expect(given).toHaveLength(1)
    expect(given[0].also).toHaveLength(7)
    for (const p of given[0].also) expect(p.distanceTo(given[0].at)).toBeGreaterThan(0.001)
  })
  it('retains every pellet and its damage even if two enter at the same point', () => {
    const { ctx } = range([]),
      shot = createShot(ctx),
      origin = V(0, 1.6, 0),
      dir = V(0, 0, -1)
    const contacts = (['head', 'head', 'arm', 'arm'] as const).map((part, i) => {
      const distance = [3, 3, 4, 15][i]
      return { id: 1, part, point: origin.clone().addScaledVector(dir, distance), normal: V(0, 0, 1), distance }
    })
    let i = 0,
      calls = 0

    const borrowed = { ...contacts[0], point: V(0, 0, 0), normal: V(0, 0, 0) }
    ctx.zombies.ray = () => {
      const h = contacts[i++]
      borrowed.point.copy(h.point)
      borrowed.normal.copy(h.normal)
      borrowed.part = h.part
      borrowed.distance = h.distance
      return [borrowed]
    }
    ctx.zombies.damage = (hit, amount, o) => {
      calls++
      expect(hit).toEqual(contacts[0])
      expect(amount).toBe(74)
      expect(o.also).toEqual([contacts[2].point, contacts[3].point])
      expect(o.pellets?.map(p => p.hit)).toEqual(contacts)
      expect(o.pellets?.map(p => p.damage)).toEqual([30, 30, 8, 6])
    }
    shot.fire(like({ pellets: 4, head: 3 }), origin, dir, 0)
    expect(calls).toBe(1)
  })
  it('stays inside its cone', () => {
    const { ctx } = range([]),
      shot = createShot(ctx),
      dir = V(0.3, 0.2, -1).normalize(),
      out = V(0, 0, 0)
    for (let i = 0; i < 500; i++) {
      shot.bend(out, dir, 0.05, Math.sqrt(ctx.random()), ctx.random())
      expect(out.angleTo(dir)).toBeLessThanOrEqual(0.0501)
      expect(out.length()).toBeCloseTo(1, 6)
    }
  })
})
