import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Gait } from '../../src/contract.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'
import { overlaps } from './overlap.ts'
import { captured, files, stage } from './stage.ts'

const rig = files().rig,
  GAITS: Gait[] = ['walk', 'run', 'walk', 'sprint', 'run', 'run']
const rest = () =>
  new Promise(r => {
    setTimeout(r)
  })
/** 24 of them come for a player who stands at (x, z). */
function crowd(own: boolean, x: number, z: number, seed = 3) {
  const s = stage({ seed, captured: own, boards: 0 }),
    ids = s.world.windows.map(w => w.id),
    p = s.player.position
  p.set(x, 0, z)
  let sent = 0,
    n = 0
  return {
    ...s,
    p,
    list: s.sim.list as Drowned[],
    step() {
      if (n++ % 12 === 0 && s.sim.alive < 24) {
        s.spawn(ids[sent % ids.length], GAITS[sent % GAITS.length], 1e6)
        sent++
      }
      s.player.health = 1e9
      s.step()
    },
  }
}

describe.each([['free', false], ...(captured ? [['captured', true] as [string, boolean]] : [])] as [string, boolean][])(
  '24 of them with the %s motion',
  (_n, own) => {
    it.each([
      ['in the middle', 3, 2.2],
      ['in a corner', -6.4, -4.4],
    ])('are not in each other, nor in the player, nor in a wall: %s', async (_where, x, z) => {
      const s = crowd(own, x, z),
        o = overlaps()
      let moved = 0
      for (let i = 0; i < 60 * 25; i++) {
        if (i % 120 === 0) await rest()
        const a = s.p.x,
          b = s.p.z
        s.step()
        moved = Math.max(moved, Math.abs(s.p.x - a), Math.abs(s.p.z - b))
        if (i > 300) o.step(s.list, rig, s.player, s.world)
      }
      // Before there was crowd.ts: 6 to 14, 11 to 16, 3 to 15, 0 to 4 and 2 to 12 %, and up to 9 seconds without a break.
      for (const t of [o.trunk, o.arm, o.you]) expect(t.n, `${t}`).toBeGreaterThan(3000)
      expect(o.trunk.share(), `${o.trunk}`).toBeLessThan(0.03)
      expect(o.trunk.longest, `${o.trunk}`).toBeLessThan(2)
      expect(o.arm.share(), `${o.arm}`).toBeLessThan(0.085)
      expect(o.you.share(), `${o.you}`).toBeLessThan(0.01)
      expect(o.eye.share(), `${o.eye}`).toBeLessThan(0.005)
      expect(o.wall.share(), `${o.wall}`).toBeLessThan(0.07)
      expect(moved, 'the player, who stands still').toBe(0)
    })
    it.each([
      ['the middle', 3, 2.2, 1, -0.4],
      ['the middle, the other way', 3, 2.2, -1, 0.5],
      ['a corner', -6.5, -4.5, 1, 0.9],
      ['the door', 4.3, -1, -1, -0.4],
    ])('hold the player back, but not in: %s', async (_where, x, z, dx, dz) => {
      const s = crowd(own, x, z)
      for (let i = 0; i < 1500; i++) {
        if (i % 120 === 0) await rest()
        s.step()
      }
      const near = s.list.filter(o => o.mode >= Mode.Chase && o.position.distanceTo(s.p) < 1.5).length,
        from = s.p.clone(),
        way = new THREE.Vector3(dx, 0, dz).normalize(),
        v = new THREE.Vector3()
      let half = 0,
        out = 0
      for (let i = 1; i <= 240 && !out; i++) {
        s.world.move(s.p, v.copy(way).multiplyScalar(4.2 * STEP), 0.32, 1.8)
        s.step()
        const d = s.p.distanceTo(from)
        if (i === 15) half = d
        if (d > 2.2) out = i / 60
      }
      expect(near).toBeGreaterThan(5)
      expect(half, 'a quarter of a second in').toBeLessThan(0.85)
      expect(out, 'seconds until he is 2.2 m away').toBeGreaterThan(0.55)
      expect(out).toBeLessThan(2.5)
    })
  },
)
