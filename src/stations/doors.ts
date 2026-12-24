// A roller shutter with a chain, a sliding freezer door and a net gate on a winch. rules.openDoors says which are open.
// The way is cleared for everybody (world.setDoor) when a standing person fits under or past it, never before,
// and a door closes only in reset, when a new run begins.
import * as THREE from 'three'
import type { Ctx, DoorId, DoorSpot } from '../contract.ts'
import type { Bits } from './bits.ts'
import { clamp, jitter, Kit, lathe, mix, noise, picture, pipe, smooth, type Geo, type V3 } from './build.ts'
import { letters, weather } from './letters.ts'
import type { Look } from './materials.ts'
import { anchor, clearance, show, wallAt, type Station } from './place.ts'
import { crust, hoar } from './rime.ts'

/** Seconds from the first movement to fully open, and the height a standing person needs. */
export const DOORS = { shutter: 2, freezer: 2.3, net: 2.6, head: 2 }
export type DoorKind = 'shutter' | 'freezer' | 'net'

/** What a door does at time t after it was bought. Pure, so that the tests can ask when the way is clear. */
export const travel: Record<DoorKind, (t: number) => number> = {
  // The chain takes up its slack, then the curtain rattles up and stops hard. It has stopped shaking before anybody fits under it.
  shutter: t => { const k = clamp((t - 0.22) / (DOORS.shutter - 0.22)); return k >= 1 ? 1 : k < 0.86 ? 0.93 * smooth(k / 0.86) + 0.004 * Math.sin(k * 90) * k * (1 - smooth(k, 0.45, 0.65)) : 0.93 + 0.07 * smooth((k - 0.86) / 0.14) },
  // The lever breaks the seal, then half a tonne of door gathers way and runs into its stop.
  freezer: t => { const k = clamp((t - 0.55) / (DOORS.freezer - 0.55)); return k >= 1 ? 1 : k < 0.9 ? 1.012 * k * k * (3 - 2 * k / 0.9) / (0.9 * 0.9) : 1.012 - 0.012 * ((k - 0.9) / 0.1) },
  // A ratchet: it goes up in pulls, and hangs still between them.
  net: t => { const k = clamp((t - 0.15) / (DOORS.net - 0.15)) * 6, i = Math.floor(k); return Math.min(1, (i + smooth((k - i) / 0.72)) / 6) },
}
/** The freezer door overlaps its opening by this much on each side, and slides on by a little more. */
const LAP = 0.12, PAST = 0.02
/** What of its opening a raised curtain or net still covers. */
const LEFT = 0.06
/** Is the way free when the door has moved by k: the whole width beside the freezer door, a standing person's height under the
 *  others. An opening that is lower than a person is free when the door is all the way up. Pure. */
export const freeAt = (kind: DoorKind, k: number, size: { w: number; h: number }) => kind === 'freezer' ? k >= (size.w + LAP) / (size.w + LAP + PAST) : k * (size.h - LEFT) >= Math.min(DOORS.head, size.h - LEFT)

/** The world names its doors after what they are: freezer-door, dock-shutter, net-gate. */
export const kindOf = (d: DoorSpot): DoorKind => { const s = `${d.id} ${d.label}`.toLowerCase(); return /shutter/.test(s) ? 'shutter' : /freez|cold/.test(s) ? 'freezer' : /\bnet\b/.test(s) ? 'net' : 'shutter' }

interface Leaf {
  kind: DoorKind; group: THREE.Object3D; set(k: number, t: number): void
  /** What falls off it: when it hits the floor, and where. */
  lands?: readonly { t: number; x: number; z: number }[]
}
interface Door { spot: DoorSpot; kind: DoorKind; leaf: Leaf; since: number; k: number; was: number; told: boolean; plates: THREE.Object3D[]; burst: number }
export interface Doors extends Station { openness(id: DoorId): number; told(id: DoorId): boolean }

