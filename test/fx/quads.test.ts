import type * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createQuads } from '../../src/fx/quads.ts'

describe('quads upload ranges', () => {
  it('coalesces contiguous writes, keeps wraparound to two ranges, bridges gaps, and collapses a third disjoint write', () => {
    const q = createQuads(8, 4),
      buf = (q.geometry.getAttribute('i0') as THREE.InterleavedBufferAttribute).data
    expect(q.geometry.instanceCount).toBe(0)

    q.changed(2)
    q.changed(3)
    expect(buf.updateRanges).toEqual([{ start: 8, count: 8 }])

    buf.clearUpdateRanges()
    q.changed(6)
    q.changed(7)
    q.changed(0)
    q.changed(1)
    expect(buf.updateRanges).toEqual([
      { start: 24, count: 8 },
      { start: 0, count: 8 },
    ])

    buf.clearUpdateRanges()
    q.changed(0)
    q.changed(2)
    expect(buf.updateRanges).toEqual([
      { start: 0, count: 4 },
      { start: 8, count: 4 },
    ])
    q.changed(1)
    expect(buf.updateRanges).toEqual([{ start: 0, count: 12 }])

    buf.clearUpdateRanges()
    q.changed(0)
    q.changed(3)
    q.changed(6)
    expect(buf.updateRanges).toEqual([{ start: 0, count: 32 }])

    buf.clearUpdateRanges()
    q.changed()
    q.changed(1)
    expect(buf.updateRanges).toEqual([{ start: 0, count: 32 }])
  })
})
