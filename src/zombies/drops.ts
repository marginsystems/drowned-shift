// Water that falls off them. A drop gathers at the end of a finger, at the chin, at a hem, at the end of a rope, of weed or of wet hair, hangs there and grows,
// lets go with the speed its place had, and falls to the floor. Only for the eye: nothing in the run asks for a drop, and none of them takes a number from its dice.
// Plain arrays from the beginning, and nothing to do while nobody is near.
import * as THREE from 'three'
import { STEP } from '../contract.ts'
import { B, BONES, type Body, long, rotate } from './motion.ts'
import { PIECE, worn } from './outfits.ts'

/** near: for how many at most, the nearest ones. within: metres from the eye, and over the last `fade` of them they grow smaller. every: seconds from one drop to the next at one place.
 *  r: how large one gets, the radius in metres. blur: for how much of a picture's time its way is drawn, and for how many seconds at most. fast: m/s, no arm throws one faster. */
export const DROPS = {
  near: 5,
  within: 4.5,
  fade: 1,
  every: [1.6, 5],
  r: [0.0016, 0.003],
  falling: 96,
  blur: 0.5,
  most: 0.01,
  fast: 6,
  g: 9.81,
} as const
/** What makes a drop water and not a bead: one sees through it, and as a lens it turns things round, so its lower edge holds the light from above and its upper one is dark. One small point
 *  of the lamp on top of that. All of it is a share of the light there is where it hangs, which is taken as something that faces up would get it: so none is ever brighter than a white thing there. */
export const GLASS = { body: 0.05, edge: 0.5, point: 0.9, clear: 0.3 } as const
// Each is a flat piece that faces the eye, and how round it is comes from the place on it: smooth from as near as one likes, and two triangles, while a ball of
// some hundred tiny ones is shaded once for each of them.
const NORMAL = `vec2 disc = vUv_ * 2.0 - 1.0; float out_ = length(disc), soft = max(fwidth(out_), 1e-3); if (out_ >= 1.0) discard;
  #include <normal_fragment_begin>
  vec3 over = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), up_ = normalize(vUp_), round_ = normalize(cross(up_, normal) * disc.x + up_ * disc.y + normal * sqrt(1.0 - out_ * out_)); normal = normalize(over + round_ * 0.35);`
const WATER = `{ vec3 lamp = min((reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(material.diffuseColor, vec3(1e-3)), vec3(8.0)); float up = dot(round_, over), rim = 1.0 - clamp(round_.z, 0.0, 1.0);
  float low = smoothstep(0.1, 0.95, -up), spot = smoothstep(0.86, 0.97, dot(round_, normalize(over + vec3(-0.45, 0.0, 0.9)))), lit = ${GLASS.body} + ${GLASS.edge} * low + ${GLASS.point} * spot;
  outgoingLight = lamp * min(1.0, lit); diffuseColor.a = clamp(${GLASS.clear} + 0.55 * rim * rim + 0.5 * low + spot, 0.0, 0.95) * min(1.0, (1.0 - out_) / soft); }
  #include <opaque_fragment>`
/** One place where water gathers: the joint it hangs on (from BONES on: a swing), the piece it belongs to, and corners of the body, three numbers each. Where there are several of them,
 *  as round the tip of a finger, it is the one that is lowest as a drop begins. */
export interface Place {
  joint: number
  at: Float32Array
  piece: number
}
export const PLACES = 32
/** How far apart two places on one swing are at least, in metres, and how many there are: a hem is wide, a rope has one end. */
const APART = 0.07,
  ENDS = 3
const FRESH = 30

