import { Vector3 } from 'three'
import { expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { begin, Fall, fall, POINTS } from '../../src/zombies/fall.ts'
import { BONES } from '../../src/zombies/motion.ts'
import { P } from '../../src/zombies/points.ts'
import { makeLevel } from './level.ts'
import { files } from './stage.ts'

const { rig } = files(),
  body = rig.bodies[0],
  { world } = makeLevel()

function drop(mask: number) {
  const f = new Fall(),
    wp = body.rest.slice(),
    wq = new Float32Array(BONES * 4)
  for (let i = 0; i < BONES; i++) {
    wq[i * 4 + 3] = 1
    wp[i * 3 + 2] -= 3
  }
  const top = body.top.slice()
  top[2] -= 3
  f.detached = mask
  begin(
    f,
    body,
    1,
    wq,
    wp,
    wp,
    { x: 0, y: 0.6, z: -3, dx: 1, dy: 0, dz: 0, push: 2 },
    0,
    top,
    new Vector3(0, 0, -3),
    STEP,
  )
  f.high |= mask // the cut can happen while the leg is already in the air
  return { f, wp, wq }
}

it.each([P.calfL, P.calfR, P.footL, P.footR, P.toeL, P.toeR])(
  'motion from joint %i beyond a cut cannot brace or steer the fall',
  first => {
    const toe = first <= P.toeL ? P.toeL : P.toeR
    const mask = (1 << (toe + 1)) - (1 << first)
    const a = drop(mask),
      b = drop(mask)
    // Same body, same blow. Push only the hidden joints back and into the floor.
    for (let i: number = first; i <= toe; i++) {
      b.f.o[i * 3 + 1] += 3 * STEP
      b.f.o[i * 3 + 2] += 5 * STEP
    }
    let drift = 0,
      impacts = 0
    for (let frame = 0; frame < 90; frame++) {
      for (const { f, wp, wq } of [a, b]) {
        fall(f, rig, body, world, wq, wp, STEP)
        impacts |= f.fell
      }
      for (let i = 0; i < POINTS; i++)
        if (!(mask & (1 << i))) {
          for (let j = i * 3; j < i * 3 + 3; j++) drift = Math.max(drift, Math.abs(a.f.x[j] - b.f.x[j]))
        }
    }
    expect(drift).toBeLessThan(1e-6)
    expect(impacts & mask).toBe(0)
    expect(b.f.high & mask).toBe(0)
    expect(b.f.x[P.pelvis * 3 + 1]).toBeLessThan(body.rest[1] * 0.8)
    expect(b.wp.every(Number.isFinite) && b.wq.every(Number.isFinite)).toBe(true)
  },
)
