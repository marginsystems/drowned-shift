// The arms on the guns they hold, in the real game: what a hand carries does not slip, nothing jumps, and no finger goes through the metal.
import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { STEP, type WeaponId } from '../../src/contract.ts'
import { createPlayer, type Body } from '../../src/player/index.ts'
import { AGAIN, CALL, DRILLED, GAFF, GULL, HORN, HORN_AGAIN, LONG, NET, TALLY, WATCH, WATCH_AGAIN } from '../../src/weapons/drills.ts'
import { SEAT } from '../../src/weapons/gullscare.ts'
import { PAIR, RELEASE, UNLOCK } from '../../src/weapons/twinload.ts'
import { HELDS } from '../../src/weapons/grips.ts'
import { HOLDS } from '../../src/weapons/holds.ts'
import { CUES, SECOND } from '../../src/weapons/moves.ts'
import { GUNS } from '../../src/weapons/table.ts'
import type { Slot } from '../../src/weapons/action.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { through, type Key, type Mark, type Reach } from '../../src/weapons/reach.ts'
import type { Fitted } from '../../src/weapons/arms.ts'
import { GUN_FOV, type Model } from '../../src/weapons/rig.ts'
import { box, createStage } from '../player/room.ts'
import { gltf, skinned } from './files.ts'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), IDS = Object.keys(HELDS).filter(id => id in GUNS) as WeaponId[] /* what cuts has nothing to load: blades.test.ts */, arms = skinned('weapons/arms.glb')

