import * as THREE from 'three'
import { MAX_BOARDS, type Ctx, type WindowSpot } from '../../contract.ts'
import { clamp, smooth } from '../build.ts'
import type { Look } from '../materials.ts'
import { anchor, facing, show, wallAt } from '../place.ts'
import { planksOf } from './layout.ts'
import { At, held, HELD, SPLIT, type Body, type Plank } from './plank.ts'
import { PULL, reach, type Grip, type Held, type Pull } from './reach.ts'
import { timber } from './shape.ts'

const v = new THREE.Vector3(),
  f = new THREE.Vector3(),
  Y = new THREE.Vector3(0, 1, 0),
  turn = new THREE.Matrix4()

function marks(g: THREE.BufferGeometry, planks: readonly Plank[], p: readonly number[], index: number): void {
  const timber = new Uint16Array(p.length / 3)
  for (const k of planks) timber.fill(index * MAX_BOARDS + k.i, k.start, k.start + k.parts[5])
  g.setAttribute('timber', new THREE.BufferAttribute(timber, 1))

  const holes = new Float32Array(timber.length * 4),
    edge = new Float32Array(timber.length * 2)
  for (const k of planks) {
    for (let i = 0; i < k.parts[3]; i++) {
      const j = k.start + i,
        x = p[j * 3],
        y = p[j * 3 + 1]
      const a = i < k.parts[1] ? 0 : 2
      for (let b = 0; b < 2; b++) {
        const nail = k.nails[a + b]
        holes[j * 4 + b * 2] = x - nail[0]
        holes[j * 4 + b * 2 + 1] = y - nail[1]
      }
      edge[j * 2] = y
      edge[j * 2 + 1] = k.high / 2
    }
  }
  g.setAttribute('holes', new THREE.BufferAttribute(holes, 4))
  g.setAttribute('across', new THREE.BufferAttribute(edge, 2))
}

export class Window {
  readonly root: THREE.Group
  readonly mesh: THREE.Mesh
  readonly planks: readonly Plank[]

  strain = 0
  rattle = 0
  pull: Pull = PULL.walk

  strain0 = 0
  rattle0 = 0
  readonly near: THREE.Vector3

  readonly grip: Grip
  readonly hand = reach()
  readonly hand0 = reach()

  readonly top: number

