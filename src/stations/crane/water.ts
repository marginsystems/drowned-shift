import * as THREE from 'three'
import type { Ctx } from '../../contract.ts'
import type { Bit, Bits } from '../bits.ts'
import { clamp, jitter, noise } from '../build.ts'
import { FULL, NET, parade, TEASE } from '../salvage.ts'
import type { Pull } from './pull.ts'
import { crateWay, CRANE, towards } from './way.ts'

const v = new THREE.Vector3(),
  w = new THREE.Vector3(),
  DOWN = new THREE.Vector3(0, -0.4, 0)

const { hatch, cradle, crate } = CRANE,
  RIM = cradle.y + crate.h

export class Water {
  stir = 0
  wet = 0
  private drip = 0
  private grit = 0
  private readonly ctx: Ctx
  private readonly bits: Bits
  private readonly pull: Pull
  private readonly root: THREE.Object3D

  constructor(ctx: Ctx, bits: Bits, pull: Pull, root: THREE.Object3D) {
    this.ctx = ctx
    this.bits = bits
    this.pull = pull
    this.root = root
  }

  reset(): void {
    this.stir = this.wet = 0
  }

  knocks(): void {
    const { tick, before, since, long } = this.pull
    if (!tick.teased || !tick.rests) return
    for (let i = 0; i < TEASE.knocks.length; i++)
      if (before < TEASE.knocks[i] * long && since >= TEASE.knocks[i] * long) {
        this.shed('grit', 7, cradle.x + (i - 1) * 0.3, RIM, crate.d / 2, 0.5, 0.5, 0.12)
        this.shed('drop', 4, cradle.x, cradle.y + crate.h * 0.6, crate.d / 2 + 0.03, 0.2, 0.7, 0.2)
      }
  }

  pours(dt: number): void {
    const { now, was, tick, stage, bad, worth, before, long } = this.pull,
      { last, passed, rests } = tick,
      spill = was.open < 0.5 && now.open >= 0.5 ? 1 : bad && passed >= 0.52 && before / long < 0.52 ? 0.8 : 0
    if (spill) {
      now.gush = spill
      this.shed('drop', 26, cradle.x, 0.05, crate.d / 2 + 0.24, 1.3, 0.9, 0.34)
      this.shed('drop', 12, cradle.x, RIM, crate.d / 2, 0.9, 0.7, 0.3)
    } else now.gush = Math.max(0, now.gush - dt / 1.2)
    const { i: turned } = parade(stage === 'roll' && !bad ? passed : 0),
      fresh = last ? was.rise === 0 : turned >= 0 && parade(clamp(before / long)).i !== turned
    now.run = fresh ? 1 : Math.max(0, now.run - dt / (last ? 4.5 : 1.2))
    if (fresh && now.open > 0.5)
      this.shed('drop', last ? 16 : 7, cradle.x, cradle.y + crate.h * FULL, 0, 1.5, 0.6, 0.25)
    now.mist = towards(
      now.mist,
      rests && now.open > 0.45 ? (bad ? 1 : last ? (worth === 'great' ? 0.45 : 0.2) : 0.2) : 0,
      dt / 1.1,
    )
  }

  drops(x: number, load: THREE.Object3D, net: THREE.Object3D, dt: number): void {
    const { ctx, pull } = this,
      { now, was, here } = pull,
      out = crateWay(now.way).y,
      wetWas = this.wet
    this.wet = now.way > 0 && out > -0.4 ? Math.max(this.wet, 1) : net.visible ? 1 : this.wet
    this.wet = Math.max(0, this.wet - dt * (now.way === 0 ? 1 : 0.16))
    if (now.way > CRANE.dip * 0.6 && now.way < 0.55 && now.way !== was.way) this.stir = 1
    else this.stir *= Math.exp(-0.9 * dt)
    this.drip += dt * this.wet * 26
    while (this.drip > 1) {
      this.drip--
      if (now.way > 0 && out > 0) {
        load.localToWorld(v.set(jitter(ctx.now * 91) * crate.w * 0.5, 0, jitter(ctx.now * 57) * crate.d * 0.5))
        this.bits.burst('drop', 1, v, DOWN, 0.1, here.spot.position.y, 0.02)
      } else if (net.visible) this.shed('drop', 2, x, net.position.y - NET.long * 0.9, 0, -0.3, 0.12, 0.16)
    }
    if ((pull.stage === 'lift' && now.way < 0.8) || (now.drive > 0 && now.drive < 1)) this.rusts(dt)
    if (was.way < CRANE.dip * 0.7 && now.way >= CRANE.dip * 0.7) this.shed('drop', 7, hatch.x, 0.05, 0, 1.3, 0.5, 0.08)
    if (wetWas < 0.5 && this.wet > 0.5) this.shed('drop', 24, hatch.x, 0.05, 0, 1.6, 0.8, 0.4)

    if (pull.worth === 'great' && was.rise < 0.1 && now.rise >= 0.1)
      this.shed('drop', 26, cradle.x, RIM, 0, 2.6, 0.7, 0.3)
  }

  private rusts(dt: number): void {
    const { here } = this.pull,
      [from, to] = here.ends
    this.grit += dt * 22
    while (this.grit > 1) {
      this.grit--
      const hanger = Math.floor((noise(this.ctx.now * 37) * (to - from)) / 1.6)
      this.shed('grit', 1, from + 0.5 + hanger * 1.6, here.rail + 0.02, 0, -0.1, 0.12, 0.07)
    }
  }

  private shed(kind: Bit, n: number, x: number, y: number, z: number, up: number, spread: number, area: number): void {
    this.root.localToWorld(v.set(x, y, z))
    this.bits.burst(kind, n, v, w.set(0, up, 0), spread, this.pull.here.spot.position.y, area)
  }
}
