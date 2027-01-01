// What cuts and has a slot of its own: the machete cuts whom it passes when it passes them, and the saw holds on to whoever is on its bar for as long as it has fuel.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Events } from '../../src/contract.ts'
import { createPlayer } from '../../src/player/index.ts'
import { BLADES, CHOP, SAW, SWING } from '../../src/weapons/blades.ts'
import { LONG, PITCH, round } from '../../src/weapons/chain.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { ACROSS, BACK, DOWN, RAISED, READY, facing, follow, hold, simple } from '../../src/weapons/strokes.ts'
import { box, createStage } from '../player/room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  DEG = Math.PI / 180
const at = (deg: number, far: number, y = 0) => V(Math.sin(deg * DEG) * far, y, -Math.cos(deg * DEG) * far)
const M = BLADES.machete!.stats,
  S = BLADES.saw!.stats
type Dealt = {
  id: number
  part: string
  amount: number
  push: number
  severs?: boolean | undefined
  by: string
  dir: THREE.Vector3
  now: number
}

async function armed(
  id: 'machete' | 'saw' | 'cleaver',
  places: THREE.Vector3[],
  o: { health?: number; calm?: boolean; wall?: number } = {},
) {
  const s = createStage(
      [box(-30, -1, -30, 30, 0, 30), ...(o.wall ? [box(-30, 0, -o.wall - 0.5, 30, 4, -o.wall, 'metal')] : [])],
      places,
      V(0, 0, 0),
      o.health ?? 1e5,
    ),
    { ctx } = s,
    stops: number[] = [],
    dealt: Dealt[] = [],
    pins: { id: number; to: THREE.Vector3 }[] = []
  if (o.calm) (ctx.settings as { fewerFlashes: boolean }).fewerFlashes = true
  ctx.fx = {
    hitStop: (t: number) => {
      stops.push(t)
    },
  } as never
  ctx.player = createPlayer(ctx)
  ctx.weapons = createWeapons(ctx)
  await ctx.player.init()
  await ctx.weapons.init()
  ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  const damage = ctx.zombies.damage.bind(ctx.zombies)
  ctx.zombies.damage = (h, amount, w) => {
    dealt.push({
      id: h.id,
      part: h.part,
      amount,
      push: w.push,
      severs: w.severs,
      by: w.by,
      dir: w.dir.clone(),
      now: ctx.now,
    })
    damage(h, amount, w)
  }
  ;(ctx.zombies as { list: unknown }).list = s.dummies.list // what the saw asks how much is left of somebody
  ctx.zombies.pin = (n, to) => {
    pins.push({ id: n, to: to.clone() })
  }
  const heard: [string, unknown][] = []
  for (const k of ['weapon:swing', 'weapon:fire', 'weapon:dry', 'weapon:impact', 'weapon:reload', 'melee'] as const)
    ctx.bus.on(k, (e: Events[typeof k]) => heard.push([k, e]))
  const run = (seconds: number, each?: () => void) => {
    for (let i = Math.round(seconds / STEP); i > 0; i--) {
      ctx.now += STEP
      ctx.player.step(STEP)
      ctx.weapons.step(STEP)
      ctx.player.frame(STEP, 0)
      ctx.weapons.frame(STEP, 0)
      each?.()
    }
  }
  ctx.weapons.give(id)
  run(1)
  const slot = ctx.weapons.slots[ctx.weapons.active]!
  expect(slot.id).toBe(id)
  return {
    ...s,
    run,
    stops,
    dealt,
    pins,
    slot,
    heard,
    of: (k: string) => heard.filter(h => h[0] === k).map(h => h[1]) as never[],
  }
}