const INK = '#1b1a17', PAPER = '#d9cfb4'
/** The board that hangs on a door: what it is and, much larger, what it costs. */
export const PLATE = { w: 0.72, h: 0.45, y: 1.24, lies: 1 }
const plate = (look: Look, d: DoorSpot) => look.sheet.picture(`door:${d.label}`, 320, 200, (g, w, h) => {
  g.fillStyle = PAPER; g.fillRect(-2, -2, w + 4, h + 4); g.fillStyle = '#23393d'; g.fillRect(-2, -2, w + 4, 63); weather(g, w, h, d.label.length + d.cost)
  g.strokeStyle = '#8f2f1f'; g.lineWidth = 6; g.strokeRect(9, 69, w - 18, h - 78)
  g.strokeStyle = PAPER; letters(g, d.label, w / 2, 42, { size: 32, weight: 0.17, align: 'center', hand: 0.7, fit: w - 30 })
  g.strokeStyle = INK; letters(g, String(d.cost), w / 2, 166, { size: 83, weight: 0.19, align: 'center', hand: 0.8, fit: w - 56 })
})
/** It falls when it is paid for, lands on its edge and tips over: how high that edge is and how far it leans, `s` seconds later. */
export function fallen(s: number): { y: number; lean: number } {
  const down = Math.sqrt(PLATE.y / 4.9), f = Math.max(0, Math.min(1, (s - down) / (PLATE.lies - down)))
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
  root.add(frame.mesh(look, 'shutter'))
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
  const link = pipe([[0, 0.016, 0], [0.009, 0.008, 0], [0.009, -0.008, 0], [0, -0.016, 0], [-0.009, -0.008, 0], [-0.009, 0.008, 0]], 0.0028, 5, 12, true), one = new Kit(); one.add('steel', link)
  const loop = 1.75, step = 0.0265, many = Math.floor(loop * 2 / step / 2) * 2, chain = new THREE.InstancedMesh(one.geometry(), look.own('hand-chain'), many)
  chain.castShadow = true; chain.frustumCulled = false; root.add(chain)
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
  leaf.add('decal', picture(W - 0.01, H - 0.01, rime), { at: [0, H / 2 + 0.02, D / 2 + 0.0085] })
  const face = D / 2 + 0.009, plates = crust(W, H, lead, (x, y) => Math.abs(x - lead * (W / 2 - 0.2)) < 0.13 && y > 0.9 && y < 1.72)
  // The cold side: straps, a knob that opens it from within, and rime that grew in from the edges of the opening. It all stays.
  const back = -D / 2 - 0.002, turned = [0, Math.PI, 0] as const, out = lead * (W / 2 - 0.34)
  for (const y of [0.32, H * 0.55, H - 0.42]) leaf.box('steel', W - 0.06, 0.08, 0.006, { at: [0, y, back - 0.002] })
  leaf.box('steel', 0.16, 0.22, 0.008, { at: [out, 1.05, back - 0.004] }).add('steel', lathe([[0.012, 0], [0.012, 0.03], [0.045, 0.034], [0.05, 0.04], [0.045, 0.048], [0, 0.052]], 18), { at: [out, 1.05, back - 0.004], rot: [-Math.PI / 2, 0, 0], color: 0x7c2418 })
  leaf.add('decal', picture(W - 0.01, H - 0.01, rime), { at: [0, H / 2 + 0.02, back - 0.007], rot: turned })
  for (const p of crust(w + 0.03, h + 0.02, lead > 0 ? -1 : 1, (x, y) => Math.abs(x + out) < 0.16 && Math.abs(y - 1.05) < 0.2)) leaf.add('frost', p.geo, { at: [-p.at[0], p.at[1] + 0.02, back - 0.006], rot: turned })
  const ice = new Kit()
  for (let i = 0; i < 17; i++) { const l = 0.05 + noise(i * 11) * 0.17; ice.add('plain', lathe([[0, -l], [0.006, -l * 0.5], [0.013, 0], [0.004, 0.01]], 6), { at: [(noise(i * 2.3) - 0.5) * W, H + 0.02, D / 2 + 0.01], color: 0xd9ecf2, rough: 0.18 }) }
  for (let i = 0; i < 22; i++) { const r = 0.012 + noise(i * 7) * 0.022; ice.add('plain', lathe([[r, 0], [r * 0.8, r * 0.3], [r * 0.3, r * 0.5], [0, r * 0.55]], 7), { at: [(i % 2 ? 1 : -1) * (W / 2 - 0.01 - noise(i) * 0.05), noise(i * 3) * H, D / 2 + 0.004], rot: [Math.PI / 2, 0, i], scale: [1, 1, 1.7], color: 0xd9ecf2, rough: 0.18 }) }
  const group = leaf.mesh(look, 'freezer'), handle = lever.mesh(look, 'freezer-lever'), cold = ice.mesh(look, 'freezer-ice')
  handle.position.set(-side * (W / 2 - 0.2), 1.05, D / 2 + 0.012)
  const crusts = plates.map(p => { const o = new Kit().add('frost', p.geo).mesh(look, 'freezer-rime'); group.add(o); return o })
  group.add(handle, cold); root.add(group)
  return {
    kind: 'freezer', group, lands: plates.filter(p => p.lands < Infinity).map(p => ({ t: p.lands, x: p.at[0] + side * travel.freezer(p.loose) * run, z: z + 0.08 + D / 2 + face + (p.lands - p.loose) * 0.5 })),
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
  const tile = 256, rope = typeof document === 'undefined' ? null : document.createElement('canvas')
  if (rope) {
    rope.width = rope.height = tile; const g = rope.getContext('2d')!
    g.lineCap = 'round'
    for (const [style, width] of [['#39452f', 30], ['#7f8a62', 19], ['#a9ad84', 7]] as const) { g.strokeStyle = style; g.lineWidth = width; for (const o of [-1, 0, 1]) { g.beginPath(); g.moveTo(o * tile, 0); g.lineTo((o + 1) * tile, tile); g.moveTo((o + 1) * tile, 0); g.lineTo(o * tile, tile); g.stroke() } }
    for (const [x, y] of [[0, 0], [tile, 0], [0, tile], [tile, tile], [tile / 2, tile / 2]]) { g.fillStyle = '#3c4a36'; g.beginPath(); g.arc(x, y, 31, 0, 7); g.fill(); g.fillStyle = '#8f966c'; g.beginPath(); g.arc(x - 3, y - 4, 20, 0, 7); g.fill() }
  }
  const map = rope ? new THREE.CanvasTexture(rope) : new THREE.Texture(); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
  const mesh = new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 }); mesh.name = 'stations:net'
  const nx = 18, ny = 16, g = new THREE.PlaneGeometry(w, h + 0.1, nx, ny), uv = g.getAttribute('uv') as THREE.BufferAttribute, at = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 0.2, uv.getY(i) * h / 0.2)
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
        const i = (y * (nx + 1) + x) * 3, u = x / nx, down = y / ny, slack = 1 - left / full, X = (u - 0.5) * w
        // Gathered net hangs in folds that grow deeper as there is less height to hang in.
        const fold = Math.sin(down * 34 + u * 3) * 0.13 * slack * Math.sin(down * Math.PI) + Math.sin(u * Math.PI) * Math.sin(down * Math.PI) * (0.05 + 0.1 * slack)
        a[i] = X * (1 - 0.03 * Math.sin(down * Math.PI)); a[i + 1] = topY - left * down - Math.sin(u * Math.PI * 3) * 0.012; a[i + 2] = fold + Math.sin(t * 1.1 + u * 5 + down * 2) * 0.006
      }
      at.needsUpdate = true
      if (k !== 0 && k !== 1 || roll.rotation.x !== k * 24) g.computeVertexNormals()
      for (let i = 0; i < 7; i++) { const c = ((3 + Math.floor(noise(i * 3) * (ny - 4))) * (nx + 1) + 2 + Math.floor((i + noise(i)) / 7 * (nx - 3))) * 3; m.makeRotationZ(jitter(i)); m.setPosition(a[c], a[c + 1], a[c + 2] + zc + 0.02); corks.setMatrixAt(i, m) }
      corks.instanceMatrix.needsUpdate = true; group.position.y = foot; lines.scale.y = Math.max(0.05, left); roll.rotation.x = wheel.rotation.x = k * 24
    },
  }
}

