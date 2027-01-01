import type { Gait, WindowSpot } from '../../contract.ts'
import { sample, type Rig } from '../motion.ts'
import { LOOKS } from '../outfits.ts'
import { BROKEN, GAITS, QUICKER } from '../tuning.ts'
import { WRONGS } from '../wrong.ts'
import type { SimCtx } from './context.ts'
import type { Dice } from './dice.ts'
import type { Drowned } from './drowned.ts'
import type { Playback } from './playback.ts'
import type { Roster } from './roster.ts'
import type { Voice } from './voice.ts'
import type { Windows } from './windows.ts'

export interface Newcomer {
  health: number
  gait: Gait
  damage: number
}

interface Spawning {
  spawn: (at: WindowSpot, o: Newcomer) => number | null
  hurry: () => void
}

interface SpawningNeeds {
  dice: Dice
  voice: Voice
  playback: Playback
  roster: Roster
  windows: Windows
  pose: (z: Drowned, dt: number) => void
}

export function createSpawning(ctx: SimCtx, rig: Rig, needs: SpawningNeeds): Spawning {
  const { dice, voice, playback, roster, windows, pose } = needs,
    { between } = dice,
    { list } = roster

  function unlike(z: Drowned, n: number, from: number, of: (o: Drowned) => number) {
    let best = from % n,
      few = Infinity
    for (let i = 0; i < n; i++) {
      const k = (from + i) % n
      let same = 0
      for (const o of list) if (o !== z && o.body === z.body && of(o) === k) same += o.alive ? 2 : 1
      if (same < few) {
        few = same
        best = k
      }
    }
    return best
  }

  function figure() {
    const n = rig.bodies.length,
      from = Math.floor(ctx.random() * n)
    let best = from,
      few = Infinity
    for (let i = 0; i < n; i++) {
      const b = (from + i) % n
      let same = 0
      for (const o of list) if (o.body === b) same++
      if (same < few) {
        few = same
        best = b
      }
    }
    return best
  }

  function looks(z: Drowned) {
    z.seed = ctx.random()
    z.body = figure()
    z.size = 0.92 + ctx.random() * 0.14
  }

  function habits(z: Drowned) {
    z.quick = Math.min(QUICKER.most, 1 + QUICKER.perTide * Math.max(0, ctx.rules.tide - 1))
    z.speed = between(GAITS[z.gait].speed) * z.quick
    z.tilt = (ctx.random() - 0.5) * 0.9
    z.twitchAt = ctx.now + ctx.random() * 3
    z.wrong = unlike(z, WRONGS.length, Math.floor(z.seed * 311), o => o.wrong)
    z.outfit = unlike(z, LOOKS, Math.floor(z.seed * 523), o => o.outfit)
    z.mirror = (Math.floor(z.seed * 1999) & 1) === 1
    z.shows = BROKEN[z.gait].shows
    z.stared = z.gait === 'walk'
    z.growlAt = ctx.now + 1 + ctx.random() * 4
  }

  function firstPose(z: Drowned) {
    z.face.reset(z.seed)
    z.see.fill(-99)
    z.bent.fill(-9)
    z.clip = playback.clip(playback.gaitClip(z))
    z.at = z.seed * z.clip.seconds
    z.rate = 0.6
    sample(z.clip, z.at, z.shown)
  }

  function spawn(at: WindowSpot, o: Newcomer): number | null {
    const z = roster.take()
    if (!z) return null
    z.gait = o.gait
    z.health = z.full = o.health
    z.damage = o.damage
    looks(z)
    habits(z)
    firstPose(z)
    windows.begin(z, at)
    roster.join(z)
    pose(z, 0)
    ctx.bus.emit('zombie:spawn', {
      id: z.id,
      gait: z.gait,
      at: voice.point(z.position.x, at.outside.y, z.position.z),
    })
    return z.id
  }

  function hurry() {
    for (const z of list)
      if (z.alive && z.gait === 'walk') {
        z.gait = 'run'
        z.speed = between(GAITS.run.speed) * z.quick
        z.stared = false
      }
  }

  return { spawn, hurry }
}
