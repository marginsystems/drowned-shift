// How far bodies are in each other as they are drawn: the capsules one hits, of everyone who is up, against each other, against the player and against the walls.
import * as THREE from 'three'
import type { Player, World } from '../../src/contract.ts'
import { shapes, tip } from '../../src/zombies/hits.ts'
import { B, type Rig } from '../../src/zombies/motion.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'

const TRUNK = new Set<number>([B.head, B.neck, B.pelvis, B.spine2]),
  ARM = new Set<number>([B.armL, B.foreL, B.armR, B.foreR]),
  LEG = new Set<number>([B.thighL, B.calfL, B.thighR, B.calfR])
/** Closest distance between two segments. */
function apart(a: number[], b: number[]) {
  const ux = a[3] - a[0],
    uy = a[4] - a[1],
    uz = a[5] - a[2],
    vx = b[3] - b[0],
    vy = b[4] - b[1],
    vz = b[5] - b[2],
    wx = a[0] - b[0],
    wy = a[1] - b[1],
    wz = a[2] - b[2],
    A = ux * ux + uy * uy + uz * uz,
    E = vx * vx + vy * vy + vz * vz,
    F = vx * wx + vy * wy + vz * wz,
    C = ux * wx + uy * wy + uz * wz,
    K = ux * vx + uy * vy + uz * vz,
    n = A * E - K * K,
    c = (v: number) => Math.min(1, Math.max(0, v))
  let s = n > 1e-9 ? c((K * F - C * E) / n) : 0,
    t = E > 1e-9 ? (K * s + F) / E : 0
  if (t < 0) {
    t = 0
    s = A > 1e-9 ? c(-C / A) : 0
  } else if (t > 1) {
    t = 1
    s = A > 1e-9 ? c((K - C) / A) : 0
  }
  return Math.hypot(wx + ux * s - vx * t, wy + uy * s - vy * t, wz + uz * s - vz * t)
}
/** Of one kind of overlap: how deep, how often and for how long without a break. */
export class Tally {
  n = 0
  deep: number[] = []
  longest = 0
  private runs = new Map<string, number>()
  private seen = new Set<string>()
  readonly name: string
  readonly inside: number
  constructor(name: string, /** deeper than this counts as inside, metres */ inside: number) {
    this.name = name
    this.inside = inside
  }
  add(key: string, depth: number) {
    this.n++
    if (depth <= 0) return
    this.deep.push(depth)
    if (depth > this.inside) {
      const r = (this.runs.get(key) ?? 0) + 1
      this.runs.set(key, r)
      this.seen.add(key)
      this.longest = Math.max(this.longest, r / 60)
    }
  }
  /** The end of a step: whoever is out of the other now begins anew. */
  turn() {
    for (const k of this.runs.keys()) if (!this.seen.has(k)) this.runs.delete(k)
    this.seen.clear()
  }
  share(over = this.inside) {
    return this.deep.filter(d => d > over).length / Math.max(1, this.n)
  }
  get most() {
    return this.deep.reduce((a, b) => Math.max(a, b), 0)
  }
  toString() {
    return `${this.name}: ${(100 * this.share()).toFixed(2)} % deeper than ${Math.round(this.inside * 100)} cm (over 10 cm ${(100 * this.share(0.1)).toFixed(2)} %), deepest ${(this.most * 100).toFixed(0)} cm, longest ${this.longest.toFixed(2)} s [${this.n}]`
  }
}
export function overlaps() {
  const trunk = new Tally('trunk in trunk', 0.04),
    arm = new Tally('arm in trunk', 0.04),
    you = new Tally('trunk in the player', 0.04),
    eye = new Tally('anything at the eye', 0),
    wall = new Tally('hand, head or knee in a wall', 0.04),
    all = [trunk, arm, you, eye, wall],
    C = new Map<number, number[][]>(),
    from = new THREE.Vector3(),
    way = new THREE.Vector3()
  function caps(z: Drowned, rig: Rig) {
    const body = rig.bodies[z.body]
    return shapes.map(([b, to, r, share]) => {
      if (z.gone[b]) return []
      const e = tip(z, body, b, to, share)
      return [z.wp[b * 3], z.wp[b * 3 + 1], z.wp[b * 3 + 2], e[0], e[1], e[2], r * z.size * body.girth, b]
    })
  }
  return {
    trunk,
    arm,
    you,
    eye,
    wall,
    all,
    step(list: readonly Drowned[], rig: Rig, player: Player, world: World) {
      const up = list.filter(z => z.alive && z.mode >= Mode.Chase && !z.fall.on)
      C.clear()
      for (const z of up)
        C.set(
          z.id,
          caps(z, rig).filter(c => c.length),
        )
      const p = player.position,
        e = player.eye(new THREE.Vector3())
      for (const z of up) {
        const c = C.get(z.id)!
        for (const y of up) {
          if (
            y.id === z.id ||
            Math.hypot(y.position.x - z.position.x, y.position.z - z.position.z) > 1.3 ||
            Math.abs(y.position.y - z.position.y) > 1.2
          )
            continue
          const d = C.get(y.id)!
          let t = 0,
            a = 0
          for (const i of c)
            for (const j of d) {
              if (!TRUNK.has(j[7])) continue
              const k = TRUNK.has(i[7])
              if ((k && y.id < z.id) || (!k && !ARM.has(i[7]))) continue
              const deep = i[6] + j[6] - apart(i, j)
              if (k) t = Math.max(t, deep)
              else a = Math.max(a, deep)
            }
          if (y.id > z.id) trunk.add(`${z.id}/${y.id}`, t)
          arm.add(`${z.id}>${y.id}`, a)
        }
        if (Math.hypot(z.position.x - p.x, z.position.z - p.z) < 1.3 && Math.abs(z.position.y - p.y) < 1) {
          let t = 0,
            n = 0
          const at = [p.x, p.y + 0.2, p.z, p.x, p.y + 1.6, p.z],
            see = [e.x, e.y, e.z, e.x, e.y, e.z]
          for (const i of c) {
            if (TRUNK.has(i[7])) t = Math.max(t, i[6] + 0.2 - apart(i, at))
            n = Math.max(n, i[6] + 0.1 - apart(i, see))
          }
          you.add(`${z.id}`, t)
          eye.add(`${z.id}`, n)
        }
        let w = 0
        for (const i of c) {
          if (!(ARM.has(i[7]) || LEG.has(i[7]) || i[7] === B.head)) continue
          const o = (LEG.has(i[7]) ? B.pelvis : B.spine2) * 3
          from.set(z.wp[o], z.wp[o + 1], z.wp[o + 2])
          way.set(i[3], i[4], i[5]).sub(from)
          const l = way.length()
          if (l < 1e-3) continue
          const h = world.ray(from, way.multiplyScalar(1 / l), l)
          if (h && h.normal.y < 0.5) w = Math.max(w, l - h.distance)
        }
        wall.add(`${z.id}`, w)
      }
      for (const t of all) t.turn()
    },
  }
}