interface Look { reach: Reach; last: Record<'left' | 'right', { keys: readonly Key[] | null; t: number }>; known: Map<string, { model: Model; told: Record<string, Fitted> }> }
async function play(gun: WeaponId, mag: number, level = 0) {
  const s = createStage([box(-30, -1, -60, 30, 0, 30)], [], V(0, 0, 0), 1e6), { ctx, keys } = s; (ctx as { assets: unknown }).assets = { gltf: (path: string) => path === 'weapons/arms.glb' ? arms : gltf(path) }
  const me = ctx.player = createPlayer(ctx) as Body, w = ctx.weapons = createWeapons(ctx); await me.init(); await w.init(); ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  let stage = 'none'; ctx.bus.on('weapon:reload', e => { stage = e.stage })
  const step = (ticks = 1) => { ctx.now += STEP; me.step(STEP); w.step(STEP); if (ticks) { me.frame(ticks * STEP, 1); w.frame(ticks * STEP, 1) } for (const k of ['reload', 'swap', 'melee', 'fire', 'aim'] as const) keys.input.pressed(k) }
  if (gun !== 'sidearm') w.give(gun); for (let i = 0; i < 120; i++) step()
  const slot = w.slots.find(x => x?.id === gun)!; slot.mag = mag; slot.level = level
  const look = ctx.scene.getObjectByName('arms in the game')!.userData as Look, model = look.known.get(gun)!.model
  return { ...s, w, step, slot, look, model, get stage() { return stage } }
}
/** Guns without a reload of their own for the arms: they go down out of the picture for it, with every setting. */
const LOWERED: WeaponId[] = IDS.filter(id => Object.keys(HELDS[id]!.left).length === 1)
/** Every reload there is: from empty and not, as it was bought and overhauled. One that holds a single round is loaded from empty only. */
const WAYS = IDS.flatMap(id => ([[id, true, 0], [id, false, 0], [id, true, 1], [id, false, 1]] as [WeaponId, boolean, number][]).filter(w => (w[1] || GUNS[id].stats.mag > 1) && (!w[2] || !LOWERED.includes(id))))
// These tests are long and never wait for anything. Without a pause vitest cannot reach its worker for a minute, and gives up on it.
afterEach(() => new Promise<void>(done => setTimeout(done)))
/** Whether any point of the skin of the two hands is above the lower edge of the picture. Not the joints: a fingertip lies outside of its joint. */
function seen(p: Awaited<ReturnType<typeof play>>) {
  const at = V(), eye = p.ctx.camera.matrixWorld.clone().invert(), low = -Math.tan(THREE.MathUtils.degToRad((p.ctx.camera as THREE.PerspectiveCamera).fov / 2))
  for (const side of ['left', 'right'] as const) {
    const m = p.look.reach.arms[side].mesh; let points = HAND.get(m.geometry); if (!points) HAND.set(m.geometry, points = skin(m, 1).i); m.skeleton.update()
    for (const i of points) { m.getVertexPosition(i, at).applyMatrix4(m.matrixWorld).applyMatrix4(eye); if (at.z < -0.02 && at.y / -at.z >= low) return true }
  }
  return false
}
/** The same for the gun, for every point that is drawn of it. What is behind the eye is in no picture. */
function shows(p: Awaited<ReturnType<typeof play>>) {
  const at = V(), to = new THREE.Matrix4(), eye = p.ctx.camera.matrixWorld.clone().invert(), low = -Math.tan(THREE.MathUtils.degToRad((p.ctx.camera as THREE.PerspectiveCamera).fov / 2)); let there = false
  p.model.metal.traverseVisible(o => {
    const points = (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.getAttribute('position'); if (!points || there) return; to.multiplyMatrices(eye, o.matrixWorld)
    for (let i = 0; i < points.count && !there; i++) { at.fromBufferAttribute(points as THREE.BufferAttribute, i).applyMatrix4(to); there = at.z < -0.02 && at.y / -at.z >= low }
  })
  return there
}
const HAND = new WeakMap<THREE.BufferGeometry, number[]>()
/** Open end of the sleeve, the row furthest from the hand. */
function rim(mesh: THREE.SkinnedMesh) {
  const p = mesh.geometry.getAttribute('position')
  return Array.from({ length: p.count }, (_, i) => i).sort((a, b) => p.getY(a) - p.getY(b)).slice(0, 33)
}

// Compare the actual bevel triangles in the shipped GLB with a world-space
// contact through two different lenses. Do not use the trace's own curve.
it.each([['fire', 1.6, false], ['melee', 390 / 844, false], ['fire', 1.6, true], ['melee', 1.6, true]] as const)(
  'places the cleaver edge on the hit frame for %s at aspect %f, calm %s', async (key, aspect, calm) => {
    const { ctx, step, keys, model } = await play('cleaver', 0)
    const camera = ctx.camera, point = V()
    camera.aspect = aspect; camera.updateProjectionMatrix()
    ctx.settings.fewerFlashes = calm
    let hits = 0
    ctx.zombies.surfaceRay = (eye, dir, max) => {
      if (max < 0.65 || Math.abs(dir.x) > 0.23) return null
      return { id: 1, part: 'arm', point: eye.clone().addScaledVector(dir, 0.65), normal: dir.clone().negate(), distance: 0.65 }
    }
    ctx.zombies.damage = hit => { point.copy(hit.point); hits++ }
    keys.tap(key)
    for (let i = 0; i < 36 && !hits; i++) step()
    expect(hits).toBe(1)
    const blade = model.root.getObjectByName('body') as THREE.Mesh
    const positions = blade.geometry.getAttribute('position'), tris = blade.geometry.index!
    const half = Math.tan(GUN_FOV * Math.PI / 360)
    for (const alpha of [0, 0.5, 1]) {
      ctx.player.frame(0, alpha); ctx.weapons.frame(0, alpha)
      camera.updateMatrixWorld(); blade.updateWorldMatrix(true, false)
      const target = point.clone().project(camera)
      const projected = Array.from({ length: positions.count }, (_, i) => {
        const p = V().fromBufferAttribute(positions, i).applyMatrix4(blade.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
        return V(p.x / (-p.z * half), p.y / (-p.z * half))
      })
      const screen = V(target.x * aspect, target.y), line = new THREE.Line3(), closest = V()
      let distance = Infinity
      for (let i = 0; i < tris.count; i += 3) for (let j = 0; j < 3; j++) {
        const a = tris.getX(i + j), b = tris.getX(i + (j + 1) % 3)
        if (Math.max(positions.getY(a), positions.getY(b)) > -0.089) continue
        line.set(projected[a]!, projected[b]!).closestPointToPoint(screen, true, closest)
        distance = Math.min(distance, closest.distanceTo(screen) * 450)
      }
      expect(distance).toBeLessThan(3)
    }
  })

it('brings the cleaver handle inside a tall display without moving the strike', async () => {
  const { ctx, keys, step, model } = await play('cleaver', 0)
  const eye = () => V().setFromMatrixPosition(model.root.matrixWorld).applyMatrix4(ctx.camera.matrixWorldInverse)
  ctx.camera.aspect = 390 / 844
  ctx.camera.updateProjectionMatrix()
  step()
  const handle = eye(), half = Math.tan(GUN_FOV * Math.PI / 360)
  expect(handle.x).toBeGreaterThan(0)
  expect(handle.x).toBeLessThan(-handle.z * half * ctx.camera.aspect)
  const tip = V(0, 0, -0.234).applyMatrix4(model.root.matrixWorld).applyMatrix4(ctx.camera.matrixWorldInverse)
  expect(tip.y).toBeLessThan(-0.008)
  keys.tap('fire')
  for (let i = 0; i < 11; i++) step()
  const contact = eye()
  ctx.camera.aspect = 1.6
  ctx.camera.updateProjectionMatrix()
  ctx.weapons.frame(0, 1)
  expect(eye().distanceTo(contact)).toBeLessThan(0.001)
})

it.each([['machete', 'fire'], ['cleaver', 'fire'], ['cleaver', 'melee']] as const)('keeps both %s sleeves beyond the ultrawide frame between simulation ticks on %s', async (id, key) => {
  const { ctx, w, keys, look, step } = await play(id, 0)
  const sleeves = [look.reach.arms.right, look.reach.arms.left].map(({ mesh }) => ({ mesh, edge: rim(mesh) }))
  const at = V(), half = Math.tan(GUN_FOV * Math.PI / 360)
  ctx.camera.aspect = 21 / 9; ctx.camera.updateProjectionMatrix()
  keys.press(key)
  for (let tick = 0; tick < 64; tick++) {
    step(0)
    // A 24 Hz frame can catch the slash halfway between two fixed steps. Sample the full
    // arc more finely, including the return stroke, using the weapon projection.
    for (let i = 0; i < 8; i++) {
      ctx.player.frame(STEP / 8, i / 8); w.frame(STEP / 8, i / 8); ctx.camera.updateMatrixWorld()
      for (const { mesh, edge } of sleeves) {
        mesh.skeleton.update()
        for (const k of edge) {
          mesh.getVertexPosition(k, at).applyMatrix4(mesh.matrixWorld).applyMatrix4(ctx.camera.matrixWorldInverse)
          if (at.z < -0.02 && Math.abs(at.y) < -at.z * half && Math.abs(at.x) < -at.z * half * ctx.camera.aspect)
            throw new Error(`${mesh.name} sleeve ends in view at tick ${tick + i / 8}`)
        }
      }
    }
  }
}, 30000)

/** All of it, frame by frame, and a little of what comes after. No two reloads are the same, so some tests look at more than one. */
async function reload(id: WeaponId, empty: boolean, level: number, each: (p: Awaited<ReturnType<typeof play>>, time: number) => void | Promise<void>, times = 1) {
  const p = await play(id, 2, level)
  for (; times > 0; times--) {
    p.slot.mag = empty ? 0 : id === 'pump' ? 1 : 2; p.slot.reserve = 60; p.step(); await each(p, 0); if (p.stage === 'none' || p.stage === 'done') p.keys.tap('reload'); let after = 0
    for (let i = 1; i < 900 && after < 20; i++) { p.step(); await each(p, i * STEP); if (p.stage === 'done' && i > 5) after++ }
    expect(p.stage).toBe('done')
  }
}

it('holds each round and detachable magazine between a thumb and at least two fingers', async () => {
  const p = await play('sidearm', 5)
  for (const [id, take] of [['sidearm', 'mag'], ['carbine', 'mag'], ['smg', 'gun'], ['lmg', 'box'], ['pump', 'shell'], ['pump', 'pair'], ['lever', 'shell'], ['flare', 'shell'], ['harpoon', 'spear']] as const) {
    const fit = p.look.known.get(id)!.told[`left ${take}`]!
    expect(fit.touches[4], `${id} thumb`).toBe(true)
    expect(fit.touches.slice(0, 4).filter(Boolean).length, `${id} fingers`).toBeGreaterThanOrEqual(2)
  }
})

it.each(['pump', 'lever'] as const)('%s: carries each shell until release without sliding, even with Quick Hands and skipped frames', async id => {
  const p = await play(id, 2)
  for (const ticks of [1, 3]) {
    if (ticks > 1) p.w.setPerks(new Set(['quickhands']))
    let carried = 0, most = 0
    // Exercise the split, paired and top-up grips even when the draw skips
    // the hand disappearing into the pocket between two throws.
    for (const [mag, seed] of id === 'pump' ? [[0, 7], [0, 3], [1, 3]] as const : [[0, 7]] as const) {
      let first: THREE.Vector3 | undefined
      const stroke = id === 'lever' ? LONG : mag === 0 && seed === 3 ? PAIR : GULL
      p.ctx.bus.emit('run:start', { seed })
      p.slot.mag = mag; p.slot.reserve = 60; p.keys.tap('reload')
      for (let i = 0; i < 600 && (i < 2 || p.stage !== 'done'); i++) {
        const draw = (i + 1) % ticks === 0
        p.step(draw ? ticks : 0); if (!draw) continue
        const { keys, t } = p.look.last.left
        if (keys !== stroke.feed || t > (id === 'pump' ? RELEASE : 0.4)) continue
        p.ctx.scene.updateMatrixWorld(true)
        const shell = p.model.parts.get('shell')!.node, grip = p.look.reach.arms.left.bones.get('hand')!
        const hand = V().setFromMatrixPosition(grip.matrixWorld).applyMatrix4(shell.matrixWorld.clone().invert())
        first ??= hand
        most = Math.max(most, hand.distanceTo(first))
        carried++
      }
      expect(p.stage).toBe('done')
      expect(first).toBeDefined()
    }
    expect(most).toBeLessThan(0.001)
    expect(carried).toBeGreaterThan(9)
  }
})

it('uses one fitted glove for both knife strokes and hands it back to a suspended reload', async () => {
  const p = await play('sidearm', 2), { step, keys, ctx, look } = p
  const knife = ctx.scene.getObjectByName('knife')!.parent!, steel = knife.getObjectByName('body')!
  const arm = look.reach.arms.left, held = arm.bones.get('hand')!, glove = skin(arm.mesh, 1)
  const directions = new Set<number>()
  expect(knife.getObjectByName('hand')).toBeUndefined()
  keys.tap('reload')
  for (let i = 0; i < 39; i++) step()
  expect(p.stage).toBe('out')
  for (const ticks of [1, 3]) {
    keys.tap('melee')
    let grip: THREE.Matrix4 | undefined
    for (let i = 0; i < 36; i++) {
      const draw = (i + 1) % ticks === 0
      step(draw ? ticks : 0)
      if (!draw || !knife.visible) continue
      ctx.scene.updateMatrixWorld(true)
      expect(look.reach.root.visible && arm.mesh.visible).toBe(true)
      expect(p.model.parts.get('mag')!.node.visible).toBe(false)
      const at = steel.matrixWorld.clone().invert(), relative = at.clone().multiply(held.matrixWorld)
      if (!grip) {
        grip = relative; directions.add(steel.rotation.z)
        const surface = metal(steel, new Set()), names = ['hand', 'index3', 'middle3', 'ring3', 'little3', 'thumb3']
        const gaps = names.map(() => Infinity), v = V()
        arm.mesh.skeleton.update()
        for (const [k, point] of glove.i.entries()) {
          const joint = names.findIndex(name => glove.name[k].startsWith(name))
          if (joint < 0) continue
          const d = surface(arm.mesh.getVertexPosition(point, v).applyMatrix4(arm.mesh.matrixWorld).applyMatrix4(at))
          gaps[joint] = Math.min(gaps[joint], d)
        }
        gaps.forEach((d, j) => { expect(d, names[j]).toBeLessThan(0.001); expect(d, names[j]).toBeGreaterThan(-0.003) })
      }
      expect(Math.max(...relative.elements.map((n, i) => Math.abs(n - grip!.elements[i])))).toBeLessThan(1e-5)
    }
    expect(knife.visible).toBe(false)
  }
  expect(directions.size).toBe(2)
  for (let i = 0; i < 140; i++) step()
  expect(p.slot.mag).toBe(p.w.stats.sidearm.mag)
  expect(look.last.left.keys).toBeNull()
}, 30000)

it.each(['machete', 'cleaver', 'saw', 'smg'] as const)('%s: keeps the outgoing pose on an immediate switch back', async id => {
  const p = await play(id, id === 'smg' ? 0 : 100), { step, keys, model } = p
  if (id === 'smg') keys.tap('reload'); else keys.press('fire')
  for (let i = 0; i < (id === 'smg' ? 43 : 12); i++) step()
  const before = model.root.position.clone(), clock = p.look.last.left.t
  keys.tap('swap'); step()
  keys.tap('swap'); step()
  expect(model.root.visible).toBe(true)
  expect(model.root.position.distanceTo(before)).toBeLessThan(0.008)
  if (id !== 'saw') expect(p.look.last.left.t).toBe(clock)
  keys.clear()
  for (let i = 0; i < 150; i++) step()
  expect(p.w.slots[p.w.active]?.id).toBe(id)
  expect(model.root.visible).toBe(true)
  if (id === 'smg') expect(p.slot.mag).toBe(p.w.stats.smg.mag)
}, 30000)

it('has every way of a hand in the order of its clock, and the palm at the magazine when the second blow is heard', () => {
  // One spear: no reload of the Gaffer begins with one left, so nothing between 2 and 3 is skipped.
  expect(GUNS.harpoon.stats.mag).toBe(1)
  const lists = [...Object.values(TALLY), ...Object.values(GULL), ...Object.values(PAIR), ...Object.values(NET), ...Object.values(LONG), ...Object.values(AGAIN), ...Object.values(WATCH), ...Object.values(GAFF), ...Object.values(CALL), ...Object.values(WATCH_AGAIN), ...Object.values(HORN), ...Object.values(HORN_AGAIN)].filter((l): l is Key[] => Array.isArray(l) && !!(l[0] as Key).take); expect(lists.length).toBeGreaterThan(12)
  for (const l of lists) for (let i = 1; i < l.length; i++) expect(l[i]!.t, l.map(k => k.t).join(' ')).toBeGreaterThan(l[i - 1]!.t)
  for (const [l, at] of [[AGAIN.left, 2 + SECOND.smg], [AGAIN.leftBare, 3 + SECOND.smg], [WATCH_AGAIN.left, 2 + SECOND.carbine], [WATCH_AGAIN.leftBare, 3 + SECOND.carbine], [HORN_AGAIN.left, 2 + SECOND.lmg], [HORN_AGAIN.leftBare, 3 + SECOND.lmg]] as const) { const k = l.find(k => k.t === at)!; expect(k.take).toBe(l === HORN_AGAIN.left || l === HORN_AGAIN.leftBare ? 'gun' : 'foot'); expect(k.off).toBeUndefined() }
})
it('makes no drop or spin sound for the upgraded Tallyman hand exchange and wrist roll', async () => {
  const p = await play('sidearm', 0, 1), heard: string[] = []
  p.ctx.bus.on('weapon:handle', e => heard.push(e.what))
  p.slot.reserve = 60; p.keys.tap('reload')
  for (let i = 0; i < 360 && p.stage !== 'done'; i++) p.step()
  expect(p.stage).toBe('done')
  expect(heard).toEqual([])
  expect(CUES.sidearm!.some(c => c.what === 'spin')).toBe(true) // The fallback hand still twirls the gun.
})
it('times the common sounds to the same motion in both sets of hands', () => {
  // But an empty magazine falls when the new hand lets go of it, and that is later than it fell out by itself.
  const falls: Record<string, number> = { smg: 0.66, carbine: 0.62 }
  for (const id of IDS) expect(DRILLED[id] ?? [], id).toEqual((CUES[id] ?? []).filter(c => id !== 'sidearm' || c.what !== 'spin').map(c => c.what === 'drop' ? { ...c, at: falls[id] ?? c.at } : c))
})
it('loads the Longshoreman with its lever shut: the hand shuts it on the way up, and at the end one whole stroke brings the first round in', async () => {
  let stood = 0, fed = 0, most = 0, stroke = 0, end = 1
  await reload('lever', true, 0, p => {
    const open = Math.abs(p.model.parts.get('lever')!.node.rotation.x); end = open; if (!fed) stood = Math.max(stood, open)
    if (p.model.parts.get('shell')!.node.visible) { fed++; most = Math.max(most, open); stroke = 0 } else stroke = Math.max(stroke, open)
  })
  // Emptied, it opens. While a round is in the hand it is shut, and after the last one it goes all the way.
  expect(stood).toBeGreaterThan(0.7); expect(fed).toBeGreaterThan(60); expect(most).toBeLessThan(0.02); expect(stroke).toBeGreaterThan(0.9); expect(end).toBeLessThan(0.02)
}, 60000)
it.each([['shot', false], ['shot', true], ['reload', false], ['reload', true]] as const)("the Longshoreman's bolt goes back with its lever: %s, fewer flashes %s", async (what, calm) => {
  const p = await play('lever', 2), bolt = p.model.parts.get('bolt')!.node, lever = p.model.parts.get('lever')!.node, home = bolt.position.z; let back = 0, open = 0; p.ctx.settings.fewerFlashes = calm
  if (what === 'shot') p.keys.tap('fire'); else { p.slot.mag = 0; p.slot.reserve = 60; p.step(); p.keys.tap('reload') }
  for (let i = 0; i < (what === 'shot' ? 90 : 600); i++) { p.step(); back = Math.max(back, bolt.position.z - home); open = Math.max(open, Math.abs(lever.rotation.x)); if (what === 'reload' && p.stage === 'done') break }
  if (calm) expect(back).toBeLessThan(1e-6); else { expect(open, 'the lever opens').toBeGreaterThan(0.8); expect(back, 'and the bolt with it').toBeGreaterThan(0.015) }
})
it('knows a place deep in thick metal from one outside', () => {
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.14)), hull = new THREE.Group(), far = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01)); far.position.set(0.3, 0, 0); hull.add(block, far); hull.updateMatrixWorld(true); const out = metal(hull, new Set())
  expect(out(V(0.002, 0.001, 0.003)) * 1000).toBeCloseTo(-49, 0); expect(out(V(0, 0.047, 0)) * 1000).toBeCloseTo(-3, 1); expect(out(V(0.17, 0.001, 0.001))).toBeGreaterThan(0.1); expect(out(V(0.062, 0, 0)) * 1000).toBeCloseTo(2, 1)
})
it('goes softly through its marks and past none of them', () => {
  const marks: Mark[] = [[0], [0.4, 0.2, -0.1, 0], [1, 0.2, 0.3, 0.05], [2]], rest = [0.05, 0, 0], out = [0, 0, 0]
  // From rest to rest: a mark with nothing but a time is the place where the gun is anyway.
  expect(through(marks, 0, out, rest).slice(0, 3)).toEqual([0, 0, 0]); expect(through(marks, 2, out, rest).slice(0, 3)).toEqual([0, 0, 0])
  let was = 0, most = 0; for (let t = 0; t <= 2; t += 0.01) { through(marks, t, out, rest); expect(out[0]).toBeLessThanOrEqual(0.15 + 1e-9); expect(out[0]).toBeGreaterThanOrEqual(-1e-9); expect(out[1]).toBeGreaterThanOrEqual(-0.1 - 1e-9); expect(out[1]).toBeLessThanOrEqual(0.3 + 1e-9); most = Math.max(most, Math.abs(out[1]! - was)); was = out[1]! }
  expect(most).toBeLessThan(0.02)
})

