import type * as THREE from 'three'
import type { Surface } from '../../contract.ts'
import { B, BONES } from '../bones.ts'
import { Elbows, Knees } from '../elbow.ts'
import { BEDS, type Lying } from '../heap.ts'
import { P } from '../points.ts'

export const POINTS = 18

export const BONE = [
  B.pelvis,
  B.spine3,
  B.neck,
  -1,
  B.armL,
  B.foreL,
  B.handL,
  B.armR,
  B.foreR,
  B.handR,
  B.thighL,
  B.calfL,
  B.footL,
  B.ballL,
  B.thighR,
  B.calfR,
  B.footR,
  B.ballR,
]

export const HEAVY = [3, 3, 1.6, 1.3, 1.4, 0.8, 0.5, 1.4, 0.8, 0.5, 2, 1.1, 0.7, 0.5, 2, 1.1, 0.7, 0.5]

export const ARMS = [P.armL, P.armR],
  THIGHS = [P.thighL, P.thighR]

export class Fall {
  x = new Float32Array(POINTS * 3)
  o = new Float32Array(POINTS * 3)
  floor = new Float32Array(POINTS)
  offs = new Float32Array(BONES * 4)
  was = new Float32Array(BONES * 4)
  goes = false
  on = false
  still = 0
  time = 0
  asleep = false
  limp = 0.6
  tick = 0
  size = 1
  air = new Float32Array(3)
  hidden = 0
  detached = 0
  high = 0
  fell = 0
  told = 0
  speed = new Float32Array(POINTS)
  under: Surface[] = Array<Surface>(POINTS).fill('concrete')
  wrung = 0
  elbows = new Elbows()
  knees = new Knees()
  strain = new Float32Array(2)
  bent = new Float32Array(8)
  toes = new Float32Array(6)
  pin: THREE.Vector3 | null = null
  way = -1
  legs = 0
  steps = 0
  hold = 0
  gave = 0
  tall = 0
  hip = 0
  ground = 0
  thigh = 0
  shin = 0
  sole = 0
  ankle = 0
  faceX = 0
  faceZ = 1
  goX = 0
  goZ = 1
  side = 1
  turn = 0
  over = 0
  low = 0
  rest = 0
  loose = 1
  borne = false
  beds = 0
  bed = Array<Lying | null>(BEDS).fill(null)
  name = new Int32Array(BEDS)
  lay = new Float32Array(BEDS * 6)
  stand = new Float32Array(12)
  swing = new Float32Array(2)
  from = new Float32Array(12)
  to = new Float32Array(6)
}
