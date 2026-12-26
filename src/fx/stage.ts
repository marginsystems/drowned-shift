// Two short shots of something that stands still: the first door that opens in a run, seen from the floor in front of it, and the best that
// the crane can find, as it comes out of the water. Only in slack water with nobody up and time to spare, at full speed, and rarely, see
// RARE. The camera glides a short way, slow at both ends. With no free place for it everything stays in the eyes.
import * as THREE from 'three'
import type { Ctx, Events, Fx } from '../contract.ts'
import { upright, type Loan } from './loan.ts'
import type { Moments, Rare } from './moments.ts'
import { createWay } from './way.ts'

const RAD = Math.PI / 180
/** Metres, seconds and degrees. In front of a thing: `along` it, `out` from it, and up. All ways are tried, one in each picture, the best first.
 *  Whoever changes one of them measures again: `node tools/flashes.mjs --only door,find`. */
export const STAGE = {
  door: {
    seconds: 2.7, fov: 60,
    /** Real seconds in the eyes first: one sees that it was the own hand that paid. */
    wait: 0.35,
    /** Where it begins, and how far it glides from there: up, towards the door, and to the middle. */
    out: [2.3, 1.9, 1.5, 1.2], along: [1.25, 0.7, 0.2], up: 0.3, rise: 0.22, near: 0.3, middle: 0.35,
    /** What it looks at: the gap over the floor first, then what is behind it. */
    low: 0.45, high: 1.05,
  },
  find: {
    seconds: 2.4, fov: 40,
    /** It begins at this part of the time in which things turn up, just before the last one does. */
    from: 0.83,
    /** The middle of a great find as it hangs, in the space of a crane, see src/stations/crane.ts: to the left as one looks at it, and up. */
    at: { along: 0.78, up: 1.34 },
    /** Round it from the front, and how far away: the first number of each is the best one. It goes `round` so far towards the front, `near` closer, and `rise` up. */
    turns: [52, 66, 38], away: [1.7, 1.45], up: 0.92, rise: 0.12, round: 13, near: 0.18,
  },
  /** So many places of a way are looked at, with so much room round each. */
  places: 6, room: 0.2,
}
const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }

