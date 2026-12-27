// The salvage crane. An electric hoist runs on a rail over a hatch, and under the hatch is the sea.
// rules says how far it is (the crate event); this file moves everything towards that, so it ends in the right place
// whatever order the events come in and however short a stage is.
import * as THREE from 'three'
import type { Ctx, Events, Spot, WeaponId } from '../contract.ts'
import { balk, type Balk } from './balk.ts'
import type { Bit, Bits } from './bits.ts'
import { box, clamp, jitter, Kit, lathe, mix, noise, picture, pipe, plate, ribbon, smooth, type V3 } from './build.ts'
import { BEHIND, BOX, payLamp, price, priceBox, type PayLamp } from './lamps.ts'
import { letters, weather } from './letters.ts'
import { CLAW } from './hands.ts'
import type { Look } from './materials.ts'
import { anchor, clearance, show, type Loan, type Station } from './place.ts'
import { BEAM, createBeams, FULL, grade, LEAN, NET, netOf, OVER, parade, TEASE, weedOf, type Grade, sitUp } from './salvage.ts'
import { hang, lightHung } from './wall.ts'

/** Metres and seconds, in the space of a crane spot: +z to the player, the hatch on the left, the cradle on the right. */
export const CRANE = {
  hatch: { x: -0.86, w: 1.3, d: 0.96 }, cradle: { x: 0.78, y: 0.4 },
  crate: { w: 1.06, h: 0.52, d: 0.64 }, spread: 0.74, hook: 0.2, rail: 3.35, under: -1.56, over: 0.86, rest: 0.95,
  /** The first share of the way up: the hatch opens and the empty hook goes down into the water. */
  dip: 0.2,
  /** Used while an event does not say how long its stage is. */
  lift: 3.2, roll: 3.4, offer: 9, down: 2.6, move: 5,
  /** How far under the hoist the hook carries a net, and the shares of the time of a move: up out of the water, away, and in at the new place. */
  carry: 0.25, haul: 0.3, leave: 0.55, enter: 0.35,
  /** The lid is held here while something knocks. No light goes from dark to full, or back, in less than fade seconds. */
  lever: 0.35, fade: 0.4,
}
/** The jacks of the lid: how far from the middle, how long, and how high their claws stand when they touch the lid. */
const JACK = { x: 0.4, long: 0.62, top: CRANE.cradle.y + CRANE.crate.h - 0.002, down: 0.3 }
/** The find hangs in two loops on two lines from the spreader, so far to each side of its middle, or this part of its length if it is short. */
const SLING = { x: 0.25, part: 0.3, line: 0.0045 }
/** The light in the crate, by what comes out of it. Before that is seen it is the same for all. */
const GLOW = { shut: new THREE.Color(0xffd9a0), great: new THREE.Color(0xffb244), good: new THREE.Color(0xfff0cf), poor: new THREE.Color(0xa7a077), bad: new THREE.Color(0x4fd6a4) }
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
/** The jolt that a knock from inside gives the crate, `since` seconds after the opening began. Pure. */
export function knock(since: number, long: number): number {
  let x = 0; for (const k of TEASE.knocks) { const t = since - k * long; if (t > 0 && t < 0.4) x += Math.exp(-t * 13) * Math.sin(t * 52) }
  return x
}

interface Place { spot: Spot; root: THREE.Group; cover: THREE.Object3D; rail: number; ends: [number, number]; strips: THREE.Object3D[]; pays: PayLamp; no: Balk; tag: THREE.Object3D; box: (c: THREE.Color) => void }
export interface Crane extends Station { at: Spot; readonly stage: Stage; readonly crate: number; readonly lid: number; readonly shown: WeaponId | null; readonly drowned: boolean; readonly moving: boolean; readonly grade: Grade | null; readonly netted: boolean; readonly lamp: number; readonly glow: number; /** How much water one sees, in all. */ readonly water: number }

