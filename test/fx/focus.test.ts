import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { createFocus, FOCUS } from '../../src/fx/focus.ts'

const DT = 1 / 60
/** The eyes at 1.65 m, looking along -z, and bodies on the floor. */
function set(bodies: { id: number; at: [number, number, number] }[], aspect = 1.6) {
  const camera = new THREE.PerspectiveCamera(78, aspect, 0.03, 200)
  camera.position.y = 1.65
  const list = bodies.map(b => ({ id: b.id, position: new THREE.Vector3(...b.at) })),
    focus = createFocus({ camera, zombies: { list } } as unknown as Ctx)
  return {
    camera,
    list,
    focus,
    ask: (id?: number) =>
      focus.ask({ kind: 'multi', at: new THREE.Vector3(), safe: false, ...(id === undefined ? {} : { id }) }),
  }
}
/** Where a point is, in heights from the middle of the picture, worked out another way. */
const seen = (camera: THREE.PerspectiveCamera, x: number, y: number, z: number) => {
  const p = new THREE.Vector3(x, y, z).project(camera)
  return [(p.x * camera.aspect) / 2, p.y / 2] as const
}

describe('what the picture looks at in bullet time', () => {
  it('only pulls focus for a visible, safe last kill, in metres along the view axis', () => {
    const s = set([{ id: 7, at: [2, 0, -5] }])
    const last = { kind: 'last', at: new THREE.Vector3(), safe: true, id: 7 } as const
    s.ask(7)
    s.focus.frame(DT, 1)
    expect(s.focus.distance).toBe(0)
    s.focus.ask({ ...last, safe: false })
    s.focus.frame(DT, 1)
    expect(s.focus.distance).toBe(0)
    s.focus.ask(last)
    s.focus.frame(DT, 1)
    expect(s.focus.distance).toBeCloseTo(5)
    s.focus.frame(DT, 0)
    expect(s.focus.distance).toBe(0)
    s.list[0]!.position.x = 0.44 * 10 * Math.tan((39 * Math.PI) / 180) * s.camera.aspect
    s.focus.frame(DT, 1)
    expect(s.focus.visibility).toBeCloseTo(0.5)
    s.list[0]!.position.x = 12
    s.focus.frame(DT, 1)
    expect(s.focus.distance).toBe(0)
    s.camera.rotation.y = Math.PI
    s.focus.frame(DT, 1)
    expect(s.focus.distance).toBe(0)
    s.list.length = 0
    s.focus.frame(DT, 1)
    expect(s.focus.distance).toBe(0)
  })
  it('is the body that matters, wherever it is and whatever the shape of the picture', () => {
    for (const aspect of [1.6, 0.46])
      for (const at of [
        [0, 0, -4],
        [2, 0, -7],
        [-3, -0.6, -12],
      ] as [number, number, number][]) {
        const s = set(
          [
            { id: 3, at: [9, 0, -9] },
            { id: 7, at },
          ],
          aspect,
        )
        s.ask(7)
        s.focus.frame(DT, 1)
        const [x, y] = seen(s.camera, at[0], at[1] + FOCUS.middle, at[2]),
          { spot } = s.focus
        expect(spot.x).toBeCloseTo(x, 5)
        expect(spot.y).toBeCloseTo(y, 5)
        expect(spot.w).toBe(1)
        // From the feet to the head it is inside, when it is no closer than the largest circle.
        const [, foot] = seen(s.camera, at[0], at[1], at[2]),
          [, head] = seen(s.camera, at[0], at[1] + FOCUS.tall, at[2])
        expect(spot.y - spot.z).toBeLessThan(foot)
        expect(spot.y + spot.z).toBeGreaterThan(head)
        expect(spot.z).toBeGreaterThanOrEqual(FOCUS.least)
        expect(spot.z).toBeLessThanOrEqual(FOCUS.most)
      }
  })
  it('follows it when the eyes turn, and goes to the middle when it is behind them or gone', () => {
    const s = set([{ id: 7, at: [1, 0, -5] }])
    s.ask(7)
    s.focus.frame(DT, 1)
    const was = s.focus.spot.x
    s.camera.rotation.y = -0.15
    for (let i = 0; i < 12; i++) s.focus.frame(DT, 1)
    s.camera.updateMatrixWorld()
    expect(s.focus.spot.x).toBeCloseTo(seen(s.camera, 1, FOCUS.middle, -5)[0], 2)
    expect(s.focus.spot.x).toBeLessThan(was)
    s.camera.rotation.y = Math.PI
    for (let i = 0; i < Math.round(FOCUS.back / DT); i++) s.focus.frame(DT, 1)
    expect(Math.hypot(s.focus.spot.x, s.focus.spot.y)).toBeLessThan(0.02)
    s.camera.rotation.y = 0
    for (let i = 0; i < 30; i++) s.focus.frame(DT, 1)
    expect(s.focus.spot.x).toBeCloseTo(was, 3)
    s.list.length = 0
    for (let i = 0; i < 24; i++) s.focus.frame(DT, 1)
    expect(Math.abs(s.focus.spot.x)).toBeLessThan(0.02)
  })
  it('is the middle for a moment without anybody, and nothing outside a moment', () => {
    const s = set([{ id: 7, at: [1, 0, -5] }])
    s.ask()
    s.focus.frame(DT, 0.5)
    expect(s.focus.spot.toArray()).toEqual([0, 0, FOCUS.least, 0.5])
    s.focus.frame(DT, 0)
    expect(s.focus.spot.w).toBe(0)
  })
})
