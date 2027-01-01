import * as THREE from 'three'
import { mix, smooth } from '../build.ts'
import type { Loan } from '../place.ts'
import { FULL } from '../salvage.ts'
import type { Under } from './finds.ts'
import { beat } from './lamp.ts'
import type { Pull } from './pull.ts'
import { CRANE } from './way.ts'

const WARM = new THREE.Color(0xff9a3c)

const { crate } = CRANE

export class Light {
  readonly under: Under = { at: new THREE.Vector3(), glow: new THREE.Vector4() }
  private readonly light = new THREE.PointLight(0xffb060, 0, 7, 1.8)
  private readonly root: THREE.Object3D
  private readonly loan: Loan

  constructor(root: THREE.Object3D, loan: Loan) {
    this.root = root
    this.loan = loan
    this.light.name = 'crane:light'
    root.add(this.light)
  }

  frame(p: Pull, pays: THREE.Color, load: THREE.Object3D): void {
    const { view, hue } = p,
      { at, glow } = this.under
    if (view.glow > 0) this.fromTheCrate(p)
    else this.fromTheLamp(p, pays)
    at.copy(load.position)
    at.y += crate.h * FULL
    at.z += 0.06
    this.root.localToWorld(at)
    glow.set(hue.r, hue.g, hue.b, 0.1 * view.glow)
    this.lends(view.lent)
  }

  private fromTheCrate({ view, hue, bad }: Pull): void {
    const { light } = this,
      over = smooth(view.open, 0.4, 0.9)
    light.position.set(
      view.at.x + 0.16 * over,
      view.at.y + mix(crate.h * 0.7, crate.h + (bad ? 0.12 : 0.62), over),
      mix(0, bad ? 0.5 : 0.62, over),
    )
    light.color.copy(hue)
    light.intensity = (bad ? mix(4.6, 3.2, over) : 4.6) * view.glow
  }

  private fromTheLamp(p: Pull, pays: THREE.Color): void {
    const { light } = this,
      { view, here } = p
    light.position.set(view.x - 0.44, here.rail - 0.6, 0.1)
    light.color.set(0xff6a20).lerp(WARM, Math.max(view.steady, pays.g))
    light.intensity = (3.2 * beat(p, pays) + view.steady) * view.lamp * (view.drive < 0.97 ? 1 : 0)
  }

  private lends(gone: number): void {
    const { light, loan, root } = this
    if (gone > 0.5) {
      root.worldToLocal(light.position.copy(loan.at))
      light.color.copy(loan.color)
      light.intensity = loan.power * smooth(gone, 0.5, 1)
    } else light.intensity *= 1 - smooth(gone, 0, 0.5)
  }
}
