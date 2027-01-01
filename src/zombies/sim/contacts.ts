import * as THREE from 'three'
import type { ZombieHit } from '../../contract.ts'
import type { Contact } from '../contact.ts'
import { part, reachOf, sweep } from '../hits.ts'
import type { Rig } from '../motion.ts'
import type { Drowned } from './drowned.ts'
import type { Roster } from './roster.ts'

export interface Contacts {
  next: () => Contact
  ray: (o: THREE.Vector3, d: THREE.Vector3, max: number) => ZombieHit[]
  near: (p: THREE.Vector3, d: THREE.Vector3, reach: number, half: number) => ZombieHit[]
  reset: () => void
}

const normal = new THREE.Vector3(),
  trajectory = new THREE.Vector3(),
  found = { distance: 0, bone: 0 }

export const wayOf = (h: Contact, fallback: THREE.Vector3): THREE.Vector3 =>
  h.dx === undefined ? fallback : trajectory.set(h.dx, h.dy!, h.dz!)

export function createContacts(rig: Rig, { list }: Roster): Contacts {
  const hits: Contact[] = Array.from({ length: 512 }, () => ({
    id: 0,
    part: 'torso',
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    distance: 0,
  }))
  let hi = 0

  const next = () => {
    const h = hits[hi++ % hits.length]
    h.bone = h.dx = h.dy = h.dz = undefined
    return h
  }

  function lend(z: Drowned) {
    const h = next()
    h.id = z.id
    h.bone = found.bone
    h.part = part(found.bone)
    h.distance = found.distance
    return h
  }

  function ray(o: THREE.Vector3, d: THREE.Vector3, max: number) {
    const out: ZombieHit[] = []
    for (const z of list) {
      if (!z.alive || !sweep(z, rig.bodies[z.body], o, d, max, found, normal)) continue
      const h = lend(z)
      h.dx = d.x
      h.dy = d.y
      h.dz = d.z
      h.point.copy(d).multiplyScalar(found.distance).add(o)
      h.normal.copy(normal)
      out.push(h)
    }
    return out.sort((a, b) => a.distance - b.distance)
  }

  function near(p: THREE.Vector3, d: THREE.Vector3, reach: number, half: number) {
    const out: ZombieHit[] = []
    for (const z of list) {
      if (!z.alive || !reachOf(z, rig.bodies[z.body], p, d, reach, half, found, normal)) continue
      const h = lend(z),
        b = found.bone * 3
      h.point.set(z.wp[b], z.wp[b + 1], z.wp[b + 2])
      h.normal.copy(d).negate()
      out.push(h)
    }
    return out.sort((a, b) => a.distance - b.distance)
  }

  return {
    next,
    ray,
    near,
    reset() {
      hi = 0
    },
  }
}
