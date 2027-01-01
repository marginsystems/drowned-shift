import * as THREE from 'three'
import { B } from './bones.ts'
import { SHAPES } from './face.ts'
import type { BodyMesh, Close } from './files.ts'
import type { Rig } from './motion.ts'
import { STIFF, worn } from './outfits.ts'
import type { Drowned } from './sim/drowned.ts'
import { Skin } from './skin.ts'
import { Tears } from './tears.ts'
import { WOUNDS } from './tuning.ts'
import { Batches } from './view/batches.ts'
import { Closest } from './view/closest.ts'
import { Contact, type Skins, type SurfaceHit } from './view/contact.ts'
import { CUT, EYES, FACE, HURT, JOINTS, MOUTH, RIM, WIDE, WORN } from './view/layout.ts'
import { Materials } from './view/materials.ts'
import { palette } from './view/palette.ts'
import type { Shown } from './view/shown.ts'
import { Sight } from './view/sight.ts'
import { Walls, type Ray } from './view/walls.ts'
import { filmAt } from './view/water.ts'
import { EACH, GRID } from './wounds.ts'

export type { Shown }

const SEARCH = 2

export class View {
  readonly group = new THREE.Group()
  readonly data: Float32Array
  readonly map: THREE.DataTexture
  readonly tears: Tears
  closeOn = false
  private readonly rig: Rig
  private readonly bodies: readonly BodyMesh[][]
  private readonly slots: number
  private readonly skins: Skins
  private readonly sight: Sight
  private readonly walls: Walls
  private readonly materials: Materials
  private readonly batches: Batches
  private readonly closest: Closest
  private readonly contact: Contact

  constructor(rig: Rig, bodies: readonly BodyMesh[][], slots: number) {
    this.rig = rig
    this.bodies = bodies
    this.slots = slots
    this.data = new Float32Array(WIDE * 4 * (slots + 1))
    this.map = new THREE.DataTexture(this.data, WIDE, slots + 1, THREE.RGBAFormat, THREE.FloatType)
    this.map.minFilter = this.map.magFilter = THREE.NearestFilter
    this.map.needsUpdate = true
    this.group.name = 'drowned'
    this.materials = new Materials(
      this.map,
      bodies.map(levels => levels[0].material),
    )
    this.sight = new Sight(slots)
    this.walls = new Walls(slots, this.sight)
    this.batches = new Batches(this.group, bodies, slots, this.sight, this.materials)
    this.closest = new Closest(slots, this.sight, this.walls, this.batches)
    this.tears = new Tears(slots)
    this.skins = { plain: bodies.map(levels => new Skin(levels[0].geometry, JOINTS)), far: [], near: [] }
    this.contact = new Contact(rig, this.skins, this.closest.bodies)
    this.batches.show(this.closeOn)
  }

  get mats(): readonly THREE.MeshStandardMaterial[] {
    return this.materials.lit
  }

  get sheet(): { value: THREE.DataArrayTexture } {
    return this.materials.sheet
  }

  get fineOn(): { value: number } {
    return this.materials.fineOn
  }

  get ray(): Ray | null {
    return this.walls.ray
  }

  set ray(ray: Ray | null) {
    this.walls.ray = ray
  }

  refine(list: Close[]): THREE.Group {
    if (list.length !== this.bodies.length)
      throw new Error(`${list.length} close versions for ${this.bodies.length} bodies`)
    const all = new THREE.Group()
    all.name = 'drowned-close'
    this.skins.far = list.map(c => new Skin(c.far, JOINTS))
    this.skins.near = list.map(c => new Skin(c.near, JOINTS))
    list.forEach((c, b) => {
      this.materials.dressClose(c, b)
      this.batches.addClose(all, b, c, this.bodies[b][0].material)
    })
    this.group.add(all)
    this.batches.show(this.closeOn)
    return all
  }

  warm(): void {
    this.tears.warm()
    this.batches.forgetDrawn()
  }

  free(): void {
    this.materials.freeClose()
  }

  forgetContact(): void {
    this.contact.forget()
  }

