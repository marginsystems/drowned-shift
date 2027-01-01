// The boarded windows as one sees them: planks that split, hands from outside, blows of the hammer, and what is about to fall.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { MAX_BOARDS, STEP } from '../../src/contract.ts'
import { BOARDS } from '../../src/stations/boards.ts'
import { mix } from '../../src/stations/build.ts'
import { createStations, type AllStations } from '../../src/stations/index.ts'
import { KIND } from '../../src/stations/materials.ts'
import { createFake, toSurface, type Fake } from './fake.ts'

let fake: Fake, stations: AllStations
beforeAll(async () => {
  const file = readFileSync('public/stations/sculpt.bin'),
    bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
  fake = createFake({ binary: async () => bytes })
  stations = createStations(fake.ctx) as AllStations
  fake.ctx.stations = stations
  await stations.init()
}, 60000)
const run = (s: number, every = 1) => fake.run(stations, s, every)
/** A new run, with so many planks at w2. */
function start(n = MAX_BOARDS) {
  fake.clear()
  fake.rules.boards.set('w2', n)
  stations.reset()
  run(STEP)
}
const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 32
}
const spot = (id: string) => fake.ctx.world.windows.find(w => w.id === id)!
const come = (id: string, gait: 'walk' | 'run' | 'sprint' | 'crawl' = 'walk', who = 1) =>
  fake.list.push({ id: who, position: spot(id).outside.clone(), yaw: 0, gait, state: 'window', health: 100 })

/** The points of one plank in the space of its window, those that are drawn at all, with or without its nails. z is out of the wall into the room. */
function points(id: string, k: number, nails = true) {
  const g = (fake.ctx.scene.getObjectByName(`boards:${id}`)!.children[0] as THREE.Mesh).geometry,
    at = g.getAttribute('position'),
    kind = g.getAttribute('kind'),
    each = at.count / MAX_BOARDS,
    out: [number, number, number][] = []
  for (let i = k * each; i < (k + 1) * each; i++)
    if ((at.getX(i) || at.getY(i) || at.getZ(i)) && (nails || kind.getX(i) === KIND.wood))
      out.push([at.getX(i), at.getY(i), at.getZ(i)])
  return out
}
/** How far a point is from plank k as it is drawn, without its nails, and how far above its upper or below its lower edge. In front of the wood that is less than 0. */
function toPlank(id: string, k: number, q: THREE.Vector3) {
  const g = (fake.ctx.scene.getObjectByName(`boards:${id}`)!.children[0] as THREE.Mesh).geometry,
    at = g.getAttribute('position'),
    each = at.count / MAX_BOARDS,
    index = [...g.index!.array].filter((_, i, a) => {
      const v = a[i - (i % 3)]
      return v >= k * each && v < (k + 1) * each && g.getAttribute('kind').getX(v) === KIND.wood
    })
  // Where the wood is cut beside the hand: every side of a triangle that crosses there.
  const cut: number[] = []
  for (let i = 0; i < index.length; i++) {
    const a = index[i],
      b = index[i % 3 === 2 ? i - 2 : i + 1],
      u = (q.x - at.getX(a)) / (at.getX(b) - at.getX(a))
    if (u >= 0 && u <= 1) cut.push(mix(at.getY(a), at.getY(b), u))
  }
  const [low, high] = ends(cut)
  return {
    near: toSurface(q, index, (v, out) => out.fromBufferAttribute(at, v)).near,
    over: Math.max(q.y - high, low - q.y),
  }
}
const ends = (list: number[]) => [Math.min(...list), Math.max(...list)]
/** What of plank k is on the wall: how many points, and how long that piece is, along itself: it may lean. */
function onWall(id: string, k: number) {
  const p = points(id, k).filter(([, y, z]) => y > spot(id).sill - 0.3 && z > 0.1 && z < 0.3)
  let long = Infinity
  for (let a = -0.4; a <= 0.4; a += 0.02) {
    const [from, to] = ends(p.map(q => q[0] * Math.cos(a) + q[1] * Math.sin(a)))
    long = Math.min(long, to - from)
  }
  return { all: p.length > 0 && p.length === points(id, k).length, some: p.length, long }
}
/** The face of the wall of the hall, in the space of a window. The nails go into it. */
const WALL = 0.15
/** How far the farthest point of a plank is out of the wall. */
const out = (id: string, k: number) => ends(points(id, k).map(q => q[2]))[1] - WALL
/** How far a plank that is still whole bows, between its two ends. */
function arch(id: string, k: number) {
  const p = points(id, k, false),
    [from, to] = ends(p.map(q => q[0])),
    at = (x: number) => {
      let z = 0,
        n = 0
      for (const q of p)
        if (Math.abs(q[0] - x) < 0.08) {
          z += q[2]
          n++
        }
      return n ? z / n : NaN
    }
  let most = 0
  for (let u = 0.2; u < 0.9; u += 0.1) {
    const z = at(mix(from, to, u))
    if (z) most = Math.max(most, z - mix(at(from), at(to), u))
  }
  return most
}
const claws = (id: string) => fake.ctx.scene.getObjectByName(`boards:${id}`)!.getObjectByName('drowned hands')!
/** The hands that the stations draw at a window, in its space: only those of one that crawls. */
const hands = (id: string) => {
  const c = claws(id)
  return c.visible
    ? ['drowned hand left', 'drowned hand right'].map(n => c.getObjectByName(n)!).filter(h => h.visible)
    : []
}
/** Where the hands of the one with this number are said to lie on the wood, in the space of a window: only those that are on it. */
const told = (id: string, who = 1) => {
  const g = stations.grip!(who),
    root = fake.ctx.scene.getObjectByName(`boards:${id}`)!
  return g ? g.at.filter((_, s) => g.on[s] > 0).map(at => ({ position: root.worldToLocal(at.clone()) })) : []
}
/** How many bits are in the air. */
function flying() {
  const m = fake.ctx.scene.getObjectByName('stations:bits') as THREE.InstancedMesh,
    e = m.instanceMatrix.array
  let n = 0
  if (m.visible) for (let i = 0; i < m.count; i++) if (Math.hypot(e[i * 16], e[i * 16 + 1], e[i * 16 + 2]) > 1e-6) n++
  return n
}