describe('the Dock Cleaver', () => {
  it.each(['fire', 'melee'] as const)('does not promote an empty surface to a hit on %s', async key => {
    const { ctx, keys, run, dealt, stops } = await armed('cleaver', [at(0, 0.95)])
    let samples = 0,
      gunRays = 0
    const old = ctx.zombies.ray.bind(ctx.zombies)
    ctx.zombies.ray = (...args) => {
      gunRays++
      return old(...args)
    }
    ctx.zombies.surfaceRay = () => {
      samples++
      return null
    }
    keys.tap(key)
    run(1)
    expect(samples).toBeGreaterThan(17)
    expect(gunRays).toBe(0)
    expect(dealt).toEqual([])
    expect(stops).toEqual([])
  })
  it('cuts once per body in a close pair, catches and swings back on a hold', async () => {
    const { keys, run, dealt, stops, of } = await armed('cleaver', [at(12, 0.98), at(-12, 1.04), at(0, 1.6)])
    keys.press('fire')
    run(0.12)
    expect(dealt).toHaveLength(0)
    run(0.92)
    keys.clear()
    expect(of('weapon:swing')).toEqual([
      { weapon: 'cleaver', heavy: false, side: 1 },
      { weapon: 'cleaver', heavy: false, side: -1 },
    ])
    expect(dealt.map(h => h.id)).toEqual([0, 1, 1, 0])
    expect(dealt.every(h => h.by === 'melee' && h.severs)).toBe(true)
    expect(stops).toEqual([CHOP.stop, CHOP.more, CHOP.stop, CHOP.more])
    expect(dealt[0]!.dir.x).toBeLessThan(0)
    expect(dealt[2]!.dir.x).toBeGreaterThan(0)
  })
  it('drops a heavy edge on one target and never spends a round', async () => {
    const { keys, run, dealt, stops, of, slot } = await armed('cleaver', [at(0, 1), at(8, 1.02)])
    keys.tap('melee')
    run(1.2)
    expect(of('weapon:swing')).toEqual([{ weapon: 'cleaver', heavy: true, side: 1 }])
    expect(dealt).toHaveLength(1)
    expect(dealt[0]!.push).toBe(CHOP.throws)
    expect(stops).toEqual([CHOP.crash])
    expect([slot.mag, slot.reserve]).toEqual([0, 0])
  })
  it('respects a wall, the shorter step, and a cancelled wind-up', async () => {
    const wall = await armed('cleaver', [at(0, 1.3)], { wall: 0.68 })
    wall.keys.tap('fire')
    wall.run(1)
    expect(wall.dealt).toHaveLength(0)
    expect(wall.of('weapon:impact')).toHaveLength(1)
    const far = await armed('cleaver', [at(0, 2.1)])
    far.keys.tap('fire')
    far.run(1)
    expect(far.dealt).toHaveLength(0)
    const swap = await armed('cleaver', [at(0, 1)])
    swap.keys.tap('fire')
    swap.run(0.08)
    swap.keys.tap('swap')
    swap.run(1)
    expect(swap.dealt).toHaveLength(0)
  })
})

