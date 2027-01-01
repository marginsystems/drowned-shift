// Where the camera goes when it leaves the player's eyes: for the last of a tide it flies along the way of the shot and then slowly
// round the one who falls. Only the picture is taken from there. The camera is put on its way for whoever draws, and taken back
// into the eyes for everybody else and for the steps of the game, which must not know of it.
import * as THREE from 'three'
import type { Ctx, Events, Fx } from '../contract.ts'
import { upright, type Loan } from './loan.ts'

const RAD = Math.PI / 180
/** Metres, seconds and degrees. A faster flight, a longer way round, or a place nearer to the body draws bright edges over the
 *  picture more than three times a second, which is the limit for flashes. Whoever changes one of them measures again, at every place:
 *  `node tools/flashes.ts --only last`. */
export const FILM = {
  /** Real seconds in the eyes first: the frozen frame, and time for the click too many that comes after a kill. */
  wait: 0.25,
  seconds: 2.4,
  /** Over sooner for one who falls out of a window: there is nobody left to look at. */
  brief: 1.4,
  /** It starts so far in front of the eyes, and flies for so long. */
  ahead: 1.2,
  fly: 0.8,
  /** How far from the body it stands, how near the body may be, and from what height to what height it sinks. */
  stand: 2.6,
  nearest: 4,
  high: 1.5,
  low: 0.8,
  fov: 46,
  /** Ways that are tried, one in each picture. */
  turns: [36, 24, 12],
  /** Where the storm comes in, the sky, the sea and the wet boards lie over each other in stripes. A view that flies or sinks there makes each
   *  point go through all of them. So there it cuts straight to the body, stays as high as it is, and goes only so much of the way round. */
  calm: 0.5,
  /** So many places of a way are looked at, with so much room round each: little where it leaves the eyes, which may be close to a wall, and all of it round the body. */
  places: 24,
  tight: 0.12,
  room: 0.3,
  /** The place of the player stays so far outside the picture: there is no body to be seen. */
  margin: 10,
  /** How far the flight smears the picture at its fastest, and how dark the sides get. */
  rush: 0.14,
  focus: 0.85,
  /** The lamp of the shot, as on a film set: behind the body as the camera sees it in the end, a little to one side, so high and so strong, and so far from every wall, where it would burn a white spot. */
  lamp: { away: 1.5, aside: 35, high: 2, power: 3.6, off: 1.1 },
}
/** Slow motion that goes with it: `hold` real seconds after the kill it begins to get faster, and it is over `early` before the shot ends. */
export const FILM_TIME = { hold: 1, early: 0.05 }

/** Places that the storm lights. */
export const SEA = /slip|dock|sea/i
// A fast change of height or field of view also sweeps the white tiles
// of the cold store and the bright ribs of the boilers across the lens.
const steady = (zone: string | null) => zone === 'cold' || zone === 'boiler' || SEA.test(zone ?? '')

const smooth = (x: number) => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}
/** The speed of what goes the way of `smooth`, 1 at its fastest. */
const bell = (x: number) => (x <= 0 || x >= 1 ? 0 : 4 * x * (1 - x))
const ROUND = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const

// The five oilskins in tools/world/shift.py are soft scenery. Shots can
// pass through, but a camera cannot. Bounds from cannery.bin, including
// the hanging hems at full gust. Leave space for the lens between samples.
const coats = [
  [-9.4, 1.22, -8.62, -8.39, 2.73, -8.02],
  [-8.42, 1.57, -8.61, -7.5, 2.73, -7.95],
  [-6.47, 1.22, -8.55, -5.72, 2.73, -7.98],
  [-5.79, 1.3, -8.55, -4.97, 2.73, -7.95],
  [-4.05, 1.34, -8.57, -3.14, 2.73, -7.97],
].map(b => new THREE.Box3(new THREE.Vector3().fromArray(b), new THREE.Vector3().fromArray(b, 3)))
const path = new THREE.Ray(),
  box = new THREE.Box3(),
  entry = new THREE.Vector3()
export function crossesCoat(a: THREE.Vector3, b: THREE.Vector3, margin: number) {
  path.origin.copy(a)
  path.direction.subVectors(b, a).normalize()
  const lengthSq = a.distanceToSquared(b)
  for (const coat of coats) {
    box.copy(coat).expandByScalar(margin)
    if (
      box.containsPoint(a) ||
      (lengthSq > 0 && path.intersectBox(box, entry) && a.distanceToSquared(entry) <= lengthSq)
    )
      return true
  }
  return false
}

