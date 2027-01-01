import * as THREE from 'three'
import { CRANE } from './way.ts'

const NX = 16,
  NZ = 12

export class Sea {
  private readonly mesh: THREE.Mesh
  private readonly material: THREE.MeshStandardMaterial
  private readonly pos: THREE.BufferAttribute
  private readonly nor: THREE.BufferAttribute

  constructor(root: THREE.Object3D) {
    const { hatch } = CRANE,
      sea = new THREE.PlaneGeometry(hatch.w, hatch.d, NX, NZ)
    sea.rotateX(-Math.PI / 2)
    this.pos = sea.getAttribute('position') as THREE.BufferAttribute
    this.nor = sea.getAttribute('normal') as THREE.BufferAttribute
    this.material = new THREE.MeshStandardMaterial({
      color: 0x03080a,
      roughness: 0.07,
      metalness: 0,
      emissive: 0x031614,
      emissiveIntensity: 0,
    })
    this.material.name = 'stations:sea'
    this.mesh = new THREE.Mesh(sea, this.material)
    this.mesh.position.set(hatch.x, 0.012, 0)
    this.mesh.receiveShadow = true
    this.mesh.name = 'crane:sea'
    root.add(this.mesh)
  }

  frame(t: number, seen: boolean, stir: number, dome: number): void {
    this.mesh.visible = seen
    if (stir > 0.003 || seen) this.wave(t, stir, dome)
    this.material.emissiveIntensity = dome
  }

  private wave(t: number, stir: number, dome: number): void {
    const P = this.pos.array as Float32Array,
      N = this.nor.array as Float32Array
    for (let i = 0; i < P.length; i += 3) {
      const px = P[i],
        pz = P[i + 2],
        r = Math.hypot(px, pz) + 0.05,
        round = Math.exp(-r * r * 9),
        bulge = dome * 0.1 * round,
        c = Math.cos(r * 17 - t * 9) * 17 * 0.006 * stir - dome * 1.8 * r * round,
        c2 = Math.cos(px * 9 + t * 1.4) * 0.03,
        c3 = Math.cos(pz * 11 - t * 1.1) * 0.03
      P[i + 1] = Math.sin(r * 17 - t * 9) * 0.006 * stir + bulge
      const nx = -((c * px) / r + c2),
        nz = -((c * pz) / r + c3),
        l = Math.hypot(nx, 1, nz)
      N[i] = nx / l
      N[i + 1] = 1 / l
      N[i + 2] = nz / l
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true
  }
}
