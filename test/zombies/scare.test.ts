// What they do to frighten: they watch you, one stops and listens, a hand comes before the body, and one was not dead.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { B } from '../../src/zombies/motion.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { WATCH } from '../../src/zombies/tuning.ts'
import { captured, stage } from './stage.ts'

const eye = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]
/** How far the face points past your eyes, in radians, and how far the eyes in it still do. */
function past(s: ReturnType<typeof stage>, z: Drowned) {
  s.player.eye(eye); const h = B.head; q.set(z.wq[h * 4], z.wq[h * 4 + 1], z.wq[h * 4 + 2], z.wq[h * 4 + 3]).invert(); v.set(eye.x - z.wp[h * 3], eye.y - z.wp[h * 3 + 1], eye.z - z.wp[h * 3 + 2]).applyQuaternion(q); v.y -= WATCH.eye[0] * z.size; v.z -= WATCH.eye[1] * z.size
  const yaw = Math.atan2(v.x, v.z), up = Math.atan2(v.y, Math.hypot(v.x, v.z)); return { face: Math.hypot(yaw, up), eyes: Math.hypot(yaw - z.gaze[0], up - z.gaze[1]) }
}

describe.each([['free', false], ['captured', true]] as const)('with the %s motion', (_, own) => {
  it.skipIf(own && !captured)('they watch you from afar, and the eyes find you before the head does', () => {
    const face: number[] = [], sight: number[] = []; let late = 0, first = 0
    for (let seed = 1; seed <= 6; seed++) {
      const s = stage({ seed, captured: own, boards: 6 }); for (const w of s.world.windows.slice(0, 3)) s.spawn(w.id, 'walk', 1e9)
      for (let i = 0; i < 60 * 25; i++) {
        s.player.health = 100; s.step(); for (const z of s.sim.list as Drowned[]) { if (z.state !== 'window' && z.state !== 'outside' || z.since < 1) continue; const p = past(s, z), d = z.position.distanceTo(s.player.position); if (d > 5.5 && d < 13) { face.push(p.face); sight.push(p.eyes) } expect(Math.abs(z.gaze[0])).toBeLessThanOrEqual(WATCH.side); expect(Math.abs(z.gaze[1])).toBeLessThanOrEqual(WATCH.updown) }
      }
      // You step aside: a tenth of a second later the eyes have come nearer to you than the face has.
      const z = s.sim.list[0] as Drowned; s.player.position.x += 1.2; const a = past(s, z); for (let i = 0; i < 6; i++) s.step(); const b = past(s, z); late++; if (a.eyes - b.eyes > a.face - b.face - 0.02) first++
    }
    expect(face.length).toBeGreaterThan(5000); expect(middle(face)).toBeLessThan(0.38); expect(middle(sight)).toBeLessThan(0.05); expect(sight[Math.floor(sight.length * 0.9)]).toBeLessThan(0.3); expect(first).toBeGreaterThanOrEqual(late - 1)
  })
})
