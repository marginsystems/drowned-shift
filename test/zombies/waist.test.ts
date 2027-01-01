// The back of one that falls: it turns and bends as far as a back does.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Gait } from '../../src/contract.ts'
import { wrung } from '../../src/zombies/fall.ts'
import { P } from '../../src/zombies/points.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { captured, files, stage } from './stage.ts'

const V = THREE.Vector3,
  point = (x: ArrayLike<number>, i: number) => new V(x[i * 3], x[i * 3 + 1], x[i * 3 + 2]),
  line = (x: ArrayLike<number>, a: number, b: number) => point(x, b).sub(point(x, a))
/** Measured anew here: how far the ribs are turned against the hips about the back, and how far the back is bent over backwards. In degrees. */
function back(x: ArrayLike<number>) {
  const a = point(x, P.chest)
      .sub(point(x, P.thighL).add(point(x, P.thighR)).multiplyScalar(0.5))
      .normalize(),
    b = line(x, P.chest, P.neck).normalize(),
    hips = line(x, P.thighR, P.thighL),
    front = hips.clone().cross(a).normalize(),
    arch = Math.atan2(-b.dot(front), b.dot(a))
  hips.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(a, b)).projectOnPlane(b)
  return {
    turn: THREE.MathUtils.radToDeg(hips.angleTo(line(x, P.armR, P.armL).projectOnPlane(b))),
    arch: THREE.MathUtils.radToDeg(arch),
  }
}
describe('the waist', () => {
  it('is measured right, whichever way the body lies and bends', () => {
    const rest = files().rig.bodies[0].rest,
      of: [number, number][] = [
        [P.chest, 3],
        [P.neck, 4],
        [P.armL, 8],
        [P.armR, 12],
        [P.thighL, 15],
        [P.thighR, 19],
      ]
    for (const turn of [-3, -1.6, -0.4, 0, 0.7, 2.4])
      for (const lie of [0, 1.5, 3]) {
        const x = new Float32Array(54),
          t = new THREE.Quaternion().setFromAxisAngle(new V(0.6, 0, 0.8), lie),
          chest = new V().fromArray(rest, 9),
          up = new V().fromArray(rest, 12).sub(chest).normalize()
        for (const [p, b] of of) {
          const v = new V().fromArray(rest, b * 3)
          if (p === P.armL || p === P.armR) v.sub(chest).applyAxisAngle(up, turn).add(chest)
          v.applyQuaternion(t).toArray(x, p * 3)
        }
        expect(wrung(x), `${turn} ${lie}`).toBeCloseTo(turn, 1)
        expect(back(x).turn).toBeCloseTo(THREE.MathUtils.radToDeg(Math.abs(turn)), -1)
      }
  })
  it.each(captured ? [false, true] : [false])(
    'of the dead and of those thrown down is never wrung out, nor broken backwards (captured: %s)',
    async own => {
      let dead = 0,
        down = 0,
        over = 0,
        most = 0,
        arch = 0
      for (let seed = 1; seed <= 16; seed++) {
        await new Promise(r => {
          setTimeout(r)
        })
        const s = stage({ seed, captured: own, boards: 0 }),
          seen = new Set<number>()
        s.player.health = 1e9
        let n = 0
        s.run(30, () => {
          n++
          const p = s.player.position,
            all = s.sim.list as Drowned[]
          if (n % 60 === 1 && all.length < 18)
            s.spawn(
              ((n / 60) | 0) % 2 ? 'w1' : s.world.windows[s.world.windows.length - 1].id,
              (['walk', 'run', 'sprint', 'crawl'] as Gait[])[((n / 60) | 0) % 4],
              300,
            )
          const z =
            n % 25
              ? undefined
              : all.find(z => z.alive && z.state === 'chase' && Math.hypot(z.wp[0] - p.x, z.wp[2] - p.z) < 3.5)
          if (z) {
            const dir = new V(z.wp[0] - p.x, 0, z.wp[2] - p.z).normalize(),
              hard = n % 100 === 0
            s.sim.damage(
              { id: z.id, part: 'torso', point: new V().fromArray(z.wp, 9), normal: dir.clone().negate(), distance: 1 },
              120,
              { weapon: 'x', dir, push: hard ? 5 : 1.6, by: hard ? 'blast' : 'gun' },
            )
          }
          for (const z of all)
            if (z.fall.on && z.fall.time > 0.7) {
              // before that the blow and the muscles have their say
              const b = back(z.fall.x)
              if (!z.fall.asleep) {
                down++
                if (b.turn > 60 || b.arch > 45) over++
              } else if (!z.alive && !seen.has(z.id)) {
                seen.add(z.id)
                dead++
                most = Math.max(most, b.turn)
                arch = Math.max(arch, b.arch)
              }
            }
        })
      }
      expect(dead).toBeGreaterThan(50)
      expect(down).toBeGreaterThan(4000)
      expect(over / down, 'on the way down').toBeLessThan(0.01)
      expect(most, 'turned, at rest').toBeLessThan(60)
      expect(arch, 'bent backwards, at rest').toBeLessThan(45)
    },
    60000,
  )
  it('turns back from nearly half a turn as well, whichever way', () => {
    for (const turn of [2.8, -2.8]) {
      const s = stage({ seed: 3, boards: 0 })
      s.spawn('w1', 'walk', 100)
      const z = s.sim.list[0] as Drowned
      for (let i = 0; i < 3000 && z.state !== 'chase'; i++) s.step()
      s.sim.damage(
        { id: z.id, part: 'torso', point: new V().fromArray(z.wp, 9), normal: new V(0, 0, 1), distance: 1 },
        5000,
        { weapon: 'x', dir: new V(0, 0, -1), push: 2.4, by: 'gun' },
      )
      s.run(0.6)
      const { x, o } = z.fall,
        more = turn - wrung(x)
      for (const v of [x, o]) {
        const chest = point(v, P.chest),
          up = line(v, P.chest, P.neck).normalize()
        for (let i = P.armL as number; i <= P.handR; i++)
          point(v, i)
            .sub(chest)
            .applyAxisAngle(up, more)
            .add(chest)
            .toArray(v, i * 3)
      } // each about its own chest: it is turned, and not pushed, and just so far, however it came to lie
      expect(back(x).turn).toBeGreaterThan(120)
      s.run(2)
      expect(z.fall.asleep).toBe(true)
      expect(back(x).turn, `${turn}`).toBeLessThan(60)
    }
  })
  it('does not move the chest of one that hangs on a harpoon, however it is bent', () => {
    const s = stage({ seed: 3, boards: 0 })
    s.spawn('w1', 'walk', 100)
    const z = s.sim.list[0] as Drowned
    for (let i = 0; i < 3000 && z.state !== 'chase'; i++) s.step()
    const to = z.position.clone().setY(1.3)
    s.sim.damage(
      { id: z.id, part: 'torso', point: new V().fromArray(z.wp, 9), normal: new V(0, 0, 1), distance: 1 },
      5000,
      { weapon: 'harpoon', dir: new V(0, 0, -1), push: 2, by: 'gun' },
    )
    s.sim.pin(z.id, to, 4)
    s.run(1)
    let bent = 0
    for (let k = 0; k < 40; k++) {
      // neck and arms are thrown over backwards again and again
      const { x, o } = z.fall,
        front = line(x, P.thighR, P.thighL)
          .cross(line(x, P.pelvis, P.chest))
          .normalize()
      for (const v of [x, o])
        for (const i of [P.neck, P.top, P.armL, P.armR])
          point(v, i)
            .addScaledVector(front, -0.6)
            .toArray(v, i * 3)
      if (back(x).arch > 45) bent++
      s.step()
      expect(point(z.fall.x, P.chest).distanceTo(z.fall.pin!), `step ${k}`).toBeLessThan(0.001)
    }
    expect(bent).toBeGreaterThan(20)
  })
})
