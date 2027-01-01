// The legs of those that fall: soles are as long as they are and stand on the floor, nothing is flung round, and what lies still is at rest.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Gait } from '../../src/contract.ts'
import { Way } from '../../src/zombies/death.ts'
import { POINTS, SOLE } from '../../src/zombies/fall.ts'
import { B, rotate } from '../../src/zombies/motion.ts'
import { P } from '../../src/zombies/points.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { DOWN, LISTEN, WATCH } from '../../src/zombies/tuning.ts'
import { captured, stage } from './stage.ts'

const GAITS: Gait[] = ['walk', 'run', 'sprint'],
  FEET = [P.footL, P.footR]
const far = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number) =>
  Math.hypot(a[i * 3] - b[j * 3], a[i * 3 + 1] - b[j * 3 + 1], a[i * 3 + 2] - b[j * 3 + 2])
/** One that hunts. */
function hunter(seed: number, own: boolean) {
  const s = stage({ seed, captured: own, boards: 0 })
  s.player.health = 1e9
  s.player.position.set(8, 0, 2.5)
  s.spawn('w1', GAITS[seed % 3], 500)
  const z = s.sim.list[0] as Drowned
  for (let i = 0; i < 3000 && z.state !== 'chase'; i++) s.step()
  s.run(0.5 + (seed % 7) * 0.11)
  return z.state === 'chase' ? { s, z } : null
}
function shoot(s: ReturnType<typeof stage>, z: Drowned, push: number, damage: number, bone: number = B.spine3) {
  const a = z.yaw + Math.PI,
    dir = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a))
  s.sim.damage(
    {
      id: z.id,
      part: 'torso',
      point: new THREE.Vector3().fromArray(z.wp, bone * 3),
      normal: dir.clone().negate(),
      distance: 1,
    },
    damage,
    { weapon: 'x', dir, push, by: 'gun' },
  )
}

describe.each([
  ['the free clips', false],
  ['the captured motion', true],
] as const)('legs that give way, with %s', (_, own) => {
  it.skipIf(own && !captured)(
    'soles that stand are whole, with the toes on the floor, and no leg is flung',
    () => {
      const soles: number[] = [],
        toes: number[] = [],
        rest: number[] = [],
        knees: number[] = [],
        hips: number[] = []
      let falls = 0,
        turned = 0
      for (let seed = 1; seed <= 48; seed++) {
        const h = hunter(seed, own)
        if (!h) continue
        const { s, z } = h,
          f = z.fall
        shoot(s, z, 2.4, 5000, [B.spine3, B.head, B.thighR, B.armL, B.pelvis][seed % 5])
        expect(f.on).toBe(true)
        expect(f.way).not.toBe(Way.Weight)
        falls++
        let was = f.x.slice()
        for (let i = 0; i < 240 && !f.asleep; i++) {
          s.step()
          const x = f.x
          FEET.forEach((p, k) => {
            const l = far(x, p, x, p + 1),
              m = far(was, p, was, p + 1)
            if (f.legs > 0 && f.swing[k] === -1) {
              soles.push(l / f.sole / f.size)
              toes.push(x[(p + 1) * 3 + 1] - f.floor[p + 1])
            }
            if (!i) return
            knees.push(far(x, p - 1, was, p - 1) * 60)
            hips.push(far(x, p - 2, was, p - 2) * 60)
            const cos =
              [0, 1, 2].reduce(
                (c, n) => c + (x[(p + 1) * 3 + n] - x[p * 3 + n]) * (was[(p + 1) * 3 + n] - was[p * 3 + n]),
                0,
              ) /
              l /
              m
            if (Math.acos(Math.min(1, cos)) > SOLE.most * 2) turned++ // the floor may lift the toes on top of that
          })
          was = x.slice()
        }
        expect(f.asleep, `seed ${seed}`).toBe(true)
        for (const p of FEET) rest.push(far(f.x, p, f.x, p + 1) / f.sole / f.size)
      }
      expect(falls).toBeGreaterThan(40)
      expect(soles.length).toBeGreaterThan(1500)
      expect(soles.filter(v => v < 0.8 || v > 1.25).length / soles.length).toBeLessThan(0.01)
      expect(toes.filter(v => v > 0.06).length / toes.length, 'toes in the air').toBeLessThan(0.01)
      expect(Math.max(...toes)).toBeLessThan(0.1)
      expect(Math.min(...rest)).toBeGreaterThan(0.85)
      expect(Math.max(...rest)).toBeLessThan(1.3)
      expect(Math.max(...knees), 'a knee, m/s').toBeLessThan(14.5)
      expect(Math.max(...hips), 'a hip, m/s').toBeLessThan(8.5)
      expect(turned, 'feet that turn at once').toBeLessThanOrEqual(3)
    },
    60000,
  )

  it.skipIf(own && !captured)(
    'one that is knocked over and lies still is at rest, and what is at rest did lie still',
    () => {
      const after: number[] = []
      for (let seed = 1; seed <= 36; seed++) {
        const h = hunter(seed, own)
        if (!h) continue
        const { s, z } = h,
          f = z.fall
        z.health = 1e6
        shoot(s, z, DOWN.push + 1, 10)
        z.feign = 0
        z.until = 9
        expect(f.on).toBe(true)
        expect(z.alive).toBe(true)
        let was = f.x.slice()
        for (let i = 0; i < 330 && !f.asleep; i++) {
          was = f.x.slice()
          s.step()
        }
        expect(f.asleep).toBe(true)
        after.push(f.time)
        if (f.time < 5)
          for (let i = 0; i < POINTS; i++)
            expect(far(f.x, i, was, i) * 60, `seed ${seed}, point ${i}`).toBeLessThan(0.13)
      }
      expect(after.length).toBeGreaterThan(30)
      expect(after.sort((a, b) => a - b)[after.length >> 1]).toBeLessThan(3.2)
    },
    60000,
  )
})

