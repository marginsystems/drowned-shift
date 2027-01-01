import * as THREE from 'three'
import { MAX_BOARDS, type Ctx, type ZombieView } from '../../contract.ts'
import type { Bits } from '../bits.ts'
import { clamp, jitter, mix, noise } from '../build.ts'
import { facing } from '../place.ts'
import { shake } from './loose.ts'
import { At, BOARDS, keep, LAST, letGo, SPLIT, STUMP, type Plank } from './plank.ts'
import { hung, mount, onWall, strained } from './pose.ts'
import { PULL } from './reach.ts'
import type { Window } from './window.ts'

interface Breaking {
  tear(w: Window, k: Plank, dir: THREE.Vector3 | null, left: number): void
  pull(w: Window, z: ZombieView | null, left: number, dt: number): void
}

const f = new THREE.Vector3(),
  r = new THREE.Vector3()

export function createBreaking(ctx: Ctx, bits: Bits): Breaking {
  function lintel(w: Window, n: number) {
    f.set(0, -0.2, 0)
    for (const x of [-0.36, -0.1, 0.16, 0.4]) {
      w.root.localToWorld(r.set(x * w.spot.width, w.top + 0.02, w.planks[0].home.z + 0.02))
      bits.burst('dust', n, r, f, 0.16, w.spot.position.y, 0.07)
      bits.burst('grit', Math.ceil(n / 3), r, f, 0.22, w.spot.position.y, 0.07)
    }
  }

  function burstOpen(w: Window, last: Plank) {
    const floor = w.spot.position.y
    last.left = 0
    last.stub.vel.set(-last.end * 0.5, 0.9, 1.2)
    last.stub.spin.set(5, 2, last.end * 6)
    for (const o of w.planks) if (o !== last && o.apart && o.left > 0) o.left = 0.04 + 0.22 * noise(o.i * 3 + ctx.now)
    w.root.localToWorld(r.copy(last.body.pos))
    r.y += 0.12
    facing(w.spot.yaw, f).multiplyScalar(1.9)
    f.y = 1.1
    bits.burst('splinter', 14, r, f, 1.7, floor, 0.22)
    bits.burst('chip', 10, r, f, 1.5, floor, 0.25)
    bits.burst('drop', 26, r, f, 1.3, floor, 0.24)
    lintel(w, 9)
  }

  function oldestStumpLetsGo(w: Window) {
    for (let i = MAX_BOARDS - 1; i > 0; i--) {
      const o = w.planks[i]
      if (o.apart && o.left > 0) {
        o.left = 0.02
        return
      }
    }
  }

  function spits(w: Window, k: Plank, was: number, left: number) {
    const crumbs = k.strain > SPLIT && Math.floor(k.beat * 5) > Math.floor(was * 5),
      yank = Math.floor(k.beat) > Math.floor(was)
    if (!crumbs && !yank) return
    const floor = w.spot.position.y
    facing(w.spot.yaw, f).multiplyScalar(0.5)
    f.y = 0.2
    w.root.localToWorld(r.set(k.crack, 0, BOARDS.thick).applyQuaternion(k.body.q).add(k.body.pos))
    bits.burst('splinter', 1, r, f, 0.5, floor, 0.07)
    if (!yank) return
    w.rattle = Math.max(w.rattle, 0.35 * k.strain)
    shake(w, k, 0.5 * k.strain, left, ctx.now)
    bits.burst('chip', Math.round(5 * k.strain), r, f, 0.7, floor, 0.07)
    bits.burst('dust', 5, r, f, 0.3, floor, 0.1)
    w.root.localToWorld(
      r
        .set(k.end * k.long * 0.45, 0, BOARDS.thick)
        .applyQuaternion(k.body.q)
        .add(k.body.pos),
    )
    facing(w.spot.yaw, f).multiplyScalar(0.7)
    f.y = 0.3
    bits.burst('splinter', 2 + Math.round(3 * k.strain), r, f, 0.8, floor)

    if (k.brink > 0.5) {
      w.rattle = Math.max(w.rattle, 0.6 * k.strain)
      lintel(w, 3)
      oldestStumpLetsGo(w)
    }
  }

  return {
    tear(w, k, dir, left) {
      const last = !k.i && !left,
        inward = dir && !last ? Math.sign(dir.dot(facing(w.spot.yaw, f)) || 1) : 1,
        s = k.i * 3.3 + ctx.now,
        b = k.body,
        floor = w.spot.position.y
      hung(k, k.gape, k.hang)
      if (k.strain) strained(k)
      else onWall(k)
      k.state = At.Loose
      letGo(b)
      b.inside = inward > 0
      k.auto = false
      k.strain = k.work = k.beat = k.brink = 0

      b.vel.set(
        inward > 0 ? jitter(s) * 0.7 : k.end * 0.5,
        0.7 + noise(s + 1) * 0.9,
        inward > 0 ? 1.7 + noise(s + 2) * 1.3 : 0.2,
      )
      b.spin.set(
        inward * (inward > 0 ? 3 + noise(s + 3) * 4 : 1),
        jitter(s + 4) * (inward > 0 ? 2.4 : 0.5),
        inward > 0 ? jitter(s + 5) * 3.5 : -k.end * (3.6 + noise(s + 3) * 1.4),
      )
      keep(k)
      k.apart = true
      k.droop = 0
      k.left = mix(STUMP.hangs[0], STUMP.hangs[1], noise(s + 6))
      letGo(k.stub)
      k.stubFrom.copy(k.stub.pos)
      k.stubQ.copy(k.stub.q)
      if (last) {
        b.vel.set(jitter(s) * 0.4, LAST.up + noise(s + 1) * 0.5, LAST.in + noise(s + 2) * 0.5)
        b.spin.set(4.5 + noise(s + 3) * 2, jitter(s + 4) * 1.6, -k.end * (1.6 + noise(s + 5) * 1.4))
        burstOpen(w, k)
      }
      w.root.localToWorld(r.set(k.crack, 0, BOARDS.thick).applyQuaternion(mount.q).add(mount.at))
      facing(w.spot.yaw, f).multiplyScalar(1.5)
      f.y = 0.9
      bits.burst('splinter', 9, r, f, 1.4, floor, 0.06)
      bits.burst('chip', 9, r, f, 1.1, floor, 0.07)
      bits.burst('dust', 10, r, f.multiplyScalar(0.35), 0.4, floor, 0.1)
      w.root.localToWorld(
        r
          .set(k.end * k.long * 0.45, 0, 0)
          .applyQuaternion(mount.q)
          .add(mount.at),
      )
      facing(w.spot.yaw, f).multiplyScalar(inward * 1.4)
      f.y = 0.7
      bits.burst('splinter', 6, r, f, 1.2, floor)
      w.rattle = 1
      shake(w, k, 0.75, left, ctx.now)
    },
    pull(w, z, left, dt) {
      if (z) w.pull = PULL[z.gait]
      const pulled = z ? left - 1 : -1
      if (pulled < 0 && !w.strain) return
      w.strain = 0
      for (const k of w.planks) {
        const on = k.i === pulled && k.state === At.On,
          was = k.beat
        if (on) {
          k.work += dt / w.pull.whole
          k.beat += dt / w.pull.every
        }

        k.strain += ((on ? clamp(0.35 + k.work * 0.65) : 0) - k.strain) * (1 - Math.exp(-6 * dt))
        k.brink += ((on && left === 1 ? 1 : 0) - k.brink) * (1 - Math.exp(-6 * dt))
        if (!on && k.strain < 0.004) k.strain = k.work = k.beat = k.brink = 0
        w.strain = Math.max(w.strain, k.strain)
        if (on && k.strain > 0.3) spits(w, k, was, left)
      }
    },
  }
}