describe('the arms on the guns', () => {
  it('lay every finger that touches a gun on its metal and none of them into it', async () => {
    const p = await play('sidearm', 5)
    for (const id of IDS) for (const [name, f] of Object.entries(p.look.known.get(id)!.told)) { const say = `${id} ${name} ${f.gaps.map(g => (g * 1000).toFixed(1))}`; if (process.env.TELL) console.log(say, f.touches); expect(Math.min(...f.gaps), say).toBeGreaterThan(-0.003); expect(f.touches.filter(Boolean).length, say).toBeGreaterThanOrEqual(3) }
  })
  it.each(IDS)('%s: closes the three lower fingers of the right hand around the grip, and not around what stands in front of it', async id => {
    const p = await play(id, 1), root = p.model.root, m = p.look.reach.arms.right.mesh, front = HELDS[id]!.right.gun!.trigger![2] + (id === 'lever' ? -0.08 : 0.0165), grip: THREE.Triangle[] = [], v = V(), on = V(), S = ['X', 'Y', 'Z', 'W'] as const
    // The Longshoreman is held by its lever, and that begins further ahead.
    p.ctx.scene.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), ix = m.geometry.getAttribute('skinIndex'), w = m.geometry.getAttribute('skinWeight')
    p.model.metal.traverse(o => { const x = o as THREE.Mesh; if (!x.isMesh) return; const at = x.geometry.getAttribute('position'), n = x.geometry.index!, to = back.clone().multiply(x.matrixWorld); for (let i = 0; i < n.count; i += 3) { const q = [0, 1, 2].map(k => V().fromBufferAttribute(at, n.getX(i + k)).applyMatrix4(to)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3], t = new THREE.Triangle(...q); if (Math.min(...q.map(c => c.z)) > front && Math.min(...q.map(c => c.y)) < (id === 'lever' ? 0 : -0.015) && t.getArea() > 1e-10) grip.push(t) } })
    m.skeleton.update(); const far = ['middle3_R', 'ring3_R', 'little3_R'].map(bone => { let sum = 0, n = 0; for (let i = 0; i < ix.count; i += 3) if (S.some(k => m.skeleton.bones[ix[`get${k}`](i)]!.name === bone && w[`get${k}`](i) > 0.9)) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(back); let d = Infinity; for (const t of grip) d = Math.min(d, t.closestPointToPoint(v, on).distanceTo(v)); sum += d; n++ } return sum / n * 1000 })
    // The mean over all sides of a fingertip. One that lies on something has 5 to 8 mm.
    if (process.env.TELL) console.log(id, 'tips', far.map(d => d.toFixed(1)).join(' ')); for (const [i, d] of far.entries()) expect(d, `finger ${i} of ${far.map(d => d.toFixed(1)).join(' ')}`).toBeLessThan(13)
  })
  it('keeps the old Tallyman magazine in the hand through reloads and swaps', async () => {
    const p = await play('sidearm', 0), old = p.look.reach.root.getObjectByName('old magazine')!, has = () => p.w.slots[p.w.active]!.id
    const step = (n: number) => { let seen = 0; for (let i = 0; i < n; i++) { p.step(); if (old.visible) seen++ } return seen }, full = () => { let i = 0, seen = 0; while (p.slot.mag === 0 && i++ < 200) seen += step(1); return seen }
    p.w.give('pump'); p.keys.tap('swap'); let i = 0; while (p.stage !== 'out' && i++ < 200) step(1); expect(has()).toBe('sidearm'); expect(p.stage).toBe('out'); expect(old.visible).toBe(false)
    p.keys.tap('swap'); step(40); expect(has()).toBe('pump'); expect(old.visible).toBe(false)
    p.keys.tap('swap'); expect(full()).toBe(0); expect(p.slot.mag).toBeGreaterThan(0); step(90)
    // A fresh reload should still be held the whole way.
    p.slot.mag = 0; p.keys.tap('reload'); expect(full()).toBe(0); expect(p.slot.mag).toBe(9)
  })
  it.each([[0, false], [1, false], [0, true]] as const)('the Distress Call, level %i, fewer flashes %s: throws its empty shell up out of the barrel once, and the next one is not seen before the hand is there', async (level, calm) => {
    const p = await play('flare', 0, level), old = p.look.reach.root.getObjectByName('old shell')!, shell = p.model.parts.get('shell')!.node, at = V(); p.ctx.settings.fewerFlashes = calm
    const hand = p.look.reach.arms.left.bones.get('hand')!, eye = new THREE.Matrix4(), tan = Math.tan(THREE.MathUtils.degToRad((p.ctx.camera as THREE.PerspectiveCamera).fov / 2)); let thrown = 0, was = false, first: THREE.Vector3 | null = null, high = -9, alone = 0, near = Infinity, i = 0; expect(p.slot.mag).toBe(0)
    while (p.slot.mag === 0 && i++ < 200) { p.step(); if (old.visible && !was) thrown++; was = old.visible; p.ctx.scene.updateMatrixWorld(true); if (was) { old.getWorldPosition(at); first ??= at.clone(); high = Math.max(high, at.y - first.y) }
      // From the moment the barrel is empty until the hand has the next one: in the picture only with a hand at it.
      if (!first || near < 0.12) continue; shell.getWorldPosition(at); near = at.distanceTo(V().setFromMatrixPosition(hand.matrixWorld)); at.applyMatrix4(eye.copy(p.ctx.camera.matrixWorld).invert()); if (shell.visible && near >= 0.16 && Math.abs(at.y / at.z) < tan) alone++ }
    expect(thrown).toBe(calm ? 0 : 1); expect(alone).toBe(0); if (!calm) expect(near).toBeLessThan(0.12); if (!calm) expect(high, 'a magazine would fall at once').toBeGreaterThan(0.03)
  })
  it.each([...WAYS.map(w => [...w, true] as const), ...WAYS.filter(w => LOWERED.includes(w[0])).map(w => [...w, false] as const)])('%s, empty %s, level %i, fewer flashes %s: the gun goes down out of the picture, and nothing crosses it', async (id, empty, level, calm) => {
    let looks = 0, hand = 0, gun = 0
    await reload(id, empty, level, p => {
      p.ctx.settings.fewerFlashes = calm; if (p.stage !== 'out') return // from the old one out to the new one in
      p.ctx.scene.updateMatrixWorld(true); looks++; if (seen(p)) hand++
      // And nothing of the gun looks up from below either: every point of what is drawn of it.
      if (shows(p)) gun++
    })
    expect(looks).toBeGreaterThan(0); expect(hand, 'looks with a hand in the picture').toBe(0); expect(gun, 'looks with the gun in the picture').toBe(0)
  })
  /** How far each part of the Foghorn moves, in mm and degrees: in all, and while a point of it or of the skin of an arm is above the lower edge of the picture.
   *  That is stricter than being in the picture: what has gone out over another edge still counts as seen. */
  function told() {
    const was = new Map<string, number[]>(), all: Record<string, number> = { cover: 0, mag: 0, bolt: 0 }, seen = { ...all }, v = V(), eye = new THREE.Matrix4(); let low = 0
    const inside = (at: THREE.Vector3) => { at.applyMatrix4(eye); return at.z < -0.02 && at.y / -at.z > low }
    // Both arms as they are drawn, every point of them: a fingertip lies outside of its joint.
    const skin = (p: Awaited<ReturnType<typeof play>>) => { let there = false; p.look.reach.root.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) m.skeleton.update(); for (let i = 0; m.isSkinnedMesh && !there && i < m.geometry.getAttribute('position').count; i++) there = inside(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld)) }); return there }
    return { all, seen, skin, look(p: Awaited<ReturnType<typeof play>>) {
      p.ctx.scene.updateMatrixWorld(true); eye.copy(p.ctx.camera.matrixWorld).invert(); low = -Math.tan(THREE.MathUtils.degToRad((p.ctx.camera as THREE.PerspectiveCamera).fov / 2)); let hand: boolean | undefined
      for (const name in all) {
        const o = p.model.parts.get(name)!.node, now = [...o.position.toArray().map(x => x * 1000), ...[o.rotation.x, o.rotation.y, o.rotation.z].map(THREE.MathUtils.radToDeg)], by = Math.max(...now.map((x, i) => Math.abs(x - (was.get(name) ?? now)[i]!))); was.set(name, now); all[name]! += by; if (by < 1e-6) continue
        let there = hand ??= skin(p); o.traverse(o => { const at = (o as THREE.Mesh).geometry?.getAttribute('position'); for (let i = 0; at && !there && i < at.count; i++) there = inside(v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld)) }); if (there) seen[name]! += by
      }
    } }
  }
  it.each([[true, 0, false], [false, 0, false], [true, 1, false], [false, 1, false], [true, 0, true], [false, 0, true]])('lmg, empty %s, level %i, fewer flashes %s: lid, box and bolt are moved by a hand in the picture, or all of it happens below the picture', async (empty, level, calm) => {
    const { all, seen, look } = told(); await reload('lmg', empty, level, p => { p.ctx.settings.fewerFlashes = calm; look(p) })
    if (process.env.TELL) console.log('told', empty, level, calm, JSON.stringify({ all, seen }))
    expect(all.mag, 'the box goes and comes').toBeGreaterThan(300); if (empty) expect(all.bolt, 'the bolt is drawn').toBeGreaterThan(100)
    if (calm) { for (const name in seen) expect(seen[name], `${name} in sight`).toBeLessThan(0.5); return }
    expect(seen.cover, 'the lid opens and shuts').toBeGreaterThan(100); expect(seen.mag, 'the box goes and comes').toBeGreaterThan(300); if (empty) expect(seen.bolt, 'the bolt is drawn').toBeGreaterThan(100)
  })
  it('lmg: an empty box leaves without a belt, and the next one comes with it', async () => {
    let gone = 0, back = 0; await reload('lmg', true, 0, p => { const box = p.model.parts.get('mag')!.node; if (box.position.length() < 0.05) return; if (p.look.last.left.t < 1.15) { gone++; expect(p.model.spent, 'on the way out').toBe(true) } else if (p.look.last.left.t > 1.19) { back++; expect(p.model.spent, 'on the way in').toBe(false) } })
    expect(gone).toBeGreaterThan(9); expect(back).toBeGreaterThan(9)
  })
  it.each([false, true])('lmg, fewer flashes %s: and the same while a jam is racked', async calm => {
    const { all, seen, skin, look } = told(), p = await play('lmg', 5), slot = p.slot as Slot; slot.jam = 'felt'; p.ctx.settings.fewerFlashes = calm; for (let i = 0; i < 30; i++) p.step(); look(p); expect(skin(p), 'at the hip the arms are in sight').toBe(true); p.keys.tap('fire')
    for (let i = 0; i < 90; i++) { p.step(); look(p) }
    if (process.env.TELL) console.log('told jam', JSON.stringify({ all, seen }))
    expect(slot.jam).toBeUndefined(); expect(all.bolt, 'the bolt is drawn').toBeGreaterThan(50); if (!calm) expect(seen.bolt, 'by a hand in the picture').toBeGreaterThan(50); else for (const name in seen) expect(seen[name], `${name} in sight`).toBeLessThan(0.5)
  })
  it.each(WAYS)('%s, empty %s, level %i: no arm ends inside the picture', async (id, empty, level) => {
    const at = V(), rims = new Map<THREE.SkinnedMesh, number[]>(), seen: string[] = []
    await reload(id, empty, level, (p, time) => {
      p.ctx.scene.updateMatrixWorld(true); const eye = p.ctx.camera.matrixWorld.clone().invert(), tan = Math.tan(THREE.MathUtils.degToRad((p.ctx.camera as THREE.PerspectiveCamera).fov / 2))
      for (const side of ['left', 'right'] as const) { const m = p.look.reach.arms[side].mesh; m.skeleton.update(); if (!rims.has(m)) rims.set(m, rim(m)); if (rims.get(m)!.some(i => { m.getVertexPosition(i, at).applyMatrix4(m.matrixWorld).applyMatrix4(eye); return at.z < -0.02 && Math.abs(at.y / at.z) < tan && Math.abs(at.x / at.z) < tan * 16 / 9 })) seen.push(`${side} at ${time.toFixed(2)}`) }
    })
    expect(seen).toEqual([])
  })
  it.each(WAYS)('%s, empty %s, level %i: what a hand has goes with it, and nothing jumps', async (id, empty, level) => {
    const held = new Map<string, THREE.Vector3>(), was: Record<string, THREE.Vector3> = {}; let most = 0
    await reload(id, empty, level, (p, time) => {
      const { reach, last } = p.look; p.ctx.scene.updateMatrixWorld(true)
      for (const side of ['left', 'right'] as const) {
        const hand = reach.arms[side].bones.get('hand')!, at = V().setFromMatrixPosition(hand.matrixWorld).applyMatrix4(reach.root.matrixWorld.clone().invert())
        if (was[side] && time > STEP) { most = Math.max(most, at.distanceTo(was[side])); expect(at.distanceTo(was[side]), `${side} at ${time.toFixed(2)}`).toBeLessThan(0.12) } was[side] = at
      }
      // Between two keys that say the same the hand and its thing are one.
      const { keys, t } = last.left; if (!keys) return
      let i = 0; while (i < keys.length - 2 && t >= keys[i + 1]!.t) i++
      const a = keys[i]!, b = keys[i + 1]!, take = HELDS[id]!.left[a.take]!; if (a.take !== b.take || a.off || b.off || t < a.t + 0.02 || t > b.t || !take.on) return
      const thing = p.model.parts.get(take.on)!.node, hand = V().setFromMatrixPosition(reach.arms.left.bones.get('hand')!.matrixWorld).applyMatrix4(thing.matrixWorld.clone().invert()), first = held.get(a.take)
      if (first) expect(hand.distanceTo(first), `${a.take} at ${time.toFixed(2)}`).toBeLessThan(0.002); else held.set(a.take, hand)
    })
    if (!LOWERED.includes(id)) expect(held.size).toBeGreaterThan(0); if (process.env.TELL) console.log(id, empty, level, 'fastest', (most / STEP).toFixed(1), 'm/s')
  })
})

