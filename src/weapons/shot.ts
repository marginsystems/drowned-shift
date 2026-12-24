// Where a shot goes and what it does there: the wall, the bodies in front of it, falloff and going through.
import * as THREE from 'three'
import type { Ctx, HitPart, ZombieHit } from '../contract.ts'
import type { Gun } from './table.ts'

/** Farther than anything in the cannery. */
export const FAR = 120

/** Full damage out to `range`, then in a straight line down to `far` at twice that. */
export function falloff(gun: Gun, distance: number): number {
  const { range } = gun.stats, { far } = gun.feel
  if (distance <= range) return 1
  return distance >= range * 2 ? far : 1 - (1 - far) * (distance - range) / range
}
export function damageAt(gun: Gun, part: HitPart, distance: number, body: number): number {
  return gun.stats.damage * (part === 'head' ? gun.stats.head : part === 'torso' ? 1 : 0.8) * falloff(gun, distance) * gun.feel.through ** body
}

/** Vectors for events, handed out in a ring. A listener that wants to keep one copies it. */
export function createRing(n: number) {
  const all = Array.from({ length: n }, () => new THREE.Vector3())
  let i = 0
  return () => all[i = (i + 1) % n]
}

interface Tally { hit: ZombieHit; sum: number; best: number }

export function createShot(ctx: Ctx) {
  const ring = createRing(64), right = new THREE.Vector3(), up = new THREE.Vector3(), ray = new THREE.Vector3()
  const tally: Tally[] = [], seen: number[] = []
  let used = 0

  /** Turns `dir` by up to `cone` radians. r 0..1 from the middle out, turn 0..1 round it. */
  function bend(out: THREE.Vector3, dir: THREE.Vector3, cone: number, r: number, turn: number) {
    right.set(-dir.z, 0, dir.x); if (right.lengthSq() < 1e-8) right.set(1, 0, 0); right.normalize()
    up.crossVectors(right, dir)
    const a = Math.tan(cone * r), t = turn * Math.PI * 2
    return out.copy(dir).addScaledVector(right, Math.cos(t) * a).addScaledVector(up, Math.sin(t) * a).normalize()
  }

  function along(gun: Gun, origin: THREE.Vector3, dir: THREE.Vector3) {
    const wall = ctx.world.ray(origin, dir, FAR), hits = ctx.zombies.ray(origin, dir, wall ? wall.distance : FAR)
    seen.length = 0
    for (const hit of hits) {
      if (seen.length >= gun.stats.pierce) return
      if (wall && hit.distance > wall.distance) break
      if (seen.includes(hit.id)) continue
      const amount = damageAt(gun, hit.part, hit.distance, seen.length)
      seen.push(hit.id)
      let mine: Tally | null = null
      for (let i = 0; i < used; i++) if (tally[i].hit.id === hit.id) { mine = tally[i]; break }
      if (!mine) { mine = tally[used] ??= { hit, sum: 0, best: 0 }; used++; mine.hit = hit; mine.sum = mine.best = 0 }
      mine.sum += amount
      if (amount > mine.best) { mine.best = amount; mine.hit = hit }
    }
    if (wall && seen.length < gun.stats.pierce) ctx.bus.emit('weapon:impact', { point: ring().copy(wall.point), normal: ring().copy(wall.normal), surface: wall.surface, weapon: gun.stats.id })
  }

  /**
   * All pellets of one shot. What one body takes from them is added up and given to it once, at the part that took the most, so
   * that a shell full of pellets is one hit in the scrip and one blow to the body.
   */
  function fire(gun: Gun, origin: THREE.Vector3, dir: THREE.Vector3, cone: number) {
    const n = gun.stats.pellets
    used = 0
    for (let i = 0; i < n; i++) {
      // One pellet alone lands anywhere in the cone. Several spread evenly round it, with one in the middle.
      if (n === 1) bend(ray, dir, cone, Math.sqrt(ctx.random()), ctx.random())
      else bend(ray, dir, cone, i === 0 ? ctx.random() * 0.2 : 0.55 + ctx.random() * 0.45, (i + ctx.random() * 0.7) / (n - 1))
      along(gun, origin, ray)
    }
    for (let i = 0; i < used; i++) ctx.zombies.damage(tally[i].hit, tally[i].sum, { weapon: gun.stats.id, dir: ring().copy(dir), push: gun.feel.push, by: 'gun' })
    return used
  }
  return { fire, bend, ring }
}
export type Shot = ReturnType<typeof createShot>
