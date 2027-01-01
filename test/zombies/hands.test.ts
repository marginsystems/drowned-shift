// The hands of one that pulls at a plank lie on it, and all that brings them there is only seen: the same planks go at the same steps.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Gait } from '../../src/contract.ts'
import type { Held } from '../../src/zombies/clasp.ts'
import { B } from '../../src/zombies/motion.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'
import { PLANKS } from '../../src/zombies/tuning.ts'
import { captured, stage } from './stage.ts'

type Stage = ReturnType<typeof stage>
const PITCH = 0.21,
  DEEP = 0.12,
  X = new THREE.Vector3(1, 0, 0),
  Z = new THREE.Vector3(0, 0, 1)
/** Speaks of hands as the stations do: one plank after the other, its lower edge where it hangs high, a hand after the other, and with a wide gap only one. */
function grips(s: Stage) {
  const all = new Map<number, Held & { plank: number }>(),
    q = new THREE.Quaternion(),
    v = new THREE.Vector3()
  const grip = (id: number) => {
    const g = all.get(id)
    return g && g.on[0] + g.on[1] > 0 ? g : null
  }
  const step = () => {
    for (const z of s.sim.list as Drowned[]) {
      let g = all.get(z.id)
      if (!g)
        all.set(
          z.id,
          (g = {
            on: [0, 0],
            at: [new THREE.Vector3(), new THREE.Vector3()],
            turn: [new THREE.Quaternion(), new THREE.Quaternion()],
            plank: -1,
          }),
        )
      const w = z.win?.spot,
        n = w ? (s.boards.get(w.id) ?? 0) : 0,
        on = z.mode === Mode.Pull && n > 0 && z.gait !== 'crawl' ? n - 1 : -1
      if (g.on[0] + g.on[1] === 0) g.plank = on
      const u = z.until > 0 ? z.since / z.until : 0,
        free = on >= 0 && on < 4 && u < 0.86 ? z.id % 2 : -1
      for (let k = 0; k < 2; k++)
        g.on[k] = Math.max(
          0,
          Math.min(
            1,
            g.on[k] + (on >= 0 && g.plank === on && k !== free ? STEP / (k ? 0.34 : 0.26) : -STEP / (k ? 0.13 : 0.16)),
          ),
        )
      if (!w || g.plank !== on || on < 0) continue
      const slot = PLANKS[on],
        under = slot > 3,
        yaw = w.yaw + Math.PI,
        bad = u > 0.3 ? Math.min(1, (u - 0.3) / 0.6) : 0
      q.setFromAxisAngle(v.set(0, 1, 0), yaw).multiply(g.turn[0].setFromAxisAngle(Z, 0.25 * bad * (on % 2 ? 1 : -1)))
      for (let k = 0; k < 2; k++) {
        g.turn[k].copy(q)
        if (under)
          g.turn[k].multiply(
            new THREE.Quaternion()
              .setFromAxisAngle(X, 0)
              .multiply(new THREE.Quaternion(1, 0, 0, 0))
              .multiply(new THREE.Quaternion(0, 1, 0, 0)),
          )
        g.at[k]
          .set((k ? -1 : 1) * (free < 0 ? 0.16 : 0.07), under ? -0.07 : 0.07, 0)
          .applyQuaternion(q)
          .add(
            v
              .set(0, w.sill + PITCH * (slot + 0.5) - 0.1 * bad, DEEP + 0.02 * bad * Math.sin(u * 60))
              .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
          )
          .add(w.position)
          .addScaledVector(X, Math.max(-0.48, Math.min(0.48, z.position.x - w.position.x)))
      }
    }
  }
  return { grip, step }
}
/** One at a window with six planks, from the first grip to the last plank. */
function pulls(seed: number, gait: Gait, own: boolean, held: boolean, each?: (z: Drowned, g: Held | null) => void) {
  const s = stage({ seed, captured: own, boards: 6 }),
    h = grips(s),
    where: number[] = [],
    gone: number[] = []
  if (held) s.ctx.stations = h
  s.spawn('w1', gait, 900)
  const z = s.sim.list[0] as Drowned
  let left = 6
  for (let i = 0; i < 4000 && z.mode <= Mode.Pull; i++) {
    h.step()
    s.step()
    const n = s.boards.get('w1')!
    if (n !== left) {
      gone.push(i)
      left = n
    }
    if (z.mode === Mode.Pull) {
      if (n) where.push(z.position.x, z.position.y, z.position.z, z.yaw)
      each?.(z, held ? h.grip(z.id) : null)
    }
  }
  gone.push(s.sim.tick)
  return { s, z, where, gone }
}
const at = (v: number[], share: number) => v.sort((a, b) => a - b)[Math.floor(v.length * share)]

