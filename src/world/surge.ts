// The surge: in some tides a great wave breaks up the slip. The foghorn warns, the sea draws back, and what stands on the ramp is swept away.
// This is all of it that is played: when it comes, how high the water stands where, and what it does to whoever stands in it. wave.ts draws it from the same numbers.
import * as THREE from 'three'
import type { Ctx, ZombieHit } from '../contract.ts'
import { SLIP, slipFloor } from './layout.ts'

/** Seconds are counted from the warning. deep: metres of water that take somebody off their feet. */
export const SURGE = { first: 4, every: 3, soonest: 25, latest: 45, back: 2.5, breaks: 5, highest: 6.2, gone: 10, deep: 0.4, hurts: 35, pulls: 5, reach: SLIP.top + 4, dries: 60 } as const
/** Where the wall of the house stands, that it breaks against, and how far to the side of the ramp it washes over the quay. */
export const GATE = -17.4, SIDE = 3
export const surgeIn = (tide: number) => tide >= SURGE.first && (tide - SURGE.first) % SURGE.every === 0
/** Seconds after the start of a tide until the warning. From the seed of the run and not from ctx.random(), so that nobody else's dice fall differently. */
export function surgeAfter(seed: number, tide: number): number {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(tide, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return SURGE.soonest + (SURGE.latest - SURGE.soonest) * ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

const clamp = (x: number) => Math.min(1, Math.max(0, x)), smooth = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
/** How far in it is: the z of its foot. From the open sea at the pace of a great wave, through the gate, up the ramp ever slower, and back. */
export function front(t: number): number {
  if (t < SURGE.back) return -60
  if (t < SURGE.breaks) return -60 + (GATE + 60) * (t - SURGE.back) / (SURGE.breaks - SURGE.back)
  if (t < SURGE.highest) { const k = 1 - (t - SURGE.breaks) / (SURGE.highest - SURGE.breaks); return SURGE.reach + (GATE - SURGE.reach) * k ** 1.6 }
  return SURGE.reach + (GATE - SURGE.reach) * clamp((t - SURGE.highest) / (SURGE.gone - SURGE.highest)) ** 1.5
}
/** How much of it there still is. */
export const force = (t: number) => smooth(SURGE.back, SURGE.back + 1, t) * (1 - smooth(SURGE.highest + 0.2, SURGE.gone - 0.2, t))
/** How far the sea has drawn back before it, 0 to 1. */
export const drawn = (t: number) => smooth(SURGE.back - 0.6, SURGE.breaks - 0.7, t) * (1 - smooth(SURGE.breaks - 0.3, SURGE.breaks + 0.6, t))
/** The height of its crest over the floor of the slipway: at the gate, at the chain, at the top of the ramp, and where it ends. */
export const CRESTS: readonly (readonly [number, number])[] = [[GATE, 2.7], [SLIP.boom, 1.9], [SLIP.top, 0.85], [SURGE.reach, 0]]
export function crest(z: number): number {
  if (z <= CRESTS[0]![0]) return CRESTS[0]![1]
  for (let i = 1; i < CRESTS.length; i++) { const [z1, y1] = CRESTS[i]!; if (z < z1) { const [z0, y0] = CRESTS[i - 1]!; return y0 + (y1 - y0) * (z - z0) / (z1 - z0) } }
  return 0
}
/** How much of its full height it has at z, behind its foot. */
export const swell = (z: number, t: number) => smooth(0, 1.8, front(t) - z) * force(t)
const onRamp = (x: number, z: number) => x > SLIP.x0 && x < SLIP.x1 && z < SLIP.top
/** The height of the water at a place in the slipway, or -Infinity where the wave is not. On the quay to both sides it is ankle deep: whoever leaves the ramp in time is safe. */
export function surface(x: number, z: number, t: number): number {
  const s = z > GATE - 4 && z < SURGE.reach ? swell(z, t) : 0; if (s < 0.02) return -Infinity
  if (onRamp(x, z)) { const floor = slipFloor(z); return floor + (crest(z) - floor) * s }
  const over = Math.max(SLIP.x0 - x, 0, x - SLIP.x1); if (over >= SIDE) return -Infinity
  const y = crest(z) * s * (1 - smooth(0, SIDE, over)); return z < SLIP.top ? Math.min(0.32, y) : y
}

export interface Surge {
  /** Seconds since the warning, or -1. */
  readonly at: number
  /** How wet it has left the slipway: 1 when it was at its highest, 0 when that has dried. */
  readonly wet: number
  /** How deep somebody with their feet at p stands in it, and in out how fast it goes there. */
  deep(p: THREE.Vector3, out: THREE.Vector3): number
  step(dt: number): void
  reset(): void
}

export function createSurge(ctx: Ctx): Surge {
  const place = new THREE.Vector3((SLIP.x0 + SLIP.x1) / 2, 0, GATE), flow = new THREE.Vector3(), sea = new THREE.Vector3(0, 0.25, -1).normalize()
  const hit: ZombieHit = { id: 0, part: 'torso', point: new THREE.Vector3(), normal: new THREE.Vector3(0, 0, -1), distance: 0 }, how = { weapon: 'surge', dir: sea, push: 9, by: 'blast' as const }
  let seed = 0, wait = -1, at = -1, wet = 0, struck = false
  const say = (stage: 'warn' | 'break' | 'gone', seconds: number) => ctx.bus.emit('surge', { stage, at: place, seconds })
  const reset = () => { wait = at = -1; wet = 0; struck = false }
  ctx.bus?.on('run:start', e => { seed = e.seed; reset() })
  ctx.bus?.on('tide:start', ({ tide }) => { wait = surgeIn(tide) ? surgeAfter(seed, tide) : -1 })
  ctx.bus?.on('tide:clear', () => { wait = -1 }) // one that nobody has been told of does not come any more
  function deep(p: THREE.Vector3, out: THREE.Vector3): number {
    out.set(0, 0, 0); if (at < SURGE.breaks || ctx.world.zoneAt(p) !== 'slipway') return 0
    const d = surface(p.x, p.z, at) - p.y; if (!(d > 0)) return 0
    out.z = SURGE.pulls * (at < SURGE.highest ? 1 : -Math.min(1, force(at) * 1.6)); return d
  }
  return {
    get at() { return at }, get wet() { return wet }, deep, reset,
    step(dt) {
      if (wait > 0 && (wait -= dt) <= 0) { at = 0; struck = false; say('warn', SURGE.breaks) }
      if (at < 0) { wet = Math.max(0, wet - dt / SURGE.dries); return }
      const was = at; at += dt; wet = Math.max(wet, smooth(SURGE.breaks, SURGE.highest, at))
      if (was < SURGE.breaks && at >= SURGE.breaks) { say('break', SURGE.gone - SURGE.breaks); ctx.player.shake?.(ctx.world.zoneAt(ctx.player.position) === 'slipway' ? 0.5 : 0.18, 1.6) }
      if (at >= SURGE.gone) { at = -1; say('gone', 0); return }
      if (at < SURGE.breaks) return
      const list = ctx.zombies.list
      for (let i = list.length - 1; i >= 0; i--) {
        const z = list[i]!; if (z.state === 'dying' || z.state === 'gone' || z.health <= 0 || deep(z.position, flow) < SURGE.deep) continue
        hit.id = z.id; hit.point.copy(z.position).y += 0.9; ctx.zombies.damage(hit, z.health, how)
      }
      if (!struck && ctx.player.alive && deep(ctx.player.position, flow) > SURGE.deep) { struck = true; ctx.player.hurt(SURGE.hurts, place) }
    },
  }
}
