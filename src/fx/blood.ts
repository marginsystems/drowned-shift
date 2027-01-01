// What comes out of a body that is hit: dark blood with sea water in it, thrown along the way of the shot. Many small drops that are
// fast and soon stopped by the air, and a few heavy ones that fly on, fall, and leave a mark where they land.
import * as THREE from 'three'
import type { Ctx, Events } from '../contract.ts'
import { MARK, TILE } from './atlas.ts'
import type { Marks } from './marks.ts'
import { whole } from './pace.ts'
import { GRAIN, type Grain, type Particles } from './particles.ts'

/** For each step of the game, however many bodies are hit in it: how many clouds of mist, drops and marks of heavy drops there are at most. A dozen
 *  clouds on one spot fill up to a flat red disc. near: metres up to which a shotgun tears a body open. shell: how far from the middle of a shell its pellets still draw blood. */
export const SPILL = { mist: 5, drops: 110, marks: 9, near: 2.6, shell: 0.17 }
/** How it is thrown when one body is hit, which is once for all pellets of a shot. fast: m/s. wide: how far off the way of the shot, 1 is 45
 *  degrees. lift: m/s up. water: the part of it that is sea water. heavy: drops that leave a mark, when it kills. */
interface Way {
  drops: number
  mist: number
  fast: number
  wide: number
  lift: number
  water: number
  heavy: number
}
export const WAYS = {
  head: { drops: 46, mist: 3, fast: 7, wide: 0.3, lift: 1.5, water: 0.2, heavy: 3 },
  body: { drops: 32, mist: 2, fast: 5, wide: 0.36, lift: 0.4, water: 0.45, heavy: 3 },
  near: { drops: 60, mist: 3, fast: 7.5, wide: 0.62, lift: 0.9, water: 0.3, heavy: 6 },
  /** Back out of the hole, on the side that one sees: slower, and in a wide fan. */
  back: { drops: 18, mist: 1, fast: 3.4, wide: 0.75, lift: 0.7, water: 0.3, heavy: 0 },
  /** Off a chain, ten times a second: up, and back over the bar to the open side, where one sees it. More of it, or thicker mist, is more than three red flashes in a second. */
  chain: { drops: 30, mist: 1, fast: 4.6, wide: 0.55, lift: 2, water: 0, heavy: 5 },
} satisfies Record<string, Way>

const WATER = { r: 1.3, g: 1.55, b: 1.5 },
  RED = { r: 0.6, g: 0.03, b: 0.022 }
/** What a mark does to the light of the floor or the wall. */
const STAIN = { r: 0.3, g: 0.045, b: 0.036 },
  DAMP = { r: 0.6, g: 0.66, b: 0.6 }
const MIST: Readonly<Grain> = {
  ...GRAIN,
  life: 0.39,
  size: 0.07,
  grow: 0.29,
  ...RED,
  a: 0.75,
  fall: 1.5,
  drag: 7,
  tile: TILE.mist,
  spin: 1.2,
  soft: 0.02,
}
const VEIL: Readonly<Grain> = { ...MIST, r: 0.36, g: 0.02, b: 0.015, a: 0.42 } // off a chain
const CLOT: Readonly<Grain> = {
  ...GRAIN,
  life: 0.8,
  size: 0.026,
  grow: 0.018,
  r: 0.2,
  g: 0.022,
  b: 0.018,
  drag: 0.6,
  tile: TILE.clot,
  spin: 8,
}
/** Up to here (s) a heavy drop is followed to where it lands. */
const LONGEST = 1.3

