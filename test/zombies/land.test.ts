// What is said when a dead one comes down: a knee, a hand, the trunk.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Events, Gait } from '../../src/contract.ts'
import { WAYS } from '../../src/zombies/death.ts'
import { B } from '../../src/zombies/motion.ts'
import type { Drowned } from '../../src/zombies/sim.ts'
import { captured, stage } from './stage.ts'

type Land = Events['zombie:land'] & { t: number; x: number; y: number; z: number }
type Stage = ReturnType<typeof stage>
function listen(s: Stage) {
  const said: Land[] = []
  s.bus.on('zombie:land', e => {
    said.push({ ...e, t: s.ctx.now, x: e.at.x, y: e.at.y, z: e.at.z })
  })
  return said
}
function hunter(o: Parameters<typeof stage>[0] = {}, gait: Gait = 'walk') {
  const s = stage({ boards: 0, ...o })
  s.spawn('w1', gait, 500)
  const z = s.sim.list[0]
  for (let i = 0; i < 3000 && z.state !== 'chase'; i++) s.step()
  s.run(0.6)
  return { s, z, said: listen(s) }
}
function shoot(
  s: Stage,
  z: Drowned,
  bone: number,
  damage: number,
  push: number,
  by: 'gun' | 'blast' = 'gun',
  side = 0,
) {
  const a = z.yaw + Math.PI + side,
    dir = new THREE.Vector3(-Math.sin(a), -0.03, -Math.cos(a)).normalize(),
    b = bone * 3,
    from = new THREE.Vector3(z.wp[b], z.wp[b + 1] + (bone === B.head ? 0.08 : 0), z.wp[b + 2]).addScaledVector(
      dir,
      -1.2,
    ),
    h = s.sim.ray(from, dir, 3).find(h => h.id === z.id)
  expect(h).toBeTruthy()
  s.sim.damage(h!, damage, { weapon: 'x', dir, push, by })
}
const parts = (said: Land[]) => said.map(e => e.part)

