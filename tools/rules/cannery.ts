import type { Bus, Ctx, Events, HitPart, Rules, ZombieHit, ZombieView } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { createDice } from '../../src/core/random.ts'
import { createRules } from '../../src/rules/index.ts'
import { atRest, createHands, type Play } from './cannery/hands.ts'
import { idle, type CanneryCtx } from './cannery/parts.ts'
import { createPlayer, type CanneryPlayer } from './cannery/player.ts'
import { createWeapons, type CanneryWeapons } from './cannery/weapons.ts'
import { createWorld, type CanneryWorld } from './cannery/world.ts'
import { createZombies, type CanneryZombies } from './cannery/zombies.ts'

interface Logged {
  name: keyof Events
  e: unknown
  now: number
}

export interface Cannery {
  ctx: Ctx
  bus: Bus
  rules: Rules
  world: CanneryWorld
  player: CanneryPlayer
  weapons: CanneryWeapons
  zombies: CanneryZombies
  play: Play
  log: Logged[]
  keep: boolean
  aim(b: ZombieView, part?: HitPart): ZombieHit
  reset(): void
  step(dt?: number): void
  run(seconds: number, dt?: number): void
  count(name: keyof Events): number
  of<K extends keyof Events>(name: K): Events[K][]
}

function createCannery(seed: number, spawns: boolean): Cannery {
  const bus = createBus(),
    dice = createDice(seed),
    play = atRest(),
    hands = createHands(play),
    log: Logged[] = []

  const ctx = { bus, random: () => dice.random(), now: 0, quality: 'low', input: hands } as CanneryCtx
  const world = (ctx.world = createWorld()),
    player = (ctx.player = createPlayer(ctx, play)),
    weapons = (ctx.weapons = createWeapons(ctx)),
    zombies = (ctx.zombies = createZombies(ctx, spawns))
  ctx.stations = { ...idle, crateAt: world.crates[0] }
  const rules = (ctx.rules = createRules(ctx))

  bus.on('door:open', e => world.setDoor(e.door, true))
  const send = bus.emit.bind(bus)
  bus.emit = (name, e) => {
    if (cannery.keep) log.push({ name, e, now: ctx.now })
    send(name, e)
  }

  const cannery: Cannery = {
    ctx,
    bus,
    rules,
    world,
    player,
    weapons,
    zombies,
    play,
    log,
    keep: true,
    aim: (b, part) => zombies.aim(b, part),
    reset() {
      for (const part of [world, player, weapons, zombies, rules]) part.reset()
      log.length = 0
      Object.assign(play, atRest())
      hands.lift()
    },
    step(dt = 1 / 60) {
      if (!play.use) hands.lift()
      ctx.now += dt
      player.step(dt)
      weapons.step(dt)
      zombies.step(dt)
      rules.step(dt)
    },
    run(seconds, dt = 1 / 60) {
      for (let n = Math.round(seconds / dt); n > 0; n--) cannery.step(dt)
    },
    count: name => log.reduce((n, l) => n + (l.name === name ? 1 : 0), 0),
    of: <K extends keyof Events>(name: K) => log.filter(l => l.name === name).map(l => l.e as Events[K]),
  }
  return cannery
}

export async function startCannery(seed = 1, o: { spawns?: boolean } = {}): Promise<Cannery> {
  const c = createCannery(seed, o.spawns ?? true)
  await c.rules.init()
  c.reset()
  return c
}