describe('a plank that breaks', () => {
  it('leaves a jagged stump of 10 to 20 cm on its nails, which counts for nothing and drops after a while', () => {
    start()
    come('w2')
    for (let k = MAX_BOARDS - 1; k > 0; k--) {
      // the last one takes its stump along, see below
      run(1.8)
      fake.tear('w2')
      run(1.4, 3)
      expect(stations.boards.nailed('w2')).toBe(k)
      const s = onWall('w2', k)
      expect(s.some, `stump ${k}`).toBeGreaterThan(50)
      expect(s.long, `stump ${k}`).toBeGreaterThan(0.1)
      expect(s.long, `stump ${k}`).toBeLessThan(0.2)
    }
    fake.list.length = 0
    run(5, 5)
    for (let k = 1; k < MAX_BOARDS; k++) expect(onWall('w2', k).some, `stump ${k}`).toBe(0)
  })
  it('gives way at the last plank: that bows and cracks more, comes into the room whichever way it is pulled, and takes along what still hung there', () => {
    start()
    come('w2')
    let before = 0
    for (let k = MAX_BOARDS - 1; k >= 0; k--) {
      let most = 0
      for (let t = 0; t < 1.75; t += STEP) {
        run(STEP)
        most = Math.max(most, arch('w2', k))
      }
      if (k) before = Math.max(before, most)
      else expect(most, 'the last one bows more').toBeGreaterThan(before * 1.5)
      if (k) {
        fake.tear('w2')
        run(0.1)
      }
    }
    fake.tear('w2')
    let near = Infinity,
      far = 0,
      high = 0
    for (let t = 0; t < 2.4; t += STEP) {
      run(STEP)
      const p = points('w2', 0)
      if (t > 0.4) near = Math.min(near, ends(p.map(q => q[2]))[0])
      for (const [, y, z] of p) {
        far = Math.max(far, z)
        if (z > 1.3) high = Math.max(high, y)
      }
    }
    expect(near, 'all of it is in the room').toBeGreaterThan(0.1)
    expect(far, 'and does not fly through it').toBeLessThan(3)
    expect(high, 'or into the eyes of somebody who may stand there').toBeLessThan(1.35)
    // Nobody pulls, but all of them go in a moment: the first five leave their stumps on the wall, and those come down with the last one.
    start()
    for (let k = MAX_BOARDS - 1; k > 0; k--) {
      fake.tear('w2')
      run(0.1)
    }
    for (let k = 1; k < MAX_BOARDS; k++) expect(onWall('w2', k).some, `stump ${k}`).toBeGreaterThan(50)
    fake.tear('w2')
    run(1)
    for (let k = 0; k < MAX_BOARDS; k++) expect(onWall('w2', k).some, `stump ${k}`).toBe(0)
  })
  it('is never more than rules says, whatever happens and in whatever order, and after a new start nothing is left of it', () => {
    start()
    const roll = dice(5)
    for (let i = 0; i < 260; i++) {
      const id = ['w1', 'w2', 'w3'][Math.floor(roll() * 3)],
        what = roll()
      if (what < 0.45) {
        if (fake.rules.boards.get(id)! > 0) fake.tear(id, roll() < 0.5)
      } else if (what < 0.7) fake.fix(id)
      else if (what < 0.76) fake.rules.boards.set(id, Math.floor(roll() * 7))
      else if (what < 0.86) {
        if (fake.list.length < 5) come(id, roll() < 0.5 ? 'walk' : 'run', i + 1)
      } else if (what < 0.93) fake.list.splice(Math.floor(roll() * fake.list.length), 1)
      else {
        fake.rules.prompt = roll() < 0.5 ? null : { id, kind: 'board', label: '', cost: 0, can: true, hold: 1 }
        fake.rules.progress = fake.rules.prompt ? roll() : 0
      }
      run(roll() * 0.4, 4)
      if (i % 20) continue
      fake.list.length = 0
      fake.rules.prompt = null
      fake.rules.progress = 0
      run(2.5, 5)
      for (const [w, n] of fake.rules.boards) {
        expect(stations.boards.nailed(w), `${i} ${w}`).toBe(n)
        let whole = 0
        for (let k = 0; k < MAX_BOARDS; k++) if (onWall(w, k).all && onWall(w, k).long > 1) whole++
        expect(whole, `${i} ${w}, in the mesh`).toBe(n)
      }
    }
    fake.rules.boards.set('w2', 3)
    fake.tear('w2')
    run(0.3)
    stations.reset()
    for (const [w, n] of fake.rules.boards)
      for (let k = 0; k < MAX_BOARDS; k++)
        if (k < n) expect(onWall(w, k).all).toBe(true)
        else expect(points(w, k).length, `${w} ${k} after reset`).toBe(0)
  })
  it('spits splinters while it is pulled, and not only when it goes', () => {
    start()
    expect(flying()).toBe(0)
    run(1)
    expect(flying()).toBe(0)
    come('w2')
    let some = 0
    for (let i = 0; i < 18; i++) {
      run(0.1, 3)
      if (flying()) some++
    }
    expect(some).toBeGreaterThan(9)
  })
})

