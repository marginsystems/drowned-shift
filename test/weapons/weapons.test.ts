import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Events } from '../../src/contract.ts'
import { createPlayer, type Body } from '../../src/player/index.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { blocks } from '../../src/weapons/blocks.ts'
import { createFlight } from '../../src/weapons/flight.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { createShot, falloff } from '../../src/weapons/shot.ts'
import { MOVES } from '../../src/weapons/moves.ts'
import { assemble, onScreen, pose } from '../../src/weapons/rig.ts'
import { GUNS, type Gun } from '../../src/weapons/table.ts'
import { box, createStage } from '../player/room.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const like = (stats: Partial<Gun['stats']>, feel: Partial<Gun['feel']> = {}): Gun => ({ stats: { ...GUNS.sidearm.stats, damage: 10, range: 10, pierce: 1, ...stats }, feel: { ...GUNS.sidearm.feel, far: 0.5, through: 0.5, ...feel } })
/** `rail`: how high a handrail of 4 cm stands across the way, half a metre from the eye. */
const range = (places: THREE.Vector3[], wall = -30, rail = 0) => createStage([box(-20, -1, -40, 20, 0, 20), box(-20, 0, wall - 0.2, 20, 4, wall, 'metal'), ...rail ? [box(-20, rail, -0.54, 20, rail + 0.04, -0.5, 'metal')] : []], places, V(0, 0, 0), 1e6)

describe('a shot', () => {
  it('goes through as many bodies as it can, weaker after each, and never hits one twice', () => {
    for (const [pierce, want] of [[1, [10, 0, 0]], [2, [10, 5, 0]], [9, [10, 5, 2.5]]] as const) {
      const { ctx, dummies } = range([V(0, 0, -3), V(0, 0, -5), V(0, 0, -7)])
      createShot(ctx).fire(like({ pierce }), V(0, 1.2, 0), V(0, 0, -1), 0)
      expect(dummies.list.map(d => d.took.reduce((s, t) => s + t.amount, 0))).toEqual(want)
    }
  })
  it('stops at a wall, and marks it only when it gets there', () => {
    const { ctx, dummies } = range([V(0, 0, -3), V(0, 0, -8)], -6), marks: Events['weapon:impact'][] = []
    ctx.bus.on('weapon:impact', e => marks.push(e)); const shot = createShot(ctx)
    shot.fire(like({ pierce: 5 }), V(0, 1.2, 0), V(0, 0, -1), 0); expect(dummies.list[0].took).toHaveLength(1); expect(dummies.list[1].took).toHaveLength(0)
    expect(marks).toHaveLength(1); expect(marks[0].surface).toBe('metal'); expect(marks[0].point.z).toBeCloseTo(-6, 5); expect(marks[0].normal.z).toBe(1)
    shot.fire(like({ pierce: 1 }), V(0, 1.2, 0), V(0, 0, -1), 0); expect(marks).toHaveLength(1)
  })
  it('counts more for the head and less for a leg', () => {
    const { ctx, dummies } = range([V(0, 0, -3)]), shot = createShot(ctx), gun = like({ head: 3 })
    for (const y of [1.62, 1.2, 0.3]) shot.fire(gun, V(0, y, 0), V(0, 0, -1), 0)
    expect(dummies.list[0].took).toEqual([{ part: 'head', amount: 30 }, { part: 'torso', amount: 10 }, { part: 'leg', amount: 8 }])
  })
  it('loses force with distance', () => {
    const g = like({ range: 10 }); expect([0, 10, 15, 20, 99].map(d => falloff(g, d))).toEqual([1, 1, 0.75, 0.5, 0.5])
    const { ctx, dummies } = range([V(0, 0, -15.22)]); createShot(ctx).fire(g, V(0, 1.2, 0), V(0, 0, -1), 0); expect(dummies.list[0].took[0].amount).toBeCloseTo(7.5, 5)
  })
  it('all pellets of a shell on one body are one hit with the sum', () => {
    const { ctx, dummies } = range([V(0, 0, -2)]), n = createShot(ctx).fire(like({ pellets: 8 }), V(0, 1.2, 0), V(0, 0, -1), 0.05)
    expect(n).toBe(1); expect(dummies.list[0].took).toHaveLength(1); expect(dummies.list[0].took[0].amount).toBe(80)
  })
  it('a shell fills its cone: one pellet in the middle, some round it, most along the edge, and all round', () => {
    const { ctx } = range([]), dir = V(0, 0, -1), marks: THREE.Vector3[] = [], ray = ctx.world.ray; ctx.world.ray = (o, d, far) => { marks.push(d.clone()); return ray(o, d, far) }
    for (let k = 0; k < 40; k++) {
      marks.length = 0; createShot(ctx).fire(like({ pellets: 10 }), V(0, 1.2, 0), dir, 0.08); const off = marks.map(m => m.angleTo(dir) / 0.08).sort((a, b) => a - b), edge = marks.filter(m => m.angleTo(dir) > 0.08 * 0.6).map(m => Math.atan2(m.y, m.x)).sort((a, b) => a - b)
      expect(off).toHaveLength(10); expect(off[0]).toBeLessThan(0.16); expect(off[1]).toBeGreaterThan(0.25); expect(off[9]).toBeLessThanOrEqual(1.001); expect(edge).toHaveLength(6)
      for (let i = 0; i < 6; i++) expect((edge[(i + 1) % 6] - edge[i] + Math.PI * 2) % (Math.PI * 2)).toBeLessThan(2) // no third of the ring is empty
    }
  })
  it('tells the body where the other pellets went in, and not the one that counts twice', () => {
    const { ctx } = range([V(0, 0, -2)]), given: { at: THREE.Vector3; also: THREE.Vector3[] }[] = [], damage = ctx.zombies.damage; ctx.zombies.damage = (h, n, o) => { given.push({ at: h.point.clone(), also: (o.also ?? []).map(p => p.clone()) }); return damage.call(ctx.zombies, h, n, o) }
    createShot(ctx).fire(like({ pellets: 8 }), V(0, 1.2, 0), V(0, 0, -1), 0.05); expect(given).toHaveLength(1); expect(given[0].also).toHaveLength(7); for (const p of given[0].also) expect(p.distanceTo(given[0].at)).toBeGreaterThan(0.001)
  })
  it('retains every pellet and its damage even if two enter at the same point', () => {
    const { ctx } = range([]), shot = createShot(ctx), origin = V(0, 1.6, 0), dir = V(0, 0, -1)
    const contacts = (['head', 'head', 'arm', 'arm'] as const).map((part, i) => {
      const distance = [3, 3, 4, 15][i]
      return { id: 1, part, point: origin.clone().addScaledVector(dir, distance), normal: V(0, 0, 1), distance }
    })
    let i = 0, calls = 0
    // The next ray may reuse the same record and vectors.
    const borrowed = { ...contacts[0], point: V(0, 0, 0), normal: V(0, 0, 0) }
    ctx.zombies.ray = () => {
      const h = contacts[i++]
      borrowed.point.copy(h.point); borrowed.normal.copy(h.normal); borrowed.part = h.part; borrowed.distance = h.distance
      return [borrowed]
    }
    ctx.zombies.damage = (hit, amount, o) => {
      calls++
      expect(hit).toEqual(contacts[0]); expect(amount).toBe(74); expect(o.also).toEqual([contacts[2].point, contacts[3].point])
      expect(o.pellets?.map(p => p.hit)).toEqual(contacts)
      expect(o.pellets?.map(p => p.damage)).toEqual([30, 30, 8, 6])
    }
    shot.fire(like({ pellets: 4, head: 3 }), origin, dir, 0)
    expect(calls).toBe(1)
  })
  it('stays inside its cone', () => {
    const { ctx } = range([]), shot = createShot(ctx), dir = V(0.3, 0.2, -1).normalize(), out = V(0, 0, 0)
    for (let i = 0; i < 500; i++) { shot.bend(out, dir, 0.05, Math.sqrt(ctx.random()), ctx.random()); expect(out.angleTo(dir)).toBeLessThanOrEqual(0.0501); expect(out.length()).toBeCloseTo(1, 6) }
  })
})

