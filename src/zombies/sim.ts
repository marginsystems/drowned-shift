import type * as THREE from 'three'
import type { WindowSpot, ZombieHit, Zombies } from '../contract.ts'
import { createCrowd } from './crowd.ts'
import { LooseHeads } from './head.ts'
import type { Cast, Clip, Rig } from './motion.ts'
import { LooseArms } from './sever.ts'
import { createArrival } from './sim/arrive.ts'
import { createAttack } from './sim/attack.ts'
import { createBlasts } from './sim/blast.ts'
import { createClimb } from './sim/climb.ts'
import { createContacts } from './sim/contacts.ts'
import type { Clock, SimCtx } from './sim/context.ts'
import { createDamage } from './sim/damage.ts'
import { createDice } from './sim/dice.ts'
import { createDeath } from './sim/die.ts'
import { Mode, type Drowned } from './sim/drowned.ts'
import { createFeigning } from './sim/feign.ts'
import { createFloor } from './sim/floor.ts'
import { createHunt } from './sim/hunt.ts'
import { createListening } from './sim/listen.ts'
import { createModes } from './sim/modes.ts'
import { createPins } from './sim/pins.ts'
import { createPlanks } from './sim/planks.ts'
import { createPlayback } from './sim/playback.ts'
import { createPosing } from './sim/pose.ts'
import { createRoster } from './sim/roster.ts'
import { createRoute } from './sim/route.ts'
import { createSill } from './sim/sill.ts'
import { createSpawning, type Newcomer } from './sim/spawn.ts'
import { createStaggering } from './sim/stagger.ts'
import { createStare } from './sim/stare.ts'
import { createStuck } from './sim/stuck.ts'
import { createVoice } from './sim/voice.ts'
import { createWalk } from './sim/walk.ts'
import { createWindows } from './sim/windows.ts'
import type { Shown } from './view/shown.ts'

export interface Sim {
  readonly all: Drowned[]
  readonly list: Drowned[]
  readonly shown: Shown[]
  readonly arms: LooseArms
  readonly heads: LooseHeads
  readonly alive: number
  readonly tick: number
  step: (dt: number) => void
  reset: () => void
  spawn: (at: WindowSpot, o: Newcomer) => number | null
  ray: (o: THREE.Vector3, d: THREE.Vector3, max: number) => ZombieHit[]
  near: (p: THREE.Vector3, d: THREE.Vector3, reach: number, half: number) => ZombieHit[]
  damage: Zombies['damage']
  blast: (at: THREE.Vector3, radius: number, amount: number, weapon: string) => void
  killAll: (by: 'pickup') => void
  pin: (id: number, to: THREE.Vector3, seconds: number) => void
  hurry: () => void
}

export function createSim(ctx: SimCtx, rig: Rig, clips: Map<string, Clip>, cast: Cast, even: Cast = cast): Sim {
  const clock: Clock = { tick: 0 },
    arms = new LooseArms(),
    heads = new LooseHeads(rig),
    crowd = createCrowd(ctx, rig)

  const dice = createDice(ctx),
    voice = createVoice(ctx),
    modes = createModes(ctx),
    playback = createPlayback(ctx, rig, { clips, cast, even }),
    walk = createWalk(ctx, rig, playback),
    windows = createWindows(ctx, dice, modes),
    roster = createRoster(),
    contacts = createContacts(rig, roster),
    route = createRoute(ctx, roster),
    watch = createStuck(ctx, windows, playback)

  const attack = createAttack(ctx, { dice, voice, playback, modes, walk, roster }),
    feigning = createFeigning(ctx, { dice, voice, roster, attack }),
    floor = createFloor(ctx, rig, { dice, voice, playback, modes, walk, feigning }),
    climb = createClimb(ctx, rig, { dice, voice, playback, modes, walk, floor, contacts }),
    sill = createSill(ctx, { voice, playback, walk, windows, climb }),
    pull = createPlanks(ctx, { dice, voice, playback, walk, windows, attack, climb, sill }),
    arrival = createArrival(ctx, { playback, modes, walk, windows }),
    listening = createListening(ctx, { dice, voice, playback, modes, walk, roster }),
    hunt = createHunt(ctx, { clock, dice, voice, playback, modes, walk, route, attack, listening }),
    stare = createStare(ctx, { voice, playback, modes, walk, route, listening })

  const staggering = createStaggering(ctx, { dice, voice, playback, modes, walk }),
    death = createDeath(ctx, { dice, playback, modes, floor, roster, arms, heads }),
    damage = createDamage(ctx, rig, {
      dice,
      voice,
      playback,
      modes,
      floor,
      feigning,
      staggering,
      death,
      roster,
      arms,
    }),
    blasts = createBlasts(ctx, { voice, contacts, damage, death, roster }),
    pins = createPins(ctx, { dice, playback, modes, roster })

  const pose = createPosing(ctx, rig, roster, voice, crowd),
    spawning = createSpawning(ctx, rig, { dice, voice, playback, roster, windows, pose })

  const act: Record<Mode, (z: Drowned, dt: number) => void> = {
    [Mode.Rise]: arrival.rise,
    [Mode.Approach]: arrival.approach,
    [Mode.Pull]: pull,
    [Mode.Climb]: climb.climb,
    [Mode.Chase]: hunt,
    [Mode.Stare]: stare,
    [Mode.Attack]: attack.fight,
    [Mode.Stagger]: staggering.stagger,
    [Mode.Down]: floor.down,
    [Mode.Up]: floor.up,
    [Mode.Dying]: death.dying,
  }

  function live(z: Drowned, dt: number) {
    z.since += dt
    if (z.pinned > ctx.now && z.alive && !z.fall.on && z.mode !== Mode.Climb) pins.held(z, dt)
    else act[z.mode](z, dt)
    if (z.body < 0) return
    if (z.alive && z.mode >= Mode.Approach && z.mode !== Mode.Climb) {
      if (z.mode === Mode.Pull) z.markAt = ctx.now
      else if (z.mode < Mode.Down) watch(z)
    }
    pose(z, dt)
  }

  const { all, list } = roster

  return {
    all,
    list,
    shown: [...all, ...arms.slots, ...heads.slots],
    arms,
    heads,
    get alive() {
      return roster.alive
    },
    get tick() {
      return clock.tick
    },
    step(dt) {
      clock.tick++
      for (const z of list) z.impact.step(dt)
      crowd.step(list, dt)
      arms.step(ctx.world, dt)
      heads.step(ctx.world, dt)
      listening.step()
      feigning.step()
      for (let i = list.length - 1; i >= 0; i--) live(list[i], dt)
    },
    reset() {
      roster.reset()
      windows.clear()
      contacts.reset()
      death.reset()
      attack.reset()
      listening.reset()
      feigning.reset()
      crowd.reset()
      arms.clear()
      heads.clear()
      clock.tick = 0
    },
    spawn: spawning.spawn,
    ray: contacts.ray,
    near: contacts.near,
    damage,
    blast: blasts.blast,
    killAll: blasts.killAll,
    pin: pins.pin,
    hurry: spawning.hurry,
  }
}
