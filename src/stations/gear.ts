// What stands on the lockers and hangs from them, so that each is known by its outline from the other end of a dark room:
// the end of a boiler, a pair of gloves, a pair of sea boots, a life ring. And the signs on their doors, cut to four shapes.
import * as THREE from 'three'
import type { PerkId } from '../contract.ts'
import { box, clamp, jitter, Kit, lathe, mix, noise, pipe, plate, smooth, type Geo, type V3 } from './build.ts'
import type { Rect } from './materials.ts'
import { bar, melt, mould, span } from './mould.ts'

type P2 = readonly [number, number]
/** How high each of the three lockers of a row is, from left to right. The middle one has the key, and 0 is none. */
export const ROW: Record<PerkId, readonly [number, number, number]> = { ironbelly: [1.82, 1.82, 1.82], quickhands: [0.98, 1.82, 0.98], sealegs: [1.82, 1.82, 0], secondwind: [1.42, 1.82, 1.42] }

/** Paints a shape by place: the function gives a colour for every point, and dirt and folds stay as they are. */
function tint(g: Geo, f: (x: number, y: number, z: number) => THREE.Color): Geo {
  for (let i = 0; i < g.p.length; i += 3) { const c = f(g.p[i], g.p[i + 1], g.p[i + 2]); g.c![i] *= c.r; g.c![i + 1] *= c.g; g.c![i + 2] *= c.b }
  return g
}
const C = (n: number) => new THREE.Color(n)
/** Smooth noise, -1..1. */
const cloud = (x: number, y: number, z: number, f: number) => (Math.sin(x * f + 1.3 * Math.sin(y * f * 0.7)) + Math.sin(y * f * 1.1 + 2 + Math.sin(z * f)) + Math.sin(z * f * 1.3 + x * f * 0.6 + 4)) / 3

/** How dirty a place is: blotches, and what has run down from them. more adds to it. */
const soiled = (x: number, y: number, z: number, more: number) => clamp(0.12 + more + 0.4 * clamp(cloud(x, y, z, 26) + 0.15) + 0.5 * clamp(cloud(x * 3.5, y * 0.5, z * 3.5 + 1, 24) - 0.25) * (0.5 + 0.5 * cloud(x, y, z, 11)))

