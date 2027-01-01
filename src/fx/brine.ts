// The sea comes in with them. Footfalls kick water backwards. The Foreman
// draws water in as he braces, then splits it with his shoulders.
// Use the same lit pool as the spray from a falling body, including the
// occlusion of lamps by walls and the light of a shot passing through.
import type { Ctx, ZombieView } from '../contract.ts'
import { TILE } from './atlas.ts'
import { GRAIN, type Grain, type Particles } from './particles.ts'

const FOAM: Grain = {
  ...GRAIN,
  life: 0.58,
  size: 0.12,
  grow: 0.48,
  r: 1.5,
  g: 3.75,
  b: 5.1,
  a: 0.2,
  fall: -0.6,
  drag: 3,
  tile: TILE.mist,
  spin: 1.4,
  soft: 0.18,
}
const WAKE: Grain = { ...FOAM, life: 0.48, grow: 0.26, r: 2.2, g: 2.7, b: 3.2, a: 0.26, tile: TILE.mist }
const SHRED: Grain = { ...FOAM, size: 0.17, grow: 0.52, a: 0.36, spin: -1.6, tile: TILE.wisp }
const DROP: Grain = {
  ...GRAIN,
  size: 0.011,
  grow: 0.007,
  life: 0.43,
  r: 3,
  g: 5,
  b: 6,
  a: 0.95,
  stretch: 0.025,
  drag: 1,
  tile: TILE.drop,
}
const LIFT: Grain = {
  ...DROP,
  tile: TILE.streak,
  life: 0.53,
  size: 0.009,
  grow: 0.004,
  r: 1.5,
  g: 6,
  b: 8,
  stretch: 0.046,
  fall: 3.5,
}
const CREST: Grain = {
  ...SHRED,
  life: 0.46,
  size: 0.14,
  grow: 0.43,
  r: 2.8,
  g: 5.4,
  b: 6.8,
  a: 0.56,
  drag: 1.9,
  fall: 5,
  soft: 0.06,
}
const SPRAY: Grain = { ...LIFT, size: 0.017, grow: 0.006, life: 0.38, r: 4, g: 8, b: 9, fall: 8, stretch: 0.037 }
const WIND = 0.86 // Length of the cry (CHARGE.wind). Only the gait can signal launch.

