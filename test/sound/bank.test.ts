import { expect, it, vi } from 'vitest'

vi.mock('../../src/sound/bake.ts', () => ({
  order: () => [
    ['a', 0],
    ['broken', 0],
    ['a', 1],
    ['b', 0],
  ],
  bake: (name: string, i: number) => {
    if (name === 'broken') throw new Error('no such mode')
    return { name, i, rate: 48000, gain: 1, channels: [new Float32Array(8)] }
  },
}))

vi.stubGlobal(
  'AudioBuffer',
  class {
    copyToChannel() {}
  },
)

const { Bank } = await import('../../src/sound/bank.ts')

it('a sound that cannot be made is left out, and all the others are there', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}),
    bank = new Bank()
  await new Promise<void>(ready => bank.start(ready))
  expect(bank.done).toBe(true)
  expect(bank.get('a')).toHaveLength(2)
  expect(bank.get('b')).toHaveLength(1)
  expect(bank.get('broken')).toBeUndefined()
  expect(warn).toHaveBeenCalledOnce()
})

it('stops baking cleanly when disposed', () => {
  const bank = new Bank(),
    ready = vi.fn(),
    pending = new Promise<ArrayBuffer>(() => {})
  bank.start(ready, pending)
  bank.dispose()
  expect(bank.done).toBe(true)
  expect(ready).not.toHaveBeenCalled()
})
