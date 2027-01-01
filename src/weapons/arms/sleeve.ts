import * as THREE from 'three'

const CUFF = 0.66,
  LAST = 0.949

const MORE = 1.4

export function longer(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const done = g.userData.longer as THREE.BufferGeometry | undefined,
    pos = g.getAttribute('position'),
    uv = g.getAttribute('uv'),
    nor = g.getAttribute('normal'),
    index = g.index
  if (done) return done
  if (!index || !uv || !nor) return g

  const next: number[][] = Array.from({ length: pos.count }, () => [])
  for (let i = 0; i < index.count; i += 3)
    for (let k = 0; k < 3; k++) next[index.getX(i + k)].push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  let far = 0
  for (let i = 1; i < pos.count; i++) if (pos.getY(i) < pos.getY(far)) far = i
  const sleeve = new Set([far]),
    todo = [far]
  while (todo.length)
    for (const n of next[todo.pop()!])
      if (!sleeve.has(n)) {
        sleeve.add(n)
        todo.push(n)
      }
  const ring = [...sleeve].filter(i => Math.abs(uv.getY(i) - LAST) < 0.003)
  if (ring.length < 8) return g
  const copies = [...sleeve].filter(i => uv.getY(i) > CUFF && uv.getY(i) < LAST - 0.003),
    as = new Map<number, number>([
      ...ring.map(i => [i, i] as const),
      ...copies.map((i, k) => [i, pos.count + k] as const),
    ])

  const mid = new THREE.Vector3(),
    across = new THREE.Vector3(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3()
  for (const i of ring) mid.add(a.fromBufferAttribute(pos, i))
  mid.divideScalar(ring.length)
  ring.sort(
    (i, k) =>
      Math.atan2(pos.getZ(i) - mid.z, pos.getX(i) - mid.x) - Math.atan2(pos.getZ(k) - mid.z, pos.getX(k) - mid.x),
  )
  ring.forEach((i, k) => {
    a.fromBufferAttribute(pos, i).sub(mid)
    b.fromBufferAttribute(pos, ring[(k + 1) % ring.length]).sub(mid)
    across.add(a.cross(b))
  })
  across.normalize()
  const out = new THREE.BufferGeometry()
  for (const [name, from] of Object.entries(g.attributes)) {
    const n = from.itemSize,
      to = new THREE.BufferAttribute(
        name === 'position' || name === 'normal'
          ? new Float32Array((pos.count + copies.length) * n)
          : new (from.array.constructor as new (n: number) => THREE.TypedArray)((pos.count + copies.length) * n),
        n,
        name !== 'position' && name !== 'normal' && from.normalized,
      )
    for (let i = 0; i < pos.count + copies.length; i++) {
      const src = i < pos.count ? i : name.startsWith('skin') ? ring[0] : copies[i - pos.count]
      for (let k = 0; k < n; k++) to.setComponent(i, k, from.getComponent(src, k))
      if (i < pos.count || (name !== 'position' && name !== 'normal')) continue
      a.fromBufferAttribute(from, src)
      a.addScaledVector(across, name === 'position' ? -(1 + MORE) * b.copy(a).sub(mid).dot(across) : -2 * a.dot(across))
      to.setXYZ(i, a.x, a.y, a.z)
    }
    out.setAttribute(name, to)
  }

  const list: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const
    if (!sleeve.has(t[0]) || t.every(x => uv.getY(x) < LAST + 0.003)) list.push(...t)
    if (t.every(x => as.has(x))) list.push(as.get(t[0])!, as.get(t[2])!, as.get(t[1])!)
  }
  out.setIndex(list)
  return (g.userData.longer = out)
}
