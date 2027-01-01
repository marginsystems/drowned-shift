import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { captured, stage } from './stage.ts'

const SETS: [string, { plain?: boolean; captured?: boolean }][] = [
  ['with their files', {}],
  ['with no files', { plain: true }],
]

if (captured) SETS.push(['with the captured motion', { captured: true }])

describe.each(SETS)('one drowned %s', (_n, set) => {
  it('rises, takes the boards off, climbs in, finds the player, strikes and dies', () => {
    const s = stage({ ...set, boards: 2 }),
      seen: string[] = []
    s.spawn('w1')
    const z = s.sim.list[0],
      low = z.position.y
    expect(low).toBeLessThan(-1.5)
    for (let t = 0; t < 80 && s.stats.hurt < 2; t += 0.25)
      s.run(0.25, () => {
        if (seen.at(-1) !== z.state) seen.push(z.state)
      })
    expect(seen.filter(m => m !== 'stagger').slice(0, 3)).toEqual(['outside', 'window', 'chase'])
    expect(seen).toContain('attack')
    expect(s.boards.get('w1')).toBe(0)
    expect(s.stats.hurt).toBeGreaterThanOrEqual(2)
    expect(z.position.y).toBeCloseTo(0, 2)
    const from = new THREE.Vector3(z.wp[9], z.wp[10], z.wp[11] + 3),
      hit = s.sim.ray(from, new THREE.Vector3(0, 0, -1), 10)[0]
    expect(hit.id).toBe(z.id)
    s.sim.damage(hit, 1000, { weapon: 'sidearm', dir: new THREE.Vector3(0, 0, -1), push: 2, by: 'gun' })
    expect(s.sim.alive).toBe(0)
    expect(z.state).toBe('dying')
    expect(s.log.filter(l => l.name === 'zombie:die')).toHaveLength(1)
    s.run(12)
    expect(s.sim.list).toHaveLength(0)
  })
  it('can be dodged: a step back in the wind-up and it misses', () => {
    const s = stage({ ...set, boards: 0 })
    s.spawn('w2')
    const z = s.sim.list[0]
    for (let i = 0; i < 6000 && z.state !== 'attack'; i++) s.step()
    expect(z.state).toBe('attack')
    const away = new THREE.Vector3().subVectors(s.player.position, z.position).setY(0).normalize()
    for (let i = 0; i < 60 && z.state === 'attack'; i++) {
      s.world.move(s.player.position, away.clone().multiplyScalar(4.2 / 60), 0.32, 1.8)
      s.step()
    }
    const swings = s.log.filter(l => l.name === 'zombie:swing')
    expect(swings).toHaveLength(1)
    expect((swings[0].e as { hit: boolean }).hit).toBe(false)
    expect(s.stats.hurt).toBe(0)
  })
})

describe('what the others may ask of them', () => {
  it('pinned alive it stays where the harpoon holds it, and then goes on', () => {
    const s = stage({ boards: 0 })
    s.spawn('w1')
    const z = s.sim.list[0]
    for (let i = 0; i < 6000 && z.state !== 'chase'; i++) s.step()
    const at = z.position.clone()
    s.sim.pin(z.id, new THREE.Vector3(at.x, 1.25, at.z), 2)
    s.run(1.9)
    expect(Math.hypot(z.position.x - at.x, z.position.z - at.z)).toBeLessThan(0.5)
    s.run(2.5)
    expect(Math.hypot(z.position.x - at.x, z.position.z - at.z)).toBeGreaterThan(0.6)
  })
  it('pinned in the middle of a blow it lets the arm sink, and does not strike while it is held', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = stage({ seed, boards: 0 })
      s.spawn('w1', 'run')
      const z = s.sim.list[0]
      for (let i = 0; i < 9000 && !(z.state === 'attack' && z.since > z.wind * 0.8); i++) {
        s.player.health = 100
        s.step()
      }
      expect(z.state).toBe('attack')
      expect(z.grope).toBeGreaterThan(0.5)
      const blows = () => s.log.filter(l => l.name === 'zombie:swing').length,
        n = blows()
      s.sim.pin(z.id, new THREE.Vector3(z.position.x, 1.25, z.position.z), 2)
      s.run(0.4)
      expect(z.grope).toBe(0)
      s.run(1.5)
      expect(blows()).toBe(n)
      s.run(8, () => {
        s.player.health = 100
      })
      expect(blows()).toBeGreaterThan(n)
    }
  })
  it('pinned dead it hangs there, and drops when the time is over', () => {
    const s = stage({ boards: 0 })
    s.spawn('w1')
    const z = s.sim.list[0]
    for (let i = 0; i < 6000 && z.state !== 'chase'; i++) s.step()
    const from = new THREE.Vector3(z.position.x, 1.25, z.position.z + 2),
      dir = new THREE.Vector3(0, 0, -1),
      hit = s.sim.ray(from, dir, 5)[0],
      to = hit.point.clone().add(new THREE.Vector3(0, 0, -0.4))
    s.sim.damage(hit, 999, { weapon: 'harpoon', dir, push: 2, by: 'gun' })
    s.sim.pin(z.id, to, 4)
    s.run(2)
    expect(new THREE.Vector3(z.wp[9], z.wp[10], z.wp[11]).distanceTo(to)).toBeLessThan(0.5)
    s.run(3)
    expect(z.wp[10]).toBeLessThan(0.45)
    s.run(12)
    expect(s.sim.list).toHaveLength(0)
  })
  it('hurried, the slow ones run', () => {
    const s = stage()
    s.spawn('w1')
    s.spawn('w3')
    s.sim.hurry()
    expect(s.sim.list.every(z => z.gait === 'run')).toBe(true)
  })
  it('walks in where there is nothing to climb', () => {
    const s = stage()
    s.spawn('slip')
    const z = s.sim.list[0],
      seen = new Set<string>()
    for (let i = 0; i < 6000 && z.state !== 'chase'; i++) {
      s.step()
      seen.add(z.state)
    }
    expect(z.state).toBe('chase')
    expect(seen.has('window')).toBe(false)
  })
})
