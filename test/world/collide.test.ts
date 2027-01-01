import * as THREE from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { PROPS, SLIP } from '../../src/world/layout.ts'
import { RADIUS, TALL, dice, facing, openAll, stands, world } from './world.ts'

const inside = (q: (typeof PROPS)[number], p: THREE.Vector3) =>
  p.x > q.x0 &&
  p.x < q.x1 &&
  p.z > q.z0 &&
  p.z < q.z1 &&
  (q.look !== 'tank' || Math.hypot(p.x - (q.x0 + q.x1) / 2, p.z - (q.z0 + q.z1) / 2) < (q.x1 - q.x0) / 2)

beforeEach(() => world.reset())

describe('bodies', () => {
  it('never leaves the level in 10,000 random moves, walking, jumping, falling and thrown', () => {
    const rand = dice(1961),
      starts = stands().map(s => s.at),
      p = new THREE.Vector3(),
      d = new THREE.Vector3(),
      t0 = performance.now()
    let far = 0,
      moves = 0
    for (let run = 0; run < 100; run++) {
      if (run % 2) openAll()
      else world.reset()
      p.copy(starts[run % starts.length])
      let yaw = rand() * 6.28,
        up = 0,
        feet = true
      const speed = run % 5 === 4 ? 6 : 0.02 + rand() * 0.5
      const seen = p.clone()
      for (let i = 0; i < 100; i++) {
        if (rand() < 0.06) yaw = rand() * 6.28
        up = feet && rand() < 0.1 ? 0.09 : up - 0.0045
        d.set(-Math.sin(yaw) * speed, up, -Math.cos(yaw) * speed)
        const m = world.move(p, d, RADIUS, TALL)
        feet = !!m.ground
        if (feet) up = 0
        moves++
        const out =
          world.zoneAt(p) === null
            ? 'no zone'
            : p.y < -1.1
              ? 'too low'
              : p.y > 6
                ? 'too high'
                : p.x > SLIP.x0 && p.x < SLIP.x1 && p.z < SLIP.boom
                  ? 'past the chain'
                  : (PROPS.find(q => q.y1 - q.y0 > 0.5 && inside(q, p) && p.y < 3.1)?.look ?? '')
        if (out) throw new Error(`${out}: run ${run} step ${i} at ${p.toArray().join()}`)
        far = Math.max(far, p.distanceTo(seen))
      }
    }
    console.log(`move: ${((performance.now() - t0) / moves).toFixed(4)} ms each`)
    expect(moves).toBe(10000)
    expect(far).toBeGreaterThan(5)
  }, 30000)
  it('does not walk through a closed door, and does through an open one', () => {
    for (const door of world.doors)
      for (const open of [false, true]) {
        world.setDoor(door.id, open)
        const n = facing(door.yaw),
          p = door.position.clone().addScaledVector(n, 1.2)
        for (let i = 0; i < 60; i++) world.move(p, n.clone().multiplyScalar(-0.07).setY(-0.02), RADIUS, TALL)
        expect(p.clone().sub(door.position).dot(n) < 0, `${door.id} ${open}`).toBe(open)
        const shot = world.ray(
          door.position
            .clone()
            .addScaledVector(n, 1.2)
            .setY(door.position.y + 1.2),
          n.clone().negate(),
          2,
        )
        expect(shot === null, `${door.id} ${open}`).toBe(open)
      }
  })
  it('climbs both stairs and comes down again without leaving the ground', () => {
    openAll()
    const way = world.path(new THREE.Vector3(10.6, 0, 15), new THREE.Vector3(12, 0, 1.6)),
      p = way[0].clone(),
      d = new THREE.Vector3()
    let top = 0,
      air = 0
    for (const next of way) {
      for (let i = 0; i < 900 && Math.hypot(next.x - p.x, next.z - p.z) > 0.1; i++) {
        d.set(next.x - p.x, 0, next.z - p.z)
          .setLength(0.1)
          .setY(-0.005)
        if (!world.move(p, d, RADIUS, TALL).ground) air++
        top = Math.max(top, p.y)
      }
      expect(Math.hypot(next.x - p.x, next.z - p.z), `stopped short of ${next.toArray().join()}`).toBeLessThanOrEqual(
        0.1,
      )
    }
    expect(top).toBeCloseTo(3.2, 1)
    expect(p.y).toBeCloseTo(0, 2)
    expect(air).toBe(0)
  })
  it('slides along a wall instead of stopping', () => {
    const p = new THREE.Vector3(-21, 0, -8)
    for (let i = 0; i < 40; i++) world.move(p, new THREE.Vector3(-0.07, -0.01, -0.07), RADIUS, TALL)
    expect(p.z).toBeLessThan(-10.5)
    expect(p.x).toBeCloseTo(-22 + RADIUS, 1)
  })
  it('stands in water when the tide is in', () => {
    const p = new THREE.Vector3(10, 0, -8),
      still = new THREE.Vector3(0, -0.02, 0)
    p.y = -0.4
    for (let i = 0; i < 30; i++) world.move(p, still, RADIUS, TALL)
    expect(world.move(p, still, RADIUS, TALL).ground).toBe('concrete')
    world.setTide(1)
    for (let i = 0; i < 60 * 16; i++) world.step(1 / 60)
    expect(world.move(p, still, RADIUS, TALL).ground).toBe('water')
    expect(world.ray(new THREE.Vector3(10, 1, -8), new THREE.Vector3(0, -1, 0), 5)!.surface).toBe('water')
  })
})
