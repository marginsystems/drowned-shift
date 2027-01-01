import { describe, expect, it } from 'vitest'
import { assemble } from '../../src/weapons/assemble.ts'
import { blocks } from '../../src/weapons/blocks.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { GUNS } from '../../src/weapons/table.ts'

describe('in the hand', () => {
  it('moves the parts of a gun and never takes the gun itself for one of them', () => {
    for (const id of Object.keys(GUNS)) {
      const m = assemble(blocks(id), HOLDS[id])
      expect(m.parts.size, id).toBeGreaterThan(1)
      for (const [name, p] of m.parts) expect(p.node, `${id} ${name}`).not.toBe(m.root)
    }
  })
})
