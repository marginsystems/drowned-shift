// Falling, getting up, crawling, and sets of clips that lack something.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { B, castOf, type Cast, type ClipFile } from '../../src/zombies/motion.ts'
import { plainCast } from '../../src/zombies/fallback.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { makeLevel, type Box } from './level.ts'
import { captured, files, mulberry, stage } from './stage.ts'

const LEVEL: Box[] = makeLevel().boxes

type Stage = ReturnType<typeof stage>
function hunter(o: Parameters<typeof stage>[0] = {}) {
  const s = stage({ boards: 0, ...o })
  s.spawn('w1')
  const z = s.sim.list[0]
  for (let i = 0; i < 6000 && z.state !== 'chase'; i++) s.step()
  s.run(0.8)
  expect(z.alive).toBe(true)
  return { s, z }
}
/** A shot at a bone from a side of the world. */
function shoot(s: Stage, z: Drowned, bone: number, from: THREE.Vector3, damage: number, push: number) {
  const at = new THREE.Vector3(z.wp[bone * 3], z.wp[bone * 3 + 1], z.wp[bone * 3 + 2]),
    o = at
      .clone()
      .addScaledVector(from, 2)
      .add(new THREE.Vector3(0, 0.02, 0)),
    dir = at.clone().sub(o).normalize(),
    hit = s.sim.ray(o, dir, 5).find(h => h.id === z.id)
  expect(hit).toBeTruthy()
  s.sim.damage(hit!, damage, { weapon: 'sidearm', dir, push, by: 'gun' })
  return hit!.part
}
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

describe('a long blade', () => {
  const slash = (bone: number, damage: number, severs = true) => {
    const { s, z } = hunter(),
      at = new THREE.Vector3(z.wp[bone * 3], z.wp[bone * 3 + 1], z.wp[bone * 3 + 2]),
      o = at.clone().add(new THREE.Vector3(0, 0.02, 2)),
      dir = at.clone().sub(o).normalize(),
      hit = s.sim.ray(o, dir, 5).find(h => h.id === z.id)!
    s.sim.damage(hit, damage, {
      weapon: 'machete',
      dir: new THREE.Vector3(-0.8, 0, -0.6),
      push: 3.4,
      by: 'melee',
      severs,
    })
    return { s, z, hit }
  }
  it('takes the head off when it kills through the neck or the head, and the knife does not', () => {
    const a = slash(B.head, 5000)
    expect(a.hit.part).toBe('head')
    expect(a.z.alive).toBe(false)
    expect(a.z.gone[B.head]).toBe(1)
    expect((a.s.log.filter(e => e.name === 'zombie:die').at(-1)!.e as { gibbed: boolean }).gibbed).toBe(true)
    const b = slash(B.head, 5000, false)
    expect(b.z.alive).toBe(false)
    expect(b.z.gone[B.head]).toBe(0)
  })
  it('takes the arm or the leg it goes through, and nothing from whoever lives', () => {
    const arm = slash(B.foreL, 5000)
    if (arm.hit.part === 'arm') expect(arm.z.gone[B.foreL] + arm.z.gone[B.foreR]).toBe(1)
    const leg = slash(B.calfR, 5000)
    expect(leg.hit.part).toBe('leg')
    expect(leg.z.gone[B.calfL] + leg.z.gone[B.calfR]).toBeGreaterThan(0)
    const lives = slash(B.head, 1)
    expect(lives.z.alive).toBe(true)
    expect(lives.z.gone[B.head]).toBe(0)
    leg.s.run(3)
    arm.s.run(3)
  })
})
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
        expect(z.wp[B.pelvis * 3 + 1]).toBeGreaterThan(0.7) // on its legs, once the blow is over in which it bends: the head of one that walks bent over is lower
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
          // the first three once did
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
describe('which clip plays which part', () => {
  const { clips, cast } = files(false, captured)
  it('names only clips that are there', () => {
    const walk = (o: unknown): void => {
      if (typeof o === 'string') expect(clips.has(o), o).toBe(true)
      else if (o && typeof o === 'object')
        Object.values(o).forEach(v => {
          if (typeof v !== 'number') walk(v)
        })
    }
    walk(cast)
    walk(castOf(plainCast, undefined, clips))
  })
  it('fills in what a set leaves out or names wrongly', () => {
    const c = castOf(
      cast,
      {
        walk: ['nothing', 'walk_limp'],
        run: ['nothing'],
        blow: { walk: [{ clip: 'nothing', hit: 1, end: 2 }] } as Cast['blow'],
        climb: { up: 'climb', over: 'nothing' },
      },
      clips,
    )
    expect(c.walk).toEqual(['walk_limp'])
    expect(c.run).toEqual(cast.run)
    expect(c.blow).toEqual(cast.blow)
    expect(c.climb).toEqual(cast.climb)
    expect(c.death).toEqual(cast.death)
    expect(castOf(plainCast, (JSON.parse('{}') as ClipFile).cast, clips)).toEqual(plainCast)
  })
})

describe.each(captured ? [false, true] : [false])('a stagger, captured motion: %s', own => {
  it.each(['walk', 'run', 'sprint'] as const)('keeps its feet on the floor and its hips up: %s', gait => {
    const from = new THREE.Vector3()
    let seen = 0
    for (const push of [1, 3.4, 4, 5.4])
      for (const front of [1, -1])
        for (let seed = 1; seed < 4; seed++) {
          const s = stage({ seed, captured: own, boards: 0 })
          s.spawn('w1', gait, 1000)
          const z = s.sim.list[0] as Drowned
          for (let i = 0; i < 6000 && z.state !== 'chase'; i++) s.step()
          s.run(0.4 + seed * 0.13)
          const hips = z.wp[1] - z.position.y
          shoot(s, z, B.spine3, from.set(-Math.sin(z.yaw) * front, 0, -Math.cos(z.yaw) * front), 400, push)
          expect(z.state).toBe('stagger')
          for (let i = 0; i < 60; i++) {
            s.step()
            if (z.state !== 'stagger' && i > 40) break
            seen++
            const foot = Math.min(z.wp[B.footL * 3 + 1], z.wp[B.footR * 3 + 1]) - z.position.y,
              head = z.wp[B.head * 3 + 1] - z.wp[1],
              what = `push ${push} ${front > 0 ? 'front' : 'back'} seed ${seed} step ${i}`
            expect(foot, 'foot, ' + what).toBeLessThan(0.3)
            expect(z.wp[1] - z.position.y, 'hips, ' + what).toBeGreaterThan(hips * 0.7)
            expect(head, 'head over the hips, ' + what).toBeGreaterThan(0.1)
          }
        }
    expect(seen).toBeGreaterThan(24 * 25)
  })
})