describe('the machete', () => {
  it('cuts up to three in its way, one after the other from right to left, each a little less than the one before', async () => {
    const { keys, run, dealt, stops } = await armed('machete', [
      at(-32, 1.1),
      at(0, 1.1),
      at(30, 1.1),
      at(-50, 1.1),
      at(180, 1),
    ])
    keys.tap('fire')
    run(0.6)
    expect(dealt.map(d => d.id)).toEqual([2, 1, 0])
    expect(dealt[1]!.amount).toBeLessThan(dealt[0]!.amount)
    expect(dealt[2]!.amount).toBeLessThan(dealt[1]!.amount)
    expect(dealt[0]!.now).toBeLessThan(dealt[2]!.now)
    expect(dealt.every(d => d.severs && d.by === 'melee')).toBe(true)
    expect(stops).toEqual([SWING.stop, SWING.more, SWING.more])
    // The way the blade goes: to the left and away.
    expect(dealt[1]!.dir.x).toBeLessThan(-0.4)
    expect(dealt[1]!.dir.z).toBeLessThan(-0.3)
  })
  it('goes there and back while the trigger is held, and the way back throws to the right', async () => {
    const { keys, run, dealt, of } = await armed('machete', [at(0, 1.1)])
    keys.press('fire')
    run(SWING.slash.next * 3 + 0.25)
    keys.clear()
    run(1)
    expect((of('weapon:swing') as Events['weapon:swing'][]).map(e => e.side).slice(0, 4)).toEqual([1, -1, 1, -1])
    expect(dealt[1]!.dir.x).toBeGreaterThan(0.4)
    expect(60 / M.rpm).toBeCloseTo(SWING.slash.next, 6)
  })
  it('comes from above on one alone, much harder, when it is held up first or with the key of the knife', async () => {
    for (const way of ['aim', 'melee']) {
      const { keys, run, dealt, of, stops } = await armed('machete', [at(0, 1.1), at(25, 1.1)])
      if (way === 'aim') {
        keys.press('aim')
        run(0.3)
        keys.tap('fire')
      } else keys.tap('melee')
      run(1.1)
      expect(dealt, way).toHaveLength(1)
      expect(dealt[0]!.id).toBe(0)
      const plain = dealt[0]!.part === 'head' ? M.damage * M.head : M.damage
      expect(dealt[0]!.amount).toBeCloseTo(plain * SWING.hard, 3)
      expect(dealt[0]!.push).toBe(SWING.throws)
      expect(stops).toEqual([SWING.crash])
      expect(of('melee'), 'that is the knife').toEqual([])
      expect((of('weapon:swing')[0] as Events['weapon:swing']).heavy).toBe(true)
    }
  })
  it('takes a head off where one looks at it, and less from a leg', async () => {
    const a = await armed('machete', [at(0, 1.1)])
    a.ctx.player.pitch = 0.02
    a.keys.tap('fire')
    a.run(0.5)
    expect(a.dealt[0]).toMatchObject({ part: 'head', amount: M.damage * M.head })
    const b = await armed('machete', [at(0, 1.1)])
    b.ctx.player.pitch = -0.7
    b.keys.tap('fire')
    b.run(0.5)
    expect(b.dealt[0]!.part).not.toBe('head')
  })
  it('brings the feet along to one that is a step away, and leaves alone who is further', async () => {
    const a = await armed('machete', [at(0, 2.3)])
    a.keys.tap('fire')
    a.run(0.6)
    expect(a.dealt).toHaveLength(1)
    expect(a.ctx.player.position.distanceTo(V(0, 0, 0))).toBeGreaterThan(0.6)
    const b = await armed('machete', [at(0, 3.4)])
    b.keys.tap('fire')
    b.run(0.6)
    expect(b.dealt).toEqual([])
    expect(b.stops).toEqual([])
  })
  it('does not cut through a wall, and says what it struck instead', async () => {
    const { keys, run, dealt, of } = await armed('machete', [at(0, 1.4)], { wall: 0.8 })
    keys.tap('fire')
    run(0.6)
    expect(dealt).toEqual([])
    expect(of('weapon:impact')).toHaveLength(1)
    expect(of('weapon:impact')[0]).toMatchObject({ weapon: 'machete', surface: 'metal' })
  })
  it('has no rounds, no shot, no sights and nothing to load', async () => {
    const { ctx, keys, run, slot, of } = await armed('machete', [at(0, 1.1)])
    expect([slot.mag, slot.reserve]).toEqual([0, 0])
    keys.press('aim')
    keys.press('fire')
    run(1)
    keys.tap('reload')
    run(1)
    expect([slot.mag, slot.reserve]).toEqual([0, 0])
    for (const k of ['weapon:fire', 'weapon:dry', 'weapon:reload', 'melee']) expect(of(k), k).toEqual([])
    expect(ctx.weapons.aiming).toBeLessThan(0.01)
    expect(ctx.weapons.motor ?? null).toBeNull()
  })
  it('cuts the same ones with fewer flashes, in the same order', async () => {
    const all = [false, true].map(async calm => {
      const { keys, run, dealt } = await armed('machete', [at(-32, 1.1), at(0, 1.1), at(30, 1.1)], { calm })
      keys.press('fire')
      run(1.1)
      keys.clear()
      keys.press('aim')
      run(0.8)
      keys.tap('fire')
      run(1)
      return dealt.map(d => d.id)
    }) // not to the step: there the view is not pushed by a hit
    const [full, calm] = await Promise.all(all)
    expect(full!.length).toBeGreaterThan(6)
    expect(calm).toEqual(full)
  })
  it('waits until it is up, and can be put away in the middle of a blow', async () => {
    const { ctx, keys, run, dealt } = await armed('machete', [at(0, 1.1)])
    keys.tap('fire')
    run(0.05)
    keys.tap('swap')
    run(1)
    expect(dealt).toEqual([])
    expect(ctx.weapons.slots[ctx.weapons.active]!.id).toBe('sidearm')
    keys.tap('swap')
    run(STEP)
    keys.tap('fire')
    run(0.1)
    expect(dealt).toEqual([])
    run(0.8)
    expect(dealt.length).toBeLessThanOrEqual(1)
  })
})

