import * as THREE from 'three'
import { NET } from '../../src/weapons/drills/netmender.ts'
import type { Handled } from './handled.ts'
import { seen } from './picture.ts'
import { metal, grains, skin, lay, sunk, FINGER, type Skin, type Surface } from './surface.ts'
import { V } from './vector.ts'

interface Thing {
  node: THREE.Object3D
  name: string
  far: Surface
  at: Float32Array
}

interface Overlap {
  over: number
  mm: number
  what: string
  frames: number
  last: number
  say: string
}

interface Overlaps {
  look(this: void, g: Handled, time: number): Promise<void>
  worst: Map<string, Overlap>
}

export function overlaps(everyFrame = false): Overlaps {
  let things: Thing[] | null = null,
    frame = 0
  const hands: Partial<Record<'left' | 'right', Skin>> = {},
    worst = new Map<string, Overlap>(),
    p = V(),
    back = new THREE.Matrix4()
  const look = async (g: Handled, time: number) => {
    const now = frame++,
      rightKey = g.look.last.right
    if (
      !everyFrame &&
      now % 3 &&
      (rightKey.keys !== NET.right || rightKey.t < NET.right[0].t || rightKey.t > NET.right.at(-1)!.t)
    )
      return
    if (now % 30 === 0) await new Promise(r => setTimeout(r))

    g.ctx.scene.updateMatrixWorld(true)
    if (!seen(g)) return
    if (!things) {
      const nodes = new Set([...g.model.parts].filter(([n]) => n !== 'body').map(x => x[1].node))
      things = [
        [g.model.metal, 'body'] as const,
        ...[...g.model.parts]
          .filter(([n]) =>
            ['bolt', 'mag', 'pump', 'port', 'starboard', 'shell', 'lever', 'barrel', 'round', 'next', 'cover'].includes(
              n,
            ),
          )
          .map(([n, x]) => [x.node, n] as const),
      ].map(([node, name]) => ({ node, name, far: metal(node, nodes), at: grains(node, nodes) }))
      for (const side of ['left', 'right'] as const) hands[side] = skin(g.look.reach.arms[side].mesh)
    }
    const tell = (what: string, mm: number, joint: string, tip: number, rest: number) => {
      const over = mm - (FINGER.test(joint) ? tip : rest)
      if (over <= 0) return
      const was = worst.get(what),
        frames = (was?.frames ?? 0) + (was?.last === frame ? 0 : 1)
      if (was && over <= was.over) {
        was.frames = frames
        was.last = frame
      } else
        worst.set(what, {
          over,
          mm,
          what,
          frames,
          last: frame,
          say: `${what} ${mm.toFixed(1)} mm at ${time.toFixed(2)} t ${g.look.last.left.t.toFixed(2)}`,
        })
    }
    const { left, right } = hands as Record<'left' | 'right', Skin>
    lay(left)
    lay(right)
    for (const [side, s] of [
      ['left', left],
      ['right', right],
    ] as const)
      for (const o of things) {
        if (!o.node.visible) continue
        back.copy(o.node.matrixWorld).invert()
        for (let k = 0; k < s.i.length; k += 2)
          tell(
            `${side} ${s.name[k]} in ${o.name}`,
            -o.far(p.fromArray(s.at, k * 3).applyMatrix4(back)) * 1000,
            s.name[k],
            3,
            6,
          )
        for (let k = 0; k < o.at.length; k += 3) {
          const d = sunk(s, p.fromArray(o.at, k).applyMatrix4(o.node.matrixWorld))
          if (d.mm > 0) tell(`${o.name} in ${side} ${d.name}`, d.mm, d.name, 6, 8.5)
        }
      }
    for (const [a, one, b, other] of [
      ['left', left, 'right', right],
      ['right', right, 'left', left],
    ] as const)
      for (let k = 0; k < one.at.length; k += 6) {
        const d = sunk(other, p.fromArray(one.at, k))
        if (d.mm > 0) tell(`${a} ${one.name[k / 3]} in ${b} ${d.name}`, d.mm, one.name[k / 3], 6, 8.5)
      }
  }
  return { look, worst }
}
