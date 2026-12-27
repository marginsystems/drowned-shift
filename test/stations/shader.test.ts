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
  it('put the light level of a piece on its lamp and on what glows, and on no paint', () => {
    const fake = createFake(), { look } = Object.assign(createStations(fake.ctx)), all = { solid: look.own('x'), decal: (look.decal as unknown as { material: THREE.Material }).material }
    for (const [name, m] of Object.entries(all)) {
      const { vertexShader, fragmentShader } = THREE.ShaderLib.standard, shader = { vertexShader, fragmentShader, uniforms: {} }; m.onBeforeCompile(shader as never, null as never)
      // Three.js would multiply the paint by it. Its own line is gone, and with it the chunk that has it.
      expect(shader.vertexShader, name).not.toContain('#include <color_vertex>'); expect(shader.vertexShader, name).toContain('vec3 dim = vec3( 1. );'); expect(shader.vertexShader, name).toContain('dim = getBatchingColor('); expect(shader.vertexShader, name).toContain('vLampColor = lampColor * dim')
      expect(shader.vertexShader.indexOf('vec3 dim'), name).toBeLessThan(shader.vertexShader.indexOf('lampColor * dim'))
    }
  })
})
