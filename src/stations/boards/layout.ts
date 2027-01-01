import * as THREE from 'three'
import { MAX_BOARDS, type WindowSpot } from '../../contract.ts'
import { clamp, jitter, mix, noise } from '../build.ts'
import { At, BOARDS, MOVES, newBody, STUMP, type Cut, type Plank } from './plank.ts'
import { plankShape, type Timber } from './shape.ts'

const SLOT = [0, 5, 1, 4, 2, 3]

const Z = new THREE.Vector3(0, 0, 1)

export function planksOf(spot: WindowSpot, index: number, top: number, wall: number, out: Timber): Plank[] {
  const planks: Plank[] = [],
    pitch = (top - spot.sill) / MAX_BOARDS,
    odd = noise(index * 3.1) > 0.5 ? 1 : -1
  for (let i = 0; i < MAX_BOARDS; i++) {
    const k = index * 6 + i,
      long = spot.width + mix(BOARDS.lap[0], BOARDS.lap[1], noise(k * 1.3 + 5)),
      high = clamp(pitch * (0.72 + noise(k * 2.1) * 0.2), 0.09, 0.24),
      start = out.p.length / 3

    const end = i < 2 ? (i ? -odd : odd) : jitter(k * 5.3) > 0 ? 1 : -1,
      stump = mix(STUMP.long[0], STUMP.long[1], noise(k * 4.1)),
      crack = -end * (long / 2 - stump)
    const nails = (
      [
        [-end, -1],
        [-end, 1],
        [end, -1],
        [end, 1],
      ] as const
    ).map(([sx, sy]): [number, number] => [
      sx * (long / 2 - 0.052 - noise(k * 7 + sx + sy * 2) * 0.024),
      ((sy * high) / 2) * (0.35 + noise(k + sx * sy) * 0.25),
    ])
    const shape: Cut = { seed: k, long, high, end, crack, nails },
      parts = plankShape(shape, out),
      over = i > 3 ? 1 : 0,
      slot = SLOT[i]

    const slope = jitter((index * 3 + Math.floor(slot / 2)) * 3.7 + 1) * (over ? 0.11 : 0.05)
    const room = Math.max(0, (pitch - high) / 2 - 0.006),
      x = jitter(k + 0.5) * 0.05
    const y = spot.sill + pitch * (slot + 0.5) + Math.tan(slope) * x + jitter(k * 1.9) * room * 0.28
    const home = new THREE.Vector3(x, y, wall + BOARDS.thick * (0.5 + over) + over * 0.003)
    const homeQ = new THREE.Quaternion().setFromAxisAngle(
      Z,
      slope + (jitter(k * 3.7 + 1) * room * 0.68) / (long / 2 + 0.12),
    )
    planks.push({
      ...shape,
      state: At.On,
      i,
      home,
      homeQ,
      from: new THREE.Vector3(),
      fromQ: new THREE.Quaternion(),
      body: newBody(long, high),
      stub: newBody(stump + 0.03, high),
      apart: false,
      left: 0,
      droop: 0,
      stubFrom: new THREE.Vector3(),
      stubQ: new THREE.Quaternion(),
      middle: (-end * (long - stump)) / 2,
      up: slot > 3 ? -1 : 1,
      edge: slot > 3 ? -1 : 1,
      p: 1,
      auto: false,
      wait: 0,
      bend: 0,
      struck: 3,
      seat: 3,
      strain: 0,
      work: 0,
      beat: 0,
      brink: 0,
      gape: 0,
      gapeV: 0,
      hang: 0,
      hangV: 0,
      loosenedAt: MAX_BOARDS,
      live: true,
      start,
      parts,
      was: MOVES.map(() => 0),
      now: MOVES.map(() => 0),
    })
  }

  const [, , , above, below, mid] = planks,
    room = (a: Plank, b: Plank) => Math.abs(a.home.y - b.home.y) - (a.high + b.high) / 2
  if (room(below, mid) > room(above, mid)) mid.edge = -1
  return planks
}