/** Finds them in the finest version of a body. */
export function placesOf(body: Body, g: THREE.BufferGeometry): Place[] {
  const at = g.attributes.position,
    joint = g.attributes.skinIndex,
    by = g.attributes.skinWeight,
    part = g.attributes._part,
    out: Place[] = []
  if (!joint || !by) return out
  const main = new Int16Array(at.count)
  for (let i = 0; i < at.count; i++) {
    let most = 0
    main[i] = -1
    for (let k = 0; k < 4; k++) {
      const w = by.getComponent(i, k)
      if (w > most) {
        most = w
        main[i] = joint.getComponent(i, k)
      }
    }
  }
  const piece = (i: number) => (part ? part.getComponent(i, 3) : 0),
    add = (...list: number[]) => {
      if (out.length < PLACES)
        out.push({
          joint: main[list[0]],
          at: Float32Array.from(list.flatMap(i => [at.getX(i), at.getY(i), at.getZ(i)])),
          piece: piece(list[0]),
        })
    }
  const best = (j: number, x: number, y: number, z: number, far: (i: number) => boolean) => {
    let k = -1,
      top = -Infinity
    for (let i = 0; i < at.count; i++)
      if (main[i] === j && far(i)) {
        const v = at.getX(i) * x + at.getY(i) * y + at.getZ(i) * z
        if (v > top) {
          top = v
          k = i
        }
      }
    return k
  }
  const bare = (i: number) => piece(i) === PIECE.rest
  for (const f of [
    B.indexL,
    B.middleL,
    B.ringL,
    B.pinkyL,
    B.thumbL,
    B.indexR,
    B.middleR,
    B.ringR,
    B.pinkyR,
    B.thumbR,
  ]) {
    const a = f * 3,
      r = body.rest,
      X = r[a + 3] - r[a],
      Y = r[a + 4] - r[a + 1],
      Z = r[a + 5] - r[a + 2],
      l = long(X, Y, Z) || 1,
      tip = best(f + 1, X, Y, Z, () => true)
    if (tip < 0) continue
    const round = [tip]
    for (const [x, y, z] of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ]) {
      const i = best(f + 1, X / l + x * 0.8, Y / l + y * 0.8, Z / l + z * 0.8, () => true)
      if (!round.includes(i)) round.push(i)
    }
    add(...round)
  }
  if (!body.swings.some(s => s.name === 'beard')) {
    const i = best(B.jaw, 0, -1, 0, bare)
    if (i >= 0) add(i)
  } // a beard takes the water of the chin
  body.swings.forEach((s, k) => {
    if (body.swings.some(o => o.on === BONES + k)) return // another one hangs on its end
    const had: number[] = []
    for (let n = 0; n < (s.hem ? ENDS : s.name.startsWith('weed') ? 2 : 1); n++) {
      const i = best(BONES + k, 0, -1, 0, i =>
        had.every(h => long(at.getX(i) - at.getX(h), at.getY(i) - at.getY(h), at.getZ(i) - at.getZ(h)) > APART),
      )
      if (i < 0) break
      had.push(i)
      add(i)
    }
  })
  return out
}

/** What a drop needs to know of the one it falls from. */
export interface Wet {
  id: number
  body: number
  outfit: number
  size: number
  fade: number
  wet: number
  position: { y: number }
  wq: Float32Array
  wp: Float32Array
  gone: Float32Array
  swings: { wq: Float32Array }
}

