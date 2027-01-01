// Somebody to look at: a plain figure of a person's size, to judge light, shadow and silhouette by. Used by tools/world/shots.ts --dummy.
import * as THREE from 'three'
import type { Ctx } from '../src/contract.ts'

let body: THREE.Group | null = null
export function dummy(ctx: Ctx, ahead = 4) {
  if (!body) {
    body = new THREE.Group()
    const cloth = new THREE.MeshStandardMaterial({ color: 0x6b7466, roughness: 0.8 }),
      skin = new THREE.MeshStandardMaterial({ color: 0x9aa79a, roughness: 0.55 })
    const add = (m: THREE.Material, r: number, h: number, x: number, y: number, tilt = 0) => {
      const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, h, 6, 16), m)
      o.position.set(x, y, 0)
      o.rotation.z = tilt
      o.castShadow = o.receiveShadow = true
      body!.add(o)
    }
    add(cloth, 0.2, 0.42, 0, 1.18)
    add(skin, 0.11, 0.06, 0, 1.68)
    for (const s of [-1, 1]) {
      add(cloth, 0.085, 0.7, 0.11 * s, 0.45)
      add(skin, 0.055, 0.55, 0.31 * s, 1.1, 0.14 * s)
    }
    ctx.scene.add(body)
    ctx.world.light(body)
  }
  const c = ctx.camera,
    at = new THREE.Vector3(0, 0, -1)
      .transformDirection(c.matrixWorld)
      .setY(0)
      .normalize()
      .multiplyScalar(ahead)
      .add(c.position)
  const floor = ctx.world.ray(at, new THREE.Vector3(0, -1, 0), 10)
  body.position.copy(floor ? floor.point : at)
  body.lookAt(c.position.x, body.position.y, c.position.z)
}
