import * as THREE from 'three'
import { Kit, pipe } from '../build.ts'
import type { Look } from '../materials.ts'
import { CRANE } from './way.ts'

const ROPE = 0x9b8a63,
  THICK = 0.0045

export interface Belt {
  x: number
  y: number
  h: number
  d: number
}

export type Belts = readonly [Belt, Belt]

const v = new THREE.Vector3(),
  DOWN = new THREE.Vector3(0, -1, 0)

function beltOf(o: THREE.Object3D, x: number): Belt {
  const p = new THREE.Vector3()
  let low = Infinity,
    high = -Infinity,
    deep = 0.012
  o.updateMatrixWorld(true)
  o.traverse(c => {
    const at = (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.getAttribute('position')
    if (at)
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(c.matrixWorld)
        if (Math.abs(p.x - x) < 0.05) {
          low = Math.min(low, p.y)
          high = Math.max(high, p.y)
          deep = Math.max(deep, Math.abs(p.z))
        }
      }
  })

  return low < high
    ? { x, y: (low + high) / 2, h: Math.min(0.11, (high - low) / 2), d: Math.min(0.05, deep) }
    : { x, y: 0, h: 0.02, d: 0.02 }
}

export function sling(o: THREE.Object3D, x: number): Belt {
  for (let u = Math.abs(x); u > 0.07; u -= 0.03) {
    const b = beltOf(o, Math.sign(x) * u)
    if (b.h > 0.021) return u === Math.abs(x) ? b : beltOf(o, Math.sign(x) * (u - 0.06))
  }
  return beltOf(o, x)
}

export class Slings {
  private readonly lines: THREE.Object3D[]
  private readonly nooses: THREE.Object3D[]

  constructor(look: Look, load: THREE.Object3D, holder: THREE.Object3D) {
    const line = new Kit().rod('plain', THICK, 1, { at: [0, -0.5, 0], color: ROPE, rough: 0.8 }),
      noose = new Kit().add(
        'plain',
        pipe(
          [
            [0, 1, 0],
            [0, 0, 1],
            [0, -1, 0],
            [0, 0, -1],
          ],
          0.09,
          5,
          16,
          true,
        ),
        { color: ROPE, rough: 0.8 },
      )
    this.lines = line.meshes(look, 'line', 2)
    this.nooses = noose.meshes(look, 'noose', 2)
    load.add(...this.lines)
    holder.add(...this.nooses)
  }

  frame(belts: Belts | undefined, holder: THREE.Object3D): void {
    for (let i = 0; i < 2; i++) {
      const b = belts?.[i],
        line = this.lines[i],
        noose = this.nooses[i]
      line.visible = noose.visible = !!b
      if (!b) continue
      noose.position.set(b.x, b.y, 0)
      noose.scale.set(0.05, b.h + 0.006, b.d + 0.006)
      line.position.set(b.x * 0.9, CRANE.crate.h + CRANE.spread - 0.02, 0)
      v.set(b.x, b.y + b.h, 0)
        .applyEuler(holder.rotation)
        .add(holder.position)
        .sub(line.position)
      const long = v.length()
      line.quaternion.setFromUnitVectors(DOWN, v.divideScalar(long))
      line.scale.y = long
    }
  }
}
