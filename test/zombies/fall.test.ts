import * as THREE from 'three'
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { B, BONES } from '../../src/zombies/bones.ts'
import { begin, fall } from '../../src/zombies/fall.ts'
import { Fall, POINTS } from '../../src/zombies/fall/body.ts'
import { P } from '../../src/zombies/points.ts'
import { hunter, shoot } from './hunter.ts'
import { makeLevel, type Box } from './level.ts'
import { captured, files, mulberry, stage } from './stage.ts'

const LEVEL: Box[] = makeLevel().boxes

const inWall = (x: number, y: number, z: number) =>
  LEVEL.some(
    b =>
      b.kind !== 'floor' &&
      x > b.x0 + 0.02 &&
      x < b.x1 - 0.02 &&
      y > b.y0 + 0.02 &&
      y < b.y1 - 0.02 &&
      z > b.z0 + 0.02 &&
      z < b.z1 - 0.02,
  )

const LIMBS = [B.armL, B.foreL, B.armR, B.foreR, B.thighL, B.calfL, B.thighR, B.calfR]

const CHAINS = [
  [B.armL, B.foreL],
  [B.foreL, B.handL],
  [B.armR, B.foreR],
  [B.foreR, B.handR],
  [B.thighL, B.calfL],
  [B.calfL, B.footL],
  [B.thighR, B.calfR],
  [B.calfR, B.footR],
]

