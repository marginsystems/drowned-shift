// A roller shutter with a chain, a sliding freezer door and a net gate on a winch. rules.openDoors says which are open.
// The way is cleared for everybody (world.setDoor) when a standing person fits under or past it, never before,
// and a door closes only in reset, when a new run begins.
import * as THREE from 'three'
import type { Ctx, DoorId, DoorMachine, DoorSpot } from '../contract.ts'
import { balk, type Balk } from './balk.ts'
import type { Bits } from './bits.ts'
import { clamp, jitter, Kit, lathe, mix, noise, picture, pipe, smooth, type Geo, type V3 } from './build.ts'
import { BEHIND, BOX, payLamp, priceBox, type PayLamp } from './lamps.ts'
import { createGate, fits, type Gate } from './gate.ts'
import { GATE, lifted, when } from './machine.ts'
import type { Look } from './materials.ts'
import { anchor, clearance, facing, show, wallAt, type Loan, type Station } from './place.ts'
import { crust, hoar } from './rime.ts'
import { HOLE, netting, TWINE } from './twine.ts'

/** Seconds from paying until it hits its stop, which is when one hears it do so. The height a standing person needs, and how long nobody may go through however far it is: one looks first. */
export const DOORS = { shutter: 1.98, gate: when('stop'), freezer: 1.79, net: 1.4, head: 2, look: 1 }
/** gate: the shutter with a motor, see gate.ts. */
export type DoorKind = 'shutter' | 'gate' | 'freezer' | 'net'

/** What of its opening a raised curtain or net still covers. */
const LEFT = 0.06
/** What a door does at time t after it was bought. Pure, so that the tests can ask when the way is clear. Once it has hit its stop it springs back by a finger's breadth, less each time. */
const spring = (t: number, wide: number, fast: number) => t > 0 && t < 1 ? wide * Math.abs(Math.sin(t * fast)) * Math.exp(-t * 5) : 0
export const travel: Record<DoorKind, (t: number) => number> = {
  // The bolt gives and the curtain shudders in its rails. Then it starts to roll, slowly, and gets faster all the way into its box.
  shutter: t => { const u = clamp((t - 0.3) / (DOORS.shutter - 0.3)); return u * u * (1.7 - 0.7 * u) + (t < 0.4 ? 0.006 * Math.sin(t * 75) ** 2 * smooth(t, 0, 0.04) * (1 - smooth(t, 0.2, 0.4)) : 0) - spring(t - DOORS.shutter, 0.018, 16) },
  // As far as its bar has come, as a share of what a shutter does.
  gate: t => lifted(t) / (GATE.opening.h - LEFT),
  // The lever breaks the seal, then half a tonne of door gathers way and runs into its buffer.
  freezer: t => { const u = clamp((t - 0.45) / (DOORS.freezer - 0.45)); return u * u * (1.45 - 0.45 * u) * 1.012 - (t > DOORS.freezer ? 0.012 * smooth(t - DOORS.freezer, 0, 0.16) : 0) },
  // A ratchet: it goes up in pulls and hangs still between them. The last one lets it drop into its hooks.
  net: t => { const u = clamp((t - 0.08) / (DOORS.net - 0.16)) * 6, i = Math.floor(u); return Math.min(1, (i + smooth((u - i) / 0.75)) / 6) * 1.018 - 0.018 * smooth(t, DOORS.net - 0.06, DOORS.net + 0.04) },
}
/** The freezer door overlaps its opening by this much on each side, and slides on by a little more. */
const LAP = 0.12, PAST = 0.02
/** Is the way free when the door has moved by k: the whole width beside the freezer door, a standing person's height under the
 *  others. An opening that is lower than a person is free when the door is all the way up. Pure. */
export const freeAt = (kind: DoorKind, k: number, size: { w: number; h: number }) => kind === 'freezer' ? k >= (size.w + LAP) / (size.w + LAP + PAST) : k * (size.h - LEFT) >= Math.min(DOORS.head, size.h - LEFT)

/** The world names its doors after what they are: freezer-door, dock-shutter, net-gate. */
export const kindOf = (d: DoorSpot): DoorKind => { const s = `${d.id} ${d.label}`.toLowerCase(); return /shutter/.test(s) ? 'shutter' : /freez|cold/.test(s) ? 'freezer' : /\bnet\b/.test(s) ? 'net' : 'shutter' }

/** The part of the opening that is free, in metres: from x to x and from y to y. The freezer door runs to the side side. */
export function gap(kind: DoorKind, k: number, size: { w: number; h: number }, side = 1, out = new THREE.Vector4()) {
  const { w, h } = size; if (kind !== 'freezer') return out.set(-w / 2, w / 2, 0, Math.max(0, k * (h - LEFT)))
  const free = clamp(k * (w + LAP + PAST) - LAP, 0, w); return side > 0 ? out.set(-w / 2, -w / 2 + free, 0, h) : out.set(w / 2 - free, w / 2, 0, h)
}
/** How bright it shines out of the room behind, t seconds after paying: it comes up once and goes down once, and takes its time. */
export const shine = (t: number) => smooth(t, 0.4, 1.35) * (1 - smooth(t, 2, 3.5))
/** After this many seconds the air is clear again. */
const CLEAR = 4.4
/** Light and dust take their time with the gate, because it does. */
const PACE: Record<DoorKind, number> = { shutter: 1, gate: 0.68, freezer: 1, net: 1 }

interface Leaf {
  /** To which side it runs, if it does. */
  side?: number
  kind: DoorKind; group: THREE.Object3D; set(k: number, t: number): void
  /** What falls off it: when it hits the floor, and where. */
  lands?: readonly { t: number; x: number; z: number }[]
  machine?: Gate
}
interface Door { z: number; /** 1 when it was paid for from its front, -1 from behind. */ from: number; light: THREE.Color; spot: DoorSpot; kind: DoorKind; leaf: Leaf; since: number; k: number; was: number; told: boolean; plates: THREE.Object3D[]; burst: number; /** What happens to it when nobody pays: how far it has given way, and how far its boxes swing. */ no: Balk; gave: number; swung: number; pays: PayLamp; glow: (c: THREE.Color) => void }
export interface Doors extends Station { openness(id: DoorId): number; told(id: DoorId): boolean; machine(id: DoorId): DoorMachine | null }

