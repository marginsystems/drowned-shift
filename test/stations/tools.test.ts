import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { order, TOOLS } from '../../src/stations/tools.ts'
import { WALL } from '../../src/stations/wall.ts'
import { hall } from './hall.ts'

describe('the tools on a board', () => {
  it('fit between its edge, the tag and each other, below the weapon, and in front of the wood', () => {
    const nails = [-0.57, -0.415, -0.255, 0.255, 0.415, 0.57],
      slack = 0.02,
      sizes = Object.entries(TOOLS).map(([name, make]) => {
        const g = make().geometry()
        return { name, box: g.boundingBox! }
      })
    expect(sizes.length).toBe(7)
    for (const { name, box: b } of sizes) {
      const half = Math.max(-b.min.x, b.max.x)
      expect(b.min.z, name).toBeGreaterThan(-0.001)
      expect(0.57 + half + slack, `${name} at the edge`).toBeLessThan(WALL.w / 2)
      expect(0.255 - half - slack, `${name} at the tag`).toBeGreaterThan(0.14)
      expect(WALL.nails + b.min.y - slack, `${name} at the foot`).toBeGreaterThan(-WALL.h / 2)
      expect(WALL.nails + b.max.y + slack, `${name} at the weapon`).toBeLessThan(0)
      for (const o of sizes)
        if (o.name !== name)
          expect(half + Math.max(-o.box.min.x, o.box.max.x) + slack, `${name} beside ${o.name}`).toBeLessThan(
            nails[1] - nails[0] + slack,
          )
    }
  })
  it('hang in another order on every board, any two of them either way round', () => {
    const names = Object.keys(TOOLS),
      boards = Array.from({ length: 60 }, (_, i) => order(i * 1.37 - 20))
    for (const b of boards) expect([...b].sort()).toEqual([...names].sort())
    for (const a of names)
      for (const b of names)
        if (a !== b)
          expect(
            boards.some(x => x.indexOf(a) < x.indexOf(b)),
            `${a} before ${b}`,
          ).toBe(true)
    expect(new Set(boards.map(b => b.slice(0, 6).join())).size).toBeGreaterThan(50)
  })
  it('leave the weapon at the height where it always hung', () => {
    const { fake, run } = hall()
    run(STEP)
    let n = 0
    fake.ctx.scene.traverse(o => {
      if (o.name === 'hung') {
        n++
        expect(o.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(1.44)
      }
    })
    expect(n).toBe(fake.ctx.world.wallWeapons.length)
  })
})