describe('the blade before the eye', () => {
  // How far its flat is turned to the eye, a hand's breadth above the middle, and where that spot is: 0 is only an edge.
  const now = new Float64Array(9),
    q = new THREE.Quaternion(),
    flat = new THREE.Vector3(),
    spot = new THREE.Vector3()
  const seen = () => {
    facing(now, q)
    spot
      .set(0, 0, -0.33)
      .applyQuaternion(q)
      .add(flat.set(now[0]!, now[1]!, now[2]!))
    return Math.abs(Math.asin(flat.set(1, 0, 0).applyQuaternion(q).dot(spot.clone().normalize()))) / DEG
  }
  it('shows its flat at rest, and its tip stays in the upper half of the picture', () => {
    hold(READY, now)
    const turned = seen()
    expect(turned).toBeGreaterThan(35)
    expect(turned).toBeLessThan(50)
    const tip = spot
      .set(0, 0, -0.555)
      .applyQuaternion(q)
      .add(flat.set(now[0]!, now[1]!, now[2]!))
    expect(tip.y / -tip.z).toBeLessThan(0.26)
    expect(tip.x).toBeGreaterThan(0)
  })
  it('shows it all the way across the picture, there and back and from above', () => {
    for (const [name, marks, from, k] of [
      ['across', ACROSS, READY, SWING.slash],
      ['back', BACK, READY, SWING.slash],
      ['down', DOWN, RAISED, SWING.heavy],
    ] as const) {
      const first = hold(from, new Float64Array(9))
      let frames = 0
      for (let t = k.from as number; t <= k.to; t += STEP / 2) {
        follow(marks, first, t, now)
        const turned = seen()
        if (Math.abs(spot.x / spot.z) < 0.6) {
          frames++
          expect(turned, `${name} at ${t.toFixed(3)}`).toBeGreaterThan(28)
        }
      }
      expect(frames, name).toBeGreaterThan(5)
    }
  })
})

describe('the blow with fewer flashes', () => {
  it('goes over once and back once, without a jump, and turns round only where the next one begins', () => {
    const k = SWING.slash
    let was = 0,
      first = 0,
      turns = 0,
      way = 1
    for (const [n, side] of ([1, -1, 1, -1, 1] as const).entries()) {
      first = was
      for (let t = STEP / 2; t <= (n === 4 ? k.all : k.next); t += STEP / 2) {
        const now = simple(k, t, side, first),
          step = now - was
        expect(Math.abs(step)).toBeLessThan(0.1)
        if (Math.abs(step) > 1e-9 && Math.sign(step) !== way) {
          turns++
          way = Math.sign(step)
        }
        was = now
      }
      if (n < 4) expect(was).toBeCloseTo(side === 1 ? 1 : 0, 6)
    }
    expect(turns).toBe(5)
    expect(was).toBeLessThan(0.01)
    expect(simple(k, k.all, 1, 0)).toBe(0)
  })
})

