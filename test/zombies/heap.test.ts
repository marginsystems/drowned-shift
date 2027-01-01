// The dead lie on each other: how deep flesh gives way, who bears whom, and that nobody floats when the one below has gone.
import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { STEP, type Gait } from '../../src/contract.ts'
import { BEDS, Heap, held, type Lying } from '../../src/zombies/heap.ts'
import { B } from '../../src/zombies/motion.ts'
import { P, THICK } from '../../src/zombies/points.ts'
import { Mode, type Drowned } from '../../src/zombies/sim.ts'
import { DOWN, HEAP } from '../../src/zombies/tuning.ts'
import { captured, stage } from './stage.ts'

type Stage = ReturnType<typeof stage>
/** What they are made of here: from joint to joint, how thick. Written down anew, all of them, so that a mistake in heap.ts shows. */
const BARS: [number, number, number][] = [
  [P.pelvis, P.chest, 0.12],
  [P.armL, P.armR, 0.09],
  [P.thighL, P.thighR, 0.1],
  [P.neck, P.top, 0.085],
  [P.armL, P.foreL, 0.055],
  [P.foreL, P.handL, 0.045],
  [P.armR, P.foreR, 0.055],
  [P.foreR, P.handR, 0.045],
  [P.thighL, P.calfL, 0.08],
  [P.calfL, P.footL, 0.055],
  [P.footL, P.toeL, 0.04],
  [P.thighR, P.calfR, 0.08],
  [P.calfR, P.footR, 0.055],
  [P.footR, P.toeR, 0.04],
]
const V = THREE.Vector3,
  at = (z: Drowned, b: number) => new V().fromArray(z.wp, b * 3),
  point = (z: Drowned, p: number) => new V().fromArray(z.fall.x, p * 3)
/** The least distance of two bars, exactly: between their ends and the other one, or where the two lines are nearest, if that is on both. */
function between(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
  const p = new THREE.Line3(a, b),
    q = new THREE.Line3(c, d),
    t = new V(),
    to = (l: THREE.Line3, v: THREE.Vector3) => l.closestPointToPoint(v, true, t).distanceTo(v),
    least = Math.min(to(q, a), to(q, b), to(p, c), to(p, d))
  const u = b.clone().sub(a),
    v = d.clone().sub(c),
    n = u.clone().cross(v),
    w = c.clone().sub(a),
    l = n.lengthSq()
  if (l < 1e-9) return least
  const s = w.clone().cross(v).dot(n) / l,
    r = w.clone().cross(u).dot(n) / l
  return s > 0 && s < 1 && r > 0 && r < 1 ? Math.min(least, Math.abs(w.dot(n)) / Math.sqrt(l)) : least
}
/** How far two of them are in each other, in metres: the deepest pair of bars, and the trunks alone. */
function depth(a: Drowned, b: Drowned) {
  let most = 0,
    trunk = 0
  if (Math.hypot(a.wp[0] - b.wp[0], a.wp[2] - b.wp[2]) > 2.6) return { most, trunk }
  BARS.forEach(([p, q, r], i) =>
    BARS.forEach(([s, t, u], j) => {
      const d = r * a.size + u * b.size - between(point(a, p), point(a, q), point(b, s), point(b, t))
      most = Math.max(most, d)
      if (!i && !j) trunk = d
    }),
  )
  return { most, trunk: Math.max(0, trunk) }
}
const lying = (s: Stage) => (s.sim.list as Drowned[]).filter(z => z.fall.on && z.fall.asleep && z.fade === 0)
/** So many that are inside and hunt. */
function come(s: Stage, n: number, gait: Gait = 'walk') {
  s.player.position.set(8, 0, 2.5)
  const all = Array.from({ length: n }, () => {
    s.spawn('w1', gait, 100)
    return s.sim.list[s.sim.list.length - 1] as Drowned
  })
  for (let i = 0; i < 6000 && all.some(d => d.state !== 'chase'); i++) {
    s.step()
    for (const [k, d] of all.entries()) if (d.state === 'chase') put(s, d, -4 + k, 3, 0, false)
  }
  return all
}
/** One stands here and looks that way. */
function put(s: Stage, d: Drowned, x: number, z: number, yaw: number, step = true) {
  d.position.set(x, 0, z)
  d.yaw = yaw
  d.snap = true
  if (step) s.step()
}
function shoot(s: Stage, z: Drowned, dx: number, dz: number, push = 2.4) {
  const dir = new V(dx, 0, dz).normalize()
  s.sim.damage({ id: z.id, part: 'torso', point: at(z, B.spine3), normal: dir.clone().negate(), distance: 1 }, 5000, {
    weapon: 'x',
    dir,
    push,
    by: 'gun',
  })
}
/** How much air there is under its trunk: from the skin of whichever of its points is the lowest down to the floor. */
const air = (z: Drowned) =>
  Math.min(
    ...[P.pelvis, P.chest, P.neck, P.armL, P.armR, P.thighL, P.thighR].map(
      p => z.fall.x[p * 3 + 1] - z.fall.floor[p] - THICK[p] * z.size,
    ),
  )