describe('the hands of the drowned', () => {
  // Who stands holds it with the hands of its own body, which go where they are told. Who crawls has those that the stations draw.
  it.each([
    ['walk', told],
    ['crawl', hands],
  ] as const)(
    'hold the plank that goes next, on its edge, and move with it. Then they let go and take the next one: %s',
    (gait, hands) => {
      start()
      expect(hands('w2').length).toBe(0)
      come('w2', gait)
      for (let k = MAX_BOARDS - 1; k >= 0; k--) {
        // With two planks left one would see that no body hangs on those arms.
        if (gait === 'crawl' && k === 1) {
          for (let i = 0; i < 108; i++) {
            run(STEP)
            if (i > 12) expect(hands('w2').length, 'two left').toBe(0)
          }
          fake.tear('w2')
          continue
        }
        let held = 0,
          most = 0
        const was = new THREE.Vector3(),
          long = gait === 'crawl' ? 125 : 108 // who crawls is slower, and so is its second hand
        for (let i = 0; i < long; i++) {
          run(STEP)
          const h = hands('w2')
          if (i < 40 || !h.length) continue
          held = Math.max(held, h.length)
          const at = h[0].position
          // Its fingers lie round an edge: the plank is right there, and the hand is above or below it, never in the middle of the wood.
          const { near, over } = toPlank('w2', k, at)
          expect(near, `plank ${k}, step ${i}`).toBeLessThan(0.01)
          expect(over, `plank ${k}, step ${i}`).toBeGreaterThan(-0.01)
          if (i > 41) most = Math.max(most, was.distanceTo(at))
          was.copy(at)
        }
        expect(held, `plank ${k}`).toBe(2)
        expect(most, `plank ${k}`).toBeGreaterThan(0.0005)
        expect(most, `plank ${k}`).toBeLessThan(0.06)
        expect(stations.boards.grips.find(g => g.id === 'w2')!.plank).toBe(k)
        fake.tear('w2')
      }
      run(0.2)
      expect(hands('w2').length).toBe(0)
    },
  )
  it('are there only while somebody is at that window, and never at one without planks', () => {
    start()
    const roll = dice(11),
      alone = new Map<string, number>(),
      bare = new Map<string, number>()
    for (let i = 0; i < 2600; i++) {
      if (roll() < 0.02) {
        if (fake.list.length < 4)
          come(['w1', 'w2', 'w3'][Math.floor(roll() * 3)], roll() < 0.3 ? 'crawl' : 'run', i + 1)
      }
      if (roll() < 0.02) fake.list.splice(Math.floor(roll() * fake.list.length), 1)
      if (roll() < 0.03) {
        const id = ['w1', 'w2', 'w3'][Math.floor(roll() * 3)]
        if (roll() < 0.7) {
          if (fake.rules.boards.get(id)! > 0) fake.tear(id)
        } else fake.fix(id)
      }
      if (roll() < 0.004) {
        fake.rules.boards.set('w1', MAX_BOARDS)
        stations.reset()
        for (const w of ['w1', 'w2', 'w3']) expect(hands(w).length, 'after reset').toBe(0)
      }
      run(STEP)
      for (const id of ['w1', 'w2', 'w3']) {
        const there = fake.list.some(z => z.position.distanceTo(spot(id).outside) < 0.1),
          planks = fake.rules.boards.get(id)!
        alone.set(id, there ? 0 : (alone.get(id) ?? 0) + 1)
        bare.set(id, planks ? 0 : (bare.get(id) ?? 0) + 1)
        // They need a moment to draw back.
        if (alone.get(id)! > 12 || bare.get(id)! > 12) expect(hands(id).length, `${id}, step ${i}`).toBe(0)
      }
    }
  })
  it('draw back when it dies in the middle of a pull, and do not come for one that walks past or climbs in', () => {
    for (const [gait, seen] of [
      ['walk', told],
      ['crawl', hands],
    ] as const) {
      start()
      come('w2', gait)
      run(1)
      expect(seen('w2').length).toBe(2)
      fake.list[0].state = 'dying'
      run(STEP)
      expect(seen('w2').length, 'not from one step to the next').toBe(2)
      run(0.2)
      expect(seen('w2').length).toBe(0)
      fake.list[0].state = 'outside'
      run(1)
      expect(seen('w2').length).toBe(0)
      fake.list[0].state = 'window'
      fake.list[0].position.copy(spot('w2').inside)
      run(1)
      expect(seen('w2').length).toBe(0)
    }
  })
  it('are drawn only for one that crawls: whoever stands has hands of its own, and is told where they go', () => {
    for (const gait of ['walk', 'run', 'sprint'] as const) {
      start()
      come('w2', gait)
      let on = 0
      for (let i = 0; i < 700; i++) {
        if (i % 110 === 109 && fake.rules.boards.get('w2')!) fake.tear('w2')
        run(STEP)
        expect(hands('w2').length, `${gait}, step ${i}`).toBe(0)
        if (told('w2').length) on++
      }
      expect(on, gait).toBeGreaterThan(400)
    }
  })
  /** Goes through so many steps, with something that happens before each. A hand that comes begins outside, one that is there never leaps. Gives how many steps one was seen in, and how often one came. */
  function watch(steps: number, before: (i: number) => void) {
    const was = [new THREE.Vector3(), new THREE.Vector3()],
      seen = [false, false]
    let there = 0,
      came = 0
    for (let i = 0; i < steps; i++) {
      before(i)
      run(STEP)
      for (const [s, n] of ['drowned hand left', 'drowned hand right'].entries()) {
        const c = claws('w2'),
          h = c.getObjectByName(n)!,
          on = c.visible && h.visible
        if (on && !seen[s]) expect(h.position.z, 'outside at first').toBeLessThan(0.05)
        if (on && seen[s]) expect(was[s].distanceTo(h.position), `step ${i}`).toBeLessThan(0.09)
        if (on) there++
        if (on && !seen[s]) came++
        seen[s] = on
        was[s].copy(h.position)
      }
    }
    return { there, came }
  }
  it('come over the edge from outside and never leap', () => {
    start()
    come('w2', 'crawl')
    const { there, came } = watch(700, i => {
      if (i % 110 === 109) fake.tear('w2')
    })
    expect(there).toBeGreaterThan(400)
    expect(came).toBeGreaterThan(5)
  })
  it('do not turn up on a plank that another one still holds, nor when one that stands falls and crawls on', () => {
    // Each takes over from the one before while its hands are on the wood.
    start()
    let who = 1
    const { there, came } = watch(900, i => {
      if (i % 90) return
      const low = (i / 90) % 2 === 1
      fake.list.length = 0
      come('w2', low ? 'crawl' : 'run', ++who)
    })
    expect(there).toBeGreaterThan(300)
    expect(came).toBe(10)
    expect(told('w2', who).length + hands('w2').length).toBeGreaterThan(0)
    start()
    come('w2')
    let standing = 0
    const fell = watch(200, i => {
      if (i === 90) {
        standing = told('w2').length
        fake.list[0].gait = 'crawl'
      }
    })
    expect(standing).toBe(2)
    expect(fell.came).toBe(2)
  })
})

