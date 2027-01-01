// The smoke that stands over a hot muzzle after the shots: a thin curl that rises, thicker the longer the burst was. It shines by nothing
// but the light of the room, so it may be as large as it likes without ever being a flash.
import * as THREE from 'three'
import { clamp } from '../player/spring.ts'
import { TONE, mist } from './breath.ts'

/** Points of the curl, how many are let go in a second, and how long each hangs in the air. */
const POINTS = 26,
  RATE = 20,
  HANG = 1.15
/** Share of the heat that is gone in a second, and the least that still smokes. */
const COOL = 1.5,
  COLD = 0.05
/** The smoke of one muzzle never gets thicker than this, and with the eye behind the sights it may not cover what is aimed at. */
const THICK = 0.5,
  AIMED = 0.3

function picture() {
  const w = 32,
    h = 128,
    px = new Uint8Array(w * h * 4).fill(255)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const y = (j / h) * Math.PI * 2,
        x = ((i + 0.5) / w) * 2 - 1,
        off = x + 0.22 * Math.sin(y * 2 + 0.6) + 0.12 * Math.sin(y * 5)
      // Two threads that wind round each other, in a thin veil.
      const a = Math.exp(-(((off - 0.26 * Math.sin(y * 3)) / 0.17) ** 2)),
        b = Math.exp(-(((off + 0.3 * Math.sin(y * 2 + 1)) / 0.22) ** 2)),
        veil = Math.exp(-((off / 0.5) ** 2)) * 0.35
      px[(j * w + i) * 4 + 3] = 255 * Math.min(1, (a * 0.6 + b * 0.45 + veil) * (1 - x * x))
    }
  const t = new THREE.DataTexture(px, w, h)
  t.wrapT = THREE.RepeatWrapping
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

export function createSmoke() {
  const place = new Float32Array(POINTS * 6),
    tint = new Float32Array(POINTS * 8),
    uv = new Float32Array(POINTS * 4),
    above = new Float32Array(POINTS * 6),
    index: number[] = []
  for (let i = 0; i < POINTS; i++) {
    above[i * 6 + 1] = above[i * 6 + 4] = 1
    tint.set([...TONE, 0, ...TONE, 0], i * 8)
    if (i < POINTS - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  }
  const shape = new THREE.BufferGeometry(),
    at = new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage),
    dye = new THREE.BufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage),
    cut = new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)
  shape.setAttribute('position', at)
  shape.setAttribute('color', dye)
  shape.setAttribute('uv', cut)
  shape.setAttribute('normal', new THREE.BufferAttribute(above, 3))
  shape.setIndex(index)
  // Always drawn, in one point while there is no smoke: the first curl must not wait for a shader. It may be seen from either side.
  const mesh = new THREE.Mesh(shape, mist(picture()))
  mesh.name = 'smoke'
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  mesh.material.side = THREE.DoubleSide
  mesh.material.forceSinglePass = true

  // A ring of points, the newest at `head`. x y z, age in seconds, how thick it was let go, and a number of its own to drift by.
  const ring = Array.from({ length: POINTS }, () => ({ p: new THREE.Vector3(), age: HANG, thick: 0, own: 0 }))
  let head = 0,
    heat = 0,
    wait = 0,
    made = 0,
    live = false
  const way = new THREE.Vector3(),
    see = new THREE.Vector3(),
    side = new THREE.Vector3(),
    nth = (k: number) => ring[(head - k + POINTS * 2) % POINTS]!
  function still() {
    live = false
    heat = 0
    for (const r of ring) {
      r.age = HANG
      r.thick = 0
    }
    place.fill(0)
    for (let v = 3; v < tint.length; v += 4) tint[v] = 0
    at.needsUpdate = dye.needsUpdate = true
  }

  return {
    mesh,
    get heat() {
      return heat
    },
    /** A shot. @param by how much it heats the barrel, 0..1 */
    shot(by: number) {
      heat = Math.min(1, heat + by * (1 - heat * 0.6))
      if (by > 0) live = true
    },
    /** Another gun, with a cold barrel. What is in the air stays there. */
    cool() {
      heat = 0
    },
    clear: still,
    /** @param muzzle where it is seen, null when there is none in sight */
    frame(dt: number, muzzle: THREE.Vector3 | null, eye: THREE.Vector3, aimed: number) {
      if (!live || dt <= 0) return
      heat *= Math.exp(-dt * COOL)
      wait -= dt
      for (const r of ring) {
        if (r.age >= HANG) continue
        r.age += dt
        // It leaves with a little speed, is caught by the air and curls the more the older it gets.
        const u = r.age / HANG,
          w = r.own * 0.55 + r.age * 2.2
        r.p.y += dt * (0.34 - 0.16 * u)
        r.p.x += dt * Math.sin(w) * 0.09 * u
        r.p.z += dt * Math.cos(w * 0.8 + 1) * 0.09 * u
      }
      if (muzzle && heat > COLD) {
        if (wait <= 0) {
          wait = wait < -0.1 ? 1 / RATE : wait + 1 / RATE
          head = (head + 1) % POINTS
          const r = nth(0)
          r.own = made++
          r.age = 0
          r.p.copy(muzzle)
        }
        // The newest one stays at the muzzle until the next is let go, or the curl would hang in the air beside it.
        const r = nth(0)
        r.p.copy(muzzle)
        r.age = 0
        r.thick = THICK * Math.min(1, heat * 1.6) * (1 - (1 - AIMED) * aimed)
      }
      let any = heat > COLD
      for (let k = 0; k < POINTS; k++) {
        const r = nth(k),
          next = nth(Math.min(k + 1, POINTS - 1)),
          last = nth(Math.max(k - 1, 0)),
          u = clamp(r.age / HANG, 0, 1),
          v = k * 2
        // What is gone, or was never let go, waits at the end of the curl, which fades out there. Else a thread would run from it across the room.
        const end = k > 0 && next.age >= HANG
        if (k > 0 && r.age >= HANG) r.p.copy(last.p)
        // Whoever turns fast tears the curl off instead of dragging it across the picture.
        const torn =
          (k > 0 && last.p.distanceToSquared(r.p) > 0.09) ||
          (k < POINTS - 1 && next.age < HANG && next.p.distanceToSquared(r.p) > 0.09)
        const alpha = torn || end || r.age >= HANG ? 0 : r.thick * (1 - u) ** 1.5 * Math.min(1, u * 9 + 0.25),
          wide = 0.004 + 0.05 * u ** 0.8
        way.subVectors(next.age < HANG ? next.p : r.p, k > 0 ? last.p : r.p)
        if (way.lengthSq() < 1e-9) way.set(0, 1, 0)
        side.crossVectors(way, see.subVectors(r.p, eye))
        if (side.lengthSq() < 1e-12) side.set(1, 0, 0)
        side.normalize().multiplyScalar(wide)
        place[v * 3] = r.p.x - side.x
        place[v * 3 + 1] = r.p.y - side.y
        place[v * 3 + 2] = r.p.z - side.z
        place[v * 3 + 3] = r.p.x + side.x
        place[v * 3 + 4] = r.p.y + side.y
        place[v * 3 + 5] = r.p.z + side.z
        tint[v * 4 + 3] = tint[v * 4 + 7] = alpha
        uv[v * 2] = 0
        uv[v * 2 + 2] = 1
        uv[v * 2 + 1] = uv[v * 2 + 3] = r.own * 0.09
        if (alpha > 0) any = true
      }
      at.needsUpdate = dye.needsUpdate = cut.needsUpdate = true
      if (!any) still()
    },
  }
}