export function createBrine(ctx: Ctx, particles: Pick<Particles, 'add'>, random: () => number) {
  let next = 0,
    side = 1,
    feet = 0
  let current: number | undefined,
    wind = 0,
    rushing = false
  function settle() {
    current = undefined
    wind = 0
    rushing = false
  }
  const sparse = () => ctx.quality === 'low' || ctx.settings?.fewerFlashes
  function body(id: number): ZombieView | undefined {
    return ctx.zombies.list.find(z => z.id === id)
  }
  const turn = () => random() * Math.PI * 2
  const marked = (id: number) => ctx.rules.foreman?.id === id
  // Work in the runner's frame. On takeoff the water peels back from
  // both boots. On a stop the crest carries on past either shoulder.
  function split(z: ZombieView, hit?: ZombieView['position']) {
    const p = hit ?? z.position,
      floor = z.position.y
    const y = hit ? Math.max(floor + 0.18, Math.min(p.y, floor + 1.24)) : floor + 0.1
    const x = Math.sin(z.yaw),
      w = Math.cos(z.yaw),
      count = sparse() ? 7 : 15
    for (let s = -1; s <= 1; s += 2) {
      for (let i = 0; i < count; i++) {
        const offset = s * (hit ? 0.1 : 0.2),
          out = s * (2.2 + random() * 3.3)
        const back = (hit ? -1 : 1) * (0.6 + random() * 2.1)
        const up = hit ? random() * 3 - 1 : 1.2 + random() * 2.2
        const grain = i % 5 === 0 ? CREST : i % 2 ? SPRAY : DROP
        particles.add(
          p.x + w * offset,
          y,
          p.z - x * offset,
          w * out + x * back,
          up,
          -x * out + w * back,
          grain,
          turn(),
          floor,
        )
      }
    }
  }
  function listen() {
    ctx.bus.on('zombie:step', e => {
      if (e.gait !== 'run' && e.gait !== 'sprint') return
      const boss = marked(e.id),
        low = ctx.quality === 'low'
      if (!boss && (feet < 1 || ctx.player.position.distanceToSquared(e.at) > (low ? 36 : 100))) return
      const z = body(e.id)
      if (!z || z.state !== 'chase') return
      if (!boss) feet--
      const p = e.at,
        x = Math.sin(z.yaw),
        w = Math.cos(z.yaw),
        fast = e.gait === 'sprint' ? 1.4 : 1
      particles.add(p.x, p.y + 0.075, p.z, x * fast, 0.5, w * fast, boss ? FOAM : WAKE, turn(), p.y)
      for (let i = (boss ? 2 : 1) * (low ? 2 : 4); i--;) {
        const back = (0.3 + random() * 1.5) * fast,
          across = (random() - 0.5) * 2.7
        particles.add(
          p.x,
          p.y + 0.02,
          p.z,
          x * back + w * across,
          (0.5 + random()) * fast,
          w * back - x * across,
          DROP,
          turn(),
          p.y,
        )
      }
    })
    ctx.bus.on('zombie:growl', e => {
      if (!marked(e.id) || e.mood !== 'scream') return
      const z = body(e.id)
      if (z?.state !== 'chase' || z.gait !== 'run') return
      current = e.id
      wind = next = 0
      rushing = false
    })
    ctx.bus.on('zombie:hit', e => {
      // The sim has already returned the runner to his ordinary gait.
      // Consume the charge once, even for several hits in one tick.
      if (current !== e.id || e.damage <= 0) return
      settle()
      const z = body(e.id)
      if (marked(e.id) && !e.lethal && z?.state === 'chase' && z.gait !== 'crawl' && ctx.player.alive !== false)
        split(z, e.point)
    })
    ctx.bus.on('foreman:down', e => {
      if (e.id === current) settle()
      // A hollow cone of foam around the actual impact. Leave the middle
      // clear long enough to see the flinch, including during bullet time.
      const p = e.at,
        y = Math.min(p.y, body(e.id)?.position.y ?? p.y - 1),
        count = ctx.quality === 'low' ? 6 : 10
      for (let i = 0; i < count; i++) {
        const angle = ((i + random() * 0.6) * Math.PI * 2) / count,
          x = Math.sin(angle),
          w = Math.cos(angle)
        const speed = 2.6 + 1.8 * random()
        particles.add(
          p.x + x * 0.12,
          p.y,
          p.z + w * 0.12,
          x * speed,
          1.6 * random() - 0.8,
          w * speed,
          i % 2 ? SHRED : FOAM,
          turn(),
          y,
        )
        for (let j = 0; j < 3; j++) {
          const out = speed * (0.35 + random() * 0.8)
          particles.add(p.x, p.y, p.z, x * out, random() * 4 - 1, w * out, j ? DROP : LIFT, turn(), y)
        }
      }
    })
  }
  function step(dt: number) {
    const low = ctx.quality === 'low'
    // A pack of 24 may all run at once. Reserve most of the shared pool
    // for combat even when a crowd reaches the player.
    feet = Math.min(3, feet + dt * (low ? 9 : 18))
    const id = ctx.rules.foreman?.id
    if (current !== undefined && id !== current) settle()
    if (id === undefined) {
      next = 0
      return
    }
    const z = body(id)
    if (!z || z.state === 'dying' || z.state === 'gone') {
      settle()
      return
    }
    // Observe transitions every simulation step, even on frames between puffs.
    if (current !== undefined) {
      if (z.state !== 'chase' || ctx.player.alive === false) settle()
      else if (z.gait === 'sprint') {
        if (!rushing) {
          split(z)
          rushing = true
          next = 0
        }
      } else if (rushing || z.gait !== 'run' || wind >= WIND) settle()
      else wind += dt
    }
    next -= dt
    if (next > 0) return
    next = current !== undefined ? (sparse() ? 0.05 : 0.033) : low ? 0.1 : 0.066
    // Start just behind either shoulder. Leave the face free. A crawler
    // sheds the same torn veil but low, level with the elbows.
    const p = z.position,
      x = Math.sin(z.yaw),
      w = Math.cos(z.yaw),
      height = z.gait === 'crawl' || z.state === 'stagger' ? 0.34 : 1.24
    side = -side
    const across = side * (0.19 + random() * 0.13)
    const vx = x * 0.54 + w * across * 2,
      vz = w * 0.54 - x * across * 2
    particles.add(
      p.x + vx * 0.5,
      p.y + height + random() * 0.2,
      p.z + vz * 0.5,
      vx,
      0.54 + random() * 0.55,
      vz,
      random() < 0.5 ? FOAM : SHRED,
      turn(),
      p.y,
    )
    if (current === undefined) return
    const pull = wind / WIND
    for (let s = -1; s <= 1; s += 2) {
      const offset = s * (rushing ? 0.22 : 0.78 + random() * 0.24)
      const out = s * (rushing ? 2.6 + random() * 1.4 : -1.15 - pull * 0.94)
      const back = rushing ? 1.5 + random() : random() - 0.5
      const up = (rushing ? 1.3 : 2.2 + pull * 1.6) + random() * 0.8
      const px = p.x + w * offset,
        pz = p.z - x * offset
      const dx = w * out + x * back,
        dz = -x * out + w * back
      particles.add(px, p.y + 0.06, pz, dx, up, dz, SPRAY, turn(), p.y)
      if (s === side) particles.add(px, p.y + 0.11, pz, dx, up * 0.82, dz, CREST, turn(), p.y)
    }
  }
  return {
    listen,
    step,
    reset() {
      settle()
      next = feet = 0
      side = 1
    },
  }
}
