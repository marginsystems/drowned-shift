// The modelled guns from public/weapons/, made by tools/weapons/. hands.glb has the spare knife hand for when the arms did not load.
// Their pictures go to the graphics card by pictures.ts. A file that does not come leaves the stand-in of blocks.ts in its place: the game goes on.
import * as THREE from 'three'
import type { Ctx, WeaponId } from '../contract.ts'
import * as blocks from './blocks.ts'

export interface Models {
  gun(id: WeaponId): THREE.Object3D
  knife(): THREE.Object3D
  spear(): THREE.Object3D
  /** The gun for a board or the crane, from boards.glb: at most 4,000 triangles, with the maps of the whole one. Null if one of the two files did not come. */
  board(id: WeaponId): THREE.Object3D | null
  /** Whether the full .glb for this weapon is already loaded. */
  loaded(id: WeaponId): boolean
  /** Downloads a weapon .glb on demand (used on phones so unused weapons are not downloaded before the menu). */
  load(id: WeaponId): Promise<THREE.Object3D | null>
}

/** @param bare the guns that take no hands of hands.glb, because the arms of reach.ts hold them. Without the arms a gun gets those that are in the file, and
 *  if there are none it is drawn without: a gun whose own file came is never blocks. */
export async function loadModels(
  ctx: Pick<Ctx, 'assets'>,
  ids: WeaponId[],
  bare: (id: string) => boolean = () => false,
  lazy = false,
): Promise<Models> {
  const files = new Map<string, THREE.Object3D>(),
    pending = new Map<string, Promise<THREE.Object3D | null>>(),
    missing: string[] = []
  const spare = bare('knife') && ids.every(bare) ? [] : ['hands']
  await Promise.all(
    [...ids, 'knife', ...spare, 'boards'].map(async id => {
      try {
        files.set(id, (await ctx.assets.gltf(`weapons/${id}.glb`)).scene)
      } catch {
        missing.push(id)
      }
    }),
  )
  if (missing.length) console.warn('These weapon models did not load:', missing.join(', '))
  const hands = files.get('hands')
  const matte = lazy ? new THREE.MeshStandardMaterial({ color: 0x3b3e3c, roughness: 0.62, metalness: 0.48 }) : null
  const node = (file: THREE.Object3D | undefined, name: string) => file?.getObjectByName(name)?.clone(true)

  function whole(id: string, ...grips: string[]): THREE.Object3D | null {
    const g = node(files.get(id), 'gun')
    if (!g) return null
    g.name = id
    if (bare(id)) return g
    for (const grip of grips) {
      const h = node(hands, `${id}_${grip}`)
      if (h) {
        h.name = grip
        g.add(h)
      }
    }
    // The left hand with a round between the fingers, for the guns that are loaded one by one.
    const pinch = node(hands, `${id}_pinch`)
    if (pinch) {
      pinch.name = 'pinch'
      pinch.visible = false
      g.add(pinch)
    }
    return g
  }
  return {
    gun: id => whole(id, 'left', 'right') ?? blocks.blocks(id),
    knife: () => ((bare('knife') || hands) && whole('knife', 'hand')) || blocks.knife(bare('knife')),
    loaded: id => files.has(id),
    load(id) {
      if (files.has(id)) return Promise.resolve(whole(id, 'left', 'right'))
      let p = pending.get(id)
      if (!p) {
        p = ctx.assets.gltf(`weapons/${id}.glb`).then(
          ({ scene }) => {
            files.set(id, scene)
            return whole(id, 'left', 'right')
          },
          () => {
            pending.delete(id)
            return null
          },
        )
        pending.set(id, p)
      }
      return p
    },
    board(id) {
      const full = files.get(id),
        light = node(files.get('boards'), id) as THREE.Mesh | undefined
      if (!light) return null
      const from = full?.getObjectByProperty('isMesh', true) as THREE.Mesh | undefined,
        tip = full?.getObjectByName('muzzle')
      if (!from && !matte) return null
      const g = new THREE.Group()
      g.name = id
      light.name = 'light'
      light.material = from ? from.material : matte!
      g.add(light)
      if (tip) g.add(tip.clone())
      return g
    },
    spear() {
      const rod = node(files.get('harpoon'), 'round')
      if (!rod) return blocks.bolt()
      // It flies along +z, its point a little ahead of its place.
      const g = new THREE.Group(),
        turned = new THREE.Group()
      rod.position.set(0, 0, 0.309)
      turned.rotation.y = Math.PI
      turned.add(rod)
      g.add(turned)
      return g
    },
  }
}