// ---------------------------------------------------------------- Ironbelly
/** The end of a boiler, stood on the locker: half a dished plate with its rivets, its fire door and a valve on top. */
function boilerPlate(k: Kit) {
  const R = 0.58, iron = 0xb9b6a8, dish: P2[] = [[0, -0.15], [0.14, -0.147], [0.27, -0.13], [0.38, -0.096], [0.45, -0.052], [0.475, -0.02], [0.49, -0.012], [0.49, -0.012], [R, -0.012], [R, -0.012], [R, 0.03]]
  k.add('paint', lathe(dish, 40, Math.PI), { rot: [-Math.PI / 2, 0, 0], color: iron, rust: 0.2 })
  k.box('paint', R * 2, 0.07, 0.05, { at: [0, 0.035, 0.012], color: iron, rust: 0.25, bevel: 0.008 })
  for (let i = 0; i <= 15; i++) { const a = (0.07 + i / 15 * 0.86) * Math.PI; k.bolt(Math.cos(a) * 0.535, Math.sin(a) * 0.535, 0.011, 0.0185, { shade: 1.1 }) }
  for (let i = -4; i <= 4; i++) k.bolt(i * 0.125, 0.036, 0.037, 0.015, { shade: 1.1 })
  // The fire door: an oval plate with a bar across and a wheel.
  k.add('paint', lathe([[0.166, -0.06], [0.166, 0.012], [0.158, 0.03], [0.13, 0.044], [0, 0.05]], 30), { at: [0, 0.265, 0.142], rot: [Math.PI / 2, 0, 0], scale: [1.12, 1, 0.86], color: 0x4a4b48, rust: 0.12 })
  k.box('steel', 0.42, 0.045, 0.022, { at: [0, 0.265, 0.205], shade: 0.9, bevel: 0.006 })
  k.add('steel', pipe(ringAt(0.072, 0, 0.265, 0.25), 0.0085, 8, 30, true)); for (const a of [0.3, 0.3 + Math.PI / 3, 0.3 + Math.PI / 1.5]) k.rod('steel', 0.007, 0.138, { at: [0, 0.265, 0.25], rot: [0, 0, a], seg: 6 }); k.rod('steel', 0.014, 0.08, { at: [0, 0.265, 0.222], rot: [Math.PI / 2, 0, 0], seg: 10 })
  // A stump of steam pipe with its valve.
  k.rod('steel', 0.034, 0.15, { at: [0, R + 0.06, 0], seg: 14 }).add('brass', lathe([[0.05, -0.014], [0.052, 0], [0.05, 0.014], [0.034, 0.016], [0.034, 0.05], [0.028, 0.06], [0, 0.062]], 8), { at: [0, R + 0.06, 0] })
  k.add('paint', pipe([[-0.085, R + 0.155, 0], [0.085, R + 0.155, 0]], 0.011, 8, 4), { color: 0xa8321f }); k.rod('brass', 0.008, 0.06, { at: [0, R + 0.135, 0], seg: 8 })
}
const ringAt = (r: number, x: number, y: number, z: number, n = 14): V3[] => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r, z] })
/** A stoker's apron of thick leather on a hook. Its hook is at the origin, and it hangs down in front of z 0. Its uv is in metres, and past 5 along u lies the binding round its edge. */
function apron(): Geo {
  const g: Geo = { p: [], n: [], uv: [], i: [], c: [] }, nx = 22, ny = 28, H = 1.12
  const wide = (v: number) => mix(0.115, 0.235, smooth(v, 0.2, 0.42)) * (1 - 0.05 * smooth(v, 0.6, 1))
  // It is too stiff for pleats: a few broad bends that never repeat, a dent where it is folded at the waist, and a hem that turns up at one corner.
  const at = (u: number, v: number): V3 => {
    const w = wide(v), hang = smooth(v, 0.05, 0.6), hem = smooth(v, 0.82, 1), dent = Math.exp(-(((v - 0.4 - 0.03 * u) / 0.028) ** 2))
    const deep = 0.052 + 0.026 * hang * Math.cos(u * 4.3 + 0.9 + v * 1.2) + 0.013 * hang * Math.cos(u * 9.7 + 2.4 - v * 3.1) + 0.006 * Math.sin(v * 17 + u * 6) * hang - 0.035 * u * u * (1 - hang * 0.6) - 0.011 * dent + 0.024 * hem * smooth(u, 0.35, 1)
    // Where it touches the locker it lies flat on it.
    return [u * w + 0.012 * Math.sin(v * 5) + 0.006 * Math.sin(v * 23 + u * 2) * Math.abs(u), -0.06 - v * H - 0.024 * u * u * (1 - hang) + 0.014 * Math.cos(u * 3.1 + 1) * hang + 0.02 * hem * smooth(u, 0.4, 1), 0.5 * (deep + 0.03 + Math.sqrt((deep - 0.03) ** 2 + 0.0002))]
  }
  const face = (u: number, v: number): V3 => { const p = at(u, v), a = at(u + 0.02, v), b = at(u, v + 0.02), x = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], y = [b[0] - p[0], b[1] - p[1], b[2] - p[2]], n = [y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]], l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0] / l, n[1] / l, n[2] / l] }
  const shade = (p: V3) => clamp(0.68 + (p[2] - 0.05) * 7, 0.35, 1) * (1 - 0.3 * clamp(cloud(p[0], p[1], 3, 9)))
  const put = (p: V3, n: V3, lift: number, s: number, u: number, v: number, dark: number) => { g.p.push(p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift); g.n.push(n[0] * s, n[1] * s, n[2] * s); g.uv.push(u, v); for (const c of [1, 0.93, 0.85]) g.c!.push(shade(p) * dark * c) }
  for (const s of [1, -1]) {
    const o = g.p.length / 3
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx * 2 - 1, v = j / ny; put(at(u, v), face(u, v), (s - 1) * 0.0025, s, u * wide(v), v * H, s < 0 ? 0.6 : 1)
      if (i && j) { const q = o + j * (nx + 1) + i, r = q - nx - 1; if (s > 0) g.i.push(r - 1, q - 1, q, r - 1, q, r); else g.i.push(r - 1, q, q - 1, r - 1, r, q) }
    }
  }
  // The binding: a strap folded round the edge, down the left side, along the hem, up the right one and back over the top.
  const way: P2[] = [], strap = 0.021; for (let j = 0; j < 40; j++) way.push([-1, j / 40]); for (let i = 0; i < 16; i++) way.push([i / 8 - 1, 1]); for (let j = 0; j < 40; j++) way.push([1, 1 - j / 40]); for (let i = 0; i <= 10; i++) way.push([1 - i / 5, 0])
  let along = 0
  way.forEach(([u, v], k) => {
    const o = g.p.length / 3, p = at(u, v), n = face(u, v), w = wide(v), before = way[k ? k - 1 : 0], q = at(before[0], before[1]); along += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
    const iu = u - (Math.abs(u) === 1 ? Math.sign(u) * strap / w : 0), iv = v + (v === 0 ? strap / H : v === 1 ? -strap / H : 0)
    put(at(iu, iv), face(iu, iv), 0.0006, 1, 9.9875, along, 0.9); put(at(iu, iv), face(iu, iv), 0.003, 1, 9.989, along, 1); put(p, n, 0.0034, 1, 10 + strap - 0.011, along, 1); put(p, n, -0.0085, -1, 10.02, along, 0.5)
    if (k) for (let c = 0; c < 3; c++) { const a = o - 4 + c, b = o + c; g.i.push(a, a + 1, b + 1, a, b + 1, b) }
  })
  return g
}

