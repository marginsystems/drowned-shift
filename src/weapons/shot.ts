import * as THREE from 'three'
import type { Ctx, Hit, HitPart, WeaponId, ZombieHit } from '../contract.ts'
import type { Gun } from './table.ts'

const FAR = 120

export function falloff(gun: Gun, distance: number): number {
  const { range } = gun.stats,
    { far } = gun.feel
  if (distance <= range) return 1
  return distance >= range * 2 ? far : 1 - ((1 - far) * (distance - range)) / range
}
export function damageAt(gun: Gun, part: HitPart, distance: number, body: number): number {
  return (
    gun.stats.damage *
    (part === 'head' ? gun.stats.head : part === 'torso' ? 1 : 0.8) *
    falloff(gun, distance) *
    gun.feel.through ** body
  )
}

const FULL = 0.6,
  GRAZE = 0.4

type Ring = () => THREE.Vector3

function createRing(n: number): Ring {
  const all = Array.from({ length: n }, () => new THREE.Vector3())
  let i = 0
  return () => all[(i = (i + 1) % n)]
}

interface Pellet {
  hit: ZombieHit
  damage: number
}
interface Tally {
  hit: ZombieHit
  sum: number
  best: number
  pellets: Pellet[]
  n: number
}

export interface Shot {
  ring: Ring
  bend(this: void, out: THREE.Vector3, dir: THREE.Vector3, cone: number, r: number, turn: number): THREE.Vector3
  fire(gun: Gun, origin: THREE.Vector3, dir: THREE.Vector3, cone: number): number
  impact(wall: Hit, weapon: WeaponId): void
}

export function createShot(ctx: Ctx): Shot {
  const ring = createRing(64),
    right = new THREE.Vector3(),
    up = new THREE.Vector3(),
    ray = new THREE.Vector3()
  const tally: Tally[] = [],
    seen: number[] = [],
    also: THREE.Vector3[] = [],
    pellets: Pellet[] = []
  let used = 0

  function impact(wall: Hit, weapon: WeaponId) {
    ctx.bus.emit('weapon:impact', {
      point: ring().copy(wall.point),
      normal: ring().copy(wall.normal),
      surface: wall.surface,
      weapon,
    })
  }

  function bend(out: THREE.Vector3, dir: THREE.Vector3, cone: number, r: number, turn: number) {
    right.set(-dir.z, 0, dir.x)
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0)
    right.normalize()
    up.crossVectors(right, dir)
    const a = Math.tan(cone * r),
      t = turn * Math.PI * 2
    return out
      .copy(dir)
      .addScaledVector(right, Math.cos(t) * a)
      .addScaledVector(up, Math.sin(t) * a)
      .normalize()
  }

  function along(gun: Gun, origin: THREE.Vector3, dir: THREE.Vector3) {
    const wall = ctx.world.ray(origin, dir, FAR),
      hits = ctx.zombies.ray(origin, dir, wall ? wall.distance : FAR)
    seen.length = 0
    for (const hit of hits) {
      if (seen.length >= gun.stats.pierce) return
      if (wall && hit.distance > wall.distance) break
      if (seen.includes(hit.id)) continue
      const amount = damageAt(gun, hit.part, hit.distance, seen.length)
      seen.push(hit.id)
      let mine: Tally | null = null
      for (let i = 0; i < used; i++)
        if (tally[i].hit.id === hit.id) {
          mine = tally[i]
          break
        }
      if (!mine) {
        mine = tally[used] ??= { hit, sum: 0, best: 0, pellets: [], n: 0 }
        used++
        mine.hit = hit
        mine.sum = mine.best = mine.n = 0
      }

      const pellet = (mine.pellets[mine.n++] ??= {
        hit: { ...hit, point: new THREE.Vector3(), normal: new THREE.Vector3() },
        damage: 0,
      })
      const { point, normal } = pellet.hit
      Object.assign(pellet.hit, hit)
      pellet.hit.point = point.copy(hit.point)
      pellet.hit.normal = normal.copy(hit.normal)
      pellet.damage = amount
      mine.sum += amount
      if (mine.n === 1 || amount > mine.best) {
        mine.best = amount
        mine.hit = pellet.hit
      }
    }
    if (wall && seen.length < gun.stats.pierce) impact(wall, gun.stats.id)
  }

  function fire(gun: Gun, origin: THREE.Vector3, dir: THREE.Vector3, cone: number) {
    const n = gun.stats.pellets
    used = 0
    for (let i = 0; i < n; i++) {
      if (n === 1) bend(ray, dir, cone, Math.sqrt(ctx.random()), ctx.random())
      else {
        const inner = Math.round((n - 1) / 3),
          near = i <= inner
        bend(
          ray,
          dir,
          cone,
          i === 0 ? ctx.random() * 0.15 : near ? 0.3 + ctx.random() * 0.25 : 0.68 + ctx.random() * 0.32,
          near ? (i + ctx.random() * 0.6) / inner : (i + ctx.random() * 0.6) / (n - 1 - inner),
        )
      }
      along(gun, origin, ray)
    }
    for (let i = 0; i < used; i++) {
      const t = tally[i]
      also.length = pellets.length = 0
      for (let k = 0; k < t.n; k++) {
        const p = t.pellets[k]
        pellets.push(p)
        if (p.hit.point.distanceToSquared(t.hit.point) > 1e-6) also.push(p.hit.point)
      }
      ctx.zombies.damage(t.hit, t.sum, {
        weapon: gun.stats.id,
        dir: ring().copy(dir),
        push: gun.feel.push * (n === 1 ? 1 : Math.min(1, GRAZE + ((1 - GRAZE) * t.n) / (n * FULL))),
        by: 'gun',
        also,
        pellets: n > 1 ? pellets : undefined,
      })
    }
    return used
  }
  return { fire, bend, ring, impact }
}
