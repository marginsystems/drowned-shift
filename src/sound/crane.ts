import * as THREE from 'three'
import type { Ctx, Events, WeaponId } from '../contract.ts'
import { put, type PlayAt, type Strip } from './mixer.ts'

export const OPENING = {
  knocks: [0.07, 0.15, 0.23],
  over: 0.3,
  first: 0.42,
  last: 0.86,
  many: 5,
  slower: 1.28,
  sits: 0.46,
} as const

export const WAY = {
  rail: 3.35,
  wait: -0.86,
  cradle: 0.78,
  most: 5.5,
  beyond: 0.7,
  haul: 0.3,
  leave: 0.55,
  enter: 0.35,
} as const

export type Worth = 'great' | 'good' | 'poor' | 'drowned'

export interface Beat {
  at: number
  name: string
  more: number
  rate: number
}

export function opening(worth: Worth): Beat[] {
  const { knocks, over, first, last, many, slower, sits } = OPENING,
    beats: Beat[] = [{ at: 0, name: 'crane.jack', more: 0, rate: 1 }]
  knocks.forEach((at, i) => beats.push({ at, name: 'crane.knock', more: 3 * i - 5, rate: 1.04 - 0.05 * i }))
  beats.push({ at: over, name: 'crane.lid', more: 0, rate: 1 })
  if (worth === 'drowned') {
    beats.push({ at: sits, name: 'crane.sits', more: 0, rate: 1 })
    return beats
  }
  for (
    let i = 0, at = first, d = ((last - first) * (slower - 1)) / (slower ** many - 1);
    i < many;
    i++, at += d, d *= slower
  )
    beats.push({ at, name: 'crane.find', more: i * 0.7 - 1.4, rate: 0.9 + 0.055 * i })
  beats.push({ at: last, name: `crane.${worth}`, more: 0, rate: 1 })
  return beats
}

export class Crane {
  private beats: Beat[] = []
  private next = 0
  private since = 0
  private long = 1
  private paid = 0
  private strip: Strip | null = null
  private leg = 0
  private reach = 0
  private yaw = 0
  private readonly here = new THREE.Vector3()
  private readonly to = new THREE.Vector3()
  private readonly spot = new THREE.Vector3()
  private readonly way = new THREE.Vector3()
  private readonly ctx: Ctx
  private readonly there: PlayAt
  private readonly stop: (s: Strip | null, over: number) => void

  constructor(ctx: Ctx, there: PlayAt, stop: (s: Strip | null, over: number) => void) {
    this.ctx = ctx
    this.there = there
    this.stop = stop
  }

  reset(): void {
    this.beats = []
    this.next = this.leg = this.paid = 0
    this.hush(0.2)
  }

  pay(cost: number): void {
    this.paid = cost
  }

  worth(id?: WeaponId): Worth {
    return !id
      ? 'drowned'
      : !this.ctx.world.wallWeapons?.some(w => w.weapon === id)
        ? 'great'
        : (this.ctx.weapons.stats[id]?.cost ?? 0) < this.paid
          ? 'poor'
          : 'good'
  }

  event(e: Events['crate']): void {
    this.hush(0.3)
    this.beats = []
    this.next = this.leg = this.since = 0
    if (e.stage === 'move') {
      this.to.copy(e.at)
      this.long = e.seconds ?? 4
      this.leg = 1
      this.face(this.here)
      this.strip = this.there('crane.hoist', this.at(WAY.wait, WAY.rail), 2, 0.8)
      return
    }
    this.here.copy(e.at)
    this.face(e.at)
    const crate = this.at(WAY.cradle, 0.9)
    if (e.stage === 'lift') {
      this.long = Math.max(0.5, (e.seconds ?? 2.4) - 0.3)
      this.strip = this.there('crane.hoist', e.at)
      this.there('crane.lift', e.at, 0, 1, 0.4)
      return
    }
    if (e.stage === 'roll') {
      this.long = e.seconds ?? 3.2
      this.beats = opening(this.worth(e.weapon))
      return
    }
    if (e.stage === 'taken') this.there('unhook', crate)

    if (e.stage === 'sunk') {
      if (e.weapon) this.there('swash', e.at, 8, 0.85)
      else this.there('crane.sunk', e.at)
    }
    if (e.stage !== 'offer') this.there('crane.knock', crate, 1, 0.86, 0.36)
  }

  step(dt: number): void {
    if (!this.strip && !this.leg && this.next >= this.beats.length) return
    this.since += dt
    while (this.next < this.beats.length && this.since >= this.beats[this.next].at * this.long - 1e-6) {
      const b = this.beats[this.next++]
      this.there(b.name, this.at(WAY.cradle, 0.9), b.more, b.rate)
    }
    if (this.leg) this.roll()
    else if (this.strip && this.since >= this.long) this.hush(0.5)
  }

  private roll() {
    const run = Math.max(this.long, 2),
      up = this.long * WAY.haul,
      off = up + run * WAY.leave,
      end = off + run * WAY.enter,
      t = this.since
    if (this.leg === 1 && t >= up) {
      this.leg = 2
      this.hush(0.25)
      this.strip = this.there('crane.rail', this.at(WAY.wait, WAY.rail))
    }
    if (this.leg === 2 && t >= off) {
      this.leg = 3
      this.hush(0.15)
      this.here.copy(this.to)
      this.face(this.here)
      this.strip = this.there('crane.rail', this.at(-this.reach, WAY.rail), 0, 1.06)
    }
    if (this.leg === 3 && t >= end) {
      this.leg = 0
      this.hush(0.4)
      return
    }
    if (this.leg < 2 || !this.strip?.pan) return
    const k = this.leg === 2 ? (t - up) / (off - up) : 1 - (t - off) / (end - off),
      p = this.at(WAY.wait + (-this.reach - WAY.wait) * Math.max(0, k) ** 1.5, WAY.rail)
    put(this.strip.pan, p.x, p.y, p.z)
  }

  private hush(over: number) {
    this.stop(this.strip, over)
    this.strip = null
  }

  private face(p: THREE.Vector3) {
    let best = 1
    this.yaw = 0
    for (const s of this.ctx.world.crates ?? []) {
      const d = s.position.distanceToSquared(p)
      if (d < best) {
        best = d
        this.yaw = s.yaw
      }
    }
    const from = this.at(0, WAY.rail - 0.15),
      a = this.yaw + Math.PI
    this.way.set(-Math.cos(a), 0, Math.sin(a))
    this.reach = (this.ctx.world.ray(from, this.way, WAY.most)?.distance ?? WAY.most) + WAY.beyond
  }

  private at(x: number, y: number) {
    const a = this.yaw + Math.PI
    return this.spot.set(this.here.x + x * Math.cos(a), this.here.y + y, this.here.z - x * Math.sin(a))
  }
}
