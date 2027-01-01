import * as THREE from 'three'
import type { Ctx, Spot, WeaponId } from '../contract.ts'
import type { Bits } from './bits.ts'
import { clamp } from './build.ts'
import { Chain } from './crane/chain.ts'
import { Drowned } from './crane/drowned.ts'
import { Finds } from './crane/finds.ts'
import { glows } from './crane/glow.ts'
import { Lamp } from './crane/lamp.ts'
import { Light } from './crane/light.ts'
import { place, type Place } from './crane/place.ts'
import { boxSways, createDigits } from './crane/price.ts'
import { Pull, type Stage } from './crane/pull.ts'
import { Rays } from './crane/rays.ts'
import { Rig } from './crane/rig.ts'
import { Sea } from './crane/sea.ts'
import { Slings } from './crane/sling.ts'
import { drives, lends, rises, swings } from './crane/travel.ts'
import { Water } from './crane/water.ts'
import { CRANE, flap } from './crane/way.ts'
import type { Look } from './materials.ts'
import type { Loan, Station } from './place.ts'
import { netOf, weedOf, type Grade } from './salvage.ts'

export { CRANE, crateWay, flap, hookWay, knock } from './crane/way.ts'

export interface Crane extends Station {
  at: Spot
  readonly stage: Stage
  readonly crate: number
  readonly lid: number
  readonly shown: WeaponId | null
  readonly drowned: boolean
  readonly moving: boolean
  readonly grade: Grade | null
  readonly netted: boolean
  readonly lamp: number
  readonly glow: number
  readonly water: number
}

const UNLIT = new THREE.Color(0, 0, 0)

export function createCrane(ctx: Ctx, look: Look, bits: Bits, loan: Loan): Crane | null {
  if (!ctx.world.crates.length) return null
  const root = new THREE.Group(),
    places: Place[] = ctx.world.crates.map(s =>
      place(ctx, look, s, () => {
        pull.refuses()
      }),
    ),
    pull = new Pull(ctx, root, places)
  root.name = 'crane'
  const rig = new Rig(look, root),
    drowned = new Drowned(look, rig.load),
    holder = new THREE.Group(),
    weed = weedOf(look),
    net = netOf(look)
  rig.load.add(holder)
  holder.add(weed)
  root.add(net)
  const slings = new Slings(look, rig.load, holder),
    chain = new Chain(look, root),
    sea = new Sea(root),
    lamp = new Lamp(look, rig.machine),
    digits = createDigits(look, root),
    light = new Light(root, loan),
    rays = new Rays(root),
    finds = new Finds(ctx, holder, weed, slings, light.under),
    water = new Water(ctx, bits, pull, root),
    asks = () => ctx.rules.asks?.(pull.here.spot.id) ?? -1
  look.root.add(root)

  ctx.bus.on('buy', e => {
    if (e.kind === 'crate') pull.pays(e.cost)
  })
  ctx.bus.on('crate', e => {
    pull.hear(e)
    if (pull.prize && (e.stage === 'roll' || e.stage === 'offer')) finds.needs(pull.prize)
  })

  function prices(part: number): THREE.Color {
    const { here } = pull,
      pays = here.pays.light(part)
    for (const p of places) {
      p.box(p === here && !pull.next ? pays : UNLIT)
      boxSways(p.tag, p.rail, p.no, part)
    }
    digits.sway(here.rail, here.no, part)
    digits.light(pays)
    return pays
  }

  return {
    get at() {
      return (pull.next ?? pull.here).spot
    },
    get stage() {
      return pull.stage
    },
    get crate() {
      return pull.now.way
    },
    get lid() {
      return pull.now.open
    },
    get shown() {
      return pull.stage === 'offer' ? finds.shown : null
    },
    get drowned() {
      return drowned.shows
    },
    get moving() {
      return pull.next !== null
    },
    get grade() {
      return pull.stage === 'offer' ? pull.worth : null
    },
    get netted() {
      return net.visible
    },
    get lamp() {
      return pull.now.lamp
    },
    get glow() {
      return pull.now.glow
    },
    get water() {
      return rays.water
    },
    reset() {
      pull.reset()
      water.reset()
      finds.appear(null)
      drowned.reset()
      net.visible = false
      for (const p of places) {
        p.pays.reset()
        p.no.reset()
      }
      digits.ask(asks())
    },
    step(dt) {
      for (const p of places) {
        p.pays.step(dt)
        p.no.step(dt)
      }
      const cost = asks()
      if (pull.next || cost >= 0) digits.ask(pull.next ? -1 : cost)
      pull.keep(dt)
      lends(pull, loan.dim, dt)
      rises(pull, dt)
      water.knocks()
      drives(pull, dt)
      net.visible = pull.netted && pull.now.way <= CRANE.dip && pull.now.open === 0
      const x = swings(pull, ctx.now, dt)
      finds.step(pull, dt)
      drowned.step(pull)
      water.pours(dt)
      drowned.grabs(pull, dt)
      glows(pull, dt)
      water.drops(x, rig.load, net, dt)
    },
    frame(t) {
      pull.look(t, clamp(1 - (ctx.now - t) * 60))
      const { view } = pull
      rig.frame(pull, chain, net)
      finds.frame(pull)
      drowned.frame(pull)
      sea.frame(t, flap(view.way) > 0, water.stir, view.swell)
      const pays = prices(view.part)
      lamp.frame(pull, pays)
      light.frame(pull, pays, rig.load)
      rays.frame(pull, rig.load, holder, finds, water.wet)
    },
  }
}
