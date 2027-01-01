import * as THREE from 'three'
import { FAR, farther } from './far.ts'

export interface Piece {
  o: THREE.Object3D
  forms: readonly THREE.BufferGeometry[]
  lean: (THREE.BufferGeometry | null)[]
  far: boolean
  covered: boolean
  ids: number[]
  leanIds: number[]
  form: number
  measured: number
  mesh: THREE.BatchedMesh | null
  id: number
  seen: boolean
  at: THREE.Matrix4
  dim: THREE.Color
}

interface Loose {
  mesh: THREE.Mesh
  full: THREE.BufferGeometry
  lean: THREE.BufferGeometry
  ball: THREE.Sphere
}

export interface Group {
  name: string
  mesh: THREE.BatchedMesh
  pieces: Piece[]
  ball: THREE.Sphere
  shows: boolean
}

const ball = new THREE.Sphere()

export const drawn = (p: Piece): THREE.BufferGeometry => (p.far ? p.lean[p.form] : null) ?? p.forms[p.form]

export class Batch {
  readonly groups: Group[] = []
  readonly loose: Loose[] = []
  private sealed = false
  private readonly pieces: Piece[] = []
  get placed(): readonly Piece[] {
    return this.pieces
  }
  private readonly material: THREE.Material
  private readonly name: string
  private readonly casts: boolean
  constructor(material: THREE.Material, name: string, casts: boolean) {
    this.material = material
    this.name = name
    this.casts = casts
  }

  add(o: THREE.Object3D, ...forms: THREE.BufferGeometry[]): Piece {
    if (this.sealed) throw new Error(`stations: ${o.name} came too late for ${this.name}`)
    const p: Piece = {
      o,
      forms,
      lean: [],
      far: false,
      covered: false,
      ids: [],
      leanIds: [],
      form: 0,
      measured: 0,
      mesh: null,
      id: -1,
      seen: true,
      at: new THREE.Matrix4(),
      dim: new THREE.Color(1, 1, 1),
    }
    this.pieces.push(p)
    return p
  }

  ease(mesh: THREE.Mesh, lean: THREE.BufferGeometry, ball: THREE.Sphere): void {
    this.loose.push({ mesh, full: mesh.geometry, lean, ball })
  }

  turn(p: Piece, form: number): void {
    if (p.form !== form) {
      p.form = form
      p.mesh?.setGeometryIdAt(p.id, (p.far ? p.leanIds : p.ids)[form])
    }
  }

  dim(p: Piece, c: THREE.Color): void {
    if (!p.dim.equals(c)) {
      p.dim.copy(c)
      p.mesh?.setColorAt(p.id, c)
    }
  }

  seal(root: THREE.Object3D, place: (top: THREE.Object3D) => string): void {
    this.sealed = true
    const by = new Map<string, Piece[]>()
    for (const p of this.pieces) {
      let top = p.o
      while (top.parent && top.parent !== root) top = top.parent
      const k = place(top),
        all = by.get(k)
      if (all) all.push(p)
      else by.set(k, [p])
    }
    for (const [name, pieces] of by) {
      const shapes = new Map<THREE.BufferGeometry, number>(),
        lean = new Map<THREE.BufferGeometry, THREE.BufferGeometry | null>()
      let points = 0,
        corners = 0
      const more = (g: THREE.BufferGeometry) => {
        shapes.set(g, -1)
        points += g.getAttribute('position').count
        corners += g.index!.count
      }
      for (const p of pieces)
        for (const g of p.forms) {
          if (!shapes.has(g)) {
            more(g)
            const far: THREE.BufferGeometry | null = this.casts
              ? ((g.userData.far as THREE.BufferGeometry | undefined) ?? farther(g))
              : null
            lean.set(g, far)
            if (far) more(far)
          }
          p.lean.push(lean.get(g)!)
        }
      const mesh = new THREE.BatchedMesh(pieces.length, points, corners, this.material)
      mesh.name = `${this.name}:${name}`
      mesh.castShadow = this.casts
      mesh.receiveShadow = true
      for (const p of pieces) {
        const id = (g: THREE.BufferGeometry) => {
          let shape = shapes.get(g)!
          if (shape < 0) shapes.set(g, (shape = mesh.addGeometry(g)))
          return shape
        }
        p.forms.forEach((g, i) => {
          p.ids.push(id(g))
          p.leanIds.push(p.lean[i] ? id(p.lean[i]) : p.ids[i])
        })
        p.mesh = mesh
        p.id = mesh.addInstance(p.ids[p.form])
        mesh.setColorAt(p.id, p.dim)
      }

      mesh.frustumCulled = mesh.perObjectFrustumCulled = true
      mesh.boundingSphere = new THREE.Sphere()
      this.groups.push({ name, mesh, pieces, ball: mesh.boundingSphere, shows: true })
      root.add(mesh)
    }
    for (const p of this.pieces) {
      for (const g of p.forms) g.dispose()
      for (const g of p.lean) g?.dispose()
    }
    this.sync(root, true)
  }

  near(eye: THREE.Vector3): void {
    for (const g of this.groups)
      for (const p of g.pieces) {
        if (!p.seen || p.leanIds[p.form] === p.ids[p.form]) continue
        ball.copy(p.forms[p.form].boundingSphere!).applyMatrix4(p.at)
        const far = p.covered || ball.distanceToPoint(eye) > (p.far ? FAR.until : FAR.from)
        if (far !== p.far) {
          p.far = far
          g.mesh.setGeometryIdAt(p.id, (far ? p.leanIds : p.ids)[p.form])
        }
      }
    for (const l of this.loose)
      l.mesh.geometry =
        ball.copy(l.ball).applyMatrix4(l.mesh.matrixWorld).distanceToPoint(eye) >
        (l.mesh.geometry === l.lean ? FAR.until : FAR.from)
          ? l.lean
          : l.full
  }

  sync(root: THREE.Object3D, all = false): void {
    for (const g of this.groups) {
      let moved = all
      for (const p of g.pieces) {
        let seen = true
        for (let o: THREE.Object3D | null = p.o; o && o !== root; o = o.parent)
          if (!o.visible) {
            seen = false
            break
          }
        if (seen !== p.seen) {
          p.seen = seen
          g.mesh.setVisibleAt(p.id, seen)
          moved = true
        }
        if (all || (seen && !p.at.equals(p.o.matrixWorld))) {
          p.at.copy(p.o.matrixWorld)
          g.mesh.setMatrixAt(p.id, p.at)
          moved = true
        }
        if (p.measured !== p.form) {
          p.measured = p.form
          moved = true
        }
      }
      if (!moved) continue
      g.ball.makeEmpty()
      g.shows = false
      for (const p of g.pieces)
        if (p.seen) {
          ball.copy(p.forms[p.form].boundingSphere!).applyMatrix4(p.at)
          if (g.shows) g.ball.union(ball)
          else g.ball.copy(ball)
          g.shows = true
        }
      g.mesh.visible = g.shows
    }
  }
}
