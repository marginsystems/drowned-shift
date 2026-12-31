// The sea comes in with them. Footfalls kick water backwards. The Foreman
// also draws spray *up* from the floor as he braces, then runs out of it.
// Use the same lit pool as the spray from a falling body, including the
// occlusion of lamps by walls and the light of a shot passing through.
import type { Ctx, ZombieView } from '../contract.ts'
import { TILE } from './atlas.ts'
import { GRAIN, type Grain, type Particles } from './particles.ts'

const FOAM: Grain = { ...GRAIN, life: 0.58, size: 0.12, grow: 0.48, r: 1.5, g: 3.75, b: 5.1, a: 0.2, fall: -0.6, drag: 3, tile: TILE.mist, spin: 1.4, soft: 0.18 }
const WAKE: Grain = { ...FOAM, life: 0.48, grow: 0.26, r: 2.2, g: 2.7, b: 3.2, a: 0.26, tile: TILE.mist }
const SHRED: Grain = { ...FOAM, size: 0.17, grow: 0.52, a: 0.36, spin: -1.6, tile: TILE.wisp }
const DROP: Grain = { ...GRAIN, size: 0.011, grow: 0.007, life: 0.43, r: 3, g: 5, b: 6, a: 0.95, stretch: 0.025, drag: 1, tile: TILE.drop }
const LIFT: Grain = { ...DROP, tile: TILE.streak, life: 0.53, size: 0.009, grow: 0.004, r: 1.5, g: 6, b: 8, stretch: 0.046, fall: 3.5 }

export function createBrine(ctx: Ctx, particles: Pick<Particles, 'add'>, random: () => number) {
  let next = 0, side = 1, breath = 0, feet = 0
  function body(id: number): ZombieView | undefined {
    for (const z of ctx.zombies.list) if (z.id === id) return z
  }
  const turn = () => random() * Math.PI * 2
  const marked = (id: number) => ctx.rules.foreman?.id === id
  function listen() {
    ctx.bus.on('zombie:step', e => {
      if (e.gait !== 'run' && e.gait !== 'sprint') return
      const boss = marked(e.id), low = ctx.quality === 'low'
      if (!boss && (feet < 1 || ctx.player.position.distanceToSquared(e.at) > (low ? 36 : 100))) return
      const z = body(e.id)
      if (!z || z.state !== 'chase') return
      if (!boss) feet--
      const p = e.at, x = Math.sin(z.yaw), w = Math.cos(z.yaw), fast = e.gait === 'sprint' ? 1.4 : 1
      particles.add(p.x, p.y + 0.075, p.z, x * fast, 0.5, w * fast, boss ? FOAM : WAKE, turn(), p.y)
      for (let i = (boss ? 2 : 1) * (low ? 2 : 4); i--;) {
        const back = (0.3 + random() * 1.5) * fast, across = (random() - 0.5) * 2.7
        particles.add(p.x, p.y + 0.02, p.z, x * back + w * across, (0.5 + random()) * fast, w * back - x * across, DROP, turn(), p.y)
      }
    })
    ctx.bus.on('zombie:growl', e => { if (marked(e.id) && e.mood === 'scream') { breath = 1; next = 0 } })
    ctx.bus.on('zombie:hit', e => { if (marked(e.id) && e.damage > 0) breath = 0 })
    ctx.bus.on('foreman:down', e => {
      // A hollow cone of foam around the actual impact. Leave the middle
      // clear long enough to see the flinch, including during bullet time.
      const p = e.at, y = Math.min(p.y, body(e.id)?.position.y ?? p.y - 1), count = ctx.quality === 'low' ? 6 : 10
      for (let i = 0; i < count; i++) {
        const angle = (i + random() * 0.6) * Math.PI * 2 / count, x = Math.sin(angle), w = Math.cos(angle)
        const speed = 2.6 + 1.8 * random()
        particles.add(p.x + x * 0.12, p.y, p.z + w * 0.12, x * speed, 1.6 * random() - 0.8, w * speed, i % 2 ? SHRED : FOAM, turn(), y)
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
    if (id === undefined) { breath = next = 0; return }
    breath = Math.max(0, breath - dt)
    next -= dt
    if (next > 0) return
    const z = body(id)
    if (!z || z.state === 'dying' || z.state === 'gone') return
    const gather = breath > 0 && z.gait === 'run' && z.state === 'chase'
    next = (low ? 0.1 : 0.066) * (gather || z.gait === 'sprint' ? 0.5 : 1)
    // Start just behind either shoulder. Leave the face free. A crawler
    // sheds the same torn veil but low, level with the elbows.
    const p = z.position, x = Math.sin(z.yaw), w = Math.cos(z.yaw), height = z.gait === 'crawl' || z.state === 'stagger' ? 0.34 : 1.24
    side = -side
    const across = side * (0.19 + random() * 0.13)
    const vx = x * 0.54 + w * across * 2, vz = w * 0.54 - x * across * 2
    particles.add(p.x + vx * 0.5, p.y + height + random() * 0.2, p.z + vz * 0.5, vx, 0.54 + random() * 0.55, vz, random() < 0.5 ? FOAM : SHRED, turn(), p.y)
    if (gather) {
      const angle = 15 * breath + side * 1.57, a = Math.sin(angle), b = Math.cos(angle)
      particles.add(p.x + a * 0.53, p.y + 0.06, p.z + b * 0.53, -a * 0.45, 2.9 + random(), -b * 0.45, LIFT, turn(), p.y)
      particles.add(p.x + a * 0.42, p.y + 0.1, p.z + b * 0.42, -a * 0.6, 2.3, -b * 0.6, FOAM, turn(), p.y)
    }
  }
  return { listen, step, reset() { next = breath = feet = 0; side = 1 } }
}
