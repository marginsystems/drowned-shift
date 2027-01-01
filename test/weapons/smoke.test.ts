// The curl of smoke over a hot muzzle: from the muzzle upwards, thicker after more shots, thin behind the sights, and gone after a while.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createSmoke } from '../../src/weapons/smoke.ts'
import { GUNS } from '../../src/weapons/table.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  eye = V(0, 1.65, 0),
  muzzle = V(0.15, 1.5, -0.8)
function room(fps = 60) {
  const s = createSmoke(),
    p = s.mesh.geometry.attributes.position,
    c = s.mesh.geometry.attributes.color
  const run = (seconds: number, aimed = 0, at: THREE.Vector3 | null = muzzle) => {
    for (let i = Math.round(seconds * fps); i--;) s.frame(1 / fps, at, eye, aimed)
  }
  const seen = () => {
    const list: { at: THREE.Vector3; alpha: number }[] = []
    for (let i = 0; i < p.count; i++)
      if (c.getW(i) > 0.004) list.push({ at: V(p.getX(i), p.getY(i), p.getZ(i)), alpha: c.getW(i) })
    return list
  }
  return { s, run, seen, thick: () => seen().reduce((sum, o) => sum + o.alpha, 0) }
}

describe('the smoke of a hot muzzle', () => {
  it('is not there before a shot, and never after one of the harpoon gun', () => {
    const r = room()
    r.run(1)
    expect(r.seen()).toEqual([])
    r.s.shot(GUNS.harpoon.feel.heat)
    r.run(0.3)
    expect(r.seen()).toEqual([])
  })
  for (const fps of [30, 60, 144])
    it(`rises from the muzzle and goes away, at ${fps} frames a second`, () => {
      const r = room(fps)
      for (let i = 0; i < 12; i++) {
        r.s.shot(GUNS.lmg.feel.heat)
        r.run(0.1)
      }
      r.run(0.5)
      const curl = r.seen()
      expect(curl.length).toBeGreaterThan(16)
      for (const o of curl) {
        expect(o.at.y).toBeGreaterThan(muzzle.y - 0.02)
        expect(o.at.distanceTo(muzzle)).toBeLessThan(0.55)
        expect(o.alpha).toBeLessThanOrEqual(0.5)
      }
      expect(Math.max(...curl.map(o => o.at.y)) - muzzle.y).toBeGreaterThan(0.2)
      expect(Math.min(...curl.map(o => o.at.distanceTo(muzzle)))).toBeLessThan(0.02)
      r.run(4)
      expect(r.seen()).toEqual([])
    })
  it('has no thread from its end to anywhere, not even the very first curl', () => {
    const r = room(),
      g = r.s.mesh.geometry,
      p = g.attributes.position!,
      c = g.attributes.color!,
      index = g.index!
    r.s.shot(GUNS.pump.feel.heat)
    for (let n = 0; n < 150; n++) {
      r.run(1 / 60)
      let long = 0
      for (let i = 0; i < index.count; i += 3) {
        const v = [0, 1, 2].map(k => index.getX(i + k))
        if (v.some(k => c.getW(k) > 0))
          for (const k of v) long = Math.max(long, V(p.getX(k), p.getY(k), p.getZ(k)).distanceTo(muzzle))
      }
      expect(long, `picture ${n}`).toBeLessThan(0.6)
    }
  })
  it('is thicker after a burst than after a shot, and thin when the eye is behind the sights', () => {
    const after = (shots: number, aimed: number) => {
      const r = room()
      for (let i = 0; i < shots; i++) {
        r.s.shot(GUNS.smg.feel.heat)
        r.run(1 / 14, aimed)
      }
      r.run(0.4, aimed)
      return r
    }
    expect(after(20, 0).thick()).toBeGreaterThan(after(1, 0).thick() * 2.5)
    expect(
      Math.max(
        ...after(34, 1)
          .seen()
          .map(o => o.alpha),
      ),
    ).toBeLessThan(0.16)
  })
  it('is torn off by a quick turn instead of being dragged through the picture, and makes nothing new', () => {
    const r = room(),
      place = r.s.mesh.geometry.attributes.position.array
    r.s.shot(1)
    r.run(0.5)
    r.run(0.3, 0, V(-3, 1.5, 0.5))
    const near = (a: THREE.Vector3) => r.seen().filter(o => o.at.distanceTo(a) < 0.5).length
    expect(near(muzzle)).toBeGreaterThan(0)
    expect(near(V(-3, 1.5, 0.5))).toBeGreaterThan(0)
    expect(r.seen().every(o => o.at.distanceTo(muzzle) < 0.5 || o.at.distanceTo(V(-3, 1.5, 0.5)) < 0.5)).toBe(true)
    expect(r.s.mesh.geometry.attributes.position.array).toBe(place)
    r.s.clear()
    expect(r.thick()).toBeGreaterThanOrEqual(0)
    r.run(0.1, 0, null)
    expect(
      new THREE.Box3()
        .setFromBufferAttribute(r.s.mesh.geometry.attributes.position as THREE.BufferAttribute)
        .getSize(V(0, 0, 0))
        .length(),
    ).toBe(0)
  })
})
