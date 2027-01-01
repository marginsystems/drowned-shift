// A room of boxes and a few dummies, so that the player and the weapons can be tested and tried while the real parts are stubs.
// move() is naive on purpose: it jumps to the end of the way and only then looks what it is stuck in. A caller that asks for too
// long a way at once goes through a wall here, which is what the tests are after.
import * as THREE from 'three'
import type { Ctx, Hit, HitPart, Input, Surface, World, ZombieHit, Zombies } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'

export interface Box {
  min: THREE.Vector3
  max: THREE.Vector3
  surface: Surface
}
export const box = (
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  surface: Surface = 'concrete',
): Box => ({ min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1), surface })

export function createRoom(boxes: Box[], start = new THREE.Vector3()): World {
  const b3 = new THREE.Box3(),
    ray = new THREE.Ray(),
    at = new THREE.Vector3()
  const world = {
    init: async () => {},
    reset() {},
    step() {},
    frame() {},
    start: { id: 'start', zone: 'packing', position: start, yaw: 0 },
    windows: [],
    doors: [],
    wallWeapons: [],
    perks: [],
    crates: [],
    zones: [{ id: 'packing', label: 'Test' }],
    zoneAt: () => 'packing',
    path: (_a: THREE.Vector3, b: THREE.Vector3) => [b.clone()],
    setDoor() {},
    light() {},
    setTide() {},
    ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null {
      ray.origin.copy(origin)
      ray.direction.copy(dir)
      let best: Hit | null = null
      for (const b of boxes) {
        if (b3.set(b.min, b.max).containsPoint(origin) || !ray.intersectBox(b3, at)) continue
        const distance = at.distanceTo(origin)
        if (distance > max || (best && best.distance <= distance)) continue
        const n = new THREE.Vector3()
        for (const k of ['x', 'y', 'z'] as const) {
          if (Math.abs(at[k] - b.min[k]) < 1e-4) n.set(0, 0, 0).setComponent('xyz'.indexOf(k), -1)
          else if (Math.abs(at[k] - b.max[k]) < 1e-4) n.set(0, 0, 0).setComponent('xyz'.indexOf(k), 1)
        }
        best = { point: at.clone(), normal: n, distance, surface: b.surface }
      }
      return best
    },
    move(p: THREE.Vector3, d: THREE.Vector3, r: number, h: number) {
      let ground: Surface | null = null,
        hitWall = false,
        hitHead = false
      for (const k of ['x', 'z', 'y'] as const) {
        p[k] += d[k]
        for (const b of boxes) {
          if (
            p.x + r <= b.min.x ||
            p.x - r >= b.max.x ||
            p.z + r <= b.min.z ||
            p.z - r >= b.max.z ||
            p.y + h <= b.min.y ||
            p.y >= b.max.y
          )
            continue
          if (k === 'y') {
            if (d.y <= 0) {
              p.y = b.max.y
              ground = b.surface
            } else {
              p.y = b.min.y - h
              hitHead = true
            }
          } else {
            p[k] = d[k] > 0 ? b.min[k] - r : b.max[k] + r
            hitWall = true
          }
        }
      }
      return { ground, hitWall, hitHead }
    },
  }
  return world as World
}

