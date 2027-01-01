import type * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { FILM } from '../../src/fx/film.ts'
import { VEIL } from '../../src/fx/index.ts'
import { MOMENTS } from '../../src/fx/moments.ts'
import { at, room } from './room.ts'

describe('what answers an event', () => {
  it('begins anew each time quality is set to auto, also from high to high', async () => {
    const r = await room(),
      size = () => r.fx.ratio(1470, 800, 2)
    r.settings.quality = 'auto'
    const first = size()
    expect(first).toBeLessThan(2)
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    for (let i = 0; i < 40; i++) {
      r.fx.frame(0.04, 1)
      size()
    }
    expect(size()).toBeLessThan(first)
    r.settings.quality = 'high'
    expect(size()).toBe(2)
    r.settings.quality = 'auto'
    expect(size()).toBe(first)
  })

  it('changes nothing but the size of the picture in a slow run, neither the quality nor the samples', async () => {
    const r = await room(),
      seen = new Set<string>(),
      size = () => r.fx.ratio(1470, 800, 2)
    r.settings.quality = 'auto'
    let sizes = 0,
      last = size()
    r.bus.on('quality', () => {
      throw new Error('another quality in play')
    })
    r.fx.resize()
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    let seed = 3
    const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 4000; i++) {
      r.fx.frame(0.04 + dice() * 0.05, 1)
      const now = size()
      if (now !== last) {
        last = now
        sizes++
        r.fx.resize()
      }
      seen.add(`${r.quality()} ${r.fx.target.samples}`)
    }
    expect(sizes).toBeGreaterThan(0)
    expect(seen.size).toBe(1)
    expect(r.fx.target.samples).toBe(4)
    expect(r.fx.wish).toBe('low')
    r.settings.quality = 'high'
    expect(r.fx.wish).toBeNull()
  })

  it('lights them with the lamps of the world, which are there only after its own start', async () => {
    const r = await room(),
      far = { value: null }
    r.fx.frame(0, 1)
    expect(r.dust().defines.LAMPS).toBeUndefined()
    r.world.glows = { list: [], count: 8, glsl: '/* the lamps */', uniforms: { gFar: far } }
    const built = r.dust().version
    r.fx.frame(0, 1)
    r.fx.frame(0, 1)
    const m = r.dust()
    expect(m.defines.LAMPS).toBe(8)
    expect(m.vertexShader.split('/* the lamps */').length).toBe(2)
    expect(m.uniforms.gFar).toBe(far)
    expect(m.version).toBe(built + 1)
  })

  it('shows the last of a tide from outside, tells the others, and is back in the eyes with a press, a blow, the pause and a new run', async () => {
    const r = await room(),
      last = { kind: 'last', at: at(0, 1.5, -7), id: 4, safe: true } as const,
      frame = (press = false) => {
        r.fx.film(STEP, press)
        r.fx.frame(STEP, 1)
      }
    const begin = () => {
      r.settings.cinematic = true
      r.fx.reset()
      r.run(1)
      r.bus.emit('screen', { screen: 'play', from: 'menu' })
      r.bus.emit('moment', last)
      for (let i = 0; i < 40; i++) frame()
      expect(r.fx.shot).toMatchObject({ kind: 'last', seconds: FILM.seconds })
      expect(r.fx.timeScale).toBeCloseTo(MOMENTS.last.to)
    }
    begin()
    let n = 40,
      before = r.fx.timeScale
    while (r.fx.shot && n < 400) {
      frame()
      n++
      if (r.fx.shot) {
        expect(r.fx.timeScale).toBeGreaterThanOrEqual(before - 1e-9)
        before = r.fx.timeScale
      }
    }
    expect(n * STEP).toBeGreaterThan(2.5)
    expect(n * STEP).toBeLessThan(2.8)
    expect(before).toBeGreaterThan(0.95)
    expect(r.fx.timeScale).toBe(1)
    begin()
    frame(true)
    expect(r.fx.shot).toBeNull()
    expect(r.fx.timeScale).toBe(1)
    begin()
    r.bus.emit('player:hurt', { amount: 20, from: at(0, 0, 3), health: 60 } as never)
    expect(r.fx.shot).toBeNull()
    begin()
    r.bus.emit('screen', { screen: 'pause', from: 'play' })
    expect(r.fx.shot).toBeNull()
    begin()
    r.fx.reset()
    expect(r.fx.shot).toBeNull()
    expect(r.fx.timeScale).toBe(1)
  })

  it('clears the dust of the last shot away while the picture is with the one who falls, and only that', async () => {
    const r = await room(),
      veil = () => r.dust().uniforms.veil.value as THREE.Vector2,
      frame = () => {
        r.fx.film(STEP, false)
        r.fx.frame(STEP, 1)
      }
    r.settings.cinematic = true
    r.fx.reset()
    r.run(1)
    expect(veil().x).toBe(0)
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    r.bus.emit('moment', { kind: 'last', at: at(0, 1.5, -7), id: 4, safe: true })
    const killed = r.time()
    let was = 0,
      most = 0
    for (let i = 0; i < 300 && (i < 20 || r.fx.shot); i++) {
      frame()
      most = Math.max(most, veil().x - was)
      was = veil().x
    }
    expect(r.fx.shot).toBeNull()
    expect(was).toBeCloseTo(VEIL)
    expect(most, 'no jump').toBeLessThan(0.1)

    r.run(0.5)
    expect(veil().x).toBeCloseTo(VEIL)
    expect(veil().y).toBeGreaterThanOrEqual(killed)
    expect(veil().y).toBeLessThan(r.time() - 0.4)
    r.fx.reset()
    expect(veil().x).toBe(0)
  })

  it('moves what flies between two steps in slow motion', async () => {
    const r = await room()
    r.settings.cinematic = true
    r.bus.emit('screen', { screen: 'play', from: 'menu' })
    r.fx.reset()
    r.run(1)
    const steps = (n: number) => {
      const out: number[] = []
      for (let i = 0; i <= n; i++) {
        r.fx.frame(STEP, i / n)
        out.push(r.time())
      }
      return out
    }
    const still = steps(4)
    expect(new Set(still).size).toBe(1)
    r.bus.emit('moment', { kind: 'multi', at: at(0, 1, -5), safe: false })
    for (let i = 0; i < 12; i++) r.fx.frame(STEP, 0)
    const slow = steps(4)
    for (let i = 1; i < slow.length; i++) expect(slow[i] - slow[i - 1]).toBeCloseTo(STEP / 4)
  })
})

describe('a hit', () => {
  for (const quality of ['high', 'low'] as const)
    for (const gore of [true, false])
      it(`is answered on ${quality}, with blood ${gore ? 'on' : 'off'}`, async () => {
        const r = await room(quality, gore),
          point = at(0, 1.5, -3),
          dir = at(0, 0, -1)
        r.from(1)
        for (const part of ['head', 'torso', 'arm', 'leg'] as const)
          for (const gibbed of [true, false]) {
            r.bus.emit('zombie:hit', { id: 1, part, damage: 50, point, dir, weapon: 'lever', lethal: true })
            r.bus.emit('zombie:die', { id: 1, part, point, dir, weapon: 'lever', by: 'gun', gibbed })
          }
        expect(r.data.array[3]).toBe(1)
      })
})