describe('what the falls brought to light', () => {
  it('a shove by another is not its own speed', () => {
    const { s, z } = hunter(2, false)!
    z.stared = true
    z.stareAt = 1e9
    s.player.position.set(8, 0, 1)
    for (let i = 0; i < 400 && z.going < 2.5; i++) {
      z.position.set(-4, 0, 1)
      s.step()
    }
    expect(z.state).toBe('chase')
    const own = z.going
    expect(own).toBeGreaterThan(2.4)
    const back = Math.sin(z.yaw),
      side = Math.cos(z.yaw)
    for (let i = 0; i < 6; i++) {
      z.pushX = back * 3
      z.pushZ = side * 3
      s.step()
      expect(z.going).toBeGreaterThan(own * 0.75)
    } // apart() takes 0.6 of it before it moves
  })
  it('one that listened looks at where you are, not at where you were when it last thought of you', () => {
    let seen = 0
    for (let seed = 1; seed <= 12 && seen < 3; seed++) {
      const s = stage({ seed, boards: 0, walk: true })
      let n = 0,
        z: Drowned | undefined
      for (let i = 0; i < 60 * 50 && !z; i++) {
        if (i % 90 === 0 && s.sim.alive < 6) s.spawn(s.world.windows[n++ % 3].id, 'walk', 1e9)
        s.step()
        z = (s.sim.list as Drowned[]).find(o => o.hark === 2 && o.since > o.until)
      }
      if (!z) continue
      const eye = s.player.eye(new THREE.Vector3()),
        l = Math.hypot(eye.x - z.position.x, eye.z - z.position.z)
      if (l < WATCH.lost + 0.5) continue
      // It has you two metres beside where you are, and does not think of you for the next second.
      z.see[0] = eye.x + ((eye.z - z.position.z) / l) * 4
      z.see[1] = eye.y
      z.see[2] = eye.z - ((eye.x - z.position.x) / l) * 4
      const turn = (s.ctx.now / WATCH.every) % 1
      z.seed = (((0.01 - turn + 38) % 1) + 1) / 37 // attend() in scare.ts
      s.run(LISTEN.snap - 0.05)
      expect(z.hark).toBe(2)
      const f = new Float32Array(3)
      rotate(z.wq, B.head * 4, 0, 0, 1, f, 0)
      s.player.eye(eye)
      const dx = eye.x - z.wp[B.head * 3],
        dz = eye.z - z.wp[B.head * 3 + 2]
      const off = Math.atan2(f[0] * dz - f[2] * dx, f[0] * dx + f[2] * dz)
      expect(Math.abs(off), `seed ${seed}`).toBeLessThan(0.45)
      expect(Math.hypot(z.see[0] - eye.x, z.see[2] - eye.z)).toBeLessThan(0.1)
      seen++
    }
    expect(seen).toBeGreaterThan(1)
  }, 60000)
})