/** The two outer joints of every finger. What is left of a hand is in thick leather and may give way twice as far. */
const FINGER = /^(index|middle|ring|little|thumb)[23]/
/** The faces of a thing in its own space, in boxes of 8 mm. */
function metal(node: THREE.Object3D, others: ReadonlySet<THREE.Object3D>, margin = 0) {
  const C = 0.008, whole = new THREE.Box3(), all: number[] = [], boxes = new Map<number, THREE.Triangle[]>(), key = (x: number, y: number, z: number) => (Math.floor(x / C) + 512) * 1048576 + (Math.floor(y / C) + 512) * 1024 + Math.floor(z / C) + 512, back = node.matrixWorld.clone().invert()
  const walk = (o: THREE.Object3D) => {
    if (o !== node && others.has(o)) return
    const m = o as THREE.Mesh; if (m.isMesh) {
      const at = m.geometry.getAttribute('position'), index = m.geometry.index!, to = back.clone().multiply(m.matrixWorld), P = [V(), V(), V()]
      for (let i = 0; i < index.count; i += 3) {
        P.forEach((p, k) => p.fromBufferAttribute(at, index.getX(i + k)).applyMatrix4(to)); const t = new THREE.Triangle(...P.map(p => p.clone()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]); if (t.getArea() < 1e-12) continue; for (const p of P) all.push(p.x, p.y, p.z)
        const b = new THREE.Box3().setFromPoints(P); whole.union(b)
        for (let x = Math.floor(b.min.x / C); x <= Math.floor(b.max.x / C); x++) for (let y = Math.floor(b.min.y / C); y <= Math.floor(b.max.y / C); y++) for (let z = Math.floor(b.min.z / C); z <= Math.floor(b.max.z / C); z++) { const k = key((x + 0.5) * C, (y + 0.5) * C, (z + 0.5) * C); let l = boxes.get(k); if (!l) boxes.set(k, l = []); l.push(t) }
      }
    }
    for (const c of o.children) walk(c)
  }
  walk(node); whole.expandByScalar(margin); const on = V(), n = V(), far = new Map<number, { at: THREE.Vector3; d: number }>()
  /** Looks ring by ring until no nearer face can come. */
  const look = (p: THREE.Vector3, ring: number, last: number) => {
    let best = Infinity, out = Infinity, sure = 0
    for (; best > (ring - 1) * C && ring < last; ring++) for (let x = -ring; x <= ring; x++) for (let y = -ring; y <= ring; y++) for (let z = -ring, by = Math.max(Math.abs(x), Math.abs(y)) === ring ? 1 : ring * 2 || 1; z <= ring; z += by) for (const t of boxes.get(key(p.x + x * C, p.y + y * C, p.z + z * C)) ?? []) {
      t.closestPointToPoint(p, on); const d = on.distanceTo(p); if (d > best + 1e-6) continue
      // On an edge two faces are as near. The one that looks at the place more squarely says which side it is on.
      t.getNormal(n); const side = n.dot(on.sub(p).negate()) / Math.max(d, 1e-9); if (d > best - 1e-6 && Math.abs(side) <= sure) continue
      best = Math.min(best, d); sure = Math.abs(side); out = Math.sign(side) * d
    }
    return out
  }
  /** How much of what a place can see around it is this thing: all of it inside, none outside. That holds for a shell too that is open somewhere, where the nearest face may show its back to a place outside. */
  const sees = new Map<number, boolean>(), within = (p: THREE.Vector3) => {
    const M = 0.002, k = (Math.floor(p.x / M) + 2048) * 16777216 + (Math.floor(p.y / M) + 2048) * 4096 + Math.floor(p.z / M) + 2048; let is = sees.get(k); if (is !== undefined) return is; let sum = 0
    for (let i = 0; i < all.length; i += 9) {
      const ax = all[i]! - p.x, ay = all[i + 1]! - p.y, az = all[i + 2]! - p.z, bx = all[i + 3]! - p.x, by = all[i + 4]! - p.y, bz = all[i + 5]! - p.z, cx = all[i + 6]! - p.x, cy = all[i + 7]! - p.y, cz = all[i + 8]! - p.z, a = Math.sqrt(ax * ax + ay * ay + az * az), b = Math.sqrt(bx * bx + by * by + bz * bz), c = Math.sqrt(cx * cx + cy * cy + cz * cz)
      sum += Math.atan2(ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx), a * b * c + (ax * bx + ay * by + az * bz) * c + (bx * cx + by * cy + bz * cz) * a + (cx * ax + cy * ay + cz * az) * b)
    }
    sees.set(k, is = Math.abs(sum) / (2 * Math.PI) > 0.5); return is
  }
  /** How far a place is outside of it, below 0 inside. */
  return (p: THREE.Vector3) => {
    if (!whole.containsPoint(p)) return 1
    let d = look(p, 0, 4)
    // No face within 24 mm: then all of its box, 14 mm across, is on the same side, and one look into the distance does for every place in there.
    // It is exact for the first place. For another one it is less by the way between the two, but never less than those 24 mm: no place counts as further from a face than it is.
    if (d === Infinity) {
      const k = key(p.x, p.y, p.z); let one = far.get(k); if (!one) far.set(k, one = { at: p.clone(), d: look(p, 4, 128) })
      const least = Math.max(3 * C, Math.abs(one.d) - one.at.distanceTo(p)); d = one.d < 0 ? -least : least
    }
    return d < -0.003 && !within(p) ? -d : d
  }
}
/** Points on all the faces of a thing in its own space, one in every 4 mm. */
function grains(node: THREE.Object3D, others: ReadonlySet<THREE.Object3D>) {
  const G = 0.004, seen = new Set<string>(), at: number[] = [], back = node.matrixWorld.clone().invert(), T = [V(), V(), V()] as const, q = V()
  const walk = (o: THREE.Object3D) => {
    if (o !== node && others.has(o)) return
    const m = o as THREE.Mesh; if (m.isMesh) {
      const a = m.geometry.getAttribute('position'), index = m.geometry.index!, to = back.clone().multiply(m.matrixWorld)
      for (let i = 0; i < index.count; i += 3) {
        T.forEach((t, k) => t.fromBufferAttribute(a, index.getX(i + k)).applyMatrix4(to)); const n = Math.min(60, Math.max(1, Math.ceil(Math.max(T[0].distanceTo(T[1]), T[1].distanceTo(T[2]), T[2].distanceTo(T[0])) / G)))
        for (let x = 0; x <= n; x++) for (let y = 0; y <= n - x; y++) { q.copy(T[0]).multiplyScalar(1 - (x + y) / n).addScaledVector(T[1], x / n).addScaledVector(T[2], y / n); const k = `${Math.round(q.x / G)},${Math.round(q.y / G)},${Math.round(q.z / G)}`; if (!seen.has(k)) { seen.add(k); at.push(q.x, q.y, q.z) } }
      }
    }
    o.children.forEach(walk)
  }
  walk(node); return new Float32Array(at)
}
interface Skin { mesh: THREE.SkinnedMesh; i: number[]; bone: number[]; name: string[]; own: THREE.Vector3[]; at: Float32Array; out: Float32Array; near: Map<number, number[]> }
/** The skin of a hand, every third point of it or as many as asked for. The sleeve and the wrist are not looked at. */
function skin(mesh: THREE.SkinnedMesh, each = 3, cup = false): Skin {
  const index = mesh.geometry.getAttribute('skinIndex'), weight = mesh.geometry.getAttribute('skinWeight'), normal = mesh.geometry.getAttribute('normal'), s: Skin = { mesh, i: [], bone: [], name: [], own: [], at: new Float32Array(0), out: new Float32Array(0), near: new Map() }
  for (let i = 0; i < index.count; i += each) {
    let most = 0, bone = 0; for (let k = 0; k < 4; k++) if (weight.getComponent(i, k) > most) { most = weight.getComponent(i, k); bone = index.getComponent(i, k) }
    const name = mesh.skeleton.bones[bone]!.name; if (/^(hand|index|middle|ring|little|thumb)/.test(name) || cup && name.startsWith('cup')) { s.i.push(i); s.bone.push(bone); s.name.push(name); s.own.push(V().fromBufferAttribute(normal, i)) }
  }
  s.at = new Float32Array(s.i.length * 3); s.out = new Float32Array(s.i.length * 3); return s
}
/** Boxes of 16 mm, so that a place finds the skin near it. No part of a hand is thicker than two of them. */
const W = 0.016, box16 = (x: number, y: number, z: number) => ((Math.floor(x / W) & 1023) * 1024 + (Math.floor(y / W) & 1023)) * 1024 + (Math.floor(z / W) & 1023)
/** Where the skin is in this frame, and which way it looks. */
function lay(s: Skin) {
  const v = V(), turn = s.mesh.skeleton.bones.map((b, k) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, s.mesh.skeleton.boneInverses[k]!).multiply(s.mesh.bindMatrix)); s.near.clear(); s.mesh.skeleton.update()
  s.i.forEach((i, k) => {
    s.mesh.getVertexPosition(i, v).applyMatrix4(s.mesh.matrixWorld).toArray(s.at, k * 3)
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { const b = box16(v.x + x * W, v.y + y * W, v.z + z * W), l = s.near.get(b); if (l) l.push(k * 3); else s.near.set(b, [k * 3]) }
    v.copy(s.own[k]!).transformDirection(turn[s.bone[k]!]!).toArray(s.out, k * 3)
  })
}
/** How deep a place is in a hand, by the piece of skin that is nearest to it, and in which joint. 0 outside, and where the nearest skin only looks past it. */
const inside = { mm: 0, name: '' }
function sunk(s: Skin, p: THREE.Vector3) {
  let near = 1, at = 0; inside.mm = 0; const l = s.near.get(box16(p.x, p.y, p.z)); if (!l) return inside
  for (const k of l) { const x = s.at[k]! - p.x, y = s.at[k + 1]! - p.y, z = s.at[k + 2]! - p.z, d = x * x + y * y + z * z; if (d < near) { near = d; at = k } }
  const into = (s.at[at]! - p.x) * s.out[at]! + (s.at[at + 1]! - p.y) * s.out[at + 1]! + (s.at[at + 2]! - p.z) * s.out[at + 2]!; inside.mm = into > Math.sqrt(near) / 2 ? into * 1000 : 0; inside.name = s.name[at / 3]!; return inside
}
/**
 * Three questions in every third frame, the body of the gun included. How deep is the skin in the metal: 3 mm for the two outer joints of a
 * finger, 6 mm for the rest. How deep is the metal in a hand: it finds a thin rod that lies in a palm and touches no skin, which the first
 * question never can. And how deep is one hand in the other. Those two may be 6 mm in a finger that is 16 mm thick, and 8.5 mm in the rest.
 */
