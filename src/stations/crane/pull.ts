import * as THREE from 'three'
import type { Ctx, Events, WeaponId } from '../../contract.ts'
import { clamp, mix } from '../build.ts'
import { grade, type Grade } from '../salvage.ts'
import type { Place } from './place.ts'
import { crateWay, CRANE, railX, type Point } from './way.ts'

export const GLOW = {
  shut: new THREE.Color(0xffd9a0),
  great: new THREE.Color(0xffb244),
  good: new THREE.Color(0xfff0cf),
  poor: new THREE.Color(0xa7a077),
  bad: new THREE.Color(0x4fd6a4),
}

const PUSHED = 0.16

export type Stage = Events['crate']['stage'] | 'idle'

interface Moving {
  way: number
  open: number
  drive: number
  swing: number
  tilt: number
  lamp: number
  glow: number
  swell: number
  shaft: number
  steady: number
  rise: number
  gush: number
  run: number
  mist: number
  grab: number
  push: number
  lent: number
}

interface Speeds {
  turn: number
  tilt: number
  push: number
  along: number
}

interface Tick {
  up: boolean
  rests: boolean
  teased: boolean
  last: boolean
  passed: number
}

interface View extends Moving {
  part: number
  time: number
  since: number
  x: number
  at: Point
}

const still = (): Moving => ({
  way: 0,
  open: 0,
  drive: 0,
  swing: 0,
  tilt: 0,
  lamp: 1,
  glow: 0,
  swell: 0,
  shaft: 0,
  steady: 0,
  rise: 0,
  gush: 0,
  run: 0,
  mist: 0,
  grab: 0,
  push: 0,
  lent: 0,
})

const STILL = still(),
  MOVING = Object.keys(STILL) as (keyof Moving)[]

const copy = (to: Moving, from: Moving) => {
  for (let i = 0; i < MOVING.length; i++) to[MOVING[i]] = from[MOVING[i]]
}

export class Pull {
  readonly now = still()
  readonly was = still()
  readonly view: View = { ...still(), part: 0, time: 0, since: 0, x: 0, at: { x: 0, y: 0 } }
  readonly speed: Speeds = { turn: 0, tilt: 0, push: 0, along: 0 }
  readonly tick: Tick = { up: false, rests: false, teased: false, last: false, passed: 0 }
  readonly tone = GLOW.shut.clone()
  readonly hue = new THREE.Color()

  stage: Stage = 'idle'
  since = 0
  before = 0
  long = 0
  prize: WeaponId | null = null
  worth: Grade | null = null
  bad = false
  netted = false
  here: Place
  next: Place | null = null
  handed = false

  private readonly ctx: Ctx
  private readonly root: THREE.Object3D
  private readonly places: readonly Place[]
  private readonly toneWas = GLOW.shut.clone()
  private paid = 0

  constructor(ctx: Ctx, root: THREE.Object3D, places: readonly Place[]) {
    this.ctx = ctx
    this.root = root
    this.places = places
    this.here = places[0]
  }

  get shaking(): number {
    return this.stage === 'roll' ? clamp(this.view.since / this.long) : 0
  }

  pays(cost: number): void {
    this.paid = cost
  }

  hear(e: Events['crate']): void {
    this.stage = e.stage
    this.since = 0
    this.long = e.seconds ?? CRANE[e.stage === 'taken' || e.stage === 'sunk' ? 'down' : e.stage]
    if (e.stage === 'lift') this.begins()
    if (e.stage === 'roll') {
      this.bad = !e.weapon
      this.names(e.weapon ?? null)
    }
    if (e.stage === 'offer') {
      this.bad = false
      this.names(e.weapon ?? this.prize)
    }
    if (e.stage === 'move') this.leavesFor(e.at)
  }

  settle(p: Place): void {
    const { root } = this
    this.here = p
    root.position.copy(p.spot.position)
    root.rotation.y = p.spot.yaw + Math.PI
    root.updateMatrixWorld()
    for (const q of this.places) q.cover.visible = q !== p
  }

  refuses(): void {
    const { speed } = this
    if (this.stage !== 'idle' || this.was.way > 0 || this.next) return
    speed.tilt = clamp(speed.tilt + PUSHED, -PUSHED, PUSHED)
    speed.turn = clamp(speed.turn + PUSHED, -PUSHED, PUSHED)
  }

  reset(): void {
    const { speed } = this
    this.stage = 'idle'
    this.since = 0
    this.next = null
    this.prize = this.worth = null
    this.bad = this.netted = false
    copy(this.now, STILL)
    copy(this.was, STILL)
    speed.turn = speed.tilt = speed.push = speed.along = 0
    this.settle(this.places[0])
    this.tone.copy(GLOW.shut)
    this.toneWas.copy(this.tone)
  }

  keep(dt: number): void {
    this.before = this.since
    this.since += dt
    copy(this.was, this.now)
    this.toneWas.copy(this.tone)
  }

  look(time: number, part: number): void {
    const { now, was, view } = this
    for (let i = 0; i < MOVING.length; i++) view[MOVING[i]] = mix(was[MOVING[i]], now[MOVING[i]], part)
    view.part = part
    view.time = time
    view.since = this.since + (part - 1) / 60
    view.at = crateWay(view.way)
    view.x = view.way > 0 ? view.at.x : railX(view.drive, this.here.ends[0])
    this.hue.copy(this.toneWas).lerp(this.tone, part)
  }

  private begins(): void {
    this.prize = this.worth = null
    this.bad = this.netted = false
    if (!this.next) return
    this.settle(this.next)
    this.next = null
    this.now.drive = this.was.drive = 0
  }

  private names(id: WeaponId | null): void {
    this.prize = id
    this.worth = id && grade(this.ctx, id, this.paid)
  }

  private leavesFor(at: THREE.Vector3): void {
    const { here, places } = this
    let far = Infinity,
      to = places[(places.indexOf(here) + 1) % places.length]
    for (const p of places) {
      const d = p.spot.position.distanceToSquared(at)
      if (d < far && p !== here) {
        far = d
        to = p
      }
    }
    this.next = to === here ? null : to
    this.handed = false
    this.netted = this.bad && this.next !== null
  }
}
