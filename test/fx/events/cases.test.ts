import { describe, expect, it } from 'vitest'
import { at, room, shot } from '../room.ts'

describe('what answers an event', () => {
  it('throws a case out where the gun says, and none when it says nothing', async () => {
    const r = await room()
    r.bus.emit('weapon:fire', { weapon: 'lever', ...shot })
    r.run(0.5)
    expect(r.lying('brass')).toBe(0)
    r.bus.emit('weapon:cycle', { weapon: 'lever', eject: at(0.2, 1.5, -0.3) })
    r.run(0.05)
    expect(r.lying('brass')).toBe(1)
    r.bus.emit('weapon:fire', { weapon: 'smg', ...shot, eject: at(0.2, 1.5, -0.3) })
    r.run(0.05)
    expect(r.lying('brass')).toBe(2)
    r.bus.emit('weapon:cycle', { weapon: 'pump', eject: at(0.2, 1.5, -0.3) })
    r.run(0.05)
    expect(r.lying('shell')).toBe(1)
    r.fx.reset()
    r.run(0.05)
    expect(r.lying('brass')).toBe(0)
  })
})
