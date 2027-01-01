import * as THREE from 'three'
import type { WeaponId } from '../../contract.ts'
import { B } from '../bones.ts'
import { cleaves, type Contact, type How } from '../contact.ts'
import { boneAt, part, thick, tip } from '../hits.ts'
import type { Rig } from '../motion.ts'
import { luck } from '../scare.ts'
import { WOUND } from '../tuning.ts'
import { Kind } from '../wounds.ts'
import { wayOf } from './contacts.ts'
import type { Drowned } from './drowned.ts'

interface Harm {
  share: number
  lethal: boolean
  arm: number
}

const TEARS: [number, number][] = [
  [B.spine2, B.neck],
  [B.thighL, B.calfL],
  [B.thighR, B.calfR],
  [B.pelvis, B.spine2],
  [B.armL, B.foreL],
  [B.armR, B.foreR],
  [B.calfL, B.footL],
  [B.calfR, B.footR],
]

const D = new THREE.Vector3()

function depth(b: number) {
  const k = WOUND.bone
  if (part(b) === 'head') return k.head
  if (b === B.calfL || b === B.calfR || b === B.foreL || b === B.foreR) return k.shin
  if (b >= B.thighL || part(b) === 'arm') return k.limb
  return b >= B.spine2 ? k.ribs : k.soft
}

export function createHarm(rig: Rig): (z: Drowned, h: Contact, o: How, by: Harm) => void {
  function wound(
    z: Drowned,
    b: number,
    x: number,
    y: number,
    w: number,
    d: THREE.Vector3,
    radius: number,
    kind: Kind,
    weapon: WeaponId,
  ) {
    const l = d.length() || 1,
      rest = rig.bodies[z.body].rest
    z.wounds.add(b, rest, z.wq, z.wp, z.size, x, y, w, d.x / l, d.y / l, d.z / l, radius, kind, depth(b), weapon)
  }

  function torn(z: Drowned, o: How, share: number) {
    const body = rig.bodies[z.body],
      l = o.dir.length() || 1
    for (let i = 0; i < WOUND.places; i++) {
      const [b, to] = TEARS[Math.floor(luck(z, 911 + z.nextTear) * TEARS.length)]
      z.nextTear++
      if (z.gone[b]) continue
      const e = tip(z, body, b, to, 0.25 + 0.5 * luck(z, 517 + z.nextTear)),
        r = thick(z, body, b),
        x = e[0] - (o.dir.x / l) * r,
        y = e[1] - (o.dir.y / l) * r,
        w = e[2] - (o.dir.z / l) * r,
        radius = WOUND.torn * (0.7 + 0.6 * luck(z, 271 + z.nextTear)) * Math.min(1, 0.4 + share)
      wound(z, b, x, y, w, o.dir, radius, Kind.Torn, o.weapon)
    }
  }

  function stabbed(z: Drowned, p: THREE.Vector3, o: How, arm: number) {
    const l = o.dir.length() || 1,
      dx = o.dir.x / l,
      dy = o.dir.y / l,
      dz = o.dir.z / l,
      b = arm >= 0 ? arm : boneAt(z, rig.bodies[z.body], p),
      a = luck(z, 613 + z.nextTear) * 0.12 - 0.06,
      c = luck(z, 197 + z.nextTear) * 0.12 - 0.06,
      r = 0.1 * z.size,
      x = p.x - dx * r - dz * a,
      y = p.y - dy * r + c,
      w = p.z - dz * r + dx * a
    z.nextTear++
    wound(z, b, x, y, w, o.dir, WOUND.blade, Kind.Cut, o.weapon)
  }

  function pelletAt(o: How, at: THREE.Vector3): Contact | undefined {
    if (o.pellets) for (const other of o.pellets) if (other.hit.point === at) return other.hit
    return undefined
  }

  function shot(z: Drowned, h: Contact, o: How, { share, lethal, arm }: Harm) {
    const body = rig.bodies[z.body],
      p = h.point,
      b = arm >= 0 ? arm : (h.bone ?? boneAt(z, body, p)),
      radius = WOUND.shot + WOUND.more * Math.min(1, share)
    wound(z, b, p.x, p.y, p.z, wayOf(h, o.dir), radius, Kind.In, o.weapon)
    if (o.also)
      for (let i = 0; i < o.also.length && i < WOUND.pellets; i++) {
        const q = o.also[i],
          pellet = pelletAt(o, q),
          on = pellet?.bone ?? boneAt(z, body, q)
        wound(z, on, q.x, q.y, q.z, pellet ? wayOf(pellet, o.dir) : o.dir, WOUND.pellet, Kind.In, o.weapon)
      }
    if (!lethal && share < WOUND.through) return
    const on = thick(z, body, b) * 1.9,
      line = D.copy(wayOf(h, o.dir)).normalize(),
      x = p.x + line.x * on,
      y = p.y + line.y * on,
      w = p.z + line.z * on
    wound(z, b, x, y, w, line.negate(), radius * WOUND.out, Kind.Out, o.weapon)
  }

  return function harm(z, h, o, by) {
    const p = h.point
    if (o.by === 'blast') torn(z, o, by.share)
    else if (cleaves(o)) {
      const b = h.bone ?? boneAt(z, rig.bodies[z.body], p, h.part)
      wound(z, b, p.x, p.y, p.z, wayOf(h, o.dir), WOUND.blade, Kind.Cut, o.weapon)
    } else if (o.by === 'melee') stabbed(z, p, o, by.arm)
    else if (o.by === 'gun') shot(z, h, o, by)
  }
}
