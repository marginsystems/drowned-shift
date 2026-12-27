import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Hit, World } from '../../src/contract.ts'
import { createDebris } from '../../src/fx/debris.ts'
import { createMarks } from '../../src/fx/marks.ts'
import { createPace, SCALES, weak, whole } from '../../src/fx/pace.ts'
import { createParticles, GRAIN } from '../../src/fx/particles.ts'

const floor = { ray: (o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null => d.y < 0 && o.y / -d.y <= max ? { point: o.clone().addScaledVector(d, o.y / -d.y), normal: new THREE.Vector3(0, 1, 0), distance: o.y / -d.y, surface: 'concrete' } : null } as unknown as World

describe('pools', () => {
  it('reuses the oldest particle and never grows', () => {
    const p = createParticles(new THREE.Texture(), 8, () => 3), data = p.mesh.geometry.getAttribute('i0') as THREE.InterleavedBufferAttribute, size = data.data.array.length
    for (let i = 0; i < 9; i++) p.add(i, 0, 0, 0, 0, 0, GRAIN, 0)
    expect(data.data.array.length).toBe(size); expect(p.next).toBe(1)
    expect([data.getX(0), data.getX(1), data.getX(7)]).toEqual([8, 1, 7]); expect(data.getW(0)).toBe(3)
    p.clear(); expect(p.next).toBe(0); expect(data.getX(1)).toBe(0)
  })
  it('does the same with marks', () => {
    const m = createMarks(new THREE.Texture(), 4, () => 0), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    for (let i = 0; i < 6; i++) m.add(at.setX(i), up, 0.1, 0, 0, 1, 1, 1, 0, 0)
    const data = m.mesh.geometry.getAttribute('i0') as THREE.InterleavedBufferAttribute
    expect([0, 1, 2, 3].map(i => data.getX(i))).toEqual([4, 5, 2, 3])
  })
})

describe('debris', () => {
  const room = { brass: 3, shell: 1, plank: 1, gib: 2, stone: 4, bone: 1 }
  it('falls, bounces, lies still on the floor and is gone in the end', () => {
    const d = createDebris(room), brass = d.group.getObjectByName('fx:brass') as THREE.InstancedMesh, m = new THREE.Matrix4()
    let landed = 0
    d.add('brass', 0, 1.4, 0, 1.5, 1, 0, 20, 1, 6, () => 0.3)
    for (let i = 0; i < 300; i++) { d.step(1 / 60, floor, () => { landed++ }); d.frame(1) }
    expect(landed).toBeGreaterThan(1); expect(d.awake).toBe(0)
    brass.getMatrixAt(0, m)
    expect(m.elements[13]).toBeGreaterThan(0); expect(m.elements[13]).toBeLessThan(0.03)
    for (let i = 0; i < 120; i++) { d.step(1 / 60, floor); d.frame(1) }
    brass.getMatrixAt(0, m)
    expect(m.elements[0]).toBe(0)
  })
  it('keeps to its room', () => {
    const d = createDebris(room)
    for (let i = 0; i < 50; i++) d.add('brass', i, 1, 0, 0, 0, 0, 0, 1, 9, () => 0.4)
    d.step(1 / 60, floor)
    expect(d.awake).toBe(3)
  })
})

describe('pace', () => {
  /** Runs frames through it. cost says how long one takes at that sharpness. */
  const play = (p: ReturnType<typeof createPace>, frames: number, cost: () => number) => { for (let i = 0; i < frames; i++) p.frame(cost()) }
  it('leaves a fast computer alone, and one with hitches too', () => {
    const p = createPace(false)
    let i = 0
    play(p, 3000, () => i++ % 15 ? 16.7 : 60)
    expect([p.scale, p.low]).toEqual([1, false])
  })
  it('gives up sharpness as far as it helps', () => {
    const p = createPace(false)
    play(p, 900, () => Math.max(16.7, 26 * p.scale ** 2))
    expect(p.scale).toBeLessThan(1); expect(p.low).toBe(false)
  })
  it('goes to low when the smallest picture is still too slow', () => {
    const p = createPace(false)
    play(p, 900, () => (p.low ? 0.4 : 1) * 70 * p.scale ** 2 + 3)
    expect(p.low).toBe(true)
  })
  it('comes back to high after a slow spell', () => {
    const p = createPace(false)
    play(p, 900, () => (p.low ? 0.4 : 1) * 70 * p.scale ** 2 + 3)
    expect(p.low).toBe(true)
    play(p, 20000, () => 16.7)
    expect([p.scale, p.low]).toEqual([1, false])
  })
  it('keeps the sharpness when the picture is not what is slow', () => {
    const p = createPace(false)
    play(p, 2000, () => 33.3)
    expect([p.scale, p.low]).toEqual([1, false])
  })
  it('tries again when things have been calm, and takes it back if that was too much', () => {
    const p = createPace(false)
    play(p, 400, () => Math.max(16.7, 26 * p.scale ** 2))
    const at = p.scale
    expect(at).toBe(SCALES[1])
    let ups = 0, last = p.scale
    play(p, 20000, () => { if (p.scale > last) ups++; last = p.scale; return Math.max(16.7, 26 * p.scale ** 2) })
    expect(ups).toBeGreaterThan(0); expect(ups).toBeLessThan(6) // less and less often
  })
  it('knows weak cards by name', () => {
    const gl = (name: string) => ({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => name }) as unknown as WebGLRenderingContext
    for (const n of ['ANGLE (Intel, Intel(R) UHD Graphics 620)', 'Google SwiftShader', 'Mali-G78', 'ANGLE (AMD, AMD Radeon(TM) Graphics)']) expect(weak(gl(n)), n).toBe(true)
    for (const n of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4060)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2)', 'AMD Radeon RX 7600', 'ANGLE (AMD, AMD Radeon(TM) RX 6800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel(R) Arc(TM) A750', 'who knows']) expect(weak(gl(n)), n).toBe(false)
  })
})

describe('how many', () => {
  it('is a whole number on both qualities, so that a loop that counts down ends', () => {
    // A head bleeds 1.5 times as much: 4.5 of them froze the game on high.
    for (const n of [0, 1, 3 * 1.5, 6 * 1.5, 11, 0.2]) for (const half of [false, true]) { const k = whole(n, half); expect(Number.isInteger(k)).toBe(true); expect(k).toBeGreaterThanOrEqual(0) }
    expect([whole(4.5, false), whole(4.5, true), whole(4, false), whole(4, true)]).toEqual([5, 3, 4, 2])
  })
})
