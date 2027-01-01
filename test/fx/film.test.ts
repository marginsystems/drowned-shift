import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx, Hit } from '../../src/contract.ts'
import { createFilm, crossesCoat, FILM } from '../../src/fx/film.ts'
import { createLoan } from '../../src/fx/loan.ts'

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  DT = 1 / 60
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  new THREE.Box3(at(x0, y0, z0), at(x1, y1, z1))
/** The player stands in the middle and has shot somebody 7 m ahead of them, on a wide floor. */
function set(
  walls: THREE.Box3[] = [],
  { body = at(0, 0, -7), aspect = 16 / 9, id = 4, eye = at(0, 1.65, 0), inside = 40, zone = 'packing' } = {},
) {
  const camera = new THREE.PerspectiveCamera(78, aspect, 0.03, 200),
    solid = [box(-50, -1, -50, 50, 0, 50), ...walls],
    ray = new THREE.Ray(),
    p = at(0, 0, 0)
  let rays = 0
  camera.rotation.order = 'YXZ'
  camera.position.copy(eye)
  camera.updateMatrixWorld()
  const world = {
    ray(o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null {
      rays++
      ray.set(o, d)
      for (const b of solid)
        if (b.containsPoint(o) || (ray.intersectBox(b, p) && p.distanceTo(o) <= max))
          return { distance: p.distanceTo(o) } as Hit
      return null
    },
    zoneAt: (o: THREE.Vector3) => (o.x > inside ? null : zone),
  }
  const ctx = {
    camera,
    world,
    settings: { cinematic: true },
    player: { position: at(eye.x, eye.y - 1.65, eye.z), eye: (o: THREE.Vector3) => o.copy(eye) },
    zombies: { list: [{ id, position: body }] },
  }
  const loan = createLoan(camera),
    film = createFilm(ctx as unknown as Ctx, loan),
    moment = { kind: 'last', at: at(body.x, body.y + 1.5, body.z), id, safe: true } as const
  /** Goes on so long, and says where the camera was in each picture of the shot. */
  const go = (seconds: number, press = -1) => {
    const out: { p: THREE.Vector3; look: THREE.Vector3; fov: number; k: number }[] = []
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      rays = 0
      film.frame(DT, i === press)
      expect(rays).toBeLessThanOrEqual(210)
      if (film.shot) {
        film.put()
        out.push({
          p: camera.position.clone(),
          look: camera.getWorldDirection(at(0, 0, 0)),
          fov: camera.fov,
          k: film.shot.k,
        })
        loan.back()
      }
    }
    return out
  }
  return { film, loan, ctx, camera, moment, go }
}
const flat = (v: THREE.Vector3) => Math.hypot(v.x, v.z)

