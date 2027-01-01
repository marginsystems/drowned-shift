import type * as THREE from 'three'
import type { World } from '../contract.ts'
import { B } from './bones.ts'
import { apart, carry, grip, held, hold, settle } from './death.ts'
import { BONE, HEAVY, POINTS, type Fall } from './fall/body.ts'
import { buildOf, THIGH, type Build } from './fall/build.ts'
import { frame } from './fall/frame.ts'
import { bends } from './fall/knees.ts'
import { keepAbove, land } from './fall/land.ts'
import { links } from './fall/links.ts'
import { shoulders, SHOULDER } from './fall/shoulders.ts'
import { keepOffsets, write } from './fall/skeleton.ts'
import { holdSoles, markSoles } from './fall/soles.ts'
import { WAIST, waist, wrung } from './fall/waist.ts'
import { settled, type Heap } from './heap.ts'
import { LEGS, legs } from './leg.ts'
import type { Body, Rig } from './motion.ts'
import { P } from './points.ts'
import { APART, DEATH } from './tuning.ts'
import { long } from './turns.ts'

const YIELD = { from: 1.5, by: 0.8 }

const Q = new Float32Array(4),
  axes = new Float32Array(9),
  before = new Float32Array(POINTS * 3)

export interface Hurt {
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  push: number
}

function clear(f: Fall, build: Build, size: number, limp: number) {
  f.on = true
  f.asleep = false
  f.still = 0
  f.time = 0
  f.limp = limp
  f.size = size
  f.pin = null
  f.tick = 0
  f.hidden = 0
  f.high = f.fell = f.told = 0
  f.way = -1
  f.legs = 0
  f.over = 0
  f.low = 0
  f.beds = 0
  f.swing.fill(-2)
  f.thigh = build.len[THIGH]
  f.shin = build.len[THIGH + 1]
  f.sole = build.len[THIGH + 2]
  f.ankle = build.rest[P.footL * 3 + 1]
}

function throwPoint(
  f: Fall,
  i: number,
  at: ArrayLike<number>,
  a: number,
  wp: Float32Array,
  pp: Float32Array,
  b: number,
  h: Hurt,
  dt: number,
) {
  const o = i * 3
  for (let k = 0; k < 3; k++) f.x[o + k] = at[a + k]
  const mx = wp[b] - pp[b],
    my = wp[b + 1] - pp[b + 1],
    mz = wp[b + 2] - pp[b + 2],
    ox = f.x[o] - h.x,
    oy = f.x[o + 1] - h.y,
    oz = f.x[o + 2] - h.z,
    k = h.push * (0.42 + (1.5 * Math.exp(-(ox * ox + oy * oy + oz * oz) / 0.07)) / Math.sqrt(HEAVY[i])) * dt,
    most = 9 * dt,
    s = Math.min(1, most / (long(mx, my, mz) || 1))
  f.o[o] = f.x[o] - mx * s - h.dx * k
  f.o[o + 1] = f.x[o + 1] - my * s - h.dy * k
  f.o[o + 2] = f.x[o + 2] - mz * s - h.dz * k
  f.floor[i] = -1e9
}

export function begin(
  f: Fall,
  body: Body,
  size: number,
  wq: Float32Array,
  wp: Float32Array,
  pp: Float32Array,
  h: Hurt,
  limp: number,
  crown: ArrayLike<number>,
  stand: THREE.Vector3,
  dt: number,
): void {
  const build = buildOf(body)
  clear(f, build, size, limp)
  f.ground = stand.y
  f.air[0] = stand.x
  f.air[1] = wp[B.spine3 * 3 + 1]
  f.air[2] = stand.z
  for (let i = 0; i < POINTS; i++) {
    const b = BONE[i] * 3
    if (b < 0) throwPoint(f, i, crown, 0, wp, pp, B.head * 3, h, dt)
    else throwPoint(f, i, wp, b, wp, pp, b, h, dt)
  }
  f.wrung = Math.abs(wrung(f.x))
  f.strain.fill(2 * Math.PI)
  f.bent.fill(2 * Math.PI)
  markSoles(f)
  keepOffsets(f, build, wq, wp)
}