describe('a plank that is nailed up', () => {
  const HOLD = 0.75
  /** Nails one up at w2 as rules counts it. Gives for each step the progress, how far the nail still stands out, and how far the plank is off the wall. */
  function nail(hold: number) {
    start(3)
    fake.ctx.player.position.set(-6.4, 0, -5.4)
    const seen: { p: number; nail: number; off: number }[] = []
    for (let p = STEP / hold; p < 1; p += STEP / hold) {
      fake.rules.prompt = { id: 'w2', kind: 'board', label: '', cost: 0, can: true, hold }
      fake.rules.progress = p
      run(STEP)
      const w = stations.boards.work!
      expect(w).not.toBeNull()
      const root = fake.ctx.scene.getObjectByName('boards:w2')!,
        at = root.worldToLocal(w.point.clone())
      seen.push({ p, nail: at.z - WALL, off: ends(points('w2', 3, false).map(q => q[2]))[0] - WALL })
    }
    fake.rules.progress = 0
    fake.rules.prompt = null
    fake.fix('w2')
    return seen
  }
  it('goes in by a step with each blow, and stays where it is in between', () => {
    const seen = nail(HOLD),
      from = seen.filter(s => s.p > BOARDS.blows[0] - 0.06),
      at = (p: number) => seen.filter(s => s.p < p).at(-1)!.nail
    const [a, b] = BOARDS.blows
    expect(at(a) - at(a + 0.1), 'the first blow').toBeGreaterThan(0.012)
    expect(at(b) - at(b + 0.1), 'the second blow').toBeGreaterThan(0.012)
    expect(at(b + 0.1), 'and there is one to come').toBeGreaterThan(0.04)
    for (let i = 1; i < from.length; i++) {
      const step = from[i - 1].nail - from[i].nail,
        near = BOARDS.blows.some(x => from[i].p >= x - 1e-6 && from[i].p < x + 0.1)
      expect(step, 'never out again').toBeGreaterThan(-0.002)
      if (!near) expect(Math.abs(step), `at ${from[i].p.toFixed(2)}`).toBeLessThan(0.0015)
    }
  })
  it('sits with the last blow, in the time that rules gives, with quick hands too', () => {
    for (const hold of [HOLD, HOLD * 0.55]) {
      nail(hold)
      run(0.05)
      expect(stations.boards.nailed('w2')).toBe(4)
      expect(onWall('w2', 3).all).toBe(true)
      expect(out('w2', 3), 'flat, its nails in').toBeLessThan(BOARDS.thick + 0.02)
      const still = points('w2', 3)
      run(0.5)
      points('w2', 3).forEach((p, i) =>
        expect(Math.hypot(p[0] - still[i][0], p[1] - still[i][1], p[2] - still[i][2])).toBeLessThan(0.02),
      )
    }
  })
})