describe('rounds in flight', () => {
  function launch(id: string, places: THREE.Vector3[], wall = -30, thin = 0.2) {
    const s = createStage([box(-20, -1, -40, 20, 0, 20), box(-20, 0, wall - thin, 20, 6, wall, 'metal')], places, V(0, 0, 0), 1e6), { ctx } = s, hurt: number[] = [], pins: [number, number][] = [], blasts: number[] = []
    ctx.player = createPlayer(ctx); ctx.player.reset(); ctx.zombies.pin = (id, to) => pins.push([id, to.z])
    ctx.bus.on('player:hurt', e => hurt.push(e.damage)); ctx.bus.on('blast', e => blasts.push(e.at.z))
    const shot = createShot(ctx), flight = createFlight(ctx, shot, { harpoon: () => new THREE.Group(), flare: () => new THREE.Group() }), gun = GUNS[id]
    return { ...s, flight, gun, hurt, pins, blasts, go(dir = V(0, 0, -1), g = gun) { flight.launch(g, V(0, 1.3, 0), dir, 0, V(0.1, 1.2, -0.5)); for (let i = 0; i < 180; i++) { ctx.now += STEP; flight.step(STEP) } } }
  }
  const took = (d: { took: { amount: number }[] }) => d.took.reduce((s, t) => s + t.amount, 0)
  it('the harpoon goes through a row, pins the last one to the wall and stays in it', () => {
    const { dummies, flight, pins, go } = launch('harpoon', [V(0, 0, -4), V(0, 0, -6), V(0, 0, -8)], -10); go()
    expect(dummies.list.map(d => Math.round(took(d)))).toEqual([900, 765, 650]); expect(pins).toHaveLength(1); expect(pins[0][0]).toBe(2); expect(pins[0][1]).toBeCloseTo(-9.78, 2); expect(flight.rounds[0].live).toBe('stuck'); expect(flight.rounds[0].at.z).toBeCloseTo(-10.06, 1)
  })
  it('the harpoon trembles where it sticks, but not right in front of the eye', () => {
    const shake = (wall: number) => { const { flight, gun, ctx } = launch('harpoon', [], wall); flight.launch(gun, V(0, 1.3, 0), V(0, 0, -1), 0, V(0.1, 1.2, -0.2)); for (let i = 0; i < 60; i++) { ctx.now += STEP; flight.step(STEP); if (flight.rounds[0].live === 'stuck') return flight.rounds[0].shake } return -1 }
    expect(shake(-0.45)).toBe(0); expect(shake(-1.5)).toBeGreaterThan(0.2); expect(shake(-1.5)).toBeLessThan(0.6); expect(shake(-4)).toBeGreaterThan(0.9)
  })
  it('the harpoon stops in the last body it can go through', () => {
    const { dummies, pins, flight, go } = launch('harpoon', Array.from({ length: 8 }, (_, i) => V(0, 0, -3 - i))); go()
    expect(dummies.list.filter(d => took(d) > 0)).toHaveLength(6); expect(pins[0][0]).toBe(5); expect(flight.rounds[0].live).toBe('stuck')
  })
  it('no speed takes one through a wall as thin as a sheet, or past a body', () => {
    for (const speed of [30, 200, 2000]) {
      const { dummies, flight, gun, go } = launch('harpoon', [V(0, 0, -3), V(0, 0, -12)], -8, 0.002); go(undefined, { ...gun, feel: { ...gun.feel, flight: { speed, drop: 0 } } })
      expect(took(dummies.list[0]), `${speed} m/s`).toBeGreaterThan(0); expect(took(dummies.list[1])).toBe(0); expect(flight.rounds[0].at.z).toBeCloseTo(-8.06, 1)
    }
  })
  it('the flare drops, goes up once and hurts less further out', () => {
    const { dummies, blasts, hurt, flight, go } = launch('flare', [V(-0.6, 0, -9.4), V(2.2, 0, -9.4), V(5, 0, -9.4)], -10); go()
    expect(blasts).toHaveLength(1); expect(took(dummies.list[0])).toBeGreaterThan(took(dummies.list[1])); expect(took(dummies.list[1])).toBeGreaterThan(0); expect(took(dummies.list[2])).toBe(0); expect(hurt).toEqual([]); expect(flight.rounds[0].live).toBe('no')
  })
  it('the flare hardly shakes the view, for the room is bright red then: least from far away', () => {
    const shaken = (wall: number) => { const { ctx, go } = launch('flare', [], wall), by: number[] = [], shake = ctx.player.shake.bind(ctx.player); ctx.player.shake = (amount, seconds) => { by.push(amount); shake(amount, seconds) }; go(); expect(by).toHaveLength(1); return by[0]! }
    const near = shaken(-2), far = shaken(-9); expect(near).toBeLessThanOrEqual(0.003); expect(far).toBeLessThan(near); expect(far).toBeGreaterThan(0); expect(shaken(-20)).toBe(0)
  })
  it('the flare hurts who fires it at their own feet, but does not kill', () => {
    const { ctx, hurt, go } = launch('flare', []); go(V(0, -1, -0.6).normalize()); expect(hurt).toHaveLength(1); expect(hurt[0]).toBeGreaterThan(5); expect(ctx.player.health).toBeGreaterThan(65)
  })
  it('never keeps more than its pool', () => { const { flight, gun, ctx } = launch('harpoon', []); for (let i = 0; i < 60; i++) { flight.launch(gun, V(0, 1.3, 0), V(0, 0, -1), 0, V(0, 1, 0)); for (let k = 0; k < 20; k++) { ctx.now += STEP; flight.step(STEP) } } expect(flight.rounds.length).toBeLessThanOrEqual(10); expect(flight.rounds.some(r => r.live === 'flying')).toBe(true) })
})

