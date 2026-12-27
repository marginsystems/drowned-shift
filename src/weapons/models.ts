// The modelled guns from public/weapons/, made by tools/weapons/build.py. Each one is put together with the pair of hands that holds it.
// A file that does not come leaves the stand-in of blocks.ts in its place: the game goes on.
import * as THREE from 'three'
import type { Ctx, WeaponId } from '../contract.ts'
import * as blocks from './blocks.ts'

export interface Models { gun(id: WeaponId): THREE.Object3D; knife(): THREE.Object3D; spear(): THREE.Object3D }

/** @param bare the guns that need no hands of hands.glb, because the arms of reach.ts hold them */
export async function loadModels(ctx: Ctx, ids: WeaponId[], bare: (id: string) => boolean = () => false): Promise<Models> {
  const files = new Map<string, THREE.Object3D>(), sent = new Set<THREE.Texture>(), missing: string[] = []
  await Promise.all([...ids, 'knife', 'hands'].map(async id => {
    try { files.set(id, (await ctx.assets.gltf(`weapons/${id}.glb`)).scene) } catch { missing.push(id) }
  }))
  if (missing.length) console.warn('These weapon models did not load:', missing.join(', '))
  // The pictures go to the graphics card now and not in the first frame that shows the gun.
  const sharp = Math.min(4, ctx.renderer.capabilities.getMaxAnisotropy?.() ?? 1)
  for (const file of files.values()) file.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    const m = o.material as THREE.MeshStandardMaterial
    for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t && !sent.has(t)) { sent.add(t); t.anisotropy = sharp; ctx.renderer.initTexture?.(t) }
  })
  const hands = files.get('hands')
  const node = (file: THREE.Object3D | undefined, name: string) => file?.getObjectByName(name)?.clone(true)

  function whole(id: string, ...grips: string[]): THREE.Object3D | null {
    const g = node(files.get(id), 'gun')
    if (!g) return null
    g.name = id; if (bare(id)) return g
    if (!hands) return null
    for (const grip of grips) { const h = node(hands, `${id}_${grip}`); if (!h) return null; h.name = grip; g.add(h) }
    // The left hand with a round between the fingers, for the guns that are loaded one by one.
    const pinch = node(hands, `${id}_pinch`); if (pinch) { pinch.name = 'pinch'; pinch.visible = false; g.add(pinch) }
    return g
  }
  return {
    gun: id => whole(id, 'left', 'right') ?? blocks.blocks(id),
    knife: () => whole('knife', 'hand') ?? blocks.knife(),
    spear() {
      const rod = node(files.get('harpoon'), 'round')
      if (!rod) return blocks.bolt()
      // It flies along +z, its point a little ahead of its place.
      const g = new THREE.Group(), turned = new THREE.Group()
      rod.position.set(0, 0, 0.309); turned.rotation.y = Math.PI; turned.add(rod); g.add(turned); return g
    },
  }
}
