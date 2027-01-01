import * as THREE from 'three'
import type { Ctx, Gait, ZombieView } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import type { Desk } from '../../src/sound/index.ts'
import type { Strip } from '../../src/sound/mixer.ts'
import { Card, deskOn, v, type Note } from './card.ts'

interface Room {
  ctx: Ctx
  desk: Desk
  card: Card
  list: ZombieView[]
  made: Note[]
  sources: () => Note[]
  spots: () => Strip[]
  line: (name: string) => number
  wake: () => void
  run: (seconds: number) => void
  shot: () => void
  one: (id: number, x: number, z: number, gait?: Gait) => ZombieView
}

export function room(): Room {
  const list: ZombieView[] = [],
    card = new Card()
  const ctx = {
    bus: createBus(),
    camera: new THREE.PerspectiveCamera(),
    settings: { volume: 1, music: 0.6, muted: false },
    random: () => {
      throw new Error('sound drew from the simulation')
    },
    world: { start: { zone: 'a' }, windows: [], zones: [], zoneAt: () => 'a', ray: () => null },
    player: { position: v(), health: 100, maxHealth: 100, alive: true },
    weapons: { stats: {} },
    zombies: { list },
    rules: { left: 5, boards: new Map() },
    fx: { timeScale: 1 },
  } as unknown as Ctx
  const desk = deskOn(ctx, card, 1)
  return {
    ctx,
    desk,
    card,
    list,
    made: card.made,
    sources: () => card.made.filter(n => n.kind === 'BufferSource'),
    spots: () => (desk.mixer as unknown as { spots: Strip[] }).spots,
    line: name => (desk.air as unknown as { lines: Map<string, { was: number }> }).lines.get(name)?.was ?? 0,
    wake() {
      void desk.init()
      desk.wake()
      ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
    },
    run(seconds) {
      for (let i = 0; i < seconds * 60; i++) {
        card.currentTime += 1 / 60
        desk.step(1 / 60)
        desk.frame(1 / 60, 0)
      }
    },
    shot() {
      ctx.bus.emit('weapon:fire', { weapon: 'lmg', origin: v(), dir: v(0, 0, -1), muzzle: v() })
    },
    one(id, x, z, gait = 'walk') {
      const o: ZombieView = { id, position: v(x, 0, z), yaw: 0, gait, state: 'chase', health: 100 }
      list.push(o)
      return o
    },
  }
}
