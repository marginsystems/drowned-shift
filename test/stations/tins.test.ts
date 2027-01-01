// The four lockers and their tins: what one tells them by, how a tin is eaten, and what is left of it.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { STEP, type PerkId } from '../../src/contract.ts'
import { createStations, type AllStations } from '../../src/stations/index.ts'
import type { Piece } from '../../src/stations/batch.ts'
import { BOX, CARD, EAT } from '../../src/stations/lockers.ts'
import { Kit, mix } from '../../src/stations/build.ts'
import { signShape } from '../../src/stations/gear.ts'
import { FORM, HELD } from '../../src/stations/tins.ts'
import { EMPTY } from '../../src/stations/meal.ts'
import { createFake, HALL, type Fake } from './fake.ts'

const ALL: PerkId[] = ['ironbelly', 'quickhands', 'sealegs', 'secondwind'],
  file = readFileSync('public/stations/sculpt.bin')
let fake: Fake, stations: AllStations
/** With the modelled hands, as in the game. All tests share one hall, as all runs of the game do. */
beforeAll(async () => {
  fake = createFake({
    binary: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer,
  })
  stations = createStations(fake.ctx)
  fake.ctx.stations = stations
  await stations.init()
  stations.reset()
})
const run = (s: number, every = 1) => fake.run(stations, s, every)
/** A new run, with the player in front of the locker of this tin. */
function start(perk: PerkId = 'ironbelly', away = 1.2) {
  fake.clear()
  stations.reset()
  fake.busy.length = 0
  const { camera, player, world } = fake.ctx,
    spot = world.perks.find(p => p.perk === perk)!
  player.position.copy(spot.position).add(new THREE.Vector3(-away, 0, 0))
  camera.position.copy(player.position).setY(1.65)
  camera.rotation.set(0, -Math.PI / 2, 0)
  camera.updateMatrixWorld()
  run(STEP)
}
const within = (o: THREE.Object3D, root: THREE.Object3D) => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true
  return false
}
const seen = (o: THREE.Object3D) => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}
const root = (p: PerkId) => fake.ctx.scene.getObjectByName(`tin:tin-${p}`)!,
  solid = (o: THREE.Object3D) => stations.look.solid.placed.filter(p => within(p.o, o))
const can = (p: PerkId) => stations.lockers.meal.cans.find(c => c.id === p)!

/** Which squares of so many metres these pieces cover, seen from the front of `eye`. */
function outline(pieces: readonly Readonly<Piece>[], eye: THREE.Object3D, cell: number): Set<number> {
  const out = new Set<number>(),
    back = eye.matrixWorld.clone().invert(),
    m = new THREE.Matrix4(),
    v = [0, 1, 2].map(() => new THREE.Vector3())
  for (const { o, forms, form } of pieces) {
    o.updateWorldMatrix(true, false)
    m.multiplyMatrices(back, o.matrixWorld)
    const g = forms[form],
      p = g.getAttribute('position'),
      index = g.index!
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = v.map((q, j) =>
          q
            .fromBufferAttribute(p, index.getX(i + j))
            .applyMatrix4(m)
            .divideScalar(cell),
        ),
        area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)
      if (Math.abs(area) < 1e-9) continue
      for (let y = Math.ceil(Math.min(a.y, b.y, c.y)); y <= Math.max(a.y, b.y, c.y); y++)
        for (let x = Math.ceil(Math.min(a.x, b.x, c.x)); x <= Math.max(a.x, b.x, c.x); x++) {
          const u = ((b.x - x) * (c.y - y) - (c.x - x) * (b.y - y)) / area,
            w = ((c.x - x) * (a.y - y) - (a.x - x) * (c.y - y)) / area
          if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6) out.add((y + 2000) * 4000 + x + 2000)
        }
    }
  }
  return out
}
/** The part of the larger one by which two outlines differ. */
const differ = (a: Set<number>, b: Set<number>) => {
  let both = 0
  for (const c of a) if (b.has(c)) both++
  return (a.size + b.size - 2 * both) / Math.max(a.size, b.size)
}
const pairs = <T>(all: T[]) => all.flatMap((a, i) => all.slice(i + 1).map(b => [a, b] as const))

