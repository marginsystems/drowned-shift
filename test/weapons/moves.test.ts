// The hands and what they move: nothing on a gun may move by itself while a hand is meant to do it.
import { describe, expect, it } from 'vitest'
import { MOVES, type Frame, type Now, type Offset } from '../../src/weapons/moves.ts'

function at(id: string, now: Partial<Now>) {
  const parts = new Map<string, Offset>(), hidden = new Set<string>()
  const frame: Frame = {
    gun: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 },
    part(name, ...by) { const p = parts.get(name) ?? [0, 0, 0, 0, 0, 0]; by.forEach((v, i) => { p[i] += v ?? 0 }); parts.set(name, p) },
    hide(name, on) { if (on) hidden.add(name); else hidden.delete(name) },
    swap(name, other, on) { this.hide(name, on); this.hide(other, !on) },
  }
  MOVES[id]({ stage: 'none', part: 0, empty: true, since: 9, mag: 0, interval: 0.8, cycle: 0.27, ...now }, frame)
  return { p: (name: string) => parts.get(name) ?? [0, 0, 0, 0, 0, 0], hidden, gun: frame.gun }
}
const through = (f: (part: number) => void) => { for (let i = 0; i <= 100; i++) f(i / 100) }

describe('moves', () => {
  it('the pump waits for the hand after a reload, and goes all the way', () => {
    let far = 0
    through(part => { const m = at('pump', { stage: 'close', part, mag: 6 }), z = m.p('pump')[2]; far = Math.max(far, z); if (z > 0.001) { const [x, y, hand] = m.p('left'); expect(Math.hypot(x, y, hand - z), `at ${part}`).toBeLessThan(0.02) } })
    expect(far).toBeCloseTo(0.088, 3)
  })
  it('a round is seen only between the fingers that carry it, and goes in further than they do', () => {
    for (const id of ['pump', 'lever']) {
      for (const stage of ['none', 'open', 'close']) through(part => { const m = at(id, { stage, part }); expect(m.hidden.has('shell')).toBe(true); expect(m.hidden.has('pinch')).toBe(true); expect(m.hidden.has('left')).toBe(false) })
      through(part => { const m = at(id, { stage: 'each', part }); expect(m.hidden.has('left')).toBe(true); expect(m.hidden.has('pinch')).toBe(false); if (m.hidden.has('shell')) return; const hand = m.p('pinch'), far = Math.hypot(...m.p('shell').map((v, i) => v - hand[i])); if (part <= 0.42) expect(far).toBe(0); if (part < 0.5) expect(far, `${id} at ${part}`).toBeLessThan(0.02) })
      // All of it is in before it is put away: it lies still at the end of its way for a while, whatever the thumb does.
      const end = at(id, { stage: 'each', part: 0.6 }), late = at(id, { stage: 'each', part: 0.73 }); expect(late.hidden.has('shell')).toBe(false); expect(late.p('shell')).toEqual(end.p('shell'))
    }
  })
  it('the two left hands change places at the far end of the way, out of the picture', () => {
    // How far below and left of the gate a hand has to be for that, was measured on screens from 4:3 to 32:9 with every second corner of both.
    for (const [id, far] of [['pump', 0.17], ['lever', 0.2]] as const) {
      const gate = at(id, { stage: 'each', part: 0.42 }), from = (name: string, stage: string, part: number, base: Offset) => Math.hypot(...at(id, { stage, part }).p(name).slice(0, 3).map((v, i) => v - base[i]))
      for (const part of [0, 1]) expect(from('pinch', 'each', part, gate.p('pinch')), `${id} ${part}`).toBeGreaterThan(far)
      for (const [stage, part] of [['open', 1], ['each', 0], ['each', 1], ['close', 0]] as const) expect(from('left', stage, part, gate.p('left')), `${id} ${stage} ${part}`).toBeGreaterThan(far)
    }
  })
  it('while the left hand is away for a magazine, the gun never stands still', () => {
    for (const id of ['sidearm', 'carbine', 'smg', 'lmg']) for (const [stage, from, to] of [['out', 0.85, 1], ['in', 0, 0.3]] as const) for (let part = from; part < to - 0.049; part += 0.05) {
      const a = at(id, { stage, part }).gun, b = at(id, { stage, part: part + 0.05 }).gun
      expect(Math.abs(a.rz - b.rz) + Math.abs(a.rx - b.rx) + Math.abs(a.ry - b.ry), `${id} ${stage} ${part.toFixed(2)}`).toBeGreaterThan(0.002)
    }
  })
  it('the new flare lies straight in the barrel and slides in along it', () => {
    through(part => { const [x, y, , turn] = at('flare', { stage: 'in', part }).p('shell'); expect(turn).toBe(0); if (part >= 0.5) { expect(x).toBeCloseTo(0, 9); expect(y).toBeCloseTo(0, 9) } })
    expect(at('flare', { stage: 'in', part: 1 }).p('shell')[2]).toBeCloseTo(0, 9)
  })
})