/** How far each kind gives way to somebody who cannot pay: metres that it comes up, and for the freezer the seconds of its opening that the lever gets. swings: radians of the box, about the bend of its wire. */
const GIVES = { shutter: 0.03, net: 0.06, freezer: 0.12, swings: 0.14, wire: BOX.h + 0.17 } as const
/** The box of light that hangs on a door. */
export const PLATE = { w: BOX.w, h: BOX.h, y: 1.24, lies: 1 }
/** Seconds until it strikes the floor, and then its bulb is gone. */
const strikes = Math.sqrt(PLATE.y / 4.9), LOST = 0.07
/** It falls when it is paid for, lands on its edge and tips over: how high that edge is and how far it leans, `s` seconds later. */
export function fallen(s: number): { y: number; lean: number } {
  const down = strikes, f = Math.max(0, Math.min(1, (s - down) / (PLATE.lies - down)))
  return { y: Math.max(0, PLATE.y - 4.9 * Math.min(s, down) ** 2), lean: f * f * Math.PI / 2 }
}

/** Slats that roll up into a box over the opening. */
function shutter(look: Look, root: THREE.Group, w: number, h: number, z: number): Leaf {
  const frame = new Kit(), green = 0x4f6f63, dark = 0x39443f
  for (const s of [-1, 1]) {
    // A channel on each side that the ends of the slats run in.
    frame.box('steel', 0.014, h + 0.1, 0.09, { at: [s * (w / 2 + 0.06), h / 2 + 0.05, z + 0.05], shade: 0.8 }).box('steel', 0.07, h + 0.1, 0.008, { at: [s * (w / 2 + 0.03), h / 2 + 0.05, z + 0.097], shade: 0.9 })
    frame.box('steel', 0.09, h + 0.1, 0.008, { at: [s * (w / 2 + 0.1), h / 2 + 0.05, z + 0.006], shade: 0.7 })
    for (let y = 0.3; y < h; y += 0.55) frame.bolt(s * (w / 2 + 0.11), y, z + 0.01)
    frame.box('paint', 0.03, 0.44, 0.42, { at: [s * (w / 2 + 0.13), h + 0.2, z + 0.21], color: dark, bevel: 0.006 })
  }
  const hood = 0.4
  frame.box('paint', w + 0.24, 0.012, hood, { at: [0, h + 0.4, z + hood / 2], color: green, rust: 0.14 }).box('paint', w + 0.24, 0.3, 0.012, { at: [0, h + 0.26, z + hood], color: green, rust: 0.14 })
  frame.box('paint', w + 0.24, 0.1, 0.012, { at: [0, h + 0.07, z + hood - 0.045], rot: [0.75, 0, 0], color: green, shade: 0.8 }).box('paint', w + 0.24, 0.012, 0.2, { at: [0, h + 0.035, z + hood - 0.17], color: green, shade: 0.5 })
  frame.rod('steel', 0.12, w + 0.2, { at: [0, h + 0.2, z + 0.17], rot: [0, 0, Math.PI / 2], shade: 0.5 })
  frame.rod('steel', 0.1, 0.03, { at: [w / 2 + 0.17, h + 0.2, z + 0.2], rot: [0, 0, Math.PI / 2], seg: 20 })
  const box = frame.mesh(look, 'shutter'); root.add(box)
  // The curtain: rows of points down the slats. Rows above the opening are wound onto the drum inside the box.
  const pitch = 0.095, slats = Math.ceil(h / pitch) + 1, prof: V3[] = [[0, 0, 0], [0.012, 0.016, 0.8], [0.045, 0.024, 0], [0.078, 0.016, -0.8], [0.09, 0, 0]]
  const kit = { p: [] as number[], n: [] as number[], uv: [] as number[], i: [] as number[], c: [] as number[] }, xs = 5, c = new THREE.Color(green)
  for (let s = 0; s < slats; s++) prof.forEach(([y, d, tilt], r) => {
    for (let x = 0; x < xs; x++) {
      const px = (x / (xs - 1) - 0.5) * (w + 0.09), dent = Math.max(0, 1 - Math.hypot(px + w * 0.22, s * pitch - 0.7) / 0.45) * 0.03, shade = (r === 0 || r === 4 ? 0.42 : 1) * (0.86 + noise(s * 3.3) * 0.2) * mix(0.62, 1, clamp(s / 6))
      kit.p.push(px, s * pitch + y, z + 0.045 + d - dent); kit.n.push(0, tilt * 0.6, 0.8); kit.uv.push(px * 0.7 + noise(s) * 0.02, (s * pitch + y) * 0.7); kit.c.push(c.r * shade, c.g * shade, c.b * shade)
      if (x && (s || r)) { const q = kit.p.length / 3 - 1; kit.i.push(q - 1 - xs, q - xs, q, q - 1 - xs, q, q - 1) }
    }
  })
  const k2 = new Kit(); k2.add('paint', kit, { rust: 0.16 })
  const g = k2.geometry(), rest = Float32Array.from(g.getAttribute('position').array), at = g.getAttribute('position') as THREE.BufferAttribute
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, z), h)
  const curtain = new THREE.Mesh(g, look.own('curtain', { side: THREE.DoubleSide })); curtain.castShadow = curtain.receiveShadow = true; root.add(curtain)
  const bar = new Kit()
  bar.box('steel', w + 0.08, 0.09, 0.035, { at: [0, 0.045, z + 0.055] }).box('plain', w + 0.08, 0.02, 0.06, { at: [0, 0.01, z + 0.055], color: 0x101213, rough: 0.7 })
  for (const s of [-1, 1]) bar.add('steel', pipe([[s * 0.5 - 0.07, 0.05, z + 0.07], [s * 0.5 - 0.06, 0.06, z + 0.13], [s * 0.5 + 0.06, 0.06, z + 0.13], [s * 0.5 + 0.07, 0.05, z + 0.07]], 0.008, 6), {})
  const group = bar.mesh(look, 'shutter-bar'); root.add(group)
  // The hand chain at the side runs while the curtain does.
  const link = pipe([[0, 0.016, 0], [0.009, 0.008, 0], [0.009, -0.008, 0], [0, -0.016, 0], [-0.009, -0.008, 0], [-0.009, 0.008, 0]], 0.0028, 3, 4, true), one = new Kit(); one.add('steel', link)
  const loop = 1.75, step = 0.0265, many = Math.floor(loop * 2 / step / 2) * 2, chain = new THREE.InstancedMesh(one.geometry(), look.own('hand-chain'), many)
  // From afar each link is a flat stone of the same width.
  const stone = new Kit(), eight = new THREE.OctahedronGeometry(1).getAttribute('position'), [X, Y, Z] = [0.0118, 0.0188, 0.0028]; stone.add('steel', { p: Array.from(eight.array, (x, i) => x * [X, Y, Z][i % 3]), n: Array.from({ length: eight.count }, (_, i) => { const f = i - i % 3, s = (a: number) => Math.sign(eight.array[f * 3 + a] + eight.array[f * 3 + 3 + a] + eight.array[f * 3 + 6 + a]), l = Math.hypot(1 / X, 1 / Y, 1 / Z); return [s(0) / X / l, s(1) / Y / l, s(2) / Z / l] }).flat(), uv: new Array(eight.count * 2).fill(0), i: Array.from({ length: eight.count }, (_, i) => i) })
  chain.castShadow = true; chain.frustumCulled = false; root.add(chain); look.solid.ease(chain, stone.geometry(), new THREE.Sphere(new THREE.Vector3(w / 2 + 0.2, h + 0.2 - loop / 2, z + 0.2), loop / 2))
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1), cx = w / 2 + 0.2, top = h + 0.2, cz = z + 0.2
  const run = (d: number, t: number) => {
    for (let i = 0; i < many; i++) {
      const u = ((i * step + d) % (many * step)) / (many * step), down = u < 0.5, along = down ? u * 2 : 2 - u * 2, turn = Math.min(1, (1 - along) * 12, along * 40)
      const swing = Math.sin(t * 1.3 + 1) * 0.004 * along * along
      p.set(cx + swing, top - along * loop, cz + (down ? 1 : -1) * 0.09 * Math.sqrt(turn)); m.compose(p, q.setFromEuler(e.set(0, i % 2 ? Math.PI / 2 : 0, 0)), s1); chain.setMatrixAt(i, m)
    }
    chain.instanceMatrix.needsUpdate = true
  }
  run(0, 0)
  let shown = -1
  return {
    kind: 'shutter', group,
    set(k, t) {
      const hit = t - DOORS.shutter; box.position.y = hit > 0 && hit < 0.6 ? 0.006 * Math.sin(hit * 55) * Math.exp(-hit * 9) : 0
      if (k !== shown) {
        const rise = k * (h - LEFT), a = at.array as Float32Array
        for (let i = 0; i < a.length; i += 3) { const y = rest[i + 1] + rise, over = y - h - 0.12; a[i + 1] = over > 0 ? h + 0.12 + Math.min(over, 0.1) : y; a[i + 2] = over > 0 ? z + 0.09 : rest[i + 2] }
        at.needsUpdate = true; group.position.y = rise; run(k * 6, t); shown = k
      }
    },
  }
}

