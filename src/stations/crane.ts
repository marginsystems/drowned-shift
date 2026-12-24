// The salvage crane. An electric hoist runs on a rail over a hatch, and under the hatch is the sea.
// rules says how far it is (the crate event); this file moves everything towards that, so it ends in the right place
// whatever order the events come in and however short a stage is.
import * as THREE from 'three'
import type { Ctx, Events, Spot, WeaponId } from '../contract.ts'
import type { Bits } from './bits.ts'
import { box, clamp, jitter, Kit, lathe, mix, noise, picture, pipe, plate, ribbon, smooth, type V3 } from './build.ts'
import { letters, weather } from './letters.ts'
import type { Look } from './materials.ts'
import { anchor, clearance, show, type Station } from './place.ts'
import { hang } from './wall.ts'

/** Metres and seconds, in the space of a crane spot: +z to the player, the hatch on the left, the cradle on the right. */
export const CRANE = {
  hatch: { x: -0.86, w: 1.3, d: 0.96 }, cradle: { x: 0.78, y: 0.4 },
  crate: { w: 1.06, h: 0.52, d: 0.64 }, spread: 0.74, hook: 0.2, rail: 3.35, under: -1.56, over: 0.86, rest: 0.95,
  /** The first share of the way up: the hatch opens and the empty hook goes down into the water. */
  dip: 0.2,
  /** Used while an event does not say how long its stage is. */
  lift: 3.2, roll: 3.4, offer: 9, down: 2.6, move: 5,
}
/** The jacks of the lid: how far from the middle, how long, and how high their claws stand when they touch the lid. */
const JACK = { x: 0.4, long: 0.62, top: CRANE.cradle.y + CRANE.crate.h - 0.002, down: 0.3 }
type Stage = Events['crate']['stage'] | 'idle'

/** Where the crate is on the way from a closed hatch (0) to the cradle (1). It hangs on the hook from `dip` on. Pure. */
export function crateWay(way: number): { x: number; y: number } {
  const { hatch, cradle, under, over, dip } = CRANE, s = clamp((way - dip) / (1 - dip))
  return { x: mix(hatch.x, cradle.x, smooth(s, 0.46, 0.8)), y: s < 0.7 ? mix(under, over, smooth(s, 0, 0.52)) : mix(over, cradle.y, smooth(s, 0.76, 1)) }
}
/** How high the hook hangs above the floor on that way. high is where it waits while the hatch is shut. Pure. */
export function hookWay(way: number, high: number): number {
  const { crate, spread, under, dip } = CRANE, grip = crate.h + spread + 0.04
  return way < dip ? mix(high, under + grip, smooth(way, 0.04, dip)) : crateWay(way).y + grip
}
/** How far the flaps of the hatch stand open on that way, in radians: wide before the hook is down there, and until it is out again. */
export const flap = (way: number) => 1.72 * smooth(way, 0, CRANE.dip * 0.5)

interface Place { spot: Spot; root: THREE.Group; cover: THREE.Object3D; rail: number; ends: [number, number] }
export interface Crane extends Station { at: Spot; readonly stage: Stage; readonly crate: number; readonly lid: number; readonly shown: WeaponId | null; readonly drowned: boolean; readonly moving: boolean }