export interface Film {
  readonly shot: Fx['shot']
  /** How much of the picture's half the camera flies through while a shutter would be open. */
  readonly rush: number
  /** 0..1: how far the picture has given itself to the one who falls. */
  readonly focus: number
  /** Metres along the optical axis, only while the camera is borrowed. */
  readonly distance: number
  land(e: Events['zombie:land']): void
  /** Whether it is played in a dark room, and not where the storm comes in. */
  readonly dark: boolean
  /** Where the lamp of the shot hangs, and how strong it is now. */
  readonly lamp: THREE.Vector3
  readonly glow: number
  /** The last of a tide is down. True when a way is looked for, which is not yet a shot. */
  ask(e: Events['moment']): boolean
  /** Before anybody has a frame, in real seconds. pressed: somebody pressed something since the last picture. True in the picture in which a shot begins. */
  frame(dt: number, pressed: boolean): boolean
  /** Back into the eyes, now. True when there was a shot. */
  stop(): boolean
  /** The camera to its place in the shot. */
  put(): void
}
export function createFilm(ctx: Ctx, loan: Loan): Film {
  const shot = { kind: 'last', seconds: FILM.seconds, k: 0 },
    camera = ctx.camera
  const from = new THREE.Vector3(),
    hit = new THREE.Vector3(),
    foot = new THREE.Vector3(),
    rest = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0),
    down = new THREE.Vector3(0, -1, 0)
  const at = new THREE.Vector3(),
    next = new THREE.Vector3(),
    aim = new THREE.Vector3(),
    way = new THREE.Vector3(),
    side = new THREE.Vector3()
  const lamp = new THREE.Vector3()
  const landed = new THREE.Vector3()
  let distance = 0,
    contact = -1
  let id = -1,
    since = -1,
    tried = 0,
    found = 0,
    on = false,
    calm = 1,
    long: number = FILM.seconds,
    start = 0,
    view = 78,
    base = 0

  /** How much of the flight is behind it. */
  const flown = (t: number) => (calm < 1 ? 1 : smooth(t / FILM.fly))
  /** Where the camera is `t` seconds into the shot when it goes `round` so far, in radians, and what it looks at. */
  function place(t: number, round: number, p: THREE.Vector3, look: THREE.Vector3) {
    const a =
        start +
        (round * smooth((t - 0.1) / (FILM.seconds + 0.6))) / smooth((FILM.seconds - 0.1) / (FILM.seconds + 0.6)),
      s = flown(t)
    p.set(
      foot.x + Math.sin(a) * FILM.stand,
      base + FILM.high + (calm < 1 ? 0 : (FILM.low - FILM.high) * smooth(t / FILM.seconds)),
      foot.z + Math.cos(a) * FILM.stand,
    )
    p.lerpVectors(from, p, s)
    // From where the round went in to the middle of the body on the floor.
    look.copy(hit).lerp(rest, calm < 1 ? 1 : smooth((t - 0.2) / 1.6))
  }
  const fov = (t: number) => upright(view + (FILM.fov - view) * flown(t), camera.aspect)
  /** The way to a point is free, but for the last bit in front of it. */
  function clear(o: THREE.Vector3, to: THREE.Vector3, less = 0) {
    way.subVectors(to, o)
    const far = way.length() - less
    return far <= 1e-3 || !ctx.world.ray(o, way.normalize(), far)
  }
  function free(round: number) {
    const { x, y, z } = ctx.player.position
    for (let i = 0; i <= FILM.places; i++) {
      const t = (i / FILM.places) * long
      place(t, round, at, aim)
      if (ctx.world.zoneAt(at) === null) return false // not out of a window: the boards in it are in no ray
      if (i < FILM.places) {
        place(((i + 1) / FILM.places) * long, round, next, side)
        if (!clear(at, next) || crossesCoat(at, next, FILM.tight)) return false
      }
      if (!clear(at, aim, 0.35) || crossesCoat(at, aim, 0)) return false
      const room = FILM.tight + (FILM.room - FILM.tight) * flown(t)
      for (const [dx, dy, dz] of ROUND) if (ctx.world.ray(at, side.set(dx, dy, dz), room)) return false
      // Nobody stands where the player stands.
      const half = Math.tan((fov(t) * RAD) / 2),
        wide = Math.atan(half * Math.max(1, camera.aspect)) + FILM.margin * RAD
      aim.sub(at).normalize()
      side.set(x - at.x, y + 1 - at.y, z - at.z).normalize()
      if (aim.dot(side) > Math.cos(wide)) return false
    }
    return true
  }
  const film: Film = {
    get shot() {
      return on ? shot : null
    },
    get rush() {
      return on && calm === 1 ? FILM.rush * bell((shot.k * long) / FILM.fly) : 0
    },
    get focus() {
      return on ? FILM.focus * (calm < 1 ? 1 : smooth((shot.k * long) / 0.3)) : 0
    },
    get distance() {
      return on ? distance : 0
    },
    land(e) {
      if (since < 0 || e.id !== id || e.part !== 'body' || contact >= 0) return
      landed.copy(e.at)
      landed.y += 0.18
      contact = on ? shot.k * long : 0
    },
    get dark() {
      return calm === 1
    },
    lamp,
    get glow() {
      return on ? FILM.lamp.power * smooth((shot.k * long - 0.15) / 0.6) : 0
    },
    ask(e) {
      if (e.kind !== 'last' || !e.safe || !ctx.settings.cinematic) return false
      ctx.player.eye(at)
      foot.copy(e.at)
      id = e.id ?? -1
      let there = false
      for (const z of ctx.zombies.list)
        if (z.id === id) {
          foot.copy(z.position)
          there = true
          break
        }
      if (!there) foot.y -= ctx.world.ray(e.at, down, 3)?.distance ?? 1.4
      const far = Math.hypot(foot.x - at.x, foot.z - at.z)
      if (far < FILM.nearest) return false
      hit.copy(e.at)
      base = Math.min(foot.y, e.at.y)
      view = camera.fov
      from.copy(hit).sub(at).normalize().multiplyScalar(FILM.ahead).add(at)
      start = Math.atan2(at.x - foot.x, at.z - foot.z)
      // Who hangs in a window does not come down on this side of the wall: then it goes on looking at the window.
      rest.set(foot.x, base + 0.45, foot.z)
      at.set(foot.x + Math.sin(start) * FILM.stand, base + 1.1, foot.z + Math.cos(start) * FILM.stand)
      long = FILM.seconds
      if (!clear(at, rest, 0.1)) {
        rest.copy(hit).y -= 0.25
        long = FILM.brief
      }
      calm = steady(ctx.world.zoneAt(e.at)) || steady(ctx.world.zoneAt(ctx.player.position)) ? FILM.calm : 1
      since = tried = found = distance = 0
      contact = -1
      return true
    },
    frame(dt, pressed) {
      if (since < 0) return false
      since += dt
      if (on) {
        shot.k = Math.min(1, shot.k + dt / long)
        if (pressed || shot.k >= 1 || !ctx.settings.cinematic) film.stop()
        return false
      }
      if (!found && tried < FILM.turns.length * 2) {
        // one way in a picture, or this one would be late
        const first = id % 2 ? 1 : -1,
          round = FILM.turns[tried >> 1]! * calm * RAD * (tried % 2 ? -first : first)
        tried++
        if (free(round)) found = round
      }
      if (since < FILM.wait) return false
      if (!found) {
        if (tried >= FILM.turns.length * 2) since = -1
        return false
      }
      on = true
      shot.k = 0
      shot.seconds = long
      // First up and then out, each as far as the way is free: it must not hang behind a wall.
      const l = FILM.lamp,
        a = start + found + Math.PI + Math.sign(found) * l.aside * RAD
      const high = foot.y + l.high - rest.y,
        roof = ctx.world.ray(rest, up, high + 0.2)
      lamp.copy(rest).y += roof ? Math.max(0, roof.distance - 0.2) : high
      const wall = ctx.world.ray(lamp, side.set(Math.sin(a), 0, Math.cos(a)), l.away + 0.2)
      lamp.addScaledVector(side, wall ? Math.max(0, wall.distance - 0.2) : l.away)
      for (const [dx, dy, dz] of ROUND)
        if (!dy) {
          const near = ctx.world.ray(lamp, side.set(dx, 0, dz), l.off)
          if (near) lamp.addScaledVector(side, near.distance - l.off)
        }
      return true
    },
    stop() {
      const was = on
      on = false
      since = -1
      return was
    },
    put() {
      if (!on || !loan.take()) return
      const t = shot.k * long
      place(t, found, at, aim)
      loan.aim(at, aim, fov(t))
      loan.done()
      distance = at.distanceTo(aim)
      // A body can slide away from the hit. Pull the lens to the actual
      // landing without steering the camera off the path we checked.
      if (contact >= 0 && long === FILM.seconds) {
        const depth = -way.copy(landed).applyMatrix4(camera.matrixWorldInverse).z
        distance += THREE.MathUtils.clamp(depth - distance, -0.95, 1.4) * smooth((t - contact) / 0.32)
      }
    },
  }
  return film
}