/** Three numbers from 0 to 1 that belong to a place on somebody, always the same ones. */
function own(a: number, b: number, c: number) {
  let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b) ^ Math.imul(c + 1, 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

const R = new Float32Array(3),
  O = new Float32Array(3),
  L = new Float32Array(3),
  part = (x: number) => Math.min(1, Math.max(0, x))
/** Where a corner of the body is that hangs on one joint alone, as view.ts draws it. */
export function whereIs(z: Wet, body: Body, build: Float32Array, p: Place, k: number, out: Float32Array, o: number) {
  const s = p.joint - BONES,
    h = s < 0 ? null : body.swings[s],
    up = h && h.on >= BONES ? body.swings[h.on - BONES] : null,
    b = up ? up.on : h ? h.on : p.joint,
    g = z.size * build[b],
    j = b * 3,
    first = up ?? h,
    c = k * 3
  const X = p.at[c],
    Y = p.at[c + 1],
    Z = p.at[c + 2],
    ax = first ? first.at[0] : X,
    ay = first ? first.at[1] : Y,
    az = first ? first.at[2] : Z
  rotate(z.wq, b * 4, (ax - body.rest[j]) * g, (ay - body.rest[j + 1]) * g, (az - body.rest[j + 2]) * g, O, 0)
  O[0] += z.wp[j]
  O[1] += z.wp[j + 1]
  O[2] += z.wp[j + 2]
  if (up && h) {
    rotate(
      z.swings.wq,
      (h.on - BONES) * 4,
      (h.at[0] - up.at[0]) * g,
      (h.at[1] - up.at[1]) * g,
      (h.at[2] - up.at[2]) * g,
      R,
      0,
    )
    O[0] += R[0]
    O[1] += R[1]
    O[2] += R[2]
  }
  if (h) {
    rotate(z.swings.wq, s * 4, (X - h.at[0]) * g, (Y - h.at[1]) * g, (Z - h.at[2]) * g, R, 0)
    O[0] += R[0]
    O[1] += R[1]
    O[2] += R[2]
  }
  out[o] = O[0]
  out[o + 1] = O[1]
  out[o + 2] = O[2]
}

export class Drops {
  readonly mesh: THREE.InstancedMesh
  /** Those near enough, as places in the list. */
  private near = new Int32Array(DROPS.near).fill(-1)
  private far = new Float32Array(DROPS.near)
  private had = new Int32Array(DROPS.near).fill(-1)
  /** For each of the near ones: who it is, and for each place on it where it was a step ago and is now, which drop it is at, from which corner that one hangs, and how full it is. */
  private who = new Int32Array(DROPS.near).fill(-1)
  private at = new Float32Array(DROPS.near * PLACES * 6)
  private turn = new Int32Array(DROPS.near * PLACES)
  private from = new Uint8Array(DROPS.near * PLACES)
  private full = new Float32Array(DROPS.near * PLACES)
  private rate = new Float32Array(DROPS.near * PLACES)
  private size = new Float32Array(DROPS.near * PLACES)
  /** Those that fall: from where, how fast, since when, down to where, how large. A ring: the oldest one makes room. */
  private fell = new Float32Array(DROPS.falling * 8)
  private since = new Float64Array(DROPS.falling).fill(-1e9)
  private next = 0
  private last = 0
  private fresh = FRESH
  /** Which drop each one drawn is: the place it hangs at, or, of those that fell, PLACES times `near` and how many had fallen before it. */
  private which = new Int32Array(DROPS.near * PLACES + DROPS.falling)
  private nth = new Int32Array(DROPS.falling)
  private falls = 0
  private bodies: readonly Body[]
  private places: readonly (readonly Place[])[]
  constructor(bodies: readonly Body[], places: readonly (readonly Place[])[]) {
    this.bodies = bodies
    this.places = places
    const g = new THREE.PlaneGeometry(2, 2),
      m = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 1,
        metalness: 0,
        transparent: true,
        depthWrite: false,
      })
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vUv_; varying vec3 vUp_;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvUv_ = uv; vUp_ = (modelViewMatrix * vec4(instanceMatrix[1].xyz, 0.0)).xyz;',
        )
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vUv_; varying vec3 vUp_;')
        .replace('#include <normal_fragment_begin>', NORMAL)
        .replace('#include <opaque_fragment>', WATER)
    }
    m.customProgramCacheKey = () => 'drowned-drop'
    this.mesh = new THREE.InstancedMesh(g, m, DROPS.near * PLACES + DROPS.falling)
    this.mesh.name = 'drowned-drops'
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = true
    this.mesh.count = 0
    this.mesh.visible = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  }
  /** Draws one of no size for a few pictures, behind the loading screen or after a change of quality, so that the shader is there when the first drop is. on: not on low, where there never is one. */
  warm(on: boolean) {
    this.fresh = on ? FRESH : 0
  }
  clear() {
    this.who.fill(-1)
    this.since.fill(-1e9)
  }
  /** One step of the run, after they have moved. eye: from where one looks. */
  step(list: readonly Wet[], now: number, eye: { x: number; y: number; z: number }) {
    const near = this.near,
      far = this.far,
      had = this.had
    had.set(this.who)
    near.fill(-1)
    far.fill(DROPS.within)
    // Who is among the nearest. Whoever was in it keeps his line in the arrays.
    for (let s = 0; s < list.length; s++) {
      const z = list[s]
      if (z.body < 0 || z.fade > 0 || z.wet <= 0) continue
      const d = long(z.wp[B.spine3 * 3] - eye.x, z.wp[B.spine3 * 3 + 1] - eye.y, z.wp[B.spine3 * 3 + 2] - eye.z)
      let k = 0
      for (let i = 1; i < DROPS.near; i++) if (far[i] > far[k]) k = i // the furthest of them makes room
      if (d < far[k]) {
        far[k] = d
        near[k] = s
      }
    }
    for (let i = 0; i < DROPS.near; i++) {
      // back to the line it had
      for (;;) {
        const s = near[i]
        if (s < 0) break
        const k = had.indexOf(list[s].id)
        if (k < 0 || k === i) break
        const o = near[k],
          f = far[k]
        near[k] = s
        far[k] = far[i]
        near[i] = o
        far[i] = f
      }
    }
    for (let i = 0; i < DROPS.near; i++) {
      const s = near[i]
      if (s < 0) {
        this.who[i] = -1
        continue
      }
      const z = list[s],
        body = this.bodies[z.body],
        places = this.places[z.body],
        wear = worn(z.body, z.outfit),
        known = this.who[i] === z.id,
        close = part((DROPS.within - far[i]) / DROPS.fade),
        floor = z.position.y
      this.who[i] = z.id
      this.size.fill(0, i * PLACES + places.length, (i + 1) * PLACES) // whoever had this line before may have had more places
      for (let k = 0; k < places.length; k++) {
        const p = places[k],
          n = i * PLACES + k,
          o = n * 6,
          holds = p.joint < BONES ? p.joint : hold(body, p.joint)
        if (z.gone[holds] > 0 || (wear.texels[p.piece * 4 + 3] < 0 && p.piece !== PIECE.rest)) {
          this.size[n] = 0
          continue
        } // shot off, or never there
        for (let c = 0; c < 3; c++) this.at[o + c] = this.at[o + 3 + c]
        whereIs(z, body, wear.build, p, this.from[n], this.at, o + 3)
        const every = DROPS.every[0] + (DROPS.every[1] - DROPS.every[0]) * own(z.id, k, 0),
          t = now / every + own(z.id, k, 1),
          turn = Math.floor(t),
          jump = long(this.at[o + 3] - this.at[o], this.at[o + 4] - this.at[o + 1], this.at[o + 5] - this.at[o + 2])
        const begins = !known || this.size[n] === 0 || jump > 0.5
        if (begins || this.turn[n] !== turn) {
          if (!begins && this.size[n] > 0.0008) this.fall(o, jump / STEP, now, floor, this.size[n])
          this.turn[n] = turn
          let low = Infinity
          for (let q = 0; q < p.at.length / 3; q++) {
            whereIs(z, body, wear.build, p, q, L, 0)
            if (L[1] < low) {
              low = L[1]
              this.from[n] = q
              for (let c = 0; c < 3; c++) this.at[o + c] = this.at[o + 3 + c] = L[c]
            }
          }
        }
        // A finger that points up lets its water run down the hand, and what lies on the floor has nowhere to let it fall.
        const j = p.joint * 3,
          y = this.at[o + 4],
          up =
            p.joint < BONES && p.joint !== B.jaw
              ? (y - z.wp[j + 1]) /
                Math.max(0.01, long(this.at[o + 3] - z.wp[j], y - z.wp[j + 1], this.at[o + 5] - z.wp[j + 2]))
              : 0
        this.full[n] = t - turn
        this.rate[n] = 1 / every
        this.size[n] =
          close *
          part((0.6 - up) / 0.4) *
          part((y - floor - 0.03) / 0.05) *
          (DROPS.r[0] + (DROPS.r[1] - DROPS.r[0]) * own(z.id, k, turn + 2))
      }
    }
  }
  private fall(o: number, speed: number, now: number, floor: number, r: number) {
    const f = this.next * 8,
      a = this.at,
      k = Math.min(1, DROPS.fast / Math.max(speed, 1e-6)) / STEP
    this.since[this.next] = now
    this.nth[this.next] = this.falls++
    this.next = (this.next + 1) % DROPS.falling
    this.fell[f] = a[o + 3]
    this.fell[f + 1] = a[o + 4] - r
    this.fell[f + 2] = a[o + 5]
    for (let c = 0; c < 3; c++) this.fell[f + 3 + c] = (a[o + 3 + c] - a[o + c]) * k
    this.fell[f + 6] = floor
    this.fell[f + 7] = r
  }
  /** now: the time of the run at the last step. alpha: how far the picture is between the step before and that one. eye: from where one looks. */
  frame(now: number, alpha: number, eye: { x: number; y: number; z: number }) {
    EYE.x = eye.x
    EYE.y = eye.y
    EYE.z = eye.z
    const t = now - (1 - alpha) * STEP,
      open = Math.min(DROPS.most, Math.max(0, t - this.last) * DROPS.blur),
      e = this.mesh.instanceMatrix.array as Float32Array
    this.last = t
    let n = 0
    for (let i = 0; i < DROPS.near; i++) {
      if (this.who[i] < 0) continue
      for (let k = i * PLACES, end = k + PLACES; k < end; k++) {
        const fill = Math.max(0, this.full[k] - (1 - alpha) * STEP * this.rate[k]),
          r = this.size[k] * Math.cbrt(part((fill - 0.45) / 0.5))
        if (r < 0.0006) continue
        const o = k * 6,
          a = this.at,
          long_ = 1 + 0.35 * fill * fill
        this.which[n] = k
        put(
          e,
          n++,
          a[o] + (a[o + 3] - a[o]) * alpha,
          a[o + 1] + (a[o + 4] - a[o + 1]) * alpha - r * long_ * 0.8,
          a[o + 2] + (a[o + 5] - a[o + 2]) * alpha,
          0,
          1,
          0,
          r,
          r * long_,
        )
      }
    }
    for (let i = 0; i < DROPS.falling; i++) {
      const u = t - this.since[i]
      if (u > 3 || u < -STEP) continue // below 0: between the step before and the one in which it let go, it still went along with its place
      const f = i * 8,
        d = this.fell,
        down = DROPS.g * Math.max(0, u),
        vy = d[f + 4] - down,
        y = d[f + 1] + d[f + 4] * u - 0.5 * down * u,
        r = d[f + 7]
      if (y < d[f + 6]) continue
      const v = long(d[f + 3], vy, d[f + 5]) || 1,
        half = r + v * open * 0.5,
        thin = r * Math.cbrt(r / half)
      this.which[n] = DROPS.near * PLACES + this.nth[i]
      put(
        e,
        n++,
        d[f] + d[f + 3] * u,
        Math.max(d[f + 6] + 0.002, y),
        d[f + 2] + d[f + 5] * u,
        d[f + 3] / v,
        vy / v,
        d[f + 5] / v,
        thin,
        half,
      )
    }
    this.mesh.count = n
    if (!n && this.fresh > 0) {
      this.fresh--
      put(e, 0, 0, -50, 0, 0, 1, 0, 0, 0)
      this.mesh.count = 1
    }
    this.mesh.visible = this.mesh.count > 0
    if (this.mesh.visible) this.mesh.instanceMatrix.needsUpdate = true // the point too, or the graphics card still has the last drop in its place
  }
  /** Where all of them are now that are drawn, and which: for tests. */
  get drawn() {
    const e = this.mesh.instanceMatrix.array,
      out: number[][] = []
    if (this.mesh.visible)
      for (let i = 0; i < this.mesh.count; i++)
        out.push([e[i * 16 + 12], e[i * 16 + 13], e[i * 16 + 14], this.which[i]])
    return out
  }
}
/** The bone that holds a swing. */
function hold(body: Body, joint: number) {
  let j = joint
  while (j >= BONES) j = body.swings[j - BONES].on
  return j
}
const EYE = { x: 0, y: 0, z: 0 }
/** Writes one of them: where, along which way it is long, how thick and how long, from its middle. It is drawn as what the eye sees of an egg: as wide as that is thick, and as high as it
 *  looks from there, which is less the more one looks along it. */
