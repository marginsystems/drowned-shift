import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { budgets, PARTS, sizes, tooLarge } from '../../tools/size.ts'

describe('the size of each part', () => {
  const allowed = budgets(readFileSync('docs/DESIGN.md', 'utf8'))
  it('has a row in the design for each part, and they add up to less than the limit', () => {
    const names = PARTS.map(([name]) => name)
    expect([...allowed.keys()].sort()).toEqual([...names, 'Together'].sort())
    expect(names.reduce((a, n) => a + allowed.get(n)!, 0)).toBeCloseTo(allowed.get('Together')!, 5)
    const onTop = ['Dock Cleaver', 'Recorded motion', 'Copies for phones'].reduce((a, n) => a + allowed.get(n)!, 0)
    expect(allowed.get('Together')! - onTop).toBeLessThan(60)
  })
  it('names a part that has grown over its share, and nothing that has none', () => {
    const rows = sizes(
      [
        ['stations/crane.bin', 2.2e6],
        ['weapons/cleaver.glb', 12e6],
        ['new/thing.bin', 9e6],
      ],
      allowed,
    )
    expect(tooLarge(rows)).toEqual(['Stations takes 2.2 MB in dist/. docs/DESIGN.md allows 2.1.'])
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
    )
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
