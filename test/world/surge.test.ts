import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx, ZombieView } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { SLIP, slipFloor, zoneOf } from '../../src/world/layout.ts'
import { SURGE, createSurge, front, surface, surgeAfter, surgeIn } from '../../src/world/surge.ts'

const STEP = 1 / 60
/** A house with nobody in it but those the test puts there. */
function house(seed = 7) {
  const list: ZombieView[] = [], died: number[] = [], hurt: number[] = [], told: [string, number][] = []; let now = 0
  const ctx = {
    bus: createBus(), world: { zoneAt: (p: THREE.Vector3) => zoneOf(p.x, p.z) }, player: { position: new THREE.Vector3(8, 0, 8), alive: true, shake() {}, hurt: (n: number) => { hurt.push(n) } },
    zombies: { list, damage(hit: { id: number }) { died.push(hit.id); list.splice(list.findIndex(z => z.id === hit.id), 1) } },
  } as unknown as Ctx
  const surge = createSurge(ctx); ctx.bus.on('surge', e => told.push([e.stage, now]))
  ctx.bus.emit('run:start', { seed }); now = 0
  return {
    ctx, surge, died, hurt, told, list,
    tide(tide: number) { now = 0; ctx.bus.emit('tide:start', { tide, dead: 10 } as never) },
    put(id: number, x: number, z: number) { list.push({ id, position: new THREE.Vector3(x, x > SLIP.x0 && x < SLIP.x1 && z < SLIP.top ? slipFloor(z) : 0, z), state: 'chasing', health: 5000 } as unknown as ZombieView) },
    run(seconds: number, each?: () => void) { for (let i = 0; i < seconds / STEP; i++) { now += STEP; surge.step(STEP); each?.() } },
  }
}

describe('the surge', () => {
  it('comes in the fourth tide and every third one after it, at the same second for the same seed', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter(surgeIn)).toEqual([4, 7, 10])
    const a = house(11), b = house(11), c = house(12); for (const h of [a, b, c]) { h.tide(3); h.run(60); expect(h.told).toEqual([]); h.tide(4); h.run(60) }
    expect(a.told.map(t => t[0])).toEqual(['warn', 'break', 'gone']); expect(b.told).toEqual(a.told); expect(c.told).not.toEqual(a.told)
    for (let seed = 0; seed < 300; seed++) { const t = surgeAfter(seed, 4); expect(t).toBeGreaterThanOrEqual(SURGE.soonest); expect(t).toBeLessThan(SURGE.latest) }
  })
  it('warns five seconds before it breaks, and nobody comes to harm in them', () => {
    const h = house(); h.put(1, 7, -14); h.ctx.player.position.set(7, slipFloor(-12), -12); h.tide(4)
    h.run(SURGE.latest + 1, () => { if (h.told.length === 1) { expect(h.died).toEqual([]); expect(h.hurt).toEqual([]) } })
    h.run(5); const [warn, breaks] = h.told; expect(breaks![1] - warn![1]).toBeCloseTo(5, 1)
  })
  it('takes everybody on the ramp and nobody on the quay beside it or two metres past its top', () => {
    const h = house(); let id = 1; const lost: number[] = []
    for (let z = SLIP.boom; z < SLIP.top - 0.3; z += 1) for (const x of [SLIP.x0 + 0.4, (SLIP.x0 + SLIP.x1) / 2, SLIP.x1 - 0.4]) { lost.push(id); h.put(id++, x, z) }
    for (const [x, z] of [[SLIP.x1 + 1, -9], [SLIP.x1 + 2, -14], [SLIP.x0 - 0.8, -9], [7, SLIP.top + 2.2], [9, 6], [-8, -8], [0, 10]] as const) h.put(id++, x, z)
    h.tide(4); h.run(60); expect(h.died.sort((a, b) => a - b)).toEqual(lost)
  })
  it('costs somebody healthy a third of their life and not the run, once, and carries them along', () => {
    const h = house(), pull = new THREE.Vector3(), at = h.ctx.player.position.set(7, slipFloor(-10), -10); let up = 0, down = 0; h.tide(4)
    h.run(60, () => { if (h.surge.deep(at, pull) > 0) { up = Math.max(up, pull.z); down = Math.min(down, pull.z) } })
    expect(h.hurt).toEqual([SURGE.hurts]); expect(SURGE.hurts).toBeLessThan(50); expect(up).toBe(SURGE.pulls); expect(down).toBeLessThan(-1); expect(down).toBeGreaterThanOrEqual(-SURGE.pulls)
  })
  it('reaches nobody in the other rooms, and is over as if it had never been, but for the wet floor', () => {
    const h = house(), pull = new THREE.Vector3(); h.tide(4); h.run(SURGE.latest + SURGE.highest)
    expect(h.surge.deep(new THREE.Vector3(-8, 0, -8), pull)).toBe(0); h.run(6); expect(h.surge.at).toBe(-1); expect(h.surge.wet).toBeGreaterThan(0.75); expect(h.surge.deep(new THREE.Vector3(7, slipFloor(-14), -14), pull)).toBe(0)
    h.run(SURGE.dries); expect(h.surge.wet).toBe(0)
  })
  it('does not come any more when the tide is over before the warning, or the run', () => {
    const h = house(); h.tide(4); h.run(10); h.ctx.bus.emit('tide:clear', { tide: 4 } as never); h.run(60); expect(h.told).toEqual([])
    h.tide(7); h.run(10); h.surge.reset(); h.run(60); expect(h.told).toEqual([])
  })
  it('never jumps: its foot and its height go on from where they were', () => {
    let foot = front(0), high = 0; for (let t = 0; t <= SURGE.gone + 0.1; t += STEP) {
      expect(Math.abs(front(t) - foot)).toBeLessThan(0.55); foot = front(t); if (t < SURGE.breaks) continue
      const y = Math.max(slipFloor(-10), surface(7, -10, t)); if (t > SURGE.breaks + STEP) expect(Math.abs(y - high)).toBeLessThan(0.75); high = y
    }
  })
})
