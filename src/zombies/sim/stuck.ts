import * as THREE from 'three'
import type { WindowSpot } from '../../contract.ts'
import { STUCK } from '../tuning.ts'
import { long } from '../turns.ts'
import type { SimCtx } from './context.ts'
import { Mode, type Drowned } from './drowned.ts'
import type { Playback } from './playback.ts'
import type { Windows } from './windows.ts'

const V = new THREE.Vector3(),
  W = new THREE.Vector3(),
  D = new THREE.Vector3()

export function createStuck(
  ctx: SimCtx,
  { windowOf, begin }: Windows,
  { play, gaitClip }: Playback,
): (z: Drowned) => void {
  function hidden(x: number, y: number, zz: number) {
    const e = ctx.player.eye(V)
    W.set(x - e.x, y + 1.2 - e.y, zz - e.z)
    const d = W.length()
    if (d < 5) return false
    W.multiplyScalar(1 / d)
    const l = ctx.player.look(D)
    if (l.dot(W) < 0.35) return true
    return !!ctx.world.ray(e, W, d - 0.3)
  }

  function awayFromEyes() {
    let best: WindowSpot | null = null,
      score = Infinity
    for (const s of ctx.world.windows) {
      if (!ctx.world.path(s.inside, ctx.player.position).length) continue
      const w = windowOf(s),
        o = s.outside,
        v =
          w.users * 3 +
          (hidden(o.x, o.y, o.z) ? 0 : 8) +
          long(o.x - ctx.player.position.x, o.z - ctx.player.position.z) * 0.1
      if (v < score) {
        score = v
        best = s
      }
    }
    return best
  }

  return function watch(z) {
    const p = z.position
    if (long(p.x - z.markX, p.y - z.markY, p.z - z.markZ) > STUCK.moved || z.mode === Mode.Attack) {
      z.markX = p.x
      z.markY = p.y
      z.markZ = p.z
      z.markAt = ctx.now
      return
    }
    const t = ctx.now - z.markAt
    if (t < STUCK.seconds || !(hidden(p.x, p.y, p.z) || t > STUCK.seen)) return
    const window = awayFromEyes()
    z.markAt = ctx.now
    if (window) {
      begin(z, window)
      play(z, gaitClip(z), 0)
    }
  }
}
