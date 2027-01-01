import * as THREE from 'three'
import { clamp } from '../player/spring.ts'
import { addQuad, createMist } from './mist.ts'

const POINTS = 26,
  RATE = 20,
  HANG = 1.15

const COOL = 1.5,
  COLD = 0.05

const THICK = 0.5,
  AIMED = 0.3

interface Smoke {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  readonly heat: number
  shot(by: number): void
  cool(): void
  frame(dt: number, muzzle: THREE.Vector3 | null, eye: THREE.Vector3, aimed: number): void
  clear(): void
}

function picture() {
  const w = 32,
    h = 128,
    px = new Uint8Array(w * h * 4).fill(255)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const y = (j / h) * Math.PI * 2,
        x = ((i + 0.5) / w) * 2 - 1,
        off = x + 0.22 * Math.sin(y * 2 + 0.6) + 0.12 * Math.sin(y * 5)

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

export function createSmoke(): Smoke {
  const index: number[] = []
  for (let i = 0; i < POINTS - 1; i++) addQuad(index, i * 2)
  const { mesh, place, tint, uv, at, dye, cut } = createMist('smoke', POINTS * 2, index, picture(), 7)
  cut.setUsage(THREE.DynamicDrawUsage)
  mesh.material.side = THREE.DoubleSide
  mesh.material.forceSinglePass = true

  const ring = Array.from({ length: POINTS }, () => ({ p: new THREE.Vector3(), age: HANG, thick: 0, own: 0 }))
  let head = 0,
    heat = 0,
    wait = 0,
    made = 0,
    live = false
  const way = new THREE.Vector3(),
    see = new THREE.Vector3(),
    side = new THREE.Vector3(),
    nth = (k: number) => ring[(head - k + POINTS * 2) % POINTS]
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

    shot(by) {
      heat = Math.min(1, heat + by * (1 - heat * 0.6))
      if (by > 0) live = true
    },

    cool() {
      heat = 0
    },
    clear: still,

    frame(dt, muzzle, eye, aimed) {
      if (!live || dt <= 0) return
      heat *= Math.exp(-dt * COOL)
      wait -= dt
      for (const r of ring) {
        if (r.age >= HANG) continue
        r.age += dt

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

        const end = k > 0 && next.age >= HANG
        if (k > 0 && r.age >= HANG) r.p.copy(last.p)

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
