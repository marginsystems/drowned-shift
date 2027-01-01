import * as THREE from 'three'

export interface Metal {
  tris: Float32Array
  heaps: Float32Array
}
export const TRIANGLE = 13,
  HEAP = 6

const NEAR = new THREE.Vector3(0, 0.09, -0.03),
  WITHIN = 0.17,
  CELL = 0.014

export function triangles(solid: readonly THREE.Object3D[], gun: THREE.Object3D, toHand: THREE.Matrix4): Metal {
  const lots = new Map<number, number[]>(),
    move = new THREE.Matrix4(),
    c = new THREE.Vector3()
  gun.updateWorldMatrix(true, true)
  const back = gun.matrixWorld.clone().invert().premultiply(toHand)
  const walk = (o: THREE.Object3D, top: boolean) => {
    if (!top && !o.visible) return
    for (const k of o.children) walk(k, false)
    const m = o as THREE.SkinnedMesh
    if (!m.isMesh) return
    const place = m.geometry.getAttribute('position'),
      index = m.geometry.index,
      at = new Float32Array(place.count * 3)
    move.multiplyMatrices(back, m.matrixWorld)
    if (m.isSkinnedMesh) m.skeleton.update()
    for (let i = 0; i < place.count; i++)
      (m.isSkinnedMesh ? m.getVertexPosition(i, c) : c.fromBufferAttribute(place, i))
        .applyMatrix4(move)
        .toArray(at, i * 3)
    for (let i = 0, n = index?.count ?? place.count; i < n; i += 3) {
      const A = (index ? index.getX(i) : i) * 3,
        B = (index ? index.getX(i + 1) : i + 1) * 3,
        C = (index ? index.getX(i + 2) : i + 2) * 3
      const x = (at[A] + at[B] + at[C]) / 3,
        y = (at[A + 1] + at[B + 1] + at[C + 1]) / 3,
        z = (at[A + 2] + at[B + 2] + at[C + 2]) / 3
      const r = Math.max(
        Math.hypot(at[A] - x, at[A + 1] - y, at[A + 2] - z),
        Math.hypot(at[B] - x, at[B + 1] - y, at[B + 2] - z),
        Math.hypot(at[C] - x, at[C + 1] - y, at[C + 2] - z),
      )
      if (Math.hypot(x - NEAR.x, y - NEAR.y, z - NEAR.z) >= WITHIN + r) continue
      const key = ((Math.floor(x / CELL) * 512 + Math.floor(y / CELL)) * 512 + Math.floor(z / CELL)) * 2 + +(r > CELL)
      let lot = lots.get(key)
      if (!lot) lots.set(key, (lot = []))
      lot.push(at[A], at[A + 1], at[A + 2], at[B], at[B + 1], at[B + 2], at[C], at[C + 1], at[C + 2], x, y, z, r)
    }
  }
  for (const o of solid) {
    o.updateWorldMatrix(true, true)
    walk(o, true)
  }
  return pack(lots)
}

function pack(lots: ReadonlyMap<number, readonly number[]>): Metal {
  let n = 0
  for (const lot of lots.values()) n += lot.length
  const tris = new Float32Array(n),
    heaps = new Float32Array(lots.size * HEAP)
  n = 0
  let h = 0
  for (const lot of lots.values()) {
    let x = 0,
      y = 0,
      z = 0,
      r = 0
    const m = lot.length / TRIANGLE
    for (let k = 0; k < lot.length; k += TRIANGLE) {
      x += lot[k + 9] / m
      y += lot[k + 10] / m
      z += lot[k + 11] / m
    }
    for (let k = 0; k < lot.length; k += TRIANGLE)
      r = Math.max(r, Math.hypot(lot[k + 9] - x, lot[k + 10] - y, lot[k + 11] - z) + lot[k + 12])
    tris.set(lot, n)
    heaps.set([x, y, z, r, n, (n += lot.length)], h)
    h += HEAP
  }
  return { tris, heaps }
}

export function away(t: Float32Array, o: number, x: number, y: number, z: number): number {
  const ax = t[o],
    ay = t[o + 1],
    az = t[o + 2],
    bx = t[o + 3] - ax,
    by = t[o + 4] - ay,
    bz = t[o + 5] - az,
    cx = t[o + 6] - ax,
    cy = t[o + 7] - ay,
    cz = t[o + 8] - az
  const px = x - ax,
    py = y - ay,
    pz = z - az,
    d1 = bx * px + by * py + bz * pz,
    d2 = cx * px + cy * py + cz * pz,
    bb = bx * bx + by * by + bz * bz,
    bc = bx * cx + by * cy + bz * cz,
    cc = cx * cx + cy * cy + cz * cz
  const d3 = d1 - bb,
    d4 = d2 - bc,
    d5 = d1 - bc,
    d6 = d2 - cc,
    va = d3 * d6 - d5 * d4,
    vb = d5 * d2 - d1 * d6,
    vc = d1 * d4 - d3 * d2
  let s = 0,
    u = 0
  const corner = d1 <= 0 && d2 <= 0
  if (!corner) {
    if (d3 >= 0 && d4 <= d3) s = 1
    else if (d6 >= 0 && d5 <= d6) u = 1
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) s = d1 / (d1 - d3)
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) u = d2 / (d2 - d6)
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      u = (d4 - d3) / (d4 - d3 + (d5 - d6))
      s = 1 - u
    } else {
      const n = 1 / (va + vb + vc)
      s = vb * n
      u = vc * n
    }
  }
  const ex = px - bx * s - cx * u,
    ey = py - by * s - cy * u,
    ez = pz - bz * s - cz * u
  return ex * ex + ey * ey + ez * ez
}
