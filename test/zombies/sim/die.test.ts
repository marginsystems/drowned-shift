import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { B } from '../../../src/zombies/bones.ts'
import { hunter } from '../hunter.ts'

describe('a long blade', () => {
  const slash = (bone: number, damage: number, severs = true) => {
    const { s, z } = hunter(),
      at = new THREE.Vector3(z.wp[bone * 3], z.wp[bone * 3 + 1], z.wp[bone * 3 + 2]),
      o = at.clone().add(new THREE.Vector3(0, 0.02, 2)),
      dir = at.clone().sub(o).normalize(),
      hit = s.sim.ray(o, dir, 5).find(h => h.id === z.id)!
    s.sim.damage(hit, damage, {
      weapon: 'machete',
      dir: new THREE.Vector3(-0.8, 0, -0.6),
      push: 3.4,
      by: 'melee',
      severs,
    })
    return { s, z, hit }
  }
  it('takes the head off when it kills through the neck or the head, and the knife does not', () => {
    const a = slash(B.head, 5000)
    expect(a.hit.part).toBe('head')
    expect(a.z.alive).toBe(false)
    expect(a.z.gone[B.head]).toBe(1)
    expect((a.s.log.filter(e => e.name === 'zombie:die').at(-1)!.e as { gibbed: boolean }).gibbed).toBe(true)
    const b = slash(B.head, 5000, false)
    expect(b.z.alive).toBe(false)
    expect(b.z.gone[B.head]).toBe(0)
  })
  it('takes the arm or the leg it goes through, and nothing from whoever lives', () => {
    const arm = slash(B.foreL, 5000)
    if (arm.hit.part === 'arm') expect(arm.z.gone[B.foreL] + arm.z.gone[B.foreR]).toBe(1)
    const leg = slash(B.calfR, 5000)
    expect(leg.hit.part).toBe('leg')
    expect(leg.z.gone[B.calfL] + leg.z.gone[B.calfR]).toBeGreaterThan(0)
    const lives = slash(B.head, 1)
    expect(lives.z.alive).toBe(true)
    expect(lives.z.gone[B.head]).toBe(0)
    leg.s.run(3)
    arm.s.run(3)
  })
})
