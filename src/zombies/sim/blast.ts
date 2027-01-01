import * as THREE from 'three'
import { B } from '../bones.ts'
import type { Contacts } from './contacts.ts'
import type { SimCtx } from './context.ts'
import type { Damage } from './damage.ts'
import type { Death, Lost } from './die.ts'
import type { Roster } from './roster.ts'
import type { Voice } from './voice.ts'

interface Blasts {
  blast: (at: THREE.Vector3, radius: number, amount: number, weapon: string) => void
  killAll: (by: 'pickup') => void
}

interface BlastsNeeds {
  voice: Voice
  contacts: Contacts
  damage: Damage
  death: Death
  roster: Roster
}

const V = new THREE.Vector3(),
  WHOLE: Lost = { torn: false, arm: -1, left: false }

export function createBlasts(ctx: SimCtx, { voice, contacts, damage, death, roster }: BlastsNeeds): Blasts {
  const { list } = roster,
    { point } = voice

  function blast(at: THREE.Vector3, radius: number, amount: number, weapon: string) {
    for (const z of [...list]) {
      if (!z.alive) continue
      const b = B.spine2 * 3,
        dir = point(z.wp[b] - at.x, z.wp[b + 1] - at.y, z.wp[b + 2] - at.z),
        d = dir.length()
      if (d > radius) continue
      dir.multiplyScalar(1 / Math.max(d, 1e-3))
      if (d > 0.6 && ctx.world.ray(V.copy(at), dir, d - 0.3)) continue
      const h = contacts.next(),
        low = at.y < z.position.y + 0.5 && d < radius * 0.5
      h.id = z.id
      h.part = low ? 'leg' : 'torso'
      h.distance = d
      h.normal.copy(dir).negate()
      h.point.set(z.wp[b], z.wp[b + 1], z.wp[b + 2]).addScaledVector(dir, -0.15)
      dir.y += 0.35
      dir.normalize()
      const f = 1 - (d / radius) * 0.75
      damage(h, amount * f, { weapon, dir, push: 9 * f, by: 'blast' })
    }
  }

  function killAll(by: 'pickup') {
    for (const z of [...list]) {
      if (!z.alive) continue
      const h = contacts.next(),
        b = B.spine3 * 3,
        a = ctx.random() * Math.PI * 2
      h.id = z.id
      h.part = 'torso'
      h.distance = 0
      h.point.set(z.wp[b], z.wp[b + 1], z.wp[b + 2])
      h.normal.set(0, 1, 0)
      const dir = point(Math.cos(a), 0, Math.sin(a))
      ctx.bus.emit('zombie:hit', {
        id: z.id,
        part: 'torso',
        damage: z.health,
        point: h.point,
        dir,
        weapon: '',
        lethal: true,
      })
      death.die(z, h, { weapon: '', dir, push: 1, by }, WHOLE)
    }
  }

  return { blast, killAll }
}
