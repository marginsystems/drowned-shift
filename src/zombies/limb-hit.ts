// The stride and reach still play underneath a hit. These springs move
// the struck side and lose their energy over the next half second.
import type { ZombieHit, Zombies } from '../contract.ts'
import { boneAt } from './hits.ts'
import { B, hand, limb, long, mul, rotate, turn, type Body, type Rig } from './motion.ts'
import type { Drowned } from './sim.ts'

type Contact = ZombieHit & { bone?: number; dx?: number | undefined; dy?: number | undefined; dz?: number | undefined }
type Blow = Parameters<Zombies['damage']>[2]
const q = new Float32Array(7)

class Bend {
  value = 0
  speed = 0

  push(strength: number) {
    // Change velocity at the current bend. Even a burst can only drive
    // the joint as far as the remaining travel allows.
    const v = this.speed + 22 * strength
    this.speed = Math.max(-24 * (1 + this.value), Math.min(24 * (1 - this.value), v))
  }

  step(dt: number) {
    if (!this.speed && !this.value) return
    this.speed -= (74 * this.value + 14 * this.speed) * dt
    this.value += this.speed * dt
    if (Math.abs(this.value) < 0.001 && Math.abs(this.speed) < 0.015) this.clear()
  }

  clear() {
    this.speed = this.value = 0
  }
}

class Side {
  knee = new Bend()
  back = new Bend()
  across = new Bend()

  step(dt: number, layer: Float32Array, sign: number, clav: number) {
    this.knee.step(dt)
    this.back.step(dt)
    this.across.step(dt)
    const back = this.back.value,
      across = this.across.value
    if (!back && !across) return
    // Lead with the collarbone and let the elbow flex as the wrist trails.
    const c = clav * 3,
      shrug = Math.abs(back) + Math.abs(across) * 0.5
    layer[c + 1] += sign * back * 0.41
    layer[c + 2] += sign * shrug * 0.14
    layer[c + 6] -= shrug * 0.23
  }

  // Ease into the fold so a straight leg does not snap on the first tick.
  get fold() {
    const k = Math.max(0, this.knee.value)
    return k * k * (2 - k)
  }

  // Apply torque after reaching. An elbow raised to strike needs to
  // swing around a different axis from one hanging by the hip.
  swing(z: Drowned, rig: Rig, body: Body, right: boolean) {
    const arm = right ? B.armR : B.armL,
      back = this.back.value,
      across = this.across.value
    if ((!back && !across) || z.gone[arm]) return
    const p = z.wp,
      w = z.wq,
      a = arm * 3
    const x = p[a + 3] - p[a],
      y = p[a + 4] - p[a + 1],
      f = p[a + 5] - p[a + 2]
    // (shoulder to elbow) cross the shot. A little outward travel
    // lets a straight reach fold when the shot runs along the bone.
    const k = 0.94 / (long(x, y, f) || 1)
    const out = (right ? -1 : 1) * Math.abs(back) * 0.22
    turn((0.21 - y * k) * back, (f * across + x * back) * k, out - y * across * k, q, 0)
    for (let b = arm; b <= arm + 2; b++) {
      mul(q, 0, w, b * 4, w, b * 4)
      if (b === arm) continue
      const j = b * 3
      rotate(q, 0, p[j] - p[a], p[j + 1] - p[a + 1], p[j + 2] - p[a + 2], q, 4)
      p[j] = p[a] + q[4]
      p[j + 1] = p[a + 1] + q[5]
      p[j + 2] = p[a + 2] + q[6]
    }
    hand(rig, body, right, right ? z.curlR : z.curlL, z.size, w, p)
  }

  clear() {
    this.knee.clear()
    this.back.clear()
    this.across.clear()
  }
}

export class LimbHits {
  left = new Side()
  right = new Side()

