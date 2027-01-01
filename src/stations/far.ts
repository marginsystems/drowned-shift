import * as THREE from 'three'
import { KIND } from './kinds.ts'

export const FAR = { from: 8, until: 7.5 }

const CELL = 0.013

const WORTH = 0.75

const WAYS = [
  [-1, 0, 0],
  [1, 0, 0],
  [0, -1, 0],
  [0, 1, 0],
  [0, 0, -1],
  [0, 0, 1],
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1].map(x => x * Math.sqrt(1 / 3))),
]
const against = WAYS.map(a =>
    WAYS.reduce((m, b, i) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < -0.3 ? m | (1 << i) : m), 0),
  ),
  AGAINST = new Uint16Array(1 << WAYS.length)
for (let m = 1; m < AGAINST.length; m++) {
  const low = 31 - Math.clz32(m & -m)
  AGAINST[m] = AGAINST[m & (m - 1)] | against[low]
}
function way(x: number, y: number, z: number) {
  let best = -2,
    on = 0
  for (let i = 0; i < 14; i++) {
    const w = WAYS[i],
      d = x * w[0] + y * w[1] + z * w[2]
    if (d > best) {
      best = d
      on = i
    }
  }
  return on
}

export function farther(g: THREE.BufferGeometry, cell = CELL): THREE.BufferGeometry | null {
  const p = g.getAttribute('position').array,
    n = g.getAttribute('normal').array,
    k = g.getAttribute('kind').array,
    index = g.index!.array,
    points = p.length / 3

  const up = new Int32Array(points),
    first = new Map<number, number>(),
    ways = new Uint16Array(points),
    spot = new Int32Array(points),
    box = new Float32Array(points * 6),
    { min } = g.boundingBox!,
    fixed = new Uint8Array(points)
  for (let v = 0; v < points; v++) {
    const i = v * 3,
      where =
        (Math.round((p[i] - min.x) * 1e4) * 131072 + Math.round((p[i + 1] - min.y) * 1e4)) * 131072 +
        Math.round((p[i + 2] - min.z) * 1e4)
    let f = first.get(where)
    if (f === undefined) first.set(where, (f = v))
    up[v] = spot[v] = f
    ways[f] |= 1 << way(n[i], n[i + 1], n[i + 2])
    if (k[v] === KIND.sign) fixed[f] = 1
    for (let a = 0; a < 3; a++) box[f * 6 + a] = box[f * 6 + a + 3] = p[f * 3 + a]
  }
  const top = (v: number) => {
    while (up[v] !== v) v = up[v] = up[up[v]]
    return v
  }
  for (const most of [0.3, 0.6, 1])
    for (let t = 0; t < index.length; t++) {
      const u = index[t],
        v = index[t % 3 === 2 ? t - 2 : t + 1],
        a = top(u),
        b = top(v)
      if (a === b || fixed[a] || fixed[b] || AGAINST[ways[a]] & ways[b]) continue
      const i = a * 6,
        j = b * 6
      let fits = true
      for (let x = 0; x < 3 && fits; x++)
        fits = Math.max(box[i + x + 3], box[j + x + 3]) - Math.min(box[i + x], box[j + x]) <= cell * most
      if (!fits) continue
      up[b] = a
      ways[a] |= ways[b]
      for (let x = 0; x < 3; x++) {
        box[i + x] = Math.min(box[i + x], box[j + x])
        box[i + x + 3] = Math.max(box[i + x + 3], box[j + x + 3])
      }
    }

  const { x: X, y: Y, z: Z } = g.boundingSphere!.center,
    out = (v: number) => (p[v * 3] - X) ** 2 + (p[v * 3 + 1] - Y) ** 2 + (p[v * 3 + 2] - Z) ** 2,
    place = new Int32Array(points).fill(-1)
  for (let v = 0; v < points; v++) {
    const a = top(v)
    if (place[a] < 0 || out(v) > out(place[a])) place[a] = v
  }

  const corner = new Map<number, number>(),
    old = new Map<number, number>(),
    sort = (v: number) => (top(v) * 16 + k[v]) * 16 + way(n[v * 3], n[v * 3 + 1], n[v * 3 + 2])
  for (let v = 0; v < points; v++) if (spot[v] === spot[place[top(v)]]) old.set(sort(v), v)
  const from: number[] = [],
    to: number[] = [],
    left: number[] = [],
    known = new Set<number>()
  const at = (v: number) => {
    const key = sort(v)
    let c = corner.get(key)
    if (c === undefined) {
      corner.set(key, (c = from.length))
      from.push(old.get(key) ?? v)
      to.push(place[top(v)])
    }
    return c
  }
  for (let t = 0; t < index.length; t += 3) {
    const A = place[top(index[t])] * 3,
      B = place[top(index[t + 1])] * 3,
      C = place[top(index[t + 2])] * 3
    if (A === B || B === C || A === C) continue
    const x1 = p[B] - p[A],
      y1 = p[B + 1] - p[A + 1],
      z1 = p[B + 2] - p[A + 2],
      x2 = p[C] - p[A],
      y2 = p[C + 1] - p[A + 1],
      z2 = p[C + 2] - p[A + 2],
      x = y1 * z2 - z1 * y2,
      y = z1 * x2 - x1 * z2,
      z = x1 * y2 - y1 * x2,
      i = index[t] * 3,
      j = index[t + 1] * 3,
      l = index[t + 2] * 3

    if (x * (n[i] + n[j] + n[l]) + y * (n[i + 1] + n[j + 1] + n[l + 1]) + z * (n[i + 2] + n[j + 2] + n[l + 2]) <= 1e-9)
      continue
    const a = A / 3,
      b = B / 3,
      c = C / 3,
      low = Math.min(a, b, c),
      one = (low * points + (low === a ? b : low === b ? c : a)) * points + (low === a ? c : low === b ? a : b)
    if (known.has(one)) continue
    known.add(one)
    left.push(at(index[t]), at(index[t + 1]), at(index[t + 2]))
  }
  if (left.length > index.length * WORTH) return null
  const far = new THREE.BufferGeometry()
  for (const name of Object.keys(g.attributes)) {
    const { array, itemSize: many } = g.getAttribute(name),
      a = new Float32Array(from.length * many)
    from.forEach((v, i) => {
      for (let j = 0; j < many; j++) a[i * many + j] = array[(name === 'position' ? to[i] : v) * many + j]
    })

    if (name === 'lamp')
      from.forEach((v, i) => {
        for (let j = 0; j < 3; j++) a[i * 4 + j] += p[v * 3 + j] - p[to[i] * 3 + j]
      })
    far.setAttribute(name, new THREE.BufferAttribute(a, many))
  }
  far.setIndex(left)
  far.boundingSphere = g.boundingSphere!.clone()
  far.boundingBox = g.boundingBox!.clone()
  return far
}
