// The feet have to catch the weight that the shot sets in motion. The world
// moves the capsule, the animation moves the skeleton relative to it.
import type { Zombies, ZombieHit } from '../contract.ts'
import { B } from './motion.ts'
import type { Drowned } from './sim.ts'

type Round = ZombieHit & { dx?: number | undefined; dy?: number | undefined; dz?: number | undefined }
type Shot = Parameters<Zombies['damage']>[2]
const clamp = (x: number, extent: number) => Math.max(-extent, Math.min(extent, x))

export class Impact {
  // Metres still to travel and the remaining time under constant braking.
  private x = 0
  private z = 0
  private left = 0
  private duration = 0
  private brace = 0
  // Velocity for this tick, shared by the crowd solver and world movement.
  vx = 0
  vz = 0
  drive = 1
  stagger = false

  hit(body: Drowned, h: Round, shot: Shot) {
    const chest = B.spine3 * 3,
      wp = body.wp
    let mx = 0,
      mz = 0,
      spin = 0,
      total = 0
    // Average the momentum of the pellets that reached this particular
    // target. The gun has already reduced push for a partial shell.
    const pellets = shot.pellets
    for (let i = 0; i < (pellets?.length || 1); i++) {
      const pellet = pellets?.[i],
        hit: Round = pellet?.hit ?? h
      const dx = hit.dx ?? shot.dir.x,
        dy = hit.dy ?? shot.dir.y,
        dz = hit.dz ?? shot.dir.z
      const weight = pellet?.damage ?? 1,
        scale = weight / (Math.hypot(dx, dy, dz) || 1)
      const reach = hit.part === 'arm' ? 0.66 : hit.part === 'leg' ? 0.52 : 1
      mx += dx * scale * reach
      mz += dz * scale * reach
      total += weight
      // Y component of (contact - chest) cross impulse, in world axes.
      spin += ((hit.point.z - wp[chest + 2]) * dx - (hit.point.x - wp[chest]) * dz) * scale * reach
    }
    if (total <= 0 || shot.push <= 0) return
    mx /= total
    mz /= total
    const force = Math.min(8.5, shot.push) / body.size,
      flat = Math.hypot(mx, mz)
    if (flat < 0.01) return
    // The first blow takes the full stride. Under automatic fire the next
    // steps are shorter as the feet brace, but the shoulders still react.
    const fresh = 1 - this.brace,
      distance = (0.024 + 0.084 * force) * (0.18 + 0.82 * fresh)
    this.brace = Math.min(1, this.brace + 0.66)
    this.x += mx * distance
    this.z += mz * distance
    const limit = Math.min(1, 0.82 / Math.hypot(this.x, this.z))
    this.x *= limit
    this.z *= limit
    this.duration = this.left = Math.max(this.left, 0.15 + 0.032 * force)
    this.drive = 0.78 * (1 - fresh)
    const turn = clamp(spin / total / 0.16, 1) * Math.min(10, 4 + force) * (0.65 + 0.35 * fresh)
    const v = body.fling
    v[B.spine1 * 3 + 1] += turn * 0.28
    v[B.spine2 * 3 + 1] += turn * 0.46
    v[B.spine3 * 3 + 1] += turn * 0.26
    v[B.neck * 3 + 1] -= turn * 0.35
    body.dipping += Math.min(1.25, 0.22 + force * 0.15) * fresh * flat
    // Free the trailing foot to take a catching step. Never lift the
    // second foot mid-step or restart the same step on each pellet.
    if (fresh > 0.6 && !body.step[0] && !body.step[1]) {
      const l = B.footL * 3,
        r = B.footR * 3
      const k = (wp[l] - wp[r]) * mx + (wp[l + 2] - wp[r + 2]) * mz < 0 ? 0 : 1
      const p = k ? r : l
      body.plant[k * 3] = wp[p]
      body.plant[k * 3 + 1] = wp[p + 2]
      body.step[k] = 1
    }
  }

  step(dt: number) {
    this.brace = Math.max(0, this.brace - dt * 1.9)
    if (this.left <= 0) {
      this.vx = this.vz = 0
      this.drive = 1
      return
    }
    const next = Math.max(0, this.left - dt),
      fraction = 1 - (next / this.left) ** 2
    this.vx = (this.x * fraction) / dt
    this.vz = (this.z * fraction) / dt
    this.x *= 1 - fraction
    this.z *= 1 - fraction
    this.left = next
    // Ease back into the stride instead of replaying its first frame.
    const u = Math.max(0, 1 - (2 * next) / this.duration)
    this.drive = Math.max(this.drive, u * u * (3 - 2 * u))
  }

  stop() {
    this.vx = this.vz = this.x = this.z = this.left = this.brace = 0
    this.drive = 1
    this.stagger = false
  }
}
