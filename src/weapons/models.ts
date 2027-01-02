import * as THREE from 'three'
import type { Ctx, WeaponId } from '../contract.ts'
import * as blocks from './blocks.ts'

export interface Models {
  gun(id: WeaponId): THREE.Object3D
  knife(): THREE.Object3D
  spear(): THREE.Object3D

  board(id: WeaponId): THREE.Object3D | null

  loaded(id: WeaponId): boolean

  load(id: WeaponId): Promise<THREE.Object3D | null>
}

type Bare = (id: string) => boolean

export async function loadModels(
  ctx: Pick<Ctx, 'assets'>,
  ids: WeaponId[],
  bare: Bare | Promise<Bare> = () => false,
  lazy = false,
): Promise<Models> {
  const files = new Map<string, THREE.Object3D>(),
    pending = new Map<string, Promise<THREE.Object3D | null>>(),
    missing: string[] = []
  const read = async (id: string) => {
    try {
      files.set(id, (await ctx.assets.gltf(`weapons/${id}.glb`)).scene)
    } catch {
      missing.push(id)
    }
  }
  const [known] = await Promise.all([
    Promise.resolve(bare).then(async check => {
      if (!(check('knife') && ids.every(check))) await read('hands')
      return check
    }),
    ...[...ids, 'knife', 'boards'].map(read),
  ])
  if (missing.length) console.warn('These weapon models did not load:', missing.join(', '))
  const hands = files.get('hands')
  const matte = lazy ? new THREE.MeshStandardMaterial({ color: 0x3b3e3c, roughness: 0.62, metalness: 0.48 }) : null
  const node = (file: THREE.Object3D | undefined, name: string) => file?.getObjectByName(name)?.clone(true)

  function whole(id: string, ...grips: string[]): THREE.Object3D | null {
    const g = node(files.get(id), 'gun')
    if (!g) return null
    g.name = id
    if (known(id)) return g
    for (const grip of grips) {
      const h = node(hands, `${id}_${grip}`)
      if (h) {
        h.name = grip
        g.add(h)
      }
    }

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
    knife: () => ((known('knife') || hands) && whole('knife', 'hand')) || blocks.knife(known('knife')),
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
