// What a body throws up when it comes down. The drowned are full of sea water, and the floors are wet: it flies out flat on all sides, a few
// drops of it high, with a thin veil over it, and leaves a wet place that grows.
import * as THREE from 'three'
import type { Ctx, Events } from '../contract.ts'
import { MARK, TILE } from './atlas.ts'
import type { Marks } from './marks.ts'
import { whole } from './pace.ts'
import { GRAIN, type Grain, type Particles } from './particles.ts'

/** For each step of the game, however many come down in it: drops and strands, marks and veils at most. still, soft, hard: metres a
 *  second up to which there is nothing, from which on there is a veil, and at which there is all of it. red: the part of the drops that is blood. */
export const SPLASH = { drops: 60, marks: 3, veils: 2, still: 0.5, soft: 1, hard: 4, red: 0.33 }
/** drops: from a soft fall to a hard one. strands: of water that is still in one piece. out: metres a second along the floor. around: how far from the middle they start. wet: size of what stays on the floor. */
const PARTS = {
  body: { drops: [14, 22], strands: 14, out: 3.4, around: 0.26, wet: 1.35 },
  hand: { drops: [4, 6], strands: 4, out: 1.9, around: 0.06, wet: 0.16 },
  knee: { drops: [4, 6], strands: 4, out: 2, around: 0.07, wet: 0 },
} as const
const WATER = { r: 2.6, g: 3.1, b: 3.4 },
  RED = { r: 0.5, g: 0.027, b: 0.02 },
  DAMP = { r: 0.46, g: 0.52, b: 0.51 }
const STRAND: Readonly<Grain> = {
  ...GRAIN,
  life: 0.3,
  size: 0.02,
  grow: 0.05,
  r: 2.3,
  g: 2.65,
  b: 2.8,
  a: 0.3,
  drag: 2.2,
  tile: TILE.streak,
}
const VEIL: Readonly<Grain> = {
  ...GRAIN,
  life: 0.55,
  size: 0.14,
  grow: 0.42,
  r: 2,
  g: 2.35,
  b: 2.55,
  a: 0.12,
  fall: 1.6,
  drag: 3.5,
  tile: TILE.puff,
  spin: 0.6,
  soft: 0.05,
}
const RING: Readonly<Grain> = {
  ...GRAIN,
  life: 1.4,
  size: 0.25,
  grow: 1.1,
  r: 1.936,
  g: 2.288,
  b: 2.464,
  a: 0.3,
  fall: 0,
  drag: 20,
  tile: TILE.ring,
  flat: 1,
  soft: 0.05,
}
const DUST: Readonly<Grain> = {
  ...GRAIN,
  life: 1.1,
  size: 0.12,
  grow: 0.5,
  r: 0.95,
  g: 0.92,
  b: 0.86,
  a: 0.2,
  fall: 0.25,
  drag: 5,
  tile: TILE.puff,
  spin: 0.6,
  soft: 0.05,
}
const FROST: Readonly<Grain> = { ...DUST, life: 1.4, r: 1.68, g: 1.92, b: 2.16, a: 0.24 }

/** Who was hit, by the last digits of the id. The ids count up, so a place is taken over by one that came this much later. */
const KNOWN = 1024

