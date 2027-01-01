import * as THREE from 'three'
import type { Gait, ZombieView } from '../../contract.ts'
import { B, BODY, BONES } from '../bones.ts'
import { Clasp } from '../clasp.ts'
import { Face } from '../face.ts'
import { Fall } from '../fall/body.ts'
import { Heft } from '../heft.ts'
import { Impact } from '../impact.ts'
import { LimbHits } from '../limb-hit.ts'
import { Fade, Pose, type Blow, type Clip } from '../motion.ts'
import { Swings } from '../swing.ts'
import { Wounds } from '../wounds.ts'
import type { Win } from './windows.ts'

export const Mode = {
  Rise: 0,
  Approach: 1,
  Pull: 2,
  Climb: 3,
  Chase: 4,
  Stare: 5,
  Attack: 6,
  Stagger: 7,
  Down: 8,
  Up: 9,
  Dying: 10,
} as const

export type Mode = (typeof Mode)[keyof typeof Mode]

export const WAYS = 48

export class Drowned implements ZombieView {
  hurtArm = new Float32Array(B.handR + 1)
  stump = new Float32Array(B.ballR + 1)
  id = 0
  position = new THREE.Vector3()
  yaw = 0
  gait: Gait = 'walk'
  state: ZombieView['state'] = 'gone'
  health = 0
  mode: Mode = Mode.Dying
  since = 0
  full = 1
  damage = 34
  body = -1
  size = 1
  seed = 0
  speed = 1
  quick = 1
  clip!: Clip
  at = 0
  rate = 1
  fadeIn = new Fade()
  shown = new Pose()
  layer = new Float32Array(BODY * 3)
  wq = new Float32Array(BONES * 4)
  wp = new Float32Array(BONES * 3)
  pq = new Float32Array(BONES * 4)
  pp = new Float32Array(BONES * 3)
  snap = true
  readonly impact = new Impact()
  readonly limbs = new LimbHits()
  spring = new Float32Array(BODY * 3)
  fling = new Float32Array(BODY * 3)
  dip = 0
  dipping = 0
  look = 0
  tilt = 0
  raise = 0
  across = 0
  twitchAt = 0
  curlL = 0.5
  curlR = 0.5
  soles = 0
  plant = new Float32Array(6)
  planted = new Float32Array(2)
  step = new Float32Array(2)
  vy = 0
  hands = 0
  handX = 0
  handY = 0
  handZ = 0
  grip = 0
  gripX = 0
  gripY = 0
  gripZ = 0
  elbows = new Float32Array(36)
  heft = new Heft()
  bent = new Float32Array(6)
  free = new Float32Array(6)
  pace = 0
  going = 0
  slip = new Float32Array(BONES * 3)
  slips = 0
  grope = 0
  gropeX = 0
  gropeY = 0
  gropeZ = 0
  palm = false
  faceX = 0
  faceY = 0
  faceZ = 0
  outfit = 0
  wrong = 0
  mirror = false
  shows = 0
  lane = 0
  moon = 1
  gaze = new Float32Array(2)
  see = new Float32Array(3)
  clasp = new Clasp()
  brow = 0
  holds = false
  face = new Face()
  swings = new Swings()
  went = new Float32Array(6)
  hark = 0
  cock = 0
  keen = 0
  seen = false
  charging = false
  chargeAgain = 0
  brace = 0
  creep = 0
  caught = false
  feign = 0
  grab = 0
  grabs = 0
  way = new Float32Array(WAYS * 3)
  ways = 0
  leg = 0
  wayAt = 0
  left = 0
  direct = false
  win: Win | null = null
  spotIx = -1
  rowX = 0
  until = 0
  struck = false
  wind = 0
  nextBlow = 0
  stared = false
  stareAt = 0
  staggerAt = -9
  growlAt = 0
  pulled = 0
  markX = 0
  markY = 0
  markZ = 0
  markAt = 0
  from = new THREE.Vector3()
  hurtLeg = [0, 0]
  gone = new Float32Array(BONES)
  lost = 0
  fade = 0
  wet = 1
  pushX = 0
  pushZ = 0
  gap = Infinity
  gapGoes = 0
  wall = 0
  wallX = 0
  wallZ = 0
  wasX = Infinity
  wasZ = 0
  place = -1
  stop = new Float32Array(8)
  evade = new Float32Array(6)
  halted = new Float32Array(8)
  drawn = new Float32Array(4)
  shoveX = 0
  shoveZ = 0
  touched = false
  deadAt = 0
  downAt = 0
  pinned = 0
  pin = new THREE.Vector3()
  struckBy = new THREE.Vector3(0, 0, 1)
  fall = new Fall()
  nextTear = 0
  wounds = new Wounds()
  over = false
  lift = 0
  perched = false
  pitch = 0
  perch = 0
  pourY = 0
  pourP = 0
  hoist = 0
  blows: Blow | null = null

  get alive(): boolean {
    return this.mode !== Mode.Dying
  }
}

const NEW = new Drowned()

function renew<T extends object>(old: T, from: T) {
  for (const k in from) {
    const a = old[k],
      b = from[k]
    if (b instanceof Float32Array) (a as Float32Array).set(b)
    else if (b && typeof b === 'object') renew(a as object, b)
    else old[k] = b
  }
}

export const revive = (z: Drowned): void => renew(z, NEW)

export const onFeet = (z: Drowned): boolean =>
  z.mode === Mode.Chase ||
  z.mode === Mode.Attack ||
  z.mode === Mode.Stare ||
  z.mode === Mode.Stagger ||
  z.mode === Mode.Up

export const bites = (z: Drowned): boolean => !!(z.gone[B.handL] && z.gone[B.handR])

export const rightHand = (z: Drowned, right: boolean): boolean => !z.gone[B.handR] && (!!z.gone[B.handL] || right)

export function lose(z: Drowned, bone: number): void {
  z.gone.fill(1, bone, bone + (bone === B.head ? 2 : 3))
}
