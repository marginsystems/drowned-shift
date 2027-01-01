import * as THREE from 'three'
import type { BodyMesh, Close } from '../files.ts'
import type { Materials } from './materials.ts'
import type { Shown } from './shown.ts'
import { SEEN, type Sight } from './sight.ts'

const LATEST = 30

export class Batches {
  private readonly meshes: THREE.Mesh[] = []
  private readonly inst: Float32Array[] = []
  private readonly drawn: Uint8Array
  private readonly shaded: Uint8Array
  private readonly count: Uint8Array
  private readonly below: Uint8Array
  private readonly last: Uint8Array
  private readonly lods: number
  private readonly rough: number
  private readonly fine: number
  private readonly closest: number
  private readonly slots: number
  private readonly sight: Sight
  private readonly materials: Materials

  constructor(group: THREE.Group, bodies: readonly BodyMesh[][], slots: number, sight: Sight, materials: Materials) {
    this.slots = slots
    this.sight = sight
    this.materials = materials
    this.lods = bodies[0]?.length ?? 1
    this.rough = Math.max(1, this.lods - 1)
    this.fine = bodies.length * this.lods
    this.closest = this.fine + bodies.length * this.rough
    const all = this.closest + bodies.length * 2
    this.drawn = new Uint8Array(all)
    this.shaded = new Uint8Array(all)
    this.count = new Uint8Array(all)
    this.below = new Uint8Array(all)
    this.last = new Uint8Array(slots)
    for (const own of [true, false])
      bodies.forEach((levels, b) =>
        levels.forEach((l, i) => {
          if (own || i >= this.lods - this.rough)
            this.add(group, l.geometry, levels[0].material, own, `drowned-${b}-${i}${own ? '' : '-rough'}`)
        }),
      )
  }

  addClose(group: THREE.Group, b: number, c: Close, far: THREE.Material): void {
    this.add(group, c.near, c.material, true, `drowned-${b}-near`)
    this.add(group, c.far, far, true, `drowned-${b}-far`)
  }

  private add(to: THREE.Group, from: THREE.BufferGeometry, material: THREE.Material, own: boolean, name: string) {
    const g = new THREE.InstancedBufferGeometry()
    g.index = from.index
    const at = from.attributes
    g.setAttribute('position', at.position)
    g.setAttribute('normal', at.normal)
    g.setAttribute('uv', at.uv)
    g.setAttribute('boneAt', at.skinIndex)
    g.setAttribute('boneBy', at.skinWeight)
    g.setAttribute('piece', at._part ?? new THREE.BufferAttribute(new Uint8Array(at.position.count * 4), 4))
    const list = new Float32Array(this.slots * 4),
      one = new THREE.InstancedBufferAttribute(list, 4)
    one.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('one', one)
    g.instanceCount = 0
    const m = new THREE.Mesh(g, material),
      k = this.meshes.length
    m.frustumCulled = false
    m.castShadow = !own
    m.receiveShadow = true
    m.customDepthMaterial = this.materials.depth
    m.customDistanceMaterial = this.materials.distance
    m.name = name
    m.visible = false

    m.onBeforeRender = (_r, _s, camera) => {
      g.instanceCount = !this.count[k]
        ? 1
        : own === (camera === this.sight.camera)
          ? own
            ? this.count[k]
            : this.below[k]
          : 0
    }
    m.onBeforeShadow = (_r, _o, _c, light) => {
      g.instanceCount = !this.count[k] ? 1 : this.throwing(k, light)
    }
    m.onAfterRender = () => {
      if (this.drawn[k] < LATEST) this.drawn[k]++
    }
    m.onAfterShadow = () => {
      this.shaded[k] = 1
    }
    to.add(m)
    this.meshes.push(m)
    this.inst.push(list)
  }

  get hasClose(): boolean {
    return this.meshes.length > this.closest
  }

  closeIsReady(body: number): boolean {
    const k = this.closest + body * 2
    return !!this.drawn[k] && !!this.drawn[k + 1]
  }

  forgetDrawn(): void {
    this.drawn.fill(0)
    this.shaded.fill(0)
  }

  clear(): void {
    this.count.fill(0)
    this.below.fill(0)
  }

  level(s: number, dist: number, near: number): number {
    const was = this.last[s],
      to =
        dist < near * (was < 1 ? 1 + SEEN.keep : 1 - SEEN.keep)
          ? 0
          : dist < near * SEEN.second * (was < 2 ? 1 + SEEN.keep : 1 - SEEN.keep)
            ? 1
            : 2
    return (this.last[s] = Math.min(this.lods - 1, to))
  }

  putClose(s: number, z: Shown, cut: boolean, now: number, film: number): void {
    const k = this.closest + z.body * 2
    this.put(k, s, z, cut, now, film)
    this.put(k + 1, s, z, cut, now, film)
  }

  putPlain(s: number, z: Shown, cut: boolean, now: number, level: number): void {
    this.put(z.body * this.lods + level, s, z, cut, now, 0)
  }

  putRough(s: number, z: Shown, cut: boolean, now: number, level: number, mirrored: boolean): void {
    const k = this.fine + z.body * this.rough + Math.max(0, level - (this.lods - this.rough))
    this.put(k, s, z, cut, now, 0)
    if (mirrored) this.below[k]++
  }

  private put(k: number, s: number, z: Shown, cut: boolean, now: number, film: number) {
    const i = this.count[k]++ * 4,
      one = this.inst[k]
    one[i] = s + film * 0.4
    one[i + 1] = z.fade > 0 ? z.fade : -z.moon
    one[i + 2] = now + z.seed * 17
    one[i + 3] = Math.floor(z.seed * 255) + Math.min(1, z.wet) * 0.99
    if (cut) one[i + 3] += 256
  }

  show(closeOn: boolean): void {
    for (let k = 0; k < this.meshes.length; k++) {
      const m = this.meshes[k],
        g = m.geometry as THREE.InstancedBufferGeometry,
        a = g.getAttribute('one') as THREE.InstancedBufferAttribute
      let n = this.count[k]
      if (
        !n &&
        (k < this.closest || closeOn) &&
        (!this.drawn[k] || (m.castShadow && !this.shaded[k] && this.drawn[k] < LATEST))
      ) {
        n = 1
        const one = this.inst[k]
        one[0] = this.slots
        one[1] = one[2] = one[3] = 0
      }
      g.instanceCount = n
      m.visible = n > 0
      if (n) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, n * 4)
        a.needsUpdate = true
      }
    }
  }

  private throwing(k: number, light: THREE.Camera) {
    this.sight.turnLight(light)
    const one = this.inst[k]
    for (let i = this.count[k] - 1; i >= 0; i--) if (this.sight.throws(one[i * 4], light)) return i + 1
    return 0
  }
}
