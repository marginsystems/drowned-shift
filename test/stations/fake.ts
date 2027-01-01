// A small hall with every station in it, and a rules that does what it is told. For the tests and for dev/stations.html.
import * as THREE from 'three'
import {
  MAX_BOARDS,
  STEP,
  type Ctx,
  type DoorSpot,
  type Hit,
  type PerkId,
  type PickupId,
  type Prompt,
  type Spot,
  type WeaponId,
  type WeaponStats,
  type WindowSpot,
  type ZombieView,
} from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'

export interface Block {
  min: THREE.Vector3
  max: THREE.Vector3
  door?: string | undefined
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
export const HALL = { x: 12, z: 7, h: 4.4, t: 0.3 }
interface Hole {
  at: number
  w: number
  from: number
  to: number
  door?: string
}

/** Axis-aligned walls with holes in them. */
function walls(): Block[] {
  const out: Block[] = [
    { min: V(-HALL.x - 4, -0.3, -HALL.z - 6), max: V(HALL.x + 4, 0, HALL.z + 4) },
    { min: V(-HALL.x, HALL.h, -HALL.z), max: V(HALL.x, HALL.h + 0.3, HALL.z) },
  ]
  const wall = (axis: 'x' | 'z', at: number, half: number, holes: Hole[]) => {
    const box = (a: number, b: number, y0: number, y1: number, door?: string) => {
      if (b - a > 1e-3 && y1 - y0 > 1e-3)
        out.push(
          axis === 'x'
            ? { min: V(a, y0, at - HALL.t / 2), max: V(b, y1, at + HALL.t / 2), door }
            : { min: V(at - HALL.t / 2, y0, a), max: V(at + HALL.t / 2, y1, b), door },
        )
    }
    let last = -half
    for (const h of [...holes].sort((p, q) => p.at - q.at)) {
      box(last, h.at - h.w / 2, 0, HALL.h)
      box(h.at - h.w / 2, h.at + h.w / 2, 0, h.from)
      box(h.at - h.w / 2, h.at + h.w / 2, h.to, HALL.h)
      if (h.door) box(h.at - h.w / 2, h.at + h.w / 2, h.from, h.to, h.door)
      last = h.at + h.w / 2
    }
    box(last, half, 0, HALL.h)
  }
  wall('x', -HALL.z, HALL.x, [
    { at: -9.4, w: 1.3, from: 0.85, to: 2.15 },
    { at: -6.4, w: 1.5, from: 0.95, to: 2.25 },
    { at: -2, w: 2, from: 0, to: 2.4, door: 'shutter' },
    { at: 3, w: 1.6, from: 0, to: 2.3, door: 'freezer' },
    { at: 8.6, w: 2.2, from: 0, to: 2.5, door: 'net' },
  ])
  wall('x', HALL.z, HALL.x, [])
  wall('z', HALL.x, HALL.z, [])
  wall('z', -HALL.x, HALL.z, [{ at: 0, w: 1.4, from: 0.9, to: 2.2 }])
  return out
}
const window_ = (id: string, x: number, z: number, yaw: number, width: number, sill: number): WindowSpot => {
  const f = V(-Math.sin(yaw), 0, -Math.cos(yaw)),
    p = V(x, 0, z)
  return {
    id,
    zone: 'a',
    position: p,
    yaw,
    width,
    sill,
    inside: p.clone().addScaledVector(f, 1),
    outside: p.clone().addScaledVector(f, -1),
  }
}
const door = (id: string, x: number, w: number, h: number, cost: number, label: string): DoorSpot => ({
  id,
  zone: 'a',
  position: V(x, 0, -HALL.z),
  yaw: Math.PI,
  cost,
  label,
  joins: ['a', id],
  size: { w, h },
})
const stats = (id: WeaponId, name: string, cost: number): WeaponStats => ({
  id,
  name,
  kind: 'rifle',
  damage: 30,
  head: 2,
  pellets: 1,
  rpm: 400,
  auto: true,
  mag: 20,
  reserve: 100,
  reload: 2,
  range: 60,
  pierce: 1,
  spread: 0.02,
  aimSpread: 0.01,
  recoil: { pitch: 0.01, yaw: 0.01 },
  cost,
  ammoCost: cost / 2,
  crateOdds: 1,
})

/** Something long with a stock, a grip and a barrel along -z. */
export function gun(long = 0.8): THREE.Object3D {
  const g = new THREE.Group(),
    m = new THREE.MeshStandardMaterial({ color: 0x4a4d50, metalness: 0.6, roughness: 0.5 }),
    w = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.7 })
  const box = (mat: THREE.Material, x: number, y: number, z: number, at: [number, number, number], r = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), mat)
    b.position.set(...at)
    b.rotation.x = r
    g.add(b)
  }
  box(m, 0.04, 0.07, long * 0.35, [0, 0, 0])
  box(m, 0.022, 0.022, long * 0.5, [0, 0.015, -long * 0.4])
  box(w, 0.036, 0.1, long * 0.3, [0, -0.03, long * 0.3], 0.12)
  box(w, 0.03, 0.11, 0.045, [0, -0.08, long * 0.1], 0.3)
  box(m, 0.024, 0.13, 0.05, [0, -0.09, -long * 0.06], -0.15)
  return g
}