function drop(f: Fall, wp: Float32Array, dt: number) {
  const x = f.x,
    o = f.o,
    dead = f.way >= 0,
    u = f.time / Math.max(0.01, f.limp),
    muscle = u >= 1 ? 0 : 0.3 * (1 - u) * (1 - u),
    cx = x[0] - wp[0],
    cy = x[1] - wp[1],
    cz = x[2] - wp[2],
    up = f.legs > 0
  for (let i = 0; i < POINTS; i++) {
    const k = i * 3,
      vx = (x[k] - o[k]) * 0.994,
      vy = (x[k + 1] - o[k + 1]) * 0.994,
      vz = (x[k + 2] - o[k + 2]) * 0.994
    o[k] = x[k]
    o[k + 1] = x[k + 1]
    o[k + 2] = x[k + 2]
    x[k] += vx
    x[k + 1] += vy - 9.8 * dt * dt
    x[k + 2] += vz

    const b = BONE[i] * 3
    if (muscle <= 0 || b < 0 || (up && (i === P.pelvis || i >= P.thighL))) continue
    const w = muscle * (i < 3 ? 0.6 : 1),
      dx = (wp[b] + cx - x[k]) * w,
      high = (wp[b + 1] + (up ? cy : 0) - x[k + 1]) * w,
      dy = dead && !up && high > 0 ? 0 : high,
      dz = (wp[b + 2] + cz - x[k + 2]) * w
    x[k] += dx
    x[k + 1] += dy
    x[k + 2] += dz
    o[k] += dx * 0.55
    o[k + 1] += dy * 0.55
    o[k + 2] += dz * 0.55
  }
}

function hang(f: Fall, pin: THREE.Vector3) {
  f.x[3] = f.o[3] = pin.x
  f.x[4] = f.o[4] = pin.y
  f.x[5] = f.o[5] = pin.z
}

function holdTogether(f: Fall, build: Build, heap: Heap | null, dt: number) {
  const x = f.x,
    o = f.o,
    pinned = f.pin !== null,
    firm = f.way >= 0 || f.time < YIELD.from
  for (let n = 0; n < 7; n++) {
    if (heap && n % 3 === 0) heap.press(f, n === 0, dt)
    links(x, build, f.size, pinned, f.detached)
    waist(x, f.wrung, pinned)
    bends(x, o, f.detached, axes)
    legs(
      x,
      o,
      axes,
      build.legs,
      f.knees.axis,
      f.bent,
      held(f),
      n === 0,
      firm ? LEGS.close * dt : -YIELD.by * dt,
      f.detached,
    )
    shoulders(f, build, n === 0, (firm ? SHOULDER.back : -YIELD.by) * dt)
    hold(f)
  }
}

function moved(f: Fall) {
  const x = f.x
  let most = 0
  for (let i = 0; i < POINTS; i++)
    if (!(f.detached & (1 << i))) {
      const k = i * 3
      most = Math.max(
        most,
        Math.abs(x[k] - before[k]) + Math.abs(x[k + 1] - before[k + 1]) + Math.abs(x[k + 2] - before[k + 2]),
      )
    }
  return most
}

function rest(f: Fall, dt: number) {
  f.still = moved(f) < 0.12 * dt ? f.still + dt : 0
  if (f.pin || f.time <= 0.7) return
  if (f.still > 0.25 || f.time > 5 || (f.way >= 0 && f.rest > DEATH.rest[1] + 0.4)) {
    f.asleep = true
    settled(f)
  }
}

function tumble(
  f: Fall,
  build: Build,
  world: Pick<World, 'ray'>,
  wp: Float32Array,
  dt: number,
  player: THREE.Vector3 | null,
  heap: Heap | null,
) {
  const dead = f.way >= 0
  before.set(f.x)
  f.wrung = Math.max(WAIST.most, f.wrung - WAIST.back * dt)
  drop(f, wp, dt)
  if (dead) {
    carry(f, world, dt)
    if (player) apart(f, player, APART.player)
  }
  if (f.pin) hang(f, f.pin)
  holdTogether(f, build, f.pin ? null : heap, dt)
  land(f, world, dt)
  links(f.x, build, f.size, f.pin !== null, f.detached)
  links(f.x, build, f.size, f.pin !== null, f.detached)
  holdSoles(f)
  keepAbove(f)
  if (dead) {
    grip(f)
    settle(f, dt)
  }
  markSoles(f)
  f.high &= ~f.detached
  f.fell &= ~f.detached
  rest(f, dt)
}

export function fall(
  f: Fall,
  rig: Rig,
  body: Body,
  world: Pick<World, 'ray'>,
  wq: Float32Array,
  wp: Float32Array,
  dt: number,
  player: THREE.Vector3 | null = null,
  heap: Heap | null = null,
): void {
  const build = buildOf(body)
  f.time += dt
  f.tick++
  if (f.pin) f.time = Math.min(f.time, 1)
  f.fell = 0
  f.borne = false
  if (!f.asleep) tumble(f, build, world, wp, dt, player, heap)
  write(f, rig, body, build, wq, wp)
}

export function faceUp(f: Fall): number {
  frame(f.x, P.armL, P.armR, P.chest, P.neck, Q, axes)
  return axes[7]
}
