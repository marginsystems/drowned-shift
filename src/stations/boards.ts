// The planks on the windows. rules.boards says how many hang there; this file only decides how they come and go.
// All planks of one window are one mesh that the processor bends, so that a plank can bulge, crack and tumble.
import * as THREE from 'three'
import { MAX_BOARDS, type Ctx, type WindowId, type WindowSpot } from '../contract.ts'
import type { Bits } from './bits.ts'
import { clamp, jitter, lathe, mix, noise, plankU, smooth } from './build.ts'
import { KIND, type Look } from './materials.ts'
import { along, anchor, facing, show, wallAt, type Station } from './place.ts'

/** Tuned by eye. Seconds, metres. */
export const BOARDS = { rings: 9, thick: 0.024, lap: [0.2, 0.42], auto: 0.42, stagger: 0.08, blows: [0.52, 0.72, 0.92], raise: 0.4 }
/** From which height the next one goes: the drowned open the middle first, and the lowest plank is the last to go. */
const SLOT = [0, 5, 1, 4, 2, 3]
// Old fish boxes: most are bare wood, some still carry the colour of the boat they came from.
const TINT = [0xffffff, 0xc3d2cf, 0xece4d2, 0xf6f4ee, 0xd2c0b0, 0xb8c6cc]

/** Seconds from one pull at a plank to the next. */
const PULL = 0.62
const enum At { Off, On, Hands, Loose }
interface Plank {
  state: At; i: number; long: number; high: number
  home: THREE.Vector3; homeQ: THREE.Quaternion
  pos: THREE.Vector3; q: THREE.Quaternion; from: THREE.Vector3; fromQ: THREE.Quaternion; vel: THREE.Vector3; spin: THREE.Vector3
  p: number; auto: boolean; wait: number; settle: number; bend: number; buckle: number; at: number; still: boolean; inside: boolean
  start: number; count: number
  /** How hard it is pulled at, 0 to 1, and for how long: every plank has its own, so that none takes over what was done to another. */
  strain: number; since: number
}
export interface Boards extends Station {
  /** Planks that hang on a window now, or are on their way up to it. */
  nailed(id: WindowId): number
  /** For the hands: where the next blow of the hammer lands, and where the other hand holds the plank. Null when nobody nails. */
  work: { point: THREE.Vector3; hold: THREE.Vector3; normal: THREE.Vector3; p: number } | null
}

const v = new THREE.Vector3(), n = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), f = new THREE.Vector3(), r = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)