/** With less than that it lies, see settle() in death.ts. */
const LIES = 0.05
/** One that lies, another that has come to lie on it, and a third one that hunts yet: tries until there is such a pair. up: the one below is only knocked over. */
/** Which try it was, so that nobody looks for the same pair twice. */
const found = new Map<string, number>()
function pair(seed: number, up = false) {
  const key = `${seed} ${up}`
  for (let t = found.get(key) ?? 0; t < 120; t++) {
    const s = stage({ seed: seed + t * 100, boards: 0 }),
      [a, b, c] = come(s, 3, 'run'),
      lands: { id: number; part: string; y: number; speed: number }[] = []
    s.bus.on('zombie:land', e => {
      lands.push({ id: e.id, part: e.part, y: e.at.y, speed: e.speed })
    })
    put(s, a, -2, 0, 0)
    if (up) {
      a.health = 1e6
      s.sim.damage({ id: a.id, part: 'torso', point: at(a, B.spine3), normal: new V(-1, 0, 0), distance: 1 }, 10, {
        weapon: 'x',
        dir: new V(1, 0, 0),
        push: DOWN.push + 0.5,
        by: 'blast',
      })
      a.feign = 0
      a.until = 6
    } else shoot(s, a, 1, 0)
    s.run(2.4)
    if (!a.fall.asleep) continue
    const was = [...a.fall.x]
    put(s, b, a.wp[0] + 0.45, a.wp[2], 1.5)
    shoot(s, b, -1, 0)
    s.run(2.4)
    if (lands.some(l => l.id === b.id && l.part === 'body' && l.y > 0.01)) continue // it fell against the table of this room first
    if (air(b) > LIES && a.fade === 0 && b.fall.asleep && b.fall.beds && b.fall.bed[0] === a && b.fall.borne) {
      found.set(key, t)
      return { s, a, b, c, was, lands }
    }
  }
  throw new Error('no pair')
}