function place(ctx: Ctx, look: Look, spot: Spot): Place {
  const root = anchor(spot, `crane:${spot.id}`), { hatch, cradle, crate } = CRANE, k = new Kit(), yellow = 0xc7982b
  const ceiling = clearance(ctx.world, spot, [0, 1, 0], [0, 1, 0], 9) + 1, rail = Math.min(CRANE.rail, Math.max(2.95, ceiling - 0.3))
  const ends: [number, number] = [-clearance(ctx.world, spot, [0, rail - 0.15, 0], [-1, 0, 0], 5.5), clearance(ctx.world, spot, [0, rail - 0.15, 0], [1, 0, 0], 5.5)]
  // The rail: a steel joist on hangers, and a rubber curtain at each end that the hoist runs through.
  const long = ends[1] - ends[0], mid = (ends[0] + ends[1]) / 2
  for (const y of [0, 0.16]) k.box('paint', long, 0.014, 0.12, { at: [mid, rail + y, 0], color: yellow, shade: 0.75 })
  k.box('paint', long, 0.15, 0.01, { at: [mid, rail + 0.08, 0], color: yellow, shade: 0.6 })
  for (let x = ends[0] + 0.5; x < ends[1]; x += 1.6) { const up = Math.min(ceiling, rail + 2.4) - rail - 0.16; if (up > 0.02) { k.box('steel', 0.05, up, 0.05, { at: [x, rail + 0.16 + up / 2, 0] }); k.box('steel', 0.16, 0.02, 0.16, { at: [x, rail + 0.18, 0] }) } }
  for (const s of [0, 1]) {
    const x = ends[s], way = s ? -1 : 1
    k.box('plain', 0.05, 0.95, 0.9, { at: [x + way * 0.03, rail - 0.3, 0], color: 0x050505 })
    for (const z of [-0.45, 0.45]) k.box('paint', 0.1, 1.05, 0.06, { at: [x + way * 0.05, rail - 0.3, z], color: yellow, shade: 0.7 })
    k.box('paint', 0.1, 0.06, 0.96, { at: [x + way * 0.05, rail + 0.24, 0], color: yellow, shade: 0.7 })
    for (let i = 0; i < 7; i++) k.box('plain', 0.006, 0.86, 0.115, { at: [x + way * (0.08 + (i % 2) * 0.008), rail - 0.32, (i - 3) * 0.12], rot: [0, 0, jitter(i + s) * 0.03], color: 0x2c2620, rough: 0.7 })
  }
  // The hatch: an angle-iron frame let into the floor, painted against stumbling.
  const hw = hatch.w / 2 + 0.05, hd = hatch.d / 2 + 0.05
  for (const s of [-1, 1]) { k.box('paint', hw * 2 + 0.1, 0.035, 0.1, { at: [hatch.x, 0.0175, s * hd], color: yellow }); k.box('paint', 0.1, 0.035, hd * 2 - 0.1, { at: [hatch.x + s * hw, 0.0175, 0], color: yellow }) }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.bolt(hatch.x + sx * hw, 0.034, sz * hd, 0.014, { rot: [0, 0, 0] })
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box('paint', 0.07, 0.002, 0.098, { at: [hatch.x + (i - 4) * 0.155, 0.0362, s * hd], rot: [0, 0.6, 0], color: 0x15130f, bevel: 0.0005 })
  // The cradle: two trestles of angle iron with a wooden bearer, so that the crate stands at a good height to look into.
  for (const s of [-1, 1]) {
    const x = cradle.x + s * 0.36
    k.box('wood', 0.1, 0.07, crate.d + 0.12, { at: [x, cradle.y - 0.035, 0], plank: 4 })
    for (const z of [-1, 1]) { k.box('steel', 0.045, cradle.y - 0.07, 0.045, { at: [x, (cradle.y - 0.07) / 2, z * (crate.d / 2)] }); k.box('steel', 0.13, 0.01, 0.13, { at: [x, 0.005, z * (crate.d / 2)] }) }
    k.box('steel', 0.03, 0.04, crate.d, { at: [x, 0.13, 0] }); k.box('steel', 0.72, 0.035, 0.03, { at: [cradle.x, cradle.y - 0.13, s * crate.d / 2] })
  }
  const pic = look.sheet.picture('salvage', 512, 128, (g, w, h) => {
    g.fillStyle = '#c7982b'; g.fillRect(-2, -2, w + 4, h + 4); weather(g, w, h, 9); g.strokeStyle = '#17140e'; g.lineWidth = 6; g.strokeRect(11, 11, w - 22, h - 22)
    letters(g, 'Salvage', w / 2, h / 2 + 28, { size: 57, weight: 0.2, align: 'center', hand: 0.8 })
  })
  k.box('steel', 0.76, 0.2, 0.012, { at: [cradle.x, cradle.y - 0.17, crate.d / 2 + 0.035], shade: 0.6 }).add('sign', picture(0.74, 0.185, pic), { at: [cradle.x, cradle.y - 0.17, crate.d / 2 + 0.0425] })
  root.add(k.mesh(look, `crane:${spot.id}`))
  // While the crane is somewhere else, a plate is bolted over the hatch.
  const c = new Kit(); c.box('steel', hatch.w + 0.02, 0.014, hatch.d + 0.02, { at: [hatch.x, 0.028, 0] }); for (const s of [-1, 1]) c.box('steel', hatch.w + 0.1, 0.02, 0.05, { at: [hatch.x, 0.045, s * 0.25], shade: 0.8 }).bolt(hatch.x + s * 0.62, 0.05, 0.25, 0.014, { rot: [0, 0, 0] }).bolt(hatch.x + s * 0.62, 0.05, -0.25, 0.014, { rot: [0, 0, 0] })
  const cover = c.mesh(look, 'hatch-cover'); root.add(cover); show(look, root)
  return { spot, root, cover, rail, ends }
}

