import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { createFeet } from '../../src/world/feet.ts'
import { SLIP, STAIRS, slipFloor } from '../../src/world/layout.ts'

describe('the dark under their feet', () => {
  const one = (x: number, z: number, state = 'chase', gait = 'walk', y = 0) => ({
    id: 1,
    position: new THREE.Vector3(x, y, z),
    yaw: 0.4,
    gait,
    state,
  })
  const under = (list: ReturnType<typeof one>[], eye = new THREE.Vector3(-11, 1.65, -1.2), fog = 0.012) => {
    const feet = createFeet({ zombies: { list } } as unknown as Ctx),
      g = feet.mesh.geometry as THREE.InstancedBufferGeometry
    feet.frame(eye, fog)
    const get = (n: string, i: number) =>
      new THREE.Vector4().fromBufferAttribute(g.getAttribute(n) as THREE.BufferAttribute, i)
    return {
      n: g.instanceCount,
      seen: feet.mesh.visible,
      place: (i: number) => get('place', i),
      form: (i: number) => get('form', i),
    }
  }
  it('is there for whoever stands in a room, and costs nothing when nobody does', () => {
    const a = under([one(-11, -5)])
    expect(a.n).toBe(1)
    expect(a.seen).toBe(true)
    expect(a.place(0).x).toBe(-11)
    expect(a.place(0).w).toBeGreaterThan(0.6)
    expect(under([]).seen).toBe(false)
  })
  it('is not there outside, at a window, for those who are gone, or on the stairs', () => {
    const s = STAIRS.boiler,
      t = STAIRS.slipway
    expect(
      under(
        [
          one(-11, -5, 'outside'),
          one(-11, -17, 'window'),
          one(-11, -5, 'gone'),
          one((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, 'chase', 'walk', 1.5),
          one((t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2, 'chase', 'walk', 1.5),
          one(-11, -30),
        ],
        new THREE.Vector3(5, 1.65, 5),
      ).n,
    ).toBe(0)
  })
  it('gets weaker with the way and in fog, is gone far away, and is weakest under those who fall', () => {
    const near = under([one(-11, -5)]).place(0).w,
      far = under([one(-11, -15)]).place(0).w,
      foggy = under([one(-11, -15)], undefined, 0.08).place(0).w
    expect(far).toBeLessThan(near)
    expect(foggy).toBeLessThan(far)
    expect(under([one(20, 16)]).n).toBe(0)
    expect(under([one(-11, -5, 'dying')]).place(0).w).toBeLessThan(near * 0.6)
  })
  it('goes over from one who stands to one who lies within the fall, and never jumps', () => {
    let die = (_: { id: number }) => {}
    const z = { ...one(-11, -5), id: 5 as number },
      ctx = {
        now: 10,
        zombies: { list: [z] },
        bus: {
          on: (_: string, f: typeof die) => {
            die = f
          },
        },
      },
      feet = createFeet(ctx as unknown as Ctx),
      g = feet.mesh.geometry as THREE.InstancedBufferGeometry,
      eye = new THREE.Vector3(-11, 1.65, -1.2)
    const now = () => {
        feet.frame(eye, 0.012)
        return [
          g.getAttribute('place').getW(0),
          g.getAttribute('form').getY(0),
          g.getAttribute('form').getZ(0),
        ] as const
      },
      up = now()
    die({ id: 5 })
    z.state = 'dying'
    expect(now()).toEqual(up)
    let was = up
    for (let i = 1; i <= 30; i++) {
      ctx.now = 10 + i / 60
      const is = now()
      expect(is[0]).toBeLessThanOrEqual(was[0])
      expect(was[0] - is[0]).toBeLessThan(0.03)
      expect(is[2]).toBeGreaterThanOrEqual(was[2])
      was = is
    }
    expect(was[0] / up[0]).toBeCloseTo(0.4 / 0.82, 4)
    expect(was[1]).toBeCloseTo(1.8, 5)
    expect(was[2]).toBeCloseTo(1.8, 5)
  })
  it('lies along the ramp of the slip and flat everywhere else', () => {
    const z = SLIP.top - 4,
      r = under([one(10, z, 'chase', 'walk', slipFloor(z)), one(-11, -5)], new THREE.Vector3(10, 1, -5))
    expect(r.form(0).w).toBeCloseTo((slipFloor(z + 1) - slipFloor(z - 1)) / 2, 5)
    expect(r.form(0).w).toBeGreaterThan(0.05)
    expect(r.form(1).w).toBe(0)
  })
  it('is as long as the step, in metres from edge to edge, and longest under those who crawl', () => {
    const p = (createFeet({} as Ctx).mesh.geometry as THREE.InstancedBufferGeometry).getAttribute('position')
    expect(
      Math.max(...Array.from({ length: 4 }, (_, i) => p.getZ(i))) -
        Math.min(...Array.from({ length: 4 }, (_, i) => p.getZ(i))),
    ).toBe(1)
    const long = (gait: string) => under([one(-11, -5, 'chase', gait)]).form(0).y
    expect(long('walk')).toBeCloseTo(1.24, 5)
    expect(long('run')).toBeCloseTo(1.56, 5)
    expect(long('crawl')).toBeGreaterThan(long('run'))
  })
  it('never needs more room than it has', () =>
    expect(under(Array.from({ length: 90 }, (_, i) => one(-20 + (i % 15), -14 + Math.floor(i / 15)))).n).toBe(40))
})
