// A hand has weight: wherever it is told to be from one step to the next, it goes there and is not suddenly there. And no hand goes through the wall under a sill.
import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { STEP, type Gait } from '../../src/contract.ts'
import { Heft, HEFT } from '../../src/zombies/heft.ts'
import { B, limb } from '../../src/zombies/motion.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'
import { captured, files, stage } from './stage.ts'

const V = THREE.Vector3,
  { rig } = files(),
  body = rig.bodies[0],
  of = (p: ArrayLike<number>, b: number) => new V(p[b * 3], p[b * 3 + 1], p[b * 3 + 2])
/** An arm that is told where its hand is to be, from the shoulder on, in each step. Tells where hand and elbow are. The body is turned by yaw. */
function arm(
  to: (n: number) => [number, number, number],
  steps: number,
  o: { yaw?: number; blow?: boolean; wall?: number[]; fingers?: number } = {},
) {
  const h = new Heft(),
    c = Math.cos(o.yaw ?? 0),
    s = Math.sin(o.yaw ?? 0),
    hand: THREE.Vector3[] = [],
    elbow: THREE.Vector3[] = [],
    want: THREE.Vector3[] = [],
    far = (a: number, b: number) => of(body.rest, a).distanceTo(of(body.rest, b))
  if (o.wall) {
    h.walled = true
    h.wall.set(o.wall)
  }
  for (let n = 0; n < steps; n++) {
    const p = Float32Array.from(body.rest),
      q = new Float32Array(43 * 4)
    for (let i = 3; i < q.length; i += 4) q[i] = 1
    const a = of(p, B.armL),
      [x, y, z] = to(n)
    limb(q, p, B.armL, a.x + x * c + z * s, a.y + y, a.z - x * s + z * c, 1, 0, 0, 0)
    want.push(of(p, B.handL).sub(a))
    for (let b = B.indexL; b < B.indexL + 10; b++)
      of(p, B.handL)
        .add(new V(0, 0, o.fingers ?? 0.1))
        .toArray(p, b * 3)
    const right = p.slice(B.armR * 3, B.armR * 3 + 9),
      m = h.step(q, p, s, c, STEP, o.blow ?? false, n === 0)
    hand.push(of(p, B.handL).sub(a))
    elbow.push(of(p, B.foreL).sub(a))
    expect(m & 2, 'the other arm').toBe(0)
    expect(p.slice(B.armR * 3, B.armR * 3 + 9)).toEqual(right)
    expect(of(p, B.armL).distanceTo(a), 'the shoulder').toBeLessThan(1e-6)
    expect(elbow[n].length()).toBeCloseTo(far(B.armL, B.foreL), 3)
    expect(hand[n].distanceTo(elbow[n])).toBeCloseTo(far(B.foreL, B.handL), 3)
    const along = new V(...[0, 1, 2].map(k => body.rest[B.handL * 3 + k] - body.rest[B.foreL * 3 + k]))
      .normalize()
      .applyQuaternion(new THREE.Quaternion().fromArray(q, B.foreL * 4))
    expect(along.angleTo(hand[n].clone().sub(elbow[n])), 'the bone lies where its joints are').toBeLessThan(0.01)
  }
  return { hand, elbow, want }
}
/** How much the speed changes from step to step, in metres a second. */
const jerks = (p: THREE.Vector3[]) =>
  p.slice(2).map(
    (v, i) =>
      v
        .clone()
        .addScaledVector(p[i + 1], -2)
        .add(p[i])
        .length() / STEP,
  )

