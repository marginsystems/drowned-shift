// The mouse at the start and in the pause: what the browser answers late must not pause the game or keep the cursor.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createInput } from '../../src/core/input.ts'

type Ask = { yes(): void; no(name?: string): void; raw: boolean }
let doc: EventTarget & { pointerLockElement: unknown; exitPointerLock(): void }, asks: Ask[], lost: number, promises: boolean
const tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve() }
const say = (name: string) => doc.dispatchEvent(new Event(name))

function setUp() {
  const page = new EventTarget(), canvas = {
    requestPointerLock(o?: { unadjustedMovement: boolean }) {
      let yes!: () => void, no!: (e: Error) => void
      const p = new Promise<void>((a, b) => { yes = a; no = b })
      asks.push({ raw: !!o, yes() { doc.pointerLockElement = canvas; say('pointerlockchange'); yes() }, no(name = 'SecurityError') { say('pointerlockerror'); no(Object.assign(new Error(name), { name })) } })
      if (promises) return p
      p.catch(() => {}); return undefined
    },
  }
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page))
  const input = createInput(canvas as unknown as HTMLElement, { sensitivity: 1 }, () => {}, () => { lost++ })
  input.active = true
  return input
}
beforeEach(() => {
  asks = []; lost = 0; promises = true; vi.useFakeTimers()
  doc = Object.assign(new EventTarget(), { pointerLockElement: null as unknown, exitPointerLock() { doc.pointerLockElement = null; say('pointerlockchange') } })
  vi.stubGlobal('document', doc)
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

it('asks once, however often one starts before the browser answers', async () => {
  const input = setUp(); input.lock(); input.lock(); input.lock()
  expect(asks.length).toBe(1); asks[0].yes(); await tick()
  expect(input.locked).toBe(true); expect(lost).toBe(0)
})
it('asks again without raw counts where they are not offered, and nobody else asks in between', async () => {
  const input = setUp(); input.lock(); asks[0].no('NotSupportedError'); await tick(); input.lock()
  expect(asks.map(a => a.raw)).toEqual([true, false]); asks[1].yes(); await tick(); expect(input.locked).toBe(true)
})
it('gives the cursor back when the game is paused before the browser says yes', async () => {
  const input = setUp(); input.lock(); input.active = false; input.unlock(); asks[0].yes(); await tick()
  expect(input.locked).toBe(false)
  input.active = true; input.lock(); asks[1].yes(); await tick(); expect(input.locked).toBe(true)
})
it('tells of a mouse that got away while playing', async () => {
  const input = setUp(); input.lock(); asks[0].yes(); await tick(); doc.exitPointerLock(); expect(lost).toBe(1)
})
it('tries again after a refusal, with and without promises', async () => {
  for (const p of [true, false]) {
    asks = []; promises = p; doc.pointerLockElement = null
    const input = setUp(); input.lock(); asks[0].no(); await tick(); vi.advanceTimersByTime(1400)
    expect(asks.length).toBe(2); asks[1].yes(); await tick(); expect(input.locked).toBe(true); input.dispose()
  }
})
