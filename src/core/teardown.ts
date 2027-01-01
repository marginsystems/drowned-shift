// Releases WebGL resources when the page is actually leaving, so mobile Safari reclaims graphics memory between visits.
// Never tears down on bfcache (pagehide with event.persisted === true), where the page can come straight back alive.
import * as THREE from 'three'

export function disposeGraphics(scene: THREE.Scene, renderer: THREE.WebGLRenderer, extra?: () => void): void {
  extra?.()
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  const addTex = (v: unknown) => {
    if (v instanceof THREE.Texture) textures.add(v)
    else if (Array.isArray(v)) for (const x of v) if (x instanceof THREE.Texture) textures.add(x)
  }
  const collectMat = (m: THREE.Material) => {
    if (materials.has(m)) return
    materials.add(m)
    for (const v of Object.values(m)) addTex(v)
    const uniforms = (m as THREE.ShaderMaterial).uniforms
    if (uniforms) for (const u of Object.values(uniforms)) addTex(u?.value)
  }
  scene.traverse(o => {
    const g = (o as THREE.Mesh).geometry
    if (g instanceof THREE.BufferGeometry) geometries.add(g)
    const mat = (o as THREE.Mesh).material
    if (Array.isArray(mat)) for (const m of mat) collectMat(m)
    else if (mat) collectMat(mat)
  })
  addTex(scene.environment)
  addTex(scene.background)
  for (const t of textures) t.dispose()
  for (const m of materials) m.dispose()
  for (const g of geometries) g.dispose()
  renderer.renderLists?.dispose()
  renderer.dispose()
  try {
    const gl = renderer.getContext()
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    /* context already gone */
  }
}

/** Runs onDispose once when the page is discarded (event.persisted === false). Leaves bfcache snapshots intact. */
export function installPageHide(
  win: Pick<Window, 'addEventListener' | 'removeEventListener'>,
  onDispose: () => void,
): () => void {
  let done = false
  const handle = (e: Event) => {
    if ((e as PageTransitionEvent).persisted || done) return
    done = true
    onDispose()
  }
  win.addEventListener('pagehide', handle)
  return () => win.removeEventListener('pagehide', handle)
}
