import * as THREE from 'three'
import { MAX_BOARDS, type Ctx, type WindowId } from '../../contract.ts'
import type { Bits } from '../bits.ts'
import { jitter, smooth } from '../build.ts'
import { facing } from '../place.ts'
import type { Palm } from './palm.ts'
import { At, BOARDS, held, HELD, keep, landed, letGo, nailedUp, type Plank } from './plank.ts'
import type { Window } from './window.ts'

export interface Work {
  point: THREE.Vector3
  hold: THREE.Vector3
  normal: THREE.Vector3
  p: number
}

const LINGER = 0.13

const v = new THREE.Vector3(),
  n = new THREE.Vector3(),
  f = new THREE.Vector3(),
  r = new THREE.Vector3()

export class Nailing {
  private readonly ctx: Ctx
  private readonly bits: Bits
  private readonly windows: ReadonlyMap<WindowId, Window>
  private readonly palm: Palm
  private readonly at: Work = {
    point: new THREE.Vector3(),
    hold: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    p: 0,
  }
  private plank: Plank | null = null
  private window: Window | null = null
  private linger = 0

  constructor(ctx: Ctx, bits: Bits, windows: ReadonlyMap<WindowId, Window>, palm: Palm) {
    this.ctx = ctx
    this.bits = bits
    this.windows = windows
    this.palm = palm
  }

  get work(): Work | null {
    return this.plank ? this.at : null
  }

  press(weight: number): void {
    const { plank, window, at } = this
    this.palm.bear(
      plank && window ? window.index * MAX_BOARDS + plank.i : -1,
      at.hold,
      plank ? smooth(weight, 0.8, 1) : 0,
    )
  }

  reset(): void {
    this.plank = this.window = null
    this.linger = 0
    this.palm.lift()
  }

  rests(dt: number): void {
    if (this.linger > 0 && (this.linger -= dt) <= 0 && this.plank?.state === At.On) this.plank = null
  }

  forget(k: Plank): void {
    if (this.plank === k) this.plank = null
  }

  lift(w: Window, k: Plank, auto: boolean, wait: number): void {
    if (k.state === At.Loose && k.body.inside && k.body.settle > 0) {
      k.from.copy(k.body.pos)
      k.fromQ.copy(k.body.q)
    } else {
      v.copy(this.ctx.player.position)
      w.root.worldToLocal(v)
      if (auto || v.distanceTo(k.home) > 4 || v.z < 0.3)
        v.set(k.home.x + jitter(k.i) * 0.5, k.home.y - 0.7, k.home.z + 1)
      else v.set(v.x + 0.35, v.y + 0.75, Math.max(v.z - 0.35, 0.35))
      k.from.copy(v)
      k.fromQ.setFromAxisAngle(n.set(0.3, 0.4, 1).normalize(), 1.1)
    }
    if (k.apart) {
      k.stubFrom.copy(k.stub.pos)
      k.stubQ.copy(k.stub.q)
    }
    k.state = At.Hands
    k.p = 0
    k.auto = auto
    k.wait = wait
    k.bend = 0
    k.struck = k.seat = 0
    k.gape = k.gapeV = k.hang = k.hangV = 0
    k.loosenedAt = MAX_BOARDS
    keep(k)
  }

  drop(k: Plank): void {
    this.forget(k)
    k.state = At.Loose
    letGo(k.body)
    if (k.apart) {
      k.left = 0
      letGo(k.stub)
      k.stub.vel.set(0, 0, 0.3)
      k.stub.spin.set(1, 0, 1)
    }
  }

  finish(w: Window, k: Plank): void {
    this.drive(w, k, 1)
    nailedUp(k)
    if (this.plank === k) this.linger = LINGER
  }

  byHand(w: Window, next: Plank | null): void {
    for (const k of w.planks)
      if (k.state === At.Hands && !k.auto && k !== next) {
        const far = k.p > 0.12
        this.drop(k)
        if (!far) k.state = At.Off
        k.body.vel.set(0, 0.2, 0.7)
        k.body.spin.set(0.8, 0.3, 1.2)
        k.live = true
      }
    if (!next) return
    if (next.state !== At.Hands || next.auto) this.lift(w, next, false, 0)
    if (this.linger <= 0 || this.plank === next || !this.plank) {
      this.plank = next
      this.window = w
      this.linger = 0
    }
    this.drive(w, next, Math.min(this.ctx.rules.progress, 0.999))
  }

  byItself(w: Window, dt: number): void {
    for (const k of w.planks)
      if (k.state === At.Hands && k.auto) {
        if (k.wait > 0) k.wait -= dt
        else {
          this.drive(w, k, Math.min(1, k.p + dt / BOARDS.auto))
          if (k.p >= 1) nailedUp(k)
        }
      }
  }

  boarding(w: Window): boolean {
    const p = this.ctx.rules.prompt
    return !!p && p.kind === 'board' && this.ctx.rules.progress > 0 && this.nearest(p.id) === w
  }

  place(): void {
    const { plank: k, window: w, at } = this
    if (!k || !w) return
    const [x, y] = k.nails[k.end > 0 ? 2 : 0],
      b = k.body
    at.p = k.p
    w.root.localToWorld(
      at.point
        .set(x, y, BOARDS.thick / 2 + 0.005 + held(k.seat) * HELD.nail)
        .applyQuaternion(b.q)
        .add(b.pos),
    )
    w.root.localToWorld(
      at.hold
        .set(-k.long * 0.16, k.high / 2, BOARDS.thick / 2)
        .applyQuaternion(b.q)
        .add(b.pos),
    )
    facing(w.spot.yaw, at.normal)
  }

  private drive(w: Window, k: Plank, p: number): void {
    const was = k.struck
    k.p = p
    k.struck = landed(p)
    if (k.struck <= was) return
    const { bits } = this,
      [x, y] = k.nails[k.end > 0 ? 2 : 0]
    w.root.localToWorld(r.set(x, y, BOARDS.thick).applyQuaternion(k.body.q).add(k.body.pos))
    facing(w.spot.yaw, f).multiplyScalar(0.9)
    f.y = 0.35
    bits.burst('chip', 3 + k.struck, r, f, 0.8, w.spot.position.y, 0.015)
    bits.burst('dust', 6 + 2 * k.struck, r, f.multiplyScalar(0.3), 0.3, w.spot.position.y, 0.05)

    if (k.struck > 1)
      for (const side of [-0.45, 0.45]) {
        w.root.localToWorld(
          r
            .set(side * k.long, -k.high / 2, 0)
            .applyQuaternion(k.body.q)
            .add(k.body.pos),
        )
        bits.burst('dust', 4, r, f.set(0, -0.1, 0), 0.25, w.spot.position.y, 0.08)
      }
  }

  private nearest(id: string): Window | null {
    const same = this.windows.get(id)
    if (same) return same
    let best: Window | null = null,
      far = 3.5
    for (const w of this.windows.values()) {
      if (id.endsWith(w.spot.id)) return w
      const d = w.near.distanceTo(this.ctx.player.position)
      if (d < far) {
        far = d
        best = w
      }
    }
    return best
  }
}