export interface Splash {
  /** This one was hit, so there is blood on it. */ hit(id: number): void
  land(e: Events['zombie:land']): void
  reset(): void
}
export function createSplash(ctx: Ctx, particles: Particles, marks: Marks, random: () => number): Splash {
  const at = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0),
    drop: Grain = { ...GRAIN },
    strand: Grain = { ...STRAND },
    known = new Int32Array(KNOWN).fill(-1)
  let step = -1,
    drops = 0,
    wet = 0,
    veils = 0
  const spread = (k: number) => (random() - 0.5) * 2 * k
  return {
    hit(id) {
      known[id % KNOWN] = id
    },
    land(e) {
      if (step !== ctx.now) {
        step = ctx.now
        drops = wet = veils = 0
      }
      if (e.speed <= SPLASH.still) return
      const { clamp } = THREE.MathUtils,
        hard = clamp((e.speed - SPLASH.soft) / (SPLASH.hard - SPLASH.soft), 0, 1),
        some = clamp((e.speed - SPLASH.still) / (SPLASH.soft - SPLASH.still), 0, 1)
      const p = PARTS[e.part],
        low = ctx.quality === 'low',
        pool = e.surface === 'water',
        gore = ctx.settings.gore && known[e.id % KNOWN] === e.id,
        body = e.part === 'body',
        floor = e.at.y + 0.01
      at.copy(e.at)
      let n = Math.min(whole((p.drops[0] + (p.drops[1] - p.drops[0]) * hard) * some, low), SPLASH.drops - drops)
      drops += n
      for (; n > 0; n--) {
        // Flat along the floor, and every fourth one up.
        const way = random() * Math.PI * 2,
          x = Math.cos(way),
          z = Math.sin(way),
          high = n % 4 === 0,
          k = (0.45 + 0.55 * hard) * (pool ? 1.25 : 1),
          out = p.out * k * (0.35 + 0.65 * random()) * (high ? 0.45 : 1),
          big = random() ** 3
        Object.assign(drop, gore && random() < SPLASH.red ? RED : WATER)
        drop.tile = drop.r === RED.r ? TILE.blood : TILE.drop
        drop.a = 0.95
        drop.life = 0.45 + 0.35 * random()
        drop.size = 0.009 + 0.017 * big
        drop.grow = drop.size * 0.6
        drop.drag = 1.6 - big
        drop.stretch = 0.03
        particles.add(
          at.x + x * p.around * (0.5 + random()),
          at.y + 0.03,
          at.z + z * p.around * (0.5 + random()),
          x * out,
          (high ? 2.1 : 0.85) * k * (0.5 + 0.5 * random()),
          z * out,
          drop,
          random() * Math.PI * 2,
          floor,
        )
      }
      n = Math.min(whole(p.strands * hard, low), SPLASH.drops - drops)
      drops += n
      for (; n > 0; n--) {
        const way = random() * Math.PI * 2,
          x = Math.cos(way),
          z = Math.sin(way),
          out = p.out * (0.6 + 0.4 * random()) * (0.55 + 0.45 * hard)
        strand.size = 0.006 + 0.016 * random() ** 2
        strand.grow = strand.size * 2.6
        strand.stretch = 0.018 + 0.05 * random()
        strand.a = STRAND.a * (0.5 + 0.7 * random())
        particles.add(
          at.x + x * p.around,
          at.y + 0.03,
          at.z + z * p.around,
          x * out,
          out * (0.12 + 0.4 * random()),
          z * out,
          strand,
          0,
          floor,
        )
      }
      if (body && hard > 0 && veils < SPLASH.veils) {
        veils++
        const thick = Math.min(1, hard * 3)
        for (let i = whole(3 * thick, low); i--;)
          particles.add(
            at.x + spread(0.25),
            at.y + 0.16,
            at.z + spread(0.25),
            spread(1.1),
            0.7 + 0.6 * hard,
            spread(1.1),
            VEIL,
            random() * Math.PI * 2,
          )
        const more = e.surface === 'ice' ? FROST : e.surface === 'wood' ? DUST : null
        if (more)
          for (let i = whole(4 * thick, low); i--;)
            particles.add(
              at.x + spread(0.3),
              at.y + 0.05,
              at.z + spread(0.3),
              spread(1.6),
              0.25,
              spread(1.6),
              more,
              random() * Math.PI * 2,
            )
      }
      if (pool) {
        if (body) particles.add(at.x, at.y + 0.015, at.z, 0, 0, 0, RING, 0)
      } else if (p.wet && wet < SPLASH.marks) {
        // A mark takes light away, so there is none on top of another, or the floor goes black where many fall.
        const size = p.wet * some * (0.8 + 0.2 * hard) * 0.5,
          tile = body ? MARK.puddle : MARK.smear
        if (!marks.covered(at, size, MARK.puddle) && (body || !marks.covered(at, size, tile))) {
          wet++
          marks.add(at, up, size, random() * Math.PI * 2, tile, DAMP.r, DAMP.g, DAMP.b, 0, body ? 1 : 0)
        }
      }
    },
    reset() {
      step = -1
      known.fill(-1)
    },
  }
}
