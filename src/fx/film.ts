import * as THREE from 'three'
import type { Ctx, Events, Fx } from '../contract.ts'
import { upright, type Loan } from './loan.ts'

const RAD = Math.PI / 180

export const FILM = {
  wait: 0.25,
  seconds: 2.4,
  brief: 1.4,
  ahead: 1.2,
  fly: 0.8,
  stand: 2.6,
  nearest: 4,
  high: 1.5,
  low: 0.8,
  fov: 46,
  turns: [36, 24, 12],
  calm: 0.5,
  places: 24,
  tight: 0.12,
  room: 0.3,
  margin: 10,
  rush: 0.14,
  focus: 0.85,
  lamp: { away: 1.5, aside: 35, high: 2, power: 3.6, off: 1.1 },
}

export const FILM_TIME = { hold: 1, early: 0.05 }

export const SEA = /slip|dock|sea/i

const steady = (zone: string | null) => zone === 'cold' || zone === 'boiler' || SEA.test(zone ?? '')

const smooth = (x: number) => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}

const bell = (x: number) => (x <= 0 || x >= 1 ? 0 : 4 * x * (1 - x))

const ROUND = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const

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

export function crossesCoat(a: THREE.Vector3, b: THREE.Vector3, margin: number): boolean {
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
  readonly rush: number
  readonly focus: number
  readonly distance: number
  land(e: Events['zombie:land']): void
  readonly dark: boolean
  readonly lamp: THREE.Vector3
  readonly glow: number
  ask(e: Events['moment']): boolean
  frame(dt: number, pressed: boolean): boolean
  stop(): boolean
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

  const flown = (t: number) => (calm < 1 ? 1 : smooth(t / FILM.fly))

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

    look.copy(hit).lerp(rest, calm < 1 ? 1 : smooth((t - 0.2) / 1.6))
  }
  const fov = (t: number) => upright(view + (FILM.fov - view) * flown(t), camera.aspect)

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
      if (ctx.world.zoneAt(at) === null) return false
      if (i < FILM.places) {
        place(((i + 1) / FILM.places) * long, round, next, side)
        if (!clear(at, next) || crossesCoat(at, next, FILM.tight)) return false
      }
      if (!clear(at, aim, 0.35) || crossesCoat(at, aim, 0)) return false
      const room = FILM.tight + (FILM.room - FILM.tight) * flown(t)
      for (const [dx, dy, dz] of ROUND) if (ctx.world.ray(at, side.set(dx, dy, dz), room)) return false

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
        const first = id % 2 ? 1 : -1,
          round = FILM.turns[tried >> 1] * calm * RAD * (tried % 2 ? -first : first)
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

      if (contact >= 0 && long === FILM.seconds) {
        const depth = -way.copy(landed).applyMatrix4(camera.matrixWorldInverse).z
        distance += THREE.MathUtils.clamp(depth - distance, -0.95, 1.4) * smooth((t - contact) / 0.32)
      }
    },
  }
  return film
}