function put(
  e: Float32Array,
  n: number,
  x: number,
  y: number,
  z: number,
  ax: number,
  ay: number,
  az: number,
  thick: number,
  half: number,
) {
  let vx = EYE.x - x,
    vy = EYE.y - y,
    vz = EYE.z - z,
    l = 1 / (long(vx, vy, vz) || 1)
  vx *= l
  vy *= l
  vz *= l
  const along = ax * vx + ay * vy + az * vz
  let ux = ax - vx * along,
    uy = ay - vy * along,
    uz = az - vz * along,
    s = long(ux, uy, uz)
  if (s < 1e-3) {
    const flat = Math.abs(vy) > 0.9,
      d = flat ? vx : vy
    ux = (flat ? 1 : 0) - vx * d
    uy = (flat ? 0 : 1) - vy * d
    uz = -vz * d
    s = 0
    l = 1 / long(ux, uy, uz)
  } else l = 1 / s
  ux *= l
  uy *= l
  uz *= l
  const high = Math.sqrt(half * half * s * s + thick * thick * (1 - s * s)),
    o = n * 16
  e[o] = (uy * vz - uz * vy) * thick
  e[o + 1] = (uz * vx - ux * vz) * thick
  e[o + 2] = (ux * vy - uy * vx) * thick
  e[o + 3] = 0
  e[o + 4] = ux * high
  e[o + 5] = uy * high
  e[o + 6] = uz * high
  e[o + 7] = 0
  e[o + 8] = vx * thick
  e[o + 9] = vy * thick
  e[o + 10] = vz * thick
  e[o + 11] = 0
  e[o + 12] = x
  e[o + 13] = y
  e[o + 14] = z
  e[o + 15] = 1
}
