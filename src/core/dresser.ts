import * as THREE from 'three'

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0]

export function swap(text: string, from: string, to: string): string {
  if (!text.includes(from)) throw new Error('three.js changed: ' + from)
  return text.replace(from, to)
}

export function createDresser(name: string, change: (shader: Shader) => void): (root: THREE.Object3D) => void {
  const done = new WeakSet<THREE.Material>()
  const dress = (m: THREE.Material) => {
    if (!(m instanceof THREE.MeshStandardMaterial) || m.transparent || done.has(m)) return
    done.add(m)
    const before = m.onBeforeCompile.bind(m),
      key = m.customProgramCacheKey.bind(m)
    m.onBeforeCompile = (s, renderer) => {
      before(s, renderer)
      change(s)
    }
    m.customProgramCacheKey = () => `${key()}|${name}`
    m.needsUpdate = true
  }
  return root =>
    root.traverse(o => {
      if (o instanceof THREE.Mesh) for (const m of [(o as THREE.Mesh).material].flat()) dress(m)
    })
}