  readonly told: Held = {
    on: [0, 0],
    at: [new THREE.Vector3(), new THREE.Vector3()],
    turn: [new THREE.Quaternion(), new THREE.Quaternion()],
  }
  private readonly rest: Float32Array
  private readonly restN: Float32Array
  private readonly pos: THREE.BufferAttribute
  private readonly nor: THREE.BufferAttribute
  readonly spot: WindowSpot
  readonly index: number
  constructor(ctx: Ctx, look: Look, material: THREE.Material, spot: WindowSpot, index: number) {
    this.spot = spot
    this.index = index
    this.root = anchor(spot, `boards:${spot.id}`)
    const side = spot.width / 2 + 0.12,
      wall = Math.max(wallAt(ctx.world, spot, side, spot.sill + 0.5), wallAt(ctx.world, spot, -side, spot.sill + 0.5))

    const up = ctx.world.ray(v.copy(spot.position).setY(spot.position.y + spot.sill + 0.2), Y, 2.4),
      top = spot.sill + (up ? 0.2 + up.distance : 1.25)
    this.top = top
    this.near = spot.position.clone().addScaledVector(facing(spot.yaw, f), wall)
    this.grip = {
      ...reach(),
      id: spot.id,
      root: this.root,
      at: [new THREE.Vector3(), new THREE.Vector3()],
      q: [new THREE.Quaternion(), new THREE.Quaternion()],
    }
    const out = timber()
    this.planks = planksOf(spot, index, top, wall, out)
    this.rest = new Float32Array(out.p)
    this.restN = new Float32Array(out.n)
    const g = new THREE.BufferGeometry()
    marks(g, this.planks, out.p, index)
    g.setAttribute(
      'position',
      (this.pos = new THREE.BufferAttribute(new Float32Array(out.p), 3).setUsage(THREE.DynamicDrawUsage)),
    )
    g.setAttribute(
      'normal',
      (this.nor = new THREE.BufferAttribute(new Float32Array(out.n), 3).setUsage(THREE.DynamicDrawUsage)),
    )
    g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 4))
    g.setAttribute('kind', new THREE.Float32BufferAttribute(out.k, 1))
    g.setIndex(out.i)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, spot.sill * 0.6, 0.4), 3)
    this.mesh = new THREE.Mesh(g, material)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.name = this.root.name
    const lean = new THREE.BufferGeometry()
    for (const [name, a] of Object.entries(g.attributes)) lean.setAttribute(name, a)
    lean.setIndex(out.far)
    lean.boundingSphere = g.boundingSphere
    look.solid.ease(
      this.mesh,
      lean,
      new THREE.Sphere(new THREE.Vector3(0, (spot.sill + top) / 2, wall), spot.width / 2),
    )
    this.root.add(this.mesh)
    show(look, this.root)
  }
  get count(): number {
    let c = 0
    for (const p of this.planks) if (p.state === At.On || (p.state === At.Hands && p.auto)) c++
    return c
  }

  write(k: Plank): void {
    const { body, crack, bend, start: s, parts: p } = k,
      far = k.long - Math.abs(crack + (k.end * k.long) / 2),
      out = held(k.seat) * HELD.nail
    const large = k.state !== At.Off ? body : null,
      small = large || k.apart ? k.stub : null

    const tuck = k.apart ? 0 : 1 - smooth(k.strain, SPLIT - 0.08, SPLIT)
    this.piece(s, s + p[0], small, k.middle, 0, 1, 0, 0, 0, 0)
    this.piece(s + p[0], s + p[1], small, k.middle, 0, 1, 0, 0, 0, -k.end * tuck)
    this.piece(s + p[1], s + p[2], large, 0, crack, k.end, far, bend, 0, 0)
    this.piece(s + p[2], s + p[3], large, 0, crack, k.end, far, bend, 0, k.end * tuck)
    this.piece(s + p[3], s + p[4], small, k.middle, 0, 1, 0, 0, out, 0)
    this.piece(s + p[4], s + p[5], large, 0, crack, k.end, far, bend, out, 0)
  }
  private piece(
    from: number,
    to: number,
    b: Body | null,
    middle: number,
    crack: number,
    end: number,
    far: number,
    bend: number,
    out: number,
    tuck: number,
  ): void {
    const P = this.pos.array as Float32Array,
      N = this.nor.array as Float32Array,
      R = this.rest,
      RN = this.restN
    if (!b) {
      P.fill(0, from * 3, to * 3)
      return
    }

    const e = turn.makeRotationFromQuaternion(b.q).elements,
      [a, d, g, , h, j, l, , o, r, t] = e,
      X0 = b.pos.x,
      Y0 = b.pos.y,
      Z0 = b.pos.z,
      thin = 1 - 0.35 * Math.abs(tuck),
      tall = 0.6 + 0.4 * thin,
      shift = tuck * 0.006 - middle,
      bent = far > 0 && bend !== 0
    for (let i = from * 3, last = to * 3; i < last; i += 3) {
      const x = R[i] + shift,
        y = R[i + 1] * tall
      let z = R[i + 2] * thin + out,
        nx = RN[i],
        ny = RN[i + 1],
        nz = RN[i + 2]
      if (bent) {
        const u = clamp(((R[i] - crack) * end) / far)
        z += bend * 4 * u * (1 - u)
        nx -= (nz * bend * 4 * (1 - 2 * u) * end) / far
        const k = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
        nx *= k
        ny *= k
        nz *= k
      }
      P[i] = a * x + h * y + o * z + X0
      P[i + 1] = d * x + j * y + r * z + Y0
      P[i + 2] = g * x + l * y + t * z + Z0
      N[i] = a * nx + h * ny + o * nz
      N[i + 1] = d * nx + j * ny + r * nz
      N[i + 2] = g * nx + l * ny + t * nz
    }
  }
  flush(): void {
    this.pos.needsUpdate = this.nor.needsUpdate = true
  }
}