/** One plank along x, its front to +z, with chamfered edges, broken ends and four nails. */
function plankShape(long: number, high: number, k: number, out: { p: number[]; n: number[]; uv: number[]; c: number[]; k: number[]; i: number[] }) {
  const { rings, thick } = BOARDS, base = out.p.length / 3, h = high / 2, t = thick / 2, e = 0.004, [u0, u1] = plankU(k * 4 + 1), shift = noise(k + 3)
  const ring: [number, number, number, number, number][] = [ // y, z, ny, nz, u
    [-h + e, t, 0, 1, 0], [h - e, t, 0, 1, 1], [h, t - e, 1, 0, 1], [h, -t + e, 1, 0, 0.92], [h - e, -t, 0, -1, 1], [-h + e, -t, 0, -1, 0], [-h, -t + e, -1, 0, 0.08], [-h, t - e, -1, 0, 0]]
  const tint = new THREE.Color(TINT[k % TINT.length]).multiplyScalar(0.82 + noise(k * 3 + 1) * 0.3)
  const rag = (side: number, y: number) => side * (noise(k * 13 + side * 3 + Math.round(y * 60)) - 0.5) * (k % 3 === 0 ? 0.09 : 0.02)
  for (let s = 0; s < rings; s++) {
    const x = (s / (rings - 1) - 0.5) * long, end = s === 0 ? -1 : s === rings - 1 ? 1 : 0
    ring.forEach(([y, z, ny, nz, u], j) => {
      const px = x + (end ? rag(end, y) : 0), wave = Math.sin(x * 5 + k) * 0.003
      out.p.push(px, y + wave, z); out.n.push(0, ny, nz); out.uv.push(mix(u0, u1, u), px / 2 + shift); out.c.push(tint.r, tint.g, tint.b, 1); out.k.push(KIND.wood)
      if (s) { const a = base + (s - 1) * 8 + j, b = base + (s - 1) * 8 + (j + 1) % 8; out.i.push(a, a + 8, b, b, a + 8, b + 8) }
    })
  }
  for (const side of [-1, 1]) {
    const cap = out.p.length / 3, src = base + (side < 0 ? 0 : (rings - 1) * 8)
    for (let j = 0; j < 8; j++) {
      out.p.push(out.p[(src + j) * 3], out.p[(src + j) * 3 + 1], out.p[(src + j) * 3 + 2]); out.n.push(side, 0, 0)
      out.uv.push(mix(u0, u1, ring[j][4]), shift + ring[j][1] * 2); out.c.push(tint.r * 0.75, tint.g * 0.7, tint.b * 0.6, 1); out.k.push(KIND.wood)
      if (j > 1) out.i.push(cap, side < 0 ? cap + j - 1 : cap + j, side < 0 ? cap + j : cap + j - 1)
    }
  }
  const nail = lathe([[0.0085, 0], [0.0085, 0.002], [0.005, 0.0045], [0, 0.005]], 6)
  for (const [sx, sy] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const at = out.p.length / 3, x = sx * (long / 2 - 0.055 - noise(k * 7 + sx + sy * 2) * 0.03), y = sy * h * (0.35 + noise(k + sx * sy) * 0.25)
    for (let j = 0; j < nail.p.length; j += 3) { out.p.push(x + nail.p[j], y + nail.p[j + 2], t + nail.p[j + 1]); out.n.push(nail.n[j], nail.n[j + 2], nail.n[j + 1]); out.uv.push(k * 0.1 + nail.uv[j / 3 * 2], nail.uv[j / 3 * 2 + 1]); out.c.push(0.8, 0.8, 0.8, 1); out.k.push(KIND.steel) }
    for (let j = 0; j < nail.i.length; j += 3) out.i.push(at + nail.i[j], at + nail.i[j + 2], at + nail.i[j + 1])
  }
}

