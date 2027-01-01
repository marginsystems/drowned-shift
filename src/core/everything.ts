import type { DirectionalLight, InstancedBufferGeometry, InstancedMesh, Material, Object3D } from 'three'

/**
 * Shows all there is in `scene`, hidden or not, in front of the camera or not, and asks every light for its shadows, so that one
 * picture sends all of it to the graphics card. Lights stay on or off, because another number of them makes other shaders.
 * A mesh of which there is none yet, like the splinters of a board, gets one, or its first would be drawn in the middle of play. Gives back
 * what undoes it.
 * three.js draws nearly all shadows with one material, which takes on the sides and the picture of each thing in turn. It asks whether that needs another
 * shader only when the kind of mesh changes. So which shaders there are would depend on what happens to be drawn one after the other, and a missing
 * one would be built in the middle of play. Here it asks for every thing.
 */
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
      const before = o.onBeforeShadow,
        own = Object.hasOwn(o, 'onBeforeShadow')
      o.onBeforeShadow = function (...a) {
        ;(a[5] as Material).needsUpdate = true
        before.apply(this, a)
      }
      undo.push(() => {
        if (own) o.onBeforeShadow = before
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
/** Any light. Only those that can throw a shadow have `castShadow` set, and they all have a `shadow`. */
function isLight(o: Object3D): o is DirectionalLight {
  return 'isLight' in o
}