describe('hands on a plank', () => {
  it.each(captured ? [false, true] : [false])(
    'lie on the wood and not in it, and do not jump (captured: %s)',
    own => {
      const off: number[] = [],
        deep: number[] = [],
        jump: number[] = [],
        bent: number[] = [],
        q = new THREE.Quaternion(),
        v = new THREE.Vector3()
      for (let seed = 1; seed <= 9; seed++) {
        const was = new Float32Array(6)
        let have = false
        pulls(seed, (['walk', 'run', 'sprint'] as const)[seed % 3], own, true, (z, g) => {
          const w = z.wp,
            a = z.yaw + Math.PI,
            s = Math.sin(a),
            c = Math.cos(a)
          for (let k = 0; k < 2; k++) {
            const h = (k ? B.handR : B.handL) * 3,
              x = w[h] - z.position.x,
              o = w[h + 2] - z.position.z,
              p = [x * c - o * s, w[h + 1] - z.position.y, x * s + o * c]
            if (have) jump.push(Math.hypot(p[0] - was[k * 3], p[1] - was[k * 3 + 1], p[2] - was[k * 3 + 2]))
            was.set(p, k * 3)
          }
          have = true
          if (g)
            for (let k = 0; k < 2; k++)
              if (g.on[k] === 1) {
                const local = (b: number) =>
                    v
                      .set(w[b * 3], w[b * 3 + 1], w[b * 3 + 2])
                      .sub(g.at[k])
                      .applyQuaternion(q.copy(g.turn[k]).invert()),
                  m = k ? B.middleR : B.middleL
                local(m)
                off.push(Math.hypot(Math.max(0, Math.abs(v.y - 0.022) - 0.01), Math.max(0, Math.abs(v.z) - 0.028)))
                let d = 0
                for (let b = k ? B.indexR : B.indexL, e = b + 8; b < e; b++) {
                  local(b)
                  if (v.y < 0) d = Math.max(d, Math.min(0.012 - Math.abs(v.z), -v.y))
                }
                deep.push(d)
                const H = (k ? B.handR : B.handL) * 3,
                  F = H - 3,
                  a = new THREE.Vector3(w[H] - w[F], w[H + 1] - w[F + 1], w[H + 2] - w[F + 2])
                bent.push(a.angleTo(v.set(w[m * 3] - w[H], w[m * 3 + 1] - w[H + 1], w[m * 3 + 2] - w[H + 2])))
              }
        })
      }
      expect(off.length).toBeGreaterThan(2000)
      expect(at(off, 0.5), 'knuckles beside the edge, median').toBeLessThan(0.02)
      expect(at(off, 0.9), 'and 90 %').toBeLessThan(0.05)
      expect(at(deep, 0.99), 'fingers in the wood').toBeLessThan(0.01)
      expect(at(jump, 1 - 1e-9), 'the longest way in one step').toBeLessThan(0.12)
      expect(at(bent, 0.95), 'a wrist, in radians').toBeLessThan(1.4)
    },
    60000,
  )
  it.each(captured ? [false, true] : [false])(
    'change nothing but the picture, as long as there are planks (captured: %s)',
    own => {
      for (let seed = 1; seed <= 6; seed++) {
        const gait = (['walk', 'run', 'sprint', 'crawl'] as const)[seed % 4],
          a = pulls(seed, gait, own, true),
          b = pulls(seed, gait, own, false)
        expect(a.gone.length, `seed ${seed}`).toBe(7)
        expect(a.gone).toEqual(b.gone)
        expect(a.where).toEqual(b.where)
        expect(a.s.ctx.random()).toBe(b.s.ctx.random())
      }
    },
    60000,
  )
  it.each(captured ? [false, true] : [false])(
    'feel their way in with the arm that does not hold, and not before their own eyes (captured: %s)',
    own => {
      let steps = 0,
        all = 0,
        hidden = 0
      const eye = new THREE.Vector3(),
        you = new THREE.Vector3(),
        v = new THREE.Vector3(),
        line = new THREE.Line3()
      for (let seed = 1; seed <= 6; seed++)
        for (const more of [0, 1]) {
          const s = stage({ seed, captured: own, boards: 4 }),
            h = grips(s)
          s.ctx.stations = h
          for (let i = 0; i < more; i++) s.sim.spawn(s.world.windows[1], { health: 1, gait: 'walk', damage: 1 })
          s.spawn('w1', 'walk', 900)
          const z = s.sim.list[more] as Drowned
          for (let i = 0; i < 3000 && z.mode <= Mode.Pull; i++) {
            h.step()
            s.step()
            const g = h.grip(z.id),
              w = z.win
            if (!g || !w || z.grope < 0.5) continue
            if (g.on[0] !== g.on[1] && Math.max(g.on[0], g.on[1]) === 1 && Math.min(g.on[0], g.on[1]) === 0) {
              steps++
              expect(z.palm).toBe(g.on[1] === 0)
            }
            const at = (b: number, o: THREE.Vector3) => o.set(z.wp[b * 3], z.wp[b * 3 + 1], z.wp[b * 3 + 2])
            at(B.head, eye).add(v.set(w.ix * 0.09, 0.07, w.iz * 0.09))
            line.set(eye, you.copy(w.spot.position).add(v.set(w.ix * 2.5, 1.62, w.iz * 2.5)))
            all++
            for (let b = z.palm ? B.indexR : B.indexL, e = b + 10; b < e; b++) {
              at(b, v)
              if (line.closestPointToPoint(v, true, you).distanceTo(v) < 0.05) {
                hidden++
                break
              }
            }
          }
        }
      expect(steps).toBeGreaterThan(200)
      expect(hidden / all).toBeLessThan(0.05)
    },
  )
  it.each(captured ? [false, true] : [false])(
    'leave the wood when you stand at the window, whatever the stations still say (captured: %s)',
    own => {
      for (let seed = 1; seed <= 6; seed++) {
        const [without, stale] = [false, true].map(held => {
          const s = stage({ seed, captured: own, boards: 5 }),
            h = grips(s),
            where: number[][] = []
          let last: Held | null = null
          s.ctx.stations = { grip: id => (held ? (last = h.grip(id) ?? last) : null) }
          s.spawn('w1', 'walk', 900)
          const z = s.sim.list[0] as Drowned
          for (let i = 0; i < 3000 && !(z.mode === Mode.Pull && Math.max(...(h.grip(z.id)?.on ?? [0])) === 1); i++) {
            h.step()
            s.step()
          }
          const w = z.win!
          s.player.position.copy(w.spot.position).add(new THREE.Vector3(w.ix * 0.9, 0, w.iz * 0.9))
          if (held) expect(last).not.toBeNull()
          for (let k = 0; k < 120; k++) {
            s.step()
            if (k >= 60) where.push([B.handL, B.handR].flatMap(b => [z.wp[b * 3], z.wp[b * 3 + 1], z.wp[b * 3 + 2]]))
          }
          return where
        })
        let most = 0
        stale.forEach((a, k) => {
          for (const o of [0, 3])
            most = Math.max(
              most,
              Math.hypot(a[o] - without[k][o], a[o + 1] - without[k][o + 1], a[o + 2] - without[k][o + 2]),
            )
        })
        expect(most, `seed ${seed}`).toBeLessThan(0.05)
      }
    },
  )
  it('of one that crawls stay as they are, and nothing of the lean is left when it is over', () => {
    pulls(3, 'crawl', false, true, z => {
      expect(z.clasp.on[0] + z.clasp.on[1]).toBe(0)
      expect(z.clasp.ahead).toBe(0)
    })
    let most = 0
    const { s, z } = pulls(4, 'walk', false, true, o => {
      most = Math.max(most, o.clasp.ahead)
    })
    expect(most).toBeGreaterThan(0.05)
    s.run(2)
    expect(Math.abs(z.clasp.ahead) + Math.abs(z.clasp.up) + z.clasp.bow).toBeLessThan(0.01)
  })
})