class Window {
  readonly root: THREE.Group
  readonly mesh: THREE.Mesh
  readonly planks: Plank[] = []
  /** The most that any of its planks is pulled at. */
  strain = 0; rattle = 0; dirty = true
  readonly near: THREE.Vector3
  private readonly rest: Float32Array; private readonly restN: Float32Array
  private readonly pos: THREE.BufferAttribute; private readonly nor: THREE.BufferAttribute
  constructor(ctx: Ctx, look: Look, material: THREE.Material, readonly spot: WindowSpot, index: number) {
    this.root = anchor(spot, `boards:${spot.id}`)
    const side = spot.width / 2 + 0.12, wall = Math.max(wallAt(ctx.world, spot, side, spot.sill + 0.5), wallAt(ctx.world, spot, -side, spot.sill + 0.5))
    // The contract gives the sill. The top is where a ray up through the opening meets the lintel.
    const up = ctx.world.ray(v.copy(spot.position).setY(spot.position.y + spot.sill + 0.2), UP, 2.4), top = spot.sill + (up ? 0.2 + up.distance : 1.25)
    this.near = spot.position.clone().addScaledVector(facing(spot.yaw, f), wall)
    const out = { p: [] as number[], n: [] as number[], uv: [] as number[], c: [] as number[], k: [] as number[], i: [] as number[] }, pitch = (top - spot.sill) / MAX_BOARDS
    for (let i = 0; i < MAX_BOARDS; i++) {
      const k = index * 6 + i, long = spot.width + mix(BOARDS.lap[0], BOARDS.lap[1], noise(k * 1.3 + 5)), high = clamp(pitch * (0.72 + noise(k * 2.1) * 0.2), 0.09, 0.24), start = out.p.length / 3
      plankShape(long, high, k, out)
      const over = i > 3 ? 1 : 0
      const home = new THREE.Vector3(jitter(k + 0.5) * 0.05, spot.sill + pitch * (SLOT[i] + 0.5) + jitter(k * 1.9) * pitch * 0.1, wall + BOARDS.thick * (0.5 + over) + over * 0.003)
      const homeQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), jitter(k * 3.7 + 1) * (over ? 0.13 : 0.055))
      this.planks.push({ strain: 0, since: 0, state: At.On, i, long, high, home, homeQ, pos: home.clone(), q: homeQ.clone(), from: new THREE.Vector3(), fromQ: new THREE.Quaternion(), vel: new THREE.Vector3(), spin: new THREE.Vector3(), p: 1, auto: false, wait: 0, settle: 0, bend: 0, buckle: 0, at: jitter(k * 5.3) * 0.45, still: true, inside: false, start, count: out.p.length / 3 - start })
    }
    this.rest = new Float32Array(out.p); this.restN = new Float32Array(out.n)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', (this.pos = new THREE.BufferAttribute(new Float32Array(out.p), 3).setUsage(THREE.DynamicDrawUsage)))
    g.setAttribute('normal', (this.nor = new THREE.BufferAttribute(new Float32Array(out.n), 3).setUsage(THREE.DynamicDrawUsage)))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 4)); g.setAttribute('kind', new THREE.Float32BufferAttribute(out.k, 1)); g.setIndex(out.i)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, spot.sill * 0.6, 0.4), 3)
    this.mesh = new THREE.Mesh(g, material); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.name = this.root.name
    this.root.add(this.mesh); show(look, this.root); this.write()
  }
  get count() { let c = 0; for (const p of this.planks) if (p.state === At.On || (p.state === At.Hands && p.auto)) c++; return c }
  /** Puts the vertices of every plank where the plank is, bent by its own bend. */
  write() {
    const P = this.pos.array as Float32Array, N = this.nor.array as Float32Array, R = this.rest, RN = this.restN
    for (const k of this.planks) {
      const half = k.long / 2, off = k.state === At.Off
      for (let i = k.start * 3, e = i + k.count * 3; i < e; i += 3) {
        if (off) { P[i] = P[i + 1] = P[i + 2] = 0; continue }
        // A bow, or a kink at the place where it is about to break.
        const x = R[i] / half, left = x < k.at, sag = k.bend * mix(1 - x * x, left ? (x + 1) / (k.at + 1) : (1 - x) / (1 - k.at), k.buckle), slope = k.bend * mix(-2 * x, left ? 1 / (k.at + 1) : -1 / (1 - k.at), k.buckle) / half
        v.set(R[i], R[i + 1], R[i + 2] + sag).applyQuaternion(k.q); P[i] = v.x + k.pos.x; P[i + 1] = v.y + k.pos.y; P[i + 2] = v.z + k.pos.z
        n.set(RN[i] - RN[i + 2] * slope, RN[i + 1], RN[i + 2]).applyQuaternion(k.q).normalize(); N[i] = n.x; N[i + 1] = n.y; N[i + 2] = n.z
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true; this.dirty = false
  }
}

/** The end of a plank that comes loose first, 1 or -1. */
const loose = (k: Plank) => k.at > 0 ? 1 : -1

export function createBoards(ctx: Ctx, look: Look, bits: Bits): Boards {
  const windows = new Map<WindowId, Window>(), material = look.own('boards'); let index = 0
  for (const s of ctx.world.windows) if (!s.open) windows.set(s.id, new Window(ctx, look, material, s, index++))
  const work: NonNullable<Boards['work']> = { point: new THREE.Vector3(), hold: new THREE.Vector3(), normal: new THREE.Vector3(), p: 0 }
  const hint = new Map<WindowId, THREE.Vector3>()
  let holding: Plank | null = null, holdAt: Window | null = null
  const want = (w: Window) => clamp(ctx.rules.boards.get(w.spot.id) ?? MAX_BOARDS, 0, MAX_BOARDS)

  function rest(k: Plank) { k.state = At.On; k.pos.copy(k.home); k.q.copy(k.homeQ); k.bend = k.buckle = k.strain = k.since = 0; k.p = 1; k.still = true; k.auto = false }
  /** Off the wall with a crack. dir is where it is pulled, in the world. */
  function tear(w: Window, k: Plank, dir: THREE.Vector3 | null) {
    const inward = dir ? Math.sign(dir.dot(facing(w.spot.yaw, f)) || 1) : 1, s = k.i * 3.3 + ctx.now
    k.state = At.Loose; k.inside = inward > 0; k.still = false; k.settle = 0; k.auto = false; k.strain = k.since = 0
    k.vel.set(jitter(s) * 0.7, 0.7 + noise(s + 1) * 0.9, inward * (1.7 + noise(s + 2) * 1.3)); k.spin.set(inward * (3 + noise(s + 3) * 4), jitter(s + 4) * 2.4, jitter(s + 5) * 3.5)
    if (holding === k) holding = null
    w.root.localToWorld(v.copy(k.pos)); facing(w.spot.yaw, f).multiplyScalar(inward * 1.6); f.y = 0.8
    for (const side of [-1, 1]) { r.copy(v).addScaledVector(along(w.spot.yaw, n), side * k.long * 0.45); bits.burst('splinter', 7, r, f, 1.2, w.spot.position.y) }
    w.rattle = 1
  }
  /** Into the hands: from the floor if it lies there, else from beside the player. */
  function lift(w: Window, k: Plank, auto: boolean, wait: number) {
    if (k.state === At.Loose && k.inside && k.settle > 0) { k.from.copy(k.pos); k.fromQ.copy(k.q) } else {
      v.copy(ctx.player.position); w.root.worldToLocal(v)
      if (auto || v.distanceTo(k.home) > 4 || v.z < 0.3) v.set(k.home.x + jitter(k.i) * 0.5, k.home.y - 0.7, k.home.z + 1)
      else v.set(v.x + 0.35, v.y + 0.75, Math.max(v.z - 0.35, 0.35))
      k.from.copy(v); k.fromQ.setFromAxisAngle(n.set(0.3, 0.4, 1).normalize(), 1.1)
    }
    k.state = At.Hands; k.p = 0; k.auto = auto; k.wait = wait; k.bend = k.buckle = 0; k.still = false
  }
  /** p from 0 in the hands to 1 driven home. */
  function pose(k: Plank) {
    const up = smooth(k.p / BOARDS.raise), stand = BOARDS.blows.reduce((s, b) => s - (k.p >= b ? 0.012 : 0), 0.036)
    k.pos.lerpVectors(k.from, k.home, up); k.pos.y += Math.sin(up * Math.PI) * 0.12; k.pos.z += stand * up + Math.sin(up * Math.PI) * 0.1
    k.q.slerpQuaternions(k.fromQ, k.homeQ, up)
  }
  /** The next plank to go. One end holds; with every pull the other one comes further off the wall and higher or lower, and the wood kinks. */
  function strained(k: Plank) {
    const a = k.strain * k.strain, x = (k.since / PULL) % 1, jerk = x < 0.18 ? smooth(x / 0.18) : Math.pow(1 - smooth((x - 0.18) / 0.82), 1.6), end = loose(k), half = k.long / 2
    const swing = a * (0.04 + 0.13 * jerk), tilt = a * (0.055 + 0.05 * jerk) * (jitter(k.i * 2.7 + k.long) > 0 ? 1 : -1)
    k.bend = a * (0.018 + 0.05 * jerk); k.buckle = smooth(k.strain, 0.55, 0.95)
    // Turned about the nails of the end that holds.
    k.q.setFromAxisAngle(v.set(0, 1, 0), -end * swing).multiply(q1.setFromAxisAngle(v.set(0, 0, 1), tilt)).multiply(k.homeQ).multiply(q1.setFromAxisAngle(v.set(1, 0, 0), a * jerk * 0.22))
    k.pos.set(-end * half, 0, 0).applyQuaternion(k.homeQ).add(k.home).sub(v.set(-end * half, 0, 0).applyQuaternion(k.q))
  }
  function fly(w: Window, k: Plank, dt: number) {
    k.vel.y -= 9.8 * dt; k.pos.addScaledVector(k.vel, dt); k.bend *= Math.exp(-5 * dt)
    const spin = k.spin.length(); if (spin > 1e-4) k.q.premultiply(q1.setFromAxisAngle(v.copy(k.spin).divideScalar(spin), spin * dt))
    // How far the plank reaches below its middle, the way it lies now.
    const low = Math.abs(v.set(k.long / 2, 0, 0).applyQuaternion(k.q).y) + Math.abs(v.set(0, k.high / 2, 0).applyQuaternion(k.q).y) + BOARDS.thick / 2
    if (!k.inside) { if (k.pos.y < -2) k.state = At.Off; return }
    if (k.pos.z < k.home.z) { k.pos.z = k.home.z; k.vel.z = Math.abs(k.vel.z) * 0.3 }
    if (k.pos.y < low) {
      k.pos.y = low; if (k.vel.y < -0.5) k.vel.y *= -0.28; else k.vel.y = 0
      k.vel.x *= 0.72; k.vel.z *= 0.72; k.spin.multiplyScalar(0.6)
    }
    if (k.pos.y <= low + 0.01 || k.settle > 0) {
      // Lies down on the face that is nearest to the floor.
      n.set(0, 0, 1).applyQuaternion(k.q); q2.setFromUnitVectors(n, UP.clone().multiplyScalar(n.y < 0 ? -1 : 1)).multiply(k.q)
      const a = 1 - Math.exp(-9 * dt); k.q.slerp(q2, a); k.settle += dt
      if (k.settle > 1.4) { k.still = true; k.pos.y = BOARDS.thick / 2 + 0.002 + k.i * 0.002; k.q.copy(q2) }
    }
  }
  const boarding = (w: Window) => { const p = ctx.rules.prompt; return !!p && p.kind === 'board' && ctx.rules.progress > 0 && nearest(p.id) === w }
  function nearest(id: string): Window | null {
    const same = windows.get(id); if (same) return same
    let best: Window | null = null, far = 3.5
    for (const w of windows.values()) { if (id.endsWith(w.spot.id)) return w; const d = w.near.distanceTo(ctx.player.position); if (d < far) { far = d; best = w } }
    return best
  }
  const off = [
    ctx.bus.on('board:break', e => { const w = windows.get(e.window); if (w) { let d = hint.get(e.window); if (!d) hint.set(e.window, (d = new THREE.Vector3())); d.copy(e.dir) } }),
  ]
  void off
  return {
    get work() { return holding ? work : null },
    nailed: id => windows.get(id)?.count ?? 0,
    reset() {
      holding = holdAt = null; hint.clear()
      for (const w of windows.values()) { const c = want(w); for (const k of w.planks) { rest(k); if (k.i >= c) k.state = At.Off } w.strain = w.rattle = 0; w.write() }
    },
    step(dt) {
      for (const w of windows.values()) {
        const c = want(w), dir = hint.get(w.spot.id) ?? null; let queue = 0
        // The numbers of rules are the truth. A plank that should not hang is torn off, one that should is brought.
        for (const k of w.planks) {
          if (k.i >= c && k.state === At.On) tear(w, k, dir)
          else if (k.i >= c && k.state === At.Hands && k.auto) { k.state = At.Loose; k.inside = true; k.vel.set(0, 0, 0.6); k.spin.set(1, 0, 1); k.settle = 0 }
          else if (k.i < c && k.state === At.Hands && !k.auto) { k.p = Math.max(k.p, BOARDS.blows[2]); k.auto = true; if (holding === k) holding = null }
          else if (k.i < c && (k.state === At.Off || k.state === At.Loose)) lift(w, k, true, queue++ * BOARDS.stagger)
        }
        hint.delete(w.spot.id)
        // What the player holds up now is the next one.
        const next = c < MAX_BOARDS && boarding(w) ? w.planks[c] : null
        // Any other plank still in the hands is let go: the player may turn from one window to the next without a pause.
        for (const k of w.planks) if (k.state === At.Hands && !k.auto && k !== next) {
          if (holding === k) holding = null
          k.state = k.p > 0.12 ? At.Loose : At.Off; k.inside = true; k.still = false; k.settle = 0; k.vel.set(0, 0.2, 0.7); k.spin.set(0.8, 0.3, 1.2); w.dirty = true
        }
        if (next && (next.state !== At.Hands || next.auto)) lift(w, next, false, 0)
        if (next) { holding = next; holdAt = w; const was = next.p; next.p = Math.min(ctx.rules.progress, 0.999); for (const b of BOARDS.blows) if (was < b && next.p >= b) w.rattle = 0.7 }
        for (const k of w.planks) if (k.state === At.Hands && k.auto) { if (k.wait > 0) k.wait -= dt; else { const was = k.p; k.p += dt / BOARDS.auto; if (was < BOARDS.blows[2] && k.p >= BOARDS.blows[2]) w.rattle = 0.8; if (k.p >= 1) rest(k) } w.dirty = true }
        // Somebody at the window: the next plank to go bulges more and more until it cracks.
        let hands = 0
        for (const z of ctx.zombies.list) if (z.state === 'window' && (z.position.distanceToSquared(w.spot.outside) < 2.6 || z.position.distanceToSquared(w.spot.position) < 2.6)) hands++
        const held = hands > 0 ? c - 1 : -1
        if (held >= 0 || w.strain) {
          w.strain = 0
          for (const k of w.planks) {
            const on = k.i === held && k.state === At.On; if (on) k.since += dt
            // Let go in the middle of a pull, it sinks back from where it is. Only then does the next pull start from the beginning.
            k.strain += ((on ? clamp(0.35 + k.since * 0.35) : 0) - k.strain) * (1 - Math.exp(-6 * dt)); if (!on && k.strain < 0.004) k.strain = k.since = 0
            w.strain = Math.max(w.strain, k.strain)
            // Every pull shakes the window, and the end that comes loose spits splinters.
            if (!on || k.strain <= 0.3 || Math.floor(k.since / PULL) === Math.floor((k.since - dt) / PULL)) continue
            w.rattle = Math.max(w.rattle, 0.35 * k.strain)
            v.set(loose(k) * k.long * 0.45, 0, BOARDS.thick).applyQuaternion(k.q).add(k.pos); w.root.localToWorld(r.copy(v)); facing(w.spot.yaw, f).multiplyScalar(0.7); f.y = 0.3; bits.burst('splinter', 2 + Math.round(3 * k.strain), r, f, 0.8, w.spot.position.y)
          }
        }
        w.rattle *= Math.exp(-7 * dt); if (w.rattle < 0.01) w.rattle = 0
      }
    },
    frame(t, dt) {
      for (const w of windows.values()) {
        let move = w.dirty || w.strain > 0 || w.rattle > 0
        for (const k of w.planks) {
          if (k.state === At.Loose && !k.still) { fly(w, k, dt); move = true }
          else if (k.state === At.Hands) { pose(k); move = true }
          else if (k.state === At.On) {
            if (k.strain) { strained(k); move = true; continue }
            const bend = w.strain * 0.004 * Math.sin(t * 11 + k.i * 2) + w.rattle * 0.007 * Math.sin(t * 95 + k.i * 2)
            if (k.buckle || Math.abs(bend - k.bend) > 1e-5) { k.bend = bend; k.buckle = 0; move = true }
            k.pos.copy(k.home); k.q.copy(k.homeQ)
          }
        }
        if (move) w.write()
      }
      if (holding && holdAt) {
        // The hammer is in the right hand, so its nails are the ones at the right end.
        const k = holding, first = k.p < BOARDS.blows[0]
        work.p = k.p; v.set(k.long / 2 - 0.07, (first ? -0.22 : 0.22) * k.high, BOARDS.thick / 2 + 0.006).applyQuaternion(k.q).add(k.pos)
        holdAt.root.localToWorld(work.point.copy(v)); v.set(-k.long * 0.16, -0.02, BOARDS.thick / 2 + 0.002).applyQuaternion(k.q).add(k.pos); holdAt.root.localToWorld(work.hold.copy(v)); facing(holdAt.spot.yaw, work.normal)
      }
    },
  }
}