// ---------------------------------------------------------------- Quick Hands
/** A long rubber glove that dries on its peg, all five fingers up and nobody in it: flat, dented and folded at the joints. Its hem is at the origin and its palm looks along +z. One finger has fallen over: the ring finger where which is less than 0, and else the little one. Never the first one, which would make a sign with the thumb. */
function glove(which: number): Geo {
  // Root, joint and tip of each finger, and how thick it is.
  const fingers: [V3, V3, V3, number, number][] = [[[-0.044, 0.565, 0], [-0.077, 0.643, 0.004], [-0.1, 0.7, 0.012], 0.0205, 0.017], [[-0.017, 0.585, 0], [-0.03, 0.68, 0.003], [-0.037, 0.755, -0.006], 0.0215, 0.018], [[0.014, 0.58, 0], [0.024, 0.672, 0.002], [0.029, 0.745, 0.01], 0.021, 0.0175], [[0.043, 0.555, 0], [0.071, 0.626, 0.006], [0.092, 0.68, 0.018], 0.0185, 0.0155]]
  const fallen = fingers[which < 0 ? 2 : 3]; fallen[2] = [fallen[1][0] + 0.008, fallen[1][1] + 0.03, fallen[1][2] + 0.05]
  const f = (x: number, y: number, z: number) => {
    // Empty rubber is wider than it is deep. Hand and sleeve are asked only where they can be nearest, which halves the work.
    const flat = z * mix(1.05, 1.32, smooth(y, 0.36, 0.5)); let d = 1
    if (y > 0.4) {
      for (const [a, b, c, ra, rc] of fingers) { const m = (ra + rc) / 2; d = melt(d, melt(bar(x, y, flat, a, b, ra, m * 0.93), bar(x, y, flat, b, c, m * 0.95, rc), 0.004), 0.011) }
      d = melt(d, melt(bar(x, y, flat, [-0.03, 0.47, 0], [-0.088, 0.53, 0.018], 0.03, 0.021), bar(x, y, flat, [-0.088, 0.53, 0.018], [-0.143, 0.602, 0.026], 0.0205, 0.0165), 0.006), 0.02)
      d = melt(d, Math.max(span(x / 1.45, flat) - 0.036 - 0.004 * Math.cos(y * 40), Math.abs(y - 0.51) - 0.062) * 0.9, 0.03)
    }
    if (y < 0.56) {
      const sleeve = span(x, flat * 1.22) - mix(0.088, 0.037, clamp(y / 0.46) ** 0.85)
      const fold = Math.abs(sleeve) > 0.03 ? 0 : 0.008 * (Math.abs(Math.sin(y * 37 + 1.6 * Math.sin(x * 22 + which))) - 0.5) * Math.exp(-(((y - 0.4) / 0.08) ** 2)) + 0.009 * (Math.abs(Math.sin(y * 26 - x * 14 + which)) - 0.6) * Math.exp(-(((y - 0.2) / 0.09) ** 2))
      d = melt(d, Math.max((sleeve - fold) * 0.9, y - 0.47, -y), 0.03)
    }
    // Dents where the air has gone out of it, least at the hem that stands on the locker.
    if (Math.abs(d) < 0.025) d += 0.0042 * cloud(x + which, y, z, 34) * smooth(y, 0.05, 0.2) + 0.003 * cloud(x, y + which, z, 71) * smooth(y, 0.3, 0.45)
    return Math.min(d, span(span(x, z * 1.22) - 0.089, y - 0.012) - 0.009)
  }
  const rubber = C(0xc98f08), dirt = C(0x3a2f1a), cuff = C(0x2c3a3c), out = C(0)
  return tint(mould(f, [-0.18, -0.012, -0.1], [0.13, 0.79, 0.12], 0.0098), (x, y, z) => out.copy(y < 0.055 ? cuff : rubber).lerp(dirt, soiled(x, y, z, smooth(y, 0.2, 0.06) * 0.5 + smooth(y, 0.66, 0.74) * 0.25)))
}