export interface Fake {
  ctx: Ctx
  blocks: Block[]
  doorCalls: { id: string; open: boolean; now: number }[]
  busy: boolean[]
  rules: {
    boards: Map<string, number>
    openDoors: Set<string>
    perks: Set<PerkId>
    prompt: Prompt | null
    progress: number
    scrip: number
    priceOf?: ((p: PerkId) => number) | undefined
    asks?: ((spot: string) => number) | undefined
  }
  list: ZombieView[]
  blocked: Set<string>
  /** What rules would do: change its numbers first, then tell the bus. */
  tear(id: string, inward?: boolean): void
  fix(id: string): void
  open(id: string): void
  perk(id: PerkId, owned?: boolean): void
  drop(id: number, pickup: PickupId, at?: THREE.Vector3, seconds?: number): void
  take(id: number): void
  gone(id: number): void
  crate(
    stage: 'lift' | 'roll' | 'offer' | 'taken' | 'sunk' | 'move',
    o?: { weapon?: WeaponId | undefined; seconds?: number; at?: THREE.Vector3 | undefined },
  ): void
  /** Signs a gun out at its board, or takes one from elsewhere. It lands in the empty slot, else in the first one. */
  sign(id: WeaponId): void
  give(id: WeaponId): void
  /** A new run: rules has nothing, nobody is there, the player stands in the middle. The stations are not told. */
  clear(): void
  /** Steps everything and draws after every so many steps. */
  run(part: { step(dt: number): void; frame(dt: number, alpha: number): void }, seconds: number, every?: number): void
}
export function createFake(
  o: {
    scene?: THREE.Scene
    camera?: THREE.PerspectiveCamera
    renderer?: THREE.WebGLRenderer
    guns?: boolean
    texture?: (path: string) => Promise<THREE.Texture>
    binary?: (path: string) => Promise<ArrayBuffer>
  } = {},
): Fake {
  const bus = createBus(),
    blocks = walls(),
    blocked = new Set(['shutter', 'freezer', 'net']),
    doorCalls: Fake['doorCalls'] = [],
    busy: boolean[] = [],
    list: ZombieView[] = [],
    slots: ({ id: WeaponId } | null)[] = [{ id: 'sidearm' }, null]
  const windows = [
    window_('w1', -9.4, -HALL.z, Math.PI, 1.3, 0.85),
    window_('w2', -6.4, -HALL.z, Math.PI, 1.5, 0.95),
    window_('w3', -HALL.x, 0, -Math.PI / 2, 1.4, 0.9),
  ]
  const doors = [
    door('shutter', -2, 2, 2.4, 750, 'Boiler house'),
    door('freezer', 3, 1.6, 2.3, 1000, 'Cold store'),
    door('net', 8.6, 2.2, 2.5, 1250, 'Slipway'),
  ]
  const spotAt = (id: string, x: number, z: number, yaw: number): Spot => ({ id, zone: 'a', position: V(x, 0, z), yaw })
  const face = HALL.z - HALL.t / 2,
    side = HALL.x - HALL.t / 2
  const table = {
    sidearm: stats('sidearm', 'Night Watch', 500),
    pump: stats('pump', 'Harbour Pump', 900),
    carbine: stats('carbine', 'Fogbound', 1200),
    smg: stats('smg', 'Herring Gun', 1000),
    lever: stats('lever', 'Lockkeeper', 800),
    lmg: stats('lmg', 'Winchman', 1800),
  }
  const long: Record<string, number> = { sidearm: 0.24, pump: 1, carbine: 0.85, smg: 0.6, lever: 0.98, lmg: 1.15 }
  const rules = {
    tide: 1,
    phase: 'rising',
    left: 0,
    scrip: 500,
    kills: 0,
    headshots: 0,
    perks: new Set<PerkId>(),
    boards: new Map(windows.map(w => [w.id, MAX_BOARDS])),
    openDoors: new Set<string>(),
    buffs: new Map(),
    prompt: null as Prompt | null,
    progress: 0,
    priceOf: undefined as ((p: PerkId) => number) | undefined,
    asks: undefined as ((spot: string) => number) | undefined,
  }
  const inv = V(0, 0, 0)
  const ray = (origin: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null => {
    let best = max,
      axis = -1
    inv.set(1 / dir.x, 1 / dir.y, 1 / dir.z)
    for (const b of blocks) {
      if (b.door && !blocked.has(b.door)) continue
      let lo = -Infinity,
        hi = Infinity,
        ax = 0
      for (let i = 0; i < 3; i++) {
        const o1 = origin.getComponent(i),
          d = dir.getComponent(i)
        if (Math.abs(d) < 1e-9) {
          if (o1 < b.min.getComponent(i) || o1 > b.max.getComponent(i)) {
            lo = Infinity
            break
          }
          continue
        }
        const a = (b.min.getComponent(i) - o1) / d,
          c = (b.max.getComponent(i) - o1) / d
        if (Math.min(a, c) > lo) {
          lo = Math.min(a, c)
          ax = i
        }
        hi = Math.min(hi, Math.max(a, c))
      }
      if (lo <= hi && lo > 1e-6 && lo < best) {
        best = lo
        axis = ax
      }
    }
    if (axis < 0) return null
    const normal = V(0, 0, 0)
    normal.setComponent(axis, -Math.sign(dir.getComponent(axis)))
    return { point: origin.clone().addScaledVector(dir, best), normal, distance: best, surface: 'concrete' }
  }
  const scene = o.scene ?? new THREE.Scene(),
    camera = o.camera ?? new THREE.PerspectiveCamera(75, 1.6, 0.03, 100),
    position = V(0, 0, 0),
    none = async () => {
      throw new Error('no files here')
    }
  const ctx = {
    scene,
    camera,
    renderer: o.renderer,
    bus,
    quality: 'high',
    now: 0,
    random: () => 0.5,
    input: null,
    settings: {},
    assets: {
      gltf: none,
      texture: (p: string) => (o.texture ? o.texture(p) : none()),
      json: none,
      binary: (p: string) => (o.binary ? o.binary(p) : none()),
      optional: async () => null,
    },
    world: {
      start: spotAt('start', 0, 3, 0),
      windows,
      doors,
      zones: [{ id: 'a', label: 'Hall' }],
      zoneAt: () => 'a',
      ray,
      move: () => ({ ground: 'concrete', hitWall: false, hitHead: false }),
      path: () => [],
      light() {},
      setTide() {},
      wallWeapons: [
        { ...spotAt('wall-pump', -8, face, 0), weapon: 'pump' },
        { ...spotAt('wall-smg', -5, face, 0), weapon: 'smg' },
        { ...spotAt('wall-lever', -2, face, 0), weapon: 'lever' },
      ],
      perks: (['ironbelly', 'quickhands', 'sealegs', 'secondwind'] as PerkId[]).map((perk, i) => ({
        ...spotAt(`tin-${perk}`, side, -4.5 + i * 3, Math.PI / 2),
        perk,
      })),
      crates: [spotAt('crate-1', -5, 1.5, Math.PI), spotAt('crate-2', 5, 1.5, Math.PI)],
      setDoor(id: string, open: boolean) {
        doorCalls.push({ id, open, now: ctx.now })
        if (open) blocked.delete(id)
        else blocked.add(id)
      },
    },
    player: {
      position,
      alive: true,
      radius: 0.32,
      eye: (v: THREE.Vector3) => v.copy(position).setY(1.65),
      look: (v: THREE.Vector3) => v.set(0, 0, -1),
    },
    weapons: {
      stats: table,
      slots,
      has: (id: WeaponId) => slots.some(s => s?.id === id),
      give(id: WeaponId) {
        const free = slots.indexOf(null)
        slots[free < 0 ? 0 : free] = { id }
      },
      /* Like the real one: it does not care to hear the same twice. */ setBusy: (b: boolean) => {
        if (b !== (busy.at(-1) ?? false)) busy.push(b)
      },
      model: (id: string) => (o.guns === false ? new THREE.Group() : gun(long[id] ?? 0.8)),
    },
    zombies: { list, max: 24, alive: 0 },
    rules,
    fx: null,
    sound: null,
    ui: null,
    stations: null,
  } as unknown as Ctx
  const win = (id: string) => windows.find(w => w.id === id)!,
    emit = bus.emit as (n: string, e: unknown) => void
  return {
    ctx,
    blocks,
    doorCalls,
    busy,
    rules,
    list,
    blocked,
    tear(id, inward = false) {
      const left = Math.max(0, rules.boards.get(id)! - 1),
        w = win(id)
      rules.boards.set(id, left)
      bus.emit('board:break', {
        window: id,
        left,
        at: w.position.clone().setY(w.sill + 0.6),
        dir: w.inside
          .clone()
          .sub(w.position)
          .multiplyScalar(inward ? 1 : -1),
      })
    },
    fix(id) {
      const left = Math.min(MAX_BOARDS, rules.boards.get(id)! + 1)
      rules.boards.set(id, left)
      bus.emit('board:fix', { window: id, left, at: win(id).position.clone().setY(1.4) })
    },
    open(id) {
      rules.openDoors.add(id)
      bus.emit('door:open', { door: id, at: doors.find(d => d.id === id)!.position })
    },
    perk(id, owned = true) {
      if (owned) rules.perks.add(id)
      else rules.perks.delete(id)
      bus.emit('perk', { perk: id, owned })
    },
    drop(id, pickup, at = V(0, 0, 0), seconds) {
      emit('pickup:drop', { id, pickup, at, seconds })
    },
    take(id) {
      emit('pickup:take', { id, pickup: 'boards', at: V(0, 0, 0) })
    },
    gone(id) {
      emit('pickup:gone', { id })
    },
    crate(stage, x = {}) {
      emit('crate', { stage, weapon: x.weapon, seconds: x.seconds, at: x.at ?? ctx.world.crates[0].position })
    },
    give(id) {
      ctx.weapons.give(id)
    },
    sign(id) {
      ctx.weapons.give(id)
      bus.emit('buy', {
        kind: 'weapon',
        id,
        cost: table[id as keyof typeof table].cost,
        at: ctx.world.wallWeapons.find(w => w.weapon === id)!.position,
      })
    },
    clear() {
      slots[0] = { id: 'sidearm' }
      slots[1] = null
      rules.openDoors.clear()
      for (const d of doors) blocked.add(d.id)
      doorCalls.length = busy.length = 0
      rules.perks.clear()
      for (const w of windows) rules.boards.set(w.id, MAX_BOARDS)
      rules.prompt = null
      rules.progress = 0
      rules.priceOf = rules.asks = undefined
      list.length = 0
      position.set(0, 0, 0)
      ctx.now = 0
      ;(ctx.player as { alive: boolean }).alive = true
    },
    run(part, seconds, every = 1) {
      for (let i = 1, n = Math.round(seconds / STEP); i <= n; i++) {
        ctx.now += STEP
        part.step(STEP)
        if (i % every === 0 || i === n) part.frame(STEP * every, 1)
      }
    },
  }
}

const side = new THREE.Triangle(),
  foot = new THREE.Vector3(),
  part = new THREE.Vector3()
/** How far a point is from a surface of triangles, whose corners `p` gives by their number, and what of three corners the nearest place is made of. */
export function toSurface(
  q: THREE.Vector3,
  index: ArrayLike<number>,
  p: (v: number, out: THREE.Vector3) => THREE.Vector3,
  from = 0,
  to = index.length,
) {
  let near = Infinity
  const on = [0, 0, 0],
    parts = [0, 0, 0]
  for (let i = from; i < to; i += 3) {
    p(index[i], side.a)
    p(index[i + 1], side.b)
    p(index[i + 2], side.c)
    side.closestPointToPoint(q, foot)
    const d = foot.distanceTo(q)
    if (d < near && side.getBarycoord(foot, part)) {
      near = d
      for (let j = 0; j < 3; j++) {
        on[j] = index[i + j]
        parts[j] = part.getComponent(j)
      }
    }
  }
  return { near, on, parts }
}