  surfaceRay(
    list: readonly Drowned[],
    tick: number,
    o: THREE.Vector3,
    dir: THREE.Vector3,
    max: number,
  ): SurfaceHit | null {
    return this.contact.ray(list, tick, o, dir, max)
  }

  frame(list: readonly Shown[], alpha: number, camera: THREE.Camera, near: number, now: number, gore = true): void {
    this.contact.forget()
    this.contact.showCuts = gore
    this.batches.clear()
    this.sight.from(camera)
    const used = this.write(list, alpha, gore)
    this.walls.look(list, used)
    this.closest.pick(list, used, this.closeOn && this.batches.hasClose)
    this.tears.begin()
    for (let turn = 0; turn < 2; turn++)
      for (let s = 0; s < used; s++) {
        const mirrored = this.sight.inMirror[s] === 1 && !this.walls.behind[s]
        if (list[s].body >= 0 && mirrored === (turn === 0)) this.draw(s, list[s], mirrored, near, now, gore)
      }
    this.tears.finish()
    if (used) this.map.needsUpdate = true
    this.batches.show(this.closeOn)
  }

  private write(list: readonly Shown[], alpha: number, gore: boolean) {
    let used = 0,
      search = SEARCH
    for (let s = 0; s < list.length && s < this.slots; s++) {
      const z = list[s]
      if (z.body < 0) continue
      const row = s * WIDE * 4,
        reach = palette(this.rig, z, alpha, gore, this.data, row)
      used = s + 1
      if (gore && z.wounds.fresh && search-- > 0) this.settle(z, row)
      this.wear(z, row, alpha, gore)
      this.sight.place(s, z.wp[0], z.wp[1], z.wp[2], reach)
    }
    return used
  }

  private settle(z: Shown, row: number) {
    const wear = worn(z.body, z.outfit)
    z.wounds.settle(this.skins.plain[z.body], this.data, row, this.rig.bodies[z.body].rest, z.size, wear.texels)
  }

  private wear(z: Shown, row: number, alpha: number, gore: boolean) {
    const d = this.data,
      at = row + HURT * 4,
      eyes = row + EYES * 4,
      wear = worn(z.body, z.outfit),
      f = z.face
    if (gore) z.wounds.put(d, at, alpha)
    else d.fill(0, at, at + (WOUNDS * EACH + GRID) * 4)
    d.set(wear.texels, row + WORN * 4)
    d[eyes] = z.gaze ? z.gaze[0] : 0
    d[eyes + 1] = z.gaze ? z.gaze[1] : 0
    d[eyes + 2] = gore ? wear.spill : 0
    d[eyes + 3] = this.rig.bodies[z.body].rest[MOUTH]
    for (let k = 0; k < SHAPES.length; k++) d[row + FACE * 4 + k] = f ? f.was[k] + (f.now[k] - f.was[k]) * alpha : 0
  }

  private draw(s: number, z: Shown, mirrored: boolean, near: number, now: number, gore: boolean) {
    const dist = this.sight.distance(s),
      level = this.batches.level(s, dist, near),
      cut = this.data[(s * WIDE + RIM) * 4 + 7] !== 0,
      close = this.closest.picked[s] === 1,
      seen = this.sight.inView[s] === 1 && !this.walls.behind[s]
    if (gore && z.wounds.count && !z.gone[B.pelvis] && !z.fade && (seen || mirrored) && (!level || close))
      this.tear(s, z, close)
    if (close) this.batches.putClose(s, z, cut, now, filmAt(dist))
    else if (seen) this.batches.putPlain(s, z, cut, now, level)
    this.batches.putRough(s, z, cut, now, level, mirrored)
  }

  private tear(s: number, z: Shown, close: boolean) {
    const row = s * WIDE * 4,
      skin = (close ? this.skins.far : this.skins.plain)[z.body]
    this.tears.apply(
      s,
      skin,
      this.data,
      row,
      row + HURT * 4,
      row + CUT * 4,
      z.wounds,
      worn(z.body, z.outfit).texels,
      STIFF[z.body],
    )
  }
}
