// The arms on the guns they hold, in the real game: what a hand carries does not slip, nothing jumps, and no finger goes through the metal.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type WeaponId } from '../../src/contract.ts'
import { createPlayer, type Body } from '../../src/player/index.ts'
import { HELDS } from '../../src/weapons/grips.ts'
import { createWeapons } from '../../src/weapons/index.ts'
import { through, type Key, type Mark, type Reach } from '../../src/weapons/reach.ts'
import type { Fitted } from '../../src/weapons/arms.ts'
import type { Model } from '../../src/weapons/rig.ts'
import { box, createStage } from '../player/room.ts'
import { gltf, skinned } from './files.ts'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), IDS = Object.keys(HELDS) as WeaponId[], arms = skinned('weapons/arms.glb')

interface Look { reach: Reach; last: { left: { keys: readonly Key[] | null; t: number } }; known: Map<string, { model: Model; told: Record<string, Fitted> }> }
async function play(gun: WeaponId, mag: number, level = 0) {
  const s = createStage([box(-30, -1, -60, 30, 0, 30)], [], V(0, 0, 0), 1e6), { ctx, keys } = s; (ctx as { assets: unknown }).assets = { gltf: (path: string) => path === 'weapons/arms.glb' ? arms : gltf(path) }
  const me = ctx.player = createPlayer(ctx) as Body, w = ctx.weapons = createWeapons(ctx); await me.init(); await w.init(); ctx.bus.emit('screen', { screen: 'play', from: 'menu' })
  let stage = 'none'; ctx.bus.on('weapon:reload', e => { stage = e.stage })
  const step = () => { ctx.now += STEP; me.step(STEP); w.step(STEP); me.frame(STEP, 1); w.frame(STEP, 1); for (const k of ['reload', 'swap', 'melee', 'fire', 'aim'] as const) keys.input.pressed(k) }
  if (gun !== 'sidearm') w.give(gun); for (let i = 0; i < 120; i++) step()
  const slot = w.slots.find(x => x?.id === gun)!; slot.mag = mag; slot.level = level
  const look = ctx.scene.getObjectByName('arms in the game')!.userData as Look, model = look.known.get(gun)!.model
  return { ...s, w, step, slot, look, model, get stage() { return stage } }
}
/** Every reload there is: from empty and not, as it was bought and overhauled. */
const WAYS = IDS.flatMap(id => [[id, true, 0], [id, false, 0], [id, true, 1], [id, false, 1]] as [WeaponId, boolean, number][])
/** All of it, frame by frame, and a little of what comes after. No two reloads are the same, so some tests look at more than one. */
async function reload(id: WeaponId, empty: boolean, level: number, each: (p: Awaited<ReturnType<typeof play>>, time: number) => void, times = 1) {
  const p = await play(id, 2, level)
  for (; times > 0; times--) {
    p.slot.mag = empty ? 0 : 2; p.slot.reserve = 60; p.step(); each(p, 0); if (p.stage === 'none' || p.stage === 'done') p.keys.tap('reload'); let after = 0
    for (let i = 1; i < 900 && after < 20; i++) { p.step(); each(p, i * STEP); if (p.stage === 'done' && i > 5) after++ }
    expect(p.stage).toBe('done')
  }
}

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
  it('lets an old magazine fall once, and not again in a reload that a swap has cut in two', async () => {
    const p = await play('sidearm', 0), old = p.look.reach.root.getObjectByName('old magazine')!, has = () => p.w.slots[p.w.active]!.id
    const step = (n: number) => { let seen = 0; for (let i = 0; i < n; i++) { p.step(); if (old.visible) seen++ } return seen }, full = () => { let i = 0, seen = 0; while (p.slot.mag === 0 && i++ < 200) seen += step(1); return seen }
    p.w.give('pump'); p.keys.tap('swap'); let i = 0; while (p.stage !== 'out' && i++ < 200) step(1); expect(old.visible && has() === 'sidearm').toBe(true)
    p.keys.tap('swap'); step(40); expect(has()).toBe('pump'); expect(old.visible).toBe(false)
    p.keys.tap('swap'); expect(full()).toBe(0); expect(p.slot.mag).toBeGreaterThan(0); step(90)
    // And the next empty one falls again.
    p.slot.mag = 0; p.keys.tap('reload'); expect(full()).toBeGreaterThan(20)
  })
  it.each(WAYS)('%s, empty %s, level %i: with fewer flashes the gun goes down out of the picture, and nothing crosses it', async (id, empty, level) => {
    const at = V(); let high = -9
    await reload(id, empty, level, p => {
      p.ctx.settings.fewerFlashes = true; if (p.stage !== 'out') return // from the old one out to the new one in
      p.ctx.scene.updateMatrixWorld(true); const eye = p.ctx.camera.matrixWorld.clone().invert(), low = -Math.tan(THREE.MathUtils.degToRad((p.ctx.camera as THREE.PerspectiveCamera).fov / 2))
      for (const side of ['left', 'right'] as const) for (const bone of ['hand', 'middle1', 'index3', 'thumb3']) { at.setFromMatrixPosition(p.look.reach.arms[side].bones.get(bone)!.matrixWorld).applyMatrix4(eye); if (at.z < -0.02) high = Math.max(high, at.y / -at.z - low) }
    })
    expect(high).toBeGreaterThan(-9); expect(high).toBeLessThan(0)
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
    expect(held.size).toBeGreaterThan(0); if (process.env.TELL) console.log(id, empty, level, 'fastest', (most / STEP).toFixed(1), 'm/s')
  })
})

