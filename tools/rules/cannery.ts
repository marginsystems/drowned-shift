// A cannery without pictures, for the tests and for the balance: flat rooms, doors, windows, and drowned that walk, climb, pull and
// hit. It stands in for world, player, weapons and zombies behind the contract, so that rules runs in node exactly as in the game.
// The numbers of the drowned and of the guns are estimates until those parts have landed: see tools/rules/README.md.
import { Vector3 } from 'three'
import { createBus } from '../../src/core/bus.ts'
import type { Action, Ctx, DoorSpot, Events, Gait, HitPart, PerkId, Spot, WeaponId, WeaponStats, WindowSpot, ZombieHit, ZombieView, ZoneId } from '../../src/contract.ts'
import { createRules } from '../../src/rules/index.ts'

export function seeded(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// ---------------------------------------------------------------- the map: four rooms round the middle, seen from above, x to the right, z down
interface Room { id: ZoneId; label: string; x0: number; x1: number; z0: number; z1: number }
export const ROOMS: Room[] = [
  { id: 'packing', label: 'Packing floor', x0: -22, x1: 0, z0: 0, z1: 17 }, { id: 'cold', label: 'Cold store', x0: -22, x1: 0, z0: -17, z1: 0 },
  { id: 'boiler', label: 'Boiler house', x0: 0, x1: 22, z0: -17, z1: 0 }, { id: 'slipway', label: 'Slipway', x0: 0, x1: 22, z0: 0, z1: 17 },
]
const v = (x: number, z: number) => new Vector3(x, 0, z)
/** yaw 0 looks along -z. */
const N = 0, W = Math.PI / 2, S = Math.PI, E = -Math.PI / 2
const spot = (id: string, zone: ZoneId, x: number, z: number, yaw: number): Spot => ({ id, zone, position: v(x, z), yaw })
function win(id: string, zone: ZoneId, x: number, z: number, yaw: number, open = false): WindowSpot {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
  return { ...spot(id, zone, x, z, yaw), outside: v(x - fx * 2, z - fz * 2), inside: v(x + fx, z + fz), width: open ? 5 : 1.6, sill: open ? 0 : 0.8, ...(open ? { open } : {}) }
}
const door = (id: string, a: ZoneId, b: ZoneId, x: number, z: number, yaw: number, cost: number, label: string): DoorSpot =>
  ({ ...spot(id, a, x, z, yaw), cost, joins: [a, b], label, size: { w: 2.6, h: 2.6 } })

function layout() {
  return {
    start: spot('start', 'packing', -11, 8, N),
    windows: [
      win('pack-1', 'packing', -18, 17, N), win('pack-2', 'packing', -11, 17, N), win('pack-3', 'packing', -4, 17, N),
      win('cold-1', 'cold', -22, -8, E), win('cold-2', 'cold', -12, -17, S), win('boil-1', 'boiler', 9, -17, S), win('boil-2', 'boiler', 22, -8, W),
      win('slip-1', 'slipway', 22, 4, W), win('slip-2', 'slipway', 22, 12, W), win('slip-3', 'slipway', 4, 17, N), win('slip', 'slipway', 13, 17, N, true),
    ],
    doors: [
      door('freezer', 'packing', 'cold', -14, 0, S, 750, 'Open the freezer door'), door('shutter', 'packing', 'slipway', 0, 9, W, 1000, 'Raise the shutter'),
      door('hatch', 'cold', 'boiler', 0, -9, W, 1250, 'Open the boiler house'), door('net', 'boiler', 'slipway', 12, 0, S, 1000, 'Lift the net gate'),
    ],
    wallWeapons: [
      { ...spot('wall-lever', 'packing', -22, 5, E), weapon: 'lever' }, { ...spot('wall-pump', 'packing', -22, 12, E), weapon: 'pump' },
      { ...spot('wall-smg', 'cold', -20, 0, N), weapon: 'smg' }, { ...spot('wall-carbine', 'boiler', 18, -17, S), weapon: 'carbine' },
      { ...spot('wall-lmg', 'slipway', 22, 8, W), weapon: 'lmg' },
    ] as (Spot & { weapon: WeaponId })[],
    perks: [
      { ...spot('tin-ironbelly', 'boiler', 4, -17, S), perk: 'ironbelly' }, { ...spot('tin-quickhands', 'cold', -4, -17, S), perk: 'quickhands' },
      { ...spot('tin-sealegs', 'slipway', 18, 0, S), perk: 'sealegs' }, { ...spot('tin-secondwind', 'packing', -5, 0, S), perk: 'secondwind' },
    ] as (Spot & { perk: PerkId })[],
    crates: [spot('crane-slip', 'slipway', 9, 10, N), spot('crane-boiler', 'boiler', 12, -10, S), spot('crane-cold', 'cold', -16, -12, S)],
    zones: ROOMS.map(({ id, label }) => ({ id, label })),
  }
}

// ---------------------------------------------------------------- guns
const gun = (id: WeaponId, name: string, kind: WeaponStats['kind'], damage: number, head: number, pellets: number, rpm: number, mag: number, reserve: number, reload: number, range: number, pierce: number, cost: number, crateOdds: number): WeaponStats =>
  ({ id, name, kind, damage, head, pellets, rpm, auto: rpm > 400, mag, reserve, reload, range, pierce, spread: 0.03, aimSpread: 0.01, recoil: { pitch: 0.01, yaw: 0.005 }, cost, ammoCost: Math.round(cost / 20) * 10, crateOdds })
export const GUNS: Record<string, WeaponStats> = Object.fromEntries([
  gun('sidearm', 'Sidearm', 'pistol', 34, 2, 1, 330, 10, 80, 1.5, 40, 1, 500, 0), gun('lever', 'Lever rifle', 'rifle', 95, 2.5, 1, 90, 8, 72, 3, 70, 2, 500, 6),
  gun('pump', 'Pump gun', 'shotgun', 26, 1.5, 8, 75, 6, 48, 3.2, 14, 2, 700, 6), gun('smg', 'Machine pistol', 'smg', 32, 1.8, 1, 800, 32, 192, 2.1, 35, 1, 1000, 6),
  gun('carbine', 'Carbine', 'rifle', 52, 2.2, 1, 520, 24, 168, 2.4, 60, 2, 1200, 6), gun('lmg', 'Belt gun', 'heavy', 58, 2, 1, 620, 90, 270, 5, 60, 3, 1800, 4),
  gun('harpoon', 'Harpoon gun', 'special', 700, 2, 1, 45, 3, 30, 3.4, 60, 6, 1500, 3), gun('flare', 'Flare pistol', 'special', 420, 1, 1, 60, 4, 28, 2.8, 40, 1, 1500, 3),
].map(g => [g.id, g]))

export const DROWNED = {
  speed: { walk: 1.15, run: 3.1, sprint: 4.7, crawl: 0.8 } as Record<Gait, number>,
  /** Seconds in the water before it is at the window, for one plank, and for the climb. */
  approach: 2.5, pull: 1.7, climb: 1.3,
  reach: 1.15, windup: 0.55, late: 0.35, rest: 1.05,
}
interface Body extends ZombieView { state: ZombieView['state']; damage: number; at: WindowSpot; timer: number; swing: boolean; rest: number; health: number }

export interface Play { move: { x: number; z: number }; sprint: boolean; use: boolean; lookAt: Vector3 | null }
export interface Cannery extends ReturnType<typeof build> {}
export const createCannery = (seed = 1, o: { spawns?: boolean } = {}) => build(seed, o)

function build(seed: number, { spawns = true }: { spawns?: boolean }) {
  const bus = createBus(), random = seeded(seed), map = layout()
  const doorsOpen = new Set<string>()
  /** What the player does. Tests and simulated players write here. */
  const play: Play = { move: { x: 0, z: 0 }, sprint: false, use: false, lookAt: null }
  let used = false
  const log: { name: keyof Events; e: unknown; now: number }[] = []

  const roomAt = (p: Vector3) => ROOMS.find(r => p.x >= r.x0 && p.x < r.x1 && p.z >= r.z0 && p.z < r.z1) ?? null
  // -------------------------------------------------------------- rooms joined by open doors: the next point on the way
  const joins = (d: DoorSpot, a: ZoneId) => d.joins[0] === a ? d.joins[1] : d.joins[1] === a ? d.joins[0] : null
  const routes = new Map<string, DoorSpot | null>()
  function via(from: ZoneId, to: ZoneId): DoorSpot | null {
    const key = from + '>' + to, known = routes.get(key)
    if (known !== undefined) return known
    // Breadth first from the goal, so the first door found is on the shortest way.
    const next = new Map<ZoneId, DoorSpot | null>([[to, null]]), queue = [to]
    for (const z of queue) for (const d of map.doors) { const o = doorsOpen.has(d.id) ? joins(d, z) : null; if (o && !next.has(o)) { next.set(o, d); queue.push(o) } }
    routes.set(key, next.get(from) ?? null)
    return next.get(from) ?? null
  }
  function clampTo(r: Room, p: Vector3, margin: number) {
    for (const d of map.doors) if (doorsOpen.has(d.id) && joins(d, r.id) && Math.hypot(p.x - d.position.x, p.z - d.position.z) < 1.5) return
    p.x = Math.max(r.x0 + margin, Math.min(r.x1 - margin, p.x)); p.z = Math.max(r.z0 + margin, Math.min(r.z1 - margin, p.z))
  }
  const part = { init: async () => {}, reset() {}, step() {}, frame() {} }
  const world = {
    ...part, ...map, tide: 0,
    zoneAt: (p: Vector3) => roomAt(p)?.id ?? null, ray: () => null,
    move(p: Vector3, d: Vector3, radius: number) { const r = roomAt(p); p.add(d); if (r) clampTo(r, p, radius); return { ground: 'concrete' as const, hitWall: false, hitHead: false } },
    path(a: Vector3, b: Vector3) {
      const out: Vector3[] = [], to = roomAt(b)?.id; let from = roomAt(a)?.id
      while (from && to && from !== to) { const d = via(from, to); if (!d) return []; out.push(d.position.clone()); from = joins(d, from)! }
      return [...out, b.clone()]
    },
    setDoor(id: string, open: boolean) { if (open) doorsOpen.add(id); else doorsOpen.delete(id); routes.clear() },
    light() {}, setTide(level: number) { world.tide = level },
    reset() { doorsOpen.clear(); routes.clear(); world.tide = 0 },
  }

  // -------------------------------------------------------------- the player
  let owned: ReadonlySet<PerkId> = new Set(), sinceHurt = 99, breath = 4, winded = false, reviving = 0
  const player = {
    ...part, position: map.start.position.clone(), velocity: new Vector3(), yaw: 0, pitch: 0, health: 100, maxHealth: 100, alive: true, radius: 0.32,
    eye: (o: Vector3) => o.copy(player.position).setY(player.position.y + 1.65),
    look: (o: Vector3) => o.set(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch)),
    hurt(damage: number, from: Vector3) {
      if (!player.alive || reviving > 0) return
      player.health -= damage; sinceHurt = 0
      bus.emit('player:hurt', { damage, health: Math.max(0, player.health), from: from.clone() })
      if (player.health > 0) return
      if (owned.has('secondwind')) { reviving = 3; player.health = 1; bus.emit('player:down', { revives: true }) } else { player.alive = false; bus.emit('player:down', { revives: false }) }
    },
    heal(n: number) { player.health = Math.min(player.maxHealth, player.health + n) },
    setPerks(p: ReadonlySet<PerkId>) { owned = new Set(p); player.maxHealth = p.has('ironbelly') ? 200 : 100; player.health = Math.min(player.health, player.maxHealth) },
    kick() {}, shake() {},
    reset() { player.position.copy(map.start.position); player.yaw = 0; player.health = player.maxHealth = 100; player.alive = true; owned = new Set(); sinceHurt = 99; breath = 4; winded = false; reviving = 0 },
    step(dt: number) {
      if (reviving > 0 && (reviving -= dt) <= 0) player.health = player.maxHealth
      sinceHurt += dt
      if (sinceHurt > 4 && player.alive && reviving <= 0) player.health = Math.min(player.maxHealth, player.health + player.maxHealth * dt)
      if (play.lookAt) player.yaw = Math.atan2(-(play.lookAt.x - player.position.x), -(play.lookAt.z - player.position.z))
      const len = Math.hypot(play.move.x, play.move.z), long = owned.has('sealegs') ? 8 : 4
      const fast = play.sprint && len > 0 && !winded && !weapons.busy
      breath = fast ? breath - dt : Math.min(long, breath + dt * 0.8)
      if (breath <= 0) winded = true; else if (breath > long * 0.4) winded = false
      if (!player.alive || reviving > 0 || len === 0) return
      const speed = (fast ? (owned.has('sealegs') ? 7.2 : 6.4) : weapons.busy ? 1.2 : 4.2) * dt
      world.move(player.position, step.set((play.move.x / len) * speed, 0, (play.move.z / len) * speed), player.radius)
    },
  }
  const step = new Vector3()

  // -------------------------------------------------------------- guns in the hands
  const fresh = (id: WeaponId) => ({ id, mag: GUNS[id]!.mag, reserve: GUNS[id]!.reserve })
  const weapons = {
    ...part, stats: GUNS, slots: [fresh('sidearm'), null] as (null | { id: WeaponId; mag: number; reserve: number })[], active: 0, aiming: 0, spread: 0.02, reloading: 0, busy: false, cool: 0,
    give(id: WeaponId) { const free = weapons.slots.indexOf(null); weapons.active = free >= 0 ? free : weapons.active; weapons.slots[weapons.active] = fresh(id); weapons.reloading = 0 },
    has: (id: WeaponId) => weapons.slots.some(s => s?.id === id),
    refill(id?: WeaponId) { for (const s of weapons.slots) if (s && (!id || s.id === id)) Object.assign(s, fresh(s.id)) },
    setPerks() {}, setBusy(on: boolean) { weapons.busy = on }, model: () => { throw new Error('no meshes here') },
    reset() { weapons.slots = [fresh('sidearm'), null]; weapons.active = 0; weapons.reloading = weapons.cool = 0; weapons.busy = false },
    step(dt: number) {
      weapons.cool -= dt
      const s = weapons.slots[weapons.active]
      if (weapons.reloading > 0 && s && (weapons.reloading -= dt) <= 0) { const n = Math.min(GUNS[s.id]!.mag - s.mag, s.reserve); s.mag += n; s.reserve -= n; weapons.reloading = 0 }
    },
    reload() { const s = weapons.slots[weapons.active]; if (s && weapons.reloading <= 0 && s.reserve > 0 && s.mag < GUNS[s.id]!.mag) weapons.reloading = GUNS[s.id]!.reload * (owned.has('quickhands') ? 0.55 : 1) },
    ready() { const s = weapons.slots[weapons.active]; return !!s && s.mag > 0 && weapons.cool <= 0 && weapons.reloading <= 0 && !weapons.busy },
  }

  // -------------------------------------------------------------- the drowned
  const list: Body[] = []
  let nextId = 1
  const UP = new Vector3(0, 1, 0), to = new Vector3()
  function die(b: Body, hit: ZombieHit, weapon: WeaponId, dir: Vector3, by: 'gun' | 'melee' | 'blast' | 'pickup') {
    b.state = 'gone'; list.splice(list.indexOf(b), 1); zombies.alive = list.length
    bus.emit('zombie:die', { id: b.id, part: hit.part, point: hit.point.clone(), dir: dir.clone(), weapon, by, gibbed: false })
  }
  const zombies = {
    ...part, max: 24, alive: 0, list: list as readonly ZombieView[], bodies: list,
    spawn(at: WindowSpot, o: { health: number; gait: Gait; damage: number }) {
      if (!spawns || list.length >= zombies.max) return null
      const b: Body = { id: nextId++, position: at.outside.clone(), yaw: 0, gait: o.gait, state: 'outside', health: o.health, damage: o.damage, at, timer: DROWNED.approach, swing: false, rest: 0 }
      list.push(b); zombies.alive = list.length
      bus.emit('zombie:spawn', { id: b.id, gait: o.gait, at: b.position.clone() })
      return b.id
    },
    ray: () => [], near: () => [],
    damage(hit: ZombieHit, amount: number, o: { weapon: WeaponId; dir: Vector3; push: number; by: 'gun' | 'melee' | 'blast' | 'pickup' }) {
      const b = list.find(x => x.id === hit.id)
      if (!b) return
      b.health -= amount
      bus.emit('zombie:hit', { id: b.id, part: hit.part, damage: amount, point: hit.point.clone(), dir: o.dir.clone(), weapon: o.weapon, lethal: b.health <= 0 })
      if (b.health <= 0) die(b, hit, o.weapon, o.dir, o.by)
    },
    blast(at: Vector3, radius: number, amount: number, weapon: WeaponId) { for (const b of [...list]) if (b.position.distanceTo(at) < radius) zombies.damage(aim(b), amount, { weapon, dir: UP, push: 2, by: 'blast' }) },
    killAll(by: 'pickup') { for (const b of [...list]) die(b, aim(b), '', UP, by) },
    hurry() { for (const b of list) if (b.gait === 'walk') b.gait = 'run' },
    reset() { list.length = 0; zombies.alive = 0; nextId = 1 },
    step(dt: number) {
      const p = player.position, here = roomAt(p)?.id
      for (let i = 0; i < list.length; i++) {
        const b = list[i]!
        b.rest -= dt
        if (b.state === 'outside') { if ((b.timer -= dt) <= 0) { b.state = 'window'; b.timer = DROWNED.pull } continue }
        if (b.state === 'window') {
          if ((b.timer -= dt) > 0) continue
          if ((rules.boards.get(b.at.id) ?? 0) > 0) { rules.breakBoard(b.at.id, to.copy(b.at.inside).sub(b.at.outside).normalize()); b.timer = (rules.boards.get(b.at.id) ?? 0) > 0 ? DROWNED.pull : DROWNED.climb; continue }
          b.state = 'chase'; b.position.copy(b.at.inside); continue
        }
        const room = roomAt(b.position)?.id, d = room && here && room !== here ? via(room, here) : null
        to.copy(d ? d.position : p).sub(b.position).setY(0)
        const dist = to.length(), away = Math.hypot(p.x - b.position.x, p.z - b.position.z)
        if (b.state === 'attack') {
          b.timer -= dt
          if (!b.swing && b.timer <= DROWNED.late) { b.swing = true; const hit = away < DROWNED.reach + 0.25; if (hit) player.hurt(b.damage, b.position); bus.emit('zombie:swing', { id: b.id, at: b.position.clone(), hit }) }
          if (b.timer <= 0) { b.state = 'chase'; b.rest = DROWNED.rest - DROWNED.late }
          continue
        }
        if (away < DROWNED.reach) { if (b.rest <= 0 && player.alive) { b.state = 'attack'; b.swing = false; b.timer = DROWNED.windup + DROWNED.late } continue }
        if (dist < 0.05) continue
        const go = Math.min(dist, DROWNED.speed[b.gait] * dt)
        b.position.addScaledVector(to.divideScalar(dist), go)
        // Through a door for good: past its line, so that the next room is where it stands.
        if (d && dist < 0.4) b.position.addScaledVector(to, 0.8)
      }
      // They keep each other at arm's length. A pair a step is enough for that.
      for (let i = list.length - 1; i > 0; i--) push(list[i]!, list[Math.floor(random() * i)]!)
    },
  }
  function push(a: Body, b: Body) {
    if (a.state === 'outside' || a.state === 'window' || b.state === 'outside' || b.state === 'window') return
    const dx = a.position.x - b.position.x, dz = a.position.z - b.position.z, d = Math.hypot(dx, dz)
    if (d > 0.7) return
    const k = d < 1e-3 ? 0.1 : (0.7 - d) / 2 / d, ra = roomAt(a.position), rb = roomAt(b.position)
    a.position.x += dx * k; a.position.z += dz * k; b.position.x -= dx * k; b.position.z -= dz * k
    if (ra) clampTo(ra, a.position, 0.3); if (rb) clampTo(rb, b.position, 0.3)
  }
  const aim = (b: ZombieView, partHit: HitPart = 'torso'): ZombieHit => ({ id: b.id, part: partHit, point: b.position.clone().setY(partHit === 'head' ? 1.7 : 1.2), normal: UP, distance: b.position.distanceTo(player.position) })

  const ctx = {
    bus, random, now: 0, quality: 'low', world, player, weapons, zombies,
    input: { move: { x: 0, y: 0 }, takeLook: () => ({ yaw: 0, pitch: 0 }), held: (a: Action) => a === 'use' && play.use, pressed(a: Action) { if (a !== 'use' || !play.use || used) return false; return (used = true) }, device: 'mouse' },
    stations: { ...part, crateAt: map.crates[0]! },
  } as unknown as Ctx
  const rules = (ctx.rules = createRules(ctx))
  bus.on('door:open', e => world.setDoor(e.door, true))
  const emit = bus.emit
  bus.emit = (name, e) => { if (cannery.keep) log.push({ name, e, now: ctx.now }); emit(name, e) }

  const cannery = {
    ctx, bus, rules, world, player, weapons, zombies, play, log, aim,
    /** Keep every event in the log. The balance turns it off. */
    keep: true,
    /** The order of main.ts. */
    reset() { for (const p of [world, player, weapons, zombies, rules]) p.reset(); log.length = 0; Object.assign(play, { move: { x: 0, z: 0 }, sprint: false, use: false, lookAt: null }); used = false },
    step(dt = 1 / 60) {
      if (!play.use) used = false
      ctx.now += dt
      player.step(dt); weapons.step(dt); zombies.step(dt); rules.step(dt)
    },
    run(seconds: number, dt = 1 / 60) { for (let n = Math.round(seconds / dt); n > 0; n--) cannery.step(dt) },
    count: (name: keyof Events) => log.reduce((n, l) => n + (l.name === name ? 1 : 0), 0),
    of: <K extends keyof Events>(name: K) => log.filter(l => l.name === name).map(l => l.e as Events[K]),
  }
  return cannery
}
export async function startCannery(seed = 1, o: { spawns?: boolean } = {}) { const c = createCannery(seed, o); await c.rules.init(); c.reset(); return c }
