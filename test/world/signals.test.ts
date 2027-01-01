import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { createCollider } from '../../src/world/collide.ts'
import { SIGNALS, ZONES, zoneOf } from '../../src/world/layout.ts'
import { createNav } from '../../src/world/nav.ts'
import { CALM, PASS, REST, ROUND, TURN, beam, createSignals, signalUniforms } from '../../src/world/signals.ts'

const lamps = (fewerFlashes = false) => {
  const shared = signalUniforms(),
    signals = createSignals(
      { camera: new THREE.PerspectiveCamera(), settings: { fewerFlashes } } as unknown as Ctx,
      shared,
    )
  const tide = shared.wTideLamp!.value as THREE.Vector4,
    far = shared.wFar!.value as THREE.Vector3,
    at = shared.wLanternAt!.value as THREE.Vector3[]
  return {
    frame: signals.frame,
    tide,
    far,
    at,
    /** What a place in the packing hall gets of the tide lamp, as in wLive of shade.ts. */
    hall(x: number, z: number) {
      const dx = x - SIGNALS.tide.at[0],
        dz = z - SIGNALS.tide.at[2]
      return tide.w + tide.z * beam((dx * tide.x + dz * tide.y) / Math.hypot(dx, dz))
    },
  }
}

describe('the lamps that move', () => {
  it('stand the same at the same time, whatever was drawn before', () => {
    const a = lamps(),
      b = lamps()
    for (let t = 0; t < 30; t += 0.7) a.frame(t, 0.8, 0.3)
    a.frame(31.4, 0.6, 0.2)
    b.frame(31.4, 0.6, 0.2)
    expect(a.tide.toArray()).toEqual(b.tide.toArray())
    expect(a.far.toArray()).toEqual(b.far.toArray())
    expect(a.at.map(p => p.toArray())).toEqual(b.at.map(p => p.toArray()))
  })
  it('turn slowly: no place gets more than one swell of the tide lamp in a turn, and none within a tenth of a second', () => {
    const l = lamps()
    let swells = 0,
      before = 0,
      up = false,
      most = 0
    for (let t = 0; t < TURN * 5; t += 1 / 60) {
      l.frame(t, 1, 0)
      const now = l.hall(-8, -6)
      most = Math.max(most, Math.abs(now - before))
      if (t > 0 && now > 0.5 && !up) swells++
      up = now > 0.5
      before = now
    }
    expect(swells).toBeLessThanOrEqual(5)
    expect(swells).toBeGreaterThanOrEqual(4)
    expect(most * 6).toBeLessThan(0.6) // in a tenth of a second not even two thirds of the way
  })
  it('only glow in slack water, and with fewer flashes they never turn and no beam comes by', () => {
    const l = lamps(),
      calm = lamps(true)
    l.frame(3, 0, 0)
    expect(l.tide.z).toBe(0)
    expect(l.tide.w).toBe(REST)
    const seen = new Set<string>()
    for (let t = 0; t < 40; t += 0.25) {
      calm.frame(t, 1, 0)
      seen.add(calm.hall(-8, -6).toFixed(4))
      expect(calm.far.z).toBe(0)
    }
    expect(seen.size).toBe(1)
    expect(Number([...seen][0])).toBeGreaterThan(REST)
  })
  it('let the beam of the lighthouse by once in a round, and it takes its time', () => {
    const l = lamps()
    let on = 0,
      passes = 0,
      was = 0
    for (let t = 0; t < ROUND * 4; t += 1 / 60) {
      l.frame(t, 1, 0)
      if (l.far.z > 0) {
        on += 1 / 60
        if (!was) passes++
      }
      was = l.far.z
    }
    expect(passes).toBeGreaterThanOrEqual(4)
    expect(passes).toBeLessThanOrEqual(5)
    expect(on / (ROUND * 4)).toBeLessThan((PASS + 0.5) / ROUND)
  })
  it('are weaker and paler on the building with fewer flashes, and themselves again without', () => {
    // Measured with tools/flashes.ts --fewer at the shutter and on the quay, four guns: 12 % of a view at most with more than three flashes in a second, 6 % with red ones. 25 % is the limit.
    expect(CALM.tide).toBeLessThanOrEqual(0.26)
    expect(CALM.quay).toBeLessThanOrEqual(0.4)
    expect(CALM.grey).toBeGreaterThanOrEqual(0.5)
    const shared = signalUniforms(),
      settings = { fewerFlashes: true },
      signals = createSignals({ camera: new THREE.PerspectiveCamera(), settings } as unknown as Ctx, shared),
      pale = shared.wCalm!.value as THREE.Vector2,
      tide = shared.wTideLamp!.value as THREE.Vector4
    signals.frame(3, 1, 0)
    expect(pale.toArray()).toEqual([CALM.quay, CALM.grey])
    expect(tide.z).toBe(0)
    expect(tide.w).toBeCloseTo(CALM.tide)
    settings.fewerFlashes = false
    signals.frame(3, 1, 0)
    expect(pale.toArray()).toEqual([1, 0])
    expect(tide.z).toBe(1)
  })
  it('swing on their chains over the quay, and never far', () => {
    const l = lamps()
    for (let t = 0; t < 60; t += 0.1) {
      l.frame(t, 1, 1)
      for (const [i, s] of [SIGNALS.red, SIGNALS.green].entries())
        expect(l.at[i]!.distanceTo(new THREE.Vector3(...s.at))).toBeLessThan(0.8)
    }
  })
})

describe('what lies about', () => {
  it('is at least five different things within three metres of every place where somebody can stand', () => {
    // Not on the ramp of the slip, where the sea takes everything along, and not on the gantry.
    // [what, x0, x1, z0, z1], written by tools/world/build.py with the map
    const things = JSON.parse(readFileSync(new URL('../../tools/world/things.json', import.meta.url), 'utf8')) as [
      string,
      number,
      number,
      number,
      number,
    ][]
    const places = createNav(createCollider())
        .points()
        .filter(p => Math.abs(p.y) < 0.01),
      least = new Map<string, number>()
    expect(places.length).toBeGreaterThan(400)
    for (const p of places) {
      const zone = zoneOf(p.x, p.z),
        near = new Set<string>()
      if (!zone) continue
      for (const [what, x0, x1, z0, z1] of things)
        if (
          Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(z0 - p.z, 0, p.z - z1)) < 3 &&
          zoneOf((x0 + x1) / 2, (z0 + z1) / 2) === zone
        )
          near.add(what)
      least.set(zone, Math.min(least.get(zone) ?? Infinity, near.size))
    }
    expect([...least.keys()].sort()).toEqual(ZONES.map(z => z.id).sort())
    for (const [zone, n] of least) expect(n, zone).toBeGreaterThanOrEqual(5)
  })
})