function three(everyFrame = false) {
  let things: { node: THREE.Object3D; name: string; far: (p: THREE.Vector3) => number; at: Float32Array }[] | null = null, frame = 0; const hands: Partial<Record<'left' | 'right', Skin>> = {}, worst = new Map<string, { over: number; mm: number; what: string; frames: number; last: number; say: string }>(), p = V(), back = new THREE.Matrix4()
  const look = async (g: Awaited<ReturnType<typeof play>>, time: number) => {
    // When the firing hand threads back through the Netmender's long guard a
    // touch can last just one tick. Check each one on the way out and back.
    const now = frame++, rightKey = g.look.last.right
    if (!everyFrame && now % 3 && (rightKey.keys !== NET.right || rightKey.t < NET.right[0]!.t || rightKey.t > NET.right.at(-1)!.t)) return
    if (now % 30 === 0) await new Promise(r => setTimeout(r))
    // What happens below the picture is seen by nobody.
    g.ctx.scene.updateMatrixWorld(true); if (!seen(g)) return
    if (!things) {
      const nodes = new Set([...g.model.parts].filter(([n]) => n !== 'body').map(x => x[1].node))
      things = [[g.model.metal, 'body'] as const, ...[...g.model.parts].filter(([n]) => ['bolt', 'mag', 'pump', 'port', 'starboard', 'shell', 'lever', 'barrel', 'round', 'next', 'cover'].includes(n)).map(([n, x]) => [x.node, n] as const)].map(([node, name]) => ({ node, name, far: metal(node, nodes), at: grains(node, nodes) }))
      for (const side of ['left', 'right'] as const) hands[side] = skin(g.look.reach.arms[side].mesh)
    }
    const tell = (what: string, mm: number, joint: string, tip: number, rest: number) => { const over = mm - (FINGER.test(joint) ? tip : rest); if (over <= 0) return; const was = worst.get(what), frames = (was?.frames ?? 0) + (was?.last === frame ? 0 : 1); if (was && over <= was.over) { was.frames = frames; was.last = frame } else worst.set(what, { over, mm, what, frames, last: frame, say: `${what} ${mm.toFixed(1)} mm at ${time.toFixed(2)} t ${g.look.last.left.t.toFixed(2)}` }) }
    const { left, right } = hands as Record<'left' | 'right', Skin>; lay(left); lay(right)
    for (const [side, s] of [['left', left], ['right', right]] as const) for (const o of things) {
      if (!o.node.visible) continue
      back.copy(o.node.matrixWorld).invert()
      for (let k = 0; k < s.i.length; k += 2) tell(`${side} ${s.name[k]} in ${o.name}`, -o.far(p.fromArray(s.at, k * 3).applyMatrix4(back)) * 1000, s.name[k]!, 3, 6)
      for (let k = 0; k < o.at.length; k += 3) { const d = sunk(s, p.fromArray(o.at, k).applyMatrix4(o.node.matrixWorld)); if (d.mm > 0) tell(`${o.name} in ${side} ${d.name}`, d.mm, d.name, 6, 8.5) }
    }
    for (const [a, one, b, other] of [['left', left, 'right', right], ['right', right, 'left', left]] as const) for (let k = 0; k < one.at.length; k += 6) { const d = sunk(other, p.fromArray(one.at, k)); if (d.mm > 0) tell(`${a} ${one.name[k / 3]} in ${b} ${d.name}`, d.mm, one.name[k / 3]!, 6, 8.5) }
  }
  return { look, worst }
}
it.each(IDS)('%s: both hands clear the metal on every frame of a reload interrupted by the trigger or sights', async id => {
  const g = await play(id, 0), { keys, w } = g, r = GUNS[id].feel.reload, { look, worst } = three(true)
  for (const ticks of [1, 3]) {
    keys.clear(); w.reset()
    if (id !== 'sidearm') w.give(id)
    for (let i = 0; i < 60; i++) g.step()
    const quick = ticks === 3, slot = w.slots[w.active]!
    if (quick) w.setPerks(new Set(['quickhands']))
    slot.mag = quick ? 0 : Math.min(2, w.stats[id].mag - 1); slot.reserve = 60
    // Fire with the left hand still reaching for a magazine or carrying a shell.
    // With Quick Hands, aim as soon as the bolt is home, or fire after one shell.
    const aim = r.kind === 'mag' && quick
    const at = r.kind === 'single' ? r.open + r.each * (quick ? 1.55 : 0.55)
      : quick || !slot.mag ? r.in + r.rack + 0.01 : id === 'sidearm' ? r.out * 0.8 : r.in + 0.01
    const stop = Math.ceil(at / STEP / (quick ? 1.45 : 1))
    keys.tap('reload')
    const finish = id === 'pump' && r.kind === 'single' ? Math.ceil((r.each + r.close) / STEP) : 0
    for (let i = 0; i < stop + finish + 18; i++) {
      if (i === stop) { if (aim) keys.press('aim'); else keys.tap('fire') }
      const draw = (i + 1) % ticks === 0
      g.step(draw ? ticks : 0)
      if (draw && i >= stop) await look(g, (i - stop) * STEP)
    }
    expect(w.reloading).toBe(0)
    expect([...worst.values()].map(w => w.say), ticks + ' ticks').toEqual([])
  }
}, 60000)