describe('a window that is about to fall', () => {
  it('has planks that stand further into the room than any of a full one, and never further than 15 cm', () => {
    for (const id of ['w1', 'w2', 'w3']) {
      const most = (n: number) => {
        fake.clear()
        fake.rules.boards.set(id, n)
        stations.reset()
        run(2.5, 5)
        return Math.max(...Array.from({ length: n }, (_, k) => out(id, k)))
      }
      const full = most(MAX_BOARDS)
      expect(full).toBeLessThan(0.06)
      for (const n of [1, 2]) {
        const loose = most(n)
        expect(loose, `${id}, ${n} left`).toBeGreaterThan(full + 0.05)
        expect(loose, `${id}, ${n} left`).toBeLessThan(0.15)
      }
      for (const n of [3, 4, 5]) expect(most(n), `${id}, ${n} left`).toBeLessThan(0.15)
    }
  })
  it('stays inside those 15 cm at every moment while nobody pulls, never goes into the wall, and never leaps when the count changes', () => {
    start()
    const was = new Map<number, [number, number, number][]>()
    for (const [i, what] of [
      'tear',
      'tear',
      'tear',
      'tear',
      'tear',
      'fix',
      'fix',
      'fix',
      'tear',
      'tear',
      'fix',
    ].entries()) {
      if (what === 'tear') fake.tear('w2')
      else fake.fix('w2')
      const n = fake.rules.boards.get('w2')!
      was.clear()
      for (let s = 0; s < 45; s++) {
        run(STEP)
        for (let k = 0; k < n - (what === 'fix' ? 1 : 0); k++) {
          const p = points('w2', k),
            [a] = ends(points('w2', k, false).map(q => q[2]))
          expect(a - WALL, `event ${i}, plank ${k}`).toBeGreaterThan(-0.01)
          expect(out('w2', k), `event ${i}, plank ${k}`).toBeLessThan(0.15)
          const old = was.get(k)
          if (old) {
            let far = 0
            p.forEach((q, j) => {
              far = Math.max(far, Math.hypot(q[0] - old[j][0], q[1] - old[j][1], q[2] - old[j][2]))
            })
            expect(far, `event ${i}, plank ${k}, step ${s}`).toBeLessThan(0.05)
          }
          was.set(k, p)
        }
      }
    }
  })
  it('leaves daylight between neighboring planks fixed to the same depth', () => {
    start()
    for (const id of ['w1', 'w2', 'w3']) {
      fake.rules.boards.set(id, MAX_BOARDS)
      stations.reset()
      run(STEP)
      for (const [lower, upper] of [
        [0, 2],
        [3, 1],
        [4, 5],
      ]) {
        const a = points(id, lower, false),
          b = points(id, upper, false)
        // A line between their silhouettes must clear even the ragged ends.
        let gap = -Infinity
        for (let i = -32; i <= 32; i++) {
          const height = ([x, y]: number[]) => y - (x * i) / 200
          gap = Math.max(gap, Math.min(...b.map(height)) - Math.max(...a.map(height)))
        }
        expect(gap, id + ' pair ' + lower + upper).toBeGreaterThan(0.002)
      }
    }
  })
  it('leaves every old plank and nail fixed through a cancelled repair, three blows and seating the new plank', () => {
    for (const n of [1, 2, 3, 4, 5]) {
      start(n)
      const position = (fake.ctx.scene.getObjectByName('boards:w2')!.children[0] as THREE.Mesh).geometry.getAttribute(
        'position',
      )
      const end = (position.count / MAX_BOARDS) * n * 3,
        before = position.array.slice(0, end)
      let travel = 0
      const check = () => {
        run(STEP)
        for (let i = 0; i < end; i++) travel = Math.max(travel, Math.abs(position.array[i] - before[i]))
      }
      for (const finish of [false, true]) {
        fake.rules.prompt = { id: 'w2', kind: 'board', label: '', cost: 0, can: true, hold: 1 }
        for (let frame = 1; frame <= (finish ? 59 : 48); frame++) {
          fake.rules.progress = frame / 60
          check()
        }
        fake.rules.progress = 0
        fake.rules.prompt = null
        if (finish) fake.fix('w2')
        for (let frame = 0; frame < 24; frame++) check()
      }
      expect(stations.boards.nailed('w2')).toBe(n + 1)
      expect(travel, `motion of the first ${n} boards`).toBe(0)
    }
  })
  it('keeps an old loose end after a new board is pulled, and lets the new nails work loose too', () => {
    for (const count of [3, 4]) {
      start(2)
      const before = out('w2', 1)
      for (let i = 2; i < count; i++) {
        fake.fix('w2')
        run(1, 5)
      }
      const seated = out('w2', 2)
      come('w2')
      run(1.6)
      fake.list.length = 0
      run(7, 5)
      expect(out('w2', 1), 'the older plank still hangs out').toBeCloseTo(before, 3)
      const set = out('w2', 2) - seated
      expect(set, 'the pull left some play').toBeGreaterThan(0.0002)
      expect(set, 'clear of the next layer').toBeLessThan(0.003)
    }
  })
  it('trembles when somebody pulls, and hangs from one nail when two are left', () => {
    start(2)
    run(2, 5)
    const slope = (k: number) => {
      const p = points('w2', k),
        [a, b] = ends(p.map(q => q[0])),
        mid = (x: number) => {
          const s = p.filter(q => Math.abs(q[0] - x) < 0.12).map(q => q[1])
          return s.reduce((m, y) => m + y, 0) / s.length
        }
      return Math.abs(mid(a) - mid(b)) / (b - a)
    }
    expect(slope(1)).toBeGreaterThan(0.15)
    const quiet = points('w2', 0)
    run(0.2)
    const calm = Math.max(...points('w2', 0).map((q, i) => Math.abs(q[2] - quiet[i][2])))
    come('w2')
    run(1.2)
    let most = 0
    const from = points('w2', 0)
    for (let i = 0; i < 12; i++) {
      run(STEP)
      points('w2', 0).forEach((q, j) => {
        most = Math.max(most, Math.abs(q[2] - from[j][2]))
      })
    }
    expect(most).toBeGreaterThan(calm + 0.002)
  })
})
