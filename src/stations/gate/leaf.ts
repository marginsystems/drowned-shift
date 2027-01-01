import * as THREE from 'three'
import type { DoorLeaf, Hit } from '../../contract.ts'
import { GATE, LAID, type Moment } from '../machine.ts'

const { slat: SLAT, drum: DRUM, guide: GUIDE } = GATE

export interface Leaf extends DoorLeaf {
  free: number
}

export function createLeaf(group: THREE.Group, now: Readonly<Moment>): Leaf {
  group.updateWorldMatrix(true, false)
  const into = new THREE.Matrix4().copy(group.matrixWorld).invert(),
    o = new THREE.Vector3(),
    d = new THREE.Vector3(),
    hit: Hit = { point: new THREE.Vector3(), normal: new THREE.Vector3(), distance: 0, surface: 'metal' }
  const leaf: Leaf = {
    free: 0,
    ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null {
      o.copy(origin).applyMatrix4(into)
      d.copy(dir).transformDirection(into)
      let best = max,
        nx = 0,
        ny = 0,
        nz = 0,
        found = false

      const lo = [-GATE.opening.w / 2 - 0.05, leaf.free, GUIDE.z - SLAT.hook - SLAT.sag / 2],
        hi = [GATE.opening.w / 2 + 0.05, GUIDE.y + 0.02, GUIDE.z + SLAT.hook]
      let near = 0,
        far = max,
        ax = -1
      for (let i = 0; i < 3; i++) {
        const p = o.getComponent(i),
          w = d.getComponent(i)
        if (Math.abs(w) < 1e-9) {
          if (p < lo[i] || p > hi[i]) far = -1
          continue
        }
        let s = (lo[i] - p) / w,
          e = (hi[i] - p) / w
        if (s > e) {
          const c = s
          s = e
          e = c
        }
        if (s > near) {
          near = s
          ax = i
        }
        if (e < far) far = e
      }
      if (near <= far && ax >= 0) {
        best = near
        found = true
        nx = ax === 0 ? -Math.sign(d.x) : 0
        ny = ax === 1 ? -Math.sign(d.y) : 0
        nz = ax === 2 ? -Math.sign(d.z) : 0
      }

      const R = DRUM.first + 0.012 + (SLAT.layer * (LAID[4] + now.drum)) / (2 * Math.PI),
        py = o.y - DRUM.y,
        pz = o.z - DRUM.z,
        A = d.y * d.y + d.z * d.z,
        B = py * d.y + pz * d.z,
        C = py * py + pz * pz - R * R,
        D = B * B - A * C
      if (A > 1e-9 && D > 0 && C > 0) {
        const s = (-B - Math.sqrt(D)) / A
        if (s > 0 && s < best && Math.abs(o.x + d.x * s) < SLAT.w / 2) {
          best = s
          found = true
          nx = 0
          ny = (py + d.y * s) / R
          nz = (pz + d.z * s) / R
        }
      }
      if (!found) return null
      hit.distance = best
      hit.point.copy(dir).multiplyScalar(best).add(origin)
      hit.normal.set(nx, ny, nz).transformDirection(group.matrixWorld)
      return hit
    },
  }
  return leaf
}