/** Where the foot of the box with the price hangs, to the right of the cradle. */
const PRICE = { x: 1.76, y: 2.3 } as const
/** What it does for somebody who cannot pay: the hoist takes up so many metres of chain and lets go, the hook gets a push, in radians a second, and the box swings, in radians. */
const DIGITS = PRICE.y + BOX.h / 2 + BOX.field, GIVES = { chain: 0.05, hook: 0.16, box: 0.05 } as const
/** How far a casing at the end of the rail reaches: the hoist and a net go in altogether. */
const CASE = 1.4
/** The box with the price hangs from the rail on two rods. o is a part of it whose foot is at the height y. */
function sways(o: THREE.Object3D, y: number, p: Place, part: number) { const a = p.no.sway(part) * GIVES.box; o.rotation.z = a; o.position.x = PRICE.x + (p.rail - y) * Math.sin(a) }
function place(ctx: Ctx, look: Look, spot: Spot, tried: () => void): Place {
  const root = anchor(spot, `crane:${spot.id}`), { hatch, cradle, crate } = CRANE, k = new Kit(), yellow = 0xc7982b
  const ceiling = clearance(ctx.world, spot, [0, 1, 0], [0, 1, 0], 9) + 1, rail = Math.min(CRANE.rail, Math.max(2.95, ceiling - 0.3))
  const ends: [number, number] = [-clearance(ctx.world, spot, [0, rail - 0.15, 0], [-1, 0, 0], 5.5), clearance(ctx.world, spot, [0, rail - 0.15, 0], [1, 0, 0], 5.5)]
  const pic = look.sheet.picture('salvage', 512, 128, (g, w, h) => {
    g.fillStyle = '#c7982b'; g.fillRect(-2, -2, w + 4, h + 4); weather(g, w, h, 9); g.strokeStyle = '#17140e'; g.lineWidth = 6; g.strokeRect(11, 11, w - 22, h - 22)
    letters(g, 'Salvage', w / 2, h / 2 + 28, { size: 57, weight: 0.2, align: 'center', hand: 0.8 })
  })
  // Where no wall is right behind the left end, the hoist drives into a casing of sheet steel. In the open that one is short, so that nobody walks into it.
  const back = clearance(ctx.world, spot, [0, rail - 0.15, 0], [-1, 0, 0], 5.5 + CASE), deep = back + ends[0], open = back >= 5.5 + CASE
  // The rail: a steel joist on hangers, and a rubber curtain at each end that the hoist runs through.
  const long = ends[1] - ends[0] + deep, mid = (ends[0] - deep + ends[1]) / 2
  for (const y of [0, 0.16]) k.box('paint', long, 0.014, 0.12, { at: [mid, rail + y, 0], color: yellow, shade: 0.75 })
  k.box('paint', long, 0.15, 0.01, { at: [mid, rail + 0.08, 0], color: yellow, shade: 0.6 })
  for (let x = ends[0] + 0.5; x < ends[1]; x += 1.6) { const up = Math.min(ceiling, rail + 2.4) - rail - 0.16; if (up > 0.02) { k.box('steel', 0.05, up, 0.05, { at: [x, rail + 0.16 + up / 2, 0] }); k.box('steel', 0.16, 0.02, 0.16, { at: [x, rail + 0.18, 0] }) } }
  // The hoist leaves through the left one, with whatever hangs on its hook: that one reaches down as far as a net does.
  const tall = [0.68 + CRANE.carry + NET.long + 0.4, 1.02], strip = new Kit().box('plain', 0.006, tall[0] - 0.09, 0.115, { at: [0, -(tall[0] - 0.09) / 2, 0], color: 0x2c2620, rough: 0.7 }).meshes(look, 'strip', 7)
  for (const s of [0, 1]) {
    const x = ends[s], way = s ? -1 : 1, h = open && !s ? 1.02 : tall[s], y = rail + 0.225 - h / 2, far = s ? 0 : deep
    k.box('plain', 0.05, h - 0.07, 0.9, { at: [x + way * 0.03 - far, y, 0], color: 0x050505 })
    if (far > 0.1) {
      for (const z of [-0.47, 0.47]) for (let i = 0; i < 4; i++) k.box('paint', far / 4 - 0.004, h, 0.02, { at: [x - (i + 0.5) * far / 4, y, z + (i % 2) * 0.004], color: 0x46534a, shade: 0.75 + noise(i + z) * 0.3, rust: 0.3 })
      for (const e of [-1, 1]) k.box('paint', far, 0.02, 0.96, { at: [x - far / 2, y + e * h / 2, 0], color: 0x46534a, shade: 0.7, rust: 0.35 }); if (open) k.box('paint', 0.02, h, 0.96, { at: [x - far, y, 0], color: 0x46534a, rust: 0.3 })
      for (const e of [-1, 1]) k.box('steel', far, 0.05, 0.02, { at: [x - far / 2, y + e * (h / 2 - 0.05), 0.492] })
      k.box('steel', 0.76, 0.2, 0.006, { at: [x - far / 2, rail - 0.32, 0.488], shade: 0.6 }).add('sign', picture(0.74, 0.185, pic), { at: [x - far / 2, rail - 0.32, 0.4925] })
    }
    for (const z of [-0.45, 0.45]) k.box('paint', 0.1, h, 0.06, { at: [x + way * 0.05, y, z], color: yellow, shade: 0.7 })
    k.box('paint', 0.1, 0.06, 0.96, { at: [x + way * 0.05, rail + 0.24, 0], color: yellow, shade: 0.7 })
    for (let i = 0; i < 7; i++) {
      const at: V3 = [x + way * (0.08 + (i % 2) * 0.008), rail + 0.2, (i - 3) * 0.12]
      if (s) k.box('plain', 0.006, h - 0.09, 0.115, { at: [at[0], at[1] - (h - 0.09) / 2, at[2]], rot: [0, 0, jitter(i + s) * 0.03], color: 0x2c2620, rough: 0.7 }); else { strip[i].position.set(...at); root.add(strip[i]) }
    }
  }
  // The hatch: an angle-iron frame let into the floor, painted against stumbling.
  const hw = hatch.w / 2 + 0.05, hd = hatch.d / 2 + 0.05
  for (const s of [-1, 1]) { k.box('paint', hw * 2 + 0.1, 0.035, 0.1, { at: [hatch.x, 0.0175, s * hd], color: yellow }); k.box('paint', 0.1, 0.035, hd * 2 - 0.1, { at: [hatch.x + s * hw, 0.0175, 0], color: yellow }) }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.bolt(hatch.x + sx * hw, 0.034, sz * hd, 0.014, { rot: [0, 0, 0] })
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.add('paint', picture(0.07, 0.098, { u0: 0, v0: 0, u1: 0.07, v1: 0.098 }), { at: [hatch.x + (i - 4) * 0.155, 0.0372, s * hd], rot: [-Math.PI / 2, 0, 0.6], color: 0x15130f })
  // The cradle: two trestles of angle iron with a wooden bearer, so that the crate stands at a good height to look into.
  for (const s of [-1, 1]) {
    const x = cradle.x + s * 0.36
    k.box('wood', 0.1, 0.07, crate.d + 0.12, { at: [x, cradle.y - 0.035, 0], plank: 4 })
    for (const z of [-1, 1]) { k.box('steel', 0.045, cradle.y - 0.07, 0.045, { at: [x, (cradle.y - 0.07) / 2, z * (crate.d / 2)] }); k.box('steel', 0.13, 0.01, 0.13, { at: [x, 0.005, z * (crate.d / 2)] }) }
    k.box('steel', 0.03, 0.04, crate.d, { at: [x, 0.13, 0] }); k.box('steel', 0.72, 0.035, 0.03, { at: [cradle.x, cradle.y - 0.13, s * crate.d / 2] })
  }
  k.box('steel', 0.76, 0.2, 0.012, { at: [cradle.x, cradle.y - 0.17, crate.d / 2 + 0.035], shade: 0.6 }).add('sign', picture(0.74, 0.185, pic), { at: [cradle.x, cradle.y - 0.17, crate.d / 2 + 0.0425] })
  root.add(k.mesh(look, `crane:${spot.id}`))
  // While the crane is somewhere else, a plate is bolted over the hatch.
  const c = new Kit(); c.box('steel', hatch.w + 0.02, 0.014, hatch.d + 0.02, { at: [hatch.x, 0.028, 0] }); for (const s of [-1, 1]) c.box('steel', hatch.w + 0.1, 0.02, 0.05, { at: [hatch.x, 0.045, s * 0.25], shade: 0.8 }).bolt(hatch.x + s * 0.62, 0.05, 0.25, 0.014, { rot: [0, 0, 0] }).bolt(hatch.x + s * 0.62, 0.05, -0.25, 0.014, { rot: [0, 0, 0] })
  const cover = c.mesh(look, 'hatch-cover'); root.add(cover)
  // What it costs hangs on two rods from the rail, out of the way of the crate and over everybody's head, so that one sees it across the hall. The number goes with the crane.
  const tag = priceBox(look, 'Salvage'); for (const s of [-1, 1]) tag.rod('steel', 0.006, rail - PRICE.y - BOX.h, { at: [s * (BOX.w / 2 - 0.06), (rail - PRICE.y + BOX.h) / 2, 0.01] }).box('steel', 0.03, 0.05, 0.012, { at: [s * (BOX.w / 2 - 0.06), BOX.h + 0.01, 0.01], shade: 0.8 }).box('steel', 0.05, 0.02, 0.14, { at: [s * (BOX.w / 2 - 0.06), rail - PRICE.y - 0.012, 0], shade: 0.8 })
  const box = tag.mesh(look, 'crane-price', BEHIND); box.position.set(PRICE.x, PRICE.y, -0.01); root.add(box); show(look, root)
  return { spot, root, cover, rail, ends, strips: strip, pays: payLamp(ctx, spot.id), no: balk(ctx, spot, tried), tag: box, box: look.dimmer(box) }
}

