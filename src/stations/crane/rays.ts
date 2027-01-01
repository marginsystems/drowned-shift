import * as THREE from 'three'
import { smooth } from '../build.ts'
import { BEAM, createBeams, type Beams } from '../salvage.ts'
import type { Finds } from './finds.ts'
import type { Pull } from './pull.ts'
import { CRANE } from './way.ts'

const SEA = new THREE.Color(0xa9cfd2),
  WATERS = [BEAM.pool, BEAM.lid, BEAM.gush, BEAM.run, BEAM.drip, BEAM.mist] as const

export class Rays {
  private readonly beams: Beams

  constructor(root: THREE.Object3D) {
    const { crate, hatch, rail } = CRANE,
      beams = createBeams(crate, hatch, rail)
    root.add(beams.mesh)
    beams.tint(BEAM.lamp).set(0xffa348)
    beams.tint(BEAM.sea).set(0x2f9c8c)
    beams.tint(BEAM.seep).set(0xffbd74)
    beams.at(BEAM.sea).set(hatch.x, 0.03, 0)
    this.beams = beams
  }

  get water(): number {
    let n = 0
    for (const b of WATERS) n += this.beams.power[b]
    return n
  }

  frame(p: Pull, load: THREE.Object3D, holder: THREE.Object3D, finds: Finds, wet: number): void {
    const { beams } = this,
      { power } = beams,
      { view, hue, here } = p,
      { open, glow } = view
    power[BEAM.lamp] = 0.19 * view.steady * view.lamp * (view.drive < 0.97 ? 1 : 0)
    beams.at(BEAM.lamp).set(view.x - 0.44, here.rail - 0.42, 0)
    power[BEAM.seep] = 1.5 * glow * smooth(open, 0.02, 0.25) * (1 - smooth(open, 0.4, 0.75))
    beams.at(BEAM.seep).copy(load.position)
    beams.at(BEAM.shaft).copy(load.position)
    power[BEAM.shaft] = 0.12 * view.shaft
    beams.tint(BEAM.shaft).copy(hue)

    for (const b of WATERS) beams.at(b).copy(load.position)
    beams.at(BEAM.run).add(holder.position)
    const { belts } = finds
    if (belts) beams.at(BEAM.run).y += Math.min(belts[0].y - belts[0].h, belts[1].y - belts[1].h)
    beams.turn = holder.rotation.y
    beams.broad = finds.broad
    power[BEAM.pool] = 0.85 * (open > 0.05 ? glow : 0)
    beams.tint(BEAM.pool).copy(hue)
    power[BEAM.lid] = (p.worth === 'great' && finds.up > 0 ? 0.28 : 0.4) * glow * smooth(open, 0.8, 1)
    beams.tint(BEAM.lid).copy(hue)
    power[BEAM.gush] = 0.5 * view.gush * view.gush * (0.15 + glow)
    beams.tint(BEAM.gush).copy(hue).lerp(SEA, 0.35)
    power[BEAM.run] = finds.out && finds.face ? 0.75 * smooth(view.run) * (0.1 + glow) : 0
    beams.tint(BEAM.run).copy(hue).lerp(SEA, 0.25)
    power[BEAM.drip] = view.at.y > -0.5 && view.way > 0 ? 0.13 * smooth(wet) : 0
    beams.tint(BEAM.drip).copy(SEA)
    power[BEAM.mist] = 0.2 * view.mist * (0.2 + glow)
    beams.tint(BEAM.mist).copy(hue).lerp(SEA, 0.3)
    power[BEAM.sea] = 0.07 * view.swell
    beams.frame(view.time)
  }
}
