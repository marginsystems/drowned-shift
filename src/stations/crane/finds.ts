import type * as THREE from 'three'
import type { Ctx, WeaponId } from '../../contract.ts'
import { clamp, mix, smooth } from '../build.ts'
import { LEAN, parade, TEASE, type Grade } from '../salvage.ts'
import { hang, lightHung } from '../wall.ts'
import type { Pull } from './pull.ts'
import { sling, type Belts, type Slings } from './sling.ts'
import { CRANE } from './way.ts'

const { crate } = CRANE

const LONG = 0.92,
  LOOP = { x: 0.25, part: 0.3 }

interface Find {
  object: THREE.Object3D
  belts: Belts
  broad: number
}

export interface Under {
  at: THREE.Vector3
  glow: THREE.Vector4
}

export class Finds {
  face: WeaponId | null = null
  up = 0
  out = false
  private readonly ctx: Ctx
  private readonly holder: THREE.Object3D
  private readonly weed: THREE.Object3D
  private readonly slings: Slings
  private readonly under: Under
  private readonly all = new Map<WeaponId, Find>()
  private readonly order: WeaponId[] = []

  constructor(ctx: Ctx, holder: THREE.Object3D, weed: THREE.Object3D, slings: Slings, under: Under) {
    this.ctx = ctx
    this.holder = holder
    this.weed = weed
    this.slings = slings
    this.under = under
    for (const s of Object.values(ctx.weapons.stats)) if (s.crateOdds > 0) this.add(s.id)
  }

  get shown(): WeaponId | null {
    return this.face && this.all.has(this.face) ? this.face : null
  }

  get broad(): number {
    return this.face ? (this.all.get(this.face)?.broad ?? NaN) : 1
  }

  get belts(): Belts | undefined {
    return this.up > 0 && this.face ? this.all.get(this.face)?.belts : undefined
  }

  needs(id: WeaponId): void {
    if (this.all.has(id)) return
    const find = this.add(id)
    if (find) this.ctx.world.light(find.object)
  }

  appear(id: WeaponId | null): void {
    if (id === this.face) return
    this.face = id
    for (const [k, find] of this.all) find.object.visible = k === id
  }

  step(p: Pull, dt: number): void {
    const { now, tick, stage, prize } = p
    tick.last = tick.up && prize !== null && now.open > 0.5 && (stage === 'offer' || tick.passed >= TEASE.last)
    if (tick.last) this.appear(prize)
    else if (stage === 'roll' && !p.bad && now.open > 0.5) this.appear(this.teaser(tick.passed, prize))
    else this.appear(stage === 'offer' ? prize : null)
    now.rise = tick.last ? Math.min(1, now.rise + dt / 0.65) : 0
  }

  frame(p: Pull): void {
    const { view, stage, long, worth } = p,
      show = parade(p.shaking),
      hop = Math.sin(show.u * Math.PI)
    this.up = smooth(view.rise)
    this.out = this.up > 0 || hop > 0
    if (this.up > 0)
      this.offers(worth, view.time, stage === 'offer' ? clamp((view.since - long * 0.6) / (long * 0.4)) : 0)
    else {
      this.holder.position.set(0, mix(crate.h * 0.3, crate.h + 0.2, hop), 0.02)
      this.holder.rotation.set(
        LEAN,
        (show.i % 2 ? 0.45 : -0.45) * (1 - show.u * 1.6),
        (show.i % 2 ? 0.14 : -0.14) * hop,
      )
    }
    this.weed.visible = this.up > 0 && worth === 'poor' && this.face !== null
    this.slings.frame(this.belts, this.holder)
  }

  private offers(worth: Grade | null, t: number, left: number): void {
    const poor = worth === 'poor' ? 1 : 0,
      great = worth === 'great' ? 1 : 0,
      sway = Math.sin(t * (great ? 0.75 : 0.8)) * (great ? 0.42 : poor ? 0.12 : 0.34) * (1 - left)
    this.holder.position.set(
      0,
      mix(crate.h * 0.35, crate.h + (great ? 0.45 : poor ? 0.12 : 0.26), this.up) -
        left * (great ? 0.5 : 0.32) +
        Math.sin(t * 1.7) * 0.012,
      0.02,
    )
    this.holder.rotation.set(LEAN, mix(great ? -0.5 : 0, sway, this.up), poor * -0.3)
  }

  private teaser(passed: number, prize: WeaponId | null): WeaponId | null {
    const { i } = parade(passed),
      { order } = this,
      n = order.length
    if (i < 0 || n < 2) return null
    let at = (prize ? order.indexOf(prize) : -1) + (i + 1) * 2 + 1
    if (order[at % n] === prize) at++
    return order[at % n]
  }

  private add(id: WeaponId): Find | null {
    const hung = hang(this.ctx, id, LONG)
    if (!hung) return null
    const { object, w } = hung,
      x = Math.min(LOOP.x, w * LOOP.part)
    object.visible = false
    const find: Find = { object, belts: [sling(object, -x), sling(object, x)], broad: w }
    lightHung(object, this.under.at, this.under.glow)
    this.holder.add(object)
    this.all.set(id, find)
    this.order.push(id)
    return find
  }
}
