import * as THREE from 'three'
import { STEP } from '../../contract.ts'
import { B } from '../bones.ts'
import type { Crowd } from '../crowd.ts'
import { smooth } from '../ease.ts'
import { limb, type Body, type Rig } from '../motion.ts'
import { rouse } from '../scare.ts'
import { long } from '../turns.ts'
import { WRONGS } from '../wrong.ts'
import type { SimCtx } from './context.ts'
import { bites, Mode, type Drowned } from './drowned.ts'

interface Reaching {
  hold: (z: Drowned, s: number, co: number, dt: number) => void
  showBroken: (z: Drowned) => void
  grope: (z: Drowned, s: number, co: number, dt: number) => void
  grab: (z: Drowned, dt: number) => void
  keepApart: (z: Drowned, dt: number) => void
  weigh: (z: Drowned, s: number, co: number, dt: number) => void
}

const For = { Sill: 0, Broken: 1, Grope: 2 } as const
type For = (typeof For)[keyof typeof For]

const V = new THREE.Vector3()

export function createReaching(ctx: SimCtx, rig: Rig, crowd: Crowd): Reaching {
  function reach(z: Drowned, what: For, arm: number, x: number, y: number, w: number, weight: number) {
    if (z.gone[arm + 2]) return
    const right = arm === B.armR,
      side = right ? -1 : 1,
      one = what * 2 + (right ? 1 : 0),
      at = one * 6,
      sh = arm * 3
    const room = smooth((long(x - z.wp[sh], y - z.wp[sh + 1], w - z.wp[sh + 2]) - 0.12) / 0.3)
    if (ctx.now - z.bent[one] > STEP * 1.5) {
      z.elbows.fill(0, at, at + 6)
      z.free[one] = room
    }
    z.bent[one] = ctx.now
    z.free[one] += Math.max(-8 * STEP, Math.min(8 * STEP, room - z.free[one]))
    weight *= z.free[one]
    limb(z.wq, z.wp, arm, x, y, w, weight, side * 0.12 * weight, -0.16 * weight, -0.05 * weight, arm + 2, z.elbows, at)
    fingersOf(z, rig.bodies[z.body], right)
  }

  function fingersOf(z: Drowned, body: Body, right: boolean) {
    const from = right ? B.indexR : B.indexL,
      wq = z.wq,
      wp = z.wp
    for (let i = from; i < from + 10; i++) {
      const p = rig.parent[i],
        v = i * 3,
        o = p * 3,
        q = p * 4,
        x = body.off[v] * z.size,
        y = body.off[v + 1] * z.size,
        w = body.off[v + 2] * z.size,
        a = wq[q],
        b = wq[q + 1],
        c = wq[q + 2],
        d = wq[q + 3],
        tx = 2 * (b * w - c * y),
        ty = 2 * (c * x - a * w),
        tz = 2 * (a * y - b * x)
      wp[v] = wp[o] + x + d * tx + b * tz - c * ty
      wp[v + 1] = wp[o + 1] + y + d * ty + c * tx - a * tz
      wp[v + 2] = wp[o + 2] + w + d * tz + a * ty - b * tx
    }
  }

  function fingersOfBoth(z: Drowned, which: number) {
    if (which & 1) fingersOf(z, rig.bodies[z.body], false)
    if (which & 2) fingersOf(z, rig.bodies[z.body], true)
  }

  function hold(z: Drowned, s: number, co: number, dt: number) {
    const on = z.grip > 0.01 ? Math.min(1, dt * 22) : 1,
      py = z.position.y + z.lift
    z.gripX += (z.handX - z.gripX) * on
    z.gripY += (z.handY - z.gripY) * on
    z.gripZ += (z.handZ - z.gripZ) * on
    z.grip += Math.max(-10 * dt, Math.min(10 * dt, (z.clasp.busy ? 0 : z.hands) - z.grip))
    if (z.grip <= 0.01) return
    for (let k = 0; k < 2; k++) {
      const side = (k ? -1 : 1) * 0.19,
        wx = z.gripX - z.position.x,
        wz = z.gripZ - z.position.z,
        bx = wx * co - wz * s + side * 0.75,
        bz = wx * s + wz * co
      reach(z, For.Sill, k ? B.armR : B.armL, bx, z.gripY - py + (k ? 0.03 : -0.02), bz, z.grip)
    }
  }

  function showBroken(z: Drowned) {
    if (z.shows <= 0.02) return
    const wp = z.wp
    for (const r of WRONGS[z.wrong].arms) {
      const right = (r.arm === 1) === z.mirror,
        arm = right ? B.armR : B.armL,
        side = right ? -1 : 1,
        t = ctx.now * 1.3 + z.seed * 80 + r.arm * 2,
        tall = 1.75 * z.size,
        x = wp[arm * 3] * 0.7 + side * r.out * tall + 0.05 * Math.sin(t),
        y = wp[1] + (r.high - 0.53) * tall + 0.05 * Math.sin(t * 1.4),
        w = wp[B.spine3 * 3 + 2] + r.far * tall + 0.04 * Math.sin(t * 0.8)
      reach(z, For.Broken, arm, x, y, w, z.shows * 0.92)
    }
  }

  function grope(z: Drowned, s: number, co: number, dt: number) {
    if (z.mode !== Mode.Pull && z.mode !== Mode.Attack) z.grope = Math.max(0, z.grope - dt * 3.2)
    if (z.grope <= 0.01 || bites(z)) return
    const wx = z.gropeX - z.position.x,
      wz = z.gropeZ - z.position.z,
      y = z.gropeY - (z.position.y + z.lift)
    reach(z, For.Grope, z.palm ? B.armR : B.armL, wx * co - wz * s, y, wx * s + wz * co, smooth(z.grope))
  }

  function grab(z: Drowned, dt: number) {
    if (z.feign !== 2 && z.grabs > 0) z.grabs = Math.max(0, z.grabs - dt * 6)
    if (z.grabs <= 0) return
    if (z.alive) {
      const e = ctx.player.eye(V)
      rouse(z.wq, z.wp, e.x, e.y, e.z, z.grabs)
    }
    const a = z.palm ? B.armR : B.armL
    limb(z.wq, z.wp, a, z.gropeX, z.gropeY, z.gropeZ, z.grabs, 0, 0.1 * z.grabs, 0, a + 2)
    fingersOf(z, rig.bodies[z.body], z.palm)
  }

  function keepApart(z: Drowned, dt: number) {
    if (z.fall.on || !z.alive || z.mode < Mode.Chase || z.grabs > 0 || z.perched) return
    fingersOfBoth(z, crowd.arms(z, z.wq, z.wp, dt))
    crowd.legs(z, z.wq, z.wp, dt)
  }

  function weigh(z: Drowned, s: number, co: number, dt: number) {
    const h = z.heft
    if (z.fall.on) {
      h.known = false
      return
    }
    const w = z.mode <= Mode.Climb ? z.win : null
    h.walled = w !== null && w.spot.sill > 0.3
    if (w && h.walled) {
      const o = w.spot,
        l = h.wall
      l[0] = o.position.x
      l[1] = o.position.z
      l[2] = w.ix
      l[3] = w.iz
      l[4] = -w.deep
      l[5] = o.position.y + o.sill
    }
    fingersOfBoth(z, h.step(z.wq, z.wp, s, co, dt, z.mode === Mode.Attack, z.snap))
  }

  return { hold, showBroken, grope, grab, keepApart, weigh }
}
