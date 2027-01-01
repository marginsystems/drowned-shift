import * as THREE from 'three'
import type { ZombieHit } from '../../contract.ts'
import { B, BONES } from '../bones.ts'
import { part, sweep } from '../hits.ts'
import type { Rig } from '../motion.ts'
import { worn } from '../outfits.ts'
import type { Drowned } from '../sim/drowned.ts'
import { met, type Skin } from '../skin.ts'
import { RIM, WIDE } from './layout.ts'
import { palette } from './palette.ts'
import type { Shown } from './shown.ts'

export interface Skins {
  plain: Skin[]
  far: Skin[]
  near: Skin[]
}

export interface SurfaceHit extends ZombieHit {
  bone: number
  intact: boolean
}

export class Contact {
  showCuts = true
  private readonly rig: Rig
  private readonly skins: Skins
  private readonly close: ReadonlySet<Shown>
  private readonly pose = new Float32Array(WIDE * 4)
  private at = -1
  private body: Shown | undefined
  private readonly probe = { bone: 0, distance: 0 }
  private readonly normal = new THREE.Vector3()
  private readonly surface: SurfaceHit = {
    intact: false,
    id: 0,
    part: 'torso',
    bone: 0,
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    distance: 0,
  }

  constructor(rig: Rig, skins: Skins, close: ReadonlySet<Shown>) {
    this.rig = rig
    this.skins = skins
    this.close = close
  }

  forget(): void {
    this.body = undefined
  }

  private meet(z: Shown, tick: number, o: THREE.Vector3, dir: THREE.Vector3, limit: number) {
    const detail = this.close.has(z) ? this.skins.near[z.body] : null,
      skin = detail ? this.skins.far[z.body] : this.skins.plain[z.body],
      d = this.pose
    if (this.at !== tick || this.body !== z) {
      this.at = tick
      this.body = z
      palette(this.rig, z, 1, this.showCuts, d, 0)
      const rims = d[RIM * 4 + 7] ? RIM * 4 : -1
      skin.moved(rims)
      detail?.moved(rims)
    }
    const wear = worn(z.body, z.outfit).texels,
      found = skin.meet(d, 0, o.x, o.y, o.z, dir.x, dir.y, dir.z, wear, 0, limit)
    return detail?.meet(d, 0, o.x, o.y, o.z, dir.x, dir.y, dir.z, wear, 0, found ? met.away : limit) || found
  }

  ray(list: readonly Drowned[], tick: number, o: THREE.Vector3, dir: THREE.Vector3, max: number): SurfaceHit | null {
    const h = this.surface
    h.distance = Infinity
    for (const z of list) {
      if (!z.alive) continue
      const body = this.rig.bodies[z.body],
        intact = !this.showCuts && (z.gone[B.handL] || z.gone[B.handR] || z.gone[B.ballL] || z.gone[B.ballR])
      if (!intact && !sweep(z, body, o, dir, max + 0.06, this.probe, this.normal, 0.03)) continue
      if (!this.meet(z, tick, o, dir, Math.min(max + 1e-7, h.distance))) continue
      const distance = met.away
      if (distance <= 0 || distance > max || distance >= h.distance) continue

      let b = met.bone >= BONES ? body.swings[met.bone - BONES].on : met.bone
      if (b >= B.indexL) b = b < B.indexR ? B.handL : B.handR
      if (this.showCuts && z.gone[b]) continue
      h.distance = distance
      h.id = z.id
      h.bone = b
      h.part = part(b)
      h.intact = !this.showCuts
      h.point.copy(o).addScaledVector(dir, distance)
      h.normal.fromArray(met.face).normalize()
    }
    return h.distance === Infinity ? null : h
  }
}
