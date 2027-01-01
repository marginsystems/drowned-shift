import * as THREE from 'three'
import { B } from '../bones.ts'
import type { Shown } from './shown.ts'
import type { Sight } from './sight.ts'

export type Ray = (from: THREE.Vector3, dir: THREE.Vector3, max: number) => { surface: string } | null

const WALL = { rays: 6, moved: 0.5, eye: 0.55, near: 2.5 }

const LOOKS: [number, number, 0 | 1][] = [
  [0, 0, 0],
  [0, 0, 1],
  [1, 1, 0],
  [-1, -1, 0],
  [1, -1, 0],
  [-1, 1, 0],
  [0, 0.5, 0],
  [0, -0.5, 0],
  [0, 0.5, 1],
  [0, -0.5, 1],
  [1, 1, 1],
  [-1, -1, 1],
]

const FROM = new THREE.Vector3(),
  TO = new THREE.Vector3()

export class Walls {
  ray: Ray | null = null
  readonly behind: Uint8Array
  private readonly who: Float64Array
  private readonly asked: Uint8Array
  private readonly was: Float32Array
  private readonly sight: Sight
  private next = 0

  constructor(slots: number, sight: Sight) {
    this.who = new Float64Array(slots).fill(-1)
    this.behind = new Uint8Array(slots)
    this.asked = new Uint8Array(slots)
    this.was = new Float32Array(slots * 6)
    this.sight = sight
  }

  look(list: readonly Shown[], used: number): void {
    for (let s = 0; s < used; s++)
      if (list[s].body < 0 || this.who[s] !== list[s].seed || this.moved(s)) {
        this.who[s] = -1
        this.behind[s] = this.asked[s] = 0
      }
    const { ball, at } = this.sight
    let rays = this.ray ? WALL.rays : 0
    for (let n = 0; n < used && rays > 0; n++) {
      const s = (this.next = (this.next + 1) % used),
        z = list[s]
      if (z.body < 0 || !this.sight.inView[s] || this.behind[s] || (this.who[s] === z.seed && !this.asked[s])) continue
      const x = ball[s * 4] - at.x,
        d = ball[s * 4 + 2] - at.z,
        far = Math.hypot(x, d)
      if (far < WALL.near) continue
      if (this.who[s] !== z.seed) this.remember(s, z.seed)
      rays = this.ask(s, z, -d / far, x / far, rays)
      if (rays <= 0) this.next = (s + used - 1) % used
    }
  }

  private moved(s: number) {
    const w = this.was,
      { ball, at } = this.sight,
      i = s * 6,
      b = s * 4
    return (
      Math.abs(w[i] - at.x) + Math.abs(w[i + 1] - at.y) + Math.abs(w[i + 2] - at.z) > WALL.moved ||
      Math.abs(w[i + 3] - ball[b]) + Math.abs(w[i + 4] - ball[b + 1]) + Math.abs(w[i + 5] - ball[b + 2]) > WALL.moved
    )
  }

  private remember(s: number, seed: number) {
    const w = this.was,
      { ball, at } = this.sight,
      i = s * 6,
      b = s * 4
    this.who[s] = seed
    w[i] = at.x
    w[i + 1] = at.y
    w[i + 2] = at.z
    w[i + 3] = ball[b]
    w[i + 4] = ball[b + 1]
    w[i + 5] = ball[b + 2]
    this.asked[s] = 0
  }

  private ask(s: number, z: Shown, sx: number, sz: number, rays: number) {
    const { ball, at } = this.sight
    while (rays > 0) {
      const [e, side, low] = LOOKS[this.asked[s]],
        j = low ? 0 : B.head * 3,
        r = ball[s * 4 + 3] + WALL.moved
      rays--
      const aim = z.gone[B.pelvis] ? 0 : j
      FROM.set(at.x + sx * e * WALL.eye, at.y, at.z + sz * e * WALL.eye)
      TO.set(z.wp[aim] + sx * side * r, z.wp[aim + 1], z.wp[aim + 2] + sz * side * r).sub(FROM)
      const l = TO.length(),
        hit = this.ray!(FROM, TO.multiplyScalar(1 / l), l)
      if (!hit || (hit.surface !== 'brick' && hit.surface !== 'concrete')) {
        this.asked[s] = 0
        break
      }
      if (++this.asked[s] === LOOKS.length) {
        this.behind[s] = 1
        break
      }
    }
    return rays
  }
}