/** An insulated door on rollers, white under rust and rime. */
function freezer(look: Look, root: THREE.Group, w: number, h: number, z: number, side: number): Leaf {
  const W = w + LAP * 2, H = h + 0.12, D = 0.13, run = w + LAP + PAST, rail = new Kit(), leaf = new Kit(), white = 0xc3dcf2, ry = H + 0.16
  rail.box('steel', W + run + 0.1, 0.1, 0.02, { at: [side * run / 2, ry, z + 0.06] }).box('steel', W + run + 0.1, 0.016, 0.05, { at: [side * run / 2, ry + 0.05, z + 0.08] })
  for (let i = 0; i < 5; i++) { const x = side * run / 2 + (i / 4 - 0.5) * (W + run - 0.2); rail.box('steel', 0.07, 0.16, 0.05, { at: [x, ry, z + 0.025], shade: 0.7 }).bolt(x, ry + 0.045, z + 0.072).bolt(x, ry - 0.045, z + 0.072) }
  for (const s of [-1, 1]) rail.box('steel', 0.03, 0.14, 0.12, { at: [side * run / 2 + s * (W + run + 0.08) / 2, ry, z + 0.09], color: 0x9b7a2c })
  rail.box('steel', 0.06, 0.09, 0.1, { at: [side * (W / 2 + 0.02), 0.045, z + 0.09], shade: 0.7 })
  // The rubber seal round the opening.
  for (const s of [-1, 1]) rail.box('plain', 0.05, H, 0.045, { at: [s * (w / 2 + 0.045), H / 2, z + 0.022], color: 0x101213, rough: 0.7 })
  rail.box('plain', w + 0.14, 0.05, 0.045, { at: [0, h + 0.045, z + 0.022], color: 0x101213, rough: 0.7 })
  root.add(rail.mesh(look, 'freezer-rail'))
  leaf.box('paint', W, H, D, { at: [0, H / 2 + 0.02, 0], color: white, bevel: 0.028, rust: 0.025 })
  for (const s of [-1, 1]) leaf.box('steel', 0.09, H - 0.02, 0.006, { at: [s * (W / 2 - 0.05), H / 2 + 0.02, D / 2 + 0.002] })
  for (const y of [0.07, H * 0.5, H - 0.03]) leaf.box('steel', W - 0.04, 0.09, 0.006, { at: [0, y, D / 2 + 0.004] })
  for (const s of [-1, 1]) for (let y = 0.12; y < H; y += 0.21) leaf.bolt(s * (W / 2 - 0.05), y, D / 2 + 0.006, 0.008)
  leaf.box('steel', W - 0.1, 0.42, 0.004, { at: [0, 0.33, D / 2 + 0.004], shade: 0.75 })
  for (const s of [-1, 1]) {
    // Hangers: a strap, a wheel and its axle.
    leaf.box('steel', 0.08, 0.36, 0.012, { at: [s * W * 0.33, H + 0.06, D / 2 + 0.008] })
    leaf.add('steel', lathe([[0, -0.012], [0.055, -0.012], [0.055, -0.012], [0.047, 0], [0.055, 0.012], [0.055, 0.012], [0, 0.012]], 18), { at: [s * W * 0.33, ry + 0.112 - 0.0, 0.03], rot: [Math.PI / 2, 0, 0] }).bolt(s * W * 0.33, ry + 0.112, D / 2 + 0.014, 0.018)
  }
  const lever = new Kit()
  lever.rod('steel', 0.035, 0.05, { rot: [Math.PI / 2, 0, 0], at: [0, 0, 0.02] }).add('steel', pipe([[0, 0, 0.045], [0, 0.1, 0.06], [0, 0.3, 0.085], [0, 0.46, 0.085]], 0.014, 8), {}).add('steel', lathe([[0, 0], [0.02, 0.01], [0.024, 0.05], [0.02, 0.12], [0, 0.13]], 10), { at: [0, 0.42, 0.085], color: 0x7c2418 })
  leaf.box('steel', 0.14, 0.2, 0.012, { at: [-side * (W / 2 - 0.2), 1.05, D / 2 + 0.008] })
  // Hoarfrost lies on it, and at the edges a thick crust. The icicles and most of the crust fall when the seal breaks.
  const lead = side > 0 ? -1 : 1, rime = look.sheet.picture(`rime:${lead}`, 300, 420, (g, a, b) => { if (lead > 0) { g.translate(a, 0); g.scale(-1, 1) } hoar(g, a, b, W, H) })
  // Its kind tells the shader how many metres the sheet would be, for grains of the right size.
  const thin = { ...picture(W - 0.01, H - 0.01, rime), k: Array(4).fill((W - 0.01) / (rime.u1 - rime.u0) / 10) as number[] }
  leaf.add('decal', thin, { at: [0, H / 2 + 0.02, D / 2 + 0.0085] })
  const face = D / 2 + 0.009, plates = crust(W, H, lead, (x, y) => Math.abs(x - lead * (W / 2 - 0.2)) < 0.13 && y > 0.9 && y < 1.72)
  // The cold side: straps, a knob that opens it from within, and rime that grew in from the edges of the opening. It all stays.
  const back = -D / 2 - 0.002, turned = [0, Math.PI, 0] as const, out = lead * (W / 2 - 0.34)
  for (const y of [0.32, H * 0.55, H - 0.42]) leaf.box('steel', W - 0.06, 0.08, 0.006, { at: [0, y, back - 0.002] })
  leaf.box('steel', 0.16, 0.22, 0.008, { at: [out, 1.05, back - 0.004] }).add('steel', lathe([[0.012, 0], [0.012, 0.03], [0.045, 0.034], [0.05, 0.04], [0.045, 0.048], [0, 0.052]], 18), { at: [out, 1.05, back - 0.004], rot: [-Math.PI / 2, 0, 0], color: 0x7c2418 })
  leaf.add('decal', thin, { at: [0, H / 2 + 0.02, back - 0.007], rot: turned })
  for (const p of crust(w + 0.03, h + 0.02, lead > 0 ? -1 : 1, (x, y) => Math.abs(x + out) < 0.16 && Math.abs(y - 1.05) < 0.2)) leaf.add('frost', p.geo, { at: [-p.at[0], p.at[1] + 0.02, back - 0.006], rot: turned })
  const ice = new Kit()
  for (let i = 0; i < 17; i++) { const l = 0.05 + noise(i * 11) * 0.17; ice.add('plain', lathe([[0, -l], [0.012, 0], [0.004, 0.01]], 5), { at: [(noise(i * 2.3) - 0.5) * W, H + 0.02, D / 2 + 0.01], color: 0xd9ecf2, rough: 0.18 }) }
  for (let i = 0; i < 22; i++) { const r = 0.012 + noise(i * 7) * 0.022; ice.add('plain', lathe([[r, 0], [r * 0.7, r * 0.38], [0, r * 0.55]], 7), { at: [(i % 2 ? 1 : -1) * (W / 2 - 0.01 - noise(i) * 0.05), noise(i * 3) * H, D / 2 + 0.004], rot: [Math.PI / 2, 0, i], scale: [1, 1, 1.7], color: 0xd9ecf2, rough: 0.18 }) }
  const group = leaf.mesh(look, 'freezer'), handle = lever.mesh(look, 'freezer-lever'), cold = ice.mesh(look, 'freezer-ice')
  handle.position.set(-side * (W / 2 - 0.2), 1.05, D / 2 + 0.012)
  const crusts = plates.map(p => { const o = new Kit().add('frost', p.geo).mesh(look, 'freezer-rime'); group.add(o); return o })
  group.add(handle, cold); root.add(group)
  return {
    kind: 'freezer', group, side, lands: plates.filter(p => p.lands < Infinity).map(p => ({ t: p.lands, x: p.at[0] + side * travel.freezer(p.loose) * run, z: z + 0.08 + D / 2 + face + (p.lands - p.loose) * 0.5 })),
    set(k, t) {
      const pull = smooth(t, 0, 0.3), free = smooth(t, 0.3, 0.5)
      handle.rotation.z = side * pull * 1.15; cold.visible = t < 0.42
      group.position.set(side * k * run, free * 0.014, z + 0.05 + D / 2 + free * 0.03 + (t > 0.3 && t < 0.55 ? Math.sin(t * 80) * 0.0015 : 0))
      // A plate falls straight down in the room, while the door slides on behind it.
      for (let i = 0; i < plates.length; i++) {
        const p = plates[i], o = crusts[i], f = Math.max(0, t - p.loose); o.visible = t < p.lands
        o.position.set(p.at[0] - (f ? side * (k - travel.freezer(p.loose)) * run : 0), p.at[1] + 0.02 - 4.9 * f * f, face + f * 0.5); o.rotation.set(p.spin[0] * f, p.spin[1] * f, p.spin[2] * f)
      }
    },
  }
}