describe('falls', () => {
  it.each([
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ])('goes away from a hard shot from %i, %i, keeps its bones and lies still', (x, w) => {
    const { s, z } = hunter(),
      from = new THREE.Vector3(x, 0, w),
      start = [z.wp[B.spine3 * 3], z.wp[B.spine3 * 3 + 2]],
      rest = files().rig.bodies[z.body].rest
    shoot(s, z, B.spine3, from, 1000, 6)
    let worst = 0,
      walls = 0
    s.run(4, () => {
      for (const [a, b] of CHAINS) {
        const d = Math.hypot(
            z.wp[a * 3] - z.wp[b * 3],
            z.wp[a * 3 + 1] - z.wp[b * 3 + 1],
            z.wp[a * 3 + 2] - z.wp[b * 3 + 2],
          ),
          l =
            Math.hypot(
              rest[a * 3] - rest[b * 3],
              rest[a * 3 + 1] - rest[b * 3 + 1],
              rest[a * 3 + 2] - rest[b * 3 + 2],
            ) * z.size
        worst = Math.max(worst, Math.abs(d / l - 1))
      }
      for (let b = 0; b < 23; b++) if (inWall(z.wp[b * 3], z.wp[b * 3 + 1], z.wp[b * 3 + 2])) walls++
    })
    const gone = (z.wp[B.spine3 * 3] - start[0]) * -x + (z.wp[B.spine3 * 3 + 2] - start[1]) * -w
    expect(gone).toBeGreaterThan(0.25)
    expect(worst).toBeLessThan(0.06)
    expect(walls / (240 * 23)).toBeLessThan(0.002)
    expect(z.wp[B.spine3 * 3 + 1]).toBeLessThan(0.45)
    expect(z.wp[B.head * 3 + 1]).toBeLessThan(0.45)
    const before = z.wp.slice()
    s.run(0.5)
    let moved = 0
    for (let i = 0; i < before.length; i++) moved = Math.max(moved, Math.abs(before[i] - z.wp[i]))
    expect(moved).toBeLessThan(0.01)
  })
  it('forty in all corners: no joint in a wall, none under the floor', () => {
    const s = stage({ seed: 5, walk: true, boards: 0 }),
      rnd = mulberry(9),
      wins = s.world.windows
    let dead = 0,
      inside = 0,
      under = 0,
      seen = 0
    for (let i = 0; i < 60 * 150 && dead < 40; i++) {
      if (s.sim.alive < 14 && i % 40 === 0) s.spawn(wins[(i / 40) % wins.length].id, 'run')
      s.step()
      if (i % 90 === 0) {
        const z = s.sim.list.find(a => a.state === 'chase' || a.state === 'attack')
        if (z) {
          const a = rnd() * 6.283,
            h = {
              id: z.id,
              part: 'torso' as const,
              point: new THREE.Vector3(z.wp[9], z.wp[10], z.wp[11]),
              normal: new THREE.Vector3(0, 1, 0),
              distance: 1,
            }
          s.sim.damage(h, 1000, {
            weapon: 'x',
            dir: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
            push: 2 + rnd() * 7,
            by: 'gun',
          })
          dead++
        }
      }
      for (const z of s.sim.list)
        if (z.state === 'dying')
          for (let b = 0; b < 23; b++) {
            seen++
            const y = z.wp[b * 3 + 1]
            if (inWall(z.wp[b * 3], y, z.wp[b * 3 + 2])) inside++
            if (y < -0.06 && z.position.y > -0.1) under++
          }
    }
    expect(dead).toBe(40)
    expect(inside / seen).toBeLessThan(0.004)
    expect(under / seen).toBeLessThan(0.002)
  })
  it.each(captured ? [false, true] : [false])(
    'a hard blow that does not kill throws it down, and it gets up and hunts on (captured: %s)',
    own => {
      for (const from of [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)]) {
        const { s, z } = hunter({ captured: own })
        shoot(s, z, B.spine3, from, 30, 8)
        s.run(0.9)
        expect(z.state).toBe('stagger')
        expect(z.wp[B.spine3 * 3 + 1]).toBeLessThan(0.6)
        let jump = 0
        const last = z.wp.slice()
        s.run(9, () => {
          if (z.state === 'stagger')
            for (let b = 0; b < 23; b++)
              jump = Math.max(
                jump,
                Math.hypot(
                  z.wp[b * 3] - last[b * 3],
                  z.wp[b * 3 + 1] - last[b * 3 + 1],
                  z.wp[b * 3 + 2] - last[b * 3 + 2],
                ),
              )
          last.set(z.wp)
        })
        expect(jump).toBeLessThan(0.3)
        expect(z.state).not.toBe('stagger')
        let calm = 0
        for (let k = 0; k < 400 && calm < 18; k++) {
          s.step()
          calm = z.state === 'chase' ? calm + 1 : 0
        }
        expect(z.state).toBe('chase')
        expect(z.wp[B.pelvis * 3 + 1]).toBeGreaterThan(0.7)
      }
    },
  )
  it('one whose hips lie over a lower floor than the one it stands on gets up on its own', () => {
    const { s, z } = hunter()
    shoot(s, z, B.spine3, new THREE.Vector3(0, 0, 1), 30, 8)
    s.run(0.9)
    expect(z.fall.on).toBe(true)
    let low = 0
    s.run(9, () => {
      if (z.fall.on) z.fall.floor[0] = -0.8
      low = Math.min(low, z.position.y)
    })
    expect(low).toBeGreaterThan(-0.05)
    expect(z.fall.on).toBe(false)
    expect(['chase', 'attack']).toContain(z.state)
  })
  it.each(captured ? [false, true] : [false])(
    'thrown down again and again, no arm or leg changes sides or spins round from one step to the next (captured: %s)',
    own => {
      let falls = 0
      for (const seed of [10, 35, 58, 1, 2, 3, 4, 5, 6, 7, 8])
        for (const side of [1, -1]) {
          const s = stage({ seed, captured: own, boards: 0 })
          s.spawn('w1', 'walk', 200)
          const z = s.sim.list[0]
          for (let i = 0; i < 1500 && z.state !== 'chase'; i++) s.step()
          s.run(1.5)
          const o = new THREE.Vector3(
              z.wp[B.spine3 * 3],
              z.wp[B.spine3 * 3 + 1] + 0.03,
              z.wp[B.spine3 * 3 + 2] + side * 1.2,
            ),
            dir = new THREE.Vector3(0, 0, -side),
            hit = s.sim.ray(o, dir, 3)[0]
          if (z.state !== 'chase' || !hit) continue
          s.sim.damage(hit, 30, { weapon: 'x', dir, push: 8, by: 'gun' })
          s.step()
          falls++
          const last = z.wp.slice(),
            was = z.wq.slice()
          let jump = 0,
            spin = 0
          s.run(7, () => {
            if (z.state === 'stagger')
              for (let b = 0; b < 69; b += 3)
                jump = Math.max(
                  jump,
                  Math.hypot(z.wp[b] - last[b], z.wp[b + 1] - last[b + 1], z.wp[b + 2] - last[b + 2]),
                )
            if (z.fall.on)
              for (const b of LIMBS)
                spin = Math.max(
                  spin,
                  2 *
                    Math.acos(
                      Math.min(1, Math.abs([0, 1, 2, 3].reduce((a, k) => a + z.wq[b * 4 + k] * was[b * 4 + k], 0))),
                    ),
                )
            last.set(z.wp)
            was.set(z.wq)
          })
          expect(jump, `seed ${seed}, side ${side}`).toBeLessThan(0.27)
          expect(spin, `seed ${seed}, side ${side}`).toBeLessThan(1)
        }
      expect(falls).toBeGreaterThan(15)
    },
  )
  it('without a leg it crawls on, and still gets to the player', () => {
    const { s, z } = hunter()
    expect(shoot(s, z, B.calfL, new THREE.Vector3(0, 0, 1), 60, 2)).toBe('leg')
    expect(z.gait).toBe('crawl')
    expect(z.gone[B.calfL] + z.gone[B.footL]).toBe(2)
    for (let i = 0; i < 60 * 60 && !s.stats.hurt; i++) s.step()
    expect(s.stats.hurt).toBeGreaterThan(0)
    expect(z.wp[B.head * 3 + 1]).toBeLessThan(1)
  })
  it('keeps the place of a hit on the body', () => {
    const { s, z } = hunter()
    const from = new THREE.Vector3(z.wp[9], z.wp[10], z.wp[11] + 2),
      hit = s.sim.ray(from, new THREE.Vector3(0, 0, -1), 5)[0]
    s.sim.damage(hit, 10, { weapon: 'x', dir: new THREE.Vector3(0, 0, -1), push: 1, by: 'gun' })
    const { rig } = files(),
      rest = rig.bodies[z.body].rest,
      w = z.wounds.data
    let near = 9
    for (let b = 0; b < 23; b++)
      near = Math.min(
        near,
        Math.abs(
          Math.hypot(w[0] - rest[b * 3], w[1] - rest[b * 3 + 1], w[2] - rest[b * 3 + 2]) -
            Math.hypot(hit.point.x - z.wp[b * 3], hit.point.y - z.wp[b * 3 + 1], hit.point.z - z.wp[b * 3 + 2]) /
              z.size,
        ),
      )
    expect(w[3]).toBeGreaterThan(0.01)
    expect(near).toBeLessThan(0.002)
    expect(z.wounds.count).toBe(1)
  })
})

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
  f.high |= mask
  return { f, wp, wq }
}

it.each([P.calfL, P.calfR, P.footL, P.footR, P.toeL, P.toeR])(
  'motion from joint %i beyond a cut cannot brace or steer the fall',
  first => {
    const toe = first <= P.toeL ? P.toeL : P.toeR
    const mask = (1 << (toe + 1)) - (1 << first)
    const a = drop(mask),
      b = drop(mask)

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
