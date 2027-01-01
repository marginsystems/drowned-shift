// A second run on the same page. Whoever was up in the first one is used again, and nothing of its last life may show in the next.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Gait } from '../../src/contract.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { captured, mulberry, stage } from './stage.ts'

type Stage = ReturnType<typeof stage>
const GAITS: Gait[] = ['walk', 'run', 'sprint', 'crawl']
/** Crowds that come through the same windows, so that they push each other on the way in, and are shot now and then. */
function run(s: Stage, steps: number, each?: (z: Drowned) => void) {
  const eye = new THREE.Vector3(),
    d = new THREE.Vector3()
  for (let i = 0; i < steps; i++) {
    s.player.health = 100
    if (i % 40 === 0 && s.sim.alive < 12)
      s.spawn(s.world.windows[(((i / 40) | 0) % 6) >> 1].id, GAITS[((i / 40) | 0) % 4], 120)
    if (i % 71 === 70) {
      const z = s.sim.list.filter(z => z.alive)[((i / 71) | 0) % 5]
      if (z) {
        const b = [5, 15, 3][((i / 71) | 0) % 3] * 3
        s.player.eye(eye)
        d.set(z.wp[b], z.wp[b + 1], z.wp[b + 2])
          .sub(eye)
          .normalize()
        const hit = s.sim.ray(eye, d, 40)[0]
        if (hit) s.sim.damage(hit, 50, { dir: d, push: 4, weapon: 'sidearm', by: 'gun' })
      }
    }
    s.step()
    if (each) for (const z of s.sim.list as Drowned[]) each(z)
  }
}
/** What core does before a new run, in its order: the dice and the clock first. */
function restart(s: Stage, seed: number) {
  s.ctx.random = mulberry(seed)
  s.ctx.now = 0
  s.sim.reset()
  s.player.position.set(0, 0, 1)
  for (const w of s.boards.keys()) s.boards.set(w, 2)
}

describe.each([
  ['free', false],
  ['captured', true],
] as const)('with the %s motion', (_, own) => {
  it.skipIf(own && !captured)('one that is used again is in everything like a new one', () => {
    const used = stage({ seed: 8, captured: own, boards: 2 }),
      fresh = stage({ seed: 4, captured: own, boards: 2 })
    run(used, 3600)
    expect(
      (used.sim.all as Drowned[]).filter(z => z.ways || z.left || z.fall.time).length,
      'have lived',
    ).toBeGreaterThan(8)
    restart(used, 4)
    expect(used.sim.tick, 'they look for the player by turns, counted in steps').toBe(fresh.sim.tick)
    for (const s of [used, fresh])
      for (let i = 0; i < 12; i++) expect(s.spawn(s.world.windows[i % 3].id, GAITS[i % 4], 100)).toBe(i + 1)
    for (let i = 0; i < 12; i++) {
      const a = used.sim.list[i] as Drowned,
        b = fresh.sim.list[i] as Drowned
      for (const k of Object.keys(b) as (keyof Drowned)[])
        if (k !== 'win') expect(a[k], `${k} of number ${b.id}`).toEqual(b[k])
    }
  })
  it.skipIf(own && !captured)(
    'a second run is the first one again, whatever was played before it',
    () => {
      for (const seed of [3, 5, 11, 41]) {
        const first: number[] = [],
          again: number[] = [],
          note = (to: number[]) => (z: Drowned) => {
            to.push(
              z.id,
              z.mode,
              z.position.x,
              z.position.y,
              z.position.z,
              z.yaw,
              z.pushX,
              z.pushZ,
              z.wp[15],
              z.wp[16],
              z.wp[17],
            )
          }
        const s = stage({ seed, captured: own, boards: 2 })
        run(s, 1500, note(first))
        const other = stage({ seed: seed + 1, captured: own, boards: 2 })
        run(other, 1801 + seed)
        restart(other, seed)
        run(other, 1500, note(again))
        const at = first.findIndex((v, i) => v !== again[i])
        expect(
          at < 0
            ? ''
            : `seed ${seed}: value ${at % 11} of number ${first[at - (at % 11)]}, ${first[at]} and then ${again[at]}`,
        ).toBe('')
        expect(again.length).toBe(first.length)
      }
    },
    60000,
  )
})
