// What GLSL leaves open is right on one card and wrong on another, and no container has a card. So it is looked for in the text.
import { readdirSync, readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createStations } from '../../src/stations/index.ts'
import { createFake } from './fake.ts'

const folder = new URL('../../src/stations/', import.meta.url), files = readdirSync(folder).filter(f => f.endsWith('.ts')).map(f => ({ f, text: readFileSync(new URL(f, folder), 'utf8') }))

describe('the shaders of the stations', () => {
  it('have the edges of every smoothstep in order', () => {
    let seen = 0
    for (const { f, text } of files) for (const m of text.matchAll(/smoothstep\(\s*(-?\s*[\d.]+)\s*,\s*(-?\s*[\d.]+)\s*,/g)) { seen++; const [lo, hi] = [m[1], m[2]].map(s => Number(s.replace(/\s/g, ''))); expect(lo, `${f}: ${m[0]}`).toBeLessThan(hi) }
    expect(seen).toBeGreaterThan(30)
  })
  it('grow rime on the freezer door alone: no other decal has a kind that asks for grains', () => {
    const fake = createFake(), stations = createStations(fake.ctx); fake.ctx.stations = stations; stations.reset()
    const kinds = new Map<number, number>()
    fake.ctx.scene.traverse(o => {
      if (!(o instanceof THREE.BatchedMesh) || (o.material as THREE.Material).name !== 'stations:decal') return
      const kind = o.geometry.getAttribute('kind') as THREE.BufferAttribute; for (let i = 0; i < kind.count; i++) kinds.set(kind.getX(i), (kinds.get(kind.getX(i)) ?? 0) + 1)
    })
    const grains = [...kinds].filter(([k]) => k > 0.5 && k < 4.5)
    expect(kinds.get(0)).toBeGreaterThan(0); expect(grains).toHaveLength(1); expect(grains[0][1]).toBe(8)
  })
})
