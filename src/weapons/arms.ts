import type * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { Ctx } from '../contract.ts'
import { createArm, type Arm, type Grips } from './arms/arm.ts'
import { longer } from './arms/sleeve.ts'

export type { Arm, Fingers, Fitting, Side } from './arms/arm.ts'
export type { Fitted } from './arms/fitting.ts'

export interface Arms {
  root: THREE.Object3D
  meshes: THREE.SkinnedMesh[]
  left: Arm
  right: Arm
  frame(dt: number): void
  snap(): void
}

type Needs = Pick<Ctx, 'assets' | 'renderer'>

export async function loadArms(ctx: Needs): Promise<Arms | null> {
  try {
    const file = (await ctx.assets.gltf('weapons/arms.glb')).scene,
      root = clone(file).getObjectByName('arms')!,
      grips = root.userData.grips as Record<'L' | 'R', Grips>
    const left = createArm(root, 'left', grips.L),
      right = createArm(root, 'right', grips.R),
      meshes = [left.arm.mesh, right.arm.mesh]
    dress(meshes, ctx.renderer)
    root.removeFromParent()
    return {
      root,
      meshes,
      left: left.arm,
      right: right.arm,
      frame(dt) {
        left.frame(dt)
        right.frame(dt)
      },
      snap() {
        left.snap()
        right.snap()
      },
    }
  } catch (e) {
    console.warn('The arms did not load:', e instanceof Error ? e.message : e)
    return null
  }
}

function dress(meshes: readonly THREE.SkinnedMesh[], renderer: Partial<Ctx['renderer']> | undefined) {
  const sharp = Math.min(16, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1),
    sent = new Set<THREE.Texture>()
  for (const o of meshes) {
    o.geometry = longer(o.geometry)

    o.frustumCulled = false
    o.receiveShadow = true
    o.castShadow = false
    const m = o.material as THREE.MeshStandardMaterial
    for (const t of [m.map, m.normalMap, m.roughnessMap])
      if (t && !sent.has(t)) {
        sent.add(t)
        t.anisotropy = sharp
        renderer?.initTexture?.(t)
      }
  }
}
