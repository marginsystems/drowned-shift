import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx, ZombieView } from '../../src/contract.ts'
import { SLIP, STAIRS, slipFloor } from '../../src/world/layout.ts'
import { CELLS, SMEAR, SOAKED, atlas } from '../../src/world/traces.ts'
import { FULL, MOST, STEPS, createWet } from '../../src/world/wet.ts'

/** One room, whoever we put into it, and the marks they leave. yaw 0 looks to the sea, along -Z. */
function hall(...list: ZombieView[]) {
  const heard: ((e: { id: number; at: THREE.Vector3; gait: string }) => void)[] = [],
    ctx = {
      now: 0,
      zombies: { list },
      bus: {
        on: (name: string, f: never) => {
          if (name === 'zombie:step') heard.push(f)
        },
      },
    } as unknown as { now: number } & Ctx
  const wet = createWet(ctx, new THREE.Texture()),
    g = wet.mesh.geometry as THREE.InstancedBufferGeometry,
    place = g.getAttribute('place') as THREE.BufferAttribute,
    form = g.getAttribute('form') as THREE.BufferAttribute
  const marks = () =>
    Array.from({ length: MOST }, (_, i) => ({
      x: place.getX(i),
      y: place.getY(i),
      z: place.getZ(i),
      turn: place.getW(i),
      born: form.getX(i),
      long: form.getY(i),
      dry: form.getZ(i),
      cell: form.getW(i),
    })).filter(m => m.long > 0 && ctx.now < m.born + m.long)
  return {
    ctx,
    wet,
    marks,
    place,
    step: (id: number, x: number, y: number, z: number) => {
      for (const f of heard) f({ id, at: new THREE.Vector3(x, y, z), gait: 'walk' })
    },
  }
}
const one = (id: number, x: number, z: number, o: Partial<ZombieView> = {}): ZombieView => ({
  id,
  position: new THREE.Vector3(x, 0, z),
  yaw: 0,
  gait: 'walk',
  state: 'chase',
  health: 1,
  ...o,
})