function hoist(look: Look): THREE.Object3D {
  const k = new Kit(), red = 0x9c3423
  // A trolley with four wheels on the lower flange, the motor on one side, the gearbox and brake on the other.
  for (const x of [-0.17, 0.17]) for (const z of [-1, 1]) { k.add('steel', lathe([[0, -0.014], [0.05, -0.014], [0.05, -0.014], [0.042, 0.012], [0, 0.012]], 16), { at: [x, 0.058, z * 0.04], rot: [z * Math.PI / 2, 0, 0] }); k.box('steel', 0.03, 0.22, 0.012, { at: [x, -0.04, z * 0.075] }) }
  for (const z of [-1, 1]) k.box('steel', 0.46, 0.09, 0.012, { at: [0, 0.03, z * 0.078], shade: 0.8 })
  k.box('steel', 0.46, 0.03, 0.17, { at: [0, -0.14, 0] })
  k.add('paint', lathe([[0, -0.2], [0.1, -0.2], [0.115, -0.18], [0.115, 0.14], [0.1, 0.17], [0, 0.17]], 24), { at: [-0.2, -0.29, 0], rot: [0, 0, Math.PI / 2], color: red, rust: 0.25 })
  for (let i = 0; i < 9; i++) k.box('paint', 0.26, 0.012, 0.012, { at: [-0.2, -0.29 + Math.cos(i / 9 * 6.283) * 0.119, Math.sin(i / 9 * 6.283) * 0.119], rot: [-i / 9 * 6.283, 0, 0], color: red, shade: 0.8 })
  k.box('paint', 0.22, 0.27, 0.24, { at: [0.1, -0.3, 0], color: red, bevel: 0.016, rust: 0.25 }).add('steel', lathe([[0, 0], [0.09, 0], [0.09, 0.04], [0.06, 0.06], [0, 0.06]], 18), { at: [0.21, -0.3, 0], rot: [0, 0, -Math.PI / 2] })
  k.box('steel', 0.16, 0.2, 0.16, { at: [0.12, -0.51, 0.07], color: 0x3c3a35, bevel: 0.02 })
  for (const x of [-0.02, 0.2]) k.bolt(x, -0.2, 0.121).bolt(x, -0.4, 0.121)
  // The lamp on its bracket, and the cable of the push buttons.
  k.box('steel', 0.03, 0.14, 0.03, { at: [-0.44, -0.33, 0] }).box('steel', 0.1, 0.02, 0.03, { at: [-0.4, -0.27, 0] }).add('steel', lathe([[0.03, 0.03], [0.055, 0.02], [0.055, 0], [0.03, 0]], 16), { at: [-0.44, -0.41, 0] })
  const cable: V3[] = [[0.02, -0.4, 0.12], [0.03, -0.7, 0.24], [0.05, -1.1, 0.27], [0.05, -1.42, 0.27]]
  k.add('plain', pipe(cable, 0.007, 6), { color: 0x15150f, rough: 0.6 }).box('paint', 0.06, 0.19, 0.05, { at: [0.05, -1.5, 0.27], color: 0xc7982b, bevel: 0.01 })
  for (const [y, c] of [[0.04, 0x2c6b3a], [-0.03, 0x8f2f1f]] as const) k.rod('paint', 0.014, 0.014, { at: [0.05, -1.5 + y, 0.3], rot: [Math.PI / 2, 0, 0], color: c })
  return k.mesh(look, 'hoist')
}

