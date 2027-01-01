import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { HAZE, THICK, createEye } from '../../src/world/eye.ts'
import { createLamps } from '../../src/world/lamps.ts'
import { ZONES } from '../../src/world/layout.ts'

const AT = {
  packing: [-10, 1.65, -8],
  cold: [-12, 1.65, 9],
  boiler: [8, 1.65, 14],
  slipway: [16, 1.65, -8],
  outside: [4, 3, -40],
} as const
type Place = keyof typeof AT
const PLACES = Object.keys(AT) as Place[]
function setup(from: Place = 'packing') {
  const camera = new THREE.PerspectiveCamera(),
    fog = new THREE.FogExp2(0x070c10, 0.012),
    eye = createEye(camera, fog),
    go = (x: number, y: number, z: number) => {
      camera.position.set(x, y, z)
      camera.updateMatrixWorld()
    }
  const to = (p: Place) => go(...(AT[p] as unknown as [number, number, number])),
    frame = (tide = 0) => eye.place(1 / 60, tide, eye.jumped(), false)
  to(from)
  frame()
  return { camera, fog, eye, go, to, frame }
}
const off = (fog: THREE.FogExp2, p: Place) =>
  Math.abs(fog.density - THICK[p]!) +
  (['r', 'g', 'b'] as const).reduce((n, k) => n + Math.abs(fog.color[k] - (HAZE[p] ?? HAZE.slipway!)[k]), 0)

describe('the eye', () => {
  it('finds the air of the place it is put in at once, from anywhere to anywhere', () => {
    for (const a of PLACES)
      for (const b of PLACES) {
        const s = setup(a)
        s.to(b)
        expect(s.eye.jumped()).toBe(a !== b)
        if (s.eye.jumped()) s.eye.place(0, 0, true, true)
        expect(s.eye.zone).toBe(b)
        expect(off(s.fog, b), `${a} to ${b}`).toBeLessThan(1e-6)
        expect(s.eye.jumped()).toBe(false)
        s.frame()
        expect(off(s.fog, b)).toBeLessThan(1e-6)
      }
  })
  it('gets used to the air of a room it walks or runs into, however slow the pictures come', () => {
    for (const step of [0.08, 0.5]) {
      // 5 m/s at 60 and at 10 pictures a second
      const s = setup('packing')
      let z = -1.5
      s.go(-17.2, 1.65, z)
      s.frame()
      let cuts = 0
      const at = s.fog.density
      while (z < 1.2 + step) {
        z += step
        s.go(-17.2, 1.65, z)
        if (s.eye.jumped()) cuts++
        s.frame()
      }
      expect(s.eye.zone).toBe('cold')
      expect(cuts).toBe(0)
      expect(s.fog.density).toBeLessThan(at + (THICK.cold! - at) * 0.2)
      for (let i = 0; i < 300; i++) s.frame()
      expect(off(s.fog, 'cold')).toBeLessThan(1e-4)
    }
  })
  it('leaves what fx has laid on top of the fog for a picture', () => {
    const s = setup('packing')
    s.to('slipway')
    s.fog.density = 0.14
    s.fog.color.setRGB(0.1, 0.12, 0.13) // the thick of a fog tide
    s.eye.place(0, 0, true, true)
    expect(s.fog.density).toBeCloseTo(0.14, 1)
    expect(s.fog.color.g).toBeCloseTo(0.12, 1)
    expect(s.eye.density).toBeCloseTo(THICK.slipway!, 6)
    s.frame()
    expect(off(s.fog, 'slipway')).toBeLessThan(1e-6)
  })
})

describe('the live lamps after a cut', () => {
  const run = (quality: 'high' | 'low') => {
    const camera = new THREE.PerspectiveCamera(),
      power = ZONES.map(() => new THREE.Vector3(1, 1, 1)),
      lamps = createLamps(
        { now: 0, quality, settings: {}, camera, bus: { on: () => () => {}, emit() {} } } as unknown as Ctx,
        power,
        {},
      )
    const spots = lamps.group.children.filter(o => (o as THREE.SpotLight).isSpotLight) as THREE.SpotLight[]
    return {
      spots,
      moon: lamps.group.children.find(o => (o as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight,
      go(p: Place, dt: number, cut: boolean) {
        camera.position.set(...(AT[p] as unknown as [number, number, number]))
        camera.updateMatrixWorld()
        lamps.frame(dt, p, cut)
      },
      now: () => spots.map(l => [l.intensity, ...l.position, ...l.target.position, l.color.r].map(v => +v.toFixed(4))),
    }
  }
  it('are those of the new place, at full strength and with a new shadow, in the very picture of the cut', () => {
    for (const quality of ['high', 'low'] as const)
      for (const a of PLACES)
        for (const b of PLACES)
          if (a !== b) {
            const s = run(quality),
              after = run(quality)
            for (let i = 0; i < 300; i++) {
              s.go(a, 1 / 60, false)
              after.go(b, 1 / 60, false)
            }
            const all = [...s.spots, s.moon].slice(0, quality === 'high' ? 3 : 1)
            for (const l of all) l.shadow.needsUpdate = false
            s.go(b, 0, true)
            const sorted = (l: number[][]) =>
              l
                .filter(v => v[0]! > 0)
                .map(v => v.join())
                .sort()
            expect(sorted(s.now()), `${quality}: ${a} to ${b}`).toEqual(sorted(after.now()))
            for (const l of all) {
              expect(l.shadow.needsUpdate).toBe(true)
              expect(new THREE.Vector3().setFromMatrixPosition(l.matrixWorld).distanceTo(l.position)).toBeLessThan(1e-4)
            }
          }
  })
})