describe('what the sea leaves behind them', () => {
  it('is a sole for each step, that points where they go and lies on the side of its foot', () => {
    const h = hall(one(7, -11, -8, { yaw: Math.PI })) // into the house, along +Z, so the left is +X
    h.step(7, -10.9, 0, -8)
    h.step(7, -11.1, 0, -7.5)
    const [l, r] = h.marks()
    expect(h.marks()).toHaveLength(2)
    for (const m of [l!, r!]) {
      expect(Math.cos(m.turn)).toBeGreaterThan(0.9)
      expect(SOAKED).toContain(Math.abs(m.cell))
      expect(m.dry).toBe(0)
    }
    expect(l!.x).toBeGreaterThan(-10.9)
    expect(r!.x).toBeLessThan(-11.1)
    expect(l!.cell).toBeLessThan(0)
    expect(r!.cell).toBeGreaterThan(0)
    expect(l!.z).toBeGreaterThan(-8)
    expect(Math.sin(l!.turn)).toBeGreaterThan(0)
    expect(Math.sin(r!.turn)).toBeLessThan(0) // the toes point outwards
  })
  it('is not there for a hand on the sill, outside, at a window, on a grating, under the high water, or twice for one foot', () => {
    const s = STAIRS.boiler,
      deep = SLIP.bottom + 1,
      h = hall(
        one(1, -11, -16.8),
        one(2, -11, -19, { state: 'outside' }),
        one(3, -11, -16, { state: 'window' }),
        one(4, (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2),
        one(5, 10, deep),
        one(6, -11, -8),
      )
    h.step(1, -11, 0.95, -16.9)
    h.step(2, -11, 0, -19)
    h.step(3, -11, 0, -16)
    h.step(4, (s.x0 + s.x1) / 2, 1.5, (s.z0 + s.z1) / 2)
    h.step(5, 10, slipFloor(deep), deep)
    h.step(99, -11, 0, -8)
    expect(h.marks()).toHaveLength(0)
    h.step(6, -11.1, 0, -8)
    h.step(6, -11.1, 0, -7.85)
    expect(h.marks()).toHaveLength(1)
    h.step(6, -10.9, 0, -7.9)
    expect(h.marks()).toHaveLength(2) // the other foot beside it
  })
  it('gets fainter with the steps and ends, for each of them alone, and the sea makes them wet again', () => {
    const z = one(1, 8, -4),
      h = hall(z, one(2, -11, -8)),
      walk = (n: number) => {
        for (let i = 0; i < n; i++) h.step(1, 8 + (i % 2) * 0.3, 0, -4 + i * 0.2)
      }
    walk(STEPS + 9)
    const m = h.marks()
    expect(m).toHaveLength(STEPS)
    expect(m[FULL]!.dry).toBe(0)
    expect(m[FULL + 1]!.dry).toBeGreaterThan(0)
    expect(m.at(-1)!.dry).toBeGreaterThan(m[FULL + 1]!.dry)
    expect(m.at(-1)!.dry).toBeLessThan(1)
    h.step(2, -11, 0, -8)
    expect(h.marks()).toHaveLength(STEPS + 1)
    h.step(1, 8, slipFloor(-14), -14)
    walk(1)
    expect(h.marks()).toHaveLength(STEPS + 2)
  })
  it('dries in 20 to 40 seconds, not all at once, and then costs nothing', () => {
    const h = hall(one(1, -11, -8))
    for (let i = 0; i < 12; i++) h.step(1, -11, 0, -8 + i * 0.4)
    h.wet.frame(0, 0.012)
    expect(h.wet.mesh.visible).toBe(true)
    const long = h.marks().map(m => m.long)
    expect(Math.min(...long)).toBeGreaterThanOrEqual(20)
    expect(Math.max(...long)).toBeLessThanOrEqual(40)
    expect(new Set(long).size).toBeGreaterThan(6)
    h.ctx.now = 19
    h.wet.frame(19, 0.012)
    expect(h.marks()).toHaveLength(12)
    h.ctx.now = 41
    h.wet.frame(41, 0.012)
    expect(h.marks()).toHaveLength(0)
    expect(h.wet.mesh.visible).toBe(false)
  })
  it('is a smear along the way of one who crawls, and does not grow while that one waits', () => {
    const z = one(3, -11, -8, { gait: 'crawl', yaw: Math.PI }),
      h = hall(z, one(4, -11, -20, { gait: 'crawl', state: 'outside' }), one(5, -12, -8))
    h.wet.step()
    h.wet.step()
    expect(h.marks()).toHaveLength(1)
    for (let i = 0; i < 100; i++) {
      z.position.x += 0.01
      z.position.z += 0.01
      h.wet.step()
    }
    const m = h.marks()
    expect(m).toHaveLength(4)
    expect(m.every(q => Math.abs(q.cell) === SMEAR)).toBe(true)
    expect(m[1]!.turn).toBeCloseTo(Math.PI / 4, 4)
  })
  it('sends the marks to the graphics card only when there is a new one, never needs more room than it has, and starts dry again', () => {
    const list = Array.from({ length: 40 }, (_, i) => one(i, -11, -8)),
      h = hall(...list)
    h.wet.frame(0, 0)
    const v = h.place.version
    for (let n = 0; n < STEPS; n++) for (const z of list) h.step(z.id, -11 + z.id * 0.05, 0, -14 + n * 0.3)
    expect(h.marks()).toHaveLength(MOST)
    h.wet.frame(0, 0)
    h.wet.frame(0, 0)
    h.wet.frame(0, 0)
    expect(h.place.version).toBe(v + 1)
    h.wet.reset()
    expect(h.marks()).toHaveLength(0)
    expect(h.wet.mesh.visible).toBe(false)
    h.step(1, -11, 0, -8)
    expect(h.marks()).toHaveLength(1)
    expect(h.marks()[0]!.dry).toBe(0)
  })
  it('has a full shape for a wet sole, with drops around it, that is deepest in the middle', () => {
    const a = atlas(),
      size = Math.sqrt(a.length),
      cell = size / CELLS,
      at = (c: number, x: number, y: number) =>
        a[(Math.floor(c / CELLS) * cell + Math.floor(y * cell)) * size + (c % CELLS) * cell + Math.floor(x * cell)]!
    for (const c of SOAKED) {
      expect(at(c, 0.49, 0.6)).toBeGreaterThan(120)
      expect(at(c, 0.51, 0.33)).toBeGreaterThan(90)
      expect(at(c, 0.02, 0.5)).toBe(0)
      let n = 0
      for (let i = 0; i < cell * cell; i++) if (at(c, (i % cell) / cell, Math.floor(i / cell) / cell) > 60) n++
      expect(n / cell / cell).toBeGreaterThan(0.04)
      expect(n / cell / cell).toBeLessThan(0.2)
    }
  })
})
