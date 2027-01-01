import { describe, expect, it } from 'vitest'
import { at, room } from '../room.ts'

describe('what answers an event', () => {
  it('lights the room with an explosion, burns the floor, and goes dark again', async () => {
    const r = await room(),
      lamps = r.lamps.length
    r.bus.emit('blast', { at: at(0, 0.6, -5), radius: 3.5, weapon: 'flare' })
    r.run(0.05)
    expect(Math.max(...r.lamps.map(l => l.intensity))).toBeGreaterThan(50)
    expect(r.marks()).toBeGreaterThan(0)
    r.run(2)
    expect(Math.max(...r.lamps.map(l => l.intensity))).toBeGreaterThan(2)
    r.run(3)
    expect(Math.max(...r.lamps.map(l => l.intensity))).toBeLessThan(0.01)
    expect(r.lamps.length).toBe(lamps)
  })
})
