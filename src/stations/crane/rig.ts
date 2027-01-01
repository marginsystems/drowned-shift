import * as THREE from 'three'
import { jitter, mix, noise, smooth } from '../build.ts'
import type { Look } from '../materials.ts'
import { OVER } from '../salvage.ts'
import type { Chain } from './chain.ts'
import { crateBody, crateLid } from './crate.ts'
import { flaps, hoist, hook, JACK, jacks, spreader } from './hoist.ts'
import type { Pull } from './pull.ts'
import { CRANE, flap, hookWay, knock } from './way.ts'

const { crate, lever } = CRANE

const CHAIN = 0.05,
  LIFTED = 0.16

export class Rig {
  readonly machine: THREE.Object3D
  readonly load = new THREE.Group()
  private readonly hook: THREE.Object3D
  private readonly lid: THREE.Object3D
  private readonly flaps: THREE.Object3D[]
  private readonly jack: THREE.Object3D

  constructor(look: Look, root: THREE.Object3D) {
    this.machine = hoist(look)
    const body = crateBody(look)
    this.lid = crateLid(look)
    this.flaps = flaps(look)
    this.hook = hook(look)
    const bar = spreader(look)
    this.lid.position.set(0, crate.h, -crate.d / 2)
    bar.position.y = crate.h + CRANE.spread
    this.load.add(body, this.lid, bar)
    root.add(this.machine, this.hook, this.load, ...this.flaps)
    this.jack = jacks(look)
    this.jack.position.x = CRANE.cradle.x
    root.add(this.jack)
  }

  frame(p: Pull, chain: Chain, net: THREE.Object3D): void {
    const { view, here, stage, speed } = p,
      { time: t, x, way, swing, tilt } = view,
      top = here.rail - 0.68,
      rest = smooth(way, 0.93, 1),
      high = net.visible ? top - CRANE.carry : mix(CRANE.rest, top - 0.4, smooth(view.drive, 0, 0.12)),
      gives = stage === 'idle' && way === 0 && !p.next ? here.no.give(t) : 0,
      long = top - (hookWay(way, high) + gives * CHAIN),
      hx = x + Math.sin(swing) * long,
      hz = Math.sin(tilt) * long,
      hy = top - long * Math.cos(swing) * Math.cos(tilt),
      jolt = stage === 'roll' ? knock(view.since, p.long) * rest : 0
    this.machine.position.set(x, here.rail, 0)
    this.load.visible = way > CRANE.dip
    this.load.position.set(
      mix(hx, view.at.x, rest) + jolt * 0.006,
      hy - crate.h - CRANE.spread - 0.04,
      mix(hz, 0, rest),
    )
    this.load.rotation.set(-tilt * 1.2, jolt * 0.012, swing * 1.15 + jolt * 0.01)
    this.hook.position.set(hx, hy, hz)
    this.hook.rotation.set(-tilt, 0, swing)
    if (net.visible) {
      net.position.set(hx, hy - 0.035, hz)
      net.rotation.set(-tilt * 1.5, Math.sin(t * 0.9) * 0.5, swing * 1.6)
    }
    chain.hang(x, top, this.hook, CRANE.hook, long, speed.turn)
    this.opens(p, jolt)

    const seen = view.drive < 0.97
    this.machine.visible = chain.mesh.visible = this.hook.visible = seen
    if (!seen) net.visible = false
  }

  private opens({ view, here }: Pull, jolt: number): void {
    const { way, open, push } = view,
      hatch = flap(way),
      levered = smooth(open, 0, lever)
    this.flaps[0].rotation.z = hatch
    this.flaps[1].rotation.z = -hatch
    for (let i = 0; i < here.strips.length; i++)
      here.strips[i].rotation.z = jitter(i) * 0.03 + push * (0.8 + noise(i * 3) * 0.4)

    this.lid.rotation.x = -(LIFTED * levered + (OVER - LIFTED) * smooth(open, 0.4, 1)) - jolt * 0.045

    this.jack.position.y =
      -JACK.down * (1 - smooth(way, 0.94, 1) * (1 - smooth(open, 0.4, 0.75))) +
      Math.sin(LIFTED * levered) * crate.d * (open < 0.4 ? 1 : 0.9)
  }
}