describe('in the hand', () => {
  async function armed(places: THREE.Vector3[] = [V(0, 0, -4)], wall = -30, rail = 0) {
    const s = range(places, wall, rail), { ctx } = s
    ctx.player = createPlayer(ctx); ctx.weapons = createWeapons(ctx)
    await ctx.player.init(); await ctx.weapons.init(); ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
    const run = (seconds: number) => { for (let i = Math.round(seconds / STEP); i > 0; i--) { ctx.now += STEP; ctx.player.step(STEP); ctx.weapons.step(STEP) } }
    return { ...s, run, w: ctx.weapons }
  }
  it('starts a run with the sidearm', async () => { const { w } = await armed(); expect(w.slots).toEqual([{ id: 'sidearm', mag: 9, reserve: 72 }, null]); expect(w.has('sidearm')).toBe(true) })
  it('puts the cleaver in hand and a loaded Gullscare in reserve only for practice', async () => {
    const { ctx, keys, run, w } = await armed(), swaps: string[] = []
    const arm = ctx.scene.getObjectByName('gun in hand')!.children[0]
    const visible = () => arm.children.filter(o => o.visible).map(o => o.name)
    ctx.bus.on('weapon:swap', e => swaps.push(e.to))
    ctx.practice = true; w.reset()
    expect(w.active).toBe(0); expect(visible()).toEqual(['cleaver'])
    expect(w.slots).toMatchObject([{ id: 'cleaver' }, { id: 'pump', mag: 2, reserve: 42 }])
    keys.tap('swap'); run(1); w.frame(STEP, 1)
    expect(visible()).toEqual(['pump'])
    keys.tap('fire'); run(STEP); expect(w.slots[1]!.mag).toBe(1)
    w.reset(); expect(w.active).toBe(0); expect(w.slots[1]!.mag).toBe(2)
    ctx.practice = false; w.reset()
    expect(w.slots).toEqual([{ id: 'sidearm', mag: 9, reserve: 72 }, null])
    expect(visible()).toEqual(['sidearm']); expect(swaps).toEqual(['pump'])
  })
  it('keeps the light of the flare in the scene in the menu too, dark, so that no shader is built again at the start of a run', async () => {
    const { ctx, keys, run, w } = await armed(), light = ctx.scene.getObjectByName('flare light') as THREE.PointLight, seen = () => { for (let o: THREE.Object3D | null = light; o; o = o.parent) if (!o.visible) return false; return true }
    expect(seen()).toBe(true); expect(light.intensity).toBe(0)
    w.give('flare'); run(1); keys.tap('fire'); run(STEP * 2); w.frame(STEP, 1); expect(light.intensity).toBeGreaterThan(5)
    ctx.bus.emit('screen', { screen: 'menu', from: 'pause' }); expect(seen()).toBe(true); expect(light.intensity).toBe(0); expect(ctx.scene.getObjectByName('rounds in flight')!.visible).toBe(false)
  })
  it('fires in the step of the click, from the eye, at what is in the middle', async () => {
    const { ctx, keys, run, dummies, w } = await armed(), fired: number[] = []
    ctx.bus.on('weapon:fire', e => { fired.push(ctx.now); expect(e.origin.y).toBeCloseTo(1.65, 3) }); keys.press('aim'); run(0.5); expect(w.aiming).toBe(1)
    keys.look.pitch = -0.1; keys.press('fire'); const t = ctx.now; run(STEP)
    expect(fired).toEqual([t + STEP]); expect(dummies.list[0].took).toEqual([{ part: 'torso', amount: 34 }]); expect(w.slots[0]!.mag).toBe(8)
  })
  it('tells the muzzle where the frame of the shot draws it, kick and all, so that the flash sits on the barrel', async () => {
    const { ctx, keys, run, w } = await armed(), told = V(0, 0, 0), drawn = V(0, 0, 0), show = () => { ctx.player.frame(STEP, 1); w.frame(STEP, 1) }
    ctx.bus.on('weapon:fire', e => told.copy(e.muzzle)); const glare = ctx.scene.getObjectByName('glare')!
    for (const id of Object.keys(GUNS) as (keyof typeof GUNS)[]) for (const aimed of [false, true]) {
      keys.clear(); ctx.player.reset(); w.reset(); if (id !== 'sidearm') w.give(id); if (aimed) keys.press('aim'); for (let i = 0; i < 150; i++) { run(STEP); show() }
      keys.press('fire'); run(STEP); show(); ctx.scene.updateMatrixWorld(true)
      expect(told.distanceTo(glare.getWorldPosition(drawn)), `${id}${aimed ? ' aimed' : ''}`).toBeLessThan(0.012)
    }
  })
  it('the sights of the flare gun bring nothing closer, those of the others do', async () => {
    // Measured, tools/flashes.mjs next to the boiler at 768 x 480: the zoom of 1.15 going down for the reload and up again was half of what flashed red.
    const { ctx, keys, run, w } = await armed([]), wide = () => { ctx.player.frame(STEP, 1); w.frame(STEP, 1); return ctx.camera.fov }
    for (const id in GUNS) {
      keys.clear(); ctx.player.reset(); w.reset(); if (id !== 'sidearm') w.give(id); run(1.5); const hip = wide(); keys.press('aim'); run(1); const closer = hip - wide(); expect(w.aiming).toBe(1)
      if (id === 'flare') expect(Math.abs(closer)).toBeLessThan(0.01); else expect(closer, id).toBeGreaterThan(3)
    }
  })
  it('follows the setting for fewer flashes: no glare, a flare that burns quietly, no kick, the flash still on the barrel, and all of it back with the setting off', async () => {
    const { ctx, keys, run, w } = await armed([]), show = () => { ctx.player.frame(STEP, 1); w.frame(STEP, 1) }, glare = ctx.scene.getObjectByName('glare') as THREE.Mesh, light = ctx.scene.getObjectByName('flare light') as THREE.PointLight
    const told = V(0, 0, 0), drawn = V(0, 0, 0), aim = V(0, 0, 0), high = () => ctx.player.look(aim).y; ctx.bus.on('weapon:fire', e => told.copy(e.muzzle))
    const shot = (id: string, fewer: boolean, aimed = false) => {
      ctx.settings.fewerFlashes = fewer; keys.clear(); ctx.player.reset(); w.reset(); if (id !== 'sidearm') w.give(id); if (aimed) keys.press('aim'); for (let i = 0; i < 150; i++) { run(STEP); show() }
      const rest = high(), wide = ctx.camera.fov; keys.press('fire'); run(STEP); keys.release('fire'); show(); ctx.scene.updateMatrixWorld(true); const off = told.distanceTo(glare.getWorldPosition(drawn)), closer = 1 - Math.tan(ctx.camera.fov * Math.PI / 360) / Math.tan(wide * Math.PI / 360)
      const bright = glare.scale.x, up = high() - rest, lamp: number[] = []; for (let i = 0; i < 90; i++) { run(STEP); show(); lamp.push(light.intensity) }
      return { off, bright, up, closer, lamp }
    }
    for (const id in GUNS) {
      const was = shot(id, false), calm = shot(id, true), again = shot(id, false); expect(calm.bright, id).toBeLessThan(0.001); expect(calm.off, id).toBeLessThan(0.012); if (id !== 'harpoon') expect(was.bright, id).toBeGreaterThan(0.02)
      expect(calm.up, id).toBeCloseTo(0, 6); expect(calm.closer, id).toBeCloseTo(0, 6); expect(again.bright).toBeCloseTo(was.bright, 6); expect(was.up, id).toBeGreaterThan(0.001); expect(again.up).toBeCloseTo(was.up, 6)
      const quiet = shot(id, true, true); expect(quiet.up, `${id} aimed`).toBeCloseTo(0, 6); expect(quiet.closer, `${id} aimed`).toBeCloseTo(0, 6); expect(quiet.off, `${id} aimed`).toBeLessThan(0.012)
      if (id !== 'flare') continue
      // Once lit it may only get darker, or a little brighter where it bursts, once.
      const rises = (l: number[]) => l.filter((x, i) => i && x > l[i - 1]! + 1e-6).length; expect(Math.max(...calm.lamp)).toBeLessThan(20); expect(rises(calm.lamp)).toBeLessThanOrEqual(2); expect(Math.max(...was.lamp)).toBeGreaterThan(60); expect(rises(was.lamp)).toBeGreaterThan(5)
    }
  })
  describe('the kick', () => {
    /** Frame by frame: how far back the gun is, in metres, and how high its muzzle stands in the picture, in % of its height. */
    async function range60(id: keyof typeof GUNS & string, aimed: boolean, wall = -30, rail = 0, fewer = false) {
      const { ctx, keys, run, w } = await armed([], wall, rail); ctx.settings.fewerFlashes = fewer; const arm = ctx.scene.getObjectByName('gun in hand')!.children[0], glare = ctx.scene.getObjectByName('glare')!, at = V(0, 0, 0)
      if (id !== 'sidearm') w.give(id); if (aimed) keys.press('aim')
      const look = () => { glare.getWorldPosition(at).applyMatrix4(ctx.camera.matrixWorldInverse); return { back: arm.position.z, up: at.y / -at.z / Math.tan(ctx.camera.fov * Math.PI / 360) * 50 } }
      const frame = () => { run(STEP); keys.input.pressed('fire'); ctx.player.frame(STEP, 1); w.frame(STEP, 1); ctx.scene.updateMatrixWorld(true); return look() }
      for (let i = 0; i < 150; i++) frame()
      const rest = look(), more = () => { const l = frame(); return { back: l.back - rest.back, up: l.up - rest.up } }
      return { ctx, keys, w, more }
    }
    for (const id in GUNS) it(`of the ${id} is there on the frame of the click, and is seen`, async () => {
      for (const aimed of [false, true]) {
        const { keys, more } = await range60(id, aimed); keys.tap('fire'); const seen = Array.from({ length: 12 }, more), back = seen.map(l => l.back), up = seen.map(l => l.up)
        expect(back[0], `aimed ${aimed}`).toBeGreaterThan(Math.max(...back) * 0.8); expect(up[0], `aimed ${aimed}`).toBeGreaterThan(Math.max(...up) * 0.5)
        expect(Math.max(...back)).toBeGreaterThan(aimed ? 0.013 : 0.018); expect(Math.max(...up)).toBeGreaterThan(aimed ? 1 : 2.7)
      }
    })
    for (const id of ['sidearm', 'carbine', 'smg', 'lmg'] as const) it(`of the ${id} is there with every shot of a burst, at a wall as well, and the sights stay on what is aimed at`, async () => {
      for (const wall of [-30, -0.5]) for (const aimed of [false, true]) {
        const { ctx, keys, more } = await range60(id, aimed, wall), clicks: { by: number; up: number }[] = []; let shots = 0, was = more(), n = 0; ctx.bus.on('weapon:fire', () => { shots++ })
        for (let i = 0; i < 240 && shots < 14; i++) { ctx.weapons.slots[ctx.weapons.active]!.mag = 9; if (GUNS[id].stats.auto) keys.press('fire'); else keys.tap('fire'); const now = more(); if (shots > n) { n = shots; clicks.push({ by: now.back - was.back, up: was.up }) } was = now }
        const say = `wall ${wall} aimed ${aimed}: ${clicks.map(c => (c.by * 1000).toFixed(0))}`; expect(clicks.length, say).toBe(14)
        for (const c of clicks) { expect(c.by, say).toBeGreaterThan(clicks[0]!.by * 0.6); expect(c.by, say).toBeGreaterThan(aimed ? 0.005 : wall > -1 ? 0.008 : 0.014) }
        if (aimed && wall < -1) for (const c of clicks) expect(Math.abs(c.up), say).toBeLessThan(1.5)
        // Not without end: the gun does not wander out of the picture or into the eye.
        expect(was.back, say).toBeLessThan(0.07); keys.release('fire'); for (let i = 0; i < 45; i++) was = more(); expect(Math.abs(was.back), say).toBeLessThan(0.004)
      }
    })
    /** All the guns hang there, only one is to be seen. */
    const inHand = (scene: THREE.Object3D, id: string) => { const gun = scene.getObjectByName('gun in hand')!.children[0]!.children.find(c => c.name === id)!; expect(gun.visible, id).toBe(true); return gun }
    /** Where gun, its parts and the view are, step by step, with somebody at the trigger or not. */
    const poses = async (id: string, aimed: boolean, level: number, fewer: boolean, fires: boolean, wall = -30) => {
      const { ctx, keys, more } = await range60(id, aimed, wall, 0, fewer); for (let i = 0; i < level; i++) ctx.weapons.overhaul!(id, 2); for (let i = 0; i < 240; i++) more() // by then the hand has turned the new ring to the light
      const gun = inHand(ctx.scene, id), parts: THREE.Object3D[] = [], arm = ctx.scene.getObjectByName('gun in hand')!.children[0]!, seen: number[][] = [], c = ctx.camera; let shots = 0
      // The invisible flash marker selects a bore. Nothing on the gun travels with it.
      gun.traverse(o => { if (id !== 'pump' || o.name !== 'muzzle') parts.push(o) }); ctx.bus.on('weapon:fire', () => { shots++ })
      for (let i = 0; i < 100; i++) {
        ctx.weapons.slots[ctx.weapons.active]!.mag = id === 'pump' ? 2 : 5; if (fires) { if (GUNS[id].stats.auto) keys.press('fire'); else keys.tap('fire') } more()
        const at = [c.fov]; for (const o of [arm, c, ...parts]) at.push(o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z); seen.push(at)
      }
      return { seen, shots }
    }
    const furthest = (a: number[][], b: number[][]) => Math.max(...a.map((at, i) => Math.max(...at.map((x, k) => Math.abs(x - b[i]![k]!)))))
    for (const id in GUNS) it(`moves neither the ${id} nor a part of it nor the view with fewer flashes, and all three in normal play`, async () => {
      for (const aimed of [false, true]) for (const level of [0, 3]) for (const wall of id === 'flare' ? [-30] : [-30, -0.5]) { // right in front of a wall the flare hurts whoever fires it
        const calm = await poses(id, aimed, level, true, true, wall), idle = await poses(id, aimed, level, true, false, wall), say = `aimed ${aimed}, level ${level}, wall ${wall}`
        expect(calm.shots, say).toBeGreaterThan(1); expect(idle.shots, say).toBe(0); expect(furthest(calm.seen, idle.seen), say).toBeLessThan(1e-4)
      }
      const full = await poses(id, false, 0, false, true), idle = await poses(id, false, 0, false, false); expect(furthest(full.seen, idle.seen)).toBeGreaterThan(0.05)
      const part = (p: typeof full) => p.seen.map(at => at.slice(13)); if (id !== 'harpoon' && id !== 'pump') expect(furthest(part(full), part(idle)), 'its parts').toBeGreaterThan(0.002)
    })
    it('of the lever draws its bolt back with the stroke, and leaves it shut with fewer flashes', async () => {
      const stroke = async (fewer: boolean) => { const { ctx, keys, more } = await range60('lever', false, -30, 0, fewer), bolt = inHand(ctx.scene, 'lever').getObjectByName('bolt')!, home = bolt.position.z; keys.tap('fire'); let far = 0; for (let i = 0; i < 90; i++) { more(); far = Math.max(far, bolt.position.z - home) } return { far, left: bolt.position.z - home } }
      const full = await stroke(false), calm = await stroke(true); expect(full.far).toBeCloseTo(0.02, 3); expect(full.left).toBeCloseTo(0, 5); expect(calm.far).toBeLessThan(0.0001)
    })
    it('changes with the setting in the middle of a run', async () => {
      const { ctx, keys, more } = await range60('lmg', false), burst = () => { const by: number[] = []; let shots = 0, was = more(); const off = ctx.bus.on('weapon:fire', () => { shots++ }) as unknown; for (let i = 0; i < 60; i++) { ctx.weapons.slots[ctx.weapons.active]!.mag = 9; keys.press('fire'); const n = shots, now = more(); if (shots > n) by.push(now.back - was.back); was = now } if (typeof off === 'function') off(); keys.release('fire'); for (let i = 0; i < 120; i++) more(); return Math.min(...by) }
      const full = burst(); ctx.settings.fewerFlashes = true; expect(burst()).toBeLessThan(full * 0.01); ctx.settings.fewerFlashes = false; expect(burst()).toBeCloseTo(full, 3)
    })
    it('counts the shots with fewer flashes as well, so that the next one after the setting goes off is not the first of a burst', async () => {
      const second = async (fewer: boolean) => {
        const { ctx, keys, more } = await range60('lmg', false, -30, 0, fewer), blows: number[] = [], me = ctx.player as Body, punch = me.punch.bind(me); let shots = 0; ctx.bus.on('weapon:fire', () => { shots++ })
        me.punch = (by, tilt) => { blows.push(by); punch(by, tilt) }; keys.press('fire'); while (shots < 1) more(); ctx.settings.fewerFlashes = false; while (shots < 2) more(); return blows.at(-1)!
      }
      const usual = await second(false); expect(usual).toBeGreaterThan(0); expect(await second(true)).toBeCloseTo(usual, 6)
    })
    it('leaves the Distress Call where it is with fewer flashes while its fire burns, though whoever fired is past the rail that held it back', async () => {
      const path = async (fewer: boolean, away: boolean) => {
        const { ctx, keys, more } = await range60('flare', true, -30, 1.63, fewer), arm = ctx.scene.getObjectByName('gun in hand')!.children[0]!, health = ctx.player.health, seen: THREE.Vector3[] = []
        keys.tap('fire'); more(); expect(ctx.player.health, 'it went off on the rail').toBeLessThan(health); if (away) ctx.player.position.z += 1
        for (let i = 0; i < 120; i++) { more(); seen.push(arm.position.clone()) } return seen // two seconds, and the reload begins in them
      }
      const furthest = async (fewer: boolean) => { const stay = await path(fewer, false), gone = await path(fewer, true); return Math.max(...stay.map((at, i) => at.distanceTo(gone[i]!))) }
      expect(await furthest(true)).toBeLessThan(0.002); expect(await furthest(false)).toBeGreaterThan(0.05)
    })
    it('does not swing a gun in and out when the recoil lifts the view onto a thin rail, and pulls it in for whoever looks at the rail', async () => {
      for (const id of ['pump', 'lmg', 'smg', 'sidearm'] as const) for (const aimed of [false, true]) {
        const eye = V(0, 0, 0), way = V(0, 0, 0), burst = async (rail: number) => {
          const { ctx, keys, more } = await range60(id, aimed, -30, rail), path: number[] = []; let hits = 0
          for (let i = 0; i < 150; i++) { ctx.weapons.slots[ctx.weapons.active]!.mag = 5; if (GUNS[id].stats.auto) keys.press('fire'); else keys.tap('fire'); const l = more(); path.push(l.back, l.up); if (ctx.world.ray(ctx.player.eye(eye), ctx.camera.getWorldDirection(way), 1)) hits++ }
          return { path, hits }
        }
        // Just above the middle of the view: 1.65 m is the height of the eye, and the first shot lifts the view by half a degree to three.
        const held = await burst(1.653), free = await burst(0), say = `${id} aimed ${aimed}`
        expect(free.hits, say).toBe(0); expect(held.hits, say).toBeGreaterThan(3); expect(held.path, say).toEqual(free.path)
        const near = await range60(id, aimed, -30, 1.63), open = await range60(id, aimed); const at = (r: typeof near) => r.ctx.scene.getObjectByName('gun in hand')!.children[0]!.position.z
        expect(at(near) - at(open), say).toBeGreaterThan(0.05)
      }
    })
    it('takes a gun that a wall holds back out of the sights, so that the eye is not behind or inside it', async () => {
      for (const id in GUNS) {
        const place = async (wall: number) => { const { ctx } = await range60(id, true, wall); expect(ctx.weapons.aiming, id).toBe(1); return ctx.scene.getObjectByName('gun in hand')!.children[0]!.position.x }
        expect(Math.abs(await place(-30)), id).toBeLessThan(0.02); expect(await place(-0.5), id).toBeGreaterThan(0.08)
      }
    })
    it('is no string of flashes on a ribbed barrel or a polished one: the streaks of the lamp for the gun go down at a wall, and everywhere with fewer flashes', async () => {
      const seen = async (wall: number, fewer = true) => { const { more } = await range60('lmg', false, wall, 0, fewer), m = new THREE.MeshStandardMaterial(), shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; onScreen(m, false); m.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, null!); more(); expect(shader.fragmentShader).toContain('gunGloss * (4.0'); return shader.uniforms.gunGloss!.value as number }
      expect(await seen(-30, false)).toBe(1); expect(await seen(-0.4, false)).toBeCloseTo(0.8, 2); for (const wall of [-30, -0.4]) expect(await seen(wall)).toBeLessThan(0.35)
    })
    it('of the smg stays pressed into the shoulder for as long as a burst lasts, and comes back to rest after it', async () => {
      for (const aimed of [false, true]) {
        const { ctx, keys, more } = await range60('smg', aimed); let shots = 0, was = more(), n = 0; ctx.bus.on('weapon:fire', () => { shots++ }); const before: number[] = []
        for (let i = 0; i < 90 && shots < 8; i++) { keys.press('fire'); const now = more(); if (shots > n) { n = shots; before.push(was.back) } was = now }
        expect(shots, `aimed ${aimed}`).toBe(8); if (!aimed) expect(before[7], 'held in the shoulder').toBeGreaterThan(0.004)
        keys.release('fire'); for (let i = 0; i < 30; i++) was = more(); expect(Math.abs(was.back)).toBeLessThan(0.0015)
      }
    })
    it('moves the picture closer for a blink, turns nothing, and is off when shaking is', async () => {
      for (const shake of [1, 0]) {
        const { ctx, w, keys, run } = await armed([]), wide = () => { ctx.player.frame(STEP, 1); w.frame(STEP, 1); return ctx.camera.fov }
        w.give('pump'); ctx.settings.shake = shake; for (let i = 0; i < 90; i++) { run(STEP); wide() }
        const before = wide(); keys.tap('fire'); run(STEP); const hit = wide()
        if (shake) { expect(hit).toBeLessThan(before * 0.985); expect(hit).toBeGreaterThan(before * 0.93); expect(Math.abs(ctx.camera.rotation.z)).toBeGreaterThan(0.002) } else { expect(hit).toBeCloseTo(before, 3); expect(ctx.camera.rotation.z).toBeCloseTo(0, 9) }
        for (let i = 0; i < 20; i++) { run(STEP); wide() } expect(wide()).toBeCloseTo(before, 0)
      }
    })
    it('gives the pistol a short stop on a body, a deeper one on a kill and none on a miss', async () => {
      const { ctx, keys, run, dummies } = await armed([V(0, 0, -3)])
      const stops: number[] = []
      ctx.fx.hitStop = t => stops.push(t)
      dummies.list[0].health = 150
      keys.press('aim'); run(1)
      for (let i = 0; i < 3; i++) { keys.tap('fire'); run(0.45) }
      expect(dummies.list[0].took).toHaveLength(2)
      expect(stops).toHaveLength(2)
      expect(stops[0]).toBeGreaterThan(0.01)
      expect(stops[0]).toBeLessThan(STEP)
      expect(stops[1]).toBeGreaterThan(3 * STEP)
      expect(stops[1]).toBeLessThan(4 * STEP)
    })
    it('holds the picture on a kill, longer for a slow gun, and not at every kill of a fast one', async () => {
      const longest: Record<string, number> = {}
      for (const id of ['pump', 'lever', 'smg'] as const) {
        const { ctx, w } = await armed([]), holds: number[] = []; ctx.fx.hitStop = s => { holds.push(s) }; if (!w.has(id)) w.give(id)
        const hit = (lethal: boolean) => ctx.bus.emit('zombie:hit', { id: 1, part: 'torso', damage: 10, point: V(0, 1, -3), dir: V(0, 0, -1), weapon: id, lethal })
        hit(false); if (id === 'smg') expect(holds).toEqual([]); else expect(holds[0]).toBeLessThan(0.04)
        holds.length = 0; for (let i = 0; i < 20; i++) { ctx.now += 0.05; hit(true) }
        longest[id] = Math.max(...holds); expect(longest[id]).toBeLessThan(0.1); if (id === 'smg') expect(holds.length).toBeLessThanOrEqual(4)
      }
      expect(longest.pump).toBeGreaterThan(longest.smg * 1.8); expect(longest.lever).toBeGreaterThan(longest.smg * 1.8)
    })
  })
  it('moves the parts of a gun and never takes the gun itself for one of them', async () => {
    for (const id of Object.keys(GUNS)) { const m = assemble(blocks(id), HOLDS[id]); expect(m.parts.size, id).toBeGreaterThan(1); for (const [name, p] of m.parts) expect(p.node, `${id} ${name}`).not.toBe(m.root) }
  })
  for (const id of ['lever']) for (const aimed of [false, true]) it(`works the ${id} of the ${id}${aimed ? ', aimed' : ''} after a shot and keeps the gun out of the view`, async () => {
    const { ctx, keys, run, w } = await armed(), show = () => { ctx.player.frame(STEP, 1); w.frame(STEP, 1); ctx.scene.updateMatrixWorld(true) }
    w.give(id); if (aimed) keys.press('aim'); for (let i = 0; i < 150; i++) { run(STEP); show() }
    const gun = ctx.scene.getObjectByName('gun in hand')!.children[0]!.children.find(c => c.name === id)!, part = gun.children.map(c => c.getObjectByName(id)).find(o => o)!
    const ahead = () => V(0, 0, -1).applyQuaternion(gun.getWorldQuaternion(new THREE.Quaternion())), rest = ahead(), home = part.position.clone(), turn = part.rotation.x
    keys.press('fire'); run(STEP); keys.release('fire'); show()
    let worst = 0, moved = 0
    for (let t = 0; t < 1.1; t += STEP) {
      run(STEP); show()
      if (t > 0.2) worst = Math.max(worst, ahead().angleTo(rest) * 180 / Math.PI)
      moved = Math.max(moved, part.position.distanceTo(home) / 0.08, Math.abs(part.rotation.x - turn) / 0.8)
    }
    expect(moved).toBeGreaterThan(1); expect(worst).toBeLessThan(12)
  })
  describe('its own character', () => {
    const all = Object.keys(GUNS) as (keyof typeof GUNS & string)[]
    it('no two magazines go out and in to the same rhythm, and no reload takes longer than it says', () => {
      const beats = all.flatMap(id => { const { stats, feel: { reload: r } } = GUNS[id]; return r.kind === 'mag' ? [{ id, out: r.out / stats.reload, in: r.in / stats.reload }] : [] }); expect(beats).toHaveLength(6)
      for (const a of beats) for (const b of beats) if (a.id < b.id) expect(Math.max(Math.abs(a.out - b.out), Math.abs(a.in - b.in)), `${a.id} and ${b.id}`).toBeGreaterThan(0.08)
    })
    for (const id in GUNS) for (const empty of [true, false]) it(`the ${id} says once and clearly when it is ready${empty ? ', from empty' : ''}`, async () => {
      if (GUNS[id].stats.mag === 1 && !empty) return
      const { ctx, keys, run, w } = await armed([]), show = () => { ctx.player.frame(STEP, 1); w.frame(STEP, 1) }, kind = GUNS[id].feel.reload.kind; if (id !== 'sidearm') w.give(id)
      let told: string[] = [], over = false; ctx.bus.on('weapon:reload', e => { if (e.stage === 'done') over = true; else if (e.stage !== 'start') told.push(e.stage) })
      for (let i = 0; i < 90; i++) { run(STEP); show() }
      if (id === 'pump') ctx.bus.on('weapon:handle', e => { if (e.what === 'throw') told.push('lock') })
      w.slots[w.active]!.mag = empty ? 0 : Math.max(1, GUNS[id].stats.mag - 2); keys.tap('reload')
      const nods: { stages: string[]; by: number }[] = []; let fov = ctx.camera.fov
      for (let i = 0; i < 60 * 9 && !over; i++) { told = []; run(STEP); show(); if (told.length) nods.push({ stages: told, by: fov - ctx.camera.fov }); fov = ctx.camera.fov }
      const ready = id === 'pump' ? 'lock' : kind === 'mag' && !empty && id !== 'sidearm' ? 'in' : 'rack', most = nods.reduce((a, b) => b.by > a.by ? b : a)
      expect(over).toBe(true); expect(most.stages).toContain(ready); expect(most.by).toBeGreaterThan(0.25); expect(nods.filter(n => n.stages.includes(ready))).toHaveLength(1); for (const n of nods) if (n !== most) expect(n.by, n.stages[0]).toBeLessThan(most.by * 0.4)
      const { out, in: into, ready: last } = HOLDS[id].blows, size = (b: readonly number[]) => Math.hypot(b[0] * 2, b[1], b[2] * 0.6); expect(size(last)).toBeGreaterThan(Math.max(size(out), size(into)) * 1.35)
    })
    it('the aim comes back in its own time, and for the two that reward a calm finger before the next shot', async () => {
      const back: Record<string, number> = {}
      for (const id of all) {
        const { ctx, keys, run, w } = await armed([]), dir = V(0, 0, 0), up = () => ctx.player.look(dir).y; if (id !== 'sidearm') w.give(id); run(1.5)
        keys.tap('fire'); run(STEP); const most = up(); let t = STEP; while (up() > most * 0.1 && t < 3) { run(STEP); t += STEP } back[id] = t
      }
      expect(back.sidearm).toBeLessThan(60 / GUNS.sidearm.stats.rpm + STEP); expect(back.carbine).toBeLessThan(60 / GUNS.carbine.stats.rpm + STEP)
      expect(back.lmg).toBeGreaterThan(back.smg * 1.4); expect(back.pump).toBeGreaterThan(back.sidearm * 2.5); expect(back.lever).toBeGreaterThan(back.carbine * 2.5)
    })
    it('the last round throws harder, and the two automatic guns fall forward after it', async () => {
      for (const id of ['sidearm', 'carbine', 'smg', 'lmg', 'pump', 'lever'] as const) {
        const thrown = async (mag: number) => {
          const { ctx, keys, run, w } = await armed([]), arm = ctx.scene.getObjectByName('gun in hand')!.children[0]; if (id !== 'sidearm') w.give(id)
          const show = () => { run(STEP); ctx.player.frame(STEP, 1); w.frame(STEP, 1) }; for (let i = 0; i < 90; i++) show(); w.slots[w.active]!.mag = mag; w.slots[w.active]!.reserve = 0
          const rest = arm.position.z, seen: number[] = []; keys.tap('fire'); for (let i = 0; i < 16; i++) { show(); seen.push(arm.position.z - rest) } return { most: Math.max(...seen.slice(0, 4)), least: Math.min(...seen) }
        }
        const usual = await thrown(5), last = await thrown(1); expect(last.most, id).toBeGreaterThan(usual.most * 1.1); expect(last.most, id).toBeLessThan(usual.most * 1.35)
        if (GUNS[id].stats.auto) expect(last.least, id).toBeLessThan(usual.least - 0.004)
      }
    })
    it('Gullscare kicks to opposite sides and the lever always to the left', () => { const [left, right] = GUNS.pump.feel.pattern; expect(left[1]).toBeLessThan(-0.3); expect(right[1]).toBeGreaterThan(0.3); for (const [, yaw] of GUNS.lever.feel.pattern) expect(yaw).toBeGreaterThan(0.3) })
  })
  it('leaves no smoke hanging in the picture when the run is over', async () => {
    const { ctx, keys, run, w } = await armed([]), dye = (ctx.scene.getObjectByName('smoke') as THREE.Mesh).geometry.attributes.color, thick = () => { let sum = 0; for (let i = 0; i < dye.count; i++) sum += dye.getW(i); return sum }
    w.give('pump'); for (let i = 0; i < 90; i++) { run(STEP); w.frame(STEP, 1) } keys.tap('fire'); for (let i = 0; i < 20; i++) { run(STEP); ctx.player.frame(STEP, 1); w.frame(STEP, 1) } expect(thick()).toBeGreaterThan(0.5)
    ctx.bus.emit('screen', { screen: 'over', from: 'play' }); expect(thick()).toBe(0)
  })
  it('opens the cone with moving and firing, and closes it again', async () => {
    const { keys, run, w } = await armed(); run(0.5); const rest = w.spread; keys.press('fire'); run(STEP); expect(w.spread).toBeGreaterThan(rest); keys.clear(); run(1); expect(w.spread).toBeCloseTo(rest, 6)
    keys.input.move.y = 1; run(0.5); expect(w.spread).toBeGreaterThan(rest); keys.press('aim'); run(0.5); expect(w.spread).toBeLessThan(0.002)
  })
  it('does nothing while both hands are busy, and drops a reload that has only begun', async () => {
    const { keys, run, w } = await armed(); keys.press('fire'); run(0.2); keys.clear(); keys.tap('reload'); run(0.12); expect(w.reloading).toBeGreaterThan(0)
    w.setBusy(true); keys.press('fire'); run(1); expect(w.reloading).toBe(0); expect(w.slots[0]).toMatchObject({ mag: 8, reserve: 72 }); keys.clear(); w.setBusy(false); run(0.5); keys.press('fire'); run(STEP); expect(w.slots[0]!.mag).toBe(7)
  })
  it('a gun that is owned is filled up, not taken twice, and ammo for another gun leaves a reload alone', async () => {
    const { keys, run, w } = await armed(); keys.press('fire'); run(0.2); keys.clear(); w.give('sidearm'); expect(w.slots).toEqual([{ id: 'sidearm', mag: 9, reserve: 72 }, null])
    keys.press('fire'); run(0.2); keys.clear(); keys.tap('reload'); run(0.3); w.refill('smg'); expect(w.reloading).toBeGreaterThan(0)
  })
  it('has a stand-in with every part for all eight, and each kills on the first tide with at most four shots to the chest', async () => {
    const { w } = await armed(); expect(Object.keys(GUNS)).toHaveLength(8)
    for (const id in GUNS) { const s = w.stats[id], m = w.model(id); expect(m.getObjectByName('muzzle'), id).toBeDefined(); expect(m.getObjectByName('right')).toBeUndefined(); expect(new THREE.Box3().setFromObject(m).getSize(V(0, 0, 0)).length()).toBeGreaterThan(0.2); expect(Math.ceil(90 / (s.damage * s.pellets))).toBeLessThanOrEqual(4) }
  })
  it('a shot in the middle of loading a round sends the left hand back from there, not in one frame', async () => {
    for (const id of ['pump', 'lever'] as const) {
      const { ctx, keys, run, w } = await armed(), step = () => { run(STEP); ctx.player.frame(STEP, 1); w.frame(STEP, 1) }, r = GUNS[id].feel.reload
      w.give(id); for (let i = 0; i < 90; i++) step()
      const gun = ctx.scene.getObjectByName('gun in hand')!.children[0]!.children.find(c => c.name === id)!, left = gun.getObjectByName('left')!, pinch = gun.getObjectByName('pinch')!, rest = left.position.clone()
      expect(left.visible && !pinch.visible).toBe(true)
      w.slots[w.active]!.mag = id === 'pump' ? 1 : 2; keys.tap('reload'); for (let i = Math.round((r.kind === 'single' ? r.open + r.each * 0.4 : 0) * 60); i > 0; i--) step()
      expect(pinch.visible && !left.visible, id).toBe(true)
      if (id === 'pump') {
        const cast = gun.getObjectByName('cast')!
        expect(pinch.position.distanceTo(cast.position)).toBeLessThan(1e-6)
        expect(pinch.quaternion.angleTo(cast.quaternion)).toBeLessThan(1e-6)
      }
      keys.tap('fire'); step()
      if (id === 'pump') {
        expect(pinch.visible && !left.visible).toBe(true)
        for (let i = 0; i < 60; i++) step()
        expect(w.slots[w.active]!.reserve).toBe(41)
      }
      expect(w.slots[w.active]!.mag).toBe(1); expect(left.visible && !pinch.visible).toBe(true)
      if (id === 'pump') { expect(left.position.distanceTo(rest)).toBeLessThan(0.002); continue }
      const first = left.position.distanceTo(rest); expect(first, id).toBeGreaterThan(0.05)
      step(); expect(left.position.distanceTo(rest)).toBeLessThan(first)
      for (let i = 0; i < 90; i++) step(); expect(left.position.distanceTo(rest)).toBeLessThan(0.002)
    }
  })
  it('a hand never jumps while a reload goes from one stage to the next', () => {
    // What it holds is part of where it is: each grip counts as 30 cm to a side of its own.
    const at = (id: string, stage: string, part: number, empty: boolean) => { const v = [0, 0, 0], far = new Map<string, number>(); MOVES[id]({ stage, part, empty, since: 9, mag: empty ? 0 : 3, interval: 0.1, cycle: 0 }, { gun: pose(), hide() {}, swap() {}, open() {}, spin() {}, hold(hand, grip, k) { if (hand === 'left') far.set(grip, k * 0.3) }, part(name, x = 0, y = 0, z = 0) { if (name === 'left') { v[0] += x; v[1] += y; v[2] += z } } }); return { distanceTo: (o: { v: number[]; far: Map<string, number> }) => Math.hypot(...v.map((a, i) => a - o.v[i]), ...[...new Set([...far.keys(), ...o.far.keys()])].map(g => (far.get(g) ?? 0) - (o.far.get(g) ?? 0))), v, far } }
    for (const [id, gun] of Object.entries(GUNS)) {
      const steps = gun.feel.reload.kind === 'single' ? [['open', 'each'], ['each', 'close']] : gun.feel.reload.rack ? [['out', 'in'], ['in', 'rack'], ['rack', 'end']] : [['out', 'in'], ['in', 'end']]
      for (const [a, b] of steps) expect(at(id, a, 1, true).distanceTo(at(id, b, 0, true)), `${id} ${a} to ${b}`).toBeLessThan(0.05)
      if (gun.feel.reload.kind === 'mag') {
        const partial = gun.feel.reload.alwaysRack ? steps : [['in', 'end']]
        for (const [a, b] of partial) expect(at(id, a, 1, false).distanceTo(at(id, b, 0, false)), `${id} partial ${a} to ${b}`).toBeLessThan(0.05)
      }
    }
  })
  it('chooses repeatable throws without alternating or drawing from the shared dice', async () => {
    const { ctx, run, w, keys } = await armed([]), times: number[] = []
    w.give('pump'); run(1)
    ctx.bus.on('weapon:reload', e => { if (e.stage === 'start') times.push(e.seconds) })
    let draws = 0
    ctx.random = () => { draws++; return 0.5 }
    const series = (seed: number) => {
      ctx.bus.emit('run:start', { seed }); w.refill(); times.length = 0
      for (let i = 0; i < 12; i++) { w.slots[w.active]!.mag = 0; keys.tap('reload'); run(3) }
      return times.slice()
    }
    const normal = series(7)
    expect(normal).toHaveLength(12)
    expect(new Set(normal).size).toBe(2)
    expect(normal.some((v, i) => v === normal[i + 1])).toBe(true)
    expect(series(3)).not.toEqual(normal)
    ctx.settings.fewerFlashes = true
    expect(series(7)).toEqual(normal)
    expect(draws).toBe(0)
  })
  it('says what the hands do between the stages of a reload, once each, and nothing of what they never got to', async () => {
    const wants: Record<string, string> = { sidearm: 'spin', carbine: 'knock', smg: 'knock', lmg: 'knock', harpoon: 'knock', pump: 'throw', lever: 'throw', flare: 'throw' }, flies = ['carbine', 'smg']
    for (const id of Object.keys(GUNS) as (keyof typeof GUNS & string)[]) for (const level of [0, 1]) for (const left of [0, 1]) for (const fast of [false, true]) {
      if (left && GUNS[id].stats.mag < 2) continue
      const { ctx, run, w, keys } = await armed([]), told: string[] = [], name = `${id} ${level} ${left} ${fast}`; if (id !== 'sidearm') w.give(id); if (level) w.overhaul!(id, 1); if (fast) w.setPerks?.(new Set(['quickhands'] as const)); run(3)
      ctx.bus.on('weapon:reload', e => told.push(e.stage)); ctx.bus.on('weapon:handle', e => { expect(e.weapon).toBe(id); told.push(e.what) })
      const reload = (seconds: number) => { told.length = 0; w.slots[w.active]!.mag = left; if (id === 'pump') Object.assign(w.slots[w.active]!, { spent: left ? 1 : 3 }); keys.tap('reload'); run(seconds) }, single = GUNS[id].feel.reload.kind === 'single'
      reload(9); const heard = told.filter(x => ['drop', 'knock', 'spin', 'throw'].includes(x)), drops = id === 'pump' || !left && flies.includes(id)
      expect(heard, name).toEqual(id === 'pump' ? ['knock', 'drop', 'spin', ...left ? [] : ['spin'], 'throw'] : [...drops ? ['drop'] : [], ...level ? [wants[id]] : []]); expect(told.at(-1), name).toBe('done')
      if (drops) expect(told.indexOf('drop'), name).toBeLessThan(told.indexOf('out'))
      if (level) expect(told.indexOf(wants[id]!), name).toBeGreaterThan(told.lastIndexOf('in')); if (level && single && told.includes('rack')) expect(told.indexOf('throw'), name).toBeLessThan(told.indexOf('rack'))
      // Broken off a moment after it began: the magazine is still in.
      if (!single) { reload(STEP * 2); told.length = 0; w.setBusy(true); run(0.5); expect(told, name).toEqual([]) }
    }
  })
  it('climbs with every shot of a burst', () => {
    for (const id of ['smg', 'sidearm', 'lmg', 'carbine'] as const) for (const [p, yaw] of GUNS[id].feel.pattern) { expect(p, id).toBeGreaterThan(0.3); expect(Math.abs(yaw)).toBeLessThan(1.3) }
  })
  it('the same burst climbs the same way every time', async () => {
    const climb = async () => { const { ctx, keys, run, w } = await armed(), out: number[] = [], d = V(0, 0, 0); w.give('smg'); run(1); keys.press('aim'); run(0.4); keys.press('fire'); for (let i = 0; i < 60; i++) { run(STEP); ctx.player.look(d); out.push(d.x, d.y) } return out }
    const a = await climb(); expect(await climb()).toEqual(a)
    // What the shots before the loop throw up together, 0.8 of it behind the sights. The view sinks a little in between, by a sixth in this time.
    const { stats, feel } = GUNS.smg, thrown = feel.pattern.slice(0, feel.loop).reduce((n, [pitch]) => n + pitch, 0) * stats.recoil.pitch * 0.8, most = Math.max(...a.filter((_, i) => i % 2))
    expect(most).toBeGreaterThan(thrown * 0.64); expect(most).toBeLessThan(thrown * 0.8)
  })
  it('swaps, and the new gun has to be up before it fires', async () => {
    const { ctx, keys, run, w } = await armed(), swaps: string[] = []; ctx.bus.on('weapon:swap', e => swaps.push(`${e.from}>${e.to}`)); w.give('lmg'); keys.press('fire'); run(0.6); expect(w.slots[1]!.mag).toBe(90); run(0.5); expect(w.slots[1]!.mag).toBeLessThan(90)
    keys.clear(); keys.tap('swap'); run(STEP); expect(w.active).toBe(0); expect(swaps).toEqual(['sidearm>lmg', 'lmg>sidearm'])
    w.give('pump'); expect(w.slots.map(s => s!.id)).toEqual(['pump', 'lmg'])
  })
  it('the knife lunges at a body in reach and cuts it once, and stops a reload that has only begun', async () => {
    const { ctx, keys, run, dummies, w } = await armed([V(0, 0, -2.4)]), cuts: boolean[] = []; ctx.bus.on('melee', e => cuts.push(e.hit)); keys.press('fire'); run(0.2); keys.clear(); keys.tap('reload'); run(0.12)
    dummies.list[0].took.length = 0; keys.tap('melee'); run(0.6); expect(cuts).toEqual([true]); expect(dummies.list[0].took).toEqual([{ part: 'torso', amount: 160 }]); expect(w.reloading).toBe(0); expect(w.slots[0]).toMatchObject({ mag: 8, reserve: 72 })
    expect(-ctx.player.position.z).toBeGreaterThan(0.5); expect(-ctx.player.position.z).toBeLessThan(1.6) // the blade reaches 0.8 m, so 1.1 m of arm and blade would cut the air
  })
  it('the lunge does not go through a wall, and nobody is cut behind one', async () => {
    const { ctx, keys, run, dummies } = await armed([V(0, 0, -1.9)], -1.2); keys.tap('melee'); run(0.6); expect(dummies.list[0].took).toEqual([]); expect(ctx.player.position.z).toBeGreaterThan(-0.9)
  })
  it('helps to aim with a gamepad, never with the mouse', async () => {
    for (const [device, helps] of [['mouse', false], ['pad', true], ['touch', true]] as const) {
      const { ctx, keys, run } = await armed(); const z = { id: 0, position: V(0.1, 0, -8), yaw: 0, gait: 'walk', state: 'chase', health: 90 }; (ctx.zombies as { list: unknown }).list = [z]
      ctx.input.device = device; keys.input.move.x = 0.3; run(0.1); keys.look.yaw = 0.01; const yaw = ctx.player.yaw; run(STEP); const turned = ctx.player.yaw - yaw
      if (helps) expect(turned).not.toBeCloseTo(0.01, 4); else expect(turned).toBeCloseTo(0.01, 6)
    }
  })
  it('a full crate fills both, and a dead player does not shoot', async () => {
    const { ctx, keys, run, w } = await armed(); keys.press('fire'); run(0.1); w.refill(); expect(w.slots[0]).toMatchObject({ mag: 9, reserve: 72 })
    keys.clear(); ctx.player.hurt(999, V(0, 0, -1)); keys.press('fire'); run(0.5); expect(w.slots[0]!.mag).toBe(9)
  })
})
