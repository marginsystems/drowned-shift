import * as THREE from 'three'
import { Kit, mix, pipe } from '../build.ts'
import type { Look } from '../materials.ts'

const MOST = 110,
  PITCH = 0.046

const v = new THREE.Vector3(),
  m = new THREE.Matrix4(),
  q = new THREE.Quaternion(),
  e = new THREE.Euler(),
  ONES = new THREE.Vector3(1, 1, 1)

const link = () =>
  new Kit()
    .add(
      'steel',
      pipe(
        [
          [0, 0.03, 0],
          [0.0135, 0.016, 0],
          [0.0135, -0.016, 0],
          [0, -0.03, 0],
          [-0.0135, -0.016, 0],
          [-0.0135, 0.016, 0],
        ],
        0.0052,
        5,
        12,
        true,
      ),
      { shade: 0.9 },
    )
    .geometry()

export class Chain {
  readonly mesh: THREE.InstancedMesh

  constructor(look: Look, root: THREE.Object3D) {
    this.mesh = new THREE.InstancedMesh(link(), look.own('chain'), MOST)
    this.mesh.castShadow = true
    this.mesh.frustumCulled = false
    this.mesh.name = 'crane:chain'
    root.add(this.mesh)
  }

  hang(x: number, top: number, hook: THREE.Object3D, high: number, long: number, turn: number): void {
    const { mesh } = this,
      { x: hx, y: hy, z: hz } = hook.position,
      n = Math.min(MOST, Math.max(2, Math.ceil((long - high) / PITCH))),
      bow = -turn * 0.05 * long
    for (let i = 0; i < n; i++) {
      const u = Math.min(1, (i * PITCH) / Math.max(0.01, long - high))
      v.set(mix(x, hx, u) + Math.sin(u * Math.PI) * bow, mix(top, hy + high, u), mix(0, hz, u))
      m.compose(v, q.setFromEuler(e.set(hook.rotation.x, (i % 2 ? Math.PI / 2 : 0) + u * 0.5, hook.rotation.z)), ONES)
      mesh.setMatrixAt(i, m)
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  }
}