// ---------------------------------------------------------------- Sea Legs
/** A thigh boot for deep water with its top turned down, toe to the right. It stands on the origin. */
function boot(): Geo {
  const H = 0.76, f = (x: number, y: number, z: number) => {
    const t = clamp((y - 0.1) / 0.6), cuff = 0.013 * smooth(y, 0.522, 0.545), lean = 0.018 * Math.sin(y * 5), q = x + 0.012 - lean, fold = 0.007 * Math.sin(y * 62 + 2.2 * Math.sin(x * 14) + z * 9) * Math.exp(-(((y - 0.2) / 0.075) ** 2)) + 0.0035 * Math.sin(y * 34 + x * 16) * smooth(y, 0.25, 0.4)
    let d = (span(q * 0.94, z * 1.06) - mix(0.063, 0.092, t) - cuff + fold) * 0.9; d = Math.max(d, y - H, 0.07 - y)
    // It is open at the top.
    d = Math.max(d, -Math.max(span(q, z) - mix(0.06, 0.078, t), 0.62 - y))
    const foot = melt(bar(x, y, z * 0.95, [-0.028, 0.062, 0], [0.13, 0.058, 0], 0.062, 0.057), bar(x, y, z * 0.9, [0.13, 0.055, 0], [0.225, 0.05, 0], 0.057, 0.052), 0.03)
    d = melt(d, Math.max(foot, 0.016 - y), 0.045)
    // The sole, with a heel.
    const line = span(Math.max(0, Math.abs(x - 0.098) - 0.13), z) - 0.064, arch = Math.max(Math.abs(x - 0.05) - 0.02, y - 0.013); return Math.min(d, Math.max(line, Math.abs(y - 0.017) - 0.017, -arch))
  }
  // White rubber as in a fish hall, cold enough not to look like skin under a warm lamp, with a cuff in the colour of the tin.
  const rubber = C(0x9db4b8), lining = C(0x1f8f8a), sole = C(0x22231f), mud = C(0x453b27), out = C(0)
  return tint(mould(f, [-0.16, -0.012, -0.125], [0.3, 0.785, 0.125], 0.0135), (x, y, z) => y < 0.075 + 0.035 * smooth(x, 0.12, 0.2) ? out.copy(sole) : out.copy(y > 0.535 ? lining : rubber).lerp(mud, soiled(x, y, z, 0.6 * smooth(y, 0.3, 0.09))))
}