/** The crate without its lid, its foot at the origin. */
function crateBody(look: Look): THREE.Object3D {
  const { w, h, d } = CRANE.crate, k = new Kit(), t = 0.022, tone = 0xb9b3a0
  for (let i = 0; i < 4; i++) {
    const y = (i + 0.5) * h / 4
    for (const s of [-1, 1]) { k.box('wet', w, h / 4 - 0.006, t, { at: [0, y, s * (d / 2 - t / 2)], plank: i * 2 + s, color: tone, shade: 0.8 + noise(i + s) * 0.3 }); k.box('wet', t, h / 4 - 0.006, d - t * 2, { at: [s * (w / 2 - t / 2), y, 0], plank: i + 4, color: tone, shade: 0.75 + noise(i * s) * 0.3 }) }
    k.box('wet', w - t * 2, t, d / 4 - 0.004, { at: [0, t / 2 + 0.02, (i - 1.5) * d / 4], plank: i + 2, color: tone, shade: 0.35 })
  }
  for (const s of [-1, 1]) for (const z of [-1, 1]) { k.box('wet', 0.09, h, 0.02, { at: [s * (w / 2 - 0.05), h / 2, z * (d / 2 + 0.01)], plank: 5, color: tone, shade: 0.9 }); for (const y of [0.05, h / 2, h - 0.05]) k.bolt(s * (w / 2 - 0.05), y, z * (d / 2 + 0.02), 0.007, { rot: [z * Math.PI / 2, 0, 0] }) }
  // Two steel straps with rings: the chains of the spreader hang in them.
  for (const s of [-1, 1]) { k.box('steel', 0.005, h * 0.8, 0.06, { at: [s * (w / 2 + 0.003), h * 0.55, 0] }).add('steel', pipe([[0, 0.03, 0], [0, 0, 0.03], [0, -0.03, 0], [0, 0, -0.03]], 0.006, 6, 14, true), { at: [s * (w / 2 + 0.03), h - 0.07, 0] }) }
  const mark = look.sheet.picture('crate', 512, 160, (g, W, H) => { g.strokeStyle = '#241d16'; letters(g, 'Drowned Shift', W / 2, 78, { size: 50, weight: 0.17, align: 'center', cap: 'butt', fit: W - 30 }); letters(g, '1961 · lost at sea', W / 2, 132, { size: 29, weight: 0.15, align: 'center', cap: 'butt' }); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 240; i++) { g.globalAlpha = noise(i) * 0.8; g.fillRect(noise(i * 2) * W, noise(i * 3) * H, 3 + noise(i * 5) * 22, 1 + noise(i * 7) * 2) } })
  k.add('decal', picture(0.74, 0.23, mark), { at: [0, h / 2, d / 2 + 0.002] })
  // Weed that came up with it.
  for (let i = 0; i < 14; i++) {
    const side = i % 3, x = side === 2 ? w / 2 + 0.004 : jitter(i * 3.3) * w * 0.45, l = 0.16 + noise(i * 5) * 0.36, front = side === 1 ? -1 : 1, pts: V3[] = []
    for (let j = 0; j < 6; j++) { const u = j / 5, y = h + 0.004 - u * l; pts.push(side === 2 ? [x + 0.012, y, jitter(i) * 0.2 + Math.sin(u * 4 + i) * 0.03] : [x + Math.sin(u * 4 + i) * 0.035, y, front * (d / 2 + 0.024)]) }
    k.add('plain', ribbon(pts, 0.024 + noise(i * 9) * 0.022, side === 2 ? [1, 0, 0] : [0, 0, front]), { color: [0x24301a, 0x3a3a18, 0x31280f][i % 3], rough: 0.2 })
  }
  return k.mesh(look, 'crate')
}
/** Its hinge is along its back edge, at the origin. */
function crateLid(look: Look): THREE.Object3D {
  const { w, d } = CRANE.crate, k = new Kit(), tone = 0xb9b3a0
  for (let i = 0; i < 4; i++) k.box('wet', w + 0.02, 0.022, i === 3 ? d / 4 + 0.056 : d / 4 - 0.004, { at: [0, 0.011, (i + 0.5) * d / 4 + (i === 3 ? 0.03 : 0)], plank: i * 2 + 1, color: tone, shade: 0.85 + noise(i) * 0.25 })
  for (const s of [-1, 1]) k.box('wet', 0.08, 0.02, d - 0.02, { at: [s * (w / 2 - 0.12), 0.032, d / 2], plank: 6, color: tone })
  return k.mesh(look, 'crate-lid')
}
/** Who else was in there. Modelled by tools/stations/sculpt.py, so that the rim of the crate is 0.2 above its origin. */
function drownedOne(look: Look): THREE.Object3D { const k = new Kit(), body = look.shapes.get('drowned'); if (body) k.add('plain', body); return k.mesh(look, 'drowned') }
/** Two jacks in front of the cradle. Their claws go under the lip of the lid and lever it up. The origin is on the floor under the middle of the crate. */
function jacks(look: Look): THREE.Object3D {
  const k = new Kit(), z = CRANE.crate.d / 2 + 0.062
  for (const s of [-1, 1]) {
    const x = s * JACK.x; k.box('steel', 0.03, JACK.long, 0.022, { at: [x, JACK.top - JACK.long / 2, z] }).box('paint', 0.062, 0.05, 0.034, { at: [x, JACK.top - 0.07, z], color: 0xc7982b })
    // A rack of teeth, and the claw that bends in under the lid.
    for (let i = 0; i < 20; i++) k.box('steel', 0.024, 0.01, 0.008, { at: [x, JACK.top - 0.13 - i * 0.022, z + 0.014], shade: 0.8, bevel: 0.002 })
    k.add('steel', plate([[-0.012, -0.05], [0.012, -0.05], [0.012, -0.006], [-0.03, 0], [-0.034, -0.006], [-0.012, -0.018]], 0.05, 0.001), { at: [x, JACK.top, z], rot: [0, -Math.PI / 2, 0] })
  }
  return k.mesh(look, 'jacks')
}
export function createCrane(ctx: Ctx, look: Look, bits: Bits): Crane | null {
  if (!ctx.world.crates.length) return null
  const { hatch, crate: C } = CRANE, places = ctx.world.crates.map(s => place(ctx, look, s)), root = new THREE.Group(), v = new THREE.Vector3(), w = new THREE.Vector3(), down = new THREE.Vector3(0, -0.4, 0)
  root.name = 'crane'
  const machine = hoist(look), body = crateBody(look), lid = crateLid(look), flaps = [-1, 1].map(s => { const k = new Kit(); k.box('steel', hatch.w / 2 - 0.004, 0.012, hatch.d, { at: [-s * hatch.w / 4, 0, 0] }).box('steel', 0.03, 0.03, hatch.d - 0.1, { at: [-s * (hatch.w / 2 - 0.1), -0.02, 0], shade: 0.6 }); for (const z of [-0.3, 0.3]) k.rod('steel', 0.014, 0.12, { at: [0, 0.004, z], rot: [Math.PI / 2, 0, 0] }); const g = k.mesh(look, 'flap'); g.position.set(hatch.x + s * hatch.w / 2, 0.03, 0); return g })
  // The hook with its block, and a spreader that keeps the chains clear of the lid.
  const hook = new Kit(), S = CRANE.spread, H = CRANE.hook
  hook.add('steel', lathe([[0, 0.02], [0.05, 0.02], [0.062, 0], [0.062, -0.07], [0.03, -0.1], [0, -0.1]], 16), { at: [0, H, 0], color: 0xc7982b }).add('steel', pipe([[0, H - 0.09, 0], [0, H - 0.13, 0], [0.036, H - 0.17, 0], [0.03, H - 0.22, 0], [-0.012, H - 0.235, 0], [-0.042, H - 0.2, 0], [-0.04, H - 0.175, 0]], 0.012, 8))
  const spreader = new Kit(); spreader.box('steel', C.w + 0.1, 0.05, 0.05, { at: [0, 0, 0] }).add('steel', pipe([[0, -0.0, 0.034], [0, 0.034, 0], [0, 0, -0.034], [0, -0.034, 0]], 0.009, 6, 16, true), { at: [0, 0.04, 0], rot: [0, Math.PI / 2, 0] })
  for (const s of [-1, 1]) for (let i = 0; i < 17; i++) spreader.add('steel', box(i % 2 ? 0.008 : 0.024, 0.05, i % 2 ? 0.024 : 0.008, 0.003), { at: [s * (C.w / 2 + 0.03), -0.03 - i * 0.0455, 0] })
  const hookMesh = hook.mesh(look, 'hook'), bar = spreader.mesh(look, 'spreader')
  const load = new THREE.Group(); lid.position.set(0, C.h, -C.d / 2); bar.position.y = C.h + S - 0.0; load.add(body, lid, bar); root.add(machine, hookMesh, load, ...flaps)
  const jack = jacks(look); jack.position.x = CRANE.cradle.x; root.add(jack)
  const one = drownedOne(look); one.position.set(0, C.h * 0.35, 0.02); one.visible = false; load.add(one)
  const holder = new THREE.Group(); load.add(holder)
  // The chain. Every second link is turned by a quarter.
  const linkKit = new Kit(); linkKit.add('steel', pipe([[0, 0.03, 0], [0.0135, 0.016, 0], [0.0135, -0.016, 0], [0, -0.03, 0], [-0.0135, -0.016, 0], [-0.0135, 0.016, 0]], 0.0052, 5, 12, true), { shade: 0.9 })
  const MOST = 110, PITCH = 0.046, chain = new THREE.InstancedMesh(linkKit.geometry(), look.own('chain'), MOST); chain.castShadow = true; chain.frustumCulled = false; chain.name = 'crane:chain'; root.add(chain)
  // The sea under the floor: black, and it moves.
  const NX = 16, NZ = 12, sea = new THREE.PlaneGeometry(hatch.w, hatch.d, NX, NZ); sea.rotateX(-Math.PI / 2)
  const seaPos = sea.getAttribute('position') as THREE.BufferAttribute, seaNor = sea.getAttribute('normal') as THREE.BufferAttribute
  const seaMat = new THREE.MeshStandardMaterial({ color: 0x03080a, roughness: 0.07, metalness: 0 }); seaMat.name = 'stations:sea'
  const water = new THREE.Mesh(sea, seaMat); water.position.set(hatch.x, 0.012, 0); water.receiveShadow = true; water.name = 'crane:sea'; root.add(water)
  // The lamp: seen from the other end of the hall, in the fog too.
  const lampKit = new Kit(); lampKit.add('glow', lathe([[0, -0.09], [0.03, -0.085], [0.042, -0.05], [0.042, 0]], 14), { color: new THREE.Color(7, 2.6, 0.5) })
  const lamp = lampKit.mesh(look, 'crane-lamp'); lamp.position.set(-0.44, -0.41, 0); machine.add(lamp)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: spot(), color: 0xffa040, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 })); halo.scale.setScalar(1.1); halo.position.copy(lamp.position); halo.position.y -= 0.05; machine.add(halo)
  const light = new THREE.PointLight(0xffb060, 0, 7, 1.8); light.name = 'crane:light'; root.add(light)
  // Everything that can turn over in the crate.
  const goods = new Map<WeaponId, THREE.Object3D>(), order: WeaponId[] = []; let late = false
  for (const s of Object.values(ctx.weapons.stats)) if (s.crateOdds > 0) add(s.id)
  late = true
  /** A weapon without a model yet is left out, and tried again when rules names it. */
  function add(id: WeaponId) { const g = hang(ctx, id, 0.92); if (g) { g.object.visible = false; holder.add(g.object); goods.set(id, g.object); order.push(id); if (late) ctx.world.light(g.object) } }
  look.root.add(root)

  let here = places[0], next: Place | null = null, stage: Stage = 'idle', since = 0, long = 0, prize: WeaponId | null = null, face: WeaponId | null = null, bad = false
  let s = 0, s0 = 0, open = 0, open0 = 0, drive = 0, drive0 = 0, swing = 0, swing0 = 0, turn = 0, tilt = 0, tilt0 = 0, tiltV = 0, vx = 0, drip = 0, stir = 0, wet = 0, handed = false
  const railX = (k: number, p: Place) => k <= 0 ? hatch.x : mix(hatch.x, p.ends[0] - 0.7, k)
  function settle(p: Place) {
    here = p; root.position.copy(p.spot.position); root.rotation.y = p.spot.yaw + Math.PI; root.updateMatrixWorld()
    for (const q of places) q.cover.visible = q !== p
  }
  function appear(id: WeaponId | null) { if (id === face) return; face = id; for (const [k, g] of goods) g.visible = k === id }
  ctx.bus.on('crate', e => {
    stage = e.stage; since = 0; long = e.seconds ?? CRANE[stage === 'taken' || stage === 'sunk' ? 'down' : stage]
    if (stage === 'lift') { prize = null; bad = false; if (next) { settle(next); next = null; drive = drive0 = 0 } }
    if (stage === 'roll') { prize = e.weapon ?? null; bad = !prize; if (prize && !order.includes(prize)) add(prize) }
    if (stage === 'offer') { prize = e.weapon ?? prize; bad = false; if (prize && !order.includes(prize)) add(prize) }
    if (stage === 'move') {
      let far = Infinity, to = places[(places.indexOf(here) + 1) % places.length]
      for (const p of places) { const d = p.spot.position.distanceToSquared(e.at); if (d < far && p !== here) { far = d; to = p } }
      next = to === here ? null : to; handed = false
    }
  })
  const wants = () => stage === 'lift' || stage === 'roll' || stage === 'offer' ? 1 : 0
  return {
    get at() { return (next ?? here).spot }, get stage() { return stage }, get crate() { return s }, get lid() { return open }, get shown() { return stage === 'offer' && face && goods.has(face) ? face : null }, get drowned() { return one.visible }, get moving() { return next !== null },
    reset() {
      stage = 'idle'; since = 0; next = null; prize = null; bad = false; s = s0 = open = open0 = drive = drive0 = swing = swing0 = turn = tilt = tilt0 = tiltV = vx = stir = wet = 0; appear(null); one.visible = false; settle(places[0])
    },
    step(dt) {
      since += dt; s0 = s; open0 = open; drive0 = drive; swing0 = swing; tilt0 = tilt
      const goal = wants(), was = crateWay(s).x
      // Fast enough for the stage it is in, and faster when rules is already further.
      if (goal) s = Math.min(1, s + dt / (stage === 'lift' ? Math.max(0.8, long * 0.94) : 0.5))
      else if (open < 0.02) s = Math.max(0, s - dt / (stage === 'move' ? 1.2 : Math.max(0.8, long * 0.9)))
      const lift = s === 1 && (stage === 'roll' || stage === 'offer') ? 1 : 0
      open = lift ? Math.min(1, open + dt / 0.75) : Math.max(0, open - dt / 0.4)
      // The machine drives off only when the hook is empty.
      if (next && s === 0) {
        const pace = dt / Math.max(0.6, (Math.max(long, 2) - 1.2) / 2)
        if (!handed) { drive = Math.min(1, drive + pace); if (drive === 1) { settle(next); handed = true; drive0 = 1 } } else { drive = Math.max(0, drive - pace); if (drive === 0) { next = null; handed = false; if (stage === 'move') stage = 'idle' } }
      }
      // What hangs swings: a damped pendulum that the trolley drags about.
      const x = s > 0 ? crateWay(s).x : railX(drive, here), speed = (x - (s > 0 ? was : railX(drive0, here))) / dt, push = clamp((speed - vx) / dt, -9, 9); vx = speed
      const L = Math.max(0.5, here.rail - 0.7 - hookWay(s, CRANE.rest) - H)
      // It hangs still on the cradle, and in the hatch, whose sides guide it.
      const calm = Math.max(smooth(s, 0.93, 1), s > 0 ? 1 - smooth(crateWay(s).y, 0.1, 0.8) : 0)
      turn += (-(9.8 / L) * swing - push / L * 0.2 - turn * (0.7 + calm * 14)) * dt; swing = clamp((swing + turn * dt) * (1 - calm * 0.2), -0.2, 0.2)
      tiltV += (-(9.8 / L) * tilt + jitter(ctx.now * 7) * (s > 0 && s < 0.95 ? 0.5 : 0.06) - tiltV * (0.6 + calm * 14)) * dt; tilt = clamp((tilt + tiltV * dt) * (1 - calm * 0.2), -0.12, 0.12)
      // The one that stays, and the ones before it.
      if (stage === 'roll' && !bad && prize && open > 0.25) {
        const k = clamp(since / long), n = order.length; let tick = 0; for (let t = 0, d = 0.07; t < Math.max(0, since); t += d, d *= 1.085) tick++
        appear(k > 0.9 || n < 2 ? prize : order[(tick * 5 + Math.floor(tick / n)) % n])
      } else if (stage === 'offer') appear(prize)
      else if (stage === 'taken' || (open === 0 && stage !== 'roll')) appear(null)
      else if (stage === 'roll' && bad) appear(null)
      one.visible = (bad && open > 0.2 && (stage === 'roll' || stage === 'sunk' || stage === 'move')) || (one.visible && open > 0)
      // Water runs off it.
      const out = crateWay(s).y, wet0 = wet; wet = s > 0 && out > -0.4 ? Math.max(wet, 1) : wet; wet = Math.max(0, wet - dt * (s === 0 ? 1 : 0.16))
      if (s > CRANE.dip * 0.6 && s < 0.55 && s !== s0) stir = 1; else stir *= Math.exp(-0.9 * dt)
      drip += dt * wet * 26
      while (drip > 1) { drip--; if (s > 0 && out > 0) { load.localToWorld(v.set(jitter(ctx.now * 91) * C.w * 0.5, 0, jitter(ctx.now * 57) * C.d * 0.5)); bits.burst('drop', 1, v, down, 0.1, here.spot.position.y, 0.02) } }
      if (s0 < CRANE.dip * 0.7 && s >= CRANE.dip * 0.7) { root.localToWorld(v.set(hatch.x, 0.05, 0)); bits.burst('drop', 7, v, w.set(0, 1.3, 0), 0.5, here.spot.position.y, 0.08) }
      if (wet0 < 0.5 && wet > 0.5) { root.localToWorld(v.set(hatch.x, 0.05, 0)); bits.burst('drop', 24, v, w.set(0, 1.6, 0), 0.8, here.spot.position.y, 0.4) }
    },
    frame(t) {
      const a = clamp(1 - (ctx.now - t) * 60), k = mix(s0, s, a), o = mix(open0, open, a), d = mix(drive0, drive, a), th = mix(swing0, swing, a), tz = mix(tilt0, tilt, a), way = crateWay(k)
      const x = k > 0 ? way.x : railX(d, here), top = here.rail - 0.68, rest = smooth(k, 0.93, 1), loaded = k > CRANE.dip
      machine.position.set(x, here.rail, 0)
      const hookY = hookWay(k, mix(CRANE.rest, top - 0.4, smooth(d, 0, 0.12))), L = top - hookY, hx = x + Math.sin(th) * L, hz = Math.sin(tz) * L, hy = top - L * Math.cos(th) * Math.cos(tz)
      load.visible = loaded; load.position.set(mix(hx, way.x, rest), hy - C.h - S - 0.04, mix(hz, 0, rest)); load.rotation.set(-tz * 1.2, 0, th * 1.15)
      hookMesh.position.set(hx, hy, hz); hookMesh.rotation.set(-tz, 0, th)
      // Links from the hoist to the hook, bowed a little by their own weight when the load turns back.
      const n = Math.min(MOST, Math.max(2, Math.ceil((L - H) / PITCH))), bow = -turn * 0.05 * L
      for (let i = 0; i < n; i++) { const u = Math.min(1, i * PITCH / Math.max(0.01, L - H)); v.set(mix(x, hx, u) + Math.sin(u * Math.PI) * bow, mix(top, hy + H, u), mix(0, hz, u)); m.compose(v, q.setFromEuler(e.set(-tz, (i % 2 ? Math.PI / 2 : 0) + u * 0.5, th)), ones); chain.setMatrixAt(i, m) }
      chain.count = n; chain.instanceMatrix.needsUpdate = true
      const ang = flap(k)
      flaps[0].rotation.z = ang; flaps[1].rotation.z = -ang; water.visible = ang > 0
      // First it is levered up a hand's breadth, then it goes over.
      lid.rotation.x = -(0.16 * smooth(o, 0, 0.35) + (o > 0 && o < 0.4 ? Math.sin(o * 70) * 0.012 : 0) + 1.75 * smooth(o, 0.4, 1))
      // The jacks come up as the crate settles, follow the lid while it is levered, and sink away when it goes over.
      jack.position.y = -JACK.down * (1 - smooth(k, 0.94, 1) * (1 - smooth(o, 0.4, 0.75))) + Math.sin(0.16 * smooth(o, 0, 0.35)) * C.d * (o < 0.4 ? 1 : 0.9)
      const left = stage === 'offer' ? clamp((since - long * 0.45) / (long * 0.55)) : 0, up = smooth(o, 0.5, 1)
      holder.position.set(0, mix(C.h * 0.4, C.h + 0.24, up) - left * 0.34 + Math.sin(t * 1.7) * 0.012, 0.02); holder.rotation.set(0.18, stage === 'offer' ? Math.sin(t * 0.8) * 0.5 : t * 2.6 % 6.283, 0)
      if (one.visible) { const r = smooth(since, 0.2, 0.9); one.position.y = C.h * mix(0.1, 0.62, up * r); one.rotation.z = Math.sin(t * 1.9) * 0.03; one.rotation.x = Math.sin(t * 23) * 0.012 * r }
      if (stir > 0.003 || water.visible) {
        const P = seaPos.array as Float32Array, N = seaNor.array as Float32Array
        for (let i = 0; i < P.length; i += 3) { const px = P[i], pz = P[i + 2], r = Math.hypot(px, pz) + 0.05, c = Math.cos(r * 17 - t * 9) * 17 * 0.006 * stir, c2 = Math.cos(px * 9 + t * 1.4) * 0.03, c3 = Math.cos(pz * 11 - t * 1.1) * 0.03; P[i + 1] = Math.sin(r * 17 - t * 9) * 0.006 * stir; const nx = -(c * px / r + c2), nz = -(c * pz / r + c3), l = Math.hypot(nx, 1, nz); N[i] = nx / l; N[i + 1] = 1 / l; N[i + 2] = nz / l }
        seaPos.needsUpdate = seaNor.needsUpdate = true
      }
      const beat = 0.55 + 0.45 * Math.sin(t * 3.4), seen = d < 0.97 ? 1 : 0
      machine.visible = seen > 0; chain.visible = hookMesh.visible = seen > 0
      ;(halo.material as THREE.SpriteMaterial).opacity = 0.28 + beat * 0.32; halo.scale.setScalar(0.8 + beat * 0.5)
      if (o > 0.05) { light.position.set(way.x - (bad ? 0.35 : 0), way.y + C.h + (bad ? 0.75 : 0.55), bad ? 0.8 : 0.25); light.color.set(bad ? 0xbfd8cc : 0xffd9a0); light.intensity = 5 * o * (bad ? 0.8 : 1) } else { light.position.set(x - 0.44, here.rail - 0.6, 0.1); light.color.set(0xff9a3c); light.intensity = 3.2 * beat * seen }
    },
  }
}
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), ones = new THREE.Vector3(1, 1, 1)
let soft: THREE.Texture | null = null
/** A soft round spot, for halos. */
export function spot(): THREE.Texture {
  if (soft) return soft
  if (typeof document === 'undefined') return (soft = new THREE.Texture())
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [at, al] of [[0, 1], [0.08, 0.6], [0.25, 0.2], [0.55, 0.05], [1, 0]] as const) r.addColorStop(at, `rgba(255,255,255,${al})`)
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); soft = new THREE.CanvasTexture(c); return soft
}