describe('a heap', () => {
  afterEach(
    () =>
      new Promise(r => {
        setTimeout(r)
      }),
  ) // these take long: the runner must hear of each one
  it.each(captured ? [false, true] : [false])(
    'lies on each other, not in each other, and comes to rest (captured: %s)',
    own => {
      const deep: number[] = []
      let trunks = 0,
        under = 0,
        fell = 0
      const loose: number[] = []
      for (let seed = 1; seed <= 10; seed++) {
        const s = stage({ seed, captured: own, boards: 0 }),
          since = new Map<number, number>()
        let n = 0
        s.run(20, () => {
          n++
          if (n % 45 === 1 && s.sim.list.length < 20)
            s.spawn(s.world.windows[0].id, (['walk', 'run', 'sprint'] as const)[seed % 3], 100)
          const p = s.player.position
          if (n % 20 === 0)
            for (const z of s.sim.list as Drowned[])
              if (z.alive && Math.hypot(z.wp[0] - p.x, z.wp[2] - p.z) < 2.6) {
                shoot(s, z, z.wp[0] - p.x, z.wp[2] - p.z)
                fell++
                break
              }
          for (const z of s.sim.list as Drowned[])
            if (!z.alive && z.fall.on) {
              if (z.fall.asleep) {
                if (since.has(z.id)) loose.push(s.ctx.now - since.get(z.id)!)
                since.delete(z.id)
              } else if (!since.has(z.id)) since.set(z.id, s.ctx.now)
              if (z.fall.asleep) for (let b = 0; b < 23; b++) under = Math.min(under, z.wp[b * 3 + 1])
            }
          if (n % 60 === 0) {
            const l = lying(s)
            for (let i = 0; i < l.length; i++)
              for (let j = 0; j < i; j++) {
                const d = depth(l[i], l[j])
                if (d.most > 0.01) {
                  deep.push(d.most)
                  if (d.trunk > 0.05) trunks++
                }
              }
          }
        })
      }
      deep.sort((a, b) => a - b)
      expect(fell).toBeGreaterThan(20)
      expect(deep.length, 'pairs that touch').toBeGreaterThan(25)
      expect(deep[deep.length >> 1], 'median').toBeLessThan(0.04)
      expect(deep[Math.floor(deep.length * 0.9)], '90 %').toBeLessThan(0.07)
      expect(trunks / deep.length, 'trunks in trunks').toBeLessThan(0.05)
      expect(Math.max(...loose), 'the longest that one is loose').toBeLessThan(4)
      expect(under, 'under the floor').toBeGreaterThan(-0.03)
    },
    120000,
  )

  it('is one of whoever went down first: the one below does not move for the one that comes down on it', () => {
    for (let seed = 1; seed < 5; seed++) {
      const { a, b, was } = pair(seed)
      expect([...a.fall.x]).toEqual(was)
      expect(a.fall.beds).toBe(0)
      expect(depth(b, a).most).toBeLessThan(0.07)
    }
  }, 60000)

  it('comes down when the one below is taken away: as it fades, when the pool needs it, and when a living one gets up from under it', () => {
    // It fades.
    {
      const { s, a, b } = pair(1),
        high = air(b)
      expect(held(b.fall)).toBe(true)
      for (let i = 0; i < 1200 && a.body >= 0; i++) s.step()
      expect(a.body).toBe(-1)
      if (b.body >= 0) {
        s.run(1.2)
        expect(air(b)).toBeLessThan(Math.min(LIES, high))
      }
    }
    // It is gone from one step to the next.
    {
      const { s, a, b } = pair(2)
      s.run(0.3)
      expect(b.fall.asleep).toBe(true)
      const id = a.id
      for (let i = 0; i < 90 && a.id === id; i++) {
        s.spawn('w1', 'walk', 100)
        const z = s.sim.list[s.sim.list.length - 1] as Drowned
        if (z.id !== id && s.sim.list.filter(o => o.alive).length > 20) shoot(s, z, 1, 0)
      }
      expect(a.id, 'the pool has taken the oldest of the dead').not.toBe(id)
      expect(b.alive).toBe(false)
      expect(b.fall.asleep).toBe(true)
      s.step()
      expect(b.fall.asleep, 'awake at once').toBe(false)
      let t = 0
      while (!b.fall.asleep && t < 200) {
        s.step()
        t++
      }
      expect(t / 60, 'and lies again, as after any fall').toBeLessThan(3)
      expect(b.fall.asleep).toBe(true)
      expect(b.fall.beds).toBe(0)
      expect(air(b)).toBeLessThan(LIES)
    }
    // It gets up.
    {
      const { s, a, b } = pair(3, true)
      expect(a.alive).toBe(true)
      expect(a.fall.on).toBe(true)
      let i = 0
      while (a.fall.on && i < 600) {
        expect(b.fall.asleep).toBe(true)
        s.step()
        i++
      }
      expect(a.mode, 'on its way up').toBe(Mode.Up)
      s.step()
      expect(b.fall.asleep, 'awake a step later at the latest').toBe(false)
      s.run(3)
      expect(b.fall.asleep).toBe(true)
      expect(air(b)).toBeLessThan(LIES)
    }
  }, 60000)

  it('wakes only those that lay on it', () => {
    const { s, a, b, c } = pair(4)
    put(s, c, 5, -3, 0)
    shoot(s, c, 1, 0)
    for (let i = 0; i < 180 && !c.fall.asleep; i++) {
      s.step()
      for (const z of [a, b]) z.since = Math.min(z.since, 3)
    }
    expect(a.fade).toBe(0)
    expect(c.fall.asleep).toBe(true)
    expect(c.fall.beds).toBe(0)
    a.fall.x[1] += 0.01
    s.step()
    expect(b.fall.asleep, 'a breath is not enough').toBe(true)
    a.fall.x[1] += 0.02
    s.step()
    expect(b.fall.asleep).toBe(false)
    expect(c.fall.asleep).toBe(true)
  })

  it('does not lie on one that it cannot remember: that one could go, and it would hang there', () => {
    const { a, b } = pair(5),
      x = b.fall.x.slice(),
      o = b.fall.o.slice(),
      gone = a.gone.map((_, i) => (i === B.pelvis ? 0 : 1)) as Float32Array,
      many = (n: number) => {
        const list: Lying[] = Array.from({ length: n }, (_, i) => ({
            id: -1 - i,
            downAt: a.downAt - 1,
            fade: 0,
            size: a.size,
            gone,
            fall: a.fall,
          })),
          h = new Heap()
        b.fall.x.set(x)
        b.fall.o.set(o)
        for (let k = 0; k < 3; k++)
          for (const i of [P.pelvis, P.chest, P.thighL, P.thighR])
            b.fall.x[i * 3 + k] = a.fall.x[i * 3 + k] + (k === 1 ? 0.1 : 0.02)
        h.gather(b, list)
        h.press(b.fall, true, STEP)
        return { beds: b.fall.beds, x: [...b.fall.x] }
      }
    const some = many(BEDS),
      more = many(BEDS + 6)
    expect(some.beds).toBe(BEDS)
    expect(more.beds).toBe(BEDS)
    expect(some.x).not.toEqual(many(1).x)
    expect(more.x).toEqual(some.x)
  }, 60000)

  it('lies on the trunk of another as soon as their skins touch, and remembers that one', () => {
    const { a, b } = pair(5),
      x = b.fall.x.slice(),
      o = b.fall.o.slice()
    // Laid out for it: the hips level and the shin well above, or one of those would touch first, however this one came to lie.
    for (const p of [P.thighL, P.thighR]) x[p * 3 + 1] = x[P.pelvis * 3 + 1]
    for (const p of [P.calfL, P.footL, P.toeL]) x[p * 3 + 1] += 0.6
    b.fall.x.set(x)
    const back = point(b, P.chest).sub(point(b, P.pelvis)).normalize(),
      all = 0.24 * b.size - HEAP.soft,
      bones = (...on: number[]) => a.gone.map((_, i) => (on.includes(i) ? 0 : 1))
    const own: Lying = {
      id: b.id,
      downAt: b.downAt,
      fade: 0,
      size: b.size,
      gone: bones(B.pelvis, B.calfL),
      fall: b.fall,
    } // its trunk and a shin, for its arms may hang lower
    /** Of these there is only one bone: the same as in b, so far under it, square to its back. */
    const only = (n: number, bone: number, down: number): Lying[] =>
      Array.from({ length: n }, () => ({
        id: -bone,
        downAt: a.downAt - 1,
        fade: 0,
        size: b.size,
        gone: bones(bone),
        fall: Object.assign(Object.create(Object.getPrototypeOf(a.fall) as object), a.fall, {
          x: x.map((v, i) => (i % 3 === 1 ? v - down / Math.hypot(back.x, back.z) : v)),
        }) as Lying['fall'],
      }))
    const lie = (list: Lying[]) => {
      const h = new Heap()
      b.fall.x.set(x)
      b.fall.o.set(o)
      b.fall.borne = false
      h.gather(own, list)
      h.press(b.fall, true, STEP)
      return { borne: b.fall.borne, beds: b.fall.beds, moved: b.fall.x.some((v, i) => v !== x[i]) }
    }
    expect(lie(only(1, B.pelvis, all + HEAP.soft - 0.002)), 'they touch').toEqual({
      borne: true,
      beds: 1,
      moved: false,
    })
    expect(lie(only(1, B.pelvis, all + HEAP.soft + 0.002)), 'there is air between them').toEqual({
      borne: false,
      beds: 0,
      moved: false,
    })
    expect(lie(only(1, B.pelvis, all - 0.02)), 'on it').toEqual({ borne: true, beds: 1, moved: true })
    // What it lies on with its trunk it remembers before anything else, however much there is under its legs.
    const shins = only(BEDS, B.calfL, 0.05),
      below = only(1, B.pelvis, all + 0.02)
    expect(lie(shins)).toMatchObject({ borne: false, beds: BEDS })
    expect(lie([...shins, ...below])).toMatchObject({ borne: true, beds: BEDS })
    expect(b.fall.bed).toContain(below[0])
  }, 60000)

  it('measures how far two bars are apart, exactly', () => {
    const v = (...a: number[]) => new V(...(a as [number, number, number]))
    let n = 0
    const r = (k: number) => {
      const q = Math.sin(++n * 12.9898 + k * 78.233) * 43758.5453
      return q - Math.floor(q)
    }
    expect(between(v(-1, 0, 0), v(1, 0, 0), v(0, 1, -1), v(0, 1, 1))).toBeCloseTo(1)
    expect(between(v(0, 0, 0), v(1, 0, 0), v(3, 0, 0), v(4, 0, 0))).toBeCloseTo(2)
    expect(between(v(0, 0, 0), v(1, 0, 0), v(0.3, 0.5, 0), v(2, 0.5, 0))).toBeCloseTo(0.5)
    for (let i = 0; i < 40; i++) {
      const [a, b, c, d] = [0, 1, 2, 3].map(k => v(r(k), r(k + 4), r(k + 8))),
        l = new THREE.Line3(c, d),
        m = new V(),
        t = new V()
      let fine = 9
      for (let k = 0; k <= 2000; k++) {
        m.lerpVectors(a, b, k / 2000)
        fine = Math.min(fine, l.closestPointToPoint(m, true, t).distanceTo(m))
      }
      expect(between(a, b, c, d)).toBeCloseTo(fine, 3)
    }
  })

  it('leaves none out, however many lie there', () => {
    const { a, b } = pair(6),
      list: Lying[] = Array.from({ length: 12 }, (_, i) => ({
        id: -1 - i,
        downAt: a.downAt - 1,
        fade: 0,
        size: a.size,
        gone: a.gone,
        fall: a.fall,
      })),
      h = new Heap()
    h.gather(b, list.slice(0, 1))
    const one = h.count
    expect(one).toBeGreaterThan(5)
    h.gather(b, list)
    expect(h.count).toBe(one * 12)
  }, 60000)

  it('has an order by when they went down, and one that dies where it lies keeps its place in it', () => {
    const s = stage({ seed: 3, boards: 0 }),
      [a] = come(s, 1)
    put(s, a, -2, 0, 0)
    a.health = 1e4
    s.sim.damage({ id: a.id, part: 'torso', point: at(a, B.spine3), normal: new V(-1, 0, 0), distance: 1 }, 10, {
      weapon: 'x',
      dir: new V(1, 0, 0),
      push: 9,
      by: 'blast',
    })
    expect(a.fall.on).toBe(true)
    const down = a.downAt
    expect(down).toBe(s.ctx.now)
    s.run(0.3)
    a.health = 1
    shoot(s, a, 1, 0)
    expect(a.alive).toBe(false)
    expect(a.downAt).toBe(down)
    expect(a.deadAt).toBeGreaterThan(down)
  })

  it('is heard when it comes down on another one, once, and at the floor below', () => {
    let on = 0
    for (let seed = 1; seed < 6; seed++) {
      const { b, lands } = pair(seed),
        body = lands.filter(l => l.id === b.id && l.part === 'body')
      expect(body.length).toBe(1)
      expect(body[0].speed).toBeGreaterThan(0.5)
      expect(body[0].y).toBeLessThan(0.01)
      on++
    }
    expect(on).toBe(5)
  }, 60000)

  it('is the same every time', () => {
    const run = () => {
      const s = stage({ seed: 9, boards: 0 })
      let n = 0
      s.run(9, () => {
        if (n++ % 40 === 0) s.spawn('w1', 'run', 100)
        if (n % 20 === 0)
          for (const z of s.sim.list as Drowned[])
            if (z.alive && Math.hypot(z.wp[0], z.wp[2] - 1) < 2.6) {
              shoot(s, z, z.wp[0], z.wp[2] - 1)
              break
            }
      })
      return (s.sim.list as Drowned[]).map(z => [...z.wp])
    }
    expect(run()).toEqual(run())
  })
})
