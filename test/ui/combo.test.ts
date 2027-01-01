import { describe, expect, it } from 'vitest'
import { COMBO } from '../../src/ui/combo.ts'
import { at } from './fake.ts'
import { DT, gains, game } from './game.ts'

describe('a combo', () => {
  const combo = () => {
    const g = game()
    return {
      ...g,
      row: g.model.combo,
      kill: (count: number, seconds = 3) => g.bus.emit('combo', { count, at: at(), seconds }),
      end: (count: number) => g.bus.emit('combo', { count, at: at(), over: true }),
      pay: (amount: number) => g.bus.emit('scrip', { amount, total: 0, reason: 'combo' }),
    }
  }
  it('shows itself from three on, with what is left of the time', () => {
    const g = combo()
    g.kill(1)
    g.run(0.2)
    g.kill(2)
    g.run(0.2)
    expect(g.row.count).toBe(0)
    g.end(2)
    g.run(DT)
    expect(g.row.count).toBe(0)
    g.kill(3)
    g.run(0.75)
    expect(g.row.count).toBe(3)
    expect(g.row.left).toBeCloseTo(0.75, 2)
    g.kill(4, 2.6)
    g.run(DT)
    expect(g.row.count).toBe(4)
    expect(g.row.left).toBeGreaterThan(0.98)
    g.run(1.3)
    expect(g.row.left).toBeCloseTo(0.5, 1)
    const { left } = g.row
    for (let i = 0; i < 300; i++) g.model.update(DT)
    expect(g.row.left).toBe(left)
    expect(g.row.over).toBe(false)
  })
  it('stands for a moment with what it paid, whichever of the two is told first', () => {
    for (const first of ['end', 'pay'] as const) {
      const g = combo()
      for (let n = 1; n <= 7; n++) {
        g.kill(n)
        g.run(0.3)
      }
      if (first === 'end') {
        g.end(7)
        g.pay(50)
      } else {
        g.pay(50)
        g.end(7)
      }
      g.run(DT)
      expect([g.row.count, g.row.over, g.row.paid]).toEqual([7, true, 50])
      expect(gains(g.model)).toEqual([50])
      g.run(COMBO.life - 0.1)
      expect(g.row.count).toBe(7)
      g.run(0.2)
      expect(g.row.count).toBe(0)
      g.kill(3)
      g.run(DT)
      expect([g.row.count, g.row.over, g.row.paid]).toEqual([3, false, 0])
      g.end(3)
      g.run(DT)
      expect([g.row.over, g.row.paid]).toEqual([true, 0])
    }
  })
  it('gives its place to the next one only when that is worth showing', () => {
    const g = combo()
    g.kill(5)
    g.run(0.2)
    g.end(5)
    g.pay(30)
    g.run(0.2)
    g.kill(1)
    g.kill(2)
    g.run(DT)
    expect([g.row.count, g.row.over, g.row.paid]).toEqual([5, true, 30])
    g.kill(3)
    g.run(DT)
    expect([g.row.count, g.row.over, g.row.paid]).toEqual([3, false, 0])
  })
  it('ends by itself when nobody says so, waits behind a shot, and is not there in the next run', () => {
    const g = combo()
    g.kill(4, 2)
    g.run(2 + COMBO.late - 0.05)
    expect([g.row.left, g.row.over]).toEqual([0, false])
    g.run(0.1)
    expect(g.row.over).toBe(true)
    g.run(COMBO.life)
    expect(g.row.count).toBe(0)
    g.kill(6)
    g.end(6)
    g.fx.shot = { kind: 'last', seconds: 2.4, k: 0 }
    g.run(4)
    expect(g.row.count).toBe(6)
    g.fx.shot = null
    g.run(COMBO.life + 0.05)
    expect(g.row.count).toBe(0)
    g.kill(9)
    g.run(DT)
    g.bus.emit('run:start', { seed: 2 })
    g.run(DT)
    expect(g.row.count).toBe(0)
  })
  it('stands in the result', () => {
    const g = combo()
    g.bus.emit('run:over', { tide: 3, kills: 40, headshots: 9, scrip: 900, seconds: 47, combo: 14 })
    expect(g.model.result().combo).toBe(14)
  })
})