describe('a hand', () => {
  afterEach(
    () =>
      new Promise(r => {
        setTimeout(r)
      }),
  )
  it('leaves one that goes smoothly alone', () => {
    const { hand, want } = arm(n => [0.25 + 0.2 * Math.sin(n * 0.12), -0.2 + 0.25 * Math.cos(n * 0.1), 0.25], 200, {
      yaw: 1.1,
    })
    expect(Math.max(...hand.map((h, n) => h.distanceTo(want[n])))).toBeLessThan(1e-3)
  })
  it.each([0, 2.3])('goes to where it is told to be, and arrives (turned by %s)', yaw => {
    const { hand, want } = arm(n => (n < 10 ? [0.1, -0.45, 0.05] : [0.2, 0.35, 0.2]), 60, { yaw })
    expect(hand[10].distanceTo(want[10]), 'it is not there at once').toBeGreaterThan(0.6)
    expect(hand[35].distanceTo(want[35]), 'after 0.4 s').toBeLessThan(0.05)
    expect(hand[59].distanceTo(want[59])).toBeLessThan(2e-3)
    expect(Math.max(...jerks(hand))).toBeLessThan(HEFT.most * 1.15)
    expect(Math.max(...hand.slice(1).map((h, n) => h.distanceTo(hand[n]))) / STEP, 'its speed').toBeLessThan(
      HEFT.fast * 1.05,
    )
    expect(Math.min(...hand.map(h => h.length())), 'round the shoulder, not through it').toBeGreaterThan(0.3)
    expect(Math.max(...elbow(yaw)), 'and the elbow').toBeLessThan(0.12)
  })
  const elbow = (yaw: number) => {
    const { elbow } = arm(n => (n < 10 ? [0.1, -0.45, 0.05] : [0.2, 0.35, 0.2]), 60, { yaw })
    return elbow.slice(1).map((e, n) => e.distanceTo(elbow[n]))
  }
  it('strikes faster than it does anything else', () => {
    const to = (n: number): [number, number, number] => (n < 10 ? [0.15, 0.3, -0.1] : [0.1, 0, 0.5]),
      left = (blow: boolean) => {
        const { hand, want } = arm(to, 60, { blow })
        return hand[15].distanceTo(want[15])
      }
    expect(left(true)).toBeLessThan(left(false) - 0.05)
  })
  it('stops at a wall and goes along it, and over it', () => {
    const s = of(body.rest, B.armL),
      top = s.y + 0.1,
      face = s.z + 0.3,
      inside = (h: THREE.Vector3) => s.y + h.y < top - 1e-3 && s.z + h.z > face + 1e-3
    const { hand } = arm(n => (n < 20 ? [0.05, -0.3, 0.1 + n * 0.02] : [0.05, 0.25, 0.42]), 70, {
      wall: [0, face + 0.12, 0, 1, -0.12, top],
    })
    expect(hand.some(inside)).toBe(false)
    expect(Math.max(...hand.slice(0, 20).map(h => h.z)), 'it touches the wall').toBeCloseTo(0.3, 2)
    expect(hand[69].z, 'and lies behind it in the end').toBeGreaterThan(0.38)
  })
  it('stops earlier if its fingers would come out on the other side', () => {
    const s = of(body.rest, B.armL),
      face = s.z + 0.3,
      { hand } = arm(n => [0.05, -0.3, 0.1 + Math.min(n, 20) * 0.02], 50, {
        wall: [0, face + 0.12, 0, 1, -0.12, s.y + 0.1],
        fingers: 0.27,
      })
    expect(Math.max(...hand.map(h => h.z)) + 0.27, 'the last bone of a finger').toBeCloseTo(0.3 + 0.24 - HEFT.tip, 3)
  })
  it.each(captured ? [false, true] : [false])(
    'of those that come, pull, climb and hunt goes nowhere at a jerk (captured: %s)',
    async own => {
      let steps = 0,
        hard = 0,
        most = 0,
        through = 0,
        near = 0
      for (let seed = 1; seed <= 6; seed++) {
        await new Promise(r => {
          setTimeout(r)
        })
        const s = stage({ seed, captured: own, boards: seed % 2 ? 1 : 0 }),
          w = s.world.windows[0],
          way = w.inside.clone().sub(w.position).setY(0).normalize(),
          was = new Map<number, [THREE.Vector3, THREE.Vector3]>()
        let n = 0
        s.run(25, () => {
          n++
          s.player.health = 1e9
          if (n % 90 === 1 && s.sim.list.length < 8)
            s.spawn(w.id, (['walk', 'run', 'sprint', 'crawl'] as Gait[])[((n / 90) | 0) % 4], 300)
          for (const z of s.sim.list as Drowned[])
            for (const [i, a] of [B.armL, B.armR].entries()) {
              const k = z.id * 2 + i,
                p = of(z.wp, a + 2).sub(of(z.wp, a)),
                o = was.get(k)
              if (
                !z.alive ||
                z.fall.on ||
                z.snap ||
                z.state === 'attack' ||
                (z.mode === Mode.Rise && z.since < 0.04) /* it was stuck, and is put back into the sea */
              ) {
                was.delete(k)
                continue
              }
              was.set(k, [p, p.clone().sub(o ? o[0] : p)])
              if (o && o[1].lengthSq()) {
                const j = p.clone().sub(o[0]).sub(o[1]).length() / STEP
                steps++
                most = Math.max(most, j)
                if (j > 3.5) hard++
              }
              const depth = (b: number) =>
                (z.wp[b * 3] - w.position.x) * way.x + (z.wp[b * 3 + 2] - w.position.z) * way.z
              if (
                (z.state !== 'window' && z.state !== 'outside') ||
                depth(a) > -0.2 ||
                Math.abs(z.wp[a * 3] - w.position.x) > w.width ||
                z.wp[a * 3 + 7] > w.position.y + w.sill - 0.1
              )
                continue // over the edge, or just sinking under it: that one slides out
              near++
              const f = i ? B.indexR : B.indexL
              for (const b of [a + 2, ...Array.from({ length: 10 }, (_, k) => f + k)])
                if (depth(b) > 0.12 && z.wp[b * 3 + 1] < w.position.y + w.sill) {
                  through++
                  break
                }
            }
        })
      }
      expect(steps).toBeGreaterThan(50000)
      expect(most, 'the hardest').toBeLessThan(9.5) /* a grab for the sill, 1 of 100 */
      expect(hard / steps, 'over 3.5 m/s in one step').toBeLessThan(0.0006)
      expect(near).toBeGreaterThan(10000)
      expect(through, 'hands or fingers through the wall').toBe(0)
    },
    90000,
  )
})