describe('each of the four', () => {
  it('lockers has an outline of its own', () => {
    start()
    const seenFrom = new Map(
      ALL.map(p => [
        p,
        outline(
          solid(root(p)).filter(q => seen(q.o)),
          root(p),
          0.01,
        ),
      ]),
    )
    for (const [p, o] of seenFrom) expect(o.size, p).toBeGreaterThan(8000)
    for (const [a, b] of pairs(ALL))
      expect(differ(seenFrom.get(a)!, seenFrom.get(b)!), `${a} and ${b}`).toBeGreaterThan(0.2)
  })
  it('tins too, in the locker and in the hand, and even if they were all of one height', () => {
    start()
    const tin = (p: PerkId) => solid(root(p)).find(q => q.o.name === 'tin')!,
      tall = (p: PerkId) => {
        const g = tin(p).forms[0]
        g.computeBoundingBox()
        return g.boundingBox!.max.y
      }
    const shelf = new Map(ALL.map(p => [p, outline([tin(p)], tin(p).o, 0.001)])),
      level = new Map(ALL.map(p => [p, outline([tin(p)], tin(p).o, tall(p) / 100)]))
    const hand = new Map(
      ALL.map(p => {
        start(p)
        fake.perk(p)
        run(0.24)
        const c = can(p)
        return [
          p,
          outline(
            solid(c.o).filter(q => q.o.name !== 'eat:key'),
            c.o,
            0.001,
          ),
        ]
      }),
    )
    for (const [a, b] of pairs(ALL))
      for (const [where, all] of Object.entries({ shelf, level, hand }))
        expect(differ(all.get(a)!, all.get(b)!), `${a} and ${b}, ${where}`).toBeGreaterThan(0.2)
  })
  it('stands in front of its wall and below the ceiling, and keeps its number cards free', () => {
    start()
    const v = new THREE.Vector3(),
      eye = new THREE.Vector3()
    for (const p of ALL) {
      const r = root(p),
        gear = solid(r).find(q => q.o.name === 'locker-gear')!,
        points = gear.forms[0].getAttribute('position'),
        front = r.getObjectByName('locker-door')!.position.z,
        cards = solid(r).filter(q => q.o.name === 'locker-card')
      for (let i = 0; i < points.count; i++) {
        r.worldToLocal(gear.o.localToWorld(v.fromBufferAttribute(points, i)))
        expect(v.z, `${p} in the wall`).toBeGreaterThan(front - BOX.d - 0.001)
        expect(v.z, `${p} in the way`).toBeLessThan(front + 0.1)
        expect(Math.abs(v.x), `${p} at the side`).toBeLessThan(0.86)
        expect(v.y).toBeLessThan(2.8)
        expect(v.y).toBeGreaterThan(-0.001)
      }
      const box = new THREE.Box3().setFromBufferAttribute(points as THREE.BufferAttribute),
        ray = new THREE.Raycaster(),
        mesh = new THREE.Mesh(gear.forms[0], new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
      expect(box.isEmpty()).toBe(false)
      mesh.matrixAutoUpdate = false
      gear.o.updateWorldMatrix(true, false)
      mesh.matrixWorld.copy(gear.o.matrixWorld)
      for (const x of [-0.6, 0, 0.6])
        for (const c of cards) {
          r.localToWorld(eye.set(x, 1.65, 1.4))
          c.o.getWorldPosition(v)
          v.y -= CARD.h / 2
          const far = v.distanceTo(eye)
          ray.set(eye, v.clone().sub(eye).normalize())
          ray.far = far
          expect(ray.intersectObject(mesh).length, `${p} hides its price`).toBe(0)
        }
    }
  })
})

describe('the price', () => {
  it('can be read in a small window from as far away as one can use the locker', () => {
    // 480 lines, the usual field of view of 78 degrees and the 1.9 m of rules. Under a dozen lines a digit is a smudge.
    expect((CARD.digit * 240) / Math.tan((39 * Math.PI) / 180) / 1.9).toBeGreaterThan(12)
    expect(CARD.digit).toBeLessThan(CARD.h - 0.02)
  })
  it('hangs on the door under the sign and beside the key, and swings without leaving it', () => {
    const v = new THREE.Vector3(),
      bounds = (q: Readonly<Piece>, door: THREE.Object3D, form: number) => {
        const g = q.forms[form].getAttribute('position'),
          b = new THREE.Box3()
        q.o.updateWorldMatrix(true, false)
        for (let i = 0; i < g.count; i++)
          b.expandByPoint(door.worldToLocal(q.o.localToWorld(v.fromBufferAttribute(g, i))))
        return b
      }
    for (const p of ALL) {
      start(p)
      run(1)
      const door = root(p).getObjectByName('locker-door')!,
        cards = solid(door).filter(q => q.o.name === 'locker-card'),
        key = solid(door).find(q => q.o.name === 'locker-key')!,
        spot = fake.ctx.world.perks.find(q => q.perk === p)!,
        sign = 1.145 + Math.min(...signShape(p).outline.map(q => q[1]))
      expect(cards.length).toBe(5)
      const on = (when: string) => {
        const all = cards.map(c => bounds(c, door, 8))
        for (const b of all) {
          expect(b.min.x, `${p} ${when}`).toBeGreaterThan(0.004)
          expect(b.max.x, `${p} ${when}`).toBeLessThan(BOX.w - 0.004)
          expect(b.max.y, `${p} ${when}: the sign`).toBeLessThan(sign)
          expect(b.min.z, `${p} ${when}: the latch`).toBeGreaterThan(0.017)
        }
        return all
      }
      const rest = on('at rest'),
        tag = bounds(key, door, 0)
      expect(rest[4].max.x, `${p}: the key`).toBeLessThan(tag.min.x)
      // One laps over the next, so they must not lie in one plane.
      for (let i = 1; i < 5; i++)
        expect(Math.abs(rest[i].max.z - rest[i - 1].max.z), `${p}: cards ${i} and ${i + 1}`).toBeGreaterThan(0.0015)
      const { rotation } = cards[0].o,
        hung = rotation.z
      let far = 0
      fake.ctx.bus.emit('buy:refused', { reason: 'scrip', at: spot.position.clone() })
      for (let t = 0; t < 1; t += STEP) {
        run(STEP)
        on('swinging')
        far = Math.max(far, Math.abs(rotation.z - hung))
      }
      expect(far * CARD.h, `metres that the foot of a card of ${p} swings`).toBeGreaterThan(0.008)
      expect(far * CARD.h).toBeLessThan(0.03)
    }
  })
})

describe('a tin that rules has sold', () => {
  it('is in the hand a quarter of a second later: the door is open and the light went up once', () => {
    for (const p of ALL) {
      start(p)
      const door = root(p).getObjectByName('locker-door')!,
        light = solid(root(p)).find(q => q.o.name === 'locker-light')!,
        tin = root(p).getObjectByName('tin')!,
        { camera } = fake.ctx,
        v = new THREE.Vector3(),
        closed = door.rotation.y
      expect(tin.visible).toBe(true)
      expect(light.form).toBe(0)
      let last = 0,
        full = 0
      fake.perk(p)
      run(STEP)
      expect(door.rotation.y, `${p}: the door in the same step`).toBeLessThan(closed)
      for (let t = STEP; t < 1; t += STEP) {
        if (t > 0.25 - STEP && t <= 0.25) {
          expect(tin.visible, `${p} is still on its shelf`).toBe(false)
          expect(can(p).o.visible).toBe(true)
          expect(door.rotation.y).toBeLessThan(-1.7)
          // In the hand means: before the eyes, and the hand is round it.
          camera.worldToLocal(v.copy(can(p).o.position))
          expect(v.z, p).toBeLessThan(-0.25)
          expect(v.z, p).toBeGreaterThan(-0.6)
          expect(Math.hypot(v.x, v.y), p).toBeLessThan(0.3)
          const hand = stations.look.solid.placed.find(q => q.o.name === `eat:${p} hand`)!,
            points = hand.forms[0].getAttribute('position')
          expect(seen(hand.o)).toBe(true)
          const skin = can(p).tin.hull.map(h => can(p).o.localToWorld(h.clone()))
          let near = 9
          for (let i = 0; i < points.count; i++) {
            hand.o.localToWorld(v.fromBufferAttribute(points, i))
            for (const h of skin) near = Math.min(near, v.distanceTo(h))
          }
          expect(near, `${p} and its hand`).toBeLessThan(0.02)
        }
        run(STEP)
        expect(light.form, `${p}: the light only goes up`).toBeGreaterThanOrEqual(last)
        last = light.form
        if (light.form === light.forms.length - 1 && !full) full = t
      }
      expect(full, 'slow enough not to flash').toBeGreaterThan(0.2)
      expect(full).toBeLessThan(0.5)
      // And stays.
      const shut = light.forms.length - 1
      run(4, 3)
      expect(light.form).toBe(shut)
    }
  })
  it('is unlocked while use is held: the key goes round and back, and the door stays shut until it is paid for', () => {
    for (const p of ALL) {
      start(p)
      const { rules } = fake.ctx,
        key = root(p).getObjectByName('locker-key')!,
        door = root(p).getObjectByName('locker-door')!,
        shut = door.rotation.y,
        spot = fake.ctx.world.perks.find(s => s.perk === p)!
      let last = key.rotation.z
      expect(last).toBeCloseTo(0)
      Object.assign(rules, { prompt: { kind: 'perk', id: spot.id, label: '', cost: 1, can: true, hold: 1.4 } })
      for (let t = 0; t < 0.9; t += STEP / 1.4) {
        Object.assign(rules, { progress: t })
        run(STEP)
        expect(key.rotation.z).toBeLessThanOrEqual(last + 1e-9)
        expect(last - key.rotation.z).toBeLessThan(0.1)
        last = key.rotation.z
      }
      expect(last, p).toBeLessThan(-1.4)
      expect(door.rotation.y).toBe(shut)
      expect(can(p).state).toBe('gone')
      Object.assign(rules, { progress: 0 })
      run(0.4)
      expect(key.rotation.z).toBeCloseTo(0)
      expect(door.rotation.y).toBe(shut)
      Object.assign(rules, { prompt: null })
    }
  })
  it('is held from outside: no finger goes through its wall', () => {
    const v = new THREE.Vector3()
    for (const p of ALL) {
      const f = FORM[p],
        points = new Kit()
          .add('plain', stations.look.shapes.get(HELD[p].hand)!, HELD[p].put)
          .geometry()
          .getAttribute('position')
      let deep = 0
      for (let i = 0; i < points.count; i++) {
        v.fromBufferAttribute(points, i).divideScalar(HELD[p].scale)
        if (v.y < 0.004 || v.y > f.h) continue
        // The flask is a ball: only its fattest part is looked at.
        if (p === 'secondwind' && Math.abs(v.y - 0.04) > 0.006) continue
        deep = Math.max(
          deep,
          (1 -
            (Math.abs(v.x / f.a / mix(1, f.slim, v.y / f.h)) ** f.e +
              Math.abs(v.z / f.b / mix(1, f.slim, v.y / f.h)) ** f.e) **
              (1 / f.e)) *
            f.b,
        )
      }
      expect(deep, `metres into ${p}`).toBeLessThan(0.0025)
    }
  })
  it('is as large as the hand that opens it, round the widest tin too, and lies on it', () => {
    const { hand, put, scale } = HELD.ironbelly,
      f = FORM.ironbelly,
      v = new THREE.Vector3()
    expect(put.scale ?? 1).toBe(1)
    expect(scale).toBe(1)
    const points = new Kit().add('plain', stations.look.shapes.get(hand)!, put).geometry().getAttribute('position'),
      sides = new Set<number>()
    // It touches the tin with the thumb in front and with the fingers behind.
    for (let i = 0; i < points.count; i++) {
      v.fromBufferAttribute(points, i)
      if (v.y > 0.004 && v.y < f.h && Math.hypot(v.x, v.z) < f.a + 0.0015) sides.add(Math.sign(v.z))
    }
    expect([...sides].sort()).toEqual([-1, 1])
  })
  it('keeps the gun down no longer than it always did', () => {
    expect(EAT.total).toBeLessThanOrEqual(2.3)
    for (const p of ALL) {
      start(p)
      fake.perk(p)
      let down = 0
      for (let t = 0; t < 4; t += STEP) {
        run(STEP)
        if (fake.busy.at(-1)) down += STEP
      }
      expect(down, p).toBeGreaterThan(1.5)
      expect(down, p).toBeLessThan(2.3 + STEP)
    }
  })
  it('steams while it is eaten, and no more once whoever ate it has died', () => {
    const puffs = () => {
      let n = 0
      fake.ctx.scene.traverse(o => {
        if (o.name === 'eat:puff' && seen(o)) n++
      })
      return n
    }
    for (const p of ALL) {
      start(p)
      fake.perk(p)
      let most = 0
      for (let t = 0; t < 2; t += STEP) {
        run(STEP)
        most = Math.max(most, puffs())
      }
      expect(most, p).toBeGreaterThan(5)
      run(3)
      expect(puffs(), p).toBe(0)
      // What is in the air already may drift away. Nothing new begins, even if it is told twice.
      for (const early of [0.3, 0.8]) {
        start(p)
        fake.perk(p)
        run(early)
        let last = puffs()
        expect(last > 0, `${p} at ${early}`).toBe(early > 0.56)
        fake.ctx.bus.emit('player:down', { revives: false })
        for (let t = 0; t < 4; t += STEP) {
          run(STEP)
          if (Math.abs(t - 0.6) < STEP / 2) fake.ctx.bus.emit('player:down', { revives: false })
          const n = puffs()
          expect(n, `${p}, ${t.toFixed(2)} s after ${early}`).toBeLessThanOrEqual(last)
          last = n
        }
        expect(last).toBe(0)
      }
    }
  })
  it('shows its veins only for a moment, on the hand that ate it, and they fade', () => {
    start('sealegs')
    const veins = fake.ctx.scene.getObjectByName('stations:veins') as THREE.Mesh,
      power = () => (veins.material as THREE.ShaderMaterial).uniforms.power.value as number
    expect(veins.visible).toBe(false)
    expect(veins.geometry.index!.count).toBeGreaterThan(300)
    fake.perk('sealegs')
    let shown = 0,
      most = 0,
      last = 0,
      turns = 0,
      up = true
    for (let t = 0; t < 3; t += STEP) {
      run(STEP)
      if (seen(veins)) {
        shown += STEP
        const p = power()
        if (up ? p < last - 1e-6 : p > last + 1e-6) {
          up = !up
          turns++
        }
        last = p
        most = Math.max(most, p)
      }
    }
    expect(shown).toBeGreaterThan(0.6)
    expect(shown).toBeLessThan(1.1)
    expect(most).toBeGreaterThan(1)
    expect(turns, 'it comes and goes once').toBe(1)
    expect(seen(veins)).toBe(false)
  })
})

describe('an empty tin', () => {
  /** The lowest point of what is drawn of it, above the floor, and the middle of it. */
  function lies(p: PerkId) {
    const v = new THREE.Vector3(),
      box = new THREE.Box3()
    for (const q of solid(can(p).o)) {
      if (!seen(q.o)) continue
      q.o.updateWorldMatrix(true, false)
      const points = q.forms[q.form].getAttribute('position')
      for (let i = 0; i < points.count; i++) box.expandByPoint(q.o.localToWorld(v.fromBufferAttribute(points, i)))
    }
    return box
  }
  it('falls to the floor, never into it, comes to rest, and is gone after a reset', () => {
    for (const p of ALL) {
      start(p)
      fake.perk(p)
      run(EAT.toss + 0.05)
      const last = new THREE.Vector3()
      let low = 9
      for (let i = 0; i < 60; i++) {
        run(1 / 30)
        const b = lies(p)
        low = Math.min(low, b.min.y)
        expect(b.min.y, `${p} goes through the floor`).toBeGreaterThan(-0.001)
      }
      expect(low, `${p} never lands`).toBeLessThan(0.004)
      run(1.5, 9)
      last.copy(can(p).o.position)
      const b = lies(p)
      expect(b.min.y, `${p} floats`).toBeLessThan(0.004)
      expect(b.max.y, `${p} stands on its rim`).toBeLessThan(0.14)
      run(1, 9)
      expect(can(p).o.position.distanceTo(last), 'it lies still').toBeLessThan(1e-4)
      expect(can(p).o.visible).toBe(true)
      const feet = fake.ctx.player.position
      expect(Math.hypot(last.x - feet.x, last.z - feet.z), 'beside the player').toBeLessThan(EMPTY.reach + 0.4)
      expect(Math.hypot(last.x - feet.x, last.z - feet.z), 'not under the feet').toBeGreaterThan(0.35)
      stations.reset()
      expect(can(p).o.visible).toBe(false)
      run(0.5)
      expect(can(p).o.visible).toBe(false)
    }
  })
  it('does not go through a wall or into a locker, wherever the player stands and looks', () => {
    const { camera, player } = fake.ctx,
      corner = HALL.x - 0.15
    for (const p of ALL)
      for (const turn of [0, 1.2, 2.4, 3.6, 4.8])
        for (const [x, z] of [
          [corner - 0.8, -HALL.z + 0.6],
          [corner - 0.75, 0],
          [corner - 0.8, HALL.z - 0.6],
        ]) {
          start(p)
          player.position.set(x, 0, z)
          camera.position.set(x, 1.65, z)
          camera.rotation.set(0, turn, 0)
          camera.updateMatrixWorld()
          fake.perk(p)
          run(5, 5)
          const b = lies(p),
            at = `${p} from ${x.toFixed(1)} ${z.toFixed(1)}, turned ${turn}`
          expect(b.min.y, at).toBeGreaterThan(-0.001)
          expect(b.max.x, at).toBeLessThan(HALL.x - 0.14)
          expect(b.max.z, at).toBeLessThan(HALL.z - 0.14)
          expect(b.min.z, at).toBeGreaterThan(-HALL.z + 0.14)
          for (const q of ALL) {
            const c = root(q).worldToLocal(can(p).o.position.clone())
            expect(Math.abs(c.x) < 0.54 && Math.abs(c.z) < 0.2, `${at}: in the locker of ${q}`).toBe(false)
          }
        }
  })
  it('goes when it has lain there for a while, and a second one of the same kind has a place too', () => {
    start('quickhands')
    fake.perk('quickhands')
    run(EMPTY.most + 3, 60)
    expect(can('quickhands').o.visible).toBe(false)
    fake.perk('quickhands', false)
    run(1, 9)
    fake.perk('quickhands')
    run(4, 9)
    expect(can('quickhands').state).toBe('floor')
    fake.perk('quickhands', false)
    run(1, 9)
    fake.perk('quickhands')
    run(0.5, 9)
    expect(can('quickhands').state).toBe('hand')
  })
})

describe('after any order of events', () => {
  it('every locker is what rules says, with its door, light and tin, and nothing stays in the hand', () => {
    let seed = 7
    const roll = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32
    for (let n = 0; n < 12; n++) {
      start(ALL[n % 4])
      for (let i = 0; i < 18; i++) {
        const p = ALL[Math.floor(roll() * 4)],
          what = roll()
        if (what < 0.55) fake.perk(p)
        else if (what < 0.7) fake.perk(p, false)
        // Rules may also change its mind without a word, or let the player die or begin again in the middle of a meal.
        else if (what < 0.8) {
          if (roll() < 0.5) fake.rules.perks.add(p)
          else fake.rules.perks.delete(p)
        } else if (what < 0.87) {
          fake.rules.perks.clear()
          fake.ctx.bus.emit('player:down', { revives: roll() < 0.5 })
        } else if (what < 0.93) stations.reset()
        else {
          fake.rules.prompt = { id: `tin-${p}`, kind: 'perk', label: '', cost: 9, can: true, hold: 1 }
          fake.rules.progress = roll()
        }
        run(roll() * 0.9, 4)
      }
      fake.rules.prompt = null
      fake.rules.progress = 0
      run(4, 4)
      expect(stations.lockers.eating).toBe(false)
      expect(fake.ctx.scene.getObjectByName('stations:eat')!.visible).toBe(false)
      expect(fake.busy.at(-1) ?? false).toBe(false)
      for (const p of ALL) {
        const own = fake.rules.perks.has(p),
          r = root(p),
          light = solid(r).find(q => q.o.name === 'locker-light')!
        expect(stations.lockers.open(p), `${n} ${p}`).toBe(own)
        expect(r.getObjectByName('tin')!.visible).toBe(!own)
        expect(light.form).toBe(own ? light.forms.length - 1 : 0)
        expect(r.getObjectByName('locker-door')!.rotation.y < -1.7).toBe(own)
        expect(can(p).state).not.toBe('hand')
      }
    }
  })
})