/** A trawl net on a beam. The winch hauls the weighted foot rope up and the net gathers under the drum. */
function net(look: Look, root: THREE.Group, w: number, h: number, z: number): Leaf {
  const frame = new Kit(), rust = 0xffffff, zc = z + 0.1
  for (const s of [-1, 1]) {
    frame.box('steel', 0.1, h + 0.42, 0.1, { at: [s * (w / 2 + 0.07), h / 2 + 0.21, zc], color: rust, bevel: 0.008 }).box('steel', 0.2, 0.012, 0.2, { at: [s * (w / 2 + 0.07), 0.006, zc] })
    for (const x of [-0.07, 0.07]) frame.bolt(s * (w / 2 + 0.07) + x, 0.012, zc + 0.07, 0.012, { rot: [0, 0, 0] })
  }
  frame.rod('steel', 0.035, w + 0.3, { at: [0, h + 0.3, zc], rot: [0, 0, Math.PI / 2] }); root.add(frame.mesh(look, 'net-frame'))
  const drum = new Kit()
  drum.rod('steel', 0.075, w * 0.5, { rot: [0, 0, Math.PI / 2] }); for (const s of [-1, 1]) drum.rod('steel', 0.13, 0.012, { at: [s * w * 0.25, 0, 0], rot: [0, 0, Math.PI / 2], seg: 20 })
  for (let i = 0; i < 9; i++) drum.add('steel', lathe([[0.078, -0.014], [0.094, 0], [0.078, 0.014]], 14), { at: [(i / 8 - 0.5) * w * 0.44, 0, 0], rot: [0, 0, Math.PI / 2], color: 0x8a7a55 })
  const crank = new Kit(); crank.rod('steel', 0.16, 0.03, { rot: [0, 0, Math.PI / 2], seg: 24, shade: 0.8 }).box('steel', 0.016, 0.34, 0.035, { at: [0.03, 0.12, 0] }).rod('wood', 0.018, 0.13, { at: [0.1, 0.27, 0], rot: [0, 0, Math.PI / 2], seg: 8 })
  const roll = drum.mesh(look, 'net-drum'), wheel = crank.mesh(look, 'net-crank'); roll.position.set(0, h + 0.3, zc); wheel.position.set(w / 2 + 0.2, h - 0.75 > 1.4 ? 1.35 : h * 0.55, zc); root.add(roll, wheel)
  const mesh = new THREE.MeshStandardMaterial({ ...netting(look.fine ? 512 : 256), alphaTest: HOLE, side: THREE.DoubleSide, roughness: 0.92 }); mesh.name = 'stations:net'
  const nx = 18, ny = 16, g = new THREE.PlaneGeometry(w, h + 0.1, nx, ny), uv = g.getAttribute('uv') as THREE.BufferAttribute, at = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / TWINE.piece, uv.getY(i) * h / TWINE.piece)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, 0), h)
  const cloth = new THREE.Mesh(g, mesh); cloth.castShadow = cloth.receiveShadow = true; cloth.position.z = zc; root.add(cloth)
  const bar = new Kit()
  bar.rod('steel', 0.03, w - 0.02, { rot: [0, 0, Math.PI / 2] })
  for (let i = 0; i < 6; i++) bar.add('steel', lathe([[0, -0.05], [0.05, -0.04], [0.055, 0.04], [0, 0.05]], 10), { at: [(i / 5 - 0.5) * (w - 0.3), 0, 0], rot: [0, 0, Math.PI / 2], color: 0x5d6468 })
  const group = bar.mesh(look, 'net-bar'); group.position.z = zc; root.add(group)
  // Cork floats, caught in the mesh. They ride on it.
  const cork = new Kit(); cork.add('wood', lathe([[0, -0.055], [0.03, -0.045], [0.046, 0], [0.03, 0.045], [0, 0.055]], 10), { rot: [0, 0, 1.3] })
  const corks = new THREE.InstancedMesh(cork.geometry(), look.own('corks'), 7), m = new THREE.Matrix4(); corks.castShadow = true; corks.frustumCulled = false; root.add(corks)
  for (let i = 0; i < 7; i++) corks.setColorAt(i, new THREE.Color([0xd2602a, 0xd8b04a, 0xb9b2a0][i % 3]))
  // Two wires from the drum to the foot rope.
  const wire = new Kit(); for (const s of [-1, 1]) wire.rod('steel', 0.006, 1, { at: [s * w * 0.3, -0.5, 0], seg: 5, shade: 0.6 })
  const lines = wire.mesh(look, 'net-wire'); lines.position.set(0, h + 0.24, zc + 0.03); root.add(lines)
  return {
    kind: 'net', group,
    set(k, t) {
      const rise = k * (h - 0.02), foot = 0.05 + rise, topY = h + 0.24, a = at.array as Float32Array, full = topY - 0.05, left = topY - foot
      for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) {
        const i = (y * (nx + 1) + x) * 3, u = x / nx, down = y / ny, slack = 1 - left / full, sway = k > 0.9 && t > DOORS.net ? 0.07 * Math.sin((t - DOORS.net) * 6) * Math.exp((DOORS.net - t) * 1.2) * down : 0, X = (u - 0.5) * w
        // Gathered net hangs in folds that grow deeper as there is less height to hang in.
        const fold = Math.sin(down * 34 + u * 3) * 0.13 * slack * Math.sin(down * Math.PI) + Math.sin(u * Math.PI) * Math.sin(down * Math.PI) * (0.05 + 0.1 * slack)
        a[i] = X * (1 - 0.03 * Math.sin(down * Math.PI)); a[i + 1] = topY - left * down - Math.sin(u * Math.PI * 3) * 0.012; a[i + 2] = fold + Math.sin(t * 1.1 + u * 5 + down * 2) * 0.006 + sway
      }
      at.needsUpdate = true
      if (k !== 0 && k !== 1 || roll.rotation.x !== k * 24) g.computeVertexNormals()
      for (let i = 0; i < 7; i++) { const c = ((3 + Math.floor(noise(i * 3) * (ny - 4))) * (nx + 1) + 2 + Math.floor((i + noise(i)) / 7 * (nx - 3))) * 3; m.makeRotationZ(jitter(i)); m.setPosition(a[c], a[c + 1], a[c + 2] + zc + 0.02); corks.setMatrixAt(i, m) }
      corks.instanceMatrix.needsUpdate = true; group.position.set(0, foot, zc + (k > 0.9 && t > DOORS.net ? 0.07 * Math.sin((t - DOORS.net) * 6) * Math.exp((DOORS.net - t) * 1.2) : 0)); lines.scale.y = Math.max(0.05, left); roll.rotation.x = wheel.rotation.x = k * 24
    },
  }
}