/** How far the plate is in front of the wall's plane, on the front and on the back of each kind of door. It hangs in the opening, so there is no wall round it: the one at the back only has to clear the door. */
const FACE = { shutter: [0.075, 0.008], freezer: [0.198, 0.034], net: [0.18, 0.06] } as const

export function createDoors(ctx: Ctx, look: Look, bits: Bits): Doors {
  const doors = new Map<DoorId, Door>(), v = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0), hop = new THREE.Vector3(0, 0.9, 0)
  for (const spot of ctx.world.doors) {
    const kind = kindOf(spot), { w, h } = spot.size, root = anchor(spot, `door:${spot.id}`), off = w / 2 + 0.3
    const z = Math.max(wallAt(ctx.world, spot, off, 1.2), wallAt(ctx.world, spot, -off, 1.2))
    // The freezer door runs to the side that has room for it.
    const right = clearance(ctx.world, spot, [w / 2 + 0.1, 1.2, z + 0.15], [1, 0, 0], w + 0.5), left = clearance(ctx.world, spot, [-w / 2 - 0.1, 1.2, z + 0.15], [-1, 0, 0], w + 0.5)
    const leaf = kind === 'shutter' ? shutter(look, root, w, h, z) : kind === 'freezer' ? freezer(look, root, w, h, z, left > right ? -1 : 1) : net(look, root, w, h, z)
    // Seen from both sides: the room behind may be reached another way first. The walls beside and above belong to the world and its own signs.
    const board = new Kit(), pic = plate(look, spot), { w: pw, h: ph } = PLATE
    board.box('wood', pw, ph, 0.02, { at: [0, ph / 2, 0.01], color: 0x6d7a78 }).add('sign', picture(pw - 0.03, ph - 0.03, pic), { at: [0, ph / 2, 0.0215] })
    for (const x of [-1, 1]) board.add('steel', pipe([[x * (pw / 2 - 0.05), ph - 0.03, 0.022], [x * (pw / 2 - 0.05), ph + 0.01, 0.018], [0, ph + 0.17, 0.004]], 0.003, 5), {}).bolt(x * (pw / 2 - 0.05), ph - 0.03, 0.022, 0.009)
    const plates = [1, -1].map(side => { const o = board.mesh(look, 'door-plate'); o.position.z = z + FACE[kind][side > 0 ? 0 : 1]; o.rotation.set(0, side > 0 ? 0 : Math.PI, 0); root.add(o); return o })
    // The opening is lined through the whole wall. While the door is shut the room in front of it need not be drawn, nor its half of the opening, and from behind one would see the sky there.
    const lining = new Kit(), deep = Math.max(0.02, 2 * z)
    lining.box('steel', w, 0.004, deep + 0.07, { at: [0, 0.002, 0.035], shade: 0.7 }).box('steel', w, 0.004, deep, { at: [0, h - 0.002, 0], shade: 0.6 })
    for (const x of [-1, 1]) { lining.box('steel', 0.004, h, deep, { at: [x * (w / 2 - 0.002), h / 2, 0], shade: 0.6 }); for (const e of [-1, 1]) lining.bolt(x * (w / 2 - 0.12), 0.004, e * (deep / 2 - 0.05), 0.011, { rot: [0, 0, 0] }) }
    root.add(lining.mesh(look, 'door-lining'))
    show(look, root)
    leaf.set(0, 0)
    doors.set(spot.id, { spot, kind, leaf, since: -1, k: 0, was: 0, told: false, plates, burst: 0 })
  }
  function hang(d: Door, s: number) { const { y, lean } = fallen(s); for (const o of d.plates) { o.position.y = y + 0.004 + 0.028 * Math.sin(lean); o.rotation.x = o.rotation.y ? -lean : lean } }
  for (const d of doors.values()) hang(d, 0)
  function start(d: Door) { d.since = 0; d.burst = 0 }
  ctx.bus.on('door:open', e => { const d = doors.get(e.door); if (d && d.since < 0 && ctx.rules.openDoors.has(e.door)) start(d) })
  return {
    openness: id => doors.get(id)?.k ?? 0, told: id => doors.get(id)?.told ?? false,
    reset() { for (const d of doors.values()) { d.since = -1; d.k = d.was = d.burst = 0; if (d.told) ctx.world.setDoor(d.spot.id, false); d.told = false; hang(d, 0); d.leaf.set(0, 0) } },
    step(dt) {
      for (const d of doors.values()) {
        if (d.since < 0) { if (!ctx.rules.openDoors.has(d.spot.id)) continue; start(d) }
        d.was = d.k; d.since += dt; d.k = travel[d.kind](d.since)
        if (!d.told && freeAt(d.kind, d.k, d.spot.size)) { d.told = true; ctx.world.setDoor(d.spot.id, true) }
        if (d.kind === 'freezer' && d.burst < 3 && d.since > [0.3, 0.42, 1][d.burst]) {
          d.burst++; const { w, h } = d.spot.size
          for (let i = 0; i < 7; i++) { d.leaf.group.localToWorld(v.set((i / 6 - 0.5) * w * 1.1, i % 2 ? h * noise(i) : h, 0.1)); bits.burst('frost', 3, v, down, 0.5, d.spot.position.y, 0.12) }
        }
        for (const l of d.leaf.lands ?? []) if (l.t <= d.since && l.t > d.since - dt) { d.leaf.group.parent!.localToWorld(v.set(l.x, 0.05, l.z)); bits.burst('frost', 9, v, hop, 1, d.spot.position.y, 0.1) }
      }
    },
    frame(t) {
      for (const d of doors.values()) {
        const s = d.since < 0 ? 0 : Math.max(0, d.since - (ctx.now - t)), k = d.since < 0 ? 0 : travel[d.kind](s)
        if (d.since < 0 && d.kind !== 'net') continue
        if (d.since >= 0) hang(d, s)
        d.leaf.set(k, d.kind === 'net' && d.since < 0 ? t : s)
      }
    },
  }
}