export interface Stage {
  readonly shot: Fx['shot']
  door(e: Events['door:open']): void
  crate(e: Events['crate']): void
  /** In real seconds. pressed: somebody pressed something since the last picture. */
  frame(dt: number, pressed: boolean): void
  /** True once after the picture has jumped to another place. */
  cut(): boolean
  /** Back into the eyes, now. */
  stop(): void
  put(): void
  reset(): void
}
export function createStage(ctx: Ctx, loan: Loan, rare: Rare, moments: Moments): Stage {
  const shot = { kind: 'door', seconds: 0, k: 0 }, way = createWay(ctx), camera = ctx.camera
  const foot = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3(), at = new THREE.Vector3(), next = new THREE.Vector3(), aim = new THREE.Vector3()
  let kind: 'door' | 'find' | null = null, since = 0, wait = 0, tried = 0, found = -1, on = false, jump = false, opened = false, hand = 1
  const count = () => kind === 'door' ? STAGE.door.out.length * STAGE.door.along.length * 2 : STAGE.find.turns.length * STAGE.find.away.length * 2
  /** Where the camera is on way number n when it has gone the part k of it, and what it looks at. Each way is there on both sides, first the one where the player is not. */
  function place(n: number, k: number, p: THREE.Vector3, look: THREE.Vector3) {
    const s = smooth(k), i = n >> 1, left = n % 2 ? -hand : hand
    if (kind === 'door') {
      const D = STAGE.door, a = D.along[i % D.along.length]!
      p.copy(foot).addScaledVector(out, D.out[Math.floor(i / D.along.length)]! - D.near * s).addScaledVector(side, left * (a - Math.min(a, D.middle) * s)); p.y += D.up + D.rise * s
      look.copy(foot); look.y += D.low + (D.high - D.low) * s
    } else {
      const F = STAGE.find, a = (F.turns[i % F.turns.length]! - F.round * s) * RAD * left, far = F.away[Math.floor(i / F.turns.length)]! - F.near * s
      p.copy(foot).addScaledVector(out, Math.cos(a) * far).addScaledVector(side, Math.sin(a) * far); p.y += F.up + F.rise * s
      look.copy(foot); look.y += F.at.up
    }
  }
  const fov = () => upright(STAGE[kind!].fov, camera.aspect)
  function free(n: number) {
    const zone = ctx.world.zoneAt(ctx.player.position)
    for (let i = 0; i <= STAGE.places; i++) {
      place(n, i / STAGE.places, at, aim)
      if (zone === null || ctx.world.zoneAt(at) !== zone || !way.alone(at, aim, fov()) || !way.room(at, STAGE.room) || !way.clear(at, aim, 0.5)) return false
      if (i < STAGE.places) { place(n, (i + 1) / STAGE.places, next, aim); if (!way.clear(at, next)) return false }
    }
    return true
  }
  /** The player may have walked on since the way was found. */
  const alone = (n: number) => { place(n, 0, at, aim); if (!way.alone(at, aim, fov())) return false; place(n, 1, at, aim); return way.alone(at, aim, fov()) }
  const may = (seconds: number) => ctx.settings.cinematic && rare.free && rare.quiet(seconds)
  function begin(what: 'door' | 'find', seconds: number, yaw: number, from: number) {
    kind = what; since = tried = 0; found = -1; wait = from; shot.kind = what; shot.seconds = seconds; shot.k = 0
    out.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  }
  const stage: Stage = {
    get shot() { return on ? shot : null },
    door(e) {
      if (opened) return
      opened = true // the first one, and if that opens in a fight there is none
      const d = ctx.world.doors.find(d => d.id === e.door); if (!d || !may(STAGE.door.wait + STAGE.door.seconds)) return
      begin('door', STAGE.door.seconds, d.yaw, STAGE.door.wait); foot.copy(d.position)
      const p = ctx.player.position; if ((p.x - foot.x) * out.x + (p.z - foot.z) * out.z < 0) out.negate()
      side.set(out.z, 0, -out.x); hand = (p.x - foot.x) * side.x + (p.z - foot.z) * side.z > 0 ? -1 : 1
    },
    crate(e) {
      if (e.stage !== 'roll') { if (e.stage !== 'offer' && !on && kind === 'find') kind = null; return }
      // The best is what no wall sells.
      const c = ctx.world.crates.find(c => c.position.distanceToSquared(e.at) < 1), F = STAGE.find, long = e.seconds ?? 0
      if (!c || !e.weapon || ctx.world.wallWeapons.some(w => w.weapon === e.weapon) || !may(long * F.from + F.seconds)) return
      begin('find', F.seconds, c.yaw, long * F.from); side.set(out.z, 0, -out.x); foot.copy(c.position).addScaledVector(side, F.at.along)
      const p = ctx.player.position; hand = (p.x - foot.x) * side.x + (p.z - foot.z) * side.z > 0 ? -1 : 1
    },
    frame(dt, pressed) {
      if (!kind) return
      if (on) {
        shot.k = Math.min(1, shot.k + dt / shot.seconds)
        if (pressed || shot.k >= 1 || !ctx.settings.cinematic || !rare.alone) { stage.stop(); jump = true }
        return
      }
      since += dt
      if (since < wait - 0.4) return
      if (found < 0 && tried < count()) { if (free(tried)) found = tried; tried++ }
      if (since < wait || (found < 0 && tried < count() && since < wait + 0.25)) return
      if (found < 0 || !may(shot.seconds) || !alone(found) || !moments.claim()) { kind = null; return }
      on = jump = true; rare.take()
    },
    cut() { const was = jump; jump = false; return was },
    stop() { on = false; kind = null },
    put() {
      if (!on || !loan.take()) return
      place(found, shot.k, at, aim); loan.aim(at, aim, fov()); loan.done()
    },
    reset() { stage.stop(); opened = jump = false },
  }
  return stage
}

/** The sea stood behind the door. For `seconds` it runs out over the sill, less and less, and only on the side of whoever opened it. */
export const RUNOFF = { seconds: 2.4 }
export interface Runoff { open(door: string): void; step(dt: number): void; stop(): void }
/** pour: some water at a point that goes that way, k of the full strength. */
export function createRunoff(ctx: Ctx, pour: (at: THREE.Vector3, way: THREE.Vector3, k: number) => void): Runoff {
  const foot = new THREE.Vector3(), out = new THREE.Vector3(), at = new THREE.Vector3(); let since = -1, wide = 0, n = 0
  return {
    open(door) {
      const d = ctx.world.doors.find(d => d.id === door); if (!d) return
      since = n = 0; wide = d.size.w - 0.3; foot.copy(d.position); out.set(-Math.sin(d.yaw), 0, -Math.cos(d.yaw))
      const p = ctx.player.position; if ((p.x - foot.x) * out.x + (p.z - foot.z) * out.z < 0) out.negate()
      foot.addScaledVector(out, 0.12); foot.y += 0.04
    },
    step(dt) {
      if (since < 0) return
      since += dt; const k = 1 - since / RUNOFF.seconds; if (k <= 0) { since = -1; return }
      // Along the whole sill, each time somewhere else: the golden ratio leaves no gaps and no pattern.
      const s = (n++ * 0.618034) % 1 - 0.5; at.copy(foot); at.x += out.z * s * wide; at.z -= out.x * s * wide
      pour(at, out, 0.35 + 0.65 * k)
    },
    stop() { since = -1 },
  }
}
