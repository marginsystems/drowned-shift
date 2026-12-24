// The hands and what they move: nothing on a gun may move by itself while a hand is meant to do it.
import { describe, expect, it } from 'vitest'
import { MOVES, type Frame, type Now, type Offset } from '../../src/weapons/moves.ts'

function at(id: string, now: Partial<Now>) {
  const parts = new Map<string, Offset>(), hidden = new Set<string>()
  const frame: Frame = {
    gun: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 },
    part(name, ...by) { const p = parts.get(name) ?? [0, 0, 0, 0, 0, 0]; by.forEach((v, i) => { p[i] += v ?? 0 }); parts.set(name, p) },
    hide(name, on) { if (on) hidden.add(name); else hidden.delete(name) },
  }
  MOVES[id]({ stage: 'none', part: 0, empty: true, since: 9, mag: 0, interval: 0.8, cycle: 0.27, ...now }, frame)
  return { p: (name: string) => parts.get(name) ?? [0, 0, 0, 0, 0, 0], hidden }
}
const through = (f: (part: number) => void) => { for (let i = 0; i <= 100; i++) f(i / 100) }

describe('moves', () => {
  it('the pump waits for the hand after a reload, and goes all the way', () => {
    let far = 0
    through(part => { const m = at('pump', { stage: 'close', part, mag: 6 }), z = m.p('pump')[2]; far = Math.max(far, z); if (z > 0.001) { const [x, y, hand] = m.p('left'); expect(Math.hypot(x, y, hand - z), `at ${part}`).toBeLessThan(0.02) } })
    expect(far).toBeCloseTo(0.088, 3)
  })
  it('a round is seen only once the hand has it', () => {
    for (const id of ['pump', 'lever']) through(part => { const m = at(id, { stage: 'open', part }), end = at(id, { stage: 'open', part: 1 }); if (!m.hidden.has('shell')) m.p('left').forEach((v, i) => expect(Math.abs(v - end.p('left')[i]), `${id} at ${part}`).toBeLessThan(0.012)) })
  })
  it('the new flare lies straight in the barrel and slides in along it', () => {
    through(part => { const [x, y, , turn] = at('flare', { stage: 'in', part }).p('shell'); expect(turn).toBe(0); if (part >= 0.5) { expect(x).toBeCloseTo(0, 9); expect(y).toBeCloseTo(0, 9) } })
    expect(at('flare', { stage: 'in', part: 1 }).p('shell')[2]).toBeCloseTo(0, 9)
  })
})
