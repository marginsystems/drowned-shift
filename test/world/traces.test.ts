import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createCollider } from '../../src/world/collide.ts'
import { ageOf } from '../../src/world/age.ts'
import { CRATES, DOORS, PERKS, PROPS, WALL_WEAPONS, WINDOWS, zoneOf } from '../../src/world/layout.ts'
import { MOST, atlas, createTraces, traces } from '../../src/world/traces.ts'

describe('what the people of 1961 left', () => {
  const every = traces(),
    all = every.filter(q => !q.tide),
    late = every.filter(q => q.tide),
    v = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2])
  const corners = (q: (typeof all)[number]) => {
    const up = v(q.up),
      side = new THREE.Vector3().crossVectors(up, v(q.out))
    return [
      [0, 0],
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b]) =>
      v(q.at)
        .addScaledVector(side, (a * q.w) / 2)
        .addScaledVector(up, (b * q.h) / 2),
    )
  }
  it('is no more than there is room for, and the same each time', () => {
    expect(every.length).toBeLessThanOrEqual(MOST)
    expect(all.length).toBeGreaterThan(120)
    expect(late.length).toBeGreaterThan(130)
    expect(late.length).toBeLessThanOrEqual(160)
    expect(traces()).toEqual(every)
  })
  it('lies on a wall or on the floor, whole, and not over a door, a window or an edge', () => {
    const c = createCollider()
    for (const q of every)
      for (const p of corners(q)) {
        const out = v(q.out),
          hit = c.ray(p.clone().addScaledVector(out, 0.12), out.clone().negate(), 0.3)
        const where = `${q.what} at ${p
          .toArray()
          .map(n => n.toFixed(2))
          .join()}`
        expect(hit, where).toBeTruthy()
        expect(Math.abs(hit!.distance - 0.12 - (q.out[1] ? 0.005 : 0.004)), where).toBeLessThan(0.012)
      }
  })
  it('keeps away from what stations puts there', () => {
    for (const s of [...WALL_WEAPONS, ...PERKS, ...CRATES])
      for (const q of every)
        expect(Math.hypot(q.at[0] - s.at[0], q.at[2] - s.at[2]), `${q.what} at ${s.id}`).toBeGreaterThan(0.95)
  })
  it('shows the higher the fewer hands at the freezer door, and the last ones under the ceiling', () => {
    const door = DOORS.find(d => d.id === 'freezer-door')!,
      y = all.filter(q => q.what === 'hand' && q.at[2] > 1).map(q => q.at[1])
    expect(y.length).toBeGreaterThan(30)
    const between = (a: number, b: number) => y.filter(h => h >= a && h < b).length
    expect(between(0.9, 1.6)).toBeGreaterThan(between(1.6, 2.2))
    expect(between(1.6, 2.2)).toBeGreaterThan(between(2.2, 2.9))
    expect(between(3, 3.4)).toBe(2)
    for (const q of all)
      if (q.what === 'hand' && q.at[2] > 1) {
        expect(zoneOf(q.at[0], q.at[2] + 0.3)).toBe('cold')
        expect(Math.abs(q.at[0] - door.at[0])).toBeLessThan(3.6)
      }
  })
  it('lets the bare feet go one after the other from the empty canvas to the empty place at the bench', () => {
    const feet = all.filter(q => q.what === 'foot'),
      walk = feet.slice(0, -2),
      bench = PROPS.find(p => p.look === 'bench')!
    expect(Math.hypot(walk[0].at[0] + 7.4, walk[0].at[2] - 12.7)).toBeLessThan(0.6)
    expect(zoneOf(walk[0].at[0], walk[0].at[2])).toBe('cold')
    expect(zoneOf(feet.at(-1)!.at[0], feet.at(-1)!.at[2])).toBe('boiler')
    expect(bench.z0 - feet.at(-1)!.at[2]).toBeLessThan(0.4)
    for (let i = 1; i < walk.length; i++) {
      const a = walk[i - 1],
        b = walk[i],
        d = Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2])
      expect(d).toBeGreaterThan(0.4)
      expect(d).toBeLessThan(1.9)
      expect((b.at[0] - a.at[0]) * a.up[0] + (b.at[2] - a.at[2]) * a.up[2]).toBeGreaterThan(0)
      if (d < 0.8) expect(b.mirrored).not.toBe(a.mirrored)
    }
  })
  it('counts in fives, and stopped in the middle', () => {
    const n = all.filter(q => q.what === 'chalk').length
    expect(n % 5).toBeGreaterThan(0)
    expect(n % 5).toBeLessThan(4)
  })
  it('has a picture for each kind, with nothing at the edge of its cell', () => {
    const a = atlas()
    for (const cell of new Set(every.map(q => q.cell))) {
      const x = (cell % 4) * 128,
        y = Math.floor(cell / 4) * 128
      let most = 0,
        sum = 0,
        sides = 0
      for (let j = 0; j < 128; j++)
        for (let i = 0; i < 128; i++) {
          const w = a[(y + j) * 512 + x + i]
          most = Math.max(most, w)
          sum += w
          if (i === 0 || i === 127) sides = Math.max(sides, w)
        }
      expect(most, `cell ${cell}`).toBeGreaterThan(150)
      expect(sum / 128 / 128, `cell ${cell}`).toBeGreaterThan(5)
      expect(sides, `cell ${cell}`).toBe(0)
    }
  })
  it('is one mesh, and darkens or brightens what is there', () => {
    const m = createTraces().mesh,
      f = m.geometry.getAttribute('factor')
    expect(m.geometry.index!.count).toBe(every.length * 6)
    for (let i = 0; i < f.count; i++)
      for (let c = 0; c < 3; c++) {
        expect(f.getComponent(i, c)).toBeGreaterThanOrEqual(0.08 - 1e-6)
        expect(f.getComponent(i, c)).toBeLessThanOrEqual(5.5)
      }
    for (const w of WINDOWS)
      if (w.id.startsWith('window-packing'))
        expect(all.filter(q => q.what === 'hand' && Math.abs(q.at[0] - w.at[0]) < 1.4 && q.at[2] < -16).length).toBe(4)
  })
  it('gets more of it with every tide, round the windows of all four rooms, and none before its time', () => {
    for (let i = 1; i < every.length; i++) expect(every[i].tide).toBeGreaterThanOrEqual(every[i - 1].tide)
    for (const z of ['packing', 'cold', 'boiler', 'slipway'])
      expect(
        late.filter(q => q.what === 'hand' && zoneOf(q.at[0] + q.out[0] * 0.3, q.at[2] + q.out[2] * 0.3) === z).length,
        z,
      ).toBeGreaterThan(12)
    const wAge = { value: 0 },
      t = createTraces(wAge),
      drawn = () => t.mesh.geometry.drawRange.count / 6
    expect(drawn()).toBe(all.length)
    for (let tide = 1; tide <= 10; tide++) {
      wAge.value = ageOf(tide)
      t.frame()
      expect(drawn(), `tide ${tide}`).toBe(every.filter(q => q.tide <= tide).length)
    }
    wAge.value = 0
    t.frame()
    expect(drawn()).toBe(all.length)
  })
})
