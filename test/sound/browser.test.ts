// The whole desk through an OfflineAudioContext in a real browser: this is what would reach the loudspeaker.
import { afterAll, beforeAll, expect, it } from 'vitest'
import { openDesk } from '../../tools/sound/browser.mjs'
import type { lab as Lab, Measured } from '../../dev/sound.ts'

declare const lab: typeof Lab
let desk: Awaited<ReturnType<typeof openDesk>>
beforeAll(async () => { desk = await openDesk() }, 60000); afterAll(async () => { await desk?.close() })
type Numbers = Omit<Measured, 'left' | 'right'>
const play = (name: string, o: { seconds?: number; muted?: boolean; rate?: number } = {}): Promise<Numbers> => desk.page.evaluate(async ([name, o]) => { const { left, right, ...m } = await lab.render(name as string, o as object); return m }, [name, o] as const)

it('24 of the drowned and full automatic fire stay under -1 dBTP', async () => { const m = await play('worst', { seconds: 12 }); expect(m.bad).toBe(0); expect(m.peak).toBeLessThan(-1); expect(m.loudest).toBeLessThan(-8); expect(m.played).toBeGreaterThan(1000); expect(m.voices).toBeLessThanOrEqual(44); expect(m.perFrame).toBeLessThan(1.5) }, 90000)
it('a card at 44100 sounds the same, rooms too', async () => { const [a, b] = [await play('gun.pump', { seconds: 3 }), await play('gun.pump', { seconds: 3, rate: 44100 })]; expect(b.bad).toBe(0); expect(b.peak).toBeLessThan(-1); expect(Math.abs(a.average - b.average)).toBeLessThan(1) }, 60000)
it('muted is silence', async () => { const m = await play('gun.lmg', { seconds: 1.5, muted: true }); expect(m.loudest).toBeLessThan(-100) }, 60000)
it('nothing went wrong in the page', () => { expect(desk.errors).toEqual([]) })
