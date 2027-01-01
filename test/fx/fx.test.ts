import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Hit, World } from '../../src/contract.ts'
import { createDebris } from '../../src/fx/debris.ts'
import { createMarks } from '../../src/fx/marks.ts'
import { createPace, keen, manages, POINTS, SCALES, weak, whole } from '../../src/fx/pace.ts'
import { createParticles, GRAIN } from '../../src/fx/particles.ts'

const floor = {
  ray: (o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null =>
    d.y < 0 && o.y / -d.y <= max
      ? {
          point: o.clone().addScaledVector(d, o.y / -d.y),
          normal: new THREE.Vector3(0, 1, 0),
          distance: o.y / -d.y,
          surface: 'concrete',
        }
      : null,
} as unknown as World

describe('pools', () => {
  it('reuses the oldest particle and never grows', () => {
    const p = createParticles(new THREE.Texture(), 8, () => 3),
      data = p.mesh.geometry.getAttribute('i0') as THREE.InterleavedBufferAttribute,
      size = data.data.array.length
    for (let i = 0; i < 9; i++) p.add(i, 0, 0, 0, 0, 0, GRAIN, 0)
    expect(data.data.array.length).toBe(size)
    expect(p.next).toBe(1)
    expect([data.getX(0), data.getX(1), data.getX(7)]).toEqual([8, 1, 7])
    expect(data.getW(0)).toBe(3)
    p.clear()
    expect(p.next).toBe(0)
    expect(data.getX(1)).toBe(0)
  })
  it('does the same with marks', () => {
    const m = createMarks(new THREE.Texture(), 4, () => 0),
      at = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0)
    for (let i = 0; i < 6; i++) m.add(at.setX(i), up, 0.1, 0, 0, 1, 1, 1, 0, 0)
    const data = m.mesh.geometry.getAttribute('i0') as THREE.InterleavedBufferAttribute
    expect([0, 1, 2, 3].map(i => data.getX(i))).toEqual([4, 5, 2, 3])
  })
})

