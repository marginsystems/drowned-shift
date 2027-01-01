import { existsSync, readFileSync } from 'node:fs'
import * as THREE from 'three'
import { STEP, type Bus, type Events, type Gait, type Player, type Rules } from '../../src/contract.ts'
import { plainCast, plainClips, plainRig } from '../../src/zombies/fallback.ts'
import {
  castOf,
  readClips,
  readRig,
  type Cast,
  type Clip,
  type ClipFile,
  type Rig,
  type RigFile,
} from '../../src/zombies/motion.ts'
import { createSim, type Sim } from '../../src/zombies/sim.ts'
import type { SimCtx } from '../../src/zombies/sim/context.ts'
import { makeLevel, type Level } from './level.ts'
import { stubBus } from './stubs.ts'

export function mulberry(seed: number) {
  let a = seed >>> 0
  return (): number => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const dir = new URL('../../public/zombies/', import.meta.url),
  text = (f: string): unknown => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as unknown

export const sourceOnOneLine = (file: string): string => readFileSync(file, 'utf8').replace(/\s+/g, ' ')

interface ClipFiles {
  table: ClipFile
  bin: ArrayBuffer
}

export const read = (at: URL): ClipFiles => {
  const b = readFileSync(new URL('clips.bin', at))
  return {
    table: JSON.parse(readFileSync(new URL('clips.json', at), 'utf8')) as ClipFile,
    bin: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
  }
}

const own = new URL('../../public/local/zombies/', import.meta.url)
export const captured = existsSync(new URL('clips.json', own))

interface Files {
  rig: Rig
  clips: Map<string, Clip>
  cast: Cast
  even: Cast
}

export function files(plain = false, more = false): Files {
  if (plain) {
    const c = plainClips()
    return { rig: readRig(plainRig), clips: readClips(c.table, c.bin), cast: plainCast, even: plainCast }
  }
  const p = plainClips(),
    free = read(dir),
    top = more ? read(own) : null,
    clips = new Map([
      ...readClips(p.table, p.bin),
      ...readClips(free.table, free.bin),
      ...(top ? readClips(top.table, top.bin) : []),
    ]),
    cast = castOf(plainCast, free.table.cast, clips)
  return {
    rig: readRig(text('rig.json') as RigFile),
    clips,
    cast: top ? castOf(cast, top.table.cast, clips) : cast,
    even: cast,
  }
}

export interface StageOptions {
  seed?: number
  plain?: boolean
  captured?: boolean
  boards?: number
  walk?: boolean
  up?: number
  dress?: ((f: Files) => void) | undefined
}

interface Logged {
  t: number
  name: string
  e: unknown
}

export interface Stage extends Level {
  bus: Bus
  log: Logged[]
  player: Player & { yaw: number }
  rules: Rules & { tide: number }
  boards: Map<string, number>
  ctx: SimCtx
  sim: Sim
  step: () => void
  spawn: (id: string, gait?: Gait, health?: number) => number | null
  stats: { hurt: number }
  run: (seconds: number, each?: () => void) => void
}

export function stage(o: StageOptions = {}): Stage {
  const level = makeLevel(),
    up = o.up ?? 0,
    bus = stubBus(),
    log: Logged[] = []
  const hurt: number[] = [],
    position = new THREE.Vector3(0, up, 1),
    stats = { hurt: 0 }
  if (up) {
    const path = level.world.path.bind(level.world)
    level.world.path = (a, b) => path(a, b).map(p => p.setY(up))
    for (const b of new Set([...level.boxes, level.door])) {
      b.y0 += up
      b.y1 += up
    }
    for (const w of level.world.windows) for (const p of [w.position, w.inside, w.outside]) p.y += up
  }
  const player = {
    position,
    velocity: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    alive: true,
    health: 100,
    maxHealth: 100,
    radius: 0.32,
    eye: (v: THREE.Vector3) => v.copy(position).setY(position.y + 1.65),
    look: (v: THREE.Vector3) => v.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)),
    hurt(d: number) {
      stats.hurt++
      hurt.push(d)
    },
  } as unknown as Player & { yaw: number }
  const boards = new Map(level.world.windows.filter(w => w.sill > 0).map(w => [w.id, o.boards ?? 6]))
  const rules = {
    tide: 1,
    boards,
    breakBoard(id: string) {
      const n = Math.max(0, (boards.get(id) ?? 0) - 1)
      boards.set(id, n)
      return n
    },
  } as unknown as Rules & { tide: number }
  const ctx: SimCtx = { bus, now: 0, random: mulberry(o.seed ?? 1), world: level.world, player, rules }
  for (const n of [
    'zombie:spawn',
    'zombie:hit',
    'zombie:die',
    'zombie:swing',
    'zombie:growl',
    'zombie:step',
  ] as (keyof Events)[])
    bus.on(n, e => {
      log.push({ t: ctx.now, name: n, e: structuredClone({ ...e }) })
    })
  const f = files(o.plain, o.captured)
  o.dress?.(f)
  const sim = createSim(ctx, f.rig, f.clips, f.cast, f.even),
    route = [
      [0, 1],
      [3.5, -3],
      [8, 2.5],
      [11, -3],
      [7, -3],
      [3, 2],
      [-3, -2.5],
      [-3, 2],
    ]
  let leg = 0

  function step() {
    ctx.now += STEP
    if (o.walk) {
      const t = route[leg % route.length],
        dx = t[0] - position.x,
        dz = t[1] - position.z,
        d = Math.hypot(dx, dz)
      if (d < 0.3) leg++
      else {
        const p = level.world.path(position, new THREE.Vector3(t[0], 0, t[1]))[0]
        const x = p.x - position.x,
          z = p.z - position.z,
          l = Math.hypot(x, z) || 1
        player.yaw = Math.atan2(-x, -z)
        level.world.move(position, new THREE.Vector3((x / l) * 2.4 * STEP, 0, (z / l) * 2.4 * STEP), 0.32, 1.8)
      }
    }
    sim.step(STEP)
  }

  const spawn = (id: string, gait: Gait = 'walk', health = 100) =>
    sim.spawn(
      level.world.windows.find(w => w.id === id)!,
      { health, gait, damage: 34 },
    )
  return {
    ...level,
    bus,
    log,
    player,
    rules,
    boards,
    ctx,
    sim,
    step,
    spawn,
    stats,
    run(seconds: number, each?: () => void) {
      for (let i = 0; i < seconds / STEP; i++) {
        step()
        each?.()
      }
    },
  }
}
