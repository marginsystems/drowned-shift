import { describe, expect, it } from 'vitest'
import { STEP, type Surface, type WeaponId } from '../../../src/contract.ts'
import { CLOSE } from '../../../src/fx/events/bursts.ts'
import { at, room, type Room } from '../room.ts'

describe('what answers an event', () => {
  it('throws stones out of a wall and wood out of wood, and nothing with weight out of metal, and they stay for a while', async () => {
    const hit = (r: Room, surface: 'brick' | 'concrete' | 'wood' | 'metal', weapon: WeaponId, n: number) => {
      for (let i = 0; i < n; i++)
        r.bus.emit('weapon:impact', { point: at(0, 1.5, -3), normal: at(0, 0, 1), surface, weapon })
    }
    for (const [surface, bit] of [
      ['brick', 'stone'],
      ['concrete', 'stone'],
      ['wood', 'plank'],
      ['metal', ''],
    ] as const) {
      const r = await room()
      hit(r, surface, 'sidearm', 4)
      r.run(3)
      for (const name of ['stone', 'plank']) expect(r.lying(name) > 0, `${surface}: ${name}`).toBe(name === bit)
      expect(r.marks(), 'and a hole for each').toBe(4)
      r.run(26)
      expect(r.lying('stone') + r.lying('plank')).toBe(0)
    }
  })

  it('leaves room in the pool, for a fast gun held on a wall and for the pellets of a shell', async () => {
    const r = await room(),
      d = r.data,
      start = () => r.fx.reset(),
      hit = (weapon: WeaponId) =>
        r.bus.emit('weapon:impact', { point: at(0, 1.5, -3), normal: at(0, 0, 1), surface: 'brick', weapon })
    const alive = () => {
      const now = r.time()
      let n = 0
      for (let i = 0; i < d.count; i++) {
        const o = i * d.stride
        if (d.array[o + 7] > 0 && d.array[o + 3] + d.array[o + 7] > now) n++
      }
      return n
    }
    start()
    for (let i = 0; i < 60; i++) {
      hit('smg')
      r.run(1 / 15)
    }
    expect(alive(), 'of 1400').toBeLessThan(500)
    expect(alive()).toBeGreaterThan(100)
    start()
    for (let i = 0; i < 8; i++) hit('pump')
    r.fx.frame(STEP, 1)
    expect(alive()).toBeLessThan(140)
  })

  it('gives as much dust in the next game, however long the last one was', async () => {
    const r = await room(),
      d = r.data,
      cover = () => {
        let a = 0
        for (let i = 0; i < d.count; i++) if (d.array[i * d.stride + 7] > 0) a += d.array[i * d.stride + 11]
        return a
      }
    const game = (from: number) => {
      r.from(from)
      r.bus.emit('weapon:impact', { point: at(0, 1.5, -3), normal: at(0, 0, 1), surface: 'brick', weapon: 'smg' })
      return cover()
    }
    const first = game(0)
    expect(first).toBeGreaterThan(1)
    game(3600)
    expect(game(0)).toBeCloseTo(first)
  })

  it('holds back the bits and the sparks of a wall close to the eye, and leaves them as they are further away', async () => {
    const r = await room(),
      data = r.data

    const hits = (z: number, surface: Surface) => {
      let bits = 0,
        sparks = 0,
        size = 0,
        fast = 0
      for (let j = 0; j < 20; j++) {
        r.fx.reset()
        r.bus.emit('weapon:impact', { point: at(0, 1.65, -z), normal: at(0, 0, 1), surface, weapon: 'smg' })
        for (let i = 0; i < data.count; i++) {
          const o = i * data.stride,
            d = data.array
          if (!(d[o + 7] > 0)) continue
          if (d[o + 17] > 10) {
            bits++
            size = Math.max(size, d[o + 12])
            fast = Math.max(fast, d[o + 6])
          } else if (d[o + 18]) sparks++
        }
      }
      return { bits, sparks, size, fast }
    }
    for (const surface of ['brick', 'concrete'] as Surface[]) {
      const far = hits(6, surface),
        edge = hits(CLOSE.dust + 0.03, surface),
        near = hits(0.9, surface)
      expect(far.bits).toBe(180)
      expect(edge.bits).toBe(180)
      expect(far.sparks).toBe(40)
      expect(edge.size).toBeCloseTo(far.size)
      expect(near.bits).toBeLessThan(80)
      expect(near.bits).toBeGreaterThan(20)
      expect(near.size / far.size).toBeCloseTo(0.9 / CLOSE.dust, 1)
      expect(near.fast).toBeLessThan(far.fast * 0.45)
      expect(hits(0.4, surface).sparks).toBeLessThan(30)
    }
  })

  it('never fills the view with the dust of a wall, however close it is', async () => {
    const r = await room(),
      data = r.data

    const dust = (z: number, surface: Surface, calm: boolean) => {
      r.settings.fewerFlashes = calm
      let size = 0,
        way = 0,
        n = 0
      for (let j = 0; j < 20; j++) {
        r.fx.reset()
        r.bus.emit('weapon:impact', { point: at(0, 1.65, -z), normal: at(0, 0, 1), surface, weapon: 'sidearm' })
        for (let i = 0; i < data.count; i++) {
          const o = i * data.stride,
            d = data.array
          if (d[o + 7] > 0 && !d[o + 20] && d[o + 17] < 2) {
            n++
            size = Math.max(size, d[o + 13] / z)
            way = Math.max(way, d[o + 6] / d[o + 15] / z)
          }
        }
      }
      expect(n).toBeGreaterThan(100)
      return { size, way }
    }
    for (const surface of ['brick', 'concrete', 'wood'] as Surface[])
      for (const calm of [false, true]) {
        const far = dust(CLOSE.dust + 0.03, surface, calm)
        expect(far.size).toBeGreaterThan(0.1)
        expect(far.way).toBeLessThan(0.35)
        for (const z of [1.5, 0.8, 0.36, 0.2]) {
          const near = dust(z, surface, calm)
          expect(near.size, `${surface} ${z} m`).toBeLessThan(far.size * 1.12)
          expect(near.way, `${surface} ${z} m`).toBeLessThan(far.way * 1.25)
        }
      }
  })
})
