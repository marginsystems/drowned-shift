import * as THREE from 'three'
import { mix } from '../build.ts'

export const BOARDS = {
  rings: 5,
  thick: 0.024,
  lap: [0.2, 0.42],
  auto: 0.42,
  stagger: 0.08,
  blows: [0.5, 0.74, 0.98],
  raise: 0.37,
}

export const HELD = { right: 0.095, left: 0.035, nail: 0.055, turn: 0.105, left_: [1, 0.56, 0.25, 0], drive: 0.035 }

export const STUMP = { long: [0.125, 0.155], hangs: [1.8, 4.6] }

export const SPLIT = 0.45

export const LAST = { bow: 1.4, heave: 0.1, crack: 1.4, lean: 0.4, up: 0.8, in: 1.6 }

export const At = { Off: 0, On: 1, Hands: 2, Loose: 3 } as const
export type At = (typeof At)[keyof typeof At]

export interface Cut {
  seed: number
  long: number
  high: number
  end: number
  crack: number
  nails: [number, number][]
}

export interface Body {
  pos: THREE.Vector3
  q: THREE.Quaternion
  vel: THREE.Vector3
  spin: THREE.Vector3
  settle: number
  still: boolean
  inside: boolean
  long: number
  high: number
}

export interface Plank extends Cut {
  state: At
  i: number
  home: THREE.Vector3
  homeQ: THREE.Quaternion
  from: THREE.Vector3
  fromQ: THREE.Quaternion

  body: Body

  stub: Body
  apart: boolean
  left: number
  droop: number
  stubFrom: THREE.Vector3
  stubQ: THREE.Quaternion

  middle: number

  up: number
  edge: number
  p: number
  auto: boolean
  wait: number
  bend: number

  struck: number
  seat: number

  strain: number
  work: number
  beat: number

  brink: number

  gape: number
  gapeV: number
  hang: number
  hangV: number
  loosenedAt: number
  live: boolean

  start: number
  parts: number[]

  was: number[]
  now: number[]
}

export const newBody = (long: number, high: number): Body => ({
  pos: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  vel: new THREE.Vector3(),
  spin: new THREE.Vector3(),
  settle: 0,
  still: true,
  inside: true,
  long,
  high,
})

export const MOVES = ['p', 'seat', 'strain', 'beat', 'brink', 'gape', 'hang'] as const

export const keep = (k: Plank): void => {
  for (let i = 0; i < MOVES.length; i++) k.was[i] = k[MOVES[i]]
}

export function between(k: Plank, a: number): boolean {
  let moved = false

  for (let i = 0; i < MOVES.length; i++) {
    const m = MOVES[i],
      now = (k.now[i] = k[m]),
      was = m === 'beat' && now < k.was[i] ? now : k.was[i]
    if (was !== now) {
      moved = true
      k[m] = mix(was, now, a)
    }
  }
  return moved
}

export const restore = (k: Plank): void => {
  for (let i = 0; i < MOVES.length; i++) k[MOVES[i]] = k.now[i]
}

export const held = (seat: number): number => {
  const i = Math.min(2, Math.floor(seat))
  return mix(HELD.left_[i], HELD.left_[i + 1], seat - i)
}

export const landed = (p: number): number => {
  let c = 0
  for (const b of BOARDS.blows) if (p >= b) c++
  return c
}

export function nailedUp(k: Plank): void {
  k.state = At.On
  k.strain = k.work = k.beat = k.brink = k.bend = 0
  k.p = 1
  k.auto = false
  k.apart = false
  k.live = true
}

export function letGo(b: Body): void {
  b.settle = 0
  b.still = false
  b.inside = true
}