  hit(z: Drowned, body: Body, h: Contact, amount: number, o: Blow) {
    const a = z.yaw + Math.PI,
      s = Math.sin(a),
      c = Math.cos(a)
    for (let i = 0; i < (o.pellets?.length || 1); i++) {
      const pellet = o.pellets?.[i],
        contact: Contact = pellet?.hit ?? h
      const b = contact.bone ?? boneAt(z, body, contact.point, contact.part)
      const damage = pellet?.damage ?? amount
      if (b < B.clavL || z.gone[b] || damage <= 0) continue
      const strength = Math.min(1.1, 0.48 + damage * 0.007 + o.push * 0.065) / z.size
      if (b >= B.thighL) {
        const side = b < B.thighR ? this.left : this.right
        side.knee.push(strength * (b === B.footL || b === B.footR ? 0.74 : 1))
      } else {
        // The clavicle scores as chest, but its arm goes with it. Use
        // the actual pellet direction in the axes of the body.
        const left = b < B.clavR,
          arm = left ? B.armL : B.armR
        if (z.gone[arm]) continue
        const side = left ? this.left : this.right
        const x = contact.dx ?? o.dir.x,
          y = contact.dy ?? o.dir.y,
          w = contact.dz ?? o.dir.z
        const k = (strength * (b > arm ? 0.45 : 1)) / (long(x, y, w) || 1)
        side.back.push(-(x * s + w * c) * k)
        side.across.push((x * c - w * s) * k)
      }
    }
  }

  step(layer: Float32Array, dt: number) {
    this.left.step(dt, layer, 1, B.clavL)
    this.right.step(dt, layer, -1, B.clavR)
    const roll = this.roll
    // Drop the injured hip. Counterrotate the thighs so the feet still
    // follow their original targets, and let the ribs catch the weight.
    layer[B.pelvis * 3 + 2] += roll
    layer[B.thighL * 3 + 2] -= roll
    layer[B.thighR * 3 + 2] -= roll
    layer[B.spine1 * 3 + 2] -= roll * 0.65
    layer[B.spine1 * 3] += this.drop * 1.65
  }

  get roll() {
    return 0.36 * (this.right.fold - this.left.fold)
  }
  get drop() {
    return 0.12 * Math.max(this.left.fold, this.right.fold)
  }

  // Undo the shift of each hip at the feet. Keep the ball of the struck
  // foot in place as its heel comes up and the knee folds forward.
  feet(z: Drowned, dip: number) {
    const p = z.wp,
      w = z.wq,
      s = Math.sin(-this.roll),
      c = Math.cos(-this.roll)
    for (let k = 0; k < 2; k++) {
      const leg = k ? B.thighR : B.thighL,
        hip = leg * 3,
        f = hip + 6
      const dx = p[hip] - p[0],
        dy = p[hip + 1] - p[1]
      const bend = (k ? this.right : this.left).fold
      const lift = 0.39 * bend,
        sn = Math.sin(lift),
        cs = Math.cos(lift)
      const y = p[f + 4] - p[f + 1],
        forward = p[f + 5] - p[f + 2]
      const heel = y * (1 - cs) + forward * sn,
        back = forward * (1 - cs) - y * sn
      const x = p[f] + dx * (c - 1) - dy * s,
        height = p[f + 1] + dip + dx * s + dy * (c - 1)
      limb(w, p, leg, x, height + heel, p[f + 2] + back, 1, (k ? -1 : 1) * 0.065 * bend, 0, 0.1 + 0.15 * bend, leg + 3)
      p[f + 4] -= heel
      p[f + 5] -= back
      turn(lift, 0, 0, q, 0)
      mul(q, 0, w, (leg + 2) * 4, w, (leg + 2) * 4)
    }
  }

  // Recoil can stall a running clip in its flight phase. Bring the
  // weight down with the buckle without straightening the struck knee.
  // Resolve either toe sinking during the transition out of a climb.
  land(z: Drowned) {
    const p = z.wp,
      weight = Math.min(1, this.drop * 19)
    if (!weight) return
    const toe = 0.01 * z.size,
      heel = 0.055 * z.size
    let gap = Infinity
    for (let k = 0; k < 2; k++) {
      const leg = k ? B.thighR : B.thighL,
        f = (leg + 2) * 3
      const clear = Math.min(p[f + 1] - heel, p[f + 4] - toe)
      if (clear < -0.002) limb(z.wq, p, leg, p[f], p[f + 1] - clear * weight, p[f + 2], 1, 0, 0, 0, leg + 3)
      gap = Math.min(gap, clear)
    }
    if (gap > 0) {
      const down = Math.min(gap, 0.17 * z.size) * weight
      for (let y = 1; y < p.length; y += 3) p[y] -= down
    }
  }

  clear() {
    this.left.clear()
    this.right.clear()
  }
}