export interface Blood {
  hit(e: Events['zombie:hit']): void
  die(e: Events['zombie:die']): void
  reset(): void
}
export function createBlood(ctx: Ctx, particles: Particles, marks: Marks, random: () => number): Blood {
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    v = new THREE.Vector3(),
    eye = new THREE.Vector3(),
    fan = new THREE.Vector3(),
    drop: Grain = { ...GRAIN }
  let step = -1,
    mist = 0,
    drops = 0,
    landed = 0
  const spread = (k: number) => (random() - 0.5) * 2 * k
  const begin = () => {
    if (step !== ctx.now) {
      step = ctx.now
      mist = drops = landed = 0
    }
  }
  const kind = (part: string, weapon: string, at: THREE.Vector3): Way =>
    weapon === 'saw'
      ? WAYS.chain
      : weapon === 'pump' && at.distanceTo(ctx.player.eye(eye)) < SPILL.near
        ? WAYS.near
        : part === 'head'
          ? WAYS.head
          : WAYS.body
  /** A blade cuts close to the eye and often, and a big drop of water is a hollow ring there. So it throws none, or fine ones where no blood is to be seen. */
  const cuts = (weapon: string) => weapon === 'saw' || weapon === 'machete' || weapon === 'cleaver'
  /** One drop. heavy: 0 a speck of the spray .. 1 a drop that flies on. torn: a strand that is still being pulled out. */
  function fling(at: THREE.Vector3, d: THREE.Vector3, way: Way, heavy: number, water: boolean, k = 1, torn = false) {
    const speed = way.fast * k * (0.4 + 0.6 * random()) * (1.15 - 0.25 * heavy),
      tint = water ? WATER : RED
    // Close together in the middle, and a few far out.
    const wide = way.wide * (0.25 + 1.1 * random() * random()) * 1.5
    v.set(
      (d.x + spread(wide)) * speed,
      (d.y + spread(wide)) * speed + way.lift * random(),
      (d.z + spread(wide)) * speed,
    )
    drop.life = 0.6 + 0.4 * heavy + 0.2 * random()
    drop.size = 0.005 + 0.022 * heavy
    drop.grow = drop.size * 0.7
    drop.drag = 4.2 - 3.6 * heavy
    drop.r = tint.r
    drop.g = tint.g
    drop.b = tint.b
    drop.a = water ? 0.6 : 0.96
    drop.tile = water ? TILE.drop : TILE.blood
    drop.stretch = 0.03 - 0.01 * heavy
    if (way === WAYS.back) drop.life *= 0.5 // it falls in front of the one who shoots, and a fast gun must not fill the pool with it
    if (torn) {
      drop.life *= 0.6
      drop.size = 0.006 + 0.006 * random()
      drop.grow = drop.size * 0.3
      drop.stretch = 0.04 + 0.05 * random()
    }
    if (way === WAYS.back) {
      drop.size *= 0.7
      drop.grow *= 0.7
    } // close to the eye, and in front of what one shoots at
    const y = ctx.player.position.y
    particles.add(at.x, at.y, at.z, v.x, v.y, v.z, drop, random() * Math.PI * 2, at.y > y - 0.05 ? y + 0.01 : -1e3)
  }
  /** Where a drop begins. A shell opens a body over a hand's breadth or two, so there each comes out of another place, dealt like the seeds of a sunflower. No dice. */
  function hole(at: THREE.Vector3, d: THREE.Vector3, weapon: string, i: number) {
    if (weapon !== 'pump') return at
    const r = SPILL.shell * Math.sqrt((i * 0.618) % 1),
      t = i * 2.4,
      l = Math.hypot(d.x, d.z) || 1
    return a.set(at.x - (d.z / l) * Math.cos(t) * r, at.y + Math.sin(t) * r * 1.3, at.z + (d.x / l) * Math.cos(t) * r)
  }
  /** Follows a drop of speed v, thrown just now, in three straight pieces to what it meets, and lets the mark appear when it is there. */
  function land(at: THREE.Vector3, gore: boolean) {
    const k = drop.drag,
      g = drop.fall / k,
      low = Math.min(ctx.player.position.y, at.y) - 0.4
    const where = (t: number, out: THREE.Vector3) => {
      const e = (1 - Math.exp(-k * t)) / k
      return out.set(at.x + v.x * e, at.y + (v.y + g) * e - g * t, at.z + v.z * e)
    }
    let end = 0.1
    while (end < LONGEST && where(end, b).y > low) end += 0.05
    for (let i = 0; i < 3; i++) {
      where((end * i) / 3, a)
      where((end * (i + 1)) / 3, b)
      c.copy(b).sub(a)
      const far = c.length()
      if (far < 1e-3) return
      const hit = ctx.world.ray(a, c.divideScalar(far), far)
      if (!hit) continue
      if (hit.surface === 'water') return
      const wall = Math.abs(hit.normal.y) < 0.4,
        tile = wall && random() < 0.35 ? MARK.run : MARK.blood + Math.floor(random() * 4),
        t = gore ? STAIN : DAMP
      marks.add(
        hit.point,
        hit.normal,
        0.05 + 0.1 * random(),
        tile === MARK.run ? 0 : random() * Math.PI * 2,
        tile,
        t.r,
        t.g,
        t.b,
        gore ? 0 : 25,
        0.12,
        (end * (i + hit.distance / far)) / 3,
      )
      return
    }
  }
  /** What flies out of the back of a body lands on whatever is behind it. */
  function stain(from: THREE.Vector3, way: THREE.Vector3, reach: number, size: number, gore: boolean) {
    const hit = ctx.world.ray(from, way, reach)
    if (!hit || hit.surface === 'water') return
    const t = gore ? STAIN : DAMP,
      tile = Math.abs(hit.normal.y) < 0.4 && random() < 0.3 ? MARK.run : MARK.blood + Math.floor(random() * 4)
    marks.add(
      hit.point,
      hit.normal,
      size * (1 - 0.5 * (hit.distance / reach)),
      tile === MARK.run ? 0 : random() * Math.PI * 2,
      tile,
      t.r,
      t.g,
      t.b,
      gore ? 0 : 25,
      0.25,
      0,
    )
  }
  return {
    hit(e) {
      begin()
      const gore = ctx.settings.gore,
        low = ctx.quality === 'low',
        way = kind(e.part, e.weapon, e.point),
        chain = way === WAYS.chain,
        blade = cuts(e.weapon),
        fine = blade && !gore ? 0.15 : 1,
        d = chain ? fan.set(-e.dir.x * 0.6, 0.85, -e.dir.z * 0.6) : e.dir
      // The one that kills throws twice as much, and a gun that fires fast leaves room for the rest in the pool.
      let n = Math.min(whole(e.lethal ? way.drops : way.drops / 2, low), SPILL.drops - drops)
      drops += n
      // Few are heavy: the fourth power leaves one in six above a half.
      for (; n > 0; n--) {
        const water = blade ? !gore && random() < 0.5 : random() < way.water
        if (gore || water)
          fling(hole(e.point, e.dir, e.weapon, n), d, way, random() ** (chain ? 2 : 4) * fine, water, 1, n % 6 === 0)
      }
      if (gore)
        for (let i = whole(e.lethal || chain ? way.mist : 2, low); i-- && mist < SPILL.mist; mist++)
          particles.add(
            e.point.x,
            e.point.y,
            e.point.z,
            d.x * 1.8 + spread(0.4),
            d.y * 1.8 + spread(0.4),
            d.z * 1.8 + spread(0.4),
            chain ? VEIL : MIST,
            random() * Math.PI * 2,
          )
      // They are full of water, and some of it comes back at the one who shoots.
      n = chain ? 0 : Math.min(whole(gore ? WAYS.back.drops : 9, low), SPILL.drops - drops)
      drops += n
      c.copy(e.dir).negate()
      if (gore && !chain && mist < SPILL.mist) {
        mist++
        particles.add(
          e.point.x + c.x * 0.06,
          e.point.y + c.y * 0.06,
          e.point.z + c.z * 0.06,
          c.x * 1.1 + spread(0.3),
          0.3 + spread(0.3),
          c.z * 1.1 + spread(0.3),
          MIST,
          random() * Math.PI * 2,
        )
      }
      while (n-- > 0)
        fling(
          hole(e.point, e.dir, e.weapon, n),
          c,
          WAYS.back,
          random() ** 2 * 0.55 * fine,
          !gore || (!blade && random() < WAYS.back.water),
          1,
          n % 4 === 0,
        )
      if (e.lethal || random() < (chain ? 0.2 : 0.45)) {
        c.copy(e.dir)
        c.x += spread(0.25)
        c.y += spread(0.2) - 0.1
        c.z += spread(0.25)
        stain(e.point, c.normalize(), 3.2, e.lethal ? 0.5 : 0.28, gore)
      }
    },
    die(e) {
      begin()
      const gore = ctx.settings.gore,
        low = ctx.quality === 'low',
        way = kind(e.part, e.weapon, e.point)
      for (let i = whole(e.gibbed ? way.heavy + 2 : way.heavy, low); i-- && landed < SPILL.marks; landed++) {
        fling(e.point, e.dir, way, (0.75 + 0.25 * random()) * (cuts(e.weapon) && !gore ? 0.15 : 1), !gore, 0.9)
        land(e.point, gore)
      }
      if (gore && e.gibbed) {
        for (let i = whole(9, low); i--;)
          particles.add(
            e.point.x,
            e.point.y,
            e.point.z,
            e.dir.x * way.fast * 0.5 * random() + spread(1.5),
            e.dir.y * 2 + spread(1.5) + 1.6,
            e.dir.z * way.fast * 0.5 * random() + spread(1.5),
            CLOT,
            random() * Math.PI * 2,
            ctx.player.position.y + 0.01,
          )
        for (let i = 2; i--;)
          stain(
            e.point,
            c.set(e.dir.x + spread(1), spread(0.9) - 0.3, e.dir.z + spread(1)).normalize(),
            3,
            0.35 + 0.35 * random(),
            true,
          )
      }
      // The floor under it, a little later than the hit: it grows while the body falls.
      stain(e.point, c.set(spread(0.25), -1, spread(0.25)).normalize(), 3, gore ? 0.75 : 0.9, gore)
    },
    reset() {
      step = -1
    },
  }
}