it.each(WAYS)('%s, empty %s, level %i: no hand goes through the metal in any frame, nor through the other', async (id, empty, level) => {
  const { look, worst } = three(id === 'pump' || id === 'sidearm'); await reload(id, empty, level, look, 2)
  if (process.env.TELL) console.log(id, empty, level, [...worst.values()].map(w => `${w.say}, ${w.frames} looks`).join('\n'))
  expect([...worst.values()].map(w => w.say)).toEqual([])
}, 90000)
it.each(IDS.filter(id => GUNS[id].feel.jam))('%s: and in none while a jam is racked', async id => {
  const { look, worst } = three(), g = await play(id, 5), slot = g.slot as Slot; slot.jam = 'felt'; g.keys.tap('fire'); let near = 9, far = -9
  for (let i = 0; i < 50; i++) { g.step(); await look(g, i * STEP); const z = g.model.parts.get('bolt')!.node.position.z; near = Math.min(near, z); far = Math.max(far, z) }
  if (process.env.TELL) console.log(id, 'jam', [...worst.values()].map(w => `${w.say}, ${w.frames} looks`).join('\n'))
  expect(slot.jam).toBeUndefined(); expect(far - near).toBeGreaterThan(0.03); expect([...worst.values()].map(w => w.say)).toEqual([])
}, 90000)
it.each(IDS)('%s: the arms come from below only for a gun that is held further out, and from where they were for all others and in a reload', async id => {
  const p = await play(id, 1), { arms } = p.look.reach, far = HOLDS[id]!.out !== undefined, was = (side: 'left' | 'right') => { const { shoulder, pole } = arms[side], x = side === 'left' ? -1 : 1; return shoulder.distanceTo(V(0.2 * x, -0.27, 0.06)) + pole.distanceTo(V(0.75 * x, -1, 0).normalize()) }
  const now = () => Math.max(was('left'), was('right')), least = () => Math.min(was('left'), was('right'))
  if (far) expect(least()).toBeGreaterThan(0.1); else expect(now()).toBeLessThan(1e-6)
  p.keys.press('aim'); for (let i = 0; i < 60; i++) p.step(); if (far) expect(least()).toBeGreaterThan(0.1); else expect(now()).toBeLessThan(1e-6)
  p.keys.clear(); p.slot.mag = 0; p.keys.tap('reload'); for (let i = 0; i < 60; i++) p.step(); expect(p.stage).not.toBe('none'); expect(now()).toBeLessThan(0.01)
})