/** What light comes out of each room when a door to it opens, and what is in the air: dust, or the cold that sinks out of the store. */
const BEYOND: Record<string, number> = { packing: 0xd6d8bc, cold: 0x9ed2f0, boiler: 0xff8c38, slipway: 0x9cbcd2 }
/** Seconds after paying at which frost breaks off the freezer door. */
const BURSTS = [0.3, 0.42, 1] as const
/** What hangs in the air of a door: its colour, and how much of it there is. */
const DUST = new THREE.Vector4(0.5, 0.42, 0.32, 0.55), COLD = new THREE.Vector4(0.62, 0.8, 0.9, 0.42)
interface Air { readonly mesh: THREE.Mesh; show(size: { w: number; h: number }, open: THREE.Vector4, light: THREE.Color, power: number, cold: boolean, since: number, stop: number, t: number): void }
/** The air before the door that opens: light that falls through the gap, as a stack of thin sheets and a patch on the floor, dust that trickles from the head of the door, and what rolls out over the floor. One draw call, for one door at a time. */
function createAir(ctx: Ctx): Air {
  const p: number[] = [], kind: number[] = [], ix: number[] = []
  const quad = (what: number, u: number, X = 1, Y = 1) => { const b = p.length / 3; for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) { p.push(i / X * 2 - 1, j / Y, u); kind.push(what); if (i && j) { const q = b + j * (X + 1) + i, o = q - X - 1; ix.push(o - 1, o, q, o - 1, q, q - 1) } } }
  quad(1, 0); for (let i = 0; i < 4; i++) quad(2, i / 3); for (let i = 0; i < 2; i++) quad(3, i); for (let i = 9; i >= 0; i--) quad(0, i / 9)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1)); g.setIndex(ix)
  const u = { uSize: { value: new THREE.Vector2() }, uGap: { value: new THREE.Vector4() }, uGlow: { value: new THREE.Vector3() }, uDust: { value: new THREE.Vector4() }, uT: { value: 0 }, uStop: { value: 2 }, uTime: { value: 0 }, uFew: { value: 0 } }
  const mat = new THREE.ShaderMaterial({
    name: 'stations:air', uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
attribute float kind; uniform vec2 uSize; uniform float uFew; varying vec3 vP, vAt; varying float vKind, vU;
void main() {
  float u = position.z, z, y, x = position.x; vKind = kind; vU = u;
  if ( kind < .5 ) { z = .1 + 2.6 * u * u; float s = ( .05 + .21 * z ) * ( 1. + z / 3. ); y = position.y * ( 1.3 + ( uSize.y - 1.3 ) * ( 1. + z / 3. ) + s ); x *= uSize.x * .5 * ( 1. + z / 3. ) + s; }
  else if ( kind < 1.5 ) { z = position.y * 3.4; y = .012; x *= uSize.x * .5 * ( 1. + z / 3. ) + ( .05 + .21 * z ) * ( 1. + z / 3. ); }
  else if ( kind < 2.5 ) { z = position.y * 3.6 - .1; y = .04 + .3 * u; x *= uSize.x * .5 + 1.1; }
  else { z = .04 + .1 * u; y = position.y * uSize.y; x *= uSize.x * .5; }
  vP = vec3( x, y, z ); vec4 w = modelMatrix * vec4( vP, 1. ); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  // On low every second sheet is left out, and the others are brighter for it.
  if ( uFew > .5 && kind < .5 && mod( floor( u * 9. + .5 ), 2. ) > .5 ) gl_Position = vec4( 0. );
}`,
    fragmentShader: /* glsl */`
uniform vec2 uSize; uniform vec4 uGap, uDust; uniform vec3 uGlow; uniform float uT, uStop, uTime, uFew; varying vec3 vP, vAt; varying float vKind, vU;
float hash( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float n( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f *= f * ( 3. - 2. * f );
  return mix( mix( mix( hash( i ), hash( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash( i + vec3( 0, 1, 0 ) ), hash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hash( i + vec3( 0, 0, 1 ) ), hash( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash( i + vec3( 0, 1, 1 ) ), hash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
// A lamp hangs 3 m behind the opening, 1.3 m high. A point is lit when the line from there to it goes through the gap. q is where it does.
float lit( vec3 p, out vec2 q ) {
  float k = 3. / ( 3. + max( p.z, 0. ) ), s = .04 + .21 * max( p.z, 0. ); q = vec2( p.x * k, 1.3 + ( p.y - 1.3 ) * k );
  return smoothstep( uGap.x - s, uGap.x + s, q.x ) * ( 1. - smoothstep( uGap.y - s, uGap.y + s, q.x ) ) * ( 1. - smoothstep( uGap.w - s, uGap.w + s, q.y ) ) * k * k * step( .001, ( uGap.y - uGap.x ) * uGap.w );
}
void main() {
  vec2 q; float l = lit( vP, q ), near = smoothstep( .2, 1.1, length( cameraPosition - vAt ) ), left = 1. - smoothstep( 2.6, 4.3, uT ), a = 0.; vec3 c = vec3( 0. );
  if ( vKind < .5 ) {
    float ray = .5 + .9 * n( vec3( atan( q.y - 1.3, q.x ) * 5., 0., uTime * .15 ) ), air = .3 + 1.2 * n( vAt * 1.9 + vec3( 0., uTime * .2, uTime * .1 ) );
    c = uGlow * l * ray * air * exp( - vP.z * .5 ) * near * mix( 1., .35, smoothstep( .2, 2.2, vP.y ) ) * ( uFew > .5 ? .05 : .025 );
  } else if ( vKind < 1.5 ) c = uGlow * l * exp( - vP.z * .6 ) * ( 1. - smoothstep( 2.4, 3.4, vP.z ) ) * .1 * ( .6 + .7 * n( vAt * 5. ) );
  else if ( vKind < 2.5 ) {
    // It rolls out over the floor, thick at the bottom, and thins out.
    float far = 3.4 * ( 1. - exp( - max( uT - .42, 0. ) * 1.1 ) ), swirl = n( vec3( vAt.xz * 1.7, uTime * .3 ) + vec3( 0., - uT * .7, vU ) ) * .65 + n( vec3( vAt.xz * 4.6, uTime * .5 - uT ) ) * .35;
    a = ( 1. - smoothstep( far - 1.3, far, vP.z + swirl * .8 ) ) * ( 1. - smoothstep( uSize.x * .32, uSize.x * .5 + .25 + vP.z * .25, abs( vP.x ) + swirl * .3 ) ) * smoothstep( .28 + vU * .3, .8, swirl ) * left * uDust.a * near * step( 0., vP.z );
    c = uDust.rgb * a * ( .1 + .5 * l * uGlow );
  } else {
    float fall = max( uT - .06, 0. ), on = smoothstep( uSize.y - 4.2 * fall * fall - .25, uSize.y - 4.2 * fall * fall, vP.y ) * ( 1. - smoothstep( uStop + .1, uStop + .9, uT ) );
    float grain = n( vec3( vP.x * 5., vP.y * 2.2 + uT * 3.2, vU * 9. ) ) * .62 + n( vec3( vP.x * 26., vP.y * 17. + uT * 24., vU * 5. ) ) * .38;
    a = on * smoothstep( .42, .95, grain + .16 * n( vec3( vP.x * 2.3, uT * 1.4, vU ) ) ) * smoothstep( 0., uSize.y, vP.y + .4 ) * .42 * uDust.a * near; c = uDust.rgb * a * ( .12 + .3 * l * uGlow );
  }
  gl_FragColor = vec4( c, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  })
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'doors:air'; mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false
  return {
    mesh,
    show(size, open, light, power, cold, since, stop, t) {
      u.uSize.value.set(size.w, size.h); u.uGap.value.copy(open); u.uGlow.value.set(light.r, light.g, light.b).multiplyScalar(power); u.uDust.value.copy(cold ? COLD : DUST); u.uT.value = since; u.uStop.value = stop; u.uTime.value = t; u.uFew.value = Number(ctx.quality === 'low'); mesh.visible = true
    },
  }
}

/** How far the plate is in front of the wall's plane, on the front and on the back of each kind of door. It hangs in the opening, so there is no wall round it: the one at the back only has to clear the door. */
const FACE = { shutter: [0.075, 0.008], gate: [0.1, 0.033], freezer: [0.198, 0.034], net: [0.18, 0.06] } as const

const geared = (g: Gate): Leaf => ({ kind: 'gate', group: g.group, set: g.set, machine: g })

export function createDoors(ctx: Ctx, look: Look, bits: Bits, lamp: Loan): Doors {
  const air = createAir(ctx), open = new THREE.Vector4(); look.root.add(air.mesh)
  const dark = new THREE.Color(), doors = new Map<DoorId, Door>(), up = new THREE.Vector3(0, 0.5, 0), v = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0), hop = new THREE.Vector3(0, 0.9, 0)
  for (const spot of ctx.world.doors) {
    const kind = fits(ctx, spot) ? 'gate' : kindOf(spot), { w, h } = spot.size, root = anchor(spot, `door:${spot.id}`), off = w / 2 + 0.3
    const z = Math.max(wallAt(ctx.world, spot, off, 1.2), wallAt(ctx.world, spot, -off, 1.2))
    // The freezer door runs to the side that has room for it.
    const right = clearance(ctx.world, spot, [w / 2 + 0.1, 1.2, z + 0.15], [1, 0, 0], w + 0.5), left = clearance(ctx.world, spot, [-w / 2 - 0.1, 1.2, z + 0.15], [-1, 0, 0], w + 0.5)
    const leaf: Leaf = kind === 'gate' ? geared(createGate(ctx, look, bits, spot, root, z)) : kind === 'shutter' ? shutter(look, root, w, h, z) : kind === 'freezer' ? freezer(look, root, w, h, z, left > right ? -1 : 1) : net(look, root, w, h, z)
    // Seen from both sides: the room behind may be reached another way first. The walls beside and above belong to the world and its own signs.
    const board = priceBox(look, spot.label, spot.cost), { w: pw, h: ph } = PLATE
    for (const x of [-1, 1]) board.add('steel', pipe([[x * (pw / 2 - 0.05), ph - 0.008, 0.031], [x * (pw / 2 - 0.05), ph + 0.01, 0.022], [0, ph + 0.17, 0.004]], 0.003, 3, 6), {}).bolt(x * (pw / 2 - 0.05), ph - 0.0075, 0.0275, 0.005)
    const plates = [1, -1].map(side => { const o = board.mesh(look, 'door-plate', BEHIND); o.position.z = z + FACE[kind][side > 0 ? 0 : 1]; o.rotation.set(0, side > 0 ? 0 : Math.PI, 0); root.add(o); return o })
    // The opening is lined through the whole wall. While the door is shut the room in front of it need not be drawn, nor its half of the opening, and from behind one would see the sky there.
    const lining = new Kit(), deep = Math.max(0.02, 2 * z)
    lining.box('steel', w, 0.004, deep + 0.07, { at: [0, 0.002, 0.035], shade: 0.7 }).box('steel', w, 0.004, deep, { at: [0, h - 0.002, 0], shade: 0.6 })
    for (const x of [-1, 1]) { lining.box('steel', 0.004, h, deep, { at: [x * (w / 2 - 0.002), h / 2, 0], shade: 0.6 }); for (const e of [-1, 1]) lining.bolt(x * (w / 2 - 0.12), 0.004, e * (deep / 2 - 0.05), 0.011, { rot: [0, 0, 0] }) }
    root.add(lining.mesh(look, 'door-lining'))
    show(look, root)
    leaf.set(0, 0)
    doors.set(spot.id, { z, from: 1, light: new THREE.Color(), spot, kind, leaf, since: -1, k: 0, was: 0, told: false, plates, burst: 0, no: balk(ctx, spot, () => { if (kind === 'shutter' || kind === 'gate') shed(doors.get(spot.id)!, 4) }), gave: 0, swung: 0, pays: payLamp(ctx, spot.id), glow: look.dimmer(...plates) })
  }
  function hang(d: Door, s: number) { const { y, lean } = fallen(s); for (const o of d.plates) { o.position.y = y + 0.004 + 0.028 * Math.sin(lean); o.rotation.x = o.rotation.y ? -lean : lean } }
  function swing(d: Door, a: number) { if (a === d.swung) return; d.swung = a; for (const o of d.plates) { const r = o.rotation.y ? -a : a; o.rotation.z = r; o.position.x = GIVES.wire * Math.sin(a) } }
  /** Shut, it can give way by k of what GIVES says. Nobody can look under it: the opening has a sill as deep as the wall. */
  function yields(d: Door, k: number, t: number) {
    const { h } = d.spot.size
    if (d.kind === 'net') d.leaf.set(k * GIVES.net / h, t); else if (k !== d.gave) { if (d.kind === 'shutter' || d.kind === 'gate') d.leaf.set(k * GIVES.shutter / h, 0); else d.leaf.set(k * 0.003, k * GIVES.freezer) }
    d.gave = k
  }
  for (const d of doors.values()) hang(d, 0)
  function start(d: Door) {
    d.since = 0; d.burst = 0
    // Whoever paid sees the light of the other room.
    const f = facing(d.spot.yaw, v), p = ctx.player.position, at = d.spot.position; d.from = (p.x - at.x) * f.x + (p.z - at.z) * f.z < 0 ? -1 : 1
    v.multiplyScalar(-1.5 * d.from).add(at); d.light.set(BEYOND[ctx.world.zoneAt(v) ?? ''] ?? BEYOND.packing)
  }
  /** Grit falls from the head of the door, n pieces along its whole width. */
  const shed = (d: Door, n: number) => { for (let i = 0; i < n; i++) { d.leaf.group.parent!.localToWorld(v.set((noise(i * 3.7 + d.since * 91) - 0.5) * d.spot.size.w, d.spot.size.h - 0.03, d.z + 0.1)); bits.burst('grit', 2, v, down, 0.35, d.spot.position.y, 0.06) } }
  ctx.bus.on('door:open', e => { const d = doors.get(e.door); if (d && d.since < 0 && ctx.rules.openDoors.has(e.door)) start(d) })
  return {
    machine: id => doors.get(id)?.leaf.machine?.machine ?? null, openness: id => doors.get(id)?.k ?? 0, told: id => doors.get(id)?.told ?? false,
    reset() { for (const d of doors.values()) { d.since = -1; d.k = d.was = d.burst = 0; if (d.told) ctx.world.setDoor(d.spot.id, false); d.told = false; d.pays.reset(); d.no.reset(); d.gave = 0; swing(d, 0); hang(d, 0); d.leaf.set(0, 0); if (d.leaf.machine) d.leaf.machine.leaf.free = 0 } lamp.dim = lamp.power = 0; air.mesh.visible = false },
    step(dt) {
      lamp.dim = 0
      for (const d of doors.values()) {
        d.pays.step(dt); d.no.step(dt)
        if (d.since < 0) { if (!ctx.rules.openDoors.has(d.spot.id)) continue; start(d) }
        const was = d.since; d.was = d.k; d.since += dt; d.k = travel[d.kind](d.since)
        if (d.since * PACE[d.kind] < 3.5) lamp.dim = 1
        const gate = d.leaf.machine
        if (gate) { gate.leaf.free = d.k * (d.spot.size.h - LEFT); gate.heard(was, d.since); gate.falls(was, d.since, d.spot.position.y) }
        else if (d.kind !== 'freezer') { const stop = DOORS[d.kind]; if (was === 0 || (was < stop && d.since >= stop)) shed(d, 9); else if (d.since < stop && Math.floor(was * 9) !== Math.floor(d.since * 9)) shed(d, 1) }
        if (!d.told && d.since >= DOORS.look && freeAt(d.kind, d.k, d.spot.size)) { d.told = true; ctx.world.setDoor(d.spot.id, true) }
        if (d.kind === 'freezer' && d.burst < 3 && d.since > BURSTS[d.burst]) {
          d.burst++; const { w, h } = d.spot.size
          for (let i = 0; i < 7; i++) { d.leaf.group.localToWorld(v.set((i / 6 - 0.5) * w * 1.1, i % 2 ? h * noise(i) : h, 0.1)); bits.burst('frost', 3, v, down, 0.5, d.spot.position.y, 0.12) }
        }
        for (const l of d.leaf.lands ?? []) if (l.t <= d.since && l.t > d.since - dt) { d.leaf.group.parent!.localToWorld(v.set(l.x, 0.05, l.z)); bits.burst('frost', 9, v, hop, 1, d.spot.position.y, 0.1) }
      }
    },
    frame(t) {
      let now: Door | null = null; for (const d of doors.values()) if (d.since >= 0 && d.since * PACE[d.kind] < CLEAR && (!now || d.since < now.since)) now = d
      air.mesh.visible = false; lamp.power = 0
      const part = clamp(1 - (ctx.now - t) * 60)
      for (const d of doors.values()) {
        const s = d.since < 0 ? 0 : Math.max(0, d.since - (ctx.now - t)); d.glow(d.since < 0 ? d.pays.light(part) : dark.setScalar(1 - clamp((s - strikes) / LOST)))
        const k = d.since < 0 ? 0 : travel[d.kind](s)
        swing(d, GIVES.swings * d.no.sway(part) * (d.since < 0 ? 1 : 1 - clamp(s / strikes)))
        if (d.since < 0) { yields(d, d.no.give(t), t); continue }
        hang(d, s); d.leaf.set(k, s)
        if (d !== now) continue
        const { size, position: at, yaw } = d.spot, pace = PACE[d.kind], bright = shine(s * pace); gap(d.kind, k, size, d.leaf.side ?? 1, open)
        // The light stands in the other room and gets as much of the opening as is free.
        const share = clamp((open.y - open.x) * (open.w - open.z) / (size.w * size.h)); lamp.power = 14 * bright * share; lamp.color.copy(d.light); facing(yaw, lamp.at).multiplyScalar(-d.from).add(at).setY(at.y + 1.5)
        if (d.from < 0) open.set(-open.y, -open.x, open.z, open.w)
        air.mesh.position.copy(at).addScaledVector(facing(yaw, v), d.from * (Math.abs(d.z) + 0.02)); air.mesh.rotation.y = yaw + (d.from > 0 ? Math.PI : 0)
        air.show(size, open, d.light, bright, d.kind === 'freezer', s * pace, DOORS[d.kind] * pace, t)
      }
    },
  }
}
