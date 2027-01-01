import * as THREE from 'three'
import { B } from '../bones.ts'
import type { Mood } from '../face.ts'
import type { SimCtx } from './context.ts'
import type { Drowned } from './drowned.ts'

export interface Voice {
  point: (x: number, y: number, z: number) => THREE.Vector3
  growl: (z: Drowned, mood: Mood) => void
}

export function createVoice(ctx: SimCtx): Voice {
  const pool = Array.from({ length: 96 }, () => new THREE.Vector3())
  let pi = 0

  const point = (x: number, y: number, z: number) => pool[pi++ % pool.length].set(x, y, z)

  function growl(z: Drowned, mood: 'idle' | 'chase' | 'attack' | 'hurt' | 'scream') {
    z.face.say(mood)
    z.growlAt = ctx.now + 2.5 + ctx.random() * 6
    ctx.bus.emit('zombie:growl', {
      id: z.id,
      at: point(z.wp[B.head * 3], z.wp[B.head * 3 + 1], z.wp[B.head * 3 + 2]),
      mood,
    })
  }

  return { point, growl }
}