describe('what comes down is said', () => {
  it.each(captured ? [false, true] : [false])(
    'in each way of going down the trunk once, a hand or a knee at most twice, after its death and on the floor (captured: %s)',
    own => {
      const ways = new Set<number>()
      let hands = 0,
        knees = 0,
        n = 0
      for (let seed = 1; seed <= 24; seed++) {
        const { s, z, said } = hunter({ seed, captured: own }, seed % 3 ? 'walk' : 'run')
        if (z.state !== 'chase') continue
        shoot(s, z, seed % 4 ? B.spine2 : B.head, 5000, seed % 5 ? 1 : 7, 'gun', seed)
        const died = s.ctx.now
        ways.add(z.fall.way)
        s.run(4)
        n++
        const p = parts(said),
          about = `seed ${seed}, ${WAYS[z.fall.way]}: ${said.map(e => `${e.part} ${(e.t - died).toFixed(2)} ${e.speed.toFixed(1)}`)}`
        expect(p.filter(k => k === 'body').length, about).toBe(1)
        expect(p.filter(k => k === 'hand').length, about).toBeLessThan(3)
        expect(p.filter(k => k === 'knee').length, about).toBeLessThan(3)
        hands += p.filter(k => k === 'hand').length
        knees += p.filter(k => k === 'knee').length
        for (const e of said) {
          expect(e.id).toBe(z.id)
          expect(e.t, about).toBeGreaterThan(died)
          expect(e.t - died, about).toBeLessThan(2.5)
          expect(e.speed, about).toBeGreaterThanOrEqual(0.5)
          expect(e.speed, about).toBeLessThan(9)
          expect(e.surface).toBeTruthy()
          expect(
            Math.abs(
              e.y - s.world.ray(new THREE.Vector3(e.x, e.y + 0.4, e.z), new THREE.Vector3(0, -1, 0), 2)!.point.y,
            ),
          ).toBeLessThan(0.01)
        }
      }
      expect(ways.size).toBeGreaterThan(3)
      expect(hands / n).toBeGreaterThan(1)
      expect(knees / n).toBeGreaterThan(0.7)
    },
  )
  it('one that is knocked down alive says nothing, and killed on its way down it says what was still in the air', () => {
    const { s, z, said } = hunter()
    shoot(s, z, B.spine3, 30, 8)
    s.run(1)
    expect(z.alive).toBe(true)
    expect(z.fall.on).toBe(true)
    expect(z.wp[B.spine3 * 3 + 1]).toBeLessThan(0.4)
    expect(said.length).toBe(0)
    const two = hunter()
    shoot(two.s, two.z, B.spine3, 30, 8)
    two.s.run(0.12)
    expect(two.z.fall.on).toBe(true)
    two.s.sim.damage(
      {
        id: two.z.id,
        part: 'torso',
        point: new THREE.Vector3().fromArray(two.z.wp, B.spine3 * 3),
        normal: new THREE.Vector3(0, 1, 0),
        distance: 1,
      },
      5000,
      { weapon: 'x', dir: new THREE.Vector3(0, 0, 1), push: 1, by: 'gun' },
    )
    expect(two.z.alive).toBe(false)
    two.s.run(3)
    expect(parts(two.said)).toContain('body')
  })
  it('killed where it lies it says nothing for the trunk', () => {
    const { s, z, said } = hunter()
    shoot(s, z, B.spine3, 30, 8)
    s.run(1)
    expect(z.fall.on).toBe(true)
    expect(z.wp[B.spine3 * 3 + 1]).toBeLessThan(0.4)
    s.sim.damage(
      {
        id: z.id,
        part: 'torso',
        point: new THREE.Vector3().fromArray(z.wp, B.spine3 * 3),
        normal: new THREE.Vector3(0, 1, 0),
        distance: 1,
      },
      5000,
      { weapon: 'x', dir: new THREE.Vector3(0, -1, 0), push: 0.5, by: 'gun' },
    )
    s.run(3)
    expect(parts(said)).not.toContain('body')
  })
  it('a limb that is off says nothing', () => {
    const { s, z, said } = hunter()
    for (const b of [B.calfL, B.footL, B.ballL, B.foreR, B.handR]) z.gone[b] = 1
    shoot(s, z, B.spine2, 5000, 1)
    s.run(4)
    expect(parts(said).filter(p => p === 'knee').length).toBeLessThan(2)
    expect(parts(said).filter(p => p === 'hand').length).toBeLessThan(2)
    expect(parts(said)).toContain('body')
  })
  it('one that hangs is silent until it comes down', () => {
    const { s, z, said } = hunter(),
      to = z.position.clone().setY(1.3)
    s.sim.pin(z.id, to, 4)
    shoot(s, z, B.spine2, 5000, 1)
    s.run(3)
    expect(said.length).toBe(0)
    s.run(4)
    expect(parts(said)).toContain('body')
  })
  it('one that hung for long comes down all the way as well, and is not left in the air or on its knees', () => {
    for (const seconds of [0.5, 3, 6]) {
      const { s, z } = hunter(),
        to = z.position.clone().setY(1.3)
      s.sim.pin(z.id, to, seconds)
      shoot(s, z, B.spine2, 5000, 1)
      s.run(seconds - 0.1)
      expect(z.fall.x[4], 'it hangs').toBeGreaterThan(1.2)
      s.run(3)
      expect(z.fall.asleep).toBe(true)
      for (const p of [0, 1]) expect(z.fall.x[p * 3 + 1] - z.fall.floor[p], `${seconds} s`).toBeLessThan(0.35)
    }
  })
  it('the same run says the same, and to listen changes nothing', () => {
    const run = (ear: boolean) => {
      const s = stage({ seed: 3, boards: 0 }),
        said = ear ? listen(s) : []
      for (let i = 0; i < 6; i++) s.spawn(s.world.windows[i % s.world.windows.length].id, i % 2 ? 'run' : 'walk')
      for (let i = 0; i < 1500; i++) {
        s.step()
        if (i % 200 === 199) {
          const z = s.sim.list.find(a => a.alive)
          if (z)
            s.sim.damage(
              {
                id: z.id,
                part: 'torso',
                point: new THREE.Vector3().fromArray(z.wp, B.spine2 * 3),
                normal: new THREE.Vector3(0, 1, 0),
                distance: 1,
              },
              5000,
              { weapon: 'x', dir: new THREE.Vector3(1, 0, 0), push: 1, by: 'gun' },
            )
        }
      }
      return {
        said: said.map(e => `${e.id} ${e.part} ${e.t} ${e.speed}`),
        places: s.sim.list.map(z => [...z.wp.slice(0, 69)]),
        dice: s.ctx.random(),
      }
    }
    const a = run(true),
      b = run(true),
      c = run(false)
    expect(a.said.length).toBeGreaterThan(6)
    expect(b).toEqual(a)
    expect(c.places).toEqual(a.places)
    expect(c.dice).toBe(a.dice)
  })
})
