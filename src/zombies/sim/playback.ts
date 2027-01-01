import { STEP } from '../../contract.ts'
import { match, Pose, sample, type Cast, type Clip, type Rig } from '../motion.ts'
import { BROKEN, RATE } from '../tuning.ts'
import type { SimCtx } from './context.ts'
import type { Drowned } from './drowned.ts'

interface Clips {
  clips: Map<string, Clip>
  cast: Cast
  even: Cast
}

export interface Playback {
  readonly cast: Cast
  clip: (name: string) => Clip
  play: (z: Drowned, name: string, seconds: number, at?: number, rate?: number) => void
  gaitClip: (z: Drowned) => string
  kept: (z: Drowned, c: Clip) => number
  like: (z: Drowned, c: Clip) => number
  stride: (z: Drowned, speed: number, fade?: number) => void
  stand: (z: Drowned, fade?: number) => void
}

export const PACE = 8 * STEP

const NEXT = new Pose()

export function createPlayback(ctx: SimCtx, rig: Rig, { clips, cast, even }: Clips): Playback {
  const clip = (n: string) => clips.get(n) ?? clips.get('idle')!

  function play(z: Drowned, name: string, seconds: number, at = 0, rate = 1) {
    const c = clip(name)
    sample(c, at, NEXT)
    z.fadeIn.begin(z.shown, NEXT, seconds)
    z.clip = c
    z.at = at
    z.rate = rate
  }

  function gaitClip(z: Drowned, from = cast) {
    const names = from[z.gait]
    return names[Math.floor(z.seed * 977) % names.length]
  }

  function kept(z: Drowned, c: Clip) {
    const own = c.speed * z.size * rig.bodies[z.body].hip
    return own > 0.05 ? Math.min(RATE[1], z.going / own) : 1
  }

  function like(z: Drowned, c: Clip) {
    return c.speed > 0.05 && cast !== even ? clip(gaitClip(z, even)).speed / c.speed : 1
  }

  function stride(z: Drowned, speed: number, fade = 0.28) {
    const name = z.clip.travel > 0.05 && z.clip.loop && cast[z.gait].includes(z.clip.name) ? z.clip.name : gaitClip(z),
      c = clip(name)
    const fresh = z.clip !== c
    if (fresh) {
      play(z, name, fade, c.loop ? match(c, z.shown) : 0)
      z.pace = kept(z, c)
    }
    const l = like(z, c),
      own = c.speed * z.size * rig.bodies[z.body].hip,
      to = Math.min(RATE[1], RATE[1] * l, Math.max(RATE[0] * l, own > 0.05 ? speed / own : 1)),
      step = PACE * l
    z.pace += Math.max(-step, Math.min(step, to - z.pace))
    z.rate =
      z.pace *
      (1 + BROKEN[z.gait].lurch * Math.sin(ctx.now * 1.7 + z.seed * 60) * Math.sin(ctx.now * 0.73 + z.seed * 170))
  }

  function stand(z: Drowned, fade = 0.35) {
    const c = z.gait === 'crawl',
      n = c ? gaitClip(z) : cast.idle[Math.floor(z.seed * 631) % cast.idle.length]
    if (z.clip !== clip(n)) play(z, n, fade, z.seed * 2)
    if (c) z.rate = z.pace = 0
    else z.rate = 1
  }

  return { cast, clip, play, gaitClip: z => gaitClip(z), kept, like, stride, stand }
}
