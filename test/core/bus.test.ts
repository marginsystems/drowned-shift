import { expect, it } from 'vitest'
import { createBus } from '../../src/core/bus.ts'
it('delivers to everyone who listens, until they stop', () => {
  const bus = createBus(),
    got: number[] = []
  const off = bus.on('tide:start', e => got.push(e.tide))
  bus.emit('tide:start', { tide: 1, total: 10 })
  off()
  bus.emit('tide:start', { tide: 2, total: 14 })
  expect(got).toEqual([1])
})