describe('the shot of the last of a tide', () => {
  it('pulls the lens to the landing once without moving the camera or following other falls', () => {
    const a = set(),
      b = set()
    expect(a.film.distance).toBe(0)
    const land = { id: 4, at: at(0, 0, -8.5), speed: 3, part: 'body', surface: 'concrete' } as const
    a.film.land(land)
    for (const s of [a, b]) {
      s.film.ask(s.moment)
      s.go(1.2)
    }
    a.film.land({ ...land, id: 5 })
    a.film.land({ ...land, part: 'knee' })
    a.go(0.1)
    b.go(0.1)
    expect(a.film.distance).toBeCloseTo(b.film.distance)
    a.film.land(land)
    land.at.set(0, 0, -5)
    a.film.land(land)
    expect(a.go(0.16)).toEqual(b.go(0.16))
    const half = a.film.distance - b.film.distance
    expect(half).toBeGreaterThan(0.3)
    expect(half).toBeLessThan(0.9)
    expect(a.go(0.3)).toEqual(b.go(0.3))
    expect(a.film.distance - b.film.distance).toBeGreaterThan(1)
    a.film.stop()
    expect(a.film.distance).toBe(0)
    a.film.ask(a.moment)
    a.go(1.2)
    expect(a.film.distance).toBeLessThan(3)
  })
  it('keeps the lens out of the hanging oilskins without blocking the clear aisle', () => {
    // Reported path through the right-hand coat in the packing hall (#614).
    expect(crossesCoat(at(-3.39, 1.57, -8.49), at(-3.6, 1.55, -7.94), 0)).toBe(true)
    for (const x of [-8.9, -7.95, -6.1, -5.35, -3.7]) {
      expect(crossesCoat(at(x, 2, -9), at(x, 2, -7), 0)).toBe(true)
      expect(crossesCoat(at(x, 2, -9), at(x, 2, -8.8), FILM.tight)).toBe(false)
      expect(crossesCoat(at(x, 1, -9), at(x, 1, -7), FILM.tight)).toBe(false)
    }
    const s = set([], { eye: at(-3.7, 1.7, -11), body: at(-3.7, 0, -4) })
    s.film.ask({ ...s.moment, at: at(-3.7, 1.65, -4) })
    expect(s.go(4)).toEqual([])
  })
  it('stays in the eyes first, flies up to the body, goes round it and ends', () => {
    const s = set()
    expect(s.film.ask(s.moment)).toBe(true)
    expect(s.go(FILM.wait - 2 * DT)).toEqual([])
    const way = s.go(4)
    expect(way.length * DT).toBeGreaterThan(FILM.seconds - 0.05)
    expect(way.length * DT).toBeLessThan(2.5)
    expect(s.film.shot).toBeNull()
    // It begins on the way of the round, and nowhere does it leap.
    expect(way[0]!.p.distanceTo(at(0, 1.65, -FILM.ahead))).toBeLessThan(0.1)
    expect(way[0]!.look.z).toBeLessThan(-0.99)
    for (let i = 1; i < way.length; i++) expect(way[i]!.p.distanceTo(way[i - 1]!.p), `${i}`).toBeLessThan(0.2)
    const there = way.filter(w => w.k * FILM.seconds > FILM.fly).map(w => at(0, 0, 0).subVectors(w.p, at(0, 0, -7)))
    for (const v of there) expect(flat(v)).toBeCloseTo(FILM.stand, 1)
    const round = (there[0]!.setY(0).angleTo(there.at(-1)!.setY(0)) * 180) / Math.PI
    expect(round).toBeGreaterThan(25)
    expect(round).toBeLessThan(37)
    expect(way.at(-1)!.p.y).toBeCloseTo(FILM.low, 1)
    expect(way.at(-1)!.fov).toBeCloseTo(FILM.fov)
    expect(way.at(-1)!.look.y).toBeLessThan(-0.1)
    expect(way.at(-1)!.k).toBeLessThan(1)
  })
  it('leaves the camera as the player had it, picture by picture', () => {
    const s = set()
    s.camera.rotation.set(-0.2, 0.7, 0.03)
    s.camera.updateMatrixWorld()
    const was = s.camera.matrixWorld.toArray(),
      fov = s.camera.fov,
      lens = s.camera.projectionMatrix.toArray()
    s.film.ask(s.moment)
    s.go(0.8)
    expect(s.film.shot).not.toBeNull()
    s.film.put()
    s.film.put()
    expect(s.camera.position.distanceTo(at(0, 1.65, 0))).toBeGreaterThan(1)
    s.loan.back()
    s.loan.back()
    s.camera.matrixWorld.toArray().forEach((v, i) => expect(v).toBeCloseTo(was[i]!, 12))
    expect(s.camera.fov).toBe(fov)
    expect(s.camera.projectionMatrix.toArray()).toEqual(lens)
    s.film.stop()
    s.film.put()
    expect(s.camera.position.toArray()).toEqual([0, 1.65, 0])
  })
  it('stays in the eyes when somebody may come, when it is turned off, for other moments and for a body close by', () => {
    const no = (change: object, more: Parameters<typeof set>[1] = {}, cinematic = true) => {
      const s = set([], more)
      s.ctx.settings.cinematic = cinematic
      expect(s.film.ask({ ...s.moment, ...change })).toBe(false)
      expect(s.go(3)).toEqual([])
    }
    no({ safe: false })
    no({}, {}, false)
    no({}, { body: at(0, 0, -3.8) })
    for (const kind of ['combo', 'multi', 'close'] as const) no({ kind })
  })
  it('ends at once with a press, but not with the click too many right after the kill', () => {
    const s = set()
    s.film.ask(s.moment)
    expect(s.go(0.2, 5)).toEqual([])
    const way = s.go(3, 40)
    expect(way.length).toBeGreaterThan(30)
    expect(way.length).toBeLessThan(41)
    expect(s.film.shot).toBeNull()
    const other = set()
    other.film.ask(other.moment)
    other.go(1)
    other.ctx.settings.cinematic = false
    expect(other.go(1)).toEqual([])
    const stopped = set()
    stopped.film.ask(stopped.moment)
    expect(stopped.film.stop()).toBe(false)
    expect(stopped.go(3)).toEqual([])
  })
  it('goes round the other side, or less far, when something is in the way, and never through it', () => {
    const side = (walls: THREE.Box3[], id = 4) => {
      const s = set(walls, { id })
      s.film.ask(s.moment)
      const way = s.go(4)
      for (const w of way) for (const b of walls) expect(b.distanceToPoint(w.p)).toBeGreaterThan(0.1)
      return way.length ? (Math.atan2(way.at(-1)!.p.x, way.at(-1)!.p.z + 7) * 180) / Math.PI : 0
    }
    const free = side([]),
      other = side([], 5)
    expect(Math.abs(free)).toBeGreaterThan(34)
    expect(other).toBeCloseTo(-free)
    const right = box(1.2, 0, -9, 1.6, 4, -4),
      left = box(-1.6, 0, -9, -1.2, 4, -4)
    expect(side([right])).toBeLessThan(-34)
    expect(side([left])).toBeGreaterThan(34)
    const near = [box(0.95, 0, -9, 1.6, 4, -4), box(-1.6, 0, -9, -0.95, 4, -4)],
      both = side(near)
    expect(Math.abs(both)).toBeGreaterThan(8)
    expect(Math.abs(both)).toBeLessThan(13)
    expect(side([box(-0.1, 0, -4, 0.1, 4, -3.8)])).toBe(0) // a post on the way there
    expect(side([box(-9, 1.7, -20, 9, 2, 20)])).toBe(0) // a ceiling too low to stand under
    // Behind a wall as high as its chest it falls out of sight, and the shot is over sooner.
    const low = set([box(-9, 0, -6.4, 9, 1.2, -6.2)])
    low.film.ask(low.moment)
    expect(low.go(4).length * DT).toBeLessThan(FILM.brief + 0.05)
  })
  it('lights the one who falls from behind, off the walls and not through them', () => {
    const dark = set()
    expect(dark.film.glow).toBe(0)
    for (const walls of [[], [box(0.9, 0, -20, 1.6, 4, 0)], [box(-1.6, 0, -20, -0.9, 4, 0)]])
      for (const id of [4, 5]) {
        const s = set(walls, { id })
        s.film.ask(s.moment)
        const way = s.go(1.6),
          l = s.film.lamp
        expect(s.film.glow).toBeCloseTo(FILM.lamp.power)
        expect(way.length).toBeGreaterThan(0)
        expect(l.y).toBeCloseTo(FILM.lamp.high)
        expect(l.z).toBeLessThan(-7)
        expect(l.distanceTo(at(0, 0, -7))).toBeLessThan(3)
        for (const w of walls) {
          expect(w.distanceToPoint(l)).toBeGreaterThan(FILM.lamp.off - 0.05)
          expect(Math.sign(l.x - w.min.x)).toBe(Math.sign(-w.min.x))
        }
        s.film.stop()
        expect(s.film.glow).toBe(0)
      }
  })
  it.each(['slip', 'cold', 'boiler'])('cuts to a steady orbit past bright high-contrast scenery in %s', zone => {
    const s = set([], { zone }),
      body = at(0, 0, -7)
    s.film.ask(s.moment)
    expect(s.go(FILM.wait - 2 * DT)).toEqual([])
    expect(s.film.dark).toBe(false)
    const way = s.go(4)
    expect(way.length * DT).toBeGreaterThan(FILM.seconds - 0.05)
    for (const w of way) {
      expect(flat(at(0, 0, 0).subVectors(w.p, body))).toBeCloseTo(FILM.stand)
      expect(w.p.y).toBeCloseTo(FILM.high)
      expect(w.look.y).toBeCloseTo(way[0]!.look.y)
      expect(w.fov).toBeCloseTo(FILM.fov)
    }
    expect(Math.abs(Math.atan2(way[0]!.p.x, way[0]!.p.z + 7))).toBeLessThan(0.02) // from the same side as the eyes
    const round = (way[0]!.p.clone().sub(body).setY(0).angleTo(way.at(-1)!.p.clone().sub(body).setY(0)) * 180) / Math.PI
    expect(round).toBeGreaterThan(10)
    expect(round).toBeLessThan(FILM.turns[0]! * FILM.calm + 0.5)
    const other = set([], { zone })
    other.film.ask(other.moment)
    other.go(0.4)
    expect(other.film.shot).not.toBeNull()
    expect(other.film.rush).toBe(0)
    expect(other.film.focus).toBe(FILM.focus)
  })
  it('finds the floor under one who is already gone', () => {
    const a = set(),
      b = set()
    a.film.ask(a.moment)
    b.film.ask({ ...b.moment, id: 6 })
    const last = (s: typeof a) => s.go(4).at(-1)!.p.y
    expect(last(b)).toBeCloseTo(last(a))
  })
  it('does not leave the house', () => {
    const s = set([], { inside: 0.2, id: 4 })
    s.film.ask(s.moment)
    const way = s.go(4)
    expect(way.length).toBeGreaterThan(100)
    for (const w of way) expect(w.p.x).toBeLessThan(0.2)
    const out = set([], { inside: -0.1 })
    out.film.ask(out.moment)
    expect(out.go(4)).toEqual([])
  })
  it('looks at the window and not into the wall under it when the body hangs there', () => {
    const wall = [box(-9, 0, -7.5, 9, 1, -6.7), box(-9, 2.2, -7.5, 9, 4, -6.7)],
      s = set(wall)
    s.film.ask(s.moment)
    const way = s.go(4)
    expect(way.length * DT).toBeGreaterThan(FILM.brief - 0.05)
    expect(way.length * DT).toBeLessThan(FILM.brief + 0.05)
    const w = way.at(-1)!,
      y = w.p.y + (w.look.y / flat(w.look)) * flat(at(0, 0, 0).subVectors(w.p, at(0, 0, -7)))
    expect(y).toBeGreaterThan(1.1)
    expect(y).toBeLessThan(1.4)
  })
  it('never has the place of the player in the picture, on any screen', () => {
    for (const aspect of [16 / 9, 21 / 9, 32 / 9, 9 / 16])
      for (const far of [4.1, 5, 6, 12, 20])
        for (const id of [4, 5]) {
          const s = set([], { aspect, body: at(0, 0, -far), id })
          s.film.ask(s.moment)
          const way = s.go(4)
          for (const w of way)
            for (const y of [0, 0.9, 1.7]) {
              const c = new THREE.PerspectiveCamera(w.fov, aspect, 0.03, 200)
              c.position.copy(w.p)
              c.lookAt(at(0, 0, 0).addVectors(w.p, w.look))
              c.updateMatrixWorld()
              const v = at(0, y, 0).project(c),
                behind = at(0, y, 0).applyMatrix4(c.matrixWorldInverse).z > 0
              expect(behind || Math.abs(v.x) > 1 || Math.abs(v.y) > 1, `${aspect} ${far} ${w.k}`).toBe(true)
            }
          if (far >= 5 && aspect < 2.4) expect(way.length, `${aspect} ${far}`).toBeGreaterThan(100)
        }
  })
})
