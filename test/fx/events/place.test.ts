import { describe, expect, it } from 'vitest'
import { room } from '../room.ts'

describe('what answers an event', () => {
  it('lights smoke and dust by the room, half a second after the player has come in', async () => {
    const r = await room(),
      look = (zone: string) => {
        r.at.zone = zone
        r.run(0.5)
        const { r: red, g, b } = r.smoke
        return { bright: red * 0.27 + g * 0.6 + b * 0.13, warm: red / b }
      }
    const packing = look('packing'),
      boiler = look('boiler'),
      cold = look('cold')
    expect(boiler.bright).toBeLessThan(packing.bright * 0.6)
    expect(boiler.warm).toBeGreaterThan(2)
    expect(cold.warm).toBeLessThan(0.8)

    for (const l of [packing, boiler, cold]) expect(l.bright).toBeLessThan(0.1)
  })

  it('tells every puff of mist how high the floor is, or the floor cuts it in a straight line', async () => {
    const r = await room()
    r.at.zone = 'slipway'
    r.run(12)
    const data = r.data,
      floors: number[] = []
    for (let o = 0; o < data.array.length; o += data.stride) if (data.array[o + 7] > 8) floors.push(data.array[o + 19])
    expect(floors.length).toBeGreaterThan(3)
    expect(new Set(floors)).toEqual(new Set([0]))
  })
})
