import * as THREE from 'three'
import type { Ctx, DoorId, DoorMachine, DoorSpot, World } from '../contract.ts'
import { balk, type Balk } from './balk.ts'
import type { Bits } from './bits.ts'
import { clamp, Kit, noise } from './build.ts'
import { createAir } from './doors/air.ts'
import { createFreezer } from './doors/freezer.ts'
import { createNet } from './doors/net.ts'
import { createPlates, STRIKES, type Plates } from './doors/plates.ts'
import { createShutter } from './doors/shutter.ts'
import {
  CLEAR,
  DOORS,
  freeAt,
  gap,
  kindOf,
  LEFT,
  PACE,
  shine,
  travel,
  type DoorKind,
  type Leaf,
  type Size,
} from './doors/travel.ts'
import { createGate, fits, type Gate } from './gate.ts'
import { payLamp, type PayLamp } from './lamps.ts'
import type { Look } from './materials.ts'
import { anchor, clearance, facing, show, wallAt, type Loan, type Station } from './place.ts'

export { PLATE } from './doors/plates.ts'
export { DOORS, freeAt, gap, kindOf, shine, travel, type DoorKind } from './doors/travel.ts'

interface Door {
  spot: DoorSpot
  kind: DoorKind
  z: number
  leaf: Leaf
  plates: Plates
  no: Balk
  pays: PayLamp
  light: THREE.Color
  from: number
  since: number
  k: number
  told: boolean
  burst: number
  gave: number
}

export interface Doors extends Station {
  openness(id: DoorId): number
  told(id: DoorId): boolean
  machine(id: DoorId): DoorMachine | null
}

const GIVES = { shutter: 0.03, net: 0.06, freezer: 0.12, swings: 0.14 } as const

const LOST = 0.07

const BEYOND: Record<string, number> = { packing: 0xd6d8bc, cold: 0x9ed2f0, boiler: 0xff8c38, slipway: 0x9cbcd2 }

const BURSTS = [0.3, 0.42, 1] as const

const DARK = new THREE.Color(),
  DOWN = new THREE.Vector3(0, -1, 0),
  HOP = new THREE.Vector3(0, 0.9, 0),
  v = new THREE.Vector3(),
  open = new THREE.Vector4()

const geared = (g: Gate): Leaf => ({ kind: 'gate', group: g.group, set: g.set, machine: g })

const sideWithRoom = (world: World, spot: DoorSpot, z: number): 1 | -1 => {
  const { w } = spot.size,
    right = clearance(world, spot, [w / 2 + 0.1, 1.2, z + 0.15], [1, 0, 0], w + 0.5),
    left = clearance(world, spot, [-w / 2 - 0.1, 1.2, z + 0.15], [-1, 0, 0], w + 0.5)
  return left > right ? -1 : 1
}

function lining(look: Look, { w, h }: Size, z: number): THREE.Object3D {
  const k = new Kit(),
    deep = Math.max(0.02, 2 * z)
  k.box('steel', w, 0.004, deep + 0.07, { at: [0, 0.002, 0.035], shade: 0.7 }).box('steel', w, 0.004, deep, {
    at: [0, h - 0.002, 0],
    shade: 0.6,
  })
  for (const x of [-1, 1]) {
    k.box('steel', 0.004, h, deep, { at: [x * (w / 2 - 0.002), h / 2, 0], shade: 0.6 })
    for (const e of [-1, 1]) k.bolt(x * (w / 2 - 0.12), 0.004, e * (deep / 2 - 0.05), 0.011, { rot: [0, 0, 0] })
  }
  return k.mesh(look, 'door-lining')
}

