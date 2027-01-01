import * as THREE from 'three'
import type { Ctx, Events } from '../../contract.ts'
import type { Blood } from '../blood.ts'
import type { Debris } from '../debris.ts'
import type { Soil } from '../soil.ts'
import type { Spatter } from '../spatter.ts'
import type { Bursts } from './bursts.ts'
import type { Chance } from './chance.ts'
import type { Drips } from './drips.ts'
import { G } from './grains.ts'
import type { Tempo } from './tempo.ts'

export const BIG = { head: 0.1, torn: 0.09, near: 2.5 }

const eye = new THREE.Vector3(),
  from = new THREE.Vector3(),
  up = new THREE.Vector3(0, 1, 0)

interface Kills {
  die(e: Events['zombie:die']): void
  beads(e: Events['moment']): void
}

interface Parts {
  blood: Blood
  debris: Debris
  soil: Soil
  spatter: Spatter
  chance: Chance
  bursts: Bursts
  drips: Drips
  tempo: Tempo
}

export function createKills(ctx: Ctx, { blood, debris, soil, spatter, chance, bursts, drips, tempo }: Parts): Kills {
  const { random, between, spread } = chance,
    { many, burst } = bursts

  function stopFor({ by, part, gibbed, point }: Events['zombie:die']) {
    if (by === 'gun' && part === 'head') return BIG.head
    const torn = by === 'blast' || (by === 'gun' && gibbed && point.distanceTo(ctx.player.eye(eye)) < BIG.near)
    return torn ? BIG.torn : 0
  }

  function gibs({ point, dir, part }: Events['zombie:die']) {
    for (let i = many(part === 'head' ? 6 : 11); i--;)
      debris.add(
        random() < 0.24 ? 'bone' : 'gib',
        point.x + spread(0.08),
        point.y + spread(0.08),
        point.z + spread(0.08),
        dir.x * between(1, 4) + spread(2.2),
        between(0.8, 4),
        dir.z * between(1, 4) + spread(2.2),
        spread(14),
        between(0.022, 0.06),
        between(9, 15),
        random,
      )
  }

  return {
    die(e) {
      tempo.kill(stopFor(e))
      if (e.by === 'gun') tempo.freeze(e.part === 'head' ? 0.05 : 0.034)
      else if (e.by === 'melee') tempo.freeze(0.06)
      else if (e.by === 'blast') tempo.freeze(0.045)
      if (ctx.settings.gore && e.gibbed) gibs(e)
      blood.die(e)
      if (e.point.distanceTo(ctx.player.position) >= 2.6) return
      drips.wet(0.35)
      if (ctx.settings.gore) {
        spatter.specks(many(7))
        soil.blood(e.gibbed || e.by === 'melee' ? 0.34 : 0.16)
      } else soil.splash(0.12)
    },
    beads({ at, dir = up }) {
      from.copy(at)
      from.y -= 0.25
      burst(26, G.strand, from, dir, 2.6, 1.5, 0.9, 0.22)
      burst(10, G.bead, from, dir, 2, 1.3, 1.1, 0.25)
    },
  }
}
