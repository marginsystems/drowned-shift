import { type Mesh, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import type { Boards } from '../../src/stations/boards.ts'
import { createHands, swing } from '../../src/stations/hands.ts'
import { createLook } from '../../src/stations/materials.ts'
import { createFake } from './fake.ts'

it('hands the same hammer to a late arm rig and hides the fallback on that frame', () => {
  const { ctx } = createFake(),
    look = createLook(ctx)
  const work = { p: 0.42, point: new Vector3(0.3, 0, -1), hold: new Vector3(-0.2, 0, -1), normal: new Vector3(0, 0, 1) }
  let ready = false,
    weight = 0,
    frames = 0
  const boards: Boards = {
    work,
    grips: [],
    press(w) {
      weight = w
    },
    nailed: () => 0,
    gripOf: () => null,
    reset() {},
    step() {},
    frame() {},
  }
  const tools: Mesh[] = [],
    faces: Vector3[] = []
  ctx.weapons.boarding = (hammer, face) => {
    tools.push(hammer)
    faces.push(face)
    if (!ready) return null
    return (target, back) => {
      frames++
      expect(target).toBe(boards.work)
      expect(back).toBe(target ? swing(work.p) : 0)
      return target ? 0.9 : 0
    }
  }
  const hands = createHands(ctx, look, boards),
    fallback = look.root.getObjectByName('stations:hands')!
  hands.frame(STEP, STEP)
  expect(fallback.visible).toBe(true)
  ready = true
  hands.frame(2 * STEP, STEP)
  expect(fallback.visible).toBe(false)
  expect(weight).toBe(0.9)
  expect(hands.up).toBe(weight)
  const attempts = tools.length
  hands.reset()
  hands.frame(3 * STEP, STEP)
  expect(fallback.visible).toBe(false)
  boards.work = null
  hands.frame(4 * STEP, STEP)
  expect(weight).toBe(0)
  expect(frames).toBe(3)
  expect(tools).toHaveLength(attempts)
  expect(new Set(tools).size).toBe(1)
  expect(new Set(faces).size).toBe(1)
})