describe('debris', () => {
  const room = { brass: 3, shell: 1, plank: 1, gib: 2, stone: 4, bone: 1 }
  it('falls, bounces, lies still on the floor and is gone in the end', () => {
    const d = createDebris(room),
      brass = d.group.getObjectByName('fx:brass') as THREE.InstancedMesh,
      m = new THREE.Matrix4()
    let landed = 0
    d.add('brass', 0, 1.4, 0, 1.5, 1, 0, 20, 1, 6, () => 0.3)
    for (let i = 0; i < 300; i++) {
      d.step(1 / 60, floor, () => {
        landed++
      })
      d.frame(1)
    }
    expect(landed).toBeGreaterThan(1)
    expect(d.awake).toBe(0)
    brass.getMatrixAt(0, m)
    expect(m.elements[13]).toBeGreaterThan(0)
    expect(m.elements[13]).toBeLessThan(0.03)
    for (let i = 0; i < 120; i++) {
      d.step(1 / 60, floor)
      d.frame(1)
    }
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
  const play = (p: ReturnType<typeof createPace>, frames: number, cost: () => number) => {
    for (let i = 0; i < frames; i++) p.frame(cost())
  }
  it('leaves a fast computer alone, and one with hitches too', () => {
    const p = createPace(false)
    let i = 0
    play(p, 3000, () => (i++ % 15 ? 16.7 : 60))
    expect([p.scale, p.low]).toEqual([1, false])
  })
  it('gives up sharpness as far as it helps', () => {
    const p = createPace(false)
    play(p, 900, () => Math.max(16.7, 26 * p.scale ** 2))
    expect(p.scale).toBeLessThan(1)
    expect(p.low).toBe(false)
  })
  it('wants low when the smallest picture on high is still too slow, and stays on high until somebody sets it', () => {
    const p = createPace(false),
      cost = () => (p.low ? 0.4 : 1) * 90 * p.scale ** 2 + 3
    play(p, 900, cost)
    expect([p.low, p.wish]).toEqual([false, 'low'])
    play(p, 9000, () => 16.7)
    expect([p.low, p.wish]).toEqual([false, 'low']) // the end of a run is calm, and says nothing about the next
    p.fit(1000, 700, 2)
    expect(p.wish).toBe('low') // nor does another window
    p.set(true)
    expect([p.low, p.wish]).toEqual([true, null])
    play(p, 30000, () => 16.7)
    expect([p.scale, p.low, p.wish]).toEqual([1, true, null]) // high was too slow once, so nobody goes back
  })
  it('wants low also when every step helped but the last one', () => {
    const p = createPace(false)
    p.fit(1470, 800, 2)
    play(p, 2000, () => Math.max(33, (48 * p.scale) / 0.52))
    const at = p.ratio
    expect([p.low, p.wish]).toEqual([false, 'low'])
    play(p, 400, () => 33)
    expect(p.ratio).toBe(at)
  })
  it('wants low also when it gets slow later, and the size makes no difference', () => {
    const p = createPace(false)
    play(p, 900, () => 30)
    expect([p.scale, p.wish]).toEqual([1, null])
    play(p, 400, () => 45)
    expect(p.wish).toBe('low')
  })
  it('stays on high without a wish as long as the smallest picture runs well enough', () => {
    const p = createPace(false)
    play(p, 3000, () => 18 + 11 * p.scale ** 2)
    expect(p.wish).toBeNull()
  })
  it('wants high when a computer that was taken for a slow one has it easy on low', () => {
    const p = createPace(true)
    p.fit(1920, 1080, 1)
    expect(p.ratio).toBeLessThan(1)
    play(p, 12000, () => 16.7)
    expect([p.scale, p.low, p.wish]).toEqual([1, true, 'high'])
    p.set(false)
    expect([p.low, p.wish]).toEqual([false, null])
  })
  it('never changes the quality by itself, whatever a frame takes', () => {
    let seed = 5
    const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (const low of [false, true])
      for (const [least, most] of [
        [40, 90],
        [16, 200],
        [20, 24],
      ] as const) {
        const p = createPace(low)
        p.fit(1470, 800, 2)
        play(p, 6000, () => {
          expect(p.low).toBe(low)
          return least + dice() * (most - least)
        })
      }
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
    let ups = 0,
      last = p.scale
    play(p, 20000, () => {
      if (p.scale > last) ups++
      last = p.scale
      return Math.max(16.7, 26 * p.scale ** 2)
    })
    expect(ups).toBeGreaterThan(0)
    expect(ups).toBeLessThan(6) // less and less often
  })
  /** Points of the picture in a window of that size. */
  const points = (p: ReturnType<typeof createPace>, w: number, h: number) => w * h * p.ratio ** 2
  it('begins with as many points as the card manages, and never more than the screen has', () => {
    const p = createPace(false)
    p.fit(1470, 800, 2)
    expect(p.low).toBe(false)
    expect(points(p, 1470, 800)).toBeGreaterThan(1.1e6)
    expect(points(p, 1470, 800)).toBeLessThan(POINTS.usual * 1.11)
    const strong = createPace(false, 3.7e6)
    strong.fit(1920, 1080, 1)
    expect(strong.ratio).toBe(1)
    strong.fit(2560, 1440, 1)
    expect(strong.ratio).toBe(1)
    const small = createPace(false)
    small.fit(1280, 720, 1)
    expect(small.ratio).toBe(1)
  })
  it('keeps about as many points when the window changes, and starts nothing anew while it does not', () => {
    const p = createPace(false)
    p.fit(1470, 800, 2)
    const at = points(p, 1470, 800)
    p.fit(1470, 800, 2)
    expect(points(p, 1470, 800)).toBe(at)
    p.fit(2940, 1600, 2)
    expect(points(p, 2940, 1600)).toBeLessThan(POINTS.usual * 1.11)
    p.fit(800, 600, 1)
    expect(p.ratio).toBe(1)
  })
  it('is where it belongs within a second when frames are far too long', () => {
    const p = createPace(false, 3.7e6)
    p.fit(1470, 800, 2)
    let t = 0,
      last = p.ratio,
      turns = 0
    const cost = () => 9 + ((17 * points(p, 1470, 800)) / 1e6) * (p.low ? 0.5 : 1)
    while (t < 1500) {
      const ms = cost()
      t += ms
      p.frame(ms)
      if (p.ratio > last) turns++
      last = p.ratio
    }
    expect(cost()).toBeLessThan(21)
    expect(turns).toBe(0)
  })
  it('sees through a screen that only shows every sixtieth of a second', () => {
    const p = createPace(false)
    p.fit(1470, 800, 2)
    const at = p.ratio
    let owed = 0
    for (let i = 0; i < 60; i++) {
      owed += 23
      const n = Math.max(1, Math.floor(owed / 16.7))
      owed -= n * 16.7
      p.frame(n * 16.7)
    } // 23 ms of work
    expect(p.ratio).toBeLessThan(at)
  })
  it('does not fall to low because a run begins with a few long frames', () => {
    const p = createPace(false)
    p.fit(1470, 800, 2)
    for (let i = 0; i < 15; i++) p.frame(90)
    expect(p.low).toBe(false)
    for (let i = 0; i < 100; i++) p.frame(16.7)
    expect(p.low).toBe(false)
  })
  it('gets no sharper while nobody plays', () => {
    const p = createPace(false)
    p.fit(1470, 800, 2)
    const at = p.ratio
    for (let i = 0; i < 9000; i++) p.frame(16.7, false)
    expect(p.ratio).toBe(at)
    for (let i = 0; i < 1400; i++) p.frame(16.7)
    expect(p.ratio).toBe(at) // what was calm in the menu does not count
    for (let i = 0; i < 7600; i++) p.frame(16.7)
    expect(p.ratio).toBeGreaterThan(at)
  })
  it('sharpens a picture only when the screen has more points than it', () => {
    expect([keen(1), keen(1.5)]).toEqual([0, 0])
    expect(keen(0.75)).toBeCloseTo(0.35)
    expect(keen(0.3)).toBe(keen(0.5))
  })
  it('knows how much a card manages', () => {
    const gl = (name: string) =>
      ({
        getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }),
        getParameter: () => name,
      }) as unknown as WebGLRenderingContext
    for (const n of ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2)', 'who knows', 'NVIDIA GeForce GTX 1650'])
      expect(manages(gl(n)), n).toBe(POINTS.usual)
    for (const n of [
      'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060)',
      'ANGLE (AMD, AMD Radeon(TM) RX 6800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)',
      'Apple M3 Max',
    ])
      expect(manages(gl(n)), n).toBeGreaterThan(3e6)
  })
  it('knows weak cards by name', () => {
    const gl = (name: string) =>
      ({
        getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }),
        getParameter: () => name,
      }) as unknown as WebGLRenderingContext
    for (const n of [
      'ANGLE (Intel, Intel(R) UHD Graphics 620)',
      'Google SwiftShader',
      'Mali-G78',
      'ANGLE (AMD, AMD Radeon(TM) Graphics)',
    ])
      expect(weak(gl(n)), n).toBe(true)
    for (const n of [
      'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060)',
      'ANGLE (Apple, ANGLE Metal Renderer: Apple M2)',
      'AMD Radeon RX 7600',
      'ANGLE (AMD, AMD Radeon(TM) RX 6800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)',
      'Intel(R) Arc(TM) A750',
      'who knows',
    ])
      expect(weak(gl(n)), n).toBe(false)
  })
})

describe('how many', () => {
  it('is a whole number on both qualities, so that a loop that counts down ends', () => {
    // A head bleeds 1.5 times as much: 4.5 of them froze the game on high.
    for (const n of [0, 1, 3 * 1.5, 6 * 1.5, 11, 0.2])
      for (const half of [false, true]) {
        const k = whole(n, half)
        expect(Number.isInteger(k)).toBe(true)
        expect(k).toBeGreaterThanOrEqual(0)
      }
    expect([whole(4.5, false), whole(4.5, true), whole(4, false), whole(4, true)]).toEqual([5, 3, 4, 2])
  })
})