function hoist(look: Look): THREE.Object3D {
  const k = new Kit(), red = 0x9c3423
  // A trolley with four wheels on the lower flange, the motor on one side, the gearbox and brake on the other.
  for (const x of [-0.17, 0.17]) for (const z of [-1, 1]) { k.add('steel', lathe([[0, -0.014], [0.05, -0.014], [0.05, -0.014], [0.042, 0.012], [0, 0.012]], 14), { at: [x, 0.058, z * 0.04], rot: [z * Math.PI / 2, 0, 0] }); k.box('steel', 0.03, 0.22, 0.012, { at: [x, -0.04, z * 0.075] }) }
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
  k.box('plain', w - t * 2, 0.012, d - t * 2, { at: [0, h * FULL - 0.007, 0], color: 0x04090a, rough: 0.05, bevel: 0.001 })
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
/** Where a loop goes round a find: the middle and the half height of what is there, and its half depth. */
interface Belt { x: number; y: number; h: number; d: number }
function beltOf(o: THREE.Object3D, x: number): Belt {
  const p = new THREE.Vector3(); let low = Infinity, high = -Infinity, deep = 0.012; o.updateMatrixWorld(true)
  o.traverse(c => { const at = (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.getAttribute('position'); if (at) for (let i = 0; i < at.count; i++) { p.fromBufferAttribute(at, i).applyMatrix4(c.matrixWorld); if (Math.abs(p.x - x) < 0.05) { low = Math.min(low, p.y); high = Math.max(high, p.y); deep = Math.max(deep, Math.abs(p.z)) } } })
  // Where it is thin there may be no point at all: then a loop as round a barrel.
  return low < high ? { x, y: (low + high) / 2, h: Math.min(0.11, (high - low) / 2), d: Math.min(0.05, deep) } : { x, y: 0, h: 0.02, d: 0.02 }
}
/** Nobody hangs a gun by the shaft of a harpoon: the loop goes inwards until it has something to hold. */
function sling(o: THREE.Object3D, x: number): Belt { for (let u = Math.abs(x); u > 0.07; u -= 0.03) { const b = beltOf(o, Math.sign(x) * u); if (b.h > 0.021) return u === Math.abs(x) ? b : beltOf(o, Math.sign(x) * (u - 0.06)) } return beltOf(o, x) }
export function createCrane(ctx: Ctx, look: Look, bits: Bits, loan: Loan): Crane | null {
  if (!ctx.world.crates.length) return null
  const { hatch, crate: C } = CRANE, places = ctx.world.crates.map(s => place(ctx, look, s, () => { if (stage !== 'idle' || s0 > 0 || next) return; tiltV = clamp(tiltV + GIVES.hook, -GIVES.hook, GIVES.hook); turn = clamp(turn + GIVES.hook, -GIVES.hook, GIVES.hook) })), root = new THREE.Group(), v = new THREE.Vector3(), w = new THREE.Vector3(), down = new THREE.Vector3(0, -0.4, 0)
  root.name = 'crane'
  const machine = hoist(look), body = crateBody(look), lid = crateLid(look), flaps = [-1, 1].map(s => { const k = new Kit(); k.box('steel', hatch.w / 2 - 0.004, 0.012, hatch.d, { at: [-s * hatch.w / 4, 0, 0] }).box('steel', 0.03, 0.03, hatch.d - 0.1, { at: [-s * (hatch.w / 2 - 0.1), -0.02, 0], shade: 0.6 }); for (const z of [-0.3, 0.3]) k.rod('steel', 0.014, 0.12, { at: [0, 0.004, z], rot: [Math.PI / 2, 0, 0] }); const g = k.mesh(look, 'flap'); g.position.set(hatch.x + s * hatch.w / 2, 0.03, 0); return g })
  // The hook with its block, and a spreader that keeps the chains clear of the lid.
  const hook = new Kit(), S = CRANE.spread, H = CRANE.hook
  hook.add('steel', lathe([[0, 0.02], [0.05, 0.02], [0.062, 0], [0.062, -0.07], [0.03, -0.1], [0, -0.1]], 16), { at: [0, H, 0], color: 0xc7982b }).add('steel', pipe([[0, H - 0.09, 0], [0, H - 0.13, 0], [0.036, H - 0.17, 0], [0.03, H - 0.22, 0], [-0.012, H - 0.235, 0], [-0.042, H - 0.2, 0], [-0.04, H - 0.175, 0]], 0.012, 8))
  const spreader = new Kit(); spreader.box('steel', C.w + 0.1, 0.05, 0.05, { at: [0, 0, 0] }).add('steel', pipe([[0, -0.0, 0.034], [0, 0.034, 0], [0, 0, -0.034], [0, -0.034, 0]], 0.009, 6, 16, true), { at: [0, 0.04, 0], rot: [0, Math.PI / 2, 0] })
  for (const s of [-1, 1]) for (let i = 0; i < 17; i++) spreader.add('steel', box(i % 2 ? 0.008 : 0.024, 0.05, i % 2 ? 0.024 : 0.008, 0), { at: [s * (C.w / 2 + 0.03), -0.03 - i * 0.0455, 0] })
  const hookMesh = hook.mesh(look, 'hook'), bar = spreader.mesh(look, 'spreader')
  const load = new THREE.Group(); lid.position.set(0, C.h, -C.d / 2); bar.position.y = C.h + S - 0.0; load.add(body, lid, bar); root.add(machine, hookMesh, load, ...flaps)
  const jack = jacks(look); jack.position.x = CRANE.cradle.x; root.add(jack)
  const one = drownedOne(look); sitUp(one, C.h, 0); one.visible = false; load.add(one)
  // His hand comes over the rim before he does. It is the one that the hands at the windows are made of.
  const hand = new THREE.Object3D(), size = [-CLAW.size, CLAW.size, CLAW.size] as const, fingers = (['reach', 'claw'] as const).map(n => look.shapes.get(n)).filter(g => !!g).map(g => new Kit().add('plain', g, { scale: size }).geometry())
  hand.name = 'crate-hand'; hand.visible = false; load.add(hand); const fist = fingers.length === 2 ? look.solid.add(hand, ...fingers) : null
  const holder = new THREE.Group(), weed = weedOf(look), net = netOf(look); load.add(holder); holder.add(weed); root.add(net)
  // Two lines, each a metre long until it is drawn, and a loop round the find at the end of each.
  const line = new Kit().rod('plain', SLING.line, 1, { at: [0, -0.5, 0], color: 0x9b8a63, rough: 0.8 }), noose = new Kit().add('plain', pipe([[0, 1, 0], [0, 0, 1], [0, -1, 0], [0, 0, -1]], 0.09, 5, 16, true), { color: 0x9b8a63, rough: 0.8 })
  const lines = line.meshes(look, 'line', 2), nooses = noose.meshes(look, 'noose', 2); load.add(...lines); holder.add(...nooses)
  // The chain. Every second link is turned by a quarter.
  const linkKit = new Kit(); linkKit.add('steel', pipe([[0, 0.03, 0], [0.0135, 0.016, 0], [0.0135, -0.016, 0], [0, -0.03, 0], [-0.0135, -0.016, 0], [-0.0135, 0.016, 0]], 0.0052, 5, 12, true), { shade: 0.9 })
  const MOST = 110, PITCH = 0.046, chain = new THREE.InstancedMesh(linkKit.geometry(), look.own('chain'), MOST); chain.castShadow = true; chain.frustumCulled = false; chain.name = 'crane:chain'; root.add(chain)
  // The sea under the floor: black, and it moves.
  const NX = 16, NZ = 12, sea = new THREE.PlaneGeometry(hatch.w, hatch.d, NX, NZ); sea.rotateX(-Math.PI / 2)
  const seaPos = sea.getAttribute('position') as THREE.BufferAttribute, seaNor = sea.getAttribute('normal') as THREE.BufferAttribute
  const seaMat = new THREE.MeshStandardMaterial({ color: 0x03080a, roughness: 0.07, metalness: 0, emissive: 0x031614, emissiveIntensity: 0 }); seaMat.name = 'stations:sea'
  const water = new THREE.Mesh(sea, seaMat); water.position.set(hatch.x, 0.012, 0); water.receiveShadow = true; water.name = 'crane:sea'; root.add(water)
  // The lamp: seen from the other end of the hall, in the fog too.
  const lampKit = new Kit(); lampKit.add('glow', lathe([[0, -0.09], [0.03, -0.085], [0.042, -0.05], [0.042, 0]], 14), { color: new THREE.Color(7, 2.6, 0.5) })
  const lamp = lampKit.mesh(look, 'crane-lamp'); lamp.position.set(-0.44, -0.41, 0); machine.add(lamp)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: spot(), color: 0xffa040, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 })); halo.scale.setScalar(1.1); halo.position.copy(lamp.position); halo.position.y -= 0.05; machine.add(halo)
  // Too poor for a pull: then it does not breathe, and it is as red as embers.
  const filament = look.dimmer(lamp), black = new THREE.Color(0, 0, 0), tone1 = new THREE.Color(), white = new THREE.Color(1, 1, 1), digits = new THREE.Group(), asked = price(look, digits, 4, 0.25, 'crane-digit'), number = look.dimmer(digits)
  digits.position.set(PRICE.x, DIGITS, -0.01 + BOX.deep - 0.0058); root.add(digits)
  // One real light for the lamp and for the crate: it goes over from one to the other only while both are dark.
  const light = new THREE.PointLight(0xffb060, 0, 7, 1.8); light.name = 'crane:light'; root.add(light)
  const beams = createBeams(C, hatch, CRANE.rail); root.add(beams.mesh)
  beams.tint(BEAM.lamp).set(0xffa348); beams.tint(BEAM.sea).set(0x2f9c8c); beams.tint(BEAM.seep).set(0xffbd74); beams.at(BEAM.sea).set(hatch.x, 0.03, 0)
  // Everything that can turn over in the crate.
  /** What lights a find: the glow of the crate from below, and nothing before that. */
  const under = new THREE.Vector3(), underGlow = new THREE.Vector4()
  const goods = new Map<WeaponId, THREE.Object3D>(), belts = new Map<WeaponId, [Belt, Belt]>(), broad = new Map<WeaponId, number>(), order: WeaponId[] = []; let late = false
  for (const s of Object.values(ctx.weapons.stats)) if (s.crateOdds > 0) add(s.id)
  late = true
  /** A weapon without a model yet is left out, and tried again when rules names it. */
  function add(id: WeaponId) { const g = hang(ctx, id, 0.92); if (g) { g.object.visible = false; const x = Math.min(SLING.x, g.w * SLING.part); belts.set(id, [sling(g.object, -x), sling(g.object, x)]); broad.set(id, g.w); lightHung(g.object, under, underGlow); holder.add(g.object); goods.set(id, g.object); order.push(id); if (late) ctx.world.light(g.object) } }
  look.root.add(root)

  let here = places[0], next: Place | null = null, stage: Stage = 'idle', since = 0, long = 0, prize: WeaponId | null = null, face: WeaponId | null = null, bad = false, paid = 0, worth: Grade | null = null, netted = false
  let s = 0, s0 = 0, open = 0, open0 = 0, drive = 0, drive0 = 0, swing = 0, swing0 = 0, turn = 0, tilt = 0, tilt0 = 0, tiltV = 0, vx = 0, drip = 0, stir = 0, wet = 0, handed = false
  const warmth = new THREE.Color(0xff9a3c)
  /** 0 to 1: the lamp, the light in the crate (a great find gets more), the sea that glows, the shaft of light, how calm the lamp burns, how far the last find has come up, how much runs over the rim, how wet the find still is, how thick the mist is, and how far a hand has come over the rim. */
  let lamplit = 1, lamplit0 = 1, glow = 0, glow0 = 0, swell = 0, swell0 = 0, shaft = 0, shaft0 = 0, steady = 0, steady0 = 0, rise = 0, rise0 = 0, gush = 0, gush0 = 0, run = 0, run0 = 0, mist = 0, mist0 = 0, grab = 0, grab0 = 0, near = 0, push = 0, push0 = 0, pushV = 0, grit = 0, lent = 0, lent0 = 0
  /** The colour of the light in the crate, now and a step ago. */
  const tone = GLOW.shut.clone(), tone0 = GLOW.shut.clone(), hue = new THREE.Color()
  const to = (x: number, goal: number, most: number) => x < goal ? Math.min(goal, x + most) : Math.max(goal, x - most)
  const railX = (k: number, p: Place) => k <= 0 ? hatch.x : mix(hatch.x, p.ends[0] - 0.7, k ** 1.5)
  function settle(p: Place) {
    here = p; root.position.copy(p.spot.position); root.rotation.y = p.spot.yaw + Math.PI; root.updateMatrixWorld()
    for (const q of places) q.cover.visible = q !== p
  }
  function appear(id: WeaponId | null) { if (id === face) return; face = id; for (const [k, g] of goods) g.visible = k === id }
  ctx.bus.on('buy', e => { if (e.kind === 'crate') paid = e.cost })
  ctx.bus.on('crate', e => {
    stage = e.stage; since = 0; long = e.seconds ?? CRANE[stage === 'taken' || stage === 'sunk' ? 'down' : stage]
    if (stage === 'lift') { prize = worth = null; bad = netted = false; if (next) { settle(next); next = null; drive = drive0 = 0 } }
    if (stage === 'roll') { bad = !e.weapon; name(e.weapon ?? null) }
    if (stage === 'offer') { bad = false; name(e.weapon ?? prize) }
    if (stage === 'move') {
      let far = Infinity, to = places[(places.indexOf(here) + 1) % places.length]
      for (const p of places) { const d = p.spot.position.distanceToSquared(e.at); if (d < far && p !== here) { far = d; to = p } }
      next = to === here ? null : to; handed = false; netted = bad && next !== null
    }
  })
  function name(id: WeaponId | null) { prize = id; worth = id && grade(ctx, id, paid); if (id && !order.includes(id)) add(id) }
  /** Something fell or ran off a point of the crane's own space. */
  const shed = (kind: Bit, n: number, x: number, y: number, z: number, up: number, spread: number, area: number) => { root.localToWorld(v.set(x, y, z)); bits.burst(kind, n, v, w.set(0, up, 0), spread, here.spot.position.y, area) }
  return {
    get at() { return (next ?? here).spot }, get stage() { return stage }, get crate() { return s }, get lid() { return open }, get shown() { return stage === 'offer' && face && goods.has(face) ? face : null }, get drowned() { return one.visible }, get moving() { return next !== null },
    get grade() { return stage === 'offer' ? worth : null }, get netted() { return net.visible }, get lamp() { return lamplit }, get glow() { return glow }, get water() { let n = 0; for (const b of WATERS) n += beams.power[b]; return n },
    reset() {
      stage = 'idle'; since = 0; next = null; prize = worth = null; bad = netted = false; s = s0 = open = open0 = drive = drive0 = swing = swing0 = turn = tilt = tilt0 = tiltV = vx = stir = wet = 0; appear(null); one.visible = net.visible = false; settle(places[0])
      lamplit = lamplit0 = 1; glow = glow0 = swell = swell0 = shaft = shaft0 = steady = steady0 = rise = rise0 = gush = gush0 = run = run0 = mist = mist0 = grab = grab0 = push = push0 = pushV = lent = lent0 = 0; tone.copy(GLOW.shut); tone0.copy(tone)
      for (const p of places) { p.pays.reset(); p.no.reset() } asked.set(ctx.rules.asks?.(here.spot.id) ?? -1)
    },
    step(dt) {
      // The one sign that does not follow asks: while the crane is at work asks is -1, and the last price stays up, unlit, as on any price board. A pull costs the same before and after. The number goes when the crane does.
      for (const p of places) { p.pays.step(dt); p.no.step(dt) } const cost = ctx.rules.asks?.(here.spot.id) ?? -1; if (next || cost >= 0) asked.set(next ? -1 : cost)
      const was0 = since; since += dt; s0 = s; open0 = open; drive0 = drive; swing0 = swing; tilt0 = tilt; lamplit0 = lamplit; glow0 = glow; swell0 = swell; shaft0 = shaft; steady0 = steady; rise0 = rise; gush0 = gush; run0 = run; mist0 = mist; grab0 = grab; tone0.copy(tone); push0 = push; lent0 = lent
      lent = to(lent, s === 0 && !next && stage !== 'lift' ? loan.dim : 0, dt / 0.3)
      const goal = stage === 'lift' || stage === 'roll' || stage === 'offer', was = crateWay(s).x, share = stage === 'roll' ? clamp(since / long) : 0
      // Fast enough for the stage it is in, and faster when rules is already further.
      if (goal) s = Math.min(1, s + dt / (stage === 'lift' ? Math.max(0.8, long * 0.94) : 0.5))
      else if (open < 0.02) {
        // The net is hung on under water and hauled up when the crane moves. Without a move the empty hook comes up a little later.
        const wait = bad && stage === 'sunk' && since < long + 0.5 ? CRANE.dip : 0, pace = netted && s <= CRANE.dip ? CRANE.dip / Math.max(0.5, long * CRANE.haul) : 1 / (stage === 'move' ? 1.2 : Math.max(0.8, long * 0.9))
        s = Math.max(Math.min(s, wait), s - dt * pace)
      }
      // The jacks lever the lid up a hand's breadth. There it stays while something knocks, and only then does it go over.
      const lift = s === 1 && (stage === 'roll' || stage === 'offer'), held = stage === 'roll' && share < TEASE.over
      open = lift ? held ? Math.max(open, Math.min(CRANE.lever, open + dt / 1.1)) : Math.min(1, open + dt / 0.75) : Math.max(0, open - dt / 0.4)
      if (held && lift) for (let i = 0; i < TEASE.knocks.length; i++) if (was0 < TEASE.knocks[i] * long && since >= TEASE.knocks[i] * long) { shed('grit', 7, CRANE.cradle.x + (i - 1) * 0.3, CRANE.cradle.y + C.h, C.d / 2, 0.5, 0.5, 0.12); shed('drop', 4, CRANE.cradle.x, CRANE.cradle.y + C.h * 0.6, C.d / 2 + 0.03, 0.2, 0.7, 0.2) }
      // The machine drives off when the hook is up, empty or with the net.
      if (next && s === 0) {
        const pace = dt / Math.max(0.5, Math.max(long, 2) * (handed ? CRANE.enter : CRANE.leave))
        if (!handed) { drive = Math.min(1, drive + pace); if (drive === 1) { settle(next); handed = true; drive0 = 1; netted = false; push = push0 = pushV = 0 } } else { drive = Math.max(0, drive - pace); if (drive === 0) { next = null; handed = false; if (stage === 'move') stage = 'idle' } }
      }
      net.visible = netted && s <= CRANE.dip && open === 0
      // What hangs swings: a damped pendulum that the trolley drags about.
      const x = s > 0 ? crateWay(s).x : railX(drive, here), speed = (x - (s > 0 ? was : railX(drive0, here))) / dt, shove = clamp((speed - vx) / dt, -9, 9); vx = speed
      const L = Math.max(0.5, here.rail - 0.7 - hookWay(s, CRANE.rest) - H)
      // It hangs still on the cradle, and in the hatch, whose sides guide it.
      const calm = Math.max(smooth(s, 0.93, 1), s > 0 ? 1 - smooth(crateWay(s).y, 0.1, 0.8) : 0)
      turn += (-(9.8 / L) * swing - shove / L * 0.2 - turn * (0.7 + calm * 14)) * dt; swing = clamp((swing + turn * dt) * (1 - calm * 0.2), -0.2, 0.2)
      tiltV += (-(9.8 / L) * tilt + jitter(ctx.now * 7) * (s > 0 && s < 0.95 ? 0.5 : 0.06) - tiltV * (0.6 + calm * 14)) * dt; tilt = clamp((tilt + tiltV * dt) * (1 - calm * 0.2), -0.12, 0.12)
      // The curtain gives way to what drives through it, and falls back.
      near = clamp(1 - Math.abs(x - here.ends[0]) / 0.75); pushV += ((near * (handed ? 0.9 : -1) - push) * 90 - pushV * 7) * dt; push += pushV * dt
      // A few finds come up and sink back, each slower than the one before. Then the one that stays.
      const last = goal && prize !== null && open > 0.5 && (stage === 'offer' || share >= TEASE.last)
      if (last) appear(prize)
      else if (stage === 'roll' && !bad && open > 0.5) { const { i } = parade(share), n = order.length; let at = order.indexOf(prize!) + (i + 1) * 2 + 1; if (order[at % n] === prize) at++; appear(i < 0 || n < 2 ? null : order[at % n]) }
      else if (stage === 'offer') appear(prize)
      else appear(null)
      rise = last ? Math.min(1, rise + dt / 0.65) : 0
      one.visible = (bad && open > 0.45 && (stage === 'roll' || stage === 'sunk' || stage === 'move')) || (one.visible && open > 0.12 && s === 1)
      // The water. As the lid goes over a part of it slops over the rim, and again when somebody sits up in it. Every find throws some up and then runs dry.
      const spill = open0 < 0.5 && open >= 0.5 ? 1 : bad && share >= 0.52 && was0 / long < 0.52 ? 0.8 : 0
      if (spill) { gush = spill; shed('drop', 26, CRANE.cradle.x, 0.05, C.d / 2 + 0.24, 1.3, 0.9, 0.34); shed('drop', 12, CRANE.cradle.x, CRANE.cradle.y + C.h, C.d / 2, 0.9, 0.7, 0.3) } else gush = Math.max(0, gush - dt / 1.2)
      const { i: turned } = parade(stage === 'roll' && !bad ? share : 0), fresh_ = last ? rise0 === 0 : turned >= 0 && parade(clamp(was0 / long)).i !== turned
      run = fresh_ ? 1 : Math.max(0, run - dt / (last ? 4.5 : 1.2)); if (fresh_ && open > 0.5) shed('drop', last ? 16 : 7, CRANE.cradle.x, CRANE.cradle.y + C.h * FULL, 0, 1.5, 0.6, 0.25)
      mist = to(mist, lift && open > 0.45 ? bad ? 1 : last ? worth === 'great' ? 0.45 : 0.2 : 0.2 : 0, dt / 1.1)
      const holds = bad && lift && open > 0.45 && share > TEASE.hand; grab = to(grab, holds ? 1 : 0, dt / (holds ? 0.4 : 0.16))
      // Its light is warm for all until the lid is over. Then it takes the colour of what is in there, and for somebody drowned that of the sea.
      const wants = !lift || open < 0.45 ? GLOW.shut : bad ? GLOW.bad : last && worth ? GLOW[worth] : GLOW.shut; if (glow > 0) tone.lerp(wants, 1 - Math.exp(-4.5 * dt)); else tone.copy(GLOW.shut)
      // What is worth more gets more of it.
      const ending = stage === 'offer' ? 1 - 0.75 * smooth(since, long * 0.6, long) : 1
      const wish = !lift ? 0 : held ? CRANE.lever * smooth(share, 0, TEASE.over) : bad ? 0.9 : last && worth === 'great' ? 1.3 * ending : last && worth === 'poor' ? 0.4 * ending : 0.8 * ending
      glow = lamplit > 0 ? 0 : to(glow, wish, dt / CRANE.fade)
      lamplit = to(lamplit, glow > 0 || (goal && s > 0.84) ? 0 : 1, dt / CRANE.fade)
      shaft = to(shaft, last && worth !== 'poor' ? (worth === 'great' ? 1 : 0.22) * ending : 0, dt / CRANE.fade / 1.5)
      swell = to(swell, stage === 'lift' && s > 0.05 && crateWay(s).y + C.h < 0 ? 1 : 0, dt / CRANE.fade)
      steady = to(steady, stage === 'idle' ? 0 : 1, dt / 0.6)
      // Water runs off it, and off the net. Rust trickles from the hangers of the rail while it works.
      const out = crateWay(s).y, wet0 = wet; wet = s > 0 && out > -0.4 ? Math.max(wet, 1) : net.visible ? 1 : wet; wet = Math.max(0, wet - dt * (s === 0 ? 1 : 0.16))
      if (s > CRANE.dip * 0.6 && s < 0.55 && s !== s0) stir = 1; else stir *= Math.exp(-0.9 * dt)
      drip += dt * wet * 26
      while (drip > 1) { drip--; if (s > 0 && out > 0) { load.localToWorld(v.set(jitter(ctx.now * 91) * C.w * 0.5, 0, jitter(ctx.now * 57) * C.d * 0.5)); bits.burst('drop', 1, v, down, 0.1, here.spot.position.y, 0.02) } else if (net.visible) shed('drop', 2, x, net.position.y - NET.long * 0.9, 0, -0.3, 0.12, 0.16) }
      if ((stage === 'lift' && s < 0.8) || (drive > 0 && drive < 1)) { grit += dt * 22; while (grit > 1) { grit--; const span = here.ends[1] - here.ends[0], one = Math.floor(noise(ctx.now * 37) * span / 1.6); shed('grit', 1, here.ends[0] + 0.5 + one * 1.6, here.rail + 0.02, 0, -0.1, 0.12, 0.07) } }
      if (s0 < CRANE.dip * 0.7 && s >= CRANE.dip * 0.7) shed('drop', 7, hatch.x, 0.05, 0, 1.3, 0.5, 0.08)
      if (wet0 < 0.5 && wet > 0.5) shed('drop', 24, hatch.x, 0.05, 0, 1.6, 0.8, 0.4)
      // A great find throws the water off as it comes up.
      if (worth === 'great' && rise0 < 0.1 && rise >= 0.1) shed('drop', 26, CRANE.cradle.x, CRANE.cradle.y + C.h, 0, 2.6, 0.7, 0.3)
    },
    frame(t) {
      const a = clamp(1 - (ctx.now - t) * 60), k = mix(s0, s, a), o = mix(open0, open, a), d = mix(drive0, drive, a), th = mix(swing0, swing, a), tz = mix(tilt0, tilt, a), way = crateWay(k)
      const x = k > 0 ? way.x : railX(d, here), top = here.rail - 0.68, rest = smooth(k, 0.93, 1), loaded = k > CRANE.dip, now = since + (a - 1) / 60
      machine.position.set(x, here.rail, 0)
      const high = net.visible ? top - CRANE.carry : mix(CRANE.rest, top - 0.4, smooth(d, 0, 0.12))
      const no = stage === 'idle' && k === 0 && !next ? here.no.give(t) : 0
      const hookY = hookWay(k, high) + no * GIVES.chain, L = top - hookY, hx = x + Math.sin(th) * L, hz = Math.sin(tz) * L, hy = top - L * Math.cos(th) * Math.cos(tz)
      // Whatever knocks in the crate shakes all of it.
      const jolt = stage === 'roll' ? knock(now, long) * rest : 0
      load.visible = loaded; load.position.set(mix(hx, way.x, rest) + jolt * 0.006, hy - C.h - S - 0.04, mix(hz, 0, rest)); load.rotation.set(-tz * 1.2, jolt * 0.012, th * 1.15 + jolt * 0.01)
      hookMesh.position.set(hx, hy, hz); hookMesh.rotation.set(-tz, 0, th)
      if (net.visible) { net.position.set(hx, hy - 0.035, hz); net.rotation.set(-tz * 1.5, Math.sin(t * 0.9) * 0.5, th * 1.6) }
      // Links from the hoist to the hook, bowed a little by their own weight when the load turns back.
      const n = Math.min(MOST, Math.max(2, Math.ceil((L - H) / PITCH))), bow = -turn * 0.05 * L
      for (let i = 0; i < n; i++) { const u = Math.min(1, i * PITCH / Math.max(0.01, L - H)); v.set(mix(x, hx, u) + Math.sin(u * Math.PI) * bow, mix(top, hy + H, u), mix(0, hz, u)); m.compose(v, q.setFromEuler(e.set(-tz, (i % 2 ? Math.PI / 2 : 0) + u * 0.5, th)), ones); chain.setMatrixAt(i, m) }
      chain.count = n; chain.instanceMatrix.needsUpdate = true
      const ang = flap(k), bent = mix(push0, push, a)
      flaps[0].rotation.z = ang; flaps[1].rotation.z = -ang; water.visible = ang > 0
      for (let i = 0; i < 7; i++) here.strips[i].rotation.z = jitter(i) * 0.03 + bent * (0.8 + noise(i * 3) * 0.4)
      // First it is levered up a hand's breadth, then it goes over.
      lid.rotation.x = -(0.16 * smooth(o, 0, CRANE.lever) + (OVER - 0.16) * smooth(o, 0.4, 1)) - jolt * 0.045
      // The jacks come up as the crate settles, follow the lid while it is levered, and sink away when it goes over.
      jack.position.y = -JACK.down * (1 - smooth(k, 0.94, 1) * (1 - smooth(o, 0.4, 0.75))) + Math.sin(0.16 * smooth(o, 0, CRANE.lever)) * C.d * (o < 0.4 ? 1 : 0.9)
      // Great finds rise high out of the crate and turn, poor ones hang low and askew.
      const left = stage === 'offer' ? clamp((now - long * 0.6) / (long * 0.4)) : 0, up = smooth(mix(rise0, rise, a)), show = parade(stage === 'roll' ? clamp(now / long) : 0), hop = Math.sin(show.u * Math.PI)
      if (up > 0) {
        const poor = worth === 'poor' ? 1 : 0, great = worth === 'great' ? 1 : 0, sway = Math.sin(t * (great ? 0.75 : 0.8)) * (great ? 0.42 : poor ? 0.12 : 0.34) * (1 - left)
        holder.position.set(0, mix(C.h * 0.35, C.h + (great ? 0.45 : poor ? 0.12 : 0.26), up) - left * (great ? 0.5 : 0.32) + Math.sin(t * 1.7) * 0.012, 0.02); holder.rotation.set(LEAN, mix(great ? -0.5 : 0, sway, up), poor * -0.3)
      } else { holder.position.set(0, mix(C.h * 0.3, C.h + 0.2, hop), 0.02); holder.rotation.set(LEAN, (show.i % 2 ? 0.45 : -0.45) * (1 - show.u * 1.6), (show.i % 2 ? 0.14 : -0.14) * hop) }
      weed.visible = up > 0 && worth === 'poor' && face !== null
      // The lines run from the spreader to the loops, wherever the find is on its way up.
      const belt = up > 0 && face ? belts.get(face) : undefined
      for (let i = 0; i < 2; i++) {
        const b = belt?.[i], l = lines[i], n = nooses[i]; l.visible = n.visible = !!b; if (!b) continue
        n.position.set(b.x, b.y, 0); n.scale.set(0.05, b.h + 0.006, b.d + 0.006)
        l.position.set(b.x * 0.9, C.h + S - 0.02, 0); v.set(b.x, b.y + b.h, 0).applyEuler(holder.rotation).add(holder.position).sub(l.position); const long_ = v.length(); l.quaternion.setFromUnitVectors(DOWN, v.divideScalar(long_)); l.scale.y = long_
      }
      const reach = mix(grab0, grab, a), hid = 1 - smooth(reach); hand.visible = reach > 0
      if (hand.visible) { hand.position.set(-0.29 - 0.03 * hid, C.h + CLAW.over * Math.sin(Math.PI * Math.min(1, hid * 1.35)) - CLAW.below * hid * hid, C.d / 2 - 0.011 - 0.2 * hid); hand.rotation.set(0, 0, 0.12); if (fist) look.solid.turn(fist, reach > CLAW.shut ? 1 : 0) }
      if (one.visible) {
        sitUp(one, C.h, stage === 'roll' ? clamp((now / long - TEASE.sits) / 0.46) * smooth(o, 0.5, 1) : smooth(o, 0.6, 1)); one.rotation.x += Math.sin(t * 23) * 0.012 * smooth(o, 0.8, 1)
      }
      const dome = mix(swell0, swell, a)
      if (stir > 0.003 || water.visible) {
        const P = seaPos.array as Float32Array, N = seaNor.array as Float32Array
        for (let i = 0; i < P.length; i += 3) { const px = P[i], pz = P[i + 2], r = Math.hypot(px, pz) + 0.05, round = Math.exp(-r * r * 9), bulge = dome * 0.1 * round, c = Math.cos(r * 17 - t * 9) * 17 * 0.006 * stir - dome * 1.8 * r * round, c2 = Math.cos(px * 9 + t * 1.4) * 0.03, c3 = Math.cos(pz * 11 - t * 1.1) * 0.03; P[i + 1] = Math.sin(r * 17 - t * 9) * 0.006 * stir + bulge; const nx = -(c * px / r + c2), nz = -(c * pz / r + c3), l = Math.hypot(nx, 1, nz); N[i] = nx / l; N[i + 1] = 1 / l; N[i + 2] = nz / l }
        seaPos.needsUpdate = seaNor.needsUpdate = true
      }
      seaMat.emissiveIntensity = dome
      // While it waits the lamp breathes, so that one finds it. At work it burns steadily and its beam stands in the air.
      const calm = mix(steady0, steady, a), pays = here.pays.light(a), much = Math.max(calm, pays.g), beat = mix(mix(0.13, 0.55 + 0.45 * Math.sin(t * 3.4), pays.g), 1, calm), seen = d < 0.97 ? 1 : 0, lit = mix(lamplit0, lamplit, a), warm = mix(glow0, glow, a), P = beams.power; hue.copy(tone0).lerp(tone, a)
      for (const p of places) { p.box(p === here && !next ? pays : black); sways(p.tag, PRICE.y, p, a) } sways(digits, DIGITS, here, a); number(pays); filament(tone1.copy(pays).lerp(white, calm))
      machine.visible = seen > 0; chain.visible = hookMesh.visible = seen > 0; if (!seen) net.visible = false
      ;(halo.material as THREE.SpriteMaterial).opacity = (0.28 + beat * 0.32) * mix(0.4, 1, lit); halo.scale.setScalar(0.8 + beat * 0.5)
      if (warm > 0) {
        // From before and above on a find, so that it stands out from the wall. From low before the rim on somebody who sits up.
        const over = smooth(o, 0.4, 0.9); light.position.set(way.x + 0.16 * over, way.y + mix(C.h * 0.7, C.h + (bad ? 0.12 : 0.62), over), mix(0, bad ? 0.5 : 0.62, over)); light.color.copy(hue); light.intensity = (bad ? mix(4.6, 3.2, over) : 4.6) * warm
      } else { light.position.set(x - 0.44, here.rail - 0.6, 0.1); light.color.set(0xff6a20).lerp(warmth, much); light.intensity = (3.2 * beat + calm) * lit * seen }
      under.copy(load.position); under.y += C.h * FULL; under.z += 0.06; root.localToWorld(under); underGlow.set(hue.r, hue.g, hue.b, 0.1 * warm)
      const gone = mix(lent0, lent, a); if (gone > 0.5) { root.worldToLocal(light.position.copy(loan.at)); light.color.copy(loan.color); light.intensity = loan.power * smooth(gone, 0.5, 1) } else light.intensity *= 1 - smooth(gone, 0, 0.5)
      P[BEAM.lamp] = 0.19 * calm * lit * seen; beams.at(BEAM.lamp).set(x - 0.44, here.rail - 0.42, 0)
      P[BEAM.seep] = 1.5 * warm * smooth(o, 0.02, 0.25) * (1 - smooth(o, 0.4, 0.75)); beams.at(BEAM.seep).copy(load.position); beams.at(BEAM.shaft).copy(load.position)
      P[BEAM.shaft] = 0.12 * mix(shaft0, shaft, a); beams.tint(BEAM.shaft).copy(hue)
      // Water and mist have no light of their own: they show as much as there is.
      const lying = o > 0.05 ? warm : 0, spray = mix(gush0, gush, a), fog = mix(mist0, mist, a), dry = mix(run0, run, a), hung_ = up > 0 || hop > 0
      for (const b of WATERS) beams.at(b).copy(load.position); beams.at(BEAM.run).add(holder.position); if (belt) beams.at(BEAM.run).y += Math.min(belt[0].y - belt[0].h, belt[1].y - belt[1].h); beams.turn = holder.rotation.y; beams.broad = face ? broad.get(face)! : 1
      P[BEAM.pool] = 0.85 * lying; beams.tint(BEAM.pool).copy(hue); P[BEAM.lid] = (worth === 'great' && up > 0 ? 0.28 : 0.4) * warm * smooth(o, 0.8, 1); beams.tint(BEAM.lid).copy(hue)
      P[BEAM.gush] = 0.5 * spray * spray * (0.15 + warm); beams.tint(BEAM.gush).copy(hue).lerp(SEA, 0.35); P[BEAM.run] = hung_ && face ? 0.75 * smooth(dry) * (0.1 + warm) : 0; beams.tint(BEAM.run).copy(hue).lerp(SEA, 0.25)
      P[BEAM.drip] = way.y > -0.5 && k > 0 ? 0.13 * smooth(wet) : 0; beams.tint(BEAM.drip).copy(SEA); P[BEAM.mist] = 0.2 * fog * (0.2 + warm); beams.tint(BEAM.mist).copy(hue).lerp(SEA, 0.3)
      P[BEAM.sea] = 0.07 * dome; beams.frame(t)
    },
  }
}
const SEA = new THREE.Color(0xa9cfd2), WATERS = [BEAM.pool, BEAM.lid, BEAM.gush, BEAM.run, BEAM.drip, BEAM.mist] as const, DOWN = new THREE.Vector3(0, -1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), ones = new THREE.Vector3(1, 1, 1)
let soft: THREE.Texture | null = null
/** A soft round spot, for halos. */
export function spot(): THREE.Texture {
  if (soft) return soft
  if (typeof document === 'undefined') return (soft = new THREE.Texture())
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [at, al] of [[0, 1], [0.08, 0.6], [0.25, 0.2], [0.55, 0.05], [1, 0]] as const) r.addColorStop(at, `rgba(255,255,255,${al})`)
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); soft = new THREE.CanvasTexture(c); return soft
}
