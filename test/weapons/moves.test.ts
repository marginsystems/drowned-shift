// The hands and what they move: nothing on a gun may move by itself while a hand is meant to do it.
import { describe, expect, it } from 'vitest'
import { MOVES, type Frame, type Now, type Offset } from '../../src/weapons/moves.ts'
import { GUNS } from '../../src/weapons/table.ts'

function at(id: string, now: Partial<Now>) {
  const parts = new Map<string, Offset>(), hidden = new Set<string>(), holds = new Map<string, number>(), open = new Map<string, number>()
  const frame: Frame = {
    gun: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 },
    part(name, ...by) { const p = parts.get(name) ?? [0, 0, 0, 0, 0, 0]; by.forEach((v, i) => { p[i] += v ?? 0 }); parts.set(name, p) },
    hide(name, on) { if (on) hidden.add(name); else hidden.delete(name) },
    swap(name, other, on) { this.hide(name, on); this.hide(other, !on) },
    hold(hand, grip, k) { holds.set(`${hand} ${grip}`, k) },
    open(hand, k) { open.set(hand, k) },
  }
  MOVES[id]({ stage: 'none', part: 0, empty: true, since: 9, mag: 0, interval: 0.8, cycle: 0.27, ...now }, frame)
  return { p: (name: string) => parts.get(name) ?? [0, 0, 0, 0, 0, 0], hidden, holds, open, gun: frame.gun }
}
const through = (f: (part: number) => void) => { for (let i = 0; i <= 100; i++) f(i / 100) }

describe('moves', () => {
  it('the pump waits for the hand after a reload, and goes all the way', () => {
    let far = 0
    // Shut, it is pulled once. Left open by the last round, it stands still until the hand is there to shut it.
    for (const empty of [false, true]) through(part => { const m = at('pump', { stage: 'close', part, mag: 6, empty }), z = m.p('pump')[2]; far = Math.max(far, z); if (empty ? z < 0.087 && z > 0.001 : z > 0.001) { const [x, y, hand] = m.p('left'); expect(Math.hypot(x, y, hand - z), `at ${part}`).toBeLessThan(0.02) } })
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
  it('the last round leaves the gun open, and what makes it ready shuts it', () => {
    const open = { sidearm: (m: ReturnType<typeof at>) => m.p('bolt')[2] / 0.034, carbine: (m: ReturnType<typeof at>) => m.p('bolt')[2] / 0.062, pump: (m: ReturnType<typeof at>) => m.p('pump')[2] / 0.088, lever: (m: ReturnType<typeof at>) => m.p('lever')[3] / 0.95 }
    for (const [id, how] of Object.entries(open)) {
      const one = id === 'pump' || id === 'lever', shut = one ? 'close' : 'rack'
      expect(how(at(id, { since: 2, mag: 3 })), id).toBe(0); expect(how(at(id, { since: 2 })), id).toBeCloseTo(1, 6)
      for (const stage of one ? ['open', 'each'] : ['out', 'in']) through(part => expect(how(at(id, { stage, part })), `${id} ${stage} ${part}`).toBeCloseTo(1, 6))
      expect(how(at(id, { stage: shut, part: 0.4, mag: 5 })), id).toBeGreaterThan(0.9); expect(how(at(id, { stage: shut, part: 0.8, mag: 5 })), id).toBeGreaterThan(0.03); expect(how(at(id, { stage: shut, part: 1, mag: 5 })), id).toBe(0)
      // With rounds left there is nothing to shut but what the hand has pulled itself.
      if (one) for (const stage of ['open', 'each']) through(part => expect(how(at(id, { stage, part, empty: false, mag: 2 }))).toBe(0)); else through(part => expect(how(at(id, { stage: 'end', part, empty: false, mag: 5 }))).toBe(0))
    }
  })
  it('nothing jumps in a reload, from empty or not', () => {
    for (const id in GUNS) for (const empty of [true, false]) {
      const r = GUNS[id].feel.reload, full = GUNS[id].stats.mag, left = empty ? 0 : full - 2, stages: [string, number, number][] = r.kind === 'single' ? [['open', r.open, left], ['each', r.each, left], ['each', r.each, left + 1], ['close', r.close, full]] : empty ? [['out', r.out, 0], ['in', r.in - r.out, 0], ...(r.rack ? [['rack', r.rack, full] as [string, number, number]] : []), ['end', r.end - r.in, full]] : [['out', r.out, left], ['in', r.in - r.out, left], ['end', r.end - r.in, full]]
      if (full === 1 && !empty) continue
      let was: ReturnType<typeof at> | null = null, clock = 3, before = ''
      for (const [stage, long, mag] of [...stages, ['none', 0.1, full] as [string, number, number]]) for (let t = 0; t <= long; t += 1 / 240) {
        const now = at(id, { stage, part: stage === 'none' ? 0 : t / long, empty, mag, since: clock += 1 / 240 })
        if (was) for (const name of ['left', 'right', 'mag', 'pump', 'lever', 'cover', 'barrel', 'round', 'shell', 'lid', 'next']) {
          if (now.hidden.has(name) || was.hidden.has(name)) continue
          const a = was.p(name), b = now.p(name), where = `${id}${empty ? ' empty' : ''} ${name}: ${before} to ${stage} ${(t / long).toFixed(2)}`
          // In a 240th of a second: 3 cm is 7 metres a second, and more than any hand here does.
          expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), where).toBeLessThan(0.03); expect(Math.hypot(a[3] - b[3], a[4] - b[4], a[5] - b[5]), where).toBeLessThan(0.2)
        }
        // How far a hand is on its way to what it takes. The way is 40 cm at most (fingers.test.ts), so 0.08 of it are the 3 cm from above.
        if (was) for (const k of new Set([...was.holds.keys(), ...now.holds.keys()])) expect(Math.abs((was.holds.get(k) ?? 0) - (now.holds.get(k) ?? 0)), `${id}${empty ? ' empty' : ''} ${k}: ${before} to ${stage} ${(t / long).toFixed(2)}`).toBeLessThan(0.08)
        if (was) for (const c of ['rx', 'ry', 'rz', 'x', 'y', 'z'] as const) expect(Math.abs(now.gun[c] - was.gun[c]), `${id}${empty ? ' empty' : ''} gun ${c}: ${before} to ${stage} ${(t / long).toFixed(2)}`).toBeLessThan(0.1)
        was = now; before = `${stage} ${(t / long).toFixed(2)}`
      }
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
  it('one hand takes one thing at a time, and lets go of everything in the end', () => {
    for (const id in GUNS) for (const empty of [true, false]) {
      for (const stage of ['out', 'in', 'rack', 'end', 'open', 'each', 'close']) through(part => { const m = at(id, { stage, part, empty, mag: empty ? 0 : 3 }); for (const hand of ['left', 'right']) expect([...m.holds].filter(([k]) => k.startsWith(hand)).reduce((s, [, v]) => s + v, 0), `${id} ${hand} ${stage} ${part}`).toBeLessThanOrEqual(1 + 1e-9) })
      const rest = at(id, { stage: 'none', mag: 3 }), done = at(id, { stage: GUNS[id].feel.reload.kind === 'single' ? 'close' : 'end', part: 1, mag: 3, empty })
      for (const m of [rest, done]) { expect([...m.holds.values()].every(v => v === 0), id).toBe(true); expect([...m.open.values()].every(v => v === 0), id).toBe(true) }
    }
  })
})
