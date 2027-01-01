import { describe, expect, it } from 'vitest'
import { at, room } from '../room.ts'

describe('what answers an event', () => {
  it('lets water fly off the one that matters when time slows down, and not without moments', async () => {
    const r = await room(),
      moment = { kind: 'combo', at: at(0, 1.4, -6), dir: at(0, 0, -1), id: 4, safe: false } as const,
      data = r.data,
      born = () => {
        let n = 0
        for (let i = 0; i < data.count; i++) if (data.array[i * data.stride + 7] > 0) n++
        return n
      }
    const more = (set: Partial<typeof r.settings>) => {
      Object.assign(r.settings, set)
      r.fx.reset()
      r.run(0.1)
      const was = born()
      r.bus.emit('moment', moment)
      const first = born() - was
      r.bus.emit('moment', moment)
      expect(born() - was, 'one moment in 12 s').toBe(first)
      return first
    }
    const all = more({ cinematic: true, gore: true }),
      clean = more({ cinematic: true, gore: false })
    expect(clean).toBeGreaterThan(30)
    expect(all, 'the blood comes with the hit').toBe(clean)
    expect(more({ cinematic: false, gore: true })).toBe(0)
  })
})
