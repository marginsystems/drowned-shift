import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createFog } from '../../src/fx/fog.ts'

describe('the fog of a fog tide', () => {
  const place = new THREE.Color(0.2, 0.22, 0.22),
    run = (
      f: ReturnType<typeof createFog>,
      seconds: number,
      special: 'fog' | 'rush' | null,
      phase: 'slack' | 'rising',
    ) => {
      for (let i = Math.round(seconds * 60); i--;) f.step(1 / 60, { special, phase })
    }
  /** The part of a thing that far away that the fog hides, while the scene is drawn. */
  const hides = (f: ReturnType<typeof createFog>, fog: THREE.FogExp2, metres: number) => {
    f.put(fog, place)
    const d = fog.density
    f.back(fog)
    return 1 - Math.exp(-d * d * metres * metres)
  }

  it('creeps in before the tide, closes with it, lifts after it', () => {
    const f = createFog(),
      fog = new THREE.FogExp2(0x070c10, 0.03)
    run(f, 20, null, 'slack')
    expect(f.level).toBe(0)
    run(f, 12, 'fog', 'slack')
    expect(f.level).toBeGreaterThan(0.2)
    expect(f.level).toBeLessThan(0.5)
    run(f, 6, 'fog', 'rising')
    expect(f.level).toBe(1)
    expect(hides(f, fog, 4)).toBeLessThan(0.25)
    expect(hides(f, fog, 8)).toBeGreaterThan(0.4)
    expect(hides(f, fog, 8)).toBeLessThan(0.7)
    expect(hides(f, fog, 16)).toBeGreaterThan(0.9)
    run(f, 11, null, 'slack')
    expect(f.level).toBe(0)
  })
  it("leaves the world's own value as it was, and does nothing without a fog tide", () => {
    const f = createFog(),
      fog = new THREE.FogExp2(0x070c10, 0.03),
      was = fog.color.clone()
    run(f, 10, 'rush', 'rising')
    f.put(fog, place)
    expect(fog.density).toBe(0.03)
    expect(fog.color.equals(was)).toBe(true)
    f.back(fog)
    run(f, 10, 'fog', 'rising')
    f.put(fog, place)
    expect(fog.density).toBeGreaterThan(0.09)
    expect(fog.color.g).toBeGreaterThan(was.g)
    f.back(fog)
    expect(fog.density).toBe(0.03)
    expect(fog.color.equals(was)).toBe(true)
    f.reset()
    f.put(fog, place)
    expect(fog.density).toBe(0.03)
    f.back(fog)
  })
})
