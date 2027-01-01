import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { B } from '../../src/zombies/motion.ts'
import { Mode } from '../../src/zombies/sim.ts'
import { WRONGS } from '../../src/zombies/wrong.ts'
import { captured, stage } from './stage.ts'

/** How far a bone is turned away from upright, in degrees. */
const slant = (q: Float32Array, b: number) => {
  const x = q[b * 4],
    z = q[b * 4 + 2]
  return (Math.acos(Math.max(-1, 1 - 2 * (x * x + z * z))) * 180) / Math.PI
}

describe.each(
  captured
    ? ([
        ['free', false],
        ['captured', true],
      ] as const)
    : ([['free', false]] as const),
)('broken, with the %s motion', (_n, own) => {
  it('none walks upright with a level head, and all six kinds come', () => {
    const kinds = new Set<number>(),
      slants: number[] = []
    for (let seed = 1; seed <= 4; seed++) {
      const s = stage({ seed, captured: own, walk: true, boards: 0 })
      for (let k = 0; k < 6; k++) s.spawn(s.world.windows[k % 3].id, 'walk', 100)
      s.run(20, () => {
        s.player.health = 100
        for (const z of s.sim.list)
          if (z.mode === Mode.Chase && z.since > 1) {
            kinds.add(z.wrong)
            slants.push(Math.max(slant(z.wq, B.head), slant(z.wq, B.spine3)))
          }
      })
    }
    slants.sort((a, b) => a - b)
    expect(kinds.size).toBe(WRONGS.length)
    expect(slants[Math.floor(slants.length * 0.1)]).toBeGreaterThan(12)
    expect(slants[slants.length >> 1]).toBeGreaterThan(22)
  })
  it('close by it looks you in the face, however low it is bent', () => {
    for (const gait of ['walk', 'run', 'sprint', 'crawl'] as const) {
      const off: number[] = [],
        eye = new THREE.Vector3()
      for (let seed = 1; seed <= 3; seed++) {
        const s = stage({ seed, captured: own, boards: 0 })
        for (let k = 0; k < 4; k++) s.spawn(s.world.windows[k % 3].id, gait, 100)
        s.run(25, () => {
          s.player.health = 100
          s.player.eye(eye)
          for (const z of s.sim.list) {
            if ((z.mode !== Mode.Chase && z.mode !== Mode.Attack) || z.since < 0.5) continue
            const h = B.head * 4,
              [x, y, w, r] = [z.wq[h], z.wq[h + 1], z.wq[h + 2], z.wq[h + 3]],
              d = eye.clone().sub(new THREE.Vector3().fromArray(z.wp, B.head * 3)),
              far = Math.hypot(d.x, d.z)
            if (far > 2.6) continue
            d.normalize()
            off.push(
              (Math.acos(
                Math.max(
                  -1,
                  Math.min(1, 2 * (x * w + r * y) * d.x + 2 * (y * w - r * x) * d.y + (1 - 2 * (x * x + y * y)) * d.z),
                ),
              ) *
                180) /
                Math.PI,
            )
          }
        })
      }
      off.sort((a, b) => a - b)
      expect(off.length).toBeGreaterThan(200)
      expect(off[off.length >> 1]).toBeLessThan(28)
      expect(off[Math.floor(off.length * 0.9)]).toBeLessThan(70)
    }
  })
  it('a blow comes across your sight: hand and face stay in it, and the hand goes where you were, not where you are', () => {
    const eye = new THREE.Vector3(),
      low: number[] = [],
      face: number[] = [],
      high: number[] = []
    let blows = 0,
      off = 0
    for (const gait of ['walk', 'run', 'sprint'] as const)
      for (let seed = 1; seed <= 10; seed++) {
        const s = stage({ seed, captured: own, boards: 0 })
        s.spawn(s.world.windows[0].id, gait, 100)
        let was = false
        s.run(30, () => {
          s.player.health = 100
          const z = s.sim.list[0]
          if (z.mode !== Mode.Attack) {
            was = z.struck
            return
          }
          s.player.eye(eye)
          const down = (b: number) =>
            (Math.atan2(eye.y - z.wp[b * 3 + 1], Math.hypot(z.wp[b * 3] - eye.x, z.wp[b * 3 + 2] - eye.z)) * 180) /
            Math.PI
          face.push(down(B.head))
          high.push(z.wp[B.head * 3 + 1])
          if (z.struck && !was) {
            blows++
            low.push(down(z.palm ? B.handR : B.handL))
          }
          was = z.struck
        })
        // A step aside once it no longer aims: what it reaches for stays where it was.
        const at = s.player.position.clone()
        let from: number[] | null = null
        s.run(12, () => {
          s.player.health = 100
          const z = s.sim.list[0]
          if (z.mode !== Mode.Attack || z.since > z.wind) {
            from = null
            s.player.position.copy(at)
            return
          }
          if (z.since > z.wind * 0.75) {
            if (!from) {
              from = [z.faceX, z.faceZ]
              s.player.position.x += 0.8
            }
            off = Math.max(off, Math.hypot(z.faceX - from[0], z.faceZ - from[1]))
          }
        })
      }
    const at = (a: number[], q: number) => a.sort((x, y) => x - y)[Math.floor(a.length * q)]
    expect(blows).toBeGreaterThan(60)
    expect(at(low, 0.5)).toBeLessThan(35)
    expect(at(low, 0.8)).toBeLessThan(45)
    expect(at(face, 0.5)).toBeLessThan(28)
    expect(at(face, 0.9)).toBeLessThan(42)
    expect(off).toBe(0)
    expect(at(high, 0.02)).toBeGreaterThan(0.9) // nor does it go over backwards
  })
  it('on another storey it goes just the same', () => {
    const a = stage({ seed: 5, captured: own, boards: 1 }),
      b = stage({ seed: 5, captured: own, boards: 1, up: 4 })
    a.spawn('w1', 'run', 100)
    b.spawn('w1', 'run', 100)
    let worst = 0,
      blows = 0
    for (let i = 0; i < 60 * 25; i++) {
      a.player.health = b.player.health = 100
      a.step()
      b.step()
      const p = a.sim.list[0],
        q = b.sim.list[0]
      expect(q.mode).toBe(p.mode)
      if (p.mode === Mode.Attack) blows++
      for (let k = 0; k < p.wp.length; k++) worst = Math.max(worst, Math.abs(q.wp[k] - p.wp[k] - (k % 3 === 1 ? 4 : 0)))
    }
    expect(blows).toBeGreaterThan(100)
    expect(worst).toBeLessThan(0.02)
  })
  it('one that crawls shows its blow: up goes the arm, and down on the leg', () => {
    let blows = 0,
      fist = 0
    for (let seed = 1; seed <= 6; seed++) {
      const s = stage({ seed, captured: own, boards: 0 })
      s.spawn(s.world.windows[0].id, 'crawl', 100)
      let high = 0,
        from = 0,
        was = false
      s.run(40, () => {
        s.player.health = 100
        const z = s.sim.list[0]
        if (z.mode !== Mode.Attack) {
          was = z.struck
          high = 0
          if (blows && z.mode === Mode.Chase && z.since > 0.9) fist = Math.max(fist, z.mirror ? z.curlR : z.curlL)
          return
        }
        const h = (z.mirror ? B.handR : B.handL) * 3,
          near = Math.hypot(z.wp[h] - s.player.position.x, z.wp[h + 2] - s.player.position.z)
        if (z.since < 0.05) {
          from = z.wp[h + 1]
          was = false
        }
        if (!z.struck) high = Math.max(high, z.wp[h + 1])
        else if (!was) {
          was = true
          blows++
          expect(high - from).toBeGreaterThan(0.3)
          expect(z.wp[h + 1]).toBeLessThan(high - 0.15)
          expect(near).toBeLessThan(z.position.distanceTo(s.player.position) - 0.4)
        }
      })
    }
    expect(blows).toBeGreaterThan(5)
    expect(fist).toBeGreaterThan(0.45)
    expect(fist).toBeLessThan(0.6) // the hand has opened again
  })
  it('at the window no arm comes through whole boards, and one feels its way in when two are off', () => {
    const s = stage({ seed: 3, captured: own, boards: 6 }),
      w = s.world.windows[0],
      ix = -Math.sin(w.yaw),
      iz = -Math.cos(w.yaw)
    s.spawn(w.id, 'walk', 100)
    let whole = -9,
      open = -9
    s.run(40, () => {
      const z = s.sim.list[0]
      if (z.mode !== Mode.Pull) return
      const n = s.rules.boards.get(w.id) ?? 0,
        finger = Math.max(
          ...[B.middleL + 1, B.middleR + 1].map(
            b => (z.wp[b * 3] - w.position.x) * ix + (z.wp[b * 3 + 2] - w.position.z) * iz,
          ),
        )
      if (n === 6) whole = Math.max(whole, finger)
      if (n > 0 && n <= 4) open = Math.max(open, finger)
    })
    expect(whole).toBeGreaterThan(-0.2)
    expect(whole).toBeLessThan(0.12)
    expect(open).toBeGreaterThan(0.1)
  })
})
describe('coming abreast', () => {
  it('a fast one goes past a slow one right in front of it, with the player far away', () => {
    let near = 9,
      slow = 0
    for (let seed = 1; seed <= 12; seed++) {
      const s = stage({ seed, walk: true, boards: 0 }),
        P = s.player.position.set(-6.3, 0, -3)
      s.spawn(s.world.windows[0].id, 'walk', 100)
      s.spawn(s.world.windows[0].id, 'run', 100)
      let both = false
      for (let k = 0; k < 60 && !both; k++) {
        s.run(0.5, () => {
          s.player.health = 100
        })
        both = s.sim.list.length === 2 && s.sim.list.every(z => z.mode === Mode.Chase)
      }
      expect(both).toBe(true)
      const [a, b] = s.sim.list
      a.position.set(1, 0, -3)
      b.position.set(4, 0, -3)
      a.speed *= 0.3
      let t = 0,
        passed = -1
      s.run(7, () => {
        s.player.health = 100
        P.set(-6.3, 0, -3)
        t += 1 / 60
        if (passed < 0) {
          if (Math.abs(b.position.x - a.position.x) < 0.1) near = Math.min(near, Math.abs(b.position.z - a.position.z))
          if (b.position.x < a.position.x - 0.5) passed = t
        }
      })
      slow = Math.max(slow, passed < 0 ? 9 : passed)
    }
    expect(slow).toBeLessThan(5)
    expect(near).toBeGreaterThan(0.45)
  })
  it('the arm goes back to the plank for the last of the pull, and the body with it', () => {
    const s = stage({ seed: 3, boards: 4 }),
      w = s.world.windows[0]
    s.spawn(w.id, 'walk', 100)
    let most = 0,
      late = 1,
      frames = 0
    s.run(40, () => {
      const z = s.sim.list[0]
      if (z.mode !== Mode.Pull) return
      const n = s.rules.boards.get(w.id) ?? 0
      if (n < 1) return
      most = Math.max(most, z.grope)
      if (z.pulled === 0 && z.since / z.until > 0.985) {
        frames++
        late = Math.min(late, 1 - z.grope)
      }
    })
    expect(most).toBe(1)
    expect(frames).toBeGreaterThan(0)
    expect(late).toBe(1)
  })
})
