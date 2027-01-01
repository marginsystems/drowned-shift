// The cartridges on top of a magazine. They are part of its mesh, and an empty one must not show any. So their triangles go to the end of
// the list when the gun is put together, and what is drawn stops before them: no second mesh, no second draw call.
import * as THREE from 'three'

/** Cartridges and the links of a belt lie higher above the origin of the magazine than this, with all they have. Nothing else does. In metres. */
const ABOVE = 0.031

export interface Ammo {
  mesh: THREE.Mesh
  /** How many corners of triangles there are without the cartridges. */ bare: number
  show(on: boolean): void
}

/** Sorts the triangles of a magazine. Its geometry is copied: the gun on the wall has the same. Null: there is none to be seen on it. */
export function ammo(mag: THREE.Object3D | undefined): Ammo | null {
  let mesh: THREE.Mesh | undefined
  mag?.traverse(o => {
    if (o instanceof THREE.Mesh) mesh ??= o
  })
  const from = mesh?.geometry as THREE.BufferGeometry | undefined,
    index = from?.getIndex(),
    at = from?.getAttribute('position')
  if (!mesh || !from || !index || !at) return null
  // Corners at the same place are one, whatever way they face, and what hangs together is one body.
  const same = new Map<string, number>(),
    corner: number[] = [],
    up: number[] = [],
    low: number[] = []
  for (let i = 0; i < at.count; i++) {
    const key = `${Math.round(at.getX(i) * 1e5)} ${Math.round(at.getY(i) * 1e5)} ${Math.round(at.getZ(i) * 1e5)}`
    let c = same.get(key)
    if (c === undefined) {
      same.set(key, (c = up.length))
      up.push(c)
      low.push(at.getY(i))
    }
    corner.push(c)
  }
  const top = (c: number) => {
    while (up[c] !== c) c = up[c] = up[up[c]!]!
    return c
  }
  for (let i = 0; i < index.count; i += 3)
    for (const k of [1, 2]) {
      const a = top(corner[index.getX(i)]!),
        b = top(corner[index.getX(i + k)]!)
      if (a !== b) {
        up[b] = a
        low[a] = Math.min(low[a]!, low[b]!)
      }
    }
  const rest: number[] = [],
    rounds: number[] = []
  for (let i = 0; i < index.count; i += 3)
    (low[top(corner[index.getX(i)]!)]! > ABOVE ? rounds : rest).push(
      index.getX(i),
      index.getX(i + 1),
      index.getX(i + 2),
    )
  if (!rounds.length || !rest.length) return null
  const own = new THREE.BufferGeometry()
  for (const name in from.attributes) own.setAttribute(name, from.attributes[name]!)
  own.setIndex([...rest, ...rounds])
  own.boundingBox = from.boundingBox
  own.boundingSphere = from.boundingSphere
  mesh.geometry = own
  return {
    mesh,
    bare: rest.length,
    show(on) {
      own.setDrawRange(0, on ? Infinity : rest.length)
    },
  }
}