// ---------------------------------------------------------------- Second Wind
/** A life ring on its edge, with four bands of cloth and a line round it. Its middle is at the origin. */
function lifeRing(k: Kit) {
  const R = 0.3, r = 0.083, round = (s: number, n: number, bend = 0.8): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2; return [R - Math.cos(a) * s, -Math.sin(a) * s * bend] as const })
  k.add('plain', lathe(round(r, 18), 56), { rot: [Math.PI / 2, 0, 0], color: 0xcfc6ae, rough: 0.5 })
  for (let i = 0; i < 4; i++) k.add('plain', lathe(round(r + 0.0035, 18), 10, 0.5), { rot: [Math.PI / 2, i * Math.PI / 2 + Math.PI / 4 + 0.25 + jitter(i) * 0.05, 0], color: 0x2c1f4a, rough: 0.8 })
  const line: V3[] = []
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, u = ((a + Math.PI / 4) / (Math.PI / 2)) % 1, sag = Math.sin(u * Math.PI) ** 0.8; line.push([Math.cos(a) * (R + r + 0.006 + 0.03 * sag) , Math.sin(a) * (R + r + 0.006 + 0.03 * sag) - 0.012 * sag, 0.01 + 0.02 * sag + jitter(i) * 0.003]) }
  k.add('plain', pipe(line, 0.0085, 7, 150, true), { color: 0xc9b98c, rough: 0.95 })
}

// ---------------------------------------------------------------- all of it
/** What belongs on the locker of a tin. top is the height of its middle one, z the wall and front the face of the doors. */
export function gear(id: PerkId, W: number, base: number, z: number, front: number): Kit {
  const k = new Kit(), mid = (z + front) / 2, top = base + ROW[id][1] + 0.03
  if (id === 'ironbelly') {
    const b = new Kit(); boilerPlate(b); k.join(b, { at: [0, top, mid + 0.02] })
    k.add('hide', apron(), { at: [-W - 0.075, base + 1.68, front], color: 0x74492a }).add('steel', pipe([[0, 0.02, 0], [0, 0.022, 0.03], [0, -0.012, 0.05], [0, -0.02, 0.066], [0, 0, 0.074]], 0.0045, 6), { at: [-W - 0.075, base + 1.68, front] })
    for (const s of [-1, 1]) k.add('plain', pipe([[s * 0.1, -0.075, 0.045], [s * 0.05, -0.02, 0.052], [0, 0.0, 0.055]], 0.006, 6), { at: [-W - 0.075, base + 1.68, front], color: 0x6b4526 })
  } else if (id === 'quickhands') {
    const low = base + ROW[id][0] + 0.03
    for (const s of [-1, 1]) k.add('rubber', glove(s), { at: [s * (W + 0.045), low, mid + 0.06], rot: [0.03, s * -0.12, s * -0.1], scale: [s * 1.34, s > 0 ? 1.27 : 1.34, 1.34] })
  } else if (id === 'sealegs') {
    const g = boot(); k.add('rubber', g, { at: [-W - 0.02, top, mid + 0.03], rot: [0, -0.16, 0.035], rough: 0.25 }).add('rubber', g, { at: [0.0, top, mid - 0.03], rot: [0, 0.12, -0.05], scale: [1, 0.97, 1], rough: 0.25 })
    // Where the third locker would stand: a crate to sit on, with a wet line on it.
    const c = W + 0.0; for (let i = 0; i < 3; i++) for (const s of [0, 1]) k.box('wet', 0.335, 0.1, 0.018, { at: [c, 0.065 + i * 0.112, s ? front - 0.03 : z + 0.06], color: 0xd8c4a0 })
    for (let i = 0; i < 4; i++) k.box('wet', 0.082, 0.018, front - z - 0.06, { at: [c - 0.126 + i * 0.084, 0.348, (z + front) / 2 + 0.01], color: 0xd8c4a0 }); for (const s of [-1, 1]) k.box('wet', 0.018, 0.32, front - z - 0.09, { at: [c + s * 0.15, 0.172, (z + front) / 2 + 0.01], shade: 0.5 })
    for (let i = 0; i < 9; i++) k.add('plain', pipe(ringAt(0.105 + jitter(i) * 0.02, jitter(i * 3) * 0.012, jitter(i * 5) * 0.01, 0).map(([x, y, h], j) => [x, h + jitter(i * 7 + j) * 0.004, y] as V3), 0.0095, 6, 34, true), { at: [c, 0.368 + i * 0.0125, mid + 0.04], color: 0xb39a62, shade: 0.7 + noise(i) * 0.35, rough: 0.9 })
  } else {
    const r = new Kit(); lifeRing(r); k.join(r, { at: [0, top + 0.385, mid + 0.06], rot: [-0.06, 0, 0.1] })
    for (const s of [-1, 1]) k.add('wood', box(0.16, 0.05, 0.13, 0.006, 4), { at: [s * 0.15, top + 0.025, mid + 0.06], rot: [0, 0, s * 0.42], color: 0xb09a74 })
  }
  return k
}