describe('the saw', () => {
  it('catches when it is up, burns only while it is pulled, and more in somebody than in the air', async () => {
    const { ctx, keys, run, slot } = await armed('saw', [])
    const g = ctx.weapons.motor!
    expect(g).toMatchObject({ weapon: 'saw', on: true, starts: 1, rev: 0 })
    expect(slot.mag).toBe(100)
    run(5)
    expect(slot.mag).toBe(100)
    keys.press('fire')
    run(2)
    expect(g.rev).toBe(1)
    const air = 100 - slot.mag
    expect(air).toBeCloseTo(SAW.burns * 2, 1)
    keys.clear()
    run(1)
    expect(g.rev).toBe(0)
    const b = await armed('saw', [at(0, 1.1)])
    b.keys.press('fire')
    b.run(2)
    expect(100 - b.slot.mag).toBeGreaterThan(air * 1.3)
    expect(b.ctx.weapons.motor!.load).toBeGreaterThan(0.9)
  })
  it("bites ten times a second and holds whom it bites at arm's length", async () => {
    const { keys, run, dealt, pins } = await armed('saw', [at(0, 1.35), at(12, 0.6), at(-14, 1.2)])
    keys.press('fire')
    run(2.2)
    const mine = dealt.filter(d => d.id === 1)
    expect(mine.length).toBeGreaterThan(18)
    expect(mine.length).toBeLessThan(23)
    expect(mine[1]!.now - mine[0]!.now).toBeCloseTo(60 / S.rpm, 1)
    expect(new Set(dealt.map(d => d.id)).size, 'two at once').toBe(2)
    expect(dealt.every(d => d.severs)).toBe(true)
    for (const p of pins) {
      const far = Math.hypot(p.to.x, p.to.z)
      expect(far).toBeGreaterThan(SAW.near - 0.01)
      expect(far).toBeLessThan(SAW.far + 0.01)
    }
  })
  it('cannot bite or throw sparks faster by tapping while the chain is still spinning', async () => {
    for (const wall of [false, true]) {
      const { keys, run, dealt, of } = await armed('saw', wall ? [] : [at(0, 1.1)], wall ? { wall: 0.9 } : {})
      keys.press('fire')
      run(0.2)
      const hits = () => (wall ? of('weapon:impact').length : dealt.length)
      const before = hits()
      for (let i = 0; i < 30; i++) {
        keys.release('fire')
        run(STEP)
        keys.press('fire')
        run(STEP)
      }
      expect(hits() - before).toBeGreaterThan(5)
      expect(hits() - before).toBeLessThanOrEqual(S.rpm / 60)
      for (let i = 1; i < dealt.length; i++)
        expect(dealt[i]!.now - dealt[i - 1]!.now).toBeGreaterThanOrEqual(60 / S.rpm - 1e-9)
    }
  })
  it('loses the extra force of a missed push when the saw comes back', async () => {
    const target = at(0, 5)
    const { keys, run, dealt } = await armed('saw', [target])
    keys.tap('melee')
    run(SAW.lunge + 0.5)
    expect(dealt).toHaveLength(0)
    target.copy(at(0, 1.1))
    keys.press('fire')
    run(0.3)
    expect(dealt.length).toBeGreaterThan(0)
    const hit = dealt[0]!
    expect(hit.amount).toBe(S.damage * (hit.part === 'head' ? S.head : 1))
  })
  it('runs dry with a word, cuts nothing then, and starts again when the tank is filled', async () => {
    const { ctx, keys, run, slot, dealt, of } = await armed('saw', [at(0, 1.1)])
    slot.mag = 1
    keys.press('fire')
    run(1)
    expect(slot.mag).toBe(0)
    expect(ctx.weapons.motor!.on).toBe(false)
    expect(of('weapon:dry')).toHaveLength(1)
    run(0.5)
    const n = dealt.length
    run(1)
    expect(dealt).toHaveLength(n)
    keys.clear()
    keys.tap('fire')
    run(0.1)
    expect(of('weapon:dry')).toHaveLength(2)
    expect(ctx.weapons.slots[ctx.weapons.active]!.id, 'it does not go away by itself').toBe('saw')
    ctx.weapons.refill('saw')
    run(1)
    expect(slot.mag).toBe(100)
    expect(ctx.weapons.motor).toMatchObject({ on: true, starts: 2 })
  })
  it('is pushed into somebody two steps away, and the first bite counts more', async () => {
    const { ctx, keys, run, dealt, of } = await armed('saw', [at(0, 2.5)])
    keys.tap('melee')
    run(0.6)
    expect(of('melee')).toEqual([])
    expect((of('weapon:swing')[0] as Events['weapon:swing']).weapon).toBe('saw')
    expect(-ctx.player.position.z).toBeGreaterThan(1)
    expect(dealt.length).toBeGreaterThan(1)
    expect(dealt[0]!.amount / dealt.at(-1)!.amount).toBeCloseTo(SAW.first, 1)
  })
  it('throws sparks off a wall, and is louder than it is quick there', async () => {
    const { keys, run, dealt, of } = await armed('saw', [], { wall: 0.9 })
    keys.press('fire')
    run(2)
    const n = of('weapon:impact').length
    expect(n).toBeGreaterThan(12)
    expect(n).toBeLessThan(20)
    expect(dealt).toEqual([])
  })
  it('is off while something else is in the hands', async () => {
    const { ctx, keys, run } = await armed('saw', [])
    expect(ctx.weapons.motor!.on).toBe(true)
    keys.tap('swap')
    run(1)
    expect(ctx.weapons.motor?.on ?? false).toBe(false)
    keys.tap('swap')
    run(1.2)
    expect(ctx.weapons.motor!.on).toBe(true)
  })
  it('does not shake in the hands with fewer flashes', async () => {
    for (const calm of [true, false]) {
      const { ctx, keys, run } = await armed('saw', [at(0, 1.1)], { calm })
      keys.press('fire')
      run(1)
      let least = Infinity,
        most = -Infinity
      const gun = ctx.scene.getObjectByName('gun in hand')!,
        spot = new THREE.Vector3(),
        body = gun.children.find(c => c.visible && c.getObjectByName('body'))!.getObjectByName('body')!
      run(0.5, () => {
        gun.updateMatrixWorld(true)
        gun.worldToLocal(body.localToWorld(spot.set(0, 0, -0.6)))
        least = Math.min(least, spot.y)
        most = Math.max(most, spot.y)
      })
      if (calm) expect(most - least).toBeLessThan(0.012)
      else expect(most - least).toBeGreaterThan(0.004)
    }
  })
})

