// Every rigid piece of the part in one draw call. A piece stays an ordinary object in the scene graph, so that whoever moves
// it moves an object. Once per frame its place is copied into the batch.
import * as THREE from 'three'

/** ids are the shapes it can have, in the order of `forms`; form is the one it has now. */
export interface Piece { o: THREE.Object3D; forms: readonly THREE.BufferGeometry[]; ids: number[]; form: number; id: number; seen: boolean; at: THREE.Matrix4; dim: THREE.Color }

export class Batch {
  mesh: THREE.BatchedMesh | null = null
  private readonly pieces: Piece[] = []
  get placed(): readonly Piece[] { return this.pieces }
  constructor(private readonly material: THREE.Material, private readonly name: string, private readonly casts: boolean) {}
  /** From now on `o` is drawn as the first of these shapes. The same shape may be used by many. Only before seal(). */
  add(o: THREE.Object3D, ...forms: THREE.BufferGeometry[]): Piece {
    if (this.mesh) throw new Error(`stations: ${o.name} came too late for ${this.name}`)
    const p: Piece = { o, forms, ids: [], form: 0, id: -1, seen: true, at: new THREE.Matrix4(), dim: new THREE.Color(1, 1, 1) }
    this.pieces.push(p); return p
  }
  /** Gives a piece another one of its shapes. */
  turn(p: Piece, form: number) { if (p.form !== form) { p.form = form; this.mesh?.setGeometryIdAt(p.id, p.ids[form]) } }
  /** What the light of its own lamp is multiplied by, and what glows on it. 1 until somebody says otherwise. */
  dim(p: Piece, c: THREE.Color) { if (!p.dim.equals(c)) { p.dim.copy(c); this.mesh?.setColorAt(p.id, c) } }
  /** Copies all shapes to one place. They are not needed after this. */
  seal(root: THREE.Object3D) {
    const shapes = new Map<THREE.BufferGeometry, number>(); let points = 0, corners = 0
    for (const { forms } of this.pieces) for (const g of forms) if (!shapes.has(g)) { shapes.set(g, -1); points += g.getAttribute('position').count; corners += g.index!.count }
    if (!shapes.size) return
    const mesh = this.mesh = new THREE.BatchedMesh(this.pieces.length, points, corners, this.material)
    mesh.name = this.name; mesh.castShadow = this.casts; mesh.receiveShadow = true
    // Pieces move, so each is tested against the camera, and never the whole.
    mesh.frustumCulled = false; mesh.perObjectFrustumCulled = true
    for (const p of this.pieces) {
      for (const g of p.forms) { let shape = shapes.get(g)!; if (shape < 0) shapes.set(g, (shape = mesh.addGeometry(g))); p.ids.push(shape) }
      p.id = mesh.addInstance(p.ids[p.form]); mesh.setColorAt(p.id, p.dim)
    }
    for (const g of shapes.keys()) g.dispose()
    root.add(mesh); this.sync(root, true)
  }
  /** Follows the objects. The matrices below root must be up to date. */
  sync(root: THREE.Object3D, all = false) {
    const mesh = this.mesh; if (!mesh) return
    for (const p of this.pieces) {
      let seen = true; for (let o: THREE.Object3D | null = p.o; o && o !== root; o = o.parent) if (!o.visible) { seen = false; break }
      if (seen !== p.seen) { p.seen = seen; mesh.setVisibleAt(p.id, seen) }
      if (all || (seen && !p.at.equals(p.o.matrixWorld))) { p.at.copy(p.o.matrixWorld); mesh.setMatrixAt(p.id, p.at) }
    }
  }
}
