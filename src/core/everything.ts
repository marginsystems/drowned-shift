import type { DirectionalLight, Object3D } from 'three'

/**
 * Shows all there is in `scene`, hidden or not, in front of the camera or not, and asks every light for its shadows, so that one
 * picture sends all of it to the graphics card. Lights stay on or off, because another number of them makes other shaders.
 * Gives back what undoes it.
 */
export function everything(scene: Object3D): () => void {
  const lit = new Set<Object3D>(), was: [Object3D, boolean, boolean][] = []
  scene.traverseVisible(o => { if (isLight(o)) { lit.add(o); if (o.castShadow) o.shadow.needsUpdate = true } })
  scene.traverse(o => { was.push([o, o.visible, o.frustumCulled]); o.visible = !isLight(o) || lit.has(o); o.frustumCulled = false })
  return () => { for (const [o, visible, culled] of was) { o.visible = visible; o.frustumCulled = culled } }
}
/** Any light. Only those that can throw a shadow have `castShadow` set, and they all have a `shadow`. */
function isLight(o: Object3D): o is DirectionalLight { return 'isLight' in o }