describe('a body on the bar', () => {
  it('stays there for a moment however weak it is, and a strong one for as long as it takes', async () => {
    const a = await armed('saw', [at(0, 1.1)], { health: 60 })
    a.keys.press('fire')
    a.run(1.2)
    const t = a.dealt.map(d => d.now),
      long = t.at(-1)! - t[0]!
    expect(long).toBeGreaterThanOrEqual(SAW.through)
    expect(long).toBeLessThan(SAW.through + 0.12)
    expect(a.dummies.list[0]!.health).toBeLessThanOrEqual(0)
    const b = await armed('saw', [at(0, 1.1)], { health: 1400 })
    b.keys.press('fire')
    b.run(4)
    const u = b.dealt.map(d => d.now)
    expect(b.dummies.list[0]!.health).toBeLessThanOrEqual(0)
    expect(u.at(-1)! - u[0]!).toBeGreaterThan(1.2)
  })
})

describe('the chain of the saw', () => {
  it('is as long as the recipe of the model has it', () => {
    const recipe = readFileSync('tools/weapons/models/keelhauler.py', 'utf8'),
      num = (re: RegExp) => recipe.match(re)!.slice(1).map(Number)
    const [x, y] = num(/^BX, BY = ([-\d.]+), ([-\d.]+)/m),
      [from, to, ride] = num(/^SPROCKET, NOSE, RIDE = ([-\d.]+), ([-\d.]+), ([-\d.]+)/m),
      [links] = num(/^LINKS = (\d+)/m)
    expect(SAW.chain).toEqual({ x, y, from, to, ride, links })
  })
  it('closes: every link is as far from the next one as the others, also over the seam', () => {
    expect(PITCH * SAW.chain.links).toBeCloseTo(LONG, 9)
    const n = SAW.chain.links,
      p = Array.from({ length: n }, (_, i) => ({ ...round(i * PITCH, { z: 0, y: 0, turn: 0 }) }))
    for (let i = 0; i < n; i++) {
      const a = p[i]!,
        b = p[(i + 1) % n]!,
        far = Math.hypot(a.z - b.z, a.y - b.y)
      expect(far, `${i}`).toBeGreaterThan(PITCH * 0.97)
      expect(far, `${i}`).toBeLessThan(PITCH * 1.0001)
    }
  })
})
