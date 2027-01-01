import type { DirectionalLight, InstancedBufferGeometry, InstancedMesh, Object3D } from 'three'

export function everything(scene: Object3D): () => void {
  const lit = new Set<Object3D>(),
    was: [Object3D, boolean, boolean][] = []
  scene.traverseVisible(o => {
    if (isLight(o)) {
      lit.add(o)
      if (o.castShadow) o.shadow.needsUpdate = true
    }
  })
  const undo: (() => void)[] = []
  scene.traverse(o => {
    was.push([o, o.visible, o.frustumCulled])
    o.visible = !isLight(o) || lit.has(o)
    o.frustumCulled = false
    const m = o as InstancedMesh,
      g = m.geometry as InstancedBufferGeometry | undefined
    if (m.isInstancedMesh && m.count === 0) {
      m.count = 1
      undo.push(() => {
        m.count = 0
      })
    }
    if (g?.isInstancedBufferGeometry && g.instanceCount === 0) {
      g.instanceCount = 1
      undo.push(() => {
        g.instanceCount = 0
      })
    }
    if (g?.drawRange?.count === 0) {
      g.drawRange.count = 3
      undo.push(() => {
        g.drawRange.count = 0
      })
    }
    if (o.castShadow && !isLight(o)) {
      const own = Object.getOwnPropertyDescriptor(o, 'onBeforeShadow'),
        before = o.onBeforeShadow.bind(o)
      o.onBeforeShadow = (...a) => {
        a[5].needsUpdate = true
        before(...a)
      }
      undo.push(() => {
        if (own) Object.defineProperty(o, 'onBeforeShadow', own)
        else delete (o as Partial<Object3D>).onBeforeShadow
      })
    }
  })
  return () => {
    for (const [o, visible, culled] of was) {
      o.visible = visible
      o.frustumCulled = culled
    }
    for (const f of undo) f()
  }
}
function isLight(o: Object3D): o is DirectionalLight {
  return 'isLight' in o
}