export interface Dummy {
  id: number
  at: THREE.Vector3
  health: number
  took: { part: HitPart; amount: number }[]
  flash: number
}
/** Bodies made of a head, a chest and legs. */
export function createDummies(ctx: () => Ctx, places: THREE.Vector3[], health = 90) {
  const list: Dummy[] = places.map((at, id) => ({ id, at, health, took: [], flash: 0 }))
  const parts: [HitPart, number, number, number][] = [
    ['head', 1.62, 0.12, 0.12],
    ['torso', 1.15, 0.22, 0.34],
    ['leg', 0.42, 0.18, 0.4],
  ]
  const b3 = new THREE.Box3(),
    ray = new THREE.Ray(),
    at = new THREE.Vector3(),
    c = new THREE.Vector3(),
    size = new THREE.Vector3()
  const zombies = {
    init: async () => {},
    reset() {
      for (const d of list) {
        d.health = health
        d.took.length = 0
      }
    },
    step() {},
    frame() {},
    max: 24,
    alive: 0,
    list: [],
    spawn: () => null,
    killAll() {},
    ray(origin: THREE.Vector3, dir: THREE.Vector3, max: number): ZombieHit[] {
      const hits: ZombieHit[] = []
      ray.origin.copy(origin)
      ray.direction.copy(dir)
      for (const d of list) {
        if (d.health <= 0) continue
        let best: ZombieHit | null = null
        for (const [part, y, half, tall] of parts) {
          if (
            !ray.intersectBox(
              b3.setFromCenterAndSize(c.copy(d.at).setY(d.at.y + y), size.set(half * 2, tall * 2, half * 2)),
              at,
            )
          )
            continue
          const distance = at.distanceTo(origin)
          if (distance <= max && (!best || distance < best.distance))
            best = { id: d.id, part, point: at.clone(), normal: dir.clone().negate(), distance }
        }
        if (best) hits.push(best)
      }
      return hits.sort((a, b) => a.distance - b.distance)
    },
    near(p: THREE.Vector3, dir: THREE.Vector3, reach: number, half: number): ZombieHit[] {
      const hits: ZombieHit[] = []
      for (const d of list) {
        if (d.health <= 0) continue
        c.copy(d.at)
          .setY(d.at.y + 1.3)
          .sub(p)
        const distance = c.length()
        if (distance - 0.22 <= reach && c.angleTo(dir) <= half)
          hits.push({ id: d.id, part: 'torso', point: c.clone().add(p), normal: dir.clone().negate(), distance })
      }
      return hits.sort((a, b) => a.distance - b.distance)
    },
    damage(
      hit: ZombieHit,
      amount: number,
      o: { weapon: string; dir: THREE.Vector3; by: 'gun' | 'melee' | 'blast' | 'pickup' },
    ) {
      const d = list[hit.id]
      if (d.health <= 0) return
      d.health -= amount
      d.took.push({ part: hit.part, amount })
      d.flash = 1
      ctx().bus.emit('zombie:hit', {
        id: d.id,
        part: hit.part,
        damage: amount,
        point: hit.point,
        dir: o.dir,
        weapon: o.weapon,
        lethal: d.health <= 0,
      })
      if (d.health <= 0)
        ctx().bus.emit('zombie:die', {
          id: d.id,
          part: hit.part,
          point: hit.point,
          dir: o.dir,
          weapon: o.weapon,
          by: o.by,
          gibbed: false,
        })
    },
    blast(p: THREE.Vector3, radius: number, amount: number, weapon: string) {
      for (const d of list) {
        const far = c
          .copy(d.at)
          .setY(d.at.y + 1)
          .distanceTo(p)
        if (far > radius || d.health <= 0) continue
        zombies.damage(
          { id: d.id, part: 'torso', point: c.clone(), normal: new THREE.Vector3(0, 1, 0), distance: far },
          amount * (1 - (far / radius) * 0.6),
          { weapon, dir: c.clone().sub(p).normalize(), by: 'blast' },
        )
      }
    },
  }
  return { list, zombies: zombies as unknown as Zombies }
}

/** Keys that a test holds down. */
export function createKeys() {
  const down = new Set<string>(),
    fresh = new Set<string>(),
    look = { yaw: 0, pitch: 0 }
  const input: Input = {
    move: { x: 0, y: 0 },
    device: 'mouse',
    takeLook() {
      const l = { ...look }
      look.yaw = look.pitch = 0
      return l
    },
    held: a => down.has(a),
    pressed: a => fresh.delete(a),
    touch: { move() {}, look() {}, press() {} },
  }
  return {
    input,
    look,
    press(a: string) {
      down.add(a)
      fresh.add(a)
    },
    release(a: string) {
      down.delete(a)
    },
    tap(a: string) {
      fresh.add(a)
    },
    clear() {
      down.clear()
      fresh.clear()
      input.move.x = input.move.y = 0
    },
  }
}

/** The same numbers on every run. */
export function createDice(seed = 1) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A Ctx with a room, dummies and keys, and the real player and weapons put in by the caller. */
export function createStage(boxes: Box[], places: THREE.Vector3[] = [], start = new THREE.Vector3(), health = 90) {
  const keys = createKeys()
  const ctx = {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(75, 1.6, 0.03, 200),
    renderer: { capabilities: { reversedDepthBuffer: false } },
    bus: createBus(),
    quality: 'high',
    now: 0,
    random: createDice(),
    input: keys.input,
    settings: {
      volume: 1,
      music: 0.6,
      muted: true,
      sensitivity: 1,
      fov: 75,
      shake: 1,
      gore: true,
      quality: 'auto',
      save() {},
    },
    world: createRoom(boxes, start),
    assets: { gltf: () => Promise.reject(new Error('no files here')) },
  } as unknown as Ctx
  const dummies = createDummies(() => ctx, places, health)
  ctx.zombies = dummies.zombies
  ctx.fx = { hitStop() {} } as unknown as Ctx['fx']
  return { ctx, keys, dummies }
}