export function createDoors(ctx: Ctx, look: Look, bits: Bits, lamp: Loan): Doors {
  const air = createAir(ctx),
    doors = new Map<DoorId, Door>()
  look.root.add(air.mesh)

  function build(spot: DoorSpot): Door {
    const kind = fits(ctx, spot) ? 'gate' : kindOf(spot),
      { size } = spot,
      root = anchor(spot, `door:${spot.id}`),
      off = size.w / 2 + 0.3,
      z = Math.max(wallAt(ctx.world, spot, off, 1.2), wallAt(ctx.world, spot, -off, 1.2))
    const leaf: Leaf =
        kind === 'gate'
          ? geared(createGate(ctx, look, bits, spot, root, z))
          : kind === 'shutter'
            ? createShutter(look, root, size, z)
            : kind === 'freezer'
              ? createFreezer(look, root, size, z, sideWithRoom(ctx.world, spot, z))
              : createNet(look, root, size, z),
      plates = createPlates(look, root, spot, kind, z)
    root.add(lining(look, size, z))
    show(look, root)
    leaf.set(0, 0)
    plates.fall(0)
    const d: Door = {
      spot,
      kind,
      z,
      leaf,
      plates,
      no: balk(ctx, spot, () => {
        if (kind === 'shutter' || kind === 'gate') shed(d, 4)
      }),
      pays: payLamp(ctx, spot.id),
      light: new THREE.Color(),
      from: 1,
      since: -1,
      k: 0,
      told: false,
      burst: 0,
      gave: 0,
    }
    return d
  }
  for (const spot of ctx.world.doors) doors.set(spot.id, build(spot))

  function start(d: Door) {
    d.since = 0
    d.burst = 0

    const f = facing(d.spot.yaw, v),
      p = ctx.player.position,
      at = d.spot.position
    d.from = (p.x - at.x) * f.x + (p.z - at.z) * f.z < 0 ? -1 : 1
    v.multiplyScalar(-1.5 * d.from).add(at)
    d.light.set(BEYOND[ctx.world.zoneAt(v) ?? ''] ?? BEYOND.packing)
  }

  function yields(d: Door, k: number, t: number) {
    const { h } = d.spot.size
    if (d.kind === 'net') d.leaf.set((k * GIVES.net) / h, t)
    else if (k !== d.gave) {
      if (d.kind === 'shutter' || d.kind === 'gate') d.leaf.set((k * GIVES.shutter) / h, 0)
      else d.leaf.set(k * 0.003, k * GIVES.freezer)
    }
    d.gave = k
  }

  function shed(d: Door, n: number) {
    for (let i = 0; i < n; i++) {
      d.leaf.group.parent!.localToWorld(
        v.set((noise(i * 3.7 + d.since * 91) - 0.5) * d.spot.size.w, d.spot.size.h - 0.03, d.z + 0.1),
      )
      bits.burst('grit', 2, v, DOWN, 0.35, d.spot.position.y, 0.06)
    }
  }

  function moves(d: Door, was: number) {
    const gate = d.leaf.machine
    if (gate) {
      gate.leaf.free = d.k * (d.spot.size.h - LEFT)
      gate.heard(was, d.since)
      gate.falls(was, d.since, d.spot.position.y)
    } else if (d.kind !== 'freezer') {
      const stop = DOORS[d.kind]
      if (was === 0 || (was < stop && d.since >= stop)) shed(d, 9)
      else if (d.since < stop && Math.floor(was * 9) !== Math.floor(d.since * 9)) shed(d, 1)
    }
  }

  function frosts(d: Door, dt: number) {
    if (d.kind === 'freezer' && d.burst < 3 && d.since > BURSTS[d.burst]) {
      d.burst++
      const { w, h } = d.spot.size
      for (let i = 0; i < 7; i++) {
        d.leaf.group.localToWorld(v.set((i / 6 - 0.5) * w * 1.1, i % 2 ? h * noise(i) : h, 0.1))
        bits.burst('frost', 3, v, DOWN, 0.5, d.spot.position.y, 0.12)
      }
    }
    for (const l of d.leaf.lands ?? [])
      if (l.t <= d.since && l.t > d.since - dt) {
        d.leaf.group.parent!.localToWorld(v.set(l.x, 0.05, l.z))
        bits.burst('frost', 9, v, HOP, 1, d.spot.position.y, 0.1)
      }
  }

  function shines(d: Door, k: number, s: number, t: number) {
    const { size, position: at, yaw } = d.spot,
      pace = PACE[d.kind],
      bright = shine(s * pace)
    gap(d.kind, k, size, d.leaf.side ?? 1, open)

    const share = clamp(((open.y - open.x) * (open.w - open.z)) / (size.w * size.h))
    lamp.power = 14 * bright * share
    lamp.color.copy(d.light)
    facing(yaw, lamp.at)
      .multiplyScalar(-d.from)
      .add(at)
      .setY(at.y + 1.5)
    if (d.from < 0) open.set(-open.y, -open.x, open.z, open.w)
    air.mesh.position.copy(at).addScaledVector(facing(yaw, v), d.from * (Math.abs(d.z) + 0.02))
    air.mesh.rotation.y = yaw + (d.from > 0 ? Math.PI : 0)
    air.show(size, open, d.light, bright, d.kind === 'freezer', s * pace, DOORS[d.kind] * pace, t)
  }

  ctx.bus.on('door:open', e => {
    const d = doors.get(e.door)
    if (d && d.since < 0 && ctx.rules.openDoors.has(e.door)) start(d)
  })
  return {
    machine: id => doors.get(id)?.leaf.machine?.machine ?? null,
    openness: id => doors.get(id)?.k ?? 0,
    told: id => doors.get(id)?.told ?? false,
    reset() {
      for (const d of doors.values()) {
        d.since = -1
        d.k = d.burst = 0
        if (d.told) ctx.world.setDoor(d.spot.id, false)
        d.told = false
        d.pays.reset()
        d.no.reset()
        d.gave = 0
        d.plates.swing(0)
        d.plates.fall(0)
        d.leaf.set(0, 0)
        if (d.leaf.machine) d.leaf.machine.leaf.free = 0
      }
      lamp.dim = lamp.power = 0
      air.mesh.visible = false
    },
    step(dt) {
      lamp.dim = 0
      for (const d of doors.values()) {
        d.pays.step(dt)
        d.no.step(dt)
        if (d.since < 0) {
          if (!ctx.rules.openDoors.has(d.spot.id)) continue
          start(d)
        }
        const was = d.since
        d.since += dt
        d.k = travel[d.kind](d.since)
        if (d.since * PACE[d.kind] < 3.5) lamp.dim = 1
        moves(d, was)
        if (!d.told && d.since >= DOORS.look && freeAt(d.kind, d.k, d.spot.size)) {
          d.told = true
          ctx.world.setDoor(d.spot.id, true)
        }
        frosts(d, dt)
      }
    },
    frame(t) {
      let now: Door | null = null
      for (const d of doors.values())
        if (d.since >= 0 && d.since * PACE[d.kind] < CLEAR && (!now || d.since < now.since)) now = d
      air.mesh.visible = false
      lamp.power = 0
      const part = clamp(1 - (ctx.now - t) * 60)
      for (const d of doors.values()) {
        const s = d.since < 0 ? 0 : Math.max(0, d.since - (ctx.now - t)),
          sway = GIVES.swings * d.no.sway(part)
        if (d.since < 0) {
          d.plates.glow(d.pays.light(part))
          d.plates.swing(sway)
          yields(d, d.no.give(t), t)
          continue
        }
        d.plates.glow(DARK.setScalar(1 - clamp((s - STRIKES) / LOST)))
        d.plates.swing(sway * (1 - clamp(s / STRIKES)))
        d.plates.fall(s)
        const k = travel[d.kind](s)
        d.leaf.set(k, s)
        if (d === now) shines(d, k, s, t)
      }
    },
  }
}
