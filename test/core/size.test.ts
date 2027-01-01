import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { budgets, PARTS, sizes } from '../../tools/size.ts'

describe('the size of each part', () => {
  const allowed = budgets(readFileSync('docs/DESIGN.md', 'utf8')) as Map<string, number>
  it('has a row in the design for each part, and they add up to less than the limit', () => {
    const names = (PARTS as [string, RegExp][]).map(([name]) => name)
    expect([...allowed.keys()].sort()).toEqual([...names, 'Together'].sort())
    expect(names.reduce((a, n) => a + allowed.get(n)!, 0)).toBeCloseTo(allowed.get('Together')!, 5)
    expect(allowed.get('Together')).toBeLessThan(60)
  })
  it('counts each file once, and says what belongs to nobody', () => {
    const rows = sizes(
      [
        ['world/cannery.bin', 6e6],
        ['weapons/hands.glb', 1e6],
        ['weapons/arms.glb', 2e6],
        ['weapons/smg.glb', 1e6],
        ['weapons/knife.glb', 2e5],
        ['index.html', 1e3],
        ['new/thing.bin', 5e5],
      ],
      allowed,
    ) as [string, number, number | undefined][]
    const by = new Map(rows.map(([name, mb]) => [name, mb]))
    expect([
      by.get('World'),
      by.get('Hands'),
      by.get('Eight guns'),
      by.get('Knife and the rest of the weapons'),
      by.get('In no part'),
    ]).toEqual([6, 3, 1, 0.2, 0.5])
    expect(rows.at(-1)![0]).toBe('Together')
    expect(rows.at(-1)![1]).toBeCloseTo(10.701, 5)
  })
})