// ---------------------------------------------------------------- the signs
const arc = (x: number, y: number, r: number, from: number, to: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = mix(from, to, i / n); return [x + Math.cos(a) * r, y + Math.sin(a) * r] as const })
/** The outline of each sign, anticlockwise, in metres round its middle: a square, a hand, a wave, a ring. */
export function signShape(id: PerkId): { outline: P2[]; holes: P2[][] } {
  const H = Math.PI / 2
  if (id === 'ironbelly') { const s = 0.135, r = 0.022; return { outline: [[1, -1, -H], [1, 1, 0], [-1, 1, H], [-1, -1, 2 * H]].flatMap(([x, y, a]) => arc(x * (s - r), y * (s - r), r, a, a + H, 4)), holes: [] } }
  if (id === 'secondwind') return { outline: arc(0, 0, 0.142, 0, Math.PI * 2, 48).slice(0, -1), holes: [arc(0, 0, 0.05, 0, Math.PI * 2, 28).slice(0, -1).reverse()] }
  if (id === 'sealegs') {
    // Three breakers that lean to the right, over a swell.
    const o: P2[] = []; for (let i = 0; i <= 24; i++) { const x = i / 24; o.push([mix(-0.148, 0.148, x), -0.105 + 0.016 * Math.sin(x * Math.PI * 4)]) }
    for (let c = 2; c >= 0; c--) for (const [x, y] of [[1, 0.055], [0.98, 0.088], [1.1, 0.108], [0.98, 0.128], [0.8, 0.128], [0.6, 0.108], [0.42, 0.075], [0.22, 0.058], [0.06, 0.054]] as P2[]) o.push([-0.148 + Math.min((c + x) / 3, 1.0) * 0.296, y - 0.005])
    return { outline: o, holes: [] }
  }
  // Thumb to the left: the back of a left hand, or a right palm that says stop.
  const o: P2[] = [[-0.072, -0.145], [0.072, -0.145], [0.086, -0.06]]
  for (const [x, y, a, l, r] of [[0.078, 0.01, 0.34, 0.072, 0.0185], [0.036, 0.034, 0.12, 0.092, 0.02], [-0.012, 0.036, -0.06, 0.1, 0.0205], [-0.058, 0.018, -0.24, 0.088, 0.0195]] as const) {
    const u = [Math.sin(a), Math.cos(a)], tip: P2 = [x + u[0] * l * 0.8, y + u[1] * l * 0.8]
    o.push([x + u[1] * r, y - u[0] * r], ...arc(tip[0], tip[1], r, -a, Math.PI - a, 7), [x - u[1] * r, y + u[0] * r])
  }
  const t = 0.95, q: P2 = [-0.128, 0.004]; o.push([-0.082, -0.02], ...arc(q[0], q[1], 0.021, H - t + 0.25, H - t + Math.PI + 0.1, 7), [-0.088, -0.075])
  return { outline: o, holes: [] }
}
/** Metres: the picture on a sign is a square with this side. */
export const SIGN = 0.3
/** A sign of enamelled iron, cut to its shape, with its picture on the front. */
export function sign(id: PerkId, r: Rect): Geo {
  const { outline, holes } = signShape(id), g = plate(outline, 0.004, 0.0012, holes)
  for (let i = 0, j = 0; i < g.p.length; i += 3, j += 2) { g.uv[j] = mix(r.u0, r.u1, g.p[i] / SIGN + 0.5); g.uv[j + 1] = mix(r.v0, r.v1, g.p[i + 1] / SIGN + 0.5) }
  return g
}
