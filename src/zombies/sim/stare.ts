import { CHARGE } from '../tuning.ts'
import { long, yawTo } from '../turns.ts'
import type { SimCtx } from './context.ts'
import type { Drowned } from './drowned.ts'
import type { Listening } from './listen.ts'
import type { Modes } from './modes.ts'
import type { Playback } from './playback.ts'
import type { Route } from './route.ts'
import type { Voice } from './voice.ts'
import type { Walk } from './walk.ts'

interface StareNeeds {
  voice: Voice
  playback: Playback
  modes: Modes
  walk: Walk
  route: Route
  listening: Listening
}

export function createStare(
  ctx: SimCtx,
  { voice, playback, modes, walk, route, listening }: StareNeeds,
): (z: Drowned, dt: number) => void {
  const { stand } = playback,
    { chase, spent } = modes,
    { turnTo, go } = walk

  function windUp(z: Drowned, dx: number, dz: number, dt: number) {
    stand(z)
    go(z, 0, dt)
    z.look = 1
    const turn = turnTo(z, yawTo(dx, dz), dt * 3)
    if (z.since < CHARGE.wind) return
    route.findWay(z)
    const may =
      z.direct &&
      turn < 0.55 &&
      long(dx, dz) > 2 &&
      ctx.player.alive &&
      ctx.rules.foreman?.id === z.id &&
      z.gait === 'run'
    if (may) z.gait = 'sprint'
    else spent(z)
    chase(z)
  }

  return function stare(z, dt) {
    const p = ctx.player.position
    if (z.charging) {
      windUp(z, p.x - z.position.x, p.z - z.position.z, dt)
      return
    }
    if (z.hark) {
      listening.listen(z, dt)
      return
    }
    const roar = playback.cast.stare.includes(z.clip.name)
    go(z, 0, dt)
    if (!roar) stand(z)
    turnTo(z, yawTo(p.x - z.position.x, p.z - z.position.z), dt * (roar ? 2 : 1.1))
    z.look = Math.min(1, z.look + dt * 3)
    if (z.since > z.until || long(p.x - z.position.x, p.z - z.position.z) < 2) {
      const first = !z.stared
      z.stared = true
      if (first) voice.growl(z, 'scream')
      chase(z)
    }
  }
}