/** The two outer joints of every finger, on both hands. */
const FINGER = /^(index|middle|ring|little|thumb)[23]/
/** The faces of a thing in its own space, in boxes of 8 mm. */
function metal(node: THREE.Object3D, others: ReadonlySet<THREE.Object3D>) {
  const C = 0.008, whole = new THREE.Box3(), boxes = new Map<number, THREE.Triangle[]>(), key = (x: number, y: number, z: number) => (Math.floor(x / C) + 512) * 1048576 + (Math.floor(y / C) + 512) * 1024 + Math.floor(z / C) + 512, back = node.matrixWorld.clone().invert()
  const walk = (o: THREE.Object3D) => {
    if (o !== node && others.has(o)) return
    const m = o as THREE.Mesh; if (m.isMesh) {
      const at = m.geometry.getAttribute('position'), index = m.geometry.index!, to = back.clone().multiply(m.matrixWorld), P = [V(), V(), V()]
      for (let i = 0; i < index.count; i += 3) {
        P.forEach((p, k) => p.fromBufferAttribute(at, index.getX(i + k)).applyMatrix4(to)); const t = new THREE.Triangle(...P.map(p => p.clone()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]); if (t.getArea() < 1e-12) continue
        const b = new THREE.Box3().setFromPoints(P); whole.union(b)
        for (let x = Math.floor(b.min.x / C); x <= Math.floor(b.max.x / C); x++) for (let y = Math.floor(b.min.y / C); y <= Math.floor(b.max.y / C); y++) for (let z = Math.floor(b.min.z / C); z <= Math.floor(b.max.z / C); z++) { const k = key((x + 0.5) * C, (y + 0.5) * C, (z + 0.5) * C); let l = boxes.get(k); if (!l) boxes.set(k, l = []); l.push(t) }
      }
    }
    for (const c of o.children) walk(c)
  }
  walk(node); const on = V(), n = V()
  /** How far a place is outside of it, below 0 inside. Outside of all of it: 1. It looks ring by ring until no nearer face can come, so that a place deep inside is found as well. */
  return (p: THREE.Vector3) => {
    if (!whole.containsPoint(p)) return 1
    let best = Infinity, out = 1, sure = 0
    for (let ring = 0; best > (ring - 1) * C; ring++) for (let x = -ring; x <= ring; x++) for (let y = -ring; y <= ring; y++) for (let z = -ring, by = Math.max(Math.abs(x), Math.abs(y)) === ring ? 1 : ring * 2 || 1; z <= ring; z += by) for (const t of boxes.get(key(p.x + x * C, p.y + y * C, p.z + z * C)) ?? []) {
      t.closestPointToPoint(p, on); const d = on.distanceTo(p); if (d > best + 1e-6) continue
      // On an edge two faces are as near. The one that looks at the place more squarely says which side it is on.
      t.getNormal(n); const side = n.dot(on.sub(p).negate()) / Math.max(d, 1e-9); if (d > best - 1e-6 && Math.abs(side) <= sure) continue
      best = Math.min(best, d); sure = Math.abs(side); out = Math.sign(side) * d
    }
    return out
  }
}
it.each(WAYS)('%s, empty %s, level %i: no finger goes through the metal in any frame', async (id, empty, level) => {
  let away: { node: THREE.Object3D; name: string; far: (p: THREE.Vector3) => number }[] | null = null; const skin: { hand: THREE.SkinnedMesh; i: number; bone: string }[] = []; const deep: { mm: number; at: string }[] = [], p = V(), q = V()
  await reload(id, empty, level, (g, time) => {
    g.ctx.scene.updateMatrixWorld(true)
    if (!away) {
      const nodes = new Set([...g.model.parts.values()].map(x => x.node))
      away = [{ node: g.model.metal, name: 'body', far: metal(g.model.metal, nodes) }, ...[...g.model.parts].filter(([n]) => ['bolt', 'mag', 'pump', 'shell', 'lever'].includes(n)).map(([name, x]) => ({ node: x.node, name, far: metal(x.node, nodes) }))]
      for (const side of ['left', 'right'] as const) { const hand = g.look.reach.arms[side].mesh, index = hand.geometry.getAttribute('skinIndex'), weight = hand.geometry.getAttribute('skinWeight'); for (let i = 0; i < index.count; i += 7) { let most = 0, bone = 0; for (let k = 0; k < 4; k++) if (weight.getComponent(i, k) > most) { most = weight.getComponent(i, k); bone = index.getComponent(i, k) } const name = hand.skeleton.bones[bone]!.name; if (FINGER.test(name)) skin.push({ hand, i, bone: name }) } }
    }
    for (const s of skin) { s.hand.getVertexPosition(s.i, p).applyMatrix4(s.hand.matrixWorld); for (const a of away) { if (!a.node.visible) continue; const d = a.far(q.copy(p).applyMatrix4(a.node.matrixWorld.clone().invert())); if (d < -0.003) deep.push({ mm: d * 1000, at: `${time.toFixed(2)} ${s.bone} in ${a.name} t ${g.look.last.left.t.toFixed(2)}` }) } }
  }, 3)
  const worst = new Map<string, string>(); for (const d of deep) { const k = d.at.split(' ')[0]!; if (!worst.has(k) || parseFloat(worst.get(k)!) > d.mm) worst.set(k, `${d.mm.toFixed(1)} mm at ${d.at}`) }
  if (process.env.TELL) console.log(id, empty, level, skin.length, [...worst.values()].join('\n'))
  expect([...worst.values()]).toEqual([])
}, 60000)