it.each([1, 3])('Tallyman: Quick Hands keeps one grip through each stroke, drawing every %i ticks', async ticks => {
  const g = await play('sidearm', 0), wrist = g.look.reach.arms.left.bones.get('hand')!
  const poses = new Map<string, THREE.Matrix4>()
  g.w.setPerks(new Set(['quickhands']))
  g.keys.tap('reload')
  for (let i = 1; i <= 90; i++) {
    const draw = i % ticks === 0
    g.step(draw ? ticks : 0)
    if (!draw) continue
    const { keys, t } = g.look.last.left
    if (keys !== TALLY.left) continue
    const stroke = t >= 1.175 && t <= 1.38 ? 'out' : t >= 1.515 && t <= 1.8 ? 'in' : t >= 2.6 && t <= 2.85 ? 'rack' : ''
    if (!stroke) continue
    g.ctx.scene.updateMatrixWorld(true)
    const part = g.model.parts.get(stroke === 'rack' ? 'bolt' : 'mag')!.node
    const grip = part.matrixWorld.clone().invert().multiply(wrist.matrixWorld)
    const key = stroke === 'rack' ? 'rack' : 'mag'
    const reference = poses.get(key)
    if (reference) expect(Math.max(...grip.elements.map((n, j) => Math.abs(n - reference.elements[j]!))), stroke).toBeLessThan(0.0001)
    else poses.set(key, grip)
    poses.set(stroke, grip)
  }
  expect([...poses.keys()]).toEqual(['mag', 'out', 'in', 'rack'])
  expect(g.stage).toBe('done')
}, 60000)

it('Tallyman: closes knuckles before the pads and uncurls as the slide runs forward', async () => {
  const g = await play('sidearm', 4), arm = g.look.reach.arms.left
  const joints = ['middle1', 'middle3', 'thumb1'].map(name => arm.bones.get(name)!)
  const reload = GUNS.sidearm.feel.reload
  if (reload.kind !== 'mag') throw new Error('expected magazine reload')
  const marks = [2.46, 2.54, 2.7, 2.92, 3], poses: THREE.Quaternion[][] = []
  g.keys.tap('reload')
  for (let i = 0; i < 100 && poses.length < marks.length; i++) {
    g.step()
    const { keys, t } = g.look.last.left
    if (keys === TALLY.left && Math.abs(t - marks[poses.length]!) < STEP / (2 * reload.rack)) poses.push(joints.map(o => o.quaternion.clone().normalize()))
  }
  expect(poses).toHaveLength(marks.length)
  // Measure each joint in its parent space, so moving the wrist can't
  // stand in for finger motion. Compare fractions of each joint's range.
  const angle = (pose: number, joint: number) => poses[pose]![joint]!.angleTo(poses[2]![joint]!)
  for (const [open, halfway] of [[0, 1], [4, 3]] as const) {
    expect(angle(open, 0)).toBeGreaterThan(0.2)
    expect(angle(open, 1)).toBeGreaterThan(0.18)
    expect(angle(open, 2)).toBeGreaterThan(0.45)
    const knuckle = angle(halfway, 0) / angle(open, 0)
    const pad = angle(halfway, 1) / angle(open, 1)
    // Knuckle closes first on approach and opens first on release.
    expect(open === 0 ? pad - knuckle : knuckle - pad).toBeGreaterThan(0.12)
  }
}, 60000)

