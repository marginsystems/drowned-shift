import * as THREE from 'three'
import { clamp, Kit, smooth } from '../build.ts'
import type { Piece } from '../batch.ts'
import { CLAW } from '../hands.ts'
import type { Look } from '../materials.ts'
import { sitUp, TEASE } from '../salvage.ts'
import type { Pull } from './pull.ts'
import { CRANE, towards } from './way.ts'

const { crate } = CRANE

export class Drowned {
  private readonly look: Look
  private readonly one: THREE.Object3D
  private readonly hand = new THREE.Object3D()
  private readonly fist: Piece | null

  constructor(look: Look, load: THREE.Object3D) {
    const k = new Kit(),
      body = look.shapes.get('drowned')
    this.look = look
    if (body) k.add('plain', body)
    this.one = k.mesh(look, 'drowned')
    sitUp(this.one, crate.h, 0)
    this.one.visible = false
    load.add(this.one)

    const fingers = (['reach', 'claw'] as const)
      .map(n => look.shapes.get(n))
      .filter(g => !!g)
      .map(g => new Kit().add('plain', g, { scale: [-CLAW.size, CLAW.size, CLAW.size] }).geometry())
    this.hand.name = 'crate-hand'
    this.hand.visible = false
    load.add(this.hand)
    this.fist = fingers.length === 2 ? look.solid.add(this.hand, ...fingers) : null
  }

  get shows(): boolean {
    return this.one.visible
  }

  reset(): void {
    this.one.visible = false
  }

  step({ now, bad, stage }: Pull): void {
    this.one.visible =
      (bad && now.open > 0.45 && (stage === 'roll' || stage === 'sunk' || stage === 'move')) ||
      (this.one.visible && now.open > 0.12 && now.way === 1)
  }

  grabs({ now, bad, tick }: Pull, dt: number): void {
    const holds = bad && tick.rests && now.open > 0.45 && tick.passed > TEASE.hand
    now.grab = towards(now.grab, holds ? 1 : 0, dt / (holds ? 0.4 : 0.16))
  }

  frame({ view, stage, long }: Pull): void {
    const { hand, one } = this,
      { time: t, open } = view
    this.reaches(view.grab)
    hand.visible = view.grab > 0
    if (!one.visible) return
    sitUp(
      one,
      crate.h,
      stage === 'roll' ? clamp((view.since / long - TEASE.sits) / 0.46) * smooth(open, 0.5, 1) : smooth(open, 0.6, 1),
    )
    one.rotation.x += Math.sin(t * 23) * 0.012 * smooth(open, 0.8, 1)
  }

  private reaches(reach: number): void {
    if (reach <= 0) return
    const hid = 1 - smooth(reach)
    this.hand.position.set(
      -0.29 - 0.03 * hid,
      crate.h + CLAW.over * Math.sin(Math.PI * Math.min(1, hid * 1.35)) - CLAW.below * hid * hid,
      crate.d / 2 - 0.011 - 0.2 * hid,
    )
    this.hand.rotation.set(0, 0, 0.12)
    if (this.fist) this.look.solid.turn(this.fist, reach > CLAW.shut ? 1 : 0)
  }
}