// Measure the skinned glove in part space. A fingertip pinch can pass a
// distance check even with daylight between the knuckles and the slide.
it.each([false, true])('Tallyman: holds the magazine both ways, seats it, then grips and releases the slide, empty %s', async empty => {
  const g = await play('sidearm', empty ? 0 : 3), arm = g.look.reach.arms.left
  const glove = skin(arm.mesh, 1, true), hand = arm.bones.get('hand')!, tip = arm.bones.get('middle3')!
  const mag = g.model.parts.get('mag')!, slide = g.model.parts.get('bolt')!
  const steel = metal(mag.node, new Set(), 0.006), top = metal(slide.node, new Set(), 0.006)
  const at = V(), back = new THREE.Matrix4(), curled = V(), fingers = ['index', 'middle', 'ring', 'little', 'thumb', 'cup', 'hand']
  const check = (part: typeof mag, surface: typeof steel, t: number, pressing = false) => {
    back.copy(part.node.matrixWorld).invert()
    const gaps = fingers.map(() => Infinity), roots = fingers.map(() => Infinity)
    let littleTip = Infinity
    for (const [k, i] of glove.i.entries()) {
      const j = fingers.findIndex(f => glove.name[k]!.startsWith(f))
      if (j < 0) continue
      glove.mesh.getVertexPosition(i, at).applyMatrix4(glove.mesh.matrixWorld).applyMatrix4(back)
      const gap = surface(at)
      gaps[j] = Math.min(gaps[j]!, gap)
      if (glove.name[k]!.startsWith('little3')) littleTip = Math.min(littleTip, gap)
      if (!FINGER.test(glove.name[k]!)) roots[j] = Math.min(roots[j]!, gap)
    }
    const label = `${part.node.name} at ${t.toFixed(3)}: ${gaps.map(n => (n * 1000).toFixed(1)).join(' ')} mm`
    if (process.env.TELL) console.log(label)
    expect(Math.min(...gaps), label).toBeGreaterThan(-0.003)
    if (part === mag) expect(Math.min(gaps[5]!, gaps[6]!), label).toBeLessThan(0.001)
    if (pressing) return
    if (part === mag) expect(littleTip, label).toBeLessThan(0.001)
    expect(gaps[4], label).toBeLessThan(0.001)
    expect(gaps.slice(0, 4).filter(d => d < 0.001).length, label).toBeGreaterThanOrEqual(part === mag ? 3 : 4)
    expect(Math.min(...roots.slice(0, 4)), label).toBeLessThan(0.001)
  }
  let pull = 0, lift = 0, rack = 0, close = 0, peak = 0, free = 0
  g.keys.tap('reload')
  for (let i = 0; i < 150 && g.stage !== 'done'; i++) {
    g.step()
    const { keys, t } = g.look.last.left
    if (keys !== TALLY.left) continue
    g.ctx.scene.updateMatrixWorld(true); arm.mesh.skeleton.update()
    const finger = tip.getWorldPosition(at).applyMatrix4(back.copy(hand.matrixWorld).invert())
    if (t >= 1 && t < 1.065) curled.copy(finger)
    const y = -mag.now[1]
    if (t >= 1.175 && t < 1.38 || t >= 1.515 && t <= 1.8) {
      close = Math.max(close, curled.distanceTo(finger))
      expect(mag.node.visible).toBe(true)
      expect(g.model.spent).toBe(empty && t < 1.46)
      if (t < 1.46) pull = Math.max(pull, y)
      else lift = Math.max(lift, y)
      check(mag, steel, t)
    }
    if (t >= 1 && t < 1.175 || t > 1.8 && t <= 2) check(mag, steel, t, true)
    if (t >= 2) expect(y).toBeCloseTo(0, 6)
    if (t >= 2.6 && t <= 2.85) {
      rack++; peak = Math.max(peak, slide.now[2])
      check(slide, top, t)
    }
    if (t >= 3 && t < 3.1) {
      expect(slide.now[2]).toBeCloseTo(0, 6)
      free++
    }
  }
  expect(g.stage).toBe('done')
  expect(close).toBeGreaterThan(0.018)
  expect(Math.min(pull, lift)).toBeGreaterThan(0.14)
  expect(rack).toBeGreaterThanOrEqual(5)
  expect(peak).toBeGreaterThan(0.04)
  expect(free).toBeGreaterThan(0)
}, 60000)

it.each([false, true])('pump: turns the latch, pinches the rims and lets go before they seat, paired %s', async pair => {
  const g = await play('pump', 0), slot = g.slot as Slot
  const stroke = pair ? PAIR : GULL, hand = g.look.reach.arms.left.bones.get('hand')!
  g.ctx.bus.emit('run:start', { seed: pair ? 3 : 7 })
  slot.spent = 3; slot.reserve = 2; g.keys.tap('reload')
  const glove = (side: 'left' | 'right') => skin(g.look.reach.arms[side].mesh, 1)
  const left = glove('left'), right = glove('right'), part = (s: string) => g.model.parts.get(s)!.node
  const shell = part('shell'), lever = part('lever'), brass = metal(shell, new Set(), 0.006), pad = metal(lever, new Set(), 0.006)
  const at = V(), back = new THREE.Matrix4(), held = new Set<number>(), flying = new Set<number>()
  function contact(s: Skin, node: THREE.Object3D, surface: ReturnType<typeof metal>, finger: string, t: number) {
    back.copy(node.matrixWorld).invert()
    let d = Infinity
    for (const [k, i] of s.i.entries()) if (s.name[k]!.startsWith(finger)) {
      s.mesh.getVertexPosition(i, at).applyMatrix4(s.mesh.matrixWorld).applyMatrix4(back)
      d = Math.min(d, surface(at))
    }
    const message = `${finger} to ${node.name} at ${t.toFixed(3)}`
    if (process.env.TELL) console.log(message, d * 1000)
    expect(d, message).toBeGreaterThan(-0.003)
    expect(d, message).toBeLessThan(0.001)
  }
  const finger = g.look.reach.arms.left.bones.get(pair ? 'ring3' : 'index3')!
  let swept = 0, curled = 0
  const lifted = V()
  for (let i = 0; i < 180 && g.stage !== 'done'; i++) {
    g.step(); g.ctx.scene.updateMatrixWorld(true)
    const { keys, t } = g.look.last.left
    if (keys === stroke.go && t >= UNLOCK && t <= 0.24) {
      right.mesh.skeleton.update(); contact(right, lever, pad, 'thumb', t); swept++
    }
    if (keys !== stroke.feed || t >= SEAT) continue
    expect(shell.visible).toBe(true)
    const wrist = hand.getWorldPosition(V())
    if (t <= RELEASE) {
      left.mesh.skeleton.update()
      const other = pair ? part('port') : shell
      expect(other.visible).toBe(true)
      // The moving finger wraps down onto the shell. Measure its travel
      // relative to the palm so swinging a frozen hand cannot pass.
      const tip = finger.getWorldPosition(V()).applyMatrix4(back.copy(hand.matrixWorld).invert())
      if (t >= 0.16 && t < 0.2) lifted.copy(tip)
      if (t >= 0.34 && t < 0.38) {
        expect(lifted.length()).toBeGreaterThan(0)
        expect(lifted.distanceTo(tip)).toBeGreaterThan(0.008)
        curled++
      }
      if (pair || t >= 0.32) contact(left, shell, brass, 'index', t)
      if (pair && t >= 0.32) contact(left, other, brass, 'ring', t)
      contact(left, shell, brass, 'thumb', t)
      contact(left, other, brass, 'middle', t)
      if (pair) contact(left, other, brass, 'thumb', t)
      if (t >= 0.2) {
        // Back of the glove towards the eye, thumb supporting the hulls.
        const eye = g.ctx.camera.getWorldPosition(V()).sub(wrist).normalize()
        expect(V(0, 0, -1).transformDirection(hand.matrixWorld).dot(eye)).toBeLessThan(0)
        held.add(slot.mag)
      }
    } else if (t >= 0.61) {
      expect(wrist.distanceTo(shell.getWorldPosition(V()))).toBeGreaterThan(0.2)
      if (pair) expect(wrist.distanceTo(part('port').getWorldPosition(V()))).toBeGreaterThan(0.18)
      flying.add(slot.mag)
    }
  }
  expect(curled).toBeGreaterThanOrEqual(pair ? 1 : 2)
  expect(swept).toBeGreaterThan(2)
  expect([...held]).toEqual(pair ? [0] : [0, 1])
  expect([...flying]).toEqual([...held])
  expect(g.stage).toBe('done')
}, 30000)

it.each(['eject', 'single', 'pair', 'top-up', 'flight'] as const)('pump: keeps only supported shells still during interruption at %s', async when => {
  const mag = when === 'top-up' ? 1 : 0
  const p = await play('pump', mag), slot = p.slot as Slot
  const paired = when === 'pair' || when === 'flight'
  p.ctx.bus.emit('run:start', { seed: paired ? 3 : 7 })
  slot.spent = mag ? 1 : 3; slot.reserve = 2
  p.keys.tap('reload')
  const part = (name: string) => p.model.parts.get(name)!.node
  const stroke = paired ? PAIR : GULL
  const at = when === 'eject' ? stroke.go : stroke.feed
  const moment = when === 'eject' ? 0.71 : when === 'flight' ? 0.49 : 0.33
  for (let i = 0; i < 100 && (p.look.last.left.keys !== at || p.look.last.left.t < moment); i++) p.step()
  expect(p.look.last.left.keys).toBe(at)
  expect(p.look.last.left.t).toBeGreaterThanOrEqual(moment)
  const loose = when === 'eject' ? ['port', 'starboard'] : paired ? ['shell', 'port'] : ['shell']
  const before = loose.map(name => { expect(part(name).visible).toBe(true); return part(name).position.clone() })
  p.keys.tap(when === 'eject' ? 'swap' : 'melee')
  p.step()
  if (when !== 'eject') expect(p.ctx.scene.getObjectByName('knife')!.parent!.visible).toBe(true)
  const released = when === 'eject' || when === 'flight'
  for (const [i, name] of loose.entries()) {
    expect(part(name).visible).toBe(released)
    if (released) expect(part(name).position.distanceTo(before[i]!)).toBeGreaterThan(0.005)
  }
  if (mag) expect(part('starboard').visible).toBe(true)
  expect([slot.mag, slot.reserve]).toEqual([mag, 2])
}, 30000)
